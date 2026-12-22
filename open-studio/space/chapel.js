// The half-scale Sistine Chapel (22.12, the owner's choice: half scale, from public-domain photographs, no licence, no AI imagery).
// synth.js places it (spec.chapels: its frame on the floor, its size) and draws its outer walls, door and label like any wall of the
// museum; this module draws its inside: the barrel vault with Michelangelo's ceiling, the Last Judgment on the altar wall, the
// fifteenth-century frescoes in their band, the painted curtains below them, the windows above, the marble floor.
//
// Pictures (made by studio/design/museum-sky/sistine/build.py, sources in its SOURCES.md): the ceiling is ONE developed picture of
// the vault (7068 x 16000) cut into 3 x 4 tiles, each kept as KTX2 at 1024 (far), 2048 (near) and full (in focus); the Last Judgment
// at 1024 / 2048 / 4096; the wall frescoes at 1024 / 2048; a 1024 JPEG of each for a GPU with no compressed format.
//
// Cost (the owner's budget: draws only when near or inside, <= 260 draws where you stand, <= 460 MB, no slower first frame):
//  - portal culling: the inside is ONE group, drawn only when the camera is inside the room or the doorway is in view from outside
//    within DOOR_FAR m (the walls are closed but for the door, so nothing else can see in); hidden, it is also out of the mirror's draw.
//  - nothing loads before the first frame (space.js imports this after it) and no picture loads before the inside is first seen;
//    hidden for HOLD_MS and farther than FREE_M, every picture is let go (the walls keep their flat colour).
//  - in the room: every tile at 1024; a tile or panel in view within NEAR_M at 2048; the one or two the visitor looks straight at
//    (within FOCUS_DEG of the view's centre) at full. The room's pictures are held under CAP_MB.
import { sharedKtx2 } from './texopt.js';

const DOOR_FAR = 70, HOLD_MS = 15000, FREE_M = 40, NEAR_M = 15, FOCUS_DEG = 24, CAP_MB = 150, LOADS = 2;

export async function addChapel({ THREE, scene, spec, renderer, camera, bytes, mark }) {
  const list = [];
  for (const c of spec.chapels || []) { try { list.push(await build(THREE, scene, renderer, c, bytes, mark)); } catch (e) { console.warn('chapel', c.id, e); } }
  return {
    update(now) { for (const c of list) c.update(camera, now); },
    info: () => (list[0] ? list[0].info() : null),
    tint: on => { for (const c of list) c.tint(on); },      // (the proof: every picture of the room multiplied by magenta, so a pixel read tells the room's pixels from the hall's)
  };
}

