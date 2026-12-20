// 초기 데이터: 숙소(대략 위치), 장소 라이브러리, 8일 초안 일정
// ※ 좌표는 대략값입니다. Google 키를 연결하면 "좌표 보정" 버튼으로 자동 보정됩니다.

export const DEFAULT_TRIP = {
  title: "도쿄 7박 8일",
  startDate: "2027-02-09", // 2/9(화) ~ 2/16(화), 설정에서 수정 가능
  days: 8,
  people: 4,               // 설정에서 수정
  krw: 920,                // 100엔당 원화 (설정에서 수정)
  lodging: { name: "숙소 (에어비앤비·하마마쓰초)", address: "정확한 주소를 받으면 수정", lat: 35.6577, lng: 139.7559 },
};

// 장소 라이브러리 (친구들이 눌러서 일정에 추가)
export const PLACES = [
  { key: "akiba", name: "아키하바라 전자상가", cat: "anime", lat: 35.6987, lng: 139.7714, dur: 180, cost: 3000, note: "게임·애니 굿즈, 중고 게임샵, 가챠. 일요일은 중앙통 보행자천국" },
  { key: "nakano", name: "나카노 브로드웨이", cat: "anime", lat: 35.7078, lng: 139.6658, dur: 150, cost: 3000, note: "만다라케 중고 피규어·서적 오타쿠 성지" },
  { key: "ikebukuro", name: "이케부쿠로 선샤인시티·오토메로드", cat: "anime", lat: 35.7295, lng: 139.7194, dur: 180, cost: 2500, note: "포켓몬센터, 애니메이트 본점 근처" },
  { key: "shibuya-parco", name: "시부야 파르코 (닌텐도·포켓몬센터)", cat: "game", lat: 35.6619, lng: 139.6985, dur: 90, cost: 2000, note: "닌텐도 도쿄, 포켓몬센터 시부야" },
  { key: "gundam", name: "오다이바 유니콘 건담 (다이버시티)", cat: "anime", lat: 35.6252, lng: 139.7753, dur: 120, cost: 1500, note: "실물 크기 건담, 점등 시간 확인" },
  { key: "teamlab", name: "팀랩 플래닛 (도요스)", cat: "sight", lat: 35.6492, lng: 139.7899, dur: 120, cost: 4200, note: "사전 예약 필수, 운영 기간 확인" },
  { key: "ghibli", name: "지브리 미술관 (미타카)", cat: "anime", lat: 35.6962, lng: 139.5704, dur: 150, cost: 1000, note: "예약 필수(매월 10일경 오픈), 매진 빠름" },
  { key: "sensoji", name: "아사쿠사 센소지·나카미세", cat: "sight", lat: 35.7148, lng: 139.7967, dur: 120, cost: 1500, note: "먹거리 골목, 저녁에 조용한 야경" },
  { key: "skytree", name: "도쿄 스카이트리", cat: "sight", lat: 35.7101, lng: 139.8107, dur: 90, cost: 2100, note: "전망대 요금은 시간대별 상이" },
  { key: "shibuya-sky", name: "시부야 스크램블 스퀘어·시부야 스카이", cat: "sight", lat: 35.6585, lng: 139.7022, dur: 120, cost: 2500, note: "일몰 30분 전 입장 추천, 예약 권장" },
  { key: "meiji", name: "메이지 신궁·하라주쿠", cat: "sight", lat: 35.6764, lng: 139.6993, dur: 120, cost: 500, note: "오전 산책 → 다케시타 거리" },
  { key: "tokyo-tower", name: "도쿄타워·조조지", cat: "sight", lat: 35.6586, lng: 139.7454, dur: 90, cost: 1200, note: "숙소에서 도보권. 야경 산책 좋음" },
  { key: "hamarikyu", name: "하마리큐 정원", cat: "sight", lat: 35.6600, lng: 139.7634, dur: 60, cost: 300, note: "숙소에서 가까움, 느긋한 산책" },
  { key: "tsukiji", name: "츠키지 장외시장", cat: "food", lat: 35.6655, lng: 139.7707, dur: 90, cost: 3000, note: "오전 방문, 길거리 해산물·계란말이" },
  { key: "ameyoko", name: "우에노 아메요코", cat: "food", lat: 35.7107, lng: 139.7745, dur: 120, cost: 2500, note: "시장 + 서서 마시는 술집" },
  { key: "omoide", name: "신주쿠 오모이데요코초", cat: "izakaya", lat: 35.6933, lng: 139.6996, dur: 120, cost: 4000, note: "야키토리 골목, 연기 많음" },
  { key: "golden-gai", name: "신주쿠 골든가이", cat: "izakaya", lat: 35.6942, lng: 139.7038, dur: 150, cost: 4500, note: "작은 바 200여 곳, 자릿세(차지) 확인" },
  { key: "ebisu", name: "에비스 요코초", cat: "izakaya", lat: 35.6477, lng: 139.7102, dur: 150, cost: 4500, note: "활기찬 포장마차 골목, 줄 있음" },
  { key: "yurakucho", name: "유라쿠초 가드시타 이자카야", cat: "izakaya", lat: 35.6746, lng: 139.7630, dur: 120, cost: 4000, note: "고가 철로 아래 이자카야 거리" },
  { key: "shinbashi", name: "신바시 이자카야 거리", cat: "izakaya", lat: 35.6666, lng: 139.7582, dur: 120, cost: 4000, note: "샐러리맨 술집 성지, 숙소에서 가까움" },
  { key: "sake-center", name: "일본주 정보관 (도라노몬)", cat: "izakaya", lat: 35.6700, lng: 139.7490, dur: 60, cost: 1500, note: "사케 시음, 영업시간 확인", q: "Japan Sake and Shochu Information Center Toranomon" },
  { key: "shimokita", name: "시모키타자와", cat: "shop", lat: 35.6613, lng: 139.6682, dur: 150, cost: 3000, note: "빈티지 쇼핑, 카페, 라이브하우스" },
  { key: "roppongi", name: "롯폰기 힐즈", cat: "sight", lat: 35.6604, lng: 139.7292, dur: 120, cost: 2000, note: "전망대·미술관, 밤 번화가" },
];

