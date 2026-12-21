// The orbit viewer for an artist's 3D work (sculpture, ceramic, object): lazy-loaded, on its own (three.js is only fetched when
// someone opens a 3D work). Drag to turn it, pinch (or the wheel) to come closer, double-tap to start again. The model is
// a GLB at its real size (the pipeline's or the artist's own: Y up, metres); here it is fitted again so its height is the work's
// recorded height and it stands on y = 0, whatever the file said. While it loads, the work's photo (model_poster) is shown.
//
//   openViewer({ title, model, poster, photo, h, w, d })     full screen, from a tap on a 3D work
//   mountOrbit(box, { model, h, plinth, floor })              the same view inside a box (the placement editor's preview);
//                                                             returns { setPlinth(p), reset(), dispose(), ready }
//   loadModel(url, renderer?) / fitModel(THREE, scene, heightM)   shared with the room (plinths.js)
import { t as T } from '../i18n/i18n.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const n1 = v => String(Math.round(v * 10) / 10);
// "38 × 22 × 22 cm": height, width, depth (those that are known)
export const sizeLabel = ({ h, w, d }) => { const l = [h, w, d].map(v => +v).filter(v => v > 0).map(n1); return l.length ? `${l.join(' × ')} ${T('cm')}` : ''; };

// a storage path of the works bucket (what the database keeps) as the address the browser reads it from; a full address stays as it is
const BASE = 'https://hlpzqeosdavfuzjgpwhy.supabase.co/storage/v1/object/public/works/';
export const pubUrl = p => !p ? '' : /^(https?:|blob:|data:|\/|\.|data\/)/.test(p) ? p : BASE + p;

