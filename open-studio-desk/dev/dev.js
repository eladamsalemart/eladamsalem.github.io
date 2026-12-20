// Open Studio Lab (published by "Open Studio app" from BOTH branches' copy of the workflow: keep desk/dev in both): the development platform, apart from the Desk (which runs the app day to day: artists, people,
// exhibitions, the museum's content, conversations). Here the owner works with the LIVE lead session on building the app.
// Eight sections; each has an inline status line, a board of tasks (Supabase work_items, filed by `area`) and a side panel
// (a task "peek" tab and the chat) that reaches the lead session through the local bridge (studio/agent/bridge.mjs, the /lead
// channel; the lead listens with lead-wait.mjs and answers with lead-say.mjs). Signed in as an admin, like the Desk.
// Keyboard first: Ctrl+K command bar, j/k, Enter, x, 1/2/3, c, /, g+letter, ? (see KEYS below).
import { api, APP, guest } from '../data.js';
import { loadShots, loadNoteMap, chatCard, NT_CSS } from '../notes-core.js';
import * as CHO from '../choices.js';
import { picker, upload, bodyFor, attsHTML, loadAtts, AT_CSS } from '../chat-attach.js';
const FB = new Map(), SHOTS = new Map(), ATTS = new Map(); let PK = null;
{ const st = document.createElement('style'); st.textContent = NT_CSS({ h: 54, line: 'var(--line)', field: 'var(--soft)', ink: 'var(--ink)', card: 'var(--card)', mute: 'var(--muted)', fs: 13, btn: 34 }) + AT_CSS({ clip: 32, r: 6, line: 'var(--line)', card: 'var(--card)', ink: 'var(--ink)', mute: 'var(--muted)' }); st.textContent += CHO.CSS({ line: 'var(--line)', card: 'var(--card)', ink: 'var(--ink)', mute: 'var(--muted)', fs: 13 }); document.head.appendChild(st); }

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const linkify = s => esc(s).replace(/https?:\/\/[^\s<]+|(?:mailto:)?[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, u => { const c = u.replace(/[.,;:!?)\]]+$/, ''); const mail = !/^https?:/i.test(c), href = mail ? 'mailto:' + c.replace(/^mailto:/i, '') : c, txt = mail ? c.replace(/^mailto:/i, '') : c; return `<a href="${href}"${mail ? '' : ' target="_blank" rel="noopener"'} style="color:inherit;text-decoration:underline;word-break:break-all">${txt}</a>${u.slice(c.length)}`; });   // links and email addresses the lead sends open with a tap (owner 9.12, emails 12.12)
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const when = t => t ? new Date(t).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
const age = t => { if (!t) return ''; const m = (Date.now() - new Date(t)) / 6e4;           // short relative age for rows: 5 ד׳, 3 ש׳, 2 י׳
  return m < 1.5 ? 'עכשיו' : m < 60 ? `${Math.round(m)} ד׳` : m < 1440 ? `${Math.round(m / 60)} ש׳` : m < 43200 ? `${Math.floor(m / 1440)} י׳` : `${Math.floor(m / 43200)} ח׳`; };
const ageLong = t => { const h = (Date.now() - new Date(t)) / 36e5; return h < 48 ? `לפני ${Math.round(h)} שעות` : `לפני ${Math.floor(h / 24)} ימים`; };
const stale = t => t && Date.now() - new Date(t) > 864e5 ? `<span class="stale" title="הנתונים לא התעדכנו מעל 24 שעות">ישן · ${ageLong(t)}</span>` : '';
const RAW = 'https://raw.githubusercontent.com/eladamsalemart/eladamsalem.github.io/studio/';
const GH = 'https://github.com/eladamsalemart/eladamsalem.github.io/blob/studio/';
const root = $('#desk');

// the sections: key, name, what it is for, the task areas it holds (older areas are read into their section), the g+letter key
const SECTIONS = [
  ['museum', 'מוזיאון', 'הבניין והחללים: רזולוציה, עיצוב, טקסטורות, אור וריאליזם', ['museum'], 'M'],
  ['shows', 'תערוכות', 'תערוכות וירטואליות ואמיתיות: חללים, תלייה, סיורים ואיכותם', ['shows', 'tours'], 'S'],
  ['artists', 'אמנים', 'הסטודיו של האמן: ייבוא עבודות, העמוד, התערוכות שלו', ['artists', 'art'], 'A'],
  ['lovers', 'אוהבי אמנות', 'החוויה של מי שבא לראות: הבית, המפה, ההרשמה, המסע', ['lovers'], 'L'],
  ['system', 'מערכת', 'תקינות, ריצות, פרסום וספריות', ['system', 'app', 'other'], 'Y'],
  ['nights', 'בדיקות לילה', 'רובוט שמבקר באפליקציה כל לילה כמו טלפון', ['nights'], 'N'],
  ['phones', 'טלפונים', 'איך החללים רצים בטלפונים של מבקרים אמיתיים', ['phones'], 'P'],
  ['notes', 'הערות', 'מה אמנים ואוהבי אמנות כתבו במסכים: לשפר ולשמר', ['notes'], 'F'],
  ['work', 'עבודה', 'כל המשימות מכל הסקשנים, ומה הסוכנים עושים עכשיו', null, 'W'],
];
const SEC = Object.fromEntries(SECTIONS.map(s => [s[0], s]));
const areaSec = a => (SECTIONS.find(s => s[3] && s[3].includes(a)) || SEC.system)[0];
const TASK_SECS = SECTIONS.slice(0, 7);                          // the sections a task can live in
const secOpts = Object.fromEntries(TASK_SECS.map(s => [s[0], s[1]]));
const PR = { 1: 'דחוף', 2: 'רגיל', 3: 'אחר כך' };
const ST = { waiting_owner: 'מחכה לך', in_progress: 'בעבודה', planned: 'מתוכנן', new: 'חדש', done: 'הסתיים' };
// lanes: class (ln-*, never a bare "q": desk.css owns .q), title, statuses
const LANES = [['ln-me', 'מחכה לך', ['waiting_owner']], ['ln-run', 'בעבודה', ['in_progress']], ['ln-q', 'בתור', ['planned', 'new']]];
const FILTERS = [['all', 'הכול'], ['me', 'מחכה לך'], ['urgent', 'דחוף'], ['unseen', 'לא נראה']];
const opts = (o, cur) => Object.entries(o).map(([k, v]) => `<option value="${k}"${String(k) === String(cur) ? ' selected' : ''}>${v}</option>`).join('');
const pg = p => `<svg class="pg p${p}" viewBox="0 0 14 14" width="14" height="14" role="img" aria-label="${PR[p] || ''}"><rect x="1" y="9" width="3" height="4" rx="1"/><rect x="5.5" y="5.5" width="3" height="7.5" rx="1"/><rect x="10" y="1" width="3" height="12" rx="1"/></svg>`;

