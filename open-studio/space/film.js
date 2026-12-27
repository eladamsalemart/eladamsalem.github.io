// Video art on a wall (27.12, studio/design/add-work-kinds/CONTRACT.md; the owner: "like a painting, simply as a video on the wall"). A film is a flat work:
// a thin bare panel hung, moved, lit and tapped as a painting is (synth.js, space.js, baked.js). This module only puts its moving picture on that
// panel: the poster is the painting, and the film fades in over it in the same shader (FILM_HEAD, FILM_BODY). No draw is added.
//
// An iPhone decodes ONE film at a time here, by construction: there is one <video> element for the whole room, given to the nearest film
// (within NEAR metres, from its front, in view, no wall between). It is blessed in the visitor's first touch (load() inside the gesture), so later
// films and Low Power Mode may play; muted and inline; paused when out of view or the page is hidden; its source and its GPU texture are let go when
// far. Everything else, and any film that fails, stays on its poster. Sound only from a tap on a film whose artist allows it.
export const videoOf = w => (w && w.video && w.video.src ? w.video : null);
export const lengthText = s => (s > 0 ? `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}` : '');
// a film's size on the wall in cm: the width as typed, the height from the film itself
export function videoSize(w) {
  const v = videoOf(w) || {}, a = v.w > 0 && v.h > 0 ? v.w / v.h : +w.width > 0 && +w.height > 0 ? w.width / w.height : 16 / 9, W = Math.max(20, +w.width || (a >= 1 ? 200 : 200 * a));
  return { w: W, h: W / a, aspect: a };
}
const NEAR = 8, LEAVE = 9.5, FPS = 30;

// the shader's part: `c` is the poster's colour (linear), the film goes over it by filmMix
export const FILM_HEAD = 'uniform sampler2D film; uniform float filmMix;\n';
export const FILM_BODY = (c, uv) => `if (filmMix > 0.001) { vec3 fc = texture2D(film, ${uv}).rgb; fc = mix(fc / 12.92, pow((max(fc, vec3(0.0)) + 0.055) / 1.055, vec3(2.4)), step(0.04045, fc)); ${c} = mix(${c}, fc, filmMix); }\n`;

