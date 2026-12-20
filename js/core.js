// 앱 코어: 상태, 구간(이동) 계산, 일정 편집 액션 (PC/모바일 공용)
import { CONFIG } from "../config.js";
import { createStore } from "./store.js";
import { ensureRoom, confirmCreate } from "./room.js";
import { loadMaps, computeLeg, searchPlaces } from "./maps.js";
import {
  estimateLeg, resolveMode, usesLodging, timeToMin, minToTime, haversineKm, CAT_DEFAULTS,
} from "./calc.js";
import { DEFAULT_TRIP } from "./seed.js";

export const app = {
  CONFIG, store: null, trip: { ...DEFAULT_TRIP }, stops: [], candidates: [],
  day: 1, selectedId: null, mapsOK: false, mapsReason: "",
  syncError: null, online: true,
  nick: "",
};
const subs = new Set();
export const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
let raf = 0;
export const emit = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => subs.forEach((f) => f())); };

/* ---------- 초기화 ---------- */
export async function init() {
  try { app.nick = localStorage.getItem("tt:nick") || ""; } catch {}
  try { legCache = new Map(JSON.parse(localStorage.getItem("tt:legs:v1") || "[]")); } catch {}
  const hashDay = parseInt((location.hash.match(/day(\d+)/) || [])[1], 10);
  if (hashDay) app.day = hashDay;

  // Firebase 사용 시: 방 비밀번호 → 방 키. 방이 없으면 확인 후 생성, 거절하면 다시 입력
  let notice = "";
  for (let retry = false; ; retry = true) {
    const room = await ensureRoom(CONFIG, retry, notice); notice = "";
    try { app.store = await createStore(CONFIG, room, confirmCreate); break; }
    catch (e) {
      if (e && e.code === "declined") continue;
      if (e && e.code === "noroom") { notice = "그 초대 코드의 방이 없어요. 코드를 다시 확인해 주세요."; continue; }
      throw e;
    }
  }
  app.store.onChange((st) => {
    app.trip = { ...DEFAULT_TRIP, ...(st.trip || {}) };
    app.stops = st.stops.map((s) => ({ ...s }));
    app.candidates = (st.candidates || []).map((c) => ({ ...c })).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
    app.syncError = st.error; app.online = st.online;
    if (app.day > app.trip.days) app.day = 1;
    emit();
  });
  // 지도는 화면이 먼저 뜬 뒤 비동기로 연결
  loadMaps(CONFIG.GOOGLE_MAPS_API_KEY).then((g) => {
    app.mapsOK = !!g;
    app.mapsReason = CONFIG.GOOGLE_MAPS_API_KEY ? (g ? "" : "Google Maps 로드 실패") : "API 키 없음";
    emit(); recomputeAllLegs();
  });
}

export function setDay(d) { app.day = d; app.selectedId = null; try { history.replaceState(null, "", "#day" + d); } catch {} emit(); }
export function select(id) { app.selectedId = id; emit(); }
export function ensureNick() {
  if (app.nick) return app.nick;
  const n = (prompt("친구들에게 보일 닉네임을 입력하세요 (수정 기록용)") || "").trim().slice(0, 12);
  app.nick = n || "익명"; try { localStorage.setItem("tt:nick", app.nick); } catch {}
  return app.nick;
}

/* ---------- 좌표·정렬 ---------- */
export function coordOf(s) {
  if (usesLodging(s) || s.lodging) return { lat: app.trip.lodging.lat, lng: app.trip.lodging.lng };
  return typeof s.lat === "number" && typeof s.lng === "number" ? { lat: s.lat, lng: s.lng } : null;
}
export function stopsOfDay(d) {
  return app.stops.filter((s) => s.day === d).sort((a, b) => a.order - b.order);
}
export const labelOf = (s) => (usesLodging(s) && !s.name ? app.trip.lodging.name : s.name);

