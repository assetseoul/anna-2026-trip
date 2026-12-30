(() => {
"use strict";
const T = window.TRIP, G = window.GUIDE, C = window.CORE, L = window.PLACES;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const won = n => Math.round(n).toLocaleString("ko-KR") + "원";
const KR = "Asia/Seoul";
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ── 저장: 지금은 이 기기에만. 공유 기능을 붙일 때 이 객체만 바꾼다. ── */
const S = {
  key: k => `${T.id}:${k}`,
  get(k, d) { try { const v = localStorage.getItem(S.key(k)); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(S.key(k), JSON.stringify(v)); return true; } catch { toast("저장 공간이 부족해 저장하지 못했어요"); return false; } }
};
const KEYS = ["done", "notes", "refs", "checks", "votes", "entries", "members", "me", "found"];
/* 영수증 사진은 용량이 커서 IndexedDB에 따로 둔다 */
const P = {
  open: () => new Promise((ok, no) => {
    const r = indexedDB.open("italy-photos", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("p"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  }),
  async run(mode, f) {
    const db = await P.open();
    return new Promise((ok, no) => {
      const t = db.transaction("p", mode), q = f(t.objectStore("p"));
      t.oncomplete = () => { db.close(); ok(q.result); }; t.onerror = t.onabort = () => { db.close(); no(t.error); };
    });
  },
  get: k => P.run("readonly", s => s.get(S.key(k))), put: (k, v) => P.run("readwrite", s => s.put(v, S.key(k))), del: k => P.run("readwrite", s => s.delete(S.key(k)))
};

const members = () => T.members.length ? T.members : S.get("members", []);
const allEvents = () => T.days.flatMap(d => d.events.map(e => ({ ...e, date: d.date, day: d })));
const cityOf = id => T.cities.find(c => c.id === id);
const today = () => C.nowIn(T.tz).date;
const maps = q => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q);
const place = e => e.addr || e.it || "";

/* ── 아이콘 ── */
const I = {
  home: "M4 11 12 4l8 7v9h-5v-6H9v6H4z", cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4", ticket: "M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM14 7v10",
  money: "M3 7h18v11H3zM12 10a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M6 10v0M18 15v0", more: "M5 6h14M5 12h14M5 18h14",
  flight: "M21 4 3 11l6 3 3 6zM9 14l5-4", train: "M7 4h10v12H7zM7 10h10M9 13v0M15 13v0M8 20l2-4M16 20l-2-4", car: "M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2M17 16v2",
  stay: "M3 19V6M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-7v6M7 11v0", food: "M7 4v16M4 4v5a3 3 0 0 0 6 0V4M17 20V4c-3 2-3 7 0 9",
  sight: "M4 20h16M5 9h14L12 4zM7 9v11M12 9v11M17 9v11", shop: "M5 8h14l1 12H4zM9 8a3 3 0 0 1 6 0", walk: "M12 21c4-5 6-8 6-11a6 6 0 0 0-12 0c0 3 2 6 6 11M12 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4",
  rest: "M19 14A8 8 0 1 1 10 5a7 7 0 0 0 9 9", check: "M5 12l5 5L19 7", x: "M6 6l12 12M18 6 6 18", talk: "M4 5h16v11H10l-5 4v-4H4z", phone: "M6 3h4l1 5-2 2a12 12 0 0 0 5 5l2-2 5 1v4c-8 2-17-7-15-15",
  list: "M4 6l2 2 3-4M4 14l2 2 3-4M12 7h8M12 15h8", info: "M12 11v6M12 7v0M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18", search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5", vote: "M4 20h16M6 16V9h4v7M14 16V4h4v12", save: "M12 4v11M7 11l5 5 5-5M4 20h16", plus: "M12 5v14M5 12h14", sound: "M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6"
};
const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n] || I.walk}"/></svg>`;
const kindIcon = k => k === "ticket" ? "ticket" : k;

/* ── 그림: 해 질 녘 토스카나 언덕, 그리고 사진이 없을 때 쓰는 명소 그림 ── */
const tree = (x, y, h, c, d) => `<path fill="${c}" d="M${x} ${y}c${-h * .13} ${-h * .2} ${-h * .1} ${-h * .7} 0 ${-h}c${h * .1} ${h * .3} ${h * .13} ${h * .8} 0 ${h}"/><path fill="${d}" d="M${x} ${y}c${h * .03} ${-h * .3} ${h * .03} ${-h * .7} 0 ${-h}c${h * .1} ${h * .3} ${h * .13} ${h * .8} 0 ${h}"/>`;
const heroArt = () => `<svg viewBox="0 0 390 330" aria-hidden="true"><defs><linearGradient id="sk" x2="0" y2="1"><stop stop-color="#ecd9c3"/><stop offset="1" stop-color="#e3b18b"/></linearGradient><linearGradient id="h1" x2="1" y2="1"><stop stop-color="#a39d6d"/><stop offset="1" stop-color="#77744f"/></linearGradient><linearGradient id="h2" x2="1" y2="1"><stop stop-color="#6f7048"/><stop offset="1" stop-color="#474d30"/></linearGradient></defs>
<path fill="url(#sk)" d="M0 0h390v330H0z"/><circle cx="292" cy="92" r="34" fill="#f8ead6"/>
<path fill="#cfa98a" d="M0 128c50-26 90-20 140-4s90-34 150-20 70 14 100 4v90H0z"/><path fill="#b7a07a" d="M0 158c70-30 120 4 190-10s130-36 200-10v90H0z"/>
<path fill="url(#h1)" d="M0 196c90-48 170-28 240-8s110-4 150-22v120H0z"/>
<g><path fill="#f1e2cd" d="M236 152h42v28h-42z"/><path fill="#d3b795" d="M278 158h22v22h-22z"/><path fill="#f1e2cd" d="M262 130h16v24h-16z"/><path fill="#7c2323" d="m232 153 25-11 25 11zM259 131l11-8 11 8zM278 159l12-7 14 7z"/><path fill="#474d30" d="M244 162h6v9h-6zM258 162h6v9h-6zM267 137h5v7h-5z"/></g>
${[[218, 184, 42], [312, 182, 50], [328, 180, 38], [205, 184, 30]].map(t => tree(...t, "#474d30", "#2f3323")).join("")}
<path fill="url(#h2)" d="M0 250c70-54 150-52 230-24s120 6 160-10v114H0z"/>
<path fill="#e8ddd0" d="M128 330c10-40 60-52 92-70s24-40 30-74c12 36 8 60-14 80s-46 30-44 64z" opacity=".92"/>
${[[52, 292, 142], [92, 276, 104], [20, 300, 112], [262, 262, 62], [284, 268, 74], [352, 292, 118], [320, 280, 90]].map(t => tree(...t, "#3d4329", "#24281b")).join("")}
<path fill="#2f3323" d="M0 298c60-20 90 6 130 32H0zM390 290c-60-8-100 14-140 40h140z"/></svg>`;
const ART = {
  arch: `<path fill="#d9bfa0" d="M20 150h260v250H20z"/><path fill="#b99a78" d="M210 150h70v250h-70z"/><path fill="#5b4634" d="${[0, 1, 2].flatMap(y => [0, 1, 2, 3].map(x => `M${36 + x * 61} ${230 + y * 78}v-32a22 22 0 0 1 44 0v32z`)).join("")}"/><path fill="#efdcc2" d="M14 142h272v10H14zM14 238h272v8H14zM14 316h272v8H14z"/>`,
  dome: `<path fill="#a34a35" d="M62 250c0-76 40-120 88-130 48 10 88 54 88 130z"/><path fill="#7c2323" d="M160 122c44 14 78 56 78 128h-46c0-60-10-104-32-128"/><path fill="none" stroke="#efdcc2" stroke-width="5" d="M150 120v130M150 120c-34 26-46 74-46 130M150 120c34 26 46 74 46 130"/><path fill="#efdcc2" d="M138 88h24v34h-24zM150 62l14 26h-28zM50 250h200v150H50z"/><path fill="#cdb190" d="M190 250h60v150h-60z"/><path fill="#5b4634" d="M84 330v-26a18 18 0 0 1 36 0v26zM134 400v-80a18 18 0 0 1 36 0v80zM196 330v-26a18 18 0 0 1 36 0v26z"/>`,
  tower: `<path fill="#efdcc2" d="M112 110h76v290h-76z"/><path fill="#cdb190" d="M160 110h28v290h-28z"/><path fill="#a34a35" d="m104 112 46-54 46 54z"/><path fill="#5b4634" d="M132 168v-20a18 18 0 0 1 36 0v20zM140 236v-18a10 10 0 0 1 20 0v18zM140 306v-18a10 10 0 0 1 20 0v18z"/><path fill="#b99a78" d="M20 290h70v110H20zM206 260h80v140h-80z"/><path fill="#7c2323" d="m12 292 43-30 43 30zM198 262l48-32 48 32z"/>`,
  canal: `<path fill="#c98a68" d="M0 150h92v170H0z"/><path fill="#efdcc2" d="M92 176h50v144H92z"/><path fill="#a34a35" d="M210 140h90v180h-90z"/><path fill="#d9bfa0" d="M168 190h42v130h-42z"/><path fill="#5b4634" d="M18 180h18v30H18zM56 180h18v30H56zM106 200h16v26h-16zM228 172h18v30h-18zM266 172h18v30h-18z"/><path fill="#77744f" d="M0 318h300v82H0z"/><path fill="#efdcc2" d="M40 330c30-64 190-64 220 0h-26c-30-40-138-40-168 0z"/><path fill="#a39d6d" d="M20 352h90v4H20zM170 368h100v4H170zM70 384h80v4H70z"/>`,
  hill: `<path fill="#a39d6d" d="M0 260c80-90 190-120 300-60v200H0z"/><path fill="#efdcc2" d="M80 214h40v46H80zM170 180h44v56h-44z"/><path fill="#c98a68" d="M120 200h50v52h-50z"/><path fill="#d9bfa0" d="M214 196h40v50h-40z"/><path fill="#7c2323" d="m76 216 24-14 24 14zM116 202l29-16 29 16zM166 182l26-16 26 16zM210 198l24-13 24 13z"/><path fill="#474d30" d="M0 310c90-60 200-60 300-20v110H0z"/>${tree(50, 340, 120, "#3d4329", "#24281b")}${tree(258, 330, 96, "#3d4329", "#24281b")}`
};
const art = p => `<svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path fill="#e3b18b" d="M0 0h300v400H0z"/><path fill="#ecc9a4" d="M0 170h300v230H0z"/>${ART[p.art]}</svg>`;

/* 사진: 위키피디아 대표 사진. 받지 못하면 위 그림이 그대로 보인다 */
const photos = () => S.get("photos", {});
const sized = u => u.replace(/\/\d+px-/, "/960px-");
const pic = p => { const u = photos()[p.id]; return `<span class="pic">${art(p)}${u ? `<img src="${esc(sized(u))}" data-raw="${esc(u)}" alt="" loading="lazy" crossorigin="anonymous">` : ""}</span>`; };
const credit = p => { const u = photos()[p.id]; if (!u) return ""; const s = u.split("?")[0].split("/"); return `<p class="small mute" style="margin-top:18px">사진: <a href="https://commons.wikimedia.org/wiki/File:${esc(u.includes("/thumb/") ? s.at(-2) : s.at(-1))}" target="_blank" rel="noopener">위키미디어 공용, 저작자와 라이선스 보기</a></p>`; };
document.addEventListener("error", e => { const i = e.target; if (i.tagName !== "IMG" || !i.closest(".pic")) return; if (i.dataset.raw && i.src !== i.dataset.raw) i.src = i.dataset.raw; else i.remove(); }, true);
let picBusy = false;
async function loadPics() {
  if (picBusy || !navigator.onLine) return; picBusy = true;
  for (const p of L) {
    if (photos()[p.id]) continue;
    try {
      const r = await fetch("https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(p.wiki)); if (!r.ok) continue;
      const u = (await r.json()).thumbnail?.source; if (!/^https:\/\/upload\.wikimedia\.org\//.test(u || "")) continue;
      S.set("photos", { ...photos(), [p.id]: u });
      document.querySelectorAll(`[data-pic="${p.id}"] .pic`).forEach(x => x.outerHTML = pic(p));
    } catch { break; }
  }
  picBusy = false;
}

/* ── 위치: 앱이 열려 있을 때만 확인하고, 위치는 기기 밖으로 보내지 않는다 ── */
let pos = null, watch = null, here = null;
const dist = (a, b) => { const k = Math.PI / 180, x = (b.lon - a.lon) * k * Math.cos((a.lat + b.lat) / 2 * k), y = (b.lat - a.lat) * k; return Math.hypot(x, y) * 6371000; };
const distText = m => m < 1000 ? `${Math.round(m / 10) * 10}m` : `${m < 1e4 ? (m / 1000).toFixed(1) : Math.round(m / 1000).toLocaleString()}km`;
const found = () => S.get("found", {});
const mark = id => { const f = found(); if (!f[id]) { f[id] = Date.now(); S.set("found", f); return true; } return false; };
function locate(ask) {
  if (!navigator.geolocation) { if (ask) toast("이 기기에서는 위치를 쓸 수 없어요"); return; }
  if (watch !== null) return;
  watch = navigator.geolocation.watchPosition(g => {
    const first = !pos; pos = { lat: g.coords.latitude, lon: g.coords.longitude, acc: g.coords.accuracy };
    S.set("geo", 1);
    const near = pos.acc > 300 ? null : L.map(p => [p, dist(pos, p)]).filter(([p, d]) => d <= p.r + Math.min(pos.acc, 80)).sort((a, b) => a[1] - b[1])[0]?.[0] || null;
    const changed = near?.id !== here?.id; here = near;
    if (near && mark(near.id)) { if (typing()) toast(`${near.name}에 도착했어요. 명소에서 카드를 열어 보세요`); else { render(); placeSheet(near.id, true); } }
    else if ((first || changed) && !typing()) render();
  }, e => {
    if (e.code === 1) { navigator.geolocation.clearWatch(watch); watch = null; S.set("geo", 0); }
    if (ask && !pos) toast(e.code === 1 ? "위치 권한이 꺼져 있어요. 브라우저 설정에서 켜 주세요" : "위치를 찾지 못했어요. 하늘이 보이는 곳에서 다시 해 보세요");
    ask = false;
  }, { enableHighAccuracy: true, maximumAge: 15000, timeout: 30000 });
}
const card = p => { const got = found()[p.id]; return `<button class="pc${got ? " got" : ""}" data-a="place" data-id="${p.id}" data-pic="${p.id}">${pic(p)}<span class="t">${p.name}<small lang="it">${esc(p.it)}</small></span><span class="f"><span>${got ? "다녀왔어요" : "카드 열기"}</span>${pos ? `<span class="num">${distText(dist(pos, p))}</span>` : ""}</span></button>`; };
function placeSheet(id, arrived) {
  const p = L.find(x => x.id === id); if (!p) return; const got = found()[id];
  sheet(`<div class="pbig" data-pic="${id}">${pic(p)}<button class="x" data-a="close" aria-label="닫기">${icon("x")}</button><div>${arrived ? `<p style="font-weight:600">도착했어요</p>` : ""}<h2>${p.name}</h2><p lang="it">${esc(p.it)}, ${p.cityName}</p></div></div>
  <p class="lead">${p.line}</p><p class="story">${p.story}</p><h2>놓치지 마세요</h2><ul class="look">${p.look.map(x => `<li>${x}</li>`).join("")}</ul><h2>알아두면 좋아요</h2><p>${p.tip}</p>
  <div class="acts"><button class="btn main" data-a="listen" data-id="${id}">${icon("sound")}설명 듣기</button><button class="btn" data-a="stamp" data-id="${id}" aria-pressed="${!!got}">${got ? "다녀왔어요 취소" : "다녀왔어요"}</button></div>${acts({ addr: `${p.it}, ${p.cityIt.split(" e ")[0]}` })}${credit(p)}`);
}

/* ── 환율과 날씨: 받아 온 값을 저장해 두고 연결이 없으면 마지막 값을 쓴다 ── */
const fx = () => S.get("fx", null);
async function loadFx(force) {
  const f = fx();
  if (!force && f && (f.manual || Date.now() - f.at < 6 * 36e5)) return;
  try {
    const j = await (await fetch("https://open.er-api.com/v6/latest/EUR")).json();
    if (!(j.rates?.KRW > 0)) throw 0;
    S.set("fx", { rate: j.rates.KRW, at: Date.now() });
    if (force) toast("환율을 새로 받았어요");
    if (tab() === "money" && !typing()) render();
  } catch { if (force) toast("환율을 받지 못했어요"); }
}
const WX = c => c === 0 ? "맑음" : c <= 2 ? "구름 조금" : c === 3 ? "흐림" : c <= 48 ? "안개" : c <= 57 ? "이슬비" : c <= 67 ? "비" : c <= 77 ? "눈" : c <= 82 ? "소나기" : c <= 86 ? "눈" : "뇌우";
async function loadWx() {
  const c = nowCity(); if (!c) return;
  const w = S.get("wx:" + c.id, null);
  if (w && Date.now() - w.at < 3 * 36e5) return;
  try {
    const j = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=${encodeURIComponent(T.tz)}&forecast_days=7`)).json();
    const d = j.daily;
    S.set("wx:" + c.id, { at: Date.now(), days: d.time.map((t, i) => [t, d.weather_code[i], Math.round(d.temperature_2m_max[i]), Math.round(d.temperature_2m_min[i]), d.precipitation_probability_max[i]]) });
    if (tab() === "home" && !$("sheet").open) render();
  } catch { /* 연결이 없으면 저장된 날씨를 그대로 보여준다 */ }
}
const nowCity = () => { const t = today(); const d = T.days.find(x => x.date >= t) || T.days[0]; return d ? cityOf(d.city) : T.cities[0]; };
const wxHtml = c => {
  const days = (S.get("wx:" + c?.id, null)?.days || []).filter(d => d[0] >= today()).slice(0, 5);
  return days.length ? `<h2>${esc(c.name)} 날씨</h2><div class="wx">${days.map(d => `<div>${C.dow(d[0])}요일<b>${d[2]}° / ${d[3]}°</b>${WX(d[1])}${d[4] != null ? `<br><span class="mute">비 ${d[4]}%</span>` : ""}</div>`).join("")}</div>` : "";
};

/* ── 공통 조각 ── */
const evRow = (e, withDate) => {
  const done = !!S.get("done", {})[e.id];
  return `<li class="row${done ? " done" : ""}"><button class="grow" style="display:flex;gap:14px" data-a="event" data-id="${esc(e.id)}"><span class="time">${esc(e.time || "")}${e.tz === KR ? '<br><span class="small mute">한국</span>' : ""}</span>
  <span class="grow"><h3>${esc(e.title)}</h3>${withDate ? `<p class="small mute">${C.fmt(e.date)} ${C.dow(e.date)}요일</p>` : ""}${e.it ? `<p class="small mute" lang="it">${esc(e.it)}</p>` : ""}${e.note ? `<p class="small mute">${esc(e.note)}</p>` : ""}</span></button>
  <button data-a="done" data-id="${esc(e.id)}" aria-pressed="${done}" aria-label="${esc(e.title)} 완료" style="padding:4px 0 14px 8px"><span class="box">${icon("check")}</span></button></li>`;
};
const tagOf = s => s ? `<span class="tag ${s === "필요" ? "need" : s === "대기" ? "wait" : ""}">${esc(s === "필요" ? "예약 필요" : s)}</span>` : "";
const due = b => {
  if (!b.deadline) return ""; const n = C.gap(today(), b.deadline.date);
  return `<p class="small ${n >= 0 && n <= 7 ? "red" : "mute"}">${esc(b.deadline.label)} ${C.fmt(b.deadline.date)}${n < 0 ? " (지남)" : n === 0 ? " (오늘)" : ` (${n}일 남음)`}</p>`;
};
const link = (name, text, go) => `<li><button class="row" data-a="go" data-to="${go}">${icon(name)}<span class="grow"><h3>${text}</h3></span></button></li>`;
const top = (t, p) => `<header class="top"><h1>${t}</h1>${p ? `<p>${p}</p>` : ""}</header>`;
const onlyHere = `<p class="small mute" style="margin-top:12px">지금은 이 기기에만 저장돼요.</p>`;

/* ── 화면 ── */
const V = {
  home() {
    const t = today(), rome = C.nowIn(T.tz), kr = C.nowIn(KR);
    let big;
    if (!T.start) big = "날짜를 정하는 중이에요";
    else if (t < T.start) big = `출발까지 ${C.gap(kr.date < T.start ? kr.date : T.start, T.start)}일`;
    else if (T.end && t > T.end) big = "잘 다녀왔어요";
    else big = `여행 ${C.gap(T.start, t) + 1}일째`;
    const later = allEvents().filter(e => { const n = C.nowIn(e.tz || T.tz); return e.date + (e.time || "24") >= n.date + n.time && !S.get("done", {})[e.id]; });
    const n = later[0], day = T.days.find(d => d.date === t);
    const urgent = T.bookings.filter(b => b.status !== "확정" || b.deadline).filter(b => b.status !== "확정" || (C.gap(t, b.deadline.date) >= 0 && C.gap(t, b.deadline.date) <= 14))
      .sort((a, b) => (a.deadline?.date || "9") < (b.deadline?.date || "9") ? -1 : 1);
    const steps = [["여행 날짜", T.start && `${C.fmt(T.start)}${T.end ? " – " + C.fmt(T.end) : ""}`], ["함께 가는 사람", members().length && members().join(", ")],
      ["들르는 도시", T.cities.length && T.cities.map(c => c.name).join(", ")], ["항공편", T.bookings.some(b => b.kind === "flight") && "등록됨"], ["숙소", T.bookings.some(b => b.kind === "stay") && "등록됨"], ["날짜별 일정", T.days.length && `${T.days.length}일`]];
    return `<section class="hero"><div class="txt"><div class="clocks num"><span>이탈리아<b>${rome.time}</b></span><span>서울<b>${kr.time}</b></span></div><h1>${esc(T.title)}</h1><p class="big">${big}</p></div>${heroArt()}</section>
    ${n ? `<button class="next" data-a="event" data-id="${esc(n.id)}"><span class="small">다음 일정 · ${n.date === t ? "오늘" : C.fmt(n.date)} ${esc(n.time || "")}${n.tz === KR ? " (한국 시각)" : ""}</span><strong>${esc(n.title)}</strong>${n.it ? `<span lang="it">${esc(n.it)}</span>` : ""}</button>` : ""}
    <div class="wrap">
    ${here ? `<h2>지금 계신 곳</h2><div class="cards" style="grid-template-columns:1fr"><div style="height:230px;display:flex">${card(here).replace('class="pc', 'style="aspect-ratio:auto" class="pc')}</div></div>` : ""}
    ${day ? `<h2>오늘, ${esc(day.title)}</h2><ul>${allEvents().filter(e => e.date === t).map(e => evRow(e)).join("")}</ul>` : ""}
    ${steps.every(s => s[1]) ? "" : `<h2>여행 준비 상황</h2><ul>${steps.map(s => `<li class="row"><span class="grow"><h3>${s[0]}</h3></span><span class="${s[1] ? "" : "mute"}" style="text-align:end">${s[1] ? esc(s[1]) : "정하는 중"}</span></li>`).join("")}</ul>`}
    ${urgent.length ? `<h2>챙겨야 할 예약</h2><ul>${urgent.map(bkRow).join("")}</ul>` : ""}
    ${wxHtml(nowCity())}
    <h2>바로 쓰기</h2><ul>${link("ticket", "예약 현황", "book")}${link("talk", "이탈리아어 대화 카드", "talk")}${link("list", "준비 체크리스트", "check")}${link("phone", "긴급 연락처", "sos")}</ul></div>`;
  },
  days(arg) {
    if (!T.days.length) return top("일정") + `<div class="wrap"><div class="acts"><button class="btn" data-a="go" data-to="book">${icon("ticket")}예약 현황</button></div><div class="empty"><h3>아직 정해진 일정이 없어요</h3><p>날짜와 도시가 정해지면 여기에 하루씩 채워져요.</p></div></div>`;
    const d = T.days.find(x => x.date === arg) || T.days.find(x => x.date === today()) || T.days[0], c = cityOf(d.city);
    const stops = d.events.filter(e => e.addr).map(e => e.addr);
    const route = stops.length > 1 ? "https://www.google.com/maps/dir/?api=1&origin=" + encodeURIComponent(stops[0]) + "&destination=" + encodeURIComponent(stops.at(-1)) + (stops.length > 2 ? "&waypoints=" + encodeURIComponent(stops.slice(1, -1).slice(0, 9).join("|")) : "") : "";
    return `<div class="days">${T.days.map(x => `<button data-a="go" data-to="days/${x.date}"${x === d ? ' aria-current="date"' : ""}>${C.dow(x.date)}<b>${+x.date.slice(8)}</b>${esc(cityOf(x.city)?.name || "")}</button>`).join("")}</div>
    <div class="dayhead"><p class="mute">${T.start ? `${C.gap(T.start, d.date) + 1}일째 · ` : ""}${C.fmt(d.date)}${c ? " · " + esc(c.name) : ""}</p><h2>${esc(d.title)}</h2>${d.note ? `<p style="margin-top:6px">${esc(d.note)}</p>` : ""}
    ${route ? `<div class="acts"><a class="btn main" href="${esc(route)}" target="_blank" rel="noopener">${icon("walk")}하루 동선 지도</a><button class="btn" data-a="go" data-to="book">예약 현황</button></div>` : ""}</div>
    <div class="wrap"><ul>${d.events.map(e => evRow(e)).join("")}</ul></div>`;
  },
  spots() {
    const f = found(), n = L.filter(p => f[p.id]).length, groups = [...new Set(L.map(p => p.city))];
    const mine = T.cities.map(c => c.it), order = groups.sort((a, b) => mine.includes(L.find(p => p.city === b).cityIt) - mine.includes(L.find(p => p.city === a).cityIt));
    const near = pos && L.map(p => [p, dist(pos, p)]).sort((a, b) => a[1] - b[1]).slice(0, 4).filter(x => x[1] < 30000).map(x => x[0]);
    return top("명소", "도착하면 카드가 열리고 이야기를 들려줘요.") + `<div class="wrap"><div class="acts">${watch === null || !pos ? `<button class="btn main" data-a="locate">${icon("walk")}내 위치로 찾기</button>` : ""}</div><p class="mute num" style="margin-top:12px">${L.length}곳 중 ${n}곳을 다녀왔어요.</p>
    ${near ? near.length ? `<h2>내 주변</h2><div class="cards">${near.map(card).join("")}</div>` : `<p class="mute" style="margin-top:14px">30km 안에는 명소 카드가 없어요. 이탈리아에 도착하면 가까운 순서로 보여드릴게요.</p>` : ""}
    ${order.map(g => { const l = L.filter(p => p.city === g), k = l.filter(p => f[p.id]).length; return `<div class="ch"><h2>${l[0].cityName} <span class="mute" lang="it" style="font-weight:400">${l[0].cityIt}</span></h2><span class="small mute num">${k}/${l.length}</span></div><div class="steps">${l.map((_, i) => `<i${i < k ? ' class="on"' : ""}></i>`).join("")}</div><div class="cards">${l.map(card).join("")}</div>`; }).join("")}
    <p class="small mute" style="margin-top:20px">앱을 열어 둔 동안에만 도착을 알 수 있어요. 위치는 이 기기 밖으로 보내지 않아요.</p></div>`;
  },
  book() {
    const names = { flight: "항공", stay: "숙소", train: "기차", car: "렌터카", ticket: "입장권", food: "식당" };
    const ok = T.bookings.filter(b => b.status === "확정").length;
    return top("예약", T.bookings.length ? `${T.bookings.length}건 중 ${ok}건 확정` : "") + `<div class="wrap">${T.bookings.length ? Object.keys(names).map(k => {
      const l = T.bookings.filter(b => b.kind === k); return l.length ? `<h2>${names[k]}</h2><ul>${l.map(bkRow).join("")}</ul>` : "";
    }).join("") : `<div class="empty"><h3>아직 등록된 예약이 없어요</h3><p>항공, 숙소, 기차, 입장권의 상태와 취소 마감일을 여기서 한눈에 볼 수 있어요.</p></div>`}</div>`;
  },
  money() {
    const f = fx(), es = S.get("entries", []), r = C.settle(es), ms = members(), byCat = {};
    es.filter(e => e.type === "expense").forEach(e => byCat[e.cat] = (byCat[e.cat] || 0) + e.krw);
    const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    return top("돈") + `<div class="wrap"><h2>환율 계산</h2><div class="fx"><div><label for="fxE">유로</label><input id="fxE" inputmode="decimal" placeholder="0" autocomplete="off"></div><div><label for="fxK">원</label><input id="fxK" inputmode="numeric" placeholder="0" autocomplete="off"></div></div>
    <p class="small mute num" style="margin-top:8px">${f ? `1유로 = ${f.rate.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}원 · ${f.manual ? "직접 입력" : new Date(f.at).toLocaleString("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }) + "에 받음"}` : "아직 환율을 받지 못했어요. 인터넷에 연결하거나 직접 입력해 주세요."}</p>
    <div class="acts"><button class="btn" data-a="fxload">새로 받기</button><button class="btn" data-a="fxset">직접 입력</button></div>
    <h2>함께 쓴 돈</h2><p class="sum num">${won(r.total)}</p>${r.fund || es.some(e => e.type === "fund") ? `<p class="num ${r.fund < 0 ? "red" : "mute"}">공금 잔액 ${won(r.fund)}</p>` : ""}
    <div class="acts"><button class="btn main" data-a="exp">${icon("plus")}지출 추가</button><button class="btn" data-a="fund">공금 넣기</button></div>
    ${r.moves.length ? `<h2>정산하기</h2><ul>${r.moves.map(m => `<li class="row"><span class="grow"><h3>${esc(m.from)} → ${esc(m.to)}</h3>${m.from === C.FUND ? '<p class="small mute">공금에서 돌려받기</p>' : ""}</span><b class="num">${won(m.krw)}</b></li>`).join("")}</ul><div class="acts"><button class="btn" data-a="copySettle">정산 내용 복사</button></div>` : ""}
    ${cats.length ? `<h2>어디에 썼나</h2>${cats.map(([k, v]) => `<div style="display:flex;justify-content:space-between"><span>${esc(k)}</span><b class="num">${won(v)}</b></div><div class="bar"><i style="width:${v / cats[0][1] * 100}%"></i></div>`).join("")}` : ""}
    ${es.length ? `<h2>내역</h2><ul>${[...es].sort((a, b) => a.date === b.date ? b.at - a.at : a.date < b.date ? 1 : -1).map(e => `<li><button class="row" data-a="entry" data-id="${esc(e.id)}"><span class="grow"><h3>${esc(e.title)}</h3><p class="small mute">${C.fmt(e.date)} · ${esc(e.payer)}${e.type === "fund" ? " 입금" : ` 결제 · ${e.split.length}명`}${e.photo ? " · 영수증" : ""}</p></span><span class="num" style="text-align:end"><b>${won(e.krw)}</b>${e.cur === "EUR" ? `<br><span class="small mute">€${e.amount.toLocaleString("en")}</span>` : ""}</span></button></li>`).join("")}</ul>` : ""}
    ${ms.length ? "" : `<p class="small mute" style="margin-top:14px">함께 가는 사람을 먼저 등록하면 나눠 낼 금액을 계산해요.</p>`}${onlyHere}</div>`;
  },
  more() {
    return top("더보기") + `<div class="wrap"><ul style="margin-top:8px">${link("money", "돈: 환율, 지출, 정산", "money")}${link("search", "전체 검색", "search")}${link("talk", "이탈리아어 대화 카드", "talk")}${link("list", "준비 체크리스트", "check")}${link("vote", "가족 투표", "vote")}${link("info", "현지 정보", "tips")}${link("phone", "긴급 연락처", "sos")}${link("home", "함께 가는 사람", "people")}${link("save", "백업과 복원", "data")}</ul></div>`;
  },
  search() {
    return top("검색") + `<div class="wrap"><label for="q">명소, 일정, 예약, 대화 카드에서 찾기</label><input id="q" type="search" autocomplete="off" placeholder="예: 피렌체, 계산서"><ul id="hits"></ul></div>`;
  },
  talk() {
    return top("대화 카드", "누르면 크게 보여주거나 소리로 들려줄 수 있어요.") + `<div class="wrap">${G.phrases.map(([g, l], i) => `<h2>${g}</h2><ul>${l.map((p, j) => phRow(p, i, j)).join("")}</ul>`).join("")}</div>`;
  },
  check() {
    const c = S.get("checks", {}), all = G.checklist.flatMap(g => g[1]), n = all.filter(x => c[x[0]]).length;
    return top("체크리스트", `${all.length}개 중 ${n}개 완료`) + `<div class="wrap"><div class="bar" style="margin-top:20px"><i style="width:${n / all.length * 100}%"></i></div>${G.checklist.map(([g, l]) => `<h2>${g}</h2><ul>${l.map(x => `<li><button class="row" role="checkbox" aria-checked="${!!c[x[0]]}" data-a="chk" data-id="${x[0]}"><span class="box">${icon("check")}</span><span class="grow"><h3>${x[1]}</h3>${x[2] ? `<p class="small mute">${x[2]}</p>` : ""}</span></button></li>`).join("")}</ul>`).join("")}${onlyHere}</div>`;
  },
  vote() {
    const ms = members(), me = S.get("me", ""), v = S.get("votes", {});
    return top("가족 투표") + `<div class="wrap">${!T.votes.length ? `<div class="empty"><h3>아직 투표할 것이 없어요</h3><p>식당이나 코스 후보가 생기면 여기서 함께 골라요.</p></div>` : !ms.length ? `<div class="empty"><h3>누가 투표하나요?</h3><p>함께 가는 사람을 먼저 등록해 주세요.</p><div class="acts"><button class="btn main" data-a="go" data-to="people">사람 등록</button></div></div>` :
      `<h2>지금 고르는 사람</h2><div class="seg">${ms.map(m => `<button data-a="me" data-id="${esc(m)}" aria-pressed="${m === me}">${esc(m)}</button>`).join("")}</div>${T.votes.map(q => `<h2>${esc(q.q)}</h2>${q.note ? `<p class="mute">${esc(q.note)}</p>` : ""}<ul>${q.choices.map(o => { const who = ms.filter(m => v[q.id]?.[m] === o.id); return `<li><button class="row" aria-pressed="${!!me && v[q.id]?.[me] === o.id}" data-a="vote" data-id="${esc(q.id)}" data-c="${esc(o.id)}"><span class="box">${icon("check")}</span><span class="grow"><h3>${esc(o.title)}</h3>${o.note ? `<p class="small mute">${esc(o.note)}</p>` : ""}${who.length ? `<p class="small">${esc(who.join(", "))}</p>` : ""}</span><b class="num">${who.length}표</b></button></li>`; }).join("")}</ul>`).join("")}<p class="small mute" style="margin-top:12px">지금은 이 기기에만 저장돼요. 한 폰을 돌려 가며 골라 주세요.</p>`}</div>`;
  },
  tips() {
    return top("현지 정보") + `<div class="wrap"><ul style="margin-top:8px">${G.tips.map(t => `<li class="row"><span class="grow"><h3>${t[0]}</h3><p>${t[1]}</p></span></li>`).join("")}</ul><h2>있으면 편한 앱</h2><ul>${G.apps.map(a => `<li class="row"><span class="grow"><h3><a href="${a[2]}" target="_blank" rel="noopener">${a[0]}</a></h3></span><span class="mute">${a[1]}</span></li>`).join("")}</ul></div>`;
  },
  sos() {
    return top("긴급 연락처", "이탈리아 어디서나 112로 전화하세요.") + `<div class="wrap"><ul style="margin-top:8px">${G.sos.map(s => `<li class="row"><span class="grow"><h3>${s[0]}</h3><p class="small mute">${s[2]}</p></span><a class="btn main num" href="tel:${s[1]}" aria-label="${s[0]} 전화">${icon("phone")}${s[1] === "112" ? "112" : "전화"}</a></li>`).join("")}</ul><p class="small mute" style="margin-top:14px">대사관 번호는 바뀔 수 있어요. 출발 전에 <a href="${G.embassyUrl}" target="_blank" rel="noopener">대사관 홈페이지</a>에서 확인하세요.</p><h2>이럴 때는</h2><ul><li class="row"><span class="grow"><h3>여권을 잃어버렸을 때</h3><p>가까운 경찰서에서 분실 신고서(denuncia)를 받고 대사관에 연락하세요.</p></span></li><li class="row"><span class="grow"><h3>카드를 잃어버렸을 때</h3><p>카드사 앱에서 바로 사용을 정지하세요.</p></span></li><li class="row"><span class="grow"><h3>아플 때</h3><p>가벼운 증상은 초록색 십자가 간판의 약국(farmacia)에서 먼저 상담할 수 있어요.</p></span></li></ul></div>`;
  },
  people() {
    const fixed = T.members.length, ms = members();
    return top("함께 가는 사람") + `<div class="wrap">${ms.length ? `<ul style="margin-top:8px">${ms.map(m => `<li class="row"><span class="grow"><h3>${esc(m)}</h3></span>${fixed ? "" : `<button class="btn" data-a="delMember" data-id="${esc(m)}">빼기</button>`}</li>`).join("")}</ul>` : ""}${fixed ? "" : `<form data-f="member"><label for="mName">이름 또는 호칭</label><input id="mName" required maxlength="12" autocomplete="off" placeholder="예: 엄마"><div class="acts"><button class="btn main">추가</button></div></form>${onlyHere}`}</div>`;
  },
  data() {
    return top("백업과 복원") + `<div class="wrap"><p style="margin-top:22px">완료 표시, 메모, 예약번호, 투표, 지출 내역이 이 기기에 저장돼 있어요. 폰을 바꾸기 전에 백업 파일을 받아 두세요. 영수증 사진은 백업에 들어가지 않아요.</p><div class="acts"><button class="btn main" data-a="backup">백업 파일 받기</button><button class="btn" data-a="restore">백업에서 복원</button></div><input type="file" id="file" accept="application/json,.json" hidden><p class="small mute" style="margin-top:14px">백업 파일에는 직접 적은 예약번호도 들어 있으니 보낼 때 주의하세요.</p></div>`;
  }
};
const bkRow = b => `<li><button class="row" data-a="booking" data-id="${esc(b.id)}">${icon(kindIcon(b.kind))}<span class="grow"><h3>${esc(b.title)}</h3>${b.when ? `<p class="small mute">${esc(b.when)}</p>` : ""}${due(b)}</span>${tagOf(b.status)}</button></li>`;
const phRow = (p, i, j) => `<li><button class="row" data-a="say" data-id="${i}.${j}"><span class="grow"><p class="it" lang="it">${p[0]}</p><p>${p[2]}</p><p class="small mute">${p[1]}</p></span></button></li>`;

/* ── 시트 ── */
const sheet = h => { $("sheetBody").innerHTML = h; if (!$("sheet").open) $("sheet").showModal(); $("sheet").scrollTop = 0; };
const shead = (t, sub) => `<div class="shead"><div>${sub ? `<p class="mute">${sub}</p>` : ""}<h2>${t}</h2></div><button class="x" data-a="close" aria-label="닫기">${icon("x")}</button></div>`;
const acts = e => {
  const q = place(e), city = e.day && cityOf(e.day.city)?.it, full = q + (city && !q.includes(city) ? ", " + city : "");
  return `<div class="acts">${q ? `<a class="btn main" href="${esc(maps(full))}" target="_blank" rel="noopener">${icon("walk")}구글 지도</a><a class="btn" href="https://maps.apple.com/?q=${encodeURIComponent(full)}" target="_blank" rel="noopener">애플 지도</a><button class="btn" data-a="driver" data-q="${esc(q)}" data-n="${esc(e.it || "")}">기사님께 보여주기</button><button class="btn" data-a="copy" data-q="${esc(q)}">주소 복사</button>` : ""}
  ${e.phone ? `<a class="btn" href="tel:${esc(e.phone)}">${icon("phone")}전화</a>` : ""}${/^https:\/\//.test(e.url || "") ? `<a class="btn" href="${esc(e.url)}" target="_blank" rel="noopener">홈페이지</a>` : ""}</div>`;
};
function eventSheet(id) {
  const e = allEvents().find(x => x.id === id); if (!e) return;
  sheet(shead(esc(e.title), `${C.fmt(e.date)} ${esc(e.time || "")}${e.tz === KR ? " (한국 시각)" : ""}`) + `${e.it ? `<p lang="it">${esc(e.it)}</p>` : ""}${e.addr ? `<p class="mute" lang="it">${esc(e.addr)}</p>` : ""}${e.note ? `<p style="margin-top:12px">${esc(e.note)}</p>` : ""}${L.some(p => p.id === e.place) ? `<div class="acts"><button class="btn main" data-a="place" data-id="${esc(e.place)}">${icon("sight")}명소 카드 보기</button></div>` : ""}${acts(e)}
  <label for="note">메모</label><textarea id="note" data-k="notes" data-id="${esc(e.id)}" placeholder="이 기기에만 저장돼요">${esc(S.get("notes", {})[e.id])}</textarea>`);
}
function bookSheet(id) {
  const b = T.bookings.find(x => x.id === id); if (!b) return;
  sheet(shead(esc(b.title), esc(b.when || "")) + `<p style="margin-top:8px">${tagOf(b.status)}</p>${due(b)}${b.detail ? `<p style="margin-top:12px">${esc(b.detail)}</p>` : ""}${b.addr ? `<p class="mute" lang="it" style="margin-top:8px">${esc(b.addr)}</p>` : ""}${acts(b)}
  <label for="ref">예약번호와 메모</label><textarea id="ref" data-k="refs" data-id="${esc(b.id)}" placeholder="이 기기에만 저장돼요">${esc(S.get("refs", {})[b.id])}</textarea><p class="small mute">인터넷에 올라가지 않고 이 기기에만 남아요.</p>`);
}
const itVoice = () => window.speechSynthesis?.getVoices().find(v => v.lang.replace("_", "-").startsWith("it"));
function speak(t, lang = "it-IT") {
  if (!("speechSynthesis" in window)) return toast("이 기기에서는 소리를 낼 수 없어요");
  const u = new SpeechSynthesisUtterance(t); u.lang = lang; if (lang === "it-IT") { u.rate = .85; const v = itVoice(); if (v) u.voice = v; }
  u.onerror = e => { if (e.error !== "canceled" && e.error !== "interrupted") toast("소리를 내지 못했어요"); };
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}
const localDay = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-"); };
const CATS = ["식비", "교통", "숙소", "입장권", "쇼핑", "기타"];
function moneySheet(fund) {
  const ms = members();
  if (!ms.length) { toast("함께 가는 사람을 먼저 등록해 주세요"); location.hash = "people"; return; }
  const opts = l => l.map(m => `<option>${esc(m)}</option>`).join("");
  sheet(shead(fund ? "공금 넣기" : "지출 추가") + `<form data-f="${fund ? "fund" : "exp"}">
  <label for="eA">금액</label><div class="fx" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr)"><input id="eA" inputmode="decimal" required autocomplete="off" placeholder="0"><select id="eC" aria-label="통화"><option value="EUR">유로</option><option value="KRW">원</option></select></div>
  ${fund ? "" : `<label for="eT">내용</label><input id="eT" required maxlength="60" autocomplete="off" placeholder="예: 점심"><label for="eK">분류</label><select id="eK">${opts(CATS)}</select>`}
  <label for="eP">${fund ? "넣은 사람" : "결제한 사람"}</label><select id="eP">${opts(fund ? ms : [...ms, C.FUND])}</select>
  <label for="eD">날짜</label><input id="eD" type="date" required value="${localDay()}">
  ${fund ? "" : `<label id="sl">나눠 낼 사람</label><div class="seg" role="group" aria-labelledby="sl">${ms.map(m => `<button type="button" data-a="split" data-id="${esc(m)}" aria-pressed="true">${esc(m)}</button>`).join("")}</div><label for="eF">영수증 사진 (선택)</label><input type="file" id="eF" accept="image/*">`}
  <div class="acts"><button class="btn main wide">저장</button></div></form>`);
}
async function shrink(file) {
  const b = await createImageBitmap(file), k = Math.min(1, 1400 / Math.max(b.width, b.height)), c = document.createElement("canvas");
  c.width = b.width * k; c.height = b.height * k; c.getContext("2d").drawImage(b, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob(x => x ? ok(x) : no(new Error("사진 변환 실패")), "image/jpeg", .75));
}
async function saveMoney(form, fund) {
  const amount = +$("eA").value.replace(/,/g, ""), cur = $("eC").value, rate = fx()?.rate;
  if (!(amount > 0)) return toast("금액을 숫자로 적어 주세요");
  const krw = C.toKrw(amount, cur, rate);
  if (krw === null) return toast("환율이 없어요. 돈 화면에서 환율을 먼저 입력해 주세요");
  const split = [...form.querySelectorAll('[data-a=split][aria-pressed=true]')].map(b => b.dataset.id);
  if (!fund && !split.length) return toast("나눠 낼 사람을 골라 주세요");
  const e = { id: uid(), at: Date.now(), type: fund ? "fund" : "expense", amount, cur, krw, rate: cur === "EUR" ? rate : null, payer: $("eP").value, date: $("eD").value, title: fund ? "공금 입금" : $("eT").value.trim(), cat: fund ? "" : $("eK").value, split };
  const file = !fund && $("eF").files[0]; let photoFail = false;
  if (file) { form.querySelector(".wide").disabled = true; try { await P.put(e.id, await shrink(file)); e.photo = true; } catch { photoFail = true; } }
  if (!S.set("entries", [...S.get("entries", []), e])) { const b = form.querySelector(".wide"); b.disabled = false; return; }
  $("sheet").close(); render(); toast(photoFail ? "내역은 저장했지만 사진은 저장하지 못했어요" : "저장했어요");
}
async function entrySheet(id) {
  const e = S.get("entries", []).find(x => x.id === id); if (!e) return;
  sheet(shead(esc(e.title), C.fmt(e.date)) + `<p class="sum num" style="margin-top:12px">${won(e.krw)}</p>${e.cur === "EUR" ? `<p class="mute num">€${e.amount.toLocaleString("en")} · 1유로 ${won(e.rate)}</p>` : ""}<p style="margin-top:12px">${esc(e.payer)}${e.type === "fund" ? " 입금" : " 결제"}</p>${e.split.length ? `<p>${esc(e.split.join(", "))} 나눠 내기</p>` : ""}<div id="ph"></div><div class="acts"><button class="btn" data-a="delEntry" data-id="${esc(id)}">이 내역 삭제</button></div>`);
  if (e.photo) try { const b = await P.get(id); if (b && $("ph")) { const im = new Image(); im.className = "photo"; im.alt = "영수증"; im.src = URL.createObjectURL(b); im.onload = () => URL.revokeObjectURL(im.src); $("ph").append(im); } } catch { toast("영수증 사진을 열지 못했어요"); }
}
function backup() {
  const data = {}; KEYS.forEach(k => { const v = S.get(k, null); if (v !== null) data[k] = v; });
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ trip: T.id, version: 1, data })], { type: "application/json" }));
  a.download = `${T.id}-backup-${localDay()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
}
async function restore(file) {
  try {
    const j = JSON.parse(await file.text()); if (j.trip !== T.id || !j.data) throw 0;
    if (j.data.entries && !(Array.isArray(j.data.entries) && j.data.entries.every(e => Number.isFinite(e.krw) && Array.isArray(e.split) && e.date))) throw 0;
    if (!confirm("이 기기의 내용을 백업 파일의 내용으로 바꿀까요?")) return;
    KEYS.forEach(k => k in j.data && S.set(k, j.data[k])); render(); toast("복원했어요");
  } catch { toast("이 앱의 백업 파일이 아니에요"); }
}
function search(q) {
  q = q.trim().toLowerCase(); const has = (...a) => a.some(x => String(x || "").toLowerCase().includes(q));
  $("hits").innerHTML = !q ? "" : (L.filter(p => has(p.name, p.it, p.cityName, p.cityIt, p.line, p.story, ...p.look)).map(p => `<li><button class="row" data-a="place" data-id="${p.id}">${icon("sight")}<span class="grow"><h3>${p.name}</h3><p class="small mute">${p.line}</p></span></button></li>`).join("") + allEvents().filter(e => has(e.title, e.it, e.addr, e.note, e.day.title, cityOf(e.day.city)?.name)).map(e => evRow(e, true)).join("")
    + T.bookings.filter(b => has(b.title, b.when, b.detail, b.addr)).map(bkRow).join("")
    + G.phrases.flatMap(([, l], i) => l.map((p, j) => has(...p) ? phRow(p, i, j) : "")).join("")
    + G.tips.filter(t => has(...t)).map(t => `<li class="row"><span class="grow"><h3>${t[0]}</h3><p>${t[1]}</p></span></li>`).join("")) || `<li class="row mute">찾은 내용이 없어요.</li>`;
}

/* ── 동작 ── */
let tt; function toast(m) { const t = $("toast"); ($("sheet").open ? $("sheet") : document.body).append(t); t.textContent = m; t.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), 2600); }
async function copy(s) { try { await navigator.clipboard.writeText(s); toast("복사했어요"); } catch { toast("복사하지 못했어요"); } }
const flip = (k, id) => { const o = S.get(k, {}); o[id] ? delete o[id] : o[id] = 1; S.set(k, o); render(); };
const A = {
  go: d => { location.hash = d.to; }, close: () => $("sheet").close(), event: d => eventSheet(d.id), booking: d => bookSheet(d.id), entry: d => entrySheet(d.id),
  done: d => flip("done", d.id), chk: d => flip("checks", d.id), copy: d => copy(d.q),
  driver: d => sheet(shead("기사님께 보여주기") + `<div class="show" lang="it">${esc(d.n && d.n !== d.q ? d.n + ", " : "")}${esc(d.q)}<small>Mi porti a questo indirizzo, per favore.</small></div>`),
  say: d => { const [i, j] = d.id.split("."), p = G.phrases[i][1][j]; sheet(shead("보여주기") + `<div class="show" lang="it">${p[0]}<small lang="ko">${p[2]}<br>${p[1]}</small></div><div class="acts"><button class="btn main" data-a="speak" data-q="${esc(p[0])}">${icon("sound")}소리로 듣기</button></div>`); },
  place: d => placeSheet(d.id), locate: () => { toast("위치를 찾고 있어요"); locate(true); },
  listen: (d, el) => { const p = L.find(x => x.id === d.id); if (window.speechSynthesis?.speaking) { speechSynthesis.cancel(); el.lastChild.textContent = "설명 듣기"; } else { speak(`${p.name}. ${p.line}. ${p.story}`, "ko-KR"); if (window.speechSynthesis) el.lastChild.textContent = "그만 듣기"; } },
  stamp: d => { if (!mark(d.id)) { const f = found(); delete f[d.id]; S.set("found", f); } render(); placeSheet(d.id); },
  speak: d => speak(d.q), exp: () => moneySheet(false), fund: () => moneySheet(true), fxload: () => loadFx(true),
  split: (d, el) => el.setAttribute("aria-pressed", el.getAttribute("aria-pressed") !== "true"),
  fxset: () => sheet(shead("환율 직접 입력") + `<form data-f="rate"><label for="rv">1유로는 몇 원인가요?</label><input id="rv" inputmode="decimal" required value="${fx()?.rate ?? ""}"><div class="acts"><button class="btn main wide">저장</button></div></form>`),
  copySettle: () => copy(C.settle(S.get("entries", [])).moves.map(m => `${m.from} → ${m.to} ${won(m.krw)}`).join("\n")),
  delEntry: async d => { if (!confirm("이 내역을 삭제할까요?")) return; S.set("entries", S.get("entries", []).filter(e => e.id !== d.id)); P.del(d.id).catch(() => {}); $("sheet").close(); render(); },
  me: d => { S.set("me", d.id); render(); },
  vote: d => { const me = S.get("me", ""); if (!members().includes(me)) return toast("고르는 사람을 먼저 눌러 주세요"); const v = S.get("votes", {}); v[d.id] = v[d.id] || {}; v[d.id][me] === d.c ? delete v[d.id][me] : v[d.id][me] = d.c; S.set("votes", v); render(); },
  delMember: d => { if (S.get("entries", []).some(e => e.payer === d.id || e.split.includes(d.id))) return toast("지출 내역에 있는 사람은 뺄 수 없어요"); S.set("members", members().filter(m => m !== d.id)); render(); },
  backup, restore: () => $("file").click()
};
const F = {
  exp: f => saveMoney(f, false), fund: f => saveMoney(f, true),
  rate: () => { const r = +$("rv").value.replace(/,/g, ""); if (!(r > 0)) return toast("환율을 숫자로 적어 주세요"); S.set("fx", { rate: r, at: Date.now(), manual: true }); $("sheet").close(); render(); },
  member: () => { const n = $("mName").value.trim(); if (!n) return; if (n === C.FUND || members().includes(n)) return toast("다른 이름을 써 주세요"); S.set("members", [...members(), n]); render(); $("mName").focus(); }
};
document.addEventListener("click", e => { if (e.target === $("sheet")) return $("sheet").close(); const b = e.target.closest("[data-a]"); if (b) A[b.dataset.a]?.(b.dataset, b); });
document.addEventListener("submit", e => { e.preventDefault(); F[e.target.dataset.f]?.(e.target); });
document.addEventListener("input", e => {
  const t = e.target, r = fx()?.rate, n = +t.value?.replace?.(/,/g, "");
  if (t.dataset.k) { const o = S.get(t.dataset.k, {}); t.value ? o[t.dataset.id] = t.value : delete o[t.dataset.id]; S.set(t.dataset.k, o); }
  else if (t.id === "q") search(t.value);
  else if (t.id === "fxE") $("fxK").value = r && t.value && n >= 0 ? Math.round(n * r).toLocaleString("ko-KR") : "";
  else if (t.id === "fxK") $("fxE").value = r && t.value && n >= 0 ? (n / r).toFixed(2) : "";
});
document.addEventListener("change", e => { if (e.target.id === "file" && e.target.files[0]) { restore(e.target.files[0]); e.target.value = ""; } });
/* 화면이 다시 그려져도 스크롤과 초점이 유지되게 한다 */
const typing = () => $("sheet").open || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
const parts = () => { const [v, a] = decodeURIComponent(location.hash.slice(1)).split("/"); return [Object.hasOwn(V, v) ? v : "home", a]; };
const tab = () => parts()[0];
const TABS = [["home", "home", "오늘"], ["days", "cal", "일정"], ["spots", "sight", "명소"], ["money", "money", "돈"], ["more", "more", "더보기"]];
function render() {
  const [v, a] = parts(), f = document.activeElement?.dataset, sel = f?.a && $("app").contains(document.activeElement) ? `[data-a="${f.a}"]${f.id ? `[data-id="${CSS.escape(f.id)}"]` : ""}${f.c ? `[data-c="${CSS.escape(f.c)}"]` : ""}` : "";
  $("app").innerHTML = V[v](a);
  const cur = TABS.some(t => t[0] === v) ? v : "more";
  $("tabs").innerHTML = TABS.map(t => `<button data-a="go" data-to="${t[0]}"${t[0] === cur ? ' aria-current="page"' : ""}>${icon(t[1])}${t[2]}</button>`).join("");
  if (sel) $("app").querySelector(sel)?.focus({ preventScroll: true });
}
function bar() { const m = [!navigator.onLine && "오프라인이에요. 저장된 내용을 보여주고 있어요.", T.demo && "예시 화면이에요. 실제 계획이 아니에요."].filter(Boolean); $("bar").textContent = m.join(" "); $("bar").hidden = !m.length; }
addEventListener("hashchange", () => { $("sheet").close(); render(); scrollTo(0, 0); $("app").querySelector(".days [aria-current]")?.scrollIntoView({ inline: "center", block: "nearest" }); });
addEventListener("online", () => { bar(); loadFx(); loadWx(); loadPics(); }); addEventListener("offline", bar);
const tick = () => { if (tab() === "home" && !typing()) render(); };
setInterval(tick, 30000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { tick(); loadFx(); loadWx(); } });
$("sheet").addEventListener("close", () => window.speechSynthesis?.cancel());
bar(); render(); loadFx(); loadWx(); loadPics(); if (S.get("geo", 0)) locate(false);
if ("serviceWorker" in navigator && /^http/.test(location.protocol)) navigator.serviceWorker.register("italy_2027_sw.js", { scope: "./italy_2027" }).catch(() => {});
})();
