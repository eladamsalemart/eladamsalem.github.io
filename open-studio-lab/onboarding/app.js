// Open Studio · the new artist's welcome, direction A "One Sky, one take" (prototype). Classic script: it runs from a URL and from a
// local file. The sky is Home's own engine (sky.js, as a classic copy: sky.classic.js); the film is ours, rendered frame by frame
// (src/), in three segments per rung (film/manifest.js). Timings and curves are in SPEC.md; every number below is named there.
(() => {
'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const Q = new URLSearchParams(location.search);
const RM = Q.get('rm') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches;
const FILE = location.protocol === 'file:';
const ph = $('#ph');
const W = () => ph.clientWidth, H = () => ph.clientHeight;
const wait = ms => new Promise(r => setTimeout(r, ms));
const seeded = i => { const x = Math.sin(i * 999.7) * 43758.5453; return x - Math.floor(x); };
// a pencil circle, gone round a little more than once, never quite closed (Home's own pencilRing), centred on cx, cy
const ringD = (cx, cy, r, i = 3, wob = 1.6) => { const a = seeded(i) * 6, N = Math.max(30, Math.round(r * .7)), f = 30 / N; let d = ''; for (let k = 0; k <= N; k++) { const kk = k * f, t = a + kk / 26 * Math.PI * 2, rr = r * (1 + Math.sin(kk * .9 + i) * wob / 100 + kk * .0006); d += `${k ? 'L' : 'M'}${(cx + Math.cos(t) * rr).toFixed(1)} ${(cy + Math.sin(t) * rr).toFixed(1)}`; } return d; };   // (more points on a large circle: no facets at 3x)
const bez = (x1, y1, x2, y2) => t => { if (t <= 0) return 0; if (t >= 1) return 1; let lo = 0, hi = 1, u = t; for (let i = 0; i < 28; i++) { u = (lo + hi) / 2; const x = 3 * (1 - u) ** 2 * u * x1 + 3 * (1 - u) * u * u * x2 + u ** 3; if (x < t) lo = u; else hi = u; } return 3 * (1 - u) ** 2 * u * y1 + 3 * (1 - u) * u * u * y2 + u ** 3; };
const IRIS = bez(.65, 0, .35, 1), OUT = bez(.23, 1, .32, 1);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const F = window.FILM;                                   // film/manifest.js: rungs, segments, stills, the cuts and the map's track

// ===== the sky at this hour (Home's SKIES) ===============================================================================
const SKIES = [[5, '#F9D9C9,#F4DCE6 38%,#DCDDF4 70%,#CFE2F2'], [11, '#CFE6F5,#DDE3F7 40%,#EEE0F1 75%,#F8E6DF'], [16, '#F8D3C6,#F2C9D8 40%,#D9CDEF 72%,#C9D4F0'], [20, '#D3CCEE,#C7CFEE 45%,#D9D2F0 75%,#EBDDF0']];
const HOUR = Q.has('hour') ? +Q.get('hour') : new Date().getHours();
const sk = [...SKIES].reverse().find(([h]) => HOUR >= h) || SKIES[3];
$('#sky').style.setProperty('--hs-sky', `linear-gradient(180deg,${sk[1]} 100%)`);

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
].map(s => ({ ...s, img: `img/s-${s.id}.jpg` }));
const TIES = [['elad', 'ritual'], ['elad', 'together'], ['elad', 'celebration', 'maybe'], ['morisot', 'cradle'], ['klint', 'tenlargest'], ['cassatt', 'pearl', 'maybe'], ['valadon', 'two', 'maybe'], ['ritual', 'cassatt', 'maybe'], ['hokusai', 'gathering', 'maybe']];
// small lights travelling along the ties at the end: artists and the people who love their work finding each other (never a number)
const LIGHTS = [['elad', 'ritual', 0], ['cassatt', 'pearl', .3], ['morisot', 'cradle', .55], ['klint', 'tenlargest', .8], ['valadon', 'two', .15], ['elad', 'together', .65]];
const MOTES = Array.from({ length: 60 }, (_, i) => ({ x: (seeded(i + 1) - .5) * 1900, y: (seeded(i + 51) - .5) * 2300, z: (seeded(i + 101) - .5) * 1900, r: .6 + seeded(i + 151) * 1.6 }));
const node = s => `<span class="wash"></span><span class="sp" style="background-image:url('${s.img}')">${s.kind === 'tour' ? '<i class="b3">3D</i>' : ''}</span>${s.ring === 0 ? `<svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><path d="${ringD(50, 50, 50, s.id.length * 7)}"/></svg>` : ''}<span class="lab"></span>`;
let lightsOn = 0, S = null;
const skyOpt = {
  stars: STARS, ties: TIES, node, D: 560, F: 560, cy: .3, intro: RM ? 1 : 1.7, ease: .06, limits: { Dmin: 240, Dmax: 2600 }, minOp: .8, minScale: .55, maxScale: 2.2,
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
let driftRate = 0, driftRaf = 0, driftLast = 0;
function drift(rate) {
  driftRate = RM ? 0 : rate; if (driftRaf || !S) return;
  const step = now => { const dt = Math.min(64, now - (driftLast || now)) / 1000; driftLast = now;
    if (driftRate) S.goal.D = Math.max(260, S.goal.D * (1 - driftRate * dt));
    S.zoom(1); driftRaf = (driftRate || lightsOn) ? requestAnimationFrame(step) : 0; if (!driftRaf) driftLast = 0; };
  driftRaf = requestAnimationFrame(step);
}

// ===== screens ============================================================================================================
let screen = null;
function show(id) {
  $$('.scr').forEach(s => s.classList.toggle('on', s.id === id)); screen = id;
  const f = $(`#${id} [autofocus]`); if (f) f.focus();
}
$$('[data-back]').forEach(b => b.onclick = () => show(b.dataset.back));
const person = { first: Q.get('name') || '', last: '' };
const fullName = () => [person.first, person.last].filter(Boolean).join(' ') || person.first;

// ===== the launch: Studio Paper and the mark, until the fonts and the sky are in (0.3 to 0.8 s) =================================
const t0 = performance.now();
async function boot() {
  try { S = window.OSsky($('#skybox'), skyOpt); } catch (e) { console.error('sky', e); }
  await Promise.race([Promise.all([document.fonts.ready, ...['s-elad', 's-ritual', 's-together', 's-morisot', 's-cradle'].map(n => decodeImg(`img/${n}.jpg`))]), wait(800)]);
  await wait(Math.max(0, 300 - (performance.now() - t0)));
  $('#launch').classList.add('out'); setTimeout(() => $('#launch').remove(), 400);
  drift(.012);
  const at = Q.get('at');
  if (at) return jump(at);
  show('signup');
  if (Q.get('state') === 'google-cancel') $('#gNote').innerHTML = 'Google sign-in was cancelled. Try again, or use your email.';
}
function decodeImg(src) { return new Promise(r => { const i = new Image(); i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => r(i)); i.onerror = () => r(null); i.src = src; }); }

// ===== sign up =============================================================================================================
$('#bGoogle').onclick = async () => {
  const b = $('#bGoogle'); b.classList.add('busy'); b.setAttribute('aria-busy', 'true');
  Load.start();                                            // the welcome film starts downloading while Google signs in
  await wait(1200);                                        // (the real button leaves for Google's page and comes back; the name comes from the account)
  person.first = person.first || 'Elad'; person.last = person.last || (Q.get('name') ? '' : 'Amsalem');
  b.classList.remove('busy'); b.removeAttribute('aria-busy');
  welcome();
};
$('#bEmail').onclick = () => { show('email'); setTimeout(() => $('#emIn').focus(), 60); };
const emOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
$('#emIn').oninput = () => { $('#bSend').disabled = !$('#emIn').value.trim(); $('#emField').classList.remove('bad'); $('#emErr').textContent = ''; };
$('#emIn').onkeydown = e => { if (e.key === 'Enter') $('#bSend').click(); };
$('#bSend').onclick = async () => {
  const v = $('#emIn').value.trim();
  if (!emOk(v)) { $('#emField').classList.add('bad'); $('#emErr').textContent = 'That doesn’t look like an email address. Check for a typo?'; return; }
  if (Q.get('state') === 'offline' || !navigator.onLine) { $('#emErr').textContent = 'No connection right now. We’ll send the code as soon as you’re back online.'; return; }
  const b = $('#bSend'); b.disabled = true; b.querySelector('.lbl').textContent = 'Sending…';
  Load.start();                                            // the film downloads while they open their email
  await wait(700);
  b.disabled = false; b.querySelector('.lbl').textContent = 'Send me a code';
  $('#codeLede').textContent = `We sent a 6-digit code to ${v}. It’s in the subject line.`;
  show('code'); codeReset(); setTimeout(() => $('#codeIn').focus(), 60); resendTimer();
};
function codeReset() { $('#codeIn').value = ''; paintCode(); $('#codeErr').textContent = ''; $('#codeBox').classList.remove('bad'); }
function paintCode() { const v = $('#codeIn').value; $$('#codeBox .slots i').forEach((s, i) => { s.textContent = v[i] || ''; s.classList.toggle('cur', i === Math.min(v.length, 5) && document.activeElement === $('#codeIn')); }); }
$('#codeIn').onfocus = $('#codeIn').onblur = paintCode;
$('#codeIn').oninput = async () => {
  const el = $('#codeIn'); el.value = el.value.replace(/\D/g, '').slice(0, 6); paintCode(); $('#codeErr').textContent = ''; $('#codeBox').classList.remove('bad');
  if (el.value.length < 6) return;
  await wait(250);
  if (el.value === '000000' || Q.get('state') === 'code-error') {   // (the prototype's wrong code: 000000)
    $('#codeBox').classList.add('bad', 'shake'); setTimeout(() => $('#codeBox').classList.remove('shake'), 340);
    $('#codeErr').textContent = 'That code didn’t match. Use the newest email from Open Studio.'; return;
  }
  el.blur(); show('name'); setTimeout(() => $('#nmFirst').focus(), 60);
};
let rt = 0;
function resendTimer() { clearInterval(rt); let n = 30; const b = $('#bResend'); b.disabled = true; b.textContent = `Send again in ${n} s`;
  rt = setInterval(() => { n--; if (n <= 0) { clearInterval(rt); b.disabled = false; b.textContent = 'Send it again'; } else b.textContent = `Send again in ${n} s`; }, 1000); }
$('#bResend').onclick = () => { $('#codeErr').textContent = ''; resendTimer(); };
$('#nmFirst').oninput = () => { $('#bName').disabled = !$('#nmFirst').value.trim(); };
$('#nmFirst').onkeydown = e => { if (e.key === 'Enter') $('#nmLast').focus(); };
$('#nmLast').onkeydown = e => { if (e.key === 'Enter') $('#bName').click(); };
$('#bName').onclick = () => { person.first = $('#nmFirst').value.trim(); person.last = $('#nmLast').value.trim(); if (person.first) { document.activeElement && document.activeElement.blur(); welcome(); } };

// ===== the loader: the film arrives in segments while the person signs in ======================================================
// One rung is chosen by measuring the line on the first segment (hi: 1170 wide, 3x; light: 780 wide; else the stills). Blobs, not
// streaming: what plays is already on the phone, so nothing stalls mid-take. The stills come first when the line is slow.
const Load = {
  started: false, rung: null, codec: null, seg: [null, null, null], still: [null, null, null], fail: false, rate: 0,
  start() {
    if (this.started) return; this.started = true;
    const v = document.createElement('video');
    this.codec = v.canPlayType('video/mp4; codecs="hvc1.1.6.L153.B0"') ? 'hevc' : 'h264';
    const force = Q.get('net');
    if (RM || force === 'stills' || (navigator.connection && navigator.connection.saveData)) { this.rung = 'stills'; this.stills(); return; }
    if (FILE) { this.rung = force || 'hi'; this.fileMode(); return; }
    this.run(force).catch(e => { console.warn('film', e); this.rung = 'stills'; this.stills(); });
  },
  url(rung, k) { return F.rungs[rung][this.codec][k]; },
  bytes(rung) { return F.rungs[rung][this.codec + 'Bytes'].reduce((a, b) => a + b, 0); },
  async run(force) {
    let rung = force === 'light' ? 'light' : 'hi';
    const ctl = new AbortController();
    const first = this.grab(this.url(rung, 0), ctl.signal, true);
    if (!force) {
      // the line, measured from the first byte on (latency apart), over at least 0.9 s or 350 KB
      const r = await Promise.race([first.then(() => 'done'), new Promise(res => { this.onRate = res; })]);
      const need = b => b * 8 / F.dur * 1.25;               // the rung's average bitrate, with 25% to spare
      if (r !== 'done') {
        if (this.rate < need(this.bytes('hi'))) { ctl.abort(); first.catch(() => {});
          rung = this.rate >= need(this.bytes('light')) ? 'light' : 'stills'; }
      }
    }
    this.rung = rung;
    if (rung === 'stills') { await this.stills(); return; }
    this.seg[0] = rung === 'hi' && !ctl.signal.aborted ? await first : await this.grab(this.url(rung, 0));
    for (let k = 1; k < 3; k++) this.seg[k] = await this.grab(this.url(rung, k));
    this.stills();                                          // last, for reduced motion and as the net under a failed segment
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
  async stills() { await Promise.all(F.stills.map(async (src, k) => { if (this.still[k]) return; const i = await decodeImg(src); if (i) { this.still[k] = src; $(`#st${k + 1}`).src = src; } })); },
  fileMode() { for (let k = 0; k < 3; k++) this.seg[k] = this.url(this.rung, k); this.stills(); },
  ready(k) { return !!this.seg[k]; },
};

// ===== the welcome: live sky, the one take, live sky ===========================================================================
const take = $('#take'), vids = [$('#vA'), $('#vB')], chrome = $('#chrome'), prog = $$('#prog b'), tap = $('#tap');
const P = { phase: 'off', t: 0, k: -1, mode: null, held: false, last: 0, raf: 0, helloT: 0, waitT: 0 };
const BEATS = F.beats;                                     // [[start, end]] in film seconds: map, room, museum
const CAPS = F.caps;                                       // [[in, out]] for #c1..#c3
function welcome() {
  $('#hwName').textContent = `${person.first}.`; $('#winName').textContent = fullName(); $('#stName').textContent = fullName();
  show(null); $$('.scr').forEach(s => s.classList.remove('on'));
  P.phase = 'hello'; P.helloT = 0; P.t = 0; P.waitT = 0;
  chrome.classList.add('on'); tap.classList.add('on'); $('#hint').classList.add('on'); setTimeout(() => $('#hint').classList.remove('on'), 4200);
  skyOpt.cy = .3; S && S.zoom(1); drift(.03);
  // the pencil writes the name: 1.4 s, linear (a hand's own speed); then the line, 450 ms ease-out
  const h1 = $('#hw1'), h2 = $('#hw2');
  if (RM) { h1.style.clipPath = h2.style.clipPath = 'none'; $('#hello').style.opacity = 0; $('#hello').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, fill: 'forwards' }); }
  $('#hello').classList.remove('out'); $('#hello').classList.add('go'); $('#hwLine').classList.remove('on');
  P.last = performance.now(); cancelAnimationFrame(P.raf); P.raf = requestAnimationFrame(tick);
}
function setProg(i, v) { prog.forEach((b, j) => { b.style.transform = `scaleX(${j < i ? 1 : j > i ? 0 : clamp(v, 0, 1)})`; }); }
const HELLO = 4.3;                                         // the live sky's beat, in seconds
function tick(now) {
  const dt = Math.min(.1, (now - P.last) / 1000); P.last = now;
  if (P.phase === 'hello') {
    if (!P.held) P.helloT += dt;
    const t = P.helloT;
    if (!RM) { $('#hw1').style.clipPath = `inset(-24px ${(100 - 100 * clamp((t - .35) / .8, 0, 1)).toFixed(2)}% -24px -12px)`;
      $('#hw2').style.clipPath = `inset(-24px ${(100 - 100 * clamp((t - 1.15) / .6, 0, 1)).toFixed(2)}% -24px -12px)`; }
    if (t > 2.0) $('#hwLine').classList.add('on');
    setProg(0, t / HELLO);
    if (t >= HELLO) {
      // the film must be on the phone; if it is not, the sky holds (up to 3 s: the star's ring keeps circling), then the stills
      if (Load.rung && Load.rung !== 'stills' && Load.ready(0)) startFilm(0);
      else if (Load.rung === 'stills' && Load.still.every(Boolean)) startStills(0);
      else { P.waitT += dt; holdRing(true);
        if (P.waitT > 3) { holdRing(false); if (Load.still[0]) startStills(0); else end(true); } }
    }
  } else if (P.phase === 'film' || P.phase === 'stills') filmTick(dt);
  if (P.phase !== 'off' && P.phase !== 'end') P.raf = requestAnimationFrame(tick);
}
let ringRaf = 0;
function holdRing(on) {                                     // the designed wait: a pencil ring keeps going round the star we'll pass through
  const r = $('#ring'); if (!on) { r.style.opacity = 0; r.classList.remove('ink'); cancelAnimationFrame(ringRaf); ringRaf = 0; return; }
  if (ringRaf) return; r.classList.add('ink'); r.style.opacity = 1;
  const go = now => { const s = S && S.by.ritual.q; if (s) r.firstChild.setAttribute('d', ringD(s.x, s.y, 44 + Math.sin(now / 380) * 2, Math.floor(now / 900))); ringRaf = requestAnimationFrame(go); };
  ringRaf = requestAnimationFrame(go);
}
// an iris: the layer opens as a circle from (x, y); 900 ms, cubic-bezier(.65,0,.35,1); its edge drawn in pencil
function iris(el, x, y, dur = 900, ink = false) {
  return new Promise(res => {
    const R = Math.hypot(Math.max(x, W() - x), Math.max(y, H() - y)) + 24, r = $('#ring'), p = r.firstChild; r.classList.toggle('ink', ink);
    if (RM) { el.style.clipPath = 'none'; el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, easing: 'ease' }).finished.then(res); return; }
    const t0 = performance.now();
    const go = now => { const k = IRIS(clamp((now - t0) / dur, 0, 1)), rad = 26 + k * (R - 26);
      el.style.clipPath = `circle(${rad.toFixed(1)}px at ${x}px ${y}px)`; p.setAttribute('d', ringD(x, y, rad + 5, 5)); r.style.opacity = (1 - k).toFixed(3);
      if (k < 1) requestAnimationFrame(go); else { el.style.clipPath = 'none'; r.style.opacity = 0; res(); } };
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
  const s = S && S.by.ritual.q;
  P.t = t; take.classList.add('on');
  if (t === 0) { take.style.clipPath = `circle(26px at ${s ? s.x : 270}px ${s ? s.y : 300}px)`; iris(take, s ? s.x : 270, s ? s.y : 300); }
  drift(0);
}
// the film in segments: segment k plays in video k % 2; the next one waits loaded and paused in the other, and takes over on 'ended'
function segOf(t) { return F.segs.findIndex(([a, b]) => t >= a && t < b); }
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
function toStills(t) { P.phase = 'stills'; P.t = t; vids.forEach(v => { v.pause(); v.classList.remove('show'); }); if (!Load.still.every(Boolean)) { Load.stills(); } }
function filmTick(dt) {
  if (P.phase === 'film') { const v = vids[P.k % 2]; if (P.k >= 0 && v) P.t = F.segs[P.k][0] + v.currentTime; }
  else if (!P.held) P.t += dt;
  const t = P.t;
  // stills: the beat's picture, held still; cuts through the same circles as the film
  if (P.phase === 'stills') {
    const b = Math.max(0, BEATS.findIndex(([a, e]) => t >= a && t < e));
    $$('#take .still').forEach((im, i) => { const on = i === b || (i === b - 1); im.classList.toggle('show', on && !!Load.still[i]);
      im.style.zIndex = i === b ? 2 : 1; });   // (no push: a still is 1170 px, exactly 3x; pushed in it would be shown above its own pixels)
    const cur = $(`#st${b + 1}`), a = BEATS[b][0], ct = F.cuts[b];
    if (b > 0 && t - a < .9 && !RM) { const k = IRIS((t - a) / .9), x = ct[0], y = ct[1], R = Math.hypot(W(), H()); cur.style.clipPath = `circle(${(26 + k * R).toFixed(1)}px at ${x}px ${y}px)`; }
    else if (b > 0 && t - a < .6 && RM) { cur.style.clipPath = 'none'; cur.style.opacity = ((t - a) / .6).toFixed(3); }
    else { cur.style.clipPath = 'none'; cur.style.opacity = ''; }
    if (t >= F.dur) end(false);
  }
  // the words
  CAPS.forEach(([a, b], i) => { const c = $(`#c${i + 1}`), on = t >= a && t < b; if (on && !c.classList.contains('on')) { c.classList.remove('off'); c.classList.add('on'); } else if (!on && c.classList.contains('on')) { c.classList.remove('on'); c.classList.add('off'); } });
  $('#scP').classList.toggle('on', t < BEATS[0][1] + .45); $('#scD').classList.toggle('on', t >= BEATS[0][1] + .3);
  chrome.classList.toggle('light', t >= BEATS[1][0] + .45);
  const bi = Math.max(0, BEATS.findIndex(([a, e]) => t >= a && t < e)); setProg(1 + bi, (t - BEATS[bi][0]) / (BEATS[bi][1] - BEATS[bi][0]));
  notes(t);
  // the end: up through the roof's round opening, into the live sky (the iris begins 0.9 s before the film ends)
  if (t >= F.dur - .9 && P.phase !== 'end' && !P.endIris) { P.endIris = true; end(false, true); }
}
// the pencil notes on the map (they are gone by 5.0 s, before the circle into Ritual opens over them at 5.1 and its edge would cross a note): live type in the hand, following the places as the camera falls (track.json, per frame)
const NOTES = F.notes;                                      // [place, text, appears at, dx, dy]: a fixed offset (pt) from the place's pin, found by src/notes_layout.py against the map's own labels
function notes(t) {
  const box = $('#notes'); if (!box.children.length) box.innerHTML = NOTES.map(([p, txt]) => `<span class="note" data-p="${p}">${txt}</span>`).join('');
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
  // the far sky, already there under the film: pinched out, with its travelling lights and the empty place that breathes
  skyOpt.cy = .36; if (S) { S.goal.D = 1250; S.goal.tx = 0; S.goal.ty = 0; S.zoom(1); }
  lightsOn = 1; drift(.004);
  const sky = $('#sky'), [rx, ry] = F.roof.map((v, i) => i ? v * H() / 844 : v * W() / 390);
  sky.classList.add('over');
  if (viaIris && fromFilm && !skipped) { sky.style.clipPath = `circle(26px at ${rx}px ${ry}px)`; await iris(sky, rx, ry); }
  else { sky.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'cubic-bezier(.23,1,.32,1)' }); }
  ['c1', 'c2', 'c3'].forEach(c => $(`#${c}`).classList.remove('on'));
  vids.forEach(v => v.pause()); take.classList.remove('on'); sky.classList.remove('over'); sky.style.clipPath = '';
  chrome.classList.remove('light'); setProg(4, 1); setTimeout(() => chrome.classList.remove('on'), 500);
  $('#hello').classList.add('out');
  // the empty place: a breath every 2.4 s; the words arrive 120 ms apart
  const y = $('#yours'); y.style.transform = `translate(${W() / 2}px,${H() * .36}px)`; y.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: 150, fill: 'forwards', easing: 'ease-out' });
  $('#yoursRing').setAttribute('d', ringD(50, 50, 30, 9));
  show('room'); ['r1', 'r2', 'r3'].forEach((id, i) => { $(`#${id}`).classList.remove('on'); setTimeout(() => $(`#${id}`).classList.add('on'), 250 + i * 120); });
}
// hold to pause, tap for the next beat (the left quarter: back to this beat's start)
let downAt = 0, holdT = 0;
tap.addEventListener('pointerdown', e => { downAt = performance.now(); clearTimeout(holdT); holdT = setTimeout(() => hold(true), 200); });
const up = e => { clearTimeout(holdT); if (P.held) { hold(false); return; } if (performance.now() - downAt < 200) nextBeat(e.clientX - ph.getBoundingClientRect().left < W() * .25 ? -1 : 1); };
tap.addEventListener('pointerup', up); tap.addEventListener('pointercancel', () => { clearTimeout(holdT); if (P.held) hold(false); });
tap.addEventListener('contextmenu', e => e.preventDefault());
function hold(on) { P.held = on; chrome.classList.toggle('held', on); if (P.phase === 'film') { const v = vids[P.k % 2]; if (v) on ? v.pause() : v.play().catch(() => {}); } drift(on ? 0 : P.phase === 'hello' ? .03 : 0); }
function nextBeat(dir) {
  if (P.phase === 'hello') { if (dir > 0) P.helloT = Math.max(P.helloT, HELLO); return; }
  if (P.phase !== 'film' && P.phase !== 'stills') return;
  const bi = Math.max(0, BEATS.findIndex(([a, e]) => P.t >= a && P.t < e));
  const to = dir > 0 ? (bi + 1 < BEATS.length ? BEATS[bi + 1][0] : null) : (P.t - BEATS[bi][0] < 1 && bi > 0 ? BEATS[bi - 1][0] : BEATS[bi][0]);
  if (to === null) return end(true);
  if (P.phase === 'film') playFrom(to); else P.t = to;
}
$('#skip').onclick = e => { e.stopPropagation(); if (P.phase === 'hello' || P.phase === 'film' || P.phase === 'stills') end(true); };

