#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  APP_DEFAULT, PACK_DEFAULT, RENDERER, TARGET_FILES, NAMESPACES,
  read, write, fileSha256, versionOf, loadDicts, loadHardcoded,
  patch1454, patch6801, applyLiteral, applyExact, parseSyntax, countOccurrences, jsStringInner,
} from './lib.mjs';

const args = process.argv.slice(2);
function arg(name, fallback) {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
}
const has = (name) => args.includes(`--${name}`);
const APP = arg('app', APP_DEFAULT);
const PACK = arg('pack', PACK_DEFAULT);
const DRY = has('dry-run');
const FORCE = has('force');
const BOOTSTRAP = has('bootstrap');
const CLEAR_CACHE = has('clear-cache');
const R = RENDERER(APP);
const MAIN = path.join(APP, 'resources', 'app', '.webpack', 'main');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const DYNAMIC_START = '<!-- LMSTUDIO_ZH_DYNAMIC_START -->';
const DYNAMIC_END = '<!-- LMSTUDIO_ZH_DYNAMIC_END -->';
const BRIDGE_START = '/* LMSTUDIO_ZH_BRIDGE_START */';
const BRIDGE_END = '/* LMSTUDIO_ZH_BRIDGE_END */';

function fail(msg) {
  console.error('ERROR: ' + msg);
  process.exit(1);
}

const version = versionOf(APP);
const manifestPath = path.join(PACK, 'manifest.json');
let oldManifest = null;
if (fs.existsSync(manifestPath)) oldManifest = JSON.parse(read(manifestPath));

if (!FORCE && oldManifest && oldManifest.appVersion && oldManifest.appVersion !== version) {
  fail(`LM Studio version ${version} does not match pack ${oldManifest.appVersion}; use --force only after re-extracting translations`);
}

const dicts = loadDicts(PACK);
const ui = loadHardcoded(PACK);
const files = {};
const errors = [];

for (const name of TARGET_FILES) {
  const p = path.join(R, name);
  if (!fs.existsSync(p)) { errors.push(`missing ${p}`); continue; }
  const before = read(p);
  const beforeHash = fileSha256(p);
  if (oldManifest && oldManifest.files?.[name]?.originalSha256 && !FORCE && !BOOTSTRAP) {
    if (beforeHash !== oldManifest.files[name].originalSha256) {
      errors.push(`${name} original hash mismatch (version drift); use --force or re-extract`);
    }
  }
  let out = before;
  let literalCount = 0;
  if (name === '1454.js') out = patch1454(out, dicts);
  else if (name === '6801.js') out = patch6801(out, dicts);
  else {
    for (const e of ui.entries || []) {
      if (e.file !== name || !e.zh || e.zh === e.en) continue;
      if (e.expectedCount != null) {
        const actual = countOccurrences(before, `${e.prop}:"${jsStringInner(e.en)}"`);
        if (actual === 0) continue; // already applied or absent
        if (actual !== e.expectedCount && !FORCE) {
          errors.push(`${name} ${e.prop} "${e.en}" expected ${e.expectedCount} got ${actual}`);
          continue;
        }
      }
      const r = applyLiteral(out, e);
      literalCount += r.count;
      out = r.source;
    }
    for (const x of ui.exacts || []) {
      if (x.file !== name) continue;
      const r = applyExact(out, x.from, x.to);
      literalCount += r.count;
      out = r.source;
    }
  }
  const syntax = parseSyntax(out, name);
  if (!syntax.ok) errors.push(`${name} syntax: ${syntax.error}`);
  files[name] = {
    originalSha256: beforeHash,
    patchedSha256: null,
    patchedText: out,
    literalCount,
  };
}

if (errors.length) {
  console.error(JSON.stringify({ ok: false, errors }, null, 2));
  process.exit(1);
}

const dynamic = {
  indexHtml: null,
  addedFiles: {},
  bridge: {},
};

function writeAtomic(file, text) {
  const tmp = file + '.lmstudio-zh.tmp';
  write(tmp, text);
  fs.renameSync(tmp, file);
}

