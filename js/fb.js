// Firebase SDK (인터넷에서 바로 불러와요. 따로 설치할 필요 없어요)
export { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
export { getDatabase, ref, onValue, set, update, get, push, remove, runTransaction, increment, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
