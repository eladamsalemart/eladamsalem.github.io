// Things that stand in a museum space and are not a picture on a wall: a sculpture (a 3D model, a glb) and a maquette of a building
// (small, modelled here from cylinders and boxes: simplified, and labelled as such), each on its own plinth with its label.
//   spec.props = [{ kind: 'glb' | 'tempietto' | 'dome' | 'rotonda', x, z, rot, h, plinth: { w, d, h }, label: [title, line, line], url?, y? }]
// Loaded by space.js only when a spec has props. Lit by a soft light of their own (the room's surfaces are unlit pictures and ignore it).
// Walking limits for each plinth are in the spec's `solids` (the builder adds them), so a visitor does not walk through one.

export async function addProps({ THREE, scene, spec, mark, renderer, water, nomat }) {
  const list = spec.props || []; if (!list.length) return;
  const contact = nomat ? null : (await import('./contact.js')).makeContact(THREE, scene, spec);      // (ONE mesh for every contact shadow here: benches, plinths, public works' pedestals; ?nomat draws the old separate ones)
  const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');      // (a bench or a plinth is one draw per material, not one per part: perf 19.12)
  scene.add(new THREE.HemisphereLight(0xfff6ea, 0x8a8478, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.9); sun.position.set(6, 12, 5); scene.add(sun);
  // a fine grain for the plaster and stone of plinths and maquettes (one small picture, shared)
  const grain = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#e9e9e9'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5200; i++) { const v = 190 + Math.random() * 65; x.fillStyle = `rgba(${v},${v},${v - 4},0.35)`; x.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2.2, 1 + Math.random() * 2.2); }
    for (let i = 0; i < 24; i++) { const px = Math.random() * 256, py = Math.random() * 256, r = 20 + Math.random() * 50, g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(120,110,95,0.07)'); g.addColorStop(1, 'rgba(120,110,95,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, 2 * r, 2 * r); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
  const stone = new THREE.MeshLambertMaterial({ color: 0xe8e2d4, map: grain }), warm = new THREE.MeshLambertMaterial({ color: 0xc9744c, map: grain }), plinthMat = new THREE.MeshLambertMaterial({ color: 0xf1eee6, map: grain });
  const marble = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, emissive: 0x2a2620 });
  // marble by vertex: a warm white with soft grey veins (noise in the model's own space) and a darker underside; smooth normals from the shared vertices
  const hsh = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
  const vn = (x, y, z) => { const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz), L = (a, b, t) => a + (b - a) * t;
    return L(L(L(hsh(ix, iy, iz), hsh(ix + 1, iy, iz), u), L(hsh(ix, iy + 1, iz), hsh(ix + 1, iy + 1, iz), u), v), L(L(hsh(ix, iy, iz + 1), hsh(ix + 1, iy, iz + 1), u), L(hsh(ix, iy + 1, iz + 1), hsh(ix + 1, iy + 1, iz + 1), u), v), w); };
  const marbleShade = geo => {
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const P = geo.attributes.position, N = geo.attributes.normal, col = new Float32Array(P.count * 3); geo.computeBoundingBox(); const sz = geo.boundingBox.getSize(new THREE.Vector3()), k = 6 / Math.max(sz.x, sz.y, sz.z, 1e-3);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i) * k, y = P.getY(i) * k, z = P.getZ(i) * k, w = vn(x * 1.3, y * 1.3, z * 1.3) * 3.2 + vn(x * 4, y * 4, z * 4) * 0.5, vein = Math.pow(1 - Math.abs(Math.sin((x + y * 0.6 + w) * 2.2)), 14), grain = vn(x * 14, y * 14, z * 14) - 0.5;
      const lit = 0.8 + 0.2 * (N.getY(i) * 0.5 + 0.5), t = (0.93 - vein * 0.16 + grain * 0.06) * lit;
      col[i * 3] = t * 0.96; col[i * 3 + 1] = t * 0.935; col[i * 3 + 2] = t * 0.9;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  };
  const cyl = (rt, rb, h, n = 24, m = stone) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, n), m);
  const box = (w, h, d, m = stone) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  // a maquette is dozens of small parts (columns, steps, ribs): merged to ONE mesh per material once it is built, so it draws in 1-3 calls, not 20-40 (the Square's budget, 23.12)
  const mergeStatic = (root) => {
    root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), by = new Map(), gone = [];
    root.traverse(o => { if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material)) return; const g = o.geometry.clone(); (g.index ? g : g).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); if (!g.index) { g.dispose(); return; } for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n); (by.get(o.material) || by.set(o.material, []).get(o.material)).push(g); gone.push(o); });
    const out = []; for (const [mat, geos] of by) { const mg = mergeGeometries(geos, false); geos.forEach(q => q.dispose()); if (!mg) { out.forEach(q => q[1].dispose()); return; } out.push([mat, mg]); }      // (a part that can't merge: keep them all as they were)
    for (const o of gone) { o.removeFromParent(); o.geometry.dispose(); }
    for (const [mat, mg] of out) root.add(new THREE.Mesh(mg, mat));
  };
  const add = (g, o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); g.add(o); return o; };
  // a ring of columns
  const ring = (g, n, r, h, cr, y0) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; add(g, cyl(cr, cr * 1.1, h, 10), Math.cos(a) * r, y0 + h / 2, Math.sin(a) * r); } };
  // a dome: a lathe of a half-ellipse (pointed when `point` is set, as Brunelleschi's is), with ribs
  const dome = (g, r, h, y0, mat, ribs = 0, point = 0) => {
    const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24 * Math.PI / 2; pts.push(new THREE.Vector2(Math.cos(t) * r * (1 - point * Math.sin(t) ** 3), Math.sin(t) * h)); }
    const d = new THREE.Mesh(new THREE.LatheGeometry(pts, ribs ? ribs * 4 : 36), mat); d.position.y = y0; g.add(d);
    for (let i = 0; i < ribs; i++) { const a = i / ribs * Math.PI * 2; const rb = box(r * 0.04, h * 1.02, r * 0.04, stone); const q = new THREE.Group(); q.rotation.y = -a;
      const arc = []; for (let k = 0; k <= 16; k++) { const t = k / 16 * Math.PI / 2; arc.push(new THREE.Vector3(Math.cos(t) * r * (1 - point * Math.sin(t) ** 3) * 1.01, Math.sin(t) * h * 1.005, 0)); }
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arc), 18, r * 0.018, 5), stone); q.add(tube); q.position.y = y0; g.add(q); rb.geometry.dispose(); }
    return d;
  };
  // the bench's shared parts (built once, on the first bench)
  let _bk = null;
  const benchKit = () => { if (_bk) return _bk;
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.38)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const sh = new THREE.CanvasTexture(c); sh.colorSpace = THREE.SRGBColorSpace;
    const rr = (w, d, r) => { const s = new THREE.Shape(), a = w / 2, b = d / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.absarc(a - r, -b + r, r, -Math.PI / 2, 0); s.lineTo(a, b - r); s.absarc(a - r, b - r, r, 0, Math.PI / 2);
      s.lineTo(-a + r, b); s.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI); s.lineTo(-a, -b + r); s.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5); return s; };
    const slab = (w, d, h, r, bev) => { const geo = new THREE.ExtrudeGeometry(rr(w - 2 * bev, d - 2 * bev, r), { depth: h - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 1, curveSegments: 3 });
      geo.rotateX(-Math.PI / 2); geo.computeBoundingBox(); geo.translate(0, -geo.boundingBox.min.y - h / 2, 0); return geo; };
    const plane = (w, d) => new THREE.PlaneGeometry(w, d);
    return _bk = { cushion: slab(2.2, 0.46, 0.075, 0.07, 0.025), frame: new THREE.BoxGeometry(2.1, 0.05, 0.38), leg: new THREE.CylinderGeometry(0.017, 0.014, 0.34, 8), rail: new THREE.BoxGeometry(0.025, 0.025, 0.36),
      dot: plane(0.2, 0.2), pool: plane(2.3, 0.62),
      leather: new THREE.MeshLambertMaterial({ color: 0x3b2a22 }), oak: new THREE.MeshLambertMaterial({ color: 0xa9774a }), steel: new THREE.MeshLambertMaterial({ color: 0x6b6e72 }),
      shade: new THREE.MeshBasicMaterial({ map: sh, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false }) }; };
  const MODELS = {
    // a museum bench (2.2 m long, 0.45 m high): a dark leather cushion with rounded, bevelled edges on an oiled-oak frame, slim steel legs,
    // and a soft baked contact shadow under each leg and the seat. One geometry set, three materials and one 64 px shadow, shared by every bench.
    bench(g, at) { const k = benchKit(), by = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
      const L = (geo, mat, x, y, z, flat) => { const c = geo.clone(); c.applyMatrix4(M.compose(new THREE.Vector3(x, y, z), flat ? Q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2) : Q.identity(), new THREE.Vector3(1, 1, 1))); if (!by.has(mat)) by.set(mat, []); by.get(mat).push(c); };
      L(k.cushion, k.leather, 0, 0.375, 0); L(k.frame, k.oak, 0, 0.35, 0);
      for (const sx of [-0.9, 0.9]) for (const sz of [-0.15, 0.15]) { L(k.leg, k.steel, sx, 0.17, sz); if (!contact) L(k.dot, k.shade, sx, 0.004, sz, true); else at(sx, sz, 0.04, 0.04, 0.08, 0.75); }
      for (const sx of [-0.9, 0.9]) L(k.rail, k.steel, sx, 0.31, 0);
      if (!contact) L(k.pool, k.shade, 0, 0.003, 0, true); else at(0, 0, 2.06, 0.34, 0.32, 0.6);
      for (const [mat, geos] of by) { const m = new THREE.Mesh(mergeGeometries(geos, false), mat); if (mat === k.shade) m.userData.kind = 'benchshade'; g.add(m); geos.forEach(c => c.dispose()); } },
    // Bramante's Tempietto (Rome, 1502): a drum ringed by 16 columns on three steps, a dome and a lantern
    tempietto(g) { for (let i = 0; i < 3; i++) add(g, cyl(0.62 - i * 0.07, 0.66 - i * 0.07, 0.035, 36, stone), 0, 0.0175 + i * 0.035);
      add(g, cyl(0.36, 0.36, 0.34, 32), 0, 0.105 + 0.17); ring(g, 16, 0.5, 0.34, 0.022, 0.105); add(g, cyl(0.54, 0.54, 0.03, 36), 0, 0.46); add(g, cyl(0.38, 0.38, 0.12, 32), 0, 0.535);
      dome(g, 0.38, 0.3, 0.595, warm); add(g, cyl(0.045, 0.06, 0.1, 12), 0, 0.93); add(g, new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), stone), 0, 1.01); },
    // Brunelleschi's dome of Florence cathedral (1436): an octagonal drum, a pointed ribbed dome, a lantern, on the cruciform church
    dome(g) { add(g, box(1.1, 0.16, 0.42), 0, 0.08, 0); add(g, box(0.42, 0.16, 1.1), 0, 0.08, 0); add(g, box(0.5, 0.2, 0.5), 0, 0.1, 0);
      const drum = cyl(0.3, 0.3, 0.3, 8, stone); drum.rotation.y = Math.PI / 8; add(g, drum, 0, 0.35); const base = cyl(0.33, 0.33, 0.04, 8, stone); base.rotation.y = Math.PI / 8; add(g, base, 0, 0.52);
      dome(g, 0.3, 0.46, 0.5, warm, 8, 0.28); const lan = cyl(0.06, 0.07, 0.2, 8, stone); add(g, lan, 0, 1.06); add(g, cyl(0.0, 0.05, 0.12, 8, stone), 0, 1.22); },
    // Palladio's Villa Rotonda (Vicenza, 1566): a square plan, a portico on each of the four sides, a drum and a shallow dome in the middle
    rotonda(g) { add(g, box(1.0, 0.1, 1.0), 0, 0.05, 0); add(g, box(0.62, 0.42, 0.62), 0, 0.31, 0);
      for (let s = 0; s < 4; s++) { const p = new THREE.Group(); p.rotation.y = s * Math.PI / 2; g.add(p); add(p, box(0.44, 0.04, 0.2), 0, 0.12, 0.62); for (let k = 0; k < 6; k++) add(p, cyl(0.014, 0.016, 0.3, 8), -0.18 + k * 0.072, 0.29, 0.69);
        add(p, box(0.5, 0.04, 0.24), 0, 0.46, 0.64); const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.0, 0.2, 0.5, 3), stone); ped.rotation.set(Math.PI / 2, 0, Math.PI / 2); ped.scale.set(1, 1, 0.45); add(p, ped, 0, 0.5, 0.64); ped.visible = false;
        const tri = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.14, 3), stone); tri.rotation.set(0, Math.PI, 0); tri.scale.set(1, 1, 0.12); add(p, tri, 0, 0.55, 0.64); }
      add(g, cyl(0.26, 0.26, 0.2, 28), 0, 0.62); dome(g, 0.26, 0.2, 0.72, warm); add(g, cyl(0.03, 0.04, 0.06, 10), 0, 0.94); },
  };
  const loader = list.some(p => p.kind === 'glb') ? new (await import('three/addons/loaders/GLTFLoader.js')).GLTFLoader() : null;
  const plateTex = lines => { const c = document.createElement('canvas'); c.width = 512; c.height = 180; const x = c.getContext('2d'); x.fillStyle = '#faf8f3'; x.fillRect(0, 0, 512, 180); x.fillStyle = '#26221d'; x.textBaseline = 'top';
    lines.forEach((l, k) => { x.font = `${k === 0 ? 'italic 600 30px' : '400 22px'} Georgia, serif`; let s = String(l); while (x.measureText(s).width > 488 && s.length > 4) s = s.slice(0, -2); x.fillText(s, 12, 12 + (k === 0 ? 0 : 36 + (k - 1) * 28)); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  for (const p of list) {
    const pl = p.plinth || { w: 0.6, d: 0.6, h: 1.0 }, root = new THREE.Group(); root.position.set(p.x, p.y || 0, p.z); root.rotation.y = p.rot || 0; scene.add(root);
    if (p.kind !== 'work3d') {      // (a slab on top and a skirt below: a plinth, not a box; the three are ONE mesh; a public work brings its own pedestal)
      const bx = (w, h, d, y) => new THREE.BoxGeometry(w, h, d).translate(0, y, 0);
      root.add(new THREE.Mesh(mergeGeometries([bx(pl.w, pl.h, pl.d, pl.h / 2), bx(pl.w + 0.07, 0.045, pl.d + 0.07, pl.h - 0.0225), bx(pl.w + 0.05, 0.07, pl.d + 0.05, 0.035)], false), plinthMat));
      if (contact && pl.h > 0.05) contact.add({ x: p.x, z: p.z, w: pl.w + 0.05, d: pl.d + 0.05, rot: p.rot || 0, m: 0.3, k: 0.55 }); }      // (a plinth had none: it stood on the floor with no dark at its foot)
    if (p.label) { const pt = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.12), new THREE.MeshBasicMaterial({ map: plateTex(p.label), toneMapped: false })); pt.position.set(pl.w / 2 - 0.2, pl.h * 0.78, pl.d / 2 + 0.004); root.add(pt); }
    const holder = new THREE.Group(); holder.position.y = pl.h; root.add(holder);
    if (p.kind === 'work3d') { import('./public3d.js').then(m => m.addWork({ THREE, renderer, root, p, water, mark, contact })).catch(e => console.warn('public work', e)); }      // (a scanned public work at its real size: public3d.js)
    else if (MODELS[p.kind]) { const m = new THREE.Group(); MODELS[p.kind](m, (lx, lz, w, d, mg, k) => { const c = Math.cos(p.rot || 0), sn = Math.sin(p.rot || 0); contact.add({ x: p.x + lx * c + lz * sn, z: p.z - lx * sn + lz * c, w, d, rot: p.rot || 0, m: mg, k }); }); const bb = new THREE.Box3().setFromObject(m), s = (p.h || 0.5) / Math.max(bb.max.y - bb.min.y, 0.01); m.scale.setScalar(s); mergeStatic(m); holder.add(m); }
    else if (p.kind === 'glb' && p.url && loader) {
      // a sculpture in distance levels (12k, 40k, 100k faces: blender/sculpture_lod.py): the small one at once, the finer ones as they arrive;
      // a phone keeps to 12k + 40k. All levels share one fit, so they swap in place; the marble is shaded per vertex (veins, a darker underside).
      const lvUrl = k => p.url.replace('-100k.glb', `-${k}k.glb`), coarse = matchMedia('(pointer: coarse)').matches, lod = new THREE.LOD(); holder.add(lod);
      let fit = null; const near = (p.h || 1.6) * 1.4;
      const take = (k, dist) => loader.loadAsync(k === 100 ? p.url : lvUrl(k)).then(gltf => {
        const m = gltf.scene; m.traverse(o => { if (o.isMesh) { marbleShade(o.geometry); o.material = marble; o.castShadow = false; } });
        if (!fit) { const bb = new THREE.Box3().setFromObject(m), s = (p.h || 1.6) / Math.max(bb.max.y - bb.min.y, 0.01), c = bb.getCenter(new THREE.Vector3()); fit = { s, x: -c.x * s, y: -bb.min.y * s, z: -c.z * s }; }
        m.scale.setScalar(fit.s); m.position.set(fit.x, fit.y, fit.z); lod.addLevel(m, dist); mark();
      }).catch(e => { if (k === 12) console.warn('model', p.url, e); });
      take(12, 0).then(() => { setTimeout(() => take(40, near * 2.2), 600); if (!coarse) setTimeout(() => take(100, near * 0.9), 2500); });
    }
  }
  mark();
}
