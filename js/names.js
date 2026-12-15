import { put, del, tx } from './db.js';

// 섬 이름 정하기 (중복 막기, 기본 이름 '섬'은 여러 명이 써도 됨)
export async function setIslandName(code, cell, name, oldName) {
  name = String(name || '').trim();
  if (!name) return '이름을 써 주세요.';
  if (/[.#$\[\]\/]/.test(name)) return '. # $ [ ] / 는 쓸 수 없어요.';
  if (name.length > 10) return '10글자까지 쓸 수 있어요.';
  if (name !== '섬') {
    const r = await tx(`rooms/${code}/names/${name}`, cur => (cur === null || cur === undefined || cur === cell) ? cell : undefined);
    if (!r.ok) return '이미 있는 이름이에요. 다른 이름을 지어 주세요.';
  }
  if (oldName && oldName !== name && oldName !== '섬') await del(`rooms/${code}/names/${oldName}`);
  await put(`rooms/${code}/game/islands/${cell}/name`, name);
  return true;
}
