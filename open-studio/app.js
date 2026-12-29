// Open Studio prototype. Home → artist → exhibition (an album of works) → work, plus Search and Places.
// Content comes from the site's own /content/*.json plus studio/app/data/studio.json (Studio-only data),
// or from window.STUDIO_DATA in a baked preview.

import { cvDoc, cvHas } from './cv.js';
import { artHere, mapArt, artSnapshot } from './space/art.js';      // (the artists' pictures from the site itself, not from Supabase)
import { videoOf, isFlat, photosOf, playerHtml, videoMark, newestFirst, mountPlayers, clock, viewOf, sectionsOf, kindTitle } from './work-kinds.js';      // (a video work: its still, its player, the link to the whole of it)
import { hangOf } from './space/hang-rules.js';
import { pubUrl } from './space/viewer3d.js';      // (a 3D work's file address; the viewer is read only when one opens)
import { t as T, isHe, loc, arrow, bdi, medium as MED, cmText } from './i18n/i18n.js';      // (T: English is the key; Hebrew comes from i18n/he.js, loaded only when Hebrew is on)

// the small cube that says "3D" (a work you can turn in the hand)
const CUBE = '<svg class="cube" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/></svg>';
const app = document.getElementById('app');
// the shell's own words (tabs, loading), in the chosen language
document.querySelectorAll('[data-t]').forEach(e => { e.textContent = T(e.textContent); });
document.querySelectorAll('[data-ta]').forEach(e => e.setAttribute('aria-label', T(e.dataset.ta)));
{ const ld = document.querySelector('#app .loading'); if (ld) ld.textContent = T(ld.textContent); }

