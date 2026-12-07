/* LM Studio zh-CN IPC bridge (main process side). Appended by apply.mjs.
 * Renderer file:// fetch to localhost is blocked by CORS; this bridge keeps
 * translation requests in the main process and returns the response body.
 */
;(() => {
  try {
    const electron = require('electron');
    const { ipcMain } = electron;
    if (!ipcMain || ipcMain.__zhTranslateBridgeInstalled) return;
    ipcMain.__zhTranslateBridgeInstalled = true;

    const MAX_BODY = 512 * 1024;
    const LOOPBACK = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?\//i;

    ipcMain.handle('zh-translate:request', async (_event, payload) => {
      let timer;
      try {
        const { url, method = 'POST', headers = {}, body, allowExternal = false } = payload || {};
        if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
          return { ok: false, status: 0, error: 'invalid-url' };
        }
        if (!allowExternal && !LOOPBACK.test(url)) {
          return { ok: false, status: 0, error: 'external-endpoint-blocked' };
        }
        if (typeof body === 'string' && body.length > MAX_BODY) {
          return { ok: false, status: 0, error: 'request-body-too-large' };
        }
        const fetchFn = (electron.net && typeof electron.net.fetch === 'function')
          ? electron.net.fetch.bind(electron.net)
          : globalThis.fetch;
        if (typeof fetchFn !== 'function') return { ok: false, status: 0, error: 'no-fetch' };
        const controller = new AbortController();
        timer = setTimeout(() => controller.abort(), 30000);
        const res = await fetchFn(url, {
          method,
          headers,
          body: method === 'GET' ? undefined : body,
          signal: controller.signal,
        });
        const text = await res.text();
        return { ok: res.ok, status: res.status, body: text };
      } catch (e) {
        return { ok: false, status: 0, error: String((e && e.message) || e) };
      } finally {
        if (timer) clearTimeout(timer);
      }
    });
  } catch (e) {
    try { console.warn('[zh-bridge:main]', e); } catch { /* ignore */ }
  }
})();