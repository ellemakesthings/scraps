// Shared store. The notebook page and the service worker are the same extension
// origin, so they read and write one IndexedDB: no server, no bridge.
//   stickers: { id, dataUrl, w, h, sheetId, sourceUrl, sourceTitle, createdAt }
//   sheets:   { id, name, order, color }
//   meta:     { key, value }   (activeSheet = where new punches land)
//   placed:   { id, face, x, y, w, rot, z, aspect, sticker }   (a sticker or photo print stuck on a page, page-local px)
//   items:    { id, face, type: "text", ... }                    (other things on pages: text boxes, later tape / ink)
//   placed + items belong to one notebook: the first notebook ("main") keeps plain ids (as before there were several);
//   any other notebook's records are stored as "<nb>/<id>" with nb set, and read back with their plain ids.
//   The open notebook is localStorage "flatlay.nb" (books.js); every page-level call takes an optional notebook id.
//   photos:   { id, dataUrl, w, h, createdAt }                   (prints waiting in the photo envelope on the desk)
const FlatlayDB = (() => {
  const NAME = "flatlay", VERSION = 4;
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("stickers")) db.createObjectStore("stickers", { keyPath: "id" }).createIndex("createdAt", "createdAt");
        if (!db.objectStoreNames.contains("sheets")) db.createObjectStore("sheets", { keyPath: "id" });
        if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta", { keyPath: "key" });
        if (!db.objectStoreNames.contains("placed")) db.createObjectStore("placed", { keyPath: "id" });
        if (!db.objectStoreNames.contains("items")) db.createObjectStore("items", { keyPath: "id" });
        if (!db.objectStoreNames.contains("photos")) db.createObjectStore("photos", { keyPath: "id" });
      };
      req.onsuccess = () => { const db = req.result; db.onversionchange = () => { db.close(); dbp = null; }; resolve(db); };
      req.onerror = () => reject(req.error);
    });
    return dbp;
  }
  async function tx(store, mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const t = db.transaction(store, mode), out = fn(t.objectStore(store));
      t.oncomplete = () => resolve(out && "result" in out ? out.result : out);
      t.onerror = () => reject(t.error);
    });
  }
  const COLORS = ["#db3a26", "#f4c430", "#2e6ad1", "#d9c4a0", "#fffcf3"];   // tomato, sunshine, crayon, kraft, paper
  const curNb = () => { try { return (typeof localStorage !== "undefined" && localStorage.getItem("flatlay.nb")) || "main"; } catch (_) { return "main"; } };
  const key = (nb, id) => nb === "main" ? id : nb + "/" + id;
  const mine = (r, nb) => (r.nb || "main") === nb;
  const plain = r => r.nb && r.nb !== "main" ? { ...r, id: r.id.slice(r.nb.length + 1) } : r;
  const stamp = (r, nb) => nb === "main" ? r : { ...r, id: key(nb, r.id), nb };
  const getAll = store => tx(store, "readonly", st => st.getAll()).then(l => l || []);
  const api = {
    currentNotebook: curNb,
    putSticker: s => tx("stickers", "readwrite", st => st.put(s)),
    removeSticker: id => tx("stickers", "readwrite", st => st.delete(id)),
    allStickers: () => tx("stickers", "readonly", st => st.getAll()).then(l => (l || []).sort((a, b) => b.createdAt - a.createdAt)),
    count: () => tx("stickers", "readonly", st => st.getAll()).then(l => (l || []).filter(s => !s.ghost).length),   // ghosts are just shapes left on the backing
    async sheets() {
      let list = await tx("sheets", "readonly", st => st.getAll());
      if (!list || !list.length) { const d = { id: "default", name: "stickers", order: 0, color: COLORS[0] }; await api.putSheet(d); list = [d]; }
      return list.sort((a, b) => a.order - b.order);
    },
    putSheet: s => tx("sheets", "readwrite", st => st.put(s)),
    removeSheet: id => tx("sheets", "readwrite", st => st.delete(id)),
    async addSheet(name) {
      const list = await api.sheets();
      const s = { id: crypto.randomUUID(), name, order: list.length, color: COLORS[list.length % COLORS.length] };
      await api.putSheet(s); return s;
    },
    allPlaced: (nb = curNb()) => getAll("placed").then(l => l.filter(r => mine(r, nb)).map(plain)),
    putPlaced: (p, nb = curNb()) => tx("placed", "readwrite", st => st.put(stamp(p, nb))),
    removePlaced: (id, nb = curNb()) => tx("placed", "readwrite", st => st.delete(key(nb, id))),
    allItems: (nb = curNb()) => getAll("items").then(l => l.filter(r => mine(r, nb)).map(plain)),
    putItem: (p, nb = curNb()) => tx("items", "readwrite", st => st.put(stamp(p, nb))),
    removeItem: (id, nb = curNb()) => tx("items", "readwrite", st => st.delete(key(nb, id))),
    allPhotos: () => tx("photos", "readonly", st => st.getAll()).then(l => (l || []).sort((a, b) => b.createdAt - a.createdAt)),
    putPhoto: p => tx("photos", "readwrite", st => st.put(p)),
    removePhoto: id => tx("photos", "readwrite", st => st.delete(id)),
    getMeta: key => tx("meta", "readonly", st => st.get(key)).then(r => r ? r.value : undefined),
    setMeta: (key, value) => tx("meta", "readwrite", st => st.put({ key, value })),
    removeMeta: key => tx("meta", "readwrite", st => st.delete(key)),
  };
  return api;
})();
if (typeof self !== "undefined") self.FlatlayDB = FlatlayDB;
