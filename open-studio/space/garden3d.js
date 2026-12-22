// The planted bed right beyond the glass (M11): real 3D plants (Poly Haven, CC0: anthurium, calathea, fern, a shrub, and pachira as the
// court's small trees) in place of the drawn cards near the glass; the cards stay only as the far background (tropics.js leaves this band
// to us when o.garden3d is set). Each species' file (data/rooms/outside/plants/*.glb, made by design/museum-sky/garden-1222/build_plants.mjs)
// holds two variants, meshopt-compressed, OPAQUE leaves (every leaf is modelled to its own outline: no alpha test, no dark halo, nothing
// to sort), their UVs already in one shared atlas (atlas.ktx2, 2048x1024, mipmaps). All plants of one side of the hall are baked into ONE
// mesh (at most four draws for the whole bed; a side out of view is culled), drawn with the garden's own flat-lit, hazy, wind-swayed material (tropics.js hazy()), so the
// plants sway with the same slow breeze and darken by the same hour as the rest of the garden. Loaded after the first frame.
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

// species: file, scale range (the files are real houseplant sizes; a garden's specimens grow larger), band from the glass (m), the
// spacing between two plants (m, before scale; big garden specimens: an outdoor calathea or anthurium grows to 1.5-2 m), how many on a phone / a computer, the sway at the tip (metres in the file's units)
const SPECIES = {
  calathea: { file: 'calathea_orbifolia.glb', s: [3.4, 4.6], d: [4.5, 8.5], gap: 0.5, n: [46, 70], sway: 0.05 },
  anthurium: { file: 'anthurium.glb', s: [3.2, 4.4], d: [4.6, 9.5], gap: 0.55, n: [46, 70], sway: 0.05 },
  fern: { file: 'fern_02.glb', s: [3.4, 4.8], d: [4.5, 11.5], gap: 0.5, n: [64, 100], sway: 0.06 },
  shrub: { file: 'shrub_03.glb', s: [3.4, 4.4], d: [6.5, 11.5], gap: 0.4, n: [36, 56], sway: 0.04 },
  pachira: { file: 'pachira_aquatica.glb', s: [2.2, 3.0], d: [8.0, 11.5], gap: 0.9, n: [12, 18], sway: 0.05 },
};

