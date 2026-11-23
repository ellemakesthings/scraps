// Export: the notebook as a PDF, pages or a spread as images, a sticker sheet as transparent PNGs.
// Pages are redrawn from what's on them (paper, its print and grain, the light across the page, stickers, text, ink), at 3x,
// so exports are sharp and don't depend on what's on screen. In the iPad app files go to the share sheet
// (Save to Files / Photos, AirDrop); in a browser one file downloads, several come as a zip (or the share sheet on a phone).
(() => {
  const { PW, PH } = window.notebook || { PW: 440, PH: 600 };
  const K = 3;   // pixels per page px
  const css = document.createElement("style");
  css.textContent = `#exportToast { position: fixed; left: 50%; bottom: 26px; transform: translateX(-50%); z-index: 45; background: #fffcf3; color: #3a2c1e;
      font: 600 19px/1 Caveat, "Comic Sans MS", cursive; padding: 10px 18px; border-radius: 3px; box-shadow: 0 2px 6px rgba(40,25,10,.25);
      opacity: 0; transition: opacity .25s; pointer-events: none; white-space: nowrap; }
    #exportToast.on { opacity: 1; } #exportToast.bad { color: #db3a26; }`;
  document.head.appendChild(css);
  const toastEl = document.createElement("div"); toastEl.id = "exportToast"; document.body.appendChild(toastEl);
  let toastT = 0;
  function toast(text, { bad = false, stay = false } = {}) {
    toastEl.textContent = text; toastEl.classList.toggle("bad", bad); toastEl.classList.add("on");
    clearTimeout(toastT); if (!stay) toastT = setTimeout(() => toastEl.classList.remove("on"), bad ? 4200 : 2200);
  }

  // ---------- what a page is made of ----------
  const imgCache = new Map();
  const loadImg = src => {
    if (!imgCache.has(src)) imgCache.set(src, new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }));
    return imgCache.get(src);
  };
  // the printed dots / rules / grid are SVGs made by notebook.js; read them back off a sheet of each kind
  function printFor(cls) {
    if (!cls || cls === "blank") return null;
    const el = document.createElement("div"); el.className = "sheet " + cls; el.style.cssText = "position:fixed;left:-9999px;top:0";
    document.body.appendChild(el);
    const m = getComputedStyle(el).backgroundImage.match(/url\("?(.+?)"?\)$/); el.remove();
    return m ? m[1].replace(/\\"/g, '"') : null;
  }
  const PAPER_CLASS = window.FlatlaySettings?.paperClass || { blank: "blank", lined: "ruled", grid: "grid", dot: "dots" };

  async function bookData(nb) {
    const B = window.FlatlayBooks, book = B?.get(nb) || { pages: window.notebook?.pages || 20, name: "" };
    const [items, placed, st] = await Promise.all([FlatlayDB.allItems(nb), FlatlayDB.allPlaced(nb), FlatlayDB.getMeta(B?.settingsKey(nb) || "settings")]);
    const paper = st?.paper || "dot", pages = st?.pages || {};
    return { nb, name: book.name || st?.coverTitle || "", pages: book.pages, items, placed, paperOf: f => pages[f] || paper };
  }

  /** one page (face f) as a canvas, PW×PH at K× */
  async function renderPage(data, f, k = K) {
    const c = document.createElement("canvas"); c.width = PW * k; c.height = PH * k;
    const g = c.getContext("2d"); g.scale(k, k);
    g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--paper").trim() || "#fbf7ee"; g.fillRect(0, 0, PW, PH);
    const print = printFor(PAPER_CLASS[data.paperOf(f)]);
    if (print) g.drawImage(await loadImg(print), 0, 0, PW, PH);
    // grain (multiply, as .sheet::after) and the light across the page (as .sheet::before: right pages take the right half)
    const [grain, light] = await Promise.all([loadImg("assets/paper_grain.jpg"), loadImg("assets/page_light.jpg")]);
    g.save(); g.globalCompositeOperation = "multiply"; g.globalAlpha = .34;
    for (let y = 0; y < PH; y += 700) for (let x = 0; x < PW; x += 700) g.drawImage(grain, x, y, 700, 700);
    g.globalAlpha = .7;
    const right = f % 2 === 1;
    g.drawImage(light, right ? light.naturalWidth / 2 : 0, 0, light.naturalWidth / 2, light.naturalHeight, 0, 0, PW, PH);
    g.restore();
    // what's on the page, bottom to top; ink sits over everything, like the live page
    const layers = [
      ...data.placed.filter(p => p.face === f).map(p => ({ z: 55 + (p.z || 0), p })),
      ...data.items.filter(t => t.face === f && t.type === "text" && t.text).map(t => ({ z: 55 + (t.z || 0), t })),
      ...data.items.filter(t => t.face === f && t.type === "ink" && t.dataUrl).map(t => ({ z: 9000, ink: t })),
    ].sort((a, b) => a.z - b.z);
    for (const L of layers) {
      if (L.p) await drawSticker(g, L.p);
      else if (L.t) await drawText(g, L.t);
      else { g.save(); g.globalCompositeOperation = "multiply"; g.drawImage(await loadImg(L.ink.dataUrl), 0, 0, PW, PH); g.restore(); }
    }
    return c;
  }
  async function drawSticker(g, p) {
    let im; try { im = await loadImg(p.sticker.dataUrl); } catch (_) { return; }
    const w = p.w, h = p.w * (p.aspect || im.naturalHeight / im.naturalWidth);
    g.save(); g.translate(p.x + w / 2, p.y + h / 2); g.rotate((p.rot || 0) * Math.PI / 180);
    g.shadowColor = "rgba(30,20,10,.32)"; g.shadowOffsetY = 1; g.shadowBlur = 2;
    g.drawImage(im, -w / 2, -h / 2, w, h);
    g.restore();
  }
  async function drawText(g, t) {
    const T = window.FlatlayText, [fam] = (T?.fonts || {})[t.font] || ["Klee One"], size = t.size || 16, lh = size * 1.5;
    const font = `${size}px "${fam}", serif`;
    try { await document.fonts.load(font, t.text); } catch (_) {}
    g.save(); g.font = font; g.fillStyle = (T?.inks || {})[t.ink] || "#2b2722"; g.globalCompositeOperation = "multiply"; g.textBaseline = "middle";
    const max = Math.max(10, (t.w || 200) - 8), lines = [];
    for (const para of String(t.text).split("\n")) {   // wrap like the box: by words, and inside a word too long for a line
      let line = "";
      for (const word of para.split(/(\s+)/)) {
        if (g.measureText(line + word).width <= max || !line.trim()) { line += word; while (g.measureText(line).width > max && line.length > 1) { let i = line.length - 1; while (i > 1 && g.measureText(line.slice(0, i)).width > max) i--; lines.push(line.slice(0, i)); line = line.slice(i); } }
        else { lines.push(line.trimEnd()); line = word.trimStart(); }
      }
      lines.push(line);
    }
    lines.forEach((ln, i) => g.fillText(ln, t.x + 4, t.y + 2 + lh * i + lh / 2));
    g.restore();
  }

  // ---------- files ----------
  const toBlob = (c, type, q) => new Promise(r => c.toBlob(r, type, q));
  const safe = s => (s || "notebook").replace(/[\\/:*?"<>|]+/g, "").trim().slice(0, 60) || "notebook";
  const pageNo = f => f - 2;

  async function pdf(canvases) {   // one JPEG per page, PW×PH points
    const enc = new TextEncoder(), parts = [], at = [];
    let pos = 0;
    const put = x => { const b = typeof x === "string" ? enc.encode(x) : x; parts.push(b); pos += b.length; };
    const obj = (n, f) => { at[n] = pos; put(`${n} 0 obj\n`); f(); put("\nendobj\n"); };
    put("%PDF-1.4\n%âãÏÓ\n");
    const n = canvases.length;
    obj(1, () => put("<< /Type /Catalog /Pages 2 0 R >>"));
    obj(2, () => put(`<< /Type /Pages /Kids [${canvases.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] /Count ${n} >>`));
    for (const [i, c] of canvases.entries()) {
      const jpg = new Uint8Array(await (await toBlob(c, "image/jpeg", .9)).arrayBuffer()), P = 3 + i * 3;
      const w = c.width / K, h = c.height / K, cs = `q ${w} 0 0 ${h} 0 0 cm /Im${i} Do Q`;
      obj(P, () => put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im${i} ${P + 1} 0 R >> >> /Contents ${P + 2} 0 R >>`));
      obj(P + 1, () => { put(`<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); put(jpg); put("\nendstream"); });
      obj(P + 2, () => put(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
    }
    const xref = pos, size = 3 + n * 3;
    put(`xref\n0 ${size}\n0000000000 65535 f \n` + at.slice(1).map(o => String(o).padStart(10, "0") + " 00000 n \n").join(""));
    put(`trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: "application/pdf" });
  }

  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
  async function zip(files) {   // stored (images are compressed already)
    const enc = new TextEncoder(), parts = [], dir = []; let pos = 0;
    for (const f of files) {
      const data = new Uint8Array(await f.blob.arrayBuffer()), name = enc.encode(f.name), crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, crc, true);
      h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, crc, true);
      c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, pos, true);
      parts.push(h, name, data); dir.push(c, name); pos += 30 + name.length + data.length;
    }
    const dirSize = dir.reduce((n, p) => n + (p.byteLength ?? p.length), 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, dirSize, true); end.setUint32(16, pos, true);
    return new Blob([...parts, ...dir, end], { type: "application/zip" });
  }

  const b64 = blob => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(",")[1]); fr.readAsDataURL(blob); });
  function download(blob, name) {
    const a = document.createElement("a"), url = URL.createObjectURL(blob);
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function deliver(files, zipName, rect) {
    if (window.FlatlayApp?.share) return window.FlatlayApp.share(await Promise.all(files.map(async f => ({ name: f.name, data: await b64(f.blob) }))), rect);
    const asFiles = files.map(f => new File([f.blob], f.name, { type: f.blob.type }));
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: asFiles })) { try { await navigator.share({ files: asFiles }); return; } catch (err) { if (err?.name === "AbortError") return; } }
    if (files.length === 1) download(files[0].blob, files[0].name); else download(await zip(files), zipName);
  }

  // ---------- what to export ----------
  let busy = false;
  async function run(kind, rect, nb = window.FlatlayBooks?.current?.() || "main") {
    if (busy) return; busy = true;
    try {
      if (kind === "stickers") return await stickers(rect);
      const data = await bookData(nb), name = safe(data.name || "notebook");
      const all = Array.from({ length: data.pages }, (_, i) => i + 3);
      if (kind === "spread") {   // the open spread as one picture, both pages side by side
        const s = window.notebook.spread(), faces = [2 * s, 2 * s + 1];
        toast("drawing this spread…", { stay: true });
        const c = document.createElement("canvas"); c.width = PW * K * 2; c.height = PH * K; const g = c.getContext("2d");
        g.fillStyle = "#fbf7ee"; g.fillRect(0, 0, c.width, c.height);
        for (const [i, f] of faces.entries()) if (window.notebook.isPageFace(f)) g.drawImage(await renderPage(data, f), i * PW * K, 0);
        const shown = faces.filter(f => window.notebook.isPageFace(f)).map(pageNo);
        await deliver([{ name: `${name} – pages ${shown.join("-")}.jpg`, blob: await toBlob(c, "image/jpeg", .92) }], "", rect);
      } else if (kind === "images") {
        const files = [];
        for (const [i, f] of all.entries()) { toast(`drawing page ${i + 1} of ${all.length}…`, { stay: true }); files.push({ name: `${name} – page ${String(pageNo(f)).padStart(2, "0")}.jpg`, blob: await toBlob(await renderPage(data, f), "image/jpeg", .92) }); }
        toast("ready"); await deliver(files, `${name} – pages.zip`, rect);
      } else {   // pdf
        const pages = [];
        for (const [i, f] of all.entries()) { toast(`drawing page ${i + 1} of ${all.length}…`, { stay: true }); pages.push(await renderPage(data, f)); }
        toast("binding the PDF…", { stay: true });
        await deliver([{ name: `${name}.pdf`, blob: await pdf(pages) }], "", rect);
      }
      toast("exported");
    } catch (err) {
      console.warn("[flatlay] export failed", err); toast("couldn't export that. try again?", { bad: true });
    } finally { busy = false; }
  }
  async function stickers(rect) {
    const sheetId = window.FlatlaySheets?.activeSheet?.(), sheets = await FlatlayDB.sheets();
    const sheet = sheets.find(s => s.id === sheetId) || sheets[0];
    const list = (await FlatlayDB.allStickers()).filter(s => !s.ghost && (s.sheetId || "default") === sheet.id).reverse();
    if (!list.length) return toast("this sheet is empty", { bad: true });
    const base = safe(sheet.name || "stickers");
    const files = await Promise.all(list.map(async (s, i) => ({ name: `${base} ${String(i + 1).padStart(2, "0")}.png`, blob: await (await fetch(s.dataUrl)).blob() })));
    await deliver(files, `${base}.zip`, rect);
    toast(files.length === 1 ? "1 sticker exported" : `${files.length} stickers exported`);
  }

  window.FlatlayExport = { run, renderPage, bookData, pdf, zip };
})();
