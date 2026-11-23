// Fold engine: paper folding along a line, seen from above.
// Pull corner C of a flat rectangle to point T. The crease is the perpendicular bisector of C→T;
// everything on C's side of it folds over, i.e. is reflected across the crease.
// Used for page corners now, sticker peels later.
const Fold = (() => {
  const dot = (a, b) => a.x * b.x + a.y * b.y;
  // clip a convex polygon to the half-plane f(p) <= 0
  function clip(poly, f) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
      if (fa <= 0) out.push(a);
      if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) { const t = fa / (fa - fb); out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); }
    }
    return out;
  }
  // box: {x0,y0,x1,y1}. Returns the folded region (in flat coords), the crease, and the reflection.
  function geom(box, C, T) {
    const d = Math.hypot(T.x - C.x, T.y - C.y);
    if (d < 0.5) return null;
    const n = { x: (T.x - C.x) / d, y: (T.y - C.y) / d }, m = { x: (C.x + T.x) / 2, y: (C.y + T.y) / 2 };
    const f = p => dot({ x: p.x - m.x, y: p.y - m.y }, n);
    const rect = [{ x: box.x0, y: box.y0 }, { x: box.x1, y: box.y0 }, { x: box.x1, y: box.y1 }, { x: box.x0, y: box.y1 }];
    const folded = clip(rect, f);
    if (folded.length < 3) return null;
    const rest = clip(rect, p => -f(p));   // the part that stays flat
    const k = 2 * dot(m, n);
    // reflection R(p) = (I - 2nnᵀ)p + 2(m·n)n, as [a b c d e f] (CSS matrix order)
    const R = [1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.y, 1 - 2 * n.y * n.y, k * n.x, k * n.y];
    const reflect = p => ({ x: R[0] * p.x + R[2] * p.y + R[4], y: R[1] * p.x + R[3] * p.y + R[5] });
    const flap = folded.map(reflect);
    const reach = Math.max(...flap.map(p => f(p)));   // how far the flap extends past the crease
    return { n, m, folded, rest, flap, R, reflect, reach };
  }
  // compose two CSS-order affine matrices: A ∘ B (apply B, then A)
  const mul = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3],
    A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
  // keep a pulled corner physically possible: the spine edge can't stretch
  function constrain(T, anchors) {
    let p = { ...T };
    for (let it = 0; it < 3; it++) for (const { at, r } of anchors) {
      const dx = p.x - at.x, dy = p.y - at.y, d = Math.hypot(dx, dy);
      if (d > r) { p = { x: at.x + dx / d * r, y: at.y + dy / d * r }; }
    }
    return p;
  }
  const poly = (pts, ox = 0, oy = 0) => "polygon(" + pts.map(p => `${(p.x - ox).toFixed(2)}px ${(p.y - oy).toFixed(2)}px`).join(",") + ")";
  const svgPts = (pts, ox = 0) => pts.map(p => `${(p.x + ox).toFixed(2)},${p.y.toFixed(2)}`).join(" ");
  return { geom, mul, constrain, poly, svgPts };
})();
