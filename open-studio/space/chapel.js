// The garden chapel (24.12, the owner: out of the hall, a small building of its own beside the entrance path, much more real; 25.12: half the Sistine inside).
// The model is studio/design/museum-sky/chapel-outside/chapel.py (Blender), its light baked for its place at 17:00 by export.py: every surface wears its own
// picture (frescoes, red-chalk plaster) with the light already in it, the small pieces carry it in their vertices, so here nothing is lit and nothing is computed.
// synth.js places it (spec.chapels: id, base, at) and draws its walk lines; this module only draws it.
//
// Memory (the budget: <= 460 MB): the outside's pictures are held only when the visitor is near it (within FAR_M, or on the garden side of the hall), the inside's
// only at its door or inside; both are let go HOLD_MS after the visitor has gone.
import { sharedKtx2 } from './texopt.js';

const HOLD_MS = 12000, FAR_M = 42, IN_M = 18;

export async function addChapel({ THREE, scene, spec, renderer, camera, bytes, mark }) {
  const list = [];
  for (const c of spec.chapels || []) { try { list.push(await build(THREE, scene, renderer, c, bytes, mark)); } catch (e) { console.warn('chapel', c.id, e); } }
  return {
    update(now) { for (const c of list) c.update(camera, now); },
    info: () => (list[0] ? list[0].info() : null),
    tint: on => { for (const c of list) c.tint(on); },      // (the proof: every picture of the chapel multiplied by magenta, so a pixel read tells its pixels from the hall's and the garden's)
  };
}

