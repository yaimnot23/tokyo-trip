// 거리·시간·요금 계산 (Google 결과가 없을 때의 추정치 포함)

export const CATS = {
  food:    { label: "맛집",     icon: "🍜", color: "#e4572e" },
  izakaya: { label: "술·사케",  icon: "🍶", color: "#8e44ad" },
  anime:   { label: "애니",     icon: "🎌", color: "#e84393" },
  game:    { label: "게임",     icon: "🎮", color: "#2980b9" },
  sight:   { label: "명소",     icon: "📸", color: "#16a085" },
  shop:    { label: "쇼핑",     icon: "🛍️", color: "#d68910" },
  home:    { label: "숙소 식사", icon: "🍱", color: "#7f8c8d" },
  lodging: { label: "숙소",     icon: "🏠", color: "#34495e" },
  move:    { label: "이동",     icon: "✈️", color: "#5d6d7e" },
  other:   { label: "기타",     icon: "📍", color: "#95a5a6" },
};
export const usesLodging = (s) => s.cat === "lodging" || s.cat === "home";

const NRT = { lat: 35.7647, lng: 140.3864 };

export function haversineKm(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const x = Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

// 도쿄 지하철/JR 대략 요금표(어른 IC, 엔). 실제 요금은 노선·환승에 따라 다릅니다.
function railFare(railKm) {
  if (railKm <= 6) return 180;
  if (railKm <= 11) return 210;
  if (railKm <= 19) return 260;
  if (railKm <= 27) return 300;
  return 340;
}

// 이동수단 자동 선택: 가까우면 도보
export function resolveMode(pref, km) {
  if (pref === "walk" || pref === "transit") return pref;
  return km < 0.9 ? "walk" : "transit";
}

export function estimateLeg(a, b, mode) {
  const km = haversineKm(a, b);
  if (km < 0.03) return { min: 0, km: 0, fare: 0, src: "est", mode };
  if (mode === "walk") {
    return { min: Math.max(1, Math.round(km * 1.25 / 4.5 * 60)), km: +(km * 1.25).toFixed(2), fare: 0, src: "est", mode };
  }
  // 나리타공항 구간은 별도 추정 (게이세이 액세스특급 등)
  if (haversineKm(a, NRT) < 4 || haversineKm(b, NRT) < 4) {
    return { min: 85, km: +(km * 1.15).toFixed(1), fare: 1500, src: "est", mode, airport: true };
  }
  const rail = km * 1.2;
  const min = Math.round(10 + rail / 25 * 60 + (rail > 9 ? 5 : 0));
  return { min, km: +rail.toFixed(1), fare: railFare(rail), src: "est", mode };
}

export const timeToMin = (t) => {
  if (!t || !/^\d{1,2}:\d{2}$/.test(t)) return null;
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
export const minToTime = (m) => {
  m = ((Math.round(m) % 1440) + 1440) % 1440;
  return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
};
export const fmtMin = (m) => {
  m = Math.round(m || 0);
  if (m < 60) return `${m}분`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h}시간 ${r}분` : `${h}시간`;
};
export const fmtYen = (n) => "¥" + Math.round(n || 0).toLocaleString("ja-JP");
export const fmtKrw = (yen, krwPer100) => "₩" + Math.round((yen || 0) * (krwPer100 || 920) / 100).toLocaleString("ko-KR");
export const fmtKm = (k) => (k < 1 ? `${Math.round(k * 1000)}m` : `${(+k).toFixed(1)}km`);

export function dayDateLabel(startDate, day) {
  if (!startDate) return "";
  const d = new Date(startDate + "T00:00:00");
  if (isNaN(d)) return "";
  d.setDate(d.getDate() + day - 1);
  const w = "일월화수목금토"[d.getDay()];
  return `${d.getMonth() + 1}/${d.getDate()}(${w})`;
}

export function mapsDirUrl(a, b, mode) {
  const tm = mode === "walk" ? "walking" : "transit";
  return `https://www.google.com/maps/dir/?api=1&origin=${a.lat},${a.lng}&destination=${b.lat},${b.lng}&travelmode=${tm}`;
}
// 구글지도에서 "정확히" 열기: Google이 준 링크 > place_id > 이름/좌표 순
export function mapsPlaceUrl(s, c) {
  if (s.gmapsUrl && /^https:\/\/(www\.google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps)/.test(s.gmapsUrl)) return s.gmapsUrl;
  const q = encodeURIComponent(s.q || s.name || "");
  if (s.placeId) return `https://www.google.com/maps/search/?api=1&query=${q}&query_place_id=${s.placeId}`;
  return `https://www.google.com/maps/search/?api=1&query=${c ? c.lat + "," + c.lng : q}`;
}

// 구글 장소 type → 우리 분류
export function guessCat(types = [], primary = "") {
  const t = new Set([primary, ...types]);
  const has = (...k) => k.some((x) => t.has(x));
  if (has("bar", "pub", "night_club", "liquor_store", "wine_bar", "izakaya_restaurant")) return "izakaya";
  if (has("video_game_store", "arcade")) return "game";
  if (has("restaurant", "cafe", "bakery", "food", "meal_takeaway", "coffee_shop", "ramen_restaurant", "sushi_restaurant", "japanese_restaurant", "fast_food_restaurant", "dessert_shop", "ice_cream_shop", "food_court", "market") || [...t].some((x) => /_restaurant$/.test(x))) return "food";
  if (has("tourist_attraction", "museum", "park", "place_of_worship", "shinto_shrine", "buddhist_temple", "amusement_park", "art_gallery", "observation_deck", "garden", "historical_landmark", "landmark", "zoo", "aquarium", "castle")) return "sight";
  if (has("shopping_mall", "store", "department_store", "electronics_store", "book_store", "clothing_store", "market", "gift_shop", "supermarket", "convenience_store")) return "shop";
  return "other";
}
export const CAT_DEFAULTS = {
  food: { dur: 60, cost: 1500 }, izakaya: { dur: 90, cost: 3000 }, anime: { dur: 120, cost: 1500 },
  game: { dur: 90, cost: 1500 }, sight: { dur: 90, cost: 1000 }, shop: { dur: 90, cost: 0 },
  home: { dur: 60, cost: 1500 }, other: { dur: 60, cost: 0 },
};
export const fmtRating = (r, n) => (r ? `★${(+r).toFixed(1)}${n ? ` (${Number(n).toLocaleString("ko-KR")})` : ""}` : "");
// 하루 전체 경로(경유지 최대 9개) 구글지도 링크
export function mapsDayUrl(points) {
  if (points.length < 2) return null;
  const pts = points.slice(0, 11);
  const f = (p) => `${p.lat},${p.lng}`;
  const wp = pts.slice(1, -1).map(f).join("|");
  return `https://www.google.com/maps/dir/?api=1&origin=${f(pts[0])}&destination=${f(pts[pts.length - 1])}` +
    (wp ? `&waypoints=${encodeURIComponent(wp)}` : "") + "&travelmode=transit";
}

export function parseCoords(text) {
  if (!text) return null;
  const t = decodeURIComponent(text);
  let m = t.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || t.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) ||
          t.match(/(-?\d{1,2}\.\d+)\s*[, ]\s*(-?\d{2,3}\.\d+)/);
  if (!m) return null;
  const lat = +m[1], lng = +m[2];
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}
