// The tropical garden round the museum (ROADMAP 19): a wet stone terrace, a lawn and planted beds painted once, and then palms, bananas,
// monstera, ferns, heliconia, shrubs and hanging vines as INSTANCED cards cut from one atlas (blender/foliage_atlas.py renders it, with
// procedural leaves, into data/rooms/outside/tropics.webp: 4 x 3 cells of 512 px). Palm trunks are one instanced low-poly cylinder.
// A phone pays one draw call per kind (about 14 in all) and a few hundred small alpha-tested quads: no leaf geometry, no sorting.
// Everything is flat-lit by the atlas's own baked light and tinted by the visitor's hour; a distance haze (the sky's horizon colour) lifts
// the far plants into the humid air.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x, y) => { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return hash(ix, iy) * (1 - u) * (1 - v) + hash(ix + 1, iy) * u * (1 - v) + hash(ix, iy + 1) * (1 - u) * v + hash(ix + 1, iy + 1) * u * v; };
const fbm = (x, y) => vnoise(x, y) * 0.6 + vnoise(x * 2.3 + 7, y * 2.3 - 3) * 0.3 + vnoise(x * 5.1 - 11, y * 5.1 + 5) * 0.1;

// the woods' atlas and its table (data/rooms/outside/woods): null when either is missing or the GPU has no compressed format (the old forest then)
async function loadWoods(renderer) {
  try {
    const base = new URL('../data/rooms/outside/woods/', import.meta.url).href, meta = await (await fetch(base + 'woods.json')).json();
    const k = await (await import('./texopt.js')).sharedKtx2(renderer), tex = await k.loadAsync(base + meta.atlas);
    tex.userData.bytes = (tex.mipmaps || []).reduce((n, m) => n + (m.data ? m.data.byteLength : 0), 0); tex.userData.src = 'woods';
    return { meta, tex };
  } catch (e) { console.warn('woods', e); return null; }
}

