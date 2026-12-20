// PC/모바일이 함께 쓰는 UI 부품
import {
  app, subscribe, setDay, select, buildDay, tripTotals, stopsOfDay, coordOf, labelOf,
  saveStop, removeStop, moveStop, moveToDay, saveTripPatch, autoSchedule, addFromPlace,
  addLodgingStop, refineCoords, clearLegCache, searchPlaces, ensureNick, emit,
  addCandidate, updateCandidate, removeCandidate, scheduleCandidate,
} from "./core.js";
import { enableDrag } from "./dnd.js";
import {
  CATS, fmtMin, fmtYen, fmtKrw, fmtKm, dayDateLabel, mapsDirUrl, mapsPlaceUrl,
  mapsDayUrl, parseCoords, usesLodging, guessCat, fmtRating,
} from "./calc.js";
import { PLACES } from "./seed.js";
import { leaveRoom, inviteLink, roomShortId } from "./room.js";

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v;
    else if (k === "value") el.value = v;
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, v);
  }
  const add = (k) => {
    if (k == null || k === false) return;
    if (Array.isArray(k)) return k.forEach(add);
    el.appendChild(k.nodeType ? k : document.createTextNode(String(k)));
  };
  kids.forEach(add);
  return el;
}
export const $ = (s, r = document) => r.querySelector(s);
export function toast(msg) {
  const t = h("div", { class: "toast" }, msg); document.body.appendChild(t);
  setTimeout(() => t.classList.add("show"), 10);
  setTimeout(() => { t.classList.remove("show"); setTimeout(() => t.remove(), 300); }, 2600);
}

/* ---------- 헤더 상태 ---------- */
export function syncBadge() {
  const el = h("span", { class: "badge" });
  const upd = () => {
    const local = app.store && app.store.mode === "local";
    el.className = "badge " + (app.syncError ? "bad" : local ? "warn" : app.online ? "ok" : "warn");
    el.textContent = app.syncError ? "동기화 오류" : local ? "로컬 모드 (공유 안 됨)" : app.online ? "● 실시간 공유 중" : "오프라인(복구 시 동기화)";
    el.title = app.syncError ? String(app.syncError.message || app.syncError) : "";
  };
  subscribe(upd); upd(); return el;
}

/* ---------- 방 코드 · 초대 ---------- */
// 헤더의 "방 #5b1ce5" — 친구와 같은 방인지 비교용. 누르면 초대 코드/링크 공유 창
export function roomChip() {
  const key = app.store && app.store.roomKey;
  if (!key) return null; // 로컬 모드
  return h("button", { type: "button", class: "badge room-chip", title: "방 코드 · 눌러서 초대 코드/링크 복사", onclick: openRoomShare }, "방 #" + roomShortId(key));
}
export function openRoomShare() {
  const key = app.store.roomKey, link = inviteLink(key), dlg = h("dialog", { class: "sheet" });
  const close = () => { dlg.close(); dlg.remove(); };
  const copy = async (text, msg) => { try { await navigator.clipboard.writeText(text); toast(msg); } catch { toast("복사 실패 — 아래 칸을 눌러 직접 복사하세요"); } };
  const box = h("input", { readonly: true, value: key, onfocus: (e) => e.target.select(), style: "font-family:monospace;font-size:12px" });
  dlg.append(h("form", { method: "dialog", onsubmit: (e) => { e.preventDefault(); close(); } },
    h("h3", {}, "🔑 방 공유"),
    h("p", {}, "방 코드 ", h("b", { style: "font-family:monospace;font-size:18px" }, "#" + roomShortId(key))),
    h("p", { class: "hint" }, "친구 화면 위쪽의 방 코드와 같으면 같은 방이에요. 다르면 서로 다른 방에 들어와 있는 거예요."),
    h("fieldset", {}, h("legend", {}, "친구 초대"),
      h("div", { class: "tool-btns" },
        h("button", { type: "button", class: "btn primary", onclick: () => copy(link, "초대 링크를 복사했어요") }, "🔗 초대 링크 복사"),
        h("button", { type: "button", class: "btn", onclick: () => copy(key, "초대 코드를 복사했어요") }, "📋 초대 코드 복사")),
      box,
      h("p", { class: "hint" }, "링크를 열거나, 입장 화면의 '초대 코드로 입장'에 코드를 붙여넣으면 이 방에 들어와요. 새 방은 만들어지지 않아요."),
      h("p", { class: "hint" }, "⚠ 초대 코드·링크를 아는 사람은 누구나 이 방을 편집할 수 있어요(비밀번호와 같은 권한). 믿는 친구에게만 보내세요. 비밀번호 자체는 코드에서 알아낼 수 없어요.")),
    h("div", { class: "dlg-btns" }, h("span", { class: "grow" }), h("button", { type: "submit", class: "btn" }, "닫기"))));
  document.body.appendChild(dlg); dlg.showModal(); dlg.addEventListener("cancel", () => dlg.remove());
}

