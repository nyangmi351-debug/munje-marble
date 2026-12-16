import { listen, put, patch, read, del, tx, serverNow } from './db.js';
import { $, $$, esc, modal, toast, won, fmtTime } from './ui.js';
import { buildCells, START_CASH, MIN_Q, TYPE_NAME, answerText, BUILD_NAME, COLORS } from './rules.js';
import { questionForm, previewQuestion } from './qform.js';
import { ranking } from './stats.js';
import { setIslandName } from './names.js';

const app = $('#app');
const base = () => location.origin + location.pathname;
let unsub = [];
const stopAll = () => { unsub.forEach(u => u && u()); unsub = []; };

export function start() {
  const pin = localStorage.getItem('mm_pin');
  if (pin) rooms(pin); else login();
}

function login() {
  stopAll();
  app.innerHTML = `<div class="home"><div class="home-box" style="max-width:420px">
    <h1>문제의 마블</h1>
    <div class="panel" style="display:flex;flex-direction:column;gap:12px">
      <h2 style="margin:0">선생님 PIN</h2>
      <p class="hint" style="margin:0">처음이면 원하는 숫자 4자리를 정해서 넣으세요. 다음부터는 같은 PIN으로 들어와요.</p>
      <label class="field">PIN 4자리<input id="pin" inputmode="numeric" maxlength="4" type="password" autocomplete="off"></label>
      <div id="msg" class="err"></div>
      <button class="btn" id="go">들어가기</button>
    </div></div></div>`;
  $('#go').onclick = async () => {
    const pin = $('#pin').value.trim();
    if (!/^\d{4}$/.test(pin)) { $('#msg').textContent = '숫자 4자리를 넣어 주세요.'; return; }
    const t = await read(`teachers/${pin}/created`);
    if (!t) await put(`teachers/${pin}/created`, Date.now());
    localStorage.setItem('mm_pin', pin);
    rooms(pin);
  };
}

function rooms(pin) {
  stopAll();
  app.innerHTML = `<div class="teacher">
    <div class="thead"><h1>문제의 마블</h1><span class="pill">교사 PIN ${pin}</span><div class="grow"></div>
      <button class="btn small gray" id="logout">PIN 바꾸기</button></div>
    <div class="panel" style="display:flex;flex-direction:column;gap:12px">
      <div style="display:flex;align-items:center;gap:12px"><h2 style="margin:0">내 방</h2><div class="grow"></div><button class="btn" id="new">새 방 만들기</button></div>
      <div id="list" class="hint">불러오는 중…</div>
    </div></div>`;
  $('#logout').onclick = () => { localStorage.removeItem('mm_pin'); login(); };
  $('#new').onclick = async () => {
    let code;
    for (let i = 0; i < 30; i++) {
      code = String(1000 + Math.floor(Math.random() * 9000));
      if (!(await read(`rooms/${code}/meta`))) break;
    }
    await put(`rooms/${code}/meta`, { teacher: pin, phase: 'authoring', created: Date.now(), duration: 20 });
    await put(`teachers/${pin}/rooms/${code}`, Date.now());
    room(pin, code);
  };
  unsub.push(listen(`teachers/${pin}/rooms`, async v => {
    if (!$('#list')) return;
    const codes = Object.keys(v || {}).sort((a, b) => v[b] - v[a]);
    if (!codes.length) { $('#list').innerHTML = '아직 방이 없어요. 새 방을 만들어 주세요.'; return; }
    $('#list').innerHTML = codes.map(c => `<div style="display:flex;align-items:center;gap:12px;padding:10px 0;border-top:1px solid #E3EAF0">
      <span class="jua" style="font-size:24px">방 ${c}</span><span class="hint">${new Date(v[c]).toLocaleDateString('ko-KR')} 만듦</span><div class="grow"></div>
      <button class="btn small" data-open="${c}">열기</button></div>`).join('');
    $$('[data-open]').forEach(b => b.onclick = () => room(pin, b.dataset.open));
  }));
}

