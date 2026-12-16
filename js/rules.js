// 게임 규칙과 숫자 (기획 문서 기준)
export const START_CASH = 1500;
export const LAP = 200;
export const LAP_NO_ISLAND = 300;
export const ISLAND_PRICE = 200;
export const BUILD = [100, 150, 200];          // 별장, 빌딩, 호텔 (한 단계씩)
export const BUILD_NAME = ['빈 땅', '별장', '빌딩', '호텔'];
export const MULT = [1, 2, 2.5, 3];
export const DONATE = 100;
export const FLOOR = -500;
export const PROTECT_ROLLS = 10;
export const PAUSE_MS = 10000;
export const MIN_Q = 5;
export const MAX_Q = 30;
export const MAX_STUDENTS = 30;
export const EMPTY_ISLANDS = 10;
export const QUIZ_KING_MIN = 10;

export const toll = (level, bld) => Math.round((50 + (20 - level) * 10) * MULT[bld || 0]);
export const builtCost = bld => BUILD.slice(0, bld || 0).reduce((a, b) => a + b, 0);
export const islandValue = bld => ISLAND_PRICE + builtCost(bld);
export const acqPrice = bld => Math.round(islandValue(bld) * 1.5);

// 배 색 30가지
function hsl2hex(h, s, l) {
  const k = n => (n + h * 12) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return '#' + [f(0), f(8), f(4)].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}
export const COLORS = Array.from({ length: MAX_STUDENTS }, (_, i) => hsl2hex((i * 0.38196) % 1, 0.78, i % 2 ? 0.40 : 0.47));
COLORS[0] = '#FF6B35';

// 채점용 글자 다듬기: 띄어쓰기·대소문자·전각 글자·보이지 않는 글자·쉼표·앞뒤 문장부호는 무시해요
const EDGE = /^[.!?~'"‘’“”·。、]+|[.!?~'"‘’“”·。、]+$/g;
export const norm = s => String(s ?? '').normalize('NFKC').replace(/[​-‍⁠﻿]/g, '')
  .replace(/\s+/g, '').replace(/,/g, '').replace(EDGE, '').toLowerCase();
const SEP = /[\/／]/;

// 빈칸형: "물은 0도에서 [얼음]이 된다." → 정답 '얼음'
export function blankParts(sentence) {
  const m = String(sentence || '').match(/^(.*?)\[(.+?)\](.*)$/s);
  if (!m) return null;
  return { before: m[1], answer: m[2], after: m[3] };
}

// 인정되는 정답 목록 (원래 글자). / 로 나눈 것 + 나누기 전 전체(예: 1/2 같은 답)
function rawAnswers(q) {
  const src = q.type === 'blank' ? [blankParts(q.sentence)?.answer || '', String(q.alts || '')] : [String(q.answers || '')];
  const parts = [];
  for (const r of src) for (const p of r.split(SEP)) if (p.trim()) parts.push(p.trim());
  return { parts, whole: src.map(r => r.trim()).filter(Boolean) };
}
export function answerList(q) {
  const { parts, whole } = rawAnswers(q);
  return [...new Set([...parts, ...whole].map(norm).filter(Boolean))];
}

export function judge(q, ans) {
  if (!q || ans === null || ans === undefined) return false;
  if (q.type === 'ox') return String(ans).trim().toUpperCase() === q.ox;
  if (q.type === 'mc') return String(ans) !== '' && Number(ans) === Number(q.correct);
  const a = norm(ans);
  if (!a.length) return false;
  if (answerList(q).includes(a)) return true;
  // 숫자 답: 정답에 숫자가 하나만 있으면 단위·글자는 빼고 숫자만 같아도 정답 (27.5cm ↔ 27.5, 30.8 ↔ 30.8개)
  const got = oneNumber(a);
  if (got === null) return false;
  const { parts, whole } = rawAnswers(q);
  return [...parts, ...whole].some(r => { const n = oneNumber(norm(r)); return n !== null && Math.abs(n - got) < 1e-9; });
}

// 글 속에 숫자가 딱 하나 있으면 그 값을, 없거나 둘 이상이면 null
export function oneNumber(t) {
  const m = String(t).replace(/[−–]/g, '-').match(/-?\d+(?:\.\d+)?/g);
  if (!m || m.length !== 1) return null;
  const v = Number(m[0]);
  return Number.isFinite(v) ? v : null;
}

export function answerText(q) {
  if (q.type === 'ox') return q.ox;
  if (q.type === 'mc') return `${Number(q.correct) + 1}번 ${(q.choices || [])[q.correct] || ''}`;
  const { parts } = rawAnswers(q);
  return [...new Set(parts)].join(' / ');
}

export const TYPE_NAME = { ox: 'OX 퀴즈', short: '단답형', blank: '빈칸 채우기', mc: '4지 선택형' };

// 칸 구성과 S자 배치
export function buildCells(nStudents, rand = Math.random) {
  const specials = 5;
  let gold = 4;
  // 칸 수를 4로 나눈 나머지가 2가 되게: 4줄 + 왼쪽 세로 길 2칸(황금열쇠 1, 기부 1)
  while ((nStudents + EMPTY_ISLANDS + specials + gold) % 4 !== 2) gold++;
  const C = nStudents + EMPTY_ISLANDS + specials + gold;
  const cells = new Array(C).fill(null);
  cells[0] = 'start';
  cells[Math.round(C / 4)] = 'jail';
  cells[Math.round(C / 2)] = 'treasure';
  cells[Math.round(3 * C / 4)] = 'world';
  cells[C - 1] = 'donate';
  // 왼쪽 세로 길에는 건물이 없는 칸(기부, 황금열쇠)만 둬서 높은 건물이 겹치지 않게
  const L = C - Math.floor((C - 2) / 4) * 4;
  let laneGold = 0;
  for (let k = 2; k <= L && laneGold < gold; k++) { if (!cells[C - k]) { cells[C - k] = 'gold'; laneGold++; } }
  const rest = gold - laneGold, span = C - L;
  // 나머지 황금열쇠는 4줄에 고르게 흩어 놓아요 (황금열쇠끼리 붙지 않게)
  const nearGold = i => cells[(i + 1) % C] === 'gold' || cells[(i - 1 + C) % C] === 'gold';
  for (let k = 0; k < rest; k++) {
    const p = Math.round(span * (k + 0.5) / rest);
    let placed = false;
    for (const strict of [true, false]) {
      for (let d = 0; d < C && !placed; d++) {
        for (const a of [p + d, p - d]) {
          if (a < 1 || a >= span || cells[a]) continue;
          if (strict && nearGold(a)) continue;
          cells[a] = 'gold'; placed = true; break;
        }
      }
      if (placed) break;
    }
  }
  for (let i = 0; i < C; i++) if (!cells[i]) cells[i] = 'island';
  return cells;
}

export function layout(C) {
  const rows = 4;
  // 새 게임판은 세로 길이 2칸, 예전에 만든 게임판은 4칸 그대로 그려요
  const R = Math.floor((C - 2) / rows);
  const L = C - R * rows;
  const RY = [190, 338, 486, 634];
  const x0 = 205, x1 = 1185;
  const step = R > 1 ? Math.min(95, (x1 - x0) / (R - 1)) : 95;
  const span = step * (R - 1);
  const startX = Math.max(x0, Math.round((x0 + x1) / 2 - span / 2));
  const laneX = startX - 133;
  const pos = [];
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < R; k++) {
      const kk = r % 2 === 0 ? k : R - 1 - k;
      pos.push([Math.round(startX + step * kk), RY[r]]);
    }
  }
  const top = 270, bottom = 560;
  for (let k = 0; k < L; k++) {
    const y = L > 1 ? bottom - (bottom - top) * k / (L - 1) : (top + bottom) / 2;
    pos.push([laneX, Math.round(y)]);
  }
  const scale = Math.min(1, step / 95, L > 1 ? ((bottom - top) / (L - 1)) / 92 : 1);
  return { pos, scale: Math.max(0.72, Math.round(scale * 100) / 100) };
}