async function loadData() {
  if (window.STUDIO_DATA) return window.STUDIO_DATA;
  const get = url => fetch(url).then(r => r.json());
  // (the small files are all asked for at once: they used to be fetched one after the other, six round trips in a row)
  const later = Promise.all([get('data/thumbs.json').catch(() => ({})), get('data/demo/world.json').catch(() => null), get('data/virtual.json').catch(() => null)]);
  const indexP = get('data/spaces/index.json').catch(() => ({}));
  const names = ['settings', 'works', 'exhibitions', 'objects', 'cv'];
  const [settings, works, exhibitions, objects, cv, studio] = await Promise.all([...names.map(n => get(`/content/${n}.json`)), get('data/studio.json')]);
  // every exhibition the space pipeline has built a 3D space for (data/spaces/index.json lists them)
  const index = await indexP;
  // the inspection stage opens a space that is built but not yet published (?inspect=<slug>)
  const inspecting = new URLSearchParams(location.search).get('inspect');
  if (inspecting) index[inspecting] = {};
  const spaces = Object.fromEntries(await Promise.all(Object.keys(index).map(async k => [k, await get(`data/spaces/${k}.json`)])));
  // small versions of the site's images (written when the app is published), for grids and lists on a phone
  // the demo world: fictional artists, galleries and shows, to see the app full (data/demo/world.json)
  // virtual exhibitions: designed here, in rooms that exist only here (data/virtual.json, space/synth.js)
  const [thumbs, world, virtual] = await later;
  // the artists Open Studio has approved, their works and the exhibitions they published (Supabase): never waited
  // on. The app opens with what this phone had last time; the fresh list follows, and redraws only if it changed.
  let community = null;
  try { community = JSON.parse(localStorage.getItem('os-community') || 'null'); } catch {}
  return { settings, works, exhibitions, objects, cv, studio, spaces, thumbs, world, virtual, community };
}
// (the fresh answer, as a promise: the museum waits for it before it hangs its houses, see enterStreet)
let communityFresh = null, communityAsk = 0, communityState = 'asking', D = null;      // (asking | kept: this phone's own copy | live: the database's answer | failed)
// (what was asked for is known now: a page that was waiting for it is drawn, or says that it doesn't exist)
const settle = s => { communityState = s; if (document.querySelector('[data-opening]')) render(); };
const FRESH_MS = 600000, WAIT_MS = 120000, stored = k => { try { return localStorage.getItem(k); } catch { return null; } };
const LISTS = /^#?\/?$|^#\/(artists|shows|search|map)$|^#\/(artist|exhibition)\//;
function freshCommunity(d, force) {
  // (asked for at most every ten minutes: until then the phone's last copy is the answer. After the artist saves, `force` asks at once)
  // (a video that waits for the site's own copy is asked about again sooner)
  const wait = d.community && (d.community.works || []).some(w => w.video && w.video.waiting) ? WAIT_MS : FRESH_MS;
  D = d;
  if (!force && !document.querySelector('[data-opening]') && d.community && Date.now() - +(stored('os-community-at') || 0) < wait) { communityState = 'kept'; return communityFresh = Promise.resolve(); }
  const ask = ++communityAsk; communityState = 'asking';
  // (a phone with nothing yet: the site's own last copy comes at once, from beside the app; the database's answer follows and corrects it)
  if (!d.community) Promise.all([artSnapshot(), artHere()]).then(([c, here]) => { if (ask !== communityAsk || d.community || communityState !== 'asking') return; d.community = onSite(c, here); M = buildModel(d); if (LISTS.test(location.hash || '#/') && !openSpaceView && !entering) render(); }).catch(() => {});
  // (a first visit while the database doesn't answer: the site's own last copy, not kept as fresh, so the next opening asks again)
  let live = true;
  return communityFresh = communityData().catch(async x => { if (d.community && d.community.artists && d.community.artists.length) throw x; live = false; return onSite(await artSnapshot(), await artHere()); }).then(c => {
    if (ask !== communityAsk) return;      // (a later question is on its way: this answer may be from before the artist's save)
    const was = JSON.stringify(d.community || { artists: [], works: [], shows: [] }), now = JSON.stringify(c);
    try { localStorage.setItem('os-community', now); if (live) localStorage.setItem('os-community-at', Date.now()); } catch {}
    if (now === was) return settle(live ? 'live' : 'failed');
    d.community = c; M = buildModel(d); communityState = live ? 'live' : 'failed';
    // (the page being read isn't pulled from under the reader: only a list that can show the new ones is redrawn)
    if (LISTS.test(location.hash || '#/') && !openSpaceView && !entering) render(); else settle(communityState);
  }).catch(e => { console.warn('community', e); if (ask === communityAsk) settle('failed'); });
}
const DB = 'https://hlpzqeosdavfuzjgpwhy.supabase.co/rest/v1/', DB_KEY = 'sb_publishable_VKboaeE8UE3iwVKhyr4FSA_faDO17fu';
const onSite = (c, here) => { const mine = (signedIn() || {}).id, o = mapArt({ ...c, works: c.works.map(w => ({ ...w, ...(w.photos ? { photos: photosOf(w) } : {}), ...(w.model_path ? { model_path: pubUrl(w.model_path), model_poster: pubUrl(w.model_poster || '') } : {}), ...(w.video ? { video: { ...w.video, src: pubUrl(w.video.src || ''), poster: pubUrl(w.video.poster || '') } } : {}) })) }, here);
  // (a visitor never downloads a video from Supabase: until the site has its own copy, within the half hour, the still stands for it. The artist sees their own at once)
  for (const w of o.works) if (w.video && w.artist_id !== mine && /\.supabase\.co\//.test(w.video.src)) { w.video.src = ''; w.video.waiting = true; } return o; };
const ARTIST_COLS = 'id,slug,name,discipline,city,country,statement,bio,photo,hero,hero_pos,link,instagram,cv,exhibitions,works_view'.split(',');
async function communityData() {
  const signal = AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined;      // (only ever asked for in the background: the first paint is the phone's last copy)
  // (an answer that isn't one throws, so the phone keeps its last copy: on 26.12 a refused database emptied it)
  const q = path => fetch(DB + path, { headers: { apikey: DB_KEY }, signal }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  const [here, artists, works, shows, hidden] = await Promise.all([artHere(),
    q('artists?select=*&status=eq.approved').then(l => l.map(a => Object.fromEntries(ARTIST_COLS.filter(k => k in a).map(k => [k, a[k]])))),      // (every column, as with the works, so an older database never answers 400; only these are kept on the phone)
    q('works?select=*&order=position'),      // (every column: the 3D ones come with it once the database has them, and an older database never answers 400)
    q('virtual_shows?select=id,kind,slug,title,room,paint,centre,text,curator,works,plinths,starts,ends,owner_id,created_at,on_view,art_ord&status=eq.published'),
    q('app_hidden?select=key'),
  ]);
  return onSite({ artists, works, shows, hidden }, here);
}

// --- model -----------------------------------------------------------------
const slugify = s => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-') || 'untitled';
const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const curly = s => String(s || '').replace(/^"/, '“').replace(/"$/, '”');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// an artist's own address opens only when it is a web page (never javascript:, data: and the like)
const webLink = u => /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '';

// Every "a × b" pair recorded for a work: the description's line first (it came with the original records), then the size field.
function sizePairs(w) {
  const text = (w.description || '') + ' ' + (w.size || '');
  return [...text.matchAll(/(\d+(?:\.\d+)?)\s*[x×X]\s*(\d+(?:\.\d+)?)/g)].map(m => [+m[1], +m[2]]);
}

function buildModel(d) {
  const seen = new Set();
  const uniq = base => { let s = base, i = 2; while (seen.has(s)) s = `${base}-${i++}`; seen.add(s); return s; };
  const s = d.settings, studio = d.studio || { artists: [], exhibitions: {} };
  const meta = studio.artists[0] || {};
  const artist = {
    slug: meta.slug || 'elad-amsalem', name: (s.hero_title || 'Elad Amsalem').replace(/\n/g, ' '),
    label: s.hero_label, statement: s.hero_statement, hero: s.hero_image, portrait: s.about_portrait,
    discipline: meta.discipline || '', city: meta.city || '', country: meta.country || '',
  };
  seen.add(artist.slug);
  const works = d.works.map((w, i) => {
    const firstLine = (w.description || '').split('\n')[0].replace(/\s+/g, ' ').trim();
    const pairs = sizePairs(w);
    return {
      i, slug: uniq(slugify(`${w.title}-${w.year}`)), title: (w.title || 'Untitled').trim(), year: String(w.year || ''),
      medium: cap(firstLine) || w.tech || '', pairs, size: pairs.length ? `${pairs[0][0]} × ${pairs[0][1]} cm` : '',
      image: w.image, artist, ...(w.frame ? { frame: w.frame } : {}),
    };
  });
  // newest first, keeping the editor's order inside a year
  works.sort((a, b) => (+b.year || 0) - (+a.year || 0) || a.i - b.i);
  const byTitle = new Map(works.map(w => [w.title.toLowerCase(), w]));
  const exhibitions = d.exhibitions.map(e => {
    const lines = (e.description || '').split('\n').map(x => x.trim());
    const hasDates = /\d{4}/.test(lines[0] || '') && lines[0].length < 40;
    const extra = studio.exhibitions[e.title.trim()] || {};
    return {
      slug: uniq(slugify(e.title)), title: e.title.trim(), year: e.year, venue: (e.venue || '').trim(),
      dates: hasDates ? lines[0] : '', text: (hasDates ? lines.slice(1) : lines).filter(Boolean), images: e.images || [],
      city: extra.city || '', country: extra.country || '', confirmed: !!extra.confirmed, artist,
      works: (extra.works || []).map(t => byTitle.get(t.toLowerCase().trim())).filter(Boolean),
      maybe: (extra.maybe || []).map(t => byTitle.get(t.toLowerCase().trim())).filter(Boolean),
      space: (d.spaces || {})[extra.space || slugify(e.title)] || null,
      artists: [artist], kind: 'gallery', ...span(hasDates ? lines[0] : '', e.year), events: [],
      ...((d.world && d.world.venues || {})[e.title.trim()] || {}),
    };
  }).sort((a, b) => (+b.year || 0) - (+a.year || 0));
  const objects = d.objects.map(o => ({
    slug: uniq(slugify(o.title)), title: o.title.trim(), meta: o.meta || '', images: o.images || [],
    text: (o.description || '').split('\n').map(x => x.replace(/​/g, '').trim()).filter(Boolean),
  }));
  const cities = [];
  for (const e of exhibitions) if (e.city && !cities.some(c => c.name === e.city)) cities.push({ name: e.city, slug: slugify(e.city), country: e.country });
  if (artist.city && !cities.some(c => c.name === artist.city)) cities.push({ name: artist.city, slug: slugify(artist.city), country: artist.country });
  const m = { s, artist, artists: [artist], works, exhibitions, objects, cities, cv: d.cv, media: d.media || {}, thumbs: { ...(d.thumbs || {}) }, mids: {}, spaces: d.spaces || {},
    live: [], listings: [], places: {} };
  if (d.world) addWorld(m, d.world, uniq, seen);
  if (d.community) addCommunity(m, d.community, uniq, seen);
  if (d.virtual) { addVirtual(m, d.virtual, uniq, true); m.virtualColours = d.virtual.streetColours || {}; }
  if (d.community) addVirtual(m, { shows: d.community.shows.map(showOf(m)) }, uniq);
  // the owner is two artists here: the site's own content (the first) and the account made in the app (the twin, same name). One
  // person is one artist: the twin is an alias (no second entry in any list, its page is the first one's), and an exhibition of
  // the twin's that the first already has (the real ones are on both) is not shown twice
  const norm = t => String(t || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const twin = m.artists.find(x => x !== m.artist && x.community && norm(x.name) === norm(m.artist.name));
  if (twin) {
    twin.alias = true;
    const mine = new Set(m.exhibitions.filter(e => e.artist === m.artist).map(e => norm(e.title)));
    // (the order the artist gave the arches lives on the account's copy: the site's own exhibition takes it)
    for (const d of m.exhibitions) if (d.artist === twin && d.ord != null) { const k = m.exhibitions.find(e => e.artist === m.artist && norm(e.title) === norm(d.title)); if (k) k.ord = d.ord; }
    m.exhibitions = m.exhibitions.filter(e => !(e.artist === twin && e.kind !== 'online' && mine.has(norm(e.title))));
    for (const e of m.exhibitions) { if (e.artist === twin) e.artist = m.artist; if (e.artists) e.artists = [...new Set(e.artists.map(x => x === twin ? m.artist : x))]; }
  }
  // exhibitions the owner hid in the control room (nothing is deleted there: they can come back); the control room lists all of them
  m.allExhibitions = m.exhibitions.slice();
  m.hidden = new Set(((d.community && d.community.hidden) || []).map(r => r.key));
  m.exhibitions = m.exhibitions.filter(e => !m.hidden.has('ex:' + e.slug) && !m.hidden.has('ex:' + e.id));
  // the inspection opens a space by its own name: an artist's tour (built from what they gave in the app) has no
  // exhibition of the site's to hang on, so it gets a bare one here, only while being inspected
  const insp = new URLSearchParams(location.search).get('inspect');
  if (insp && m.spaces[insp] && !m.exhibitions.some(e => e.space === m.spaces[insp]))
    m.exhibitions.push({ slug: insp, title: m.spaces[insp].title || insp, year: '', venue: '', dates: '', text: [], images: [], city: '', country: '', confirmed: true,
      artist: m.artist, artists: [m.artist], works: [], maybe: [], space: m.spaces[insp], kind: 'gallery', ...span('', ''), events: [] });
  return m;
}

// artists on Open Studio (approved), with their works
function addCommunity(m, c, uniq, seen) {
  const A = new Map();
  for (const a of c.artists) {
    const slug = uniq(a.slug); seen.add(slug);
    const x = { slug, name: a.name, discipline: a.discipline || '', city: a.city || '', country: a.country || '', statement: a.statement || '', bio: a.bio || '',
      portrait: a.photo || '', label: [a.discipline, a.city].filter(Boolean).join(' · '), link: a.link || '', instagram: a.instagram || '', community: true, uid: a.id,
      cv: a.cv || [], hero: a.hero || '', heroPos: a.hero_pos || '', worksView: a.works_view || null };
    A.set(a.id, x); m.artists.push(x);
    // their past exhibitions, as shows of the past (with their installation photos)
    for (const [ord, e] of (a.exhibitions || []).entries()) {
      const lines = String(e.text || '').split(/\n+/).map(t => t.trim()).filter(Boolean);
      m.exhibitions.push({ id: e.id, slug: uniq(slugify(`${e.title}-${slug}`)), title: e.title, year: e.year || '', venue: e.venue || '', dates: e.dates || '', text: lines,
        images: (e.photos || []).map(p => p.src || p).filter(Boolean), city: e.city || '', country: '', confirmed: true, artist: x, artists: [x], works: [], maybe: [], building: e.tour === 'requested' || e.tour === 'building',
        space: (e.tour === 'live' && e.space && m.spaces[e.space.slug]) || null, workIds: e.works || [], kind: 'gallery', ...span(e.dates || '', e.year), events: [], community: true, ord });      // (ord: the place the artist gave it on their page)
    }
  }
  m.exhibitions.sort((p, q) => (+q.year || 0) - (+p.year || 0));
  for (const w of c.works) {
    const a = A.get(w.artist_id); if (!a) continue;
    const pairs = w.width && w.height ? [[+w.height, +w.width]] : [];
    m.works.push({ i: m.works.length, slug: uniq(slugify(`${w.title}-${a.slug}`)), id: w.id, title: w.title, year: w.year || '', medium: w.medium || '', pairs, source: w.source || '', added: w.created_at || w.createdAt || '', kind: w.kind || 'work', category: w.category || '',
      size: pairs.length ? `${pairs[0][0]} × ${pairs[0][1]} cm` : '', image: w.image, artist: a, community: true,
      width: +w.width || 0, height: +w.height || 0, depth: +w.depth || 0,
      ...(videoOf(w) ? { video: videoOf(w), kind: 'work' } : isFlat(w) ? { kind: 'work' } : {}),
      ...(w.model_path && w.model_status === 'done' && !isFlat(w) ? { model: pubUrl(w.model_path), modelPoster: pubUrl(w.model_poster || ''), kind: 'object' } : {}), ...(w.placement ? { placement: w.placement } : {}), ...(w.frame ? { frame: w.frame } : {}), ...(photosOf(w).length ? { photos: photosOf(w).map(p => p.image) } : {}) });
    if (w.thumb) m.thumbs[w.image] = w.thumb;
    for (const p of photosOf(w)) m.thumbs[p.image] = p.thumb;
  }
  // their exhibitions' works, now that the works are known
  for (const e of m.exhibitions) if (e.community && e.workIds) e.works = e.workIds.map(id => m.works.find(w => w.id === id)).filter(Boolean);
  m.works.sort((a, b) => (+b.year || 0) - (+a.year || 0) || a.i - b.i);
}
// a show from the database, in the shape of data/virtual.json (its works by id, or by the app's slug for the site's)
const showOf = m => v => {
  const made = v.created_at || new Date().toISOString();
  const owner = m.artists.find(a => a.uid === v.owner_id);
  const keys = (v.works || []).map(w => (m.works.find(x => (w.id && x.id === w.id) || (w.slug && x.slug === w.slug)) || {}).slug).filter(Boolean);
  const artists = [...new Set(keys.map(k => m.works.find(x => x.slug === k).artist.slug))];
  return { id: v.id, ord: v.art_ord != null ? v.art_ord - 0.5 : undefined, slug: v.slug || `show-${v.id.slice(0, 8)}`, kind: v.kind, title: v.title, artists: v.kind === 'artist' && owner ? [owner.slug] : artists, curator: v.curator || '',
    room: v.room, paint: v.paint, centre: v.centre, onview: !!v.on_view, start: v.starts || made.slice(0, 10), end: v.ends || `${+made.slice(0, 4) + 1}${made.slice(4, 10)}`,
    text: v.text ? v.text.split(/\n\s*\n/) : [], works: keys,
    // where the artist hung each work (wall, a, y) and stood the plinths: the room hangs the rest itself
    ...hangOf(v) };
};

// a virtual exhibition is an online show whose room is drawn here (space/synth.js) around the works it hangs
const ROOM_NAMES = { 'white-cube': 'White Cube', 'long-hall': 'Long Hall', vault: 'The Vault' };
// the ten spaces built in Blender (data/rooms/<slug>/, named <kind>[-small|-large])
const SPACE_KINDS = { 'white-cube': T('White cube'), loft: T('Industrial loft'), 'skylit-hall': T('Skylit museum hall'), salon: T('Salon'), concrete: T('Raw concrete'),
  studio: T('Artist studio'), apartment: T("Collector's home"), 'black-box': T('Black box'), 'glass-pavilion': T('Glass pavilion'), japanese: T('Japanese room') };
// a tour's source line as the pipeline writes it ('Built from 6 installation photos'), and a recorded size ('120 × 90 cm'), in the app's language
const srcText = s => { const m = /^Built from (\d+) installation photos$/.exec(s || ''); return m ? T('Built from {n} installation photos', { n: m[1] }) : T(s || ''); };
const roomTitle = r => ROOM_NAMES[r] || SPACE_KINDS[String(r).replace(/(-[23]r)?$/, '').replace(/-(small|large)$/, '')] || T('A virtual room');
const bakedRoom = r => !ROOM_NAMES[r] && SPACE_KINDS[String(r).replace(/(-[23]r)?$/, '').replace(/-(small|large)$/, '')] ? r : null;
function addVirtual(m, v, uniq, demo) {
  for (const x of v.shows || []) {
    const works = x.works.map(s => m.works.find(w => w.slug === s)).filter(Boolean);
    const artists = x.artists.map(s => m.artists.find(a => a.slug === s)).filter(Boolean);
    if (!works.length || !artists.length) continue;
    const start = new Date(`${x.start}T00:00`), end = new Date(`${x.end}T23:59`);
    const fmt = t => t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const room = roomTitle(x.room);
    m.exhibitions.push({
      slug: uniq(x.slug), title: x.id ? 'My Open Studio' : x.title, year: String(start.getFullYear()), venue: `Open Studio · ${room}`,      // (an artist's virtual exhibition is named only on the wall of its own room, in the tour) address: '',
      dates: `${fmt(start)} — ${fmt(end)}, ${end.getFullYear()}`, text: x.text || [], images: x.cover ? [x.cover] : [works[0].image], city: '', country: '',
      confirmed: true, artist: artists[0], artists, works, maybe: [], kind: 'online', start, end, hours: '', curator: x.curator || '',
      events: [], virtual: x, ord: x.ord, demo: !!demo,
      space: { source: `${room}, a virtual room`, virtual: { title: x.title, room: x.room, paint: x.paint, centre: x.centre, placements: x.placements, plinths: x.plinths, text: Array.isArray(x.text) ? x.text.join('\n\n') : (x.text || ''), by: artists[0] ? artists[0].name : '' } },
    });
  }
}

// a show's dates as days: "21 Feb — 30 May, 2026" (else the whole year it's from)
function span(dates, year) {
  const y = +(String(dates).match(/\d{4}/) || [year])[0] || new Date().getFullYear();
  const days = [...String(dates).matchAll(/(\d{1,2})\s+([A-Za-z]{3})/g)].map(m => new Date(`${m[1]} ${m[2]} ${y}`));
  if (days.length >= 2 && !isNaN(days[0]) && !isNaN(days[1])) return { start: days[0], end: new Date(+days[1] + 86399000) };
  return { start: new Date(y, 0, 1), end: new Date(y, 11, 31, 23, 59) };
}
const DAY = 86400000;
const today = () => { const t = new Date(); t.setHours(0, 0, 0, 0); return t; };
const inDays = (n, time) => { const t = today(); t.setDate(t.getDate() + n); if (time) { const [h, mi] = time.split(':'); t.setHours(+h, +mi); } return t; };

// the demo world joins the real content: its artists, works, shows (dates as days from today), the studio
// clips on artists' pages, and the galleries listed on the map that aren't on Open Studio
function addWorld(m, w, uniq, seen) {
  const A = new Map();
  for (const a of w.artists) {
    seen.add(a.slug);
    const x = { ...a, label: [a.discipline, a.city].filter(Boolean).join(' · '), country: a.country || 'Israel', demo: true };
    A.set(a.slug, x); m.artists.push(x);
  }
  const W = new Map();
  for (const v of w.works) {
    const [cw, ch] = v.size, x = { i: m.works.length, slug: uniq(v.slug), title: v.title, year: v.year, medium: v.medium, pairs: [[ch, cw]],
      size: `${ch} × ${cw} cm`, image: v.image, artist: A.get(v.artist), demo: true };
    W.set(v.slug, x); m.works.push(x);
  }
  m.works.sort((a, b) => (+b.year || 0) - (+a.year || 0) || a.i - b.i);
  for (const v of []) {                 // (the demo world's invented shows are no longer made: Shows holds real exhibitions only; the owner's word, 21.11)
    const start = inDays(v.start), end = new Date(+inDays(v.end) + DAY - 60000);
    const fmt = t => t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    m.exhibitions.push({
      slug: uniq(v.slug), title: v.title, year: String(start.getFullYear()), venue: v.venue, address: v.address || '',
      dates: `${fmt(start)} — ${fmt(end)}, ${end.getFullYear()}`, text: [v.text], images: v.images || [], city: v.city, country: v.country || (v.city ? 'Israel' : ''),
      confirmed: true, artist: A.get(v.artists[0]), artists: v.artists.map(s => A.get(s)), works: v.works.map(s => W.get(s)).filter(Boolean), maybe: [],
      space: null, kind: v.kind, start, end, hours: v.hours, at: v.at, curator: v.curator || '', demo: true,
      events: (v.events || []).map(e => ({ at: inDays(e.day, e.time), what: e.what })),
    });
  }
  m.exhibitions.sort((a, b) => b.end - a.end);
  for (const e of m.exhibitions) for (const ev of e.events) ev.show = e;
  m.live = w.live.map(p => ({ ...p, artist: A.get(p.artist), work: W.get(p.work) || null, at: new Date(Date.now() - p.ago * 3600000) }));
  m.listings = w.listings.map(l => ({ ...l, start: inDays(l.start), end: new Date(+inDays(l.end) + DAY - 60000),
    events: (l.events || []).map(e => ({ at: inDays(e.day, e.time), what: e.what })) }));
  for (const l of m.listings) for (const ev of l.events) ev.listing = l;
  m.places = w.places || {};
  Object.assign(m.thumbs, w.thumbs || {});
  Object.assign(m.mids, w.mids || {});
  for (const e of m.exhibitions) if (e.city && !m.cities.some(c => c.name === e.city)) m.cities.push({ name: e.city, slug: slugify(e.city), country: e.country });
}

// a CV as the site keeps it: lines in groups (Education, Solo Exhibitions...), each with its year
const cvOf = cv => {
  const groups = [...new Set(cv.map(l => l.group || ''))];
  return groups.map(g => `<section class="cv-g">${g ? `<h3>${esc(g)}</h3>` : ''}<dl>${cv.filter(l => (l.group || '') === g).map(l => `<div><dt>${esc(l.year)}</dt><dd>${esc(l.title)}${l.venue ? `<span>${esc(l.venue)}</span>` : ''}</dd></div>`).join('')}</dl></section>`).join('');
};

// where a show stands today
const status = e => { const now = Date.now(); return now < e.start ? 'soon' : now > e.end ? 'past' : 'on'; };
const isOn = e => status(e) === 'on';
const nextEvent = e => e.events.filter(v => +v.at > Date.now() - 3 * 3600000).sort((a, b) => a.at - b.at)[0];
// (an artist on Open Studio keeps their own order; the site's artists go newest first)
// The owner's page: the site's own content and the account of the same name are one person (buildModel, the twin). What he adds, changes
// or files in his studio is on the account, so its works are the page; the site's own stand in only for a work the account doesn't have.
const accountOf = a => a === M.artist ? M.artists.find(b => b.community && sameName(b, a)) : null;
function siteOnly(a, t) {
  const n = x => String(x || '').trim().toLowerCase().replace(/\s+/g, ' '), size = w => w.pairs && w.pairs[0] ? w.pairs[0].join('x') : '';
  let own = M.works.filter(w => w.artist === t), rest = M.works.filter(w => w.artist === a);
  // (the same work: by title and year, then by title, then one brought from the site and renamed since: same year, same size)
  for (const same of [(x, y) => n(x.title) === n(y.title) && x.year === y.year, (x, y) => n(x.title) === n(y.title), (x, y) => y.source === 'site' && x.year === y.year && size(x) && size(x) === size(y)])
    rest = rest.filter(x => { const k = own.findIndex(y => same(x, y)); if (k < 0) return true; own.splice(k, 1); return false; });
  return rest;
}
const newest = l => l.sort((x, y) => (+y.year || 0) - (+x.year || 0) || x.i - y.i);   // newest year first; inside a year, the artist's own order
const worksOf = a => { const t = accountOf(a), l = M.works.filter(w => w.artist === (t || a) && w.kind !== 'object'); return t ? newest(l).concat(siteOnly(a, t)).sort((x, y) => (+y.year || 0) - (+x.year || 0)) : a.community ? newest(l) : l; };
// (the owner's: only what is not among the site's own objects, which have their own pages)
const objectsOf = a => { const t = accountOf(a), l = M.works.filter(w => w.artist === (t || a) && w.kind === 'object'); return t ? l.filter(w => !M.objects.some(o => o.title.toLowerCase() === String(w.title).trim().toLowerCase())) : l; };
// an artist's shows, their own first (a group show after)
// the same person can be two artists here: the site's own content, and the account they made in the app (same name). Their virtual
// exhibitions live on the account, so the page of either one shows them (the real ones are on both, and are not doubled).
const sameName = (b, a) => b !== a && b.name && a.name && b.name.trim().toLowerCase() === a.name.trim().toLowerCase();
const twinOf = a => M.artists.find(b => sameName(b, a));
const showsOf = a => { const t = twinOf(a); return M.exhibitions.filter(e => (e.artists || [e.artist]).includes(a) || (t && t.alias && (e.artists || [e.artist]).includes(t))).sort((x, y) => (y.artist === a) - (x.artist === a)); };
const byOf = e => (e.artists || [e.artist]).map(a => a.name).join(' × ');
const dayName = t => { const d = Math.round((new Date(t).setHours(0, 0, 0, 0) - today()) / DAY); return d === 0 ? T('Tonight') : d === 1 ? T('Tomorrow') : t.toLocaleDateString(loc, { weekday: 'short' }); };
const hm = t => t.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
const evWhen = ev => {
  if (isHe) { const n = Math.round((new Date(ev.at).setHours(0, 0, 0, 0) - today()) / DAY); return `${T(ev.what)} ${n === 0 ? 'הערב' : n === 1 ? 'מחר' : 'ב' + ev.at.toLocaleDateString(loc, { weekday: 'long' })} ב־${hm(ev.at)}`; }
  const d = dayName(ev.at); return `${ev.what} ${d === 'Tonight' || d === 'Tomorrow' ? d.toLowerCase() : d} · ${hm(ev.at)}`;
};
const dm = t => t.toLocaleDateString(loc, { day: 'numeric', month: isHe ? 'long' : 'short' });
// what is happening now (a show open, an opening tonight, the last days, a note from the studio) is written by hand, as
// on Home; everything else stays in type
const lh = t => `<span class="lh">${esc(t)}</span>`;
function when(e) {
  const st = status(e), left = Math.ceil((e.end - Date.now()) / DAY), ev = nextEvent(e);
  if (e.kind === 'online' && st === 'on') return left <= 7 ? T('Online · closing in {n} days', { n: left }) : T('Online now · open all the time');
  if (st === 'soon') return ev ? evWhen(ev) : T('Opens {date}', { date: dm(e.start) });
  if (st === 'on') return ev && +ev.at - Date.now() < 2 * DAY ? evWhen(ev) : left <= 7 ? (left === 1 ? T('Closing in 1 day') : T('Closing in {n} days', { n: left })) : T('On until {date}', { date: dm(e.end) });
  return e.space ? T('Closed · walk it in 3D') : T('Closed {date}', { date: e.end.toLocaleDateString(loc, { month: isHe ? 'long' : 'short', year: 'numeric' }) });
}

// following artists (kept on this phone); to start with, a few
const FOLLOW_KEY = 'os-following';
function following() {
  try { const f = JSON.parse(localStorage.getItem(FOLLOW_KEY)); if (Array.isArray(f)) return f; } catch {}
  return [M.artist.slug, 'vincent-van-gogh', 'berthe-morisot'];
}
function setFollow(slug, on) {
  const f = new Set(following()); if (on) f.add(slug); else f.delete(slug);
  try { localStorage.setItem(FOLLOW_KEY, JSON.stringify([...f])); } catch {}
}

// what this phone opened last (artists, exhibitions, their 3D spaces, works, places on the art map), newest first:
// the nearest stars of Home's sky
const RECENT_KEY = 'os-recent';
function recent() { try { const r = JSON.parse(localStorage.getItem(RECENT_KEY)); if (Array.isArray(r)) return r; } catch {} return []; }
function remember(item) {
  const r = [item, ...recent().filter(x => !(x.k === item.k && x.id === item.id))].slice(0, 16);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(r)); } catch {}
}
function rememberHash(hash) {
  let framed = false; try { framed = window.top !== window.self; } catch { framed = true; }
  if (framed) return;                          // (Home shows a room in a frame: that isn't a visit)
  const m = hash.match(/^#\/(artist|exhibition|work|place)\/([^/]+)(\/space)?$/);
  if (m) remember({ k: m[3] ? 'space' : m[1], id: decodeURIComponent(m[2]), t: Date.now() });
}

// --- helpers ---------------------------------------------------------------
let M;
const src = p => M.media[p] || p;
// the logo (Soft Round): a tile with an open, arched doorway, and the name
const LOGO = '<svg class="mark" viewBox="0 0 132 132" aria-hidden="true"><rect x="8" y="8" width="116" height="116" rx="36" fill="#1F2A44"/><path d="M42 106 V62 a24 24 0 0 1 48 0 V106 Z" fill="#F5C9B8"/></svg><span>Open Studio</span>';
// with a small version, the browser takes it wherever the image shows small, and the full one where it fills
// the screen (sizes: how wide it shows; most images here are covers and rows, a third of the screen or less)
const im = (p, alt, attrs = '', sizes = '33vw') => {
  if (!p) return '';
  const t = M.thumbs[p], mid = M.mids[p], set = t ? ` srcset="${esc(t)} 640w, ${mid ? `${esc(mid)} 1200w, ` : ''}${esc(src(p))} 2000w" sizes="${sizes}"` : '';
  return `<img src="${esc(src(p))}"${set} alt="${esc(alt)}" loading="lazy" ${attrs}>`;
};
// the cover fills the screen's width (3x on a phone): always the picture itself; a landscape one gets a shorter box so it is never stretched past 3x
const heroIm = (p, alt, pos) => !p ? '' : `<img src="${esc(src(p))}" alt="${esc(alt)}" loading="eager" decoding="async" onload="var h=this.naturalHeight/3,m=Math.min(innerHeight*.62,560);if(h<m)this.style.height=Math.max(280,Math.round(h))+'px'"${pos ? ` style="object-position:${esc(pos)}"` : ''}>`;
const metaLine = w => [w.year, MED(w.medium), cmText(w.size)].filter(Boolean).join(' · ');
const exOf = w => M.exhibitions.find(e => e.works.includes(w));
const place = e => [e.city, e.dates || e.year].filter(Boolean).join(' · ');

// every work stands in a list the same way: a small square, its title, a line of details; a tap opens it. A quiet mark in the square's
// corner says what the picture can't: a video (its length), a sculpture with a 3D model
const mark = w => w.video ? videoMark(w.video.seconds) : w.model ? '<i class="mk">3D</i>' : '';
function workRow(w) {
  const meta = w.video ? [w.year, T('Video', null, 'kind'), cmText(w.size)].filter(Boolean).join(' · ') : metaLine(w);
  return `<a class="row" href="${w.href || '#/work/' + w.slug}"><span class="th">${im(w.image, '')}${mark(w)}</span><div class="t"><div><b${DA}>${esc(w.title)}</b></div><div class="m"${DA}>${esc(meta)}</div></div><span></span></a>`;
}
const cover = (e, badge) => `<a href="${exHref(e)}"><span class="cv-im">${im(e.images[0], '')}${badge || e.kind === 'online' ? `<i class="badge">${esc(badge || T('Online'))}</i>` : ''}</span><div><b>${esc(e.title)}</b><div class="m">${status(e) !== 'past' ? lh(when(e)) : esc(e.space ? when(e) : [e.year, e.city].filter(Boolean).join(' · '))}</div><div class="m">${esc(byOf(e))}</div></div></a>`;
const workCover = w => `<a href="#/work/${w.slug}"><div class="im">${im(w.image, w.title)}${mark(w)}</div><div><b>${esc(w.title)}</b><div class="m">${esc(w.artist.name)} · ${esc(w.year)}</div></div></a>`;
// fresh: something new from the studio in the last two days (a ring round the picture)
const person = (a, fresh) => `<a class="person${fresh ? ' fresh' : ''}" href="#/artist/${a.slug}">${im(a.portrait, a.name)}<div><b>${esc(a.name)}</b><div class="m">${esc(disc(a.discipline))}</div></div></a>`;

// --- views -----------------------------------------------------------------
// Home: your sky. The stars nearest are what this phone opened last, drawn as the trail you took; your artists
// and their shows sit just outside; deeper in the sky, the artists and rooms you haven't met and the shows on
// now near you (the art map's daily read), there when you pinch out or tap twice. Under the sky, a room you can
// walk into from Home, your artists, their shows, and what's on near you. Drawn in pencil on a daylight sky.
// The sky itself is sky.js; its places here are fixed slots, so the near ones never sit on each other.
const SLOTS = [
  [[-30, -175, -40], [125, -75, 20], [100, 120, -30], [-55, 190, 10], [-130, -5, 40]],
  [[-150, -245, 110], [170, -215, 120], [172, 55, 110], [-160, 170, 120], [80, -285, 160], [-178, -100, 140]],
  [[-250, 80, 420], [215, -20, 420], [-180, -330, 520], [230, 310, 500], [-520, 260, 520], [380, 330, 420], [560, -300, 640],
    [-480, -380, 560], [260, -600, 520], [120, 640, 560], [-260, 600, 600], [-360, -700, 700], [420, -760, 740], [-560, 520, 760]],
];
const pic = p => p ? (M.thumbs[p] || src(p)) : '';
// what's new with an artist, in a few words: the next thing on, else what's on, else the studio's last clip
function newsOf(a) {
  const on = showsOf(a).filter(e => status(e) !== 'past').sort((x, y) => x.start - y.start);
  for (const e of on) { const ev = nextEvent(e); if (ev) return `${evWhen(ev)}`; }
  if (on[0]) return `${isHe ? `\u2068${on[0].title}\u2069` : on[0].title}: ${when(on[0]).toLowerCase()}`;      // (Hebrew: the title is isolated, so its Latin letters never reorder the line)
  const clip = M.live.filter(p => p.artist === a).sort((x, y) => y.at - x.at)[0];
  return clip ? clip.text : '';
}
const noteOf = e => e.kind === 'online' && isOn(e) ? T('online now') : when(e);
// a title as the art map read it, without what the place's site wrote round it ("title | dates | prize")
const cleanTitle = t => String(t || '').split(/\s+\|\s+/)[0].trim();
// the far sky: each artist you haven't met is the centre of a small cluster (their show, a work of theirs beside them),
// the clusters laid out on a spiral, so what is near on the map is also kin
const clusterAt = i => { const th = i * 2.39996 + 0.6, r = 250 + 150 * Math.sqrt(i); return [Math.cos(th) * r * 0.95, Math.sin(th) * r * 1.3, 20 + seeded(i + 3) * 110]; };
const KIND_NAME = { artist: T('Artist'), show: T('Show'), tour: T('In 3D'), place: T('Place'), work: T('Work') };
const SIZE = { artist: [66, 54, 50], show: [62, 52, 48], tour: [62, 52, 48], work: [58, 50, 46], place: [44, 40, 34] };
function skyOf() {
  const stars = [], ties = [], by = new Map(), slot = [0, 0, 0];
  const put = (id, s) => {
    if (by.has(id)) return by.get(id);
    const r = s.ring; let at = s.at;
    if (!at) { at = r === 2 ? clusterAt(slot[2]) : SLOTS[r][slot[r]]; if (!at) return null; slot[r]++; }
    const sz = SIZE[s.kind] || SIZE.show;
    const x = { id, ...s, kindName: KIND_NAME[s.kind], d: s.real ? 30 : sz[r], lw: Math.min(150, 28 + Math.max(String(s.name).length * 7.4, String(s.sub || '').length * 5.6)), x: at[0], y: at[1], z: at[2] };
    by.set(id, x); stars.push(x); return x;
  };
  const off = (a, dx, dy) => a ? [a.x + dx, a.y + dy, a.z + 10] : null;
  const artist = (a, ring, note) => put('a:' + a.slug, { kind: 'artist', ring, name: a.name, sub: labelOf(a), note, img: pic(a.portrait), href: `#/artist/${a.slug}`, go: 'Open', slug: a.slug, tags: [a.city, a.discipline].filter(Boolean) });
  const show = (e, ring, note, at) => put('e:' + e.slug, { kind: 'show', ring, at, name: e.title, sub: [byOf(e), e.kind === 'online' ? T('Online') : (e.venue || '').split(' — ')[0]].filter(Boolean).join(' · '), note, img: pic(e.images[0]), href: `${exHref(e)}`, go: 'Open', e, tags: [e.city].filter(Boolean) });
  const room = (e, ring, note, at) => put('t:' + e.slug, { kind: 'tour', ring, at, name: e.title, sub: T('{artist} · in 3D', { artist: byOf(e) }), note, img: pic(e.images[0]), href: `#/exhibition/${e.slug}/space`, go: 'Walk in', e, tags: [e.city].filter(Boolean) });
  const piece = (w, ring, note, at) => put('w:' + w.slug, { kind: 'work', ring, at, name: w.title, sub: [w.artist.name, w.year].filter(Boolean).join(', '), note, img: pic(w.image), href: `#/work/${w.slug}`, go: 'Open', w, tags: [w.artist.city].filter(Boolean) });
  // where you were, newest first
  const near = [], seen = new Set();
  for (const r of recent()) {
    if (near.length === 5) break;
    const key = r.k + ':' + r.id; if (seen.has(key)) continue; seen.add(key);
    let s = null; const t = ago(r.t);
    if (r.k === 'artist') { const a = M.artists.find(x => x.slug === r.id); if (a) s = artist(a, 0, newsOf(a) || T('you visited {t}', { t })); }
    else if (r.k === 'exhibition') { const e = M.exhibitions.find(x => x.slug === r.id); if (e) s = show(e, 0, status(e) !== 'past' ? noteOf(e) : T('you were here {t}', { t })); }
    else if (r.k === 'space') { const e = M.exhibitions.find(x => x.slug === r.id); if (e && e.space) s = room(e, 0, T('you walked it {t}', { t })); }
    else if (r.k === 'work') { const w = M.works.find(x => x.slug === r.id); if (w) s = piece(w, 0, T('you looked at it {t}', { t })); }
    else if (r.k === 'artplace') s = put('p:' + r.id, { kind: 'place', ring: 0, name: r.name || T('Art space'), sub: T('On the art map'), note: T('you looked it up {t}', { t }), href: `#/map/place/${encodeURIComponent(r.id)}`, go: 'On the map' });
    if (s) { s.ago = t; near.push(s); }
  }
  for (let i = 1; i < near.length; i++) ties.push([near[i - 1].id, near[i].id, 'used']);
  // your artists, and what they have on (on a first visit, they are the nearest stars)
  const mine = following().map(s => M.artists.find(a => a.slug === s)).filter(Boolean);
  const ring = near.length ? 1 : 0;
  for (const a of mine) {
    artist(a, ring, newsOf(a));
    const e = showsOf(a).filter(x => status(x) !== 'past').sort((x, y) => x.start - y.start)[0];
    if (e) show(e, ring, noteOf(e));
  }
  // further out: who and what you haven't met yet
  for (const a of M.artists.filter(x => !x.alias)) if (!following().includes(a.slug)) {
    const c = artist(a, 2, newsOf(a)); if (!c) continue;
    const e = showsOf(a).filter(x => status(x) !== 'past')[0] || showsOf(a)[0]; if (e) show(e, 2, noteOf(e), off(c, 105, 70));
    const w = worksOf(a).find(x => x.image); if (w) piece(w, 2, '', off(c, -105, 80));
  }
  for (const e of M.exhibitions) if (e.space) room(e, 2, T('walk it in 3D'));
  // the ties: an artist to their shows, rooms and works
  for (const s of stars) {
    const ofA = s.e ? (s.e.artists || [s.e.artist]) : s.w ? [s.w.artist] : [];
    for (const a of ofA) if (a && by.has('a:' + a.slug)) ties.push(['a:' + a.slug, s.id, by.get('a:' + a.slug).ring === 2 || s.ring === 2 ? 'maybe' : 'tie']);
  }
  return { stars, ties, slot };
}

// A sideways row of exhibitions, one component for Home ("Walk in now") and the artist page (Exhibitions): each an
// arch in pencil; where a room exists, its short film turns on the card while it is on screen (data/spaces/<slug>/
// preview.*, else the picture of the show), and "Step inside" walks in; the whole card opens the exhibition.
function walkRow(list, label) {
  const card = e => {
    const on = isOn(e), room = e.virtual && bakedRoom(e.virtual.room);
    const alt = e.images[0] ? src(e.images[0]) : room ? `data/rooms/${room}/view.jpg` : '';
    const sk = e.space ? (Object.keys(M.spaces || {}).find(k => M.spaces[k] === e.space) || e.slug) : '';   // (the room's folder: a second show with the same title has slug …-2, the room does not)
    const first = e.space ? `data/spaces/${sk}/preview.jpg` : '';
    const pill = e.space ? `<span class="livepill"><i></i>${on ? T('Live now') : T('In 3D')}</span>` : on ? `<span class="livepill"><i></i>${T('On now', null, 'pill')}</span>` : '';
    return `<li><div class="wc${e.space ? ' has-room' : ''}" data-slug="${esc(e.slug)}" data-space="${esc(sk)}">
      <div class="wc-arch">${first ? `<img class="wc-poster" src="${esc(first)}" data-alt="${esc(alt)}" alt="" loading="lazy" onerror="if(this.dataset.alt){this.src=this.dataset.alt;this.dataset.alt='';this.closest('.wc').classList.add('nofilm')}">` : alt ? `<img class="wc-poster" src="${esc(alt)}" alt="" loading="lazy">` : ''}
        ${pill}
        <div class="wc-cap"><a class="wc-t" href="${exHref(e)}"><b${heb(e.title)}>${esc(e.title)}</b></a><span${DA}>${esc([byOf(e), e.city].filter(Boolean).join(' · '))}</span>${e.kind !== 'online' && e.venue ? `<span class="wc-venue"${DA}>${esc(String(e.venue).split(' — ')[0])}</span>` : ''}</div>
      </div>
      ${e.space ? `<a class="step" href="#/exhibition/${esc(e.slug)}/space">${T('Step inside')}</a>` : ''}</div></li>`;
  };
  return `<ul class="walk" role="list" aria-label="${esc(label || T('Exhibitions'))}">${list.map(card).join('')}</ul>`;
}
// the pencil arch round each card, and the films: made when a card is mostly on screen, played only while it is
function wireWalk(root) {
  const cards = [...root.querySelectorAll('.wc')]; if (!cards.length) return;
  const draw = () => cards.forEach(c => sketchArch(c.querySelector('.wc-arch'), c));
  draw(); requestAnimationFrame(draw);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const io = new IntersectionObserver(es => {
    for (const en of es) {
      const c = en.target; if (!c.isConnected) { io.unobserve(c); continue; }
      let v = c.querySelector('video');
      if (!en.isIntersecting) { if (v) v.pause(); continue; }
      if (!c.classList.contains('has-room') || c.classList.contains('nofilm')) continue;
      if (!v) {
        const s = esc(c.dataset.space || c.dataset.slug), a = c.querySelector('.wc-arch');
        a.insertAdjacentHTML('afterbegin', `<video class="wc-film" muted loop playsinline preload="auto" poster="data/spaces/${s}/preview.jpg" aria-hidden="true"><source src="data/spaces/${s}/preview.hevc.mp4" type='video/mp4; codecs="hvc1"'><source src="data/spaces/${s}/preview.webm" type='video/webm; codecs="vp9"'><source src="data/spaces/${s}/preview.mp4" type="video/mp4"></video>`);
        v = a.firstElementChild;
        v.addEventListener('playing', () => c.classList.add('ready'), { once: true });
        [...v.querySelectorAll('source')].pop().addEventListener('error', () => v.remove());   // no film: the picture stays
      }
      v.play().catch(() => {});
    }
  }, { threshold: .6 });
  cards.forEach(c => io.observe(c));
}

// MY OPEN STUDIO: an artist's virtual exhibition seen through a round window (a circle: an opening into a room that exists only here).
// The same name on every artist's page and on Home; the film of the room turns slowly inside the circle.
const mosKey = e => e.space ? (Object.keys(M.spaces || {}).find(k => M.spaces[k] === e.space) || e.slug) : e.slug;
function roundWin(e, big) {
  const k = mosKey(e), alt = e.images[0] ? src(e.images[0]) : '';
  return `<a class="mos-circ${big ? ' big' : ''}" href="#/exhibition/${esc(e.slug)}/space" data-space="${esc(k)}" aria-label="${esc(T('My Open Studio, a virtual exhibition by {by}: step through the round window', { by: byOf(e) }))}"><span class="mos-ring" aria-hidden="true"></span><span class="mos-disc"><img src="data/spaces/${esc(k)}/preview.jpg" data-alt="${esc(alt)}" alt="" loading="lazy" onerror="if(this.dataset.alt){this.src=this.dataset.alt;this.dataset.alt=''}"></span></a>`;
}
function openStudioBlock(list) {
  const e = list[0];
  return `<section class="sec mos" aria-labelledby="mosH"><p class="lh mos-tag">${T('come in, this is where I work')}</p><h2 id="mosH" class="lh mos-title">${bdi('MY OPEN STUDIO')}</h2>
    ${roundWin(e, true)}
    <div class="mos-cap"><span class="mos-by">${T('A virtual exhibition by {by}', { by: isHe ? bdi(byOf(e)) : esc(byOf(e)) })}</span><span>${T('{n} works · open all night', { n: e.works.length })}</span><a class="btn f mos-go" href="#/exhibition/${esc(e.slug)}/space">${T('Step through')}</a></div>
    ${list.length > 1 ? `<ul class="mos-more">${list.slice(1).map(x => `<li>${roundWin(x)}</li>`).join('')}</ul>` : ''}</section>`;
}
// the film inside each circle: made when it is mostly on screen, played only while it is
function wireRound(root) {
  const discs = [...root.querySelectorAll('.mos-circ')]; if (!discs.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const io = new IntersectionObserver(es => {
    for (const en of es) {
      const c = en.target; if (!c.isConnected) { io.unobserve(c); continue; }
      let v = c.querySelector('video');
      if (!en.isIntersecting) { if (v) v.pause(); continue; }
      if (!v) {
        const k = esc(c.dataset.space), d = c.querySelector('.mos-disc');
        d.insertAdjacentHTML('beforeend', `<video muted loop playsinline preload="auto" poster="data/spaces/${k}/preview.jpg" aria-hidden="true"><source src="data/spaces/${k}/preview.hevc.mp4" type='video/mp4; codecs="hvc1"'><source src="data/spaces/${k}/preview.webm" type='video/webm'><source src="data/spaces/${k}/preview.mp4" type='video/mp4'></video>`);
        v = d.lastElementChild; [...v.querySelectorAll('source')].pop().addEventListener('error', () => v.remove());
      }
      v.play().catch(() => {});
    }
  }, { threshold: .6 });
  discs.forEach(c => io.observe(c));
}
function home() {
  const me = signedIn();
  // what you can walk into now: the running shows with a room (tours, artists' On View, the demo's virtual shows); else the rooms there are
  const rooms = M.exhibitions.filter(e => e.space), seenRoom = s => recent().some(r => r.k === 'space' && r.id === s.slug);
  const running = rooms.filter(isOn).sort((a, b) => seenRoom(b) - seenRoom(a));
  const walk = running.length >= 4 ? running.slice(0, 8) : [...running, ...rooms.filter(e => !running.includes(e)).sort((a, b) => seenRoom(b) - seenRoom(a))].slice(0, 5);
  const mine = following().map(s => M.artists.find(a => a.slug === s)).filter(Boolean);
  const theirs = [...new Set(mine.flatMap(a => showsOf(a).filter(e => status(e) !== 'past')))].sort((a, b) => a.start - b.start).slice(0, 6);
  const d0 = new Date(), day = isHe ? d0.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' }) : `${d0.toLocaleDateString('en-GB', { weekday: 'short' })} ${d0.getDate()} ${d0.toLocaleDateString('en-GB', { month: 'short' })}`;
  const openStudios = walk.filter(e => e.kind === 'online'), walkReal = walk.filter(e => e.kind !== 'online');
  return `<div class="hs">
    <section class="hs-hero" aria-label="${T('Your art world')}">
      <div class="hs-top"><span class="brand-h">${LOGO}</span><span class="hs-day">${esc(day)}</span>${me ? `<a class="me" href="#/account" aria-label="${T('Your account')}">${esc((me.name || me.email || '?')[0].toUpperCase())}</a>` : ''}</div>
      <h1 class="vh">Open Studio</h1>
      <div id="hsSky" class="skybox"></div>
      <div class="sky-ui"><span class="hint">${T('tap a face · pinch to zoom · drag sideways')}</span></div>
      <div class="pick" hidden aria-live="polite"></div>
      <button type="button" class="sky-down"><span class="hand">${T('your artists, shows and what’s near')}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 10l6 6 6-6"/></svg></button>
    </section>
    <section class="hs-sec hs-mu" id="hsMuseum" aria-labelledby="hsMuH" hidden></section>
    ${openStudios.length ? `<section class="hs-sec hs-mos" aria-labelledby="hsMos">
      <div class="hs-h"><h2 id="hsMos" class="mos-title hand">MY OPEN STUDIO</h2></div>
      <p class="hand mos-tag">${T('come and meet our artists through their open studios')}</p>
      <ul class="mos-row">${openStudios.map(e => `<li class="mos-w">${roundWin(e)}<b class="hand">${esc(byOf(e))}</b></li>`).join('')}</ul></section>` : ''}
    ${walkReal.length ? `<section class="hs-sec hs-walk" aria-labelledby="hsLive">
      <div class="hs-h"><h2 id="hsLive">${T('Real exhibitions, virtual tours')}</h2></div>
      ${T('walk through shows that hung in real galleries and spaces') ? `<p class="hand hs-sub">${T('walk through shows that hung in real galleries and spaces')}</p>` : ''}
      ${walkRow(walkReal, T('Real exhibitions you can walk through'))}</section>` : ''}
    <section class="hs-sec hs-new" id="hsNew" aria-labelledby="hsNewH" hidden></section>
    ${mine.length ? `<section class="hs-sec" aria-labelledby="hsArtists">
      <div class="hs-h"><h2 id="hsArtists">${T('Your artists')}</h2><a class="hs-more" href="#/artists">${T('All')}</a></div>
      <ul class="ppl">${mine.map((a, i) => `<li style="--c:var(--hs-${['artist', 'show', 'place', 'tour'][i % 4]})"><a href="#/artist/${a.slug}">${im(a.portrait, '', 'width="64" height="64"', '64px')}<b>${esc(a.name)}</b><span class="what">${esc(labelOf(a))}</span>${newsOf(a) ? `<span class="hand now">${esc(newsOf(a))}</span>` : ''}</a></li>`).join('')}</ul>
    </section>` : ''}
    ${theirs.length ? `<section class="hs-sec" aria-labelledby="hsTheirs">
      <div class="hs-h"><h2 id="hsTheirs">${T('Their shows, on now')}</h2></div>
      <ul class="shows">${theirs.map(e => `<li><a href="${exHref(e)}">${im(e.images[0], '', '', '72vw')}<span class="when hand">${esc(when(e))}</span><b>${esc(e.title)}</b><span>${esc(byOf(e))}</span><span class="m">${esc([e.kind === 'online' ? T('Online') : (e.venue || '').split(' — ')[0], e.city].filter(Boolean).join(', '))}</span></a></li>`).join('')}</ul>
    </section>` : ''}
    <section class="hs-sec" id="hsNear" aria-labelledby="hsNearH" hidden></section>
    <p class="hs-end hand">${T('that’s your sky for today')}</p>
  </div>`;
}

// the art map's places and shows, read once and kept (Home's far stars and "near you" use them)
let artData = null;
// each of data/art's files is fetched once for the whole app: Home and the map (artmap.js) share it through window.__artJson
const artJson = window.__artJson = n => ((window.__artRaw = window.__artRaw || {})[n] = window.__artRaw[n] || fetch(`data/art/${n}.json`, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null));
const loadArt = () => artData || (artData = Promise.all(['places', 'exhibitions', 'places.hours'].map(artJson))
  .then(([pl, ex, hh]) => ({ places: new Map((pl && pl.places || []).map(p => [p.id, p])), shows: ex && ex.shows || [], events: ex && ex.events || [], hours: hh && hh.hours || {} })));
const km = (a, b) => { const r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.cos((a[0] + b[0]) / 2 * r), y = (b[0] - a[0]) * r; return Math.hypot(x, y) * 6371; };
const far = d => d < 1.6 ? T('{n} min walk', { n: Math.max(1, Math.round(d * 1.3 / 4.8 * 60)) }) : T('{n} km', { n: d.toFixed(1) });
// shows on today at the places nearest you, one a place
async function nearShows(n) {
  const { places, shows } = await loadArt(), here = myPlace(), t = new Date().toISOString().slice(0, 10), pick = new Map();
  for (const s of shows) {
    const p = places.get(s.place); if (!p || !p.at || (s.start && s.start > t) || (s.end && s.end < t)) continue;
    const d = km(here.at, p.at); if (d > 25) continue;
    if (!pick.has(p.id) || (s.end || '9') < (pick.get(p.id).s.end || '9')) pick.set(p.id, { s, p, d });
  }
  return [...pick.values()].sort((a, b) => a.d - b.d).slice(0, n);
}
const untilOf = s => { if (!s.end) return T('On now'); const left = Math.ceil((new Date(s.end + 'T23:59') - Date.now()) / DAY); return left <= 7 ? (left === 1 ? T('1 day left') : T('{n} days left', { n: left })) : T('Until {date}', { date: dm(new Date(s.end + 'T12:00')) }); };

// the pencil and the water, defined once: a little roughness on every drawn line, a soft bleed on every wash
const HS_DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" id="hsDefs">
  <filter id="hsPencil"><feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="1" seed="3" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.2"/></filter>
  <filter id="hsWash" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="8" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="16"/></filter></svg>`;
const SKIES = [[5, '#F9D9C9,#F4DCE6 38%,#DCDDF4 70%,#CFE2F2'], [11, '#CFE6F5,#DDE3F7 40%,#EEE0F1 75%,#F8E6DF'], [16, '#F8D3C6,#F2C9D8 40%,#D9CDEF 72%,#C9D4F0'], [20, '#D3CCEE,#C7CFEE 45%,#D9D2F0 75%,#EBDDF0']];
const seeded = i => { const x = Math.sin(i * 999.7) * 43758.5453; return x - Math.floor(x); };
// a pencil circle, gone round a little more than once, never quite closed
const pencilRing = i => { const a = seeded(i) * 6; let d = ''; for (let k = 0; k <= 30; k++) { const t = a + k / 26 * Math.PI * 2, rr = 50 + Math.sin(k * 0.9 + i) * 1.6 + k * .05; d += `${k ? 'L' : 'M'}${(50 + Math.cos(t) * rr).toFixed(1)} ${(50 + Math.sin(t) * rr).toFixed(1)}`; } return `<svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><path d="${d}"/></svg>`; };
const heb = s => /[֐-׿]/.test(s) ? ' dir="rtl"' : '';
const disc = d => d ? T(d, null, 'disc') : d;      // an artist's discipline: Hebrew for the ones we know, as entered for the rest
const DA = ' dir="auto"';                           // the artist's own text (names, titles, bios): English inside Hebrew keeps its start and its punctuation
const labelOf = a => [disc(a.discipline), a.city].filter(Boolean).join(' · ');
const skyStar = s => `<span class="wash"></span><span class="sp"${s.img ? ` style="background-image:url('${esc(s.img)}')"` : ''}${s.img ? '' : ` data-l="${esc([...String(s.name)][0] || '')}"`}>${s.kind === 'tour' ? '<i class="b3">3D</i>' : ''}</span>${s.ring === 0 ? pencilRing([...s.id].reduce((h, c) => h + c.charCodeAt(0), 0)) : ''}<span class="lab"><b${heb(s.name)}>${esc(s.name)}</b><small>${esc([s.kindName, s.sub].filter(Boolean).join(' · '))}</small></span>`;
const KIND = KIND_NAME;
const MOTES = Array.from({ length: 70 }, (_, i) => ({ x: (seeded(i + 1) - .5) * 1900, y: (seeded(i + 51) - .5) * 2300, z: (seeded(i + 101) - .5) * 1900, r: 0.6 + seeded(i + 151) * 1.6 }));

let homeSky = null;
async function mountHome(root) {
  if (!document.getElementById('hsDefs')) document.body.insertAdjacentHTML('afterbegin', HS_DEFS);
  const H = new Date().getHours(), sk = [...SKIES].reverse().find(([h]) => H >= h) || SKIES[3];
  root.style.setProperty('--hs-sky', `linear-gradient(180deg,${sk[1]} 100%)`);
  const hero = root.querySelector('.hs-hero'), pick = root.querySelector('.pick'), box = root.querySelector('#hsSky');
  const { stars, ties, slot } = skyOf();
  fillNew(root.querySelector('#hsNew'));
  fillMuseum(root.querySelector('#hsMuseum'));
  root.querySelector('.sky-down').onclick = () => (root.querySelector('#hsNew:not([hidden])') || root.querySelector('.hs-sec')).scrollIntoView({ behavior: 'smooth', block: 'start' });
  const { sky } = await import('./sky.js');
  if (!box.isConnected) return;
  const seen = new Set();                                         // what Wander has shown, so it keeps finding new ones
  const S = homeSky = sky(box, {
    stars, ties, node: skyStar, D: 560, F: 560, cy: 0.5, pickY: 0.3, focusD: 400, intro: 1.8, ease: .1,
    limits: { Dmin: 240, Dmax: 2600 }, minOp: .8, minScale: .55, maxScale: 2.2, fog: 2200, bow: 0.1, ink: .8, top: 60, bottom: 100,
    inks: { tie: '#565B95', maybe: '#8F93C2' },
    extra(ctx, project) {                                       // pale motes far out, so the sky has depth
      ctx.fillStyle = '#fff';
      for (const m of MOTES) { const q = project(m); if (q.behind) continue;
        ctx.globalAlpha = Math.min(.9, .25 + q.k * .6); ctx.beginPath(); ctx.arc(q.x, q.y, Math.min(3, m.r * q.k), 0, 6.283); ctx.fill(); }
      ctx.globalAlpha = 1;
    },
    onTouch() { hero.classList.add('used'); },
    onChoose(s) { card(s); },
  });
  // the card of whoever you tapped: a face, a name, and what you can do (Follow an artist, Open, go on to what is related)
  function card(s) {
    hero.classList.toggle('picking', !!s);
    if (!s) { pick.hidden = true; return; }
    seen.add(s.id);
    const fol = s.slug && following().includes(s.slug);
    pick.innerHTML = `<div class="pk-row">${s.img ? `<img src="${esc(s.img)}" alt="">` : `<i class="pk-dot k-${s.kind}"></i>`}<div class="pk-t"><span class="pk-k">${[KIND[s.kind], s.ago].filter(Boolean).map(esc).join(' · ')}</span><b${heb(s.name)}>${esc(s.name)}</b><span${heb(s.sub || '')}>${esc(s.sub || '')}</span>${s.note ? `<span class="hand">${esc(s.note)}</span>` : ''}</div><button type="button" class="x" aria-label="${T('Close')}">×</button></div>
      <div class="pk-do">${s.slug ? `<button type="button" class="fo${fol ? ' on' : ''}" aria-pressed="${!!fol}">${fol ? T('Following') : T('Follow')}</button>` : ''}${s.href ? `<a class="go" href="${esc(s.href)}">${esc(T(s.go || 'Open'))}</a>` : ''}<button type="button" class="nx">${T('Related')}</button></div>`;
    pick.hidden = false;
    pick.querySelector('.x').onclick = () => S.clear(true);
    pick.querySelector('.nx').onclick = () => step();
    const fb = pick.querySelector('.fo');
    if (fb) fb.onclick = () => { const on = fb.getAttribute('aria-pressed') !== 'true'; setFollow(s.slug, on); fb.setAttribute('aria-pressed', on); fb.classList.toggle('on', on); fb.textContent = on ? T('Following') : T('Follow'); };
  }
  // the next star to go to: something tied or kin to this one that you haven't seen, else anything you haven't
  function step() {
    const f = S.focus, pool = f ? S.neighbors(f).filter(x => !seen.has(x.id)) : [];
    let next = pool.length ? pool[Math.floor(Math.random() * Math.min(pool.length, 3))] : null;
    if (!next) { const rest = S.stars.filter(x => !seen.has(x.id) && x.kind !== 'place' && x.op > 0); if (!rest.length) seen.clear(); const all = rest.length ? rest : S.stars; next = all[Math.floor(Math.random() * all.length)]; }
    if (next) S.choose(next);
  }
  // the far sky: shows on now at the places nearest you, from the art map
  nearShows(8).then(list => {
    if (!box.isConnected) return;
    const more = [], tie = [];
    list.forEach(({ s, p, d }) => {
      const at = clusterAt(slot[2]++);
      const id = 'r:' + s.id; more.push({ id, kind: 'show', ring: 2, real: true, kindName: T('On now'), name: cleanTitle(s.title), sub: `${p.name} · ${far(d)}`, note: untilOf(s), href: `#/map/place/${encodeURIComponent(p.id)}`, go: 'On the map', d: 30, lw: 150, tags: ['near'], x: at[0], y: at[1], z: at[2] });
    });
    for (let i = 1; i < more.length; i++) if (seeded(i * 7) > .45) tie.push([more[i - 1].id, more[i].id, 'maybe']);
    S.add(more, tie);
  });
  wireWalk(root); wireRound(root);
  fillNear(root.querySelector('#hsNear'));
}

