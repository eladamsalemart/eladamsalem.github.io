// The artist's studio, kept in Open Studio's database (Supabase) for a real artist's account: their page (artists),
// their works (works, images in the "works" storage bucket, in a folder of their own) and the exhibitions they design
// (virtual_shows). Row-level security lets each artist write only their own; a page is shown to visitors once
// Open Studio approves it. artist.js keeps the same shape of studio (S) for the demo, in the browser.
import { hangOf, withText } from './space/hang-rules.js';
import { client } from './auth.js';
import { t as T } from './i18n/i18n.js';
import { videoOf, isFlat, photosOf } from './work-kinds.js';
import { slugFromName, numbered } from './i18n/translit.js';
import { keepLens } from './space/lens.js';
import { pubUrl } from './space/viewer3d.js';      // (English is the key; Hebrew from i18n/he.js: the messages an artist reads)

const FN = 'https://hlpzqeosdavfuzjgpwhy.supabase.co/functions/v1/import-media';
const DISPATCH = 'https://hlpzqeosdavfuzjgpwhy.supabase.co/functions/v1/sculpture-dispatch';
// A queued 3D job: ask the server to start its build now (fire and forget: if it fails the build still starts by itself within minutes).
function startBuild(c, kind = 'sculpture') {
  try { c.auth.getSession().then(({ data }) => { const tk = data.session?.access_token; if (tk) return fetch(DISPATCH, { method: 'POST', headers: { Authorization: `Bearer ${tk}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ kind }), keepalive: true }); }).catch(() => {}); } catch { /* never breaks the upload */ }
}

export async function session() {
  const c = await client();
  const { data } = await c.auth.getSession();
  return data.session ? { c, user: data.session.user, token: data.session.access_token } : null;
}

const rowToWork = r => ({ id: r.id, title: r.title, year: r.year || '', medium: r.medium || '', width: r.width ?? '', height: r.height ?? '', depth: r.depth ?? '', kind: r.kind || 'work', category: r.category || '', modelPath: r.model_path || '', modelPoster: r.model_poster || '', modelStatus: r.model_status || '', modelNote: '', modelOk: 'model_ok_at' in r ? r.model_ok_at || '' : null, video: r.video || null, ...(r.photos && r.photos.length ? { photos: photosOf(r) } : {}), placement: r.placement || null, frame: r.frame || null,
  image: r.image, thumb: r.thumb || r.image, source: r.source || '', createdAt: r.created_at || '', framed: 'no', check: { W: 2000, H: 2000, long: 2000, mean: 120, clipped: 0, sharp: 0.5, backdrop: false } });
const rowToShow = r => ({ id: r.id, title: r.title, room: r.room, paint: r.paint || '', centre: r.centre, text: r.text || '', status: r.status, note: r.note || '', slug: r.slug, onview: !!r.on_view, ord: r.art_ord ?? null,
  works: (r.works || []).map(w => w.id), ...hangOf(r) });

// a past exhibition as the studio edits it (kept in artists.exhibitions)
// (everything it carries is kept: the tour's material, note and dates once fell out here, and the next save wrote the exhibition back without them, 27.12)
const exhibitionOf = e => ({ ...e, id: e.id || crypto.randomUUID(), title: e.title || '', venue: e.venue || '', city: e.city || '', year: e.year || '', dates: e.dates || '',
  curator: e.curator || '', text: e.text || '', works: e.works || [], photos: (e.photos || []).map(p => typeof p === 'string' ? { src: p } : p), video: e.video || '',
  space: e.space || {}, tour: e.tour || 'none', cover: e.cover || '' });

// the studio as the database has it, or null when this account has no page yet
export async function load() {
  const s = await session(); if (!s) return null;
  const { c, user } = s;
  const { data: a } = await c.from('artists').select('*').eq('id', user.id).maybeSingle();
  if (!a) return null;
  // a page that got the bare 'artist' (a name in Hebrew, before 27.12) gets its own address while it was never sent out
  if (a.status === 'draft' && !a.approved_at && /^artist(-\d+)?$/.test(a.slug)) {
    const base = slugFromName(a.name);
    for (let i = 1; base !== 'artist' && i < 20; i++) {
      const slug = i === 1 ? base : numbered(base, i);
      const { error } = await c.from('artists').update({ slug }).eq('id', user.id);
      if (!error) { a.slug = slug; break; }
      if (!/duplicate|unique/i.test(error.message)) break;
    }
  }
  const [{ data: works }, { data: shows }] = await Promise.all([
    c.from('works').select('*').eq('artist_id', user.id).order('position'),
    c.from('virtual_shows').select('*').eq('owner_id', user.id).eq('kind', 'artist').order('created_at', { ascending: false }),
  ]);
  const S = { cloud: true, status: a.status, note: a.note || '', slug: a.slug, approvedAt: a.approved_at || null,
    artist: { name: a.name, discipline: a.discipline || '', city: a.city || '', photo: a.photo || '', hero: a.hero || '', heroPos: a.hero_pos || '', statement: a.statement || '', bio: a.bio || '', link: a.link || '', instagram: a.instagram || '', cover: '', cv: a.cv || [], worksView: a.works_view || null },
    works: (works || []).map(rowToWork), exhibitions: (a.exhibitions || []).map(exhibitionOf), virtual: (shows || []).map(rowToShow) };
  last = JSON.stringify(S);
  return S;
}
let last = '';

// a new artist's page: their name, from the account; waiting for Open Studio's approval
export async function create(fields) {
  const { c, user } = await session();
  const base = slugFromName(fields.name);
  let slug = base;
  for (let i = 2; i < 50; i++) {
    const { error } = await c.from('artists').insert({ id: user.id, slug, name: fields.name, discipline: fields.discipline || null, city: fields.city || null, country: fields.country || null, instagram: fields.instagram || null, link: fields.link || null });
    if (!error) return load();
    if (!/duplicate|unique/i.test(error.message) || /artists_pkey/.test(error.message)) throw error;
    slug = numbered(base, i);
  }
  throw new Error(T('No free address for this name'));
}

// the artist's own address, chosen by them while the page isn't approved (the database keeps it fixed after)
export async function setSlug(slug) {
  const { c, user } = await session();
  const { data, error } = await c.from('artists').update({ slug }).eq('id', user.id).select('slug').single();
  if (error) throw new Error(/duplicate|unique/i.test(error.message) ? T('This link is taken. Try another.') : T("The link couldn't be changed. Try again."));
  if (data.slug !== slug) throw new Error(T('Your link is fixed now: it is already out.'));
}

// --- images: brought to a sensible size in the browser, then kept in the artist's own folder ------------------------
async function shrink(blob, long, q = 0.88) {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('not an image')); i.src = url; });
    const k = Math.min(1, long / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement('canvas'); cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return { blob: await new Promise(ok => cv.toBlob(ok, 'image/jpeg', q)), w: img.naturalWidth, h: img.naturalHeight };
  } finally { URL.revokeObjectURL(url); }
}
// (a photo the studio already made in two sizes comes as `pair`: sent as it is, not decoded and squeezed again)
export async function upload(blob, pair) {
  const { c, user } = await session();
  const id = crypto.randomUUID(), [full, small] = pair ? [{ blob, w: 0, h: 0 }, { blob: pair }] : await Promise.all([shrink(blob, 2600), shrink(blob, 640, 0.82)]);
  const put = async (b, name) => {
    const path = `${user.id}/${name}`;
    const { error } = await c.storage.from('works').upload(path, b, { contentType: 'image/jpeg', upsert: false, cacheControl: '31536000' });      // (a new picture always gets a new name: phones may keep it for a year)
    if (error) throw error;
    return c.storage.from('works').getPublicUrl(path).data.publicUrl;
  };
  const [image, thumb] = await Promise.all([put(full.blob, `${id}.jpg`), put(small.blob, `${id}-s.jpg`)]);
  return { image, thumb, w: full.w, h: full.h };
}
const isLocal = u => /^(data|blob):/.test(u || '');
const toBlob = async u => (await fetch(u)).blob();

// --- saving: what changed since the last save goes to the database --------------------------------------------------
let saving = Promise.resolve();
// (resolves true when the database has it, false when it doesn't; `saveError` says why)
export let saveError = '';
export function save(S) { window.dispatchEvent(new CustomEvent('studio-saving')); saving = saving.then(() => push(S)).then(() => { saveError = ''; window.dispatchEvent(new CustomEvent('studio-saved', { detail: Date.now() })); return true; }).catch(e => { console.error(e); saveError = e.message; window.dispatchEvent(new CustomEvent('studio-save-failed', { detail: e.message })); return false; }); return saving; }
async function push(S) {
  const { c, user } = await session();
  const was = last ? JSON.parse(last) : { artist: {}, works: [], virtual: [] };
  const a = S.artist;
  // what `last` remembers is what was really written, not S as it stands at the end: a change made while a save was on its way
  // (a third work added as the second was being written) was marked as saved and never sent
  const copy = o => JSON.parse(JSON.stringify(o)), sent = { artist: was.artist, exhibitions: was.exhibitions, works: [], virtual: [] };
  if (JSON.stringify(a) !== JSON.stringify(was.artist)) {
    if (isLocal(a.hero)) { const u = await upload(await toBlob(a.hero)); a.hero = u.image; if (!a.photo || isLocal(a.photo)) a.photo = u.thumb; }
    if (isLocal(a.photo)) a.photo = (await upload(await toBlob(a.photo))).thumb;
    const put = more => c.from('artists').update({ name: a.name, discipline: a.discipline || null, city: a.city || null, statement: a.statement || null, bio: a.bio || null, photo: a.photo || null, hero: a.hero || null, hero_pos: a.heroPos || null, link: a.link || null, instagram: a.instagram || null, cv: a.cv || [], ...more }).eq('id', user.id);
    sent.artist = copy(a);
    let { error } = await put(a.worksView ? { works_view: a.worksView } : {});
    if (error && a.worksView && /works_view/.test(error.message)) ({ error } = await put({}));      // (a database before that column: everything else is saved)
    if (error) throw error;
  }
  // past exhibitions, with their installation photos (a photo chosen on the phone is uploaded first)
  if (JSON.stringify(S.exhibitions || []) !== JSON.stringify(was.exhibitions || [])) {
    for (const ex of S.exhibitions || []) {
      if (!/^[0-9a-f-]{36}$/.test(ex.id || '')) ex.id = crypto.randomUUID();
      for (const ph of ex.photos || []) if (isLocal(ph.src)) ph.src = (await upload(await toBlob(ph.src))).image;
      if (isLocal(ex.cover)) ex.cover = (ex.photos[0] || {}).src || '';
    }
    syncTours(S, was, await readTours(c, user));                                       // (the server may have moved a tour on since this page read it: never written back)
    sent.exhibitions = copy(S.exhibitions || []);
    const { error } = await c.from('artists').update({ exhibitions: sent.exhibitions }).eq('id', user.id);
    if (error) throw error;
  }
  // works: new and changed ones written (images uploaded first), removed ones deleted, the order kept
  const old = new Map(was.works.map(w => [w.id, JSON.stringify(w)])), touched = new Set();      // (touched: works written now; the shows that hang them are written again, so a show never keeps an old copy of a work)
  for (const [i, w] of S.works.entries()) {
    if (!/^[0-9a-f-]{36}$/.test(w.id)) w.id = crypto.randomUUID();
    if (old.get(w.id) === JSON.stringify(w) && i === was.works.findIndex(x => x.id === w.id)) { sent.works.push(JSON.parse(old.get(w.id))); continue; }
    touched.add(w.id);
    if (isLocal(w.image) || isLocal(w.thumb)) {
      const tell = state => window.dispatchEvent(new CustomEvent('studio-upload', { detail: { id: w.id, state } }));
      tell('uploading');
      try {
        const both = isLocal(w.image) && isLocal(w.thumb);
        const up = both ? await upload(await toBlob(w.image), await toBlob(w.thumb)) : await upload(await toBlob(isLocal(w.image) ? w.image : w.thumb));
        Object.assign(w, both ? { image: up.image, thumb: up.thumb } : up);
      } catch (e) { tell('failed'); throw e; }
      tell('done');
    }
    for (const p of w.photos || []) if (isLocal(p.image)) { const up = await upload(await toBlob(p.image), isLocal(p.thumb) ? await toBlob(p.thumb) : undefined); p.image = up.image; p.thumb = up.thumb; }
    const row = { id: w.id, artist_id: user.id, title: w.title || 'Untitled', year: w.year || null, medium: w.medium || null, width: +w.width || null, height: +w.height || null,
      depth: +w.depth || null, image: w.image, thumb: w.thumb || null, source: w.source || null, position: i, kind: w.kind === 'object' ? 'object' : 'work', category: w.category || null };
    // (the model and its status are the pipeline's, or the model's own save below; only a placement the artist set goes with the row, so an account before the 3D columns still saves)
    if (w.placement) row.placement = w.placement;
    { const pw = was.works.find(x => x.id === w.id); if (w.frame || (pw && pw.frame)) row.frame = w.frame || null; }
    { const pw = was.works.find(x => x.id === w.id); if (w.video || (pw && pw.video)) row.video = w.video ? { ...w.video, poster: ownJpg(w.image, user.id) } : null; }      // (its still is the work's picture)
    { const pw = was.works.find(x => x.id === w.id); if ((w.photos && w.photos.length) || (pw && pw.photos && pw.photos.length)) row.photos = await ownPhotos(w, user.id); }
    sent.works.push(copy(w));
    const { error } = await c.from('works').upsert(row);
    if (error) throw error;
  }
  const gone = was.works.filter(w => !S.works.some(x => x.id === w.id)).map(w => w.id);
  if (gone.length) { const { error } = await c.from('works').delete().in('id', gone); if (error) throw error; }
  // exhibitions designed here: the works go with them as they are now (title, image, size), so a show reads alone
  for (const v of S.virtual || []) {
    if (!/^[0-9a-f-]{36}$/.test(v.id)) v.id = crypto.randomUUID();
    const prev = (was.virtual || []).find(x => x.id === v.id);
    if (prev && JSON.stringify(prev) === JSON.stringify(v) && !(v.works || []).some(id => touched.has(id))) { sent.virtual.push(prev); continue; }
    sent.virtual.push(copy(v));
    const works = v.works.map(id => S.works.find(w => w.id === id)).filter(Boolean)
      .map(w => ({ id: w.id, title: w.title, image: w.image, thumb: w.thumb, width: +w.width || null, height: +w.height || null, depth: +w.depth || null, year: w.year, medium: w.medium, category: w.category || '', kind: !isFlat(w) && (w.kind === 'object' || w.modelPath) ? 'object' : 'work',
        ...(videoOf(w) ? { video: videoOf(w) } : {}),
        ...(w.modelPath && !isFlat(w) ? { model: pubUrl(w.modelPath), modelPoster: pubUrl(w.modelPoster || '') } : {}), ...(w.placement ? { placement: w.placement } : {}), ...(w.frame ? { frame: w.frame } : {}),
        ...((v.placements || {})[w.id] || {}) }));
    const row = { id: v.id, owner_id: user.id, kind: 'artist', title: v.title || 'Untitled', room: v.room, paint: v.paint || null,
      centre: +v.centre || 150, text: v.text || null, works, plinths: withText(v), slug: v.slug || null, on_view: !!v.onview, art_ord: v.ord ?? null };
    // (the status goes only when the artist changed it: an old page must never write back "pending" over an approval)
    if (!prev || prev.status !== v.status) row.status = ['published', 'pending', 'changes'].includes(v.status) ? v.status : 'draft';
    const { error } = await c.from('virtual_shows').upsert(row);
    if (error) throw error;
    // (read back: what Home and Shows show is this row, so it must be what the artist made)
    const { data: back } = await c.from('virtual_shows').select('title,room,works,plinths').eq('id', v.id).maybeSingle();
    const hung = list => (list || []).map(w => `${w.id}@${w.wall || ''}:${+w.a || 0}:${+w.y || 0}`).sort().join('|');
    if (!back || back.title !== (v.title || 'Untitled') || (back.room || '') !== (v.room || '') || (back.plinths || []).length !== row.plinths.length || hung(back.works) !== hung(works))
      throw new Error(T('the cloud copy of this exhibition is not the one on your screen'));
  }
  const goneV = (was.virtual || []).filter(v => !(S.virtual || []).some(x => x.id === v.id)).map(v => v.id);
  if (goneV.length) { const { error } = await c.from('virtual_shows').delete().in('id', goneV); if (error) throw error; }
  // (a video that was replaced leaves the storage, now that the new one is written everywhere)
  for (const w of was.works) { const old = w.video && w.video.src, now = S.works.find(x => x.id === w.id); if (old && now && (now.video || {}).src !== old) dropFile(old).catch(() => {}); }
  // (a photo taken out of a sculpture leaves the storage too, once nothing shows it)
  { const now = new Set(S.works.flatMap(w => [w.image, ...(w.photos || []).map(p => p.image)]));
    const out = was.works.filter(w => S.works.some(x => x.id === w.id)).flatMap(w => (w.photos || []).map(p => ownJpg(p.image, user.id))).filter(p => p && !now.has(pubUrl(p)));
    if (out.length) c.storage.from('works').remove(out.flatMap(p => [p, p.replace(/(\.jpe?g)$/i, '-s$1')])).catch(() => {}); }
  last = JSON.stringify({ ...S, ...sent });
}
// the paths of a sculpture's other photos, all in the artist's own folder (the main one that was on another site and gave up its place is brought in first)
async function ownPhotos(w, uid) {
  const out = [];
  for (const p of w.photos || []) { if (!ownJpg(p.image, uid)) { const up = await upload(await fetchImage(p.image)); p.image = up.image; p.thumb = up.thumb; } out.push(ownJpg(p.image, uid)); }
  return out.slice(0, 11);
}

// the real status of each exhibition (the owner approves it while the artist's page is open), without touching anything else
// Where an exhibition's tour stands is written by the server while it builds: unless the artist changed it here, the database's word wins.
const TOUR = ['tour', 'tourNote', 'tourTried', 'tourBuilt', 'space'];
const readTours = async (c, user) => ((await c.from('artists').select('exhibitions').eq('id', user.id).maybeSingle()).data || {}).exhibitions || [];
function syncTours(S, was, there) {                // (in one step: a save may finish while the database is being read)
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  for (const ex of S.exhibitions || []) {
    const now = there.find(e => e.id === ex.id), old = ((was || {}).exhibitions || []).find(e => e.id === ex.id);
    if (!now || !old || !same(ex.tour, old.tour)) continue;                 // (asked for just now, here)
    for (const k of TOUR) if (same(ex[k], old[k]) && !same(ex[k], now[k])) { if (now[k] === undefined) { delete ex[k]; delete old[k]; } else { ex[k] = now[k]; old[k] = JSON.parse(JSON.stringify(now[k])); } }
  }
}
export async function syncStatus(S) {
  const s = await session(); if (!s) return;
  const { data } = await s.c.from('virtual_shows').select('id,status,note').eq('owner_id', s.user.id).eq('kind', 'artist');
  const there = await readTours(s.c, s.user).catch(() => []);
  const by = new Map((data || []).map(r => [r.id, r])), was = last ? JSON.parse(last) : null;
  for (const v of S.virtual || []) {
    const r = by.get(v.id); if (!r) continue;
    v.status = r.status; v.note = r.note || '';
    const p = was && (was.virtual || []).find(x => x.id === v.id); if (p) { p.status = r.status; p.note = r.note || ''; }
  }
  if (was) syncTours(S, was, there);
  if (was) last = JSON.stringify(was);
  await syncModels(S).catch(() => {});
}

// --- material for a walkable tour only (more photos, a walk-through video): kept private, never on the page -----------
// An iPhone's own photo is HEIC, which the builder can't open and Safari can: any photo that isn't a JPEG, PNG or WebP goes as a JPEG, in its
// own size (to 4032 px; the builder reads 2000). Its lens is kept (space/lens.js), nothing else of its EXIF.
const READS = /^image\/(jpeg|png|webp)$/;
export async function asPhoto(file) {
  if (READS.test(file.type) || /^video\//.test(file.type) || (!file.type && !/\.(hei[cf]|avif|tiff?|gif|bmp)$/i.test(file.name))) return file;
  const got = await shrink(file, 4032, 0.92).catch(() => null);
  if (!got || !got.blob) throw new Error(T('{name} can’t be opened in this browser. Add it from the iPhone itself, or save it as JPEG.', { name: file.name }));
  return new File([await keepLens(got.blob, file)], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
}
export async function uploadTourFile(exId, file, say = () => {}) {
  file = await asPhoto(file);
  const { c, user, token } = await session(), at = {};
  const ext = (file.name.match(/\.[a-z0-9]+$/i) || [''])[0].toLowerCase(), path = `${user.id}/${exId}/${crypto.randomUUID()}${ext}`;
  try {      // (a big file goes in pieces and picks up where the signal dropped, as a sculpture's does)
    await stubborn(async () => {
      const tk = (await c.auth.getSession()).data.session?.access_token || token;
      if (file.size <= PIECE || at.plain) return putBytes(tk, path, file, file.type, say, 'tour-material');
      try { return await putPieces(tk, path, file, file.type, say, 'tour-material', at); } catch (e) { if (!(e.status >= 400 && e.status < 500)) throw e; at.plain = true; return putBytes(tk, path, file, file.type, say, 'tour-material'); }
    });
  } catch (e) { throw new Error(/size|large|exceed/i.test(e.message) ? T('{name} is larger than 50 MB: shorten the video, or film at 1080p.', { name: file.name }) : failText(e)); }
  return { path, name: file.name, kind: /^video\//.test(file.type) ? 'video' : 'photo', size: file.size };
}
// a tour was asked for (and saved): its build starts now, not at the next scheduled run
// (throws when it couldn't be started; 429 is "already started a moment ago")
export async function startTour() {
  const { token } = await session();
  const r = await fetch(DISPATCH, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'tour' }), keepalive: true });
  if (!r.ok && r.status !== 429) throw new Error(`start ${r.status}`);
}
export async function removeTourFile(path) {
  const { c } = await session();
  await c.storage.from('tour-material').remove([path]);
}

// --- review: the artist sends their page to Open Studio (or takes it back); the database allows no more than that
export async function setStatus(status) {
  const { c, user } = await session();
  const { data, error } = await c.from('artists').update({ status }).eq('id', user.id).select('status, note').single();
  if (error) throw error;
  return data;
}

// --- bringing work in -------------------------------------------------------------------------------------------------
// a website or a shared Drive folder, read by Open Studio's server function (a browser may not read another site)
// (`want`: 'video' | 'scan' | 'model', the files for a video work, a scan or a ready 3D model, instead of pictures of works)
export async function find(kind, url, want) {
  const { token } = await session();
  const r = await fetch(FN, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, url, want }) });
  const d = await r.json().catch(() => ({ error: 'The import service didn’t answer.' }));
  if (!r.ok || d.error) throw new Error(T(d.error || 'That didn’t work.'));
  return d;
}
// an image from elsewhere, passed through the same function
export async function fetchImage(url) {
  const { token } = await session();
  const r = await fetch(`${FN}?img=${encodeURIComponent(url)}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(T('The image couldn’t be fetched'));
  return r.blob();
}
// a video, a picture or a 3D file from elsewhere, through the same function: it arrives in pieces, and `onFrac` says how much
export async function fetchFile(it, onFrac = () => {}) {
  const { token } = await session(), dropped = () => { throw new Error(T('The connection dropped. Try again.')); };
  const r = await fetch(`${FN}?file=${encodeURIComponent(it.url)}&as=${it.type}`, { headers: { Authorization: `Bearer ${token}` } }).catch(dropped);
  if (!r.ok) throw new Error(T((await r.json().catch(() => ({}))).error || 'That file couldn’t be fetched.'));
  const all = +r.headers.get('Content-Length') || 0, rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read().catch(dropped); if (done) break; parts.push(value); n += value.length; onFrac(all ? n / all : 0); }
  if (all && n < all) dropped();
  return new File(parts, it.name || 'file', { type: r.headers.get('Content-Type') || '', lastModified: 0 });
}
// Google Drive, chosen: Google's own picker (Google Cloud project open-studio-513508). The artist lets Open Studio see
// only the files they pick (scope drive.file), picks images, and the browser downloads them with that permission;
// nothing passes through our server. The key is a browser key, held to eladamsalem.com and to the Picker.
const GOOGLE = { client: '565397252258-9r716pqru9bcpmkob8kp9bidvi28p3hf.apps.googleusercontent.com', key: 'AIzaSyDZXfrowjZkGHNYVr8J8x4obL1MMP-yuxQ', app: '565397252258' };
const script = src => new Promise((ok, no) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const s = document.createElement('script'); s.src = src; s.async = true; s.onload = ok; s.onerror = () => no(new Error(T('Google didn’t load.'))); document.head.append(s); });
let driveReady = null, driveToken = null;
// loaded ahead, when the import page opens: the sign-in window must open straight from the tap, or the phone blocks it
export function prepareDrive() {
  return driveReady || (driveReady = Promise.all([script('https://accounts.google.com/gsi/client'), script('https://apis.google.com/js/api.js')])
    .then(() => new Promise(ok => window.gapi.load('picker', ok))).catch(e => { driveReady = null; throw e; }));
}
// call from a tap; resolves with the picked images ([] when the artist closes the picker), each { title, blob, preview }
const DRIVE_WANT = { video: ['DOCS_VIDEOS', 'Choose a video'], scan: ['DOCS_IMAGES_AND_VIDEOS', 'Choose photos and a video of it'], model: ['DOCS', 'Choose a 3D file'] };
export function fromDrive(onProgress = () => {}, want) {
  return new Promise((ok, no) => {
    if (!window.google?.accounts?.oauth2 || !window.google?.picker) { prepareDrive(); return no(new Error(T('Google Drive is still loading. Try again in a moment.'))); }
    const pick = token => {
      const view = new google.picker.DocsView(google.picker.ViewId[want ? DRIVE_WANT[want][0] : 'DOCS_IMAGES']).setIncludeFolders(true).setMode(google.picker.DocsViewMode.GRID);
      const maker = new google.picker.PickerBuilder().addView(view); if (!want || want === 'scan') maker.enableFeature(google.picker.Feature.MULTISELECT_ENABLED);
      maker
        .setOAuthToken(token).setDeveloperKey(GOOGLE.key).setAppId(GOOGLE.app).setTitle(T(want ? DRIVE_WANT[want][1] : 'Choose images of your work'))
        .setCallback(async d => {
          if (d.action === google.picker.Action.CANCEL) return ok([]);
          if (d.action !== google.picker.Action.PICKED) return;
          const docs = d.docs || [], items = [];
          for (const [i, doc] of docs.entries()) {
            onProgress(i + 1, docs.length);
            try {
              const r = await fetch(`https://www.googleapis.com/drive/v3/files/${doc.id}?alt=media`, { headers: { Authorization: `Bearer ${token}` } });
              if (!r.ok) throw new Error(r.status);
              const blob = await r.blob();
              items.push({ name: String(doc.name || ''), title: String(doc.name || '').replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').trim(), blob, preview: URL.createObjectURL(blob), source: 'drive' });
            } catch (e) { console.warn('drive', doc.name, e); }
          }
          ok(items);
        }).build().setVisible(true);
    };
    if (driveToken && driveToken.until > Date.now()) return pick(driveToken.value);
    google.accounts.oauth2.initTokenClient({ client_id: GOOGLE.client, scope: 'https://www.googleapis.com/auth/drive.file',
      callback: r => { if (r.error || !r.access_token) return no(new Error(T('Google Drive wasn’t opened.'))); driveToken = { value: r.access_token, until: Date.now() + (r.expires_in - 60) * 1000 }; pick(r.access_token); },
      error_callback: e => no(new Error(e?.type === 'popup_closed' ? T('Google Drive wasn’t opened.') : T('Google Drive couldn’t be opened. Allow pop-ups for this site and try again.'))) }).requestAccessToken();
  });
}
// Instagram, connected: the artist signs in with Facebook once, then their posts can be listed any time
// (server function "instagram": start, status, media, disconnect). Until Meta reviews the app, only its testers.
const IG = 'https://hlpzqeosdavfuzjgpwhy.supabase.co/functions/v1/instagram';
export async function instagram(action) {
  const { token } = await session();
  const r = await fetch(IG, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, back: location.href.split(/[?#]/)[0] }) });
  const d = await r.json().catch(() => ({ error: 'Instagram didn’t answer.' }));
  if (!r.ok || d.error) throw Object.assign(new Error(T(d.error || 'That didn’t work.')), { reconnect: !!d.reconnect });
  return d;
}
// Instagram: the artist's own export ("Download your information", JSON). Its posts list each image and caption.
// (`want`: its videos too, each marked `video`)
export async function fromInstagramZip(file, want) {
  if (!window.JSZip) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/jszip/jszip.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
  const zip = await window.JSZip.loadAsync(file);
  const fix = s => { try { return decodeURIComponent(escape(s)); } catch { return s; } };        // (its text is double-encoded)
  const items = [], seen = new Set();
  const lists = Object.keys(zip.files).filter(n => /posts_\d+\.json$|content\/posts.*\.json$/i.test(n));
  for (const n of lists) {
    let data; try { data = JSON.parse(await zip.files[n].async('string')); } catch { continue; }
    for (const post of Array.isArray(data) ? data : data.ig_posts || []) {
      const caption = fix(post.title || (post.media && post.media[0] && post.media[0].title) || '');
      for (const m of post.media || []) {
        const video = /\.(mp4|mov)$/i.test(m.uri || '');
        if (!(video ? want : /\.(jpe?g|png|webp|heic)$/i.test(m.uri || '')) || seen.has(m.uri)) continue;
        seen.add(m.uri);
        const f = zip.file(m.uri) || zip.file(Object.keys(zip.files).find(k => k.endsWith(m.uri)) || '');
        if (f) items.push({ title: caption.split('\n')[0].split(/\s+[—–-]\s+|,\s/)[0].slice(0, 80), caption, size: (caption.match(/\d+(?:\.\d+)?\s*[x×X]\s*\d+(?:\.\d+)?/) || [''])[0], year: m.creation_timestamp ? String(new Date(m.creation_timestamp * 1000).getFullYear()) : '', blob: f, source: 'instagram', video, name: m.uri.split('/').pop() });
      }
    }
  }
  // an export without the posts list (or in its HTML form): every image in its posts folder
  if (want) {      // (its films, reels included, may be listed elsewhere or nowhere: every one in the file; they are taken out of it only when chosen)
    for (const n of Object.keys(zip.files).filter(k => /media\/(posts|reels)\/.+\.(mp4|mov)$/i.test(k) && !items.some(x => k.endsWith(x.name)))) items.push({ title: '', blob: zip.file(n), video: true, name: n.split('/').pop() });
    if (!items.some(x => !x.video)) for (const n of Object.keys(zip.files).filter(k => /media\/posts\/.+\.(jpe?g|png|webp)$/i.test(k))) items.push({ title: '', blob: zip.file(n), video: false, name: n.split('/').pop() });
    return items;
  }
  if (!items.length) for (const n of Object.keys(zip.files).filter(k => /media\/posts\/.+\.(jpe?g|png|webp)$/i.test(k))) items.push({ title: '', caption: '', blob: zip.file(n), source: 'instagram' });
  for (const it of items) { const b = await it.blob.async('blob'); it.blob = b; it.preview = URL.createObjectURL(b); }
  return items;
}

// --- 3D models (studio/design/sculpture-3d/CONTRACT.md) ------------------------------------------------------------------
// A sculpture's photos (add-work.js, SCAN), a short video, or a ready 3D file go to the artist's own folder in the works bucket
// (<uid>/scan/<job>/...) and a model_jobs row asks the server to make the model; the pipeline writes the GLB (<uid>/models/<work>/model.glb) and
// the work's model_status. A GLB from a scanner app needs no server: it is kept as it is and the viewer scales it to the work's height.
const MODEL_EXT = { glb: 'model.glb', usdz: 'model.usdz', obj: 'model.obj' };
const failText = e => e?.message === 'network' ? T('The connection dropped. Tap again: nothing is lost.') : /size|large|exceed|too big/i.test(e?.message || '') ? T('That file is too large to send. Try fewer or smaller files.') : T(e?.message || 'That didn’t work.');
// every change to the studio has reached the database (a new work must exist before a job can point at it)
const ensureSaved = async (c, id) => {
  await saving.catch(() => {});
  const { data } = await c.from('works').select('id').eq('id', id).maybeSingle();
  if (!data) throw new Error(T('Save the work first, then make it 3D.'));
};
async function poster(url, h) {          // a picture of the model for the work card and for the wait before the viewer opens
  const { mountOrbit } = await import('./space/viewer3d.js');
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:-9999px;top:0;width:640px;height:640px'; document.body.append(box);
  try { const o = await mountOrbit(box, { model: url, h }); if (!(await o.ready)) return null; const b = await o.snapshot(640); o.dispose(); return b; } catch { return null; } finally { box.remove(); }
}
// One file to the works bucket with real progress (bytes sent) and a few tries: a signal that drops for a moment on a train or a slow 4G
// connection must not lose 40 photos. A client error (a file too large, no permission) is not tried again.
const STORE = 'https://hlpzqeosdavfuzjgpwhy.supabase.co/storage/v1/object/';
const PUB_KEY = 'sb_publishable_VKboaeE8UE3iwVKhyr4FSA_faDO17fu';
const sleep = ms => new Promise(r => setTimeout(r, ms));
// One request that carries bytes: how much has gone, and a line gone silent for a minute and a half (a signal that dropped without saying so) is cut, to be tried again
function sendBytes(method, url, headers, blob, onSent) {
  return new Promise((ok, no) => {
    const x = new XMLHttpRequest(); let heard = Date.now(); x.open(method, url); for (const k in headers) x.setRequestHeader(k, headers[k]);
    x.timeout = 15 * 60 * 1000; const lost = () => { clearInterval(watch); no(Object.assign(new Error('network'), { status: 0 })); };
    const watch = setInterval(() => { if (document.hidden) heard = Date.now(); else if (Date.now() - heard > 90000) x.abort(); }, 5000);
    x.upload.onprogress = e => { heard = Date.now(); if (e.lengthComputable) onSent(e.loaded, e.total); };
    x.onload = () => { clearInterval(watch); if (x.status >= 200 && x.status < 300) return ok(x); let m = ''; try { m = JSON.parse(x.responseText).message || ''; } catch {} no(Object.assign(new Error(m || `upload ${x.status}`), { status: x.status })); };
    x.onerror = x.ontimeout = x.onabort = lost; x.send(blob);
  });
}
const putBytes = (token, path, blob, type, onFrac, bucket = 'works') => sendBytes('POST', STORE + bucket + '/' + path.split('/').map(encodeURIComponent).join('/'),
  { Authorization: `Bearer ${token}`, apikey: PUB_KEY, ...(bucket === 'works' ? { 'x-upsert': 'true' } : {}), 'Content-Type': type || 'application/octet-stream' }, blob, (a, b) => onFrac(a / b))
  .then(() => { onFrac(1); return path; }, e => { if (/already exists|duplicate/i.test(e.message)) { onFrac(1); return path; } throw e; });      // (it did arrive: only its answer was lost)
// A big file in pieces of 6 MB (the storage's resumable way, TUS): after a dropped line or a locked screen it goes on from the last piece that
// arrived. `at` keeps its address between tries. Any refusal of this way falls back to the plain one (at.plain).
const PIECE = 6 * 1048576, TUS = 'https://hlpzqeosdavfuzjgpwhy.supabase.co/storage/v1/upload/resumable';
async function putPieces(token, path, blob, type, onFrac, bucket, at) {
  const H = { Authorization: `Bearer ${token}`, apikey: PUB_KEY, 'Tus-Resumable': '1.0.0' }, net = () => { throw Object.assign(new Error('network'), { status: 0 }); }; let from = 0;
  if (at.url) {
    const r = await fetch(at.url, { method: 'HEAD', headers: H, cache: 'no-store' }).catch(net);
    if (r.ok) from = +r.headers.get('Upload-Offset') || 0; else { at.url = ''; if (r.status >= 500) net(); }
  }
  if (!at.url) {
    const r = await fetch(TUS, { method: 'POST', headers: { ...H, 'Upload-Length': String(blob.size), 'Upload-Metadata': Object.entries({ bucketName: bucket, objectName: path, contentType: type }).map(([k, v]) => `${k} ${btoa(v)}`).join(',') } }).catch(net);
    const to = r.headers.get('Location'); if (!r.ok || !to || new URL(to, TUS).origin !== new URL(TUS).origin) throw Object.assign(new Error(`upload ${r.status}`), { status: r.status >= 500 ? r.status : 400 });
    at.url = new URL(to, TUS).href;
  }
  while (from < blob.size) {
    const x = await sendBytes('PATCH', at.url, { ...H, 'Upload-Offset': String(from), 'Content-Type': 'application/offset+octet-stream' }, blob.slice(from, from + PIECE), n => onFrac(Math.min(1, (from + n) / blob.size)))
      .catch(e => { if (e.status === 409 || e.status === 423) e.status = 0; throw e; });      // (another idea of where we are: asked again, from there)
    const next = +x.getResponseHeader('Upload-Offset') || 0; if (next <= from) net(); from = next;
  }
  onFrac(1); return path;
}
// Tries until it goes. While the phone is offline, locked or on another app it waits, and a try cut short by that is not counted.
let aways = 0; addEventListener('offline', () => { aways++; }); document.addEventListener('visibilitychange', () => { if (document.hidden) aways++; });
const here = () => new Promise(ok => { const look = () => { if (document.hidden || navigator.onLine === false) return; clearInterval(t); removeEventListener('online', look); document.removeEventListener('visibilitychange', look); ok(); }, t = setInterval(look, 3000); addEventListener('online', look); document.addEventListener('visibilitychange', look); look(); });
async function stubborn(send) {
  let last;
  for (let a = 0, all = 0; a < 6 && all < 60; all++) {
    await here(); const was = aways;
    try { return await send(); }
    catch (e) { last = e; if (e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429) break; if (aways === was) a++; await sleep(700 * 2 ** Math.min(a, 5)); }
  }
  throw last;
}
// source: 'photos' | 'video' | 'model'; files: File[]; size: { h, w, d } in cm. Resolves with the work's new fields.
// progress(total 0..1, { i, n, name, file 0..1, step }) says where it is: which file, and how much of it has gone.
// resume: one object kept by the caller between tries: a second try skips the files that already arrived.
export async function makeModel(w, source, files, size, progress = () => {}, resume = {}) {
  const { c, user, token } = await session();
  if (!(size.h > 0)) throw new Error(T('Add the work’s real height first.'));
  await ensureSaved(c, w.id);
  const job = resume.job || (resume.job = crypto.randomUUID()), dir = `${user.id}/scan/${job}`, sent = resume.sent || (resume.sent = {});
  const fkey = f => `${f.name}|${f.size}|${f.lastModified}`, n = files.length, vid = f => /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm)$/i.test(f.name);
  // (each file has its own number for good, so one taken out or changed between two tries never stands in for another)
  const no = f => { const all = resume.no || (resume.no = {}), g = vid(f) ? 'video' : source === 'model' ? 'model' : 'photo', m = all[g] || (all[g] = {}), k = fkey(f); return m[k] || (m[k] = Object.keys(m).length + 1); };
  // (how much of the way each file is: a video weighs what it weighs, a photo about a megabyte once it is made smaller)
  const wt = files.map(f => source === 'photos' && !vid(f) ? Math.min(f.size, 1.2e6) : f.size), all = wt.reduce((a, b) => a + b, 0) || 1, upto = i => wt.slice(0, i).reduce((a, b) => a + b, 0);
  const tell = (i, fr, step = 'send') => progress((upto(i) + fr * (wt[i] || 0)) / all, { i, n, name: files[i] ? files[i].name : '', file: fr, step, video: source !== 'model' && !!files[i] && vid(files[i]) });
  const put = async (path, blob, type, f, i) => {
    const mark = f ? fkey(f) : path;
    if (sent[path] === mark) { tell(i, 1); return path; }
    const bucket = path.startsWith(dir + '/') ? 'tour-material' : 'works', at = (resume.at || (resume.at = {}))[path] || (resume.at[path] = {});
    await stubborn(async () => {
      const tk = (await c.auth.getSession()).data.session?.access_token || token, go = fr => tell(i, fr);
      if (bucket === 'works' || blob.size <= PIECE || at.plain) return putBytes(tk, path, blob, type, go, bucket);
      try { return await putPieces(tk, path, blob, type, go, bucket, at); } catch (e) { if (!(e.status >= 400 && e.status < 500)) throw e; console.warn('in pieces', e); at.plain = true; return putBytes(tk, path, blob, type, go, bucket); }
    });
    sent[path] = mark; return path;
  };
  const ext = f => (f.name.match(/\.([a-z0-9]+)$/i) || [, ''])[1].toLowerCase();
  try {
    if (source === 'model' && ext(files[0]) === 'glb') {
      const path = `${user.id}/models/${w.id}/model.glb`;
      await put(path, files[0], 'model/gltf-binary', files[0], 0);
      progress(0.9, { i: 0, n: 1, name: files[0].name, file: 1, step: 'poster' });
      const pic = await poster(pubUrl(path), size.h); let posterPath = null;
      if (pic) posterPath = await put(`${user.id}/models/${w.id}/poster.jpg`, pic, 'image/jpeg', null, 0);
      const patch = { model_path: path, model_poster: posterPath, model_status: 'done' };
      const { error } = await c.from('works').update(patch).eq('id', w.id); if (error) throw error;
      progress(1, { i: 0, n: 1, name: files[0].name, file: 1, step: 'send' }); return { modelPath: path, modelPoster: posterPath || '', modelStatus: 'done', modelNote: '' };
    }
    const inputs = [];
    if (source === 'photos' || source === 'video') {      // (photos, a video walking round it, or both: the server takes frames from the video and adds them to the photos)
      for (const [i, f] of files.entries()) {
        const path = `${dir}/${vid(f) ? `video${no(f) > 1 ? '-' + no(f) : ''}.mp4` : `${no(f)}.jpg`}`;
        if (vid(f)) { inputs.push(await put(path, f, f.type || 'video/mp4', f, i)); continue; }
        tell(i, 0, 'prep');
        if (sent[path] === fkey(f)) { inputs.push(path); tell(i, 1); continue; }
        const { blob } = await shrink(f, 2000, 0.86); inputs.push(await put(path, await keepLens(blob, f), 'image/jpeg', f, i));
      }
    } else { const e = ext(files[0]), k = no(files[0]) > 1 ? `-${no(files[0])}` : ''; inputs.push(await put(`${dir}/${(MODEL_EXT[e] || `model.${e}`).replace('.', k + '.')}`, files[0], 'application/octet-stream', files[0], 0)); }
    progress(0.98, { i: n - 1, n, name: '', file: 1, step: 'queue' });
    const { error } = await c.from('model_jobs').insert({ id: job, work_id: w.id, source, inputs, height_cm: size.h, width_cm: size.w || null, depth_cm: size.d || null });
    if (error && error.code !== '23505') throw error;           // (23505: a first try that did reach the database)
    startBuild(c);
    progress(1, { i: n - 1, n, name: '', file: 1, step: 'send' }); return { modelStatus: 'queued', modelNote: '' };
  } catch (e) { throw new Error(failText(e)); }
}
// the same files again (a failed model, or one the artist wants remade): a new job on the inputs already sent
export async function retryModel(w, size) {
  const { c } = await session();
  const { data: j, error } = await c.from('model_jobs').select('*').eq('work_id', w.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  if (!j || !(j.inputs || []).length || (j.inputs_deleted_at)) throw new Error(T('The first files are gone. Choose them again.'));
  const { error: e2 } = await c.from('model_jobs').insert({ work_id: w.id, source: j.source, inputs: j.inputs, height_cm: size.h || j.height_cm, width_cm: size.w || j.width_cm, depth_cm: size.d || j.depth_cm });
  if (e2) throw e2;
  startBuild(c);
  return { modelStatus: 'queued', modelNote: '' };
}
// a scan that didn't become a model: its photos, already here, are copied inside the storage to the work's own (only a small copy of each is made
// anew); the first is the work's main photo already. The work no longer waits for a model.
export async function photosOfScan(w) {
  const { c, user } = await session();
  const { data: j } = await c.from('model_jobs').select('*').eq('work_id', w.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
  const from = j && !j.inputs_deleted_at ? (j.inputs || []).filter(p => /\.jpg$/.test(p)).slice(1, 12) : [], out = [];
  for (const path of from) {
    const { data: blob } = await c.storage.from('tour-material').download(path); if (!blob) continue;
    const id = crypto.randomUUID(), to = `${user.id}/${id}.jpg`, W = c.storage.from('works'), url = p => W.getPublicUrl(p).data.publicUrl;
    const { error } = await c.storage.from('tour-material').copy(path, to, { destinationBucket: 'works' });
    if (error) { out.push(await upload(blob)); continue; }
    const s = await shrink(blob, 640, 0.82), { error: e2 } = await W.upload(`${user.id}/${id}-s.jpg`, s.blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
    out.push({ image: url(to), thumb: e2 ? url(to) : url(`${user.id}/${id}-s.jpg`) });
  }
  const { error } = await c.from('works').update({ model_status: null }).eq('id', w.id); if (error) throw error;
  return out.map(({ image, thumb }) => ({ image, thumb }));
}
// the pipeline may mark a finished model rough in the job's note: a note that starts with "draft" or "rough", or JSON with quality "draft"/"rough".
// No mark (or nothing written yet) means ready.
const qualityOf = n => { const t = String(n || '').trim(); if (/^(draft|rough)\b/i.test(t)) return 'draft'; if (t[0] === '{') { try { const q = JSON.parse(t).quality; if (/^(draft|rough)$/i.test(String(q))) return 'draft'; } catch {} } return ''; };
// where each model stands now (the pipeline moves it on while the page is open); true when something changed
export async function syncModels(S) {
  const s = await session(); if (!s || !(S.works || []).length) return false;
  const [{ data: rows }, { data: jobs }] = await Promise.all([
    s.c.from('works').select('id,model_path,model_poster,model_status').eq('artist_id', s.user.id),
    s.c.from('model_jobs').select('work_id,status,note,created_at').eq('owner', s.user.id).order('created_at', { ascending: false }).limit(60)]);
  if (!rows) return false;                                           // (an account before the 3D columns: nothing to show)
  const by = new Map(rows.map(r => [r.id, r])), note = new Map(); for (const j of jobs || []) if (!note.has(j.work_id)) note.set(j.work_id, j);
  const was = last ? JSON.parse(last) : null; let changed = false;
  for (const w of S.works) {
    const r = by.get(w.id); if (!r) continue;
    const j = note.get(w.id), next = { modelPath: r.model_path || '', modelPoster: r.model_poster || '', modelStatus: r.model_status || '', modelNote: r.model_status === 'failed' && j ? j.note || '' : '', modelQuality: r.model_status === 'done' && j ? qualityOf(j.note) : '' };
    if (Object.keys(next).some(k => (w[k] || '') !== next[k])) { Object.assign(w, next); changed = true; const p = was && was.works.find(x => x.id === w.id); if (p) Object.assign(p, next); }
  }
  if (was) last = JSON.stringify(was);
  return changed;
}
// the artist said the model looks right: its scan files may go (space/sculpt3d/cleanup.py)
export async function approveModel(id) {
  const { c } = await session(), at = new Date().toISOString();
  const { error } = await c.from('works').update({ model_ok_at: at }).eq('id', id); if (error) throw error;
  return at;
}

// --- video works -------------------------------------------------------------------------------------------------------------
const bucketPath = u => { const b = pubUrl('x').slice(0, -1); return u && u.startsWith(b) ? decodeURIComponent(u.slice(b.length)) : u || ''; };
const ownJpg = (u, id) => { const p = bucketPath(u); return p.startsWith(id + '/') && /^[\w-]+\/[\w-]+\.jpe?g$/i.test(p) ? p : ''; };
// the video, already small, to the artist's own folder, a few tries on a weak signal; `kept` holds what arrived between two taps on Save
export async function putVideo(blob, kept, progress = () => {}) {
  if (kept.src) return { src: kept.src };
  const { c, user, token } = await session(), path = kept.path || (kept.path = `${user.id}/video/${crypto.randomUUID()}.mp4`);
  try { await stubborn(async () => putBytes((await c.auth.getSession()).data.session?.access_token || token, path, blob, 'video/mp4', progress)); kept.src = path; return { src: path }; }
  catch (e) { throw new Error(e && e.message === 'network' ? T('The connection dropped. Tap again: nothing is lost.') : failText(e)); }
}
// a video that was replaced: out of the storage (only ever from the artist's own video folder)
async function dropFile(path) { const { c, user } = await session(); if (path.startsWith(`${user.id}/video/`)) await c.storage.from('works').remove([path]); }