export const GOLD_CARDS = [
  { id: 'nobel', name: '노벨평화상', text: '300달러를 받아요', good: true },
  { id: 'lotto', name: '복권 당첨!', text: '200달러를 받아요', good: true },
  { id: 'scholar', name: '장학금', text: '100달러를 받아요', good: true },
  { id: 'pension', name: '연금', text: '50달러를 받아요', good: true },
  { id: 'birthday', name: '생일 축하', text: '친구들에게 10달러씩 받아요', good: true },
  { id: 'chance', name: '찬스 문제', text: '문제를 맞히면 200달러를 받아요', good: true },
  { id: 'coupon', name: '우대권', text: '통행료를 낼 때 1번 면제받을 수 있어요', good: true },
  { id: 'escape', name: '무인도 탈출권', text: '무인도에 갇히면 바로 나올 수 있어요', good: true },
  { id: 'highway', name: '고속도로', text: '시작점으로 가서 세계일주 보상을 받아요', good: true },
  { id: 'worldinv', name: '세계일주 초대권', text: '세계일주 칸으로 가요', good: true },
  { id: 'map', name: '보물섬 지도', text: '보물섬으로 가요', good: true },
  { id: 'study', name: '해외 유학', text: '100달러를 내요', good: false },
  { id: 'hospital', name: '병원비', text: '50달러를 내요', good: false },
  { id: 'security', name: '방범비', text: '건물마다 별장 10, 빌딩 30, 호텔 50달러를 내요', good: false },
  { id: 'repair', name: '건물 수리비', text: '건물마다 별장 30, 빌딩 60, 호텔 100달러를 내요', good: false },
  { id: 'moveback', name: '이사', text: '뒤로 2칸 또는 3칸 가요', good: false },
  { id: 'gojail', name: '무인도로 가시오', text: '무인도로 가요 (세계일주 보상 없음)', good: false },
  { id: 'typhoon', name: '태풍', text: '가장 비싼 내 섬의 건물이 한 단계 내려가요', good: false },
];