// === the first-run tour (tour.js; loaded only when one is due) ============================================================
// Direction C: three stops on Home, a hand-over to the tab bar, then tips in place (studio/design/app-tour/c). It keeps its state
// on this phone (os-tour) and on the account (flags tour, tour-artists, tour-map, tour-follow in profiles.onboarding).
const tourDue = () => {
  try {
    const t = JSON.parse(localStorage.getItem('os-tour')) || {}, me = signedIn() || {}, f = k => t[k] || me[k];
    if (sessionStorage.getItem('os-tour-go') || t.tie) return true;
    if (t.start && !f('tour')) return true;
    return !!f('tour') && !(f('tour-artists') && f('tour-map') && f('tour-follow'));
  } catch { return false; }
};
// stop 1's chain, made of the sky's own stars: an artist (Elad Amsalem, who a new visitor follows to start with), a show of theirs, the place that hung it, a work of theirs.
// The artist is already in the far sky; the other three are added for the tour (placed beside the artist) and hidden when it ends.
function tourChain() {
  const S = homeSky; if (!S || !M) return null;
  for (const a of [M.artists.find(x => x.slug === 'elad-amsalem'), ...M.artists.filter(x => !x.alias)]) {
    if (!a) continue;
    const c = S.by['a:' + a.slug]; if (!c) continue;
    const e = showsOf(a).find(x => x.kind !== 'online' && (x.images || []).length > 1 && /\bat\s+\S/i.test(x.venue || '')), place = e && String(e.venue).split(' — ')[0].replace(/^.*?\bat\s+/i, '').trim();
    const w = worksOf(a).find(x => x.image && x.title === 'Gathering') || worksOf(a).find(x => x.image && !(e && e.images.includes(x.image)));
    if (!e || !place || !w) continue;
    const at = (dx, dy) => ({ x: c.x + dx, y: c.y + dy, z: c.z + 10 });
    const mk = (id, kind, name, sub, img, p) => ({ id, kind, ring: c.ring, kindName: KIND_NAME[kind], name, sub, img: pic(img), d: SIZE[kind][c.ring], lw: Math.min(150, 28 + Math.max(name.length * 7.4, sub.length * 5.6)), chainOnly: true, ...p });
    const stars = [mk('tc:show', 'show', cleanTitle(e.title), byOf(e), e.images[0], at(125, -30)),
      mk('tc:place', 'place', place, e.city || 'Place', e.images[e.images.length - 1], at(35, 170)),
      mk('tc:work', 'work', w.title, [a.name, w.year].filter(Boolean).join(', '), w.image, at(-120, 100))];
    return { ids: ['a:' + a.slug, ...stars.map(x => x.id)], add: stars.filter(x => !S.by[x.id]) };
  }
  return null;
}
const TOUR_CTX = {
  sky: () => homeSky, me: () => signedIn(), following, go: h => { location.hash = h; }, chain: tourChain,
  firstUnfollowed: () => { const fol = following(), a = M.artists.find(x => !x.alias && !fol.includes(x.slug)); return a ? '#/artist/' + a.slug : '#/artists'; },
};
function tourHook(hash) {
  if (!tourDue()) return;
  import('./tour.js').then(t => { t.init(TOUR_CTX); t.onRender(hash); }).catch(e => console.warn('tour:', e));
}

