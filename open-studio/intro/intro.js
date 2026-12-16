// Open Studio's welcome, direction A "One Sky, one take" (the owner's choice, 30.11; critic-passed prototype in studio/design/onboarding/prototype,
// SPEC.md has every number below). It shows once per account, after sign-up (and the details step) and BEFORE "I make art / I'm here to look":
// the live sky at this hour, the pencil writing "Welcome to Open Studio, <name>.", one film (map, Ritual, the museum: rendered, never recorded),
// then the live sky again with the empty place that is yours and the two buttons. auth.js owns what the buttons do (the role), and when it was seen.
// The film is chosen by measuring the line (hi 1170 px, light 780 px, else three stills); reduced motion, Save-Data: the stills only.
import { sky } from '../sky.js';
import { t as T, isHe } from '../i18n/i18n.js';      // (English is the key; Hebrew from i18n/he.js)

const BASE = new URL('./', import.meta.url).href;
const Q = new URLSearchParams(location.search);
const RM = () => Q.get('rm') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(r => setTimeout(r, ms));
const seeded = i => { const x = Math.sin(i * 999.7) * 43758.5453; return x - Math.floor(x); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// a pencil circle, gone round a little more than once, never quite closed (Home's own pencilRing), centred on cx, cy
const ringD = (cx, cy, r, i = 3, wob = 1.6) => { const a = seeded(i) * 6, N = Math.max(30, Math.round(r * .7)), f = 30 / N; let d = ''; for (let k = 0; k <= N; k++) { const kk = k * f, t = a + kk / 26 * Math.PI * 2, rr = r * (1 + Math.sin(kk * .9 + i) * wob / 100 + kk * .0006); d += `${k ? 'L' : 'M'}${(cx + Math.cos(t) * rr).toFixed(1)} ${(cy + Math.sin(t) * rr).toFixed(1)}`; } return d; };
const bez = (x1, y1, x2, y2) => t => { if (t <= 0) return 0; if (t >= 1) return 1; let lo = 0, hi = 1, u = t; for (let i = 0; i < 28; i++) { u = (lo + hi) / 2; const x = 3 * (1 - u) ** 2 * u * x1 + 3 * (1 - u) * u * u * x2 + u ** 3; if (x < t) lo = u; else hi = u; } return 3 * (1 - u) ** 2 * u * y1 + 3 * (1 - u) * u * u * y2 + u ** 3; };
const IRIS = bez(.65, 0, .35, 1), OUT = bez(.23, 1, .32, 1);
const decodeImg = src => new Promise(r => { const i = new Image(); i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => r(i)); i.onerror = () => r(null); i.src = src; });