// The plinth a 3D work stands on when the artist hasn't set one: wide enough for its footprint, high enough that its top is near eye level
// (cm). Placement { on: 'plinth' | 'floor', w, h, d, color } is the artist's own; null means this.
export const PLINTH_RANGE = { w: [20, 200], d: [20, 200], h: [20, 150] };
export const PLINTH_COLOURS3 = [['#ece9e2', 'White'], ['#b9b8b3', 'Grey'], ['#2c2c2f', 'Charcoal'], ['#b08a5e', 'Oak'], ['#d4c5a6', 'Sand']];
const clampN = (v, [a, b]) => Math.max(a, Math.min(b, v));
const to5 = v => Math.ceil(v / 5) * 5;
export function defaultPlinth(w) {
  const wd = +w.width || 0, dp = +w.depth || 0, ht = +w.height || 40;
  return { on: 'plinth', w: clampN(to5((wd || dp || 25) + 12), [30, 80]), d: clampN(to5((dp || wd || 25) + 12), [30, 80]), h: clampN(Math.round((135 - ht * 0.5) / 5) * 5, [30, 100]), color: PLINTH_COLOURS3[0][0] };
}
export const placementOf = w => { const p = w && w.placement; if (p && p.on === 'floor') return { on: 'floor' }; if (p && p.on === 'plinth') return { ...defaultPlinth(w), ...p, w: clampN(+p.w || 40, PLINTH_RANGE.w), d: clampN(+p.d || 40, PLINTH_RANGE.d), h: clampN(+p.h || 90, PLINTH_RANGE.h), color: /^#[0-9a-f]{6}$/i.test(p.color || '') ? p.color : PLINTH_COLOURS3[0][0] }; return defaultPlinth(w || {}); };

let kit = null;
async function three() {
  if (kit) return kit;
  const [THREE, { GLTFLoader }, { MeshoptDecoder }, { RoomEnvironment }] = await Promise.all([import('three'), import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js'), import('three/addons/environments/RoomEnvironment.js')]);
  return kit = { THREE, GLTFLoader, MeshoptDecoder, RoomEnvironment };
}
// the GLB, read once per address; a texture in KTX2 is read when the browser can (a renderer is needed to ask)
const cache = new Map();
export async function loadModel(url, renderer) {
  const { GLTFLoader, MeshoptDecoder } = await three();
  const key = String(url);
  if (!cache.has(key)) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    if (renderer) try { const { KTX2Loader } = await import('three/addons/loaders/KTX2Loader.js'); loader.setKTX2Loader(new KTX2Loader().setTranscoderPath(new URL('../vendor/basis/', import.meta.url).href).detectSupport(renderer)); } catch (e) { console.warn('viewer3d: no KTX2', e); }
    cache.set(key, loader.loadAsync(url).catch(e => { cache.delete(key); throw e; }));
  }
  return (await cache.get(key)).scene.clone(true);
}
// One soft studio environment for the rooms' sculptures: a room's own lights are made for walls, and a standard material with no environment
// (a metallic scan above all) draws black in it. Made once per renderer, only when a 3D work is in the room.
let roomEnv = null;
export async function lit(renderer, obj, k = 0.7) {
  const { THREE, RoomEnvironment } = await three();
  if (!roomEnv || roomEnv.r !== renderer) { const pm = new THREE.PMREMGenerator(renderer); roomEnv = { r: renderer, t: pm.fromScene(new RoomEnvironment(), 0.04).texture }; pm.dispose(); }
  obj.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if (m && m.isMeshStandardMaterial) { m.envMap = roomEnv.t; m.envMapIntensity = k; m.needsUpdate = true; } });
}
// stands on y = 0, centred over its middle, scaled so its height is heightM; returns its size in metres
export function fitModel(THREE, obj, heightM) {
  const g = new THREE.Group(); g.add(obj);
  let bb = new THREE.Box3().setFromObject(obj);
  const k = heightM > 0 ? heightM / Math.max(bb.max.y - bb.min.y, 1e-4) : 1;
  obj.scale.multiplyScalar(k); obj.updateMatrixWorld(true); bb = new THREE.Box3().setFromObject(obj);
  const c = bb.getCenter(new THREE.Vector3()); obj.position.set(obj.position.x - c.x, obj.position.y - bb.min.y, obj.position.z - c.z);
  g.updateMatrixWorld(true);
  const s = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
  return { group: g, size: s };
}

const shadowTex = THREE => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 6, 64, 64, 64);
  g.addColorStop(0, 'rgba(40,30,20,.3)'); g.addColorStop(1, 'rgba(40,30,20,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };

// --- the orbit: a view of one model that turns with a finger -------------------------------------------------------------
export async function mountOrbit(box, o) {
  const { THREE, RoomEnvironment } = await three();
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const cv = renderer.domElement; cv.className = 'v3-cv'; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block;outline:0';
  cv.tabIndex = 0; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', o.label || T('A 3D view you can turn with your finger'));
  box.append(cv);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.01, 60);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
  const key = new THREE.DirectionalLight(0xfff3e2, 1.3); key.position.set(2, 4, 3); scene.add(key);
  const stage = new THREE.Group(); scene.add(stage);
  const hM = Math.max(0.02, (+o.h || 30) / 100);
  let dirty = true, dead = false, touched = false, R = 1, plinthG = null, modelG = null, size = new THREE.Vector3(hM * 0.6, hM, hM * 0.6);
  const ob = { th: 0.6, ph: 1.2, r: 3, tY: hM / 2 }, home = { ...ob }, goal = { ...ob };
  const base = () => (plinthG ? plinthG.userData.h : 0);
  // the view fits the model on its plinth
  const frame = () => {
    // far enough that its height and its width (turned any way) both fit the screen, whatever the screen's shape
    const top = base() + hM, diag = Math.hypot(Math.max(size.x, plinthG ? plinthG.userData.w : 0), Math.max(size.z, plinthG ? plinthG.userData.d : 0));
    R = Math.max(0.12, Math.hypot(top, diag) * 0.5);
    const tv = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), th = tv * (cam.aspect || 0.6);
    const r = Math.max((top * 0.62) / tv, (diag * 0.56) / th) + diag * 0.2;
    Object.assign(home, { r, tY: top * 0.5, th: 0.6, ph: 1.28 });
    if (!frame.set) { Object.assign(goal, home); Object.assign(ob, home); frame.set = true; }
    else if (!touched) { goal.r = home.r; goal.tY = home.tY; }       // (until a finger has turned it, a new plinth re-frames the view)
    dirty = true;
  };
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex(THREE), transparent: true, depthWrite: false, toneMapped: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.002; scene.add(sh);
  const setPlinth = p => {
    if (plinthG) { stage.remove(plinthG); plinthG.traverse(m => { if (m.isMesh) { m.geometry.dispose(); [].concat(m.material).forEach(q => q.dispose()); } }); plinthG = null; }
    const flat = !p || p.on === 'floor';
    if (!flat) {
      const w = Math.max(0.1, p.w / 100), h = Math.max(0.1, p.h / 100), d = Math.max(0.1, p.d / 100), col = new THREE.Color(p.color || '#ece9e2');
      const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.85, metalness: 0 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); body.position.y = h / 2;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.025, d + 0.03), new THREE.MeshStandardMaterial({ color: col.clone().multiplyScalar(1.06), roughness: 0.8 })); cap.position.y = h - 0.0125;
      g.add(body, cap); g.userData = { w, h, d }; plinthG = g; stage.add(g);
    }
    if (modelG) modelG.position.y = base();
    sh.scale.set((plinthG ? plinthG.userData.w : size.x) + 0.3, (plinthG ? plinthG.userData.d : size.z) + 0.3, 1); sh.position.y = 0.002;
    frame();
  };
  const fit = () => { const w = box.clientWidth || 300, h = box.clientHeight || 300; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); if (frame.set) frame(); dirty = true; };
  const ro = new ResizeObserver(fit); ro.observe(box); fit();
  // the model
  let failed = false;
  const ready = (async () => {
    try {
      const raw = await loadModel(o.model, renderer);
      if (dead) return;
      const f = fitModel(THREE, raw, hM); modelG = f.group; size = f.size; stage.add(modelG); modelG.position.y = base();
      if (!plinthG) sh.scale.set(size.x + 0.3, size.z + 0.3, 1);
      frame();
    } catch (e) { failed = true; console.warn('viewer3d: model', e); }
    return !failed;
  })();
  setPlinth(o.plinth || null);
  // the finger: one turns, two bring it near or far, a double tap starts again
  const ptr = new Map(); let pinch = 0, lastTap = 0, moved = 0, tapAt = [0, 0];
  const reset = () => { Object.assign(goal, home); dirty = true; };
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) { moved = 0; tapAt = [e.clientX, e.clientY]; } if (ptr.size === 2) pinch = 0; });
  cv.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId); if (!p) return;
    touched = true; const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
    if (ptr.size === 1) { goal.th -= dx * 0.0085; goal.ph = Math.min(1.62, Math.max(0.18, goal.ph - dy * 0.0065)); }
    else if (ptr.size === 2) { const [a, b] = [...ptr.values()], dd = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) goal.r = Math.min(home.r * 3, Math.max(R * 0.55, goal.r * pinch / dd)); pinch = dd; }
    dirty = true;
  });
  const up = e => {
    if (!ptr.delete(e.pointerId)) return; pinch = 0;
    if (!ptr.size && moved < 10 && e.type === 'pointerup') { const now = performance.now(); if (now - lastTap < 320) { reset(); lastTap = 0; } else lastTap = now; }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); goal.r = Math.min(home.r * 3, Math.max(R * 0.55, goal.r * Math.exp(e.deltaY * 0.0012))); dirty = true; }, { passive: false });
  cv.addEventListener('keydown', e => { const k = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[e.key]; if (k) { e.preventDefault(); goal.th += k[0]; goal.ph = Math.min(1.62, Math.max(0.18, goal.ph + k[1])); dirty = true; } else if (e.key === '+' || e.key === '=') { goal.r *= 0.85; dirty = true; } else if (e.key === '-') { goal.r *= 1.18; dirty = true; } else if (e.key === '0') reset(); });
  // draws only while something moves
  const loop = () => {
    if (dead) return; requestAnimationFrame(loop);
    const k = 0.2; let moving = false;
    for (const a of ['th', 'ph', 'r', 'tY']) { const d = goal[a] - ob[a]; if (Math.abs(d) > 1e-4) { ob[a] += d * k; moving = true; } }
    if (!moving && !dirty) return;
    const sp = Math.sin(ob.ph); cam.position.set(Math.sin(ob.th) * sp * ob.r, ob.tY + Math.cos(ob.ph) * ob.r, Math.cos(ob.th) * sp * ob.r); cam.lookAt(0, ob.tY, 0);
    renderer.render(scene, cam); dirty = false;
  };
  requestAnimationFrame(loop);
  const dispose = () => { dead = true; ro.disconnect(); scene.traverse(m => { if (m.isMesh) { m.geometry.dispose(); [].concat(m.material).forEach(q => { for (const v of Object.values(q)) if (v && v.isTexture) v.dispose(); q.dispose(); }); } }); renderer.dispose(); renderer.forceContextLoss(); cv.remove(); };
  // a still of it, on paper (for the work card and for the wait before the viewer opens)
  const snapshot = px => new Promise(ok => {
    renderer.setSize(px, px, false); cam.aspect = 1; cam.updateProjectionMatrix(); Object.assign(ob, home); Object.assign(goal, home);
    const sp = Math.sin(ob.ph); cam.position.set(Math.sin(ob.th) * sp * ob.r, ob.tY + Math.cos(ob.ph) * ob.r, Math.cos(ob.th) * sp * ob.r); cam.lookAt(0, ob.tY, 0);
    renderer.render(scene, cam);
    const c = document.createElement('canvas'); c.width = c.height = px; const x = c.getContext('2d'); x.fillStyle = '#ece8de'; x.fillRect(0, 0, px, px); x.drawImage(cv, 0, 0, px, px);
    c.toBlob(ok, 'image/jpeg', 0.86);
  });
  return { setPlinth, reset, dispose, ready, snapshot, get failed() { return failed; } };
}

