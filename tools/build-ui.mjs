#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { APP_DEFAULT, PACK_DEFAULT, RENDERER, read, countOccurrences } from './lib.mjs';

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const APP = arg('app', APP_DEFAULT);
const PACK = arg('pack', PACK_DEFAULT);
const mapFile = arg('map', path.join(PACK, 'work', 'hardcoded', 'visible-map.json'));
const exactsFile = arg('exacts', path.join(PACK, 'work', 'hardcoded', 'exacts-round1.json'));
const outFile = arg('out', path.join(PACK, 'hardcoded', 'ui.json'));

const corpus = JSON.parse(read(path.join(PACK, 'work', 'corpus', 'hardcoded.json')));
const map = JSON.parse(read(mapFile));
const settingsFile = path.join(PACK, 'work', 'hardcoded', 'settings-map.json');
const settingsSet = new Set(fs.existsSync(settingsFile) ? Object.keys(JSON.parse(read(settingsFile))) : []);
const exactsIn = fs.existsSync(exactsFile) ? JSON.parse(read(exactsFile)) : [];
const R = RENDERER(APP);

const entries = [];
const unmatched = [];
for (const [en, zh] of Object.entries(map)) {
  if (!zh || zh === en) continue;
  const hits = corpus.entries.filter((e) => e.en === en && (
    settingsSet.has(en)
      ? (!e.flags.docs && !e.flags.code && !e.flags.url)
      : (e.file === '4092.js' || (!e.flags.docs && !e.flags.debug && !e.flags.code && !e.flags.url))
  ));
  if (!hits.length) { unmatched.push(en); continue; }
  for (const e of hits) {
    entries.push({
      file: e.file, prop: e.prop, en, zh, expectedCount: e.count,
      category: e.flags.sentence ? 'sentence' : 'label',
    });
  }
}

const exacts = [];
const originalDir = path.join(PACK, 'work', 'corpus', 'originals');
for (const x of exactsIn) {
  const p = path.join(fs.existsSync(originalDir) ? originalDir : R, x.file);
  const count = countOccurrences(read(p), x.from);
  if (count === 0) { unmatched.push('EXACT: ' + x.from); continue; }
  exacts.push({ ...x, expectedCount: count });
}

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify({ generatedAt: new Date().toISOString(), entries, exacts }, null, 2));
console.log(JSON.stringify({
  entries: entries.length,
  exacts: exacts.length,
  uniqueStrings: Object.keys(map).length,
  unmatched,
}, null, 2));