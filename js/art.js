// 게임판 그림 (SVG 문자열). 로우폴리 섬, 플라스틱 건물, 배, 깃발.
export const OUT = '#4A3520';

export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function mix(c, f) {
  let r = parseInt(c.slice(1, 3), 16), g = parseInt(c.slice(3, 5), 16), b = parseInt(c.slice(5, 7), 16);
  const m = v => f >= 0 ? v + (255 - v) * f : v * (1 + f);
  const h = v => Math.max(0, Math.min(255, Math.round(m(v)))).toString(16).padStart(2, '0');
  return '#' + h(r) + h(g) + h(b);
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const f1 = n => (Math.round(n * 10) / 10).toString();
const pts = P => P.map(([a, b]) => f1(a) + ',' + f1(b)).join(' ');

export const DEFS = '<defs>' +
  '<linearGradient id="gl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.75"/><stop offset="0.38" stop-color="#FFFFFF" stop-opacity="0.12"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient>' +
  '<linearGradient id="gd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.28"/></linearGradient>' +
  '<radialGradient id="sh"><stop offset="0" stop-color="#062F4A" stop-opacity="0.55"/><stop offset="0.6" stop-color="#062F4A" stop-opacity="0.28"/><stop offset="1" stop-color="#062F4A" stop-opacity="0"/></radialGradient>' +
  '<radialGradient id="vg" cx="0.35" cy="0.3" r="0.85"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.16"/><stop offset="0.6" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="1" stop-color="#03263F" stop-opacity="0.35"/></radialGradient>' +
  '</defs>';

const LIGHT = [-0.62, -0.78];
function shadeBy(c, nx, ny, k = 0.22) {
  const d = -(nx * LIGHT[0] + ny * LIGHT[1]);
  return mix(c, k * d);
}

function outline(x, y, rx, ry, seed, n = 10, jit = 0.1) {
  const r = rng(seed);
  const P = [];
  for (let i = 0; i < n; i++) {
    const a = 2 * Math.PI * i / n + 0.2;
    P.push([x + Math.cos(a) * rx * (1 + (r() * 2 - 1) * jit), y + Math.sin(a) * ry * (1 + (r() * 2 - 1) * jit)]);
  }
  return P;
}
const scaleP = (P, cx, cy, s, dy = 0) => P.map(([a, b]) => [cx + (a - cx) * s, cy + (b - cy) * s + dy]);

export function island(x, y, rx = 40, ry = 19, grass = true) {
  const seed = Math.round(x * 7 + y * 13);
  const P = outline(x, y, rx, ry, seed);
  const [top, cliff, edge] = grass ? ['#62B536', '#D69E58', '#3B7420'] : ['#F3D38B', '#D6A15A', '#A87A36'];
  const h = 12, n = P.length;
  let g = `<ellipse cx="${x + 18}" cy="${y + 20}" rx="${f1(rx * 1.35)}" ry="${f1(ry * 1.45)}" fill="url(#sh)"/>`;
  g += `<polygon points="${pts(scaleP(P, x, y, 1.38, 12))}" fill="#55D2E3" opacity="0.8"/>`;
  g += `<polygon points="${pts(scaleP(P, x, y, 1.2, 11))}" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linejoin="round" opacity="0.9"/>`;
  g += `<polygon points="${pts(scaleP(P, x, y, 1.12, h - 1))}" fill="#F4D894" stroke="#D9B367" stroke-width="0.8"/>`;
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n];
    if (a[1] < y - 2 && b[1] < y - 2) continue;
    let nx = b[1] - a[1], ny = -(b[0] - a[0]);
    const L = Math.hypot(nx, ny) || 1;
    const col = shadeBy(cliff, nx / L, ny / L, 0.3);
    g += `<polygon points="${pts([a, b, [b[0], b[1] + h], [a[0], a[1] + h]])}" fill="${col}" stroke="${col}" stroke-width="0.6" stroke-linejoin="round"/>`;
  }
  const cx = x - rx * 0.12, cy = y - ry * 0.25;
  const r2 = rng(seed + 5);
  const Q = P.map(([a, b]) => [cx + (a - cx) * 0.55 + (r2() * 4 - 2), cy + (b - cy) * 0.55 - 3]);
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], qa = Q[i], qb = Q[(i + 1) % n];
    for (const tri of [[a, b, qb], [a, qb, qa]]) {
      const mx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3 - cx, my = (tri[0][1] + tri[1][1] + tri[2][1]) / 3 - cy;
      const L = Math.hypot(mx, my * 1.8) || 1;
      const col = mix(shadeBy(top, mx / L, my * 1.8 / L, 0.26), (r2() - 0.5) * 0.08);
      g += `<polygon points="${pts(tri)}" fill="${col}" stroke="${col}" stroke-width="0.7" stroke-linejoin="round"/>`;
    }
    const mx = (qa[0] + qb[0]) / 2 - cx, my = (qa[1] + qb[1]) / 2 - cy;
    const L = Math.hypot(mx, my * 1.8) || 1;
    const col = shadeBy(mix(top, 0.06), mx / L, my * 1.8 / L, 0.3);
    g += `<polygon points="${pts([[cx, cy - 4], qa, qb])}" fill="${col}" stroke="${col}" stroke-width="0.7" stroke-linejoin="round"/>`;
  }
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n];
    if ((a[0] + b[0]) / 2 < x + rx * 0.1 && (a[1] + b[1]) / 2 < y + ry * 0.2)
      g += `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="1.4" stroke-linecap="round"/>`;
  }
  g += `<polygon points="${pts(P)}" fill="none" stroke="${edge}" stroke-width="1" stroke-linejoin="round" opacity="0.7"/>`;
  return g;
}

