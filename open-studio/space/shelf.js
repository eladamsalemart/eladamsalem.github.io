// A small sculpture on a shelf (27.12, studio/design/add-work-kinds/CONTRACT.md): placement { on: 'shelf', y (its top, cm), w, d, h (its thickness), color }.
// synth.js hangs it on a wall among the pictures (its place on the wall is a work's place), space.js draws it here: the board, the soft dark
// under the object and under the board, and the object itself (its 3D model, else its photo). Three draws and the object's own.
const num = (v, a, b, d) => (+v > 0 ? Math.min(b, Math.max(a, +v)) : d);
export const isShelf = w => !!(w && w.placement && w.placement.on === 'shelf');
// the shelf in cm, from the placement, else from the object: ow, oh its width and height
export function shelfOf(w, ow, oh) {
  const p = (w && w.placement) || {}, od = +w.depth || Math.min(ow, 30);
  return { w: Math.max(ow + 4, num(p.w, 12, 240, Math.max(ow * 1.6, ow + 16))), d: Math.max(Math.min(od, 58) + 2, num(p.d, 10, 60, Math.min(60, Math.max(16, od + 6)))), t: num(p.h, 1.5, 12, 4),
    y: num(p.y, 30, 200, 110), color: /^#[0-9a-f]{6}$/i.test(p.color || '') ? p.color : '#f1eee7' };
}

// g: x along the wall, y up, z out of the wall; its origin at the object's middle, half the board's depth off the wall
export function addShelf(THREE, g, h, { loadTex, renderer, mark = () => {} }) {
  const s = h.shelf, w = s.w / 100, d = s.d / 100, t = s.t / 100, ow = h.measured[0] / 100, oh = h.measured[1] / 100, top = -oh / 2, back = -d / 2;
  // the board: one draw, its faces' tones in the corners (right, left, top, under, front, back), lifted so the room's soft light shows the colour that was chosen
  const geo = new THREE.BoxGeometry(w, t, d), base = new THREE.Color(s.color), col = [1.35, 1.35, 1.3, 0.9, 1.5, 0.7].flatMap(k => Array(4).fill([base.r * k, base.g * k, base.b * k]).flat());
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.clearGroups();
  const board = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  board.position.set(0, top - t / 2, 0); board.name = 'shelf'; g.add(board);
  // the soft dark: under the object on the board, and on the wall under the board (one mesh)
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(0.5, 'rgba(0,0,0,.24)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const sg = new THREE.BufferGeometry(), sm = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const dark = (fw, fd) => { const a = Math.min(w / 2, fw * 0.72 + 0.012), b = Math.min(d / 2, fd * 0.72 + 0.012), y = top + 0.0015, z = back + 0.002, y1 = top - t * 0.5, y0 = y1 - Math.min(0.34, 0.12 + d * 0.7), W = w / 2 + 0.05;
    sg.setAttribute('position', new THREE.Float32BufferAttribute([-a, y, b, a, y, b, a, y, -b, -a, y, -b, -W, y0, z, W, y0, z, W, y1, z, -W, y1, z], 3));
    sg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 0.5, 0, 0.5], 2)); sg.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]); sg.computeBoundingSphere(); };      // (the wall's half: darkest at the board, fading down)
  dark(ow, Math.min(ow, d * 0.8)); sm.name = 'shelf-shadow'; sm.renderOrder = 1; g.add(sm);
  // what a finger finds: the object and its board
  const pick = new THREE.Mesh(new THREE.BoxGeometry(Math.max(ow, w), oh + t, d), new THREE.MeshBasicMaterial({ visible: false })); pick.position.y = -t / 2; pick.userData.kind = 'work'; g.add(pick);
  const stand = new THREE.Group(); stand.position.y = top; stand.name = 'shelf-object'; g.add(stand);
  const flat = () => loadTex(h.image).then(tx => { if (!tx) return; const m = new THREE.MeshBasicMaterial({ map: tx, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, toneMapped: false }), q = new THREE.Mesh(new THREE.PlaneGeometry(ow, oh), m); q.position.y = oh / 2; stand.add(q); pick.userData.shows = tx.image; mark(); });
  const ready = (s.model ? import('./viewer3d.js').then(async V => {
    const { group, size } = V.fitModel(THREE, await V.loadModel(s.model, renderer), oh);
    if (renderer) await V.lit(renderer, group);
    group.traverse(o => { if (o.isMesh) o.castShadow = false; });
    // a work deeper or wider than was typed: the board grows out from the wall to hold it, never the work into the wall
    const kd = Math.max(1, (size.z + 0.02) / d), kw = Math.max(1, (size.x + 0.04) / w); if (kd > 1 || kw > 1) { board.scale.set(kw, 1, kd); board.position.z = d * (kd - 1) / 2; }
    stand.position.z = board.position.z; dark(size.x, size.z); if (kd > 1) { const p = sg.attributes.position; for (let i = 0; i < 4; i++) p.setZ(i, p.getZ(i) + board.position.z); }
    stand.add(group); pick.userData.shows = { width: Math.round(ow * 1000), height: Math.round(oh * 1000) }; mark();
  }).catch(e => { console.warn('shelf model', s.model, e); return flat(); }) : flat());
  return { mesh: pick, ready };
}
