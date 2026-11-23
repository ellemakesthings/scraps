// a journal: endpaper, its pages (20 to start; add or remove them, books.js), endpaper. Each page's paper comes from settings.
const PAGE_COUNT = Math.max(2, window.FlatlayBooks?.pageCount?.() || 20);
const PAPER_CLASS = { blank: "blank", lined: "ruled", grid: "grid", dot: "dots" };
const paper = { all: "dot", pages: {} };   // pages: face index -> paper type (overrides "all")
const paperOf = f => paper.pages[f] || paper.all;
const pageSheet = f => `<div class="sheet ${PAPER_CLASS[paperOf(f)] || "dots"}"></div>`;
// leaves carry two pages: an odd count leaves the last leaf's back as a plain endpaper, like the free leaf of a real book
const PAGES = [`<div class="sheet endpaper"></div>`, ...Array.from({ length: PAGE_COUNT }, (_, i) => pageSheet(i + 3)),
  ...(PAGE_COUNT % 2 ? [`<div class="sheet endpaper"></div>`] : []), `<div class="sheet endpaper"></div>`];
const SPREAD_KEY = window.FlatlayBooks?.spreadKey?.(window.FlatlayBooks.current()) || "flatlay.spread";

// ---------- printed rules / dots / grid: even, crisp vector print, like a good Japanese notebook ----------
(function makePrint() {
  const W = 440, H = 600, S = 22;      // page px; 22px ≈ 5mm pitch
  const svg = body => `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" shape-rendering="geometricPrecision">${body}</svg>`)}")`;
  let r = "", d = "", g = "";
  for (let y = 84; y < 582; y += 32) r += `<line x1="22" y1="${y}" x2="${W - 22}" y2="${y}"/>`;   // quiet grey rules, no margin line
  for (let y = 14; y <= 586; y += S) for (let x = 22; x <= 418; x += S) d += `<circle cx="${x}" cy="${y}" r="1.05"/>`;
  for (let y = 14; y <= 586; y += S) g += `<line x1="22" y1="${y}" x2="418" y2="${y}"/>`;
  for (let x = 22; x <= 418; x += S) g += `<line x1="${x}" y1="14" x2="${x}" y2="586"/>`;
  const ruled = svg(`<g stroke="rgb(92,98,112)" stroke-opacity=".3" stroke-width=".6">${r}</g>`);
  const dots = svg(`<g fill="rgb(58,44,30)" fill-opacity=".34">${d}</g>`);
  const grid = svg(`<g stroke="rgb(104,112,104)" stroke-opacity=".22" stroke-width=".5">${g}</g>`);
  const st = document.createElement("style");
  st.textContent = `.sheet.ruled{background-image:${ruled}}.sheet.dots{background-image:${dots}}.sheet.grid{background-image:${grid}}.sheet.ruled,.sheet.dots,.sheet.grid{background-size:100% 100%;background-repeat:no-repeat}`;
  document.head.appendChild(st);
})();
const L = (PAGES.length - 2) / 2;          // paper leaves
const ENDPAPER = PAGES[0];

// faces, in reading order. spread s shows F[2s] | F[2s+1]; leaf k carries F[2k+1] (front) and F[2k+2] (back).
// leaf 0 is the front board, leaf L+1 the back board.
// the cover title, two ways: die-cut sticker letters on a taped label (handmade), or a quiet foil title
const dieCut = w => [...w].map((ch, i) => `<span style="--r:${((i * 37) % 9 - 4) * .9}deg">${ch}</span>`).join("");
const COVER_FRONT = `<div class="board out cloth"><div class="groove"></div><div class="band"></div>
    <div class="foil title"><i>a book of</i>small<br>things</div>
    <div class="foil sub">elle jansick</div>
    <div class="cvline t"><div class="lt" data-k="coverTitle" spellcheck="false"></div></div><div class="cvline b"><div class="lt" data-k="coverBottom" spellcheck="false"></div></div>
    <div class="hm"><div class="btitle">SMALL<br>THINGS?<small>elle jansick</small></div><div class="tlabel small">a book of</div><div class="dtitle"><div>${dieCut("small")}</div><div>${dieCut("things")}</div></div>
      <div class="tlabel">elle jansick</div></div></div>`;