export async function addGarden3d({ THREE, scene, renderer, hazy, tint, phone, mark, P }) {
  const t0 = performance.now(), { dist, Hs, clearPath, pondQ, sight, HX, HZ, ent } = P;
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), ktx2 = await (await import('./texopt.js')).sharedKtx2(renderer);
  const base = new URL('../data/rooms/outside/plants/', import.meta.url).href;
  const [atlas, ...files] = await Promise.all([ktx2.loadAsync(base + 'atlas.ktx2'), ...Object.entries(SPECIES).map(([k, S]) => loader.loadAsync(base + S.file).then(g => [k, g], e => (console.warn('garden3d', k, e), [k, null])))]);

  // --- where: a bed all round the glass, beyond the 4.2 m terrace; drifts of one species (a slow noise picks the species, as a planted
  // bed is planted), kept off the entrance path, the pond's edge and the sight line to it; tall plants at the back of the bed
  const r = rng(1222), placed = [], lists = {};
  const free = (x, z, gap) => !placed.some(q => (q[0] - x) ** 2 + (q[1] - z) ** 2 < (gap + q[2]) ** 2);
  const drift = (x, z) => { const a = Math.sin(x * 0.21 + 1.7) * Math.cos(z * 0.17 - 0.4) + Math.sin((x + z) * 0.093) * 0.7; return a; };
  const ORDER = ['calathea', 'anthurium', 'fern', 'shrub'];
  const want = k => { const S = SPECIES[k]; return phone ? S.n[0] : S.n[1]; };
  const side = (x, z) => x < 0 ? 0 : x > HX ? 1 : z < 0 ? 2 : 3;                   // west, east, north, south (one mesh each: the far side is culled)
  const put = (k, x, z) => { const S = SPECIES[k], sc = S.s[0] + r() * (S.s[1] - S.s[0]); placed.push([x, z, S.gap * sc * 0.5]); (lists[k] = lists[k] || []).push([x, Hs(x, z) - 0.04, z, sc, r() * 6.283, side(x, z)]); };
  // the court's trees first: two pairs of pachira flanking the entrance path, then the rest along the back of the bed
  const pc = (ent[0] + ent[1]) / 2;
  for (const [dx, dz] of [[-7.5, 6.2], [7.8, 6.6], [-12.5, 9.8], [12.2, 9.4]]) put('pachira', pc + dx, HZ + dz);
  for (const k of ['pachira', ...ORDER]) {
    const S = SPECIES[k]; let n = (lists[k] || []).length, tries = 0;
    while (n < want(k) && tries++ < want(k) * 400) {
      const x = -S.d[1] + r() * (HX + 2 * S.d[1]), z = -S.d[1] + r() * (HZ + 2 * S.d[1]), d = dist(x, z);
      if (d < S.d[0] || d > S.d[1] || clearPath(x, z) || pondQ(x, z) < 1.4 || sight(x, z) > 0.15) continue;
      if (k !== 'pachira') { const pick = ORDER[Math.floor(((drift(x, z) * 0.5 + 0.5) * 3.2 + hash(x * 0.31, z * 0.29) * 0.8)) % ORDER.length]; if (pick !== k && r() > 0.12) continue; }
      if (!free(x, z, S.gap * S.s[1] * 0.5)) continue;
      put(k, x, z); n++;
    }
  }

  // --- the court (look p07, the vision's "Sculpture under the sky"): behind a public work's setting near the glass (its wall or pool, P.court from synth.js) the bed's
  // front is planted dense, low leaves first, so the glass behind the statue is green from the terrace's edge up (same meshes: no draw added, only leaves)
  for (const Q of P.court || []) {
    const xs = Q.map(q => q[0]), zs = Q.map(q => q[1]), b = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
    const near = [[b[0], 0], [HX - b[2], 1], [b[1], 2], [HZ - b[3], 3]].sort((p, q) => p[0] - q[0])[0];
    if (near[0] > 8) continue;
    for (const k of ['calathea', 'anthurium', 'fern', 'calathea', 'anthurium', 'fern']) {
      const S = SPECIES[k]; let n = 0, tries = 0;
      while (n < (phone ? 3 : 5) && tries++ < 3000) {
        const t = r(), d = 4.5 + r() * 2.6, sd = near[1], [a0, a1] = sd < 2 ? [b[1] - 3, b[3] + 3] : [b[0] - 3, b[2] + 3], along = a0 + t * (a1 - a0);
        const x = sd === 0 ? -d : sd === 1 ? HX + d : along, z = sd === 2 ? -d : sd === 3 ? HZ + d : along;
        if (clearPath(x, z) || pondQ(x, z) < 1.4 || !free(x, z, S.gap * S.s[0] * 0.32)) continue;
        put(k, x, z); n++;
      }
    }
  }

  // --- the meshes: every plant baked into ONE geometry per side of the hall (all species share one atlas, so one material): at most four
  // draws for the whole bed, and the sides out of view are culled. Each vertex keeps its plant's root (aRoot), so the wind still gives every
  // plant its own phase (the garden's WIND reads the root from the instance matrix; here it reads aRoot), and its colour (a little variety)
  const vars = {};                                                   // species -> variants: [{ pos, nrm, uv, idx, h }]
  for (const [k, g] of files) {
    if (!g) continue; g.scene.updateMatrixWorld(true); const by = {};
    g.scene.traverse(o => { if (!o.isMesh) return; const v = (o.name.match(/_([a-d])$/) || [, o.name])[1], geo = new THREE.BufferGeometry();
      // (the file's quantized ints back to floats first, then the node's transform, which undoes the quantization, baked in)
      for (const a of ['position', 'normal', 'uv']) { const src = o.geometry.attributes[a], n = src.itemSize, f = new Float32Array(src.count * n), get = ['getX', 'getY', 'getZ'];
        for (let q = 0; q < src.count; q++) for (let c = 0; c < n; c++) f[q * n + c] = src[get[c]](q); geo.setAttribute(a, new THREE.BufferAttribute(f, n)); }
      geo.setIndex(o.geometry.index.clone()); geo.applyMatrix4(o.matrixWorld);
      (by[v] = by[v] || []).push(geo); });
    vars[k] = Object.values(by).map(list => { const P = [], N = [], U = [], I = []; let off = 0, h = 0.05;
      for (const geo of list) { const p = geo.attributes.position.array; for (let q = 1; q < p.length; q += 3) h = Math.max(h, p[q]); P.push(p); N.push(geo.attributes.normal.array); U.push(geo.attributes.uv.array); I.push(Array.from(geo.index.array, x => x + off)); off += geo.attributes.position.count; geo.dispose(); }
      const cat = (arrs, T) => { const o = new T(arrs.reduce((n, a) => n + a.length, 0)); let at = 0; for (const a of arrs) { o.set(a, at); at += a.length; } return o; };
      return { pos: cat(P, Float32Array), nrm: cat(N, Float32Array), uv: cat(U, Float32Array), idx: cat(I, Uint32Array), h }; });
  }
  atlas.anisotropy = phone ? 2 : 4; atlas.colorSpace = THREE.SRGBColorSpace;
  const mat = hazy(new THREE.MeshBasicMaterial({ map: atlas, color: tint, vertexColors: true, side: THREE.DoubleSide, toneMapped: false }), { wind: true, near: 48, lit: true });
  { const ob = mat.onBeforeCompile, ok = mat.customProgramCacheKey;
    mat.onBeforeCompile = (sh, r) => { ob(sh, r); const was = sh.vertexShader;
      sh.vertexShader = was.replace('vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);', 'vec3 ip = vec3(aRoot.x, 0.0, aRoot.y);').replace('#include <common>', '#include <common>\nattribute vec2 aRoot;');
      if (sh.vertexShader === was || !sh.vertexShader.includes('aRoot.x')) console.warn('garden3d: the wind did not take the roots'); };
    mat.customProgramCacheKey = () => ok() + 'root'; }
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e3 = new THREE.Euler(), v3 = new THREE.Vector3(), n3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  let draws = 0, inst = 0, tris = 0, verts = 0;
  for (let sd = 0; sd < 4; sd++) {
    const items = []; for (const k in lists) if (vars[k]) lists[k].forEach((rw, i) => { if (rw[5] === sd) items.push([vars[k][i % vars[k].length], rw, SPECIES[k].sway]); });
    if (!items.length) continue;
    const nv = items.reduce((n, [V]) => n + V.pos.length / 3, 0), ni = items.reduce((n, [V]) => n + V.idx.length, 0);
    const pos = new Float32Array(nv * 3), nrm = new Int8Array(nv * 3), uv = new Uint16Array(nv * 2), bend = new Float32Array(nv), root = new Float32Array(nv * 2), col = new Uint8Array(nv * 3), idx = new Uint32Array(ni);
    let vo = 0, io = 0;
    for (const [V, rw, sway] of items) {
      m4.compose(v3.set(rw[0], rw[1], rw[2]), q4.setFromEuler(e3.set(0, rw[4], 0)), one.clone().multiplyScalar(rw[3]));
      const c = 0.86 + hash(rw[0], rw[2]) * 0.26, cc = [c, c * (0.97 + hash(rw[2], rw[0]) * 0.06), c * 0.92].map(x => Math.round(Math.min(1, x) * 255)), n = V.pos.length / 3;
      for (let q = 0; q < n; q++) {
        v3.fromArray(V.pos, q * 3); const b = sway * rw[3] * Math.pow(Math.max(0, v3.y) / V.h, 2); v3.applyMatrix4(m4); v3.toArray(pos, (vo + q) * 3);
        n3.fromArray(V.nrm, q * 3).applyQuaternion(q4).normalize(); nrm[(vo + q) * 3] = Math.round(n3.x * 127); nrm[(vo + q) * 3 + 1] = Math.round(n3.y * 127); nrm[(vo + q) * 3 + 2] = Math.round(n3.z * 127);
        uv[(vo + q) * 2] = Math.round(V.uv[q * 2] * 65535); uv[(vo + q) * 2 + 1] = Math.round(V.uv[q * 2 + 1] * 65535);
        bend[vo + q] = b; root[(vo + q) * 2] = rw[0]; root[(vo + q) * 2 + 1] = rw[2]; col.set(cc, (vo + q) * 3);
      }
      for (let q = 0; q < V.idx.length; q++) idx[io + q] = V.idx[q] + vo;
      vo += n; io += V.idx.length;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3, true)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
    geo.setAttribute('aBend', new THREE.BufferAttribute(bend, 1)); geo.setAttribute('aRoot', new THREE.BufferAttribute(root, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3, true)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    // one instance at the origin: the garden's shared material is written for instanced meshes (its wind and light read instanceMatrix)
    const im = new THREE.InstancedMesh(geo, mat, 1); im.setMatrixAt(0, m4.identity()); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.frustumCulled = true;
    im.userData.kind = 'outside'; im.userData.garden3d = sd; im.name = 'garden3d:' + ['west', 'east', 'north', 'south'][sd]; scene.add(im);
    draws++; inst += items.length; tris += ni / 3; verts += nv;
  }
  const info = { species: Object.keys(lists).map(k => [k, lists[k].length]), instances: inst, meshes: draws, tris: Math.round(tris), verts, geoMB: +(verts * 34 / 1048576 + tris * 12 / 1048576).toFixed(1), ms: Math.round(performance.now() - t0) };
  try { window.__garden3d = info; } catch (e) { /* no window */ }
  mark(); return info;
}
