/* 저장소 루트에 있어야 italy_2027.html 을 맡을 수 있다. 다른 앱에는 관여하지 않는다.
   온라인이면 항상 새 파일을 받고, 연결이 없거나 4초 넘게 걸리면 저장해 둔 파일을 쓴다. */
const CACHE = "italy-2027-v1";
const FILES = ["italy_2027.html", "italy/app.css", "italy/trip.js", "italy/demo.js", "italy/guide.js", "italy/places.js", "italy/core.js",
  "italy/app.js", "italy/manifest.webmanifest", "italy/icon-192.png", "fonts/PretendardVariable-subset.woff2",
  "fonts/Ronzino-Regular.woff2", "fonts/Ronzino-Medium.woff2", "fonts/Ronzino-Bold.woff2"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith("italy-2027-") && k !== CACHE && k !== "italy-2027-photos").map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (u.hostname === "upload.wikimedia.org" && e.request.mode === "cors") { // 한 번 본 명소 사진은 오프라인에서도 보이게
    e.respondWith(caches.open("italy-2027-photos").then(async c => {
      const hit = await c.match(e.request.url); if (hit) return hit;
      const r = await fetch(e.request); if (r.ok) c.put(e.request.url, r.clone()).catch(() => {}); return r;
    }));
    return;
  }
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), hit = await c.match(e.request, { ignoreSearch: true });
    if (hit && u.pathname.endsWith(".woff2")) return hit;
    const net = fetch(e.request).then(r => { if (r.ok) c.put(u.origin + u.pathname, r.clone()); return r; });
    if (!hit) return net;
    return Promise.race([net.then(r => r.ok ? r : hit).catch(() => hit), new Promise(r => setTimeout(() => r(hit), 4000))]);
  })());
});