export async function addTropics({ THREE, scene, o, env, hazeRGB, hazeVec, loadTex, mark, phone, renderer, life }) {
  const [CX, CZ] = o.centre, [HX, HZ] = o.hall, ent = o.entrance || [43, 53];
  const tint = new THREE.Color(...env.tint.map(v => Math.pow(v, 1.05)));
  const WOODS = renderer && !/[?&]oldwoods/.test(location.search) ? loadWoods(renderer) : null;      // (fetched while the garden is laid out)
  const haze = hazeVec || new THREE.Vector3(...hazeRGB.map(v => v / 255));      // (shared with outdoors.js, which sets it: the photographed sky retints it)
  // distance from the hall's footprint (0 on the glass, positive outside)
  const dist = (x, z) => { const dx = Math.max(-x, x - HX, 0), dz = Math.max(-z, z - HZ, 0); return Math.hypot(dx, dz); };
  // the path from the way in (garden-1223, p09): straight across the court, then it narrows and winds away into the woods; ONE line read by the land,
  // the ground's painting, the ground's shader (the same formula in GLSL below), and everything that keeps off it (clearPath: plants, the 3D bed, the woods)
  const PC = (ent[0] + ent[1]) / 2, sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const pathX = z => { const dz = z - HZ; return PC + 4.5 * sstep(10, 34, dz) * Math.sin(dz * 0.11 - 1.1); };
  const pathW = z => 3.6 - 1.7 * sstep(5, 20, z - HZ);
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  // --- the wind: slow gusts travelling over the garden, a quicker flutter per plant; a vertex moves by aBend (metres, grows toward the tip), up/down and a little sideways
  const uT = { value: 0 }, SUN = new THREE.Vector3(Math.sin(env.az) * Math.cos(env.elev * Math.PI / 180), Math.sin(Math.max(env.elev, 5) * Math.PI / 180), -Math.cos(env.az) * Math.cos(env.elev * Math.PI / 180)).normalize();
  const WIND = `
#ifdef USE_INSTANCING
  vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
#else
  vec3 ip = vec3(0.0);
#endif
  // a light breeze (ROADMAP 19, owner 29.11: the plants moved far too much): tips move a few cm, slowly; a gentle gust only now and then;
  // every plant has its own phase from its place (a hash of its position), so neighbours never move together
  float hp = fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831;
  float gust = smoothstep(0.55, 1.0, sin(uTime * 0.19 + ip.x * 0.045 + ip.z * 0.03) * 0.5 + 0.5), ph = hp;
  float fl = sin(uTime * 0.85 + ph) * 0.8 + sin(uTime * 1.5 + ph * 1.9 + position.x * 2.0) * 0.2;
  float wk = (0.22 + 0.78 * gust) * 0.33;
  transformed.y += fl * aBend * wk;
  transformed.z += sin(uTime * 0.7 + ph * 1.3) * aBend * 0.5 * wk;
  float sc0 = length(vec3(instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2]));
  vAO = 0.50 + 0.62 * smoothstep(0.0, 2.6, max(transformed.y, 0.0) * sc0);
  vHue = sin(hp);
`;
  // crowns (no extra texture reads): value rises steeply with height (dark undersides, lit tops), a card turned edge-on to the sun is a little darker than one facing it,
  // and a rim of warm light grows on the upper crown when the visitor looks toward the sun (one dot product per vertex; the card's normal comes from its own corner positions)
  const TREE_V = `
  float hy = smoothstep(0.05, 0.9, position.y);
  vec3 cn = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * vec3(-position.z, 0.0, position.x));
  float sd = abs(dot(cn, normalize(vec3(uSun.x, 0.0, uSun.z) + vec3(1e-4))));
  vAO = (0.33 + 0.74 * hy) * (0.80 + 0.26 * smoothstep(0.0, 0.5, length(position.xz) * 2.0)) * (0.82 + 0.30 * sd);
  vec3 vd = normalize((modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz - cameraPosition);
  vRim = pow(max(dot(vd, uSun), 0.0), 2.0) * smoothstep(0.35, 0.95, position.y);
`;
  // --- the haze: every outdoor material mixes toward the sky's horizon colour with distance (and is lifted a little low down)
  const hazy = (mat, opts = {}) => {
    mat.onBeforeCompile = sh => {
      sh.uniforms.uHaze = { value: haze }; sh.uniforms.uNear = { value: opts.near || 28 }; sh.uniforms.uFar = { value: opts.far || 190 };
      if (opts.detail) { sh.uniforms.uDetail = { value: opts.detail }; sh.uniforms.uGravel = { value: opts.gravel }; sh.uniforms.uPath = { value: new THREE.Vector3((ent[0] + ent[1]) / 2, HZ, 0) }; }
      sh.uniforms.uTime = uT; sh.uniforms.uSun = { value: SUN }; sh.uniforms.uSunK = { value: env.day };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vDist;\nvarying vec2 vW;' + (opts.wind ? '\nuniform float uTime; uniform vec3 uSun; attribute float aBend; varying float vAO; varying float vHue; varying float vRim;' : '') + (opts.lit ? '\nvarying vec3 vN;' : ''))
        .replace('#include <begin_vertex>', '#include <begin_vertex>' + (opts.wind ? (opts.noAO ? WIND.replace(/vAO = .*;/, 'vAO = 1.0;') : opts.tree ? WIND.replace(/vAO = .*;/, TREE_V) : WIND) : ''))
        .replace('#include <project_vertex>', '#include <project_vertex>' + (opts.lit ? '\n#ifdef USE_INSTANCING\n vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);\n#else\n vN = normalize(mat3(modelMatrix) * normal);\n#endif' : '') + '\nvDist = length(mvPosition.xyz);\n#ifdef USE_INSTANCING\n vW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xz;\n#else\n vW = (modelMatrix * vec4(transformed, 1.0)).xz;\n#endif');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDist;\nvarying vec2 vW;\nuniform vec3 uHaze; uniform float uNear; uniform float uFar;' + (opts.detail ? '\nuniform sampler2D uDetail; uniform sampler2D uGravel; uniform vec3 uPath;' : '') + (opts.wind ? '\nvarying float vAO; varying float vHue; varying float vRim;' : '') + (opts.lit ? '\nvarying vec3 vN; uniform vec3 uSun; uniform float uSunK;' : opts.tree ? '\nuniform float uSunK;' : ''))
        .replace('#include <map_fragment>', '#include <map_fragment>' + (opts.wind ? '\ndiffuseColor.rgb *= vAO;' + (opts.noAO ? '' : '\n{ float lu0 = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); diffuseColor.rgb = mix(vec3(lu0), diffuseColor.rgb, 0.80) * vec3(1.0, 0.985, 0.95); }') : '') + '' + (opts.lit ? '\n{ vec3 nn = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0); float d = dot(nn, uSun); diffuseColor.rgb *= 1.0 + uSunK * (0.62 * max(d, 0.0) - 0.28); diffuseColor.rgb += uSunK * max(-d, 0.0) * vec3(0.05, 0.10, 0.012) * (0.4 + diffuseColor.g); }' : '') + (opts.detail ? `
{ // photographic grass (CC0, ambientCG Grass001) at three scales, two of the coarse ones mixed by a slow mask so the tile never reads; gravel on the path, its edge broken by the grass
  float k = clamp(1.0 - vDist / 75.0, 0.0, 1.0); vec2 q = vW;
  float mm = smoothstep(0.30, 0.70, sin(q.x * 0.11 + 1.3) * sin(q.y * 0.093 + 0.4) * 0.5 + 0.5);
  vec3 cA = texture2D(uDetail, q / 3.1).rgb, cB = texture2D(uDetail, mat2(0.8, 0.6, -0.6, 0.8) * q / 2.3 + 0.37).rgb, fi = texture2D(uDetail, q / 0.8).rgb;
  vec3 dd = mix(cA, cB, mm) * 0.55 + fi * 0.45;
  float pz0 = q.y - uPath.y, pcx = uPath.x + 4.5 * smoothstep(10.0, 34.0, pz0) * sin(pz0 * 0.11 - 1.1), phw = 3.6 - 1.7 * smoothstep(5.0, 20.0, pz0), pe = 1.4 - 0.6 * smoothstep(5.0, 20.0, pz0);
  float pw = abs(q.x - pcx), pk = pz0 > 0.0 ? clamp(1.0 - (pw - phw) / pe, 0.0, 1.0) * clamp(1.0 - (pz0 - 70.0) / 30.0, 0.0, 1.0) : 0.0;
  pk = smoothstep(0.40, 0.60, pk + (cA.g - 0.5) * 0.7 * step(0.001, pk) * (1.0 - pk * 0.5));
  vec3 gt = texture2D(uGravel, q / 1.5).rgb * 0.6 + texture2D(uGravel, q / 0.42).rgb * 0.4;
  vec3 det = dd * 2.05; float wet = 0.0;
  if (pk > 0.001) {      // (only the path's own pixels pay for the stones)
    vec2 sp = q / 0.85, ci = floor(sp), fp = fract(sp); float f1 = 8.0, f2 = 8.0; vec2 id = ci;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(float(i), float(j)), h = fract(sin(vec2(dot(ci + o, vec2(127.1, 311.7)), dot(ci + o, vec2(269.5, 183.3)))) * 43758.5453);
      vec2 dv = o + 0.15 + 0.7 * h - fp; float dl = dot(dv, dv); if (dl < f1) { f2 = f1; f1 = dl; id = ci + o; } else if (dl < f2) f2 = dl; }
    float joint = smoothstep(0.02, 0.10, sqrt(f2) - sqrt(f1)), tone = 0.78 + 0.34 * fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
    float grain = dot(gt, vec3(0.333)) * 2.0;
    vec3 stone = vec3(tone, tone * 0.985, tone * 0.95) * mix(1.0, grain, 0.55);
    stone = mix(vec3(0.30, 0.36, 0.22), stone, joint);                     // (moss and soil in the joints)
    wet = joint * smoothstep(0.35, 0.65, texture2D(uDetail, q / 9.0).g + (fract(sin(dot(id, vec2(7.13, 3.71))) * 9631.7) - 0.5) * 0.5);
    det = mix(det, stone * 2.0 * (1.0 - 0.22 * wet), pk); wet *= pk;
  }
  diffuseColor.rgb *= mix(vec3(1.0), det, 0.25 + 0.75 * k);
  diffuseColor.rgb = mix(diffuseColor.rgb, uHaze * 0.9, wet * 0.30 * smoothstep(3.0, 26.0, vDist));      // (a wet stone holds the sky at a grazing look)
}` : ''))
        .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>' + (opts.tree ? '\ndiffuseColor.rgb *= vec3(1.0 + 0.06 * vHue, 1.0 + 0.02 * vHue, 1.0 - 0.08 * vHue); diffuseColor.rgb += uSunK * 0.12 * smoothstep(0.7, 1.1, vAO) * vec3(0.55, 0.50, 0.20) + uSunK * vRim * 0.26 * (0.4 + diffuseColor.g) * vec3(0.62, 0.55, 0.22);' : ''))
        .replace('#include <dithering_fragment>', 'float hz = smoothstep(uNear, uFar, vDist) * 0.88;\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, hz);\n#include <dithering_fragment>');
    };
    mat.customProgramCacheKey = () => 'haze' + (opts.detail ? 'd' : '') + (opts.wind ? 'w' : '') + (opts.lit ? 'l' : '') + (opts.noAO ? 'n' : '') + (opts.tree ? 't' : '');
    return mat;
  };

  // --- the land: gentle mounds and hollows that grow with the distance from the glass (flat on the terrace and along the path), and a pond
  // east of the hall in a bowl whose banks rise above the water. H is sampled from one coarse grid (bilinear) by the ground, the plants and the light.
  const SPAN = 300, GN = 256, GS = SPAN / GN, POND = { x: HX + 27, z: 27, rx: 13, rz: 8.5 };
  // the sightline: a corridor from the east glass to the pond where the ground is levelled and the planting is thin and low (a visitor inside the hall sees the water)
  const sight = (px, pz) => { const u = clamp(1 - Math.max(0, px - 112) / 6, 0, 1) * clamp((px - 92) / 3, 0, 1), hw = 6 + clamp((px - 96) / 16, 0, 1) * 8, w = clamp(1 - (Math.abs(pz - POND.z) - hw) / 5, 0, 1); return u * w; };
  const pondQ = (px, pz) => Math.hypot((px - POND.x) / POND.rx, (pz - POND.z) / POND.rz);
  const heightRaw = (px, pz) => {
    const d = dist(px, pz), q = pondQ(px, pz), pw = Math.abs(px - pathX(pz)), flat = pz > HZ ? clamp((pw - pathW(pz) - 1.4) / 9, 0, 1) : 1;
    const m = clamp((fbm(px / 23 + 3, pz / 23 - 8) - 0.40) * 2.2, 0, 1), amp = clamp((d - 7) / 34, 0, 1) * 5.2;
    const bank = q < 1.3 ? -0.7 + 1.1 * clamp((q - 0.7) / 0.6, 0, 1) : 0.4 * clamp(1 - (q - 1.3) / 1.2, 0, 1);
    return m * amp * flat * clamp((q - 1.3) / 1.6, 0, 1) * (1 - 0.92 * sight(px, pz)) + bank;
  };
  const HG = new Float32Array((GN + 1) * (GN + 1));
  // (the land and the ground's painting are a few million noise samples: done in slices of ~12 ms, so the walk never freezes while the garden grows; first frame 22.12)
  let sliceAt = performance.now();
  const breathe = async () => { if (performance.now() - sliceAt > 12) { await new Promise(r => setTimeout(r, 0)); sliceAt = performance.now(); } };
  for (let j = 0; j <= GN; j++) { for (let i = 0; i <= GN; i++) HG[j * (GN + 1) + i] = heightRaw(CX - SPAN / 2 + i * GS, CZ - SPAN / 2 + j * GS); await breathe(); }
  const HsRaw = (px, pz) => {
    const flat = clamp((Math.hypot(Math.max(27 - px, px - 50, 0), Math.max(85 - pz, pz - 91, 0)) - 4.5) / 4, 0, 1);      // (the ground lies flat under the garden chapel and its forecourt)
    const u = clamp((px - (CX - SPAN / 2)) / GS, 0, GN - 0.001), v = clamp((pz - (CZ - SPAN / 2)) / GS, 0, GN - 0.001), i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, W = GN + 1;
    return flat * (HG[j * W + i] * (1 - fu) * (1 - fv) + HG[j * W + i + 1] * fu * (1 - fv) + HG[(j + 1) * W + i] * (1 - fu) * fv + HG[(j + 1) * W + i + 1] * fu * fv);
  };

  // --- the ground: a macro painting (lawn, planted beds, the path from the entrance) under a fine grass detail that is mixed in near the eye
  const MP = 1024, g = canvas(MP, MP), x = g.getContext('2d');
  {
    const id = x.createImageData(MP, MP), d = id.data, w2c = (i, j) => [CX - SPAN / 2 + (i + 0.5) / MP * SPAN, CZ - SPAN / 2 + (j + 0.5) / MP * SPAN];
    for (let j = 0; j < MP; j++, await breathe()) for (let i = 0; i < MP; i++) {
      const [wx, wz] = w2c(i, j), dd = dist(wx, wz), n = fbm(wx / 18, wz / 18), n2 = fbm(wx / 5 + 40, wz / 5), bed = clamp((fbm(wx / 9 + 90, wz / 9) - 0.46) * 9, 0, 1) * clamp((60 - dd) / 40, 0, 1) * clamp(dd - 3, 0, 1);
      // lush, slightly yellow-green lawn with big soft patches; beds of dark humus where the planting is thickest
      // (the photographed grass below is averaged out beyond ~3 m, so the lawn's own painting carries the mid-distance: tufts every ~1.7 m, dry yellow patches every ~7 m)
      const n3 = fbm(wx / 1.7 + 11, wz / 1.7), n4 = fbm(wx / 7 - 20, wz / 7 + 9), tuft = 0.80 + n3 * 0.46, dry = clamp((n4 - 0.52) * 4.5, 0, 1) * 0.55;
      let r = (48 + n * 30 + n2 * 12) * tuft + dry * 44, gg = (92 + n * 40 + n2 * 16) * tuft + dry * 18, b = (30 + n * 14) * tuft - dry * 6;
      r = r * (1 - bed) + (46 + n2 * 14) * bed; gg = gg * (1 - bed) + (50 + n2 * 14) * bed; b = b * (1 - bed) + (34 + n2 * 8) * bed;
      // the path from the way in: grey stone flags (drawn in the shader) fading into the lawn, 7 m wide across the court, 4 m where it winds into the woods
      const pw = Math.abs(wx - pathX(wz)), pe = 1.4 - 0.6 * sstep(5, 20, wz - HZ), pk = wz > HZ ? clamp(1 - (pw + (n3 - 0.5) * 1.6 * pe - pathW(wz)) / pe, 0, 1) * clamp(1 - (wz - HZ - 70) / 30, 0, 1) : 0;
      const pv = (n3 - 0.5) * 30 + n2 * 14; r = r * (1 - pk) + (118 + pv) * pk; gg = gg * (1 - pk) + (117 + pv) * pk; b = b * (1 - pk) + (110 + pv) * pk;
      // wet mud round the pond, then the light of a low sun on the mounds (a slope facing it is lighter, the lee side darker)
      const mq = pondQ(wx, wz), mud = clamp((1.6 - mq) / 0.5, 0, 1) * (0.6 + n2 * 0.4); r = r * (1 - mud) + (62 + n2 * 22) * mud; gg = gg * (1 - mud) + (52 + n2 * 18) * mud; b = b * (1 - mud) + (36 + n2 * 10) * mud;
      const sl = clamp((HsRaw(wx - 1.6, wz - 1.6) - HsRaw(wx + 1.6, wz + 1.6)) * 0.2, -0.4, 0.4) + 1; r *= sl; gg *= sl; b *= sl;
      const k = (j * MP + i) * 4; d[k] = r; d[k + 1] = gg; d[k + 2] = b; d[k + 3] = 255;
    }
    x.putImageData(id, 0, 0);
  }
  const macro = new THREE.CanvasTexture(g); macro.colorSpace = THREE.SRGBColorSpace; macro.anisotropy = 4;
  // CC0 photographs (ambientCG, see data/rooms/outside/ground/CREDITS.md), luminance-normalised so they only modulate the macro painting
  const gdir = new URL('../data/rooms/outside/ground/', import.meta.url).href;
  const gtex = (f, wrap = true) => new Promise(res => new THREE.TextureLoader().load(gdir + f, t => { if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; res(t); }, undefined, () => res(null)));
  const [detail, gravel, barkTex] = await Promise.all([gtex('grass.jpg'), gtex('gravel.jpg'), gtex('bark.jpg')]);
  const gg0 = new THREE.PlaneGeometry(SPAN, SPAN, phone ? 80 : 112, phone ? 80 : 112); gg0.rotateX(-Math.PI / 2);
  { const pa = gg0.attributes.position; for (let i = 0; i < pa.count; i++) pa.setY(i, HsRaw(CX + pa.getX(i), CZ + pa.getZ(i))); pa.needsUpdate = true; }
  // Hs: the height of the ground AS DRAWN. The ground mesh has far fewer vertices (80 x 80 on a phone: 3.75 m cells) than the height field (1.17 m), so on a slope or a
  // swell the drawn surface runs above or below the field: plants placed at the field's height stood up to 1.2 m under it (or over it). Everything that stands on the
  // ground is seated on the mesh's own triangles (PlaneGeometry's diagonal runs from (ix, iy+1) to (ix+1, iy)).
  const MN = phone ? 80 : 112, MC = SPAN / MN, MW = MN + 1, MH = new Float32Array(MW * MW);
  for (let j = 0; j <= MN; j++) for (let i = 0; i <= MN; i++) MH[j * MW + i] = HsRaw(CX - SPAN / 2 + i * MC, CZ - SPAN / 2 + j * MC);
  const Hs = (px, pz) => {
    const u = clamp((px - (CX - SPAN / 2)) / MC, 0, MN - 0.001), v = clamp((pz - (CZ - SPAN / 2)) / MC, 0, MN - 0.001), i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
    const a = MH[j * MW + i], b = MH[(j + 1) * MW + i], c = MH[(j + 1) * MW + i + 1], d = MH[j * MW + i + 1];
    return fu + fv <= 1 ? a + fu * (d - a) + fv * (b - a) : c + (1 - fu) * (b - c) + (1 - fv) * (d - c);
  };
  const ground = new THREE.Mesh(gg0, hazy(new THREE.MeshBasicMaterial({ map: macro, color: tint, toneMapped: false }), detail && gravel ? { detail, gravel } : {}));
  ground.position.set(CX, -0.02, CZ); ground.renderOrder = -6; ground.userData.kind = 'outside'; scene.add(ground);
  let pondRef = null;
  // the pond: real reflection of the hour's sky (the sky picture itself, looked up along the mirrored view ray through small moving ripples, mirror-like at a grazing angle and
  // dark and clear when looked down into), the far tree line and the banks darkening the rim, lily pads and flowers on top, rings where something touched the water
  {
    const c = canvas(512, 512), y = c.getContext('2d'), r = rng(31);
    // a few lily pads, in loose groups near the banks (none in the open middle), each its own size, colour and notch: nothing repeats
    const groups = [[0.62, 0.38, 80], [0.30, 0.66, 60], [0.74, 0.70, 46]];
    for (const [gx, gy, gr] of groups) for (let i = 0, n = 5 + Math.floor(r() * 4); i < n; i++) { const a = r() * 6.28, rr = Math.sqrt(r()) * gr, px = gx * 512 + Math.cos(a) * rr, py = gy * 512 + Math.sin(a) * rr * 0.8, s = 7 + Math.pow(r(), 2) * 22, rot = r() * 6.28, k = r();
      y.shadowColor = 'rgba(4,10,6,0.7)'; y.shadowBlur = 5; y.shadowOffsetY = 1.5; y.fillStyle = `rgb(${34 + k * 36 + r() * 10},${70 + k * 40 + r() * 14},${34 + k * 14})`; y.beginPath(); y.moveTo(px, py); y.arc(px, py, s, rot, rot + 5.2 + r() * 0.9); y.closePath(); y.fill(); y.shadowColor = 'transparent'; y.shadowBlur = 0; y.shadowOffsetY = 0;
      y.strokeStyle = 'rgba(10,26,12,0.7)'; y.lineWidth = 1.8; y.stroke(); if (r() < 0.12) { y.fillStyle = r() < 0.6 ? '#ecc0cf' : '#f6ecdc'; y.beginPath(); y.arc(px + s * 0.2, py - s * 0.1, 2.4, 0, 6.3); y.fill(); } }
    // leaf litter on the water: a few dozen small fallen leaves (brown, olive, one or two yellow), each with its dark contact rim
    for (let i = 0; i < 46; i++) { const a = r() * 6.28, rr = Math.sqrt(r()) * 0.46 * 512, px = 256 + Math.cos(a) * rr, py = 256 + Math.sin(a) * rr * 0.8, s = 2.4 + r() * 3.4, k = r(), rot = r() * 6.28;
      y.save(); y.translate(px, py); y.rotate(rot); y.shadowColor = 'rgba(4,10,6,0.6)'; y.shadowBlur = 2.5; y.fillStyle = k < 0.45 ? `rgb(${88 + r() * 40},${64 + r() * 22},${28 + r() * 12})` : k < 0.93 ? `rgb(${64 + r() * 26},${74 + r() * 24},${28 + r() * 12})` : `rgb(${150 + r() * 30},${124 + r() * 26},${40})`;
      y.beginPath(); y.ellipse(0, 0, s * 1.5, s * 0.62, 0, 0, 6.3); y.fill(); y.shadowBlur = 0; y.strokeStyle = 'rgba(30,22,10,0.55)'; y.lineWidth = 0.8; y.beginPath(); y.moveTo(-s * 1.5, 0); y.lineTo(s * 1.5, 0); y.stroke(); y.restore(); }
    const wt = new THREE.CanvasTexture(c); wt.colorSpace = THREE.SRGBColorSpace; wt.anisotropy = 4;
    // two scrolling readings of ONE tileable ripple map (a 256 px sum of sines with whole-number frequencies, so it tiles): rg = the surface's slope, b = a pebble value for the bed, 0.3 MB
    const rp = canvas(256, 256), rx = rp.getContext('2d'), rd = rx.createImageData(256, 256), rr0 = rng(7), wv = [];
    for (let i = 0; i < 16; i++) { const fx = Math.round((rr0() - 0.5) * 20), fy = Math.round((rr0() - 0.5) * 20); if (!fx && !fy) { i--; continue; } wv.push([fx, fy, rr0() * 6.2832, 1 / Math.hypot(fx, fy)]); }
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { let gx = 0, gy = 0, hh = 0; const u = i / 256 * 6.2832, v = j / 256 * 6.2832;
      for (const [fx, fy, ph, am] of wv) { const cs = Math.cos(fx * u + fy * v + ph) * am; gx += cs * fx; gy += cs * fy; hh += Math.sin(fx * u + fy * v + ph) * am; }
      const o4 = (j * 256 + i) * 4; rd.data[o4] = clamp(128 + gx * 11, 0, 255); rd.data[o4 + 1] = clamp(128 + gy * 11, 0, 255); rd.data[o4 + 2] = clamp(128 + hh * 40, 0, 255); rd.data[o4 + 3] = 255; }
    rx.putImageData(rd, 0, 0);
    const rip = new THREE.CanvasTexture(rp); rip.wrapS = rip.wrapT = THREE.RepeatWrapping; rip.anisotropy = 4; rip.generateMipmaps = true; rip.minFilter = THREE.LinearMipmapLinearFilter;
    const lin = (r, g, b) => new THREE.Color(r / 255, g / 255, b / 255).convertSRGBToLinear();
    const sky = scene.background && scene.background.isTexture ? scene.background : null;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uSky: { value: sky }, uEnv: { value: null }, uHave: { value: 0 }, uPads: { value: wt }, uRip: { value: rip }, uSunK: { value: env.day }, uTime: uT, uHaze: { value: haze }, uTint: { value: tint.clone().convertSRGBToLinear() }, uDeep: { value: lin(17, 23, 9).multiply(tint) }, uFoliage: { value: lin(30, 52, 34).multiply(tint) } },
      vertexShader: 'varying vec2 vUv; varying vec3 vWp; varying float vDist;\nvoid main() { vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWp = wp.xyz; vec4 mv = viewMatrix * wp; vDist = length(mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform samplerCube uEnv; uniform float uHave; uniform sampler2D uSky; uniform sampler2D uPads; uniform sampler2D uRip; uniform float uSunK; uniform float uTime; uniform vec3 uHaze; uniform vec3 uTint; uniform vec3 uDeep; uniform vec3 uFoliage;
varying vec2 vUv; varying vec3 vWp; varying float vDist;
void main() {
  vec3 V = normalize(vWp - cameraPosition); vec2 p = vWp.xz; float t = uTime;
  // still water: very low, long, slow ripples (a breath of wind), not a pattern
  float dx = cos(p.x * 0.55 + p.y * 0.30 + t * 0.35) * 0.6 + cos(p.x * 0.23 - p.y * 0.47 - t * 0.22) * 0.8 + cos(p.x * 1.3 + p.y * 0.8 + t * 0.5) * 0.18;
  float dz = cos(p.y * 0.50 - p.x * 0.26 + t * 0.30) * 0.6 + cos(p.x * 0.41 + p.y * 0.21 - t * 0.2) * 0.8 + cos(p.x * 0.9 - p.y * 1.2 - t * 0.45) * 0.18;
  vec2 r1 = texture2D(uRip, p * 0.13 + vec2(t * 0.011, t * 0.007)).rg * 2.0 - 1.0, r2 = texture2D(uRip, mat2(0.8, 0.6, -0.6, 0.8) * p * 0.31 + vec2(-t * 0.016, t * 0.010)).rg * 2.0 - 1.0;
  float fade = 1.0 / (1.0 + vDist / 38.0);                                  // far away the fine ripples would only shimmer
  vec3 n = normalize(vec3(dx * 0.010 + (r1.x * 0.7 + r2.x * 0.5) * 0.034 * fade, 1.0, dz * 0.010 + (r1.y * 0.7 + r2.y * 0.5) * 0.034 * fade));
  vec3 R = reflect(V, n); R.y = abs(R.y);
  float cv = clamp(dot(-V, n), 0.0, 1.0), F = clamp(0.03 + 0.97 * pow(1.0 - cv, 4.6), 0.0, 1.0);          // Schlick: water reflects 2-3% looking down, nearly all at a grazing angle
  vec3 sk;
  if (uHave > 0.5) sk = textureCube(uEnv, R).rgb;                      // the real garden and sky, drawn once from just above the pond
  else { sk = texture2D(uSky, vec2(atan(R.z, R.x) / 6.2831853 + 0.5, asin(clamp(R.y, -1.0, 1.0)) / 3.14159265 + 0.5)).rgb; sk = mix(sk, uFoliage, smoothstep(0.26, 0.04, R.y) * 0.72); }
  float rr = length(vUv - 0.5) * 2.0; sk = mix(sk, uFoliage * 0.5, smoothstep(0.80, 1.0, rr) * 0.5);                 // the very rim under the banks
  float depth = smoothstep(0.98, 0.45, rr);                                                    // shallow along the banks, deep in the middle
  float dm = 0.10 + 1.7 * depth;                                                               // metres of water over the bed
  vec2 bp = p + n.xz * dm * 1.3;                                                               // the bed seen through the surface bends with the ripples
  float peb = texture2D(uRip, bp * 0.45).b, peb2 = texture2D(uRip, bp * 1.7 + 0.37).b;
  vec3 bed = mix(vec3(0.11, 0.095, 0.05), vec3(0.24, 0.21, 0.14), smoothstep(0.35, 0.75, peb * 0.6 + peb2 * 0.4)) * uTint;   // silt and pebbles
  // caustics: bright lines the ripples focus on the bed, only in sun and only where it is shallow
  vec2 cq = bp * 1.9; vec2 ca = cq + vec2(sin(cq.y * 1.7 + t * 0.55), cos(cq.x * 1.3 - t * 0.47)) * 0.35;
  float c1 = 1.0 - abs(sin(ca.x * 2.9 + sin(ca.y * 2.3 + t * 0.4) * 1.6)), c2 = 1.0 - abs(sin(ca.y * 3.5 + sin(ca.x * 2.7 - t * 0.33) * 1.4));
  float caus = (pow(c1, 11.0) + pow(c2, 11.0)) * 0.9 * uSunK * exp(-dm * 1.5);
  bed *= 1.0 + caus * 1.25;
  vec3 T = exp(-dm * vec3(2.3, 0.95, 2.9));                                                  // transmittance: red goes first, so brown-green shallows turn dark green
  vec3 base = bed * T + uDeep * 2.2 * (1.0 - T) + vec3(0.004, 0.006, 0.002);
  float wet = smoothstep(0.90, 1.0, rr); base *= 1.0 - 0.45 * wet;                              // the wet dark stone of the rim
  vec3 col = mix(base, sk, F);
  vec4 pad = texture2D(uPads, vUv); col = mix(col, pad.rgb * uTint * 0.9 + sk * (0.05 + 0.3 * F), pad.a);   // pads sit on the water: a dark contact rim, a sheen of sky
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, smoothstep(28.0, 190.0, vDist) * 0.88);
}`,
    });
    const wm = new THREE.Mesh(new THREE.CircleGeometry(1, 56), mat);
    wm.rotation.x = -Math.PI / 2; wm.scale.set(POND.rx * 1.12, POND.rz * 1.12, 1); wm.position.set(POND.x, 0, POND.z); wm.renderOrder = -5; wm.userData.kind = 'outside'; scene.add(wm); pondRef = { wm, mat };
  }

  // --- the terrace: wet stone slabs all round the glass, 4.2 m wide (dark and glossy, with the sky lying in the shallow puddles), a lip of darker stone at its edge
  {
    const T = 4.2, c = canvas(512, 512), y = c.getContext('2d'), r = rng(9);
    y.fillStyle = '#6f7370'; y.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 700; i++) { const v = 90 + r() * 60; y.fillStyle = `rgba(${v},${v + 2},${v - 4},${0.1 + r() * 0.2})`; y.fillRect(r() * 512, r() * 512, 2 + r() * 14, 2 + r() * 14); }
    for (let sx = 0; sx < 2; sx++) for (let sy = 0; sy < 2; sy++) {          // four slabs per tile (1.2 m each), each a little different in tone, with a sheen where it is wet
      const px = sx * 256, py = sy * 256, tone = (r() - 0.5) * 22; y.fillStyle = `rgba(${tone > 0 ? '255,255,255' : '0,0,0'},${Math.abs(tone) / 255})`; y.fillRect(px, py, 256, 256);
      const gr = y.createLinearGradient(px, py, px + 256, py + 256); gr.addColorStop(0, 'rgba(190,210,220,0.0)'); gr.addColorStop(0.5, `rgba(190,212,224,${0.08 + r() * 0.16})`); gr.addColorStop(1, 'rgba(190,210,220,0)'); y.fillStyle = gr; y.fillRect(px, py, 256, 256);
      if (r() < 0.6) { const qx = px + 40 + r() * 170, qy = py + 40 + r() * 170, rr = 30 + r() * 60, pg = y.createRadialGradient(qx, qy, 0, qx, qy, rr); pg.addColorStop(0, 'rgba(176,200,214,0.55)'); pg.addColorStop(0.7, 'rgba(150,176,192,0.3)'); pg.addColorStop(1, 'rgba(150,176,192,0)'); y.fillStyle = pg; y.save(); y.translate(qx, qy); y.scale(1.6, 1); y.translate(-qx, -qy); y.fillRect(qx - rr, qy - rr, 2 * rr, 2 * rr); y.restore(); }
    }
    y.strokeStyle = 'rgba(30,34,32,0.8)'; y.lineWidth = 3; for (const k of [0, 256]) { y.beginPath(); y.moveTo(k, 0); y.lineTo(k, 512); y.stroke(); y.beginPath(); y.moveTo(0, k); y.lineTo(512, k); y.stroke(); }
    for (let i = 0; i < 260; i++) { y.fillStyle = `rgba(60,86,40,${0.1 + r() * 0.2})`; const px = r() < 0.5 ? (r() < 0.5 ? 0 : 256) + (r() - 0.5) * 8 : r() * 512, py = px % 256 < 6 || px % 256 > 250 ? r() * 512 : (r() < 0.5 ? 0 : 256); y.fillRect(px, py, 1 + r() * 3, 1 + r() * 3); }   // moss in the joints
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const P = [], U = [], I = []; const q = (x0, z0, x1, z1) => { const n = P.length / 3; P.push(x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1); U.push(x0 / 2.4, z0 / 2.4, x1 / 2.4, z0 / 2.4, x1 / 2.4, z1 / 2.4, x0 / 2.4, z1 / 2.4); I.push(n, n + 2, n + 1, n, n + 3, n + 2); };
    q(-T, -T, HX + T, 0); q(-T, HZ, HX + T, HZ + T); q(-T, 0, 0, HZ); q(HX, 0, HX + T, HZ);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I);
    const terr = new THREE.Mesh(geo, hazy(new THREE.MeshBasicMaterial({ map: t, color: tint, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })));
    terr.position.y = -0.01; terr.userData.kind = 'outside'; scene.add(terr);
    // the curb: a darker strip of stone along the terrace's outer edge
    const cm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3a3d3b).multiply(tint), toneMapped: false });
    for (const [x0, z0, x1, z1] of [[-T, -T, HX + T, -T + 0.25], [-T, HZ + T - 0.25, HX + T, HZ + T], [-T, -T, -T + 0.25, HZ + T], [HX + T - 0.25, -T, HX + T, HZ + T]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.08, z1 - z0), cm); m.position.set((x0 + x1) / 2, 0.02, (z0 + z1) / 2); m.userData.kind = 'outside'; scene.add(m);
    }
  }

  // --- the plants: instanced cards cut from the atlas
  let atlas = await loadTex(o.tropics); if (!atlas) { mark(); return; }
  if (phone && atlas.image && atlas.image.width > 1024) {      // the far cards live in the haze: half resolution on a phone saves 12 MB (the single leaves near the glass keep full detail)
    const half = canvas(atlas.image.width >> 1, atlas.image.height >> 1), hx = half.getContext('2d'); hx.drawImage(atlas.image, 0, 0, half.width, half.height);
    const old = atlas; atlas = new THREE.CanvasTexture(half); atlas.colorSpace = old.colorSpace; old.dispose();
  }
  atlas.anisotropy = phone ? 2 : 4; atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.needsUpdate = true;
  const KINDS = {     // cell, size S (m) and the cell's centre height zc, vertical planes, the instances' [count]
    palmA: { cell: 0, S: 8.6, zc: 0.9, planes: 2 }, palmB: { cell: 1, S: 8.6, zc: 0.9, planes: 2 }, palmAb: { cell: 8, S: 8.8, flat: true }, palmBb: { cell: 11, S: 8.8, flat: true },
    banana: { cell: 2, S: 7.4, zc: 2.3, planes: 3 }, banana2: { cell: 9, S: 7.4, zc: 2.3, planes: 3 }, monstera: { cell: 3, S: 4.8, zc: 1.5, planes: 3 }, fern: { cell: 4, S: 3.4, zc: 0.95, planes: 3 },
    fern2: { cell: 10, S: 4.2, zc: 1.1, planes: 3 }, heli: { cell: 5, S: 4.2, zc: 1.7, planes: 2 }, shrub: { cell: 6, S: 3.2, zc: 1.1, planes: 3 }, vine: { cell: 7, S: 4.4, zc: 2.0, planes: 1 },
  };
  const cardGeo = k => {
    const K = KINDS[k], u0 = (K.cell % 4) / 4 + 0.002, u1 = (K.cell % 4 + 1) / 4 - 0.002, v1 = 1 - Math.floor(K.cell / 4) / 3 - 0.002, v0 = v1 - 1 / 3 + 0.004, h = K.S / 2, P = [], U = [], I = [], B = [];
    const add = (rot, flat) => { const n = P.length / 3; for (const [qx, qy, u, v] of [[-h, -h, u0, v0], [h, -h, u1, v0], [h, h, u1, v1], [-h, h, u0, v1]]) {
        if (flat) P.push(qx * Math.cos(rot) - qy * Math.sin(rot), 0, qx * Math.sin(rot) + qy * Math.cos(rot)); else P.push(qx * Math.cos(rot), qy + K.zc, qx * Math.sin(rot)); U.push(u, v); B.push(K.flat ? 0 : Math.pow((qy + h) / (2 * h), 1.6) * K.S * 0.03); }
      I.push(n, n + 1, n + 2, n, n + 2, n + 3); };
    if (K.flat) add(0, true); else for (let i = 0; i < K.planes; i++) add(i * Math.PI / K.planes, false);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('aBend', new THREE.Float32BufferAttribute(B, 1)); geo.setIndex(I); return geo;
  };
  const leafMat = hazy(new THREE.MeshBasicMaterial({ map: atlas, alphaTest: 0.42, side: THREE.DoubleSide, color: tint, toneMapped: false }), { wind: true, near: 48 });
  // --- single leaves for the plants nearest the glass: one real leaf (blender/leaf_atlas.py: veins, holes, tears, leaflets) bent along a curve and instanced; they sway in the wind
  // a phone holds the leaf and tree atlases at half the edge (a quarter of the memory: leaves 21 MB -> 5, trees 5 -> 1.3): a near leaf fills at most ~200 px of a phone's screen,
  // far less than its 512 px cell, and the mip chain showed this size anyway; uvs are normalised, so nothing else changes
  const halve = t => {
    const im = t && t.image, w = im && (im.naturalWidth || im.width);
    if (!phone || !w || w <= 512) return t;
    const c = canvas(w >> 1, (im.naturalHeight || im.height) >> 1), cx = c.getContext('2d'); cx.imageSmoothingQuality = 'high'; cx.drawImage(im, 0, 0, c.width, c.height);
    const n = new THREE.CanvasTexture(c); n.colorSpace = t.colorSpace; t.dispose(); return n;
  };
  const lat = halve(await loadTex(o.tropics.replace('tropics.webp', 'leaves.webp')));
  const LEAVES = {    // atlas rect [x, y, w, h] in px (2048 square), dir: 'h' leaf grows to the right, 'v' upward; blade L x Wd (m), petiole P, angles (rad) of the petiole a0 and the blade's start a1 (it droops by `droop` more),
    // fold: sign + edges up (a trough), sign - edges down (hanging leaflets); nl segments; sway: metres at the tip; tex: a pale opaque texel for the petiole
    monstera: { r: [0, 0, 1024, 1024], dir: 'v', L: 1.1, Wd: 1.05, P: 0.9, a0: 1.2, a1: 0.35, droop: 0.7, fold: 0.26, nl: 7, sway: 0.10, tex: [1524, 704] },
    elephant: { r: [1024, 0, 512, 512], dir: 'v', L: 0.95, Wd: 0.95, P: 1.1, a0: 1.25, a1: 0.25, droop: 0.8, fold: 0.24, nl: 5, sway: 0.12, tex: [1524, 704] },
    banana: { r: [1024, 512, 1024, 384], dir: 'h', L: 2.6, Wd: 0.95, P: 1.0, a0: 1.25, a1: 0.5, droop: 1.0, fold: 0.3, nl: 9, sway: 0.22, tex: [1524, 704] },
    banana2: { r: [1024, 896, 1024, 384], dir: 'h', L: 2.4, Wd: 0.9, P: 1.1, a0: 1.3, a1: 0.45, droop: 1.1, fold: 0.3, nl: 9, sway: 0.22, tex: [1524, 704] },
    palmA: { r: [0, 1024, 1024, 512], dir: 'h', L: 3.4, Wd: 1.7, P: 0, a0: 0.5, a1: 0.5, droop: 1.3, fold: -0.22, nl: 9, sway: 0.30 },
    palmB: { r: [1024, 1280, 1024, 512], dir: 'h', L: 2.9, Wd: 1.45, P: 0, a0: 0.8, a1: 0.8, droop: 1.0, fold: -0.16, nl: 9, sway: 0.26 },
    philo: { r: [1536, 0, 512, 512], dir: 'v', L: 0.55, Wd: 0.5, P: 0.35, a0: 1.1, a1: 0.5, droop: 0.6, fold: 0.3, nl: 3, sway: 0.08, tex: [1524, 704] },
    heli: { r: [1024, 1792, 1024, 256], dir: 'h', L: 1.9, Wd: 0.5, P: 0.7, a0: 1.3, a1: 0.7, droop: 0.9, fold: 0.26, nl: 6, sway: 0.14, tex: [1524, 704] },
    fern: { r: [0, 1536, 1024, 512], dir: 'h', L: 1.7, Wd: 0.85, P: 0, a0: 1.3, a1: 1.3, droop: 1.8, fold: 0.34, nl: 7, sway: 0.10 },
  };
  const leafGeo = k => {
    const K = LEAVES[k], [rx, ry, rw, rh] = K.r, A = 2048, P = [], U = [], I = [], B = [];
    const uv = (t, sN) => K.dir === 'h' ? [(rx + 0.6 + t * (rw - 1.2)) / A, 1 - (ry + 0.6 + (1 - (sN + 1) / 2) * (rh - 1.2)) / A] : [(rx + 0.6 + (sN + 1) / 2 * (rw - 1.2)) / A, 1 - (ry + 0.6 + (1 - t) * (rh - 1.2)) / A];
    const total = K.P + K.L, ring = (px, py, hw, fold, uvf, bend) => { for (const sN of [-1, 0, 1]) { const f = uvf(sN); P.push(px, py + fold * Math.abs(sN) * hw, sN * hw); U.push(f[0], f[1]); B.push(bend); } };
    const NP = K.P > 0 ? 4 : 0, ds = [], ang = [];
    for (let i = 0; i < NP; i++) { const f = (i + 1) / NP; ds.push(K.P / NP); ang.push(K.a0 + (K.a1 - K.a0) * Math.pow(Math.max(0, (f - 0.4) / 0.6), 1.5)); }
    for (let i = 0; i < K.nl; i++) { ds.push(K.L / K.nl); ang.push(K.a1 - K.droop * (i + 1) / K.nl); }
    const tx = K.tex ? [(K.tex[0] + 0.5) / A, 1 - (K.tex[1] + 0.5) / A] : null;
    let x = 0, y = 0, sAcc = 0; const rings = [[0, 0, 0]];
    ds.forEach((d, i) => { x += Math.cos(ang[i]) * d; y += Math.sin(ang[i]) * d; sAcc += d; rings.push([x, y, sAcc]); });
    rings.forEach(([px, py, sa], i) => { const bl = sa - K.P, bend = K.sway * Math.pow(sa / total, 2);
      if (NP && i <= NP) ring(px, py, 0.03, 0, () => tx, bend); else ring(px, py, K.Wd / 2, K.fold, sN => uv(Math.min(1, Math.max(0, bl / K.L)), sN), bend); });
    for (let i = 0; i < rings.length - 1; i++) for (const j of [0, 1]) { const a = i * 3 + j, b = a + 3; I.push(a, a + 1, b, a + 1, b + 1, b); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('aBend', new THREE.Float32BufferAttribute(B, 1)); geo.setIndex(I); geo.computeVertexNormals(); return geo;
  };
  const leafLists = {}; for (const k in LEAVES) leafLists[k] = [];
  const NEAR = phone ? 18 : 30;                          // plants closer than this to the glass are built from single leaves
  const clump = (kind, px, py, pz, sc) => {              // a plant from single leaves, round a centre
    const n = { monstera: 5, elephant: 4, banana: 6, fern: 7, philo: 9, heli: 6 }[kind] + Math.floor(r() * 3), ya = r() * 6.28;
    for (let i = 0; i < n; i++) { const k = kind === 'monstera' ? (r() < 0.25 ? 'elephant' : 'monstera') : kind === 'banana' ? (r() < 0.5 ? 'banana' : 'banana2') : kind, yaw = ya + i / n * 6.28 + (r() - 0.5) * 0.7, s2 = sc * (0.8 + r() * 0.5), g = 0.85 + r() * 0.3;
      leafLists[k].push([px + (r() - 0.5) * 0.3 * sc, py, pz + (r() - 0.5) * 0.3 * sc, s2, yaw, g, g * (0.95 + r() * 0.1), g * 0.9, (r() - 0.5) * 0.35, (r() - 0.5) * 0.5]); }
  };
  const lists = {}; for (const k in KINDS) lists[k] = [];
  const barkL = [];                                     // palm trunks: x, z, height, radius, lean x, lean z
  // placement: clumps by noise; nothing on the terrace or the entrance path; ferns, monstera, ginger and shrubs close to the glass, bananas and palms further out
  const r = rng(2024), clearPath = (px, pz) => (pz > HZ && pz < HZ + 70 && Math.abs(px - pathX(pz)) < pathW(pz) + 2.0) || (px > 24.5 && px < 51 && pz > 82.6 && pz < 93.6);      // (and nothing grows where the garden chapel stands)
  const pick = (d0, d1) => { for (let t = 0; t < 60; t++) { const px = -d1 + r() * (HX + 2 * d1), pz = -d1 + r() * (HZ + 2 * d1), d = dist(px, pz); if (d >= d0 && d <= d1) return [px, pz, d]; } return null; };
  const LEAF_OF = { fern: 'fern', fern2: 'fern', monstera: 'monstera', banana: 'banana', banana2: 'banana', shrub: 'philo', heli: 'heli' };
  const G3 = o.garden3d ? 11.5 : 0;                       // (M11) the band nearer the glass than this is the real 3D bed's (garden3d.js): cards only beyond it
  const scatter = (kinds, n, d0, d1, dens, opt = {}) => {
    if (G3 && d0 < G3) { if (d1 <= G3 + 1) return; n = Math.round(n * (d1 - G3) / (d1 - d0)); d0 = G3; }
    let placed = 0, tries = 0;
    while (placed < n && tries++ < n * 40) {
      const pp = pick(d0, d1); if (!pp) continue; const [px, pz] = pp; if (clearPath(px, pz) || pondQ(px, pz) < 1.35) continue;
      const sg = sight(px, pz); if (sg > 0.15 && hash(px * 1.7, pz * 0.9) < 0.8 * sg + 0.1) continue;
      const nz = fbm(px / 11 + opt.seed, pz / 11); if (nz < dens) continue;
      const k = kinds[Math.floor(r() * kinds.length)], sc = ((opt.s0 || 0.8) + r() * ((opt.s1 || 1.3) - (opt.s0 || 0.8))) * (1 - 0.5 * sight(px, pz));
      if (lat && pp[2] < NEAR && LEAF_OF[k]) { clump(LEAF_OF[k], px, Hs(px, pz) - 0.15, pz, sc * (k === 'banana' || k === 'banana2' ? 0.8 : 0.9)); placed++; continue; }
      lists[k].push([px, Hs(px, pz) - 0.05, pz, sc, r() * Math.PI * 2, 0.85 + r() * 0.3, 0.9 + r() * 0.2, 0.8 + r() * 0.25]); placed++;
    }
  };
  const pc = phone ? 0.75 : 1;
  const wd = WOODS && await WOODS;      // (look2) the real trees' impostors: when they are here, the far drawn cards and palms give their place to them
  scatter(['fern', 'fern2'], Math.round(170 * pc), 3.2, 26, 0.30, { seed: 1, s0: 1.0, s1: 1.9 });
  scatter(['fern', 'fern2', 'monstera', 'shrub'], Math.round(120 * pc), 4.4, 11, 0.12, { seed: 9, s0: 0.9, s1: 1.6 });   // a planted verge right behind the terrace (no bare lawn against the glass)
  scatter(['monstera'], Math.round(110 * pc), 3.4, 30, 0.32, { seed: 2, s0: 1.0, s1: 1.8 });
  scatter(['heli'], Math.round(50 * pc), 3.6, 40, 0.36, { seed: 3, s0: 1.0, s1: 1.8 });
  scatter(['shrub'], Math.round(130 * pc), 3.2, 55, 0.36, { seed: 4, s0: 1.2, s1: 2.4 });
  scatter(['banana', 'banana2'], Math.round(55 * pc), 6, 70, 0.45, { seed: 5, s0: 1.0, s1: 1.7 });
  if (!wd) scatter(['fern', 'monstera', 'shrub'], Math.round(150 * pc), 30, 100, 0.36, { seed: 6, s0: 1.6, s1: 3.0 });
  if (!wd) scatter(['banana', 'banana2', 'heli'], Math.round(60 * pc), 30, 100, 0.4, { seed: 7, s0: 1.3, s1: 2.2 });
  { for (let n = 0, t = 0; n < Math.round(70 * pc) && t < 900; t++) { const a = r() * 6.28, q = 1.22 + r() * 0.9, px = POND.x + Math.cos(a) * POND.rx * q, pz = POND.z + Math.sin(a) * POND.rz * q; if (clearPath(px, pz) || dist(px, pz) < 3.4 || sight(px, pz) > 0.15) continue;
      const k = ['fern', 'fern2', 'heli', 'monstera', 'shrub'][Math.floor(r() * 5)]; lists[k].push([px, Hs(px, pz) - 0.05, pz, 0.9 + r() * 1.0, r() * 6.28, 0.85 + r() * 0.3, 0.9 + r() * 0.2, 0.8 + r() * 0.25]); n++; } }
  // palms: trunk + crown (two crossed side cards and one flat card seen from below) + sometimes a curtain of vines
  const palms = []; { let placed = 0, tries = 0; const N = Math.round(62 * pc * (wd ? 0.45 : 1));
    while (placed < N && tries++ < N * 60) {
      const near = wd || placed < N * 0.45, pp = pick(near ? 7 : 40, near ? 50 : 112); if (!pp) continue; const [px, pz] = pp; if (clearPath(px, pz) || pondQ(px, pz) < 1.5 || sight(px, pz) > 0.05) continue;
      if (fbm(px / 13 + 20, pz / 13) < 0.4) continue; if (palms.some(q => Math.hypot(q[0] - px, q[1] - pz) < (near ? 5 : 8))) continue;
      const h = (near ? 6 + r() * 8 : 12 + r() * 10), rad = 0.2 + h * 0.012, lx = (r() - 0.5) * 0.14, lz = (r() - 0.5) * 0.14; palms.push([px, pz, h, rad, lx, lz]); placed++;
    } }
  for (const [px, pz, h, rad, lx, lz] of palms) {
    barkL.push([px, pz, h, rad, lx, lz]);
    const gy = Hs(px, pz), tx = px + lx * h, tz = pz + lz * h, sc = clamp(h / 10, 0.7, 1.5), yaw = r() * 6.28, A = r() < 0.5, col = [0.88 + r() * 0.2, 0.92 + r() * 0.16, 0.8 + r() * 0.2];
    if (lat && dist(px, pz) < NEAR * 1.1) { const nf = 13 + Math.floor(r() * 4); for (let i = 0; i < nf; i++) leafLists[r() < 0.5 ? 'palmA' : 'palmB'].push([tx, h + gy - 0.1, tz, sc * (0.8 + r() * 0.5), yaw + i / nf * 6.28 + (r() - 0.5) * 0.4, col[0], col[1], col[2], (r() - 0.5) * 0.9 + 0.1, (r() - 0.5) * 0.3]); }
    else { lists[A ? 'palmA' : 'palmB'].push([tx, h + gy, tz, sc, yaw, ...col]); lists[A ? 'palmAb' : 'palmBb'].push([tx, h + gy - 0.4, tz, sc, yaw, ...col]); }
    if (r() < 0.55) lists.vine.push([tx + (r() - 0.5) * 2.4, h + gy - 4.0 * 1.3 - 0.3, tz + (r() - 0.5) * 2.4, 1.3, r() * 6.28, 0.9, 0.95, 0.85]);
  }
  // a dark soft patch of earth under every plant (the plants stand IN the ground, not on it)
  { const gx = g.getContext('2d'); gx.globalCompositeOperation = 'source-over'; for (const k in KINDS) { if (KINDS[k].flat || k === 'vine') continue; for (const rw of lists[k]) { const px = (rw[0] - (CX - SPAN / 2)) / SPAN * MP, py = (rw[2] - (CZ - SPAN / 2)) / SPAN * MP, rad = Math.max(1.5, KINDS[k].S * rw[3] * 0.3 / SPAN * MP);
        const gr = gx.createRadialGradient(px, py, 0, px, py, rad); gr.addColorStop(0, 'rgba(18,28,10,0.55)'); gr.addColorStop(1, 'rgba(18,28,10,0)'); gx.fillStyle = gr; gx.fillRect(px - rad, py - rad, 2 * rad, 2 * rad); } }
    for (const [px0, pz0, , rad0] of barkL) { const px = (px0 - (CX - SPAN / 2)) / SPAN * MP, py = (pz0 - (CZ - SPAN / 2)) / SPAN * MP, rad = 4 / SPAN * MP, gr = gx.createRadialGradient(px, py, 0, px, py, rad); gr.addColorStop(0, 'rgba(18,28,10,0.5)'); gr.addColorStop(1, 'rgba(18,28,10,0)'); gx.fillStyle = gr; gx.fillRect(px - rad, py - rad, 2 * rad, 2 * rad); void rad0; }
    macro.needsUpdate = true; }
  // build the meshes
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  const instanced = (geo, mat, rows, place) => { const im = new THREE.InstancedMesh(geo, mat, rows.length); rows.forEach((rw, i) => { place(dummy, rw); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); col.setRGB(rw[5] ?? 1, rw[6] ?? 1, rw[7] ?? 1); im.setColorAt(i, col); }); im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.frustumCulled = false; im.userData.kind = 'outside'; scene.add(im); return im; };
  if (lat) {
    lat.anisotropy = phone ? 4 : 8; lat.generateMipmaps = true; lat.minFilter = THREE.LinearMipmapLinearFilter; lat.needsUpdate = true;
    const lm = hazy(new THREE.MeshBasicMaterial({ map: lat, alphaTest: 0.4, side: THREE.DoubleSide, color: tint, toneMapped: false }), { wind: true, near: 48, lit: true });
    for (const k in LEAVES) { const rows = leafLists[k]; if (!rows.length) continue;
      const im = instanced(leafGeo(k), lm, rows, (dm, rw) => { dm.position.set(rw[0], rw[1], rw[2]); dm.rotation.order = 'YZX'; dm.rotation.set(rw[9], rw[4], rw[8]); dm.scale.setScalar(rw[3]); }); im.userData.leaves = rows.length; }
  }
  for (const k in KINDS) { const rows = lists[k]; if (!rows.length) continue; instanced(cardGeo(k), leafMat, rows, (dm, rw) => { dm.position.set(rw[0], rw[1], rw[2]); dm.rotation.set(0, rw[4], 0); dm.scale.setScalar(rw[3]); }); }
  // trunks: tapered, ringed bark; one instanced mesh
  let barkMat = null;
  {
    const c = canvas(barkTex ? 256 : 128, 512), y = c.getContext('2d'), rr = rng(3), CW = c.width; y.fillStyle = '#7d6c58'; y.fillRect(0, 0, CW, 512);
    if (barkTex) y.drawImage(barkTex.image, 0, 0, CW, 512);      // real bark (CC0, ambientCG Bark001), warmed; the procedural rings below are only the fallback
    else for (let i = 0; i < 70; i++) { const py = i * 7.3, v = 70 + rr() * 50; y.fillStyle = `rgba(${v},${v - 12},${v - 28},0.55)`; y.fillRect(0, py, 128, 2 + rr() * 2); y.fillStyle = 'rgba(255,240,210,0.12)'; y.fillRect(0, py + 3, 128, 1.5); }
    if (!barkTex) for (let i = 0; i < 420; i++) { const v = 60 + rr() * 90; y.fillStyle = `rgba(${v},${v - 10},${v - 24},0.25)`; y.fillRect(rr() * 128, rr() * 512, 1 + rr() * 3, 3 + rr() * 22); }
    for (let i = 0; i < 90; i++) { y.fillStyle = `rgba(70,96,50,${0.1 + rr() * 0.2})`; y.fillRect(rr() * CW, rr() * 512, 2 + rr() * 6, 2 + rr() * 8); }
    { const fg = y.createLinearGradient(0, 512, 0, 400); fg.addColorStop(0, 'rgba(14,20,8,0.75)'); fg.addColorStop(1, 'rgba(14,20,8,0)'); y.fillStyle = fg; y.fillRect(0, 400, CW, 112); }   // a dark mossy foot where the trunk meets the earth
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const geo = new THREE.CylinderGeometry(0.62, 1, 1, 8, 1, true); geo.translate(0, 0.5, 0);
    const mat = hazy(new THREE.MeshBasicMaterial({ map: t, color: tint, toneMapped: false }), { lit: true }); barkMat = mat;
    instanced(geo, mat, barkL.map(b => [b[0], b[1], b[2], b[3], b[4], 1, 1, 1, b[5]]), (dm, b) => { dm.position.set(b[0], Hs(b[0], b[1]) - 0.15, b[1]); dm.rotation.set(b[8], 0, -b[4]); dm.scale.set(b[3], b[2], b[3]); });
  }
  // --- the forest beyond the garden: canopy trees (blender/tree_atlas.py) as crossed alpha cards in rings 45-150 m out; the haze takes them back layer by layer (the photo ring behind is only the far backdrop)
  if (!wd) {      // (the old forest: drawn canopy cards, crowns and their impostor sheet; ?oldwoods, or no woods atlas)
    const tt = halve(await loadTex(o.tropics.replace('tropics.webp', 'trees.webp')));
    if (tt) {
      tt.anisotropy = 4; tt.generateMipmaps = true; tt.minFilter = THREE.LinearMipmapLinearFilter; tt.needsUpdate = true;
      const fm = hazy(new THREE.MeshBasicMaterial({ map: tt, alphaTest: 0.42, side: THREE.DoubleSide, color: tint, toneMapped: false }), { wind: true, near: 36, far: 230, tree: true });
      const tgeo = k => {
        const u0 = (k % 2) * 0.5 + 0.002, u1 = u0 + 0.496, v1 = 1 - Math.floor(k / 2) * 0.5 - 0.002, v0 = v1 - 0.496, P = [], U = [], I = [], B = [];
        for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3, c = Math.cos(a) / 2, s = Math.sin(a) / 2, n = P.length / 3;
          P.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s); U.push(u0, v0, u1, v0, u1, v1, u0, v1); B.push(0, 0, 0.012, 0.012); I.push(n, n + 1, n + 2, n, n + 2, n + 3); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aBend', new THREE.Float32BufferAttribute(B, 1)); g.setIndex(I); return g;
      };
      // the trees seen through the glass (nearer than NEARR m) are real crowns: ~100 leaf-cluster cards each (blender/tree_clusters.py), standing in a crown volume on limbs of a bark trunk;
      // the far ones stay single painted cards (the haze takes them)
      const NEARR = 72, FADE = 8, crowns = await loadTex(o.tropics.replace('tropics.webp', 'crowns.webp'));
      const rowsT = [[], [], [], []], NT = Math.round(300 * (phone ? 0.7 : 1));
      for (let n = 0, t = 0; n < NT && t < NT * 30; t++) {
        const a = r() * 6.2832, rr = 46 + Math.pow(r(), 0.8) * 100, px = CX + Math.cos(a) * rr * 1.25, pz = CZ + Math.sin(a) * rr; if (dist(px, pz) < 24 || clearPath(px, pz) || pondQ(px, pz) < 1.9 || Math.abs(px - CX) > 140 || Math.abs(pz - CZ) > 140) continue;
        if (fbm(px / 40 + 60, pz / 40) < 0.33) continue;
        const k = r() < 0.07 ? 3 : Math.floor(r() * 3), S = 1.6 * (17 + r() * 15 + rr * 0.05), g = 0.82 + r() * 0.28;
        rowsT[k].push([px, Hs(px, pz) - 0.3, pz, S * (r() < 0.5 ? -1 : 1), r() * 6.28, k === 3 ? 1 : g, k === 3 ? 1 : g * (0.96 + r() * 0.08), k === 3 ? 1 : g * 0.92, crowns && rr < NEARR + FADE ? 1 : 0, rr]); n++;
      }
      // the crowns' shadows lie on the lawn (painted once into the ground: no new texture, no per-frame work): thrown away from the sun by the hour's elevation, broken into
      // a few overlapping soft patches so the light comes through between the trees; palms throw a small one
      if (env.day > 0.05) { const gx = g.getContext('2d'), k0 = env.day, sx = -SUN.x / Math.max(SUN.y, 0.25), sz = -SUN.z / Math.max(SUN.y, 0.25), patch = (wx, wz, rad, a) => { const px = (wx - (CX - SPAN / 2)) / SPAN * MP, py = (wz - (CZ - SPAN / 2)) / SPAN * MP, rp = rad / SPAN * MP;
          if (px < -rp || py < -rp || px > MP + rp || py > MP + rp) return; const gr = gx.createRadialGradient(px, py, 0, px, py, rp); gr.addColorStop(0, `rgba(10,24,10,${a})`); gr.addColorStop(0.6, `rgba(10,24,10,${a * 0.55})`); gr.addColorStop(1, 'rgba(10,24,10,0)'); gx.fillStyle = gr; gx.fillRect(px - rp, py - rp, 2 * rp, 2 * rp); };
        { const gx = g.getContext('2d'); rowsT.forEach(rows => { for (const rw of rows) { const S = Math.abs(rw[3]), px = (rw[0] - (CX - SPAN / 2)) / SPAN * MP, py = (rw[2] - (CZ - SPAN / 2)) / SPAN * MP, rp = Math.max(2, S * 0.055 / SPAN * MP), gr = gx.createRadialGradient(px, py, 0, px, py, rp); gr.addColorStop(0, 'rgba(8,16,6,0.62)'); gr.addColorStop(0.5, 'rgba(8,16,6,0.30)'); gr.addColorStop(1, 'rgba(8,16,6,0)'); gx.fillStyle = gr; gx.fillRect(px - rp, py - rp, 2 * rp, 2 * rp); } }); }
        rowsT.forEach((rows, k) => { if (k === 3) return; for (const rw of rows) { const S = Math.abs(rw[3]), hc = S * 0.55, cx = rw[0] + sx * hc, cz = rw[2] + sz * hc; for (let i = 0; i < 4; i++) patch(cx + (r() - 0.5) * S * 0.35, cz + (r() - 0.5) * S * 0.35, S * (0.16 + r() * 0.1), 0.26 * k0); } });
        for (const [px, pz, h] of palms) for (let i = 0; i < 2; i++) patch(px + sx * h + (r() - 0.5) * 2.5, pz + sz * h + (r() - 0.5) * 2.5, 3.2 + r() * 2, 0.34 * k0);
        macro.needsUpdate = true; }
      rowsT.forEach((rows0, k) => { const rows = rows0.filter(rw => !rw[8] && !crowns); if (rows.length) instanced(tgeo(k), fm, rows, (dm, rw) => { dm.position.set(rw[0], rw[1], rw[2]); dm.rotation.set(0, rw[4], 0); dm.scale.set(rw[3] * (0.82 + 0.4 * hash(rw[0], rw[2])), Math.abs(rw[3]) * (0.92 + 0.16 * hash(rw[2], rw[0])), Math.abs(rw[3])); }); });
      if (crowns) {
        crowns.anisotropy = phone ? 4 : 8; crowns.generateMipmaps = true; crowns.minFilter = THREE.LinearMipmapLinearFilter; crowns.needsUpdate = true;
        const cm = hazy(new THREE.MeshBasicMaterial({ map: crowns, alphaTest: 0.38, side: THREE.DoubleSide, color: tint, toneMapped: false }), { wind: true, noAO: true, near: 36, far: 230 });
        const cgeo = k => {   // one card (1 m square, the spray's centre at its centre) cut from cell k of the 2 x 2 atlas; only its right half sways
          const u0 = (k % 2) * 0.5 + 0.002, u1 = u0 + 0.496, v1 = 1 - Math.floor(k / 2) * 0.5 - 0.002, v0 = v1 - 0.496, g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v1], 2));
          g.setAttribute('aBend', new THREE.Float32BufferAttribute([0, 0.12, 0.12, 0], 1)); g.setIndex([0, 1, 2, 0, 2, 3]); return g;
        };
        const FADE0 = NEARR - FADE, FADE1 = NEARR + FADE;   // the dithered hand-over: near crowns dissolve, impostors appear, by the tree's own distance
        const fadeIn = m => { const prev = m.onBeforeCompile, key = m.customProgramCacheKey; m.onBeforeCompile = sh => { prev(sh);
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aTC; varying float vTD;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTD = distance(aTC, cameraPosition.xz);');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTD;').replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n{ float fd = smoothstep(' + FADE0 + '.0, ' + FADE1 + '.0, vTD); if (fd > 0.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < fd) discard; }'); };
          m.customProgramCacheKey = () => key.call(m) + 'fade'; };
        fadeIn(cm); const trunkMat = barkMat ? hazy(new THREE.MeshBasicMaterial({ map: barkMat.map, color: tint.clone().multiplyScalar(0.5), toneMapped: false }), { lit: true }) : null; trunkMat && fadeIn(trunkMat);
        const sunH = new THREE.Vector2(SUN.x, SUN.z).normalize(), cr = rng(77), V3 = THREE.Vector3, Q = THREE.Quaternion, ZZ = new V3(0, 0, 1);
        let lists = [[], [], [], []], TP = [], TN = [], TU = [], TI = [], TCa = [], curTC = [0, 0], AO = 0;         // cluster rows per cell; trunk + limb mesh (merged for all near trees)
        const tube = (pts, radii, sides, vscale) => {       // a tapered tube through points, bark uv
          const base = TP.length / 3;
          for (let i = 0; i < pts.length; i++) {
            const a = pts[i], b = pts[Math.min(i + 1, pts.length - 1)], c0 = pts[Math.max(i - 1, 0)], ax = new V3().subVectors(b, c0).normalize(), s0 = Math.abs(ax.y) > 0.9 ? new V3(1, 0, 0) : new V3(0, 1, 0), u = new V3().crossVectors(ax, s0).normalize(), w = new V3().crossVectors(ax, u);
            for (let j = 0; j <= sides; j++) { const th = j / sides * 6.2832, n = u.clone().multiplyScalar(Math.cos(th)).addScaledVector(w, Math.sin(th));
              TP.push(a.x + n.x * radii[i], a.y + n.y * radii[i], a.z + n.z * radii[i]); TN.push(n.x, n.y, n.z); TU.push(j / sides * 2, i * vscale); TCa.push(curTC[0], curTC[1]); }
          }
          for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < sides; j++) { const p = base + i * (sides + 1) + j, q = p + sides + 1; TI.push(p, q, p + 1, p + 1, q, q + 1); }
        };
        const grow = (k, rw, full) => {
          const H = Math.abs(rw[3]) * 0.62, px = rw[0], py = rw[1], pz = rw[2], gk = rw[5]; curTC = [px, pz];
          // crown volume by species: 0 rain tree (wide, flat umbrella), 1 round, 2 dense, 3 flowering (umbrella with red)
          const cy = [0.74, 0.68, 0.66, 0.72][k] * H, R = [[0.50, 0.17], [0.34, 0.28], [0.29, 0.30], [0.42, 0.18]][k].map(v => v * H), mixc = [[0, 2, 0, 1], [0, 1, 0, 1], [1, 0, 1, 0], [3, 0, 3, 1]][k];
          const n = Math.round((90 + 70 * Math.min(1, H / 28)) * (phone && !full ? 0.5 : 1)), cs = 0.19 * H, ox = px + (cr() - 0.5) * 0.06 * H, oz = pz + (cr() - 0.5) * 0.06 * H;
          const addCard = (x, y, z, dx, dy, dz, rl) => {
            // the card faces outward (a leaf spray lies along the crown's skin) with some chaos, rolled at random
            const nn = new V3(dx + (cr() - 0.5) * 0.9, dy * 1.3 + (cr() - 0.5) * 0.9 + 0.15, dz + (cr() - 0.5) * 0.9).normalize(), q = new Q().setFromUnitVectors(ZZ, nn).multiply(new Q().setFromAxisAngle(ZZ, cr() * 6.2832));
            const s = cs * (0.8 + cr() * 0.55), cell = mixc[Math.floor(cr() * 4)];
            // light: tops and the sunward skin are lit, the underside and the depth are dark; warmer green where the sun comes through the outer leaves
            const up = clamp(dy * 0.5 + 0.5, 0, 1), sd = clamp((dx * sunH.x + dz * sunH.y) * 0.5 + 0.5, 0, 1), sh = (0.30 + 0.78 * Math.pow(up, 1.2)) * (0.72 + 0.28 * rl) * (0.86 + 0.28 * sd) * (0.92 + cr() * 0.16) * gk;
            const aoK = AO ? 0.10 + 1.0 * Math.pow(clamp((rl - 0.4) / 0.6, 0, 1), 1.6) : 0.5 + 0.6 * Math.pow(clamp((rl - 0.4) / 0.6, 0, 1), 1.3), wm = env.day * 0.10 * up * sd * (AO ? 2.4 : 1);
            lists[cell].push({ tc: curTC, x, y, z, q, s, c: [sh * aoK * (1 + wm * 1.1), sh * aoK * (1 + wm * 0.6), sh * aoK * (1 - wm * 0.8)] });
          };
          for (let i = 0; i < n; i++) {
            // a point in the crown ellipsoid, most of them near its skin; the lower half is cut flatter (a canopy has a shadowed underside)
            const th = cr() * 6.2832, ph = Math.acos(1 - 2 * cr()), rl = 0.4 + 0.6 * Math.pow(cr(), 0.5);
            const dx = Math.sin(ph) * Math.cos(th), dz = Math.sin(ph) * Math.sin(th); let dy = Math.cos(ph); if (dy < 0) dy *= 0.55;
            addCard(ox + dx * R[0] * rl, py + cy + dy * R[1] * rl, oz + dz * R[0] * rl, dx, dy, dz, rl);
          }
          // the trunk: a tapered column up to the first fork, three or four limbs from there to the crown's edge
          const ft = (0.40 + cr() * 0.06) * H, rb = 0.019 * H, by = py - 0.4, bend = (cr() - 0.5) * 0.04 * H;
          tube([new V3(px, by, pz), new V3(px + bend, by + ft * 0.5, pz + bend * 0.6), new V3(ox, by + ft, oz)], [rb * 1.7, rb, rb * 0.62], 8, 0.1 * H / 8);
          for (let i = 0, nl = 3 + Math.floor(cr() * 2); i < nl; i++) { const a = i / nl * 6.2832 + cr(), tipD = R[0] * (0.5 + cr() * 0.3), tip = new V3(ox + Math.cos(a) * tipD, py + cy + R[1] * (-0.15 + cr() * 0.4), oz + Math.sin(a) * tipD), st = new V3(ox, by + ft, oz), mid = st.clone().lerp(tip, 0.5); mid.y -= 0.02 * H;
            tube([st, mid, tip], [rb * 0.6, rb * 0.4, rb * 0.15], 5, 0.1 * H / 5);
            // leaves grow along the outer half of every limb (so no limb ends bare in the air)
            for (let j = 0; j < 8; j++) { const f = 0.2 + 0.8 * (j + cr()) / 8, p = st.clone().lerp(tip, f); addCard(p.x, p.y + 0.02 * H, p.z, Math.cos(a), 0.4, Math.sin(a), 0.6); } }
        };
        rowsT.forEach((rows, k) => { for (const rw of rows) if (rw[8]) grow(k, rw); });
        const dm = new THREE.Object3D();
        lists.forEach((rows, cell) => { if (!rows.length) return; const cg = cgeo(cell), tca = new Float32Array(rows.length * 2); rows.forEach((rw, i) => { tca[i * 2] = rw.tc[0]; tca[i * 2 + 1] = rw.tc[1]; }); cg.setAttribute('aTC', new THREE.InstancedBufferAttribute(tca, 2)); const im = new THREE.InstancedMesh(cg, cm, rows.length);
          rows.forEach((rw, i) => { dm.position.set(rw.x, rw.y, rw.z); dm.quaternion.copy(rw.q); dm.scale.setScalar(rw.s); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix); col.setRGB(rw.c[0], rw.c[1], rw.c[2]); im.setColorAt(i, col); });
          im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; im.frustumCulled = false; im.userData.kind = 'outside'; im.userData.crowns = rows.length; scene.add(im); });
        window.__crowns = { trees: rowsT.reduce((n, rows) => n + rows.filter(rw => rw[8]).length, 0), cards: lists.reduce((n, l) => n + l.length, 0), trunkTris: TI.length / 3, far: rowsT.reduce((n, rows) => n + rows.filter(rw => !rw[8]).length, 0), nearest: Math.min(...rowsT.flat().filter(rw => rw[8]).map(rw => Math.hypot(rw[0] - CX, rw[2] - CZ))) };
        if (TP.length && barkMat) { const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(TP, 3)); tg.setAttribute('normal', new THREE.Float32BufferAttribute(TN, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(TU, 2)); tg.setAttribute('aTC', new THREE.Float32BufferAttribute(TCa, 2)); tg.setIndex(TI);
          const tm = new THREE.Mesh(tg, trunkMat); tm.frustumCulled = false; tm.userData.kind = 'outside'; scene.add(tm); }
        // --- the far ring (beyond NEARR): every tree there is ONE camera-facing impostor cut from the same crowns. At load, once, a reference tree of each species is grown with the very same
        // crown code (full card count) and drawn from 6 azimuths into one 1344 x 768 sheet (24 cells of 224 x 192, an 8 px gutter against mip bleed); a far tree is a quad turned about the vertical
        // axis toward the eye that crossfades the two nearest views (index by azimuth, a per-tree offset and mirror so neighbours differ). One draw call for all, no per-frame CPU.
        const IMP = { W: 26, Hh: 24, y0: -0.8, cw: 372, ch: 344, nv: 3, g: 4, H: 26 }, IS = IMP.H / 0.62;
        const farRows = rowsT.map((rows, k) => rows.filter(rw => !crowns || rw[9] >= FADE0).map(rw => [k, rw]));
        const nFar = farRows.reduce((n, l) => n + l.length, 0);
        if (nFar && renderer) {
          const t0 = performance.now(), sheet = new THREE.WebGLRenderTarget(IMP.cw * IMP.nv, IMP.ch * 4, { samples: 0, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
          sheet.texture.colorSpace = THREE.SRGBColorSpace; sheet.texture.anisotropy = 2;
          const bmat = new THREE.MeshBasicMaterial({ map: crowns, alphaTest: 0.4, side: THREE.DoubleSide, color: tint, toneMapped: false }), kmat = barkMat ? new THREE.MeshBasicMaterial({ map: barkMat.map, color: tint.clone().multiplyScalar(0.34), toneMapped: false }) : null;
          const cam = new THREE.OrthographicCamera(-IMP.W / 2, IMP.W / 2, IMP.Hh / 2, -IMP.Hh / 2, 1, 400), keep = { lists, TP, TN, TU, TI }, keepTC = TCa, oldRT = renderer.getRenderTarget(), oc = new THREE.Color(), oa = renderer.getClearAlpha(), oAuto = renderer.autoClear; renderer.getClearColor(oc);
          const vp = new THREE.Vector4(), sc = new THREE.Vector4(); renderer.getViewport(vp); renderer.getScissor(sc); const oST = renderer.getScissorTest();
          renderer.autoClear = true; renderer.setRenderTarget(sheet); renderer.setScissorTest(true); renderer.setClearColor(new THREE.Color(0.10, 0.17, 0.09), 0);
          const bdm = new THREE.Object3D(), bcol = new THREE.Color();
          for (let k = 0; k < 4; k++) {
            lists = [[], [], [], []]; TP = []; TN = []; TU = []; TI = []; TCa = [];
            AO = 1; grow(k, [0, 0, 0, IS, 0, 1, 1, 1, 1], true); AO = 0;
            const bs = new THREE.Scene();
            lists.forEach((rows, cell) => { if (!rows.length) return; const im = new THREE.InstancedMesh(cgeo(cell), bmat, rows.length);
              rows.forEach((rw, i) => { bdm.position.set(rw.x, rw.y, rw.z); bdm.quaternion.copy(rw.q); bdm.scale.setScalar(rw.s); bdm.updateMatrix(); im.setMatrixAt(i, bdm.matrix); bcol.setRGB(rw.c[0], rw.c[1], rw.c[2]); im.setColorAt(i, bcol); }); im.frustumCulled = false; bs.add(im); });
            if (TP.length && kmat) { const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(TP, 3)); tg.setAttribute('normal', new THREE.Float32BufferAttribute(TN, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(TU, 2)); tg.setIndex(TI); const tm = new THREE.Mesh(tg, kmat); tm.frustumCulled = false; bs.add(tm); }
            for (let v = 0; v < IMP.nv; v++) {
              const a = v / IMP.nv * 6.2832, cy = IMP.y0 + IMP.Hh / 2; cam.position.set(Math.sin(a) * 120, cy, Math.cos(a) * 120); cam.lookAt(0, cy, 0); cam.updateMatrixWorld();
              const x0 = v * IMP.cw + IMP.g, y0 = (3 - k) * IMP.ch + IMP.g, w = IMP.cw - 2 * IMP.g, h = IMP.ch - 2 * IMP.g;
              sheet.viewport.set(x0, y0, w, h); sheet.scissor.set(x0, y0, w, h); sheet.scissorTest = true; renderer.setRenderTarget(sheet);
              renderer.clear(); renderer.render(bs, cam);
            }
            bs.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); });
          }
          ({ lists, TP, TN, TU, TI } = keep); TCa = keepTC;
          renderer.setRenderTarget(oldRT); renderer.setScissorTest(oST); renderer.setViewport(vp); renderer.setScissor(sc); renderer.setClearColor(oc, oa); renderer.autoClear = oAuto; bmat.dispose(); kmat && kmat.dispose();
          // the far trees: one quad each
          const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); quad.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); quad.setIndex([0, 1, 2, 0, 2, 3]);
          const all = farRows.flat(), info = new Float32Array(all.length * 4), tn = new Float32Array(all.length * 3);
          // a leaf-scale detail on top of the sheet (the sheet is 7 px per metre, a phone shows a far tree at 10-16): the real crown texture, tiled at 5 m in world metres, modulates the colour
          // and breaks the silhouette's blurred edge into leaves; costs no memory (the crowns are loaded anyway), one gradient texture read
          let lumAvg = 0.3; try { const cv = canvas(48, 48), cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(crowns.image, 0, 0, 48, 48); const d = cx.getImageData(0, 0, 48, 48).data; let s = 0, n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { s += (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255; n++; } if (n) lumAvg = Math.pow(s / n, 2.2); } catch (e) { /* the default */ }
          const imat = new THREE.ShaderMaterial({
            uniforms: { uMap: { value: sheet.texture }, uHaze: { value: haze }, uIn: { value: new THREE.Vector4(IMP.g / IMP.cw, IMP.g / IMP.ch, 1 - 2 * IMP.g / IMP.cw, 1 - 2 * IMP.g / IMP.ch) }, uSz: { value: new THREE.Vector3(IMP.W, IMP.Hh, IMP.y0) }, uDet: { value: crowns }, uLum: { value: lumAvg } },
            vertexShader: `uniform vec4 uIn; uniform vec3 uSz; attribute vec4 aInfo; attribute vec3 aTint; varying vec2 vU0; varying vec2 vU1; varying float vBl; varying float vDist; varying vec3 vT; varying vec2 vLoc; varying float vTD;