/* ---------- 일차 탭 ---------- */
export function dayTabs() {
  const wrap = h("div", { class: "day-tabs" });
  const upd = () => {
    wrap.replaceChildren(...Array.from({ length: app.trip.days }, (_, i) => {
      const d = i + 1, date = dayDateLabel(app.trip.startDate, d);
      return h("button", { class: "day-tab" + (d === app.day ? " on" : ""), "data-day": d, onclick: () => setDay(d) },
        h("b", {}, `D${d}`), date ? h("small", {}, date) : null);
    }));
  };
  subscribe(upd); upd(); return wrap;
}

/* ---------- 하루 요약 ---------- */
export function daySummary() {
  const el = h("div", { class: "day-summary" });
  const upd = () => {
    const d = buildDay(app.day), r = app.trip.krw;
    const total = d.fareSum + d.actSum;
    el.replaceChildren(
      chip("🚶 이동", fmtMin(d.travelMin)),
      chip("🚇 교통비", fmtYen(d.fareSum)),
      chip("🍜 활동비", fmtYen(d.actSum)),
      chip("💴 하루 1인", `${fmtYen(total)} (${fmtKrw(total, r)})`, true),
    );
  };
  subscribe(upd); upd(); return el;
}
const chip = (k, v, strong) => h("div", { class: "chip" + (strong ? " strong" : "") }, h("span", {}, k), h("b", {}, v));

/* ---------- 하루 액션 ---------- */
export function dayActions() {
  const el = h("div", { class: "day-actions" });
  const upd = () => {
    const pts = stopsOfDay(app.day).map(coordOf).filter(Boolean);
    const url = mapsDayUrl(pts);
    el.replaceChildren(
      h("button", { class: "btn primary", onclick: () => openEditor(null) }, "＋ 일정 추가"),
      h("button", { class: "btn", onclick: () => addLodgingStop(app.day, "home").then(() => toast("숙소 식사를 추가했어요")) }, "🍱 숙소 식사"),
      h("button", { class: "btn", onclick: async () => { const n = await autoSchedule(app.day); toast(n ? "시간을 자동 정렬했어요" : "일정이 2개 이상 필요해요"); } }, "⏱ 시간 자동 정렬"),
      url ? h("a", { class: "btn", href: url, target: "_blank", rel: "noopener" }, "🗺 구글지도로 열기") : null,
    );
  };
  subscribe(upd); upd(); return el;
}

