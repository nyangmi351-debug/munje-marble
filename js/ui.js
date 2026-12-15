import { esc } from './art.js';
import { play } from './sfx.js';
export { esc };
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const won = n => `${Math.round(n).toLocaleString('ko-KR')}달러`;

// 모달: buttons = [{label, value, kind}] → 누른 버튼의 value 반환
export function modal(html, buttons = [{ label: '확인', value: true }], opts = {}) {
  return new Promise(resolve => {
    const host = opts.host || document.querySelector('.stage') || document.body;
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap' + (opts.wide ? ' wide' : '');
    wrap.innerHTML = `<div class="modal ${opts.cls || ''}">${html}<div class="modal-btns"></div></div>`;
    const box = wrap.querySelector('.modal-btns');
    const close = v => { wrap.remove(); resolve(v); };
    buttons.forEach(b => {
      const el = document.createElement('button');
      el.type = 'button'; el.className = 'btn ' + (b.kind || 'primary'); el.textContent = b.label;
      if (b.disabled) el.disabled = true;
      el.onclick = () => {
        play('click');
        if (b.check) { const v = b.check(wrap); if (v === false) return; close(v === true ? b.value : v); }
        else close(b.value);
      };
      box.appendChild(el);
    });
    if (!buttons.length) box.remove();
    host.appendChild(wrap);
    // 내용에 따라 소리와 효과
    const m = wrap.querySelector('.modal');
    if (opts.sound) play(opts.sound);
    else if (wrap.querySelector('.result-ok')) { play('correct'); confetti(host, 45); }
    else if (wrap.querySelector('.result-no')) { play('wrong'); restart(m, 'shake'); }
    else if (wrap.querySelector('.goldcard')) play('card');
    else play('pop');
    if (opts.onOpen) opts.onOpen(wrap, close);
  });
}

export function toast(text, ms = 2600) {
  const host = document.querySelector('.stage') || document.body;
  let box = host.querySelector('.toasts');
  if (!box) { box = document.createElement('div'); box.className = 'toasts'; host.appendChild(box); }
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = text;
  box.appendChild(t);
  setTimeout(() => t.classList.add('out'), ms);
  setTimeout(() => t.remove(), ms + 400);
}

// 1280×800 무대를 화면에 맞게 키우거나 줄여요
export function fitStage(stage, w = 1280, h = 800) {
  const fit = () => {
    const k = Math.min(innerWidth / w, innerHeight / h);
    stage.style.transform = `translate(-50%, -50%) scale(${k})`;
  };
  addEventListener('resize', fit); fit();
}

export function fmtTime(ms) {
  if (ms < 0) ms = 0;
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ───── 움직임 효과 ─────
const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
export { restart };

// 색종이 날리기
export function confetti(host = document.querySelector('.stage') || document.body, n = 70) {
  const box = document.createElement('div'); box.className = 'confetti';
  const cols = ['#FF6B6B', '#FFD43B', '#51CF66', '#4DABF7', '#CC5DE8', '#FF922B'];
  let h = '';
  for (let k = 0; k < n; k++) {
    const d = 1.6 + Math.random() * 1.4;
    h += `<i style="left:${Math.random() * 100}%;background:${cols[k % cols.length]};--x:${(Math.random() - 0.5) * 300}px;--y:${600 + Math.random() * 400}px;--r:${(Math.random() - 0.5) * 1440}deg;--d:${d}s;--w:${Math.random() * 0.5}s"></i>`;
  }
  box.innerHTML = h; host.appendChild(box);
  setTimeout(() => box.remove(), 3600);
}

// 화면 가운데 크게 뜨는 글자
export function bigPop(title, sub = '', color = '#1D3557', host = document.querySelector('.stage') || document.body) {
  const el = document.createElement('div'); el.className = 'bigpop'; el.style.setProperty('--c', color);
  el.innerHTML = `<div class="t">${esc(title)}</div>${sub ? `<div class="s">${esc(sub)}</div>` : ''}`;
  host.appendChild(el);
  setTimeout(() => el.remove(), 2100);
}

// 숫자가 바뀔 때 굴러가듯 올라가거나 내려가요
export function countUp(el, from, to, fmt, ms = 700) {
  if (el._raf) cancelAnimationFrame(el._raf);
  const t0 = performance.now();
  const stepFn = now => {
    const p = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - p, 3);
    el.innerHTML = fmt(Math.round(from + (to - from) * e));
    if (p < 1) el._raf = requestAnimationFrame(stepFn); else el._raf = null;
  };
  el._raf = requestAnimationFrame(stepFn);
}
