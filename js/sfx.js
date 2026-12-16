// 효과음: 소리 파일 없이 브라우저(Web Audio)로 직접 만들어요.
let ctx = null, master = null;
const KEY = 'mm_sound';
let on = localStorage.getItem(KEY) !== 'off';
const last = {};

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
// 첫 터치 때 소리 장치를 깨워요 (브라우저 규칙)
export function unlock() { if (on) ac(); }
addEventListener('pointerdown', unlock, { capture: true });
addEventListener('keydown', unlock, { capture: true });

export const isOn = () => on;
export function setOn(v) { on = !!v; localStorage.setItem(KEY, on ? 'on' : 'off'); if (on) ac(); }
export const ready = () => !!ctx && ctx.state === 'running';

function tone(f, t0, dur, { type = 'sine', vol = 0.3, to = null, attack = 0.005 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
}
function noise(t0, dur, { vol = 0.25, freq = 1800, q = 1 } = {}) {
  const n = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ctx.createBufferSource(); s.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(master); s.start(t0);
}
const notes = (list, t, step, opt) => list.forEach((f, k) => tone(f, t + k * step, opt.dur || step * 1.6, opt));

const SOUNDS = {
  click: t => tone(880, t, 0.06, { type: 'triangle', vol: 0.15 }),
  dice: t => {
    for (let k = 0; k < 7; k++) noise(t + k * 0.07 + Math.random() * 0.02, 0.05, { vol: 0.35, freq: 2500 + Math.random() * 1500, q: 2 });
    noise(t + 0.82, 0.08, { vol: 0.5, freq: 1200, q: 1.5 }); tone(180, t + 0.82, 0.08, { type: 'triangle', vol: 0.25 });
    noise(t + 1.27, 0.07, { vol: 0.35, freq: 1500, q: 1.5 }); tone(200, t + 1.27, 0.07, { type: 'triangle', vol: 0.18 });
    notes([660, 990], t + 1.5, 0.08, { type: 'triangle', vol: 0.18, dur: 0.18 });
  },
  step: t => tone(520 + Math.random() * 60, t, 0.09, { type: 'triangle', vol: 0.16, to: 760 }),
  land: t => { tone(300, t, 0.15, { type: 'sine', vol: 0.3, to: 160 }); noise(t, 0.12, { vol: 0.15, freq: 600 }); },
  coin: t => { tone(988, t, 0.08, { type: 'square', vol: 0.09 }); tone(1319, t + 0.07, 0.22, { type: 'square', vol: 0.09 }); },
  pay: t => notes([660, 520, 392], t, 0.07, { type: 'triangle', vol: 0.16, dur: 0.12 }),
  correct: t => notes([523, 659, 784, 1047], t, 0.08, { type: 'triangle', vol: 0.22, dur: 0.22 }),
  wrong: t => { tone(220, t, 0.22, { type: 'sawtooth', vol: 0.12, to: 150 }); tone(165, t + 0.22, 0.32, { type: 'sawtooth', vol: 0.12, to: 110 }); },
  build: t => {
    for (let k = 0; k < 3; k++) { noise(t + k * 0.13, 0.06, { vol: 0.45, freq: 900, q: 3 }); tone(140, t + k * 0.13, 0.06, { type: 'square', vol: 0.12 }); }
    notes([523, 784, 1047], t + 0.42, 0.07, { type: 'triangle', vol: 0.2, dur: 0.25 });
  },
  hotel: t => { SOUNDS.build(t); notes([784, 988, 1175, 1568], t + 0.7, 0.1, { type: 'square', vol: 0.08, dur: 0.3 }); },
  buy: t => { tone(392, t, 0.1, { type: 'triangle', vol: 0.2 }); notes([587, 784], t + 0.1, 0.09, { type: 'triangle', vol: 0.2, dur: 0.25 }); },
  acquire: t => { tone(196, t, 0.5, { type: 'sawtooth', vol: 0.07, to: 392 }); notes([523, 659, 784], t + 0.35, 0.08, { type: 'square', vol: 0.08, dur: 0.25 }); },
  lost: t => notes([440, 392, 330, 262], t, 0.12, { type: 'triangle', vol: 0.18, dur: 0.2 }),
  typhoon: t => { noise(t, 0.9, { vol: 0.45, freq: 400, q: 0.7 }); tone(120, t, 0.8, { type: 'sine', vol: 0.15, to: 60 }); },
  card: t => notes([1047, 1319, 1568, 2093, 1568, 2093], t, 0.055, { type: 'sine', vol: 0.12, dur: 0.2 }),
  lap: t => notes([523, 659, 784, 1047, 784, 1047], t, 0.09, { type: 'square', vol: 0.08, dur: 0.2 }),
  jackpot: t => { for (let k = 0; k < 8; k++) tone(1200 + k * 120, t + k * 0.06, 0.12, { type: 'square', vol: 0.06 }); notes([784, 1047, 1319], t + 0.5, 0.1, { type: 'triangle', vol: 0.2, dur: 0.4 }); },
  jail: t => { notes([392, 349, 311, 262], t, 0.14, { type: 'triangle', vol: 0.18, dur: 0.22 }); noise(t + 0.6, 0.2, { vol: 0.3, freq: 300 }); },
  world: t => { tone(300, t, 0.6, { type: 'sine', vol: 0.18, to: 1200 }); noise(t, 0.6, { vol: 0.12, freq: 3000, q: 0.5 }); },
  tick: t => tone(1400, t, 0.05, { type: 'square', vol: 0.06 }),
  timeup: t => { tone(880, t, 0.15, { type: 'square', vol: 0.09 }); tone(587, t + 0.16, 0.35, { type: 'square', vol: 0.09 }); },
  alarm: t => { for (let k = 0; k < 3; k++) tone(1046, t + k * 0.22, 0.14, { type: 'square', vol: 0.08 }); },
  news: t => notes([784, 1047], t, 0.1, { type: 'sine', vol: 0.15, dur: 0.3 }),
  pop: t => tone(600, t, 0.1, { type: 'sine', vol: 0.15, to: 1100 }),
  fanfare: t => {
    const seq = [[523, 0], [523, 0.12], [523, 0.24], [659, 0.36], [784, 0.6], [659, 0.84], [784, 0.96], [1047, 1.1]];
    seq.forEach(([f, d]) => { tone(f, t + d, 0.3, { type: 'square', vol: 0.08 }); tone(f / 2, t + d, 0.3, { type: 'triangle', vol: 0.12 }); });
  },
};

// 이름으로 소리 내기. gap: 같은 소리를 너무 자주 내지 않게(ms)
export function play(name, gap = 60) {
  if (!on || !SOUNDS[name]) return;
  const c = ac(); if (!c || c.state !== 'running') return;
  const now = performance.now();
  if (last[name] && now - last[name] < gap) return;
  last[name] = now;
  try { SOUNDS[name](c.currentTime + 0.01); } catch (e) {}
}

// 소리 켜기/끄기 버튼 (스피커 그림)
export function soundIcon(isOnNow) {
  return `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" fill-opacity=".15"/>${isOnNow ? '<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>' : '<path d="M17 9l5 6M22 9l-5 6"/>'}</svg>`;
}
