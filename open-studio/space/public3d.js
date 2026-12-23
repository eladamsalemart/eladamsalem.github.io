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
    const bake = new URLSearchParams(location.search).has('nobake') ? Promise.resolve(null)
    : Promise.race([fetch('data/museum/public/bake.json').then(r => (r.ok ? r.json() : null)).catch(() => null), new Promise(r => setTimeout(() => r(null), 4000))]);
  return shared = { env, grain, shadow, flow: flowNormal(THREE), loader: null, bake };
}

// (a grade on the baked colour: marble a little warmer and less white, as weathered stone (cooler since look p08: the key light warms it); the Thinker's bronze browner, less copper; the painted iron the near-black green of a street fountain)
const GRADE = { marble: 'diffuseColor.rgb *= vec3(0.95, 0.935, 0.9);',  painted: 'diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.33))), diffuseColor.rgb, 0.5) * 0.62;' };
// Marble is not a shiny skin: light goes a little way into the stone and comes out warm. Two cheap terms stand in for that (no extra pass, no texture):
// (1) where the direct light falls away (the shadow side, the turn of a form) the stone keeps a warm glow instead of going grey; (2) at a grazing view the
// edge of a form glows the same warm colour (a thin part, a finger or a nose, lets light through). The surface itself is rough (0.8), the sheen of the room
// is low: no plastic highlight.
// (p08 round 2: the bronzes rebased to one dark brown from the scan's own light and shade: its baked hue read copper and olive with green spots. The Porcellino keeps
// its polished snout (pol, the vertex colours' A) bright gold; the Thinker keeps only a faint dark patina deep in its recesses (the ORM map's curvature))
const REBASE = c => `float gL = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ); diffuseColor.rgb = vec3( ${c} ) * ( 0.55 + 1.3 * gL );`;
const gradeOf = (finish, tex) => finish === 'bronze' ? REBASE('0.085, 0.056, 0.03') + ' diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.62, 0.44, 0.2 ), smoothstep( 0.6, 0.95, pol ) );'
  : finish === 'verdigris' ? REBASE('0.15, 0.085, 0.038') + (tex ? ' { float cv = clamp( ( 0.75 - pm.g ) * 2.0, 0.0, 1.0 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.03, 0.045, 0.035 ), smoothstep( 0.3, 0.0, cv ) * 0.35 ); }' : '')
  : GRADE[finish] || '#include <alphamap_fragment>';
const SSS = 'float sL = dot( outgoingLight, vec3( 0.299, 0.587, 0.114 ) ); float sV = clamp( dot( normalize( normal ), normalize( vViewPosition ) ), 0.0, 1.0 );\n' +
  ' float sc = ( 1.0 - smoothstep( 0.04, 0.45, sL ) ) * 0.5 + pow( 1.0 - sV, 2.2 ) * 0.22;\n' +
  ' outgoingLight += diffuseColor.rgb * vec3( 0.5, 0.36, 0.27 ) * sc * 0.14; outgoingLight *= mix( vec3( 1.0 ), vec3( 1.04, 0.985, 0.93 ), 0.5 );\n#include <opaque_fragment>';
// the statue's material: PBR, its colour and polish from the vertices (A = polish: a polished patch turns to bright metal, smoother).
// With maps (the two finest levels: a normal map and an ORM map baked from the full-resolution scan, KTX2; studio/tools/artwork3d/blender_lod.py): the normal map gives back
// the scan's relief; R = fine occlusion (three applies it to the indirect light), G = roughness, B = metalness (both from curvature: worn high points polished metal,
// recesses rough and patinated; for marble B is the thickness instead: a thin part lets the warm light through). The convexity is read back from G (patina green in the
// recesses, copper on the worn high points) and the chips of painted iron from B (bare iron where the paint is chipped).
const MAPCOL = {
  bronze: 'float cx = clamp( ( 0.75 - pm.g ) * 2.0, 0.0, 1.0 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.06, 0.12, 0.09 ), smoothstep( 0.42, 0.08, cx ) * 0.4 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.25, 0.15, 0.07 ), smoothstep( 0.72, 1.0, cx ) * 0.22 );',
  painted: 'diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.2, 0.1, 0.055 ), smoothstep( 0.5, 0.9, pm.b ) * 0.6 ); diffuseColor.rgb *= 0.9 + 0.2 * pm.r;',
  marble: 'diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.40, 0.38, 0.34 ), smoothstep( 0.8, 0.2, pm.r ) * 0.4 );' };
