import { cvNorm, cvStore, cvCount, cvHas, cvDoc, CV_SECTIONS } from './cv.js';
import { t as T, arrow, medium as MED } from './i18n/i18n.js';
import * as AW from './add-work.js';      // (what is being added, and the ways of a video and a sculpture)
import { videoOf, playerHtml, videoMark, newestFirst, mountPlayers, safeLink, clock, isFlat, photosOf, kindOf, kindTitle, viewOf, sectionsOf, KIND_ORDER } from './work-kinds.js';
import { slugProblem } from './i18n/translit.js';
import { pubUrl } from './space/viewer3d.js';      // (a storage path as the address a browser reads; the viewer's heavy part is only loaded when needed)      // (English is the key; Hebrew from i18n/he.js)
const N = (n, one, many, v) => T(n === 1 ? one : many, { n, ...v });
// Your page is your studio. The artist's own public page (app.js's artistPage, untouched in look) with an edit mode on
// top: tap the portrait to change it, tap the statement or the About text to write in place, tap a work or an
// exhibition to change it in a light sheet, drag a work by its grip to reorder, and a short checklist says what the
// page still needs before it can go live. "View" shows the page exactly as a visitor sees it.
//
// It edits artist.js's studio object (S) and saves through artist.js (the account's database, or the demo's browser).

const MODE = 'os-studio-mode';
const mode = () => { try { return sessionStorage.getItem(MODE) === 'view' ? 'view' : 'edit'; } catch { return 'edit'; } };
const setMode = m => { try { sessionStorage.setItem(MODE, m); } catch {} };

const CSS = `
.ed-bar{position:sticky;top:0;z-index:30;display:grid;grid-template-columns:44px 1fr auto;align-items:center;gap:8px;min-height:52px;padding:calc(env(safe-area-inset-top) + 4px) 12px 4px;background:var(--wall);border-bottom:1px solid var(--line)}
body.previewing .ed-bar{top:34px}
.ed-bar .ed-back{width:44px;height:44px;display:grid;place-items:center;text-decoration:none;font-size:22px;margin-left:-8px}
.ed-seg{justify-self:center;display:flex;background:var(--card);border-radius:12px;padding:3px}
.ed-seg button{min-height:44px;min-width:84px;border:0;border-radius:10px;background:none;font:700 16px var(--sans);color:var(--muted);cursor:pointer}
.ed-seg button[aria-pressed=true]{background:var(--ink);color:var(--wall)}
.st-card .list{overflow-x:clip}
.ed-bar{grid-template-columns:44px minmax(0,1fr) auto;gap:4px}.ed-seg{min-width:0;max-width:100%}.ed-seg button{min-width:56px}.ed-seg .ed-ex{padding:0 10px}@media (max-width:400px){.ed-chip{padding:6px 8px;font-size:12px}}
.ed-seg button{min-width:64px}.ed-seg .ed-ex{display:flex;align-items:center;gap:6px;min-height:44px;padding:0 12px;border-radius:10px;font:700 16px var(--sans);color:var(--ink);text-decoration:none}.ed-seg .ed-ex::after{content:'';width:6px;height:6px;border-radius:50%;background:#D0261D}
.ed-chip{font:700 13px var(--mono);letter-spacing:.06em;text-transform:uppercase;padding:6px 10px;border-radius:99px;background:var(--card);color:var(--muted);white-space:nowrap}
.ed-chip.ok{background:color-mix(in srgb,#2f7d4f 16%,transparent);color:#2f7d4f}.ed-chip.no{background:color-mix(in srgb,var(--dot) 14%,transparent);color:var(--dot)}
.ed .hero:not(:has(img)){min-height:300px;background:var(--card)}
.ed .hero>img{cursor:pointer}
.ed-cover{position:absolute;top:14px;right:14px;z-index:3;min-height:48px;padding:0 18px;border:2px solid var(--ink);border-radius:14px;background:#fff;color:var(--ink);font:700 16px var(--sans);display:flex;align-items:center;gap:8px;cursor:pointer;box-shadow:0 2px 12px rgba(0,0,0,.25)}
.ed .hero:not(:has(img)) .ed-cover{top:16px;right:auto;left:16px;transform:none;min-height:56px;font-size:18px}
.ed-crop{position:relative;width:100%;aspect-ratio:3/4;max-height:46vh;overflow:hidden;background:var(--card);touch-action:none;cursor:grab;border:2px solid var(--edge)}
.ed-crop img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none;user-select:none}
.ed-crop i{position:absolute;left:8px;bottom:8px;background:#fff;color:var(--ink);font:600 15px var(--sans);font-style:normal;padding:6px 10px;border-radius:8px}
.ed-pen{display:inline-block;margin-left:8px;font-size:15px;opacity:.7;vertical-align:middle}
.ed [contenteditable]{outline:0;border-radius:6px;cursor:text;min-height:1.2em;white-space:pre-wrap}
.ed .statement[contenteditable]{box-shadow:0 0 0 1.5px var(--line);padding:14px 12px;margin:22px -12px 0;max-width:none}
.ed [contenteditable]:focus{box-shadow:0 0 0 2px var(--ink)}
.ed [contenteditable]:empty::before{content:attr(data-ph);color:var(--muted);font-family:var(--sans);font-size:16px}
.ed-card{background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:16px;display:grid;gap:10px;margin-top:18px}
.ed-card h2{font-family:var(--serif);font-size:24px;line-height:1.1;font-weight:500}
.ed-card p{margin:0;font-size:16px;color:var(--muted)}
.ed-card.live{background:color-mix(in srgb,#2f7d4f 12%,var(--paper))}
.ed-todo{display:grid;gap:2px;list-style:none;margin:0;padding:0}
.ed-todo button{display:grid;grid-template-columns:28px 1fr 16px;gap:10px;align-items:center;width:100%;min-height:48px;padding:6px 0;border:0;border-bottom:1px solid var(--line);background:none;text-align:left;font:inherit;font-size:16px;color:var(--ink);cursor:pointer}
.ed-todo li:last-child button{border-bottom:0}
.ed-todo .c{width:24px;height:24px;border-radius:50%;border:1.5px solid var(--muted);display:grid;place-items:center;font-size:13px;color:#fff}
.su-mark{display:inline-flex;align-items:center;min-height:44px;margin-left:14px;padding:0 4px;border:0;background:none;font:600 15px var(--sans);color:var(--muted);text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.ed-todo .done .c{background:#2f7d4f;border-color:#2f7d4f}.ed-todo .done button{color:var(--muted)}
.ed-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.ed-sec-add{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;min-height:52px;margin:0 0 6px;border:2px dashed var(--edge);border-radius:12px;background:none;font:700 16px var(--sans);color:var(--ink);cursor:pointer}
.ed-step{display:grid;grid-template-columns:34px 1fr;gap:10px;align-items:center;font:700 18px var(--sans);margin-top:6px}.ed-step span{width:34px;height:34px;border-radius:50%;background:var(--ink);color:var(--wall);display:grid;place-items:center;font-size:17px}
.ed-two{display:grid;gap:10px;margin-top:6px}
.ed .list .row{position:relative;cursor:pointer}
.ed .list .row.drag{background:var(--card);box-shadow:0 6px 24px rgba(0,0,0,.2);z-index:5;position:relative}
.ed .covers a{cursor:pointer}
.ed-order{margin-top:18px;border:1px solid var(--line);border-radius:14px;padding:12px 12px 6px;background:var(--paper)}
.ed-order-h{display:grid;gap:2px;margin:0 0 6px}.ed-order-h b{font:600 15px var(--sans)}.ed-order-h span{font-size:13px;color:var(--muted)}
.ed-order ol{list-style:none;margin:0;padding:0}
.ed-order li{display:grid;grid-template-columns:24px minmax(0,1fr) 44px 44px;align-items:center;gap:6px;min-height:52px;border-top:1px solid var(--line)}
.ed-order .n{font:600 13px var(--mono);color:var(--muted);text-align:center}
.ed-order .t{display:grid;min-width:0}.ed-order .t b{font:600 15px var(--sans);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ed-order .t small{font-size:12.5px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ed-order button{width:44px;height:44px;border:1px solid var(--line);border-radius:50%;background:none;font:inherit;font-size:17px;color:inherit;cursor:pointer}
.ed-order button:disabled{opacity:.3;cursor:default}
.ed-src{display:grid;gap:0;margin:0 0 6px}.ed-src>*{display:grid;gap:2px;min-height:64px;align-content:center;padding:10px 28px 10px 2px;border:0;border-bottom:1px solid var(--line);background:none;text-align:left;font:inherit;color:var(--ink);text-decoration:none;cursor:pointer;position:relative}.ed-src>*:last-child{border-bottom:0}.ed-src b{font:600 17px var(--sans)}.ed-src span{font-size:14px;color:var(--muted);line-height:1.35}.ed-src>*::after{content:'→';position:absolute;right:4px;top:50%;transform:translateY(-50%);font-size:18px;color:var(--muted)}
.wk-short .wk-grip{display:none}.ed-subp{padding-top:10px;padding-bottom:110px}
.ed-subback{display:inline-flex;align-items:center;min-height:44px;padding:0 2px;border:0;background:none;font:600 15px var(--sans);color:inherit;cursor:pointer}
.ed-foot{padding:28px 0 96px;display:flex;gap:16px;flex-wrap:wrap}
.ed-room{display:grid;gap:4px;text-decoration:none;color:inherit}.ed-room b{font-size:17px}.ed-room span{font-size:14px;color:var(--muted)}
.sh-back{position:fixed;inset:0;z-index:100;background:rgba(20,18,14,.42);display:flex;align-items:flex-end;justify-content:center}
.sh{width:min(100%,560px);max-height:88vh;max-height:88dvh;background:var(--wall);border-radius:0;border-top:1px solid var(--line);display:flex;flex-direction:column;animation:sh-up .22s ease-out}
@keyframes sh-up{from{transform:translateY(40px);opacity:0}}
@media(prefers-reduced-motion:reduce){.sh{animation:none}}
.sh-h{display:flex;justify-content:space-between;align-items:center;padding:6px 8px 4px 20px;min-height:56px}
.sh-h b{font-family:var(--serif);font-size:24px;font-weight:500}
.sh-x{width:44px;height:44px;border:0;background:none;font-size:28px;cursor:pointer;color:var(--ink)}
.sh-b{overflow:auto;padding:0 20px calc(22px + env(safe-area-inset-bottom));-webkit-overflow-scrolling:touch}
.sh-b .st-form{padding-block:4px 6px}
.sh-b .st-drop{min-height:150px}.sh-b .st-drop img{max-height:200px}
.sh-opt{display:grid;grid-template-columns:1fr 20px;gap:2px 8px;align-items:center;width:100%;min-height:64px;padding:10px 2px;border:0;border-bottom:1px solid var(--line);background:none;text-align:left;font:inherit;color:var(--ink);cursor:pointer;text-decoration:none}
.sh-opt b{font-size:18px}.sh-opt span{grid-column:1;font-size:16px;color:var(--muted)}.sh-opt::after{content:"\\2192";grid-row:1/3;grid-column:2}
.sh-cv{display:grid;gap:8px;padding:10px 0;border-bottom:1px solid var(--line)}
.sh-cv .st-row{gap:8px}
.sh-cv button{justify-self:end;min-height:36px;border:0;background:none;color:var(--dot);font:600 13px var(--sans);cursor:pointer}
.sh .err{color:var(--dot)}
.ed-toast{font-size:16px!important;position:fixed;left:50%;bottom:calc(84px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:120;background:var(--ink);color:var(--wall);padding:10px 16px;border-radius:12px;font-size:14px;max-width:86vw}
body.sh-open{overflow:hidden}
.ed #works{scroll-margin-top:64px}
.ed button.more,.ed-foot .more{min-height:44px;padding-inline:10px;display:inline-flex;align-items:center;cursor:pointer}
.sh-cv button{min-height:44px!important;padding-inline:12px!important;font-size:15px!important}
.wk-hint{margin:0 0 6px;font-size:15px;color:var(--muted)}.wk-hint a{color:var(--ink);font-weight:600;display:inline-flex;align-items:center;min-height:44px;padding:0 6px}
.wk-g{margin-top:18px}.wk-g h3{font:500 26px/1.1 var(--serif);letter-spacing:0;text-transform:none;color:var(--ink);margin:0;padding:6px 0 8px;border-bottom:1px solid var(--ink)}
.wk{display:grid;grid-template-columns:72px 1fr 44px;gap:14px;align-items:center;min-height:98px;padding:12px 0;border-bottom:1px solid var(--line);cursor:pointer;position:relative;background:var(--wall);-webkit-tap-highlight-color:transparent}
.wk:active{background:var(--card)}.wk:focus-visible{outline:2px solid var(--ink);outline-offset:-2px}
.wk-im{position:relative;width:72px;height:72px;background:var(--card);overflow:hidden}
.wk-im img{width:100%;height:100%;object-fit:cover;display:block}
.wk-spin{position:absolute;inset:0;background:rgba(251,250,246,.62)}.wk-spin::after{content:"";position:absolute;inset:24px;border:3px solid var(--line);border-top-color:var(--ink);border-radius:50%;animation:wk-r .8s linear infinite}
@keyframes wk-r{to{transform:rotate(1turn)}}
.wk-t{display:grid;gap:3px;min-width:0}.wk-t b{font:500 19px/1.2 var(--serif);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wk-t>span{font-size:15px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wk-t em{font-style:normal;font-size:14px;font-weight:600;color:#7A4300}.wk-t em.up{color:var(--muted)}
.wk-grip{width:44px;height:56px;border:0;background:none;color:var(--muted);touch-action:none;cursor:grab;font-size:22px;letter-spacing:-2px;padding:0}.wk-grip::before{content:"\\2807\\2807"}
.wk-grip:focus-visible{outline:2px solid var(--ink);border-radius:8px}
.wk.drag{background:var(--card);box-shadow:0 6px 24px rgba(0,0,0,.2);z-index:5}
.wk-empty{display:grid;gap:12px;justify-items:start;padding:8px 0 4px}.wk-empty b{font:500 22px var(--serif)}.wk-empty p{margin:0;font-size:16px;color:var(--muted)}
.sh-f{display:flex;gap:10px;padding:10px 20px calc(12px + env(safe-area-inset-bottom));border-top:1px solid var(--line);background:var(--wall)}
.sh-f .btn{flex:1;justify-content:center;min-height:52px;font-size:16px}.sh-f .btn.danger{flex:0 0 auto;color:#B3261E;border-color:#B3261E;padding-inline:20px}
.sh-b .btn.wide{width:100%}
.ad-list{display:grid;gap:12px}.ad-card{display:grid;grid-template-columns:84px 1fr 44px;gap:12px;align-items:start;padding-bottom:12px;border-bottom:1px solid var(--line)}
.ad-card.one{grid-template-columns:1fr;border-bottom:0}.ad-card.one .ad-im{height:min(36vh,280px)}
.ad-im{position:relative;height:84px;box-sizing:border-box;padding:6px;background:var(--card);border-radius:3px;overflow:hidden;display:grid;place-items:center;box-shadow:inset 0 0 0 1px rgba(27,26,23,.08)}.ad-im img{max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain;display:block;box-shadow:0 1px 4px rgba(27,26,23,.28)}
.ad-wait{font-style:normal;font-size:14px;color:var(--muted);padding:4px;text-align:center}
.ad-f{display:grid;gap:8px;min-width:0}.ad-sz{display:grid;grid-template-columns:1fr auto 1fr auto;gap:8px;align-items:center;color:var(--muted)}
.ad-same,.ad-rm{background:none;border:0;color:var(--ink);font:600 15px var(--sans);cursor:pointer;min-height:44px;text-align:left;padding:0;text-decoration:underline}
.ad-rm{font-size:26px;text-decoration:none;width:44px;text-align:center;color:var(--muted)}
.ad-err{margin:0;color:#B3261E;font-size:15px}
.ad-all{display:grid;gap:12px;padding-top:6px}.ad-h{margin:0;font:700 13px var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.st-row.yr{grid-template-columns:110px 1fr}
.kd{border:0!important;padding:0!important}.kd legend{padding:0 0 6px!important}
.kd-row{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;margin-inline:-20px;padding-inline:20px;scrollbar-width:none}.kd-row::-webkit-scrollbar{display:none}
.kd-c{position:relative;flex:none}.kd-c input{position:absolute;opacity:0;inset:0;width:100%;height:100%;margin:0}
.kd-c span{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:99px;border:1.5px solid var(--edge);font:600 16px var(--sans);color:var(--ink);background:var(--paper)}
.fr .kd-row{flex-wrap:wrap;overflow:visible;margin-inline:0;padding-inline:0;margin-bottom:8px}
.fr-pv{display:grid;place-items:center;height:156px;margin:0 0 10px;border-radius:6px;background:#e7e4dc;box-shadow:inset 0 0 0 1px rgba(27,26,23,.08)}
.fr-w{position:relative;display:block;line-height:0;max-width:60%;box-shadow:0 2px 6px rgba(27,26,23,.25);transition:padding .18s,border-width .18s}.fr-w img{display:block;max-width:100%;max-height:112px;width:auto;height:auto}
.fr-black{border:4px solid #151515}.fr-white{border:4px solid #f1efe9}.fr-oak{border:8px solid #a0703f;border-image:linear-gradient(135deg,#b88552,#8a5c32) 1}.fr-gilt{border:11px solid #c9a24a;border-image:linear-gradient(135deg,#e6c46c,#a57d2a 45%,#dcb85a) 1;box-shadow:inset 0 0 0 2px #7a5a1c,0 2px 6px rgba(27,26,23,.25)}
.fr-box{border:11px solid #a97f53;padding:5px;background:#1b1916}
.fr-w.gl::after{content:"";position:absolute;inset:0;background:linear-gradient(115deg,rgba(255,255,255,.34),rgba(255,255,255,0) 42%,rgba(255,255,255,.14) 78%);pointer-events:none}
@media (prefers-reduced-motion:reduce){.fr-w{transition:none}}
.kd-c input:checked+span{background:var(--ink);color:var(--wall);border-color:var(--ink)}.kd-c input:focus-visible+span{outline:3px solid var(--dot);outline-offset:2px}
.wk-prev{display:grid;grid-template-columns:132px auto;gap:14px;align-items:center;justify-items:start}.wk-pv{width:132px;height:132px;box-sizing:border-box;padding:6px;background:var(--card);border-radius:3px;overflow:hidden;display:grid;place-items:center;box-shadow:inset 0 0 0 1px rgba(27,26,23,.08)}.wk-pv img{max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain;display:block;box-shadow:0 1px 4px rgba(27,26,23,.28)}
.ed-toast{display:flex;gap:14px;align-items:center;white-space:normal;width:max-content;max-width:min(88vw,380px);line-height:1.35;overflow-wrap:anywhere}.ed-toast button{min-height:44px;padding:0 6px;background:none;border:0;color:var(--wall);font:700 16px var(--sans);text-decoration:underline;cursor:pointer}
.m3s{display:inline-flex;align-items:center;gap:7px;justify-self:start;min-height:26px;padding:0 11px 0 9px;border-radius:99px;font:600 14px/1 var(--sans);color:var(--muted);background:var(--card)}
.m3s::before{content:"";flex:none;width:9px;height:9px;box-sizing:border-box;border-radius:50%;border:2px solid currentColor}
.m3s.queued{color:#7A4300;background:#F6E9D2}.m3s.queued::before{border-style:dashed}
.m3s.running{color:#1F4E79;background:#DEEAF4}.m3s.running::before{border-color:currentColor currentColor currentColor transparent;animation:m3r 1s linear infinite}
.m3s.done{color:#1F6B42;background:#DCEDE2}.m3s.done::before{width:5px;height:9px;border-radius:0;border-width:0 2px 2px 0;transform:rotate(45deg) translate(-1px,-1px)}
.m3s.failed{color:#B3261E;background:#F8DEDB}.m3s.failed::before{background:currentColor;border-color:currentColor}
.m3e{font-size:14px;color:var(--muted)}
body.sh-open .ed-toast{top:calc(env(safe-area-inset-top) + 12px);bottom:auto;z-index:400}
.pl-cn{margin:6px 0 0;font-size:14px;color:var(--ink);min-height:20px}
@keyframes m3r{to{transform:rotate(1turn)}}@media (prefers-reduced-motion:reduce){.m3s.running::before{animation:none}}
/* how the works are shown: by year or by kind, and the order of the sections */
.wv{margin:14px 0 16px;padding:0;border:0}.wv legend{padding:0 0 8px;font:600 16px var(--sans)}.wv .m3seg span{border-radius:0}.wv-o{margin:14px 0 0;padding:0;list-style:none}.wv-o li{display:grid;grid-template-columns:minmax(0,1fr) auto 44px 44px;gap:6px;align-items:center;min-height:52px;border-top:1px solid var(--line)}.wv-o li:last-child{border-bottom:1px solid var(--line)}
.wv-o b{font:600 16px var(--sans)}.wv-o small{font:500 15px var(--sans);color:var(--muted);padding-inline-end:6px;font-variant-numeric:tabular-nums}.wv-o button{width:44px;height:44px;border:0;background:none;color:var(--ink);cursor:pointer;display:grid;place-items:center}.wv-o button:disabled{opacity:.28;cursor:default}.wv-o button:focus-visible{outline:2px solid var(--ink)}
.wk-g h3 small{font:500 16px var(--sans);color:var(--muted)}.wk-g h4{margin:14px 0 0;font:600 14px var(--mono);letter-spacing:.08em;color:var(--muted)}
.kb-l{display:grid}.kb-r{display:grid;grid-template-columns:28px 56px minmax(0,1fr);gap:12px;align-items:center;min-height:68px;border-bottom:1px solid var(--line);cursor:pointer;position:relative}.kb-r input{width:24px;height:24px;margin:0;accent-color:var(--ink)}.kb-r img{width:56px;height:52px;object-fit:contain;background:var(--card)}.kb-r b{display:block;font:500 18px/1.2 var(--serif);overflow-wrap:anywhere}.kb-r span span{font-size:14.5px;color:var(--muted)}
.sh-f .kd{width:100%;min-width:0;margin:0}.sh-f .kd-row{margin-inline:-20px}.kb-c:disabled{opacity:.4}.kb-c{flex:none;min-height:48px;padding:0 16px;border:1.5px solid var(--edge);border-radius:0;background:var(--paper);color:var(--ink);font:600 16px var(--sans);cursor:pointer}.kb-all{min-height:44px;padding:0;border:0;background:none;color:var(--ink);font:600 15px var(--sans);text-decoration:underline;text-underline-offset:3px;cursor:pointer;justify-self:start;text-align:start}
.wk-t .wk-sz{font-variant-numeric:tabular-nums}
.wk-t>b{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.wk-t>span:not(.m3s):not(.m3n){white-space:normal;overflow:visible}
html[dir=rtl] .m3h b{letter-spacing:0}
.wk-t .m3n{white-space:normal;overflow:visible;text-overflow:clip;display:block;font-size:14px;line-height:1.4;color:#B3261E}.wk-t .m3n.draft{color:#7A4300}
.wk:has(.m3s.failed),.wk:has(.m3s.draft){align-items:start}.wk:has(.m3s.failed) .wk-grip,.wk:has(.m3s.draft) .wk-grip{align-self:start;height:44px}
.m3s.draft{color:#7A4300;background:#F6E9D2}.m3s.draft::before{background:currentColor;border-color:currentColor;border-radius:2px;transform:rotate(45deg) scale(.8)}
.m3-retry{justify-self:start;min-height:44px;min-width:44px;padding:0 4px;border:0;background:none;color:var(--ink);font:700 15px var(--sans);text-decoration:underline;cursor:pointer}
.m3b{display:grid;gap:10px;padding:14px;border:1.5px solid var(--edge);border-radius:14px;background:var(--card)}.m3b p{margin:0}
.m3h{display:flex;align-items:center;justify-content:space-between;gap:10px}.m3h b{font:700 16px var(--sans)}
.m3r{display:grid;grid-template-columns:84px 1fr;gap:12px;align-items:center}.m3r img{width:84px;height:84px;object-fit:cover;border-radius:6px;background:var(--paper)}
.m3a{display:flex;flex-wrap:wrap;gap:8px}.m3a .btn{flex:1 1 auto;min-height:48px;justify-content:center}
.m3seg{display:flex;gap:8px}.m3seg label{position:relative;flex:1;display:block}.m3seg input{position:absolute;opacity:0;inset:0;width:100%;height:100%;margin:0}
.m3seg span{display:flex;align-items:center;justify-content:center;min-height:48px;padding:0 10px;border-radius:12px;border:1.5px solid var(--edge);background:var(--paper);font:600 16px var(--sans);color:var(--ink);text-align:center}
.m3seg input:checked+span{background:var(--ink);color:var(--wall);border-color:var(--ink)}.m3seg input:focus-visible+span{outline:3px solid var(--dot);outline-offset:2px}
.m3t{margin:0;padding-inline-start:18px;display:grid;gap:5px;font-size:14px;line-height:1.45;color:var(--ink)}.m3t li::marker{color:var(--muted)}.m3warn{color:#7A4300;margin:10px 0 0}
.m3pick{position:relative;min-height:52px;justify-content:center;cursor:pointer}.m3files{min-height:0}.m3files:empty{display:none}.sh-f [data-reset]{font-size:15px;line-height:1.2;padding-inline:12px}.sh-f [data-save]+[data-reset]{flex:1 1 0}
#m3prog{width:100%;height:6px;accent-color:var(--ink)}
.pl-pv{position:relative;height:clamp(220px,34vh,320px);margin:-4px -20px 6px;background:radial-gradient(120% 90% at 50% 40%,#f6f3ec,#e2ddd0);touch-action:none}
.pl-sws{display:flex;flex-wrap:wrap;gap:6px}.pl-sw{position:relative;width:44px;height:44px;box-sizing:border-box;border-radius:50%;border:2px solid var(--edge);padding:0;cursor:pointer;display:block}
.pl-sw.on{border-color:var(--ink);box-shadow:0 0 0 2px var(--wall),0 0 0 4px var(--ink)}
.sh-f .btn:disabled{opacity:.4;cursor:default;box-shadow:none}.sh-f:has(.m3why){flex-wrap:wrap}.sh-f .m3why{flex:1 0 100%;margin:0;font-size:14px;color:var(--muted)}.sh-f .m3why:empty{display:none}
.m3alt{display:flex;flex-wrap:wrap;align-items:center;gap:0 6px;margin:2px 0 8px;font-size:14px;color:var(--muted)}.m3alt button{min-height:44px;padding:0 6px;border:0;background:none;color:var(--ink);font:700 14px var(--sans);text-decoration:underline;cursor:pointer}
.m3sel{display:grid;gap:8px}.m3cnt{display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 12px;font-size:14px}.m3cnt b{font:600 16px var(--sans)}.m3cnt span{color:#7A4300}.m3cnt.ok span{color:#1F6B42}
.m3meter{position:relative;height:6px;border-radius:3px;background:var(--line)}.m3meter i{display:block;height:100%;border-radius:3px;background:var(--ink);transition:width .2s}.m3meter u{position:absolute;top:-3px;bottom:-3px;width:2px;background:var(--muted);text-decoration:none}
.m3grid{display:grid;grid-template-columns:repeat(5,1fr);gap:5px}.m3th{position:relative;aspect-ratio:1;min-width:44px;min-height:44px;padding:0;border:0;border-radius:8px;overflow:hidden;background:var(--card);cursor:pointer;display:grid;place-items:center;font:600 14px var(--sans);color:var(--muted)}
.m3th img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.m3th em{position:absolute;top:4px;inset-inline-end:4px;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;background:rgba(27,26,23,.72);color:#fff;font:400 15px/1 var(--sans);font-style:normal}.m3th:active{transform:scale(.96)}
.m3chip{display:flex;justify-content:space-between;gap:12px;padding:12px 14px;border:1.5px solid var(--edge);border-radius:12px;background:var(--card);font-size:15px}.m3chip bdi{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}.m3chip span{flex:none;color:var(--muted)}
.m3pg{display:grid;gap:6px;padding:12px 14px;border:1.5px solid var(--edge);border-radius:12px;background:var(--card)}.m3pt{display:flex;justify-content:space-between;font:600 15px var(--sans)}.m3pf{display:flex;justify-content:space-between;gap:10px;font-size:13px;color:var(--muted)}.m3pf bdi{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.m3pg p{margin:4px 0 0}
.m3bar{height:6px;border-radius:3px;background:var(--line);overflow:hidden}.m3bar.thin{height:3px}.m3bar i{display:block;height:100%;width:0;background:var(--ink);transition:width .2s linear}
body.sh-open .fb-btn{visibility:hidden}.sh-b{scroll-padding-bottom:24px}.pl-sws{padding-bottom:6px}.sh-f [data-reset]{white-space:nowrap;flex:0 0 auto;min-width:96px}
.pl-sw.custom{background:conic-gradient(#d65b5b,#e4b84d,#6fb36f,#4aa3c8,#8b6fd0,#d65b5b);overflow:hidden}.pl-sw.custom input{position:absolute;inset:-8px;width:calc(100% + 16px);height:calc(100% + 16px);opacity:0;cursor:pointer}
`;
const hook = () => { if (!document.getElementById('edCss')) { const s = document.createElement('style'); s.id = 'edCss'; s.textContent = CSS; document.head.append(s); } AW.css(); };

