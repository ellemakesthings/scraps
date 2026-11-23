// Stickers on pages, handled like paper.
//  - press a sticker on the sheet: its corner curls up first, then it lifts off and follows your hand
//  - drop it on a page: it presses down, a sheen sweeps across it
//  - grab a placed sticker near a corner: that corner peels up; pull far enough and it comes free
//  - grab the middle to move it; click it for rotate / resize handles; × or Delete puts it back on the sheet
// A placed sticker belongs to its page (page-local px), so it turns with the page.
(() => {
  const inExtension = !!(window.chrome && chrome.runtime && chrome.runtime.id);   // only for talking to the extension's service worker
  const hasStore = typeof FlatlayDB !== "undefined" && typeof indexedDB !== "undefined";
  if (!hasStore || !window.notebook) return;
  const { PW } = window.notebook;
  const css = document.createElement("style");
  css.textContent = `
    .placed { position: absolute; transform-origin: 50% 50%; z-index: 55; }
    /* the shadow sits on the sticker image itself: a filter on the whole sticker element makes the compositor
       redraw it every frame of a page turn */
    .placed .stk > .face, .placed.lite > img:first-child { filter: drop-shadow(0 .6px .5px rgba(30,20,10,.35)) drop-shadow(0 1.5px 2px rgba(30,20,10,.15)); }
    .placed.lite > img:first-child { display: block; width: 100%; pointer-events: none; }   /* copies riding a turning page: one plain image */
    .placed.live { cursor: grab; touch-action: none; }
    .placed.live:active { cursor: grabbing; }
    .stk { position: relative; }
    .stk > .face { display: block; width: 100%; height: 100%; pointer-events: none; -webkit-user-drag: none; }
    .stk > .backWrap { position: absolute; inset: 0; pointer-events: none; filter: drop-shadow(.8px 1.5px 1.2px rgba(30,18,6,.35)); }
    /* the folded flap: the sticker's cream backside plus its shading, folded as one piece and cut to the sticker's own shape */
    .stk .flapBox { position: absolute; left: 0; top: 0; width: 100%; height: 100%; transform-origin: 0 0; display: none; }
    .stk .back { position: absolute; left: 0; top: 0; width: 100%; height: 100%; filter: brightness(0) invert(1) sepia(.18) brightness(.97); }
    .stk .flapBox svg { position: absolute; left: 0; top: 0; width: 100%; height: 100%; overflow: visible;
      -webkit-mask-size: 100% 100%; mask-size: 100% 100%; }
    .ptape { position: absolute; left: 50%; top: -9px; width: 38%; height: 18px; margin-left: -19%; background: url(assets/tape.png) center / cover;
      opacity: .86; transform: rotate(var(--tr, -2deg)); pointer-events: none; z-index: 2; box-shadow: 0 .5px 1px rgba(40,26,12,.15); }
    .stk > .gloss, .placed.lite > .gloss { position: absolute; left: 0; top: 0; width: 100%; height: 100%; pointer-events: none; mix-blend-mode: soft-light; opacity: .4;
      filter: grayscale(1) brightness(2.3);
      -webkit-mask-image: linear-gradient(118deg, transparent 18%, #000 38%, transparent 56%, transparent 68%, rgba(0,0,0,.55) 80%, transparent 92%);
              mask-image: linear-gradient(118deg, transparent 18%, #000 38%, transparent 56%, transparent 68%, rgba(0,0,0,.55) 80%, transparent 92%); }
    .stk > .sheen { position: absolute; inset: 0; pointer-events: none; opacity: 0; mix-blend-mode: screen;
      -webkit-mask-size: 100% 100%; mask-size: 100% 100%;
      background: linear-gradient(105deg, transparent 38%, rgba(255,255,255,.75) 50%, transparent 62%) 140% 0 / 260% 100% no-repeat; }
    .placed .hd { display: none; position: absolute; transform: scale(var(--hk, 1)); }
    .placed.sel .hd { display: block; }
    .placed.sel::before { content: ""; position: absolute; inset: -7px; border: 1.5px dashed #2e6ad1; border-radius: 5px; pointer-events: none; }
    .placed .h-rot { left: 50%; top: -38px; width: 18px; height: 18px; margin-left: -9px; border-radius: 50%; background: #fffcf3; border: 2px solid #2e6ad1; cursor: grab; }
    .placed .h-rot::after { content: ""; position: absolute; left: 50%; top: 16px; width: 1.5px; height: 15px; margin-left: -.75px; background: #2e6ad1; }
    .placed .h-size { right: -14px; bottom: -14px; width: 16px; height: 16px; background: #2e6ad1; border: 2px solid #fffcf3; border-radius: 3px; cursor: nwse-resize; }
    .placed .h-del { right: -16px; top: -16px; width: 22px; height: 22px; border-radius: 50%; background: #3a2c1e; color: #fffcf3;
      font: 600 14px/22px system-ui; text-align: center; cursor: pointer; }
    .sticker-ghost { position: fixed; z-index: 30; pointer-events: none; transform-origin: 50% 50%;
      transition: filter .18s; filter: drop-shadow(0 2px 2px rgba(0,0,0,.25)); }
    .sticker-ghost.lifted { filter: drop-shadow(0 14px 16px rgba(0,0,0,.32)) drop-shadow(0 3px 4px rgba(0,0,0,.22)); }`;
  document.head.appendChild(css);

  // ---------- the curl renderer: a sticker whose corner C is pulled to T ----------
  let gid = 0;
  function buildStk(src, w, h) {
    const el = document.createElement("div"); el.className = "stk"; el.style.width = w + "px"; el.style.height = h + "px";
    const id = "stkG" + (++gid);
    el.innerHTML = `<img class="face" draggable="false"><img class="gloss" draggable="false" alt=""><div class="backWrap"><div class="flapBox"><img class="back" draggable="false">
      <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#2a1a0a" stop-opacity=".34"/><stop offset=".07" stop-color="#2a1a0a" stop-opacity=".12"/><stop offset=".2" stop-color="#ffffff" stop-opacity=".32"/>
        <stop offset=".38" stop-color="#ffffff" stop-opacity="0"/><stop offset=".78" stop-color="#2a1a0a" stop-opacity=".04"/><stop offset="1" stop-color="#2a1a0a" stop-opacity=".1"/>
      </linearGradient></defs><rect width="${w}" height="${h}" fill="url(#${id})"/></svg></div></div><div class="sheen"></div>`;
    const face = el.querySelector(".face"), back = el.querySelector(".back"), sheen = el.querySelector(".sheen"), flapBox = el.querySelector(".flapBox"), svg = el.querySelector(".flapBox svg");
    face.src = src; el.querySelector(".gloss").src = src;
    const st = { el, face, gloss: el.querySelector(".gloss"), back, flapBox, sheen, svg, src, armed: false, grad: el.querySelector("linearGradient"), w, h, mask: null, req: null };
    getMask(src).then(m => { st.mask = m; if (st.req) curlAt(st, st.req.C, st.req.k); });
    return st;
  }
  // the backside + shading masks are only set up the first time a sticker actually curls or gets pressed
  // (parsing a big image as CSS masks for every sticker on every page render is what made full pages slow)
  function arm(st) {
    if (st.armed) return; st.armed = true;
    st.back.src = st.src;
    st.sheen.style.webkitMaskImage = st.sheen.style.maskImage = `url("${st.src}")`;
    st.svg.style.webkitMaskImage = st.svg.style.maskImage = `url("${st.src}")`;   // shading only where there is sticker
  }
  const corners = (w, h) => [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];
  // cut-outs aren't rectangles: sample each image's alpha once so folds start at its real edge
  const masks = new Map(), maskNow = new Map();   // maskNow: masks that have finished loading, for synchronous hit tests
  function getMask(src) {
    if (!masks.has(src)) masks.set(src, new Promise(res => {
      const im = new Image(); im.onload = () => {
        const k = 96 / Math.max(im.naturalWidth, im.naturalHeight), w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k));
        const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); g.drawImage(im, 0, 0, w, h);
        const a = g.getImageData(0, 0, w, h).data, alpha = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) alpha[i] = a[i * 4 + 3];
        const m = { w, h, alpha }; maskNow.set(src, m); res(m);
      }; im.onerror = () => res(null); im.src = src;
    }));
    return masks.get(src);
  }
  // how far in from point C (on the box edge) toward the centre before the sticker actually starts, in element px
  function edgeDepth(s, C) {
    const m = s.mask; if (!m) return 0;
    const cx = s.w / 2, cy = s.h / 2, len = Math.hypot(cx - C.x, cy - C.y); if (len < 1) return 0;
    const steps = Math.ceil(len / s.w * m.w * 1.5) + 2;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, x = C.x + (cx - C.x) * t, y = C.y + (cy - C.y) * t;
      const mx = Math.min(m.w - 1, Math.max(0, Math.floor(x / s.w * m.w))), my = Math.min(m.h - 1, Math.max(0, Math.floor(y / s.h * m.h)));
      if (m.alpha[my * m.w + mx] > 60) return t * len;
    }
    return -1;   // nothing solid along this line (a ring, a gap between figures): don't fold here
  }
  // is there actual sticker under this point (element px)?
  function solidAt(s, q) {
    const m = s.mask; if (!m) return true;
    const mx = Math.floor(q.x / s.w * m.w), my = Math.floor(q.y / s.h * m.h);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {   // a pixel of slack around thin edges
      const x = mx + dx, y = my + dy;
      if (x >= 0 && y >= 0 && x < m.w && y < m.h && m.alpha[y * m.w + x] > 40) return true;
    }
    return false;
  }
  // where a ray from the centre through q leaves the box
  function exitPoint(w, h, q) {
    const cx = w / 2, cy = h / 2, vx = q.x - cx, vy = q.y - cy;
    if (Math.abs(vx) < 1e-6 && Math.abs(vy) < 1e-6) return { x: w, y: h };
    const tx = vx > 0 ? (w - cx) / vx : vx < 0 ? -cx / vx : Infinity, ty = vy > 0 ? (h - cy) / vy : vy < 0 ? -cy / vy : Infinity, t = Math.min(tx, ty);
    return { x: cx + vx * t, y: cy + vy * t };
  }
  function setCurl(s, C, T) {
    const g = C && T ? Fold.geom({ x0: 0, y0: 0, x1: s.w, y1: s.h }, C, T) : null;
    if (!g) { s.face.style.clipPath = s.gloss.style.clipPath = ""; s.flapBox.style.display = "none"; return; }
    arm(s);
    s.face.style.clipPath = s.gloss.style.clipPath = Fold.poly(g.rest);
    s.flapBox.style.display = "block";
    s.flapBox.style.transform = `matrix(${g.R.map(v => v.toFixed(5)).join(",")})`;
    s.flapBox.style.clipPath = Fold.poly(g.folded);
    // in the flap's own (unfolded) coords the crease is at m and the flap runs toward -n: dark at the crease, catching light, then settling
    const L = Math.max(4, g.reach);
    s.grad.setAttribute("x1", g.m.x); s.grad.setAttribute("y1", g.m.y); s.grad.setAttribute("x2", g.m.x - g.n.x * L); s.grad.setAttribute("y2", g.m.y - g.n.y * L);
  }
  // fold k px of the actual sticker over, starting from box-edge point C (toward the centre)
  function foldTarget(s, C, k) {
    const cx = s.w / 2, cy = s.h / 2, d = Math.hypot(cx - C.x, cy - C.y) || 1, depth = edgeDepth(s, C);
    if (depth < 0) return null;
    const reach = 2 * (depth + k);   // the crease sits halfway along C→T
    return { x: C.x + (cx - C.x) / d * reach, y: C.y + (cy - C.y) / d * reach };
  }
  function curlAt(s, C, k) { s.req = { C, k }; setCurl(s, C, k > .3 ? foldTarget(s, C, k) : null); }
  function press(s) {   // thumb presses it down; a sheen sweeps across
    arm(s); window.FlatlaySound?.press();
    s.el.animate([{ transform: "scale(1.06)" }, { transform: "scale(.985)", offset: .55 }, { transform: "scale(1)" }], { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)" });
    s.sheen.style.opacity = 1;
    s.sheen.animate([{ backgroundPosition: "140% 0" }, { backgroundPosition: "-40% 0" }], { duration: 520, easing: "cubic-bezier(.4,0,.2,1)" }).onfinish = () => { s.sheen.style.opacity = 0; };
  }

  let placed = [], selected = null, justPlaced = null;
  const onFace = i => placed.filter(p => p.face === i).sort((a, b) => a.z - b.z);
  const byId = id => placed.find(p => p.id === id);
  const save = p => FlatlayDB.putPlaced(p).catch(err => console.warn("[flatlay] couldn't save sticker", err));
  const topZ = () => Math.max(0, ...placed.map(q => q.z), window.FlatlayText?.maxZ?.() || 0) + 1;
  // a sticker goes back to its sheet; a photo print goes back in the envelope
  const putBackFor = sticker => sticker.kind === "photo" ? window.FlatlayPhotos?.putBack(sticker) : window.FlatlaySheets?.putBack(sticker);

  // ---------- render into whatever face the notebook just drew ----------
  // the rotated box of a placed sticker, in page px
  function boxOf(p) {
    const a = p.rot * Math.PI / 180, w = p.w, h = p.w * p.aspect, c = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
    const hw = (w * c + h * sn) / 2, hh = (w * sn + h * c) / 2, cx = p.x + w / 2, cy = p.y + h / 2;
    return { x0: cx - hw, x1: cx + hw, y0: cy - hh, y1: cy + hh, hw, hh, cx, cy };
  }
  window.onFaceRendered = (el, i, live, slice) => {
    const sheet = el.querySelector(".sheet"); if (!sheet) return;
    for (const p of onFace(i)) {
      if (slice) { const b = boxOf(p); if (b.x1 < slice.x0 - 6 || b.x0 > slice.x1 + 6) continue; }
      sheet.appendChild(live ? makeEl(p, true) : makeLite(p));
    }
  };
  let keepSel = null;   // a refresh that doesn't change the spread keeps the selection
  window.onSpreadShown = () => { selected = keepSel; keepSel = null; };
  function makeLite(p) {
    const el = document.createElement("div"); el.className = "placed lite";
    const im = document.createElement("img"); im.src = p.sticker.dataUrl; im.draggable = false; el.appendChild(im);
    const gl = document.createElement("img"); gl.className = "gloss"; gl.src = p.sticker.dataUrl; el.appendChild(gl);   // same vinyl gloss while it turns

    styleEl(el, p); return el;
  }
  function styleEl(el, p) { Object.assign(el.style, { left: p.x + "px", top: p.y + "px", width: p.w + "px", transform: `rotate(${p.rot}deg)`, zIndex: 55 + p.z }); }
  function makeEl(p, live) {
    const el = document.createElement("div"); el.className = "placed" + (live ? " live" : "") + (live && p.id === selected ? " sel" : "");
    const s = buildStk(p.sticker.dataUrl, p.w, p.w * p.aspect); el.appendChild(s.el); el._stk = s;
    styleEl(el, p);
    if (live) {
      el.dataset.id = p.id;
      el.insertAdjacentHTML("beforeend", `<div class="hd h-rot" title="rotate (shift snaps)"></div><div class="hd h-size" title="resize"></div><div class="hd h-del" title="put back on the sheet">×</div>`);
      el.addEventListener("pointerdown", e => grab(e, p, el));
      if (justPlaced === p.id) { justPlaced = null; requestAnimationFrame(() => press(s)); }
    }
    return el;
  }
  // the top-most placed sticker that actually has sticker (not see-through box) under a screen point
  function solidHit(x, y) {
    for (const el of document.elementsFromPoint(x, y)) {
      if (!el.classList?.contains("placed") || !el.classList.contains("live")) continue;
      const p = byId(el.dataset.id), sheet = el.closest(".sheet"); if (!p || !sheet || !el._stk) continue;
      const r = sheet.getBoundingClientRect(), k = r.width / PW, q = { x: (x - r.left) / k, y: (y - r.top) / k };
      const h = p.w * p.aspect, a = -p.rot * Math.PI / 180, dx = q.x - (p.x + p.w / 2), dy = q.y - (p.y + h / 2);
      const sq = { x: dx * Math.cos(a) - dy * Math.sin(a) + p.w / 2, y: dx * Math.sin(a) + dy * Math.cos(a) + h / 2 };
      if (sq.x < 0 || sq.y < 0 || sq.x > p.w || sq.y > h) continue;
      if (solidAt(el._stk, sq)) return { el, p };
    }
    return null;
  }
  window.FlatlayPlace = { solidHit: (x, y) => !!solidHit(x, y), topZ: () => topZ(), carry: (e, o) => carry(e, o) };
  // keep a sticker's rotated box on its page (the page edge would slice it), and no bigger than the page
  function fitOnPage(p) {
    const a = p.rot * Math.PI / 180, c = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a)), PH = window.notebook.PH;
    const wmax = Math.min((PW - 8) / (c + p.aspect * sn), (PH - 8) / (sn + p.aspect * c));
    if (p.w > wmax) { const cx = p.x + p.w / 2, cy = p.y + p.w * p.aspect / 2; p.w = wmax; p.x = cx - p.w / 2; p.y = cy - p.w * p.aspect / 2; }
    const b = boxOf(p), cx = Math.max(b.hw + 2, Math.min(PW - b.hw - 2, b.cx)), cy = Math.max(b.hh + 2, Math.min(PH - b.hh - 2, b.cy));
    p.x += cx - b.cx; p.y += cy - b.cy;
  }
  function select(id) {
    selected = id;
    document.querySelectorAll(".placed.live").forEach(el => el.classList.toggle("sel", el.dataset.id === id));
  }

  // ---------- grabbing a placed sticker: move / rotate / resize / peel ----------
  function grab(e, p, el) {
    if (!window.notebook.idle() || e.button > 0) return;
    const cl = e.target.classList;
    const role = cl.contains("h-rot") ? "rot" : cl.contains("h-size") ? "size" : cl.contains("h-del") ? "del" : null;
    if (role) { e.stopPropagation(); e.preventDefault(); }
    if (role === "del") return remove(p);
    const r = el.closest(".sheet").getBoundingClientRect(), s = r.width / PW;
    const local = ev => ({ x: (ev.clientX - r.left) / s, y: (ev.clientY - r.top) / s });
    const h = p.w * p.aspect, c = { x: p.x + p.w / 2, y: p.y + h / 2 };
    const toStk = q => { const a = -p.rot * Math.PI / 180, dx = q.x - c.x, dy = q.y - c.y; return { x: dx * Math.cos(a) - dy * Math.sin(a) + p.w / 2, y: dx * Math.sin(a) + dy * Math.cos(a) + h / 2 }; };
    const start = local(e), sq = toStk(start);
    // see-through parts of a cut-out aren't sticker: let the press fall through to the page (unless grabbing a handle)
    if (!role && !solidAt(el._stk, sq)) {
      const hit = solidHit(e.clientX, e.clientY);   // a neighbour's see-through box is on top: the sticker you can see gets the press
      if (hit && hit.el !== el) return grab(e, hit.p, hit.el);
      return;
    }
    e.stopPropagation(); e.preventDefault();
    // near the sticker's outline = peel it; the middle = move it
    const C = exitPoint(p.w, h, sq), depth = edgeDepth(el._stk, C), band = Math.min(26, Math.min(p.w, h) * 0.24);
    if (!role && depth >= 0 && Math.hypot(sq.x - C.x, sq.y - C.y) - depth < band) return peel(e, p, el, { C, toStk, local });
    if (selected !== p.id) { p.z = topZ(); styleEl(el, p); }
    select(p.id);
    const mode = role || "move", o = { x: p.x, y: p.y, w: p.w };
    const d0 = Math.hypot(start.x - c.x, start.y - c.y) || 1;
    try { el.setPointerCapture(e.pointerId); } catch (_) {}
    const move = ev => {
      const q = local(ev);
      if (mode === "move") { p.x = o.x + q.x - start.x; p.y = o.y + q.y - start.y; }
      else if (mode === "rot") { let a = Math.atan2(q.y - c.y, q.x - c.x) * 180 / Math.PI + 90; if (ev.shiftKey) a = Math.round(a / 15) * 15; p.rot = Math.round(((a + 540) % 360 - 180) * 10) / 10; }
      else {
        const a = p.rot * Math.PI / 180, cs = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
        const wmax = Math.min((PW - 8) / (cs + p.aspect * sn), (window.notebook.PH - 8) / (sn + p.aspect * cs));   // never bigger than the page
        const w = Math.max(28, Math.min(wmax, o.w * Math.hypot(q.x - c.x, q.y - c.y) / d0)); p.w = w; p.x = c.x - w / 2; p.y = c.y - w * p.aspect / 2;
      }
      styleEl(el, p);
      if (mode === "size") { el._stk.el.style.width = p.w + "px"; el._stk.el.style.height = p.w * p.aspect + "px"; }
    };
    const up = () => {
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
      const bx = p.x, by = p.y; fitOnPage(p);
      if (mode !== "size" && (bx !== p.x || by !== p.y)) {   // dragged over the edge: it slides back onto the page
        el.animate([{ left: bx + "px", top: by + "px" }, { left: p.x + "px", top: p.y + "px" }], { duration: 200, easing: "cubic-bezier(.2,.8,.2,1)" });
        styleEl(el, p);
      }
      save(p);
      if (mode === "size") { keepSel = p.id; window.notebook.refresh(); select(p.id); }   // rebuild the curl at the new size, still selected
    };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  }
  function peel(e, p, el, k) {
    const s = el._stk, h = p.w * p.aspect, q0 = k.toStk(k.local(e)), lim = Math.min(p.w, h);
    const T0 = foldTarget(s, k.C, 0) || { ...k.C };   // crease right at the outline: nothing folded yet
    let T = { ...T0 }, freed = false;
    select(null); window.FlatlaySound?.peel();
    try { el.setPointerCapture(e.pointerId); } catch (_) {}
    const move = ev => {
      if (freed) return;
      const q = k.toStk(k.local(ev));
      T = { x: T0.x + (q.x - q0.x), y: T0.y + (q.y - q0.y) };
      setCurl(s, k.C, T);
      if (Math.hypot(T.x - T0.x, T.y - T0.y) > lim * 0.8) {   // pulled far enough: it comes free
        freed = true; cleanup(); window.FlatlaySound?.free();
        placed = placed.filter(q2 => q2.id !== p.id);
        const r = el.getBoundingClientRect();
        el.remove();
        carry(ev, { sticker: p.sticker, w: p.w, aspect: p.aspect, rot: p.rot, edge: { x: k.C.x / p.w, y: k.C.y / h }, fromRect: r, from: p });
      }
    };
    const up = () => {
      cleanup();
      if (freed) return;
      // let go early: it settles back down
      const T1 = { ...T }, t0 = performance.now();
      const step = () => {
        const t = Math.min(1, (performance.now() - t0) / 220), e2 = 1 - Math.pow(1 - t, 3);
        setCurl(s, k.C, { x: T1.x + (T0.x - T1.x) * e2, y: T1.y + (T0.y - T1.y) * e2 });
        if (t < 1) requestAnimationFrame(step); else { setCurl(s, null, null); press(s); }
      };
      requestAnimationFrame(step);
    };
    const cleanup = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  }
  async function remove(p) {   // peel it off the page and put it back on the open sheet
    window.FlatlaySound?.free();
    placed = placed.filter(q => q.id !== p.id); selected = null;
    await FlatlayDB.removePlaced(p.id);
    await putBackFor(p.sticker);
    window.notebook.refresh();
  }

  // clicking empty paper only deselects (it doesn't also turn the page)
  addEventListener("pointerdown", e => {
    if (!selected || e.target.closest?.(".placed.sel")) return;
    if (window.FlatlayDesk?.tool || e.target.closest?.(".tbox, .tb-bar") || window.FlatlayProps?.hit(e.clientX, e.clientY)) { select(null); return; }   // the pen / a text box takes this press
    if (solidHit(e.clientX, e.clientY)) return;   // pressing another sticker grabs it (grab handles the selection)
    const onPage = e.target.closest?.("#book");
    select(null);
    if (onPage) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
  addEventListener("keydown", e => {
    if (!selected || document.activeElement?.isContentEditable) return;
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); e.stopImmediatePropagation(); const p = byId(selected); if (p) remove(p); }
    if (e.key === "Escape") select(null);
  }, true);

  // ---------- carrying a freed sticker: drop on a page to stick it, on the sheet to put it back ----------
  const pageScale = () => { const pg = document.querySelector("#blockR:not(.hidden) .page, #blockL:not(.hidden) .page"); return pg ? pg.getBoundingClientRect().width / PW : 1; };
  function carry(e, o) {
    const sc = pageScale(), gw = o.w * sc, gh = gw * o.aspect;
    const ghost = document.createElement("div"); ghost.className = "sticker-ghost";
    const s = buildStk(o.sticker.dataUrl, gw, gh); ghost.appendChild(s.el); document.body.appendChild(ghost);
    curlAt(s, { x: o.edge.x * gw, y: o.edge.y * gh }, Math.min(gw, gh) * 0.14);   // you're holding it by an edge, so that edge stays curled
    let tilt = o.rot ?? (Math.random() * 10 - 5);
    const place = (x, y) => Object.assign(ghost.style, { left: x - gw / 2 + "px", top: y - gh / 2 + "px", width: gw + "px", transform: `rotate(${tilt}deg) scale(1.05)` });
    if (o.fromRect) {   // grow from where it was to its carried size, rising off the paper
      const fr = o.fromRect, fx = fr.left + fr.width / 2 - gw / 2, fy = fr.top + fr.height / 2 - gh / 2;   // grows from the same centre
      ghost.animate([{ left: fx + "px", top: fy + "px", transform: `rotate(${o.backRot ?? tilt}deg) scale(${fr.width / gw})` },
        { left: e.clientX - gw / 2 + "px", top: e.clientY - gh / 2 + "px", transform: `rotate(${tilt}deg) scale(1.05)` }], { duration: 160, easing: "ease-out" });
    }
    place(e.clientX, e.clientY);
    requestAnimationFrame(() => ghost.classList.add("lifted"));
    const move = ev => place(ev.clientX, ev.clientY);
    const up = async ev => {
      removeEventListener("pointermove", move, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true);
      ghost.style.visibility = "hidden";
      const overSheet = !!document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.("#sheet, #photos");
      const target = overSheet ? null : dropTarget(ev.clientX, ev.clientY);
      ghost.style.visibility = "";
      if (!target && !overSheet && o.fromRect) {   // dropped on nothing: it glides back to where it came from
        const fr = o.fromRect, sc0 = fr.width / gw;
        const fx = fr.left + fr.width / 2 - gw / 2, fy = fr.top + fr.height / 2 - gh / 2;
        await ghost.animate([{ left: ghost.style.left, top: ghost.style.top, transform: ghost.style.transform },
          { left: fx + "px", top: fy + "px", transform: `rotate(${o.backRot ?? tilt}deg) scale(${sc0})` }], { duration: 240, easing: "cubic-bezier(.3,.7,.2,1)" }).finished.catch(() => {});
        window.FlatlaySound?.tap();
      }
      ghost.remove();
      if (target) {
        const { face, r, s: k } = target;
        const p = o.from || { id: crypto.randomUUID(), sticker: { ...o.sticker }, aspect: o.aspect, w: o.w, placedAt: Date.now() };
        Object.assign(p, { face, rot: Math.round(tilt * 10) / 10, x: (ev.clientX - r.left) / k - p.w / 2, y: (ev.clientY - r.top) / k - p.w * p.aspect / 2, z: topZ() });
        fitOnPage(p);   // dropped over the gutter or an edge: it lands fully on the page
        if (!placed.includes(p)) placed.push(p);
        await save(p);
        if (!o.from) await (o.onPlaced ? o.onPlaced() : window.FlatlaySheets.peel(o.sticker.id));
        justPlaced = p.id; window.notebook.refresh(); select(p.id);
      } else if (overSheet && o.from) {             // dropped on the sheet: back where it came from
        await FlatlayDB.removePlaced(o.from.id); await putBackFor(o.from.sticker); window.notebook.refresh();
      } else if (o.from) {                          // dropped on nothing: it returns to its spot
        placed.push(o.from); window.notebook.refresh();
      } else { o.onCancel?.(); }
    };
    addEventListener("pointermove", move, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
  }
  function dropTarget(x, y) {
    if (!window.notebook.idle() || window.notebook.closed()) return null;   // closed book: nothing to stick to
    for (const id of ["pl", "pr"]) {
      const c = document.getElementById(id), sh = c.querySelector(".sheet");
      if (!sh || c.closest(".block").classList.contains("hidden")) continue;
      const r = sh.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return { face: +c.dataset.face, r, s: r.width / PW };
    }
    return null;
  }

  // ---------- peeling a sticker off the sheet ----------
  const sheetEl = document.getElementById("sheet");
  sheetEl?.addEventListener("pointerover", e => { const im = e.target.closest?.(".st img"); if (im) getMask(im.src); });   // warm the hit mask
  sheetEl?.addEventListener("pointerdown", e => {
    const img = e.target.closest?.(".st img"); if (!img || e.button > 0) return;
    const sticker = window.FlatlaySheets?.sticker(img.dataset.id); if (!sticker || sticker.ghost) return;
    // the overlay copy must sit exactly on the sheet sticker: its own (unrotated) size, centred, at its tilt plus the sheet's
    const bb = img.getBoundingClientRect(), ow = img.offsetWidth, oh = img.offsetHeight, cx = bb.left + bb.width / 2, cy = bb.top + bb.height / 2;
    const sheetRot = (() => { const m = getComputedStyle(sheetEl).transform; if (!m || m === "none") return 0; const v = m.match(/-?[\d.e-]+/g).map(Number); return Math.atan2(v[1], v[0]) * 180 / Math.PI; })();
    const rot = (parseFloat((img.style.transform.match(/rotate\((-?[\d.]+)deg/) || [])[1]) || 0) + sheetRot;
    const sx = e.clientX, sy = e.clientY, a = -rot * Math.PI / 180, ddx = sx - cx, ddy = sy - cy;
    const lp = { x: ddx * Math.cos(a) - ddy * Math.sin(a) + ow / 2, y: ddx * Math.sin(a) + ddy * Math.cos(a) + oh / 2 };
    const m0 = maskNow.get(sticker.dataUrl);
    if (m0 && !solidAt({ mask: m0, w: ow, h: oh }, lp)) return;   // the hole in a ring isn't sticker
    e.preventDefault();
    const from = { left: cx - ow / 2, top: cy - oh / 2, width: ow, height: oh };
    const ov = document.createElement("div"); ov.className = "sticker-ghost";
    Object.assign(ov.style, { left: from.left + "px", top: from.top + "px", width: ow + "px", transform: `rotate(${rot}deg)` });
    const s = buildStk(sticker.dataUrl, ow, oh); ov.appendChild(s.el); document.body.appendChild(ov);
    const C = exitPoint(ow, oh, lp), lim = Math.min(ow, oh);
    img.style.opacity = .18;   // the backing shows where it was
    window.FlatlaySound?.peel();
    let amt = 0, t0 = performance.now(), held = true;
    const tick = () => { if (!held) return; const a = Math.min(lim * .14, (performance.now() - t0) / 12); if (a > amt) { amt = a; curlAt(s, C, amt); } requestAnimationFrame(tick); };
    requestAnimationFrame(tick);   // just pressing starts lifting the corner
    const W = Math.min(170, Math.max(70, (sticker.w || 300) / 2.2)), aspect = (sticker.h || 1) / (sticker.w || 1);
    const move = ev => {
      const d = Math.hypot(ev.clientX - sx, ev.clientY - sy);
      amt = Math.max(amt, Math.min(lim * .4, lim * .14 + d * .5)); curlAt(s, C, amt);
      if (d > 34) {   // it comes free
        held = false; cleanup(); ov.remove(); window.FlatlaySound?.free();
        carry(ev, { sticker, w: W, aspect, rot: null, backRot: rot, edge: { x: C.x / ow, y: C.y / oh }, fromRect: from,
          onCancel: () => { img.style.opacity = ""; } });
      }
    };
    const up = () => {   // let go before it came free: the corner settles back
      held = false; cleanup();
      const a0 = amt, t1 = performance.now();
      const step = () => { const t = Math.min(1, (performance.now() - t1) / 200); curlAt(s, C, a0 * (1 - t)); if (t < 1) requestAnimationFrame(step); else { ov.remove(); img.style.opacity = ""; } };
      requestAnimationFrame(step);
    };
    const cleanup = () => { removeEventListener("pointermove", move, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true); };
    addEventListener("pointermove", move, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
  }, true);

  FlatlayDB.allPlaced().then(list => { placed = list; window.notebook.refresh(); })
    .catch(err => console.warn("[flatlay] couldn't load placed stickers", err));
})();
