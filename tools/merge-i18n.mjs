#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const PACK = process.argv.includes('--pack') ? process.argv[process.argv.indexOf('--pack') + 1] : 'E:\\Program Index\\LMStudio-zh-CN-0.4.30';
const corpus = JSON.parse(fs.readFileSync(path.join(PACK, 'work', 'corpus', 'i18n.json'), 'utf8'));
const agents = ['a', 'b1', 'b2', 'c1', 'c2'];
const outputs = {};
for (const a of agents) {
  const p = path.join(PACK, 'work', 'i18n', a, 'output.json');
  if (!fs.existsSync(p)) throw new Error(`missing ${p}`);
  outputs[a] = JSON.parse(fs.readFileSync(p, 'utf8'));
}

function setPath(obj, segments, value) {
  let node = obj;
  for (let i = 0; i < segments.length - 1; i++) {
    const key = segments[i];
    if (!node[key] || typeof node[key] !== 'object' || Array.isArray(node[key])) node[key] = {};
    node = node[key];
  }
  node[segments[segments.length - 1]] = value;
}

function countLeaves(node) {
  let n = 0;
  for (const v of Object.values(node || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v)) n += countLeaves(v);
    else n++;
  }
  return n;
}

const merged = {};
const changes = [];
const errors = [];
const overrides = {
  config: {
    'empty': '<空>',
    'customInputs.stringArray.empty': '<空>',
    'customInputs.string.emptyParagraph': '<空>',
  },
};
for (const ns of Object.keys(corpus.namespaces)) {
  const original = JSON.parse(fs.readFileSync(path.join(PACK, 'work', 'corpus', 'original-zh', `${ns}.json`), 'utf8'));
  const data = corpus.namespaces[ns];
  for (const e of data.entries) {
    let zh = null;
    let src = null;
    for (const a of agents) {
      const m = outputs[a].namespaces?.[ns];
      if (m && Object.prototype.hasOwnProperty.call(m, e.key)) { zh = m[e.key]; src = a; break; }
    }
    if (overrides[ns] && Object.prototype.hasOwnProperty.call(overrides[ns], e.key)) {
      zh = overrides[ns][e.key];
      src = 'override';
    }
    if (zh == null) { errors.push(`${ns}:${e.key} not translated`); continue; }
    if (typeof zh !== 'string') { errors.push(`${ns}:${e.key} not a string`); continue; }
    if (!zh.trim() && e.en !== '') { errors.push(`${ns}:${e.key} empty`); continue; }
    setPath(original, e.path, zh);
    merged[ns] = original;
    if (zh !== e.zh) changes.push({ ns, key: e.key, old: e.zh, new: zh, by: src });
  }
  if (!merged[ns]) merged[ns] = original;
}

if (errors.length) {
  console.error(JSON.stringify({ ok: false, errors: errors.slice(0, 50), total: errors.length }, null, 2));
  process.exit(1);
}

const dir = path.join(PACK, 'locales', 'zh_CN');
fs.mkdirSync(dir, { recursive: true });
for (const ns of Object.keys(merged)) {
  fs.writeFileSync(path.join(dir, `${ns}.json`), JSON.stringify(merged[ns], null, 2));
}
fs.writeFileSync(path.join(PACK, 'work', 'i18n', 'merged-changes.json'), JSON.stringify(changes, null, 2));

const stats = Object.fromEntries(Object.entries(merged).map(([ns, m]) => [ns, countLeaves(m)]));
console.log(JSON.stringify({
  ok: true,
  namespaces: stats,
  total: Object.values(stats).reduce((a, b) => a + b, 0),
  changes: changes.length,
  missing: 0,
}, null, 2));