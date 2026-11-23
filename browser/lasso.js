// Lasso: cut stickers out of a photo by drawing a loop around them, the same as the Chrome punch tool.
// The photo lies over the desk; draw with the Pencil, a finger or the mouse. The loop's shape is the sticker's shape,
// it gets the cream die-cut rim, and it flies onto the open sticker sheet. Keep looping until "done".
(() => {
  const css = document.createElement("style");
  css.textContent = `
    #lasso { position: fixed; inset: 0; z-index: 40; touch-action: none; cursor: crosshair; }
    #lasso .dim { position: absolute; inset: 0; background: rgba(20,18,30,.42); opacity: 0; transition: opacity .3s; }
    #lasso.on .dim { opacity: 1; }
    #lasso .photo { position: absolute; display: block; pointer-events: none; -webkit-user-drag: none; user-select: none;
      box-shadow: 0 1px 2px rgba(20,12,4,.3), 0 14px 34px rgba(20,12,4,.35); opacity: 0; transform: translateY(14px) scale(.98);
      transition: opacity .35s, transform .45s cubic-bezier(.3,.7,.2,1); }
    #lasso.on .photo { opacity: 1; transform: none; }
    #lasso svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
    #lasso path { fill: none; stroke: #3a2c1e; stroke-width: 2.2; stroke-linejoin: round; stroke-linecap: round; stroke-dasharray: 7 5; }
    #lasso path.live { filter: drop-shadow(0 0 1.5px rgba(255,252,243,.9)); }
    #lasso path.closed { fill: rgba(255,252,243,.18); stroke-dasharray: none; }
    #lasso .hint, #lasso .bar { position: absolute; left: 50%; transform: translateX(-50%); background: #fffcf3; color: #3a2c1e; white-space: nowrap;
      font: 600 19px/1 Caveat, "Comic Sans MS", cursive; padding: 10px 18px; border-radius: 3px; box-shadow: 0 2px 6px rgba(40,25,10,.25); }
    #lasso .hint { top: 16px; pointer-events: none; }
    #lasso .hint.bad { color: #db3a26; }
    #lasso .bar { bottom: 18px; display: flex; gap: 18px; align-items: center; cursor: default; }
    #lasso .bar button { font: inherit; color: #2e6ad1; background: none; border: 0; cursor: pointer; text-decoration: underline; padding: 6px 2px; }
    #lasso .bar b { font-weight: 600; color: rgba(58,44,30,.55); }
    .lasso-fly { position: fixed; z-index: 41; pointer-events: none; filter: drop-shadow(0 4px 6px rgba(0,0,0,.3)); }`;
  document.head.appendChild(css);

  let S = null;   // the open lasso: { root, photo, live, closed, hint, count, pick, done, pid, type, pts, busy }
  const HINT = "draw a loop around anything";
  const d = (pts, close) => pts.length ? "M " + pts.map(p => p.x.toFixed(1) + " " + p.y.toFixed(1)).join(" L ") + (close ? " Z" : "") : "";
  function bbox(pts) { let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity; for (const p of pts) { a = Math.min(a, p.x); b = Math.min(b, p.y); c = Math.max(c, p.x); e = Math.max(e, p.y); } return [a, b, c, e]; }
  function smooth(pts, win = 3) {
    const n = pts.length, half = Math.max(1, Math.floor(win / 2)), out = [];
    for (let i = 0; i < n; i++) { let sx = 0, sy = 0, k = 0; for (let j = -half; j <= half; j++) { const p = pts[(i + j + n) % n]; sx += p.x; sy += p.y; k++; } out.push({ x: sx / k, y: sy / k }); }
    return out;
  }
  function opaqueCount(g, w, h) { const a = g.getImageData(0, 0, w, h).data; let n = 0; for (let i = 3; i < a.length; i += 4) if (a[i] > 40) n++; return n; }
  function cropToOpaque(g, w, h) {
    const a = g.getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[(y * w + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
    if (x1 < 0) return null; const cw = x1 - x0 + 1, ch = y1 - y0 + 1; if (cw === w && ch === h) return null;
    const o = document.createElement("canvas"); o.width = cw; o.height = ch; o.getContext("2d").drawImage(g.canvas, -x0, -y0);
    return { canvas: o, x: x0, y: y0, w: cw, h: ch };
  }

  // lay the photo on the desk, as large as fits with room for the hint and the buttons
  function place() {
    const im = S.photo, nw = im.naturalWidth, nh = im.naturalHeight;
    const k = Math.min((innerWidth - 64) / nw, (innerHeight - 150) / nh, 2);
    const w = Math.round(nw * k), h = Math.round(nh * k);
    Object.assign(im.style, { width: w + "px", height: h + "px", left: Math.round((innerWidth - w) / 2) + "px", top: Math.round(64 + (innerHeight - 150 - h) / 2) + "px" });
  }
  function say(text, bad) {
    S.hint.textContent = text; S.hint.classList.toggle("bad", !!bad);
    clearTimeout(S.hintT); if (bad) S.hintT = setTimeout(() => { if (S) { S.hint.textContent = HINT; S.hint.classList.remove("bad"); } }, 2600);
  }

  /** Open the lasso over a photo (a data URL or any same-origin image URL). `pick` swaps in another photo.
   *  Resolves with how many stickers were cut once you press done. */
  async function start(src, { pick } = {}) {
    if (S) close();
    const photo = new Image(); photo.className = "photo"; photo.draggable = false; photo.src = src;
    try { await photo.decode(); } catch (_) { return 0; }
    const root = document.createElement("div"); root.id = "lasso";
    root.innerHTML = `<div class="dim"></div><svg><path class="closed" style="display:none"></path><path class="live"></path></svg>
      <div class="hint"></div><div class="bar"><b></b>${pick ? `<button data-a="pick">another photo</button>` : ""}<button data-a="done">done</button></div>`;
    root.insertBefore(photo, root.querySelector("svg"));
    document.body.appendChild(root);
    return new Promise(resolve => {
      S = { root, photo, pick, resolve, count: 0, pts: null, pid: null, type: null, busy: false,
        live: root.querySelector(".live"), closed: root.querySelector(".closed"), hint: root.querySelector(".hint"), tally: root.querySelector(".bar b") };
      say(HINT); place();
      requestAnimationFrame(() => root.classList.add("on"));
      root.querySelector(".bar").addEventListener("click", async e => {
        const a = e.target.closest("button")?.dataset.a;
        if (a === "done") close();
        else if (a === "pick" && S?.pick) { const next = await S.pick(); if (next && S) swap(next); }
      });
      window.FlatlayModal = handle;   // pencil.js hands every pointer event here first while the lasso is open
      window.FlatlaySound?.slide?.();
    });
  }
  async function swap(src) {
    const im = new Image(); im.src = src; try { await im.decode(); } catch (_) { return; }
    S.photo.src = src; await S.photo.decode().catch(() => {}); place();
  }
  function close() {
    if (!S) return;
    const s = S; S = null; if (window.FlatlayModal === handle) window.FlatlayModal = null;
    s.root.classList.remove("on"); s.root.style.pointerEvents = "none";
    setTimeout(() => s.root.remove(), 320);
    if (s.count) window.FlatlaySheets?.setOpen?.(true);
    s.resolve(s.count);
  }
  addEventListener("keydown", e => { if (S && e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); close(); } }, true);
  addEventListener("resize", () => S && place());

  // every pointer event while open: true = taken (the notebook underneath never sees it)
  function handle(e) {
    if (!S) return false;
    if (e.target.closest?.("#lasso .bar")) return false;   // the buttons work as buttons
    const t = e.type;
    if (t === "pointerdown") {
      if (S.busy) return true;
      // the Pencil always wins over a finger (or a palm) that got there first
      if (S.pid != null && !(e.pointerType === "pen" && S.type !== "pen")) return true;
      e.preventDefault();
      S.pid = e.pointerId; S.type = e.pointerType; S.pts = [{ x: e.clientX, y: e.clientY }];
      S.live.setAttribute("d", d(S.pts));
      return true;
    }
    if (e.pointerId !== S.pid) return true;
    if (t === "pointermove") {
      for (const ce of (e.getCoalescedEvents?.() || [e])) {
        const l = S.pts[S.pts.length - 1], dx = ce.clientX - l.x, dy = ce.clientY - l.y;
        if (dx * dx + dy * dy >= 4) S.pts.push({ x: ce.clientX, y: ce.clientY });
      }
      S.live.setAttribute("d", d(S.pts));
      window.FlatlaySound?.pen?.(.4);
      return true;
    }
    if (t === "pointerup" || t === "pointercancel") {
      const pts = S.pts; S.pid = null; S.pts = null; S.live.setAttribute("d", "");
      window.FlatlaySound?.penUp?.();
      if (t === "pointerup" && pts?.length >= 4) cut(pts);
      return true;
    }
    return true;
  }

  // cut the photo's own pixels inside the loop (full resolution, up to a sticker's worth), crop, rim, fly to the sheet
  async function cut(pts) {
    const [x0, y0, x1, y1] = bbox(pts);
    if (x1 - x0 < 16 || y1 - y0 < 16) return say("that loop's too small. draw around the whole thing", true);
    S.busy = true;
    const s = S, sm = smooth(pts);
    s.closed.setAttribute("d", d(sm, true)); s.closed.style.display = ""; say("cutting…");
    let url = null, bounds = null;
    try {
      const im = s.photo, r = im.getBoundingClientRect(), sx = im.naturalWidth / r.width;
      const k = Math.min(1, 900 / (Math.max(x1 - x0, y1 - y0) * sx)), f = sx * k, pad = 2;   // pixels per screen px
      const W = Math.ceil((x1 - x0) * f) + pad * 2, H = Math.ceil((y1 - y0) * f) + pad * 2;
      const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
      const path = new Path2D(); sm.forEach((p, i) => path[i ? "lineTo" : "moveTo"]((p.x - x0) * f + pad, (p.y - y0) * f + pad)); path.closePath();
      g.save(); g.clip(path); g.imageSmoothingQuality = "high";
      g.drawImage(im, (r.left - x0) * f + pad, (r.top - y0) * f + pad, r.width * f, r.height * f); g.restore();
      if (opaqueCount(g, W, H) >= 60) {
        const cr = cropToOpaque(g, W, H);
        url = (cr?.canvas ?? c).toDataURL("image/png");
        bounds = { x: x0 - pad / f + (cr ? cr.x / f : 0), y: y0 - pad / f + (cr ? cr.y / f : 0), w: (cr ? cr.w : W) / f, h: (cr ? cr.h : H) / f };
      }
    } catch (err) { console.warn("[flatlay] lasso cut failed", err); }
    if (!url) { s.closed.style.display = "none"; s.busy = false; return say("there's no photo inside that loop. draw over the picture", true); }
    const saved = window.FlatlaySheets?.addCutouts?.([url], { open: false });
    fly(url, bounds);
    await saved;
    s.closed.style.display = "none"; s.busy = false;
    if (S !== s) return;
    s.count++; s.tally.textContent = s.count === 1 ? "1 sticker" : s.count + " stickers";
    say(HINT);
  }
  // the cut-out peels up and flies off to the sticker sheet at the right
  function fly(url, b) {
    const im = new Image(); im.src = url; im.className = "lasso-fly";
    Object.assign(im.style, { left: b.x + "px", top: b.y + "px", width: b.w + "px", height: b.h + "px" });
    document.body.appendChild(im);
    const dx = innerWidth - 70 - (b.x + b.w / 2), dy = innerHeight * .42 - (b.y + b.h / 2);
    window.FlatlaySound?.peel?.();
    im.animate([
      { transform: "translate(0,0) scale(1) rotate(0)", opacity: 1 },
      { transform: "translate(0,-14px) scale(1.06) rotate(-4deg)", opacity: 1, offset: .25 },
      { transform: `translate(${dx}px,${dy}px) scale(.18) rotate(12deg)`, opacity: .2 },
    ], { duration: 900, easing: "cubic-bezier(.5,0,.3,1)" }).onfinish = () => im.remove();
  }

  window.FlatlayLasso = { start, close, get open() { return !!S; } };
})();
