// The museum shell's baked light (ROADMAP 9): one lightmap atlas for the hall's floor, roof underside, piers, stands and the houses' and wing's outer
// walls, baked in Blender from the SAME planes buildSky draws (design/museum-sky/blender/shell_bake.py -> data/museum/shell/). Sky light, bounce and
// contact shade; the floor's sun pools stay the painted ones. Three bakes of the same atlas (lm-day, lm-golden, lm-night: same rects), blended ONCE at
// load by the visitor's hour into one texture (the hour is fixed for the visit: no extra draw, no extra sampler, nothing per frame). With ?nolm, or when
// the files are missing or fail to load, the shell is drawn as before (nothing here may stop the museum opening). A missing golden/night file falls back to day.
//   const lm = await shellLightmap({ THREE, renderer, hour });   // null when there is none
//   lm.apply(mesh, surfaceName)   // after planeMesh: uv1 into the atlas, material.lightMap on it (before the first draw)
//   lm.info()                     // { on, size, meshes, mb } for inspect.lightmap()
const APP = new URL('../', import.meta.url);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// the weights of the three bakes by the hour (the same sun as outdoors.js envFor: elevation 52 sin over 6:30-17:30, dusk below it): night follows the sun below the horizon, golden follows the warm low sun of the afternoon
export function lmWeights(hour) {
  const h = hour, up = h >= 6.5 && h <= 17.5, elev = up ? 52 * Math.sin(Math.PI * (h - 6.5) / 11) : -16 - 10 * Math.cos(Math.PI * (((h - 17.5 + 24) % 24) / 13 * 2 - 1));
  const night = 1 - smooth(-5, 9, elev), warm = h >= 12 ? clamp(Math.exp(-(((elev - 3) / 9) ** 2)) * 1.25, 0, 1) : 0;
  return { day: (1 - night) * (1 - warm), golden: (1 - night) * warm, night };
}

export async function shellLightmap({ THREE, renderer, hour }) {
  const q = new URLSearchParams(location.search);
  if (q.has('nolm') || !(hour >= 0)) return null;
  try {
    const dir = new URL('data/museum/shell/', APP);
    const man = await Promise.race([fetch(new URL('shell-lm.json', dir)).then(r => (r.ok ? r.json() : null)), new Promise(r => setTimeout(() => r(null), 4000))]);
    if (!man || !man.rects || !man.file) return null;
    const w = lmWeights(hour), load = f => new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = new URL(f + '.webp', dir).href; });
    const want = ['day', 'golden', 'night'].filter(k => k === 'day' || w[k] > 0.004), ims = await Promise.all(want.map(k => load('lm-' + k)));
    if (!ims[0]) return null;
    let tex;
    if (want.length === 1) tex = new THREE.Texture(ims[0]);
    else {                                                    // (lerp(lerp(day, golden, g'), night, n): each layer drawn over the last at its own share, in a canvas the size of the atlas)
      const c = document.createElement('canvas'); c.width = ims[0].width; c.height = ims[0].height; const x = c.getContext('2d'); x.drawImage(ims[0], 0, 0);
      const gi = want.indexOf('golden'), share = w.day + w.golden > 0 ? w.golden / (w.day + w.golden) : 0;
      if (gi > 0 && ims[gi] && share > 0) { x.globalAlpha = share; x.drawImage(ims[gi], 0, 0); }
      const ni = want.indexOf('night'); if (ni > 0 && ims[ni]) { x.globalAlpha = w.night; x.drawImage(ims[ni], 0, 0); }
      tex = new THREE.CanvasTexture(c);
    }
    tex.needsUpdate = true;
    tex.colorSpace = THREE.NoColorSpace; tex.channel = 1; tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true;
    // (three's basic material adds lightMap * intensity / PI to the 1.0 ambient: a pi * scale intensity reads the stored value 1:1; the file keeps 0..scale2 as 0..1)
    const intensity = Math.PI * (man.scale2 || 2);
    let n = 0, on = true; const held = [], fg = new Set([...((man.groups || {}).skin || []), ...((man.groups || {}).stand || [])]);
    return {
      apply(mesh, name) {
        const r = man.rects[name], g = mesh.geometry, uv = g && g.attributes.uv1, m = mesh.material;
        if (!r || !uv || !m || Array.isArray(m)) return false;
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
      set(v) { on = !!v; for (const m of held) { m.lightMap = on ? tex : null; m.needsUpdate = true; } },
      info: () => ({ on, size: man.size, hour: man.hour, weights: lmWeights(hour), strength: man.strength, meshes: n, mb: Math.round(man.size * man.size * 4 * 1.34 / 1048576 * 10) / 10 }),
    };
  } catch (e) { console.warn('shell lightmap: none', e); return null; }
}
