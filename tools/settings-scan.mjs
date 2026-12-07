#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const PORT = process.argv.includes('--port') ? process.argv[process.argv.indexOf('--port') + 1] : '9223';
const OUT = 'E:\\Program Index\\LMStudio-zh-CN-0.4.30\\verify';
fs.mkdirSync(path.join(OUT, 'settings'), { recursive: true });

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && /index\.html/.test(t.url));
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const pending = new Map();
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } };
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Runtime.enable'); await send('Page.enable');
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result?.value;
const wait = (ms = 600) => new Promise((r) => setTimeout(r, ms));

const COLLECT = String.raw`(() => {
  const nav = [...document.querySelectorAll('button')].find((b) => (b.innerText || '').trim() === '通用');
  let panel = nav;
  for (let i = 0; i < 6 && panel; i++) panel = panel.parentElement;
  const root = panel || document.body;
  const visible = (el) => { if (!el || !el.isConnected) return false; const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const cs = getComputedStyle(el); return !(cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0'); };
  const skip = (el) => el.closest('script,style,noscript,pre,code,textarea,input,select,[contenteditable="true"],.monaco-editor,.xterm');
  const out = [], seen = new Set();
  const push = (text, kind, el) => { text = String(text || '').replace(/\s+/g, ' ').trim(); if (!text || text.length > 300) return; const k = kind + '|' + text; if (seen.has(k)) return; seen.add(k); out.push({ text, kind, tag: el?.tagName || '', cls: String(el?.className || '').slice(0, 80) }); };
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const n = w.currentNode, el = n.parentElement; if (!el || skip(el) || !visible(el)) continue; push(n.textContent, 'text', el); }
  for (const el of root.querySelectorAll('[placeholder],[title],[aria-label],[alt]')) { if (skip(el) || !visible(el)) continue; for (const a of ['placeholder','title','aria-label','alt']) { const v = el.getAttribute(a); if (v) push(v, a, el); } }
  return JSON.stringify({ url: location.href, count: out.length, items: out });
})()`;

async function clickAt(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}
async function capture(name) {
  const data = JSON.parse(await ev(COLLECT));
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, 'settings', `${name}.png`), Buffer.from(shot.data, 'base64'));
  console.log(name, 'texts=' + data.count);
  return { name, ...data };
}

// Close any open settings with Escape.
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await wait(400);
// Open settings via the gear button aria-label.
const opened = await ev(`(() => { const e = document.querySelector('[aria-label="应用设置"], [aria-label="App Settings"]'); if (!e) return false; e.click(); return true; })()`);
console.log('opened=' + opened);
await wait(800);

const tabs = [
  ['01-general', 94], ['02-appearance', 124], ['03-developer', 155], ['04-chat', 185],
  ['05-model-defaults', 217], ['06-integrations', 248], ['07-lm-link', 279],
  ['08-system', 315], ['09-runtime', 346], ['10-hardware', 377], ['11-account', 650],
];
const screens = [];
for (const [name, y] of tabs) {
  await clickAt(200, y);
  await wait(650);
  screens.push(await capture(name));
}
fs.writeFileSync(path.join(OUT, 'settings-scan.json'), JSON.stringify({ screens }, null, 2));
ws.close();