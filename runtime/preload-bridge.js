/* LM Studio zh-CN IPC bridge (preload side). Appended by apply.mjs. */
;(() => {
  try {
    const { contextBridge, ipcRenderer } = require('electron');
    if (!contextBridge || !ipcRenderer) return;
    if (window.__zhTranslateBridge) return;
    contextBridge.exposeInMainWorld('__zhTranslateBridge', {
      request: (payload) => ipcRenderer.invoke('zh-translate:request', payload),
    });
  } catch (e) {
    try { console.warn('[zh-bridge:preload]', e); } catch { /* ignore */ }
  }
})();