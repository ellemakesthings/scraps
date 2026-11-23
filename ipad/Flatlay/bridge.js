// iPad app bridge: runs before the notebook's own scripts, inside the app's web view only.
// - console and errors go to Xcode
// - every IndexedDB write is mirrored to disk by the app (Mirror.swift); if iOS ever clears the web view's storage,
//   the notebook is restored from that mirror on the next launch
// - native extras for the notebook: sticker cut-outs, backups, keyboard avoidance
(() => {
  const native = msg => { try { return webkit.messageHandlers.flatlay.postMessage(msg); } catch (err) { return Promise.reject(err); } };
  const say = (kind, text) => native({ kind, text: String(text) }).catch(() => {});
  // at document start the <html> element may not exist yet
  const rootClass = c => {
    if (document.documentElement) return document.documentElement.classList.add(c);
    new MutationObserver((_, o) => { if (document.documentElement) { document.documentElement.classList.add(c); o.disconnect(); } }).observe(document, { childList: true });
  };
  rootClass("ipad-app");

  // ---------- console ----------
  for (const k of ["log", "info", "warn", "error"]) {
    const orig = console[k].bind(console);
    const str = x => x instanceof Error ? x.stack || x.message : typeof x === "object" ? (() => { try { return JSON.stringify(x); } catch (_) { return String(x); } })() : x;
    console[k] = (...a) => { orig(...a); say(k === "info" ? "log" : k, a.map(str).join(" ")); };
  }
  addEventListener("error", e => say("error", `${e.message} @ ${e.filename}:${e.lineno}`));
  addEventListener("unhandledrejection", e => say("error", `unhandled: ${e.reason?.stack || e.reason}`));

  // crypto.randomUUID needs a secure context; a custom scheme may not count as one everywhere
  if (window.crypto && !crypto.randomUUID) crypto.randomUUID = () =>
    "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));

  // notebook view is the default on iPad (the screen is smaller than a laptop's); the toggle still remembers a change
  try { if (!localStorage.getItem("flatlay.view")) localStorage.setItem("flatlay.view", "notebook"); } catch (_) {}
  navigator.storage?.persist?.().catch(() => {});

  // ---------- an app, not a page: no zoom, no callouts, no grey tap flash ----------
  const fix = () => {
    let vp = document.querySelector('meta[name="viewport"]');
    if (!vp) { vp = document.createElement("meta"); vp.name = "viewport"; document.head.appendChild(vp); }
    vp.content = "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover";
    const css = document.createElement("style");
    css.textContent = `html, body { -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; overscroll-behavior: none; }
      img { -webkit-touch-callout: none; -webkit-user-drag: none; }
      body { transition: transform .28s cubic-bezier(.3,.7,.2,1); }
      html.restoring body { visibility: hidden; }`;
    document.head.appendChild(css);
  };
  document.head ? fix() : addEventListener("DOMContentLoaded", fix);
  // copy written for a laptop: no arrow keys on a bare iPad
  addEventListener("DOMContentLoaded", () => { const h = document.getElementById("hint"); if (h) h.textContent = "tap or drag the cover"; });

  // ---------- the disk mirror ----------
  const DB = "flatlay", TOKEN = "flatlay.mirrorToken";
  const boot = window.__flatlayMirror || { token: null, records: 0 };
  let token = null; try { token = localStorage.getItem(TOKEN); } catch (_) {}
  // storage was cleared (or a backup was just restored): the mirror has a notebook the web view doesn't
  const restoring = !!(boot.records && boot.token && token !== boot.token);
  if (restoring) rootClass("restoring");

  const dirty = new Map(), cleared = new Set();
  let quiet = restoring, timer = 0, flushing = null;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(flush, 1500); };
  const mark = (store, key) => {
    if (quiet || key == null || typeof key === "object") return;
    dirty.set(store + "\u0000" + key, { store, key }); schedule();
  };
  const P = IDBObjectStore.prototype;
  for (const m of ["put", "add"]) {
    const orig = P[m];
    P[m] = function (value, key) {
      const req = orig.apply(this, arguments);
      try { if (this.transaction.db.name === DB) mark(this.name, key ?? (typeof this.keyPath === "string" ? value?.[this.keyPath] : undefined)); } catch (_) {}
      return req;
    };
  }
  { const orig = P.delete; P.delete = function (key) { const req = orig.apply(this, arguments); try { if (this.transaction.db.name === DB) mark(this.name, key); } catch (_) {} return req; }; }
  { const orig = P.clear; P.clear = function () {
      const req = orig.apply(this, arguments);
      try { if (this.transaction.db.name === DB && !quiet) { cleared.add(this.name); for (const [k, d] of dirty) if (d.store === this.name) dirty.delete(k); schedule(); } } catch (_) {}
      return req;
    }; }

  const dbExists = async () => { try { return (await indexedDB.databases()).some(d => d.name === DB); } catch (_) { return true; } };
  const openDB = () => new Promise((res, rej) => { const r = indexedDB.open(DB); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error("blocked")); });
  const localSnapshot = () => { const o = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k !== TOKEN) o[k] = localStorage.getItem(k); } } catch (_) {} return JSON.stringify(o); };

  async function readAll(db, pairs) {   // [{store, key}] → [{store, key, value|null}]
    const stores = [...new Set(pairs.map(p => p.store))].filter(s => db.objectStoreNames.contains(s));
    if (!stores.length) return [];
    const t = db.transaction(stores, "readonly"), out = [];
    await Promise.all(pairs.filter(p => stores.includes(p.store)).map(p => new Promise(res => {
      const r = t.objectStore(p.store).get(p.key);
      r.onsuccess = () => { out.push({ store: p.store, key: String(p.key), value: r.result === undefined ? null : JSON.stringify(r.result) }); res(); };
      r.onerror = () => res();
    })));
    return out;
  }
  async function everything(db) {   // every record, for the first sync
    const pairs = [];
    const stores = [...db.objectStoreNames]; if (!stores.length) return pairs;
    const t = db.transaction(stores, "readonly");
    await Promise.all(stores.map(s => new Promise(res => { const r = t.objectStore(s).getAllKeys(); r.onsuccess = () => { for (const k of r.result) if (typeof k !== "object") pairs.push({ store: s, key: k }); res(); }; r.onerror = () => res(); })));
    return pairs;
  }

  // send what changed to the app; resolves once it's on disk
  async function flush(all = false) {
    clearTimeout(timer);
    if (quiet) return;
    // storage was cleared under a running notebook: stop, so the good copy on disk isn't overwritten; next launch restores it
    try { if (token && localStorage.getItem(TOKEN) !== token) { quiet = true; say("warn", "web storage was cleared; mirror paused until relaunch"); return; } } catch (_) {}
    if (flushing) { await flushing; if (!dirty.size && !cleared.size && !all) return; }
    flushing = (async () => {
      const pairs = [...dirty.values()], clears = [...cleared]; dirty.clear(); cleared.clear();
      try {
        let records = [];
        if ((pairs.length || all) && await dbExists()) {
          const db = await openDB();
          try { records = await readAll(db, all ? await everything(db) : pairs); } finally { db.close(); }
        }
        const t = await native({ kind: "mirror", clears, records, local: localSnapshot() });
        if (t && t !== token) { token = t; try { localStorage.setItem(TOKEN, t); } catch (_) {} }
      } catch (err) {
        for (const p of pairs) dirty.set(p.store + "\u0000" + p.key, p); for (const c of clears) cleared.add(c);   // try again later
        console.warn("[flatlay] mirror failed", err); schedule();
      }
    })();
    try { await flushing; } finally { flushing = null; }
  }
  addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
  addEventListener("pagehide", () => flush());
  // settings and other localStorage changes have no IndexedDB write: catch them too
  { const orig = Storage.prototype.setItem; Storage.prototype.setItem = function (k) { const r = orig.apply(this, arguments); if (this === localStorage && k !== TOKEN && !quiet) schedule(); return r; }; }

  // bring the notebook back from the mirror, then start over
  async function restore() {
    try {
      await new Promise(r => document.readyState === "loading" ? addEventListener("DOMContentLoaded", r) : r());
      if (window.FlatlayDB) await FlatlayDB.getMeta("activeSheet").catch(() => {});   // the notebook's own open creates the stores
      const dump = await native({ kind: "mirrorRead" });
      const db = await openDB();
      try {
        const names = Object.keys(dump.stores || {}).filter(s => db.objectStoreNames.contains(s));
        const all = [...db.objectStoreNames];
        await new Promise((res, rej) => {
          const t = db.transaction(all, "readwrite"); t.oncomplete = res; t.onerror = () => rej(t.error);
          for (const s of all) t.objectStore(s).clear();
          for (const s of names) for (const json of dump.stores[s]) { try { t.objectStore(s).put(JSON.parse(json)); } catch (_) {} }
        });
      } finally { db.close(); }
      localStorage.clear();
      for (const [k, v] of Object.entries(JSON.parse(dump.local || "{}"))) localStorage.setItem(k, v);
      localStorage.setItem(TOKEN, dump.token || boot.token);
      say("log", `restored the notebook from the disk mirror (${boot.records} records)`);
    } catch (err) {
      say("error", "restore failed: " + (err?.stack || err));
      try { localStorage.setItem(TOKEN, boot.token); } catch (_) {}   // don't loop; the mirror is still on disk
    }
    location.reload();
  }
  if (restoring) restore();
  else if (!token) addEventListener("load", () => setTimeout(() => flush(true), 1200));   // first run (or first run of the mirror): copy everything

  // ---------- the keyboard: lift the notebook so the line being typed stays in view ----------
  let kb = 0;
  function keepCaretVisible() {
    const el = document.activeElement;
    if (!kb || !el?.isContentEditable) { document.body.style.transform = ""; return; }
    const sel = getSelection(), caret = sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : null;
    const box = el.getBoundingClientRect(), shift = parseFloat(document.body.style.transform.replace(/[^\d.-]/g, "")) || 0;
    const bottom = Math.max(box.bottom, caret && caret.height ? caret.bottom : 0) - shift;   // where it sits unshifted
    const room = innerHeight - kb - 24, need = Math.max(0, Math.min(kb, bottom - room));
    document.body.style.transform = need ? `translateY(${-Math.round(need)}px)` : "";
  }
  document.addEventListener("input", () => kb && requestAnimationFrame(keepCaretVisible));
  document.addEventListener("focusout", () => setTimeout(keepCaretVisible, 50));

  // ---------- what the notebook can ask of the app ----------
  window.FlatlayApp = {
    platform: "ipad",
    flush,
    // a photo to cut stickers from (Photos, Camera, Paste, Files): resolves { photo: data URL } or null
    pickPhoto: ({ rect } = {}) => native({ kind: "pickPhoto", rect: rect || null }),
    // exported files ([{ name, data: base64 }]) to the share sheet: Save to Files, Save Images to Photos, AirDrop, Mail…
    share: (files, rect) => native({ kind: "share", files, rect: rect || null }),
    // "export" (share sheet: Files, AirDrop…) or "import" (pick a backup file)
    backup: async (action, rect) => { if (action === "export") await flush(); return native({ kind: "backup", action, rect }); },
    keyboard: h => { kb = h; requestAnimationFrame(keepCaretVisible); },
  };

  // a health line at launch
  addEventListener("load", () => setTimeout(() => {
    say("log", `ready · secure=${isSecureContext} · idb=${typeof indexedDB} · coalesced=${"getCoalescedEvents" in PointerEvent.prototype} · mirror=${boot.records}${restoring ? " (restoring)" : ""} · ${innerWidth}x${innerHeight}@${devicePixelRatio}`);
  }, 500));
})();
