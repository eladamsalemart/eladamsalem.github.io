// Open Studio's control room (#/admin): for the people who run it (public.admins; the database checks it on every
// read and write, this screen only follows). In Hebrew, right to left: only its owners see it, and they asked for it so.
//
// Four places, not six tabs (the owner: "messy and cumbersome"):
//   תור (the queue)     everything that waits for a decision, in one list, one tap each: an artist to approve, the
//                       new works of an artist to look over, a request for a 3D tour. Decisions happen in place and
//                       can be undone; nothing reloads.
//   קהילה              the artists (search, filter, hide, approve again) and the people who joined.
//   מוזיאון            what hangs in each room of the museum street (read-only; the museum is edited on the Desk, on a computer).
//   מערכת              how the app is (checks, last runs), asking for a change, trying the app as someone new,
//                       test accounts.
// Desktop: a side rail and a wider page (the app's phone column is lifted while this screen is open); phone: a bottom bar.
// Keys on the queue (desktop): J/K move, A approves, C asks for changes, P previews.
import { client } from './auth.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const film = w => w.category === 'Video' && w.video && /^[\w-]+\/video\/[\w-]+\.mp4$/.test(w.video.src || '') ? `<video controls preload="none" playsinline poster="${esc(w.thumb || w.image)}" src="https://hlpzqeosdavfuzjgpwhy.supabase.co/storage/v1/object/public/works/${esc(w.video.src)}" aria-label="${esc(w.title)}" style="width:100%;max-height:320px;margin-top:8px;background:#1b1a17"></video>` : '';      // (a new video is watched here before it is passed)
const more = ws => { const l = (ws || []).flatMap(w => (Array.isArray(w.photos) ? w.photos : []).filter(p => /^[\w-]+\/[\w-]+\.jpe?g$/i.test(p))); return l.length ? `<p class="ax-meta">עוד צילומים של פסלים</p><div class="ax-th">${l.slice(0, 48).map(p => `<img src="https://hlpzqeosdavfuzjgpwhy.supabase.co/storage/v1/object/public/works/${esc(p.replace(/(\.jpe?g)$/i, '-s$1'))}" alt="" loading="lazy">`).join('')}</div>` : ''; };      // (a sculpture's other photos are seen here before they are passed)
const webLink = u => /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '';      // (only a web page opens: never javascript:)
const REPO = 'eladamsalemart/eladamsalem.github.io';
const USERS = 'https://hlpzqeosdavfuzjgpwhy.supabase.co/functions/v1/admin-users';
const NAV = [['', 'תור'], ['artists', 'קהילה'], ['shows', 'תערוכות'], ['curated', 'מוזיאון'], ['reports', 'דיווחים'], ['agent', 'סוכן'], ['system', 'מערכת']];
const TITLES = { '': 'תור', artists: 'קהילה', shows: 'תערוכות', agent: 'סוכן', curated: 'המוזיאון', reports: 'דיווחים', system: 'מערכת' };
const TAB_OF = { '': '', artists: 'artists', people: 'artists', shows: 'shows', agent: 'agent', curated: 'curated', reports: 'reports', system: 'system', requests: 'system', health: 'system' };
let M = null;                                    // the app's content
let APP = null, GO = null, KEYS = null, QC = null, HC = null, QT = '';   // the page; navigation; key handler; queue and health caches; queue title
const day = t => new Date(t).toLocaleDateString('he-IL', { day: 'numeric', month: 'short', year: 'numeric' });
const ago = t => { const d = Math.floor((Date.now() - new Date(t)) / 864e5); return d <= 0 ? 'היום' : d === 1 ? 'אתמול' : d < 30 ? `לפני ${d} ימים` : day(t); };
const who = r => [r.first_name, r.last_name].filter(Boolean).join(' ') || '—';
const roleName = r => r === 'artist' ? 'אמן/ית' : r === 'lover' ? 'חובב/ת אמנות' : 'עוד לא בחר/ה';
const $$ = (root, s) => [...root.querySelectorAll(s)];

// --- the page: one place for the look (injected once; the app's tokens: Studio Paper) ---------------------------------
const CSS = `
html:has(.adm){background:var(--wall)}body:has(.adm){max-width:none;box-shadow:none}
.adm.st{display:grid;min-height:100vh;grid-template-columns:minmax(0,1fr);padding:0}
.adm .ax-side{display:none}
.ax-main{padding:env(safe-area-inset-top,0px) max(16px,env(safe-area-inset-right,0px)) 110px max(16px,env(safe-area-inset-left,0px));min-width:0}
.ax-top{display:flex;justify-content:space-between;align-items:center;min-height:44px}
.ax-h1{font:400 32px/1.1 var(--serif);padding:6px 0 4px}.ax-sub{color:var(--muted);font-size:14px;padding-bottom:14px;min-height:1.5em}
.ax-tabs{position:fixed;inset:auto 0 0;z-index:6;display:grid;grid-template-columns:repeat(6,1fr);background:color-mix(in srgb,var(--wall) 92%,transparent);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border-top:1px solid var(--line);padding-bottom:env(safe-area-inset-bottom,0px)}
.ax-tabs a,.ax-side a.ax-l{display:flex;align-items:center;justify-content:center;gap:6px;min-height:56px;font-size:13px;font-weight:500;color:var(--muted);text-decoration:none}
.ax-tabs a[aria-current]{color:var(--ink);font-weight:700;box-shadow:inset 0 -2px 0 var(--dot)}
.ax-badge{background:var(--dot);color:var(--wall);border-radius:99px;font:600 11px/18px var(--sans);min-width:18px;height:18px;text-align:center;padding:0 5px;font-style:normal}.ax-badge:empty{display:none}
.ax-dot{width:8px;height:8px;border-radius:50%;background:#b3421f}
.ax-q{display:grid;gap:12px;align-items:start}
.ax-card{background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:14px;display:grid;gap:12px;min-width:0;transition:opacity .16s,transform .16s}
.ax-card.out{opacity:0;transform:scale(.98)}.ax-card:focus-visible,.ax-card.key{outline:2px solid var(--dot);outline-offset:2px}
.ax-hd{display:flex;justify-content:space-between;align-items:start;gap:10px}.ax-hd h2{font:500 22px/1.15 var(--serif);overflow-wrap:anywhere}
.ax-kind{font:500 11px var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.ax-meta{font-size:13px;color:var(--muted)}.ax-meta a{text-decoration:underline}
.ax-st{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;font-size:15px}
.ax-th{display:grid;grid-template-columns:repeat(auto-fill,minmax(76px,1fr));gap:4px}
.ax-th img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:6px;background:var(--card)}
.ax-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:6px}
.ax-t{position:relative;padding:0;border:0;background:none;cursor:pointer;border-radius:8px;min-height:44px}
.ax-t img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;background:var(--card)}
.ax-t.x img{opacity:.25;filter:grayscale(1)}.ax-t.x::after{content:"יוסתר";position:absolute;inset:auto 0 8px;text-align:center;font:600 12px var(--sans);color:var(--ink)}
.ax-t i{position:absolute;top:4px;inset-inline-start:4px;background:#9A5B1E;color:#fff;border-radius:99px;width:18px;height:18px;font:700 11px/18px var(--sans);text-align:center;font-style:normal}
.ax-acts{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.ax-acts .btn{flex:none}.ax-acts .btn.f{flex:1 1 120px}
.btn.ax-t3{border-color:transparent;color:var(--muted);font-weight:500;padding-inline:10px}
.ax-ask{display:grid;gap:8px}.ax-ask input,.ax-search{font:inherit;font-size:16px;padding:10px 12px;min-height:44px;border:1px solid var(--line);border-radius:12px;background:var(--wall);color:var(--ink);width:100%}
.ax-ask label{display:grid;gap:6px;font-size:13px;color:var(--muted)}
.ax-empty{padding:34px 0;display:grid;gap:10px;justify-items:start}.ax-empty b{font:400 28px var(--serif)}
.ax-keys{display:none}
.ax-toast{position:fixed;z-index:20;inset-inline:12px;bottom:calc(68px + env(safe-area-inset-bottom,0px));background:var(--ink);color:var(--wall);border-radius:14px;padding:6px 8px 6px 16px;display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:48px;font-size:14px;box-shadow:0 6px 24px #0004}
.ax-toast button{min-height:44px;min-width:56px;border:0;background:transparent;color:var(--wall);font:700 14px var(--sans);text-decoration:underline;cursor:pointer}
.ax-seg{display:flex;gap:6px;padding-bottom:12px}.ax-seg a,.ax-chips button{font:500 14px var(--sans);min-height:44px;padding:0 14px;border-radius:99px;background:var(--card);border:0;color:var(--ink);text-decoration:none;display:inline-flex;align-items:center;cursor:pointer;white-space:nowrap}
.ax-seg a[aria-current],.ax-chips button[aria-pressed=true]{background:var(--ink);color:var(--wall)}
.ax-chips{display:flex;gap:6px;overflow-x:auto;padding:10px 0 12px}
.ax-row{border-bottom:1px solid var(--line)}.ax-row>button{all:unset;box-sizing:border-box;display:grid;grid-template-columns:48px minmax(0,1fr) auto;gap:12px;align-items:center;min-height:64px;padding:8px 2px;width:100%;cursor:pointer}
.ax-row>button:focus-visible{outline:2px solid var(--dot);outline-offset:2px}
.ax-row img,.ax-row .ph{width:48px;height:48px;border-radius:8px;object-fit:cover;background:var(--card)}
.ax-row b{font-weight:600;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ax-det{padding:4px 2px 16px;display:grid;gap:12px}
.ax-sec{display:grid;gap:12px;padding-block:6px 26px;align-content:start}.ax-sec h2{font:400 24px var(--serif)}
.ax-two{display:grid;gap:8px}
.ax-ph{border-top:1px solid var(--line);margin-top:10px;padding-top:22px}.ax-ph-flags{display:grid;gap:6px}.ax-ph-h{font:400 18px var(--serif);margin-top:8px}
.ax-ph-t{display:grid;font-size:13px;overflow-x:auto}.ax-ph-t>div{display:grid;grid-template-columns:minmax(150px,2fr) 70px 80px 70px 70px 70px minmax(90px,1fr) 56px;gap:8px;padding:7px 0;border-bottom:1px solid var(--line);align-items:center;min-width:720px}
.ax-ph-t.w5>div{grid-template-columns:minmax(150px,1.6fr) minmax(110px,1fr) 100px 90px 130px 64px minmax(80px,auto) 70px}
.ax-ph-t .h span{font-family:var(--mono);font-size:11px;letter-spacing:.06em;color:var(--muted,#777)}.ax-ph-t span{color:var(--muted,#777);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ax-ph-t em{font-style:normal;font-size:11px}
.ax-ph .st-status.no{background:#F3D9D2;color:#A3341A}.ax-ph .st-status.ok{background:#DCEBDF;color:#256445}.ax-ph-t .bad b,.ax-ph-t .bad span{color:#A3341A}.ax-ph-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#A3341A;margin-inline-end:6px;vertical-align:1px}
.ax-ph-t .st-flag{margin:0 0 0 4px}
.ax-health{display:grid;gap:8px}.ax-health .st-status{margin:0}
.ax-sum{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.ax-sum div{background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:12px;display:grid}.ax-sum b{font:400 30px/1 var(--serif)}.ax-sum span{font-size:12px;color:var(--muted)}
.ax-cols{display:grid;gap:10px}.ax-narrow{max-width:760px}
.adm details>summary{min-height:44px;display:flex;align-items:center;cursor:pointer;font-weight:600}
@media(min-width:900px){
 .adm.st{grid-template-columns:220px minmax(0,1fr)}
 .adm .ax-side{display:grid;align-content:start;gap:4px;padding:26px 16px;background:var(--paper);border-inline-end:1px solid var(--line);position:sticky;top:0;height:100vh}
 .ax-side b{font:500 24px var(--serif);padding:0 12px 16px}
 .ax-side a.ax-l{justify-content:space-between;min-height:44px;padding:0 12px;border-radius:12px;color:var(--ink)}
 .ax-side a.ax-l[aria-current]{background:var(--ink);color:var(--wall)}.ax-side a.ax-l[aria-current] .ax-badge{background:var(--wall);color:var(--ink)}
 .ax-side .ax-out{margin-top:auto;color:var(--muted);font-size:14px;text-decoration:none;min-height:44px;display:flex;align-items:center;padding:0 12px}
 .ax-tabs,.ax-top{display:none}.ax-main{padding:26px 40px 60px;max-width:1180px}.ax-h1{font-size:40px}
 .ax-q{grid-template-columns:repeat(2,minmax(0,1fr))}
 .ax-keys{display:flex;gap:16px;padding-top:20px;color:var(--muted);font-size:13px;flex-wrap:wrap}.ax-keys kbd{font:500 11px var(--mono);border:1px solid var(--line);border-radius:6px;padding:2px 6px;background:var(--paper)}
 .ax-toast{inset-inline:auto 40px;bottom:28px;min-width:320px}
 .ax-two{grid-template-columns:repeat(2,minmax(0,1fr));gap:36px}.ax-cols{grid-template-columns:repeat(3,1fr)}
 .ax-list{max-width:900px}}
.ag{display:grid;gap:12px;max-width:760px}.ag-log{display:grid;gap:10px;align-content:start;min-height:40vh;max-height:62vh;overflow:auto;padding:4px 2px}
.ag-m{padding:10px 14px;border-radius:16px;max-width:92%;white-space:pre-wrap;overflow-wrap:anywhere;font-size:15px;line-height:1.5}
.ag-m.me{background:var(--ink);color:var(--wall);justify-self:start}.ag-m.ai{background:var(--paper);border:1px solid var(--line);justify-self:end}
.ag-m.tool{background:none;color:var(--muted);font-size:12px;padding:0 6px;justify-self:end}
.ag-in{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:end}.ag-in textarea{font:inherit;font-size:16px;padding:10px 12px;min-height:56px;max-height:30vh;border:1px solid var(--line);border-radius:12px;background:var(--wall);color:var(--ink);resize:vertical}
.ag-seg{display:flex;gap:6px}.ag-seg button{flex:1;min-height:44px;border:1px solid var(--line);border-radius:12px;background:none;font:600 14px var(--sans);color:inherit;cursor:pointer}.ag-seg button[aria-pressed=true]{background:var(--ink);color:var(--wall);border-color:var(--ink)}
.ag-st{font-size:13px;color:var(--muted)}.ag-set{display:grid;gap:8px}.ag-set code{direction:ltr;display:block;background:var(--card);padding:8px 10px;border-radius:8px;overflow-wrap:anywhere}
@media(prefers-reduced-motion:reduce){.ag-log{scroll-behavior:auto}}
@media(prefers-reduced-motion:reduce){.ax-card{transition:none}}`;