const COVER_BACK = `<div class="board out cloth"><div class="groove"></div><div class="band" style="right:auto;left:58px"></div>
    <div class="foil sub" style="top:auto;bottom:64px;letter-spacing:.3em">kept by hand, on purpose</div>
    <div class="hm"><div class="tlabel" style="position:absolute;left:50%;bottom:70px;transform:translateX(-50%) rotate(1.5deg)">kept by hand, on purpose</div></div></div>`;
const INSIDE_F = `<div class="board in cloth l">${ENDPAPER}</div>`, INSIDE_B = `<div class="board in cloth">${ENDPAPER}</div>`;
const NONE = "";
const F = [NONE, COVER_FRONT, INSIDE_F];
for (let i = 1; i <= 2 * L; i++) F.push(PAGES[i]);
F.push(INSIDE_B, COVER_BACK, NONE);
const LEAVES = L + 2, LAST = LEAVES;       // spreads run 0 (closed, front up) .. LAST (closed, back up)
const isBoard = k => k === 0 || k === LEAVES - 1;
// what the flat page on a block shows for a face (boards are drawn by the static cover elements)
const flatFace = i => (i === 2 || i === 2 * L + 3) ? ENDPAPER : (i >= 3 && i <= 2 * L + 2 ? F[i] : NONE);

// ---------- geometry ----------
const PW = 440, PH = 600, SQ = 13, N = 40, SW = PW / N, PER_LEAF = 1.1;
const OVERLAP = 2;   // each strip paints past its hinge so anti-aliased edges never show the page underneath
const root = document.documentElement;
const $ = id => document.getElementById(id);
const book = $("book"), leaf = $("leaf"), pl = $("pl"), pr = $("pr"), castL = $("castL"), castR = $("castR");
const coverL = $("coverL"), coverR = $("coverR"), blockL = $("blockL"), blockR = $("blockR"), dsL = $("dsL"), dsR = $("dsR");

// a phone held upright shows one page at a time; the camera pans across the spread
const narrowView = () => innerWidth < 720 && innerHeight > innerWidth * 1.1;
let narrow = false, focus = 1;
function fit() {
  narrow = narrowView(); document.body.classList.toggle("narrow", narrow);
  const open = document.body.classList.contains("sheet-open"), SHEET = 350;
  let s, ox = 0, oy = 0;
  if (narrow) {
    const top = 64, ah = (open || document.body.classList.contains("photos-open") ? innerHeight * .52 : innerHeight) - top;   // tray row on top, sheets come up from the bottom
    oy = top / 2 - (innerHeight - top - ah) / 2;
    s = Math.min((innerWidth - 20) / (PW + 2 * SQ), (ah - 70) / (PH + 2 * SQ), 1.35);
  } else {
    // the desk tray sits on the left (the photo folder opens there), the sticker sheet on the right: the book centres between
    // closed, both sides take the same room, so the book sits dead centre
    // desk view: the whole flat-lay, with room around the book. notebook view: the camera comes in until the book fills the screen
    const nb = document.body.classList.contains("view-notebook");
    const L = document.body.classList.contains("photos-open") ? 360 : nb ? 44 : 250, R = open ? SHEET : nb ? 44 : 250, aw = innerWidth - L - R;
    const vRoom = nb ? 58 : document.body.classList.contains("has-props") ? 210 : 80;
    s = Math.min((aw - 30) / (2 * (PW + SQ) + 20), (innerHeight - vRoom) / (PH + 60), 1.35);
    ox = L + aw / 2 - innerWidth / 2;
  }
  root.style.setProperty("--scale", s.toFixed(4));
  root.style.setProperty("--bookH", Math.round((PH + 2 * SQ) * s) + "px");   // the tray and the sheet match the book's height
  root.style.setProperty("--hk", Math.max(1, 26 / (18 * s)).toFixed(3));   // sticker handles stay finger-sized on screen
  root.style.setProperty("--stx", ox.toFixed(1) + "px"); root.style.setProperty("--sty", oy.toFixed(1) + "px");
  if (typeof spread !== "undefined") panFor(spread);
}
function panFor(s) { root.style.setProperty("--pan", (narrow && s > 0 && s < LAST ? -focus * PW / 2 : 0) + "px"); }
addEventListener("resize", fit);

