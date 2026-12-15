import { islandValue, QUIZ_KING_MIN } from './rules.js';

export function ranking(students = {}, players = {}, islands = {}, questions = {}) {
  const rows = Object.entries(students).map(([sid, st]) => {
    const pl = players[sid] || {};
    let assets = pl.cash ?? 0, count = 0;
    for (const isl of Object.values(islands || {})) if (isl && isl.owner === sid) { assets += islandValue(isl.bld); count++; }
    const answered = pl.answered || 0, correct = pl.correct || 0;
    let wrongs = 0;
    for (const q of Object.values(questions[sid] || {})) wrongs += q.wrong || 0;
    return { sid, nick: st.nick, num: st.num, color: st.color, cash: pl.cash ?? 0, assets, islands: count, answered, correct, rate: answered ? correct / answered : 0, wrongs };
  });
  rows.sort((a, b) => b.assets - a.assets || b.cash - a.cash);
  const quiz = rows.filter(r => r.answered >= QUIZ_KING_MIN).sort((a, b) => b.rate - a.rate || b.correct - a.correct)[0] || null;
  const author = [...rows].sort((a, b) => b.wrongs - a.wrongs)[0];
  return { rows, quiz, author: author && author.wrongs > 0 ? author : null };
}