const nav = (tab, cls) => NAV.map(([k, t]) => `<a ${cls ? `class="${cls}"` : ''} href="#/admin${k ? '/' + k : ''}" ${k === tab ? 'aria-current="page"' : ''}><span>${t}</span>${k === '' ? '<i class="ax-badge" data-q></i>' : k === 'system' ? '<i class="ax-dot" data-h hidden></i>' : ''}</a>`).join('');
const shell = (tab, title, body) => `<div class="adm st" dir="rtl" lang="he">
  <aside class="ax-side"><b>חדר בקרה</b>${nav(tab, 'ax-l')}<a class="ax-out" href="#/">← לאפליקציה</a></aside>
  <div class="ax-main"><div class="ax-top"><a class="back" href="#/">→ לאפליקציה</a><span class="tag">חדר בקרה</span></div>
    <h1 class="ax-h1" id="axH1">${esc(title)}</h1>${body}</div>
  <nav class="ax-tabs" aria-label="חדר בקרה">${nav(tab)}</nav></div>`;

// --- entry ------------------------------------------------------------------------------------------------------------
export async function admin(hash, app, go, model) {
  M = model; APP = app; GO = go;
  if (!document.getElementById('ax-css')) { const s = document.createElement('style'); s.id = 'ax-css'; s.textContent = CSS; document.head.appendChild(s); }
  await draw(hash);
}
async function draw(hash, keepScroll) {
  const app = APP, y = keepScroll ? window.scrollY : 0;
  const t = document.getElementById('axToast'); if (t && !keepScroll) t.hidden = true;
  const c = await client();
  const { data: { session } } = await c.auth.getSession();
  const { data: ok } = session ? await c.rpc('is_admin') : { data: false };
  if (ok) try { localStorage.setItem('os-owner', '1'); } catch {}      // (this browser is the owner's: the app keeps every visit's phone data, app.js osVitals)
  if (!ok) { app.innerHTML = shell('', 'חדר בקרה', `<p class="m">המסך הזה למנהלי Open Studio בלבד. ${session ? '' : '<a href="#/welcome">צריך להתחבר</a> קודם.'}</p>`); return; }
  const m = hash.replace(/^#\/admin\/?/, ''), part = m.split('/')[0];
  const tab = part in TAB_OF ? part : '', nt = TAB_OF[tab];
  if (!keepScroll) app.innerHTML = shell(nt, TITLES[nt], '<p class="m">טוען…</p>');
  let body;
  if (tab === 'artists') body = await artists(c);
  else if (tab === 'people') body = await people(c);
  else if (tab === 'shows') body = await showsTab(c);
  else if (tab === 'reports') body = `<div class="ax-narrow">${await reports(c)}</div>`;
  else if (tab === 'agent') body = agentTab();
  else if (tab === 'curated') body = `<div class="ax-narrow">${await curated(c)}</div>`;
  else if (nt === 'system') body = system();
  else body = await queue(c);
  if (!document.querySelector('.adm')) return;         // went elsewhere while loading
  app.innerHTML = shell(nt, tab === '' ? QT : TITLES[nt], body);
  window.scrollTo(0, y);
  wire(app, c, tab === '' ? 'queue' : nt === 'system' ? 'system' : tab);
  queueCount(c).then(q => badge(q.n));
  healthState().then(h => $$(app, '[data-h]').forEach(d => { d.hidden = !(h.issues && h.issues.length); }));
}
const badge = n => $$(document, '[data-q]').forEach(b => { b.textContent = n || ''; });
const again = () => { QC = null; return draw(location.hash, true); };

// --- what waits for you: one list ------------------------------------------------------------------------------------
async function queueData(c) {
  const [{ data: waiting = [] }, { data: fresh = [] }, { data: withShows = [] }] = await Promise.all([
    c.from('artists').select('id, name, discipline, city, country, statement, note, instagram, link, created_at, sent_at').eq('status', 'pending').order('created_at'),
    c.from('works').select('*, artists(name, status)').is('reviewed_at', null).order('created_at', { ascending: false }).limit(300),
    c.from('artists').select('id, name, exhibitions')]);
  const { data: shows = [] } = await c.from('virtual_shows').select('id, owner_id, title, room, text, works, plinths, sent_at, note').eq('kind', 'artist').eq('status', 'pending').order('sent_at');
  for (const s of shows || []) s.name = ((withShows || []).find(a => a.id === s.owner_id) || {}).name || '';
  const ids = waiting.map(a => a.id);
  const { data: aw = [] } = ids.length ? await c.from('works').select('*').in('artist_id', ids).limit(400) : { data: [] };
  const groups = [];
  for (const w of fresh) { if (!(w.artists && w.artists.status === 'approved')) continue;   // a page not yet approved is looked over as a whole, with the artist
    let g = groups.find(x => x.id === w.artist_id); if (!g) groups.push(g = { id: w.artist_id, name: w.artists ? w.artists.name : '', works: [] }); g.works.push(w); }
  const tours = withShows.flatMap(a => (a.exhibitions || []).filter(e => e.tour === 'requested' || e.tour === 'building').map(e => ({ uid: a.id, name: a.name, title: e.title, building: e.tour === 'building',
    photos: (e.photos || []).length, extra: (e.tourFiles || []).length, video: !!(e.video || (e.tourFiles || []).some(f => f.kind === 'video')), at: e.tourRequested || Date.now() })));
  return { waiting, aw, groups, tours, shows: shows || [], n: waiting.length + groups.length + tours.length + (shows || []).length };
}
const queueCount = c => (QC && Date.now() - QC.t < 15000 ? QC.p : (QC = { t: Date.now(), p: queueData(c) }).p);
const heading = n => n === 0 ? 'הכל מטופל' : n === 1 ? 'דבר אחד מחכה לך' : `${n} דברים מחכים לך`;

async function queue(c) {
  QC = null;
  const q = await queueCount(c);
  QT = heading(q.n);
  const artist = a => { const ws = q.aw.filter(w => w.artist_id === a.id);
    return `<article class="ax-card" tabindex="0" data-kind="artist" data-id="${a.id}" data-name="${esc(a.name)}" data-note="${esc(a.note || '')}">
    <div class="ax-hd"><div><div class="ax-kind">אמן/ית מחכה לאישור</div><h2>${esc(a.name)}</h2></div><span class="st-flag">נשלח ${ago(a.sent_at || a.created_at)}</span></div>
    <p class="ax-meta"><bdi>${esc([a.discipline, a.city, a.country].filter(Boolean).join(' · '))}</bdi> · ${ws.length} עבודות${a.instagram ? ` · <a href="https://instagram.com/${esc(a.instagram.replace(/^@/, ''))}" target="_blank" rel="noopener" dir="ltr">${esc(a.instagram)}</a>` : ''}${webLink(a.link) ? ` · <a href="${esc(webLink(a.link))}" target="_blank" rel="noopener">אתר</a>` : ''}</p>
    ${ws.length ? `<div class="ax-th">${ws.slice(0, 8).map(w => `<img src="${esc(w.thumb || w.image)}" alt="" loading="lazy">`).join('')}</div>${ws.map(film).join('')}${more(ws)}` : ''}
    ${a.statement ? `<p class="ax-st" dir="auto">${esc(a.statement)}</p>` : ''}
    <div class="ax-ask" data-ask hidden><label>מה לשנות? האמן/ית רואה את זה בסטודיו (עדיף באנגלית)<input name="note" dir="auto" placeholder="e.g. Add sizes to your works, then we'll put you live"></label>
      <div class="ax-acts"><button type="button" class="btn f" data-act="send-ask">שלח לאמן/ית</button><button type="button" class="btn g" data-act="cancel-ask">ביטול</button></div></div>
    <div class="ax-acts" data-main><button type="button" class="btn f" data-act="approve">אשר</button><button type="button" class="btn g" data-act="ask">בקש שינויים</button><a class="btn ax-t3" href="#/preview/${a.id}" data-act="preview">צפה בעמוד ←</a></div></article>`; };
  const works = g => { const miss = g.works.filter(w => !(w.width && w.height)).length;
    return `<article class="ax-card" tabindex="0" data-kind="works" data-name="${esc(g.name)}">
    <div class="ax-hd"><div><div class="ax-kind">עבודות חדשות לבדיקה</div><h2>${esc(g.name)}</h2></div><span class="st-flag ok">באוויר</span></div>
    <p class="ax-meta">${g.works.length} עבודות · הקש כדי להסתיר${miss ? ` · ${miss} בלי מידות (?)` : ''}</p>
    <div class="ax-grid">${g.works.map(w => `<button type="button" class="ax-t" data-w="${w.id}" data-act="flag" aria-pressed="false" aria-label="${esc(w.title)}" title="${esc([w.title, w.year, w.medium].filter(Boolean).join(' · '))}"><img src="${esc(w.thumb || w.image)}" alt="" loading="lazy">${w.width && w.height ? '' : '<i>?</i>'}</button>`).join('')}</div>${g.works.map(film).join('')}${more(g.works)}
    <div class="ax-acts"><button type="button" class="btn f" data-act="ok-works">הכל נראה טוב</button></div></article>`; };
  const tour = t => `<article class="ax-card" tabindex="0" data-kind="tour"><div class="ax-hd"><div><div class="ax-kind">בקשת סיור תלת־ממדי</div><h2>${esc(t.title)}</h2></div><span class="st-flag">${t.building ? 'בבנייה' : 'ביקש סיור'}</span></div>
    <p class="ax-meta"><bdi>${esc(t.name)}</bdi> · ${t.photos} צילומי הצבה · ${t.extra} קבצים לסיור${t.video ? ' · יש סרטון' : ''} · ${ago(t.at)}</p>
    <div class="ax-acts"><a class="btn f" href="#/preview/${t.uid}" data-act="preview">פתח את התערוכה</a></div></article>`;
  // a virtual exhibition an artist sent: every one is looked at before it goes live
  const show = s => { const ws = s.works || [], hung = ws.filter(w => w.wall).length, stands = (s.plinths || []).filter(p => p.kind === 'stand').length, boxes = (s.plinths || []).filter(p => !p.kind).length;
    return `<article class="ax-card" tabindex="0" data-kind="show" data-id="${s.id}" data-name="${esc(s.title)}">
    <div class="ax-hd"><div><div class="ax-kind">תערוכה וירטואלית מחכה לאישור</div><h2 dir="auto">${esc(s.title)}</h2></div><span class="st-flag">נשלחה ${ago(s.sent_at || Date.now())}</span></div>
    <p class="ax-meta"><bdi>${esc(s.name)}</bdi> · <bdi>${esc(s.room)}</bdi> · ${ws.length} עבודות (${hung} על קיר)${stands ? ` · ${stands} קוליסות` : ''}${boxes ? ` · ${boxes} פדסטלים` : ''}</p>
    ${ws.length ? `<div class="ax-th">${ws.slice(0, 8).map(w => `<img src="${esc(w.thumb || w.image || '')}" alt="" loading="lazy">`).join('')}</div>` : ''}
    ${s.text ? `<p class="ax-st" dir="auto">${esc(s.text)}</p>` : ''}
    <div class="ax-ask" data-ask hidden><label>מה לשנות? האמן/ית רואה את זה בעמוד התערוכה (עדיף באנגלית)<input name="note" dir="auto" placeholder="e.g. Two works hang too close; give them room"></label>
      <div class="ax-acts"><button type="button" class="btn f" data-act="send-ask">שלח לאמן/ית</button><button type="button" class="btn g" data-act="cancel-ask">ביטול</button></div></div>
    <div class="ax-acts" data-main><button type="button" class="btn f" data-act="approve">אשר</button><button type="button" class="btn g" data-act="ask">בקש שינויים</button><button type="button" class="btn g" data-act="walk">סיור בתערוכה</button><a class="btn ax-t3" href="#/preview/${s.owner_id}" data-act="preview">צפה בעמוד האמן ←</a></div></article>`; };
  const cards = [...q.waiting.map(artist), ...q.shows.map(show), ...q.groups.map(works), ...q.tours.map(tour)].join('');
  return `<p class="ax-sub" id="axSum"> </p><div class="ax-q" id="axQ">${cards}</div>
    <div class="ax-empty" id="axEmpty" ${q.n ? 'hidden' : ''}><b>אין מה לעשות</b><p class="m">כל מה שנשלח אליך טופל.</p><div class="ax-acts"><a class="btn g" href="#/admin/artists">לכל האמנים</a><a class="btn g" href="#/admin/curated">לתערוכות</a></div></div>
    <div class="ax-keys" aria-hidden="true" ${q.n ? '' : 'hidden'}><span><kbd>J</kbd> <kbd>K</kbd> מעבר בין פריטים</span><span><kbd>A</kbd> אשר</span><span><kbd>C</kbd> בקש שינויים</span><span><kbd>P</kbd> צפה בעמוד</span></div>`;
}
function recount(app) {
  const n = app.querySelectorAll('#axQ > .ax-card').length;
  const h = app.querySelector('#axH1'); if (h) h.textContent = heading(n);
  badge(n); const e = app.querySelector('#axEmpty'); if (e) e.hidden = n > 0;
  const k = app.querySelector('.ax-keys'); if (k) k.hidden = n === 0;
}
async function summary(c, app) {
  const [{ data: ps = [] }, { count: live }, { count: allWorks }] = await Promise.all([
    c.from('profiles').select('created_at').order('created_at', { ascending: false }).limit(1000),
    c.from('artists').select('id', { count: 'exact', head: true }).eq('status', 'approved'),
    c.from('works').select('id', { count: 'exact', head: true })]);
  const el = app.querySelector('#axSum'); if (!el) return;
  const week = ps.filter(p => Date.now() - new Date(p.created_at) < 7 * 864e5).length;
  el.innerHTML = `<a href="#/admin/people">השבוע הצטרפו ${week}</a> · <a href="#/admin/artists">${live ?? 0} אמנים באוויר</a> · ${allWorks ?? 0} עבודות`;
}

// approving a page also settles its works (they were looked at with the page); a note goes with a change request
async function decide(c, id, status, note) {
  const { data: pend = [] } = status === 'approved' ? await c.from('works').select('id').eq('artist_id', id).is('reviewed_at', null) : { data: [] };
  const ids = pend.map(w => w.id);
  const { error } = await c.from('artists').update({ status, note: note || null }).eq('id', id);
  if (error) return { error };
  if (ids.length) await c.from('works').update({ reviewed_at: new Date().toISOString() }).in('id', ids);
  return { ids };
}

// --- community: artists (find, hide, approve again), people ---------------------------------------------------------------
const STATUS = { pending: 'נשלח לבדיקה', changes: 'מחכה לתיקונים', draft: 'בעבודה, לא נשלח', approved: 'באוויר', hidden: 'מוסתר' };
const seg = (view, na, np) => `<div class="ax-seg"><a href="#/admin/artists" ${view === 'artists' ? 'aria-current="page"' : ''}>אמנים · ${na}</a><a href="#/admin/people" ${view === 'people' ? 'aria-current="page"' : ''}>אנשים · ${np}</a></div>`;
async function artists(c) {
  const [{ data: rows = [] }, { data: works = [] }, { count: np }] = await Promise.all([c.from('artists').select('*').order('created_at', { ascending: false }),
    c.from('works').select('artist_id, thumb, image'), c.from('profiles').select('id', { count: 'exact', head: true })]);
  const order = { pending: 0, changes: 1, draft: 2, approved: 3, hidden: 4 };
  rows.sort((a, b) => order[a.status] - order[b.status]);
  if (!rows.length) return seg('artists', 0, np ?? 0) + '<p class="m">אף אמן עוד לא יצר עמוד. כשמישהו יצור ויישלח לבדיקה, הוא יחכה לך בתור.</p>';
  const cnt = s => rows.filter(r => s === 'all' || r.status === s).length;
  const chips = [['all', 'הכל'], ['pending', 'מחכים'], ['approved', 'באוויר'], ['changes', 'מחכים לאמן'], ['hidden', 'מוסתרים']].filter(([k]) => k === 'all' || cnt(k));
  return `${seg('artists', rows.length, np ?? 0)}<div class="ax-list"><input class="ax-search" type="search" id="axFind" placeholder="חיפוש אמן/ית" aria-label="חיפוש אמן/ית" dir="auto">
    <div class="ax-chips" role="group" aria-label="סינון">${chips.map(([k, t], i) => `<button type="button" data-f="${k}" aria-pressed="${i === 0}">${t} · ${cnt(k)}</button>`).join('')}</div>
    <div id="axRows">${rows.map(a => { const ws = works.filter(w => w.artist_id === a.id), p = ws[0] && (ws[0].thumb || ws[0].image); return `<div class="ax-row" data-s="${a.status}" data-n="${esc(a.name.toLowerCase())}" data-id="${a.id}">
      <button type="button" aria-expanded="false">${p ? `<img src="${esc(p)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<span><b>${esc(a.name)}</b><span class="ax-meta"><bdi>${esc([a.discipline, a.city].filter(Boolean).join(' · '))}</bdi> · ${ws.length} עבודות</span></span><span class="st-flag ${a.status === 'approved' ? 'ok' : a.status === 'hidden' ? 'no' : ''}">${STATUS[a.status] || a.status}</span></button>
      <div class="ax-det" hidden>
        <p class="ax-meta">הצטרף/ה ${day(a.created_at)}${a.sent_at ? ` · נשלח לבדיקה ${day(a.sent_at)}` : ''}${a.instagram ? ` · <a href="https://instagram.com/${esc(a.instagram.replace(/^@/, ''))}" target="_blank" rel="noopener">${esc(a.instagram)}</a>` : ''}${webLink(a.link) ? ` · <a href="${esc(webLink(a.link))}" target="_blank" rel="noopener">אתר</a>` : ''}</p>
        ${a.statement ? `<p dir="auto">${esc(a.statement)}</p>` : ''}
        ${ws.length ? `<div class="ax-th">${ws.slice(0, 12).map(w => `<img src="${esc(w.thumb || w.image)}" alt="" loading="lazy">`).join('')}</div>` : '<p class="ax-meta">עוד אין עבודות.</p>'}
        ${a.status !== 'approved' && a.status !== 'hidden' ? `<div class="ax-ask"><label>מה לשנות, או הערה לאמן/ית (עדיף באנגלית)<input name="note" dir="auto" value="${esc(a.note || '')}" placeholder="e.g. Add sizes to your works, then we'll put you live"></label></div>` : ''}
        <div class="ax-acts"><a class="btn g" href="#/preview/${a.id}">צפה בעמוד</a>${a.status !== 'approved' ? `<button type="button" class="btn f" data-status="approved">${a.status === 'hidden' ? 'החזר לאוויר' : 'אשר'}</button>` : ''}${a.status !== 'changes' && a.status !== 'approved' && a.status !== 'hidden' ? '<button type="button" class="btn g" data-status="changes">בקש שינויים</button>' : ''}${a.status !== 'hidden' ? '<button type="button" class="btn ax-t3" data-status="hidden">הסתר</button>' : ''}</div></div></div>`; }).join('')}</div></div>`;
}
async function people(c) {
  const [{ data: rows = [] }, { count: na }] = await Promise.all([c.from('profiles').select('first_name, last_name, role, country, provider, created_at').order('created_at', { ascending: false }).limit(500),
    c.from('artists').select('id', { count: 'exact', head: true })]);
  const count = f => Object.entries(rows.reduce((o, r) => { const k = f(r) || '—'; o[k] = (o[k] || 0) + 1; return o; }, {})).sort((a, b) => b[1] - a[1]);
  const week = rows.filter(r => Date.now() - new Date(r.created_at) < 7 * 864e5).length, today = rows.filter(r => Date.now() - new Date(r.created_at) < 864e5).length;
  const kv = (t, list) => `<div class="st-card" style="margin:0"><h3 class="adm-h3">${t}</h3>${list.map(([k, v]) => `<div class="adm-kv"><span>${esc(k)}</span><b>${v}</b></div>`).join('')}</div>`;
  return `${seg('people', na ?? 0, rows.length)}<div class="ax-sum"><div><b>${today}</b><span>היום</span></div><div><b>${week}</b><span>השבוע</span></div><div><b>${rows.length}</b><span>בסך הכל</span></div></div>
    <div class="ax-cols" style="margin-top:12px">${kv('נרשמו בתור', count(r => roleName(r.role)))}${kv('נכנסו עם', count(r => r.provider === 'google' ? 'Google' : 'מייל'))}${kv('מאיפה', count(r => r.country).slice(0, 6))}</div>
    <section class="ax-sec ax-list" style="padding-top:22px"><h2>האחרונים</h2><div class="adm-table">${rows.slice(0, 60).map(r => `<div><b>${esc(who(r))}</b><span>${r.role ? roleName(r.role) : '—'}</span><span>${esc(r.country || '')}</span><span>${ago(r.created_at)}</span></div>`).join('')}</div></section>`;
}

// --- reports (21.12): "Report" on an artist page, a work or an exhibition lands in public.feedback as kind 'report' ----------------------
const WHY = { copyright: 'זכויות יוצרים', inappropriate: 'תוכן לא ראוי', other: 'אחר' }, KINDS = { artist: 'אמן/ית', work: 'עבודה', exhibition: 'תערוכה' };
const reportHref = t => { const [k, id] = String(t || '').split(':'); return k && id ? `#/${k}/${encodeURIComponent(id)}` : ''; };
async function reports(c) {
  const { data: rows, error } = await c.from('feedback').select('id,created_at,body,report_target,report_reason,status').eq('kind', 'report').order('created_at', { ascending: false }).limit(200);
  if (error) return `<p class="m">אי אפשר לקרוא דיווחים עדיין (${esc(error.message)}). ייתכן שהמיגרציה 2026-12-21_launch_legal עוד לא הורצה.</p>`;
  const open = rows.filter(r => r.status === 'open'), rest = rows.filter(r => r.status !== 'open');
  const card = r => `<article class="ax-card" data-report-id="${r.id}"><div class="ax-hd"><div><div class="ax-kind">${esc(KINDS[String(r.report_target).split(':')[0]] || 'דיווח')} · ${esc(WHY[r.report_reason] || r.report_reason || '')}</div>
    <h2 dir="auto">${esc(String(r.report_target || '').split(':').slice(1).join(':'))}</h2></div><span class="st-flag">${ago(r.created_at)}</span></div>
    ${r.body && !/^Report: /.test(r.body) ? `<p class="m" dir="auto">${esc(r.body)}</p>` : ''}
    <div class="ax-act"><a class="btn g" href="${reportHref(r.report_target)}">לפתוח את העמוד</a>${r.status === 'open' ? `<button type="button" class="btn f" data-report-done="${r.id}">טופל</button>` : `<span class="m small">טופל</span>`}</div></article>`;
  return `<section class="ax-sec"><div class="sec-h"><h2>פתוחים</h2><span class="more">${open.length}</span></div>${open.map(card).join('') || '<p class="m small">אין דיווחים פתוחים.</p>'}</section>
    ${rest.length ? `<section class="ax-sec"><div class="sec-h"><h2>טופלו</h2><span class="more">${rest.length}</span></div>${rest.slice(0, 40).map(card).join('')}</section>` : ''}`;
}