export function P(c) {
  return { top: mix(c, 0.28), front: c, side: mix(c, -0.28), roof: mix(c, 0.12), edge: mix(c, -0.55), hi: mix(c, 0.55) };
}

function box(x0, y0, w, h, dx, dy, p) {
  return `<polygon points="${x0 + w},${y0} ${x0 + w + dx},${y0 + dy} ${x0 + w + dx},${y0 + h + dy} ${x0 + w},${y0 + h}" fill="${p.side}" stroke="${p.edge}" stroke-width="0.8" stroke-linejoin="round"/>` +
    `<polygon points="${x0},${y0} ${x0 + dx},${y0 + dy} ${x0 + w + dx},${y0 + dy} ${x0 + w},${y0}" fill="${p.top}" stroke="${p.edge}" stroke-width="0.8" stroke-linejoin="round"/>` +
    `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="${p.front}" stroke="${p.edge}" stroke-width="0.8"/>` +
    `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="url(#gl)"/>` +
    `<polygon points="${x0 + w},${y0} ${x0 + w + dx},${y0 + dy} ${x0 + w + dx},${y0 + h + dy} ${x0 + w},${y0 + h}" fill="url(#gd)"/>` +
    `<polygon points="${x0},${y0} ${x0 + dx},${y0 + dy} ${x0 + w + dx},${y0 + dy} ${x0 + w},${y0}" fill="#FFFFFF" opacity="0.18"/>`;
}