// === the museum on Home ====================================================================================================
// What the owner publishes on the Desk (museum_slots: live, inside its dates) is asked for when Home or the museum opens, at most
// every ten minutes on one phone (27.12, to stay inside the free plan), so a publish shows within ten minutes. The last answer is kept on the phone: Home draws it at once
// and corrects it when the fresh one arrives, and a phone with no signal still gets the museum as it was last published.
const MUSEUM_KEY = 'os-museum';
const museumKept = () => { try { const k = JSON.parse(localStorage.getItem(MUSEUM_KEY)); if (k && Array.isArray(k.slots)) return k.slots; } catch {} return null; };
async function liveSlots() {
  try { const k = JSON.parse(stored(MUSEUM_KEY)); if (k && Array.isArray(k.slots) && Date.now() - k.at < FRESH_MS) return k.slots; } catch {}
  try {
    const r = await fetch(DB + 'museum_slots?select=slot,app_slug,colour,content,published_at&live=eq.true&order=slot',
      { headers: { apikey: DB_KEY }, cache: 'no-store', signal: AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined });
    if (!r.ok) throw new Error(r.status);
    const slots = mapArt(await r.json(), await artHere());
    try { localStorage.setItem(MUSEUM_KEY, JSON.stringify({ at: Date.now(), slots })); } catch {}
    return slots;
  } catch { return museumKept() || []; }
}
// a slot as a room: the Desk's own exhibition (its copy), or one of the app's shows by its slug; a slot with neither is skipped
function museumRooms(slots) {
  const shows = streetShows();
  return slots.map(s => {
    const c = s.content, e = s.app_slug && slotShow(s.app_slug, shows);
    if (!c && !e) return null;
    const ws = c ? (c.works || []) : e.works, slug = e ? e.slug : 'slot-' + s.slot, w = ws.find(x => x.thumb || x.image);
    return { slug, slot: s, show: e, content: c, title: c ? c.title : e.title, works: ws, colour: s.colour || (M.virtualColours || {})[slug] || '',
      img: w ? (w.thumb || M.thumbs[w.image] || src(w.image)) : e && e.images[0] ? pic(e.images[0]) : '' };
  }).filter(Boolean);
}
// a Desk room may name any exhibition the app knows (a real one with a photographed or drawn space, an artist's virtual show), not only the street's eight: it hangs its works and its arch walks into its own space
// (also by its space's slug, which the Desk keeps for a real show; a tour whose exhibition lists no works hangs the tour's own)
const slotShow = (slug, shows) => {
  const e = shows.find(x => x.slug === slug) || [exhibitionOf(slug)].find(x => x && (x.space || x.virtual));
  if (!e || (e.works || []).length) return e;
  const works = ((e.space && e.space.works) || []).filter(w => w.imageSmall || w.image).map(w => ({ slug: slugify(w.work || 'work'), title: w.work || '', image: w.imageSmall || w.image, pairs: w.size ? [w.size] : [], artist: e.artist }));
  return works.length ? { ...e, works } : undefined;
};
// the artists of a show, as the wall text and its reader show them (name, round photo, page); the reader's Follow is the Home list's own (following/setFollow)
const artistsOf = e => ((e && (e.artists || [e.artist])) || []).map(a => typeof a === 'string' ? M.artists.find(x => x.slug === a) : a).filter(a => a && a.name)   // shows from the database name their artists by slug (Nana had none).map(a => ({ slug: a.slug, name: a.name, photo: a.portrait ? (M.thumbs[a.portrait] || src(a.portrait)) : '' }));
const originalOf = e => e.space.virtual ? { design: { ...e.space.virtual, works: e.works } } : { spec: e.space };
const enterOf = e => ({ hash: `#/exhibition/${e.slug}/space`, image: `data/spaces/${Object.keys(M.spaces || {}).find(k => M.spaces[k] === e.space) || e.slug}/preview.jpg`, label: T('Walk into the original space') });
const MU_CSS = `<style id="hsMuCss">
.hs-mu .mu-in{position:relative;display:block;text-decoration:none;color:inherit}
.hs-mu .mu-gate{position:relative;display:block;aspect-ratio:6/5;overflow:hidden;border-radius:190px 190px 16px 18px / 170px 170px 18px 16px;background:#f6f3ec;box-shadow:0 0 0 1px color-mix(in srgb,var(--hs-pencil) 34%,transparent),0 18px 34px -26px var(--hs-shade)}
.hs-mu .mu-gate svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.hs-mu .mu-film{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .9s ease}
.hs-mu .mu-gate.ready .mu-film{opacity:1}
@media (prefers-reduced-motion:reduce){.hs-mu .mu-film{display:none}}
.hs-mu .mu-walk{transform-origin:50% 52%;will-change:transform,opacity;animation:muWalk 36s linear infinite}
.hs-mu .mu-walk.b{animation-delay:-18s}
.hs-mu .mu-gate.rest .mu-walk{animation-play-state:paused}
@keyframes muWalk{0%{transform:scale(1);opacity:0}14%{opacity:1}86%{opacity:1}100%{transform:scale(2);opacity:0}}
@media (prefers-reduced-motion:reduce){.hs-mu .mu-walk{animation:none}.hs-mu .mu-walk.b{display:none}}
.hs-mu .mu-cap{position:absolute;left:0;right:0;bottom:0;padding:46px 16px 14px;background:linear-gradient(180deg,transparent,rgba(24,22,18,.62));color:#fff;display:flex;justify-content:space-between;align-items:flex-end;gap:10px}
.hs-mu .mu-cap b{display:block;font:500 21px/1.15 var(--serif)}
.hs-mu .mu-cap b[dir=rtl]{font:600 18px/1.25 'IBM Plex Sans Hebrew',var(--sans)}
.hs-mu .mu-cap span span{display:block;font-size:13px;opacity:.92;margin-top:3px}
.hs-mu .mu-cap .mu-go{position:static;flex:none}
.hs-mu .mu-t{display:grid;gap:3px;margin-top:14px;padding-right:108px;min-height:44px;align-content:center}
.hs-mu .mu-t b{font:500 21px/1.15 var(--serif)}
.hs-mu .mu-t b[dir=rtl]{font:600 18px/1.25 'IBM Plex Sans Hebrew',var(--sans)}
.hs-mu .mu-t span{font-size:14px;color:var(--muted)}
.hs-mu .mu-go{position:absolute;right:0;bottom:0;min-height:44px;display:inline-flex;align-items:center;padding:0 18px;border-radius:999px;background:#fff;color:var(--hs-ink);font:600 15px var(--sans);box-shadow:0 8px 20px -12px var(--hs-shade)}
.hs-mu .mu-in:active{opacity:.8}
</style>`;
// The museum's gate on Home: a wide look down its street (white walls, a door in the colour of each exhibition published on the
// Desk), slowly walked into. Not a film and not the live 3D room (Home must stay quick): the street drawn as a picture, in two
// layers that each grow from the far end towards the visitor and fade into one another, so the walk never stops and never jumps.
// Lines to the vanishing point look the same at every size, so they are drawn once and stand still; only the doors move.
const GATE_HUES = ['#c9a227', '#c8553d', '#d9772b', '#2f7fb8', '#2c9c6a', '#8b3a2f', '#7a5ea8', '#3c8f9a'];
function gateSvg(colours) {
  const W = 360, H = 300, cx = W / 2, cy = H * 0.52, f = v => v.toFixed(1);
  const P = (x, y, s) => [cx + (x - cx) * s, cy + (y - cy) * s];          // a point of the near frame, seen at depth s (1 near, 0 far)
  const poly = (pts, fill, extra = '') => `<polygon points="${pts.map(p => f(p[0]) + ',' + f(p[1])).join(' ')}" fill="${fill}"${extra}/>`;
  const far = 0.07, a = P(0, 0, far), b = P(W, H, far);
  const still = poly([[0, H], [W, H], P(W, H, far), P(0, H, far)], '#e4dfd4') + poly([[0, 0], [W, 0], P(W, 0, far), P(0, 0, far)], '#fbf8f1')
    + poly([[0, 0], P(0, 0, far), P(0, H, far), [0, H]], '#f3efe7') + poly([[W, 0], P(W, 0, far), P(W, H, far), [W, H]], '#efebe2')
    + `<rect x="${f(a[0])}" y="${f(a[1])}" width="${f(b[0] - a[0])}" height="${f(b[1] - a[1])}" fill="#fffdf8"/>`
    + [[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => { const e = P(x, y, far); return `<line x1="${x}" y1="${y}" x2="${f(e[0])}" y2="${f(e[1])}" stroke="#5F6499" stroke-width=".7" opacity=".5"/>`; }).join('');
  const layer = shift => {
    let out = '';
    for (let j = 0; j < 10; j++) {
      const s0 = 0.94 * Math.pow(2, -j / 3), s1 = s0 * 0.84, left = j % 2 === 0, x = left ? 0 : W, c = colours[(j + shift) % colours.length], top = H * 0.27;
      out += poly([P(x, H, s0), P(x, H, s1), P(x, top, s1), P(x, top, s0)], c);
      const m = P(x + (left ? 46 : -46), H, (s0 + s1) / 2);
      out += `<ellipse cx="${f(m[0])}" cy="${f(m[1] - 1)}" rx="${f(40 * s0)}" ry="${f(7 * s0)}" fill="${c}" opacity=".2"/>`;
    }
    return out;
  };
  const svg = (cls, inner) => `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${inner}</svg>`;
  return svg('', still) + svg('mu-walk', layer(0)) + svg('mu-walk b', layer(3 % colours.length || 1));
}
const NUM = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];
function drawMuseum(box, slots) {
  const rooms = museumRooms(slots || []), n = rooms.length;
  if (!n) { box.hidden = true; box.innerHTML = ''; return; }
  const sig = JSON.stringify(rooms.map(r => [r.slug, r.title, r.img, r.colour]));
  if (box.dataset.sig === sig) return;                              // (nothing changed: leave the pictures alone)
  box.dataset.sig = sig;
  if (!document.getElementById('hsMuCss')) document.head.insertAdjacentHTML('beforeend', MU_CSS);
  const doors = rooms.filter(r => r.img).slice(0, 3), names = rooms.map(r => r.title);
  const list = n <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${n - 2} more`;
  const nb = x => `<bdi class="nw">${esc(x)}</bdi>`;     // (Hebrew: each name isolated, "ו־B" travelling with its name)
  const listHe = n === 1 ? nb(names[0]) : n === 2 ? `${nb(names[0])} <bdi class="nw">ו־${esc(names[1])}</bdi>` : `${nb(names[0])}, ${nb(names[1])} ${T('and {n} more', { n: n - 2 })}`;
  box.innerHTML = `<div class="hs-h"><h2 id="hsMuH">${T('Open All Night')}</h2><span class="hand side">${n === 1 ? T('one exhibition on now') : T(`${NUM[n].toLowerCase()} exhibitions on now`)}</span></div>
    <a class="mu-in" href="#/museum" aria-label="${n === 1 ? T('Walk into the museum: 1 exhibition on now') : T('Walk into the museum: {n} exhibitions on now', { n })}">
      <span class="mu-gate rest" data-n="${n}">${gateSvg(rooms.map((r, k) => r.colour || GATE_HUES[k % GATE_HUES.length]))}
        <video class="mu-film" muted loop playsinline preload="none" poster="data/museum/preview.jpg" aria-hidden="true"><source src="data/museum/preview.webm" type='video/webm; codecs="vp9"'><source src="data/museum/preview.mp4" type="video/mp4"></video>
        <span class="mu-cap"><span><b${isHe ? '' : heb(n === 1 ? names[0] : list)}>${isHe ? listHe : esc(n === 1 ? names[0] : list)}</b></span>
        <span class="mu-go">${T('Walk in')}</span></span></span></a>`;
  // the walk moves only while the gate is on the screen (Home stays still, and quick, the rest of the time)
  const gate = box.querySelector('.mu-gate');
  const film = gate && gate.querySelector('.mu-film');
  if (film) { film.addEventListener('playing', () => gate.classList.add('ready'), { once: true }); const last = film.querySelector('source:last-child'); if (last) last.addEventListener('error', () => film.remove()); }
  const live = on => { gate.classList.toggle('rest', !on); if (film) { if (on) { film.preload = 'auto'; const p = film.play(); if (p && p.catch) p.catch(() => {}); } else film.pause(); } };
  if (gate && 'IntersectionObserver' in window) { if (box._io) box._io.disconnect(); box._io = new IntersectionObserver(es => { for (const e of es) live(e.isIntersecting); }, { threshold: 0.15 }); box._io.observe(gate); }
  else if (gate) live(true);
  box.hidden = false;
}
async function fillMuseum(box) {
  if (!box) return;
  const kept = museumKept(); if (kept) drawMuseum(box, kept);
  const slots = await liveSlots();
  if (box.isConnected) drawMuseum(box, slots);
}
// the app left open in the background and come back to (an installed app is rarely closed): Home asks again
document.addEventListener('visibilitychange', () => { const box = document.getElementById('hsMuseum'); if (!document.hidden && box) fillMuseum(box); });

// a calm shelf under the sky: who and what you haven't met, to scroll through without moving the sky
function fillNew(box) {
  if (!box) return;
  const fol = following(), items = [];
  const mine = new Set(fol);
  for (const a of M.artists) {
    if (mine.has(a.slug)) continue;
    const w = worksOf(a).find(x => x.image), e = showsOf(a).find(x => status(x) !== 'past') || showsOf(a)[0];
    items.push({ k: T('Artist'), n: a.name, s: labelOf(a), img: a.portrait || (w && w.image), href: `#/artist/${a.slug}`, round: 1 });
    if (e && e.images[0]) items.push({ k: T('Show'), n: e.title, s: byOf(e), img: e.images[0], href: `${exHref(e)}` });
    if (w) items.push({ k: T('Work'), n: w.title, s: [a.name, w.year].filter(Boolean).join(', '), img: w.image, href: `#/work/${w.slug}` });
  }
  const list = items.filter(i => i.img).slice(0, 18);
  if (!list.length) return;
  box.innerHTML = `<div class="hs-h"><h2 id="hsNewH">${T('Meet someone new')}</h2><a class="hs-more" href="#/artists">${T('All')}</a></div>
    <ul class="meet">${list.map(i => `<li><a href="${esc(i.href)}">${im(i.img, '', i.round ? 'class="rd"' : '', '40vw')}<span class="mk">${i.k}</span><b${heb(i.n)}>${esc(i.n)}</b><span class="ms"${heb(i.s || '')}>${esc(i.s || '')}</span></a></li>`).join('')}</ul>`;
  box.hidden = false;
}

// the room you can walk into, on Home: a short film of it turning (shown from the start as its own first frame, the
// poster: never faded in over the show's photo, which made a ghost of the one in the other) (made from the room itself, space/preview.cjs), played
// only while it is on screen; "Step inside" opens the real room. (A live room in a frame here made Home slow on a phone.)
// the arch drawn round the room, in pencil, twice, not quite on its line
function sketchArch(tour, wrap = tour.parentElement) {
  const w = tour.clientWidth, h = tour.clientHeight, r = w / 2; if (!w) return;
  const path = (dx, dy, s) => `M${4 + dx} ${h - 2 + dy}L${3 + dx} ${r + dy}A${r - 3 + s} ${r - 3 + s} 0 0 1 ${w - 3 + dx} ${r - 2 + dy}L${w - 4 + dx} ${h - 6 + dy}`;
  const old = wrap.querySelector('.sketch-arch'); if (old) old.remove();
  tour.insertAdjacentHTML('afterend', `<svg class="sketch-arch" viewBox="-9 -9 ${w + 16} ${h + 15}" aria-hidden="true"><path d="${path(-8, -9, 9)}"/><path d="${path(4, -3, 3)}" opacity=".5"/></svg>`);
}

// what's on near you: the nearest places with a show on today, drawn as a small pencil map round where you are
async function fillNear(box) {
  if (!box) return;
  const list = await nearShows(4), here = myPlace();
  if (!list.length || !box.isConnected) return;
  const W = 340, H = 250, maxd = Math.max(...list.map(x => x.d), .4);
  // a sketch, not a survey: each place in its true direction from you, spread so no two sit on each other, nearer ones nearer
  const cosLat = Math.cos(here.at[0] * Math.PI / 180);
  const P = list.map(({ p, d }) => ({ p, k: .42 + .58 * Math.sqrt(d / maxd), th: Math.atan2(-(p.at[0] - here.at[0]), (p.at[1] - here.at[1]) * cosLat) }));
  P.sort((a, b) => a.th - b.th);
  P.forEach((x, i) => { x.th = P[0].th + i * Math.PI * 2 / P.length + .35; });   // their order round you kept, evenly spread
  const rx = W / 2 - 112, ry = H / 2 - 36;
  const pins = P.map(({ p, k, th }, i) => { const x = W / 2 + Math.cos(th) * k * rx, y = H / 2 + Math.sin(th) * k * ry, right = Math.cos(th) >= 0;
    return `<g class="pin" style="--c:var(--hs-${['show', 'artist', 'tour', 'place'][i % 4]})"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9" class="pw"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5"/><text x="${(x + (right ? 12 : -12)).toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${right ? 'start' : 'end'}"${heb(p.name)}>${esc(p.name.length > 19 ? p.name.slice(0, 17).trim() + '…' : p.name)}</text></g>`; }).join('');
  box.innerHTML = `<div class="hs-h"><h2 id="hsNearH">${T('On now, near you')}</h2><span class="hand side">${esc(here.name && here.name !== 'Tel Aviv' ? T('around {name}', { name: here.name }) : T('in Tel Aviv'))}</span></div>
    <a class="hs-map" href="#/map" aria-label="${T('Open the art map')}"><svg viewBox="0 0 ${W} ${H}" aria-hidden="true">
      <circle cx="${W / 2}" cy="${H / 2}" r="${(H / 2 - 30)}" class="o1"/><circle cx="${W / 2}" cy="${H / 2}" r="${(H / 2 - 64)}" class="o2"/>
      <circle cx="${W / 2}" cy="${H / 2}" r="5" class="here"/><text x="${W / 2}" y="${H / 2 + 22}" text-anchor="middle" class="here-t">${T('you')}</text>${pins}</svg><span>${T('Open the map')}</span></a>
    <ul class="hs-list">${list.map(({ s, p, d }) => `<li><a href="#/map/place/${encodeURIComponent(p.id)}"><b dir="auto">${esc(cleanTitle(s.title))}</b><span dir="auto">${esc(p.name)}</span><span class="m">${esc(untilOf(s))} · ${esc(far(d))}</span></a></li>`).join('')}</ul>`;
  box.hidden = false;
}

function cityCard(c) {
  const shows = M.exhibitions.filter(e => e.city === c.name).length;
  const artists = M.artists.filter(a => a.city === c.name).length;
  const bits = [shows && `${shows} ${shows === 1 ? 'exhibition' : 'exhibitions'}`, artists && `${artists} ${artists === 1 ? 'artist' : 'artists'}`].filter(Boolean);
  return `<a class="place" href="#/place/${c.slug}"><b>${esc(c.name)}</b><span class="m">${esc(bits.join(' · ') || c.country)}</span></a>`;
}

// An artist's page has the five works added last, and one way on: All works, a page of its own, by year or by medium. The artist chooses
// which of the two opens first and the order of the sections (artists.works_view); a visitor can switch.
const yearsHtml = l => [...new Set(l.map(w => w.year || ''))].sort((a, b) => (+b || 0) - (+a || 0))
  .map(y => `<div class="wk-y"><h3 class="wk-yh">${esc(y || T('Undated'))}</h3><div class="list">${l.filter(w => (w.year || '') === y).map(workRow).join('')}</div></div>`).join('');
const RECENT = 5, allHref = a => a === M.artist ? '#/works' : `#/artist/${a.slug}/works`;
const viewFor = a => viewOf((accountOf(a) || a).worksView);
// everything the page shows: flat works, sculptures, and the site's own objects (the owner's), whose rows lead to their own pages
function pageWorks(a) {
  const own = a === M.artist ? M.objects.map(o => ({ title: o.title, medium: String(o.meta || '').split(' · ')[0], year: (String(o.meta || '').match(/\d{4}/) || [''])[0], size: '', image: o.images[0], category: 'Sculpture', href: `#/object/${o.slug}` })) : [];
  return [...worksOf(a), ...objectsOf(a), ...own].sort((x, y) => (+y.year || 0) - (+x.year || 0));
}
function worksSection(a, works) {
  return `<section class="sec" id="works"><div class="sec-h"><h2>${T('Recent works')}</h2></div>
      <div class="list">${newestFirst(works).slice(0, RECENT).map(workRow).join('')}</div>
      ${works.length > RECENT ? `<a class="wk-all" href="${allHref(a)}"><span>${T('All works')}</span><span class="n">${works.length}</span><span aria-hidden="true">${arrow.next}</span></a>` : ''}</section>`;
}
// The row of arches on an artist's page is in the order the artist gave it (the order of their exhibitions in the studio: "Order of
// exhibitions" on their page's editor). Shows with no place of their own (designed here, or from the app's own files) come first,
// those on now before the past, as before.
function showOrder(shows) {
  return [...shows].sort((x, y) => (x.ord != null) - (y.ord != null) || (x.ord != null ? x.ord - y.ord : (status(y) !== 'past') - (status(x) !== 'past') || y.end - x.end));
}
// Under the arches, every exhibition by its year, newest first: not the artist's to arrange (the year does it), like the works by
// year, and like albums in a discography.
function showsByYear(shows) {
  const yr = e => String(e.year || (e.end && new Date(e.end).getFullYear()) || '').slice(0, 4);
  const ys = [...new Set(shows.map(yr))].sort((a, b) => (+b || 0) - (+a || 0));
  const row = e => `<a class="row" href="${exHref(e)}">${e.images[0] ? im(e.images[0], '') : '<span class="ex-noim"></span>'}<div class="t"><div><b${DA}>${esc(e.title)}</b></div><div class="m"${DA}>${esc([e.venue, e.city].filter(Boolean).join(' · ') || (e.kind === 'online' ? T('Online exhibition') : T('Exhibition')))}</div></div><span></span></a>`;
  return `<div class="ex-years">${ys.map(y => `<div class="wk-y"><h4>${esc(y || T('Undated'))}</h4><div class="list">${shows.filter(e => yr(e) === y).map(row).join('')}</div></div>`).join('')}</div>`;
}
// (Launch readiness, 21.12) the quiet foot of a public page: Report (auth.js reportSheet) and the legal pages. target = "artist:<slug>" etc.
const legalFoot = (kind, slug, label) => `<p class="lf"><button type="button" data-report="${kind}:${esc(slug)}" data-report-label="${esc(label)}">${T('Report')}</button><a href="terms.html">${T('Terms')}</a><a href="privacy.html">${T('Privacy')}</a><a href="accessibility.html">${T('Accessibility')}</a></p>`;
function artistPage(slug) {
  let a = M.artists.find(x => x.slug === slug);
  if (a && a.alias) a = M.artist;
  if (!a) return missing('by', slug);
  const shows = showsOf(a), works = worksOf(a);
  const real = shows.filter(e => e.kind !== 'online'), virt = shows.filter(e => e.kind === 'online');       // (real: held in a place; virtual: exists only here)
  const live = real.find(e => status(e) !== 'past'), last = real[0] || shows[0];
  const posts = M.live.filter(p => p.artist === a).sort((x, y) => y.at - x.at);
  const followed = following().includes(a.slug), own = a === M.artist;
  const hero = a.hero || (last && last.images[0]) || (works[0] && works[0].image);
  return `
  <section class="hero" ${own && a.community ? 'data-hero' : ''}>${heroIm(hero, last ? T('Installation view, {title}', { title: last.title }) : a.name, a.heroPos)}
    <div class="ov gut"><div class="wrap"><h1${DA}>${esc(a.name)}</h1><div class="k"${DA}>${esc(labelOf(a))}</div></div></div></section>
  <div class="wrap gut">
    <div class="btns" style="padding-block:18px 0"><button type="button" class="btn ${followed ? 'g' : 'f'}" data-follow="${esc(a.slug)}" aria-pressed="${followed}">${followed ? T('Following') : T('Follow')}</button>${own ? `<a class="btn g" href="#/about">${T('About & CV')}</a>` : a.bio || a.portrait || cvHas(a.cv) ? `<a class="btn g" href="#/artist/${esc(a.slug)}/about">${T('About & CV')}</a>` : ''}</div>
    <p class="statement"${DA}>${esc(curly(a.statement))}</p>
    ${virt.length ? openStudioBlock(virt) : ''}
    ${a.demo ? '<p class="note"${DA} style="margin-top:14px">A real artist from art history, shown to see Open Studio full: the works are in the public domain (images from Wikimedia Commons). Most of the galleries and shows they appear in here are made up; the exhibitions of history (the Impressionists in 1874, the Armory Show) are real.</p>' : ''}
    ${posts.length ? `<section class="sec" style="margin-top:28px"><div class="sec-h"><h2>${T('Live from the studio')}</h2><span class="more">${T('{n} new', { n: posts.length })}</span></div>
      <div class="studio-log">${posts.map((p, i) => `<button type="button" class="log" data-log="${esc(a.slug)}:${i}">
        ${p.kind === 'video' ? `<video src="${esc(p.video)}" poster="${esc(p.poster)}" muted playsinline loop preload="none" aria-hidden="true"></video>` : im(p.frames[0], '', '', '40vw')}
        <span class="lk">${p.kind === 'video' ? '▶ ' + T('Video') : T('Story')} · ${esc(ago(p.at))}</span>
        <span class="lt lh"${DA}>${esc(p.text)}</span>
        ${p.work ? `<span class="lw">${im(p.work.image, '', '', '10vw')}${esc(p.work.title)}</span>` : ''}</button>`).join('')}</div></section>` : ''}
    ${live ? `<section class="sec"><h2 class="live-h"><span class="dot" aria-hidden="true"></span>${lh(when(live))}</h2>
      <a class="onview" href="${exHref(live)}">${im(live.images[0], '')}<div><h3${DA}>${esc(live.title)}</h3>
      <div class="m"${DA}>${esc(live.kind === 'online' ? T('Online exhibition') : [live.venue, live.city].filter(Boolean).join(' · '))}</div></div></a></section>` : ''}
    ${worksSection(a, pageWorks(a))}
    ${real.length ? `<section class="sec"><div class="sec-h"><h2>${T('Exhibitions')}</h2><span class="more">${real.length}</span></div>
      <p class="m nx-sub">${T('Held in real places.')}</p>
      <div class="walkbox">${walkRow(showOrder(real), `${a.name}: exhibitions`)}</div>
      ${real.length > 2 ? showsByYear(real) : ''}</section>` : ''}

    ${legalFoot('artist', a.slug, a.name)}
  </div>`;
}
// On View: the artist's exhibition now, on the wall of the space it hangs in; one tap and you walk in
function onViewBlock(e) {
  const r = e.virtual.room, wall = bakedRoom(r) ? `data/rooms/${r}/wall-z0.jpg` : '', w = e.works[0];
  return `<section class="ov-now" aria-label="${T('On view now', null, 'one')}">
    <a class="ov-wall" href="#/exhibition/${e.slug}/space" ${wall ? `style="background-image:url('${wall}')"` : ''}>${w ? im(w.image, w.title, 'loading="eager"', '60vw') : ''}</a>
    <div class="wrap gut"><div class="k"><span class="dot" aria-hidden="true"></span>&nbsp; ${T('On view')} · ${esc(roomTitle(r))}</div><h2>${esc(e.title)}</h2>
      ${e.text && e.text[0] ? `<p class="m">${esc(e.text[0])}</p>` : ''}
      <div class="btns"><a class="btn f" href="#/exhibition/${e.slug}/space">${T('Walk in')}</a>${tourOnly(e) ? '' : `<a class="btn g" href="${exHref(e)}">${T('About the exhibition')}</a>`}</div></div>
  </section>`;
}
const ago = t => { const h = Math.round((Date.now() - t) / 3600000), d = Math.round(h / 24); return h < 1 ? T('just now') : h < 24 ? (h === 1 ? T('1h ago') : T('{h}h ago', { h })) : (d === 1 ? T('1d ago') : T('{d}d ago', { d })); };

