// The museum shell's baked light (ROADMAP 9): one lightmap atlas for the hall's floor, roof underside, piers, stands and the houses' and wing's outer
// walls, baked in Blender from the SAME planes buildSky draws (design/museum-sky/blender/shell_bake.py -> data/museum/shell/). Sky light, bounce and
// contact shade; the floor's sun pools stay the painted ones. Three bakes of the same atlas (lm-day, lm-golden, lm-night: same rects), blended ONCE at
// load by the visitor's hour into one texture (the hour is fixed for the visit: no extra draw, no extra sampler, nothing per frame). With ?nolm, or when
// the files are missing or fail to load, the shell is drawn as before (nothing here may stop the museum opening). A missing golden/night file falls back to day.
//   const lm = await shellLightmap({ THREE, renderer, hour });   // null when there is none
//   lm.apply(mesh, surfaceName, drawnSize)   // after planeMesh: uv1 into the atlas, material.lightMap on it (before the first draw)
//   lm.info()                     // { on, size, meshes, mb } for inspect.lightmap()
//   lm.upgrade(done)              // after the first frame: the sun's sharp picture (vision-bake 22.12)
// The sun (vision-bake, 22.12: the vision's renders p08/p10 have sharp discs of sun on the floor, the app had soft painted pools): a v2 manifest's soft bakes keep only the sky,
// the bounce and the contact shade (no direct sun anywhere), and the sun comes from its own picture, sun-<key>, baked in Blender at one hour of the sun (keys in man.sun), through the
// roof's real openings, past the piers, houses, stands, plinths, statues and the glass's mullions, for the hours before 15:30 (man.sun.until; after it synth.js paints the golden
// hour as before). The visitor's hour picks ONE key (two pools never blend into a ghost);
// it is added to the soft light at load: a 1024 copy at once (sun-<key>-lo, 8 px a metre on the floor), the sharp one (man.sun.hq px, 24 px a metre) once the first frame is on screen.
// synth.js leaves its painted pools out of the floor's picture when this is on (SUNBAKED), so the sun is never drawn twice.
// The houses by night (VISION-PLAN 1 (c), 22.12: p11, pale plaster lit warm from within): man.inside is a small atlas of its own (lm-inside-night, shell_bake.py LM_INSIDE=1) for the
// houses' inside walls, floors and ceilings, baked under a warm lamp in every ceiling, each kind held at a median of 1 (the painted rooms' exposure and synth.js's warm tone stay;
// what the bake adds is where the light falls: bright under the lamp, the corners and the floor's edges in shade). Laid on by night only, at the night's share (1.0 by day: none).
// The warm pool behind every work is in this bake too (23.12: a spot over each work hung on a house's wall; synth.js's painted pool, nightspot, stays out of a wall that takes it).
// On by default since 23.12 night (inside_night.cjs: the garden's clock held while it compares frames; re-baked on the D shell's houses); ?nolmInside: the painted rooms, as before.
const APP = new URL('../', import.meta.url);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// the weights of the three bakes by the hour (the same sun as outdoors.js envFor: elevation 52 sin over 6:30-17:30, dusk below it): night follows the sun below the horizon, golden follows the warm low sun of the afternoon
export function lmWeights(hour) {
  const h = hour, up = h >= 6.5 && h <= 17.5, elev = up ? 52 * Math.sin(Math.PI * (h - 6.5) / 11) : -16 - 10 * Math.cos(Math.PI * (((h - 17.5 + 24) % 24) / 13 * 2 - 1));
  const night = 1 - smooth(-5, 9, elev), warm = h >= 12 ? clamp(Math.exp(-(((elev - 3) / 9) ** 2)) * 1.25, 0, 1) : 0;
  return { day: (1 - night) * (1 - warm), golden: (1 - night) * warm, night };
}

// the one sun picture for an hour: the golden one when the low warm sun leads, else the nearest hour of the day's keys; none by night
export function sunKeyOf(sun, hour, w = lmWeights(hour)) {
  if (!sun || !sun.keys || !sun.keys.length || w.night > 0.995) return null;
  if (hour >= (sun.until || 15.5)) return null;      // (from 15:30 the golden hour is synth.js's painted low sun (p10, the owner's look): the bake's 9-degree sun read grey and latticed beside it, 22.12)
  const gold = sun.keys.find(k => k.mode === 'golden'), share = w.day + w.golden > 0 ? w.golden / (w.day + w.golden) : 0;
  if (gold && share >= 0.5) return gold;
  const day = sun.keys.filter(k => k.mode !== 'golden'); if (!day.length) return null;
  return day.reduce((a, k) => (Math.abs(k.hour - hour) < Math.abs(a.hour - hour) ? k : a));
}