MAPCOL.verdigris = MAPCOL.bronze + ' diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.07, 0.13, 0.10 ), 0.3 ) * 0.8;';       // (the Paris-garden cast: a darker, greener patina over all of it)
// The key light (look p08, 22.12: the owner wants the statues' light and shade as in the Blender render of the app's scene): the sun through the roof's openings, from
// the same direction as the floor's pools of light (synth.js hands it in, p.key), modelling the form: wrapped diffuse (wider for marble: light goes into the stone),
// a GGX highlight from the material's own roughness/metalness, held by the scan's occlusion (the ORM map's R near, the vertex colours far). Computed in the statues'
// own shader (no three.js light: the hall's other materials stay as they are; no draw, no shadow map); one view-space direction for all, set before a statue draws.
const KEY = { dir: { value: null }, col: { value: null }, world: null, selA: { value: null }, selB: { value: null }, vis0: { value: 1 }, softK: { value: 1 } };
// The statues' baked light (VISION-PLAN 1 (b), 22.12): design/museum-sky/blender/statue_bake.py bakes, in Cycles and in the shell bake's own scene (the roof with its openings, the
// piers, the pedestals), two things into every vertex of every level: `soft` (the sky and the bounce, as a ratio to the hall's hemisphere light the app already gives it) and the
// sun's visibility along the key light at each sun key (and the night's light from above). Nothing is lit twice: the hemisphere's (and the environment's) light is MULTIPLIED by
// soft, the key light by the visibility of the key it is snapped to (the bake's direction nearest synth.js's sun of the hour, as shell.js's sunKeyOf picks the floor's pools).
// Data: data/museum/public/bake.json + <level>.lm.bin (8 bytes a vertex, in the glb's order: soft/2, d09, d11, d13 | d15, g17, night, 0); two vertex attributes, no texture,
// no draw. ?nobake draws them as before.
const LMV = 'attribute vec4 lmA; attribute vec4 lmB; uniform vec4 uSelA; uniform vec4 uSelB; uniform float uVis0; varying float vLmSoft; varying float vLmVis;\n';
const LMF = 'varying float vLmSoft; varying float vLmVis; uniform float uSoftK;\n';
if (typeof window !== 'undefined') window.__statueKey = KEY;      // (tests/statue_key.cjs tints it to prove it lights the statues)
const keyFrag = (finish, tex) => `{ vec3 kN = normalize( normal ), kL = normalize( uKeyDir ), kV = normalize( vViewPosition ), kH = normalize( kL + kV );
  float kd = dot( kN, kL ), kw = ${finish === 'marble' ? '0.45' : '0.2'}, ndl = clamp( ( kd + kw ) / ( 1.0 + kw ), 0.0, 1.0 ), ndr = clamp( kd, 0.0, 1.0 );
  float kr = clamp( roughnessFactor, 0.12, 1.0 ), a2 = kr * kr * kr * kr, nh = clamp( dot( kN, kH ), 0.0, 1.0 ), dd = nh * nh * ( a2 - 1.0 ) + 1.0, D = min( a2 / ( 3.14159 * dd * dd ), 24.0 );
  vec3 F0 = mix( vec3( 0.04 ), diffuseColor.rgb, metalnessFactor ), F = F0 + ( 1.0 - F0 ) * pow( 1.0 - clamp( dot( kH, kV ), 0.0, 1.0 ), 5.0 );
  float kAO = KAO;
#ifdef LMBAKE
  kAO *= vLmVis;
#endif
  outgoingLight += uKeyCol * ${finish === 'marble' ? '0.8' : '1.0'} * kAO * ( diffuseColor.rgb * ( 1.0 - metalnessFactor ) * ndl + F * D * ndr * 0.25 ); }
#include <opaque_fragment>`.replace('KAO', tex ? 'clamp( pm.r * 1.2, 0.0, 1.0 )' : '1.0');
function statueMat(THREE, env, finish, tex, baked) {
  const F = { bronze: { metalness: 0.55, roughness: 0.5, envMapIntensity: 1.15 }, verdigris: { metalness: 0.62, roughness: 0.4, envMapIntensity: 1.2 },
    marble: { metalness: 0, roughness: 0.8, envMapIntensity: 0.07 }, painted: { metalness: 0.08, roughness: 0.42, envMapIntensity: 0.6 } }[finish] || {};
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMap: env, ...F });
  if (!KEY.world) { KEY.world = new THREE.Vector3(0.35, 0.8, 0.45).normalize(); KEY.dir.value = KEY.world.clone(); KEY.col.value = new THREE.Color(0, 0, 0); KEY.selA.value = new THREE.Vector4(); KEY.selB.value = new THREE.Vector4(); }
  if (tex) { m.normalMap = tex.normalMap; m.aoMap = m.roughnessMap = m.metalnessMap = tex.roughnessMap; m.roughness = 1; m.metalness = finish === 'bronze' || finish === 'verdigris' ? 0.5 : 1; if (finish === 'verdigris') { m.envMapIntensity = 0.85; m.roughness = 0.58; /* (p08 round 3: ~0.35-0.45 over the planes: warm highlights from the key) */ } m.normalScale.set(1, 1); if (finish === 'marble') m.aoMapIntensity = 1.6; }      // (marble: the folds' occlusion deeper, p08 round 2)
  if (baked) m.defines = { LMBAKE: '' };
  m.onBeforeCompile = sh => {
    sh.uniforms.uKeyDir = KEY.dir; sh.uniforms.uKeyCol = KEY.col;
    if (baked) {
      Object.assign(sh.uniforms, { uSelA: KEY.selA, uSelB: KEY.selB, uVis0: KEY.vis0, uSoftK: KEY.softK });
      sh.vertexShader = sh.vertexShader.replace('void main() {', LMV + 'void main() {\n vLmSoft = lmA.x * 2.0; vLmVis = clamp( dot( lmA, uSelA ) + dot( lmB, uSelB ) + uVis0, 0.0, 1.0 );');
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', LMF + 'void main() {')      // (the ambient as baked: after three's own occlusion, before the key is added)
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n { float lS = mix( 1.0, vLmSoft, uSoftK ); reflectedLight.indirectDiffuse *= lS; reflectedLight.indirectSpecular *= mix( 1.0, lS, 0.6 ); }');
    }
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform vec3 uKeyDir; uniform vec3 uKeyCol;\nvoid main() {')
      .replace('#include <opaque_fragment>', keyFrag(finish, tex))
      .replace('#include <color_fragment>', '#if defined( USE_COLOR_ALPHA )\n diffuseColor.rgb *= vColor.rgb; float pol = vColor.a;\n#elif defined( USE_COLOR )\n diffuseColor.rgb *= vColor; float pol = 0.0;\n#else\n float pol = 0.0;\n#endif' +
        (tex ? '\n vec4 pm = texture2D( roughnessMap, vRoughnessMapUv ); ' + MAPCOL[finish] : ''))
      .replace('#include <alphamap_fragment>', gradeOf(finish, tex))
      .replace('#include <roughnessmap_fragment>', tex ? 'float roughnessFactor = mix( roughness * pm.g, 0.22, pol );' : 'float roughnessFactor = mix( roughness, 0.22, pol );')
      .replace('#include <metalnessmap_fragment>', tex ? ( finish === 'marble' ? 'float metalnessFactor = 0.0;' : 'float metalnessFactor = mix( metalness * pm.b, 1.0, pol );' ) : 'float metalnessFactor = mix( metalness, 1.0, pol );');
    if (finish === 'marble') sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', tex ? SSS.replace('sc * 0.28', 'sc * 0.28 * ( 0.55 + 1.5 * ( 1.0 - pm.b ) )') : SSS);
  };
  m.customProgramCacheKey = () => 'public3d-key-' + finish + (tex ? '-maps' : '') + (baked ? '-lm' : '');
  return m;
}

