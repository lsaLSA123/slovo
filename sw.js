/* Service Worker：让网页版可以离线打开 / 安装到桌面（PWA）。
 * 发版时把 VER 改成新版本号（和 index.html 的 ?v= 一致），旧缓存自动清掉。 */
var VER = '10';
var CACHE = 'slovo-' + VER;
var SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './app.js?v=' + VER,
  './data/SLOVO_BOOKS.js?v=' + VER,
  './data/SLOVO_BOOK_ROWS.js?v=' + VER,
  './data/SLOVO_SENTENCES.js?v=' + VER,
  './data/SLOVO_AUDIO.js?v=' + VER,
  './data/SLOVO_ROOTS.js?v=' + VER,
  './data/SLOVO_DISCRIM.js?v=' + VER,
  './data/SLOVO_GRAMMAR.js?v=' + VER,
  './data/SLOVO_EXAMS.js?v=' + VER,
  './data/SLOVO_MISC.js?v=' + VER,
  './data/SLOVO_LIBRARY.js?v=' + VER,
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;
  /* 版本检查 / 下载 APK / 学习资料大文件：永远走网络，不缓存 */
  if (url.pathname.slice(-10) === '/version.js' || url.pathname.slice(-11) === '/version.json' || url.pathname.indexOf('/apk/') >= 0 || url.pathname.indexOf('/docs/') >= 0) return;

  if (req.mode === 'navigate') {
    /* 页面：网络优先，断网用缓存 */
    e.respondWith(
      fetch(req).then(function (r) {
        var cp = r.clone();
        caches.open(CACHE).then(function (c) { c.put('./index.html', cp); });
        return r;
      }).catch(function () { return caches.match('./index.html'); })
    );
    return;
  }

  /* 其它同源资源（脚本/数据/音频/图标）：缓存优先，没命中就网络并顺手缓存 */
  e.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (r) {
        if (r && r.ok) {
          var cp = r.clone();
          caches.open(CACHE).then(function (c) { c.put(req, cp); });
        }
        return r;
      });
    })
  );
});