const PHASE = { authoring: '출제 중', lobby: '대기실', playing: '게임 중', paused: '일시정지', ended: '게임 끝' };

function room(pin, code) {
  stopAll();
  const S = { meta: {}, students: {}, questions: {}, game: {}, tab: 'students', dur: 20, qt: 30 };
  const studentUrl = `${base()}?room=${code}`, tvUrl = `${base()}?tv=${code}`;
  app.innerHTML = `<div class="teacher">
    <div class="panel thead">
      <h1>문제의 마블</h1><span class="pill" style="background:#1D3557;color:#fff">방 ${code}</span>
      <span class="pill" id="phase"></span><span class="pill" id="timer" style="background:#FFF4C9;color:#6B4300"></span>
      <span class="pill" id="pot" style="background:#FFF4C9;color:#6B4300"></span>
      <div class="grow"></div><div id="ctrl" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"></div>
      <button class="btn small gray" id="back">방 목록</button>
    </div>
    <div id="help" class="panel hint" style="box-shadow:none;border:2px dashed #9FB3C8"></div>
    <div class="tcols">
      <aside class="side panel" style="display:flex;flex-direction:column;gap:10px">
        <h2 style="margin:0">학생 입장</h2><div class="qr" id="qr"></div>
        <div class="linkbox">${esc(studentUrl)}</div>
        <button class="btn small ghost" id="copyS">학생 링크 복사</button>
        <div class="linkbox">TV: ${esc(tvUrl)}</div>
        <button class="btn small blue" id="openTV">TV 화면 열기</button>
        <button class="btn small gray" id="delRoom">방 삭제</button>
      </aside>
      <main class="main panel" style="display:flex;flex-direction:column;gap:12px">
        <div class="tabs" id="tabs"></div><div id="tabbody"></div>
      </main>
    </div></div>`;
  try { new QRCode($('#qr'), { text: studentUrl, width: 200, height: 200 }); } catch (e) { $('#qr').textContent = 'QR을 만들 수 없어요. 링크를 써 주세요.'; }
  $('#copyS').onclick = () => navigator.clipboard?.writeText(studentUrl).then(() => toast('학생 링크를 복사했어요'));
  $('#openTV').onclick = () => open(tvUrl, '_blank');
  $('#back').onclick = () => rooms(pin);
  $('#delRoom').onclick = async () => {
    const ok = await modal(`<h2>방 ${code}을 지울까요?</h2><p>학생, 문제, 사진, 게임 기록이 모두 지워지고 되돌릴 수 없어요.</p>`,
      [{ label: '취소', value: false, kind: 'ghost' }, { label: '지우기', value: true, kind: 'red' }], { host: document.body });
    if (!ok) return;
    stopAll();
    await del(`rooms/${code}`); await del(`teachers/${pin}/rooms/${code}`);
    toast('방을 지웠어요'); rooms(pin);
  };

  const render = () => { renderHead(); renderTab(); };
  unsub.push(listen(`rooms/${code}/meta`, v => { if (!v) return; S.meta = v; if (v.phase !== 'lobby' && v.duration !== undefined) S.dur = v.duration; if (v.phase !== 'lobby' && v.qtime !== undefined) S.qt = v.qtime; render(); }));
  unsub.push(listen(`rooms/${code}/students`, v => { S.students = v || {}; render(); }));
  unsub.push(listen(`rooms/${code}/questions`, v => { S.questions = v || {}; renderTab(); renderHead(); }));
  unsub.push(listen(`rooms/${code}/game`, v => { S.game = v || {}; renderHead(); if (S.tab !== 'questions') renderTab(); }));
  const tick = setInterval(() => renderTimer(), 500);
  unsub.push(() => clearInterval(tick));

  function qtLabel(q) { q = q ?? 30; return q ? `문제 ${q}초` : '문제 시간 제한 없음'; }
  function qCount(sid) { return Object.keys(S.questions[sid] || {}).length; }
  function renderTimer() {
    const m = S.meta;
    let t = '';
    if (m.phase === 'playing' && m.endsAt) {
      const left = m.endsAt - serverNow();
      t = `${fmtTime(left)} 남음 · ${m.duration}분 게임 · ${qtLabel(m.qtime)}`;
      if (left <= 0) endGame();
    } else if (m.phase === 'paused' && m.remaining) t = `${fmtTime(m.remaining)} 남음 (멈춤)`;
    else if (m.phase === 'playing') t = `시간 제한 없음 · ${qtLabel(m.qtime)}`;
    $('#timer').textContent = t; $('#timer').classList.toggle('hidden', !t);
  }
  function renderHead() {
    const m = S.meta, ph = m.phase;
    $('#phase').textContent = PHASE[ph] || '';
    $('#pot').textContent = S.game.pot !== undefined && ph !== 'authoring' ? `보물 상자 ${won(S.game.pot || 0)}` : '';
    $('#pot').classList.toggle('hidden', !$('#pot').textContent);
    renderTimer();
    const n = Object.keys(S.students).length;
    const lacking = Object.entries(S.students).filter(([sid]) => qCount(sid) < MIN_Q).map(([, s]) => s.nick);
    let c = '', help = '';
    if (ph === 'authoring') {
      c = `<button class="btn" id="toLobby" ${!n || lacking.length ? 'disabled' : ''}>게임판 만들고 대기실 열기</button>`;
      help = !n ? '학생들이 QR 코드나 링크로 들어오면 문제를 내기 시작해요.'
        : lacking.length ? `모든 학생이 문제를 ${MIN_Q}개 이상 내야 대기실을 열 수 있어요. 아직: ${lacking.map(esc).join(', ')}`
          : `모두 ${MIN_Q}문제 이상 냈어요. 게임판을 만들면 학생들이 섬 이름을 지어요. (지금 ${n}명)`;
    } else if (ph === 'lobby') {
      c = `<div class="setcol"><div class="setrow"><span class="setlbl">게임 시간</span><div class="timesel" id="tsel">${[10, 15, 20, 0].map(d => `<button data-d="${d}" class="${S.dur === d ? 'on' : ''}">${d ? d + '분' : '제한 없음'}</button>`).join('')}</div></div>
        <div class="setrow"><span class="setlbl">문제 풀기 시간</span><div class="timesel" id="qsel">${[10, 20, 30, 40, 0].map(d => `<button data-q="${d}" class="${S.qt === d ? 'on' : ''}">${d ? d + '초' : '제한 없음'}</button>`).join('')}</div></div></div>
        <button class="btn" id="startG">게임 시작</button><button class="btn small ghost" id="toAuth">출제 단계로</button>`;
      help = '게임 시간과 문제 풀기 시간을 고르고 시작해요. 게임 시간이 다 되면 자동으로 끝나고, 그 전에 게임 종료를 눌러도 돼요. 문제 풀기 시간이 지나면 골라 둔 답(써 둔 답)이 있으면 그 답으로 내고, 없으면 틀린 것으로 해요. 섬 이름을 안 지은 학생은 기본 이름 \'섬\'이 붙어요.';
    } else if (ph === 'playing') {
      c = `<button class="btn yellow" id="pause">일시정지</button><button class="btn red" id="end">게임 종료</button>`;
      help = '일시정지를 누르면 주사위, 열려 있는 문제 창, 남은 시간이 모두 멈춰요.';
    } else if (ph === 'paused') {
      c = `<button class="btn" id="resume">다시 진행</button><button class="btn red" id="end">게임 종료</button>`;
      help = '지금 게임이 멈춰 있어요.';
    } else if (ph === 'ended') {
      c = `<button class="btn" id="dlRes">결과 메모장 저장</button><button class="btn blue" id="replay">다시 하기</button><button class="btn yellow" id="toAuthEnd">문제 출제 단계로</button>`;
      help = '다시 하기: 같은 문제로 돈과 섬만 처음으로 돌려 바로 대기실로 가요. 문제 출제 단계로: 학생들이 문제를 고치거나 더 내고, 지난 게임에 없던 학생도 새로 들어올 수 있어요. 둘 다 문제는 그대로 남고, 문제 레벨과 정답률은 처음으로 돌아가요. 결과가 필요하면 먼저 결과 메모장 저장을 눌러 주세요.';
    }
    $('#ctrl').innerHTML = c; $('#help').textContent = help;
    $('#toLobby') && ($('#toLobby').onclick = buildBoard);
    $('#toAuth') && ($('#toAuth').onclick = () => patch(`rooms/${code}/meta`, { phase: 'authoring' }));
    $$('#tsel button').forEach(b => b.onclick = () => { S.dur = Number(b.dataset.d); renderHead(); });
    $$('#qsel button').forEach(b => b.onclick = () => { S.qt = Number(b.dataset.q); renderHead(); });
    $('#startG') && ($('#startG').onclick = startGame);
    $('#pause') && ($('#pause').onclick = () => patch(`rooms/${code}/meta`, { phase: 'paused', remaining: S.meta.endsAt ? Math.max(0, S.meta.endsAt - serverNow()) : 0 }));
    $('#resume') && ($('#resume').onclick = () => patch(`rooms/${code}/meta`, { phase: 'playing', endsAt: S.meta.remaining ? serverNow() + S.meta.remaining : 0 }));
    $('#end') && ($('#end').onclick = async () => {
      const ok = await modal('<h2>게임을 끝낼까요?</h2><p>지금 총자산으로 순위를 정해요.</p>', [{ label: '취소', value: false, kind: 'ghost' }, { label: '끝내기', value: true, kind: 'red' }], { host: document.body });
      if (ok) endGame();
    });
    $('#replay') && ($('#replay').onclick = resetGame);
    $('#toAuthEnd') && ($('#toAuthEnd').onclick = backToAuthoring);
    $('#dlRes') && ($('#dlRes').onclick = downloadResult);
    // 탭
    const tabs = [['students', `학생 ${n}명`], ['questions', `문제 ${Object.values(S.questions).reduce((a, q) => a + Object.keys(q || {}).length, 0)}개`]];
    if (S.game.cells) tabs.push(['islands', '섬 이름'], ['result', '순위']);
    $('#tabs').innerHTML = tabs.map(([k, l]) => `<button type="button" data-tab="${k}" class="${S.tab === k ? 'on' : ''}">${l}</button>`).join('');
    $$('#tabs button').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; renderHead(); renderTab(); });
  }

  function renderTab() {
    const body = $('#tabbody');
    const players = S.game.players || {}, islands = S.game.islands || {};
    if (S.tab === 'students') {
      const rows = Object.entries(S.students).sort((a, b) => a[1].num - b[1].num);
      body.innerHTML = rows.length ? `<div class="tablebox"><table class="list"><thead><tr><th>번호</th><th>닉네임</th><th>배 색</th><th>낸 문제</th><th style="text-align:right">현금</th><th style="text-align:right">섬</th><th style="text-align:right">관리</th></tr></thead><tbody>
        ${rows.map(([sid, s]) => {
          const pl = players[sid]; const isl = Object.values(islands).filter(i => i && i.owner === sid).length;
          return `<tr><td class="jua">${s.num}</td><td>${esc(s.nick)}</td><td><span class="dot" style="width:16px;height:16px;background:${s.color};border:2px solid #4A3520"></span></td>
            <td style="color:${qCount(sid) >= MIN_Q ? '#2B8A3E' : '#C92A2A'}">${qCount(sid)}문제</td>
            <td style="text-align:right;color:${pl && pl.cash < 0 ? '#C92A2A' : 'inherit'}">${pl ? won(pl.cash) : '-'}</td><td style="text-align:right">${S.game.cells ? isl + '개' : '-'}</td>
            <td style="text-align:right"><button class="btn small red" data-kick="${sid}">삭제</button></td></tr>`;
        }).join('')}</tbody></table></div>` : '<p class="hint">아직 들어온 학생이 없어요.</p>';
      $$('[data-kick]').forEach(b => b.onclick = async () => {
        const st = S.students[b.dataset.kick];
        const ok = await modal(`<h2>${esc(st.nick)} 학생을 삭제할까요?</h2><p>학생이 낸 문제와 섬은 그대로 남아요.</p>`, [{ label: '취소', value: false, kind: 'ghost' }, { label: '삭제', value: true, kind: 'red' }], { host: document.body });
        if (ok) { await del(`rooms/${code}/students/${b.dataset.kick}`); await del(`rooms/${code}/flags/${b.dataset.kick}`); }
      });
    } else if (S.tab === 'questions') {
      const all = [];
      for (const [sid, qs] of Object.entries(S.questions)) for (const [qid, q] of Object.entries(qs || {})) all.push({ sid, qid, q });
      all.sort((a, b) => (S.students[a.sid]?.num ?? 99) - (S.students[b.sid]?.num ?? 99) || (a.q.ts || 0) - (b.q.ts || 0));
      body.innerHTML = all.length ? `<div class="qlist" style="max-height:640px">${all.map(({ sid, qid, q }) => {
        const tries = (q.right || 0) + (q.wrong || 0);
        const t = q.type === 'blank' ? q.sentence : q.text;
        return `<div class="qcard"><div class="grow"><div><span class="badge">${TYPE_NAME[q.type]}</span> <span class="hint">${esc(S.students[sid]?.nick || '(나간 학생)')} · 레벨 ${q.level || 10}${tries ? ` · 정답률 ${Math.round((q.right || 0) / tries * 100)}% (${tries}번)` : ''}${q.img ? ' · 사진 있음' : ''}</span></div>
          <div class="jua" style="font-size:17px">${esc(t)}</div><div class="ok">정답: ${esc(answerText(q))}</div></div>
          ${q.img ? `<button class="btn small ghost" data-img="${qid}">사진</button>` : ''}
          <button class="btn small blue" data-pv="${sid}/${qid}">미리보기</button><button class="btn small ghost" data-edit="${sid}/${qid}">고치기</button><button class="btn small red" data-del="${sid}/${qid}">지우기</button></div>`;
      }).join('')}</div>` : '<p class="hint">아직 문제가 없어요.</p>';
      $$('[data-img]').forEach(b => b.onclick = async () => {
        const url = await read(`rooms/${code}/qimages/${b.dataset.img}`);
        modal(url ? `<img class="qimg" src="${url}" alt="문제 사진">` : '<p>사진이 없어요.</p>', [{ label: '닫기', value: 0, kind: 'ghost' }], { host: document.body });
      });
      $$('[data-pv]').forEach(b => b.onclick = async () => {
        const [sid, qid] = b.dataset.pv.split('/');
        const q = S.questions[sid][qid];
        previewQuestion(q, q.img ? await read(`rooms/${code}/qimages/${qid}`) : null);
      });
      $$('[data-del]').forEach(b => b.onclick = async () => {
        const [sid, qid] = b.dataset.del.split('/');
        const ok = await modal('<h2>이 문제를 지울까요?</h2>', [{ label: '취소', value: false, kind: 'ghost' }, { label: '지우기', value: true, kind: 'red' }], { host: document.body });
        if (ok) { await del(`rooms/${code}/questions/${sid}/${qid}`); await del(`rooms/${code}/qimages/${qid}`); }
      });
      $$('[data-edit]').forEach(b => b.onclick = async () => {
        const [sid, qid] = b.dataset.edit.split('/');
        const q = S.questions[sid][qid];
        const img = q.img ? await read(`rooms/${code}/qimages/${qid}`) : null;
        let closeFn;
        modal('<h2>문제 고치기</h2><div id="ef" style="display:flex;flex-direction:column;gap:12px"></div>', [], {
          host: document.body, wide: true, onOpen: (w, close) => {
            closeFn = close;
            questionForm($('#ef', w), { ...q }, {
              existingImage: img, saveLabel: '고친 내용 저장', onCancel: () => close(),
              onSave: async ({ data, image }) => {
                const up = {};
                for (const k of ['text', 'sentence', 'alts', 'answers', 'ox', 'choices', 'correct']) up[`questions/${sid}/${qid}/${k}`] = data[k] ?? null;
                up[`questions/${sid}/${qid}/type`] = data.type;
                if (image !== undefined) { up[`qimages/${qid}`] = image; up[`questions/${sid}/${qid}/img`] = !!image; }
                await patch(`rooms/${code}`, up); close(); toast('고쳤어요');
              }
            });
          }
        });
      });
    } else if (S.tab === 'islands') {
      const cells = S.game.cells || [];
      const list = cells.map((k, i) => [i, k]).filter(([i, k]) => k === 'island' && islands[i] && islands[i].owner);
      body.innerHTML = `<div class="tablebox"><table class="list"><thead><tr><th>칸</th><th>섬 이름</th><th>주인</th><th>건물</th><th style="text-align:right">관리</th></tr></thead><tbody>
        ${list.map(([i]) => { const s = islands[i]; return `<tr><td>${i}</td><td class="jua" style="font-size:18px">${esc(s.name || '섬')}</td><td>${esc(S.students[s.owner]?.nick || '(나간 학생)')}</td><td>${BUILD_NAME[s.bld || 0]}</td>
          <td style="text-align:right"><button class="btn small ghost" data-rename="${i}">이름 고치기</button></td></tr>`; }).join('')}</tbody></table></div>`;
      $$('[data-rename]').forEach(b => b.onclick = async () => {
        const i = Number(b.dataset.rename);
        const v = await modal(`<h2>섬 이름 고치기</h2><label class="field">새 이름<input id="nn" maxlength="10" value="${esc(islands[i].name || '')}"></label><div class="err" id="nm"></div>`,
          [{ label: '취소', value: null, kind: 'ghost' }, { label: '저장', value: 1, check: w => $('#nn', w).value.trim() || false }], { host: document.body });
        if (!v || v === 1) return;
        const r = await setIslandName(code, i, v, islands[i].name);
        toast(r === true ? '바꿨어요' : r);
      });
    } else if (S.tab === 'result') {
      const r = ranking(S.students, players, islands, S.questions);
      body.innerHTML = `<div class="tablebox"><table class="list"><thead><tr><th>순위</th><th>닉네임</th><th style="text-align:right">총자산</th><th style="text-align:right">현금</th><th style="text-align:right">섬</th><th style="text-align:right">정답률</th><th style="text-align:right">내 문제 오답</th></tr></thead><tbody>
        ${r.rows.map((x, k) => `<tr><td class="jua">${k + 1}</td><td>${esc(x.nick)}</td><td style="text-align:right">${won(x.assets)}</td><td style="text-align:right">${won(x.cash)}</td><td style="text-align:right">${x.islands}</td>
          <td style="text-align:right">${x.answered ? Math.round(x.rate * 100) + '% (' + x.answered + '문제)' : '-'}</td><td style="text-align:right">${x.wrongs}번</td></tr>`).join('')}</tbody></table></div>
        <p><button class="btn small" id="dlRes2">결과 메모장 저장</button></p>
        <p class="hint">퀴즈왕: ${r.quiz ? esc(r.quiz.nick) : '아직 없음(10문제 이상 푼 학생)'} · 출제왕: ${r.author ? esc(r.author.nick) : '아직 없음'}</p>`;
      $('#dlRes2').onclick = downloadResult;
    }
  }

  function downloadResult() {
    const r = ranking(S.students, S.game.players || {}, S.game.islands || {}, S.questions);
    const text = r.rows.map(x => `${x.nick} ${x.assets}`).join('\r\n') + '\r\n';
    const d = new Date(), p2 = v => String(v).padStart(2, '0');
    const name = `문제의마블_결과_${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}_${p2(d.getHours())}${p2(d.getMinutes())}.txt`;
    const url = URL.createObjectURL(new Blob(['\uFEFF' + text], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('결과 파일을 저장했어요');
  }

  async function buildBoard() {
    const sids = Object.keys(S.students).sort((a, b) => S.students[a].num - S.students[b].num);
    const cells = buildCells(sids.length);
    const islandIdx = cells.map((k, i) => k === 'island' ? i : -1).filter(i => i >= 0);
    for (let i = islandIdx.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [islandIdx[i], islandIdx[j]] = [islandIdx[j], islandIdx[i]]; }
    const islands = {};
    islandIdx.forEach((cell, k) => { islands[cell] = k < sids.length ? { owner: sids[k], author: sids[k], orig: sids[k], bld: 0 } : { bld: 0 }; });
    await put(`rooms/${code}/game`, { cells, islands, pot: 0 });
    await del(`rooms/${code}/names`);
    await patch(`rooms/${code}/meta`, { phase: 'lobby' });
  }
  async function startGame() {
    const players = {};
    for (const sid of Object.keys(S.students)) players[sid] = { cash: START_CASH, pos: 0, rolls: 0, coupons: 0, escapes: 0, jail: 0, world: false, answered: 0, correct: 0 };
    await patch(`rooms/${code}/game`, { players, pot: 0, news: null, notices: null });
    const d = S.dur;
    await patch(`rooms/${code}/meta`, { phase: 'playing', duration: d, qtime: S.qt, endsAt: d ? serverNow() + d * 60000 : 0, remaining: null, started: Date.now() });
  }
  async function endGame() {
    await tx(`rooms/${code}/meta/phase`, ph => (ph === 'playing' || ph === 'paused') ? 'ended' : (ph === null ? null : undefined));
  }
  // 문제 레벨·정답 기록을 처음으로 (문제 자체는 그대로)
  function questionReset(up) {
    for (const [sid, qs] of Object.entries(S.questions)) for (const qid of Object.keys(qs || {})) {
      up[`questions/${sid}/${qid}/level`] = 10; up[`questions/${sid}/${qid}/right`] = 0; up[`questions/${sid}/${qid}/wrong`] = 0;
    }
    return up;
  }
  // 게임이 끝난 뒤 문제 출제 단계로: 게임 기록만 지우고 문제·학생·깃발은 남겨요
  async function backToAuthoring() {
    const ok = await modal('<h2>문제 출제 단계로 갈까요?</h2><p>이번 게임의 돈, 섬, 순위는 지워지고 학생들이 낸 문제와 깃발은 그대로 남아요. 학생들은 문제를 고치거나 더 낼 수 있고, 새 학생도 들어올 수 있어요. 다 되면 <b>게임판 만들고 대기실 열기</b>를 눌러요.</p>',
      [{ label: '취소', value: false, kind: 'ghost' }, { label: '출제 단계로', value: true, kind: 'blue' }], { host: document.body });
    if (!ok) return;
    await patch(`rooms/${code}`, questionReset({ game: null, names: null }));
    await patch(`rooms/${code}/meta`, { phase: 'authoring', endsAt: 0, remaining: null });
  }
  async function resetGame() {
    const ok = await modal('<h2>다시 할까요?</h2><p>같은 문제로 돈과 섬을 처음으로 돌리고 대기실로 가요.</p>', [{ label: '취소', value: false, kind: 'ghost' }, { label: '다시 하기', value: true, kind: 'blue' }], { host: document.body });
    if (!ok) return;
    const islands = {};
    for (const [i, s] of Object.entries(S.game.islands || {})) if (s) islands[i] = s.orig ? { owner: s.orig, author: s.orig, orig: s.orig, bld: 0, name: s.name || null } : { bld: 0 };
    const names = {};
    for (const [i, s] of Object.entries(islands)) if (s.name && s.name !== '섬') names[s.name] = Number(i);
    const up = questionReset({ 'game/islands': islands, 'game/players': null, 'game/pot': 0, 'game/news': null, 'game/notices': null, names });
    await patch(`rooms/${code}`, up);
    await patch(`rooms/${code}/meta`, { phase: 'lobby', endsAt: 0, remaining: null });
  }
}

