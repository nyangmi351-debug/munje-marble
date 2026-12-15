import * as A from './art.js';
import { layout } from './rules.js';
const BUILD_TXT = ['', '별장', '빌딩', '호텔'];

// 게임판: 바다·길(고정) + 칸마다 그림(바뀔 때만 다시 그림) + 내 배
export class Board {
  constructor(svg, { withShip = false, onEvent = null } = {}) {
    this.svg = svg; this.withShip = withShip; this.sig = []; this.prev = []; this.onEvent = onEvent;
    svg.setAttribute('viewBox', '0 0 1280 800');
  }
  setup(cells) {
    this.cells = cells;
    const { pos, scale } = layout(cells.length);
    this.pos = pos; this.scale = scale;
    const path = A.catmull(pos.map(([x, y]) => [x, y + 4]));
    const order = pos.map((p, i) => i).sort((a, b) => pos[a][1] - pos[b][1] || a - b);
    this.svg.innerHTML = A.DEFS + A.water() +
      `<path d="${path}" fill="none" stroke="#FFFFFF" stroke-opacity="0.18" stroke-width="20" stroke-linejoin="round"/>` +
      `<path d="${path}" fill="none" stroke="#FFFFFF" stroke-opacity="0.85" stroke-width="3.5" stroke-dasharray="1 10" stroke-linecap="round"/>` +
      `<g class="cells">${order.map(i => `<g data-cell="${i}"></g>`).join('')}</g>` +
      `<g class="ship-layer"></g><g class="fx-layer"></g><g class="pick-layer"></g>` +
      `<rect x="0" y="0" width="1280" height="800" fill="url(#vg)" pointer-events="none"/>`;
    this.sig = []; this.prev = [];
  }
  cellG(i) { return this.svg.querySelector(`g[data-cell="${i}"]`); }
  // info: 섬이면 {owner, ownerName, ownerColor, flagImg, flagStyle, name, bld, mine}, 특수 칸이면 {pot}
  draw(i, info) {
    const sig = JSON.stringify(info);
    if (this.sig[i] === sig) return;
    this.sig[i] = sig;
    const [x, y] = this.pos[i];
    const kind = this.cells[i];
    let g = kind === 'island' ? A.islandCell(x, y, info) : A.special(kind, x, y, info.pot || 0);
    if (this.scale !== 1) g = `<g transform="translate(${x},${y}) scale(${this.scale}) translate(${-x},${-y})">${g}</g>`;
    const el = this.cellG(i);
    el.innerHTML = g;
    // 바뀐 점을 찾아 움직임 넣기 (처음 그릴 때는 그냥 그려요)
    const before = this.prev[i]; this.prev[i] = info;
    if (!before || kind !== 'island' || this.quiet) return;
    let ev = null;
    if (!before.owner && info.owner) ev = 'buy';
    else if (before.owner && info.owner && before.owner !== info.owner) ev = 'acquire';
    else if (info.owner && (info.bld || 0) > (before.bld || 0)) ev = (info.bld === 3 ? 'hotel' : 'build');
    else if (info.owner && (info.bld || 0) < (before.bld || 0)) ev = 'typhoon';
    if (!ev) return;
    const add = (sel, cls) => { const t = el.querySelector(sel); if (t) t.classList.add(cls); };
    if (ev === 'build' || ev === 'hotel') { add('.bld', 'rise'); this.dust(i); }
    if (ev === 'buy') add('.flg', 'plant');
    if (ev === 'acquire') { add('.flg', 'spin'); el.classList.remove('flash'); void el.getBoundingClientRect(); el.classList.add('flash'); }
    if (ev === 'typhoon') { el.classList.remove('shake'); void el.getBoundingClientRect(); el.classList.add('shake'); }
    const txt = { buy: '구입!', acquire: '인수!', build: BUILD_TXT[info.bld] + '!', hotel: '호텔 완성!', typhoon: '태풍!' }[ev];
    this.floatText(i, txt, ev === 'typhoon' ? '#495057' : ev === 'acquire' ? '#C92A2A' : info.ownerColor || '#1D3557');
    if (ev === 'hotel') this.stars(i);
    if (this.onEvent) this.onEvent(ev, i, info, before);
  }
  // 효과: 떠오르는 글자, 흙먼지, 별
  fxLayer() { return this.svg.querySelector('.fx-layer'); }
  addFx(markup, ms) {
    const L = this.fxLayer(); if (!L) return;
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.innerHTML = markup; L.appendChild(g);
    setTimeout(() => g.remove(), ms);
  }
  floatText(i, text, color = '#1D3557') {
    const [x, y] = this.pos[i], k = Math.max(0.8, this.scale);
    this.addFx(`<g class="ftxt" style="--c:${color}"><text x="${x}" y="${y - 70 * k}" text-anchor="middle" font-family="Jua, sans-serif" font-size="${26 * k}" fill="#fff" stroke="${color}" stroke-width="7" paint-order="stroke" stroke-linejoin="round">${text}</text></g>`, 1700);
  }
  dust(i) {
    const [x, y] = this.pos[i], k = this.scale;
    let m = '';
    for (let n = 0; n < 7; n++) {
      const a = (n / 7) * Math.PI * 2, dx = Math.cos(a) * 40 * k, dy = Math.sin(a) * 16 * k;
      m += `<circle class="puff" cx="${x + 6 * k}" cy="${y + 6 * k}" r="${7 * k}" fill="#FFF8E6" style="--dx:${dx}px;--dy:${dy}px;animation-delay:${n * 20}ms"/>`;
    }
    this.addFx(m, 900);
  }
  stars(i) {
    const [x, y] = this.pos[i], k = Math.max(0.8, this.scale);
    let m = '';
    for (let n = 0; n < 10; n++) {
      const a = (n / 10) * Math.PI * 2, dx = Math.cos(a) * 70 * k, dy = Math.sin(a) * 50 * k - 30 * k;
      m += `<path class="spark" d="M${x} ${y - 30 * k - 7}l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="${n % 2 ? '#FFD43B' : '#fff'}" stroke="#A8720B" stroke-width="1" style="--dx:${dx}px;--dy:${dy}px;animation-delay:${n * 25}ms"/>`;
    }
    this.addFx(m, 1300);
  }
  // 동전이 튀어 오르는 효과 (+면 금색, -면 빨간 글자)
  coins(i, text, good = true) {
    const [x, y] = this.pos[i];
    let m = '';
    if (good) for (let n = 0; n < 6; n++) m += `<g class="coin" style="--dx:${(n - 2.5) * 14}px;animation-delay:${n * 40}ms"><circle cx="${x}" cy="${y - 20}" r="8" fill="#FFD43B" stroke="#A8720B" stroke-width="2"/><text x="${x}" y="${y - 16}" text-anchor="middle" font-size="10" font-weight="900" fill="#A8720B">$</text></g>`;
    this.addFx(m, 1100);
    if (text) this.floatText(i, text, good ? '#2B8A3E' : '#C92A2A');
  }
  shipAt(i, color, animate = true) {
    if (!this.withShip) return;
    const layer = this.svg.querySelector('.ship-layer');
    let s = layer.querySelector('.ship');
    if (!s) {
      layer.innerHTML = `<g class="ship"><g class="ship-hop"><g class="ship-bob">${A.ship(color, true)}</g></g></g>`;
      s = layer.querySelector('.ship');
      animate = false;
    }
    const [x, y] = this.pos[i];
    const k = this.scale;
    s.style.transition = animate ? 'transform .2s ease-out' : 'none';
    s.setAttribute('transform', `translate(${x + 30 * k},${y + 12 * k}) scale(${0.85 * k})`);
    s.style.transform = `translate(${x + 30 * k}px,${y + 12 * k}px) scale(${0.85 * k})`;
    if (animate) {
      const h = s.querySelector('.ship-hop');
      h.classList.remove('hop'); void h.getBoundingClientRect(); h.classList.add('hop');
    }
  }
  // 배가 도착한 칸을 살짝 눌러 주는 효과
  bump(i) {
    const el = this.cellG(i); if (!el) return;
    el.classList.remove('bump'); void el.getBoundingClientRect(); el.classList.add('bump');
  }
  // 칸 고르기 (세계일주)
  pick(allowed) {
    return new Promise(resolve => {
      const layer = this.svg.querySelector('.pick-layer');
      layer.innerHTML = this.pos.map(([x, y], i) => allowed(i)
        ? `<ellipse class="pick" data-i="${i}" cx="${x}" cy="${y + 4}" rx="${46 * this.scale}" ry="${30 * this.scale}"/>` : '').join('');
      layer.onclick = e => {
        const t = e.target.closest('.pick');
        if (!t) return;
        layer.innerHTML = ''; layer.onclick = null;
        resolve(Number(t.dataset.i));
      };
    });
  }
}

// 섬 칸에 넣을 정보 만들기
export function cellInfo(kind, isl, ctx) {
  if (kind !== 'island') return { pot: ctx.pot || 0 };
  if (!isl || !isl.owner) return { owner: null };
  const st = ctx.students[isl.owner];
  return {
    owner: isl.owner,
    ownerName: st ? st.nick : '(나간 학생)',
    ownerColor: st ? st.color : '#9AA3AD',
    flagImg: ctx.flags?.[isl.owner] || null,
    flagStyle: (Number(String(isl.owner).replace(/\D/g, '')) || 0) % 3,
    name: isl.name || '섬',
    bld: isl.bld || 0,
    mine: ctx.me && isl.owner === ctx.me,
  };
}
