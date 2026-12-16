import { listen, put, patch, read, add, del, tx, inc, serverNow, newKey } from './db.js';
import { $, $$, esc, modal, toast, won, sleep, fitStage, fmtTime, confetti, bigPop, countUp, restart } from './ui.js';
import { play, isOn, setOn, soundIcon } from './sfx.js';
import * as A from './art.js';
import { Board, cellInfo } from './board.js';
import { COLORS, MIN_Q, MAX_Q, MAX_STUDENTS, TYPE_NAME, answerText, judge, toll, acqPrice, BUILD, BUILD_NAME, ISLAND_PRICE,
  LAP, LAP_NO_ISLAND, DONATE, FLOOR, PROTECT_ROLLS, PAUSE_MS, GOLD_CARDS, blankParts } from './rules.js';
import { questionForm, questionView, bindAnswer, previewQuestion, shownAnswer } from './qform.js';
import { makeFlag } from './image.js';
import { showDice, roll } from './dice.js';
import { ranking } from './stats.js';
import { setIslandName } from './names.js';

const app = $('#app');
let code, sid, base;
const S = { meta: {}, students: {}, me: null, flags: {}, game: {}, myQ: {} };
let unsub = [];
let screenUnsub = [];
let screen = '';

export async function start(roomCode) {
  code = roomCode; base = `rooms/${code}`;
  const meta = await read(`${base}/meta`);
  if (!meta) { app.innerHTML = `<div class="home"><div class="home-box"><h1>문제의 마블</h1><div class="panel"><h2 style="margin:0">방 ${esc(code)}을 찾을 수 없어요</h2><p>방 번호를 다시 확인해 주세요.</p></div></div></div>`; return; }
  sid = localStorage.getItem('mm_sid_' + code);
  if (sid && await read(`${base}/students/${sid}`)) enter(); else joinForm();
}