// a pedestal: a stepped base, the die, a cornice (stone, real size) as ONE merged mesh (one draw call); `ext` widens it forward (+z) for the Porcellino's grate.
// shape 'octagon': the plan is an elongated octagon (chamfered corners), as the Porcellino's real base in the Loggia is, with a stepped foot, a moulded cornice, a
// bronze plaque on the front and a stone lip round the grate where the water lands (made in addWork).
function pedestal(THREE, K, U, g, w, d, h, stone, ext = 0, shape = 'box') {
  const col = new THREE.Color(stone === 'limestone' ? 0xe0d8c8 : 0xc9b79a).multiplyScalar(1.6), dark = new THREE.Color(0x3a2e1f), parts = []; let plaque = null;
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
    plaque = { fz, py0 };                                                                                // (the lettering is a canvas on the plaque's face, below)
  }
  const geo = U.mergeGeometries(parts.map(p => p.toNonIndexed ? (p.index ? p.toNonIndexed() : p) : p), false); parts.forEach(p => p.dispose());
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: K.grain, roughness: 0.9, metalness: 0, envMap: K.env, envMapIntensity: 0.7 });
  const mesh = new THREE.Mesh(geo, m); g.add(mesh);
  if (plaque) {                                                                                          // the plaque's lettering: cut letters, dark in a gold-brown face (a real inscription, not three bars)
    const c = document.createElement('canvas'); c.width = 512; c.height = 324; const x = c.getContext('2d');
    x.fillStyle = '#b08a4a'; x.fillRect(0, 0, 512, 324); for (let i = 0; i < 2600; i++) { const v = 150 + Math.random() * 40; x.fillStyle = `rgba(${v},${v * 0.78},${v * 0.42},0.35)`; x.fillRect(Math.random() * 512, Math.random() * 324, 1 + Math.random() * 2, 1); }
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#2b1d0c'; x.shadowColor = 'rgba(255,230,170,0.55)'; x.shadowOffsetY = 2; x.shadowBlur = 0;
    x.font = '600 50px Georgia, "Times New Roman", serif'; x.fillText('IL PORCELLINO', 256, 82);
    x.font = '400 36px Georgia, "Times New Roman", serif'; x.fillText('FONTANA DEL CINGHIALE', 256, 160);
    x.font = '500 40px Georgia, "Times New Roman", serif'; x.fillText('PIETRO TACCA  ·  1633', 256, 238);
    x.strokeStyle = 'rgba(43,29,12,0.7)'; x.lineWidth = 3; x.strokeRect(12, 12, 488, 300);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.19), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, metalness: 0.45, envMap: K.env, envMapIntensity: 0.8 }));
    pl.position.set(0, plaque.py0 + 0.095, plaque.fz + 0.0225); g.add(pl);
  }
  return m;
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