let spread = 0, strips = [], leafK = -1, lt = 0, rt = 0, board = false;
fit();
const leftPagesAt = s => Math.max(0, Math.min(L, s - 1));
function setStacks(leftPages) {
  lt = leftPages * PER_LEAF; rt = (L - leftPages) * PER_LEAF;
  book.style.setProperty("--lt", lt.toFixed(2)); book.style.setProperty("--rt", rt.toFixed(2));   // on the book, not the root: a turn restyles only the book
}
// book slides so whatever is lying on the desk stays centered
function setShift(x) { book.style.setProperty("--bx", x.toFixed(2) + "px"); }
const shiftFor = s => s === 0 ? -PW / 2 : s === LAST ? PW / 2 : 0;

// pages tell the sticker layer what they are, so placed stickers render on the flat pages (live) and on turning sheets
// slice: the part of the page (page px) a turning strip shows, so stickers are only built where they can be seen
// other layers (text boxes, ...) register in window.faceHooks
const faceHook = (el, i, live, slice) => {
  if (window.onFaceRendered) window.onFaceRendered(el, i, live, slice);
  for (const h of (window.faceHooks || [])) h(el, i, live, slice);
};
function setFlat(el, i) { el.innerHTML = flatFace(i); el.dataset.face = i; faceHook(el, i, true); }
function sides(leftOn, rightOn) {
  for (const el of [coverL, blockL, dsL]) el.classList.toggle("hidden", !leftOn);
  for (const el of [coverR, blockR, dsR]) el.classList.toggle("hidden", !rightOn);
}
const coarse = matchMedia("(pointer: coarse)").matches;
function hint(s) {
  const h = $("hint"); if (!h) return;
  h.textContent = (s === 0 || s === LAST ? "tap or drag the cover" : narrow ? "tap or swipe" : "drag a page or pinch a corner")
    + (coarse ? "" : " \u00a0/\u00a0 arrow keys");
}
function showSpread(s) {
  spread = s; leafK = -1;
  try { localStorage.setItem(SPREAD_KEY, s); } catch (_) {}
  hint(s); panFor(s);
  for (const el of [dsL, dsR]) el.style.opacity = "";
  if (window.onSpreadShown) window.onSpreadShown(s);
  setShift(shiftFor(s)); setStacks(leftPagesAt(s));
  castL.style.opacity = castR.style.opacity = 0;
  if (s === 0) {            // closed, front up: everything stacked on the right, the front board on top
    sides(false, true); setFlat(pr, 3); buildLeaf(0, true); pose(0, 0);
  } else if (s === LAST) {  // closed, back up
    sides(true, false); setFlat(pl, 2 * LAST - 2); buildLeaf(LEAVES - 1, true); pose(-180, 0);
  } else {
    leaf.style.display = "none"; leaf.innerHTML = ""; strips = [];   // nothing left behind in the DOM between turns
    sides(true, true); setFlat(pl, 2 * s); setFlat(pr, 2 * s + 1);
  }
}