void main() {
  vec3 ip = instanceMatrix[3].xyz; vTD = distance(ip.xz, cameraPosition.xz); float s = length(instanceMatrix[0].xyz) / ${IS.toFixed(3)};
  vec3 d = ip - cameraPosition; vec2 dh = normalize(d.xz + vec2(1e-5)); vec3 rt = vec3(-dh.y, 0.0, dh.x);
  float phi = atan(-dh.x, -dh.y) * aInfo.z;
  float f = (phi / 6.2831853 + 1.0) * ${IMP.nv}.0 + aInfo.y; float f0 = floor(f); vBl = smoothstep(0.30, 0.70, f - f0);
  float i0 = mod(f0, ${IMP.nv}.0), i1 = mod(f0 + 1.0, ${IMP.nv}.0), row = 3.0 - aInfo.x;
  float ux = aInfo.z > 0.0 ? uv.x : 1.0 - uv.x;
  vec2 q = vec2(uIn.x + ux * uIn.z, uIn.y + uv.y * uIn.w);
  vU0 = vec2((i0 + q.x) / ${IMP.nv}.0, (row + q.y) / 4.0); vU1 = vec2((i1 + q.x) / ${IMP.nv}.0, (row + q.y) / 4.0); vT = aTint; vLoc = vec2(position.x * uSz.x, uSz.z + position.y * uSz.y) * s;
  vec3 wp = ip + rt * position.x * uSz.x * s + vec3(0.0, uSz.z + position.y * uSz.y, 0.0) * s;
  vec4 mv = viewMatrix * vec4(wp, 1.0); vDist = length(mv.xyz); gl_Position = projectionMatrix * mv;
}`,
            fragmentShader: `uniform sampler2D uMap; uniform sampler2D uDet; uniform float uLum; uniform vec3 uHaze; varying vec2 vU0; varying vec2 vU1; varying float vBl; varying float vDist; varying vec3 vT; varying vec2 vLoc; varying float vTD;
