// The first-run tour, direction C (owner's pick, 10.12): "Three stops, then the app hands over".
// Part 1 is three stops on Home under a paper veil with a window cut out (the sky's chain, the museum's gate, MY OPEN STUDIO),
// then the veil lifts off the tab bar and a pencil dot waits on Artists and on Map. Part 2 is in place, finished by doing: a ring on
// the first name, on the locate arrow, on Follow. "Show me around" on the account page walks all six in one go.
// Design source and the motion spec: studio/design/app-tour/c/ (NOTES.md, index.html). Loaded by app.js only when a tour is due.
//
// What it keeps (this phone: localStorage os-tour; the account: profiles.onboarding through auth.js markSeen):
//   start (the role chosen at sign-up, until part 1 ends), flags tour / tour-artists / tour-map / tour-follow, dots (a tab opened).
import { t as T } from './i18n/i18n.js';      // (English is the key; Hebrew from i18n/he.js)
const LS = 'os-tour', FLAGS = ['tour', 'tour-artists', 'tour-map', 'tour-follow'];
const $ = (s, r = document) => r.querySelector(s);
const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(r => setTimeout(r, RM() ? Math.min(ms, 60) : ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const SVGNS = 'http://www.w3.org/2000/svg';
const sv = (tag, attrs = {}, parent) => { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.append(e); return e; };
const rectOf = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; };
const union = rs => { const l = Math.min(...rs.map(r => r[0])), t = Math.min(...rs.map(r => r[1])), r = Math.max(...rs.map(x => x[0] + x[2])), b = Math.max(...rs.map(x => x[1] + x[3])); return [l, t, r - l, b - t]; };
const grow = (r, a, b = a) => [r[0] - b, r[1] - a, r[2] + 2 * b, r[3] + 2 * a];

// ---------- what is kept ----------
const st = () => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch { return {}; } };
const put = o => { try { localStorage.setItem(LS, JSON.stringify(o)); } catch {} };
let ctx = null;
const flag = k => !!(st()[k] || (ctx && ctx.me() && ctx.me()[k]));
function setFlag(k) {
  const o = st(); o[k] = true; put(o);
  import('./auth.js').then(m => m.markSeen && m.markSeen(k)).catch(() => {});
}
const dotOff = k => { const o = st(); o.dotOff = { ...(o.dotOff || {}), [k]: true }; put(o); syncDots(); };

// ---------- the tour's state ----------
const S = { mode: null, i: 0, walk: [], busy: {}, lock: false, path: 'lover', tip: null };
let ov = null, cut, shield, pen, tl, note, W = 390, H = 844;

