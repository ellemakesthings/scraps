// Pens, drawn top-down as lit cylinders (SVG). Nib at the left (x = 0), the posted cap / end at the right.
// Each model is a list of parts; every part is a cylinder segment shaded by a material gradient.
const FlatlayPens = (() => {
  const MAT = {
    matte: [["#4a4a4d", 0], ["#2b2b2d", .35], ["#1c1c1e", .6], ["#2a2a2c", .85], ["#38383a", 1]],
    gloss: [["#77777b", 0], ["#2c2c2f", .18], ["#111113", .5], ["#1c1c1f", .8], ["#4c4c50", 1]],
    white: [["#ffffff", 0], ["#fbfaf6", .3], ["#ecebe5", .65], ["#cfccc3", 1]],
    steel: [["#f6f6f6", 0], ["#c4c4c6", .25], ["#eeeeee", .45], ["#96969a", .8], ["#d2d2d4", 1]],
    brushed: [["#e9e9e9", 0], ["#bdbdbf", .3], ["#dcdcdd", .5], ["#a3a3a6", .78], ["#c9c9cb", 1]],
    gold: [["#fff1b8", 0], ["#e7c66e", .25], ["#b98f38", .55], ["#8c6824", .8], ["#dcbc68", 1]],
    facet: [["#f9e9a8", 0], ["#f9e9a8", .18], ["#d9b65f", .18], ["#d9b65f", .42], ["#b98f3d", .42], ["#b98f3d", .62], ["#8f6a26", .62], ["#8f6a26", .82], ["#d0af5d", .82], ["#d0af5d", 1]],
    oxblood: [["#b4494f", 0], ["#7e2329", .3], ["#5a141a", .6], ["#6d1c22", .85], ["#9b3a40", 1]],
    ink: [["rgba(214,92,70,.82)", 0], ["rgba(168,40,24,.86)", .5], ["rgba(120,26,14,.9)", 1]],
    refill: [["#55565a", 0], ["#1d1e21", .5], ["#3a3b3f", 1]],
    clear: [["rgba(70,80,90,.55)", 0], ["rgba(255,255,255,.7)", .1], ["rgba(255,255,255,.08)", .3], ["rgba(230,236,240,.04)", .6], ["rgba(120,130,140,.22)", .88], ["rgba(60,70,80,.5)", 1]],
    frost: [["rgba(255,255,255,.9)", 0], ["rgba(244,245,246,.78)", .4], ["rgba(222,226,230,.8)", .8], ["rgba(238,239,241,.88)", 1]],
    rubber: [["#3c3c3e", 0], ["#1e1e20", .45], ["#141416", .7], ["#2a2a2c", 1]],
    tort: null,   // a pattern + a gloss overlay
  };
  // part: [x0, x1, half-height (radius), material, round ends: "l" | "r" | "lr" | "", taper to (radius at x1)]
  const MODELS = {
    chrome: { name: "chrome", note: "polished chrome ballpoint", parts: [[0, 8, 1, "steel", "l", 3], [8, 296, 7, "steel", "r"]] },
    tomato: { name: "tomato", note: "red lacquer + chrome", parts: [[0, 10, 1.2, "steel", "l", 3.8], [10, 296, 9, "oxblood", "r"]] },
    crayon: { name: "crayon blue", note: "blue lacquer + chrome", parts: [[0, 10, 1.2, "steel", "l", 3.8], [10, 296, 9, "gloss", "r"]] },
    sun: { name: "sunshine", note: "yellow lacquer + chrome", parts: [[0, 10, 1.2, "steel", "l", 3.8], [10, 296, 9, "gold", "r"]] },
    gel: { name: "gel 0.35", note: "japanese gel", parts: [
      [0, 9, 1.2, "steel", "l", 3.6], [9, 14, 3.6, "steel", "", 6.6], [14, 60, 6.8, "rubber", ""], [64, 236, 1.6, "refill", "lr"], [60, 252, 8.2, "frost", ""], [252, 296, 8.4, "gloss", "r"]],
      clip: [196, 290, 2.6, "gloss", "ball"], rings: [[60, 1.4, 8.4, "steel"]], ridges: [16, 58, 3.2] },
    lamy: { name: "matte black", note: "black + brushed steel", parts: [
      [0, 8, 1, "steel", "l", 3], [8, 30, 6.4, "matte", "", 8.4], [30, 296, 9.4, "matte", "r"]],
      clip: [208, 292, 3.4, "brushed", "flat"], rings: [[150, 1, 9.5, "brushed"]] },
    brass: { name: "brass sport", note: "faceted brass", len: .82, parts: [
      [0, 12, 1.4, "gold", "l", 4.6], [12, 64, 7.4, "facet", ""], [64, 296, 9.2, "facet", "r"]],
      clip: [214, 286, 2.4, "gold", "ball"], rings: [[64, 1.4, 9.4, "gold"]] },
    demo: { name: "demonstrator", note: "clear, red ink", parts: [
      [0, 10, 1.2, "steel", "l", 3.8], [10, 50, 6.6, "clear", "", 7.6], [16, 48, 3.6, "ink", "lr"],
      [58, 200, 6.2, "ink", "lr"], [200, 236, .9, "steel", ""], [50, 238, 9, "clear", ""], [238, 296, 9.4, "frost", "r"]],
      threads: [52, 64, 2.2],
      clip: [226, 292, 1.6, "gloss", "drop"], rings: [[50, 1.4, 9.2, "frost"], [226, 1, 6.6, "gloss"]] },
    pilot: { name: "white + black", note: "glossy white", parts: [
      [0, 14, 2.4, "gloss", "l", 6], [14, 40, 6.6, "gloss", "", 8.8], [40, 272, 9, "white", ""], [272, 296, 8.6, "gloss", "r"]],
      rings: [[146, 1.6, 9.2, "gloss"], [151, 1.6, 9.2, "gloss"]] },
    tort: { name: "tortoiseshell", note: "acetate + gold", parts: [
      [0, 10, 1.2, "gold", "l", 3.8], [10, 46, 6.8, "tort", "", 8.2], [48, 296, 9.2, "tort", "r"]],
      clip: [214, 290, 2.6, "gold", "ball"], rings: [[46, 2, 8.6, "gold"], [206, 3, 9.4, "gold"]] },
    ox: { name: "oxblood", note: "burgundy + gold", parts: [
      [0, 10, 1.2, "gold", "l", 3.8], [10, 48, 6.8, "oxblood", "", 8.4], [50, 296, 9.2, "oxblood", "r"]],
      clip: [212, 292, 2.6, "gold", "ball"], rings: [[48, 2, 8.8, "gold"], [293, 3, 6, "gold"]] },
  };
  let uid = 0;
  // tortoiseshell: warm amber with soft dark flames running along the barrel (seeded, so it never changes)
  function tortoise(id) {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let e = "";
    for (let i = 0; i < 26; i++) {
      const x = rnd() * 150, y = rnd() * 24, rx = 5 + rnd() * 14, ry = 1.2 + rnd() * 3.2, a = (rnd() - .5) * 24;
      const c = rnd() < .62 ? ["#3a1806", "#4d220a", "#5e2c0d"][Math.floor(rnd() * 3)] : ["#d99b48", "#e8b565", "#c4823a"][Math.floor(rnd() * 3)];
      for (const dx of [-150, 0, 150]) e += `<ellipse cx="${(x + dx).toFixed(1)}" cy="${y.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" transform="rotate(${a.toFixed(1)} ${(x + dx).toFixed(1)} ${y.toFixed(1)})" fill="${c}" opacity="${(.55 + rnd() * .4).toFixed(2)}"/>`;
    }
    return `<filter id="${id}-b" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation=".9"/></filter>
      <pattern id="${id}" patternUnits="userSpaceOnUse" width="150" height="24"><rect width="150" height="24" fill="#a9682a"/><g filter="url(#${id}-b)">${e}</g></pattern>`;
  }
  function grad(id, stops) {
    return `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([c, o]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`;
  }
  // a cylinder segment as a path, with rounded ends and an optional taper
  function seg(x0, x1, r0, ends, r1 = r0, cy = 12) {
    const rl = ends.includes("l") ? Math.min(r0, (x1 - x0) / 2) : 0, rr = ends.includes("r") ? Math.min(r1, (x1 - x0) / 2) : 0;
    return `M${x0 + rl},${cy - r0} L${x1 - rr},${cy - r1} ${rr ? `Q${x1},${cy - r1} ${x1},${cy} Q${x1},${cy + r1} ${x1 - rr},${cy + r1}` : `L${x1},${cy - r1} L${x1},${cy + r1}`} L${x0 + rl},${cy + r0} ${rl ? `Q${x0},${cy + r0} ${x0},${cy} Q${x0},${cy - r0} ${x0 + rl},${cy - r0}` : `L${x0},${cy - r0}`} Z`;
  }
  // photographed pens (fal, cut out) are used when there is one; the drawn version stays as a fallback
  const PHOTO = new Set(["gel", "lamy", "brass", "demo", "pilot", "tort", "ox", "chrome", "tomato", "crayon", "sun"]);
  function svg(id, cls = "") {
    if (PHOTO.has(id)) return `<img class="${cls}" src="assets/pens/${id}.png" alt="" draggable="false">`;
    const m = MODELS[id] || MODELS.gel, p = "pn" + (++uid), sx = m.len || 1, used = new Set();
    const fill = mat => { used.add(mat); return `url(#${p}-${mat})`; };
    let body = "";
    for (const [x0, x1, r, mat, ends, r1] of m.parts) {
      const d = seg(x0, x1, r, ends, r1 ?? r);
      body += `<path d="${d}" fill="${fill(mat)}"/>`;
      if (mat === "clear") { body += `<path d="${d}" fill="url(#${p}-spec)" opacity=".7"/>`; continue; }
      if (mat === "ink" || mat === "refill") continue;
      body += `<path d="${d}" fill="url(#${p}-${mat === "matte" || mat === "rubber" || mat === "frost" ? "specm" : "spec"})"/>`;
    }
    if (m.threads) { const [a, b, n] = m.threads; for (let x = a; x < b; x += n) body += `<rect x="${x}" y="3.4" width=".7" height="17.2" fill="rgba(80,90,100,.3)"/>`; }
    if (m.ridges) { const [a, b, n] = m.ridges; for (let x = a; x < b; x += n) body += `<rect x="${x}" y="5.6" width="1" height="12.8" fill="rgba(0,0,0,.35)"/>`; }
    for (const [x, w, r, mat] of m.rings || []) body += `<path d="${seg(x, x + w, r, "")}" fill="${fill(mat)}"/>`;
    if (m.clip) {
      const [a, b, h, mat, end] = m.clip;
      const shadow = `<rect x="${a + 1}" y="${12 - h + 1.6}" width="${b - a}" height="${2 * h}" rx="${h}" fill="rgba(0,0,0,.28)"/>`;
      let clip = `<rect x="${a}" y="${12 - h}" width="${b - a}" height="${2 * h}" rx="${end === "flat" ? 1 : h}" fill="${fill(mat)}"/>`;
      if (end === "ball") clip += `<circle cx="${a + h}" cy="12" r="${h * 1.35}" fill="${fill(mat)}"/>`;
      if (end === "drop") clip += `<circle cx="${a + 2}" cy="12" r="3.6" fill="${fill(mat)}"/>`;
      body += shadow + clip + `<rect x="${a + 2}" y="${12 - h + .5}" width="${b - a - 4}" height=".8" fill="rgba(255,255,255,.4)"/>`;
    }
    const defs = [...used].filter(k => MAT[k]).map(k => grad(`${p}-${k}`, MAT[k])).join("")
      + grad(`${p}-spec`, [["rgba(0,0,0,.32)", 0], ["rgba(0,0,0,0)", .1], ["rgba(255,255,255,0)", .19], ["rgba(255,255,255,.62)", .25], ["rgba(255,255,255,0)", .33], ["rgba(0,0,0,0)", .78], ["rgba(0,0,0,.18)", .92], ["rgba(0,0,0,.38)", 1]])
      + grad(`${p}-specm`, [["rgba(0,0,0,.25)", 0], ["rgba(0,0,0,0)", .12], ["rgba(255,255,255,.12)", .24], ["rgba(255,255,255,0)", .4], ["rgba(0,0,0,0)", .8], ["rgba(0,0,0,.3)", 1]])
      + (used.has("tort") ? tortoise(`${p}-tort`) : "");
    return `<svg class="${cls}" viewBox="0 0 ${300 * sx} 24" preserveAspectRatio="xMinYMid meet" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs><g transform="scale(${sx},1)">${body}</g></svg>`;
  }
  return { models: MODELS, svg };
})();
window.FlatlayPens = FlatlayPens;
