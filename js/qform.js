import { $, $$, esc } from './ui.js';
import { blankParts } from './rules.js';
import { makeQuestionImage } from './image.js';

// 문제 만들기/고치기 폼. onSave({data, image}) — image: 새 dataURL, null(삭제), undefined(그대로)
export function questionForm(host, init = {}, { onSave, onCancel, saveLabel = '문제 저장', existingImage = null } = {}) {
  let type = init.type || 'mc';
  let image; // undefined = 그대로
  let preview = existingImage;
  const draw = () => {
    host.innerHTML = `
      <div class="tabs">${[['ox', 'OX 퀴즈'], ['short', '단답형'], ['blank', '빈칸 채우기'], ['mc', '4지 선택형']]
        .map(([k, n]) => `<button type="button" data-t="${k}" class="${k === type ? 'on' : ''}">${n}</button>`).join('')}</div>
      ${type === 'blank'
        ? `<label class="field">문장 <span class="hint">빈칸으로 만들 말을 손가락으로 고른 뒤 아래 버튼을 누르거나, [ ]로 감싸요. 예: 물은 0도에서 [얼음]이 된다.</span>
           <textarea id="qf-text" rows="2">${esc(init.sentence || '')}</textarea></label>
           <div style="display:flex;gap:8px;align-items:center"><button type="button" class="btn small ghost" id="qf-mark">고른 글자를 빈칸으로</button><span id="qf-prev" class="hint"></span></div>`
        : `<label class="field">문제<textarea id="qf-text" rows="2">${esc(init.text || '')}</textarea></label>`}
      <div style="display:flex;gap:12px;align-items:center">
        <div id="qf-thumb" style="width:110px;height:74px;border:3px dashed #9FB3C8;border-radius:12px;background:#F3F7FA center/cover no-repeat;flex:none"></div>
        <label class="btn small ghost" style="display:inline-flex;align-items:center">태블릿에서 사진 넣기<input id="qf-file" type="file" accept="image/*" hidden></label>
        <button type="button" class="btn small gray" id="qf-noimg">사진 빼기</button>
        <span class="hint">사진은 자동으로 작게 줄여 저장돼요</span>
      </div>
      ${type === 'ox' ? `<div class="field">정답<div class="ox"><button type="button" class="btn ${init.ox === 'O' ? 'blue' : 'ghost'}" data-ox="O">O</button><button type="button" class="btn ${init.ox === 'X' ? 'red' : 'ghost'}" data-ox="X">X</button></div></div>` : ''}
      ${type === 'short' ? `<label class="field">정답 <span class="hint">정답이 여러 개면 / 로 나눠요 (예: 세종대왕/세종). 띄어쓰기는 무시해요.</span><input id="qf-ans" value="${esc(init.answers || '')}"></label>` : ''}
      ${type === 'blank' ? `<label class="field">다른 정답 (있으면) <span class="hint">/ 로 나눠요</span><input id="qf-alts" value="${esc(init.alts || '')}"></label>` : ''}
      ${type === 'mc' ? `<div class="field">보기 (정답에 체크)${[0, 1, 2, 3].map(i => `<div class="optrow"><input type="radio" name="qf-c" value="${i}" ${Number(init.correct ?? -1) === i ? 'checked' : ''} aria-label="${i + 1}번 정답"><input type="text" id="qf-c${i}" placeholder="${i + 1}번 보기" value="${esc((init.choices || [])[i] || '')}"></div>`).join('')}</div>` : ''}
      <div id="qf-msg" class="err"></div>
      <div style="display:flex;gap:10px">${onCancel ? '<button type="button" class="btn ghost" id="qf-cancel" style="flex:1">취소</button>' : ''}<button type="button" class="btn" id="qf-save" style="flex:2">${saveLabel}</button></div>`;
    $$('.tabs button', host).forEach(b => b.onclick = () => { collect(); type = b.dataset.t; draw(); });
    const th = $('#qf-thumb', host);
    if (preview) th.style.backgroundImage = `url(${preview})`;
    $('#qf-file', host).onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      $('#qf-msg', host).textContent = '사진을 줄이는 중…';
      try { image = await makeQuestionImage(f); preview = image; th.style.backgroundImage = `url(${image})`; $('#qf-msg', host).textContent = ''; }
      catch (err) { $('#qf-msg', host).textContent = '이 사진은 쓸 수 없어요. 다른 사진을 골라 주세요.'; }
    };
    $('#qf-noimg', host).onclick = () => { image = null; preview = null; th.style.backgroundImage = ''; };
    $$('[data-ox]', host).forEach(b => b.onclick = () => { init.ox = b.dataset.ox; collect(); draw(); });
    if (type === 'blank') {
      const ta = $('#qf-text', host);
      const showPrev = () => { const p = blankParts(ta.value); $('#qf-prev', host).textContent = p ? `정답: ${p.answer}` : '아직 빈칸이 없어요'; };
      $('#qf-mark', host).onclick = () => {
        const a = ta.selectionStart, b = ta.selectionEnd;
        if (b <= a) { $('#qf-msg', host).textContent = '먼저 빈칸으로 만들 글자를 골라 주세요.'; return; }
        const v = ta.value.replace(/\[|\]/g, '');
        const shift = (ta.value.slice(0, a).match(/\[|\]/g) || []).length;
        const a2 = a - shift, b2 = b - shift - (ta.value.slice(a, b).match(/\[|\]/g) || []).length;
        ta.value = v.slice(0, a2) + '[' + v.slice(a2, b2) + ']' + v.slice(b2);
        showPrev();
      };
      ta.oninput = showPrev; showPrev();
    }
    if (onCancel) $('#qf-cancel', host).onclick = onCancel;
    $('#qf-save', host).onclick = () => {
      collect();
      const d = { type };
      const msg = t => { $('#qf-msg', host).textContent = t; };
      if (type === 'blank') {
        d.sentence = (init.sentence || '').trim();
        if (!blankParts(d.sentence)) return msg('빈칸을 만들어 주세요. 정답이 될 말을 [ ]로 감싸요.');
        d.alts = (init.alts || '').trim();
      } else {
        d.text = (init.text || '').trim();
        if (!d.text) return msg('문제를 써 주세요.');
      }
      if (type === 'ox') { if (!init.ox) return msg('정답 O 또는 X를 골라 주세요.'); d.ox = init.ox; }
      if (type === 'short') { d.answers = (init.answers || '').trim(); if (!d.answers) return msg('정답을 써 주세요.'); }
      if (type === 'mc') {
        d.choices = (init.choices || []).map(s => (s || '').trim());
        if (d.choices.length < 4 || d.choices.some(s => !s)) return msg('보기 4개를 모두 써 주세요.');
        if (init.correct === undefined || init.correct === null || init.correct < 0) return msg('정답 보기에 체크해 주세요.');
        d.correct = Number(init.correct);
      }
      onSave({ data: d, image });
    };
  };
  const collect = () => {
    const t = $('#qf-text', host);
    if (t) { if (type === 'blank') init.sentence = t.value; else init.text = t.value; }
    const a = $('#qf-ans', host); if (a) init.answers = a.value;
    const al = $('#qf-alts', host); if (al) init.alts = al.value;
    if (type === 'mc') {
      init.choices = [0, 1, 2, 3].map(i => $('#qf-c' + i, host)?.value || '');
      const r = $('input[name=qf-c]:checked', host); init.correct = r ? Number(r.value) : (init.correct ?? -1);
    }
  };
  draw();
}

