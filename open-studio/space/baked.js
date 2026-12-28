// BAKED mode (tours reset, direction B "real light"): a room modelled and lit once in Blender (Cycles) and baked into its textures,
// shown here as a plain unlit glb, with the works hung on it as a separate layer. Loaded by space.js only when a spec has
// `bakedTemplate` (app.js makes that spec, behind `?baked`, for a virtual show whose room has a bake). Nothing else uses it.
//
// A template, data/spaces/templates/<name>/:
//   room.glb        the baked room (any mesh named art_* is the bake's own stand-in for a picture: it is left out)
//   stops.json      { room:{x0,x1,z0,z1,height}, eye, start:{pos,look}, bench?:{x:[a,b],z:[a,b]}, openings?:[...] }  (metres)
//   slots.json      { frames?:'baked' (the bake already has the frames: none are added), slots:[{ id, wall, centre:[x,y,z], normal:[x,y,z], max:[w,h] (metres), mask:'masks/<id>.png' }] }  in walking order
//   masks/*.png     a 64x64 light mask per slot: white where the baked light is brightest, laid over the slot's `max` rectangle
// A work takes the next slot in order: fitted inside the slot's max (w x h metres) in its real proportions, in a slim frame.
// It is lit by the slot's mask (multiplied into the picture, lo..1) and a soft wash on the wall around it.
//
// Moving: stop and look. Tap the floor to glide there, drag to look, tap a work to step up to it, tap it again to look closer
// (deep zoom: OpenSeadragon on the work's DZI when it has one (`work.dzi`), else its sharpest image, same lift-off and card).
// No joystick. Tested against studio/design/tours-reset/proof-b (the room, the way of moving) and proof-c (the deep zoom).
import { t as T } from '../i18n/i18n.js';      // (English is the key; Hebrew from i18n/he.js)

const OSD = 'https://cdnjs.cloudflare.com/ajax/libs/openseadragon/4.1.0/openseadragon.min.js';
const TEMPLATES = new URL('../data/spaces/templates/', import.meta.url);

