// הערות: the "Improve / Keep" notes people leave from the small control on every screen of the app (public.feedback; the app:
// studio/app/auth.js mountFeedback). Each note carries a picture of the screen it was sent from and its exact place (the route,
// and inside a 3D room the camera): "פתח כאן" opens the app there. The owner answers here (public.feedback_replies); the sender
// sees the answer in the app and can write back. A note is open (פתוחה), done (בוצעה) or archived (בארכיון). Hebrew.
import { db } from './data.js';
import { ROLE, NOTE_COLS, todoBox, wireTodo, loadItems, loadShots, shotSlot, NT_CSS, openUrl, esc, when } from './notes-core.js';

const KIND = { improve: 'לשפר', keep: 'לשמר' };
const CSS = NT_CSS({ h: 54, line: 'var(--line)', field: 'var(--wall)', ink: 'var(--ink)', card: 'var(--card)', mute: 'var(--muted)', fs: 13.5, btn: 34 }) + `.fbk-f{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 12px;align-items:center}.fbk-f .lbl{font-size:12.5px;color:var(--muted);margin-inline-start:8px}.fbk-f .lbl:first-child{margin:0}
.fbk-f button{height:28px;padding:0 11px;border:1px solid var(--line);border-radius:99px;background:var(--card);font:inherit;font-size:12.5px;color:var(--muted);cursor:pointer}
.fbk-f button[aria-pressed=true]{background:var(--ink);color:var(--card);border-color:var(--ink)}
.fbk-g{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:4px 12px;margin-bottom:10px}
.fbk-g h3{margin:8px 0 2px;font:500 13px var(--mono);direction:ltr;text-align:start;unicode-bidi:isolate}.fbk-g h3 small{font:400 12px var(--sans);color:var(--muted);margin-inline-start:8px}
.fbk-n{padding:9px 0;border-top:1px solid var(--line)}.fbk-n:first-of-type{border-top:0}
.fbk-n p{margin:3px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55}
.fbk-m{display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-size:12.5px;color:var(--muted)}
.fbk-k{font-weight:600;border-radius:99px;padding:0 8px;line-height:20px}.fbk-k.improve{background:#F3DDD7;color:#8A3326}.fbk-k.keep{background:#DCEBDD;color:#2B6A3A}
.fbk-m .mo{font-size:12px}.fbk-m .dv{direction:ltr;unicode-bidi:isolate;font:400 11.5px var(--mono)}
.fbk-shot{display:block;margin:8px 0 0;max-width:260px;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:var(--wall)}.fbk-shot img{display:block;width:100%;height:auto}
.fbk-r{margin:6px 0 0;padding:6px 10px;border-radius:8px;background:var(--wall);font-size:13.5px}.fbk-r.owner{border-inline-start:3px solid var(--ink)}.fbk-r small{display:block;color:var(--muted);font-size:11.5px}
.fbk-a{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;align-items:center}.fbk-a a,.fbk-a button{height:30px;padding:0 12px;border:1px solid var(--line);border-radius:99px;background:var(--card);font:inherit;font-size:12.5px;color:var(--ink);cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}
.fbk-a a.go{background:var(--ink);color:var(--card);border-color:var(--ink)}
.fbk-rf{display:flex;gap:6px;margin-top:8px}.fbk-rf input{flex:1;min-width:0;height:32px;padding:0 10px;border:1px solid var(--line);border-radius:8px;background:var(--wall);color:var(--ink);font:inherit;font-size:13.5px}`;


