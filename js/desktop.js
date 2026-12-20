import { init, app, subscribe, select, setDay } from "./core.js";
import { h, $, syncBadge, roomChip, dayTabs, daySummary, dayActions, timeline, searchPanel, candidatePanel, budgetPanel, openSettings, mapData } from "./ui.js";
import { MapView } from "./maps.js";

await init();
const root = $("#app");
const title = h("h1", {}, app.trip.title);
const mapEl = h("div", { id: "map" });
const mv = new MapView(mapEl, { onSelect: (id) => { select(id); document.querySelector(".stop.sel")?.scrollIntoView({ block: "nearest", behavior: "smooth" }); } });
window.__ttFocus = (c) => mv.focus(c.lat, c.lng);

let rightTab = "search";
const rightBody = h("div", { class: "right-body" });
const panels = { search: searchPanel(), cands: candidatePanel(), budget: budgetPanel() };
const labels = { search: () => "🔎 검색", cands: () => `📋 후보 ${app.candidates.length}`, budget: () => "💴 예산" };
const tabs = h("div", { class: "tabs" }, ...Object.keys(panels).map((k) => h("button", { class: "tab", "data-k": k, onclick: () => { rightTab = k; drawRight(); } })));
function drawRight() {
  tabs.querySelectorAll(".tab").forEach((b) => { b.classList.toggle("on", b.dataset.k === rightTab); b.textContent = labels[b.dataset.k](); });
  if (rightBody.firstChild !== panels[rightTab]) rightBody.replaceChildren(panels[rightTab]);
}
subscribe(() => drawRight());

root.append(
  h("header", { class: "top" }, title, h("span", { class: "grow" }), roomChip(), syncBadge(),
    h("a", { class: "btn small", href: "mobile.html" + location.hash, title: "모바일 화면으로 보기" }, "📱 모바일 버전"),
    h("button", { class: "btn small", onclick: openSettings }, "⚙ 설정")),
  h("main", { class: "grid" },
    h("aside", { class: "left" }, dayTabs(), daySummary(), dayActions(), timeline()),
    h("section", { class: "center" }, mapEl),
    h("aside", { class: "right" }, tabs, rightBody)));
drawRight();
let lastKey = "";
subscribe(async () => {
  title.textContent = app.trip.title; document.title = app.trip.title + " · 여행 플래너";
  if (app.mapsOK && !mv.ready) await mv.init();
  else if (!app.mapsOK && app.mapsReason && !mv.placed) { mv.placed = true; mv.placeholder(); }
  if (mv.ready) { const { items, legs } = mapData(); mv.render(items, legs, app.selectedId); }
});