// On for every visitor since 10.12 (the owner's word): a virtual show opens in a baked room when one takes the whole show.
// ?synth opens the drawn room instead; ?baked=<name> names one room (the vault only this way until it passes the critic).
export const BAKED_DEFAULT = ['white-cube', 'long-hall'];
export const bakedName = room => { if (/[?&]synth(?:=|&|#|$)/.test(location.search)) return null; const m = /[?&]baked(?:=([^&#]*))?/.exec(location.search); return m ? decodeURIComponent(m[1] || '') || room : (room || BAKED_DEFAULT[0]); };

// More works than a template has slots: the walls' own slots are re-spaced (never the door's wall), so a show is always whole.
// Closest a slot may sit to the next (m) and the least width a hung work may keep (m): below that the room is full.
const MIN_PITCH = 1.8, SLOT_FILL = 0.82;
export function fitSlots(slotsJson, doorWall, n) {
  const src = slotsJson.slots || [], have = src.length; if (n <= have) return src;
  const walls = []; src.forEach(s => { let w = walls.find(x => x.id === s.wall); if (!w) walls.push(w = { id: s.wall, list: [] }); w.list.push(s); });
  walls.forEach(w => { const l = w.list, u = new Array(3).fill(0); w.k = l.length;
    if (l.length > 1 && w.id !== doorWall) { const a = l[0].centre, b = l[l.length - 1].centre; w.pitch = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (l.length - 1); w.span = w.pitch * l.length; } });
  let extra = n - have;
  while (extra > 0) {                               // the wall that stays roomiest after one more slot takes it
    let best = null, bp = 0; for (const w of walls) { if (!w.span) continue; const p = w.span / (w.k + 1); if (p >= MIN_PITCH && p > bp) { bp = p; best = w; } }
    if (!best) return null; best.k++; extra--;
  }
  const out = [];
  for (const w of walls) {
    if (w.k === w.list.length) { out.push(...w.list); continue; }
    const f = w.list[0], l = w.list[w.list.length - 1], dir = [l.centre[0] - f.centre[0], l.centre[1] - f.centre[1], l.centre[2] - f.centre[2]], len = Math.hypot(...dir) || 1, d = dir.map(v => v / len);
    const pitch = w.span / w.k, start = len / (w.list.length - 1) * -0.5 + pitch * 0.5;       // the run's first edge, then half a pitch in
    for (let j = 0; j < w.k; j++) {
      const t = start + j * pitch, centre = [f.centre[0] + d[0] * t, f.centre[1], f.centre[2] + d[2] * t];
      const near = w.list.reduce((a, b) => (Math.hypot(b.centre[0] - centre[0], b.centre[2] - centre[2]) < Math.hypot(a.centre[0] - centre[0], a.centre[2] - centre[2]) ? b : a));
      const mw = Math.min(near.maxW || near.max[0], pitch * SLOT_FILL);
      out.push({ ...near, id: `${near.id}~${j}`, centre, maxW: mw, max: [mw, near.maxH || near.max[1]] });
    }
  }
  return out;
}

// the spec app.js hands to openSpace for a virtual show, or null when the flag is off or no baked room takes the whole show (n works).
// ?baked=<name> names the room; plain ?baked takes the show's own room, else the first template that has (or can make) a slot for every work.
// What a bake can't carry: a show made in the app (its artist hung it, and saw it, in the drawn room), its own places, wall text, plinths or standing
// walls, another paint than the bake's, a frame, an object. Such a show opens in the very room its artist saw (28.12: visitors got a bare baked room,
// a 391 x 260 painting at 200 x 133). `virtual.id` is the show's row in the database: only the house's own two demo shows have none.
const BAKED_PAINT = { 'white-cube': 'white', 'long-hall': 'bone' };
export const bakeCarries = (v, works = [], name = v.room) => !v.id && !Object.keys(v.placements || {}).length && !(v.plinths || []).length && (!v.paint || v.paint === BAKED_PAINT[name])
  && !works.some(w => w && (w.model || w.frame || w.placement));
export async function bakedSpec(virtual, works = 0, src = u => u) {
  const list = Array.isArray(works) ? works.filter(w => w && w.image) : null; let n = list ? list.length : works;
  n = Math.min(n, +(/[?&]bakedn=(\d+)/.exec(location.search) || [])[1] || n);      // (?bakedn=N: the first N works only, for a room check)
  // the artist's own room is never swapped for a bake (owner notes 74 and 80, 23.12: Nana's glass pavilion opened as a white cube, with none of
  // its walls or walking). Visitors get a bake only of the very room the show names; every other room is drawn (synth.js), as in the museum.
  const name1 = bakedName(virtual.room), asked = /[?&]baked=[^&#]/.test(location.search);      // (?baked=vault names one room)
  if (!name1 || !/^[\w-]+$/.test(name1) || !(asked || BAKED_DEFAULT.includes(name1))) return null;
  if (!asked && list && !bakeCarries(virtual, list, name1)) return null;
  const names = [name1];
  for (const name of names) {
    const [sj, st] = await Promise.all([`${name}/slots.json`, `${name}/stops.json`].map(u => fetch(new URL(u, TEMPLATES)).then(r => r.ok ? r.json() : null).catch(() => null)));
    if (!sj) continue; const slots = fitSlots(sj, st && st.door && st.door.wall, n); if (!slots) continue;
    // every work at its true size, or not here at all
    if (!asked && list) { const { sizeOf } = await import('./synth.js'), z = await Promise.all(list.slice(0, n).map(w => sizeOf(w, src))); if (z.some((s, i) => { const m = slots[i].max || [slots[i].maxW, slots[i].maxH]; return s.w > m[0] * 100 + 1 || s.h > m[1] * 100 + 1; })) return null; }
    return { bakedTemplate: name, title: virtual.title || T('Virtual exhibition'), source: T('A virtual room, baked in real light'), room: {}, views: [], works: n };
  }
  return null;
}

const CSS = `
.bk canvas{touch-action:none;outline:none}
.bk .bk-cap{position:absolute;left:50%;bottom:calc(22px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);width:max-content;max-width:calc(100% - 32px);box-sizing:border-box;padding:10px 18px 11px;border-radius:16px;background:rgba(24,20,16,.66);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);text-align:center;pointer-events:none;transition:opacity .5s;opacity:0;color:#fff}
.bk .sv-x{min-height:44px;min-width:44px;padding:0 16px}
.bk .sv-card{display:none}.bk:not(.walk) .sv-card{display:grid}.bk.walk .bk-cap{bottom:calc(146px + env(safe-area-inset-bottom,0px))}.bk:not(.walk) .bk-cap{bottom:calc(92px + env(safe-area-inset-bottom,0px))}
.bk .bk-cap.on{opacity:1}.bk .bk-cap b{display:block;font:600 17px/1.25 var(--sans,system-ui);letter-spacing:.01em}.bk .bk-cap span{display:block;font:13px/1.35 var(--sans,system-ui);opacity:.92;margin-top:2px}
.bk-z{--wall:#EFE9DD;--paper:#F6F1E7;--ink:#1B1A17;--muted:#5E594F;--line:#CFC7B6;--dot:#2F6B4F;--ease:cubic-bezier(.32,.72,0,1);position:absolute;inset:0;z-index:5;visibility:hidden;background:rgba(246,241,231,0);transition:background .5s var(--ease);color:var(--ink)}
.bk-z.on{visibility:visible}.bk-z.bg{background:var(--wall)}
.bk-z .osd{position:absolute !important;inset:0;width:100%;height:100%;opacity:0;transition:opacity .35s ease;touch-action:none}.bk-z .osd.live{opacity:1}.bk-z .osd .openseadragon-canvas{outline:0}
.bk-z .ghost{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform;box-shadow:0 2px 6px rgba(40,30,15,.25);background:#222;transition:box-shadow .7s var(--ease)}.bk-z.on.bg .ghost{box-shadow:0 18px 40px -14px rgba(40,30,15,.5)}
.bk-z .ghost img{display:block;width:100%;height:100%;object-fit:cover}
.bk-z .x{position:absolute;top:calc(10px + env(safe-area-inset-top,0px));right:12px;width:44px;height:44px;border-radius:50%;border:1px solid var(--line);background:color-mix(in srgb,var(--paper) 88%,transparent);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);display:grid;place-items:center;cursor:pointer;opacity:0;transition:opacity .3s .25s;color:var(--ink);padding:0}
.bk-z.ready .x{opacity:1}.bk-z .x svg{width:16px;height:16px}
.bk-z .card{position:absolute;left:12px;right:12px;bottom:calc(14px + env(safe-area-inset-bottom,0px));background:color-mix(in srgb,var(--paper) 94%,transparent);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid var(--line);padding:16px 18px 14px;display:grid;gap:2px;opacity:0;transform:translateY(14px);transition:opacity .4s .2s var(--ease),transform .5s .2s var(--ease),padding .35s var(--ease)}
.bk-z.ready .card{opacity:1;transform:none}
.bk-z .card h1{margin:0;font:400 28px/1.05 var(--serif,Fraunces,Georgia,serif);letter-spacing:-.01em}.bk-z .card .by{font:500 15px var(--sans,system-ui);margin-top:6px}
.bk-z .card .meta{font:11px/1.5 var(--mono,ui-monospace,monospace);letter-spacing:.06em;color:var(--muted);margin-top:8px}
.bk-z .card .hint{font:500 11px var(--mono,ui-monospace,monospace);letter-spacing:.1em;text-transform:uppercase;color:var(--dot);margin-top:10px;display:flex;align-items:center;gap:8px}.bk-z .card .hint::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--dot)}
.bk-z .card .more{display:grid;gap:2px;overflow:hidden;max-height:90px;transition:max-height .35s var(--ease),opacity .25s;opacity:1}
.bk-z.deep .card .more{max-height:0;opacity:0}
.bk-z.deep .card{padding-block:8px 9px;display:flex;align-items:baseline;gap:10px;flex-wrap:nowrap;background:color-mix(in srgb,var(--paper) 62%,transparent);border-color:transparent}
.bk-z.deep .card .by{display:none}.bk-z.deep .card h1{font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}.bk-z.deep .card .hint{margin-top:0;font-size:9.5px;letter-spacing:.03em;white-space:nowrap}
@media (prefers-reduced-motion:reduce){.bk-z,.bk-z *{transition-duration:.01s !important}}`;

// the view through the door: haze that ends in the colour of the ground it stands on, so there is no step where they meet
const outsideSky = THREE => { const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#cfdbe7'); g.addColorStop(.3, '#d6dde1'); g.addColorStop(.5, '#d4d1c7'); g.addColorStop(1, '#cdc8bb'); x.fillStyle = g; x.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
let osdLoading = null;
const loadOSD = () => window.OpenSeadragon ? Promise.resolve(window.OpenSeadragon) : (osdLoading ||= new Promise((res, rej) => {
  const s = document.createElement('script'); s.src = OSD; s.onload = () => res(window.OpenSeadragon); s.onerror = () => { osdLoading = null; rej(new Error('openseadragon')); }; document.head.append(s);
}));

export async function openBaked({ spec, works, src, onClose, onOpenWork }) {
  works = (works || []).map(w => (w && w.video && w.video.src && w.video.poster ? { ...w, image: w.video.poster } : w));      // (a film stands on its wall as its poster until it plays)
  const T_OPEN = performance.now();
  const THREE = await import('three');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { Reflector } = await import('three/addons/objects/Reflector.js');
  const { sizeOf } = await import('./synth.js');
  const opt = await (await import('./texopt.js')).texOpt;
  const base = new URL(`${spec.bakedTemplate}/`, TEMPLATES);
  const q = new URLSearchParams(location.search);
  const COARSE = matchMedia('(pointer: coarse)').matches;

  if (!document.getElementById('bk-css')) { const st = document.createElement('style'); st.id = 'bk-css'; st.textContent = CSS; document.head.append(st); }
  const root = document.createElement('div');
  root.className = 'sv bk walk'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', `${spec.title}, 3D space`);
  root.innerHTML = `<div class="sv-top"><button type="button" class="sv-x">← Exit</button><div class="sv-t"><b></b><span></span></div></div>
    <div class="sv-modes seg" role="group" aria-label="${T('Move by')}"><button type="button" data-mode="walk" aria-pressed="true">${T('Walk', null, 'mode')}</button><button type="button" data-mode="works" aria-pressed="false">${T('Works', null, 'mode')}</button></div>
    <div class="sv-joy" role="application" aria-label="${T('Walk: drag the knob to move')}"><i></i></div>
    <div class="sv-card"><div class="sv-nav"><button type="button" class="sv-prev" aria-label="${T('Previous')}">←</button><span class="sv-count"></span><button type="button" class="sv-next" aria-label="${T('Next')}">→</button></div></div>
    <div class="bk-cap" role="status"><b></b><span></span></div>
    <div class="bk-z" aria-hidden="true"><div class="osd"></div><div class="ghost" hidden><img alt=""></div>
      <button type="button" class="x" aria-label="${T('Close')}"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 3l10 10M13 3L3 13"/></svg></button>
      <div class="card"><h1></h1><div class="by"></div><div class="more"><div class="meta m1"></div><div class="meta m2"></div></div><div class="hint">${T('Pinch to look closer')}</div></div></div>
    <div class="sv-loading">${T('Lighting the room…')}</div>`;
  document.body.append(root);
  const $ = s => root.querySelector(s);
  $('.sv-t b').textContent = spec.title; $('.sv-t span').textContent = spec.source;
  const cap = $('.bk-cap'), t1 = cap.querySelector('b'), t2 = cap.querySelector('span');

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace;
  root.prepend(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xf4f7fa);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 200);
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const tex = await opt({ THREE, renderer, src });
  let dead = false, dirty = true;
  const stats = { roomTexPx: 0, workTexPx: 0 };

  // ---- the template
  const [stops, slotsJson, gltf] = await Promise.all([
    fetch(new URL('stops.json', base)).then(r => r.json()),
    fetch(new URL('slots.json', base)).then(r => r.json()),
    new GLTFLoader().loadAsync(new URL('room.glb', base).href),
  ]);
  const nWorks = Math.min((works || []).filter(w => w && w.image).length, +q.get('bakedn') || 1e9), slots = fitSlots(slotsJson, stops.door && stops.door.wall, nWorks) || slotsJson.slots || [];
  slots.forEach(s => { s.max ||= [s.maxW, s.maxH]; });                       // (the bake writes maxW/maxH)
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    if (/^art_/.test(o.name)) { o.visible = false; return; }                  // the bake's stand-in pictures: the works are a layer of their own
    if (o.name === 'backdrop' || o.name === 'ground') {                     // outside the door: one soft stone-and-haze gradient, no white ground meeting a blue strip
      const col = o.name === 'ground' ? new THREE.Color(0xcdc8bb) : null;
      o.material = new THREE.MeshBasicMaterial({ color: col || 0xffffff, map: col ? null : outsideSky(THREE), toneMapped: false, side: THREE.DoubleSide }); return;
    }
    if (stops.hide && stops.hide.includes(o.name)) { o.visible = false; return; }          // (a bake's fitting that hangs with no rail)
    const old = o.material, map = old.map || null;
    if (map) { map.anisotropy = aniso; map.colorSpace = THREE.SRGBColorSpace; const im = map.image; if (im) stats.roomTexPx += (im.width || 0) * (im.height || 0); }
    const gain = /^walls/.test(o.name) && stops.wallGain ? stops.wallGain : o.name === 'panels' ? 0.8 : 1;            // (an even wash leaves the walls bright: a little under, so each work's own pool shows)
    o.material = new THREE.MeshBasicMaterial({ map, color: map ? new THREE.Color(gain, gain, gain) : old.color, toneMapped: false, side: THREE.DoubleSide });
  });
  scene.add(gltf.scene);
  const EYE = stops.eye || 1.6;
  const R = stops.room && stops.room.x1 != null ? stops.room : stops.room && stops.room.w ? { x0: 0, x1: stops.room.w, z0: 0, z1: stops.room.d } : (() => { const b = new THREE.Box3().setFromObject(gltf.scene); return { x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z }; })();
  const CLEAR = 0.9, BENCH_CLEAR = 1.5, bounds = stops.bounds && stops.bounds.x1 != null ? { x0: stops.bounds.x0, x1: stops.bounds.x1, z0: stops.bounds.z0, z1: stops.bounds.z1 } : { x0: R.x0 + CLEAR, x1: R.x1 - CLEAR, z0: R.z0 + CLEAR, z1: R.z1 - CLEAR };

  // the floor, a little mirror under a soft, blurred veil (as proof B)
  const MW = COARSE ? 384 : 768;
  const floorMirror = new Reflector(new THREE.PlaneGeometry(R.x1 - R.x0, R.z1 - R.z0), {
    textureWidth: MW, textureHeight: MW, clipBias: 0.003, multisample: 0,
    shader: {
      name: 'SoftFloorMirror',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, opacity: { value: 0.03 }, texel: { value: new THREE.Vector2(1 / MW, 1 / MW) } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
        void main(){ vUv = textureMatrix * vec4(position, 1.0); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float opacity; uniform vec2 texel; varying vec4 vUv; varying vec3 vW;
        void main(){
          vec2 uv = vUv.xy / vUv.w; vec3 c = texture2D(tDiffuse, uv).rgb * 0.36;
          c += texture2D(tDiffuse, uv + vec2( 5.0, 0.0) * texel).rgb * 0.16 + texture2D(tDiffuse, uv + vec2(-5.0, 0.0) * texel).rgb * 0.16;
          c += texture2D(tDiffuse, uv + vec2(0.0, 10.0) * texel).rgb * 0.16 + texture2D(tDiffuse, uv + vec2(0.0,-10.0) * texel).rgb * 0.16;
          float g = pow(1.0 - clamp(normalize(cameraPosition - vW).y, 0.0, 1.0), 2.5);
          float a = clamp(opacity * (0.35 + 1.1 * g), 0.0, 0.6);
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  });
  floorMirror.material.transparent = true; floorMirror.material.depthWrite = false; floorMirror.renderOrder = 2;
  floorMirror.rotation.x = -Math.PI / 2; floorMirror.position.set((R.x0 + R.x1) / 2, 0.02, (R.z0 + R.z1) / 2);
  scene.add(floorMirror);

  // ---- the works, a layer on the slots
  const list = (works || []).filter(w => w && w.image).slice(0, +q.get('bakedn') || 1e9);
  const glow = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,246,228,1)'); g.addColorStop(.45, 'rgba(255,246,228,.45)'); g.addColorStop(1, 'rgba(255,246,228,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const poolTex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 58, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,247,230,.97)'); g.addColorStop(.4, 'rgba(255,247,230,.78)'); g.addColorStop(.72, 'rgba(255,247,230,.3)'); g.addColorStop(1, 'rgba(255,244,222,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const shade = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 24, 32, 32, 32);
    g.addColorStop(0, 'rgba(30,22,12,.30)'); g.addColorStop(1, 'rgba(30,22,12,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  // a film hangs as a picture does (film.js plays it on its panel); the module is read only when the show has one
  const PJ = list.some(w => w.video && w.video.src) ? await import('./film.js') : null;
  const films = PJ && PJ.films({ THREE, root, camera, src, mark: () => { dirty = true; }, reduce: matchMedia('(prefers-reduced-motion: reduce)').matches });
  const maskLoader = new THREE.TextureLoader(), loadMask = u => new Promise(res => maskLoader.load(u, t => { t.colorSpace = THREE.NoColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; res(t); }, undefined, () => res(null)));
  const frameCols = [0x4a3826, 0x2f2216, 0x1c140b, 0x2f2216];      // top, side, bottom, side: a slim moulding, lit from above
  const group = new THREE.Group(); scene.add(group);
  const pieces = [];                                               // { i, w, slot, mesh, size:{w,h cm}, centre, normal, stand }
  const hung = list.slice(0, slots.length);
  // the room is drawn as soon as it is loaded; each work comes onto its wall when its picture has arrived (worksReady: all of them)
  const worksReady = Promise.all(hung.map(async (w, i) => {
    const slot = slots[i], n = new THREE.Vector3(...slot.normal).normalize(), c = new THREE.Vector3(...slot.centre);
    const s = await sizeOf(w, src), k = Math.min(1, slot.max[0] * 100 / s.w, slot.max[1] * 100 / s.h), pw = s.w * k / 100, ph = s.h * k / 100;
    const film = PJ && PJ.videoOf(w) ? films.add({ video: w.video, title: w.title, centre: c, normal: n, r: Math.hypot(pw, ph) / 2 }) : null;
    const [map, mask] = await Promise.all([tex.load(src(w.image), true, 768), loadMask(new URL(slot.mask, base).href)]);
    if (dead) return;
    if (map) { map.anisotropy = aniso; const im = map.image; stats.workTexPx += map.isCompressedTexture ? (map.mipmaps?.[0]?.width || 0) * (map.mipmaps?.[0]?.height || 0) : ((im && im.width) || 0) * ((im && im.height) || 0); }
    const U = { uMask: { value: mask }, uMs: { value: new THREE.Vector2(pw / slot.max[0], ph / slot.max[1]) }, uLo: { value: 0.9 } };
    const mat = new THREE.MeshBasicMaterial({ map, color: map ? 0xffffff : 0xcccccc, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U, film ? film.U : {});
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform sampler2D uMask; uniform vec2 uMs; uniform float uLo;\n' + (film ? PJ.FILM_HEAD : '') + 'void main() {')
        .replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_MAP\n' + (film ? PJ.FILM_BODY('diffuseColor.rgb', 'vMapUv') : '') + ' diffuseColor.rgb *= mix(uLo, 1.0, texture2D(uMask, (vMapUv - 0.5) * uMs + 0.5).r);\n#endif');
    };
    if (film) mat.customProgramCacheKey = () => 'bk-film';
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), mat); pic.userData.piece = i; pic.renderOrder = 3;
    const g = new THREE.Group(); g.position.copy(c).addScaledVector(n, 0.012); g.rotation.y = Math.atan2(n.x, n.z); group.add(g); g.add(pic);
    // the wall around it: a soft shadow below and a wash of light (the slot's reach), behind the frame
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(pw * 1.1 + 0.04, ph * 1.1 + 0.04), new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    sh.position.set(0.012, -0.03, -0.006); sh.renderOrder = 1; g.add(sh);
    // this work's own light pool on the wall (the shells are baked with an even wash only, so a pool always follows its work): warm, soft, brightest above the work
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(pw * 2.5, 2.0), Math.max(ph * 2.2, 1.6) + 0.8), new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    if (stops.pools !== 'baked' && !film) {                       // and the pool that falls on the floor below it
      const fp = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(pw * 1.5, 1.6), 2.4), new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      fp.rotation.x = -Math.PI / 2; fp.rotation.z = Math.atan2(n.x, n.z); fp.position.set(c.x + n.x * 1.2, 0.035, c.z + n.z * 1.2); fp.renderOrder = 3; group.add(fp);
    }
    pool.position.set(0, ph * 0.22, -0.009); pool.renderOrder = 1; if (stops.pools !== 'baked') g.add(pool);       // (a shell still baked with its own pools, the vault until its re-bake: none drawn)
    if (film) { sh.visible = false; pool.visible = false; const G = PJ.filmGlow({ THREE, U: film.U, poster: map, w: pw, h: ph, y: c.y, z: 0 }), ux = Math.cos(g.rotation.y), uz = -Math.sin(g.rotation.y), end = s => Math.min(ux * s > 0.5 ? R.x1 - c.x : ux * s < -0.5 ? c.x - R.x0 : 99, uz * s > 0.5 ? R.z1 - c.z : uz * s < -0.5 ? c.z - R.z0 : 99); G.set(c.y, end(-1), end(1), R.height ? R.height - c.y : 99, c.y - 0.1); g.add(G.wall, G.floor); }      // (light on the wall, not a canvas: no body, no frame, no shadow, only the glow it throws)
    const fw = 0.018, fd = 0.028, bars = [[0, ph / 2 + fw / 2, pw + 2 * fw, fw], [pw / 2 + fw / 2, 0, fw, ph], [0, -ph / 2 - fw / 2, pw + 2 * fw, fw], [-pw / 2 - fw / 2, 0, fw, ph]];
    if (film) g.position.copy(c).addScaledVector(n, 0.006);
    else if (slotsJson.frames !== 'baked') bars.forEach(([x, y, w2, h2], j) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w2, h2, fd), new THREE.MeshBasicMaterial({ color: frameCols[j], toneMapped: false })); b.position.set(x, y, fd / 2 - 0.004); g.add(b); });
    const dist = Math.max(1.9, Math.min(3.1, Math.max(pw, ph) * 1.8));
    pieces[i] = { i, w, slot, film, pic, mat, map, U, group: g, size: { w: s.w * k, h: s.h * k }, typed: s.typed || null, aspect: s.w / s.h, centre: c, normal: n, dist, guessed: !!s.guessed, tint: mat.color }; dirty = true;
  })).then(() => { stats.pieces = pieces.filter(Boolean).length; dirty = true; });

  // ---- where we stand and where we look
  const pos = new THREE.Vector3(), glide = { on: false }; let yaw = 0, pitch = -0.04, focus = -1;
  const lookFrom = (from, to) => { const d = new THREE.Vector3().subVectors(to, from); return { yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) }; };
  const applyCamera = () => { camera.position.copy(pos); camera.rotation.order = 'YXZ'; camera.rotation.set(pitch, yaw, 0); };
  const resize = () => { const w = root.clientWidth || innerWidth, h = root.clientHeight || innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = camera.aspect < 1 ? 74 : 62; camera.updateProjectionMatrix(); dirty = true; };
  addEventListener('resize', resize); resize();
  { const s = stops.start || { pos: [(R.x0 + R.x1) / 2, EYE, R.z1 - 1], look: [(R.x0 + R.x1) / 2, 1.4, R.z0] }; pos.set(s.pos[0], EYE, s.pos[2]); const l = lookFrom(pos, new THREE.Vector3(...s.look)); yaw = l.yaw; pitch = l.pitch; }
  applyCamera();

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.18, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthTest: false, toneMapped: false }));
  ring.renderOrder = 9; scene.add(ring);

  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function glideTo(target, look, secs, then) {
    const from = pos.clone(), y0 = yaw, p0 = pitch; let y1 = y0, p1 = p0;
    if (look) { const l = lookFrom(target, look); y1 = y0 + Math.atan2(Math.sin(l.yaw - y0), Math.cos(l.yaw - y0)); p1 = l.pitch; }
    glide.on = true; glide.t0 = performance.now(); glide.d = secs * 1000; glide.then = then; dirty = true;
    glide.step = k => { const e = ease(k); pos.lerpVectors(from, target, e); yaw = y0 + (y1 - y0) * e; pitch = p0 + (p1 - p0) * e; };
  }
  function clampTarget(p) {
    p.x = Math.min(bounds.x1, Math.max(bounds.x0, p.x)); p.z = Math.min(bounds.z1, Math.max(bounds.z0, p.z)); p.y = EYE;
    const b = stops.bench; if (!b) return p;
    const bx0 = b.x[0] - BENCH_CLEAR, bx1 = b.x[1] + BENCH_CLEAR;
    if (p.x > bx0 && p.x < bx1 && p.z > b.z[0] - BENCH_CLEAR && p.z < b.z[1] + BENCH_CLEAR) { const left = bx0 >= bounds.x0, right = bx1 <= bounds.x1; p.x = left && (!right || p.x - bx0 < bx1 - p.x) ? bx0 : bx1; }
    return p;
  }
  // near the bench the view turns to the nearest work on a wall facing us, so the bench never fills the picture
  function facingAway(p) {
    const b = stops.bench; if (!b) return null;
    const dx = Math.max(b.x[0] - p.x, 0, p.x - b.x[1]), dz = Math.max(b.z[0] - p.z, 0, p.z - b.z[1]); if (Math.hypot(dx, dz) > 3.4) return null;
    let best = null, bd = 1e9;
    for (const s of slots) {
      const c = new THREE.Vector3(...s.centre), n = new THREE.Vector3(...s.normal), d = c.clone().sub(p); if (d.dot(n) > -0.3) continue;
      const a = Math.atan2(-d.x, -d.z), ang = Math.abs(Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw))), score = Math.hypot(d.x, d.z) + ang * 1.2;
      if (score < bd) { bd = score; best = c; }
    }
    return best ? new THREE.Vector3(best.x, 1.45, best.z) : new THREE.Vector3((R.x0 + R.x1) / 2, 1.4, (R.z0 + R.z1) / 2);
  }
  const caption = (a, b) => { t1.textContent = a || ''; t2.textContent = b || ''; cap.classList.toggle('on', !!a); };
  const dims = p => `${(p.typed ? [p.typed[1], p.typed[0]] : [Math.round(p.size.h), Math.round(p.size.w)]).join(' × ')} ${T('cm')}`;      // (height × width, as typed: one order everywhere)
  const byline = w => [w.artist && (w.artist.name || w.artist), w.year].filter(Boolean).join(', ');
  const standOf = p => clampTarget(p.centre.clone().addScaledVector(p.normal, p.dist));

  // a work close to its stop gets its sharpest copy; the one before it goes back to the small one (a phone holds one)
  let sharp = -1;
  async function sharpen(i) {
    if (sharp === i || !pieces[i] || !pieces[i].map) return;
    const prev = sharp; sharp = i;
    if (prev >= 0 && pieces[prev] && pieces[prev].big) { const p = pieces[prev]; p.mat.map = p.map; p.mat.needsUpdate = true; p.big.dispose(); p.big = null; }
    const p = pieces[i], t = await tex.load(src(p.w.image), true, 0);
    if (!t || dead || sharp !== i) { if (t) t.dispose(); return; }
    t.anisotropy = aniso; p.big = t; p.mat.map = t; p.mat.needsUpdate = true; dirty = true;
  }

  // ---- touch: tap = go / step up / look closer, drag = look, nothing else
  const pts = new Map(); let down = null, zoomOpen = false;
  const el = renderer.domElement;
  el.addEventListener('pointerdown', e => { if (zoomOpen) return; if (t1.textContent === spec.title) caption(''); el.setPointerCapture(e.pointerId); pts.set(e.pointerId, e); down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 }; glide.on = false; });
  el.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId) || !down) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y; down.moved = Math.max(down.moved, Math.hypot(dx, dy));
    const k = (camera.fov * Math.PI / 180) / (root.clientHeight || innerHeight), pr = pts.get(e.pointerId);
    yaw += (e.clientX - pr.clientX) * k; pitch += (e.clientY - pr.clientY) * k; pitch = Math.max(-1.0, Math.min(0.9, pitch));
    pts.set(e.pointerId, e); dirty = true; if (down.moved > 6) caption('');
  });
  const rc = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function goWork(i) {
    const p = pieces[i]; if (!p) return;
    focus = i; sharpen(i); glideTo(standOf(p), new THREE.Vector3(p.centre.x, Math.min(p.centre.y, 1.45), p.centre.z), 1.6);
    caption(p.w.title, [byline(p.w), dims(p), p.film ? PJ.lengthText(p.w.video.seconds) : '', !p.film ? 'tap again to look closer' : p.w.video.sound ? T('tap again for its sound') : ''].filter(Boolean).join(' · '));
  }
  function tap(cx, cy) {
    const r = el.getBoundingClientRect(); ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); rc.setFromCamera(ndc, camera);
    const hit = rc.intersectObjects(pieces.filter(Boolean).map(p => p.pic), false)[0];
    if (hit) {
      const i = hit.object.userData.piece, p = pieces[i], tgt = standOf(p);
      if (p.film && focus === i && pos.distanceTo(tgt) < 0.7) { films.tap(p.film, !films.soundOn(p.film)); return; }      // (a film: a second tap is its sound, on and off)
      if (focus === i && pos.distanceTo(tgt) < 0.7) { openZoom(i); return; }           // already stood before it: look closer
      goWork(i); return;
    }
    const dir = rc.ray.direction; if (dir.y >= -0.01) return;
    const k = -rc.ray.origin.y / dir.y, tgt = clampTarget(rc.ray.origin.clone().addScaledVector(dir, k)), dist = tgt.distanceTo(pos);
    focus = -1; ring.position.set(tgt.x, 0.02, tgt.z); ring.userData.t0 = performance.now();
    glideTo(tgt, facingAway(tgt), Math.max(.8, Math.min(2.6, dist * .42))); caption('');
  }
  function up(e) { if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId); if (down && down.moved < 7 && performance.now() - down.t < 450) tap(e.clientX, e.clientY); down = null; }
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);

  // ---- Walk / Works and the joystick, the drawn rooms' own controls (space.js): up and down walk, left and right step sideways
  const joy = { x: 0, y: 0 }, pad = $('.sv-joy'), knob = pad.querySelector('i'), WALK = 1.6;
  let joyId = null, at = -1, walked = 0;
  const joyMove = e => { const r = pad.getBoundingClientRect(), rad = r.width / 2; let x = (e.clientX - r.left - rad) / rad, y = (e.clientY - r.top - rad) / rad; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } joy.x = x; joy.y = y; knob.style.transform = `translate(${x * rad * 0.6}px, ${y * rad * 0.6}px)`; };
  pad.addEventListener('pointerdown', e => { joyId = e.pointerId; pad.setPointerCapture(e.pointerId); glide.on = false; focus = -1; walked = performance.now(); caption(''); joyMove(e); });
  pad.addEventListener('pointermove', e => { if (e.pointerId === joyId) joyMove(e); });
  const joyEnd = e => { if (e.pointerId !== joyId) return; joyId = null; joy.x = joy.y = 0; knob.style.transform = ''; };
  pad.addEventListener('pointerup', joyEnd); pad.addEventListener('pointercancel', joyEnd);
  function stepJoy(now) {
    const dt = Math.min(0.1, (now - walked) / 1000); walked = now;
    if (Math.abs(joy.x) < 0.05 && Math.abs(joy.y) < 0.05) return;
    const s = Math.sin(yaw), c = Math.cos(yaw), f = -joy.y * WALK * dt, side = joy.x * WALK * dt;
    pos.copy(clampTarget(new THREE.Vector3(pos.x - s * f + c * side, EYE, pos.z - c * f - s * side))); dirty = true;
  }
  const hungAt = () => pieces.map((p, i) => (p ? i : -1)).filter(i => i >= 0);
  function show(step) {
    const l = hungAt(); if (!l.length) return; at = (at + step + l.length) % l.length;
    $('.sv-count').textContent = `${at + 1} / ${l.length}`; goWork(l[at]);
  }
  const setMode = m => { root.classList.toggle('walk', m === 'walk'); root.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', x.dataset.mode === m)); };
  root.querySelectorAll('[data-mode]').forEach(x => x.onclick = () => { setMode(x.dataset.mode); if (x.dataset.mode === 'works') { at = -1; show(1); } else { focus = -1; caption(''); } });
  $('.sv-prev').onclick = () => show(-1); $('.sv-next').onclick = () => show(1);

  // ---- deep zoom (proof C): the painting lifts off the wall and becomes the viewer's picture
  const Z = $('.bk-z'), osdEl = Z.querySelector('.osd'), ghost = Z.querySelector('.ghost'), gimg = ghost.querySelector('img'), card = Z.querySelector('.card'), hint = card.querySelector('.hint');
  const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches, MARGIN = { top: 64, bottom: 170, left: 18, right: 18 };
  let zv = null, zi = -1, touched = false, dragging = false, ghostDone = false, revealed = false, zbusy = false, mmPerPx = 0;
  const frameRect = a => { const W = root.clientWidth, H = root.clientHeight, aw = W - MARGIN.left - MARGIN.right, ah = H - MARGIN.top - MARGIN.bottom, w = Math.min(aw, ah * a), h = w / a; return { x: (W - w) / 2, y: MARGIN.top + (ah - h) / 2, w, h }; };
  const onWall = p => {                           // the picture's rectangle on screen now (relative to the viewer)
    camera.updateMatrixWorld(); const r = el.getBoundingClientRect(), W = root.clientWidth, H = root.clientHeight; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const pw = p.size.w / 100, ph = p.size.h / 100;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = new THREE.Vector3(sx * pw / 2, sy * ph / 2, 0).applyMatrix4(p.group.matrixWorld).project(camera); const X = (v.x + 1) / 2 * W, Y = (1 - v.y) / 2 * H; x0 = Math.min(x0, X); y0 = Math.min(y0, Y); x1 = Math.max(x1, X); y1 = Math.max(y1, Y); }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, r };
  };
  const ghostTo = (rect, scaleW, secs) => { ghost.style.transition = reduce ? 'none' : `transform ${secs}s cubic-bezier(.32,.72,0,1)`; ghost.style.transform = `translate(${rect.x}px,${rect.y}px) scale(${scaleW})`; };
  function reveal() { if (!zoomOpen || revealed || !ghostDone) return; revealed = true; osdEl.classList.add('live'); setTimeout(() => { ghost.hidden = true; }, 650); }
  function onZoom() {
    if (!zv || !zv.viewport || !zv.world.getItemCount()) return;
    const A = pieces[zi].aspect, fit = frameRect(A).w / zv.world.getItemAt(0).getContentSize().x, z = zv.viewport.viewportToImageZoom(zv.viewport.getZoom(true));
    window.__imgZoom = z;
    if (z < 1.15 * fit && !dragging) touched = false;
    Z.classList.toggle('deep', touched || z > 1.15 * fit);
    if (z < fit * 1.4) hint.textContent = T('Pinch to look closer'); else { const mm = mmPerPx / z; hint.textContent = T('1 px = {mm} mm of paint', { mm: mm < 0.1 ? mm.toFixed(3) : mm.toFixed(2) }); }
  }
  async function openZoom(i) {
    if (zoomOpen || zbusy) return; const p = pieces[i]; zbusy = true; zi = i;
    const w = p.w, b = onWall(p), fr = frameRect(p.aspect);
    card.querySelector('h1').textContent = w.title || ''; card.querySelector('.by').textContent = byline(w);
    Z.querySelector('.m1').textContent = [w.medium || w.materials, dims(p)].filter(Boolean).join(' · ');
    Z.querySelector('.m2').textContent = w.dzi ? T('Deep zoom image') : T('Full-resolution image');
    hint.textContent = T('Pinch to look closer'); touched = false; revealed = false; ghostDone = false;
    gimg.src = src(w.image); ghost.hidden = false; ghost.style.width = b.w + 'px'; ghost.style.height = b.h + 'px'; ghost.style.transition = 'none'; ghost.style.transform = `translate(${b.x}px,${b.y}px) scale(1)`;
    osdEl.classList.remove('live'); Z.classList.add('on'); Z.setAttribute('aria-hidden', 'false'); zoomOpen = true; p.pic.visible = false; dirty = true;
    void ghost.offsetWidth; Z.classList.add('bg'); ghostTo(fr, fr.w / b.w, .7);
    setTimeout(() => { ghostDone = true; Z.classList.add('ready'); zbusy = false; reveal(); }, reduce ? 20 : 720);
    try {
      const OpenSeadragon = await loadOSD(); if (!zoomOpen || zi !== i) return;
      const ts = w.dzi ? src(w.dzi) : { type: 'image', url: src(w.full || w.image), buildPyramid: false };
      zv = OpenSeadragon({ element: osdEl, prefixUrl: '', tileSources: ts, showNavigationControl: false, showNavigator: false, showRotationControl: false, animationTime: 1.1, springStiffness: 8,
        maxZoomPixelRatio: 1, minZoomImageRatio: .9, visibilityRatio: .6, constrainDuringPan: true, immediateRender: false, imageLoaderLimit: 6, crossOriginPolicy: false, homeFillsViewer: false,
        gestureSettingsTouch: { pinchToZoom: true, flickEnabled: true, clickToZoom: false, dblClickToZoom: true }, gestureSettingsMouse: { clickToZoom: false, dblClickToZoom: true } });
      zv.addHandler('open', () => { mmPerPx = p.size.h * 10 / zv.world.getItemAt(0).getContentSize().y; zv.viewport.setMargins(MARGIN); zv.viewport.goHome(true); window.__zoomPx = zv.world.getItemAt(0).getContentSize().x; });
      osdEl.addEventListener('pointerdown', () => { touched = true; dragging = true; Z.classList.add('deep'); }); addEventListener('pointerup', () => { dragging = false; });
      ['zoom', 'animation', 'animation-finish'].forEach(ev => zv.addHandler(ev, onZoom));
      zv.addHandler('tile-drawn', function once() { zv.removeHandler('tile-drawn', once); window.__tileDrawn = true; reveal(); });
    } catch (e) { console.warn('baked: deep zoom viewer', e); ghostDone = true; revealed = true; }
  }
  function closeZoom() {
    if (!zoomOpen || zbusy) return; zbusy = true; const p = pieces[zi], b = onWall(p), fr = frameRect(p.aspect);
    if (zv && zv.viewport) { zv.viewport.goHome(true); zv.forceRedraw(); }
    touched = false; Z.classList.remove('ready', 'deep');
    ghost.hidden = false; ghost.style.width = b.w + 'px'; ghost.style.height = b.h + 'px'; ghost.style.transition = 'none'; ghost.style.transform = `translate(${fr.x}px,${fr.y}px) scale(${fr.w / b.w})`; void ghost.offsetWidth;
    osdEl.classList.remove('live'); Z.classList.remove('bg'); ghostTo(b, 1, .6);
    setTimeout(() => { Z.classList.remove('on'); Z.setAttribute('aria-hidden', 'true'); ghost.hidden = true; p.pic.visible = true; zoomOpen = false; zbusy = false; revealed = false; if (zv) { try { zv.destroy(); } catch (e) { /* gone */ } zv = null; osdEl.replaceChildren(); } dirty = true; }, reduce ? 20 : 620);
  }
  Z.querySelector('.x').addEventListener('click', closeZoom);
  const onKey = e => { if (e.key === 'Escape') { if (zoomOpen) closeZoom(); else close(); } };
  addEventListener('keydown', onKey);
  if (!COARSE && 'requestIdleCallback' in window) requestIdleCallback(() => loadOSD().catch(() => {}), { timeout: 3000 });

  // ---- the loop (draws only while something moves; the floor's mirror is part of the frame)
  caption(spec.title, T('Tap the floor to walk · drag to look · tap a work'));
  const dbg = q.has('debug') ? Object.assign(document.createElement('div'), { className: 'dbg' }) : null; if (dbg) { dbg.style.cssText = 'position:absolute;top:104px;left:10px;font:11px monospace;color:#fff;background:rgba(0,0,0,.5);padding:3px 6px;border-radius:4px;pointer-events:none'; root.append(dbg); }
  const frames = { n: 0, ms: 0, last: 0, first: 0 };
  renderer.setAnimationLoop(now => {
    if (joyId != null) stepJoy(now);
    if (glide.on) { const k = Math.min(1, (now - glide.t0) / glide.d); glide.step(k); dirty = true; if (k >= 1) { glide.on = false; if (glide.then) glide.then(); } }
    let ringOn = false; if (ring.userData.t0) { const a = (now - ring.userData.t0) / 900; ring.material.opacity = a < 1 ? 0.85 * (1 - a) : 0; ring.scale.setScalar(1 + a * .8); ringOn = a < 1; if (!ringOn) ring.userData.t0 = 0; }
    if (films) films.tick(now);
    if (!dirty && !ringOn) return; dirty = false;
    const t0 = performance.now(); applyCamera(); renderer.render(scene, camera); const dt = performance.now() - t0; if (!frames.first) frames.first = performance.now() - T_OPEN; frames.n++; frames.ms += dt; frames.last = dt;
    if (dbg) { const i = renderer.info; dbg.textContent = `${frames.last.toFixed(1)} ms · ${i.render.calls} draws · ${i.memory.textures} tex`; }
  });
  root.querySelector('.sv-loading').remove();

  function stop() {
    dead = true; if (films) films.stop(); renderer.setAnimationLoop(null); removeEventListener('resize', resize); removeEventListener('keydown', onKey);
    if (zv) { try { zv.destroy(); } catch (e) { /* gone */ } }
    scene.traverse(o => { if (o.geometry) o.geometry.dispose(); const ms = o.material ? [].concat(o.material) : []; ms.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); });
    // (as in space.js: dispose() alone keeps the graphics context and every picture in it)
    floorMirror.dispose(); renderer.domElement.addEventListener('webglcontextlost', e => e.stopImmediatePropagation(), { capture: true });
    renderer.dispose(); renderer.forceContextLoss(); root.remove(); if (window.__baked === hooks) window.__baked = null;
  }
  const close = () => { stop(); onClose && onClose(); };
  $('.sv-x').onclick = close;

  // test hooks (shots, the checks): where we are, where things are on screen, the same taps a finger makes
  const hooks = {
    pos, stats, pieces, slots, offered: list.length, worksReady, frames, renderer, camera, scene, floorMirror,
    state: () => ({ pos: pos.toArray(), yaw, pitch, focus, zoomOpen, gliding: glide.on }),
    goto(x, z, lx, ly, lz) { pos.set(x, EYE, z); const l = lookFrom(pos, new THREE.Vector3(lx, ly, lz)); yaw = l.yaw; pitch = l.pitch; glide.on = false; dirty = true; },
    project(x, y, z) { camera.updateMatrixWorld(); const v = new THREE.Vector3(x, y, z).project(camera), r = el.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; },
    screenOf: i => { const p = pieces[i], b = onWall(p); return { x: b.x + b.r.left, y: b.y + b.r.top, w: b.w, h: b.h }; },
    ppm(i) { const p = pieces[i], H = renderer.domElement.height, dz = Math.max(.05, p.centre.distanceTo(pos)); return H / (2 * Math.tan(camera.fov * Math.PI / 360)) / dz; },
    maskLo(i, v) { pieces[i].U.uLo.value = v; dirty = true; },       // (1: the mask has no effect; 0: the picture is the mask)
    openZoom, closeZoom, sharpen, films: () => (films ? films.info() : null), viewer: () => zv,
    frame: () => { dirty = true; },
    // each offered work as drawn now, in the shape space.js's inspect.works() gives (health.cjs reads both): one that has
    // no wall (or whose picture has not come) is listed with visible false / image [0, 0], so it is counted, not skipped
    works: () => list.map((w, i) => { const p = pieces[i], t = p && p.map, im = t && (t.isCompressedTexture ? (t.mipmaps && t.mipmaps[0]) : t.image); let vis = !!p; for (let o = p && p.pic; o; o = o.parent) vis = vis && o.visible;
      return { title: w.title, cm: p ? [p.size.w, p.size.h] : null, image: [im && im.width || 0, im && im.height || 0], visible: vis, inScene: !!p && !!p.group.parent }; }),
  };
  window.__baked = hooks;
  return { close: stop, inspect: { baked: hooks, works: hooks.works } };
}