// ---- water (19.12, owner notes #70-73: "water looks bad: learn to make realistic flowing water"; research-water-scans.md A) ----
// A real fall is not a glass rod: it thins as it speeds up (r ~ 1/sqrt(v)), is glassy and smooth at the top, grows a travelling wobble and breaks into beads in its
// last third (Plateau-Rayleigh), is nearly clear face-on and bright only where it turns away from the eye (Fresnel), and carries streaks that run down it faster
// than its body. Where it lands: dark water reflecting the hall, rings with ripple normals, a foam ring, drops thrown up and a breath of mist.
// Cost: the tube is 40x8 quads, the two flow normals are ONE shared 256 px texture read twice, the splash is a plane and ONE Points draw (drops, mist and
// stray drops of the fall's last third, their flight computed in the vertex shader from a seed). No render target, no refraction pass.
const TBN = `mat3 wTBN( vec3 eye, vec3 N, vec2 uv ) { vec3 q0 = dFdx( eye ), q1 = dFdy( eye ); vec2 s0 = dFdx( uv ), s1 = dFdy( uv ); vec3 a = cross( q1, N ), b = cross( N, q0 );
  vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max( dot( T, T ), dot( B, B ) ); float k = d == 0.0 ? 0.0 : inversesqrt( d ); return mat3( T * k, B * k, N ); }`;

function flowNormal(THREE) {                        // a tileable normal map of running water (256 px): sums of integer-frequency waves, stretched a little, so it repeats without a seam
  const n = 256, h = new Float32Array(n * n), rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  for (let k = 0; k < 26; k++) {
    const fx = 1 + Math.floor(rnd() * 14), fy = Math.floor(rnd() * 5), ph = rnd() * 6.283, amp = 1 / Math.pow(1 + Math.hypot(fx, fy * 2), 1.15);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] += amp * Math.sin(6.283185 * (fx * x + fy * y) / n + ph);
  }
  const c = document.createElement('canvas'); c.width = c.height = n; const x2 = c.getContext('2d'), im = x2.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n], dy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x], i = (y * n + x) * 4, L = Math.hypot(dx * 3, dy * 3, 1);
    im.data[i] = (-dx * 3 / L * 0.5 + 0.5) * 255; im.data[i + 1] = (-dy * 3 / L * 0.5 + 0.5) * 255; im.data[i + 2] = (1 / L * 0.5 + 0.5) * 255; im.data[i + 3] = 255;
  }
  x2.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

function waterMat(THREE, K, uT, extra) {            // a clear, smooth, reflecting water on three's own standard material (so the shared environment, the hall's lights and the fog all apply)
  const m = new THREE.MeshStandardMaterial({ color: extra.color || 0x9db9c4, roughness: 0.05, metalness: 0, envMap: K.env, envMapIntensity: 1.7, transparent: true, depthWrite: false });
  const U = { uT, uFlow: { value: K.flow }, ...extra.uniforms };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWU; uniform float uT;\n' + (extra.vpars || '')).replace('#include <begin_vertex>', extra.vertex);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWU; uniform float uT; uniform sampler2D uFlow;\n' + TBN + '\n' + (extra.fpars || ''))
      .replace('#include <normal_fragment_maps>', extra.normal).replace('#include <opaque_fragment>', extra.alpha);
  };
  m.customProgramCacheKey = () => 'public3d-water-' + extra.key;
  return m;
}