let me = null, ITEMS = [], NOTES = [], CUR = 'work';
let PEEK = null, FOCUS = null, FLT = 'all', Q = '', TAB = 'chat', OPEN_AFTER = null;   // panel + board state
const COL = new Set(['ln-done']);                                                      // collapsed lanes (done starts collapsed)
let TT; const toast = m => { const t = $('#toast'); clearTimeout(TT); t.textContent = m; t.hidden = false; TT = setTimeout(() => { t.hidden = true; }, 3000); };
const fail = e => toast(`לא הצליח: ${e && e.message || e}`);
const byId = id => ITEMS.find(i => String(i.id) === String(id));
const dwOf = it => it.done_when || (/גמור כש:\s*(.+)/.exec(it.details || '') || [])[1] || '';

// --- the bridge: the lead channel ---------------------------------------------------------------------------------------
const BRIDGE = 'http://127.0.0.1:8799';
const lsGet = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, lsPut = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
let TOKEN = lsGet('os-agent-token'), LOG = [], LEAD_ON = null, BRIDGE_ON = null;
// Served by the bridge itself (the desktop shortcut opens http://127.0.0.1:8799/studio/desk/dev/): Chrome lets a page
// talk to its own origin, and the bridge hands its token to its own pages, so nothing needs pasting.
if (location.origin === BRIDGE || location.origin === 'http://localhost:8799') {
  try { const j = await (await fetch('/local-token')).json(); if (j.token) { TOKEN = j.token; lsPut('os-agent-token', TOKEN); } } catch {}
}
const head = () => ({ authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let CLOUD = [], BLOG = [], CSTAT = null, CLOUD_ON = null;
// One thread (Supabase lead_chat, the same rows as the phone chat at ../chat/). The local bridge stays as the fallback for sending
// and as a source of "the lead is listening" on this computer.
async function tell(section, text, kind = 'msg', item, attachments = []) {         // a line for the lead session
  if (guest) { LOG.push({ at: new Date().toISOString(), from: 'owner', section, kind, text, item, att: attachments }); return true; }   // the demo thread starts with one lead line with two tappable questions (see choices.js)
  try { await api.leadSend(section, text, UUID.test(String(item || '')) ? item : null, attachments); CLOUD_ON = true; return true; } catch { CLOUD_ON = false; }
  if (attachments.length) return false;                           // files only travel through the cloud thread
  try { const r = await fetch(BRIDGE + '/lead', { method: 'POST', headers: head(), body: JSON.stringify({ section, text, kind, item }) }); return r.ok; } catch { return false; }
}
if (guest) LOG.push({ id: 'demo-q', at: new Date().toISOString(), from: 'lead', section: 'work', kind: 'msg', text: 'שתי שאלות קצרות\n<!--choices:' + JSON.stringify({ q: [{ t: '1. איזה כיוון?', o: ['א. הכהה', 'ב. הבהיר', 'ג. לא יודע'] }, { t: '2. מתי?', o: ['א. עכשיו', 'ב. בלילה'] }] }) + '-->' });
const mergeLog = () => {                                          // cloud thread + bridge lines the cloud does not have (old or fallback)
  const seen = new Set(CLOUD.map(r => r.from + '|' + r.text));
  LOG = CLOUD.concat(BLOG.filter(r => !seen.has(r.from + '|' + r.text))).sort((x, y) => x.at < y.at ? -1 : 1);
};
async function poll() {
  if (guest) return;
  const before = CLOUD.length + ':' + BLOG.length + ':' + FB.size;
  try {
    const j = await api.leadChat(); CLOUD_ON = true; CSTAT = j.status;
    CLOUD = j.rows.map(r => ({ id: r.id, at: r.created_at, from: r.author, section: r.section, kind: 'msg', text: r.body, item: r.item_id, fb: r.feedback_id, att: r.attachments }));
    if (j.rows.some(r => r.feedback_id != null && !FB.has(r.feedback_id))) { const c = await api.sb(); await loadNoteMap(c, j.rows, FB); }
  } catch { CLOUD_ON = false; }
  try {
    const r = await fetch(BRIDGE + '/lead/log?since=0', { headers: head() });
    BRIDGE_ON = r.status === 401 ? 'token' : r.ok;
    if (r.ok) { const j = await r.json(); LEAD_ON = j.lead; BLOG = j.lines; }
  } catch { BRIDGE_ON = false; LEAD_ON = false; }
  mergeLog(); if (before !== CLOUD.length + ':' + BLOG.length + ':' + FB.size) drawLog();
  drawState();
}
setInterval(() => { if (!document.hidden && me) poll(); }, 4000);

// --- entry ----------------------------------------------------------------------------------------------------------------
async function boot() {
  let s = null; try { s = await api.session(); } catch {}
  if (!s) { root.innerHTML = `<div class="gate"><form><h1>Open Studio Lab</h1><p>צריך להיכנס קודם בלוח הבקרה, באותו דפדפן.</p><a class="btn p" href="../">ללוח הבקרה</a></form></div>`; return; }
  let ok = false; try { ok = await api.isAdmin(); } catch {}
  if (!ok) { root.innerHTML = `<div class="gate"><form><h1>Open Studio Lab</h1><p class="status no">החשבון ${esc(s.email)} אינו מנהל.</p></form></div>`; return; }
  me = s; await load(); window.addEventListener('hashchange', route); document.addEventListener('keydown', onKey); document.addEventListener('click', onDocClick); route(); poll();
}
async function load() { [ITEMS, NOTES] = await Promise.all([api.workItems(), api.workNotes()]); }
// The board refreshes itself every 20 s (the lead and the agents change it while he looks): redrawn only when something
// changed, and never while he is typing in a field (his text would be lost).
const sig = () => ITEMS.map(i => i.id + i.updated_at + i.status + i.priority).join() + NOTES.length;
setInterval(async () => {
  if (document.hidden || !me || guest) return;
  const a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
  const before = sig(); try { await load(); } catch { return; }
  if (sig() !== before) { board(); if (typeof PEEK !== 'undefined' && PEEK) peek(); }
}, 20000);
const inSec = (it, k) => k === 'work' || areaSec(it.area) === k;

// --- the frame: rail, 40px toolbar, work area (list + side panel), key footer -------------------------------------------------
function railNav() {
  const count = key => { const l = ITEMS.filter(i => i.status !== 'done' && inSec(i, key)), w = l.filter(i => i.status === 'waiting_owner').length;
    return w ? `<span class="cnt me" title="מחכה לך">${w}</span>` : l.length ? `<span class="cnt">${l.length}</span>` : ''; };
  const nv = ([key, t]) => `<a class="nv" href="#/${key}" ${key === CUR ? 'aria-current="page"' : ''}><span>${t}</span>${count(key)}</a>`;
  return `<div class="grp">האפליקציה</div>${SECTIONS.slice(0, 4).map(nv).join('')}<div class="grp">בקרה</div>${SECTIONS.slice(4).map(nv).join('')}`;
}
function shell(k) {
  const [, name, sub] = SEC[k];
  root.className = 'lab';
  root.innerHTML = `<div class="shell"><aside class="rail"><div class="brand">Open Studio<small>Lab · פיתוח האפליקציה</small></div>
    <nav aria-label="סקשנים">${railNav()}</nav><div class="rfoot"><kbd>Ctrl K</kbd> פקודות <kbd>?</kbd> קיצורים</div></aside>
    <main><header class="tb"><h1>${esc(name)}</h1><span class="sub">${esc(sub)}</span><span class="sp"></span>
      ${guest ? '<span class="demo-b" title="מצב הדגמה: שום דבר לא נשמר">הדגמה</span>' : ''}
      <button class="tbtn" id="k-open" type="button">חיפוש ופקודות <kbd>Ctrl K</kbd></button>
      <div class="mn"><button class="tbtn" id="mn-b" type="button" aria-haspopup="true" aria-expanded="false" aria-label="תפריט">⋯</button>
        <div class="menu" id="mn" hidden><span class="em" dir="ltr">${esc(me.email)}</span><a href="../">לוח הבקרה (ניהול שוטף) ↗</a><a href="${APP}" target="_blank" rel="noopener">האפליקציה ↗</a><button type="button" id="mn-k">קיצורי מקלדת</button></div></div></header>
      <div class="wrap"><div class="col" id="col">${k === 'nights' || k === 'phones' || k === 'notes' ? '<div id="bd"></div><div id="sx"></div>' : '<div id="sx"></div><div id="bd"></div>'}</div>
        <aside class="ch" id="ch" aria-label="שיחה ומשימה"></aside></div>
      <footer class="kh" aria-label="קיצורי מקלדת"><span><kbd>J</kbd><kbd>K</kbd> ניווט</span><span><kbd>Enter</kbd> פתיחה</span><span><kbd>X</kbd> בוצע</span><span><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> עדיפות</span><span><kbd>C</kbd> חדש</span><span><kbd>/</kbd> חיפוש</span><span><kbd>G</kbd> ואות: מעבר</span><span><kbd>Ctrl K</kbd> פקודות</span><span><kbd>?</kbd> עזרה</span></footer></main></div>`;
  $('#k-open').onclick = () => palette();
  $('#mn-b').onclick = e => { e.stopPropagation(); const m = $('#mn'); m.hidden = !m.hidden; $('#mn-b').setAttribute('aria-expanded', String(!m.hidden)); };
  $('#mn-k').onclick = () => { $('#mn').hidden = true; help(); };
}
function onDocClick(e) {
  const m = $('#mn'); if (m && !m.hidden && !e.target.closest('.mn')) { m.hidden = true; $('#mn-b').setAttribute('aria-expanded', 'false'); }
  const f = e.target.closest('[data-flt]'); if (f) setFlt(f.dataset.flt === FLT && f.dataset.flt !== 'all' ? 'all' : f.dataset.flt);
}

async function route() {
  CUR = location.hash.replace(/^#\//, '').split('/')[0] || 'work'; if (!SEC[CUR]) CUR = 'work';
  PEEK = null; FOCUS = null; FLT = 'all'; Q = ''; TAB = 'chat';
  shell(CUR); board(); chat();
  if (OPEN_AFTER && byId(OPEN_AFTER)) { openPeek(OPEN_AFTER); } OPEN_AFTER = null;
  try { await status(CUR); } catch (e) { $('#sx').innerHTML = `<p class="status no">המצב לא נטען: ${esc(e.message || e)}</p>`; }
}

// --- the status line of each section: a few inline numbers, then the section's own report ------------------------------------
// si(): one count. With `flt` it is a button that filters the board below (work section).
const si = (n, label, cls = '', flt = '') => `<${flt ? `button type="button" data-flt="${flt}"` : 'span'} class="si ${cls}${flt && flt === FLT ? ' on' : ''}"><b>${n ?? '–'}</b><span>${esc(label)}</span></${flt ? 'button' : 'span'}>`;
const sl = (...p) => `<div class="sl">${p.join('')}</div>`;
const link = (href, t, out = true) => `<a class="lk" href="${esc(href)}"${out ? ' target="_blank" rel="noopener"' : ''}>${esc(t)}${out ? ' ↗' : ''}</a>`;
const lks = (...p) => `<div class="lks">${p.join('')}</div>`;
const into = el => ({ page: (_t, _ti, _s, body) => { el.innerHTML = body; }, toast, fail });   // lets the Desk's report modules draw here
function workSL() {                                                 // the work section's counts: each one filters the board
  const el = $('#wsl'); if (!el) return;
  const open = ITEMS.filter(i => i.status !== 'done');
  el.innerHTML = sl(si(open.filter(i => i.status === 'waiting_owner').length, 'מחכים לך', 'no', 'me'), si(open.filter(i => i.status === 'in_progress').length, 'בעבודה', '', 'run'),
    si(open.filter(i => !i.seen_by_lead_at).length, 'עוד לא נראו', '', 'unseen'), si(ITEMS.filter(i => i.status === 'done').length, 'הסתיימו', 'ok', 'done'));
}
async function status(k) {
  const sx = $('#sx');
  const text = async p => { try { const r = await fetch(RAW + p + '?t=' + Math.floor(Date.now() / 3e5)); return r.ok ? r.text() : ''; } catch { return ''; } };
  if (k === 'museum') {
    const [road, night] = await Promise.all([text('studio/design/museum-sky/ROADMAP.md'), text('studio/design/museum-sky/night-state.json')]);
    const open = (road.match(/^\s*(?:[-*]|\d+\.) \[ \]/gm) || []).length, done = (road.match(/^\s*(?:[-*]|\d+\.) \[x\]/gim) || []).length;
    let hb = ''; try { const j = JSON.parse(night); hb = j.heartbeat || j.updated || j.last || ''; } catch {}
    sx.innerHTML = `${sl(si(open, 'פתוחים במפת הדרכים'), si(done, 'הושלמו', 'ok'), si(hb ? when(hb) : '–', 'משמרת לילה אחרונה') + stale(hb))}
      ${lks(link(APP + '#/museum', 'המוזיאון כמו שמבקר רואה'), link('../#/museum', 'עריכת תוכן המוזיאון', false), link(GH + 'studio/design/museum-sky/ROADMAP.md', 'מפת הדרכים'), link(GH + 'studio/design/art-view/AGENT.md', 'תור סוכן חוויית האמנות'))}`;
  } else if (k === 'shows') {
    const shows = await api.shows(), by = s => shows.filter(x => x.status === s).length;
    sx.innerHTML = `${sl(si(by('published'), 'באוויר', 'ok'), si(by('pending'), 'מחכות לאישור', by('pending') ? 'no' : ''), si(by('draft'), 'טיוטות'), si(shows.length, 'סך הכל'))}
      ${lks(link('../#/exhibitions', 'התערוכות בלוח הבקרה', false), link(GH + '.github/workflows', 'ריצות "Studio spaces"'))}`;
  } else if (k === 'artists') {
    const a = await api.artists(), by = s => a.filter(x => x.status === s).length;
    sx.innerHTML = `${sl(si(by('approved'), 'באוויר', 'ok'), si(by('pending'), 'מחכים לאישור', by('pending') ? 'no' : ''), si(a.reduce((n, x) => n + (x.works || []).length, 0), 'עבודות'), si(a.length, 'אמנים'))}
      ${lks(link(APP + '#/studio', 'הסטודיו כמו שאמן רואה'), link('../#/artists', 'האמנים בלוח הבקרה', false))}`;
  } else if (k === 'lovers') {
    const p = await api.people(), l = p.filter(x => x.role === 'lover'), wk = l.filter(x => Date.now() - new Date(x.created_at) < 7 * 864e5).length;
    sx.innerHTML = `${sl(si(l.length, 'אוהבי אמנות'), si(wk, 'הצטרפו השבוע', wk ? 'ok' : ''), si(p.filter(x => !x.role).length, 'עוד לא בחרו'), si(p.length, 'כל החשבונות'))}
      ${lks(link(APP + '?guest', 'האפליקציה כמו שמבקר רואה'), link('../#/lovers', 'אוהבי האמנות בלוח הבקרה', false))}`;
  } else if (k === 'system') {
    const { issues, runs } = await api.health(); const latest = new Map(); for (const r of runs || []) if (!latest.has(r.name) && !/pages build/.test(r.name)) latest.set(r.name, r);
    const all = [...latest.values()], isBad = r => r.status === 'completed' && r.conclusion !== 'success', bad = all.filter(isBad);
    const newest = all.map(r => r.created_at).sort().pop();
    const row = r => { const c = r.status !== 'completed' ? 'run' : r.conclusion === 'success' ? 'ok' : 'no';
      return `<a class="rt ${c}" href="${esc(r.html_url)}" target="_blank" rel="noopener"><i class="dt ${c}"></i><span class="nm" dir="auto">${esc(r.name)}</span><span class="ag" title="${esc(when(r.created_at))}">${age(r.created_at)}</span><span class="rs">${c === 'run' ? 'רץ' : c === 'ok' ? 'תקין' : 'נכשל'}</span></a>`; };
    sx.innerHTML = `${sl(si(issues ? issues.length : '–', 'תקלות פתוחות', issues && issues.length ? 'no' : 'ok'), si(all.length - bad.length, 'ריצות תקינות', 'ok'), si(bad.length, 'נכשלו', bad.length ? 'no' : '') + stale(newest))}
      <div class="rtb"><div class="rth"><span></span><span>ריצה</span><span style="text-align:end">גיל</span><span>תוצאה</span></div>${[...bad, ...all.filter(r => !isBad(r))].map(row).join('') || '<p class="qe">אין ריצות.</p>'}</div>`;
  } else if (k === 'nights') await (await import('../nights.js')).nights(into(sx));
  else if (k === 'phones') await (await import('../phones.js')).phones(into(sx));
  else if (k === 'notes') await (await import('../feedback.js')).notes(into(sx));
  else if (k === 'work') {
    const w = await import('../work.js');
    if (!$('#wk-css')) { const st = document.createElement('style'); st.id = 'wk-css'; st.textContent = w.CSS; document.head.append(st); }
    sx.innerHTML = `<div id="wsl"></div>
      <details class="dd"><summary>מי עובד אוטומטית</summary><div class="muted small" style="padding:6px 0 10px;line-height:1.7">
        משמרת לילה: פעמיים בלילה (22:11, 01:11), עובדת על מפת הדרכים של המוזיאון.<br>
        סוכן חוויית האמנות: 11:40 ו-16:40, שיפור מדוד אחד בכל ריצה.<br>
        סקירת בוקר: 08:20, כותבת לשיחה הראשית רק כשיש דגל אדום.<br>
        רובוט מבקר: כל לילה ב-GitHub, בלי AI (סקשן בדיקות לילה).<br>
        כל עבודה של השיחה הראשית ושל הסוכנים שלה נרשמת כמשימה בלוח הזה.</div></details>
      <details class="dd" id="ship"><summary>מה עלה השבוע (יומן שינויים)</summary><div><p class="muted small">טוען…</p></div></details>`;
    workSL();
    $('#ship').addEventListener('toggle', async function once() { this.removeEventListener('toggle', once);       // the shipped log: the studio branch's commits of the last 7 days
      const box = $('#ship > div'), since = new Date(Date.now() - 7 * 864e5).toISOString();
      try { const c = await fetch(`https://api.github.com/repos/eladamsalemart/eladamsalem.github.io/commits?sha=studio&since=${since}&per_page=60`).then(r => r.json());
        box.innerHTML = (Array.isArray(c) ? c : []).filter(x => !/^Merge /.test(x.commit.message)).map(x => `<a class="rt" style="grid-template-columns:minmax(0,1fr) 90px" href="${esc(x.html_url)}" target="_blank" rel="noopener"><span class="nm" dir="ltr" style="text-align:left">${esc(x.commit.message.split('\n')[0])}</span><span class="ag">${when(x.commit.author.date)}</span></a>`).join('') || '<p class="qe">לא עלה כלום השבוע.</p>';
      } catch { box.innerHTML = '<p class="qe">GitHub לא ענה.</p>'; } });
  }
}

// --- the board: quick add, filter row, lanes of 36px rows -----------------------------------------------------------------------
async function addItem(row) {                                    // done_when arrived with the 29.11 migration: without it, keep the check in the details
  try { return await api.addWorkItem(row); }
  catch (e) { if (!/done_when/.test(e.message || '')) throw e; const { done_when, ...r } = row; return api.addWorkItem({ ...r, details: [r.details, done_when && 'גמור כש: ' + done_when].filter(Boolean).join('\n') }); }
}
// quick-add syntax: "title !  | done when  #section". '!' = urgent, text after '|' = done_when, '#name' picks the section.
function parseTask(raw) {
  let area = CUR === 'work' ? 'system' : SEC[CUR][3][0];
  const m = /(^|\s)#(\S+)/.exec(raw);                             // '#name' anywhere (also after the '|')
  if (m) { const s = TASK_SECS.find(s => s[0] === m[2].toLowerCase() || s[1].startsWith(m[2])); if (s) { area = s[3][0]; raw = raw.replace(m[0], ' '); } }
  let [a, ...r] = raw.split('|'), done_when = r.join('|').trim(), title = a.trim(), priority = 2;
  const u = /^!+\s*|\s*!+$|(^|\s)!+(?=\s)/; if (u.test(title)) { priority = 1; title = title.replace(u, ' ').trim(); }
  return { title, done_when, priority, area };
}
async function createTask(raw) {                                  // shared by the quick-add input and the command bar; the lead is told here
  const p = parseTask(raw); if (!p.title) return null;
  try {
    const it = await addItem({ ...p, details: '', status: 'new' });
    await tell(areaSec(p.area), `משימה חדשה: ${p.title}${p.done_when ? `\nגמור כש: ${p.done_when}` : ''}`, 'task', it && it.id);
    toast(`המשימה נוספה ב${SEC[areaSec(p.area)][1]} ונשלחה לשיחה הראשית`); await load(); if (it) FOCUS = String(it.id); drawLanes(); drawLog(); poll(); return it;
  } catch (x) { fail(x); return null; }
}
function board() {
  const el = $('#bd');
  el.innerHTML = `<div class="qa"><input id="qa" dir="auto" maxlength="300" autocomplete="off" aria-label="משימה חדשה" placeholder="+ משימה חדשה ב${esc(SEC[CUR][1])}…"><div class="qh">Enter ליצירה (רגיל) · <b>!</b> דחוף · <b>|</b> ואחריו "גמור כש"${CUR === 'work' ? ' · <b>#מוזיאון</b> בחירת סקשן' : ''}</div></div>
    <div class="fr" id="fr"></div><div id="lanes"></div>`;
  $('#qa').onkeydown = async e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); const v = e.target.value; if (!v.trim()) return; e.target.value = ''; if (!await createTask(v)) e.target.value = v; } };
  el.addEventListener('click', e => {
    const lb = e.target.closest('[data-lane]'); if (lb) { const c = lb.dataset.lane; COL.has(c) ? COL.delete(c) : COL.add(c); drawLanes(); return; }
    const fb = e.target.closest('[data-f]'); if (fb) return setFlt(fb.dataset.f);
    const rw = e.target.closest('.rw'); if (rw) openPeek(rw.dataset.id);
    const clr = e.target.closest('[data-clear]'); if (clr) { Q = ''; setFlt('all'); }
  });
  drawLanes();
}
function setFlt(f) { FLT = f; if (f === 'done') COL.delete('ln-done'); drawLanes(); workSL(); }
function visible() {
  const q = Q.trim().toLowerCase();
  return ITEMS.filter(i => inSec(i, CUR)).filter(i => !q || [i.title, i.details, dwOf(i), i.id].some(x => String(x || '').toLowerCase().includes(q)))
    .sort((a, b) => a.priority - b.priority || String(b.updated_at).localeCompare(String(a.updated_at)));
}
const FLT_TEST = { all: () => true, me: i => i.status === 'waiting_owner', urgent: i => i.priority === 1, unseen: i => !i.seen_by_lead_at, run: i => i.status === 'in_progress' };
function drawLanes() {
  const lanesEl = $('#lanes'); if (!lanesEl) return;
  const mine = visible(), openL = mine.filter(i => i.status !== 'done'), cnt = f => openL.filter(FLT_TEST[f]).length;
  const row = it => { const dw = dwOf(it);
    return `<div class="rw${it.status === 'done' ? ' dn' : ''}${String(it.id) === String(FOCUS) ? ' on' : ''}${String(it.id) === String(PEEK) ? ' sel' : ''}" data-id="${esc(it.id)}" role="button" tabindex="-1" title="${esc(dw ? 'גמור כש: ' + dw : '')}">${pg(it.priority)}<span class="tt" dir="auto">${esc(it.title)}</span>${it.seen_by_lead_at || it.status === 'done' ? '' : '<i class="ud" title="השיחה הראשית עוד לא ראתה"></i>'}<span class="mt">${CUR === 'work' ? esc(SEC[areaSec(it.area)][1]) + ' · ' : ''}${age(it.updated_at || it.created_at)}</span></div>`; };
  const lane = (cls, t, l) => { if (!l.length) return ''; const col = COL.has(cls);
    return `<section class="ln ${cls}"><h2 class="lh"><button type="button" data-lane="${cls}" aria-expanded="${!col}"><i class="cv"></i>${t}<span class="ct">${l.length}</span></button></h2>${col ? '' : l.slice(0, cls === 'ln-done' ? 30 : 500).map(row).join('')}</section>`; };
  const shown = FLT === 'done' ? [] : openL.filter(FLT_TEST[FLT] || FLT_TEST.all), done = FLT === 'all' || FLT === 'done' ? mine.filter(i => i.status === 'done') : [];
  const html = LANES.map(([cls, t, sts]) => lane(cls, t, shown.filter(i => sts.includes(i.status)))).join('') + lane('ln-done', 'הסתיימו', done);
  $('#fr').innerHTML = FILTERS.map(([f, t]) => `<button type="button" data-f="${f}" aria-pressed="${FLT === f}">${t}<span class="ct">${cnt(f)}</span></button>`).join('')
    + (FLT === 'run' ? '<button type="button" data-f="run" aria-pressed="true">בעבודה<span class="ct">' + cnt('run') + '</span></button>' : '')
    + `<input class="sq" id="sq" type="search" dir="auto" aria-label="חיפוש משימות" placeholder="חיפוש  /" value="${esc(Q)}">`;
  const sq = $('#sq'); sq.oninput = () => { Q = sq.value; const p = sq.selectionStart; drawLanes(); const n = $('#sq'); n.focus(); n.setSelectionRange(p, p); };
  sq.onkeydown = e => { if (e.key === 'Escape') { if (Q) { Q = ''; drawLanes(); } else sq.blur(); } else if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); sq.blur(); const f = $('.rw'); if (f) focusRow(f.dataset.id); } };
  lanesEl.innerHTML = html || (ITEMS.some(i => inSec(i, CUR)) ? `<p class="qe">אין תוצאות לסינון הזה. <button type="button" data-clear>נקה סינון</button></p>` : `<p class="qe">אין כלום בתור. <kbd>C</kbd> להוספה</p>`);
  const nv = $('.rail nav'); if (nv) nv.innerHTML = railNav();
  workSL();
}