/* ---------- 타임라인 ---------- */
export function timeline({ compact = false } = {}) {
  const el = h("div", { class: "timeline" + (compact ? " compact" : "") });
  const upd = () => {
    const day = buildDay(app.day);
    if (!day.items.length) { el.replaceChildren(h("div", { class: "empty" }, "아직 일정이 없어요. 후보 목록에서 끌어다 놓거나 ＋ 일정 추가를 눌러 보세요.")); return; }
    const out = [];
    day.items.forEach((it, i) => {
      if (it.leg) { const lr = legRow(it); if (lr) out.push(lr); }
      out.push(stopCard(it, i, day.items.length));
    });
    el.replaceChildren(...out);
  };
  subscribe(upd); upd(); return el;
}
function legRow(it) {
  const l = it.leg, s = it.stop;
  if (l.unknown) return h("div", { class: "leg unknown" }, "📍 위치를 지정하면 이동시간이 계산돼요");
  if (l.min === 0 && l.km === 0) return null; // 같은 장소(숙소→숙소 식사 등)
  const icon = l.mode === "walk" ? "🚶" : "🚇";
  const srcTxt = l.src === "google" ? "구글" : "추정";
  const fareTxt = l.mode === "walk" ? "무료" : `${fmtYen(l.fare)}${l.fareSrc === "manual" ? " ✎" : l.fareSrc === "est" ? " (추정)" : ""}`;
  return h("div", { class: "leg" + (it.warn ? " warn" : "") },
    h("span", { class: "leg-line" }),
    h("div", { class: "leg-body" },
      h("span", {}, `${icon} ${fmtMin(l.min)} · ${fmtKm(l.km)} · ${fareTxt}`),
      h("small", {}, `시간·거리 ${srcTxt}`),
      it.warn ? h("em", {}, "⚠ " + it.warn) : null,
      h("a", { class: "mini", href: mapsDirUrl(l.from, l.to, l.mode), target: "_blank", rel: "noopener", title: "구글지도에서 경로 보기" }, "경로↗"),
      h("button", { class: "mini", onclick: () => openEditor(s, "fare"), title: "요금·이동수단 수정" }, "수정"),
    ));
}
function stopCard(it, i, n) {
  const s = it.stop, c = CATS[s.cat] || CATS.other, co = coordOf(s);
  const time = s.time ? `${s.time}${it.endMin != null && s.durMin ? "–" + endStr(it.endMin) : ""}` : "시간 미정";
  const grip = h("div", { class: "grip-btn", title: "끌어서 순서·날짜 이동" }, "⠿");
  enableDrag(grip, () => ({ type: "stop", id: s.id }), () => `${c.icon} ${labelOf(s)}`);
  return h("div", { class: "stop" + (app.selectedId === s.id ? " sel" : ""), "data-id": s.id, style: `--c:${c.color}`, onclick: () => { select(s.id); window.__ttFocus && co && window.__ttFocus(co); } },
    h("div", { class: "left-col" }, h("div", { class: "pin-num", style: `background:${c.color}` }, String(it.n)), grip),
    h("div", { class: "stop-main" },
      h("div", { class: "stop-time" }, time, s.durMin ? h("small", {}, ` · ${fmtMin(s.durMin)}`) : null),
      h("div", { class: "stop-name" }, `${c.icon} ${labelOf(s)}`),
      s.note ? h("div", { class: "stop-note" }, s.note) : null,
      h("div", { class: "stop-meta" },
        s.rating ? h("span", { class: "rate" }, fmtRating(s.rating, s.ratingCount)) : null,
        s.subtype ? h("span", {}, s.subtype) : null,
        s.cost ? h("span", {}, `1인 ${fmtYen(s.cost)}`) : null,
        s.by ? h("span", { class: "by" }, `✎ ${s.by}`) : null,
        !co ? h("span", { class: "nopos" }, "위치 미지정") : null),
    ),
    h("div", { class: "stop-btns" },
      h("button", { title: "위로", disabled: i === 0, onclick: (e) => { e.stopPropagation(); moveStop(s.id, -1); } }, "↑"),
      h("button", { title: "아래로", disabled: i === n - 1, onclick: (e) => { e.stopPropagation(); moveStop(s.id, 1); } }, "↓"),
      h("button", { title: "편집", onclick: (e) => { e.stopPropagation(); openEditor(s); } }, "✎"),
      !usesLodging(s) ? h("a", { title: "구글지도", href: mapsPlaceUrl(s, co), target: "_blank", rel: "noopener", onclick: (e) => e.stopPropagation() }, "↗") : null,
    ));
}
const endStr = (m) => String(Math.floor((m % 1440) / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");

/* ---------- 검색 · 후보 · 추천 ---------- */
const PRICE = (p) => (/FREE/.test(p) ? "무료" : /VERY_EXPENSIVE/.test(p) ? "¥¥¥¥" : /EXPENSIVE/.test(p) ? "¥¥¥" : /MODERATE/.test(p) ? "¥¥" : /INEXPENSIVE/.test(p) ? "¥" : "");

export function pickDay(title = "몇 일차에 넣을까요?") {
  return new Promise((resolve) => {
    const dlg = h("dialog", { class: "sheet small" });
    const done = (v) => { dlg.close(); dlg.remove(); resolve(v); };
    dlg.append(h("h3", {}, title), h("div", { class: "day-pick" }, Array.from({ length: app.trip.days }, (_, i) => {
      const d = i + 1;
      return h("button", { class: "btn" + (d === app.day ? " primary" : ""), onclick: () => done(d) }, h("b", {}, `D${d}`), h("small", {}, dayDateLabel(app.trip.startDate, d)));
    })), h("div", { class: "dlg-btns" }, h("span", { class: "grow" }), h("button", { class: "btn", onclick: () => done(null) }, "취소")));
    dlg.addEventListener("cancel", () => { dlg.remove(); resolve(null); });
    document.body.appendChild(dlg); dlg.showModal();
  });
}

// 검색 패널: 구글 검색 → 분류/평점/설명 카드 → "후보에 추가"
export function searchPanel({ onAdded } = {}) {
  const input = h("input", { type: "search", placeholder: "예: 이치란 라멘 시부야, 아키하바라 게임센터", enterkeyhint: "search" });
  const status = h("div", { class: "hint" });
  const results = h("div", { class: "results" });
  const updaters = [];
  const inList = (r) => app.candidates.some((c) => c.placeId === r.id);

  const go = async () => {
    const t = input.value.trim(); if (!t) return;
    updaters.length = 0;
    if (!app.mapsOK) { window.open("https://www.google.com/maps/search/" + encodeURIComponent(t + " 도쿄"), "_blank"); status.textContent = "지도 API가 없어서 구글지도 검색을 새 탭으로 열었어요. 아래 '직접 추가'로 후보에 넣을 수 있어요."; return; }
    status.textContent = "검색 중…"; results.replaceChildren();
    try {
      const r = await searchPlaces(/도쿄|東京|tokyo/i.test(t) ? t : t + " 도쿄", app.trip.lodging, { rich: true });
      status.textContent = r.length ? `${r.length}곳 찾았어요 (구글 기준)` : "결과가 없어요. 다른 검색어로 시도해 보세요.";
      results.replaceChildren(...r.map(resultCard));
    } catch (e) { console.warn(e); status.textContent = "검색 실패: Places API (New) 사용 설정과 키 제한을 확인하세요."; }
  };
  const goBtn = h("button", { class: "btn primary", onclick: go }, "검색");
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });

  function resultCard(r) {
    const cat = guessCat(r.types, r.primaryType), c = CATS[cat];
    const add = h("button", { class: "btn small primary" });
    const upd = () => { const on = inList(r); add.textContent = on ? "✔ 후보에 있음" : "＋ 후보에 추가"; add.disabled = on; add.classList.toggle("primary", !on); };
    upd(); updaters.push(upd);
    add.onclick = async () => {
      add.disabled = true;
      await addCandidate({ ...r, placeId: r.id, cat }); toast(`후보에 추가: ${r.name}`); onAdded && onAdded();
    };
    const url = mapsPlaceUrl({ name: r.name, placeId: r.id, gmapsUrl: r.gmapsUrl }, r);
    return h("div", { class: "rcard" },
      h("div", { class: "rc-head" }, h("b", {}, r.name), h("span", { class: "type-badge", style: `--c:${c.color}` }, `${c.icon} ${r.subtype || c.label}`)),
      h("div", { class: "rc-meta" }, r.rating ? h("span", { class: "rate" }, fmtRating(r.rating, r.ratingCount)) : h("span", {}, "평점 없음"), PRICE(r.priceLevel) ? h("span", {}, PRICE(r.priceLevel)) : null),
      h("p", { class: "rc-desc" }, r.summary || r.address),
      r.summary ? h("small", { class: "rc-addr" }, r.address) : null,
      h("div", { class: "rc-btns" }, add, h("a", { class: "btn small", href: url, target: "_blank", rel: "noopener" }, "🗺 구글지도에서 보기")));
  }

  // 검색에 없는 곳 직접 추가
  const mName = h("input", { placeholder: "이름" }), mLink = h("input", { placeholder: "구글지도 링크 또는 좌표 (선택)" });
  const mCat = h("select", {}, Object.entries(CATS).filter(([k]) => !["lodging", "home", "move"].includes(k)).map(([k, v]) => h("option", { value: k }, `${v.icon} ${v.label}`)));
  const manual = h("details", { class: "manual" }, h("summary", {}, "검색에 없는 곳 직접 추가"),
    h("div", { class: "row2" }, mName, mCat), mLink,
    h("button", { class: "btn small", onclick: async () => {
      if (!mName.value.trim()) { toast("이름을 입력하세요"); return; }
      const c = parseCoords(mLink.value), url = /^https:\/\/(www\.google\.[a-z.]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps)/.test(mLink.value.trim()) ? mLink.value.trim() : "";
      await addCandidate({ name: mName.value.trim(), cat: mCat.value, lat: c ? c.lat : null, lng: c ? c.lng : null, gmapsUrl: url, subtype: CATS[mCat.value].label });
      toast("후보에 추가했어요" + (c ? "" : " (위치 미지정: 일정에서 수정하세요)")); mName.value = ""; mLink.value = ""; onAdded && onAdded();
    } }, "＋ 후보에 추가"));

  // 추천 장소(초안 라이브러리)
  let filter = "all";
  const chips = h("div", { class: "filter" }), list = h("div", { class: "places" });
  const draw = () => {
    chips.replaceChildren(...[["all", "전체"], ...Object.entries(CATS).filter(([k]) => PLACES.some((p) => p.cat === k)).map(([k, v]) => [k, v.icon + v.label])].map(([k, label]) =>
      h("button", { class: "fchip" + (filter === k ? " on" : ""), onclick: () => { filter = k; draw(); } }, label)));
    list.replaceChildren(...PLACES.filter((p) => filter === "all" || p.cat === filter).map((p) => {
      const on = app.candidates.some((c) => c.libKey === p.key);
      return placeRow({ name: `${CATS[p.cat].icon} ${p.name}`, sub: p.note, tag: on ? "후보에 있음" : null, btn: on ? "✔" : "＋ 후보", disabled: on,
        add: async () => { await addCandidate({ ...p, libKey: p.key, address: "" }); toast(`후보에 추가: ${p.name}`); onAdded && onAdded(); } });
    }));
  };
  subscribe(() => { updaters.forEach((f) => f()); draw(); }); draw();
  return h("div", { class: "search-panel" },
    h("div", { class: "search" }, input, goBtn), status, results, manual,
    h("h4", { class: "sec" }, "추천 장소 (눌러서 후보에 담기)"), chips, list);
}

