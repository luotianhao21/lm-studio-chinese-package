#!/usr/bin/env node
// Deep UI scan: walks settings tabs, developer tabs, model loader and panels, collecting visible text.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const PORT = arg('port', '9223');
const OUT = arg('out', 'E:\\Program Index\\LMStudio-zh-CN-0.4.30\\verify');
fs.mkdirSync(path.join(OUT, 'deep'), { recursive: true });

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && /index\.html/.test(t.url)) || list.find((t) => t.type === 'page');
if (!page) throw new Error('no page target');
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const ready = new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const { res, rej } = pending.get(m.id); pending.delete(m.id);
    if (m.error) rej(new Error(JSON.stringify(m.error))); else res(m.result);
  }
};
const send = (method, params = {}) => new Promise((res, rej) => {
  const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params }));
});
await ready;
await send('Runtime.enable');
await send('Page.enable');

const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.value;

const COLLECT = String.raw`(() => {
  const visible = (el) => {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
    return true;
  };
  const skip = (el) => el.closest('script,style,noscript,pre,code,textarea,input,select,[contenteditable="true"],.monaco-editor,.xterm');
  const out = [], seen = new Set();
  const push = (text, kind, el) => {
    text = String(text || '').replace(/\s+/g, ' ').trim();
    if (!text || text.length > 300) return;
    const key = kind + '|' + text;
    if (seen.has(key)) return; seen.add(key);
    out.push({ text, kind, tag: el?.tagName || '', cls: String(el?.className || '').slice(0, 80) });
  };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const n = w.currentNode, el = n.parentElement;
    if (!el || skip(el) || !visible(el)) continue;
    push(n.textContent, 'text', el);
  }
  for (const el of document.querySelectorAll('[placeholder],[title],[aria-label],[alt]')) {
    if (skip(el) || !visible(el)) continue;
    for (const a of ['placeholder','title','aria-label','alt']) {
      const v = el.getAttribute(a); if (v) push(v, a, el);
    }
  }
  return JSON.stringify({ url: location.href, count: out.length, items: out });
})()`;

const CLICK = (label) => `(() => {
  const label = ${JSON.stringify(label)};
  const norm = (s) => String(s || '').replace(/\\s+/g, ' ').trim();
  const els = [...document.querySelectorAll('button,a,[role="button"],[role="tab"],[role="menuitem"],[role="option"],label,div[tabindex]')];
  const exact = els.find((e) => norm(e.innerText) === label || norm(e.getAttribute('aria-label')) === label || norm(e.getAttribute('title')) === label);
  const partial = els.find((e) => (norm(e.innerText) || '').includes(label) || (norm(e.getAttribute('aria-label')) || '').includes(label) || (norm(e.getAttribute('title')) || '').includes(label));
  const el = exact || partial;
  if (!el) return JSON.stringify({ clicked: false, label });
  el.click();
  return JSON.stringify({ clicked: true, label, tag: el.tagName, text: norm(el.innerText || el.getAttribute('aria-label') || '').slice(0, 80) });
})()`;

async function click(labels) {
  for (const l of labels) {
    const r = JSON.parse(await ev(CLICK(l)));
    if (r.clicked) return { ok: true, ...r };
  }
  return { ok: false };
}
const wait = (ms = 700) => new Promise((r) => setTimeout(r, ms));

const screens = [];
async function capture(name) {
  const data = JSON.parse(await ev(COLLECT));
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, 'deep', `${name}.png`), Buffer.from(shot.data, 'base64'));
  screens.push({ name, ...data });
  console.log(name, 'texts=' + data.count, 'url=' + data.url);
}

// Close any open settings dialog first.
await click(['关闭设置', 'Close settings']);
await wait(300);

await click(['对话', 'Chat']);
await wait(600);
await capture('chat-empty');

// Chat model loader popover.
await click(['选择要加载的模型', 'Open model loader', '加载模型']);
await wait(800);
await capture('chat-model-loader');
await ev('document.body.click()');
await wait(300);

// Settings tabs.
await click(['设置', 'Settings']);
await wait(700);
await capture('settings-general');
for (const [name, labels] of [
  ['settings-appearance', ['外观', 'Appearance']],
  ['settings-developer', ['开发者', 'Developer']],
  ['settings-chat', ['对话', 'Chat']],
  ['settings-model-defaults', ['模型默认值', 'Model Defaults']],
  ['settings-integrations', ['集成', 'Integrations']],
  ['settings-lm-link', ['LM Link']],
  ['settings-system', ['系统', 'System']],
  ['settings-runtime', ['运行时', 'Runtime']],
  ['settings-hardware', ['硬件', 'Hardware']],
  ['settings-account', ['账户', 'Account']],
]) {
  const r = await click(labels);
  if (!r.ok) { console.log('skip', name); continue; }
  await wait(700);
  await capture(name);
}
await click(['关闭设置', 'Close settings']);
await wait(500);

// Developer tabs.
await click(['模型服务器', 'Model Server']);
await wait(700);
await capture('developer-server');
await click(['LM Link']);
await wait(600);
await capture('developer-lm-link');
await click(['开发者文档', 'Developer Docs']);
await wait(600);
await capture('developer-docs');

// Library / model search / downloads.
await click(['资源库', 'Library']);
await wait(600);
await capture('library');
await click(['模型搜索', 'Model Search']);
await wait(700);
await capture('model-search');
await click(['下载', 'Downloads']);
await wait(700);
await capture('downloads');

fs.writeFileSync(path.join(OUT, 'deep-scan.json'), JSON.stringify({ scannedAt: new Date().toISOString(), screens }, null, 2));
console.log('screens=' + screens.length);
ws.close();