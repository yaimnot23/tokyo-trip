// Google Maps 연동: 로더, 장소 검색, 경로 계산, 지도 뷰
import { CATS } from "./calc.js";

let loading = null;
export function loadMaps(key) {
  if (!key) return Promise.resolve(null);
  if (loading) return loading;
  loading = new Promise((resolve) => {
    window.__ttMapsReady = async () => {
      try {
        await Promise.all(["maps", "marker", "places", "routes", "geometry"].map((l) => google.maps.importLibrary(l)));
        resolve(google.maps);
      } catch (e) { console.error("Google Maps 라이브러리 로드 실패", e); resolve(null); }
    };
    window.gm_authFailure = () => { console.error("Google Maps 인증 실패: API 키/허용 도메인/결제 설정 확인"); window.__ttMapsAuthFail = true; };
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&loading=async&language=ko&region=JP&callback=__ttMapsReady`;
    s.async = true;
    s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
  return loading;
}

// 장소 검색 (Places API New: Place.searchByText)
// rich=true : 평점·분류·설명·구글지도 링크까지 (후보 추가용, 요금이 더 높은 필드 포함)
// rich=false: 이름·주소·좌표만 (좌표 보정/위치 찾기용)
const BASIC = ["id", "displayName", "formattedAddress", "location"];
const RICH = [...BASIC, "rating", "userRatingCount", "primaryType", "primaryTypeDisplayName", "types", "editorialSummary", "googleMapsURI", "priceLevel"];
export async function searchPlaces(query, near, { rich = false, max } = {}) {
  const { Place } = google.maps.places;
  const base = { textQuery: query, language: "ko", region: "jp", maxResultCount: max || (rich ? 8 : 6) };
  if (near) base.locationBias = { center: { lat: near.lat, lng: near.lng }, radius: 30000 };
  let places;
  try { ({ places } = await Place.searchByText({ ...base, fields: rich ? RICH : BASIC })); }
  catch (e) {
    if (!rich) throw e;
    console.warn("상세 필드 검색 실패, 기본 필드로 재시도:", e && e.message);
    ({ places } = await Place.searchByText({ ...base, fields: [...BASIC, "googleMapsURI"] }));
  }
  const str = (v) => (v && typeof v === "object" && "text" in v ? v.text : v) || "";
  return (places || []).map((p) => ({
    id: p.id, name: str(p.displayName), address: p.formattedAddress || "",
    lat: p.location.lat(), lng: p.location.lng(),
    rating: p.rating || null, ratingCount: p.userRatingCount || null,
    primaryType: p.primaryType || "", subtype: str(p.primaryTypeDisplayName), types: p.types || [],
    summary: str(p.editorialSummary), gmapsUrl: p.googleMapsURI || "", priceLevel: p.priceLevel || "",
  }));
}

// 대중교통/도보 경로 (Routes: Route.computeRoutes)
export async function computeLeg(a, b, mode, departure) {
  const { Route } = google.maps.routes;
  const req = {
    origin: { lat: a.lat, lng: a.lng }, destination: { lat: b.lat, lng: b.lng },
    travelMode: mode === "walk" ? "WALKING" : "TRANSIT",
    fields: ["durationMillis", "distanceMeters", "path", "travelAdvisory"],
  };
  if (mode !== "walk" && departure && departure > new Date()) req.departureTime = departure;
  const { routes } = await Route.computeRoutes(req);
  const r = routes && routes[0];
  if (!r) throw new Error("no route");
  let fare = null;
  const tf = r.travelAdvisory && r.travelAdvisory.transitFare;
  if (tf && (!tf.currencyCode || tf.currencyCode === "JPY")) {
    const v = Number(tf.units || 0) + Number(tf.nanos || 0) / 1e9;
    if (isFinite(v) && v > 0) fare = Math.round(v);
  }
  const num = (v) => (typeof v === "function" ? v() : v);
  const path = (r.path || []).map((p) => [+num(p.lat).toFixed(5), +num(p.lng).toFixed(5)]);
  const step = Math.max(1, Math.ceil(path.length / 60));
  return {
    min: Math.max(1, Math.round((r.durationMillis || 0) / 60000)),
    km: +((r.distanceMeters || 0) / 1000).toFixed(2),
    fare: mode === "walk" ? 0 : fare, // null이면 추정치 사용
    path: path.filter((_, i) => i % step === 0 || i === path.length - 1),
    src: "google", mode,
  };
}

/* ---------------- 지도 뷰 ---------------- */
export class MapView {
  constructor(el, { onSelect } = {}) {
    this.el = el; this.onSelect = onSelect || (() => {});
    this.markers = []; this.lines = []; this.ready = false;
  }
  async init() {
    if (!window.google || !google.maps) { this.placeholder(); return false; }
    this.map = new google.maps.Map(this.el, {
      center: { lat: 35.68, lng: 139.75 }, zoom: 12, mapId: "DEMO_MAP_ID",
      gestureHandling: "greedy", clickableIcons: false,
      fullscreenControl: false, streetViewControl: false, mapTypeControl: false,
    });
    this.ready = true;
    return true;
  }
  placeholder() {
    this.el.innerHTML = `<div class="map-placeholder"><b>🗺️ 지도 미연결</b><p>config.js 에 Google Maps API 키를 넣으면 이 자리에 지도가 나타납니다.<br>그 전에도 일정 편집, 이동시간·요금 추정, "구글지도에서 열기" 링크는 동작해요.</p></div>`;
  }
  // items: [{id, lat, lng, n, cat, label}], legs: [{path|null, from:{lat,lng}, to:{lat,lng}, mode}]
  render(items, legs, selectedId) {
    if (!this.ready) return;
    this.markers.forEach((m) => (m.map = null)); this.markers = [];
    this.lines.forEach((l) => l.setMap(null)); this.lines = [];
    const bounds = new google.maps.LatLngBounds();
    for (const lg of legs) {
      const path = lg.path && lg.path.length > 1 ? lg.path.map(([lat, lng]) => ({ lat, lng })) : [lg.from, lg.to];
      const real = lg.path && lg.path.length > 1;
      this.lines.push(new google.maps.Polyline({
        map: this.map, path, strokeColor: lg.mode === "walk" ? "#16a085" : "#e4572e",
        strokeOpacity: real ? 0.85 : 0, strokeWeight: 4,
        icons: real ? undefined : [{ icon: { path: "M 0,-1 0,1", strokeOpacity: 0.7, scale: 3 }, offset: "0", repeat: "12px" }],
      }));
    }
    items.forEach((it) => {
      const c = CATS[it.cat] || CATS.other;
      const d = document.createElement("div");
      d.className = "pin" + (it.id === selectedId ? " sel" : "");
      d.style.background = c.color;
      d.textContent = it.n;
      d.title = it.label;
      const m = new google.maps.marker.AdvancedMarkerElement({
        map: this.map, position: { lat: it.lat, lng: it.lng }, content: d, title: it.label,
        zIndex: it.id === selectedId ? 10 : 1,
      });
      m.addListener("click", () => this.onSelect(it.id));
      this.markers.push(m);
      bounds.extend({ lat: it.lat, lng: it.lng });
    });
    if (items.length) {
      const key = items.map((i) => i.id).join(",");
      if (key !== this._fitKey) {
        this._fitKey = key;
        if (items.length === 1) { this.map.setCenter(bounds.getCenter()); this.map.setZoom(15); }
        else this.map.fitBounds(bounds, 60);
      }
    }
  }
  focus(lat, lng) { if (this.ready) { this.map.panTo({ lat, lng }); if (this.map.getZoom() < 14) this.map.setZoom(15); } }
  resize() { if (this.ready) { google.maps.event.trigger(this.map, "resize"); this._fitKey = null; } }
}
