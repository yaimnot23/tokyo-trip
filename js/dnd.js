// 마우스·터치 공용 드래그&드롭 (포인터 이벤트)
// 드래그 시작: 손잡이(.grip) 위에서 pointerdown → 끌어서 일정 카드/날짜 탭/타임라인 위에 놓기
import { app, setDay, scheduleCandidate, moveStopTo } from "./core.js";

let ghost = null, drag = null, raf = 0;

export function enableDrag(handle, getPayload, label) {
  handle.classList.add("grip");
  handle.style.touchAction = "none";
  handle.addEventListener("pointerdown", (e) => {
    if (e.button != null && e.button !== 0) return;
    e.preventDefault();
    const payload = getPayload();
    drag = { payload, label: label(), x: e.clientX, y: e.clientY, target: null, started: false, sx: e.clientX, sy: e.clientY };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up, { once: true });
    window.addEventListener("pointercancel", cancel, { once: true });
  });
}

function begin() {
  drag.started = true;
  ghost = document.createElement("div");
  ghost.className = "drag-ghost"; ghost.textContent = drag.label;
  document.body.appendChild(ghost);
  document.body.classList.add("dragging");
  loop();
}
function move(e) {
  if (!drag) return;
  e.preventDefault();
  drag.x = e.clientX; drag.y = e.clientY;
  if (!drag.started && Math.hypot(drag.x - drag.sx, drag.y - drag.sy) > 6) begin();
  if (!drag.started) return;
  ghost.style.transform = `translate(${drag.x + 12}px, ${drag.y + 12}px)`;
  mark(resolve(drag.x, drag.y));
}
function loop() { // 화면 가장자리에서 자동 스크롤
  if (!drag || !drag.started) return;
  const edge = 70, y = drag.y, hgt = innerHeight;
  const scroller = document.elementFromPoint(drag.x, Math.min(hgt - 2, Math.max(2, y)));
  const box = scroller && scroller.closest(".left,.content") ;
  const dy = y < edge ? -12 : y > hgt - edge - 70 ? 12 : 0;
  if (dy) { if (box && box.scrollHeight > box.clientHeight + 2 && box.classList.contains("left")) box.scrollTop += dy; else scrollBy(0, dy); mark(resolve(drag.x, drag.y)); }
  raf = requestAnimationFrame(loop);
}

// 놓을 위치 계산
function resolve(x, y) {
  ghost && (ghost.style.display = "none");
  const el = document.elementFromPoint(x, y);
  ghost && (ghost.style.display = "");
  if (!el) return null;
  const stop = el.closest(".stop[data-id]");
  if (stop) {
    const r = stop.getBoundingClientRect(), after = y > r.top + r.height / 2;
    const s = app.stops.find((v) => v.id === stop.dataset.id);
    if (!s || (drag.payload.type === "stop" && drag.payload.id === s.id)) return null;
    return { el: stop, cls: after ? "drop-after" : "drop-before", day: s.day, pos: after ? { afterId: s.id } : { beforeId: s.id } };
  }
  const tab = el.closest(".day-tab[data-day]");
  if (tab) return { el: tab, cls: "drop-on", day: +tab.dataset.day, pos: null };
  const tl = el.closest(".timeline");
  if (tl) return { el: tl, cls: "drop-end", day: app.day, pos: null };
  return null;
}
let marked = null;
function mark(t) {
  if (marked && (!t || marked.el !== t.el || marked.cls !== t.cls)) { marked.el.classList.remove(marked.cls); marked = null; }
  if (t && !marked) { t.el.classList.add(t.cls); marked = t; }
  drag.target = t;
}
function clean() {
  if (marked) { marked.el.classList.remove(marked.cls); marked = null; }
  ghost && ghost.remove(); ghost = null;
  document.body.classList.remove("dragging");
  cancelAnimationFrame(raf);
  window.removeEventListener("pointermove", move);
}
async function up() {
  const d = drag, t = d && d.target; drag = null;
  const started = d && d.started;
  clean();
  if (!started || !t) return;
  const { payload } = d;
  try {
    if (payload.type === "cand") {
      if (t.day !== app.day) setDay(t.day);
      await scheduleCandidate(payload.id, t.day, t.pos);
      document.dispatchEvent(new CustomEvent("tt:added", { detail: { day: t.day } }));
    } else if (payload.type === "stop") {
      await moveStopTo(payload.id, t.day, t.pos);
      if (t.day !== app.day) setDay(t.day);
    }
  } catch (e) { console.error(e); }
}
function cancel() { drag = null; clean(); }
