// The museum's public works (15.12, the owner: the fountain "looks like an old computer game", delete it; in its place real works from art history):
// open-licence 3D scans of famous works that stand in public places, at their real size, on their pedestal, with water where the real one has water.
// Data: data/museum/public/works.json (made by studio/tools/artwork3d/build.py: the scan reduced to three distance levels, the light it catches
// (occlusion, with the ground) and its finish (bronze patina, weathered marble, painted iron) in the vertex colours; A = polished, e.g. the boar's snout).
// No texture is loaded: a phone pays only geometry (60-90k faces near, 20-30k mid, 5-8k far; meshopt-compressed, quantized on the GPU).
// One shared environment (a small PMREM of the hall's light: the roof's bright openings above, pale stone round) gives the bronze its sheen.
// The card a tap opens is a hotspot built by synth.js (spec.hotspots, kind 'work').

let shared = null;
const wet = [];                                                  // every stream in the room, drawn by ONE clock the viewer runs (water.ctl)

function kit(THREE, renderer) {
  if (shared) return shared;
  // the hall's light as an environment: an equirect canvas (bright sky in the roof's openings above, the warm pale stone of walls and floor round and below)
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#fbfcff'); g.addColorStop(0.3, '#e9e6df'); g.addColorStop(0.5, '#cfc8ba'); g.addColorStop(0.56, '#b9b1a2'); g.addColorStop(1, '#8f877a'); x.fillStyle = g; x.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 26; i++) { const px = Math.random() * 256, py = 4 + Math.random() * 26, r = 4 + Math.random() * 7, q = x.createRadialGradient(px, py, 0, px, py, r); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(px - r, py - r, 2 * r, 2 * r); }
  for (let i = 0; i < 9; i++) { const px = i * 29 + 6; x.fillStyle = 'rgba(70,64,56,0.35)'; x.fillRect(px, 52, 10, 20); }      // (the piers and the houses at eye level: the bronze's reflection is not a plain gradient)
  const eq = new THREE.CanvasTexture(c); eq.mapping = THREE.EquirectangularReflectionMapping; eq.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromEquirectangular(eq).texture; eq.dispose(); pm.dispose();
  // pedestal stone: one small grain shared by every pedestal; a soft contact shadow for the floor under each
  const sc = document.createElement('canvas'); sc.width = sc.height = 256; const s = sc.getContext('2d'); s.fillStyle = '#808080'; s.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) { const v = 118 + Math.random() * 24; s.fillStyle = `rgba(${v},${v},${v},0.5)`; s.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2); }
  for (let i = 0; i < 24; i++) { const px = Math.random() * 256, py = Math.random() * 256, r = 18 + Math.random() * 50, q = s.createRadialGradient(px, py, 0, px, py, r); q.addColorStop(0, 'rgba(60,55,50,0.035)'); q.addColorStop(1, 'rgba(60,55,50,0)'); s.fillStyle = q; s.fillRect(px - r, py - r, 2 * r, 2 * r); }
  const grain = new THREE.CanvasTexture(sc); grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.colorSpace = THREE.SRGBColorSpace;
  const dc = document.createElement('canvas'); dc.width = dc.height = 64; const d = dc.getContext('2d'), dg = d.createRadialGradient(32, 32, 4, 32, 32, 32); dg.addColorStop(0, 'rgba(0,0,0,0.5)'); dg.addColorStop(0.55, 'rgba(0,0,0,0.22)'); dg.addColorStop(1, 'rgba(0,0,0,0)'); d.fillStyle = dg; d.fillRect(0, 0, 64, 64);
  const shadow = new THREE.CanvasTexture(dc); shadow.colorSpace = THREE.SRGBColorSpace;
  return shared = { env, grain, shadow, loader: null };
}

// (a grade on the baked colour: marble a little warmer and less white, as weathered stone; the painted iron the near-black green of a street fountain)
const GRADE = { marble: 'diffuseColor.rgb *= vec3(0.95, 0.90, 0.82);', painted: 'diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.33))), diffuseColor.rgb, 0.5) * 0.62;' };
// Marble is not a shiny skin: light goes a little way into the stone and comes out warm. Two cheap terms stand in for that (no extra pass, no texture):
// (1) where the direct light falls away (the shadow side, the turn of a form) the stone keeps a warm glow instead of going grey; (2) at a grazing view the
// edge of a form glows the same warm colour (a thin part, a finger or a nose, lets light through). The surface itself is rough (0.8), the sheen of the room
// is low: no plastic highlight.
const SSS = 'float sL = dot( outgoingLight, vec3( 0.299, 0.587, 0.114 ) ); float sV = clamp( dot( normalize( normal ), normalize( vViewPosition ) ), 0.0, 1.0 );\n' +
  ' float sc = ( 1.0 - smoothstep( 0.04, 0.45, sL ) ) * 0.5 + pow( 1.0 - sV, 2.2 ) * 0.22;\n' +
  ' outgoingLight += diffuseColor.rgb * vec3( 0.55, 0.33, 0.22 ) * sc * 0.28; outgoingLight *= mix( vec3( 1.0 ), vec3( 1.04, 0.985, 0.93 ), 0.5 );\n#include <opaque_fragment>';
