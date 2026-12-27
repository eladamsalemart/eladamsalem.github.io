// Adding a work: first what it is (for the wall, a video, a sculpture or object), then only that one's own steps. The studio's page and
// "Bring work in" both start here. A wall work goes on as it always did (studio-page.js); this file holds the other two, the scan of a
// sculpture (photos all round, a video, a 3D file), where it stands, and making a video small on the phone before it is sent.
// The contract: studio/design/add-work-kinds/CONTRACT.md (and studio/design/sculpture-3d/CONTRACT.md for the 3D model itself).
import { t as T } from './i18n/i18n.js';
import * as V from './space/viewer3d.js';                 // (small: three.js is read only when a 3D view is drawn)
import { safeLink, clock } from './work-kinds.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const MB = 1048576;
export const VIDEO = { seconds: 180, long: 1080, aim: 20 * MB, max: 50 * MB };
export const SCAN = { photos: [20, 60], seconds: 60, fileMB: 50 };          // (50 MB a file is what the storage takes)

// --- the pictures: one small room, drawn the same way for every choice ------------------------------------------------------
const VESSEL = (x, y, k = 1, c = '#B9774F') => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-5-34h10l-1.5 5C12-25 15-17 13-9 11.5-3 8 0 6 0H-6c-2 0-5.5-3-7-9-2-8 1-16 9.5-20z" fill="${c}"/><path d="M2-29C10-25 12-17 10.5-9 9-3 7 0 5 0h1c2 0 5.5-3 7-9 2-8-1-16-9.5-20z" fill="#7F4A2E" opacity=".55"/><path d="M-8-20c-2 3-2.5 7-1.5 10" stroke="#E9BE9B" stroke-width="1.6" stroke-linecap="round" fill="none" opacity=".8"/></g>`;
const ROOM = (inner, floor = 82) => `<svg viewBox="0 0 132 104" aria-hidden="true" preserveAspectRatio="xMidYMid slice"><rect width="132" height="104" fill="#EFE8DB"/><path d="M0 0h132v${floor}H0z" fill="#EAE2D3"/><path d="M0 ${floor}h132v${104 - floor}H0z" fill="#C9BA9F"/><path d="M0 ${floor - 3}h132v3H0z" fill="#F8F3E9"/>${inner}</svg>`;
const PIC = {
  wall: ROOM(`<path d="M34 18h66v50H34z" fill="#8F8370" opacity=".28"/><svg x="32" y="14" width="66" height="50" viewBox="0 0 66 50"><path d="M0 0h66v50H0z" fill="#DCE3DC"/><g fill="none" stroke-linecap="round"><path d="M-3 5c20-5 40 3 72-2M-3 13c22 3 44-5 72-1" stroke="#A9C3CF" stroke-width="7"/><path d="M8 9c10-3 16 1 24-1M40 16c8-2 14 0 22-2" stroke="#F3EAD8" stroke-width="4"/><path d="M-3 25c12-8 22-6 32-1s24 2 40-5" stroke="#7D93A8" stroke-width="7"/><path d="M-3 32c18-6 32 2 72-3" stroke="#6F8F6B" stroke-width="7"/><path d="M-3 40c20-5 40 3 72-3" stroke="#C9A94E" stroke-width="8"/><path d="M-3 48c20-5 44 2 72-3" stroke="#B7743F" stroke-width="7"/><path d="M6 41c3-1 6-1 9 0M24 44c4-1 7-1 10 0M44 41c3-1 7-1 10 0" stroke="#E9CF86" stroke-width="2.4"/><path d="M12 47l1-5M20 48l1-6M37 48l1-6M50 47l1-5" stroke="#8E3F2B" stroke-width="2"/></g><circle cx="49" cy="11" r="4.6" fill="#F0A56B"/></svg>`),
  video: ROOM(`<path d="M24 66 6 82h120L108 66z" fill="#FFF6DD" opacity=".55"/><path d="M22 14h88v52H22z" fill="#8F8370" opacity=".28"/><path d="M20 11h88v52H20z" fill="#24304A"/><path d="M20 41c16-4 30 2 46-1s28-3 42 0v23H20z" fill="#3F6478"/><path d="M20 50c20-3 34 2 52 0s26-2 36 0v13H20z" fill="#2C4658"/><circle cx="86" cy="27" r="7" fill="#F3C98B"/><path d="M79 44h14M81 48h9M84 52h5" stroke="#F3C98B" stroke-width="1.6" stroke-linecap="round" opacity=".8"/><circle cx="64" cy="37" r="12.5" fill="#F6F1E7"/><path d="M60.5 30.8v12.4L70.8 37z" fill="#1B1A17"/>`),
  sculpture: ROOM(`<ellipse cx="68" cy="96" rx="27" ry="4" fill="#6B5B43" opacity=".3"/><path d="M47 56h34v40H47z" fill="#FBF8F1"/><path d="M81 56l7-4v40l-7 4z" fill="#D5CCBC"/><path d="M47 56l7-4h34l-7 4z" fill="#FFFFFF"/><ellipse cx="67" cy="54" rx="11" ry="1.8" fill="#6B5B43" opacity=".28"/>${VESSEL(67, 54, 1.12)}`),
};
const STAND = {
  floor: ROOM(`<ellipse cx="66" cy="93" rx="26" ry="4" fill="#6B5B43" opacity=".34"/>${VESSEL(66, 93, 1.9)}`),
  plinth: PIC.sculpture,
  shelf: ROOM(`<path d="M36 56h60l-5 6H42z" fill="#8F8370" opacity=".3"/><path d="M34 50h60v5H34z" fill="#FBF8F1"/><path d="M34 50l5-3h60l-5 3z" fill="#fff"/><path d="M94 50l5-3v5l-5 3z" fill="#D5CCBC"/>${VESSEL(65, 49, 1)}`),
};
const KINDS = () => [
  ['wall', T('A work for the wall'), T('Painting, drawing, print, photograph')],
  ['video', T('Video', null, 'kind'), T('Plays on your page and in your exhibition')],
  ['sculpture', T('Sculpture or object'), T('We build it in 3D from your photos')],
];
export const CSS = `
.aw-k{display:grid;gap:10px;padding:4px 0 8px}
.aw-kb{display:grid;grid-template-columns:124px minmax(0,1fr) 20px;gap:16px;align-items:center;min-height:104px;width:100%;padding:0;padding-inline-end:12px;border:1px solid var(--line);background:var(--paper);color:var(--ink);text-align:start;font:inherit;cursor:pointer;overflow:hidden;transition:transform .14s cubic-bezier(.2,.8,.2,1),background .14s}
.aw-kb:active{transform:scale(.985);background:var(--card)}.aw-kb svg:first-child{display:block;width:124px;height:104px}
.aw-kb>span{padding-block:12px}.aw-kb b{display:block;font:600 18px/1.2 var(--sans)}.aw-kb span span{display:block;margin-top:4px;font-size:14.5px;line-height:1.35;color:var(--muted)}
.aw-go{width:20px;height:20px;color:var(--muted)}html[dir=rtl] .aw-go{transform:scaleX(-1)}
.aw-k.mini{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.aw-k.mini .aw-kb{grid-template-columns:1fr;grid-template-rows:auto 1fr;gap:0;padding:0;min-height:0;align-items:start}.aw-k.mini .aw-kb svg:first-child{width:100%;height:86px}.aw-k.mini .aw-kb>span{padding:9px 8px 11px}.aw-k.mini b{font-size:15px;line-height:1.25}.aw-k.mini span span,.aw-k.mini .aw-go{display:none}
.aw-k.mini .aw-kb[aria-pressed=true]{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}
.sh-bk{width:44px;height:44px;margin-inline-start:-14px;border:0;background:none;color:var(--ink);cursor:pointer;display:grid;place-items:center;flex:none}.sh-h:has(.sh-bk){justify-content:flex-start;gap:4px}.sh-h:has(.sh-bk) b{flex:1;min-width:0;line-height:1.15}.sh-h .sh-x{flex:none}html[dir=rtl] .sh-bk svg{transform:scaleX(-1)}
.sh:has(.aw-st){height:92vh;height:92dvh;max-height:92dvh}.sh:has(.aw-st) .sh-b{flex:1}
.aw-st{display:flex;gap:6px;padding:2px 0 14px}.aw-st i{flex:1;height:3px;background:var(--line)}.aw-st i.on{background:var(--ink)}
.aw-lead{margin:0 0 14px;font-size:16px;line-height:1.45;color:var(--ink)}.aw-form{display:grid;gap:16px}.aw-form[hidden]{display:none}
.aw-walk{display:grid;grid-template-columns:124px minmax(0,1fr);gap:14px;align-items:center;margin:0}.aw-walk svg{display:block;width:124px;height:auto}.aw-walk ul{margin:0;padding:0;list-style:none;display:grid;gap:7px;font-size:15px;line-height:1.35}
.aw-more summary{min-height:44px;display:flex;align-items:center;font:600 15px var(--sans);cursor:pointer;text-decoration:underline;text-underline-offset:3px}.aw-more summary::-webkit-details-marker{display:none}.aw-more p{margin:0 0 6px;font-size:15px;line-height:1.45;color:var(--muted)}
.aw-pick{min-height:56px;width:100%;justify-content:center;font-size:16px;position:relative;cursor:pointer}.st-form .aw-pick.f,.st-form .aw-pick.f span{color:var(--wall)}.st-form .aw-pick.g,.st-form .aw-pick.g span{color:var(--ink)}.aw-form .pl-sw.custom input{inset:-8px;width:60px;height:60px}.aw-pick:focus-within{outline:2px solid var(--dot);outline-offset:2px}
.aw-note{margin:0;font-size:15px;line-height:1.45;color:var(--ink);padding:12px 14px;background:var(--card)}
.aw-cover{display:grid;grid-template-columns:96px 1fr;gap:14px;align-items:center}.aw-cover>span{width:96px;height:96px;background:var(--card);display:grid;place-items:center;overflow:hidden;color:var(--muted);font-size:13px;text-align:center}.aw-cover img{width:100%;height:100%;object-fit:contain}
.aw-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.aw-3 label{position:relative;display:block;cursor:pointer}.aw-3 input{position:absolute;inset:0;width:100%;height:100%;opacity:0;margin:0;cursor:pointer}.aw-3 svg{display:block;width:100%;height:auto}
.aw-3 label>span{display:block;border:1px solid var(--line);background:var(--paper);overflow:hidden}.aw-3 b{display:block;padding:9px 4px 10px;text-align:center;font:600 15px/1.2 var(--sans)}
.aw-3 input:checked+span{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}.aw-3 input:checked+span b{background:var(--ink);color:var(--wall)}.aw-3 input:focus-visible+span{outline:3px solid var(--dot);outline-offset:2px}
.aw-pv{position:relative;height:clamp(230px,33vh,300px);margin:0 -20px;background:#EFEBE3;touch-action:pan-y;overflow:hidden}.aw-pv canvas{position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity .25s}.aw-pv.on canvas{opacity:1}.aw-say{margin:10px 0 0;font-size:15px;line-height:1.4;color:var(--muted)}
.aw-rng{display:grid;gap:4px}.aw-rng output{font:600 15px var(--sans)}.aw-rng>span{display:flex;justify-content:space-between}
.aw-form input[type=range]{width:100%;height:44px;margin:0;padding:0;border:0;background:none;accent-color:var(--ink)}
.aw-film{position:relative;margin:0 -20px;background:#1B1A17}.aw-film video{display:block;width:100%;max-height:38vh;object-fit:contain}.aw-film button{position:absolute;inset:0;width:100%;border:0;background:none;display:grid;place-items:center;cursor:pointer}.aw-film button i{width:56px;height:56px;border-radius:50%;display:grid;place-items:center;background:#F6F1E7;color:#1B1A17}.aw-film button.on i{opacity:0}
.aw-stills{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}.aw-stills button{position:relative;aspect-ratio:1;min-height:44px;padding:0;border:0;background:var(--card);cursor:pointer;overflow:hidden}.aw-stills img{width:100%;height:100%;object-fit:cover}.aw-stills button[aria-checked=true]{box-shadow:0 0 0 2px var(--wall),0 0 0 4px var(--ink)}
.aw-sub{margin:0;font:600 16px var(--sans)}
.sh:has(>.aw-ask){position:relative}.aw-ask{position:absolute;inset:0;z-index:5;display:flex;align-items:flex-end;background:rgba(20,18,14,.42)}.aw-ask>div{display:grid;gap:10px;width:100%;padding:22px 20px calc(18px + env(safe-area-inset-bottom));background:var(--wall);border-top:1px solid var(--line)}.aw-ask b{font:500 24px/1.15 var(--serif)}.aw-ask p{margin:0 0 6px;font-size:16px;line-height:1.45}.aw-ask .btn{width:100%;min-height:52px;justify-content:center;font-size:16px}
.aw-one{display:grid;grid-template-columns:minmax(0,1fr) 44px;align-items:center}.aw-one .m3chip{align-items:center}.aw-one button{width:44px;height:44px;border:0;background:none;color:var(--ink);font:400 24px/1 var(--sans);cursor:pointer}
.aw-tog{display:grid;grid-template-columns:1fr 52px;gap:12px;align-items:center;min-height:52px;cursor:pointer;position:relative;font-weight:600}.aw-tog small{display:block;margin-top:2px;font-weight:400;font-size:14px;color:var(--muted)}.aw-tog input{position:absolute;inset:0;width:100%;height:100%;opacity:0;margin:0}.aw-tog i{width:52px;height:32px;border-radius:16px;background:var(--edge,var(--line));position:relative;transition:background .16s}.aw-tog i::after{content:"";position:absolute;top:3px;inset-inline-start:3px;width:26px;height:26px;border-radius:50%;background:#fff;transition:transform .16s cubic-bezier(.2,.8,.2,1)}.aw-tog input:checked+i{background:var(--ink)}.aw-tog input:checked+i::after{transform:translateX(20px)}html[dir=rtl] .aw-tog input:checked+i::after{transform:translateX(-20px)}.aw-tog input:focus-visible+i{outline:3px solid var(--dot);outline-offset:2px}
.aw-wall{margin:0 -20px}.aw-wall svg{display:block;width:100%;height:auto}.aw-txt{min-height:44px;padding:0;border:0;background:none;color:var(--ink);font:600 15px var(--sans);text-decoration:underline;text-underline-offset:3px;text-align:start;cursor:pointer}
.vd-top{display:grid;gap:12px;justify-items:start}.vd-top[hidden]{display:none}.aw-err{margin:0;color:#B3261E;font-size:15px;line-height:1.4}.aw-err:empty{display:none}html[data-theme=dark] .aw-err{color:#F2A29B}
@media (prefers-reduced-motion:reduce){.aw-kb,.aw-pv canvas,.aw-tog i,.aw-tog i::after{transition:none}}`;
export function css() { if (!document.getElementById('awCss')) { const s = document.createElement('style'); s.id = 'awCss'; s.textContent = CSS; document.head.append(s); } }
const GO = '<svg class="aw-go" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.5 4.5 13 10l-5.5 5.5"/></svg>';
export const kindsHtml = (mini, cur) => `<div class="aw-k${mini ? ' mini' : ''}">${KINDS().map(([k, n, s]) => `<button type="button" class="aw-kb" data-kind-of="${k}"${mini ? ` aria-pressed="${k === cur}"` : ''}>${PIC[k]}<span><b>${n}</b><span>${s}</span></span>${GO}</button>`).join('')}</div>`;

