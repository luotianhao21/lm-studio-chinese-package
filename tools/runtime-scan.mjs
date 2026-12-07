#!/usr/bin/env node
// Minimal CDP scanner for LM Studio (Electron). Requires the app started with --remote-debugging-port=9223.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const PORT = arg('port', '9223');
const OUT = arg('out', path.join('E:\\Program Index\\LMStudio-zh-CN-0.4.30', 'verify'));
const ONLY = arg('only', '');
fs.mkdirSync(path.join(OUT, 'screenshots'), { recursive: true });

async function targets() {
  const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
  return r.json();
}

function connect(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const pending = new Map();
  const ready = new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    let m;
    try { m = JSON.parse(ev.data); } catch { return; }
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) rej(new Error(JSON.stringify(m.error)));
      else res(m.result);
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const i = ++id;
    pending.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  return { ws, ready, send, close: () => ws.close() };
}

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
  const out = [];
  const seen = new Set();
  const push = (text, kind, el) => {
    text = String(text || '').replace(/\s+/g, ' ').trim();
    if (!text || text.length > 240) return;
    if (!/[A-Za-z]{2,}/.test(text)) return;
    const key = kind + '|' + text;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ text, kind, tag: el?.tagName || '', cls: String(el?.className || '').slice(0, 100) });
  };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const n = w.currentNode;
    const el = n.parentElement;
    if (!el || skip(el) || !visible(el)) continue;
    push(n.textContent, 'text', el);
  }
  for (const el of document.querySelectorAll('[placeholder],[title],[aria-label],[alt]')) {
    if (skip(el) || !visible(el)) continue;
    for (const a of ['placeholder', 'title', 'aria-label', 'alt']) {
      const v = el.getAttribute(a);
      if (v) push(v, a, el);
    }
  }
  return JSON.stringify({ url: location.href, title: document.title, count: out.length, items: out });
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

async function evaluate(c, expression) {
  const r = await c.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  return r.result?.value;
}

async function main() {
  const list = await targets();
  const pages = list.filter((t) => t.type === 'page');
  const page = pages.find((t) => /index\.html/.test(t.url)) || pages[0];
  if (!page) throw new Error('no page target');
  const c = connect(page.webSocketDebuggerUrl);
  await c.ready;
  await c.send('Runtime.enable');
  await c.send('Page.enable');
  const screens = [];

  async function capture(name) {
    const raw = await evaluate(c, COLLECT);
    const data = JSON.parse(raw);
    const shot = await c.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, 'screenshots', `${name}.png`), Buffer.from(shot.data, 'base64'));
    screens.push({ name, ...data });
    console.log(name, 'texts=' + data.count, 'url=' + data.url);
  }

  const nav = [
    ['01-chat', ['对话', 'Chat']],
    ['02-model-search', ['模型搜索', 'Model Search', '发现', 'Discover']],
    ['03-library', ['资源库', 'Library', '我的模型', 'My Models']],
    ['04-developer', ['模型服务器', 'Model Server', '开发者', 'Developer']],
    ['05-downloads', ['下载', 'Downloads']],
    ['06-settings', ['设置', 'Settings']],
    ['07-mission-control', ['任务控制中心', 'Mission Control']],
    ['08-model-loader', ['打开模型加载器', 'Open model loader', '加载模型', 'Load Model']],
  ];

  for (const [name, labels] of nav) {
    if (ONLY && !name.includes(ONLY)) continue;
    if (labels.length) {
      let clicked = false;
      for (const l of labels) {
        const r = JSON.parse(await evaluate(c, CLICK(l)));
        if (r.clicked) { clicked = true; break; }
      }
      if (!clicked) console.log('skip', name, 'no label');
      await new Promise((r) => setTimeout(r, 900));
    }
    await capture(name);
  }

  fs.writeFileSync(path.join(OUT, 'runtime-scan.json'), JSON.stringify({ scannedAt: new Date().toISOString(), port: PORT, screens }, null, 2));
  c.close();
}

main().catch((e) => { console.error(e); process.exit(1); });