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
  const [THREE, { GLTFLoader }, { MeshoptDecoder }, { RoomEnvironment }, BGU] = await Promise.all([import('three'), import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js'), import('three/addons/environments/RoomEnvironment.js'), import('three/addons/utils/BufferGeometryUtils.js')]);
  return kit = { THREE, GLTFLoader, MeshoptDecoder, RoomEnvironment, BGU };
}
// the GLB, read once per address; a texture in KTX2 is read when the browser can (a renderer is needed to ask)
const cache = new Map();
const listeners = new Map();
export async function loadModel(url, renderer, onProgress) {
  const { GLTFLoader, MeshoptDecoder } = await three();
  const key = String(url);
  if (onProgress) { if (!listeners.has(key)) listeners.set(key, []); listeners.get(key).push(onProgress); }
  if (!cache.has(key)) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    if (renderer) try { const { KTX2Loader } = await import('three/addons/loaders/KTX2Loader.js'); loader.setKTX2Loader(new KTX2Loader().setTranscoderPath(new URL('../vendor/basis/', import.meta.url).href).detectSupport(renderer)); } catch (e) { console.warn('viewer3d: no KTX2', e); }
    cache.set(key, new Promise((ok, no) => loader.load(url, ok, e => { if (e && e.lengthComputable) (listeners.get(key) || []).forEach(f => f(e.loaded / e.total)); }, no)).catch(e => { cache.delete(key); throw e; }));
  } else if (onProgress) onProgress(1);
  const gltf = await cache.get(key); listeners.delete(key);
  return gltf.scene.clone(true);
}
// One soft studio environment for the rooms' sculptures: a room's own lights are made for walls, and a standard material with no environment
// (a metallic scan above all) draws black in it. Made once per renderer, only when a 3D work is in the room.
let roomEnv = null;
export async function lit(renderer, obj, k = 0.7) {
  const { THREE, RoomEnvironment } = await three();
  if (!roomEnv || roomEnv.r !== renderer) { const pm = new THREE.PMREMGenerator(renderer); roomEnv = { r: renderer, t: pm.fromScene(new RoomEnvironment(), 0.04).texture }; pm.dispose(); }
  obj.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if (m && m.isMeshStandardMaterial) { m.envMap = roomEnv.t; m.envMapIntensity = k; m.needsUpdate = true; } });
}
// A scan is shaded flat and dull when it comes out of a phone app: smooth its faces (when it has no normal map of its own), and let a glaze catch
// the light: a baked roughness near 1 is capped, so the studio environment and the key and rim lights leave a soft highlight on it.
export async function polish(obj) {
  const { BGU } = await three();
  obj.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh) return;
    const mats = [].concat(o.material), g = o.geometry;
    for (const m of mats) if (m && m.isMeshStandardMaterial) { m.flatShading = false; if (!m.roughnessMap && !m.metalnessMap && m.roughness > 0.6) m.roughness = 0.6; m.needsUpdate = true; }
    if (!g || !g.attributes.position || g.attributes.position.count > 150000 || Object.keys(g.morphAttributes || {}).length || mats.some(m => m && m.normalMap)) return;
    try {
      let ng = g.clone(); ng.deleteAttribute('normal');
      if (!ng.index) ng = BGU.mergeVertices(ng, 1e-4);
      ng.computeVertexNormals(); o.geometry = ng;
    } catch (e) { console.warn('viewer3d: smooth', e); }
  });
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
  scene.environmentIntensity = 1.15;
  const key = new THREE.DirectionalLight(0xfff3e2, 1.6); key.position.set(2, 4, 3); scene.add(key);
  const rim = new THREE.DirectionalLight(0xdfe8ff, 1.1); rim.position.set(-3, 2.5, -3); scene.add(rim);     // from behind: an edge of light, so the shape lifts off the paper
  const fill = new THREE.HemisphereLight(0xffffff, 0xd9d0bf, 0.35); scene.add(fill);
  const stage = new THREE.Group(); scene.add(stage);
  const hM = Math.max(0.02, (+o.h || 30) / 100);
  let dirty = true, dead = false, touched = false, R = 1, plinthG = null, modelG = null, modelPts = null, size = new THREE.Vector3(hM * 0.6, hM, hM * 0.6);
  const ob = { th: 0.6, ph: 1.28, zm: 1, tY: hM / 2 }, home = { ...ob }, goal = { ...ob };
  const base = () => (plinthG ? plinthG.userData.h : 0);
  // The view fits the model on its plinth. The distance follows the way it is turned: seen from where it is widest the camera stands back,
  // seen narrow it comes close, so a tall work fills ~70 % of the stage's height (a work on a plinth: all of it, down to a little plinth,
  // fits) and a wide one never leaves the screen. The visitor's pinch is a multiplier on top (zm).
  const bounds = () => {
    const top = base() + hM, ylow = plinthG ? Math.max(0, base() - hM * 0.9) : 0;
    return { top, ylow, fx: Math.max(size.x, plinthG ? plinthG.userData.w : 0), fz: Math.max(size.z, plinthG ? plinthG.userData.d : 0) };
  };
  // the camera distance at which the box of the model (and plinth) fills FILL of the stage's height, or ~94 % of its width when that is
  // the tighter limit: found on the projected corners at the current pitch, so a deep or wide piece is judged as it is seen
  const rFit = (th, b = bounds()) => {
    const sp = Math.sin(ob.ph), cp = Math.cos(ob.ph), dir = [Math.sin(th) * sp, cp, Math.cos(th) * sp], rt = [Math.cos(th), 0, -Math.sin(th)];
    const f = [-dir[0], -dir[1], -dir[2]], up = [rt[1] * f[2] - rt[2] * f[1], rt[2] * f[0] - rt[0] * f[2], rt[0] * f[1] - rt[1] * f[0]];
    const tv = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), asp = cam.aspect || 0.6, mid = (b.ylow + b.top) / 2, pts = [];
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) pts.push([x * b.fx / 2, y * (b.top - b.ylow) / 2, z * b.fz / 2]);
    if (modelPts) { pts.length = 0; for (const v of modelPts) pts.push([v[0], v[1] + base() - mid, v[2]]);      // (the model's own points, not its box: a boar is not a block)
      if (plinthG) { const u = plinthG.userData; for (const x of [-1, 1]) for (const z of [-1, 1]) { pts.push([x * u.w / 2, b.ylow - mid, z * u.d / 2]); pts.push([x * u.w / 2, base() - mid, z * u.d / 2]); } } }
    const span = r => { let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const v of pts) { const d = r + v[0] * f[0] + v[1] * f[1] + v[2] * f[2]; if (d < 0.02) return [9, 9];
        const X = (v[0] * rt[0] + v[2] * rt[2]) / (d * tv * asp), Y = (v[0] * up[0] + v[1] * up[1] + v[2] * up[2]) / (d * tv); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
      return [x1 - x0, y1 - y0]; };
    const solve = (k, lim) => { let lo = 0.05, hi = 60; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (span(m)[k] > lim) lo = m; else hi = m; } return hi; };
    return Math.max(0.1, solve(1, 2 * FILL * (plinthG ? 1.2 : 1)), solve(0, 1.88));
  };
  const frame = () => {
    const b = bounds(); R = Math.max(0.12, Math.hypot(b.top, b.fx, b.fz) * 0.5);
    home.tY = (b.ylow + b.top) * 0.5; home.th = 0.6; home.ph = 1.28; home.zm = 1;
    if (!frame.set) { Object.assign(goal, home); Object.assign(ob, home); frame.set = true; }
    else if (!touched) { goal.tY = home.tY; goal.zm = 1; }       // (until a finger has turned it, a new plinth re-frames the view)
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
      const raw = await loadModel(o.model, renderer, o.onProgress);
      if (dead) return;
      await polish(raw);
      if (dead) return;
      const f = fitModel(THREE, raw, hM); modelG = f.group; size = f.size; stage.add(modelG); modelG.position.y = base();
      if (!plinthG) sh.scale.set(size.x + 0.3, size.z + 0.3, 1);
      { const P = [], v = new THREE.Vector3(); f.group.updateMatrixWorld(true);       // up to ~700 of its vertices, in metres, around its own foot
        f.group.traverse(m => { if (!m.isMesh) return; const a = m.geometry.attributes.position, st = Math.max(1, Math.floor(a.count / 700)); for (let i = 0; i < a.count; i += st) { v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld); P.push([v.x, v.y - base(), v.z]); } });
        modelPts = P.length > 8 ? P : null; }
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
    else if (ptr.size === 2) { const [a, b] = [...ptr.values()], dd = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) goal.zm = Math.min(3, Math.max(0.35, goal.zm * pinch / dd)); pinch = dd; }
    dirty = true;
  });
  const up = e => {
    if (!ptr.delete(e.pointerId)) return; pinch = 0;
    if (!ptr.size && moved < 10 && e.type === 'pointerup') { const now = performance.now(); if (now - lastTap < 320) { reset(); lastTap = 0; } else lastTap = now; }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); goal.zm = Math.min(3, Math.max(0.35, goal.zm * Math.exp(e.deltaY * 0.0012))); dirty = true; }, { passive: false });
  cv.addEventListener('keydown', e => { const k = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[e.key]; if (k) { e.preventDefault(); goal.th += k[0]; goal.ph = Math.min(1.62, Math.max(0.18, goal.ph + k[1])); dirty = true; } else if (e.key === '+' || e.key === '=') { goal.zm = Math.max(0.35, goal.zm * 0.85); dirty = true; } else if (e.key === '-') { goal.zm = Math.min(3, goal.zm * 1.18); dirty = true; } else if (e.key === '0') reset(); });
  const place = () => { const r = rFit(ob.th) * ob.zm, sp = Math.sin(ob.ph); cam.position.set(Math.sin(ob.th) * sp * r, ob.tY + Math.cos(ob.ph) * r, Math.cos(ob.th) * sp * r); cam.lookAt(0, ob.tY, 0); };
  // draws only while something moves
  const loop = () => {
    if (dead) return; requestAnimationFrame(loop);
    const k = 0.2; let moving = false;
    for (const a of ['th', 'ph', 'zm', 'tY']) { const d = goal[a] - ob[a]; if (Math.abs(d) > 1e-4) { ob[a] += d * k; moving = true; } }
    if (!moving && !dirty) return;
    place(); renderer.render(scene, cam); dirty = false;
  };
  requestAnimationFrame(loop);
  const dispose = () => { dead = true; ro.disconnect(); scene.traverse(m => { if (m.isMesh) { m.geometry.dispose(); [].concat(m.material).forEach(q => { for (const v of Object.values(q)) if (v && v.isTexture) v.dispose(); q.dispose(); }); } }); renderer.dispose(); renderer.forceContextLoss(); cv.remove(); };
  // a still of it, on paper (for the work card and for the wait before the viewer opens)
  const snapshot = px => new Promise(ok => {
    renderer.setSize(px, px, false); cam.aspect = 1; cam.updateProjectionMatrix(); Object.assign(ob, home); Object.assign(goal, home);
    place(); renderer.render(scene, cam);
    const c = document.createElement('canvas'); c.width = c.height = px; const x = c.getContext('2d'); x.fillStyle = '#ece8de'; x.fillRect(0, 0, px, px); x.drawImage(cv, 0, 0, px, px);
    c.toBlob(ok, 'image/jpeg', 0.86);
  });
  // the side (px) the pipeline's poster has when it shows the model as the first frame does (its square frames the bounding sphere)
  const posterSide = () => { const b = bounds(), r = rFit(home.th, b), px = (box.clientHeight || 600) / 2 / (r * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))); return 2.2 * 0.5 * Math.hypot(size.x, size.y, size.z) * px; };
  return { setPlinth, reset, dispose, ready, snapshot, posterSide, get failed() { return failed; }, view: () => ({ home: { ...home }, ob: { ...ob }, r: cam.position.length(), size: size.toArray(), top: base() + hM, aspect: cam.aspect }) };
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
.v3-st img.ph{position:absolute;left:6%;top:15%;width:88%;height:70%;object-fit:contain;mix-blend-mode:multiply;transition:opacity .6s ease,transform .6s ease;filter:saturate(.9)}
.v3-st img.ph.pos{left:50%;top:50%;width:var(--pw,80%);height:var(--pw,80%);margin:calc(var(--pw,80%) / -2) 0 0 calc(var(--pw,80%) / -2);transform:none;mix-blend-mode:normal;filter:none;-webkit-mask-image:radial-gradient(closest-side,#000 80%,transparent 100%);mask-image:radial-gradient(closest-side,#000 80%,transparent 100%);max-width:none}
.v3-st.on img.ph{opacity:0;transform:scale(1.02);pointer-events:none}.v3-st.on img.ph.pos{transform:scale(var(--ps,1))}
.v3-st .v3-cv{opacity:0;transition:opacity .6s ease}.v3-st.on .v3-cv{opacity:1}
.v3-st .wait{position:absolute;left:0;right:0;bottom:7%;text-align:center;font:500 13px var(--sans,system-ui);color:#5b554b;transition:opacity .3s}
.v3-st.on .wait,.v3-st.on .v3-bar{opacity:0}
.v3-bar{position:absolute;left:18px;right:18px;bottom:calc(7% + 26px);height:2px;border-radius:2px;background:rgba(38,34,29,.12);overflow:hidden;transition:opacity .3s}
.v3-bar b{display:block;height:100%;width:100%;background:#26221d;transform-origin:0 50%;transform:scaleX(var(--p,.08));transition:transform .25s ease-out}
.v3-bar.ind b{animation:v3ind 1.4s ease-in-out infinite}@keyframes v3ind{0%{transform:translateX(-100%) scaleX(.4)}100%{transform:translateX(250%) scaleX(.4)}}
html[dir=rtl] .v3-bar b{transform-origin:100% 50%}
.v3-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 18px calc(env(safe-area-inset-bottom) + 16px)}
.v3-foot span{font:500 13px/1.3 var(--sans,system-ui);color:#5b554b}
.v3-r{flex:none;min-height:44px;min-width:44px;padding:0 16px;border:1.5px solid #26221d;border-radius:12px;background:none;color:#26221d;font:700 15px var(--sans,system-ui);cursor:pointer}
@media (prefers-reduced-motion:reduce){.v3{animation:none}.v3-st img.ph,.v3-st .v3-cv{transition:none}.v3-bar.ind b{animation:none}}`;
const FILL = 0.65;   // (the share of the stage's height a model fills; the same number as in mountOrbit)
export async function openViewer(o) {
  if (!document.getElementById('v3css')) { const s = document.createElement('style'); s.id = 'v3css'; s.textContent = CSS; document.head.append(s); }
  const opener = document.activeElement, el = document.createElement('div');
  el.className = 'v3'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', T('{title} in 3D', { title: o.title || T('Work') }));
  const size = sizeLabel(o), photo = o.poster || o.photo || '';
  el.innerHTML = `<div class="v3-top"><h2>${esc(o.title || T('Untitled'))}${size ? `<span class="sz">${esc(size)}</span>` : ''}</h2><button type="button" class="v3-x" aria-label="${T('Close')}">×</button></div>
    <div class="v3-st">${photo ? `<img class="ph${o.poster ? ' pos' : ''}" src="${esc(photo)}" alt="">` : ''}<span class="v3-bar ind" aria-hidden="true"><b></b></span><span class="wait" role="status">${T('Loading the 3D view…')}</span></div>
    <div class="v3-foot"><span>${T('Drag to turn · pinch to zoom')}</span><button type="button" class="v3-r">${T('Reset')}</button></div>`;
  document.body.append(el); document.body.classList.add('sh-open');
  const stage = el.querySelector('.v3-st'), wait = el.querySelector('.wait'), bar = el.querySelector('.v3-bar'); let orbit = null, closed = false;
  // the poster is drawn by the pipeline from the model's own 3/4 view (az 35 deg, el 18 deg, the bounding sphere filling the square), so
  // it is set at the scale the first model frame will have: ~65 % of the stage's height (or as wide as fits), centred on the same point
  const ph = stage.querySelector('img.ph.pos');
  const sizePoster = () => {
    if (!ph) return; const SW = stage.clientWidth || 390, SH = stage.clientHeight || 600, H = Math.max(0.02, (+o.h || 30) / 100);
    const fp = Math.max(Math.hypot(+o.w || 0, +o.d || 0) / 100, H * 0.9), rad = 0.5 * Math.hypot(fp, H);     // (a scan is rarely as narrow as its recorded size: at least about as wide as tall)
    const projH = H * Math.sin(1.28) + fp * Math.cos(1.28), px = Math.min(FILL * SH / projH, 0.94 * SW / fp), side = Math.min(2.2 * rad * px, 1.25 * Math.max(SW, SH));
    ph.style.setProperty('--pw', Math.round(side) + 'px');
  };
  if (ph) { sizePoster(); new ResizeObserver(sizePoster).observe(stage); }
  const close = () => { if (closed) return; closed = true; document.removeEventListener('keydown', key); if (orbit) orbit.dispose(); el.remove(); document.body.classList.remove('sh-open'); if (opener && opener.focus && document.contains(opener)) try { opener.focus({ preventScroll: true }); } catch {} };
  const key = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', key);
  el.querySelector('.v3-x').onclick = close; el.querySelector('.v3-x').focus();
  el.querySelector('.v3-r').onclick = () => orbit && orbit.reset();
  // no model (or one that won't open): the work's photo, as it was
  const fallback = msg => { wait.textContent = msg; bar.hidden = true; stage.querySelector('img.ph') && (stage.querySelector('img.ph').style.cssText = 'opacity:1'); el.querySelector('.v3-foot span').textContent = ''; el.querySelector('.v3-r').hidden = true; };
  if (!o.model) { fallback(T('This work has no 3D view yet.')); return { close }; }
  try {
    orbit = await mountOrbit(stage, { model: o.model, h: o.h, w: o.w, d: o.d, onProgress: p => { bar.classList.remove('ind'); bar.style.setProperty('--p', Math.max(0.08, p)); }, label: T('{title}, a 3D view you can turn with your finger', { title: o.title || T('Work') }) });
    if (closed) { orbit.dispose(); return { close }; }
    const ok = await orbit.ready;
    if (closed) return { close };
    if (!ok) { orbit.dispose(); orbit = null; fallback(T('The 3D view couldn’t open. Here is the photo.')); }
    else {
      if (ph) { const ps = orbit.posterSide(), cur = parseFloat(ph.style.getPropertyValue('--pw')) || ps; ph.style.setProperty('--ps', (ps / cur).toFixed(3)); }   // (it grows or shrinks to the model's own scale while it fades: no jump)
      requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.add('on')));
    }
  } catch (e) { console.warn('viewer3d', e); fallback(T('The 3D view couldn’t open. Here is the photo.')); }
  return { close };
}
