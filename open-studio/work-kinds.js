// What kind of work it is, read the same way everywhere (the artist's studio, their page, the work's page, the saved shows), and
// the player of a video work: a still first; the film itself is asked for only when a visitor taps it or it is the one video in
// view, never for everyone who opens the page. (studio/design/add-work-kinds/CONTRACT.md)
import { t as T } from './i18n/i18n.js';
import { pubUrl } from './space/viewer3d.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// a work the artist filed as flat hangs on a wall, whatever it was before (a 3D model made earlier stays stored, and unused)
export const FLAT_KINDS = ['Painting', 'Drawing', 'Print', 'Photography', 'Video'];
export const isFlat = w => FLAT_KINDS.includes(w.category);
// The kinds a page can be shown by, in the order it starts with. A work the artist filed is what they said; the others are read from the medium.
export const KIND_ORDER = ['Painting', 'Drawing', 'Print', 'Photography', 'Sculpture', 'Video', 'Installation', 'Other'];
const BY_MEDIUM = [['Painting', /oil|acrylic|canvas|paint|gouache|tempera|watercolou?r|pastel|שמן|אקריליק|על בד|גואש|טמפרה|צבעי מים|פסטל/i], ['Sculpture', /ceramic|clay|bronze|sculpt|stone|marble|plaster|wood|steel|resin|קרמיקה|חימר|ברונזה|פיסול|אבן|שיש|גבס|פלדה/i],
  ['Photography', /photo|צילום/i], ['Drawing', /pencil|charcoal|\bink\b|drawing|graphite|marker|עיפרון|פחם|דיו|רישום|גרפיט/i], ['Print', /print|etching|lithograph|screen|woodcut|linocut|הדפס|תחריט|ליתוגרפ/i], ['Video', /\bvideo|וידאו/i], ['Installation', /install|מיצב/i]];
export const kindOf = w => KIND_ORDER.includes(w.category) ? w.category : w.kind === 'object' ? 'Sculpture' : (BY_MEDIUM.find(([, re]) => re.test(w.medium || '')) || ['Other'])[0];
// A sculpture stands in a virtual exhibition only as its 3D model (the owner, 28.12): '' when it may (and for every painting, video...),
// 'making' while the model is being built, 'none' when there is none yet. Reads a work of the studio or a row of the database.
export function needs3d(w) {
  if (isFlat(w) || !(w.kind === 'object' || kindOf(w) === 'Sculpture')) return '';
  const st = w.modelStatus || w.model_status || ''; if ((w.modelPath || w.model_path) && st === 'done') return '';
  return st === 'queued' || st === 'running' ? 'making' : 'none';
}
export const needs3dText = s => s === 'making' ? T('Its 3D is being made') : T('Needs its 3D first');
export const kindTitle = k => ({ Painting: T('Paintings'), Drawing: T('Drawings'), Print: T('Prints'), Photography: T('Photographs'), Sculpture: T('Sculptures'), Video: T('Video', null, 'kind'), Installation: T('Installations'), Other: T('Other', null, 'kind') })[k];
// how the artist shows their works (artists.works_view): by year, or a section for each kind in their own order; anything else reads as by year
export function viewOf(v) {
  const o = v && typeof v === 'object' ? v : {}, mine = (Array.isArray(o.order) ? o.order : []).filter((x, i, a) => KIND_ORDER.includes(x) && a.indexOf(x) === i);
  return { by: o.by === 'kind' ? 'kind' : 'year', order: [...mine, ...KIND_ORDER.filter(x => !mine.includes(x))] };
}
// only the kinds that have works, in that order: [[kind, works], ...]
export const sectionsOf = (works, v) => viewOf(v).order.map(x => [x, works.filter(w => kindOf(w) === x)]).filter(([, l]) => l.length);
// A sculpture's other photos (works.photos), after its main one (works.image): paths in the artist's own folder, each with its small copy beside
// it (<name>-s.jpg). In the studio they are { image, thumb } already. Anything else in there is left out.
export const PHOTOS_MOST = 12;      // (the main one included)
export const photosOf = w => (Array.isArray(w.photos) ? w.photos : []).map(p => typeof p === 'string' ? (/^[\w-]+\/[\w-]+\.jpe?g$/i.test(p) ? { image: pubUrl(p), thumb: pubUrl(p.replace(/(\.jpe?g)$/i, '-s$1')) } : null)
  : p && typeof p.image === 'string' ? { image: p.image, thumb: p.thumb || p.image } : null).filter(Boolean).slice(0, PHOTOS_MOST - 1);
