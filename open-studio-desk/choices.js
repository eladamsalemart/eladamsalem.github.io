// Tappable answers in the lead chat (owner 20.12: "I tap the answers and don't have to type"). Shared by the phone chat (chat/chat.js)
// and the Lab (dev/dev.js). No database change: the lead's line (lead_chat.body) ends with a hidden block <!--choices:{json}-->
// written by studio/agent/lead-say.mjs; the owner's reply line ends with <!--ans:<lead line id>:[picked index per question]-->.
// A question counts as answered when an owner line carrying its ans block exists, on any device. Old UIs would show the block as
// plain text; both UIs here hide it.   JSON: { q: [ { t: "question text" | "", o: ["א. option", ...] } ] }
const CH = /\s*<!--choices:([\s\S]*?)-->\s*$/, AN = /\s*<!--ans:([^:\s]+):(\[[^\]]*\])-->\s*$/i;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const LET = 'אבגדהוזחטיכלמנסעפצקרשת';
export const parse = body => { const m = CH.exec(body || ''); if (!m) return null; try { const j = JSON.parse(m[1]); return Array.isArray(j.q) && j.q.length ? j : null; } catch { return null; } };
export const clean = body => String(body || '').replace(CH, '').replace(AN, '');          // what the bubble shows
export const answerOf = (rows, id) => { for (const r of rows) { if (r.author !== 'owner') continue; const m = AN.exec(r.body || ''); if (m && m[1] === id) { try { return JSON.parse(m[2]); } catch {} } } return null; };
const PICK = new Map(), SENT = new Set();                                                 // lead line id -> picked index per question
const letter = (o, i) => { const m = /^([א-ת])[.)]/.exec(o); return m ? m[1] : LET[i] || String(i + 1); };
const label = o => o.replace(/^[א-ת][.)]\s*/, '');
export function reply(id, data, pick) {                                                    // the owner's line: "1ג 2ב" + the chosen labels
  const one = data.q.length === 1, short = data.q.map((g, i) => (one ? '' : (num(g, i))) + letter(g.o[pick[i]], pick[i])).join(' ');
  const long = data.q.map((g, i) => (one ? '' : num(g, i) + '. ') + letter(g.o[pick[i]], pick[i]) + '. ' + label(g.o[pick[i]])).join('\n');
  return (one ? long : short + '\n' + long) + `\n<!--ans:${id}:${JSON.stringify(pick)}-->`;
}
const num = (g, i) => { const m = /^\s*(\d+)/.exec(g.t || ''); return m ? m[1] : String(i + 1); };
export function html(r, rows) {                                                            // the question blocks under a lead line
  const d = r.author === 'lead' && parse(r.body); if (!d) return '';
  const ans = answerOf(rows, r.id) || null, pick = ans || PICK.get(r.id) || [];
  return `<div class="ch-qs" data-ch="${esc(r.id)}">` + d.q.map((g, qi) => `<div class="ch-q">${g.t ? `<p class="ch-t" dir="auto">${esc(g.t)}</p>` : ''}<div class="ch-o" role="group" aria-label="${esc(g.t || 'בחירה')}">${g.o.map((o, oi) => {
    const on = pick[qi] === oi; return `<button type="button" class="ch-b${on ? ' on' : ''}" data-qi="${qi}" data-oi="${oi}" aria-pressed="${on}"${ans ? ' disabled' : ''}>${esc(o)}</button>`; }).join('')}</div></div>`).join('')
    + (ans ? '<p class="ch-d">נשלח</p>' : '') + '</div>';
}
// One delegated listener per container. send(text) must resolve when the line is stored; getRows() gives the thread.
export function wire(el, getRows, send, redraw) {
  if (el._chw) return; el._chw = true;
  el.addEventListener('click', async e => {
    const b = e.target.closest('.ch-b'); if (!b || b.disabled) return;
    const box = b.closest('[data-ch]'), id = box.dataset.ch, row = getRows().find(x => x.id === id), d = row && parse(row.body); if (!d || SENT.has(id)) return;
    const pick = PICK.get(id) || []; pick[+b.dataset.qi] = +b.dataset.oi; PICK.set(id, pick);
    const done = d.q.every((_, i) => pick[i] != null);
    if (!done) { redraw(); return; }
    SENT.add(id); redraw();
    try { await send(reply(id, d, pick), id); } catch (x) { SENT.delete(id); redraw(); alert('לא נשלח: ' + (x.message || x)); }
  });
}
export const CSS = (o = {}) => `.ch-qs{display:flex;flex-direction:column;gap:12px;margin-top:10px;white-space:normal}
.ch-t{font-weight:600;margin:0 0 6px;line-height:1.4}
.ch-o{display:flex;flex-wrap:wrap;gap:8px}
.ch-b{min-height:44px;min-width:44px;padding:9px 14px;border-radius:14px;border:1px solid ${o.line || '#D9D1BF'};background:${o.card || '#fff'};color:${o.ink || '#1B1A17'};font:inherit;font-size:${o.fs || 15}px;line-height:1.35;text-align:start;cursor:pointer;touch-action:manipulation;transition:background .15s,border-color .15s,transform .1s}
.ch-b:active{transform:scale(.97)}
.ch-b.on{background:${o.on || '#1F2A44'};color:#F6F1E7;border-color:${o.on || '#1F2A44'}}
.ch-b:disabled{cursor:default}.ch-b:disabled:not(.on){opacity:.45}
.ch-b:focus-visible{outline:2px solid ${o.on || '#1F2A44'};outline-offset:2px}
.ch-d{font-size:12px;color:${o.mute || '#6B665B'};margin:0}
@media (prefers-reduced-motion:reduce){.ch-b{transition:none}}`;
