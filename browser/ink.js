// Ink: the pencil draws (mouse, finger or Apple Pencil), anywhere across the open spread; the eraser rubs it out.
// Lines thin out when you move fast and swell when you slow down; a pencil's pressure is used when there is one.
// Each page keeps one ink image (stored with the page items), so it turns with the page. ⌘Z undoes the last stroke.
(() => {
  if (!window.notebook) return;
  const { PW, PH } = window.notebook, K = 2;   // drawn at 2x the page size
  const book = document.getElementById("book");
  const hasDB = typeof FlatlayDB !== "undefined" && typeof indexedDB !== "undefined";   // the store works in Chrome, Safari and the iPad app
  const css = document.createElement("style");
  css.textContent = `
    .inkimg, .inklive { position: absolute; left: 0; top: 0; width: ${PW}px; height: ${PH}px; pointer-events: none; z-index: 9000; mix-blend-mode: multiply; }
    .inklive { z-index: 9001; }`;
  document.head.appendChild(css);

  let inks = {};          // face -> PNG data URL
  const undo = [], redo = [];   // [[{ face, before }]] per stroke
  async function load() {
    try {
      const list = hasDB ? await FlatlayDB.allItems() : JSON.parse(localStorage.getItem("flatlay.ink") || "[]");
      for (const it of list) if (it.type === "ink") inks[it.face] = it.dataUrl;
    } catch (_) {}
    window.notebook.refresh();
  }
  function persist(face) {
    const id = "ink:" + face, url = inks[face];
    try {
      if (hasDB) url ? FlatlayDB.putItem({ id, face, type: "ink", dataUrl: url }) : FlatlayDB.removeItem(id);
      else localStorage.setItem("flatlay.ink", JSON.stringify(Object.entries(inks).map(([f, d]) => ({ id: "ink:" + f, face: +f, type: "ink", dataUrl: d }))));
    } catch (err) { console.warn("[flatlay] couldn't save ink", err); }
  }
  // every rendering of a page (flat, turning strips, the corner curl) shows its ink
  (window.faceHooks ||= []).push((el, i) => {
    const sheet = el.querySelector(".sheet"); if (!sheet || !inks[i]) return;
    const im = new Image(); im.className = "inkimg"; im.src = inks[i]; im.draggable = false; sheet.appendChild(im);
  });

  // the open spread's two live pages (endpapers excluded): a stroke draws into both, each clipped by its own page,
  // so a line runs straight across the gutter and still belongs to (and turns with) the right page
  function spreadPages() {
    return [["pl", 0], ["pr", PW]].map(([id, off]) => {
      const c = document.getElementById(id), sheet = c?.querySelector(":scope > .sheet");
      if (!sheet || sheet.classList.contains("endpaper") || c.closest(".block")?.classList.contains("hidden")) return null;
      return { sheet, face: +c.dataset.face, off };
    }).filter(Boolean);
  }
  const bookPoint = (ev, r, s) => ({ x: (ev.clientX - r.left) / s, y: (ev.clientY - r.top) / s, t: ev.timeStamp, p: ev.pointerType === "pen" && ev.pressure > 0 ? ev.pressure : null,
    a: ev.pointerType === "pen" && ev.altitudeAngle > 0 ? ev.altitudeAngle : null });   // Pencil tilt: π/2 upright, toward 0 lying flat
  function liveCanvases(pages, init) {
    return pages.map(pg => {
      const cv = document.createElement("canvas"); cv.className = "inklive"; cv.width = PW * K; cv.height = PH * K; pg.sheet.appendChild(cv);
      const g = cv.getContext("2d");
      if (init) { const img = pg.sheet.querySelector(".inkimg"); if (img) { g.drawImage(img, 0, 0, PW * K, PH * K); img.style.visibility = "hidden"; } }
      g.scale(K, K); g.translate(-pg.off, 0); g.lineCap = g.lineJoin = "round";
      return { ...pg, cv, g };
    });
  }
  async function commit(live, mode) {   // fold each page's live canvas into its saved ink
    const step = [];
    for (const L of live) {
      const before = inks[L.face] || null;
      let url = null;
      if (mode === "erase") {
        if (!before) { L.cv.remove(); continue; }
        const d = L.cv.getContext("2d").getImageData(0, 0, L.cv.width, L.cv.height).data; let any = false; for (let i = 3; i < d.length; i += 16) if (d[i]) { any = true; break; }
        url = any ? L.cv.toDataURL("image/png") : null;
      } else {
        if (!L.touched) { L.cv.remove(); continue; }
        const out = document.createElement("canvas"); out.width = PW * K; out.height = PH * K; const og = out.getContext("2d");
        if (before) { const im = new Image(); im.src = before; await im.decode().catch(() => {}); og.drawImage(im, 0, 0); }
        og.drawImage(L.cv, 0, 0); url = out.toDataURL("image/png");
      }
      if (url) inks[L.face] = url; else delete inks[L.face];
      step.push({ face: L.face, before }); persist(L.face);
      let im = L.sheet.querySelector(".inkimg");
      if (url) { if (!im) { im = new Image(); im.className = "inkimg"; im.draggable = false; L.sheet.appendChild(im); } im.src = url; await im.decode().catch(() => {}); im.style.visibility = ""; }
      else im?.remove();
      L.cv.remove();
    }
    if (step.length) { undo.push(step); if (undo.length > 40) undo.shift(); redo.length = 0; }
  }
  // draw one stroke across the spread
  function stroke(ev0, color, base = 2.3) {
    const pages = spreadPages(); if (!pages.length) return;
    const r = book.getBoundingClientRect(), s = r.width / (2 * PW), pid = ev0.pointerId;
    const live = liveCanvases(pages, false);
    for (const L of live) { L.g.strokeStyle = L.g.fillStyle = color; }
    const touch = q => { for (const L of live) if (q.x > L.off - 20 && q.x < L.off + PW + 20) L.touched = true; };
    let last = null, lastMid = null, w = base * .9;
    const seg = f => { for (const L of live) f(L.g); };
    const draw = q => {
      touch(q);
      if (!last) { last = q; lastMid = q; seg(g => { g.beginPath(); g.arc(q.x, q.y, w / 2, 0, 7); g.fill(); }); return; }
      const d = Math.hypot(q.x - last.x, q.y - last.y); if (d < .4) return;
      const v = d / Math.max(1, q.t - last.t);                                  // book px per ms
      let target = base * Math.max(.5, Math.min(1.25, 1.25 - v * .32));         // fast = thinner, slow = fuller
      if (q.p != null) target *= .55 + q.p * .9;                               // a pencil's pressure
      if (q.a != null && q.a < 1.05) target *= 1 + (1.05 - q.a) * 1.6;         // tilted over: the side of the lead, a broader line
      w += (target - w) * .35;
      const mid = { x: (last.x + q.x) / 2, y: (last.y + q.y) / 2 };
      seg(g => { g.lineWidth = w; g.beginPath(); g.moveTo(lastMid.x, lastMid.y); g.quadraticCurveTo(last.x, last.y, mid.x, mid.y); g.stroke(); });
      last = q; lastMid = mid;
      window.FlatlaySound?.pen?.(v);
    };
    draw(bookPoint(ev0, r, s));
    const move = ev => { if (ev.pointerId !== pid) return; ev.preventDefault(); for (const ce of (ev.getCoalescedEvents?.() || [ev])) draw(bookPoint(ce, r, s)); };
    const up = ev => {
      if (ev.pointerId !== pid) return;
      removeEventListener("pointermove", move, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true);
      window.FlatlaySound?.penUp?.();
      if (last && lastMid) seg(g => { g.lineWidth = w; g.beginPath(); g.moveTo(lastMid.x, lastMid.y); g.lineTo(last.x, last.y); g.stroke(); });
      commit(live, "draw");
    };
    addEventListener("pointermove", move, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
  }
  // erase across the spread: start from each page's ink, rub it out with a soft round eraser, then save
  function erase(ev0) {
    const pages = spreadPages().filter(pg => inks[pg.face]); if (!pages.length) return;
    const r = book.getBoundingClientRect(), s = r.width / (2 * PW), pid = ev0.pointerId;
    const live = liveCanvases(pages, true);
    for (const L of live) { L.g.globalCompositeOperation = "destination-out"; L.g.lineWidth = 16; }
    let last = bookPoint(ev0, r, s);
    for (const L of live) { L.g.beginPath(); L.g.arc(last.x, last.y, 8, 0, 7); L.g.fill(); }
    const move = ev => {
      if (ev.pointerId !== pid) return; ev.preventDefault();
      for (const ce of (ev.getCoalescedEvents?.() || [ev])) { const q = bookPoint(ce, r, s); for (const L of live) { L.g.beginPath(); L.g.moveTo(last.x, last.y); L.g.lineTo(q.x, q.y); L.g.stroke(); } last = q; }
      window.FlatlaySound?.pen?.(.6);
    };
    const up = ev => {
      if (ev.pointerId !== pid) return;
      removeEventListener("pointermove", move, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true);
      window.FlatlaySound?.penUp?.(); commit(live, "erase");
    };
    addEventListener("pointermove", move, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
  }
  // swap each page in a step back to its other state; the swapped-out state goes on the opposite stack
  function swap(from, to) {
    const step = from.pop(); if (!step) return false;
    to.push(step.map(u => { const now = inks[u.face] || null; if (u.before) inks[u.face] = u.before; else delete inks[u.face]; persist(u.face); return { face: u.face, before: now }; }));
    window.notebook.refresh(); return true;
  }
  const undoLast = () => swap(undo, redo), redoLast = () => swap(redo, undo);
  addEventListener("keydown", e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !document.activeElement?.isContentEditable) { if (e.shiftKey ? redoLast() : undoLast()) e.preventDefault(); }
  });
  let eraseMode = false;
  const pill = document.createElement("div"); pill.id = "inkUndo";
  pill.innerHTML = `<button data-m="draw" class="on">draw</button><button data-m="erase">erase</button><i></i><button data-m="undo" title="undo (⌘Z)">undo</button>`;
  document.body.appendChild(pill);
  for (const ev of ["pointerdown", "pointerup"]) pill.addEventListener(ev, e => e.stopPropagation());
  const setErase = on => { eraseMode = on; document.body.classList.toggle("pencil-erase", on); pill.querySelectorAll("[data-m=draw],[data-m=erase]").forEach(b => b.classList.toggle("on", (b.dataset.m === "erase") === on)); };
  pill.onclick = e => { const m = e.target.closest("button")?.dataset.m; if (m === "undo") undoLast(); else if (m) setErase(m === "erase"); };
  window.addEventListener("flatlay:tool", e => { if (e.detail !== "pencil") setErase(false); });
  addEventListener("keydown", e => { if (window.FlatlayDesk?.tool === "pencil" && (e.key === "e" || e.key === "E") && !e.metaKey && !document.activeElement?.isContentEditable) setErase(!eraseMode); });
  const css2 = document.createElement("style");
  css2.textContent = `#inkUndo { position: fixed; left: 0; top: 0; z-index: 12; display: none; flex-direction: column; align-items: stretch; gap: 2px; padding: 3px; border-radius: 12px;
      background: rgba(250,246,236,.92); box-shadow: 0 1px 2px rgba(40,28,14,.25), 0 6px 14px rgba(40,28,14,.18); }
    #inkUndo button { border: 0; background: none; cursor: pointer; padding: 7px 11px; border-radius: 9px; color: rgba(58,44,30,.62); text-align: left;
      font: 500 10.5px/1 "Zen Kaku Gothic New", sans-serif; letter-spacing: .14em; text-transform: uppercase; transition: background .2s, color .2s; }
    #inkUndo button:hover { color: #3a2c1e; } #inkUndo button:focus { outline: none; } #inkUndo button:focus-visible { outline: 2px solid rgba(58,44,30,.4); }
    #inkUndo button.on { background: #db3a26; color: #fffcf3; box-shadow: 0 1px 2px rgba(40,28,14,.25); }
    #inkUndo i { height: 1px; background: rgba(58,44,30,.18); margin: 2px 6px; }
    body.tool-pencil #inkUndo { display: flex; }
    body.pencil-erase #book, body.pencil-erase #book * { cursor: cell !important; }`;
  document.head.appendChild(css2);
  // the switches sit beside the pencil: next to the one on the desk, or the pencil tab in notebook view / on a phone
  function placeBar() {
    if (window.FlatlayDesk?.tool !== "pencil") return;
    const tab = document.querySelector('#edgeTabs [data-t=pencil]'), desk = document.querySelector("#tray .pencil");
    const useTab = tab && getComputedStyle(document.getElementById("edgeTabs")).display !== "none";
    const r = (useTab ? tab : desk).getBoundingClientRect(), h = pill.offsetHeight;
    const x = r.right + 12, y = useTab ? r.top + r.height / 2 - h / 2 : r.top + r.height * .55 - h / 2;
    pill.style.transform = `translate(${Math.round(x)}px, ${Math.round(Math.max(10, Math.min(innerHeight - h - 10, y)))}px)`;
  }
  window.addEventListener("flatlay:tool", () => requestAnimationFrame(placeBar));
  addEventListener("resize", () => requestAnimationFrame(placeBar));
  new MutationObserver(() => setTimeout(placeBar, 450)).observe(document.body, { attributes: true, attributeFilter: ["class"] });   // desk ↔ notebook view
  // a press that lands on the open spread starts a stroke (or an erase); false if it's somewhere else
  function begin(e) {
    if (e.button > 0 || !window.notebook.idle() || window.notebook.closed()) return false;
    if (e.target.closest?.("#sheet, #photos, #tray, #settings, .tb-bar, .tbox.editing, #edgeTabs, #viewToggle, #inkUndo, #lasso")) return false;
    const r = book.getBoundingClientRect();   // anywhere on the open spread, gutter included
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom || !spreadPages().length) return false;
    e.preventDefault();
    // the eraser: picked in the bar or by a Pencil squeeze / double-tap, or the eraser end of a stylus
    if (eraseMode || e.button === 5 || (e.buttons & 32)) erase(e); else stroke(e, "rgba(52,52,58,.86)", 1.6);
    return true;
  }
  // the pencil: press on a page and drag to draw in graphite (corners and page drags wait while it's in hand).
  // Once an Apple Pencil has been seen, fingers never draw: they turn pages and move things even with the pencil picked up.
  addEventListener("pointerdown", e => {
    if (window.FlatlayDesk?.tool !== "pencil" || (e.pointerType === "touch" && window.FlatlayPencil?.penOnly)) return;
    if (begin(e)) e.stopImmediatePropagation();
  }, true);
  // an Apple Pencil on the page always draws, whatever is in hand (pencil.js hands it over first); the pen tool still places text
  const penDown = e => window.FlatlayDesk?.tool !== "pen" && !window.FlatlayProps?.hit(e.clientX, e.clientY) && begin(e);
  window.FlatlayInk = { stroke, penDown, setErase, get erasing() { return eraseMode; }, undo: undoLast, redo: redoLast, canUndo: () => undo.length > 0, canRedo: () => redo.length > 0 };
  load();
})();
