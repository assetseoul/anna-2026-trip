/* 이탈리아 2027 가족 공유. 가족 코드(ITALY_FAMILY_CODE)를 아는 사람만 읽고 쓸 수 있다.
   비공개 Blob 저장소에 state.json(투표, 메모, 사람별 스케줄, 사진 목록), photo/*.jpg, ticket/*.jpg 를 둔다. */
import { timingSafeEqual, createHash } from "node:crypto";
import { get, put, del, head } from "@vercel/blob";

const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const hash = s => createHash("sha256").update(s).digest();
const json = (o, status = 200) => Response.json(o, { status, headers: { "Cache-Control": "no-store" } });
const KEY = /^(done|notes|votes|photo|plan)\/[\p{L}\p{N}_.\-/]{1,100}$/u;
const MAX = 4_400_000;

async function denied(req) {
  const want = norm(process.env.ITALY_FAMILY_CODE), got = norm(req.headers.get("x-family-code"));
  if (want.length >= 12 && timingSafeEqual(hash(want), hash(got))) return null;
  await new Promise(r => setTimeout(r, 700)); // 코드를 대입해 보는 시도를 늦춘다
  return json({ error: "code" }, 401);
}
const file = u => {
  const p = u.searchParams.get("photo"), t = u.searchParams.get("ticket");
  if (p && /^[a-z0-9]{8,30}$/.test(p)) return `photo/${p}.jpg`;
  if (t && /^[a-z0-9-]{3,40}$/.test(t)) return `ticket/${t}.jpg`;
  return null;
};
async function read() {
  const r = await get("state.json", { access: "private", useCache: false });
  return r?.statusCode === 200 ? { cells: (await new Response(r.stream).json()).cells, etag: r.blob.etag } : { cells: {}, etag: null };
}

export async function GET(req) {
  const no = await denied(req); if (no) return no;
  const path = file(new URL(req.url)); if (!path) return json({ error: "bad" }, 400);
  const r = await get(path, { access: "private" });
  if (r?.statusCode !== 200) return json({ error: "none" }, 404);
  return new Response(r.stream, { headers: { "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" } });
}

export async function POST(req) {
  const no = await denied(req); if (no) return no;
  const u = new URL(req.url);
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
      if (k.startsWith("photo/") && c[0] === null && /^photo\/[a-z0-9]{8,30}$/.test(k)) gone.push(k + ".jpg");
      cells[k] = c; changed = true;
    }
    if (!changed) return json({ cells });
    try {
      await put("state.json", JSON.stringify({ cells }), { access: "private", contentType: "application/json", ...(etag ? { allowOverwrite: true, ifMatch: etag } : {}) });
      if (gone.length) await del(gone).catch(() => {});
      return json({ cells });
    } catch (e) { if (i === 7) throw e; await new Promise(r => setTimeout(r, 60 + Math.random() * 250 * (i + 1))); } // 다른 사람이 먼저 저장했으면 다시 읽어 합친다
  }
}