async function build(THREE, scene, renderer, C, bytes, mark) {
  const base = new URL((/^(\/|[a-z]+:)/i.test(C.base) ? '' : '../') + C.base.replace(/\/?$/, '/'), import.meta.url).href;      // (the Desk's preview hands it an absolute path: taken as it is)
  const L = C.len, W = C.w, HS = C.hs, HC = C.hc, A = W / 2, B = HC - HS, DW = C.door[0], DH = C.door[1], TH = C.th || 0.3, HO = HC + TH;
  const WAYS = (C.ways || []).filter(g => (g.z === 1 || g.z === -1) && g.a - g.w / 2 > 0.5 && g.a + g.w / 2 < L - 0.5);      // (its side doorways, the plan's `ways`: z the side, a the middle along the axis)
  // a long wall (inner at |z| = A, or the shell's outer face) as a shape in the plane's own x (the axis, mirrored on the +z side, which faces -z) with its doorways cut
  const longShape = (side, mirror, w, x0, h, y0) => { const s = new THREE.Shape(); s.moveTo(x0, y0); s.lineTo(x0 + w, y0); s.lineTo(x0 + w, y0 + h); s.lineTo(x0, y0 + h); s.lineTo(x0, y0);
    for (const g of WAYS.filter(q => q.z === side)) { const c = mirror ? -(g.a - L / 2) : g.a - L / 2, hp = new THREE.Path(); hp.moveTo(c - g.w / 2, y0 + 0.001); hp.lineTo(c - g.w / 2, y0 + g.h); hp.lineTo(c + g.w / 2, y0 + g.h); hp.lineTo(c + g.w / 2, y0 + 0.001); hp.lineTo(c - g.w / 2, y0 + 0.001); s.holes.push(hp); }
    return s; };
  const ax = new THREE.Vector3(C.ax[0], 0, C.ax[1]), cr = new THREE.Vector3(C.cr[0], 0, C.cr[1]), frame = new THREE.Matrix4().makeBasis(ax, new THREE.Vector3(0, 1, 0), cr).setPosition(C.o[0], 0, C.o[1]);
  // --- the brick shell, seen from the hall: its four faces, the roof, the doorway's jambs and head, as ONE mesh (one draw wherever it is in view; the Square is near its
  //     draw budget, 22.12). Drawn first, before the room's pictures are even asked for, so the building stands as soon as the museum does.
  const outer = new THREE.Group(); outer.matrixAutoUpdate = false; outer.matrix.copy(frame); outer.matrixWorldNeedsUpdate = true; outer.name = 'chapel-shell-' + C.id;
  { const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js'), parts = [];
    const put = (geo, rotY, x, y, z, rotX = 0) => { geo.rotateX(rotX); geo.rotateY(rotY); geo.translate(x, y, z); parts.push(geo.index ? geo.toNonIndexed() : geo); };
    const face = (w, h) => { const q = new THREE.PlaneGeometry(w, h), uv = q.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 2, uv.getY(i) * h / 2); return q; };      // (uv in 2 m: the stucco repeats at its true size)
    for (const side of [1, -1]) { if (!WAYS.some(g => g.z === side)) { put(face(L + 2 * TH, HO), side > 0 ? 0 : Math.PI, L / 2, HO / 2, side * (A + TH)); continue; }
      // (a face with doorways: mirrored like the plane it replaces, so its x is the axis; uv in 2 m)
      const e = new THREE.ShapeGeometry(longShape(side, side < 0, L + 2 * TH, -(L / 2 + TH), HO, 0)), p = e.attributes.position, uv = e.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 2, p.getY(i) / 2);
      put(e, side > 0 ? 0 : Math.PI, L / 2, 0, side * (A + TH)); }
    for (const g of WAYS) { const zc = g.z * (A + TH / 2);      // (each side doorway's jambs and head, through the wall's whole depth)
      put(face(TH, g.h), Math.PI / 2, g.a - g.w / 2, g.h / 2, zc); put(face(TH, g.h), -Math.PI / 2, g.a + g.w / 2, g.h / 2, zc); put(face(g.w, TH), 0, g.a, g.h, zc, Math.PI / 2); }
    put(face(W + 2 * TH, HO), -Math.PI / 2, -TH, HO / 2, 0);
    put(face(L + 2 * TH, W + 2 * TH), 0, L / 2, HO, 0, -Math.PI / 2);
    { const s = new THREE.Shape(), WO = W / 2 + TH; s.moveTo(-WO, 0); s.lineTo(WO, 0); s.lineTo(WO, HO); s.lineTo(-WO, HO); s.lineTo(-WO, 0);
      const h = new THREE.Path(); h.moveTo(-DW / 2, 0); h.lineTo(-DW / 2, DH); h.lineTo(DW / 2, DH); h.lineTo(DW / 2, 0); h.lineTo(-DW / 2, 0); s.holes.push(h);
      const e = new THREE.ShapeGeometry(s), p = e.attributes.position, uv = e.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 2, p.getY(i) / 2); put(e, Math.PI / 2, L + TH, 0, 0); }
    put(face(TH, DH), 0, L + TH / 2, DH / 2, DW / 2); put(face(TH, DH), Math.PI, L + TH / 2, DH / 2, -DW / 2); put(face(TH, DW), 0, L + TH / 2, DH, 0, Math.PI / 2);      // (the jambs and the head: the wall's real depth)
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; const x = cv.getContext('2d'); x.fillStyle = '#e8e0d2'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 22000; i++) { const v = Math.random() < 0.5 ? 255 : 0; x.fillStyle = `rgba(${v},${v},${v},${Math.random() * 0.07})`; x.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 3, 1 + Math.random() * 3); }
    x.strokeStyle = 'rgba(90,70,50,0.10)'; x.lineWidth = 2; for (let k = 0; k < 512; k += 512 / 14) { x.beginPath(); x.moveTo(0, k); x.lineTo(512, k); x.stroke(); }      // (faint courses of the brick under the render)
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const m = new THREE.Mesh(mergeGeometries(parts, false), new THREE.MeshBasicMaterial({ map: t, color: C.tone || '#b7a189', toneMapped: false, side: THREE.DoubleSide })); m.name = 'chapel-shell'; m.userData.kind = 'chapel-shell'; outer.add(m); parts.forEach(q => q.dispose()); }
  let labelMesh = null;
  if (C.label) { const Lb = C.label, U = new THREE.Vector3(...Lb.u), N = new THREE.Vector3(...Lb.normal), up = new THREE.Vector3(0, 1, 0), t = await new THREE.TextureLoader().loadAsync(Lb.texture); t.colorSpace = THREE.SRGBColorSpace;
    labelMesh = new THREE.Mesh(new THREE.PlaneGeometry(Lb.size[0], Lb.size[1]), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
    labelMesh.matrixAutoUpdate = false; labelMesh.matrix.makeBasis(U, up, N).setPosition(new THREE.Vector3(...Lb.origin).addScaledVector(U, Lb.size[0] / 2).addScaledVector(up, -Lb.size[1] / 2)); labelMesh.visible = false; labelMesh.name = 'chapel-label'; scene.add(labelMesh); }
  scene.add(outer); mark();
  const J = await (await fetch(base + 'chapel.json', { cache: 'no-cache' })).json();
  // the room's own frame: x along the axis (0 at the altar wall, L at the entrance), y up, z across (+z: the side on the picture's left)
  const g = new THREE.Group(); g.name = 'chapel-' + C.id;
  g.matrixAutoUpdate = false; g.matrix.copy(frame); g.matrixWorldNeedsUpdate = true;
  g.visible = false; scene.add(g);
  const inv = new THREE.Matrix4().copy(g.matrix).invert();
  let ktx = null;
  try { const k = await sharedKtx2(renderer), w = k.workerConfig || {}; if (w.astcSupported || w.etc2Supported || w.etc1Supported || w.bptcSupported || w.dxtSupported || w.pvrtcSupported) ktx = k; } catch (e) { ktx = null; }
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const mat = (col, vc) => new THREE.MeshBasicMaterial({ color: col, toneMapped: false, side: THREE.DoubleSide, vertexColors: !!vc });
  const canvasTex = cv => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };

  // --- the vault: an ellipse across (half-width A, rise B, springing at HS), developed by arc length so the stitched picture lies on it as painted
  const N = 1200, cum = [0];
  for (let i = 1; i <= N; i++) { const a0 = Math.PI * (i - 1) / N, a1 = Math.PI * i / N; cum.push(cum[i - 1] + Math.hypot(A * (Math.cos(a1) - Math.cos(a0)), B * (Math.sin(a1) - Math.sin(a0)))); }
  const ARC = cum[N], thetaAt = s => { const d = s * ARC; let lo = 0, hi = N; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] < d) lo = m; else hi = m; } const f = (d - cum[lo]) / Math.max(1e-9, cum[hi] - cum[lo]); return Math.PI * (lo + f) / N; };
  const [GC, GR] = J.grid, items = [];
  for (const t of J.tiles) {
    const nu = 18, nv = 10, pos = [], uv = [], col = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const s = (t.c + i / nu) / GC, tt = (t.r + j / nv) / GR, th = thetaAt(s);
      pos.push(L * (1 - tt), HS + B * Math.sin(th), A * Math.cos(th));
      uv.push(i / nu, 1 - j / nv);
      const k = 0.97 - 0.09 * Math.sin(th); col.push(k, k, k);      // (the crown a little in shade: the light comes from the windows below it)
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry(); geo.setIndex(idx); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, mat(t.avg ? '#' + t.avg : '#b8a68a', true)); m.name = `chapel-ceil-r${t.r}c${t.c}`; g.add(m);
    items.push({ id: `ceil-r${t.r}c${t.c}`, mesh: m, lv: t.lv, order: ['1024', '2048', 'full'] });
  }
  // --- the walls' own painting (drawn here, not photographs): the painted curtains, the cornices, the frames of the frescoes, pilasters, windows
  const BAY = L / 6, BAND = [2.95, 4.8];
  const wallCanvas = (len, h, opts = {}) => {
    const PX = 96, cv = document.createElement('canvas'); cv.width = Math.min(2048, Math.round(len * PX / 4) * 4); cv.height = Math.round(h * PX / 4) * 4;
    const x = cv.getContext('2d'), sx = cv.width / len, sy = cv.height / h, Y = y => cv.height - y * sy;
    x.fillStyle = '#d9cdb4'; x.fillRect(0, 0, cv.width, cv.height);
    // the curtains (the lowest tier, painted in fresco as hanging cloth in silver and gold): folds as soft vertical shade, a damask of small diamonds
    const cy = 2.8;
    for (let px = 0; px < cv.width; px++) { const a = px / sx, f = 0.5 + 0.35 * Math.sin(a * 2 * Math.PI / 0.42) + 0.15 * Math.sin(a * 2 * Math.PI / 0.17 + 1.3); const v = Math.round(168 + 34 * f); x.fillStyle = `rgb(${v + 6},${v + 4},${v - 4})`; x.fillRect(px, Y(cy - 0.12), 1, (cy - 0.47) * sy); }
    x.fillStyle = 'rgba(150,120,64,0.10)'; for (let a = 0.1; a < len; a += 0.42) for (let y = 0.6; y < cy - 0.3; y += 0.36) { const X = a * sx, YY = Y(y); x.beginPath(); x.arc(X, YY, 3.5, 0, 7); x.fill(); }      // (the damask: barely there, as on the faded fresco)
    x.fillStyle = '#b39a62'; x.fillRect(0, Y(cy), cv.width, 0.12 * sy); x.fillStyle = 'rgba(120,96,52,0.5)'; for (let a = 0; a < len; a += 0.06) x.fillRect(a * sx, Y(cy - 0.12), 2, 0.07 * sy);      // (the gilt hem and its fringe)
    x.fillStyle = '#9c8a6a'; x.fillRect(0, Y(0.35), cv.width, 0.35 * sy);                     // (the marble skirting)
    const band = (y0, y1, c) => { x.fillStyle = c; x.fillRect(0, Y(y1), cv.width, (y1 - y0) * sy); };
    band(cy, BAND[0], '#b9a682'); band(BAND[1], BAND[1] + 0.22, '#b9a682'); band(BAND[1] + 0.22, BAND[1] + 0.26, '#8a7656');
    // the fresco band: painted pilasters between the scenes, a dark ground behind each scene
    x.fillStyle = '#c8b48e'; x.fillRect(0, Y(BAND[1]), cv.width, (BAND[1] - BAND[0]) * sy);
    for (let i = 0; i <= 6; i++) { const X = (i * BAY) * sx; x.fillStyle = '#a99268'; x.fillRect(X - 0.12 * sx, Y(BAND[1]), 0.24 * sx, (BAND[1] - BAND[0]) * sy); }
    // the window tier: a pope in a painted niche between each pair of windows (left as the empty niche: no photograph of them is used), the windows
    const w0 = BAND[1] + 0.26;
    x.fillStyle = '#dccfb5'; x.fillRect(0, Y(h), cv.width, (h - w0) * sy);
    if (opts.windows) for (let i = 0; i < 6; i++) {
      const c = (i + 0.5) * BAY, ww = 1.15, y0 = 5.35, y1 = 7.55, r = ww / 2;
      const gr = x.createLinearGradient(0, Y(y1), 0, Y(y0)); gr.addColorStop(0, '#fbf8ef'); gr.addColorStop(1, '#e9e5da');
      x.fillStyle = '#9e8b69'; x.beginPath(); x.rect((c - r - 0.09) * sx, Y(y1 - r), (ww + 0.18) * sx, (y1 - r - y0 + 0.09) * sy); x.arc(c * sx, Y(y1 - r), (r + 0.09) * sx, Math.PI, 0); x.fill();
      x.fillStyle = gr; x.beginPath(); x.rect((c - r) * sx, Y(y1 - r), ww * sx, (y1 - r - y0) * sy); x.arc(c * sx, Y(y1 - r), r * sx, Math.PI, 0); x.fill();
      x.strokeStyle = 'rgba(120,110,95,0.45)'; x.lineWidth = 2; for (let k = 1; k < 4; k++) { x.beginPath(); x.moveTo((c - r) * sx, Y(y0 + k * 0.55)); x.lineTo((c + r) * sx, Y(y0 + k * 0.55)); x.stroke(); }
      x.beginPath(); x.moveTo(c * sx, Y(y0)); x.lineTo(c * sx, Y(y1)); x.stroke();
    }
    if (opts.windows) for (let i = 0; i <= 6; i++) { const c = i * BAY; if (c < 0.4 || c > len - 0.4) continue; x.fillStyle = '#c3b391'; x.beginPath(); x.rect((c - 0.38) * sx, Y(7.1), 0.76 * sx, 1.6 * sy); x.arc(c * sx, Y(7.1), 0.38 * sx, Math.PI, 0); x.fill(); }
    if (opts.lunette) { const g2 = x.createLinearGradient(0, Y(h), 0, Y(HS)); g2.addColorStop(0, '#b49c74'); g2.addColorStop(1, '#cdbb98'); x.fillStyle = g2; x.fillRect(0, Y(h), cv.width, (h - HS) * sy); }
    for (let i = 0; i < 9000; i++) { const v = Math.random() < 0.5 ? 255 : 0; x.fillStyle = `rgba(${v},${v},${v},${Math.random() * 0.05})`; x.fillRect(Math.random() * cv.width, Math.random() * cv.height, 2, 2); }
    return cv;
  };
  const plane = (w, h, rotY, at, m) => { const geo = new THREE.PlaneGeometry(w, h); const ms = new THREE.Mesh(geo, m); ms.rotation.y = rotY; ms.position.set(...at); g.add(ms); return ms; };
  const longTex = canvasTex(wallCanvas(L, HS, { windows: true }));
  for (const side of [1, -1]) { const at = [L / 2, HS / 2, side * A], rot = side > 0 ? Math.PI : 0;      // (the side at +z is turned to face in, so its shape is mirrored; a side with a doorway is the same plane with it cut)
    if (!WAYS.some(g => g.z === side)) { plane(L, HS, rot, at, mat('#f2efe8')).material.map = longTex; continue; }
    const geo = new THREE.ShapeGeometry(longShape(side, side > 0, L, -L / 2, HS, -HS / 2)), p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + L / 2) / L, (p.getY(i) + HS / 2) / HS);
    const m = new THREE.Mesh(geo, mat('#f2efe8')); m.material.map = longTex; m.rotation.y = rot; m.position.set(...at); m.name = 'chapel-wall-way'; g.add(m); }
  // the end walls: up to the springing, then the vault's own half-ellipse (the end lunette); the entrance wall has the door
  const endShape = door => { const s = new THREE.Shape(); s.moveTo(-A, 0); s.lineTo(A, 0); s.lineTo(A, HS); s.absellipse(0, HS, A, B, 0, Math.PI, false); s.lineTo(-A, 0);
    if (door) { const h = new THREE.Path(); h.moveTo(-DW / 2, 0.001); h.lineTo(-DW / 2, DH); h.lineTo(DW / 2, DH); h.lineTo(DW / 2, 0.001); h.lineTo(-DW / 2, 0.001); s.holes.push(h); } return s; };
  const endTex = canvasTex(wallCanvas(W, HC, { lunette: true }));
  for (const [door, rot, xx] of [[false, Math.PI / 2, 0], [true, -Math.PI / 2, L]]) {
    const geo = new THREE.ShapeGeometry(endShape(door), 48), p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + A) / W, p.getY(i) / HC);
    const m = new THREE.Mesh(geo, mat('#f2efe8')); m.material.map = endTex; m.rotation.y = rot; m.position.set(xx, 0, 0); g.add(m);
  }
  // the floor: the chapel's own marble inlay (opus alexandrinum: roundels and bands in porphyry, serpentine and white), drawn
  { const cv = document.createElement('canvas'); cv.width = 2048; cv.height = Math.round(2048 * W / L / 4) * 4; const x = cv.getContext('2d'), s = cv.width / L;
    x.fillStyle = '#e8e2d6'; x.fillRect(0, 0, cv.width, cv.height);
    const band = (a0, a1, c) => { x.fillStyle = c; x.fillRect(a0 * s, 0, (a1 - a0) * s, cv.height); };
    const P1 = '#6e3a34', S1 = '#4a5a4e', G1 = '#a9a296';
    for (let a = 0.5; a < L - 0.5; a += 1.7) { band(a, a + 0.07, G1); const cx = (a + 0.85) * s;
      for (const cy of [cv.height * 0.3, cv.height * 0.7]) { for (const [r, c] of [[0.5, G1], [0.46, '#e5dfd2'], [0.36, P1], [0.3, '#e5dfd2'], [0.2, S1]]) { x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r * s, 0, 7); x.fill(); }
        x.strokeStyle = 'rgba(80,70,60,0.35)'; x.lineWidth = 1.5; for (let k = 0; k < 16; k++) { const t = k * Math.PI / 8; x.beginPath(); x.moveTo(cx + Math.cos(t) * 0.3 * s, cy + Math.sin(t) * 0.3 * s); x.lineTo(cx + Math.cos(t) * 0.36 * s, cy + Math.sin(t) * 0.36 * s); x.stroke(); } } }
    x.strokeStyle = G1; x.lineWidth = 0.08 * s; x.strokeRect(0.25 * s, 0.25 * s, cv.width - 0.5 * s, cv.height - 0.5 * s);
    for (let i = 0; i < 14000; i++) { const v = Math.random() < 0.5 ? 255 : 0; x.fillStyle = `rgba(${v},${v},${v},${Math.random() * 0.06})`; x.fillRect(Math.random() * cv.width, Math.random() * cv.height, 2, 2); }
    const m = plane(L, W, 0, [L / 2, 0.035, 0], mat('#e9e6df')); m.rotation.set(-Math.PI / 2, 0, 0); m.material.map = canvasTex(cv); m.material.side = THREE.FrontSide; }
  // --- the frescoes as photographed: the Last Judgment on the altar wall, the two cycles in the band (Moses on the +z side, Christ on the -z side)
  for (const p of J.panels) {
    const wm = p.cm[1] / 200, hm0 = p.cm[0] / 200, ar = p.aspect;
    let w = wm, h = w / ar; if (h > hm0 * 1.08) { h = hm0; w = h * ar; }      // (the photograph's own shape, at the fresco's real width halved: never cropped)
    let m;
    if (p.wall === 'altar') { h = Math.min(HS - 0.15, h); w = h * ar; if (w > W - 0.5) { w = W - 0.5; h = w / ar; } m = plane(w, h, Math.PI / 2, [0.02, HS - 0.08 - h / 2, 0], mat(p.avg ? '#' + p.avg : '#8a8f9a')); }
    else { const c = (p.bay + 0.5) * BAY, side = p.wall === 'south' ? 1 : -1; h = Math.min(h, BAND[1] - BAND[0] - 0.1); w = h * ar > BAY - 0.3 ? BAY - 0.3 : h * ar; h = w / ar;
      m = plane(w, h, side > 0 ? Math.PI : 0, [c, (BAND[0] + BAND[1]) / 2, side * (A - 0.012)], mat(p.avg ? '#' + p.avg : '#9a8d78')); }
    m.name = 'chapel-' + p.id; m.material.side = THREE.FrontSide;
    items.push({ id: p.id, mesh: m, lv: p.lv, order: p.lv['4096'] ? ['1024', '2048', '4096'] : ['1024', '2048'] });
  }
  for (const it of items) { it.base = it.mesh.material.color.clone(); it.level = -1; it.want = -1; it.tex = null; it.busy = false; it.since = 0; it.c = new THREE.Vector3(); it.mesh.geometry.computeBoundingSphere(); it.r = it.mesh.geometry.boundingSphere.radius; }
  g.updateMatrixWorld(true); for (const it of items) it.c.copy(it.mesh.geometry.boundingSphere.center).applyMatrix4(it.mesh.matrixWorld);

  const loader = new THREE.TextureLoader(), loads = { n: 0, ktx: 0, jpg: 0, failed: 0, bytes: 0 };
  async function fetchLevel(it, k) {
    const e = it.lv[it.order[k]];
    if (ktx) { const t = await ktx.loadAsync(base + e.f); t.anisotropy = aniso; t.userData.bytes = (t.mipmaps || []).reduce((s, m) => s + (m.data ? m.data.byteLength : 0), 0); loads.ktx++; loads.bytes += e.kb * 1024; return t; }
    const t = await loader.loadAsync(base + it.lv.jpg); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; loads.jpg++; return t;
  }
  const held = () => items.reduce((s, it) => s + (it.tex ? bytes(it.tex) : 0), 0) / 1048576;
  async function serve(it, k) {
    it.busy = true; loads.n++;
    try { const t = await fetchLevel(it, k); if (it.want < k && k > 0) { t.dispose(); return; }
      const old = it.tex; it.tex = t; it.level = ktx ? k : 0; it.mesh.material.map = t; it.mesh.material.color.set('#ffffff'); it.mesh.material.needsUpdate = true; if (old) old.dispose(); mark(); }
    catch (e) { loads.failed++; it.retry = performance.now() + 8000; }
    finally { it.busy = false; }
  }
  function drop(it) { if (!it.tex) return; it.mesh.material.map = null; it.mesh.material.color.copy(it.base); it.mesh.material.needsUpdate = true; it.tex.dispose(); it.tex = null; it.level = -1; }

  // --- portal culling and the levels ----------------------------------------------------------------------------------------------
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), doorBox = new THREE.Box3(), cl = new THREE.Vector3(), sph = new THREE.Sphere(), dir = new THREE.Vector3(), to = new THREE.Vector3();
  doorBox.setFromPoints([new THREE.Vector3(L, 0, -DW / 2), new THREE.Vector3(L + 0.35, DH, DW / 2)].map(v => v.applyMatrix4(g.matrix)));
  const wayBox = WAYS.map(w => new THREE.Box3().setFromPoints([new THREE.Vector3(w.a - w.w / 2, 0, w.z * A), new THREE.Vector3(w.a + w.w / 2, w.h, w.z * (A + TH + 0.35))].map(v => v.applyMatrix4(g.matrix))));
  let seenAt = 0, lastServe = 0, inside = false, everSeen = false, focusIds = [];
  function update(cam, now) {
    cam.updateMatrixWorld(); cl.copy(cam.position).applyMatrix4(inv);
    inside = cl.x > -0.05 && cl.x < L + 0.05 && Math.abs(cl.z) < A + 0.05 && cl.y < HC;
    pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    const dDoor = Math.hypot(cl.x - L, cl.z), atDoor = cl.x > L - 0.1 && cl.x < L + 1.2 && Math.abs(cl.z) < DW / 2 + 0.6;
    // (the side doorways the same way: in one, or out in front of its face and within DOOR_FAR with it in view)
    const atWay = WAYS.some((w, k) => { const out = w.z * cl.z; return (Math.abs(cl.x - w.a) < w.w / 2 + 0.6 && out > A - 0.1 && out < A + TH + 1.2) || (out > A + TH + 0.5 && Math.hypot(cl.x - w.a, out - A) < DOOR_FAR && fr.intersectsBox(wayBox[k])); });
    const vis = inside || atDoor || atWay || (cl.x > L + 0.5 && dDoor < DOOR_FAR && fr.intersectsBox(doorBox));      // (in front of the outer face, 0.3 m out: beside or behind it the doorway shows nothing of the inside)
    if (vis !== g.visible) { g.visible = vis; mark(); }
    if (labelMesh) { const near = Math.hypot(cl.x - L, cl.z) < 25 && cl.x > L; if (near !== labelMesh.visible) { labelMesh.visible = near; mark(); } }      // (the label within reading distance only)
    if (vis) { seenAt = now; everSeen = true; }
    if (now - lastServe < 250) return; lastServe = now;
    if (!everSeen) return;
    const far = !vis && now - seenAt > HOLD_MS && Math.hypot(cl.x - L / 2, cl.z) > FREE_M;
    cam.getWorldDirection(dir);
    const cand = [];
    for (const it of items) {
      sph.center.copy(it.c); sph.radius = it.r; const inView = fr.intersectsSphere(sph), d = Math.max(0.1, to.subVectors(it.c, cam.position).length());
      it.d = d; it.ang = Math.acos(Math.min(1, Math.max(-1, to.dot(dir) / d))) * 180 / Math.PI;
      it.want = far ? -1 : 0;
      if (!far && inside && inView && d < NEAR_M) it.want = 1;
      if (!far && inside && inView && it.order.length > 2 && it.ang < FOCUS_DEG && d < NEAR_M + 4) cand.push(it);
    }
    cand.sort((a, b) => a.ang - b.ang); const fo = cand.slice(0, 2); focusIds = fo.map(x => x.id);
    for (const it of fo) { it.want = 2; }
    for (const it of items) if (it.want < 0) drop(it);
    else if (it.level > it.want && it.want >= 0 && !it.busy) { if (!it.downAt) it.downAt = now; if (now - it.downAt > 3000) { it.downAt = 0; serve(it, it.want); } }
    else it.downAt = 0;
    if (!ktx) for (const it of items) if (it.want >= 0) it.want = 0;
    let busy = items.filter(x => x.busy).length;
    const todo = items.filter(it => it.want > it.level && !it.busy && !(it.retry > now)).sort((a, b) => (a.level - b.level) || (b.want - a.want) || a.d - b.d);
    for (const it of todo) { if (busy >= LOADS) break; const k = it.level + 1;
      if (k > 0 && held() + (it.lv[it.order[k]].w * it.lv[it.order[k]].h * 1.34) / 1048576 > CAP_MB) continue;
      busy++; serve(it, k); }
  }
  return {
    update,
    tint(on) { for (const it of items) it.mesh.material.color.set(on ? '#ff00ff' : it.tex ? '#ffffff' : it.base); g.traverse(o => { if (o.isMesh && !items.some(it => it.mesh === o)) o.material.color.set(on ? '#ff00ff' : '#f2efe8'); }); mark(); },
    info: () => ({ layout: { o: C.o, ax: C.ax, cr: C.cr, len: L, w: W, hs: HS, hc: HC, ways: WAYS }, visible: g.visible, inside, mb: +held().toFixed(1), ktx: !!ktx, loads: { ...loads }, focus: focusIds,
      items: items.map(it => [it.id, it.level, it.want, it.tex ? [it.tex.image.width, it.tex.image.height] : null, +(it.d || 0).toFixed(1)]) }),
  };
}
