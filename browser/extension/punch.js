// Punch tool (content script). Draw a loop around anything on the page; it becomes a
// die-cut sticker on the notebook's sticker sheet. Capture logic ported from Hole Punch v1.
(() => {
  if (window.__flatlayPunch) return;            // injected once per page; later clicks just toggle
  const P = (window.__flatlayPunch = {});
  const ID = s => "__flatlay_" + s;
  let active = false, drawing = false, points = [];

  // ---------- overlay ----------
  function styles() {
    if (document.getElementById(ID("style"))) return;
    const st = document.createElement("style"); st.id = ID("style");
    st.textContent = `
      #${ID("overlay")} { position: fixed; inset: 0; background: rgba(20,18,30,.18); z-index: 2147483640; cursor: crosshair; }
      #${ID("svg")} { position: fixed; inset: 0; width: 100vw; height: 100vh; z-index: 2147483641; pointer-events: none; overflow: visible; }
      #${ID("svg")} path { fill: none; stroke: #3a2c1e; stroke-width: 2.2; stroke-linejoin: round; stroke-linecap: round; stroke-dasharray: 7 5; }
      #${ID("svg")} path.closed { fill: rgba(255,252,243,.18); stroke-dasharray: none; }
      #${ID("hint")}, #${ID("toast")} { position: fixed; left: 50%; transform: translateX(-50%); z-index: 2147483642; background: #fffcf3; color: #3a2c1e;
        font: 600 19px/1 Caveat, "Comic Sans MS", cursive; padding: 10px 18px; border-radius: 3px; box-shadow: 0 2px 6px rgba(40,25,10,.25); }
      #${ID("hint")} { top: 20px; pointer-events: none; }
      #${ID("toast")} { bottom: 26px; display: flex; gap: 14px; align-items: center; }
      #${ID("toast")} button { font: inherit; color: #2e6ad1; background: none; border: 0; cursor: pointer; text-decoration: underline; padding: 0; }
      #${ID("toast")}.bad { color: #db3a26; }
      .${ID("fly")} { position: fixed; z-index: 2147483643; pointer-events: none; filter: drop-shadow(0 4px 6px rgba(0,0,0,.3)); }`;
    document.head.appendChild(st);
  }
  function overlayOn() {
    styles();
    const ov = document.createElement("div"); ov.id = ID("overlay"); document.documentElement.appendChild(ov);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.id = ID("svg");
    svg.innerHTML = `<path id="${ID("live")}"></path><path id="${ID("closed")}" class="closed" style="display:none"></path>`;
    document.documentElement.appendChild(svg);
    const hint = document.createElement("div"); hint.id = ID("hint"); hint.textContent = "draw a loop around anything · esc to stop";
    document.documentElement.appendChild(hint);
  }
  function overlayOff() { for (const k of ["overlay", "svg", "hint", "style"]) document.getElementById(ID(k))?.remove(); }   // leave the page as it was
  function setVis(v) { for (const k of ["overlay", "svg", "hint"]) { const el = document.getElementById(ID(k)); if (el) el.style.visibility = v; } }
  const d = (pts, close) => pts.length ? "M " + pts.map(p => p.x + " " + p.y).join(" L ") + (close ? " Z" : "") : "";

  function toast(text, ok) {
    document.getElementById(ID("toast"))?.remove();
    const t = document.createElement("div"); t.id = ID("toast"); if (!ok) t.className = "bad";
    t.innerHTML = `<span></span>${ok ? "<button>open notebook</button>" : ""}`; t.firstChild.textContent = text;
    t.querySelector("button")?.addEventListener("click", () => chrome.runtime.sendMessage({ kind: "open-notebook" }));
    document.documentElement.appendChild(t);
    setTimeout(() => t.remove(), ok ? 3200 : 6000);
  }
  function fly(dataUrl, b) {   // the sticker peels up and flies off toward the toolbar
    const im = new Image(); im.src = dataUrl; im.className = ID("fly");
    Object.assign(im.style, { left: b.x + "px", top: b.y + "px", width: b.w + "px", height: b.h + "px" });
    document.documentElement.appendChild(im);
    const dx = innerWidth - 60 - (b.x + b.w / 2), dy = 20 - (b.y + b.h / 2);
    im.animate([
      { transform: "translate(0,0) scale(1) rotate(0)", opacity: 1 },
      { transform: "translate(0,-14px) scale(1.06) rotate(-4deg)", opacity: 1, offset: .25 },
      { transform: `translate(${dx}px,${dy}px) scale(.18) rotate(12deg)`, opacity: .2 },
    ], { duration: 900, easing: "cubic-bezier(.5,0,.3,1)" }).onfinish = () => im.remove();
  }

  // ---------- pointer ----------
  function down(e) {
    if (!active || e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    drawing = true; points = [{ x: e.clientX, y: e.clientY }];
    document.getElementById(ID("live"))?.setAttribute("d", d(points));
  }
  function move(e) {
    if (!active || !drawing) return;
    const l = points[points.length - 1], dx = e.clientX - l.x, dy = e.clientY - l.y;
    if (dx * dx + dy * dy < 4) return;
    points.push({ x: e.clientX, y: e.clientY });
    document.getElementById(ID("live"))?.setAttribute("d", d(points));
  }
  async function up(e) {
    if (!active || !drawing) return;
    drawing = false; e.preventDefault(); e.stopPropagation();
    const pts = points; points = [];
    document.getElementById(ID("live"))?.setAttribute("d", "");
    if (pts.length < 4) return;
    if (!chrome.runtime?.id) {   // the extension was reloaded under this page: this overlay is orphaned
      off(); toast("flatlay was updated. press control+s again to cut", false); return;
    }
    const [bx0, by0, bx1, by1] = bbox(pts);
    if (bx1 - bx0 < 16 || by1 - by0 < 16) { toast("that loop's too small. draw around the whole thing", false); return; }
    // keep the closed loop on screen while it cuts (it's hidden only for the instant of the screenshot)
    const closed = document.getElementById(ID("closed"));
    closed?.setAttribute("d", d(smooth(pts), true)); if (closed) closed.style.display = "";
    const hintEl = document.getElementById(ID("hint")); if (hintEl) hintEl.textContent = "cutting…";
    let result = null;
    const snap = findLassoedImage(pts);
    if (snap) { try { result = await captureImage(snap, pts); } catch { result = null; } }
    // a photo from another site can't be read directly: take the screenshot inside the loop as is (no background keying)
    if (!result) { try { result = await captureLasso(pts, { raw: !!snap }); } catch (err) { console.warn("[flatlay] capture failed", err); } }
    if (closed) closed.style.display = "none";
    if (hintEl) hintEl.textContent = "draw a loop around anything · esc to stop";
    if (!result) { toast("couldn't cut that out. try a tighter loop", false); return; }
    const cut = await dieCut(result.dataUrl);
    fly(cut.dataUrl, result.bounds);
    const sticker = {
      id: crypto.randomUUID(), dataUrl: cut.dataUrl, w: cut.w, h: cut.h,
      sourceUrl: location.href, sourceTitle: document.title, sourceImage: snap ? (snap.currentSrc || snap.src) : null,
      createdAt: Date.now(),
    };
    let res = null;
    try { res = await chrome.runtime.sendMessage({ kind: "sticker", sticker }); } catch (err) { res = { ok: false, error: String(err) }; }
    if (res?.ok) toast("on your \u201c" + (res.sheet || "sticker") + "\u201d sheet", true);
    else toast("didn't save: " + (res?.error || "the extension didn't answer"), false);
  }
  function key(e) { if (e.key === "Escape" && active) off(); }

  function on() {
    if (active) return; active = true; overlayOn();
    document.addEventListener("pointerdown", down, true); document.addEventListener("pointermove", move, true);
    document.addEventListener("pointerup", up, true); document.addEventListener("keydown", key, true);
  }
  function off() {
    if (!active) return; active = false; drawing = false; points = []; overlayOff();
    document.removeEventListener("pointerdown", down, true); document.removeEventListener("pointermove", move, true);
    document.removeEventListener("pointerup", up, true); document.removeEventListener("keydown", key, true);
  }
  chrome.runtime.onMessage.addListener(msg => { if (msg.kind === "toggle-punch") active ? off() : on(); });

  // ---------- die-cut: a cream sticker rim around whatever was cut out ----------
  async function dieCut(src) {
    let img = await load(src), w = img.naturalWidth, h = img.naturalHeight;
    if (Math.max(w, h) < 200) {   // tiny captures: upscale smoothly first so the rim isn't stair-stepped
      const k = Math.min(3, Math.ceil(200 / Math.max(w, h))), u = document.createElement("canvas"); u.width = w * k; u.height = h * k;
      const ug = u.getContext("2d"); ug.imageSmoothingQuality = "high"; ug.drawImage(img, 0, 0, u.width, u.height);
      img = u; w = u.width; h = u.height;
    }
    const R = Math.max(4, Math.round(Math.min(w, h) * 0.035)), pad = R + 2;
    const c = document.createElement("canvas"); c.width = w + pad * 2; c.height = h + pad * 2;
    const g = c.getContext("2d");
    for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2; g.drawImage(img, pad + Math.cos(a) * R, pad + Math.sin(a) * R); }
    g.drawImage(img, pad, pad);
    g.globalCompositeOperation = "source-in"; g.fillStyle = "#fffcf3"; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = "source-over"; g.drawImage(img, pad, pad);
    return { dataUrl: c.toDataURL("image/png"), w: c.width, h: c.height };
  }

  // ---------- capture (from Hole Punch v1) ----------
  const frames = n => new Promise(r => { const f = k => k ? requestAnimationFrame(() => f(k - 1)) : r(); f(n); });
  const load = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  function bbox(pts) { let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity; for (const p of pts) { a = Math.min(a, p.x); b = Math.min(b, p.y); c = Math.max(c, p.x); e = Math.max(e, p.y); } return [a, b, c, e]; }
  function smooth(pts, win = 3) {
    const n = pts.length, half = Math.max(1, Math.floor(win / 2)), out = [];
    for (let i = 0; i < n; i++) { let sx = 0, sy = 0, k = 0; for (let j = -half; j <= half; j++) { const p = pts[(i + j + n) % n]; sx += p.x; sy += p.y; k++; } out.push({ x: sx / k, y: sy / k }); }
    return out;
  }
  async function captureLasso(points, opt = {}) {
    if (points.length < 3) return null;
    points = smooth(points);
    let [minX, minY, maxX, maxY] = bbox(points);
    setVis("hidden");
    const hidden = hideOverlays(minX, minY, maxX, maxY, points);
    await frames(2);
    let resp;
    try { resp = await chrome.runtime.sendMessage({ kind: "capture-viewport" }); }
    finally {
      for (const { el, attr } of hidden) attr === null ? el.removeAttribute("style") : el.setAttribute("style", attr);   // restore byte-for-byte
      setVis("");
    }
    if (!resp?.ok) return null;
    const shot = await load(resp.dataUrl), dpr = shot.naturalWidth / innerWidth, pad = 2;
    minX = Math.max(0, Math.floor(minX - pad)); minY = Math.max(0, Math.floor(minY - pad));
    maxX = Math.min(innerWidth, Math.ceil(maxX + pad)); maxY = Math.min(innerHeight, Math.ceil(maxY + pad));
    const cssW = maxX - minX, cssH = maxY - minY; if (cssW <= 0 || cssH <= 0) return null;
    const W = Math.round(cssW * dpr), H = Math.round(cssH * dpr);
    const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    const path = new Path2D(); path.moveTo((points[0].x - minX) * dpr, (points[0].y - minY) * dpr);
    for (const p of points.slice(1)) path.lineTo((p.x - minX) * dpr, (p.y - minY) * dpr); path.closePath();
    g.save(); g.clip(path); g.drawImage(shot, -minX * dpr, -minY * dpr); g.restore();
    if (!opt.raw) { removeBackground(g, W, H); keepLargest(g, W, H); }
    if (opaqueCount(g, W, H) < 60 * dpr * dpr) return null;   // nothing left worth a sticker: say so instead of saving a blank
    const cr = cropToOpaque(g, W, H);
    return { dataUrl: (cr?.canvas ?? c).toDataURL("image/png"),
      bounds: { x: minX + (cr ? cr.x / dpr : 0), y: minY + (cr ? cr.y / dpr : 0), w: cr ? cr.w / dpr : cssW, h: cr ? cr.h / dpr : cssH } };
  }
  function opaqueCount(g, w, h) { const a = g.getImageData(0, 0, w, h).data; let n = 0; for (let i = 3; i < a.length; i += 4) if (a[i] > 40) n++; return n; }
  function cropToOpaque(g, w, h) {
    const a = g.getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[(y * w + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
    if (x1 < 0) return null; const cw = x1 - x0 + 1, ch = y1 - y0 + 1; if (cw === w && ch === h) return null;
    const o = document.createElement("canvas"); o.width = cw; o.height = ch; o.getContext("2d").drawImage(g.canvas, -x0, -y0);
    return { canvas: o, x: x0, y: y0, w: cw, h: ch };
  }
  // flood-fill the background away from the lasso's inner edge (multi-colour aware), then soften (not erode) 1px of fringe,
  // so thin strokes (text, line art) survive
  function removeBackground(g, w, h) {
    const img = g.getImageData(0, 0, w, h), a = img.data, n = w * h, seeds = [], samples = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x, i = p * 4; if (a[i + 3] < 200) continue;
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1 || a[(p - 1) * 4 + 3] < 50 || a[(p + 1) * 4 + 3] < 50 || a[(p - w) * 4 + 3] < 50 || a[(p + w) * 4 + 3] < 50;
      if (edge) { seeds.push(p); samples.push([a[i], a[i + 1], a[i + 2]]); }
    }
    if (samples.length < 8) return;
    const buckets = new Map();
    for (const [r, gg, b] of samples) { const k = (r >> 4) * 4096 + (gg >> 4) * 16 + (b >> 4); const c = buckets.get(k); if (c) { c.r += r; c.g += gg; c.b += b; c.n++; } else buckets.set(k, { r, g: gg, b, n: 1 }); }
    const bg = []; let cov = 0;
    for (const b of [...buckets.values()].sort((x, y) => y.n - x.n)) { if (b.n < samples.length * .08) break; bg.push([b.r / b.n, b.g / b.n, b.b / b.n]); cov += b.n; if (bg.length >= 3 || cov >= samples.length * .6) break; }
    if (!bg.length) return;
    const near = (r, gg, b) => bg.some(([R, G, B]) => (r - R) ** 2 + (gg - G) ** 2 + (b - B) ** 2 <= 1024);
    const seen = new Uint8Array(n), q = [];
    for (const s of seeds) { const i = s * 4; if (!seen[s] && near(a[i], a[i + 1], a[i + 2])) { seen[s] = 1; q.push(s); } }
    for (let h0 = 0; h0 < q.length; h0++) {
      const p = q[h0]; a[p * 4 + 3] = 0; const x = p % w, y = (p - x) / w;
      for (const np of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
        if (np < 0 || seen[np]) continue; const ni = np * 4;
        if (a[ni + 3] === 0 || near(a[ni], a[ni + 1], a[ni + 2])) { seen[np] = 1; if (a[ni + 3] !== 0) q.push(np); }
      }
    }
    const er = new Uint8Array(n);
    for (let p = 0; p < n; p++) { if (!a[p * 4 + 3]) continue; const x = p % w, y = (p - x) / w;
      if ((x > 0 && !a[(p - 1) * 4 + 3]) || (x < w - 1 && !a[(p + 1) * 4 + 3]) || (y > 0 && !a[(p - w) * 4 + 3]) || (y < h - 1 && !a[(p + w) * 4 + 3])) er[p] = 1; }
    for (let p = 0; p < n; p++) if (er[p]) a[p * 4 + 3] = a[p * 4 + 3] >> 1;
    g.putImageData(img, 0, 0);
  }
  // drop keying specks, but keep everything that belongs together: the letters of a word, a pair of icons.
  // Big pieces always stay; small ones stay if they sit close to what's kept (grown as a cluster); stray far-off specks go.
  function keepLargest(g, w, h) {
    const img = g.getImageData(0, 0, w, h), a = img.data, n = w * h, lab = new Int32Array(n), q = new Int32Array(n), pieces = [null]; let L = 1;
    for (let p = 0; p < n; p++) {
      if (lab[p] || !a[p * 4 + 3]) continue; const l = L++; let hd = 0, tl = 0, sz = 0, x0 = w, y0 = h, x1 = 0, y1 = 0; q[tl++] = p; lab[p] = l;
      while (hd < tl) { const c = q[hd++]; sz++; const x = c % w, y = (c - x) / w;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (const np of [x > 0 ? c - 1 : -1, x < w - 1 ? c + 1 : -1, y > 0 ? c - w : -1, y < h - 1 ? c + w : -1]) if (np >= 0 && !lab[np] && a[np * 4 + 3]) { lab[np] = l; q[tl++] = np; } }
      pieces.push({ sz, x0, y0, x1, y1, keep: false });
    }
    if (pieces.length <= 2) return;
    const big = Math.max(...pieces.slice(1).map(p => p.sz)), minSz = Math.max(4, big * .004), gap = Math.max(6, Math.hypot(w, h) * .06);
    let K = null;
    for (const p of pieces.slice(1)) if (p.sz >= big * .1) { p.keep = true; K = K ? { x0: Math.min(K.x0, p.x0), y0: Math.min(K.y0, p.y0), x1: Math.max(K.x1, p.x1), y1: Math.max(K.y1, p.y1) } : { ...p }; }
    for (let grew = true; grew;) {
      grew = false;
      for (const p of pieces.slice(1)) {
        if (p.keep || p.sz < minSz) continue;
        const dx = Math.max(0, K.x0 - p.x1, p.x0 - K.x1), dy = Math.max(0, K.y0 - p.y1, p.y0 - K.y1);
        if (Math.hypot(dx, dy) <= gap) { p.keep = true; grew = true; K = { x0: Math.min(K.x0, p.x0), y0: Math.min(K.y0, p.y0), x1: Math.max(K.x1, p.x1), y1: Math.max(K.y1, p.y1) }; }
      }
    }
    let ch = false;
    for (let p = 0; p < n; p++) if (lab[p] && !pieces[lab[p]].keep) { a[p * 4 + 3] = 0; ch = true; }
    if (ch) g.putImageData(img, 0, 0);
  }
  // if one <img> sits under most of the loop, take its own pixels (no overlays, full resolution)
  function findLassoedImage(pts) {
    const [x0, y0, x1, y1] = bbox(pts), W = x1 - x0, H = y1 - y0; if (W * H < 400) return null;
    const counts = new Map();
    setVis("hidden");   // look through our own overlay
    for (let iy = 1; iy <= 3; iy++) for (let ix = 1; ix <= 3; ix++) {
      const el = document.elementFromPoint(x0 + W * ix / 4, y0 + H * iy / 4); const im = el instanceof HTMLImageElement ? el : el?.closest?.("img");
      if (im) counts.set(im, (counts.get(im) || 0) + 1);
    }
    setVis("");
    let best = null, bc = 0; for (const [im, c] of counts) if (c > bc) { best = im; bc = c; }
    if (!best || bc < 2) return null;
    const r = best.getBoundingClientRect(); if (r.width * r.height < 400) return null;
    const ov = Math.max(0, Math.min(x1, r.right) - Math.max(x0, r.left)) * Math.max(0, Math.min(y1, r.bottom) - Math.max(y0, r.top));
    return ov / (W * H) < .35 ? null : best;
  }
  async function captureImage(img, pts) {
    const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height; if (!nw || !nh) return null;
    const r = img.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) return null;
    const c = document.createElement("canvas"); c.width = nw; c.height = nh; const g = c.getContext("2d");
    try {
      const sx = nw / r.width, sy = nh / r.height, sm = smooth(pts), path = new Path2D();
      path.moveTo((sm[0].x - r.left) * sx, (sm[0].y - r.top) * sy); for (const p of sm.slice(1)) path.lineTo((p.x - r.left) * sx, (p.y - r.top) * sy); path.closePath();
      g.save(); g.clip(path); g.drawImage(img, 0, 0, nw, nh); g.restore();
      if (opaqueCount(g, nw, nh) < 60) return null;
      const cr = cropToOpaque(g, nw, nh), dataUrl = (cr?.canvas ?? c).toDataURL("image/png");   // throws if the image is cross-origin
      const k = r.width / nw;
      return { dataUrl, bounds: { x: r.left + (cr ? cr.x * k : 0), y: r.top + (cr ? cr.y * k : 0), w: cr ? cr.w * k : r.width, h: cr ? cr.h * k : r.height } };
    } catch { return null; }
  }
  // hide small positioned page chrome (save chips, price tags, play buttons) sitting over the loop before the screenshot,
  // but never the thing you looped: anything holding a good share of what's under the loop stays.
  // Only elements actually under the loop are checked (sampled on a grid), not the whole page.
  function hideOverlays(l, t, rr, b, pts) {
    const out = [], W = rr - l, H = b - t, hits = [], cand = new Set();
    for (let iy = 0; iy <= 5; iy++) for (let ix = 0; ix <= 5; ix++) {
      const x = l + W * (.08 + .84 * ix / 5), y = t + H * (.08 + .84 * iy / 5);
      if (!inside(pts, x, y)) continue;
      const stack = document.elementsFromPoint(x, y).filter(el => !el.id?.startsWith("__flatlay_"));
      if (stack[0]) hits.push(stack[0]);
      for (const el of stack) for (let e = el; e && e !== document.body && e !== document.documentElement; e = e.parentElement) cand.add(e);
    }
    const share = el => hits.filter(h => el.contains(h)).length / Math.max(1, hits.length);
    for (const el of cand) {
      if (/^(IMG|PICTURE|VIDEO|svg)$/i.test(el.tagName)) continue;
      const cs = getComputedStyle(el);
      if (!/^(fixed|absolute|sticky)$/.test(cs.position) || cs.visibility === "hidden" || cs.display === "none" || +cs.opacity <= .01) continue;
      const r = el.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) continue;
      if (share(el) >= .2) continue;                                   // it's (part of) what you looped
      if (r.width * r.height > W * H * .6) continue;                   // a big layer, not a chip
      const inner = el.querySelector("img"); if (inner) { const ir = inner.getBoundingClientRect(); if (ir.width * ir.height / (r.width * r.height) > .5) continue; }
      if ([...cand].some(o => o !== el && o.contains(el) && out.some(h => h.el === o))) continue;
      out.push({ el, attr: el.getAttribute("style") }); el.style.visibility = "hidden";
    }
    return out;
  }
  function inside(pts, x, y) {   // point in the drawn loop (even-odd)
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], p = pts[j];
      if ((a.y > y) !== (p.y > y) && x < (p.x - a.x) * (y - a.y) / (p.y - a.y) + a.x) c = !c;
    }
    return c;
  }
})();
