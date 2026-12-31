/* 이탈리아 2027 가족 공유. 일정, 이름, 항공편, 예약은 trip.json 에 있다. 가족 코드(ITALY_FAMILY_CODE)를 아는 사람만 읽고 쓸 수 있다.
   비공개 Blob 저장소에 state.json(투표와 후보, 찜과 함께 정한 곳, 메모, 사람별 스케줄, 사진 목록), photo/*.jpg(줄인 사진), orig/*(원본 사진과 영상), ticket/*.jpg 를 둔다.
   원본은 커서 함수를 거치지 않는다. 파일 하나에만 쓸 수 있는 짧은 허가를 내주면 휴대폰이 저장소에 바로 올리고 받는다. */
import { timingSafeEqual, createHash } from "node:crypto";
import { get, put, del, head, list, issueSignedToken, presignUrl, BlobNotFoundError } from "@vercel/blob";
import { generateClientTokenFromReadWriteToken } from "@vercel/blob/client";

const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const hash = s => createHash("sha256").update(s).digest();
const json = (o, status = 200) => Response.json(o, { status, headers: { "Cache-Control": "no-store" } });
const KEY = /^(done|notes|votes|polls|photo|plan|wish|pick|fix|book)\/[\p{L}\p{N}_.\-/]{1,100}$/u;
const MAX = 4_400_000, BIG = 8e9, ALL = 200e9; // 원본 한 개와 전체의 한도. 요금이 뜻밖에 늘지 않게 막는다
const ORIG = /^([a-z0-9]{8,30})\.[a-z0-9]{2,5}$/;

async function denied(req) {
  const want = norm(process.env.ITALY_FAMILY_CODE), got = norm(req.headers.get("x-family-code"));
  if (want.length >= 12 && timingSafeEqual(hash(want), hash(got))) return null;
  await new Promise(r => setTimeout(r, 700)); // 코드를 대입해 보는 시도를 늦춘다
  return json({ error: "code" }, 401);
}
/* 외우기 쉬운 짧은 코드(ITALY_PIN)를 긴 가족 코드로 바꿔 준다. 짧은 코드는 대입하기 쉬우니 견주기 전에 횟수를 먼저 적는다.
   다섯 번 틀리면 한 시간 쉬고, 맞힌 사람 없이 서른 번 틀리면 닫는다(저장소의 pin.json 을 지우면 다시 열린다). 초대 링크와 이미 연결한 기기는 영향이 없다. */
async function pin(req) {
  const want = norm(process.env.ITALY_PIN), got = norm((await req.text()).slice(0, 100)), o = { access: "private", contentType: "application/json", allowOverwrite: true };
  if (!want || !got) return json({ error: "code" }, 401);
  for (let i = 0; i < 4; i++) {
    const r = await get("pin.json", { access: "private", useCache: false }), was = r?.statusCode === 200 ? await new Response(r.stream).json() : { bad: 0, until: 0 };
    if (was.bad >= 30 || was.until > Date.now()) return json({ error: "wait" }, 429);
    const bad = was.bad + 1;
    try { await put("pin.json", JSON.stringify({ bad, until: bad % 5 ? 0 : Date.now() + 36e5 }), { ...o, ...(r?.statusCode === 200 ? { ifMatch: r.blob.etag } : { allowOverwrite: false }) }); }
    catch { await new Promise(r => setTimeout(r, 100 + Math.random() * 300)); continue; } // 동시에 들어온 시도도 하나씩 센다
    if (!timingSafeEqual(hash(want), hash(got))) return json({ error: "code" }, 401);
    await put("pin.json", JSON.stringify({ bad: 0, until: 0 }), o);
    return json({ code: process.env.ITALY_FAMILY_CODE });
  }
  return json({ error: "wait" }, 429);
}
const file = u => {
  const p = u.searchParams.get("photo"), t = u.searchParams.get("ticket");
  if (p && /^[a-z0-9]{8,30}$/.test(p)) return `photo/${p}.jpg`;
  if (t && /^[a-z0-9-]{3,40}$/.test(t)) return `ticket/${t}.jpg`;
  return null;
};
/* 버전 표시(etag)는 head 로 받는다. 파일이 1KB 를 넘으면 get 은 압축된 응답의 표시를 돌려주어 저장할 때 늘 어긋난다.
   표시를 먼저 받고 내용을 읽으면, 그 사이에 남이 저장했을 때 덮어쓰지 않고 다시 읽는다. */
async function read() {
  const h = await head("state.json").catch(e => { if (e instanceof BlobNotFoundError) return null; throw e; });
  if (!h) return { cells: {}, etag: null };
  const r = await get("state.json", { access: "private", useCache: false });
  if (r?.statusCode !== 200) throw new Error("state.json 을 읽지 못했습니다"); // 비어 있다고 보고 덮어쓰지 않는다
  return { cells: (await new Response(r.stream).json()).cells, etag: h.etag };
}