// --- keyboard: rows, shortcuts, command bar, cheat sheet ----------------------------------------------------------------------
function focusRow(id) {
  FOCUS = String(id); $$('.rw.on').forEach(r => r.classList.remove('on'));
  const r = $(`.rw[data-id="${CSS.escape(FOCUS)}"]`); if (r) { r.classList.add('on'); r.scrollIntoView({ block: 'nearest' }); }
  if (PEEK && TAB === 'task') openPeek(FOCUS, true);              // the open peek follows the focus
}
function move(d) {
  const rows = $$('.rw'); if (!rows.length) return;
  const i = rows.findIndex(r => r.dataset.id === String(FOCUS)); focusRow(rows[Math.max(0, Math.min(rows.length - 1, i < 0 ? (d > 0 ? 0 : rows.length - 1) : i + d))].dataset.id);
}
let G = 0;                                                         // g pressed: the next letter jumps to a section
const KEYS = [['J / K', 'שורה הבאה / הקודמת'], ['Enter', 'פתיחת המשימה בצד (שוב: עריכת הכותרת)'], ['X', 'בוצע (או פתיחה מחדש)'], ['1 2 3', 'עדיפות: דחוף / רגיל / אחר כך'], ['C', 'משימה חדשה'], ['/', 'חיפוש'],
  ['G ואז אות', SECTIONS.map(s => `${s[4]} ${s[1]}`).join(' · ')], ['Ctrl K', 'שורת פקודות'], ['Esc', 'סגירה'], ['?', 'המסך הזה']];
