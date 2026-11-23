// Corner turning: pinch a page corner and it curls diagonally toward your finger.
// A small lift peeks and drops back; pull far enough and the crease sweeps to the spine and the page turns.
// Riffle: drag down the outer edge of the pages and they fan past.
// Shares notebook.js's globals (classic scripts share one global scope): F, spread, mode, LAST, PW, PH, ...
(() => {
  const W = PW, H = PH, CORNER = 78, EDGE_IN = 16, EDGE_OUT = 22;
  const css = document.createElement("style");
  css.textContent = `
    #curl { position: absolute; left: 0; top: 0; width: ${2 * W}px; height: ${H}px; pointer-events: none; display: none; }
    #curl .under, #curl .flap { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; overflow: hidden; background: var(--paper); }
    #curl .flapWrap { position: absolute; inset: 0; }
    /* the flap's shadow is its own blurred polygon: filtering the flap itself re-rasterises every sticker on it each frame */
    #curl .shadeCast { filter: blur(3.5px); transform: translate(3px, 5px); }
    #curl .flap { transform-origin: 0 0; }
    #curl svg { position: absolute; left: 0; top: 0; width: ${2 * W}px; height: ${H}px; overflow: visible; }`;
  document.head.appendChild(css);
  const curlEl = document.createElement("div"); curlEl.id = "curl"; curlEl.className = "p3";
  curlEl.innerHTML = `<div class="under"></div>
    <svg class="shadeUnder"><defs><linearGradient id="cuG1" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#1e1206" stop-opacity=".42"/><stop offset="1" stop-color="#1e1206" stop-opacity="0"/></linearGradient></defs><polygon fill="url(#cuG1)"/></svg>
    <svg class="shadeCast"><polygon fill="rgba(30,18,6,.36)"/></svg>
    <div class="flapWrap"><div class="flap"></div></div>
    <svg class="shadeFlap"><defs><linearGradient id="cuG2" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#2a1a0a" stop-opacity=".30"/><stop offset=".18" stop-color="#fff8e8" stop-opacity=".22"/>
      <stop offset=".55" stop-color="#fff8e8" stop-opacity="0"/><stop offset="1" stop-color="#2a1a0a" stop-opacity=".12"/></linearGradient></defs><polygon fill="url(#cuG2)"/></svg>`;
  book.appendChild(curlEl);
  const under = curlEl.querySelector(".under"), flap = curlEl.querySelector(".flap");
  const shU = curlEl.querySelector(".shadeUnder polygon"), shF = curlEl.querySelector(".shadeFlap polygon"), shC = curlEl.querySelector(".shadeCast polygon");
  const g1 = curlEl.querySelector("#cuG1"), g2 = curlEl.querySelector("#cuG2");

  // world coords: spine at x = 0, right page x ∈ [0, W], left page x ∈ [-W, 0], y ∈ [0, H]
  function toWorld(e) {
    const r = book.getBoundingClientRect(), s = r.width / (2 * W);
    return { x: (e.clientX - r.left) / s - W, y: (e.clientY - r.top) / s, s };
  }
  const sheetHTML = i => F[i] || "";
  // gutter shading: the page underneath has it already; the flap gains it as it lands on the other page
  function fill(el, i, side, lands) {
    el.innerHTML = sheetHTML(i); const sh = el.firstElementChild; if (sh) sh.style.left = "0px";
    const sheet = el.querySelector(".sheet"), o = lands ? ` style="opacity:var(--cf,0)"` : ` style="opacity:1"`;
    sheet?.insertAdjacentHTML("beforeend", `<div class="tdome ${side}"${o}></div><div class="tgut ${side}"${o}></div>`);
    faceHook(el, i, false);
  }

  let st = null;   // the corner being handled
  function render(T) {
    const box = st.side === 1 ? { x0: 0, x1: W, y0: 0, y1: H } : { x0: -W, x1: 0, y0: 0, y1: H };
    const g = Fold.geom(box, st.C, T);
    if (!g) { curlEl.style.visibility = "hidden"; return; }
    curlEl.style.visibility = "visible";
    // the page underneath shows through where the corner has lifted
    under.style.transform = `translate(${box.x0 + W}px, 0)`;
    under.style.clipPath = Fold.poly(g.folded, box.x0, 0);
    // the flap is the back of the page, folded over: verso (laid out where it lands after a full turn), mirrored at the spine, reflected at the crease
    const ob = -box.x1;                                  // left edge of the other page, in world x
    const A = Fold.mul(g.R, [-1, 0, 0, 1, 0, 0]);        // reflect at crease ∘ mirror at spine
    const M = Fold.mul([1, 0, 0, 1, W, 0], Fold.mul(A, [1, 0, 0, 1, ob, 0]));
    flap.style.transform = `matrix(${M.map(v => v.toFixed(5)).join(",")})`;
    flap.style.clipPath = Fold.poly(g.folded.map(p => ({ x: -p.x, y: p.y })), ob, 0);
    // shading: a soft shadow on the revealed page at the crease, and the curl of the flap catching light
    shU.setAttribute("points", Fold.svgPts(g.folded, W));
    shF.setAttribute("points", Fold.svgPts(g.flap, W));
    shC.setAttribute("points", Fold.svgPts(g.flap, W));
    // near the end of a turn the curl's highlights fade and the landing page's gutter fades in, so the hand-off doesn't pop
    const pulled = (st.C.x - T.x) * st.side / W, e0 = Math.max(0, Math.min(1, (pulled - 1.55) / .45)), e = e0 * e0 * (3 - 2 * e0);
    curlEl.style.setProperty("--cf", e.toFixed(3));
    shU.style.opacity = shF.style.opacity = (1 - e).toFixed(3); shC.style.opacity = (1 - e * .8).toFixed(3);
    const m = g.m, n = g.n;
    g1.setAttribute("x1", m.x + W); g1.setAttribute("y1", m.y); g1.setAttribute("x2", m.x - n.x * 70 + W); g1.setAttribute("y2", m.y - n.y * 70);
    const L = Math.max(30, g.reach);
    g2.setAttribute("x1", m.x + W); g2.setAttribute("y1", m.y); g2.setAttribute("x2", m.x + n.x * L + W); g2.setAttribute("y2", m.y + n.y * L);
  }
  function constrain(T) {
    const top = st.C.y === 0, near = { x: 0, y: top ? 0 : H }, far = { x: 0, y: top ? H : 0 };
    return keepOnBook(Fold.constrain(T, [{ at: near, r: W }, { at: far, r: Math.hypot(W, H) }]));
  }
  // the folded flap must land on the book: once the crease would run out through the top or bottom edge, the page's other
  // outer corner folds too and would hang off the book. Slide the target back toward a straight-across pull until it fits.
  function flapFits(T) {
    const box = st.side === 1 ? { x0: 0, x1: W, y0: 0, y1: H } : { x0: -W, x1: 0, y0: 0, y1: H };
    const g = Fold.geom(box, st.C, T); if (!g) return true;
    return g.flap.every(p => p.y >= -1 && p.y <= H + 1 && p.x >= -W - 1 && p.x <= W + 1);
  }
  function keepOnBook(T) {
    if (flapFits(T)) return T;
    // two ways back onto the book: from where the corner was last frame (smooth), or from a straight-across pull (always fits).
    // take whichever lands nearer the hand, so the flap never jumps or vanishes
    const toward = S => {
      let lo = 0, hi = 1;
      for (let i = 0; i < 10; i++) { const t = (lo + hi) / 2; flapFits({ x: S.x + (T.x - S.x) * t, y: S.y + (T.y - S.y) * t }) ? lo = t : hi = t; }
      return { x: S.x + (T.x - S.x) * lo, y: S.y + (T.y - S.y) * lo };
    };
    const a = toward({ x: T.x, y: st.C.y }), b = st.T && flapFits(st.T) ? toward(st.T) : a;
    return Math.hypot(a.x - T.x, a.y - T.y) <= Math.hypot(b.x - T.x, b.y - T.y) ? a : b;
  }
  function show(on) {
    curlEl.style.display = on ? "block" : "none";
    curlEl.style.transform = `translateZ(${(Math.max(lt, rt) + 3).toFixed(2)}px)`;
  }

  function animateTo(target, dur, arc, done) {
    const from = { ...st.T }, t0 = performance.now();
    const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const step = () => {
      const t = Math.min(1, (performance.now() - t0) / dur), e = ease(t);
      const lift = Math.sin(Math.PI * e) * arc * (st.C.y === 0 ? 1 : -1);   // the corner swings inward on its way over
      st.T = constrain({ x: from.x + (target.x - from.x) * e, y: from.y + (target.y - from.y) * e + lift });
      render(st.T);
      if (st.lastT) window.FlatlaySound?.corner(Math.hypot(st.T.x - st.lastT.x, st.T.y - st.lastT.y) / 16.7);
      st.lastT = { ...st.T };
      if (t < 1) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  }

  function startCorner(e, side, top) {
    const k = side === 1 ? spread : spread - 1;
    if (isBoard(k)) return false;
    const C = { x: side * W, y: top ? 0 : H };
    const P0 = toWorld(e);
    st = { side, k, C, T: { ...C }, P0, grab: { x: P0.x - C.x, y: P0.y - C.y }, moved: false, samples: [[e.timeStamp, P0.x]] };
    const ss = side === 1 ? "r" : "l", os = side === 1 ? "l" : "r";
    fill(under, side === 1 ? 2 * spread + 3 : 2 * spread - 2, ss, false);
    fill(flap, side === 1 ? 2 * spread + 2 : 2 * spread - 1, os, true);
    mode = "corner"; show(true);
    // a pinch lifts the corner a touch right away; the hand then holds the lifted corner (it doesn't drop flat on the first move)
    st.T = constrain({ x: C.x - side * 14, y: C.y + (top ? 10 : -10) }); render(st.T);
    st.grab = { x: P0.x - st.T.x, y: P0.y - st.T.y };
    addEventListener("pointermove", move, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
    return true;
  }
  function move(e) {
    if (!st) return;
    const P = toWorld(e);
    if (Math.hypot(P.x - st.P0.x, P.y - st.P0.y) > 4) st.moved = true;
    for (const ce of (e.getCoalescedEvents?.() || [])) st.samples.push([ce.timeStamp, toWorld(ce).x]);
    st.samples.push([e.timeStamp, P.x]); while (st.samples.length > 16) st.samples.shift();
    const pT = st.T; st.T = constrain({ x: P.x - st.grab.x, y: P.y - st.grab.y });
    const now = e.timeStamp, dtm = Math.max(4, now - (st.lastMove || now - 16)); st.lastMove = now;
    window.FlatlaySound?.corner(Math.hypot(st.T.x - pT.x, st.T.y - pT.y) / dtm);   // a crinkle that follows the hand
    render(st.T);
  }
  function up(e) {
    removeEventListener("pointermove", move, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true);
    if (!st) return;
    if (e?.type === "pointerup") st.samples.push([e.timeStamp, toWorld(e).x]);   // the release itself counts toward a flick
    const now = e?.timeStamp ?? performance.now(), recent = st.samples.filter(([t]) => now - t < 110);
    const v = recent.length > 1 ? (recent[recent.length - 1][1] - recent[0][1]) / Math.max(1, recent[recent.length - 1][0] - recent[0][0]) : 0;
    const toward = -st.side * v;                                   // px/ms toward the spine
    const pulled = (st.C.x - st.T.x) * st.side / W;                 // 0 = resting, 2 = all the way over
    const complete = !st.moved || pulled > 0.75 || toward > 0.45;   // a plain pinch-and-release turns the page too
    const s0 = st;
    if (complete) {
      animateTo({ x: -s0.C.x, y: s0.C.y }, 420 + 380 * (1 - Math.min(1, pulled / 2)), 18, () => {
        show(false); st = null; mode = "idle"; finish(s0.side === 1 ? s0.k + 1 : s0.k);
      });
    } else {
      animateTo({ ...s0.C }, 260, 0, () => { show(false); st = null; mode = "idle"; window.FlatlaySound?.still(); window.FlatlaySound?.tap(); });   // peeked; drops back
    }
  }

  // riffle: drag along the outer edge of the page block and pages fan past
  let rf = null;
  function startRiffle(e, side) {
    // a riffle fans pages only; it stops before the cover boards
    rf = { side, y: toWorld(e).y, acc: 0, left: side === 1 ? (LAST - 1) - spread : spread - 1 };
    rush = 0.3;
    addEventListener("pointermove", riffleMove, true); addEventListener("pointerup", riffleUp, true); addEventListener("pointercancel", riffleUp, true);
  }
  function riffleMove(e) {
    if (!rf) return;
    const y = toWorld(e).y; rf.acc += Math.abs(y - rf.y); rf.y = y;
    while (rf.acc >= 30 && rf.left > 0) {   // only count turns the book actually took
      if (!(rf.side === 1 ? next(true) : prev(true))) break;
      rf.acc -= 30; rf.left--;
    }
  }
  function riffleUp() {
    removeEventListener("pointermove", riffleMove, true); removeEventListener("pointerup", riffleUp, true); removeEventListener("pointercancel", riffleUp, true);
    rf = null; setTimeout(() => { if (queued === 0 && mode === "idle") rush = 0.62; }, 400);
    const restore = setInterval(() => { if (queued === 0 && mode === "idle") { rush = 0.62; clearInterval(restore); } }, 200);
  }

  // touch router: corners and the page edge are claimed here, before the whole-page drag sees the press
  addEventListener("pointerdown", e => {
    if (mode !== "idle" || e.button > 0 || (window.FlatlayDesk?.tool === "pencil" && !(e.pointerType === "touch" && window.FlatlayPencil?.penOnly))) return;   // with the pencil, corners are for drawing (on iPad, fingers still turn)
    if (spread === 0 || spread === LAST) return;                  // closed book: the cover handles it
    if (e.target.closest?.("#sheet, #photos, #tray, #settings, .sticker-ghost, .tbox, .tb-bar")) return;
    if (window.FlatlayPlace?.solidHit(e.clientX, e.clientY) || window.FlatlayProps?.hit(e.clientX, e.clientY)) return;   // a sticker or a desk prop takes the press   // real sticker under the finger: it takes the press
    const p = toWorld(e), ax = Math.abs(p.x), side = p.x >= 0 ? 1 : -1;
    // hit zones never shrink below a fingertip on screen
    const cz = Math.max(CORNER, 44 / p.s), ein = Math.max(EDGE_IN, 18 / p.s), eout = Math.max(EDGE_OUT, 20 / p.s);
    if (p.y < -12 || p.y > H + 12 || ax > W + eout) return;
    const inCorner = ax > W - cz && (p.y < cz || p.y > H - cz);
    const onEdge = !inCorner && ax > W - ein && p.y > cz && p.y < H - cz;
    if (inCorner) {
      if ((side === 1 && spread >= LAST - 1) || (side === -1 && spread <= 1)) return;   // next leaf is a board: normal turn
      if (startCorner(e, side, p.y < H / 2)) { e.stopImmediatePropagation(); e.preventDefault(); }
    } else if (onEdge) {
      startRiffle(e, side); e.stopImmediatePropagation(); e.preventDefault();
    }
  }, true);
})();
