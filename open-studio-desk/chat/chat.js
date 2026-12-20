// The phone chat with the lead session: one thread (Supabase lead_chat), the same one the Lab shows. Admin sign-in by emailed
// code, like the Desk. The lead's heartbeat (lead_status) says whether the computer is listening.
const SUPABASE = 'https://hlpzqeosdavfuzjgpwhy.supabase.co';
const KEY = 'sb_publishable_VKboaeE8UE3iwVKhyr4FSA_faDO17fu';
const APP = location.pathname.startsWith('/studio/') ? '/studio/app/' : '/open-studio/';
const q = new URLSearchParams(location.search), DEMO = q.has('guest');
const $ = s => document.querySelector(s), root = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const linkify = s => esc(s).replace(/https?:\/\/[^\s<]+|(?:mailto:)?[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, u => { const c = u.replace(/[.,;:!?)\]]+$/, ''); const mail = !/^https?:/i.test(c), href = mail ? 'mailto:' + c.replace(/^mailto:/i, '') : c, txt = mail ? c.replace(/^mailto:/i, '') : c; return `<a href="${href}"${mail ? '' : ' target="_blank" rel="noopener"'} style="color:inherit;text-decoration:underline;word-break:break-all">${txt}</a>${u.slice(c.length)}`; });   // links and email addresses the lead sends open with a tap (owner 9.12, emails 12.12)
const when = t => new Date(t).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
import * as CHO from '../choices.js';
import { picker, upload, bodyFor, attsHTML, loadAtts, AT_CSS } from '../chat-attach.js';
import { ROLE, KIND, NOTE_COLS, todoBox, wireTodo, loadItems, loadShots, loadNoteMap, chatCard, shotSlot, placeOf, NT_CSS, openUrl, when as whenN, esc as escN } from '../notes-core.js';
{ const st = document.getElementById('nt-css'); if (st) st.textContent = NT_CSS({ h: 64, line: 'var(--line)', field: '#fff', ink: 'var(--ink)', card: 'var(--paper)', mute: 'var(--mute)', fs: 16, btn: 44 }) + 'form.nt-do{padding:0;border:0;background:none}' + CHO.CSS({ line: 'var(--line)', card: '#fff', ink: 'var(--ink)', mute: 'var(--mute)', fs: 16 }) + AT_CSS({ clip: 44, r: 14, line: 'var(--line)', card: '#fff', ink: 'var(--ink)', mute: 'var(--mute)' }); }
let sb = null, ROWS = [], STAT = null, NOTES = [], ITEMS = new Map(), SHOTS = new Map(), ATTS = new Map(), PK = null, FB = new Map(), TAB = 'chat';

async function client() {
  if (sb) return sb;
  await new Promise((ok, no) => { if (window.supabase) return ok(); const s = document.createElement('script'); s.src = APP + 'vendor/supabase/supabase.js'; s.onload = ok; s.onerror = () => no(new Error('שירות ההתחברות לא נטען')); document.head.appendChild(s); });
  return sb = window.supabase.createClient(SUPABASE, KEY, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, storageKey: 'os-desk-auth' } });
}

function gate(msg = '', email = '') {
  root.innerHTML = `<div class="gate"><h1>הראשי</h1><p>שיחה אחת עם הסשן הראשי. נכנסים פעם אחת, עם קוד שמגיע למייל.</p>
    <form id="g" style="display:contents;border:0;padding:0">
    ${email ? `<input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="קוד מהמייל" aria-label="קוד מהמייל">`
            : `<input id="em" type="email" autocomplete="email" placeholder="המייל שלך" aria-label="מייל">`}
    <div class="err" id="er" role="alert">${esc(msg)}</div>
    <button class="send" type="submit">${email ? 'כניסה' : 'שלח לי קוד'}</button>
    ${email ? '<button class="link" type="button" id="back">מייל אחר</button>' : ''}</form></div>`;
  $('#back') && ($('#back').onclick = () => gate());
  $('#g').onsubmit = async e => {
    e.preventDefault(); const c = await client(), er = $('#er'), b = $('#g .send'); b.disabled = true;
    try {
      if (!email) { const v = $('#em').value.trim(); const { error } = await c.auth.signInWithOtp({ email: v, options: { shouldCreateUser: false } }); if (error) throw error; return gate('', v); }
      const { error } = await c.auth.verifyOtp({ email, token: $('#code').value.trim(), type: 'email' }); if (error) throw error; boot();
    } catch (x) { er.textContent = 'לא הצליח: ' + (x.message || x); b.disabled = false; }
  };
}

