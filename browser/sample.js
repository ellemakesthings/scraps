// First visit only: a made spread, so the notebook never opens blank.
// It runs when the store is completely empty, fills three pages and the sticker sheet with coffee cut-outs
// (borrowed from Cups), then reloads once. Everything it adds is ordinary: peel it, move it, delete it.
(async () => {
  const FLAG = "flatlay.sample";
  try { if (localStorage.getItem(FLAG)) return; } catch (_) { return; }
  if (typeof FlatlayDB === "undefined") return;
  let empty = false;
  try {
    const [st, pl, it] = await Promise.all([FlatlayDB.allStickers(), FlatlayDB.allPlaced(), FlatlayDB.allItems()]);
    empty = !st.length && !pl.length && !it.length;
    localStorage.setItem(FLAG, "1");
  } catch (_) { return; }
  if (!empty) return;

  const hide = document.createElement("style");   // keep the blank book out of sight while the sample is laid in
  hide.textContent = "body > * { opacity: 0 !important; }"; document.head.appendChild(hide);
  try {
    // the same cream die-cut rim stickers.js gives a cut-out
    const dieCut = async src => {
      const img = new Image(); img.src = src; await img.decode();
      const w = img.naturalWidth, h = img.naturalHeight, R = Math.max(4, Math.round(Math.min(w, h) * 0.035)), pad = R + 2;
      const c = document.createElement("canvas"); c.width = w + pad * 2; c.height = h + pad * 2;
      const g = c.getContext("2d");
      for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2; g.drawImage(img, pad + Math.cos(a) * R, pad + Math.sin(a) * R); }
      g.drawImage(img, pad, pad);
      g.globalCompositeOperation = "source-in"; g.fillStyle = "#fffcf3"; g.fillRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = "source-over"; g.drawImage(img, pad, pad);
      return { dataUrl: c.toDataURL("image/png"), w: c.width, h: c.height };
    };
    const now = Date.now(), id = () => crypto.randomUUID();
    const cut = {};
    for (const k of ["flatwhite", "matcha", "pourover", "olla", "togo", "cortado", "latte", "mocha", "espresso"]) cut[k] = await dieCut(`assets/sample/${k}.png`);
    const sheet = (await FlatlayDB.sheets())[0].id;
    const sticker = (k, i) => ({ id: id(), ...cut[k], sheetId: sheet, sourceTitle: "sample", sourceUrl: "", createdAt: now + i });

    // three left on the sheet to peel off
    for (const [i, k] of ["latte", "mocha", "espresso"].entries()) await FlatlayDB.putSticker(sticker(k, i));

    // pages are 440 x 600; face 3 is the first page, 4 | 5 the first full spread
    let z = 1;
    const stick = (face, k, x, y, w, rot) => FlatlayDB.putPlaced({ id: id(), face, x, y, w, rot, z: z++, aspect: cut[k].h / cut[k].w, sticker: sticker(k, 20 + z), placedAt: now }, "main");
    const write = (face, text, x, y, w, font, size, ink) => FlatlayDB.putItem({ id: id(), face, type: "text", x, y, w, h: size * 1.6, text, font, size, ink, z: z++ }, "main");

    await write(3, "sunday, slow coffee", 54, 58, 320, "serif", 26, "sumi");
    await stick(3, "flatwhite", 112, 138, 216, -5);
    await write(3, "flat white, 7:12.\nno phone until the cup is empty.", 70, 356, 300, "hand", 18, "sumi");
    await stick(3, "matcha", 286, 458, 112, 9);

    await stick(4, "pourover", 56, 70, 200, 4);
    await write(4, "pour-over on the windowsill.\nfour minutes, no shortcuts.", 150, 250, 250, "hand", 17, "ai");
    await stick(4, "olla", 196, 352, 186, -7);
    await write(4, "café de olla, clay mug from the market", 40, 524, 330, "hand", 16, "shu");

    await write(5, "this page is yours", 60, 60, 300, "serif", 24, "sumi");
    await stick(5, "togo", 78, 140, 104, -8);
    await stick(5, "cortado", 236, 196, 124, 6);
    await write(5, "peel a sticker off the sheet,\nor drag a corner to turn the page.", 64, 404, 320, "hand", 17, "ai");

    const s = await FlatlayDB.getMeta("settings") || {};
    await FlatlayDB.setMeta("settings", { ...s, coverTitle: s.coverTitle || "slow coffee", coverBottom: s.coverBottom || "a sample. make it yours." });
    try {   // the library card reads the name from the notebook list
      const list = JSON.parse(localStorage.getItem("flatlay.notebooks") || "[]"), b = list.find(x => x.id === "main");
      if (b && !b.name) { b.name = "slow coffee"; b.bottom = "a sample. make it yours."; localStorage.setItem("flatlay.notebooks", JSON.stringify(list)); }
    } catch (_) {}
    location.reload();
  } catch (err) { console.warn("[flatlay] sample notebook skipped", err); hide.remove(); }
})();