function gable(x0, y0, w, dx, dy, rh, p, tex = true, over = 2) {
  const a = x0 - over, b = x0 + w + over;
  const rx0 = a + dx / 2, ry0 = y0 + dy / 2 - rh, rx1 = b + dx / 2;
  let s = `<polygon points="${b},${y0} ${b + dx},${y0 + dy} ${rx1},${ry0}" fill="${p.side}" stroke="${p.edge}" stroke-width="0.8" stroke-linejoin="round"/>` +
    `<polygon points="${a},${y0} ${b},${y0} ${rx1},${ry0} ${rx0},${ry0}" fill="${p.roof}" stroke="${p.edge}" stroke-width="0.8" stroke-linejoin="round"/>`;
  if (tex) {
    for (const t of [0.33, 0.66]) {
      const yy = y0 + (ry0 - y0) * t, xx = (rx0 - a) * t;
      s += `<line x1="${f1(a + xx)}" y1="${f1(yy)}" x2="${f1(b + xx)}" y2="${f1(yy)}" stroke="${p.edge}" stroke-opacity="0.35" stroke-width="0.7"/>`;
    }
    for (let i = 1; i < 6; i++) {
      const xa = a + (b - a) * i / 6;
      s += `<line x1="${f1(xa)}" y1="${y0}" x2="${f1(xa + (rx0 - a))}" y2="${f1(ry0)}" stroke="${p.edge}" stroke-opacity="0.25" stroke-width="0.6"/>`;
    }
  }
  s += `<line x1="${f1(rx0)}" y1="${f1(ry0)}" x2="${f1(rx1)}" y2="${f1(ry0)}" stroke="${p.hi}" stroke-width="1.2" opacity="0.8"/>`;
  return s;
}

const cast = (w, hgt) => {
  const L = hgt * 0.8;
  return `<polygon points="${-w / 2},0 ${w / 2},0 ${w / 2 + L},${L * 0.38} ${-w / 2 + L * 0.6},${L * 0.38}" fill="#0B3A1A" opacity="0.22"/>`;
};
const softShadow = w => `<ellipse cx="4" cy="1" rx="${w}" ry="${w * 0.35}" fill="#000000" opacity="0.18"/>`;

export function villa(x, y, c, s = 1.55) {
  const p = P(c);
  let g = cast(18, 22) + softShadow(15) + box(-10, -10, 16, 10, 8, -5, p) + gable(-10, -10, 16, 8, -5, 8, p);
  g += `<rect x="1" y="-22" width="3.5" height="5" fill="${p.front}" stroke="${p.edge}" stroke-width="0.7"/><rect x="1" y="-22.5" width="3.5" height="1.5" fill="${p.top}"/>`;
  g += `<line x1="-9.3" y1="-9.5" x2="-9.3" y2="-0.5" stroke="${p.hi}" stroke-width="1.2" opacity="0.7"/>`;
  return `<g transform="translate(${x},${y}) scale(${s})">${g}</g>`;
}

export function building(x, y, c, s = 1.32) {
  const p = P(c);
  let g = cast(28, 28) + softShadow(22) + box(-16, -14, 26, 14, 9, -6, p);
  for (let i = 1; i < 6; i++) {
    const xx = -16 + 26 * i / 6;
    g += `<line x1="${f1(xx)}" y1="-12" x2="${f1(xx)}" y2="-1" stroke="${p.edge}" stroke-opacity="0.35" stroke-width="0.9"/>`;
  }
  g += gable(-16, -14, 26, 9, -6, 10, p, false);
  for (const bx of [-9, 2]) {
    const by = -19;
    g += `<polygon points="${bx},${by} ${bx + 6},${by} ${bx + 6},${by - 4} ${bx + 3},${by - 8} ${bx},${by - 4}" fill="${p.front}" stroke="${p.edge}" stroke-width="0.7" stroke-linejoin="round"/>` +
      `<polygon points="${bx + 3},${by - 8} ${bx + 6},${by - 4} ${bx + 8},${by - 5.5} ${bx + 5},${by - 9.5}" fill="${p.side}" stroke="${p.edge}" stroke-width="0.6"/>`;
  }
  g += `<line x1="-15.3" y1="-13.5" x2="-15.3" y2="-0.5" stroke="${p.hi}" stroke-width="1.3" opacity="0.7"/>`;
  return `<g transform="translate(${x},${y}) scale(${s})">${g}</g>`;
}