function status() {
  const el = $('#st'); if (!el) return;
  const age = STAT && STAT.beat_at ? Date.now() - new Date(STAT.beat_at) : Infinity, s = STAT && STAT.state;
  const [cls, t] = DEMO ? ['on', 'הראשי מקשיב'] : s === 'listening' && age < 75e3 ? ['on', 'הראשי מקשיב'] : s === 'busy' && age < 20 * 6e4 ? ['busy', 'הראשי עובד על זה'] : ['', 'המחשב לא מחובר'];
  el.className = 'st ' + cls; el.querySelector('span').textContent = t;
}
const hasAtt = r => Array.isArray(r.attachments) && r.attachments.length > 0;
function draw(stick = true) {
  const lg = $('#log'); if (!lg) return;
  const near = lg.scrollHeight - lg.scrollTop - lg.clientHeight < 120;
  lg.innerHTML = ROWS.map(r => `<div class="m ${r.author}"><small>${r.author === 'lead' ? 'הראשי' : 'אתה'} · ${when(r.created_at)}</small>${hasAtt(r) && /^📎 /.test(r.body) ? '' : `<span dir="auto">${linkify(CHO.clean(r.body))}</span>`}${CHO.html(r, ROWS)}${attsHTML(r.attachments)}${r.feedback_id != null ? chatCard(FB.get(r.feedback_id)) : ''}</div>`).join('')
    || '<p class="empty">כתוב כאן, וההודעה תגיע ישר לסשן הראשי. התשובה תופיע כאן.</p>';
  CHO.wire(lg, () => ROWS, sendChoice, () => draw(false));
  if (sb) { loadShots(lg, sb, SHOTS); loadAtts(lg, sb, ATTS); }
  if (sb && ROWS.some(r => r.feedback_id != null && !FB.has(r.feedback_id))) loadNoteMap(sb, ROWS, FB).then(() => draw(false)).catch(() => {});
  if (stick && near) lg.scrollTop = lg.scrollHeight;
}
async function sendChoice(text) {                                    // a tap on a chip sends the owner's reply as one normal line
  if (DEMO) { add({ id: 'd' + Date.now(), created_at: new Date().toISOString(), author: 'owner', body: text }); return; }
  const c = await client(); const { data, error } = await c.from('lead_chat').insert({ author: 'owner', section: 'work', body: text }).select().single(); if (error) throw error; add(data);
}
const add = r => { if (!r || ROWS.some(x => x.id === r.id)) return; ROWS.push(r); ROWS.sort((a, b) => a.created_at < b.created_at ? -1 : 1); draw(); };

const note = r => `<article class="nt" data-id="${r.id}"><div class="nt-m"><span class="nt-k ${escN(r.kind)}">${KIND[r.kind] || escN(r.kind)}</span><span class="nt-r ${escN(r.role || '')}">${ROLE[r.role] || 'לא ידוע'}</span><time>${whenN(r.created_at)}</time></div>
  <div class="nt-top">${shotSlot(r)}<p dir="auto">${escN(r.body)}</p></div>
  <div class="nt-pl">${placeOf(r)} · <a href="${escN(openUrl(r))}" target="_blank" rel="noopener">פתח כאן</a></div>${todoBox(r, ITEMS)}</article>`;