// --- the museum, lightly: what hangs in each room of the street (the museum and its exhibitions are edited on the Desk, on a computer) -----
const dshort = d => d ? new Date(d + 'T12:00').toLocaleDateString('he-IL', { day: 'numeric', month: 'short' }) : '';
async function curated(c) {
  const tdy = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  const [s, x, v] = await Promise.all([c.from('museum_slots').select('slot,exhibition_id,app_slug,live,from_date,to_date,content').order('slot'), c.from('museum_exhibitions').select('id,title'), c.from('virtual_shows').select('id,kind,title,status,works').order('created_at', { ascending: false })]);
  const slots = s.data || [], ex = x.data || [], theirs = (v.data || []).filter(r => r.kind === 'artist' && r.status === 'published');
  const name = r => r.content && r.content.title || (r.exhibition_id && (ex.find(e => e.id === r.exhibition_id) || {}).title) || r.app_slug || '';
  const state = r => !r.live ? ['', 'לא מוצגת'] : r.from_date && r.from_date > tdy ? ['', `מתוזמנת · ${dshort(r.from_date)}`] : r.to_date && r.to_date < tdy ? ['', 'הסתיימה'] : ['ok', r.to_date ? `מוצגת · עד ${dshort(r.to_date)}` : 'מוצגת'];
  return `<p class="m">המוזיאון והתערוכות נערכים רק בשולחן העבודה, במחשב: <a href="/open-studio-desk/#/museum">פתח את שולחן העבודה</a>. כאן רק מה שתלוי עכשיו בחדרי הרחוב.</p>
    <div class="list">${slots.filter(r => r.exhibition_id || r.app_slug).map(r => { const [k, t] = state(r); return `<div class="row noimg"><div class="t"><div><b>חדר ${r.slot} · ${esc(name(r))}</b></div></div><span class="st-flag ${k}">${esc(t)}</span></div>`; }).join('') || '<p class="m small">עוד לא שובצו תערוכות בחדרים. הרחוב מציג את התערוכות המובנות.</p>'}</div>
    ${theirs.length ? `<section class="sec"><div class="sec-h"><h2>של האמנים עצמם</h2><span class="more">${theirs.length} מפורסמות</span></div><div class="list">${theirs.map(r => `<div class="row noimg"><div class="t"><div><b>${esc(r.title)}</b></div><div class="m">${r.works.length} עבודות</div></div><button class="btn g" data-unpublish="${r.id}">הורד</button></div>`).join('')}</div></section>` : ''}`;
}

