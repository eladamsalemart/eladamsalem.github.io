// The Square's fountain (museum 5/6, 29.11): an Italian tiered fountain standing in the middle of the basin: a travertine drum, a baluster stem, two bowls and an
// urn on top, four dolphins that carry the lower bowl and spout into the basin. Water: curtains falling from the urn and from each bowl (a scrolling streak
// pattern on thin curved surfaces) and four arcs from the dolphins; ripples lie on the bowls' water and on the basin's. Everything procedural (no model, no credits).
// Cost: ~15k triangles (the dolphins 8k of them), 1 texture (the shared 256 px grain), no render target. The water is the only thing in the room that moves by itself, so it
// registers with the viewer (`water`): space.js draws it at full rate while the visitor moves, at WATER_FPS while the camera stands still with the fountain in view,
// and not at all while it is out of view (a phone keeps cool).
export function buildFountain({ THREE, root, grain, p, water }) {
  const uT = { value: 0 };
  const tr = grain.clone(); tr.repeat.set(12, 7); tr.needsUpdate = true;
  const trav = new THREE.MeshLambertMaterial({ color: 0xd6c3a0, map: tr }), travDark = new THREE.MeshLambertMaterial({ color: 0xc4b08a, map: grain });
  const lathe = (pts, seg, mat) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), mat);
  // --- the stone: one profile, from the drum's foot to the urn's lip (r, y); the bowls' insides are part of it
  const body = [
    [0, 0], [1.6, 0], [1.6, 0.2], [1.5, 0.24], [1.5, 0.46], [1.3, 0.52], [1.3, 0.58], [0.72, 0.64], [0.52, 0.78], [0.36, 0.9], [0.3, 1.0], [0.4, 1.1], [0.3, 1.2], [0.27, 1.34],
    [0.6, 1.38], [1.0, 1.46], [1.34, 1.62], [1.58, 1.82], [1.66, 1.9], [1.6, 1.92], [1.5, 1.88], [1.3, 1.74], [0.6, 1.6], [0.26, 1.58],          // lower bowl: underside, rim, inside
    [0.22, 1.7], [0.15, 1.8], [0.2, 1.9], [0.14, 2.0], [0.14, 2.2], [0.24, 2.28],
    [0.5, 2.32], [0.72, 2.4], [0.86, 2.52], [0.9, 2.58], [0.85, 2.6], [0.78, 2.56], [0.62, 2.48], [0.3, 2.42], [0.14, 2.42],                          // upper bowl
    [0.12, 2.5], [0.14, 2.62], [0.2, 2.7], [0.17, 2.76],
    [0.26, 2.84], [0.34, 3.0], [0.32, 3.2], [0.24, 3.36], [0.13, 3.44], [0.2, 3.5], [0.22, 3.56], [0.16, 3.54], [0.08, 3.46], [0, 3.46]];       // the urn
  const g = new THREE.Group(); g.add(lathe(body, 56, trav));
  // the urn's handles: two arcs of a torus on its shoulder
  for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 6, 12, Math.PI), travDark); h.position.set(s * 0.26, 3.28, 0); h.rotation.set(0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2); g.add(h); }
  // --- four dolphins carrying the lower bowl: a chain of spheres along a curve (head low on the ledge, tail curled up under the bowl)
  const curve = new THREE.CatmullRomCurve3([[1.5, 0.62], [1.4, 0.72], [1.27, 0.88], [1.12, 1.1], [0.97, 1.3], [0.88, 1.43]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0xcdb98f }), sph = new THREE.SphereGeometry(1, 7, 5), dol = new THREE.Group();
  for (let i = 0; i < 28; i++) { const t = i / 27, pt = curve.getPoint(t), r = THREE.MathUtils.lerp(0.05, 0.1, Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.8)) * (t > 0.8 ? 1 - (t - 0.8) * 3.4 : 1) + 0.012;
    const m = new THREE.Mesh(sph, bodyMat); m.position.copy(pt); m.scale.set(r * 1.05, r * 1.05, r * 0.85); dol.add(m); }
  const fl = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.14, 4), bodyMat); fl.position.set(0.86, 1.46, 0); fl.rotation.set(0, 0, Math.PI / 2 + 0.5); fl.scale.set(1, 1, 0.22); dol.add(fl);      // the fluke
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 4), bodyMat); fin.position.set(1.25, 1.0, 0); fin.rotation.set(0, 0, -0.5); fin.scale.set(1, 1, 0.3); dol.add(fin);
  const mouth = new THREE.Vector3(1.58, 0.6, 0);
  for (let k = 0; k < 4; k++) { const d = dol.clone(); d.rotation.y = k * Math.PI / 2 + Math.PI / 4; g.add(d); }
  root.add(g);
  // --- the water. One shader for the curtains (u round, v down) and the arcs (u along, v round); a lane of streaks, each running at its own speed
  const FALL = `uniform float uT; varying vec2 vUv;
    float h1(float n) { return fract(sin(n * 127.1 + 3.7) * 43758.5453); }
    void main() {
      #ifdef ARC
        vec2 q = vec2(vUv.y, vUv.x);
      #else
        vec2 q = vUv;
      #endif
      float N = LANES, c = floor(q.x * N), f = fract(q.x * N), ph = h1(c), sp = 1.4 + 1.3 * h1(c + 9.0);
      float y = q.y * LEN - uT * sp + ph * 20.0, s = pow(sin(y * 3.5 + ph * 6.0) * 0.5 + 0.5, 3.0);
      float e = smoothstep(0.0, 0.3, f) * smoothstep(1.0, 0.7, f);
      float a = (0.07 + 0.34 * s) * (0.45 + 0.55 * e) * (0.6 + 0.4 * h1(c + 4.0));
      a *= smoothstep(0.0, 0.05, q.y); a += 0.22 * smoothstep(0.92, 1.0, q.y) * (0.5 + 0.5 * s);
      vec3 col = mix(vec3(0.66, 0.82, 0.88), vec3(0.99, 1.0, 1.0), s * 0.8 + 0.1 * (1.0 - q.y));
      gl_FragColor = vec4(col, a);
    }`;
  const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const fallMat = (lanes, len, arc) => new THREE.ShaderMaterial({ uniforms: { uT }, vertexShader: VERT, fragmentShader: FALL, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    defines: { LANES: lanes.toFixed(1), LEN: len.toFixed(1), ...(arc ? { ARC: 1 } : {}) } });
  const curtain = (pts, lanes, len) => { const m = lathe(pts, 48, fallMat(lanes, len)); m.renderOrder = 3; g.add(m); return m; };
  curtain([[0.86, 2.58], [0.95, 2.44], [1.0, 2.2], [1.02, 1.95], [1.03, 1.74]], 110, 4);           // the upper bowl's rim onto the lower bowl's water
  curtain([[1.66, 1.9], [1.78, 1.72], [1.88, 1.25], [1.93, 0.7], [1.95, 0.32]], 190, 7);          // the lower bowl's rim onto the basin
  curtain([[0.22, 3.55], [0.33, 3.4], [0.39, 3.0], [0.42, 2.7], [0.43, 2.52]], 54, 3);            // the urn brimming over onto the upper bowl
  for (let k = 0; k < 4; k++) {       // the dolphins' arcs: from the mouth out and down to the basin's water (y 0.3), landing at 2.75 m
    const a = k * Math.PI / 2 + Math.PI / 4, cs = Math.cos(a), sn = Math.sin(a), P = (r, y) => new THREE.Vector3(r * cs, y, -r * sn);
    const arc = new THREE.QuadraticBezierCurve3(P(1.6, 0.62), P(2.3, 1.15), P(2.78, 0.31)), tube = new THREE.Mesh(new THREE.TubeGeometry(arc, 14, 0.022, 5, false), fallMat(2.0, 14, true));
    tube.renderOrder = 3; g.add(tube);
  }
  // --- the ripples: rings from where a fall lands, crossing each other; the colours are those of the water they lie on
  const RIP = `uniform float uT, uR0, uBase; uniform vec3 uCol; varying vec2 vP;
    void main() {
      float d = length(vP), o = max(d - uR0, 0.0), w = sin(o * 20.0 - uT * 2.4) * exp(-o * RDEC) * smoothstep(uR0 - 0.25, uR0, d);
      #ifdef BASIN
        for (int k = 0; k < 4; k++) { float a = float(k) * 1.5708 + 0.7854; vec2 c = vec2(cos(a), -sin(a)) * 2.78; float e = length(vP - c); w += 0.9 * sin(e * 30.0 - uT * 3.3 + float(k)) * exp(-e * 1.7); }
        w += 0.3 * sin(vP.x * 3.1 + uT * 0.7) * sin(vP.y * 2.3 - uT * 0.5);
      #endif
      #ifdef BOWL
        w += 0.25 * sin(d * 13.0 - uT * 1.6);
      #endif
      vec3 col = w > 0.0 ? vec3(0.92, 0.97, 1.0) : vec3(0.04, 0.2, 0.22);
      gl_FragColor = vec4(mix(uCol, col, clamp(abs(w) * 0.5, 0.0, 0.9) * 0.4), max(uBase, clamp(abs(w) * 0.13, 0.0, 0.3)));
    }`;
  const ripple = (def, r0, dec, w, d, y, base, col, R) => { const geo = new THREE.PlaneGeometry(w, d); geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({ uniforms: { uT, uR0: { value: r0 }, uBase: { value: base }, uCol: { value: new THREE.Color(...col) } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      defines: { RDEC: dec.toFixed(2), [def]: 1 }, vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: RIP });
    const m = new THREE.Mesh(geo, mat); m.position.y = y; m.renderOrder = 2; if (R) { m.geometry.dispose(); m.geometry = new THREE.CircleGeometry(R, 40); m.geometry.rotateX(-Math.PI / 2); } g.add(m); return m; };
  const WW = p.pool ? p.pool[2] - p.pool[0] - 0.9 : 19, WD = p.pool ? p.pool[3] - p.pool[1] - 0.9 : 7;
  ripple('BASIN', 1.95, 0.55, WW, WD, 0.306, 0.0, [0.4, 0.62, 0.62]);                       // the basin (the water itself is the room's own surface under it)
  ripple('BOWL', 1.03, 2.0, 2.7, 2.7, 1.725, 0.9, [0.43, 0.63, 0.64], 1.32);                  // the lower bowl's water
  ripple('BOWL', 0.43, 2.5, 1.5, 1.5, 2.505, 0.9, [0.43, 0.63, 0.64], 0.7);                   // the upper bowl's water
  // the coping: a moulded lip round the basin's rim (two steps, overhanging the curb by 5 cm outside and 4 cm inside)
  if (p.pool) { const [x0, z0, x1, z1] = p.pool, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, wR = 0.45, Y = 0.42;
    for (const [grow, h, y] of [[0.05, 0.03, Y + 0.015], [0.015, 0.025, Y + 0.0425]]) {
      const ox0 = x0 - grow, ox1 = x1 + grow, oz0 = z0 - grow, oz1 = z1 + grow, ix0 = x0 + wR + 0.04 - grow * 0.5 + 0.0, ix1 = x1 - wR - 0.04 + grow * 0.5, iz0 = z0 + wR + 0.04 - grow * 0.5, iz1 = z1 - wR - 0.04 + grow * 0.5;
      const bx = (a0, b0, a1, b1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(a1 - a0, h, b1 - b0), trav); m.position.set((a0 + a1) / 2 - cx, y, (b0 + b1) / 2 - cz); root.add(m); };
      bx(ox0, oz0, ox1, iz0); bx(ox0, iz1, ox1, oz1); bx(ox0, iz0, ix0, iz1); bx(ix1, iz0, ox1, iz1);
    } }
  // registers with the viewer: the water's clock and the sphere that must be in view for the water to be drawn
  if (water) water.ctl = { x: p.x, y: 1.6, z: p.z, r: 10, update: t => { uT.value = t; } };
  return g;
}
