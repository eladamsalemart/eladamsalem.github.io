// (the Desk is published with every .js and .css file in this folder: see the Open Studio app workflow)
// The museum, on the Desk: the street is fixed (eight rooms, four on each side of one long walk); here the owner decides which
// exhibition hangs in which room, whether visitors see it, between which dates, and the colour of its threshold.
// The exhibitions themselves are made in exedit.js. Data: museum_exhibitions (drafts, admin only) and museum_slots (what is
// live: a slot carries a copy of its exhibition, so editing a draft never changes what visitors see until it is published).
import { api, APP, guest, abs } from './data.js';
import { mountDrafts } from './drafts.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const SLOTS = 8, isNorth = k => k % 2 === 1;                           // room 1 is on the north side, 2 on the south, ...
export const PRESETS = ['#e3351c', '#e3981c', '#e3ca1c', '#6cc424', '#1ce3ca', '#1c67e3', '#7a2be3', '#e31c9a'];
export const todayIL = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
const dshort = d => d ? new Date(d + 'T12:00').toLocaleDateString('he-IL', { day: 'numeric', month: 'short' }) : '';
const FIELDS = ['exhibition_id', 'app_slug', 'live', 'from_date', 'to_date', 'colour', 'content', 'published_at'];

// what visitors get of an exhibition: only what the street needs (the walls, the plinths, the words)
export function snapshot(E) {
  const wall = E.works.filter(w => w.s != null && w.kind !== 'object' && w.image);
  const objects = {};
  for (const w of E.works) if (w.kind === 'object') objects[w.id] = { id: w.id, title: w.title, image: abs(w.image), w: +w.width || 30, h: +w.height || 40 };
  const keep = w => ({ id: w.id, title: w.title, artist: w.artist || '', year: w.year || '', medium: w.medium || '', image: abs(w.image), thumb: abs(w.thumb || w.image), width: +w.width || null, height: +w.height || null, s: +(+w.s).toFixed(3), y: +(+w.y).toFixed(3), note: w.note || '' });
  return { title: E.title || 'Untitled', curator: E.curator || '', text: E.text || '', works: wall.map(keep), plinths: (E.plinths || []).map(p => ({ id: p.id, x: p.x, z: p.z, size: p.size, work: p.work })), objects };
}
// the state of a slot, for its chip
export function stateOf(row) {
  if (!row || (!row.exhibition_id && !row.app_slug)) return { k: 'empty', t: 'ריק' };
  if (!row.live) return { k: 'draft', t: 'לא מוצג' };
  const t = todayIL();
  if (row.from_date && row.from_date > t) return { k: 'soon', t: `מתוזמן · ${dshort(row.from_date)}` };
  if (row.to_date && row.to_date < t) return { k: 'over', t: 'הסתיים' };
  const bad = TRUTH && TRUTH.why(row);                                       // "live" in the table is not "shown": the app decides what hangs in a house (see museumRooms / enterStreet in app.js)
  if (bad) return { k: 'gone', t: bad };
  const dup = TRUTH && TRUTH.dupOf(row), end = row.to_date ? ` · עד ${dshort(row.to_date)}` : '';
  return { k: 'live', t: `מוצג${end}${dup ? ` · כפולה (גם בביתן ${dup})` : ''}` };
}
// what the museum really does with a slot: set by home() once it knows the app's exhibitions and the building's plan
let TRUTH = null;
export const setTruth = t => { TRUTH = t; };

let APPSH = null;                                                          // the exhibitions the app brings with it (read-only here), with their works: the Desk shows the street as visitors walk it
const slugify = s => String(s).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-') || 'untitled';      // (as the app names a work)
const getj = (u, d) => fetch(u).then(r => r.ok ? r.json() : d).catch(() => d);
// every real exhibition that has a room to enter, read afresh on each opening: the tours the app holds (data/spaces/index.json), an artist's own
// (a-<uid8>-<title>) under their name. The slot keeps the SPACE's slug (stable; the page's slug may carry a number): a link to the source, app.js slotShow finds the show by it
export const realShows = (artists = []) => fetch(APP + 'data/spaces/index.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).catch(() => ({})).then(idx => Promise.all(Object.keys(idx).filter(k => !k.startsWith('show-')).map(async slug => {
  let a = null, ex = null;
  for (const x of artists) { const e = (x.exhibitions || []).find(e => e.tour === 'live' && e.space && e.space.slug === slug); if (e) { a = x; ex = e; break; } }
  if (slug.startsWith('a-') && !(a && a.status === 'approved')) return null;       // (the app shows only an approved artist's page, and only a tour that is live)
  const j = await fetch(APP + `data/spaces/${slug}.json`, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null); if (!j) return null;
  const by = a ? a.name : 'Elad Amsalem';
  return { slug, id: ex && ex.id, title: (ex && ex.title) || idx[slug].title || j.title || slug, by, cover: abs(`data/spaces/${slug}/preview.jpg`), n: (j.works || []).length, kind: 'real', original: { tour: APP + `data/spaces/${slug}.json`, base: APP },
    works: (j.works || []).filter(w => w.imageSmall || w.image).map(w => ({ id: slugify(w.work || 'work'), title: w.work || '', image: abs(w.imageSmall || w.image), thumb: abs(w.imageSmall || w.image), width: w.size ? w.size[1] : null, height: w.size ? w.size[0] : null, artist: { name: by } })) };
}))).then(l => l.filter(Boolean));
const vw = x => (x.works || []).filter(y => y && (y.thumb || y.image)).map(y => ({ ...y, id: y.id, title: y.title || '', image: abs(y.image || y.thumb), thumb: abs(y.thumb || y.image), artist: { name: y.artist || '' } }));
export const virtShows = rows => (rows || []).filter(x => x.status === 'published').map(x => { const w = (x.works || []).find(y => y && (y.thumb || y.image)); return { slug: 'show-' + String(x.id).slice(0, 8), title: x.title || 'Untitled', cover: w ? abs(w.thumb || w.image) : '', n: (x.works || []).length, kind: 'virt', text: Array.isArray(x.text) ? x.text.join('\n\n') : (x.text || ''), by: (vw(x)[0] && vw(x)[0].artist.name) || '', works: vw(x), original: x.room ? { design: { title: x.title || 'Untitled', room: x.room, paint: x.paint, centre: x.centre, plinths: x.plinths || [], text: Array.isArray(x.text) ? x.text.join(' ') : (x.text || ''), placements: Object.fromEntries((x.works || []).filter(w => w && w.id && w.wall).map(w => [w.id, { wall: w.wall, a: w.a, y: w.y }])), works: vw(x) }, base: APP } : undefined }; });
export const appShows = () => APPSH || (APPSH = Promise.all([getj(APP + 'data/virtual.json', {}), getj(APP + 'data/demo/world.json', {}), getj('/content/works.json', [])]).then(([v, w, site]) => {
  const cols = v.streetColours || {}, W = new Map(), A = new Map((w.artists || []).map(a => [a.slug, a.name]));
  for (const x of site || []) { const k = slugify(`${x.title}-${x.year}`); if (!W.has(k)) W.set(k, { id: k, title: (x.title || 'Untitled').trim(), year: String(x.year || ''), medium: x.tech || '', image: x.image, thumb: x.image, artist: { name: 'Elad Amsalem' } }); }
  for (const x of w.works || []) W.set(x.slug, { id: x.slug, title: x.title, year: x.year, medium: x.medium, image: abs(x.image), thumb: abs(x.image), pairs: x.size ? [[x.size[1], x.size[0]]] : [], artist: { name: A.get(x.artist) || '' } });
  const mk = (x, cover, src) => ({ src, kind: x.kind || 'online', text: [].concat(x.text || []).join('\n\n'), by: '', slug: x.slug, title: x.title, n: (x.works || []).length, cover, colour: cols[x.slug] || null, works: (x.works || []).map(s => W.get(s)).filter(Boolean) });
  return [...(v.shows || []).map(x => mk(x, x.cover ? abs(x.cover) : '', 'virtual')), ...(w.shows || []).filter(x => x.kind === 'online' && (x.works || []).length >= 3).map(x => mk(x, (x.images || [])[0] ? abs(x.images[0]) : '', 'world'))];
}).catch(() => []));