function drawNotes() {
  const el = $('#nts'); if (!el) return;
  if (el.contains(document.activeElement) && document.activeElement.matches('textarea') && document.activeElement.value) return;   // never redraw under a finger that is typing
  const open = NOTES.filter(r => r.status === 'open');
  el.innerHTML = open.map(note).join('') || '<p class="empty">אין הערות פתוחות. הן יגיעו מהכפתור הקטן שבכל מסך באפליקציה.</p>';
  const unsent = open.filter(r => !r.item_id).length, nc = $('#nc'); if (nc) { nc.hidden = !unsent; nc.textContent = unsent; }
  loadShots(el, sb, SHOTS); wireTodo(el, sb, NOTES, ITEMS, drawNotes);
}
async function loadNotes() {
  const c = await client(), r = await c.from('feedback').select(NOTE_COLS).order('created_at', { ascending: false }).limit(60);
  if (r.error) { const el = $('#nts'); if (el) el.innerHTML = '<p class="empty">ההערות לא נקראו: ' + escN(r.error.message) + '</p>'; return; }
  NOTES = r.data; ITEMS = await loadItems(c, NOTES); drawNotes();
}
function tab(k) {
  TAB = k; $('#tab-chat').setAttribute('aria-selected', k === 'chat'); $('#tab-notes').setAttribute('aria-selected', k === 'notes');
  $('#log').hidden = k !== 'chat'; $('#f').hidden = k === 'notes'; $('#nts').hidden = k !== 'notes';
  if (k === 'notes') loadNotes();
}
async function boot() {
  const c = await client();
  if (q.has('token_hash')) { try { await c.auth.verifyOtp({ token_hash: q.get('token_hash'), type: q.get('type') || 'email' }); history.replaceState(null, '', location.pathname); } catch {} }
  const { data } = await c.auth.getSession();
  if (!data.session) return gate();
  const { data: adm } = await c.rpc('is_admin');
  if (!adm) { root.innerHTML = `<div class="gate"><h1>הראשי</h1><p class="err">החשבון ${esc(data.session.user.email)} אינו מנהל.</p><button class="link" id="so">כניסה עם חשבון אחר</button></div>`; $('#so').onclick = async () => { await c.auth.signOut({ scope: 'local' }); gate(); }; return; }
  shell();
  const r = await c.from('lead_chat').select('*').order('created_at', { ascending: false }).limit(200); ROWS = (r.data || []).reverse(); draw();
  const s = await c.from('lead_status').select('*').eq('id', 1).maybeSingle(); STAT = s.data; status();
  c.channel('lead').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'lead_chat' }, p => add(p.new))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'lead_status' }, p => { STAT = p.new; status(); }).subscribe();
  setInterval(async () => {                                   // a safety net under realtime (a phone that slept loses the socket)
    if (document.hidden) return;
    const a = await c.from('lead_chat').select('*').order('created_at', { ascending: false }).limit(30); (a.data || []).reverse().forEach(add);
    const b = await c.from('lead_status').select('*').eq('id', 1).maybeSingle(); if (b.data) STAT = b.data;
  }, 6000);
  setInterval(status, 10000);
  loadNotes();
  setInterval(() => { if (!document.hidden) loadNotes(); }, 8000);   // new notes and the tasks' status, live
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { c.from('lead_chat').select('*').order('created_at', { ascending: false }).limit(30).then(a => (a.data || []).reverse().forEach(add)); } });
}
function shell() {
  root.innerHTML = `<header><h1>הראשי</h1><div class="st" id="st"><i></i><span>בודק…</span></div></header>
    <nav class="tabs" role="tablist"><button type="button" role="tab" id="tab-chat" aria-selected="true">שיחה</button><button type="button" role="tab" id="tab-notes" aria-selected="false">הערות<b id="nc" hidden></b></button></nav>
    <div id="log" aria-live="polite"></div><div id="nts" hidden></div>
    <form id="f"><div id="at-top"></div><textarea id="t" dir="auto" rows="1" aria-label="הודעה" placeholder="כתוב לראשי…" enterkeyhint="enter"></textarea><button class="send" type="submit" aria-label="שלח">שלח</button></form>`;
  const t = $('#t'), grow = () => { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, innerHeight * .36) + 'px'; };
  t.oninput = grow;
  PK = picker(() => { $('#f .send').disabled = false; });
  $('#at-top').append(PK.strip, PK.err); $('#f').insertBefore(PK.clip, t);
  $('#tab-chat').onclick = () => tab('chat'); $('#tab-notes').onclick = () => tab('notes');
  $('#f').onsubmit = async e => {
    e.preventDefault(); const text = t.value.trim(), picked = PK.files(); if (!text && !picked.length) return; const b = $('#f .send'); b.disabled = true; PK.disable(true);
    try {
      if (DEMO) { add({ id: 'd' + Date.now(), created_at: new Date().toISOString(), author: 'owner', body: bodyFor(text, picked.map(f => ({ name: f.name }))) }); }
      else { const c = await client(); const attachments = picked.length ? await upload(c, picked) : []; const { data, error } = await c.from('lead_chat').insert({ author: 'owner', section: 'work', body: bodyFor(text, attachments), attachments }).select().single(); if (error) throw error; add(data); }
      t.value = ''; grow(); PK.clear();
    } catch (x) { alert('לא נשלח: ' + (x.message || x)); } b.disabled = false; PK.disable(false); t.focus();
  };
}
if (DEMO) { shell(); ROWS = [{ id: 'a', created_at: new Date().toISOString(), author: 'lead', body: 'שלום, אני כאן.' }, { id: 'q1', created_at: new Date().toISOString(), author: 'lead', body: 'שתי שאלות\n<!--choices:' + JSON.stringify({ q: [{ t: '1. איזה כיוון?', o: ['א. הכהה', 'ב. הבהיר', 'ג. לא יודע'] }, { t: '2. מתי?', o: ['א. עכשיו', 'ב. בלילה'] }] }) + '-->' }]; draw(); STAT = { state: 'listening', beat_at: new Date().toISOString() }; status(); } else boot();