// 후보 목록: 끌어서 일정에 넣기 / ＋ 버튼 / 📆 날짜 선택
export function candidatePanel() {
  let filter = "all";
  const chips = h("div", { class: "filter" }), list = h("div", { class: "cands" });
  const upd = () => {
    const cats = [...new Set(app.candidates.map((c) => c.cat))];
    chips.replaceChildren(...(cats.length > 1 ? [["all", "전체"], ...cats.map((k) => [k, (CATS[k] || CATS.other).icon + (CATS[k] || CATS.other).label])].map(([k, label]) =>
      h("button", { class: "fchip" + (filter === k ? " on" : ""), onclick: () => { filter = k; upd(); } }, label)) : []));
    const arr = app.candidates.filter((c) => filter === "all" || c.cat === filter);
    list.replaceChildren(...(arr.length ? arr.map(candCard) : [h("div", { class: "empty" }, app.candidates.length ? "이 분류의 후보가 없어요" : "후보가 비어 있어요. 검색해서 '＋ 후보에 추가'를 눌러 보세요.")]));
  };
  subscribe(upd); upd();
  return h("div", { class: "cand-panel" }, h("p", { class: "hint" }, "카드 왼쪽 ⠿ 을 끌어서 일정표의 원하는 위치에 놓으세요. (모바일은 ＋ 또는 📆 버튼도 OK)"), chips, list);
}
const daysOf = (id) => [...new Set(app.stops.filter((s) => s.candId === id).map((s) => s.day))].sort((a, b) => a - b);
function candCard(c) {
  const cat = CATS[c.cat] || CATS.other;
  const grip = h("div", { class: "grip-btn big", title: "끌어서 일정에 넣기" }, "⠿");
  enableDrag(grip, () => ({ type: "cand", id: c.id }), () => `${cat.icon} ${c.name}`);
  const url = mapsPlaceUrl(c, c.lat != null ? c : null), days = daysOf(c.id);
  const sel = h("select", { class: "cat-sel", title: "분류 수정", onchange: (e) => updateCandidate(c.id, { cat: e.target.value }) },
    Object.entries(CATS).filter(([k]) => !["lodging", "home", "move"].includes(k)).map(([k, v]) => h("option", { value: k, selected: c.cat === k }, `${v.icon} ${v.label}`)));
  return h("div", { class: "ccard", style: `--c:${cat.color}` }, grip,
    h("div", { class: "cc-main" },
      h("div", { class: "rc-head" }, h("b", {}, c.name), c.subtype ? h("span", { class: "type-badge", style: `--c:${cat.color}` }, c.subtype) : null),
      h("div", { class: "rc-meta" }, c.rating ? h("span", { class: "rate" }, fmtRating(c.rating, c.ratingCount)) : null, PRICE(c.priceLevel) ? h("span", {}, PRICE(c.priceLevel)) : null,
        days.length ? h("span", { class: "tag" }, "일정: " + days.map((d) => "D" + d).join(", ")) : null),
      (c.summary || c.note) ? h("p", { class: "rc-desc" }, c.summary || c.note) : (c.address ? h("p", { class: "rc-desc" }, c.address) : null),
      h("div", { class: "rc-btns" }, sel,
        h("button", { class: "btn small primary", onclick: async () => { await scheduleCandidate(c.id, app.day); toast(`D${app.day} 일정에 추가: ${c.name}`); } }, `＋ D${app.day}`),
        h("button", { class: "btn small", title: "다른 날짜에 넣기", onclick: async () => { const d = await pickDay(); if (d) { await scheduleCandidate(c.id, d); toast(`D${d} 일정에 추가: ${c.name}`); } } }, "📆"),
        h("a", { class: "btn small", href: url, target: "_blank", rel: "noopener", title: "구글지도에서 정확히 보기" }, "🗺↗"),
        h("button", { class: "btn small danger", title: "후보에서 삭제", onclick: () => { if (confirm(`'${c.name}'을(를) 후보에서 삭제할까요?`)) removeCandidate(c.id); } }, "🗑")),
      c.addedBy ? h("small", { class: "by" }, `✎ ${c.addedBy}`) : null));
}