// is anything still being made or sent from this page? (leaving it asks first)
let busyN = 0;
export const sending = () => busyN > 0;
// (the screen is kept on while something is sent; a phone lets go of that when the page is put away, so it is asked for again on coming back)
const hold = async fn => {
  busyN++; let lock = null; const on = async () => { if (!document.hidden && navigator.wakeLock) lock = await navigator.wakeLock.request('screen').catch(() => null); };
  document.addEventListener('visibilitychange', on);
  try { await on(); return await fn(); } finally { busyN--; document.removeEventListener('visibilitychange', on); if (lock) lock.release().catch(() => {}); }
};
// closing with files chosen and not sent asks first, on the sheet itself
function askLeave(sh, yes) {
  const was = sh.querySelector('.aw-ask'); if (was) return was.remove();
  const e = document.createElement('div'); e.className = 'aw-ask'; e.setAttribute('role', 'alertdialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', T('Leave without adding it?'));
  e.innerHTML = `<div><b>${T('Leave without adding it?')}</b><p>${T('What you chose is not on your page yet. If you close now, you will have to choose it again.')}</p><button type="button" class="btn f" data-stay>${T('Stay here')}</button><button type="button" class="btn g" data-go>${T('Leave')}</button></div>`;
  sh.append(e); e.onclick = ev => { ev.stopPropagation(); if (ev.target === e || ev.target.closest('[data-stay]')) e.remove(); else if (ev.target.closest('[data-go]')) yes(); }; e.querySelector('[data-stay]').focus();
}

// --- a sheet that goes step by step; every step stays as it was left -------------------------------------------------------
function stepSheet(ctx, steps, onBack) {
  let at = 0, busy = false; const api = {};
  const close = ctx.sheet(steps[0].title, `<div class="aw-st" role="img">${steps.map(() => '<i></i>').join('')}</div>${steps.map((s, i) => `<form class="st-form aw-form" data-step="${i}" novalidate hidden>${s.html}</form>`).join('')}<div data-pg></div><p class="aw-err" role="alert"></p>`, b => {
    const sh = b.closest('.sh'), go = sh.querySelector('[data-next]'), why = sh.querySelector('.m3why'), err = b.querySelector(':scope>.aw-err'), forms = [...b.querySelectorAll('.aw-form')], head = sh.querySelector('.sh-h b');
    api.fix = () => { const s = steps[at], r = busy ? '' : (s.why ? s.why() : ''); go.disabled = busy || !!r; why.textContent = r || ''; if (!busy) go.textContent = s.next || T('Next'); };
    api.err = m => { err.textContent = m || ''; if (m) err.scrollIntoView({ block: 'nearest' }); };
    api.busy = (on, label) => { busy = on; forms.forEach(f => { f.inert = on; }); api.fix(); if (label) go.textContent = label; };
    api.show = i => {
      at = i; api.err(''); forms.forEach((f, k) => { f.hidden = k !== i; }); b.querySelectorAll('.aw-st i').forEach((d, k) => d.classList.toggle('on', k <= i)); b.querySelector('.aw-st').setAttribute('aria-label', T('Step {i} of {n}', { i: i + 1, n: steps.length }));
      head.textContent = steps[i].title; sh.setAttribute('aria-label', steps[i].title); b.scrollTop = 0; head.tabIndex = -1; head.focus({ preventScroll: true }); if (steps[i].enter) steps[i].enter(); api.fix();
    };
    const back = sh.closest('.sh-back'); if (back) back.__guard = api.guard = yes => { if (busy || !steps.some(s => s.kept && s.kept())) return false; askLeave(sh, yes); return true; };
    api.body = b; api.progress = b.querySelector('[data-pg]');
    steps.forEach((s, i) => { forms[i].onsubmit = e => { e.preventDefault(); go.click(); }; if (s.wire) s.wire(forms[i], api); });
    go.onclick = async () => { if (go.disabled) return; const s = steps[at]; api.err(''); if (s.leave && (await s.leave()) === false) return api.fix(); if (at < steps.length - 1) api.show(at + 1); };
    api.show(0);
  }, `<p class="m3why" role="status"></p><button type="button" class="btn f" data-next></button>`, () => { steps.forEach(s => s.gone && s.gone()); if (busy) ctx.toast(T('Still going. Keep this page open until the work shows as ready.')); },
  () => { if (busy) return; if (at) return api.show(at - 1); const out = () => { close(); if (onBack) onBack(); }; if (!(api.guard && api.guard(out))) out(); });
  api.close = close; api.open = () => !!(api.body && api.body.isConnected);
  return api;
}
const field = (n, label, v = '', attrs = '') => `<label>${label}<input name="${n}" value="${esc(v)}" autocomplete="off" ${attrs}></label>`;
const cmField = (n, label, v, opt) => field(n, label, v || '', `inputmode="decimal"${opt ? ` placeholder="${T('Optional')}"` : ''}`);
const num = i => { const v = parseFloat(String(i.value).replace(',', '.')); return v > 0 ? v : 0; };

