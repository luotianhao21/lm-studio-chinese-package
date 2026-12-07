/* LM Studio zh-CN dynamic content translator (docs / model cards / extensions / tools).
 * Loaded by index.html after the app bundle. No React internals; DOM-only.
 */
(() => {
  if (window.__zhDynamicLoaded) return;
  window.__zhDynamicLoaded = true;

  const LS_KEY = 'lmstudio-zh-dynamic-v1';
  const CACHE_KEY = 'lmstudio-zh-dynamic-cache-v1';
  const MAX_CACHE = 3000;
  const GLOSSARY = [
    'Chat=对话', 'Chat Template=聊天模板', 'Runtime=运行时', 'Developer Docs=开发者文档',
    'Local Server=本地服务器', 'API Server=API 服务器', 'Endpoint=端点', 'Artifact=制品',
    'Token=Token', 'Extension Pack=扩展包', 'Engine=引擎', 'Framework=框架',
    'Model Defaults=模型默认值', 'Context Length=上下文长度', 'GPU Offload=GPU 卸载',
    'KV Cache=KV 缓存', 'Quantization=量化', 'Speculative Decoding=推测解码',
    'Guardrails=防护', 'Preset=预设', 'Prompt=提示词', 'System Prompt=系统提示词',
    'Embedding=嵌入', 'TTFT=首 Token 延迟', 'Split View=分屏视图',
  ].join('; ');

  const DEFAULTS = {
    enabled: true,
    backend: 'lmstudio',
    endpoint: 'http://127.0.0.1:1234/api/v1/chat',
    model: '',
    apiKey: '',
    batch: 8,
  };

  let cfg = { ...DEFAULTS };
  try { cfg = { ...cfg, ...(JSON.parse(localStorage.getItem(LS_KEY) || '{}') || {}) }; } catch { /* ignore */ }

  let cache = {};
  try { cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') || {}; } catch { cache = {}; }
  let cacheDirty = false;
  let cacheTimer = 0;
  let running = false;
  let statusKind = '';
  let lastError = '';
  let queueTimer = 0;
  let observer = null;
  let scanTimer = 0;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  const ROOT_SELECTORS = [
    'article',
    '[data-docs-content]',
    '[class*="docs-content"]',
    '[class*="markdown-body"]',
    '[class*="prose"]',
    '[class*="readme"]',
    '[class*="model-description"]',
    '[data-testid*="readme"]',
    '[data-testid*="description"]',
    '[class*="extension"]',
    '[data-testid*="extension"]',
    '[data-testid*="tool"]',
    '[class*="tool-description"]',
  ];

  const BLOCK_SELECTOR = 'p,li,h1,h2,h3,h4,h5,h6,td,th,figcaption,blockquote';
  const EXCLUDE_SELECTOR = [
    'pre', 'code', 'kbd', 'samp', 'textarea', 'input', 'select',
    '[contenteditable="true"]', '.monaco-editor', '.xterm',
    '[data-message-role]', '[class*="chat-cell"]', '[class*="chat-message"]',
    '[class*="log"]', '[class*="zh-dyn"]',
  ].join(',');

  const tokenRe = /⟦(\d+)⟧/g;

  function saveCfg() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(cfg)); } catch { /* ignore */ }
  }

  function saveCacheSoon() {
    if (!cacheDirty) return;
    clearTimeout(cacheTimer);
    cacheTimer = setTimeout(() => {
      try {
        const keys = Object.keys(cache);
        if (keys.length > MAX_CACHE) {
          for (const k of keys.slice(0, keys.length - MAX_CACHE)) delete cache[k];
        }
        localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
        cacheDirty = false;
      } catch { /* ignore quota */ }
    }, 400);
  }

  function hash(str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36) + '-' + str.length.toString(36);
  }

  function cacheKey(text) {
    return [cfg.backend, cfg.endpoint, cfg.model || 'auto', hash(text)].join('|');
  }

  function cacheGet(text) {
    const v = cache[cacheKey(text)];
    return typeof v === 'string' ? v : '';
  }

  function cacheSet(text, zh) {
    cache[cacheKey(text)] = zh;
    cacheDirty = true;
    saveCacheSoon();
  }

  function hasCjk(s) { return /[\u3400-\u9fff]/.test(s); }
  function cjkRatio(s) {
    if (!s) return 0;
    const m = s.match(/[\u3400-\u9fff]/g);
    return (m ? m.length : 0) / s.length;
  }
  function visible(el) {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0';
  }

  function excluded(el) {
    return !!el.closest(EXCLUDE_SELECTOR);
  }

  function roots() {
    const out = [];
    for (const sel of ROOT_SELECTORS) {
      for (const el of $$(sel)) {
        if (!visible(el) || excluded(el)) continue;
        out.push(el);
      }
    }
    // Keep outermost roots only (avoid translating the same block twice).
    return out.filter((el) => !out.some((other) => other !== el && other.contains(el)));
  }

  function encodeBlock(el) {
    const nodes = [];
    const parts = [];
    const walk = (parent) => {
      for (const node of parent.childNodes) {
        if (node.nodeType === Node.TEXT_NODE) {
          parts.push(node.nodeValue);
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          if (node.matches(EXCLUDE_SELECTOR)) {
            parts.push(node.textContent || '');
          } else if (node.matches('p,li,div,ul,ol,table,section,article,h1,h2,h3,h4,h5,h6,blockquote')) {
            parts.push(node.textContent || '');
          } else {
            const i = nodes.length;
            nodes.push(node.cloneNode(true));
            parts.push(`⟦${i}⟧`);
          }
        }
      }
    };
    walk(el);
    return { text: parts.join(''), nodes };
  }

  function renderBlock(el, zh, nodes) {
    const frag = document.createDocumentFragment();
    let last = 0;
    let m;
    tokenRe.lastIndex = 0;
    while ((m = tokenRe.exec(zh))) {
      if (m.index > last) frag.appendChild(document.createTextNode(zh.slice(last, m.index)));
      const node = nodes[Number(m[1])];
      if (node) frag.appendChild(node.cloneNode(true));
      last = m.index + m[0].length;
    }
    if (last < zh.length) frag.appendChild(document.createTextNode(zh.slice(last)));
    el.replaceChildren(frag);
    el.setAttribute('data-zh-done', '1');
  }

  function restoreAll() {
    const done = $$('[data-zh-done]').sort((a, b) => {
      const ar = a.compareDocumentPosition(b);
      return (ar & Node.DOCUMENT_POSITION_CONTAINS) ? 1 : -1;
    });
    for (const el of done) {
      try {
        const html = el.getAttribute('data-zh-original');
        if (html != null) el.innerHTML = decodeURIComponent(html);
        el.removeAttribute('data-zh-done');
        el.removeAttribute('data-zh-original');
      } catch { /* ignore */ }
    }
  }

  function collect(manual) {
    const out = [];
    const vh = window.innerHeight || 800;
    for (const root of roots()) {
      for (const el of $$(BLOCK_SELECTOR, root)) {
        if (el.hasAttribute('data-zh-done') || excluded(el) || !visible(el)) continue;
        if (el.querySelector('p,li,div,ul,ol,table,section,article')) continue;
        if (!manual) {
          const r = el.getBoundingClientRect();
          if (r.bottom < -vh || r.top > vh * 2.5) continue;
        }
        const encoded = encodeBlock(el);
        const text = encoded.text.replace(/\s+/g, ' ').trim();
        if (text.length < 8 || text.length > 2000) continue;
        if (!/[A-Za-z]{3,}/.test(text)) continue;
        if (cjkRatio(text) > 0.18) continue;
        if (/^https?:\/\//i.test(text) || /^[\w./:-]+\.(js|json|md|png|jpg|webp)$/i.test(text)) continue;
        const cached = cacheGet(text);
        if (cached) {
          try {
            el.setAttribute('data-zh-original', encodeURIComponent(el.innerHTML));
            renderBlock(el, cached, encoded.nodes);
            continue;
          } catch { /* ignore */ }
        }
        out.push({ el, text, nodes: encoded.nodes });
        if (out.length >= (manual ? 80 : 30)) break;
      }
      if (out.length >= (manual ? 80 : 30)) break;
    }
    return out;
  }

  async function bridgeRequest({ url, method = 'POST', headers = {}, body, allowExternal = false }) {
    if (window.__zhTranslateBridge && typeof window.__zhTranslateBridge.request === 'function') {
      const res = await window.__zhTranslateBridge.request({ url, method, headers, body, allowExternal });
      if (res && typeof res === 'object') return res;
    }
    const r = await fetch(url, { method, headers, body });
    return { ok: r.ok, status: r.status, body: await r.text() };
  }

  async function resolveModel() {
    if (cfg.model) return cfg.model;
    const base = cfg.endpoint.replace(/\/chat(?:\/completions)?\/?$/, '');
    const url = base + '/models';
    const res = await bridgeRequest({ url, method: 'GET' });
    if (!res.ok) throw new Error(`模型列表请求失败 (${res.status})`);
    const data = JSON.parse(res.body);
    const list = Array.isArray(data?.models) ? data.models
      : Array.isArray(data?.data) ? data.data
      : Array.isArray(data) ? data : [];
    const chosen = list.find((m) => m.type === 'llm') || null;
    if (!chosen) throw new Error('没有已加载的 LLM 模型，请先在模型服务器中加载一个对话模型');
    cfg.model = chosen.key || chosen.id || chosen.model_key || chosen.identifier || '';
    saveCfg();
    const modelInput = $('#zh-dyn-model');
    if (modelInput) modelInput.value = cfg.model;
    return cfg.model;
  }

  function promptFor(items) {
    return [
      'You are a precise translator for the LM Studio desktop application.',
      'Translate English UI prose, documentation prose, model descriptions and extension descriptions into Simplified Chinese.',
      'Rules:',
      '- Keep code, commands, URLs, file paths, endpoint paths, JSON keys, model names, product names, acronyms and placeholders like ⟦0⟧ unchanged.',
      '- Keep Markdown formatting and inline code exactly.',
      '- Use the glossary exactly: ' + GLOSSARY,
      '- Do not add explanations. Do not translate text that is already Chinese.',
      '- Return ONLY valid JSON: {"items":[{"id":<number>,"zh":"<translated text>"}]}',
      'Items:',
      JSON.stringify(items.map((x) => ({ id: x.id, text: x.text }))),
    ].join('\n');
  }

  function parseJsonItems(content) {
    if (!content) return [];
    let s = String(content).trim();
    s = s.replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
    const start = s.indexOf('[');
    const end = s.lastIndexOf(']');
    let arr = null;
    if (start >= 0 && end > start) {
      try { arr = JSON.parse(s.slice(start, end + 1)); } catch { /* ignore */ }
    }
    if (!arr) {
      const os = s.indexOf('{');
      const oe = s.lastIndexOf('}');
      if (os >= 0 && oe > os) {
        try {
          const obj = JSON.parse(s.slice(os, oe + 1));
          arr = obj.items || obj.translations || obj.data || null;
        } catch { /* ignore */ }
      }
    }
    if (!Array.isArray(arr)) return [];
    return arr.filter((x) => x && typeof x.zh === 'string');
  }

  async function translateBatch(batch) {
    const items = batch.map((b, i) => ({ id: i, text: b.text }));
    const model = await resolveModel();
    const headers = { 'Content-Type': 'application/json' };
    if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
    const maxTokens = Math.min(4096, 800 + items.reduce((n, x) => n + x.text.length, 0));
    const systemPrompt = 'You translate English software UI and documentation into Simplified Chinese. Output JSON only.';
    const userPrompt = promptFor(items);
    // LM Studio native REST v1 uses input/system_prompt/max_output_tokens;
    // OpenAI-compatible endpoints use messages/max_tokens.
    const nativeV1 = /\/api\/v1\/chat(?:\?|$)/.test(cfg.endpoint);
    const body = JSON.stringify(nativeV1
      ? {
          model,
          input: userPrompt,
          system_prompt: systemPrompt,
          temperature: 0,
          max_output_tokens: maxTokens,
          stream: false,
        }
      : {
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0,
          max_tokens: maxTokens,
          stream: false,
        });
    const res = await bridgeRequest({ url: cfg.endpoint, method: 'POST', headers, body, allowExternal: cfg.backend === 'openai' });
    if (!res.ok) {
      let detail = '';
      try {
        const e = JSON.parse(res.body);
        detail = e?.error?.message || e?.message || '';
        if (!detail && e?.error?.param) detail = e.error.param;
      } catch { /* ignore */ }
      if (/Failed to load model|Engine protocol startup was aborted/i.test(detail)) {
        throw new Error('模型加载被中止：请在模型服务器确认模型已完成加载（必要时降低 GPU 卸载/上下文）后重试');
      }
      throw new Error(`翻译请求失败 (${res.status})${detail ? ': ' + detail : ''}`);
    }
    let parsed;
    try { parsed = JSON.parse(res.body); } catch { throw new Error('翻译响应不是 JSON'); }
    let content = '';
    if (Array.isArray(parsed?.output)) {
      content = parsed.output
        .filter((x) => x && (x.type === 'message' || typeof x.content === 'string'))
        .map((x) => (typeof x.content === 'string' ? x.content : ''))
        .join('\n');
    } else if (typeof parsed?.output === 'string') {
      content = parsed.output;
    } else {
      content = parsed?.choices?.[0]?.message?.content
        ?? parsed?.choices?.[0]?.text
        ?? parsed?.content
        ?? '';
    }
    const out = parseJsonItems(content);
    if (!out.length) throw new Error('翻译结果为空');
    let applied = 0;
    for (const item of out) {
      const idx = Number(item.id);
      const b = batch[idx];
      if (!b) continue;
      const srcTokens = (b.text.match(tokenRe) || []).length;
      const dstTokens = (item.zh.match(tokenRe) || []).length;
      if (srcTokens !== dstTokens) continue;
      if (!hasCjk(item.zh)) continue;
      if (cjkRatio(item.zh) < 0.08) continue;
      try {
        b.el.setAttribute('data-zh-original', encodeURIComponent(b.el.innerHTML));
        renderBlock(b.el, item.zh, b.nodes);
        cacheSet(b.text, item.zh);
        applied++;
      } catch { /* ignore */ }
    }
    return applied;
  }

  async function run(manual = false) {
    if (!cfg.enabled || running) return;
    const blocks = collect(manual);
    if (!blocks.length) {
      if (manual) setStatus('当前页没有需要翻译的英文内容', 'ok');
      return;
    }
    running = true;
    setStatus(`正在翻译 ${blocks.length} 段…`, 'busy');
    let done = 0;
    let failed = 0;
    const size = Math.max(1, Math.min(12, Number(cfg.batch) || 8));
    for (let i = 0; i < blocks.length; i += size) {
      const batch = blocks.slice(i, i + size);
      try {
        const applied = await translateBatch(batch);
        done += applied;
      } catch (e) {
        failed += batch.length;
        lastError = String(e && e.message || e);
        if (/没有已加载|模型列表请求失败|翻译请求失败/.test(lastError)) {
          running = false;
          setStatus(lastError, 'warn');
          return;
        }
      }
      setStatus(`已翻译 ${done} 段${failed ? `，失败 ${failed} 段` : ''}`, failed ? 'warn' : 'busy');
      if (i + size < blocks.length) await new Promise((r) => setTimeout(r, 120));
    }
    running = false;
    setStatus(`完成：${done} 段${failed ? `，失败 ${failed} 段` : ''}${lastError ? ` · ${lastError}` : ''}`, failed ? 'warn' : 'ok');
  }

  function schedule(manual = false) {
    clearTimeout(queueTimer);
    queueTimer = setTimeout(() => run(manual), manual ? 0 : 650);
  }

  function setStatus(text, kind = '') {
    statusKind = kind;
    const el = $('#zh-dyn-status');
    if (el) { el.textContent = text; el.dataset.kind = kind; }
  }

  function el(tag, attrs = {}, text = '') {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') n.className = v;
      else if (k === 'style') n.setAttribute('style', v);
      else n.setAttribute(k, v);
    }
    if (text) n.textContent = text;
    return n;
  }

  function renderPanel() {
    const panel = $('#zh-dyn-panel');
    if (!panel) return;
    panel.innerHTML = '';
    panel.appendChild(el('div', { class: 'zh-dyn-title' }, '动态内容翻译'));
    panel.appendChild(el('div', { class: 'zh-dyn-sub' }, '文档 · 模型简介 · 扩展 · 工具'));

    const row = (label, node) => {
      const r = el('label', { class: 'zh-dyn-row' });
      r.appendChild(el('span', {}, label));
      r.appendChild(node);
      return r;
    };

    const enabled = el('input', { type: 'checkbox' });
    enabled.checked = !!cfg.enabled;
    enabled.onchange = () => { cfg.enabled = enabled.checked; saveCfg(); if (!cfg.enabled) restoreAll(); else schedule(); };
    panel.appendChild(row('启用', enabled));

    const backend = el('select');
    for (const [v, t] of [['lmstudio', '本机 LM Studio'], ['openai', 'OpenAI 兼容']]) {
      const o = el('option', { value: v }, t);
      if (cfg.backend === v) o.selected = true;
      backend.appendChild(o);
    }
    backend.onchange = () => {
      cfg.backend = backend.value;
      cfg.endpoint = cfg.backend === 'lmstudio'
        ? 'http://127.0.0.1:1234/api/v1/chat'
        : 'https://api.openai.com/v1/chat/completions';
      cfg.model = '';
      saveCfg(); renderPanel();
    };
    panel.appendChild(row('后端', backend));

    const endpoint = el('input', { type: 'text', value: cfg.endpoint, spellcheck: 'false' });
    endpoint.onchange = () => { cfg.endpoint = endpoint.value.trim(); cfg.model = ''; saveCfg(); };
    panel.appendChild(row('端点', endpoint));

    const model = el('input', { id: 'zh-dyn-model', type: 'text', value: cfg.model, placeholder: '留空自动选择', spellcheck: 'false' });
    model.onchange = () => { cfg.model = model.value.trim(); saveCfg(); };
    panel.appendChild(row('模型', model));

    const key = el('input', { type: 'password', value: cfg.apiKey, placeholder: '仅外部后端需要', spellcheck: 'false' });
    key.onchange = () => { cfg.apiKey = key.value; saveCfg(); };
    panel.appendChild(row('API Key', key));

    const actions = el('div', { class: 'zh-dyn-actions' });
    const mk = (t, fn) => { const b = el('button', { type: 'button' }, t); b.onclick = fn; return b; };
    actions.appendChild(mk('翻译当前页', () => schedule(true)));
    actions.appendChild(mk('清除本页', () => { restoreAll(); setStatus('已恢复原文', 'ok'); }));
    actions.appendChild(mk('测试连接', async () => {
      try { setStatus('正在连接…', 'busy'); await resolveModel(); setStatus('连接成功：' + (cfg.model || '自动'), 'ok'); }
      catch (e) { setStatus('连接失败：' + (e.message || e), 'warn'); }
    }));
    actions.appendChild(mk('清除缓存', () => {
      cache = {}; cacheDirty = false;
      try { localStorage.removeItem(CACHE_KEY); } catch { /* ignore */ }
      setStatus('缓存已清除', 'ok');
    }));
    panel.appendChild(actions);
    panel.appendChild(el('div', { id: 'zh-dyn-status', class: 'zh-dyn-status' }, '待命'));
    if (lastError) setStatus('最近错误：' + lastError, 'warn');
  }

  function buildUi() {
    if ($('#zh-dyn-root')) return;
    const root = el('div', { id: 'zh-dyn-root', class: 'zh-dyn' });
    const btn = el('button', { id: 'zh-dyn-toggle', type: 'button', title: '动态内容翻译' }, '译');
    const panel = el('div', { id: 'zh-dyn-panel', class: 'zh-dyn-panel', hidden: 'hidden' });
    btn.onclick = (e) => {
      e.stopPropagation();
      panel.hidden = !panel.hidden;
      if (!panel.hidden) renderPanel();
    };
    panel.addEventListener('click', (e) => e.stopPropagation());
    root.appendChild(btn);
    root.appendChild(panel);
    document.body.appendChild(root);
    renderPanel();
  }

  const FIXED_LABELS = new Map([
    ['Info', '信息'],
    ['Load', '加载'],
    ['Inference', '推理'],
    ['READY', '就绪'],
    ['LOADING', '加载中'],
    ['Loading', '加载中'],
    ['Ready', '就绪'],
    ['Processing prompt', '处理提示词中'],
    ['Unloading', '卸载中'],
    ['Reload needed', '需要重新加载'],
    ['Tool use', '工具调用'],
    ['RELOAD NEEDED', '需要重新加载'],
    ['Context and Offload', '上下文与卸载'],
    ['Advanced', '高级'],
    ['Idle TTL', '空闲 TTL'],
    ['Model Parameters', '模型参数'],
    ['Preset', '预设'],
    ['Select a preset...', '选择一个预设…'],
    ['Save preset as...', '另存为预设…'],
    ['System Prompt', '系统提示词'],
    ['Custom Fields', '自定义字段'],
    ['Reasoning Effort', '推理力度'],
    ['Enable Thinking', '启用思考'],
    ['Preserve Thinking', '保留思考'],
    ['Reasoning', '推理'],
    ['Sampling', '采样'],
    ['Install', '安装'],
    ['Filter plugins...', '筛选插件…'],
    ['Send a message to the model...', '向模型发送消息…'],
    ['Toggle integration on to show options', '开启集成后显示选项'],
    ['Controls how much reasoning the model should perform.', '控制模型应投入多少推理。'],
    ['Controls whether the model will think before replying. Turned off automatically when Reasoning Effort is Off.', '控制模型回复前是否思考；推理力度为“关闭”时会自动禁用。'],
    ['Preserves reasoning content in prior assistant turns.', '保留此前助手轮次中的推理内容。'],
  ]);

  const PLACEHOLDERS = new Map([
    ['Send a message to the model...', '向模型发送消息…'],
    ['Filter plugins...', '筛选插件…'],
  ]);

  function translatePlaceholders() {
    for (const el of document.querySelectorAll('textarea[placeholder],input[placeholder]')) {
      if (el.closest('#zh-dyn-root')) continue;
      const value = el.getAttribute('placeholder');
      const zh = PLACEHOLDERS.get(value);
      if (zh) el.setAttribute('placeholder', zh);
    }
  }

  function translateFixedLabels() {
    if (!document.body) return;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || parent.closest('#zh-dyn-root,pre,code,textarea,select,[contenteditable]')) continue;
      const raw = node.nodeValue || '';
      const text = raw.trim();
      if (!text || /[\u4e00-\u9fff]/.test(text)) continue;
      let zh = FIXED_LABELS.get(text);
      if (!zh) {
        const thought = text.match(/^Thought for (.+) seconds$/);
        if (thought) zh = '思考了 ' + thought[1] + ' 秒';
      }
      if (!zh) {
        const m = text.match(/^(LOADING|PROCESSING PROMPT|UNLOADING)(\b.*)?$/);
        if (m) zh = ({ LOADING: '加载中', 'PROCESSING PROMPT': '处理提示词中', UNLOADING: '卸载中' })[m[1]] + (m[2] || '');
      }
      if (!zh) continue;
      node.nodeValue = raw.replace(text, zh);
    }
  }

  function start() {
    buildUi();
    if (!cfg.enabled) { setStatus('已关闭', ''); return; }
    translateFixedLabels();
    translatePlaceholders();
    observer = new MutationObserver((mutations) => {
      if (!cfg.enabled) return;
      const own = (node) => {
        if (!node) return false;
        if (node.nodeType === Node.ELEMENT_NODE) return node.id === 'zh-dyn-root' || !!node.closest('#zh-dyn-root');
        return !!node.parentElement?.closest('#zh-dyn-root');
      };
      const relevant = mutations.some((m) => !own(m.target) && !own(m.target.parentElement));
      if (!relevant) return;
      translateFixedLabels();
      translatePlaceholders();
      clearTimeout(scanTimer);
      scanTimer = setTimeout(() => schedule(), 800);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    window.addEventListener('scroll', () => schedule(), { passive: true });
    window.addEventListener('hashchange', () => {
      restoreAll();
      setTimeout(() => schedule(), 700);
    });
    setTimeout(() => schedule(), 1200);
    setTimeout(async () => {
      if (!cfg.enabled) return;
      try {
        const m = await resolveModel();
        setStatus('已连接翻译模型：' + m, 'ok');
      } catch (e) {
        setStatus('未连接翻译模型：' + (e.message || e), 'warn');
      }
    }, 2200);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();