// a turning sheet carries the same gutter + dome shading as the page it lifts from / lands on, fading as it rises
function shade(face, side) {
  const sh = face.querySelector(".sheet"); if (!sh) return;
  sh.insertAdjacentHTML("beforeend", `<div class="tdome ${side}"></div><div class="tgut ${side}"></div>`);
}
function buildLeaf(k, keepSides) {
  leaf.innerHTML = ""; strips = []; board = isBoard(k);
  const n = board ? 1 : N, w = board ? PW + SQ : PW, sw = w / n;
  let parent = leaf;
  for (let i = 0; i < n; i++) {
    const st = document.createElement("div"); st.className = "strip" + (board ? " boardStrip" : "");
    st.style.width = (sw + (board ? 0 : OVERLAP)) + "px"; st.style.left = (i === 0 ? 0 : sw) + "px";
    if (board) { st.style.top = -SQ + "px"; st.style.height = (PH + 2 * SQ) + "px"; }
    const f = document.createElement("div"); f.className = "face front";
    f.innerHTML = F[2 * k + 1]; shade(f, "r"); if (!board) f.firstElementChild.style.left = (-i * SW) + "px";
    faceHook(f, 2 * k + 1, false, board ? null : { x0: i * SW, x1: (i + 1) * SW + OVERLAP });
    const lf = document.createElement("div"); lf.className = "light"; f.appendChild(lf);
    const b = document.createElement("div"); b.className = "face back";
    b.innerHTML = F[2 * k + 2]; shade(b, "l"); if (!board) b.firstElementChild.style.left = (-(PW - (i + 1) * SW) - OVERLAP) + "px";
    faceHook(b, 2 * k + 2, false, board ? null : { x0: PW - (i + 1) * SW - OVERLAP, x1: PW - i * SW + OVERLAP });
    const lb = document.createElement("div"); lb.className = "light"; b.appendChild(lb);
    if (board) { f.style.borderRadius = "3px 9px 9px 3px"; b.style.borderRadius = "9px 3px 3px 9px"; }   // the back face reads mirrored: its outer edge is on the left
    st.appendChild(f); st.appendChild(b); parent.appendChild(st); parent = st;
    strips.push({ el: st, lf, lb });
  }
  leafK = k; leaf.style.display = "block";
  if (keepSides) return;
  // what lies underneath while this leaf travels
  setFlat(pl, 2 * k); setFlat(pr, 2 * k + 3);
  if (k === 0) sides(false, true);
  else if (k === LEAVES - 1) sides(true, false);
  else sides(true, true);
}

const LX = -0.42, LZ = Math.sqrt(1 - LX * LX);
let BEND_W = null;
// shade colour for a facing value d (negative = turned from the light)
const shadeCol = d => d < 0 ? `rgba(42,26,10,${Math.min(0.32, -d * 0.6).toFixed(3)})` : `rgba(255,248,232,${Math.min(0.24, d * 0.8).toFixed(3)})`;
// each strip blends from its left neighbour's shade to its right neighbour's, so overlaps match and no strip edges show
function lightFor(el, a, b) { el.style.opacity = 1; el.style.background = `linear-gradient(90deg, ${shadeCol(a)}, ${shadeCol(b)})`; }
function pose(theta, curl) {
  if (!BEND_W) { let s = 0; BEND_W = []; for (let i = 1; i < N; i++) { const w = Math.sin(Math.PI * i / N) ** 1.4; BEND_W.push(w); s += w; } BEND_W = BEND_W.map(w => w / s); }
  if (board) curl = 0;   // boards are stiff
  let cum = 0; const df = [], db = [];
  for (let i = 0; i < strips.length; i++) {
    const a = i === 0 ? theta : curl * BEND_W[i - 1];
    cum += a;
    strips[i].el.style.transform = `rotateY(${a.toFixed(3)}deg)`;
    const r = cum * Math.PI / 180, nx = Math.sin(r), nz = Math.cos(r);
    df.push((nx * LX + nz * LZ) - LZ); db.push((-nx * LX - nz * LZ) - LZ);
  }
  const n = strips.length, at = (v, i) => v[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < n; i++) {
    const fl = (at(df, i - 1) + df[i]) / 2, fr = (df[i] + at(df, i + 1)) / 2, bl = (at(db, i - 1) + db[i]) / 2, br = (db[i] + at(db, i + 1)) / 2;
    lightFor(strips[i].lf, fl, fr);
    lightFor(strips[i].lb, br, bl);   // the back face is mirrored: its left edge is the strip's outer end
  }
  const prog = -theta / 180, c = Math.cos(theta * Math.PI / 180);
  leaf.style.setProperty("--gf", Math.max(0, c).toFixed(3)); leaf.style.setProperty("--gb", Math.max(0, -c).toFixed(3));
  // paper leaves move the stacks; boards move the whole book on the desk (easing in and out, like a hand sliding it)
  const sm = prog * prog * (3 - 2 * prog);
  if (!board) setStacks(leafK - 1 + prog);
  else if (leafK === 0) { setShift(-PW / 2 * (1 - sm)); setStacks(0); boardShadow(dsL, prog); }
  else { setShift(PW / 2 * sm); setStacks(L); boardShadow(dsR, 1 - prog); }
  const top = board ? 3 : 2.2;   // flat top pages sit at stack + 1px; the moving sheet must clear them
  const hz = rt * (1 - prog) + lt * prog + top;
  leaf.style.transform = `translateZ(${hz.toFixed(2)}px)`;
  // shadow thrown by the lifted sheet
  const mid = (theta + curl * 0.5) * Math.PI / 180;
  const h = PW * Math.abs(Math.sin(mid)), w = PW * Math.abs(Math.cos(mid));
  const lifted = Math.abs(Math.sin(-theta * Math.PI / 180));
  const op = Math.min(0.42, 0.04 + lifted * 0.5) * (1 - Math.min(1, h / PW) * 0.45);
  const blur = (3 + h * 0.06).toFixed(1);
  const onRight = Math.cos(mid) >= 0;
  const tgt = onRight ? castR : castL, other = onRight ? castL : castR;
  tgt.style.transform = `translateX(${(h * (onRight ? 0.1 : 0.06)).toFixed(1)}px) scaleX(${((w + h * 0.22) / 560).toFixed(4)})`;
  tgt.style.filter = `blur(${blur}px)`; tgt.style.opacity = (prog < 0.002 || prog > 0.998) ? 0 : op.toFixed(3); other.style.opacity = 0;
}