// keys are read from e.code, so they work with a Hebrew keyboard layout too
function onKey(e) {
  if (!me) return;
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); DLG ? closeDlg() : palette(); return; }
  if (DLG) return;                                                 // a dialog handles its own keys
  const mn = $('#mn');
  if (e.key === 'Escape') { if (mn && !mn.hidden) mn.hidden = true; else if (e.target.matches('input,textarea,select')) e.target.blur(); else if (PEEK) closePeek(); return; }
  if (e.target.matches('input,textarea,select,[contenteditable]') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (G) { const s = SECTIONS.find(s => 'Key' + s[4] === e.code); G = 0; if (s) { e.preventDefault(); location.hash = '#/' + s[0]; } return; }
  const it = FOCUS && byId(FOCUS);
  if (e.code === 'KeyJ' || e.key === 'ArrowDown') { e.preventDefault(); move(1); }
  else if (e.code === 'KeyK' || e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
  else if (e.key === 'Enter' && it) { e.preventDefault(); if (PEEK === String(it.id) && TAB === 'task') { const t = $('#pk-t'); t && t.focus(); } else openPeek(it.id); }
  else if (e.code === 'KeyX' && it) { e.preventDefault(); toggleDone(it); }
  else if (/^Digit[123]$/.test(e.code) && it) { e.preventDefault(); patch(it.id, { priority: +e.code.slice(-1) }); }
  else if (e.code === 'KeyC') { e.preventDefault(); const q = $('#qa'); q && q.focus(); }
  else if (e.key === '?' || (e.code === 'Slash' && e.shiftKey)) { e.preventDefault(); help(); }
  else if (e.key === '/' || e.code === 'Slash') { e.preventDefault(); const q = $('#sq'); q && q.focus(); }
  else if (e.code === 'KeyG') { G = 1; setTimeout(() => { G = 0; }, 1200); }
}
let DLG = null, DLG_BACK = null;
function openDlg(html, onKey) {
  DLG_BACK = document.activeElement; const ov = document.createElement('div'); ov.className = 'ov'; ov.innerHTML = html; document.body.append(ov); DLG = ov;
  ov.addEventListener('mousedown', e => { if (e.target === ov) closeDlg(); });
  ov.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); closeDlg(); } else onKey && onKey(e); });
  return ov;
}
function closeDlg() { if (DLG) { DLG.remove(); DLG = null; if (DLG_BACK && DLG_BACK.focus) DLG_BACK.focus(); } }
function help() {
  openDlg(`<div class="cs" role="dialog" aria-modal="true" aria-label="קיצורי מקלדת" tabindex="-1"><h2>קיצורי מקלדת</h2><dl>${KEYS.map(([k, d]) => `<dt>${k.split(' ').map(x => /^[/?]$|^.$|^Enter$|^Esc$|^Ctrl$/.test(x) || /^\d$/.test(x) ? `<kbd>${x}</kbd>` : x).join(' ')}</dt><dd>${esc(d)}</dd>`).join('')}</dl></div>`);
  $('.cs', DLG).focus();
}
// the command bar (Ctrl+K): jump to a section, find a task, or "משימה חדשה: …" to create one
function palette() {
  if (DLG) return;
  const ov = openDlg(`<div class="pal" role="dialog" aria-modal="true" aria-label="שורת פקודות"><input id="p-q" dir="auto" autocomplete="off" aria-label="חיפוש או פקודה" placeholder="מעבר לסקשן, חיפוש משימה, או: משימה חדשה: …"><ul id="p-l" role="listbox"></ul></div>`, e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + res.length) % Math.max(1, res.length); draw(); }
    else if (e.key === 'Enter' && res[sel]) { e.preventDefault(); const r = res[sel]; closeDlg(); r.run(); } });
  const inp = $('#p-q', ov), list = $('#p-l', ov); let sel = 0, res = [];
  const compute = () => {
    const raw = inp.value, q = raw.trim().toLowerCase(), nm = /^\s*משימה חדשה\s*:\s*(.*)$/.exec(raw), out = [];
    if (nm) { if (nm[1].trim()) out.push({ k: 'חדש', t: `יצירת משימה: ${nm[1].trim()}`, h: 'Enter', run: () => createTask(nm[1]) }); return out; }
    SECTIONS.filter(s => !q || s[1].includes(q) || s[0].includes(q)).forEach(s => out.push({ k: 'מעבר', t: s[1], h: 'G ' + s[4], run: () => { location.hash = '#/' + s[0]; } }));
    if (q) ITEMS.filter(i => [i.title, i.id].some(x => String(x || '').toLowerCase().includes(q))).slice(0, 8).forEach(i => out.push({ k: 'משימה', t: i.title, h: `${SEC[areaSec(i.area)][1]} · ${ST[i.status] || ''}`,
      run: () => { const s = areaSec(i.area); if (CUR !== 'work' && CUR !== s) { OPEN_AFTER = String(i.id); location.hash = '#/' + s; } else openPeek(i.id); } }));
    out.push(q ? { k: 'חדש', t: `משימה חדשה: ${raw.trim()}`, h: 'Enter', run: () => createTask(raw) } : { k: 'חדש', t: 'משימה חדשה: …', h: 'התחל לכתוב', run: () => {}, keep: true });
    return out;
  };
  const draw = () => { list.innerHTML = res.map((r, i) => `<li role="option" aria-selected="${i === sel}" data-i="${i}"><span class="k">${r.k}</span><span class="t" dir="auto">${esc(r.t)}</span><span class="h">${esc(r.h)}</span></li>`).join('') || '<li class="none">אין תוצאות</li>';
    const s = $('[aria-selected=true]', list); s && s.scrollIntoView({ block: 'nearest' }); };
  inp.oninput = () => { res = compute(); sel = 0; draw(); };
  list.onclick = e => { const li = e.target.closest('li[data-i]'); if (!li) return; const r = res[+li.dataset.i]; if (r.keep) { inp.value = 'משימה חדשה: '; inp.focus(); inp.oninput(); return; } closeDlg(); r.run(); };
  res = compute(); draw(); inp.focus();
}