// every work of an artist: by year or by medium. The address says which (/by-year, /by-medium); without it, the artist's own choice
function allWorks(pick, a = M.artist) {
  if (a.alias) a = M.artist;
  const mine = pageWorks(a), by = pick === 'by-medium' ? 'kind' : pick ? 'year' : viewFor(a).by, base = allHref(a), secs = by === 'kind' ? sectionsOf(mine, (accountOf(a) || a).worksView) : [];
  const tab = (k, h, l) => `<a href="${base}/${h}" data-swap ${by === k ? 'aria-current="true"' : ''}>${l}</a>`;
  return `<div class="wrap gut wk-page">
    <div class="ex-head"><h1>${T('All works', null, 'title')}</h1><div class="k"><bdi>${esc(a.name)}</bdi> · ${mine.length === 1 ? T('1 work') : T('{n} works', { n: mine.length })}</div></div>
    <nav class="wk-by" aria-label="${T('Show works')}">${tab('year', 'by-year', T('By year'))}${tab('kind', 'by-medium', T('By medium'))}</nav>
    ${by === 'kind' && secs.length > 1 ? `<div class="wk-jump" role="group" aria-label="${T('Go to a section')}">${secs.map(([k, l]) => `<button type="button" data-jump="${k}">${kindTitle(k)} <span>${l.length}</span></button>`).join('')}</div>` : ''}
    ${by === 'kind' ? secs.map(([k, l]) => `<section class="wk-sec" data-kind="${k}"><div class="sec-h"><h2>${kindTitle(k)}</h2><span class="more">${l.length}</span></div>${yearsHtml(l)}</section>`).join('') : yearsHtml(mine)}
  </div>`;
}

// an exhibition by its own name, or by its tour's (an artist's tour is named a-<artist>-<title>, its show otherwise)
// an artist's own virtual exhibition has no page: opening it walks straight into its tour (a real exhibition keeps its page)
const tourOnly = e => !!(e && e.virtual && e.virtual.kind === 'artist');
const exHref = e => `#/exhibition/${e.slug}${tourOnly(e) ? '/space' : ''}`;
const exhibitionOf = slug => M.exhibitions.find(x => x.slug === slug) || (M.spaces && M.spaces[slug] && M.exhibitions.find(x => x.space === M.spaces[slug]));

function exhibition(slug) {
  const e = exhibitionOf(slug);
  if (!e) return missing('s', slug);
  if (e.space) window.shareLink('s', e.slug, `/exhibition/${e.slug}`);
  return `<div class="wrap gut">
    <div class="album">
      ${im(e.images[0], T('Installation view of {title}', { title: e.title }), 'class="cover" loading="eager"', '100vw')}
      <h1>${esc(e.title)}</h1>
      <div class="k">${status(e) === 'past' ? T('Exhibition') : `<span class="dot"></span>&nbsp; ${lh(when(e))}`} · ${e.virtual ? (e.virtual.kind === 'curated' ? T('Curated') : T('Virtual')) : e.kind === 'online' ? T('Online') : esc(e.city || e.year)}</div>
      <div class="bys">${(e.artists || [e.artist]).map(a => `<a class="by" href="#/artist/${a.slug}">${im(a.portrait, '')}${esc(a.name)}</a>`).join('')}</div>
      <div class="m">${esc([e.dates, e.virtual ? e.venue : e.kind === 'online' ? T('An online exhibition') : e.venue].filter(Boolean).join(' · '))}${e.curator ? ` · ${T('Curated by {name}', { name: esc(e.curator) })}` : ''}</div>
      ${status(e) !== 'past' && (e.address || e.hours) ? `<div class="visit">${e.address ? `<a href="#/map/${e.slug}"><b>${esc(e.venue)}</b><span>${esc(e.address)}</span></a>` : ''}${e.hours ? `<span>${esc(e.hours)}</span>` : ''}</div>` : ''}
      ${e.events.filter(v => +v.at > Date.now() - 3 * 3600000).map(v => `<div class="event"><b>${esc(dayName(v.at))}</b><span>${lh(`${T(v.what)} · ${hm(v.at)}`)} · ${esc(v.at.toLocaleDateString(loc, { day: 'numeric', month: 'short' }))}</span></div>`).join('')}
      ${e.building && !e.space ? `<p class="m">${T('The 3D walk is being built')}</p>` : ''}
      ${e.space ? `<div class="btns"><a class="btn f" href="#/exhibition/${e.slug}/space">${T('Enter the space')}</a><button type="button" class="btn g" data-share-show="${e.slug}">${T('Share')}</button></div><p class="m">${e.virtual ? (e.virtual.kind === 'curated' ? T('{source}: a room that exists only here, hung by the curator, every work at its real size.', { source: esc(srcText(e.space.source)) }) : T('{source}: a room that exists only here, hung by the artist, every work at its real size.', { source: esc(srcText(e.space.source)) })) : T('{source}: a walkable 3D space in the room\'s own light, with every work at its measured size and place.', { source: esc(srcText(e.space.source)) })}</p>` : ''}
    </div>
    ${e.works.length ? `<section class="sec"><div class="sec-h"><h2>${T('Works')}</h2><span class="more">${T('{n} works', { n: e.works.length })}</span></div>
      ${e.confirmed ? '' : `<p class="note">${e.space ? T('Identified from the installation photos, in walking order. Waiting for the artist to confirm.') : T('Draft list, grouped by year. Waiting for the artist to confirm which works were in the show.')}</p>`}
      <div class="tracks">${e.works.map((w, i) => `<a class="track" href="#/work/${w.slug}"><span class="n">${i + 1}</span>${im(w.image, '')}<div class="t"><div><b>${esc(w.title)}</b></div><div class="m">${esc([MED(w.medium), cmText(w.size)].filter(Boolean).join(' · '))}</div></div><span></span></a>`).join('')}</div>
      ${e.maybe.length ? `<p class="note">${T('Possibly also in the show, not visible in the photos: {list}.', { list: e.maybe.map(w => `<a href="#/work/${w.slug}">${esc(w.title)}</a>`).join(', ') })}</p>` : ''}</section>` : ''}
    <section class="sec"><div class="sec-h"><h2>${T('About the exhibition')}</h2></div><div class="prose">${e.text.map(p => `<p>${esc(p)}</p>`).join('')}</div></section>
    ${e.images.length ? `<section class="sec"><div class="sec-h"><h2>${T('Installation views')}</h2></div>
      <div class="views">${e.images.map((p, i) => `<button type="button" data-zoom="${esc(src(p))}" aria-label="${T('Installation view {n}', { n: i + 1 })}">${im(p, T('Installation view {n} of {title}', { n: i + 1, title: e.title }), '', '60vw')}</button>`).join('')}</div></section>` : ''}
    ${legalFoot('exhibition', e.slug, e.title)}
  </div>`;
}

