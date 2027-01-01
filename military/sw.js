/* 军事理论手机版 Service Worker
   导航请求：网络优先（保证拿到最新版），断网时回退到上次缓存（考场没网也能用） */
const CACHE = "slovo-military-2027-01-01.6";
const INDEX = new URL("index.html", self.location).href;

self.addEventListener("install", () => { self.skipWaiting(); });

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k.startsWith("slovo-military-") && k !== CACHE).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req, { cache: "no-store" })
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(INDEX, copy));
          return res;
        })
        .catch(() => caches.match(INDEX).then(r => r || Response.error()))
    );
    return;
  }
  e.respondWith(caches.match(req).then(m => m || fetch(req)));
});
