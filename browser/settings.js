// Settings card: cover cloth colour, paper (for every page or just one), desk wood.
// Saved in the extension's store when there is one, otherwise in this browser.
(() => {
  // the handmade palette first (cut & paste), then the quieter cloths and leathers
  // the Hand Cut palette: kraft, tomato, sunshine, crayon blue, paper (then a few extras)
  const COVERS = [
    { id: "tomato", name: "tomato", c: "#db3a26" },
    { id: "sunshine", name: "sunshine", c: "#f4c430" },
    { id: "crayon", name: "crayon blue", c: "#2e6ad1" },
    { id: "paper", name: "paper", c: "#fffcf3" },
    { id: "kraftc", name: "kraft", c: "#d9c4a0" },
  ];
  const PAPERS = [["blank", "blank"], ["lined", "lined"], ["grid", "grid"], ["dot", "dot"]];
  const DESKS = [["board", "kraft board"]];   // one background: the kraft board
  const PENS = ["chrome", "tomato", "crayon", "sun"];   // the pens that belong to the Hand Cut look
  const TITLES = [["hm", "cut paper"], ["brush", "brush"]];
  // die-cut title letters: palette colours that stand out on the cover (never the cover's own colour)
  const LETTERS = { tomato: ["#f4c430", "#1f2f5c", "#fffcf3", "#b5c8ee"], crayon: ["#f4c430", "#db3a26", "#fffcf3", "#b5c8ee"], navy: ["#f4c430", "#db3a26", "#fffcf3", "#b5c8ee"],
    paper: ["#db3a26", "#2e6ad1", "#f4c430", "#db3a26"], kraftc: ["#db3a26", "#2e6ad1", "#fffcf3", "#f4c430"],
    sunshine: ["#db3a26", "#1f2f5c", "#2e6ad1", "#fffcf3"], peri: ["#db3a26", "#1f2f5c", "#f4c430", "#fffcf3"], cream: ["#db3a26", "#2e6ad1", "#f4c430", "#1f2f5c"] };
  const MATERIALS = [["cloth", "cloth"], ["leather", "leather"], ["kraft", "kraft"]];
  const TEX = { cloth: ["url(assets/cloth_gray.jpg)", "768px"], leather: ["url(assets/leather_gray.jpg)", "420px"], kraft: ["url(assets/paper_grain.jpg)", "700px"] };
  const BANDS = [["none", "none", ""], ["black", "black", "#2b2724"], ["oxblood", "oxblood", "#6a2025"], ["olive", "olive", "#55573a"]];
  // defaults = Elle's taste-quiz picks (2026-11-15)
  const DEFAULTS = { cover: "tomato", material: "cloth", band: "none", paper: "dot", pages: {}, desk: "board", light: "soft", pen: "chrome", tray: "steel", title: "silver", endpaper: "doodles", coverTitle: "", coverBottom: "" };
  const hasDB = typeof FlatlayDB !== "undefined" && typeof indexedDB !== "undefined";   // the store works in Chrome, Safari and the iPad app
  let S = { ...DEFAULTS };

  // the desk is shared by every notebook; the cover, its two lines and the paper belong to the open notebook (books.js)
  const BOOK_KEYS = ["cover", "material", "band", "paper", "pages", "title", "endpaper", "coverTitle", "coverBottom"];
  const nb = window.FlatlayBooks?.current?.() || "main", bookKey = window.FlatlayBooks?.settingsKey?.(nb) || "settings";
  const pick = (o, keys) => Object.fromEntries(keys.filter(k => o && k in o).map(k => [k, o[k]]));
  async function load() {
    try {
      let v = hasDB ? await FlatlayDB.getMeta("settings") : JSON.parse(localStorage.getItem("flatlay.settings") || "null");
      if (hasDB && bookKey !== "settings") {   // another notebook: the desk from the shared settings, the book from its own
        const desk = Object.fromEntries(Object.entries(v || {}).filter(([k]) => !BOOK_KEYS.includes(k)));
        v = { ...desk, ...pick(await FlatlayDB.getMeta(bookKey) || {}, BOOK_KEYS) };
      }
      if (v) S = { ...DEFAULTS, ...v, pages: { ...(v.pages || {}) } };
      // pared back to the Hand Cut look: anything saved outside it snaps to the kept choice
      if (!COVERS.some(c => c.id === S.cover)) S.cover = "tomato";
      if (!DESKS.some(([d]) => d === S.desk)) S.desk = "board";
      S.pen = "chrome";   // one pen: polished chrome
      S.title = "silver";   // the cover is plain embossed silver: two lines to write on
      Object.assign(S, { material: "cloth", band: "none", light: "soft", tray: "steel", endpaper: "doodles" });
    } catch (_) {}
    apply();
  }
  async function save() {
    try {
      window.FlatlayBooks?.update?.(nb, { name: S.coverTitle || "", cover: S.cover, bottom: S.coverBottom || "" });   // the library shows these
      if (!hasDB) return localStorage.setItem("flatlay.settings", JSON.stringify(S));
      if (bookKey === "settings") return FlatlayDB.setMeta("settings", S);
      const shared = await FlatlayDB.getMeta("settings") || {};   // keep the first notebook's own cover and paper in there
      await FlatlayDB.setMeta("settings", { ...shared, ...Object.fromEntries(Object.entries(S).filter(([k]) => !BOOK_KEYS.includes(k))) });
      await FlatlayDB.setMeta(bookKey, pick(S, BOOK_KEYS));
    } catch (_) {}
  }
  const lum = hex => { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return (.299 * r + .587 * g + .114 * b) / 255; };
  // WebKit (Safari, the iPad app) drops background-blend-mode on 3D layers (the spine, boards mid-turn), so the cloth went grey.
  // There the weave is tinted once in a canvas, and the cloth layers paint it plainly.
  let bakeKey = "";
  function bakeCloth(texUrl, color) {
    const R = document.documentElement; if (!R.classList.contains("webkit")) return;
    const src = (texUrl.match(/url\(["']?([^"')]+)/) || [])[1], key = src + color; if (!src || key === bakeKey) return; bakeKey = key;
    const im = new Image();
    im.onload = () => {
      if (bakeKey !== key) return;
      const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext("2d");
      g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = "multiply"; g.drawImage(im, 0, 0);
      R.style.setProperty("--clothTex", `url(${c.toDataURL("image/jpeg", .9)})`); R.classList.add("cloth-baked");
    };
    im.src = src;
  }
  function apply(paperChanged = true) {
    const cov = COVERS.find(c => c.id === S.cover) || COVERS[0], R = document.documentElement;
    R.style.setProperty("--cloth", cov.c);
    R.classList.toggle("cover-light", lum(cov.c) > .62);
    R.classList.toggle("title-hm", S.title === "hm"); R.classList.toggle("title-brush", S.title === "brush"); R.classList.toggle("title-silver", S.title === "silver");
    fillCover();
    R.classList.toggle("endpaper-doodles", S.endpaper !== "plain");
    R.style.setProperty("--brush", S.cover === "tomato" ? "#fffcf3" : "#db3a26");
    R.classList.toggle("light-golden", S.light === "golden");
    const lc = LETTERS[cov.id] || ["#f4c430", "#db3a26", "#fffcf3", "#b5c8ee"]; lc.forEach((c, i) => R.style.setProperty("--c" + (i + 1), c));
    document.body.classList.toggle("desk-dark", ["navy", "tomato", "walnut"].includes(S.desk));
    for (const [id] of DESKS) document.body.classList.toggle("desk-" + id, S.desk === id);
    for (const [id] of MATERIALS) R.classList.toggle("cover-" + id, S.material === id);
    let tx = TEX[S.material] || TEX.cloth;
    if (S.material === "cloth" && lum(cov.c) > .62) tx = ["url(assets/cloth_light.jpg)", "768px"];   // light cloth: a lighter weave, so paper stays paper and sunshine stays yellow
    R.style.setProperty("--clothTex", tx[0]); R.style.setProperty("--clothTexSize", tx[1]);
    if (S.material === "kraft") R.style.setProperty("--cloth", "#c8a677");
    bakeCloth(tx[0], S.material === "kraft" ? "#c8a677" : cov.c);
    const band = BANDS.find(b => b[0] === S.band); R.classList.toggle("has-band", !!band?.[2]); if (band?.[2]) R.style.setProperty("--bandC", band[2]);
    R.classList.toggle("light-window", S.light === "window");
    document.body.classList.toggle("tray-steel", S.tray === "steel");
    window.FlatlayDesk?.setPen(S.pen);
    if (paperChanged && window.notebook?.setPaper) window.notebook.setPaper(S.paper, Object.fromEntries(Object.entries(S.pages).map(([k, v]) => [+k, v])));
    if (card.classList.contains("open")) draw();
  }

  const css = document.createElement("style");
  css.textContent = `
    #settings { position: fixed; z-index: 20; width: 300px; max-height: calc(100vh - 32px); overflow-y: auto; scrollbar-width: thin; padding: 22px 22px 18px; background: #fbf8f1; color: #2e2a25; border-radius: 3px;
      box-shadow: 0 1px 1px rgba(20,12,4,.35), 0 10px 26px rgba(20,12,4,.32); font: 400 13px/1.4 "Zen Kaku Gothic New", system-ui, sans-serif;
      opacity: 0; transform: translateY(8px) rotate(-.4deg); pointer-events: none; transition: opacity .25s, transform .3s cubic-bezier(.2,.8,.2,1); }
    #settings.open { opacity: 1; transform: none; pointer-events: auto; }
    #settings::after { content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; mix-blend-mode: multiply; opacity: .4;
      background: url(assets/paper_grain.jpg) 0 0 / 600px; }
    #settings h2 { margin: 0 0 14px; font: 600 22px/1 "Shippori Mincho", serif; letter-spacing: .04em; }
    #settings .x { position: absolute; right: 12px; top: 10px; border: 0; background: none; font: 400 20px/1 "Shippori Mincho", serif; color: #8a8175; cursor: pointer; z-index: 1; }
    #settings .lbl { font-size: 10.5px; letter-spacing: .2em; text-transform: uppercase; color: #8a8175; margin: 16px 0 8px; display: flex; justify-content: space-between; }
    #settings .lbl i { font-style: normal; letter-spacing: .04em; text-transform: none; color: #2e2a25; }
    #settings .row { display: flex; gap: 9px; flex-wrap: wrap; position: relative; z-index: 1; }
    #settings .sw { width: 30px; height: 30px; border-radius: 50%; cursor: pointer; border: 0; padding: 0;
      background: var(--c) url(assets/cloth_gray.jpg) 0 0 / 240px; background-blend-mode: multiply;
      box-shadow: inset 0 0 0 1px rgba(0,0,0,.12), 0 1px 2px rgba(20,12,4,.3); transition: transform .15s; }
    #settings .sw.on { box-shadow: 0 0 0 2px #fbf8f1, 0 0 0 3.5px #2e2a25; }
    #settings .sw:hover { transform: translateY(-1px); }
    #settings .pp { width: 52px; cursor: pointer; text-align: center; font-size: 11px; color: #5d564c; border: 0; background: none; padding: 0; font-family: inherit; }
    #settings .pp .pg { display: block; width: 44px; height: 60px; margin: 0 auto 5px; border-radius: 1px; background-color: #fbf7ee;
      box-shadow: 0 0 0 1px rgba(60,45,25,.14), 0 1px 2px rgba(20,12,4,.18); transition: transform .15s; }
    #settings .pp.on .pg { box-shadow: 0 0 0 1px rgba(60,45,25,.14), 0 0 0 2px #fbf8f1, 0 0 0 3.5px #2e2a25; }
    #settings .pp.on { color: #2e2a25; font-weight: 500; }
    #settings .pp:hover .pg { transform: translateY(-1px); }
    #settings .seg { display: inline-flex; border-radius: 99px; box-shadow: inset 0 0 0 1px rgba(60,45,25,.22); padding: 2px; position: relative; z-index: 1; }
    #settings .seg button { border: 0; background: none; font: inherit; font-size: 12px; padding: 4px 12px; border-radius: 99px; color: #5d564c; cursor: pointer; }
    #settings .seg button.on { background: #2e2a25; color: #fbf8f1; }
    #settings .pens { display: flex; flex-direction: column; gap: 3px; position: relative; z-index: 1; }
    #settings .pn { display: block; width: 100%; height: 22px; border: 0; border-radius: 4px; background: none; cursor: pointer; padding: 3px 6px; }
    #settings .pn img { display: block; width: 100%; height: 100%; object-fit: contain; object-position: left center; filter: drop-shadow(0 1.2px 1px rgba(20,10,0,.3)); }
    #settings .pn svg { width: 100%; height: 100%; filter: drop-shadow(0 1.2px 1px rgba(20,10,0,.3)); }
    #settings .pn:hover { background: rgba(60,45,25,.06); }
    #settings .pn.on { background: rgba(60,45,25,.1); box-shadow: inset 0 0 0 1px rgba(46,42,37,.5); }
    #settings .chips { display: flex; flex-wrap: wrap; gap: 6px; position: relative; z-index: 1; }
    #settings .chip { display: flex; align-items: center; gap: 5px; border: 0; cursor: pointer; padding: 3px 9px 3px 4px; border-radius: 99px; font: inherit; font-size: 12px;
      color: #5d564c; background: none; box-shadow: inset 0 0 0 1px rgba(60,45,25,.22); }
    #settings .chip img { width: 20px; height: 20px; object-fit: contain; }
    #settings .chip.on { background: #2e2a25; color: #fbf8f1; box-shadow: none; }
    #settings .hint { font-size: 11px; color: #8a8175; margin-top: 6px; position: relative; z-index: 1; }
    #settings .hint button { border: 0; background: none; padding: 0; font: inherit; color: #34507c; text-decoration: underline; cursor: pointer; }
    #settings .seg button.armed { background: #db3a26; color: #fffcf3; }
    #settings .seg button { white-space: nowrap; }`;
  document.head.appendChild(css);

  const card = document.createElement("div"); card.id = "settings";
  document.body.appendChild(card);
  for (const ev of ["pointerdown", "pointerup", "keydown"]) card.addEventListener(ev, e => e.stopPropagation());

  let scope = "all";   // which pages the paper choice applies to: all, left, right
  function facesOpen() { const s = window.notebook?.spread?.() ?? 0; return s > 0 && s < LAST ? { left: 2 * s, right: 2 * s + 1 } : null; }
  const isPage = f => window.notebook?.isPageFace ? window.notebook.isPageFace(f) : f >= 3 && f <= 2 * L + 2;
  function draw() {
    const fo = facesOpen(), cov = COVERS.find(c => c.id === S.cover) || COVERS[0];
    if (scope !== "all" && (!fo || !isPage(fo[scope]))) scope = "all";
    const cur = scope === "all" ? S.paper : (S.pages[fo[scope]] || S.paper);
    const segBtn = (id, label, ok = true) => ok ? `<button data-scope="${id}" class="${scope === id ? "on" : ""}">${label}</button>` : "";
    const pageBtn = (side, label) => fo && isPage(fo[side]) ? `<button data-delpage="${side}">${label}</button>` : "";
    const nPages = window.notebook?.pages || 20;
    card.innerHTML = `<button class="x" title="close">×</button><h2>notebook</h2>
      <div class="hint" style="margin:-8px 0 4px">${(S.coverTitle || "untitled") .replace(/[<&]/g, c => c === "<" ? "&lt;" : "&amp;")} · <button data-library>all notebooks</button></div>
      <div class="lbl">cover <i>${cov.name}</i></div>
      <div class="row">${COVERS.map(c => `<button class="sw ${c.id === S.cover ? "on" : ""}" style="--c:${c.c}" data-cover="${c.id}" title="${c.name}"></button>`).join("")}</div>
      <div class="lbl">paper</div>
      <div class="seg">${segBtn("all", "every page")}${segBtn("left", "left page", fo && isPage(fo.left))}${segBtn("right", "right page", fo && isPage(fo.right))}</div>
      <div class="row" style="margin-top:12px">${PAPERS.map(([id, n]) => `<button class="pp ${id === cur ? "on" : ""}" data-paper="${id}"><span class="pg ${PAPER_CLASS[id]}"></span>${n}</button>`).join("")}</div>
      ${Object.keys(S.pages).length ? `<div class="hint">${Object.keys(S.pages).length} page${Object.keys(S.pages).length > 1 ? "s have" : " has"} its own paper · <button data-reset>use one paper everywhere</button></div>` : ""}
      <div class="lbl">pages <i>${nPages} in this notebook</i></div>
      <div class="seg"><button data-addpages title="${fo ? "two blank pages after this spread" : "two blank pages at the end"}">+2 pages</button>${pageBtn("left", "remove left")}${pageBtn("right", "remove right")}</div>
      <div class="lbl">export</div>
      <div class="seg"><button data-export="pdf">PDF</button>${fo ? `<button data-export="spread">this spread</button>` : ""}<button data-export="images">every page</button></div>
      <div class="lbl">sound <i>paper, tape, pen</i></div>
      <div class="seg"><button data-sound="on" class="${window.FlatlaySound?.muted ? "" : "on"}">on</button><button data-sound="off" class="${window.FlatlaySound?.muted ? "on" : ""}">off</button></div>
      ${window.FlatlayApp?.backup ? `<div class="lbl">backup <i>the whole notebook, one file</i></div>
      <div class="seg"><button data-backup="export">save a copy</button><button data-backup="import">restore…</button></div>` : ""}`;
  }
  card.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.classList.contains("x")) return setOpen(false);
    if (b.dataset.cover) { S.cover = b.dataset.cover; apply(false); }
    else if (b.dataset.scope) { scope = b.dataset.scope; draw(); return; }
    else if (b.dataset.paper) {
      const fo = facesOpen();
      if (scope === "all") { S.paper = b.dataset.paper; S.pages = {}; }
      else { const f = fo[scope]; if (b.dataset.paper === S.paper) delete S.pages[f]; else S.pages[f] = b.dataset.paper; }
      apply();
    }
    else if ("reset" in b.dataset) { S.pages = {}; apply(); }
    else if (b.dataset.desk) { S.desk = b.dataset.desk; apply(false); }
    else if (b.dataset.material) { S.material = b.dataset.material; if (S.material === "leather" && !["cha", "olive", "oxblood", "sumi"].includes(S.cover)) S.cover = "cha"; apply(false); }
    else if (b.dataset.endpaper) { S.endpaper = b.dataset.endpaper; apply(false); }
    else if (b.dataset.title) { S.title = b.dataset.title; apply(false); }
    else if (b.dataset.band) { S.band = b.dataset.band; apply(false); }
    else if (b.dataset.prop) { window.FlatlayProps.toggle(b.dataset.prop); draw(); return; }
    else if ("propreset" in b.dataset) { window.FlatlayProps.reset(); return; }
    else if (b.dataset.light) { S.light = b.dataset.light; apply(false); }
    else if (b.dataset.pen) { S.pen = b.dataset.pen; apply(false); window.FlatlaySound?.pick(); }
    else if (b.dataset.tray) { S.tray = b.dataset.tray; apply(false); }
    else if ("library" in b.dataset) { setOpen(false); window.FlatlayLibrary?.show(); return; }
    else if (b.dataset.export) { setOpen(false); window.FlatlayExport?.run(b.dataset.export, b.getBoundingClientRect().toJSON()); return; }
    else if ("addpages" in b.dataset) { pagesAdd(); return; }
    else if (b.dataset.delpage) {
      if (!b.classList.contains("armed")) { b.classList.add("armed"); b.textContent = "delete it?"; setTimeout(() => { if (b.isConnected) { b.classList.remove("armed"); b.textContent = "remove " + b.dataset.delpage; } }, 3000); return; }
      pagesDelete(b.dataset.delpage); return;
    }
    else if (b.dataset.backup) { window.FlatlayApp.backup(b.dataset.backup, b.getBoundingClientRect().toJSON()); return; }
    else if (b.dataset.sound) { window.FlatlaySound?.setMuted(b.dataset.sound === "off"); if (b.dataset.sound === "on") window.FlatlaySound?.press(); draw(); return; }
    save();
  });

  // pages: the book is rebuilt around its new page count (a quick fade), and opens where you were
  async function pagesAdd() {
    const fo = facesOpen(), B = window.FlatlayBooks; if (!B) return;
    await save();
    const after = fo ? Math.max(fo.left, fo.right) : (window.notebook?.lastFace ?? 22);
    await B.addPages(after, 2);
    const s = window.notebook?.spread?.() ?? 0;
    try { localStorage.setItem(B.spreadKey(nb), String(fo ? s + 1 : (window.notebook?.LAST ?? 12))); } catch (_) {}   // straight to the new blank spread
    B.reload();
  }
  async function pagesDelete(side) {
    const fo = facesOpen(), B = window.FlatlayBooks; if (!B || !fo || !isPage(fo[side])) return;
    await save();
    if (await B.deletePage(fo[side])) { window.FlatlaySound?.free?.(); B.reload(); }
  }
  function setOpen(on, anchor) {
    if (on) {
      draw();
      const narrow = document.body.classList.contains("narrow");
      if (narrow || !anchor) Object.assign(card.style, { left: "50%", top: "72px", marginLeft: "-150px", bottom: "" });
      else if (anchor.left > innerWidth / 2)   // opened from the glasses (upper right): the card drops down beneath them
        Object.assign(card.style, { left: Math.round(Math.min(innerWidth - 316, Math.max(16, anchor.left + anchor.width / 2 - 150))) + "px", top: Math.round(Math.min(innerHeight - 200, anchor.bottom + 6)) + "px", marginLeft: "", bottom: "" });
      else Object.assign(card.style, { left: Math.round(anchor.right + 14) + "px", top: "", marginLeft: "", bottom: Math.max(16, Math.round(innerHeight - anchor.bottom)) + "px" });
      if (anchor && !narrow && anchor.right > innerWidth - 60)   // an edge tab on the right: beside it, centred on it
        Object.assign(card.style, { left: Math.round(anchor.left - 300 - 14) + "px", top: Math.round(anchor.top + anchor.height / 2 - card.offsetHeight / 2) + "px", marginLeft: "", bottom: "" });
      // never past the screen's edges
      if (card.style.top) card.style.top = Math.round(Math.max(12, Math.min(innerHeight - card.offsetHeight - 12, parseFloat(card.style.top)))) + "px";
      else if (card.style.bottom) card.style.bottom = Math.round(Math.max(12, Math.min(innerHeight - card.offsetHeight - 12, parseFloat(card.style.bottom)))) + "px";
    }
    card.classList.toggle("open", on);
  }
  // clicking anywhere else closes it
  addEventListener("pointerdown", e => {
    if (card.classList.contains("open") && !e.target.closest?.("#settings, .tray-settings") && !window.FlatlayProps?.hit(e.clientX, e.clientY)) setOpen(false);
  }, true);
  addEventListener("keydown", e => { if (e.key === "Escape") setOpen(false); });

  // typographers' quotes: Elle’s, “like this”
  const smart = t => t.replace(/"([^"]*)"/g, "\u201c$1\u201d").replace(/(\w)'(\w)/g, "$1\u2019$2").replace(/'/g, "\u2019");
  // the cover's two silver lines: whatever was written shows on every rendering of the front cover
  function fillCover(root = document) {
    root.querySelectorAll(".cvline .lt").forEach(el => { if (el.getAttribute("contenteditable") !== "true") el.textContent = smart(S[el.dataset.k] || ""); el.dataset.ph = el.dataset.k === "coverTitle" ? "title" : "your name"; });
  }
  (window.faceHooks ||= []).push((el, i) => { if (i === 1) fillCover(el); });
  // click a line on the closed cover and type straight onto it
  addEventListener("pointerdown", e => {
    const lt = e.target.closest?.(".cvline .lt"); if (!lt || e.button > 0) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (lt.getAttribute("contenteditable") === "true") return;
    lt.setAttribute("contenteditable", "plaintext-only"); lt.focus();
    addEventListener("pointerup", () => lt.focus(), { capture: true, once: true });
    const r = document.createRange(); r.selectNodeContents(lt); r.collapse(false); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    const max = lt.dataset.k === "coverTitle" ? 24 : 32;
    const stop = ev => { ev.stopPropagation(); if (ev.key === "Enter" || ev.key === "Escape") { ev.preventDefault(); lt.blur(); } };
    const input = () => { const t = Array.from(lt.textContent).slice(0, max).join(""); if (t !== lt.textContent) lt.textContent = t; S[lt.dataset.k] = t.trim(); save(); };
    const done = () => { lt.removeEventListener("keydown", stop, true); lt.removeEventListener("input", input); lt.removeEventListener("blur", done);
      lt.removeAttribute("contenteditable"); S[lt.dataset.k] = smart(lt.textContent.trim()); save(); fillCover(); };
    lt.addEventListener("keydown", stop, true); lt.addEventListener("input", input); lt.addEventListener("blur", done);
  }, true);
  const ready = load();
  window.FlatlaySettings = { ready, covers: COVERS, papers: PAPERS, paperClass: PAPER_CLASS, open: a => setOpen(true, a), close: () => setOpen(false), toggle: a => setOpen(!card.classList.contains("open"), a), get: () => S,
    set: async patch => { Object.assign(S, patch); apply(false); fillCover(); await save(); } };
})();
