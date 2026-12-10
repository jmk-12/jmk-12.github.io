---
layout: null
---
/* 데일리 브리핑 앱(PWA) — 오프라인 도우미
 * - 사이트 화면(HTML·CSS·JS·그림)은 "인터넷 먼저, 안 되면 저장본" 방식으로 보여 줍니다.
 * - 브리핑 데이터는 briefing.js가 브라우저에 따로 저장해 두므로, 오프라인에서도 마지막 내용이 보입니다.
 * - 사이트를 다시 배포할 때마다 저장 공간 이름이 바뀌어 예전 저장본은 자동으로 지워집니다. */
const VERSION = '{{ site.time | date: "%s" }}';
const CACHE = 'briefing-' + VERSION;
const PRECACHE = [
  '/', '/briefings.html', '/life.html', '/footprints.html', '/offline.html',
  '/assets/css/style.css', '/assets/css/refine.css', '/assets/css/mobile.css',
  '/assets/js/briefing-tools.js', '/assets/js/briefing.js', '/assets/js/totop.js', '/assets/js/pwa.js',
  '/assets/img/favicon.svg', '/assets/img/hero.svg',
  '/assets/img/cover-briefing.svg', '/assets/img/cover-weekly.svg',
  '/assets/img/app/icon-192.png'
];
// 글꼴·마크다운 도구처럼 거의 바뀌지 않는 외부 파일
const CDN_HOSTS = ['cdn.jsdelivr.net'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.all(PRECACHE.map((url) => cache.add(url).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('briefing-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 같은 사이트: 인터넷 먼저 → 실패하면 저장본 → 그래도 없으면 오프라인 안내
  if (url.origin === self.location.origin) {
    // 페이지(HTML)는 브라우저 저장본을 건너뛰고 서버에 새 버전이 있는지 꼭 확인 (사이트를 고친 뒤 예전 화면이 남지 않게)
    const fresh = req.mode === 'navigate' ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(req);
    event.respondWith(
      fresh
        .then((res) => {
          // 주소 끝 '/'가 붙는 등 서버가 주소를 바꿔 준 페이지는 그대로 넘기면 브라우저가 거부하므로 새 응답으로 감쌈
          if (res.redirected && req.mode === 'navigate') res = new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers });
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req, { ignoreSearch: true }).then((hit) =>
            hit || (req.mode === 'navigate' ? caches.match('/offline.html') : Response.error())
          )
        )
    );
    return;
  }

  // 외부 고정 파일(CDN): 저장본 먼저 → 없으면 받아서 저장
  if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(
      caches.match(req).then((hit) =>
        hit || fetch(req).then((res) => {
          if (res.ok || res.type === 'opaque') {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
      )
    );
  }
  // 그 밖의 외부 요청(Apps Script, 날씨 등)은 건드리지 않습니다.
});