// --- full screen: a tap on a 3D work opens it ---------------------------------------------------------------------------
const CSS = `
.v3{position:fixed;inset:0;z-index:200;display:flex;flex-direction:column;background:radial-gradient(120% 90% at 50% 38%,#f6f3ec 0%,#e7e2d6 70%,#d9d3c4 100%);color:#26221d;animation:v3in .22s cubic-bezier(.2,.8,.2,1)}
@keyframes v3in{from{opacity:0}to{opacity:1}}
.v3-top{display:flex;align-items:flex-start;gap:8px;padding:calc(env(safe-area-inset-top) + 10px) 8px 0 18px;position:relative;z-index:3}
.v3-top h2{flex:1;min-width:0;margin:6px 0 0;font:600 20px/1.15 var(--serif,Georgia,serif);overflow-wrap:anywhere}
.v3-top .sz{display:block;margin-top:4px;font:500 13px var(--mono,monospace);letter-spacing:.04em;color:#5b554b}
.v3-x{flex:none;width:44px;height:44px;border:0;border-radius:99px;background:rgba(38,34,29,.08);color:inherit;font:400 26px/1 var(--sans,system-ui);cursor:pointer;display:grid;place-items:center}
.v3-x:active{transform:scale(.94)}
.v3-st{position:relative;flex:1;min-height:0;margin-top:6px}
.v3-st img.ph{position:absolute;inset:6% 6% 12%;width:88%;height:82%;object-fit:contain;mix-blend-mode:multiply;transition:opacity .35s;filter:saturate(.9)}
.v3-st.on img.ph{opacity:0;pointer-events:none}
.v3-st .v3-cv{opacity:0;transition:opacity .35s}.v3-st.on .v3-cv{opacity:1}
.v3-st .wait{position:absolute;left:0;right:0;bottom:14%;text-align:center;font:500 13px var(--mono,monospace);letter-spacing:.06em;text-transform:uppercase;color:#5b554b}
.v3-st.on .wait{display:none}
.v3-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 18px calc(env(safe-area-inset-bottom) + 16px)}
.v3-foot span{font:500 13px/1.3 var(--sans,system-ui);color:#5b554b}
.v3-r{flex:none;min-height:44px;min-width:44px;padding:0 16px;border:1.5px solid #26221d;border-radius:12px;background:none;color:#26221d;font:700 15px var(--sans,system-ui);cursor:pointer}
@media (prefers-reduced-motion:reduce){.v3{animation:none}.v3-st img.ph,.v3-st .v3-cv{transition:none}}`;
export async function openViewer(o) {
  if (!document.getElementById('v3css')) { const s = document.createElement('style'); s.id = 'v3css'; s.textContent = CSS; document.head.append(s); }
  const opener = document.activeElement, el = document.createElement('div');
  el.className = 'v3'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', T('{title} in 3D', { title: o.title || T('Work') }));
  const size = sizeLabel(o), photo = o.poster || o.photo || '';
  el.innerHTML = `<div class="v3-top"><h2>${esc(o.title || T('Untitled'))}${size ? `<span class="sz">${esc(size)}</span>` : ''}</h2><button type="button" class="v3-x" aria-label="${T('Close')}">×</button></div>
    <div class="v3-st">${photo ? `<img class="ph" src="${esc(photo)}" alt="">` : ''}<span class="wait" role="status">${T('Loading the 3D view…')}</span></div>
    <div class="v3-foot"><span>${T('Drag to turn · pinch to zoom · double-tap to reset')}</span><button type="button" class="v3-r">${T('Reset')}</button></div>`;
  document.body.append(el); document.body.classList.add('sh-open');
  const stage = el.querySelector('.v3-st'), wait = el.querySelector('.wait'); let orbit = null, closed = false;
  const close = () => { if (closed) return; closed = true; document.removeEventListener('keydown', key); if (orbit) orbit.dispose(); el.remove(); document.body.classList.remove('sh-open'); if (opener && opener.focus && document.contains(opener)) try { opener.focus({ preventScroll: true }); } catch {} };
  const key = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', key);
  el.querySelector('.v3-x').onclick = close; el.querySelector('.v3-x').focus();
  el.querySelector('.v3-r').onclick = () => orbit && orbit.reset();
  // no model (or one that won't open): the work's photo, as it was
  const fallback = msg => { wait.textContent = msg; wait.style.bottom = '8%'; stage.querySelector('img.ph') && (stage.querySelector('img.ph').style.cssText = 'opacity:1'); el.querySelector('.v3-foot span').textContent = ''; el.querySelector('.v3-r').hidden = true; };
  if (!o.model) { fallback(T('This work has no 3D view yet.')); return { close }; }
  try {
    orbit = await mountOrbit(stage, { model: o.model, h: o.h, label: T('{title}, a 3D view you can turn with your finger', { title: o.title || T('Work') }) });
    if (closed) { orbit.dispose(); return { close }; }
    const ok = await orbit.ready;
    if (closed) return { close };
    if (!ok) { orbit.dispose(); orbit = null; fallback(T('The 3D view couldn’t open. Here is the photo.')); }
    else requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.add('on')));
  } catch (e) { console.warn('viewer3d', e); fallback(T('The 3D view couldn’t open. Here is the photo.')); }
  return { close };
}