// a board's desk shadow fades in as it comes down onto the desk (and out as it lifts off)
function boardShadow(el, down) {
  el.classList.remove("hidden");
  const t = Math.max(0, Math.min(1, (down - .55) / .45)); el.style.opacity = (t * t * (3 - 2 * t)).toFixed(3);
}

// ---------- motion: one loop; the bend is a spring driven by how fast the sheet moves ----------
const ease = t => 0.6 * (0.5 - 0.5 * Math.cos(Math.PI * t)) + 0.4 * (t + 0.7 * Math.sin(2 * Math.PI * t) / (2 * Math.PI));
let mode = "idle", th = 0, thv = 0, curl = 0, cv = 0, tw = null, sp = null, dragT = 0, onDone = null, queued = 0, last = performance.now();

function frame() {
  const now = performance.now();
  const dt = Math.max(0, Math.min(34, now - last)); last = now;
  if (mode !== "idle" && mode !== "corner") {   // "corner": the corner fold (corner.js) is driving
    const prev = th;
    if (mode === "tween") {
      const t = Math.max(0, Math.min(1, (now - tw.t0) / tw.dur));
      th = tw.from + (tw.to - tw.from) * ease(t);
      if (t >= 1) { th = tw.to; mode = "settle"; }
    } else if (mode === "spring") {
      for (let s = 0; s < 4; s++) {
        const h = dt / 4, k = 0.00012, c = 2 * Math.sqrt(k);
        thv += (-k * (th - sp.target) - c * thv) * h; th += thv * h;
        if (th < -180) { th = -180; thv = 0; } if (th > 0) { th = 0; thv = 0; }
      }
      if (Math.abs(th - sp.target) < 0.15 && Math.abs(thv) < 0.004) { th = sp.target; mode = "settle"; }
    } else if (mode === "drag") {
      th += (dragT - th) * (1 - Math.exp(-dt / 45));
    }
    const vel = (th - prev) / Math.max(1, dt);
    lastVel = Math.abs(vel) > .02 ? Math.abs(vel) : lastVel * .9;
    window.FlatlaySound?.turn(Math.abs(vel), board, Math.abs(cv) * 1.2 + Math.abs(vel) * .15);   // crackle follows how fast the sheet bends
    if (!board && (prev > -90) !== (th > -90)) window.FlatlaySound?.flip(Math.abs(vel));   // the page passing upright
    const target = Math.max(-44, Math.min(44, -vel * 120));
    for (let s = 0; s < 4; s++) { const h = dt / 4, k = 0.0006, c = 0.038; cv += (-k * (curl - target) - c * cv) * h; curl += cv * h; }
    curl = Math.max(-180 - th, Math.min(-th, curl));
    if (board) { curl = 0; cv = 0; }
    pose(th, curl);
    if (mode === "settle" && Math.abs(curl) < 0.05 && Math.abs(cv) < 0.0008) { mode = "idle"; const d = onDone; onDone = null; d && d(); }
  }
  requestAnimationFrame(frame);
}