/* ---------- 구간(이동) 계산 ---------- */
let legCache = new Map();           // key → {min,km,fare,path,src,mode}
const inflight = new Set(); const failed = new Set(); const queue = [];
let active = 0;
const r4 = (n) => n.toFixed(4);
const keyOf = (a, b, mode) => `${r4(a.lat)},${r4(a.lng)}>${r4(b.lat)},${r4(b.lng)}|${mode}`;
function saveCache() {
  try {
    const arr = [...legCache.entries()].slice(-400);
    localStorage.setItem("tt:legs:v1", JSON.stringify(arr));
  } catch {}
}

// prev → cur 로 가는 구간 정보 (캐시 없으면 추정치 즉시 반환 + 구글 조회 예약)
export function legBetween(prev, cur) {
  const a = coordOf(prev), b = coordOf(cur);
  if (!a || !b) return { unknown: true, min: 0, km: 0, fare: 0, mode: "walk", src: "none" };
  const km = haversineKm(a, b);
  const mode = resolveMode(cur.travel || "auto", km);
  const key = keyOf(a, b, mode);
  let leg = legCache.get(key);
  if (!leg) {
    leg = estimateLeg(a, b, mode);
    if (app.mapsOK && km >= 0.03 && !leg.airport) queueFetch(key, a, b, mode, cur);
  }
  const fare = mode === "walk" ? 0 : (cur.fareOverride != null && cur.fareOverride !== "" ? Number(cur.fareOverride) : (leg.fare ?? estimateLeg(a, b, mode).fare));
  const fareSrc = cur.fareOverride != null && cur.fareOverride !== "" ? "manual" : (leg.src === "google" && leg.fare != null ? "google" : "est");
  return { ...leg, fare, fareSrc, mode, from: a, to: b };
}
function departureFor(cur) {
  if (!app.trip.startDate) return null;
  const d = new Date(app.trip.startDate + "T00:00:00+09:00");
  d.setDate(d.getDate() + cur.day - 1);
  const t = timeToMin(cur.time) ?? 600;
  d.setMinutes(t);
  return d;
}
function queueFetch(key, a, b, mode, cur) {
  if (inflight.has(key) || failed.has(key)) return;
  inflight.add(key); queue.push({ key, a, b, mode, dep: departureFor(cur) }); pump();
}
async function pump() {
  while (active < 3 && queue.length) {
    const job = queue.shift(); active++;
    computeLeg(job.a, job.b, job.mode, job.dep)
      .then((r) => { legCache.set(job.key, r); saveCache(); })
      .catch((e) => { failed.add(job.key); console.warn("경로 조회 실패(추정치 사용):", e && e.message); })
      .finally(() => { inflight.delete(job.key); active--; emit(); pump(); });
  }
}
export function recomputeAllLegs() { emit(); }
export function clearLegCache() { legCache = new Map(); failed.clear(); saveCache(); emit(); }

/* ---------- 하루 계산 ---------- */
export function buildDay(d) {
  const stops = stopsOfDay(d);
  let travelMin = 0, fareSum = 0, actSum = 0, walkKm = 0, railKm = 0;
  const items = stops.map((s, i) => {
    const leg = i > 0 ? legBetween(stops[i - 1], s) : null;
    if (leg && !leg.unknown) {
      travelMin += leg.min; fareSum += leg.fare || 0;
      if (leg.mode === "walk") walkKm += leg.km; else railKm += leg.km;
    }
    actSum += Number(s.cost) || 0;
    const start = timeToMin(s.time);
    return { stop: s, leg, n: i + 1, endMin: start != null ? start + (Number(s.durMin) || 0) : null };
  });
  // 이전 일정 종료 + 이동시간 > 다음 일정 시작이면 경고
  items.forEach((it, i) => {
    it.warn = null;
    if (i > 0 && it.leg && !it.leg.unknown && items[i - 1].endMin != null) {
      const st = timeToMin(it.stop.time);
      if (st != null && items[i - 1].endMin + it.leg.min > st) {
        it.warn = `이동 ${it.leg.min}분 때문에 ${minToTime(items[i - 1].endMin + it.leg.min)} 이후에야 도착`;
      }
    }
  });
  return { items, travelMin, fareSum, actSum, walkKm, railKm };
}
export function tripTotals() {
  const per = []; let fare = 0, act = 0, travel = 0;
  for (let d = 1; d <= app.trip.days; d++) {
    const x = buildDay(d); per.push({ day: d, ...x, count: x.items.length });
    fare += x.fareSum; act += x.actSum; travel += x.travelMin;
  }
  return { per, fare, act, travel, total: fare + act };
}

