// Apple Pencil: the pencil draws, fingers do everything else (iPad Safari and the iPad app).
// Loaded first so its listeners run before every other script's: a Pencil press on the open spread goes straight to the ink,
// and while the Pencil is on the glass a resting palm can't turn pages or pick things up.
// Once a pen has been seen, fingers never draw (like Notes' "only draw with Apple Pencil").
(() => {
  let penSeen = false, live = null, hoverT = 0;
  const dot = document.createElement("div"); dot.id = "penHover";
  const chip = document.createElement("div"); chip.id = "penChip";
  const css = document.createElement("style");
  css.textContent = `
    #penHover { position: fixed; left: 0; top: 0; width: 6px; height: 6px; margin: -3px 0 0 -3px; border-radius: 50%; z-index: 60;
      background: rgba(52,52,58,.42); pointer-events: none; opacity: 0; transition: opacity .18s, width .18s, height .18s, margin .18s; }
    #penHover.on { opacity: 1; }
    body.pencil-erase #penHover { width: 16px; height: 16px; margin: -8px 0 0 -8px; background: none; box-shadow: inset 0 0 0 1.2px rgba(52,52,58,.55); }
    #penChip { position: fixed; left: 0; top: 0; z-index: 61; pointer-events: none; padding: 7px 11px; border-radius: 9px; opacity: 0;
      background: #db3a26; color: #fffcf3; box-shadow: 0 1px 2px rgba(40,28,14,.25), 0 6px 14px rgba(40,28,14,.18);
      font: 500 10.5px/1 "Zen Kaku Gothic New", sans-serif; letter-spacing: .14em; text-transform: uppercase; transition: opacity .25s; }
    #penChip.on { opacity: 1; }`;
  document.head.appendChild(css);
  const mount = () => document.body.append(dot, chip);
  document.body ? mount() : addEventListener("DOMContentLoaded", mount);

  let lastX = innerWidth / 2, lastY = innerHeight / 2, chipT = 0;
  function say(text, x, y) {   // a little label by the tip (or the fingers) when the Pencil switches ends, or on undo
    if (x != null) { lastX = x; lastY = y; }
    chip.textContent = text;
    chip.style.transform = `translate(${Math.round(Math.min(innerWidth - 90, lastX + 16))}px, ${Math.round(Math.max(10, lastY - 34))}px)`;
    chip.classList.add("on"); clearTimeout(chipT); chipT = setTimeout(() => chip.classList.remove("on"), 900);
  }

  // a modal tool (the lasso) takes every pointer event before anything else, so the notebook underneath stays still
  for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) addEventListener(type, e => {
    if (e.pointerType === "pen" && type === "pointerdown" && !penSeen) { penSeen = true; document.body.classList.add("has-pen"); }
    if (window.FlatlayModal?.(e)) e.stopImmediatePropagation();
  }, true);

  addEventListener("pointerdown", e => {
    if (e.pointerType === "pen") {
      if (!penSeen) { penSeen = true; document.body.classList.add("has-pen"); }
      live = e.pointerId; dot.classList.remove("on"); lastX = e.clientX; lastY = e.clientY;
      if (window.FlatlayInk?.penDown?.(e)) e.stopImmediatePropagation();   // drawing: nothing else hears this press
      return;
    }
    if (e.pointerType === "touch" && live != null) { e.stopImmediatePropagation(); e.preventDefault(); }   // a palm while the Pencil is down
  }, true);
  for (const type of ["pointermove", "pointerup", "pointercancel"]) addEventListener(type, e => {
    if (e.pointerType === "touch" && live != null) { e.stopImmediatePropagation(); return; }
    if (e.pointerType !== "pen") return;
    if (type !== "pointermove" && e.pointerId === live) live = null;
    lastX = e.clientX; lastY = e.clientY;
    // hover (Pencil Pro / newer Pencils): a faint dot where the tip will land
    if (type === "pointermove" && !e.buttons) {
      dot.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; dot.classList.add("on");
      clearTimeout(hoverT); hoverT = setTimeout(() => dot.classList.remove("on"), 160);
    }
  }, true);
  addEventListener("pointerleave", e => { if (e.pointerType === "pen") dot.classList.remove("on"); }, true);

  // two-finger tap = undo, three-finger tap = redo (the iPad convention; there's no ⌘Z without a keyboard).
  // When a second finger lands right after the first, the first finger's press is cancelled (so it can't turn the page or
  // drop a sticker) and every finger of the tap is kept from the notebook until they all lift.
  const fingers = new Map();   // pointerId -> { x, y, t, target }
  let tap = null;              // { ids: Set, t0, n, moved }
  addEventListener("pointerdown", e => {
    if (e.pointerType !== "touch" || live != null) return;
    const now = performance.now();
    if (tap) { tap.ids.add(e.pointerId); tap.n = Math.max(tap.n, tap.ids.size); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: now }); e.stopImmediatePropagation(); e.preventDefault(); return; }
    const first = [...fingers.entries()].find(([, f]) => now - f.t < 220 && !f.moved);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: now, target: e.target });
    if (!first) return;
    const [fid, f] = first;
    tap = { ids: new Set([fid, e.pointerId]), t0: f.t, n: 2, moved: false };
    e.stopImmediatePropagation(); e.preventDefault();
    try { (f.target?.isConnected ? f.target : window).dispatchEvent(new PointerEvent("pointercancel", { pointerId: fid, pointerType: "touch", isPrimary: true, clientX: f.x, clientY: f.y, bubbles: true })); } catch (_) {}
  }, true);
  for (const type of ["pointermove", "pointerup", "pointercancel"]) addEventListener(type, e => {
    if (e.pointerType !== "touch" || !e.isTrusted) return;
    const f = fingers.get(e.pointerId);
    if (f && type === "pointermove" && Math.hypot(e.clientX - f.x, e.clientY - f.y) > 14) { f.moved = true; if (tap?.ids.has(e.pointerId)) tap.moved = true; }
    if (type !== "pointermove") fingers.delete(e.pointerId);
    if (!tap?.ids.has(e.pointerId)) return;
    e.stopImmediatePropagation();
    if (type === "pointermove") return;
    tap.ids.delete(e.pointerId);
    if (tap.ids.size) return;
    const t = tap; tap = null;
    if (t.moved || type === "pointercancel" || performance.now() - t.t0 > 450) return;   // a pinch or a hold, not a tap
    const ink = window.FlatlayInk; if (!ink) return;
    const ok = t.n >= 3 ? ink.redo() : ink.undo();
    say(ok ? (t.n >= 3 ? "redo" : "undo") : (t.n >= 3 ? "nothing to redo" : "nothing to undo"), e.clientX, e.clientY);
    if (ok) window.FlatlaySound?.tap?.();
  }, true);

  window.FlatlayPencil = {
    get penOnly() { return penSeen; },
    get live() { return live != null; },
    // Pencil double-tap / squeeze (sent by the iPad app): swap between the point and the eraser
    toggleErase() {
      const ink = window.FlatlayInk; if (!ink?.setErase) return;
      ink.setErase(!ink.erasing); say(ink.erasing ? "eraser" : "pencil");
    },
  };
})();
