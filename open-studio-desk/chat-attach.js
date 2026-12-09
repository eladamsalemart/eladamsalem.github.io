// Photos and files in the owner <-> lead chat (9.12), shared by the phone chat (desk/chat/) and the Lab's chat (desk/dev/).
// Files go to the private bucket `chat-files` (<uid>/<stamp>-<n>.<ext>; admins only; migration 2026-12-09_chat_attachments.sql);
// the message row keeps [{path,name,type,size}] in lead_chat.attachments. Old rows have an empty list.
export const BUCKET = 'chat-files', MAX_FILES = 8, MAX_BYTES = 25 * 1024 * 1024;
export const ACCEPT = 'image/*,application/pdf,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.md,.csv,.json,.zip,.heic';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const isImg = t => /^image\/(jpe?g|png|gif|webp|avif|heic|heif)/i.test(t || '');
const size = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const ICON = '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16.2 9.4l-6.1 6.1a4 4 0 01-5.7-5.7l6.4-6.4a2.7 2.7 0 013.8 3.8l-6.4 6.4a1.3 1.3 0 01-1.9-1.9l5.9-5.9"/></svg>';

// The picker: a paperclip button (opens the phone's photo library / camera / Files), a hidden multi-file input, and a strip of
// previews (thumbnail or file chip, each with a remove button) that sits above the text box until the message is sent.
export function picker(onChange = () => {}) {
  let files = [];
  const wrap = document.createElement('div'); wrap.className = 'at-pick';
  wrap.innerHTML = `<input type="file" class="at-in" multiple accept="${ACCEPT}" hidden><button type="button" class="at-clip" aria-label="צרף תמונה או קובץ" title="צרף תמונה או קובץ">${ICON}</button>`;
  const strip = document.createElement('div'); strip.className = 'at-strip'; strip.hidden = true; strip.setAttribute('aria-label', 'קבצים מצורפים');
  const input = wrap.querySelector('input'), err = document.createElement('p'); err.className = 'at-err'; err.hidden = true; err.setAttribute('role', 'alert');
  wrap.querySelector('.at-clip').onclick = () => input.click();
  const draw = () => {
    strip.querySelectorAll('img[src^="blob:"]').forEach(i => URL.revokeObjectURL(i.src));
    strip.hidden = !files.length;
    strip.innerHTML = files.map((f, i) => `<div class="at-pv${isImg(f.type) ? ' img' : ''}">${isImg(f.type) && !/heic|heif/i.test(f.type) ? `<img alt="${esc(f.name)}" src="${URL.createObjectURL(f)}">` : `<span class="at-fn" dir="auto">${esc(f.name)}<small>${size(f.size)}</small></span>`}<button type="button" class="at-rm" data-i="${i}" aria-label="הסר ${esc(f.name)}">×</button></div>`).join('');
    strip.querySelectorAll('.at-rm').forEach(b => b.onclick = () => { files.splice(+b.dataset.i, 1); draw(); onChange(); });
  };
  input.onchange = () => {
    const add = [...input.files]; input.value = ''; err.hidden = true; const bad = [];
    for (const f of add) { if (f.size > MAX_BYTES) bad.push(`${f.name}: גדול מדי (עד 25MB)`); else if (files.length < MAX_FILES) files.push(f); else bad.push(`עד ${MAX_FILES} קבצים בהודעה`); }
    if (bad.length) { err.textContent = [...new Set(bad)].join(' · '); err.hidden = false; }
    draw(); onChange();
  };
  return { clip: wrap, strip, err, files: () => files.slice(), clear() { files = []; err.hidden = true; draw(); onChange(); }, disable(v) { wrap.querySelector('.at-clip').disabled = v; strip.querySelectorAll('.at-rm').forEach(b => b.disabled = v); } };
}

// Upload each file (one retry), return the list to store on the message. Throws with a clear Hebrew line if one fails: nothing is sent then.
export async function upload(c, files) {
  const { data } = await c.auth.getSession(); const uid = data && data.session && data.session.user.id; if (!uid) throw new Error('לא מחובר');
  const out = [], stamp = Date.now();
  for (const [i, f] of files.entries()) {
    const ext = (/\.([a-z0-9]{1,8})$/i.exec(f.name) || [, ''])[1].toLowerCase() || (f.type.split('/')[1] || 'bin').replace(/[^a-z0-9]/g, '').slice(0, 8), path = `${uid}/${stamp}-${i}.${ext}`;
    let r = await c.storage.from(BUCKET).upload(path, f, { contentType: f.type || 'application/octet-stream' });
    if (r.error) r = await c.storage.from(BUCKET).upload(path, f, { contentType: f.type || 'application/octet-stream', upsert: true });
    if (r.error) throw new Error(`ההעלאה של ${f.name} נכשלה: ${String(r.error.message || r.error).slice(0, 80)}`);
    out.push({ path, name: f.name.slice(0, 120), type: f.type || '', size: f.size });
  }
  return out;
}
export const bodyFor = (text, atts) => text || (atts.length ? '📎 ' + atts.map(a => a.name).join(', ').slice(0, 300) : '');