async function build(THREE, scene, renderer, C, bytes, mark) {
  const base = new URL((/^(\/|[a-z]+:)/i.test(C.base) ? '' : '../') + C.base.replace(/\/?$/, '/'), import.meta.url).href + 'garden/';
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const [gltf, man] = await Promise.all([new GLTFLoader().loadAsync(base + 'chapel.glb'), fetch(base + 'garden.json', { cache: 'no-cache' }).then(r => r.json())]);
  let ktx = null;
  try { const k = await sharedKtx2(renderer), w = k.workerConfig || {}; if (w.astcSupported || w.etc2Supported || w.etc1Supported || w.bptcSupported || w.dxtSupported || w.pvrtcSupported) ktx = k; } catch (e) { ktx = null; }
  const parts = { out: { group: new THREE.Group(), items: [], on: false, gen: 0, last: 0 }, in: { group: new THREE.Group(), items: [], on: false, gen: 0, last: 0 } };
  const FLAT = { ext_north: 0xcfc4ad, ext_south: 0xcfc4ad, ext_ends: 0xc4b9a3, ext_plain: 0xb5ab97 };
  let tinted = false;
  const found = []; gltf.scene.traverse(m => { if (m.isMesh) found.push(m); });
  for (const src of found) {
    const name = (man[src.name] || /^det_/.test(src.name)) ? src.name : src.parent.name, inside = /^(int_|det_int)/.test(name), P = parts[inside ? 'in' : 'out'], det = /^det_/.test(name);
    const mat = new THREE.MeshBasicMaterial({ toneMapped: false, side: inside || det ? THREE.DoubleSide : THREE.FrontSide, vertexColors: det, color: det ? 0xffffff : (FLAT[name] || 0x7a6248) });
    src.updateWorldMatrix(true, false); const m = new THREE.Mesh(src.geometry.applyMatrix4(src.matrixWorld), mat);
    m.name = 'chapel-' + name; m.userData.kind = 'chapel'; P.group.add(m); if (!det) P.items.push({ mesh: m, name, base: mat.color.clone(), tex: null });
  }
  for (const [k, P] of Object.entries(parts)) { P.group.name = 'chapel-' + C.id + '-' + k; P.group.position.set(C.at[0], 0, C.at[1]); P.group.visible = false; scene.add(P.group); }
  const stats = { ktx: 0, jpg: 0, failed: 0 }, aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  // its ground, as in the renders: a gravel forecourt up to the door and along the walls, and tufts of grass at the gravel's edge and the foot of the walls
  // (two draws, one small picture already used by the garden's path; no shadow to work out)
  { const g = parts.out.group, gravel = await new THREE.TextureLoader().loadAsync(new URL('../data/rooms/outside/ground/gravel.jpg', import.meta.url).href).catch(() => null);
    if (gravel) { gravel.wrapS = gravel.wrapT = THREE.RepeatWrapping; gravel.colorSpace = THREE.SRGBColorSpace; gravel.anisotropy = aniso; }
    const patch = (x0, x1, z0, z1) => { const q = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 1, 1), uv = q.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x1 - x0) / 1.6, uv.getY(i) * (z1 - z0) / 1.6); q.rotateX(-Math.PI / 2); q.translate((x0 + x1) / 2, 0.012, (z0 + z1) / 2); return q; };
    const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');
    const court = new THREE.Mesh(mergeGeometries([patch(7.0, 11.6, -3.0, 3.0), patch(11.6, 16.8, -12.0, 7.0), patch(-7.8, 7.0, -3.5, -2.55), patch(-7.8, 7.0, 2.55, 3.5), patch(-7.9, -7.0, -2.55, 2.55)]), new THREE.MeshBasicMaterial({ map: gravel, color: 0x8d877a, toneMapped: false }));
    if (gravel) court.material.color.setRGB(1.6, 1.45, 1.22);      // (the scan is dark: lifted to the pale warm gravel of the renders)
    court.name = 'chapel-court'; court.userData.kind = 'chapel'; g.add(court);
    const lawn = await new THREE.TextureLoader().loadAsync(new URL('../data/rooms/outside/ground/grass.jpg', import.meta.url).href).catch(() => null);
    if (lawn) { lawn.wrapS = lawn.wrapT = THREE.RepeatWrapping; lawn.colorSpace = THREE.SRGBColorSpace; lawn.anisotropy = aniso;
      const turf = new THREE.Mesh(mergeGeometries([patch(-14, 7.0, -12.0, -3.5), patch(7.0, 11.6, -12.0, -3.0), patch(7.0, 11.6, 3.0, 7.0), patch(16.8, 20, -12.0, 7.0), patch(-14, 7.0, 3.5, 7.0), patch(-14, -7.9, -3.5, 3.5)]), new THREE.MeshBasicMaterial({ map: lawn, color: 0x8f9166, toneMapped: false })); turf.name = 'chapel-lawn'; turf.userData.kind = 'chapel'; g.add(turf); }
    let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pos = [], col = [];
    const tuft = (x, z, h) => { for (let b = 0; b < 7; b++) { const a = R() * 6.283, lean = 0.3 + R() * 0.7, hh = h * (0.5 + R() * 0.8), x0 = x + (R() - 0.5) * 0.14, z0 = z + (R() - 0.5) * 0.14, sx = -Math.sin(a) * 0.012, sz = Math.cos(a) * 0.012, c = [[0.09, 0.15, 0.04], [0.14, 0.19, 0.05], [0.2, 0.2, 0.07]][b % 3];
      pos.push(x0 - sx, 0, z0 - sz, x0 + sx, 0, z0 + sz, x0 + Math.cos(a) * hh * lean, hh, z0 + Math.sin(a) * hh * lean); col.push(...c, ...c, c[0] * 1.8, c[1] * 1.7, c[2] * 1.5); } };
    for (let i = 0; i < 4200; i++) { if (i >= 520) { if (i % 7) tuft(-12 + R() * 23.2, -3.6 - R() * 8, 0.22); else tuft(16.9 + R() * 3, -11 + R() * 17, 0.22); continue; } const s = R() < 0.5 ? -1 : 1; if (i < 300) tuft(-8 + R() * 15.2, s * (3.45 + Math.abs(R() + R() - 1) * 0.9), 0.2); else if (i < 420) tuft(7.3 + R() * 8, s * (4.6 + R() * 0.8), 0.2); else tuft(-7.2 + R() * 14.4, s * (2.72 + R() * 0.12), 0.14); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const grass = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide })); grass.name = 'chapel-grass'; grass.userData.kind = 'chapel'; g.add(grass); }
  const sizeOf = t => (t.mipmaps && t.mipmaps.length ? t.mipmaps.reduce((s, m) => s + (m.data ? m.data.byteLength : 0), 0) : t.image ? t.image.width * t.image.height * 5.34 : 0);
  async function load(P) {
    P.on = true; const g = ++P.gen;
    for (const it of P.items) {
      let t = null;
      if (ktx) try { t = await ktx.loadAsync(base + it.name + '.ktx2'); stats.ktx++; } catch (e) { console.warn('chapel', it.name, e); }
      if (!t) try { t = await new THREE.TextureLoader().loadAsync(base + it.name + '.jpg'); t.flipY = false; stats.jpg++; } catch (e) { stats.failed++; continue; }
      if (g !== P.gen) { t.dispose(); return; }
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.userData.bytes = sizeOf(t);
      it.tex = t; it.mesh.material.map = t; it.mesh.material.color.set(tinted ? 0xff40ff : 0xffffff); it.mesh.material.needsUpdate = true; mark();
    }
  }
  function drop(P) { P.on = false; P.gen++; for (const it of P.items) if (it.tex) { it.mesh.material.map = null; it.mesh.material.color.copy(it.base); it.mesh.material.needsUpdate = true; it.tex.dispose(); it.tex = null; } }
  const [cx, cz] = C.at, held = () => Object.values(parts).reduce((s, P) => s + P.items.reduce((a, it) => a + (it.tex ? it.tex.userData.bytes : 0), 0), 0) / 1048576;
  let inside = false, asked = false;
  function update(cam, now) {
    const x = cam.position.x, z = cam.position.z, d = Math.hypot(x - cx, z - cz), door = Math.hypot(x - (cx + 7.1), z - cz);
    inside = Math.abs(x - (cx + 0.0)) < 6.7 && Math.abs(z - cz) < 2.2;
    const want = { out: d < FAR_M, in: inside || door < IN_M };
    for (const [k, P] of Object.entries(parts)) {
      // (the shapes are drawn from anywhere the garden side is seen; flat plaster until their pictures are held)
      const show = k === 'out' ? (d < 75 && !inside) || door < 4 : want.in;
      if (P.group.visible !== show) { P.group.visible = show; mark(); }
      if (want[k]) { P.last = now; if (!P.on) load(P); } else if (P.on && now - P.last > HOLD_MS) drop(P);
    }
    if (!asked) { asked = true; setTimeout(mark, HOLD_MS + 500); }
  }
  function tint(on) { tinted = !!on; for (const P of Object.values(parts)) for (const it of P.items) it.mesh.material.color.copy(on ? new THREE.Color(0xff40ff) : it.tex ? new THREE.Color(0xffffff) : it.base); mark(); }
  mark();
  return { update, tint, info: () => ({ at: C.at, visible: parts.in.group.visible, outside: parts.out.group.visible, inside, mb: +held().toFixed(1), ktx: !!ktx, loads: { ...stats }, held: { out: parts.out.on, in: parts.in.on } }) };
}
