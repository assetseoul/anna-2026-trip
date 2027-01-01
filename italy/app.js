(() => {
"use strict";
const T = window.TRIP, G = window.GUIDE, C = window.CORE, PH = window.PHOTOS;
// 숙소와 이어진 카드(숙소 안 식당, 장 볼 곳)는 묵는 곳이 드러나므로 trip.json 에만 있다
for (const x of T.places || []) { const c = window.TODO.find(k => k.city === x.city); if (c) window.TODO.push({ ...x, cityName: c.cityName, cityIt: c.cityIt, off: x.off || (x.hours || []).flatMap((h, i) => h ? [] : [i]) }); }
const POOL = [...window.PLACES, ...window.TODO], L = POOL.filter(p => p.r); // POOL은 명소 카드 전부, L은 그 가운데 도착을 알 수 있는 곳
for (const x of POOL) if (!x.lat && window.GEO?.[x.id]) [x.lat, x.lon] = window.GEO[x.id];
for (const [id, v] of Object.entries(T.cards || {})) Object.assign(POOL.find(x => x.id === id) || {}, v); // 가족에게만 보이는 카드 내용
const DONE = "예약 완료", STS = ["미예약", "예약 예정", DONE, "취소"];
T.bookings.forEach(b => { b.status = { 확정: DONE, 필요: STS[0], 대기: STS[1] }[b.status] || b.status; });
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const KR = "Asia/Seoul";
const TZ = { [KR]: "한국", "Asia/Tokyo": "일본" };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

let eye = null; // 찜과 고른 곳을 모아 둔 것. 무엇이든 저장하면 다시 만든다
/* ── 저장: 기기에 먼저 저장하고, 가족 공유가 연결돼 있으면 바뀐 칸만 보낸다 ── */
const S = {
  key: k => `${T.id}:${k}`,
  get(k, d) { try { const v = localStorage.getItem(S.key(k)); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { if (SYNC.includes(k) && S.get("code", "")) queue(k, v); return S.raw(k, v); },
  raw(k, v) { eye = null; try { localStorage.setItem(S.key(k), JSON.stringify(v)); return true; } catch { toast("저장 공간이 부족해 저장하지 못했어요"); return false; } }
};
const SYNC = ["done", "notes", "votes", "polls", "wish", "pick", "fix", "book"]; // done은 예전 완료 표시. 화면에서는 쓰지 않는다
const KEYS = ["done", "notes", "refs", "checks", "votes", "polls", "wish", "pick", "fix", "book", "members", "me", "found"];
/* 앨범 사진은 용량이 커서 IndexedDB에 둔다. O에는 아직 올리지 못한 원본만 잠깐 둔다 */
const DB = (name, st) => {
  const open = () => new Promise((ok, no) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(st); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  const run = async (mode, f) => {
    const db = await open();
    return new Promise((ok, no) => {
      const t = db.transaction(st, mode), q = f(t.objectStore(st));
      t.oncomplete = () => { db.close(); ok(q.result); }; t.onerror = t.onabort = () => { db.close(); no(t.error); };
    });
  };
  return { all: () => run("readonly", s => s.getAll()), get: k => run("readonly", s => s.get(k)), put: v => run("readwrite", s => s.put(v, v.id)), del: k => run("readwrite", s => s.delete(k)) };
};
const P = DB("italy-album", "p"), O = DB("italy-originals", "o");

/* 사람 이름은 어디서나 가나다 순으로 보여준다 */
const ganada = (a, b) => a.localeCompare(b, "ko");
T.members.sort(ganada);
T.days.forEach(d => d.events.forEach(e => e.who?.sort(ganada)));
T.bookings.forEach(b => { b.tickets?.sort((x, y) => ganada(x.who, y.who)); (b.flight || b.train)?.seats.sort((x, y) => ganada(x[0], y[0])); });
const members = () => T.members.length ? T.members : S.get("members", []).sort(ganada);
const EV = T.days.flatMap(d => d.events.map(e => ({ ...e, date: d.date, day: d, at: C.at(d.date, e.time || "23:59", e.tz || T.tz) })).sort((a, b) => a.at - b.at)); // at은 시차를 셈한 실제 순서
const allEvents = () => EV;
const forMe = e => !e.who || !members().includes(S.get("me", "")) || e.who.includes(S.get("me", "")); // 이름을 고르지 않았으면 가족 모두의 일정
/* 예약: 가족이 앱에서 고친 상태와 숙소 정보(book/<예약 id>)를 덧씌운다 */
const books = () => T.bookings.map(b => { let v = {}; try { v = JSON.parse(S.get("book", {})[b.id] || "{}"); } catch { /* 읽을 수 없으면 원래 값 */ } return { ...b, ...(STS.includes(v.status) ? { status: v.status } : {}), ...(b.kind === "stay" ? Object.fromEntries(["name", "addr", "phone"].map(k => [k, String(v[k] ?? b[k] ?? "")])) : {}) }; });
const tally = l => { const n = l.filter(b => b.status !== "취소"), ok = n.filter(b => b.status === DONE).length; return n.length ? `${n.length}건 중 ${ok}건 예약 완료` : ""; };
const stays = () => books().filter(b => b.kind === "stay" && b.status !== "취소");
const stayOn = date => stays().find(b => b.from <= date && date < b.to && !(b.out?.[date] || []).includes(S.get("me", "")));
const cityLabel = d => d.city ? `${esc(cityOf(d.city)?.name || "")}${d.to ? ` → ${esc(cityOf(d.to).name)}` : ""}` : "";
const strip = (x, i) => x.city && x.city !== (T.days[i - 1]?.to || T.days[i - 1]?.city) ? d2(x) : ""; // 날짜 줄에는 도시가 바뀌는 날에만 이름을 적는다
const d2 = x => esc(cityOf(x.city)?.name || "") + (x.to ? `<br>→ ${esc(cityOf(x.to).name)}` : "");
const cityOf = id => T.cities.find(c => c.id === id);
const today = () => C.nowIn(T.tz).date;
const maps = q => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q);
const place = e => e.addr || e.it || "";

/* ── 아이콘 ── */
const I = { wine: "M7.500 3.500h9l.6 5.500a5.100 5.100 0 0 1-10.200 0zM7 9.300h10M12 14.500v6M8.500 20.500h7", mark: "M6.500 4h11v16.500L12 16.300 6.500 20.500zM12 13s-2.900-1.700-2.900-3.700a1.600 1.600 0 0 1 2.900-.9 1.600 1.600 0 0 1 2.900.9C14.900 11.300 12 13 12 13z", yum: "M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17M8.800 9.500v.8M15.200 9.500v.8M7.800 13.500c2.400 1.700 6 1.700 8.400 0M12.200 14.700v1.500a1.700 1.700 0 0 0 3.300 0v-2.100",
  thumb: "M4 11h3.500v9H4zM7.500 11l3.700-7.200c1.700 0 2.600 1.100 2.300 2.700L12.900 9.500h5a2 2 0 0 1 2 2.400l-1.300 6.400a2.200 2.200 0 0 1-2.200 1.700H7.500", glass: "M6.500 3.500h11M6.500 20.500h11M8 3.500v3.200c0 2.300 4 3.600 4 5.300s-4 3-4 5.300v3.200M16 3.500v3.200c0 2.300-4 3.600-4 5.300s4 3 4 5.300v3.200M10 17.800h4",
  flame: "M12 3c.6 3.200 5.800 5.600 5.800 11A5.800 5.800 0 0 1 12 20.500 5.800 5.800 0 0 1 6.200 14c0-2.300 1.200-3.900 2.400-5.100.3 1.500 1 2.400 1.900 2.800C10.200 8.500 10.700 5.300 12 3z", heart: "M12 20s-7.500-4.600-7.500-10A4.300 4.300 0 0 1 12 7.300 4.300 4.300 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10z", chef: "M7 20h10M7 16.500V20h10v-3.500M7 16.500a4.200 4.200 0 0 1-.6-8.300A5.800 5.800 0 0 1 17.600 8.200a4.200 4.200 0 0 1-.6 8.300z", play: "M8 5l11 7-11 7z", cafe: "M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M9 3v3M12.500 3v3",
  home: "M4 11 12 4l8 7v9h-5v-6H9v6H4z", cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4", ticket: "M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM14 7v10",
  album: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9v0", euro: "M18 6a7 7 0 1 0 0 12M4 10h10M4 14h9", people: "M9 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6M3 20c0-4 3-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M18 14c2 1 3 3 3 6", pin: "M12 21c4-5 6-8 6-11a6 6 0 0 0-12 0c0 3 2 6 6 11M12 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4", arrow: "M5 12h14M13 6l6 6-6 6", trash: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13", more: "M5 6h14M5 12h14M5 18h14",
  flight: "M21 4 3 11l6 3 3 6zM9 14l5-4", train: "M7 4h10v12H7zM7 10h10M9 13v0M15 13v0M8 20l2-4M16 20l-2-4", car: "M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2M17 16v2",
  stay: "M3 19V6M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-7v6M7 11v0", food: "M7 4v16M4 4v5a3 3 0 0 0 6 0V4M17 20V4c-3 2-3 7 0 9",
  sight: "M4 20h16M5 9h14L12 4zM7 9v11M12 9v11M17 9v11", shop: "M5 8h14l1 12H4zM9 8a3 3 0 0 1 6 0", gift: "M4 9h16v4H4zM6 13h12v7H6zM12 9v11M12 9c-5 0-5-5-2-5 1.5 0 2 2 2 5 0-3 .5-5 2-5 3 0 3 5-2 5", walk: "M12 21c4-5 6-8 6-11a6 6 0 0 0-12 0c0 3 2 6 6 11M12 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4",
  rest: "M19 14A8 8 0 1 1 10 5a7 7 0 0 0 9 9", check: "M5 12l5 5L19 7", x: "M6 6l12 12M18 6 6 18", talk: "M4 5h16v11H10l-5 4v-4H4z", phone: "M6 3h4l1 5-2 2a12 12 0 0 0 5 5l2-2 5 1v4c-8 2-17-7-15-15",
  list: "M4 6l2 2 3-4M4 14l2 2 3-4M12 7h8M12 15h8", info: "M12 11v6M12 7v0M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18", search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5", vote: "M4 20h16M6 16V9h4v7M14 16V4h4v12", star: "M12 4l2.4 5.2 5.6.6-4.2 3.8 1.2 5.6L12 16.4 7 19.2l1.2-5.6L4 9.8l5.6-.6z", save: "M12 4v11M7 11l5 5 5-5M4 20h16", plus: "M12 5v14M5 12h14", see: "M2.5 12C5 7.5 8.3 5.5 12 5.5s7 2 9.5 6.5c-2.5 4.5-5.8 6.5-9.5 6.5S5 16.5 2.5 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6", foot: "M13 3.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3M12 9l-1.5 5.5 3.5 3V21M10.5 14.5 7.5 21M12 9l-3.5 2-1 3M12 9l3 3 3 .5", bulb: "M9.5 17.5h5M10.5 20.5h3M12 3.5a6 6 0 0 0-3.5 10.9c.7.5 1 1.3 1 2.1v1h5v-1c0-.8.3-1.6 1-2.1A6 6 0 0 0 12 3.5", route: "M6 16a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M18 3a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M8.5 18.5H15a3.5 3.5 0 0 0 0-7H9a3 3 0 0 1 0-6h6.5", copy: "M8 8h12v12H8zM16 8V4H4v12h4", card: "M4 5h16v11H4zM8 20h8M8 9h8M8 12h5", web: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18", sound: "M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6"
};
const icon = n => `<svg class="i${n === "star" ? " i-star" : ""}" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n] || I.walk}"/></svg>`;
const kindIcon = k => k === "ticket" ? "ticket" : k;

/* ── 사진: 저장소에 함께 넣은 위키미디어 공용 사진. 저작자는 photos.js ── */
const src = id => `italy/photos/${id}.jpg`;
const loaded = new Set();
/* 식당 카드: 등급이나 고른 이유를 이름 위에 적는다. 쓸 수 있는 사진이 없으면 색 카드로 보여 준다 */
const AW = { 3: ["미슐랭 3스타", 3], 2: ["미슐랭 2스타", 2], 1: ["미슐랭 1스타", 1], bib: ["빕 구르망", 0] };
/* 분류 픽토그램: 별 1~3개, 빕 구르망은 웃는 얼굴, 압도적 평점은 엄지, 오랜 전통은 모래시계, 요즘 인기는 불꽃, 가족 추천은 책갈피, 가볍게 한 잔은 와인잔 */
const mark1 = x => ({ bib: "yum", loved: "thumb", legacy: "glass", hip: "flame", ours: "mark", sip: "wine", inn: "stay" })[x.award || x.why] || "star";
const WHY = { loved: "압도적 평점", legacy: "오랜 전통", hip: "요즘 인기", ours: "가족 추천", sip: "가볍게 한 잔", inn: "숙소 안" };
const aw1 = x => `<i class="aw" role="img" aria-label="${x.award ? AW[x.award][0] : x.tag === WHY[x.why] ? x.tag : `${WHY[x.why]}, ${x.tag}`}">${icon(mark1(x)).repeat(x.award > 0 ? x.award : 1)}<span>${x.award > 0 ? "Michelin" : x.award ? "Bib Gourmand" : x.tag}</span></i>`;
// also 는 같은 가게에 붙는 두 번째 스티커다. 예) 오랜 전통이면서 저녁에 한 잔 하기 좋은 곳
const aw = x => [x, ...(x.also || [])].map(aw1).join("");
const dine = id => window.TODO.find(x => x.id === id && x.hours);
const keptUrl = new Map(), keptImg = n => `<img ${keptUrl.has(n) ? `src="${keptUrl.get(n)}" class="ok"` : `data-t="${esc(n)}"`} alt="">`; // 가족에게만 보이는 사진. e티켓처럼 비공개 저장소에서 받는다
const mineCard = id => T.places?.find(x => x.id === id);
const POOL_BY = new Map(POOL.map(x => [x.id, x]));
const kept = id => POOL_BY.get(id)?.img; // 가게가 직접 찍은 사진은 가족 저장소에만 있고, 이름은 trip.json 에 적혀 있다
const hue = id => mineCard(id) ? "ashop" : `a${dine(id)?.award || dine(id)?.why || ""}`;
const hasPic = id => !!(kept(id) || PH[id]);
const pic = id => kept(id) ? `<span class="pic" data-h="${hue(id)}">${keptImg(kept(id))}</span>` : mineCard(id) || dine(id) && !PH[id] ? `<span class="pic plate ${hue(id)}"></span>` : `<span class="pic"><img src="${src(id)}" alt="" loading="lazy"${loaded.has(src(id)) ? ' class="ok"' : ""}></span>`;
const imgDone = e => { if (e.target.tagName === "IMG") { e.target.classList.add("ok"); if (e.type === "load") loaded.add(e.target.getAttribute("src")); } };
document.addEventListener("load", imgDone, true); document.addEventListener("error", imgDone, true);
const credit = id => { const c = PH[id]; return c ? `<p class="credit">${c.of ? `이 가게에서 찍은 사진이 아니라 ${c.of} 참고 사진입니다. ` : ""}사진 <a href="${esc(c.page)}" target="_blank" rel="noopener">${esc(c.by)}</a>, ${c.lu ? `<a href="${esc(c.lu)}" target="_blank" rel="noopener">${esc(c.lic)}</a>` : esc(c.lic)}. 크기를 줄이고 잘라 썼습니다.</p>` : POOL_BY.get(id)?.imgFrom ? `<p class="credit">사진 출처 <a href="${esc(POOL_BY.get(id).imgFrom)}" target="_blank" rel="noopener">${esc(new URL(POOL_BY.get(id).imgFrom).hostname.replace(/^www\./, ""))}</a>. 크기를 줄이고 잘라 썼습니다.</p>` : mineCard(id)?.credit ? `<p class="credit">${esc(mineCard(id).credit)}</p>` : ""; };
const cityPhoto = c => { const l = window.PLACES.filter(p => p.cityIt === c?.it); return c?.photo || l[0]?.id || "hero"; };

/* ── 가족 공유: 칸마다 [값, 시각]을 두고 나중 것이 이긴다. 연결이 없으면 out에 모아 두었다가 보낸다 ── */
const code = () => T.demo ? "" : S.get("code", "");
const api = async (q, body, c = code(), again = 2) => { // 연결이 잠깐 끊기거나 막히면 두 번 더 해 본다
  const retry = async e => { if (!again || !navigator.onLine) throw e; await new Promise(ok => setTimeout(ok, again === 2 ? 1500 : 5000)); return api(q, body, c, again - 1); };
  let r; try { r = await fetch("/api/italy" + q, { method: body === undefined ? "GET" : "POST", headers: { "x-family-code": c }, body, cache: "no-store" }); } catch (e) { return retry(e); }
  if (r.ok) return r;
  const e = Object.assign(new Error("공유 저장소 오류"), { status: r.status }); if ([400, 401, 404, 413, 429].includes(r.status)) throw e; return retry(e);
};
const flat = (k, o) => Object.fromEntries(k === "votes" ? Object.entries(o).flatMap(([q, m]) => Object.entries(m).map(([n, c]) => [`votes/${q}/${n}`, c])) : Object.entries(o).map(([i, v]) => [`${k}/${i}`, v]));
function push(cells) { S.raw("out", { ...S.get("out", {}), ...cells }); clearTimeout(push.t); push.t = setTimeout(sync, 700); }
function queue(k, v) {
  const a = flat(k, S.get(k, {})), b = flat(k, v), out = {}, now = Date.now();
  for (const i of new Set([...Object.keys(a), ...Object.keys(b)])) if (a[i] !== b[i]) out[i] = [b[i] ?? null, now];
  if (Object.keys(out).length) push(out);
}
function apply(cells) {
  const out = S.get("out", {}); let changed = false;
  for (const k of SYNC) {
    const o = S.get(k, {}), was = JSON.stringify(o);
    for (const [i, [v]] of Object.entries(cells)) if (i.startsWith(k + "/") && !out[i]) {
      const [, id, who] = i.split("/"), t = k === "votes" ? (o[id] = o[id] || {}) : o, key = k === "votes" ? who : i.slice(k.length + 1);
      v === null ? delete t[key] : t[key] = v;
    }
    if (JSON.stringify(o) !== was) { S.raw(k, o); changed = true; }
  }
  const p = S.get("plans", {}), was = JSON.stringify(p);
  for (const [i, [v]] of Object.entries(cells)) if (i.startsWith("plan/") && !out[i]) {
    const [, who, id] = i.split("/"); v === null ? delete p[who]?.[id] : (p[who] = p[who] || {})[id] = v;
  }
  if (JSON.stringify(p) !== was) { S.raw("plans", p); changed = true; }
  return changed;
}
/* 내 스케줄은 사람마다 따로 둔다: plans[이름][장소]. 이름을 고르기 전에 담은 것은 plans[""]에 있다가 고른 사람에게 옮긴다 */
const mineOf = () => S.get("me", "");
function putPlan(id, v) {
  const p = S.get("plans", {}), who = mineOf(), o = p[who] = p[who] || {}; if (v) o[id] = { ...v, at: Date.now() }; else delete o[id];
  S.raw("plans", p); if (who && code()) push({ [`plan/${who}/${id}`]: [o[id] || null, Date.now()] });
}
function adopt() {
  const p = S.get("plans", {}), who = mineOf(), old = S.get("plan", null);
  if (old) { const o = p[who] = p[who] || {}; for (const { item, ...v } of old) o[item] = o[item] || v; localStorage.removeItem(S.key("plan")); }
  if (who && p[""]) { const o = p[who] = p[who] || {}; for (const [id, v] of Object.entries(p[""])) if (!((o[id]?.at || 0) >= (v.at || 1))) o[id] = v; delete p[""]; full = true; }
  S.raw("plans", p);
}
const planCells = () => Object.fromEntries(Object.entries(S.get("plans", {})).flatMap(([who, o]) => who ? Object.entries(o).map(([id, v]) => [`plan/${who}/${id}`, [v, v.at || 1]]) : []));
/* 여행 데이터: 가족 코드가 있는 기기만 받는다. 새로 받았으면 저장하고 화면을 다시 연다 */
let tripAt = 0;
const later = m => { try { sessionStorage.setItem("italy-say", m); } catch { /* 알림만 빠진다 */ } };
const reopen = () => { addEventListener("hashchange", () => location.reload()); location.reload(); }; // 다시 여는 사이에 탭을 누르면 취소되므로 한 번 더 연다
async function loadTrip() {
  if (!code() || T.demo || (!T.locked && Date.now() - tripAt < 6e5)) return false;
  const s = await (await api("?trip=1")).text(), k = S.key("trip"); tripAt = Date.now();
  if (!T.locked && s === localStorage.getItem(k)) return false;
  const n = JSON.parse(s); if (n.id !== T.id || !n.days) return false;
  localStorage.setItem(k, s); if (!T.locked && (typing() || sending)) return false; // 적는 중이면 다음에 열 때 바뀐다
  reopen(); return true;
}
function forget() { S.raw("code", ""); localStorage.removeItem(S.key("trip")); P.all().then(l => Promise.all(l.filter(x => x.ticket).map(x => P.del(x.id)))).catch(() => {}).then(() => location.reload()); } // 코드와 함께 일정과 e티켓도 이 기기에서 지운다
let busy = false, again = false, known = false, full = true; // full: 이 기기에 있던 스케줄을 한 번 모두 맞춘다
async function sync() {
  if (!code() || !navigator.onLine) return;
  if (busy) { again = true; return; }
  busy = true;
  try {
    if (await loadTrip().catch(e => { if (e.status === 401) throw e; }) || T.locked) { if (tab() !== "home" && T.locked && !typing()) render(); return; }
    for (const a of album.filter(a => a.blob && !a.up && !a.bad && (members().includes(a.by) || members().includes(mineOf())))) {
      try { await api("?photo=" + a.id, a.blob); } catch (e) { if (e.status === 401) throw e; a.fail = 1; if ([400, 413].includes(e.status)) a.bad = 1; badge(a); continue; }
      delete a.fail; a.up = true; badge(a); await P.put(a); S.raw("out", { ...S.get("out", {}), ["photo/" + a.id]: [cellOf(a), Date.now()] });
    }
    const out = S.get("out", {}), all = full; full = false;
    let cells; try { ({ cells } = await (await api("", JSON.stringify({ cells: all ? { ...out, ...planCells(), ...out } : out }))).json()); } catch (e) { full = full || all; throw e; }
    const left = S.get("out", {});
    for (const k in out) if (left[k]?.[1] === out[k][1]) delete left[k];
    S.raw("out", left);
    const had = S.get("polls", {}), hadFix = S.get("fix", {}); let changed = apply(cells); const fresh = {}, asked = Object.entries(S.get("polls", {})).find(([k, v]) => v.q && !had[k] && v.by !== S.get("me", ""));
    const newFix = allFix().find(m => !Object.entries(hadFix).some(([k, v]) => k === m.key && v.split("|")[0] === m.item) && m.by !== S.get("me", ""));
    for (const [k, [v]] of Object.entries(cells)) if (/^photo\/[a-z0-9]+$/.test(k) && !left[k]) {
      const id = k.slice(6), a = album.find(x => x.id === id);
      if (v === null) { if (a) { album = album.filter(x => x !== a); await P.del(id); changed = true; } }
      else if (!a) { const n = { id, trip: T.id, by: String(v.by), place: v.place || null, name: String(v.name || ""), at: +v.at || 0, up: true, v: v.v ? 1 : 0, o: extOf(v.o), os: +v.os || 0 }; album.push(n); await P.put(n); changed = true; if (n.by !== S.get("me", "")) fresh[n.by] = (fresh[n.by] || 0) + 1; }
    }
    for (const a of album) { const v = cells["photo/" + a.id]?.[0]; if (v?.o && !a.o && extOf(v.o)) { a.o = extOf(v.o); a.os = +v.os || 0; await P.put(a); } }
    S.raw("synced", Date.now());
    if (changed) { album.sort((a, b) => b.at - a.at); if (!typing()) render(); }
    const who = Object.keys(fresh); if (known && who.length) toast(who.length === 1 ? `${who[0]}님이 사진 ${fresh[who[0]]}장을 올렸습니다` : `새 가족 사진 ${who.reduce((n, w) => n + fresh[w], 0)}장이 올라왔습니다`);
    else if (known && newFix) toast(`${newFix.by}님이 ${C.fmt(newFix.date)} ${newFix.slot.part}에 갈 곳을 정했습니다`);
    else if (known && asked) toast(`${asked[1].by}님이 투표를 올렸습니다`);
    known = true; keepTickets(); send();
  } catch (e) {
    if (e.status === 401) { later("가족 코드가 바뀌었습니다. 다시 입력해 주세요"); forget(); }
  } finally { busy = false; if (again) { again = false; sync(); } }
}
async function join(c, quiet) {
  try { if (c.replace(/[^a-z0-9]/gi, "").length < 12) c = (await (await api("?pin=1", c, "")).json()).code; await (await api("", "{}", c)).json(); } // 짧은 코드는 긴 코드로 바꿔 보관한다
  catch (e) { toast(e.status === 429 ? "여러 번 틀려서 잠시 막혔습니다. 한 시간 뒤에 다시 하거나 초대 링크를 받아 주세요" : e.status === 401 ? "가족 코드가 맞지 않습니다" : "연결하지 못했습니다. 인터넷을 확인해 주세요"); return false; }
  S.raw("code", c); full = true;
  const mine = { ...flat("done", S.get("done", {})), ...flat("votes", S.get("votes", {})), ...flat("polls", S.get("polls", {})), ...["wish", "pick", "fix", "book"].reduce((o, k) => ({ ...o, ...flat(k, S.get(k, {})) }), {}) }; // 메모는 이 기기에만 둔다고 안내했던 것이라 보내지 않는다
  if (Object.keys(mine).length) S.raw("out", { ...Object.fromEntries(Object.entries(mine).map(([k, v]) => [k, [v, 1]])), ...S.get("out", {}) });
  if ($("sheet").open) $("sheet").close();
  tripAt = 0; if (T.locked) { later("가족 공유에 연결했습니다"); if (await loadTrip().catch(() => false)) return new Promise(() => {}); later(""); }
  render(); sync(); if (!quiet) toast("가족 공유에 연결했습니다"); return true;
}
let afterJoin = null;
function joinSheet(why, then) {
  afterJoin = then || null;
  sheet(shead("가족 코드 입력") + `<p style="margin-top:8px">${why}</p><form data-f="join"><label for="jc">가족 코드</label><input id="jc" required inputmode="numeric" enterkeyhint="go" autocomplete="off" autocapitalize="none" spellcheck="false"><div class="acts"><button class="btn main wide">연결</button></div></form><p class="small mute" style="margin-top:14px">한 번만 입력하면 됩니다. ${album.some(a => !a.up) ? "이 기기 앨범에 있는 사진도 가족에게 공유됩니다." : ""}</p>`);
}
const joinLink = () => `${location.origin}${location.pathname}#join/${code()}`;

/* ── e티켓: 비공개 저장소에서 받아 이 기기에 보관해 두고 연결이 없어도 연다 ── */
const allTickets = () => [...T.bookings.flatMap(b => b.tickets || []).flatMap(t => [...(t.qr ? [t.qr] : []), ...t.pages]), ...(T.places || []).flatMap(x => x.img || []), ...T.bookings.flatMap(b => b.gallery || []).flatMap(g => g.shots || []).map(x => x[0])];
async function ticketBlob(n) {
  const hit = await P.get("t:" + n); if (hit?.blob) return hit.blob;
  const blob = await (await api("?ticket=" + n)).blob(); await P.put({ id: "t:" + n, trip: T.id, ticket: true, blob }).catch(() => {}); return blob;
}
let keeping = false;
async function keepTickets() { if (keeping) return; keeping = true; try { for (const n of new Set(allTickets())) await ticketBlob(n); } catch { keeping = false; } }
const ticketBtns = (b, who) => {
  const l = (b?.tickets || []).filter(t => !who || who.includes(t.who)), me = l.find(t => t.who === S.get("me", "")); if (!l.length || l.some(t => t.qr)) return "";
  const btn = (t, text, main) => `<button${main ? ` class="btn main"` : ""} data-a="ticket" data-id="${esc(b.id)}" data-c="${esc(t.who)}">${main ? icon("ticket") : ""}${text}</button>`;
  return me || l.length === 1 ? `<div class="acts">${btn(me || l[0], "e티켓 보기", 1)}</div>${l.length > 1 ? `<div class="seg">${l.filter(t => t !== (me || l[0])).map(t => btn(t, esc(t.who))).join("")}</div>` : ""}` : `<h3 style="margin-top:22px">e티켓 보기</h3><div class="seg">${l.map(t => btn(t, esc(t.who))).join("")}</div>`;
};
/* 기차표: 카드를 열면 내 QR이 맨 위에 바로 보이고, 이름을 누르면 그 사람 것으로 바뀐다 */
const qrUrl = new Map();
const qrHtml = (b, who) => {
  const l = (b?.tickets || []).filter(t => t.qr); if (!l.length) return "";
  if (!code()) return `<div class="acts"><button class="btn main" data-a="qrJoin" data-id="${esc(b.id)}">${icon("ticket")}QR 보기</button></div>`;
  const t = l.find(x => x.who === who) || l.find(x => x.who === S.get("me", "")) || l[0], seat = b.train?.seats.find(x => x[0] === t.who)?.[1];
  return `<section class="qr"><div class="seg sm" role="group" aria-label="누구의 QR인지 고르기">${l.map(x => `<button data-a="qr" data-id="${esc(b.id)}" data-c="${esc(x.who)}" aria-pressed="${x === t}">${esc(x.who)}</button>`).join("")}</div><div class="qrbox" data-qr="${esc(t.qr)}"><div class="sk" role="status" aria-label="QR을 여는 중"></div></div><p><b>${esc(t.who)}</b>${seat ? `<span class="num">${esc(b.train.coach)} ${esc(seat)}</span>` : ""}</p><div class="acts"><button class="btn" data-a="ticket" data-id="${esc(b.id)}" data-c="${esc(t.who)}">${icon("ticket")}e티켓 전체 보기</button></div></section>`;
};
async function qrDraw() {
  const box = $("sheetBody").querySelector("[data-qr]"); if (!box) return; const n = box.dataset.qr, who = box.nextElementSibling.querySelector("b").textContent;
  try { if (!qrUrl.has(n)) qrUrl.set(n, URL.createObjectURL(await ticketBlob(n))); if (box.isConnected) box.innerHTML = `<img src="${qrUrl.get(n)}" alt="${esc(who)} 기차표 QR" draggable="false">`; }
  catch { if (box.isConnected) box.innerHTML = `<p>QR을 받지 못했습니다. 인터넷에 연결한 뒤 다시 열어 주세요.</p>`; }
}
/* 두 손가락으로 벌리고 오므려 확대한다. 한 손가락은 그대로 스크롤이고, 두 번 두드리면 그 자리를 확대하거나 되돌린다 */
function pinch(box) {
  const page = box.firstElementChild, MAX = 5; let z = 1, from = null, tap = null;
  const spot = (x, y) => { const b = box.getBoundingClientRect(); return [x - b.left, y - b.top]; };
  const grab = (x, y) => { const [mx, my] = spot(x, y); return { z, u: (box.scrollLeft + mx) / page.offsetWidth, v: (box.scrollTop + my) / page.offsetHeight }; };
  const set = (n, g, x, y) => { const [mx, my] = spot(x, y); z = Math.min(MAX, Math.max(1, n)); page.style.width = z * 100 + "%"; box.scrollLeft = g.u * page.offsetWidth - mx; box.scrollTop = g.v * page.offsetHeight - my; };
  const two = t => [Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1, (t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2];
  box.addEventListener("touchstart", e => { if (e.touches.length !== 2) return; const [d, x, y] = two(e.touches); from = { d, ...grab(x, y) }; tap = null; if (e.cancelable) e.preventDefault(); }, { passive: false });
  box.addEventListener("touchmove", e => { if (!from || e.touches.length !== 2) return; if (e.cancelable) e.preventDefault(); const [d, x, y] = two(e.touches); set(from.z * d / from.d, from, x, y); }, { passive: false });
  ["touchend", "touchcancel"].forEach(t => box.addEventListener(t, e => { if (e.touches.length < 2) from = null; }));
  box.addEventListener("gesturestart", e => e.preventDefault());
  box.addEventListener("wheel", e => { if (!e.ctrlKey) return; e.preventDefault(); set(z * Math.exp(-e.deltaY / 200), grab(e.clientX, e.clientY), e.clientX, e.clientY); }, { passive: false });
  box.addEventListener("click", e => {
    if (!tap || e.timeStamp - tap.t > 350 || Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 30) { tap = { t: e.timeStamp, x: e.clientX, y: e.clientY }; return; }
    tap = null; const g = grab(e.clientX, e.clientY), a = z, b = z > 1.1 ? 1 : 2.5, t0 = performance.now(), ms = calm.matches ? 1 : 240;
    const step = now => { const k = Math.min(1, Math.max(0, now - t0) / ms); set(a + (b - a) * (1 - (1 - k) ** 3), g, e.clientX, e.clientY); if (k < 1 && !from) requestAnimationFrame(step); }; requestAnimationFrame(step);
  });
}
async function ticketSheet(id, who) {
  const b = T.bookings.find(x => x.id === id), t = b?.tickets.find(x => x.who === who); if (!t) return;
  if (!code()) return joinSheet("e티켓에는 예약번호가 있어서 가족 코드를 입력한 기기에서만 열립니다.", () => ticketSheet(id, who));
  sheet(shead(`${esc(who)} e티켓`, esc(b.title)) + `<div class="tk" id="tk" tabindex="0"><div class="sk" role="status" aria-label="e티켓을 여는 중"></div></div>`);
  const box = $("tk");
  try { const l = await Promise.all(t.pages.map(ticketBlob)); if (box.isConnected) { box.innerHTML = `<div>${l.map((x, i) => `<img src="${URL.createObjectURL(x)}" alt="${esc(who)} e티켓 ${i + 1}쪽" draggable="false">`).join("")}</div>`; pinch(box); } }
  catch { if (box.isConnected) box.innerHTML = `<p>e티켓을 받지 못했습니다. 인터넷에 연결한 뒤 다시 열어 주세요.</p>`; }
}

/* ── 앨범 ── */
let album = [];
const urls = new Map();
const urlOf = a => { if (!urls.has(a.id)) urls.set(a.id, URL.createObjectURL(a.blob)); return urls.get(a.id); };
async function loadAlbum() { await loadTodo(); try { album = (await P.all()).filter(a => a.trip === T.id && !a.ticket).sort((a, b) => b.at - a.at); if (["album", "home"].includes(tab()) && !typing()) render(); sync(); } catch { /* 사생활 보호 모드에서는 앨범을 쓸 수 없다 */ } }
let pending = null;
function upload(place) {
  if (!S.get("me", "")) return nameSheet(() => upload(place));
  pending = place || null; $("pick").click();
}
const cellOf = a => ({ by: a.by, place: a.place, at: a.at, name: a.name || "", ...(a.v ? { v: 1 } : {}), ...(a.o ? { o: a.o, os: a.os } : {}) });
const extOf = x => /^[a-z0-9]{2,5}$/.test(x || "") ? x : "";
const isVid = f => /^video\//.test(f.type) || /\.(mov|mp4|m4v|webm|3gp)$/i.test(f.name);
async function addPhotos(files) {
  const by = S.get("me", ""), place = pending; let n = 0;
  toast("올리는 중");
  for (const f of files) try {
    const v = isVid(f) ? 1 : 0, a = { id: uid(), trip: T.id, by, place, name: place ? unesc(nameOf(place)) : "", at: await shotAt(f), v, blob: await (v ? poster(f) : shrink(f)).catch(() => blank()) };
    await P.put(a); album.push(a); n++;
    const o = { id: a.id, file: f, type: f.type || "application/octet-stream", size: f.size, ext: extOf((f.name.match(/\.([^.]+)$/)?.[1] || "").toLowerCase()) || extOf(f.type.split("/")[1]) || "bin" };
    if (f.size) { todo.push(o); await O.put(o).catch(() => {}); } // 자리가 모자라면 앱이 열려 있는 동안만 들고 있는다
  } catch { /* 아래에서 개수로 알린다 */ }
  navigator.storage?.persist?.().catch(() => {});
  album.sort((a, b) => b.at - a.at); render();
  if (place && $("sheet").open) placeSheet(place);
  sync();
  toast(n === files.length ? `${n}개를 ${code() ? "담았습니다. 사진에 붙은 표시가 사라지면 다 올라간 것입니다" : "이 기기에만 담았습니다. 가족 코드를 입력하면 안전하게 보관됩니다"}` : `${files.length}개 중 ${n}개만 담았습니다`);
}
/* ── 원본: 고르면 줄인 사진이 먼저 공유되고, 원본은 뒤에서 이어 올린다. 앱을 닫아도 다음에 열 때 올리던 곳부터 계속한다 ── */
let todo = [], part = 0, sending = false, sendT = 0, lost = "";
const PART = 8 * 1048576;
async function loadTodo() { try { const l = await O.all(), m = Object.fromEntries(l.filter(x => x.mp).map(x => [x.id, x.mp])); todo = [...todo, ...l.filter(x => x.file && !todo.some(t => t.id === x.id)).map(x => ({ ...x, mp: m["m-" + x.id] }))]; } catch { /* 저장 공간을 못 쓰는 기기 */ } }
const mb = n => n < 1e9 ? `${Math.max(1, Math.round(n / 1e6))}MB` : `${(n / 1e9).toFixed(1)}GB`;
const sendText = () => { const all = todo.reduce((n, o) => n + o.size, 0), got = todo.reduce((n, o) => n + (o.mp?.parts.length || 0) * PART, 0) + part; return S.get("hold", 0) ? `원본 ${todo.length}개, ${mb(all)}가 남아 있습니다. 올리기를 멈췄습니다.` : lost === "full" ? "원본 저장 공간이 가득 찼습니다. 원본은 휴대폰에 그대로 두세요." : `원본 ${todo.length}개를 올리는 중입니다. ${mb(Math.min(got, all))} / ${mb(all)}`; };
const sendShow = () => { const e = $("send"); if (e) e.textContent = todo.length ? sendText() : "원본을 모두 올렸습니다."; };
const sendHtml = () => {
  if (!code()) return ""; const k = album.filter(a => a.o), all = "showDirectoryPicker" in window && k.length;
  return todo.length || k.length ? `<h2>원본</h2><p class="num" id="send">${todo.length ? sendText() : `사진과 영상 ${k.length}개의 원본 ${mb(k.reduce((n, a) => n + a.os, 0))}를 보관하고 있습니다.`}</p>${todo.length ? `<p class="small mute">앱을 열어 둔 동안 올라갑니다. 닫으면 다음에 열 때 이어서 올립니다.</p>` : ""}${todo.length || all ? `<div class="acts">${todo.length ? `<button class="btn" data-a="hold">${S.get("hold", 0) ? "다시 올리기" : "잠시 멈추기"}</button>` : ""}${all ? `<button class="btn" data-a="saveAll">${icon("save")}원본 모두 받기</button>` : ""}</div>` : ""}` : "";
};
const uploader = () => window.VBlob ? Promise.resolve(VBlob) : new Promise((ok, no) => { const s = document.createElement("script"); s.src = "italy/blob.js"; s.onload = () => ok(VBlob); s.onerror = () => { s.remove(); no(new Error("올리기 준비 실패")); }; document.head.append(s); });
const dropTodo = async id => { todo = todo.filter(o => o.id !== id); await Promise.all([O.del(id), O.del("m-" + id)]).catch(() => {}); };
async function sendOne(o, a) {
  const q = `?orig=${o.id}.${o.ext}&size=${o.size}`, path = `orig/${o.id}.${o.ext}`; let key = null, at = 0;
  const token = async () => { if (Date.now() - at > 24e5) { key = await (await api(q, "")).json(); at = Date.now(); } return key; };
  const live = () => { if (S.get("hold", 0) || !navigator.onLine) throw new Error("멈춤"); if (!album.includes(a)) throw new Error("지운 사진"); };
  if (!(await token()).done) {
    const B = await uploader(), opt = async () => ({ access: "private", contentType: o.type, token: (await token()).token });
    if (o.size <= PART) await B.put(path, o.file, await opt());
    else {
      if (!o.mp) { const m = await B.createMultipartUpload(path, await opt()); o.mp = { key: m.key, uploadId: m.uploadId, parts: [] }; }
      const left = Array.from({ length: Math.ceil(o.size / PART) }, (_, i) => i + 1).filter(n => !o.mp.parts.some(p => p.partNumber === n));
      const line = async () => { for (let n; (n = left.shift());) { live(); o.mp.parts.push(await B.uploadPart(path, o.file.slice((n - 1) * PART, n * PART), { ...await opt(), key: o.mp.key, uploadId: o.mp.uploadId, partNumber: n })); O.put({ id: "m-" + o.id, mp: o.mp }).catch(() => {}); sendShow(); } };
      const r = await Promise.allSettled([line(), line(), line()]), bad = r.find(x => x.status === "rejected"); if (bad) throw bad.reason;
      live(); await B.completeMultipartUpload(path, o.mp.parts.sort((x, y) => x.partNumber - y.partNumber), { ...await opt(), key: o.mp.key, uploadId: o.mp.uploadId });
    }
  }
  if (!album.includes(a)) return push({ ["photo/" + o.id]: [null, Date.now()] }); // 올리는 사이에 지웠으면 원본도 지우게 한다
  a.o = o.ext; a.os = o.size; await P.put(a); push({ ["photo/" + a.id]: [cellOf(a), Date.now()] });
}
async function send() {
  if (sending || !todo.length || !code() || !navigator.onLine || S.get("hold", 0)) return;
  sending = true; clearTimeout(sendT); let lock = null, bad = 0;
  const work = async () => {
    lock = await navigator.wakeLock?.request("screen").catch(() => null);
    for (const o of [...todo]) {
      const a = album.find(x => x.id === o.id); if (!a) { await dropTodo(o.id); continue; } if (!a.up) continue;
      if (S.get("hold", 0) || !navigator.onLine) break;
      try { await sendOne(o, a); lost = ""; await dropTodo(o.id); badge(a); sendShow(); }
      catch (e) { if (e.status === 413) { lost = "full"; sendShow(); break; } if (S.get("hold", 0) || !navigator.onLine) break; bad++; o.fail = (o.fail || 0) + 1; badge(a); if (o.fail % 3 === 0) { o.mp = null; O.del("m-" + o.id).catch(() => {}); } }
    }
  };
  try { await (navigator.locks ? navigator.locks.request("italy-originals", { ifAvailable: true }, l => l && work()) : work()); }
  finally { sending = false; lock?.release().catch(() => {}); if (tab() === "album" && !typing()) render(); if (todo.length && !S.get("hold", 0)) sendT = setTimeout(send, bad ? 30000 : lost ? 6e5 : 3000); }
}
const origUrl = async a => (await (await api(`?orig=${a.id}.${a.o}`)).json()).url;
const fileName = a => { const d = new Date(a.at), z = n => String(n).padStart(2, "0"), c = s => s.replace(/[\\/:*?"<>|.\s]+/g, " ").trim(); return [`${z(d.getMonth() + 1)}월 ${z(d.getDate())}일`, `${[z(d.getHours()) + z(d.getMinutes()), c(a.name || ""), c(a.by)].filter(Boolean).join("_")}_${a.id.slice(-5)}.${a.o || "jpg"}`]; };
/* 컴퓨터에서 원본을 날짜별 폴더로 한꺼번에 받는다. 멈췄다 다시 받으면 받은 것은 건너뛴다 */
async function saveAll() {
  let root; try { root = await showDirectoryPicker({ mode: "readwrite" }); } catch { return; }
  const l = [...album].sort((a, b) => a.at - b.at), rows = [["폴더", "파일", "찍은 시각", "장소", "올린 사람", "원본"]]; let n = 0, bad = 0;
  for (const a of l) {
    const [dir, name] = fileName(a); rows.push([dir, name, new Date(a.at).toLocaleString("sv"), a.name || "", a.by, a.o ? "원본" : "줄인 사진"]);
    try {
      const d = await root.getDirectoryHandle(dir, { create: true }), h = await d.getFileHandle(name, { create: true });
      if (!a.os || (await h.getFile()).size !== a.os) { const w = await h.createWritable(); if (a.o) { const r = await fetch(await origUrl(a)); if (!r.ok) throw new Error("받기 실패"); await r.body.pipeTo(w); } else { await w.write((await photoBlob(a)).blob); await w.close(); } }
    } catch { bad++; }
    if ($("send")) $("send").textContent = `원본을 받는 중입니다. ${++n} / ${l.length}`;
  }
  const w = await (await root.getFileHandle("목록.csv", { create: true })).createWritable(); await w.write("\ufeff" + rows.map(r => r.map(x => `"${/^[=+@-]/.test(x) ? "'" : ""}${x.replace(/"/g, '""')}"`).join(",")).join("\r\n")); await w.close();
  toast(bad ? `${bad}개를 받지 못했습니다. 다시 누르면 이어서 받습니다` : "모두 받았습니다"); render();
}
/* 다른 사람이 올린 사진은 화면에 나타날 때 받는다 */
async function photoBlob(a) { if (!a.blob) { a.blob = await (await api("?photo=" + a.id)).blob(); P.put(a).catch(() => {}); } return a; }
const seen = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return; seen.unobserve(e.target); const n = e.target.dataset.t;
  if (n) return void ticketBlob(n).then(b => { if (!keptUrl.has(n)) keptUrl.set(n, URL.createObjectURL(b)); e.target.src = keptUrl.get(n); }, () => { const b = e.target.parentNode; if (b?.dataset.h) { b.classList.add("plate", b.dataset.h); e.target.remove(); } }); // 받지 못하면 색 카드로 보인다
  const a = album.find(x => x.id === e.target.dataset.l);
  if (a) photoBlob(a).then(() => { e.target.src = urlOf(a); }, () => {});
}), { rootMargin: "300px" });
const lazy = () => document.querySelectorAll("img[data-l]:not([src]),img[data-t]:not([src])").forEach(x => seen.observe(x));
const imgOf = a => `<img ${a.blob ? `src="${urlOf(a)}"` : `data-l="${esc(a.id)}"`} alt="${esc(a.by)}님이 올린 사진" loading="lazy"${a.blob ? ' class="ok"' : ""}>`;
const badge = a => { const e = document.querySelector(`.th[data-id="${CSS.escape(a.id)}"] em`), s = upOf(a); if (e) { e.textContent = s; e.className = /못/.test(s) ? "bad" : ""; } if ($("ups")) $("ups").innerHTML = upsHtml(); };
/* 올리기 상태. 빈 글자는 가족 공유와 원본까지 모두 끝난 것이다 */
const upOf = a => a.up ? (o => !o ? "" : o.fail ? "원본 올리지 못함" : "원본 올리는 중")(todo.find(o => o.id === a.id)) : !code() ? "이 기기에만" : a.fail ? "올리지 못함" : navigator.onLine ? "올리는 중" : "연결 기다림";
const upsHtml = () => { const l = album.map(upOf), n = f => l.filter(f).length, bad = n(s => /못/.test(s)), wait = n(s => /중|기다림/.test(s)), own = n(s => s === "이 기기에만"); return `<p class="small ${bad ? "red" : "mute"}">${[`가족에게 공유됨 ${n(s => !s || s.startsWith("원본"))}`, own && `이 기기에만 ${own}`, wait && `올리는 중 ${wait}`, bad && `올리지 못함 ${bad}`].filter(Boolean).join(", ")}</p>${bad ? `<div class="acts"><button class="btn" data-a="retry">다시 올리기</button></div>` : ""}`; };
const thumb = a => `<button class="th" data-a="photo" data-id="${esc(a.id)}">${imgOf(a)}${a.v ? `<i class="pl">${icon("play")}</i>` : ""}${(s => `<em${/못/.test(s) ? ' class="bad"' : ""}>${s}</em>`)(upOf(a))}<span>${esc(a.by)}</span></button>`;
function photoSheet(id) {
  const a = album.find(x => x.id === id); if (!a) return;
  if (!a.blob) { toast("받는 중"); photoBlob(a).then(() => photoSheet(id), () => toast("사진을 받지 못했습니다")); return; }
  const nm = a.place ? nameOf(a.place, a.name) : "", has = a.place && (poolOf(a.place) || ownOf(a.place) || eventOf(a.place)), d = new Date(a.at);
  sheet(`<div class="view">${a.v ? `<video id="vid" poster="${urlOf(a)}" controls playsinline preload="metadata"></video>` : `<img src="${urlOf(a)}" alt="${esc(a.by)}님이 올린 사진">`}<button class="x" data-a="close" aria-label="닫기">${icon("x")}</button></div><h2 style="margin-top:20px">${esc(a.by)}님이 올린 ${a.v ? "영상" : "사진"}</h2>${upOf(a) ? `<p class="small ${/못/.test(upOf(a)) ? "red" : "mute"}">${upOf(a)}</p>` : ""}<p class="mute num">${nm ? nm + ", " : ""}${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}</p>${a.v && !a.o ? `<p class="small mute">영상은 올리는 중입니다. 다 올라가면 볼 수 있습니다.</p>` : ""}<div class="acts">${a.o ? `<button class="btn main" data-a="orig" data-id="${esc(a.id)}">${icon("save")}원본 저장</button>` : a.v ? "" : `<a class="btn main" href="${urlOf(a)}" download="italia-${esc(a.id)}.jpg">${icon("save")}저장</a>`}${has ? `<button class="btn" data-a="item" data-id="${esc(a.place)}">${nm} 카드</button>` : ""}${a.by === S.get("me", "") ? `<button class="btn" data-a="delPhoto" data-id="${esc(id)}">${icon("trash")}삭제</button>` : ""}</div>`);
  const mine = todo.find(o => o.id === a.id)?.file; if (a.v) mine ? $("vid").src = URL.createObjectURL(mine) : a.o && origUrl(a).then(u => { if ($("vid")) $("vid").src = u; }, () => toast("영상을 불러오지 못했습니다"));
}
/* ── 투표: 질문은 polls/<id>, 후보는 polls/<id>/<후보>에 따로 둔다. 여럿이 동시에 후보를 올려도 서로 지우지 않는다 ── */
function polls() {
  const o = S.get("polls", {}), old = (a, b) => a.at - b.at, all = Object.entries(o);
  return [...T.votes, ...all.filter(([, v]) => v.q).map(([id, v]) => ({ ...v, id, choices: all.filter(([k]) => k.startsWith(id + "/")).map(([k, c]) => ({ id: k.slice(id.length + 1), title: c.t, at: c.at })).sort(old) })).sort((a, b) => !!a.end - !!b.end || b.at - a.at)];
}
function putPolls(cells) { // 바뀐 칸만 저장하고 보낸다
  const o = S.get("polls", {}), now = Date.now(), out = {};
  for (const [k, v] of Object.entries(cells)) { v ? o[k] = v : delete o[k]; out["polls/" + k] = [v, now]; }
  S.raw("polls", o); if (code()) push(out);
}
const pick1 = (id, t, n) => `<input class="pc1" data-c="${id}" maxlength="60" autocomplete="off" aria-label="후보 ${n}" placeholder="후보 ${n}" value="${esc(t)}">`;
function pollForm(id) {
  if (!members().includes(S.get("me", ""))) return nameSheet(() => pollForm(id));
  const q = polls().find(x => x.id === id), l = q ? q.choices : [];
  sheet(shead(q ? "투표 바꾸기" : "투표 만들기") + `<form data-f="poll" data-id="${q ? esc(id) : ""}"><label for="pq">무엇을 고를까요?</label><input id="pq" required maxlength="60" autocomplete="off" placeholder="예: 셋째 날 저녁" value="${esc(q?.q || "")}"><label>후보</label><div id="pcs">${[...l.map(c => [c.id, c.title]), ...Array(Math.max(q ? 0 : 1, 3 - l.length)).fill(["", ""])].map((c, i) => pick1(esc(c[0]), c[1], i + 1)).join("")}</div>${q ? `<p class="small mute">후보를 비우면 지워집니다.</p>` : ""}<div class="acts"><button type="button" class="btn" data-a="pollRow">${icon("plus")}후보 칸 추가</button></div><div class="acts"><button class="btn main wide">${q ? "저장" : "투표 올리기"}</button></div>${q ? `<div class="acts"><button type="button" class="btn" data-a="pollDel" data-id="${esc(id)}">${icon("trash")}투표 삭제</button></div>` : ""}</form>`);
}
let afterName = null;
function nameSheet(then) {
  afterName = then; const ms = members();
  sheet(shead("누구신가요?") + `<p class="mute" style="margin-top:6px">담은 스케줄이 이름별로 저장되고, 내 e티켓이 먼저 열립니다.</p>${ms.length ? `<div class="seg">${ms.map(m => `<button data-a="iam" data-id="${esc(m)}" aria-pressed="${m === S.get("me", "")}">${esc(m)}</button>`).join("")}</div>` : ""}${T.members.length ? "" : `<form data-f="iam"><label for="iName">이름 또는 호칭</label><input id="iName" required maxlength="12" autocomplete="off" placeholder="예: 엄마"><div class="acts"><button class="btn main wide">계속</button></div></form>`}`);
}
const claim = n => { const old = mineOf(); if (old && old !== n && !members().includes(old)) album.filter(a => !a.up && a.by === old).forEach(a => { a.by = n; P.put(a).catch(() => {}); }); }; // 코드를 입력하기 전에 올린 사진을 고른 이름으로 옮긴다
const setMe = n => { claim(n); if (!members().includes(n)) S.set("members", [...members(), n]); S.set("me", n); adopt(); $("sheet").close(); const f = afterName; afterName = null; render(); sync(); f?.(); };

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
    const changed = near?.id !== here?.id; here = near; if (near && changed) lastCity = near.city;
    if (near && mark(near.id)) { if (typing()) toast(`${near.name}에 도착했어요. 명소에서 카드를 열어 보세요`); else { render(); placeSheet(near.id, true); } }
    else if ((first || changed) && !typing()) render();
  }, e => {
    if (e.code === 1) { navigator.geolocation.clearWatch(watch); watch = null; S.set("geo", 0); }
    if (ask && !pos) toast(e.code === 1 ? "위치 권한이 꺼져 있어요. 브라우저 설정에서 켜 주세요" : "위치를 찾지 못했어요. 하늘이 보이는 곳에서 다시 해 보세요");
    ask = false; if (tab() === "spots" && !typing()) render();
  }, { enableHighAccuracy: true, maximumAge: 15000, timeout: 30000 });
}
const card = p => { const got = found()[p.id]; return `<button class="pc" data-a="place" data-id="${p.id}">${pic(p.id)}<span class="t"><b lang="it">${esc(p.it)}</b>${p.name}</span>${got || pos ? `<span class="f">${got ? "다녀온 곳" : distText(dist(pos, p))}</span>` : ""}</button>`; };
const fixBtn = p => { const s = tab() === "slot" && slotOf(parts()[1]); return s && fits(p, s) && !allFix().some(m => m.item === p.id) ? `<button class="btn main wide" data-a="fix" data-id="${s.id}" data-c="${p.id}">${icon("check")}${slotName(s)}, 여기로 정하기</button>` : ""; };
function placeSheet(id, arrived) {
  const p = poolOf(id); if (!p) { const o = ownOf(id); return o && cardOf(o) ? ownView(o) : eventOf(id) ? eventSheet(id) : undefined; } const got = found()[id];
  sheet(`<div class="full">${pic(id)}<button class="x" data-a="close" aria-label="닫기">${icon("x")}</button><div><p class="kick">${arrived ? "도착했습니다" : p.from || (p.area ? `${p.cityName} ${p.area}` : p.cityName)}</p>${p.hours ? `<p class="aws">${aw(p)}${p.award > 0 ? `<span>${p.award}스타</span>` : p.type ? `<span>${p.why === "ours" || p.tag === WHY[p.why] ? "" : WHY[p.why] + ", "}${p.type}</span>` : ""}</p>` : ""}<h2 lang="it">${esc(p.it)}</h2><p class="pin">${icon("pin")}${p.name}</p><p class="line">${p.line}</p>${PH[id]?.of || mineCard(id)?.of ? `<p class="small ref">참고 사진: ${esc(PH[id]?.of || mineCard(id).of)}</p>` : ""}</div></div>
  <div class="qa"><button data-a="listen" data-id="${id}">${icon("sound")}<span>설명 듣기</span></button><button data-a="upload" data-id="${id}">${icon("album")}<span>사진 올리기</span></button><button data-a="stamp" data-id="${id}" aria-pressed="${!!got}">${icon("check")}<span>${got ? "다녀온 곳" : "다녀왔어요"}</span></button></div>
  ${booked(p) ? `<div class="acts"><span class="tag">${esc(booked(p).when)} ${books().find(b => b.todo === id).status}</span></div>` : `${(b => (b ? `<div class="acts">${b}</div>` : "") + `<div class="acts">${b ? wishBtn(p).replace("btn main", "btn") : wishBtn(p)}${addBtn(p)}</div>`)(fixBtn(p))}${(f => f.length ? `<p class="small mute fans">찜한 가족 ${esc(f.join(", "))}</p>` : "")(fans(id))}`}${(l => l.length ? `<h2>담은 가족</h2><ul>${l.map(g => `<li class="row mt"><span class="grow"><h3>${esc(whoText(g.all))}</h3><p class="small mute">${C.fmt(g.date)}${g.all.every(m => when(m) === when(g)) ? ` ${when(g)}` : ""}</p></span>${mateBtn(g)}</li>`).join("")}</ul>` : "")(group(famPlan().filter(m => m.item === id)))}<p class="story">${p.story}</p>
  ${(p.more || []).map(([h, t, ph]) => `<h2>${h}</h2>${ph ? `<div class="inpic">${pic(ph)}</div>` : ""}<p class="story" style="margin-top:0">${t}</p>${ph ? credit(ph) : ""}`).join("")}
  ${p.hours || p.open ? `${p.reason ? `<h2>고른 이유</h2><p>${p.reason}</p>` : ""}${p.dish ? `<h2>${meal(p) ? "대표 요리" : "대표 메뉴"}</h2><p>${p.dish}</p>` : ""}${daysFor(p).length ? `<h2>우리가 있는 날</h2><dl class="open">${daysFor(p).map(d => `<div><dt>${C.fmt(d.date)} ${C.dow(d.date)}요일</dt><dd>${(p.open?.[new Date(d.date + "T12:00Z").getUTCDay()] ?? opens(p, d.date)) || "쉽니다"}${away(p, d.date) ? `<br><span class="small mute">${away(p, d.date)}</span>` : ""}</dd></div>`).join("")}</dl><p class="small mute">2026년 12월에 확인한 요일별 영업입니다. 공휴일과 행사로 바뀔 수 있으니 ${p.kind === "shop" ? "가기 전에" : "예약할 때"} 다시 확인하세요.</p>` : ""}` : ""}
  ${p.look ? `<h2>놓치지 말 것</h2><ul class="look">${p.look.map(x => `<li>${x}</li>`).join("")}</ul>` : ""}<h2>알아둘 점</h2>${p.know ? `<ul class="look">${p.know.map(k => `<li>${k}</li>`).join("")}</ul>` : `<p>${p.tip}</p>${p.dur ? `<p class="mute" style="margin-top:8px">걸리는 시간 ${p.dur}</p>` : ""}`}
  ${p.url ? `<div class="acts"><a class="btn" href="${esc(p.url)}" target="_blank" rel="noopener">${icon("web")}공식 홈페이지</a></div>` : ""}
  ${shots(id)}${nearInn(p)}
  ${p.addr ? acts({ phone: p.phone, addr: (p.kind === "trip" || p.addr.includes(p.cityIt) ? p.addr : `${p.addr}, ${p.cityIt}`) }) : ""}${credit(id)}`, "place:" + id, () => placeSheet(id));
}

/* ── 숙소: 사진을 옆으로 넘겨 보고, 공용 시설과 예약 객실을 오간다. 가족이 숙소를 바꿔 적으면 예전 숙소의 사진과 이웃은 보이지 않는다 ── */
const innOf = b => { const o = T.bookings.find(x => x.id === b.id); return o.addr === b.addr ? b : { ...b, gallery: [], services: [], lat: 0 }; };
const nearInn = p => { const b = stays().map(innOf).find(b => b.id === p.inn || (b.lat && gap(b, p) && gap(b, p) <= 1050)); return b ? `<h2>${p.inn === b.id && !p.off_site ? "묵는 곳 안에 있습니다" : `숙소에서 ${walkText(gap(b, p))}`}</h2><ul><li><button class="row" data-a="booking" data-id="${esc(b.id)}">${icon("stay")}<span class="grow"><h3>${esc(bkName(b))}</h3><p class="small mute">${esc(b.when)}</p></span>${icon("arrow")}</button></li></ul>` : ""; };
const innPic = b => (n => n ? `<span class="pic">${keptImg(n)}</span>` : b.pic ? pic(b.pic) : `<span class="pic plate"></span>`)(b.gallery?.flatMap(g => g.shots || [])[0]?.[0]);
function hotelSheet(id, group = 0) {
  const b0 = stays().find(x => x.id === id) || books().find(x => x.id === id); if (!b0) return; const b = innOf(b0), gs = b.gallery || [];
  const all = gs.flatMap((g, i) => (g.shots || []).map(([n, cap]) => ({ n, cap, i }))), city = POOL.filter(x => x.cityIt === cityOf(b.city)?.it), inn = city.filter(x => x.inn === id);
  const close = b.lat ? city.filter(x => x.kind !== "trip" && !SHOP[x.kind] && !inn.includes(x)).map(x => [x, gap(b, x)]).filter(x => x[1] && x[1] <= 700).sort((a, c) => a[1] - c[1]).slice(0, 12) : [], shop = b.lat ? city.filter(x => x.kind === "shop").map(x => [x, gap(b, x)]).sort((a, c) => a[1] - c[1]) : [];
  const rail = l => `<div class="rail small3">${l.map(([x, m]) => dcard(x, m ? walkText(m) : x.type || "")).join("")}</div>`;
  sheet(`<div class="full inn">${all.length ? `<div class="strip">${all.map((x, k) => `<button data-a="innAll" data-id="${esc(id)}" data-c="${k}" data-g="${x.i}" data-cap="${esc(x.cap)}" aria-label="${esc(x.cap)} 크게 보기">${keptImg(x.n)}<i>${k + 1} / ${all.length}</i></button>`).join("")}</div>` : innPic(b)}<button class="x" data-a="close" aria-label="닫기">${icon("x")}</button><div class="over"><p class="kick">${esc(cityOf(b.city).name)}, ${b.status}</p><h2 lang="it">${esc(bkName(b))}</h2><p class="cap">${esc(all[0]?.cap || b.picNote || "")}</p></div></div>
  ${gs.length ? `<div class="seg big" role="group" aria-label="사진 종류">${gs.map((g, i) => `<button data-a="innTab" data-c="${i}" aria-pressed="${i === +group}">${esc(g.title)}</button>`).join("")}</div>${gs.map((g, i) => `<div class="part" data-g="${i}"${i === +group ? "" : " hidden"}><dl class="fac">${(g.list || []).map(([h, t]) => `<div><dt>${esc(h)}</dt><dd>${esc(t)}</dd></div>`).join("")}</dl>${/^https:/.test(g.url || "") ? `<div class="acts"><a class="btn" href="${esc(g.url)}" target="_blank" rel="noopener">${icon("web")}${g.shots?.length ? "공식 홈페이지" : "공식 홈페이지에서 사진 보기"}</a></div>` : ""}</div>`).join("")}` : ""}
  <h2>예약 내용</h2><p class="mute">${esc(b.when || "")}</p>${due(b)}${b.detail ? `<p style="margin-top:12px">${esc(b.detail)}</p>` : ""}${b.addr ? `<p class="addr" lang="it" style="margin-top:14px">${esc(b.addr)}</p>` : ""}${goStay(b)}${acts({ ...b, it: b.name || b.it })}
  ${(b.services || []).map(([h, l]) => `<h2>${esc(h)}</h2><ul class="look">${l.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`).join("")}
  ${inn.length ? `<h2>${inn.every(x => x.off_site) ? "숙소와 함께하는 식당" : "숙소 안 식당과 바"}</h2>${rail(inn.map(x => [x, x.off_site ? gap(b, x) : 0]))}` : ""}
  ${close.length ? `<h2>걸어서 10분 안</h2>${rail(close)}` : ""}${shop.length ? `<h2>장 볼 곳</h2>${rail(shop)}` : ""}
  ${shots(id)}<div class="acts"><button class="btn" data-a="upload" data-id="${esc(id)}">${icon("album")}사진 올리기</button><button class="btn" data-a="bkEdit" data-id="${esc(id)}">숙소 정보 바꾸기</button></div>${b.credit ? `<p class="credit">${esc(b.credit)}</p>` : ""}`, "inn:" + id, () => hotelSheet(id));
  const st = $("sheet").querySelector(".strip"); if (st) { st.addEventListener("scroll", () => innAt(st), { passive: true }); if (+group) A.innTab({ c: group }); }
}
// 사진을 누르면 자르지 않은 사진을 위아래로 이어서 본다
function innAll(id, k) {
  const b = innOf(books().find(x => x.id === id)); let n = -1;
  sheet(shead("숙소 사진", esc(bkName(b))) + `<div class="acts"><button class="btn" data-a="booking" data-id="${esc(id)}">숙소 정보로 돌아가기</button></div>${b.gallery.filter(g => g.shots?.length).map(g => `<h2>${esc(g.title)}</h2>${g.shots.map(([i, cap, w, h]) => `<figure data-n="${++n}">${keptImg(i).replace("<img", `<img style="aspect-ratio:${+w}/${+h}"`)}<figcaption>${esc(cap)}</figcaption></figure>`).join("")}`).join("")}${b.credit ? `<p class="credit">${esc(b.credit)}</p>` : ""}`, "shots:" + id, () => innAll(id, 0));
  const f = +k && $("sheet").querySelector(`[data-n="${+k}"]`); if (f) $("sheet").scrollTop += f.getBoundingClientRect().top - $("sheet").getBoundingClientRect().top - 24;
}
const innTab = i => { const s = $("sheet"); s.querySelectorAll("[data-a=innTab]").forEach(x => x.setAttribute("aria-pressed", x.dataset.c === i)); s.querySelectorAll(".part").forEach(x => { x.hidden = x.dataset.g !== i; }); };
const innAt = st => { const e = st.children[Math.round(st.scrollLeft / st.clientWidth)], c = $("sheet").querySelector(".cap"); if (!e || c.dataset.k === e.dataset.cap + e.dataset.g) return; c.dataset.k = e.dataset.cap + e.dataset.g; c.textContent = e.dataset.cap; innTab(e.dataset.g); };

/* ── 명소: 볼거리, 먹을거리, 할 거리, 산책, 근교를 한 메뉴에 모은다. 담으면 내 스케줄로 간다 ── */
const KIND = { see: ["see", "See", "볼거리"], eat: ["food", "Eat", "먹을거리"], do: ["star", "Do", "할 거리"], walk: ["foot", "Walk", "산책"], trip: ["route", "Trip", "근교"], dine: ["chef", "Michelin", "미슐랭"], fav: ["thumb", "Best", "소문난 맛집"], shop: ["shop", "Shop", "장 볼 곳"], gift: ["gift", "Shop", "살 만한 것"] };
const FOOD = { fav: "소문난 맛집", dine: "미슐랭", eat: "꼭 맛볼 것" }; // Eat 하나로 모아 보여 주고 안에서 나눈다
const SHOP = { gift: "살 만한 것", shop: "장 볼 곳" }; // 선물과 장보기는 Shop 하나로 모은다
const SECT = ["see", "fav", "dine", "eat", "do", "walk", "trip", "gift", "shop"];
const ROUTE = ["roma", "firenze", "bologna", "modena", "milano", "verona", "venezia"];
const mix = l => { const n = {}; return l.map(x => [n[x.kind] = (n[x.kind] || 0) + 1, x]).sort((a, b) => a[0] - b[0]).map(x => x[1]); }; // 종류를 번갈아 섞는다
let lastCity = "";
const poolOf = id => POOL.find(x => x.id === id);
const PARTS = [["오전", "09:00"], ["점심", "12:00"], ["오후", "14:00"], ["저녁", "18:30"]];
/* 직접 넣는 카드(식사, 휴식 등). 스케줄 칸 안에 이름과 메모까지 함께 둔다. id는 x-로 시작한다 */
const OWN = { meal: ["food", "식사", "예: 점심, 트라토리아"], cafe: ["cafe", "카페", "예: 젤라토 한 컵"], rest: ["rest", "휴식", "예: 숙소에서 낮잠"], shop: ["shop", "쇼핑", "예: 선물 사기"], move: ["car", "이동", "예: 숙소로 돌아가기"], etc: ["star", "그 밖에", "예: 가족사진 찍기"] };
const cardOf = m => poolOf(m.item) || (/^x-[a-z0-9]+$/.test(m.item) && OWN[m.kind] ? { id: m.item, own: true, kind: m.kind, name: esc(m.title || OWN[m.kind][1]), it: "", addr: m.addr || "", cityIt: cityOf(T.days.find(d => d.date === m.date)?.city)?.it || "", off: [] } : null);
const ownOf = id => { const p = S.get("plans", {}), l = [mineOf(), ...Object.keys(p)].map(w => p[w]?.[id]).filter(Boolean); return l[0] ? { ...l[0], item: id } : null; };
const eventOf = id => allEvents().find(e => e.id === id);
const nameOf = (id, d) => { const o = ownOf(id), e = !poolOf(id) && !o && eventOf(id); return poolOf(id)?.name || (o && cardOf(o)?.name) || (e ? esc(e.title) : esc(d || "")); };
const planOf = who => Object.entries(S.get("plans", {})[who] || {}).map(([item, v]) => ({ ...v, at: "", item })).filter(x => cardOf(x) && T.days.some(d => d.date === x.date) && /^\d\d:\d\d$/.test(x.time) && (!x.about || PARTS.some(p => p[0] === x.about))).sort((a, b) => a.date + a.time < b.date + b.time ? -1 : 1);
const daysFor = x => T.days.filter((d, i) => { const c = cityOf(d.city)?.it, prev = cityOf(T.days[i - 1]?.city)?.it; return c === x.cityIt || d.also?.includes(x.cityIt) || (c && prev === x.cityIt && c !== x.cityIt); }).filter(d => !d.skip?.includes(x.city));
const closed = (x, date) => x.off.includes(new Date(date + "T12:00Z").getUTCDay());
const meal = x => !x.type || ["식당", "피자"].includes(x.type); // 카페, 빵집, 젤라토 가게는 점심 대신 낮이라고 적는다
const opens = (x, date) => { const h = x.hours?.[new Date(date + "T12:00Z").getUTCDay()] || ""; return [h.includes("L") && (meal(x) ? "점심" : "낮"), h.includes("D") && "저녁"].filter(Boolean).join(", "); };
const away = (x, date) => ((x.hours || x.open) && T.away?.[`${date} ${x.city}`]) || "";
const plan = () => planOf(mineOf());
const inPlan = id => plan().find(x => x.item === id);
/* 가족이 담은 곳: 같은 날 같은 곳은 한 줄로 묶고, 한 번 눌러 같은 시간으로 따라 담는다 */
const famPlan = () => members().flatMap(who => planOf(who).map(m => ({ ...m, who }))).sort((a, b) => a.date + a.time < b.date + b.time ? -1 : a.date + a.time > b.date + b.time ? 1 : ganada(a.who, b.who));
const group = l => Object.values(l.reduce((o, m) => { (o[m.date + m.item] ||= { ...m, all: [] }).all.push(m); return o; }, {}));
const when = m => m.about || m.time;
const whoText = l => l.every(m => when(m) === when(l[0])) ? l.map(m => m.who).sort(ganada).join(", ") : l.slice().sort((a, b) => ganada(a.who, b.who)).map(m => `${m.who}\u00a0${when(m)}`).join(", ");
/* ── 찜과 정하기 ──
   wish/<이름>/<장소> 1 또는 0: 가고 싶은 곳. 스케줄에 담은 곳도 찜으로 센다
   pick/<날짜.때>/<이름>/<장소> 1 또는 0: 그 자리에서 고른 것. 없으면 찜을 그대로 따른다
   fix/<날짜.때> 또는 fix/<날짜.때>/<장소> "장소|정한 사람|시각": 함께 가기로 한 곳. 식사는 한 곳, 나머지는 여러 곳 */
const SLOT = { ...Object.fromEntries(PARTS), 밤: "21:00" }, MEAL = ["점심", "저녁"];
const look = () => {
  if (eye) return eye;
  const w = S.get("wish", {}), p = S.get("pick", {}), has = Object.fromEntries(members().map(m => [m, new Set(planOf(m).map(x => x.item))]));
  const wish = (who, id) => !!(w[`${who}/${id}`] ?? has[who]?.has(id));
  return eye = { wish, pick: (s, who, id) => !!(p[`${s}/${who}/${id}`] ?? wish(who, id)), fix: S.get("fix", {}) };
};
const fans = id => members().filter(m => look().wish(m, id));
const slotsOf = d => (d.slots || []).map(([part, city, out = []]) => ({ id: `${d.date}.${part}`, date: d.date, part, city, meal: MEAL.includes(part), who: members().filter(m => !out.includes(m)) }));
const allSlots = () => T.days.flatMap(slotsOf), slotOf = id => allSlots().find(s => s.id === id), slotName = s => `${C.fmt(s.date)} ${s.part}`;
const rawFix = s => Object.entries(look().fix).filter(([k]) => k === s.id || k.startsWith(s.id + "/")).map(([key, v]) => { const [item, by, time] = String(v).split("|"); return { key, item, by, slot: s, date: s.date, about: time ? "" : s.part, time: time || SLOT[s.part], fix: true }; }).filter(m => poolOf(m.item));
const allFix = () => (look().all ||= T.days.flatMap(d => ordered(slotsOf(d).flatMap(rawFix))));
const fixOf = s => allFix().filter(m => m.slot.id === s.id);
/* ── 동선: 때의 순서는 지키고, 같은 때 안에서는 걷는 거리가 가장 짧은 순서로 놓는다. 시각을 적은 곳끼리는 시각 순서를 지킨다 ── */
const STEP = Object.keys(SLOT), partOf = m => m.slot?.part || m.about || STEP[[["11:30", 0], ["14:00", 1], ["17:30", 2], ["20:30", 3]].find(([t]) => m.time < t)?.[1] ?? 4];
const gap = (a, b) => a?.lat && b?.lat ? dist({ lat: a.lat, lon: a.lon }, b) * 1.3 : 0; // 길은 직선보다 30%쯤 길다고 본다
const FAR = 2000, mins = m => Math.max(1, Math.round(m / 70)), kmText = m => `${(m / 1000).toFixed(1)}km`;
const walkText = m => m > 40000 ? "다른 도시로 이동" : m > FAR ? `약 ${kmText(m)}, 걷기에는 멉니다` : `걸어서 ${mins(m)}분쯤`;
function shortest(l, from, to) { // l은 {x, t}. t가 있으면 시각 순서를 지킨다
  if (l.length < 2) return l; let best = null, min = Infinity;
  const go = (path, left, len, last, t) => {
    if (len >= min) return; if (!left.length) { const e = len + (to ? gap(last, to) : 0); if (e < min) { min = e; best = path; } return; }
    for (const c of left) if (!c.t || left.every(o => !o.t || o.t >= c.t)) go([...path, c], left.filter(o => o !== c), len + (last ? gap(last, c.x) : 0), c.x, c.t || t);
  };
  if (l.length <= 8) go([], l, 0, from, "");
  else { best = []; let left = [...l], last = from; while (left.length) { const c = left.filter(c => !c.t || left.every(o => !o.t || o.t >= c.t)).sort((a, b) => gap(last, a.x) - gap(last, b.x))[0]; best.push(c); last = c.x; left = left.filter(o => o !== c); } }
  return best;
}
function ordered(l) {
  const out = [], by = STEP.map(k => l.filter(m => partOf(m) === k)); let last = null, at = "";
  by.forEach((g, i) => { const next = by.slice(i + 1).find(n => n.length), to = next?.length === 1 ? cardOf(next[0]) : null;
    for (const c of shortest(g.map(m => ({ m, x: cardOf(m) || {}, t: m.about ? "" : m.time })), last, to)) { const time = c.m.about ? SLOT[c.m.about] || c.m.time : c.m.time; at = time > at ? time : at; out.push({ ...c.m, at }); if (c.x.lat) last = c.x; } });
  return out;
}
const near1 = (x, l) => l.map(o => [o, gap(x, o)]).filter(([, m]) => m).sort((a, b) => a[1] - b[1])[0]; // 가장 가까운 곳
const dayStops = date => ordered([...sched(mineOf()).filter(m => m.date === date), ...allEvents().filter(e => e.date === date && e.todo && poolOf(e.todo)).map(e => ({ item: e.todo, date, time: e.time, about: "" }))]);
function bundles(l) { // 후보 가운데 걸어서 15분 안에 모인 곳끼리 묶는다
  const out = []; let left = l.filter(c => c.x.lat);
  while (left.length > 1) { const a = left[0], g = [a, ...left.slice(1).filter(c => gap(a.x, c.x) <= 1050).sort((p, q) => gap(a.x, p.x) - gap(a.x, q.x)).slice(0, 3)]; left = left.filter(c => !g.includes(c)); if (g.length > 1) out.push(shortest(g, null, null)); }
  return out;
}
const legs = l => l.slice(1).reduce((n, c, i) => n + gap(l[i].x, c.x), 0);
const booked = x => T.bookings.find(b => b.todo === x.id); // 이미 예약한 식당은 찜이나 후보에 넣지 않는다
const isSip = x => ["바", "와인바"].includes(x.type) || [x, ...(x.also || [])].some(a => a.why === "sip") || ["buchette", "aperitivo", "cicchetti"].includes(x.id);
const isMeal = x => x.hours ? meal(x) || x.type === "샌드위치" : x.kind === "eat" && !isSip(x) && x.id !== "gelato";
const fits = (x, s) => {
  if (x.city !== s.city || SHOP[x.kind] || booked(x) || closed(x, s.date)) return false;
  const h = x.hours?.[new Date(s.date + "T12:00Z").getUTCDay()];
  if (s.part === "밤") return isSip(x) && (h == null || h.includes("D"));
  if (s.meal) return isMeal(x) && (h == null || h.includes(s.part === "점심" ? "L" : "D"));
  return x.hours ? !meal(x) && h.includes("L") : true;
};
const cands = s => { // 후보: 이미 어딘가에 정한 곳은 빼고, 고른 사람이 많은 순서로
  const done = new Set(allFix().map(m => m.item)), l = POOL.filter(x => !done.has(x.id) && fits(x, s)).map(x => ({ x, who: s.who.filter(m => look().pick(s.id, m, x.id)) }));
  return { on: l.filter(c => c.who.length).sort((a, b) => b.who.length - a.who.length), rest: l.filter(c => !c.who.length && (x => x.hours || !["eat", "trip"].includes(x.kind))(c.x)) };
};
const fixFor = who => allFix().filter(m => !members().includes(who) || m.slot.who.includes(who));
const sched = who => { const f = fixFor(who); return [...f, ...planOf(who).filter(m => !f.some(k => k.item === m.item && k.date === m.date))].sort(byTime); };
const byTime = (a, b) => { const p = a.date + (a.at || a.time), q = b.date + (b.at || b.time); return p < q ? -1 : p > q ? 1 : 0; };
const slotRow = s => {
  const f = fixOf(s), { on } = f.length && s.meal ? { on: [] } : cands(s), n = on.length;
  return f.map(planRow).join("") + (f.length && !n ? "" : `<li><button class="row slot" data-a="go" data-to="slot/${s.id}"><span class="time">${f.length ? "" : s.part}</span><span class="grow"><h3>${f.length ? `후보 ${n}곳 더 보기` : `후보 ${n}곳`}</h3><p class="small mute">${on.slice(0, 2).map(c => `${c.x.name} ${c.who.length}명`).join(", ")}</p></span>${icon("arrow")}</button></li>`);
};
// 하루의 자리들: 정했거나 후보가 있는 때는 줄로, 아직 빈 때는 이름만 한 줄로 모은다
const slotList = d => {
  const l = slotsOf(d), none = l.filter(s => !fixOf(s).length && !cands(s).on.length), full = l.filter(s => !none.includes(s));
  return (full.length ? `<ul>${full.map(slotRow).join("")}</ul>` : "") + (none.length ? `<p class="small mute none">아직 후보가 없는 때</p><div class="seg">${none.map(s => `<button data-a="go" data-to="slot/${s.id}" aria-label="${slotName(s)} 고르기">${s.part}</button>`).join("")}</div>` : "");
};
const wishBtn = x => { const on = look().wish(mineOf(), x.id); return booked(x) ? "" : `<button class="btn main wish" data-a="wish" data-id="${x.id}" aria-pressed="${on}">${icon("heart")}${on ? "찜했습니다" : "가고 싶어요"}</button>`; };
const openSlots = () => allSlots().filter(s => s.date >= today() && !fixOf(s).length);
const dayPlan = d => dayPlan0(d).filter(m => !allFix().some(k => k.item === m.item && k.date === m.date));
const dayPlan0 = d => T.demo || !members().length ? plan().filter(m => m.date === d) : group([...famPlan(), ...(members().includes(mineOf()) ? [] : plan())].filter(m => m.date === d));
const mateBtn = m => { const x = inPlan(m.item); return x?.date === m.date ? "" : `<button class="mate" data-a="mate" data-id="${m.item}" data-c="${m.date}|${m.time}|${m.about || ""}" aria-label="${cardOf(m).name} 같이 가기">같이 가기</button>`; };
const dcard = (x, far) => { // far 를 글자로 주면 동네 대신 그 말을 적는다
  const m = inPlan(x.id), k = allFix().find(f => f.item === x.id), fam = fans(x.id), on = look().wish(mineOf(), x.id), bk = booked(x);
  const note = k ? `${icon("check")}${slotName(k.slot)} 확정` : m ? `${icon("check")}${C.fmt(m.date)} ${m.about || m.time}` : fam.length ? `${icon("heart")}${esc(fam.length > 2 ? `가족 ${fam.length}명` : fam.join(", "))}` : found()[x.id] ? "다녀온 곳" : bk ? `${esc(bk.when.replace(/ .요일/, ""))} 예약` : "";
  return `<div class="dc${m || k ? " has" : ""}"><button class="pc" data-a="item" data-id="${x.id}">${pic(x.id)}<span class="t">${x.hours ? aw(x) : `<i class="k" title="${KIND[x.kind][1]}">${icon(KIND[x.kind][0])}</i>`}${x.name}<small lang="it">${esc(x.it)}</small>${typeof far === "string" ? `<small>${far}</small>` : ""}${note ? `<small class="in">${note}</small>` : typeof far === "string" ? "" : x.area ? `<small>${x.area}</small>` : ""}</span></button>${bk ? "" : `<button class="add${on ? " on" : ""}" data-a="wish" data-id="${x.id}" aria-pressed="${on}" aria-label="${x.name} 찜하기">${icon("heart")}</button>`}</div>`;
};
const addBtn = x => { const m = inPlan(x.id); return daysFor(x).length ? `<button class="btn" data-a="add" data-id="${x.id}">${icon("cal")}${m ? `${C.fmt(m.date)} ${m.about || m.time}에 담음` : "날짜 정해 담기"}</button>` : ""; };
function addSheet(id, date, about) {
  const x = poolOf(id), m = inPlan(id), ds = daysFor(x); if (!ds.length) return toast("이 도시에 머무는 날이 아직 없습니다");
  const d = ds.find(k => k.date === (date || m?.date)) || ds.find(k => k !== T.days[0] && !closed(x, k.date) && !away(x, k.date) && cityOf(k.city)?.it === x.cityIt) || ds.find(k => !closed(x, k.date) && !away(x, k.date)) || ds[0], a = about ?? (m ? m.about : x.hours ? (opens(x, d.date).includes("저녁") && meal(x) ? "저녁" : meal(x) ? "점심" : "오후") : "오전");
  sheet(shead(`${x.name} <span class="mute" lang="it">${esc(x.it)}</span>`, "내 스케줄에 넣기") + `<h3 style="margin-top:22px">언제 갈까요?</h3><div class="seg">${ds.map(k => `<button data-a="pickDay" data-id="${id}" data-c="${k.date}" aria-pressed="${k === d}">${C.fmt(k.date)} ${C.dow(k.date)}</button>`).join("")}</div>
  <div class="seg">${PARTS.map(([n]) => `<button data-a="pickPart" data-id="${id}" data-c="${n}" aria-pressed="${n === a}">${n}</button>`).join("")}</div>
  ${d.late ? `<p class="mute" style="margin-top:14px">${esc(d.late)}</p>` : ""}${closed(x, d.date) ? `<p class="red" style="margin-top:14px">${C.dow(d.date)}요일에는 보통 쉽니다. 다른 날을 고르거나 문을 여는지 먼저 확인하세요.</p>` : x.hours && !opens(x, d.date).includes(a === "저녁" ? "저녁" : meal(x) ? "점심" : "낮") ? `<p class="red" style="margin-top:14px">이날은 ${opens(x, d.date)}에만 엽니다.</p>` : ""}${d.free?.includes(id) ? `<p class="mute" style="margin-top:14px">무료입장일이라 예약을 받지 않고 줄이 깁니다.</p>` : ""}
  ${away(x, d.date) ? `<p class="mute" style="margin-top:14px">${away(x, d.date)}입니다.</p>` : ""}
  <form data-f="plan" data-id="${id}" data-date="${d.date}" data-about="${esc(a)}"><label for="pt">정확한 시간 (선택)</label><input id="pt" type="time" value="${m && !m.about && about == null ? m.time : ""}"><div class="acts"><button class="btn main wide">${m ? "바꾸기" : "넣기"}</button>${m ? `<button type="button" class="btn" data-a="unplan" data-id="${id}">빼기</button>` : ""}</div></form>`);
}
const planRow = m => { const x = cardOf(m), shot = x.own && album.find(a => a.place === x.id), b = m.all && mateBtn(m); return `<li class="row plan"><button class="grow" style="display:flex;gap:18px" data-a="item" data-id="${x.id}"><span class="time">${m.about || m.time}</span>${x.own ? `<span class="ph${shot ? " th" : " ic"}">${shot ? imgOf(shot) : icon(OWN[x.kind][0])}</span>` : `<span class="ph${x.hours && !hasPic(x.id) ? " ic" : ""}">${x.hours && !hasPic(x.id) ? icon(mark1(x)) : pic(x.id)}</span>`}<span class="grow"><h3>${x.name}</h3>${m.fix ? `<p class="small win">함께 가기로 했습니다</p>` : m.all ? `<p class="small mute">${esc(whoText(m.all))}</p>` : x.own ? (x.addr ? `<p class="small mute">${esc(x.addr)}</p>` : "") : `<p class="small mute" lang="it">${esc(x.it)}</p>`}${closed(x, m.date) ? `<p class="small red">쉬는 날일 수 있습니다</p>` : ""}</span></button>${m.fix ? `<button class="edit" data-a="go" data-to="slot/${m.slot.id}" aria-label="${slotName(m.slot)} 다시 정하기">${icon("cal")}</button>` : b || `<button class="edit" data-a="${x.own ? "ownEdit" : "add"}" data-id="${x.id}" aria-label="${x.name} 시간 바꾸기">${icon("cal")}</button>`}</li>`; };

/* 직접 넣는 카드: 종류 고르기, 적기, 보기 */
function dayAdd(date) {
  const d = T.days.find(x => x.date === date), c = POOL.find(x => x.cityIt === cityOf(d.city)?.it)?.city;
  sheet(shead(`${C.fmt(date)} ${C.dow(date)}요일`, "무엇을 넣을까요?") + `<ul class="tiles" style="margin-top:20px">${c ? link("sight", "명소", "spots/" + c) : ""}${Object.entries(OWN).map(([k, v]) => `<li><button class="tile" data-a="own" data-id="${k}" data-c="${date}">${icon(v[0])}<span>${v[1]}</span></button></li>`).join("")}</ul>`);
}
let draft = null;
function ownForm(o) {
  draft = o; const k = OWN[o.kind], old = o.item && inPlan(o.item);
  sheet(shead(k[1], old ? "바꾸기" : "내 스케줄에 넣기") + `<form data-f="own"><label for="ot">이름</label><input id="ot" maxlength="40" autocomplete="off" placeholder="${k[2]}" value="${esc(o.title || "")}">
  <h3 style="margin-top:26px">언제인가요?</h3><div class="seg">${T.days.map(d => `<button type="button" data-a="ownSet" data-id="date" data-c="${d.date}" aria-pressed="${d.date === o.date}">${C.fmt(d.date)} ${C.dow(d.date)}</button>`).join("")}</div>
  <div class="seg">${PARTS.map(([n]) => `<button type="button" data-a="ownSet" data-id="about" data-c="${n}" aria-pressed="${n === o.about}">${n}</button>`).join("")}</div>
  <label for="oh">정확한 시간 (선택)</label><input id="oh" type="time" value="${o.about ? "" : o.time || ""}">
  <label for="oa">장소나 주소 (선택)</label><input id="oa" maxlength="120" autocomplete="off" value="${esc(o.addr || "")}">
  <label for="on">기록 (선택)</label><textarea id="on" maxlength="500" placeholder="무엇을 먹었는지, 어땠는지 남겨 두세요">${esc(o.note || "")}</textarea>
  <div class="acts"><button class="btn main wide">${old ? "저장" : "넣기"}</button>${old ? `<button type="button" class="btn" data-a="unplan" data-id="${o.item}">빼기</button>` : ""}</div></form>`);
}
const ownRead = () => ({ ...draft, title: $("ot").value.trim(), addr: $("oa").value.trim(), note: $("on").value.trim(), time: $("oh").value });
const shots = id => { const l = album.filter(a => a.place === id); return l.length ? `<h2>우리 가족 사진</h2><div class="grid">${l.map(thumb).join("")}</div>` : ""; };
function ownView(o) {
  const x = cardOf(o), mine = inPlan(o.item), gs = group(famPlan().filter(m => m.item === o.item)), notes = famPlan().filter(m => m.item === o.item && m.note).concat(mine && !members().includes(mineOf()) && mine.note ? [{ ...mine, who: "" }] : []);
  sheet(shead(x.name, `${OWN[o.kind][1]}, ${C.fmt(o.date)} ${when(o)}`) + `${gs.length ? `<ul style="margin-top:12px">${gs.map(g => `<li class="row mt"><span class="grow"><h3>${esc(whoText(g.all))}</h3><p class="small mute">${C.fmt(g.date)}</p></span>${mateBtn(g)}</li>`).join("")}</ul>` : ""}
  ${[...new Map(notes.map(n => [n.note, n])).values()].map(n => `<p class="story" style="white-space:pre-line">${esc(n.note)}</p>${n.who ? `<p class="small mute">${esc(n.who)}</p>` : ""}`).join("")}
  <div class="acts"><button class="btn main" data-a="upload" data-id="${o.item}">${icon("album")}사진 올리기</button>${mine ? `<button class="btn" data-a="ownEdit" data-id="${o.item}">${icon("cal")}${mine.note ? "바꾸기" : "시간과 기록"}</button>` : ""}</div>
  ${shots(o.item)}${x.addr ? `<p style="margin-top:20px">${esc(x.addr)}</p>${acts({ addr: x.addr.includes(x.cityIt) ? x.addr : `${x.addr}, ${x.cityIt}` })}` : ""}`);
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
    if (tab() === "fx" && !typing()) render();
  } catch { if (force) toast("환율을 받지 못했어요"); }
}
const WX = c => c === 0 ? "맑음" : c <= 2 ? "구름 조금" : c === 3 ? "흐림" : c <= 48 ? "안개" : c <= 57 ? "이슬비" : c <= 67 ? "비" : c <= 77 ? "눈" : c <= 82 ? "소나기" : c <= 86 ? "눈" : "뇌우";
/* 날씨: 여행일이 예보 범위(16일)에 들면 그날의 도시 날씨를, 그 전에는 지금 날씨와 5월 평년값을 보여준다 */
const wxDays = () => { const t = today(); return T.days.filter(d => d.city && d.date >= t && C.gap(t, d.date) < 16).map(d => [d, cityOf(d.to || d.city)]); };
async function loadWx() {
  const l = [...new Set([...wxDays().map(x => x[1]), nowCity()])].filter(c => c && !(Date.now() - (S.get("wx:" + c.id, null)?.now ? S.get("wx:" + c.id).at : 0) < 3 * 36e5)); if (!l.length) return;
  await Promise.all(l.map(async c => { try {
    const j = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=${encodeURIComponent(T.tz)}&forecast_days=16`)).json(), d = j.daily, r = x => x == null ? null : Math.round(x);
    S.set("wx:" + c.id, { at: Date.now(), now: [r(j.current.temperature_2m), j.current.weather_code], days: d.time.map((t, i) => [t, d.weather_code[i], r(d.temperature_2m_max[i]), r(d.temperature_2m_min[i]), d.precipitation_probability_max[i]]) });
  } catch { /* 연결이 없으면 저장된 날씨를 그대로 보여준다 */ } }));
  if (tab() === "home" && !typing()) render();
}
const nowCity = () => { const t = today(); const d = T.days.find(x => x.date >= t) || T.days[0]; return d ? cityOf(d.city) : T.cities[0]; };
const wxHtml = () => {
  const l = wxDays().map(([d, c]) => [d, c, S.get("wx:" + c.id, null)?.days?.find(x => x[0] === d.date)]).filter(x => x[2]?.[2] != null), c = nowCity(), w = S.get("wx:" + c?.id, null), cl = T.climate;
  if (l.length) return `<h2>여행 날씨</h2><div class="wx">${l.map(([d, c, x]) => `<div>${+d.date.slice(8)}일 ${esc(c.name)}<b>${x[2]}° / ${x[3]}°</b>${WX(x[1])}${x[4] != null ? `<br><span class="mute">비 ${x[4]}%</span>` : ""}</div>`).join("")}</div><p class="small mute">날짜가 가까워질수록 정확해집니다.</p>`;
  const now = w?.now && Date.now() - w.at < 12 * 36e5 ? `<h2>현재 ${esc(c.name)} 날씨</h2><p>${w.now[0]}°, ${WX(w.now[1])}</p>` : "";
  return now + (cl && today() < T.start ? `<h2>5월 평년 날씨</h2><dl class="kv plain">${T.cities.filter(c => cl[c.id]).map(c => `<div><dt>${esc(c.name)}</dt><dd>낮 ${cl[c.id][0]}°, 밤 ${cl[c.id][1]}°</dd></div>`).join("")}</dl><p style="margin-top:14px">낮에는 얇은 긴팔이나 반팔이면 되고, 아침저녁에 걸칠 겉옷이 필요합니다. 한 달에 ${Math.min(...Object.values(cl).map(x => x[2]))}~${Math.max(...Object.values(cl).map(x => x[2]))}일은 비가 오니 접는 우산도 챙기세요.</p><p class="small mute" style="margin-top:8px">1991~2020년 5월 평균입니다. 여행 날짜의 예보는 출발 2주쯤 전부터 여기에 나옵니다.</p>` : "");
};

/* ── 공통 조각 ── */
const evRow = (e, withDate) => {
  const past = Date.now() - e.at > 90 * 6e4; // 시작하고 1시간 30분이 지나면 연하게
  return `<li class="row${past ? " past" : ""}"><button class="grow" style="display:flex;gap:18px" data-a="event" data-id="${esc(e.id)}"><span class="time">${esc(e.about || e.time || "")}${TZ[e.tz] ? `<br><span class="small mute">${TZ[e.tz]}</span>` : ""}</span>
  <span class="grow"><h3>${esc(e.title)}</h3><p class="small mute">${withDate ? `${C.fmt(e.date)} ${C.dow(e.date)}요일` : e.who ? esc(e.who.join(", ")) : esc(e.it || "")}</p></span></button></li>`;
};
const tagOf = s => s ? `<span class="tag ${s === STS[0] ? "need" : s === STS[1] ? "wait" : ""}">${esc(s)}</span>` : "";
const due = b => {
  if (!b.deadline) return ""; const n = C.gap(today(), b.deadline.date);
  return `<p class="small ${n >= 0 && n <= 7 ? "red" : "mute"}">${esc(b.deadline.label)} ${C.fmt(b.deadline.date)}${n < 0 ? " (지남)" : n === 0 ? " (오늘)" : ` (${n}일 남음)`}</p>`;
};
const link = (name, text, go) => `<li><button class="tile" data-a="go" data-to="${go}">${icon(name)}<span>${text}</span></button></li>`;
const top = (t, p, right) => `<header class="top"><div><h1>${t}</h1>${p ? `<p>${p}</p>` : ""}</div>${right || ""}</header>`;
const round = (name, label, to, n) => `<button class="rb" data-a="go" data-to="${to}" aria-label="${label}">${icon(name)}${n ? `<b>${n}</b>` : ""}</button>`;
const cover = (id, kick, t, right) => `<header class="cover">${pic(id)}<div class="cr">${right || ""}</div><div>${kick ? `<p class="kick">${kick}</p>` : ""}<h1>${t}</h1></div></header>`;
const tipCard = (t, when) => `<article class="tip"><p class="tl">${icon("bulb")}꿀팁${when ? `<span>${when}</span>` : ""}</p><h3>${esc(t.title)}</h3><p>${esc(t.text)}</p></article>`;
const tipRail = (l, when) => l.length ? `<div class="tips${l.length === 1 ? " one" : ""}">${l.map(t => tipCard(t, when?.(t))).join("")}</div>` : "";
const onlyHere = `<p class="small mute" style="margin-top:12px">이 기기에만 저장됩니다.</p>`;

/* ── 화면 ── */
let slotMore = "";
/* 하루 이동: 걷는 거리, 타는 시간, 쉬는 때, 계단과 오르막을 모아 부모님께 무리가 없는지 본다 */
const HARD = { spagna: "긴 계단이 있습니다", "duomo-fi": "돔에 오르면 계단이 460개가 넘습니다", "duomo-mi": "옥상에는 계단 구간이 있습니다", sanpietro: "돔에 오르면 계단이 많습니다", pisa: "탑에 오르면 계단이 많습니다", foro: "울퉁불퉁한 돌길이고 그늘이 적습니다", campidoglio: "언덕까지 오르막입니다", gianicolo: "오르막이라 갈 때는 택시나 버스가 편합니다", aventino: "언덕까지 오르막입니다", appia: "돌길이 울퉁불퉁합니다", popolo: "핀초 언덕까지 계단입니다", michelangelo: "걸어서 가면 오르막이 깁니다", miniato: "언덕 위라 오르막과 계단이 있습니다", fiesole: "언덕 마을이라 비탈길이 많습니다", boboli: "그늘이 적고 오르막이 있습니다", siena: "비탈진 골목이 많습니다", gimignano: "비탈진 골목이 많습니다", bellagio: "계단 골목이 많습니다" };
const resty = x => x.own ? ["cafe", "rest"].includes(x.kind) : x.id === "villab" || x.id === "gelato" || (!!x.type && !["식당", "피자", "샌드위치"].includes(x.type));
const hm = n => [Math.floor(n / 60) && `${Math.floor(n / 60)}시간`, n % 60 && `${n % 60}분`].filter(Boolean).join(" ");
function pace(d) {
  const xs = dayStops(d.date).map(cardOf).filter(Boolean); let walk = 0, far = 0, last = null;
  for (const x of xs) if (x.lat) { const m = gap(last, x); if (m > FAR) far += m <= 40000; else walk += m; last = x; }
  const ride = allEvents().filter(e => e.date === d.date && e.mins && forMe(e)).reduce((n, e) => n + e.mins, 0), rest = xs.filter(resty).length, hard = xs.filter(x => HARD[x.id]), see = xs.filter(x => !x.own && !x.hours && !resty(x)).length;
  const why = [walk > 5000 && "걷는 거리가 5km를 넘습니다", see > 4 && "명소가 다섯 곳 이상입니다", xs.length > 2 && !rest && "쉬는 시간이 없습니다", hard.length > 1 && "계단이나 오르막이 두 곳 이상입니다", ride >= 240 && "타고 이동하는 시간이 4시간을 넘습니다"].filter(Boolean);
  return { n: xs.length, walk, far, ride, rest, hard, why };
}
const paceHtml = d => {
  const p = pace(d); if (p.n < 2 && !p.ride && !p.hard.length) return "";
  return `<h2>부모님과 다니기</h2><p>${["무리 없는 하루입니다.", "대체로 괜찮지만 한 가지를 살펴보세요.", "조금 힘든 하루일 수 있습니다."][Math.min(2, p.why.length)]}</p>${p.why.length ? `<ul class="look">${p.why.map(x => `<li>${x}</li>`).join("")}</ul>` : ""}
  <dl class="kv plain">${p.n > 1 ? `<div><dt>장소 사이 걷는 거리</dt><dd>${p.walk ? `약 ${kmText(p.walk)}, ${mins(p.walk)}분` : "거의 없음"}</dd></div>` : ""}${p.far ? `<div><dt>타고 가야 하는 구간</dt><dd>${p.far}번</dd></div>` : ""}${p.ride ? `<div><dt>차나 기차를 타는 시간</dt><dd>약 ${hm(p.ride)}</dd></div>` : ""}<div><dt>휴식과 카페</dt><dd>${p.rest ? `${p.rest}번` : "없음"}</dd></div>${p.hard.map(x => `<div class="wide"><dt>${x.name}</dt><dd>${HARD[x.id]}</dd></div>`).join("")}</dl>
  ${p.rest ? "" : `<div class="acts"><button class="btn" data-a="own" data-id="rest" data-c="${d.date}">${icon("rest")}쉬는 시간 넣기</button></div>`}<p class="small mute" style="margin-top:12px">앱이 거리와 개수로 어림한 안내입니다. 명소 안에서 걷는 거리는 들어 있지 않습니다.</p>`;
};
/* 숙소로 돌아가기: 출발지를 비워 두면 지도가 지금 위치에서 길을 찾는다 */
const goStay = b => b?.addr ? `<div class="acts"><a class="btn main" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent([b.name, b.addr].filter(Boolean).join(", "))}" target="_blank" rel="noopener">${icon("stay")}숙소로 돌아가기</a></div>` : "";
function routeMap(xs) { // 위치만 줄여 그린 그림. 다른 도시로 멀리 떨어진 곳이 섞이면 그리지 않는다
  const l = xs.map((x, i) => ({ x, n: i + 1 })).filter(p => p.x?.lat), k = Math.cos(l[0].x.lat * Math.PI / 180), W = 350, H = 230, P = 30;
  if (l.some((p, i) => i && gap(l[i - 1].x, p.x) > 15000)) return "";
  const X = l.map(p => p.x.lon * k), Y = l.map(p => -p.x.lat), x0 = Math.min(...X), y0 = Math.min(...Y), w = Math.max(...X) - x0, h = Math.max(...Y) - y0, z = Math.min((W - 2 * P) / (w || 1e-9), (H - 2 * P) / (h || 1e-9));
  const pt = l.map((p, i) => ({ n: p.n, x: (W - w * z) / 2 + (X[i] - x0) * z, y: (H - h * z) / 2 + (Y[i] - y0) * z }));
  for (let r = 0; r < 40; r++) for (const a of pt) for (const b of pt) if (a !== b) { const dx = b.x - a.x || .1, dy = b.y - a.y || .1, m = Math.hypot(dx, dy); if (m < 27) { const s = (27 - m) / 2 / m; b.x += dx * s; b.y += dy * s; a.x -= dx * s; a.y -= dy * s; } } // 번호가 겹치지 않게 살짝 벌린다
  for (const a of pt) { a.x = Math.min(W - 16, Math.max(16, a.x)); a.y = Math.min(H - 16, Math.max(16, a.y)); }
  return `<svg class="rm" viewBox="0 0 ${W} ${H}" role="img" aria-label="도는 순서를 나타낸 그림. 위쪽이 북쪽입니다"><polyline points="${pt.map(a => `${a.x.toFixed(1)},${a.y.toFixed(1)}`).join(" ")}"/>${pt.map(a => `<circle cx="${a.x.toFixed(1)}" cy="${a.y.toFixed(1)}" r="13"/><text x="${a.x.toFixed(1)}" y="${(a.y + 5).toFixed(1)}">${a.n}</text>`).join("")}</svg>`;
}
const LOCK = { days: "일정", mine: "내 스케줄", route: "일정", slot: "일정", vote: "정할 것", book: "예약 현황", stay: "숙소", back: "돌아오는 길" };
const lockHtml = () => code() ? `<p style="margin-top:18px">일정을 받고 있습니다. 계속 이 화면이면 인터넷에 연결한 뒤 다시 받아 주세요.</p><div class="acts"><button class="btn main" data-a="retrip">다시 받기</button></div>` : `<p style="margin-top:18px">일정과 항공편, 예약은 가족만 볼 수 있습니다. 가족에게 받은 코드를 한 번만 입력하면 됩니다.</p><div class="acts"><button class="btn main" data-a="join">가족 코드 입력</button></div>`;
const V = {
  home() {
    const t = today(), rome = C.nowIn(T.tz), kr = C.nowIn(KR);
    let big;
    if (T.locked) big = "가족 여행"; else if (!T.start) big = "날짜를 정하는 중이에요";
    else if (t < T.start) big = `출발까지 ${C.gap(kr.date < T.start ? kr.date : T.start, T.start)}일`;
    else if (T.end && t > T.end) big = "잘 다녀왔어요";
    else big = `여행 ${C.gap(T.start, t) + 1}일째`;
    const n = allEvents().find(e => forMe(e) && e.at >= Date.now() - 6e4), day = T.days.find(d => d.date === t), bks = books();
    const urgent = bks.filter(b => b.status !== "취소" && (b.status !== DONE || b.deadline)).filter(b => b.status !== DONE || (C.gap(t, b.deadline.date) >= 0 && C.gap(t, b.deadline.date) <= 14))
      .sort((a, b) => (a.deadline?.date || "9") < (b.deadline?.date || "9") ? -1 : 1);
    const steps = [["여행 날짜", T.start && `${C.fmt(T.start)}${T.end ? " – " + C.fmt(T.end) : ""}`], ["함께 가는 사람", members().length && members().join(", ")],
      ["정해진 도시", T.cities.length && T.cities.map(c => c.name).join(", ")], ["항공편", T.bookings.some(b => b.kind === "flight") && "등록됨"], ["숙소", (l => l.length && l.every(b => b.status === DONE) && "모두 예약 완료")(stays())], ["날짜별 일정", T.days.length && T.days.every(d => d.events.length) && "완성"]];
    const c = day && cityOf(day.city), shot = here?.id || (c ? cityPhoto(c) : "hero"), at = poolOf(shot);
    return `<section class="hero">${pic(shot)}<div class="bar1 num"><span>Roma <b>${rome.time}</b></span><span>Seoul <b>${kr.time}</b></span></div>
    <div class="low"><p class="kick">${big}</p><h1 lang="it">${here ? esc(here.it) : c ? esc(c.it) : "La nostra<br>Italia"}</h1><p class="pin">${at ? `${at.name}, ${at.cityName}` : esc(T.title)}</p>
    <button class="find" data-a="go" data-to="search"><span>어디로 갈까요</span><i>${icon("search")}</i></button></div></section>
    ${n ? `<button class="next" data-a="event" data-id="${esc(n.id)}"><span class="small">다음 일정 ${n.date === t ? "" : C.fmt(n.date) + " "}<b class="num">${esc(n.about || n.time || "")}</b>${TZ[n.tz] ? ` ${TZ[n.tz]} 시각` : ""}</span><strong>${esc(n.title)}</strong>${n.who ? `<span class="small">${esc(n.who.join(", "))}</span>` : ""}</button>` : ""}
    <div class="duo"><button data-a="go" data-to="spots">${pic("vecchio")}<span>명소</span></button><button data-a="go" data-to="mine">${pic("trastevere")}<span>내 스케줄${(n => n ? ` ${n}` : "")(sched(mineOf()).length)}</span></button></div>
    ${tipRail((T.tips || []).filter(x => (x.due || x.date) >= t).sort((a, b) => (a.due || a.date) < (b.due || b.date) ? -1 : 1).slice(0, 5), x => x.due ? `${C.fmt(x.due)}까지` : C.fmt(x.date))}
    <div class="wrap">
    ${here ? `<h2>지금 계신 곳</h2><div class="rail one">${card(here)}</div>` : ""}
    ${album.length ? `<h2>최근 올린 사진</h2><div class="grid">${album.slice(0, 6).map(thumb).join("")}</div>` : ""}
    ${day ? "" : (l => l.length ? `<div class="ch" style="padding:0"><h2>함께 정할 것</h2><button class="more" data-a="go" data-to="vote">모두 보기</button></div>${(k => k.length ? `<ul>${k.slice(0, 3).map(s => `<li><button class="row slot" data-a="go" data-to="slot/${s.id}"><span class="time">${+s.date.slice(8)}일</span><span class="grow"><h3>${s.part}, 후보 ${cands(s).on.length}곳</h3><p class="small mute">${cands(s).on.slice(0, 2).map(c => `${c.x.name} ${c.who.length}명`).join(", ")}</p></span>${icon("arrow")}</button></li>`).join("")}</ul>` : `<p class="mute">명소와 식당 카드의 하트를 눌러 두면 날짜와 끼니에 맞춰 후보로 모입니다.</p>`)(l.filter(s => cands(s).on.length))}` : "")(openSlots())}
    ${day ? `${goStay(stayOn(t))}<h2>오늘, ${esc(day.title)}</h2><ul>${allEvents().filter(e => e.date === t && forMe(e)).map(e => evRow(e)).join("")}</ul>${slotsOf(day).length ? `<h2>오늘 함께 갈 곳</h2>${slotList(day)}` : ""}${(l => l.length ? `<h2>오늘 담은 곳</h2><ul>${l.map(planRow).join("")}</ul>` : "")(dayPlan(t))}` : ""}
    ${T.locked ? lockHtml() : ""}
    ${T.locked || steps.every(s => s[1]) ? "" : `<h2>여행 준비 상황</h2><ul>${steps.map(s => `<li class="row"><span class="grow"><h3>${s[0]}</h3></span><span class="${s[1] ? "" : "mute"}" style="text-align:end">${s[1] ? esc(s[1]) : "정하는 중"}</span></li>`).join("")}</ul>`}
    ${urgent.length ? `<h2>챙겨야 할 예약</h2><p class="small mute">${tally(bks)}</p><ul>${urgent.map(bkRow).join("")}</ul>` : ""}
    ${wxHtml()}
    <h2>바로 쓰기</h2><ul class="tiles">${link("ticket", "예약 현황", "book")}${link("talk", "대화 카드", "talk")}${link("list", "체크리스트", "check")}${link("phone", "긴급 연락처", "sos")}</ul></div>`;
  },
  days(arg) {
    if (!T.days.length) return top("일정") + `<div class="wrap"><div class="acts"><button class="btn" data-a="go" data-to="book">${icon("ticket")}예약 현황</button></div><div class="empty"><h3>아직 정해진 일정이 없어요</h3><p>날짜와 도시가 정해지면 여기에 하루씩 채워져요.</p></div></div>`;
    const d = T.days.find(x => x.date === arg) || T.days.find(x => x.date === today()) || T.days[0], c = cityOf(d.city);
    const stops = d.events.filter(e => e.addr).map(e => e.addr).filter((x, i, l) => x !== l[i - 1]);
    const route = stops.length > 1 ? "https://www.google.com/maps/dir/?api=1&origin=" + encodeURIComponent(stops[0]) + "&destination=" + encodeURIComponent(stops.at(-1)) + (stops.length > 2 ? "&waypoints=" + encodeURIComponent(stops.slice(1, -1).slice(0, 9).join("|")) : "") : "";
    return `<div class="days">${T.days.map((x, i) => `<button data-a="go" data-to="days/${x.date}"${x === d ? ' aria-current="date"' : ""}>${C.dow(x.date)}<b>${+x.date.slice(8)}</b>${strip(x, i)}</button>`).join("")}</div>
    ${cover(cityPhoto(c), `${T.start ? `${C.gap(T.start, d.date) + 1}일째, ` : ""}${C.fmt(d.date)}${c ? ` ${cityLabel(d)}${d.to ? "" : ` ${esc(c.it)}`}` : ""}`, esc(d.title), `${dayStops(d.date).length > 1 ? round("route", "하루 동선", "route/" + d.date) : route ? `<a class="rb" href="${esc(route)}" target="_blank" rel="noopener" aria-label="하루 동선 지도">${icon("route")}</a>` : ""}${round("cal", "내 스케줄", "mine", sched(mineOf()).length)}`)}
    ${tipRail((T.tips || []).filter(x => x.date === d.date))}
    ${d.note ? `<p class="lead">${esc(d.note)}</p>` : ""}
    <div class="wrap"><ul>${allEvents().filter(e => e.date === d.date).map(e => evRow(e)).join("")}</ul>${d.events.length || dayPlan(d.date).length ? "" : slotsOf(d).length ? "" : `<p class="lead mute" style="padding:0">함께 정한 일정은 아직 없습니다.</p>`}
    ${slotsOf(d).length ? `<h2>함께 정하기</h2>${slotList(d)}` : ""}
    ${(b => b ? `<h2>묵는 곳</h2><ul><li><button class="row" data-a="${b.addr ? "booking" : "go"}" data-id="${esc(b.id)}" data-to="stay">${icon("stay")}<span class="grow"><h3>${esc(bkName(b))}</h3><p class="small mute"${b.addr ? ' lang="it"' : ""}>${esc(b.addr || b.status)}</p></span>${icon("arrow")}</button></li></ul>` : "")(stayOn(d.date))}
    ${d.events.some(e => T.bookings.find(b => b.id === e.book)?.home) ? `<div class="acts"><button class="btn" data-a="go" data-to="back">${icon("flight")}돌아오는 길 자세히</button></div>` : ""}
    ${paceHtml(d)}
    <div class="ch" style="padding:0"><h2>${members().length ? "각자 담은 곳" : "담은 곳"}</h2><button class="more" data-a="dayAdd" data-c="${d.date}">직접 넣기</button></div>${(l => l.length ? `<ul>${l.map(planRow).join("")}</ul>` : `<p class="mute">식사나 휴식도 넣고 사진을 남길 수 있습니다.</p>`)(dayPlan(d.date))}
    ${(p => p.length ? `<div class="ch" style="padding:0"><h2>${esc(c.name)}에서 갈 곳</h2><button class="more" data-a="go" data-to="spots/${p[0].city}">모두 보기</button></div></div><div class="rail small3">${p.slice(0, 8).map(dcard).join("")}</div><div>` : "")(c ? mix(POOL.filter(x => x.cityIt === c.it && !["trip", "shop"].includes(x.kind) && !booked(x))) : [])}</div>`;
  },
  spots(arg) {
    const f = found(), all = ROUTE.filter(c => POOL.some(x => x.city === c && daysFor(x).length)), cs = all.length ? all : ROUTE, [city, kind] = (arg || "").split(".");
    const now = T.days.find(d => d.date === C.nowIn(T.tz).date), today = here?.city || POOL.find(x => x.cityIt === cityOf(now?.city)?.it)?.city;
    const c = [city, lastCity, today].find(x => cs.includes(x)) || cs[0]; lastCity = c;
    const l = POOL.filter(x => x.city === c), kinds = SECT.filter(k => l.some(x => x.kind === k)), foods = kinds.filter(k => FOOD[k]), shops = kinds.filter(k => SHOP[k]), buy = shops.length > 0 && (kind === "gift" || kind === "shop" || kind === "mart"), sub = kind === "must" ? "eat" : kind === "mart" ? "shop" : kind, food = kind === "eat" || foods.includes(sub), one = food || kinds.includes(kind) || buy, pickd = kind === "eat" ? foods.flatMap(k => l.filter(x => x.kind === k)) : kind === "shop" ? l.filter(x => SHOP[x.kind]).sort((a, b) => (a.kind === "shop") - (b.kind === "shop")) : l.filter(x => x.kind === sub), n = sched(mineOf()).length, loved = l.map(x => [x, fans(x.id).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(x => x[0]), wishOn = kind === "wish";
    const near = !arg && pos && L.map(p => [p, dist(pos, p)]).sort((a, b) => a[1] - b[1]).slice(0, 5).filter(x => x[1] < 30000).map(x => x[0]);
    return top("명소", "가까이 가면 카드가 열립니다.", (watch === null || !pos ? `<button class="rb soft${watch === null ? " ping" : ""}" data-a="locate" aria-label="내 위치로 찾기"${watch !== null ? ' aria-busy="true"' : ""}>${icon("pin")}</button>` : "") + round("cal", `내 스케줄 ${n}개`, "mine", n)) + `<div class="wrap">
    ${near && !near.length ? `<p class="mute" style="margin-top:14px">30km 안에는 명소가 없습니다. 이탈리아에 도착하면 가까운 순서로 보여드립니다.</p>` : ""}</div>
    ${near?.length ? `<div class="ch"><h2>내 주변</h2></div><div class="rail">${near.map(card).join("")}</div>` : ""}
    <div class="wrap"><div class="seg big">${cs.map(k => `<button data-a="go" data-to="spots/${k}" aria-pressed="${k === c}">${window.TODO.find(x => x.city === k).cityName}</button>`).join("")}</div>
    <div class="seg sm" lang="en"><button data-a="go" data-to="spots/${c}" aria-pressed="${!one && !wishOn}">All</button>${loved.length || wishOn ? `<button data-a="go" data-to="spots/${c}.wish" aria-pressed="${wishOn}">${icon("heart")}Wish</button>` : ""}${Object.keys(KIND).filter(k => k === "eat" ? foods.length : k === "shop" ? shops.length : k !== "gift" && !FOOD[k] && kinds.includes(k)).map(k => `<button data-a="go" data-to="spots/${c}.${k}" aria-pressed="${k === "eat" ? food : k === "shop" ? buy : k === kind}">${icon(KIND[k][0])}${KIND[k][1]}</button>`).join("")}</div>
    ${food && foods.length > 1 ? `<div class="seg sm sub">${[["eat", "모두", foods], ...foods.map(k => [k === "eat" ? "must" : k, FOOD[k], [k]])].map(([k, t, g]) => `<button data-a="go" data-to="spots/${c}.${k}" aria-pressed="${k === kind}">${t} <span class="num">${l.filter(x => g.includes(x.kind)).length}</span></button>`).join("")}</div>` : ""}
    ${buy && shops.length > 1 ? `<div class="seg sm sub">${[["shop", "모두", shops], ["gift", SHOP.gift, ["gift"]], ["mart", SHOP.shop, ["shop"]]].map(([k, t, g]) => `<button data-a="go" data-to="spots/${c}.${k}" aria-pressed="${k === kind}">${t} <span class="num">${l.filter(x => g.includes(x.kind)).length}</span></button>`).join("")}</div>` : ""}
    ${T.maybe?.[c] ? `<p class="mute" style="margin-top:20px">${T.maybe[c]}</p>` : ""}${one ? `<div class="dg${pickd.some(x => x.hours) ? " eq" : ""}">${pickd.map(dcard).join("")}</div>` : ""}</div>
    ${wishOn ? `<div class="wrap">${loved.length ? `<div class="dg">${loved.map(dcard).join("")}</div>` : `<p class="mute" style="margin-top:24px">아직 찜한 곳이 없습니다.</p>`}</div>` : ""}
    ${one || wishOn ? "" : kinds.map(k => { const g = l.filter(x => x.kind === k); return `<div class="ch"><h2>${FOOD[k] || KIND[k][2]} <span class="mute num">${g.length}</span></h2>${g.length > 2 ? `<button class="more" data-a="go" data-to="spots/${c}.${k === "eat" ? "must" : k === "shop" ? "mart" : k}">모두 보기</button>` : ""}</div><div class="rail small3">${g.map(dcard).join("")}</div>`; }).join("")}
    <p class="small mute wrap" style="margin-top:32px">${L.length}곳 중 ${L.filter(p => f[p.id]).length}곳을 다녀왔습니다. 도착 확인은 앱을 열어 둔 동안에만 되고, 위치는 이 기기 밖으로 보내지 않습니다.</p>`;
  },
  mine(arg) {
    const own = mineOf(), pick = decodeURIComponent(arg || ""), all = pick === "all", other = !all && pick !== own && members().includes(pick), me = all ? "" : other ? pick : own;
    const fx1 = all ? allFix() : fixFor(me), p = [...fx1, ...(all ? group(famPlan()) : other ? group(famPlan().filter(m => m.who === pick)) : plan()).filter(m => !fx1.some(k => k.item === m.item && k.date === m.date))], mineEv = e => !e.who || !members().includes(me) || e.who.includes(me);
    const tab1 = (to, text, on) => `<button data-a="go" data-to="mine${to}" aria-pressed="${on}">${esc(text)}</button>`;
    return top(all ? "가족 스케줄" : members().includes(me) ? `${esc(me)}님의 스케줄` : "내 스케줄", p.length ? `${p.length}곳을 담았습니다.` : "아직 담은 곳이 없습니다.", round("plus", "명소에서 고르기", "spots")) + (code() || famPlan().some(m => m.who !== own) ? `<div class="wrap"><div class="seg">${tab1("", "나", !all && !other)}${tab1("/all", "모두", all)}${members().filter(m => m !== own).map(m => tab1("/" + encodeURIComponent(m), m, m === pick)).join("")}</div></div>` : "") + `<nav class="days" aria-label="날짜로 바로 가기">${T.days.map((x, i) => `<button data-a="jump" data-to="${x.date}">${C.dow(x.date)}<b>${+x.date.slice(8)}</b>${strip(x, i)}</button>`).join("")}</nav><div class="wrap">
    ${all || members().includes(me) ? "" : `<h3 style="margin-top:22px">누구의 스케줄인가요?</h3><p class="small mute">이름을 고르면 내 항공편만 보이고, 담은 곳이 내 이름으로 저장됩니다.</p><div class="seg">${members().map(m => `<button data-a="me" data-id="${esc(m)}">${esc(m)}</button>`).join("")}</div>`}
    ${T.days.map(d => { const c = cityOf(d.city), a = [...allEvents().filter(e => e.date === d.date && mineEv(e)).map(e => [e.at, evRow(e)]), ...p.filter(m => m.date === d.date).map(m => [C.at(d.date, m.at || m.time, T.tz), planRow(m)])].sort((x, y) => x[0] - y[0]);
      const stops = p.filter(m => m.date === d.date).map(cardOf).filter(x => x.addr).map(x => x.addr.includes(x.cityIt) ? x.addr : `${x.addr}, ${x.cityIt}`);
      const map = stops.length > 1 ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(stops[0])}&destination=${encodeURIComponent(stops.at(-1))}${stops.length > 2 ? "&waypoints=" + encodeURIComponent(stops.slice(1, -1).slice(0, 9).join("|")) : ""}` : "";
      return `<div class="ch dh" id="d-${d.date}" style="padding:0"><h2><b class="num">${+d.date.slice(8)}</b><span>${C.dow(d.date)}요일<br><span class="mute">${cityLabel(d)}</span></span></h2><div class="cr">${!all && !other && dayStops(d.date).length > 1 ? `<button class="rb soft" data-a="go" data-to="route/${d.date}" aria-label="${C.fmt(d.date)} 동선">${icon("route")}</button>` : map ? `<a class="rb soft" href="${esc(map)}" target="_blank" rel="noopener" aria-label="${C.fmt(d.date)} 동선 지도">${icon("route")}</a>` : ""}<button class="rb soft" data-a="dayAdd" data-c="${d.date}" aria-label="${C.fmt(d.date)}에 넣기">${icon("plus")}</button></div></div><ul>${a.map(x => x[1]).join("")}</ul>`; }).join("")}
    ${code() ? `<p class="small mute" style="margin-top:18px">담은 곳은 이름별로 저장되고 가족 모두에게 보입니다. 다른 휴대폰에서도 같은 이름을 고르면 그대로 나옵니다.</p>` : T.demo ? "" : `<p class="small mute" style="margin-top:18px">지금은 이 휴대폰에만 저장됩니다. 가족 코드를 입력하면 다른 휴대폰에서도 보입니다.</p><div class="acts"><button class="btn" data-a="join">가족 코드 입력</button></div>`}</div>`;
  },
  album(arg) {
    const who = [...new Set(album.map(a => a.by))].sort(ganada), l = arg ? album.filter(a => a.by === arg) : album;
    const groups = []; l.forEach(a => { const k = new Date(a.at).toDateString(); if (groups.at(-1)?.k !== k) groups.push({ k, d: new Date(a.at), l: [] }); groups.at(-1).l.push(a); });
    return top("앨범", album.length ? album.some(a => a.v) ? `사진과 영상 ${album.length}개` : `가족 사진 ${album.length}장` : "", `<button class="rb soft" data-a="upload" aria-label="사진 올리기">${icon("plus")}</button>`) + `<div class="wrap">
    ${who.length > 1 ? `<div class="seg"><button data-a="go" data-to="album" aria-pressed="${!arg}">모두</button>${who.map(w => `<button data-a="go" data-to="album/${esc(encodeURIComponent(w))}" aria-pressed="${w === arg}">${esc(w)}</button>`).join("")}</div>` : ""}
    ${album.length ? `<div id="ups" style="margin-top:16px">${upsHtml()}</div>` : ""}
    ${groups.map(g => `<h2 class="num">${g.d.getMonth() + 1}월 ${g.d.getDate()}일</h2><div class="grid">${g.l.map(thumb).join("")}</div>`).join("") || `<p class="mute" style="margin-top:28px">명소 카드에서 사진이나 영상을 올리면 장소 이름까지 함께 남습니다.</p>`}
    ${sendHtml()}
    ${code() ? `<p class="small mute" style="margin-top:22px">가족 모두가 같은 앨범을 봅니다.${album.some(a => !a.up) ? ` ${album.filter(a => !a.up).length}장은 아직 올리지 못했고 인터넷에 연결되면 올라갑니다.` : ""}</p>` : `<div class="empty"><h3>아직 이 기기에만 저장됩니다</h3><p>브라우저 기록을 지우거나 휴대폰을 바꾸면 사진이 사라질 수 있습니다. 가족 코드를 입력하면 비공개 저장소에 올려 함께 보고 안전하게 보관합니다.</p><div class="acts"><button class="btn main" data-a="join">가족 코드 입력</button></div></div>`}</div>`;
  },
  book() {
    const names = { flight: "항공", stay: "숙소", train: "기차", car: "차량", ticket: "입장권", food: "식당" };
    const all = books();
    return top("예약", tally(all)) + `<div class="wrap">${T.bookings.length ? Object.keys(names).map(k => {
      const l = all.filter(b => b.kind === k); return l.length ? `<h2>${names[k]}</h2><ul>${l.map(bkRow).join("")}</ul>` : "";
    }).join("") : `<div class="empty"><h3>아직 등록된 예약이 없어요</h3><p>항공, 숙소, 차량, 입장권의 상태와 취소 마감일을 여기서 한눈에 볼 수 있어요.</p></div>`}</div>`;
  },
  fx() {
    const f = fx();
    return top("환율") + `<div class="wrap"><div class="fx"><div><label for="fxE">유로</label><input id="fxE" inputmode="decimal" placeholder="0" autocomplete="off"></div><div><label for="fxK">원</label><input id="fxK" inputmode="numeric" placeholder="0" autocomplete="off"></div></div>
    <p class="small mute num" style="margin-top:8px">${f ? `1유로 = ${f.rate.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}원, ${f.manual ? "직접 입력" : new Date(f.at).toLocaleString("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }) + " 기준"}` : "아직 환율을 받지 못했습니다. 인터넷에 연결하거나 직접 입력해 주세요."}</p>
    <div class="acts"><button class="btn" data-a="fxload">새로 받기</button><button class="btn" data-a="fxset">직접 입력</button></div></div>`;
  },
  more() {
    const me = S.get("me", ""); return top("더보기", members().length ? `<button class="who" data-a="who">${members().includes(me) ? `${esc(me)}님으로 보는 중` : "아직 이름을 고르지 않았습니다"}<b>${members().includes(me) ? "바꾸기" : "고르기"}</b></button>` : "", round("search", "검색", "search")) + `<div class="wrap"><h2>여행</h2><ul class="tiles">${link("cal", "내 스케줄", "mine")}${link("ticket", "예약 현황", "book")}${link("stay", "숙소", "stay")}${link("flight", "돌아오는 길", "back")}</ul>
    <h2>현지에서</h2><ul class="tiles">${link("euro", "환율", "fx")}${link("talk", "대화 카드", "talk")}${link("info", "현지 정보", "tips")}${link("phone", "긴급 연락처", "sos")}</ul>
    <h2>가족과 준비</h2><ul class="tiles">${link("list", "체크리스트", "check")}${link("vote", "정할 것", "vote")}${link("album", "가족 공유", "family")}${T.members.length || T.locked ? "" : link("people", "가족", "people")}${link("save", "백업", "data")}</ul></div>`;
  },
  family() {
    const me = S.get("me", ""), at = S.get("synced", 0);
    return top("가족 공유", code() ? "연결되어 있습니다." : "아직 연결되지 않았습니다.") + `<div class="wrap">${code() ? `<p style="margin-top:18px">앨범, 일정 메모, 찜과 투표, 각자 담은 스케줄을 가족이 함께 봅니다. 체크리스트, 직접 적은 예약번호, 내 위치는 이 기기에만 남습니다.</p>${at ? `<p class="small mute num" style="margin-top:8px">마지막으로 맞춘 때 ${new Date(at).toLocaleString("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>` : ""}
    <h2>가족 초대</h2><p>아래 링크를 누르면 코드를 입력하지 않아도 연결됩니다. e티켓도 열리니 가족에게만 보내 주세요.</p><div class="acts"><button class="btn main" data-a="invite">초대 링크 보내기</button><button class="btn" data-a="copy" data-q="${esc(code())}">코드 복사</button></div>
    <h2>이 기기를 쓰는 사람</h2><div class="seg">${members().map(m => `<button data-a="me" data-id="${esc(m)}" aria-pressed="${m === me}">${esc(m)}</button>`).join("")}</div>
    <div class="acts" style="margin-top:36px"><button class="btn" data-a="leave">이 기기 연결 끊기</button></div>` : `<p style="margin-top:18px">가족 코드를 입력하면 앨범과 일정 메모, 투표를 함께 보고 e티켓을 열 수 있습니다.</p><div class="acts"><button class="btn main" data-a="join">가족 코드 입력</button></div>`}</div>`;
  },
  search() {
    return `<section class="seek">${pic("hero")}<div class="find"><input id="q" type="search" aria-label="명소, 일정, 예약, 대화 카드 검색" autocomplete="off" placeholder="명소, 일정, 대화"><i>${icon("search")}</i></div><ul id="hits"></ul></section>`;
  },
  talk() {
    return top("대화 카드", "누르면 크게 보여주거나 소리로 들려줄 수 있어요.") + `<div class="wrap">${G.phrases.map(([g, l], i) => `<h2>${g}</h2><ul>${l.map((p, j) => phRow(p, i, j)).join("")}</ul>`).join("")}</div>`;
  },
  check() {
    const c = S.get("checks", {}), all = G.checklist.flatMap(g => g[1]), n = all.filter(x => c[x[0]]).length;
    return top("체크리스트", `${all.length}개 중 ${n}개 완료`) + `<div class="wrap"><div class="bar" style="margin-top:20px"><i style="width:${n / all.length * 100}%"></i></div>${G.checklist.map(([g, l]) => `<h2>${g}</h2><ul>${l.map(x => `<li><button class="row" role="checkbox" aria-checked="${!!c[x[0]]}" data-a="chk" data-id="${x[0]}"><span class="box">${icon("check")}</span><span class="grow"><h3>${x[1]}</h3>${x[2] ? `<p class="small mute">${x[2]}</p>` : ""}</span></button></li>`).join("")}</ul>`).join("")}${onlyHere}</div>`;
  },
  stay() { // 도시별 숙소: 이름, 주소, 전화, 돌아가는 길
    const l = stays(), now = stayOn(today());
    return top("숙소", tally(l)) + `<div class="wrap">${goStay(now)}${l.map(b => `<h2>${esc(cityOf(b.city).name)}</h2><p class="small mute">${esc(b.when)}, ${b.status}</p>${b.name && b.addr ? `<button class="pc innc" data-a="booking" data-id="${esc(b.id)}">${innPic(innOf(b))}<span class="t"><b lang="it">${esc(b.name)}</b>숙소 둘러보기${b.gallery?.some(g => g.shots?.length) || !b.picNote ? "" : `. 사진은 ${esc(b.picNote)}`}</span></button>` : b.name ? `<h3 style="margin-top:14px">${esc(b.name)}</h3>` : ""}${b.addr ? `<p class="addr" lang="it">${esc(b.addr)}</p>${acts({ addr: b.addr, it: b.name, phone: b.phone })}` : `<p style="margin-top:10px">아직 숙소를 적지 않았습니다. 이름과 주소를 적어 두면 기사님께 크게 보여드리고, 지도로 돌아가는 길도 찾을 수 있습니다.</p>`}<div class="acts"><button class="btn" data-a="bkEdit" data-id="${esc(b.id)}">${b.addr ? "숙소 정보 바꾸기" : "숙소 정보 넣기"}</button></div>`).join("")}</div>`;
  },
  back() { // 돌아오는 항공편을 사람별로 나누고, 나설 때부터 도착까지 이어서 보여준다
    const me = S.get("me", ""), l = T.bookings.filter(b => b.home).map(b => ({ b, who: b.flight.seats.map(s => s[0]) })).sort((x, y) => y.who.includes(me) - x.who.includes(me));
    const zone = c => ({ ICN: KR, GMP: KR, NRT: "Asia/Tokyo", HND: "Asia/Tokyo" })[c] || T.tz, step = (at, tz, h, p, soft) => { const n = C.nowIn(tz, new Date(at)); return `<li class="row${at < Date.now() ? " past" : ""}"><span class="time">${n.time}<br><span class="small mute">${TZ[tz] ? `${TZ[tz]}<br>` : ""}${+n.date.slice(8)}일</span></span><span class="grow"><h3>${h}</h3><p class="small mute">${p}</p></span>${soft ? `<span class="tag">권장</span>` : ""}</li>`; };
    return top("돌아오는 길", "시각은 모두 현지 시각입니다.") + `<div class="wrap">${l.map(({ b, who }) => { const g = b.flight.legs, t0 = C.at(...g[0].dep, zone(g[0].from[0])), end = g.at(-1), over = C.at(...end.arr, zone(end.to[0])) < Date.now();
      return `<h2>${C.fmt(g[0].dep[0])} ${C.dow(g[0].dep[0])}요일, ${esc(who.join(", "))}</h2>${over ? `<p class="small win">귀국을 마쳤습니다</p>` : ""}<ul>${step(t0 - 270 * 6e4, T.tz, "숙소에서 출발", "공항까지 1시간쯤 걸리고 30분을 더 두었습니다", 1)}${step(t0 - 180 * 6e4, T.tz, `${esc(g[0].from[1])} 공항 도착`, `${g[0].from[0]} ${g[0].from[2]}. 출발 3시간 전입니다`, 1)}${g.map((f, i) => step(C.at(...f.dep, zone(f.from[0])), zone(f.from[0]), `${esc(f.from[1])} 출발`, `${f.no}, ${f.from[0]} ${f.from[2]}. 비행 ${f.dur}`) + step(C.at(...f.arr, zone(f.to[0])), zone(f.to[0]), `${esc(f.to[1])} 도착`, `${f.to[0]} ${f.to[2]}. ${i < g.length - 1 ? esc(f.stop) : "귀국 완료"}`)).join("")}</ul>${ticketBtns(b)}<div class="acts"><button class="btn" data-a="booking" data-id="${esc(b.id)}">${icon("flight")}좌석과 수하물</button></div>`; }).join("")}
    <p class="small mute" style="margin-top:28px">권장 시각은 밀라노 시내 숙소에서 말펜사 공항까지 차로 갈 때를 어림한 것입니다. 숙소와 차편이 정해지면 다시 확인하세요. 면세 서류에 도장을 받을 사람은 더 일찍 나서세요.</p></div>`;
  },
  route(arg) { // 하루 동선: 도는 순서와 사이의 걷는 시간
    const d = T.days.find(x => x.date === arg); if (!d) return V.days();
    const l = dayStops(d.date), xs = l.map(cardOf), on = xs.filter(x => x?.lat), leg = i => { const prev = xs.slice(0, i).reverse().find(x => x?.lat); return xs[i]?.lat && prev ? gap(prev, xs[i]) : 0; };
    const all = xs.map((_, i) => leg(i)), walk = all.filter(m => m && m <= FAR).reduce((a, b) => a + b, 0), city = d.slots?.[0]?.[1], done = new Set([...xs.map(x => x?.id), ...allFix().map(m => m.item)]);
    const close = city ? POOL.filter(x => x.lat && x.city === city && !done.has(x.id) && !closed(x, d.date) && fans(x.id).length).map(x => [x, near1(x, on)]).filter(([, k]) => k && k[1] <= 1050).sort((a, b) => fans(b[0].id).length - fans(a[0].id).length || a[1][1] - b[1][1]).slice(0, 5) : [];
    const q = x => x.addr ? (x.addr.includes(x.cityIt) || x.kind === "trip" ? x.addr : `${x.addr}, ${x.cityIt}`) : `${x.lat},${x.lon}`, go = xs.filter(x => x && (x.addr || x.lat));
    const url = go.length > 1 ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(q(go[0]))}&destination=${encodeURIComponent(q(go.at(-1)))}${go.length > 2 ? "&waypoints=" + encodeURIComponent(go.slice(1, -1).slice(0, 9).map(q).join("|")) : ""}${all.some(m => m > FAR) ? "" : "&travelmode=walking"}` : "";
    return top(`${C.fmt(d.date)} 동선`, l.length > 1 ? `${l.length}곳${walk ? `, 걷는 거리 약 ${kmText(walk)}` : ""}` : esc(d.title)) + `<div class="wrap">${on.length > 1 ? routeMap(xs) : ""}
    ${l.length ? `<ol class="rt">${l.map((m, i) => { const x = xs[i]; return `${all[i] ? `<li class="lg small ${all[i] > FAR && all[i] <= 40000 ? "far" : "mute"}">${walkText(all[i])}</li>` : i ? `<li class="lg"></li>` : ""}<li><button data-a="item" data-id="${m.item}"><b class="no">${i + 1}</b><span class="grow"><span class="small mute">${partOf(m)}${m.about ? "" : ` ${m.time}`}</span><h3>${x.name}</h3>${x.it ? `<p class="small mute" lang="it">${esc(x.it)}</p>` : ""}${x.lat ? "" : `<p class="small mute">위치가 정해지지 않아 거리에서 뺐습니다</p>`}</span></button></li>`; }).join("")}</ol>` : `<p style="margin-top:20px">아직 이날 가기로 한 곳이 없습니다. 함께 정하거나 내 스케줄에 넣으면 도는 순서를 보여드립니다.</p>`}
    ${url ? `<div class="acts"><a class="btn main" href="${esc(url)}" target="_blank" rel="noopener">${icon("route")}구글 지도로 길 보기</a></div>` : ""}
    ${close.length ? `<h2>근처에 있는 찜한 곳</h2><ul>${close.map(([x, k]) => `<li><button class="row" data-a="item" data-id="${x.id}"><span class="ph">${pic(x.id)}</span><span class="grow"><h3>${x.name}</h3><p class="small mute">${k[0].name}에서 ${walkText(k[1])}</p><p class="small">${esc(fans(x.id).join(", "))}</p></span></button></li>`).join("")}</ul>` : ""}
    ${paceHtml(d)}
    <div class="acts"><button class="btn" data-a="go" data-to="days/${d.date}">${icon("cal")}이날 일정</button></div>
    ${on.length > 1 ? `<p class="small mute" style="margin-top:22px">시각을 적지 않은 곳은 덜 걷는 순서로 놓았습니다. 걷는 시간은 두 곳 사이의 거리로 어림한 값이니 정확한 길은 구글 지도에서 확인하세요. 식당 위치 자료: Overture Maps Foundation</p>` : ""}</div>`;
  },
  slot(arg) { // 한 자리의 후보를 보고 고른 다음 정한다
    const s = slotOf(arg); if (!s) return V.vote();
    const f = fixOf(s), { on, rest } = cands(s), me = mineOf(), done = f.length && s.meal, voted = s.who.filter(m => on.some(c => c.who.includes(m))), out = members().filter(m => !s.who.includes(m)), n = slotMore === s.id ? rest.length : 8, fixed = allFix().filter(m => m.date === s.date).map(m => poolOf(m.item)), hint = x => { const k = near1(x, fixed.filter(o => o.id !== x.id)); return k ? `<p class="small near">${k[0].name}에서 ${k[1] > FAR ? `약 ${kmText(k[1])}` : walkText(k[1])}</p>` : ""; };
    const some = done || s.meal ? [] : bundles(on), order = fixed.some(o => o.lat) ? rest.slice().sort((a, b) => (near1(a.x, fixed)?.[1] ?? 1e9) - (near1(b.x, fixed)?.[1] ?? 1e9)) : mix(rest.map(c => ({ ...c.x, c }))).map(x => x.c);
    on.sort((a, b) => b.who.length - a.who.length || (near1(a.x, fixed)?.[1] ?? 1e9) - (near1(b.x, fixed)?.[1] ?? 1e9));
    const heart = c => { const mine = c.who.includes(me); return `<button class="hb" data-a="pick" data-id="${s.id}" data-c="${c.x.id}" aria-pressed="${mine}" aria-label="${c.x.name} 고르기">${icon("heart")}${c.who.length ? `<b>${c.who.length}</b>` : ""}</button>`; };
    const row = c => `<li class="row cand"><button class="ph" data-a="item" data-id="${c.x.id}" aria-label="${c.x.name} 카드 보기">${pic(c.x.id)}</button><div class="grow"><button data-a="item" data-id="${c.x.id}"><h3>${c.x.name}</h3><p class="small mute" lang="it">${esc(c.x.it)}</p><p class="small mute">${c.x.award ? AW[c.x.award][0] : c.x.tag || KIND[c.x.kind][2]}</p>${hint(c.x)}</button>${c.who.length ? `<p class="small">${esc(c.who.join(", "))}</p><button class="set" data-a="fix" data-id="${s.id}" data-c="${c.x.id}">여기로 정하기</button>` : ""}</div>${heart(c)}</li>`;
    return top(slotName(s), `${C.dow(s.date)}요일 ${POOL.find(x => x.city === s.city).cityName}, ${s.meal ? "한 곳을 정합니다." : "여러 곳을 정할 수 있습니다."}`) + `<div class="wrap">
    ${out.length ? `<p class="small mute" style="margin-top:12px">이때는 ${esc(s.who.join(", "))} ${s.who.length}명만 있습니다.</p>` : ""}
    ${f.length ? `<h2>함께 가기로 한 곳</h2><ul>${f.map(m => { const x = poolOf(m.item); return `<li class="row cand"><button class="ph" data-a="item" data-id="${x.id}" aria-label="${x.name} 카드 보기">${pic(x.id)}</button><div class="grow"><button data-a="item" data-id="${x.id}"><h3>${x.name}</h3><p class="small mute" lang="it">${esc(x.it)}</p></button><p class="small mute">${esc(m.by)}님이 정했습니다</p><label class="at"><span>시간</span><input type="time" data-fix="${esc(m.key)}" aria-label="${x.name} 시간" value="${m.about ? "" : m.time}"></label><button class="set" data-a="unfix" data-id="${esc(m.key)}">${s.meal ? "다시 고르기" : "빼기"}</button></div></li>`; }).join("")}</ul>` : ""}
    ${some.length ? `<h2>가까이 모인 후보</h2><ul>${some.map(g => `<li class="bun"><h3>${g.map(c => c.x.name).join(`<i>${icon("arrow")}</i>`)}</h3><p class="small mute">이 순서로 돌면 모두 ${walkText(legs(g)).replace("약 ", "")}</p><button class="set" data-a="fixAll" data-id="${s.id}" data-c="${g.map(c => c.x.id).join(",")}">${g.length}곳 모두 정하기</button></li>`).join("")}</ul>` : ""}
    ${done ? "" : `${on.length ? `<h2>후보</h2><p class="small mute">${voted.length === s.who.length ? "모두 골랐습니다." : `아직 고르지 않은 사람: ${esc(s.who.filter(m => !voted.includes(m)).join(", "))}`}</p><p class="small mute">마음에 드는 곳은 모두 눌러 주세요.</p><ul>${on.map(row).join("")}</ul>` : ""}
    ${rest.length ? `<h2>${on.length ? "다른 곳" : s.meal ? `${C.dow(s.date)}요일 ${s.part}에 여는 곳` : "갈 만한 곳"}</h2>${on.length ? "" : `<p class="small mute">마음에 드는 곳의 하트를 누르면 후보가 됩니다.</p>`}<ul>${order.slice(0, n).map(row).join("")}</ul>${rest.length > n ? `<div class="acts"><button class="btn" data-a="slotAll" data-id="${s.id}">${rest.length - n}곳 더 보기</button></div>` : ""}` : on.length ? "" : `<p class="mute" style="margin-top:24px">이때 여는 곳을 찾지 못했습니다.</p>`}`}
    <div class="acts" style="margin-top:32px">${dayStops(s.date).filter(m => cardOf(m)?.lat).length > 1 ? `<button class="btn" data-a="go" data-to="route/${s.date}">${icon("route")}이날 동선</button>` : ""}<button class="btn" data-a="go" data-to="vote">정할 것 모두 보기</button></div></div>`;
  },
  vote() {
    const ms = members(), me = S.get("me", ""), v = S.get("votes", {}), all = polls();
    const card = q => {
      const n = o => ms.filter(m => v[q.id]?.[m] === o.id), most = Math.max(...q.choices.map(o => n(o).length), 0), left = ms.filter(m => !v[q.id]?.[m]);
      return `<h2>${esc(q.q)}</h2>${q.note || q.by ? `<p class="mute">${esc(q.note || `${q.by}님이 올린 투표${q.end ? ", 마감" : ""}`)}</p>` : ""}<ul>${q.choices.map(o => { const who = n(o), win = q.end && most && who.length === most, on = !!me && v[q.id]?.[me] === o.id; return `<li><button class="row" ${q.end ? "disabled" : ""} aria-pressed="${on}" data-a="vote" data-id="${esc(q.id)}" data-c="${esc(o.id)}"><span class="box">${icon("check")}</span><span class="grow"><h3>${esc(o.title)}</h3>${o.note ? `<p class="small mute">${esc(o.note)}</p>` : ""}${who.length ? `<p class="small">${esc(who.join(", "))}</p>` : ""}${win ? `<p class="small win">가장 많은 표를 받았습니다</p>` : ""}</span><b class="num">${who.length}표</b></button></li>`; }).join("")}</ul>${q.by && !q.end ? `<p class="small mute" style="margin-top:12px">${left.length ? `아직 고르지 않은 사람: ${esc(left.join(", "))}` : "모두 골랐습니다."}</p>` : ""}${q.by ? `<div class="acts">${q.end ? "" : `<button class="btn" data-a="pollMore" data-id="${esc(q.id)}">${icon("plus")}후보 추가</button>`}${q.by === me ? `<button class="btn" data-a="pollEnd" data-id="${esc(q.id)}">${q.end ? "다시 열기" : "마감"}</button><button class="btn" data-a="poll" data-id="${esc(q.id)}">바꾸기</button>` : ""}</div>` : ""}`;
    };
    const slots = allSlots(), left = slots.filter(s => !fixOf(s).length).length;
    return top("정할 것", slots.length ? left ? `${slots.length}개 중 ${left}개가 남았습니다.` : "모두 정했습니다." : "") + `<div class="wrap">${slots.length && !slots.some(s => cands(s).on.length || fixOf(s).length) ? `<p style="margin-top:18px">명소와 식당 카드의 하트를 눌러 두면 날짜와 끼니에 맞춰 후보로 모입니다.</p><div class="acts"><button class="btn main" data-a="go" data-to="spots">명소에서 찜하기</button></div>` : ""}
    ${T.days.filter(d => slotsOf(d).length).map(d => `<h2>${C.fmt(d.date)} ${C.dow(d.date)}요일 <span class="mute">${esc(POOL.find(x => x.city === d.slots[0][1]).cityName)}</span></h2>${slotList(d)}`).join("")}
    <div class="ch" style="padding:0"><h2>직접 물어보기</h2><button class="more" data-a="poll">투표 만들기</button></div>${all.length && !ms.includes(me) ? `<h3>누구신가요?</h3><div class="seg">${ms.map(m => `<button data-a="me" data-id="${esc(m)}">${esc(m)}</button>`).join("")}</div>` : ""}${all.map(card).join("") || `<p class="mute">장소가 아닌 것을 고를 때는 질문을 직접 만들어 투표할 수 있습니다.</p>`}${code() ? "" : `<p class="small mute" style="margin-top:18px">지금은 이 기기에만 저장됩니다. 가족 코드를 입력하면 함께 고를 수 있습니다.</p>`}</div>`;
  },
  tips() {
    return top("현지 정보") + `<div class="wrap"><ul style="margin-top:8px">${G.tips.map(t => `<li class="row"><span class="grow"><h3>${t[0]}</h3><p>${t[1]}</p></span></li>`).join("")}</ul><h2>있으면 편한 앱</h2><ul>${G.apps.map(a => `<li class="row"><span class="grow"><h3><a href="${a[2]}" target="_blank" rel="noopener">${a[0]}</a></h3></span><span class="mute">${a[1]}</span></li>`).join("")}</ul></div>`;
  },
  sos() {
    return top("긴급 연락처", "이탈리아 어디서나 112로 전화하세요.") + `<div class="wrap"><ul style="margin-top:8px">${G.sos.map(s => `<li class="row"><span class="grow"><h3>${s[0]}</h3><p class="small mute">${s[2]}</p></span><a class="rb soft" href="tel:${s[1]}" aria-label="${s[0]} 전화">${icon("phone")}</a></li>`).join("")}</ul><p class="small mute" style="margin-top:14px">대사관 번호는 바뀔 수 있어요. 출발 전에 <a href="${G.embassyUrl}" target="_blank" rel="noopener">대사관 홈페이지</a>에서 확인하세요.</p><h2>이럴 때는</h2><ul><li class="row"><span class="grow"><h3>여권을 잃어버렸을 때</h3><p>가까운 경찰서에서 분실 신고서(denuncia)를 받고 대사관에 연락하세요.</p></span></li><li class="row"><span class="grow"><h3>카드를 잃어버렸을 때</h3><p>카드사 앱에서 바로 사용을 정지하세요.</p></span></li><li class="row"><span class="grow"><h3>아플 때</h3><p>가벼운 증상은 초록색 십자가 간판의 약국(farmacia)에서 먼저 상담할 수 있어요.</p></span></li></ul></div>`;
  },
  people() {
    const fixed = T.members.length, ms = members();
    return top("함께 가는 사람") + `<div class="wrap">${ms.length ? `<ul style="margin-top:8px">${ms.map(m => `<li class="row"><span class="grow"><h3>${esc(m)}</h3></span>${fixed ? "" : `<button class="btn" data-a="delMember" data-id="${esc(m)}">빼기</button>`}</li>`).join("")}</ul>` : ""}${fixed ? "" : `<form data-f="member"><label for="mName">이름 또는 호칭</label><input id="mName" required maxlength="12" autocomplete="off" placeholder="예: 엄마"><div class="acts"><button class="btn main">추가</button></div></form>${onlyHere}`}</div>`;
  },
  data() {
    return top("백업과 복원") + `<div class="wrap"><p style="margin-top:22px">내 스케줄, 메모, 예약번호, 투표가 이 기기에 저장돼 있어요. 폰을 바꾸기 전에 백업 파일을 받아 두세요. 앨범 사진은 백업에 들어가지 않아요.</p><div class="acts"><button class="btn main" data-a="backup">백업 파일 받기</button><button class="btn" data-a="restore">백업에서 복원</button></div><input type="file" id="file" accept="application/json,.json" hidden><p class="small mute" style="margin-top:14px">백업 파일에는 직접 적은 예약번호도 들어 있으니 보낼 때 주의하세요.</p></div>`;
  }
};
const bkName = b => b.name || b.title;
const bkRow = b => `<li><button class="row" data-a="booking" data-id="${esc(b.id)}">${icon(kindIcon(b.kind))}<span class="grow"><h3>${esc(bkName(b))}</h3>${b.it ? `<p class="small mute" lang="it">${esc(b.it)}</p>` : ""}${b.when ? `<p class="small mute">${esc(b.when)}</p>` : ""}<p class="small st${b.status === STS[0] ? " red" : b.status === "취소" ? " mute" : ""}">${b.status}</p>${due(b)}</span></button></li>`;
const phRow = (p, i, j) => `<li><button class="row" data-a="say" data-id="${i}.${j}"><span class="grow"><p class="it" lang="it">${p[0]}</p><p>${p[2]}</p><p class="small mute">${p[1]}</p></span></button></li>`;

/* ── 시트 ── */
/* 줄바꿈: 날짜와 시각, 숫자와 단위, "할 수 있다" 같은 짧은 말은 한 줄에 붙여 둔다 */
const NB = "\u00a0", tidy = root => {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const n = w.currentNode, t = n.data; if (!/[가-힣]|S\. M\./.test(t) || n.parentNode.closest("textarea,script")) continue;
    const u = t.replace(/S\. M\. N/g, `S.${NB}M.${NB}N`).replace(/(\d월) (\d+일)/g, `$1${NB}$2`).replace(/(\d시) (\d+분)/g, `$1${NB}$2`).replace(/ (수|줄|것|곳|때|뒤|안|쯤)(?= |$|[.,])/g, `${NB}$1`).replace(/(^| )(한|두|세|네|더|안|못|꼭|잘|이|그|첫) (?=[가-힣])/g, `$1$2${NB}`).replace(/(\d) (?=[가-힣])/g, `$1${NB}`);
    if (u !== t) n.data = u; }
};
/* 카드 안에서 다른 카드를 열면 앞 카드를 기억해 두고, 닫을 때 보던 자리로 돌아간다. key 가 있는 카드만 돌아올 수 있다 */
let shown = null, trail = [];
const sheet = (h, key, draw) => {
  const box = $("sheet"), at = key ? trail.findIndex(t => t.key === key) : -1, back = box.open ? trail[at] : null;
  if (!box.open) trail = []; else if (back) trail.length = at; else if (shown && shown.key !== key) trail.push({ ...shown, y: box.scrollTop, x: box.querySelector(".strip")?.scrollLeft || 0 });
  shown = key ? { key, draw } : null;
  $("sheetBody").innerHTML = h; tidy($("sheetBody")); if (!box.open) box.showModal(); const st = back?.x && box.querySelector(".strip"); if (st) { st.scrollTo({ left: back.x, behavior: "instant" }); innAt(st); } box.scrollTop = back?.y || 0; lazy(); // 탭에 따라 높이가 달라 사진을 먼저 맞춘다
};
const leave = () => { window.speechSynthesis?.cancel(); const n = trail.length; if (n) trail[n - 1].draw(); if (!n || trail.length === n) $("sheet").close(); };
const shead = (t, sub) => `<div class="shead"><div>${sub ? `<p class="mute">${sub}</p>` : ""}<h2>${t}</h2></div><button class="x" data-a="close" aria-label="닫기">${icon("x")}</button></div>`;
const acts = e => {
  const q = place(e), city = e.day && cityOf(e.day.city)?.it, full = q + (city && !q.includes(city) ? ", " + city : "");
  const l = [q && ["a", "pin", "구글 지도", `href="${esc(maps(full))}" target="_blank" rel="noopener"`], q && ["a", "route", "애플 지도", `href="https://maps.apple.com/?q=${encodeURIComponent(full)}" target="_blank" rel="noopener"`],
    q && ["button", "card", "기사님께", `data-a="driver" data-q="${esc(q)}" data-n="${esc(e.it || "")}"`], q && ["button", "copy", "주소 복사", `data-a="copy" data-q="${esc(q)}"`],
    e.phone && ["a", "phone", "전화", `href="tel:${esc(e.phone)}"`], /^https:\/\//.test(e.url || "") && ["a", "web", "홈페이지", `href="${esc(e.url)}" target="_blank" rel="noopener"`]].filter(Boolean);
  return l.length ? `<div class="qa">${l.map(([t, i, n, a]) => `<${t} ${a}>${icon(i)}<span>${n}</span></${t}>`).join("")}</div>` : "";
};
/* 항공권과 기차표: 구간은 탑승권처럼, 좌석과 수하물은 표로 보여준다. no를 주면 그 구간만, who를 주면 그 사람들만 */
const flightHtml = (f, no, who) => {
  const end = ([code, city, term], [date, time], cls) => `<div class="${cls}"><span class="small">${esc(city)}</span><b>${code}</b><strong class="num">${time}</strong><span class="small mute">${C.fmt(date)}</span><span class="small mute">${term}</span></div>`;
  const legs = f.legs.filter(l => !no || l.no === no), seats = f.seats.filter(x => !who || who.includes(x[0]));
  return `<div class="pass${f.rail ? " rail-p" : ""}">${legs.map((l, i) => `<section><p class="ph1"><b>${l.no}</b><span class="mute">${f.air}</span></p><div class="leg">${end(l.from, l.dep, "")}<div class="air">${icon(f.rail ? "train" : "flight")}<span class="small mute">${l.dur}</span></div>${end(l.to, l.arr, "r")}</div></section>${l.stop && i < legs.length - 1 ? `<p class="stop">${l.stop}</p>` : ""}`).join("")}
  <dl class="seats">${seats.map(([n, s]) => `<div><dt>${esc(n)}</dt><dd class="${s ? "num" : "mute"}">${s || "미지정"}</dd></div>`).join("")}</dl>
  <dl class="kv">${(f.rows || [["좌석 등급", f.cabin], ["위탁수하물", f.bag]]).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl></div><p class="small mute" style="margin-top:12px">시각은 모두 현지 시각입니다.${f.note ? " " + esc(f.note) : ""}</p>`;
};
/* 줄글 대신 항목별로 보여 준다. 메일 주소는 누르면 바로 쓸 수 있다 */
const rowsHtml = l => `<dl class="kv plain">${l.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${/^[\w.+-]+@[\w.-]+$/.test(v) ? `<a href="mailto:${esc(v)}">${esc(v)}</a>` : esc(v)}</dd></div>`).join("")}</dl>`;
function eventSheet(id) {
  const e = allEvents().find(x => x.id === id); if (!e) return;
  const bk = T.bookings.find(b => b.id === e.book), no = bk?.flight && e.it.split(",")[0];
  sheet(shead(esc(e.title), `${C.fmt(e.date)} ${esc(e.about || e.time || "")}${TZ[e.tz] ? ` (${TZ[e.tz]} 시각)` : ""}`) + `${bk?.train ? qrHtml(bk) + flightHtml(bk.train) + (e.note ? `<p style="margin-top:12px">${esc(e.note)}</p>` : "") : no ? flightHtml(bk.flight, no, e.who) : bk?.rows ? rowsHtml(bk.rows) : `${e.it ? `<p lang="it">${esc(e.it)}</p>` : ""}${e.addr ? `<p class="mute" lang="it">${esc(e.addr)}</p>` : ""}${e.who ? `<p style="margin-top:12px">${esc(e.who.join(", "))}</p>` : ""}${e.note ? `<p style="margin-top:12px">${esc(e.note)}</p>` : ""}`}${e.todo ? `<div class="acts"><button class="btn main" data-a="item" data-id="${esc(e.todo)}">${icon("food")}식당 이야기 보기</button></div>` : ""}${L.some(p => p.id === e.place) ? `<div class="acts"><button class="btn main" data-a="place" data-id="${esc(e.place)}">${icon("sight")}명소 카드 보기</button></div>` : ""}${(l => l.length ? `<h2>둘러보는 순서</h2><ol class="stops">${l.map((x, i) => `<li><button class="row" data-a="item" data-id="${x.id}"><b class="num">${i + 1}</b><span class="grow"><h3>${x.name}</h3><p class="small mute">${x.dur}</p></span>${icon("arrow")}</button></li>`).join("")}</ol>` : "")((e.stops || []).map(poolOf).filter(Boolean))}${bk?.kind === "stay" && stays().some(b => b.id === bk.id && b.addr) ? `<div class="acts"><button class="btn main" data-a="booking" data-id="${esc(bk.id)}">${icon("stay")}숙소 둘러보기</button></div>` : ""}${ticketBtns(T.bookings.find(b => b.id === e.book), e.who)}${acts(e)}
  <label for="note">메모</label><textarea id="note" data-k="notes" data-id="${esc(e.id)}" placeholder="${code() ? "가족 모두에게 보입니다" : "이 기기에만 저장됩니다"}">${esc(S.get("notes", {})[e.id])}</textarea><div class="acts"><button class="btn" data-a="upload" data-id="${esc(e.id)}">${icon("album")}사진 올리기</button></div>${shots(e.id)}`, "event:" + id, () => eventSheet(id)); qrDraw();
}
const putBook = (id, v) => { const o = S.get("book", {}); let was = {}; try { was = JSON.parse(o[id] || "{}"); } catch { /* 새로 적는다 */ } o[id] = JSON.stringify({ ...was, ...v }); S.set("book", o); render(); };
const bkRead = () => $("bn") ? { name: $("bn").value.trim(), addr: $("ba").value.trim(), phone: $("bp").value.trim() } : {};
function bookSheet(id) {
  const b = books().find(x => x.id === id); if (!b) return; const stay = b.kind === "stay", share = code() ? "가족 모두에게 보입니다." : "이 기기에만 저장됩니다.";
  sheet(shead(esc(bkName(b)), esc(b.when || "")) + `${b.flight ? flightHtml(b.flight) : b.train ? qrHtml(b) + flightHtml(b.train) : `<div class="seg" role="group" aria-label="예약 상태">${STS.map(s => `<button data-a="bkSet" data-id="${esc(id)}" data-c="${s}" aria-pressed="${s === b.status}">${s}</button>`).join("")}</div>`}${due(b)}${b.rows ? rowsHtml(b.rows) : `${b.detail ? `<p style="margin-top:12px">${esc(b.detail)}</p>` : ""}${b.addr ? `<p class="mute" lang="it" style="margin-top:8px">${esc(b.addr)}</p>` : ""}`}${b.todo ? `<div class="acts"><button class="btn main" data-a="item" data-id="${esc(b.todo)}">${icon("food")}식당 이야기 보기</button></div>` : ""}${ticketBtns(b)}${stay ? goStay(b) : ""}${acts({ ...b, it: b.name || b.it })}
  ${stay ? `<form data-f="book" data-id="${esc(id)}"><label for="bn">숙소 이름</label><input id="bn" maxlength="80" autocomplete="off" value="${esc(b.name)}"><label for="ba">이탈리아어 주소</label><input id="ba" maxlength="160" autocomplete="off" placeholder="예: Via Nazionale 1, 00184 Roma" value="${esc(b.addr)}"><label for="bp">전화번호</label><input id="bp" type="tel" maxlength="30" autocomplete="off" placeholder="예: +39 06 1234 5678" value="${esc(b.phone)}"><p class="small mute">${share} 예약번호와 금액은 적지 마세요.</p><div class="acts"><button class="btn main wide">저장</button></div></form>` : ""}
  <label for="ref">예약번호와 메모</label><textarea id="ref" data-k="refs" data-id="${esc(b.id)}" placeholder="이 기기에만 저장돼요">${esc(S.get("refs", {})[b.id])}</textarea><p class="small mute">인터넷에 올라가지 않고 이 기기에만 남아요.</p>`, "book:" + id, () => bookSheet(id)); qrDraw();
}
const itVoice = () => window.speechSynthesis?.getVoices().find(v => v.lang.replace("_", "-").startsWith("it"));
function speak(t, lang = "it-IT", end) {
  if (!("speechSynthesis" in window)) return toast("이 기기에서는 소리를 낼 수 없어요");
  const u = new SpeechSynthesisUtterance(t); u.lang = lang; if (lang === "it-IT") { u.rate = .85; const v = itVoice(); if (v) u.voice = v; }
  u.onend = () => end?.(); u.onerror = e => { end?.(); if (e.error !== "canceled" && e.error !== "interrupted") toast("소리를 내지 못했어요"); };
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}
const localDay = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-"); };
const unesc = h => { const t = document.createElement("textarea"); t.innerHTML = h; return t.value; };
/* 찍은 시각: 파일 날짜는 고르는 순간으로 바뀔 수 있어서 사진(JPEG, HEIC)과 영상(MOV, MP4) 속 촬영 정보를 먼저 읽는다 */
async function shotAt(file) {
  const other = file.lastModified || Date.now(), N = 1048576, find = (d, w) => { const k = [...w].map(c => c.charCodeAt(0)); for (let i = d.indexOf(k[0]); i >= 0; i = d.indexOf(k[0], i + 1)) if (k.every((c, j) => d[i + j] === c)) return i; return -1; };
  try {
    if (isVid(file)) {
      for (const from of [0, Math.max(0, file.size - 2 * N)]) {
        const d = new Uint8Array(await file.slice(from, from + 2 * N).arrayBuffer()), i = find(d, "mvhd"); if (i < 0) continue;
        const v = new DataView(d.buffer), s = v.getUint8(i + 4) ? Number(v.getBigUint64(i + 8)) : v.getUint32(i + 8), at = (s - 2082844800) * 1000; if (at > 1e12 && at < Date.now() + 864e5) return at;
      }
      return other;
    }
    const d = new Uint8Array(await file.slice(0, N).arrayBuffer()), i = Math.max(find(d, "Exif\0\0II"), find(d, "Exif\0\0MM")); if (i < 0) return other;
    const v = new DataView(d.buffer), b = i + 6, le = d[b] === 0x49, u2 = o => v.getUint16(b + o, le), u4 = o => v.getUint32(b + o, le);
    const tags = o => Object.fromEntries(Array.from({ length: u2(o) }, (_, i) => o + 2 + i * 12).map(e => [u2(e), e])), text = (e, n) => String.fromCharCode(...Array.from({ length: n }, (_, i) => v.getUint8(b + u4(e + 8) + i)));
    const ex = tags(u4(4))[0x8769], t = ex && tags(u4(ex + 8)); if (!t?.[0x9003]) return other;
    const m = text(t[0x9003], 19).match(/^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d:\d\d)$/), z = t[0x9011] ? text(t[0x9011], 6) : "", at = m ? Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}${/^[+-]\d\d:\d\d$/.test(z) ? z : ""}`) : NaN;
    return at > 0 ? at : other;
  } catch { return other; } // 촬영 정보가 없으면 파일 날짜를 쓴다
}
const jpg = (x, w, h) => { const k = Math.min(1, 1800 / Math.max(w, h)), c = document.createElement("canvas"); c.width = w * k; c.height = h * k; const g = c.getContext("2d"); if (x) g.drawImage(x, 0, 0, c.width, c.height); else { g.fillStyle = "#6f7157"; g.fillRect(0, 0, c.width, c.height); } return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error("사진 변환 실패")), "image/jpeg", .82)); };
const blank = () => jpg(null, 1200, 900); // 이 기기가 못 여는 형식이어도 원본은 올린다
async function poster(file) {
  const v = document.createElement("video"), url = URL.createObjectURL(file), on = n => new Promise((ok, no) => { v.addEventListener(n, ok, { once: true }); v.addEventListener("error", no, { once: true }); setTimeout(no, 8000); });
  try { const ready = on("loadeddata"); v.muted = v.playsInline = true; v.preload = "auto"; v.src = url; v.play().catch(() => {}); await ready; v.pause(); const s = on("seeked"); v.currentTime = Math.min(.5, (v.duration || 0) / 2); await s; return await jpg(v, v.videoWidth, v.videoHeight); }
  finally { v.removeAttribute("src"); URL.revokeObjectURL(url); }
}
async function shrink(file) { const b = await createImageBitmap(file); return jpg(b, b.width, b.height); }
function backup() {
  const data = {}; KEYS.forEach(k => { const v = S.get(k, null); if (v !== null) data[k] = v; }); data.plan = plan();
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ trip: T.id, version: 1, data })], { type: "application/json" }));
  a.download = `${T.id}-backup-${localDay()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
}
async function restore(file) {
  try {
    const j = JSON.parse(await file.text()); if (j.trip !== T.id || !j.data) throw 0;
    if (!confirm("이 기기의 내용을 백업 파일의 내용으로 바꿀까요?")) return;
    KEYS.forEach(k => k in j.data && S.set(k, j.data[k])); (j.data.plan || []).forEach(({ item, ...v }) => putPlan(item, v)); render(); toast("복원했어요");
  } catch { toast("이 앱의 백업 파일이 아니에요"); }
}
function search(q) {
  q = q.trim().toLowerCase(); const has = (...a) => a.some(x => String(x || "").toLowerCase().includes(q));
  $("hits").innerHTML = !q ? "" : (POOL.filter(x => has(x.name, x.it, x.cityName, x.cityIt, x.line, x.story, KIND[x.kind][2], x.award && AW[x.award][0], x.type, x.tag, ...(x.also || []).map(a => a.tag), x.reason, x.area, x.dish, ...(x.look || []))).map(x => `<li><button class="row" data-a="item" data-id="${x.id}">${icon(x.hours ? mark1(x) : KIND[x.kind][0])}<span class="grow"><h3>${x.name}</h3><p class="small mute"><span lang="it">${esc(x.it)}</span></p></span></button></li>`).join("") + allEvents().filter(e => has(e.title, e.it, e.addr, e.note, ...(e.who || []), e.day.title, cityOf(e.day.city)?.name)).map(e => evRow(e, true)).join("")
    + books().filter(b => has(b.title, b.name, b.when, b.detail, b.addr)).map(bkRow).join("")
    + G.phrases.flatMap(([, l], i) => l.map((p, j) => has(...p) ? phRow(p, i, j) : "")).join("")
    + G.tips.filter(t => has(...t)).map(t => `<li class="row"><span class="grow"><h3>${t[0]}</h3><p>${t[1]}</p></span></li>`).join("")) || `<li class="row mute">찾은 내용이 없어요.</li>`;
}

/* ── 동작 ── */
let tt; function toast(m, undo, label = "되돌리기") {
  const t = $("toast"); ($("sheet").open ? $("sheet") : document.body).append(t); t.textContent = m; t.classList.add("on"); t.classList.toggle("act", !!undo);
  if (undo) { const b = document.createElement("button"); b.textContent = label; b.onclick = () => { t.classList.remove("on", "act"); undo(); }; t.append(b); }
  clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on", "act"), undo ? 5000 : 2600);
}
/* ── 움직임: 담기, 빼기, 완료. 동작 줄이기를 켠 기기에서는 쓰지 않는다 ── */
const calm = matchMedia("(prefers-reduced-motion:reduce)"), SPRING = "cubic-bezier(.3,1.6,.5,1)";
const buzz = p => { try { navigator.vibrate?.(p); } catch { /* 진동이 없는 기기 */ } };
const move = (el, frames, o) => el && !calm.matches && el.animate ? el.animate(frames, o) : null;
const pop = (el, from = .5) => move(el, [{ transform: `scale(${from})` }, { transform: "scale(1)" }], { duration: 460, easing: SPRING });
const $add = id => $("app").querySelector(`.add[data-id="${CSS.escape(id)}"]`), $row = id => $("app").querySelector(`.edit[data-id="${CSS.escape(id)}"]`)?.closest("li");
function landed(id, isNew) { // 담은 카드의 사진이 내 스케줄 단추로 날아간다
  buzz(12); const add = $add(id), row = $row(id), to = $("app").querySelector('.rb[data-to="mine"]');
  if (row) { move(row, [{ opacity: 0, transform: "translateY(18px) scale(.96)" }, { opacity: 1, transform: "none" }], { duration: 480, easing: SPRING }); row.scrollIntoView({ block: "nearest", behavior: calm.matches ? "auto" : "smooth" }); }
  if (!add) return; pop(add, .3); add.classList.add("burst"); setTimeout(() => add.classList.remove("burst"), 700);
  move(add.parentNode.querySelector("img"), [{ transform: "scale(1.09)" }, { transform: "scale(1)" }], { duration: 620, easing: "ease-out" });
  if (!to || !isNew || calm.matches) return;
  const a = add.parentNode.getBoundingClientRect(), b = to.getBoundingClientRect(); if (a.bottom < 0 || a.top > innerHeight) return pop(to);
  const f = document.createElement("div"), k = Math.min(a.width, 150); f.className = "fly"; f.style.cssText = `left:${a.left + (a.width - k) / 2}px;top:${a.top + (a.height - k) / 2}px;width:${k}px;height:${k}px;${kept(id) ? (u => u ? `background-image:url(${u})` : "background-color:#4a5030")(keptUrl.get(kept(id))) : dine(id) && !PH[id] ? "background-color:#4a5030" : `background-image:url(${src(id)})`}`; document.body.append(f);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = Math.max(b.top, -60) + b.height / 2 - (a.top + a.height / 2);
  f.animate([{ transform: "scale(.7)", opacity: 0 }, { transform: "scale(1)", opacity: 1, offset: .22 }, { transform: `translate(${dx * .55}px,${dy * .55 - 46}px) scale(.55)`, opacity: 1, offset: .62 }, { transform: `translate(${dx}px,${dy}px) scale(.1)`, opacity: .3 }], { duration: 760, easing: "cubic-bezier(.5,0,.3,1)" }).finished.catch(() => {}).then(() => { f.remove(); pop(to, .7); pop(to.querySelector("b"), 0); });
}
function unplan(id) {
  const before = plan(), row = $row(id); putPlan(id, null); $("sheet").close(); buzz([8, 40, 8]);
  const undo = () => { const { item, ...v } = before.find(m => m.item === id); putPlan(id, v); render(); landed(id); };
  const end = () => { render(); pop($add(id), 1.5); toast("내 스케줄에서 뺐습니다", undo); };
  const h = row?.offsetHeight, a = move(row, [{ height: h + "px", opacity: 1, transform: "none" }, { height: h + "px", opacity: 0, transform: "translateX(-40px)", offset: .5 }, { height: 0, paddingTop: 0, paddingBottom: 0, opacity: 0, transform: "translateX(-40px)" }], { duration: 360, easing: "ease-in-out", fill: "forwards" });
  if (a) { row.style.overflow = "hidden"; a.finished.then(end, end); } else end();
}
async function copy(s) { try { await navigator.clipboard.writeText(s); toast("복사했어요"); } catch { toast("복사하지 못했어요"); } }
const flip = (k, id) => { const o = S.get(k, {}); o[id] ? delete o[id] : o[id] = 1; S.set(k, o); render(); };
/* ── 긴 화면: 날짜로 바로 가기. 아래 메뉴에서 지금 화면을 다시 누르면 맨 위로 간다 ── */
const glide = y => scrollTo({ top: y, behavior: calm.matches ? "auto" : "smooth" }), bottom = () => document.documentElement.scrollHeight - innerHeight;
let aim = "";
function spy() { // 지금 보고 있는 날짜를 위쪽 줄에 표시한다
  const nav = $("app").querySelector("nav.days"); if (!nav) return;
  const line = nav.offsetHeight + 60, ds = T.days.map(d => d.date), cur = aim || (scrollY > 20 && scrollY >= bottom() - 4 ? ds.at(-1) : ds.filter(d => $("d-" + d).getBoundingClientRect().top <= line).at(-1) || ds[0]);
  const b = nav.querySelector(`[data-to="${cur}"]`); if (b.hasAttribute("aria-current")) return;
  nav.querySelector("[aria-current]")?.removeAttribute("aria-current"); b.setAttribute("aria-current", "date");
  nav.scrollTo({ left: b.offsetLeft - nav.clientWidth / 2 + b.offsetWidth / 2, behavior: calm.matches ? "auto" : "smooth" });
}
addEventListener("scroll", () => {
  spy();
}, { passive: true });
["touchstart", "wheel", "keydown"].forEach(t => addEventListener(t, () => { aim = ""; }, { passive: true }));
const named = f => T.locked ? joinSheet("찜과 스케줄은 가족 코드를 입력하면 쓸 수 있습니다.") : members().includes(mineOf()) ? f() : nameSheet(f); // 이름을 고르지 않았으면 먼저 묻는다
const putFix = (key, v) => { const o = S.get("fix", {}); v ? o[key] = v : delete o[key]; S.set("fix", o); };
const A = {
  jump: d => { aim = d.to; spy(); glide(scrollY + $("d-" + d.to).getBoundingClientRect().top - $("app").querySelector("nav.days").offsetHeight - 20); },
  go: d => { if (location.hash.slice(1) === d.to || (d.to === "spots" && tab() === "spots") || (d.to === "home" && !location.hash)) { aim = ""; glide(0); } else location.hash = d.to; }, close: () => leave(), event: d => eventSheet(d.id), booking: d => { const b = books().find(x => x.id === d.id); b?.kind === "stay" && b.addr ? hotelSheet(d.id) : bookSheet(d.id); }, bkEdit: d => bookSheet(d.id), innAll: d => innAll(d.id, d.c),
  innTab: d => { const st = $("sheet").querySelector(".strip"), e = st && [...st.children].find(x => x.dataset.g === String(d.c)); innTab(String(d.c)); if (e) st.scrollTo({ left: e.offsetLeft }); },
  chk: d => flip("checks", d.id), copy: d => copy(d.q),
  driver: d => sheet(shead("기사님께 보여주기") + `<div class="show" lang="it">${esc(d.n && d.n !== d.q ? d.n + ", " : "")}${esc(d.q)}<small>Mi porti a questo indirizzo, per favore.</small></div>`),
  say: d => { const [i, j] = d.id.split("."), p = G.phrases[i][1][j]; sheet(shead("보여주기") + `<div class="show" lang="it">${p[0]}<small lang="ko">${p[2]}<br>${p[1]}</small></div><div class="acts"><button class="btn main" data-a="speak" data-q="${esc(p[0])}">${icon("sound")}소리로 듣기</button></div>`); },
  wish: d => named(() => {
    const me = mineOf(), on = !look().wish(me, d.id), open = $("sheet").open; S.set("wish", { ...S.get("wish", {}), [`${me}/${d.id}`]: on ? 1 : 0 }); buzz(on ? 12 : 8); render();
    const heart = open && $("sheet").querySelector(`.add[data-id="${CSS.escape(d.id)}"]`); if (heart) { heart.classList.toggle("on", on); heart.setAttribute("aria-pressed", on); pop(heart, on ? .3 : 1.4); } // 숙소 카드 안의 이웃 카드
    else if (open) { const y = $("sheet").scrollTop; placeSheet(d.id); $("sheet").scrollTop = y; pop($("sheet").querySelector(".wish svg"), .3); }
    const b = $add(d.id); if (b) { pop(b, on ? .3 : 1.4); if (on) { b.classList.add("burst"); setTimeout(() => b.classList.remove("burst"), 700); } }
    if (!open) on && daysFor(poolOf(d.id)).length && !inPlan(d.id) && !allFix().some(m => m.item === d.id) ? toast("찜했습니다", () => addSheet(d.id), "날짜 정하기") : toast(on ? "찜했습니다" : "찜을 취소했습니다");
  }),
  pick: d => named(() => {
    const me = mineOf(), s = slotOf(d.id); if (!s.who.includes(me)) return toast("이때는 함께 있지 않아 고를 수 없습니다");
    const on = !look().pick(s.id, me, d.c); S.set("pick", { ...S.get("pick", {}), [`${s.id}/${me}/${d.c}`]: on ? 1 : 0 }); buzz(on ? 12 : 8); render();
    pop($("app").querySelector(`.hb[data-c="${CSS.escape(d.c)}"] svg`), on ? .3 : 1.4);
  }),
  fix: d => named(() => {
    const s = slotOf(d.id), key = s.meal ? s.id : `${s.id}/${d.c}`, was = S.get("fix", {})[key]; putFix(key, `${d.c}|${mineOf()}|`); if ($("sheet").open) $("sheet").close();
    render(); buzz(12); scrollTo(0, 0); toast(`${slotName(s)}에 함께 가기로 했습니다`, () => { putFix(key, was); render(); });
  }),
  fixAll: d => named(() => { // 가까이 모인 후보를 한 번에 정한다
    const s = slotOf(d.id), ids = d.c.split(","), was = S.get("fix", {}), key = i => `${s.id}/${i}`; S.set("fix", { ...was, ...Object.fromEntries(ids.map(i => [key(i), `${i}|${mineOf()}|`])) });
    render(); buzz(12); scrollTo(0, 0); toast(`${slotName(s)}에 ${ids.length}곳을 정했습니다`, () => { const o = S.get("fix", {}); ids.forEach(i => was[key(i)] ? o[key(i)] = was[key(i)] : delete o[key(i)]); S.set("fix", o); render(); });
  }),
  unfix: d => named(() => { const was = S.get("fix", {})[d.id]; putFix(d.id); render(); toast("정한 것을 취소했습니다", () => { putFix(d.id, was); render(); }); }),
  slotAll: d => { slotMore = d.id; render(); },
  item: d => placeSheet(d.id), add: d => addSheet(d.id), pickDay: d => { const t = $("pt").value; addSheet(d.id, d.c, $("sheet").querySelector("form").dataset.about); $("pt").value = t; }, pickPart: d => addSheet(d.id, $("sheet").querySelector("form").dataset.date, d.c),
  unplan: d => unplan(d.id), dayAdd: d => dayAdd(d.c), own: d => ownForm({ kind: d.id, date: d.c, about: d.id === "meal" ? "점심" : "오후" }), ownEdit: d => { const m = inPlan(d.id); if (m) ownForm({ ...m }); },
  ownSet: d => { const o = { ...ownRead(), [d.id]: d.c }, y = $("sheet").scrollTop; if (d.id === "about") o.time = ""; else if (o.time) o.about = ""; ownForm(o); $("sheet").scrollTop = y; },
  mate: d => { const go = () => { const [date, time, about] = d.c.split("|"), was = inPlan(d.id), { kind, title, addr } = ownOf(d.id) || {}; putPlan(d.id, { date, time, about, ...(poolOf(d.id) ? {} : { kind, title, addr, note: was?.note || "" }) }); $("sheet").close(); render(); landed(d.id, !was); toast(was ? `${C.fmt(date)}로 옮겨 같이 갑니다` : `${C.fmt(date)} 내 스케줄에 넣었습니다`); }; members().includes(mineOf()) ? go() : nameSheet(go); },
  place: d => placeSheet(d.id), locate: () => { toast("위치를 찾고 있어요"); locate(true); if (tab() === "spots") render(); },
  listen: (d, el) => {
    const p = poolOf(d.id), set = on => { el.setAttribute("aria-pressed", on); el.classList.toggle("live", on); el.querySelector("span").textContent = on ? "그만 듣기" : "설명 듣기"; };
    if (!window.speechSynthesis || speechSynthesis.speaking) { window.speechSynthesis?.cancel(); set(false); if (!window.speechSynthesis) speak(""); return; }
    speak(`${p.name}. ${p.line}. ${p.story}`, "ko-KR", () => set(false)); set(true);
  },
  stamp: d => { if (!mark(d.id)) { const f = found(); delete f[d.id]; S.set("found", f); } render(); placeSheet(d.id); },
  speak: d => speak(d.q), upload: d => upload(d.id), photo: d => photoSheet(d.id), iam: d => setMe(d.id),
  hold: () => { S.raw("hold", S.get("hold", 0) ? 0 : 1); render(); send(); }, saveAll: () => saveAll(),
  orig: async d => { const a = album.find(x => x.id === d.id); try { const u = new URL(await origUrl(a)); u.searchParams.set("download", "1"); location.href = u; } catch { toast("원본을 받지 못했습니다"); } },
  delPhoto: async d => { if (!confirm("삭제할까요? 원본도 함께 지워집니다.")) return; try { await P.del(d.id); await dropTodo(d.id); } catch { return toast("삭제하지 못했습니다"); } album = album.filter(a => a.id !== d.id); render(); leave(); if (code()) push({ ["photo/" + d.id]: [null, Date.now()] }); toast("삭제했습니다"); },
  fxload: () => loadFx(true),
  fxset: () => sheet(shead("환율 직접 입력") + `<form data-f="rate"><label for="rv">1유로는 몇 원인가요?</label><input id="rv" inputmode="decimal" required value="${fx()?.rate ?? ""}"><div class="acts"><button class="btn main wide">저장</button></div></form>`),
  who: () => nameSheet(), me: d => { claim(d.id); S.set("me", d.id); adopt(); render(); sync(); },
  poll: d => pollForm(d.id), pollRow: () => { const b = $("pcs"); b.insertAdjacentHTML("beforeend", pick1("", "", b.children.length + 1)); b.lastElementChild.focus(); },
  pollMore: d => { if (!members().includes(S.get("me", ""))) return nameSheet(() => A.pollMore(d)); sheet(shead("후보 추가", esc(polls().find(q => q.id === d.id)?.q || "")) + `<form data-f="pollMore" data-id="${esc(d.id)}"><label for="pm">후보</label><input id="pm" required maxlength="60" autocomplete="off"><div class="acts"><button class="btn main wide">추가</button></div></form>`); },
  pollEnd: d => { const { [d.id]: q } = S.get("polls", {}); if (!q) return; putPolls({ [d.id]: { ...q, end: q.end ? 0 : 1 } }); render(); toast(q.end ? "투표를 다시 열었습니다" : "투표를 마감했습니다"); },
  pollDel: d => { if (!confirm("이 투표를 삭제할까요?")) return; putPolls(Object.fromEntries(Object.keys(S.get("polls", {})).filter(k => k === d.id || k.startsWith(d.id + "/")).map(k => [k, null]))); $("sheet").close(); render(); toast("삭제했습니다"); },
  vote: d => { const me = S.get("me", ""); if (!members().includes(me)) return nameSheet(() => A.vote(d)); const v = S.get("votes", {}); v[d.id] = v[d.id] || {}; v[d.id][me] === d.c ? delete v[d.id][me] : v[d.id][me] = d.c; S.set("votes", v); render(); },
  delMember: d => { if (S.get("me", "") === d.id) S.set("me", ""); S.set("members", members().filter(m => m !== d.id)); render(); },
  ticket: d => ticketSheet(d.id, d.c),
  qr: d => { const s = $("sheetBody").querySelector(".qr"); s.outerHTML = qrHtml(T.bookings.find(b => b.id === d.id), d.c); qrDraw(); },
  qrJoin: d => joinSheet("기차표에는 예약번호가 있어서 가족 코드를 입력한 기기에서만 열립니다.", () => bookSheet(d.id)),
  retrip: () => { tripAt = 0; return sync(); }, retry: () => { album.forEach(a => { delete a.bad; delete a.fail; }); todo.forEach(o => { delete o.fail; }); render(); toast("다시 올리고 있습니다"); sync(); send(); },
  bkSet: d => { putBook(d.id, { ...bkRead(), status: d.c }); const y = $("sheet").scrollTop; bookSheet(d.id); $("sheet").scrollTop = y; toast(`${d.c}${d.c === "예약 예정" || d.c === "미예약" ? "으로" : "로"} 바꿨습니다`); },
  join: () => joinSheet("가족에게 받은 코드를 적어 주세요."),
  invite: async () => { const url = joinLink(); if (navigator.share) try { return await navigator.share({ title: document.title, url }); } catch (e) { if (e.name === "AbortError") return; } copy(url); },
  leave: () => { if (!confirm("이 기기에서 가족 공유를 끊을까요? 일정과 보관해 둔 e티켓도 이 기기에서 지웁니다. 가족 코드를 다시 입력하면 돌아옵니다.")) return; forget(); },
  backup, restore: () => $("file").click()
};
const F = {
  poll: f => {
    const id = f.dataset.id || uid(), o = S.get("polls", {}), now = Date.now(), out = {}, seen = new Set(); let n = 0;
    for (const x of document.querySelectorAll("#pcs input")) {
      const t = x.value.trim(), c = x.dataset.c, dup = seen.has(t); seen.add(t);
      if (!t || dup) { if (c) out[id + "/" + c] = null; continue; }
      const k = id + "/" + (c || uid()), was = o[k]; n++; if (was?.t !== t) out[k] = { t, by: was?.by || S.get("me", ""), at: was?.at || now + n };
    }
    if (n < 2) return toast("서로 다른 후보를 두 개 이상 적어 주세요");
    const q = $("pq").value.trim(); if (!q) return; if (o[id]?.q !== q) out[id] = { by: S.get("me", ""), at: now, ...o[id], q };
    putPolls(out); $("sheet").close(); render(); toast(f.dataset.id ? "저장했습니다" : "투표를 올렸습니다");
  },
  pollMore: f => { const t = $("pm").value.trim(), q = polls().find(x => x.id === f.dataset.id); if (!t || !q) return; if (q.choices.some(c => c.title === t)) return toast("이미 있는 후보입니다"); putPolls({ [q.id + "/" + uid()]: { t, by: S.get("me", ""), at: Date.now() } }); $("sheet").close(); render(); toast("후보를 추가했습니다"); },
  own: () => { const { item, kind, title, date, addr, note, time, about } = ownRead(), id = item || "x-" + uid(); if (!time && !about) draft.about = "오후"; const ab = time ? "" : about || "오후";
    putPlan(id, { kind, title, addr, note, date, time: time || PARTS.find(p => p[0] === ab)[1], about: ab }); $("sheet").close(); render(); landed(id, !item); toast(item ? "저장했습니다" : `${C.fmt(date)} 내 스케줄에 넣었습니다`); },
  plan: f => { const { id, date, about } = f.dataset, t = $("pt").value, isNew = !inPlan(id); putPlan(id, { date, time: t || PARTS.find(p => p[0] === about)?.[1] || "09:00", about: t ? "" : about || "오전" }); $("sheet").close(); render(); landed(id, isNew); toast(isNew ? `${C.fmt(date)} 내 스케줄에 넣었습니다` : `${C.fmt(date)} ${t || about || "오전"}으로 바꿨습니다`.replace("후으로", "후로")); },
  book: f => { putBook(f.dataset.id, bkRead()); leave(); toast("숙소 정보를 저장했습니다"); },
  join: async () => { const then = afterJoin; if (await join($("jc").value.trim())) S.get("me", "") ? then?.() : nameSheet(then); },
  iam: () => { const n = $("iName").value.trim(); if (n) setMe(n); },
  rate: () => { const r = +$("rv").value.replace(/,/g, ""); if (!(r > 0)) return toast("환율을 숫자로 적어 주세요"); S.set("fx", { rate: r, at: Date.now(), manual: true }); $("sheet").close(); render(); },
  member: () => { const n = $("mName").value.trim(); if (!n) return; if (members().includes(n)) return toast("다른 이름을 써 주세요"); S.set("members", [...members(), n]); render(); $("mName").focus(); }
};
document.addEventListener("click", e => { if (e.target === $("sheet")) return leave(); const b = e.target.closest("[data-a]"); if (!b || b.getAttribute("aria-busy")) return;
  const a = b.dataset.a; waiting(b, A[a]?.(b.dataset, b));
  if (["chk", "vote", "stamp"].includes(a)) { const n = document.querySelector(`[data-a="${a}"][data-id="${CSS.escape(b.dataset.id)}"]${b.dataset.c ? `[data-c="${CSS.escape(b.dataset.c)}"]` : ""}`); if (n && /true/.test(n.getAttribute("aria-pressed") || n.getAttribute("aria-checked"))) { buzz(8); pop(n.querySelector(".box,svg"), .4); } }
});
function waiting(el, job) { if (!el || !job?.then) return; const t = setTimeout(() => el.setAttribute("aria-busy", "true"), 120), end = () => { clearTimeout(t); el.removeAttribute("aria-busy"); }; job.then(end, end); }
document.addEventListener("submit", e => { e.preventDefault(); const b = e.target.querySelector(".btn.main"); if (!b?.getAttribute("aria-busy")) waiting(b, F[e.target.dataset.f]?.(e.target)); });
document.addEventListener("input", e => {
  const t = e.target, r = fx()?.rate, n = +t.value?.replace?.(/,/g, "");
  if (t.dataset.k) { const o = S.get(t.dataset.k, {}); t.value ? o[t.dataset.id] = t.value : delete o[t.dataset.id]; S.set(t.dataset.k, o); }
  else if (t.id === "q") search(t.value);
  else if (t.id === "fxE") $("fxK").value = r && t.value && n >= 0 ? Math.round(n * r).toLocaleString("ko-KR") : "";
  else if (t.id === "fxK") $("fxE").value = r && t.value && n >= 0 ? (n / r).toFixed(2) : "";
});
document.addEventListener("change", e => {
  const k = e.target.dataset?.fix, v = k && S.get("fix", {})[k]; if (v) { const [item, by] = v.split("|"); putFix(k, `${item}|${by}|${e.target.value}`); toast(e.target.value ? "시간을 저장했습니다" : "시간을 지웠습니다"); }
  if (e.target.id === "pick" && e.target.files.length) { const l = [...e.target.files]; e.target.value = ""; addPhotos(l); } if (e.target.id === "file" && e.target.files[0]) { restore(e.target.files[0]); e.target.value = ""; } });
/* 화면이 다시 그려져도 스크롤과 초점이 유지되게 한다 */
const typing = () => $("sheet").open || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
const parts = () => { const [v, a] = decodeURIComponent(location.hash.slice(1)).split("/"); return [v === "do" ? "spots" : Object.hasOwn(V, v) ? v : "home", a]; };
const tab = () => parts()[0];
const TABS = [["home", "home", "오늘"], ["days", "cal", "일정"], ["spots", "sight", "명소"], ["album", "album", "앨범"], ["more", "more", "더보기"]];
/* 같은 화면을 다시 그릴 때는 달라진 곳만 고친다. 통째로 바꾸면 옆으로 넘긴 자리를 잃고 사진이 다시 나타나며 깜빡인다 */
const keyOf = n => n.dataset?.id || n.firstElementChild?.dataset?.id || "";
const alike = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && (a.nodeType !== 1 || keyOf(a) === keyOf(b));
const samePic = (a, b) => ["data-t", "data-l", "src"].some(k => a.getAttribute(k) && a.getAttribute(k) === b.getAttribute(k)); // 받기 전에는 번호로, 받은 뒤에는 주소로 적힌다
function patch(a, b) {
  if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  if (a.nodeName === "IMG" ? !samePic(a, b) : /^(INPUT|TEXTAREA|SELECT|VIDEO)$/.test(a.nodeName)) return a.replaceWith(b);
  if (a.nodeName === "IMG") return; // 이미 받은 사진은 그대로 둔다
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  patchAll(a, b);
}
function patchAll(a, b) {
  let at = a.firstChild; const rest = [...b.childNodes];
  rest.forEach((n, i) => {
    while (at && !alike(at, n) && !rest.slice(i).some(m => alike(at, m))) { const gone = at; at = at.nextSibling; gone.remove(); }
    let hit = at; while (hit && !alike(hit, n)) hit = hit.nextSibling;
    if (!hit) return a.insertBefore(n, at);
    if (hit === at) at = at.nextSibling; else a.insertBefore(hit, at);
    patch(hit, n);
  });
  while (at) { const gone = at; at = at.nextSibling; gone.remove(); }
}
let drawn = null;
function render() {
  const [v, a] = parts(), f = document.activeElement?.dataset, sel = f?.a && $("app").contains(document.activeElement) ? `[data-a="${f.a}"]${f.id ? `[data-id="${CSS.escape(f.id)}"]` : ""}${f.c ? `[data-c="${CSS.escape(f.c)}"]` : ""}` : "";
  const html = T.locked && LOCK[v] ? top(LOCK[v]) + `<div class="wrap">${lockHtml()}</div>` : V[v](a), view = location.hash || "#home", same = drawn === view; drawn = view;
  if (same) { const t = document.createElement("template"); t.innerHTML = html; tidy(t.content); patchAll($("app"), t.content); } else { $("app").innerHTML = html; tidy($("app")); }
  document.body.className = "v-" + v;
  const cur = TABS.some(t => t[0] === v) ? v : ["slot", "route", "stay", "back"].includes(v) ? "days" : "more";
  $("tabs").innerHTML = TABS.map(t => `<button data-a="go" data-to="${t[0]}"${t[0] === cur ? ' aria-current="page"' : ""}>${icon(t[1])}${t[2]}</button>`).join("");
  lazy(); spy();
  if (!same) $("app").querySelectorAll(".seg [aria-pressed=true]").forEach(b => { const s = b.parentElement, x = b.getBoundingClientRect(), y = s.getBoundingClientRect(); s.scrollLeft += x.left + x.width / 2 - y.left - y.width / 2; }); // 고른 도시가 화면 밖에 숨지 않게
  if (sel) $("app").querySelector(sel)?.focus({ preventScroll: true });
}
function bar() { const m = [!navigator.onLine && "오프라인이에요. 저장된 내용을 보여주고 있어요.", T.demo && "예시 화면이에요. 실제 계획이 아니에요."].filter(Boolean); $("bar").textContent = m.join(" "); $("bar").hidden = !m.length; }
function invited() { // 초대 링크로 들어온 경우. 주소에 코드가 남지 않게 바로 지운다
  const m = location.hash.match(/^#join\/([\w-]{8,60})$/); if (!m) return false;
  history.replaceState(null, "", location.pathname + location.search + "#home");
  if (code() !== m[1]) join(m[1]).then(ok => { if (!ok) { joinSheet("초대 링크로 연결하지 못했습니다. 인터넷을 확인한 뒤 연결을 다시 눌러 주세요."); $("jc").value = m[1]; } else if (!S.get("me", "")) nameSheet(); }); return true;
}
let last = tab();
addEventListener("hashchange", () => { aim = ""; invited(); $("sheet").close(); render(); scrollTo(0, 0);
  move($("app"), [{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" }); if (tab() !== last) pop($("tabs").querySelector("[aria-current] svg"), .7); last = tab();
  $("app").querySelector(".days [aria-current]")?.scrollIntoView({ inline: "center", block: "nearest" }); });
addEventListener("online", () => { bar(); loadFx(); loadWx(); sync(); }); addEventListener("offline", bar);
const tick = () => { if (tab() === "home" && !typing()) render(); };
setInterval(tick, 30000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { tick(); loadFx(); loadWx(); sync(); } });
setInterval(() => { if (!document.hidden) sync(); }, 60000);
$("sheet").addEventListener("cancel", e => { if (trail.length && e.target === $("sheet")) { e.preventDefault(); leave(); } }); // 뒤로 가기와 Esc
$("sheet").addEventListener("close", () => window.speechSynthesis?.cancel());
// 맨 위까지 올라온 창을 아래로 끌면 닫힌다. 적던 내용이 있으면 실수로 사라지지 않게 닫지 않는다.
{ const box = $("sheet"); let g = null;
  const slide = y => { box.style.transition = "none"; box.style.transform = `translateY(${y}px)`; };
  const free = () => { box.offsetHeight; box.style.transition = box.style.transform = ""; };
  const filled = () => [...box.querySelectorAll("input,textarea")].some(i => i.value !== i.defaultValue);
  const drop = () => { if (g?.on) free(); g = null; };
  box.addEventListener("touchstart", e => { drop(); const t = e.touches[0]; if (e.touches.length > 1 || box.scrollTop > 0 || e.target.closest(".tk,input,textarea,select,video") || filled()) return; g = { x: t.clientX, y: t.clientY, py: t.clientY, pt: e.timeStamp, log: [[e.timeStamp, t.clientY]], on: false }; }, { passive: true });
  box.addEventListener("touchmove", e => { if (!g) return; if (e.touches.length > 1) return drop();
    const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
    if (!g.on) { if (!dx && !dy) return; if (dy <= Math.abs(dx) || box.scrollTop > 0 || !e.cancelable) { g = null; return; } g.on = true; }
    if (e.cancelable) e.preventDefault(); g.py = t.clientY; g.pt = e.timeStamp; g.log = [...g.log.filter(x => g.pt - x[0] < 100), [g.pt, g.py]]; slide(Math.max(0, dy)); }, { passive: false });
  box.addEventListener("touchend", e => { if (!g?.on) { g = null; return; } const dy = g.py - g.y, [t0, y0] = g.log[0], v = e.timeStamp - g.pt > 90 || g.pt <= t0 ? 0 : (g.py - y0) / (g.pt - t0); g = null; if (v > -.2 && (dy > Math.min(140, box.offsetHeight * .25) || (dy > 30 && v > .35))) leave(); free(); });
  box.addEventListener("touchcancel", drop); }
adopt(); invited(); bar(); render();
{ let m = ""; try { m = sessionStorage.getItem("italy-say"); sessionStorage.removeItem("italy-say"); } catch { /* 알림만 빠진다 */ } if (m) { toast(m); if (!T.locked && !members().includes(mineOf())) nameSheet(); } } loadFx(); loadWx(); loadAlbum(); if (T.locked) sync(); if (S.get("geo", 0)) locate(false);
if ("serviceWorker" in navigator && /^http/.test(location.protocol)) navigator.serviceWorker.register("italy_2027_sw.js", { scope: "./italy_2027" }).catch(() => {});
})();