// one small dialog for the keyboard: the shortcuts live here, not in a row under the work
export function helpDlg(title, rows) {
  let d = $('#helpd'); if (!d) { d = document.createElement('dialog'); d.id = 'helpd'; d.className = 'dlg help'; document.body.append(d); }
  d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2><dl class="kl">${rows.map(([k, t]) => `<div><dt dir="ltr">${k.split(' ').map(x => x === '+' || x === '/' ? `<i>${x}</i>` : `<kbd>${esc(x)}</kbd>`).join('')}</dt><dd>${esc(t)}</dd></div>`).join('')}</dl><div class="dlg-b"><span class="grow"></span><button class="btn p">סגור <kbd>Esc</kbd></button></div></form>`;
  if (!d.open) d.showModal();
}

// --- the street as the viewer builds it (a preview at the Desk's full resolution) --------------------------------------------
export function roomOf(E, colour) {
  const objects = {}; for (const w of E.works) if (w.kind === 'object') objects[w.id] = { id: w.id, title: w.title, image: abs(w.image), w: +w.width || 30, h: +w.height || 40 };
  return { slug: E.id || 'draft', title: E.title || 'Untitled', curator: E.curator, text: E.text, plinths: E.plinths || [], objects, labels: true, colour: colour || '#8a8a8a',
    works: E.works.filter(w => w.s != null && w.kind !== 'object' && w.image).map(w => ({ ...w, image: abs(w.image), thumb: abs(w.thumb || w.image), artist: { name: w.artist || '' } })) };
}
export async function walkStreet(rooms, focus, viewerCss, synth, more = {}) {
  const [SY, { openSpace }] = await Promise.all([synth(), import(APP + 'space/space.js'), viewerCss()]);
  const made = await (SY.buildSky || SY.buildStreet)(rooms, u => u, w => w.thumb || w.image, { ...more, ...(focus >= 0 ? { focus } : {}) });      // (the preview is the museum as visitors get it: one building, eight houses)
  if (made.spec.outdoors) for (const k of ['treeline', 'tropics']) if (/^data[/]/.test(made.spec.outdoors[k] || '')) made.spec.outdoors[k] = APP + made.spec.outdoors[k];
  const works = rooms.flatMap(r => r.works);
  window.__spaceView = await openSpace({ spec: made.spec, works, src: u => u, onClose: () => { window.__spaceView = null; } });
}

// === the home of the museum: the street, its eight rooms, the exhibitions ===================================================
export async function home(ctx) {
  const { page, toast, fail, $: _$, keys } = ctx;
  const people = api.artists().catch(() => []);
  const named = async () => { const [l, a] = await Promise.all([api.shows(), people]), by = new Map(l.map(r => ['show-' + String(r.id).slice(0, 8), (a.find(x => x.id === r.owner_id) || {}).name])); return virtShows(l).map(v => ({ ...v, by: v.by || by.get(v.slug) || '' })); };
  let [EX, rows, apps, real, virt, hid] = await Promise.all([api.exhibitions(), api.slots(), appShows(), people.then(realShows).catch(() => []), named().catch(() => []), api.hidden ? api.hidden().catch(() => []) : []]);
  const HIDDEN = new Set(hid);      // (app.js drops an exhibition hidden in the control room, key 'ex:<slug>', before any room is built)
  const extras = [...real, ...virt];
  for (const a of real) if (a.id && HIDDEN.has('ex:' + a.id)) HIDDEN.add('ex:' + a.slug);
  if (guest) for (const r of rows) { const e = r.exhibition_id && EX.find(x => x.id === r.exhibition_id); if (e && r.content) r.content = snapshot(e); }      // (the demo's copies are made the way a publish makes them)
  const SL = new Map(rows.map(s => [s.slot, s]));
  let sel = +sessionStorage.getItem('mu-sel') || (rows[0] ? rows[0].slot : 1), pk = null;      // pk: the pavilion whose exhibition is open in the side panel of the curator wall
  const undo = [], redo = [], AUTO = {};
  const exOf = id => EX.find(x => x.id === id), appOf = slug => apps.find(x => x.slug === slug) || extras.find(x => x.slug === slug);
  const title = r => r ? (r.exhibition_id ? (exOf(r.exhibition_id) || { title: '—' }).title : appOf(r.app_slug) ? appOf(r.app_slug).title : r.app_slug) : '';
  const cover = r => { if (!r) return ''; const e = r.exhibition_id && exOf(r.exhibition_id), w = e && (e.works || []).find(x => x.thumb || x.image);
    return w ? abs(w.thumb || w.image) : r.app_slug && appOf(r.app_slug) ? appOf(r.app_slug).cover : ''; };
  const colourOf = r => r ? (r.colour || (r.app_slug && (appOf(r.app_slug) || {}).colour) || (r.exhibition_id && AUTO[r.exhibition_id]) || null) : null;
  const hasLive = rows => [...SL.values()].some(s => s.live);
  const SYm = await ctx.synth().catch(() => null);
  // ---- the building's plan (stage 2): spaces are added, removed and placed here; the description is written to the table museum_plan and the app builds whatever is valid ----
  let PLAN = await api.plan().catch(() => null), selSp = null, placing = null, dragged = false, selIt = null, bigBoard = false, view = null;      // view: the zoom of the plan ({ cx, cy, w } in metres; null = the whole building fits); selIt: a coulisse ('st:<id>') or a pedestal ('ob:<n>') chosen on the plan; bigBoard: the plan fills the screen
  // the app hangs a slot only when it has a copy (content) or its slug is an exhibition the app knows (the Desk's demo shows from world.json are NOT made by the app), and only when the building has a house with that number
  const known = slug => !!slug && !HIDDEN.has('ex:' + slug) && (apps.some(x => x.slug === slug && x.src === 'virtual') || extras.some(x => x.slug === slug));
  const houseNos = () => SYm && SYm.planOf ? new Set(SYm.planOf(PLAN).spaces.filter(sp => sp.type === 'house').map(sp => sp.slot)) : null;
  const shownRows = () => [...SL.values()].filter(r => r.live && (r.content || known(r.app_slug)));
  setTruth({
    why: r => { if (!r.content && !known(r.app_slug)) return r.app_slug ? (HIDDEN.has('ex:' + r.app_slug) ? 'הוסתרה בחדר הבקרה' : 'לא נמצאה תערוכה') : 'אין עותק מפורסם'; const h = houseNos(); return h && !h.has(r.slot) ? 'אין ביתן כזה בבניין' : ''; },
    dupOf: r => { if (!r.app_slug || r.content) return 0; const h = houseNos(), e = shownRows().filter(q => q.slot < r.slot && !q.content && q.app_slug === r.app_slug && (!h || h.has(q.slot))).sort((a, b) => a.slot - b.slot)[0]; return e ? e.slot : 0; },
  });
  const SECS = await getj(APP + 'data/museum/sections.json', {}).then(j => (j.sections || []).filter(x => !x.hidden)).catch(() => []);       // the museum's own themed sections (History: Renaissance, ...), built by the curator agent
  const PUB = await getj(APP + 'data/museum/public/works.json', {}).catch(() => ({})), PW = PUB.works || [], PWANT = PUB.wanted || [];      // the public works (scans of famous works at real size: studio/tools/artwork3d), and the ones still waiting for a source
  const pHist = [], pFut = [];                                                    // the plan's own undo / redo (descriptions)
  const secOf = sp => sp && sp.type === 'section' ? SECS.find(x => x.id === sp.section) : null;
  const planNow = () => SYm && SYm.planOf ? SYm.planOf(PLAN) : null;
  const rad = d => d * Math.PI / 180;
  const footOf = (sp, pad = 0) => SYm.placeFoot(sp, pad), sat = (A, B) => SYm.placeSat(A, B), rectPts = (...q) => SYm.placeRect(...q);      // (the rule of where a space may stand lives in synth.js, ONE for the Desk and the tests)
  const whyNot = (sp, P) => SYm.placeWhy(sp, P);                                 // null when the place is good, else what is in the way (Hebrew)
  const nameOf = sp => sp.name ? sp.name : sp.type === 'section' ? (secOf(sp) ? secOf(sp).title : 'אגף היסטוריה') : sp.tour ? `חלל מקורי: ${sp.tour}` : `ביתן ${sp.slot}`;
  const baseOf = () => JSON.parse(JSON.stringify(SYm.planOf(null)));
  const writePlan = async next => { try { await api.savePlan(next); } catch (e) { if (!e.stale) throw e; if (!await keepMine()) { location.reload(); await new Promise(() => {}); } await api.savePlan(next, true); } PLAN = next; };
  const keepMine = () => new Promise(res => { let d = $('#stale'); if (!d) { d = document.createElement('dialog'); d.id = 'stale'; d.className = 'dlg'; document.body.append(d); }
    d.innerHTML = `<form method="dialog"><h2>התוכנית השתנתה מאז שהדף נטען</h2><p>שמירה עכשיו תדרוס את הגרסה החדשה יותר.</p><div class="dlg-b"><button class="btn" value="mine">שמור את שלי</button><span class="grow"></span><button class="btn p" value="new" autofocus>טען את הגרסה החדשה</button></div></form>`;
    d.returnValue = ''; d.onclose = () => res(d.returnValue === 'mine'); d.showModal(); });
  const saveSpaces = async (label, edit, keep) => {                              // edit(spaces) -> the new list; the plan keeps its own history (buttons and Ctrl+Z when the plan is in use)
    const P = planNow(), prev = PLAN, next = { ...JSON.parse(JSON.stringify(P)), spaces: edit(JSON.parse(JSON.stringify(P.spaces))) };
    try { await writePlan(next); pHist.push(prev || baseOf()); pFut.length = 0; if (pHist.length > 40) pHist.shift(); if (!keep) selSp = null; draw(true); toast(label, () => planStep(pHist, pFut)); return true; } catch (e) { fail(e); return false; } };
  const planStep = async (from, to) => {                                         // undo (from = pHist) or redo (from = pFut)
    const prev = from.pop(); if (!prev) return toast('אין מה לבטל בתוכנית');
    try { to.push(PLAN || baseOf()); await writePlan(prev); selSp = null; selIt = null; draw(true); toast(from === pHist ? 'בוטל שינוי בתוכנית' : 'שוחזר שינוי בתוכנית'); } catch (e) { from.push(prev); to.pop(); fail(e); } };
  // a quarter turn about the space's own middle, as a plan tool turns a shape (22.12: turned about its door, the 21 m Sistine room swung out of the building almost anywhere)
  const turnOf = sp => { const F = footOf(sp), cx = F.reduce((t, q) => t + q[0], 0) / 4, cz = F.reduce((t, q) => t + q[1], 0) / 4, ox = sp.door[0] - cx, oz = sp.door[1] - cz, door = [snap(cx - oz), snap(cz + ox)];
    return sp.type === 'house' ? { ...sp, door, dir: ((sp.dir || 0) + 90) % 360 } : { ...sp, door, dir: [-sp.dir[1], sp.dir[0]] }; };
  // ---- the hall's own furniture, drawn and arranged on the plan: coulisses (freestanding walls: x, z, length, angle, height; the works of an exhibition on their faces) and pedestals ([x, z, size, exhibition])
  const PED = { s: 0.3, m: 0.4, l: 0.6 }, PEDN = { s: 'קטן', m: 'בינוני', l: 'גדול' };
  const snap = v => Math.round(v * 4) / 4;
  const itemOf = (P, id) => { if (!id) return null; if (id.startsWith('st:')) { const q = P.stands.find(x => x.id === id.slice(3)); return q ? { kind: 'st', q } : null; } const k = +id.slice(3), q = P.objects[k]; return q ? { kind: 'ob', k, q } : null; };
  const itemFoot = (kind, q) => { if (kind === 'ob') { const h = Math.max(0.5, (PED[q[2]] || 0.4) / 2 + 0.3); return rectPts(q[0] - h, q[1] - h, q[0] + h, q[1] + h); }
    const a = rad(q.rot), c = [Math.cos(a), Math.sin(a)], n = [-c[1], c[0]], h = q.len / 2, w = 0.6;
    return [[q.x - c[0] * h - n[0] * w, q.z - c[1] * h - n[1] * w], [q.x + c[0] * h - n[0] * w, q.z + c[1] * h - n[1] * w], [q.x + c[0] * h + n[0] * w, q.z + c[1] * h + n[1] * w], [q.x - c[0] * h + n[0] * w, q.z - c[1] * h + n[1] * w]]; };
  const itemWhy = (P, kind, q) => {                                              // null when the place is free (hall edge, pavilions, pool, piers, the way in and the arrival point stay clear)
    const F = itemFoot(kind, q), { w, d } = P.hall;
    if (F.some(([x, z]) => x < 0.3 || z < 0.3 || x > w - 0.3 || z > d - 0.3)) return 'חורג מהבניין';
    for (const o of P.spaces) if (sat(F, footOf(o, 0.2))) return 'על ' + nameOf(o);
    for (const o of P.spaces) for (const g of (SYm.waysOf ? SYm.waysOf(o, P) : [])) if (sat(F, g.clear)) return 'מול פתח של ' + nameOf(o);
    if (P.pool && sat(F, rectPts(P.pool[0] - 0.5, P.pool[1] - 0.5, P.pool[2] + 0.5, P.pool[3] + 0.5))) return 'על הבריכה';
    for (const [x, z] of P.piers) if (sat(F, rectPts(x - 1, z - 1, x + 1, z + 1))) return 'על עמוד';
    if (sat(F, rectPts(P.entrance.at[0] - 1.5, d - 8, P.entrance.at[1] + 1.5, d))) return 'חוסם את הכניסה';
    if (sat(F, rectPts(P.start.pos[0] - 1.5, P.start.pos[1] - 1.5, P.start.pos[0] + 1.5, P.start.pos[1] + 1.5))) return 'על נקודת ההגעה';
    return null; };
  const savePlan = async (label, mut, keep) => {                                 // mut(copy of the plan) changes stands / objects; own history, like the spaces
    const P = planNow(), prev = PLAN, next = JSON.parse(JSON.stringify(P)); mut(next);
    try { await writePlan(next); pHist.push(prev || baseOf()); pFut.length = 0; if (pHist.length > 40) pHist.shift(); if (!keep) selIt = null; draw(true); toast(label, () => planStep(pHist, pFut)); } catch (e) { fail(e); } };
  const freeSpot = (P, kind, mk) => { const cx = P.hall.w / 2, cz = P.hall.d / 2;
    for (let r = 0; r < 40; r += 2) for (let a = 0; a < 360; a += 30) { const q = mk(snap(cx + Math.cos(rad(a)) * r), snap(cz + Math.sin(rad(a)) * r)); if (!itemWhy(P, kind, q) && (kind !== 'st' || (!itemWhy(P, kind, { ...q, len: 7 }) && !itemWhy(P, kind, { ...q, len: 7, rot: 90 })))) return q; } return mk(snap(cx), snap(cz)); };      // (a coulisse needs room to be made longer and turned)
  const showsInUse = () => { const P = planNow(), out = [], seen = new Set(), add = (v, t) => { if (v && !seen.has(v)) { seen.add(v); out.push([v, t || v]); } };
    for (const r of SL.values()) { if (r.exhibition_id) add(r.exhibition_id, (exOf(r.exhibition_id) || {}).title); else if (r.app_slug) add(r.app_slug, (appOf(r.app_slug) || {}).title); }
    for (const sp of P.spaces) if (sp.tour) add(sp.tour, (appOf(sp.tour) || {}).title); return out; };
  const showSel = (id, cur, none) => `<select id="${id}"><option value="">לפי הסדר (אוטומטי)</option>${none ? `<option value="none"${cur === 'none' ? ' selected' : ''}>${none}</option>` : ''}${showsInUse().map(([v, t]) => `<option value="${esc(v)}"${cur === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  const extraSlots = () => { const P = planNow(); return P ? P.spaces.filter(sp => sp.type === 'house' && !sp.tour && sp.slot > 8).map(sp => sp.slot) : []; };
  const inPlan = x => { const P = planNow(); return !!P && P.spaces.some(s => s.type === 'section' && s.section === x.id); };
  // ==== the page: the building's plan on top (draw and arrange the spaces), the curator's wall below (what hangs where, the themed wings, the exhibitions to hang) ====
  const housesOfPlan = () => { const P = planNow(); return P ? P.spaces.filter(sp => sp.type === 'house') : []; };
  const spOfSlot = k => housesOfPlan().find(sp => sp.slot === k && !sp.tour);
  const isTour = sp => sp && sp.type === 'house' && sp.tour;
  const DIRN = d => ({ 0: 'מזרח', 90: 'דרום', 180: 'מערב', 270: 'צפון' })[((Math.round((d || 0) / 90) * 90) % 360 + 360) % 360];
  const faceList = (q, f) => ((q.works || {})[f] || []).filter(w => w && (w.thumb || w.image));      // the works hung by hand on a coulisse's face (a = the side the plan shows below it, b = above)
  const faceArt = q => ['a', 'b'].map(f => { const L = faceList(q, f), n = L.length, s = Math.min(1.1, q.len / Math.max(n, 1) * 0.85), sg = f === 'a' ? 1 : -1;
    return L.map((w, i) => `<image href="${esc(w.thumb || w.image)}" x="${(((i + 0.5) / n - 0.5) * q.len - s / 2).toFixed(2)}" y="${sg > 0 ? 0.35 : (-0.35 - s).toFixed(2)}" width="${s.toFixed(2)}" height="${s.toFixed(2)}" preserveAspectRatio="xMidYMid meet" class="b-fa"/>`).join(''); }).join('');
  const faceTags = q => [['א׳', 2.3], ['ב׳', -2.3]].map(([t, y]) => `<g transform="translate(0 ${y}) rotate(${-q.rot})" class="b-ft"><circle r="0.6"/><text y="0.3">${t}</text></g>`).join('');
  // ---- the doors, unmistakable: a gap in the outline, the free floor in front, an arrow in, "כניסה" (the owner, 24.12)
  const DOORS = {};
  const slotShow = sp => { if (sp.type !== 'house') return null; if (sp.tour) return appOf(sp.tour); const r = SL.get(sp.slot); return r && r.app_slug ? appOf(r.app_slug) : null; };
  const houseName = sp => { const r = sp.tour ? null : SL.get(sp.slot), a = slotShow(sp), e = r && r.exhibition_id && exOf(r.exhibition_id); return (e && e.title) || (a && a.title) || (r && (r.exhibition_id || r.app_slug)) || (sp.tour || 'ריק'); };
  const doorsOf = (sp, P) => {
    const o = sp.type === 'house' ? [Math.cos(rad(sp.dir || 0)), Math.sin(rad(sp.dir || 0))] : sp.dir, R = [-o[1], o[0]], F = footOf(sp), d0 = (F[0][0] - sp.door[0]) * o[0] + (F[0][1] - sp.door[1]) * o[1];
    const a = slotShow(sp), og = a && a.original;
    if (og && SYm.houseDoors && !(a.slug in DOORS)) { DOORS[a.slug] = null; SYm.houseDoors(og).then(d => { DOORS[a.slug] = d; if ($('#mp-svg') && !dragged) draw(true); }).catch(() => {}); }
    const front = (og && DOORS[a.slug]) || [{ b: 0, w: sp.type === 'house' ? 1.8 : (secOf(sp) || {}).doorW || 1.8 }];
    const mk = (c, n, w) => { const u = [-n[1], n[0]], h = w / 2, p = (s, k) => [c[0] + u[0] * s + n[0] * k, c[1] + u[1] * s + n[1] * k]; return { c, n, w, p, clear: [p(-h, 0.05), p(h, 0.05), p(h, 1.6), p(-h, 1.6)] }; };
    return [...front.map(g => mk([sp.door[0] + o[0] * d0 + R[0] * g.b, sp.door[1] + o[1] * d0 + R[1] * g.b], [-o[0], -o[1]], g.w)), ...(SYm.waysOf ? SYm.waysOf(sp, P) : []).map(g => mk(g.c, g.n, g.w))]; };
  const xy = q => q.map(v => v.toFixed(2)).join(',');
  const doorMarks = (sp, P) => doorsOf(sp, P).map(g => `<g class="b-dm"><polygon points="${g.clear.map(xy).join(' ')}" class="b-wedge"/><line x1="${g.p(-g.w / 2, 0)[0]}" y1="${g.p(-g.w / 2, 0)[1]}" x2="${g.p(g.w / 2, 0)[0]}" y2="${g.p(g.w / 2, 0)[1]}" class="b-gap"/>${[-1, 1].map(s => `<line x1="${g.p(s * g.w / 2, -0.55)[0]}" y1="${g.p(s * g.w / 2, -0.55)[1]}" x2="${g.p(s * g.w / 2, 0.55)[0]}" y2="${g.p(s * g.w / 2, 0.55)[1]}" class="b-jamb"/>`).join('')}<path d="M${xy(g.p(0, 2.5))}L${xy(g.p(0, 0.5))}M${xy(g.p(-0.6, 1.1))}L${xy(g.p(0, 0.4))}L${xy(g.p(0.6, 1.1))}" class="b-arrow"/><text x="${g.p(0, 3.4)[0].toFixed(2)}" y="${(g.p(0, 3.4)[1] + 0.6).toFixed(2)}" class="b-dt">כניסה</text></g>`).join('');
  const warnOf = (sp, P) => { const out = [];
    if (SYm.wayBlock && doorsOf(sp, P).some(g => SYm.wayBlock(g, sp, P))) out.push('הפתח חסום');
    const s = P.start, l = Math.hypot(s.look[0] - s.pos[0], s.look[1] - s.pos[1]) || 1, v = [(s.look[0] - s.pos[0]) / l, (s.look[1] - s.pos[1]) / l], q = (a, b) => [s.pos[0] + v[0] * a - v[1] * b, s.pos[1] + v[1] * a + v[0] * b];
    if (sat(footOf(sp), [q(0, -3), q(12, -3), q(12, 3), q(0, 3)])) out.push('עומד מול הכניסה');
    return out; };
  const svgPlan = () => {
    const P = planNow(); if (!P) return '';
    const W = P.hall.w, D = P.hall.d;
    const grid1 = []; for (let x = 2; x < W; x += 2) if (x % 8) grid1.push(`<line x1="${x}" y1="0" x2="${x}" y2="${D}"/>`); for (let z = 2; z < D; z += 2) if (z % 8) grid1.push(`<line x1="0" y1="${z}" x2="${W}" y2="${z}"/>`);
    const grid = []; for (let x = 8; x < W; x += 8) grid.push(`<line x1="${x}" y1="0" x2="${x}" y2="${D}"/>`); for (let z = 8; z < D; z += 8) grid.push(`<line x1="0" y1="${z}" x2="${W}" y2="${z}"/>`);
    const shapes = P.spaces.map(sp => { const F = footOf(sp), pts = F.map(q => q.map(v => v.toFixed(1)).join(',')).join(' '), cx = F.reduce((t, q) => t + q[0], 0) / 4, cz = F.reduce((t, q) => t + q[1], 0) / 4, on = sp.id === selSp;
      const r = sp.type === 'house' && !sp.tour ? SL.get(sp.slot) : null, full = r && (r.exhibition_id || r.app_slug), c = r ? colourOf(r) : null;
      const cls = sp.type === 'section' ? 'b-s' : sp.tour ? 'b-r' : full ? 'b-h' : 'b-h b-e';
      const label = sp.type === 'section' ? (sp.name || (secOf(sp) || {}).title || 'אגף') : sp.name || (sp.tour ? (appOf(sp.tour) || { title: sp.tour }).title : String(sp.slot));
      const rot = sp.type === 'section' && Math.abs(sp.dir[1]) > Math.abs(sp.dir[0]) ? ` transform="rotate(-90 ${cx.toFixed(1)} ${cz.toFixed(1)})"` : '';
      const ways = (SYm.waysOf ? SYm.waysOf(sp, P) : []).map(g => { const u = [-g.n[1], g.n[0]], h = g.w / 2; return `<line x1="${(g.c[0] - u[0] * h).toFixed(2)}" y1="${(g.c[1] - u[1] * h).toFixed(2)}" x2="${(g.c[0] + u[0] * h).toFixed(2)}" y2="${(g.c[1] + u[1] * h).toFixed(2)}" class="b-way" data-way="${g.wall}"/>`; }).join('');      // (its other doorways: a gap in the outline, as an architect draws one)
      return `<g class="b-g${on ? ' on' : ''}" data-id="${esc(sp.id)}" tabindex="0" role="button" aria-label="${esc(nameOf(sp))}" aria-pressed="${on}"><polygon points="${pts}" class="${cls}"/>${ways}<text x="${cx.toFixed(1)}" y="${(cz + (sp.type === 'house' ? -0.4 : 1)).toFixed(1)}" class="${sp.type === 'section' ? 'b-t' : sp.tour ? 'b-tr' : 'b-n'}"${rot}>${esc(label)}</text>${sp.type === 'house' && !sp.tour ? `<text x="${cx.toFixed(1)}" y="${(cz + 2.1).toFixed(1)}" class="b-nm">${esc(houseName(sp).slice(0, 18))}</text>` : ''}</g>`; }).join('');
    const marks = P.spaces.map(sp => doorMarks(sp, P)).join('');
    const warns = P.spaces.map(sp => { const F = footOf(sp), cx = F.reduce((t, q) => t + q[0], 0) / 4, cz = F.reduce((t, q) => t + q[1], 0) / 4; return warnOf(sp, P).map((w, i) => `<text x="${cx.toFixed(1)}" y="${(cz + 4.2 + i * 2).toFixed(1)}" class="b-warn" direction="rtl">${w}</text>`).join(''); }).join('');
    const S = P.start, ang = Math.atan2(S.look[1] - S.pos[1], S.look[0] - S.pos[0]) * 180 / Math.PI;
    const me = `<g class="b-me" transform="translate(${S.pos[0]} ${S.pos[1]})"><g transform="rotate(${ang.toFixed(0)})"><path d="M1.1 0H3.6M2.8 -0.6L3.7 0L2.8 0.6" class="b-arrow"/><ellipse rx="0.5" ry="0.95"/></g><circle r="0.45"/></g>`;
    const pool = P.pool ? `<rect x="${P.pool[0]}" y="${P.pool[1]}" width="${P.pool[2] - P.pool[0]}" height="${P.pool[3] - P.pool[1]}" rx="1" class="b-p"/>` : '';
    const piers = P.piers.map(([x, z]) => `<rect x="${x - 0.7}" y="${z - 0.7}" width="1.4" height="1.4" class="b-pier"/>`).join('');
    const items = P.stands.map(q => { const on = selIt === 'st:' + q.id, nm = q.show && q.show !== 'none' ? (showsInUse().find(x => x[0] === q.show) || [0, ''])[1] : '';
        return `<g class="b-it b-st${on ? ' on' : ''}" data-it="st:${esc(q.id)}" transform="translate(${q.x} ${q.z}) rotate(${q.rot})" tabindex="0" role="button" aria-label="קוליסה, אורך ${q.len} מ׳"><rect x="${-q.len / 2 - 0.3}" y="-1.1" width="${q.len + 0.6}" height="2.2" class="b-hit"/><rect x="${-q.len / 2}" y="-0.25" width="${q.len}" height="0.5" class="b-stb"/>${faceArt(q)}${on ? `<circle cx="${q.len / 2}" cy="0" r="0.5" class="b-knob" data-knob="1"/><rect x="${-q.len / 2 - 0.35}" y="-0.35" width="0.7" height="0.7" class="b-knob b-len" data-knob="len"/>${faceTags(q)}` : ''}${nm ? `<text x="0" y="-0.7" class="b-itt" transform="rotate(${-q.rot})">${esc(nm.slice(0, 16))}</text>` : ''}</g>`; }).join('')
      + P.objects.map((q, k) => { const w = Math.max(0.8, PED[q[2]] || 0.4) , on = selIt === 'ob:' + k;
        return `<g class="b-it b-pd${on ? ' on' : ''}" data-it="ob:${k}" transform="translate(${q[0]} ${q[1]})" tabindex="0" role="button" aria-label="פדסטל ${PEDN[q[2]] || 'בינוני'}"><rect x="-1" y="-1" width="2" height="2" class="b-hit"/><rect x="${-w / 2}" y="${-w / 2}" width="${w}" height="${w}" class="b-pdb"/>${q[4] && q[4].thumb ? `<image href="${esc(q[4].thumb)}" x="${-w / 2 + 0.08}" y="${-w / 2 + 0.08}" width="${w - 0.16}" height="${w - 0.16}" preserveAspectRatio="xMidYMid meet" class="b-fa"/>` : q[3] === 'none' ? '' : '<circle r="0.18" class="b-pdd"/>'}</g>`; }).join('');
    const ent = `<rect x="${P.entrance.at[0]}" y="${D - 0.6}" width="${P.entrance.at[1] - P.entrance.at[0]}" height="1.2" class="b-ent"/><path d="M${(P.entrance.at[0] + P.entrance.at[1]) / 2} ${D + 1.6}V${D - 1.2}m-0.7 0.8l0.7 -0.9l0.7 0.9" class="b-arrow"/><text x="${(P.entrance.at[0] + P.entrance.at[1]) / 2}" y="${D - 2}" class="b-et">כניסה למוזיאון</text>`;
    return `<svg viewBox="-2 -2 ${W + 4} ${D + 4}" class="mp-svg${placing ? ' placing' : ''}" id="mp-svg" role="group" aria-label="תוכנית הבניין: ${P.spaces.length} מרחבים" dir="ltr"><rect x="0" y="0" width="${W}" height="${D}" class="b-hall"/><g class="b-grid1">${grid1.join('')}</g><g class="b-grid">${grid.join('')}</g>${pool}${piers}${ent}${shapes}${items}${marks}${me}${warns}<g id="mp-ghost"></g></svg>`;
  };
  const studio = () => {
    const P = planNow(); if (!P) return '';
    const nH = P.spaces.filter(s => s.type === 'house').length, nW = P.spaces.filter(s => s.type === 'section').length, sp = P.spaces.find(s => s.id === selSp), it = itemOf(P, selIt);
    return `<section class="mx-studio${bigBoard ? ' full' : ''}" aria-label="תוכנית הבניין">
      <div class="mx-bar"><div class="mx-t"><h2>תוכנית הבניין</h2><span>${P.hall.w} × ${P.hall.d} מ׳ · ${nH} ביתנים · ${nW} אגפי נושא · ${P.stands.length} קוליסות · ${P.objects.length} פדסטלים</span></div><span class="grow"></span>
        <div class="mx-tools" role="toolbar" aria-label="כלי התוכנית"><button type="button" class="tb" id="mp-add">＋ ביתן</button><button type="button" class="tb" id="it-addst" title="קיר חופשי באמצע האולם, עם יצירות על שני צדדיו">＋ קוליסה</button><button type="button" class="tb" id="it-addpd" title="בסיס לפסל או לעבודה בודדת">＋ פדסטל</button><button type="button" class="tb" id="mp-addw" ${SECS.some(x => !inPlan(x)) ? '' : 'disabled'}>＋ אגף נושא</button><i class="sep"></i>
          <button type="button" class="tb ic" id="mp-undo" title="בטל שינוי בתוכנית (Ctrl+Z)" aria-label="בטל" ${pHist.length ? '' : 'disabled'}>↶</button><button type="button" class="tb ic" id="mp-redo" title="שחזר (Ctrl+Shift+Z)" aria-label="שחזר" ${pFut.length ? '' : 'disabled'}>↷</button><i class="sep"></i>
          <button type="button" class="tb" id="mp-full" aria-pressed="${bigBoard}" title="פתח את הלוח על כל המסך">${bigBoard ? '✕ סגור מסך מלא' : '⛶ לוח גדול'}</button><button type="button" class="tb ic" id="mu-help" title="איך עורכים (?)" aria-label="איך עורכים את התוכנית">?</button><button type="button" class="btn p" id="walk-all">היכנס למוזיאון ↗</button></div></div>
      ${placing ? `<div class="mp-place" role="status"><b>${esc(placing.label)}</b><span>לחץ על התוכנית היכן תהיה הדלת${placing.move ? '' : ` (החדר נמשך לכיוון ${esc(placing.dirName)})`}.</span><span id="mp-why" class="muted"></span><span class="grow"></span><button type="button" class="btn" id="mp-cancel">ביטול <kbd>Esc</kbd></button></div>` : ''}
      <div class="mx-grid"><div class="mx-canvas" id="mx-canvas">
          <div class="mx-legend" aria-hidden="true"><span><i class="lg-h"></i>ביתן</span><span><i class="lg-e"></i>ביתן ריק</span><span><i class="lg-r"></i>חלל מקורי</span><span><i class="lg-s"></i>אגף נושא</span><span><i class="lg-k"></i>קוליסה</span><span><i class="lg-d"></i>פדסטל</span></div>
          ${svgPlan()}
          <div class="mx-zoom" role="group" aria-label="זום התוכנית"><button type="button" id="zm-in" title="הגדל (+)" aria-label="הגדל">＋</button><button type="button" id="zm-out" title="הקטן (−)" aria-label="הקטן">−</button><button type="button" id="zm-fit" title="כל הבניין על המסך (0)">התאם</button><span id="zm-pct" aria-live="polite">100%</span></div>
          ${it && !placing ? `<div class="mx-float" id="mx-float" role="toolbar" aria-label="פעולות על ${it.kind === 'st' ? 'הקוליסה' : 'הפדסטל'}"><b>${it.kind === 'st' ? 'קוליסה' : 'פדסטל ' + (PEDN[it.q[2]] || 'בינוני')}</b>${it.kind === 'st' ? '<button type="button" id="it-r15">סובב 15°</button>' : '<button type="button" id="it-sz">גודל</button>'}<button type="button" id="it-dup">שכפל</button><button type="button" class="d" id="it-del">הסר</button></div>` : ''}
          ${sp && !placing && !it ? `<div class="mx-float" id="mx-float" role="toolbar" aria-label="פעולות על ${esc(nameOf(sp))}"><b>${esc(nameOf(sp))}</b><button type="button" id="mp-move">הזז</button><button type="button" id="mp-rot">סובב 90°</button><button type="button" id="mp-ren">שם</button>${sp.type === 'section' || isTour(sp) ? '<button type="button" id="mp-walk">היכנס ↗</button>' : ''}<button type="button" class="d" id="mp-del">הסר</button></div>` : ''}
          <p class="mx-hint">${placing ? '' : sp ? 'Esc מבטל את הבחירה' : 'לחץ על ביתן, אגף, קוליסה או פדסטל כדי לבחור · גלגלת מקרבת · גרור שטח ריק להזיז את התוכנית · גרור קוליסה או פדסטל כדי להזיז אותם'}</p>
        </div>
        <aside class="ip" id="ip" aria-label="פרטי המרחב">${panel()}</aside></div>
      <dialog id="mp-dlg" class="dlg"><form method="dialog" id="mp-f"><h2>ביתן חדש</h2>
        <label class="field">סוג<select id="mp-type"><option value="house">ביתן לתערוכה (מספר חדר חדש)</option><option value="tour">תערוכה של אמן עם החלל המקורי שלה</option>${SECS.filter(x => !inPlan(x)).map(x => `<option value="sec:${esc(x.id)}">אגף נושא: ${esc(x.title)}</option>`).join('')}</select></label>
        <label class="field" id="mp-slugw" hidden>שם התערוכה בקישור (למשל ritual)<input id="mp-slug" type="text" dir="ltr" placeholder="ritual"></label>
        <label class="field">הביתן נמשך לכיוון (הדלת פונה אל הכיכר)<select id="mp-dir"><option value="0">מזרח (ימינה)</option><option value="90">דרום (למטה)</option><option value="180">מערב (שמאלה)</option><option value="270">צפון (למעלה)</option></select></label>
        <p class="muted small" id="mp-err" style="color:#a03020"></p>
        <div class="dlg-b"><button class="btn" value="x">ביטול</button><button class="btn p" id="mp-go" value="go">המשך: בחירת מקום</button></div></form></dialog></section>`;
  };
  // its doorways (22.12, the owner: several openings for big pavilions): the front is the way in; a big space (synth.js WAYS_M2) may open on up to two more walls,
  //   each only where the floor in front of it is free (the same rule as a move: placeWhy)
  const WAYN = { left: 'שמאל', right: 'ימין', back: 'אחורי' };
  const waysOn = sp => (SYm.waysOf ? SYm.waysOf(sp, planNow()) : []).map(g => g.wall);
  const waysCtl = sp => { const ok = SYm.wayWallsOf ? SYm.wayWallsOf(sp) : []; if (!ok.length) return '';
    const on = waysOn(sp); return `<fieldset class="ways" id="pn-ways"><legend>פתחים <small>${1 + on.length} מתוך עד ${SYm.WAYS_MAX} · דלת ${SYm.WAY.w} × ${SYm.WAY.h} מ׳</small></legend>
      <span class="way-b fixed" aria-disabled="true">קדמי · הכניסה</span>${ok.map(w => `<button type="button" class="way-b" data-way="${w}" aria-pressed="${on.includes(w)}">${WAYN[w]}</button>`).join('')}
      <span class="muted small">שמאל וימין כפי שנכנסים בדלת הקדמית.${!Array.isArray(sp.ways) ? ' ברירת המחדל של המרחב.' : ''}</span></fieldset>`; };
  const setWay = (sp, w) => { const on = waysOn(sp), next = on.includes(w) ? on.filter(x => x !== w) : [...on, w];
    if (next.length > SYm.WAYS_MAX - 1) return toast(`עד ${SYm.WAYS_MAX} פתחים, כולל הכניסה`);
    const t = { ...sp, ways: next }, why = whyNot(t, planNow()); if (why) return toast('אי אפשר: ' + why);
    saveSpaces(`${nameOf(sp)}: ${1 + next.length} פתחים`, L => L.map(x => x.id === sp.id ? t : x), true); };
  // the side panel follows the selection: a pavilion's exhibition, an original space, or a themed wing
  const panel = () => {
    const sp = planNow() && planNow().spaces.find(s => s.id === selSp), it = planNow() && itemOf(planNow(), selIt);
    if (it) return itemPanel(it);
    if (sp && sp.type === 'section') { const sec = secOf(sp) || {}, bays = (sec.bays || []).length, works = (sec.bays || []).reduce((t, b) => t + (b.works || []).length, 0);
      return `<div class="ip-h"><div><span class="kind wing">אגף נושא · ${esc(sec.years || '')}</span><h2 dir="auto">${esc(nameOf(sp))}</h2></div><span class="chip ok">בבניין</span></div>
        <p class="muted">${bays ? `${bays} מפרצים · ${works} עבודות. ` : ''}התוכן נבנה על ידי סוכן האוצר; כאן מחליטים אם האגף בבניין, איפה ולאיזה כיוון. גרור אותו בתוכנית כדי להזיז.</p>${waysCtl(sp)}
        <div class="ip-acts"><button type="button" class="btn p wide" id="pn-walk">היכנס לאגף ↗</button><button type="button" class="btn wide" id="pn-move">הזז בתוכנית</button><button type="button" class="btn wide" id="pn-rot">סובב 90°</button><button type="button" class="btn q d wide" id="pn-del">הוצא מהבניין</button></div>`; }
    if (isTour(sp)) { const a = appOf(sp.tour) || { title: sp.tour };
      return `<div class="ip-h"><div><span class="kind">חלל מקורי · ביתן ${sp.slot}</span><h2 dir="auto">${esc(nameOf(sp))}</h2></div><span class="chip ok">בבניין</span></div>
        ${a.cover ? `<div class="pn-im" style="background-image:url('${esc(a.cover)}')"></div>` : ''}<p class="muted">${esc(a.title)}: המבקר נכנס דרך הקשת אל החלל שבו התערוכה הוצגה באמת.</p>
        <div class="ip-acts"><button type="button" class="btn p wide" id="pn-walkall">צפה במוזיאון ↗</button><button type="button" class="btn wide" id="pn-move">הזז בתוכנית</button><button type="button" class="btn wide" id="pn-rot">סובב 90°</button><button type="button" class="btn q d wide" id="pn-del">הוצא מהבניין</button></div>`; }
    return inspector();
  };
  const itemPanel = it => { const q = it.q, num = (id, lab, v, min, max, st) => `<label class="field">${lab}<input type="number" id="${id}" value="${v}" min="${min}" max="${max}" step="${st}" dir="ltr"></label>`;
    if (it.kind === 'st') return `<div class="ip-h"><div><span class="kind">קוליסה</span><h2>קיר חופשי</h2></div></div>
        <p class="muted">קיר שעומד באולם, ולמבקר מותר להקיף אותו. על שני צדדיו תלויות יצירות.</p>
        <div class="two-f">${num('it-x', 'מיקום לרוחב (מ׳)', q.x, 0, 220, 0.25)}${num('it-z', 'מיקום לעומק (מ׳)', q.z, 0, 220, 0.25)}</div>
        <div class="two-f">${num('it-len', 'אורך (מ׳)', q.len, 1, 12, 0.25)}${num('it-h', 'גובה (מ׳)', q.h, 2, 6, 0.1)}</div>
        ${num('it-rot', 'זווית (מעלות)', q.rot, -180, 180, 5)}
        <div class="art-box"><div class="art-t0">מה תלוי עליו <span class="muted small">(האותיות א׳ ו־ב׳ מסומנות על התוכנית)</span></div>
        ${['a', 'b'].map(f => { const L = faceList(q, f), nm = f === 'a' ? 'א׳' : 'ב׳'; return `<div class="art-f"><div class="art-h"><b>צד ${nm}</b><span class="muted small">${L.length ? L.length + ' יצירות' : 'ריק'}</span></div>${L.length ? `<div class="art-s">${L.map((w, i) => `<span class="art-t" style="background-image:url('${esc(w.thumb || w.image)}')" title="${esc(w.title)}"><button type="button" data-rmf="${f}:${i}" aria-label="הסר את ${esc(w.title)}">×</button></span>`).join('')}</div>` : ''}<button type="button" class="btn wide" data-pickf="${f}">${L.length ? 'שנה את היצירות' : 'בחר יצירות'} בצד ${nm}</button></div>`; }).join('')}</div>
        <label class="field">צד בלי יצירות נבחרות: מילוי לפי תערוכה${showSel('it-show', q.show, 'ריקה, בלי יצירות')}</label>
        <button type="button" class="btn wide" id="it-focus">התמקד בתוכנית</button>
        <div class="ip-acts"><button type="button" class="btn wide" id="it-r15">סובב 15°</button><button type="button" class="btn wide" id="it-r90">סובב 90°</button><button type="button" class="btn wide" id="it-dup">שכפל</button><button type="button" class="btn q d wide" id="it-del">הסר מהאולם</button></div>`;
    return `<div class="ip-h"><div><span class="kind">פדסטל</span><h2>בסיס ליצירה בודדת</h2></div></div>
      <p class="muted">עליו עומד חפץ או פסל מתערוכה. בחר איזו תערוכה, או השאר לפי הסדר.</p>
      <div class="two-f">${num('it-x', 'מיקום לרוחב (מ׳)', q[0], 0, 220, 0.25)}${num('it-z', 'מיקום לעומק (מ׳)', q[1], 0, 220, 0.25)}</div>
      <label class="field">גודל<select id="it-size">${Object.keys(PED).map(k => `<option value="${k}"${(q[2] || 'm') === k ? ' selected' : ''}>${PEDN[k]} (${Math.round(PED[k] * 100)} ס״מ)</option>`).join('')}</select></label>
      <div class="art-box"><div class="art-t0">מה עומד עליו</div><div class="art-f">${q[4] ? `<div class="art-one"><span class="art-t big" style="background-image:url('${esc(q[4].thumb || q[4].image)}')"></span><span dir="auto"><b>${esc(q[4].title)}</b><br><span class="muted small">${esc(q[4].show || '')}</span></span><button type="button" id="rm-ob" aria-label="הסר את היצירה מהפדסטל">×</button></div>` : ''}<button type="button" class="btn wide" id="pick-ob">${q[4] ? 'החלף פסל או חפץ' : 'בחר פסל או חפץ'}</button></div></div>
      <label class="field">בלי בחירה: לפי תערוכה${showSel('it-show', q[3], 'ריק, בלי יצירה')}</label>
      <button type="button" class="btn wide" id="it-focus">התמקד בתוכנית</button>
      <div class="ip-acts"><button type="button" class="btn wide" id="it-dup">שכפל</button><button type="button" class="btn q d wide" id="it-del">הסר מהאולם</button></div>`; };
  const wingCard = x => { const on = inPlan(x), sp = on && planNow().spaces.find(s => s.type === 'section' && s.section === x.id), bays = (x.bays || []).length;
    return `<div class="wc${on ? ' on' : ''}${sp && sp.id === selSp ? ' sel' : ''}" data-sec="${esc(x.id)}"><div class="wc-k">אגף נושא${x.years ? ' · ' + esc(x.years) : ''}</div><b dir="auto">${esc(x.title)}</b>
      <div class="wc-bays" aria-hidden="true">${Array.from({ length: Math.max(1, bays) }, () => '<i></i>').join('')}</div>
      <div class="wc-row"><label class="wc-sw"><button type="button" class="sw" role="switch" aria-checked="${on}" data-wing="${esc(x.id)}" aria-label="${esc(x.title)} בבניין"><i></i></button><span>${on ? 'בבניין' : 'לא בבניין'}</span></label><span class="grow"></span>
        ${on ? `<button type="button" class="btn sm" data-sw="${esc(x.id)}">היכנס ↗</button><button type="button" class="btn sm" data-sp="${esc(x.id)}">בתוכנית</button>` : ''}</div></div>`; };
  // ---- the public works standing in the hall (15.12): each in or out of the building with a switch; the plan keeps the list (plan.public), absent = the defaults
  const pubNow = P => Array.isArray(P.public) ? P.public : PW.filter(w => w.default).map(w => ({ id: w.id }));
  const pubOn = id => { const P = planNow(); return !!P && pubNow(P).some(q => q.id === id); };
  const pubCard = w => { const on = pubOn(w.id);
    return `<div class="wc pw${on ? ' on' : ''}"><div class="wc-k">${w.kind === 'fountain' ? 'מזרקה' : 'פסל'} · ${esc(w.year)} · ${esc(w.licence)}</div><b dir="ltr">${esc(w.title)}</b><span class="muted small" dir="ltr">${esc(w.artist)} · ${esc(w.height_m)} m · ${esc(w.place)}</span>
      <div class="wc-row"><label class="wc-sw"><button type="button" class="sw" role="switch" aria-checked="${on}" data-pub="${esc(w.id)}" aria-label="${esc(w.title)} באולם"><i></i></button><span>${on ? 'באולם' : 'לא באולם'}</span></label></div></div>`; };
  const wantCard = w => `<div class="wc pw want"><div class="wc-k">ממתין למקור</div><b dir="ltr">${esc(w.title)}</b><span class="muted small" dir="ltr">${esc(w.source)}</span><span class="muted small">${esc(w.blocked)}</span></div>`;
  const pubSet = (id, on) => { const w = PW.find(x => x.id === id); savePlan(`${w ? w.title : id} ${on ? 'נכנס לאולם' : 'יצא מהאולם'}`, N => { const L = pubNow(N).filter(q => q.id !== id); N.public = on ? [...L, { id }] : L; }); };
  const tourCard = sp => { const a = appOf(sp.tour) || { title: sp.tour };
    return `<div class="rt${sp.id === selSp ? ' sel' : ''}" data-tour="${esc(sp.id)}" tabindex="0" role="button" aria-label="חלל מקורי: ${esc(a.title)}"><div class="rm-im" style="${a.cover ? `background-image:url('${esc(a.cover)}')` : ''}"><span class="rm-n">↗</span><span class="rm-st live">חלל מקורי</span></div><div class="rm-tx"><b dir="auto">${esc(a.title)}</b><span>ביתן ${sp.slot} · קשת אל החלל</span></div></div>`; };
  // ---- the tray: a catalogue of EVERY exhibition the app knows, to browse and to hang (kinds: artists' virtual, real, invented demo, themed wings, the owner's drafts) ----
  const TF = [['all', 'הכל'], ['artist', 'וירטואליות של אמנים'], ['real', 'אמיתיות'], ['demo', 'דמו (בדויות)'], ['wing', 'אגפי נושא'], ['mine', 'שלי']];
  const KN = { artist: 'וירטואלית של אמן', real: 'אמיתית', demo: 'דמו', wing: 'אגף נושא', mine: 'טיוטה שלי' };
  let trayF = sessionStorage.getItem('mu-tray2') || 'all', trayQ = '', trayMore = 48, ART = [];
  if (!TF.some(([k]) => k === trayF)) trayF = 'all';
  const appUrl = hash => location.origin + APP + hash;
  const tourUrl = slug => appUrl(`#/exhibition/${slug}/space`);
  // the art map's shows that are on or coming (real exhibitions at real places; they have no 3D room, so they can be browsed but not hung)
  Promise.all([getj(APP + 'data/art/exhibitions.json', {}), getj(APP + 'data/art/places.json', {})]).then(([x, p]) => {
    const PL = new Map(((p && p.places) || []).map(q => [q.id, q])), t = todayIL();
    ART = ((x && x.shows) || []).filter(q => !q.end || q.end >= t).map(q => ({ kind: 'real', key: 'art:' + q.id, title: q.title || '', by: (PL.get(q.place) || {}).name || '', n: 0, cover: '', when: [q.start, q.end].filter(Boolean).map(dshort).join(' – '), url: appUrl('#/map/place/' + encodeURIComponent(q.place)), why: 'תערוכה ממפת האמנות: אין לה חלל תלת־ממדי, אפשר לעיין בה בלבד' }));
    const g = $('#tray-g'); if (g) paintTray();
  });
  const catalogue = () => {
    const first = a => (a.works || []).find(x => x.thumb || x.image), out = [];
    for (const e of EX) { const w = first(e); out.push({ kind: 'mine', key: 'ex:' + e.id, id: e.id, title: e.title, by: e.curator || '', n: (e.works || []).length, cover: w ? abs(w.thumb || w.image) : '', edit: '#/museum/ex/' + e.id, ok: true }); }
    for (const a of virt) out.push({ kind: 'artist', key: 'app:' + a.slug, slug: a.slug, title: a.title, by: a.by, n: a.n, cover: a.cover, url: tourUrl(a.slug), ok: true });
    for (const a of real) out.push({ kind: 'real', key: 'app:' + a.slug, slug: a.slug, title: a.title, by: a.by || '', n: a.n, cover: a.cover, url: tourUrl(a.slug), ok: true });
    for (const a of apps) out.push({ kind: 'demo', key: 'app:' + a.slug, slug: a.slug, title: a.title, by: a.by || '', n: a.n, cover: a.cover, ok: a.src === 'virtual', url: a.src === 'virtual' ? tourUrl(a.slug) : '', why: 'תערוכת דמו בדויה: האפליקציה לא בונה אותה, אי אפשר לתלות או לפתוח אותה' });
    for (const x of SECS) out.push({ kind: 'wing', key: 'wing:' + x.id, id: x.id, title: x.title, by: x.years || '', n: (x.bays || []).length, cover: '', ok: true });
    return [...out, ...ART];
  };
  const hungAt = c => c.kind === 'wing' ? [] : [...SL.values()].filter(r => (c.slug && r.app_slug === c.slug) || (c.id && c.kind === 'mine' && r.exhibition_id === c.id)).map(r => r.slot).sort((a, b) => a - b);
  const trayCards = () => {
    const q = trayQ.trim().toLowerCase(), all = catalogue(), list = all.filter(c => (trayF === 'all' || c.kind === trayF) && (!q || `${c.title} ${c.by}`.toLowerCase().includes(q)));
    const card = c => {
      const at = hungAt(c), inB = c.kind === 'wing' && inPlan(SECS.find(x => x.id === c.id)), drag = c.ok && /^(app|ex):/.test(c.key);
      const prev = c.kind === 'mine' ? `<a class="btn sm" href="${esc(c.edit)}">פתח לעריכה</a>` : c.kind === 'wing' ? `<button type="button" class="btn sm" data-cprev="${esc(c.key)}"${inB ? '' : ' disabled title="הכנס את האגף לבניין כדי לראות אותו"'}>תצוגה מקדימה</button>` : c.url ? `<a class="btn sm" href="${esc(c.url)}" target="_blank" rel="noopener">תצוגה מקדימה ↗</a>` : `<button type="button" class="btn sm" disabled title="${esc(c.why || '')}">תצוגה מקדימה</button>`;
      const add = c.kind === 'wing' ? `<button type="button" class="btn sm p" data-cadd="${esc(c.key)}">${inB ? 'הוצא מהבניין' : 'הוסף לבניין'}</button>` : c.ok ? `<button type="button" class="btn sm p" data-cadd="${esc(c.key)}">הוסף למוזיאון</button>` : `<button type="button" class="btn sm p" disabled title="${esc(c.why || '')}">הוסף למוזיאון</button>`;
      return `<div class="tc cat" ${drag ? `draggable="true" data-drag="${esc(c.key)}"` : ''}><div class="tc-im" style="${c.cover ? `background-image:url('${esc(c.cover)}')` : ''}"><span class="tc-k ${c.kind}">${KN[c.kind]}</span>${at.length ? `<span class="tc-at">ביתן ${at.join(', ')}</span>` : inB ? '<span class="tc-at">בבניין</span>' : ''}</div>
        <b dir="auto" title="${esc(c.title)}">${esc(c.title)}</b><span dir="auto">${esc([c.by, c.when, c.n ? c.n + (c.kind === 'wing' ? ' חללים' : ' עבודות') : ''].filter(Boolean).join(' · '))}</span><div class="tc-b">${prev}${add}</div></div>`;
    };
    const shown = list.slice(0, trayMore);
    return (shown.map(card).join('') || '<p class="muted">אין כאן תערוכות.</p>') + (list.length > shown.length ? `<button type="button" class="btn tc-more" id="tray-more">הצג עוד ${Math.min(48, list.length - shown.length)} מתוך ${list.length - shown.length}</button>` : '');
  };
  const trayCount = () => { const q = catalogue(), n = k => q.filter(c => k === 'all' || c.kind === k).length; return n; };
  function paintTray() { const g = $('#tray-g'); if (!g) return; g.innerHTML = trayCards(); wireTray(); $$('[data-tf]').forEach(b => { const n = trayCount()(b.dataset.tf); b.querySelector('i').textContent = n; }); }
  // "add to the museum": the owner picks a free pavilion, or one to replace
  function addDlg(c) {
    const P = planNow(), slots = housesOfPlan().filter(sp => !sp.tour).map(sp => sp.slot).sort((a, b) => a - b), nn = nextHouseNo(true);      // only pavilions the building has, and one new
    let d = $('#addd'); if (!d) { d = document.createElement('dialog'); d.id = 'addd'; d.className = 'dlg'; document.body.append(d); }
    d.innerHTML = `<form method="dialog"><h2>הוסף למוזיאון</h2><p class="muted" style="margin:0 0 14px"><b dir="auto">${esc(c.title)}</b> · בחר ביתן פנוי, ביתן שהתערוכה שבו תוחלף, או ביתן חדש שיתווסף לתוכנית הבניין. התערוכה לא תוצג למבקרים עד שתפעיל את המתג בקיר האוצר.</p>
      <div class="add-g">${slots.map(k => { const r = SL.get(k), has = r && (r.exhibition_id || r.app_slug), hasHouse = !P || housesOfPlan().some(sp => sp.slot === k && !sp.tour);
        return `<button type="button" class="add-b${has ? ' full' : ''}" data-k="${k}"><b>ביתן ${k}</b><span dir="auto">${has ? 'תוחלף: ' + esc(title(r)) : 'פנוי'}${hasHouse ? '' : ' · אין ביתן כזה בבניין'}</span></button>`; }).join('')}${nn ? `<button type="button" class="add-b add-new" data-new="${nn}"><b>ביתן חדש (${nn})</b><span>יתווסף לתוכנית הבניין ותיתלה בו התערוכה</span></button>` : ''}</div>
      <div class="dlg-b" style="margin-top:16px"><span class="grow"></span><button class="btn">ביטול <kbd>Esc</kbd></button></div></form>`;
    $$('.add-b[data-k]', d).forEach(b => { b.onclick = ev => { ev.preventDefault(); d.close(); place(+b.dataset.k, c.key); }; });
    $$('.add-b[data-new]', d).forEach(b => { b.onclick = async ev => { ev.preventDefault(); d.close(); const n = +b.dataset.new; if (await addHouse(n, `ביתן ${n} נוסף לבניין, והתערוכה נתלתה בו`)) place(n, c.key); }; });
    d.showModal();
  }
  function wireTray() {
    const cat = new Map(catalogue().map(c => [c.key, c]));
    $$('#tray-g [data-drag]').forEach(e => { e.ondragstart = ev => { ev.dataTransfer.setData('text/plain', e.dataset.drag); ev.dataTransfer.effectAllowed = 'copy'; }; });
    $$('[data-cadd]').forEach(b => { b.onclick = () => { const c = cat.get(b.dataset.cadd); if (!c) return; if (c.kind === 'wing') return inPlan(SECS.find(x => x.id === c.id)) ? wingOut(c.id) : wingIn(c.id); addDlg(c); }; });
    $$('[data-cprev]').forEach(b => { b.onclick = () => { const c = cat.get(b.dataset.cprev); walkWing(planNow().spaces.find(s => s.type === 'section' && s.section === (c && c.id))); }; });
    const m = $('#tray-more'); if (m) m.onclick = () => { trayMore += 48; paintTray(); };
  }
  // ---- the side panel of the curator wall: one pavilion's exhibition, to read and to switch ----
  const textOf = r => { if (!r) return ''; if (r.content && r.content.text) return r.content.text; const e = r.exhibition_id && exOf(r.exhibition_id); if (e && e.text) return e.text; const a = r.app_slug && appOf(r.app_slug); return (a && a.text) || ''; };
  const byOfRow = r => { const e = r.exhibition_id && exOf(r.exhibition_id), a = r.app_slug && appOf(r.app_slug); return e ? e.curator || '' : a ? a.by || ((a.works || []).find(w => w.artist && w.artist.name) || { artist: {} }).artist.name || '' : ''; };
  const exPanel = () => {
    const r = pk != null && SL.get(pk), has = r && (r.exhibition_id || r.app_slug);
    if (pk == null) return '<aside class="wp" id="wp" hidden></aside>';
    if (!has) return `<aside class="wp open" id="wp" aria-label="ביתן ${pk}"><div class="wp-h"><span class="kind">ביתן ${pk}</span><button type="button" class="wp-x" id="wp-x" aria-label="סגור">×</button></div><h2>ביתן ריק</h2><p class="muted">גרור לכאן תערוכה מהמגש, או הוסף אותה משם עם הכפתור "הוסף למוזיאון".</p></aside>`;
    const st = stateOf(r), img = cover(r), text = textOf(r), by = byOfRow(r), a = r.app_slug && appOf(r.app_slug);
    const when = r.from_date || r.to_date ? `${dshort(r.from_date) || '…'} – ${dshort(r.to_date) || '…'}` : 'ללא תאריכים';
    const url = r.app_slug && known(r.app_slug) ? tourUrl(r.app_slug) : appUrl('#/museum');
    return `<aside class="wp open" id="wp" aria-label="התערוכה בביתן ${pk}"><div class="wp-h"><span class="kind">ביתן ${pk}</span><span class="chip ${st.k === 'live' ? 'ok' : st.k === 'draft' ? '' : 'warn'}">${esc(st.t)}</span><span class="grow"></span><button type="button" class="wp-x" id="wp-x" aria-label="סגור">×</button></div>
      <div class="wp-im" style="${img ? `background-image:url('${esc(img)}')` : ''}"></div>
      <h2 dir="auto">${esc(title(r))}</h2>${by ? `<p class="wp-by" dir="auto">${esc(by)}</p>` : ''}
      <div class="wp-row"><span>תאריכים</span><b>${when}</b></div>
      <div class="wp-row"><span>מוצגת למבקרים</span><button type="button" class="sw" id="wp-live" role="switch" aria-checked="${!!r.live}" aria-label="מוצגת למבקרים"><i></i></button></div>
      ${st.k !== 'live' && st.k !== 'draft' && st.k !== 'empty' ? `<p class="wp-why">למה לא מוצגת: ${esc(st.t)}</p>` : ''}
      <h3>טקסט הקיר</h3><div class="wp-text" dir="auto">${text ? esc(text).replace(/\n/g, '<br>') : '<span class="muted">אין טקסט קיר לתערוכה הזאת.</span>'}</div>
      ${!spOfSlot(pk) ? `<button type="button" class="btn p wide" id="wp-addp">הוסף את ביתן ${pk} לתוכנית הבניין</button>` : ''}
      <div class="wp-acts"><a class="btn p wide" id="wp-go" href="${esc(url)}" target="_blank" rel="noopener">היכנס לתערוכה ↗</a><button type="button" class="btn q d wide" id="wp-clear">פנה את הביתן</button></div>
      ${r.exhibition_id ? `<p class="muted small" style="margin:0">טיוטה של הדסק: למבקרים היא נראית בתוך המוזיאון.</p>` : ''}</aside>`;
  };
  function openPanel(k) { pk = pk === k ? null : k; const w = $("#wp"); if (w) w.outerHTML = exPanel(); $$('.rm').forEach(e => e.setAttribute('aria-pressed', +e.dataset.k === pk)); wirePanel(); }
  function wirePanel() {
    const x = $('#wp-x'); if (x) x.onclick = () => openPanel(pk);
    const r = pk != null && SL.get(pk), l = $('#wp-live'); if (l && r) l.onclick = () => { if (r.live) act(`${title(r)} הוסתרה`, [[pk, { live: false }]]); else publish(pk); };
    const ap = $('#wp-addp'); if (ap) ap.onclick = () => addHouse(pk);
    const c = $('#wp-clear'); if (c && r) c.onclick = () => { const k = pk; pk = null; act(`ביתן ${k} פונה`, [[k, null]]); };
  }
  const wall = () => {
    const live = [...SL.values()].filter(s => s.live).length, P = planNow(), slots = wallSlots(), empty = slots.filter(k => { const r = SL.get(k); return !r || !(r.exhibition_id || r.app_slug); }).length;
    const tours = P ? P.spaces.filter(isTour) : [], nW = P ? P.spaces.filter(s => s.type === 'section').length : 0;
    return `<section class="mx-wall" aria-label="קיר האוצר">
      <div class="wall-h"><div><h2>קיר האוצר</h2><p>מה תלוי בכל ביתן, אילו אגפים בבניין, ומה אפשר לתלות.</p></div><div class="wall-stats"><div><b>${live}</b><span>מוצגות</span></div><div><b>${empty}</b><span>ביתנים ריקים</span></div><div><b>${nW}</b><span>אגפי נושא</span></div></div></div>
      <div class="wall-s"><h3>ביתנים <small>גרור ביתן על ביתן כדי להחליף · גרור תערוכה מהמגש אל ביתן</small></h3>
        <div class="wall-g">${slots.map(room).join('')}${tours.map(tourCard).join('')}</div></div>
      <div class="wall-s"><h3>אגפי נושא <small>אגפי המוזיאון עצמו (היסטוריה: רנסנס, בארוק…), נבנים על ידי סוכן האוצר · מתג מכניס או מוציא מהבניין</small></h3>
        <div class="wing-g">${SECS.map(wingCard).join('') || '<p class="muted">עוד אין אגפי נושא.</p>'}</div></div>
      <div class="wall-s"><h3>יצירות במרחב הציבורי <small>סריקות פתוחות של יצירות מפורסמות ממרחבים ציבוריים, בגודלן האמיתי, באולם הגדול · מתג מכניס או מוציא · יצירה חדשה נבנית בצינור studio/tools/artwork3d</small></h3>
        <div class="wing-g">${PW.map(pubCard).join('') || '<p class="muted">עוד אין יצירות.</p>'}${PWANT.map(wantCard).join('')}</div></div>
      <section class="tray"><div class="tray-h"><h3>מגש התערוכות <small>כל התערוכות של האפליקציה: עיין, ראה בתצוגה מקדימה, והחלט מה נכנס למוזיאון</small></h3><span class="grow"></span><input type="search" id="tray-q" class="tray-q" placeholder="חיפוש לפי שם או אמן" aria-label="חיפוש" value="${esc(trayQ)}"><a class="btn p" href="#/museum/ex/new">תערוכה חדשה <kbd>N</kbd></a></div>
        <div class="chips" role="tablist" aria-label="סינון לפי סוג">${TF.map(([k, t]) => `<button type="button" class="chip-f" role="tab" aria-selected="${trayF === k}" data-tf="${k}">${t} <i>${trayCount()(k)}</i></button>`).join('')}</div>
        <div class="tray-g" id="tray-g">${trayCards()}</div></section>
      ${exPanel()}</section>`;
  };
  // a themed wing in or out of the building: in at its own place when it is free, else the owner picks a place on the plan
  const wingIn = id => { const sec = SECS.find(x => x.id === id), B = SYm.planOf(null).spaces.find(x => x.section === id), d0 = sec && sec.door ? { door: [sec.door.x, sec.door.z], dir: sec.door.o } : null;
    const sp = { id, type: 'section', section: id, door: (B || d0 || { door: [14, 47] }).door, dir: (B || d0 || { dir: [0, -1] }).dir, ...(B && B.foot ? { foot: B.foot } : {}) }, P = planNow();      // (foot: a wing of its own shape, the Sistine room)
    if (!whyNot(sp, P)) return saveSpaces(`${sec ? sec.title : id} נכנס לבניין`, L => [...L.filter(s => !(s.type === 'section' && s.section === id)), sp]);
    placing = { sp, label: `${sec ? sec.title : id}: המקום המקורי תפוס`, dirName: '' }; selSp = null; draw(true); $('#mx-canvas').scrollIntoView({ block: 'start', behavior: 'smooth' }); };
  const wingOut = id => { const sp = planNow().spaces.find(s => s.type === 'section' && s.section === id); if (!sp) return; if (selSp === sp.id) selSp = null; saveSpaces(`${nameOf(sp)} יצא מהבניין`, L => SYm.planOf(null).spaces.some(x => x.type === 'section' && x.section === id) ? L.map(s => s.id === sp.id ? { ...s, enabled: false } : s) : L.filter(s => s.id !== sp.id)); };      // (a wing of the base plan stays in the description, switched off: else the app would bring it back by itself)
  const pickSp = id => { selIt = null; selSp = selSp === id ? null : id; const sp = selSp && planNow().spaces.find(s => s.id === selSp); if (sp && sp.type === 'house' && !sp.tour) sel = sp.slot; draw(true); };
  function placeFloat() {                                                        // the floating tools sit just above the selected space
    const f = $('#mx-float'), g = selIt ? $('.b-it.on') : selSp && $(`.b-g[data-id="${CSS.escape(selSp)}"]`), cv = $('#mx-canvas'); if (!f || !g || !cv) return;
    const b = g.getBoundingClientRect(), c = cv.getBoundingClientRect(), fw = f.offsetWidth, fh = f.offsetHeight;
    let x = b.left + b.width / 2 - c.left - fw / 2, y = b.top - c.top - fh - 10; if (y < 8) y = b.bottom - c.top + 10;
    f.style.left = Math.max(8, Math.min(c.width - fw - 8, x)) + 'px'; f.style.top = y + 'px'; }
  // ---- zoom and pan of the plan: the svg's viewBox follows `view` (the centre and the width shown, in metres); null = the whole building fits ----
  const planSvg = () => $('#mp-svg');
  const fitW = svg => { const P = planNow(), r = svg.getBoundingClientRect(), bw = P.hall.w + 4, bh = P.hall.d + 4; return r.width && r.height ? Math.max(bw, bh * r.width / r.height) : bw; };
  const curView = svg => view || { cx: planNow().hall.w / 2, cy: planNow().hall.d / 2, w: fitW(svg) };
  const clampView = v => { const P = planNow(); return { w: v.w, cx: Math.min(P.hall.w + 2, Math.max(-2, v.cx)), cy: Math.min(P.hall.d + 2, Math.max(-2, v.cy)) }; };
  function applyView() {
    const svg = planSvg(), P = planNow(); if (!svg || !P) return; const r = svg.getBoundingClientRect(), fw = fitW(svg);
    if (!view || !r.width) svg.setAttribute('viewBox', `-2 -2 ${P.hall.w + 4} ${P.hall.d + 4}`);
    else { const h = view.w * r.height / r.width; svg.setAttribute('viewBox', `${(view.cx - view.w / 2).toFixed(3)} ${(view.cy - h / 2).toFixed(3)} ${view.w.toFixed(3)} ${h.toFixed(3)}`); }
    const z = view ? fw / view.w : 1; svg.dataset.z = z.toFixed(2); svg.classList.toggle('fine', z >= 2.2); const lab = $('#zm-pct'); if (lab) lab.textContent = Math.round(z * 100) + '%'; placeFloat(); }
  function zoomAt(f, clientX, clientY) {                                         // f > 1 closer; the point under the cursor stays under it
    const svg = planSvg(), m = svg && svg.getScreenCTM(); if (!m) return; const r = svg.getBoundingClientRect(), fw = fitW(svg), v = curView(svg);
    const p = new DOMPoint(clientX ?? r.left + r.width / 2, clientY ?? r.top + r.height / 2).matrixTransform(m.inverse());
    const w = Math.min(fw, Math.max(6, v.w / f)); if (w >= fw * 0.999) { view = null; return applyView(); }
    const h0 = v.w * r.height / r.width, h = w * r.height / r.width, fx = (p.x - (v.cx - v.w / 2)) / v.w, fy = (p.y - (v.cy - h0 / 2)) / h0;
    view = clampView({ cx: p.x - fx * w + w / 2, cy: p.y - fy * h + h / 2, w }); applyView(); }
  const fitView = () => { view = null; applyView(); };
  function focusAt(x, z, w = 14) { const svg = planSvg(); if (!svg) return; view = clampView({ cx: x, cy: z, w: Math.min(w, fitW(svg)) }); applyView(); }
  const focusSel = () => { const it = itemOf(planNow(), selIt); if (!it) return; focusAt(...(it.kind === 'st' ? [it.q.x, it.q.z, Math.max(10, it.q.len * 2.2)] : [it.q[0], it.q[1], 9])); };
  function initZoom(svg) {
    applyView();
    svg.addEventListener('wheel', e => { e.preventDefault(); const dy = e.deltaY * (e.deltaMode === 1 ? 16 : 1); zoomAt(Math.exp(-dy * (e.ctrlKey ? 0.012 : 0.0016)), e.clientX, e.clientY); }, { passive: false });
    const ptrs = new Map(); let moved = 0, swallow = false, pd = 0;
    svg.addEventListener('pointerdown', e => { if (e.target.closest('.b-g,.b-it') || (e.button && e.button !== 1)) return; ptrs.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; });
    svg.addEventListener('pointermove', e => { const prev = ptrs.get(e.pointerId); if (!prev) return; ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pd) zoomAt(d / pd, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pd = d; swallow = true; return; }
      pd = 0; const dx = e.clientX - prev[0], dy = e.clientY - prev[1]; moved += Math.abs(dx) + Math.abs(dy); if (moved < 6 || !view) return;
      if (!swallow) { swallow = true; try { svg.setPointerCapture(e.pointerId); } catch {} svg.classList.add('panning'); }
      const r = svg.getBoundingClientRect(), u = view.w / r.width; view = clampView({ ...view, cx: view.cx - dx * u, cy: view.cy - dy * u }); applyView(); });
    const up = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pd = 0; if (!ptrs.size) { svg.classList.remove('panning'); setTimeout(() => { swallow = false; }, 60); } };
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    svg.addEventListener('click', e => { if (swallow) { e.stopPropagation(); e.preventDefault(); swallow = false; } }, true);      // (a drag that moved the plan is not a click on it)
    const z = (id, f) => { const b = $(id); if (b) b.onclick = f; }; z('#zm-in', () => zoomAt(1.4)); z('#zm-out', () => zoomAt(1 / 1.4)); z('#zm-fit', fitView);
  }
  // ---- choosing art: a dialog with the works of the exhibitions hung in the pavilions (and all the others), with thumbnails ----
  const normW = (w, show) => ({ id: String(w.id ?? w.slug ?? w.title ?? ''), title: w.title || '', artist: (w.artist && w.artist.name) || (typeof w.artist === 'string' ? w.artist : '') || '', year: w.year ? String(w.year) : '', image: abs(w.image || w.thumb), thumb: abs(w.thumb || w.image), width: +w.width || null, height: +w.height || null, kind: w.kind === 'object' ? 'object' : 'work', show: show || '' });
  const sourcesOf = () => { const out = [], seen = new Set();
    const add = (key, t, sub, ws) => { if (seen.has(key)) return; seen.add(key); const L = (ws || []).filter(w => w && (w.image || w.thumb)).map(w => normW(w, t)); if (L.length) out.push({ key, title: t || key, sub, works: L }); };
    for (const k of wallSlots()) { const r = SL.get(k); if (!r) continue; if (r.exhibition_id) { const e = exOf(r.exhibition_id); if (e) add('ex:' + e.id, e.title, 'ביתן ' + k, e.works); } else if (r.app_slug) { const a = appOf(r.app_slug); if (a) add('app:' + a.slug, a.title, 'ביתן ' + k, a.works); } }
    for (const e of EX) add('ex:' + e.id, e.title, 'טיוטה', e.works);
    for (const a of [...virt, ...real, ...apps]) add('app:' + a.slug, a.title, '', a.works);
    return out; };
  const packW = w => ({ id: w.id, title: w.title, artist: w.artist, year: w.year, image: w.image, thumb: w.thumb, width: w.width, height: w.height, show: w.show });
  function pickWorks({ title: head, multi, chosen = [], objects = false, onDone }) {
    let d = $('#pkd'); if (!d) { d = document.createElement('dialog'); d.id = 'pkd'; d.className = 'dlg pk'; document.body.append(d); }
    const S = sourcesOf(), same = (a, b) => a.id === b.id && a.image === b.image; let cur = (S.find(s => /^ביתן/.test(s.sub) && (!objects || s.works.some(w => w.kind === 'object'))) || { key: '__all' }).key, q = '', more = 60, list = chosen.map(w => ({ ...w })), shown = [];
    d.innerHTML = `<form method="dialog" class="pk-f"><h2>${esc(head)}</h2>
      <div class="pk-bar"><label class="field">מקור<select id="pk-src">${S.map(s => `<option value="${esc(s.key)}">${esc((s.sub ? s.sub + ' · ' : '') + s.title)} (${s.works.length})</option>`).join('')}<option value="__all">כל היצירות מכל התערוכות</option></select></label>
        <label class="field">חיפוש<input type="search" id="pk-q" placeholder="שם יצירה או אמן"></label><label class="pk-chk"><input type="checkbox" id="pk-obj"> רק פסלים וחפצים</label></div>
      ${multi ? '<div class="pk-sel" id="pk-sel" aria-label="נבחרו"></div>' : ''}<div class="pk-g" id="pk-g" role="list"></div>
      <div class="dlg-b">${multi ? '<button type="button" class="btn" id="pk-clear">נקה הכל</button>' : '<button type="button" class="btn" id="pk-none">בלי יצירה</button><button type="button" class="btn" id="pk-auto">לפי הסדר (אוטומטי)</button>'}<span class="grow"></span><button class="btn" value="x">ביטול <kbd>Esc</kbd></button>${multi ? '<button class="btn p" value="ok" id="pk-ok">שמור</button>' : ''}</div></form>`;
    let only = objects && (cur === '__all' ? S : S.filter(s => s.key === cur)).some(s => s.works.some(w => w.kind === 'object'));      // (only sculptures and objects first, when this source has any)
    $('#pk-obj', d).checked = only; $('#pk-src', d).value = cur;
    const pool = () => { const base = cur === '__all' ? S.flatMap(s => s.works) : (S.find(s => s.key === cur) || { works: [] }).works, t = q.trim().toLowerCase(); return base.filter(w => (!only || w.kind === 'object') && (!t || `${w.title} ${w.artist} ${w.show}`.toLowerCase().includes(t))); };
    const paint = () => { const all = pool(); shown = all.slice(0, more);
      $('#pk-g', d).innerHTML = (shown.map((w, i) => `<button type="button" class="pk-w" role="listitem" data-i="${i}" aria-pressed="${list.some(x => same(x, w))}"><span class="pk-im" style="background-image:url('${esc(w.thumb)}')"></span><b dir="auto">${esc(w.title || '—')}</b><span class="muted small" dir="auto">${esc([w.artist, w.kind === 'object' ? 'פסל / חפץ' : ''].filter(Boolean).join(' · ') || w.show)}</span></button>`).join('') || '<p class="muted">אין כאן יצירות. נסה מקור אחר או נקה את החיפוש.</p>') + (all.length > shown.length ? `<button type="button" class="btn" id="pk-more">הצג עוד ${all.length - shown.length}</button>` : '');
      $$('.pk-w', d).forEach(b => { b.onclick = () => { const w = shown[+b.dataset.i]; if (!multi) { d.close(); return onDone({ work: packW(w) }); }
        const k = list.findIndex(x => same(x, w)); if (k >= 0) list.splice(k, 1); else if (list.length < 6) list.push(packW(w)); else toast('אפשר עד 6 יצירות בצד אחד'); paint(); }; });
      const mo = $('#pk-more', d); if (mo) mo.onclick = () => { more += 60; paint(); };
      const sl = $('#pk-sel', d); if (sl) { sl.innerHTML = list.length ? list.map((w, i) => `<span class="art-t" style="background-image:url('${esc(w.thumb || w.image)}')" title="${esc(w.title)}"><button type="button" data-x="${i}" aria-label="הסר את ${esc(w.title)}">×</button></span>`).join('') : '<span class="muted small">עוד לא נבחרו יצירות. לחץ על יצירה כדי להוסיף אותה (עד 6).</span>';
        $$('[data-x]', sl).forEach(b => { b.onclick = () => { list.splice(+b.dataset.x, 1); paint(); }; }); } };
    $('#pk-src', d).onchange = e => { cur = e.target.value; more = 60; paint(); }; $('#pk-q', d).oninput = e => { q = e.target.value; more = 60; paint(); }; $('#pk-obj', d).onchange = e => { only = e.target.checked; more = 60; paint(); };
    if (multi) { $('#pk-clear', d).onclick = () => { list = []; paint(); }; $('#pk-ok', d).onclick = ev => { ev.preventDefault(); d.close(); onDone({ list }); }; }
    else { $('#pk-none', d).onclick = () => { d.close(); onDone({ none: true }); }; $('#pk-auto', d).onclick = () => { d.close(); onDone({ auto: true }); }; }
    paint(); d.showModal(); }
  const pedOf = (q, o = {}) => { const m = { x: q[0], z: q[1], size: q[2] || 'm', show: q[3] || '', obj: q[4], ...o }, a = [m.x, m.z, m.size]; if (m.show || m.obj) a.push(m.show || ''); if (m.obj) a.push(m.obj); return a; };      // a pedestal: [x, z, size, show, object]
  const ask = (head, text, okLabel) => new Promise(res => { let d = $('#askd'); if (!d) { d = document.createElement('dialog'); d.id = 'askd'; d.className = 'dlg'; document.body.append(d); }
    d.innerHTML = `<form method="dialog"><h2>${esc(head)}</h2><p class="muted" style="margin:0 0 14px">${esc(text)}</p><div class="dlg-b"><span class="grow"></span><button class="btn" value="x">ביטול <kbd>Esc</kbd></button><button class="btn p" value="ok" id="ask-ok">${esc(okLabel)}</button></div></form>`;
    d.returnValue = ''; d.onclose = () => res(d.returnValue === 'ok'); d.showModal(); });
  // ---- the building and the wall are one: the next pavilion number, a pavilion put in a free place next to the others ----
  const hungRow = n => { const r = SL.get(n); return !!r && !!(r.exhibition_id || r.app_slug); };
  const nextHouseNo = avoidHung => { const used = new Set(planNow().spaces.map(s => s.slot).filter(Boolean)); for (let n = 1; n <= 48; n++) if (!used.has(n) && !(avoidHung && hungRow(n))) return n; return 0; };
  const autoHouse = n => { const P = planNow(), doors = P.spaces.filter(s => s.type === 'house' && !s.tour).map(s => s.door); let id = 'house-' + n, best = null, bd = 1e9; while (P.spaces.some(s => s.id === id)) id += 'b';
    for (const dir of [270, 90, 0, 180]) for (let x = 2; x < P.hall.w - 1; x++) for (let z = 2; z < P.hall.d - 1; z++) {
      const d = doors.length ? Math.min(...doors.map(q => Math.hypot(q[0] - x, q[1] - z))) : Math.hypot(x - P.hall.w / 2, z - P.hall.d / 2); if (d >= bd) continue;
      const sp = { id, type: 'house', slot: n, door: [x, z], dir }; if (!whyNot(sp, P)) { best = sp; bd = d; } }
    return best; };
  const addHouse = async (n, label) => { const sp = autoHouse(n); if (!sp) { toast('אין מקום פנוי בבניין לביתן חדש. הזז או הסר מרחב אחר'); return false; }
    selSp = sp.id; selIt = null; sel = n; return saveSpaces(label || `ביתן ${n} נוסף לתוכנית הבניין`, L => [...L, sp], true); };
  const wallSlots = () => { const P = planNow(), tours = new Set(P ? P.spaces.filter(isTour).map(s => s.slot) : []);
    return [...new Set([1, 2, 3, 4, 5, 6, 7, 8, ...extraSlots(), ...[...SL.values()].filter(r => r.exhibition_id || r.app_slug).map(r => r.slot).filter(k => k >= 1 && k <= 64 && !tours.has(k))])].sort((a, b) => a - b); };
  function wireBase() {
    const svg = $('#mp-svg'); if (!svg) return;
    const pt = e => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [Math.round(p.x), Math.round(p.y)]; };
    $$('.b-g').forEach(g => { g.onclick = ev => { if (placing) return; ev.stopPropagation(); if (dragged) { dragged = false; return; } pickSp(g.dataset.id); }; g.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pickSp(g.dataset.id); } }; });
    // the selected space follows the pointer (a pavilion, a wing, the Sistine room): its outline green where it may stand, red with the reason where it may not; let go to place it
    $$('.b-g.on').forEach(g => { g.onpointerdown = ev => { if (placing || ev.button) return; const P0 = planNow(), sp = P0.spaces.find(s => s.id === g.dataset.id); if (!sp) return;
      ev.stopPropagation(); ev.preventDefault(); const svgP = e => { const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [q.x, q.y]; }, p0 = svgP(ev); let now = null, why = null;
      try { g.setPointerCapture(ev.pointerId); } catch {}
      g.onpointermove = e => { const p = svgP(e), dx = p[0] - p0[0], dz = p[1] - p0[1]; if (!now && Math.hypot(dx, dz) < 0.4) return;
        now = { ...sp, door: [snap(sp.door[0] + dx), snap(sp.door[1] + dz)] }; why = whyNot(now, P0); g.style.opacity = '0.35';
        $('#mp-ghost').innerHTML = `<polygon points="${footOf(now).map(q => q.join(',')).join(' ')}" class="${why ? 'b-bad' : 'b-ok'}"/><text x="${now.door[0].toFixed(1)}" y="${(now.door[1] - 1.2).toFixed(1)}" class="b-gw">${esc(why ? 'לא כאן: ' + why : 'אפשר')}</text>` + doorMarks(now, P0); };
      g.onpointerup = e => { g.onpointermove = g.onpointerup = null; try { g.releasePointerCapture(e.pointerId); } catch {} g.style.opacity = ''; $('#mp-ghost').innerHTML = '';
        if (!now) return; dragged = true; setTimeout(() => { dragged = false; }, 80);
        if (why) { toast('אי אפשר כאן: ' + why); return; } saveSpaces(`${nameOf(sp)} הוזז`, L => L.map(x => x.id === sp.id ? now : x), true); }; }; });
    $$('#pn-ways [data-way]').forEach(b => { b.onclick = () => { const sp = planNow().spaces.find(s => s.id === selSp); if (sp) setWay(sp, b.dataset.way); }; });
    svg.addEventListener('click', () => { if (!placing && (selSp || selIt)) { selSp = null; selIt = null; draw(true); } });
    initZoom(svg); placeFloat();
    // the hall's coulisses and pedestals: pick, drag (snaps to a quarter metre), turn by the knob, edit by number
    const cur2 = () => itemOf(planNow(), selIt);
    const svgPt = e => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [p.x, p.y]; };
    const mkOf = (it, x, z) => it.kind === 'st' ? { ...it.q, x, z } : [x, z, ...it.q.slice(2)];
    $$('.b-it').forEach(g => {
      const id = g.dataset.it;
      g.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); selIt = selIt === id ? null : id; selSp = null; draw(true); } };
      g.onclick = ev => ev.stopPropagation(); g.ondblclick = ev => { ev.stopPropagation(); selIt = id; selSp = null; draw(true); focusSel(); };
      g.onpointerdown = ev => { if (placing || ev.button) return; ev.stopPropagation(); ev.preventDefault();
        const it = itemOf(planNow(), id); if (!it) return; const knob = ev.target.dataset && ev.target.dataset.knob, p0 = svgPt(ev), a0 = it.kind === 'st' ? [it.q.x, it.q.z] : [it.q[0], it.q[1]]; let moved = false, now = a0, rot = it.kind === 'st' ? it.q.rot : 0, len = it.kind === 'st' ? it.q.len : 0;
        g.setPointerCapture(ev.pointerId);
        g.onpointermove = e => { const p = svgPt(e);
          if (knob === 'len' && it.kind === 'st') { const a = rad(it.q.rot); len = Math.min(12, Math.max(1, Math.round(Math.abs((p[0] - a0[0]) * Math.cos(a) + (p[1] - a0[1]) * Math.sin(a)) * 2 * 4) / 4)); moved = true;
            const hit = g.querySelector('.b-hit'), bar = g.querySelector('.b-stb'), kn = g.querySelector('.b-len'); hit.setAttribute('x', -len / 2 - 0.3); hit.setAttribute('width', len + 0.6); bar.setAttribute('x', -len / 2); bar.setAttribute('width', len); if (kn) kn.setAttribute('x', -len / 2 - 0.35); return; }
          if (knob && it.kind === 'st') { let r = Math.atan2(p[1] - a0[1], p[0] - a0[0]) * 180 / Math.PI; r = e.shiftKey ? r : Math.round(r / 5) * 5; rot = r; moved = true; g.setAttribute('transform', `translate(${a0[0]} ${a0[1]}) rotate(${rot})`); return; }
          const dx = p[0] - p0[0], dz = p[1] - p0[1]; if (!moved && Math.hypot(dx, dz) < 0.3) return; moved = true; now = [snap(a0[0] + dx), snap(a0[1] + dz)];
          g.setAttribute('transform', `translate(${now[0]} ${now[1]})${it.kind === 'st' ? ` rotate(${it.q.rot})` : ''}`); };
        g.onpointerup = e => { g.onpointermove = g.onpointerup = null; try { g.releasePointerCapture(e.pointerId); } catch {}
          if (!moved) { selIt = selIt === id ? null : id; selSp = null; draw(true); return; }
          const P = planNow(), nq = knob === 'len' && it.kind === 'st' ? { ...it.q, len } : knob && it.kind === 'st' ? { ...it.q, rot: Math.round(rot) } : mkOf(it, ...now), why = itemWhy(P, it.kind, nq);
          if (why) { toast('אי אפשר כאן: ' + why); draw(true); return; }
          selIt = id; savePlan(it.kind === 'st' ? 'הקוליסה הוזזה' : 'הפדסטל הוזז', N => { if (it.kind === 'st') N.stands = N.stands.map(x => x.id === it.q.id ? nq : x); else N.objects[it.k] = nq; }, true); }; };
    });
    const edit = (label, f) => { const it = cur2(); if (!it) return Promise.resolve(); const nq = f(it); const why = itemWhy(planNow(), it.kind, nq); if (why) { toast('אי אפשר: ' + why); draw(true); return Promise.resolve(); }
      return savePlan(label, N => { if (it.kind === 'st') N.stands = N.stands.map(x => x.id === it.q.id ? nq : x); else N.objects[it.k] = nq; }, true); };
    const nv = (id, d) => { const e = $(id), v = e ? parseFloat(e.value) : NaN; return isFinite(v) ? v : d; };
    const bind = (id, f) => { const e = $(id); if (e) e.onchange = () => f(e.value); };
    bind('#it-x', v => edit('הוזז', it => it.kind === 'st' ? { ...it.q, x: snap(nv('#it-x', it.q.x)) } : [snap(nv('#it-x', it.q[0])), it.q[1], ...it.q.slice(2)]));
    bind('#it-z', v => edit('הוזז', it => it.kind === 'st' ? { ...it.q, z: snap(nv('#it-z', it.q.z)) } : [it.q[0], snap(nv('#it-z', it.q[1])), ...it.q.slice(2)]));
    bind('#it-len', v => edit('האורך עודכן', it => ({ ...it.q, len: Math.min(12, Math.max(1, nv('#it-len', it.q.len))) })));
    bind('#it-h', v => edit('הגובה עודכן', it => ({ ...it.q, h: Math.min(6, Math.max(2, nv('#it-h', it.q.h))) })));
    bind('#it-rot', v => edit('הזווית עודכנה', it => ({ ...it.q, rot: Math.round(Math.min(180, Math.max(-180, nv('#it-rot', it.q.rot)))) })));
    bind('#it-size', v => edit('הגודל עודכן', it => pedOf(it.q, { size: v })));
    bind('#it-show', v => edit('התוכן עודכן', it => { if (it.kind === 'st') { const y = { ...it.q }; if (v) y.show = v; else delete y.show; return y; } return pedOf(it.q, { show: v }); }));
    // the art on a coulisse's faces and on a pedestal (kept in the plan: stand.works = { a: [work], b: [work] }, pedestal[4] = the object)
    $$('[data-pickf]').forEach(b => { b.onclick = () => { const it = cur2(), f = b.dataset.pickf; if (!it || it.kind !== 'st') return;
      pickWorks({ title: `יצירות על הקוליסה, צד ${f === 'a' ? 'א׳' : 'ב׳'}`, multi: true, chosen: faceList(it.q, f), onDone: r => setFace(f, r.list) }); }; });
    $$('[data-rmf]').forEach(b => { b.onclick = ev => { ev.stopPropagation(); const it = cur2(), [f, i] = b.dataset.rmf.split(':'); if (!it) return; const L = faceList(it.q, f).slice(); L.splice(+i, 1); setFace(f, L); }; });
    const setFace = (f, L) => edit('היצירות על הקוליסה עודכנו', it => { const y = { ...it.q }, w = { ...(y.works || {}) }; if (L.length) w[f] = L; else delete w[f]; if (Object.keys(w).length) y.works = w; else delete y.works; return y; });
    const pb = $('#pick-ob'); if (pb) pb.onclick = () => { const it = cur2(); if (!it || it.kind !== 'ob') return;
      pickWorks({ title: 'מה עומד על הפדסטל', multi: false, objects: true, chosen: [], onDone: r => edit('הפדסטל עודכן', it2 => r.work ? pedOf(it2.q, { obj: { id: r.work.id, title: r.work.title, image: r.work.image, thumb: r.work.thumb, w: r.work.width || 30, h: r.work.height || 40, show: r.work.show }, show: '' }) : pedOf(it2.q, { obj: undefined, show: r.none ? 'none' : '' })) }); };
    const ro = $('#rm-ob'); if (ro) ro.onclick = ev => { ev.stopPropagation(); edit('היצירה הוסרה מהפדסטל', it => pedOf(it.q, { obj: undefined })); };
    const turn = d => edit('הקוליסה סובבה', it => ({ ...it.q, rot: ((Math.round(it.q.rot + d) + 540) % 360) - 180 }));
    const onI = (id, f) => $$(`[id="${id.slice(1)}"]`).forEach(e => { e.onclick = ev => { ev.stopPropagation(); f(); }; });      // (the floating tools and the side panel carry the same buttons)
    onI('#it-r15', () => turn(15)); onI('#it-r90', () => turn(90));
    onI('#it-sz', () => edit('הגודל עודכן', it => { const ks = Object.keys(PED), n = ks[(ks.indexOf(it.q[2] || 'm') + 1) % ks.length]; return pedOf(it.q, { size: n }); }));
    onI('#it-focus', focusSel);
    onI('#it-del', () => { const it = cur2(); if (!it) return; selIt = null; savePlan(it.kind === 'st' ? 'הקוליסה הוסרה' : 'הפדסטל הוסר', N => { if (it.kind === 'st') N.stands = N.stands.filter(x => x.id !== it.q.id); else N.objects.splice(it.k, 1); }); });
    onI('#it-dup', () => { const it = cur2(); if (!it) return; const P = planNow(), mk = (x, z) => it.kind === 'st' ? { ...it.q, id: 'st-' + Date.now().toString(36), x, z } : [x, z, ...it.q.slice(2)];
      const at = it.kind === 'st' ? [it.q.x, it.q.z] : [it.q[0], it.q[1]]; let q = null;
      for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2], [3, 3], [-3, -3], [4, 0], [0, 4]]) { const t = mk(snap(at[0] + dx), snap(at[1] + dz)); if (!itemWhy(P, it.kind, t)) { q = t; break; } }
      if (!q) return toast('אין מקום פנוי ליד'); const n = it.kind === 'st' ? 'st:' + q.id : 'ob:' + P.objects.length;
      selIt = n; savePlan('שוכפל', N => { if (it.kind === 'st') N.stands.push(q); else N.objects.push(q); }, true); });
    const addItem = kind => { const P = planNow(); if ((kind === 'st' ? P.stands : P.objects).length >= 24) return toast('אפשר עד 24');
      const q = freeSpot(P, kind, (x, z) => kind === 'st' ? { id: 'st-' + Date.now().toString(36), x, z, len: 4, rot: 0, h: 3.2 } : [x, z, 'm']);
      selSp = null; selIt = kind === 'st' ? 'st:' + q.id : 'ob:' + P.objects.length; savePlan(kind === 'st' ? 'קוליסה נוספה' : 'פדסטל נוסף', N => { if (kind === 'st') N.stands.push(q); else N.objects.push(q); }, true); };
    const on0 = (id, f) => { const e = $(id); if (e) e.onclick = f; };
    on0('#it-addst', () => addItem('st')); on0('#it-addpd', () => addItem('ob'));
    on0('#mp-full', () => { bigBoard = !bigBoard; document.body.classList.toggle('mx-big', bigBoard); draw(true); });
    const cur = () => planNow().spaces.find(s => s.id === selSp);
    const del = async () => { const sp = cur(); if (!sp) return; const hung = sp.type === 'house' && !sp.tour && hungRow(sp.slot) ? SL.get(sp.slot) : null;
      if (hung && !await ask(`בביתן ${sp.slot} תלויה תערוכה`, `"${title(hung)}" תלויה בביתן הזה. אם תסיר אותו מהבניין התערוכה תישאר בקיר האוצר, אבל המבקרים לא יראו אותה עד שתחזיר את הביתן לתוכנית (בקיר יופיע הכפתור "הוסף את ביתן ${sp.slot} לתוכנית הבניין"). להסיר בכל זאת?`, `הסר את ביתן ${sp.slot}`)) return;
      selSp = null; saveSpaces(`${nameOf(sp)} הוצא מהבניין`, L => L.filter(s => s.id !== sp.id)); };
    const move = () => { const sp = cur(); if (sp) { placing = { sp, label: `הזזת ${nameOf(sp)}`, dirName: '', move: true }; draw(true); } };
    const rot = () => { const P = planNow(), sp = cur(); if (!sp) return; const t = turnOf(sp), why = whyNot(t, P); if (why) return toast('אי אפשר לסובב: ' + why); saveSpaces(`${nameOf(sp)} סובב`, L => L.map(x => x.id === sp.id ? t : x), true); };
    const ren = () => { const sp = cur(); if (!sp) return; const v = prompt('שם המרחב (ריק = השם הרגיל)', sp.name || ''); if (v === null) return; saveSpaces('השם עודכן', L => L.map(x => { if (x.id !== sp.id) return x; const y = { ...x }; if (v.trim()) y.name = v.trim().slice(0, 40); else delete y.name; return y; }), true); };
    const on = (id, f) => { const e = $(id); if (e) e.onclick = f; };
    on('#mp-del', del); on('#pn-del', del); on('#mp-move', move); on('#pn-move', move); on('#mp-rot', rot); on('#pn-rot', rot); on('#mp-ren', ren);
    on('#mp-walk', () => { const sp = cur(); if (sp && sp.type === 'section') walkWing(sp); else walk(true); }); on('#pn-walk', () => walkWing(cur())); on('#pn-walkall', () => walk(true));
    on('#mp-undo', () => planStep(pHist, pFut)); on('#mp-redo', () => planStep(pFut, pHist));
    const dlg = $('#mp-dlg'), type = $('#mp-type'), slugw = $('#mp-slugw');
    on('#mp-add', () => { $('#mp-err').textContent = ''; type.value = 'house'; slugw.hidden = true; dlg.showModal(); });
    on('#mp-addw', () => { const x = SECS.find(y => !inPlan(y)); if (x) wingIn(x.id); });
    type.onchange = () => { slugw.hidden = type.value !== 'tour'; };
    $('#mp-go').onclick = async ev => { ev.preventDefault(); const P = planNow(), err = $('#mp-err'), dir = +$('#mp-dir').value;
      const used = new Set(P.spaces.map(s => s.slot).filter(Boolean)); let sp, label;
      if (type.value === 'tour') { const slug = $('#mp-slug').value.trim().toLowerCase(); if (!/^[a-z0-9-]{2,60}$/.test(slug)) { err.textContent = 'כתוב את שם התערוכה באנגלית, כמו ritual'; return; }
        if (P.spaces.some(s => s.tour === slug)) { err.textContent = 'התערוכה הזאת כבר בבניין'; return; }
        const ok = await fetch(APP + `data/spaces/${slug}.json`).then(r => r.ok).catch(() => false); if (!ok) { err.textContent = 'לתערוכה הזאת אין עדיין חלל באפליקציה (data/spaces/' + slug + '.json)'; return; }
        let n = 50; while (used.has(n)) n++; sp = { id: slug, type: 'house', slot: n, tour: slug, dir }; label = `חלל מקורי: ${slug}`; }
      else if (type.value.startsWith('sec:')) { dlg.close(); return wingIn(type.value.slice(4)); }
      else { let n = nextHouseNo(false); if (!n) { err.textContent = 'אין עוד מקום למספרי חדרים'; return; } sp = { id: 'house-' + n, type: 'house', slot: n, dir }; label = `ביתן ${n}`; }
      placing = { sp, label, dirName: DIRN(dir) }; dlg.close(); selSp = null; draw(true); };
    on('#mp-cancel', () => { placing = null; draw(true); });
    if (placing) {
      const ghostOf = e => { const sp = { ...placing.sp, door: pt(e) }; return { sp, why: whyNot(sp, planNow()) }; };
      svg.onpointermove = e => { const { sp, why } = ghostOf(e); $('#mp-ghost').innerHTML = doorMarks(sp, planNow()) + `<polygon points="${footOf(sp).map(q => q.join(',')).join(' ')}" class="${why ? 'b-bad' : 'b-ok'}"/>`; $('#mp-why').textContent = why ? 'לא כאן: ' + why : (placing.move ? `אפשר: הדלת מ־(${placing.sp.door[0]}, ${placing.sp.door[1]}) אל (${sp.door[0]}, ${sp.door[1]})` : 'אפשר'); };
      svg.onclick = e => { e.stopPropagation(); const { sp, why } = ghostOf(e); if (why) { toast('אי אפשר כאן: ' + why); return; } const mv = placing.move; placing = null; if (mv) saveSpaces(`${nameOf(sp)} הוזז`, L => L.map(x => x.id === sp.id ? sp : x), true); else saveSpaces(`${nameOf(sp)} נוסף לבניין`, L => [...L, sp]); };
    }
  }

  async function auto(r) {                                                     // the colour the street would suggest for an exhibition, from its works
    const e = r && r.exhibition_id && exOf(r.exhibition_id); if (!e || AUTO[e.id] || r.colour) return;
    const w = (e.works || []).filter(x => x.thumb || x.image).slice(0, 4); if (!w.length) return;
    try { const { suggestColour, slugHue } = await ctx.synth(); AUTO[e.id] = await suggestColour(w.map(x => abs(x.thumb || x.image)), u => u, slugHue(e.id)); paintDoors(); } catch {}
  }
  function paintDoors() { $$('.rm').forEach(el => { const c = colourOf(SL.get(+el.dataset.k)); el.style.setProperty('--door', c || '#cfc8b8'); }); const s = $('#ip-auto'); if (s) { const c = colourOf(SL.get(sel)); if (c && !SL.get(sel).colour) s.style.background = c; } }

  async function commit(label, changes) {                                       // changes: [[slot, patch | null (clear)]]; remembered for undo
    const prev = changes.map(([k]) => [k, SL.get(k) ? { ...SL.get(k) } : null]);
    for (const [k, p] of changes) {
      if (p === null) { await api.clearSlot(k); SL.delete(k); }
      else { const base = SL.get(k) || { slot: k, exhibition_id: null, app_slug: null, live: false, from_date: null, to_date: null, colour: null, content: null, published_at: null };
        const row = await api.saveSlot(k, p); SL.set(k, { ...base, ...p, ...row }); }
    }
    undo.push({ label, prev }); redo.length = 0; if (undo.length > 40) undo.shift();
  }
  async function restore(from, to) {
    const e = from.pop(); if (!e) return toast('אין מה לבטל');
    const cur = e.prev.map(([k]) => [k, SL.get(k) ? { ...SL.get(k) } : null]);
    for (const [k, r] of e.prev) { if (!r) { await api.clearSlot(k); SL.delete(k); } else { const p = {}; FIELDS.forEach(f => { p[f] = r[f] ?? null; }); p.live = !!r.live; await api.saveSlot(k, p); SL.set(k, r); } }
    to.push({ label: e.label, prev: cur }); draw(); toast(from === undo ? `בוטל: ${e.label}` : `שוחזר: ${e.label}`);
  }
  const act = async (label, changes) => { try { await commit(label, changes); draw(); toast(label, () => restore(undo, redo)); } catch (e) { fail(e); } };
  const blank = { exhibition_id: null, app_slug: null, live: false, from_date: null, to_date: null, colour: null, content: null, published_at: null };
  const place = (k, what) => {                                                  // an exhibition (ex:<id>) or one of the app's (app:<slug>) into room k; it is not shown until published
    const [kind, id] = what.split(/:(.*)/s); const old = SL.get(k);
    return act(`${kind === 'ex' ? exOf(id).title : appOf(id).title} בחדר ${k}`, [[k, { ...blank, from_date: old ? old.from_date : null, to_date: old ? old.to_date : null, colour: old ? old.colour : null, exhibition_id: kind === 'ex' ? id : null, app_slug: kind === 'app' ? id : null }]]);
  };
  const swap = (a, b) => { const A = SL.get(a), B = SL.get(b); if (a === b || (!A && !B)) return;
    const take = r => { const p = {}; FIELDS.forEach(f => { p[f] = r ? r[f] ?? null : null; }); if (r) p.live = !!r.live; return p; };
    return act(`חדר ${a} ⇄ חדר ${b}`, [[a, B ? take(B) : null], [b, A ? take(A) : null]]); };
  const publish = k => { const r = SL.get(k); if (!r) return; let patch = { live: true };
    if (r.exhibition_id) { const e = exOf(r.exhibition_id); patch = { live: true, content: snapshot(e), published_at: new Date().toISOString() }; }
    return act(`${title(r)} מוצגת למבקרים`, [[k, patch]]); };
  const dirtyOf = r => r && r.live && r.exhibition_id && exOf(r.exhibition_id) && JSON.stringify(snapshot(exOf(r.exhibition_id))) !== JSON.stringify(r.content);

  // ---- drawing ---------------------------------------------------------------------------------------------------------
  const room = k => {
    const r = SL.get(k), st = stateOf(r), img = cover(r), c = colourOf(r);
    return `<div class="rm ${r && (r.exhibition_id || r.app_slug) ? '' : 'empty'} s-${st.k}" data-k="${k}" tabindex="0" role="button" aria-pressed="${k === pk}" draggable="true" aria-label="ביתן ${k}: ${esc(title(r) || 'ריק')}" style="--door:${c || '#cfc8b8'}">
      <span class="rm-n">${k}</span>${st.k !== 'empty' ? `<span class="rm-st ${st.k}">${esc(st.t)}</span>` : ''}
      ${r && (r.exhibition_id || r.app_slug) ? `<div class="rm-im" style="${img ? `background-image:url('${esc(img)}')` : ''}"></div><div class="rm-tx"><b dir="auto">${esc(title(r))}</b>${r.from_date || r.to_date ? `<span>${dshort(r.from_date) || '…'} – ${dshort(r.to_date) || '…'}</span>` : ''}${dirtyOf(r) ? '<em>יש שינויים שלא פורסמו</em>' : ''}${!spOfSlot(k) ? `<button type="button" class="rm-addp" data-addp="${k}">הוסף את ביתן ${k} לתוכנית הבניין</button>` : ''}</div>`
        : '<div class="rm-em"><b>+</b><span>ביתן ריק</span><span class="small">גרור לכאן תערוכה</span></div>'}
      <i class="rm-door"></i></div>`;
  };
  const exCard = e => { const w = (e.works || []).find(x => x.thumb || x.image), at = [...SL.values()].filter(s => s.exhibition_id === e.id).map(s => s.slot);
    return `<a class="tc" href="#/museum/ex/${e.id}" draggable="true" data-drag="ex:${e.id}"><div class="tc-im" style="${w ? `background-image:url('${esc(abs(w.thumb || w.image))}')` : ''}"></div><b dir="auto">${esc(e.title)}</b>
      <span>${(e.works || []).filter(x => x.kind !== 'object').length} עבודות${(e.plinths || []).length ? ` · ${(e.plinths || []).length} פסלים` : ''}${at.length ? ` · חדר ${at.join(', ')}` : ''}</span></a>`; };
  const appCard = a => `<div class="tc app" draggable="true" data-drag="app:${esc(a.slug)}" title="תערוכה מובנית באפליקציה: אפשר לשבץ אותה, לא לערוך כאן"><div class="tc-im" style="${a.cover ? `background-image:url('${esc(a.cover)}')` : ''}"></div><b dir="auto">${esc(a.title)}</b><span>מובנית · ${a.n} עבודות</span></div>`;

  function inspector() {
    const r = SL.get(sel), st = stateOf(r), has = r && (r.exhibition_id || r.app_slug), c = colourOf(r), isApp = r && r.app_slug, dirty = dirtyOf(r);
    return `<div class="ip-h"><div><span class="kind">ביתן ${sel}${spOfSlot(sel) ? ' · פונה ' + DIRN((spOfSlot(sel).dir + 180) % 360) : ''}</span><h2 dir="auto">${esc(title(r) || 'ביתן ריק')}</h2></div>${st.k !== 'empty' ? `<span class="chip ${st.k === 'live' ? 'ok' : st.k === 'draft' ? '' : 'warn'}">${esc(st.t)}</span>` : ''}</div>
    <label class="field">התערוכה בביתן<select id="ip-ex"><option value="">— ריק —</option>
      <optgroup label="התערוכות שלי">${EX.map(e => `<option value="ex:${e.id}" ${r && r.exhibition_id === e.id ? 'selected' : ''}>${esc(e.title)}</option>`).join('')}</optgroup>
      ${real.length ? `<optgroup label="תערוכות אמיתיות">${real.map(a => `<option value="app:${esc(a.slug)}" ${r && r.app_slug === a.slug ? 'selected' : ''}>${esc(a.title)}</option>`).join('')}</optgroup>` : ''}
      ${virt.length ? `<optgroup label="תערוכות וירטואליות של אמנים">${virt.map(a => `<option value="app:${esc(a.slug)}" ${r && r.app_slug === a.slug ? 'selected' : ''}>${esc(a.title)}</option>`).join('')}</optgroup>` : ''}
      <optgroup label="דמו (בדויות, לא מוצגות ב״תערוכות״)">${apps.map(a => `<option value="app:${esc(a.slug)}" ${r && r.app_slug === a.slug ? 'selected' : ''}>${esc(a.title)}</option>`).join('')}</optgroup></select></label>
    ${has ? `<div class="ip-sw"><div><b>מוצגת למבקרים</b><span class="muted small">${r.live ? (r.published_at ? 'פורסמה ' + new Date(r.published_at).toLocaleDateString('he-IL') : 'מוצגת') : 'עדיין לא. המבקרים לא רואים אותה'}</span></div>
      <button type="button" class="sw" id="ip-live" role="switch" aria-checked="${!!r.live}" aria-label="מוצגת למבקרים"><i></i></button></div>
    ${dirty ? '<button type="button" class="btn p wide" id="ip-update">עדכן את מה שהמבקרים רואים</button><p class="muted small" style="margin:-4px 0 0">הטיוטה השתנתה מאז הפרסום האחרון.</p>' : ''}
    <div class="two-f"><label class="field">מתאריך<input type="date" id="ip-from" value="${r.from_date || ''}"></label><label class="field">עד תאריך<input type="date" id="ip-to" value="${r.to_date || ''}"></label></div>
    <p class="muted small" style="margin:-6px 0 0">בלי תאריכים: פתוחה תמיד כשהיא מוצגת.</p>
    <div class="field">צבע הסף בכניסה<div class="sw-row"><button type="button" class="stl-b sug" id="ip-auto" data-c="" style="background:${r.colour ? '#fff' : c || '#cfc8b8'}" title="אוטומטי, לפי העבודות" aria-label="צבע אוטומטי"></button>${PRESETS.map(p => `<button type="button" class="stl-b ${r.colour === p ? 'on' : ''}" data-c="${p}" style="background:${p}" aria-label="${p}"></button>`).join('')}<label class="stl-c" title="צבע אחר"><input type="color" id="ip-col" value="${r.colour || c || '#808080'}"></label></div>
      <span class="muted small">${r.colour ? 'נבחר ידנית' : 'אוטומטי, מהצבעים של העבודות'}</span></div>
    <div class="ip-acts">${isApp ? '<p class="muted small">' + (extras.some(x => x.slug === r.app_slug) ? 'תערוכה אמיתית של האפליקציה: המבקר נכנס אליה דרך הקשת שבחדר, אל החלל שלה. העבודות נערכות מחוץ לשולחן.' : 'תערוכת דמו (בדויה): אפשר לשבץ, לתזמן ולצבוע, אבל העבודות נערכות מחוץ לשולחן.') + '</p>' : '<a class="btn p wide" href="#/museum/ex/' + r.exhibition_id + '">ערוך את התערוכה <kbd>Enter</kbd></a>'}<button type="button" class="btn wide" id="ip-walk">צפה בביתן <kbd>W</kbd></button>
      <button type="button" class="btn q d wide" id="ip-clear">פנה את הביתן <kbd>Del</kbd></button></div>` : '<p class="muted">בחר תערוכה כאן, או גרור אותה מהמגש שבקיר האוצר אל הביתן.</p>'}`;
  }
  // ---- publish: what is edited here is a draft; the app reads only what is published ----
  let PS = null, psErr = '', psRev = -1, psT = 0, pubBusy = false;                            // PS: the draft against what is live ({ dirty, planChanged, slots, published_at })
  const stampOf = iso => { if (!iso) return ''; const d = new Date(iso); return d.toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' }) + ' · ' + d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }); };
  const changesOf = () => PS ? [PS.planChanged ? 'תוכנית הבניין' : '', PS.slots.length ? (PS.slots.length === 1 ? 'ביתן ' : 'ביתנים ') + PS.slots.join(', ') : ''].filter(Boolean).join(' · ') : '';
  // what stands in the way of publishing, in words that say which space, why, and what to do (shown in the bar until it is fixed; the live plan itself may be the one that is wrong)
  const FIX = { 'על פודיום': ['עומד על פדסטל', 'הזז את הביתן או את הפדסטלים'], 'חורג מהבניין': ['יוצא מגבולות הבניין', 'הזז אותו פנימה'], 'נוגע במרחב אחר': ['נוגע במרחב אחר', 'הרחק אותו'], 'על הבריכה': ['עומד על הבריכה', 'הזז אותו מהבריכה'], 'על עמוד': ['עומד על עמוד', 'הזז אותו מהעמוד'], 'חוסם את הכניסה': ['חוסם את הכניסה', 'הזז אותו מהכניסה'], 'על נקודת ההגעה': ['עומד על נקודת ההגעה', 'הזז אותו משם'] };
  const problems = () => { const P = planNow();  return P ? P.spaces.map(sp => [sp, whyNot(sp, P)]).filter(q => q[1]) : []; };
  const problemText = ([sp, why]) => { const f = FIX[why] || (/קוליסה/.test(why) ? ['עומד על קוליסה', 'הזז את הביתן או את הקוליסה'] : [why, 'הזז את הביתן או את מה שחוסם אותו']); return nameOf(sp) + ' ' + f[0] + ': ' + f[1]; };
  const pubBar = () => { const d = PS && PS.dirty, last = PS && PS.published_at ? 'פורסם לאחרונה ' + stampOf(PS.published_at) : 'עוד לא פורסם מהשולחן', pr = problems(), er = (api.draftError && api.draftError()) || '';
    return `<div class="pb ${d ? 'dirty' : ''} ${pr.length || er || psErr ? 'bad' : ''}" id="pubbar" role="region" aria-label="פרסום המוזיאון"><span class="pb-st"><i aria-hidden="true"></i><b>${er ? 'השינוי האחרון לא נשמר' : pr.length ? 'אי אפשר לפרסם עד שתתוקן הבעיה' : psErr ? 'לא הצלחתי לבדוק מה פורסם' : !PS ? 'בודק מה פורסם…' : d ? 'יש שינויים שלא פורסמו' : 'הכול מפורסם'}</b></span>
      <span class="pb-d muted">${d ? esc(changesOf()) + ' · ' : ''}${esc(last)}</span><span class="grow"></span>
      <button type="button" class="btn q pb-b" id="pb-revert" ${d && !pubBusy ? '' : 'disabled'}>בטל שינויים</button><button type="button" class="btn p pb-b" id="pb-go" ${(d || psErr) && !pubBusy ? '' : 'disabled'}>${pubBusy ? 'מפרסם…' : psErr ? 'בדוק שוב' : 'פרסם'}</button>
      ${er ? `<p class="pb-e" role="alert">לא נשמר בטיוטה: ${esc(er)}. מה שמופיע על המסך עדיין לא נשמר. נסה שוב, ואם זה חוזר התחבר מחדש.</p>` : ''}${psErr ? `<p class="pb-e" role="alert">${esc(psErr)}</p>` : ''}
      ${pr.map((q, i) => `<p class="pb-e"><button type="button" class="pb-pr" data-pr="${i}">${esc(problemText(q))}</button></p>`).join('')}</div>`; };
  const paintBar = () => { const el = $('#pubbar'); if (!el) return; el.outerHTML = pubBar(); wirePub(); };
  async function refreshBar(force) {
    const r = api.museumRev ? api.museumRev() : 0; if (!force && r === psRev && PS) return;
    try { PS = await api.draftState(); psRev = r; psErr = ''; } catch (e) { PS = null; psErr = 'לא הצלחתי לבדוק מה פורסם: ' + ((e && e.message) || e) + '. בדוק חיבור או התחבר מחדש.'; } paintBar(); }
  const schedBar = () => { clearTimeout(psT); psT = setTimeout(() => refreshBar(false), 350); };
  const showProblem = i => { const q = problems()[i]; if (!q) return; const [sp] = q; if (sp.slot) sel = sp.slot; selSp = sp.id; selIt = null; draw(true); };
  async function publishAll() {
    if (pubBusy) return; if (!PS) await refreshBar(true);
    if (!PS || !PS.dirty) return; const bad = problems();
    if (bad.length) { toast('אי אפשר לפרסם: ' + bad.map(problemText).join(' · ')); showProblem(0); return; }      // (an invalid place is never published: the same rule that colours it red; the bar keeps saying it)
    pubBusy = true; paintBar();
    try { await api.publishMuseum(); toast('פורסם ונבדק: המוזיאון באפליקציה עודכן. המבקרים יראו אותו בפתיחה הבאה'); } catch (e) { fail(e); }
    pubBusy = false; await refreshBar(true); }
  async function revertAll() {
    if (pubBusy || !PS || !PS.dirty) return;
    if (!await ask('לבטל את השינויים שלא פורסמו?', `${changesOf()} יחזרו למה שמוצג עכשיו למבקרים. אי אפשר לשחזר.`, 'בטל שינויים')) return;
    try { await api.revertMuseum(); toast('הטיוטה חזרה למה שפורסם'); } catch (e) { return fail(e); }
    psRev = -1; return home(ctx); }
  function wirePub() { const g = $('#pb-go'), r = $('#pb-revert'); if (g) g.onclick = () => psErr ? refreshBar(true) : publishAll(); if (r) r.onclick = revertAll; $$('[data-pr]').forEach(b => { b.onclick = () => showProblem(+b.dataset.pr); }); }
  function draw(keepIns) {
    sessionStorage.setItem('mu-sel', sel);
    const live = [...SL.values()].filter(s => s.live).length;
    page('museum', 'המוזיאון', `תחת שמיים אחד · ${live} מוצגות למבקרים`, `
    ${pubBar()}
    ${live ? '' : `<div class="soon" style="margin-bottom:16px">כרגע המוזיאון רץ אוטומטית על התערוכות המובנות. ברגע שביתן אחד מוצג כאן, המוזיאון מציג רק את מה שהגדרת. <button type="button" class="btn" id="adopt" style="margin-inline-start:10px;min-height:38px">התחל מהמצב הנוכחי</button></div>`}
    <div class="mx">${studio()}${wall()}</div><section id="mu-drafts" class="drafts" hidden></section>`);
    { const d = document.getElementById('mu-drafts'); if (d) mountDrafts(d, { api, APP, toast, planOf: (SYm && SYm.planOf) || undefined, onChange: draw }).catch(() => {}); }      // pavilions the importer made from real tours, waiting for the owner
    $('main').classList.add('wide'); wire(); wirePub(); schedBar(); [...SL.values()].forEach(auto);
  }
  function select(k) { sel = k; const sp = spOfSlot(k); selSp = sp ? sp.id : null; draw(true); auto(SL.get(k)); }
  const secsFor = async list => Promise.all(list.map(async sec => { const credits = {}; for (const c of await getj(APP + sec.folder + '/credits.json', [])) credits[c.slug] = { ...c, image: APP + `${sec.folder}/works/${c.slug}.jpg`, thumb: APP + `${sec.folder}/works/${c.slug}-s.jpg` };
    return { ...JSON.parse(JSON.stringify(sec), (k, v) => typeof v === 'string' && /^data[/]museum[/]/.test(v) ? APP + v : v), credits }; }));
  async function walkWing(sp) {
    if (!sp) return; const SY = await ctx.synth(), sec = secOf(sp); if (!sec) return toast('אין נתונים לאגף הזה');
    toast('בונה את האגף…');
    try {
      const credits = {}; for (const c of await getj(APP + sec.folder + '/credits.json', [])) credits[c.slug] = { ...c, image: APP + `${sec.folder}/works/${c.slug}.jpg`, thumb: APP + `${sec.folder}/works/${c.slug}-s.jpg` };
      const [, { openSpace }] = await Promise.all([0, import(APP + 'space/space.js'), ctx.viewerCss()]);
      const made = await SY.buildSky([], u => u, w => w.thumb || w.image, { plan: PLAN, sections: [{ ...JSON.parse(JSON.stringify(sec), (k, v) => typeof v === 'string' && /^data\/museum\//.test(v) ? APP + v : v), credits }] }), [dx, dz] = sp.dir;
      if (made.spec.outdoors) for (const k of ['treeline', 'tropics']) if (/^data[/]/.test(made.spec.outdoors[k] || '')) made.spec.outdoors[k] = APP + made.spec.outdoors[k];
      made.spec.start = { pos: [sp.door[0] + dx * 3, sp.door[1] + dz * 3], look: [sp.door[0] + dx * 14, sp.door[1] + dz * 14] };
      window.__spaceView = await openSpace({ spec: made.spec, works: [], src: u => u, onClose: () => { window.__spaceView = null; } });
    } catch (e) { fail(e); }
  }
  async function walk(all) {                                                  // one room, or the whole street as it is set here (rooms not shown yet too: this is the owner's preview)
    const rooms = []; let focus = 0; const SY = await ctx.synth();
    for (let k = 1; k <= 64; k++) { const r = SL.get(k); if (!r || !(all || k === sel)) continue;
      const e = r.exhibition_id && exOf(r.exhibition_id), a = r.app_slug && appOf(r.app_slug); let room = null;
      if (e) { if (!r.colour && !AUTO[e.id]) await auto(r); room = roomOf({ ...e, id: e.id }, colourOf(r) || '#8a8a8a'); }
      else if (a && a.works.length) room = { slug: a.slug, title: a.title, works: a.works, original: a.original, colour: colourOf(r) || await SY.suggestColour(a.works.slice(0, 4).map(w => w.thumb), u => u, SY.slugHue(a.slug)) };
      if (!room) continue; room.slot = k; if (k === sel) focus = rooms.length; rooms.push(room); }
    const P = planNow();
    if (all && P) for (const sp of P.spaces) { if (sp.type !== 'house' || !sp.tour || rooms.some(r => r.slot === sp.slot)) continue;
      const a = appOf(sp.tour); if (!a || !a.works.length) continue;
      rooms.push({ slug: a.slug, slot: sp.slot, title: a.title, works: a.works, original: a.original, colour: await SY.suggestColour(a.works.slice(0, 4).map(w => w.thumb), u => u, SY.slugHue(a.slug)) }); }
    if (!rooms.length) return toast(all ? 'אין עדיין תערוכות בחדרים' : 'בחדר הזה אין תערוכה לצפות בה');
    toast(all ? 'בונה את המוזיאון…' : 'בונה את הבית…'); try { await walkStreet(rooms, all ? -1 : (SY.skyLayout ? Math.max(0, SY.skyLayout(PLAN).findIndex(d => d.no === sel)) : focus), ctx.viewerCss, ctx.synth, { plan: PLAN, sections: all && P ? await secsFor(SECS.filter(x => P.spaces.some(q => q.type === 'section' && q.section === x.id))) : [] }); } catch (e) { fail(e); }
  }
  function wireIp() {
    const r = SL.get(sel), on = (id, ev, f) => { const e = $(id); if (e) e[ev] = f; };
    on('#ip-ex', 'onchange', e => { const v = e.target.value; if (!v) { if (r) act(`חדר ${sel} פונה`, [[sel, null]]); } else place(sel, v); });
    on('#ip-live', 'onclick', () => { if (r.live) act(`${title(r)} הוסתרה`, [[sel, { live: false }]]); else publish(sel); });
    on('#ip-update', 'onclick', () => publish(sel));
    on('#ip-from', 'onchange', e => act('תאריך התחלה', [[sel, { from_date: e.target.value || null }]]));
    on('#ip-to', 'onchange', e => act('תאריך סיום', [[sel, { to_date: e.target.value || null }]]));
    $$('.sw-row .stl-b').forEach(b => { b.onclick = () => act('צבע הסף', [[sel, { colour: b.dataset.c || null }]]); });
    on('#ip-col', 'onchange', e => act('צבע הסף', [[sel, { colour: e.target.value.toLowerCase() }]]));
    on('#ip-walk', 'onclick', () => walk(false)); on('#ip-clear', 'onclick', () => act(`חדר ${sel} פונה`, [[sel, null]]));
  }
  function wire() {
    wireIp(); wireBase();
    $$('.rm').forEach(e => {
      e.onclick = () => openPanel(+e.dataset.k); e.ondblclick = () => { const r = SL.get(+e.dataset.k); if (r && r.exhibition_id) location.hash = '#/museum/ex/' + r.exhibition_id; };
      e.onkeydown = ev => { if (ev.key === 'Enter' && ev.target === e) { ev.stopPropagation(); openPanel(+e.dataset.k); } };
      e.ondragstart = ev => { ev.dataTransfer.setData('text/plain', 'room:' + e.dataset.k); ev.dataTransfer.effectAllowed = 'move'; };
      e.ondragover = ev => { ev.preventDefault(); e.classList.add('over'); }; e.ondragleave = () => e.classList.remove('over');
      e.ondrop = ev => { ev.preventDefault(); e.classList.remove('over'); const [t, id] = ev.dataTransfer.getData('text/plain').split(/:(.*)/s), k = +e.dataset.k; sel = k;
        if (t === 'room') swap(+id, k); else if (t === 'ex' || t === 'app') place(k, `${t}:${id}`); };
    });
    $$('.rt').forEach(e => { e.onclick = () => pickSp(e.dataset.tour); e.onkeydown = ev => { if (ev.key === 'Enter') pickSp(e.dataset.tour); }; });
    const dragWire = e => { e.ondragstart = ev => { ev.dataTransfer.setData('text/plain', e.dataset.drag); ev.dataTransfer.effectAllowed = 'copy'; }; };
    $$('[data-pub]').forEach(b => { b.onclick = () => pubSet(b.dataset.pub, b.getAttribute('aria-checked') !== 'true'); });
    $$('[data-wing]').forEach(b => { b.onclick = () => b.getAttribute('aria-checked') === 'true' ? wingOut(b.dataset.wing) : wingIn(b.dataset.wing); });
    $$('[data-sw]').forEach(b => { b.onclick = () => walkWing(planNow().spaces.find(s => s.type === 'section' && s.section === b.dataset.sw)); });
    $$('[data-sp]').forEach(b => { b.onclick = () => { const sp = planNow().spaces.find(s => s.type === 'section' && s.section === b.dataset.sp); if (!sp) return; selSp = sp.id; draw(true); $('#mx-canvas').scrollIntoView({ block: 'start', behavior: 'smooth' }); }; });
    $$('[data-tf]').forEach(b => { b.onclick = () => { trayF = b.dataset.tf; trayMore = 48; sessionStorage.setItem('mu-tray2', trayF); $$('[data-tf]').forEach(x => x.setAttribute('aria-selected', x === b)); paintTray(); }; });
    { const q = $('#tray-q'); if (q) q.oninput = () => { trayQ = q.value; trayMore = 48; const g = $('#tray-g'); if (g) { g.innerHTML = trayCards(); wireTray(); } }; }
    wireTray(); wirePanel();
    const ad = $('#adopt'); if (ad) ad.onclick = async () => {                      // start from what the museum shows now: the app's rooms, as they are
      const L = apps.slice(0, SLOTS); try { await commit('המצב הנוכחי', L.map((a, i) => [i + 1, { ...blank, app_slug: a.slug, live: true }])); draw(); toast('המצב הנוכחי הועתק לביתנים', () => restore(undo, redo)); } catch (e) { fail(e); } };
    $$('[data-addp]').forEach(b => { b.onclick = ev => { ev.stopPropagation(); addHouse(+b.dataset.addp); }; b.ondragstart = ev => ev.stopPropagation(); });
    $('#walk-all').onclick = () => walk(true); $('#mu-help').onclick = help;
  }
  const help = () => {                                                         // "?": how to edit the plan, and the keyboard
    let d = $('#helpd'); if (!d) { d = document.createElement('dialog'); d.id = 'helpd'; d.className = 'dlg help'; document.body.append(d); }
    const K = [['← → ↑ ↓', 'מעבר בין חדרים'], ['1 – 8', 'בחירת חדר'], ['Enter', 'עריכת התערוכה שבחדר'], ['P', 'הצג או הסתר למבקרים'], ['W', 'צפייה בחדר בתלת־ממד'], ['Shift + W', 'צפייה בכל המוזיאון'], ['Del', 'פינוי החדר, או הסרת הקוליסה או הפדסטל שנבחרו'], ['Ctrl + Z', 'ביטול'], ['Ctrl + Shift + Z', 'שחזור'], ['N', 'תערוכה חדשה'],
      ['<kbd>+</kbd><i>/</i><kbd>-</kbd>', 'זום פנימה והחוצה בתוכנית', 1], ['0', 'כל הבניין על המסך (התאם)'], ['Esc', 'ביטול בחירה, יציאה ממסך מלא']];
    d.innerHTML = `<form method="dialog"><h2>איך עורכים את תוכנית הבניין</h2>
      <ol class="hp"><li><b>בחירה.</b> לחץ על ביתן, אגף, קוליסה או פדסטל. מעליו צפים כלי העריכה, ובצד מופיעים הפרטים. לחיצה על שטח ריק (או Esc) מבטלת את הבחירה.</li>
        <li><b>זום והזזה.</b> גלגלת העכבר (או צביטה בשתי אצבעות) מקרבת ומרחיקה סביב הסמן. גרירה על שטח ריק מזיזה את התוכנית. "התאם" מחזיר את כל הבניין למסך, ו"לוח גדול" פותח את התוכנית על כל המסך. לחיצה כפולה על קוליסה או פדסטל מתמקדת בהם.</li>
        <li><b>ביתן.</b> "＋ ביתן" מוסיף את מספר הביתן הבא בסדר (הנמוך שחסר), ואז לוחצים על התוכנית היכן תהיה הדלת. ביתן שיש בו תערוכה בקיר האוצר ואין לו מקום בבניין מקבל שם כפתור "הוסף לתוכנית הבניין". הסרת ביתן שתלויה בו תערוכה מבקשת אישור.</li>
        <li><b>קוליסה.</b> "＋ קוליסה" מניח קיר חופשי באולם. גוררים אותו להזזה, את העיגול בקצהו לסיבוב ואת הריבוע בקצה השני לאורך. אפשר גם להקליד מיקום, אורך, גובה וזווית בצד, לשכפל ולהסיר. האותיות א׳ ו־ב׳ מסמנות את שני צדי הקיר.</li>
        <li><b>פדסטל.</b> "＋ פדסטל" מניח בסיס. בצד בוחרים גודל, ואיזה פסל או חפץ עומד עליו.</li>
        <li><b>בחירת יצירות.</b> בקוליסה: "בחר יצירות" לכל צד, ובפדסטל "בחר פסל או חפץ". בחלון בוחרים לפי תערוכה שתלויה בביתן, או מכל היצירות, עם תמונות ממוזערות. מה שנבחר מופיע על התוכנית וגם במוזיאון עצמו.</li></ol>
      <h3 class="hp-h">קיצורי מקשים</h3><dl class="kl">${K.map(([k, t, raw]) => `<div><dt dir="ltr">${raw ? k : k.split(' ').map(x => x === '+' || x === '/' ? `<i>${x}</i>` : `<kbd>${esc(x)}</kbd>`).join('')}</dt><dd>${esc(t)}</dd></div>`).join('')}</dl>
      <div class="dlg-b"><span class="grow"></span><button class="btn p">סגור <kbd>Esc</kbd></button></div></form>`;
    if (!d.open) d.showModal(); };
  keys(e => {
    const el = e.target; if (el && el.closest && el.closest('input,textarea,select,dialog') || e.metaKey && e.key !== 'z') return;
    if (e.key === 'Escape' && pk != null && !placing && !selIt) { openPanel(pk); return; }
    if (e.key === 'Escape' && placing) { placing = null; return draw(true); }
    if (e.key === 'Escape' && selIt) { selIt = null; return draw(true); }
    if (e.key === 'Escape' && selSp) { selSp = null; return draw(true); }
    if (e.key === 'Escape' && bigBoard) { bigBoard = false; document.body.classList.remove('mx-big'); return draw(true); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && selIt) { e.preventDefault(); const d = $('#it-del'); return d && d.click(); }
    if (e.key === '?') return help();
    const k = e.key, z = (e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z';
    if (z) { e.preventDefault(); const a = e.shiftKey ? redo : undo; return !a.length && (pHist.length || pFut.length) ? (e.shiftKey ? planStep(pFut, pHist) : planStep(pHist, pFut)) : e.shiftKey ? restore(redo, undo) : restore(undo, redo); }
    if (e.ctrlKey || e.altKey) return;
    if (k === '+' || k === '=') return zoomAt(1.4); if (k === '-') return zoomAt(1 / 1.4); if (k === '0') return fitView();
    if (/^[1-8]$/.test(k)) return select(+k);
    const col = Math.floor((sel - 1) / 2), north = isNorth(sel), go = { ArrowRight: [col + 1, north], ArrowLeft: [col - 1, north], ArrowUp: [col, true], ArrowDown: [col, false] }[k];
    if (go) { e.preventDefault(); const n = go[0] * 2 + (go[1] ? 1 : 2); if (n >= 1 && n <= SLOTS) select(n); return; }
    const r = SL.get(sel);
    if (k === 'Enter' && r && r.exhibition_id) location.hash = '#/museum/ex/' + r.exhibition_id;
    else if ((k === 'p' || k === 'P') && r && (r.exhibition_id || r.app_slug)) $('#ip-live') && $('#ip-live').click();
    else if (k === 'W' && e.shiftKey) walk(true);
    else if (k === 'w' || k === 'W') walk(false);
    else if ((k === 'Delete' || k === 'Backspace') && r) act(`חדר ${sel} פונה`, [[sel, null]]);
    else if (k === 'n' || k === 'N') location.hash = '#/museum/ex/new';
  });
  selSp = (spOfSlot(sel) || {}).id || null;
  try { PS = await api.draftState(); psRev = api.museumRev ? api.museumRev() : 0; psErr = ''; } catch (e) { PS = null; psErr = 'לא הצלחתי לבדוק מה פורסם: ' + ((e && e.message) || e) + '. בדוק חיבור או התחבר מחדש.'; }
  if (api.onDraft) api.onDraft(() => { if ($('#pubbar')) schedBar(); });
  draw();
}
