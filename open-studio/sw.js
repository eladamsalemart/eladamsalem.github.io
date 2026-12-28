// Open Studio offline support. Pages, scripts and data come from the network first, so every push
// reaches the phone on the next open; images, space textures and libraries are kept once seen.
const VERSION = 'open-studio-ccd472b';
const ART = 'open-studio-art', ART_MAX = 300;      // the artists' pictures: kept across versions (each has its own name for good), the oldest leave first
const SHELL = ['./', 'index.html', 'app.js', 'sky.js', 'tour.js', 'artist.js', 'studio-page.js', 'add-work.js', 'work-kinds.js', 'cv.js', 'space/space.js', 'space/synth.js', 'space/plinths.js', 'space/viewer3d.js', 'space/art.js', 'space/hang-rules.js', 'space/outdoors.js', 'space/props.js', 'space/hang-editor.js', 'manifest.webmanifest', 'icons/icon-192.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== ART).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const keep = (req, res) => {
  if (res && (res.ok || res.type === 'opaque')) caches.open(VERSION).then(c => c.put(req, res));
};

// an artist's picture: from the phone when it was seen before. Asked for with CORS, so one copy serves both a page's <img> and a
// 3D room's texture (and its real size is counted); a refused answer is passed on and never kept
const ART_RE = /\.supabase\.co\/storage\/v1\/object\/public\/works\/(?![^?]*\/opt\/)[^?]+\.(jpe?g|png|webp)$/i;
// The site's own copy of it comes first (art_mirror.py): the artist's studio shows the addresses as the database holds them, and on
// 27.12 one opening of it took 45 MB from Supabase. A picture not copied (new, hidden) comes from Supabase
const COPIES = new URL('/open-studio-art/', self.location.origin).href;
let copies = null, copiesAt = 0;
async function own(address) {
  try {
    if (!copies || Date.now() - copiesAt > 600000) { copiesAt = Date.now(); copies = fetch(COPIES + 'index.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(j => new Set((j && j.files) || [])).catch(() => new Set()); }
    const p = decodeURIComponent(new URL(address).pathname.split('/object/public/works/')[1]);
    if (!(await copies).has(p)) return null;
    const r = await fetch(COPIES + 'works/' + p.split('/').map(encodeURIComponent).join('/'));
    return r.ok ? r : null;
  } catch { return null; }
}
async function art(req) {
  const c = await caches.open(ART).catch(() => null), hit = c && await c.match(req.url).catch(() => null);
  if (hit) return hit;
  let res = await own(req.url);
  if (!res) try { res = await fetch(req.url, { mode: 'cors', credentials: 'omit' }); } catch { return fetch(req); }
  if (c && res.ok) { const copy = res.clone(); c.put(req.url, copy).then(() => c.keys()).then(k => Promise.all(k.slice(0, Math.max(0, k.length - ART_MAX)).map(x => c.delete(x)))).catch(() => {}); }
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // videos are asked for in pieces (a phone plays them as they arrive): straight from the network
  if (/\.(mp4|webm|mov)$/i.test(url.pathname)) return;
  // the map's tiles: the browser's own cache keeps them; hundreds of tiles don't belong in the app's
  if (url.hostname === 'tiles.openfreemap.org') return;
  // directions are asked for afresh each time: never kept
  if (url.hostname === 'routing.openstreetmap.de') return;
  if (ART_RE.test(req.url)) { e.respondWith(art(req)); return; }
  // signing in: always the live answer, never kept
  if (url.hostname.endsWith('.supabase.co')) return;
  const lasting = /\.(png|jpe?g|webp|avif|gif|svg|woff2?|ttf)$/i.test(url.pathname)
    || url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'fonts.gstatic.com';
  if (lasting) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => { keep(req, res.clone()); return res; })));
  } else {
    // the network first, and past the browser's own cache too (the site lets it keep files for minutes): a
    // new version shows on the next opening, not ten minutes later
    e.respondWith(fetch(req, { cache: 'no-cache' })
      .then(res => { keep(req, res.clone()); return res; })
      .catch(() => caches.match(req).then(hit => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
  }
});