/* ---------- 편집 액션 ---------- */
export async function saveStop(patch) {
  ensureNick();
  const base = patch.id ? app.stops.find((s) => s.id === patch.id) || {} : {};
  const s = { ...base, ...patch, by: app.nick, updatedAt: Date.now() };
  if (!s.id) s.id = app.store.newId();
  const dayChanged = base.day != null && s.day !== base.day;
  if (patch.order === undefined && (s.order == null || dayChanged)) s.order = nextOrder(s.day, s);
  await app.store.saveStop(s); return s;
}
// 새 일정은 마지막이 '숙소 복귀'면 그 앞에 끼워 넣기
function nextOrder(day, s) {
  const list = stopsOfDay(day);
  if (!list.length) return 1;
  const last = list[list.length - 1];
  if (list.length > 1 && last.cat === "lodging" && s.cat !== "lodging") return (list[list.length - 2].order + last.order) / 2;
  return last.order + 1;
}
export async function addFromPlace(p, day = app.day) {
  return saveStop({ day, cat: p.cat, name: p.name, lat: p.lat, lng: p.lng, durMin: p.dur ?? 60, cost: p.cost ?? 0, note: p.note ?? "", q: p.q || "", placeId: p.placeId || "", libKey: p.key || "", time: "", travel: "auto", fareOverride: null, lodging: false });
}
export async function addLodgingStop(day = app.day, kind = "lodging") {
  return saveStop({ day, cat: kind, name: kind === "home" ? "숙소 식사" : "숙소 복귀", lodging: true, durMin: kind === "home" ? 60 : 0, cost: 0, time: "", travel: "auto", fareOverride: null });
}
export async function removeStop(id) { await app.store.deleteStop(id); if (app.selectedId === id) app.selectedId = null; }
export async function moveStop(id, dir) {
  const list = stopsOfDay(app.stops.find((s) => s.id === id).day);
  const i = list.findIndex((s) => s.id === id), j = i + dir;
  if (j < 0 || j >= list.length) return;
  const a = list[i], b = list[j];
  await app.store.saveStops([{ ...a, order: b.order, by: ensureNick() }, { ...b, order: a.order }]);
}
export async function moveToDay(id, day) {
  const s = app.stops.find((x) => x.id === id); if (!s || s.day === day) return;
  await saveStop({ id, day });
}
export async function saveTripPatch(patch) { ensureNick(); await app.store.saveTrip(patch); }

// 시간 자동 정렬: 첫 일정 시각을 기준으로 (머무는 시간 + 이동 시간)을 이어 붙여 다음 시각 계산
export async function autoSchedule(day = app.day) {
  const list = stopsOfDay(day); if (list.length < 2) return 0;
  let cursor = timeToMin(list[0].time);
  if (cursor == null) cursor = 10 * 60;
  const out = [];
  list.forEach((s, i) => {
    if (i === 0) { out.push({ ...s, time: minToTime(cursor) }); cursor += Number(s.durMin) || 0; return; }
    const leg = legBetween(list[i - 1], s);
    cursor += leg.unknown ? 0 : leg.min;
    cursor = Math.ceil(cursor / 5) * 5;
    out.push({ ...s, time: minToTime(cursor) }); cursor += Number(s.durMin) || 0;
  });
  await app.store.saveStops(out.map((s) => ({ ...s, by: ensureNick() }))); return out.length;
}