function injectDynamic() {
  const index = path.join(R, 'index.html');
  if (!fs.existsSync(index)) { errors.push(`missing ${index}`); return; }
  const original = read(index);
  const originalSha = fileSha256(index);
  let patched = original;
  if (!patched.includes(DYNAMIC_START)) {
    const block = `${DYNAMIC_START}\n<link rel="stylesheet" href="dynamic-i18n.css"/>\n<script src="dynamic-i18n.js"></script>\n${DYNAMIC_END}\n`;
    if (!patched.includes('</body>')) { errors.push('index.html has no </body>'); return; }
    patched = patched.replace('</body>', `${block}</body>`);
  }
  dynamic.indexHtml = { originalSha256: originalSha, patchedSha256: null };
  if (DRY) { dynamic.indexHtml.patchedSha256 = '(dry-run)'; return; }
  const sidecar = index + '.lmstudio-zh.bak';
  if (!fs.existsSync(sidecar)) write(sidecar, original);
  writeAtomic(index, patched);
  dynamic.indexHtml.patchedSha256 = fileSha256(index);

  for (const name of ['dynamic-i18n.js', 'dynamic-i18n.css']) {
    const src = path.join(PACK, 'runtime', name);
    const dst = path.join(R, name);
    if (!fs.existsSync(src)) { errors.push(`missing ${src}`); continue; }
    writeAtomic(dst, read(src));
    dynamic.addedFiles[name] = fileSha256(dst);
  }

  const bridgeFiles = [
    [path.join(MAIN, 'main_window_preload.js'), 'preload-bridge.js'],
    [path.join(MAIN, 'index.js'), 'main-bridge.js'],
  ];
  for (const [target, srcName] of bridgeFiles) {
    if (!fs.existsSync(target)) { errors.push(`missing ${target}`); continue; }
    const before = read(target);
    const beforeSha = fileSha256(target);
    let out = before;
    if (!out.includes(BRIDGE_START)) {
      const snippet = read(path.join(PACK, 'runtime', srcName));
      out = `${out}\n${BRIDGE_START}\n${snippet}\n${BRIDGE_END}\n`;
    }
    const syntax = parseSyntax(out, path.basename(target));
    if (!syntax.ok) { errors.push(`${path.basename(target)} bridge syntax: ${syntax.error}`); continue; }
    dynamic.bridge[path.basename(target)] = { originalSha256: beforeSha, patchedSha256: null };
    if (DRY) { dynamic.bridge[path.basename(target)].patchedSha256 = '(dry-run)'; continue; }
    const sidecar = target + '.lmstudio-zh.bak';
    if (!fs.existsSync(sidecar)) write(sidecar, before);
    writeAtomic(target, out);
    dynamic.bridge[path.basename(target)].patchedSha256 = fileSha256(target);
  }
}

injectDynamic();
if (errors.length) {
  console.error(JSON.stringify({ ok: false, errors }, null, 2));
  process.exit(1);
}

if (!DRY) {
  const backupDir = path.join(PACK, 'backup', 'before-patch-' + stamp);
  fs.mkdirSync(backupDir, { recursive: true });
  for (const name of TARGET_FILES) {
    if (!files[name]) continue;
    const p = path.join(R, name);
    const before = read(p);
    write(path.join(backupDir, name), before);
    const sidecar = p + '.lmstudio-zh.bak';
    if (!fs.existsSync(sidecar)) write(sidecar, before);
    const tmp = p + '.lmstudio-zh.tmp';
    write(tmp, files[name].patchedText);
    fs.renameSync(tmp, p);
    files[name].patchedSha256 = fileSha256(p);
    delete files[name].patchedText;
  }

  const manifest = {
    packVersion: '1.0.0',
    appVersion: version,
    generatedAt: new Date().toISOString(),
    app: APP,
    files: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, {
      originalSha256: v.originalSha256,
      patchedSha256: v.patchedSha256,
      literalCount: v.literalCount,
    }])),
    i18n: Object.fromEntries(NAMESPACES.map((ns) => [ns, Object.keys(flattenDict(dicts[ns])).length])),
    hardcoded: { entries: (ui.entries || []).length, exacts: (ui.exacts || []).length },
    dynamic,
  };
  write(manifestPath, JSON.stringify(manifest, null, 2));
  write(path.join(PACK, 'install-manifest.json'), JSON.stringify(manifest, null, 2));

  if (CLEAR_CACHE) {
    const cache = path.join(process.env.APPDATA || '', 'LM Studio', 'Code Cache', 'js');
    if (fs.existsSync(cache)) {
      fs.rmSync(cache, { recursive: true, force: true });
      console.log('cleared ' + cache);
    }
  }
}

function flattenDict(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj || {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flattenDict(v, key, out);
    else out[key] = v;
  }
  return out;
}

console.log(JSON.stringify({
  ok: true,
  dryRun: DRY,
  version,
  files: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, { literalCount: v.literalCount, patched: v.patchedSha256 }])),
  hardcoded: { entries: (ui.entries || []).length, exacts: (ui.exacts || []).length },
  dynamic,
}, null, 2));