// --- the setup path (1.12): seven steps in order, each state read from the artist's real data, under five stars ----------
// Nothing is ticked by hand: a step is done when the data is there. The card is on top of #/studio; the coach marks (a soft
// pulse and a note in the studio's hand at the control of the NEXT step, one per screen) live here too, and artist.js asks for
// one on the Exhibitions and Bring-work-in screens (coach()). Paused / off / folded is kept per account: profiles.onboarding.setup
// (jsonb) when signed in, and on this phone either way (os-setup-v1:<id>).
export const STATEMENT_MIN = 40;
const STARS = [T('Page', null, 'star'), T('Works', null, 'star'), T('Show', null, 'star'), T('Review', null, 'star'), T('Opening', null, 'star')];
const TIPS = {
  cover: T('Start with you: the photo people see first.'), statement: T('A few lines, in your own voice.'), cv: T('Fill in your CV: where you studied, your shows, awards.'),
  works: T('Bring your work in: phone, website, Drive.'), real: T('A show in a real place? Add it here.'), virtual: T('Hang your works in a room of your own.'), review: T('It is ready. Send it: we read it first.'),
};
function setupStepsRaw(S) {
  const A = S.artist || {}, nW = (S.works || []).length, vx = S.virtual || [], st = S.status;
  const real = (S.exhibitions || []).length, virt = vx.filter(v => v.title || (v.works || []).length).length;
  return [
    { k: 'cover', star: 0, w: 10, t: T('Your cover photo'), go: T('Add a photo'), done: !!(A.hero || A.photo),
      why: T('The first picture people see on your page.'), how: T('A portrait of you, or you in your studio. Portrait or square, at least 1200 px wide (we keep it up to 1600), so it stays sharp on a full-width cover. You can drag it to choose what shows.') },
    { k: 'statement', star: 0, w: 10, t: T('Your statement'), go: T('Write it'), done: (A.statement || '').trim().length >= STATEMENT_MIN,
      why: T('Visitors read it first: what you make, and why.'), how: T('One short paragraph for the top of your page, in your own voice: three to five sentences, at least {n} characters. Your full statement goes in About. It does not have to be perfect; you can change it any time.', { n: STATEMENT_MIN }) },
    { k: 'cv', star: 0, w: 10, t: T('About & CV'), go: T('Add your CV'), done: cvCount(A.cv) > 0,
      why: T('Galleries and curators look for it.'), how: T('Education, solo and group shows, awards, residencies: one line each, a year and a title. Add what you have; there is always more to add later.') },
    { k: 'works', star: 1, w: 20, t: T('Bring your works in'), go: T('Add works'), done: nW >= 3, sub: nW && nW < 3 ? T('{n} of 3', { n: nW }) : '',
      why: T('The page is made of them. At least 3.'), how: T('Photograph each work straight on, the whole work in the frame, at least 2000 px wide. Add its width and height in cm, so it can hang in a room. Bring them from your phone, your website, Google Drive or Instagram’s download file.') },
    { k: 'real', star: 2, w: 15, t: T('A real exhibition'), go: T('Add a real show'), done: real > 0,
      why: T('A show in a real place is what people come for.'), how: T('Its title, the gallery, museum or art space, the dates, and photos of the works as they hung (twelve or more from around the room) or a short walk-through video. With enough photos Open Studio can build a 3D walk of the room.') },
    { k: 'virtual', star: 2, w: 20, t: T('Your virtual exhibition'), go: T('Make one'), done: virt > 0,
      why: T('Your own open studio, in a room made for it.'), how: T('Pick a room, then hang 6 to 20 works in it and walk through it yourself. It goes on your page once Open Studio approves it.') },
    { k: 'review', star: 3, w: 15, t: T('Send for review'), go: T('Send for review'), done: st === 'pending' || st === 'approved',
      why: T('We read your page first, then it goes live.'), how: T('Needs a cover photo, a statement and 3 works. Open Studio writes back here if anything should change.') },
  ];
}
// The artist may mark a step done by hand (owner, 9.12): kept in the onboarding state; never the review step.
export function setupSteps(S) {
  const M = (obGet(S) || {}).marked || {};
  return setupStepsRaw(S).map(s => (!s.done && s.k !== 'review' && M[s.k] ? { ...s, done: true, marked: true } : s));
}
export const setupPct = steps => steps.reduce((n, s) => n + (s.done ? s.w : 0), 0);
export const setupReady = steps => ['cover', 'statement', 'works'].every(k => steps.find(s => s.k === k).done);
export const starState = (steps, S, i) => {
  if (i === 4) return S.status === 'approved' ? 'on' : '';
  const g = steps.filter(s => s.star === i);
  return g.every(s => s.done) ? 'on' : g.some(s => s.done) ? 'half' : '';
};
export const STAR_NAMES = STARS;
const OPENING_HINT = T('Opening: the last star lights when Open Studio approves your page and it goes live.');