const CSS = `<style id="tourCss">
.tour{position:fixed;inset:0;z-index:60;pointer-events:none;touch-action:none}
.tv-v{position:absolute;inset:0;background:var(--tour-veil,rgba(239,233,221,.84));opacity:0;transition:opacity .3s cubic-bezier(.23,1,.32,1);pointer-events:none}
.tv-v.on{opacity:1}
.tv-cut{position:absolute;border-radius:14px;pointer-events:none}
.tv-cut.lit{pointer-events:auto;cursor:pointer}
.tv-shield{position:absolute;inset:0;pointer-events:none;touch-action:none}
.tour.veiled .tv-shield{pointer-events:auto}
.tv-pen{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.tv-pen path{fill:none;stroke:var(--tour-pencil,#5F6499);stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.tv-ring{position:absolute;overflow:visible;pointer-events:none;transform-origin:50% 50%}
.tv-ring path{fill:none;stroke:var(--tour-pencil,#5F6499);stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.tv-ring.breathe{will-change:opacity,transform;animation:tvBreathe 2.4s ease-in-out infinite}   /* (an element of its own: the compositor runs it, the page does nothing per frame) */
@keyframes tvBreathe{50%{opacity:.55;transform:scale(1.012)}}
.tl{position:absolute;left:max(16px,calc(50% - 199px));width:min(calc(100% - 32px),398px);background:var(--paper,#F6F1E7);color:var(--ink,#1B1A17);border:1px solid var(--line,#CFC7B6);padding:16px 18px 10px;pointer-events:auto;opacity:0;transform:translateY(8px);box-shadow:0 18px 40px -24px rgba(38,42,79,.35);touch-action:manipulation}
.tl.tip{box-shadow:0 0 0 16px var(--tour-wash,rgba(239,233,221,.9)),0 18px 40px -24px rgba(38,42,79,.35)}
.tl.in{opacity:1;transform:none;transition:opacity .22s cubic-bezier(.23,1,.32,1),transform .22s cubic-bezier(.23,1,.32,1)}
.tl.out{opacity:0;transform:none;transition:opacity .14s cubic-bezier(.23,1,.32,1)}
.tl .n{display:block;font:11px/1 var(--mono,ui-monospace,Menlo,monospace);letter-spacing:.12em;text-transform:uppercase;color:var(--muted,#5E594F);font-variant-numeric:tabular-nums}
.tl h2{font:500 22px/1.12 var(--serif,serif);letter-spacing:-.01em;margin:8px 0 6px;text-wrap:balance}
.tl p{margin:0;font-size:15px;line-height:1.45}
.tl p+p{margin-top:8px}
.tl .w{color:var(--muted,#5E594F);transition:color .2s cubic-bezier(.23,1,.32,1)}
.tl .w.lit{color:var(--ink,#1B1A17)}
.tl .yours{font:italic 400 17px/1.3 var(--serif,serif)}
.tl .tr{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:8px}
.tl .tr.end{justify-content:flex-end}
.tl .lk{min-height:44px;min-width:44px;padding:0 10px;margin-left:-10px;display:inline-flex;align-items:center;justify-content:center;border:0;background:none;font:400 14px var(--sans,sans-serif);color:var(--muted,#5E594F);text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.tl .pill{min-height:44px;min-width:44px;padding:0 20px;border:0;border-radius:99px;display:inline-flex;align-items:center;justify-content:center;font:600 14px var(--sans,sans-serif);background:var(--ink,#1B1A17);color:var(--wall,#EFE9DD);cursor:pointer;transition:transform .12s cubic-bezier(.23,1,.32,1)}
.tl .pill.g{background:transparent;color:var(--ink,#1B1A17);border:1.5px solid var(--line,#CFC7B6)}
.tl .pill:active,.tl .lk:active{transform:scale(.97)}
.tl .lh{font:21px/1 'Waiting for the Sunrise',cursive;color:var(--hs-hand,#4C5290)}
:root[lang=he] .tl .lh{font:19px/1 'Waiting for the Sunrise','Gveret Levin',cursive;color:#1B1A17}
.tv-note{position:fixed;left:20px;right:20px;top:calc(76px + env(safe-area-inset-top,0px));z-index:61;max-width:390px;margin:0 auto;background:var(--paper,#F6F1E7);color:var(--ink,#1B1A17);border:1px solid var(--line,#CFC7B6);padding:12px 16px;font-size:14px;line-height:1.4;opacity:0;transform:translateY(8px);pointer-events:none;transition:opacity .18s cubic-bezier(.23,1,.32,1),transform .18s cubic-bezier(.23,1,.32,1)}
.tv-note.in{opacity:1;transform:none;transition-duration:.22s}
.tabs a{position:relative}
.tdot{position:absolute;left:calc(50% + 7px);top:7px;width:9px;height:9px;border-radius:50%;border:1.6px solid var(--tour-pencil,#5F6499);background:var(--paper,#F6F1E7);pointer-events:none;transform:scale(.4);opacity:0;transition:transform .22s cubic-bezier(.23,1,.32,1),opacity .22s cubic-bezier(.23,1,.32,1)}
.tdot.on{transform:none;opacity:1;animation:tvBreathe 2.4s ease-in-out infinite}
body.tour-on .tdot{opacity:0;animation:none}
.tv-tick{position:absolute;right:-6px;top:-14px;width:26px;height:26px;overflow:visible;pointer-events:none}
#app .btn[data-follow]{position:relative}
.tv-tick path,.hs .star .tv-pr path{fill:none;stroke:var(--tour-pencil,#5F6499);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.hs .star.tour-away{opacity:0!important;pointer-events:none;transition:filter .4s ease,opacity .4s ease}
.hs .star.tour-gone{display:none!important}
.hs .star .lab small{transition:none}
body.tour-on .hs .star .lab{margin-top:8px}   /* (clear of the pencil ring round the picture) */
body.tour-on .hs .star .lab small{display:none}   /* the tour names the stars; the second line would only crowd them */
.hs .star.tc-wide .lab{width:200px;max-width:200px}
.hs canvas.sky-g{transition:opacity .4s ease}.hs canvas.sky-g.tour-hide{opacity:0}
.hs .star .tv-pr{left:0;top:0;width:var(--pr,70px);height:var(--pr,70px);transform:translate(-50%,-50%);overflow:visible;pointer-events:none}
.hs .star .tv-pr path{stroke-width:1.2}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .tour{--tour-veil:rgba(23,22,19,.8);--tour-pencil:#9DA2D6;--tour-wash:rgba(23,22,19,.9)}:root:not([data-theme="light"]) .tdot,:root:not([data-theme="light"]) .tv-tick{--tour-pencil:#9DA2D6}}
@media (prefers-reduced-motion:reduce){.tv-cut{transition:none}.tl.in{transition:opacity .15s linear}.tl{transform:none}.tdot.on,.tv-ring.breathe{animation:none}}
</style>`;

function build() {
  if (ov) return;
  document.head.insertAdjacentHTML('beforeend', CSS);
  document.body.insertAdjacentHTML('beforeend', `<div class="tour" id="tour"><div class="tv-cut"></div><div class="tv-shield"></div><svg class="tv-pen" aria-hidden="true"></svg><div class="tl" role="group" aria-label="${T('Tour')}" hidden></div></div><div class="tv-note" role="status"></div>`);
  ov = $('#tour'); cut = $('.tv-cut', ov); shield = $('.tv-shield', ov); pen = $('.tv-pen', ov); tl = $('.tl', ov); note = $('.tv-note');
  tl.addEventListener('click', e => {
    const a = e.target.closest('[data-a]'); if (!a) return;
    const k = a.dataset.a;
    if (k === 'next') next();
    else if (k === 'skip') endTour(true);
    else if (k === 'end') endTour(false);
    else if (k === 'studio') endTour(false).then(() => ctx.go('#/studio'));
    else if (k === 'got') doneMark(a.dataset.m, false);
    else if (k === 'nomore') { for (const f of FLAGS) setFlag(f); doneMark(a.dataset.m, true); }
  });
  cut.addEventListener('click', () => { if (S.mode === 'first' || S.mode === 'replay') next(); });
  const size = () => { W = innerWidth; H = innerHeight; };
  size(); addEventListener('resize', size);
}

