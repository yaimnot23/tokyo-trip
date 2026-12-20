// 저장소: Firebase(Firestore, 실시간 공유) 또는 로컬(localStorage, 혼자 테스트용)
import { buildSeed } from "./seed.js";

const FB_VER = "10.14.1";

// room: {key, remember} (Firebase 사용 시) / askCreate: 방이 없을 때 새로 만들지 묻는 함수
export async function createStore(CONFIG, room, askCreate) {
  if (room && CONFIG.FIREBASE && CONFIG.FIREBASE.projectId) {
    try { return await firebaseStore(CONFIG, room, askCreate); }
    catch (e) {
      if (e && (e.code === "declined" || e.code === "noroom")) throw e;
      console.error("Firebase 초기화 실패, 로컬 모드로 전환:", e);
    }
  }
  return localStore(CONFIG);
}

/* ---------------- Firebase ---------------- */
// Firebase 앱/Firestore 는 페이지당 한 번만 초기화한다. (입장 실패 후 다시 입력하면 이 함수가 또 불리는데,
// initializeFirestore 를 두 번 부르면 예외가 나서 조용히 '로컬 모드'로 떨어지던 버그 방지)
let fbInit = null;
function initFirebase(CONFIG) {
  if (!fbInit) {
    fbInit = (async () => {
      const base = `https://www.gstatic.com/firebasejs/${FB_VER}`;
      const [{ initializeApp }, fs] = await Promise.all([
        import(`${base}/firebase-app.js`), import(`${base}/firebase-firestore.js`),
      ]);
      const app = initializeApp(CONFIG.FIREBASE);
      const db = fs.initializeFirestore(app, {
        localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }),
      });
      return { fs, db };
    })();
    fbInit.catch(() => { fbInit = null; }); // 네트워크 실패 등은 다시 시도 가능하게
  }
  return fbInit;
}

async function firebaseStore(CONFIG, room, askCreate) {
  const { fs, db } = await initFirebase(CONFIG);
  const tripRef = fs.doc(db, "trips", room.key);
  const stopsCol = fs.collection(db, "trips", room.key, "stops");
  const candCol = fs.collection(db, "trips", room.key, "candidates");
  const listeners = new Set();
  const state = { trip: null, stops: [], candidates: [], ready: false, error: null, online: true };
  const emit = () => listeners.forEach((f) => f(state));
  const clean = (o) => JSON.parse(JSON.stringify(o, (k, v) => (v === undefined ? null : v)));

  // 이 비밀번호의 방이 없으면(오타일 수 있음) 확인 후 초안 일정으로 새로 만듦
  let exists = null;
  try { exists = (await fs.getDocFromServer(tripRef)).exists(); }
  catch (e) { state.error = e; console.warn("방 확인 실패(오프라인이거나 규칙 문제):", e); }
  // 초대 코드/링크로 온 경우: 방이 없으면 새로 만들지 않고 입장 실패
  if (exists === false && room.joinOnly) { const err = new Error("noroom"); err.code = "noroom"; throw err; }
  if (exists === false) {
    if (askCreate && !(await askCreate())) { const err = new Error("declined"); err.code = "declined"; throw err; }
    const seed = buildSeed();
    const batch = fs.writeBatch(db);
    batch.set(tripRef, clean(seed.trip));
    seed.stops.forEach((s) => batch.set(fs.doc(stopsCol, s.id), clean(s)));
    await batch.commit();
  }
  if (room.remember) room.remember();

  fs.onSnapshot(tripRef, (s) => { if (s.exists()) { state.trip = s.data(); state.ready = true; emit(); } },
    (e) => { state.error = e; emit(); });
  // includeMetadataChanges: 캐시로 먼저 받은 뒤 서버 확인(fromCache→false)이 와도 알림을 받아 '오프라인' 표시가 남지 않게 함
  fs.onSnapshot(stopsCol, { includeMetadataChanges: true }, (s) => {
    const online = !s.metadata.fromCache;
    const changed = online !== state.online;
    state.online = online;
    if (s.metadata.hasPendingWrites && !s.docChanges().length && !changed) return;
    state.stops = s.docs.map((d) => ({ ...d.data(), id: d.id }));
    emit();
  }, (e) => { state.error = e; emit(); });

  fs.onSnapshot(candCol, (s) => {
    state.candidates = s.docs.map((d) => ({ ...d.data(), id: d.id })); emit();
  }, (e) => { state.error = e; emit(); });

  return {
    mode: "firebase", state, roomKey: room.key,
    onChange(f) { listeners.add(f); if (state.ready) f(state); return () => listeners.delete(f); },
    saveTrip: (patch) => fs.setDoc(tripRef, clean(patch), { merge: true }),
    saveStop: (s) => fs.setDoc(fs.doc(stopsCol, s.id), clean(s), { merge: true }),
    saveStops: async (arr) => {
      const b = fs.writeBatch(db);
      arr.forEach((s) => b.set(fs.doc(stopsCol, s.id), clean(s), { merge: true }));
      await b.commit();
    },
    deleteStop: (id) => fs.deleteDoc(fs.doc(stopsCol, id)),
    saveCandidate: (c) => fs.setDoc(fs.doc(candCol, c.id), clean(c), { merge: true }),
    deleteCandidate: (id) => fs.deleteDoc(fs.doc(candCol, id)),
    newId: () => fs.doc(stopsCol).id,
  };
}

/* ---------------- Local ---------------- */
function localStore(CONFIG) {
  const KEY = "tt:data:local";
  const listeners = new Set();
  let data;
  try { data = JSON.parse(localStorage.getItem(KEY)); } catch { data = null; }
  if (!data || !data.trip) { data = buildSeed(); persist(); }
  if (!data.candidates) data.candidates = [];
  const state = { trip: data.trip, stops: data.stops, candidates: data.candidates, ready: true, error: null, online: true };
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { console.warn(e); } }
  const emit = () => { state.trip = data.trip; state.stops = [...data.stops]; state.candidates = [...(data.candidates || [])]; listeners.forEach((f) => f(state)); };
  addEventListener("storage", (e) => {
    if (e.key === KEY) { try { data = JSON.parse(e.newValue); emit(); } catch {} }
  });
  const upsert = (s) => {
    const i = data.stops.findIndex((x) => x.id === s.id);
    if (i >= 0) data.stops[i] = { ...data.stops[i], ...s }; else data.stops.push(s);
  };
  return {
    mode: "local", state,
    onChange(f) { listeners.add(f); f(state); return () => listeners.delete(f); },
    async saveTrip(patch) { data.trip = deepMerge(data.trip, patch); persist(); emit(); },
    async saveStop(s) { upsert(s); persist(); emit(); },
    async saveStops(arr) { arr.forEach(upsert); persist(); emit(); },
    async deleteStop(id) { data.stops = data.stops.filter((s) => s.id !== id); persist(); emit(); },
    async saveCandidate(c) {
      const i = data.candidates.findIndex((x) => x.id === c.id);
      if (i >= 0) data.candidates[i] = { ...data.candidates[i], ...c }; else data.candidates.push(c);
      persist(); emit();
    },
    async deleteCandidate(id) { data.candidates = data.candidates.filter((c) => c.id !== id); persist(); emit(); },
    newId: () => "l" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
  };
}
function deepMerge(a, b) {
  const o = { ...a };
  for (const k in b) o[k] = b[k] && typeof b[k] === "object" && !Array.isArray(b[k]) ? deepMerge(a[k] || {}, b[k]) : b[k];
  return o;
}
