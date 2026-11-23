// Marker doodles: a hand-drawn wall of mugs (pink, marigold, cobalt, olive, tomato), like a print in a warm apartment.
// Drawn once as a seeded SVG tile with a wobble filter, used for the endpapers (and anything else that wants it).
(() => {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, R = (a, b) => a + rnd() * (b - a);
  const INK = ["#db3a26", "#f4c430", "#2e6ad1", "#db3a26", "#2e6ad1", "#f4c430", "#db3a26", "#2e6ad1"];   // tomato, sunshine, crayon
  function mug(cx, cy, s, c, i) {
    const w = 46 * s, h = 50 * s, x = cx - w / 2, y = cy - h / 2, filled = i % 3 !== 1, striped = i % 4 === 2;
    let g = `<g transform="rotate(${R(-14, 14).toFixed(1)} ${cx} ${cy})" stroke="${c}" stroke-width="${(3.4 * s).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" fill="none">`;
    // body: slightly tapered, rounded bottom
    const body = `M${x} ${y + 6 * s} Q${x + 2 * s} ${y + h} ${cx} ${y + h} Q${x + w - 2 * s} ${y + h} ${x + w} ${y + 6 * s}`;
    if (filled) g += `<path d="${body} Z" fill="${c}" fill-opacity=".78" stroke="none"/>`;
    g += `<path d="${body}"/>`;
    g += `<ellipse cx="${cx}" cy="${y + 6 * s}" rx="${w / 2}" ry="${7 * s}"/>`;                                   // rim
    g += `<ellipse cx="${cx}" cy="${y + 7 * s}" rx="${w / 2 - 6 * s}" ry="${4.2 * s}" fill="${filled ? "#fbf3e2" : c}" fill-opacity="${filled ? .9 : .5}"/>`;   // what's inside
    g += `<path d="M${x + w - 1 * s} ${y + 16 * s} q${16 * s} ${-2 * s} ${13 * s} ${14 * s} q${-3 * s} ${10 * s} ${-15 * s} ${8 * s}"/>`;   // handle
    if (striped) for (let k = 1; k < 5; k++) { const sx = x + w * k / 5; g += `<path d="M${sx} ${y + 14 * s} L${sx + (k - 2.5) * .6 * s} ${y + h - 6 * s}"/>`; }
    else if (i % 3 === 0) g += `<circle cx="${cx - 7 * s}" cy="${cy + 6 * s}" r="${2.2 * s}" fill="#fbf3e2" stroke="none"/><circle cx="${cx + 5 * s}" cy="${cy + 8 * s}" r="${2.2 * s}" fill="#fbf3e2" stroke="none"/>`;
    return g + `</g>`;
  }
  function tile(size = 420) {
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <filter id="wob" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="3.2"/></filter><g filter="url(#wob)">`;
    const pts = [[70, 70], [210, 52], [345, 88], [128, 190], [282, 205], [60, 318], [200, 338], [350, 318]];
    pts.forEach(([x, y], i) => { for (const dx of [0, -size, size]) for (const dy of [0, -size, size]) if (Math.abs(x + dx - size / 2) < size * .8 && Math.abs(y + dy - size / 2) < size * .8) s += mug(x + dx, y + dy, R(.95, 1.25), INK[i % INK.length], i); });
    return s + `</g></svg>`;
  }
  const url = `url("data:image/svg+xml;utf8,${encodeURIComponent(tile())}")`;
  document.documentElement.style.setProperty("--doodles", url);
  const css = document.createElement("style");
  css.textContent = `
    html.endpaper-doodles .endpaper { background: var(--doodles) 0 0 / 300px, #fffcf3; }
    html.endpaper-doodles .endpaper::before { opacity: .5; }`;
  document.head.appendChild(css);
})();
