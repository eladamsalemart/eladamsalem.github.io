// Open Studio Lab: the development platform, apart from the Desk (which runs the app day to day: artists, people,
// exhibitions, the museum's content, conversations). Here the owner works with the LIVE lead session on building the app.
// Eight sections; each has a status strip, a board of tasks (Supabase work_items, filed by `area`) and a chat that reaches
// the lead session through the local bridge (studio/agent/bridge.mjs, the /lead channel; the lead listens with
// lead-wait.mjs and answers with lead-say.mjs). Signed in as an admin, like the Desk (same origin, same session).
import { api, APP, guest } from '../data.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const when = t => t ? new Date(t).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
const RAW = 'https://raw.githubusercontent.com/eladamsalemart/eladamsalem.github.io/studio/';
const GH = 'https://github.com/eladamsalemart/eladamsalem.github.io/blob/studio/';
const root = $('#desk');

// the sections: key, name, what it is for, the task areas it holds (older areas are read into their section)
const SECTIONS = [
  ['museum', 'מוזיאון', 'הבניין והחללים: רזולוציה, עיצוב, טקסטורות, אור וריאליזם', ['museum']],
  ['shows', 'תערוכות', 'תערוכות וירטואליות ואמיתיות: חללים, תלייה, סיורים ואיכותם', ['shows', 'tours']],
  ['artists', 'אמנים', 'הסטודיו של האמן: ייבוא עבודות, העמוד, התערוכות שלו', ['artists', 'art']],
  ['lovers', 'אוהבי אמנות', 'החוויה של מי שבא לראות: הבית, המפה, ההרשמה, המסע', ['lovers']],
  ['system', 'מערכת', 'תקינות, ריצות, פרסום וספריות', ['system', 'app', 'other']],
  ['nights', 'בדיקות לילה', 'רובוט שמבקר באפליקציה כל לילה כמו טלפון', ['nights']],
  ['phones', 'טלפונים', 'איך החללים רצים בטלפונים של מבקרים אמיתיים', ['phones']],
  ['work', 'עבודה', 'כל המשימות מכל הסקשנים, ומה הסוכנים עושים עכשיו', null],
];
const SEC = Object.fromEntries(SECTIONS.map(s => [s[0], s]));
const areaSec = a => (SECTIONS.find(s => s[3] && s[3].includes(a)) || SEC.system)[0];
const PR = { 1: 'דחוף', 2: 'רגיל', 3: 'אחר כך' };
const ST = { waiting_owner: 'מחכה לך', in_progress: 'בעבודה', planned: 'מתוכנן', new: 'חדש', done: 'הסתיים' };
const LANES = [['me', 'מחכה לך', ['waiting_owner']], ['run', 'בעבודה', ['in_progress']], ['q', 'בתור', ['planned', 'new']]];
const opts = (o, cur) => Object.entries(o).map(([k, v]) => `<option value="${k}"${String(k) === String(cur) ? ' selected' : ''}>${v}</option>`).join('');

let me = null, ITEMS = [], NOTES = [], CUR = 'work';
let TT; const toast = m => { const t = $('#toast'); clearTimeout(TT); t.textContent = m; t.hidden = false; TT = setTimeout(() => { t.hidden = true; }, 3500); };
const fail = e => toast(`לא הצליח: ${e && e.message || e}`);