// --- mutations: optimistic, saved on change, one "נשמר ✓" tick ----------------------------------------------------------------------
let TK; const tick = () => { const t = $('#pk-tick'); if (!t) return; t.classList.add('on'); clearTimeout(TK); TK = setTimeout(() => t.classList.remove('on'), 1600); };
async function patch(id, p) {
  const it = byId(id); if (!it) return; const old = { ...it };
  Object.assign(it, p); drawLanes(); if (String(PEEK) === String(id)) peekSync();
  try {
    if ('done_when' in p) { try { Object.assign(it, await api.saveWorkItem(id, p) || {}); } catch (e) { if (!/done_when/.test(e.message || '')) throw e;   // older database: keep the check in the details
      const d = (old.details || '').replace(/\n?גמור כש:.*$/m, ''); const patch2 = { details: [d, p.done_when && 'גמור כש: ' + p.done_when].filter(Boolean).join('\n') }; Object.assign(it, patch2, { done_when: undefined }); await api.saveWorkItem(id, patch2); } }
    else Object.assign(it, await api.saveWorkItem(id, p) || {});
    tick(); drawLanes();
  } catch (e) { Object.assign(it, old); drawLanes(); if (String(PEEK) === String(id)) peekSync(); fail(e); }
}
async function toggleDone(it) {
  if (it.status === 'done') return patch(it.id, { status: 'planned' });
  const approving = it.status === 'waiting_owner'; await patch(it.id, { status: 'done' });
  if (approving) await tell(areaSec(it.area), `אישרתי וסגרתי: ${it.title}`, 'msg', it.id);
}