// --- the scan: photos all round, a video, or a ready 3D file ----------------------------------------------------------------
const fkey = x => `${x.name}|${x.size}|${x.lastModified}`;
const WALK = '<svg viewBox="0 0 124 112" fill="none" aria-hidden="true"><ellipse cx="62" cy="84" rx="54" ry="20" stroke="#5F6499" stroke-width="1.4" stroke-dasharray="1 5" stroke-linecap="round"/><ellipse cx="62" cy="54" rx="50" ry="17" stroke="#5F6499" stroke-width="1.4" stroke-dasharray="1 5" stroke-linecap="round"/><ellipse cx="62" cy="26" rx="40" ry="13" stroke="#5F6499" stroke-width="1.4" stroke-dasharray="1 5" stroke-linecap="round"/><g transform="translate(62 88) scale(1.75)"><path d="M-5-34h10l-1.5 5C12-25 15-17 13-9 11.5-3 8 0 6 0H-6c-2 0-5.5-3-7-9-2-8 1-16 9.5-20z" fill="#B9774F"/><path d="M2-29C10-25 12-17 10.5-9 9-3 7 0 5 0h1c2 0 5.5-3 7-9 2-8-1-16-9.5-20z" fill="#7F4A2E" opacity=".55"/></g>' +
  [[14, 94], [62, 104], [108, 95], [20, 63], [100, 65], [32, 34], [92, 34]].map(([x, y]) => `<g transform="translate(${x} ${y})"><rect x="-6" y="-4.5" width="12" height="9" rx="1.5" fill="var(--wall)" stroke="#5F6499" stroke-width="1.4"/><circle r="2.2" stroke="#5F6499" stroke-width="1.4"/></g>`).join('') + '</svg>';
