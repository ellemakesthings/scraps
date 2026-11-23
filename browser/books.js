// Notebooks: the library's list, which one is open, and adding / removing pages.
// The list lives in localStorage ("flatlay.notebooks") so the page count is known synchronously, before notebook.js
// builds the book. Each notebook's own things (stickers placed, ink, text, its cover and paper) are scoped by id in the store
// (db.js); the first notebook is "main" and keeps everything it had before there were several.
// Pages are faces 3 … pages+2 (face 2 and the one after the last page are the endpapers).
(() => {
  const LIST = "flatlay.notebooks", CUR = "flatlay.nb";
  const read = () => { try { return JSON.parse(localStorage.getItem(LIST) || "null"); } catch (_) { return null; } };
  const write = () => { try { localStorage.setItem(LIST, JSON.stringify(list)); } catch (_) {} };
  let list = read();
  if (!Array.isArray(list) || !list.length) { list = [{ id: "main", name: "", pages: 20, cover: null, createdAt: Date.now(), openedAt: Date.now() }]; write(); }
  let cur = null; try { cur = localStorage.getItem(CUR); } catch (_) {}
  if (!list.some(b => b.id === cur)) { cur = list[0].id; try { localStorage.setItem(CUR, cur); } catch (_) {} }

  const get = id => list.find(b => b.id === id);
  const update = (id, patch) => { const b = get(id); if (b) { Object.assign(b, patch); write(); } return b; };
  const settingsKey = id => id === "main" ? "settings" : "settings@" + id;
  const spreadKey = id => id === "main" ? "flatlay.spread" : "flatlay.spread:" + id;
  const COVER_ORDER = ["tomato", "crayon", "sunshine", "kraftc", "paper"];

  // the page fades out (index.html fades it back in once everything has arrived)
  function reload() {
    window.FlatlayApp?.flush?.();
    document.documentElement.classList.remove("ready");
    setTimeout(() => location.reload(), 420);
  }
  function open(id, { spread } = {}) {
    if (!get(id)) return;
    update(id, { openedAt: Date.now() });
    try { localStorage.setItem(CUR, id); if (spread != null) localStorage.setItem(spreadKey(id), String(spread)); } catch (_) {}
    reload();
  }
  async function create({ name = "", cover } = {}) {
    const used = new Set(list.map(b => b.cover));
    cover ||= COVER_ORDER.find(c => !used.has(c)) || COVER_ORDER[list.length % COVER_ORDER.length];
    const b = { id: crypto.randomUUID().slice(0, 8), name, pages: 20, cover, createdAt: Date.now(), openedAt: Date.now() };
    list.push(b); write();
    await FlatlayDB.setMeta(settingsKey(b.id), { cover, coverTitle: name, coverBottom: "", paper: "dot", pages: {} });
    return b;
  }
  async function duplicate(id) {
    const src = get(id); if (!src) return null;
    const b = { ...src, id: crypto.randomUUID().slice(0, 8), name: (src.name || "untitled") + " copy", createdAt: Date.now(), openedAt: Date.now() - 1 };
    const [items, placed, st] = await Promise.all([FlatlayDB.allItems(id), FlatlayDB.allPlaced(id), FlatlayDB.getMeta(settingsKey(id))]);
    for (const it of items) await FlatlayDB.putItem(it, b.id);
    for (const p of placed) await FlatlayDB.putPlaced(p, b.id);
    await FlatlayDB.setMeta(settingsKey(b.id), { ...(st || {}), coverTitle: b.name });
    list.splice(list.indexOf(src) + 1, 0, b); write();
    return b;
  }
  async function remove(id) {
    const b = get(id); if (!b) return;
    const [items, placed] = await Promise.all([FlatlayDB.allItems(id), FlatlayDB.allPlaced(id)]);
    for (const it of items) await FlatlayDB.removeItem(it.id, id);
    for (const p of placed) await FlatlayDB.removePlaced(p.id, id);
    if (id !== "main") await FlatlayDB.removeMeta?.(settingsKey(id));
    list = list.filter(x => x !== b);
    try { localStorage.removeItem(spreadKey(id)); } catch (_) {}
    if (!list.length) list.push({ id: "main", name: "", pages: 20, cover: null, createdAt: Date.now(), openedAt: Date.now() });
    write();
    if (id === cur) open([...list].sort((a, c) => c.openedAt - a.openedAt)[0].id);
  }

  // ---------- pages ----------
  // move every page-level thing by `fn(face) -> new face | null (gone)`; ink is stored per face, so its id moves too
  async function remap(nb, fn) {
    const [items, placed] = await Promise.all([FlatlayDB.allItems(nb), FlatlayDB.allPlaced(nb)]);
    const mi = items.filter(it => fn(it.face) !== it.face), mp = placed.filter(p => fn(p.face) !== p.face);
    for (const it of mi) await FlatlayDB.removeItem(it.id, nb);
    for (const it of mi) { const f = fn(it.face); if (f == null) continue; await FlatlayDB.putItem({ ...it, face: f, ...(it.type === "ink" ? { id: "ink:" + f } : {}) }, nb); }
    for (const p of mp) { const f = fn(p.face); if (f == null) await FlatlayDB.removePlaced(p.id, nb); else await FlatlayDB.putPlaced({ ...p, face: f }, nb); }
    const sk = settingsKey(nb), st = await FlatlayDB.getMeta(sk);
    if (st?.pages) {
      const pages = {}; for (const [f, v] of Object.entries(st.pages)) { const n = fn(+f); if (n != null) pages[n] = v; }
      await FlatlayDB.setMeta(sk, { ...st, pages });
    }
  }
  /** add `n` blank pages after face `after` of the open notebook */
  async function addPages(after, n = 2) {
    const b = get(cur); if (!b) return;
    await remap(cur, f => f > after ? f + n : f);
    update(cur, { pages: b.pages + n });
  }
  /** remove one page (and everything on it) from the open notebook; the pages after it move up one */
  async function deletePage(face) {
    const b = get(cur); if (!b || b.pages <= 2) return false;
    await remap(cur, f => f === face ? null : f > face ? f - 1 : f);
    update(cur, { pages: b.pages - 1 });
    return true;
  }

  window.FlatlayBooks = {
    current: () => cur, get, update, settingsKey, spreadKey, reload,
    list: () => [...list].sort((a, b) => b.openedAt - a.openedAt),
    pageCount: () => get(cur)?.pages || 20,
    open, create, duplicate, remove, addPages, deletePage,
  };
})();