export function films({ THREE, root, camera, src = u => u, mark, blocked = () => false, onChange = () => {}, reduce = false }) {
  const items = [], st = { armed: false, frames: 0, loads: 0, frees: 0, fails: 0, last: 0 };
  let el = null, tex = null, cur = null, leaving = false, loadAt = 0, gotFrame = false, outSince = 0, marked = 0, dead = false, next = 0, sound = false;
  const fr = new THREE.Frustum(), M4 = new THREE.Matrix4(), sph = new THREE.Sphere(), d = new THREE.Vector3();

  const none = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); none.needsUpdate = true;
  function add({ video, title = '', centre, normal, r }) {      // r: half its diagonal, metres; U: the uniforms its panel's shader reads
    const it = { i: items.length, title, video, U: { film: { value: none }, filmMix: { value: 0 } }, centre: centre.clone(), normal: normal.clone(), r, mix: 0, fails: 0, retryAt: 0, asked: false, hold: 0 };
    items.push(it); return it;
  }

  function ensure() {
    if (el) return el;
    el = document.createElement('video'); el.muted = el.defaultMuted = true; el.playsInline = true; el.loop = true; el.preload = 'auto'; el.crossOrigin = 'anonymous'; el.disableRemotePlayback = true;
    for (const [k, v] of [['playsinline', ''], ['webkit-playsinline', ''], ['muted', ''], ['aria-hidden', 'true'], ['tabindex', '-1']]) el.setAttribute(k, v);
    el.style.cssText = 'position:absolute;left:0;top:0;width:1px;height:1px;opacity:.01;pointer-events:none;z-index:0';      // (in the page: an iPhone may give no pictures from a film that is not)
    el.addEventListener('error', () => { if (cur && el.getAttribute('src')) failed(); });
    el.addEventListener('loadedmetadata', () => { el.width = el.videoWidth; el.height = el.videoHeight; });      // (what texMB() reads)
    root.append(el);
    tex = new THREE.VideoTexture(el); tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = false; tex.minFilter = tex.magFilter = THREE.LinearFilter;
    const seen = () => { if (dead) return; if (cur && el.getAttribute('src') && el.readyState >= 2) { st.frames++; gotFrame = true; const n = performance.now(); if (n - marked > 1000 / FPS - 4) { marked = n; mark(); } } el.requestVideoFrameCallback(seen); };
    if (el.requestVideoFrameCallback) el.requestVideoFrameCallback(seen);
    else { let t = -1; const poll = () => { if (dead) return; if (cur && el.readyState >= 2 && el.currentTime !== t) { t = el.currentTime; st.frames++; gotFrame = true; mark(); } setTimeout(poll, 1000 / FPS); }; poll(); }
    return el;
  }
  const play = () => { const p = el.play(); if (p) p.catch(e => { if (!cur || e.name === 'AbortError') return; if (!el.muted) { setSound(false); play(); } }); };      // (refused: it stays on its poster, and the next touch asks again)
  function setSound(on) { on = !!(on && cur && cur.video.sound); if (el) el.muted = !on; if (on !== sound) { sound = on; onChange(); } }
  function load(it) { cur = it; leaving = false; gotFrame = false; outSince = 0; loadAt = performance.now(); st.loads++; el.src = src(it.video.src); play(); }
  function free() {      // the decoder, the bytes and the picture on the GPU, all let go
    if (!cur) return; setSound(false); cur.U.film.value = none; cur.U.filmMix.value = cur.mix = 0; cur = null; leaving = false; gotFrame = false;
    el.pause(); el.removeAttribute('src'); el.load(); el.removeAttribute('width'); el.removeAttribute('height'); tex.dispose(); st.frees++; mark();
  }
  function failed() { const it = cur; it.fails++; st.fails++; it.retryAt = performance.now() + 20000 * Math.pow(3, it.fails); console.warn('film: it did not play, its poster stays', it.title); free(); }

  const inView = it => { sph.center.copy(it.centre); sph.radius = it.r * 0.85; return fr.intersectsSphere(sph); };
  function where(it) { d.subVectors(camera.position, it.centre); const front = d.dot(it.normal); d.y = 0; return front > 0.05 ? d.length() : 1e9; }

  // once a frame, before the room decides whether to draw: true while a film is moving in view
  function tick(now) {
    if (dead || !items.length) return false;
    const dt = Math.min(0.1, (now - st.last) / 1000); st.last = now;
    if (cur) {
      const to = gotFrame && !leaving ? 1 : 0;
      if (gotFrame) cur.U.film.value = tex;
      if (cur.mix !== to) { cur.mix = to > cur.mix ? Math.min(1, cur.mix + dt / 0.6) : Math.max(0, cur.mix - dt / 0.35); cur.U.filmMix.value = cur.mix; mark(); }
      if (leaving && cur.mix === 0) free();
      else if (!gotFrame && !el.paused && now - loadAt > 15000) failed();
    }
    if (now >= next) {
      next = now + 120; camera.updateMatrixWorld(); fr.setFromProjectionMatrix(M4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse.copy(camera.matrixWorld).invert()));
      let best = null, bd = 1e9;
      if (st.armed && !document.hidden) for (const it of items) {
        if (now < it.retryAt || (reduce && !it.asked)) continue;
        const m = where(it) - (it === cur ? 0.7 : 0);                                   // (two films side by side do not take turns at every step)
        if (m < bd && m < (it === cur ? LEAVE : NEAR) && inView(it) && !blocked(camera.position, it.centre, it.normal)) { bd = m; best = it; }
      }
      if (cur) {
        const mine = best === cur || now < cur.hold; if (mine) { outSince = 0; leaving = false; if (el.paused && !document.hidden) play(); }
        else { if (!outSince) outSince = now; if (best || where(cur) > LEAVE) leaving = true; else { if (now - outSince > 700 && !el.paused) { setSound(false); el.pause(); } if (now - outSince > 6000) leaving = true; } }
      }
      if (!cur && best) { ensure(); load(best); }
    }
    return !!cur && !el.paused && !outSince;
  }
  // a finger on the film: its sound, when the artist allows it (only here, inside the touch itself: a phone lets sound start nowhere else)
  function tap(it, want = true) {
    if (!it) return; it.asked = true; it.hold = performance.now() + 4000; arm(); if (!it.video.sound && cur === it) return;
    if (cur !== it) { free(); it.retryAt = 0; load(it); }
    setSound(want); play();      // (hold: tapped from across the room, it keeps playing while the visitor is carried to it)
  }
  function arm() { ensure(); if (!st.armed) { st.armed = true; if (!cur) el.load(); } if (cur && el.paused && !document.hidden && !outSince) play(); }
  const hide = () => { if (document.hidden && el) { setSound(false); el.pause(); } next = 0; };
  root.addEventListener('pointerup', arm, true); root.addEventListener('click', arm, true); root.addEventListener('keydown', arm, true); document.addEventListener('visibilitychange', hide); addEventListener('pagehide', hide);
  return {
    add, tick, tap, items, soundOn: it => sound && cur === it,
    moved(it, c, n) { it.centre.copy(c); it.normal.copy(n); next = 0; },
    stop() { dead = true; if (cur) free(); if (el) { el.remove(); el = null; } document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', hide); },
    bytes: () => (cur && gotFrame ? el.videoWidth * el.videoHeight * 4 : 0),      // (its picture on the GPU; the decoder's own frames are the phone's)
    info: () => ({ n: items.length, armed: st.armed, elements: root.querySelectorAll('video').length, playing: cur && el && !el.paused ? cur.title : null, held: cur ? cur.title : null, src: el ? el.getAttribute('src') || '' : '', muted: el ? el.muted : true, sound, time: el ? el.currentTime : 0,
      frames: st.frames, loads: st.loads, frees: st.frees, fails: st.fails, mix: items.map(i => [i.title, +i.mix.toFixed(2)]), film: tex && cur && gotFrame ? [el.videoWidth, el.videoHeight] : null }),
  };
}