// --- the bridge: the lead channel ---------------------------------------------------------------------------------------
const BRIDGE = 'http://127.0.0.1:8799';
const lsGet = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, lsPut = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
let TOKEN = lsGet('os-agent-token'), LOG = [], LEAD_ON = null, BRIDGE_ON = null;
const head = () => ({ authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' });
async function tell(section, text, kind = 'msg', item) {         // a line for the lead session; quietly kept back if the bridge is off
  if (guest) { LOG.push({ at: new Date().toISOString(), from: 'owner', section, kind, text, item }); return true; }
  try { const r = await fetch(BRIDGE + '/lead', { method: 'POST', headers: head(), body: JSON.stringify({ section, text, kind, item }) }); return r.ok; } catch { return false; }
}
async function poll() {
  if (guest) return;
  try {
    const r = await fetch(BRIDGE + '/lead/log?since=' + LOG.length, { headers: head() });
    BRIDGE_ON = r.status === 401 ? 'token' : r.ok;
    if (r.ok) { const j = await r.json(); LEAD_ON = j.lead; if (j.lines.length) { LOG = LOG.concat(j.lines); drawLog(); } }
  } catch { BRIDGE_ON = false; LEAD_ON = false; }
  drawState();
}
setInterval(() => { if (!document.hidden && me) poll(); }, 4000);

// --- entry ----------------------------------------------------------------------------------------------------------------
async function boot() {
  let s = null; try { s = await api.session(); } catch {}
  if (!s) { root.innerHTML = `<div class="gate"><form><h1>Open Studio Lab</h1><p>צריך להיכנס קודם בלוח הבקרה, באותו דפדפן.</p><a class="btn p" href="../">ללוח הבקרה</a></form></div>`; return; }
  let ok = false; try { ok = await api.isAdmin(); } catch {}
  if (!ok) { root.innerHTML = `<div class="gate"><form><h1>Open Studio Lab</h1><p class="status no">החשבון ${esc(s.email)} אינו מנהל.</p></form></div>`; return; }
  me = s; await load(); window.addEventListener('hashchange', route); route(); poll();
}
async function load() { [ITEMS, NOTES] = await Promise.all([api.workItems(), api.workNotes()]); }
const inSec = (it, k) => k === 'work' || areaSec(it.area) === k;

function shell(k) {
  const [, name, sub] = SEC[k];
  const count = key => { const l = ITEMS.filter(i => i.status !== 'done' && inSec(i, key)), w = l.filter(i => i.status === 'waiting_owner').length;
    return w ? `<span class="cnt me" title="מחכה לך">${w}</span>` : l.length ? `<span class="cnt">${l.length}</span>` : ''; };
  const nv = ([key, t]) => `<a class="nv" href="#/${key}" ${key === k ? 'aria-current="page"' : ''}><span>${t}</span>${count(key)}</a>`;
  root.className = 'lab';
  root.innerHTML = `${guest ? '<div class="demo">מצב הדגמה: שום דבר לא נשמר.</div>' : ''}<div class="shell"><aside class="rail"><div class="brand">Open Studio<small>Lab · פיתוח האפליקציה</small></div>
    <nav aria-label="סקשנים"><div class="grp">האפליקציה</div>${SECTIONS.slice(0, 4).map(nv).join('')}<div class="grp">בקרה</div>${SECTIONS.slice(4).map(nv).join('')}</nav>
    <div class="who"><span dir="ltr">${esc(me.email)}</span><a href="../">לוח הבקרה (ניהול שוטף) ↗</a><a href="${APP}" target="_blank" rel="noopener">האפליקציה ↗</a></div></aside>
    <main><div class="top"><div><h1>${esc(name)}</h1><p>${esc(sub)}</p></div></div>
      <div class="lab-grid"><div>${k === 'nights' || k === 'phones' ? '<div id="bd"></div><div id="sx"></div>' : '<div id="sx"></div><div id="bd"></div>'}</div><aside class="ch" id="ch" aria-label="שיחה עם השיחה הראשית"></aside></div></main></div>`;
}

async function route() {
  CUR = location.hash.replace(/^#\//, '').split('/')[0] || 'work'; if (!SEC[CUR]) CUR = 'work';
  shell(CUR); board(); chat();
  try { await status(CUR); } catch (e) { $('#sx').innerHTML = `<p class="status no">המצב לא נטען: ${esc(e.message || e)}</p>`; }
}

// --- the status strip of each section: a few numbers, then the section's own report -------------------------------------
const stat = (n, label, cls = '') => `<div class="stat ${cls}"><b>${n ?? '–'}</b><span>${esc(label)}</span></div>`;
const link = (href, t, out = true) => `<a class="btn q" href="${esc(href)}"${out ? ' target="_blank" rel="noopener"' : ''}>${esc(t)}${out ? ' ↗' : ''}</a>`;
const into = el => ({ page: (_t, _ti, _s, body) => { el.innerHTML = body; }, toast, fail });   // lets the Desk's report modules draw here
async function status(k) {
  const sx = $('#sx');
  const text = async p => { try { const r = await fetch(RAW + p + '?t=' + Math.floor(Date.now() / 3e5)); return r.ok ? r.text() : ''; } catch { return ''; } };
  if (k === 'museum') {
    const [road, night] = await Promise.all([text('studio/design/museum-sky/ROADMAP.md'), text('studio/design/museum-sky/night-state.json')]);
    const open = (road.match(/^\s*(?:[-*]|\d+\.) \[ \]/gm) || []).length, done = (road.match(/^\s*(?:[-*]|\d+\.) \[x\]/gim) || []).length;
    let hb = ''; try { const j = JSON.parse(night); hb = j.heartbeat || j.updated || j.last || ''; } catch {}
    sx.innerHTML = `<div class="strip">${stat(open, 'פריטים פתוחים במפת הדרכים')}${stat(done, 'פריטים שהושלמו', 'ok')}${stat(hb ? when(hb) : '–', 'משמרת הלילה האחרונה')}</div>
      <div class="links">${link(APP + '#/museum', 'המוזיאון כמו שמבקר רואה')}${link('../#/museum', 'עריכת תוכן המוזיאון בלוח הבקרה', false)}${link(GH + 'studio/design/museum-sky/ROADMAP.md', 'מפת הדרכים')}${link(GH + 'studio/design/art-view/AGENT.md', 'תור סוכן חוויית האמנות')}</div>`;
  } else if (k === 'shows') {
    const shows = await api.shows(), by = s => shows.filter(x => x.status === s).length;
    sx.innerHTML = `<div class="strip">${stat(by('published'), 'באוויר', 'ok')}${stat(by('pending'), 'מחכות לאישור', by('pending') ? 'no' : '')}${stat(by('draft'), 'טיוטות')}${stat(shows.length, 'סך הכל')}</div>
      <div class="links">${link('../#/exhibitions', 'התערוכות בלוח הבקרה', false)}${link(GH + '.github/workflows', 'ריצות "Studio spaces"')}</div>`;
  } else if (k === 'artists') {
    const a = await api.artists(), by = s => a.filter(x => x.status === s).length;
    sx.innerHTML = `<div class="strip">${stat(by('approved'), 'באוויר', 'ok')}${stat(by('pending'), 'מחכים לאישור', by('pending') ? 'no' : '')}${stat(a.reduce((n, x) => n + (x.works || []).length, 0), 'עבודות')}${stat(a.length, 'אמנים')}</div>
      <div class="links">${link(APP + '#/studio', 'הסטודיו כמו שאמן רואה')}${link('../#/artists', 'האמנים בלוח הבקרה', false)}</div>`;
  } else if (k === 'lovers') {
    const p = await api.people(), l = p.filter(x => x.role === 'lover'), wk = l.filter(x => Date.now() - new Date(x.created_at) < 7 * 864e5).length;
    sx.innerHTML = `<div class="strip">${stat(l.length, 'אוהבי אמנות')}${stat(wk, 'הצטרפו השבוע', wk ? 'ok' : '')}${stat(p.filter(x => !x.role).length, 'עוד לא בחרו')}${stat(p.length, 'כל החשבונות')}</div>
      <div class="links">${link(APP + '?guest', 'האפליקציה כמו שמבקר רואה')}${link('../#/lovers', 'אוהבי האמנות בלוח הבקרה', false)}</div>`;
  } else if (k === 'system') {
    const { issues, runs } = await api.health(); const latest = new Map(); for (const r of runs || []) if (!latest.has(r.name) && !/pages build/.test(r.name)) latest.set(r.name, r);
    const all = [...latest.values()], bad = all.filter(r => r.status === 'completed' && r.conclusion !== 'success');
    const row = r => `<a class="run" href="${esc(r.html_url)}" target="_blank" rel="noopener"><span><b>${esc(r.name)}</b> <span class="muted small">${when(r.created_at)}</span></span><span class="chip ${r.status !== 'completed' ? '' : r.conclusion === 'success' ? 'ok' : 'no'}">${r.status !== 'completed' ? 'רץ' : r.conclusion === 'success' ? 'תקין' : 'נכשל'}</span></a>`;
    sx.innerHTML = `<div class="strip">${stat(issues ? issues.length : '–', 'תקלות פתוחות', issues && issues.length ? 'no' : 'ok')}${stat(all.length - bad.length, 'ריצות תקינות', 'ok')}${stat(bad.length, 'ריצות שנכשלו', bad.length ? 'no' : '')}</div>
      <section class="sec">${bad.map(row).join('')}<details><summary style="min-height:44px;display:flex;align-items:center;cursor:pointer;font-weight:500">כל הריצות האחרונות (${all.length})</summary>${all.map(row).join('')}</details></section>`;
  } else if (k === 'nights') await (await import('../nights.js')).nights(into(sx));
  else if (k === 'phones') await (await import('../phones.js')).phones(into(sx));
  else if (k === 'work') {
    const w = await import('../work.js');
    if (!$('#wk-css')) { const st = document.createElement('style'); st.id = 'wk-css'; st.textContent = w.CSS; document.head.append(st); }
    const open = ITEMS.filter(i => i.status !== 'done');
    sx.innerHTML = `<div class="strip">${stat(open.filter(i => i.status === 'waiting_owner').length, 'מחכים לך', 'no')}${stat(open.filter(i => i.status === 'in_progress').length, 'בעבודה')}${stat(open.filter(i => !i.seen_by_lead_at).length, 'השיחה הראשית עוד לא ראתה')}${stat(ITEMS.filter(i => i.status === 'done').length, 'הסתיימו', 'ok')}</div>
      <details class="done"><summary>מה הסוכנים עושים עכשיו</summary><div id="wk"><p class="muted">טוען…</p></div></details>
      <details class="done" id="ship"><summary>מה עלה השבוע (יומן שינויים)</summary><div><p class="muted">טוען…</p></div></details>`;
    $('#ship').addEventListener('toggle', async function once() { this.removeEventListener('toggle', once);       // the shipped log: the studio branch's commits of the last 7 days
      const box = $('#ship > div'), since = new Date(Date.now() - 7 * 864e5).toISOString();
      try { const c = await fetch(`https://api.github.com/repos/eladamsalemart/eladamsalem.github.io/commits?sha=studio&since=${since}&per_page=60`).then(r => r.json());
        box.innerHTML = (Array.isArray(c) ? c : []).filter(x => !/^Merge /.test(x.commit.message)).map(x => `<a class="run" href="${esc(x.html_url)}" target="_blank" rel="noopener"><span dir="ltr" style="text-align:left">${esc(x.commit.message.split('\n')[0])}</span><span class="muted small">${when(x.commit.author.date)}</span></a>`).join('') || '<p class="muted">לא עלה כלום השבוע.</p>';
      } catch { box.innerHTML = '<p class="muted">GitHub לא ענה.</p>'; } });
    $('#sx details').addEventListener('toggle', function once() { this.removeEventListener('toggle', once); w.agents(); });
  }
}

// --- the board ------------------------------------------------------------------------------------------------------------
async function addItem(row) {                                    // done_when arrived with the 29.11 migration: without it, keep the check in the details
  try { return await api.addWorkItem(row); }
  catch (e) { if (!/done_when/.test(e.message || '')) throw e; const { done_when, ...r } = row; return api.addWorkItem({ ...r, details: [r.details, done_when && 'גמור כש: ' + done_when].filter(Boolean).join('\n') }); }
}
function board() {
  const el = $('#bd'), mine = ITEMS.filter(i => inSec(i, CUR)).sort((a, b) => a.priority - b.priority || String(b.updated_at).localeCompare(String(a.updated_at)));
  const card = it => { const th = NOTES.filter(n => n.item_id === it.id), dw = it.done_when || (/גמור כש:\s*(.+)/.exec(it.details || '') || [])[1] || '';
    return `<details class="tk p${it.priority}" data-id="${esc(it.id)}"><summary><b dir="auto">${esc(it.title)}</b>
      <span class="tags">${CUR === 'work' ? `<span class="chip">${esc(SEC[areaSec(it.area)][1])}</span>` : ''}${it.priority === 1 ? '<span class="chip no">דחוף</span>' : ''}${it.seen_by_lead_at ? '<span class="seen">נראה</span>' : '<span class="unseen">חדש</span>'}</span>
      ${dw ? `<span class="dw" dir="auto">גמור כש: ${esc(dw)}</span>` : ''}</summary>
      <div class="body">
        ${it.status === 'waiting_owner' ? `<div class="acts"><button class="btn p" data-a="ok">מאשר, אפשר לסגור</button><button class="btn" data-a="change">צריך שינוי</button></div>` : ''}
        <label class="field">כותרת<input data-f="title" dir="auto" value="${esc(it.title)}"></label>
        <label class="field">פרטים<textarea data-f="details" dir="auto" rows="3">${esc(it.details)}</textarea></label>
        <div class="two"><label class="field">עדיפות<select data-f="priority">${opts(PR, it.priority)}</select></label><label class="field">סטטוס<select data-f="status">${opts(ST, it.status)}</select></label>
          <label class="field">סקשן<select data-f="area">${opts(Object.fromEntries(SECTIONS.slice(0, 7).map(s => [s[0], s[1]])), areaSec(it.area))}</select></label></div>
        <div><button class="btn" data-a="save">שמור</button></div>
        ${th.map(n => `<div class="nt ${n.author === 'lead' ? 'lead' : ''}"><small>${n.author === 'lead' ? 'השיחה הראשית' : 'אתה'} · ${when(n.created_at)}</small><span dir="auto">${esc(n.body)}</span></div>`).join('')}
        <label class="field">הערה<textarea data-note dir="auto" rows="2"></textarea></label><div><button class="btn p" data-a="note">שלח הערה</button></div>
      </div></details>`; };
  const lanes = LANES.map(([cls, t, sts]) => { const l = mine.filter(i => sts.includes(i.status)); return l.length || cls !== 'me' ? `<section class="lane ${cls}"><h2>${t} <span class="chip">${l.length}</span></h2>${l.map(card).join('') || '<p class="muted small">אין.</p>'}</section>` : ''; }).join('');
  const done = mine.filter(i => i.status === 'done');
  el.innerHTML = `<form class="add" id="add"><input id="a-t" dir="auto" maxlength="300" required autocomplete="off" placeholder="משימה חדשה ב${esc(SEC[CUR][1])}: מה צריך להיות?"><button class="btn p" type="submit">הוסף</button>
      <div class="more"><input id="a-d" dir="auto" placeholder="גמור כש: איך נדע שזה עובד (למשל: נבדק באייפון, בלי גלילה הצידה)">
        <select id="a-p" aria-label="עדיפות">${opts(PR, 2)}</select>
        ${CUR === 'work' ? `<select id="a-s" aria-label="סקשן">${opts(Object.fromEntries(SECTIONS.slice(0, 7).map(s => [s[0], s[1]])), 'system')}</select>` : '<span></span>'}</div></form>
    ${lanes}${done.length ? `<details class="done"><summary>הסתיימו (${done.length})</summary>${done.slice(0, 30).map(card).join('')}</details>` : ''}`;
  $('#add').onsubmit = async e => { e.preventDefault();
    const title = $('#a-t').value.trim(), done_when = $('#a-d').value.trim(), area = CUR === 'work' ? $('#a-s').value : SEC[CUR][3][0]; if (!title) return;
    try { const it = await addItem({ title, details: '', done_when, priority: +$('#a-p').value, area, status: 'new' });
      await tell(areaSec(area), `משימה חדשה: ${title}${done_when ? `\nגמור כש: ${done_when}` : ''}`, 'task', it && it.id);
      toast('המשימה נוספה ונשלחה לשיחה הראשית'); await load(); board(); drawLog(); poll(); } catch (x) { fail(x); } };
  $$('details.tk', el).forEach(d => { const id = d.dataset.id, f = k => $(`[data-f=${k}]`, d), it = ITEMS.find(i => String(i.id) === id);
    const save = async p => { await api.saveWorkItem(id, p); await load(); board(); };
    d.addEventListener('click', async e => { const a = e.target.closest('[data-a]'); if (!a) return; e.preventDefault();
      try {
        if (a.dataset.a === 'save') { await save({ title: f('title').value.trim() || it.title, details: f('details').value, priority: +f('priority').value, status: f('status').value, area: f('area').value }); toast('נשמר'); }
        else if (a.dataset.a === 'ok') { await save({ status: 'done' }); await tell(areaSec(it.area), `אישרתי וסגרתי: ${it.title}`, 'msg', id); toast('נסגר'); }
        else if (a.dataset.a === 'change') { const b = $('[data-note]', d); b.focus(); b.placeholder = 'מה לשנות?'; }
        else if (a.dataset.a === 'note') { const b = $('[data-note]', d).value.trim(); if (!b) return;
          await api.addWorkNote(id, b); if (it.status === 'waiting_owner') await api.saveWorkItem(id, { status: 'planned' });
          await tell(areaSec(it.area), `על "${it.title}": ${b}`, 'msg', id); await load(); board(); toast('נשלח'); }
      } catch (x) { fail(x); } }); });
}

// --- the chat with the lead session ---------------------------------------------------------------------------------------
function chat() {
  const el = $('#ch');
  el.innerHTML = `<div><h2>השיחה הראשית</h2><p class="st" id="c-st"><i></i><span>בודק…</span></p></div><div class="lg" id="c-lg" aria-live="polite"></div>
    <div><form id="c-f"><textarea id="c-t" dir="auto" aria-label="הודעה" placeholder="כתוב לי על ${esc(SEC[CUR][1])}. Ctrl+Enter לשליחה"></textarea><div class="acts"><button class="btn p" type="submit">שלח</button></div></form><div id="c-tok"></div></div>`;
  $('#c-f').onsubmit = async e => { e.preventDefault(); const t = $('#c-t').value.trim(); if (!t) return;
    const ok = await tell(CUR, t); if (!ok) return toast('הגשר כבוי: ההודעה לא נשלחה'); $('#c-t').value = ''; poll(); if (guest) drawLog(); };
  $('#c-t').onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('#c-f').requestSubmit(); };
  drawLog(); drawState();
}
function drawLog() {
  const lg = $('#c-lg'); if (!lg) return;
  const rows = LOG.filter(r => CUR === 'work' || r.section === CUR).slice(-60);
  lg.innerHTML = rows.map(r => `<div class="m ${r.from}${r.kind === 'task' ? ' task' : ''}"><small>${r.from === 'lead' ? 'השיחה הראשית' : 'אתה'}${CUR === 'work' && SEC[r.section] ? ' · ' + SEC[r.section][1] : ''} · ${when(r.at)}</small><span dir="auto">${esc(r.text)}</span></div>`).join('')
    || '<p class="muted small">כאן אתה כותב ישירות לשיחה הראשית. כל משימה שאתה מוסיף מגיעה אליה גם.</p>';
  lg.scrollTop = lg.scrollHeight;
}
function drawState() {
  const st = $('#c-st'), tok = $('#c-tok'); if (!st) return;
  const [cls, t] = guest ? ['on', 'מצב הדגמה'] : BRIDGE_ON === null ? ['', 'בודק…'] : BRIDGE_ON === false ? ['off', 'הגשר כבוי: הפעל את studio\\agent\\start-agent.cmd']
    : BRIDGE_ON === 'token' ? ['off', 'צריך להדביק את הקוד של הגשר פעם אחת'] : LEAD_ON ? ['on', 'השיחה הראשית מקשיבה עכשיו'] : ['', 'השיחה הראשית לא מקשיבה כרגע. ההודעה תחכה לה'];
  st.className = 'st ' + cls; $('span', st).textContent = t;
  if (BRIDGE_ON === 'token' && !$('#c-k')) { tok.innerHTML = '<label class="field">הקוד שמודפס בחלון הגשר<input id="c-k" dir="ltr" autocomplete="off"></label><button class="btn" type="button" id="c-kgo">שמור</button>';
    $('#c-kgo').onclick = () => { TOKEN = $('#c-k').value.trim(); lsPut('os-agent-token', TOKEN); tok.innerHTML = ''; poll(); }; }
}

boot();