let lastVel = 0;
function finish(s) {
  window.FlatlaySound?.land(board, lastVel); lastVel = 0;
  if (narrow && s !== spread) focus = s > spread ? (s === 1 ? 1 : -1) : (s === LAST - 1 ? -1 : 1);   // keep reading in order
  curl = cv = thv = 0; showSpread(s);
  // a queued run stops at the boards: opening or closing a cover takes its own deliberate press
  if ((queued > 0 && isBoard(spread)) || (queued < 0 && isBoard(spread - 1))) queued = 0;
  if (queued > 0) { queued--; next(true); } else if (queued < 0) { queued++; prev(true); }
}
function turn(from, to, dur, done) { window.FlatlaySound?.lift(board); th = from; tw = { from, to, t0: performance.now(), dur }; onDone = done; mode = "tween"; }
// presses made while a sheet is moving are queued (not dropped); a queued run riffles faster
let rush = 0.62;   // how much faster queued turns run; a riffle drops it further
const durFor = (k, rushed) => (isBoard(k) ? 1250 : 1050) * (rushed ? rush : 1);
// opposite presses cancel one for one; returns false when the press was refused (queue full)
const CAP = rushed => rushed ? 20 : 8;   // a riffle may queue a whole book's worth
function next(rushed) {
  if (mode !== "idle") { if (queued >= CAP(rushed)) return false; queued++; return true; }
  if (spread >= LAST) { queued = 0; nudge(1); return false; }
  if (narrow && spread > 0 && focus === -1 && spread < LAST) { focus = 1; panFor(spread); return true; }   // read the right-hand page first
  const k = spread;
  if (narrow) { focus = k + 1 === 1 ? 1 : -1; panFor(k + 1); }
  buildLeaf(k); curl = cv = 0; turn(0, -180, durFor(k, rushed || queued > 0), () => finish(k + 1));
  return true;
}
function prev(rushed) {
  if (mode !== "idle") { if (queued <= -CAP(rushed)) return false; queued--; return true; }
  if (spread <= 0) { queued = 0; nudge(-1); return false; }
  if (narrow && spread < LAST && focus === 1 && spread > 1) { focus = -1; panFor(spread); return true; }
  const k = spread - 1;
  if (narrow) { focus = k === LAST - 1 ? -1 : 1; panFor(k); }
  buildLeaf(k); curl = cv = 0; turn(-180, 0, durFor(k, rushed || queued < 0), () => finish(k));
  return true;
}
function nudge(d) { book.animate([{ transform: `translateX(var(--bx))` }, { transform: `translateX(calc(var(--bx) + ${d * 8}px))` }, { transform: `translateX(var(--bx))` }], { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)" }); }

// a closed book invites you in: hovering the cover lifts it a few degrees, moving away lets it settle
let hoverTh = 0, hoverTarget = 0, hoverRaf = 0;
const closedNow = () => spread === 0 || spread === LAST;
function stepHover() {
  hoverRaf = 0;
  if (mode !== "idle" || !closedNow()) { hoverTh = hoverTarget = 0; return; }
  hoverTh += (hoverTarget - hoverTh) * .16; if (Math.abs(hoverTarget - hoverTh) < .004) hoverTh = hoverTarget;
  const a = 7 * hoverTh; pose(spread === 0 ? -a : -180 + a, 0);
  if (hoverTh !== hoverTarget) hoverRaf = requestAnimationFrame(stepHover);
}
function coverHover(on) { const t = on ? 1 : 0; if (t === hoverTarget) return; hoverTarget = t; if (!hoverRaf) hoverRaf = requestAnimationFrame(stepHover); }
addEventListener("pointermove", e => {
  if (e.buttons || mode !== "idle" || !closedNow() || e.pointerType !== "mouse") return coverHover(false);
  const r = book.getBoundingClientRect(), mid = r.left + r.width / 2, sq = 13 * r.width / (2 * PW);
  const onBoard = e.clientY > r.top - sq && e.clientY < r.bottom + sq && (spread === 0 ? e.clientX > mid && e.clientX < r.right + sq : e.clientX < mid && e.clientX > r.left - sq);
  coverHover(onBoard && !e.target.closest?.(".cvline"));   // writing on the cover keeps it flat
}, { passive: true });
document.addEventListener("pointerleave", () => coverHover(false));
addEventListener("pointerdown", () => { hoverTarget = hoverTh = 0; }, true);   // a press takes over from the hover

// two views, one toggle (a taped label at the bottom of the desk; V switches too)
let view = "desk";
try { view = localStorage.getItem("flatlay.view") || "desk"; } catch (_) {}
function setView(v) {
  view = v; document.body.classList.toggle("view-notebook", v === "notebook");
  try { localStorage.setItem("flatlay.view", v); } catch (_) {}
  const t = document.getElementById("viewToggle"); if (t) t.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.view === v));
  fit();
}
(() => {
  const t = document.createElement("div"); t.id = "viewToggle";
  t.innerHTML = `<button data-view="desk">desk</button><button data-view="notebook">notebook</button>`;
  document.body.appendChild(t);
  for (const ev of ["pointerdown", "pointerup"]) t.addEventListener(ev, e => e.stopPropagation());
  t.addEventListener("click", e => { const b = e.target.closest("button"); if (b) { setView(b.dataset.view); window.FlatlaySound?.slide(); } });
  setView(view);
})();
addEventListener("keydown", e => { if ((e.key === "v" || e.key === "V") && !e.metaKey && !e.ctrlKey && !document.activeElement?.isContentEditable) setView(view === "desk" ? "notebook" : "desk"); });
// the hint is for the first moment only: it fades once you've started
let hintT = 0;
for (const ev of ["pointerdown", "keydown"]) addEventListener(ev, () => { if (!hintT) hintT = setTimeout(() => document.body.classList.add("hint-gone"), 3500); }, { capture: true, passive: true });
addEventListener("keydown", e => {
  const fwd = ["ArrowRight", "ArrowDown", " "].includes(e.key), back = ["ArrowLeft", "ArrowUp"].includes(e.key);
  if (!fwd && !back) return;
  e.preventDefault();
  if (e.repeat) return;   // holding a key doesn't flip the whole book
  fwd ? next(false) : prev(false);
});

