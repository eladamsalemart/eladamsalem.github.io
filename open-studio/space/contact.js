// Contact shadows (ROADMAP M7, 20.12): the soft dark where a plinth, a bench or a statue's pedestal meets the floor, so nothing looks to float.
// ONE mesh draws every one of them (one 64 px picture, one material, one draw call however many stand in the room); each shadow is a 3 x 3
// patch of quads, so its soft edge keeps the same width in metres whether the foot is 0.6 m or 2.2 m long. A shadow sits just above the floor
// under it (floorAt reads the floors the room declares: the hall's terrazzo is 2 cm up, a house floor 3 cm, a wing's 4 mm).
//   const contact = makeContact(THREE, scene, spec);
//   contact.add({ x, z, w, d, rot, m, k })      // the foot's centre (world), its size, yaw like Object3D.rotation.y, soft edge m (metres), darkness k (0..1)
export function makeContact(THREE, scene, spec, N = 128) {
  const S = 64, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), im = x.createImageData(S, S);
  // alpha by the distance from the inner box (u, v in 0.4..0.6): 1 on it, falling to 0 over the outer 0.4 (rounded corners), a steep start and a long tail
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = (i + 0.5) / S, v = (j + 0.5) / S, dx = Math.max(0, Math.abs(u - 0.5) - 0.1), dy = Math.max(0, Math.abs(v - 0.5) - 0.1), d = Math.min(1, Math.hypot(dx, dy) / 0.4), a = Math.pow(1 - d, 2.2);
    const o = (j * S + i) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = 0; im.data[o + 3] = Math.round(255 * a);
  }
  x.putImageData(im, 0, 0);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
  const pos = new Float32Array(N * 16 * 3), uv = new Float32Array(N * 16 * 2), col = new Float32Array(N * 16 * 4), idx = new Uint16Array(N * 54);
  const U = [0, 0.4, 0.6, 1];
  for (let n = 0; n < N; n++) {
    for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) { const v = n * 16 + r * 4 + q; uv[v * 2] = U[q]; uv[v * 2 + 1] = U[r]; }
    for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) { const a = n * 16 + r * 4 + q, k = n * 54 + (r * 3 + q) * 6; idx.set([a, a + 4, a + 1, a + 1, a + 4, a + 5], k); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.setDrawRange(0, 0);
  const mat = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.userData.kind = 'contact'; mesh.name = 'contact-shadows'; scene.add(mesh);
  const floors = (spec.surfaces || []).filter(s => s.origin && s.u && s.v && s.size && s.normal && s.normal[1] > 0.5 && s.origin[1] < 0.5).map(s => ({ ox: s.origin[0], oy: s.origin[1], oz: s.origin[2], ux: s.u[0], uz: s.u[2], vx: s.v[0], vz: s.v[2], w: s.size[0], h: s.size[1] }));
  const floorAt = (px, pz) => {
    let y = -1e9;
    for (const f of floors) { const dx = px - f.ox, dz = pz - f.oz, a = dx * f.ux + dz * f.uz, b = dx * f.vx + dz * f.vz; if (a >= 0 && a <= f.w && b >= 0 && b <= f.h && f.oy > y) y = f.oy; }
    return y > -1e8 ? y : 0;
  };
  let n = 0;
  return {
    mesh, count: () => n, floorAt,
    add({ x: cx, z: cz, w, d, rot = 0, m = 0.35, k = 0.6, y }) {
      if (n >= N) return false;
      const cs = Math.cos(rot), sn = Math.sin(rot), Y = (y !== undefined ? y : floorAt(cx, cz)) + 0.006;
      const X = [-(w / 2 + m), -w / 2, w / 2, w / 2 + m], Z = [-(d / 2 + m), -d / 2, d / 2, d / 2 + m];
      for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) {
        const v = n * 16 + r * 4 + q, lx = X[q], lz = Z[r];
        pos[v * 3] = cx + lx * cs + lz * sn; pos[v * 3 + 1] = Y; pos[v * 3 + 2] = cz - lx * sn + lz * cs;      // (Object3D.rotation.y: local x -> (cos, -sin))
        col[v * 4] = col[v * 4 + 1] = col[v * 4 + 2] = 0; col[v * 4 + 3] = k;
      }
      n++; g.setDrawRange(0, n * 54); g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; return true;
    },
  };
}