export async function GET(req) {
  const no = await denied(req); if (no) return no;
  const u = new URL(req.url), o = u.searchParams.get("orig");
  if (o) {
    if (!ORIG.test(o)) return json({ error: "bad" }, 400);
    const pathname = "orig/" + o, validUntil = Date.now() + 6 * 36e5;
    if (!await head(pathname).catch(() => null)) return json({ error: "none" }, 404);
    return json({ url: (await presignUrl(await issueSignedToken({ pathname, operations: ["get"], validUntil }), { operation: "get", pathname, access: "private", validUntil })).presignedUrl });
  }
  if (u.searchParams.has("trip")) {
    const r = await get("trip.json", { access: "private", useCache: false });
    return r?.statusCode === 200 ? new Response(r.stream, { headers: { "Content-Type": "application/json", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" } }) : json({ error: "none" }, 404);
  }
  const path = file(u); if (!path) return json({ error: "bad" }, 400);
  const r = await get(path, { access: "private" });
  if (r?.statusCode !== 200) return json({ error: "none" }, 404);
  return new Response(r.stream, { headers: { "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" } });
}

export async function POST(req) {
  if (new URL(req.url).searchParams.has("pin")) return pin(req);
  const no = await denied(req); if (no) return no;
  const u = new URL(req.url);
  const o = u.searchParams.get("orig");
  if (o) {
    const id = o.match(ORIG)?.[1], size = +u.searchParams.get("size"), pathname = "orig/" + o;
    if (!id || !(size > 0 && size <= BIG)) return json({ error: "bad" }, 400);
    const { cells } = await read(); if (cells["photo/" + id]?.[0] === null) return json({ error: "gone" }, 404);
    const was = await head(pathname).catch(() => null); if (was) return json({ done: 1 });
    if (Object.entries(cells).reduce((n, [k, [v]]) => n + (k.startsWith("photo/") && +v?.os || 0), size) > ALL) return json({ error: "full" }, 413);
    return json({ token: await generateClientTokenFromReadWriteToken({ pathname, maximumSizeInBytes: size, validUntil: Date.now() + 36e5, addRandomSuffix: false, allowOverwrite: false }) });
  }
  if (u.searchParams.has("trip")) { // 여행 데이터를 통째로 바꾼다. 바꾸기 전 것은 trip/ 아래에 남긴다
    const s = await req.text(); let t; try { t = JSON.parse(s); } catch { /* 아래에서 거른다 */ }
    if (s.length > 3e5 || t?.id !== "italy-2027" || ![t.members, t.days, t.bookings, t.cities].every(x => Array.isArray(x) && x.length)) return json({ error: "bad" }, 400);
    const o = { access: "private", contentType: "application/json" }, was = await get("trip.json", { access: "private", useCache: false });
    if (was?.statusCode === 200) await put(`trip/${Date.now()}.json`, await new Response(was.stream).text(), o);
    await put("trip.json", s, { ...o, allowOverwrite: true }); return json({ ok: 1 });
  }
  if (u.search) {
    const path = file(u), b = Buffer.from(await req.arrayBuffer());
    if (!path || b.length > MAX || b[0] !== 0xff || b[1] !== 0xd8) return json({ error: "bad" }, 400);
    try { await put(path, b, { access: "private", contentType: "image/jpeg" }); }
    catch (e) { if (!await head(path).catch(() => null)) throw e; } // 이미 올라간 파일은 바꾸지 않는다
    return json({ ok: 1 });
  }
  const sent = Object.entries((await req.json().catch(() => ({}))).cells || {}).slice(0, 500)
    .filter(([k, c]) => KEY.test(k) && Array.isArray(c) && c[1] > 0 && JSON.stringify(c[0] ?? null).length <= 4000)
    .map(([k, c]) => [k, [c[0] ?? null, Math.min(c[1], Date.now() + 6e4)]]);
  for (let i = 0; i < 8; i++) {
    const { cells, etag } = await read(), gone = []; let changed = false;
    for (const [k, c] of sent) if (!cells[k] || cells[k][1] < c[1]) {
      if (k.startsWith("photo/") && cells[k] && cells[k][0] === null) continue; // 지운 사진은 되살아나지 않는다
      if (k.startsWith("photo/") && c[0] === null && /^photo\/[a-z0-9]{8,30}$/.test(k)) gone.push(k.slice(6));
      cells[k] = c; changed = true;
    }
    if (!changed) return json({ cells });
    try {
      await put("state.json", JSON.stringify({ cells }), { access: "private", contentType: "application/json", ...(etag ? { allowOverwrite: true, ifMatch: etag } : {}) });
      for (const id of gone) await list({ prefix: `orig/${id}.` }).then(l => del([`photo/${id}.jpg`, ...l.blobs.map(b => b.pathname)])).catch(() => {});
      return json({ cells });
    } catch (e) { if (i === 7) throw e; await new Promise(r => setTimeout(r, 60 + Math.random() * 250 * (i + 1))); } // 다른 사람이 먼저 저장했으면 다시 읽어 합친다
  }
}
