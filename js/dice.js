const PIPS = { 1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[26, 26], [50, 50], [74, 74]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[27, 27], [73, 27], [50, 50], [27, 73], [73, 73]], 6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]] };
const FACES = { 1: 'translateZ(38px)', 6: 'rotateY(180deg) translateZ(38px)', 2: 'rotateY(90deg) translateZ(38px)',
  5: 'rotateY(-90deg) translateZ(38px)', 3: 'rotateX(90deg) translateZ(38px)', 4: 'rotateX(-90deg) translateZ(38px)' };
function cube(n, delay) {
  let faces = '';
  for (const [k, tf] of Object.entries(FACES))
    faces += `<div class="fc" style="transform:${tf}">${PIPS[k].map(([x, y]) => `<span class="pp${k === '1' ? ' red' : ''}" style="left:${x}%;top:${y}%"></span>`).join('')}</div>`;
  return `<div class="dz" style="animation-delay:${delay}s"><div class="tilt"><div class="cube r${n}" style="animation-delay:${delay}s">${faces}</div></div></div>`;
}
// 주사위 2개를 굴리는 장면 (약 2.4초)
export function showDice(host, a, b, label) {
  const el = document.createElement('div');
  el.className = 'scene';
  el.style.cssText = 'left:490px;top:300px;width:300px;height:200px';
  el.innerHTML = `<div class="dsh" style="left:20px;top:112px"></div><div class="dsh" style="left:150px;top:126px;animation-delay:.08s"></div>
    <div style="position:absolute;left:22px;top:30px">${cube(a, 0)}</div><div style="position:absolute;left:152px;top:44px">${cube(b, .08)}</div>
    <div class="rbadge">${label}</div>`;
  host.appendChild(el);
  return el;
}
export const roll = () => 1 + Math.floor(Math.random() * 6);