export function hotel(x, y, c, s = 1.15) {
  const p = P(c);
  let g = cast(20, 60) + softShadow(18);
  g += box(-12, -9, 20, 9, 8, -5, p) + box(-9, -24, 14, 15, 6, -4, p) + box(-7, -44, 10, 20, 5, -3, p) + box(-5, -54, 6, 10, 4, -2.5, p);
  for (const xx of [-4, -1, 2]) g += `<line x1="${xx}" y1="-42" x2="${xx}" y2="-26" stroke="${p.edge}" stroke-opacity="0.35" stroke-width="0.8"/>`;
  g += `<polygon points="-3.5,-54 0.5,-54 1.5,-56 -0.5,-67 -2.5,-56" fill="${p.front}" stroke="${p.edge}" stroke-width="0.7" stroke-linejoin="round"/>`;
  g += `<circle cx="-0.6" cy="-67" r="1.4" fill="${p.hi}"/>`;
  g += `<line x1="-6.3" y1="-43" x2="-6.3" y2="-25" stroke="${p.hi}" stroke-width="1.3" opacity="0.7"/>`;
  return `<g transform="translate(${x},${y}) scale(${s})">${g}</g>`;
}

export function palm(x, y, s = 1) {
  let g = `<g transform="translate(${x},${y}) scale(${s})"><polygon points="0,0 22,7 24,9 2,2" fill="#0B3A1A" opacity="0.18"/>`;
  g += '<path d="M-1.5 0 Q 2.5 -12 -2 -24 L0 -24 Q 4.5 -12 1.5 0 Z" fill="#9A6233"/><path d="M0 -24 Q 4.5 -12 1.5 0 L0.5 0 Q3 -12 -0.5 -24Z" fill="#6E4320"/>';
  for (const [ang, ln, col] of [[-160, 16, '#3E9E46'], [-20, 16, '#4FBF5A'], [-110, 13, '#58C766'], [-60, 14, '#47B151'], [160, 12, '#2F8A3A']]) {
    const a = ang * Math.PI / 180;
    const ex = Math.cos(a) * ln, ey = -24 + Math.sin(a) * ln * 0.7 + 4;
    const px = -Math.sin(a) * 3.5, py = Math.cos(a) * 3.5;
    g += `<polygon points="-1,-24 ${f1(ex + px)},${f1(ey + py)} ${f1(ex)},${f1(ey + 3)}" fill="${mix(col, -0.15)}"/><polygon points="-1,-24 ${f1(ex - px)},${f1(ey - py)} ${f1(ex)},${f1(ey + 3)}" fill="${col}"/>`;
  }
  return g + '<circle cx="-2" cy="-23" r="1.9" fill="#6E4320"/><circle cx="1.5" cy="-22.5" r="1.9" fill="#6E4320"/></g>';
}

export function tree(x, y, s = 1, c = '#5DAE3E') {
  const can = [];
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.3; can.push([Math.cos(a) * 10, -16 + Math.sin(a) * 10]); }
  let g = `<g transform="translate(${x},${y}) scale(${s})"><ellipse cx="6" cy="1" rx="10" ry="3.5" fill="#000000" opacity="0.2"/><polygon points="-1.5,0 1.5,0 1,-10 -1,-10" fill="#8A5A2E"/>`;
  for (let i = 0; i < 6; i++) {
    const a = can[i], b = can[(i + 1) % 6];
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 + 16;
    const L = Math.hypot(mx, my) || 1;
    const col = shadeBy(c, mx / L, my / L, 0.3);
    g += `<polygon points="0,-17 ${f1(a[0])},${f1(a[1])} ${f1(b[0])},${f1(b[1])}" fill="${col}" stroke="${col}" stroke-width="0.5"/>`;
  }
  return g + '</g>';
}

export function rock(x, y, s = 1) {
  return `<g transform="translate(${x},${y}) scale(${s})"><polygon points="-8,0 -6,-6 0,-9 6,-6 8,0 0,2" fill="#9AA3AD"/><polygon points="-6,-6 0,-9 0,-3 -8,0" fill="#C4CBD2"/><polygon points="0,-3 8,0 0,2 -8,0" fill="#7D8792"/></g>`;
}
export function gem(x, y, c = '#E86BD0', s = 1) {
  return `<g transform="translate(${x},${y}) scale(${s})"><polygon points="0,-10 6,-5 4,1 -4,1 -6,-5" fill="${c}" stroke="${mix(c, -0.45)}" stroke-width="1"/><polygon points="0,-10 2,-5 -2,-5" fill="#FFFFFF" opacity="0.7"/></g>`;
}
export function bush(x, y, s = 1) {
  return `<g transform="translate(${x},${y}) scale(${s})"><circle cx="-4" cy="-3" r="5" fill="#4FA83A"/><circle cx="3" cy="-5" r="6" fill="#5BBB44"/><circle cx="1" cy="-6" r="2.5" fill="#8FDB6A"/></g>`;
}