// the sky at this hour (Home's SKIES)
const SKIES = [[5, '#F9D9C9,#F4DCE6 38%,#DCDDF4 70%,#CFE2F2'], [11, '#CFE6F5,#DDE3F7 40%,#EEE0F1 75%,#F8E6DF'], [16, '#F8D3C6,#F2C9D8 40%,#D9CDEF 72%,#C9D4F0'], [20, '#D3CCEE,#C7CFEE 45%,#D9D2F0 75%,#EBDDF0']];
// the stars: real people and real works (Elad Amsalem and his works; public-domain artists and works from the app's demo world)
const STARS = [
  { id: 'elad', kind: 'artist', ring: 0, d: 60, x: -78, y: -52, z: 0 },
  { id: 'ritual', kind: 'tour', ring: 0, d: 54, x: 92, y: 36, z: 30 },
  { id: 'together', kind: 'work', ring: 1, d: 42, x: -170, y: 112, z: 150 },
  { id: 'morisot', kind: 'artist', ring: 1, d: 46, x: 150, y: -150, z: 120 },
  { id: 'cradle', kind: 'work', ring: 1, d: 42, x: 236, y: -40, z: 220 },
  { id: 'klint', kind: 'artist', ring: 1, d: 44, x: -190, y: -190, z: 240 },
  { id: 'tenlargest', kind: 'work', ring: 1, d: 40, x: -60, y: 190, z: 280 },
  { id: 'cassatt', kind: 'artist', ring: 1, d: 44, x: 80, y: 230, z: 320 },
  { id: 'hokusai', kind: 'work', ring: 2, d: 40, x: -260, y: 20, z: 380 },
  { id: 'valadon', kind: 'artist', ring: 2, d: 42, x: 230, y: 150, z: 420 },
  { id: 'pearl', kind: 'work', ring: 2, d: 40, x: 10, y: -260, z: 460 },
  { id: 'celebration', kind: 'work', ring: 2, d: 40, x: 170, y: -300, z: 360 },
  { id: 'gathering', kind: 'work', ring: 2, d: 40, x: -150, y: -330, z: 420 },
  { id: 'two', kind: 'work', ring: 2, d: 40, x: 280, y: 290, z: 520 },
].map(s => ({ ...s, img: `${BASE}img/s-${s.id}.jpg` }));
const TIES = [['elad', 'ritual'], ['elad', 'together'], ['elad', 'celebration', 'maybe'], ['morisot', 'cradle'], ['klint', 'tenlargest'], ['cassatt', 'pearl', 'maybe'], ['valadon', 'two', 'maybe'], ['ritual', 'cassatt', 'maybe'], ['hokusai', 'gathering', 'maybe']];
// small lights travelling along the ties at the end: artists and the people who love their work finding each other (never a number)
const LIGHTS = [['elad', 'ritual', 0], ['cassatt', 'pearl', .3], ['morisot', 'cradle', .55], ['klint', 'tenlargest', .8], ['valadon', 'two', .15], ['elad', 'together', .65]];
const MOTES = Array.from({ length: 60 }, (_, i) => ({ x: (seeded(i + 1) - .5) * 1900, y: (seeded(i + 51) - .5) * 2300, z: (seeded(i + 101) - .5) * 1900, r: .6 + seeded(i + 151) * 1.6 }));

// --- the film: loaded while the person is still signing in (preload(), called from auth.js while the person types their name) --------------------------------------
// One rung is chosen by measuring the line on the first segment (hi: 1170 wide, 3x; light: 780 wide; else the stills). Blobs, not streaming:
// what plays is already on the phone, so nothing stalls mid-take.
let FILM = null, filmP = null;
function manifest() {
  if (!filmP) filmP = fetch(BASE + 'film.json').then(r => r.json()).then(j => {
    for (const r of Object.values(j.rungs)) for (const c of ['hevc', 'h264']) r[c] = r[c].map(u => BASE + u);
    j.stills = j.stills.map(u => BASE + u); return (FILM = j);
  });
  return filmP;
}
const Load = {
  started: false, rung: null, codec: null, seg: [null, null, null], still: [null, null, null], rate: 0, onRate: null, stillsDone: null,
  async start() {
    if (this.started) return; this.started = true;
    const F = await manifest().catch(() => null); if (!F) { this.rung = 'none'; return; }
    const v = document.createElement('video');
    this.codec = v.canPlayType('video/mp4; codecs="hvc1.1.6.L153.B0"') ? 'hevc' : 'h264';
    const force = Q.get('net');
    if (RM() || force === 'stills' || (navigator.connection && navigator.connection.saveData)) { this.rung = 'stills'; this.stills(); return; }
    this.run(force).catch(e => { console.warn('film', e); this.rung = 'stills'; this.stills(); });
  },
  url(rung, k) { return FILM.rungs[rung][this.codec][k]; },
  bytes(rung) { return FILM.rungs[rung][this.codec + 'Bytes'].reduce((a, b) => a + b, 0); },
  async run(force) {
    let rung = force === 'light' ? 'light' : 'hi';
    const ctl = new AbortController();
    const first = this.grab(this.url(rung, 0), ctl.signal, true);
    if (!force) {
      // the line, measured from the first byte on (latency apart), over at least 0.9 s or 350 KB
      const r = await Promise.race([first.then(() => 'done'), new Promise(res => { this.onRate = res; })]);
      const need = b => b * 8 / FILM.dur * 1.25;               // the rung's average bitrate, with 25% to spare
      if (r !== 'done') {
        if (this.rate < need(this.bytes('hi'))) { ctl.abort(); first.catch(() => {}); rung = this.rate >= need(this.bytes('light')) ? 'light' : 'stills'; }
      }
    }
    this.rung = rung;
    if (rung === 'stills') { await this.stills(); return; }
    this.seg[0] = rung === 'hi' && !ctl.signal.aborted ? await first : await this.grab(this.url(rung, 0));
    for (let k = 1; k < 3; k++) this.seg[k] = await this.grab(this.url(rung, k));
    this.stills();                                          // last: for reduced motion and as the net under a failed segment
  },
  async grab(url, signal, measure) {
    const r = await fetch(url, { signal }); if (!r.ok) throw new Error(url + ' ' + r.status);
    const rd = r.body.getReader(), parts = []; let n = 0, tFirst = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length;
      if (!tFirst) tFirst = performance.now();
      if (measure && this.onRate) { const dt = (performance.now() - tFirst) / 1000; if (dt > .9 || n > 350000) { this.rate = n * 8 / Math.max(dt, .05); const f = this.onRate; this.onRate = null; f('rate'); } } }
    if (measure && this.onRate) { this.rate = 1e9; const f = this.onRate; this.onRate = null; f('done'); }
    return URL.createObjectURL(new Blob(parts, { type: 'video/mp4' }));
  },
  stills() {
    if (!this.stillsDone) this.stillsDone = Promise.all(FILM.stills.map(async (src, k) => { if (this.still[k]) return; const i = await decodeImg(src); if (i) this.still[k] = src; }));
    return this.stillsDone;
  },
  ready(k) { return !!this.seg[k]; },
};
let cssP = null;
const styles = () => cssP || (cssP = new Promise(res => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = BASE + 'intro.css'; l.onload = l.onerror = () => res(); document.head.appendChild(l); }));
export function preload() { styles(); Load.start().catch(() => {}); }


