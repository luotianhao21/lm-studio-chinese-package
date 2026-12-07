#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {
  APP_DEFAULT, PACK_DEFAULT, RENDERER, TARGET_FILES,
  read, write, fileSha256, versionOf,
} from './lib.mjs';

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const has = (n) => args.includes(`--${n}`);
const APP = arg('app', APP_DEFAULT);
const PACK = arg('pack', PACK_DEFAULT);
const FORCE = has('force');
const R = RENDERER(APP);
const manifestPath = path.join(PACK, 'install-manifest.json');
const manifest = fs.existsSync(manifestPath) ? JSON.parse(read(manifestPath)) : null;
const version = versionOf(APP);

if (manifest?.appVersion && manifest.appVersion !== version && !FORCE) {
  console.error(`ERROR: version ${version} does not match patched ${manifest.appVersion}; use --force`);
  process.exit(1);
}

const results = [];
for (const name of TARGET_FILES) {
  const p = path.join(R, name);
  const bak = p + '.lmstudio-zh.bak';
  if (!fs.existsSync(bak)) { results.push({ name, restored: false, reason: 'no backup' }); continue; }
  const current = fileSha256(p);
  const expected = manifest?.files?.[name]?.patchedSha256;
  if (expected && current !== expected && !FORCE) {
    results.push({ name, restored: false, reason: 'current hash mismatch (app updated?)' });
    continue;
  }
  const tmp = p + '.lmstudio-zh.restore.tmp';
  write(tmp, read(bak));
  fs.renameSync(tmp, p);
  fs.rmSync(bak, { force: true });
  results.push({ name, restored: true, sha256: fileSha256(p) });
}

// Dynamic runtime + IPC bridge.
const dynamicResults = [];
function restoreSidecar(target, label) {
  const bak = target + '.lmstudio-zh.bak';
  if (!fs.existsSync(bak)) { dynamicResults.push({ name: label, restored: false, reason: 'no backup' }); return; }
  const current = fileSha256(target);
  const expected = manifest?.dynamic?.bridge?.[label]?.patchedSha256
    || manifest?.dynamic?.indexHtml?.patchedSha256;
  if (expected && current !== expected && !FORCE) {
    dynamicResults.push({ name: label, restored: false, reason: 'current hash mismatch (app updated?)' });
    return;
  }
  const tmp = target + '.lmstudio-zh.restore.tmp';
  write(tmp, read(bak));
  fs.renameSync(tmp, target);
  fs.rmSync(bak, { force: true });
  dynamicResults.push({ name: label, restored: true, sha256: fileSha256(target) });
}

const index = path.join(R, 'index.html');
restoreSidecar(index, 'index.html');
for (const name of ['dynamic-i18n.js', 'dynamic-i18n.css']) {
  const p = path.join(R, name);
  if (fs.existsSync(p)) {
    fs.rmSync(p, { force: true });
    dynamicResults.push({ name, removed: true });
  }
}
const mainDir = path.join(APP, 'resources', 'app', '.webpack', 'main');
for (const [label, file] of [['main_window_preload.js', 'main_window_preload.js'], ['index.js', 'index.js']]) {
  restoreSidecar(path.join(mainDir, file), label);
}

const cache = path.join(process.env.APPDATA || '', 'LM Studio', 'Code Cache', 'js');
if (has('clear-cache') && fs.existsSync(cache)) fs.rmSync(cache, { recursive: true, force: true });

console.log(JSON.stringify({
  ok: results.every((r) => r.restored || r.reason === 'no backup')
    && dynamicResults.every((r) => r.restored || r.removed || r.reason === 'no backup'),
  version,
  results,
  dynamic: dynamicResults,
}, null, 2));