function streamOf(THREE, K, from, to, r, uT, aer) {
  // the fall: a curved tube from `from` to `to` (a parabola), thinned and wobbled in the vertex shader, clear with a bright rim, two flow normals running down it
  const mid = from.clone().lerp(to, 0.5); mid.y = from.y + (to.y - from.y) * 0.32; mid.add(to.clone().sub(from).setY(0).multiplyScalar(0.18));
  const curve = new THREE.QuadraticBezierCurve3(from, mid, to), len = curve.getLength(), geo = new THREE.TubeGeometry(curve, 40, r, 8, false);
  const circ = 2 * Math.PI * r, mat = waterMat(THREE, K, uT, { key: 'jet', uniforms: { uR: { value: r }, uLen: { value: len }, uAer: { value: aer }, uA1: { value: Math.max(1, Math.round(circ / 0.05)) }, uA2: { value: Math.max(1, Math.round(circ / 0.034)) },
      uWK: { value: 2 * Math.PI * len / (9 * r) } },
    vpars: 'uniform float uR, uWK;',
    vertex: `float tq = uv.x; float sq = 1.0 / sqrt( 1.0 + 1.7 * tq ); sq *= 1.0 + 0.17 * smoothstep( 0.28, 1.0, tq ) * sin( tq * uWK - uT * 9.0 ) + 0.05 * sin( tq * uWK * 2.3 - uT * 15.0 ) * smoothstep( 0.5, 1.0, tq );
      vWU = uv; vec3 transformed = position + normal * uR * ( sq - 1.0 );`,
    fpars: 'uniform float uLen, uAer, uA1, uA2, uWK;',
    normal: `{ float tt = vWU.x; vec3 fa = texture2D( uFlow, vec2( vWU.y * uA1, tt * uLen / 0.28 - uT * 1.6 ) ).xyz * 2.0 - 1.0, fb = texture2D( uFlow, vec2( vWU.y * uA2 + 0.31, tt * uLen / 0.17 - uT * 2.5 ) ).xyz * 2.0 - 1.0;
      vec3 mapN = normalize( vec3( ( fa.xy + fb.xy ) * 0.7, 1.0 ) ); normal = normalize( wTBN( - vViewPosition, normal, vec2( vWU.y * uA1, tt * uLen ) ) * mapN ); }`,
    alpha: `float nv = clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 ), fr = pow( 1.0 - nv, 3.0 ), tt = vWU.x;
      float bead = 0.5 + 0.5 * sin( tt * uWK * 1.9 - uT * 13.0 ), brk = smoothstep( 0.55, 1.0, tt );
      float al = mix( 0.17, 0.92, fr ) * ( 1.0 - brk * 0.55 * pow( bead, 1.4 ) );
      al += uAer * 0.1 * smoothstep( 0.15, 1.0, tt ) * ( 0.5 + 0.5 * sin( tt * 61.0 + vWU.y * 19.0 - uT * 11.0 ) );
      al *= smoothstep( 0.0, 0.05, tt ); outgoingLight += vec3( 0.8, 0.9, 1.0 ) * pow( fr, 2.0 ) * 0.25;
      gl_FragColor = vec4( outgoingLight, clamp( al, 0.0, 1.0 ) );` });
  const m = new THREE.Mesh(geo, mat); m.renderOrder = 3; m.userData.bez = [from, mid, to]; return m;
}