// 깃발: imgHref(사진)가 있으면 사진, 없으면 배 색 기본 깃발
export function flag(x, y, c, imgHref, style = 0) {
  const p = P(c);
  let s = `<line x1="${x}" y1="${y}" x2="${x}" y2="${y - 34}" stroke="#6B4B2B" stroke-width="2"/><circle cx="${x}" cy="${y - 35}" r="1.8" fill="#FFC531"/>`;
  if (imgHref) {
    s += `<image href="${imgHref}" x="${x}" y="${y - 33}" width="18" height="12" preserveAspectRatio="xMidYMid slice"/><rect x="${x}" y="${y - 33}" width="18" height="12" fill="none" stroke="${p.edge}" stroke-width="0.9"/>`;
  } else {
    s += `<path d="M${x} ${y - 33} q9 -3 17 0 v12 q-8 -3 -17 0z" fill="${c}" stroke="${p.edge}" stroke-width="0.9"/>`;
    if (style === 0) s += `<circle cx="${x + 8.5}" cy="${y - 27.5}" r="3" fill="#FFFFFF"/>`;
    else if (style === 1) s += `<path d="M${x} ${y - 28} q9 -3 17 0 v3 q-8 -3 -17 0z" fill="#FFFFFF"/>`;
    else s += `<path d="M${x + 8.5} ${y - 32} l1.5 3 3.2 .3 -2.4 2 .8 3 -3.1 -1.7 -3.1 1.7 .8 -3 -2.4 -2 3.2 -.3z" fill="#FFE066"/>`;
  }
  return s;
}

export function ship(c, tag = true) {
  const p = P(c);
  const t = tag ? `<g transform="translate(0,-60)"><rect x="-16" y="-11" width="32" height="20" rx="10" fill="#1D3557"/><text x="0" y="4" text-anchor="middle" font-family="Jua, sans-serif" font-size="13" fill="#FFFFFF">나</text><polygon points="-5,9 5,9 0,15" fill="#1D3557"/></g>` : '';
  return `<ellipse cx="5" cy="6" rx="20" ry="5" fill="url(#sh)"/><path d="M-22 8 q7 3 13 0 M8 9 q7 3 13 0" stroke="#FFFFFF" stroke-width="1.6" fill="none" opacity="0.8"/>` +
    `<ellipse cx="0" cy="4" rx="24" ry="5" fill="#FFFFFF" opacity="0.55"/>` +
    `<path d="M-21 -10 L21 -10 L14 3 L-14 3 Z" fill="${p.side}" stroke="${p.edge}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<path d="M-21 -10 L21 -10 L19 -6 L-19 -6 Z" fill="${p.top}" stroke="${p.edge}" stroke-width="1" stroke-linejoin="round"/>` +
    `<path d="M-19 -9 L19 -9 L13 1 L-13 1 Z" fill="url(#gl)"/>` +
    `<path d="M-17 -5 L17 -5" stroke="${p.hi}" stroke-width="1.4" opacity="0.8"/>` +
    `<line x1="0" y1="-10" x2="0" y2="-44" stroke="#5A3B1E" stroke-width="2.2"/>` +
    `<path d="M2 -42 Q14 -28 20 -13 L2 -13 Z" fill="#FFFFFF" stroke="#7D8A96" stroke-width="1"/>` +
    `<path d="M-2 -38 Q-10 -26 -15 -15 L-2 -15 Z" fill="#EEF3F7" stroke="#7D8A96" stroke-width="1"/>` +
    `<polygon points="0,-44 10,-41 0,-38" fill="${c}"/>` + t;
}