// --- exhibitions: every exhibition the app shows. The owner's own first; all the others below, each one hidden or brought back,
// --- or sent to the museum. Nothing is deleted here (hiding is undone with one tap).
let HID = new Set();
const exKind = e => e.demo ? 'הדגמה' : e.kind === 'online' ? 'וירטואלית' : 'אמיתית';
const exMine = e => !e.demo && e.artist && (e.artist === M.artist || e.artist.name === M.artist.name);
const exRow = e => { const off = HID.has('ex:' + e.slug); return `<div class="row noimg ax-ex"><div class="t"><div><b>${esc(e.title)}</b></div><div class="m">${esc(e.artist ? e.artist.name : '')}${e.year ? ' · ' + esc(e.year) : ''} · ${exKind(e)}</div></div>
  <span class="st-flag ${off ? '' : 'ok'}">${off ? 'מוסתרת' : 'באפליקציה'}</span>
  ${off ? '' : `<a class="btn g" href="#/exhibition/${esc(e.slug)}">פתח</a>`}<a class="btn g" href="/open-studio-desk/#/museum">למוזיאון</a>
  <button type="button" class="btn g" data-hide="ex:${esc(e.slug)}">${off ? 'החזר' : 'הסתר'}</button></div>`; };
async function showsTab(c) {
  const { data } = await c.from('app_hidden').select('key'); HID = new Set((data || []).map(r => r.key));
  const all = (M.allExhibitions || M.exhibitions).slice().sort((a, b) => (+b.year || 0) - (+a.year || 0));
  const mine = all.filter(exMine), rest = all.filter(e => !exMine(e)), shown = rest.filter(e => !HID.has('ex:' + e.slug));
  return `<div class="ax-narrow"><p class="m">כל התערוכות שהאפליקציה מציגה. "הסתר" מוריד תערוכה מהאפליקציה בלי למחוק אותה, ואפשר להחזיר בלחיצה. תערוכות המוזיאון נערכות בשולחן העבודה.</p>
    <section class="sec"><div class="sec-h"><h2>אלעד אמסלם</h2><span class="more">${mine.length} תערוכות</span></div><div class="list">${mine.map(exRow).join('') || '<p class="m small">אין עדיין.</p>'}</div></section>
    <section class="sec"><div class="sec-h"><h2>שאר התערוכות באפליקציה</h2><span class="more">${rest.length}</span></div>
      ${shown.length ? `<p><button type="button" class="btn g" data-hideall="${shown.map(e => 'ex:' + e.slug).join('|')}">הסתר את כל ה־${shown.length} מהאפליקציה</button></p>` : ''}
      <div class="list">${rest.map(exRow).join('') || '<p class="m small">אין.</p>'}</div></section></div>`;
}

