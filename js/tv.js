import { listen, read, tx, serverNow } from './db.js';
import { $, esc, won, fitStage, fmtTime, confetti, restart } from './ui.js';
import { play, isOn, setOn, ready, soundIcon, unlock } from './sfx.js';
import * as A from './art.js';
import { Board, cellInfo } from './board.js';
import { MIN_Q } from './rules.js';
import { ranking } from './stats.js';

export function start(code) {
  const base = `rooms/${code}`;
  const S = { meta: {}, students: {}, flags: {}, game: {}, qcount: {} };
  $('#app').innerHTML = `<div class="stage-host"><div class="stage" id="stage">
    <svg class="board" id="board"></svg>
    <div class="hud" style="left:16px;right:16px;top:14px;gap:16px;z-index:85"><span class="jua" style="font-size:34px">문제의 마블</span><span class="jua" style="font-size:20px;color:#33506E">방 ${esc(code)}</span><span class="jua" id="cnt" style="font-size:20px;color:#33506E"></span>
      <div class="grow"></div><span class="pill" id="time" style="background:#1D3557;color:#fff;font-size:24px"></span><span class="pill" id="pot" style="background:#FFF4C9;color:#6B4300;font-size:22px"></span><span class="pill" id="ph" style="background:#D3F9D8;color:#2B8A3E;font-size:20px"></span><button class="sndbtn" id="snd" type="button" style="height:44px"></button></div>
    <div class="ticker" id="ticker"><span class="tag">소식</span><span id="news">게임 소식이 여기에 나와요</span></div>
    <div class="cover hidden" id="cover"></div>
  </div></div>`;
  fitStage($('#stage'));
  // TV는 게임판에서 일어난 일을 모두 소리로 알려요
  const board = new Board($('#board'), { onEvent: ev => play(ev === 'acquire' ? 'acquire' : ev, 250) });
  const snd = () => {
    const b = $('#snd'), live = isOn() && ready();
    b.innerHTML = soundIcon(live) + `<span class="jua">${!isOn() ? '소리 꺼짐' : live ? '소리 켜짐' : '눌러서 소리 켜기'}</span>`;
    b.classList.toggle('off', !live);
  };
  $('#snd').onclick = () => { if (isOn() && ready()) setOn(false); else { setOn(true); unlock(); } setTimeout(() => { snd(); play('pop'); }, 100); };
  setTimeout(snd, 50); addEventListener('pointerdown', () => setTimeout(snd, 100));
  let lastNews = null;
  const draw = () => {
    const g = S.game;
    if (g.cells) {
      const key = JSON.stringify(g.cells); if (board.key !== key) { board.setup(g.cells); board.key = key; }
      board.quiet = S.meta.phase !== 'playing';
      const ctx = { students: S.students, flags: S.flags, pot: g.pot || 0 };
      g.cells.forEach((k, i) => board.draw(i, cellInfo(k, (g.islands || {})[i], ctx)));
    }
    $('#pot').textContent = g.pot !== undefined ? `보물 상자 ${won(g.pot || 0)}` : '';
    $('#cnt').textContent = `${Object.keys(S.students).length}명`;
    const all = Object.values(g.news || {}).sort((a, b) => b.ts - a.ts);
    const n = all.slice(0, 3).map(x => esc(x.t));
    const html = n.length ? n.join(' &nbsp;·&nbsp; ') : '게임 소식이 여기에 나와요';
    if ($('#news').innerHTML !== html) {
      $('#news').innerHTML = html;
      const top = all[0] ? all[0].ts + all[0].t : '';
      if (lastNews !== null && top && top !== lastNews) { restart($('#news'), 'fresh'); play('news', 400); }
      lastNews = top;
    }
    cover();
  };
  async function cover() {
    const c = $('#cover'), ph = S.meta.phase;
    const url = `${location.origin}${location.pathname}?room=${code}`;
    if (ph === 'authoring' || (!S.game.cells && ph !== 'ended')) {
      c.classList.remove('hidden'); delete c.dataset.done;
      const list = Object.values(S.students).sort((a, b) => a.num - b.num);
      if (c.dataset.mode !== 'auth') {
        c.dataset.mode = 'auth';
        c.innerHTML = `<div class="panel" style="width:1100px;display:flex;gap:30px;font-family:inherit;font-size:16px;align-items:flex-start">
          <div style="display:flex;flex-direction:column;align-items:center;gap:10px"><div class="jua" style="font-size:30px">QR로 들어와요</div><div id="qr" class="qr"></div><div class="linkbox" style="max-width:280px">${esc(url)}</div><div class="jua" style="font-size:26px">방 번호 ${esc(code)}</div></div>
          <div class="grow" style="display:flex;flex-direction:column;gap:10px"><div class="jua" style="font-size:30px">문제를 내는 중이에요 (최소 ${MIN_Q}문제)</div><div class="namegrid" id="who" style="grid-template-columns:repeat(3,minmax(0,1fr))"></div></div></div>`;
        try { new QRCode($('#qr'), { text: url, width: 260, height: 260 }); } catch (e) {}
      }
      $('#who').innerHTML = list.map(s => { const sid = 'n' + s.num; const q = S.qcount[sid] || 0; return `<div style="font-size:15px"><span class="dot" style="background:${s.color}"></span>${esc(s.nick)} · <span style="color:${q >= MIN_Q ? '#2B8A3E' : '#C92A2A'}">${q}문제</span></div>`; }).join('');
    } else if (ph === 'paused') {
      c.dataset.mode = 'pause'; c.classList.remove('hidden'); c.innerHTML = '<div class="panel">잠깐 멈췄어요</div>';
    } else if (ph === 'ended') {
      c.classList.remove('hidden');
      if (c.dataset.mode === 'end') return; c.dataset.mode = 'end';
      play('fanfare'); setTimeout(() => confetti($('#stage'), 120), 300);
      const qs = await read(`${base}/questions`) || {};
      const r = ranking(S.students, S.game.players || {}, S.game.islands || {}, qs);
      const top = r.rows.slice(0, 3);
      const col = (x, place, h, bg) => x ? `<div class="col"><div>${A.shipSvg(x.color, place === 1 ? 110 : 84)}</div><div class="jua" style="font-size:${place === 1 ? 40 : 32}px">${esc(x.nick)}</div><div class="jua" style="font-size:22px;color:#6B4300">${won(x.assets)}</div><div class="bar" style="height:${h}px;background:${bg}">${place}</div></div>` : '';
      c.innerHTML = `<div class="panel" style="width:1180px;display:flex;flex-direction:column;gap:16px;font-family:inherit;font-size:16px">
        <div class="jua" style="font-size:46px;text-align:center">게임 끝! 오늘의 시상</div>
        <div style="display:flex;gap:30px;align-items:flex-end"><div class="podium">${col(top[1], 2, 150, '#CED4DA')}${col(top[0], 1, 210, '#FFC531')}${col(top[2], 3, 110, '#E8A26B')}</div>
        <div class="ranklist grow">${r.rows.slice(3, 10).map((x, k) => `<div><span style="width:34px">${k + 4}</span><span class="grow">${esc(x.nick)}</span><span>${won(x.assets)}</span></div>`).join('')}</div></div>
        <div style="display:flex;gap:16px"><div class="infobox grow" style="background:#E7F5FF;color:#1864AB;font-size:20px">퀴즈왕: ${r.quiz ? `${esc(r.quiz.nick)} · 정답률 ${Math.round(r.quiz.rate * 100)}% (${r.quiz.answered}문제)` : '없음'}</div>
        <div class="infobox grow" style="background:#FFF0F6;color:#A61E4D;font-size:20px">출제왕: ${r.author ? `${esc(r.author.nick)} · 친구들이 ${r.author.wrongs}번 틀렸어요` : '없음'}</div></div></div>`;
    } else { c.classList.add('hidden'); c.dataset.mode = ''; }
  }
  listen(`${base}/meta`, v => { S.meta = v || {}; $('#ph').textContent = { authoring: '출제 중', lobby: '대기실', playing: '게임 중', paused: '일시정지', ended: '게임 끝' }[S.meta.phase] || ''; draw(); });
  listen(`${base}/students`, v => { S.students = v || {}; draw(); });
  listen(`${base}/flags`, v => { S.flags = v || {}; draw(); });
  listen(`${base}/game`, v => { S.game = v || {}; draw(); });
  listen(`${base}/questions`, v => { S.qcount = Object.fromEntries(Object.entries(v || {}).map(([k, q]) => [k, Object.keys(q || {}).length])); if (S.meta.phase === 'authoring') cover(); });
  setInterval(() => {
    const m = S.meta; let t = '';
    if (m.phase === 'playing' && m.endsAt) { const left = m.endsAt - serverNow(); t = `남은 시간 ${fmtTime(left)}`; if (left <= 0) tx(`${base}/meta/phase`, ph => ph === 'playing' ? 'ended' : (ph === null ? null : undefined)); }
    else if (m.phase === 'paused' && m.remaining) t = `남은 시간 ${fmtTime(m.remaining)}`;
    $('#time').textContent = t; $('#time').classList.toggle('hidden', !t);
  }, 500);
}