export function shipSvg(c, size = 40) {
  return `<svg width="${size}" height="${size}" viewBox="-26 -48 52 56" aria-hidden="true">${DEFS}${ship(c, false)}</svg>`;
}

export function label(x, y, l1, l2, dot, l2size = 12) {
  const st = 'stroke="#FFFFFF" stroke-width="3.2" paint-order="stroke" stroke-linejoin="round"';
  const d = dot ? `<circle cx="${x - String(l1).length * 6 - 6}" cy="${y + 32}" r="4" fill="${dot}" stroke="${OUT}" stroke-width="0.8"/>` : '';
  return d + `<text x="${x}" y="${y + 36}" text-anchor="middle" font-family="Noto Sans KR, sans-serif" font-weight="700" font-size="11" fill="#33506E" ${st}>${esc(l1)}</text>` +
    `<text x="${x}" y="${y + 51}" text-anchor="middle" font-family="Jua, sans-serif" font-size="${l2size}" fill="#1D3557" ${st}>${esc(l2)}</text>`;
}

const shadow = (x, y, w) => `<ellipse cx="${x + 4}" cy="${y + 1}" rx="${w}" ry="${w * 0.35}" fill="#000000" opacity="0.18"/>`;

export function special(kind, x, y, pot = 0, noLabel = false) {
  const L = (a, b, d, s) => noLabel ? '' : label(x, y, a, b, d, s);
  if (kind === 'start') {
    return island(x, y, 41, 20) + shadow(x, y - 2, 30) +
      `<rect x="${x - 30}" y="${y - 38}" width="7" height="34" fill="#E94F37" stroke="#7A1E10" stroke-width="1.2"/><rect x="${x - 23}" y="${y - 38}" width="3" height="34" fill="#B5321E"/>` +
      `<rect x="${x + 23}" y="${y - 38}" width="7" height="34" fill="#E94F37" stroke="#7A1E10" stroke-width="1.2"/><rect x="${x + 30}" y="${y - 38}" width="3" height="34" fill="#B5321E"/>` +
      `<polygon points="${x - 36},${y - 52} ${x + 36},${y - 52} ${x + 40},${y - 55} ${x - 32},${y - 55}" fill="#FFE08A" stroke="#8A5A00" stroke-width="1"/>` +
      `<polygon points="${x + 36},${y - 52} ${x + 40},${y - 55} ${x + 40},${y - 37} ${x + 36},${y - 34}" fill="#D99A0B" stroke="#8A5A00" stroke-width="1"/>` +
      `<rect x="${x - 36}" y="${y - 52}" width="72" height="18" rx="3" fill="#FFC531" stroke="#8A5A00" stroke-width="1.3"/>` +
      `<text x="${x}" y="${y - 38}" text-anchor="middle" font-family="Jua, sans-serif" font-size="14" fill="#7A3E00">출발</text>` +
      palm(x + 36, y + 4, 0.8) + L('시작 · 도착', '+200달러');
  }
  if (kind === 'jail') {
    return island(x, y, 30, 14, false) + palm(x + 8, y - 2, 0.85) + rock(x + 22, y + 3, 0.8) +
      `<text x="${x - 16}" y="${y + 5}" font-family="Jua, sans-serif" font-size="11" fill="#B5651D">SOS</text>` + L('특수 칸', '무인도');
  }
  if (kind === 'treasure') {
    return island(x, y, 40, 19) + shadow(x - 8, y - 2, 18) +
      `<path d="M${x + 16} ${y - 2} l8 6 m0 -6 l-8 6" stroke="#D7263D" stroke-width="2.4" stroke-linecap="round"/>` +
      `<g transform="translate(${x - 8},${y - 2})"><polygon points="16,-16 22,-20 22,-4 16,0" fill="#8C4A14" stroke="#4A2A0A" stroke-width="1.1"/>` +
      `<rect x="-16" y="-16" width="32" height="16" rx="2" fill="#B5651D" stroke="#4A2A0A" stroke-width="1.2"/>` +
      `<path d="M-16 -16 Q 0 -32 16 -16 L22 -20 Q6 -35 -10 -20 Z" fill="#D9822B" stroke="#4A2A0A" stroke-width="1.2"/>` +
      `<rect x="-16" y="-13" width="32" height="3" fill="#FFC531"/><rect x="-3" y="-15" width="6" height="8" fill="#FFC531" stroke="#4A2A0A" stroke-width="0.8"/>` +
      `<circle cx="-8" cy="-25" r="3.2" fill="#FFE066" stroke="#A8720B" stroke-width="0.8"/><circle cx="6" cy="-28" r="3.2" fill="#FFE066" stroke="#A8720B" stroke-width="0.8"/></g>` +
      gem(x + 26, y - 6, '#B57BFF', 0.8) + L('보물섬', `${pot}달러`, null, 13);
  }
  if (kind === 'world') {
    return island(x, y, 40, 19) + shadow(x, y, 14) +
      `<polygon points="${x - 8},${y} ${x + 8},${y} ${x + 5},${y - 6} ${x - 5},${y - 6}" fill="#8C5A2B" stroke="${OUT}" stroke-width="1"/>` +
      `<line x1="${x}" y1="${y - 6}" x2="${x}" y2="${y - 14}" stroke="#6B4B2B" stroke-width="3"/>` +
      `<circle cx="${x}" cy="${y - 31}" r="17" fill="#2F9BE0" stroke="#174A7A" stroke-width="1.4"/><circle cx="${x - 5}" cy="${y - 37}" r="9" fill="#6EC5F7" opacity="0.6"/>` +
      `<path d="M${x - 10} ${y - 39} q6 -4 10 2 q2 6 -4 8 q-6 2 -6 -4z M${x + 4} ${y - 25} q6 -2 8 4 q-4 6 -8 2z" fill="#5BD16E"/>` +
      `<path d="M${x - 21} ${y - 31} q21 -14 42 0" stroke="#FFC531" stroke-width="2.4" fill="none"/>` +
      `<path d="M${x + 22} ${y - 45} l10 -4 -2 4 2 4z" fill="#FFFFFF" stroke="${OUT}" stroke-width="1"/>` + L('특수 칸', '세계일주');
  }
  if (kind === 'donate') {
    const p = P('#FF7A93');
    return island(x, y, 36, 17) + shadow(x, y - 2, 14) + box(x - 12, y - 22, 22, 18, 6, -4, p) +
      `<rect x="${x - 6}" y="${y - 20}" width="10" height="2.5" fill="#7A1E33"/>` +
      `<path d="M${x - 1} ${y - 7} c-8 -5 -8 -12 -3 -12 c2 0 3 1 3 3 c0 -2 1 -3 3 -3 c5 0 5 7 -3 12z" fill="#FFFFFF"/>` + L('기부 칸', '-100달러');
  }
  // gold
  return island(x, y, 36, 17) + `<ellipse cx="${x}" cy="${y - 14}" rx="22" ry="22" fill="#FFE066" opacity="0.5"/>` + shadow(x, y - 2, 12) +
    `<g transform="translate(${x},${y - 16}) rotate(-35)"><circle cx="-9" cy="1.5" r="8" fill="#C98A00"/><rect x="-2" y="-1" width="20" height="5" fill="#C98A00"/>` +
    `<circle cx="-9" cy="0" r="8" fill="#FFC531" stroke="#8A5A00" stroke-width="1.4"/><circle cx="-9" cy="0" r="3" fill="#FFF2B3"/>` +
    `<rect x="-2" y="-2.5" width="20" height="5" fill="#FFC531" stroke="#8A5A00" stroke-width="1.2"/>` +
    `<rect x="11" y="2" width="3" height="5" fill="#FFC531" stroke="#8A5A00" stroke-width="1"/><rect x="15" y="2" width="3" height="4" fill="#FFC531" stroke="#8A5A00" stroke-width="1"/>` +
    `<path d="M-13 -4 q3 -3 7 -2" stroke="#FFFFFF" stroke-width="1.4" fill="none"/></g>` + L('특수 칸', '황금열쇠');
}