// ---------- drag / tap ----------
let drag = null;
const bookX = e => { const r = book.getBoundingClientRect(), s = r.width / (PW * 2); return { x: (e.clientX - r.left) / s, s }; };
addEventListener("pointermove", e => {
  if (!drag) return;
  if (drag.swipe) { if (Math.hypot(e.clientX - drag.cx, e.clientY - drag.cy) > 12) drag.moved = true; return; }
  const dx = bookX(e).x - drag.bx0;   // in book px, so a resize mid-drag doesn't jump the page
  if (Math.abs(dx) > 5) drag.moved = true;
  drag.samples.push([performance.now(), e.clientX]); if (drag.samples.length > 8) drag.samples.shift();
  const p = Math.max(0, Math.min(1, (drag.side === 1 ? -dx : dx) / (PW * 1.1)));
  const q = 0.035 + 0.965 * p;
  dragT = drag.side === 1 ? -180 * q : -180 * (1 - q);
});
addEventListener("pointerdown", e => {
  if (mode !== "idle" || e.button > 0) return;   // right / middle clicks never turn pages
  const r = book.getBoundingClientRect(), s = r.width / (PW * 2);
  const gutterX = r.left + r.width / 2;
  // when closed, any touch on the book means "open" (front) or "go back" (back)
  let side = e.clientX > gutterX ? 1 : -1;
  if (spread === 0) side = 1; if (spread === LAST) side = -1;
  // a closed book is one board on the desk: only that half counts
  const xl = spread === 0 ? gutterX - 4 : r.left - 20, xr = spread === LAST ? gutterX + 4 : r.right + 20;
  const inBook = e.clientY > r.top - 20 && e.clientY < r.bottom + 20 && e.clientX > xl && e.clientX < xr;
  if (!inBook) return;
  if (narrow && spread > 0 && spread < LAST) {   // one page at a time: tap or swipe, the camera follows
    drag = { swipe: true, cx: e.clientX, cy: e.clientY, moved: false, t: performance.now() }; return;
  }
  if ((side === 1 && spread >= LAST) || (side === -1 && spread <= 0)) { nudge(side); return; }
  const k = side === 1 ? spread : spread - 1;
  buildLeaf(k); curl = cv = thv = 0;
  th = side === 1 ? 0 : -180; dragT = side === 1 ? -6.3 : -173.7;
  drag = { side, k, x0: e.clientX, bx0: (e.clientX - r.left) / s, s, moved: false, samples: [[performance.now(), e.clientX]] };
  mode = "drag"; window.FlatlaySound?.lift(board);
});
function release(e) {
  if (!drag) return;
  const d = drag; drag = null;
  const cancelled = e.type === "pointercancel";   // the system took the touch (or it became a two-finger tap): never a turn
  if (d.swipe) {
    if (cancelled) return;
    const dx = e.clientX - d.cx;
    if (d.moved && Math.abs(dx) > 30) dx < 0 ? next(false) : prev(false);
    else if (!d.moved) e.clientX < innerWidth * .28 ? prev(false) : next(false);
    return;
  }
  const p = d.side === 1 ? -th / 180 : 1 + th / 180;
  // flick: the finger's speed over its last ~100ms, in book px/ms, toward completing the turn
  const now = performance.now(), recent = d.samples.filter(([t]) => now - t < 110);
  const v = recent.length > 1 ? (recent[recent.length - 1][1] - recent[0][1]) / d.s / Math.max(1, recent[recent.length - 1][0] - recent[0][0]) : 0;
  const vTo = d.side === 1 ? -v : v;
  if (!d.moved && !cancelled) { turn(th, d.side === 1 ? -180 : 0, isBoard(d.k) ? 1150 : 950, () => finish(d.side === 1 ? d.k + 1 : d.k)); return; }
  // pulling back while letting go cancels; otherwise it needs to be past upright, or flicked
  const complete = !cancelled && vTo > -0.2 && (p > 0.5 || vTo > 0.35);
  if (complete && vTo > 0.35) thv = (d.side === 1 ? -1 : 1) * Math.min(0.6, vTo * 0.35);   // carry the flick into the spring
  const target = complete ? (d.side === 1 ? -180 : 0) : (d.side === 1 ? 0 : -180);
  sp = { target }; mode = "spring";
  onDone = () => finish(target === -180 ? d.k + 1 : d.k);
}
let lastTh = 0, lastT = performance.now();
setInterval(() => { if (mode === "drag") { const t = performance.now(); thv = (th - lastTh) / Math.max(1, t - lastT); lastTh = th; lastT = t; } }, 40);
addEventListener("pointerup", release);
addEventListener("pointercancel", release);