// the statue's material: PBR, its colour and polish from the vertices (A = polish: a polished patch turns to bright metal, smoother)
function statueMat(THREE, env, finish) {
  const F = { bronze: { metalness: 0.55, roughness: 0.5, envMapIntensity: 1.15 }, verdigris: { metalness: 0.62, roughness: 0.4, envMapIntensity: 1.2 },
    marble: { metalness: 0, roughness: 0.8, envMapIntensity: 0.32 }, painted: { metalness: 0.08, roughness: 0.42, envMapIntensity: 0.6 } }[finish] || {};
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMap: env, ...F });
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <color_fragment>', '#if defined( USE_COLOR_ALPHA )\n diffuseColor.rgb *= vColor.rgb; float pol = vColor.a;\n#elif defined( USE_COLOR )\n diffuseColor.rgb *= vColor; float pol = 0.0;\n#else\n float pol = 0.0;\n#endif')
      .replace('#include <alphamap_fragment>', GRADE[finish] || '#include <alphamap_fragment>')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( roughness, 0.22, pol );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix( metalness, 1.0, pol );');
    if (finish === 'marble') sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', SSS);
  };
  m.customProgramCacheKey = () => 'public3d-' + finish;
  return m;
}

// a pedestal: a stepped base, the die, a cornice (stone, real size) as ONE merged mesh (one draw call); `ext` widens it forward (+z) for the Porcellino's grate.
// shape 'octagon': the plan is an elongated octagon (chamfered corners), as the Porcellino's real base in the Loggia is, with a stepped foot, a moulded cornice, a
// bronze plaque on the front and a stone lip round the grate where the water lands (made in addWork).
function pedestal(THREE, K, U, g, w, d, h, stone, ext = 0, shape = 'box') {
  const col = new THREE.Color(stone === 'limestone' ? 0xe0d8c8 : 0xc9b79a).multiplyScalar(1.6), dark = new THREE.Color(0x3a2e1f), parts = [];
  const D = d + ext, zc = ext / 2, oct = shape === 'octagon';
  const slab = (sw, sd, y0, t, z = zc, c = 0, colr = col) => {                      // a chamfered-rectangle slab, y0 .. y0+t
    const x = sw / 2, y = sd / 2, k = Math.min(c, x * 0.9, y * 0.9), sp = new THREE.Shape();
    if (k > 0) sp.setFromPoints([[-x + k, -y], [x - k, -y], [x, -y + k], [x, y - k], [x - k, y], [-x + k, y], [-x, y - k], [-x, -y + k]].map(p => new THREE.Vector2(p[0], p[1])));
    else sp.setFromPoints([[-x, -y], [x, -y], [x, y], [-x, y]].map(p => new THREE.Vector2(p[0], p[1])));
    const geo = new THREE.ExtrudeGeometry(sp, { depth: t, bevelEnabled: false }); geo.rotateX(-Math.PI / 2); geo.translate(0, y0, z);
    const n = geo.attributes.position.count, cl = new Float32Array(n * 3); for (let i = 0; i < n; i++) { cl[i * 3] = colr.r; cl[i * 3 + 1] = colr.g; cl[i * 3 + 2] = colr.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(cl, 3)); parts.push(geo);
  };
  const base = Math.min(0.16, h * 0.18), corn = Math.min(0.14, h * 0.16), c = oct ? Math.min(0.3, Math.min(w, D) * 0.3) : 0;
  if (oct) slab(w + 0.62, D + 0.62, 0, 0.07, zc, c + 0.22);                                              // the step the base stands on
  slab(w + 0.18, D + 0.18, oct ? 0.07 : 0, base - (oct ? 0.07 : 0), zc, c + 0.06); slab(w + 0.08, D + 0.08, base, 0.05, zc, c + 0.02);
  slab(w, D, base + 0.05, h - base - corn - 0.05, zc, c);                                                  // the die
  slab(w + 0.06, D + 0.06, h - corn, 0.05, zc, c + 0.03); slab(w + 0.12, D + 0.12, h - corn + 0.05, corn - 0.05, zc, c + 0.06);
  if (oct) {
    const fz = zc + D / 2, py0 = h * 0.42, frame = new THREE.Color(0xa07a40).multiplyScalar(1.5), face = new THREE.Color(0xe0c27c).multiplyScalar(1.5), ink = new THREE.Color(0x5a4020);
    slab(0.36, 0.02, py0 - 0.02, 0.23, fz + 0.004, 0, frame);                                            // the bronze plaque on the front: a frame, a lighter face, three lines of lettering in relief
    slab(0.30, 0.03, py0, 0.19, fz + 0.006, 0, face);
    for (let k = 0; k < 3; k++) slab(k === 1 ? 0.2 : 0.24, 0.036, py0 + 0.03 + k * 0.05, 0.014, fz + 0.006, 0, ink);
  }
  const geo = U.mergeGeometries(parts.map(p => p.toNonIndexed ? (p.index ? p.toNonIndexed() : p) : p), false); parts.forEach(p => p.dispose());
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: K.grain, roughness: 0.9, metalness: 0, envMap: K.env, envMapIntensity: 0.7 });
  const mesh = new THREE.Mesh(geo, m); g.add(mesh); return m;
}