// 모바일 일정 탭 하단 서랍: 후보 칩을 위로 끌어 일정에 놓기
export function candidateDrawer() {
  let open = false;
  const bar = h("button", { class: "drawer-bar", onclick: () => { open = !open; upd(); } });
  const body = h("div", { class: "drawer-body" });
  const el = h("div", { class: "drawer" }, bar, body);
  const upd = () => {
    el.classList.toggle("open", open);
    bar.textContent = `📋 후보 ${app.candidates.length}개 ${open ? "▾" : "▴"}`;
    body.replaceChildren(...(app.candidates.length ? app.candidates.map((c) => {
      const cat = CATS[c.cat] || CATS.other;
      const grip = h("span", { class: "grip-btn", title: "끌어서 일정에" }, "⠿");
      enableDrag(grip, () => ({ type: "cand", id: c.id }), () => `${cat.icon} ${c.name}`);
      return h("div", { class: "chip-c", style: `--c:${cat.color}` }, grip,
        h("div", { class: "cc-t" }, h("b", {}, `${cat.icon} ${c.name}`), h("small", {}, [c.subtype, c.rating ? fmtRating(c.rating) : ""].filter(Boolean).join(" · "))),
        h("button", { class: "btn small primary", onclick: async () => { await scheduleCandidate(c.id, app.day); toast(`D${app.day}에 추가`); } }, "＋"));
    }) : [h("div", { class: "empty" }, "후보가 없어요. 아래 '검색' 탭에서 추가하세요.")]));
  };
  subscribe(upd); upd();
  document.addEventListener("tt:added", () => { open = false; upd(); });
  return el;
}