/* ---------- 후보 목록 & 드래그 배치 ---------- */
// pos: {beforeId} | {afterId} | null(끝: 마지막이 '숙소 복귀'면 그 앞)
export function insertOrder(day, pos, excludeId, proto = {}) {
  const list = stopsOfDay(day).filter((s) => s.id !== excludeId);
  if (!list.length) return 1;
  if (pos && pos.beforeId) {
    const i = list.findIndex((s) => s.id === pos.beforeId);
    if (i >= 0) return i > 0 ? (list[i - 1].order + list[i].order) / 2 : list[i].order - 1;
  }
  if (pos && pos.afterId) {
    const i = list.findIndex((s) => s.id === pos.afterId);
    if (i >= 0) return i < list.length - 1 ? (list[i].order + list[i + 1].order) / 2 : list[i].order + 1;
  }
  return nextOrder(day, proto);
}
export async function addCandidate(p) {
  ensureNick();
  const dup = app.candidates.find((c) => (p.placeId && c.placeId === p.placeId) || (p.libKey && c.libKey === p.libKey));
  if (dup) return { dup: true, cand: dup };
  const c = {
    id: app.store.newId(), name: p.name, cat: p.cat || "other", lat: p.lat ?? null, lng: p.lng ?? null,
    placeId: p.placeId || "", gmapsUrl: p.gmapsUrl || "", address: p.address || "",
    rating: p.rating || null, ratingCount: p.ratingCount || null, subtype: p.subtype || "",
    summary: p.summary || "", priceLevel: p.priceLevel || "", libKey: p.libKey || "", q: p.q || "",
    dur: p.dur ?? null, cost: p.cost ?? null, note: p.note || "",
    addedBy: app.nick, addedAt: Date.now(),
  };
  await app.store.saveCandidate(c); return { cand: c };
}
export const updateCandidate = (id, patch) => {
  const c = app.candidates.find((x) => x.id === id); return c ? app.store.saveCandidate({ ...c, ...patch }) : null;
};
export const removeCandidate = (id) => app.store.deleteCandidate(id);
export const stopsFromCandidate = (id) => app.stops.filter((s) => s.candId === id);

// 후보 → 일정 (드래그로 놓은 위치 또는 날짜 끝에 추가)
export async function scheduleCandidate(id, day = app.day, pos = null) {
  const c = app.candidates.find((x) => x.id === id); if (!c) return null;
  const d = CAT_DEFAULTS[c.cat] || CAT_DEFAULTS.other;
  const stop = await saveStop({
    day, order: insertOrder(day, pos, null, { cat: c.cat }), cat: c.cat, name: c.name,
    lat: c.lat, lng: c.lng, placeId: c.placeId, gmapsUrl: c.gmapsUrl, rating: c.rating, ratingCount: c.ratingCount,
    subtype: c.subtype, q: c.q || "", libKey: c.libKey || "", candId: c.id, geo: c.placeId ? "g" : (c.lat != null ? "manual" : ""),
    durMin: c.dur ?? d.dur, cost: c.cost ?? d.cost, note: c.note || "", time: "", travel: "auto", fareOverride: null, lodging: false,
  });
  return stop;
}
// 일정 카드를 다른 위치/날짜로 (드래그)
export async function moveStopTo(id, day, pos = null) {
  const s = app.stops.find((x) => x.id === id); if (!s) return;
  const order = insertOrder(day, pos, id, s);
  await saveStop({ id, day, order });
}

// Google로 좌표 보정 (라이브러리 장소 + 직접 추가 장소)
export async function refineCoords(onProgress) {
  if (!app.mapsOK) throw new Error("지도 API가 연결되지 않았습니다");
  const targets = app.stops.filter((s) => !usesLodging(s) && !s.lodging && s.geo !== "g" && s.cat !== "move");
  let ok = 0, i = 0;
  for (const s of targets) {
    onProgress && onProgress(++i, targets.length, s.name);
    try {
      const r = await searchPlaces(s.q || (s.name + " 도쿄"), coordOf(s) || { lat: 35.68, lng: 139.75 });
      const hit = r.find((x) => haversineKm(x, { lat: 35.68, lng: 139.75 }) < 40);
      if (hit) { await app.store.saveStop({ ...s, lat: hit.lat, lng: hit.lng, placeId: hit.id, geo: "g" }); ok++; }
    } catch (e) { console.warn("보정 실패", s.name, e); }
  }
  return ok;
}
export { searchPlaces };