// How a message shows them: an image inline (tap opens it large), any other file as a chip. Links are signed afterwards by loadAtts.
export const attsHTML = atts => Array.isArray(atts) && atts.length ? `<div class="at-list">${atts.map(a => isImg(a.type) && !/heic|heif/i.test(a.type)
  ? `<a class="at-img" data-att="${esc(a.path)}" target="_blank" rel="noopener" aria-label="${esc(a.name)}"></a>`
  : `<a class="at-chip" data-att="${esc(a.path)}" data-name="${esc(a.name)}" target="_blank" rel="noopener"><span class="at-ci">${ICON}</span><span class="at-cn" dir="auto">${esc(a.name)}</span><small dir="ltr">${size(a.size || 0)}</small></a>`).join('')}</div>` : '';
export function loadAtts(root, c, cache) {
  root.querySelectorAll('[data-att]').forEach(a => {
    if (a.dataset.done) return; const p = a.dataset.att;
    const put = u => { a.dataset.done = '1'; a.href = u; if (a.classList.contains('at-img')) a.innerHTML = `<img src="${esc(u)}" alt="${esc(a.getAttribute('aria-label') || '')}" loading="lazy">`; };
    if (cache.has(p)) return put(cache.get(p));
    c.storage.from(BUCKET).createSignedUrl(p, 3600).then(({ data }) => { if (data) { cache.set(p, data.signedUrl); put(data.signedUrl); } });
  });
}
export const AT_CSS = v => `.at-pick{display:contents}.at-clip{flex:none;position:relative;width:${v.clip}px;height:${v.clip}px;border:1px solid ${v.line};border-radius:${v.r}px;background:${v.card};color:${v.ink};display:grid;place-items:center;cursor:pointer;padding:0}
.at-clip::after{content:'';position:absolute;inset:-${Math.max(0, Math.ceil((44 - v.clip) / 2))}px}.at-clip:disabled{opacity:.45}
.at-strip{display:flex;gap:8px;overflow-x:auto;padding:2px 0}.at-strip[hidden]{display:none}
.at-pv{position:relative;flex:none;height:72px;min-width:72px;max-width:180px;border:1px solid ${v.line};border-radius:10px;background:${v.card};overflow:visible;display:grid;place-items:center}
.at-pv img{display:block;height:100%;width:auto;max-width:180px;object-fit:cover;border-radius:9px}
.at-fn{display:grid;gap:1px;padding:8px 22px 8px 10px;font-size:12.5px;line-height:1.3;overflow-wrap:anywhere;max-width:170px;color:${v.ink}}.at-fn small{color:${v.mute};font-size:11px}
.at-rm{position:absolute;top:-8px;inset-inline-end:-8px;width:22px;height:22px;border-radius:50%;border:1px solid ${v.line};background:${v.ink};color:${v.card};font:600 14px/1 sans-serif;padding:0;cursor:pointer;display:grid;place-items:center}
.at-rm::after{content:'';position:absolute;inset:-11px}
.at-err{margin:0;color:#9B2C2C;font-size:12.5px}.at-err[hidden]{display:none}
.at-list{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.at-img{display:block;width:min(220px,100%);min-height:96px;border-radius:10px;overflow:hidden;background:rgba(128,128,128,.18);border:1px solid rgba(128,128,128,.35)}.at-img img{display:block;width:100%;height:auto;max-height:300px;object-fit:cover}
.at-chip{display:inline-flex;align-items:center;gap:8px;min-height:44px;max-width:100%;padding:0 12px;border-radius:12px;border:1px solid rgba(128,128,128,.45);background:rgba(128,128,128,.12);color:inherit;text-decoration:none;font-size:13px}
.at-cn{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:190px}.at-chip small{opacity:.7;font-size:11px;white-space:nowrap}.at-ci{display:grid;flex:none}`;