// 섬 칸 하나. info = {owner, ownerName, ownerColor, flagImg, flagStyle, name, bld, mine}
export function islandCell(x, y, info, noLabel = false) {
  if (!info.owner) {
    return island(x, y) + rock(x - 22, y + 2) + gem(x - 6, y - 2, '#E86BD0') + bush(x + 6, y + 6, 0.8) + tree(x - 24, y - 2, 0.85) +
      `<g transform="translate(${x + 20},${y - 4})"><line x1="0" y1="0" x2="0" y2="-14" stroke="#6B4B2B" stroke-width="1.6"/>` +
      `<rect x="-14" y="-26" width="28" height="13" rx="3" fill="#FFFFFF" stroke="${OUT}" stroke-width="1"/>` +
      `<text x="0" y="-16" text-anchor="middle" font-family="Noto Sans KR, sans-serif" font-weight="700" font-size="9" fill="#1D3557">200</text></g>` +
      (noLabel ? '' : label(x, y, '살 수 있어요', '빈 섬'));
  }
  const c = info.ownerColor || '#999999';
  let g = '';
  if (info.mine) g += `<ellipse cx="${x}" cy="${y + 8}" rx="56" ry="30" fill="none" stroke="#FF6B35" stroke-width="3" stroke-dasharray="6 5"/>`;
  g += island(x, y);
  g += `<g class="flg">${flag(x - 33, y + 4, c, info.flagImg, info.flagStyle || 0)}</g>`;
  const b = info.bld || 0;
  if (b === 0) g += palm(x + 8, y + 3, 0.9) + bush(x - 8, y + 8, 0.7) + tree(x + 22, y + 2, 0.9);
  else if (b === 1) g += `<g class="bld">${villa(x + 6, y + 5, c)}</g>` + bush(x + 24, y + 6, 0.6);
  else if (b === 2) g += `<g class="bld">${building(x + 4, y + 6, c)}</g>`;
  else g += `<g class="bld">${hotel(x + 6, y + 6, c)}</g>`;
  if (!noLabel) g += label(x, y, (info.ownerName || '?') + '의', info.name || '섬', c);
  return g;
}

