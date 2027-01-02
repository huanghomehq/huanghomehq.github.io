/* Kiwi Play offline support. Only removes its own old caches (other apps share this web address). Everything is served from the tablet's saved copy first, so the app opens with no connection.
   When online, each file is quietly re-downloaded in the background; the new copy is used the next time the app opens. */
const CACHE = 'jla-v1-37';
const FILES = ['./', 'index.html', 'style.css', 'art.js', 'cbn.js', 'games.js', 'pages.js', 'app.js', 'lessons.json', 'stories.json', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'art/pages/firetruck.png', 'art/pages/dumptruck.png', 'art/pages/starhero.png', 'art/pages/garbage.png', 'art/pages/mixer.png', 'art/pages/tractor.png', 'art/pages/digger.png', 'art/pages/tow.png', 'art/tiles/make.png', 'art/tiles/letters.png', 'art/tiles/numbers.png', 'art/tiles/puzzles.png', 'art/pages/whale.png', 'art/pages/space.png', 'art/scenes/park.jpg', 'art/pages/octopus.png', 'art/pages/seaturtle.png', 'art/pages/basketball.png', 'art/pages/baseball.png', 'art/pages/racecar.png', 'art/scenes/farm.jpg', 'art/scenes/beach.jpg', 'art/pages/crab.png', 'art/pages/jet.png', 'art/pages/schoolbus.png', 'art/pages/icecream.png', 'art/pages/police.png', 'art/scenes/town.jpg', 'art/scenes/space.jpg', 'art/pages/pickup.png', 'art/pages/monster.png', 'art/pages/hearthero.png', 'art/pages/flyhero.png', 'art/pages/herodog.png', 'art/pages/robothero.png', 'art/pages/herocity.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.indexOf('jla-') === 0 && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const font = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (url.origin !== self.location.origin && !font) return;
  // Recorded voice: its own store that survives app updates. Recordings: saved copy first. List: newest first.
  if (url.pathname.indexOf('/voice/') >= 0) {
    e.respondWith(caches.open('kiwi-voice').then((c) => {
      if (/manifest\.json$/.test(url.pathname)) {
        return fetch(req).then((res) => { if (res && res.ok) c.put(req, res.clone()); return res; }).catch(() => c.match(req)).then((r) => r || new Response('{}', { status: 504 }));
      }
      return c.match(req).then((hit) => hit || fetch(req).then((res) => { if (res && res.ok) c.put(req, res.clone()); return res; }).catch(() => new Response('', { status: 504 })));
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then((c) => c.match(req, { ignoreSearch: true }).then((hit) => {
    const net = fetch(req).then((res) => { if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone()); return res; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return net.then((res) => res || (req.mode === 'navigate' ? c.match('index.html') : new Response('', { status: 504 })));
  })));
});