// --- the agent: two ways, one conversation ----------------------------------------------------------------------------------------
//   "המחשב שלי": Claude Code on the owner's own computer (studio/agent/bridge.mjs) edits the code and content. From the phone it needs the
//                address of the computer on a private network (Tailscale: see studio/agent/PHONE.md), saved here.
//   "ענן":        a function in the cloud (supabase/functions/agent-chat) talks, sharpens, and files a precise request for the developers.
const BRIDGE = 'http://127.0.0.1:8799', AGENT = 'https://hlpzqeosdavfuzjgpwhy.supabase.co/functions/v1/agent-chat';
const agentTab = () => `<div class="ag"><p class="m">שיחה עם הסוכן של Open Studio: הוא מכיר את האפליקציה, את החזון ואת הכללים, שואל שאלות ומדייק. בענן הוא מדבר ומגיש בקשה מדויקת למפתחים (עובד גם מהנייד, בלי המחשב). במחשב שלך הוא גם עורך את הקוד והתוכן בעצמו.</p>
  <div class="ag-seg" role="group" aria-label="איפה הסוכן רץ"><button type="button" data-agm="cloud">ענן</button><button type="button" data-agm="pc">המחשב שלי</button></div>
  <div class="ag-st" id="agSt">בודק חיבור…</div><div class="ag-set" id="agSet" hidden></div>
  <div class="ag-log" id="agLog" aria-live="polite"></div>
  <form class="ag-in" id="agForm" hidden><textarea id="agTxt" rows="2" placeholder="מה לעשות?" aria-label="הודעה לסוכן"></textarea><button class="btn f" type="submit" id="agGo">שלח</button></form></div>`;
