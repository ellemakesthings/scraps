// Found objects: real things (photographed cut-outs) lying around the notebook, like a flat-lay.
// They live in the book's own coordinates, so they scale and move with it. They sit permanently in place:
// a fixed composition, never dragged, and every click passes straight through them to the book.
(() => {
  if (!window.notebook) return;
  const hasDB = typeof FlatlayDB !== "undefined" && typeof indexedDB !== "undefined";   // the store works in Chrome, Safari and the iPad app
  // w = width in book px (a page is 440 wide); x, y = centre in book px (the spread is 880 x 600); r = rotation
  // a scattered, curated composition: nothing square to the book, a few things tucked over the mat or cropped by the frame
  const PROPS = {
    mat: { name: "cutting mat", w: 1080, x: 440, y: 306, r: 0, under: true },   // the book lies square on a green cutting mat
    glasses: { name: "glasses", w: 320, x: 905, y: -78, r: 16 },
    clip: { name: "clip", w: 104, x: 330, y: -86, r: -18 },   // set down on the desk, off the paper
    dish: { name: "clip dish", w: 176, x: 62, y: -96, r: 0 },
    cup: { name: "coffee", w: 250, x: -42, y: 712, r: 0 },
    washi: { name: "washi", w: 220, x: 962, y: 650, r: -24 },
  };

  const DEFAULT_ON = ["mat", "cup", "dish", "washi", "glasses", "clip"];   // drawn in this order: the mat lowest, the clip on top

  const css = document.createElement("style");
  css.textContent = `
    #matStage { position: fixed; inset: 0; z-index: 3; pointer-events: none; transform: translate(var(--stx, 0px), var(--sty, 0px));
      transition: transform .55s cubic-bezier(.2,.8,.2,1), opacity .35s; }
    #matScaler { position: absolute; left: 50%; top: 50%; width: 880px; height: 600px; transform: translate(-50%, -50%) scale(var(--scale)) translateX(var(--pan, 0px));
      transition: transform .6s cubic-bezier(.3,.7,.2,1); }
    body.view-notebook #matStage { opacity: 0; }
    #props, #props-under { position: absolute; left: 50%; top: 50%; width: 0; height: 0; pointer-events: none; }
    #props-under .prop { filter: var(--sh-flat); }
    .prop { position: absolute; transform-origin: 50% 50%; pointer-events: none; transition: filter .2s;
      filter: var(--sh-obj); }
    .prop img { display: block; width: 100%; -webkit-user-drag: none; }
    body.over-glasses, body.over-glasses * { cursor: pointer !important; }
    .prop.lifting { filter: drop-shadow(3px 6px 4px rgba(20,10,0,.25)) drop-shadow(16px 28px 22px rgba(20,10,0,.24)); }`;
  document.head.appendChild(css);
  const layer = document.createElement("div"); layer.id = "props";
  document.getElementById("scaler").appendChild(layer);   // after #book: drawn above it, inside the same scale
  // the mat gets its own layer at the very bottom of the desk, following the book's zoom and position exactly,
  // so the envelope and sticker stack can lie over its edges while the book and small things stay on top of them
  const matStage = document.createElement("div"); matStage.id = "matStage";
  matStage.innerHTML = `<div id="matScaler"></div>`;
  document.body.insertBefore(matStage, document.body.firstChild);
  const under = document.createElement("div"); under.id = "props-under"; under.className = "props-layer";
  matStage.firstChild.appendChild(under);

  let on = DEFAULT_ON.slice(), pos = {};
  const masks = {};
  const els = {};
  function render() {
    layer.innerHTML = ""; under.innerHTML = "";
    for (const id of on) {
      const P = PROPS[id]; if (!P) continue;
      const q = { ...P, ...(pos[id] || {}) };
      const el = document.createElement("div"); el.className = "prop"; el.dataset.id = id;
      const img = new Image(); img.src = id === "mat" && window.FlatlayMat ? FlatlayMat.url : `assets/props/${id}.png`; img.draggable = false; el.appendChild(img);   // the mat is vector art: crisp at any zoom
      Object.assign(el.style, { width: q.w + "px", left: (q.x - 440 - q.w / 2) + "px", top: (q.y - 300) + "px", transform: `translateY(-50%) rotate(${q.r}deg)` });
      (P.under ? under : layer).appendChild(el); els[id] = el;
      if (!masks[id]) img.decode().then(() => {
        const c = document.createElement("canvas"), k = 128 / Math.max(img.naturalWidth, img.naturalHeight);
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        const g = c.getContext("2d"); g.drawImage(img, 0, 0, c.width, c.height);
        masks[id] = { w: c.width, h: c.height, a: g.getImageData(0, 0, c.width, c.height).data };
      }).catch(() => {});
    }
  }
  // is there actual object (not see-through cut-out) under this screen point? top-most first
  function hit(x, y) {
    for (const id of on.slice().reverse()) {
      const el = els[id], m = masks[id]; if (!el || !m) continue;
      if (PROPS[id].under) { const b = document.getElementById("book").getBoundingClientRect(), sq = 13 * b.width / 880;   // the book lies on top of it
        if (x > b.left - sq && x < b.right + sq && y > b.top - sq && y < b.bottom + sq) continue; }
      const r = el.getBoundingClientRect(); if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
      const q = { ...PROPS[id], ...(pos[id] || {}) }, a = -q.r * Math.PI / 180, cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const ow = el.offsetWidth, oh = el.offsetHeight, s = r.width ? (Math.abs(Math.cos(a)) * ow + Math.abs(Math.sin(a)) * oh) / r.width : 1;
      const dx = (x - cx) * s, dy = (y - cy) * s, lx = dx * Math.cos(a) - dy * Math.sin(a) + ow / 2, ly = dx * Math.sin(a) + dy * Math.cos(a) + oh / 2;
      const mx = Math.floor(lx / ow * m.w), my = Math.floor(ly / oh * m.h);
      if (mx < 0 || my < 0 || mx >= m.w || my >= m.h) continue;
      if (m.a[(my * m.w + mx) * 4 + 3] > 60) return id;
    }
    return null;
  }
  // (no dragging: found objects stay where they were set down)
  // one exception: the glasses open the settings. Put them on to look closer.
  const glassesAt = (x, y) => hit(x, y) === "glasses";
  addEventListener("pointerdown", e => {
    if (e.button > 0 || !glassesAt(e.clientX, e.clientY)) return;
    e.stopImmediatePropagation(); e.preventDefault();
    window.FlatlaySound?.pick();
    window.FlatlaySettings?.toggle(els.glasses.getBoundingClientRect());
  }, true);
  addEventListener("pointermove", e => {
    if (e.buttons) return;
    const g = glassesAt(e.clientX, e.clientY);
    document.body.classList.toggle("over-glasses", g); els.glasses?.classList.toggle("lifting", g);
  }, { passive: true });

  function save() {
    const v = { on, pos, ver: 2 };
    try { hasDB ? FlatlayDB.setMeta("props", v) : localStorage.setItem("flatlay.props", JSON.stringify(v)); } catch (_) {}
    document.body.classList.toggle("has-props", on.length > 0); window.notebook.fit();
  }
  async function load() {
    on = DEFAULT_ON.slice(); pos = {};   // permanent: the composed set, in its composed spots
    document.body.classList.toggle("has-props", on.length > 0); window.notebook.fit();
    render();
  }

  window.FlatlayProps = {
    list: PROPS, hit: (x, y) => glassesAt(x, y), isOn: id => on.includes(id),   // only the glasses take a press; everything else goes to the book
    toggle(id) { on = on.includes(id) ? on.filter(i => i !== id) : on.concat(id); render(); save(); },
    reset() { pos = {}; render(); save(); },
  };
  load();
  // the scene arrives all at once: wait for the fonts, the saved settings and the images, then fade in (never longer than ~1.8s)
  const loaded = new Promise(r => document.readyState === "complete" ? r() : addEventListener("load", r, { once: true }));
  Promise.race([Promise.all([document.fonts.ready, window.FlatlaySettings?.ready, loaded]), new Promise(r => setTimeout(r, 1800))])
    .then(() => requestAnimationFrame(() => document.documentElement.classList.add("ready")));
})();