// --- the screen ----------------------------------------------------------------------------------------------------------------------------------------------------
const MARKUP = (first) => `
  <div id="sky"><div id="skybox"></div></div>
  <div class="yours" id="yours"><div class="b"><div class="glow"></div><svg viewBox="-6 -6 112 112" aria-hidden="true"><path id="yoursRing"/></svg></div><span class="lh">${T('yours')}</span></div>
  <div id="take" aria-hidden="true">
    <img class="still" id="st1" alt=""><img class="still" id="st2" alt=""><img class="still" id="st3" alt="">
    <video id="vA" muted playsinline preload="auto" disablepictureinpicture disableremoteplayback></video>
    <video id="vB" muted playsinline preload="auto" disablepictureinpicture disableremoteplayback></video>
    <div class="scrim paper" id="scP"></div><div class="scrim dark" id="scD"></div>
    <div id="notes"></div>
  </div>
  <svg id="ring" aria-hidden="true"><path/></svg>
  <div class="hello" id="hello" aria-live="polite"><span class="w"><span id="hw1">${T('Welcome to Open')}</span><span id="hw2">${first ? T('Studio, <span class="live">{name}.</span>', { name: esc(first) }) : T('Studio.')}</span></span><p id="hwLine">${T('A world of art, made by people.')}</p></div>
  <div class="cap dark" id="c1" style="bottom:calc(46px + var(--sb))"><h2>${T('Real exhibitions, on the map, today.')}</h2><p class="credit">${T('Tel Aviv · 29 art places · 39 shows on this week')}</p></div>
  <div class="cap light" id="c2" style="bottom:calc(64px + var(--sb))"><h2>${T('Artists’ own exhibitions. Walk in from your phone.')}</h2><p class="credit">${T('Ritual · Elad Amsalem · in 3D')}</p></div>
  <div class="cap light" id="c3" style="bottom:calc(64px + var(--sb))"><h2>${T('A museum of shows that could never hang in one place.')}</h2><p class="credit">${T('The museum · under one sky')}</p></div>
  <div id="tap" aria-hidden="true"></div>
  <div id="chrome"><div class="prog" id="prog"><i><b></b></i><i><b></b></i><i><b></b></i><i><b></b></i><i><b></b></i></div><button class="skip" id="skip" type="button">${T('Skip')}</button></div>
  <div class="hint" id="hint">${T('Hold to pause · Tap for next')}</div>
  <section class="scr" id="room" aria-label="${T('There’s room for you')}">
    <div class="sheet"><div class="fade" style="top:-70px"></div>
      <p class="lede in-up" id="r1">${T('Artists and the people who love their work, in one place.')}</p>
      <h1 class="in-up" id="r2">${T('There’s room for you.')}</h1>
      <div class="btns in-up" id="r3"><button class="btn pill" id="bArtist" type="button" data-pick="artist">${T('I make art')}</button><button class="btn ghost pill" id="bLook" type="button" data-pick="lover">${T('I’m an art lover')}</button></div>
    </div>
  </section>`;