function joinForm(msg = '') {
  stopScreen(); unsub.forEach(u => u()); unsub = []; screen = '';
  app.innerHTML = `<div class="home"><div class="home-box" style="max-width:440px">
    <h1>문제의 마블</h1>
    <div class="panel" style="display:flex;flex-direction:column;gap:12px">
      <h2 style="margin:0">방 ${esc(code)} 입장</h2>
      <p class="hint" style="margin:0">다시 들어올 때도 같은 번호와 닉네임을 써요.</p>
      <label class="field">번호<input id="num" inputmode="numeric" maxlength="2"></label>
      <label class="field">닉네임<input id="nick" maxlength="8"></label>
      <div class="err" id="msg">${esc(msg)}</div>
      <button class="btn" id="go">들어가기</button>
    </div></div></div>`;
  $('#go').onclick = async () => {
    const num = parseInt($('#num').value, 10), nick = $('#nick').value.trim();
    if (!(num >= 1 && num <= 99)) return ($('#msg').textContent = '번호를 넣어 주세요.');
    if (!nick || /[.#$\[\]\/]/.test(nick)) return ($('#msg').textContent = '닉네임을 넣어 주세요. (. # $ [ ] / 는 안 돼요)');
    const id = 'n' + num;
    const meta = await read(`${base}/meta`) || {};
    const all = await read(`${base}/students`) || {};
    const exist = all[id];
    if (exist && exist.nick !== nick) return ($('#msg').textContent = '이미 다른 친구가 쓰는 번호예요. 번호와 닉네임을 확인해 주세요.');
    if (!exist) {
      if (meta.phase !== 'authoring') return ($('#msg').textContent = '이미 게임이 시작됐어요. 선생님께 말씀드려요.');
      if (Object.keys(all).length >= MAX_STUDENTS) return ($('#msg').textContent = `최대 ${MAX_STUDENTS}명까지 들어올 수 있어요.`);
      const used = new Set(Object.values(all).map(s => s.color));
      const free = COLORS.filter(c => !used.has(c));
      const color = free[Math.floor(Math.random() * free.length)] || COLORS[num % COLORS.length];
      const r = await tx(`${base}/students/${id}`, cur => cur && cur.nick !== nick ? undefined : (cur || { num, nick, color, joined: Date.now() }));
      if (!r.ok) return ($('#msg').textContent = '이미 다른 친구가 쓰는 번호예요.');
      localStorage.setItem('mm_sid_' + code, id); sid = id;
      await modal(`<h2>내 배 색이 정해졌어요!</h2><div style="display:flex;justify-content:center">${A.shipSvg(r.value.color, 120)}</div>`, [{ label: '좋아요' }], { host: document.body });
    } else { localStorage.setItem('mm_sid_' + code, id); sid = id; }
    enter();
  };
}

function enter() {
  unsub.push(listen(`${base}/students`, v => {
    S.students = v || {};
    if (!S.students[sid]) { localStorage.removeItem('mm_sid_' + code); joinForm('선생님이 명단에서 지웠어요. 다시 들어와 주세요.'); return; }
    S.me = S.students[sid];
    onData();
  }));
  unsub.push(listen(`${base}/flags`, v => { S.flags = v || {}; onData(); }));
  unsub.push(listen(`${base}/meta`, v => { S.meta = v || {}; route(); onData(); }));
}

function stopScreen() { screenUnsub.forEach(u => u && u()); screenUnsub = []; }
function route() {
  const ph = S.meta.phase;
  const want = ph === 'authoring' ? 'author' : ph === 'lobby' ? 'lobby' : (ph === 'playing' || ph === 'paused' || ph === 'ended') ? 'game' : '';
  if (want && want !== screen) {
    stopScreen(); screen = want;
    if (want === 'author') authorScreen();
    if (want === 'lobby') lobbyScreen();
    if (want === 'game') gameScreen();
  }
  if (screen === 'game') gameMeta();
}
let onDataHook = null;
function onData() { if (onDataHook) onDataHook(); }

function stageShell() {
  app.innerHTML = '<div class="stage-host"><div class="stage" id="stage"></div></div>';
  const st = $('#stage'); fitStage(st); return st;
}
function topbar(title, right = '') {
  return `<div class="panel topbar"><div style="width:48px;height:48px;border-radius:50%;background:#FFE8DC;border:3px solid ${S.me?.color};display:flex;align-items:center;justify-content:center">${A.shipSvg(S.me?.color || '#999', 36)}</div>
    <div><div class="who">${S.me?.num}번 ${esc(S.me?.nick)}</div><div class="title">${title}</div></div><div class="grow"></div>${right}</div>`;
}

/* ───────── 출제 화면 ───────── */
function authorScreen() {
  const st = stageShell();
  st.innerHTML = `<div class="page">${topbar('문제 출제', `<div style="display:flex;align-items:center;gap:10px;padding:6px 12px;background:#F3F7FA;border:2px solid #C7D3DD;border-radius:14px"><div id="myflag"></div><button class="btn small ghost" id="flagBtn">깃발 바꾸기</button></div>`)}
    <div style="flex:1;min-height:0;display:flex;gap:16px">
      <div class="panel" style="flex:1;min-width:0;display:flex;flex-direction:column;gap:12px;overflow:auto" id="form"></div>
      <div class="panel" style="width:420px;flex:none;display:flex;flex-direction:column;gap:10px;min-height:0">
        <div style="display:flex;align-items:baseline;justify-content:space-between"><div class="jua" style="font-size:22px">내가 낸 문제</div><div class="jua" id="cnt" style="font-size:20px;color:#D9480F"></div></div>
        <div class="progress"><div id="bar"></div></div><div id="cntmsg" class="hint"></div>
        <div class="qlist" id="mylist" style="flex:1;min-height:0"></div>
      </div></div></div>`;
  const newForm = () => questionForm($('#form'), {}, { onSave: saveQ });
  const saveQ = async ({ data, image }, qid) => {
    if (!qid && Object.keys(S.myQ).length >= MAX_Q) { toast(`문제는 ${MAX_Q}개까지 낼 수 있어요`); return; }
    const id = qid || newKey(`${base}/questions/${sid}`);
    const up = {};
    const prev = S.myQ[id] || {};
    up[`questions/${sid}/${id}`] = { ...data, img: image === undefined ? !!prev.img : !!image, level: prev.level || 10, right: prev.right || 0, wrong: prev.wrong || 0, ts: prev.ts || Date.now() };
    if (image !== undefined) up[`qimages/${id}`] = image;
    await patch(base, up);
    toast(qid ? '고쳤어요' : '문제를 저장했어요');
    newForm();
  };
  newForm();
  screenUnsub.push(listen(`${base}/questions/${sid}`, v => {
    S.myQ = v || {};
    const ids = Object.keys(S.myQ).sort((a, b) => (S.myQ[a].ts || 0) - (S.myQ[b].ts || 0));
    const n = ids.length;
    $('#cnt').textContent = `${n} / ${MAX_Q}`;
    $('#bar').style.width = Math.min(100, n / MAX_Q * 100) + '%';
    $('#cntmsg').innerHTML = n >= MIN_Q ? `<span class="ok">최소 ${MIN_Q}문제를 채웠어요. 더 내도 좋아요.</span>` : `<span class="err">최소 ${MIN_Q}문제를 내야 해요. (${MIN_Q - n}문제 남음)</span>`;
    $('#mylist').innerHTML = ids.reverse().map(id => {
      const q = S.myQ[id];
      return `<div class="qcard"><div class="grow"><span class="badge">${TYPE_NAME[q.type]}</span>${q.img ? ' <span class="badge">사진</span>' : ''}
        <div class="jua" style="font-size:17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(q.type === 'blank' ? q.sentence : q.text)}</div>
        <div class="ok">정답: ${esc(answerText(q))}</div></div>
        <button class="btn small blue" data-p="${id}" style="padding:6px 10px;font-size:15px;flex:none">미리보기</button>
        <button class="iconbtn" data-e="${id}" aria-label="고치기"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1D3557" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/></svg></button>
        <button class="iconbtn" data-d="${id}" aria-label="지우기"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1D3557" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button></div>`;
    }).join('') || '<p class="hint">왼쪽에서 첫 문제를 만들어 보세요.</p>';
    $$('[data-d]').forEach(b => b.onclick = async () => {
      const ok = await modal('<h2>이 문제를 지울까요?</h2>', [{ label: '취소', value: false, kind: 'ghost' }, { label: '지우기', value: true, kind: 'red' }]);
      if (ok) { await del(`${base}/questions/${sid}/${b.dataset.d}`); await del(`${base}/qimages/${b.dataset.d}`); }
    });
    $$('[data-p]').forEach(b => b.onclick = async () => {
      const id = b.dataset.p, q = S.myQ[id];
      previewQuestion(q, q.img ? await read(`${base}/qimages/${id}`) : null);
    });
    $$('[data-e]').forEach(b => b.onclick = async () => {
      const id = b.dataset.e, q = S.myQ[id];
      const img = q.img ? await read(`${base}/qimages/${id}`) : null;
      questionForm($('#form'), { ...q }, { existingImage: img, saveLabel: '고친 내용 저장', onCancel: newForm, onSave: r => saveQ(r, id) });
    });
  }));
  const drawFlag = () => { const f = $('#myflag'); if (f) f.innerHTML = flagMini(S.flags[sid], S.me?.color); };
  onDataHook = drawFlag; drawFlag();
  $('#flagBtn').onclick = flagDialog;
}

function flagMini(img, color, w = 44, h = 30) {
  return img ? `<img src="${img}" alt="내 깃발" style="width:${w}px;height:${h}px;object-fit:cover;border:2px solid #4A3520;border-radius:3px">`
    : `<svg width="${w}" height="${h}" viewBox="0 0 44 30" aria-hidden="true"><rect x="1" y="1" width="42" height="28" fill="${color}" stroke="#4A3520" stroke-width="2"/><circle cx="22" cy="15" r="7" fill="#fff"/></svg>`;
}

async function flagDialog() {
  let data = null;
  const r = await modal(`<h2>깃발 바꾸기</h2>
    <p class="hint" style="margin:0">사진을 고르면 가운데를 3:2로 잘라 작게 줄여서 저장해요.</p>
    <div id="fprev" style="display:flex;justify-content:center;padding:10px;background:#F3F7FA;border-radius:12px">${flagMini(S.flags[sid], S.me.color, 240, 160)}</div>
    <label class="btn ghost" style="text-align:center">사진 고르기 (사진첩 또는 카메라)<input type="file" accept="image/*" id="ffile" hidden></label>
    <div id="fmsg" class="hint"></div>`,
    [{ label: '기본 깃발로', value: 'reset', kind: 'gray' }, { label: '취소', value: null, kind: 'ghost' }, { label: '저장', value: 'save' }], {
      onOpen: w => {
        $('#ffile', w).onchange = async e => {
          const f = e.target.files[0]; if (!f) return;
          $('#fmsg', w).textContent = '사진을 줄이는 중…';
          try { data = await makeFlag(f); $('#fprev', w).innerHTML = flagMini(data, S.me.color, 240, 160); $('#fmsg', w).textContent = `준비됐어요 (약 ${Math.round(data.length * 0.75 / 1024)}KB)`; }
          catch (err) { $('#fmsg', w).textContent = '이 사진은 쓸 수 없어요. 다른 사진을 골라 주세요.'; }
        };
      }
    });
  if (r === 'save' && data) { await put(`${base}/flags/${sid}`, data); toast('깃발을 바꿨어요'); }
  if (r === 'reset') { await del(`${base}/flags/${sid}`); toast('기본 깃발로 바꿨어요'); }
}

/* ───────── 대기실 ───────── */
function lobbyScreen() {
  const st = stageShell();
  st.innerHTML = `<div class="page">${topbar('대기실', '<div class="pill" style="background:#FFF4C9;color:#6B4300">선생님이 시작하면 출발해요</div>')}
    <div style="flex:1;min-height:0;display:flex;gap:16px">
      <div class="panel" style="flex:1;display:flex;flex-direction:column;align-items:center;gap:12px">
        <div class="jua" style="font-size:26px;align-self:flex-start">내 섬 이름 짓기</div>
        <svg id="mysl" width="360" height="250" viewBox="-80 -95 160 120" aria-hidden="true"></svg>
        <label class="field" style="width:100%">섬 이름 (10글자까지)<input id="iname" maxlength="10" placeholder="예: 번개섬"></label>
        <div id="imsg" class="hint" style="align-self:flex-start"></div>
        <div style="display:flex;gap:10px;width:100%"><button class="btn ghost" id="flagBtn" style="flex:1">깃발 바꾸기</button><button class="btn" id="isave" style="flex:2">이름 정하기</button></div>
      </div>
      <div class="panel" style="width:380px;flex:none;display:flex;flex-direction:column;gap:10px;min-height:0">
        <div style="display:flex;justify-content:space-between;align-items:baseline"><div class="jua" style="font-size:22px">친구들의 섬</div><div class="hint" id="ncount"></div></div>
        <div class="namegrid" id="names"></div>
      </div></div></div>`;
  $('#flagBtn').onclick = flagDialog;
  let myCell = null, filled = false;
  const draw = () => {
    const isl = S.game.islands || {};
    myCell = Object.keys(isl).find(k => isl[k] && isl[k].orig === sid);
    const mine = myCell !== undefined ? isl[myCell] : null;
    $('#mysl').innerHTML = A.DEFS + `<rect x="-200" y="-200" width="400" height="400" fill="#BFEFF8"/>` + A.island(0, 0, 50, 24) +
      A.flag(-30, 2, S.me?.color || '#999', S.flags[sid], 0) + A.palm(14, 0, 1.3) + A.palm(32, 6, 0.9);
    if (mine && !filled) { $('#iname').value = mine.name || ''; filled = true; }
    $('#imsg').innerHTML = mine ? (mine.name ? `게임판에는 <b>${esc(S.me.nick)}의 ${esc(mine.name)}</b>(으)로 보여요.` : `이름을 안 정하면 기본 이름 '섬'이 붙어 '${esc(S.me.nick)}의 섬'으로 보여요.`) : '내 섬을 찾는 중이에요…';
    const rows = Object.values(isl).filter(i => i && i.orig);
    $('#ncount').textContent = `${rows.filter(i => i.name).length} / ${rows.length}명 완료`;
    $('#names').innerHTML = rows.map(i => { const s = S.students[i.orig]; return `<div><span class="dot" style="background:${s?.color || '#999'}"></span>${esc(s?.nick || '?')}의 ${esc(i.name || '섬')}</div>`; }).join('');
  };
  screenUnsub.push(listen(`${base}/game`, v => { S.game = v || {}; draw(); }));
  onDataHook = draw;
  $('#isave').onclick = async () => {
    if (myCell === undefined || myCell === null) return;
    const r = await setIslandName(code, Number(myCell), $('#iname').value, S.game.islands[myCell].name);
    $('#imsg').innerHTML = r === true ? '<span class="ok">이름을 정했어요!</span>' : `<span class="err">${esc(r)}</span>`;
  };
}

/* ───────── 게임 화면 ───────── */
const AUTO_ROLL = 10000; // 이 시간 안에 안 굴리면 자동으로 굴려요 (ms)
let autoLeft = null, autoLast = 0, autoSec = 0;
let gen = 0; // 게임 화면을 새로 열 때마다 1씩 늘어요 (지난 게임의 차례가 남지 않게)
let board, busy = false, warned = false, lastNoticeKey = '', lastCash = null, lastPot = null;
const G = () => S.game || {};
const ME = () => (G().players || {})[sid] || {};
const cells = () => G().cells || [];
const nick = s => S.students[s]?.nick || '(나간 학생)';
const josa = (w, a, b) => { const c = String(w).charCodeAt(String(w).length - 1); return (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28) ? a : b; };
const myIslands = () => Object.entries(G().islands || {}).filter(([, i]) => i && i.owner === sid).map(([k, i]) => [Number(k), i]);

function gameScreen() {
  gen++; busy = false;
  const st = stageShell();
  st.innerHTML = `<svg class="board" id="board"></svg>
    <div class="hud hud-me"><div id="meship"></div><div><div class="small" id="mename"></div><div class="big" id="mecash"></div></div></div>
    <div class="hud hud-pot" id="pot"></div>
    <div class="hud-right"><div class="box time" id="timebox"><span class="small">남은 시간</span><b id="time"></b></div>
      <div class="box"><span class="small">내 섬</span><b id="nisl"></b></div><div class="box"><span class="small">우대권</span><b id="ncp"></b></div><div class="box"><span class="small">세계일주</span><b id="nlap"></b></div>
      <button class="sndbtn" id="snd" type="button" aria-label="소리 켜기/끄기"></button></div>
    <div class="notices" id="notices"></div>
    <div class="movechip hidden" id="movechip"></div>
    <button class="btn rollbtn" id="roll" type="button">주사위 굴리기</button>
    <div class="banner hidden" id="banner"></div>
    <div class="cover hidden" id="cover"></div>`;
  warned = false; lastCash = null; lastPot = null;
  board = new Board($('#board'), { withShip: true, onEvent: boardSound });
  $('#roll').onclick = turn;
  const snd = () => { const b = $('#snd'); b.innerHTML = soundIcon(isOn()); b.classList.toggle('off', !isOn()); };
  $('#snd').onclick = () => { setOn(!isOn()); snd(); play('pop'); }; snd();
  screenUnsub.push(listen(`${base}/game`, v => { S.game = v || {}; drawGame(); }));
  screenUnsub.push(listen(`${base}/game/notices/${sid}`, v => drawNotices(v || {})));
  const t = setInterval(tick, 500); screenUnsub.push(() => clearInterval(t));
  const t2 = setInterval(refreshRoll, 200); screenUnsub.push(() => clearInterval(t2));
  autoLeft = null;
  onDataHook = drawGame;
}

// 게임판에서 일어난 일 중 나와 관계있는 것만 소리 내요 (교실이 너무 시끄럽지 않게)
function boardSound(ev, i, info, before) {
  if (ev === 'acquire') { if (info.owner === sid) play('acquire'); else if (before.owner === sid) play('lost'); return; }
  if (info.owner === sid) play(ev);
}

function drawGame() {
  if (!board || !G().cells) return;
  const key = JSON.stringify(G().cells); if (board.key !== key) { board.setup(G().cells); board.key = key; }
  board.quiet = S.meta.phase !== 'playing';
  const ctx = { students: S.students, flags: S.flags, pot: G().pot || 0, me: sid };
  G().cells.forEach((k, i) => board.draw(i, cellInfo(k, (G().islands || {})[i], ctx)));
  const me = ME();
  if (!busy && me.pos !== undefined) board.shipAt(me.pos || 0, S.me?.color || '#999', false);
  $('#meship').innerHTML = A.shipSvg(S.me?.color || '#999', 48);
  $('#mename').textContent = `${S.me?.num}번 ${S.me?.nick}`;
  const cash = me.cash ?? 0, fmt = v => `<span style="color:${v < 0 ? '#C92A2A' : 'inherit'}">${won(v)}</span>`;
  if (me.cash !== undefined && lastCash !== null && cash !== lastCash) {
    const d = cash - lastCash;
    countUp($('#mecash'), lastCash, cash, fmt);
    const f = document.createElement('div'); f.className = 'money ' + (d > 0 ? 'plus' : 'minus');
    f.textContent = (d > 0 ? '+' : '−') + won(Math.abs(d)); $('#stage').appendChild(f); setTimeout(() => f.remove(), 1700);
    restart($('.hud-me'), d > 0 ? 'up' : 'down');
    play(d > 0 ? 'coin' : 'pay', 150);
  } else if (!$('#mecash')._raf) $('#mecash').innerHTML = fmt(cash);
  if (me.cash !== undefined) lastCash = cash;
  const pot = G().pot || 0;
  if (lastPot !== null && pot !== lastPot) restart($('#pot'), 'pulse');
  lastPot = pot;
  $('#pot').textContent = `보물 상자 ${won(pot)}`;
  $('#nisl').textContent = myIslands().length + '개';
  $('#ncp').textContent = (me.coupons || 0) + '장';
  $('#nlap').textContent = (me.laps || 0) + '바퀴';
  refreshRoll();
}

function drawNotices(v) {
  const list = Object.entries(v).sort((a, b) => (a[1].ts || 0) - (b[1].ts || 0));
  $('#notices').innerHTML = list.slice(-2).map(([, n]) => `<div class="notice">${esc(n.t)}</div>`).join('');
  if (list.length > 6) list.slice(0, list.length - 6).forEach(([k]) => del(`${base}/game/notices/${sid}/${k}`));
  const last = list[list.length - 1];
  if (last && last[0] !== lastNoticeKey) { if (lastNoticeKey) toast(last[1].t); lastNoticeKey = last[0]; }
}

function gameMeta() {
  const ph = S.meta.phase, cover = $('#cover');
  if (!cover) return;
  if (ph === 'paused') { cover.classList.remove('hidden'); cover.innerHTML = '<div class="panel">잠깐 멈췄어요<br><span class="hint" style="font-family:inherit">선생님이 다시 시작할 때까지 기다려요</span></div>'; }
  else if (ph === 'ended') { cover.classList.remove('hidden'); showResults(cover); }
  else cover.classList.add('hidden');
  $('#timebox').classList.toggle('hidden', !S.meta.duration);
  refreshRoll();
}

function tick() {
  const m = S.meta;
  let left = 0;
  if (m.phase === 'playing' && m.endsAt) left = m.endsAt - serverNow();
  else if (m.phase === 'paused') left = m.remaining || 0;
  if ($('#time')) $('#time').textContent = m.duration ? fmtTime(left) : '';
  if (m.phase === 'playing' && m.endsAt) {
    if (left <= 60000 && left > 0 && !warned) { warned = true; toast('1분 남았어요!', 3500); play('alarm'); }
    if (left <= 0) tx(`${base}/meta/phase`, ph => ph === 'playing' ? 'ended' : (ph === null ? null : undefined));
  }
  refreshRoll();
}

function canRoll() {
  const me = ME();
  return S.meta.phase === 'playing' && !busy && me.cash !== undefined && !((me.pauseUntil || 0) > Date.now());
}
function refreshRoll() {
  const b = $('#roll'); if (!b) return;
  const me = ME();
  const wait = (me.pauseUntil || 0) - Date.now();
  const can = canRoll();
  b.disabled = !can;
  const label = wait > 0 ? `${Math.ceil(wait / 1000)}초 쉬어요` : me.world ? '칸 고르기' : me.jail ? '탈출 시도' : '주사위 굴리기';
  // 자동 굴리기: 굴릴 수 있게 된 뒤 10초가 지나면 저절로 굴려요 (세계일주 칸 고르기는 제외)
  const auto = can && !me.world;
  if (!auto) { autoLeft = null; autoSec = 0; b.textContent = label; b.classList.remove('autowarn'); return; }
  const now = performance.now();
  if (autoLeft === null) { autoLeft = AUTO_ROLL; autoLast = now; }
  autoLeft -= now - autoLast; autoLast = now;
  const sec = Math.max(0, Math.ceil(autoLeft / 1000));
  b.innerHTML = `${label} <span class="autosec">${sec}</span>`;
  b.classList.toggle('autowarn', sec <= 3);
  if (sec !== autoSec) { autoSec = sec; if (sec <= 3 && sec > 0) play('tick'); }
  if (autoLeft <= 0) { autoLeft = null; toast('시간이 지나서 자동으로 굴렸어요'); turn(); }
}

const P = path => `${base}/game/players/${sid}/${path}`;
async function credit(who, n) { if (!n || !who || !(G().players || {})[who]) return; await patch(`${base}/game/players/${who}`, { cash: inc(n) }); }
// 빚 바닥(-500)까지만 내고 나머지는 면제. 실제로 낸 금액 반환
async function payOut(amount, to) {
  let paid = 0;
  const r = await tx(P('cash'), c => { if (c === null) return c; paid = Math.max(0, Math.min(amount, c - FLOOR)); return c - paid; });
  if (!r.ok) paid = 0;
  if (paid > 0) {
    if (to === 'pot') await patch(`${base}/game`, { pot: inc(paid) });
    else if (to) await credit(to, paid);
  }
  return paid;
}
// 은행에 내는 돈 (잔액이 충분할 때만)
async function spend(amount) {
  const r = await tx(P('cash'), c => { if (c === null) return c; return c >= amount && c > 0 ? c - amount : undefined; });
  return r.ok && r.value !== null;
}
const notify = (who, t) => add(`${base}/game/notices/${who}`, { t, ts: Date.now() });
const news = t => add(`${base}/game/news`, { t, ts: Date.now() });

async function turn() {
  if (!canRoll()) return;
  busy = true; refreshRoll();
  const g = gen;
  try {
    const me = ME();
    if (me.world) { await worldMove(); return; }
    const a = roll(), b = roll();
    const d = showDice($('#stage'), a, b, a === b ? `더블! ${a} + ${b} = ${a + b}칸!` : `${a} + ${b} = ${a + b}칸!`);
    play('dice');
    await sleep(2500); d.remove();
    await patch(`${base}/game/players/${sid}`, { rolls: inc(1) });
    if (me.jail) { await jailTurn(a, b); return; }
    chip(`${a} + ${b} = ${a + b}칸 이동`);
    await moveSteps(a + b);
    await land(ME().pos);
  } catch (e) { if (g === gen && e.message !== 'stale') { console.error(e); toast('잠깐 문제가 생겼어요. 다시 굴려 주세요.'); } }
  finally { if (g === gen) { busy = false; drawGame(); } }
}
function chip(t) { const c = $('#movechip'); c.textContent = t; c.classList.remove('hidden'); }

async function moveSteps(n, speed = 170) {
  const C = cells().length, g = gen; let pos = ME().pos || 0, passed = false;
  for (let k = 1; k <= n; k++) { pos = (pos + 1) % C; if (pos === 0) passed = true; board.shipAt(pos, S.me.color); play('step', 30); await sleep(speed); if (g !== gen) throw new Error('stale'); }
  if (n > 0) { board.bump(pos); play('land'); await sleep(250); }
  await put(P('pos'), pos);
  if (passed) await lapBonus();
  return pos;
}
async function moveForwardTo(target) { const C = cells().length; return moveSteps((target - (ME().pos || 0) + C) % C, 110); }
async function teleport(target) { board.shipAt(target, S.me.color); board.bump(target); await put(P('pos'), target); await sleep(400); }
async function lapBonus() {
  const amt = myIslands().length ? LAP : LAP_NO_ISLAND;
  await patch(`${base}/game/players/${sid}`, { cash: inc(amt), laps: inc(1) });
  play('lap'); bigPop('세계일주 보상!', `+${won(amt)}`, '#1864AB');
  await sleep(900);
}

async function worldMove() {
  const C = cells();
  const ban = $('#banner'); ban.textContent = '가고 싶은 칸을 눌러요'; ban.classList.remove('hidden');
  const target = await board.pick(i => C[i] !== 'world' && C[i] !== 'treasure');
  ban.classList.add('hidden');
  play('world');
  await patch(`${base}/game/players/${sid}`, { world: false, rolls: inc(1) });
  chip('세계일주 칸에서 바로 이동');
  await moveForwardTo(target);
  await land(target);
}

async function jailTurn(a, b) {
  const me = ME();
  if (me.escapes > 0) {
    await patch(`${base}/game/players/${sid}`, { escapes: inc(-1), jail: 0 });
    await modal('<h2>무인도 탈출권을 썼어요!</h2><p>바로 출발해요.</p>', [{ label: '출발' }], { sound: 'correct' });
  } else if (a === b) {
    await put(P('jail'), 0);
    confetti(undefined, 40);
    await modal('<h2>더블이에요! 탈출 성공</h2>', [{ label: '출발' }], { sound: 'correct' });
  } else {
    await modal('<h2>더블이 아니에요</h2><p>탈출 문제를 맞히면 다음 차례에 바로 출발해요.</p>', [{ label: '문제 풀기' }]);
    const pick = await pickOther();
    let ok = true;
    if (pick) ok = await solve(pick, `<div class="strip" style="background:#1D3557"><div><div class="t">탈출 문제</div><div class="s">출제 ${esc(nick(pick.author))}</div></div></div>`);
    if (ok) { await put(P('jail'), 0); await modal('<h2>탈출 성공!</h2><p>다음 차례에 주사위를 굴려 출발해요.</p>', [{ label: '좋아요' }], { sound: 'lap' }); }
    else {
      const j = (me.jail || 1) + 1;
      if (j > 3) { await put(P('jail'), 0); await modal('<h2>3번 실패했어요</h2><p>자동으로 탈출했어요. 다음 차례에 출발해요.</p>', [{ label: '알겠어요' }]); }
      else { await put(P('jail'), j); await modal(`<h2>아쉬워요</h2><p>남은 탈출 시도: ${4 - j}번</p>`, [{ label: '알겠어요' }]); }
    }
    return;
  }
  chip(`${a} + ${b} = ${a + b}칸 이동`);
  await moveSteps(a + b);
  await land(ME().pos);
}

async function land(i) {
  const k = cells()[i];
  if (k === 'start') return startBuild();
  if (k === 'jail') { await patch(`${base}/game/players/${sid}`, { jail: 1 }); return modal('<h2>무인도에 갇혔어요!</h2><p>다음 차례부터 탈출을 시도해요. 더블이 나오거나 탈출 문제를 맞히면 나가요. (최대 3번)</p>', [{ label: '알겠어요' }], { sound: 'jail' }); }
  if (k === 'treasure') {
    let got = 0;
    await tx(`${base}/game/pot`, p => { if (p === null) return p; got = p; return 0; });
    if (got > 0) { await credit(sid, got); news(`${S.me.nick}${josa(S.me.nick, '이', '가')} 보물섬에서 ${won(got)}를 찾았어요!`); board.coins(i, '보물!'); confetti(undefined, 60); }
    return modal(got > 0 ? `<h2>보물 상자를 열었어요!</h2><p class="jua" style="font-size:30px;margin:0">${won(got)}를 찾았어요</p>` : '<h2>보물섬</h2><p>보물 상자가 비어 있어요.</p>', [{ label: '좋아요' }], { sound: got > 0 ? 'jackpot' : 'pop' });
  }
  if (k === 'world') { await put(P('world'), true); return modal('<h2>세계일주 칸!</h2><p>다음 차례에 주사위 대신 가고 싶은 칸을 골라 바로 가요.</p>', [{ label: '좋아요' }], { sound: 'world' }); }
  if (k === 'donate') {
    const paid = await payOut(DONATE, 'pot');
    return modal(`<h2>기부 칸</h2><p>${won(paid)}를 보물 상자에 냈어요.${paid < DONATE ? ' (빚 바닥이라 나머지는 면제)' : ''}</p>`, [{ label: '확인' }]);
  }
  if (k === 'gold') return goldCard();
  return islandLand(i);
}

async function startBuild() {
  const mine = myIslands().filter(([, s]) => (s.bld || 0) < 3);
  const cash = ME().cash || 0;
  if (!mine.length || cash <= 0) { toast('시작점에 도착했어요!'); return; }
  const btns = mine.map(([i, s]) => ({ label: `${s.name || '섬'}: ${BUILD_NAME[s.bld || 0]} → ${BUILD_NAME[(s.bld || 0) + 1]} (${won(BUILD[s.bld || 0])})`, value: i, disabled: cash < BUILD[s.bld || 0], kind: 'ghost' }));
  btns.push({ label: '다음에', value: null, kind: 'gray' });
  const pick = await modal('<h2>시작점에 딱 도착했어요!</h2><p>내 섬 하나를 골라 건물을 한 단계 올릴 수 있어요.</p>', btns, { cls: 'col' });
  if (pick !== null && pick !== undefined) await build(pick);
}

async function build(i) {
  const s = (G().islands || {})[i]; const b = s.bld || 0; const cost = BUILD[b];
  if (!(await spend(cost))) { toast('돈이 모자라요'); return false; }
  const r = await tx(`${base}/game/islands/${i}`, cur => { if (cur === null) return cur; return cur.owner === sid && (cur.bld || 0) === b ? { ...cur, bld: b + 1 } : undefined; });
  if (!r.ok || !r.value) { await credit(sid, cost); toast('지을 수 없었어요'); return false; }
  toast(`${BUILD_NAME[b + 1]}을 지었어요!`);
  if (b + 1 === 3) news(`${S.me.nick}${josa(S.me.nick, '이', '가')} ${s.name || '섬'}에 호텔을 지었어요!`);
  return true;
}

async function islandLand(i) {
  const isl = (G().islands || {})[i] || {};
  const cash = ME().cash || 0;
  if (!isl.owner) {
    if (cash < ISLAND_PRICE || cash <= 0) return modal(`<h2>빈 섬이에요</h2><p>${won(ISLAND_PRICE)}가 있어야 살 수 있어요.</p>`, [{ label: '알겠어요' }]);
    let name = await modal(`<h2>빈 섬을 살까요?</h2><p class="hint">은행에 ${won(ISLAND_PRICE)}를 내요. 처음 산 사람이 이름을 지어요.</p>
      <label class="field">섬 이름 (비워 두면 '섬')<input id="bn" maxlength="10"></label>`,
      [{ label: '그냥 지나가기', value: null, kind: 'ghost' }, { label: `${won(ISLAND_PRICE)}로 사기`, value: 1, check: w => $('#bn', w).value.trim() || '섬' }]);
    if (!name || name === 1) return;
    if (!(await spend(ISLAND_PRICE))) return toast('돈이 모자라요');
    const r = await tx(`${base}/game/islands/${i}`, cur => { if (cur === null) return cur; return cur.owner ? undefined : { bld: 0, owner: sid, author: sid }; });
    if (!r.ok || !r.value || r.value.owner !== sid) { await credit(sid, ISLAND_PRICE); return modal('<h2>아쉬워요</h2><p>다른 친구가 먼저 샀어요.</p>', [{ label: '알겠어요' }]); }
    let res = await setIslandName(code, i, name, null);
    while (res !== true) {
      name = await modal(`<h2>섬 이름</h2><p class="err">${esc(res)}</p><label class="field">다른 이름<input id="bn2" maxlength="10"></label>`, [{ label: '기본 이름 \'섬\'', value: '섬', kind: 'ghost' }, { label: '정하기', value: 1, check: w => $('#bn2', w).value.trim() || false }]);
      res = await setIslandName(code, i, name, null);
    }
    toast('섬을 샀어요!');
    return;
  }
  if (isl.owner === sid) {
    const b = isl.bld || 0;
    if (b >= 3) return modal(`<h2>내 섬, ${esc(isl.name || '섬')}</h2><p>호텔까지 다 지었어요!</p>`, [{ label: '좋아요' }]);
    const cost = BUILD[b];
    const can = cash >= cost && cash > 0;
    const go = await modal(`<h2>내 섬, ${esc(isl.name || '섬')}에 왔어요</h2><div class="infobox">${BUILD_NAME[b]} → ${BUILD_NAME[b + 1]}<br>건설비 ${won(cost)}<br>통행료 ×${[1, 2, 2.5, 3][b]} → ×${[1, 2, 2.5, 3][b + 1]}${b + 1 === 3 ? '<br>호텔은 인수할 수 없어요' : ''}</div>${can ? '' : '<p class="err">돈이 모자라서 지금은 지을 수 없어요.</p>'}`,
      can ? [{ label: '다음에', value: false, kind: 'ghost' }, { label: `${BUILD_NAME[b + 1]} 짓기`, value: true }] : [{ label: '알겠어요', value: false }]);
    if (go) await build(i);
    return;
  }
  return questionLand(i, isl);
}

// 문제 고르기
async function pickFrom(author) {
  const qs = await read(`${base}/questions/${author}`);
  const ids = Object.keys(qs || {});
  if (!ids.length) return null;
  const solved = ME().solved?.[author] || {};
  let left = ids.filter(k => !solved[k]);
  if (!left.length) { await del(P(`solved/${author}`)); left = ids; }
  const qid = left[Math.floor(Math.random() * left.length)];
  return { author, qid, q: qs[qid] };
}
async function pickOther(exclude = sid) {
  const ids = Object.keys(S.students).filter(s => s !== exclude && s !== sid).sort(() => Math.random() - 0.5);
  for (const a of ids) { const p = await pickFrom(a); if (p) return p; }
  return null;
}

// 문제 풀기 → 맞혔는지 반환 (기록도 남김)
async function solve(pick, head, extraTop = '') {
  const { q, qid, author } = pick;
  const img = q.img ? await read(`${base}/qimages/${qid}`) : null;
  const limit = Number(S.meta.qtime ?? 30) || 0; // 0이면 제한 없음
  const empty = v => v === null || v === undefined || String(v).trim() === '';
  let st, timer = null, timedOut = false;
  const timerBox = limit ? `<div class="qtimer" id="qt"><div class="track"><div class="bar"></div></div><b>${limit}초</b></div>` : '';
  const ans = await modal(`${timerBox}${head}${extraTop}<div class="hint" style="font-weight:700">${TYPE_NAME[q.type]}</div>${questionView(q, img)}<div class="err" id="am"></div>`,
    [{ label: '정답 제출', value: 1, check: w => { if (empty(st.ans)) { $('#am', w).textContent = '답을 골라 주세요.'; return false; } return String(st.ans); } }],
    {
      onOpen: (w, close) => {
        st = bindAnswer(w, q);
        if (!limit) return;
        // 남은 시간: 일시정지 중에는 줄지 않아요
        let left = limit * 1000, last = performance.now(), lastSec = limit;
        const box = $('#qt', w), bar = $('.bar', box), num = $('b', box);
        timer = setInterval(() => {
          const t = performance.now(), dt = t - last; last = t;
          if (!w.isConnected) { clearInterval(timer); return; }
          const paused = S.meta.phase !== 'playing';
          box.classList.toggle('stop', paused);
          if (paused) return;
          left -= dt;
          const sec = Math.max(0, Math.ceil(left / 1000));
          bar.style.width = `${Math.max(0, left) / (limit * 10)}%`;
          if (sec !== lastSec) { lastSec = sec; num.textContent = `${sec}초`; if (sec <= 5 && sec > 0) play('tick'); }
          box.classList.toggle('warn', sec <= 5);
          if (left <= 0) {
            clearInterval(timer); timedOut = true; play('timeup');
            close(empty(st.ans) ? null : String(st.ans));
          }
        }, 100);
      },
    });
  clearInterval(timer);
  const ok = ans !== null && judge(q, ans);
  if (timedOut) toast(ans === null ? '시간이 다 됐어요! 틀린 것으로 해요.' : '시간이 다 돼서 골라 둔 답으로 냈어요.', 3000);
  await tx(`${base}/questions/${author}/${qid}`, cur => {
    if (cur === null) return cur;
    const lv = cur.level || 10;
    return { ...cur, level: Math.max(1, Math.min(20, lv + (ok ? -1 : 1))), right: (cur.right || 0) + (ok ? 1 : 0), wrong: (cur.wrong || 0) + (ok ? 0 : 1) };
  });
  await patch(`${base}/game/players/${sid}`, { answered: inc(1), correct: inc(ok ? 1 : 0), [`solved/${author}/${qid}`]: true });
  pick.ok = ok; pick.ans = ans;
  return ok;
}


async function questionLand(i, isl) {
  const owner = isl.owner, bld = isl.bld || 0, iname = isl.name || '섬';
  let pick = null;
  if (isl.author && isl.author !== sid) pick = await pickFrom(isl.author);
  if (!pick) pick = await pickOther(isl.author);
  if (!pick) return modal('<h2>문제가 없어요</h2><p>그냥 지나가요.</p>', [{ label: '알겠어요' }]);
  const level = pick.q.level || 10;
  const fee = toll(level, bld);
  const color = S.students[owner]?.color || '#9AA3AD';
  const head = `<div class="strip" style="background:${color}"><div><div class="t">${esc(nick(owner))}의 ${esc(iname)}</div><div class="s">${BUILD_NAME[bld]} · 문제 레벨 ${level} · 출제 ${esc(nick(pick.author))}</div></div></div>`;
  const ok = await solve(pick, head, `<div class="tollchip">틀리면 통행료 ${won(fee)}</div>`);
  const q = pick.q, ans = shownAnswer(q, pick.ans);
  if (ok) {
    const live = (G().islands || {})[i] || {};
    const lb = live.bld || 0, price = acqPrice(lb), cash = ME().cash || 0;
    const prot = live.prot && ((G().players || {})[live.owner]?.rolls || 0) < live.prot;
    const can = live.owner === owner && owner !== sid && lb < 3 && !prot && cash >= price && cash > 0;
    let why = '';
    if (live.owner === owner && lb >= 3) why = '호텔이 있는 섬은 인수할 수 없어요.';
    else if (live.owner === owner && prot) why = '이 섬은 막 인수된 섬이라 지금은 인수할 수 없어요.';
    else if (live.owner === owner && cash < price) why = `인수하려면 ${won(price)}가 필요해요.`;
    const body = `<div class="result-ok">정답이에요!</div><div style="font-weight:700">정답: ${esc(answerText(q))}</div><div class="hint">통행료를 내지 않아요. 이 문제는 레벨 ${level}에서 ${Math.max(1, level - 1)}이 됐어요.</div>` +
      (can ? `<div class="jua" style="font-size:22px">${esc(iname)}을 인수할까요?</div><div class="infobox">인수 비용 (섬 200 + 건물 ${lb ? BUILD.slice(0, lb).reduce((a, b) => a + b, 0) : 0}) × 1.5 = ${won(price)}<br>내 돈 ${won(cash)} → ${won(cash - price)}<br>${esc(nick(owner))}${josa(nick(owner), '은', '는')} 거절할 수 없어요.</div>` : why ? `<div class="hint">${why}</div>` : '');
    const go = await modal(body, can ? [{ label: '그냥 지나가기', value: false, kind: 'ghost' }, { label: `${won(price)}로 인수`, value: true }] : [{ label: '좋아요', value: false }]);
    if (go) {
      if (!(await spend(price))) return toast('돈이 모자라요');
      const myRolls = ME().rolls || 0;
      const r = await tx(`${base}/game/islands/${i}`, cur => {
        if (cur === null) return cur;
        const pr = cur.prot && ((G().players || {})[cur.owner]?.rolls || 0) < cur.prot;
        return cur.owner === owner && (cur.bld || 0) === lb && lb < 3 && !pr ? { ...cur, owner: sid, prot: myRolls + PROTECT_ROLLS } : undefined;
      });
      if (!r.ok || !r.value || r.value.owner !== sid) { await credit(sid, price); return modal('<h2>이미 인수됐어요</h2><p>다른 친구가 먼저 인수했어요.</p>', [{ label: '알겠어요' }]); }
      await credit(owner, price);
      const msg = `${S.me.nick}${josa(S.me.nick, '이', '가')} ${won(price)}를 내고 ${iname}${josa(iname, '을', '를')} 인수했습니다.`;
      notify(owner, msg); news(msg); toast('인수했어요!');
    }
    return;
  }
  // 틀림
  let used = false;
  const me = ME();
  if ((me.coupons || 0) > 0) {
    used = await modal(`<div class="result-no">아쉬워요!</div><div style="font-weight:700">정답: ${esc(answerText(q))} · 내 답: ${esc(ans)}</div><div class="jua" style="font-size:22px">우대권을 쓸까요?</div><div class="infobox" style="background:#E7F5FF;color:#1864AB">우대권 ${me.coupons}장이 있어요. 쓰면 통행료 ${won(fee)}를 내지 않아요.</div>`,
      [{ label: '우대권 쓰기', value: true, kind: 'blue' }, { label: `${won(fee)} 내기`, value: false, kind: 'ghost' }]);
  }
  let paid = 0;
  if (used) await patch(`${base}/game/players/${sid}`, { coupons: inc(-1) });
  else {
    paid = await payOut(fee, owner);
    notify(owner, `${S.me.nick}${josa(S.me.nick, '이', '가')} 통행료 ${won(paid)}를 냈습니다.`);
  }
  const atFloor = (ME().cash || 0) <= FLOOR;
  if (atFloor) await put(P('pauseUntil'), Date.now() + PAUSE_MS);
  const lines = [];
  if (!used && (me.coupons || 0) === 0) lines.push(`<div class="result-no">아쉬워요!</div><div style="font-weight:700">정답: ${esc(answerText(q))} · 내 답: ${esc(ans)}</div>`);
  lines.push(used ? '<p>우대권을 써서 통행료를 내지 않았어요.</p>' : `<p>${esc(nick(owner))}에게 통행료 ${won(paid)}를 냈어요.${paid < fee ? ` (빚 바닥 ${won(FLOOR)}이라 ${won(fee - paid)}는 면제)` : ''}</p>`);
  lines.push(`<div class="hint">이 문제는 레벨 ${level}에서 ${Math.min(20, level + 1)}이 됐어요. 다음 사람의 통행료는 내려가요.</div>`);
  if (atFloor) lines.push(`<p class="err">빚 바닥이라 주사위를 10초 동안 쉬어요.</p>`);
  await modal(lines.join(''), [{ label: '알겠어요' }]);
}

async function goldCard() {
  const c = GOLD_CARDS[Math.floor(Math.random() * GOLD_CARDS.length)];
  await modal(`<div class="goldcard ${c.good ? '' : 'bad'}"><svg width="70" height="40" viewBox="-30 -14 60 28" aria-hidden="true"><circle cx="-16" cy="0" r="11" fill="#FFF2B3" stroke="#8A5A00" stroke-width="2"/><circle cx="-16" cy="0" r="4" fill="#FFD43B"/><rect x="-6" y="-3.5" width="32" height="7" fill="#FFF2B3" stroke="#8A5A00" stroke-width="2"/><rect x="14" y="3" width="4" height="7" fill="#FFF2B3" stroke="#8A5A00" stroke-width="1.5"/></svg>
    <div style="font-weight:900;font-size:13px">황금열쇠</div><div class="n">${c.name}</div><div style="font-weight:700">${c.text}</div></div>`, [{ label: '확인' }]);
  const C = cells();
  const fees = (t) => myIslands().reduce((a, [, s]) => a + (t[s.bld || 0] || 0), 0);
  switch (c.id) {
    case 'nobel': return credit(sid, 300);
    case 'lotto': return credit(sid, 200);
    case 'scholar': return credit(sid, 100);
    case 'pension': return credit(sid, 50);
    case 'birthday': {
      let sum = 0;
      for (const o of Object.keys(G().players || {})) {
        if (o === sid) continue;
        let p = 0;
        const r = await tx(`${base}/game/players/${o}/cash`, v => { if (v === null) return v; p = Math.max(0, Math.min(10, v - FLOOR)); return v - p; });
        if (r.ok) sum += p;
      }
      await credit(sid, sum);
      news(`${S.me.nick}의 생일! 친구들이 축하금을 보냈어요.`);
      return toast(`축하금 ${won(sum)}를 받았어요!`);
    }
    case 'chance': {
      const pick = await pickOther();
      if (!pick) return;
      const ok = await solve(pick, `<div class="strip" style="background:#A8720B"><div><div class="t">찬스 문제</div><div class="s">맞히면 200달러 · 출제 ${esc(nick(pick.author))}</div></div></div>`);
      if (ok) await credit(sid, 200);
      return modal(ok ? '<div class="result-ok">정답! 200달러를 받아요</div>' : `<div class="result-no">아쉬워요</div><p>정답: ${esc(answerText(pick.q))}</p>`, [{ label: '확인' }]);
    }
    case 'coupon': return patch(`${base}/game/players/${sid}`, { coupons: inc(1) });
    case 'escape': return patch(`${base}/game/players/${sid}`, { escapes: inc(1) });
    case 'highway': await moveForwardTo(0); return land(0);
    case 'worldinv': { const t = C.indexOf('world'); await moveForwardTo(t); return land(t); }
    case 'map': { const t = C.indexOf('treasure'); await moveForwardTo(t); return land(t); }
    case 'study': return payOut(100, 'pot');
    case 'hospital': return payOut(50, 'pot');
    case 'security': { const f = fees([0, 10, 30, 50]); if (f) await payOut(f, 'pot'); return toast(f ? `방범비 ${won(f)}를 냈어요` : '건물이 없어서 낼 돈이 없어요'); }
    case 'repair': { const f = fees([0, 30, 60, 100]); if (f) await payOut(f, 'pot'); return toast(f ? `수리비 ${won(f)}를 냈어요` : '건물이 없어서 낼 돈이 없어요'); }
    case 'moveback': {
      const n = Math.random() < 0.5 ? 2 : 3; let pos = ME().pos || 0;
      for (let k = 0; k < n; k++) { pos = (pos - 1 + C.length) % C.length; board.shipAt(pos, S.me.color); play('step', 30); await sleep(200); }
      board.bump(pos);
      await put(P('pos'), pos); toast(`뒤로 ${n}칸!`); return land(pos);
    }
    case 'gojail': { const t = C.indexOf('jail'); await teleport(t); await put(P('jail'), 1); return modal('<h2>무인도로 왔어요</h2><p>다음 차례부터 탈출을 시도해요.</p>', [{ label: '알겠어요' }], { sound: 'jail' }); }
    case 'typhoon': {
      const list = myIslands().filter(([, s]) => (s.bld || 0) > 0).sort((a, b) => (b[1].bld || 0) - (a[1].bld || 0));
      if (!list.length) return toast('건물이 없어서 아무 일도 없어요');
      const [i, s] = list[0]; const b = s.bld;
      const r = await tx(`${base}/game/islands/${i}`, cur => { if (cur === null) return cur; return cur.owner === sid && cur.bld === b ? { ...cur, bld: b - 1 } : undefined; });
      if (r.ok && r.value) { const back = Math.floor(BUILD[b - 1] / 2); await credit(sid, back); toast(`${s.name || '섬'}: ${BUILD_NAME[b]} → ${BUILD_NAME[b - 1]}, ${won(back)} 돌려받았어요`); }
      return;
    }
  }
}

/* ───────── 결과 ───────── */
async function showResults(cover) {
  if (cover.dataset.done) return; cover.dataset.done = '1';
  play('fanfare'); confetti(undefined, 90);
  const qs = await read(`${base}/questions`) || {};
  const r = ranking(S.students, G().players || {}, G().islands || {}, qs);
  const myRank = r.rows.findIndex(x => x.sid === sid) + 1, me = r.rows.find(x => x.sid === sid) || {};
  cover.innerHTML = `<div class="panel" style="width:760px;display:flex;flex-direction:column;gap:14px;font-family:inherit;font-size:16px">
    <div class="jua" style="font-size:40px;text-align:center">게임 끝!</div>
    <div class="jua" style="font-size:28px;text-align:center">나는 ${myRank}등 · 총자산 ${won(me.assets || 0)}</div>
    <div class="ranklist">${r.rows.slice(0, 5).map((x, k) => `<div><span style="width:30px">${k + 1}</span><span class="dot" style="background:${x.color}"></span><span class="grow">${esc(x.nick)}</span><span>${won(x.assets)}</span></div>`).join('')}</div>
    <div style="display:flex;gap:12px"><div class="infobox grow" style="background:#E7F5FF;color:#1864AB">퀴즈왕: ${r.quiz ? `${esc(r.quiz.nick)} (정답률 ${Math.round(r.quiz.rate * 100)}%)` : '없음'}</div>
    <div class="infobox grow" style="background:#FFF0F6;color:#A61E4D">출제왕: ${r.author ? `${esc(r.author.nick)} (오답 ${r.author.wrongs}번)` : '없음'}</div></div></div>`;
}