// 문제 보여주고 답 받기 (게임용). 반환: 학생이 낸 답
export function questionView(q, imgUrl) {
  let html = '';
  if (q.type === 'blank') {
    const p = blankParts(q.sentence) || { before: q.sentence, after: '' };
    html += `<div class="qtext">${esc(p.before)}<span class="blank">&nbsp;?&nbsp;</span>${esc(p.after)}</div>`;
  } else html += `<div class="qtext">${esc(q.text)}</div>`;
  if (imgUrl) html += `<img class="qimg" src="${imgUrl}" alt="문제 사진">`;
  if (q.type === 'mc') html += `<div class="choices">${(q.choices || []).map((c, i) => `<button type="button" class="choice" data-c="${i}"><span class="n">${i + 1}</span>${esc(c)}</button>`).join('')}</div>`;
  if (q.type === 'ox') html += `<div class="ox"><button type="button" class="btn ghost" data-o="O">O</button><button type="button" class="btn ghost" data-o="X">X</button></div>`;
  if (q.type === 'short' || q.type === 'blank') html += `<input class="ansinput" style="padding:12px;border:3px solid #1D3557;border-radius:12px;font-family:Jua;font-size:22px" placeholder="정답 쓰기" aria-label="정답">`;
  return html;
}
export function bindAnswer(wrap, q) {
  const state = { ans: null };
  $$('.choice', wrap).forEach(b => b.onclick = () => { $$('.choice', wrap).forEach(x => x.classList.remove('sel')); b.classList.add('sel'); state.ans = b.dataset.c; });
  $$('[data-o]', wrap).forEach(b => b.onclick = () => { $$('[data-o]', wrap).forEach(x => x.className = 'btn ghost'); b.className = 'btn ' + (b.dataset.o === 'O' ? 'blue' : 'red'); state.ans = b.dataset.o; });
  const inp = $('.ansinput', wrap); if (inp) { inp.oninput = () => { state.ans = inp.value; }; setTimeout(() => inp.focus(), 50); }
  return state;
}
