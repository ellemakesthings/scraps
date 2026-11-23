// Sticker sheets: kiss-cut sheets lying on the desk beside the notebook, one index tab each.
// Stickers come from the Flatlay extension's punch tool (shared IndexedDB, same extension origin).
(() => {
  const inExtension = !!(window.chrome && chrome.runtime && chrome.runtime.id);   // only for talking to the extension's service worker
  const hasStore = typeof FlatlayDB !== "undefined" && typeof indexedDB !== "undefined";
  const css = document.createElement("style");
  css.textContent = `
    /* same height as the book; closed, it shows as much of itself as the tray does on the other side */
    #sheet { position: fixed; top: 50%; right: 0; width: 300px; height: var(--bookH, min(78vh, 680px)); z-index: 8;
      transform: translate(calc(100% + 60px), -50%) rotate(2deg); transition: transform .55s cubic-bezier(.2,.8,.2,1); touch-action: none; }
    #sheet.open { transform: translate(0, -50%) rotate(.3deg); }
    body:not(.narrow) #sheet .close { position: absolute; right: 22px; top: -30px; width: 84px; height: 32px; border: 0; cursor: pointer; border-radius: 7px 7px 0 0;
      background: #fbf8f1 url(assets/fiber.png) 0 0 / 200px; background-blend-mode: multiply; box-shadow: 1px -2px 3px rgba(10,5,0,.22);
      font: 700 19px/1 "Caveat", cursive; color: #db3a26; z-index: 2; }
    body.narrow #sheet .close { display: none; }
    /* on the desk: a cute little stack of three sticker sheets, the top one showing a few real stickers */
    #stack { position: fixed; right: -150px; top: 34%; width: 196px; height: 260px; margin-top: -130px; z-index: 4; cursor: pointer; transition: transform .3s, opacity .3s;
      transform: rotate(13deg) scale(2); transform-origin: 80% 50%; }   /* twice the size, angled, half off the desk */
    #stack:hover { transform: rotate(12deg) scale(2.03); }
    body.sheet-open #stack, body.narrow #stack { opacity: 0; pointer-events: none; }
    #stack .s { position: absolute; inset: 0; border-radius: 3px; background: #f6f2ea url(assets/obj/sheet.jpg) center / cover; background-blend-mode: multiply;
      filter: drop-shadow(.35px .45px .5px rgba(20,10,0,.3)) drop-shadow(2px 2.1px 3px rgba(20,10,0,.14)); transform: rotate(var(--r)) translate(var(--x), var(--y)); }   /* --sh-flat, in the stack's turned + doubled frame */
    #stack .s::after { content: ""; position: absolute; inset: 0; border-radius: inherit; background: rgba(60,40,15,var(--sh, 0)); }
    #stack .grid6 { position: absolute; inset: 24px 18px 48px; display: grid; grid-template-columns: 1fr 1fr; gap: 10px 8px; place-items: center; }
    #stack .grid6 img { max-width: 100%; max-height: 54px; filter: drop-shadow(0 0 .5px rgba(58,44,30,.5)) drop-shadow(0 1px 1.5px rgba(20,10,0,.2)); }
    #stack .lab { display: none; position: absolute; left: 50%; bottom: 12px; transform: translateX(-50%) rotate(-2deg); padding: 5px 14px 4px; white-space: nowrap;
      background: #fffcf3 url(assets/fiber.png) 0 0 / 200px; background-blend-mode: multiply; font: 700 21px/1 "Caveat", cursive; color: #db3a26;
      box-shadow: 0 1px 2px rgba(30,18,6,.3); }
    #stack .lab::before { content: ""; position: absolute; left: 50%; top: -8px; width: 50px; height: 15px; margin-left: -25px; background: url(assets/tape.png) center / cover; opacity: .85; transform: rotate(-4deg); }
    #sheet .body { transition: opacity .35s; } #sheet:not(.open) .body { opacity: 0; pointer-events: none; }   /* closed: just a clean paper edge and its tabs */
    #sheet .paper { position: absolute; inset: 0; background: #f7f4ee url(assets/obj/sheet.jpg) center / cover; background-blend-mode: multiply; border-radius: 4px 0 0 4px;
      box-shadow: 1px 2px 2px rgba(10,5,0,.5), 6px 10px 18px rgba(10,5,0,.35); }
    #sheet .pile > div { position: absolute; inset: 0; border-radius: 4px 0 0 4px; background: #f3efe6 url(assets/obj/sheet.jpg) center / cover; background-blend-mode: multiply;
      box-shadow: 1px 2px 2px rgba(10,5,0,.32), 5px 9px 16px rgba(10,5,0,.18); transform: translate(var(--dx), var(--dy)) rotate(var(--r)); transform-origin: 70% 50%; }
    #sheet .pile > div::after { content: ""; position: absolute; inset: 0; border-radius: inherit; background: rgba(60,40,15,var(--sh, .04)); }
    #sheet .paper::after { content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; mix-blend-mode: multiply; opacity: .34;
      background: url(assets/paper_grain.jpg) 0 0 / 700px 700px; }

    /* index tabs stuck to the sheet's left edge */
    #sheet .tabs { position: absolute; left: -34px; top: 26px; bottom: 26px; width: 40px; display: flex; flex-direction: column; gap: 6px; }
    #sheet .tab { position: relative; flex: 0 1 auto; max-height: 200px; min-height: 52px; width: 40px; border-radius: 7px 0 0 7px; cursor: pointer;
      display: flex; align-items: center; justify-content: center; overflow: hidden; transition: transform .2s, filter .2s;
      box-shadow: -1px 1px 2px rgba(10,5,0,.35), inset -6px 0 6px -4px rgba(0,0,0,.18); }
    #sheet .tab::after { content: ""; position: absolute; inset: 0; mix-blend-mode: multiply; opacity: .3; background: url(assets/paper_grain.jpg) 0 0 / 500px; }
    #sheet .tab { flex-direction: column-reverse; padding: 6px 0; }   /* reads bottom-up: name, then its count (which never truncates) */
    #sheet .tab span, #sheet .tab b { writing-mode: vertical-rl; transform: rotate(180deg); white-space: nowrap; font: 600 14px/1 "Shippori Mincho", serif; letter-spacing: .1em; color: var(--tc, #2e2a25); }
    #sheet .tab span { min-height: 0; overflow: hidden; text-overflow: ellipsis; flex: 0 1 auto; }
    #sheet .tab b { flex: none; opacity: .7; margin-bottom: 4px; }
    #sheet .tab:not(.on) { transform: translateX(6px); filter: brightness(.94); }
    #sheet .tab:hover { transform: translateX(0); }
    /* delete a sheet: a small × on the open tab; first click arms it, second click deletes */
    #sheet .tab .tdel { position: absolute; top: 4px; left: 50%; width: 18px; height: 18px; margin-left: -9px; border-radius: 50%; background: rgba(46,42,37,.75); color: #fbf8f1;
      font: 400 13px/18px system-ui; text-align: center; font-style: normal; opacity: 0; transition: opacity .15s; z-index: 1; }
    #sheet .tab.on:hover .tdel, #sheet .tab.armed .tdel { opacity: 1; }
    #sheet .tab.armed { filter: saturate(.4) brightness(.85); } #sheet .tab.armed .tdel { background: #db3a26; }
    #sheet .tab.on { padding-top: 26px; }
    #sheet .tab.add { flex: 0 0 40px; min-height: 40px; background: #ddd0b6; transform: translateX(10px); }
    #sheet .tab.add span { color: #2e2a25; font: 400 22px/1 "Shippori Mincho", serif; transform: none; writing-mode: horizontal-tb; }

    #sheet .body { position: absolute; left: 22px; right: 14px; top: 16px; bottom: 16px; overflow: auto; }
    #sheet h3 { margin: 6px 0 6px; font: 600 23px/1.1 "Shippori Mincho", serif; letter-spacing: .05em; color: #2e2a25; outline: none; border-radius: 3px; cursor: text; overflow-wrap: anywhere; }
    #sheet h3[contenteditable="true"] { background: rgba(244,196,48,.25); box-shadow: 0 0 0 2px rgba(244,196,48,.6); padding: 0 4px; }
    #sheet .note { font: 400 12px/1.5 "Zen Kaku Gothic New", sans-serif; color: rgba(46,42,37,.66); margin: 0 0 14px; }
    #sheet .cutout { display: inline-flex; align-items: center; gap: 7px; margin: -4px 0 16px; padding: 9px 14px 9px 12px; border: 0; border-radius: 99px; cursor: pointer;
      background: #2e2a25; color: #fbf8f1; font: 500 10.5px/1 "Zen Kaku Gothic New", sans-serif; letter-spacing: .14em; text-transform: uppercase;
      box-shadow: 0 1px 2px rgba(40,28,14,.25); transition: transform .15s, opacity .2s; }
    #sheet .cutout::before { content: ""; width: 13px; height: 13px; border-radius: 50%; border: 1.5px dashed currentColor; }
    #sheet .cutout:active { transform: scale(.96); }
    #sheet .savepng { margin: -4px 0 16px 12px; border: 0; background: none; padding: 6px 2px; cursor: pointer; font: 400 12px/1 "Zen Kaku Gothic New", sans-serif;
      color: #34507c; text-decoration: underline; text-underline-offset: 2px; } #sheet .savepng[hidden] { display: none; } #sheet .cutout[hidden] { display: none; } #sheet .cutout.busy { opacity: .5; pointer-events: none; }
    #sheet.drop .paper { box-shadow: inset 0 0 0 3px rgba(46,106,209,.55); }
    #sheet .stgrid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 14px 8px; align-items: center; justify-items: center; padding: 4px 2px 20px; }
    #sheet .st { position: relative; width: 100%; height: 92px; display: flex; align-items: center; justify-content: center; }
    #sheet .st img { max-width: 100%; max-height: 100%; cursor: grab; touch-action: none;   /* the scrolling body would otherwise claim a finger peel as a pan */
      filter: drop-shadow(0 0 .6px rgba(58,44,30,.55)) drop-shadow(0 1.5px 2px rgba(20,10,0,.22)); }   /* kiss-cut line + a little lift */
    #sheet .st button { position: absolute; top: -4px; right: 0; width: 20px; height: 20px; border-radius: 50%; border: 0; cursor: pointer;
      background: #2e2a25; color: #fbf8f1; font: 400 13px/20px system-ui; opacity: 0; transition: opacity .15s; }
    #sheet .st:hover button { opacity: .85; }
    #sheet .st.ghost img { cursor: default; pointer-events: none; opacity: .5; filter: grayscale(1) brightness(2.4) contrast(.55) drop-shadow(0 0 .6px rgba(60,45,25,.45)); }
    #sheet .st.new img { animation: land .6s cubic-bezier(.2,.8,.2,1); }
    /* the notebook makes room for the open sheet (notebook.js fit() works out how much) */
    /* phone held upright: the sheet comes up from the bottom, tabs along its top edge */
    body.narrow #sheet { top: auto; bottom: 0; left: 0; right: 0; width: auto; height: 46vh; transform: translateY(calc(100% - 10px)); }
    body.narrow #sheet.open { transform: translateY(0); }
    body.narrow #sheet .paper { border-radius: 6px 6px 0 0; }
    body.narrow #sheet .tabs { left: 10px; right: 10px; top: -36px; bottom: auto; width: auto; height: 46px; flex-direction: row; align-items: flex-start;
      overflow-x: auto; overflow-y: hidden; scrollbar-width: none; touch-action: pan-x; }   /* names stay readable: the strip scrolls sideways */
    body.narrow #sheet .tabs::-webkit-scrollbar { display: none; }
    body.narrow #sheet .tab { flex: none; max-width: 150px; min-height: 0; height: 40px; width: auto; border-radius: 7px 7px 0 0; flex-direction: row; padding: 0 10px; }
    body.narrow #sheet .tab:not(.on) { transform: translateY(6px); }
    body.narrow #sheet .tab span, body.narrow #sheet .tab b { writing-mode: horizontal-tb; transform: none; padding-right: 2px; }
    body.narrow #sheet .tab b { margin: 0 0 0 4px; }
    body.narrow #sheet .tab.add { flex: 0 0 40px; transform: translateY(10px); }
    body.narrow #sheet .stgrid { grid-template-columns: repeat(4, 1fr); }
    body.narrow #hint { bottom: 52px; }
    #flatlayNotice { position: fixed; left: 50%; top: 18px; transform: translateX(-50%); z-index: 9; background: #fbf8f1; color: #2e2a25; padding: 10px 18px;
      border-radius: 3px; font: 400 13px/1.4 "Zen Kaku Gothic New", sans-serif; letter-spacing: .04em; box-shadow: 0 2px 6px rgba(10,5,0,.35); transition: opacity .4s; max-width: 90vw; text-align: center; }
    @keyframes land { from { transform: translateY(-30px) scale(1.15) rotate(-8deg); opacity: 0; } }`;
  document.head.appendChild(css);

  const sheet = document.createElement("aside"); sheet.id = "sheet";
  sheet.innerHTML = `<div class="pile"></div><div class="paper"></div><button class="close" title="put the sheets back">close</button><div class="tabs" id="stTabs"></div>
    <div class="body"><h3 id="stTitle" title="double-click to rename"></h3><p class="note" id="stNote"></p><button class="cutout" id="stCut" hidden>cut out from a photo</button><button class="savepng" id="stSave" hidden>save as PNGs</button><div class="stgrid" id="stGrid"></div></div>`;
  document.body.appendChild(sheet);
  const $ = id => sheet.querySelector("#" + id);
  const tabsEl = $("stTabs"), grid = $("stGrid"), note = $("stNote"), title = $("stTitle"), cutBtn = $("stCut"), saveBtn = $("stSave");
  saveBtn.addEventListener("click", () => window.FlatlayExport?.run("stickers", saveBtn.getBoundingClientRect().toJSON()));
  for (const ev of ["pointerdown", "pointerup"]) sheet.addEventListener(ev, e => e.stopPropagation());   // the sheet never turns pages
  sheet.querySelector(".close").onclick = () => setOpen(false);
  sheet.addEventListener("keydown", e => e.stopPropagation());                                         // typing a name never flips pages

  // the first sheets were made in the louder brand-kit colours: show them in the quieter paper-store set
  const REFINE = { "#db3a26": "#c4472f", "#f4c430": "#d6a93a", "#2e6ad1": "#34507c", "#d9c4a0": "#ddd0b6", "#5d8b3d": "#7f8b57" };
  let sheets = [], stickers = [], active = null, seen = new Set(), first = true, adding = false, closeT = 0, lastAdd = 0;
  // the stack on the desk
  const stack = document.createElement("div"); stack.id = "stack"; stack.title = "sticker sheets";
  stack.innerHTML = `<div class="s" style="--r:-10deg;--x:-14px;--y:10px;--sh:.08"></div><div class="s" style="--r:7deg;--x:12px;--y:4px;--sh:.045"></div>
    <div class="s" style="--r:-2deg;--x:0px;--y:-4px"><div class="grid6"></div><div class="lab">stickers</div></div>`;
  document.body.appendChild(stack);
  for (const ev of ["pointerdown", "pointerup"]) stack.addEventListener(ev, e => e.stopPropagation());
  stack.addEventListener("click", () => setOpen(true));
  const setOpen = on => { if (on !== sheet.classList.contains("open")) window.FlatlaySound?.slide(); sheet.classList.toggle("open", on); document.body.classList.toggle("sheet-open", on); window.notebook?.fit?.(); };
  const isOpen = () => sheet.classList.contains("open");
  const onSheet = (s, id) => (s.sheetId || "default") === id;

  async function choose(id, open = true) {
    active = id; await FlatlayDB.setMeta("activeSheet", id);   // new punches land here
    if (open) setOpen(true);
    draw();
  }
  async function load() {
    if (!hasStore) {
      tabsEl.innerHTML = `<div class="tab on" style="background:#db3a26"><span>stickers</span></div>`;
      title.textContent = "sticker sheet"; note.textContent = "open the notebook from the Flatlay extension to see your stickers here.";
      tabsEl.firstChild.onclick = () => setOpen(!isOpen()); return;
    }
    try {
      [sheets, stickers] = await Promise.all([FlatlayDB.sheets(), FlatlayDB.allStickers()]);
      const saved = await FlatlayDB.getMeta("activeSheet");
      if (!active) active = sheets.some(s => s.id === saved) ? saved : sheets[0].id;
      if (!sheets.some(s => s.id === active)) active = sheets[0].id;
    } catch (err) { note.textContent = "couldn't read your sticker sheets: " + err; return; }
    draw();
  }

  // one sheet in the pile for every other sticker sheet (up to six), seeded so the pile never jumps
  function drawPile() {
    const pile = sheet.querySelector(".pile"), n = Math.min(6, Math.max(2, sheets.length - 1 + 1));
    let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    pile.innerHTML = Array.from({ length: n }, (_, i) => {
      const k = n - i;   // deeper sheets peek out further
      return `<div style="--dx:${(-k * 5 - r() * 6).toFixed(1)}px;--dy:${((r() - .5) * 18).toFixed(1)}px;--r:${((r() - .5) * 7).toFixed(2)}deg;--sh:${(.03 + k * .018).toFixed(3)}"></div>`;
    }).join("");
  }
  function draw() {
    drawPile();
    // the top sheet of the desk stack shows a few real stickers from the open sheet
    stack.querySelector(".grid6").innerHTML = stickers.filter(s => onSheet(s, active) && !s.ghost).slice(0, 6).map(s => `<img src="${s.dataUrl}" alt="">`).join("");
    tabsEl.innerHTML = "";
    for (const sh of sheets) {
      const n = stickers.filter(s => onSheet(s, sh.id) && !s.ghost).length;
      const t = document.createElement("div"); t.className = "tab" + (sh.id === active ? " on" : ""); const bg = sh.color; t.style.background = bg;   // the handmade palette, as cut
      { const n = parseInt((bg || "#ffffff").slice(1), 16); t.style.setProperty("--tc", (.299 * (n >> 16) + .587 * ((n >> 8) & 255) + .114 * (n & 255)) / 255 < .55 ? "#fbf8f1" : "#2e2a25"); }
      const label = document.createElement("span"); label.textContent = sh.name; t.appendChild(label);
      if (n) { const b = document.createElement("b"); b.textContent = n; t.appendChild(b); }
      t.title = sh.name + " · double-click to rename";
      // closing waits a beat, so the first click of a double-click (rename) doesn't slide the sheet shut and open again
      let held = false;   // a long-press rename ends in a click: that click mustn't also close the sheet
      t.onclick = () => { if (held) { held = false; return; } clearTimeout(closeT); if (sh.id === active && isOpen()) closeT = setTimeout(() => setOpen(false), 260); else choose(sh.id); };
      t.ondblclick = async () => { clearTimeout(closeT); await choose(sh.id); rename(); };
      let lp = 0; t.onpointerdown = () => { held = false; lp = setTimeout(async () => { held = true; clearTimeout(closeT); title.setAttribute("contenteditable", "true"); title.focus(); await choose(sh.id); rename(); }, 550); };
      t.onpointerup = t.onpointerleave = t.onpointercancel = () => clearTimeout(lp);
      if (sh.id === active && sheets.length > 1) {
        const del = document.createElement("i"); del.className = "tdel"; del.textContent = "×"; del.title = "delete this sheet (its stickers move to the next one)";
        del.onclick = e => {
          e.stopPropagation(); clearTimeout(closeT);
          if (t.classList.contains("armed")) return deleteSheet(sh.id);
          t.classList.add("armed"); label.textContent = "delete?"; del.title = "click again to delete";
          setTimeout(() => { if (t.isConnected && t.classList.contains("armed")) { t.classList.remove("armed"); label.textContent = sh.name; } }, 3000);
        };
        t.appendChild(del);
      }
      tabsEl.appendChild(t);
    }
    const add = document.createElement("div"); add.className = "tab add"; add.title = "new sticker sheet"; add.innerHTML = "<span>+</span>";
    add.onclick = async () => {
      if (adding || performance.now() - lastAdd < 450) return; adding = true; lastAdd = performance.now();   // a double-click makes one sheet, not two
      title.setAttribute("contenteditable", "true"); title.focus();   // focus inside the tap so iOS raises the keyboard; rename() takes over once the sheet exists
      try { const s = await FlatlayDB.addSheet("new sheet"); sheets.push(s); await choose(s.id); rename(true); } finally { adding = false; }
    };
    tabsEl.appendChild(add);

    const sh = sheets.find(s => s.id === active);
    if (title.getAttribute("contenteditable") !== "true") title.textContent = sh ? sh.name : "";
    const list = stickers.filter(s => onSheet(s, active)), live = list.filter(s => !s.ghost);
    const web = inExtension;   // in Chrome the punch works on any page; everywhere else it's photos
    note.textContent = web ? (live.length ? "new cut-outs land here · control+s on any page" : "empty sheet. press control+s on any page and loop something; it lands here.")
      : live.length ? "new cut-outs land here · drag one onto a page" : "empty sheet. loop something in a photo and it lands here.";
    cutBtn.hidden = false; saveBtn.hidden = !live.length;
    grid.innerHTML = "";
    for (const s of list) {
      const cell = document.createElement("div"); cell.className = "st" + (s.ghost ? " ghost" : "") + (!first && !seen.has(s.id) && !s.ghost ? " new" : "");
      const img = new Image(); img.src = s.dataUrl; img.alt = s.sourceTitle || "sticker"; img.title = (s.sourceTitle ? s.sourceTitle + " · " : "") + "drag onto a page"; img.dataset.id = s.id; img.draggable = false;
      img.style.transform = `rotate(${((s.createdAt % 9) - 4) * 1.2}deg)`;
      const x = document.createElement("button"); x.textContent = "×"; x.title = "remove from sheet";
      x.onclick = async () => { await FlatlayDB.removeSticker(s.id); (inExtension && chrome.runtime.sendMessage({ kind: "stickers-changed" })); stickers = stickers.filter(t => t.id !== s.id); draw(); };
      cell.append(img, x); grid.appendChild(cell);
    }
    seen = new Set(stickers.map(s => s.id)); first = false;
  }

  // delete a sheet: nothing is lost, its stickers move onto the next sheet
  async function deleteSheet(id) {
    if (sheets.length < 2) return;
    const i = sheets.findIndex(s => s.id === id), target = sheets[i + 1] || sheets[i - 1];
    for (const s of stickers.filter(s => onSheet(s, id))) { s.sheetId = target.id; await FlatlayDB.putSticker(s); }
    await FlatlayDB.removeSheet(id); sheets = sheets.filter(s => s.id !== id);
    window.FlatlaySound?.free();
    await choose(target.id);
  }
  // rename: edit the title in place; enter saves, esc cancels, the tab follows
  function rename(selectAll) {
    const sh = sheets.find(s => s.id === active); if (!sh) return;
    title.setAttribute("contenteditable", "true"); title.focus();
    const r = document.createRange(); r.selectNodeContents(title); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    if (!selectAll) sel.collapseToEnd();
    const done = async save => {
      title.removeEventListener("keydown", key); title.removeEventListener("blur", blur);
      title.setAttribute("contenteditable", "false");
      const name = Array.from(title.textContent.trim()).slice(0, 40).join("");   // by character, so an emoji is never cut in half
      if (save && name) { sh.name = name; await FlatlayDB.putSheet(sh); }
      draw();
    };
    const key = e => { if (e.key === "Enter") { e.preventDefault(); done(true); } if (e.key === "Escape") done(false); };
    const blur = () => done(true);
    title.addEventListener("keydown", key); title.addEventListener("blur", blur);
  }
  title.ondblclick = () => rename();
  let titlePt = "mouse"; title.addEventListener("pointerdown", e => { titlePt = e.pointerType; });
  title.addEventListener("click", () => { if (titlePt !== "mouse" && title.getAttribute("contenteditable") !== "true") rename(); });   // no double-click on a touch screen

  // for the page layer: peel a sticker off its sheet, or put one back on the open sheet
  // a cut-out (transparent PNG) becomes a sticker: a cream die-cut rim, then onto the open sheet
  async function dieCut(src) {
    let img = new Image(); img.src = src; await img.decode();
    let w = img.naturalWidth, h = img.naturalHeight;
    if (Math.max(w, h) < 200) {   // tiny cut-outs: upscale smoothly first so the rim isn't stair-stepped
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
  async function addCutouts(list, meta = {}) {
    if (!list?.length) return 0;
    if (!active) await load();
    for (const [i, src] of list.entries()) {
      const cut = meta.rim === false ? await (async () => { const im = new Image(); im.src = src; await im.decode(); return { dataUrl: src, w: im.naturalWidth, h: im.naturalHeight }; })() : await dieCut(src);
      await FlatlayDB.putSticker({ id: crypto.randomUUID(), ...cut, sheetId: active, sourceTitle: meta.title || "", sourceUrl: "", createdAt: Date.now() + i });
    }
    await load();
    if (meta.open !== false) { setOpen(true); window.FlatlaySound?.press?.(); }
    return list.length;
  }
  // a photo to cut from: the iPad app's picker (Photos, Camera, Paste, Files), or a file input anywhere else
  function pickPhoto(anchor) {
    if (window.FlatlayApp?.pickPhoto) return window.FlatlayApp.pickPhoto({ rect: anchor }).then(r => r?.photo || null).catch(() => null);
    return new Promise(res => {
      const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*";
      inp.onchange = () => { const f = inp.files?.[0]; if (!f) return res(null); const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => res(null); fr.readAsDataURL(f); };
      inp.addEventListener("cancel", () => res(null));
      inp.click();
    });
  }
  // loop stickers out of a photo (lasso.js), as many as you like; they land on this sheet
  async function lassoFrom(photo) {
    if (!photo || !window.FlatlayLasso) return;
    setOpen(false);
    const n = await window.FlatlayLasso.start(photo, { pick: () => pickPhoto(null) });
    if (n) setOpen(true);
  }
  cutBtn.addEventListener("click", async () => {
    cutBtn.classList.add("busy");
    try { await lassoFrom(await pickPhoto(cutBtn.getBoundingClientRect().toJSON())); }
    catch (err) { console.warn("[flatlay] cut-out failed", err); notice("couldn't open that photo. try another one."); }
    finally { cutBtn.classList.remove("busy"); }
  });
  // drop an image on the sheet (from Photos or Safari beside the notebook): it opens under the lasso
  sheet.addEventListener("dragover", e => { if ([...(e.dataTransfer?.items || [])].some(i => i.type.startsWith("image/"))) { e.preventDefault(); sheet.classList.add("drop"); } });
  sheet.addEventListener("dragleave", () => sheet.classList.remove("drop"));
  sheet.addEventListener("drop", async e => {
    sheet.classList.remove("drop");
    const files = [...(e.dataTransfer?.files || [])].filter(f => f.type.startsWith("image/")); if (!files.length || !hasStore) return;
    e.preventDefault();
    const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = () => r(null); fr.readAsDataURL(files[0]); });
    await lassoFrom(url);
  });

  window.FlatlaySheets = {
    addCutouts,
    sticker: id => stickers.find(s => s.id === id),
    activeSheet: () => active,
    setOpen,
    // peeling leaves its kiss-cut shape on the backing; putting it back fills the shape again
    async peel(id) { const s = stickers.find(t => t.id === id); if (!s) return; s.ghost = true; await FlatlayDB.putSticker(s); (inExtension && chrome.runtime.sendMessage({ kind: "stickers-changed" })); draw(); },
    async putBack(sticker) {
      const s = { ...sticker, sheetId: active, ghost: false }, i = stickers.findIndex(t => t.id === s.id);
      i >= 0 && stickers[i].sheetId === active ? stickers.splice(i, 1, s) : (i >= 0 && stickers.splice(i, 1), stickers.unshift(s));
      await FlatlayDB.putSticker(s); (inExtension && chrome.runtime.sendMessage({ kind: "stickers-changed" })); draw();
    },
  };

  if (inExtension) {
    new BroadcastChannel("flatlay").onmessage = async e => {
      if (e.data?.kind === "notice") return notice(e.data.text);
      if (e.data?.kind !== "sticker-added") return;
      await load();
      if (e.data.sheetId) { active = e.data.sheetId; draw(); }
      setOpen(true);   // a new sticker slides its sheet out
    };
    document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
  }
  // a short note at the top of the desk (e.g. why the punch couldn't start)
  function notice(text) {
    document.getElementById("flatlayNotice")?.remove();
    const n = document.createElement("div"); n.id = "flatlayNotice"; n.textContent = text; document.body.appendChild(n);
    setTimeout(() => { n.style.opacity = 0; setTimeout(() => n.remove(), 450); }, 4200);
  }
  const NOTICES = { cantpunch: "chrome doesn't let extensions cut from that page. try control+s on a regular website." };
  const nq = new URLSearchParams(location.search).get("notice");
  if (NOTICES[nq]) { notice(NOTICES[nq]); history.replaceState(null, "", location.pathname); }
  load();
})();