// ---------- the dots on the tab bar ----------
function syncDots() {
  const o = st(), on = { artists: flag('tour') && !flag('tour-artists') && !o.dotOff?.artists, map: flag('tour') && !flag('tour-map') && !o.dotOff?.map };
  for (const k in on) {
    const a = $(`.tabs a[data-tab=${k}]`); if (!a) continue;
    let d = $('.tdot', a); if (!d) { d = document.createElement('i'); d.className = 'tdot'; d.setAttribute('aria-hidden', 'true'); a.append(d); }
    requestAnimationFrame(() => d.classList.toggle('on', on[k]));
  }
}

// ---------- the pencil ----------
function drawPath(p, ms, delay = 0, ease = 'cubic-bezier(0.23, 1, 0.32, 1)') {
  const L = p.getTotalLength(); p.style.strokeDasharray = L;
  if (RM()) { p.style.strokeDashoffset = 0; return p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, delay, fill: 'backwards' }).finished.catch(() => {}); }
  p.style.strokeDashoffset = L;
  const a = p.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: ms, delay, easing: ease, fill: 'forwards' });
  return a.finished.then(() => { p.style.strokeDashoffset = 0; a.cancel(); }).catch(() => {});
}
const clearPen = () => { if (pen) pen.innerHTML = ''; if (ov) ov.querySelectorAll('.tv-ring').forEach(e => e.remove()); };
// A ring that never touches what it marks: a rounded rectangle laid OUTSIDE the target by `pad` on every side, its corners
// concentric with the target's own, or small enough (<= 11) that a square corner keeps >= 8 pt. The hand goes round 1.06 times.
function ringPath(r, o = {}) {
  const pad = o.pad || [9, 9, 9, 9];
  const x0 = r[0] - pad[3], y0 = r[1] - pad[0], x1 = r[0] + r[2] + pad[1], y1 = r[1] + r[3] + pad[2];
  const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const rad = (o.rad || [11, 11, 11, 11]).map(v => Math.min(v, w / 2, h / 2));
  const pts = [], arc = (ax, ay, R, a0, a1) => { for (let k = 0; k <= 10; k++) { const t = a0 + (a1 - a0) * k / 10; pts.push([ax + Math.cos(t) * R, ay + Math.sin(t) * R]); } };
  const PI = Math.PI;
  arc(x0 + rad[0], y0 + rad[0], rad[0], PI, 1.5 * PI); arc(x1 - rad[1], y0 + rad[1], rad[1], 1.5 * PI, 2 * PI);
  arc(x1 - rad[2], y1 - rad[2], rad[2], 0, .5 * PI); arc(x0 + rad[3], y1 - rad[3], rad[3], .5 * PI, PI);
  pts.push(pts[0]);
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = cum[cum.length - 1], at = u => { u = ((u % 1) + 1) % 1 * L; let i = 1; while (cum[i] < u) i++; const t = (u - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]; };
  const start = o.start ?? .62, N = 120; let d = '';
  for (let k = 0; k <= N; k++) {
    const u = k / N * 1.06, [px, py] = at(start + u), out = u > 1 ? (u - 1) / .06 * 3 : 0, wob = Math.sin(k * .7) * .35;
    const nx = px - cx, ny = py - cy, nl = Math.hypot(nx, ny) || 1;
    d += `${k ? 'L' : 'M'}${(px + nx / nl * (out + wob)).toFixed(1)} ${(py + ny / nl * (out + wob)).toFixed(1)}`;
  }
  return { d, box: [x0 - 4, y0 - 4, w + 8, h + 8] };
}
function ring(target, o = {}) {
  // the ring stays 14 pt inside the screen: its gap to the target tightens (to 2 pt) before it would cross, and a target as wide as the screen is drawn narrower
  const EDGE = 14, pad = (o.pad || [9, 9, 9, 9]).slice();
  let [x, y, w, h] = target;
  const room = [y - EDGE, W - EDGE - (x + w), H - EDGE - (y + h), x - EDGE];
  for (let i = 0; i < 4; i++) pad[i] = clamp(room[i], 2, pad[i]);
  const l = Math.max(x, EDGE + pad[3]), r = Math.min(x + w, W - EDGE - pad[1]), t = Math.max(y, EDGE + pad[0]), b = Math.min(y + h, H - EDGE - pad[2]);
  o = { ...o, pad };
  const { d, box } = ringPath([l, t, Math.max(r - l, 8), Math.max(b - t, 8)], o);
  const svg = sv('svg', { class: 'tv-ring', viewBox: box.join(' '), 'aria-hidden': 'true' }); ov.append(svg);
  Object.assign(svg.style, { left: box[0] + 'px', top: box[1] + 'px', width: box[2] + 'px', height: box[3] + 'px' });
  const p = sv('path', { d }, svg);
  return drawPath(p, 500).then(() => { if (!RM()) svg.classList.add('breathe'); return box; });
}
// ---------- the wall label: full width, right under what it explains, above it when there is no room ----------
function label(html, place) {
  tl.className = 'tl' + (place.tip ? ' tip' : ''); tl.innerHTML = html; tl.hidden = false;
  const h = tl.offsetHeight; let top;
  if (place.top != null) top = typeof place.top === 'function' ? place.top(h) : place.top;
  else { const [, y, , rh] = place.near, below = y + rh + 12, limit = place.limit ?? H - 8; top = below + h <= limit ? below : Math.max(16, y - 12 - h); }
  tl.style.top = Math.round(top) + 'px';
  tl.getBoundingClientRect();
  requestAnimationFrame(() => tl.classList.add('in'));
  return { top, h };
}
async function unlabel() { if (!tl || tl.hidden) return; tl.classList.remove('in'); tl.classList.add('out'); await wait(140); tl.hidden = true; }

