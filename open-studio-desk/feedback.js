// הערות: the "Improve / Keep" notes people leave from the small control on every screen of the app (public.feedback; the app:
// studio/app/auth.js mountFeedback). Grouped by screen, newest first, filtered by who wrote (artists / art lovers) and the kind
// (improve = to fix, keep = to preserve). Same look as טלפונים (phones.js). Hebrew.
import { db } from './data.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ROLE = { artist: 'אמן', lover: 'אוהב אמנות' }, KIND = { improve: 'לשפר', keep: 'לשמר' };
const when = t => new Date(t).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
const CSS = `.fbk-f{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 12px;align-items:center}.fbk-f .lbl{font-size:12.5px;color:var(--muted);margin-inline-start:8px}.fbk-f .lbl:first-child{margin:0}
.fbk-f button{height:28px;padding:0 11px;border:1px solid var(--line);border-radius:99px;background:var(--card);font:inherit;font-size:12.5px;color:var(--muted);cursor:pointer}
.fbk-f button[aria-pressed=true]{background:var(--ink);color:var(--card);border-color:var(--ink)}
.fbk-g{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:4px 12px;margin-bottom:10px}
.fbk-g h3{margin:8px 0 2px;font:500 13px var(--mono);direction:ltr;text-align:start;unicode-bidi:isolate}.fbk-g h3 small{font:400 12px var(--sans);color:var(--muted);margin-inline-start:8px}
.fbk-n{padding:9px 0;border-top:1px solid var(--line)}.fbk-n:first-of-type{border-top:0}
.fbk-n p{margin:3px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55}
.fbk-m{display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-size:12.5px;color:var(--muted)}
.fbk-k{font-weight:600;border-radius:99px;padding:0 8px;line-height:20px}.fbk-k.improve{background:#F3DDD7;color:#8A3326}.fbk-k.keep{background:#DCEBDD;color:#2B6A3A}
.fbk-m .mo{font-size:12px}.fbk-m .dv{direction:ltr;unicode-bidi:isolate;font:400 11.5px var(--mono)}`;

export async function notes(ctx) {
  ctx.page('notes', 'הערות', 'הערות "לשפר / לשמר" שאמנים ואוהבי אמנות השאירו במסכים של האפליקציה, לפי מסך, מהחדש לישן', '<div id="fbk"><p class="muted">טוען…</p></div>');
  if (!document.getElementById('fbk-css')) { const st = document.createElement('style'); st.id = 'fbk-css'; st.textContent = CSS; document.head.append(st); }
  const el = document.getElementById('fbk');
  let rows;
  try {
    const c = await db();
    const r = await c.from('feedback').select('id,created_at,kind,body,screen,window_name,role,viewport,user_agent,app_version').order('created_at', { ascending: false }).limit(1000);
    if (r.error) throw r.error; rows = r.data;
  } catch (e) { el.innerHTML = `<p class="status no">ההערות לא נקראו (${esc(e.message || e)}).</p>`; return; }
  if (!rows.length) { el.innerHTML = '<p class="muted">עוד אין הערות. הן יגיעו מהכפתור הקטן שבכל מסך, אצל מי שנכנס לחשבון.</p>'; return; }
  const F = { role: 'all', kind: 'all' };
  const chips = (key, label, opts) => `<span class="lbl">${label}</span>${opts.map(([v, t]) => `<button type="button" data-k="${key}" data-v="${v}" aria-pressed="${F[key] === v}">${t}</button>`).join('')}`;
  const draw = () => {
    const l = rows.filter(r => (F.role === 'all' || r.role === F.role || (F.role === 'none' && !r.role)) && (F.kind === 'all' || r.kind === F.kind));
    const by = new Map(); for (const r of l) { if (!by.has(r.screen)) by.set(r.screen, []); by.get(r.screen).push(r); }
    const groups = [...by.entries()].sort((a, b) => new Date(b[1][0].created_at) - new Date(a[1][0].created_at));   // the screen with the newest note first
    el.innerHTML = `<div class="fbk-f">${chips('role', 'מי', [['all', 'כולם'], ['artist', 'אמנים'], ['lover', 'אוהבי אמנות']])}${chips('kind', 'סוג', [['all', 'הכול'], ['improve', 'לשפר'], ['keep', 'לשמר']])}<span class="lbl">${l.length} הערות ב-${groups.length} מסכים</span></div>`
      + (groups.map(([screen, rs]) => `<section class="fbk-g"><h3>${esc(screen)}<small>${rs.length}</small></h3>${rs.map(r => `<div class="fbk-n"><div class="fbk-m"><span class="fbk-k ${esc(r.kind)}">${KIND[r.kind] || esc(r.kind)}</span><span>${ROLE[r.role] || 'לא ידוע'}</span>${r.window_name ? `<span>חלון: <bdi>${esc(r.window_name)}</bdi></span>` : ''}<span class="mo">${when(r.created_at)}</span><span class="dv" title="${esc(r.user_agent)}">${esc(r.viewport || '')} ${esc(r.app_version || '')}</span></div><p dir="auto">${esc(r.body)}</p></div>`).join('')}</section>`).join('') || '<p class="muted">אין הערות שמתאימות למסננים.</p>');
    el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { F[b.dataset.k] = b.dataset.v; draw(); });
  };
  draw();
}