function work(slug) {
  const w = M.works.find(x => x.slug === slug);
  if (!w) return missing('w', slug);
  const ex = exOf(w);
  const seq = ex ? ex.works : M.works, idx = seq.indexOf(w), prev = seq[idx - 1], next = seq[idx + 1];
  const main = `<button type="button" ${w.video ? 'hidden ' : ''}${w.model ? `data-view3d="${w.slug}" aria-label="${T('View {title} in 3D', { title: esc(w.title) })}"` : `data-zoom="${esc(src(w.image))}" aria-label="${T('Zoom into {title}', { title: esc(w.title) })}"`}>${im(w.image, w.title, 'loading="eager"', '100vw')}</button>`, pill = `${w.model ? `<button type="button" class="v3pill" data-view3d="${w.slug}">${CUBE}<span>${T('Turn it in 3D')}</span></button>` : ''}`, more = !w.video && w.photos || [];
  // (a sculpture's photos: the main one, or the model's picture, then the others, side by side, one at a time)
  const stage = more.length ? `<div class="stage ws"><div class="ws-r" data-ws tabindex="0" role="group" aria-label="${T('Photos of {title}', { title: esc(w.title) })}">${main}${more.map((p, i) => `<button type="button" data-zoom="${esc(src(p))}" aria-label="${T('Zoom into photo {n}', { n: i + 2 })}">${im(p, '', '', '100vw')}</button>`).join('')}</div>
    <div class="ws-n"><button type="button" data-wsb="-1" aria-label="${T('Previous photo')}">${arrow.back}</button><span data-wsn dir="ltr" aria-live="polite">1 / ${more.length + 1}</span><button type="button" data-wsb="1" aria-label="${T('Next photo')}">${arrow.next}</button></div>${pill}</div>` : `<div class="stage${w.video ? ' vid' : ''}">${w.video ? playerHtml(w) : ''}${main}${pill}</div>`;
  return `${stage}
  <div class="wrap gut">
    <div class="work">
      <div class="label"><h1>${esc(w.title)}</h1><span>${esc(w.artist.name)}, ${esc(w.year)}</span><span>${esc(w.video ? [T('Video', null, 'kind'), w.video.seconds ? clock(w.video.seconds) : '', MED(w.medium)].filter(Boolean).join(' · ') : MED(w.medium))}</span>${w.size ? `<span class="s">${esc(cmText(w.size))}</span>` : ''}</div>
      <div class="btns">${w.video ? '' : `<button type="button" class="btn ${w.model ? 'g' : 'f'}" data-zoom="${esc(src(w.image))}">${T('Zoom')}</button>`}${w.pairs.length ? `<button type="button" class="btn g" id="scaleBtn" aria-expanded="false">${T('At scale')}</button>` : ''}</div>
      <div class="scale" id="scale" hidden></div>
      ${ex ? `<a class="onview" href="${exHref(ex)}">${im(ex.images[0], '')}<div><h3>${esc(ex.title)}</h3><div class="m">${T('From the exhibition')} · ${esc(place(ex))}</div></div></a>` : ''}
    </div>
    <nav class="pn" aria-label="${T('More works')}">${prev ? `<a href="#/work/${prev.slug}">${arrow.back} ${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a href="#/work/${next.slug}">${esc(next.title)} ${arrow.next}</a>` : '<span></span>'}</nav>
    ${legalFoot('work', w.slug, w.title)}
  </div>`;
}

// "At scale": the work on the white wall of a clean gallery, at its recorded size, hung on a 150 cm centre line, with a person standing
// beside it (never in front of it) to give the size. Everything is drawn in centimetres.
// The recorded pair is oriented to match the photo, since records mix height × width and width × height.
const PERSON = 175;
// a standing person, front view, 175 cm: feet at y = 0, head at y = -175 (x = 0 is the middle)
const personSvg = () => `<g>
  <ellipse cx="0" cy="1" rx="30" ry="4.5" fill="#000" opacity=".2"/>
  <path d="M-14 -92 L-16 -9 L-5 -9 L-2 -88 Z" fill="url(#scTr)"/><path d="M14 -92 L16 -9 L5 -9 L2 -88 Z" fill="url(#scTr)"/>
  <rect x="-18" y="-96" width="36" height="12" rx="5" fill="#3a3e46"/>
  <path d="M-17 -9 h13 l1 8 h-17 z" fill="#202124"/><path d="M17 -9 h-13 l-1 8 h17 z" fill="#202124"/>
  <path d="M-21 -147 C-28 -144 -27 -128 -26 -114 L-24 -90 L-16 -90 L-17 -112 L-15 -128 Z" fill="url(#scSl)"/><path d="M21 -147 C28 -144 27 -128 26 -114 L24 -90 L16 -90 L17 -112 L15 -128 Z" fill="url(#scSl)"/>
  <ellipse cx="-20" cy="-87" rx="4.2" ry="6" fill="#d9ad88"/><ellipse cx="20" cy="-87" rx="4.2" ry="6" fill="#d9ad88"/>
  <path d="M-20 -148 C-12 -153 12 -153 20 -148 L17 -96 L-17 -96 Z" fill="url(#scTo)"/>
  <path d="M-4.5 -153 h9 v7 c-2 3 -7 3 -9 0 z" fill="#d9ad88"/>
  <ellipse cx="0" cy="-163" rx="8.6" ry="11.2" fill="#e2b896"/>
  <path d="M-8.8 -165 C-9 -176 9 -176 8.8 -165 C6 -170 -6 -170 -8.8 -165 Z" fill="#3a2d26"/>
</g>`;
function drawScale(w, aspect) {
  let best = null;
  for (const [a, b] of w.pairs) for (const [h, wd] of [[a, b], [b, a]]) {
    const err = Math.abs((wd / h) / aspect - 1);
    if (!best || err < best.err) best = { h, w: wd, err };
  }
  const LINE = 150, M = 40, gap = 55, personW = 60;
  // a sculpture stands on a plinth (its photo, on the white wall, as tall as it is); a painting hangs on the centre line
  const sculpt = w.kind === 'object', ph = sculpt ? (best.h > 120 ? 20 : best.h > 70 ? 50 : 90) : 0, bw = sculpt ? Math.max(8, best.h * aspect) : best.w;
  const floor = Math.max(PERSON, sculpt ? ph + best.h : LINE + best.h / 2) + 38, H = floor + 34, Wd = M + bw + gap + personW + M;
  const top = sculpt ? floor - ph - best.h : floor - LINE - best.h / 2, fx = M + bw + gap + personW / 2, fs = Math.max(8, H / 26);
  return `<svg viewBox="0 0 ${Wd} ${H}" role="img" aria-label="${sculpt ? T('{title}, {h} by {w} cm, on a plinth beside a {p} cm person', { title: esc(w.title), h: best.h, w: best.w, p: PERSON }) : T('{title}, {h} by {w} cm, on a gallery wall beside a {p} cm person', { title: esc(w.title), h: best.h, w: best.w, p: PERSON })}">
    <defs>
      <linearGradient id="scW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbfbf9"/><stop offset="1" stop-color="#ebe9e3"/></linearGradient>
      <linearGradient id="scF" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfcac0"/><stop offset="1" stop-color="#b9b4a9"/></linearGradient>
      <linearGradient id="scPl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e4e1da"/><stop offset=".5" stop-color="#f4f2ee"/><stop offset="1" stop-color="#e0ddd5"/></linearGradient>
      <linearGradient id="scTr" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2f3239"/><stop offset=".5" stop-color="#454952"/><stop offset="1" stop-color="#2f3239"/></linearGradient>
      <linearGradient id="scTo" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4b5766"/><stop offset=".5" stop-color="#617083"/><stop offset="1" stop-color="#4b5766"/></linearGradient>
      <linearGradient id="scSl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#46525f"/><stop offset="1" stop-color="#5a6877"/></linearGradient>
      <filter id="scSh" x="-10%" y="-10%" width="125%" height="125%"><feDropShadow dx="1.6" dy="2.6" stdDeviation="2.4" flood-color="#000" flood-opacity=".28"/></filter>
    </defs>
    <rect width="${Wd}" height="${floor}" fill="url(#scW)"/>
    <rect y="${floor - 7}" width="${Wd}" height="7" fill="#e4e1da"/><rect y="${floor}" width="${Wd}" height="${H - floor}" fill="url(#scF)"/><rect y="${floor}" width="${Wd}" height="1.2" fill="#000" opacity=".12"/>
    ${sculpt ? `<rect x="${M - 10}" y="${floor - ph}" width="${bw + 20}" height="${ph}" fill="url(#scPl)" filter="url(#scSh)"/><rect x="${M - 10}" y="${floor - ph}" width="${bw + 20}" height="2.2" fill="#fff" opacity=".7"/>
    <ellipse cx="${M + bw / 2}" cy="${floor - ph}" rx="${bw * .42}" ry="3" fill="#000" opacity=".22"/>
    <image href="${esc(src(w.image))}" x="${M}" y="${top}" width="${bw}" height="${best.h}" preserveAspectRatio="xMidYMax meet" style="mix-blend-mode:multiply"/>`
      : `<image href="${esc(src(w.image))}" x="${M}" y="${top}" width="${best.w}" height="${best.h}" preserveAspectRatio="none" filter="url(#scSh)"/>`}
    <text x="${M}" y="${top - fs * .7}" font-family="IBM Plex Mono, monospace" font-size="${fs}" fill="#2b2b2a" fill-opacity=".75">${best.h} × ${best.w} ${T('cm')}${best.err > 0.06 ? T(' · size to confirm') : ''}</text>
    <g transform="translate(${fx} ${floor})">${personSvg()}</g>
    <text x="${fx + 26}" y="${floor - 3}" font-family="IBM Plex Mono, monospace" font-size="${fs}" fill="#2b2b2a" fill-opacity=".6">${PERSON} ${T('cm')}</text>
  </svg>`;
}

function object(slug) {
  const o = M.objects.find(x => x.slug === slug);
  if (!o) return notFound();
  return `<div class="wrap gut">
    <div class="ex-head"><h1>${esc(o.title)}</h1><div class="k">${T('Object')} · ${esc(M.artist.name)}</div><div class="m">${esc(String(o.meta || '').split(' · ').map(MED).join(' · '))}</div></div>
    <section class="sec" style="border-top:0"><div class="prose">${o.text.map(p => `<p>${esc(p)}</p>`).join('')}</div></section>
    <div class="views">${o.images.map((p, i) => `<button type="button" data-zoom="${esc(src(p))}" aria-label="${T('View {n}', { n: i + 1 })}">${im(p, T('{title}, view {n}', { title: o.title, n: i + 1 }))}</button>`).join('')}</div>
  </div>`;
}

function about() {
  const { s, cv } = M;
  const groups = [...new Set(cv.map(c => c.group))];
  return `<div class="wrap gut"><div class="about">
    <div style="display:grid;gap:10px">${im(s.about_portrait, s.about_caption || T('Portrait'))}<div class="k">${esc(s.about_caption)}</div></div>
    <div class="ex-head" style="padding:0"><h1>${esc(M.artist.name)}</h1><div class="k">${T('About')}</div></div>
    <div class="prose">${(s.about_text || '').split(/\n\s*\n/).map(p => `<p>${esc(p)}</p>`).join('')}<p style="color:var(--muted)">${esc(s.about_credit)}</p></div>
    <div class="cv">${isHe ? cvDoc(cv) : groups.map(g => `<div><h3>${esc(g)}</h3><dl>${cv.filter(c => c.group === g).map(c => `<dt>${esc(c.year)}</dt><dd>${esc(c.title)}${c.venue ? `<br><span>${esc(c.venue)}</span>` : ''}</dd>`).join('')}</dl></div>`).join('')}</div>
    <div class="contact"><div class="k">${T('Contact')}</div><span class="addr">${esc(s.email)}</span><a href="${esc(s.instagram)}" target="_blank" rel="noopener">Instagram</a></div>
  </div></div>`;
}

function aboutOf(slug) {
  const a = M.artists.find(x => x.slug === slug);
  if (!a) return missing('by', slug);
  if (a === M.artist) return about();
  return `<div class="wrap gut"><div class="about">
    ${a.portrait ? `<div style="display:grid;gap:10px">${im(a.portrait, a.name)}<div class="k">${esc([a.name, a.city].filter(Boolean).join(' · '))}</div></div>` : ''}
    <div class="ex-head" style="padding:0"><h1>${esc(a.name)}</h1><div class="k">${T('About')}</div></div>
    <div class="prose">${(a.bio || '').split(/\n\s*\n|\n/).filter(Boolean).map(p => `<p>${esc(p)}</p>`).join('')}</div>
    ${cvHas(a.cv) ? `<div class="cv">${cvDoc(a.cv)}</div>` : ''}
    ${a.instagram || webLink(a.link) ? `<div class="contact"><div class="k">${T('Contact')}</div>${webLink(a.link) ? `<a href="${esc(webLink(a.link))}" target="_blank" rel="noopener">${T('Website')}</a>` : ''}${a.instagram ? `<a href="https://instagram.com/${esc(a.instagram.replace(/^@/, ''))}" target="_blank" rel="noopener">Instagram</a>` : ''}</div>` : ''}
  </div></div>`;
}

function search(q = '') {
  return `<div class="wrap gut">
    <div class="home-h"><h1>${T('Search')}</h1></div>
    <label for="q" class="k" style="display:block;margin-bottom:8px">${T('Artists, exhibitions, works, places')}</label>
    <input id="q" class="search" type="search" placeholder="${T('Try “Ritual”, “oil”, “Jerusalem”')}" value="${esc(q)}" autocomplete="off">
    <div id="results" class="results">${results(q)}</div>
  </div>`;
}

function results(q) {
  q = q.trim().toLowerCase();
  if (!q) return `<p class="m" style="color:var(--muted)">${T('Search across everything on Studio.')}</p>`;
  const hit = (...xs) => xs.some(x => String(x || '').toLowerCase().includes(q));
  const artists = M.artists.filter(a => !a.alias && hit(a.name, a.city, a.discipline));
  const shows = M.exhibitions.filter(e => hit(e.title, e.venue, e.city, e.year));
  const works = M.works.filter(w => hit(w.title, w.medium, w.year));
  const places = M.cities.filter(c => hit(c.name, c.country));
  if (!artists.length && !shows.length && !works.length && !places.length) return `<p style="color:var(--muted)">${T('Nothing matches “{q}”.', { q: esc(q) })}</p>`;
  return [
    artists.length && `<section class="shelf" style="padding:0"><h2>${T('Artists')}</h2><div class="people">${artists.map(a => person(a)).join('')}</div></section>`,
    shows.length && `<section class="shelf" style="padding:0"><h2>${T('Exhibitions')}</h2><div class="covers">${shows.map(e => cover(e)).join('')}</div></section>`,
    works.length && `<section class="shelf" style="padding:0"><h2>${T('Works')}</h2><div class="list">${works.slice(0, 20).map(workRow).join('')}</div></section>`,
    places.length && `<section class="shelf" style="padding:0"><h2>${T('Places')}</h2><div class="places">${places.map(cityCard).join('')}</div></section>`,
  ].filter(Boolean).join('');
}

function places() {
  return `<div class="wrap gut">
    <div class="home-h"><h1>${T('Places')}</h1></div>
    <p style="color:var(--muted);padding-bottom:18px">${T('Where Studio artists live and show. Openings near you come later.')}</p>
    <div class="places">${M.cities.map(cityCard).join('')}</div>
  </div>`;
}

function placePage(slug) {
  const c = M.cities.find(x => x.slug === slug);
  if (!c) return missing('p', slug);
  const shows = M.exhibitions.filter(e => e.city === c.name), artists = M.artists.filter(a => a.city === c.name);
  return `<div class="wrap gut">
    <div class="ex-head"><h1>${esc(c.name)}</h1><div class="k">${T('Place')} · ${esc(T(c.country, null, 'country'))}</div></div>
    ${artists.length ? `<section class="shelf"><h2>${T('Artists based here')}</h2><div class="people">${artists.map(a => person(a)).join('')}</div></section>` : ''}
    ${shows.length ? `<section class="shelf"><h2>${T('Exhibitions here')}</h2><div class="covers">${shows.map(e => cover(e)).join('')}</div></section>` : ''}
  </div>`;
}

// --- Artists: everyone on Open Studio, the ones you follow first ---------------------------------------
function artistsPage() {
  const fol = following(), list = M.artists.filter(a => !a.alias).sort((a, b) => fol.includes(b.slug) - fol.includes(a.slug));
  return `<div class="wrap gut">
    <div class="home-h"><h1>${T('Artists')}</h1></div>
    <div class="artists">${list.map(a => {
      const on = showsOf(a).find(e => status(e) !== 'past');
      return `<a class="artist-row" href="#/artist/${a.slug}">${im(a.portrait, a.name)}<span><b dir="auto">${esc(a.name)}</b>
        <div class="m" dir="auto">${esc([disc(a.discipline), a.city].filter(Boolean).join(' · '))}${fol.includes(a.slug) ? ' · ' + T('Following') : ''}</div>
        ${on ? `<div class="on" dir="auto">${esc(on.title)} · ${lh(when(on))}</div>` : ''}</span><span aria-hidden="true">${arrow.next}</span></a>`;
    }).join('')}</div>
  </div>`;
}

// --- Shows: "Opening Night" — what's on now, in rooms and online; tonight first ---------------------------
let showsKind = 'all', showsDay = 0;
// opening hours as OpenStreetMap writes them ("Su off; Mo-We 10:00-15:00; Th 10:00-19:00"): what a given weekday (0 = Sunday) says, or null when it does not say
const WD = ['su', 'mo', 'tu', 'we', 'th', 'fr', 'sa'];
function hoursOn(oh, wd) {
  const t = String(oh || '').toLowerCase().replace(/;/g, ' ').replace(/\s+/g, ' '); let hit = null;
  const re = /((?:su|mo|tu|we|th|fr|sa|ph)(?:\s*[-,]\s*(?:su|mo|tu|we|th|fr|sa|ph))*)\s+(off|closed|\d{1,2}(?::\d\d)?\s*-\s*\d{1,2}(?::\d\d)?(?:\s*,\s*\d{1,2}(?::\d\d)?\s*-\s*\d{1,2}(?::\d\d)?)*)/g;
  for (let m; (m = re.exec(t));) {
    const days = new Set();
    for (const part of m[1].split(',')) {
      const [a, b] = part.split('-').map(x => x.trim());
      if (a === 'ph' || b === 'ph') continue;
      if (b) { for (let i = WD.indexOf(a), n = 0; n < 7; i = (i + 1) % 7, n++) { days.add(i); if (WD[i] === b) break; } } else days.add(WD.indexOf(a));
    }
    if (days.has(wd)) hit = /off|closed/.test(m[2]) ? [] : m[2].split(',').map(r => r.trim().replace(/\b(\d{1,2})(?=\s*-|$)/g, h => (h.length < 2 ? '0' : '') + h).replace(/(^|-)(\d{2})(?!:)/g, '$1$2:00'));
  }
  return hit;
}
// "This week", day by day: what opens, what closes, the events, and where the opening hours are known who is open and who is closed
function dayView(box, art, d0) {
  const day = new Date(+d0 + showsDay * DAY), iso = new Date(day.getTime() - day.getTimezoneOffset() * 60000).toISOString().slice(0, 10), wd = day.getDay();
  const days = Array.from({ length: 7 }, (_, i) => new Date(+d0 + i * DAY));
  const nm = id => (art.places.get(id) || {}).name || id, city = id => (art.places.get(id) || {}).city || '';
  const ev = art.events.filter(e => e.date === iso).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  const opens = art.shows.filter(x => x.start === iso && art.places.has(x.place)), closes = art.shows.filter(x => x.end === iso && art.places.has(x.place));
  const known = Object.entries(art.hours).map(([id, h]) => [id, hoursOn(h.oh, wd)]).filter(([id, r]) => r && art.places.has(id));
  const open = known.filter(([, r]) => r.length), shut = known.filter(([, r]) => !r.length);
  const link = (u, p) => esc(u || (art.places.get(p) || {}).website || '#/map');
  const row = (a, b, c) => `<a class="nx-rd" href="${a}" target="_blank" rel="noopener"><b dir="auto">${b}</b><span>${c}</span></a>`;
  const list = (h, rows) => rows.length ? `<h3 class="nx-dh">${h}</h3><div class="nx-real">${rows.join('')}</div>` : '';
  box.innerHTML = `<section class="nx-sec"><div class="nx-sh"><h2>${T('This week')}</h2></div>
    <div class="nx-days" role="group" aria-label="${T('Day')}">${days.map((d, i) => `<button type="button" data-day="${i}" aria-pressed="${i === showsDay}"><span>${i === 0 ? T('Today') : d.toLocaleDateString(loc, { weekday: 'short' })}</span><b>${d.getDate()}</b></button>`).join('')}</div>
    ${list(T('Events'), ev.map(e => row(link(e.url, e.place), esc(e.title), `${e.time ? esc(e.time) + ' · ' : ''}${esc(nm(e.place))}${city(e.place) ? ' · ' + esc(city(e.place)) : ''}`)))}
    ${list(T('Opens', null, 'day'), opens.map(x => row(link(x.url, x.place), esc(x.title), `${esc(nm(x.place))} · ${T('opens')}`)))}
    ${list(T('Closes', null, 'day'), closes.map(x => row(link(x.url, x.place), esc(x.title), `${esc(nm(x.place))} · ${T('last day')}`)))}
    ${list(T('Open', null, 'day'), open.map(([id, r]) => row(link('', id), esc(nm(id)), `${esc(r.join(', '))}${city(id) ? ' · ' + esc(city(id)) : ''}`)))}
    ${list(T('Closed', null, 'day'), shut.map(([id]) => row(link('', id), esc(nm(id)), `${T('closed')}${city(id) ? ' · ' + esc(city(id)) : ''}`)))}
    <p class="m nx-sub">${T('Opening hours are known for {a} of {b} places (from OpenStreetMap); for the others, open the place\'s page.', { a: Object.keys(art.hours).length, b: art.places.size })}</p></section>`;
  box.querySelectorAll('[data-day]').forEach(b => b.onclick = () => { showsDay = +b.dataset.day; dayView(box, art, d0); });
}
// the art map's exhibitions in real galleries, museums and institutions (data/art, read daily): on now, and opening soon
function fillRealShows(box, art) {
  if (!box.isConnected || !art || !art.shows.length) return;
  const t0 = +today(), ms = d => +new Date(d + 'T00:00'), fmt = d => dm(new Date(d + 'T12:00'));
  const rows = art.shows.map(x => ({ x, p: art.places.get(x.place) })).filter(r => r.p && r.x.title && r.x.end && ms(r.x.end) >= t0);
  const now = rows.filter(r => !r.x.start || ms(r.x.start) <= t0 + DAY).sort((a, b) => ms(a.x.end) - ms(b.x.end));
  const soon = rows.filter(r => r.x.start && ms(r.x.start) > t0 + DAY && ms(r.x.start) < t0 + 45 * DAY).sort((a, b) => ms(a.x.start) - ms(b.x.start));
  // the place's own picture: its building's outline from the map (nothing borrowed; a photograph needs a licence), else its initial
  const thumb = p => {
    const ring = p.building && p.building.ring; let g = '';
    if (ring && ring.length > 2) {
      const xs = ring.map(c => c[0]), ys = ring.map(c => c[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = 84 / Math.max((x1 - x0) * Math.cos(y0 * Math.PI / 180), y1 - y0 || 1e-9), cx = 50 - (x1 - x0) * Math.cos(y0 * Math.PI / 180) * k / 2, cy = 50 + (y1 - y0) * k / 2;
      g = `<polygon points="${ring.map(c => `${(cx + (c[0] - x0) * Math.cos(y0 * Math.PI / 180) * k).toFixed(1)},${(cy - (c[1] - y0) * k).toFixed(1)}`).join(' ')}" fill="currentColor" fill-opacity=".72"/>`;
    } else g = `<text x="50" y="62" text-anchor="middle" font-size="40" font-family="serif" fill="currentColor" fill-opacity=".6">${esc((p.name || '?').trim().charAt(0).toUpperCase())}</text>`;
    return `<svg class="nx-rs-i" viewBox="0 0 100 100" aria-hidden="true">${g}</svg>`;
  };
  const card = ({ x, p }) => `<a class="nx-rs" href="${esc(x.url || p.website || '#/map')}" target="_blank" rel="noopener">${thumb(p)}<span class="nx-rs-t"><b dir="auto">${esc(x.title)}</b>
    <span>${esc(p.name)}${p.city ? ` · ${esc(p.city)}` : ''}</span><span class="nx-when">${x.start ? `${fmt(x.start)} – ${fmt(x.end)}` : T('until {date}', { date: fmt(x.end) })}</span></span></a>`;
  const sec = (h, sub, list) => list.length ? `<section class="nx-sec"><div class="nx-sh"><h2>${h}</h2><a class="more" href="#/map">${T('On the map')}</a></div><p class="m nx-sub">${sub}</p><div class="nx-real">${list.slice(0, 40).map(card).join('')}</div></section>` : '';
  const dv = document.createElement('div'); box.innerHTML = ''; box.appendChild(dv); dayView(dv, art, new Date(+today()));
  const rest = document.createElement('div'); box.appendChild(rest);
  rest.innerHTML = sec(T('On view now'), T('Real exhibitions in galleries, museums and art institutions in Israel, as they list them.'), now) + sec(T('Opening soon'), T('In the next weeks.'), soon);
}
function showsPage() {
  const pick = e => e.kind !== 'online';                     // (Shows holds real exhibitions only)
  const all = M.exhibitions.filter(e => pick(e) && !e.demo);
  const on = all.filter(isOn), soon = all.filter(e => status(e) === 'soon').sort((a, b) => a.start - b.start);
  const evs = [...M.exhibitions.filter(e => pick(e) && !e.demo).flatMap(e => e.events), ...(showsKind === 'online' ? [] : M.listings.flatMap(l => l.events))]
    .filter(v => +v.at > Date.now() - 3 * 3600000).sort((a, b) => a.at - b.at);
  const tonight = evs.find(v => v.show && dayName(v.at) === 'Tonight') || evs.find(v => v.show);
  const hero = tonight ? tonight.show : on[0];
  const days = Array.from({ length: 7 }, (_, i) => new Date(+today() + i * DAY));
  const dayEvs = evs.filter(v => Math.floor((new Date(v.at).setHours(0, 0, 0, 0) - today()) / DAY) === showsDay);
  const closing = on.filter(e => e.kind !== 'online' && e.end - Date.now() < 7 * DAY && e !== hero);
  const rooms = on.filter(e => e.kind !== 'online' && e !== hero && !closing.includes(e)), online = on.filter(e => e.kind === 'online' && e !== hero);
  const walk = M.exhibitions.filter(e => e.space && pick(e));
  const card = e => `<a class="nx-show" href="${exHref(e)}">${im(e.images[0], '', '', '45vw')}<i class="badge ${e.kind === 'online' ? 'virt' : 'real'}">${e.kind === 'online' ? T('Virtual') : T('Real')}</i>
    <b dir="auto">${esc(e.title)}</b><span dir="auto">${esc(byOf(e))}</span><span class="nx-when">${status(e) !== 'past' ? lh(when(e)) : esc(when(e))}${e.city ? ` · ${esc(e.city)}` : ''}</span></a>`;
  return `<div class="wrap gut nx">
    <div class="nx-h"><h1>${T('Shows')}</h1></div>
    ${hero ? `<a class="nx-hero" href="${exHref(hero)}">${im(hero.images[0], `${hero.title}`, 'loading="eager"', '100vw')}
      <span class="nx-live"><i></i>${lh(tonight && tonight.show === hero ? (isHe ? evWhen(tonight) : `${tonight.what} ${dayName(tonight.at) === 'Tonight' ? 'tonight' : dayName(tonight.at).toLowerCase()} · ${hm(tonight.at)}`) : when(hero))}</span>
      <span class="nx-ov"><b dir="auto">${esc(hero.title)}</b><span class="k" dir="auto">${esc(byOf(hero))}${hero.venue && hero.kind !== 'online' ? ` · ${esc(hero.venue)}` : ''}</span>
      <span class="m">${isHe && hero.works.length === 1 ? T('1 work') : T('{n} works', { n: hero.works.length })} · ${esc(hero.kind === 'online' ? T('online') : hero.city)}</span>
      <span class="nx-cta">${hero.kind === 'online' || hero.space ? T('Walk in now') : T('See the show')}</span></span></a>` : ''}
    ${evs.length ? `<section class="nx-sec"><div class="nx-sh"><h2>${T('This week')}</h2></div>
      <div class="nx-days" role="group" aria-label="${T('Day')}">${days.map((d, i) => `<button type="button" data-day="${i}" aria-pressed="${i === showsDay}"><span>${i === 0 ? T('Today') : d.toLocaleDateString(loc, { weekday: 'short' })}</span><b>${d.getDate()}</b>${evs.some(v => Math.floor((new Date(v.at).setHours(0, 0, 0, 0) - today()) / DAY) === i) ? '<i></i>' : ''}</button>`).join('')}</div>
      <div class="nx-evs">${dayEvs.length ? dayEvs.map(v => v.show
        ? `<a class="nx-ev" href="${exHref(v.show)}">${im(v.show.images[0], '', '', '25vw')}<span><span class="nx-when">${lh(hm(v.at))} · ${esc(v.show.kind === 'online' ? T('Online') : v.show.city)}</span><b dir="auto">${esc(v.show.title)}</b><span class="m" dir="auto">${esc(byOf(v.show))} · ${esc(T(v.what))}</span></span></a>`
        : `<a class="nx-ev info" href="#/map">${'<span class="ph" aria-hidden="true"></span>'}<span><span class="nx-when">${esc(hm(v.at))} · ${esc(v.listing.city)}</span><b dir="auto">${esc(v.listing.show)}</b><span class="m" dir="auto">${esc(v.listing.name)} · ${esc(T(v.what))} · ${T('Not on Open Studio')}</span></span></a>`).join('')
        : `<p class="m">${T('Nothing that day yet.')}</p>`}</div></section>` : ''}
    <div id="nxReal"></div>
    ${rooms.length ? `<section class="nx-sec"><div class="nx-sh"><h2>${T('On view now')}</h2><a class="more" href="#/map">${T('On the map')}</a></div><div class="nx-grid">${rooms.map(card).join('')}</div></section>` : ''}
    ${closing.length ? `<section class="nx-sec"><div class="nx-sh"><h2>${T('Last chance')}</h2></div><div class="nx-grid">${closing.map(card).join('')}</div></section>` : ''}
    ${online.length ? `<section class="nx-sec"><div class="nx-sh"><h2>${T('Virtual exhibitions')}</h2></div><p class="m nx-sub">${T('Exist only in Open Studio: no place to visit, open all the time.')}</p><div class="nx-grid">${online.map(card).join('')}</div></section>` : ''}
    ${streetShows().length >= 2 ? `<a class="nx-street" href="#/museum"><b>${T('The Museum Street')}</b><span>${T('One long walk, {n} exhibitions off it. Each door has the colour of its show.', { n: streetShows().length })}</span><i aria-hidden="true">${T('Walk in')} ${arrow.next}</i></a>` : ''}
    ${walk.length ? `<section class="nx-sec"><div class="nx-sh"><h2>${T('Walk-throughs')}</h2><span class="more">3D</span></div><p class="m nx-sub">${T('Real shows, kept as rooms you can walk through after they close.')}</p><div class="nx-rail">${walk.map(e => `<a href="#/exhibition/${e.slug}/space">${im(e.images[0], '', '', '70vw')}<i class="badge">3D</i><b dir="auto">${esc(e.title)}${e.city ? ` — ${esc(e.city)}` : ''}</b></a>`).join('')}</div></section>` : ''}
    ${soon.length ? `<section class="nx-sec"><div class="nx-sh"><h2>${T('Coming up')}</h2></div><div class="nx-grid">${soon.map(card).join('')}</div></section>` : ''}
  </div>`;
}

// --- Map: Israel's art places in 3D, and what's on in each (artmap.js; loaded when the map opens) -------------
const PLACE_KEY = 'os-place';
function myPlace() {
  try { const p = JSON.parse(localStorage.getItem(PLACE_KEY)); if (p && p.at) return p; } catch {}
  return { name: 'Tel Aviv', at: M.places['Tel Aviv'] || [32.0809, 34.7806] };
}
let mapFocus = null;
function mapPage(focus) {
  // a place by its id, or an Open Studio show by its slug (its place is chosen once the map has loaded)
  const show = focus && M.exhibitions.find(e => e.slug === focus);
  mapFocus = show ? `os-${show.slug}` : focus || null;
  return `<div class="am">
    <div class="am-stage"><div class="am-map" role="application" aria-label="${esc(T('Map of Israel\'s art places, in 3D'))}"></div>
      <div class="am-top"><a class="am-mark" href="#/" aria-label="${T('Open Studio, home')}">${LOGO.split('<span>')[0]}</a>
        <label class="am-city"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>
          <select id="amCity" aria-label="${T('Where')}"><option>${esc(myPlace().name)}</option></select></label>
        <button type="button" class="am-tilt" id="amTilt" aria-label="${T('3D or flat')}">2D</button></div>
      <div class="am-nav" role="status" aria-live="polite" hidden></div>
      <button type="button" class="am-locate" id="amLocate" data-state="off" aria-label="${T('Show where I am')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 3 3 10.5l7.6 2.9L13.5 21z" fill="currentColor"/></svg></button></div>
    <div class="am-sheet"><p class="am-empty">${T('Loading the art map…')}</p></div>
  </div>`;
}
let artMap = null;
function openArtMap(el) {
  import('./artmap.js').then(m => m.mountArtMap(el, {
    M, focus: mapFocus, here: myPlace, user: signedIn,
    setHere: p => { try { localStorage.setItem(PLACE_KEY, JSON.stringify(p)); } catch {} },
    remember: p => remember({ k: 'artplace', id: p.id, name: p.name, c: p.c, t: Date.now() }),
  })).then(() => { artMap = el.__map || null; }).catch(e => {
    console.error(e);
    el.querySelector('.am-sheet').innerHTML = `<p class="am-empty">${T('The map couldn’t load. Check the connection and open it again.')}</p>`;
  });
}

const notFound = () => `<div class="wrap gut loading"><p>${T('This page doesn\'t exist. <a href="#/">Back to Home</a>')}</p></div>`;
// A link to something this phone doesn't have yet (a first visit: the artists and their shows are still on their way). Until they are in, the page says
// what is opening, by its own name and picture (cards.json, written with the share pages at every publish); "doesn't exist" only once that is known, and
// "couldn't be loaded" when nobody answered. 28.12: a visitor on 4G read "This page doesn't exist" for seconds.
let cards = null;
const opening = (title, image) => `<div class="wrap gut opening" data-opening role="status">${image ? `<img src="${esc(image)}" alt="">` : '<i></i>'}<b dir="auto">${esc(title || '')}</b><span>${T('Opening…')}</span></div>`;
function missing(dir, slug) {
  if (communityState === 'live') return notFound();
  if (communityState === 'failed') return `<div class="wrap gut loading" data-failed><p>${T('The content couldn\'t be loaded. Refresh to try again.')}</p></div>`;
  if (communityState === 'kept' && D) freshCommunity(D, true);
  (cards || (cards = fetch('cards.json').then(r => r.ok ? r.json() : {}).catch(() => ({})))).then(l => {
    const c = (l[dir] || {})[decodeURIComponent(slug)], el = document.querySelector('[data-opening]'); if (!c || !el || el.querySelector('b').textContent) return;
    el.querySelector('b').textContent = c[0]; if (c[1]) { const i = new Image(); i.alt = ''; i.onload = () => { const was = el.querySelector('i'); if (was) was.replaceWith(i); }; i.src = c[1]; } });
  return opening();
}

// --- router ----------------------------------------------------------------
const routes = [
  [/^#?\/?$/, () => home(), 'home'],
  [/^#\/search$/, () => search(), 'search'],
  [/^#\/artists$/, () => artistsPage(), 'artists'],
  [/^#\/shows$/, () => showsPage(), 'shows'],
  [/^#\/(map|places)$/, () => mapPage(), 'map'],
  [/^#\/map\/place\/([^/]+)$/, m => mapPage(decodeURIComponent(m[1])), 'map'],
  [/^#\/map\/([^/]+)$/, m => mapPage(m[1]), 'map'],
  [/^#\/place\/([^/]+)$/, m => placePage(m[1]), 'map'],
  [/^#\/artist\/([^/]+)$/, m => artistPage(m[1]), 'artists'],
  [/^#\/artist\/([^/]+)\/about$/, m => aboutOf(m[1]), 'artists'],
  [/^#\/artist\/([^/]+)\/works\/?$/, m => { const a = M.artists.find(x => x.slug === m[1]); return a ? allWorks(null, a) : missing('by', m[1]); }],
  [/^#\/artist\/([^/]+)\/works\/([^/]+)$/, m => { const a = M.artists.find(x => x.slug === m[1]); return a ? allWorks(decodeURIComponent(m[2]), a) : missing('by', m[1]); }],
  [/^#\/works\/?$/, () => allWorks()],
  [/^#\/works\/([^/]+)$/, m => allWorks(decodeURIComponent(m[1]))],
  [/^#\/work\/([^/]+)$/, m => work(m[1])],
  [/^#\/exhibition\/([^/]+)$/, m => exhibition(m[1])],
  [/^#\/exhibition\/([^/]+)\/space$/, m => exhibition(m[1])],
  [/^#\/museum$/, () => `<div class="wrap gut loading"><p>${T('Opening the museum…')}</p></div>`, 'shows'],
  [/^#\/object\/([^/]+)$/, m => object(m[1])],
  [/^#\/about$/, () => about()],
];

// who is signed in on this phone (auth.js keeps it; read here at once, without loading the sign-in code)
function signedIn() {
  try { const pv = JSON.parse(sessionStorage.getItem('os-preview')); if (pv) return pv.user && pv.user.id ? pv.user : null; } catch {}
  try { const u = JSON.parse(localStorage.getItem('os-user')); return u && u.id ? u : null; } catch { return null; }
}
// the control room's preview (auth.js): a bar on every screen while it lasts, in Hebrew (only the owners use it)
function previewBar() {
  let on = null; try { on = JSON.parse(sessionStorage.getItem('os-preview')); } catch {}
  let bar = document.getElementById('pvBar');
  if (!on) { if (bar) bar.remove(); document.body.classList.remove('previewing'); return; }
  if (!bar) {
    bar = document.createElement('div'); bar.id = 'pvBar'; bar.className = 'pv-bar'; bar.dir = 'rtl'; bar.lang = 'he';
    bar.innerHTML = `<span>תצוגה מקדימה, ${on.as === 'artist' ? 'כאמן חדש' : 'כמבקר חדש'}: שום דבר לא נשלח ולא נשמר</span><button type="button">יציאה</button>`;
    bar.querySelector('button').onclick = () => { try { sessionStorage.removeItem('os-preview'); sessionStorage.removeItem('os-pending'); } catch {} location.hash = '#/admin'; };
    document.body.append(bar);
  }
  document.body.classList.add('previewing');
}

// --- a page before it's live: its artist, or the people who run Open Studio, see it exactly as visitors will -----------
// #/preview/me (the artist's own) or #/preview/<id> (an admin): the page is read with the viewer's own sign-in (the
// database lets an artist read their own and an admin any), joined to the app's content, and shown with a bar
const REVIEW = 'os-review';
const reviewing = () => { try { return JSON.parse(sessionStorage.getItem(REVIEW)); } catch { return null; } };
async function loadReview(id) {
  const { client } = await import('./auth.js'); const c = await client();
  const { data: { session } } = await c.auth.getSession();
  if (!session) return null;
  const uid = id === 'me' ? session.user.id : id;
  const [{ data: a }, { data: works }, { data: admin }] = await Promise.all([c.from('artists').select('*').eq('id', uid).maybeSingle(),
    c.from('works').select('*').eq('artist_id', uid).order('position'), c.rpc('is_admin')]);
  if (!a) return null;
  // (a page shown before: taken out, so the fresh one replaces it)
  M.artists = M.artists.filter(x => x.uid !== uid); M.works = M.works.filter(w => !(w.artist && w.artist.uid === uid));
  M.exhibitions = M.exhibitions.filter(e => !(e.artist && e.artist.uid === uid));
  const seen = new Set([...M.artists.map(x => x.slug), ...M.works.map(w => w.slug), ...M.exhibitions.map(e => e.slug)]);
  const uniq = base => { let s = base, i = 2; while (seen.has(s)) s = `${base}-${i++}`; seen.add(s); return s; };
  addCommunity(M, { artists: [a], works: works || [], shows: [] }, uniq, seen);
  const x = M.artists.find(y => y.uid === uid);
  const r = { uid, slug: x.slug, name: a.name, status: a.status, note: a.note || '', own: uid === session.user.id, admin: admin === true };
  try { sessionStorage.setItem(REVIEW, JSON.stringify(r)); } catch {}
  return r;
}
function reviewBar() {
  const r = reviewing(); let bar = document.getElementById('rvBar');
  if (!r) { if (bar) bar.remove(); document.body.classList.remove('reviewing'); return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'rvBar'; document.body.append(bar); }
  const close = '<button type="button" data-rv="close">×</button>';
  if (r.admin && !r.own) {
    bar.className = 'rv-bar'; bar.dir = 'rtl'; bar.lang = 'he';
    bar.innerHTML = `<span>בדיקת העמוד של <b>${esc(r.name)}</b>, כמו שמבקרים יראו אותו</span><span class="rv-b"><a href="#/admin">לאשר או לבקש שינויים</a>${close}</span>`;
  } else {
    bar.className = 'rv-bar'; if (!isHe) { bar.dir = 'ltr'; bar.lang = 'en'; } else { bar.dir = 'rtl'; bar.lang = 'he'; }
    const what = r.status === 'approved' ? T('Your page, live') : r.status === 'pending' ? T('Your page, as visitors will see it. Sent for review.') : T('Your page, as visitors will see it once approved.');
    bar.innerHTML = `<span>${what}</span><span class="rv-b"><a href="#/studio">${T('Edit in your studio')}</a>${close}</span>`;
  }
  bar.querySelector('[data-rv=close]').onclick = () => { try { sessionStorage.removeItem(REVIEW); } catch {} location.hash = r.admin && !r.own ? '#/admin' : '#/studio'; };
  document.body.classList.add('reviewing');
}

// the artist's own page while they edit it (artist.js): their studio joined to the app's content as a visitor will see it
function ownPage(S) {
  const uid = S.uid || 'local-artist', a = S.artist;
  M.artists = M.artists.filter(x => x.uid !== uid); M.works = M.works.filter(w => !(w.artist && w.artist.uid === uid));
  M.exhibitions = M.exhibitions.filter(e => !(e.artist && e.artist.uid === uid));
  const seen = new Set([...M.artists.map(x => x.slug), ...M.works.map(w => w.slug), ...M.exhibitions.map(e => e.slug)]);
  const uniq = base => { let s = base, i = 2; while (seen.has(s)) s = `${base}-${i++}`; seen.add(s); return s; };
  const row = { id: uid, slug: S.slug || slugify(a.name) || 'artist', name: a.name, discipline: a.discipline, city: a.city, photo: a.photo, hero: a.hero, hero_pos: a.heroPos, statement: a.statement, bio: a.bio, link: a.link,
    instagram: a.instagram, works_view: a.worksView || null, cv: a.cv || [], exhibitions: (S.exhibitions || []).map(e => ({ ...e, photos: (e.photos || []).length ? e.photos : e.cover ? [{ src: e.cover }] : [] })) };
  addCommunity(M, { artists: [row], works: S.works.map(w => ({ ...w, artist_id: uid, ...(w.modelPath ? { model_path: w.modelPath, model_poster: w.modelPoster || '', model_status: w.modelStatus || 'done' } : {}) })), shows: [] }, uniq, seen);      // (the studio keeps a model as modelPath: the page reads model_path)
  return M.artists.find(x => x.uid === uid);
}
const STUDIO_TOOLS = { ownPage, artistPage: a => artistPage(a.slug), about: a => aboutOf(a.slug), wire: () => wire(), im, curly: s => curly(s) };

let prevHash = null, lastHash = null;
// where each artist's page and list of works was left (noted as a link on it is tapped)
const SPOT = /^#\/artist\/[^/]+$|^#\/(artist\/[^/]+\/)?works(\/|$)/, spots = {};
document.addEventListener('click', e => {
  const j = e.target.closest && e.target.closest('[data-jump]'), to = j && document.querySelector(`.wk-sec[data-kind="${j.dataset.jump}"]`);
  if (to) { to.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth' }); const h = to.querySelector('h2'); h.tabIndex = -1; h.focus({ preventScroll: true }); return; }
  const l = e.target.closest && e.target.closest('a[href^="#/"]'); if (!l) return;
  if (l.matches('[data-swap]')) { e.preventDefault(); if (!l.hasAttribute('aria-current')) location.replace(l.getAttribute('href')); return; }      // (by year / by medium: one page, so Back leaves it at once)
  if (SPOT.test(location.hash)) spots[location.hash] = scrollY;
}, true);
function render() {
  const hash = location.hash || '#/';
  const rv = hash.match(/^#\/preview\/([^/]+)$/);
  const px = hash.match(/^#\/exhibition\/([^/]+)$/), pe = px && exhibitionOf(decodeURIComponent(px[1]));
  if (tourOnly(pe)) { location.replace(exHref(pe)); return; }      // (a shared link to the old page of an artist's virtual exhibition: straight into the tour)
  // an artist's virtual exhibition has NO page: its tour opens over whatever is on screen (a bare veil, never the exhibition page, while the room is made)
  const sx = hash.match(/^#\/exhibition\/([^/]+)\/space$/), se = sx && exhibitionOf(decodeURIComponent(sx[1]));
  if (tourOnly(se) && se.space) {
    if (openSpaceView) { openSpaceView.close(); openSpaceView = null; }
    if (artMap) { artMap.remove(); artMap = null; }
    if (!app.firstElementChild) app.innerHTML = '<div class="wrap gut"></div>';      // (opened from a link: an empty page behind the tour, so leaving it has somewhere to go)
    const v = document.createElement('div'); v.id = 'tour-veil';
    v.style.cssText = 'position:fixed;inset:0;z-index:60;display:grid;place-items:center;background:var(--wall,#EFE9DD);color:var(--ink,#1B1A17)';
    v.innerHTML = opening(se.virtual.title, src(se.images[0] || '')).replace(' data-opening', ''); document.body.appendChild(v);      // (the show's own name and picture, until its room stands)
    rememberHash(hash); enterSpace(sx[1]); return;
  }
  if (rv && rv[1] === 'me') { location.replace('#/studio'); return; }       // (an artist's own page is their studio)
  if (rv) {
    app.innerHTML = `<div class="wrap gut loading"><p>${T('Opening the page…')}</p></div>`;
    loadReview(rv[1]).then(r => r ? location.replace(`#/artist/${r.slug}`) : (app.innerHTML = `<div class="wrap gut"><p class="m">${T('This page can’t be opened here. Sign in first.')}</p></div>`));
    return;
  }
  // a page in review, after a reload: read again before it's shown
  const r0 = reviewing();
  if (r0 && !M.artists.some(x => x.uid === r0.uid)) { loadReview(r0.own ? 'me' : r0.uid).then(() => render()); return; }
  reviewBar();
  previewBar();
  const spotOf = SPOT.test(hash) && lastHash !== hash && /^#\/(work|object)\/|\/works(\/|$)/.test(lastHash || '') ? spots[hash] : 0;      // (back from a work, or from All works: the list stands where it was left)
  if (hash !== lastHash) { prevHash = lastHash; lastHash = hash; }
  document.querySelectorAll('.log-view').forEach(v => v.remove());       // (a studio log open over the page closes with it)
  // the way in: signing up or in, and who you are here (auth.js), full screen, without the bar and tabs
  if (hash.startsWith('#/welcome') || hash.startsWith('#/account')) {
    if (openSpaceView) { openSpaceView.close(); openSpaceView = null; }
    if (artMap) { artMap.remove(); artMap = null; }
    document.querySelector('.bar').hidden = true; document.querySelector('.tabs').hidden = true; document.body.classList.remove('has-tabs');
    document.body.dataset.look = 'welcome';
    const go = (h, same) => { if (same || h === location.hash) render(); else location.hash = h; };
    import('./auth.js').then(m => m.screen(hash, app, go)).then(() => window.scrollTo(0, 0))
      .catch(e => { console.error(e); app.innerHTML = `<div class="wrap gut loading"><p>${T('Signing in couldn’t load. Check the connection and try again.')}</p></div>`; });
    return;
  }
  // the app is for people with an account; a link someone shared (a show, an artist, a work, a place, the museum: owner 8.12) opens for anyone,
  // and so do the inspection and the checks (?inspect, ?guest)
  const shared = /^#\/(exhibition|artist|work|map\/place|place|object|studio|museum)\b/.test(hash) || /[?&](inspect|guest)(=|&|$)/.test(location.search);
  if (!shared) {
    const me = signedIn();
    if (!me) { location.replace('#/welcome'); return; }
    if (me.details === false) { location.replace('#/welcome/details'); return; }
    if (!me.role) { location.replace(me.intro ? '#/welcome/role' : '#/welcome/intro'); return; }
    // (an artist sees the same app as everyone; their studio is a tap away, from their account)
  }
  // where people edit (the studio, the control room): always the light, high-contrast look, whatever the phone's setting
  document.documentElement.classList.toggle('lite', hash.startsWith('#/admin') || hash.startsWith('#/studio'));
  // the control room, for the people who run Open Studio (admin.js; the database decides who may)
  if (hash.startsWith('#/admin')) {
    if (openSpaceView) { openSpaceView.close(); openSpaceView = null; }
    document.querySelector('.bar').hidden = true; document.querySelector('.tabs').hidden = true; document.body.classList.remove('has-tabs');
    delete document.body.dataset.look;
    const go = (h, same) => { if (same || h === location.hash) render(); else location.hash = h; };
    import('./admin.js').then(m => m.admin(hash, app, go, M)).catch(e => { console.error(e); app.innerHTML = '<div class="wrap gut loading"><p>The control room couldn’t load.</p></div>'; });
    return;
  }
  // the artist's side: its own screens, without the visitors' bar and tabs
  if (hash.startsWith('#/studio')) {
    if (openSpaceView) { openSpaceView.close(); openSpaceView = null; }
    document.querySelector('.bar').hidden = true; document.querySelector('.tabs').hidden = true; document.body.classList.remove('has-tabs');
    const go = (h, same) => { if (same || h === location.hash) render(); else location.hash = h; };
    (window.__studio || import('./artist.js').then(m => m.studio)).then(f => { window.__studio = Promise.resolve(f); const again = app.firstElementChild && app.firstElementChild.dataset.at === hash; f(hash, app, go, M, STUDIO_TOOLS); if (!again) window.scrollTo(0, 0); });      // (the same screen drawn again never jumps to the top)
    return;
  }
  let html = notFound(), tab = null;
  for (const [re, view, t] of routes) { const m = hash.match(re); if (m) { html = view(m); tab = t || null; break; } }
  const top = tab === 'home' || tab === 'search' || tab === 'shows' || tab === 'map' || hash === '#/artists';
  // the shows on now have the look of an opening night; the map, of walls in daylight
  const ex = hash.match(/^#\/exhibition\/([^/]+)$/), exOn = ex && M.exhibitions.find(e => e.slug === ex[1]);
  const look = tab === 'shows' || (exOn && status(exOn) !== 'past') ? 'night' : tab === 'map' ? 'atlas' : '';
  if (look) document.body.dataset.look = look; else delete document.body.dataset.look;
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.content = look === 'night' ? '#0E0E10' : look === 'atlas' ? '#F3EEE5' : m.media.includes('dark') ? '#171613' : '#EFE9DD'; });
  document.querySelector('.bar').hidden = top;
  if (!top) document.querySelector('.bar .wrap').innerHTML = `<button type="button" class="back" id="backBtn" style="border:0;background:none;cursor:pointer;padding:0"><span aria-hidden="true">${arrow.back}</span> ${T('Back')}</button><a class="brand" href="#/" aria-label="${T('Open Studio, home')}">${LOGO}</a>`;
  const tabs = document.querySelector('.tabs');
  tabs.hidden = false; document.body.classList.add('has-tabs');
  tabs.querySelectorAll('a').forEach(a => { if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (openSpaceView) { openSpaceView.close(); openSpaceView = null; }
  if (artMap) { artMap.remove(); artMap = null; }           // (a WebGL map gives its context back when left)
  app.innerHTML = html;
  // Hebrew (stage 2, 15.12): every screen speaks Hebrew; the page reads from the right (<html dir>), names and titles keep their own direction (dir=auto, <bdi>)
  if (isHe) { app.removeAttribute('dir'); app.removeAttribute('lang'); }
  rememberHash(hash);
  // each page its own title (the tab, history and a shared link say where it goes)
  const h = app.querySelector('h1, h2'), name = h && h.textContent.replace(/\s+/g, ' ').trim();
  document.title = name && tab !== 'home' ? `${name} · Open Studio` : 'Open Studio';
  window.scrollTo({ top: spotOf || 0, behavior: 'instant' }); if (spotOf) { const at = location.hash; setTimeout(() => { if (location.hash === at && Math.abs(scrollY - spotOf) < 400) window.scrollTo({ top: spotOf, behavior: 'instant' }); }, 350); }      // (once more when the cover has its height)
  wire();
  tourHook(hash);
  const sm = hash.match(/^#\/exhibition\/([^/]+)\/space$/);
  if (sm) enterSpace(sm[1]);
  else if (hash === '#/museum') enterStreet().catch(e => { museumPoster.drop(); throw e; });
  if (hash !== '#/museum') museumPoster.drop();
}

// the 3D room opens over the exhibition page; leaving it returns to the page
let openSpaceView = null, entering = 0;      // (entering: a room is being made: news of the shows must not start it again)
async function enterSpace(slug) {
  const e = exhibitionOf(slug), veil = () => { const v = document.getElementById('tour-veil'); if (v) v.remove(); };
  if (!e || !e.space) return veil();
  entering++; try { await enterSpace2(slug, e); } finally { entering--; veil(); }
}
async function enterSpace2(slug, e) {
  const here = location.hash;
  const openSpace = window.__openSpace || (await import('./space/space.js')).openSpace;
  // a virtual room is drawn here, around the show's works, before it opens
  let spec = e.space, made = null;
  if (e.space.virtual) {
    await freshShow(e);
    const bk = await (await import('./space/baked.js')).bakedSpec({ ...e.space.virtual, id: e.virtual && e.virtual.id }, e.works || [], src);      // (a bake opens only for a show it carries whole, every work at its true size: what the artist hung and saw is what every visitor gets; ?synth: the drawn room)
    if (bk) spec = bk; else { made = await (await import('./space/synth.js')).buildRoom({ ...e.space.virtual, works: e.works }, src); spec = made.spec; }
  }
  openSpaceView = await openSpace({
    spec, works: e.space.virtual ? e.works : M.works, src,
    // leaving the space goes back to where it was entered from, without leaving the space in the history
    onClose: () => {
      openSpaceView = null;
      if (made) made.revoke();
      const page = `#/exhibition/${slug}`;
      if (tourOnly(e)) { if (prevHash && prevHash !== location.hash) history.back(); else location.replace('#/'); }      // (it has no page to return to)
      else if (prevHash === page || prevHash === '#/') history.back(); else location.replace(page);
    },
    onOpenWork: w => { location.hash = `#/work/${w.slug}`; },
  });
  window.__spaceView = openSpaceView;
  if (location.hash !== here) { openSpaceView.close(); openSpaceView = null; if (made) made.revoke(); }      // (the visitor went back while the room was being made)
}

// the museum street (space/synth.js buildStreet): one long walk indoors, a room off it for each virtual or online show, each with a
// threshold in the colour its works suggest (data/virtual.json streetColours, else sampled here) unless the curator chose another (museum_colours)
// an artist's exhibition is asked for again as it is entered: the phone's last copy of the list may be older than the hang (walls, plinths)
async function freshShow(e) {
  const x = e.virtual; if (!x || !x.id) return;
  try {
    const r = await fetch(`${DB}virtual_shows?id=eq.${x.id}&select=title,room,paint,centre,text,works,plinths`, { headers: { apikey: DB_KEY }, signal: AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined });
    const [v] = r.ok ? await r.json() : []; if (!v) return;
    const works = (v.works || []).map(w => M.works.find(k => k.id === w.id)).filter(Boolean);
    const sv = e.space.virtual; Object.assign(sv, { title: v.title, room: v.room, paint: v.paint, centre: v.centre, text: v.text || '', ...hangOf(v) });
    if (works.length) e.works = works;
  } catch (er) { console.warn('freshShow', er); }
}
const streetShows = () => M.exhibitions.filter(e => (e.virtual || e.kind === 'online') && (e.works || []).length >= 3).slice(0, 8);     // (the same rule as synth.streetShows)
// the museum's history sections (studio/museum-agents/): data/museum/sections.json, each with its credits file; any failure and the museum is built without it
async function loadSections() {
  try {
    const j = await (await fetch('data/museum/sections.json', { cache: 'no-cache' })).json();
    return await Promise.all((j.sections || []).filter(s => !s.hidden).map(async s => {
      const list = await (await fetch(s.folder + '/credits.json', { cache: 'no-cache' })).json(), credits = {};
      for (const c of list) credits[c.slug] = { ...c, image: `${s.folder}/works/${c.slug}.jpg`, thumb: `${s.folder}/works/${c.slug}-s.jpg`, ...(c.xl !== false ? { full: `${s.folder}/works/${c.slug}-xl.jpg` } : {}) };      // (full: a 2400 px scan, for the viewer's sharpest tier)
      return { ...s, credits };
    }));
  } catch (e) { return []; }
}
// the museum's poster (index.html, first frame 22.12): its line moves at each real step of the build, toward where that step ends
//   (a long transition on the compositor, so it keeps moving while the main thread builds); the first live frame crossfades it away
const museumPoster = {
  to(p, ms = 1200) { const i = document.querySelector('.mu-poster .mu-bar i'); if (i) { i.style.transitionDuration = ms + 'ms'; i.style.transform = `scaleX(${p})`; } },
  done() { const e = document.querySelector('.mu-poster'); if (!e) return; this.to(1, 250); requestAnimationFrame(() => requestAnimationFrame(() => { e.classList.add('out'); setTimeout(() => e.remove(), 800); })); },
  drop() { const e = document.querySelector('.mu-poster'); if (e) e.remove(); },
};
async function enterStreet() {
  museumPoster.to(0.22, 4000);                                    // (the museum's data and code)
  // (8 s, not 3: on a cold phone these few bytes queue behind the app's first downloads, and a plan given up on built the museum from the base plan, not the Desk's, 23.12)
  const get = t => fetch(DB + t, { headers: { apikey: DB_KEY }, cache: 'no-store', signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined }).then(r => r.ok ? r.json() : []);
  const qs = new URLSearchParams(location.search);
  // every request the museum needs before its first frame starts now, together (a cold 4G phone paid a round trip for each, one after another): the Desk's slots (asked for afresh: the database lets through only live ones inside their dates), colours, the plan (asked ONCE) and the history sections
  const pSlots = liveSlots(), pColours = get('museum_colours?select=slug,colour').catch(() => []),
    pPlan = get('museum_plan?select=plan&key=eq.main').then(r => (r[0] && r[0].plan) || null).catch(() => null),
    pSections = qs.has('street') || qs.has('hall') ? Promise.resolve([]) : loadSections(),
    pPublic = fetch('data/museum/public/works.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : { works: [] }).then(j => j.works || []).catch(() => []);      // (the public works standing in the hall: scans at real size, studio/tools/artwork3d)
  const synth = await import('./space/synth.js');
  const openSpace = window.__openSpace || (await import('./space/space.js')).openSpace;
  museumPoster.to(0.55, 14000);                                   // (the halls, the houses and their walls drawn)
  const slots = await pSlots;
  // the Desk's houses name the artists' shows (Nana's) and obey what the owner hid (app_hidden): both come with the community data, which a first visit
  //   doesn't have yet and a returning phone has only as it was last time. Wait for the fresh answer (a few kB, asked since the app opened), at most 8 s,
  //   or the museum hangs whatever had arrived by then: a cold phone lost Nana's house and showed the two hidden ones (23.12)
  if (communityFresh) await Promise.race([communityFresh, new Promise(r => setTimeout(r, 8000))]);
  const shows = synth.streetShows(M), thumb = w => w.thumb || M.thumbs[w.image] || w.image;
  const set = (M.virtualColours || {}), over = {};
  for (const r of await pColours) over[r.slug] = r.colour;
  let rooms;
  if (slots.length) {
    rooms = (await Promise.all(slots.map(async s => {
      const c = s.content, e = s.app_slug && slotShow(s.app_slug, shows);
      if (!c && !e) return null;
      const ws = c ? (c.works || []) : e.works, slug = e ? e.slug : 'slot-' + s.slot;
      return { slug, slot: s.slot, title: c ? c.title : e.title, works: ws, text: c ? c.text : (e && e.text), artists: artistsOf(e), sub: !c && e ? [e.venue, e.dates || e.year].filter(Boolean).join(' · ') : '', original: !c && e && e.space && (e.space.virtual || !shows.includes(e)) ? originalOf(e) : undefined, curator: c && c.curator, plinths: c && c.plinths, objects: c && c.objects, labels: !!c,
        colour: s.colour || over[slug] || set[slug] || await synth.suggestColour(ws.map(thumb), src, synth.slugHue(slug)) };
    }))).filter(Boolean);
  }
  if (!rooms || !rooms.length) rooms = await Promise.all(shows.map(async e => ({
    slug: e.slug, title: e.title, works: e.works, text: e.text, artists: artistsOf(e), sub: [e.venue, e.dates || e.year].filter(Boolean).join(' · '),
    colour: over[e.slug] || set[e.slug] || await synth.suggestColour(e.works.map(thumb), src, synth.slugHue(e.slug)),
  })));
  // (a trial of the museum as a hall with rooms off its four sides, not a street: only with ?hall in the address, until the owner chooses)
  // an artist's own exhibition added to the museum with its original space (a house of the plan with `tour`): its works and text are copied here, a tap on the arch walks into the photographed space
  const plan = await pPlan;
  for (const sp of synth.planOf(plan).spaces) {
    const e = sp.type === 'house' && sp.tour && M.exhibitions.find(x => x.slug === sp.tour && x.space);
    if (!e || rooms.some(r => r.slot === sp.slot)) continue;
    rooms.push({ slug: e.slug, slot: sp.slot, title: e.title, works: e.works, text: e.text, artists: artistsOf(e), sub: [e.venue, e.dates || e.year].filter(Boolean).join(' · '), colour: await synth.suggestColour(e.works.map(thumb), src, synth.slugHue(e.slug)),
      original: originalOf(e) });
  }
  const sections = await pSections, made = await (qs.has('street') ? synth.buildStreet : qs.has('hall') ? synth.buildHall : qs.has('cluster') ? synth.buildCluster : synth.buildSky)(rooms, src, thumb, { sections, plan, publicWorks: await pPublic, lang: isHe ? 'he' : 'en' });   // (the open museum of houses is the museum, 16.11; ?street and ?hall keep the older plans)
  if (location.hash !== '#/museum') return museumPoster.drop();   // (left while it was being built)
  museumPoster.to(0.93, 16000);                                   // (the works hung, the light, the first frame)
  openSpaceView = await openSpace({
    spec: made.spec, works: M.works, src,
    onClose: () => { openSpaceView = null; if (prevHash === '#/shows' || prevHash === '#/') history.back(); else location.replace('#/shows'); },
    onOpenWork: w => { location.hash = `#/work/${w.slug}`; },
    follow: { is: slug => following().includes(slug), set: setFollow },
    onHotspot: h => { if (h.go && h.enter && h.enter.hash) { location.hash = h.enter.hash; return true; } },
  });
  window.__spaceView = openSpaceView;
  museumPoster.done();
}

function wire() {
  document.querySelectorAll('[data-report]').forEach(b => b.onclick = () => import('./auth.js').then(m => m.reportSheet(b.dataset.report, b.dataset.reportLabel, b)).catch(e => console.warn(e)));
  const back = document.getElementById('backBtn');
  if (back) back.onclick = () => { if (history.length > 1) history.back(); else location.hash = '#/'; };
  const q = document.getElementById('q');
  if (q) q.oninput = () => { document.getElementById('results').innerHTML = results(q.value); };
  document.querySelectorAll('[data-seg]').forEach(b => b.onclick = () => {
    document.querySelectorAll('[data-seg]').forEach(x => x.setAttribute('aria-pressed', x === b));
    document.querySelectorAll('[data-pane]').forEach(p => { p.hidden = p.dataset.pane !== b.dataset.seg; });
  });
  document.querySelectorAll('[data-follow]').forEach(b => b.onclick = () => {
    const on = b.getAttribute('aria-pressed') !== 'true'; setFollow(b.dataset.follow, on);
    b.setAttribute('aria-pressed', on); b.textContent = on ? T('Following') : T('Follow'); b.classList.toggle('f', !on); b.classList.toggle('g', on);
  });
  const rerender = () => { const y = scrollY; render(true); scrollTo(0, y); };
  document.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => { showsKind = b.dataset.kind; rerender(); });
  { const nr = document.getElementById('nxReal'); if (nr && showsKind !== 'online') loadArt().then(art => fillRealShows(nr, art)); }
  document.querySelectorAll('[data-day]').forEach(b => b.onclick = () => { showsDay = +b.dataset.day; rerender(); });
  document.querySelectorAll('[data-log]').forEach(b => b.onclick = () => { const [s, i] = b.dataset.log.split(':'); openLog(s, +i); });
  mountPlayers(app);
  const am = document.querySelector('.am');
  if (am) openArtMap(am);
  const hs = app.querySelector('.hs');
  if (hs) mountHome(hs).catch(e => console.error('home:', e));
  app.querySelectorAll('.walkbox').forEach(wireWalk); wireRound(app);     // the artist page's Exhibitions (the same row as Home's Walk in now)
  // a list that opens five more at a time
  document.querySelectorAll('[data-more]').forEach(b => b.onclick = () => {
    const rest = [...b.parentNode.querySelectorAll('[data-more-list] > [hidden]')];
    rest.slice(0, 5).forEach(x => { x.hidden = false; });
    if (rest.length <= 5) b.remove();
  });
  const scaleBtn = document.getElementById('scaleBtn');
  if (scaleBtn) scaleBtn.onclick = () => {
    const box = document.getElementById('scale'), w = M.works.find(x => location.hash.endsWith('/' + x.slug));
    const open = box.hidden;
    if (open && !box.innerHTML) {
      const probe = new Image();
      probe.onload = () => { box.innerHTML = drawScale(w, probe.naturalWidth / probe.naturalHeight); };
      probe.src = src(w.image);
    }
    box.hidden = !open; scaleBtn.setAttribute('aria-expanded', open);
  };
}

// the studio log: an artist's clips and stories, full screen, one after another; each belongs to a work
function openLog(slug, start) {
  const a = M.artists.find(x => x.slug === slug); if (!a) return;
  const posts = M.live.filter(p => p.artist === a).sort((x, y) => y.at - x.at);
  const z = document.createElement('div');
  z.className = 'log-view'; z.setAttribute('role', 'dialog'); z.setAttribute('aria-label', `From ${a.name}'s studio`);
  let i = start, f = 0, timer = null;
  const close = () => { clearTimeout(timer); z.remove(); document.removeEventListener('keydown', onKey); };
  const go = d => {
    const p = posts[i];
    if (p.kind === 'story' && f + d >= 0 && f + d < p.frames.length) { f += d; return show(); }
    i += d; f = 0;
    if (i < 0) { i = 0; return show(); }
    if (i >= posts.length) return close();
    show();
  };
  function show() {
    clearTimeout(timer);
    const p = posts[i];
    z.innerHTML = `<div class="lv-bars">${posts.map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'now' : ''}"><b></b></i>`).join('')}</div>
      <div class="lv-top"><a href="#/artist/${a.slug}">${im(a.portrait, '')}<span><b>${esc(a.name)}</b><span>${T('Studio log')} · ${esc(ago(p.at))}</span></span></a><button type="button" class="x" aria-label="${T('Close')}">×</button></div>
      <div class="lv-media">${p.kind === 'video' ? `<video src="${esc(p.video)}" poster="${esc(p.poster)}" playsinline autoplay muted></video>` : `<img src="${esc(p.frames[f])}" alt="">`}</div>
      <button type="button" class="lv-prev" aria-label="${T('Back')}"></button><button type="button" class="lv-next" aria-label="${T('Next')}"></button>
      <div class="lv-foot"><p>${esc(p.text)}</p>${p.work ? `<a class="lv-work" href="#/work/${p.work.slug}">${im(p.work.image, '', '', '15vw')}<span><b>${esc(p.work.title)}</b><span>${esc([p.work.year, MED(p.work.medium)].filter(Boolean).join(' · '))}</span></span><span aria-hidden="true">${arrow.next}</span></a>` : ''}</div>`;
    const bar = z.querySelector('.lv-bars .now b'), v = z.querySelector('video');
    let started = false;
    const run = ms => { if (started) return; started = true; clearTimeout(timer); bar.style.transition = `width ${ms}ms linear`; requestAnimationFrame(() => { bar.style.width = '100%'; }); timer = setTimeout(() => go(1), ms); };
    // a clip runs its length (if it can't tell, seven seconds); a story's frame, four and a half
    if (v) { v.addEventListener('loadedmetadata', () => run((v.duration || 7) * 1000), { once: true }); v.play().catch(() => {}); timer = setTimeout(() => run(7000), 4000); }
    else run(4500);
    z.querySelector('.x').onclick = close;
    z.querySelector('.lv-prev').onclick = () => go(-1);
    z.querySelector('.lv-next').onclick = () => go(1);
    z.querySelectorAll('a').forEach(l => l.addEventListener('click', close));
  }
  const onKey = e => { if (e.key === 'Escape') close(); if (e.key === (isHe ? 'ArrowLeft' : 'ArrowRight')) go(1); if (e.key === (isHe ? 'ArrowRight' : 'ArrowLeft')) go(-1); };
  document.addEventListener('keydown', onKey);
  document.body.append(z); show();
}

// zoom viewer: tap to switch between fit-to-screen and full size, Escape or × to close
function openZoom(url) {
  const z = document.createElement('div');
  z.className = 'zoom'; z.setAttribute('role', 'dialog'); z.setAttribute('aria-label', T('Zoomed image'));
  z.innerHTML = `<img src="${esc(url)}" alt=""><button type="button" class="x" aria-label="${T('Close')}">×</button>`;
  const close = () => { z.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  z.querySelector('.x').onclick = close;
  z.querySelector('img').onclick = () => z.classList.toggle('full');
  document.addEventListener('keydown', onKey);
  document.body.append(z); z.querySelector('.x').focus();
}
// the photos of a sculpture: which one is in sight, and the way to the next
const wsAt = r => Math.round(Math.abs(r.scrollLeft) / (r.clientWidth || 1));
document.addEventListener('scroll', e => { const r = e.target; if (r.nodeType === 1 && r.matches('[data-ws]')) { const n = r.parentElement.querySelector('[data-wsn]'), t = `${wsAt(r) + 1} / ${r.children.length}`; if (n.textContent !== t) n.textContent = t; } }, true);
document.addEventListener('click', e => { const b = e.target.closest('[data-wsb]'); if (!b) return; const r = b.closest('.ws').querySelector('[data-ws]'), to = r.children[(wsAt(r) + +b.dataset.wsb + r.children.length) % r.children.length]; r.scrollTo({ left: to.offsetLeft - (r.clientWidth - to.offsetWidth) / 2 - r.offsetLeft, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth' }); });
document.addEventListener('click', e => { const t = e.target.closest('[data-zoom]'); if (t) openZoom(t.dataset.zoom); });
// a 3D work (a sculpture, a ceramic): a tap opens it to turn in the hand; the lazy viewer, three.js with it, is read only now
document.addEventListener('click', e => {
  const t = e.target.closest('[data-view3d]'); if (!t) return;
  const w = M.works.find(x => x.slug === t.dataset.view3d); if (!w || !w.model) return;
  e.preventDefault(); e.stopPropagation();
  import('./space/viewer3d.js').then(v => v.openViewer({ title: w.title, model: w.model, poster: w.modelPoster, photo: w.image && src(w.image), h: w.height, w: w.width, d: w.depth })).catch(er => console.warn('3d', er));
}, true);

// A link that arrives with its picture: the share page of a show ('s') or an artist ('by') when one was published for it
// (share_pages.py, at every publish), else the app's own address. Asked for once and kept, so a tap on Share has it at hand.
const LINKS = new Map();
window.shareLink = (dir, slug, hash) => {
  // (which share pages exist is read once from share.json, written with them at every publish: asking for a page that isn't there
  //  would be a failed request on the phone for every show without one)
  const base = location.origin + location.pathname.replace(/[^/]*$/, '');
  if (!LINKS.has('list')) LINKS.set('list', fetch(`${base}share.json`, { signal: AbortSignal.timeout ? AbortSignal.timeout(2500) : undefined }).then(r => r.ok ? r.json() : {}).catch(() => { LINKS.delete('list'); return {}; }));
  return LINKS.get('list').then(l => (l[dir] || []).includes(slug) ? `${base}${dir}/${slug}/` : `${base}#${hash}`);
};
document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-share-show]'); if (!t) return;
  const e = exhibitionOf(t.dataset.shareShow); if (!e) return;
  const url = await window.shareLink('s', e.slug, `/exhibition/${e.slug}`);
  try { if (navigator.share) { await navigator.share({ title: e.title, text: T('{name} on Open Studio', { name: e.title }), url }); return; } } catch (x) { if (x && x.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); t.textContent = T('Link copied'); setTimeout(() => { t.textContent = T('Share'); }, 2000); } catch { prompt(T('Copy the link'), url); }
});

const returning = /[?&](code|token_hash|error_description)=/.test(location.search) ? import('./auth.js').then(m => m.finishReturn()).catch(() => {}) : Promise.resolve();
Promise.all([loadData(), returning]).then(([d]) => { M = buildModel(d); render(); window.addEventListener('hashchange', render); freshCommunity(d); 
  // (the artist's own change shows at once: this phone's copy is no longer fresh from the moment a save starts, and is asked for again when it is in)
  window.addEventListener('studio-saving', () => { try { localStorage.removeItem('os-community-at'); } catch {} }); window.addEventListener('studio-saved', () => freshCommunity(d, true)); window.addEventListener('studio-models', () => freshCommunity(d)); })
  .then(() => {
    // the Improve / Keep note control (auth.js), for a signed-in person; never in an inspection
    const fb = () => { if ((signedIn() || location.hash.startsWith('#/welcome')) && !/[?&]inspect(=|&|$)/.test(location.search)) import('./auth.js').then(m => m.mountFeedback()).catch(() => {}); };
    fb(); window.addEventListener('hashchange', fb);
    if (!signedIn() || /[?&](inspect|guest)(=|&|$)/.test(location.search)) return;
    import('./auth.js').then(m => m.refresh()).then(next => {
      if (next && next !== '#/' && !location.hash.startsWith('#/welcome') && !/^#\/(exhibition|artist|work|map\/place|place|object|studio)\b/.test(location.hash)) location.replace(next);
    }).catch(() => {});
  })
  .catch(() => { app.innerHTML = `<div class="wrap gut loading"><p>${T('The content couldn\'t be loaded. Refresh to try again.')}</p></div>`; });

// Installed on a phone (Add to Home Screen) the app works offline and picks up every update on the next open
if ('serviceWorker' in navigator && !window.STUDIO_DATA && location.protocol === 'https:') {
  // a new version: look for it whenever the app comes back to the front (an installed app on a phone is
  // resumed, not reloaded), and once it has taken over, show it
  const had = !!navigator.serviceWorker.controller; let reloaded = false;
  navigator.serviceWorker.register('sw.js').then(reg => {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloaded) { reloaded = true; location.reload(); } });
}

// On a phone, offer to put the app on the home screen: Android installs on a tap; iPhone needs Share → Add to Home Screen
(function offerInstall() {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  let seen = false; try { seen = localStorage.getItem('os-install-dismissed') === '1'; } catch {}
  let framed = true; try { framed = window.top !== window.self; } catch {}      // a tour shown on another website
  if (window.STUDIO_DATA || standalone || seen || framed || !matchMedia('(pointer: coarse)').matches) return;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const inApp = /Instagram|FBAN|FBAV|FB_IAB|WhatsApp|Snapchat|TikTok|Line\/|MicroMessenger|GSA\//.test(navigator.userAgent);      // inside another app's browser: it can't install
  const SHARE = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="${T('Share')}"><path d="M10 12.5V3M6.8 6.2 10 3l3.2 3.2M5.5 8.5H4.8v8.2h10.4V8.5h-.7"/></svg>`;
  let prompt = null;
  const show = () => {
    if (document.querySelector('.install')) return;
    if (document.querySelector('.wl,#oi')) { setTimeout(show, 4000); return; }      // (not over the sign-in buttons: wait until the welcome screen is gone)
    const card = document.createElement('aside');
    card.className = 'install';
    card.innerHTML = `<img src="icons/icon-192.png" alt=""><div><b>${T('Get Open Studio')}</b>${inApp ? T('Open this page in Safari to install.') : ios
      ? '<span class="install-steps">' + T('1. Tap the Share icon {i} at the bottom of Safari.', { i: SHARE }) + '</span><span class="install-steps">' + T('2. Choose “Add to Home Screen”.') + '</span>'
      : T('Install the app on your phone.')}</div>${prompt ? `<button class="btn f" data-install>${T('Install')}</button>` : ''}<button class="x" aria-label="${T('Close')}">×</button>`;
    card.querySelector('.x').onclick = () => { card.remove(); try { localStorage.setItem('os-install-dismissed', '1'); } catch {} };
    const b = card.querySelector('[data-install]');
    if (b) b.onclick = async () => { prompt.prompt(); await prompt.userChoice.catch(() => {}); card.remove(); };
    document.body.appendChild(card);
  };
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; show(); });
  window.addEventListener('appinstalled', () => document.querySelector('.install')?.remove());
  if (ios || inApp) setTimeout(show, 2500);
})();

// --- Real-phone data (24.11): how the 3D spaces run on visitors' own devices ------------------------------------------
// One small record (<1 KB) per visit to a space (a tour, a virtual room or the museum), sent once at its end with
// sendBeacon to public.phone_vitals (studio/supabase/migrations/2026-11-24_phone_vitals.sql); the control room's
// "Phones" panel (admin.js) reads it. No personal data: a random id for the visit, the device class, the screen, timings
// and memory; no account, no full user agent. Kept: every visit of the owner (os-owner, set by the control room) and a
// quarter of the others; never an automated browser unless the address has ?vitals (?vitals=test marks the row a test).
// The viewer (space.js) calls osVitals.frame(renderer) after each frame it draws; the frame times are this script's own
// requestAnimationFrame for the first 20 s after the first frame. A visit still open when the page dies (a phone's
// browser killing the tab for memory) is sent on the next opening, marked crashed.
(() => {
  const SEND = DB + 'rpc/log_phone_vitals?apikey=' + DB_KEY, LIVE = 'os-vit-live', SHARE = 0.25, WINDOW = 20000;
  const qs = new URLSearchParams(location.search), forced = qs.has('vitals'), test = qs.get('vitals') === 'test';
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch {} return null; };
  const own = ls('os-owner') === '1', keep = forced || (!navigator.webdriver && (own || Math.random() < SHARE));
  const post = body => { try { if (navigator.sendBeacon && navigator.sendBeacon(SEND, body)) return; } catch {} try { fetch(SEND, { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }); } catch {} };
  // a visit left open by a page that died: send it now, as a crash
  const was = ls(LIVE); if (was) { ls(LIVE, null); try { const r = JSON.parse(was); r.crash = true; post(JSON.stringify(r)); } catch {} }
  if (!keep) { window.osVitals = { frame() {} }; return; }
  const ua = navigator.userAgent, ios = (ua.match(/OS (\d+)_(\d+)/) || []).slice(1, 3).join('.');
  const dev = /iPhone/.test(ua) ? ['iphone', 'iOS ' + ios] : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? ['ipad', ios ? 'iPadOS ' + ios : 'iPad']
    : /Android/.test(ua) ? ['android', ((ua.match(/Android [\d.]+; ([^;)]+)/) || [])[1] || 'Android').replace(/ Build.*/, '')] : /Mobi/.test(ua) ? ['other', 'mobile']
    : ['desktop', /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux|CrOS/.test(ua) ? 'Linux' : 'desktop'];
  const br = /Edg\//.test(ua) ? 'edge' : /SamsungBrowser/.test(ua) ? 'samsung' : /CriOS|Chrome\//.test(ua) ? 'chrome' : /FxiOS|Firefox\//.test(ua) ? 'firefox' : /Safari\//.test(ua) ? 'safari' : 'other';
  // Android hides the model in its user agent now ("K"): Chrome tells it when asked (the model only, nothing else)
  if (dev[0] === 'android' && navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) navigator.userAgentData.getHighEntropyValues(['model']).then(h => { if (h.model) dev[1] = h.model; }).catch(() => {});
  const spaceOf = h => { if (h === '#/museum') return 'museum'; const m = h.match(/^#\/exhibition\/([^/]+)\/space$/); return m ? 'ex:' + m[1].slice(0, 80) : null; };
  const label = k => { if (!k.startsWith('ex:')) return k; let e = null; try { e = exhibitionOf(decodeURIComponent(k.slice(3))); } catch {} return (e && e.space && e.space.virtual ? 'room:' : 'tour:') + k.slice(3); };      // (a virtual room drawn in the browser, or a photographed tour)
  const seen = new WeakSet(); let cur = null;
  const heap = () => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
  const tex = () => { try { const v = window.__spaceView; return v && v.inspect && v.inspect.memory ? v.inspect.memory() : null; } catch { return null; } };
  const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1); };
  const record = (r = cur) => JSON.stringify({ id: r.id, space: label(r.space), dev: dev[0], model: dev[1], br, sw: screen.width, sh: screen.height, dpr: +devicePixelRatio.toFixed(2),
    ff: r.ff, med: q(r.dt, 0.5), p95: q(r.dt, 0.95), worst: r.dt.length ? +Math.max(...r.dt).toFixed(1) : null, n: r.dt.length, heap: r.heap, tex: r.tex,
    lost: r.lost, err: r.err, s: Math.round((performance.now() - r.t0) / 1000), own, test });
  const mark = () => { if (cur && !cur.sent) ls(LIVE, record()); };
  const sample = () => { if (!cur) return; const h = heap(), t = tex(); if (h != null) cur.heap = Math.max(cur.heap || 0, h); if (t != null) cur.tex = Math.max(cur.tex || 0, t); };
  function finish() {
    if (!cur || cur.sent) return;
    if (cur.ff != null && cur.tex == null) sample();
    cur.sent = true; ls(LIVE, null); post(record()); cur = null;
  }
  function begin(space) {
    finish();
    cur = { id: (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)).slice(0, 36), space, t0: performance.now(), ff: null, dt: [], heap: null, tex: null, lost: false, err: 0, sent: false };
    mark();
  }
  // frame times, for the first 20 s after the first frame (a hidden page doesn't count)
  function watch(r) {
    let last = performance.now();
    const tick = now => {
      if (cur !== r || r.sent) return;
      if (document.visibilityState === 'visible') r.dt.push(now - last);
      last = now;
      if (now - r.t0 - r.ff < WINDOW) requestAnimationFrame(tick); else { sample(); mark(); }
    };
    requestAnimationFrame(tick);
  }
  window.osVitals = {
    frame(renderer) {
      if (!cur || cur.ff != null || seen.has(renderer)) return;
      seen.add(renderer);
      const r = cur; r.ff = Math.round(performance.now() - r.t0);
      renderer.domElement.addEventListener('webglcontextlost', () => { r.lost = true; if (cur === r) mark(); });
      mark(); watch(r);
    },
  };
  const route = () => { const s = spaceOf(location.hash); if (s && (!cur || cur.space !== s)) begin(s); else if (!s) finish(); };
  addEventListener('hashchange', route); route();
  addEventListener('error', () => { if (cur) cur.err++; }); addEventListener('unhandledrejection', () => { if (cur) cur.err++; });
  addEventListener('pagehide', finish);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') finish(); });
})();