// a dais: the round stone a street fountain stands on (the Wallace fountains in Paris stand on a granite kerb round a paved disc). The statue is sunk into it,
// which also closes the ragged cut where the scan's ground was taken away. One merged mesh, one draw call.
function dais(THREE, K, U, g, R, h) {
  const ring = new THREE.Shape(); ring.absarc(0, 0, R, 0, Math.PI * 2, false); const hole = new THREE.Path(); hole.absarc(0, 0, R - 0.16, 0, Math.PI * 2, true); ring.holes.push(hole);
  const kerb = new THREE.ExtrudeGeometry(ring, { depth: h, bevelEnabled: false, curveSegments: 40 }), disc = new THREE.CylinderGeometry(R - 0.15, R - 0.15, h - 0.02, 40, 1, false);
  kerb.rotateX(-Math.PI / 2); disc.translate(0, (h - 0.02) / 2, 0);
  const paint = (geo, c) => { const g2 = geo.index ? geo.toNonIndexed() : geo, n = g2.attributes.position.count, cl = new Float32Array(n * 3); for (let i = 0; i < n; i++) { cl[i * 3] = c[0]; cl[i * 3 + 1] = c[1]; cl[i * 3 + 2] = c[2]; } g2.setAttribute('color', new THREE.BufferAttribute(cl, 3)); return g2; };
  const geos = [paint(kerb, [1.45, 1.42, 1.36]), paint(disc, [0.95, 0.93, 0.9])].map(q => { q.deleteAttribute('uv'); q.deleteAttribute('normal'); return q; });
  for (const q of geos) { const P = q.attributes.position, uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { uv[i * 2] = P.getX(i) * 1.5 + P.getY(i); uv[i * 2 + 1] = P.getZ(i) * 1.5 + P.getY(i); } q.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
  const geo = U.mergeGeometries(geos, false); geo.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: K.grain, roughness: 0.9, metalness: 0, envMap: K.env, envMapIntensity: 0.7 });
  g.add(new THREE.Mesh(geo, m));
}

function streamOf(THREE, from, to, r, uT) {
  // a thin fall of water: a curved tube from `from` to `to` (a parabola), streaks running down it at different speeds, brighter at the edges
  const mid = from.clone().lerp(to, 0.5); mid.y = from.y + (to.y - from.y) * 0.32; mid.add(to.clone().sub(from).setY(0).multiplyScalar(0.18));
  const curve = new THREE.QuadraticBezierCurve3(from, mid, to), geo = new THREE.TubeGeometry(curve, 24, r, 6, false);
  const mat = new THREE.ShaderMaterial({ uniforms: { uT }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main() { vUv = uv; vec4 w = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-w.xyz); gl_Position = projectionMatrix * w; }',
    fragmentShader: `uniform float uT; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      float h1(float n) { return fract(sin(n * 127.1 + 3.7) * 43758.5453); }
      void main() {
        float lane = floor(vUv.y * 6.0), sp = 2.6 + 1.6 * h1(lane), s = pow(sin((vUv.x * 9.0 - uT * sp + h1(lane + 3.0) * 7.0) * 3.1) * 0.5 + 0.5, 4.0);
        float rim = pow(1.0 - abs(dot(vN, vV)), 1.6);
        float a = clamp((0.78 + 0.3 * s) * (0.8 + 0.3 * rim), 0.0, 1.0) * smoothstep(0.0, 0.05, vUv.x) * (1.0 - 0.2 * smoothstep(0.75, 1.0, vUv.x));
        gl_FragColor = vec4(mix(vec3(0.9, 0.96, 1.0), vec3(1.0), s * 0.75 + rim * 0.4) * 1.15, a);
      }` });
  const m = new THREE.Mesh(geo, mat); m.renderOrder = 3; return m;
}

