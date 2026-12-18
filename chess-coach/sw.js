/* Offline support: online, every file comes fresh from the network (and is cached); offline, the cached copy. Bump VERSION on each release. */
const VERSION = 'chess-coach-v17';
const ASSETS = ['./', './index.html', './style.css', './manifest.webmanifest', './icon-192.png', './icon-512.png',
  './js/engine.js', './js/openings.js', './js/eco.js', './js/lessons.js', './js/coach.js', './js/profile.js', './js/pieces.js', './js/app.js', './js/worker.js', './js/maia.js', './js/maia-worker.js', './models/maia-1100.bin', './js/puzzles.json'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // network first (so updates show up at once), the cached copy when offline
  e.respondWith(fetch(e.request).then(r => {
    if (r && r.ok) { const cp = r.clone(); caches.open(VERSION).then(c => c.put(e.request, cp)); }
    return r;
  }).catch(() => caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true }))));
});
