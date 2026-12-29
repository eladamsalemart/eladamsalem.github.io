// Adding a work: first what it is (for the wall, a video, a sculpture or object), then only that one's own steps. The studio's page and
// "Bring work in" both start here. A wall work goes on as it always did (studio-page.js); this file holds the other two, the scan of a
// sculpture (photos all round, a video, a 3D file), where it stands, and making a video small on the phone before it is sent.
// The contract: studio/design/add-work-kinds/CONTRACT.md (and studio/design/sculpture-3d/CONTRACT.md for the 3D model itself).
import { t as T } from './i18n/i18n.js';
import * as V from './space/viewer3d.js';                 // (small: three.js is read only when a 3D view is drawn)
import { safeLink, clock, videoMark, PHOTOS_MOST } from './work-kinds.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// --- "it reached us" (owner, 28.12: whoever sends something is told it was taken): one sheet for all of it, shown only once the server has it
// (the exhibition itself is up as soon as it is saved; only the 3D tour takes time)
export const upNow = approved => approved ? T('Your exhibition is on your page.') : T('Your exhibition will be seen once your page is approved.');
export const tourSent = approved => `${upNow(approved)} ${T('The virtual tour is now being built and checked, and will be added to it within a day. You can close the app.')}`;
const SENT = {
  tour: o => tourSent(o.approved),
  show: () => T('Your exhibition was sent for review. The answer will appear here; you can close the app.'),
  page: () => T('Your page was sent for review. We’ll write here if anything should change; you can close the app.'),
  model: () => T('Your sculpture was sent. It’s now being built in 3D, usually within an hour; you can close the app.'),
};
export function sentSheet(what, o = {}) {
  document.querySelectorAll('.sent-back').forEach(x => x.remove());
  if (!document.getElementById('sentCss')) { const s = document.createElement('style'); s.id = 'sentCss';
    s.textContent = '.sent-back{position:fixed;inset:0;z-index:160;background:rgba(20,18,14,.5);display:flex;align-items:flex-end;justify-content:center}.sent{width:100%;max-width:430px;box-sizing:border-box;background:var(--paper,#fbfaf6);color:var(--ink,#1b1a17);border-radius:18px 18px 0 0;padding:24px 20px calc(20px + env(safe-area-inset-bottom,0px));display:grid;gap:12px}.sent b{font-family:var(--serif,serif);font-size:22px}.sent p{margin:0;font-size:17px;line-height:1.5}.sent .btn{min-height:48px;width:100%;justify-content:center;box-sizing:border-box}.sent .sent-b{display:grid;gap:10px}';
    document.head.append(s); }
  const el = document.createElement('div'); el.className = 'sent-back';
  el.innerHTML = `<div class="sent" role="alertdialog" aria-modal="true" aria-labelledby="sentT" aria-describedby="sentP"><b id="sentT">${what === 'no' ? T('Not sent') : T('Sent', null, 'sheet')}</b><p id="sentP">${what === 'no' ? T('It wasn’t sent. Check the connection and try again.') : SENT[what](o)}</p><div class="sent-b">${what === 'tour' ? `<a class="btn g" href="#/studio/preview">${T('See it on my page')}</a>` : ''}<button type="button" class="btn f">${T('OK', null, 'sheet')}</button></div></div>`;
  document.body.append(el);
  el.querySelectorAll('a').forEach(a => a.addEventListener('click', () => el.remove()));
  const ok = el.querySelector('button'); ok.onclick = () => el.remove(); ok.focus({ preventScroll: true });
}
// after a save that sends something: told once the server has it; if it didn't arrive, taken back (`undo`) and said
export const sentWhen = (saving, what, undo) => Promise.resolve(saving).then(ok => { if (ok === false) { if (undo) undo(); sentSheet('no'); } else sentSheet(what); });
const MB = 1048576;
export const VIDEO = { seconds: 180, long: 1080, aim: 20 * MB, max: 50 * MB };
// a walk through an exhibition, for its 3D tour: the server reads its frames, so it stays 1080p and as close to the storage's 50 MB a file as is safe; no sound
export const WALKTHROUGH = { seconds: 180, long: 1920, aim: 46 * MB, max: 49 * MB, mute: true };
// a scan's photos, as measured on 27.12 (one matte piece, a patterned cloth): under `least` they don't line up, and the work is shown with its
// photos; from `least` it is built and may come out rough; `good` is what is asked for; from `better` it is sharper; `most` is kept. With few
// photos one round at one height works better than three. (the server's own least is in space/sculpt3d/recon.py)
export const SCAN = { least: 8, good: 12, better: 16, most: 60, seconds: 60, fileMB: 50 };          // (50 MB a file is what the storage takes)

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
.aw-ways summary{color:var(--ink)}.aw-ways .ed-src{margin:0;border-top:1px solid var(--line)}html[dir=rtl] .aw-ways .ed-src>*{text-align:right;padding:10px 2px 10px 28px}html[dir=rtl] .aw-ways .ed-src>*::after{content:"←";right:auto;left:4px}
.bf{display:grid;gap:14px;padding-bottom:8px}.bf p{margin:0}.bf form{display:grid;gap:10px}.bf .btn{width:100%;min-height:52px;justify-content:center;font-size:16px;position:relative;cursor:pointer}.bf details p{color:var(--ink)}.bf input[type=file]{position:absolute;inset:0;opacity:0;width:100%;height:100%}
.bf-h{display:flex;justify-content:space-between;align-items:center;gap:12px;font:600 16px var(--sans)}.bf-h button{min-height:44px;padding:0;border:0;background:none;color:var(--ink);font:600 15px var(--sans);text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.bf-g{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px 8px}.bf-g label{position:relative;display:grid;gap:4px;align-content:start;cursor:pointer;min-width:0}.bf-g input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer;z-index:1}.bf-g .p::after{content:"";position:absolute;top:6px;inset-inline-start:6px;width:22px;height:22px;box-sizing:border-box;border:1.5px solid #1b1a17;background:#fbfaf6}.bf-g label:has(:checked) .p::after{background:#1b1a17 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='none' stroke='%23fff' stroke-width='2.4'%3E%3Cpath d='M4.5 10.5l4 4 7-8'/%3E%3C/svg%3E") center/contain}.bf-g input:focus-visible+.p{outline:3px solid var(--dot);outline-offset:3px}
.bf-g .p{position:relative;display:grid;place-items:center;aspect-ratio:1;background:var(--card);overflow:hidden;color:var(--muted)}.bf-g img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.bf-g label:has(:checked) .p{box-shadow:0 0 0 2px var(--wall),0 0 0 4px var(--ink)}.bf-g .n{font:500 13.5px/1.3 var(--sans);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
[data-scan]:not([hidden]){display:grid;gap:14px}[data-scan] p{margin:0}[data-scan]>:empty{display:none}
.ps-g{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.ps-t{position:relative;aspect-ratio:1;background:var(--card);overflow:hidden}.ps-t>img,.ps-t>.ps-m{position:absolute;inset:0;width:100%;height:100%}.ps-t>img{object-fit:cover}.ps-m{padding:0;border:0;background:none;cursor:pointer;-webkit-user-select:none;user-select:none}.ps-t.main{box-shadow:0 0 0 2px var(--wall),0 0 0 4px var(--ink)}.ps-t em{position:absolute;top:0;inset-inline-start:0;padding:4px 8px;background:var(--ink);color:var(--wall);font:600 13px/1.3 var(--sans);font-style:normal;pointer-events:none}
.ps-x,.ps-h{position:absolute;width:44px;height:44px;padding:0;border:0;background:none;display:grid;place-items:center;cursor:pointer}.ps-x{top:0;inset-inline-end:0}.ps-h{bottom:0;inset-inline-end:0;touch-action:none;cursor:grab}.ps-x span,.ps-h span{width:26px;height:26px;display:grid;place-items:center;background:rgba(27,26,23,.72);color:#fff;font:400 17px/1 var(--sans)}.ps-t.drag{opacity:.6}.ps-add{display:grid;place-items:center;border:2px dashed var(--edge);background:none;cursor:pointer;font:600 14px/1.3 var(--sans);text-align:center;color:var(--ink);padding:6px}.ps-add input{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer}.st-form .ps-add{gap:0}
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

// --- from elsewhere: Drive, a website, Instagram's own file, the same three ways a painting has -----------------------------------------
// want: 'video' (one film for a video work), 'scan' (pictures of a sculpture and one video), 'model' (a ready 3D file). What is chosen comes
// here as files, exactly as if it had been picked on this phone, and goes through the same steps.
const FROM = {
  video: () => [['drive', 'Google Drive', T('Choose a video, or paste a shared link.')], ['site', T('Your website'), T('We find the videos on it.')], ['ig', 'Instagram', T('Choose from your videos there.')]],
  scan: () => [['drive', 'Google Drive', T('Choose photos and a video, or paste a folder link.')], ['site', T('Your website'), T('We find the pictures and videos on it.')], ['ig', 'Instagram', T('Choose from your posts.')]],
  model: () => [['drive', 'Google Drive', T('Choose a 3D file, or paste a shared link.')]],
};
const waysHtml = want => `<details class="aw-more aw-ways" data-ways open><summary>${T('Or bring it from somewhere else')}</summary><div class="ed-src">${FROM[want]().map(([k, n, s]) => `<button type="button" data-from="${k}"><b>${n}</b><span>${s}</span></button>`).join('')}</div></details>`;
const FILM = '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M3.500 5.500h17v13h-17zM10 9.200v5.600l4.800-2.800z"/></svg>', SOLID = '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 20 7.500v9L12 21l-8-4.500v-9zM4 7.500 12 12l8-4.500M12 12v9"/></svg>';
export function bringSheet(ctx, want, way, give, opt = {}) {
  css(); const scan = want === 'scan', name = FROM[want]().find(([k]) => k === way)[1]; let m = null, found = [], gone = false, urls = [], io = null;
  const cap = `<p class="m small">${T('Up to 50 MB a file this way. A bigger one: save it to your phone or computer, and choose it there.')}</p>`;
  const HTML = {
    drive: () => `<p>${T('Open Studio sees only what you choose.')}</p><button type="button" class="btn f" data-picker>${T('Choose from Google Drive')}</button>
      <details class="aw-more"><summary>${T('Or paste a shared link')}</summary><form novalidate><p class="small">${T('A file or a folder, shared as <b>Anyone with the link</b>.')}</p><input name="url" dir="ltr" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://drive.google.com/…" aria-label="${T('Google Drive link')}"><button type="submit" class="btn g">${T('Find it')}</button>${cap}</form></details>`,
    site: () => `<form novalidate><label>${T('Website address')}<input name="url" dir="ltr" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="yourname.com" value="${esc((ctx.S.artist || {}).link || '')}"></label><button type="submit" class="btn f">${scan ? T('Find pictures') : T('Find videos')}</button>${scan ? '' : `<p class="m small">${T('YouTube and Vimeo don’t let a video be copied. Paste its page here, and its link goes with the work.')}</p>`}${cap}</form>`,
    ig: () => `<p class="small">${T('In the Instagram app, <b>Settings → Accounts Centre → Your information and permissions → Download your information</b>, choose <b>Some of your information → Posts</b>, format <b>JSON</b>. Instagram emails you a file (.zip); choose it here.')}</p><label class="btn f"><input type="file" accept=".zip,application/zip" data-zip><span>${T('Choose the Instagram file')}</span></label>`,
  };
  const honest = scan && !opt.pics ? `<p class="aw-note">${T('For 3D: pictures of this one piece from all the way round, {n} or more, or a video. Pictures of different works don’t join.', { n: SCAN.good })}${opt.few && way !== 'drive' ? ' ' + T('Only a few? Bring them: it is shown with its photo.') : ''}</p>` : '';
  const close = ctx.sheet(name, `<div class="bf st-form">${honest}<div data-way style="display:grid;gap:14px">${HTML[way]()}</div><p class="aw-err" role="alert"></p><div data-found aria-live="polite" style="display:grid;gap:12px"></div><div data-pg></div></div>`, b => {
    const $ = q => b.querySelector(q), sh = b.closest('.sh'), go = sh.querySelector('[data-bring]'), why = sh.querySelector('.m3why'), err = m0 => { $('.aw-err').textContent = m0 || ''; }, box = $('[data-found]');
    ctx.cloud().then(x => { m = x; if (way === 'drive') x.prepareDrive().catch(() => {}); });
    const picks = () => [...box.querySelectorAll('input:checked')].map(i => found[+i.value]);
    const fix = () => { const l = picks(), v = l.filter(x => x.type === 'video').length, over = scan && (v > 1 || l.length - v > (opt.pics || SCAN.most)); go.disabled = !l.length || over; why.textContent = over ? (v > 1 ? T('One video at a time.') : T('{n} photos at most.', { n: opt.pics || SCAN.most })) : ''; go.textContent = scan && l.length > 1 ? T('Bring in {n}', { n: l.length }) : T('Bring it in'); const a = $('[data-all]'); if (a) a.textContent = l.length === found.length ? T('Choose none') : T('Choose all'); };
    const show = (items, link) => {
      if (opt.pics) items = items.filter(x => x.type === 'image'); found = items; err(''); urls.forEach(u => URL.revokeObjectURL(u)); urls = []; if (io) io.disconnect();
      if (!items.length) { const l = !scan && safeLink(link); box.innerHTML = l ? `<p class="aw-note">${T('That video plays from {host}, and can’t be copied here. Its link can go with the work, with a still you choose.', { host: `<bdi>${esc(l.host)}</bdi>` })}</p><button type="button" class="btn f" data-link>${T('Use this link')}</button>` : `<p>${T('Nothing found there.')}</p>`; const u = $('[data-link]'); if (u) u.onclick = () => { close(); if (opt.link) opt.link(l.href); }; return fix(); }
      box.innerHTML = `<div class="bf-h"><span>${T('Found {n}', { n: items.length })}</span>${scan && items.length > 1 ? '<button type="button" data-all></button>' : ''}</div><div class="bf-g">${items.map((x, i) => `<label><input type="${scan ? 'checkbox' : 'radio'}" name="bf" value="${i}" ${items.length === 1 ? 'checked' : ''}><span class="p" data-p="${i}">${x.type === 'model' ? SOLID : x.type === 'video' ? FILM : ''}${x.thumb ? `<img src="${esc(x.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}${x.type === 'video' ? videoMark(0) : ''}</span><span class="n"><bdi>${esc(x.title || x.name || '')}</bdi></span></label>`).join('')}</div>`;
      // (the pictures inside Instagram's file are taken out of it only as they come into view)
      io = new IntersectionObserver(es => es.forEach(async e => { if (!e.isIntersecting) return; io.unobserve(e.target); const x = found[+e.target.dataset.p]; if (!x || !x.blob || x.type !== 'image') return; try { const bl = x.blob.async ? await x.blob.async('blob') : x.blob, u = URL.createObjectURL(bl); urls.push(u); const im = document.createElement('img'); im.alt = ''; im.src = u; if (!gone) e.target.prepend(im); } catch { /* a tile without its picture */ } }), { rootMargin: '200px' });
      box.querySelectorAll('[data-p]').forEach(e => io.observe(e)); box.onchange = fix;
      const a = $('[data-all]'); if (a) a.onclick = () => { const on = box.querySelectorAll('input:checked').length < found.length; box.querySelectorAll('input').forEach(i => { i.checked = on; }); fix(); }; fix(); box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    const kind = x => x.video || isVid({ type: (x.blob || {}).type || '', name: x.name || '' }) ? 'video' : /\.(glb|usdz|obj)$/i.test(x.name || '') ? 'model' : 'image';
    const ask = async (btn, label, fn) => { const t = btn.textContent; btn.disabled = true; btn.textContent = label; err(''); try { m = m || await ctx.cloud(); await fn(); } catch (e) { if (!gone) { show([]); box.innerHTML = ''; err(e.message || T('That didn’t work.')); } } btn.disabled = false; btn.textContent = t; };
    const form = $('form'); if (form) form.onsubmit = e => { e.preventDefault(); const u = form.url.value.trim(); if (!u) return form.url.focus(); ask(form.querySelector('button'), T('Looking…'), async () => { const d = await m.find(way, u, want); if (!gone) show(d.items || [], d.link); }); };
    // (Google's window opens straight from the tap, or the phone blocks it)
    const pk = $('[data-picker]'); if (pk) pk.onclick = () => { if (!m) return; const p = m.fromDrive((i, n) => { pk.textContent = T('Bringing {i} of {n} from Drive…', { i, n }); }, want); ask(pk, T('Choose from Google Drive'), async () => { const l = (await p).map(x => ({ ...x, type: kind(x) })).filter(x => opt.pics ? x.type === 'image' : want === 'model' ? x.type === 'model' : want === 'video' ? x.type === 'video' : x.type !== 'model'); if (gone || !l.length) return; close(); give(l.map(asFile)); }); };
    const z = $('[data-zip]'); if (z) z.onchange = () => { const f0 = z.files[0]; z.value = ''; if (!f0) return; ask(z.parentElement.querySelector('span'), T('Opening the Instagram file…'), async () => { let l; try { l = await m.fromInstagramZip(f0, want); } catch { throw new Error(T('That file couldn’t be read: choose the .zip Instagram sent (JSON format).')); } l = l.map(x => ({ ...x, type: kind(x) })).filter(x => want !== 'video' || x.type === 'video'); if (!gone) show(l); }); };
    go.onclick = async () => {
      const l = picks(); if (!l.length) return; const say = bar($('[data-pg]')), out = []; let lost = 0, last = ''; go.disabled = true; b.querySelectorAll('[data-way],[data-found]').forEach(e => { e.inert = true; }); err('');
      await hold(async () => { for (const [i, x] of l.entries()) {
        const label = l.length > 1 ? T('Bringing in {i} of {n}…', { i: i + 1, n: l.length }) : T('Bringing it in…'); say(label, i / l.length);
        try { out.push(x.blob ? asFile({ ...x, blob: x.blob.async ? await x.blob.async('blob') : x.blob }) : await m.fetchFile(x, p => say(label, (i + p) / l.length))); } catch (e) { lost++; last = e.message; }
        if (gone) return;
      } });
      if (gone) return; $('[data-pg]').innerHTML = ''; b.querySelectorAll('[data-way],[data-found]').forEach(e => { e.inert = false; }); fix();
      if (!out.length) return err(last || T('That file couldn’t be fetched.'));
      close(); give(out); if (lost) ctx.toast(lost === 1 ? T('One file couldn’t be fetched.') : T('{n} files couldn’t be fetched.', { n: lost }));
    }; fix();
  }, `<p class="m3why" role="status"></p><button type="button" class="btn f" data-bring></button>`, () => { gone = true; if (io) io.disconnect(); urls.forEach(u => URL.revokeObjectURL(u)); }, () => close());
}
// (a file out of Instagram's zip has no type of its own: its name says it, and its first bytes are read again where it is used)
const asFile = x => new File([x.blob], x.name || 'file', { type: x.blob.type || (x.type === 'video' ? 'video/mp4' : x.type === 'image' ? 'image/jpeg' : ''), lastModified: 0 });

// --- photos only: the first is the main one, the small square everywhere ---------------------------------------------------------
// `list` is kept in place: [{ image, thumb, file? }], the main one first. A tap makes a photo the main one, the grip moves it, × takes it out.
export function photoStrip(ctx, box, list, changed = () => {}) {
  const most = ctx.S.cloud ? PHOTOS_MOST : 4, blank = () => list.some(x => !x.thumb); let chain = Promise.resolve();
  const draw = () => {
    box.innerHTML = `<div class="ps-g">${list.map((x, i) => `<div class="ps-t${i ? '' : ' main'}" data-i="${i}">${x.thumb ? `<img src="${esc(x.thumb)}" alt="" draggable="false">` : ''}<button type="button" class="ps-m" aria-pressed="${!i}" aria-label="${i ? T('Make photo {n} the main one', { n: i + 1 }) : T('Photo {n}, the main one', { n: 1 })}"></button>${i ? '' : `<em>${T('Main')}</em>`}${list.length > 1 ? `<button type="button" class="ps-x" aria-label="${T('Remove photo {n}', { n: i + 1 })}"><span>×</span></button><button type="button" class="ps-h" aria-label="${T('Move photo {n}: drag, or use the arrow keys', { n: i + 1 })}"><span>⠿</span></button>` : ''}</div>`).join('')}${list.length < most ? `<label class="ps-t ps-add"><input type="file" accept="image/*" multiple><span>${list.length ? T('+ Add photos') : T('Choose photos')}</span></label>` : ''}</div>`;
    changed();
  };
  const move = (i, j) => { if (j < 0 || j >= list.length || i === j) return false; list.splice(j, 0, list.splice(i, 1)[0]); return true; };
  const add = files => {
    for (const file of files.filter(x => !isVid(x)).slice(0, most - list.length)) {
      const x = { image: '', thumb: '', file }; list.push(x);
      chain = chain.then(() => ctx.prepare(file, ctx.S.cloud ? 'blob' : 'data')).then(p => { x.image = p.image; x.thumb = p.thumb; }, () => { const i = list.indexOf(x); if (i >= 0) list.splice(i, 1); }).then(() => { if (box.isConnected) draw(); });
    }
    draw(); return chain;
  };
  box.onchange = e => { const l = [...e.target.files]; e.target.value = ''; add(l); };
  box.onclick = e => { const t = e.target.closest('.ps-t[data-i]'); if (!t) return; const i = +t.dataset.i; if (e.target.closest('.ps-x')) { list.splice(i, 1); draw(); } else if (e.target.closest('.ps-m') && move(i, 0)) { draw(); box.querySelector('.ps-m').focus({ preventScroll: true }); } };
  box.onkeydown = e => { const h = e.target.closest('.ps-h'); if (!h || !/^Arrow/.test(e.key)) return; e.preventDefault(); const i = +h.closest('.ps-t').dataset.i, fwd = (e.key === 'ArrowDown') || (e.key === 'ArrowRight') !== (document.documentElement.dir === 'rtl') && !/Up|Down/.test(e.key), j = i + (fwd ? 1 : -1); if (move(i, j)) { draw(); box.querySelectorAll('.ps-h')[j].focus(); } };
  box.onpointerdown = e => {
    const h = e.target.closest('.ps-h'); if (!h) return; e.preventDefault(); let t = h.closest('.ps-t'), i = +t.dataset.i; t.classList.add('drag');
    const over = m => { const o = document.elementsFromPoint(m.clientX, m.clientY).map(x => x.closest && x.closest('.ps-t[data-i]')).find(x => x && box.contains(x)); if (o && +o.dataset.i !== i && move(i, +o.dataset.i)) { i = +o.dataset.i; draw(); box.querySelectorAll('.ps-t')[i].classList.add('drag'); } };
    const up = () => { removeEventListener('pointermove', over); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); draw(); };
    addEventListener('pointermove', over); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  };
  draw(); return { add, draw, ready: () => chain, blank };
}

// --- the scan: photos all round, a video, or a ready 3D file ----------------------------------------------------------------
const fkey = x => `${x.name}|${x.size}|${x.lastModified}`;
const WALK = (() => {      // (one slow round, the camera at the middle of the piece: the ones behind it are drawn first)
  const cam = a => { const x = 62 + Math.cos(a) * 52, y = 60 + Math.sin(a) * 20; return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><rect x="-6" y="-4.5" width="12" height="9" rx="1.5" fill="var(--wall)" stroke="#5F6499" stroke-width="1.4"/><circle r="2.2" stroke="#5F6499" stroke-width="1.4"/></g>`; }, at = Array.from({ length: 10 }, (_, i) => (i + 0.5) / 10 * 2 * Math.PI);
  return `<svg viewBox="0 0 124 112" fill="none" aria-hidden="true"><path d="M26 92h72l8 14H18z" fill="#EAE2D3"/><path d="M34 92l-4 14M50 92l-2 14M66 92v14M82 92l2 14M22 99h80" stroke="#C9BA9F" stroke-width="1.4"/><ellipse cx="62" cy="60" rx="52" ry="20" stroke="#5F6499" stroke-width="1.4" stroke-dasharray="1 5" stroke-linecap="round"/>${at.filter(a => Math.sin(a) < 0).map(cam).join('')}<g transform="translate(62 98) scale(2)"><path d="M-5-34h10l-1.5 5C12-25 15-17 13-9 11.5-3 8 0 6 0H-6c-2 0-5.5-3-7-9-2-8 1-16 9.5-20z" fill="#B9774F"/><path d="M2-29C10-25 12-17 10.5-9 9-3 7 0 5 0h1c2 0 5.5-3 7-9 2-8-1-16-9.5-20z" fill="#7F4A2E" opacity=".55"/></g>${at.filter(a => Math.sin(a) >= 0).map(cam).join('')}</svg>`;
})();
// photos and one video go together (both become pictures for the scan); a ready 3D file goes alone. Each tab keeps its own files for as
// long as the sheet is open, and `prev` brings back the ones of a scan that didn't get through.
const isVid = f => /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm)$/i.test(f.name);
const unsent = new Map();
function scanUI(ctx, few, prev) {
  const cloud = !!ctx.S.cloud, { least: mn, good, better, most: mx } = SCAN, ACC = { photos: 'image/*', video: 'video/*', model: '.glb,.usdz,.obj,model/gltf-binary' };
  const st = { src: 'photos', photos: [], video: null, model: null, resume: {}, ...(prev || {}) }, thumbs = new Map(), errs = {};
  const TIPS = {
    photos: `<div class="aw-walk">${WALK}<ul><li>${T('{n} photos, one slow round, close together', { n: good })}</li><li>${T('The camera at the middle of the piece')}</li><li>${T('Soft light, and a patterned cloth or a newspaper under it')}</li></ul></div>`,
    video: `<div class="aw-walk">${WALK}<ul><li>${T('Up to a minute, and 50 MB')}</li><li>${T('One slow round, the camera at the middle of the piece')}</li></ul></div>`,
    model: `<p class="aw-lead">${T('From a scanner app on your phone, such as Scaniverse or Polycam.')} <span class="m">${T('GLB, USDZ or OBJ, up to 50 MB.')}</span></p>`,
  };
  const TABS = [['photos', T('Photos')], ['video', T('A video')], ['model', T('A 3D file')]];
  st.html = `<div data-scan><fieldset class="m3src"><legend class="vh">${T('Where to start')}</legend><div class="m3seg" role="radiogroup">${TABS.map(([k, l]) => `<label><input type="radio" name="src" value="${k}" ${k === st.src ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></fieldset>
    <div data-tips></div><p class="m small" data-both>${T('The easy way: one slow video round it. A second round from higher up makes it sharper.')}</p><label class="btn g aw-pick"><input type="file" id="m3file" class="vh"><span></span></label><div data-waysbox></div>${few ? `<button type="button" class="aw-txt" data-toonly>${T('Can’t photograph it all the way round? Add photos only')}</button><p class="m small" data-no3>${T('With photos only it is on your page, but not in a virtual exhibition: that needs its 3D.')}</p>` : ''}<div class="m3sel" hidden></div><p class="aw-note" data-few hidden></p>
    <details class="aw-more" data-shine><summary>${T('Shiny or glazed?')}</summary><p>${T('Shine mirrors the room and confuses the scan. Keep windows and lamps out of its reflection; a video copes with it better than photos.')}</p></details><p class="aw-err" role="alert"></p></div>${few ? `<div data-only hidden style="display:grid;gap:14px"><p class="aw-lead" style="margin:0">${T('Tap a photo to make it the main one: the small square among your works. The others open with the work.')}</p><p class="m small" style="margin:0">${T('With photos only it is on your page, but not in a virtual exhibition: that needs its 3D.')}</p><div data-strip></div><div data-ways2>${cloud ? waysHtml('scan') : ''}</div><button type="button" class="aw-txt" data-to3d>${T('Make it 3D instead')}</button></div>` : ''}`;
  // (photos only: the artist said so, or there are too few for 3D; `shots` are they, made ready, the main one first)
  st.only = false; st.shots = []; st.some = () => st.only || (st.kind() === 'photos' && !st.video && st.photos.length < mn);
  const scan = () => st.photos.length + (st.video ? 1 : 0);
  // what will be sent: the tab in front decides only between a 3D file and a scan
  st.kind = () => st.src === 'model' && (st.model || !scan()) ? 'model' : st.photos.length ? 'photos' : st.video ? 'video' : st.src;
  st.files = () => st.kind() === 'model' ? (st.model ? [st.model] : []) : [...st.photos, ...(st.video ? [st.video] : [])];
  st.kept = () => scan() > 0 || !!st.model || st.shots.length > 0;
  st.ready = () => !st.only && (st.kind() === 'model' ? !!st.model : st.photos.length <= mx && (!!st.video || st.photos.length >= mn));
  st.blocked = () => !cloud && st.kind() !== 'model';
  st.why = () => st.only ? (st.shots.length ? (st.shots.some(x => !x.thumb) ? T('Preparing…') : '') : T('Choose photos to go on.')) : st.ready() || (few && st.photos.length) ? '' : st.src === 'photos' ? (few ? T('Choose photos to go on.') : T('From {min} photos we can build it in 3D.', { min: mn })) : st.src === 'video' ? T('Choose a video to go on.') : T('Choose a 3D file to go on.');
  st.wire = (root, changed) => {
    const $ = q => root.querySelector(q), inp = $('#m3file'), lab = $('.aw-pick span'), pick = $('.aw-pick'), sel = $('.m3sel'), err = $('.aw-err'), fewEl = $('[data-few]');
    const chip = f => `<div class="aw-one"><div class="m3chip"><bdi>${esc(f.name)}</bdi><span dir="ltr">${Math.round(f.size / MB * 10) / 10} MB</span></div><button type="button" data-drop aria-label="${T('Remove {name}', { name: esc(f.name) })}">×</button></div>`;
    const draw = () => {
      const s = st.src, n = st.photos.length, v = !!st.video, mine = s === 'photos' ? n : st[s] ? 1 : 0, ok = v || n >= mn; err.textContent = errs[s] || ''; pick.classList.toggle('f', !mine); pick.classList.toggle('g', !!mine);
      root.querySelectorAll('.m3seg label').forEach((l, i) => { const k = TABS[i][0], c = k === 'photos' ? (n ? ` · ${n}` : '') : st[k] ? ' ✓' : ''; l.querySelector('span').textContent = TABS[i][1] + c; });
      lab.textContent = s === 'photos' ? (n ? T('Add more photos') : T('Choose photos')) : s === 'video' ? (v ? T('Choose another video') : T('Choose a video')) : mine ? T('Choose another file') : T('Choose a 3D file');
      fewEl.hidden = !(few && s !== 'model' && n && !ok) && !(st.blocked() && !few);
      fewEl.textContent = st.blocked() && !few ? T('In this demo studio, only a 3D file works. Photos and a video need your real artist account.') : T('It goes on your page with its photo. With {n} photos all the way round, or a video, we build it in 3D: add them now or any time.', { n: good });
      const bar = s === 'model' || !(n || v) ? '' : `<div class="m3cnt ${v || n >= good ? 'ok' : 'low'}" role="status"><b>${!v ? n === 1 ? T('1 photo') : T('{n} photos', { n }) : !n ? T('A video') : n === 1 ? T('1 photo and a video') : T('{n} photos and a video', { n })}</b><span>${!ok ? T('Shown with its photo') : n >= better || (v && n) ? T('Sharper 3D') : v || n >= good ? T('Enough for 3D') : T('May come out rough. {n} is safer', { n: good })}</span></div>
          <div class="m3meter" aria-hidden="true"><i style="width:${Math.min(100, (n + (v ? good : 0)) / (better * 1.25) * 100)}%"></i><u style="inset-inline-start:${good / (better * 1.25) * 100}%"></u></div>`;
      const own = s === 'photos' ? (n ? `<div class="m3grid">${st.photos.map((x, i) => { const t = thumbs.get(fkey(x)); return `<button type="button" class="m3th" data-i="${i}" data-k="${esc(fkey(x))}" aria-label="${T('Remove photo {n}', { n: i + 1 })}">${t ? `<img alt="" src="${t}">` : `<span>${i + 1}</span>`}<em aria-hidden="true">×</em></button>`; }).join('')}</div>` : '') : st[s] ? chip(st[s]) : '';
      const wb = $('[data-ways]'); if (wb) wb.open = !mine;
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
    const source = k => { st.src = k; $('[data-tips]').innerHTML = TIPS[k]; $('[data-shine]').hidden = $('[data-both]').hidden = k === 'model'; inp.accept = ACC[k]; inp.multiple = k === 'photos'; $('[data-waysbox]').innerHTML = cloud ? waysHtml(k === 'model' ? 'model' : 'scan') : ''; draw(); };
    $('[data-waysbox]').onclick = e => { const w = e.target.closest('[data-from]'); if (w) bringSheet(ctx, st.src === 'model' ? 'model' : 'scan', w.dataset.from, async files => { const v = files.filter(isVid), p = files.filter(x => !isVid(x)); if (st.src === 'model') return accept('model', files); if (p.length) await accept('photos', p); if (v.length) await accept('video', v); const to = p.length ? 'photos' : 'video'; if (st.src !== to) { root.querySelector(`[name=src][value=${to}]`).checked = true; source(to); } }, { few }); };
    root.querySelectorAll('[name=src]').forEach(r => r.onchange = () => source(r.value));
    sel.onclick = e => { if (e.target.closest('[data-drop]')) { st[st.src] = null; return draw(); } const t = e.target.closest('.m3th'); if (!t) return; st.photos.splice(+t.dataset.i, 1); draw(); };
    inp.onchange = () => { const got = [...inp.files]; inp.value = ''; if (got.length) accept(st.src, got); };
    const accept = async (k, got) => {
      errs[k] = '';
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
    if (few) {
      const strip = photoStrip(ctx, $('[data-strip]'), st.shots, () => { const w2 = $('[data-ways2] details'); if (w2) w2.open = !st.shots.length; if (st.only) changed(); }), head = () => { root.closest('.sh').querySelector('.sh-h b').textContent = st.only ? T('Its photos') : T('Photograph it all round'); };
      const turn = on => { st.only = on; $('[data-scan]').hidden = on; $('[data-only]').style.display = on ? 'grid' : 'none'; head(); root.closest('.sh-b').scrollTop = 0; changed(); };
      // the same photos, either way: what was chosen for the scan becomes the photos, and back
      st.fill = () => { const have = st.shots.map(x => x.file && fkey(x.file)); return strip.add(st.photos.filter(x => !have.includes(fkey(x)))); };
      $('[data-ways2]').onclick = e => { const w = e.target.closest('[data-from]'); if (w) bringSheet(ctx, 'scan', w.dataset.from, files => strip.add(files), { pics: Math.max(1, PHOTOS_MOST - st.shots.length) }); };
      $('[data-only]').style.display = 'none'; $('[data-only]').hidden = false;
      $('[data-toonly]').onclick = () => { st.fill(); turn(true); }; $('[data-to3d]').onclick = () => { st.photos = st.shots.map(x => x.file).filter(Boolean); st.shots.length = 0; strip.draw(); turn(false); st.src = 'photos'; root.querySelector('[name=src][value=photos]').checked = true; source('photos'); small(); };
    }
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
  if (ctx.S.cloud && res.modelStatus !== 'done') sentSheet('model');
  else ctx.toast(res.modelStatus === 'done' ? T('Your 3D model is ready.') : T('Sent. It is usually ready within an hour. You can leave this page.'));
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
  let about, cover = null, coverOf = '', added = false, api; const place = placeUI(() => ({ ...w, height: num(about.height), width: num(about.width), depth: num(about.depth) }), () => ({ photo: (st.only || st.kind() === 'photos') && !st.ready() && cover ? cover.thumb : '', file: st.kind() === 'model' && /\.glb$/i.test(st.model?.name || '') ? st.model : null }));
  const keep = () => ctx.S.cloud ? 'blob' : 'data';
  const setCover = async file => { const p = await ctx.prepare(file, keep()); cover = p; const s = about.querySelector('.aw-cover>span'); s.innerHTML = `<img alt="" src="${esc(p.thumb)}">`; about.querySelector('.aw-cover button').textContent = T('Change photo'); api.fix(); };
  // photos only: the main one is the cover, the rest go with the work
  const fromShots = async () => { if (!st.only) { st.shots.length = 0; await st.fill(); } if (!st.shots.length) throw 0; const m = st.shots[0]; if (!m.thumb) throw 0; cover = { image: m.image, thumb: m.thumb }; about.querySelector('.aw-cover>span').innerHTML = `<img alt="" src="${esc(m.thumb)}">`; };
  const findCover = async () => {
    const box0 = about.querySelector('.aw-cover>span'), btn0 = about.querySelector('.aw-cover button'); btn0.hidden = st.some();
    if (st.some()) { coverOf = ''; cover = null; api.fix(); box0.textContent = T('Preparing…'); try { await fromShots(); } catch { box0.textContent = ''; api.err(T('This file couldn’t be read as a photo.')); } return api.fix(); }
    const f = st.files()[0], src = st.kind(), k = src + fkey(f); if (coverOf === k) return; coverOf = k; cover = null; api.fix();
    const box = about.querySelector('.aw-cover>span'), btn = about.querySelector('.aw-cover button'); box.textContent = T('Preparing…'); btn.textContent = T('Change photo');
    try {
      const pic = src === 'photos' ? f : src === 'video' ? (await stills(f, 1))[0]?.blob : /\.glb$/i.test(f.name) ? await modelPicture(f) : null;
      if (coverOf !== k || cover) return; if (!pic) throw 0; await setCover(pic);
    } catch { if (coverOf === k && !cover) { box.textContent = ''; btn.textContent = T('Add a photo of it'); api.fix(); } }
  };
  const save = () => {
    const W = st.some() ? null : place.value();      // (without its 3D it stands in no room: where it stands is asked when it has one)
    Object.assign(w, { title: about.title.value.trim() || T('Untitled'), year: about.year.value.trim(), medium: about.medium.value.trim(), height: num(about.height), width: num(about.width) || '', depth: num(about.depth) || '', framed: 'no', check: null, image: cover.image, thumb: cover.thumb, placement: W, ...(st.some() && st.shots.length > 1 ? { photos: st.shots.slice(1).filter(x => x.image).map(x => ({ image: x.image, thumb: x.thumb })) } : {}) });
    if (!added) { ctx.S.works.unshift(w); added = true; }
    ctx.commit(); ctx.drawWorks(); ctx.refreshCard();
  };
  api = stepSheet(ctx, [
    { get title() { return st.only ? T('Its photos') : T('Photograph it all round'); }, html: st.html, kept: () => !added && st.kept(), wire: (root, a) => st.wire(root, () => a.fix && a.fix()), why: () => st.why() },
    { title: T('Name and real size'), html: `<div class="aw-cover" style="min-height:96px"><span></span><div><button type="button" class="btn g">${T('Change photo')}</button><input type="file" accept="image/*" hidden></div></div>${field('title', T('Title'), '', 'enterkeyhint="next"')}${sizeRow({})}
        <div class="st-row yr">${field('year', T('Year'), d.year || new Date().getFullYear(), 'inputmode="numeric" maxlength="4"')}${field('medium', T('Medium'), '', `placeholder="${T('e.g. Glazed ceramic')}"`)}</div>`,
      wire: (root, a) => { about = root; root.oninput = () => a.fix(); const i = root.querySelector('input[type=file]'); root.querySelector('.aw-cover button').onclick = () => i.click(); i.onchange = () => { const f = i.files[0]; i.value = ''; if (f) setCover(f).catch(() => a.err(T('This file couldn’t be read as a photo.'))); }; },
      enter: () => { findCover(); }, why: () => !num(about.height) ? T('Add its real height.') : !cover ? T('It needs one photo.') : '', get next() { return st.some() ? T('Add to my page') : T('Next'); },
      leave: () => { if (!st.some()) return true; save(); api.close(); ctx.toast(T('Added to your page')); ctx.showWorks(); return false; } },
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
async function shrinkVideo(file, m, start, len, ac, say, to = VIDEO) {
  const v = await freshVideo(file); let raf = 0, watch;
  try {
    if (ac && ac.state !== 'running') await Promise.race([ac.resume().catch(() => {}), new Promise(r => setTimeout(r, 1500))]);
    const k = Math.min(1, to.long / Math.max(m.w, m.h)), c = document.createElement('canvas'); c.width = Math.max(2, Math.round(m.w * k / 2) * 2); c.height = Math.max(2, Math.round(m.h * k / 2) * 2); const x = c.getContext('2d', { alpha: false });
    await seek(v, start); x.drawImage(v, 0, 0, c.width, c.height);
    const out = ac && ac.createMediaStreamDestination(); if (ac) { v.muted = false; ac.createMediaElementSource(v).connect(out); }     // (the sound goes to the recording, not to the room)
    const audio = ac ? 128000 : 0, rec = new MediaRecorder(new MediaStream([...c.captureStream(30).getVideoTracks(), ...(out ? out.stream.getAudioTracks() : [])]), { mimeType: recorder(), ...(ac ? { audioBitsPerSecond: audio } : {}), videoBitsPerSecond: Math.round(Math.max(500000, Math.min(to.mute ? 9e6 : 6e6, to.aim * 0.86 * 8 / len - audio))) });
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
// A video for an exhibition's tour, ready to send: as it is when it fits (the camera's own picture is the sharpest), else made smaller here,
// its first three minutes. It takes as long as the video itself, so `say` tells how far it is.
export async function walkthrough(file, say = () => {}) {
  const to = WALKTHROUGH, m = await readVideo(file).catch(() => null);
  if (file.size <= to.max && (!m || m.seconds <= to.seconds + 1)) return file;
  if (!m || !recorder()) throw new Error(T('This browser can’t make that video smaller. Choose one of up to 50 MB, or open this page on your phone or in Chrome.'));
  const { blob } = await shrinkVideo(file, m, 0, Math.min(m.seconds, to.seconds), null, say, to);
  if (blob.size > to.max) throw new Error(T('That video is still over 50 MB. Choose a shorter one.'));
  return new File([blob], file.name.replace(/\.\w+$/, '') + '.mp4', { type: 'video/mp4' });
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
    $('.aw-film').hidden = !file || plan === 'no' || still(); $('[data-cut]').hidden = plan !== 'cut'; $('[data-stills]').hidden = plan === 'no' || plan === 'long' || pics.length < 2; $('[data-lead]').hidden = !!file; { const wb = $('[data-ways]'); if (wb) wb.open = !file; }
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
        <label class="btn f aw-pick"><input type="file" accept="video/*" id="awVideo" class="vh"><span>${T('Choose a video')}</span></label>${ctx.S.cloud ? waysHtml('video') : ''}<p class="aw-err" role="alert"></p>${linkField(was.link)}
        <div><button type="button" class="aw-txt" data-nofile>${T('No file? Use a still and a link')}</button><input type="file" accept="image/*" id="awStill" hidden></div>`,
      wire: (root, a) => { one = root;
        const v = $('video'), pb = $('.aw-film button'); pb.onclick = () => v.paused ? v.play().catch(() => {}) : v.pause(); v.onplay = () => pb.classList.add('on'); v.onpause = () => pb.classList.remove('on'); v.ontimeupdate = () => { if (plan === 'cut' && !v.paused && v.currentTime > from + VIDEO.seconds) v.pause(); };
        const wb = $('[data-ways]'); if (wb) wb.onclick = e => { const w = e.target.closest('[data-from]'); if (w) bringSheet(ctx, 'video', w.dataset.from, ([f]) => take(f), { link: l => { root.link.value = l; root.link.oninput(); $('[data-lk]').textContent = T('The link is in. Now choose a still of it.'); $('[data-nofile]').scrollIntoView({ block: 'center' }); $('[data-nofile]').focus({ preventScroll: true }); } }); };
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