// opts: { name, onEnd() (the person reached the choice: it was seen), onPick(role) }. Returns a function that stops everything.
export function mount(host, opts = {}) {
  const first = String(opts.name || '').trim().split(/\s+/)[0] || '';
  host.innerHTML = `<div id="oi" class="hs" role="region" aria-label="${T('Welcome to Open Studio')}">${MARKUP(first)}</div>`;
  const root = host.querySelector('#oi'), $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)];
  const W = () => root.clientWidth, H = () => root.clientHeight;
  const rm = RM(), live = () => root.isConnected;
  let S = null, F = null, lightsOn = 0;
  const hour = Q.has('hour') ? +Q.get('hour') : new Date().getHours();
  const sk = [...SKIES].reverse().find(([h]) => hour >= h) || SKIES[3];
  $('#sky').style.setProperty('--hs-sky', `linear-gradient(180deg,${sk[1]} 100%)`);
  const take = $('#take'), vids = [$('#vA'), $('#vB')], chrome = $('#chrome'), prog = $$('#prog b'), tap = $('#tap');
  const P = { phase: 'off', t: 0, k: -1, held: false, last: 0, raf: 0, helloT: 0, waitT: 0, endIris: false };
  const HELLO = 4.3;                                         // the live sky's beat, in seconds
  let ringRaf = 0, driftRate = 0, driftRaf = 0, driftLast = 0, downAt = 0, holdT = 0, notesBuilt = false;

  const node = s => `<span class="wash"></span><span class="sp" style="background-image:url('${s.img}')">${s.kind === 'tour' ? '<i class="b3">3D</i>' : ''}</span>${s.ring === 0 ? `<svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><path d="${ringD(50, 50, 50, s.id.length * 7)}"/></svg>` : ''}<span class="lab"></span>`;
  const skyOpt = {
    stars: STARS, ties: TIES, node, D: 560, F: 560, cy: .3, intro: rm ? 1 : 1.7, ease: .06, limits: { Dmin: 240, Dmax: 2600 }, minOp: .8, minScale: .55, maxScale: 2.2,
    fog: 2200, bow: .1, ink: .8, top: 60, bottom: 100, inks: { tie: '#565B95', maybe: '#8F93C2' },
    extra(ctx, project) {
      ctx.fillStyle = '#fff';
      for (const m of MOTES) { const q = project(m); if (q.behind) continue; ctx.globalAlpha = Math.min(.9, .25 + q.k * .6); ctx.beginPath(); ctx.arc(q.x, q.y, Math.min(3, m.r * q.k), 0, 6.283); ctx.fill(); }
      if (lightsOn > 0 && S) {
        const now = performance.now() / 1000;
        for (const [a, b, ph0] of LIGHTS) { const A = S.by[a].q, B = S.by[b].q; if (!A || !B) continue; const u = ((now / 3.2 + ph0) % 1), e = u < .5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
          const x = A.x + (B.x - A.x) * e, y = A.y + (B.y - A.y) * e, al = Math.sin(u * Math.PI) * lightsOn;
          const g = ctx.createRadialGradient(x, y, 0, x, y, 9); g.addColorStop(0, `rgba(255,255,255,${.95 * al})`); g.addColorStop(.4, `rgba(255,228,238,${.6 * al})`); g.addColorStop(1, 'rgba(255,228,238,0)');
          ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 9, 0, 6.283); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
    },
  };
  // the sky drifts slowly while it is the picture (the camera falling towards the stars), and only then
  function drift(rate) {
    driftRate = rm ? 0 : rate; if (driftRaf || !S) return;
    const step = now => { if (!live()) { driftRaf = 0; return; } const dt = Math.min(64, now - (driftLast || now)) / 1000; driftLast = now;
      if (driftRate) S.goal.D = Math.max(260, S.goal.D * (1 - driftRate * dt));
      S.zoom(1); driftRaf = (driftRate || lightsOn) ? requestAnimationFrame(step) : 0; if (!driftRaf) driftLast = 0; };
    driftRaf = requestAnimationFrame(step);
  }

  // --- the welcome: live sky, the one take, live sky ---
  const setProg = (i, v) => prog.forEach((b, j) => { b.style.transform = `scaleX(${j < i ? 1 : j > i ? 0 : clamp(v, 0, 1)})`; });
  function welcome() {
    P.phase = 'hello'; P.helloT = 0; P.t = 0; P.waitT = 0;
    chrome.classList.add('on'); tap.classList.add('on'); $('#hint').classList.add('on'); setTimeout(() => $('#hint').classList.remove('on'), 4200);
    skyOpt.cy = .3; S && S.zoom(1); drift(.03);
    // the pencil writes the name: 1.4 s, linear (a hand's own speed); then the line, 450 ms ease-out
    if (rm) { $('#hw1').style.clipPath = $('#hw2').style.clipPath = 'none'; $('#hello').style.opacity = 0; $('#hello').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, fill: 'forwards' }); }
    $('#hello').classList.add('go');
    P.last = performance.now(); cancelAnimationFrame(P.raf); P.raf = requestAnimationFrame(tick);
  }
  function tick(now) {
    if (!live()) return;
    const dt = Math.min(.1, (now - P.last) / 1000); P.last = now;
    if (P.phase === 'hello') {
      if (!P.held) P.helloT += dt;
      const t = P.helloT;
      if (!rm) { const reveal = k => isHe ? `inset(-24px -12px -24px ${(100 - 100 * k).toFixed(2)}%)` : `inset(-24px ${(100 - 100 * k).toFixed(2)}% -24px -12px)`;      // (Hebrew is written from the right: the pencil starts there)
        $('#hw1').style.clipPath = reveal(clamp((t - .35) / .8, 0, 1));
        $('#hw2').style.clipPath = reveal(clamp((t - 1.15) / .6, 0, 1)); }
      if (t > 2.0) $('#hwLine').classList.add('on');
      setProg(0, t / HELLO);
      if (t >= HELLO) {
        // the film must be on the phone; if it is not, the sky holds (up to 3 s: the star's ring keeps circling), then the stills
        if (Load.rung && Load.rung !== 'stills' && Load.rung !== 'none' && Load.ready(0)) startFilm(0);
        else if (Load.rung === 'stills' && Load.still.every(Boolean)) startStills(0);
        else { P.waitT += dt; holdRing(true);
          if (P.waitT > 3) { holdRing(false); if (Load.still[0] && FILM) startStills(0); else end(true); } }
      }
    } else if (P.phase === 'film' || P.phase === 'stills') filmTick(dt);
    if (P.phase !== 'off' && P.phase !== 'end') P.raf = requestAnimationFrame(tick);
  }
  function holdRing(on) {                                     // the designed wait: a pencil ring keeps going round the star we'll pass through
    const r = $('#ring'); if (!on) { r.style.opacity = 0; r.classList.remove('ink'); cancelAnimationFrame(ringRaf); ringRaf = 0; return; }
    if (ringRaf) return; r.classList.add('ink'); r.style.opacity = 1;
    const go = now => { if (!live()) return; const s = S && S.by.ritual.q; if (s) r.firstChild.setAttribute('d', ringD(s.x, s.y, 44 + Math.sin(now / 380) * 2, Math.floor(now / 900))); ringRaf = requestAnimationFrame(go); };
    ringRaf = requestAnimationFrame(go);
  }
  // an iris: the layer opens as a circle from (x, y); 900 ms, cubic-bezier(.65,0,.35,1); its edge drawn in pencil
  function iris(el, x, y, dur = 900, ink = false) {
    return new Promise(res => {
      const R = Math.hypot(Math.max(x, W() - x), Math.max(y, H() - y)) + 24, r = $('#ring'), p = r.firstChild; r.classList.toggle('ink', ink);
      if (rm) { el.style.clipPath = 'none'; el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, easing: 'ease' }).finished.then(res); return; }
      const t0 = performance.now();
      const go = now => { const k = IRIS(clamp((now - t0) / dur, 0, 1)), rad = 26 + k * (R - 26);
        el.style.clipPath = `circle(${rad.toFixed(1)}px at ${x}px ${y}px)`; p.setAttribute('d', ringD(x, y, rad + 5, 5)); r.style.opacity = (1 - k).toFixed(3);
        if (k < 1 && live()) requestAnimationFrame(go); else { el.style.clipPath = 'none'; r.style.opacity = 0; res(); } };
      requestAnimationFrame(go);
    });
  }
  async function startFilm(t) {
    P.phase = 'film'; holdRing(false);
    const s = S && S.by.ritual.q, x = s ? s.x : W() * .7, y = s ? s.y : H() * .35;
    $('#hello').getAnimations().forEach(a => a.cancel()); $('#hello').classList.add('out');
    P.k = -1; P.t = t; await playFrom(t);
    take.classList.add('on'); take.style.clipPath = `circle(26px at ${x}px ${y}px)`;
    iris(take, x, y);
    drift(0);
  }
  function startStills(t) {
    P.phase = 'stills'; holdRing(false); $('#hello').getAnimations().forEach(a => a.cancel()); $('#hello').classList.add('out');      // (reduced motion faded the welcome in with fill:forwards, which would outrank .out and overprint the still)
    vids.forEach(v => { v.pause(); v.classList.remove('show'); });
    setStills();
    const s = S && S.by.ritual.q;
    P.t = t; take.classList.add('on');
    if (t === 0) { take.style.clipPath = `circle(26px at ${s ? s.x : 270}px ${s ? s.y : 300}px)`; iris(take, s ? s.x : 270, s ? s.y : 300); }
    drift(0);
  }
  const setStills = () => Load.still.forEach((src, k) => { if (src) $(`#st${k + 1}`).src = src; });
  // the film in segments: segment k plays in video k % 2; the next one waits loaded and paused in the other, and takes over on 'ended'
  const segOf = t => F.segs.findIndex(([a, b]) => t >= a && t < b);
  async function playFrom(t) {
    const k = Math.max(0, segOf(t)); if (!Load.ready(k)) return toStills(t);
    const v = vids[k % 2], o = vids[(k + 1) % 2];
    if (v.dataset.src !== Load.seg[k]) { v.src = Load.seg[k]; v.dataset.src = Load.seg[k]; }
    try { if (v.readyState < 2) await new Promise((r, j) => { v.onloadeddata = r; v.onerror = j; setTimeout(r, 2500); });
      v.currentTime = t - F.segs[k][0] + .001; await v.play(); } catch (e) { return toStills(t); }
    v.classList.add('show'); o.classList.remove('show'); o.pause(); P.k = k;
    if (k + 1 < 3 && Load.ready(k + 1)) { o.src = Load.seg[k + 1]; o.dataset.src = Load.seg[k + 1]; o.load(); }
    v.onended = () => { if (P.phase !== 'film' || P.k !== k) return; if (k + 1 < 3) playFrom(F.segs[k + 1][0]); else end(false); };
  }
  function toStills(t) { P.phase = 'stills'; P.t = t; vids.forEach(v => { v.pause(); v.classList.remove('show'); }); Load.stills().then(setStills); }
  function filmTick(dt) {
    const BEATS = F.beats;
    if (P.phase === 'film') { const v = vids[P.k % 2]; if (P.k >= 0 && v) P.t = F.segs[P.k][0] + v.currentTime; }
    else if (!P.held) P.t += dt;
    const t = P.t;
    // stills: the beat's picture, held still; cuts through the same circles as the film
    if (P.phase === 'stills') {
      const b = Math.max(0, BEATS.findIndex(([a, e]) => t >= a && t < e));
      $$('#take .still').forEach((im, i) => { const on = i === b || (i === b - 1); im.classList.toggle('show', on && !!Load.still[i]); im.style.zIndex = i === b ? 2 : 1; });   // (no push: a still is 1170 px, exactly 3x; pushed in it would be shown above its own pixels)
      const cur = $(`#st${b + 1}`), a = BEATS[b][0], ct = F.cuts[b];
      if (b > 0 && t - a < .9 && !rm) { const k = IRIS((t - a) / .9), x = ct[0], y = ct[1], R = Math.hypot(W(), H()); cur.style.clipPath = `circle(${(26 + k * R).toFixed(1)}px at ${x}px ${y}px)`; }
      else if (b > 0 && t - a < .6 && rm) { cur.style.clipPath = 'none'; cur.style.opacity = ((t - a) / .6).toFixed(3); }
      else { cur.style.clipPath = 'none'; cur.style.opacity = ''; }
      if (t >= F.dur) end(false);
    }
    // the words
    F.caps.forEach(([a, b], i) => { const c = $(`#c${i + 1}`), on = t >= a && t < b; if (on && !c.classList.contains('on')) { c.classList.remove('off'); c.classList.add('on'); } else if (!on && c.classList.contains('on')) { c.classList.remove('on'); c.classList.add('off'); } });
    $('#scP').classList.toggle('on', t < BEATS[0][1] + .45); $('#scD').classList.toggle('on', t >= BEATS[0][1] + .3);
    chrome.classList.toggle('light', t >= BEATS[1][0] + .45);
    const bi = Math.max(0, BEATS.findIndex(([a, e]) => t >= a && t < e)); setProg(1 + bi, (t - BEATS[bi][0]) / (BEATS[bi][1] - BEATS[bi][0]));
    notes(t);
    // the end: up through the roof's round opening, into the live sky (the iris begins 0.9 s before the film ends)
    if (t >= F.dur - .9 && P.phase !== 'end' && !P.endIris) { P.endIris = true; end(false, true); }
  }
  // the pencil notes on the map (gone by 5.0 s, before the circle into Ritual opens over them): live type in the hand, following the places as the camera falls (the film's track, per frame)
  function notes(t) {
    const box = $('#notes'), NOTES = F.notes, BEATS = F.beats;
    if (!notesBuilt) { notesBuilt = true; box.innerHTML = NOTES.map(([p, txt]) => `<span class="note" data-p="${p}">${T(txt)}</span>`).join(''); }
    const f = Math.min(F.track.length - 1, Math.round(t * 30)), sx = W() / 390, sy = H() / 844, cover = Math.max(sx, sy), ox = (W() - 390 * cover) / 2, oy = (H() - 844 * cover) / 2;
    [...box.children].forEach((n, i) => { const [p, , a, dx, dy] = NOTES[i], q = F.track[P.phase === 'stills' ? F.track.length - 1 : f][p];
      const k = OUT(clamp((t - a) / .45, 0, 1)) * (1 - clamp((t - (BEATS[0][1] - .4)) / .3, 0, 1));
      n.style.opacity = k.toFixed(3);
      if (k > 0) { const x = ox + q[0] * cover, y = oy + q[1] * cover; n.style.transform = `translate(${clamp(x + dx * cover, 14, W() - 14 - n.offsetWidth).toFixed(1)}px,${(y + dy * cover).toFixed(1)}px) scale(${(.94 + .06 * k).toFixed(3)})`; } });
  }
  async function end(skipped, viaIris) {
    if (P.phase === 'end') return;
    const fromFilm = P.phase === 'film' || P.phase === 'stills';
    P.phase = 'end'; tap.classList.remove('on'); $('#hint').classList.remove('on'); holdRing(false);
    try { opts.onEnd && opts.onEnd(); } catch (e) { console.warn(e); }
    // the far sky, already there under the film: pinched out, with its travelling lights and the empty place that breathes
    skyOpt.cy = .36; if (S) { S.goal.D = 1250; S.goal.tx = 0; S.goal.ty = 0; S.zoom(1); }
    lightsOn = 1; drift(.004);
    const sky_ = $('#sky'), roof = F ? F.roof : [195, 300], rx = roof[0] * W() / 390, ry = roof[1] * H() / 844;
    sky_.classList.add('over');
    if (viaIris && fromFilm && !skipped) { sky_.style.clipPath = `circle(26px at ${rx}px ${ry}px)`; await iris(sky_, rx, ry); }
    else { sky_.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'cubic-bezier(.23,1,.32,1)' }); }
    ['c1', 'c2', 'c3'].forEach(c => $(`#${c}`).classList.remove('on'));
    vids.forEach(v => v.pause()); take.classList.remove('on'); sky_.classList.remove('over'); sky_.style.clipPath = '';
    chrome.classList.remove('light'); setProg(4, 1); setTimeout(() => chrome.classList.remove('on'), 500);
    $('#hello').classList.add('out');
    // the empty place: a breath every 2.4 s; the words arrive 120 ms apart
    const y = $('#yours'); y.style.transform = `translate(${W() / 2}px,${H() * .36}px)`; y.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: 150, fill: 'forwards', easing: 'ease-out' });
    $('#yoursRing').setAttribute('d', ringD(50, 50, 30, 9));
    $('#room').classList.add('on'); ['r1', 'r2', 'r3'].forEach((id, i) => { $(`#${id}`).classList.remove('on'); setTimeout(() => $(`#${id}`).classList.add('on'), 250 + i * 120); });
  }
  // hold to pause, tap for the next beat (the left quarter: back to this beat's start)
  function hold(on) { P.held = on; chrome.classList.toggle('held', on); if (P.phase === 'film') { const v = vids[P.k % 2]; if (v) on ? v.pause() : v.play().catch(() => {}); } drift(on ? 0 : P.phase === 'hello' ? .03 : 0); }
  function nextBeat(dir) {
    if (P.phase === 'hello') { if (dir > 0) P.helloT = Math.max(P.helloT, HELLO); return; }
    if (P.phase !== 'film' && P.phase !== 'stills') return;
    const BEATS = F.beats, bi = Math.max(0, BEATS.findIndex(([a, e]) => P.t >= a && P.t < e));
    const to = dir > 0 ? (bi + 1 < BEATS.length ? BEATS[bi + 1][0] : null) : (P.t - BEATS[bi][0] < 1 && bi > 0 ? BEATS[bi - 1][0] : BEATS[bi][0]);
    if (to === null) return end(true);
    if (P.phase === 'film') playFrom(to); else P.t = to;
  }
  tap.addEventListener('pointerdown', () => { downAt = performance.now(); clearTimeout(holdT); holdT = setTimeout(() => hold(true), 200); });
  const up = e => { clearTimeout(holdT); if (P.held) { hold(false); return; } if (performance.now() - downAt < 200) nextBeat((isHe ? root.getBoundingClientRect().right - e.clientX : e.clientX - root.getBoundingClientRect().left) < W() * .25 ? -1 : 1); };
  tap.addEventListener('pointerup', up); tap.addEventListener('pointercancel', () => { clearTimeout(holdT); if (P.held) hold(false); });
  tap.addEventListener('contextmenu', e => e.preventDefault());
  $('#skip').onclick = e => { e.stopPropagation(); if (P.phase === 'hello' || P.phase === 'film' || P.phase === 'stills') end(true); };
  const pick = b => { $$('[data-pick]').forEach(x => { x.disabled = true; }); b.setAttribute('aria-busy', 'true'); opts.onPick && opts.onPick(b.dataset.pick); };
  $$('[data-pick]').forEach(b => b.onclick = () => pick(b));
  document.addEventListener('visibilitychange', () => { if (!live() || P.phase !== 'film') return; const v = vids[P.k % 2]; if (v) document.hidden ? v.pause() : v.play().catch(() => {}); });

  // --- go ---
  (async () => {
    try {
      await styles(); Load.start();                          // (a no-op when the sign-in already started it)
      F = await manifest();
      S = sky($('#skybox'), skyOpt);
      await Promise.race([document.fonts.ready, wait(800)]);
      if (!live()) return;
      welcome();
    } catch (e) { console.error('intro', e); end(true); }
  })();
  return () => { P.phase = 'end'; cancelAnimationFrame(P.raf); };
}