// ===== there's room for you → the promise → the constellation =====================================================================
$('#bArtist').onclick = async () => {
  // the empty place drops into the round window: 700 ms, the iOS sheet curve; inside it, their page, ghosted
  const y = $('#yours'), win = $('#win'), r = win.getBoundingClientRect(), pr = ph.getBoundingClientRect();
  const tx = r.left - pr.left + r.width / 2, ty = r.top - pr.top + r.height / 2;
  show('promise'); ['p1', 'p2', 'p3'].forEach(id => $(`#${id}`).classList.remove('on'));
  $('#winRingP').setAttribute('d', ringD(126, 126, 133, 4));
  y.animate([{ transform: y.style.transform, opacity: 1 }, { transform: `translate(${tx}px,${ty}px) scale(1.9)`, opacity: 0 }], { duration: RM ? 1 : 700, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'forwards' });
  if (S) { S.goal.D = 900; S.zoom(1); }
  await wait(RM ? 0 : 260); win.classList.add('on'); $('#winRing').classList.add('on');
  ['p1', 'p2', 'p3'].forEach((id, i) => setTimeout(() => $(`#${id}`).classList.add('on'), 380 + i * 120));
};
$('#bLook').onclick = () => toHome('look');
$('#bLater').onclick = () => toHome('later');
$('#bStart').onclick = () => {
  show('path'); $('#sky').classList.add('dim'); const p = $('#trailP'), L = p.getTotalLength(); p.style.setProperty('--len', L); $('#pathBox').classList.remove('on');
  $$('#pathBox .pt').forEach((e, i) => e.style.transitionDelay = `${300 + i * 260}ms`);
  requestAnimationFrame(() => requestAnimationFrame(() => $('#pathBox').classList.add('on')));
};
$('#bBegin').onclick = () => studio();
function toHome(why) {
  $('#yours').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' });
  lightsOn = 0; skyOpt.cy = .42; if (S) { S.goal.D = 620; S.zoom(1); }
  show('home');
  $('#homeNote').innerHTML = why === 'later' ? 'Your studio waits here.<br>One tap and we go on.' : 'Follow artists and their shows;<br>your sky fills with them.';
  $('#tabStudio').classList.toggle('pulse', why === 'later');
}
$('#tabStudio').onclick = () => { $('#tabStudio').classList.remove('pulse'); studio(); };

