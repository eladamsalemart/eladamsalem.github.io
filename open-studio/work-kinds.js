// What kind of work it is, read the same way everywhere (the artist's studio, their page, the work's page, the saved shows), and
// the player of a video work: a still first; the film itself is asked for only when a visitor taps it or it is the one video in
// view, never for everyone who opens the page. (studio/design/add-work-kinds/CONTRACT.md)
import { t as T } from './i18n/i18n.js';
import { pubUrl } from './space/viewer3d.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// a work the artist filed as flat hangs on a wall, whatever it was before (a 3D model made earlier stays stored, and unused)
export const FLAT_KINDS = ['Painting', 'Drawing', 'Print', 'Photography', 'Video'];
export const isFlat = w => FLAT_KINDS.includes(w.category);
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
export function playerHtml(w) {
  const v = w.video; if (!v) return '';
  return `<div class="vp" data-vp style="--ar:${v.w / v.h}" data-src="${esc(v.src)}" data-sound="${v.sound ? 1 : ''}" data-link="${esc(v.link || '')}" data-title="${esc(w.title || '')}">
    <div class="vp-box"><img src="${esc(v.poster || w.image)}" alt="${esc(w.title || '')}" loading="lazy" decoding="async">
      ${v.src ? `<button type="button" class="vp-tap" aria-label="${T('Play {title}', { title: esc(w.title || T('Untitled')) })}"><i>${PLAY}</i></button>${v.seconds ? `<span class="vp-len">${clock(v.seconds)}</span>` : ''}<button type="button" class="vp-snd" aria-pressed="false" aria-label="${T('Sound')}" hidden>${MUTED}</button>` : ''}</div>
    ${v.waiting && !v.src ? `<p class="vp-wait">${T('The video is on its way. It plays here soon.')}</p>` : ''}${fullLink(v.link)}</div>`;
}

let now = null, io = null; const seen = new Map();
const calm = () => { const c = navigator.connection || {}; return matchMedia('(prefers-reduced-motion:reduce)').matches || c.saveData || /2g|3g/.test(c.effectiveType || ''); };
function stop(vp, free) {
  const v = vp.__v; clearTimeout(vp.__t); if (!v) return;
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
    v.onerror = () => { if (!vp.__v) return; vp.classList.remove('load'); stop(vp, true); vp.__off = true; if (!vp.querySelector('.vp-wait')) box.insertAdjacentHTML('afterend', `<p class="vp-wait" role="status">${T('The video didn’t play. Here is a still from it.')}</p>`); };
    // (with a link to the whole work the video ends, and says where the rest is; without one it goes round)
    v.onended = () => { vp.classList.remove('on'); vp.__off = true; if (!box.querySelector('.vp-end')) { box.insertAdjacentHTML('beforeend', `<div class="vp-end">${fullLink(vp.dataset.link, 'btn f')}<button type="button" class="vp-again">${T('Play again')}</button></div>`); box.querySelector('.vp-again').onclick = () => { vp.__off = false; v.currentTime = 0; play(vp); }; } };
  }
  vp.classList.add('load'); v.play().catch(() => { vp.classList.remove('load', 'on'); });
}
// one video alone in view starts by itself, silent; two at once wait for a tap
function look() {
  const inView = [...seen].filter(([e, r]) => e.isConnected && r >= 0.6).map(([e]) => e);
  for (const [e, r] of seen) { if (!e.isConnected) { stop(e, true); seen.delete(e); } else if (e.__v && r < 0.2) stop(e, r === 0); if (e !== inView[0] || inView.length !== 1) clearTimeout(e.__t); }
  const one = inView.length === 1 ? inView[0] : null;
  if (one && one.dataset.src && !one.__off && now !== one && !calm()) { clearTimeout(one.__t); one.__t = setTimeout(() => { if (one.isConnected && (seen.get(one) || 0) >= 0.6) play(one); }, 600); }
}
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
    tap.onclick = () => { if (vp.classList.contains('on')) { vp.__off = true; stop(vp); } else { vp.__off = false; play(vp); } };
    snd.onclick = () => { const v = vp.__v; if (!v) return; v.muted = !v.muted; snd.setAttribute('aria-pressed', !v.muted); snd.innerHTML = v.muted ? MUTED : LOUD; if (v.paused) play(vp); };
  }
}