// ---------- the veil; the shield takes every tap except those in the cut-out ----------
// A veil is a full-screen layer with a window cut out of it (clip-path, painted once); moving to the next stop fades a new layer in over the
// old one. Nothing is resized or moved frame by frame, so the page and the sky keep their frame rate.
const roundRect = (x, y, w, h, r) => { r = Math.min(r, w / 2, h / 2); return `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`; };
let veilEl = null;
function cutTo(r, rad = 14) {                       // r: [x, y, w, h], or null for a veil with no window (while the page moves)
  const layer = document.createElement('div'); layer.className = 'tv-v';
  const open = r && r[2] > 0 && r[3] > 0;
  const hole = open ? roundRect(r[0], r[1], r[2], r[3], rad) : '';
  layer.style.clipPath = open ? `path(evenodd, 'M0 0H${W}V${H}H0Z${hole}')` : 'none';
  ov.insertBefore(layer, cut);
  const old = veilEl; veilEl = layer;
  layer.getBoundingClientRect(); requestAnimationFrame(() => layer.classList.add('on'));
  if (old) { old.classList.remove('on'); setTimeout(() => old.remove(), 420); }
  if (open) Object.assign(cut.style, { left: r[0] + 'px', top: r[1] + 'px', width: r[2] + 'px', height: r[3] + 'px', borderRadius: rad + 'px' });
  else Object.assign(cut.style, { width: '0px', height: '0px' });
  shield.style.clipPath = open ? `path(evenodd, 'M0 0H${W}V${H}H0Z${hole}')` : 'none';
}
function veilOn() { ov.classList.add('veiled'); document.body.classList.add('tour-on'); }
async function veilOff() { ov.classList.remove('veiled'); cut.classList.remove('lit'); if (veilEl) { veilEl.classList.remove('on'); const v = veilEl; veilEl = null; setTimeout(() => v.remove(), 420); } await wait(260); document.body.classList.remove('tour-on'); }
const jump = y => window.scrollTo({ top: y, left: 0, behavior: 'instant' });   // (the page may scroll smoothly by itself: the tour sets each frame)
async function scrollTo(y) {
  y = Math.round(clamp(y, 0, document.documentElement.scrollHeight - innerHeight));
  if (Math.abs(y - scrollY) < 2) return;
  window.scrollTo({ top: y, left: 0, behavior: RM() ? 'instant' : 'smooth' });
  const t0 = performance.now();                       // wait until it has really arrived (a busy phone starts the glide late); then make sure
  while (Math.abs(scrollY - y) >= 1 && performance.now() - t0 < 2500) await new Promise(r => setTimeout(r, 40));
  if (Math.abs(scrollY - y) >= 1) jump(y);
  await new Promise(r => setTimeout(r, 60));
}
async function waitFor(fn, ms = 2500) {
  const t0 = performance.now();
  for (;;) { let v = null; try { v = fn(); } catch {} if (v) return v; if (performance.now() - t0 > ms) return null; await new Promise(r => setTimeout(r, 80)); }
}
// the first name worth tapping: someone you don't follow yet (a new visitor follows a few to start with, and they come first in the list)
const firstRow = () => { const rows = [...document.querySelectorAll('#app .artist-row')], fol = ctx.following(); return rows.find(r => !fol.includes(r.getAttribute('href').split('/')[2])) || rows[0] || null; };
const home = h => /^#?\/?$/.test(h || '');

// ---------- the stops ----------
const SKYWORDS = [[T('Artists', null, 'sky'), ','], [T('their shows'), ','], [T('the places that hang them'), ','], [T('the works'), '.']];
const skyBody = () => '<p>' + SKYWORDS.map(([t, p], i) => t.split(' ').map((w, j, a) => `<span class="w" data-w="${i}">${w}${j === a.length - 1 ? p : ''}</span>`).join(' ')).join(' ') + `</p><p>${T('Tap a face for its card. Home remembers what you open; pinch out to meet someone new.')}</p>`;
const STOPS = {
  sky: { route: '#/', title: T('Everything here is connected'), body: skyBody },
  museum: { route: '#/', find: () => $('#hsMuseum .mu-gate'), box: () => $('#hsMuseum .mu-in') || $('#hsMuseum'), ring: { pad: [10, 9, 10, 9], rad: [128, 128, 23, 23], start: .5 },
    title: T('The Museum'), body: () => `<p>${T('Real and virtual exhibitions in one building, and halls on the history of art. Tap Walk in, any time, to step inside.')}</p>` },
  studios: { route: '#/', find: () => $('.hs-mos .mos-circ'), box: () => $('.hs-mos'), round: true,
    title: T('Open studios', null, 'tour'), body: () => `<p>${T('Every artist here keeps one: a room they hang themselves and change from time to time. Step in, it’s open.')}</p>`, artist: `<p class="yours">${T('Yours will hang here too.')}</p>` },
  artists: { route: '#/artists', find: firstRow, title: T('The artists'), body: () => `<p>${T('Everyone showing on Open Studio. Tap a name for their work and their shows.')}</p>`, ring: { pad: [9, 9, 9, 9] } },
  map: { route: '#/map', find: () => $('#amLocate'), title: T('What’s on, around you'), body: () => `<p>${T('Galleries and museums near you, and what’s on <span class="lh">today</span>. Updated every day. Tap the arrow to see where you are.')}</p>`, ring: { pad: [9, 9, 9, 9], rad: [24, 24, 24, 24] } },
  follow: { route: () => S.followHash, find: () => $('#app [data-follow]'), title: T('Follow someone'), body: () => `<p>${T('Tap Follow. Their new work and shows come to your Home.')}</p>`, ring: { pad: [9, 4, 9, 9] } },
};