// what the artist chose about the guide (paused, off, folded), kept per account
const OKEY = id => 'os-setup-v1:' + id;
const oid = S => (S && (S.uid || (S.preview ? 'preview' : 'demo'))) || 'demo';
const cache = {};
export function obGet(S) {
  const id = oid(S);
  if (!cache[id]) { try { cache[id] = JSON.parse(localStorage.getItem(OKEY(id)) || '{}') || {}; } catch { cache[id] = {}; } }
  return cache[id];
}
export function obSet(S, patch, cloud) {
  const id = oid(S), next = { ...obGet(S), ...patch }; cache[id] = next;
  try { localStorage.setItem(OKEY(id), JSON.stringify(next)); } catch { /* private window: kept for this visit */ }
  if (S.cloud && !S.preview && cloud) cloud().then(async m => {
    const { c, user } = await m.session();
    const { data } = await c.from('profiles').select('onboarding').eq('id', user.id).maybeSingle();
    await c.from('profiles').upsert({ id: user.id, onboarding: { ...((data && data.onboarding) || {}), setup: next } });
  }).catch(e => console.warn('guide state not saved', e));
}
export async function obLoad(S, cloud) {                      // the account's own copy wins over this phone's
  if (!S.cloud || S.preview || !cloud) return false;
  try {
    const { c, user } = await (await cloud()).session();
    const { data } = await c.from('profiles').select('onboarding').eq('id', user.id).maybeSingle();
    const s = data && data.onboarding && data.onboarding.setup;
    if (s && JSON.stringify(s) !== JSON.stringify(obGet(S))) { cache[oid(S)] = s; try { localStorage.setItem(OKEY(oid(S)), JSON.stringify(s)); } catch {} return true; }
  } catch { /* offline: this phone's copy stands */ }
  return false;
}

// the coach mark: one per screen, at the control of the next step, and only when the artist is not already looking at that
// step's card. Pinned to the target's edge with a small tail, and only over empty space (never over a line of text); when no
// edge is free it docks as a compact bar at the foot of the screen with an arrow towards the target. Never over the keyboard,
// never blocking (the page stays tappable). Next = do it now, Later = pause the tips.
let coachOff = null;
const textRects = root => {                                // every line of text on screen, where a note must not land
  const out = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), vh = innerHeight; let n;
  while ((n = w.nextNode())) {
    if (!n.nodeValue.trim() || n.parentElement.closest('.su-coach,script,style')) continue;
    const g = document.createRange(); g.selectNodeContents(n);
    for (const q of g.getClientRects()) if (q.width > 2 && q.height > 2 && q.bottom > 0 && q.top < vh) out.push(q);
  }
  return out;
};
export function coach(o) {
  const { app, S, screen, cloud } = o;
  if (coachOff) coachOff(); coachOff = null;
  if (!S || S.status === 'approved' || S.status === 'pending') return;
  const ob = obGet(S); if (ob.coach === 'later' || ob.coach === 'off') return;
  const steps = setupSteps(S), next = steps.find(s => !s.done); if (!next) return;
  const pick = {
    page: { cover: '.ed-cover', statement: '.statement', cv: '[data-ed="sub-about"]', real: '.ed-room', virtual: '.ed-room', review: '#edCard [data-st="pending"]' },
    about: { cv: '[data-ed="cv"]' },
    exhibitions: { real: 'a[href="#/studio/exhibitions/new"]', virtual: 'a.btn[href="#/studio/onview"], a.btn[href="#/studio/virtual/new"]' },
    import: { works: '.im-way label.btn' },
  }[screen];
  const sel = pick && pick[next.k]; if (!sel) return;
  const target = app.querySelector(sel); if (!target) return;
  const el = document.createElement('div'); el.className = 'su-coach'; el.setAttribute('role', 'note');
  el.innerHTML = `<small>${T('Step {i} of {n}', { i: steps.indexOf(next) + 1, n: 7 })}</small><p class="lh">${TIPS[next.k]}</p><span class="su-pt" aria-hidden="true"></span><div class="su-cb"><button type="button" data-c="next">${T('Next')}</button><button type="button" data-c="later">${T('Later')}</button></div>`;
  document.body.append(el); target.classList.add('su-pulse');
  const typing = () => { const a = document.activeElement; return !!a && (a.isContentEditable || (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'file')); };
  const hit = (a, b, pad = 6) => a.left < b.right + pad && a.right > b.left - pad && a.top < b.bottom + pad && a.bottom > b.top - pad;
  const place = () => {
    const r = target.getBoundingClientRect(), vv = window.visualViewport, vh = vv ? vv.height : innerHeight, kb = vv && innerHeight - vv.height > 120;
    const card = app.querySelector('#edCard .su-r.next'), cr = card && card.getBoundingClientRect();
    const onCard = !!cr && cr.bottom > 52 && cr.top < vh - 8;              // already looking at this step's card: no second prompt
    const seen = target.isConnected && r.width > 0 && r.bottom > 60 && r.top < vh - 8 && !typing() && !kb && !onCard && !document.body.classList.contains('sh-open');
    el.classList.toggle('on', seen); if (!seen) { document.body.classList.remove('su-docked'); return; }
    const w = el.offsetWidth || 300, h = el.offsetHeight || 110, T = 10;      // T: the tail's length
    const rects = textRects(app).filter(q => !(q.left >= r.left - 1 && q.right <= r.right + 1 && q.top >= r.top - 1 && q.bottom <= r.bottom + 1));
    const left = Math.round(Math.min(Math.max(12, r.left), innerWidth - w - 12));
    const tries = [['below', r.bottom + T], ['above', r.top - T - h]];
    let spot = null;
    for (const [at, top] of tries) {
      if (top < 58 || top + h > vh - 8) continue;
      const box = { left, right: left + w, top, bottom: top + h };
      if (!rects.some(q => hit(q, box))) { spot = { at, top }; break; }
    }
    document.body.classList.toggle('su-docked', !spot);
    if (spot) {
      el.dataset.at = spot.at; el.style.top = Math.round(spot.top) + 'px'; el.style.left = left + 'px'; el.style.bottom = '';
      el.style.setProperty('--tx', Math.round(Math.min(Math.max(22, r.left + Math.min(r.width / 2, 40) - left), w - 22)) + 'px');
    } else {                                                                 // docked: a compact bar, an arrow to the target
      el.dataset.at = r.top > vh - 70 ? 'down' : 'up'; el.style.top = ''; el.style.left = ''; el.style.bottom = 'calc(10px + env(safe-area-inset-bottom))';
    }
  };
  let raf = 0; const again = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(place); };
  const bye = () => { cancelAnimationFrame(raf); ['scroll', 'resize', 'focusin', 'focusout'].forEach(t => removeEventListener(t, again, true)); removeEventListener('hashchange', bye); if (window.visualViewport) visualViewport.removeEventListener('resize', again); el.remove(); document.body.classList.remove('su-docked'); target.classList.remove('su-pulse'); if (coachOff === bye) coachOff = null; };
  coachOff = bye;
  ['scroll', 'resize', 'focusin', 'focusout'].forEach(t => addEventListener(t, again, true));
  addEventListener('hashchange', bye);
  if (window.visualViewport) visualViewport.addEventListener('resize', again);
  el.querySelector('[data-c=next]').onclick = () => { bye(); if (target.matches('.statement')) { target.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => target.focus(), 350); } else target.click(); };
  el.querySelector('[data-c=later]').onclick = () => { bye(); obSet(S, { coach: 'later' }, cloud); o.onPause && o.onPause(); };
  setTimeout(again, 450); setTimeout(again, 1400);
  if (window.ResizeObserver) { const ro = new ResizeObserver(again); ro.observe(el); const b0 = bye; coachOff = () => { ro.disconnect(); b0(); }; }                       // (the hand font arrives late and the note grows)
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(again);
}

