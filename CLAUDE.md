# 도쿄 여행 플래너 (CLAUDE.md)

친구들(20대 중반 남성, 대학 졸업생)과 가는 도쿄 7박 8일(2027-02-09 ~ 02-16) 공동 일정 사이트.
숙소는 하마마쓰초/다이몬 근처 에어비앤비(정확한 주소는 추후 확정 → 설정에서 좌표 수정). 나리타 도착(첫날 15시경), 마지막 날은 이동만.
취향: 맛집·사케·술·애니·게임·유명 장소, 느긋한 일정, 숙소 식사 3~4회, Suica·도보 OK, 예산은 학생 수준.

## 구조 (빌드 없음, ES modules)
- `desktop.html` + `js/desktop.js` + `css/desktop.css` : PC 3단 레이아웃(일정 | 지도 | 장소/예산)
- `mobile.html` + `js/mobile.js` + `css/mobile.css` : 하단 탭(일정/지도/장소/예산)
- `index.html` : 화면 크기로 PC/모바일 자동 분기 (`?view=mobile|desktop` 강제)
- `js/dnd.js` : 포인터 이벤트 기반 드래그&드롭(마우스·터치 공용). 후보 ⠿ / 일정 ⠿ → 일정 카드 위·아래, 날짜 탭, 타임라인 끝
- `js/core.js` : 상태, 구간(이동) 계산·캐시, 편집 액션 (공용)
- `js/ui.js` : 공용 UI 부품(타임라인, 편집 다이얼로그, 장소 패널, 예산, 설정)
- `js/store.js` : Firestore 실시간 저장 / 로컬 저장 (config.js 에 FIREBASE 없으면 로컬)
- `js/room.js` : 방 비밀번호 → SHA-256 반복 해시(64 hex) = 방 키(`trips/<키>`), 비밀번호 입력/새 방 확인 UI
- `js/maps.js` : Google Maps 로더, Place.searchByText, Route.computeRoutes, MapView
- `js/calc.js` : 하버사인 거리, 이동·요금 추정, 포맷, 구글지도 링크 생성
- `js/seed.js` : 숙소 기본값, 장소 라이브러리, 8일 초안 일정

## 핵심 사용자 흐름
검색(Places searchByText, rich 필드) → 결과 카드(분류·평점·설명·구글지도 링크) → `후보에 추가`(candidates) → 후보 ⠿ 를 일정표로 드래그(또는 ＋D n / 📆) → stops 로 변환(`candId` 참조). `guessCat()`(calc.js)이 구글 type → 우리 분류 추정.

## 데이터 모델
`trips/{방키}` = {title,startDate,days,people,krw,lodging{name,address,lat,lng}}
`trips/{방키}/candidates/{id}` = {name,cat,lat,lng,placeId,gmapsUrl,address,rating,ratingCount,subtype,summary,priceLevel,libKey,dur,cost,note,addedBy,addedAt}
`trips/{방키}/stops/{id}` = {day,order(실수 가능),cat,name,lat,lng,placeId,time,durMin,cost,travel,fareOverride,note,lodging,by,geo}
숙소/숙소식사(cat lodging|home)는 좌표를 trip.lodging 에서 가져온다.

## 배포·보안 방침
- GitHub **공개 저장소 + GitHub Pages**(무료), 데이터는 Firebase Spark 플랜 Firestore. 서버 코드 없음.
- config.js 의 구글 키/Firebase 설정은 공개되는 값 → 구글 키는 리퍼러+API 제한 필수.
- 접근 제어 = 방 비밀번호(해시가 곧 문서 경로) + `firestore.rules`(목록 조회 금지, 64 hex 경로만 허용). 비밀번호를 코드/저장소에 넣지 말 것.

## 실행
정적 서버로 열기: `python3 -m http.server 8000` 또는 VS Code Live Server. (file:// 로는 모듈이 안 열림)

## 아직 실제 키로 검증 못 한 부분 (우선 확인)
1. Google Maps 지도·마커 표시, `Route.computeRoutes` 응답 필드(path, travelAdvisory.transitFare)가 일본 대중교통에서 오는지
2. `Place.searchByText` (Places API New) 동작 — 특히 rich 필드(rating, userRatingCount, primaryTypeDisplayName, editorialSummary, googleMapsURI, priceLevel) 이름이 실제 JS API 와 맞는지. 실패 시 maps.js 가 기본 필드로 재시도함
   - 후보 목록/드래그는 로컬 모드에서 PC·모바일(터치) 모두 테스트 완료, Firebase 동기화는 미검증
3. Firebase 실시간 동기화 + 규칙, 두 기기에서 동시 편집
요금(transitFare)이 안 오면 calc.js 추정 요금표를 쓰고 사용자가 수동 입력(fareOverride)한다.

## 다음 할 일 후보
- 후보에 투표(👍)·댓글, 후보 영업시간/휴무 표시(regularOpeningHours)
- 지도에서 후보 핀 보기(일정과 다른 색), 후보 중 현재 일정 동선 근처 추천
- 익명 로그인(Firebase Auth) + App Check 로 빈 방 스팸 방지, 방문자별 색상·"지금 보는 중"
- 일정 투표(👍), 댓글, 예약 상태(예약함/미예약) 체크, 영업시간·휴무일 표시
- 사진/링크 첨부, 구글 캘린더/ICS 내보내기, 일정표 PDF·이미지 공유
- 환율 자동 조회, 숙소 식사 장보기 리스트
- PWA(홈 화면 추가, 오프라인 캐시)