function splashOf(THREE, K, at, R, uT, base, jet) {
  // where the fall lands: a round of dark water that reflects the hall, rings running out of the impact with their own ripple normals, a foam ring, drops thrown up,
  // a breath of mist (and the stray drops that leave the fall's last third)
  const geo = new THREE.CircleGeometry(R, 32); geo.rotateX(-Math.PI / 2);
  const mat = waterMat(THREE, K, uT, { key: 'basin', color: 0x1b292e, uniforms: { uR: { value: R } },
    vertex: 'vWU = position.xz; vec3 transformed = vec3( position );',
    fpars: 'uniform float uR;',
    normal: `{ vec2 p = vWU / uR; float d = length( p ), ph = d * 34.0 - uT * 6.5, env = exp( - d * 2.6 ); vec2 dir = d > 1e-3 ? p / d : vec2( 0.0 );
      float dh = ( 34.0 * cos( ph ) - 2.6 * sin( ph ) ) * env * 0.012 + ( 21.0 * cos( d * 21.0 - uT * 3.1 ) ) * env * 0.006;
      vec3 f1 = texture2D( uFlow, vWU * 5.0 + vec2( uT * 0.05, uT * 0.03 ) ).xyz * 2.0 - 1.0, f2 = texture2D( uFlow, vWU * 9.0 - vec2( uT * 0.04, - uT * 0.06 ) ).xyz * 2.0 - 1.0;
      vec2 g = dir * dh * 6.0 + ( f1.xy + f2.xy ) * 0.16 * ( 0.35 + d ); vec3 mapN = normalize( vec3( - g, 1.0 ) ); normal = normalize( wTBN( - vViewPosition, normal, vWU ) * mapN ); }`,
    alpha: `{ vec2 p = vWU / uR; float d = length( p ), edge = smoothstep( 1.0, 0.78, d );
      float nz = texture2D( uFlow, vWU * 14.0 + uT * 0.03 ).x;
      float foam = exp( - pow( ( d - 0.26 - 0.03 * sin( uT * 5.0 ) ) / 0.085, 2.0 ) ) * smoothstep( 0.4, 0.8, nz + 0.2 ) * 0.85 + exp( - d * d * 300.0 ) * 0.6 + 0.12 * smoothstep( 0.6, 0.95, d ) * smoothstep( 1.0, 0.8, d ) * nz;
      foam = clamp( foam, 0.0, 1.0 ); outgoingLight = mix( outgoingLight, vec3( 0.93, 0.96, 0.98 ) * 0.9, foam );
      gl_FragColor = vec4( outgoingLight, edge * clamp( ${base.toFixed(2)} + 0.45 * foam, 0.0, 1.0 ) ); }` });
  const m = new THREE.Mesh(geo, mat); m.position.copy(at); m.renderOrder = 2; m.material.polygonOffset = true; m.material.polygonOffsetFactor = -2; m.material.polygonOffsetUnits = -2;
  // drops (type 0, thrown up from the impact in a ballistic arc), mist (type 1, slow and wide), stray drops (type 2, falling along the last third of the jet)
  const N = 44, pos = new Float32Array(N * 3), A = new Float32Array(N * 4); let s = 3; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) { A.set([rnd(), rnd() * 6.283, rnd(), i < 28 ? 0 : i < 36 ? 1 : 2], i * 4); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('aS', new THREE.BufferAttribute(A, 4)); pg.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.3, 0), 1.2);
  const J = jet ? jet.map(v => v.clone().sub(at)) : [new THREE.Vector3(0, 0.5, 0), new THREE.Vector3(0, 0.25, 0), new THREE.Vector3()];
  const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT, uR: { value: R }, uScale: { value: 400 }, uP0: { value: J[0] }, uP1: { value: J[1] } },
    vertexShader: `attribute vec4 aS; uniform float uT, uR, uScale; uniform vec3 uP0, uP1; varying float vA;
      void main() { float ty = aS.w, ph = fract( aS.x + uT * ( ty < 0.5 ? 2.1 : ty < 1.5 ? 0.45 : 1.3 ) ), sz = 0.0, al = 0.0; vec3 p = vec3( 0.0 );
        if ( ty < 0.5 ) { float fl = ph / 0.42; if ( fl < 1.0 ) { float vy = 0.8 + 0.7 * aS.z, vh = uR * ( 0.7 + 1.6 * aS.z ), tau = fl * 2.0 * vy / 9.8; vec2 o = vec2( cos( aS.y ), sin( aS.y ) ) * uR * 0.22 * aS.z;
            p = vec3( o.x + cos( aS.y ) * vh * tau, vy * tau - 4.9 * tau * tau, o.y + sin( aS.y ) * vh * tau ); sz = 0.0085 * ( 1.0 - 0.4 * fl ); al = 0.8 * smoothstep( 1.0, 0.8, fl ); } }
        else if ( ty < 1.5 ) { vec2 o = vec2( cos( aS.y ), sin( aS.y ) ) * uR * ( 0.15 + 0.75 * aS.z ); p = vec3( o.x * ( 1.0 + ph * 0.5 ), 0.03 + 0.2 * ph * ( 0.6 + aS.z ), o.y * ( 1.0 + ph * 0.5 ) ); sz = 0.07 + 0.09 * ph; al = 0.07 * sin( 3.14159 * ph ); }
        else { float t = 0.72 + 0.28 * ph; vec3 q = ( 1.0 - t ) * ( 1.0 - t ) * uP0 + 2.0 * ( 1.0 - t ) * t * uP1; p = q + vec3( cos( aS.y ), 0.0, sin( aS.y ) ) * 0.012 * ( 0.4 + aS.z ) * ( 1.0 + 3.0 * ph ); sz = 0.0075; al = 0.55 * smoothstep( 0.0, 0.1, ph ) * smoothstep( 1.0, 0.9, ph ); }
        vec4 mv = modelViewMatrix * vec4( p, 1.0 ); vA = al; gl_PointSize = max( sz * uScale / max( - mv.z, 0.1 ), 0.0 ); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'varying float vA; void main() { float d = length( gl_PointCoord - 0.5 ); float a = smoothstep( 0.5, 0.12, d ) * vA; if ( a < 0.01 ) discard; gl_FragColor = vec4( vec3( 0.93, 0.96, 0.99 ), a ); }' });
  const pts = new THREE.Points(pg, pm); pts.renderOrder = 4; pts.frustumCulled = false;
  pts.onBeforeRender = (rr, sc, cam) => { const v = rr.getDrawingBufferSize(new THREE.Vector2()); pm.uniforms.uScale.value = v.y / (2 * Math.tan(cam.fov * Math.PI / 360)); };
  m.add(pts); return m;
}

export async function addWork({ THREE, renderer, root, p, water, mark, contact }) {
  const w = p.work, M = w.model, K = kit(THREE, renderer);
  if (!K.loader) {
    const [{ GLTFLoader }, { MeshoptDecoder }, U] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js'), import('three/addons/utils/BufferGeometryUtils.js')]);
    K.loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); K.U = U;
    try { K.loader.setKTX2Loader(await (await import('./texopt.js')).sharedKtx2(renderer)); } catch (e) { console.warn('public work: no KTX2 loader', e); }
  }
  const g = new THREE.Group(); g.name = 'public:' + w.id; root.add(g);
  const ped = w.pedestal, f = M.foot || [-0.3, -0.3, 0.3, 0.3], fw = f[2] - f[0], fd = f[3] - f[1], cx = (f[0] + f[2]) / 2, cz = (f[1] + f[3]) / 2;
  const pw = Math.max(0.6, fw + 0.3), pd = Math.max(0.6, fd + 0.3), ph = ped ? ped.h : 0, ext = w.water && w.water.from === 'mouth' ? 0.42 : 0;
  const stoneMat = ped ? pedestal(THREE, K, K.U, g, pw, pd, ph, ped.stone, ext, ped.shape) : null;
  if (contact) { const c = Math.cos(p.rot || 0), sn = Math.sin(p.rot || 0), oz = ext / 2, foot = ped && ped.shape === 'octagon' ? 0.62 : 0.18; contact.add({ x: p.x + oz * sn, z: p.z + oz * c, w: ped ? pw + foot : fw, d: ped ? pd + ext + foot : fd, rot: p.rot || 0, m: 0.5, k: 0.7 }); }      // (the merged contact shadow: space/contact.js, one draw for all)
  else { const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: K.shadow, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false }));
  sh.rotation.x = -Math.PI / 2; sh.scale.set((ped ? pw : fw) + 0.9, (ped ? pd + ext : fd) + 0.9, 1); sh.position.set(0, 0.004, ext / 2); sh.userData.kind = 'benchshade'; g.add(sh); }      // (grounds it: nothing floats)
  // the statue in three distance levels, all at one fit (the files are already in metres, the foot's centre at the origin)
  const H = (M.dims_m || [1, w.height_m, 1])[1], dz = w.dais && !ped ? w.dais : null, T = ph + H - (dz ? dz.sink - dz.h : 0), lod = new THREE.LOD(); lod.position.set(-cx, ph + (dz ? dz.h - dz.sink : 0), -cz); g.add(lod);
  if (dz) dais(THREE, K, K.U, g, dz.r, dz.h);
  const near = Math.max(5, 2.4 * T), midD = Math.max(14, 5 * T), mat = statueMat(THREE, K.env, M.patina === 'verdigris' ? 'verdigris' : M.finish);
  const BK = await K.bake, BW = BK && BK.works && BK.works[w.id];
  if (p.key && KEY.from !== JSON.stringify(p.key)) { KEY.from = JSON.stringify(p.key); KEY.world.set(...p.key.dir).normalize(); KEY.col.value.setRGB(...p.key.col);      // (the sun of the hour, synth.js: one for every statue, set when it changes)
    const sel = [0, 0, 0, 0, 0, 0, 0, 0]; let best = null, bd = 0.9;
    for (const k of (BK && BK.keys) || []) { const d = new THREE.Vector3(...k.dir).normalize().dot(KEY.world); if (d > bd) { bd = d; best = k; } }
    if (best) { sel[best.ch] = 1; KEY.world.set(...best.dir).normalize(); }      // (the key from the baked sun's own direction: its shadow and its light agree, as the floor's pools do)
    KEY.selA.value = new THREE.Vector4(...sel.slice(0, 4)); KEY.selB.value = new THREE.Vector4(...sel.slice(4)); KEY.vis0.value = best ? 0 : 1; KEY.snap = best ? best.key : null; }
  const keyView = cam => KEY.dir.value.copy(KEY.world).transformDirection(cam.matrixWorldInverse);
  // a level's baked light (statue_bake.py): its 8 bytes a vertex, fetched beside the glb; only if it was baked for this very file (the vertex count agrees)
  const lmOf = file => { const e = BW && BW[file]; return e ? fetch(M.dir + e.file).then(r => (r.ok ? r.arrayBuffer() : null)).then(b => (b && b.byteLength === e.n * 8 ? new Uint8Array(b) : null)).catch(() => null) : Promise.resolve(null); };
  const fin = M.patina === 'verdigris' ? 'verdigris' : M.finish, matL = {};
  const maps = {}, load = (file, dist) => Promise.all([K.loader.loadAsync(M.dir + file), lmOf(file)]).then(([gl, lm]) => { let mesh = null; gl.scene.traverse(o => { if (o.isMesh) { o.onBeforeRender = (r, s, cam) => keyView(cam); const t = o.material && o.material.normalMap ? o.material : null;
    const g = o.geometry, ok = lm && g.attributes.position.count * 8 === lm.length;
    if (ok) { const ib = new THREE.InterleavedBuffer(lm, 8); g.setAttribute('lmA', new THREE.InterleavedBufferAttribute(ib, 4, 0, true)); g.setAttribute('lmB', new THREE.InterleavedBufferAttribute(ib, 4, 4, true)); o.userData.lm = file; }
    (KEY.levels = KEY.levels || []).push([w.id, file, dist, !!ok]);
    o.material = t ? (ok ? (matL['m' + dist] = matL['m' + dist] || statueMat(THREE, K.env, fin, t, true)) : (maps[dist] = maps[dist] || statueMat(THREE, K.env, fin, t))) : ok ? (matL.plain = matL.plain || statueMat(THREE, K.env, fin, null, true)) : mat; mesh = mesh || o; } }); gl.scene.userData.kind = 'public'; lod.addLevel(gl.scene, dist); mark(); return mesh; });
  const [fine, mid, far] = M.levels;
  const farMesh = await load(far, midD).catch(e => { console.warn('public model', w.id, e); return null; });
  let fineAsked = false;
  // the middle level is drawn from 5+ m: no maps (its '.plain.glb' twin is the same mesh without the normal/ORM pair, 0.1-0.2 MB, not 0.4-1.2); only the finest, drawn within `near`, carries them (first frame 21.12)
  load(mid.replace(/\.glb$/, '.plain.glb'), near).catch(() => load(mid, near)).then(m => { if (!m) return;
    // the finest level only when a visitor comes near (its first frame drawn close asks for it): a phone holds the near level of what it stands by
    m.onBeforeRender = (r, s, cam) => { keyView(cam); if (fineAsked) return; const d = cam.getWorldPosition(new THREE.Vector3()).distanceTo(lod.getWorldPosition(new THREE.Vector3())); if (d < near) { fineAsked = true; load(fine, 0).catch(() => {}); } };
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
      const main = streamOf(THREE, K, from, to, dome ? 0.022 : 0.016, uT, dome ? 1 : 0); g.add(main); for (const [f, t] of jets) g.add(streamOf(THREE, K, f, t, 0.016, uT, 1));
      g.add(splashOf(THREE, K, to, dome ? 0.2 : 0.14, uT, 0.62, main.userData.bez));
      wet.push(g.localToWorld(from.clone().lerp(to, 0.5)));
      const bs = new THREE.Box3().setFromPoints(wet), c = bs.getCenter(new THREE.Vector3()), r = bs.getSize(new THREE.Vector3()).length() / 2 + 1.5;
      if (water) water.ctl = { x: c.x, y: c.y, z: c.z, r, update: t => { uT.value = t; } };
    }
    mark();
  }
  return g;
}