const L = (day, order, time, dur, extra = {}) => ({ day, order, time, durMin: dur, travel: "auto", fareOverride: null, ...extra });
const lodgingStart = (day, time) => L(day, 0, time, 0, { cat: "lodging", name: "숙소 출발", lodging: true });
const lodgingEnd = (day, order, time) => L(day, order, time, 0, { cat: "lodging", name: "숙소 복귀", lodging: true });
const fromLib = (key, day, order, time, dur) => {
  const p = PLACES.find((x) => x.key === key);
  return L(day, order, time, dur ?? p.dur, { cat: p.cat, name: p.name, lat: p.lat, lng: p.lng, cost: p.cost, note: p.note, q: p.q || "", libKey: key });
};

export const SEED_STOPS = [
  // Day 1: 15시경 나리타 도착
  L(1, 0, "15:00", 75, { cat: "move", name: "나리타 공항 도착 (입국·Suica)", lat: 35.7647, lng: 140.3864, cost: 0, note: "입국심사·수하물 후 출발, Suica 충전" }),
  L(1, 1, "18:00", 45, { cat: "lodging", name: "숙소 체크인", lodging: true, note: "에어비앤비 체크인 방식(키박스 등) 미리 확인" }),
  L(1, 2, "19:30", 90, { cat: "home", name: "숙소 식사 (1) 근처 마트·편의점 장보기", lodging: true, cost: 1500, note: "첫날은 가볍게 사 와서 먹기" }),

  // Day 2: 시타마치
  { ...lodgingStart(2, "10:00") },
  fromLib("tsukiji", 2, 1, "10:30", 90),
  fromLib("sensoji", 2, 2, "13:30", 120),
  fromLib("ameyoko", 2, 3, "17:00", 150),
  lodgingEnd(2, 4, "21:00"),

  // Day 3: 아키하바라
  { ...lodgingStart(3, "11:00") },
  fromLib("akiba", 3, 1, "12:00", 210),
  fromLib("yurakucho", 3, 2, "18:30", 120),
  L(3, 3, "21:00", 90, { cat: "home", name: "숙소 식사 (2) 사케·안주 사 와서 2차", lodging: true, cost: 2000, note: "마트에서 사케 한 병 + 안주" }),

  // Day 4: 시부야·하라주쿠
  { ...lodgingStart(4, "10:30") },
  fromLib("meiji", 4, 1, "11:00", 120),
  fromLib("shibuya-parco", 4, 2, "14:00", 90),
  fromLib("shibuya-sky", 4, 3, "16:30", 120),
  fromLib("ebisu", 4, 4, "19:30", 150),
  lodgingEnd(4, 5, "22:30"),

  // Day 5: 나카노·이케부쿠로
  { ...lodgingStart(5, "11:00") },
  fromLib("nakano", 5, 1, "12:00", 150),
  fromLib("ikebukuro", 5, 2, "15:30", 180),
  L(5, 3, "21:00", 90, { cat: "home", name: "숙소 식사 (3) 편의점 야식·술", lodging: true, cost: 1500 }),

  // Day 6: 오다이바
  { ...lodgingStart(6, "11:00") },
  fromLib("gundam", 6, 1, "12:00", 120),
  fromLib("teamlab", 6, 2, "15:00", 120),
  fromLib("shinbashi", 6, 3, "19:00", 120),
  lodgingEnd(6, 4, "22:00"),

  // Day 7: 신주쿠, 마지막 밤
  { ...lodgingStart(7, "11:30") },
  L(7, 1, "12:30", 180, { cat: "shop", name: "신주쿠 쇼핑 (기념품·돈키호테·요도바시)", lat: 35.6938, lng: 139.7034, cost: 8000, note: "짐 정리 전 마지막 쇼핑" }),
  fromLib("golden-gai", 7, 2, "19:00", 180),
  L(7, 3, "22:30", 60, { cat: "home", name: "숙소 식사 (4) 짐 싸고 마지막 한잔", lodging: true, cost: 1500 }),

  // Day 8: 출국 (비행 시간 확정 후 수정)
  L(8, 0, "09:00", 30, { cat: "lodging", name: "체크아웃·짐 챙겨 출발", lodging: true, note: "항공편 시간 확정되면 출발 시각 조정 (공항 2시간 전 도착 목표)" }),
  L(8, 1, "11:00", 0, { cat: "move", name: "나리타 공항 도착", lat: 35.7647, lng: 140.3864, cost: 0 }),
];

export function buildSeed() {
  const stops = SEED_STOPS.map((s, i) => ({
    id: "seed" + String(i + 1).padStart(2, "0"),
    cost: 0, note: "", q: "", placeId: "", by: "초안", ...s,
    lodging: !!s.lodging,
  }));
  return { trip: { ...DEFAULT_TRIP }, stops, candidates: [] };
}
