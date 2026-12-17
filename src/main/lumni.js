// Passive Lumni.live chat watcher: lets the user log into / watch any channel on app.lumni.live
// in a persistent Electron window and mirrors messages from "lord" or the user's own name into
// speech bubbles above the chosen desktop pet.
const { BrowserWindow, app } = require('electron');

const LUMNI_URL = 'https://app.lumni.live';

function norm(s) {
  return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function matchList(raw) {
  return String(raw || '').split(',').map(norm).filter(Boolean);
}

function nameMatches(sender, list) {
  const s = norm(sender);
  if (!s || !list.length) return false;
  return list.some(m => s === m || s.includes(m));
}

const HOOK_SCRIPT = `(() => {
  if (window.__pofudukLumniHooked) return true;
  window.__pofudukLumniHooked = true;
  const q = window.__pofudukLumniQ = window.__pofudukLumniQ || [];
  const seen = new Set();
  const pushMsg = (sender, text, id) => {
    const s = String(sender || '').trim();
    const t = String(text || '').trim();
    if (!s || !t) return;
    const key = id ? String(id) : (s + '::' + t);
    if (seen.has(key)) return;
    seen.add(key);
    if (seen.size > 400) {
      const first = seen.values().next().value;
      seen.delete(first);
    }
    q.push({ sender: s, text: t });
  };
  const scanPayload = (obj) => {
    if (!obj) return;
    if (Array.isArray(obj)) { for (const x of obj) scanPayload(x); return; }
    if (typeof obj !== 'object') return;
    if (obj.display_name && obj.content && (!obj.type || obj.type === 'chat' || obj.type === 'mesaj' || obj.type === 'message')) {
      pushMsg(obj.display_name, obj.content, obj.id || obj.created_at);
    }
    if (obj.data) scanPayload(obj.data);
    if (obj.record) scanPayload(obj.record);
  };
  const origFetch = window.fetch;
  if (origFetch) {
    window.fetch = async function(...args) {
      const res = await origFetch.apply(this, args);
      try {
        const u = String(typeof args[0] === 'string' ? args[0] : args[0]?.url || '');
        if (u.includes('channel_events') || u.includes('sohbet')) {
          res.clone().json().then(scanPayload).catch(() => {});
        }
      } catch {}
      return res;
    };
  }
  const OrigWS = window.WebSocket;
  if (OrigWS) {
    window.WebSocket = function(url, protocols) {
      const ws = protocols !== undefined ? new OrigWS(url, protocols) : new OrigWS(url);
      ws.addEventListener('message', (ev) => {
        try {
          if (typeof ev.data === 'string' && (ev.data.includes('channel_events') || ev.data.includes('display_name'))) {
            scanPayload(JSON.parse(ev.data));
          }
        } catch {}
      });
      return ws;
    };
    window.WebSocket.prototype = OrigWS.prototype;
  }
  const scanDom = () => {
    const nodes = document.querySelectorAll('[data-sohbet-mesaj], [data-message-id], [class*="sohbet"] li, [class*="chat"] li, [role="log"] > div');
    for (const el of nodes) {
      if (el.dataset.pfSeen) continue;
      const authorEl = el.querySelector('[data-yazar], [data-sender], [class*="ad"], [class*="author"], [class*="name"], strong, b');
      const bodyEl = el.querySelector('[data-icerik], [data-content], [class*="metin"], [class*="text"], [class*="content"], span:last-child');
      if (authorEl && bodyEl && authorEl !== bodyEl) {
        const a = authorEl.textContent.replace(/:$/, '').trim();
        const b = bodyEl.textContent.trim();
        if (a && b && b.length <= 280) { el.dataset.pfSeen = '1'; pushMsg(a, b, el.dataset.messageId || ''); }
      }
    }
  };
  const mo = new MutationObserver(() => scanDom());
  if (document.body) mo.observe(document.body, { childList: true, subtree: true });
  setInterval(scanDom, 2500);
  return true;
})();`;

class LumniWatcher {
  constructor({ settings, onMessage }) {
    this.settings = settings;
    this.onMessage = onMessage;
    this.win = null;
    this.pollTimer = null;
    this.quitting = false;
    app.on('before-quit', () => { this.quitting = true; this.stop(); });
  }

  open({ show = true } = {}) {
    if (this.win && !this.win.isDestroyed()) {
      if (show) { if (this.win.isMinimized()) this.win.restore(); this.win.show(); this.win.focus(); }
      return this.win;
    }
    this.win = new BrowserWindow({
      width: 460, height: 740, title: 'Lumni.live — Sohbet Dinleyici', show,
      autoHideMenuBar: true,
      webPreferences: {
        partition: 'persist:lumni',
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
      },
    });
    this.win.on('close', (e) => {
      if (this.quitting) return;
      e.preventDefault();
      this.win.hide();
    });
    this.win.webContents.on('did-finish-load', () => {
      this.win?.webContents.executeJavaScript(HOOK_SCRIPT).catch(() => {});
    });
    const url = this.settings.get().lumni?.roomUrl || LUMNI_URL;
    this.win.loadURL(url.startsWith('https://') ? url : LUMNI_URL).catch(() => {});
    clearInterval(this.pollTimer);
    this.pollTimer = setInterval(() => this.poll(), 900);
    return this.win;
  }

  async poll() {
    if (!this.win || this.win.isDestroyed() || this.win.webContents.isLoading()) return;
    try {
      await this.win.webContents.executeJavaScript(HOOK_SCRIPT);
      const msgs = await this.win.webContents.executeJavaScript('window.__pofudukLumniQ ? window.__pofudukLumniQ.splice(0, 20) : []');
      if (Array.isArray(msgs) && msgs.length) {
        for (const m of msgs) this.dispatch(m.sender, m.text);
      }
    } catch {}
  }

  dispatch(sender, text) {
    const s = this.settings.get();
    if (s.lumni?.enabled === false) return;
    const lordNames = matchList(s.lumni?.lordMatch || 'lord,bylordwz');
    const myNames = matchList(s.lumni?.myMatch || s.general?.userName || '');
    if (nameMatches(sender, lordNames)) {
      this.onMessage?.({ who: 'lord', target: s.lumni?.lordPet || 'eagle', sender, text });
    } else if (nameMatches(sender, myNames)) {
      this.onMessage?.({ who: 'self', target: s.lumni?.myPet || 'panda', sender, text });
    }
  }

  applySettings(s) {
    if (s.lumni?.autoOpen && (!this.win || this.win.isDestroyed())) {
      this.open({ show: false });
    }
  }

  stop() {
    clearInterval(this.pollTimer);
    this.pollTimer = null;
    if (this.win && !this.win.isDestroyed()) this.win.destroy();
    this.win = null;
  }
}

module.exports = { LumniWatcher, LUMNI_URL };
