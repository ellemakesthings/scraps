// Text boxes. Pick up the pen on the desk, click a page: a box appears and you type.
// Click a box to select it: drag to move, corner handle to resize, a small bar for font / size / ink, × or Delete removes it.
// Double-click (or click with the pen) to edit. A box belongs to its page and turns with it.
(() => {
  if (!window.notebook) return;
  const { PW, PH } = window.notebook;
  const hasDB = typeof FlatlayDB !== "undefined" && typeof indexedDB !== "undefined";   // the store works in Chrome, Safari and the iPad app
  const FONTS = { hand: ["Klee One", 18, "手"], serif: ["Shippori Mincho", 17, "明"], sans: ["Zen Kaku Gothic New", 15, "Aa"] };
  const INKS = { sumi: "#2b2722", ai: "#2f4a78", shu: "#b8432c" };

  const css = document.createElement("style");
  css.textContent = `
    .tbox { position: absolute; min-width: 40px; border-radius: 2px; z-index: 55; }
    .tbox .tx { width: 100%; min-height: 100%; outline: none; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.5; padding: 2px 4px;
      mix-blend-mode: multiply; -webkit-user-select: none; user-select: none; cursor: default; }
    .tbox.live .tx { cursor: text; }
    .tbox.editing .tx { -webkit-user-select: text; user-select: text; cursor: text; }
    .tbox.sel::before, .tbox.editing::before { content: ""; position: absolute; inset: -5px; border: 1px dashed rgba(52,80,124,.75); border-radius: 3px; pointer-events: none; }
    .tbox.editing::before { border-style: solid; border-color: rgba(52,80,124,.35); }
    .tbox .tx:empty::after { content: "write here"; opacity: .35; }
    .tbox .rs, .tbox .del, .tbox .mv { display: none; position: absolute; transform: scale(var(--hk, 1)); }
    .tbox.sel .rs, .tbox.sel .del, .tbox.sel .mv, .tbox.editing .mv, .tbox.live:hover .mv { display: block; }
    /* a grip to carry the text anywhere, even while typing or holding the pen */
    .tbox .mv { left: -14px; top: -14px; width: 20px; height: 20px; border-radius: 50%; background: #fbf8f1; cursor: move; touch-action: none;
      box-shadow: 0 0 0 1px rgba(52,80,124,.55), 0 1px 3px rgba(20,10,0,.25); }
    .tbox .mv::before { content: ""; position: absolute; inset: 5px; background:
      radial-gradient(circle, #34507c 1.1px, transparent 1.4px) 0 0 / 5px 5px; opacity: .85; }
    .tbox.live:not(.sel):not(.editing) .mv { opacity: .7; }
    .tbox .rs { right: -11px; bottom: -11px; width: 14px; height: 14px; border-radius: 50%; background: #fbf8f1; border: 1.5px solid #34507c; cursor: nwse-resize; }
    .tbox .del { right: -12px; top: -12px; width: 20px; height: 20px; border-radius: 50%; background: #2e2a25; color: #fbf8f1; font: 400 14px/20px system-ui; text-align: center; cursor: pointer; }
    .tbox.moving { cursor: grabbing; }
    .tb-bar { position: fixed; z-index: 25; display: none; align-items: center; gap: 4px; padding: 5px 6px; background: #fbf8f1; border-radius: 99px;
      box-shadow: 0 1px 1px rgba(20,10,0,.35), 0 6px 16px rgba(20,10,0,.25); font: 500 12px/1 "Zen Kaku Gothic New", sans-serif; color: #2e2a25; transform: translate(-50%, -100%); }
    .tb-bar.on { display: flex; }
    .tb-bar button { border: 0; background: none; cursor: pointer; min-width: 28px; height: 26px; border-radius: 99px; color: #5d564c; font: inherit; padding: 0 6px; }
    .tb-bar button.on { background: #2e2a25; color: #fbf8f1; }
    .tb-bar .f-hand { font-family: "Klee One"; font-size: 14px; } .tb-bar .f-serif { font-family: "Shippori Mincho"; font-size: 14px; }
    .tb-bar i { width: 1px; height: 16px; background: rgba(60,45,25,.18); margin: 0 3px; }
    .tb-bar .ink { width: 16px; min-width: 16px; height: 16px; padding: 0; border-radius: 50%; margin: 0 2px; }
    .tb-bar .ink.on { box-shadow: 0 0 0 2px #fbf8f1, 0 0 0 3.5px #2e2a25; background: var(--c); }`;
  document.head.appendChild(css);

  // ---------- store ----------
  let items = [], selected = null, editing = null, lastInk = "sumi";
  const byId = id => items.find(t => t.id === id);
  async function loadAll() {
    try { items = (hasDB ? await FlatlayDB.allItems() : JSON.parse(localStorage.getItem("flatlay.items") || "[]")).filter(t => t.type === "text"); } catch (_) { items = []; }
    window.notebook.refresh();
  }
  function persist(t) {
    try {
      if (hasDB) return t ? FlatlayDB.putItem(t) : null;
      localStorage.setItem("flatlay.items", JSON.stringify(items));
    } catch (err) { console.warn("[flatlay] couldn't save text", err); }
  }
  function drop(t) { items = items.filter(x => x !== t); try { hasDB ? FlatlayDB.removeItem(t.id) : localStorage.setItem("flatlay.items", JSON.stringify(items)); } catch (_) {} }
  const topZ = () => window.FlatlayPlace?.topZ?.() ?? (Math.max(0, ...items.map(t => t.z)) + 1);

  // ---------- render into each face ----------
  function styleBox(el, t) {
    const [fam] = FONTS[t.font] || FONTS.hand;
    Object.assign(el.style, { left: t.x + "px", top: t.y + "px", width: t.w + "px", minHeight: t.h + "px", zIndex: 55 + t.z });
    Object.assign(el.firstElementChild.style, { fontFamily: `"${fam}", serif`, fontSize: t.size + "px", color: INKS[t.ink] || INKS.sumi });
  }
  function makeBox(t, live) {
    const el = document.createElement("div"); el.className = "tbox" + (live ? " live" : ""); el.dataset.id = t.id;
    el.innerHTML = `<div class="tx"></div>` + (live ? `<div class="mv" title="move"></div><div class="rs" title="resize"></div><div class="del" title="remove">×</div>` : "");
    el.firstElementChild.textContent = t.text || "";
    styleBox(el, t);
    if (live) { el.addEventListener("pointerdown", e => press(e, t, el)); el.addEventListener("dblclick", () => edit(t, el)); }
    return el;
  }
  (window.faceHooks ||= []).push((el, i, live, slice) => {
    const sheet = el.querySelector(".sheet"); if (!sheet) return;
    for (const t of items) {
      if (t.face !== i) continue;
      if (slice && (t.x + t.w < slice.x0 - 6 || t.x > slice.x1 + 6)) continue;
      const box = makeBox(t, live); sheet.appendChild(box);
      if (live && t.id === selected) box.classList.add("sel");
    }
  });
  const liveEl = id => document.querySelector(`.tbox.live[data-id="${id}"]`);

  // ---------- selection + the little bar ----------
  const bar = document.createElement("div"); bar.className = "tb-bar"; document.body.appendChild(bar);
  for (const ev of ["pointerdown", "pointerup"]) bar.addEventListener(ev, e => { e.stopPropagation(); if (ev === "pointerdown") e.preventDefault(); });   // keep focus in the text
  function drawBar() {
    const t = byId(selected), el = t && liveEl(t.id);
    if (!t || !el) { bar.classList.remove("on"); return; }
    bar.innerHTML = Object.entries(FONTS).map(([k, [, , lab]]) => `<button class="f-${k} ${t.font === k ? "on" : ""}" data-font="${k}">${lab}</button>`).join("")
      + `<i></i><button data-size="-1">A−</button><button data-size="1">A+</button><i></i>`
      + Object.entries(INKS).map(([k, c]) => `<button class="ink ${t.ink === k ? "on" : ""}" data-ink="${k}" style="--c:${c};background:${c}" title="${k}"></button>`).join("");
    const r = el.getBoundingClientRect();
    Object.assign(bar.style, { left: Math.round(r.left + r.width / 2) + "px", top: Math.max(40, Math.round(r.top - 26)) + "px" });
    bar.classList.add("on");
  }
  bar.addEventListener("click", e => {
    const b = e.target.closest("button"), t = byId(selected); if (!b || !t) return;
    if (b.dataset.font) { const was = FONTS[t.font][1]; t.font = b.dataset.font; if (t.size === was) t.size = FONTS[t.font][1]; }
    if (b.dataset.size) t.size = Math.max(10, Math.min(64, t.size + (+b.dataset.size) * (t.size >= 28 ? 4 : 2)));
    if (b.dataset.ink) { t.ink = b.dataset.ink; lastInk = t.ink; }
    const el = liveEl(t.id); if (el) styleBox(el, t);
    persist(t); drawBar();
  });
  function select(id) {
    selected = id;
    document.querySelectorAll(".tbox.live").forEach(el => el.classList.toggle("sel", el.dataset.id === id));
    drawBar();
  }

  // ---------- editing ----------
  function edit(t, el) {
    if (editing && editing !== t) finishEdit();
    editing = t; select(t.id);
    const tx = el.firstElementChild;
    el.classList.add("editing"); tx.setAttribute("contenteditable", "plaintext-only"); tx.focus();
    const r = document.createRange(); r.selectNodeContents(tx); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  function finishEdit() {
    const t = editing; if (!t) return; editing = null;
    const el = liveEl(t.id); if (!el) return;
    const tx = el.firstElementChild;
    tx.removeAttribute("contenteditable"); el.classList.remove("editing");
    t.text = tx.innerText.replace(/\n$/, "");
    if (!t.text.trim()) { drop(t); el.remove(); if (selected === t.id) select(null); return; }   // an empty box just goes away
    persist(t); drawBar();
  }
  // typing in a box never turns pages or deletes stickers
  document.addEventListener("keydown", e => {
    if (!editing) return;
    if (e.key === "Escape") { e.preventDefault(); finishEdit(); select(editing ? editing.id : selected); }
    e.stopPropagation();
  }, true);
  document.addEventListener("input", () => { if (editing) drawBar(); });
  document.addEventListener("focusout", e => { if (editing && e.target.closest?.(".tbox")) setTimeout(() => { if (editing && !document.activeElement?.closest?.(".tbox")) finishEdit(); }, 0); });

  // ---------- press a box: move / resize / delete / edit ----------
  // live page sheet under a screen point (to carry text across the gutter)
  const sheetAt = (x, y) => [...document.querySelectorAll("#pl > .sheet, #pr > .sheet")].find(sh => {
    if (sh.classList.contains("endpaper") || sh.closest(".block")?.classList.contains("hidden")) return false;
    const r = sh.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
  function press(e, t, el) {
    if (e.button > 0 || !window.notebook.idle()) return;
    e.stopPropagation();
    const cl = e.target.classList;
    let role = cl.contains("rs") ? "size" : cl.contains("del") ? "del" : cl.contains("mv") ? "move" : "body";
    if (role === "del") { e.preventDefault(); drop(t); el.remove(); select(null); return; }
    if (role === "body" && editing === t) return;   // clicking inside the text you're editing: place the caret
    const penInHand = window.FlatlayDesk?.tool === "pen";
    e.preventDefault();
    if (editing && !(role === "move" && editing === t)) finishEdit();
    const wasSel = selected === t.id;
    if (!wasSel) { t.z = topZ(); styleBox(el, t); }
    select(t.id);
    let sheet = el.closest(".sheet"), r = sheet.getBoundingClientRect(), k = r.width / PW;
    let sx = e.clientX, sy = e.clientY, o = { x: t.x, y: t.y, w: t.w, h: Math.max(t.h, el.offsetHeight) };
    let moved = false;
    try { el.setPointerCapture(e.pointerId); } catch (_) {}
    const move = ev => {
      const dx = (ev.clientX - sx) / k, dy = (ev.clientY - sy) / k;
      if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return;
      moved = true;
      if (role === "size") { t.w = Math.max(48, Math.min(PW - t.x, o.w + dx)); t.h = Math.max(t.size * 1.6, Math.min(PH - t.y, o.h + dy)); }
      else {
        // carried over the gutter: the box moves onto the other page and keeps following the hand
        const over = sheetAt(ev.clientX, ev.clientY);
        if (over && over !== sheet) {
          const br = el.getBoundingClientRect(), nr = over.getBoundingClientRect(), nk = nr.width / PW;
          over.appendChild(el); sheet = over; r = nr; k = nk;
          try { el.setPointerCapture(ev.pointerId); } catch (_) {}   // moving it in the DOM drops the capture
          t.face = +over.parentElement.dataset.face;
          o = { ...o, x: (br.left - nr.left) / nk, y: (br.top - nr.top) / nk }; sx = ev.clientX; sy = ev.clientY;
        }
        const ddx = (ev.clientX - sx) / k, ddy = (ev.clientY - sy) / k;
        t.x = Math.max(-t.w + 30, Math.min(PW - 30, o.x + ddx)); t.y = Math.max(0, Math.min(PH - 20, o.y + ddy));
        el.classList.add("moving");
      }
      styleBox(el, t); drawBar();
    };
    const up = () => {
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
      el.classList.remove("moving");
      if (moved) { persist(t); window.FlatlaySound?.tap(); }
      else if (role === "body" && (penInHand || (wasSel && e.pointerType !== "mouse"))) edit(t, el);   // a click with the pen writes; on a touch screen a second tap does too (no double-click there); a drag still moves
      if (editing === t) el.firstElementChild.focus();
    };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  }

  // ---------- with the pen in hand, a click on a page starts a new box ----------
  addEventListener("pointerdown", e => {
    if (e.button > 0 || e.target.closest?.(".tbox, .tb-bar")) return;
    if (e.target.closest?.("#sheet, #tray, #settings, #photos, #edgeTabs, #viewToggle")) { if (selected || editing) { if (editing) finishEdit(); select(null); } return; }
    if (window.FlatlayProps?.hit(e.clientX, e.clientY)) return;   // a desk prop is being picked up
    if (window.FlatlayDesk?.tool === "pencil") return;               // the pencil draws (ink.js); on iPad a finger here does nothing
    const onBook = e.target.closest?.("#book");
    if ((selected || editing) && !onBook) { if (editing) finishEdit(); select(null); }   // a press on the desk, a tab or a panel lets go too
    if (window.FlatlayDesk?.tool !== "pen") {
      // without the pen: a click on empty paper only lets go of the selected box
      if ((selected || editing) && onBook) { if (editing) finishEdit(); select(null); e.stopImmediatePropagation(); e.preventDefault(); }
      return;
    }
    if (!onBook || !window.notebook.idle() || window.notebook.closed()) return;
    const sheet = [...document.querySelectorAll("#pl > .sheet, #pr > .sheet")].find(sh => { const r = sh.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
    if (!sheet || sheet.classList.contains("endpaper")) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (editing) finishEdit();
    const face = +sheet.parentElement.dataset.face, r = sheet.getBoundingClientRect(), k = r.width / PW;
    const font = byId(selected)?.font || "hand", ink = byId(selected)?.ink || lastInk, size = FONTS[font][1];
    // a tap places a text box; a drag draws (finger, mouse or pencil)
    const pid = e.pointerId, sx = e.clientX, sy = e.clientY;
    const snap = ev => ({ clientX: ev.clientX, clientY: ev.clientY, timeStamp: ev.timeStamp, pointerType: ev.pointerType, pressure: ev.pressure });
    const pts = [snap(e)];
    const cleanup = () => { removeEventListener("pointermove", mv, true); removeEventListener("pointerup", upf, true); removeEventListener("pointercancel", cx, true); };
    const mv = ev => {
      if (ev.pointerId !== pid) return; ev.preventDefault(); pts.push(snap(ev));
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 8) cleanup();   // a drag isn't a tap: no box (drawing is the pencil's job)
    };
    const cx = ev => { if (ev.pointerId === pid) cleanup(); };
    const upf = ev => { if (ev.pointerId !== pid) return; cleanup(); placeBox(); };
    addEventListener("pointermove", mv, true); addEventListener("pointerup", upf, true); addEventListener("pointercancel", cx, true);
    function placeBox() {
    const x = Math.min(PW - 60, (e.clientX - r.left) / k - 4), y = Math.min(PH - 30, (e.clientY - r.top) / k - size * .9);
    const t = { id: crypto.randomUUID(), face, type: "text", x, y, w: Math.min(220, PW - x - 12), h: size * 1.6, text: "", font, size, ink, z: topZ() };
    items.push(t);
    const el = makeBox(t, true); sheet.appendChild(el);
    window.FlatlaySound?.tap?.();
    edit(t, el);   // inside the tap itself: iOS only raises the keyboard for a focus that happens during the touch
    }
  }, true);

  addEventListener("keydown", e => {
    if (editing || !selected || document.activeElement?.isContentEditable) return;
    if (e.key === "Delete" || e.key === "Backspace") { const t = byId(selected); if (t) { e.preventDefault(); e.stopImmediatePropagation(); drop(t); liveEl(t.id)?.remove(); select(null); } }
    if (e.key === "Enter") { const t = byId(selected), el = t && liveEl(t.id); if (el) { e.preventDefault(); edit(t, el); } }
  }, true);
  // page turns / redraws drop the selection (the boxes are rebuilt)
  const prevShown = window.onSpreadShown;
  window.onSpreadShown = s => { if (editing) finishEdit(); selected = null; bar.classList.remove("on"); prevShown && prevShown(s); };
  addEventListener("resize", () => drawBar());

  window.FlatlayText = { fonts: FONTS, inks: INKS, maxZ: () => Math.max(0, ...items.map(t => t.z)), weight: f => items.filter(t => t.face === f).length * .05 };
  loadAll();
})();
