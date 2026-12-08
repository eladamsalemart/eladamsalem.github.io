// The phone chat with the lead session: one thread (Supabase lead_chat), the same one the Lab shows. Admin sign-in by emailed
// code, like the Desk. The lead's heartbeat (lead_status) says whether the computer is listening.
const SUPABASE = 'https://hlpzqeosdavfuzjgpwhy.supabase.co';
const KEY = 'sb_publishable_VKboaeE8UE3iwVKhyr4FSA_faDO17fu';
const APP = location.pathname.startsWith('/studio/') ? '/studio/app/' : '/open-studio/';
const q = new URLSearchParams(location.search), DEMO = q.has('guest');
const $ = s => document.querySelector(s), root = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const when = t => new Date(t).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
let sb = null, ROWS = [], STAT = null;

async function client() {
  if (sb) return sb;
  await new Promise((ok, no) => { if (window.supabase) return ok(); const s = document.createElement('script'); s.src = APP + 'vendor/supabase/supabase.js'; s.onload = ok; s.onerror = () => no(new Error('שירות ההתחברות לא נטען')); document.head.appendChild(s); });
  return sb = window.supabase.createClient(SUPABASE, KEY, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, storageKey: 'os-auth' } });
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
function draw(stick = true) {
  const lg = $('#log'); if (!lg) return;
  const near = lg.scrollHeight - lg.scrollTop - lg.clientHeight < 120;
  lg.innerHTML = ROWS.map(r => `<div class="m ${r.author}"><small>${r.author === 'lead' ? 'הראשי' : 'אתה'} · ${when(r.created_at)}</small><span dir="auto">${esc(r.body)}</span></div>`).join('')
    || '<p class="empty">כתוב כאן, וההודעה תגיע ישר לסשן הראשי. התשובה תופיע כאן.</p>';
  if (stick && near) lg.scrollTop = lg.scrollHeight;
}
const add = r => { if (!r || ROWS.some(x => x.id === r.id)) return; ROWS.push(r); ROWS.sort((a, b) => a.created_at < b.created_at ? -1 : 1); draw(); };

async function boot() {
  const c = await client();
  if (q.has('token_hash')) { try { await c.auth.verifyOtp({ token_hash: q.get('token_hash'), type: q.get('type') || 'email' }); history.replaceState(null, '', location.pathname); } catch {} }
  const { data } = await c.auth.getSession();
  if (!data.session) return gate();
  const { data: adm } = await c.rpc('is_admin');
  if (!adm) { root.innerHTML = `<div class="gate"><h1>הראשי</h1><p class="err">החשבון ${esc(data.session.user.email)} אינו מנהל.</p><button class="link" id="so">יציאה</button></div>`; $('#so').onclick = async () => { await c.auth.signOut(); gate(); }; return; }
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
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { c.from('lead_chat').select('*').order('created_at', { ascending: false }).limit(30).then(a => (a.data || []).reverse().forEach(add)); } });
}
function shell() {
  root.innerHTML = `<header><h1>הראשי</h1><div class="st" id="st"><i></i><span>בודק…</span></div></header><div id="log" aria-live="polite"></div>
    <form id="f"><textarea id="t" dir="auto" rows="1" aria-label="הודעה" placeholder="כתוב לראשי…" enterkeyhint="enter"></textarea><button class="send" type="submit" aria-label="שלח">שלח</button></form>`;
  const t = $('#t'), grow = () => { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, innerHeight * .36) + 'px'; };
  t.oninput = grow;
  $('#f').onsubmit = async e => {
    e.preventDefault(); const body = t.value.trim(); if (!body) return; const b = $('#f .send'); b.disabled = true;
    try {
      if (DEMO) { add({ id: 'd' + Date.now(), created_at: new Date().toISOString(), author: 'owner', body }); }
      else { const c = await client(); const { data, error } = await c.from('lead_chat').insert({ author: 'owner', section: 'work', body }).select().single(); if (error) throw error; add(data); }
      t.value = ''; grow();
    } catch (x) { alert('לא נשלח: ' + (x.message || x)); } b.disabled = false; t.focus();
  };
}
if (DEMO) { shell(); ROWS = [{ id: 'a', created_at: new Date().toISOString(), author: 'lead', body: 'שלום, אני כאן.' }]; draw(); STAT = { state: 'listening', beat_at: new Date().toISOString() }; status(); } else boot();
