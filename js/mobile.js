import { init, app, subscribe, select, buildDay, labelOf, coordOf } from "./core.js";
import { h, $, syncBadge, roomChip, dayTabs, daySummary, dayActions, timeline, searchPanel, candidatePanel, candidateDrawer, budgetPanel, openSettings, openEditor, mapData } from "./ui.js";
import { MapView } from "./maps.js";
import { CATS, mapsPlaceUrl, fmtMin } from "./calc.js";

await init();
const root = $("#app");
const title = h("h1", {}, app.trip.title);
const mapEl = h("div", { id: "map" });
const mv = new MapView(mapEl, { onSelect: (id) => select(id) });
window.__ttFocus = null; // 모바일에서는 목록 탭 시 지도 이동 안 함

let tab = "plan";
function placesView() {
  let sub = "search";
  const body = h("div", {}), search = searchPanel(), cands = candidatePanel();
  const seg = h("div", { class: "seg" });
  const draw = () => {
    seg.replaceChildren(
      h("button", { class: sub === "search" ? "on" : "", onclick: () => { sub = "search"; draw(); } }, "🔎 검색"),
      h("button", { class: sub === "cands" ? "on" : "", onclick: () => { sub = "cands"; draw(); } }, `📋 후보 ${app.candidates.length}`));
    if (body.firstChild !== (sub === "search" ? search : cands)) body.replaceChildren(sub === "search" ? search : cands);
  };
  subscribe(draw); draw();
  return h("div", { class: "view" }, seg, body);
}
const views = {
  plan: h("div", { class: "view" }, daySummary(), dayActions(), timeline({ compact: true })),
  map: h("div", { class: "view map-view" }, mapEl),
  places: placesView(),
  budget: h("div", { class: "view" }, budgetPanel()),
};
const peek = h("div", { class: "peek" });
views.map.append(peek);
const content = h("div", { class: "content" });
const nav = h("nav", { class: "bottom-nav" }, ...[["plan", "📅", "일정"], ["map", "🗺️", "지도"], ["places", "🔎", "검색·후보"], ["budget", "💴", "예산"]].map(([k, i, t]) =>
  h("button", { "data-k": k, onclick: () => go(k) }, h("span", {}, i), t)));
const drawer = candidateDrawer();
const fab = h("button", { class: "fab", onclick: () => openEditor(null), "aria-label": "일정 추가" }, "＋");

function go(k) {
  tab = k;
  nav.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.k === k));
  content.replaceChildren(views[k]);
  fab.style.display = k === "plan" ? "" : "none";
  drawer.style.display = k === "plan" ? "" : "none";
  if (k === "map") setTimeout(() => { mv.resize(); draw(); }, 60);
  scrollTo(0, 0);
}

root.append(
  h("header", { class: "top" }, title, h("span", { class: "grow" }), roomChip(), syncBadge(), h("a", { class: "icon", href: "desktop.html" + location.hash, title: "PC 버전", style: "text-decoration:none" }, "🖥"), h("button", { class: "icon", onclick: openSettings, "aria-label": "설정" }, "⚙")),
  dayTabs(), content, drawer, fab, nav);
go("plan");

async function draw() {
  if (tab !== "map") return;
  if (app.mapsOK && !mv.ready) await mv.init();
  else if (!app.mapsOK && app.mapsReason && !mv.placed) { mv.placed = true; mv.placeholder(); }
  if (mv.ready) { const { items, legs } = mapData(); mv.render(items, legs, app.selectedId); }
  // 선택한 일정 카드
  const s = app.stops.find((x) => x.id === app.selectedId);
  if (!s) { peek.replaceChildren(h("small", {}, "핀을 누르면 일정 정보가 보여요")); return; }
  const c = CATS[s.cat] || CATS.other, co = coordOf(s);
  peek.replaceChildren(h("div", {}, h("b", {}, `${c.icon} ${labelOf(s)}`), h("small", {}, `${s.time || "시간 미정"} · ${fmtMin(s.durMin || 0)}`)),
    co ? h("a", { class: "btn small", href: mapsPlaceUrl(s, co), target: "_blank", rel: "noopener" }, "구글지도↗") : null,
    h("button", { class: "btn small", onclick: () => openEditor(s) }, "수정"));
}
subscribe(() => { title.textContent = app.trip.title; document.title = app.trip.title + " · 여행 플래너"; draw(); });
