import { configReady } from './db.js';
import { $, esc } from './ui.js';

const app = $('#app');
const p = new URLSearchParams(location.search);
const go = q => { location.href = location.pathname + q; };

if (!configReady) {
  app.innerHTML = `<div class="home"><div class="home-box">
    <h1>문제의 마블</h1>
    <div class="panel"><h2 style="margin:0">Firebase 설정이 아직 없어요</h2>
    <p>js 폴더의 <b>firebase-config.js</b> 파일에 Firebase 설정을 붙여 넣은 뒤 다시 올려 주세요. 방법은 README.md에 있어요.</p></div>
  </div></div>`;
} else if (p.has('room')) {
  import('./student.js').then(m => m.start(p.get('room')));
} else if (p.has('tv')) {
  import('./tv.js').then(m => m.start(p.get('tv')));
} else if (p.has('teacher')) {
  import('./teacher.js').then(m => m.start());
} else {
  app.innerHTML = `<div class="home"><div class="home-box">
    <h1>문제의 마블</h1>
    <div class="cards">
      <div class="panel"><h2 style="margin:0">선생님</h2><p class="hint">PIN 4자리로 방을 만들고 게임을 진행해요.</p>
        <button class="btn" id="goT">교사 화면 열기</button></div>
      <div class="panel"><h2 style="margin:0">학생</h2>
        <label class="field">방 번호<input id="roomS" inputmode="numeric" maxlength="4" placeholder="4자리"></label>
        <button class="btn" id="goS">입장하기</button></div>
      <div class="panel"><h2 style="margin:0">TV 화면</h2>
        <label class="field">방 번호<input id="roomT" inputmode="numeric" maxlength="4" placeholder="4자리"></label>
        <button class="btn blue" id="goTV">TV로 보기</button></div>
    </div></div></div>`;
  $('#goT').onclick = () => go('?teacher');
  $('#goS').onclick = () => { const r = $('#roomS').value.trim(); if (/^\d{4}$/.test(r)) go('?room=' + r); };
  $('#goTV').onclick = () => { const r = $('#roomT').value.trim(); if (/^\d{4}$/.test(r)) go('?tv=' + r); };
}
