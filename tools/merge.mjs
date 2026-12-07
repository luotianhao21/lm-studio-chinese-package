#!/usr/bin/env node
// Carry translations from an older corpus to a newer one by English source text.
// Usage: node merge.mjs --old old-corpus.json --new new-corpus.json --out merged.json
import fs from 'node:fs';

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const oldFile = arg('old');
const newFile = arg('new');
const outFile = arg('out', 'merged-corpus.json');
if (!oldFile || !newFile) { console.error('need --old and --new'); process.exit(1); }

const oldC = JSON.parse(fs.readFileSync(oldFile, 'utf8'));
const newC = JSON.parse(fs.readFileSync(newFile, 'utf8'));
const byEn = new Map();
for (const ns of Object.keys(oldC.namespaces || {})) {
  for (const e of oldC.namespaces[ns].entries || []) {
    if (e.zh) byEn.set(e.en, e.zh);
  }
}
let carried = 0, missing = 0;
for (const ns of Object.keys(newC.namespaces || {})) {
  for (const e of newC.namespaces[ns].entries || []) {
    if (e.zh) continue;
    if (byEn.has(e.en)) { e.zh = byEn.get(e.en); e.carried = true; carried++; }
    else missing++;
  }
}
fs.writeFileSync(outFile, JSON.stringify(newC, null, 2));
console.log(JSON.stringify({ ok: true, carried, missing, out: outFile }, null, 2));