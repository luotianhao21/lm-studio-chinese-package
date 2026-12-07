#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {
  APP_DEFAULT, PACK_DEFAULT, RENDERER, NAMESPACES, TARGET_FILES,
  read, versionOf, loadDicts, loadHardcoded, extractZh1454, extractZh6801,
  flatten, parseSyntax, countOccurrences, jsStringInner,
} from './lib.mjs';

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const APP = arg('app', APP_DEFAULT);
const PACK = arg('pack', PACK_DEFAULT);
const R = RENDERER(APP);
const glossary = JSON.parse(read(path.join(PACK, 'glossary.json')));
const dicts = loadDicts(PACK);
const ui = loadHardcoded(PACK);
const report = { ok: true, version: versionOf(APP), generatedAt: new Date().toISOString(), errors: [], warnings: [], stats: {} };

function err(msg) { report.errors.push(msg); }
function warn(msg) { report.warnings.push(msg); }

// Key coverage against the extracted English corpus.
const corpus = JSON.parse(read(path.join(PACK, 'work', 'corpus', 'i18n.json')));
let total = 0, missing = 0, empty = 0, placeholderBad = 0, banned = 0, english = 0;
const allowEnglish = /^(LM Studio|LM Link|Hub|Locally|MCP|RAG|API|SDK|CLI|REST|JSON|YAML|HTTP|SSE|GPU|CPU|RAM|VRAM|TTL|JIT|LoRA|GGUF|MLX|CUDA|Vulkan|Bionic|llama\.cpp|MoE|MTP|Sidecar|Token|Beta|Alpha|URL|ID|OK|FAQ|CPU|GPU)$/i;
const placeholderRe = /\{\{[^}]+\}\}|<[a-z][a-z0-9-]*[^>]*>|%[sd]|\{[A-Za-z0-9_]+\}/g;
for (const ns of NAMESPACES) {
  const entries = corpus.namespaces[ns].entries;
  const flat = flatten(dicts[ns]);
  for (const e of entries) {
    total++;
    const zh = flat[e.key];
    if (zh == null) { missing++; err(`${ns}:${e.key} missing`); continue; }
    if (typeof zh !== 'string') { empty++; err(`${ns}:${e.key} not a string`); continue; }
    if (!zh.trim()) {
      if (e.en === '') continue;
      empty++; err(`${ns}:${e.key} empty`); continue;
    }
    const enPh = (String(e.en).match(placeholderRe) || []).sort();
    const zhPh = (zh.match(placeholderRe) || []).sort();
    if (JSON.stringify(enPh) !== JSON.stringify(zhPh)) {
      placeholderBad++;
      err(`${ns}:${e.key} placeholder mismatch en=${JSON.stringify(enPh)} zh=${JSON.stringify(zhPh)}`);
    }
    for (const b of glossary.banned || []) {
      if (b.pattern && zh.includes(b.pattern)) {
        const allowed = b.allowWhenEnglish && String(e.en).toLowerCase().includes(String(b.allowWhenEnglish).toLowerCase());
        if (!allowed) { banned++; warn(`${ns}:${e.key} contains banned "${b.pattern}" (prefer ${b.prefer})`); }
      }
    }
    if (!/[\u4e00-\u9fff]/.test(zh) && zh.length > 3 && !allowEnglish.test(zh.trim())) {
      english++;
      warn(`${ns}:${e.key} has no CJK: ${JSON.stringify(zh).slice(0, 80)}`);
    }
  }
}
report.stats.i18n = { total, missing, empty, placeholderBad, banned, english };

// Applied chunk dictionaries (if patched).
try {
  const zh = extractZh1454(APP);
  for (const ns of NAMESPACES) {
    const a = JSON.stringify(flatten(zh[ns]));
    const b = JSON.stringify(flatten(dicts[ns]));
    if (a !== b) err(`1454 ${ns} does not match locales`);
  }
} catch (e) { warn('1454 extract failed: ' + e.message); }
try {
  const zh = extractZh6801(APP);
  for (const ns of NAMESPACES) {
    const a = JSON.stringify(flatten(zh[ns]));
    const b = JSON.stringify(flatten(dicts[ns]));
    if (a !== b) err(`6801 ${ns} does not match locales`);
  }
} catch (e) { warn('6801 extract failed: ' + e.message); }

// Hardcoded counts.
let uiBad = 0;
for (const e of ui.entries || []) {
  if (!e.zh || e.zh === e.en) continue;
  const p = path.join(R, e.file);
  if (!fs.existsSync(p)) { uiBad++; err(`ui file missing ${e.file}`); continue; }
  const s = read(p);
  const actual = countOccurrences(s, `${e.prop}:"${jsStringInner(e.zh)}"`);
  if (e.expectedCount != null && actual < e.expectedCount) {
    uiBad++;
    err(`${e.file} ${e.prop} "${e.en}" expected zh count ${e.expectedCount} got ${actual}`);
  }
}
report.stats.hardcoded = { entries: (ui.entries || []).length, bad: uiBad };

// Syntax.
for (const name of TARGET_FILES) {
  const p = path.join(R, name);
  if (!fs.existsSync(p)) continue;
  const r = parseSyntax(read(p), name);
  if (!r.ok) err(`${name} syntax: ${r.error}`);
}

// Dynamic runtime + IPC bridge markers.
const manifestPath = path.join(PACK, 'manifest.json');
let dynamicStats = { present: false };
if (fs.existsSync(manifestPath)) {
  const m = JSON.parse(read(manifestPath));
  if (m.dynamic) {
    dynamicStats.present = true;
    const index = path.join(R, 'index.html');
    if (!fs.existsSync(index)) err('dynamic: index.html missing');
    else if (!read(index).includes('LMSTUDIO_ZH_DYNAMIC_START')) err('dynamic: index.html marker missing');
    for (const name of ['dynamic-i18n.js', 'dynamic-i18n.css']) {
      const p = path.join(R, name);
      if (!fs.existsSync(p)) err(`dynamic: ${name} missing`);
    }
    const mainDir = path.join(APP, 'resources', 'app', '.webpack', 'main');
    for (const name of ['main_window_preload.js', 'index.js']) {
      const p = path.join(mainDir, name);
      if (!fs.existsSync(p)) { err(`dynamic: bridge ${name} missing`); continue; }
      if (!read(p).includes('LMSTUDIO_ZH_BRIDGE_START')) err(`dynamic: bridge ${name} marker missing`);
      const r = parseSyntax(read(p), name);
      if (!r.ok) err(`dynamic: bridge ${name} syntax: ${r.error}`);
    }
    dynamicStats.added = m.dynamic.addedFiles || {};
    dynamicStats.bridge = Object.keys(m.dynamic.bridge || {});
  }
}
report.stats.dynamic = dynamicStats;

report.ok = report.errors.length === 0;
fs.mkdirSync(path.join(PACK, 'verify'), { recursive: true });
fs.writeFileSync(path.join(PACK, 'verify', 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (!report.ok) process.exit(1);