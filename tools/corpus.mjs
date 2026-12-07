#!/usr/bin/env node
// Build translation corpus from an installed LM Studio 0.4.30+2 tree.
// Usage: node corpus.mjs --app "E:\Program Index\LM Studio" --pack "E:\Program Index\LMStudio-zh-CN-0.4.30"
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
function arg(name, fallback) {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
}
const APP = arg('app', 'E:\\Program Index\\LM Studio');
const PACK = arg('pack', 'E:\\Program Index\\LMStudio-zh-CN-0.4.30');
const R = path.join(APP, 'resources', 'app', '.webpack', 'renderer');

const EN_MODULES = { chat: 69394, config: 66643, developer: 92276, discover: 50551, download: 49568, models: 36882, onboarding: 81073, settings: 26534, shared: 11353, sidebar: 39224 };
const ZH_MODULES_1454 = { chat: 62968, config: 98090, developer: 15044, discover: 78258, download: 38429, models: 26049, onboarding: 54334, settings: 46885, shared: 95725, sidebar: 69976 };

function read(file) { return fs.readFileSync(file, 'utf8'); }

function extractJsonModule(source, id, file) {
  let i = source.indexOf(`${id}:e=>`);
  if (i < 0) i = source.indexOf(`${id}:function`);
  if (i < 0) throw new Error(`module ${id} not found in ${file}`);
  const marker = "JSON.parse('";
  const j = source.indexOf(marker, i);
  if (j < 0) throw new Error(`JSON.parse not found for module ${id} in ${file}`);
  let k = j + marker.length;
  let raw = '';
  for (; k < source.length; k++) {
    const c = source[k];
    if (c === '\\') { raw += c + source[k + 1]; k++; continue; }
    if (c === "'") break;
    raw += c;
  }
  return JSON.parse(eval("'" + raw + "'"));
}

function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj || {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}

function walkPaths(node, path = [], out = []) {
  for (const [k, v] of Object.entries(node || {})) {
    const p = [...path, k];
    if (v && typeof v === 'object' && !Array.isArray(v)) walkPaths(v, p, out);
    else out.push({ key: p.join('.'), path: p, value: v });
  }
  return out;
}

function extract6801() {
  const file = path.join(R, '6801.js');
  const s = read(file);
  const ms = s.lastIndexOf('rl={');
  const me = s.indexOf('}', ms);
  const map = s.slice(ms, me + 1);
  const out = {};
  for (const m of map.matchAll(/(\w+):(\w+)/g)) {
    const ns = m[1], v = m[2];
    const re = new RegExp(`(?:^|[,;{}\\s])${v}=JSON\\.parse\\((['"])`, 'm');
    const mm = re.exec(s);
    if (!mm) throw new Error(`6801 var ${v} not found`);
    const q = mm[1];
    let k = mm.index + mm[0].length;
    let raw = '';
    for (; k < s.length; k++) {
      const c = s[k];
      if (c === '\\') { raw += c + s[k + 1]; k++; continue; }
      if (c === q) break;
      raw += c;
    }
    out[ns] = JSON.parse(eval(q === "'" ? "'" + raw + "'" : '"' + raw + '"'));
  }
  return out;
}

function parsePatchData() {
  const candidates = [
    path.join(PACK, 'work', 'corpus', 'reference-heleiawa.py'),
    path.join(process.env.TEMP || '', 'h.py'),
  ];
  const file = candidates.find((p) => fs.existsSync(p));
  if (!file) return null;
  const s = read(file);
  const i = s.indexOf('PATCH_DATA = json.loads(');
  if (i < 0) return null;
  const j = s.indexOf('r"""', i) + 4;
  const k = s.indexOf('"""', j);
  return JSON.parse(s.slice(j, k));
}

const mainSrc = read(path.join(R, 'main_window.js'));
const src1454 = read(path.join(R, '1454.js'));
const zh6801 = extract6801();

const i18n = { namespaces: {}, stats: {} };
let totalEn = 0, totalZh = 0, totalMissing = 0, totalExtra = 0;
for (const ns of Object.keys(EN_MODULES)) {
  const enObj = extractJsonModule(mainSrc, EN_MODULES[ns], 'main_window.js');
  const zhObj = extractJsonModule(src1454, ZH_MODULES_1454[ns], '1454.js');
  const en = flatten(enObj);
  const zh = flatten(zhObj);
  const enPaths = new Map(walkPaths(enObj).map((x) => [x.key, x.path]));
  const zhPaths = new Map(walkPaths(zhObj).map((x) => [x.key, x.path]));
  const keys = Object.keys(en);
  const missing = keys.filter((k) => !(k in zh));
  const extra = Object.keys(zh).filter((k) => !(k in en));
  i18n.namespaces[ns] = {
    module1454: ZH_MODULES_1454[ns],
    entries: keys.map((k) => ({
      key: k,
      en: en[k],
      zh: zh[k] ?? null,
      path: zhPaths.get(k) || enPaths.get(k) || k.split('.'),
    })),
    missing,
    extra,
  };
  i18n.stats[ns] = { en: keys.length, zh: keys.length - missing.length, missing: missing.length, extra: extra.length };
  totalEn += keys.length; totalZh += keys.length - missing.length; totalMissing += missing.length; totalExtra += extra.length;
  fs.mkdirSync(path.join(PACK, 'work', 'corpus', 'original-zh'), { recursive: true });
  fs.writeFileSync(path.join(PACK, 'work', 'corpus', 'original-zh', `${ns}.json`), JSON.stringify(zhObj, null, 2));
}
i18n.stats.total = { en: totalEn, zh: totalZh, missing: totalMissing, extra: totalExtra };

