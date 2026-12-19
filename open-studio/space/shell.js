// The museum shell's baked light (ROADMAP 9): one lightmap atlas for the hall's floor, roof underside, piers, stands and the houses' and wing's outer
// walls, baked in Blender from the SAME planes buildSky draws (design/museum-sky/blender/shell_bake.py -> data/museum/shell/). Sky light, bounce and
// contact shade; the floor's sun pools stay the painted ones. The day state only (hours DAY[0]..DAY[1]); at any other hour, with ?nolm, or when the
// files are missing or fail to load, the shell is drawn as before (nothing here may stop the museum opening).
//   const lm = await shellLightmap({ THREE, renderer, hour });   // null when there is none
//   lm.apply(mesh, surfaceName)   // after planeMesh: uv1 into the atlas, material.lightMap on it (before the first draw)
//   lm.info()                     // { on, size, meshes, mb } for inspect.lightmap()
const APP = new URL('../', import.meta.url);
const DAY = [9, 16.5];

export async function shellLightmap({ THREE, renderer, hour }) {
  const q = new URLSearchParams(location.search);
  if (q.has('nolm') || !(hour >= DAY[0] && hour <= DAY[1])) return null;
  try {
    const dir = new URL('data/museum/shell/', APP);
    const man = await Promise.race([fetch(new URL('shell-lm.json', dir)).then(r => (r.ok ? r.json() : null)), new Promise(r => setTimeout(() => r(null), 4000))]);
    if (!man || !man.rects || !man.file) return null;
    const tex = await new Promise(res => new THREE.TextureLoader().load(new URL(man.file + '.webp', dir).href, t => res(t), undefined, () => res(null)));
    if (!tex) return null;
    tex.colorSpace = THREE.NoColorSpace; tex.channel = 1; tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true;
    // (three's basic material adds lightMap * intensity / PI to the 1.0 ambient: a pi * scale intensity reads the stored value 1:1; the file keeps 0..scale2 as 0..1)
    const intensity = Math.PI * (man.scale2 || 2);
    let n = 0, on = true; const held = [];
    return {
      apply(mesh, name) {
        const r = man.rects[name], g = mesh.geometry, uv = g && g.attributes.uv1, m = mesh.material;
        if (!r || !uv || !m || Array.isArray(m)) return false;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, r[0] + uv.getX(i) * (r[2] - r[0]), r[1] + uv.getY(i) * (r[3] - r[1]));
        uv.needsUpdate = true; m.lightMap = tex; m.lightMapIntensity = intensity; m.needsUpdate = true; mesh.userData.lm = true; held.push(m); n++;
        return true;
      },
      set(v) { on = !!v; for (const m of held) { m.lightMap = on ? tex : null; m.needsUpdate = true; } },
      info: () => ({ on, size: man.size, hour: man.hour, strength: man.strength, meshes: n, mb: Math.round(man.size * man.size * 4 * 1.34 / 1048576 * 10) / 10 }),
    };
  } catch (e) { console.warn('shell lightmap: none', e); return null; }
}