// --- the side panel: the lead's chat, and the task "peek" ------------------------------------------------------------------------
function setTab(t) {
  TAB = t; $('#c-chat').hidden = t !== 'chat'; $('#c-task').hidden = t !== 'task';
  $('#t-chat').setAttribute('aria-selected', String(t === 'chat')); $('#t-task').setAttribute('aria-selected', String(t === 'task'));
}
function openPeek(id, keepTab) { PEEK = String(id); FOCUS = PEEK; peek(); if (!keepTab || TAB !== 'task') setTab('task'); drawLanes(); const r = $(`.rw.on`); r && r.scrollIntoView({ block: 'nearest' }); }
function closePeek() { PEEK = null; $('#t-task').hidden = true; setTab('chat'); drawLanes(); }
function peek() {
  const box = $('#c-task'), it = byId(PEEK); $('#t-task').hidden = !it; if (!it) { box.innerHTML = ''; return; }
  const th = NOTES.filter(n => n.item_id === it.id);
  box.innerHTML = `<div class="pk"><div class="ph"><span class="mo" title="מזהה">#${esc(String(it.id).slice(0, 8))}</span><span class="tick" id="pk-tick" role="status">נשמר ✓</span><button class="x" type="button" data-a="close" aria-label="סגירה">✕</button></div>
    <textarea class="ti" id="pk-t" data-f="title" dir="auto" rows="1" aria-label="כותרת">${esc(it.title)}</textarea>
    <div class="pills"><select class="pill" data-f="priority" aria-label="עדיפות">${opts(PR, it.priority)}</select><select class="pill" data-f="status" aria-label="סטטוס">${opts(ST, it.status)}</select><select class="pill" data-f="area" aria-label="סקשן">${opts(secOpts, areaSec(it.area))}</select></div>
    ${it.status === 'waiting_owner' ? `<div class="acts"><button class="btn p sm" type="button" data-a="ok">מאשר, אפשר לסגור</button><button class="btn sm" type="button" data-a="change">צריך שינוי</button></div>` : ''}
    <label class="fl">גמור כש<input data-f="done_when" dir="auto" value="${esc(dwOf(it))}" placeholder="איך נדע שזה עובד"></label>
    <label class="fl">פרטים<textarea data-f="details" dir="auto" rows="3">${esc(it.details)}</textarea></label>
    <div class="meta"><span class="mo">${esc(when(it.created_at))}</span><span>${it.seen_by_lead_at ? 'השיחה הראשית ראתה' : 'השיחה הראשית עוד לא ראתה'}</span></div>
    <h3>הערות${th.length ? ` (${th.length})` : ''}</h3>
    ${th.map(n => `<div class="nt ${n.author === 'lead' ? 'lead' : ''}"><small>${n.author === 'lead' ? 'השיחה הראשית' : 'אתה'} · <span class="mo">${when(n.created_at)}</span></small><span dir="auto">${linkify(n.body)}</span></div>`).join('')}
    <textarea class="nb" data-note dir="auto" rows="2" aria-label="הערה" placeholder="הערה לשיחה הראשית. Ctrl+Enter לשליחה"></textarea><div class="acts"><button class="btn p sm" type="button" data-a="note">שלח הערה</button></div></div>`;
}
function peekSync() {                                              // after an optimistic change: refresh the pills without losing a caret
  const it = byId(PEEK); if (!it) return; const set = (f, v) => { const e = $(`#c-task [data-f=${f}]`); if (e && document.activeElement !== e) e.value = v; };
  set('priority', it.priority); set('status', it.status); set('area', areaSec(it.area));
  const wo = $('#c-task [data-a=ok]'); if (!!wo !== (it.status === 'waiting_owner')) { const t = $('#pk-t'), focus = document.activeElement === t; peek(); if (focus) $('#pk-t').focus(); }
}
function chat() {
  const el = $('#ch');
  el.innerHTML = `<div class="tabs" role="tablist"><button role="tab" id="t-chat" type="button" aria-selected="true">שיחה</button><button role="tab" id="t-task" type="button" aria-selected="false" hidden>משימה</button></div>
    <div class="pane" id="c-chat"><p class="st" id="c-st"><i></i><span>בודק…</span></p><div class="lg" id="c-lg" aria-live="polite"></div>
      <div><form id="c-f"><div id="c-at"></div><textarea id="c-t" dir="auto" aria-label="הודעה" placeholder="כתוב לי על ${esc(SEC[CUR][1])}"></textarea><div class="fm"><span id="c-clip"></span><span>Ctrl+Enter לשליחה</span><button class="btn p sm" type="submit">שלח</button></div></form><div id="c-tok"></div></div></div>
    <div class="pane" id="c-task" hidden></div>`;
  $('#t-chat').onclick = () => setTab('chat'); $('#t-task').onclick = () => setTab('task');
  PK = picker(); $('#c-at').append(PK.strip, PK.err); $('#c-clip').append(PK.clip);
  $('#c-f').onsubmit = async e => { e.preventDefault(); const t = $('#c-t').value.trim(), picked = PK.files(); if (!t && !picked.length) return;
    PK.disable(true); let atts = [];
    try { if (picked.length && !guest) atts = await upload(await api.sb(), picked); else atts = picked.map(f => ({ name: f.name, type: f.type, size: f.size, path: '' })); } catch (x) { PK.disable(false); return toast(x.message || 'ההעלאה נכשלה'); }
    const ok = await tell(CUR, bodyFor(t, atts), 'msg', null, atts); PK.disable(false); if (!ok) return toast('ההודעה לא נשלחה: אין חיבור'); $('#c-t').value = ''; PK.clear(); poll(); if (guest) drawLog(); };
  $('#c-t').onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('#c-f').requestSubmit(); };
  const tk = $('#c-task');                                         // the peek: changes save on change, no Save button
  tk.addEventListener('change', e => { const f = e.target.dataset.f; if (!f || !PEEK) return; const it = byId(PEEK), v = e.target.value;
    if (f === 'title') { const t = v.trim(); if (!t) { e.target.value = it.title; return; } if (t !== it.title) patch(it.id, { title: t }); }
    else if (f === 'priority') patch(it.id, { priority: +v });
    else if (f === 'status') { patch(it.id, { status: v }); }
    else if (f === 'area') patch(it.id, { area: v });
    else if (f === 'done_when') { if (v.trim() !== dwOf(it)) patch(it.id, { done_when: v.trim() }); }
    else if (f === 'details') { if (v !== (it.details || '')) patch(it.id, { details: v }); } });
  tk.addEventListener('keydown', e => { if (e.target.dataset.f === 'title' && e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
    if (e.target.matches('[data-note]') && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('[data-a=note]', tk).click(); });
  tk.addEventListener('click', async e => { const a = e.target.closest('[data-a]'); if (!a || !PEEK) return; const it = byId(PEEK);
    try {
      if (a.dataset.a === 'close') closePeek();
      else if (a.dataset.a === 'ok') await toggleDone(it);
      else if (a.dataset.a === 'change') { const b = $('[data-note]', tk); b.focus(); b.placeholder = 'מה לשנות?'; }
      else if (a.dataset.a === 'note') { const b = $('[data-note]', tk).value.trim(); if (!b) return;
        await api.addWorkNote(it.id, b); if (it.status === 'waiting_owner') await api.saveWorkItem(it.id, { status: 'planned' });
        await tell(areaSec(it.area), `על "${it.title}": ${b}`, 'msg', it.id); await load(); drawLanes(); peek(); toast('נשלח'); }
    } catch (x) { fail(x); } });
  drawLog(); drawState();
}
const chRows = () => LOG.map(x => ({ id: x.id, author: x.from, body: x.text }));
function drawLog(keep) {
  const lg = $('#c-lg'); if (!lg) return; const top = lg.scrollTop;
  const rows = LOG.filter(r => CUR === 'work' || r.section === CUR).slice(-60);
  lg.innerHTML = rows.map(r => `<div class="m ${r.from}${r.kind === 'task' ? ' task' : ''}"><small>${r.from === 'lead' ? 'השיחה הראשית' : 'אתה'}${CUR === 'work' && SEC[r.section] ? ' · ' + SEC[r.section][1] : ''} · <span class="mo">${when(r.at)}</span></small>${Array.isArray(r.att) && r.att.length && /^📎 /.test(r.text) ? '' : `<span dir="auto">${linkify(CHO.clean(r.text))}</span>`}${r.id ? CHO.html({ id: r.id, author: r.from, body: r.text }, chRows()) : ''}${attsHTML(r.att)}${r.fb != null ? chatCard(FB.get(r.fb)) : ''}</div>`).join('')
    || '<p class="qe">כאן אתה כותב ישירות לשיחה הראשית. כל משימה שאתה מוסיף מגיעה אליה גם.</p>';
  CHO.wire(lg, chRows, async (text) => { const sec = (LOG.find(x => x.id === (/<!--ans:([^:]+):/.exec(text) || [])[1]) || {}).section || CUR; if (!await tell(sec, text)) throw new Error('אין חיבור'); if (guest) drawLog(true); else await poll(); }, () => drawLog(true));
  if (!guest) api.sb().then(c => { loadShots(lg, c, SHOTS); loadAtts(lg, c, ATTS); }).catch(() => {});
  lg.scrollTop = keep ? top : lg.scrollHeight;
}
function drawState() {
  const st = $('#c-st'), tok = $('#c-tok'); if (!st) return;
  const cl = CSTAT && CSTAT.beat_at && Date.now() - new Date(CSTAT.beat_at) < 75e3 && CSTAT.state === 'listening';
  const [cls, t] = guest ? ['on', 'מצב הדגמה'] : cl || (LEAD_ON && BRIDGE_ON === true) ? ['on', 'השיחה הראשית מקשיבה עכשיו'] : CLOUD_ON && BRIDGE_ON !== 'token' ? ['', 'השיחה הראשית לא מקשיבה כרגע. ההודעה תחכה לה'] : BRIDGE_ON === null ? ['', 'בודק…'] : BRIDGE_ON === false ? ['off', 'הגשר כבוי: הפעל את studio\\agent\\start-agent.cmd']
    : BRIDGE_ON === 'token' ? ['off', 'צריך להדביק את הקוד של הגשר פעם אחת'] : LEAD_ON ? ['on', 'השיחה הראשית מקשיבה עכשיו'] : ['', 'השיחה הראשית לא מקשיבה כרגע. ההודעה תחכה לה'];
  st.className = 'st ' + cls; $('span', st).textContent = t;
  if (BRIDGE_ON === 'token' && !$('#c-k')) { tok.innerHTML = '<label class="field">הקוד שמודפס בחלון הגשר<input id="c-k" dir="ltr" autocomplete="off"></label><button class="btn sm" type="button" id="c-kgo">שמור</button>';
    $('#c-kgo').onclick = () => { TOKEN = $('#c-k').value.trim(); lsPut('os-agent-token', TOKEN); tok.innerHTML = ''; poll(); }; }
}

boot();