export function water(w = 1280, h = 800, seed = 5, cell = 72) {
  const r = rng(seed);
  const cols = Math.floor(w / cell) + 2, rows = Math.floor(h / cell) + 2;
  const V = [];
  for (let j = 0; j < rows; j++) { const row = []; for (let i = 0; i < cols; i++) row.push([i * cell + (r() - 0.5) * cell * 0.6, j * cell + (r() - 0.5) * cell * 0.6]); V.push(row); }
  const base = ['#1EA9D8', '#22AEDC', '#19A0D0', '#25B3E0', '#1BA4D4'];
  let s = `<rect x="0" y="0" width="${w}" height="${h}" fill="#1CA6D6"/>`;
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
    const a = V[j][i], b = V[j][i + 1], c = V[j + 1][i], d = V[j + 1][i + 1];
    for (const tri of [[a, b, c], [b, d, c]]) {
      const col = base[Math.floor(r() * base.length)];
      s += `<polygon points="${pts(tri)}" fill="${col}" stroke="${col}" stroke-width="0.6"/>`;
    }
  }
  for (let k = 0; k < 60; k++) {
    const x = Math.floor(r() * w), y = 40 + Math.floor(r() * (h - 40));
    s += `<path d="M${x} ${y} l9 -3 l9 3" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="1.6" fill="none" stroke-linejoin="round"/>`;
  }
  return s;
}

export function catmull(points) {
  const n = points.length;
  let d = `M${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n], p1 = points[i], p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f1(c1[0])} ${f1(c1[1])} ${f1(c2[0])} ${f1(c2[1])} ${p2[0]} ${p2[1]}`;
  }
  return d + ' Z';
}

export { esc };
