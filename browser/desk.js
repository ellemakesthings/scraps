// The desk tray: things lying on the desk beside the notebook.
//  - a pen in a wooden tray: pick it up to add text boxes to the pages, put it back to stop
//  - a photo-print envelope: opens the prints folder (photos.js)
//  - a little notebook card: opens settings
(() => {
  const css = document.createElement("style");
  css.textContent = `
    /* one hinoki tray, the same height as the book, mirroring the sticker sheet on the other side */
    #tray .cap { display: none; }   /* objects, not labelled UI */
    #tray { position: fixed; left: 24px; top: 50%; transform: translateY(-50%) rotate(-.7deg); z-index: 4; width: 124px; height: var(--bookH, 640px);
      padding: 9px; display: flex; flex-direction: column; gap: 8px; border-radius: 10px;
      background: linear-gradient(90deg, rgba(255,255,255,.22), transparent 18%, transparent 82%, rgba(90,60,25,.10)), #ead9b9 url(assets/desk_gray.jpg) 0 0 / 520px;
      background-blend-mode: normal, multiply;
      box-shadow: 1px 2px 2px rgba(20,10,0,.45), 7px 12px 26px rgba(20,10,0,.28), inset 0 1px 0 rgba(255,255,255,.45), inset 0 -1px 0 rgba(90,60,25,.2);
      transition: opacity .3s; }
    body.narrow #tray { top: 8px; left: 50%; transform: translateX(-50%); flex-direction: row; width: 372px; height: 124px; zoom: .5; }
    body.photos-open:not(.narrow) #tray { opacity: 0; pointer-events: none; }
    #tray .cell { position: relative; flex: 1; border-radius: 6px; cursor: pointer; display: flex; align-items: center; justify-content: center;
      background: #dcc8a4 url(assets/desk_gray.jpg) 37px 90px / 520px; background-blend-mode: multiply;
      box-shadow: inset 0 2px 5px rgba(90,60,25,.38), inset 0 -1px 0 rgba(255,255,255,.4); transition: box-shadow .2s; }
    #tray .cell:hover { box-shadow: inset 0 2px 5px rgba(90,60,25,.3), inset 0 -1px 0 rgba(255,255,255,.4), inset 0 0 0 999px rgba(255,255,255,.06); }
    #tray .tray-pen { flex: 2.1; } #tray .tray-photos { flex: 1.25; } #tray .tray-settings { flex: .8; }
    /* brushed stainless tray, like a desk tin */
    body.tray-steel #tray { border-radius: 62px; padding: 14px 11px; background: linear-gradient(90deg, rgba(255,255,255,.35), transparent 22%, transparent 78%, rgba(0,0,0,.12)),
        repeating-linear-gradient(0deg, rgba(255,255,255,.10) 0 1px, rgba(0,0,0,.07) 1px 2px, rgba(255,255,255,.04) 2px 4px),
        linear-gradient(90deg, rgba(255,255,255,0) 30%, rgba(255,255,255,.35) 46%, rgba(255,255,255,0) 60%),
        linear-gradient(180deg, #cfd2d5, #9fa4a9 35%, #c4c8cc 62%, #8f959b 100%);
      box-shadow: 1px 2px 2px rgba(10,10,10,.45), 7px 12px 26px rgba(10,5,0,.3), inset 0 1px 0 rgba(255,255,255,.7), inset 0 -1px 0 rgba(0,0,0,.18), inset 0 0 0 3px rgba(255,255,255,.18); }
    body.tray-steel #tray .cell { border-radius: 10px; } body.tray-steel #tray .cell:first-child { border-radius: 52px 52px 10px 10px; } body.tray-steel #tray .cell:last-child { border-radius: 10px 10px 52px 52px; }
    body.tray-steel #tray .cell { background: repeating-linear-gradient(0deg, rgba(255,255,255,.08) 0 1px, rgba(0,0,0,.06) 1px 2px),
        linear-gradient(90deg, rgba(0,0,0,.10), rgba(255,255,255,.22) 40%, rgba(255,255,255,.05) 70%, rgba(0,0,0,.12)), linear-gradient(180deg, #a8adb2, #c3c7cb 55%, #d0d3d6);
      box-shadow: inset 0 3px 7px rgba(10,12,16,.45), inset 0 -1px 0 rgba(255,255,255,.55); }
    body.tray-steel #tray .cap { color: rgba(40,42,46,.55); }
    #tray .cap { position: absolute; left: 0; right: 0; bottom: 7px; text-align: center; font: 500 8.5px/1 "Zen Kaku Gothic New", sans-serif;
      letter-spacing: .26em; text-transform: uppercase; color: rgba(70,50,25,.55); pointer-events: none; }

    /* the pen (pens.js draws it), sized against the book, lying in its slot */
    .pen { position: absolute; left: 50%; top: 47%; width: calc(318px * var(--scale, 1)); height: calc(31px * var(--scale, 1)); pointer-events: none;
      transform: translate(-50%, -50%) rotate(-90deg); filter: drop-shadow(-2.1px .8px 1.5px rgba(20,10,0,.32)) drop-shadow(-12.7px 5.7px 12px rgba(20,10,0,.2)); }
    .pen svg { display: block; width: 100%; height: 100%; overflow: visible; }
    .pen.held { position: fixed; left: 0; top: 0; z-index: 40; transform-origin: 0 50%;
      filter: drop-shadow(6px 16px 10px rgba(20,10,0,.32)) drop-shadow(1px 3px 2px rgba(20,10,0,.3)); }
    .tray-pen.empty .pen:not(.held) { display: none; }
    body.tool-pen.mouse #stage { cursor: none; }
    body.tool-pen .tray-pen { box-shadow: inset 0 2px 5px rgba(90,60,25,.38), inset 0 0 0 1.5px rgba(52,80,124,.6); }

    /* a kraft envelope of prints standing in its compartment */
    .tray-photos .env { position: absolute; left: 50%; top: 50%; width: 84px; height: 104px; margin: -58px 0 0 -42px; border-radius: 2px;
      background: #cbb289 url(assets/paper_grain.jpg) 0 0 / 300px; background-blend-mode: multiply; box-shadow: 0 1px 1px rgba(20,10,0,.4), 0 3px 8px rgba(20,10,0,.22); overflow: hidden; }
    .tray-photos .env::before { content: ""; position: absolute; left: 0; right: 0; top: 0; height: 34px; background: linear-gradient(170deg, rgba(255,255,255,.14), rgba(80,55,20,.12));
      clip-path: polygon(0 0, 100% 0, 100% 35%, 50% 100%, 0 35%); }
    .tray-photos .lab { position: absolute; left: 10px; right: 10px; bottom: 13px; padding: 6px 0 5px; background: #fbf8f1; text-align: center;
      font: 600 11.5px/1 "Shippori Mincho", serif; letter-spacing: .12em; color: #2e2a25; box-shadow: 0 .5px 1px rgba(20,10,0,.25); }
    .tray-photos .lab small { display: block; margin-top: 3px; font: 500 7.5px/1 "Zen Kaku Gothic New", sans-serif; letter-spacing: .22em; color: #c4472f; }
    .tray-photos .peek { position: absolute; left: 50%; top: 50%; width: 62px; height: 46px; margin: -70px 0 0 -31px; background: #fff center / cover;
      box-shadow: 0 0 0 3px #fff, 0 1px 3px rgba(20,10,0,.3); }

    /* the notebook card (settings): a little swatch of the cover cloth */
    .tray-settings .card { width: 74px; height: 50px; margin-top: -10px; background: #fbf8f1; border-radius: 2px; box-shadow: 0 1px 1px rgba(20,10,0,.35), 0 3px 7px rgba(20,10,0,.18);
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; }
    .tray-settings b { font: 600 11.5px/1 "Shippori Mincho", serif; letter-spacing: .1em; color: #2e2a25; }
    /* photographed objects: a real steel tray (its round ends stay round however tall it is), envelope and card */
    body.tray-steel #tray { background: none; box-shadow: none; border-radius: 0; border: 0 solid transparent; padding: 40px 16px;
      border-image: url(assets/obj/tray.png) 118 0 118 0 fill / 64px 0 64px 0 stretch;
      filter: drop-shadow(1px 2px 1.5px rgba(20,10,0,.35)) drop-shadow(8px 14px 16px rgba(20,10,0,.24)); }
    body.tray-steel #tray .cell, body.tray-steel #tray .cell:hover { background: none; box-shadow: none; }
    .tray-photos .env { background: url(assets/obj/envelope.png) center / contain no-repeat; box-shadow: none; overflow: visible;
      filter: drop-shadow(.36px .43px .5px rgba(20,10,0,.3)) drop-shadow(.85px 2.8px 3px rgba(20,10,0,.14)); }   /* --sh-flat, in the envelope's turned + doubled frame */
    .tray-photos .env::before { display: none; }
    .tray-photos .lab { left: 13px; right: 13px; bottom: 15px; font: 700 18px/1 "Caveat", cursive; letter-spacing: .02em; color: #db3a26; background: #fffcf3 url(assets/fiber.png) 0 0 / 200px; background-blend-mode: multiply; transform: rotate(-3deg); }
    .tray-photos .lab small { display: none; }
    .tray-settings b { font: 700 17px/1 "Caveat", cursive; letter-spacing: .02em; color: #db3a26; }
    .tray-settings .card { background: url(assets/obj/card.png) center / 100% 100%; box-shadow: none;
      filter: drop-shadow(1px 1.5px 1px rgba(20,10,0,.3)) drop-shadow(3px 5px 6px rgba(20,10,0,.15)); }
    .pen img { display: block; width: 100%; height: 100%; object-fit: contain; object-position: left center; -webkit-user-drag: none; }
    /* trayless: the objects lie straight on the desk, each at its own slight angle */
    #tray, body.tray-steel #tray { background: none; border: 0; border-image: none; box-shadow: none; filter: none; padding: 0; gap: 34px; }
    #tray .cell, body.tray-steel #tray .cell, #tray .cell:hover { background: none; box-shadow: none; }
    #tray .tray-settings { display: none; }   /* settings now open from the glasses */
    /* pen and pencil lie side by side; click one to pick it, again to put it down. They never follow the cursor. */
    #tray .pen { pointer-events: auto; cursor: pointer; transition: transform .25s cubic-bezier(.3,.7,.2,1), filter .25s; }
    #tray .pen[data-tool="pen"] { left: calc(50% - 22px); } #tray .pencil { left: calc(50% + 24px); width: calc(300px * var(--scale, 1)); height: calc(16px * var(--scale, 1)); }
    body.tool-pen #tray .pen[data-tool="pen"], body.tool-pencil #tray .pencil { transform: translate(-50%, -50%) rotate(-90deg) scale(1.04) translateY(-3px);
      filter: drop-shadow(-3.5px 1.6px 2.5px rgba(20,10,0,.3)) drop-shadow(-20px 9px 16px rgba(20,10,0,.24)); }
    body.tool-pen #book .page, body.tool-pen #book .sheet { cursor: text; }
    body.tool-pencil #book, body.tool-pencil #book * { cursor: crosshair !important; }
    #tray .tray-pen, body.tool-pen .tray-pen { box-shadow: none !important; }
    #tray .tray-pen { transform: translate(-2px, -10px) rotate(-6deg); } #tray .tray-photos { transform: translateX(10px) rotate(-8deg); } #tray .tray-settings { transform: translateX(-6px) rotate(6deg); }   /* set down, not lined up */
    /* real desk-object sizes: a photo-counter envelope is a good handful, the notebook card a proper card */
    #tray { width: 170px; left: 22px; }
    #tray .tray-photos { flex: 1.6; } #tray .tray-settings { flex: .9; }
    #tray { width: 210px; }
    #tray .tray-photos { flex: 2; }
    .tray-photos .env { width: 196px; height: 252px; margin: -118px 0 0 -98px; }
    .tray-photos .lab { left: 30px; right: 30px; bottom: 34px; font-size: 32px; padding: 9px 0 8px; }
    /* the prints themselves, tucked in the pocket: a few real ones standing up out of the top, a little fanned */
    .tray-photos .peeks { position: absolute; left: 50%; top: 50%; width: 0; height: 0; }
    .tray-photos .peeks i { position: absolute; width: 150px; height: 112px; left: -75px; top: -88px; background: #fff center / cover; transform: rotate(var(--r)) translate(var(--x), var(--y));
      box-shadow: 0 0 0 5px #fdfcf8, 0 1px 3px rgba(20,10,0,.3), 0 4px 8px rgba(20,10,0,.12); }
    .tray-settings .card { width: 118px; height: 80px; margin-top: 0; gap: 9px; }
    .tray-settings b { font-size: 25px; } .tray-settings span.sw { width: 54px; height: 12px; }
    /* notebook view: the desk things tuck into a slim column at the edge */
    body.view-notebook #tray { zoom: .6; left: 10px; }
    body.view-notebook.photos-open #tray { opacity: 0; }
    /* the prints sit inside: between the back of the envelope and its front pocket, only their tops showing */
    .tray-photos .env.front { background-image: url(assets/obj/envelope_front.png); filter: none; }
    .tray-photos .lab { display: none; }
    #envObj { position: fixed; left: -158px; top: 72%; width: 196px; height: 252px; margin: -126px 0 0 0; z-index: 4; cursor: pointer;
      transform: rotate(-14deg) scale(2); transform-origin: 20% 50%; transition: opacity .35s, transform .35s; }
    #envObj:hover { transform: rotate(-13deg) scale(2.03); }
    body.photos-open #envObj { opacity: 0; pointer-events: none; }
    #tray { top: 30%; }
    /* notebook view: the desk things are put away; only the edge tabs remain */
    body.view-notebook #tray, body.view-notebook #envObj, body.view-notebook #stack, body.view-notebook #props, body.view-notebook #props-under { opacity: 0; pointer-events: none; }
    #props, #props-under { transition: opacity .35s; }
    #edgeTabs { display: none; }
    body.view-notebook #edgeTabs, body.narrow #edgeTabs { display: block; }
    /* phone: no room for a desk, so the tools live on the edge tabs */
    body.narrow #envObj, body.narrow #tray, body.narrow #props, body.narrow #matStage { display: none; }
    body.narrow #viewToggle { display: none; } body.narrow #sheet:not(.open) { transform: translateY(110%); }
    body.narrow:not(.photos-open) #photos .close { display: none; }
    /* touch screens can't hover: the delete × on an open tab is always showing */
    @media (hover: none) { #sheet .tab.on .tdel, #photos .ptab.on .tdel { opacity: 1; } }
    #edgeTabs .et { position: fixed; top: 50%; transform: translateY(-50%); display: flex; flex-direction: column; gap: 8px; z-index: 9; }
    #edgeTabs .et.l { left: 0; } #edgeTabs .et.r { right: 0; }
    #edgeTabs button { width: 36px; min-height: 104px; border: 0; cursor: pointer; background: var(--c) url(assets/paper_grain.jpg) 0 0 / 400px; background-blend-mode: multiply;
      font: 700 18px/1 "Caveat", cursive; color: var(--tc, #3a2c1e); writing-mode: vertical-rl; transition: transform .2s; }
    #edgeTabs .l button { border-radius: 0 7px 7px 0; box-shadow: 1px 1px 3px rgba(10,5,0,.3), inset 6px 0 6px -4px rgba(0,0,0,.15); transform: translateX(-5px); }
    #edgeTabs .r button { border-radius: 7px 0 0 7px; box-shadow: -1px 1px 3px rgba(10,5,0,.3), inset -6px 0 6px -4px rgba(0,0,0,.15); transform: translateX(5px) rotate(180deg); }
    #edgeTabs .l button:hover { transform: translateX(0); } #edgeTabs .r button:hover { transform: translateX(0) rotate(180deg); }
    body.tool-pencil #edgeTabs [data-t=pencil] { transform: translateX(0); box-shadow: 1px 1px 3px rgba(10,5,0,.3), inset 0 0 0 2px rgba(255,252,243,.6); }
    body.tool-pen #edgeTabs [data-t=pen] { transform: translateX(0); box-shadow: 1px 1px 3px rgba(10,5,0,.3), inset 0 0 0 2px rgba(255,252,243,.6); }
    body.sheet-open #edgeTabs .r, body.photos-open #edgeTabs .l { opacity: 0; pointer-events: none; }
    .tray-settings span.sw { width: 34px; height: 8px; border-radius: 2px; background: var(--cloth) url(assets/cloth_gray.jpg) 0 0 / 200px; background-blend-mode: multiply; }`;
  document.head.appendChild(css);

  const tray = document.createElement("div"); tray.id = "tray";
  tray.innerHTML = `<div class="cell tray-pen"><div class="pen" data-tool="pen" title="pen: click a page to write"></div><div class="pen pencil" data-tool="pencil" title="pencil: drag on a page to draw"><img src="assets/pens/pencil.png" alt="" draggable="false"></div><span class="cap">pen</span></div>
    <div class="cell tray-photos" title="photo prints"><div class="env"></div><div class="peeks"></div><div class="env front"></div><span class="cap">prints</span></div>
    <div class="cell tray-settings" title="notebook settings"><div class="card"><b>notebook</b><span class="sw"></span></div><span class="cap">settings</span></div>`;
  document.body.appendChild(tray);
  for (const ev of ["pointerdown", "pointerup"]) tray.addEventListener(ev, e => e.stopPropagation());
  // the prints envelope lies on its own: twice the size, angled, hanging half off the desk
  const env = tray.querySelector(".tray-photos"); env.id = "envObj"; document.body.appendChild(env);
  for (const ev of ["pointerdown", "pointerup"]) env.addEventListener(ev, e => e.stopPropagation());
  // notebook view: no desk, just index tabs at the screen edges for the tools
  const edge = document.createElement("div"); edge.id = "edgeTabs";
  edge.innerHTML = `<div class="et l"><button data-t="prints" style="--c:#d9c4a0">prints</button><button data-t="pen" style="--c:#2e6ad1;--tc:#fffcf3">pen</button><button data-t="pencil" style="--c:#db3a26;--tc:#fffcf3">pencil</button></div>
    <div class="et r"><button data-t="stickers" style="--c:#db3a26;--tc:#fffcf3">stickers</button><button data-t="settings" style="--c:#f4c430">settings</button></div>`;
  document.body.appendChild(edge);
  for (const ev of ["pointerdown", "pointerup"]) edge.addEventListener(ev, e => e.stopPropagation());
  edge.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.t === "prints") window.FlatlayPhotos?.toggle();
    if (b.dataset.t === "pen" || b.dataset.t === "pencil") setTool(tool === b.dataset.t ? null : b.dataset.t);
    if (b.dataset.t === "stickers") window.FlatlaySheets?.setOpen(!document.getElementById("sheet").classList.contains("open"));
    if (b.dataset.t === "settings") window.FlatlaySettings?.toggle(b.getBoundingClientRect());
  });
  const penTray = tray.querySelector(".tray-pen"), pen = tray.querySelector('.pen[data-tool="pen"]');

  // two tools that stay where they lie: the pen writes text boxes, the pencil draws. The picked one lifts a little.
  let tool = null;
  function setTool(t) {
    if (t === tool) return;
    tool = t;
    document.body.classList.toggle("tool-pen", t === "pen"); document.body.classList.toggle("tool-pencil", t === "pencil");
    if (t) window.FlatlaySound?.pick?.();
    window.dispatchEvent(new CustomEvent("flatlay:tool", { detail: t }));
  }
  addEventListener("pointermove", e => { document.body.classList.toggle("mouse", e.pointerType === "mouse"); document.body.classList.toggle("touch", e.pointerType !== "mouse"); }, { capture: true, passive: true });
  addEventListener("pointerdown", e => { document.body.classList.toggle("mouse", e.pointerType === "mouse"); document.body.classList.toggle("touch", e.pointerType !== "mouse"); }, true);

  penTray.addEventListener("click", e => {
    const t = e.target.closest?.("[data-tool]")?.dataset.tool; if (!t) return;
    setTool(tool === t ? null : t);
  });
  tray.querySelector(".tray-settings").addEventListener("click", e => window.FlatlaySettings?.toggle(e.currentTarget.getBoundingClientRect()));
  env.addEventListener("click", () => window.FlatlayPhotos?.toggle());
  // put the pen down: Escape, or a press on the bare desk
  addEventListener("keydown", e => { if (e.key === "Escape" && tool && !document.activeElement?.isContentEditable) setTool(null); });
  addEventListener("pointerdown", e => {
    if (!tool || e.target.closest?.("#book, #sheet, #tray, #photos, #settings, .tb-bar, #inkUndo, #edgeTabs")) return;
    setTool(null);
  }, true);

  // which pen lies in the tray (settings)
  let penId = null;
  function setPen(id) { if (id === penId || !window.FlatlayPens) return; penId = id; pen.innerHTML = FlatlayPens.svg(id); }
  setPen(window.FlatlaySettings?.get?.().pen || "gel");
  window.FlatlayDesk = { setPen, get tool() { return tool; }, setTool, peek: urls => {   // up to three real prints in the envelope
    const list = (Array.isArray(urls) ? urls : [urls]).filter(Boolean).slice(0, 3), F = [[-7, -14, 6], [4, 10, -2], [-1, -2, 12]];
    env.querySelector(".peeks").innerHTML = list.map((u, i) => `<i style="background-image:url('${u}');--r:${F[i][0]}deg;--x:${F[i][1]}px;--y:${F[i][2]}px"></i>`).reverse().join("");
  } };
})();
