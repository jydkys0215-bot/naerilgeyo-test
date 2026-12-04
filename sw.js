/*
 * 타고 갈게요! 서비스 워커 (캐시 이름 naerilgeyo-*는 예전 설치본과 맞추려고 그대로): 홈 화면 앱으로 설치되게 하고, 한 번 연 뒤에는 신호가 약해도 열리게 함.
 * 페이지(index.html)는 네트워크 먼저 → 새 버전이 바로 반영되고, 안 되면 저장본.
 * 해시가 붙은 파일(assets)·아이콘은 저장본 먼저. 빌드마다 ?v=가 바뀌어 예전 저장본은 지움.
 */
const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const CACHE = `naerilgeyo-${VERSION}`;
const CORE = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  // 브라우저 HTTP 저장본(GitHub Pages는 10분)을 건너뛰고 서버에서 새로 받아 둠
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE.map((u) => new Request(u, { cache: 'reload' })))).catch(() => undefined));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('naerilgeyo-') && k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    // 페이지는 열 때마다 서버에 확인 (no-cache: 바뀌지 않았으면 304로 가볍게). 그냥 fetch하면 브라우저가
    // HTTP 저장본(GitHub Pages max-age=600)을 써서 새로 올린 버전이 최대 10분 늦게 보임
    event.respondWith(
      fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put('./index.html', copy));
          }
          return res;
        })
        .catch(() => caches.match('./index.html').then((hit) => hit || caches.match('./'))),
    );
    return;
  }
  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && (url.pathname.includes('/assets/') || url.pathname.includes('/icons/'))) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
