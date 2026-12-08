// הערות → הוראה לראשי: the logic shared by the Lab's הערות section (feedback.js) and the phone chat's הערות tab (chat/chat.js).
// One step: the owner writes what to do, "שלח לראשי" makes the work item AND the chat line (lead_chat.feedback_id), and the note
// keeps item_id / instruction / sent_at so every place can show "נשלח לראשי · משימה #…" with the task's live status.
// "אין צורך" archives the note with no task. The lead reads the note and its screenshot through agent/lead-wait.mjs.
export const APP = location.pathname.startsWith('/studio/') ? '/studio/app/' : '/open-studio/';
export const ROLE = { artist: 'אמן', lover: 'אוהב אמנות', owner: 'בעלים' };
export const KIND = { improve: 'לשפר', keep: 'לשמר' };
export const ST = { new: 'חדשה', planned: 'מתוכננת', in_progress: 'בעבודה', done: 'בוצעה', waiting_owner: 'ממתינה לך' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const when = t => new Date(t).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
export const NOTE_COLS = 'id,created_at,kind,body,screen,window_name,role,viewport,user_agent,app_version,shot_path,cam,status,item_id,instruction,sent_at';

export const openUrl = r => {
  const c = r.cam && Array.isArray(r.cam.pos) && Array.isArray(r.cam.look) ? `?cam=${[...r.cam.pos, ...r.cam.look].join(',')}` : '';
  return 'https://eladamsalem.com/open-studio/' + c + (/^#/.test(r.screen) ? r.screen : '');
};
// the Lab section a screen belongs to (a work_items.area the Lab already files by)
export const sectionOf = screen => {
  const s = String(screen || '').toLowerCase();
  if (/#\/museum|museum/.test(s)) return 'museum';
  if (/#\/(studio|artist|a\/|admin)/.test(s)) return 'artists';
  if (/#\/(show|space|tour|exhibit|virtual|room)/.test(s)) return 'shows';
  if (/#\/(welcome|home|map|place|work|you|account|lover)|^#?\/?$/.test(s)) return 'lovers';
  return 'system';
};
export const shortId = id => String(id).slice(0, 6);
export const badge = (r, items) => {
  if (!r.item_id) return '';
  const it = items && items.get(r.item_id);
  return `<span class="nt-sent" data-item="${esc(r.item_id)}">נשלח לראשי · משימה #${esc(shortId(r.item_id))}${it ? ` · <b>${esc(ST[it.status] || it.status)}</b>` : ''}</span>`;
};
// the "what to do with this?" box; empty once the note has gone to the lead
export const todoBox = (r, items) => r.item_id ? `<div class="nt-done">${badge(r, items)}${r.instruction ? `<p dir="auto">${esc(r.instruction)}</p>` : ''}</div>`
  : `<form class="nt-do" data-id="${r.id}"><textarea rows="2" maxlength="2000" dir="auto" placeholder="מה לעשות עם זה?" aria-label="מה לעשות עם זה?"></textarea>
    <div class="nt-b"><button type="submit" class="go" data-nt="send" disabled>שלח לראשי</button><button type="button" data-nt="skip">אין צורך</button></div><span class="nt-err" role="alert"></span></form>`;

export async function sendNote(c, r, instruction) {
  const sec = sectionOf(r.screen), body = String(r.body || '').trim();
  let shot = '';
  if (r.shot_path) { const s = await c.storage.from('feedback').createSignedUrl(r.shot_path, 7 * 86400); if (s.data) shot = s.data.signedUrl; }
  const title = ('הערה: ' + body.replace(/\s+/g, ' ')).slice(0, 110);
  const details = [`הוראה: ${instruction}`, '', `ההערה (${KIND[r.kind] || r.kind}, ${ROLE[r.role] || 'לא ידוע'}, #${r.id}): ${body}`, `מקום: ${r.screen}${r.window_name ? ' · חלון: ' + r.window_name : ''}`,
    `פתח כאן: ${openUrl(r)}`, shot ? `תמונת המסך (קישור ל-7 ימים): ${shot}` : '', 'lead-wait מוריד את התמונה ל-studio/agent/lead/shots/' + r.id + '.jpg'].filter(x => x !== '').join('\n').slice(0, 4900);
  const w = await c.from('work_items').insert({ title, details, area: sec, status: 'new', priority: 2, created_by: 'owner' }).select('id,status,title').single();
  if (w.error) throw w.error;
  const text = `הערה #${r.id} → משימה #${shortId(w.data.id)}: ${instruction}`;
  const m = await c.from('lead_chat').insert({ author: 'owner', section: sec, body: text, item_id: w.data.id, feedback_id: r.id }).select().single();
  if (m.error) throw m.error;
  const sent_at = new Date().toISOString();
  const u = await c.from('feedback').update({ item_id: w.data.id, instruction, sent_at }).eq('id', r.id);
  if (u.error) throw u.error;
  Object.assign(r, { item_id: w.data.id, instruction, sent_at });
  return w.data;
}
export async function skipNote(c, r) {
  const u = await c.from('feedback').update({ status: 'archived' }).eq('id', r.id); if (u.error) throw u.error; r.status = 'archived';
}
export async function loadItems(c, rows) {                       // task id -> {status,title}, for the badges
  const ids = [...new Set(rows.map(r => r.item_id).filter(Boolean))], m = new Map(); if (!ids.length) return m;
  const q = await c.from('work_items').select('id,status,title').in('id', ids); (q.data || []).forEach(i => m.set(i.id, i)); return m;
}
// the same for both pages: type -> enable "send"; submit -> send; skip -> archive
export function wireTodo(root, c, rows, items, redraw) {
  root.querySelectorAll('form.nt-do').forEach(f => {
    const r = rows.find(x => x.id === +f.dataset.id), t = f.querySelector('textarea'), go = f.querySelector('[data-nt=send]'), er = f.querySelector('.nt-err');
    t.oninput = () => { go.disabled = !t.value.trim(); };
    f.onsubmit = async e => {
      e.preventDefault(); if (go.disabled) return; go.disabled = true; er.textContent = '';
      try { const it = await sendNote(c, r, t.value.trim()); items.set(it.id, it); redraw(); } catch (x) { er.textContent = 'לא נשלח: ' + (x.message || x); go.disabled = false; }
    };
    f.querySelector('[data-nt=skip]').onclick = async () => { try { await skipNote(c, r); redraw(); } catch (x) { er.textContent = 'לא הצליח: ' + (x.message || x); } };
  });
}
// the pictures are in a private bucket: a signed link for an hour
// Every place that shows a note (chat line, notes list) shows the same three things: the screenshot taken when it was sent
// (thumbnail, tap opens it large), and its place (screen, window, viewport). No picture = a clear mark, never an empty gap.
export const shotSlot = r => r.shot_path ? `<a class="nt-th" data-shot="${esc(r.shot_path)}" target="_blank" rel="noopener" aria-label="תמונת המסך"></a>`
  : `<span class="nt-noshot" role="note">אין תמונת מסך</span>`;
export const placeOf = r => `<bdi>${esc(r.screen)}</bdi>${r.window_name ? ' · <bdi>' + esc(r.window_name) + '</bdi>' : ''}${r.viewport ? ' · <bdi dir="ltr">' + esc(r.viewport) + '</bdi>' : ''}`;
export const chatCard = f => f ? `<div class="nt-card" data-fb="${esc(f.id)}">${shotSlot(f)}<div class="nt-cp">${placeOf(f)}</div></div>` : '';
export async function loadNoteMap(c, rows, have = new Map()) {   // feedback_id -> note row, for the chat lines that point at a note
  const ids = [...new Set(rows.map(r => r.feedback_id).filter(x => x != null && !have.has(x)))]; if (!ids.length) return have;
  const q = await c.from('feedback').select('id,screen,window_name,viewport,shot_path,kind').in('id', ids); (q.data || []).forEach(f => have.set(f.id, f)); return have;
}
export function loadShots(root, c, cache, selector = '[data-shot]') {
  root.querySelectorAll(selector).forEach(a => {
    const p = a.dataset.shot, put = u => { a.href = u; a.innerHTML = `<img src="${esc(u)}" alt="תמונת המסך" loading="lazy">`; };
    if (cache.has(p)) return put(cache.get(p));
    c.storage.from('feedback').createSignedUrl(p, 3600).then(({ data }) => { if (data) { cache.set(p, data.signedUrl); put(data.signedUrl); } });
  });
}
export const NT_CSS = (v) => `.nt-card{display:flex;gap:8px;align-items:flex-start;margin-top:6px;font-size:12px;opacity:.95}.nt-card .nt-th{flex:none;width:64px;height:88px;border:1px solid rgba(128,128,128,.4);border-radius:8px;overflow:hidden;display:block;background:rgba(128,128,128,.15)}.nt-card .nt-th img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}.nt-cp{min-width:0;overflow-wrap:anywhere;line-height:1.4}.nt-noshot{display:inline-block;padding:2px 8px;border:1px dashed rgba(128,128,128,.6);border-radius:99px;font-size:12px}
.nt-do{display:flex;flex-direction:column;gap:6px;margin-top:8px}.nt-do textarea{width:100%;min-height:${v.h}px;resize:vertical;border:1px solid ${v.line};border-radius:8px;background:${v.field};color:${v.ink};padding:8px 10px;font:inherit;font-size:${v.fs}px;line-height:1.45}
.nt-b{display:flex;gap:8px;flex-wrap:wrap}.nt-b button{min-height:${v.btn}px;padding:0 16px;border:1px solid ${v.line};border-radius:99px;background:${v.card};color:${v.ink};font:inherit;font-size:${v.fs}px;cursor:pointer}
.nt-b .go{background:${v.ink};color:${v.card};border-color:${v.ink};font-weight:600}.nt-b button:disabled{opacity:.45;cursor:default}.nt-err{color:#9B2C2C;font-size:12.5px;min-height:0}.nt-err:empty{display:none}
.nt-sent{display:inline-flex;align-items:center;gap:4px;margin-top:8px;padding:3px 10px;border-radius:99px;background:#DCEBDD;color:#2B6A3A;font-size:12.5px}.nt-sent b{font-weight:600}
.nt-done p{margin:4px 0 0;font-size:13px;color:${v.mute};white-space:pre-wrap;overflow-wrap:anywhere}`;