// settings: change the paper, rebuild the page faces, redraw
function setPaper(all, pages) {
  if (all) paper.all = all; if (pages) paper.pages = pages;
  for (let f = 3; f <= PAGE_COUNT + 2; f++) F[f] = pageSheet(f);
  if (mode === "idle") showSpread(spread);
}

// ---------- boot (+ ?spread=n, ?k=n&theta=deg&curl=deg for static checks) ----------
const q = new URLSearchParams(location.search);
if (q.has("k")) { const k = +q.get("k"); spread = k; showSpread(Math.min(LAST, Math.max(0, k))); buildLeaf(k); pose(+q.get("theta"), +(q.get("curl") || 0)); }
else {
  let s0 = q.has("spread") ? +q.get("spread") : 0;
  if (!q.has("spread")) try { s0 = +(localStorage.getItem(SPREAD_KEY) || 0) || 0; } catch (_) {}   // reopen where you left off
  showSpread(Math.max(0, Math.min(LAST, s0)));
}
requestAnimationFrame(frame);

// a small window onto the notebook for the sticker layer
window.notebook = {
  PW, PH,
  idle: () => mode === "idle",
  spread: () => spread,
  closed: () => spread === 0 || spread === LAST,
  refresh: () => { if (mode === "idle") showSpread(spread); },
  fit, setPaper, paper,
  LAST, pages: PAGE_COUNT, firstFace: 3, lastFace: PAGE_COUNT + 2,
  isPageFace: f => f >= 3 && f <= PAGE_COUNT + 2,
  // jump straight to a spread (home, after adding pages); false while a page is moving
  next: () => next(), prev: () => prev(),
  goTo: s => { if (mode !== "idle") return false; showSpread(Math.max(0, Math.min(LAST, s))); return true; },
};