function placeRow({ name, sub, add, tag, btn, disabled }) {
  return h("div", { class: "place" },
    h("div", { class: "place-t" }, h("b", {}, name), sub ? h("small", {}, sub) : null, tag ? h("span", { class: "tag" }, tag) : null),
    h("button", { class: "btn small", disabled: !!disabled, onclick: add }, btn || "＋ D" + app.day));
}

/* ---------- 예산 ---------- */
export function budgetPanel() {
  const el = h("div", { class: "budget" });
  const upd = () => {
    const t = tripTotals(), r = app.trip.krw, p = app.trip.people;
    el.replaceChildren(
      h("table", {},
        h("thead", {}, h("tr", {}, ["일차", "이동", "교통비", "활동비", "합계"].map((x) => h("th", {}, x)))),
        h("tbody", {}, t.per.map((d) => h("tr", { class: d.day === app.day ? "on" : "", onclick: () => setDay(d.day) },
          h("td", {}, `D${d.day}`), h("td", {}, fmtMin(d.travelMin)), h("td", {}, fmtYen(d.fareSum)), h("td", {}, fmtYen(d.actSum)), h("td", {}, h("b", {}, fmtYen(d.fareSum + d.actSum)))))),
        h("tfoot", {}, h("tr", {}, h("td", {}, "합계"), h("td", {}, fmtMin(t.travel)), h("td", {}, fmtYen(t.fare)), h("td", {}, fmtYen(t.act)), h("td", {}, fmtYen(t.total))))),
      h("div", { class: "big" },
        h("div", {}, h("small", {}, "1인 (일정 기준)"), h("b", {}, fmtYen(t.total)), h("span", {}, fmtKrw(t.total, r))),
        h("div", {}, h("small", {}, `${p}명 합계`), h("b", {}, fmtYen(t.total * p)), h("span", {}, fmtKrw(t.total * p, r)))),
      h("p", { class: "hint" }, "※ 숙박비·항공권·기타 식비/쇼핑 예비비는 포함되지 않아요. 활동비는 일정마다 입력한 1인 예상비용이고, 교통비는 구글 요금(제공 시) 또는 추정치예요. 환율은 설정에서 수정하세요."),
    );
  };
  subscribe(upd); upd(); return el;
}