// Hardcoded display literals.
const PROPS = [
  'children', 'label', 'title', 'text', 'buttonText', 'tooltip', 'chipLabel',
  'displayName', 'prettyName', 'primaryActionLabel', 'secondaryActionLabel',
  'placeholder', 'bodyContent', 'subtitle', 'subTitle', 'heading', 'message',
  'description', 'subtitleMarkdown', 'alt', 'aria-label',
  'sectionTitle', 'pageTitle', 'header', 'headerTitle', 'navLabel', 'buttonLabel',
  'primaryText', 'secondaryText', 'confirmText', 'cancelText',
];
const hardcoded = [];
const byKey = new Map();
for (const file of ['main_window.js', 'downloads_window.js', 'gpu_window.js', '4092.js']) {
  const s = read(path.join(R, file));
  for (const prop of PROPS) {
    const esc = prop.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`${esc}:"((?:[^"\\\\]|\\\\.){2,500})"`, 'g');
    let m;
    while ((m = re.exec(s))) {
      let en;
      try { en = JSON.parse('"' + m[1] + '"'); } catch { continue; }
      if (!/[A-Za-z]{2,}/.test(en)) continue;
      if (/^[a-z]+([A-Z][a-z0-9]+)+$/.test(en)) continue; // camelCase identifier
      if (/^[A-Z0-9_]+$/.test(en)) continue; // CONSTANT
      if (/[/\\]/.test(en)) continue; // path or route
      if (/^[a-z0-9-]+\.[a-z0-9]+$/.test(en)) continue; // key
      const start = Math.max(0, m.index - 260);
      const ctx = s.slice(start, m.index + m[0].length + 260).replace(/\s+/g, ' ');
      const id = `${file}\u0000${prop}\u0000${en}`;
      let e = byKey.get(id);
      if (!e) {
        e = {
          file, prop, en, count: 0, context: ctx,
          flags: {
            docs: /metadata:\{title:|route:"app|articles:\[\{route/.test(ctx),
            debug: /mock|storybook|inspector|debug|dev renderer|engineering ui|simulate|fixture|select item|toast \(default/i.test(ctx),
            code: /=>|\bfunction\b|\(\)|\{|\}|<[a-z]+>/i.test(en),
            url: /^https?:\/\//.test(en),
            identifier: /^[A-Za-z0-9_.\-/]+$/.test(en),
            sentence: /\s/.test(en) && en.length > 24,
          },
        };
        byKey.set(id, e);
        hardcoded.push(e);
      }
      e.count++;
    }
  }
}

// Reference translation memory (MIT, HeLeiawa/lmstudio_chinese).
const patch = parsePatchData();
const refLiterals = new Map((patch?.literals || []).map(([en, zh]) => [en, zh]));
let refCovered = 0;
for (const e of hardcoded) {
  if (refLiterals.has(e.en)) { e.refZh = refLiterals.get(e.en); refCovered++; }
}

const candidates = hardcoded.filter((e) => !e.flags.docs && !e.flags.debug && !e.flags.code && !e.flags.url && !e.flags.identifier);
const userFacing = candidates.filter((e) => e.flags.sentence || e.en.length > 3);

const corpus = {
  generatedAt: new Date().toISOString(),
  app: APP,
  version: JSON.parse(read(path.join(APP, 'resources', 'app', 'package.json'))).version,
  i18n,
  hardcoded: {
    props: PROPS,
    total: hardcoded.length,
    candidates: candidates.length,
    userFacing: userFacing.length,
    referenceCovered: refCovered,
    entries: hardcoded.sort((a, b) => (b.count - a.count) || a.en.localeCompare(b.en)),
  },
  reference: patch ? {
    source: 'HeLeiawa/lmstudio_chinese (MIT)',
    literals: patch.literals?.length || 0,
    i18nOps: Object.values(patch.namespaces || {}).reduce((n, x) => n + (x.ops?.length || 0), 0),
    literalProps: patch.literal_props,
    exacts: patch.exacts?.length || 0,
  } : null,
};

const outCorpus = path.join(PACK, 'work', 'corpus');
fs.mkdirSync(outCorpus, { recursive: true });
fs.writeFileSync(path.join(outCorpus, 'i18n.json'), JSON.stringify(i18n, null, 2));
fs.writeFileSync(path.join(outCorpus, 'hardcoded.json'), JSON.stringify(corpus.hardcoded, null, 2));
fs.writeFileSync(path.join(outCorpus, 'corpus-meta.json'), JSON.stringify({ ...corpus, hardcoded: { ...corpus.hardcoded, entries: undefined } }, null, 2));
if (patch) fs.writeFileSync(path.join(outCorpus, 'reference.json'), JSON.stringify(patch, null, 2));

console.log(JSON.stringify({
  version: corpus.version,
  i18n: i18n.stats.total,
  hardcoded: { total: hardcoded.length, candidates: candidates.length, userFacing: userFacing.length, referenceCovered: refCovered },
  reference: corpus.reference,
}, null, 2));