// ===== the studio: the page as visitors will see it, lighting up step by step; tips in the studio's hand ===========================
const WORKS = F.works;
let stStep = 0;
function studio() {
  show('studio'); $('#sky').classList.remove('dim'); lightsOn = 0; drift(0);
  $('#stName').textContent = fullName();
  stStep = 0; setTimeout(() => tipOn('#avatar', 'Start with you: a photo of you, or of your studio.', 'below'), 700);
}
// a tip in the studio's hand: it opens IN the page, right under (or over) the control it explains, so it never lies on other words
// (300 ms, the rows grow from 0); then a pencil line is drawn round the control (800 ms) and a short arrow from the words to it
function tipOn(sel, html, side) {
  tipOff(true);
  const t = $(sel), pg = $('#page'), anchor = t.classList.contains('avatar') ? t.nextElementSibling : t;
  const tip = document.createElement('div'); tip.className = 'tipin' + (side === 'above' ? ' up' : ''); tip.id = 'tip';
  tip.innerHTML = `<div class="tipc"><p>${html}</p><svg aria-hidden="true"><path/></svg></div>`;
  if (t.closest('.who')) tip.style.gridColumn = '1/-1';
  side === 'above' ? anchor.before(tip) : anchor.after(tip);
  requestAnimationFrame(() => requestAnimationFrame(() => tip.classList.add('open')));
  setTimeout(async () => {
    // the control and its words must both be in view, clear of the tab bar
    const body = $('#stBody'), bb = body.getBoundingClientRect(), tr = tip.getBoundingClientRect(), tg = t.getBoundingClientRect(), low = Math.max(tr.bottom, tg.bottom), lim = bb.bottom - 96;
    if (low > lim) { body.scrollTo({ top: body.scrollTop + low - lim, behavior: RM ? 'auto' : 'smooth' }); await wait(RM ? 30 : 480); }
    const r = t.getBoundingClientRect(), P0 = pg.getBoundingClientRect(), PW = pg.clientWidth, PH = pg.scrollHeight;
    const x = r.left - P0.left, y = r.top - P0.top, cx = x + r.width / 2, cy = y + r.height / 2;
    const halo = $('#halo'), hp = $('#haloP');
    halo.setAttribute('style', `left:0;top:0;width:${PW}px;height:${PH}px`); halo.setAttribute('viewBox', `0 0 ${PW} ${PH}`);
    if (t.classList.contains('avatar')) hp.setAttribute('d', ringD(cx, cy, r.width / 2 + 10, 11));
    else { const x0 = x - 7, y0 = y - 7, x1 = x + r.width + 7, y1 = y + r.height + 7, q = 14;
      hp.setAttribute('d', `M${x0 + q + 6} ${y0 + 1} L${x1 - q} ${y0} Q${x1 + 1} ${y0 - 1} ${x1} ${y0 + q} L${x1 + 1} ${y1 - q} Q${x1} ${y1 + 1} ${x1 - q} ${y1} L${x0 + q} ${y1 + 1} Q${x0 - 1} ${y1} ${x0} ${y1 - q} L${x0 - 1} ${y0 + q} Q${x0} ${y0 - 1} ${x0 + q + 14} ${y0 - 2}`); }
    hp.style.setProperty('--len', hp.getTotalLength()); halo.classList.add('on');
    // the arrow, in the tip's own box: from the words to the edge of the control
    const c = tip.querySelector('.tipc'), cr = c.getBoundingClientRect(), p = c.querySelector('p').getBoundingClientRect(), sv = c.querySelector('svg'), ap = sv.querySelector('path');
    const w = cr.width, h = cr.height;
    let x0, y0, x1, y1;
    if (side === 'above') { x0 = Math.min(cx - (cr.left - P0.left) + 70, w - 30); y0 = p.bottom - cr.top - 26; x1 = x0 - 26; y1 = h + (r.top - cr.bottom) - 8; }
    else { x0 = Math.min(p.width * .5, w - 60); y0 = 4; x1 = (t.classList.contains('avatar') ? cx + 22 : Math.min(cx + 30, x + r.width - 40)) - (cr.left - P0.left); y1 = (r.bottom - cr.top) + 9; }
    const mx = (x0 + x1) / 2 + 22, my = (y0 + y1) / 2, ang = Math.atan2(y1 - my, x1 - mx), hx = s => (x1 - Math.cos(ang + s) * 9).toFixed(1), hy = s => (y1 - Math.sin(ang + s) * 9).toFixed(1);
    sv.setAttribute('style', `left:0;top:0;width:${w}px;height:${h}px`); sv.setAttribute('viewBox', `0 0 ${w} ${h}`);
    ap.setAttribute('d', `M${x0} ${y0} Q${mx} ${my} ${x1} ${y1} M${hx(.5)} ${hy(.5)} L${x1} ${y1} L${hx(-.5)} ${hy(-.5)}`); ap.style.setProperty('--len', ap.getTotalLength());
    tip.classList.add('on');
  }, 330);
}
function tipOff(now) { const t = $('#tip'); $('#halo').classList.remove('on'); if (!t) return; t.id = ''; t.classList.remove('on', 'open'); setTimeout(() => t.remove(), now ? 0 : 320); }
function sheet(html) { $('#bsCard').innerHTML = html; $('#veil').classList.add('on'); $('#bs').classList.add('on'); }
function sheetOff() { $('#veil').classList.remove('on'); $('#bs').classList.remove('on'); }
$('#veil').onclick = sheetOff;
function mini(i, state) { const m = $$('#mini .m'); m.forEach((e, j) => { e.classList.toggle('done', j < i); e.classList.toggle('now', j === i); }); }
$('#avatar').onclick = () => {
  if (stStep !== 0) return;
  sheet(`<h5>A photo of you</h5><p>Or of your studio, or your hands at work. People like to see who made it.</p>
    <button class="opt" data-pick type="button"><span class="ic"><svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5"/></svg></span><span><b>Photo library</b><small>Choose one you have</small></span></button>
    <button class="opt" data-pick type="button"><span class="ic"><svg viewBox="0 0 24 24"><path d="M4 8.5h3l1.6-2.2h6.8L17 8.5h3v10H4z"/><circle cx="12" cy="13.2" r="3.4"/></svg></span><span><b>Take a photo</b><small>With the camera, now</small></span></button>`);
  $$('#bsCard [data-pick]').forEach(b => b.onclick = async () => {
    sheetOff(); tipOff(); stStep = 1;
    $('#avatar .empty').style.opacity = 0; await decodeImg('img/me.jpg'); $('#avImg').classList.add('on');
    $('#lamp1').classList.add('on'); $('#page').classList.add('lit1');
    $('#stSub').textContent = 'Painting · Hof HaCarmel'; $('#stSub').classList.remove('ghost');
    await wait(900); tipOn('#bio', 'Where you work, and with what. Two lines are plenty.', 'below');
  });
};
$('#bio').onclick = () => {
  if (stStep !== 1) return;
  sheet(`<h5>A few words</h5><p>Visitors read this under your name.</p><textarea id="bioIn" maxlength="280" placeholder="I paint figures in oil, in a studio near the sea."></textarea><div class="btns" style="margin-top:14px"><button class="btn" id="bioDone" type="button" disabled>Done</button></div>`);
  const ta = $('#bioIn'), d = $('#bioDone'); setTimeout(() => ta.focus(), 450);
  ta.oninput = () => { d.disabled = !ta.value.trim(); };
  d.onclick = async () => {
    const v = ta.value.trim(); if (!v) return; ta.blur(); sheetOff(); tipOff(); stStep = 2;
    const b = $('#bio'); b.classList.remove('empty'); b.textContent = v;
    $('#lamp2').classList.add('on'); $('#page').classList.add('lit2'); mini(1);
    await wait(500);
    await wait(200); tipOn('#bWorks', 'From your website, Instagram, or this phone. Each with its size.', 'above');
  };
};
$('#bWorks').onclick = () => {
  if (stStep !== 2) return;
  const src = (ic, t, s, k) => `<button class="opt" data-src="${k}" type="button"><span class="ic">${ic}</span><span><b>${t}</b><small>${s}</small></span></button>`;
  sheet(`<h5>Bring your works in</h5><p>We read the titles and sizes for you. You check them after.</p>
    ${src('<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.5 2.6 14.5 0 17M12 3.5c-2.6 2.5-2.6 14.5 0 17"/></svg>', 'Your website', 'eladamsalem.com', 'site')}
    ${src('<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4.5"/><circle cx="12" cy="12" r="3.6"/><circle cx="16.8" cy="7.2" r=".9"/></svg>', 'Instagram', 'The export file from Instagram', 'ig')}
    ${src('<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5"/></svg>', 'Photos on this phone', 'Choose several at once', 'ph')}`);
  $$('#bsCard [data-src]').forEach(b => b.onclick = async () => {
    const where = { site: 'eladamsalem.com', ig: 'your Instagram export', ph: 'your photos' }[b.dataset.src];
    $('#bsCard').innerHTML = `<h5>Reading ${where}</h5><div class="reading"><svg viewBox="0 0 30 30"><path d="${ringD(15, 15, 11, 2)}"/></svg><span id="rdN">Looking for works…</span></div>`;
    tipOff(); stStep = 3;
    const wall = $('#wall'); await wait(700); wall.innerHTML = '';
    for (let i = 0; i < WORKS.length; i++) {
      const w = WORKS[i]; await decodeImg(w.src);
      $('#rdN') && ($('#rdN').textContent = `Found ${i + 1} work${i ? 's' : ''}`);
      wall.insertAdjacentHTML('beforeend', `<figure><img src="${w.src}" width="${w.w}" height="${w.h}" alt="${w.t}, ${w.y}"><figcaption><b>${w.t}</b><span>${w.tech}</span><span>${w.cm}, ${w.y}</span></figcaption></figure>`);
      const f = wall.lastElementChild; requestAnimationFrame(() => requestAnimationFrame(() => f.classList.add('on')));
      $('#wCount').textContent = `${i + 1} work${i ? 's' : ''}`;
      await wait(RM ? 0 : 160);
    }
    await wait(500); sheetOff();
    $('#lamp3').classList.add('on'); $('#page').classList.add('lit3'); mini(2);
    $('#bWorks').hidden = true; $('#endcard').hidden = false;
  });
};
$('#bAgain').onclick = () => { location.href = location.pathname + (Q.get('net') ? `?net=${Q.get('net')}` : ''); };