/* ---------- 일정 편집 다이얼로그 ---------- */
export function openEditor(stop, focus) {
  const isNew = !stop;
  const d = stop ? { ...stop } : { day: app.day, cat: "other", name: "", time: "", durMin: 60, cost: 0, travel: "auto", fareOverride: null, note: "", lodging: false };
  const dlg = h("dialog", { class: "sheet" });
  const f = {};
  const fld = (label, el, cls = "") => h("label", { class: "fld " + cls }, h("span", {}, label), el);
  f.name = h("input", { value: d.name || "", placeholder: "장소/일정 이름" });
  f.cat = h("select", {}, Object.entries(CATS).map(([k, v]) => h("option", { value: k, selected: d.cat === k }, `${v.icon} ${v.label}`)));
  f.day = h("select", {}, Array.from({ length: app.trip.days }, (_, i) => h("option", { value: i + 1, selected: d.day === i + 1 }, `D${i + 1} ${dayDateLabel(app.trip.startDate, i + 1)}`)));
  f.time = h("input", { type: "time", value: d.time || "" });
  f.dur = h("input", { type: "number", inputmode: "numeric", min: 0, step: 1, value: d.durMin ?? 0 });
  f.cost = h("input", { type: "number", inputmode: "numeric", min: 0, step: 1, value: d.cost ?? 0 });
  f.travel = h("select", {}, [["auto", "자동(가까우면 도보)"], ["transit", "대중교통"], ["walk", "도보"]].map(([v, t]) => h("option", { value: v, selected: (d.travel || "auto") === v }, t)));
  f.fare = h("input", { type: "number", inputmode: "numeric", min: 0, step: 1, placeholder: "비우면 자동", value: d.fareOverride ?? "" });
  f.note = h("textarea", { rows: 2, placeholder: "메모 (예약 여부, 먹을 것, 주의사항…)" }, d.note || "");
  f.pos = h("input", { placeholder: "좌표 또는 구글지도 링크", value: typeof d.lat === "number" && !usesLodging(d) ? `${d.lat}, ${d.lng}` : "" });
  const found = h("div", { class: "places search-results" });
  const posHint = h("small", { class: "hint" });
  const lodgingNote = h("p", { class: "hint" }, "🏠 숙소 위치는 ⚙ 설정에서 한 번만 바꾸면 모든 숙소 일정에 반영돼요.");
  const posBox = h("div", { class: "pos-box" },
    h("div", { class: "search" }, f.pos, h("button", { class: "btn", type: "button", onclick: async () => {
      const q = f.name.value.trim(); if (!q && !f.pos.value) return;
      const c = parseCoords(f.pos.value);
      if (c) { d.lat = c.lat; d.lng = c.lng; d.geo = "manual"; posHint.textContent = `✔ 좌표 인식: ${c.lat}, ${c.lng}`; return; }
      if (!app.mapsOK) { window.open("https://www.google.com/maps/search/" + encodeURIComponent(q + " 도쿄"), "_blank"); posHint.textContent = "구글지도에서 장소를 연 뒤, 주소창 링크를 위 칸에 붙여넣으세요."; return; }
      found.replaceChildren(h("div", { class: "empty" }, "검색 중…"));
      try {
        const r = await searchPlaces(q + " 도쿄", coordOf(d) || app.trip.lodging);
        found.replaceChildren(...r.map((p) => placeRow({ name: p.name, sub: p.address, btn: "선택", add: () => { d.lat = p.lat; d.lng = p.lng; d.placeId = p.id; d.geo = "g"; if (!f.name.value) f.name.value = p.name; f.pos.value = `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`; found.replaceChildren(); posHint.textContent = "✔ 위치 선택됨: " + p.name; } })));
      } catch (e) { found.replaceChildren(h("div", { class: "empty" }, "검색 실패 (Places API 설정 확인)")); }
    } }, app.mapsOK ? "이름으로 위치 찾기" : "좌표 적용 / 지도에서 찾기")),
    posHint, found);
  const sync = () => { const l = f.cat.value === "lodging" || f.cat.value === "home"; posBox.style.display = l ? "none" : ""; lodgingNote.style.display = l ? "" : "none"; };
  f.cat.addEventListener("change", sync); sync();

  const close = () => { dlg.close(); dlg.remove(); };
  const save = async () => {
    if (!f.name.value.trim() && !(f.cat.value === "lodging" || f.cat.value === "home")) { toast("이름을 입력하세요"); return; }
    const c = parseCoords(f.pos.value);
    const patch = {
      ...d, name: f.name.value.trim(), cat: f.cat.value, day: +f.day.value, time: f.time.value,
      durMin: +f.dur.value || 0, cost: +f.cost.value || 0, travel: f.travel.value,
      fareOverride: f.fare.value === "" ? null : +f.fare.value, note: f.note.value.trim(),
      lodging: f.cat.value === "lodging" || f.cat.value === "home",
    };
    if (!patch.lodging && c) { patch.lat = c.lat; patch.lng = c.lng; if (!patch.geo) patch.geo = "manual"; }
    if (isNew) { delete patch.id; }
    if (!isNew && patch.day !== d.day) delete patch.order; // 날짜를 바꾸면 새 날짜 끝으로
    await saveStop(patch); close(); toast("저장했어요");
  };
  dlg.append(h("form", { method: "dialog", onsubmit: (e) => { e.preventDefault(); save(); } },
    h("h3", {}, isNew ? "일정 추가" : "일정 수정"),
    fld("이름", f.name), h("div", { class: "row2" }, fld("분류", f.cat), fld("날짜", f.day)),
    h("div", { class: "row3" }, fld("시작", f.time), fld("머무는 시간(분)", f.dur), fld("1인 비용(¥)", f.cost)),
    posBox, lodgingNote,
    h("fieldset", { class: "fare-set" }, h("legend", {}, "이 일정까지 오는 이동"),
      h("div", { class: "row2" }, fld("이동수단", f.travel), fld("교통비 직접 입력(¥)", f.fare))),
    fld("메모", f.note),
    h("div", { class: "dlg-btns" },
      !isNew ? h("button", { type: "button", class: "btn danger", onclick: async () => { if (confirm("이 일정을 삭제할까요?")) { await removeStop(d.id); close(); } } }, "삭제") : null,
      h("span", { class: "grow" }),
      h("button", { type: "button", class: "btn", onclick: close }, "취소"),
      h("button", { type: "submit", class: "btn primary" }, "저장"))));
  document.body.appendChild(dlg); dlg.showModal();
  dlg.addEventListener("cancel", () => dlg.remove());
  if (focus === "fare") setTimeout(() => f.fare.focus(), 50); else if (isNew) setTimeout(() => f.name.focus(), 50);
}

