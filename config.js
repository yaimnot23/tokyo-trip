// ✏️ 여기만 채우면 됩니다. (자세한 방법은 README.md 참고)
// 이 파일은 공개 저장소에 올라가도 되는 값만 담습니다. 방 비밀번호는 여기에 쓰지 마세요!
export const CONFIG = {
  // Google Cloud 콘솔에서 만든 브라우저용 API 키 (반드시 '웹사이트 주소 + API 제한'을 걸 것).
  // 비워 두면 지도 대신 "추정치 + 구글지도 링크" 모드로 동작합니다.
  GOOGLE_MAPS_API_KEY: "AIzaSyCrwmQNk5OcXNODrHxfc1kODonLk70YVlg",

  // Firebase 웹 앱 설정값(콘솔 > 프로젝트 설정 > 내 앱 > SDK 설정). 공개돼도 괜찮은 값들입니다.
  // null 이면 "로컬 모드"(이 브라우저에만 저장, 친구와 공유 안 됨)로 동작합니다.
  // 채우면 접속 시 "방 비밀번호" 입력 화면이 나옵니다.
  FIREBASE: {
    apiKey: "AIzaSyCo16alI36d3wAELpZFg3eRy0aJcSGqMqM",
    authDomain: "tokyo-travel-9eb9b.firebaseapp.com",
    projectId: "tokyo-travel-9eb9b",
    storageBucket: "tokyo-travel-9eb9b.firebasestorage.app",
    messagingSenderId: "309160706366",
    appId: "1:309160706366:web:fc601bb98cc7a887e8ec6f",
  },
  // 예)
  // FIREBASE: {
  //   apiKey: "...", authDomain: "...firebaseapp.com", projectId: "...", appId: "..."
  // },
};