export async function shellLightmap({ THREE, renderer, hour }) {
  const q = new URLSearchParams(location.search);
  if (q.has('nolm') || !(hour >= 0)) return null;
  try {
    const dir = new URL('data/museum/shell/', APP);
    const man = await Promise.race([fetch(new URL('shell-lm.json', dir)).then(r => (r.ok ? r.json() : null)), new Promise(r => setTimeout(() => r(null), 4000))]);
    if (!man || !man.rects || !man.file) return null;
    const w = lmWeights(hour), load = f => new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = new URL(f + '.webp', dir).href; });
    const key = man.soft ? sunKeyOf(man.sun, hour, w) : null, sunA = 1 - w.night;
    const IN = man.inside && man.inside.rects && !/[?&]nolmInside\b/.test(location.search) ? man.inside : null, inW = IN ? w.night : 0, inP = inW > 0.004 ? load(IN.file) : Promise.resolve(null);      // (the houses' inside by night: asked for with the rest)
    const want = ['day', 'golden', 'night'].filter(k => k === 'day' || w[k] > 0.004), ims = await Promise.all([...want.map(k => load('lm-' + k)), key ? load('sun-' + key.key + '-lo') : null]);
    if (!ims[0]) return null;
    let tex, soft = null;
    if (want.length === 1 && !key) tex = new THREE.Texture(ims[0]);
    else {                                                    // (lerp(lerp(day, golden, g'), night, n): each layer drawn over the last at its own share, in a canvas the size of the atlas)
      const c = document.createElement('canvas'); c.width = ims[0].width; c.height = ims[0].height; const x = c.getContext('2d'); x.drawImage(ims[0], 0, 0);
      const gi = want.indexOf('golden'), share = w.day + w.golden > 0 ? w.golden / (w.day + w.golden) : 0;
      if (gi > 0 && ims[gi] && share > 0) { x.globalAlpha = share; x.drawImage(ims[gi], 0, 0); }
      const ni = want.indexOf('night'); if (ni > 0 && ims[ni]) { x.globalAlpha = w.night; x.drawImage(ims[ni], 0, 0); }
      const sl = key && ims[want.length];
      if (sl) {                                               // (the soft light kept for the sharp sun after the first frame; the 1024 sun added now: 'lighter' adds the stored values, light adds to light)
        if (key && man.sun.hq) { soft = document.createElement('canvas'); soft.width = c.width; soft.height = c.height; soft.getContext('2d').drawImage(c, 0, 0); }
        x.globalAlpha = sunA; x.globalCompositeOperation = 'lighter'; x.drawImage(sl, 0, 0, c.width, c.height); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
      }
      tex = new THREE.CanvasTexture(c);
    }
    const dress = t => { t.needsUpdate = true; t.colorSpace = THREE.NoColorSpace; t.channel = 1; t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; return t; };
    dress(tex); let size = man.size, upgraded = false;
    // the houses' inside by night: one more small picture, mixed towards 1.0 (no change) by the night's share, held only by night
    let inTex = null;
    { const im = await inP; if (im) { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d');
      x.fillStyle = 'rgb(128,128,128)'; x.fillRect(0, 0, c.width, c.height); x.globalAlpha = inW; x.drawImage(im, 0, 0); inTex = dress(new THREE.CanvasTexture(c)); } }
    // (three's basic material adds lightMap * intensity / PI to the 1.0 ambient: a pi * scale intensity reads the stored value 1:1; the file keeps 0..scale2 as 0..1)
    const intensity = Math.PI * (man.scale2 || 2);
    // (a house's rooms follow the Desk: its inside rect is laid only on a surface of the size it was baked at, its plane's two sides within 6 % + 5 cm; else the room keeps its painted light)
    // (the size the surface is drawn at, from space.js; else its box, which a tilted ceiling, a turned house's floor and a wall's 3 cm pad all widen: 23.12, five of seventeen were refused so)
    const sizeOk = (mesh, sz, drawn) => { if (!sz) return false; const g = mesh.geometry; if (!drawn && !g.boundingBox) g.computeBoundingBox(); const d = drawn ? [...drawn].sort((a, b) => b - a) : g.boundingBox.getSize(new THREE.Vector3()).toArray().sort((a, b) => b - a), e = [...sz].sort((a, b) => b - a);
      return Math.abs(d[0] - e[0]) <= 0.06 * e[0] + 0.05 && Math.abs(d[1] - e[1]) <= 0.06 * e[1] + 0.05; };
    let n = 0, nIn = 0, on = true, flat = null; const laid = new Set(), held = [], heldIn = [], fg = new Set([...((man.groups || {}).skin || []), ...((man.groups || {}).stand || [])]);
    return {
      apply(mesh, name, drawn) {
        const r0 = man.rects[name], ri = !r0 && inTex && IN.rects[name] && sizeOk(mesh, IN.sizes && IN.sizes[name], drawn) ? IN.rects[name] : null, r = r0 || ri, g = mesh.geometry, uv = g && g.attributes.uv1, m = mesh.material;
        if (!r || !uv || !m || Array.isArray(m)) return false;
        if (ri) { for (let i = 0; i < uv.count; i++) uv.setXY(i, r[0] + uv.getX(i) * (r[2] - r[0]), r[1] + uv.getY(i) * (r[3] - r[1]));
          uv.needsUpdate = true; m.lightMap = inTex; m.lightMapIntensity = Math.PI * (IN.scale2 || 2); m.needsUpdate = true; mesh.userData.lm = 'inside'; heldIn.push(m); laid.add(name); nIn++; return true; }
        for (let i = 0; i < uv.count; i++) uv.setXY(i, r[0] + uv.getX(i) * (r[2] - r[0]), r[1] + uv.getY(i) * (r[3] - r[1]));
        // a skin or a stand face is a wall seen from both sides: the baked light is the OUTSIDE's (sky and bounce on the plaster), and in a pavilion built from a tour the inside is the tour's own wall,
        // painted in the tour's light, so the back face keeps the plain ambient (it read 10-28 % brighter than its tour with the lightmap on it, 21.12)
        if (fg.has(name) && m.side === THREE.DoubleSide) {
          const prev = m.onBeforeCompile, key = m.customProgramCacheKey;
          m.onBeforeCompile = (sh, rr) => { if (prev) prev.call(m, sh, rr); sh.fragmentShader = sh.fragmentShader.replace('reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;', 'reflectedLight.indirectDiffuse += gl_FrontFacing ? lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI : vec3( 1.0 );'); };
          m.customProgramCacheKey = () => (key ? key.call(m) : '') + 'lmf';
        }
        uv.needsUpdate = true; m.lightMap = tex; m.lightMapIntensity = intensity; m.needsUpdate = true; mesh.userData.lm = true; held.push(m); n++;
        return true;
      },
      set(v) { on = !!v; for (const m of held) { m.lightMap = on ? tex : null; m.needsUpdate = true; } for (const m of heldIn) { m.lightMap = on ? inTex : null; m.needsUpdate = true; } },
      // (off = a flat 1.0 picture in its place, not null: no shader is rebuilt, so on again is the very same frame; 23.12: null and back left the house floor without its
      //  reflection and 32 % of the room's pixels changed, which inside_night read as a frame never settling)
      inside: v => { if (v !== undefined) for (const m of heldIn) m.lightMap = v ? inTex : (flat = flat || dress(new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1))); return { on: !!(heldIn[0] && heldIn[0].lightMap === inTex), share: +inW.toFixed(3), meshes: nIn, size: inTex ? inTex.image.width : 0, missed: IN ? Object.keys(IN.rects).filter(k => !laid.has(k) && !man.rects[k]) : [] }; },      // (missed: a house surface the bake knows that is not laid: drawn at another size; a stand keeps the hall's map)
      // the sharp sun, once the first frame is on screen: the soft light drawn up to the sun's size (it is soft: nothing is lost) and the sun added, then swapped in for the
      // 1024 one (same atlas, same uv: only the picture changes; no shader is rebuilt). The canvas is let go once the GPU holds the picture.
      async upgrade(done) {
        if (upgraded || !soft || !key || !man.sun.hq) return false; upgraded = true;
        const im = await load('sun-' + key.key); if (!im) return false;
        const N = im.width, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
        x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(soft, 0, 0, N, N);
        x.globalAlpha = sunA; x.globalCompositeOperation = 'lighter'; x.drawImage(im, 0, 0);
        const t2 = dress(new THREE.CanvasTexture(c)); t2.onUpdate = () => { c.width = c.height = 1; t2.image = { width: N, height: N }; };      // (the GPU holds it: the 36 MB canvas is let go; the size stays for the memory count)
        try { renderer.initTexture(t2); } catch (e) { /* uploaded by the next frame */ }
        for (const m of held) if (m.lightMap === tex) m.lightMap = t2;
        tex.dispose(); tex = t2; soft = null; size = N; if (done) done();
        return true;
      },
      info: () => ({ on, size, sun: key ? key.key : null, hq: size > man.size, hour: man.hour, weights: lmWeights(hour), strength: man.strength, meshes: n, inside: nIn, mb: Math.round((size * size + (inTex ? inTex.image.width * inTex.image.height : 0)) * 4 * 1.34 / 1048576 * 10) / 10 }),
    };
  } catch (e) { console.warn('shell lightmap: none', e); return null; }
}