/* ---------- 설정 다이얼로그 ---------- */
export function openSettings() {
  const t = app.trip, dlg = h("dialog", { class: "sheet" });
  const fld = (label, el) => h("label", { class: "fld" }, h("span", {}, label), el);
  const f = {
    title: h("input", { value: t.title }), start: h("input", { type: "date", value: t.startDate || "" }),
    days: h("input", { type: "number", min: 1, max: 14, value: t.days }), people: h("input", { type: "number", min: 1, max: 20, value: t.people }),
    krw: h("input", { type: "number", min: 1, value: t.krw }),
    lname: h("input", { value: t.lodging.name }), laddr: h("input", { value: t.lodging.address || "" }),
    lpos: h("input", { value: `${t.lodging.lat}, ${t.lodging.lng}`, placeholder: "구글지도 링크 또는 35.6577, 139.7559" }),
    nick: h("input", { value: app.nick, placeholder: "닉네임" }),
  };
  const close = () => { dlg.close(); dlg.remove(); };
  const prog = h("small", { class: "hint" });
  dlg.append(h("form", { method: "dialog", onsubmit: async (e) => {
    e.preventDefault();
    const c = parseCoords(f.lpos.value);
    if (!c) { toast("숙소 좌표를 인식하지 못했어요"); return; }
    app.nick = f.nick.value.trim() || app.nick; try { localStorage.setItem("tt:nick", app.nick); } catch {}
    await saveTripPatch({ title: f.title.value.trim() || "도쿄 여행", startDate: f.start.value, days: Math.min(14, Math.max(1, +f.days.value || 8)), people: Math.max(1, +f.people.value || 1), krw: +f.krw.value || 920, lodging: { name: f.lname.value.trim() || "숙소", address: f.laddr.value.trim(), lat: c.lat, lng: c.lng } });
    close(); toast("설정을 저장했어요");
  } },
    h("h3", {}, "⚙ 설정"),
    fld("여행 제목", f.title), h("div", { class: "row2" }, fld("첫째 날 날짜", f.start), fld("일수", f.days)),
    h("div", { class: "row2" }, fld("인원(명)", f.people), fld("100엔당 원화(₩)", f.krw)),
    h("fieldset", {}, h("legend", {}, "🏠 숙소"), fld("이름", f.lname), fld("주소", f.laddr), fld("좌표 (주소 받으면 구글지도 링크 붙여넣기)", f.lpos)),
    fld("내 닉네임", f.nick),
    h("fieldset", {}, h("legend", {}, "도구"),
      h("div", { class: "tool-btns" },
        h("button", { type: "button", class: "btn", onclick: async () => {
          if (!app.mapsOK) { toast("Google Maps 키가 필요해요"); return; }
          try { const n = await refineCoords((i, n, name) => (prog.textContent = `보정 중 ${i}/${n}: ${name}`)); prog.textContent = `${n}곳 좌표를 Google 기준으로 보정했어요`; } catch (e) { prog.textContent = String(e.message || e); }
        } }, "📍 좌표 Google로 보정"),
        h("button", { type: "button", class: "btn", onclick: () => { clearLegCache(); toast("이동 계산 캐시를 비웠어요"); } }, "🔄 이동 계산 다시"),
        app.store.mode === "firebase" ? h("button", { type: "button", class: "btn", onclick: () => { if (confirm("이 기기에서 방을 나갈까요? (다시 들어오려면 비밀번호나 초대 코드가 필요해요)")) leaveRoom(app.CONFIG); } }, "🚪 방 나가기") : null,
        h("button", { type: "button", class: "btn", onclick: async () => { try { await navigator.clipboard.writeText(JSON.stringify({ trip: app.trip, stops: app.stops }, null, 2)); toast("JSON 백업을 복사했어요"); } catch { toast("복사 실패"); } } }, "📋 JSON 백업 복사")),
      prog,
      h("p", { class: "hint" }, `저장소: ${app.store.mode === "firebase" ? "Firebase (실시간 공유)" : "이 브라우저 로컬 (공유 안 됨)"} · 지도: ${app.mapsOK ? "연결됨" : "미연결 (" + app.mapsReason + ")"}`)),
    h("div", { class: "dlg-btns" }, h("span", { class: "grow" }), h("button", { type: "button", class: "btn", onclick: close }, "닫기"), h("button", { type: "submit", class: "btn primary" }, "저장"))));
  document.body.appendChild(dlg); dlg.showModal(); dlg.addEventListener("cancel", () => dlg.remove());
}

/* ---------- 지도 데이터 조립 (PC/모바일 공용) ---------- */
export function mapData() {
  const day = buildDay(app.day);
  const items = day.items.map((it) => ({ it, c: coordOf(it.stop) })).filter((x) => x.c).map(({ it, c }) => ({
    id: it.stop.id, lat: c.lat, lng: c.lng, n: it.n, cat: it.stop.cat, label: labelOf(it.stop),
  }));
  const legs = day.items.filter((it) => it.leg && !it.leg.unknown && it.leg.min > 0).map((it) => ({ path: it.leg.path, from: it.leg.from, to: it.leg.to, mode: it.leg.mode }));
  return { items, legs };
}