// ===== jump to a screen (for checks and for the owner): ?at=signup|code|name|welcome|room|promise|path|studio|home =============
function jump(at) {
  person.first = person.first || 'Elad'; person.last = Q.get('name') ? '' : 'Amsalem';
  if (at === 'code') { show('code'); codeReset(); resendTimer(); if (Q.get('state') === 'code-error') { $('#codeIn').value = '123456'; $('#codeIn').oninput(); } return; }
  if (at === 'email') { show('email'); if (Q.get('state') === 'email-error') { $('#emIn').value = 'elad@gmail'; $('#emIn').oninput(); $('#bSend').click(); } return; }
  if (at === 'name') return show('name');
  if (at === 'welcome') { Load.start(); return welcome(); }
  if (at === 'room') { Load.start(); return end(true); }
  if (at === 'promise') { end(true); return setTimeout(() => $('#bArtist').click(), 900); }
  if (at === 'path') { end(true); return setTimeout(() => $('#bStart').click(), 300); }
  if (at === 'studio') return studio();
  if (at === 'home') { end(true); return setTimeout(() => toHome(Q.get('why') || 'later'), 300); }
  show('signup');
}
window.__load = () => `${Load.rung}/${Load.codec}/${(Load.rate / 1e6).toFixed(1)}Mbps/${P.phase}`;   // (for the check)
boot();
})();
