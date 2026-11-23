// Photo prints: an envelope on the desk, like a pack from the photo counter.
// Add photos and they come back as prints (a thin white border); drag a print onto a page to stick it in.
// A print on a page behaves like a sticker (peel, move, rotate, resize); × puts it back in the envelope.
(() => {
  const hasDB = typeof FlatlayDB !== "undefined" && typeof indexedDB !== "undefined";   // the store works in Chrome, Safari and the iPad app
  const css = document.createElement("style");
  css.textContent = `
    #photos { position: fixed; left: 0; top: 50%; width: 330px; height: var(--bookH, min(80vh, 700px)); z-index: 8; transform: translate(calc(-100% - 44px), -50%);
      transition: transform .55s cubic-bezier(.2,.8,.2,1); touch-action: none; }
    body.photos-open #photos { transform: translate(0, -50%); }
    #photos .folder { position: absolute; inset: 0; border-radius: 0 4px 4px 0; background: #cbb289 url(assets/paper_grain.jpg) 0 0 / 500px; background-blend-mode: multiply;
      box-shadow: 1px 2px 2px rgba(10,5,0,.5), 6px 10px 22px rgba(10,5,0,.35); }
    #photos .folder::before { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 34%; border-top: 1px solid rgba(80,55,20,.25);
      background: linear-gradient(rgba(255,255,255,.08), rgba(80,55,20,.10)); border-radius: 0 0 4px 0; }   /* the folder's front pocket */
    #photos .inner { position: absolute; inset: 22px 20px 20px 24px; display: flex; flex-direction: column; }
    #photos h3 { margin: 0; font: 600 24px/1 "Shippori Mincho", serif; letter-spacing: .08em; color: #2e2a25; display: flex; align-items: baseline; gap: 10px; }
    #photos h3 small { font: 500 9.5px/1 "Zen Kaku Gothic New", sans-serif; letter-spacing: .24em; color: #c4472f; }
    #photos .note { margin: 8px 0 14px; font: 400 12px/1.5 "Zen Kaku Gothic New", sans-serif; color: rgba(46,42,37,.7); }
    #photos .add { align-self: flex-start; margin-bottom: 14px; border: 0; cursor: pointer; padding: 8px 14px; border-radius: 99px; background: #2e2a25; color: #fbf8f1;
      font: 500 12px/1 "Zen Kaku Gothic New", sans-serif; letter-spacing: .1em; }
    #photos .add:hover { background: #45403a; }
    #photos .prgrid { flex: 1; overflow: auto; display: grid; grid-template-columns: 1fr 1fr; gap: 16px 12px; align-content: start; padding: 4px 4px 16px; }
    #photos .pr { position: relative; display: flex; align-items: center; justify-content: center; height: 118px; }
    #photos .pr img { max-width: 100%; max-height: 100%; cursor: grab; touch-action: none; -webkit-user-drag: none;
      box-shadow: 0 .5px 1px rgba(20,10,0,.35), 0 3px 6px rgba(20,10,0,.2); }
    #photos .pr button { position: absolute; top: -6px; right: 0; width: 20px; height: 20px; border-radius: 50%; border: 0; background: #2e2a25; color: #fbf8f1;
      font: 400 13px/20px system-ui; cursor: pointer; opacity: 0; transition: opacity .15s; }
    #photos .pr:hover button { opacity: .85; }
    #photos .pr.new img { animation: develop .9s cubic-bezier(.2,.8,.2,1); }
    @keyframes develop { from { opacity: 0; transform: translateY(-24px) rotate(-6deg); filter: brightness(1.6) saturate(.2); } }
    #photos .close { position: absolute; left: 22px; top: -30px; width: 84px; height: 32px; border-radius: 7px 7px 0 0; border: 0; cursor: pointer; z-index: 2;
      background: #cbb289 url(assets/paper_grain.jpg) 0 0 / 300px; background-blend-mode: multiply; box-shadow: 1px -2px 3px rgba(10,5,0,.25);
      font: 700 19px/1 "Caveat", cursive; color: #db3a26; }
    /* photo groups: index tabs on the folder's right edge, mirroring the sticker sheets */
    #photos .ptabs { position: absolute; right: -34px; top: 26px; bottom: 26px; width: 40px; display: flex; flex-direction: column; gap: 6px; }
    #photos .ptab { position: relative; flex: 0 1 108px; min-height: 52px; width: 40px; border-radius: 0 7px 7px 0; cursor: pointer; display: flex; flex-direction: column;
      align-items: center; justify-content: center; padding: 6px 0; overflow: hidden; transition: transform .2s, filter .2s;
      box-shadow: 1px 1px 2px rgba(10,5,0,.35), inset 6px 0 6px -4px rgba(0,0,0,.18); }
    #photos .ptab::after { content: ""; position: absolute; inset: 0; mix-blend-mode: multiply; opacity: .3; background: url(assets/paper_grain.jpg) 0 0 / 500px; pointer-events: none; }
    #photos .ptab span, #photos .ptab b { writing-mode: vertical-rl; white-space: nowrap; font: 700 18px/1 "Caveat", cursive; color: var(--tc, #2e2a25); }
    #photos .ptab span { min-height: 0; overflow: hidden; text-overflow: ellipsis; flex: 0 1 auto; }
    #photos .ptab b { flex: none; opacity: .7; margin-top: 4px; }
    #photos .ptab.on { padding-bottom: 26px; }
    #photos .ptab:not(.on) { transform: translateX(-6px); filter: brightness(.94); }
    #photos .ptab:hover { transform: translateX(0); }
    #photos .ptab.add { flex: 0 0 40px; min-height: 40px; background: #ddd0b6; transform: translateX(-10px); padding: 0; }
    #photos .ptab.add span { writing-mode: horizontal-tb; font: 400 22px/1 "Shippori Mincho", serif; }
    #photos .ptab .tdel { position: absolute; bottom: 4px; left: 50%; width: 18px; height: 18px; margin-left: -9px; border-radius: 50%; background: rgba(46,42,37,.75); color: #fbf8f1;
      font: 400 13px/18px system-ui; text-align: center; font-style: normal; opacity: 0; transition: opacity .15s; z-index: 1; }
    #photos .ptab.on:hover .tdel, #photos .ptab.armed .tdel { opacity: 1; }
    #photos .ptab.armed { filter: saturate(.4) brightness(.85); } #photos .ptab.armed .tdel { background: #db3a26; }
    #photos h3 .gname { outline: none; border-radius: 3px; cursor: text; }
    #photos h3 .gname[contenteditable="true"] { background: rgba(244,196,48,.25); box-shadow: 0 0 0 2px rgba(244,196,48,.6); padding: 0 4px; }
    body.narrow #photos .ptabs { display: none; }
    body.narrow #photos { top: auto; bottom: 0; left: 0; right: 0; width: auto; height: 46vh; transform: translateY(105%); }
    body.narrow.photos-open #photos { transform: translateY(0); }
    body.narrow #photos .close { left: auto; right: 14px; }
    body.narrow #photos .prgrid { grid-template-columns: repeat(3, 1fr); }`;
  document.head.appendChild(css);

  const panel = document.createElement("aside"); panel.id = "photos";
  panel.innerHTML = `<div class="folder"></div><button class="close">close</button>
    <div class="ptabs"></div>
    <div class="inner"><h3><span class="gname" title="double-click to rename">prints</span> <small>PHOTO</small></h3><p class="note"></p>
    <button class="add">add photos</button><input type="file" accept="image/*" multiple hidden><div class="prgrid"></div></div>`;
  document.body.appendChild(panel);
  for (const ev of ["pointerdown", "pointerup", "keydown"]) panel.addEventListener(ev, e => e.stopPropagation());
  const grid = panel.querySelector(".prgrid"), note = panel.querySelector(".note"), input = panel.querySelector("input");

  let photos = [], seen = new Set(), first = true;
  // groups of prints, like sticker sheets: [{ id, name, color }], kept with the active one in the store's meta
  const GCOL = ["#d9c4a0", "#db3a26", "#f4c430", "#2e6ad1", "#fffcf3"];
  let groups = [{ id: "default", name: "prints", color: GCOL[0] }], active = "default";
  const inGroup = (p, id = active) => (p.groupId || "default") === id;
  const saveGroups = () => { if (hasDB) { FlatlayDB.setMeta("photoGroups", groups); FlatlayDB.setMeta("activePhotoGroup", active); } };
  const tabsEl = panel.querySelector(".ptabs"), gname = panel.querySelector(".gname");
  const setOpen = on => {
    if (on !== document.body.classList.contains("photos-open")) window.FlatlaySound?.slide();
    document.body.classList.toggle("photos-open", on);
    if (on && document.body.classList.contains("narrow")) window.FlatlaySheets?.setOpen(false);   // one drawer at a time on a phone
    window.notebook?.fit?.();
  };
  const isOpen = () => document.body.classList.contains("photos-open");
  panel.querySelector(".close").onclick = () => setOpen(false);
  panel.querySelector(".add").onclick = () => input.click();

  async function load() {
    if (!hasDB) { note.textContent = "open the notebook from the Flatlay extension to keep prints."; return draw(); }
    try {
      photos = await FlatlayDB.allPhotos();
      const g = await FlatlayDB.getMeta("photoGroups"), a = await FlatlayDB.getMeta("activePhotoGroup");
      if (g?.length) groups = g; if (groups.some(x => x.id === a)) active = a;
    } catch (err) { note.textContent = "couldn't open the envelope: " + err; return; }
    draw();
  }
  function drawTabs() {
    tabsEl.innerHTML = "";
    for (const g of groups) {
      const n = photos.filter(p => inGroup(p, g.id)).length;
      const t = document.createElement("div"); t.className = "ptab" + (g.id === active ? " on" : ""); t.style.background = g.color;
      { const c = parseInt(g.color.slice(1), 16); t.style.setProperty("--tc", (.299 * (c >> 16) + .587 * ((c >> 8) & 255) + .114 * (c & 255)) / 255 < .55 ? "#fbf8f1" : "#2e2a25"); }
      const label = document.createElement("span"); label.textContent = g.name; t.appendChild(label);
      if (n) { const b = document.createElement("b"); b.textContent = n; t.appendChild(b); }
      t.title = g.name + " · double-click to rename";
      t.onclick = () => { if (g.id !== active) { active = g.id; saveGroups(); draw(); } };
      t.ondblclick = () => { active = g.id; draw(); rename(); };
      let lp = 0; t.onpointerdown = () => { lp = setTimeout(() => { active = g.id; draw(); rename(); }, 550); };
      t.onpointerup = t.onpointerleave = t.onpointercancel = () => clearTimeout(lp);
      if (g.id === active && groups.length > 1) {
        const del = document.createElement("i"); del.className = "tdel"; del.textContent = "×"; del.title = "delete this group (its prints move to the next one)";
        del.onclick = e => {
          e.stopPropagation();
          if (t.classList.contains("armed")) return deleteGroup(g.id);
          t.classList.add("armed"); label.textContent = "delete?";
          setTimeout(() => { if (t.isConnected && t.classList.contains("armed")) { t.classList.remove("armed"); label.textContent = g.name; } }, 3000);
        };
        t.appendChild(del);
      }
      tabsEl.appendChild(t);
    }
    const add = document.createElement("div"); add.className = "ptab add"; add.title = "new group of prints"; add.innerHTML = "<span>+</span>";
    add.onclick = () => {
      if (performance.now() - lastAdd < 450) return; lastAdd = performance.now();   // a double-click makes one group
      const g = { id: crypto.randomUUID(), name: "new group", color: GCOL[groups.length % GCOL.length] };
      groups.push(g); active = g.id; saveGroups(); draw(); rename(true);
    };
    tabsEl.appendChild(add);
  }
  let lastAdd = 0;
  async function deleteGroup(id) {   // nothing is lost: its prints move to the next group
    if (groups.length < 2) return;
    const i = groups.findIndex(g => g.id === id), target = groups[i + 1] || groups[i - 1];
    for (const p of photos.filter(p => inGroup(p, id))) { p.groupId = target.id; if (hasDB) await FlatlayDB.putPhoto(p); }
    groups = groups.filter(g => g.id !== id); active = target.id; saveGroups(); window.FlatlaySound?.free(); draw();
  }
  function rename(selectAll) {
    const g = groups.find(x => x.id === active); if (!g) return;
    gname.setAttribute("contenteditable", "true"); gname.focus();
    const r = document.createRange(); r.selectNodeContents(gname); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); if (!selectAll) sel.collapseToEnd();
    const done = save => {
      gname.removeEventListener("keydown", key); gname.removeEventListener("blur", blur); gname.setAttribute("contenteditable", "false");
      const name = Array.from(gname.textContent.trim()).slice(0, 40).join("");
      if (save && name) { g.name = name; saveGroups(); }
      draw();
    };
    const key = e => { if (e.key === "Enter") { e.preventDefault(); done(true); } if (e.key === "Escape") done(false); };
    const blur = () => done(true);
    gname.addEventListener("keydown", key); gname.addEventListener("blur", blur);
  }
  gname.ondblclick = () => rename();
  let gnamePt = "mouse"; gname.addEventListener("pointerdown", e => { gnamePt = e.pointerType; });
  gname.addEventListener("click", () => { if (gnamePt !== "mouse" && gname.getAttribute("contenteditable") !== "true") rename(); });   // no double-click on a touch screen
  function draw() {
    drawTabs();
    const g = groups.find(x => x.id === active);
    if (gname.getAttribute("contenteditable") !== "true") gname.textContent = g ? g.name : "prints";
    const list = photos.filter(p => inGroup(p));
    if (hasDB) note.textContent = list.length ? "drag a print onto a page" : "empty. add photos and they come back as prints.";
    grid.innerHTML = "";
    for (const p of list) {
      const cell = document.createElement("div"); cell.className = "pr" + (!first && !seen.has(p.id) ? " new" : "");
      const img = new Image(); img.src = p.dataUrl; img.dataset.id = p.id; img.draggable = false;
      img.style.transform = `rotate(${((p.createdAt % 7) - 3) * .9}deg)`;
      const x = document.createElement("button"); x.textContent = "×"; x.title = "throw this print away";
      x.onclick = async () => { photos = photos.filter(q => q.id !== p.id); draw(); try { await FlatlayDB.removePhoto(p.id); } catch (_) {} };
      cell.append(img, x); grid.appendChild(cell);
    }
    seen = new Set(photos.map(p => p.id)); first = false;
    window.FlatlayDesk?.peek(list.slice(0, 3).map(p => p.dataUrl));
  }

  // develop a print: scale down, add a thin white border, a hint of paper warmth
  async function develop(file) {
    const bmp = await createImageBitmap(file);
    const MAX = 1400, k = Math.min(1, MAX / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
    const b = Math.round(Math.min(w, h) * .045), c = document.createElement("canvas"); c.width = w + 2 * b; c.height = h + 2 * b;
    const g = c.getContext("2d"); g.fillStyle = "#fdfcf8"; g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingQuality = "high"; g.drawImage(bmp, b, b, w, h); bmp.close?.();
    const sheen = g.createLinearGradient(0, 0, c.width, c.height); sheen.addColorStop(0, "rgba(255,255,255,.06)"); sheen.addColorStop(.5, "rgba(255,255,255,0)"); sheen.addColorStop(1, "rgba(0,0,0,.03)");
    g.fillStyle = sheen; g.fillRect(b, b, w, h);   // a faint gloss
    return { id: crypto.randomUUID(), dataUrl: c.toDataURL("image/jpeg", .92), w: c.width, h: c.height, createdAt: Date.now(), groupId: active };
  }
  input.onchange = async () => {
    const files = [...input.files].filter(f => f.type.startsWith("image/")); input.value = "";
    if (!files.length) return;
    note.textContent = `developing ${files.length} print${files.length > 1 ? "s" : ""}…`;
    for (const f of files) {
      try { const p = await develop(f); photos.unshift(p); if (hasDB) await FlatlayDB.putPhoto(p); draw(); }
      catch (err) { console.warn("[flatlay] couldn't develop", f.name, err); }
    }
  };
  // drop files straight onto the open folder too
  panel.addEventListener("dragover", e => { e.preventDefault(); });
  panel.addEventListener("drop", e => { e.preventDefault(); const dt = new DataTransfer(); for (const f of e.dataTransfer.files) dt.items.add(f); input.files = dt.files; input.onchange(); });

  // drag a print out of the folder onto a page
  grid.addEventListener("pointerdown", e => {
    const img = e.target.closest?.(".pr img"); if (!img || e.button > 0) return;
    const p = photos.find(q => q.id === img.dataset.id); if (!p || !window.FlatlayPlace?.carry) return;
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY, bb = img.getBoundingClientRect();
    const move = ev => {
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
      cleanup(); img.style.opacity = .2; window.FlatlaySound?.pick();
      const rot = parseFloat((img.style.transform.match(/-?[\d.]+/) || [0])[0]);
      window.FlatlayPlace.carry(ev, {
        sticker: { id: p.id, dataUrl: p.dataUrl, w: p.w, h: p.h, kind: "photo" }, w: 170, aspect: p.h / p.w, rot: null, backRot: rot,
        edge: { x: (sx - bb.left) / bb.width, y: (sy - bb.top) / bb.height }, fromRect: bb,
        onCancel: () => { img.style.opacity = ""; },
        onPlaced: async () => { photos = photos.filter(q => q.id !== p.id); draw(); if (hasDB) await FlatlayDB.removePhoto(p.id); },
      });
    };
    const cleanup = () => { removeEventListener("pointermove", move, true); removeEventListener("pointerup", cleanup, true); removeEventListener("pointercancel", cleanup, true); };
    addEventListener("pointermove", move, true); addEventListener("pointerup", cleanup, true); addEventListener("pointercancel", cleanup, true);
  });

  window.FlatlayPhotos = {
    toggle: () => setOpen(!isOpen()), setOpen,
    async putBack(sticker) {   // a print taken off a page goes back in the envelope
      const p = { id: sticker.id || crypto.randomUUID(), dataUrl: sticker.dataUrl, w: sticker.w, h: sticker.h, createdAt: Date.now(), groupId: active };
      photos = [p, ...photos.filter(q => q.id !== p.id)]; draw(); if (hasDB) await FlatlayDB.putPhoto(p);
    },
  };
  load();
})();