export const state = S;
export function init(c) { if (ctx) return; ctx = c; build(); }

// a person arriving on a screen: dots, the tip that belongs to it, or the tour that is due
export async function onRender(hash) {
  if (!ctx) return;
  syncDots();
  if (S.mode === 'handover') await endTour(false);       // a tab was tapped at the hand-over: the tour is over, the tab is open
  else if (S.mode) return;                                // a tour in progress owns the screens it walks through
  const tip = S.tip; await closeTip();
  if (tip && tip.id === 'artists' && /^#\/artist\/[^/]+$/.test(hash)) doneMark('artists', false, true);
  if (home(hash)) {
    let go = null; try { go = sessionStorage.getItem('os-tour-go'); sessionStorage.removeItem('os-tour-go'); } catch {}
    const t = st();
    if (go === 'replay') return startReplay();
    if (t.start && !flag('tour')) return startFirst(t.start);
    if (t.tie) return tieNew(t.tie);
    return;
  }
  if (hash === '#/artists') { dotOff('artists'); if (flag('tour') && !flag('tour-artists')) openTip('artists'); }
  else if (/^#\/(map|places)$/.test(hash)) { dotOff('map'); if (flag('tour') && !flag('tour-map')) openTip('map'); }
  else if (/^#\/artist\/[^/]+$/.test(hash)) { if (flag('tour') && !flag('tour-follow') && !ctx.following().includes(hash.split('/')[2])) openTip('follow'); }
}

async function homeReady() {
  const el = await waitFor(() => $('#app .hs') && ctx.sky() && document.querySelectorAll('#app .hs .star').length >= 3 && $('#hsSky'), 6000);
  await waitFor(() => { const m = $('#hsMuseum'); return m && !m.hidden && $('.mu-gate', m); }, 7000);
  return !!el;
}
async function startFirst(path) {
  if (S.mode) return;
  S.mode = 'booting'; S.path = path === 'artist' ? 'artist' : 'lover';
  const ok = await homeReady();
  if (!ok || !home(location.hash)) { S.mode = null; return; }
  await wait(500);
  if (!home(location.hash)) { S.mode = null; return; }
  begin('first');
}
async function startReplay() {
  if (S.mode) return;
  S.mode = 'booting'; const me = ctx.me(); S.path = me && me.role === 'artist' ? 'artist' : 'lover';
  const ok = await homeReady(); if (!ok) { S.mode = null; return; }
  await wait(300); begin('replay');
}
async function begin(kind) {
  const have = id => id === 'sky' ? !!(ctx.chain && ctx.chain()) : !!STOPS[id].find();
  const full = kind === 'first' ? ['sky', 'museum', 'studios'] : ['sky', 'museum', 'studios', 'artists', 'map', 'follow'];
  S.walk = full.filter(id => id === 'artists' || id === 'map' || id === 'follow' ? true : have(id));
  S.mode = kind; S.i = 0; S.done = false; S.followHash = null; S.hs = $('#app .hs'); watchHome();
  jump(0); veilOn(); cutTo(null);
  { const sk = ctx.sky(); S.base = sk ? { D: sk.goal.D, tx: sk.goal.tx, ty: sk.goal.ty } : null; }
  if (!S.walk.length) return handover();
  await stop();
}

// Home can be drawn again while the tour is on it (fresh data arrives and the page re-renders): the stop in hand is made again on the new page
let homeWatch = null;
function watchHome() {
  if (homeWatch) return;
  homeWatch = new MutationObserver(async () => {
    if (!(S.mode === 'first' || S.mode === 'replay') || !home(location.hash) || !S.hs || S.hs.isConnected || !['sky', 'museum', 'studios'].includes(S.walk[S.i])) return;
    S.hs = null; S.busy = {};
    if (!(await homeReady()) || !(S.mode === 'first' || S.mode === 'replay')) return;
    S.hs = $('#app .hs'); clearPen(); await wait(300); if (S.hs) stop();
  });
  homeWatch.observe($('#app'), { childList: true });
}
async function stop() {
  const id = S.walk[S.i], d = STOPS[id], n = S.walk.length, token = S.busy = {}; S.lock = true;
  clearPen(); await unlabel(); cut.classList.remove('lit');
  const html = () => `<span class="n"><bdi dir="ltr">${S.i + 1} / ${n}</bdi></span><h2>${d.title}</h2>${d.body()}${S.path === 'artist' && d.artist ? d.artist : ''}<div class="tr"><button type="button" class="lk" data-a="skip">${T('Skip')}</button><button type="button" class="pill" data-a="next">${T('Next')}</button></div>`;
  // the screen this stop lives on
  if (id === 'follow' && !S.followHash) S.followHash = ctx.firstUnfollowed();
  const route = typeof d.route === 'function' ? d.route() : d.route;
  if (route && location.hash !== route && !(route === '#/' && home(location.hash))) { location.hash = route; await wait(120); }
  if (S.busy !== token) return;
  if (id === 'sky') return skyStop(token, html);
  const tgt = await waitFor(d.find, 5000);
  if (tgt && id === 'artists') S.followHash = ctx.firstUnfollowed(tgt);
  if (!tgt) {                                              // never ring an empty box: this stop is skipped, the counter shrinks
    S.walk.splice(S.i, 1); if (S.i >= S.walk.length) return finishWalk(); return stop();
  }
  if (S.busy !== token) return;
  if (home(location.hash) && d.box) {
    const boxEl = d.box(), r0 = rectOf(boxEl), T = clamp(H - 12 - 18 - 205 - (r0[3] + 16), 16, 84);
    const want = clamp(scrollY + r0[1] - 8 - T, 0, document.documentElement.scrollHeight - innerHeight);
    cutTo(null); await scrollTo(want); if (S.busy !== token) return;
    cutTo(grow(rectOf(d.box()), 8), 14); await wait(260);
  } else {
    cutTo(null); await wait(200); if (S.busy !== token) return;
    const r = rectOf(d.find() || tgt); cutTo(grow(r, 10), 14); await wait(260);
  }
  if (S.busy !== token) return;
  cut.classList.add('lit');
  const tr = rectOf(tgt), o = { ...(d.ring || {}) };
  if (d.round) { const R = tr[2] / 2 + 10; o.pad = [10, 10, 10, 10]; o.rad = [R, R, R, R]; }
  const rb = await ring(tr, o);
  if (S.busy !== token) return;
  const cb = rectOf(cut);
  label(html(), { near: [rb[0], Math.min(rb[1], cb[1]), rb[2], Math.max(rb[1] + rb[3], cb[1] + cb[3]) - Math.min(rb[1], cb[1])], limit: H - 12 });
  S.lock = false;
}

// stop 1: the real sky. The chain (artist, show, place, work) is made of the sky's own stars; the pencil draws between them.
let chainRun = null;
async function skyStop(token, html) {
  const ch = ctx.chain(), sky = ctx.sky();
  if (!ch || !sky) { S.walk.splice(S.i, 1); return S.walk.length ? stop() : finishWalk(); }
  if (ch.add.length) sky.add(ch.add);
  const ids = ch.ids; chainRun = { ids, paths: [], away: [] };
  jump(0);
  if (ids.some(i => !sky.by[i])) { S.walk.splice(S.i, 1); return S.walk.length ? stop() : finishWalk(); }
  const stars = ids.map(i => sky.by[i]), need = Math.max(...stars.map(s => s.z));
  // the camera: the chain fills the band between the brand bar and the label under it
  const hero = $('#app .hs-hero'), hh = hero.getBoundingClientRect().height, sw = $('#hsSky').clientWidth;
  const top = 60, bottom = H - 61 - 12 - 215 - 20, bandH = Math.max(150, bottom - top), Yc = top + bandH / 2;
  const xs = stars.map(s => s.x), ys = stars.map(s => s.y), spanX = Math.max(...xs) - Math.min(...xs), spanY = Math.max(...ys) - Math.min(...ys);
  const k = Math.min((sw - 215) / Math.max(spanX, 1), (bandH - 120) / Math.max(spanY, 1), 1.5);
  const D = clamp(560 * (sw / 390) / k - need, 300, 1000);
  const kk = 560 / (D + need) * (sw / 390), cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  sky.goal.D = D; sky.goal.tx = cx; sky.goal.ty = cy - (Yc - hh * 0.5) / kk; sky.zoom(1);
  await waitFor(() => Math.abs(sky.cam.D - sky.goal.D) < .6 && Math.abs(sky.cam.tx - sky.goal.tx) < .4 && Math.abs(sky.cam.ty - sky.goal.ty) < .4, 4000);
  await wait(120);
  try { await document.fonts.ready; } catch {}
  if (S.busy !== token) return;
  // the stars off the chain dim; the ones that would touch the cut-out edge or the chain's pictures leave
  const els = ids.map(i => sky.by[i].el);
  for (const e of els) e.classList.remove('tour-gone', 'tour-away', 'dim');
  // what a star takes up on screen: its picture with its rim and halo, and the glyphs of its words (not the label's 150 pt box)
  const words = e => [...$('.lab', e).children].map(t => { const rg = document.createRange(); rg.selectNodeContents(t); const r = rg.getBoundingClientRect(); return r.width ? [r.left, r.top, r.width, r.height] : null; }).filter(Boolean);
  const reach = (e, named) => union([grow(rectOf($('.sp', e)), 9), ...(named ? words(e) : [])]);
  if (sky.by[ids[2]]) sky.by[ids[2]].el.classList.add('tc-wide');
  for (const e of els) e.classList.add('named');
  $('canvas.sky-g', hero) && $('canvas.sky-g', hero).classList.add('tour-hide');       // the sky's own faint ties wait: only the chain is drawn
  await wait(60);
  const measure = () => grow(union(els.map(e => reach(e, true))), 16, 18);
  let cutBox = measure();
  for (let i = 0; i < 12; i++) {                         // (pictures and names settle for a moment after the camera: measure until two looks agree)
    await new Promise(r => setTimeout(r, 70)); const again = measure();
    const same = again.every((v, k) => Math.abs(v - cutBox[k]) < .5); cutBox = again; if (same) break;
  }
  { const l = Math.max(8, cutBox[0]), r = Math.min(W - 8, cutBox[0] + cutBox[2]); cutBox = [l, cutBox[1], r - l, cutBox[3]]; }
  chainRun.box = cutBox;
  for (const s of sky.stars) {
    if (ids.includes(s.id) || s.el.classList.contains('tour-gone')) continue;
    s.el.classList.add('dim');
    const r = reach(s.el, s.el.classList.contains('named')), near = cutBox;
    const hits = r[0] < near[0] + near[2] + 12 && r[0] + r[2] > near[0] - 12 && r[1] < near[1] + near[3] + 12 && r[1] + r[3] > near[1] - 12;
    if (hits) { s.el.classList.add('tour-away'); chainRun.away.push(s.el); }
  }
  cutTo(cutBox, 14); cut.classList.add('lit');
  await wait(320); if (S.busy !== token) return;
  label(html(), { top: cutBox[1] + cutBox[3] + 20 });
  S.lock = false;
  drawChain(token, els);
}
async function drawChain(token, els) {
  const pts = els.map(e => { const r = rectOf($('.sp', e)); return { x: r[0] + r[2] / 2, y: r[1] + r[3] / 2, r: r[2] / 2 }; });
  const light = i => { els[i].classList.add('on'); tl.querySelectorAll(`[data-w="${i}"]`).forEach(w => w.classList.add('lit')); };
  chainRun.paths = [];
  for (let i = 0; i < 3; i++) {
    const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    // a tie leaves and arrives on the side away from the names (they hang under the stars): never from a star's lower side
    const away = (ux, uy) => { if (uy > .2) { uy = .2; const n = Math.hypot(ux, uy); ux /= n; uy /= n; } return [ux, uy]; };
    const [ax, ay] = away(dx / len, dy / len), [bx, by] = away(-dx / len, -dy / len);
    const x1 = a.x + ax * (a.r + 9), y1 = a.y + ay * (a.r + 9), x2 = b.x + bx * (b.r + 9), y2 = b.y + by * (b.r + 9);
    const cl = Math.hypot(x2 - x1, y2 - y1) || 1, bow = (i % 2 ? -1 : 1) * cl * .08;
    const p = sv('path', { d: `M${x1.toFixed(1)} ${y1.toFixed(1)}Q${((x1 + x2) / 2 - (y2 - y1) / cl * bow).toFixed(1)} ${((y1 + y2) / 2 + (x2 - x1) / cl * bow).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`, 'data-t': i }, pen);
    p.style.opacity = 0; chainRun.paths.push(p);
  }
  await wait(400); if (S.busy !== token) return;
  light(0);
  for (let i = 0; i < 3; i++) {
    const p = chainRun.paths[i]; p.style.opacity = 1;
    await drawPath(p, 650, 0, 'cubic-bezier(0.77, 0, 0.175, 1)');
    if (S.busy !== token) return;
    light(i + 1);
    if (i < 2) await wait(200);
  }
}
function finishChain() {
  if (!chainRun) return;
  for (const p of chainRun.paths) { p.getAnimations().forEach(a => a.finish()); p.style.opacity = 1; p.style.strokeDashoffset = 0; }
  const sky = ctx.sky(); chainRun.ids.forEach((id, i) => { if (sky.by[id]) sky.by[id].el.classList.add('on'); tl.querySelectorAll(`[data-w="${i}"]`).forEach(w => w.classList.add('lit')); });
}
// Home as it was: the dimmed stars come back, the tour's own stars go
function resetSky() {
  const sky = ctx && ctx.sky(); if (!sky) return;
  for (const s of sky.stars) { s.el.classList.remove('dim', 'tour-away'); s.lab = null; if (s.chainOnly) s.el.classList.add('tour-gone'); else if (!sky.focus) s.el.classList.remove('on'); }
  if (S.base) { sky.goal.D = S.base.D; sky.goal.tx = S.base.tx; sky.goal.ty = S.base.ty; sky.zoom(1); S.base = null; }
  const cv = $('#app .hs canvas.sky-g'); if (cv) cv.classList.remove('tour-hide');
  chainRun = null;
}

async function next() {
  if (S.lock || !(S.mode === 'first' || S.mode === 'replay')) return;
  if (S.walk[S.i] === 'sky') finishChain();
  if (S.i < S.walk.length - 1) { S.i++; return stop(); }
  return finishWalk();
}
function finishWalk() { return S.mode === 'first' ? handover() : replayEnd(); }

// after stop 3 the veil lifts off the tab bar: the two places with a dot can be tapped right away
async function handover() {
  const token = S.busy = {}; S.mode = 'handover'; S.lock = true;
  setFlag('tour'); { const o = st(); delete o.start; put(o); }
  clearPen(); await unlabel(); cut.classList.remove('lit');
  if (!home(location.hash)) { location.hash = '#/'; await wait(300); }
  const tabs = $('.tabs'); cutTo(null); await scrollTo(0); resetSky();
  cutTo(rectOf(tabs), 0); await wait(200);
  if (S.busy !== token) return;
  document.body.classList.remove('tour-on'); syncDots();
  const btns = S.path === 'artist'
    ? `<div class="tr"><button type="button" class="lk" data-a="end">${T('Look around')}</button><button type="button" class="pill" data-a="studio">${T('Open my studio')}</button></div>`
    : `<div class="tr end"><button type="button" class="pill" data-a="end">${T('Look around')}</button></div>`;
  const tr = rectOf(tabs);
  const L = label(`<h2>${T('Two more, when you want them')}</h2><p>${T('The artists, and the map of what’s on. A dot shows where. Follow anyone you like from their page.')}</p>${btns}`, { top: h => tr[1] - 16 - h });
  void L;
  S.lock = false;
}
async function replayEnd() {
  const token = S.busy = {}; S.mode = 'end';
  clearPen(); await unlabel(); cut.classList.remove('lit'); cutTo(null);
  if (!home(location.hash)) { location.hash = '#/'; await wait(300); }
  jump(0); resetSky();
  const btns = S.path === 'artist'
    ? `<div class="tr"><button type="button" class="lk" data-a="end">${T('Later')}</button><button type="button" class="pill" data-a="studio">${T('Open my studio')}</button></div>`
    : `<div class="tr end"><button type="button" class="pill" data-a="end">${T('Look around')}</button></div>`;
  label(`<h2>${S.path === 'artist' ? T('Now, your studio.') : T('That’s the place. Look around.')}</h2>${btns}`, { top: h => Math.round((H - h) / 2) });
  if (S.busy !== token) return;
}
async function endTour(skipped) {
  S.busy = {}; S.lock = false; clearPen(); await unlabel();
  if (skipped || S.mode === 'end' || S.mode === 'replay') { for (const f of FLAGS) setFlag(f); const o = st(); delete o.start; o.dotOff = { artists: true, map: true }; put(o); }
  resetSky(); S.mode = null; await veilOff(); syncDots();
  if (skipped) { if (!home(location.hash)) location.hash = '#/'; note.textContent = T('Any time: your account, then Show me around.'); note.classList.add('in'); await wait(3200); note.classList.remove('in'); }
}

// ---------- part 2: one tip where it is used, gone when it is done (no veil: the page stays lit) ----------
const TIPS = {
  artists: { find: firstRow, title: T('The artists'), body: `<p>${T('Tap a name for their work and their shows.')}</p>`, ring: { pad: [9, 9, 9, 9] } },
  follow: { find: () => $('#app [data-follow]'), title: T('Follow someone'), body: `<p>${T('Their new work and shows come to your Home.')}</p>`, ring: { pad: [9, 4, 9, 9] } },
  map: { find: () => $('#amLocate'), title: T('What’s on, around you'), body: `<p>${T('Tap the arrow to see where you are and what’s on <span class="lh">today</span>. Updated every day.')}</p>`, ring: { pad: [9, 9, 9, 9], rad: [24, 24, 24, 24] }, wait: 5000 },
};
async function openTip(m) {
  const token = S.busy = {}, hash = location.hash, d = TIPS[m];
  await wait(600); if (S.busy !== token || location.hash !== hash) return;
  const tgt = await waitFor(d.find, d.wait || 2500); if (!tgt || S.busy !== token || location.hash !== hash) return;
  const r = rectOf(tgt);
  if (r[1] < 70 || r[1] + r[3] > H - 61 - 20) { await scrollTo(scrollY + r[1] - 140); }
  if (S.busy !== token) return;
  S.tip = { id: m, token, tgt };
  const rb = await ring(rectOf(tgt), d.ring);
  if (S.busy !== token) return;
  label(`<h2>${d.title}</h2>${d.body}<div class="tr"><button type="button" class="lk" data-a="nomore" data-m="${m}">${T('No more tips')}</button><button type="button" class="pill g" data-a="got" data-m="${m}">${T('Got it')}</button></div>`, { near: rb, tip: true, limit: H - 61 - 8 });
  // done by the action itself: the person taps what the ring marks
  const done = () => { if (S.tip && S.tip.id === m) doneMark(m, false, true, m === 'follow'); };
  S.tip.off = () => tgt.removeEventListener('click', done, true);
  tgt.addEventListener('click', done, true);
}
async function closeTip() {
  const t = S.tip; S.busy = {}; S.tip = null; if (t && t.off) t.off();
  if (!tl) return; clearPen(); if (!tl.hidden) { tl.hidden = true; tl.className = 'tl'; }
}
async function doneMark(m, all, quiet, tick) {
  if (m) setFlag('tour-' + m);
  if (all) { for (const k of ['artists', 'map']) dotOff(k); }
  const t = S.tip, tgt = t && t.tgt;
  S.busy = {}; if (t && t.off) t.off(); S.tip = null; clearPen();
  if (!quiet) await unlabel(); else { tl.hidden = true; tl.className = 'tl'; }
  syncDots();
  if (tick && tgt) setTimeout(() => {
    const b = $('#app [data-follow]'); if (!b || b.getAttribute('aria-pressed') !== 'true') return;
    const svg = sv('svg', { class: 'tv-tick', viewBox: '0 0 30 30' }); b.append(svg);
    drawPath(sv('path', { d: 'M5 16c2.4 1.8 4.4 4.2 6 7 3.2-7.4 7.6-13.2 14-18' }, svg), 400);
    const o = st(); o.tie = b.dataset.follow; put(o);
  }, 60);
}
// the next Home after Follow: the artist's star gets a pencil ring drawn round it (the tour's last line, drawn, not written)
async function tieNew(slug) {
  const o = st(); delete o.tie; put(o);
  const s = await waitFor(() => { const sk = ctx.sky(); return sk && sk.by['a:' + slug] && sk.by['a:' + slug].el.isConnected ? sk.by['a:' + slug] : null; }, 4000);
  if (!s || s.el.querySelector('.tv-pr')) return;
  await wait(400);
  const d = s.d || 50, svg = sv('svg', { class: 'tv-pr', viewBox: '0 0 100 100' });
  svg.style.setProperty('--pr', (d + 24) + 'px'); s.el.insertBefore(svg, $('.lab', s.el));
  let path = ''; for (let k = 0; k <= 34; k++) { const t = 1 + k / 30 * Math.PI * 2, rr = 47 + Math.sin(k * 0.9) * 1 + k * .06; path += `${k ? 'L' : 'M'}${(50 + Math.cos(t) * rr).toFixed(1)} ${(50 + Math.sin(t) * rr).toFixed(1)}`; }
  drawPath(sv('path', { d: path }, svg), 600);
}