export function mount(c) {
  const { app, S, tools, h, save, go, act } = c;
  const { esc, uid, asDataURL, checkImage, verdict, checks } = h;
  hook();
  let a = null;                                           // the page's artist as the app builds it

  const toast = (t, undo) => {
    document.querySelectorAll('.ed-toast').forEach(x => x.remove());
    const e = document.createElement('div'); e.className = 'ed-toast'; e.setAttribute('role', 'status'); const m = document.createElement('span'); m.textContent = t; e.append(m);
    if (undo) { const b = document.createElement('button'); b.type = 'button'; b.textContent = T('Undo'); b.onclick = () => { e.remove(); undo(); }; e.append(b); }
    document.body.append(e); setTimeout(() => e.remove(), undo ? 8000 : 3200);
  };
  // a photo on its way to the account: the row says so, and says when it is there (or that it failed)
  const onUp = ev => { if (ev.detail && ev.detail.state !== 'uploading') drawWorks(); };
  window.removeEventListener('studio-upload', window.__edUp); window.__edUp = onUp; window.addEventListener('studio-upload', onUp);
  window.removeEventListener('studio-save-failed', window.__edRow); window.__edRow = () => drawWorks(); window.addEventListener('studio-save-failed', window.__edRow);
  window.onbeforeunload = () => S.works.some(pending) || AW.sending() ? T('Photos are still uploading.') : undefined;
  const onFail = ev => toast(T('Couldn’t save: {why}', { why: ev.detail }));
  window.removeEventListener('studio-save-failed', window.__edFail); window.__edFail = onFail; window.addEventListener('studio-save-failed', onFail);

  // --- the state of the page, in one chip ------------------------------------------------------------------
  const STATE = { approved: [T('Live'), 'ok'], pending: [T('Review', null, 'chip'), ''], changes: [T('Changes', null, 'chip'), 'no'], hidden: [T('Hidden', null, 'chip'), 'no'], draft: [T('Draft'), ''] };
  const state = () => STATE[S.status] || STATE.draft;
  const ready = () => setupReady(setupSteps(S));
  const STEP_DONE = { cover: T('Change photo'), statement: T('Edit'), cv: T('Edit CV'), works: T('Add more'), real: T('Add another'), virtual: T('Open'), review: '' };
  let rowOpen = null;                                       // the row open in the setup card: the next step, until the artist opens another
  const vxPlace = () => { const vs = S.virtual || [], on = vs.find(v => v.onview); return on || !vs.length ? '#/studio/onview' : '#/studio/virtual/new'; };
  const star = on => `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M10 1.5l1.7 6.8 6.8 1.7-6.8 1.7L10 18.5l-1.7-6.8L1.5 10l6.8-1.7z" fill="${on === 'on' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>${on === 'half' ? '<circle cx="10" cy="10" r="2.2" fill="currentColor"/>' : ''}</svg>`;
  let pretendNow = null;                                    // the demo's "nothing is sent" line: said once, while this visit lasts
  const pretend = ob => { if (S.cloud) return false; if (pretendNow === null) { pretendNow = !ob.pretend; if (pretendNow) obSet(S, { pretend: 1 }, c.cloud); } return pretendNow; };
  const card = () => {
    const steps = setupSteps(S), pct = setupPct(steps), next = steps.find(x => !x.done), ob = obGet(S), st = S.status;
    const folded = ob.fold === undefined ? true : !!ob.fold, open = rowOpen || (next && next.k), missing = steps.filter(x => !x.done).length;
    const line = st === 'approved' ? T('Your page is live. Every change shows to visitors at once.') : st === 'pending' ? T('We read it first, then it goes live. We’ll write here if anything should change.')
      : st === 'hidden' ? esc(S.note || T('Your page isn’t shown at the moment.')) : st === 'changes' ? T('Open Studio asks for a few changes: {note}', { note: esc(S.note || '') })
      : next ? N(missing, '1 step missing. Next: {t}', '{n} steps missing. Next: {t}', { t: esc(next.t) }) : T('Everything is in.');
    const wait = st === 'pending' && pct === 100, C = 2 * Math.PI * 22, ring = `<svg class="su-ring${pct === 100 && st === 'approved' ? ' full' : ''}" viewBox="0 0 52 52" width="52" height="52" role="img" aria-label="${T('{n} percent', { n: pct })}"><circle cx="26" cy="26" r="22" fill="none" stroke="var(--line)" stroke-width="4"/><circle cx="26" cy="26" r="22" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(C * pct / 100).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 26 26)"/>${wait ? '<text x="26" y="31" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">…</text>' : ''}</svg>`;
    const stars = `<ol class="su-stars" aria-label="${T('Five stars')}">${STAR_NAMES.map((n, i) => `<li class="${starState(steps, S, i)}"${i === 4 ? ` title="${OPENING_HINT}"` : ''}>${star(starState(steps, S, i))}<span>${n}</span></li>`).join('')}</ol>`;
    const need = steps.filter(s => ['cover', 'statement', 'works'].includes(s.k) && !s.done).map(s => ({ cover: T('the cover photo'), statement: T('the statement'), works: T('3 works') })[s.k]);
    const act = s => {
      if (s.k === 'review') return st === 'pending' ? `<button class="btn g" type="button" data-st="draft">${T('Take it back')}</button>` : st === 'approved' ? `<button class="btn g" type="button" data-share>${T('Share your page')}</button>`
        : ready() ? `<button class="btn f" type="button" data-st="pending">${st === 'changes' ? T('Send again') : T('Send for review')}</button>` : `<p class="su-need">${T('First add {list}.', { list: need.join(', ').replace(/, ([^,]*)$/, T(' and $1')) })}</p>`;
      const label = s.done ? STEP_DONE[s.k] : s.go, mark = s.marked ? `<button class="su-mark" type="button" data-sumark="${s.k}" data-off>${T('Not done yet')}</button>` : !s.done ? `<button class="su-mark" type="button" data-sumark="${s.k}">${T('Mark as done')}</button>` : ''; return `<button class="btn ${next && next.k === s.k ? 'f' : 'g'}" type="button" data-su="${s.k}">${label}</button>${mark}`;
    };
    let todoSaid = false;
    const rows = steps.map((s, i) => {
      if (folded && !(next && next.k === s.k)) return '';
      const isNext = next && next.k === s.k, o = open === s.k, state = s.done ? T('Done', null, 'step') : isNext ? T('Next', null, 'step') : todoSaid ? '' : (todoSaid = true, T('To do'));
      return `<li class="su-r ${s.done ? 'done' : isNext ? 'next' : ''}${o ? ' open' : ''}"><button type="button" class="su-rh" data-suopen="${s.k}" aria-expanded="${o}"><span class="su-n" aria-hidden="true">${s.done ? '✓' : i + 1}</span><span class="su-t">${esc(s.t)}${s.sub ? ` <em>${s.sub}</em>` : ''}</span><span class="su-s">${state}</span></button>
        ${o ? `<div class="su-rb"><p class="su-why">${esc(s.why)}</p><details class="su-hd"><summary>${T('How')}</summary><p>${esc(s.how)}</p></details><div class="su-act">${act(s)}</div></div>` : ''}</li>`;
    }).join('');
    const tips = (st === 'draft' || st === 'changes') && ob.coach === 'later' ? `<p class="su-tips">${T('Tips are paused.')} <button type="button" data-sutips>${T('Resume')}</button><button type="button" data-suoff>${T('Don’t show again')}</button></p>` : (st === 'draft' || st === 'changes') && ob.coach === 'off' ? `<p class="su-tips">${T('Tips are off.')} <button type="button" data-sutips>${T('Turn on')}</button></p>` : '';
    return `<section class="su ${st === 'approved' ? 'live' : ''}" aria-label="${T('Setting up your open studio')}"><div class="su-top">${ring}<div><h2${wait ? ' class="wait"' : ''}>${wait ? T('Done · waiting for review') : T('Your open studio · {n}%', { n: pct })}</h2><p>${line}</p></div></div>${stars}${st === 'pending' || st === 'changes' || pct === 100 ? `<p class="su-hint">${OPENING_HINT}</p>` : ''}<ol class="su-list">${rows}</ol><div class="su-foot"><button type="button" class="su-fold" data-sufold aria-expanded="${!folded}">${folded ? T('All 7 steps') : T('Hide the steps')}</button>${(st === 'draft' || st === 'changes') && !ob.coach ? `<button type="button" class="su-fold" data-suway>${T('I’ll find my way')}</button>` : ''}</div>${tips}${pretend(ob) ? `<p class="su-tips">${T('This is a pretend studio: nothing is sent.')}</p>` : ''}</section>`;
  };

  const roomsCard = () => {
    const v = (S.virtual || []).find(x => x.onview), n = (S.virtual || []).length;
    return `<div class="ed-card"><a class="ed-room" href="#/studio/exhibitions"><b>${T('Exhibitions and 3D tours')}</b><span>${N(S.exhibitions.length, '1 exhibition', '{n} exhibitions')}${n ? T(' · {n} virtual', { n }) : ''}. ${T('Walkable tours, photos, rooms.')}</span></a></div>`;
  };

  // --- drawing -------------------------------------------------------------------------------------------------
  const bar = () => `<div class="ed-bar"><a class="ed-back" href="#/" aria-label="${T('Back to Open Studio')}">${arrow.back}</a>
    <div class="ed-seg" role="group" aria-label="${T('Mode')}"><button type="button" data-mode="edit" aria-pressed="${mode() === 'edit'}">${T('Edit', null, 'mode')}</button><button type="button" data-mode="view" aria-pressed="${mode() === 'view'}">${T('View', null, 'mode')}</button><a class="ed-ex" href="#/studio/exhibitions">${T('Exhibitions')}</a></div>
    <span class="ed-chip ${state()[1]}" id="edChip">${state()[0]}</span></div>`;
  const chip = (t, cls) => { const e = app.querySelector('#edChip'); if (e) { e.textContent = t || state()[0]; e.className = 'ed-chip ' + (t ? '' : state()[1]); } };

  let sub = '';                                             // '' the page itself, 'works' every work by year, 'about' the About page
  function draw() {
    if (mode() === 'edit' && sub) return drawSub();
    const y = scrollY;
    a = tools.ownPage(S);
    app.innerHTML = bar() + tools.artistPage(a);
    tools.wire();
    app.querySelector('.ed-bar').querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { setMode(b.dataset.mode); draw(); scrollTo(0, 0); });
    if (mode() === 'edit') decorate(); else app.classList.remove('ed');
    scrollTo(0, y); coachNow(); fabSync(); celebrate();
  }
  // the floating "Add works" is out of the way while it would cover something: typing, the Add-works step on screen, a docked note
  const fabSync = () => {
    const f = app.querySelector('#edAdd'); if (!f) return;
    const a = document.activeElement, typ = !!a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
    const b = app.querySelector('#edCard [data-su="works"]'), br = b && b.getBoundingClientRect();
    const onStep = !!br && br.bottom > 0 && br.top < innerHeight, vv = window.visualViewport, kb = vv && innerHeight - vv.height > 120;
    f.classList.toggle('off', scrollY < 320 || typ || onStep || kb || document.body.classList.contains('su-docked') || document.body.classList.contains('sh-open'));
  };
  ['scroll', 'resize', 'focusin', 'focusout', 'transitionend'].forEach(t => { window.removeEventListener(t, window.__edFab, true); });
  window.__edFab = () => requestAnimationFrame(() => { try { fabSync(); } catch {} });
  ['scroll', 'resize', 'focusin', 'focusout'].forEach(t => window.addEventListener(t, window.__edFab, true));
  if (window.visualViewport) { visualViewport.removeEventListener('resize', window.__edFab); visualViewport.addEventListener('resize', window.__edFab); }
  if (!window.__edFabMO) { window.__edFabMO = new MutationObserver(() => window.__edFab && window.__edFab()); window.__edFabMO.observe(document.body, { attributes: true, attributeFilter: ['class'] }); }
  // the last step ticks: a line in the studio's hand, once
  const celebrate = () => {
    const steps = setupSteps(S), ob = obGet(S);
    if (setupPct(steps) < 100 || ob.cel || S.status === 'approved' || S.status === 'pending') return;
    obSet(S, { cel: 1 }, c.cloud);
    const e = document.createElement('div'); e.className = 'ed-toast su-cel'; e.setAttribute('role', 'status'); e.innerHTML = `<span class="lh">${T('Everything is in. Now send it for review.')}</span>`;
    document.querySelectorAll('.ed-toast').forEach(x => x.remove()); document.body.append(e); setTimeout(() => e.remove(), 4800);
  };
  for (const w of S.works) if (w.createdAt === undefined) w.createdAt = S.cloud ? new Date().toISOString() : '';
  const commit = () => { for (const w of S.works) if (w.createdAt === undefined) w.createdAt = new Date().toISOString(); chip(T('Saving…')); const p = Promise.resolve(save()); p.then(() => chip(), () => chip()); return p; };
  // a model on its way is looked at again while the page is open (the server moves it on)
  clearInterval(window.__m3poll);
  if (S.cloud) window.__m3poll = setInterval(async () => {
    if (!app.isConnected) return clearInterval(window.__m3poll);
    if (document.hidden || !S.works.some(w => w.modelStatus === 'queued' || w.modelStatus === 'running')) return;
    try { const n = () => S.works.filter(w => w.modelStatus === 'done').length, was = n(); if (await (await c.cloud()).syncModels(S)) { drawWorks(); if (n() > was) { toast(T('A 3D model is ready.')); window.dispatchEvent(new CustomEvent('studio-models')); } } } catch { /* the next look */ }
  }, 15000);
  const coachNow = () => coach({ app, S: mode() === 'edit' ? S : null, screen: sub === 'about' ? 'about' : 'page', cloud: c.cloud, onPause: () => refreshCard(true) });
  const refreshCard = quiet => {
    const c0 = app.querySelector('#edCard'); if (c0) { c0.innerHTML = card(); wireCard(); }
    if (quiet !== true) coachNow();
    celebrate(); fabSync();
  };

  // real exhibitions on the page: shown in the app or hidden (an owner's switch: it is the same one as in the control room)
  const rxNorm = t => String(t || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const rxKey = x => { const M = c.M, e = (M.allExhibitions || M.exhibitions).find(y => y.kind !== 'online' && rxNorm(y.title) === rxNorm(x.title) && (y.artist === M.artist || (y.artist && y.artist.alias))); return e ? 'ex:' + e.slug : null; };
  async function rxFill(box) {
    if (!(await isAdm())) { box.remove(); return; }
    const rows = (S.exhibitions || []).map(x => [x, rxKey(x)]).filter(([, k]) => k);
    if (!rows.length) { box.remove(); return; }
    const off = k => c.M.hidden && c.M.hidden.has(k);
    box.innerHTML = `<p class="ed-order-h"><b>${T('Real exhibitions in the app')}</b><span>${T('Hide one from the app without deleting it; bring it back any time.')}</span></p>
      ${rows.map(([x, k]) => `<div class="ed-vx-row"><span class="t"><b dir="auto">${esc(x.title || T('Untitled'))}</b><small>${off(k) ? T('Hidden from the app') : T('In the app')}</small></span><button type="button" class="btn g" data-rxs="${esc(k)}">${off(k) ? T('Show in the app') : T('Hide from the app')}</button></div>`).join('')}`;
    box.querySelectorAll('[data-rxs]').forEach(b => b.onclick = async () => {
      const k = b.dataset.rxs, hide = !off(k);
      try {
        const m = await c.cloud(), s = await m.session();
        const { error } = hide ? await s.c.from('app_hidden').upsert({ key: k }) : await s.c.from('app_hidden').delete().eq('key', k);
        if (error) throw error;
      } catch (e) { toast(T('Not saved: {why}', { why: e.message || e })); return; }
      const M = c.M; M.hidden = new Set(M.hidden || []); hide ? M.hidden.add(k) : M.hidden.delete(k);
      M.exhibitions = (M.allExhibitions || M.exhibitions).filter(e => !M.hidden.has('ex:' + e.slug));
      try { const cc = JSON.parse(localStorage.getItem('os-community') || 'null'); if (cc) { cc.hidden = [...M.hidden].map(key => ({ key })); localStorage.setItem('os-community', JSON.stringify(cc)); } } catch {}
      toast(hide ? T('Hidden from the app') : T('Back in the app'));
      draw();
    });
  }
  const orderList = () => (S.exhibitions || []).map(e => ({ e, v: false }));      // (the real exhibitions only: a virtual one is not among the arches of real places)
  // virtual exhibitions on the page: who may publish, and the list with its switch
  let admin = null;
  const isAdm = async () => { if (admin !== null) return admin; try { const m = await c.cloud(), s = await m.session(); admin = !!(s && (await s.c.rpc('is_admin')).data); } catch { admin = false; } return admin; };
  const vxNote = v => v.status === 'published' ? T('On your page and in the app') : v.status === 'pending' ? T('Waiting for Open Studio to approve') : v.status === 'changes' ? (v.note ? T('Open Studio asked for a change: {note}', { note: esc(v.note) }) : T('Open Studio asked for a change')) : T('Not on your page');
  async function vxFill(box) {
    const adm = false;                         // (16.11, the owner's word: an exhibition always goes through review, his own too)
    const label = v => v.status === 'published' ? T('Take off my page') : v.status === 'pending' ? T('Take it back') : adm ? T('Show on my page') : T('Send for review');
    box.innerHTML = `<p class="ed-order-h"><b>${T('Virtual exhibitions')}</b><span>${adm ? T('You decide: it goes on your page and into the app at once.') : T('On your page and in the app once Open Studio approves it.')}</span></p>
      ${(S.virtual || []).map(v => `<div class="ed-vx-row" data-id="${esc(v.id)}"><a class="t" href="#/studio/virtual/${esc(v.id)}"><b dir="auto">${esc(v.title || T('Untitled'))}</b><small>${vxNote(v)}</small></a><button type="button" class="btn g" data-vxs="${esc(v.id)}">${label(v)}</button></div>`).join('')}`;
    box.querySelectorAll('[data-vxs]').forEach(b => b.onclick = () => {
      const v = (S.virtual || []).find(x => x.id === b.dataset.vxs); if (!v) return;
      const was = v.status, out = was === 'published' || was === 'pending';
      if (!out && !v.title) { go(`#/studio/virtual/${v.id}`); return; }
      v.status = out ? 'draft' : adm ? 'published' : 'pending'; const saving = commit(); vxFill(box);
      if (S.cloud && v.status === 'pending') return AW.sentWhen(saving, 'show', () => { v.status = was; vxFill(box); });
      toast(out ? T('{title} is off your page', { title: v.title || T('The exhibition') }) : adm ? T('{title} is on your page', { title: v.title || T('The exhibition') }) : T('Sent to Open Studio'), () => { v.status = was; commit(); vxFill(box); });
    });
  }

  function decorate() {
    app.classList.add('ed');
    const hero = app.querySelector('.hero'), wrap = app.querySelector('.hero ~ .wrap');
    // the cover: the first image people see. Tap it (or the button) to replace it or move what shows
    const cb = document.createElement('button'); cb.type = 'button'; cb.className = 'ed-cover'; cb.dataset.ed = 'cover';
    cb.innerHTML = hero.querySelector('img') ? T('✎ Change cover photo') : T('+ Add a cover photo'); hero.append(cb);
    const hi = hero.querySelector('img'); if (hi) hi.dataset.ed = 'cover';
    const ov = hero.querySelector('.ov .wrap'); ov.setAttribute('role', 'button'); ov.tabIndex = 0; ov.dataset.ed = 'profile';
    ov.querySelector('h1').insertAdjacentHTML('beforeend', '<span class="ed-pen" aria-hidden="true">✎</span>');
    // the follow row isn't for your own page
    const top = wrap.querySelector('.btns'); if (top) top.innerHTML = `<button type="button" class="btn g" data-ed="sub-about">✎ ${T('About & CV').replace('&', '&amp;')}</button>`;
    // the statement, written in place
    const st = wrap.querySelector('.statement');
    st.contentEditable = 'plaintext-only'; if (st.contentEditable !== 'plaintext-only') st.contentEditable = 'true';
    st.dataset.ph = T('Your statement, short: one paragraph, in your own voice, on what you make and why. The full statement goes in About.');
    st.textContent = S.artist.statement || '';
    st.setAttribute('role', 'textbox'); st.setAttribute('aria-multiline', 'true'); st.setAttribute('aria-label', T('Your short statement: one paragraph for the top of your page'));
    // live: the % and the step's tick follow the typing (the card is redrawn only when the step turns, so nothing jumps)
    let was = (S.artist.statement || '').trim().length >= STATEMENT_MIN, dirty = false;
    st.oninput = () => {
      const v = st.innerText.trim(); S.artist.statement = v; dirty = true;
      const now = v.length >= STATEMENT_MIN; if (now !== was) { was = now; refreshCard(true); }
    };
    st.onblur = () => { const v = st.innerText.trim(); st.textContent = v; S.artist.statement = v; if (dirty) { dirty = false; commit(); } refreshCard(); };
    app.querySelector('.ed-bar').insertAdjacentHTML('afterend', '<div class="wrap gut" id="edCard"></div>'); app.querySelector('#edCard').innerHTML = card(); wireCard();
    // the works: a list of their own (every work, by year; tap to edit, grip to reorder)
    let sec = wrap.querySelector('#works');
    if (!sec) { wrap.querySelector('.statement').closest('.wrap').insertAdjacentHTML('beforeend', '<section class="sec" id="works"></section>'); sec = wrap.querySelector('#works'); }
    sec.innerHTML = worksInner(); wireGrips(sec); wireView(sec);
    // the exhibitions
    let covers = wrap.querySelector('.covers') || wrap.querySelector('.walkbox');      // (the page shows its exhibitions as a row of arches: the same section, not a second one)
    if (!covers) { (sec || wrap).insertAdjacentHTML(sec ? 'afterend' : 'beforeend', `<section class="sec"><div class="sec-h"><h2>${T('Exhibitions')}</h2><span class="more">0</span></div><div class="covers"></div></section>`); covers = wrap.querySelector('.covers'); }
    // the virtual exhibitions: each one is on the artist's page (and in the app) or not, and the artist decides here; an owner of
    // Open Studio publishes at once, everyone else sends it for review
    if (S.cloud && (S.virtual || []).length) {
      const box = document.createElement('div'); box.className = 'ed-vx'; box.id = 'edVx';
      covers.closest('.sec').insertAdjacentElement('beforeend', box);
      vxFill(box);
    }
    // the real exhibitions: an owner of Open Studio hides one from the app (and brings it back); nothing is deleted
    if (S.cloud && (S.exhibitions || []).length) {
      const rx = document.createElement('div'); rx.className = 'ed-vx'; rx.id = 'edRx';
      covers.closest('.sec').insertAdjacentElement('beforeend', rx);
      rxFill(rx);
    }
    covers.closest('.sec').insertAdjacentHTML('beforeend', `<button type="button" class="ed-sec-add" data-ed="ex-new" style="margin-top:14px">${T('+ Add an exhibition')}</button>`);
    covers.querySelectorAll('a').forEach(x => { x.dataset.slug = x.getAttribute('href').slice(13); });
    // the order of the arches is the artist's: a list under the row, each exhibition moved up or down (first = the first arch)
    // the order of the arches: the real exhibitions and the virtual ones in one list (a virtual one stands after as many real ones as the artist chose)
    if (orderList().length > 1) {
      const L = orderList();
      covers.closest('.sec').insertAdjacentHTML('beforeend', `<div class="ed-order" id="edOrder"><p class="ed-order-h"><b>${T('Order of exhibitions')}</b><span>${T('The first is the first arch on your page.')}</span></p><ol>${L.map(({ e, v }, i) => `<li data-id="${esc(e.id)}"><span class="n">${i + 1}</span><span class="t"><b dir="auto">${esc(e.title || T('Untitled'))}</b><small>${v ? T('Virtual exhibition') : esc([e.venue, e.year].filter(Boolean).join(' · '))}</small></span><button type="button" data-mv="-1" aria-label="${T('Move {title} earlier', { title: esc(e.title || T('this exhibition')) })}"${i ? '' : ' disabled'}>↑</button><button type="button" data-mv="1" aria-label="${T('Move {title} later', { title: esc(e.title || T('this exhibition')) })}"${i < L.length - 1 ? '' : ' disabled'}>↓</button></li>`).join('')}</ol></div>`);
    }
    wrap.insertAdjacentHTML('beforeend', `${roomsCard()}<div class="ed-foot"><button type="button" class="more" id="edSo">${T('Sign out')}</button></div>`);
    wrap.querySelector('#edSo').onclick = () => c.signOut();
    // taps
    app.onclick = onTap;
    app.onkeydown = keys;
  }
  const keys = e => { if (!app.querySelector('.ed-bar') || mode() !== 'edit') return; const r = e.target.classList && e.target.classList.contains('wk') ? e.target : null; if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); workSheet(r.dataset.id); } };
    // Add works: first what it is; then only that one's own steps. A wall work comes in as it always did (the phone's photos, or where
  // the work already is); a video and a sculpture have their own ways (add-work.js)
  const flow = () => ({ S, esc, uid, sheet, toast, commit, drawWorks, refreshCard, prepare, defaults, cloud: c.cloud, showWorks: () => { const sec = app.querySelector('#works'); if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
  const kindSheet = () => sheet(T('What are you adding?'), AW.kindsHtml(), (b, close) => { b.querySelectorAll('[data-kind-of]').forEach(k => k.onclick = () => { close(); addKind(k.dataset.kindOf); }); });
  const addKind = k => k === 'video' ? AW.videoFlow(flow(), kindSheet) : k === 'sculpture' ? AW.sculptureFlow(flow(), kindSheet) : addSheet();
  const addSheet = () => { const close = sheet(T('A work for the wall'), `<div class="ed-src">
        <button type="button" data-src="phone"><b>${T('Photos from this phone')}</b><span>${T('Take or choose photos, as many as you like.')}</span></button>
        <a href="#/studio/import" data-src="site"><b>${T('Your website')}</b><span>${T('We find your images and their titles.')}</span></a>
        <a href="#/studio/import" data-src="drive"><b>Google Drive</b><span>${T('Choose images from your Drive, or paste a folder link.')}</span></a>
        <a href="#/studio/import" data-src="ig"><b>Instagram</b><span>${T('Choose from your posts.')}</span></a></div><p class="m small" style="margin:8px 0 4px">${T('Images at least 2000 px wide stay sharp up close. A work also needs its width and height (cm) to hang in a room.')}</p>`, (b, close) => {
      b.querySelector('[data-src=phone]').onclick = () => { close(); pickPhotos(); };
      b.querySelectorAll('a[data-src]').forEach(a => a.onclick = () => { try { sessionStorage.setItem('os-import-way', a.dataset.src); } catch {} close(); });
    }, '', null, () => { close(); kindSheet(); }); };
  // a page of its own inside Edit: every work by year (edit, reorder), or the About page (the story and the CV)
  function drawSub() {
    const y = scrollY;      // (drawn again after a change, it stays where it was; openSub and the mode tabs set their own place)
    app.innerHTML = bar() + `<div class="wrap gut ed-subp"><button type="button" class="ed-subback" data-ed="sub-back">${arrow.back} ${T('Your page')}</button>
      ${sub === 'works' ? '<section class="sec" id="works"></section>' : `<section class="sec"><div class="sec-h"><h2>${T('About')}</h2><span class="more">${T('your About page')}</span></div>
      <p class="m">${T('Your full artist statement, as long as you like. The short paragraph on your page stays as it is.')}</p>
      <div class="prose"><p id="edBio" contenteditable="plaintext-only" data-ph="${T('Tap here and write your full statement: what you make, why, how you work, where it comes from. Studies, shows and residencies can go here too.')}"></p></div></section>
      <section class="sec"><div class="sec-h"><h2>${T('CV')}</h2><button type="button" class="more" data-ed="cv">${cvHas(S.artist.cv) ? T('Edit') : T('Add')}</button></div>
      ${cvHas(S.artist.cv) ? `<div class="cv">${cvDoc(S.artist.cv)}</div>` : `<p class="m">${T('Education, exhibitions, awards. Add the lines you would put on a CV.')}</p>`}</section>`}</div>`
;
    app.classList.add('ed');
    app.querySelector('.ed-bar').querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { sub = ''; setMode(b.dataset.mode); draw(); scrollTo(0, 0); });
    if (sub === 'works') { drawWorks(); }
    else {
      const bio = app.querySelector('#edBio'); bio.textContent = S.artist.bio || '';
      bio.setAttribute('role', 'textbox'); bio.setAttribute('aria-multiline', 'true'); bio.setAttribute('aria-label', T('Your full artist statement, for the About page'));
      bio.onblur = () => { const v = bio.innerText.trim(); if (v !== (S.artist.bio || '')) { S.artist.bio = v; commit(); } };
    }
    app.onclick = onTap; app.onkeydown = keys; scrollTo(0, y); coachNow();
  }
  let left = 0;                                             // (where the page was when All works or About opened: back stands there)
  const openSub = k => { if (k && !sub) left = scrollY; sub = k; draw(); scrollTo({ top: k ? 0 : left, behavior: 'instant' }); };

  function wireCard() {
    app.querySelectorAll('[data-suopen]').forEach(b => b.onclick = () => {
      const k = b.dataset.suopen, was = rowOpen || (setupSteps(S).find(x => !x.done) || {}).k;
      rowOpen = was === k ? '-' : k; const c0 = app.querySelector('#edCard'); c0.innerHTML = card(); wireCard();
      const nb = c0.querySelector(`[data-suopen="${k}"]`); if (nb) nb.focus({ preventScroll: true });
    });
    app.querySelectorAll('[data-sumark]').forEach(b => b.onclick = () => { const m = { ...((obGet(S) || {}).marked || {}) }; if (b.hasAttribute('data-off')) delete m[b.dataset.sumark]; else m[b.dataset.sumark] = true; obSet(S, { marked: m }, c.cloud); rowOpen = null; refreshCard(true); });
    app.querySelectorAll('[data-su]').forEach(b => b.onclick = () => {
      const k = b.dataset.su;
      if (k === 'cover') coverSheet();
      else if (k === 'statement') { const s = app.querySelector('.statement'); s.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => s.focus(), 350); }
      else if (k === 'cv') openSub('about');
      else if (k === 'works') kindSheet();
      else if (k === 'real') go('#/studio/exhibition/new');
      else if (k === 'virtual') go(vxPlace());
    });
    app.querySelectorAll('[data-sufold]').forEach(b => b.onclick = () => { const was = obGet(S).fold === undefined ? true : !!obGet(S).fold; obSet(S, { fold: !was }, c.cloud); rowOpen = null; refreshCard(true); const f = app.querySelector('[data-sufold]'); if (f) f.focus({ preventScroll: true }); });
    app.querySelectorAll('[data-suway]').forEach(b => b.onclick = () => { obSet(S, { coach: 'later', fold: true }, c.cloud); refreshCard(true); });
    app.querySelectorAll('[data-suoff]').forEach(b => b.onclick = () => { obSet(S, { coach: 'off' }, c.cloud); refreshCard(true); });
    app.querySelectorAll('[data-sutips]').forEach(b => b.onclick = () => { obSet(S, { coach: 'on' }, c.cloud); refreshCard(); });
    app.querySelectorAll('[data-share]').forEach(b => b.onclick = async () => {
      const slug = (a && a.slug) || S.slug || '';
      const url = slug && window.shareLink ? await window.shareLink('by', slug, `/artist/${slug}`) : `${location.origin}${location.pathname}#/artist/${slug}`;
      try { if (navigator.share) { await navigator.share({ title: S.artist.name, text: T('{name} on Open Studio', { name: S.artist.name }), url }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(url); toast(T('Link copied')); } catch { prompt(T('Copy your page’s link'), url); }
    });
    app.querySelectorAll('[data-st]').forEach(b => b.onclick = async () => {
      b.disabled = true;
      try {
        if (S.cloud) { const d = await (await c.cloud()).setStatus(b.dataset.st); S.status = d.status; S.note = d.note || ''; } else S.status = b.dataset.st;
        draw(); if (S.cloud && b.dataset.st === 'pending') AW.sentSheet('page'); else toast(b.dataset.st === 'pending' ? T('Sent. We’ll write here if anything should change.') : T('Back in your drafts.'));
      } catch (e) { b.disabled = false; toast(e.message); }
    });
  }

  // --- taps on the page ------------------------------------------------------------------------------------------
  function onTap(e) {
    if (!app.querySelector('.ed-bar') || mode() !== 'edit') return;      // (in View, and on every page after the studio, a tap does what it does for a visitor: a work opens)
    const t = e.target;
    if (t.closest('[contenteditable]')) return;
    const mv = t.closest('#edOrder [data-mv]');
    if (mv) {
      e.preventDefault(); const id = mv.closest('li').dataset.id, L = orderList(), i = L.findIndex(x => x.e.id === id), j = i + +mv.dataset.mv;
      if (i < 0 || j < 0 || j >= L.length) return;
      const was = S.exhibitions.slice(), wasOrd = (S.virtual || []).map(v => [v, v.ord]); [L[i], L[j]] = [L[j], L[i]];
      S.exhibitions = L.filter(x => !x.v).map(x => x.e); let nr = 0; for (const x of L) { if (x.v) x.e.ord = nr; else nr++; }
      const y = scrollY; commit(); draw(); scrollTo({ top: y, behavior: 'instant' });
      const li = [...app.querySelectorAll('#edOrder li')].find(x => x.dataset.id === id), again = li && (li.querySelector(`[data-mv="${mv.dataset.mv}"]:not(:disabled)`) || li.querySelector('[data-mv]:not(:disabled)')); if (again) again.focus({ preventScroll: true });
      toast(T('Order changed'), () => { S.exhibitions = was; wasOrd.forEach(([v, o]) => { v.ord = o; }); commit(); draw(); });
      return;
    }
    const ed = t.closest('[data-ed]'), row = t.closest('a.row[data-slug]'), cv = t.closest('.covers a[data-slug], .walkbox .wc[data-slug]');
    if (t.closest('.row > span:last-child')) { e.preventDefault(); return; }
    if (ed) { e.preventDefault(); ({ cover: coverSheet, profile: profileSheet, 'work-new': () => kindSheet(), 'work-add': () => kindSheet(), 'ex-new': () => go('#/studio/exhibition/new'), cv: cvSheet, 'sub-works': () => openSub('works'), 'sub-about': () => openSub('about'), 'sub-back': () => openSub('') })[ed.dataset.ed](); return; }
    const rk = t.closest('[data-m3retake]'); if (rk && t.closest('.wk')) { e.preventDefault(); workSheet(t.closest('.wk').dataset.id, true); return; }
    const ad = t.closest('[data-m3add]'); if (ad && t.closest('.wk')) { e.preventDefault(); const w3 = S.works.find(x => x.id === t.closest('.wk').dataset.id); if (w3) make3d(w3); return; }
    const pt = t.closest('[data-m3photos]'); if (pt && t.closest('.wk')) { e.preventDefault(); const w3 = S.works.find(x => x.id === t.closest('.wk').dataset.id); if (w3) photos3d(w3); return; }
    const rt = t.closest('[data-m3retry]'); if (rt && t.closest('.wk')) { e.preventDefault(); const w3 = S.works.find(x => x.id === t.closest('.wk').dataset.id); if (w3) retry3d(w3); return; }
    const wk = t.closest('.wk');
    if (wk) { if (!t.closest('.wk-grip')) workSheet(wk.dataset.id); return; }
    if (t.closest('[data-pick]')) { e.preventDefault(); kindSheet(); return; }
    if (cv) { e.preventDefault(); const x = tools_ex(cv.dataset.slug); if (x) go('#/studio/exhibition/' + x.id); return; }
    if (t.closest('.hero ~ .wrap a[href^="#/work/"],.hero ~ .wrap a[href^="#/exhibition/"],.ov-now a')) e.preventDefault();
  }
  const tools_work = slug => { const w = c.M.works.find(x => x.slug === slug); return w && S.works.find(x => x.id === w.id); };
  const tools_ex = slug => { const x = c.M.exhibitions.find(y => y.slug === slug); return x && S.exhibitions.find(y => y.id === x.id); };

  // the cover: the page's first image. Replace it, and drag it to choose what shows (a focal point, never a crop of the file)
  function coverSheet() {
    const hi = app.querySelector('.hero img');
    let cur = hi ? (hi.currentSrc || hi.src) : '', pos = S.artist.heroPos || '50% 50%', changed = false;
    sheet(T('Cover photo'), `<p class="m">${cur ? T('This is the first picture people see on your page. Drag it to choose what shows.') : T('This is the first picture people see on your page.')}</p>
      <div class="ed-crop" id="crop">${cur ? `<img src="${esc(cur)}" alt="${T('Your cover photo')}" style="object-position:${esc(pos)}"><i>${T('Drag to move')}</i>` : `<i>${T('No cover photo yet')}</i>`}</div>
      <input type="file" accept="image/*" hidden id="coverFile">
      <div class="ed-two"><button type="button" class="btn f" data-pick>${cur ? T('Replace photo') : T('Choose a photo')}</button><button type="button" class="btn g" data-done>${T('Done')}</button></div>`, (b, close) => {
      const box = b.querySelector('#crop'), f = b.querySelector('#coverFile');
      const xy = () => pos.split(' ').map(v => parseFloat(v));
      box.onpointerdown = ev => {
        const im = box.querySelector('img'); if (!im || !im.naturalWidth) return;
        const r = box.getBoundingClientRect(), k = Math.max(r.width / im.naturalWidth, r.height / im.naturalHeight);
        const ox = im.naturalWidth * k - r.width, oy = im.naturalHeight * k - r.height, [x0, y0] = xy(), sx = ev.clientX, sy = ev.clientY;
        box.setPointerCapture(ev.pointerId);
        const mv = m => {
          const nx = ox > 1 ? Math.min(100, Math.max(0, x0 - (m.clientX - sx) / ox * 100)) : x0, ny = oy > 1 ? Math.min(100, Math.max(0, y0 - (m.clientY - sy) / oy * 100)) : y0;
          pos = `${nx.toFixed(1)}% ${ny.toFixed(1)}%`; im.style.objectPosition = pos; changed = true;
        };
        const up = () => { box.removeEventListener('pointermove', mv); box.removeEventListener('pointerup', up); box.removeEventListener('pointercancel', up); };
        box.addEventListener('pointermove', mv); box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
      };
      b.querySelector('[data-pick]').onclick = () => f.click();
      f.onchange = async () => {
        if (!f.files[0]) return;
        const [big, small] = await Promise.all([asDataURL(f.files[0], 1600), asDataURL(f.files[0], 400)]);
        S.artist.hero = big; S.artist.photo = small; S.artist.heroPos = ''; pos = '50% 50%'; cur = big; changed = false;
        box.innerHTML = `<img src="${esc(big)}" alt="${T('Your cover photo')}"><i>${T('Drag to move')}</i>`; b.querySelector('[data-pick]').textContent = T('Replace photo');
        commit(); refreshCard();
      };
      b.querySelector('[data-done]').onclick = () => { if (changed) { S.artist.heroPos = pos; commit(); } close(); draw(); };
    });
  }

  // --- the works, as a list of their own: every work, by year, a tap to edit, a grip to reorder -------------------
  const pending = w => S.cloud && (/^blob:/.test(w.image || '') || (w.photos || []).some(p => /^blob:/.test(p.image)));
  const yearKey = w => String(w.year || '').slice(0, 4) || T('Undated');
  // by year or by kind, the artist's choice for their page; by kind, the sections in the order they set
  const view = () => viewOf(S.artist.worksView);
  const chev = d => `<svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d < 0 ? 'M4.5 12.500 10 7l5.500 5.500' : 'M4.500 7.500 10 13l5.500-5.500'}"/></svg>`;
  const viewBox = () => {
    const by = view().by, secs = sectionsOf(S.works, S.artist.worksView);
    return `<fieldset class="wv" id="wkView"><legend>${T('Show works')}</legend><div class="m3seg" role="radiogroup">${[['year', T('By year')], ['kind', T('By medium')]].map(([k, l]) => `<label><input type="radio" name="wv" value="${k}" ${by === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
      ${by === 'kind' ? `<ol class="wv-o" aria-label="${T('The order of the sections')}">${secs.map(([k, l], i) => `<li data-k="${k}"><b>${kindTitle(k)}</b><small>${l.length}</small>${[-1, 1].map(d => `<button type="button" data-kmv="${d}" aria-label="${T(d < 0 ? 'Move {title} up' : 'Move {title} down', { title: kindTitle(k) })}"${(d < 0 ? i : i < secs.length - 1) ? '' : ' disabled'}>${chev(d)}</button>`).join('')}</li>`).join('')}</ol><button type="button" class="kb-all" data-kinds>${T('Something in the wrong section? Set the kind of several works')}</button>` : ''}</fieldset>`;
  };
  const setView = v => { S.artist.worksView = { by: v.by, order: v.order }; commit(); drawWorks(); };
  function wireView(sec) {
    sec.querySelectorAll('[name=wv]').forEach(r => r.onchange = () => { setView({ ...view(), by: r.value }); const f = app.querySelector(`#wkView [value=${r.value}]`); if (f) f.focus({ preventScroll: true }); });
    sec.querySelectorAll('[data-kmv]').forEach(b => b.onclick = e => {
      e.stopPropagation(); const k = b.closest('li').dataset.k, d = +b.dataset.kmv, on = sectionsOf(S.works, S.artist.worksView).map(([x]) => x), to = on[on.indexOf(k) + d]; if (!to) return;
      const order = view().order.filter(x => x !== k); order.splice(order.indexOf(to) + (d > 0 ? 1 : 0), 0, k); setView({ by: 'kind', order });
      const q = d2 => app.querySelector(`#wkView li[data-k="${k}"] [data-kmv="${d2}"]:not(:disabled)`), f = q(d) || q(-d); if (f) f.focus({ preventScroll: true });
    });
    const m = sec.querySelector('[data-kinds]'); if (m) m.onclick = e => { e.stopPropagation(); kindsSheet(); };
  }
  // the kind of several works in one go: tick them, then tap the kind (a video is filed by its file, so it isn't here)
  function kindsSheet() {
    const list = () => S.works.filter(w => !videoOf(w)), ks = KIND_ORDER.filter(k => k !== 'Video');
    sheet(T('What kind are they?'), `<p class="m" style="margin:0 0 6px">${T('Tick the works, then tap their kind below.')}</p><button type="button" class="kb-all"></button><div class="kb-l">${sectionsOf(list(), S.artist.worksView).flatMap(([, l]) => l).map(w => `<label class="kb-r"><input type="checkbox" value="${esc(w.id)}"><img src="${esc(w.thumb || w.image)}" alt="" loading="lazy" decoding="async"><span><b><bdi>${esc(w.title || T('Untitled'))}</bdi></b><span data-kn>${T(kindOf(w), null, 'kind')}</span></span></label>`).join('')}</div>`, b => {
      const sh = b.closest('.sh'), box = [...b.querySelectorAll('input')], all = b.querySelector('.kb-all'), chips = [...sh.querySelectorAll('.kb-c')], why = sh.querySelector('.m3why');
      const fix = () => { const n = box.filter(i => i.checked).length; chips.forEach(c0 => { c0.disabled = !n; }); all.textContent = n === box.length ? T('Clear all') : T('Tick all'); why.textContent = n ? N(n, '1 work ticked', '{n} works ticked') : ''; };
      box.forEach(i => { i.onchange = fix; }); all.onclick = () => { const on = box.some(i => !i.checked); box.forEach(i => { i.checked = on; }); fix(); }; fix();
      chips.forEach(c0 => c0.onclick = () => {
        const k = c0.dataset.k, on = box.filter(i => i.checked), was = on.map(i => { const w = S.works.find(x => x.id === i.value); return [w, w.category, w.kind]; });
        was.forEach(([w]) => { w.category = k; if (isFlat(w) && w.kind === 'object') w.kind = 'work'; });
        on.forEach(i => { i.checked = false; i.closest('.kb-r').querySelector('[data-kn]').textContent = T(k, null, 'kind'); }); fix(); commit(); drawWorks();
        why.textContent = N(on.length, '1 work is now in {k}', '{n} works are now in {k}', { k: kindTitle(k) });
      });
    }, `<p class="m3why" role="status"></p><div class="kd"><div class="kd-row">${ks.map(k => `<button type="button" class="kb-c" data-k="${k}">${T(k, null, 'kind')}</button>`).join('')}</div></div>`);
  }
  const worksInner = () => {
    const n = S.works.length;
    const head = `<div class="sec-h"><h2>${sub ? T('All works', null, 'title') : T('Works')}</h2><span class="more">${n}</span></div>`;
    if (!n) return `${head}<div class="wk-empty"><b>${T('No works yet')}</b><p>${T('Paintings and photographs, videos, sculptures: start with one.')}</p>
      <button type="button" class="btn f" data-pick>${T('Add works')}</button></div>`;
        const yearsOf = l => [...new Set(l.map(yearKey))].sort((a, b) => (a === T('Undated')) - (b === T('Undated')) || +b - +a).map(y => [y, l.filter(w => yearKey(w) === y)]);
    const groups = yearsOf(S.works), byKind = view().by === 'kind';
    const row = w => {
      const up = pending(w), vid = videoOf(w), size = w.width && w.height ? `${w.height} × ${w.width}${w.depth ? ` × ${w.depth}` : ''} ${T('cm')}` : '';
      const meta = (vid ? [T('Video', null, 'kind'), vid.seconds ? clock(vid.seconds) : ''].filter(Boolean).join(' · ') : MED(w.medium)) || (size ? '' : T('No details yet')), pic = w.modelStatus === 'done' && w.modelPoster && !isFlat(w) ? pubUrl(w.modelPoster) : (w.thumb || w.image);
      return `<div class="wk${up ? ' up' : ''}" data-id="${esc(w.id)}" role="button" tabindex="0" aria-label="${T('Edit {title}', { title: esc(w.title || T('Untitled')) })}"><span class="wk-im"><img src="${esc(pic)}" alt="" loading="lazy" decoding="async">${vid ? videoMark(vid.seconds) : w.modelStatus === 'done' && w.modelPath && !isFlat(w) ? '<i class="mk">3D</i>' : ''}${up ? `<i class="wk-spin" title="${T('Uploading')}"></i>` : ''}</span>
        <span class="wk-t"><b dir="auto">${esc(w.title || T('Untitled'))}</b>${meta ? `<span dir="auto">${esc(meta)}</span>` : ''}${size ? `<span class="wk-sz" dir="ltr">${esc(size)}</span>` : ''}${m3Line(w)}${up ? `<em class="up">${T('Uploading…')}</em>` : !size && w.kind !== 'object' ? `<em>${T('Add its size')}</em>` : ''}</span>
        <button type="button" class="wk-grip" aria-label="${T('Move {title}: drag, or use the up and down arrow keys', { title: esc(w.title || T('Untitled')) })}"></button></div>`;
    };
    if (!sub) return `<div class="sec-h"><h2>${T('Recent works')}</h2></div><div class="wk-list wk-short">${newestFirst(S.works).slice(0, 5).map(row).join('')}</div>
      <button type="button" class="ed-sec-add" data-ed="work-add" style="margin-top:12px">${T('+ Add works')}</button>
      ${n ? `<button type="button" class="wk-all" data-ed="sub-works" style="margin-top:10px"><span>${n > 5 ? T('All works') : T('Edit and reorder')}</span><span class="n">${n}</span><span aria-hidden="true">${arrow.next}</span></button>` : ''}`;
    return `${head}${viewBox()}<p class="wk-hint">${T('Tap a work to edit. Drag the dots to reorder within a year.')} <a href="#/studio/import">${T('Import from a website')}</a></p>
      <button type="button" class="ed-sec-add" data-ed="work-add" style="margin:0 0 14px">${T('+ Add works')}</button>
      ${byKind ? sectionsOf(S.works, S.artist.worksView).map(([k, l]) => `<div class="wk-g"><h3>${kindTitle(k)} <small>${l.length}</small></h3>${yearsOf(l).map(([y, m]) => `<h4>${esc(y)}</h4><div class="wk-list" data-g="${k} ${esc(y)}">${m.map(row).join('')}</div>`).join('')}</div>`).join('') : groups.map(([g, l]) => `<div class="wk-g"><h3>${esc(g)}</h3><div class="wk-list" data-g="${esc(g)}">${l.map(row).join('')}</div></div>`).join('')}`;
  };
  function drawWorks() {
    const sec = app.querySelector('#works'); if (!sec) return;
    sec.innerHTML = worksInner(); wireGrips(sec); wireView(sec);
  }
  // the works of one list take, in the new order, the places they held in the artist's order
  function commitOrder(list) {
    const ids = [...list.querySelectorAll('.wk')].map(x => x.dataset.id);
    const slots = S.works.map((w, i) => ids.includes(w.id) ? i : -1).filter(i => i >= 0), byId = new Map(S.works.map(w => [w.id, w]));
    slots.forEach((at, n) => { S.works[at] = byId.get(ids[n]); });
    commit();
  }
  function wireGrips(sec) {
    sec.querySelectorAll('.wk-list').forEach(list => list.querySelectorAll('.wk').forEach(r => {
      const g = r.querySelector('.wk-grip');
      g.onpointerdown = ev => {
        ev.preventDefault(); g.setPointerCapture(ev.pointerId); r.classList.add('drag');
        const move = m => {
          const rows = [...list.querySelectorAll('.wk')];
          const over = rows.find(o => o !== r && m.clientY > o.getBoundingClientRect().top && m.clientY < o.getBoundingClientRect().bottom);
          if (over) { const after = rows.indexOf(over) > rows.indexOf(r); list.insertBefore(r, after ? over.nextSibling : over); }
          if (m.clientY > innerHeight - 90) scrollBy(0, 14); else if (m.clientY < 110) scrollBy(0, -14);
        };
        const up = () => { g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up); r.classList.remove('drag'); commitOrder(list); };
        g.addEventListener('pointermove', move); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
      };
      g.onkeydown = e => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        e.preventDefault();
        if (e.key === 'ArrowUp' && r.previousElementSibling) list.insertBefore(r, r.previousElementSibling);
        else if (e.key === 'ArrowDown' && r.nextElementSibling) list.insertBefore(r.nextElementSibling, r);
        else return;
        g.focus(); commitOrder(list);
      };
    }));
  }

  // --- details a work is given at once: remembered from the last one, so the next is a tap ---------------------
  const KINDS = ['Painting', 'Sculpture', 'Drawing', 'Print', 'Photography', 'Video', 'Installation', 'Other'], NEW_KINDS = KINDS.filter(k => k !== 'Video');      // (a photo can't be a video: that one starts from its file)
  const DEF = 'os-work-defaults';
  const defaults = () => { try { return JSON.parse(localStorage.getItem(DEF) || '{}') || {}; } catch { return {}; } };
  const remember = w => { try { localStorage.setItem(DEF, JSON.stringify({ kind: w.category || '', year: w.year || '', medium: w.medium || '', width: w.width || '', height: w.height || '' })); } catch {} };
  const kindChips = (cur, list = KINDS) => `<fieldset class="kd"><legend>${T('Kind')}</legend><div class="kd-row">${list.map(k => `<label class="kd-c"><input type="radio" name="kind" value="${k}" ${cur === k ? 'checked' : ''}><span>${T(k, null, 'kind')}</span></label>`).join('')}</div></fieldset>`;
  // frames (opt-in, owner #75): a work hangs bare unless the artist chooses one; the choice rides on the work as { kind, glass } and the 3D rooms read it
  const FRAMES = [['none', 'No frame'], ['black', 'Thin black'], ['white', 'Thin white'], ['oak', 'Natural oak'], ['gilt', 'Gilt'], ['box', 'Box frame']];
  const frameOf = w => { const f = w && w.frame; return !f ? { kind: 'none', glass: false } : typeof f === 'string' ? { kind: f, glass: false } : { kind: f.kind || 'none', glass: !!f.glass }; };
  const frameBlock = w => { const f = frameOf(w); return `<fieldset class="kd fr"><legend>${T('Frame')}</legend>
      <div class="fr-pv" aria-hidden="true"><span class="fr-w fr-${f.kind}${f.glass ? ' gl' : ''}"><img src="${esc(w.thumb || w.image || '')}" alt=""></span></div>
      <div class="kd-row">${FRAMES.map(([k, l]) => `<label class="kd-c"><input type="radio" name="frame" value="${k}" ${f.kind === k ? 'checked' : ''}><span>${T(l)}</span></label>`).join('')}</div>
      <div class="kd-row"><label class="kd-c"><input type="checkbox" name="glass" ${f.glass ? 'checked' : ''}><span>${T('Under glass')}</span></label></div>
      <p class="m small">${T('Works hang bare unless you choose a frame.')}</p></fieldset>`; };
  const mediumList = () => `<datalist id="mediums">${[...new Set([...['Oil on canvas', 'Acrylic on canvas', 'Oil on paper', 'Watercolour on paper', 'Ink on paper', 'Charcoal on paper', 'Ceramic', 'Bronze', 'Mixed media'].map(m => T(m, null, 'medium')), ...S.works.map(w => w.medium).filter(Boolean)])].map(m => `<option value="${esc(m)}">`).join('')}</datalist>`;

  // a photo is decoded once and made twice (the page's size and a small one): in an account they wait as object URLs
  // until the upload, in the pretend studio they are small data URLs the browser keeps
  async function prepare(file, mode) {
    let src, W, H, done = () => {};
    try { if (self.createImageBitmap) { const b = await createImageBitmap(file, { imageOrientation: 'from-image' }); src = b; W = b.width; H = b.height; done = () => b.close && b.close(); } } catch {}
    if (!src) {
      const url = URL.createObjectURL(file);
      src = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('not an image')); i.src = url; });
      W = src.naturalWidth; H = src.naturalHeight; done = () => URL.revokeObjectURL(url);
    }
    try {
      const make = (long, q) => { const k = Math.min(1, long / Math.max(W, H)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k)); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return new Promise(ok => c.toBlob(ok, 'image/jpeg', q)); };
      const keep = b => mode === 'blob' ? URL.createObjectURL(b) : new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
      const full = await make(mode === 'blob' ? 2000 : 1100, mode === 'blob' ? 0.86 : 0.8), small = await make(640, 0.8);
      if (!full || !small) throw new Error('not an image');
      return { image: await keep(full), thumb: await keep(small), W, H };
    } finally { done(); }
  }

  // --- sheets ---------------------------------------------------------------------------------------------------
  function sheet(title, html, wireIt, foot, onClose, onBack) {
    document.querySelectorAll('.ed-toast').forEach(x => x.remove());   // (a note about the last thing never sits on the next one)
    const el = document.createElement('div'); el.className = 'sh-back';
    el.innerHTML = `<div class="sh" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="sh-h">${onBack ? `<button type="button" class="sh-bk" aria-label="${T('Back')}"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg></button>` : ''}<b>${esc(title)}</b><button type="button" class="sh-x" aria-label="${T('Close')}">×</button></div><div class="sh-b">${html}</div>${foot ? `<div class="sh-f">${foot}</div>` : ''}</div>`;
    document.body.append(el); document.body.classList.add('sh-open');
    const opener = document.activeElement;
    const close = () => { el.remove(); if (onClose) onClose(); if (!document.querySelector('.sh-back')) document.body.classList.remove('sh-open'); document.removeEventListener('keydown', key); if (opener && opener.focus && document.contains(opener)) try { opener.focus({ preventScroll: true }); } catch {} };
    const out = () => { if (!(el.__guard && el.__guard(close))) close(); };      // (files chosen and not sent: it asks first, add-work.js)
    const key = e => { if (e.key === 'Escape' && el === [...document.querySelectorAll('.sh-back')].pop()) { e.stopImmediatePropagation(); out(); } };      // (one Escape, one sheet)
    document.addEventListener('keydown', key);
    el.onclick = e => { if (e.target === el) out(); };
    el.querySelector('.sh-x').onclick = out;
    if (onBack) el.querySelector('.sh-bk').onclick = onBack;
    wireIt(el.querySelector('.sh-b'), close);
    return close;
  }
  // --- bringing photos in: the phone's own picker (camera, library, files), many at once, one sheet for all of them ---
  const pickerFor = (many, onFiles) => {
    let el = document.getElementById('edPick');
    if (!el) { el = document.createElement('input'); el.type = 'file'; el.id = 'edPick'; el.hidden = true; el.tabIndex = -1; document.body.append(el); }
    return () => {
      el.multiple = !!many; el.accept = 'image/*'; el.value = '';
      el.onchange = () => { const fs = [...el.files]; el.value = ''; if (fs.length) onFiles(fs); };
      el.click();
    };
  };
  const pickPhotos = pickerFor(true, files => addWorks(files));
  const nameOf = n => { const s = String(n || '').replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').trim(); return /^(img|dsc|pxl|image|photo|screenshot|whatsapp|\d)/i.test(s) && /\d{3,}/.test(s) ? '' : s; };

  function addWorks(files) {
    files = files.filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif|avif|gif)$/i.test(f.name || ''));
    if (!files.length) return toast(T('Choose photos of your work (JPEG, PNG or HEIC).'));
    if (files.length > 40) { toast(T('Forty at a time: the rest after.')); files = files.slice(0, 40); }
    const d = defaults(), mode = S.cloud ? 'blob' : 'data', one = files.length === 1;
    const items = files.map(f => ({ id: uid(), file: f, title: nameOf(f.name), width: '', height: '', p: null, err: false, gone: false }));
    const last = d.width && d.height ? `${d.width} × ${d.height}` : '';
    const card = (it, i) => `<div class="ad-card${one ? ' one' : ''}" data-i="${i}"><span class="ad-im"><img alt="" hidden><i class="ad-wait">${T('Preparing…')}</i></span>
      <div class="ad-f"><input name="t" aria-label="${T('Title of photo {n}', { n: i + 1 })}" placeholder="${T('Title (optional)')}" value="${esc(it.title)}" autocomplete="off" enterkeyhint="done">
        <div class="ad-sz"><input name="w" inputmode="decimal" aria-label="${T('Width in centimetres')}" placeholder="${T('W', null, 'ph')}"><span aria-hidden="true">×</span><input name="h" inputmode="decimal" aria-label="${T('Height in centimetres')}" placeholder="${T('H', null, 'ph')}"><span aria-hidden="true">${T('cm')}</span></div>
        ${last ? `<button type="button" class="ad-same" data-same>${T('Same size as the last: {size}', { size: esc(last) })}</button>` : ''}<p class="ad-err small" role="alert" hidden></p></div>
      ${one ? '' : `<button type="button" class="ad-rm" aria-label="${T('Leave this photo out')}">×</button>`}</div>`;
    const word = n => n === 1 ? 'work' : 'works';
    sheet(one ? T('Add a work') : T('Add {n} works', { n: files.length }), `<form class="st-form" id="adForm" novalidate><div class="ad-list">${items.map(card).join('')}</div>
      <div class="ad-all"><p class="ad-h">${one ? T('About the work') : T('The same for all of them')}</p>${kindChips(d.kind, NEW_KINDS)}
      <div class="st-row yr"><label>${T('Year')}<input name="year" inputmode="numeric" maxlength="4" value="${esc(d.year || new Date().getFullYear())}" autocomplete="off"></label><label>${T('Medium')}<input name="medium" list="mediums" placeholder="${T('e.g. Oil on canvas')}" value="${esc(d.medium || '')}" autocomplete="off"></label></div>${mediumList()}</div></form>`, (b, close) => {
      const f = b.querySelector('#adForm'), cards = [...f.querySelectorAll('.ad-card')], go = b.closest('.sh').querySelector('#adGo');
      const label = () => { const n = items.filter(x => !x.gone).length; go.textContent = n ? N(n, 'Add this work to my page', 'Add {n} works to my page') : T('Nothing to add'); go.disabled = !n; };
      label();
      // each photo is brought to a size the page needs, one at a time, so the sheet stays quick under the thumb
      let chain = Promise.resolve();
      items.forEach((it, i) => {
        it.ready = chain = chain.then(() => prepare(it.file, mode)).then(p => {
          it.p = p; const c = cards[i], im = c.querySelector('img'); im.src = p.thumb; im.hidden = false; c.querySelector('.ad-wait').hidden = true;
        }, () => {
          it.err = true; const c = cards[i]; c.querySelector('.ad-wait').hidden = true; const e = c.querySelector('.ad-err'); e.hidden = false; e.textContent = T('This file couldn’t be read as a photo.');
        });
      });
      cards.forEach((c, i) => {
        const it = items[i];
        c.querySelector('[name=t]').oninput = e => { it.title = e.target.value; };
        c.querySelector('[name=w]').oninput = e => { it.width = e.target.value; };
        c.querySelector('[name=h]').oninput = e => { it.height = e.target.value; };
        const same = c.querySelector('[data-same]'); if (same) same.onclick = () => { c.querySelector('[name=w]').value = it.width = d.width; c.querySelector('[name=h]').value = it.height = d.height; same.hidden = true; };
        const rm = c.querySelector('.ad-rm'); if (rm) rm.onclick = () => { it.gone = true; c.remove(); label(); if (!items.some(x => !x.gone)) close(); };
      });
      f.onsubmit = async e => {
        e.preventDefault(); go.disabled = true; go.textContent = T('Preparing…');
        await Promise.all(items.map(x => x.ready));
        const ok = items.filter(x => !x.gone && x.p && !x.err);
        if (!ok.length) { go.disabled = false; label(); return; }
        const dd = new FormData(f), shared = { year: String(dd.get('year') || '').trim(), medium: String(dd.get('medium') || '').trim(), category: dd.get('kind') || '' };
        const made = ok.map(x => ({ id: uid(), title: x.title.trim() || T('Untitled'), ...shared, width: +x.width || '', height: +x.height || '', depth: '', framed: 'no', image: x.p.image, thumb: x.p.thumb, check: null }));
        S.works.unshift(...made);
        const lastSized = made.slice().reverse().find(m => m.width && m.height);
        remember({ ...shared, width: lastSized ? lastSized.width : d.width, height: lastSized ? lastSized.height : d.height });
        commit(); close(); drawWorks(); refreshCard();
        const sec = app.querySelector('#works'); if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        const ids = made.map(m => m.id);
        toast(N(made.length, '1 work added', '{n} works added'), () => { S.works = S.works.filter(x => !ids.includes(x.id)); commit(); drawWorks(); refreshCard(); });
        // the checks of sharpness, light and proportions run after, when the thumb is free
        ok.forEach((x, i) => setTimeout(() => checkImage(x.file).then(m => { made[i].check = { W: m.W, H: m.H, long: m.long, mean: m.mean, clipped: m.clipped, sharp: m.sharp, backdrop: m.backdrop }; }, () => {}), 800 + i * 400));
      };
      go.onclick = () => f.requestSubmit();
      setTimeout(() => { const t = cards[0] && cards[0].querySelector('[name=t]'); if (t && !t.value) t.focus({ preventScroll: true }); }, 350);
    }, `<button type="submit" class="btn f wide" id="adGo">${T('Add to my page')}</button>`);
  }

  // the page's address, under its name: the artist's to change until the page is approved (then links are out)
  function linkLine(box, saved) {
    const open = !S.approvedAt && !['approved', 'hidden'].includes(S.status);
    box.className = 'sl';
    box.innerHTML = `<p class="m small">${T('Your link:')} <bdi dir="ltr">eladamsalem.com/open-studio/#/artist/<b>${esc(S.slug)}</b></bdi>${open ? ` <button type="button" class="sl-go">${T('Change')}</button>` : ''}</p>${saved ? `<p class="m small" role="status">${T('Link saved')}</p>` : ''}`;
    const go = box.querySelector('.sl-go'); if (!go) return;
    go.onclick = () => {
      box.innerHTML = `<label>${T('The end of your link')}<input class="sl-in" dir="ltr" maxlength="50" autocapitalize="off" autocorrect="off" spellcheck="false" value="${esc(S.slug)}"></label>
        <p class="m small">${T('English letters, numbers and hyphens, 3 to 50.')}</p><p class="err m small" role="alert"></p>
        <div class="btns"><button type="button" class="btn f sl-ok">${T('Save link')}</button><button type="button" class="btn g sl-no">${T('Cancel')}</button></div>`;
      const i = box.querySelector('.sl-in'), ok = box.querySelector('.sl-ok'), err = box.querySelector('.err');
      const keep = async () => {
        const slug = i.value.trim().toLowerCase(), bad = slug !== S.slug && slugProblem(slug);
        if (bad) { err.textContent = bad === 'chars' ? T('Only English letters, numbers and hyphens (not first or last).') : bad === 'length' ? T('Between 3 and 50 characters.') : T('That word is kept for the app. Try another.'); return; }
        ok.disabled = true;
        try { if (slug !== S.slug) { if (S.cloud) await (await c.cloud()).setSlug(slug); S.slug = slug; save(); } linkLine(box, true); }
        catch (e) { ok.disabled = false; err.textContent = e.message; }
      };
      ok.onclick = keep;
      i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); keep(); } };
      box.querySelector('.sl-no').onclick = () => linkLine(box);
      i.focus();
    };
  }

  function profileSheet() {
    const p = S.artist;
    sheet(T('About you'), `<form class="st-form"><label>${T('Name')}<input name="name" required value="${esc(p.name)}"></label>
      ${S.slug ? '<div id="slBox"></div>' : ''}
      <div class="st-row"><label>${T('You make')}<input name="discipline" placeholder="${T('Painter')}" value="${esc(p.discipline)}"></label><label>${T('City')}<input name="city" value="${esc(p.city)}"></label></div>
      <div class="st-row"><label>Instagram<input name="instagram" autocapitalize="off" placeholder="@yourname" value="${esc(p.instagram)}"></label><label>${T('Website')}<input name="link" type="text" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="yoursite.com" value="${esc(p.link)}"></label></div>
      <div class="btns"><button class="btn f" type="submit">${T('Done')}</button></div></form>`, (b, close) => {
      const f = b.querySelector('form');
      if (S.slug) linkLine(b.querySelector('#slBox'));
      f.onsubmit = e => { e.preventDefault(); const d = new FormData(f); Object.assign(S.artist, { name: d.get('name').trim() || p.name, discipline: d.get('discipline').trim(), city: d.get('city').trim(), instagram: d.get('instagram').trim(), link: ((l) => l && !/^[a-z][a-z0-9+.-]*:\/\//i.test(l) ? 'https://' + l : l)(d.get('link').trim()) }); commit(); close(); draw(); };
    });
  }

  // edit one work, in a sheet: the photo on top, then what a visitor reads, then its size; delete is undoable
  function workSheet(id, retake) {
    const old = id ? S.works.find(x => x.id === id) : null;
    if (!old) return;
    const w = old;
    let pending = null;
    sheet(T('Edit work'), `<form class="st-form" id="wkForm" novalidate>
      <div id="vdtop" class="vd-top" hidden></div><div class="wk-prev" data-photo><span class="wk-pv"><img src="${esc(w.thumb || w.image || '')}" alt="${T('Photo of {title}', { title: esc(w.title) })}"></span><button type="button" class="btn g" data-pick>${T('Change photo')}</button></div><fieldset id="psbox" hidden><legend>${T('Photos')}</legend><p class="m small" style="margin:0 0 8px">${T('Tap a photo to make it the main one: the small square among your works. The others open with the work.')}</p><div data-strip></div></fieldset>
      <div class="chk" aria-live="polite"></div>
      <label>${T('Title')}<input name="title" value="${esc(w.title)}" autocomplete="off" enterkeyhint="next"></label>
      ${kindChips(w.category || (kindOf(w) === 'Other' ? '' : kindOf(w)))}
      <div class="st-row yr"><label>${T('Year')}<input name="year" inputmode="numeric" maxlength="4" value="${esc(w.year)}" autocomplete="off"></label><label>${T('Medium')}<input name="medium" list="mediums" placeholder="${T('e.g. Oil on canvas')}" value="${esc(w.medium)}" autocomplete="off"></label></div>${mediumList()}
      <fieldset><legend data-szl>${T('Size, in centimetres')}</legend><div class="st-row three"><label>${T('Width')}<input name="width" inputmode="decimal" value="${esc(w.width)}"></label><label>${T('Height')}<input name="height" inputmode="decimal" value="${esc(w.height)}"></label><label data-dep>${T('Depth')}<input name="depth" inputmode="decimal" placeholder="${T('Optional')}" value="${esc(w.depth)}"></label></div></fieldset>
      <div id="frbox">${frameBlock(w)}</div><div id="vdbox" hidden></div>
      <div id="m3box" hidden></div><p class="err m small" role="alert"></p></form>`, (b, close) => {
      const f = b.querySelector('#wkForm'), img = f.querySelector('.wk-pv img'), chk = f.querySelector('.chk');
      let meta = w.check;
      const refresh = () => { const v = verdict(meta, { width: +f.width.value, height: +f.height.value }).filter(([l, t]) => l !== 'ok' && t !== T('No image yet.')); chk.innerHTML = v.length ? checks(v) : ''; };
      refresh(); f.width.oninput = f.height.oninput = refresh;
      // 3D: for a sculpture, ceramic, installation or object (the kind chips decide, live)
      const m3 = f.querySelector('#m3box');
      const draw3 = () => { const k = f.querySelector('[name=kind]:checked'); m3.hidden = !is3d({ ...w, category: k ? k.value : w.category }); m3.innerHTML = m3.hidden ? '' : m3Block(w); wire3(m3, f, w, draw3); };
      f.querySelectorAll('[name=kind]').forEach(r => r.addEventListener('change', draw3)); draw3();
      // a sculpture has photos, not one photo: the main one first
      const shots = [{ image: w.image, thumb: w.thumb || w.image }, ...photosOf(w)], ps = f.querySelector('#psbox'); AW.photoStrip(flow(), ps.querySelector('[data-strip]'), shots);
      const drawP = () => { const k = (f.querySelector('[name=kind]:checked') || {}).value || w.category; ps.hidden = !is3d({ ...w, category: k }); f.querySelector('[data-photo]').hidden = !ps.hidden || (k === 'Video' && !!videoOf({ ...w, category: 'Video' })); };
      f.querySelectorAll('[name=kind]').forEach(r => r.addEventListener('change', () => setTimeout(drawP))); setTimeout(drawP);
      // a video: its player, its sound and its link, instead of a photo, a frame and a depth
      const vb = f.querySelector('#vdbox'), vt = f.querySelector('#vdtop');
      const drawV = () => {
        const on = (f.querySelector('[name=kind]:checked') || {}).value === 'Video', v = videoOf({ ...w, category: 'Video' });
        f.querySelector('#frbox').hidden = f.querySelector('[data-dep]').hidden = on; f.querySelector('[data-photo]').hidden = on && !!v; vb.hidden = vt.hidden = !on; f.querySelector('[data-szl]').textContent = on ? T('Size on the wall (cm)') : T('Size, in centimetres');
        if (on === (vb.dataset.on === '1')) return; vb.dataset.on = on ? '1' : '';
        vb.innerHTML = on && v ? AW.videoFields(w) : ''; vt.innerHTML = !on ? '' : v ? `${playerHtml({ ...w, video: { ...v, link: '' } })}<button type="button" class="btn g" data-vid>${v.src ? T('Change the video') : T('Add the video')}</button>` : `<p class="m">${T('Choose the video itself: up to 3 minutes play here.')}</p><button type="button" class="btn f" data-vid>${T('Choose a video')}</button>`;
        if (!on) return; mountPlayers(vt); vt.querySelector('[data-vid]').onclick = () => { close(); AW.videoFlow(flow(), null, old); };
        if (f.link) f.link.onblur = () => { f.querySelector('.err').textContent = AW.linkBad(f.link); };
        const r = v && v.w / v.h; if (r) { f.width.oninput = () => { if (+f.width.value) f.height.value = Math.round(f.width.value / r * 10) / 10; }; f.height.oninput = () => { if (+f.height.value) f.width.value = Math.round(f.height.value * r * 10) / 10; }; }
      };
      f.querySelectorAll('[name=kind]').forEach(r => r.addEventListener('change', drawV)); drawV();
      { const on = f.querySelector('.kd-row [name=kind]:checked'); if (on) { const c = on.closest('.kd-c'), row = c.parentElement, a = c.getBoundingClientRect(), r = row.getBoundingClientRect(); row.scrollLeft += a.left + a.width / 2 - r.left - r.width / 2; } }      // (the chosen kind is in sight)
      const fw = f.querySelector('.fr-w'), drawFrame = () => { fw.className = 'fr-w fr-' + f.frame.value + (f.glass.checked ? ' gl' : ''); }; f.querySelectorAll('[name=frame],[name=glass]').forEach(i => i.addEventListener('change', drawFrame));
      if (retake) { const mk = m3.querySelector('[data-m3make]'); if (mk) mk.click(); }
      const pick = pickerFor(false, async files => {
        const file = files[0]; if (!file) return;
        chk.innerHTML = `<p class="m small">${T('Preparing the photo…')}</p>`;
        try {
          const p = await prepare(file, S.cloud ? 'blob' : 'data'); pending = p; img.src = p.thumb;
          const m = await checkImage(file); meta = { W: m.W, H: m.H, long: m.long, mean: m.mean, clipped: m.clipped, sharp: m.sharp, backdrop: m.backdrop }; pending.check = meta;
        } catch { chk.innerHTML = checks([['no', T('This file couldn’t be read as an image.')]]); return; }
        refresh();
      });
      f.querySelector('[data-pick]').onclick = pick;
      f.onsubmit = e => {
        e.preventDefault();
        if (f.link && AW.linkBad(f.link)) { f.querySelector('.err').textContent = AW.linkBad(f.link); f.link.focus(); return; }
        const dd = new FormData(f), n = { title: dd.get('title').trim() || T('Untitled'), year: String(dd.get('year') || '').trim(), medium: dd.get('medium').trim(), category: dd.get('kind') || '',
          width: +dd.get('width') || '', height: +dd.get('height') || '', depth: +dd.get('depth') || '',
          frame: dd.get('frame') === 'none' && !dd.get('glass') ? null : { kind: dd.get('frame') || 'none', glass: !!dd.get('glass') } };
        if (isFlat(n) && w.kind === 'object') n.kind = 'work';                  // (filed as flat now: out of the objects)
        if (n.category === 'Video') { n.depth = ''; n.frame = null; if (old.video) { n.video = { ...old.video, sound: f.sound ? f.sound.checked : old.video.sound }; const l = safeLink(f.link && f.link.value); if (l) n.video.link = l.href; else delete n.video.link; } }
        if (!ps.hidden) { const l = shots.filter(x => x.image); if (shots.some(x => !x.image)) { f.querySelector('.err').textContent = T('Preparing the photo…'); return; } if (l.length) Object.assign(n, { image: l[0].image, thumb: l[0].thumb, photos: l.slice(1).map(x => ({ image: x.image, thumb: x.thumb })) }); }
        else if (pending) Object.assign(n, { image: pending.image, thumb: pending.thumb, check: pending.check });
        Object.assign(old, n); remember(old); commit(); close(); drawWorks(); refreshCard();
      };
      b.closest('.sh').querySelector('[data-save]').onclick = () => f.requestSubmit();
      b.closest('.sh').querySelector('[data-del]').onclick = () => { close(); removeWork(old); };
    }, `<button type="button" class="btn f" data-save>${T('Save')}</button><button type="button" class="btn g danger" data-del>${T('Delete')}</button>`);
  }
  // --- 3D: a sculpture, ceramic or object made into a model people turn in their hand (studio/design/sculpture-3d/CONTRACT.md) ---
  const is3d = w => !isFlat(w) && (w.kind === 'object' || /sculpt|object|installation|ceramic/i.test(w.category || '') || !!w.modelPath);
  const M3S = { queued: T('Waiting to be made'), running: T('Making the 3D model'), done: T('3D ready'), draft: T('3D draft'), failed: T('3D didn’t work') };
  // a finished model is "3D ready" only when the pipeline didn't mark it rough (job note starting "draft"/"rough", see syncModels); no mark = ready
  const m3State = w => w.modelStatus === 'done' && w.modelQuality === 'draft' ? 'draft' : w.modelStatus;
  const M3E = { queued: T('Usually within an hour'), running: T('Usually within an hour') };
  // (in Hebrew, a Latin name or word inside a sentence keeps its own direction: no colon or comma jumping to the wrong side)
  const lat = h => document.documentElement.dir === 'rtl' ? h.replace(/<[^>]*>|([A-Za-z0-9][A-Za-z0-9’'.+\-]*(?: [A-Za-z0-9][A-Za-z0-9’'.+\-]*)*)/g, (m, l) => l ? `<bdi>${l}</bdi>` : m) : h;
  const sizeOfWork = w => ({ h: +w.height || 0, w: +w.width || 0, d: +w.depth || 0 });
  const viewer = () => import('./space/viewer3d.js');
  const open3d = w => viewer().then(m => m.openViewer({ title: w.title, model: m.pubUrl(w.modelPath), poster: m.pubUrl(w.modelPoster), photo: w.image, h: w.height, w: w.width, d: w.depth }));
  // the pipeline writes why a model failed in English; known notes are read in the artist's language, the rest stay as written
  const m3Note = n => {
    if (!n) return T('We couldn’t make a model from those files.');
    let m = n.match(/^We need at least 8 clear photos of the sculpture and found (\d+)\. .*/);
    if (m) return T('We need at least 8 clear photos of the sculpture and found {n}. Take 12 or more in one slow round, close together, or a slow video.', { n: m[1] });
    m = n.match(/^We could only line up (\d+) of your (\d+) photos\. .*/);
    if (m) return T('We could only line up {reg} of your {total} photos. Take more photos, closer together, in even light, and avoid shiny glare on glaze.', { reg: m[1], total: m[2] });
    return T(n);
  };
  // the line on a work's card: where its model stands, and a way out when it failed
  const m3Line = w => isFlat(w) ? '' : !w.modelStatus ? (/sculpt/i.test(w.category || '') ? `<button type="button" class="m3-retry" data-m3add>${T('Build it in 3D')}</button>` : '') : `<span class="m3s ${m3State(w)}" role="status">${M3S[m3State(w)] || ''}</span>${M3E[w.modelStatus] ? `<span class="m3e">${M3E[w.modelStatus]}</span>` : ''}${m3State(w) === 'draft' ? `<span class="m3n draft">${T('The shape came out rough. Retake the photos for a cleaner model.')}</span><button type="button" class="m3-retry" data-m3retake>${T('Retake')}</button>` : ''}${w.modelStatus === 'failed' ? `<span class="m3n">${esc(m3Note(w.modelNote))}</span><button type="button" class="m3-retry" data-m3retry>${T('Try again')}</button> <button type="button" class="m3-retry" data-m3photos>${T('Show it with its photos')}</button>` : ''}`;
  // the 3D didn't work: the photos already sent for it become the work's photos (nothing is sent again), and it stands without 3D until the artist tries again
  async function photos3d(w, done) {
    try {
      toast(T('Bringing its photos…')); const cl = await c.cloud(), l = await cl.photosOfScan(w); w.photos = [...photosOf(w), ...l].slice(0, 11); w.modelStatus = ''; w.modelNote = '';
      commit(); drawWorks(); if (done) done(); toast(l.length ? N(l.length, '1 photo added. You can choose the main one in Edit.', '{n} photos added. You can choose the main one in Edit.') : T('It is shown with its photo.'));
    } catch (e) { toast(e.message || T('That didn’t work.')); }
  }
  async function retry3d(w) {
    try {
      const cl = S.cloud ? await c.cloud() : null; if (!cl) return toast(T('Sign in as an artist to make 3D models from photos or video.'));
      Object.assign(w, await cl.retryModel(w, sizeOfWork(w))); commit(); drawWorks(); AW.sentSheet('model');
    } catch (e) { toast(e.message || T('That didn’t work.')); }
  }
  // the 3D part of the edit sheet: what to do next, by where the model stands
  const m3Block = w => {
    const st = w.modelStatus, ph = pubUrl(w.modelPoster || '');
    const draft = m3State(w) === 'draft';
    if (st === 'done' && w.modelPath) return `<div class="m3b"><div class="m3h"><b>3D</b><span class="m3s ${draft ? 'draft' : 'done'}">${draft ? M3S.draft : M3S.done}</span></div>
      <div class="m3r">${ph ? `<img src="${esc(ph)}" alt="" width="84" height="84">` : ''}<p class="m small">${draft ? T('The shape came out rough. People can already turn it, and you can retake the photos for a cleaner model.') : T('People can turn it in their hand, and it stands in your virtual exhibitions at its real size.')}</p></div>
      <div class="m3a"><button type="button" class="btn f" data-m3view>${T('View in 3D')}</button><button type="button" class="btn g" data-m3place>${T('Where it stands')}</button><button type="button" class="btn ${draft ? 'f' : 'g'}" data-m3make>${draft ? T('Retake') : T('Make it again')}</button></div>${w.modelOk === '' && S.cloud ? `<div class="m3ok"><p class="m small">${T('Does it look right? Then we can delete the photos of the scan. Your model stays.')}</p><button type="button" class="btn g" data-m3ok>${T('It looks right')}</button></div>` : ''}</div>`;
    if (st === 'queued' || st === 'running') return `<div class="m3b"><div class="m3h"><b>3D</b><span class="m3s ${st}">${M3S[st]}</span></div>
      <p class="m small">${st === 'queued' ? T('Your files are in and waiting their turn. It is usually ready within an hour. You can leave this page: the card shows when it is ready.') : T('It is usually ready within an hour. You can leave this page: the card shows when it is ready.')}</p></div>`;
    if (st === 'failed') return `<div class="m3b"><div class="m3h"><b>3D</b><span class="m3s failed">${M3S.failed}</span></div>
      <p class="m small">${esc(m3Note(w.modelNote))}</p>
      <div class="m3a"><button type="button" class="btn f" data-m3retry>${T('Try again')}</button><button type="button" class="btn g" data-m3make>${T('Choose new files')}</button><button type="button" class="btn g" data-m3photos>${T('Show it with its photos')}</button></div></div>`;
    return `<div class="m3b"><div class="m3h"><b>3D</b></div><p class="m small">${T('Make a model people can turn in their hand. From photos, a short video, or a 3D file from a scanner app.')}</p>
      <div class="m3a"><button type="button" class="btn f" data-m3make>${T('Make it 3D')}</button></div></div>`;
  };
  // wires the buttons of a 3D part (in the edit sheet): f is the form whose size fields the 3D steps fill in, redraw puts the part back
  function wire3(box, f, w, redraw) {
    const on = (sel, fn) => { const b = box.querySelector(sel); if (b) b.onclick = fn; };
    on('[data-m3make]', () => make3d(w, f, redraw));
    on('[data-m3view]', () => open3d(w));
    on('[data-m3place]', () => AW.placementSheet(flow(), w, redraw));
    on('[data-m3ok]', async () => { try { w.modelOk = await (await c.cloud()).approveModel(w.id); redraw(); toast(T('Thank you. The scan photos will be deleted.')); } catch (e) { toast(e.message || T('That didn’t work.')); } });
    on('[data-m3photos]', () => photos3d(w, () => { document.querySelectorAll('.sh-back .sh-x').forEach(x => x.click()); }));
    on('[data-m3retry]', async () => { await retry3d(w); redraw(); });
  }
  const make3d = (w, f, done) => AW.make3d(flow(), w, f, done || (() => { drawWorks(); }));      // (the ways in, the real size, Send: add-work.js)
  // delete at once, with the way back: the photo stays where it is kept, so Undo is the work as it was
  function removeWork(wk) {
    const at = S.works.indexOf(wk); if (at < 0) return;
    const ex = (S.exhibitions || []).map(x => [x, (x.works || []).slice()]), vs = (S.virtual || []).map(v => [v, v.works.slice()]);
    S.works.splice(at, 1);
    (S.exhibitions || []).forEach(x => { x.works = (x.works || []).filter(i => i !== wk.id); }); (S.virtual || []).forEach(v => { v.works = v.works.filter(i => i !== wk.id); });
    commit(); drawWorks(); refreshCard();
    toast(T('“{title}” deleted', { title: wk.title || T('Untitled') }), () => {
      S.works.splice(Math.min(at, S.works.length), 0, wk); ex.forEach(([x, l]) => { x.works = l; }); vs.forEach(([v, l]) => { v.works = l; });
      commit(); drawWorks(); refreshCard();
    });
  }

  function cvSheet() {
    let m = cvNorm(S.artist.cv);
    const save = () => { S.artist.cv = cvStore(m); commit(); };
    const field = (n, label, v, extra = '') => `<label>${label}<input name="${n}" value="${esc(v)}" ${extra}></label>`;
    sheet(T('Your CV'), `<div id="cvBody"></div><div class="btns"><button class="btn f" type="button" data-done>${T('Done')}</button></div>`, (b, close) => {
      const body = b.querySelector('#cvBody');
      const list = () => {
        const d = m.details;
        body.innerHTML = `<div class="cvd-det"><div class="two">${field('born', T('Born'), d.born, 'inputmode="numeric" placeholder="1988" autocomplete="off"')}${field('birthplace', T('Place of birth'), d.birthplace, `placeholder="${T('Haifa, Israel')}" autocomplete="off"`)}</div>
          ${field('lives', T('Lives and works in'), d.lives, `placeholder="${T('Tel Aviv, Israel')}" autocomplete="off"`)}${field('website', T('Website (shown only if you add it)'), d.website, 'inputmode="url" autocapitalize="off" autocomplete="off"')}${field('email', T('Email (shown only if you add it)'), d.email, 'inputmode="email" autocapitalize="off" autocomplete="off"')}</div>${cvDoc(cvStore(m), true)}`;
        body.querySelectorAll('.cvd-det input').forEach(i => i.onchange = () => { m.details[i.name] = i.value.trim(); save(); });
        body.querySelectorAll('[data-add]').forEach(x => x.onclick = () => item(x.dataset.add, -1));
        body.querySelectorAll('.cvd-l').forEach(x => x.onclick = () => item(x.dataset.k, +x.dataset.i));
      };
      const item = (k, i) => {
        const def = CV_SECTIONS.find(s => s.k === k), sec = m.sections.find(s => s.k === k), it = i >= 0 ? sec.items[i] : { year: '', title: '', place: '', city: '' };
        body.innerHTML = `<form class="cvf"><h3 style="margin:0">${esc(def.t)}</h3><div class="two">${field('year', T('Year'), it.year, 'placeholder="2024" autocomplete="off"')}${field('title', T('Title'), it.title, `placeholder="${esc(def.ph.title)}" autocomplete="off"`)}</div>
          ${field('place', T('Place or institution'), it.place, `placeholder="${esc(def.ph.place)}" autocomplete="off"`)}${field('city', T('City, country'), it.city, `placeholder="${T('Berlin, Germany')}" autocomplete="off"`)}
          <div class="btns"><button class="btn f" type="submit">${T('Save')}</button><button class="btn g" type="button" data-back>${T('Cancel')}</button>${i >= 0 ? `<button type="button" class="cvf-rm" data-rm>${T('Delete')}</button>` : ''}</div></form>`;
        const f = body.querySelector('form'); f.querySelector(i >= 0 ? '[name=title]' : '[name=year]').focus({ preventScroll: true });
        f.querySelector('[data-back]').onclick = list;
        if (i >= 0) f.querySelector('[data-rm]').onclick = () => { sec.items.splice(i, 1); save(); list(); };
        f.onsubmit = e => { e.preventDefault(); const v = n => f.querySelector(`[name=${n}]`).value.trim(); const nx = { ...it, year: v('year'), title: v('title'), place: v('place'), city: v('city') };
          if (nx.title || nx.year) { if (i >= 0) sec.items[i] = nx; else sec.items.push(nx); save(); } list(); };
      };
      list();
      b.querySelector('[data-done]').onclick = () => { close(); draw(); };
    });
  }

  draw();
  obLoad(S, c.cloud).then(ch => { if (ch && app.isConnected) refreshCard(); });
  if (window.__pendingFiles) { const fs = window.__pendingFiles; window.__pendingFiles = null; setTimeout(() => addWorks(fs), 250); }
  if (act) ({ cover: coverSheet, portrait: coverSheet, profile: profileSheet, 'work-new': () => kindSheet(), 'work-video': () => addKind('video'), 'work-sculpture': () => addKind('sculpture'), 'ex-new': () => go('#/studio/exhibition/new'), 'works': () => app.querySelector('#works') && app.querySelector('#works').scrollIntoView() }[act.split(':')[0]] || (() => {}))();
  if (act && act.startsWith('work:')) workSheet(act.slice(5));
  if (act && act.startsWith('make3d:')) { setMode('edit'); draw(); workSheet(act.slice(7), true); }      // (from an exhibition: a sculpture that needs its 3D first)
}
