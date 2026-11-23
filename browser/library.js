// Home and the library.
// Home is the desk with the notebook you used last lying closed on it: a greeting, its name, and what you can do next
// (open it, start a new one, go to the library). It shows whenever the book is closed on its front cover.
// While a book is open, its name sits small in the top-left corner; tap it for the library.
// The library is a shelf of every notebook as a little closed book: tap to open, ⋯ for rename, cover, duplicate, export, delete.
(() => {
  const B = window.FlatlayBooks; if (!B || !window.notebook) return;
  const COVERS = window.FlatlaySettings?.covers || [{ id: "tomato", c: "#db3a26", name: "tomato" }];
  const coverOf = id => COVERS.find(c => c.id === id) || COVERS[0];
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const nameOf = b => b?.name?.trim() || "untitled";
  const lum = hex => { const n = parseInt(hex.slice(1), 16); return (.299 * (n >> 16) + .587 * ((n >> 8) & 255) + .114 * (n & 255)) / 255; };
  const ago = t => {
    const d = Math.floor((Date.now() - t) / 864e5);
    return d <= 0 ? "today" : d === 1 ? "yesterday" : d < 7 ? d + " days ago" : d < 30 ? Math.round(d / 7) + (d < 11 ? " week ago" : " weeks ago") : new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  };

  const css = document.createElement("style");
  css.textContent = `
    #home { position: fixed; left: 28px; top: 24px; z-index: 8; color: #2e2a25; transition: opacity .35s, transform .45s cubic-bezier(.3,.7,.2,1); }
    #home.off { opacity: 0; transform: translateY(-6px); pointer-events: none; }
    #home .hi { font: 500 10.5px/1 "Zen Kaku Gothic New", sans-serif; letter-spacing: .18em; text-transform: uppercase; color: rgba(46,42,37,.55); }
    #home h1 { margin: 8px 0 4px; font: 600 30px/1.05 "Shippori Mincho", serif; letter-spacing: .02em; max-width: 360px; overflow-wrap: anywhere; }
    #home h1.untitled { color: rgba(46,42,37,.45); font-style: italic; }
    #home h1 { cursor: text; outline: none; border-radius: 3px; }
    #home h1[contenteditable] { background: rgba(244,196,48,.22); box-shadow: 0 0 0 2px rgba(244,196,48,.55); color: #2e2a25; font-style: normal; padding: 0 4px; margin-left: -4px; }
    #home .meta { font: 400 12px/1.4 "Zen Kaku Gothic New", sans-serif; color: rgba(46,42,37,.6); }
    #home .acts { display: flex; gap: 8px; margin-top: 16px; flex-wrap: wrap; }
    .lib-btn { border: 0; cursor: pointer; padding: 9px 15px; border-radius: 99px; font: 500 10.5px/1 "Zen Kaku Gothic New", sans-serif; letter-spacing: .14em; text-transform: uppercase;
      background: rgba(250,246,236,.92); color: #3a2c1e; box-shadow: 0 1px 2px rgba(40,28,14,.22), 0 6px 14px rgba(40,28,14,.12); transition: transform .15s; }
    .lib-btn:active { transform: scale(.96); }
    .lib-btn.dark { background: #2e2a25; color: #fbf8f1; }
    #bookName { position: fixed; left: 18px; top: 14px; z-index: 8; border: 0; background: none; cursor: pointer; padding: 6px 8px; max-width: 260px;
      font: 500 10.5px/1.2 "Zen Kaku Gothic New", sans-serif; letter-spacing: .16em; text-transform: uppercase; color: rgba(46,42,37,.5);
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis; transition: opacity .35s; }
    #bookName::before { content: "\\2039\\00a0\\00a0"; }
    #bookName.off { opacity: 0; pointer-events: none; }
    /* on the desk (not notebook view) the desk is full of things: home is a little index card lying on the mat beside the book */
    #home.card { width: 170px; box-sizing: border-box; padding: 15px 15px 13px; background: #fbf8f1 url(assets/fiber.png) 0 0 / 260px; background-blend-mode: multiply;
      border-radius: 2px; box-shadow: 0 1px 2px rgba(40,26,12,.25), 0 8px 18px rgba(40,26,12,.18); transform: rotate(-1.5deg); }
    #home.card.off { transform: rotate(-1.5deg) translateY(-6px); }
    #home.card .hi { font: 600 19px/1 Caveat, cursive; letter-spacing: 0; text-transform: none; color: #db3a26; }
    #home.card h1 { margin: 6px 0 3px; font-size: 21px; }
    #home.card .acts { flex-direction: column; align-items: stretch; gap: 6px; margin-top: 12px; }
    #home.card .lib-btn { box-shadow: none; text-align: left; } #home.card .lib-btn:not(.dark) { background: rgba(46,42,37,.07); }
    body.narrow #home { left: 18px; top: 16px; } body.narrow #home h1 { font-size: 24px; } body.narrow #home .meta { display: none; }

    #library { position: fixed; inset: 0; z-index: 35; overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain;
      background: #e3d8c4 url(assets/fiber.png) 0 0 / 512px; background-blend-mode: multiply; color: #2e2a25;
      opacity: 0; pointer-events: none; transition: opacity .35s; }
    #library.open { opacity: 1; pointer-events: auto; }
    #library header { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; gap: 12px; padding: 26px 34px 18px;
      background: linear-gradient(#e3d8c4 70%, rgba(227,216,196,0)); }
    #library h2 { margin: 0; font: 600 28px/1 "Shippori Mincho", serif; letter-spacing: .02em; }
    #library h2 small { margin-left: 10px; font: 500 10.5px/1 "Zen Kaku Gothic New", sans-serif; letter-spacing: .16em; text-transform: uppercase; color: rgba(46,42,37,.5); }
    #library header .sp { flex: 1; }
    #library .shelf { display: grid; grid-template-columns: repeat(auto-fill, minmax(168px, 1fr)); gap: 34px 26px; padding: 8px 34px 60px; }
    .lbk { position: relative; display: flex; flex-direction: column; align-items: center; transform: translateY(8px); opacity: 0; animation: lbkIn .45s cubic-bezier(.3,.7,.2,1) forwards; }
    @keyframes lbkIn { to { transform: none; opacity: 1; } }
    .lbk .cv { position: relative; width: 150px; height: 205px; border-radius: 2px 5px 5px 2px; cursor: pointer; overflow: hidden;
      background: var(--c) url(assets/cloth_gray.jpg) 0 0 / 260px; background-blend-mode: multiply;
      box-shadow: 0 1px 1px rgba(30,18,6,.25), 0 10px 22px rgba(40,26,12,.28), inset 0 0 0 .5px rgba(0,0,0,.12); transition: transform .2s; }
    .lbk .cv:active { transform: scale(.97); }
    .lbk .cv::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 14px; background: linear-gradient(90deg, rgba(0,0,0,.2), rgba(255,255,255,.08) 55%, rgba(0,0,0,.12)); }
    .lbk .cv::after { content: ""; position: absolute; right: 0; top: 2px; bottom: 2px; width: 3px; background: repeating-linear-gradient(180deg, #f3ecdc 0 1px, #d9cfbb 1px 2px); opacity: .0; }
    .lbk .t, .lbk .b { position: absolute; left: 14px; right: 6px; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding: 0 4px; }
    .lbk .t { top: 74px; font: 400 15px/1.15 "Caprasimo", "Cooper Black", serif; color: #f6f3ec; text-shadow: 0 -.6px 0 rgba(28,10,4,.45), 0 .5px 0 rgba(255,236,224,.25); }
    .lbk .b { top: 176px; font: 500 7px/1 "Zen Kaku Gothic New", sans-serif; letter-spacing: .22em; text-transform: lowercase; color: #f6f3ec; opacity: .9; }
    .lbk.light .t, .lbk.light .b { color: rgba(46,42,37,.78); text-shadow: 0 .6px 0 rgba(255,255,255,.4); }
    .lbk .nm { margin-top: 12px; max-width: 160px; font: 600 15px/1.2 "Shippori Mincho", serif; text-align: center; overflow-wrap: anywhere; }
    .lbk .nm.untitled { color: rgba(46,42,37,.45); font-style: italic; font-weight: 400; }
    .lbk .mt { margin-top: 3px; font: 400 11px/1.4 "Zen Kaku Gothic New", sans-serif; color: rgba(46,42,37,.55); }
    .lbk .now { position: absolute; top: -9px; left: 50%; transform: translateX(-50%) rotate(-2deg); z-index: 2; padding: 4px 9px; background: #fffcf3; border-radius: 2px;
      font: 600 15px/1 Caveat, cursive; color: #db3a26; box-shadow: 0 1px 3px rgba(40,25,10,.2); }
    .lbk .more { position: absolute; top: 172px; right: calc(50% - 75px - 14px); width: 30px; height: 30px; border-radius: 50%; border: 0; cursor: pointer;
      background: #fbf8f1; color: #3a2c1e; font: 700 15px/30px system-ui; letter-spacing: .05em; box-shadow: 0 1px 3px rgba(40,26,12,.3); }
    .lbk.new .cv { background: none; box-shadow: none; border: 1.5px dashed rgba(46,42,37,.35); display: flex; align-items: center; justify-content: center; }
    .lbk.new .cv::before { display: none; }
    .lbk.new .plus { font: 300 42px/1 "Zen Kaku Gothic New", sans-serif; color: rgba(46,42,37,.45); }
    .lbk.new input { width: 120px; border: 0; border-bottom: 1.5px solid rgba(46,42,37,.4); background: none; outline: none; text-align: center;
      font: 600 16px/1.3 "Shippori Mincho", serif; color: #2e2a25; padding: 4px 0; }
    #libMenu { position: fixed; z-index: 36; width: 240px; padding: 14px; background: #fbf8f1; color: #2e2a25; border-radius: 3px;
      box-shadow: 0 2px 4px rgba(40,26,12,.18), 0 14px 34px rgba(40,26,12,.28); display: none; }
    #libMenu.open { display: block; }
    #libMenu .row { display: flex; gap: 8px; flex-wrap: wrap; margin: 4px 0 10px; }
    #libMenu .sw { width: 26px; height: 26px; border-radius: 50%; border: 0; cursor: pointer; background: var(--c); box-shadow: inset 0 0 0 1px rgba(0,0,0,.12); }
    #libMenu .sw.on { box-shadow: 0 0 0 2px #fbf8f1, 0 0 0 3.5px #2e2a25; }
    #libMenu .lbl { margin: 4px 0 2px; font: 500 10px/1 "Zen Kaku Gothic New", sans-serif; letter-spacing: .16em; text-transform: uppercase; color: rgba(46,42,37,.5); }
    #libMenu button.it { display: block; width: 100%; text-align: left; border: 0; background: none; cursor: pointer; padding: 9px 6px; border-radius: 6px;
      font: 400 14px/1.2 "Zen Kaku Gothic New", sans-serif; color: #2e2a25; }
    #libMenu button.it:active { background: rgba(46,42,37,.08); }
    #libMenu button.it.danger { color: #b8432c; } #libMenu button.it.armed { background: #db3a26; color: #fffcf3; }
    #libMenu input { width: 100%; box-sizing: border-box; border: 0; border-bottom: 1.5px solid rgba(46,42,37,.35); background: none; outline: none;
      font: 600 17px/1.3 "Shippori Mincho", serif; color: #2e2a25; padding: 4px 2px; margin-bottom: 8px; }
    #libMenu hr { border: 0; height: 1px; background: rgba(46,42,37,.12); margin: 6px 0; }`;
  document.head.appendChild(css);

  // ---------- home ----------
  const home = document.createElement("div"); home.id = "home"; home.className = "off";
  const tag = document.createElement("button"); tag.id = "bookName"; tag.className = "off"; tag.title = "all notebooks";
  document.body.append(home, tag);
  for (const el of [home, tag]) for (const ev of ["pointerdown", "pointerup"]) el.addEventListener(ev, e => e.stopPropagation());
  const greeting = () => { const h = new Date().getHours(); return h < 5 ? "good night" : h < 12 ? "good morning" : h < 17 ? "good afternoon" : h < 22 ? "good evening" : "good night"; };
  function drawHome() {
    const b = B.get(B.current()), n = B.list().length;
    home.innerHTML = `<div class="hi">${greeting()}</div><h1 class="${b?.name?.trim() ? "" : "untitled"}" title="tap to name it">${esc(b?.name?.trim() ? b.name : "name this notebook")}</h1>
      <div class="meta">${b?.pages || 20} pages${n > 1 ? ` · one of ${n} notebooks` : ""}</div>
      <div class="acts"><button class="lib-btn dark" data-a="open">open</button><button class="lib-btn" data-a="new">new notebook</button><button class="lib-btn" data-a="library">library${n > 1 ? " · " + n : ""}</button></div>`;
    tag.textContent = nameOf(b); tag.setAttribute("aria-label", nameOf(b) + ", all notebooks");
  }
  // tap the name to write one (the same as writing on the cover)
  home.addEventListener("click", e => {
    const h = e.target.closest("h1"); if (!h || h.hasAttribute("contenteditable")) return;
    const b = B.get(B.current());
    h.textContent = b?.name || ""; h.classList.remove("untitled"); h.setAttribute("contenteditable", "plaintext-only"); h.focus();   // inside the tap: the iPad keyboard rises
    const done = async save => {
      h.removeEventListener("keydown", key); h.removeEventListener("blur", blur); h.removeAttribute("contenteditable");
      const name = Array.from(h.textContent.trim()).slice(0, 24).join("");
      if (save && name !== (b?.name || "")) { B.update(B.current(), { name }); await window.FlatlaySettings?.set?.({ coverTitle: name }); }
      drawHome();
    };
    const key = ev => { ev.stopPropagation(); if (ev.key === "Enter") { ev.preventDefault(); h.blur(); } if (ev.key === "Escape") { h.removeEventListener("blur", blur); done(false); } };
    const blur = () => done(true);
    h.addEventListener("keydown", key); h.addEventListener("blur", blur);
  });
  home.addEventListener("click", e => {
    const a = e.target.closest("button")?.dataset.a;
    if (a === "open") window.notebook.next();
    else if (a === "new") newCard();   // focuses its name field inside this tap, so the iPad keyboard comes up
    else if (a === "library") show();
  });
  tag.addEventListener("click", () => show());
  function syncHome(s = window.notebook.spread()) {
    const closedFront = s === 0, lib = isOpen();
    const homeOff = !closedFront || lib || !!window.FlatlayLasso?.open, tagOff = closedFront || lib;
    home.classList.toggle("off", homeOff); tag.classList.toggle("off", tagOff);
    home.inert = homeOff; tag.inert = tagOff;   // hidden means gone: no taps, no VoiceOver
    placeHome();
  }
  // notebook view: top-left. Desk view: a card on the mat, just left of the closed cover, clear of the tray and the envelope
  function placeHome() {
    const deskView = !document.body.classList.contains("view-notebook") && !document.body.classList.contains("narrow");
    home.classList.toggle("card", deskView);
    const cover = document.getElementById("coverR")?.getBoundingClientRect();
    if (!deskView) {   // top-left, never running under the closed cover
      home.style.left = home.style.top = "";
      home.style.maxWidth = cover?.width ? Math.max(160, Math.round(cover.left - 28 - 24)) + "px" : "";
      return;
    }
    home.style.maxWidth = "";
    if (!cover?.width) return;
    const clear = Math.max(0, ...["#tray .cell", "#envObj"].flatMap(q => [...document.querySelectorAll(q)]).map(e => e.getBoundingClientRect()).filter(r => r.width && r.top < cover.bottom && r.bottom > cover.top + 40).map(r => r.right));
    const left = Math.max(clear + 14, cover.left - 170 - 26), top = cover.top + cover.height * .28;
    home.style.left = Math.round(left) + "px"; home.style.top = Math.round(Math.max(16, Math.min(innerHeight - home.offsetHeight - 16, top))) + "px";
  }
  addEventListener("resize", () => requestAnimationFrame(placeHome));
  const prevShown = window.onSpreadShown;
  window.onSpreadShown = s => { prevShown && prevShown(s); syncHome(s); };

  // ---------- the library ----------
  const lib = document.createElement("div"); lib.id = "library";
  lib.innerHTML = `<header><h2>your notebooks<small></small></h2><span class="sp"></span><button class="lib-btn dark" data-a="new">new notebook</button><button class="lib-btn" data-a="close">close</button></header><div class="shelf"></div>`;
  const menu = document.createElement("div"); menu.id = "libMenu";
  document.body.append(lib, menu);
  for (const el of [lib, menu]) for (const ev of ["pointerdown", "pointerup", "keydown"]) el.addEventListener(ev, e => e.stopPropagation());
  const shelf = lib.querySelector(".shelf");
  const isOpen = () => lib.classList.contains("open");
  lib.inert = true;
  function show() { draw(); lib.inert = false; lib.classList.add("open"); lib.scrollTop = 0; syncHome(); window.FlatlaySound?.slide?.(); }
  function hide() { closeMenu(); lib.classList.remove("open"); lib.inert = true; syncHome(); }
  lib.querySelector("header").addEventListener("click", e => {
    const a = e.target.closest("button")?.dataset.a;
    if (a === "close") hide(); else if (a === "new") newCard();
  });
  addEventListener("keydown", e => { if (e.key === "Escape" && isOpen()) { if (menu.classList.contains("open")) closeMenu(); else hide(); } });

  function bookEl(b, i) {
    const c = coverOf(b.cover), el = document.createElement("div");
    el.className = "lbk" + (lum(c.c) > .72 ? " light" : ""); el.style.animationDelay = Math.min(i, 12) * 35 + "ms"; el.dataset.id = b.id;
    el.innerHTML = `${b.id === B.current() ? `<span class="now">open now</span>` : ""}
      <div class="cv" style="--c:${c.c}"><div class="t">${esc(b.name || "")}</div><div class="b">${esc(b.bottom || "")}</div></div>
      <button class="more" title="more">···</button>
      <div class="nm ${b.name?.trim() ? "" : "untitled"}">${esc(nameOf(b))}</div><div class="mt">${b.pages} pages · ${ago(b.openedAt || b.createdAt)}</div>`;
    el.querySelector(".cv").onclick = () => b.id === B.current() ? (hide(), window.notebook.spread() === 0 && setTimeout(() => window.notebook.next(), 300)) : B.open(b.id, { spread: undefined });
    el.querySelector(".more").onclick = e => { e.stopPropagation(); openMenu(b, e.currentTarget.getBoundingClientRect()); };
    return el;
  }
  function draw() {
    const list = B.list().sort((a, b) => (b.id === B.current()) - (a.id === B.current()));   // the open one leads
    lib.querySelector("h2 small").textContent = list.length === 1 ? "1 notebook" : list.length + " notebooks";
    shelf.innerHTML = "";
    list.forEach((b, i) => shelf.appendChild(bookEl(b, i)));
    drawHome();
  }
  // a new notebook: name it on the shelf, then it opens on the desk
  function newCard() {
    if (!isOpen()) show();
    shelf.querySelector(".lbk.new")?.remove();
    const el = document.createElement("div"); el.className = "lbk new"; el.style.animationDelay = "0ms";
    el.innerHTML = `<div class="cv"><span class="plus">+</span></div><input placeholder="name it" maxlength="24" enterkeyhint="done"><div class="mt">press return to start</div>`;
    shelf.prepend(el);
    const input = el.querySelector("input"); input.focus();   // inside the tap: the keyboard comes up on iPad
    let made = false;
    const make = async () => { if (made) return; made = true; const b = await B.create({ name: input.value.trim() }); B.open(b.id, { spread: 0 }); };
    input.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); make(); } if (e.key === "Escape") el.remove(); });
    el.querySelector(".cv").onclick = make;
    input.addEventListener("blur", () => setTimeout(() => { if (!made && !input.value.trim() && el.isConnected && document.activeElement !== input) el.remove(); }, 150));
  }

  // ---------- one notebook's menu ----------
  let menuFor = null;
  function openMenu(b, r) {
    menuFor = b;
    menu.innerHTML = `<input value="${esc(b.name || "")}" placeholder="untitled" maxlength="24" enterkeyhint="done">
      <div class="lbl">cover</div><div class="row">${COVERS.map(c => `<button class="sw ${c.id === (b.cover || "tomato") ? "on" : ""}" style="--c:${c.c}" data-cover="${c.id}" title="${c.name}"></button>`).join("")}</div>
      <hr><button class="it" data-a="pdf">export as PDF</button><button class="it" data-a="images">export pages as images</button>
      <button class="it" data-a="dup">duplicate</button><hr><button class="it danger" data-a="del">delete notebook</button>`;
    menu.classList.add("open");
    const w = 240, h = menu.offsetHeight;
    menu.style.left = Math.round(Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - w / 2))) + "px";
    menu.style.top = Math.round(r.bottom + 8 + h > innerHeight - 12 ? Math.max(12, r.top - h - 8) : r.bottom + 8) + "px";
    const input = menu.querySelector("input");
    input.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); input.blur(); } });
    input.addEventListener("change", () => rename(b, input.value.trim()));
  }
  function closeMenu() { if (menu.classList.contains("open")) { const i = menu.querySelector("input"); if (i && menuFor && i.value.trim() !== (menuFor.name || "")) rename(menuFor, i.value.trim()); } menu.classList.remove("open"); menuFor = null; }
  lib.addEventListener("pointerdown", e => { if (menu.classList.contains("open") && !e.target.closest(".more")) closeMenu(); });
  async function patchBook(b, patch) {   // the open notebook goes through its settings; any other straight into its stored settings
    if (b.id === B.current() && window.FlatlaySettings?.set) await window.FlatlaySettings.set(patch);
    else { const k = B.settingsKey(b.id), st = await FlatlayDB.getMeta(k) || {}; await FlatlayDB.setMeta(k, { ...st, ...patch }); }
  }
  async function rename(b, name) {
    if (name === (b.name || "")) return;
    B.update(b.id, { name }); await patchBook(b, { coverTitle: name }); draw();
  }
  menu.addEventListener("click", async e => {
    const btn = e.target.closest("button"), b = menuFor; if (!btn || !b) return;
    if (btn.dataset.cover) {
      B.update(b.id, { cover: btn.dataset.cover }); await patchBook(b, { cover: btn.dataset.cover });
      menu.querySelectorAll(".sw").forEach(s => s.classList.toggle("on", s === btn)); draw(); return;
    }
    const a = btn.dataset.a;
    if (a === "pdf" || a === "images") { const r = btn.getBoundingClientRect().toJSON(); closeMenu(); window.FlatlayExport?.run(a, r, b.id); }
    else if (a === "dup") { closeMenu(); await B.duplicate(b.id); draw(); }
    else if (a === "del") {
      if (!btn.classList.contains("armed")) { btn.classList.add("armed"); btn.textContent = `delete “${nameOf(b)}” and everything in it?`; return; }
      menu.classList.remove("open"); menuFor = null;
      await B.remove(b.id); window.FlatlaySound?.free?.(); draw();
    }
  });

  window.FlatlayLibrary = { show, hide, newNotebook: newCard, get open() { return isOpen(); } };
  drawHome(); syncHome();
  // the home fades in with the rest of the desk; a quick look again when the lasso closes
  new MutationObserver(() => syncHome()).observe(document.body, { childList: true, attributes: true, attributeFilter: ["class"] });
  setTimeout(placeHome, 700);   // once the desk has laid itself out
})();