void main() {
  float fd = smoothstep(${NEARR - FADE}.0, ${NEARR + FADE}.0, vTD); if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= fd) discard;
  vec4 a = texture2D(uMap, vU0), b = texture2D(uMap, vU1), c = mix(a, b, vBl);
  vec2 du = (vLoc + vec2(7.0, 3.0)) / 5.0; vec4 dt = textureGrad(uDet, vec2(0.502) + fract(du) * 0.496, dFdx(du) * 0.496, dFdy(du) * 0.496);
  if (c.a < 0.5 + 0.40 * (1.0 - dt.a) * (1.0 - smoothstep(0.75, 1.0, c.a))) discard;
  float dl = mix(uLum, dot(dt.rgb, vec3(0.3, 0.59, 0.11)), step(0.5, dt.a)), k = pow(clamp(dl / uLum, 0.2, 3.0), 0.85);
  float rim = 1.0 - smoothstep(0.55, 0.97, c.a);                       // the silhouette's thin outer leaves are translucent: the sun comes through them
  float lo = smoothstep(0.0, 2.8, vLoc.y + 0.8);                         // contact shadow: the foot of the trunk and the foliage on the ground are dark
  vec3 col = c.rgb * vT * mix(1.0, k, 0.95) * 0.95;
  col = col * (1.0 + rim * vec3(1.15, 1.0, 0.35)) * mix(0.35, 1.0, lo);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  float hz = smoothstep(40.0, 260.0, vDist) * 0.50;                      // aerial perspective: near is contrasty, far gives its depth to the air (a veil, not a wash)
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, hz);
}`, side: THREE.DoubleSide });
          const im = new THREE.InstancedMesh(quad, imat, all.length);
          all.forEach(([k, rw], i) => { const S = Math.abs(rw[3]) * (0.92 + 0.16 * hash(rw[2], rw[0])); bdm.position.set(rw[0], rw[1], rw[2]); bdm.rotation.set(0, 0, 0); bdm.scale.setScalar(S); bdm.updateMatrix(); im.setMatrixAt(i, bdm.matrix);
            info.set([k, Math.floor(hash(rw[0], rw[2]) * IMP.nv), rw[3] < 0 ? -1 : 1, 0], i * 4); tn.set([rw[5], rw[6], rw[7]], i * 3); });
          quad.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4)); quad.setAttribute('aTint', new THREE.InstancedBufferAttribute(tn, 3));
          im.frustumCulled = false; im.renderOrder = 1; im.userData.kind = 'outside'; scene.add(im);
          window.__impostors = { trees: all.length, ms: +(performance.now() - t0).toFixed(0), sheet: [sheet.width, sheet.height], mb: +(sheet.width * sheet.height * 4 * 1.33 / 1048576).toFixed(2), dump: () => { const b = new Uint8Array(sheet.width * sheet.height * 4); renderer.readRenderTargetPixels(sheet, 0, 0, sheet.width, sheet.height, b); return Array.from(b); } };
        }
      }
    }
  } else addWoods(wd);

  // --- the woods (look2, 22.12; the owner: the garden must look like the vision, p09): real 3D trees and palms (Poly Haven CC0: the jacaranda, the pachira, the fern's fronds
  // on palm and tree-fern trunks, an understory clump), rendered in Blender from 8 azimuths (design/museum-sky/garden-1222/woods.py + woods_pack.py) into ONE atlas
  // (data/rooms/outside/woods: KTX2 UASTC, mipmaps). Each tree is one quad turned about the vertical toward the eye that crossfades the two nearest views; layered in depth
  // from the 3D bed's edge (11.5 m) to 150 m: understory, tree ferns and palms in front, palms and small trees behind, canopy trees at the back. ONE draw, no CPU per frame.
  // The hour: the trees take the garden's tint (warm at five, blue by night, never black: a moonlit floor) and its haze by distance.
  function addWoods({ meta, tex }) {
    const t0 = performance.now(), T = meta.types, NT = T.length, NV = meta.views, [AW, AH] = meta.size, [CWp, CHp] = meta.cell, G = meta.gutter || 0, ti = n => T.findIndex(t => t.name === n);
    const rw = rng(4711), rows = [];
    // bands (distance from the glass): what grows there, how many (a phone: 0.75), and the scale range
    const BANDS = [
      [11.5, 26, { under: 5, treefern: 4, palm: 3, pachira: 1 }, 260, [0.85, 1.2]],
      [18, 55, { under: 3, palm: 4, palm2: 4, treefern: 2, pachira: 2, canopy: 2 }, 380, [0.95, 1.4]],
      [45, 150, { canopy: 5, palm2: 3, palm: 1, pachira: 1 }, 420, [1.0, 1.5]],
    ];
    for (const [d0, d1, mix, n0, [s0, s1]] of BANDS) {
      const bag = []; for (const [k, w] of Object.entries(mix)) { const i = ti(k); if (i >= 0) for (let j = 0; j < w; j++) bag.push(i); }
      const n = Math.round(n0 * (phone ? 0.75 : 1));
      for (let m = 0, t = 0; m < n && t < n * 40; t++) {
        const pp = pick(d0, d1); if (!pp) continue; const [px, pz, d] = pp;
        if (clearPath(px, pz) || pondQ(px, pz) < 1.6 || Math.abs(px - CX) > 150 || Math.abs(pz - CZ) > 150) continue;
        const sg = sight(px, pz); if (sg > 0.1 && hash(px * 1.3, pz * 0.7) < 0.9 * sg + 0.1) continue;      // (the view to the pond stays open)
        if (fbm(px / 23 + 31, pz / 23) < 0.2) continue;                                                      // (clearings: the woods are clumps, not a lawn of trees)
        const k = bag[Math.floor(rw() * bag.length)], s = s0 + rw() * (s1 - s0), g = 0.86 + rw() * 0.24;
        rows.push([px, Hs(px, pz) - 0.15, pz, s, k, Math.floor(rw() * NV), rw() < 0.5 ? -1 : 1, g, g * (0.96 + rw() * 0.08), g * (0.9 + rw() * 0.08)]); m++;
      }
    }
    // their shadows on the lawn (painted once into the ground, as the old crowns did): a soft patch away from the sun
    if (env.day > 0.05) { const gx = g.getContext('2d'), sx = -SUN.x / Math.max(SUN.y, 0.25), sz = -SUN.z / Math.max(SUN.y, 0.25);
      for (const q of rows) { const t = T[q[4]], hc = t.tall * q[3] * 0.5, S = t.w * q[3] * 0.32, px = (q[0] + sx * hc * 0.6 - (CX - SPAN / 2)) / SPAN * MP, py = (q[2] + sz * hc * 0.6 - (CZ - SPAN / 2)) / SPAN * MP, rp = Math.max(2, S / SPAN * MP);
        if (px < -rp || py < -rp || px > MP + rp || py > MP + rp) continue; const gr = gx.createRadialGradient(px, py, 0, px, py, rp); gr.addColorStop(0, `rgba(10,24,10,${0.3 * env.day})`); gr.addColorStop(1, 'rgba(10,24,10,0)'); gx.fillStyle = gr; gx.fillRect(px - rp, py - rp, 2 * rp, 2 * rp); }
      macro.needsUpdate = true; }
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
    const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
    const aP = new Float32Array(rows.length * 4), aI = new Float32Array(rows.length * 4), aC = new Float32Array(rows.length * 3), sz = new Float32Array(NT * 4);
    rows.forEach((q, i) => { aP.set([q[0], q[1], q[2], q[3]], i * 4); aI.set([q[4], q[5], q[6], 0], i * 4); aC.set([q[7], q[8], q[9]], i * 3); });
    T.forEach((t, i) => sz.set([t.w, t.h, t.y0, 0], i * 4));
    quad.setAttribute('aP', new THREE.InstancedBufferAttribute(aP, 4)); quad.setAttribute('aI', new THREE.InstancedBufferAttribute(aI, 4)); quad.setAttribute('aC', new THREE.InstancedBufferAttribute(aC, 3)); quad.instanceCount = rows.length;
    // night: the garden's own tint is a deep blue; a floor of moonlight keeps the woods a readable, layered silhouette (never a black wall); dusk: warm
    const nightK = env.night * (1 - env.day), lift = new THREE.Vector3(0.05, 0.075, 0.11).multiplyScalar(nightK);
    const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uMap: { value: tex }, uHaze: { value: haze }, uTint: { value: new THREE.Vector3(tint.r, tint.g, tint.b) }, uLift: { value: lift }, uSz: { value: sz }, uTime: uT, uIn: { value: new THREE.Vector4(G / CWp, G / CHp, 1 - 2 * G / CWp, 1 - 2 * G / CHp) } },
      vertexShader: `uniform vec4 uSz[${NT}]; uniform vec4 uIn; uniform float uTime; attribute vec4 aP; attribute vec4 aI; attribute vec3 aC;
