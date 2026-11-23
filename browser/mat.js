// A self-healing cutting mat, drawn as vector art so it stays crisp at any zoom:
// 1cm grid (thin white), 5cm lines (yellow), 45° guides from the corners, ruler ticks + numbers, a fine speckled surface.
// In book px a page is 440 wide (~14.8cm), so 1cm ≈ 30px.
const FlatlayMat = (() => {
  const W = 1080, H = 700, CM = 30, M = 34;   // size, one centimetre, margin to the grid
  const GREEN = "#2f9c80", DEEP = "#22806a", LINE = "rgba(236,250,244,.62)", MAJOR = "#e9d55a";
  function svg() {
    const cols = Math.floor((W - 2 * M) / CM), rows = Math.floor((H - 2 * M) / CM);
    const gx0 = Math.round((W - cols * CM) / 2 + 4), gy0 = Math.round((H - rows * CM) / 2 + 4);   // centred, a touch of room for the ruler numbers
    const gx1 = gx0 + cols * CM, gy1 = gy0 + rows * CM;
    let g = "";
    // grid: thin centimetre lines, a yellow line every 5cm
    for (let i = 0; i <= cols; i++) { const x = gx0 + i * CM, maj = i % 5 === 0; g += `<line x1="${x}" y1="${gy0}" x2="${x}" y2="${gy1}" stroke="${maj ? MAJOR : LINE}" stroke-width="${maj ? 1.3 : .7}" opacity="${maj ? .85 : 1}"/>`; }
    for (let j = 0; j <= rows; j++) { const y = gy0 + j * CM, maj = j % 5 === 0; g += `<line x1="${gx0}" y1="${y}" x2="${gx1}" y2="${y}" stroke="${maj ? MAJOR : LINE}" stroke-width="${maj ? 1.3 : .7}" opacity="${maj ? .85 : 1}"/>`; }
    // 45° guides from the corners
    const d = Math.min(cols, rows) * CM;
    g += `<g stroke="${MAJOR}" stroke-width="1" opacity=".6"><line x1="${gx0}" y1="${gy0}" x2="${gx0 + d}" y2="${gy0 + d}"/><line x1="${gx1}" y1="${gy0}" x2="${gx1 - d}" y2="${gy0 + d}"/></g>`;
    // ruler: millimetre-ish ticks along the top and left edges, numbers every centimetre
    let t = "";
    for (let i = 0; i <= cols * 2; i++) { const x = gx0 + i * CM / 2, L = i % 10 === 0 ? 11 : i % 2 === 0 ? 7 : 4; t += `<line x1="${x}" y1="${gy0 - 3}" x2="${x}" y2="${gy0 - 3 - L}"/>`; }
    for (let j = 0; j <= rows * 2; j++) { const y = gy0 + j * CM / 2, L = j % 10 === 0 ? 11 : j % 2 === 0 ? 7 : 4; t += `<line x1="${gx0 - 3}" y1="${y}" x2="${gx0 - 3 - L}" y2="${y}"/>`; }
    let n = "";
    for (let i = 1; i <= cols; i++) n += `<text x="${gx0 + i * CM}" y="${gy0 - 17}" text-anchor="middle">${i}</text>`;
    for (let j = 1; j <= rows; j++) n += `<text x="${gx0 - 17}" y="${gy0 + j * CM + 3}" text-anchor="middle">${j}</text>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
      <defs>
        <filter id="speck" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7"/>
          <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .07 0"/></filter>
        <radialGradient id="light" cx="22%" cy="12%" r="95%"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></radialGradient>
        <clipPath id="r"><rect width="${W}" height="${H}" rx="14"/></clipPath>
      </defs>
      <g clip-path="url(#r)">
        <rect width="${W}" height="${H}" fill="${DEEP}"/>
        <rect x="${gx0 - 30}" y="${gy0 - 30}" width="${gx1 - gx0 + 46}" height="${gy1 - gy0 + 46}" rx="6" fill="${GREEN}"/>
        <rect width="${W}" height="${H}" filter="url(#speck)"/>
        ${g}
        <g stroke="${MAJOR}" stroke-width=".9" opacity=".9">${t}</g>
        <g fill="${MAJOR}" font-family="DM Mono, ui-monospace, monospace" font-size="8.5" opacity=".92">${n}</g>
        <text x="${gx0 + 8}" y="${gy1 + 22}" fill="${MAJOR}" font-family="DM Mono, ui-monospace, monospace" font-size="10" letter-spacing="2.4" opacity=".85">A3 · SELF-HEALING · CM</text>
        <rect width="${W}" height="${H}" fill="url(#light)"/>
        <rect x=".75" y=".75" width="${W - 1.5}" height="${H - 1.5}" rx="13.5" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="1.5"/>
      </g>
    </svg>`;
  }
  const url = "data:image/svg+xml;utf8," + encodeURIComponent(svg());
  return { url, aspect: H / W };
})();
window.FlatlayMat = FlatlayMat;