function wireAgent(app, c) {
  const $ = s => app.querySelector(s), st = $('#agSt'), set = $('#agSet'), log = $('#agLog'), form = $('#agForm'), txt = $('#agTxt'), go = $('#agGo');
  const get = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  let mode = get('os-agent-mode') || 'cloud', token = get('os-agent-token'), session = '', hist = [];
  const url = () => (get('os-agent-url') || BRIDGE).replace(/\/+$/, '');
  try { session = sessionStorage.getItem('os-agent-session') || ''; } catch {}
  const add = (cls, t) => { const d = document.createElement('div'); d.className = 'ag-m ' + cls; d.textContent = t; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; };
  const head = () => ({ authorization: `Bearer ${token}`, 'content-type': 'application/json' });
  const paint = () => app.querySelectorAll('[data-agm]').forEach(b => b.setAttribute('aria-pressed', b.dataset.agm === mode));
  const check = async () => {
    paint(); form.hidden = true; set.hidden = true; st.textContent = 'בודק חיבור…';
    if (mode === 'cloud') {                                           // the cloud: a one-line test that the function answers and has its key
      try {
        const { data: { session: ss } } = await c.auth.getSession();
        const r = await fetch(AGENT, { method: 'POST', headers: { Authorization: `Bearer ${ss.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [] }) });
        const d = await r.json().catch(() => ({}));
        if (r.status === 503 || d.error === 'no_key') { st.textContent = 'הסוכן בענן עוד לא מחובר: חסר לו מפתח.'; set.hidden = false; set.innerHTML = '<p class="m">כדי לחבר אותו: ב־GitHub, בהגדרות של המאגר (Settings → Secrets and variables → Actions), ממלאים את הסוד <b dir="ltr">ANTHROPIC_API_KEY</b> במפתח של Anthropic. אחרי זה הוא מחובר לבד, בהרצה הבאה של "Supabase functions". את המפתח לא שולחים בשיחה.</p>'; return; }
        if (r.status === 404) { st.textContent = 'הסוכן בענן עוד לא הועלה. הוא יעלה עם הפרסום הבא.'; return; }
        st.textContent = 'מחובר בענן. הוא מדבר, מדייק ומגיש בקשות מדויקות למפתחים.'; form.hidden = false; txt.focus();
      } catch { st.textContent = 'אין חיבור לענן כרגע.'; }
      return;
    }
    let r; try { r = await (await fetch(url() + '/status', { headers: head() })).json(); } catch { r = null; }
    if (!r) {
      st.textContent = 'המחשב לא מחובר.'; set.hidden = false;
      set.innerHTML = `<p class="m">במחשב: פותחים את התיקייה <b dir="ltr">Documents\\site-work\\studio\\agent</b> ולוחצים פעמיים על <b dir="ltr">start-agent.cmd</b> (בפעם הראשונה צריך להיכנס ל־Claude Code: להריץ <code>claude</code> ולכתוב /login). מהנייד צריך את הכתובת של המחשב ברשת הפרטית (Tailscale), כתובת <b dir="ltr">https://…ts.net</b>: </p><input class="ax-search" id="agUrl" dir="ltr" autocomplete="off" aria-label="כתובת המחשב" placeholder="https://my-pc.tailnet.ts.net" value="${esc(get('os-agent-url'))}"><div class="ax-acts"><button class="btn f" type="button" id="agUrlGo">שמור ונסה שוב</button></div>`;
      $('#agUrlGo').onclick = () => { put('os-agent-url', $('#agUrl').value.trim()); check(); }; return;
    }
    if (!r.authed) { st.textContent = 'מחובר לגשר. צריך להדביק את הקוד פעם אחת.'; set.hidden = false; set.innerHTML = '<p class="m">בחלון של הגשר מודפס "Token". העתק אותו והדבק כאן:</p><input class="ax-search" id="agTok" dir="ltr" autocomplete="off" aria-label="הקוד של הגשר"><button class="btn f" type="button" id="agTokGo">שמור</button>'; $('#agTokGo').onclick = () => { token = $('#agTok').value.trim(); put('os-agent-token', token); check(); }; return; }
    st.textContent = r.mock ? 'מחובר למחשב (מצב בדיקה).' : 'מחובר למחשב. הוא עורך את הקוד והתוכן בעצמו.'; form.hidden = false; txt.focus();
  };
  app.querySelectorAll('[data-agm]').forEach(b => b.onclick = () => { mode = b.dataset.agm; put('os-agent-mode', mode); check(); });
  form.onsubmit = async e => {
    e.preventDefault(); const message = txt.value.trim(); if (!message) return;
    txt.value = ''; add('me', message); go.disabled = true; const ai = add('ai', '…'); let text = '';
    try {
      if (mode === 'cloud') {
        hist.push({ role: 'user', content: message });
        const { data: { session: ss } } = await c.auth.getSession();
        const res = await fetch(AGENT, { method: 'POST', headers: { Authorization: `Bearer ${ss.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: hist }) });
        const d = await res.json().catch(() => ({}));
        if (!res.ok || d.error) throw new Error(d.error === 'no_key' ? 'חסר מפתח לסוכן בענן' : d.error || `שגיאה ${res.status}`);
        text = d.reply || ''; ai.textContent = text; hist.push({ role: 'assistant', content: text });
        (d.filed || []).forEach(t => add('tool', `הוגשה בקשה למפתחים: ${t}`));
      } else {
        const res = await fetch(url() + '/ask', { method: 'POST', headers: head(), body: JSON.stringify({ message, session }) });
        if (!res.ok) throw new Error(res.status === 401 ? 'הקוד לא נכון' : `שגיאה ${res.status}`);
        const rd = res.body.getReader(), dec = new TextDecoder(); let buf = '';
        for (;;) {
          const { done, value } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true });
          let i; while ((i = buf.indexOf('\n')) >= 0) {
            const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l) continue;
            let j; try { j = JSON.parse(l); } catch { continue; }
            if (j.t) { text += j.t; ai.textContent = text; log.scrollTop = log.scrollHeight; }
            if (j.tool) add('tool', `עובד: ${j.tool}`);
            if (j.done) { if (j.session) { session = j.session; try { sessionStorage.setItem('os-agent-session', session); } catch {} } if (j.error) add('ai', `לא הצליח: ${j.error}`); }
          }
        }
        if (!text) ai.remove();
      }
    } catch (er) { ai.textContent = `לא הצליח: ${er.message}`; if (mode === 'cloud') hist.pop(); }
    go.disabled = false; txt.focus();
  };
  txt.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) form.requestSubmit(); };
  check();
}

// --- walking through an exhibition that waits for approval (the room is built from the saved row, as a visitor will see it) ---------
async function walkShow(c, id) {
  const { data: r, error } = await c.from('virtual_shows').select('*').eq('id', id).single(); if (error) throw error;
  const [synth, { openSpace }] = await Promise.all([import('./space/synth.js'), import('./space/space.js')]);
  const works = (r.works || []).map(w => ({ id: w.id, kind: w.kind === 'object' ? 'object' : 'work', title: w.title, image: w.image, thumb: w.thumb, width: w.width, height: w.height, depth: w.depth, year: w.year, medium: w.medium, artist: { name: '' }, category: w.category || '', ...(w.model ? { model: w.model } : {}), ...(w.video ? { video: w.video } : {}), ...(w.placement ? { placement: w.placement } : {}), ...(w.frame ? { frame: w.frame } : {}) }));
  const placements = Object.fromEntries((r.works || []).filter(w => w.wall).map(w => [w.id, { wall: w.wall, a: w.a, y: w.y }]));
  const made = await synth.buildRoom({ title: r.title, room: r.room, paint: r.paint || '', centre: r.centre, works, placements, plinths: r.plinths || [] }, u => u);
  await openSpace({ spec: made.spec, works, src: u => u, onClose: () => made.revoke() });
}

// --- the system: how the app is, asking for a change, trying it as someone new ----------------------------------------
const gh = p => fetch(`https://api.github.com/repos/${REPO}/${p}`, { headers: { Accept: 'application/vnd.github+json' } }).then(r => r.ok ? r.json() : null).catch(() => null);
const healthState = () => (HC && Date.now() - HC.t < 6e5 ? HC.p : (HC = { t: Date.now(), p: Promise.all([gh('issues?labels=app-health&state=open'), gh('actions/runs?per_page=40')]).then(([issues, runs]) => ({ issues, runs })) }).p);
function system() {
  return `<div class="ax-two"><div>
    <section class="ax-sec"><h2>תקינות</h2><div class="ax-health" id="axHealth"><p class="m">בודק…</p></div></section>
    <section class="ax-sec"><h2>בקשת שינוי</h2>
      <form class="st-form" id="rqForm" style="padding:0"><label>כתוב מה לשנות או להוסיף, בכל שפה. זה הופך למשימה לסשן הלילי, והדברים שנוגעים לעיצוב, להתחברות או לנתונים מחכים לאישור שלך.<textarea name="body" dir="auto" rows="3" required minlength="3"></textarea></label><div class="btns"><button class="btn f" type="submit">שלח</button></div></form>
      <div id="axReqs"></div></section></div>
    <div><section class="ax-sec"><h2>לנסות את האפליקציה כמשתמש חדש</h2>
      <p class="m">סיור בכל מסכי ההרשמה כמו שמשתמש חדש רואה אותם. בלי מייל ובלי קוד אמיתי, ושום דבר לא נשמר. החשבון שלך נשאר מחובר מתחת, ובפס למעלה יש יציאה.</p>
      <div class="ax-acts"><button type="button" class="btn f" data-preview="visitor">סיור כמבקר חדש</button><button type="button" class="btn g" data-preview="artist">סיור כאמן חדש</button></div>
      <details class="st-card adm-real" id="axReal"><summary>בדיקה אמיתית, עם חשבון בדיקה</summary><p class="m">הרשמה אמיתית כאדם חדש, מההתחלה, בלי לגעת בחשבון שלך (מייל וקוד אמיתיים):</p>
        <ol class="m small adm-steps"><li>פותחים חלון גלישה פרטית (באייפון: לשוניות ואז פרטי; בכרום: חלון אנונימי) בכתובת <b dir="ltr">eladamsalem.com/open-studio</b>.</li>
          <li>בוחרים "Continue with email" ומדביקים: <code id="admAlias" dir="ltr"></code> <button type="button" class="btn g" id="admCopy">העתק</button></li>
          <li>הקוד מגיע ל־<b dir="ltr">ooopenstudio@gmail.com</b>. ממשיכים כמו כל אחד: פרטים, ואז "I make art" או "I love art".</li></ol>
        <p class="m small">כל כתובת עם "+" היא חשבון חדש עם אותה תיבת מייל. כשמסיימים מוחקים אותם כאן, עם כל מה שיצרו.</p>
        <div id="admTests"><p class="m small">טוען את חשבונות הבדיקה…</p></div></details></section></div></div>
    <section class="ax-sec ax-ph"><h2>טלפונים</h2><p class="m small">איך החללים התלת־ממדיים רצים אצל מבקרים אמיתיים, ב־60 הימים האחרונים: כל ביקור שלך ורבע מהשאר. בלי פרטים אישיים.</p><div id="axPhones"><p class="m">טוען…</p></div></section>`;
}

// --- Phones: real-phone data (public.phone_vitals, sent by app.js osVitals), per space and per kind of device -------------------
// A red flag when a space crosses a line: an iPhone's first frame over 6 s (10 s on anything else), a median frame over 50 ms,
// or any crash or lost graphics context.
const PH_DEV = { iphone: 'אייפון', ipad: 'אייפד', android: 'אנדרואיד', desktop: 'מחשב', other: 'אחר' };
const PH_LINE = { ff: { iphone: 6000, ipad: 6000 }, ffOther: 10000, med: 50 };
const phMed = a => { const s = a.filter(v => v != null).sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
const phMax = a => { const s = a.filter(v => v != null); return s.length ? Math.max(...s) : null; };
const phSec = ms => ms == null ? '—' : (ms / 1000).toFixed(1) + ' שנ׳';
const phMs = ms => ms == null ? '—' : Math.round(ms) + ' מ״ש';
const phMb = mb => mb == null ? '—' : mb + ' MB';
function phSpace(k) {
  if (k === 'museum') return 'המוזיאון';
  const m = String(k).match(/^(tour|room):(.+)$/); if (!m) return k;
  const e = ((M && (M.allExhibitions || M.exhibitions)) || []).find(x => x.slug === m[2]);
  return `${m[1] === 'room' ? 'חדר וירטואלי' : 'סיור'} · ${e ? e.title : m[2]}`;
}
async function fillPhones(app, c) {
  const box = app.querySelector('#axPhones'); if (!box) return;
  const since = new Date(Date.now() - 60 * 864e5).toISOString();
  const { data: rows, error } = await c.from('phone_vitals').select('created_at,space,device,model,browser,screen_w,screen_h,dpr,first_frame_ms,frame_med_ms,frame_p95_ms,frame_worst_ms,heap_mb,tex_mb,context_lost,crashed,errors,seconds,owner,test')
    .gte('created_at', since).order('created_at', { ascending: false }).limit(3000);
  if (error) { box.innerHTML = `<p class="m">לא נקרא: ${esc(error.message)}</p>`; return; }
  if (!rows.length) { box.innerHTML = '<p class="m">עוד אין ביקורים. הם יגיעו מהביקור הראשון בסיור או במוזיאון.</p>'; return; }
  const groups = new Map();
  for (const r of rows) { const k = r.space + '|' + r.device; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
  const flags = [], lines = [...groups.entries()].map(([k, rs]) => {
    const [space, device] = k.split('|'), ff = phMed(rs.map(r => r.first_frame_ms)), med = phMed(rs.map(r => r.frame_med_ms)), worst = phMax(rs.map(r => r.frame_worst_ms));
    const tex = phMed(rs.map(r => r.tex_mb)), heap = phMed(rs.map(r => r.heap_mb)), crash = rs.filter(r => r.crashed).length, lost = rs.filter(r => r.context_lost).length;
    const line = PH_LINE.ff[device] || PH_LINE.ffOther, why = [];
    if (ff != null && ff > line) why.push(`טעינה ${phSec(ff)} (הסף ${line / 1000})`);
    if (med != null && med > PH_LINE.med) why.push(`פריים ${phMs(med)} (הסף ${PH_LINE.med})`);
    if (crash) why.push(`${crash} קריסות`);
    if (lost) why.push(`${lost} פעמים הגרפיקה נפלה`);
    if (why.length) flags.push(`${phSpace(space)}, ${PH_DEV[device] || device}: ${why.join(', ')}`);
    return { space, device, n: rs.length, ff, med, worst, tex, heap, crash, lost, bad: why.length > 0, tests: rs.filter(r => r.test).length };
  }).sort((a, b) => (b.bad - a.bad) || (b.n - a.n));
  const score = r => (r.crashed ? 1e9 : 0) + (r.context_lost ? 1e8 : 0) + (r.first_frame_ms || 0) + 20 * (r.frame_worst_ms || 0);
  const worst5 = rows.slice().sort((a, b) => score(b) - score(a)).slice(0, 5);
  const tests = rows.filter(r => r.test).length;
  box.innerHTML = `${flags.length ? `<div class="ax-ph-flags">${flags.map(f => `<p class="st-status no">${esc(f)}</p>`).join('')}</div>` : '<p class="st-status ok">כל החללים בתוך הספים.</p>'}
    <div class="ax-ph-t" role="table">
      <div role="row" class="h"><span>חלל</span><span>מכשיר</span><span>ביקורים</span><span>טעינה</span><span>פריים</span><span>הגרוע</span><span>זיכרון</span><span>קריסות</span></div>
      ${lines.map(l => `<div role="row" class="${l.bad ? 'bad' : ''}"><b>${l.bad ? '<i class="ax-ph-dot" aria-label="חצה סף"></i>' : ''}${esc(phSpace(l.space))}</b><span>${PH_DEV[l.device] || esc(l.device)}</span><span>${l.n}${l.tests ? ` <em>(${l.tests} בדיקה)</em>` : ''}</span><span>${phSec(l.ff)}</span><span>${phMs(l.med)}</span><span>${phMs(l.worst)}</span><span>${phMb(l.tex)}${l.heap != null ? ` · JS ${l.heap}` : ''}</span><span>${l.crash + l.lost || '—'}</span></div>`).join('')}
    </div>
    <h3 class="ax-ph-h">חמשת הביקורים הגרועים</h3>
    <div class="ax-ph-t w5" role="table">
      ${worst5.map(r => `<div role="row"><b>${esc(phSpace(r.space))}</b><span dir="ltr">${esc([r.model, r.browser].filter(Boolean).join(' · '))}</span><span dir="ltr">${r.screen_w}×${r.screen_h} @${r.dpr}</span><span>טעינה ${phSec(r.first_frame_ms)}</span><span>פריים ${phMs(r.frame_med_ms)} / ${phMs(r.frame_worst_ms)}</span><span>${phMb(r.tex_mb)}</span><span>${r.crashed ? '<span class="st-flag no">קרס</span>' : r.context_lost ? '<span class="st-flag no">גרפיקה נפלה</span>' : ''}${r.test ? '<span class="st-flag">בדיקה</span>' : ''}${r.owner ? '<span class="st-flag">שלך</span>' : ''}</span><span>${ago(r.created_at)}</span></div>`).join('')}
    </div>
    <p class="m small">טעינה: מהכניסה לחלל ועד הפריים הראשון (חציון). פריים: חציון זמן הפריים ב־20 השניות הראשונות; הגרוע: הפריים הארוך ביותר. זיכרון: התמונות בזיכרון הגרפי (חציון), ו־JS כשהדפדפן מדווח. ${rows.length} ביקורים${tests ? `, ${tests} מהם שורות בדיקה` : ''}.</p>`;
}
async function fillSystem(app, c) {
  const { issues, runs } = await healthState();
  const latest = new Map();
  for (const r of (runs && runs.workflow_runs) || []) if (!latest.has(r.name) && !/pages build/.test(r.name)) latest.set(r.name, r);
  const mark = r => r.status !== 'completed' ? ['', 'רץ'] : r.conclusion === 'success' ? ['ok', 'תקין'] : ['no', r.conclusion === 'failure' ? 'נכשל' : r.conclusion];
  const all = [...latest.values()], bad = all.filter(r => mark(r)[0] === 'no'), row = r => `<a class="row noimg" href="${esc(r.html_url)}" target="_blank" rel="noopener"><div class="t"><div><b>${esc(r.name)}</b></div><div class="m">${ago(r.created_at)}</div></div><span class="st-flag ${mark(r)[0]}">${esc(mark(r)[1])}</span></a>`;
  const box = app.querySelector('#axHealth'); if (!box) return;
  box.innerHTML = `${issues && issues.length ? `<p class="st-status no">משהו שבור: <a href="${esc(issues[0].html_url)}" target="_blank" rel="noopener" dir="ltr">${esc(issues[0].title)}</a>. הסשן הלילי מטפל בזה.</p>` : issues ? `<p class="st-status ok">הכל תקין${all.length ? `: ${all.length - bad.length} מתוך ${all.length} הבדיקות עוברות` : ''}.</p>` : '<p class="m">GitHub לא ענה כרגע.</p>'}
    ${bad.length ? `<div class="list">${bad.map(row).join('')}</div>` : ''}
    ${all.length ? `<details><summary>כל הריצות האחרונות (${all.length})</summary><div class="list">${all.map(row).join('')}</div></details>` : ''}
    <p class="m small"><a href="https://github.com/${REPO}/blob/studio/studio/app/health/log.md" target="_blank" rel="noopener">מה הסשן הלילי עשה, לילה אחרי לילה</a></p>`;
  const { data: rows = [] } = await c.from('change_requests').select('*').order('created_at', { ascending: false }).limit(30);
  const rq = app.querySelector('#axReqs'); if (!rq) return;
  const st = r => r.status === 'open' ? 'מחכה' : r.status === 'filed' ? `בטיפול${r.issue ? ` (<a href="https://github.com/${REPO}/issues/${r.issue}" target="_blank" rel="noopener">#${r.issue}</a>)` : ''}` : 'בוצע';
  const one = r => `<div class="row noimg"><div class="t"><div>${esc(r.body.slice(0, 160))}</div><div class="m">${ago(r.created_at)} · ${st(r)}</div></div></div>`;
  const openN = rows.filter(r => r.status !== 'done').length;
  rq.innerHTML = rows.length ? `<details><summary>הבקשות שלי (${rows.length}${openN ? `, ${openN} פתוחות` : ''})</summary><div class="list">${rows.map(one).join('')}</div></details>` : '';
}

async function callUsers(c, body) {
  const { data: { session } } = await c.auth.getSession();
  const r = await fetch(USERS, { method: 'POST', headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({ error: 'אין תשובה.' }));
  if (!r.ok || d.error) throw new Error(d.error || 'זה לא עבד.');
  return d;
}

// --- one small message at the bottom; the last decision can be undone -------------------------------------------------------
let TT;
function toast(msg, undo) {
  let t = document.getElementById('axToast');
  if (!t) { t = document.createElement('div'); t.id = 'axToast'; t.className = 'ax-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">בטל</button>' : ''}`; t.hidden = false;
  if (undo) t.querySelector('button').onclick = async () => { t.hidden = true; await undo(); };
  clearTimeout(TT); TT = setTimeout(() => { t.hidden = true; }, undo ? 9000 : 5000);
}
const fail = e => toast(`לא הצליח: ${e.message || e}`);

function wire(app, c, tab) {
  app.querySelectorAll('[data-report-done]').forEach(b => b.onclick = async () => { b.disabled = true; const { error } = await c.from('feedback').update({ status: 'done' }).eq('id', +b.dataset.reportDone); if (error) { b.disabled = false; return; } again(); });
  const $ = s => app.querySelector(s), go = GO;
  app.querySelectorAll('[data-preview]').forEach(b => b.onclick = async () => {
    const { startPreview } = await import('./auth.js');
    startPreview(b.dataset.preview); go('#/welcome');
  });
  if (KEYS) { document.removeEventListener('keydown', KEYS); KEYS = null; }
  if (tab === 'queue') {
    summary(c, app);
    // a card leaves the list at once; the toast can bring the decision back
    const leave = (card, msg, undo) => { card.classList.add('out'); setTimeout(() => { card.remove(); recount(app); }, 170); QC = null; toast(msg, async () => { try { await undo(); } catch (e) { return fail(e); } again(); }); };
    const q = $('#axQ');
    q.addEventListener('click', async e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const card = b.closest('.ax-card'), act = b.dataset.act;
      if (act === 'preview') return;
      if (act === 'walk') { const t0 = b.textContent; b.disabled = true; b.textContent = 'בונה את החדר…'; try { await walkShow(c, card.dataset.id); } catch (er) { fail(er); } b.disabled = false; b.textContent = t0; return; }
      if (act === 'flag') {
        const on = !b.classList.contains('x'); b.classList.toggle('x', on); b.setAttribute('aria-pressed', on);
        const bad = card.querySelectorAll('.ax-t.x').length, all = card.querySelectorAll('.ax-t').length;
        card.querySelector('[data-act=ok-works]').textContent = !bad ? 'הכל נראה טוב' : bad === all ? 'הסתר את כולן' : `אשר ${all - bad}, הסתר ${bad}`; return;
      }
      if (act === 'ask') { card.querySelector('[data-main]').hidden = true; const box = card.querySelector('[data-ask]'); box.hidden = false; box.querySelector('input').focus(); return; }
      if (act === 'cancel-ask') { card.querySelector('[data-ask]').hidden = true; card.querySelector('[data-main]').hidden = false; return; }
      b.disabled = true;
      if (card.dataset.kind === 'artist') {
        const note = card.querySelector('[name=note]').value.trim(), status = act === 'approve' ? 'approved' : 'changes';
        if (status === 'changes' && !note) { b.disabled = false; card.querySelector('[name=note]').focus(); return; }
        const { error, ids } = await decide(c, card.dataset.id, status, status === 'approved' ? '' : note);
        if (error) { b.disabled = false; return fail(error); }
        leave(card, `${status === 'approved' ? 'אושר/ה' : 'נשלחה בקשה לשינויים'}: ${card.dataset.name}`, async () => { const { error: er } = await c.from('artists').update({ status: 'pending', note: card.dataset.note || null }).eq('id', card.dataset.id); if (er) throw er; if (ids.length) await c.from('works').update({ reviewed_at: null }).in('id', ids); });
      } else if (card.dataset.kind === 'show') {
        const note = card.querySelector('[name=note]').value.trim(), status = act === 'approve' ? 'published' : 'changes';
        if (status === 'changes' && !note) { b.disabled = false; card.querySelector('[name=note]').focus(); return; }
        const { error } = await c.from('virtual_shows').update({ status, note: status === 'published' ? null : note }).eq('id', card.dataset.id);
        if (error) { b.disabled = false; return fail(error); }
        leave(card, `${status === 'published' ? 'התערוכה אושרה' : 'נשלחה בקשה לשינויים'}: ${card.dataset.name}`, async () => { const { error: er } = await c.from('virtual_shows').update({ status: 'pending', note: null }).eq('id', card.dataset.id); if (er) throw er; });
      } else if (act === 'ok-works') {
        const ids = $$(card, '.ax-t').map(t => t.dataset.w), hid = $$(card, '.ax-t.x').map(t => t.dataset.w), okk = ids.filter(i => !hid.includes(i)), now = new Date().toISOString();
        const jobs = [okk.length && c.from('works').update({ reviewed_at: now, hidden: false }).in('id', okk), hid.length && c.from('works').update({ reviewed_at: now, hidden: true }).in('id', hid)].filter(Boolean);
        const res = await Promise.all(jobs), er = res.find(r => r.error);
        if (er) { b.disabled = false; return fail(er.error); }
        leave(card, `${card.dataset.name}: ${okk.length ? `${okk.length} אושרו` : ''}${okk.length && hid.length ? ', ' : ''}${hid.length ? `${hid.length} הוסתרו` : ''}`, async () => { const { error: e2 } = await c.from('works').update({ reviewed_at: null, hidden: false }).in('id', ids); if (e2) throw e2; });
      }
    });
    q.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[name=note]')) { e.preventDefault(); e.target.closest('.ax-card').querySelector('[data-act=send-ask]').click(); } });
    KEYS = e => {
      if (!document.querySelector('#axQ')) { document.removeEventListener('keydown', KEYS); return; }
      if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      const cards = $$(app, '#axQ > .ax-card'), i = cards.findIndex(x => x.classList.contains('key')), k = e.key.toLowerCase();
      const pick = j => { cards.forEach(x => x.classList.remove('key')); const x = cards[Math.max(0, Math.min(cards.length - 1, j))]; if (x) { x.classList.add('key'); x.scrollIntoView({ block: 'nearest' }); } };
      const on = cards[i], hit = s => (on && on.querySelector(s)) || { click() {} };
      if (k === 'j') pick(i + 1); else if (k === 'k') pick(i < 0 ? 0 : i - 1);
      else if (k === 'a') hit('[data-act=approve],[data-act=ok-works]').click();
      else if (k === 'c') hit('[data-act=ask]').click();
      else if (k === 'p') hit('[data-act=preview]').click();
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', KEYS);
  }
  if (tab === 'artists') {
    const rows = $$(app, '.ax-row'), find = $('#axFind');
    if (find) {
      let f = 'all';
      const filter = () => rows.forEach(r => { r.hidden = !((f === 'all' || r.dataset.s === f) && (!find.value.trim() || r.dataset.n.includes(find.value.trim().toLowerCase()))); });
      find.oninput = filter;
      $$(app, '[data-f]').forEach(b => b.onclick = () => { f = b.dataset.f; $$(app, '[data-f]').forEach(x => x.setAttribute('aria-pressed', x === b)); filter(); });
      rows.forEach(r => r.querySelector(':scope > button').onclick = ev => { const d = r.querySelector('.ax-det'); d.hidden = !d.hidden; ev.currentTarget.setAttribute('aria-expanded', !d.hidden); });
      $$(app, '.ax-row [data-status]').forEach(b => b.onclick = async () => {
        const row = b.closest('.ax-row'), n = row.querySelector('[name=note]'), note = n ? n.value.trim() : '';
        if (b.dataset.status === 'changes' && !note) { n.focus(); n.placeholder = 'What should change? (the artist sees it in their studio)'; return; }
        b.disabled = true;
        const { error } = await decide(c, row.dataset.id, b.dataset.status, note);
        if (error) { b.disabled = false; return fail(error); }
        toast(`${row.querySelector('b').textContent}: ${{ approved: 'באוויר', hidden: 'הוסתר/ה', changes: 'נשלחה בקשה לשינויים' }[b.dataset.status]}`); again();
      });
    }
  }
  if (tab === 'system') {
    fillSystem(app, c); fillPhones(app, c);
    const rq = $('#rqForm');
    rq.onsubmit = async e => { e.preventDefault(); const body = new FormData(rq).get('body').trim(); const { error } = await c.from('change_requests').insert({ body }); if (error) return fail(error); rq.reset(); toast('הבקשה נשלחה'); fillSystem(app, c); };
    const real = $('#axReal'), alias = $('#admAlias');
    const t = new Date(), p = n => String(n).padStart(2, '0');
    alias.textContent = `ooopenstudio+t${p(t.getMonth() + 1)}${p(t.getDate())}${p(t.getHours())}${p(t.getMinutes())}@gmail.com`;
    $('#admCopy').onclick = () => navigator.clipboard.writeText(alias.textContent).then(() => { $('#admCopy').textContent = 'הועתק'; });
    const list = async () => {
      const box = $('#admTests'); if (!box) return;
      try {
        const { accounts } = await callUsers(c, { action: 'list' });
        box.innerHTML = accounts.length ? `<div class="list">${accounts.map(a => `<div class="row noimg"><div class="t"><div><b dir="ltr">${esc(a.email)}</b></div><div class="m">${esc(a.name || 'עוד בלי שם')} · ${a.role === 'artist' ? `אמן/ית${a.artist ? ` (${a.artist === 'pending' ? 'מחכה' : a.artist === 'approved' ? 'מאושר' : 'מוסתר'})` : ''}` : roleName(a.role)} · ${day(a.created_at)}</div></div><button type="button" class="btn g" data-del-user="${a.id}">מחק</button></div>`).join('')}</div>` : '<p class="m small">אין כרגע חשבונות בדיקה.</p>';
        box.querySelectorAll('[data-del-user]').forEach(b => b.onclick = async () => {
          if (!confirm('למחוק את חשבון הבדיקה ואת כל מה שהוא יצר?')) return;
          b.disabled = true;
          try { await callUsers(c, { action: 'delete', id: b.dataset.delUser }); list(); } catch (e) { fail(e); b.disabled = false; }
        });
      } catch (e) { box.innerHTML = `<p class="m small">${esc(e.message)}</p>`; }
    };
    let loaded = false; real.ontoggle = () => { if (real.open && !loaded) { loaded = true; list(); } };
  }
  if (tab === 'agent') wireAgent(app, c);
  if (tab === 'shows') {
    const apply = () => { M.hidden = HID; M.exhibitions = (M.allExhibitions || M.exhibitions).filter(e => !HID.has('ex:' + e.slug));
      try { const cc = JSON.parse(localStorage.getItem('os-community') || 'null'); if (cc) { cc.hidden = [...HID].map(key => ({ key })); localStorage.setItem('os-community', JSON.stringify(cc)); } } catch {} };
    const set = async (keys, hide) => {
      const { error } = hide ? await c.from('app_hidden').upsert(keys.map(key => ({ key }))) : await c.from('app_hidden').delete().in('key', keys);
      if (error) return fail(error);
      keys.forEach(k => hide ? HID.add(k) : HID.delete(k)); apply(); go(location.hash, true);
      toast(`${hide ? 'הוסתרו' : 'הוחזרו'} ${keys.length}`, () => set(keys, !hide));
    };
    $$(app, '[data-hide]').forEach(b => b.onclick = () => set([b.dataset.hide], !HID.has(b.dataset.hide)));
    $$(app, '[data-hideall]').forEach(b => b.onclick = () => set(b.dataset.hideall.split('|'), true));
  }
  app.querySelectorAll('[data-unpublish]').forEach(b => b.onclick = async () => { await c.from('virtual_shows').update({ status: 'draft' }).eq('id', b.dataset.unpublish); go(location.hash, true); });
}
