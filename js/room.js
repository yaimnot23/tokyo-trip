// 방 비밀번호 → 방 키 변환 + 입력 화면
// 비밀번호는 서버/저장소 어디에도 저장되지 않습니다. 비밀번호를 SHA-256 반복 해시한 64자리 값이
// Firestore 문서 경로(trips/<방키>)가 되고, 이 경로를 아는 사람만 데이터에 접근할 수 있어요.
// (규칙: 방 목록 조회 금지 + 64자리 hex 경로만 허용 → firestore.rules 참고)

const P = [];
for (let n = 2; P.length < 64; n++) if (P.every((p) => n % p)) P.push(n);
const frac = (x) => Math.floor((x - Math.floor(x)) * 4294967296) >>> 0;
const K = new Uint32Array(P.map((p) => frac(Math.cbrt(p))));
const H0 = new Uint32Array(P.slice(0, 8).map((p) => frac(Math.sqrt(p))));

export function sha256(data) {
  const H = new Uint32Array(H0), l = data.length, bitLen = l * 8;
  const padLen = ((l + 9 + 63) >> 6) << 6, buf = new Uint8Array(padLen);
  buf.set(data); buf[l] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(padLen - 4, bitLen >>> 0); dv.setUint32(padLen - 8, Math.floor(bitLen / 4294967296));
  const w = new Uint32Array(64);
  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
      const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const t1 = (h + S1 + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  const out = new Uint8Array(32), o = new DataView(out.buffer);
  H.forEach((v, i) => o.setUint32(i * 4, v));
  return out;
}

export function deriveRoomKey(password, projectId) {
  const enc = new TextEncoder(), salt = enc.encode("tokyo-trip-v1|" + projectId + "|");
  let h = sha256(enc.encode(password.normalize("NFKC")));
  for (let i = 0; i < 20000; i++) {
    const m = new Uint8Array(salt.length + 32); m.set(salt); m.set(h, salt.length); h = sha256(m);
  }
  return [...h].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const storeKey = (CONFIG) => "tt:room:" + CONFIG.FIREBASE.projectId;

export function leaveRoom(CONFIG) {
  try { localStorage.removeItem(storeKey(CONFIG)); } catch {}
  location.reload();
}

/* ---- 방 코드 / 초대 코드 ----
   방 키(64자리) 자체가 곧 입장권입니다. 화면에는 앞 6자리만 '방 코드'로 보여 주고(같은 방인지 비교용),
   전체 64자리는 '초대 코드'(또는 초대 링크)로 공유합니다. 초대 코드로는 이미 있는 방에만 들어갈 수 있어요. */
export const roomShortId = (key) => String(key || "").slice(0, 6);
export const keyFromInvite = (text) => { const m = String(text || "").toLowerCase().match(/[0-9a-f]{64}/); return m ? m[0] : null; };
export const inviteLink = (key) => new URL("index.html", location.href).href.split("#")[0] + "#room=" + key;

// 방 키를 돌려줌. Firebase 미설정(로컬 모드)이면 null
// joinOnly: 초대 코드/링크로 온 경우 → 방이 없으면 새로 만들지 않고 실패 처리
export async function ensureRoom(CONFIG, forcePrompt = false, notice = "") {
  if (!(CONFIG.FIREBASE && CONFIG.FIREBASE.projectId)) return null;
  const remember = (key) => () => { try { localStorage.setItem(storeKey(CONFIG), key); } catch {} };
  // 초대 링크(#room=<64자리>)는 저장된 방보다 우선. 열자마자 주소창에서 지운다.
  const hm = location.hash.match(/room=([0-9a-fA-F]{64})/);
  if (hm) {
    try { history.replaceState(null, "", location.pathname + location.search); } catch {}
    const key = hm[1].toLowerCase();
    return { key, joinOnly: true, remember: remember(key) };
  }
  if (!forcePrompt) { try { const k = localStorage.getItem(storeKey(CONFIG)); if (/^[0-9a-f]{64}$/.test(k || "")) return { key: k }; } catch {} }
  const r = await askRoom(notice);
  if (r.key) return { key: r.key, joinOnly: true, remember: remember(r.key) };
  const key = deriveRoomKey(r.pw, CONFIG.FIREBASE.projectId);
  return { key, remember: remember(key) };
}

/* ---- 아주 작은 자체 UI (ui.js 와 순환 import 방지) ---- */
function overlay(html) {
  const el = document.createElement("div");
  el.style.cssText = "position:fixed;inset:0;z-index:999;background:rgba(20,20,22,.92);display:grid;place-items:center;padding:16px;font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Noto Sans KR',sans-serif";
  el.innerHTML = `<form style="background:#fff;color:#1d1d1f;border-radius:18px;padding:22px;width:min(380px,100%);box-shadow:0 20px 60px rgba(0,0,0,.4)">${html}</form>`;
  document.body.appendChild(el); return el;
}
const btn = "border:1px solid #ddd;background:#fff;border-radius:10px;padding:10px 14px;font-size:15px;cursor:pointer";
const btnP = "border:1px solid #e4572e;background:#e4572e;color:#fff;border-radius:10px;padding:10px 14px;font-size:15px;cursor:pointer";

// 입장 화면: 비밀번호 입력 ↔ 초대 코드 입력 전환. {pw} 또는 {key} 를 돌려줌
export function askRoom(notice = "") {
  return new Promise((resolve) => {
    const el = overlay(`
      <h2 style="margin:0 0 6px;font-size:20px">🗼 여행 방 입장</h2>
      <p class="desc" style="margin:0 0 14px;color:#666;font-size:14px;line-height:1.5"></p>
      <input style="width:100%;font-size:16px;padding:11px;border:1px solid #ccc;border-radius:10px;margin-bottom:6px;background:#fff;color:#1d1d1f">
      <div class="msg" style="color:#c0392b;font-size:13px;min-height:18px"></div>
      <button type="submit" style="${btnP};width:100%;margin-top:4px">입장</button>
      <button type="button" class="sw" style="width:100%;margin-top:12px;border:0;background:none;color:#e4572e;font-size:14px;cursor:pointer;text-decoration:underline"></button>`);
    const f = el.querySelector("form"), inp = el.querySelector("input"), msg = el.querySelector(".msg"),
      desc = el.querySelector(".desc"), sw = el.querySelector(".sw");
    let mode = "pw";
    const apply = () => {
      if (mode === "pw") {
        desc.innerHTML = "친구들과 정한 <b>방 비밀번호</b>를 입력하세요.<br>이 기기에는 비밀번호가 아니라 변환된 방 키만 저장돼요.";
        inp.type = "password"; inp.autocomplete = "current-password"; inp.placeholder = "방 비밀번호 (8자 이상)";
        sw.textContent = "초대 코드(또는 링크)로 입장 →";
      } else {
        desc.innerHTML = "친구가 공유한 <b>초대 코드</b>(또는 초대 링크)를 붙여넣으세요.<br>이미 만들어진 방에만 들어갈 수 있고, 새 방은 만들어지지 않아요.";
        inp.type = "text"; inp.autocomplete = "off"; inp.placeholder = "초대 코드 또는 링크 붙여넣기";
        sw.textContent = "← 비밀번호로 입장";
      }
      inp.value = ""; msg.style.color = "#c0392b"; msg.textContent = ""; inp.focus();
    };
    sw.onclick = () => { mode = mode === "pw" ? "code" : "pw"; apply(); };
    apply(); msg.textContent = notice;
    setTimeout(() => inp.focus(), 50);
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      if (mode === "code") {
        const key = keyFromInvite(inp.value);
        if (!key) { msg.textContent = "초대 코드 형식이 아니에요 (영문·숫자 64자리). 통째로 복사해 붙여넣어 주세요."; return; }
        el.remove(); resolve({ key }); return;
      }
      if (inp.value.length < 8) { msg.textContent = "8자 이상 입력하세요"; return; }
      msg.style.color = "#666"; msg.textContent = "확인 중…";
      setTimeout(() => { const v = inp.value; el.remove(); resolve({ pw: v }); }, 30);
    });
  });
}

// 이 비밀번호의 방이 아직 없을 때: 오타 방지용 확인
export function confirmCreate() {
  return new Promise((resolve) => {
    const el = overlay(`
      <h2 style="margin:0 0 8px;font-size:19px">이 비밀번호의 방이 없어요</h2>
      <p style="margin:0 0 16px;color:#555;font-size:14px;line-height:1.55">친구가 이미 방을 만들었다면 <b>비밀번호를 잘못 입력</b>한 거예요(대소문자·띄어쓰기 확인).<br>처음 만드는 거라면 새 방을 만들고 초안 일정을 채웁니다.<br><b>친구가 이미 방을 만들었다면 '다시 입력'을 누르고, 친구가 알려준 초대 코드로 입장하세요.</b></p>
      <div style="display:flex;gap:8px"><button type="button" class="no" style="${btn};flex:1">다시 입력</button><button type="button" class="yes" style="${btnP};flex:1">새 방 만들기</button></div>`);
    el.querySelector(".no").onclick = () => { el.remove(); resolve(false); };
    el.querySelector(".yes").onclick = () => { el.remove(); resolve(true); };
  });
}
