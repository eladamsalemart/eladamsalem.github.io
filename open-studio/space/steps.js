// Footsteps (ROADMAP M6, 22.12): quiet steps while the visitor walks, a different one per floor (stone/terrazzo, oak, concrete, gravel outside).
// Silent until the first gesture (iOS only lets audio start inside one); the samples (data/museum/steps, 12 KB) are fetched after that, so they never
// compete with the first frame. A mute button sits in the top row. No samples, no sound: every failure is silent.
import { t as T } from '../i18n/i18n.js';
const KINDS = ['stone', 'oak', 'concrete', 'gravel'], STRIDE = 0.72, GAIN = 0.16;

export function makeSteps({ root, floorAt, base }) {
  const st = { ctx: null, bufs: {}, muted: false, acc: 0, n: 0, last: '', played: 0 };
  try { st.muted = localStorage.getItem('osMuteSteps') !== '0'; /* off until the visitor turns them on (synthesised samples: owner to approve) */ } catch (e) { /* private mode */ }
  const btn = root.querySelector('.sv-mute');
  const paint = () => { if (!btn) return; btn.setAttribute('aria-pressed', String(st.muted)); const t = st.muted ? T('Footsteps off') : T('Footsteps on'); btn.title = t; btn.setAttribute('aria-label', t); btn.dataset.on = st.muted ? '0' : '1'; };
  if (btn) { btn.onclick = () => { st.muted = !st.muted; try { localStorage.setItem('osMuteSteps', st.muted ? '1' : '0'); } catch (e) { /* */ } paint(); unlock(); }; paint(); }
  function load() {
    if (st.loading || !st.ctx) return; st.loading = true;
    for (const k of KINDS) for (const v of [0, 1]) fetch(`${base}${k}${v}.mp3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(b => new Promise((ok, no) => st.ctx.decodeAudioData(b, ok, no))).then(buf => { (st.bufs[k] = st.bufs[k] || [])[v] = buf; }).catch(() => { });
  }
  function unlock() {
    if (!st.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; try { st.ctx = new AC(); } catch (e) { return; } }
    if (st.ctx.state !== 'running') st.ctx.resume().catch(() => { });
    load();
  }
  // the first touch, click or key anywhere in the viewer unlocks audio (it must run inside the gesture itself)
  const first = () => { unlock(); if (st.ctx && st.ctx.state === 'running') { for (const t of ['pointerdown', 'touchend', 'keydown']) root.removeEventListener(t, first, true); } };
  for (const t of ['pointerdown', 'touchend', 'keydown']) root.addEventListener(t, first, true);
  function play(kind) {
    const list = st.bufs[kind]; if (!list || !st.ctx || st.ctx.state !== 'running') return;
    const b = list[st.n++ & 1] || list[0]; if (!b) return;
    const s = st.ctx.createBufferSource(), g = st.ctx.createGain(); s.buffer = b; s.playbackRate.value = 0.94 + Math.random() * 0.12;
    g.gain.value = GAIN * (0.8 + Math.random() * 0.4); s.connect(g); g.connect(st.ctx.destination); s.start(); st.played++; st.last = kind;
  }
  return {
    // called every frame with the metres the visitor's own feet moved
    tick(dist, x, z) {
      if (st.muted || dist <= 0 || dist > 1.5) return;
      st.acc += dist;
      if (st.acc >= STRIDE) { st.acc -= STRIDE; play(floorAt(x, z)); }
    },
    state: st,
  };
}
