#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const PACK = process.argv.includes('--pack') ? process.argv[process.argv.indexOf('--pack') + 1] : 'E:\\Program Index\\LMStudio-zh-CN-0.4.30';
const corpus = JSON.parse(fs.readFileSync(path.join(PACK, 'work', 'corpus', 'i18n.json'), 'utf8'));
const glossary = JSON.parse(fs.readFileSync(path.join(PACK, 'glossary.json'), 'utf8'));
const refFile = path.join(PACK, 'work', 'corpus', 'reference.json');
const ref = fs.existsSync(refFile) ? JSON.parse(fs.readFileSync(refFile, 'utf8')) : null;

const refOps = new Map();
for (const [ns, data] of Object.entries(ref?.namespaces || {})) {
  for (const op of data.ops || []) {
    const full = [...(op.c || []), op.k].filter(Boolean).join('.');
    refOps.set(`${ns}\u0000${full}`, op.v);
    // also store by suffix for robustness
    refOps.set(`${ns}\u0000*${op.k}`, op.v);
  }
}

function entriesFor(namespaces, filter) {
  const out = [];
  for (const ns of namespaces) {
    const data = corpus.namespaces[ns];
    for (const e of data.entries) {
      if (filter && !filter(ns, e)) continue;
      const exact = refOps.get(`${ns}\u0000${e.key}`);
      const suffix = refOps.get(`${ns}\u0000*${e.key.split('.').slice(-2).join('.')}`) || refOps.get(`${ns}\u0000*${e.key}`);
      out.push({
        ns,
        key: e.key,
        en: e.en,
        zh: e.zh,
        missing: e.zh == null,
        refZh: e.zh == null ? (exact || suffix || null) : null,
      });
    }
  }
  return out;
}

const configEntries = entriesFor(['config']);
const configHalf = Math.ceil(configEntries.length / 2);
const agents = {
  a: { namespaces: ['chat', 'shared', 'sidebar'], entries: entriesFor(['chat', 'shared', 'sidebar']) },
  b1: { namespaces: ['config'], entries: configEntries.slice(0, configHalf), partial: 'config-first-half' },
  b2: { namespaces: ['config'], entries: configEntries.slice(configHalf), partial: 'config-second-half' },
  c1: { namespaces: ['models', 'settings'], entries: entriesFor(['models', 'settings']) },
  c2: { namespaces: ['developer', 'discover', 'download', 'onboarding'], entries: entriesFor(['developer', 'discover', 'download', 'onboarding']) },
};

const outDir = path.join(PACK, 'work', 'i18n');
fs.mkdirSync(outDir, { recursive: true });
for (const [name, data] of Object.entries(agents)) {
  const input = {
    agent: name,
    pack: PACK,
    namespaces: data.namespaces,
    partial: data.partial || null,
    glossary,
    stats: { entries: data.entries.length, missing: data.entries.filter((e) => e.missing).length },
    entries: data.entries,
  };
  fs.writeFileSync(path.join(outDir, `input-${name}.json`), JSON.stringify(input, null, 2));
  console.log(name, data.namespaces.join(','), data.entries.length, 'missing=' + data.entries.filter((e) => e.missing).length, data.partial || '');
}