export async function notes(ctx) {
  ctx.page('notes', 'הערות', 'הערות "לשפר / לשמר" שאמנים ואוהבי אמנות השאירו במסכים של האפליקציה: תמונת המסך, המקום המדויק, תשובות ובקשות', '<div id="fbk"><p class="muted">טוען…</p></div>');
  if (!document.getElementById('fbk-css')) { const st = document.createElement('style'); st.id = 'fbk-css'; st.textContent = CSS; document.head.append(st); }
  const el = document.getElementById('fbk');
  let rows, reps, c;
  try {
    c = await db();
    const r = await c.from('feedback').select(NOTE_COLS).order('created_at', { ascending: false }).limit(1000);
    if (r.error) throw r.error; rows = r.data;
    const q = await c.from('feedback_replies').select('id,feedback_id,author,body,created_at').order('created_at').limit(5000);
    if (q.error) throw q.error; reps = q.data;
  } catch (e) { el.innerHTML = `<p class="status no">ההערות לא נקראו (${esc(e.message || e)}).</p>`; return; }
  if (!rows.length) { el.innerHTML = '<p class="muted">עוד אין הערות. הן יגיעו מהכפתור הקטן שבכל מסך, אצל מי שנכנס לחשבון.</p>'; return; }
  const F = { status: 'open', role: 'all', kind: 'all' }, shots = new Map(); let items = await loadItems(c, rows);
  const chips = (key, label, opts) => `<span class="lbl">${label}</span>${opts.map(([v, t]) => `<button type="button" data-k="${key}" data-v="${v}" aria-pressed="${F[key] === v}">${t}</button>`).join('')}`;
  const note = r => {
    const th = reps.filter(x => x.feedback_id === r.id);
    return `<div class="fbk-n" data-id="${r.id}"><div class="fbk-m"><span class="fbk-k ${esc(r.kind)}">${KIND[r.kind] || esc(r.kind)}</span><span>${ROLE[r.role] || 'לא ידוע'}</span>${r.window_name ? `<span>חלון: <bdi>${esc(r.window_name)}</bdi></span>` : ''}<span class="mo">${when(r.created_at)}</span><span class="dv" title="${esc(r.user_agent)}">${esc(r.viewport || '')} ${esc(r.app_version || '')}</span></div>
      <p dir="auto">${esc(r.body)}</p>${r.shot_path ? `<a class="fbk-shot" data-shot="${esc(r.shot_path)}" target="_blank" rel="noopener" aria-label="תמונת המסך"></a>` : shotSlot(r)}
      ${th.map(x => `<div class="fbk-r ${x.author}"><small>${x.author === 'owner' ? 'אתה' : 'השולח'} · ${when(x.created_at)}</small><span dir="auto">${esc(x.body)}</span></div>`).join('')}
      <form class="fbk-rf"><input type="text" maxlength="2000" placeholder="תשובה לשולח" aria-label="תשובה לשולח" dir="auto"><button type="submit" disabled>שלח</button></form>
      ${todoBox(r, items)}
      <div class="fbk-a"><a class="go" href="${esc(openUrl(r))}" target="_blank" rel="noopener">פתח כאן</a>
        ${r.status !== 'done' ? '<button type="button" data-st="done">התבצע</button>' : ''}${r.status !== 'archived' ? '<button type="button" data-st="archived">לארכיון</button>' : ''}${r.status !== 'open' ? '<button type="button" data-st="open">החזר לפתוחות</button>' : ''}</div></div>`;
  };
  const draw = () => {
    const l = rows.filter(r => r.status === F.status && (F.role === 'all' || r.role === F.role || (F.role === 'none' && !r.role)) && (F.kind === 'all' || r.kind === F.kind));
    const by = new Map(); for (const r of l) { if (!by.has(r.screen)) by.set(r.screen, []); by.get(r.screen).push(r); }
    const groups = [...by.entries()].sort((a, b) => new Date(b[1][0].created_at) - new Date(a[1][0].created_at));   // the screen with the newest note first
    const cnt = s => rows.filter(r => r.status === s).length;
    el.innerHTML = `<div class="fbk-f">${chips('status', 'מצב', [['open', `פתוחות (${cnt('open')})`], ['done', `בוצעו (${cnt('done')})`], ['archived', `ארכיון (${cnt('archived')})`]])}${chips('role', 'מי', [['all', 'כולם'], ['artist', 'אמנים'], ['lover', 'אוהבי אמנות'], ['owner', 'בעלים']])}${chips('kind', 'סוג', [['all', 'הכול'], ['improve', 'לשפר'], ['keep', 'לשמר']])}<span class="lbl">${l.length} הערות ב-${groups.length} מסכים</span></div>`
      + (groups.map(([screen, rs]) => `<section class="fbk-g"><h3>${esc(screen)}<small>${rs.length}</small></h3>${rs.map(note).join('')}</section>`).join('') || '<p class="muted">אין הערות שמתאימות למסננים.</p>');
    el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { F[b.dataset.k] = b.dataset.v; draw(); });
    loadShots(el, c, shots);
    wireTodo(el, c, rows, items, draw);
    el.querySelectorAll('.fbk-n').forEach(n => {
      const id = +n.dataset.id;
      n.querySelectorAll('[data-st]').forEach(b => b.onclick = async () => {
        const { error } = await c.from('feedback').update({ status: b.dataset.st }).eq('id', id);
        if (error) { b.textContent = 'נכשל'; return; } rows.find(r => r.id === id).status = b.dataset.st; draw();
      });
      const f = n.querySelector('.fbk-rf'), i = f.querySelector('input'), s = f.querySelector('button');
      i.oninput = () => { s.disabled = !i.value.trim(); };
      f.onsubmit = async e => {
        e.preventDefault(); if (s.disabled) return; s.disabled = true;
        const { data, error } = await c.from('feedback_replies').insert({ feedback_id: id, author: 'owner', body: i.value.trim() }).select().single();
        if (error) { s.textContent = 'נכשל'; s.disabled = false; return; } reps.push(data); draw();
      };
    });
  };
  draw();
  const live = async () => {                                     // the task's status on each badge, live
    if (!document.getElementById('fbk') || document.hidden) return;
    const m = await loadItems(c, rows); let ch = false; m.forEach((v, k) => { const o = items.get(k); if (!o || o.status !== v.status) ch = true; items.set(k, v); });
    if (ch && !el.querySelector('textarea:focus')) draw();
  };
  const iv = setInterval(() => document.getElementById('fbk') === el ? live() : clearInterval(iv), 8000);
}