function splashOf(THREE, at, R, uT, base) {
  // where the fall lands: rings running out on a small round of water (or on a wet grate), the water dark and reflecting the hall
  const geo = new THREE.CircleGeometry(R, 32); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({ uniforms: { uT, uR: { value: R } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT, uR; varying vec2 vP;
      void main() { float d = length(vP) / uR, w = sin(d * 38.0 - uT * 7.0) * exp(-d * 3.2), e = smoothstep(1.0, 0.75, d);
        vec3 col = mix(vec3(0.10, 0.12, 0.12), vec3(0.85, 0.9, 0.92), clamp(w * 0.5 + 0.25 * (1.0 - d), 0.0, 1.0));
        gl_FragColor = vec4(col, e * (${base.toFixed(2)} + 0.35 * abs(w))); }` });
  const m = new THREE.Mesh(geo, mat); m.position.copy(at); m.renderOrder = 2; return m;
}

export async function addWork({ THREE, renderer, root, p, water, mark }) {
  const w = p.work, M = w.model, K = kit(THREE, renderer);
  if (!K.loader) {
    const [{ GLTFLoader }, { MeshoptDecoder }, U] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js'), import('three/addons/utils/BufferGeometryUtils.js')]);
    K.loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); K.U = U;
  }
  const g = new THREE.Group(); g.name = 'public:' + w.id; root.add(g);
  const ped = w.pedestal, f = M.foot || [-0.3, -0.3, 0.3, 0.3], fw = f[2] - f[0], fd = f[3] - f[1], cx = (f[0] + f[2]) / 2, cz = (f[1] + f[3]) / 2;
  const pw = Math.max(0.6, fw + 0.3), pd = Math.max(0.6, fd + 0.3), ph = ped ? ped.h : 0, ext = w.water && w.water.from === 'mouth' ? 0.42 : 0;
  const stoneMat = ped ? pedestal(THREE, K, K.U, g, pw, pd, ph, ped.stone, ext, ped.shape) : null;
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: K.shadow, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false }));
  sh.rotation.x = -Math.PI / 2; sh.scale.set((ped ? pw : fw) + 0.9, (ped ? pd + ext : fd) + 0.9, 1); sh.position.set(0, 0.004, ext / 2); sh.userData.kind = 'benchshade'; g.add(sh);      // (grounds it: nothing floats)
  // the statue in three distance levels, all at one fit (the files are already in metres, the foot's centre at the origin)
  const H = (M.dims_m || [1, w.height_m, 1])[1], dz = w.dais && !ped ? w.dais : null, T = ph + H - (dz ? dz.sink - dz.h : 0), lod = new THREE.LOD(); lod.position.set(-cx, ph + (dz ? dz.h - dz.sink : 0), -cz); g.add(lod);
  if (dz) dais(THREE, K, K.U, g, dz.r, dz.h);
  const near = Math.max(5, 2.4 * T), midD = Math.max(14, 5 * T), mat = statueMat(THREE, K.env, M.patina === 'verdigris' ? 'verdigris' : M.finish);
  const load = (file, dist) => K.loader.loadAsync(M.dir + file).then(gl => { let mesh = null; gl.scene.traverse(o => { if (o.isMesh) { o.material = mat; mesh = mesh || o; } }); gl.scene.userData.kind = 'public'; lod.addLevel(gl.scene, dist); mark(); return mesh; });
  const [fine, mid, far] = M.levels;
  const farMesh = await load(far, midD).catch(e => { console.warn('public model', w.id, e); return null; });
  let fineAsked = false;
  load(mid, near).then(m => { if (!m) return;
    // the finest level only when a visitor comes near (its first frame drawn close asks for it): a phone holds the near level of what it stands by
    m.onBeforeRender = (r, s, cam) => { if (fineAsked) return; const d = cam.getWorldPosition(new THREE.Vector3()).distanceTo(lod.getWorldPosition(new THREE.Vector3())); if (d < near) { fineAsked = true; load(fine, 0).catch(() => {}); } };
  }).catch(() => {});
  // water: where the real one has it, from the model itself (the boar's mouth; the line under the Wallace dome)
  if (w.water && farMesh) {
    const uT = wet.uT || (wet.uT = { value: 0 }); farMesh.geometry.computeBoundingBox(); farMesh.updateWorldMatrix(true, false);
    const P = farMesh.geometry.attributes.position, v = new THREE.Vector3(), toG = pt => g.worldToLocal(farMesh.localToWorld(pt.clone()));
    let from = null, to = null; const jets = [];
    if (w.water.from === 'mouth') {                // the mouth: the most forward point of the head (+z faces the visitor), a little under and behind the snout's tip
      let best = -1e9; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); if (v.y > H * 0.45 && v.z > best) { best = v.z; from = v.clone(); } }
      if (from) { from.y -= 0.07; from.z -= 0.035; from = toG(from); to = new THREE.Vector3(from.x, ph + 0.012, Math.max(from.z + 0.06, (pd / 2) + ext * 0.45)); }
      const grate = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.26), new THREE.MeshStandardMaterial({ color: 0x1a1714, roughness: 0.35, metalness: 0.6, envMap: K.env })); grate.rotation.x = -Math.PI / 2; if (to) grate.position.set(to.x, ph + 0.004, to.z); g.add(grate);
      if (to && stoneMat && ped.shape === 'octagon') {                // a stone lip round the grate (a frame with a hole, one mesh): the water lands in a basin, not on a flat top
        const o = new THREE.Shape(); o.setFromPoints([[-0.25, -0.2], [0.25, -0.2], [0.25, 0.2], [-0.25, 0.2]].map(p => new THREE.Vector2(p[0], p[1])));
        const hole = new THREE.Path(); hole.setFromPoints([[-0.17, -0.12], [-0.17, 0.12], [0.17, 0.12], [0.17, -0.12]].map(p => new THREE.Vector2(p[0], p[1]))); o.holes.push(hole);
        const fg = new THREE.ExtrudeGeometry(o, { depth: 0.035, bevelEnabled: false }); fg.rotateX(-Math.PI / 2);
        const n = fg.attributes.position.count, cl = new Float32Array(n * 3).fill(1.25); fg.setAttribute('color', new THREE.BufferAttribute(cl, 3));
        const fr = new THREE.Mesh(fg, stoneMat); fr.position.set(to.x, ph, to.z); g.add(fr);
      }
    } else {                                         // under a dome: rays up the axis (and round it) find the dome's underside, rays down find the basin; one jet each
      const rc = new THREE.Raycaster(), dirUp = new THREE.Vector3(0, 1, 0), dirDn = new THREE.Vector3(0, -1, 0); g.updateWorldMatrix(true, true); farMesh.updateMatrixWorld(true);
      // (the scan's own coordinates are quantized integers under a node scale: rays are cast in WORLD metres, from the statue's axis, found through the LOD group's frame)
      for (const [ox, oz] of [[0, 0], [0.06, 0], [-0.03, 0.052], [-0.03, -0.052]]) {
        const o0 = lod.localToWorld(new THREE.Vector3(ox, H * 0.62, oz)); rc.set(o0, dirUp); const up = rc.intersectObject(farMesh, false)[0]; rc.set(o0, dirDn); const dn = rc.intersectObject(farMesh, false)[0];
        if (up && dn) { const f = g.worldToLocal(up.point.clone()).add(new THREE.Vector3(0, -0.01, 0)), t = g.worldToLocal(dn.point.clone()).add(new THREE.Vector3(0, 0.01, 0)); if (!from) { from = f; to = t; } else jets.push([f, t]); }
      }
    }
    if (from && to) {
      const dome = w.water.from !== 'mouth';
      g.add(streamOf(THREE, from, to, dome ? 0.034 : 0.016, uT)); for (const [f, t] of jets) g.add(streamOf(THREE, f, t, 0.024, uT));
      g.add(splashOf(THREE, to, dome ? 0.2 : 0.14, uT, 0.5));
      wet.push(g.localToWorld(from.clone().lerp(to, 0.5)));
      const bs = new THREE.Box3().setFromPoints(wet), c = bs.getCenter(new THREE.Vector3()), r = bs.getSize(new THREE.Vector3()).length() / 2 + 1.5;
      if (water) water.ctl = { x: c.x, y: c.y, z: c.z, r, update: t => { uT.value = t; } };
    }
    mark();
  }
  return g;
}