// photos and one video go together (both become pictures for the scan); a ready 3D file goes alone. Each tab keeps its own files for as
// long as the sheet is open, and `prev` brings back the ones of a scan that didn't get through.
const isVid = f => /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm)$/i.test(f.name);
const unsent = new Map();
function scanUI(ctx, few, prev) {
  const cloud = !!ctx.S.cloud, [mn, mx] = SCAN.photos, ACC = { photos: 'image/*', video: 'video/*', model: '.glb,.usdz,.obj,model/gltf-binary' };
  const st = { src: 'photos', photos: [], video: null, model: null, resume: {}, ...(prev || {}) }, thumbs = new Map(), errs = {};
  const TIPS = {
    photos: `<div class="aw-walk">${WALK}<ul><li>${T('20 to 60 photos')}</li><li>${T('Walk slowly round it, at three heights')}</li><li>${T('Soft light, and don’t move it')}</li></ul></div>`,
    video: `<div class="aw-walk">${WALK}<ul><li>${T('Up to a minute, and 50 MB')}</li><li>${T('Walk slowly round it twice: at middle height, then from above')}</li></ul></div>`,
    model: `<p class="aw-lead">${T('From a scanner app on your phone, such as Scaniverse or Polycam.')} <span class="m">${T('GLB, USDZ or OBJ, up to 50 MB.')}</span></p>`,
  };
  const TABS = [['photos', T('Photos')], ['video', T('A video')], ['model', T('A 3D file')]];
  st.html = `<fieldset class="m3src"><legend class="vh">${T('Where to start')}</legend><div class="m3seg" role="radiogroup">${TABS.map(([k, l]) => `<label><input type="radio" name="src" value="${k}" ${k === st.src ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></fieldset>
    <div data-tips></div><p class="m small" data-both>${T('Photos and a video can go together. Two ways of looking make a better model.')}</p><label class="btn g aw-pick"><input type="file" id="m3file" class="vh"><span></span></label><div class="m3sel" hidden></div><p class="aw-note" data-few hidden></p>
    <details class="aw-more" data-shine><summary>${T('Shiny or glazed?')}</summary><p>${T('Shine mirrors the room and confuses the scan. Keep windows and lamps out of its reflection; a video copes with it better than photos.')}</p></details><p class="aw-err" role="alert"></p>`;
  const scan = () => st.photos.length + (st.video ? 1 : 0);
  // what will be sent: the tab in front decides only between a 3D file and a scan
  st.kind = () => st.src === 'model' && (st.model || !scan()) ? 'model' : st.photos.length ? 'photos' : st.video ? 'video' : st.src;
  st.files = () => st.kind() === 'model' ? (st.model ? [st.model] : []) : [...st.photos, ...(st.video ? [st.video] : [])];
  st.kept = () => scan() > 0 || !!st.model;
  st.ready = () => st.kind() === 'model' ? !!st.model : st.photos.length <= mx && (!!st.video || st.photos.length >= mn);
  st.blocked = () => !cloud && st.kind() !== 'model';
  st.why = () => st.ready() || (few && st.photos.length) ? '' : st.src === 'photos' ? (few ? T('Choose photos to go on.') : T('Choose at least {min} photos to send.', { min: mn })) : st.src === 'video' ? T('Choose a video to go on.') : T('Choose a 3D file to go on.');
  st.wire = (root, changed) => {
    const $ = q => root.querySelector(q), inp = $('#m3file'), lab = $('.aw-pick span'), pick = $('.aw-pick'), sel = $('.m3sel'), err = $('.aw-err'), fewEl = $('[data-few]');
    const chip = f => `<div class="aw-one"><div class="m3chip"><bdi>${esc(f.name)}</bdi><span dir="ltr">${Math.round(f.size / MB * 10) / 10} MB</span></div><button type="button" data-drop aria-label="${T('Remove {name}', { name: esc(f.name) })}">×</button></div>`;
    const draw = () => {
      const s = st.src, n = st.photos.length, v = !!st.video, mine = s === 'photos' ? n : st[s] ? 1 : 0, ok = v || n >= mn; err.textContent = errs[s] || ''; pick.classList.toggle('f', !mine); pick.classList.toggle('g', !!mine);
      root.querySelectorAll('.m3seg label').forEach((l, i) => { const k = TABS[i][0], c = k === 'photos' ? (n ? ` · ${n}` : '') : st[k] ? ' ✓' : ''; l.querySelector('span').textContent = TABS[i][1] + c; });
      lab.textContent = s === 'photos' ? (n ? T('Add more photos') : T('Choose photos')) : s === 'video' ? (v ? T('Choose another video') : T('Choose a video')) : mine ? T('Choose another file') : T('Choose a 3D file');
      fewEl.hidden = !(few && s !== 'model' && n && !ok) && !(st.blocked() && !few);
      fewEl.textContent = st.blocked() && !few ? T('In this demo studio, only a 3D file works. Photos and a video need your real artist account.') : T('With fewer than {n} photos it goes up as a photo for now. Add the rest any time, and we build it in 3D.', { n: mn });
      const bar = s === 'model' || !(n || v) ? '' : `<div class="m3cnt ${ok ? 'ok' : 'low'}" role="status"><b>${!v ? T('{n} of {max} photos', { n, max: mx }) : !n ? T('A video') : n === 1 ? T('1 photo and a video') : T('{n} photos and a video', { n })}</b><span>${ok ? T('Enough for 3D') : T('{k} more for 3D', { k: mn - n })}</span></div>
          <div class="m3meter" aria-hidden="true"><i style="width:${Math.min(100, (n + (v ? mn : 0)) / mx * 100)}%"></i><u style="inset-inline-start:${mn / mx * 100}%"></u></div>`;
      const own = s === 'photos' ? (n ? `<div class="m3grid">${st.photos.map((x, i) => { const t = thumbs.get(fkey(x)); return `<button type="button" class="m3th" data-i="${i}" data-k="${esc(fkey(x))}" aria-label="${T('Remove photo {n}', { n: i + 1 })}">${t ? `<img alt="" src="${t}">` : `<span>${i + 1}</span>`}<em aria-hidden="true">×</em></button>`; }).join('')}</div>` : '') : st[s] ? chip(st[s]) : '';
      sel.innerHTML = bar + own; sel.hidden = !(bar || own); changed();
    };
    const small = async () => {                          // small pictures, one at a time, so sixty big photos never sit decoded together
      for (const x of [...st.photos]) {
        const k = fkey(x); if (thumbs.has(k)) continue;
        let u = ''; try { const bm = await createImageBitmap(x, { resizeWidth: 160, resizeQuality: 'low' }), c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0); if (bm.close) bm.close(); u = c.toDataURL('image/jpeg', 0.6); } catch { u = ''; }
        thumbs.set(k, u); if (!sel.isConnected) return;
        const sp = u && [...sel.querySelectorAll('.m3th')].find(t => t.dataset.k === k)?.querySelector('span'); if (sp) { const im = document.createElement('img'); im.alt = ''; im.src = u; sp.replaceWith(im); }
      }
    };
    const source = k => { st.src = k; $('[data-tips]').innerHTML = TIPS[k]; $('[data-shine]').hidden = $('[data-both]').hidden = k === 'model'; inp.accept = ACC[k]; inp.multiple = k === 'photos'; draw(); };
    root.querySelectorAll('[name=src]').forEach(r => r.onchange = () => source(r.value));
    sel.onclick = e => { if (e.target.closest('[data-drop]')) { st[st.src] = null; return draw(); } const t = e.target.closest('.m3th'); if (!t) return; st.photos.splice(+t.dataset.i, 1); draw(); };
    inp.onchange = async () => {
      const got = [...inp.files], k = st.src; inp.value = ''; errs[k] = ''; if (!got.length) return;
      if (k === 'photos') {
        st.photos = st.photos.concat(got.filter(x => /^image\//.test(x.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(x.name)).filter(x => !st.photos.some(y => fkey(y) === fkey(x))));
        if (st.photos.length > mx) { st.photos = st.photos.slice(0, mx); errs[k] = T('Sixty photos at most: the first sixty are kept.'); }
        draw(); return small();
      }
      const f = got[0]; let bad = '';                     // (a file that can't be used never pushes out the one already chosen)
      if (f.size > SCAN.fileMB * MB) bad = k === 'video' ? T('That video is over 50 MB. Film it at 1080p, or a little shorter.') : T('That file is over {n} MB.', { n: SCAN.fileMB });
      else if (k === 'model' && !/\.(glb|usdz|obj)$/i.test(f.name)) bad = T('Choose a GLB, USDZ or OBJ file.');
      else if (k === 'model' && /\.glb$/i.test(f.name) && (await headOf(f)).slice(0, 4) !== 'glTF') bad = T('Choose a GLB, USDZ or OBJ file.');
      else if (k === 'video' && !isFilm(await headOf(f))) bad = T('We couldn\'t read the video. Record it again with your phone\'s camera and upload the file.');
      else if (k === 'video') { const m = await readVideo(f).catch(() => null); if (m && m.seconds > SCAN.seconds + 1) bad = T('That video is {s} seconds. Sixty at most.', { s: Math.round(m.seconds) }); }
      errs[k] = bad; if (!bad) st[k] = f;
      draw();
    };
    source(st.src); small();
  };
  return st;
}
// where the sending is: what is happening, how much, and for photos which one (real bytes, from the connection)
function bar(box) {
  box.innerHTML = `<div class="m3pg" id="m3pg"><div class="m3pt"><b role="status"></b><span dir="ltr"></span></div><div class="m3bar"><i></i></div><p class="m small">${T('Keep this page open. If the signal drops, what already arrived is kept.')}</p></div>`;
  const b = box.querySelector('b'), s = box.querySelector('.m3pt span'), i = box.querySelector('i'); box.scrollIntoView({ block: 'nearest' });
  return (label, p) => { const n = Math.round(Math.min(1, Math.max(0, p || 0)) * 100); if (b.textContent !== label) b.textContent = label; s.textContent = n + '%'; i.style.width = n + '%'; };
}
async function sendScan(ctx, w, st, size, box) {
  const say = bar(box), kind = st.kind(), files = st.files(), n = st.photos.length; say(T('Sending…'), 0); unsent.set(w.id, { src: st.src, photos: st.photos, video: st.video, model: st.model, resume: st.resume });
  let res;
  if (ctx.S.cloud) res = await (await ctx.cloud()).makeModel(w, kind, files, size, (p, i = {}) => say(i.step === 'poster' ? T('Making its picture…') : i.step === 'queue' ? T('Finishing…') : i.video ? T('Sending the video…') : kind === 'photos' ? T('Photo {a} of {b}', { a: Math.min(n, (i.i || 0) + 1), b: n }) : T('Sending the file'), p), st.resume);
  else {                      // (the demo studio keeps a ready GLB on this phone)
    if (kind !== 'model' || !/\.glb$/i.test(files[0].name)) throw new Error(T('In this demo studio only a GLB file works.'));
    res = { modelPath: await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(files[0]); }), modelPoster: '', modelStatus: 'done', modelNote: '' };
  }
  unsent.delete(w.id); Object.assign(w, res, { height: size.h || w.height, width: size.w || w.width, depth: size.d || w.depth });
  ctx.commit(); ctx.drawWorks(); ctx.refreshCard();
  ctx.toast(res.modelStatus === 'done' ? T('Your 3D model is ready.') : T('Sent. It is usually ready within an hour. You can leave this page.'));
}
const sizeRow = w => `<fieldset><legend>${T('Real size, in centimetres')}</legend><div class="st-row three">${cmField('height', T('Height'), w.height)}${cmField('width', T('Width'), w.width, 1)}${cmField('depth', T('Depth'), w.depth, 1)}</div></fieldset>`;

// a scan for a work that is already on the page (or a new one, when the first came out rough)
export function make3d(ctx, w, f, done) {
  css(); const st = scanUI(ctx, false, unsent.get(w.id)); let g;
  const size = () => ({ h: num(g.height), w: num(g.width), d: num(g.depth) });
  const api = stepSheet(ctx, [{ title: T('Photograph it all round'), html: st.html + sizeRow(w), next: T('Send'), kept: st.kept,
    wire: (root, a) => { g = root; st.wire(root, () => a.fix && a.fix()); ['height', 'width', 'depth'].forEach(k => { root[k].oninput = () => a.fix(); }); },
    why: () => st.blocked() ? ' ' : st.why() || (!size().h ? T('Add the real height to send.') : ''),
    leave: async () => {
      api.busy(true, T('Sending…'));
      try { await hold(() => sendScan(ctx, w, st, size(), api.progress)); api.busy(false); if (f && f.isConnected && f.height) { f.height.value = w.height || ''; f.width.value = w.width || ''; f.depth.value = w.depth || ''; } if (api.open()) api.close(); if (done) done(); }
      catch (e) { api.busy(false); api.err(e.message || T('That didn’t work.')); if (!api.open()) ctx.toast(e.message || T('That didn’t work.')); }
      return false;
    } }]);
}

// --- a new sculpture: its photos, what it is, where it stands ---------------------------------------------------------------
export function sculptureFlow(ctx, back) {
  css();
  const st = scanUI(ctx, true), d = ctx.defaults(), w = { id: ctx.uid(), title: '', category: 'Sculpture', kind: 'work', placement: null };
  let about, cover = null, coverOf = '', added = false, api; const place = placeUI(() => ({ ...w, height: num(about.height), width: num(about.width), depth: num(about.depth) }), () => ({ photo: st.kind() === 'photos' && !st.ready() && cover ? cover.thumb : '', file: st.kind() === 'model' && /\.glb$/i.test(st.model?.name || '') ? st.model : null }));
  const keep = () => ctx.S.cloud ? 'blob' : 'data';
  const setCover = async file => { const p = await ctx.prepare(file, keep()); cover = p; const s = about.querySelector('.aw-cover>span'); s.innerHTML = `<img alt="" src="${esc(p.thumb)}">`; about.querySelector('.aw-cover button').textContent = T('Change photo'); api.fix(); };
  const findCover = async () => {
    const f = st.files()[0], src = st.kind(), k = src + fkey(f); if (coverOf === k) return; coverOf = k; cover = null; api.fix();
    const box = about.querySelector('.aw-cover>span'), btn = about.querySelector('.aw-cover button'); box.textContent = T('Preparing…'); btn.textContent = T('Change photo');
    try {
      const pic = src === 'photos' ? f : src === 'video' ? (await stills(f, 1))[0]?.blob : /\.glb$/i.test(f.name) ? await modelPicture(f) : null;
      if (coverOf !== k || cover) return; if (!pic) throw 0; await setCover(pic);
    } catch { if (coverOf === k && !cover) { box.textContent = ''; btn.textContent = T('Add a photo of it'); api.fix(); } }
  };
  const save = () => {
    const W = place.value();
    Object.assign(w, { title: about.title.value.trim() || T('Untitled'), year: about.year.value.trim(), medium: about.medium.value.trim(), height: num(about.height), width: num(about.width) || '', depth: num(about.depth) || '', framed: 'no', check: null, image: cover.image, thumb: cover.thumb, placement: W });
    if (!added) { ctx.S.works.unshift(w); added = true; }
    ctx.commit(); ctx.drawWorks(); ctx.refreshCard();
  };
  api = stepSheet(ctx, [
    { title: T('Photograph it all round'), html: st.html, kept: () => !added && st.kept(), wire: (root, a) => st.wire(root, () => a.fix && a.fix()), why: () => st.why() },
    { title: T('Name and real size'), html: `<div class="aw-cover"><span></span><div><button type="button" class="btn g">${T('Change photo')}</button><input type="file" accept="image/*" hidden></div></div>${field('title', T('Title'), '', 'enterkeyhint="next"')}${sizeRow({})}<p class="m small">${T('It is built at this size, and stands this tall in your exhibition.')}</p>
        <div class="st-row yr">${field('year', T('Year'), d.year || new Date().getFullYear(), 'inputmode="numeric" maxlength="4"')}${field('medium', T('Medium'), '', `placeholder="${T('e.g. Glazed ceramic')}"`)}</div>`,
      wire: (root, a) => { about = root; root.oninput = () => a.fix(); const i = root.querySelector('input[type=file]'); root.querySelector('.aw-cover button').onclick = () => i.click(); i.onchange = () => { const f = i.files[0]; i.value = ''; if (f) setCover(f).catch(() => a.err(T('This file couldn’t be read as a photo.'))); }; },
      enter: findCover, why: () => !num(about.height) ? T('Add its real height.') : !cover ? T('It needs one photo.') : '' },
    { title: T('Where does it stand?'), html: place.html, wire: (root, a) => place.wire(root, () => a.fix && a.fix()), enter: () => place.start(), gone: () => place.stop(), why: () => place.why(), next: T('Add to my page'),
      leave: async () => {
        save();
        if (!st.ready() || st.blocked()) { api.close(); ctx.toast(T('Added to your page')); ctx.showWorks(); return false; }
        api.busy(true, T('Sending…'));
        try { await hold(() => sendScan(ctx, w, st, { h: +w.height, w: +w.width || 0, d: +w.depth || 0 }, api.progress)); api.busy(false); if (api.open()) { api.close(); ctx.showWorks(); } }
        catch (e) { api.busy(false); const m = `${e.message || T('That didn’t work.')} ${T('The work is on your page with its photo; tap to send the scan again.')}`; if (api.open()) api.err(m); else ctx.toast(m); }
        return false;
      } },
  ], back);
}
async function modelPicture(file) {
  const u = URL.createObjectURL(file), box = document.createElement('div'); box.style.cssText = 'position:fixed;left:-9999px;top:0;width:640px;height:640px'; document.body.append(box);
  try { const o = await V.mountOrbit(box, { model: u, h: 40 }); const ok = await o.ready, b = ok ? await o.snapshot(900) : null; o.dispose(); return b; } finally { box.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
}

// --- where it stands: the floor, a pedestal, a shelf on the wall; seen at once in a corner of a gallery, a person beside it ---------
const SHELF = { w: [10, 250], d: [8, 80], h: [1, 15], y: [20, 220] }, five = v => Math.ceil(v / 5) * 5, hexOk = c => /^#[0-9a-f]{6}$/i.test(c || '');
export const defaultShelf = w => { const wd = +w.width || +w.depth || (+w.height || 30) * 0.6, dp = +w.depth || +w.width || wd; return { on: 'shelf', w: Math.min(250, Math.max(25, five(wd + 14))), d: Math.min(80, Math.max(18, five(dp + 4))), h: 4, color: '#ece9e2', y: 110 }; };
export function placeUI(work, look = () => ({})) {
  let g, scene = null, starting = false, off = false, st = null, tell = () => {}, touched = false; const ui = {};
  const w0 = () => work(), dims = (n, l) => `<label>${l}<input name="${n}" inputmode="decimal" autocomplete="off"></label>`;
  ui.html = `<div class="aw-3" role="radiogroup" aria-label="${T('Where does it stand?')}">${[['floor', T('On the floor')], ['plinth', T('On a pedestal')], ['shelf', T('On a shelf')]].map(([k, l]) => `<label><input type="radio" name="on" value="${k}"><span>${STAND[k]}<b>${l}</b></span></label>`).join('')}</div>
    <div><div class="aw-pv" id="plPv" role="img" aria-label="${T('How it stands in a room, beside a person')}"></div><p class="aw-say" id="plNote" aria-live="polite"></p></div>
    <fieldset data-col><legend data-coln></legend><div class="pl-sws" role="radiogroup">${V.PLINTH_COLOURS3.map(([hex, n]) => `<button type="button" class="pl-sw" role="radio" aria-checked="false" aria-label="${T(n, null, 'colour')}" data-c="${hex}" style="background:${hex}"></button>`).join('')}<label class="pl-sw custom" aria-label="${T('Your own colour')}"><input type="color" name="custom" value="#c9b28f"></label></div><p class="pl-cn" id="plCn" aria-live="polite"></p></fieldset>
    <fieldset data-for="plinth"><legend>${T('Pedestal size, in centimetres')}</legend><div class="st-row three">${dims('ph', T('Height'))}${dims('pw', T('Width'))}${dims('pd', T('Depth'))}</div></fieldset>
    <fieldset data-for="shelf"><legend>${T('Shelf, in centimetres')}</legend><div class="st-row three">${dims('sy', T('From the floor'))}${dims('sw', T('Width'))}${dims('sd', T('Depth'))}</div></fieldset>`;
  const fresh = () => { const w = w0(), p = w.placement || {}, big = (+w.height || 0) >= 120;
    return { on: ['floor', 'plinth', 'shelf'].includes(p.on) ? p.on : big ? 'floor' : 'plinth', color: hexOk(p.color) ? p.color : '#ece9e2', plinth: { ...V.defaultPlinth(w), ...(p.on === 'plinth' ? p : {}) }, shelf: { ...defaultShelf(w), ...(p.on === 'shelf' ? p : {}) } }; };
  const fill = () => { g.querySelectorAll('[name=on]').forEach(r => { r.checked = r.value === st.on; }); g.ph.value = st.plinth.h; g.pw.value = st.plinth.w; g.pd.value = st.plinth.d; g.sy.value = st.shelf.y; g.sw.value = st.shelf.w; g.sd.value = st.shelf.d; };
  ui.value = () => st.on === 'floor' ? { on: 'floor' } : st.on === 'plinth' ? { on: 'plinth', w: st.plinth.w, d: st.plinth.d, h: st.plinth.h, color: st.color } : { on: 'shelf', w: st.shelf.w, d: st.shelf.d, h: st.shelf.h || 4, color: st.color, y: st.shelf.y };
  ui.why = () => { if (!st) return ''; const bad = (o, R, ks) => ks.some(k => !(o[k] >= R[k][0] && o[k] <= R[k][1])), P = V.PLINTH_RANGE;
    return st.on === 'plinth' && bad(st.plinth, P, ['w', 'h', 'd']) ? T('A pedestal is {a} to {b} cm wide and deep, and {c} to {d} cm high.', { a: P.w[0], b: P.w[1], c: P.h[0], d: P.h[1] })
      : st.on === 'shelf' && bad(st.shelf, SHELF, ['w', 'd', 'y']) ? T('A shelf is {a} to {b} cm wide, {c} to {d} cm deep, and {e} to {f} cm from the floor.', { a: SHELF.w[0], b: SHELF.w[1], c: SHELF.d[0], d: SHELF.d[1], e: SHELF.y[0], f: SHELF.y[1] }) : ''; };
  const paint = () => {
    const w = w0(), h = +w.height || 0, c = String(st.color).toLowerCase(), hit = V.PLINTH_COLOURS3.find(([x]) => x.toLowerCase() === c), base = st.on === 'plinth' ? st.plinth.h : st.on === 'shelf' ? st.shelf.y : 0;
    g.querySelectorAll('[data-for]').forEach(f => { f.hidden = f.dataset.for !== st.on; }); g.querySelector('[data-col]').hidden = st.on === 'floor'; g.querySelector('[data-coln]').textContent = st.on === 'shelf' ? T('Shelf colour') : T('Pedestal colour');
    g.querySelectorAll('.pl-sw[data-c]').forEach(s => { const on = s.dataset.c.toLowerCase() === c; s.setAttribute('aria-checked', on); s.classList.toggle('on', on); }); g.querySelector('.pl-sw.custom').classList.toggle('on', !hit); g.querySelector('#plCn').textContent = hit ? T(hit[1], null, 'colour') : T('Your own colour');
    const l = look(), stand = !w.modelPath && !l.file && !l.photo;
    g.querySelector('#plNote').textContent = (base ? T('Its top is {t} cm from the floor. The person is 175 cm.', { t: Math.round(base + h) }) : T('It is {t} cm tall. The person is 175 cm.', { t: Math.round(h) })) + (stand ? ' ' + T('A simple shape stands here until your model is ready.') : '');
    if (scene && !ui.why()) scene.set(ui.value()); tell();
  };
  ui.wire = (root, changed) => {
    g = root; tell = changed || tell; st = fresh(); fill();
    root.addEventListener('input', e => { const n = e.target.name; if (n === 'on') st.on = e.target.value; else if (n === 'custom') st.color = e.target.value; else { const m = { ph: ['plinth', 'h'], pw: ['plinth', 'w'], pd: ['plinth', 'd'], sy: ['shelf', 'y'], sw: ['shelf', 'w'], sd: ['shelf', 'd'] }[n]; if (!m) return; st[m[0]][m[1]] = num(e.target); } touched = true; paint(); });
    root.querySelectorAll('.pl-sw[data-c]').forEach(s => s.onclick = () => { st.color = s.dataset.c; touched = true; paint(); });
    paint();
  };
  ui.reset = () => { st = fresh(); fill(); paint(); };
  let was = '';
  ui.start = async () => {
    const w = w0(), l = look(), k = [w.height, w.width, w.depth, w.modelPath, l.photo, l.file && fkey(l.file)].join('|');
    if (!touched) { st = fresh(); fill(); } paint(); if (k === was || starting) return; was = k;
    if (scene) { scene.dispose(); scene = null; } starting = true;
    try { const s = await mountStand(g.querySelector('#plPv'), { h: +w.height || 30, w: +w.width || 0, d: +w.depth || 0, model: w.modelPath ? V.pubUrl(w.modelPath) : l.file ? URL.createObjectURL(l.file) : '', photo: l.photo || '' }); if (off) s.dispose(); else { scene = s; paint(); } }
    catch (e) { console.warn('where it stands', e); g.querySelector('#plPv').hidden = true; } finally { starting = false; }
  };
  ui.stop = () => { off = true; if (scene) scene.dispose(); scene = null; };
  return ui;
}
async function mountStand(box, o) {
  const THREE = await import('three');
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.outputColorSpace = THREE.SRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; box.append(r.domElement);
  const S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1.5, 0.05, 60), own = []; let dead = false, dirty = true;
  const mat = (c, ro = 0.9) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: ro }); own.push(m); return m; }, add = (geo, m, p = S) => { own.push(geo); const x = new THREE.Mesh(geo, m); x.castShadow = x.receiveShadow = true; p.add(x); return x; };
  const wall = add(new THREE.PlaneGeometry(24, 9), mat('#f1eee7', 1)); wall.position.set(0, 4.5, 0); wall.castShadow = false;
  const floor = add(new THREE.PlaneGeometry(24, 12), mat('#c9bda6', 0.85)); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 6); floor.castShadow = false;
  const skirt = add(new THREE.BoxGeometry(24, 0.09, 0.02), mat('#f7f2e8')); skirt.position.set(0, 0.045, 0.01);
  S.add(new THREE.HemisphereLight(0xffffff, 0xe4dccd, 1.9));
  const key = new THREE.DirectionalLight(0xfff8ee, 1.9); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 5; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02; Object.assign(key.shadow.camera, { left: -3.5, right: 3.5, top: 4.5, bottom: -2, near: 0.5, far: 14 }); S.add(key, key.target);
  // a person, 175 cm: a quiet shape, there only for the size
  const pc = document.createElement('canvas'); pc.width = 180; pc.height = 525; const x = pc.getContext('2d'); x.scale(3, 3); x.fillStyle = '#8d816d';
  const P = new Path2D('M30 0c5.4 0 8.4 4.4 8.4 10.4 0 4.3-1.6 8.2-4 10.300l.3 4.700c1.2 1.5 4.3 2.4 7.3 3.6 4.2 1.7 6 4.8 6.7 10.500l3.3 32c.5 5.5.2 12-.6 17.5-.5 3.2-4 3-4.2-.2l-1.7-15.3-3.2-19.5-.7 14.500c1.6 7 2.3 13 1.9 21l-1.4 36-1.5 41.500c1.3 2.5 3.3 4 3.3 6 0 1.5-1.3 2-3.4 2h-5.600c-1.6 0-2.2-.8-2.2-2.500l-1.2-46-1.7-32.5-1.7 32.5-1.2 46c0 1.7-.6 2.5-2.2 2.500H19.500c-2.1 0-3.4-.5-3.4-2 0-2 2-3.5 3.3-6L17.9 125.500l-1.4-36c-.4-8 .3-14 1.9-21l-.7-14.5-3.2 19.500L12.8 88.800c-.2 3.2-3.7 3.4-4.2.2-.8-5.5-1.1-12-.6-17.5l3.3-32c.7-5.7 2.5-8.8 6.7-10.5 3-1.2 6.1-2.1 7.3-3.600l.3-4.700c-2.4-2.1-4-6-4-10.300C21.6 4.4 24.6 0 30 0z'); x.fill(P);
  const pt = new THREE.CanvasTexture(pc); pt.colorSpace = THREE.SRGBColorSpace; own.push(pt); const pm = new THREE.MeshBasicMaterial({ map: pt, transparent: true, opacity: 0.55, depthWrite: false }); own.push(pm);
  const man = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 1.75), pm); own.push(man.geometry); S.add(man);
  // the work: its model, its photo standing up, or a plain vessel of its size
  const H = Math.max(0.02, o.h / 100); let W = (o.w || o.h * 0.55) / 100, D = (o.d || o.w || o.h * 0.55) / 100, flat = null; const thing = new THREE.Group(); S.add(thing);
  const vessel = () => { const p = [[0, 0], [0.3, 0], [0.34, 0.02], [0.44, 0.16], [0.5, 0.34], [0.49, 0.5], [0.42, 0.66], [0.27, 0.8], [0.19, 0.87], [0.19, 0.94], [0.25, 1], [0.21, 1], [0.15, 0.93], [0.15, 0.85]].map(a => new THREE.Vector2(...a)), c = new THREE.SplineCurve(p.slice(2, 11)).getPoints(48), m = mat('#b98463', 0.75); m.side = THREE.DoubleSide; const v = add(new THREE.LatheGeometry([...p.slice(0, 2), ...c, ...p.slice(11)], 64), m, thing); v.scale.set(W, H, D); };
  if (o.model) try { const raw = await V.loadModel(o.model, r); await V.polish(raw); const f = V.fitModel(THREE, raw, H); await V.lit(r, f.group, 0.55); f.group.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); W = f.size.x; D = f.size.z; thing.add(f.group); } catch (e) { console.warn('stand: model', e); vessel(); }
  else if (o.photo) { const t = await new THREE.TextureLoader().loadAsync(o.photo); t.colorSpace = THREE.SRGBColorSpace; own.push(t); W = H * t.image.width / t.image.height; D = 0.1; const m = mat('#ffffff', 1); m.map = t; m.side = THREE.DoubleSide; flat = add(new THREE.PlaneGeometry(W, H), m, thing); flat.position.y = H / 2; }
  else vessel();
  const base = new THREE.Group(); S.add(base); let th = 0, goal = 0, eye = null, want = null;
  const set = p => {
    for (const m of [...base.children]) { base.remove(m); m.geometry.dispose(); m.material.dispose(); }
    const block = (w, h, d, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: p.color || '#ece9e2', roughness: 0.82 })); m.castShadow = m.receiveShadow = true; m.position.set(0, y, z); base.add(m); };
    let y = 0, z = 0.55 + D / 2, half = W / 2, foot = z + D / 2;
    if (p.on === 'plinth') { const w = p.w / 100, h = p.h / 100, d = p.d / 100; z = 0.5 + Math.max(d, D) / 2; block(w, h, d, h / 2, z); y = h; half = Math.max(half, w / 2); foot = z + d / 2; }
    if (p.on === 'shelf') { const w = p.w / 100, h = p.h / 100, d = p.d / 100; z = Math.max(d / 2, D / 2 + 0.01); block(w, h, d, p.y / 100 - h / 2, d / 2); y = p.y / 100; half = Math.max(half, w / 2); foot = d; }
    thing.position.set(0, y, z); man.position.set(half + 0.55, 0.875, Math.max(0.5, Math.min(z, 1.2)));
    key.position.set(-1.8, y + H + 2.6, foot + 3.4); key.target.position.set(0, y, z);
    want = { l: -half - 0.3, r: half + 0.95, t: Math.max(1.9, y + H + 0.12), z }; if (!eye) eye = { ...want }; dirty = true;
  };
  const fit = () => { const w = box.clientWidth || 390, h = box.clientHeight || 260; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); dirty = true; }; const ro = new ResizeObserver(fit); ro.observe(box); fit();
  let px = null; const cv = r.domElement; cv.onpointerdown = e => { px = e.clientX; cv.setPointerCapture(e.pointerId); }; cv.onpointermove = e => { if (px === null) return; goal = Math.max(-0.75, Math.min(0.75, goal - (e.clientX - px) * 0.006)); px = e.clientX; dirty = true; }; cv.onpointerup = cv.onpointercancel = () => { px = null; };
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const loop = () => {
    if (dead) return; requestAnimationFrame(loop); if (!eye) return;
    const k = calm ? 1 : 0.18; let mv = Math.abs(goal - th) > 1e-4; th += (goal - th) * k; for (const a in want) { const d = want[a] - eye[a]; if (Math.abs(d) > 1e-4) mv = true; eye[a] += d * k; }
    if (!mv && !dirty) return; dirty = false;
    const tv = Math.tan(cam.fov * Math.PI / 360), lo = -0.22, hh = (eye.t - lo) / 2, dist = Math.max(hh * 1.06 / tv, (eye.r - eye.l) / 2 / tv / cam.aspect), cx = (eye.l + eye.r) / 2, cy = lo + hh, a = th - 0.16;
    cam.position.set(cx + Math.sin(a) * dist, cy + dist * 0.09, eye.z + Math.cos(a) * dist); cam.lookAt(cx, cy, eye.z); man.rotation.y = a; if (flat) flat.rotation.y = a; r.render(S, cam); box.classList.add('on');
  };
  set({ on: 'floor' }); eye = null; requestAnimationFrame(loop);
  return { set, dispose() { dead = true; ro.disconnect(); set({ on: 'floor' }); own.forEach(m => m.dispose()); r.dispose(); r.forceContextLoss(); cv.remove(); } };
}
export function placementSheet(ctx, w, done) {
  css(); const ui = placeUI(() => w); const save = p => { w.placement = p; ctx.commit(); ctx.drawWorks(); };
  ctx.sheet(T('Where does it stand?'), `<form class="st-form aw-form" id="plForm" novalidate>${ui.html}</form>`, (b, close) => {
    const sh = b.closest('.sh'), sv = sh.querySelector('[data-save]'), why = sh.querySelector('.m3why'), fix = () => { const m = ui.why(); sv.disabled = !!m; why.textContent = m; };
    b.querySelector('form').onsubmit = e => { e.preventDefault(); sv.click(); };
    ui.wire(b.querySelector('form'), fix); ui.start();
    sv.onclick = () => { if (ui.why()) return; save(ui.value()); close(); if (done) done(); };
    sh.querySelector('[data-reset]').onclick = () => { save(null); close(); if (done) done(); };
  }, `<p class="m3why" role="status"></p><button type="button" class="btn f" data-save>${T('Save')}</button><button type="button" class="btn g" data-reset aria-label="${T('Use the usual pedestal')}">${T('Reset')}</button>`, () => ui.stop());
}

// --- video: read, choose the part and the still, made small on this phone --------------------------------------------------------
const until = (el, ok, ms = 12000) => new Promise((res, no) => { const end = f => () => { clearTimeout(t); el.removeEventListener(ok, a); el.removeEventListener('error', b); f(); }, a = end(res), b = end(() => no(new Error('video'))), t = setTimeout(b, ms); el.addEventListener(ok, a); el.addEventListener('error', b); });
const freshVideo = async file => { const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; const u = URL.createObjectURL(file); v.src = u; v.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:.01;pointer-events:none;z-index:-1'; v.done = () => { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); URL.revokeObjectURL(u); }; document.body.append(v); try { if (v.readyState < 1) await until(v, 'loadedmetadata'); if (!v.videoWidth) throw new Error('video'); } catch (e) { v.done(); throw e; } return v; };
async function lengthOf(v) { if (Number.isFinite(v.duration)) return v.duration; v.currentTime = 1e7; await until(v, 'durationchange', 4000).catch(() => {}); const d = v.duration; v.currentTime = 0; return Number.isFinite(d) ? d : 0; }      // (a film some recorders write says its length only at its end)
export async function readVideo(file) { const v = await freshVideo(file); try { return { w: v.videoWidth, h: v.videoHeight, seconds: await lengthOf(v) }; } finally { v.done(); } }
const seek = async (v, t) => { const p = until(v, 'seeked', 8000); v.currentTime = t; await p; if (v.readyState < 2) await until(v, 'canplay', 4000).catch(() => {}); };
// a few frames across the part that will be shown; the first one that isn't black or blank is the one offered
export async function stills(file, n = 5, from = 0, len = 0) {
  const v = await freshVideo(file), out = [];
  try {
    await v.play().then(() => v.pause()).catch(() => {});            // (an iPhone draws a frame only from a video that has played)
    const L = len || (await lengthOf(v)) || 1, k = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k); const x = c.getContext('2d', { willReadFrequently: true });
    for (let i = 0; i < n; i++) {
      await seek(v, from + L * (n === 1 ? 0.2 : 0.06 + 0.86 * i / (n - 1))); x.drawImage(v, 0, 0, c.width, c.height);
      const s = document.createElement('canvas'); s.width = s.height = 16; const y = s.getContext('2d'); y.drawImage(c, 0, 0, 16, 16); const d = y.getImageData(0, 0, 16, 16).data; let m = 0, q = 0; for (let j = 0; j < 256; j++) { const g = (d[4 * j] + d[4 * j + 1] + d[4 * j + 2]) / 3; m += g; q += g * g; } m /= 256;
      out.push({ blob: await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.88)), plain: Math.sqrt(Math.max(0, q / 256 - m * m)) < 6 });
    }
  } finally { v.done(); }
  return out;
}
// what a file is, by its first bytes: its name and its declared type prove nothing
const headOf = async f => new TextDecoder('latin1').decode(await f.slice(0, 12).arrayBuffer());
const isFilm = h => ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(h.slice(4, 8));
const RECS = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.4D401F,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs="avc1.42E01E,mp4a.40.2"'];
export const recorder = () => (window.MediaRecorder && HTMLCanvasElement.prototype.captureStream && window.AudioContext && RECS.find(m => MediaRecorder.isTypeSupported(m))) || '';
// an MP4 every phone plays already (H.264), read from the file's own first and last bytes: a 4K or HEVC film from an iPhone is not
async function playsAnywhere(file) {
  const end = Math.min(file.size, 2 * MB), t = new TextDecoder('latin1'), a = t.decode(await file.slice(0, end).arrayBuffer()), b = t.decode(await file.slice(Math.max(0, file.size - end)).arrayBuffer());
  return a.slice(4, 8) === 'ftyp' && /avc1/.test(a + b) && !/hvc1|hev1|av01|vp09/.test(a + b);
}
export async function videoPlan(file, m) {
  const plain = await playsAnywhere(file).catch(() => false), can = !!recorder(), long = m.seconds > VIDEO.seconds + 1;
  if (long) return can ? 'cut' : 'long';
  if (plain && file.size <= VIDEO.aim && Math.max(m.w, m.h) <= 1100) return 'asis';
  if (can) return 'small';
  return plain && file.size <= VIDEO.max ? 'asis' : 'no';
}
// played once from `start`, drawn small and recorded as it plays: it takes as long as the video itself
async function shrinkVideo(file, m, start, len, ac, say) {
  const v = await freshVideo(file); let raf = 0, watch;
  try {
    if (ac.state !== 'running') await Promise.race([ac.resume().catch(() => {}), new Promise(r => setTimeout(r, 1500))]);
    const k = Math.min(1, VIDEO.long / Math.max(m.w, m.h)), c = document.createElement('canvas'); c.width = Math.max(2, Math.round(m.w * k / 2) * 2); c.height = Math.max(2, Math.round(m.h * k / 2) * 2); const x = c.getContext('2d', { alpha: false });
    await seek(v, start); x.drawImage(v, 0, 0, c.width, c.height);
    v.muted = false; const out = ac.createMediaStreamDestination(); ac.createMediaElementSource(v).connect(out);      // (the sound goes to the recording, not to the room)
    const audio = 128000, rec = new MediaRecorder(new MediaStream([...c.captureStream(30).getVideoTracks(), ...out.stream.getAudioTracks()]), { mimeType: recorder(), audioBitsPerSecond: audio, videoBitsPerSecond: Math.round(Math.max(500000, Math.min(6e6, VIDEO.aim * 0.86 * 8 / len - audio))) });
    const parts = []; rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    const over = new Promise((ok, no) => { rec.onstop = ok; rec.onerror = e => no(e.error || new Error('recorder')); });
    const blob = await new Promise((ok, no) => {
      let last = -1, still = 0, fin = false; const stop = () => { if (fin) return; fin = true; clearInterval(watch); v.pause(); if (rec.state === 'paused') rec.resume(); if (rec.state !== 'inactive') rec.stop(); over.then(() => ok(new Blob(parts, { type: 'video/mp4' })), no); };
      const draw = () => { if (fin) return; x.drawImage(v, 0, 0, c.width, c.height); say(Math.min(1, (v.currentTime - start) / len)); if (v.currentTime >= start + len) return stop(); raf = requestAnimationFrame(draw); };
      v.onended = stop; v.onerror = () => no(new Error('video'));
      // (the phone was put away: the recording waits with the video, and goes on when the page is back)
      watch = setInterval(() => { if (fin) return; if (document.hidden) { if (rec.state === 'recording') { rec.pause(); v.pause(); } still = 0; return; } if (rec.state === 'paused') { rec.resume(); v.play().catch(() => {}); } still = v.currentTime === last ? still + 1 : 0; last = v.currentTime; if (still > 40) { fin = true; clearInterval(watch); try { rec.stop(); } catch {} no(new Error('stalled')); } }, 500);
      v.play().then(() => { rec.start(1000); draw(); }, no);
    });
    if (blob.size < 2000 || (await headOf(blob)).slice(4, 8) !== 'ftyp') throw new Error('empty');
    return { blob, w: c.width, h: c.height };
  } finally { cancelAnimationFrame(raf); clearInterval(watch); v.done(); }
}
const manSvg = (x, floor) => `<g transform="translate(${x} ${floor - 175})" fill="#8d816d" opacity=".5"><path d="M30 0c5.4 0 8.4 4.4 8.4 10.4 0 4.3-1.6 8.2-4 10.300l.3 4.700c1.2 1.5 4.3 2.4 7.3 3.6 4.2 1.7 6 4.8 6.7 10.500l3.3 32c.5 5.5.2 12-.6 17.5-.5 3.2-4 3-4.2-.2l-1.7-15.3-3.2-19.5-.7 14.500c1.6 7 2.3 13 1.9 21l-1.4 36-1.5 41.500c1.3 2.5 3.3 4 3.3 6 0 1.5-1.3 2-3.4 2h-5.600c-1.6 0-2.2-.8-2.2-2.500l-1.2-46-1.7-32.5-1.7 32.5-1.2 46c0 1.7-.6 2.5-2.2 2.500H19.500c-2.1 0-3.4-.5-3.4-2 0-2 2-3.5 3.3-6L17.9 125.500l-1.4-36c-.4-8 .3-14 1.9-21l-.7-14.5-3.2 19.500L12.8 88.800c-.2 3.2-3.7 3.4-4.2.2-.8-5.5-1.1-12-.6-17.5l3.3-32c.7-5.7 2.5-8.8 6.7-10.5 3-1.2 6.1-2.1 7.3-3.600l.3-4.700c-2.4-2.1-4-6-4-10.300C21.6 4.4 24.6 0 30 0z"/></g>`;
export const wallPicture = (pic, w, h) => { const vw = Math.max(330, w + 150, (h + 90) * 1.35), room = Math.max(vw / 1.6, h + 95), floor = room - 32, mid = Math.min(150, floor - h / 2 - 12), y = floor - Math.max(mid, h / 2 + 12) - h / 2, x = (vw - w - 90) / 2;
  return `<svg viewBox="0 0 ${vw} ${room}" role="img" aria-label="${T('{w} × {h} cm on the wall, beside a person', { w, h })}"><rect width="${vw}" height="${room}" fill="#EFEBE3"/><rect y="${floor}" width="${vw}" height="32" fill="#C9BDA6"/><rect y="${floor - 6}" width="${vw}" height="6" fill="#F7F2E8"/><rect x="${x + 2}" y="${y + 4}" width="${w}" height="${h}" fill="#6B5B43" opacity=".28"/><image href="${esc(pic)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none"/>${manSvg(x + w + 30, floor + 6)}</svg>`; };
const linkField = v => `<div><label>${T('Link to the full work')} <input name="link" value="${esc(v || '')}" type="text" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" dir="ltr" placeholder="vimeo.com/…"></label><p class="m small" data-lk>${T('Optional. Visitors see up to 3 minutes here, then a link to the rest.')}</p></div>`;
export const linkBad = i => i.value.trim() && !safeLink(i.value) ? T('That link doesn’t look right. It starts with https, like https://vimeo.com/123.') : '';
const soundTog = on => `<label class="aw-tog"><span>${T('Visitors can turn the sound on')}<small>${T('It always starts silent.')}</small></span><input type="checkbox" name="sound" ${on ? 'checked' : ''}><i aria-hidden="true"></i></label>`;
// the video's part of the edit sheet (studio-page.js): its sound and its link; the file is changed in the flow below
export const videoFields = w => soundTog((w.video || {}).sound !== false) + linkField((w.video || {}).link);

export function videoFlow(ctx, back, old, done) {
  css();
  const d = ctx.defaults(), was = old && old.video || {}; let one, two, three, api, file = null, m = null, plan = '', from = 0, pics = [], at = 0, cover = null, ready = null, shown = '', run = 0;
  const len = () => m ? Math.min(m.seconds || VIDEO.seconds, VIDEO.seconds) : 0, still = () => plan === 'still', ratio = () => m ? m.h / m.w : 9 / 16;
  const $ = q => one.querySelector(q), src = () => { if (shown) URL.revokeObjectURL(shown); return shown = URL.createObjectURL(file); };
  const drawPics = () => { $('[data-stills]').hidden = pics.length < 2; $('.aw-stills').innerHTML = pics.map((p, i) => `<button type="button" role="radio" aria-checked="${i === at}" data-i="${i}" aria-label="${T('Still {n}', { n: i + 1 })}"><img alt="" src="${p.url}"></button>`).join(''); };
  const setStill = async i => { at = i; const mine = run; drawPics(); const p = await ctx.prepare(pics[i].blob, ctx.S.cloud ? 'blob' : 'data'); if (mine !== run || i !== at) return; cover = p; api.fix(); };
  const getPics = async () => {
    const mine = ++run; cover = null; api.fix(); $('.aw-stills').innerHTML = '';
    let got = []; try { got = await stills(file, 5, from, len()); } catch (e) { console.warn('stills', e); } if (mine !== run) return;
    pics.forEach(p => URL.revokeObjectURL(p.url)); pics = got.filter(p => p.blob).map(p => ({ ...p, url: URL.createObjectURL(p.blob) }));
    if (!pics.length) { plan = 'no'; return tell(); } await setStill(Math.max(0, pics.findIndex(p => !p.plain)));
  };
  const cutSay = () => { $('[data-cut] output').textContent = `${clock(from)} – ${clock(from + len())}`; };
  const tell = () => {
    const e = $('.aw-err'); e.textContent = plan === 'no' ? T('This browser can’t open or shrink that video. Save it as MP4 (H.264), up to 50 MB, and choose it again.') : plan === 'long' ? T('That video is {t} long, and this browser can’t cut it. Choose one of up to 3 minutes, and add a link to the full work below.', { t: clock(m.seconds) }) : '';
    $('.aw-film').hidden = !file || plan === 'no' || still(); $('[data-cut]').hidden = plan !== 'cut'; $('[data-stills]').hidden = plan === 'no' || plan === 'long' || pics.length < 2; $('[data-lead]').hidden = !!file;
    $('.aw-pick span').textContent = still() ? T('Choose a video') : plan === 'cut' || plan === 'long' ? T('Choose a shorter video') : file ? T('Choose another video') : T('Choose a video'); $('.aw-pick').classList.toggle('f', !file); $('.aw-pick').classList.toggle('g', !!file);
    $('[data-stillpv]').hidden = !still() || !cover; if (still() && cover) $('[data-stillpv] img').src = cover.thumb; api.fix();
  };
  const take = async f => {
    file = f; ready = null; m = null; from = 0; pics = []; run++; cover = null; plan = 'wait'; tell(); $('.aw-pick span').textContent = T('Opening the video…');
    try { m = await readVideo(f); plan = await videoPlan(f, m); } catch { plan = 'no'; } if (file !== f) return;
    if (plan !== 'no') { const v = $('video'); v.src = src(); v.currentTime = 0.01; const r = one.start; r.max = Math.max(0, Math.floor(m.seconds - VIDEO.seconds)); r.value = 0; $('[data-long]').textContent = T('Your video is {t} long. Up to 3 minutes play here: choose where they start.', { t: clock(m.seconds) }); cutSay(); }
    tell(); if (plan !== 'no' && plan !== 'long') getPics(); if (three) three.dataset.set = '';
  };
  const save = async () => {
    const link = safeLink(one.link.value), sound = two.sound.checked, w = num(three.width), h = Math.round(w * ratio() * 10) / 10;
    api.busy(true, T('Working…')); let ac = null;
    try {
      const target = old || { id: ctx.uid(), category: 'Video', kind: 'work', medium: '', depth: '', framed: 'no', check: null, placement: null };
      let vid;
      if (file && !still()) {
        const say = bar(api.progress);
        if (!ready) { if (plan === 'asis') ready = { blob: file, w: m.w, h: m.h }; else { ac = new AudioContext(); ready = await hold(() => shrinkVideo(file, m, from, len(), ac, p => say(T('Making it smaller on this phone…'), p))); } }
        if (ready.blob.size > VIDEO.max) throw new Error(T('That video is still over 50 MB. Choose a shorter one.'));
        const seconds = Math.round(len()), base = { w: ready.w, h: ready.h, seconds, sound, bytes: ready.blob.size };
        if (ctx.S.cloud) vid = { ...(await hold(async () => (await ctx.cloud()).putVideo(ready.blob, ready.kept || (ready.kept = {}), p => say(T('Sending the video…'), p)))), ...base };
        else vid = { src: URL.createObjectURL(ready.blob), ...base };
      } else if (still()) vid = { src: '', w: m.w, h: m.h, seconds: 0, sound: false, bytes: 0 };
      else vid = { ...was, sound };
      if (link) vid.link = link.href; else delete vid.link;
      Object.assign(target, { title: two.title.value.trim() || T('Untitled'), year: two.year.value.trim(), category: 'Video', kind: 'work', depth: '', width: w, height: h, video: vid, ...(cover ? { image: cover.image, thumb: cover.thumb } : {}) });
      if (cover) delete vid.poster;
      if (!old) ctx.S.works.unshift(target);
      ctx.commit(); ctx.drawWorks(); ctx.refreshCard(); api.busy(false);
      const here = api.open(); if (here) api.close(); ctx.toast(old ? T('Saved') : T('Added to your page')); if (done) done(); else if (here) ctx.showWorks();
    } catch (e) { console.warn('video', e); api.busy(false); const t = /^(video|stalled|empty|recorder)$/.test(e.message) || e instanceof DOMException ? T('The video couldn’t be made smaller here. Keep the page open while it works, and try again.') : e.message || T('That didn’t work.'); if (api.open()) api.err(t); else ctx.toast(t); }
    finally { if (ac) ac.close().catch(() => {}); }
    return false;
  };
  const sizeDraw = () => { const w = num(three.width) || 100, h = Math.round(w * ratio()); three.querySelector('.aw-wall').innerHTML = cover || old ? wallPicture(cover ? cover.thumb : old.thumb || old.image, w, h) : ''; three.querySelector('[data-h]').textContent = T('{w} × {h} cm. The height follows the video.', { w: Math.round(w), h }); };
  if (old && was.w) m = { w: was.w, h: was.h, seconds: was.seconds };
  api = stepSheet(ctx, [
    { title: old ? T('The video') : T('Your video'), html: `<p class="aw-lead" data-lead>${T('Up to 3 minutes. We make it light on your phone first, so it opens quickly for everyone.')}</p>
        <div class="aw-film" hidden><video muted playsinline preload="metadata"></video><button type="button" aria-label="${T('Play or pause')}"><i><svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></i></button></div><div class="aw-cover" data-stillpv hidden><span><img alt=""></span><p class="m small">${T('This still hangs on the wall, and the link opens the full work.')}</p></div>
        <div data-cut hidden class="aw-rng"><p class="aw-lead" data-long style="margin:0"></p><input type="range" name="start" min="0" max="0" step="1" value="0" aria-label="${T('Where it starts')}"><span><span class="m small">${T('What plays')}</span><output dir="ltr"></output></span></div>
        <div data-stills hidden><p class="aw-sub" style="margin-bottom:8px">${T('The still people see first')}</p><div class="aw-stills" role="radiogroup" aria-label="${T('The still people see first')}"></div></div>
        <label class="btn f aw-pick"><input type="file" accept="video/*" id="awVideo" class="vh"><span>${T('Choose a video')}</span></label><p class="aw-err" role="alert"></p>${linkField(was.link)}
        <div><button type="button" class="aw-txt" data-nofile>${T('No file? Use a still and a link')}</button><input type="file" accept="image/*" id="awStill" hidden></div>`,
      wire: (root, a) => { one = root;
        const v = $('video'), pb = $('.aw-film button'); pb.onclick = () => v.paused ? v.play().catch(() => {}) : v.pause(); v.onplay = () => pb.classList.add('on'); v.onpause = () => pb.classList.remove('on'); v.ontimeupdate = () => { if (plan === 'cut' && !v.paused && v.currentTime > from + VIDEO.seconds) v.pause(); };
        root.querySelector('#awVideo').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) take(f); };
        root.start.oninput = () => { from = +root.start.value; ready = null; v.pause(); v.currentTime = from; cutSay(); }; root.start.onchange = () => getPics();
        root.querySelector('.aw-stills').onclick = e => { const b = e.target.closest('button'); if (b) setStill(+b.dataset.i); };
        root.link.oninput = () => { const bad = linkBad(root.link), p = $('[data-lk]'); if (!bad) p.textContent = T('Optional. Visitors see up to 3 minutes here, then a link to the rest.'); a.fix(); }; root.link.onblur = () => { const bad = linkBad(root.link); if (bad) $('[data-lk]').textContent = bad; };
        const si = root.querySelector('#awStill'); $('[data-nofile]').onclick = () => si.click(); si.onchange = async () => { const f = si.files[0]; si.value = ''; if (!f) return; run++; const p = await ctx.prepare(f, ctx.S.cloud ? 'blob' : 'data').catch(() => null); if (!p) return a.err(T('This file couldn’t be read as a photo.')); file = null; pics = []; cover = p; m = { w: p.W, h: p.H, seconds: 0 }; plan = 'still'; tell(); root.link.focus(); }; },
      leave: () => { $('video').pause(); }, kept: () => !!(file || cover), gone: () => { if (shown) URL.revokeObjectURL(shown); pics.forEach(p => URL.revokeObjectURL(p.url)); },
      why: () => linkBad(one.link) || (plan === 'no' || plan === 'long' ? T('Choose a video to go on.') : plan === 'wait' || (file && !cover) ? T('Opening the video…') : still() ? (safeLink(one.link.value) ? '' : T('Add the link to the full work.')) : file || was.src || (old && was.link) ? '' : T('Choose a video to go on.')) },
    { title: T('About it'), html: `${field('title', T('Title'), old ? old.title : '', 'enterkeyhint="next"')}<div class="st-row yr">${field('year', T('Year'), old ? old.year : d.year || new Date().getFullYear(), 'inputmode="numeric" maxlength="4"')}</div><p class="m small" data-len></p>${soundTog(was.sound !== false)}`,
      wire: root => { two = root; }, enter: () => { two.querySelector('[data-len]').textContent = still() || !m || !m.seconds ? '' : T('Length: {t}', { t: clock(len()) }); two.querySelector('.aw-tog').hidden = still(); } },
    { title: T('Size on the wall'), html: `<div class="aw-wall"></div><p class="aw-say" data-h aria-live="polite" style="margin:0"></p><div class="aw-rng"><label>${T('Width, in centimetres')}<input name="width" inputmode="decimal" autocomplete="off"></label><input type="range" name="rw" min="30" max="500" step="5" aria-label="${T('Width, in centimetres')}"></div>`,
      wire: (root, a) => { three = root; root.rw.oninput = () => { root.width.value = root.rw.value; sizeDraw(); a.fix(); }; root.width.oninput = () => { root.rw.value = num(root.width); sizeDraw(); a.fix(); }; },
      enter: () => { if (!three.dataset.set) { three.dataset.set = '1'; three.width.value = old && +old.width || (ratio() > 1 ? 80 : 160); three.rw.value = three.width.value; } sizeDraw(); }, why: () => { const w = num(three.width); return w >= 10 && w <= 1000 && w * ratio() <= 1000 ? '' : T('Between 10 and 1000 cm.'); }, next: old ? T('Save') : T('Add to my page'), leave: save },
  ], back);
}
