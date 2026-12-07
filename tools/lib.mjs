import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

export const APP_DEFAULT = 'E:\\Program Index\\LM Studio';
export const PACK_DEFAULT = 'E:\\Program Index\\LMStudio-zh-CN-0.4.30';
export const RENDERER = (app) => path.join(app, 'resources', 'app', '.webpack', 'renderer');
export const NAMESPACES = ['chat', 'config', 'developer', 'discover', 'download', 'models', 'onboarding', 'settings', 'shared', 'sidebar'];
export const EN_MODULES = { chat: 69394, config: 66643, developer: 92276, discover: 50551, download: 49568, models: 36882, onboarding: 81073, settings: 26534, shared: 11353, sidebar: 39224 };
export const ZH_MODULES_1454 = { chat: 62968, config: 98090, developer: 15044, discover: 78258, download: 38429, models: 26049, onboarding: 54334, settings: 46885, shared: 95725, sidebar: 69976 };
export const ZH_VARS_6801 = { chat: 'Ca', config: 'Pa', developer: 'wa', discover: 'xa', download: 'za', models: 'Aa', onboarding: 'ja', settings: 'Fa', sidebar: 'Ea', shared: 'Oa' };
export const TARGET_FILES = ['1454.js', '6801.js', 'main_window.js', 'downloads_window.js', 'gpu_window.js', '4092.js'];

export function read(p) { return fs.readFileSync(p, 'utf8'); }
export function write(p, s) { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); }
export function sha256(s) { return cryptoHash(s); }
import crypto from 'node:crypto';
function cryptoHash(s) { return crypto.createHash('sha256').update(s).digest('hex'); }
export function fileSha256(p) { return cryptoHash(fs.readFileSync(p)); }

export function jsStringInner(s) {
  // Escape a string exactly as it would appear inside a double-quoted JS string literal.
  return JSON.stringify(String(s)).slice(1, -1);
}

export function extractJsonPayload(source, startIndex) {
  const marker = "JSON.parse('";
  const j = source.indexOf(marker, startIndex);
  if (j < 0) throw new Error('JSON.parse marker not found');
  let k = j + marker.length;
  let raw = '';
  for (; k < source.length; k++) {
    const c = source[k];
    if (c === '\\') { raw += c + source[k + 1]; k++; continue; }
    if (c === "'") break;
    raw += c;
  }
  return { start: j + marker.length, end: k, raw, value: JSON.parse(eval("'" + raw + "'")) };
}

export function moduleRange(source, id) {
  let i = source.indexOf(`${id}:e=>`);
  let markerLen = `${id}:e=>`.length;
  if (i < 0) { i = source.indexOf(`${id}:function`); markerLen = `${id}:function`.length; }
  if (i < 0) throw new Error(`module ${id} not found`);
  return { start: i, afterKey: i + markerLen };
}

export function extractZh1454(app) {
  const source = read(path.join(RENDERER(app), '1454.js'));
  const out = {};
  for (const ns of NAMESPACES) {
    const { afterKey } = moduleRange(source, ZH_MODULES_1454[ns]);
    out[ns] = extractJsonPayload(source, afterKey).value;
  }
  return out;
}

export function extractZh6801(app) {
  const source = read(path.join(RENDERER(app), '6801.js'));
  const out = {};
  for (const ns of NAMESPACES) {
    const v = ZH_VARS_6801[ns];
    const re = new RegExp(`(?:^|[,;{}\\s])${v}=JSON\\.parse\\((['"])`, 'm');
    const m = re.exec(source);
    if (!m) throw new Error(`6801 var ${v} not found`);
    const q = m[1];
    let k = m.index + m[0].length;
    let raw = '';
    for (; k < source.length; k++) {
      const c = source[k];
      if (c === '\\') { raw += c + source[k + 1]; k++; continue; }
      if (c === q) break;
      raw += c;
    }
    out[ns] = JSON.parse(eval(q === "'" ? "'" + raw + "'" : '"' + raw + '"'));
  }
  return out;
}

export function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj || {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}

export function unflatten(flat) {
  const root = {};
  for (const [key, value] of Object.entries(flat || {})) {
    const parts = key.split('.');
    let node = root;
    for (let i = 0; i < parts.length - 1; i++) {
      const p = parts[i];
      if (!node[p] || typeof node[p] !== 'object' || Array.isArray(node[p])) node[p] = {};
      node = node[p];
    }
    node[parts[parts.length - 1]] = value;
  }
  return root;
}

export function patch1454(source, dicts) {
  for (const ns of NAMESPACES) {
    const id = ZH_MODULES_1454[ns];
    const { afterKey } = moduleRange(source, id);
    const payload = extractJsonPayload(source, afterKey);
    const json = JSON.stringify(dicts[ns]);
    const raw = json.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    source = source.slice(0, payload.start) + raw + source.slice(payload.end);
  }
  return source;
}

export function patch6801(source, dicts) {
  for (const ns of NAMESPACES) {
    const v = ZH_VARS_6801[ns];
    const re = new RegExp(`(?:^|[,;{}\\s])${v}=JSON\\.parse\\((['"])`, 'm');
    const m = re.exec(source);
    if (!m) throw new Error(`6801 var ${v} not found`);
    const q = m[1];
    let k = m.index + m[0].length;
    const start = k;
    let raw = '';
    for (; k < source.length; k++) {
      const c = source[k];
      if (c === '\\') { raw += c + source[k + 1]; k++; continue; }
      if (c === q) break;
      raw += c;
    }
    const json = JSON.stringify(dicts[ns]);
    const esc = q === "'"
      ? json.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
      : json.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    source = source.slice(0, start) + esc + source.slice(k);
  }
  return source;
}

export function countOccurrences(haystack, needle) {
  if (!needle) return 0;
  let n = 0, i = 0;
  while ((i = haystack.indexOf(needle, i)) >= 0) { n++; i += needle.length; }
  return n;
}

export function applyLiteral(source, entry) {
  const prop = entry.prop.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const from = `${entry.prop}:"${jsStringInner(entry.en)}"`;
  const to = `${entry.prop}:"${jsStringInner(entry.zh)}"`;
  const count = countOccurrences(source, from);
  if (count === 0) return { source, count: 0 };
  return { source: source.split(from).join(to), count };
}

export function applyExact(source, from, to) {
  const count = countOccurrences(source, from);
  if (count === 0) return { source, count: 0 };
  return { source: source.split(from).join(to), count };
}

export function parseSyntax(source, name) {
  try {
    new vm.Script(source, { filename: name });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e && e.stack || e) };
  }
}

export function loadDicts(pack) {
  const dicts = {};
  for (const ns of NAMESPACES) {
    const p = path.join(pack, 'locales', 'zh_CN', `${ns}.json`);
    if (!fs.existsSync(p)) throw new Error(`missing ${p}`);
    dicts[ns] = JSON.parse(read(p));
  }
  return dicts;
}

export function loadHardcoded(pack) {
  const p = path.join(pack, 'hardcoded', 'ui.json');
  if (!fs.existsSync(p)) return { entries: [], exacts: [] };
  return JSON.parse(read(p));
}

export function versionOf(app) {
  return JSON.parse(read(path.join(app, 'resources', 'app', 'package.json'))).version;
}