varying vec2 vU0; varying vec2 vU1; varying float vBl; varying float vDist; varying vec3 vC; varying float vY;
void main() {
  int ti = int(aI.x + 0.5); vec4 S = uSz[ti]; float s = aP.w;
  vec2 dh = normalize(cameraPosition.xz - aP.xz + vec2(1e-5)); vec3 rt = vec3(dh.y, 0.0, -dh.x);
  float phi = atan(dh.x, dh.y) * aI.z;                                       // (the azimuth the eye sees the tree from; mirrored trees see their own mirror)
  float f = fract(phi / 6.2831853 + 1.0) * ${NV}.0 + aI.y, f0 = floor(f); vBl = smoothstep(0.25, 0.75, f - f0);
  float i0 = mod(f0, ${NV}.0), i1 = mod(f0 + 1.0, ${NV}.0);
  float ux = aI.z > 0.0 ? position.x + 0.5 : 0.5 - position.x;
  vec2 q = vec2(uIn.x + ux * uIn.z, uIn.y + (1.0 - position.y) * uIn.w);   // (the atlas's first row is its top: KTX2 is not flipped)
  vU0 = vec2((i0 + q.x) / ${NV}.0, (aI.x + q.y) / ${NT}.0); vU1 = vec2((i1 + q.x) / ${NV}.0, (aI.x + q.y) / ${NT}.0);
  float h = position.y * S.y * s, sway = sin(uTime * 0.6 + aP.x * 0.13 + aP.z * 0.07) * 0.018 * h * position.y;      // (a slow lean of the crown, a few cm a metre at the top)
  vec3 wp = aP.xyz + rt * (position.x * S.x * s + sway) + vec3(0.0, S.z * s + h, 0.0);
  vec4 mv = viewMatrix * vec4(wp, 1.0); vDist = length(mv.xyz); vC = aC; vY = S.z * s + h; gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: `uniform sampler2D uMap; uniform vec3 uHaze; uniform vec3 uTint; uniform vec3 uLift; varying vec2 vU0; varying vec2 vU1; varying float vBl; varying float vDist; varying vec3 vC; varying float vY;
void main() {
  vec4 a = texture2D(uMap, vU0), b = texture2D(uMap, vU1), c = mix(a, b, vBl);
  if (c.a < 0.5) discard;
  vec3 col = c.rgb * vC * uTint * mix(0.55, 1.0, smoothstep(0.0, 2.5, vY)) + uLift * c.rgb / max(0.08, dot(c.rgb, vec3(0.33)));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  float hz = smoothstep(30.0, 240.0, vDist) * 0.62;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, hz);
}` });
    const mesh = new THREE.Mesh(quad, mat); mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.userData.kind = 'outside'; mesh.userData.woods = true; scene.add(mesh);
    window.__woods = { trees: rows.length, types: T.map(t => t.name), byType: T.map((t, i) => rows.filter(q => q[4] === i).length), atlas: [AW, AH], mb: +((tex.userData.bytes || (tex.mipmaps || []).reduce((n, m) => n + (m.data ? m.data.byteLength : 0), 0)) / 1048576).toFixed(2), ms: +(performance.now() - t0).toFixed(0) };
  }
  // light in the woods (garden-1223, p09: "light shafts through trees"): soft sun shafts falling through the canopy by day (warmer and longer at
  // five), and low lights set into the path's edge by night (G2). ONE instanced mesh each (one draw), additive, no texture, no CPU per frame:
  // a shaft is a quad turned about its own axis toward the eye; it shows most when the visitor looks toward the sun, and fades out near the
  // eye (never a card to walk into). Behind the glass only: they stand between the bed's back and the woods (9-34 m out) and along the path.
  const light = { shafts: 0, lamps: 0 }; const lightMeshes = [];      // (the proof hides them by hand: garden-1223/shafts_proof.cjs)
  {
    const rl = rng(1223), lp = (d0, d1) => { for (let t = 0; t < 80; t++) { const px = -d1 + rl() * (HX + 2 * d1), pz = -d1 + rl() * (HZ + 2 * d1), d = dist(px, pz); if (d >= d0 && d <= d1) return [px, pz, d]; } return null; };
    const sunK = clamp((env.day - 0.12) / 0.5, 0, 1) * (1 - 0.6 * env.night);
    if (sunK > 0.02 && !/[?&]noshafts/.test(location.search)) {
      const el = clamp(env.elev, 28, 62) * Math.PI / 180, sh = new THREE.Vector2(SUN.x, SUN.z).normalize(), axis = new THREE.Vector3(sh.x * Math.cos(el), Math.sin(el), sh.y * Math.cos(el));
      const rows = [], N = phone ? 22 : 34;
      for (let n = 0, t = 0; n < N && t < 600; t++) {
        let pp; if (n < 9) { const z = HZ + 16 + rl() * 40; pp = [pathX(z) + (rl() - 0.5) * 7, z]; } else pp = lp(9, 34);
        if (!pp || pondQ(pp[0], pp[1]) < 1.6 || (pp[0] > 17 && pp[0] < 56 && pp[1] > 78 && pp[1] < 102)) continue;      // (no shaft stands through the garden chapel)
        rows.push([pp[0], Hs(pp[0], pp[1]) - 0.3, pp[1], 18 + rl() * 10, 0.5 + rl() * 1.3, rl() * 6.283]); n++;
      }
      const g = new THREE.InstancedBufferGeometry(); g.instanceCount = rows.length;
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(rows.flatMap(q => [q[0], q[1], q[2], q[3]])), 4));
      g.setAttribute('aW', new THREE.InstancedBufferAttribute(new Float32Array(rows.flatMap(q => [q[4], q[5]])), 2));
      const warm = clamp(env.warm, 0, 1), colr = new THREE.Vector3(1.0, 0.95 - 0.2 * warm, 0.82 - 0.36 * warm).multiplyScalar((0.42 + 0.12 * warm) * sunK);
      const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
        uniforms: { uAxis: { value: axis }, uCol: { value: colr }, uTime: uT, uHaze: { value: haze } },
        vertexShader: `uniform vec3 uAxis; attribute vec4 aP; attribute vec2 aW; varying vec2 vUV; varying float vK; varying float vPh;
void main() {
  vec3 mid = aP.xyz + uAxis * aP.w * 0.5, sd = normalize(cross(uAxis, cameraPosition - mid));
  vec3 wp = aP.xyz + uAxis * (position.y * aP.w) + sd * position.x * aW.x * (0.7 + 0.5 * position.y);
  vec4 mv = viewMatrix * vec4(wp, 1.0); float d = length(mv.xyz);
  vUV = position.xy; vPh = aW.y;
  vK = smoothstep(5.0, 12.0, d) * (1.0 - smoothstep(60.0, 110.0, d)) * (0.45 + 0.55 * pow(max(dot(normalize(wp - cameraPosition), uAxis), 0.0), 2.0));
  gl_Position = projectionMatrix * mv;
}`,
        fragmentShader: `uniform vec3 uCol; uniform float uTime; varying vec2 vUV; varying float vK; varying float vPh;
void main() {
  float x = vUV.x, y = vUV.y, a = pow(1.0 - x * x, 3.0) * smoothstep(0.0, 0.4, y) * (1.0 - smoothstep(0.7, 1.0, y));
  a *= 0.7 + 0.3 * sin(uTime * 0.09 + vPh + y * 3.0);      // (a shaft slowly breathes as the leaves above it move)
  gl_FragColor = vec4(uCol * a * vK, 1.0);
}` });
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 4; m.userData.kind = 'outside'; m.userData.shafts = true; m.name = 'garden:shafts'; scene.add(m); lightMeshes.push(m);
      light.shafts = rows.length; light.sunK = +sunK.toFixed(2);
    }
    // night: a low light every ~6.5 m in the path's edge, a little glow on the stone and a pool of warm light round it (both on the ground: nothing floats)
    const lampK = clamp(env.lamps, 0, 1) * clamp(env.night * 1.4, 0, 1);
    if (lampK > 0.05) {
      const rows = []; for (let dz = 3.5, s = 1; dz < 68; dz += 6.5, s = -s) { const z = HZ + dz, x = pathX(z) + s * (pathW(z) + 0.25); rows.push(x, Hs(x, z) + 0.03, z, s); }
      const n = rows.length / 4, g = new THREE.InstancedBufferGeometry(); g.instanceCount = n;
      // two quads: 0-3 the pool lying on the ground (4.6 m), 4-7 the glow of the light itself, standing, turned to the eye (0.5 m, its foot on the ground)
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, -1, 0, 1, 1, 0, 1, 1, 2, 1, -1, 2, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
      g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(rows), 4));
      const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2,
        uniforms: { uK: { value: lampK } },
        vertexShader: `attribute vec4 aP; varying vec2 vUV; varying float vG; varying float vD;
void main() {
  vec3 wp; vG = position.z; vUV = position.xy;
  if (position.z < 0.5) wp = aP.xyz + vec3(position.x * 2.3, 0.0, position.y * 2.3);
  else { vec2 dh = normalize(cameraPosition.xz - aP.xz + vec2(1e-5)); wp = aP.xyz + vec3(dh.y, 0.0, -dh.x) * position.x * 0.22 + vec3(0.0, position.y * 0.18, 0.0); vUV.y -= 0.6; }
  vec4 mv = viewMatrix * vec4(wp, 1.0); vD = length(mv.xyz); gl_Position = projectionMatrix * mv;
}`,
        fragmentShader: `uniform float uK; varying vec2 vUV; varying float vG; varying float vD;
void main() {
  float r = length(vUV), a = vG < 0.5 ? pow(max(1.0 - r, 0.0), 1.7) * 0.85 : pow(max(1.0 - r, 0.0), 3.0) * 1.6;
  gl_FragColor = vec4(vec3(1.0, 0.72, 0.42) * a * uK * (1.0 - smoothstep(55.0, 95.0, vD)), 1.0);
}` });
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 4; m.userData.kind = 'outside'; m.userData.pathLights = true; m.name = 'garden:pathlights'; scene.add(m); lightMeshes.push(m);
      light.lamps = n; light.lampK = +lampK.toFixed(2);
    }
    light.env = { day: +env.day.toFixed(2), night: +env.night.toFixed(2), warm: +env.warm.toFixed(2), lamps: +(env.lamps || 0).toFixed(2), elev: +env.elev.toFixed(1) };
    try { window.__gardenLight = light; window.__gardenLightMeshes = lightMeshes; } catch (e) { /* no window */ }
  }
  // ground mist: soft low sheets over the pond and the hollows (more of it at dawn, dusk and night), drifting a little in the wind
  {
    const c = canvas(128, 128), y = c.getContext('2d'), gr = y.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); y.fillStyle = gr; y.fillRect(0, 0, 128, 128);
    const mt = new THREE.CanvasTexture(c); mt.colorSpace = THREE.SRGBColorSpace;
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); g.setAttribute('aBend', new THREE.Float32BufferAttribute(new Float32Array(4).fill(0.25), 1));
    const rows = []; for (let i = 0; i < 6; i++) rows.push([POND.x + (r() - 0.5) * POND.rx * 1.6, 0.35 + r() * 0.5, POND.z + (r() - 0.5) * POND.rz * 1.6, 14 + r() * 12]);
    for (let n = 0, t = 0; n < 9 && t < 200; t++) { const pp = pick(8, 70); if (!pp || clearPath(pp[0], pp[1])) continue; const hh = Hs(pp[0], pp[1]); if (hh > 0.6) continue; rows.push([pp[0], hh + 0.4 + r() * 0.5, pp[1], 16 + r() * 16]); n++; }
    const mm = hazy(new THREE.MeshBasicMaterial({ map: mt, color: new THREE.Color(...hazeRGB.map(v => v / 255)), transparent: true, opacity: clamp(0.22 + env.warm * 0.25 + env.night * 0.15, 0, 0.55), depthWrite: false, toneMapped: false }), { wind: true, noAO: true });
    const im = new THREE.InstancedMesh(g, mm, rows.length); rows.forEach((rw, i) => { dummy.position.set(rw[0], rw[1], rw[2]); dummy.rotation.set(0, r() * 6.28, 0); dummy.scale.set(rw[3], 1, rw[3] * 0.7); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
    im.frustumCulled = false; im.renderOrder = 3; im.userData.kind = 'outside'; im.userData.mist = true; scene.add(im);
  }
  { const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)); const tick = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); tick.frustumCulled = false; tick.onBeforeRender = () => { uT.value = life && life.hold != null ? life.hold : performance.now() / 1000; }; scene.add(tick); }   // the wind's clock
  // the pond's mirror: ONE cube map drawn from just above the water at load (the hour is fixed for a visit), the pond itself left out; the shader only samples it
  if (pondRef && renderer) {
    const t0 = performance.now(), size = phone ? 256 : 512;
    const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const cc = new THREE.CubeCamera(0.3, 700, rt); cc.position.set(POND.x, 1.2, POND.z);
    // only the outdoors and the sky go in (drawing the rooms too would upload every picture of every room to the GPU: 58 -> 166 textures)
    const hid = scene.children.filter(c => c.visible && c.userData.kind !== 'outside' && !c.isLight && !c.isCamera); hid.forEach(c => { c.visible = false; });
    pondRef.wm.visible = false; cc.update(renderer, scene); pondRef.wm.visible = true; hid.forEach(c => { c.visible = true; });
    pondRef.mat.uniforms.uEnv.value = rt.texture; pondRef.mat.uniforms.uHave.value = 1;
    window.__pondCube = { ms: +(performance.now() - t0).toFixed(1), size };
  }
  // life (11, eco): a few birds crossing the sky, ONE instanced mesh = one draw, flying and flapping in the vertex shader on the wind's clock (no CPU per frame); with the pond's ripples and
  // the trees' sway they run only while a zone is on screen (space.js: 15 fps, not on a hidden page, not after the camera has stood still ~12 s, not under reduced motion)
  if (life && env.day > 0.2) {
    const NB = 7, bg = new THREE.BufferGeometry();
    // a wing is a thin triangle pair: root at the body, tip out to the side; the shader lifts the tip (x is the span, 1 = tip)
    bg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.5, 0, 0, 0.4, -1, 0, 0.05,  0, 0, -0.5, 1, 0, 0.05, 0, 0, 0.4], 3));
    const aP = new Float32Array(NB * 4), aV = new Float32Array(NB * 4), rb = rng(77);
    for (let i = 0; i < NB; i++) { const fl = i < 4 ? 0 : 1, a = (fl ? 2.2 : 0.5) + (rb() - 0.5) * 0.15;      // two small flocks, each on its own bearing
      aP.set([(rb() - 0.5) * 16, 38 + fl * 12 + rb() * 8, (rb() - 0.5) * 16, rb() * 6.28], i * 4); aV.set([Math.cos(a), Math.sin(a), 5 + rb() * 2 + fl * 1.5, 7 + rb() * 3], i * 4); }
    bg.setAttribute('aP', new THREE.InstancedBufferAttribute(aP, 4)); bg.setAttribute('aV', new THREE.InstancedBufferAttribute(aV, 4));
    const bm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthWrite: false, fog: false, toneMapped: false,
      uniforms: { uTime: uT, uC: { value: new THREE.Vector3(...[0.05, 0.055, 0.07].map((v, i) => v * env.tint[i])) }, uHaze: { value: haze }, uMid: { value: new THREE.Vector3(HX + 20, 0, HZ / 2) } },
      vertexShader: `uniform float uTime; uniform vec3 uMid; attribute vec4 aP; attribute vec4 aV; varying float vK;
void main() { float u = mod(aV.z * uTime + aP.w * 9.0, 300.0) - 150.0;                       // along the bearing, wrapping every 300 m
  vec2 d = aV.xy, n = vec2(-d.y, d.x); vec3 w = position * 1.1;                              // a 2.2 m span
  float fl = (0.3 + sin(uTime * aV.w + aP.w) * 0.7) * abs(w.x);        // the wing tip rises and falls (a V held up, beating)
  vec2 xz = vec2(w.x * n.x + w.z * d.x, w.x * n.y + w.z * d.y);
  vec3 p = uMid + vec3(aP.x, aP.y + sin(uTime * 0.6 + aP.w) * 0.8 + fl, aP.z) + vec3(d.x * u, 0.0, d.y * u) + vec3(xz.x, 0.0, xz.y);
  vK = clamp(length(p - uMid) / 190.0, 0.0, 1.0); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform vec3 uC; uniform vec3 uHaze; varying float vK; void main() { gl_FragColor = vec4(mix(uC, uHaze, 0.08 + vK * 0.35), 1.0); }` });
    const birds = new THREE.InstancedMesh(bg, bm, NB); birds.frustumCulled = false; birds.renderOrder = 4; birds.userData.kind = 'outside'; scene.add(birds);
  }
  if (life) life.zones.push([POND.x, 0.5, POND.z, 16], [HX + 25, 6, HZ / 2, 32], [HX + 20, 45, HZ / 2, 45]);      // pond, the planting east of the glass, the birds' sky
  mark();
  if (o.garden3d) import('./garden3d.js').then(m => m.addGarden3d({ THREE, scene, renderer, hazy, tint, phone, mark, P: { dist, Hs, clearPath, pondQ, sight, HX, HZ, ent } })).catch(e => console.warn('garden3d', e));
}
