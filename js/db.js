import { firebaseConfig } from './firebase-config.js';
import { initializeApp, getDatabase, ref, onValue, set, update, get, push, remove, runTransaction, increment, serverTimestamp } from './fb.js';

export const configReady = !!firebaseConfig.databaseURL && !String(firebaseConfig.databaseURL).includes('붙여');
let db = null;
if (configReady) db = getDatabase(initializeApp(firebaseConfig));

export const R = path => ref(db, path);
export const listen = (path, cb) => onValue(R(path), s => cb(s.val()));
export const put = (path, v) => set(R(path), v);
export const patch = (path, obj) => update(R(path), obj);
export const read = async path => (await get(R(path))).val();
export const add = (path, v) => push(R(path), v);
export const newKey = path => push(R(path)).key;
export const del = path => remove(R(path));
export const inc = n => increment(n);
export const now = () => serverTimestamp();

// 트랜잭션: fn(현재값) → 새 값 / undefined면 취소. {ok, value}
export async function tx(path, fn) {
  const res = await runTransaction(R(path), cur => fn(cur));
  return { ok: res.committed, value: res.snapshot.val() };
}

// 서버 시간 차이 (타이머용)
let offset = 0;
if (db) onValue(R('.info/serverTimeOffset'), s => { offset = s.val() || 0; });
export const serverNow = () => Date.now() + offset;