// The newest first, for "Recent works": when the artist added it (works.created_at, `added` here), to the minute, so a work just added leads.
// Works brought in from elsewhere (`source`: a website, Drive, Instagram) came in one pour whose order says nothing: they count as one day,
// and stand by their year, then in the artist's own order; so do works added in the same minute.
const when = w => { const t = Date.parse(w.added || w.createdAt || ''); return !t ? 0 : w.source ? t - t % 864e5 : t - t % 6e4; };
export const newestFirst = l => l.map((w, i) => [w, when(w), w.i ?? i]).sort((a, b) => b[1] - a[1] || (parseInt(b[0].year) || 0) - (parseInt(a[0].year) || 0) || a[2] - b[2]).map(([w]) => w);
export const clock = s => { s = Math.max(0, Math.round(+s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// the link to the whole work (Vimeo, YouTube, the artist's site): https only, a real host, no name or password inside it.
// Read again every time it is shown: what stands in the database is never trusted to be a safe address.
export function safeLink(s) {
  let t = String(s || '').trim(); if (!t || t.length > 500 || /\s/.test(t)) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = 'https://' + t;
  let u; try { u = new URL(t); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || !/^([a-z0-9-]+\.)+[a-z][a-z0-9-]*$/i.test(u.hostname) || /\.(local|internal|localhost)$/i.test(u.hostname)) return null;
  return { href: u.href, host: u.hostname.replace(/^www\./, '') };
}
// a work's video as the page and the room read it (full addresses), or null. No `src`: a still, with a link to the whole work.
export function videoOf(w) {
  const v = w && w.category === 'Video' && w.video; if (!v || typeof v !== 'object') return null;
  const link = safeLink(v.link); if (!v.src && !link && !v.waiting) return null;
  return { src: pubUrl(v.src || ''), poster: pubUrl(v.poster || '') || w.image || '', w: +v.w || 16, h: +v.h || 9, seconds: +v.seconds || 0, sound: v.sound !== false, bytes: +v.bytes || 0, ...(link ? { link: link.href } : {}), ...(v.waiting ? { waiting: true } : {}) };
}

const I = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const PLAY = '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l10.6-6.8a.8.8 0 0 0 0-1.4L9.2 4.5a.8.8 0 0 0-1.2.7z"/></svg>';
const MUTED = I('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5"/>'), LOUD = I('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>');
const OUT = '<svg class="vp-out" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5H3.5v9h9V10M9.5 3h3.5v3.5M12.8 3.2 7.5 8.5"/></svg>';
export const fullLink = (link, cls = 'vp-full') => { const l = safeLink(link); return l ? `<a class="${cls}" href="${esc(l.href)}" target="_blank" rel="noopener noreferrer"><span>${T('Watch the full work')}</span> <bdi>${esc(l.host)}</bdi>${OUT}</a>` : ''; };
export const videoMark = s => `<i class="mk" dir="ltr"><svg viewBox="0 0 8 10" width="6" height="8" fill="currentColor" aria-hidden="true"><path d="M0 0l8 5-8 5z"/></svg>${s ? `<span>${clock(s)}</span>` : ''}</i>`;      // (on a list's small picture)
export function playerHtml(w) {
  const v = w.video; if (!v) return '';
  return `<div class="vp" data-vp style="--ar:${v.w / v.h}" data-src="${esc(v.src)}" data-sound="${v.sound ? 1 : ''}" data-link="${esc(v.link || '')}" data-title="${esc(w.title || '')}">
    <div class="vp-box"><img src="${esc(v.poster || w.image)}" alt="${esc(w.title || '')}" loading="lazy" decoding="async">
      ${v.src ? `<button type="button" class="vp-tap" aria-label="${T('Play {title}', { title: esc(w.title || T('Untitled')) })}"><i>${PLAY}</i></button>${v.seconds ? `<span class="vp-len">${clock(v.seconds)}</span>` : ''}<button type="button" class="vp-snd" aria-pressed="false" aria-label="${T('Sound')}" hidden>${MUTED}</button>` : ''}</div>
    ${v.waiting && !v.src ? `<p class="vp-wait">${T('The video appears within half an hour.')}</p>` : ''}${fullLink(v.link)}</div>`;
}

let now = null, io = null; const seen = new Map();
function stop(vp, free) {
  const v = vp.__v; if (!v) return;
  v.pause(); vp.classList.remove('on'); if (now === vp) now = null;
  if (free) { v.removeAttribute('src'); v.load(); v.remove(); vp.__v = null; const s = vp.querySelector('.vp-snd'); if (s) s.hidden = true; }
}
function play(vp) {
  if (now && now !== vp) stop(now, true);
  now = vp; const box = vp.querySelector('.vp-box'), end = box.querySelector('.vp-end'); if (end) end.remove();
  let v = vp.__v;
  if (!v) {
    v = vp.__v = document.createElement('video'); v.muted = true; v.defaultMuted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.loop = !vp.dataset.link; v.preload = 'auto'; v.tabIndex = -1;
    v.src = vp.dataset.src; box.insertBefore(v, box.querySelector('.vp-tap'));
    const snd = vp.querySelector('.vp-snd');
    v.onplaying = () => { vp.classList.remove('load'); vp.classList.add('on'); if (vp.dataset.sound) snd.hidden = false; };
    v.onerror = () => { if (!vp.__v) return; vp.classList.remove('load'); stop(vp, true); if (!vp.querySelector('.vp-wait')) box.insertAdjacentHTML('afterend', `<p class="vp-wait" role="status">${T('The video didn’t play. Here is a still from it.')}</p>`); };
    // (with a link to the whole work the video ends, and says where the rest is; without one it goes round)
    v.onended = () => { vp.classList.remove('on'); if (!box.querySelector('.vp-end')) { box.insertAdjacentHTML('beforeend', `<div class="vp-end">${fullLink(vp.dataset.link, 'btn f')}<button type="button" class="vp-again">${T('Play again')}</button></div>`); box.querySelector('.vp-again').onclick = () => { v.currentTime = 0; play(vp); }; } };
  }
  vp.classList.add('load'); v.play().catch(() => { vp.classList.remove('load', 'on'); });
}
// nothing starts by itself: a video plays when it is tapped, stops when it leaves the screen, and lets go of its file when it is far
function look() { for (const [e, r] of seen) { if (!e.isConnected) { stop(e, true); seen.delete(e); } else if (e.__v && r < 0.2) stop(e, r === 0); } }
export function mountPlayers(root) {
  const all = [...root.querySelectorAll('[data-vp]')].filter(e => !e.__wired);
  if (now && !now.isConnected) stop(now, true);
  if (!all.length) return;
  if (!io) {
    io = new IntersectionObserver(es => { for (const e of es) seen.set(e.target, e.isIntersecting ? e.intersectionRatio : 0); look(); }, { threshold: [0, 0.2, 0.6, 0.9] });
    document.addEventListener('visibilitychange', () => { if (document.hidden && now) stop(now); });
  }
  for (const vp of all) {
    vp.__wired = true; io.observe(vp.querySelector('.vp-box').parentElement);
    const tap = vp.querySelector('.vp-tap'), snd = vp.querySelector('.vp-snd'); if (!tap) continue;
    tap.onclick = () => { if (vp.classList.contains('on')) stop(vp); else play(vp); };
    snd.onclick = () => { const v = vp.__v; if (!v) return; v.muted = !v.muted; snd.setAttribute('aria-pressed', !v.muted); snd.innerHTML = v.muted ? MUTED : LOUD; if (v.paused) play(vp); };
  }
}
