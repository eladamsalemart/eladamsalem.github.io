// The hang editor: inside the walkable room, the artist adds and takes out works, drags each one along the wall (it
// snaps to a common line, to its neighbours and to the wall's middle), lines them up, spaces them evenly, stands plinths
// on the floor with objects on them, and undoes. Every change is saved as it is made (onSave) and is what the show
// is hung from: placements per work { wall, a, y } (a: metres along the wall, y: height of the work's middle) and
// plinths { id, x, z, size: 's' | 'm' | 'l', work }.
// Works with touch and mouse: one finger drags a work or a plinth, a drag on the empty wall looks around, two fingers
// pinch to zoom (all the viewer's own).
import { isShelf } from './shelf.js';
import { buildRoom, sizeOf, PLINTHS, PLINTH_LIMITS, plinthDims, STAND, isStand, WALL_TEXT, TEXT_FONTS } from './synth.js';
import { t as T } from '../i18n/i18n.js';      // (English is the key; Hebrew from i18n/he.js)
const N = (n, one, many, v) => T(n === 1 ? one : many, { n, ...v });

const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cm = m => Math.round(m * 100);
const CM = () => T('cm');      // (inside gapMark, T is THREE)
const PNAME = { s: T('Small', null, 'size'), m: T('Medium', null, 'size'), l: T('Large', null, 'size') };
const SNAP = 0.06, GAP = 0.15, EQ_SNAP = 0.03;      // (EQ_SNAP: how far, in metres, a work is pulled to the exact middle between its neighbours)

// design: { title, room, paint, centre }; library: every work the artist has (id, title, image, thumb, width, height, kind);
// state: { ids, placements, plinths }; shape(work): the work as buildRoom wants it
export async function openHangEditor({ design, library, state, src, shape, openSpace, onSave, onExit, onNeed3d, add }) {
  const st = { ids: (state.ids || []).slice(), placements: clone(state.placements || {}), plinths: clone(state.plinths || []) };
  const undo = [];
  let arrTab = 'height', lineScope = 'wall', laser = { on: false, h: 1.5 };      // (the laser line: on or off, and its height in metres)
  let view = null, made = null, pose = null, ctl = null, outerSel = null, outerPlan = true, picked = new Set(),      /* (the works chosen in the Add tray: kept while the room is drawn again behind it) */  zoom = { s: 1, tx: 0, ty: 0 }, startAt = null, outerPop = (st.ids.some(i => i !== WALL_TEXT) && !add) || !library.length ? '' : 'add';   // an empty room opens on the artist's works: the first tap hangs one
  // (a sculpture without its 3D can't be hung: `need3d` on its library entry, with the words for it; the way out is the artist's to make it)
  const can = w => !w.need3d;
  const byId = id => library.find(w => w.id === id);
  const sig = o => o.ids.join() + '|' + o.plinths.map(p => p.id + p.work + p.size + (p.colour || '') + (p.dims || '') + (p.kind || '') + (p.len || '') + (p.rot || '') + (isStand(p) ? p.x + ',' + p.z : '')).join();
  const save = () => onSave(clone(st));
  const push = pre => { undo.push(pre); if (undo.length > 40) undo.shift(); };

  async function build() {
    const was = sig(st);
    const m = await buildRoom({ ...design, works: st.ids.map(byId).filter(Boolean).map(shape), placements: st.placements, plinths: st.plinths, editing: true }, src);
    for (const [id, p] of Object.entries(m.placements)) if (!st.placements[id]) st.placements[id] = p;   // hung as the room would: now the artist's to move
    if (sig(st) === was) st.plinths = m.plinths;      // (a change made while the room was being drawn stays: the next drawing takes it)
    return m;
  }
  // (re)open the room on the current state, standing where the artist stood
  // (left: the artist closed the editor. A drawing still under way then ends quietly: it must never open the room again over the page)
  let opening = false, again = false, left = false;
  async function open() {
    if (left) return;
    if (opening) { again = true; return; }             // one drawing at a time; a change made meanwhile is drawn right after
    opening = true;
    try { await open1(); } finally { opening = false; }
    if (again && !left) { again = false; outerSel = ctl && ctl.sel ? ctl.sel() : outerSel; await open(); }
  }
  async function open1() {
    let next = await build();
    for (let i = 0; i < 3 && ctl && ctl.busy && ctl.busy(); i++) {
      const was = sig(st); while (ctl.busy()) await new Promise(r => setTimeout(r, 150));
      if (sig(st) === was) break;
      next.revoke(); next = await build();      // (what the drag changed: drawn again with it)
    }
    if (left) return next.revoke();
    // The old room gives its memory back and leaves its last picture up; its plan and panels go on working on the same show until the new room
    // stands under them. What was chosen, opened or moved meanwhile goes over with it.
    let old = ctl, before = made, held = view ? view.freeze() : null, mine = null;      // (let: all three are let go at the end. The new room keeps this function's scope alive, and with it the room before, and the one before that: 11 MB more at every redraw, 28.12)
    made = next; next = null; pose = old && old.api ? old.api.pose() : null;
    const editor = { attach(a) { if (old && old.api) { outerSel = old.sel(); outerPop = old.pop(); outerPlan = old.plan(); } mine = ctl = controller(); mine.attach(a); if (held) mine.panels(false); }, pointer: (...x) => !!mine && mine.pointer(...x) };
    view = await openSpace({ spec: made.spec, works: [], src: u => u, onClose: () => { left = true; if (mine) mine.off(); made.revoke(); document.querySelectorAll('.sv').forEach(q => q.remove()); onExit(); }, editor, exitLabel: T('Done') }).catch(e => { if (held) held(); if (left) return null; throw e; });
    if (before) before.revoke();
    if (left) { if (view) view.close(); if (held) held(); old = before = held = null; return; }      // (Done was tapped on the held picture: the room under it, half drawn, went with it above)
    if (held) {      // (two frames: the new room's first picture is there under the old one; a drag still under way ends on the old plan; then plan, panels and picture change hands in one instant)
      do { await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); } while (old.busy() && !left);
      if (left) { view.close(); held(); old = before = held = null; return; }
      const was = [old.sel(), old.pop(), old.plan()]; old.off(); ctl.panels(true); ctl.sync(...was); held();
    }
    old = before = held = null;
    window.__spaceView = view; window.__he = ctl;
    const no = made.left.filter(w => w.id !== WALL_TEXT); if (no.length) ctl.note(whyNot(no));
  }

  // a work the room can't hold, told by name with what to do about it
  const whyNot = l => { const w = l[0], more = l.length > 1 ? ' ' + N(l.length - 1, 'One more work has no place either.', '{n} more works have no place either.') : '';
    return T(w.why === 'tall' ? '“{t}” is taller than these walls. Check its size, or choose a room with higher walls.' : w.why === 'wide' ? '“{t}” is wider than any wall here. Check its size, or choose a larger room.' : 'No free wall is left for “{t}”. Take a work off, stand a wall in the room, or choose a larger room.', { t: w.title }) + more; };

  function controller() {
    let api = null, sel = outerSel, drag = null, tap = null, ui = null, pop = outerPop, noteT = 0, outline = null, guides = null, plan = false, pdrag = null;
    const builtStands = Object.fromEntries(st.plinths.filter(isStand).map(q => [q.id, { x: q.x, z: q.z, rot: q.rot, len: q.len }]));
    outerPop = '';
    const sizes = {}, typed = {}; made.spec.works.forEach(h => { typed[h.id] = h.typed; }); made.spec.works.forEach(h => { sizes[h.id] = [(h.shelf ? h.shelf.w : h.measured[0]) / 100, h.measured[1] / 100]; });
    const blocks = made.spec.blocks || {};
    const H = made.spec.room.height, W = made.spec.room.x1, D = made.spec.room.z1;
    const wallOf = name => api.surfaces.find(s => s.kind === 'wall' && s.name === name);
    const pieceOf = id => api.pieces.find(p => p.h.id === id);
    const plinthOf = id => api.plinths.find(q => q.id === id);
    const stPlinth = id => st.plinths.find(p => p.id === id);
    const stStands = () => st.plinths.filter(isStand);
    const V = a => new api.THREE.Vector3(...a);

    // --- where a screen point lands on the walls and the floor ---------------------------------------------------
    const rayAt = e => {
      const r = api.canvas.getBoundingClientRect();
      api.ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: -(e.clientY - r.top) / r.height * 2 + 1 }, api.camera);
    };
    const wallRay = () => {
      const ro = api.ray.ray.origin, rd = api.ray.ray.direction; let best = null;
      for (const wl of api.surfaces.filter(s => s.kind === 'wall')) {
        const N = V(wl.normal), O = V(wl.origin), U = V(wl.u), den = rd.dot(N);
        if (den > -1e-4) continue;
        const t = O.clone().sub(ro).dot(N) / den; if (t < 0) continue;
        const p = ro.clone().addScaledVector(rd, t), a = p.clone().sub(O).dot(U);
        if (a < -0.01 || a > wl.size[0] + 0.01 || p.y < 0 || p.y > wl.size[1]) continue;
        if (!best || t < best.t) best = { wall: wl, a, y: p.y, t };
      }
      return best;
    };
    const floorRay = () => {
      const ro = api.ray.ray.origin, rd = api.ray.ray.direction; if (rd.y > -1e-4) return null;
      const t = -ro.y / rd.y; return { x: ro.x + rd.x * t, z: ro.z + rd.z * t };
    };
    const pick = e => {
      rayAt(e);
      const objs = [...api.pieces.map(p => p.mesh), ...api.plinths.flatMap(q => [q.box, ...(q.face ? q.face.children : [])])];
      const hit = api.ray.intersectObjects(objs, false)[0];
      if (!hit) {      // a finger is wider than a small work seen from across the room: the nearest work within a finger's reach
        const w = wallRay(); if (!w) return null;
        const m = Math.max(0.12, w.t * 0.035); let best = null;
        for (const id of onWall(w.wall.name)) {
          const q = st.placements[id], [sw, sh] = sizes[id], d = Math.hypot(Math.max(0, Math.abs(w.a - q.a) - sw / 2), Math.max(0, Math.abs(w.y - q.y) - sh / 2));
          if (d < m && (!best || d < best.d)) best = { d, id };
        }
        return best ? { k: 'work', id: best.id } : null;
      }
      const pl = hit.object.userData.plinth;
      if (pl) return { k: 'plinth', id: pl };
      const p = api.pieces.find(x => x.mesh === hit.object); return p ? { k: 'work', id: p.h.id } : null;
    };

    // --- snapping --------------------------------------------------------------------------------------------------
    const onWall = (name, but) => st.ids.filter(id => id !== but && st.placements[id] && st.placements[id].wall === name && sizes[id]);
    function constrain(wl, a, y, id) {
      const [w, h] = sizes[id], len = wl.size[0];
      const others = onWall(wl.name, id).map(o => ({ a: st.placements[o].a, y: st.placements[o].y, w: sizes[o][0], h: sizes[o][1] }));
      let gy = null, ga = null, best = SNAP;
      const tryY = (mine, target) => { const d = Math.abs(mine - target); if (d < best) { best = d; y += target - mine; gy = target; } };
      tryY(y, design.centre / 100);
      for (const o of others) { tryY(y, o.y); tryY(y + h / 2, o.y + o.h / 2); tryY(y - h / 2, o.y - o.h / 2); }
      best = SNAP;
      const tryA = (mine, target, line) => { const d = Math.abs(mine - target); if (d < best) { best = d; a += target - mine; ga = line == null ? target : line; } };
      tryA(a, len / 2);
      for (const o of others) {
        tryA(a, o.a); tryA(a - w / 2, o.a - o.w / 2); tryA(a + w / 2, o.a + o.w / 2);
        tryA(a - w / 2, o.a + o.w / 2 + GAP, o.a + o.w / 2); tryA(a + w / 2, o.a - o.w / 2 - GAP, o.a - o.w / 2);
      }
      a = Math.max(w / 2, Math.min(len - w / 2, a));
      y = Math.max(h / 2 + 0.1, Math.min(wl.size[1] - h / 2 - 0.1, y));
      { const g = gapsAt(wl, a, y, id); if (g.l >= 0.05 && g.r >= 0.05 && Math.abs(g.r - g.l) / 2 < EQ_SNAP) { a += (g.r - g.l) / 2; ga = null; } }      // equal distance both sides: a gentle snap to the exact middle
      for (const [b0, b1] of blocks[wl.name] || []) {      // not over a window, glass or the door
        if (a + w / 2 > b0 && a - w / 2 < b1) { a = (a < (b0 + b1) / 2) ? b0 - w / 2 : b1 + w / 2; ga = null; }
      }
      a = Math.max(w / 2, Math.min(len - w / 2, a));
      const g = gapsAt(wl, a, y, id), eq = g.l >= 0.03 && Math.abs(g.l - g.r) < 0.004 ? g : null;
      return { a, y, ga, gy, eq };
    }
    // the free space to the left and right of a work at (a, y): to its nearest neighbour whose height overlaps it, or to the wall's end
    function gapsAt(wl, a, y, id) {
      const [w, h] = sizes[id], len = wl.size[0], x0 = a - w / 2, x1 = a + w / 2;
      let lx = 0, rx = len;
      for (const o of onWall(wl.name, id)) {
        const q = st.placements[o], [ow, oh] = sizes[o]; if (Math.abs(q.y - y) >= (oh + h) / 2) continue;
        const e0 = q.a - ow / 2, e1 = q.a + ow / 2;
        if (e1 <= x0 + 0.002 && e1 > lx) lx = e1; else if (e0 >= x1 - 0.002 && e0 < rx) rx = e0;
      }
      return { l: x0 - lx, r: rx - x1, lx, rx, x0, x1, y };
    }
    function freeSpot(wl, a, w, strict) {
      const iv = [...onWall(wl.name).map(o => [st.placements[o].a - sizes[o][0] / 2 - GAP, st.placements[o].a + sizes[o][0] / 2 + GAP]), ...(blocks[wl.name] || [])];
      for (let k = 0; k < 80; k++) for (const s of k ? [1, -1] : [1]) {
        const x = a + s * k * 0.2;
        if (x - w / 2 < 0.05 || x + w / 2 > wl.size[0] - 0.05) continue;
        if (!iv.some(([i0, i1]) => x + w / 2 > i0 && x - w / 2 < i1)) return x;
      }
      return strict ? null : Math.max(w / 2, Math.min(wl.size[0] - w / 2, a));
    }
    function constrainPlinth(x, z, id) {
      const q = stPlinth(id), [pw, pd] = plinthDims(q);
      x = Math.round(x * 20) / 20; z = Math.round(z * 20) / 20;
      let bx = SNAP, bz = SNAP, sx = x, sz = z;
      for (const o of st.plinths) if (o.id !== id && !o.kind) { if (Math.abs(o.x - x) < bx) { bx = Math.abs(o.x - x); sx = o.x; } if (Math.abs(o.z - z) < bz) { bz = Math.abs(o.z - z); sz = o.z; } }
      if (Math.abs(W / 2 - x) < SNAP) sx = W / 2; if (Math.abs(D / 2 - z) < SNAP) sz = D / 2;
      return { x: Math.max(pw / 200 + 0.4, Math.min(W - pw / 200 - 0.4, sx)), z: Math.max(pd / 200 + 0.4, Math.min(D - pd / 200 - 0.4, sz)) };
    }

    // --- drawing the selection and the guides ------------------------------------------------------------------------
    function mark() {
      if (outline) { outline.parent && outline.parent.remove(outline); outline.geometry.dispose(); outline = null; }
      if (!sel) return;
      const T = api.THREE; let g, parent, y = 0;
      if (sel.k === 'work') { const p = pieceOf(sel.id); if (!p) return; const [w, h] = sizes[sel.id]; g = new T.BoxGeometry(w + 0.05, h + 0.05, 0.07); parent = p.g; }
      else if (sel.k === 'stand') { const b = (api.stands || []).find(x => x.id === sel.id); if (!b) return; g = new T.BoxGeometry(b.spec.len + 0.04, b.spec.h + 0.04, b.spec.t + 0.04); parent = b.group; y = b.spec.h / 2; }
      else { const q = plinthOf(sel.id); if (!q) return; const [w, d, h] = q.spec.size.map(v => v / 100); g = new T.BoxGeometry(w + 0.03, h + 0.03, d + 0.03); parent = q.group; y = h / 2; }
      outline = new T.LineSegments(new T.EdgesGeometry(g), new T.LineBasicMaterial({ color: 0xe0533a, depthTest: false, transparent: true }));
      outline.renderOrder = 999; outline.position.y = y; parent.add(outline); g.dispose(); api.dirty();
    }
    function guide(wl, ga, gy) {
      const T = api.THREE;
      if (!guides) { guides = [0, 1].map(() => { const l = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]), new T.LineBasicMaterial({ color: 0xe0533a, depthTest: false, transparent: true, opacity: 0.8 })); l.renderOrder = 998; l.frustumCulled = false; api.scene.add(l); return l; }); }
      const [v, h] = guides;
      v.visible = !!wl && ga != null; h.visible = !!wl && gy != null;
      if (!wl) { api.dirty(); return; }
      const O = V(wl.origin), U = V(wl.u), N = V(wl.normal).multiplyScalar(0.012);
      if (v.visible) v.geometry.setFromPoints([O.clone().addScaledVector(U, ga).add(N).setY(0), O.clone().addScaledVector(U, ga).add(N).setY(H)]);
      if (h.visible) h.geometry.setFromPoints([O.clone().add(N).setY(gy), O.clone().addScaledVector(U, wl.size[0]).add(N).setY(gy)]);
      api.dirty();
    }

    // Smart guide, in the wall's own plane: when both free gaps are equal, a thin line across each with end caps, a small equals
    // mark in its middle and its length in cm. Thin ink under a light halo, so it reads on any wall paint.
    let gapObj = null;
    function gapMark(wl, eq) {
      const T = api.THREE;
      if (!gapObj || gapObj.ink.parent !== api.scene) {
        const mk = (color, opacity, order) => { const m = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, side: T.DoubleSide })); m.renderOrder = order; m.frustumCulled = false; m.visible = false; api.scene.add(m); return m; };
        const tag = () => { const d = document.createElement('div'); d.className = 'he-gap'; d.setAttribute('aria-hidden', 'true'); d.hidden = true; api.root.appendChild(d); return d; };
        if (gapObj) gapObj.tags.forEach(t => t.remove());
        gapObj = { halo: mk(0xFBFBF9, 0.85, 996), ink: mk(0xe0533a, 1, 997), tags: [tag(), tag()] };
      }
      if (!wl || !eq) { gapObj.halo.visible = gapObj.ink.visible = false; gapObj.tags.forEach(t => { t.hidden = true; }); api.dirty(); return; }
      const O = V(wl.origin), U = V(wl.u), N = V(wl.normal).multiplyScalar(0.014), y = eq.y;
      const segs = [[eq.lx, eq.x0], [eq.x1, eq.rx]], quads = [];
      const bar = (xa, ya, xb, yb, t) => { const dx = xb - xa, dy = yb - ya, L = Math.hypot(dx, dy) || 1, nx = -dy / L * t / 2, ny = dx / L * t / 2; quads.push([xa - nx, ya - ny, xb - nx, yb - ny, xb + nx, yb + ny, xa + nx, ya + ny]); };
      const build = t => {
        quads.length = 0;
        for (const [p, q] of segs) {
          const m = (p + q) / 2;
          bar(p, y, q, y, t); bar(p, y - 0.07, p, y + 0.07, t); bar(q, y - 0.07, q, y + 0.07, t);      // the line and its two end caps
          bar(m - 0.012, y - 0.035, m - 0.012, y + 0.035, t); bar(m + 0.012, y - 0.035, m + 0.012, y + 0.035, t);      // the equal mark
        }
        const pos = []; for (const k of quads) { const P = [0, 1, 2, 3].map(i => O.clone().addScaledVector(U, k[i * 2]).add(N).setY(k[i * 2 + 1])); for (const i of [0, 1, 2, 0, 2, 3]) pos.push(P[i].x, P[i].y, P[i].z); }
        return new T.Float32BufferAttribute(pos, 3);
      };
      gapObj.halo.geometry.dispose(); gapObj.ink.geometry.dispose();
      gapObj.halo.geometry = new T.BufferGeometry(); gapObj.halo.geometry.setAttribute('position', build(0.026));
      gapObj.ink.geometry = new T.BufferGeometry(); gapObj.ink.geometry.setAttribute('position', build(0.011));
      gapObj.halo.visible = gapObj.ink.visible = true;
      const rr = api.canvas.getBoundingClientRect(), rb = api.root.getBoundingClientRect();
      segs.forEach(([p, q], i) => {
        const v = O.clone().addScaledVector(U, (p + q) / 2).add(N).setY(y + 0.11).project(api.camera), t = gapObj.tags[i];
        t.textContent = cm(q - p) + ' ' + CM(); t.hidden = false;
        t.style.left = (rr.left - rb.left + (v.x + 1) / 2 * rr.width) + 'px'; t.style.top = (rr.top - rb.top + (1 - v.y) / 2 * rr.height) + 'px';
      });
      api.dirty();
    }

    // --- moving ---------------------------------------------------------------------------------------------------------
    function putWork(id, wl, a, y) { const p = pieceOf(id); if (p) api.movePiece(p, wl, a, y); st.placements[id] = { ...(id === WALL_TEXT ? st.placements[id] || {} : {}), wall: wl.name, a: +a.toFixed(3), y: +y.toFixed(3) }; }
    function putPlinth(id, x, z) { const q = stPlinth(id); q.x = +x.toFixed(3); q.z = +z.toFixed(3); const b = plinthOf(id); if (b) api.movePlinth(b, x, z); }
    function select(s) { sel = s; if (s && s.k === 'stand' && !plan) pop = 'stand'; else if (pop === 'stand' || pop === 'plinth' || pop === 'text') pop = ''; if (s && api.root.querySelector('.sv-hint')) api.root.querySelector('.sv-hint').style.opacity = 0; mark(); refresh(); }

    function pointer(type, e) {
      if (type === 'down') {
        if (drag) return true;                                // a second finger: the viewer's own pinch must not start under a drag
        const hit = pick(e);
        if (!hit) { tap = { id: e.pointerId, x: e.clientX, y: e.clientY }; return false; }
        select(hit);
        const pre = clone(st); rayAt(e);
        if (hit.k === 'work') { const w = wallRay(), pl = st.placements[hit.id]; drag = { ...hit, pid: e.pointerId, pre, moved: 0, x: e.clientX, y: e.clientY, off: w && w.wall.name === pl.wall ? [w.a - pl.a, w.y - pl.y] : [0, 0], wall: pl.wall }; }
        else { const f = floorRay(), q = stPlinth(hit.id); drag = { ...hit, pid: e.pointerId, pre, moved: 0, x: e.clientX, y: e.clientY, off: f ? [f.x - q.x, f.z - q.z] : [0, 0] }; }
        return true;
      }
      if (type === 'move') {
        if (!drag) return false;
        if (e.pointerId !== drag.pid) return true;
        drag.moved += Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY;
        if (drag.moved < 5) return true;
        rayAt(e);
        if (drag.k === 'work') {
          const w = wallRay(); if (!w) return true;
          const same = w.wall.name === drag.wall, r = constrain(w.wall, w.a - (same ? drag.off[0] : 0), w.y - (same ? drag.off[1] : 0), drag.id);
          putWork(drag.id, w.wall, r.a, r.y); guide(w.wall, r.ga, r.gy); gapMark(w.wall, r.eq);
          if (r.eq && !drag.eq) { try { navigator.vibrate && navigator.vibrate(8); } catch {} } drag.eq = !!r.eq;
        } else {
          const f = floorRay(); if (!f) return true;
          const r = constrainPlinth(f.x - drag.off[0], f.z - drag.off[1], drag.id); putPlinth(drag.id, r.x, r.z);
        }
        refresh(); return true;
      }
      if (type === 'up') {
        if (!drag) {
          if (tap && tap.id === e.pointerId && Math.abs(e.clientX - tap.x) + Math.abs(e.clientY - tap.y) < 8) {
            rayAt(e); const w = wallRay(), sid = w && w.wall.stand;        // a tap on a standing wall chooses it; on anything else lets go
            if (sid && !(sel && sel.k === 'stand' && sel.id === sid)) select({ k: 'stand', id: sid }); else if (sel) select(null);
          }
          tap = null; return false;
        }
        if (e.pointerId !== drag.pid) return true;
        if (drag.moved >= 5) { push(drag.pre); save(); }
        guide(null); gapMark(null); drag = null; return true;
      }
      return false;
    }

    // --- the tools --------------------------------------------------------------------------------------------------------
    // where a new thing goes: a few steps ahead of the artist, or, on the plan, the middle of the room
    const centreAhead = () => plan ? { f: new api.THREE.Vector3(0, 0, 1e-6), p: new api.THREE.Vector3(W / 2, 0, D / 2) } : { f: api.camera.getWorldDirection(new api.THREE.Vector3()), p: api.camera.position };
    function styleText(patch) {
      const t = st.placements[WALL_TEXT]; if (!t) return;
      const pre = clone(st); Object.assign(t, patch); push(pre); save(); refresh(); open();
    }
    function note(t, ms = 2600) { clearTimeout(noteT); pop = ''; ui.pop.hidden = false; ui.pop.innerHTML = `<p class="he-note" role="status">${esc(t)}</p>`; noteT = setTimeout(() => { if (!pop) ui.pop.hidden = true; }, ms); }
    async function addWork(id, quiet) {
      const w = byId(id); if (!w) return;
      const pre = clone(st); let turn = null, near = null;
      if (isShelf(w)) st.ids.push(id);      // (a work on its shelf: buildRoom finds it the widest free stretch of wall, then it is moved as a painting is)
      else if (w.kind === 'object') {
        let q = sel && sel.k === 'plinth' ? stPlinth(sel.id) : null; if (q && q.work) q = null;
        if (q) q.work = id;
        else { const { f, p } = centreAhead(), n = quiet ? st.plinths.filter(o => !o.kind).length : 0; st.plinths.push({ id: 'p-' + id, x: p.x + f.x * 2.2 + n * 1.2, z: p.z + f.z * 2.2, size: 'm', work: id });
          if (quiet) { const r = constrainPlinth(p.x + f.x * 2.2 + n * 1.2, p.z + f.z * 2.2, 'p-' + id), q = stPlinth('p-' + id); q.x = r.x; q.z = r.z; } }
        st.ids.push(id);
      } else {
        const sz = await sizeOf(shape(w), src), ww = sz.w / 100;
        api.ray.setFromCamera({ x: 0, y: 0 }, api.camera);
        let hw = wallRay() || { wall: api.surfaces.find(s => s.kind === 'wall'), a: 2 };
        if (plan || quiet) {      // on the plan: the longest wall of the room that has room, then the standing walls
          const walls = api.surfaces.filter(s => s.kind === 'wall').sort((p, q) => (p.stand ? 1 : 0) - (q.stand ? 1 : 0) || q.size[0] - p.size[0]);
          const wl = walls.find(s => freeSpot(s, s.size[0] / 2, ww, true) != null) || walls[0];
          hw = { wall: wl, a: wl.size[0] / 2 };
        }
        let a = freeSpot(hw.wall, hw.a, ww, true);
        if (a == null && !plan && !quiet) {      // the wall looked at has no room (it is glass, or full): the nearest wall facing the artist that has
          const cam = api.camera.position, mid = s => V(s.origin).addScaledVector(V(s.u), s.size[0] / 2);
          const others = api.surfaces.filter(s => s.kind === 'wall' && s !== hw.wall && V(s.normal).dot(cam.clone().sub(mid(s))) > 0).sort((p, q) => mid(p).distanceTo(cam) - mid(q).distanceTo(cam));
          for (const s of others) { const x = freeSpot(s, s.size[0] / 2, ww, true); if (x != null) { hw.wall = s; a = x; turn = mid(s).addScaledVector(V(s.u), x - s.size[0] / 2).setY(design.centre / 100).toArray(); break; } }
        }
        if (a == null) a = freeSpot(hw.wall, hw.a, ww);
        // hung far from where the artist stands (a large room on a phone: the work would be a speck): stand in front of it
        const spot = V(hw.wall.origin).addScaledVector(V(hw.wall.u), a).setY(design.centre / 100);
        if (!plan && !quiet && spot.distanceTo(api.camera.position) > 5.5) { near = spot.clone().addScaledVector(V(hw.wall.normal), Math.max(2.8, ww * 1.4 + 1.4)).setY(api.EYE).toArray(); turn = spot.toArray(); }
        st.ids.push(id); st.placements[id] = { wall: hw.wall.name, a: +a.toFixed(3), y: design.centre / 100 }; sizes[id] = [ww, sz.h / 100];
      }
      if (quiet) return;
      push(pre); save(); sel = w.kind === 'object' && !isShelf(w) ? { k: 'plinth', id: 'p-' + id } : { k: 'work', id }; pop = ''; outerSel = sel; if (plan) refresh(); await open();      // (on the plan it is there at once: the room is drawn behind it)
      // hung somewhere else than where the artist looked, or far away: turn to it, and walk up to it
      if (turn && ctl && ctl.api) ctl.api.setPose(near ? ctl.api.clamp(V(near)).toArray() : ctl.api.pose().at, turn);
    }
    const goLabel = () => picked.size ? N(picked.size, 'Add 1 work to the show', 'Add {n} works to the show') : T('Tap the works you want');
    function pickSync() {      // the tray as it is, after a tap: the frames, the button's count, "Choose all" or "Clear"
      ui.pop.querySelectorAll('[data-add]').forEach(b => b.setAttribute('aria-pressed', picked.has(b.dataset.add)));
      const go = ui.pop.querySelector('[data-addgo]'), all = ui.pop.querySelector('[data-addall]'), n = ui.pop.querySelectorAll('[data-add]').length;
      if (go) { go.textContent = goLabel(); go.disabled = !picked.size; }
      if (all) all.textContent = picked.size === n ? T('Clear') : T('Choose all');
    }
    function pickWork(id) { if (picked.has(id)) picked.delete(id); else picked.add(id); pickSync(); }
    function pickAll() { const ids = [...ui.pop.querySelectorAll('[data-add]')].map(b => b.dataset.add); if (picked.size === ids.length) picked.clear(); else ids.forEach(i => picked.add(i)); pickSync(); }
    const busyPill = t => { const d = document.createElement('div'); d.className = 'he-busy'; d.setAttribute('role', 'status'); d.innerHTML = '<i></i><span></span>'; d.lastChild.textContent = t; document.body.appendChild(d); return () => d.remove(); };
    async function addPicked() {
      const ids = library.filter(w => can(w) && picked.has(w.id) && !st.ids.includes(w.id)).map(w => w.id); if (!ids.length) return;
      picked.clear();
      pop = ''; outerPop = ''; refresh();                                       // (the tray closes at once: no grey button that looks stuck)
      const done = busyPill(N(ids.length, 'Hanging 1 work…', 'Hanging {n} works…'));
      try {
        if (ids.length === 1) { await addWork(ids[0]); return; }
        const pre = clone(st); for (const id of ids) await addWork(id, true);
        push(pre); save(); sel = null; pop = ''; outerSel = null; outerPop = ''; refresh(); await open();
      } finally { done(); }
    }
    async function removeSel() {
      if (!sel) return; const pre = clone(st);
      if (sel.k === 'work') { st.ids = st.ids.filter(i => i !== sel.id); delete st.placements[sel.id]; }
      else if (sel.k === 'stand') {      // its works go back to the room's walls; the last one taken away stays away
        st.plinths = st.plinths.filter(p => p.id !== sel.id);
        for (const id of st.ids) if (st.placements[id] && st.placements[id].wall.startsWith(sel.id + '-')) delete st.placements[id];
        if (!stStands().length && !st.plinths.some(p => p.kind === 'no-stands')) st.plinths.push({ id: 'no-stands', kind: 'no-stands' });
      }
      else { const q = stPlinth(sel.id); if (q && q.work) st.ids = st.ids.filter(i => i !== q.work); st.plinths = st.plinths.filter(p => p.id !== sel.id); }
      push(pre); save(); sel = null; pop = ''; outerSel = sel; await open();
    }
    async function sizePlinth(k) {
      const pre = clone(st);
      if (sel && sel.k === 'plinth') { const q = stPlinth(sel.id); q.size = k; delete q.dims; }
      else { const { f, p } = centreAhead(), id = 'p-' + Math.random().toString(36).slice(2, 8); st.plinths.push({ id, x: p.x + f.x * 2.2, z: p.z + f.z * 2.2, size: k, work: null }); sel = { k: 'plinth', id }; }
      push(pre); save(); pop = ''; outerSel = sel; if (plan) refresh(); await open();
    }
    // a change to a plinth's measures or to a standing wall: the room is drawn again a moment after the last tap
    let later = 0, laterPre = null;
    function soon(pre) {
      if (!laterPre) laterPre = pre;
      clearTimeout(later); refresh();
      later = setTimeout(async () => { push(laterPre); laterPre = null; save(); outerSel = sel; outerPop = pop; await open(); }, 700);
    }
    function dimPlinth(i, by) {
      const q = sel && sel.k === 'plinth' && stPlinth(sel.id); if (!q) return;
      const pre = clone(st), d = plinthDims(q).slice(), lim = [PLINTH_LIMITS.w, PLINTH_LIMITS.d, PLINTH_LIMITS.h][i];
      d[i] = Math.max(lim[0], Math.min(lim[1], d[i] + by)); q.dims = d;
      const b = plinthOf(q.id);                              // at once: the box takes the new measures (the object on it follows when the room is drawn again)
      if (b) { const o = b.spec.size; b.box.scale.set(d[0] / o[0], d[2] / o[2], d[1] / o[1]); b.box.position.y = d[2] / 200; if (b.face) b.face.position.y += (d[2] - (b.shownH || o[2])) / 100; b.shownH = d[2]; api.dirty(); }
      soon(pre);
    }
    async function colourPlinth(k) {
      const q = sel && sel.k === 'plinth' && stPlinth(sel.id); if (!q) return;
      const pre = clone(st); if (k) q.colour = k; else delete q.colour;
      push(pre); save(); outerSel = sel; outerPop = pop; refresh(); await open();
    }
    function fitStand(q) {
      const r = q.rot * Math.PI / 180, ex = Math.abs(Math.cos(r)) * q.len / 2 + 0.6, ez = Math.abs(Math.sin(r)) * q.len / 2 + 0.6;
      q.x = +Math.max(Math.min(ex, W / 2), Math.min(Math.max(W - ex, W / 2), q.x)).toFixed(3); q.z = +Math.max(Math.min(ez, D / 2), Math.min(Math.max(D - ez, D / 2), q.z)).toFixed(3);
      return q;
    }
    function addStand() {
      const pre = clone(st), { f, p } = centreAhead(), id = 'stand-' + Math.random().toString(36).slice(2, 8);
      // across the way the artist is looking, a few steps ahead
      const rot = Math.abs(f.x) > Math.abs(f.z) ? 90 : 0;
      st.plinths = st.plinths.filter(q => q.kind !== 'no-stands');
      st.plinths.push(fitStand({ id, kind: 'stand', x: +(p.x + f.x * 4).toFixed(2), z: +(p.z + f.z * 4).toFixed(2), len: 3, rot }));
      sel = { k: 'stand', id }; pop = 'stand'; soon(pre);
    }
    function editStand(what, by) {
      const q = sel && sel.k === 'stand' && stPlinth(sel.id); if (!q) return;
      const pre = clone(st);
      if (what === 'len') q.len = +Math.max(STAND.len[0], Math.min(STAND.len[1], q.len + by * STAND.step)).toFixed(2);
      else if (what === 'rot') q.rot = (((q.rot + by * STAND.turn) % 180) + 180) % 180;
      else if (what === 'side' || what === 'away') {     // as the artist sees it: to the right, or further away, along the room's nearer axis
        const { f } = centreAhead(), alongX = Math.abs(f.x) > Math.abs(f.z), fwd = alongX ? [Math.sign(f.x), 0] : [0, Math.sign(f.z)], right = [-fwd[1], fwd[0]];
        const d = what === 'away' ? fwd : right;
        q.x = +Math.max(0.6, Math.min(W - 0.6, q.x + d[0] * by * 0.25)).toFixed(2); q.z = +Math.max(0.6, Math.min(D - 0.6, q.z + d[1] * by * 0.25)).toFixed(2);
      }
      else if (what === 'here') { const { f, p } = centreAhead(); q.x = +(p.x + f.x * 4).toFixed(2); q.z = +(p.z + f.z * 4).toFixed(2); }
      fitStand(q);
      // at once, roughly: the wall's body moves and turns (its faces and works follow when the room is drawn again)
      const b = (api.stands || []).find(x => x.id === q.id);
      if (b) {
        b.group.position.set(q.x, 0, q.z); b.group.rotation.y = -q.rot * Math.PI / 180; b.body.scale.x = q.len / b.spec.len;
        api.scene.traverse(o => { if (o.userData.kind === 'wall' && o.userData.stand === q.id) o.visible = false; });
        for (const p of api.pieces) { const pl = st.placements[p.h.id]; if (pl && pl.wall.startsWith(q.id + '-')) p.g.visible = false; }
        mark(); api.dirty();
      }
      soon(pre); drawPlan();
    }
    function lineUp(mode, fixed) {
      if (!sel || sel.k !== 'work') return;
      const pre = clone(st), ref = st.placements[sel.id], [, rh] = sizes[sel.id], wl = wallOf(ref.wall);
      const line = fixed != null ? fixed : mode === 'c' ? ref.y : mode === 't' ? ref.y + rh / 2 : ref.y - rh / 2;
      // the laser: one line for the works of this wall, or for every work in the room (walls and standing walls alike)
      const ids = lineScope === 'room' ? st.ids.filter(id => id !== WALL_TEXT && st.placements[id] && sizes[id]) : [sel.id, ...onWall(ref.wall, sel.id)];
      for (const id of ids) {
        const h = sizes[id][1], y = mode === 'c' ? line : mode === 't' ? line - h / 2 : line + h / 2, w = wallOf(st.placements[id].wall);
        if (w) putWork(id, w, st.placements[id].a, Math.max(h / 2 + 0.1, Math.min(w.size[1] - h / 2 - 0.1, y)));
      }
      push(pre); save(); pop = ''; ui.pop.hidden = true; refresh();
      note(T(`${lineScope === 'room' ? 'Every work in the room' : 'This wall'} now hangs on one ${mode === 'c' ? 'centre' : mode === 't' ? 'top' : 'bottom'} line, {h} cm high.`, { h: cm(line) }));
    }
    // where along the wall: in the middle, equal gaps (to the ends and between the works), or a set distance from an end
    function along(how) {
      if (!sel || sel.k !== 'work') return;
      const pre = clone(st), name = st.placements[sel.id].wall, wl = wallOf(name), L = wl.size[0], w = sizes[sel.id][0], y = st.placements[sel.id].y;
      if (how === 'mid') putWork(sel.id, wl, L / 2, y);
      else if (how === 'spread') { pre.__skip = true; return even(); }
      else if (how === 'l20' || how === 'r20') { const d = 0.2; putWork(sel.id, wl, how === 'l20' ? d + w / 2 : L - d - w / 2, y); }
      else {
        const ids = [sel.id, ...onWall(name, sel.id)].sort((p, q) => st.placements[p].a - st.placements[q].a), total = ids.reduce((t, id) => t + sizes[id][0], 0), gap = (L - total) / (ids.length + 1);
        if (gap < 0.03) return note(T('The works do not fit with equal gaps: take one off this wall first.'));
        let x = gap; for (const id of ids) { putWork(id, wl, x + sizes[id][0] / 2, st.placements[id].y); x += sizes[id][0] + gap; }
        note(T('Equal gaps: {n} cm to the ends and between the works.', { n: cm(gap) }));
      }
      push(pre); save(); if (how !== 'gaps') { pop = ''; ui.pop.hidden = true; } refresh();
    }
    // a fixed gap between the works of this wall, the group in the middle of the wall
    function spaceWith(gap) {
      if (!sel || sel.k !== 'work') return;
      const name = st.placements[sel.id].wall, wl = wallOf(name), L = wl.size[0];
      const ids = [sel.id, ...onWall(name, sel.id)].sort((p, q) => st.placements[p].a - st.placements[q].a);
      if (ids.length < 2) return note(T('Spacing needs two or more works on the same wall.'));
      const total = ids.reduce((t, id) => t + sizes[id][0], 0), span = total + gap * (ids.length - 1);
      if (span > L - 0.1) return note(T('That gap does not fit on this wall.'));
      const pre = clone(st); let x = (L - span) / 2;
      for (const id of ids) { putWork(id, wl, x + sizes[id][0] / 2, st.placements[id].y); x += sizes[id][0] + gap; }
      push(pre); save(); refresh(); note(T('{n} cm between the works, the group in the middle of the wall.', { n: cm(gap) }));
    }
    // five centimetres at a time
    function nudge(k) {
      if (!sel || sel.k !== 'work') return;
      const p = st.placements[sel.id], wl = wallOf(p.wall), [sw, sh] = sizes[sel.id], d = 0.05, pre = clone(st);
      const a = k === 'l' ? p.a - d : k === 'r' ? p.a + d : p.a, y = k === 'u' ? p.y + d : k === 'd' ? p.y - d : p.y;
      putWork(sel.id, wl, Math.max(sw / 2 + 0.05, Math.min(wl.size[0] - sw / 2 - 0.05, a)), Math.max(sh / 2 + 0.1, Math.min(wl.size[1] - sh / 2 - 0.1, y)));
      soon(pre); refresh();
    }
    // the laser line: a green line at one height across every wall and standing wall of the room
    let laserG = null;
    function drawLaser() {
      const T = api.THREE;
      if (laserG) { api.scene.remove(laserG); laserG.traverse(o => { if (o.geometry) o.geometry.dispose(); }); laserG = null; }
      if (laser.on) {
        laserG = new T.Group();
        const core = new T.MeshBasicMaterial({ color: 0x35ff6b, transparent: true, opacity: 0.95, toneMapped: false, depthWrite: false });
        const halo = new T.MeshBasicMaterial({ color: 0x35ff6b, transparent: true, opacity: 0.22, toneMapped: false, depthWrite: false });
        for (const sf of api.surfaces.filter(x => x.kind === 'wall' && x.size && x.origin && x.u && x.normal)) {
          const O = V(sf.origin), U = V(sf.u).normalize(), N = V(sf.normal).normalize(), L = sf.size[0], m4 = new T.Matrix4().makeBasis(U, new T.Vector3(0, 1, 0), N);
          for (const [mat, hgt] of [[halo, 0.07], [core, 0.018]]) {
            const mesh = new T.Mesh(new T.PlaneGeometry(L, hgt), mat); mesh.renderOrder = 997;
            mesh.quaternion.setFromRotationMatrix(m4); mesh.position.copy(O).addScaledVector(U, L / 2).addScaledVector(N, 0.014).setY(laser.h); laserG.add(mesh);
          }
        }
        api.scene.add(laserG);
      }
      api.dirty();
    }
    function laserAct(k) {
      if (k === 'tog') laser.on = !laser.on;
      else if (k === 'sel') { if (sel && sel.k === 'work' && st.placements[sel.id]) laser.h = st.placements[sel.id].y; }
      else if (/^p\d+$/.test(k)) laser.h = +k.slice(1) / 100;
      else if (!isNaN(+k)) laser.h = Math.max(0.3, Math.min(3.5, +(laser.h + +k / 100).toFixed(2)));
      if (k !== 'tog' && !laser.on) laser.on = true;                       // (setting a height shows the line)
      drawLaser(); if (pop === 'line') ui.pop.innerHTML = popHtml();
    }
    function even() {
      if (!sel || sel.k !== 'work') return;
      const wname = st.placements[sel.id].wall, wl = wallOf(wname), ids = [sel.id, ...onWall(wname, sel.id)].sort((p, q) => st.placements[p].a - st.placements[q].a);
      if (ids.length < 3) return note(T('Spacing needs three or more works on the same wall.'));
      const left = st.placements[ids[0]].a - sizes[ids[0]][0] / 2, last = ids[ids.length - 1], right = st.placements[last].a + sizes[last][0] / 2;
      const total = ids.reduce((t, id) => t + sizes[id][0], 0), gap = (right - left - total) / (ids.length - 1);
      if (gap < 0.03) return note(T('The works are too close together to space evenly: take one off this wall first.'));
      const pre = clone(st); let x = left;
      for (const id of ids) { putWork(id, wl, x + sizes[id][0] / 2, st.placements[id].y); x += sizes[id][0] + gap; }
      push(pre); save(); refresh(); note(T('Spaced evenly, {n} cm between works.', { n: cm(gap) }));
    }
    async function doUndo() {
      const pre = undo.pop(); if (!pre) return note(T('Nothing to undo.'));
      const same = sig(pre) === sig(st); Object.assign(st, pre); save();
      if (!same) { sel = null; outerSel = null; await open(); return; }
      for (const id of st.ids) { const p = st.placements[id]; if (p && pieceOf(id)) api.movePiece(pieceOf(id), wallOf(p.wall), p.a, p.y); }
      for (const p of st.plinths) if (!p.kind && plinthOf(p.id)) api.movePlinth(plinthOf(p.id), p.x, p.z);
      refresh();
    }


    // --- the plan: the room from above, drawn in lines, for placing things roughly before walking in ------------------------
    // Works are dragged to any wall (the room's or a standing wall's side), standing walls and plinths across the floor.
    // The same state as the room's: what is placed here is where it hangs when the artist walks in.
    let pv = null;                                            // the plan's view: scale, origin, turned or not
    const standStale = id => { const q = stPlinth(id), b = builtStands[id]; return !q || !b || q.rot !== b.rot || q.len !== b.len; };
    const standShift = id => { const q = stPlinth(id), b = builtStands[id]; return q && b ? [q.x - b.x, q.z - b.z] : [0, 0]; };
    const wallXZ = wl => {                                    // a wall's line on the floor: where it starts, its direction, its inward normal
      const [dx, dz] = wl.stand ? standShift(wl.stand) : [0, 0];
      return { ox: wl.origin[0] + dx, oz: wl.origin[2] + dz, ux: wl.u[0], uz: wl.u[2], nx: wl.normal[0], nz: wl.normal[2], len: wl.size[0] };
    };
    function planView() {
      const r = ui.svg.getBoundingClientRect(), pad = 34;
      const walls = api.surfaces.filter(s => s.kind === 'wall' && !s.stand);
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const wl of walls) for (const t of [0, wl.size[0]]) { const x = wl.origin[0] + wl.u[0] * t, z = wl.origin[2] + wl.u[2] * t; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const rw = x1 - x0, rd = z1 - z0, turn = (r.height > r.width) !== (rd > rw);      // the long side of the room along the long side of the screen
      const pw = turn ? rd : rw, ph = turn ? rw : rd;
      const k0 = Math.min((r.width - 2 * pad) / pw, (r.height - 2 * pad) / ph), k = k0 * zoom.s;      // (pinched closer: the same plan, larger, about the middle)
      const ox = r.width / 2 + ((r.width - pw * k0) / 2 - r.width / 2) * zoom.s + zoom.tx, oy = r.height / 2 + ((r.height - ph * k0) / 2 - r.height / 2) * zoom.s + zoom.ty;
      pv = { k, w: r.width, h: r.height, left: r.left, top: r.top, x0, x1, z0, z1, turn,
        to: (x, z) => turn ? [ox + (z1 - z) * k, oy + (x - x0) * k] : [ox + (x - x0) * k, oy + (z - z0) * k],
        from: (sx, sy) => turn ? [x0 + (sy - oy) / k, z1 - (sx - ox) / k] : [x0 + (sx - ox) / k, z0 + (sy - oy) / k],
        dir: (dx, dz) => turn ? [-dz, dx] : [dx, dz] };
      return pv;
    }
    function drawPlan() {
      if (!plan || !ui || !api) return;
      const v = planView(); if (v.w < 10) return;
      const f = n => n.toFixed(1), L = (a, b, cls, extra = '') => `<line class="${cls}" x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" ${extra}/>`;
      let out = '', top = '', spin = '';
      for (const wl of api.surfaces.filter(s => s.kind === 'wall' && !s.stand)) {
        const g = wallXZ(wl), at = t => v.to(g.ox + g.ux * t, g.oz + g.uz * t);
        out += L(at(0), at(g.len), 'hp-wall');
        for (const [b0, b1] of blocks[wl.name] || []) out += L(at(Math.max(0, b0)), at(Math.min(g.len, b1)), 'hp-open-in');      // glass, a window, the way in
      }
      for (const q of stStands()) {
        const r = q.rot * Math.PI / 180, hx = Math.cos(r) * q.len / 2, hz = Math.sin(r) * q.len / 2, a = v.to(q.x - hx, q.z - hz), b = v.to(q.x + hx, q.z + hz), on = sel && sel.k === 'stand' && sel.id === q.id;
        out += L(a, b, 'hp-stand' + (on ? ' on' : ''), `style="stroke-width:${f(Math.max(5, STAND.t * v.k))}px"`) + L(a, b, 'hp-hit', `data-k="stand" data-id="${esc(q.id)}"`);
        if (on) { const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / n, uy = (b[1] - a[1]) / n, OUT = 26;
          for (const [e, s] of [[a, -1], [b, 1]]) { const hx = e[0] + ux * OUT * s, hy = e[1] + uy * OUT * s;
            spin += `<line class="hp-arm" x1="${f(e[0])}" y1="${f(e[1])}" x2="${f(hx)}" y2="${f(hy)}"/><circle class="hp-spin" cx="${f(hx)}" cy="${f(hy)}" r="8"/><circle class="hp-hit" cx="${f(hx)}" cy="${f(hy)}" r="19" data-k="spin" data-id="${esc(q.id)}"/>`; } }
      }
      for (const q of st.plinths) if (!q.kind) {
        const [pw, pd] = plinthDims(q), c = v.to(q.x, q.z), [sw, sd] = v.dir(pw / 100 * v.k, pd / 100 * v.k).map(Math.abs), on = sel && sel.k === 'plinth' && sel.id === q.id, o = q.work && byId(q.work);
        const w = Math.max(12, sw), d = Math.max(12, sd);
        out += `<rect class="hp-plinth${on ? ' on' : ''}" x="${f(c[0] - w / 2)}" y="${f(c[1] - d / 2)}" width="${f(w)}" height="${f(d)}"/>` + (o ? `<image href="${thumb(o)}" x="${f(c[0] - 13)}" y="${f(c[1] - 13)}" width="26" height="26" preserveAspectRatio="xMidYMid slice" clip-path="inset(0 round 13px)"/>` : '')
          + `<circle class="hp-hit" cx="${f(c[0])}" cy="${f(c[1])}" r="22" data-k="plinth" data-id="${esc(q.id)}"/>`;
      }
      for (const id of st.ids) {
        const pl = st.placements[id], wl = pl && wallOf(pl.wall), w = byId(id); if (!wl || !sizes[id] || !w || (wl.stand && standStale(wl.stand))) continue;
        const g = wallXZ(wl), sw = sizes[id][0], cx = g.ox + g.ux * pl.a, cz = g.oz + g.uz * pl.a, on = sel && sel.k === 'work' && sel.id === id;
        const a = v.to(cx - g.ux * sw / 2 + g.nx * 0.04, cz - g.uz * sw / 2 + g.nz * 0.04), b = v.to(cx + g.ux * sw / 2 + g.nx * 0.04, cz + g.uz * sw / 2 + g.nz * 0.04);
        const c = v.to(cx, cz), n = v.dir(g.nx, g.nz), T = 30, t = [c[0] + n[0] * (T / 2 + 9), c[1] + n[1] * (T / 2 + 9)];
        const one = L(a, b, 'hp-work' + (on ? ' on' : '')) + `<image href="${thumb(w)}" x="${f(t[0] - T / 2)}" y="${f(t[1] - T / 2)}" width="${T}" height="${T}" preserveAspectRatio="xMidYMid slice"/><rect class="hp-thumb${on ? ' on' : ''}" x="${f(t[0] - T / 2)}" y="${f(t[1] - T / 2)}" width="${T}" height="${T}"/>`
          + `<circle class="hp-hit" cx="${f(t[0])}" cy="${f(t[1])}" r="21" data-k="work" data-id="${esc(id)}"><title>${esc(w.title)}</title></circle>`;
        if (on) top += one; else out += one;
      }
      if (startAt) {      // where the visitor comes in: what they see first is decided from here
        const c = v.to(startAt[0], startAt[2]);
        out += `<g class="hp-in"><circle cx="${f(c[0])}" cy="${f(c[1])}" r="4"/><text x="${f(c[0] + (c[0] < v.w / 2 ? 9 : -9))}" y="${f(c[1] + 3.5)}" text-anchor="${c[0] < v.w / 2 ? 'start' : 'end'}">${T('Way in')}</text></g>`;
      }
      // the room's measures, as on an architect's plan
      const m = n => (Math.round(n * 10) / 10) + ' ' + T('m'), c0 = v.to(v.x0, v.z0), c1 = v.to(v.x1, v.z1), lx = Math.min(c0[0], c1[0]), rx = Math.max(c0[0], c1[0]), ty = Math.min(c0[1], c1[1]), by = Math.max(c0[1], c1[1]);
      out += `<text class="hp-dim" x="${f((lx + rx) / 2)}" y="${f(ty - 12)}" text-anchor="middle">${m(v.turn ? v.z1 - v.z0 : v.x1 - v.x0)}</text><text class="hp-dim" transform="translate(${f(lx - 12)} ${f((ty + by) / 2)}) rotate(-90)" text-anchor="middle">${m(v.turn ? v.x1 - v.x0 : v.z1 - v.z0)}</text>`;
      ui.svg.setAttribute('viewBox', `0 0 ${f(v.w)} ${f(v.h)}`); ui.svg.innerHTML = out + top + spin;
    }
    function nearestWall(x, z) {
      let best = null;
      for (const wl of api.surfaces.filter(s => s.kind === 'wall' && !(s.stand && standStale(s.stand)))) {
        const g = wallXZ(wl), rx = x - g.ox, rz = z - g.oz, along = Math.max(0, Math.min(g.len, rx * g.ux + rz * g.uz));
        const side = rx * g.nx + rz * g.nz, d = Math.hypot(rx - g.ux * along, rz - g.uz * along) + (side < -0.02 ? 0.6 : 0);      // (the side of the wall the finger is on)
        if (!best || d < best.d) best = { wl, a: along, d };
      }
      return best;
    }
    // two fingers pinch the plan closer (a large room's works are small on a phone); one finger on the paper moves it
    const fingers = new Map(); let pinch = null, pan = null, lastTap = 0;
    function zoomTo(s, tx, ty) {
      s = Math.max(1, Math.min(5, s)); const mx = (s - 1) * pv.w / 2, my = (s - 1) * pv.h / 2;
      zoom.s = s; zoom.tx = Math.max(-mx, Math.min(mx, tx)); zoom.ty = Math.max(-my, Math.min(my, ty));
      ui.fit.hidden = s < 1.02; drawPlan();
    }
    const zoomAbout = (s, px, py, bx, by) => zoomTo(s, px - pv.w / 2 - (bx - pv.w / 2) * Math.max(1, Math.min(5, s)), py - pv.h / 2 - (by - pv.h / 2) * Math.max(1, Math.min(5, s)));
    const unzoomed = (px, py) => [(px - zoom.tx - pv.w / 2) / zoom.s + pv.w / 2, (py - zoom.ty - pv.h / 2) / zoom.s + pv.h / 2];
    function planWheel(e) {
      if (!plan || !pv) return; e.preventDefault();
      const px = e.clientX - pv.left, py = e.clientY - pv.top, [bx, by] = unzoomed(px, py);
      zoomAbout(zoom.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15), px, py, bx, by);
    }
    function planPointer(e) {
      if (!plan || !pv) return;
      const px = e.clientX - pv.left, py = e.clientY - pv.top;
      if (e.type === 'pointerdown') fingers.set(e.pointerId, [px, py]); else if (e.type === 'pointermove') { if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [px, py]); } else fingers.delete(e.pointerId);
      if (fingers.size >= 2) {
        const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (!pinch) {
          if (pdrag) { const d = pdrag; pdrag = null; if (d.moved >= 6) { if (d.k === 'stand' || d.k === 'spin') soon(d.pre); else { push(d.pre); save(); } } }      // (a second finger: the drag ends where it is)
          pan = null; pinch = { d, s: zoom.s, b: unzoomed(m[0], m[1]) }; try { ui.svg.setPointerCapture(e.pointerId); } catch {}
        } else zoomAbout(pinch.s * d / pinch.d, m[0], m[1], pinch.b[0], pinch.b[1]);
        e.preventDefault(); return;
      }
      if (pinch) { if (!fingers.size) pinch = null; return; }      // (the pinch ends when both fingers are up)
      if (pan) {
        if (e.type === 'pointermove') { pan.moved = Math.max(pan.moved, Math.abs(px - pan.x) + Math.abs(py - pan.y)); if (pan.moved > 6 && zoom.s > 1) zoomTo(zoom.s, pan.tx + px - pan.x, pan.ty + py - pan.y); }
        else {
          if (pan.moved <= 6 && e.type === 'pointerup') {      // a double tap on the paper: closer, or back to the whole room
            const now = Date.now();
            if (now - lastTap < 320) { lastTap = 0; if (zoom.s > 1.02) zoomTo(1, 0, 0); else { const [bx, by] = unzoomed(px, py); zoomAbout(2.4, px, py, bx, by); } } else lastTap = now;
          }
          pan = null;
        }
        return;
      }
      if (e.type === 'pointerdown') {
        if (pdrag) return;
        const t = e.target.closest('[data-k]');
        if (pop) { pop = ''; clearTimeout(noteT); noteT = 0; }
        if (!t) { select(null); pan = { x: px, y: py, tx: zoom.tx, ty: zoom.ty, moved: 0 }; try { ui.svg.setPointerCapture(e.pointerId); } catch {} return; }
        const hit = { k: t.dataset.k, id: t.dataset.id }; select(hit.k === 'spin' ? { k: 'stand', id: hit.id } : hit);
        const [x, z] = pv.from(e.clientX - pv.left, e.clientY - pv.top), q = hit.k === 'work' ? null : stPlinth(hit.id);
        pdrag = { ...hit, pid: e.pointerId, pre: clone(st), moved: 0, sx: e.clientX, sy: e.clientY, off: q ? [x - q.x, z - q.z] : [0, 0] };
        try { ui.svg.setPointerCapture(e.pointerId); } catch {}
        e.preventDefault(); return;
      }
      if (!pdrag || e.pointerId !== pdrag.pid) return;
      if (e.type === 'pointermove') {
        pdrag.moved = Math.max(pdrag.moved, Math.abs(e.clientX - pdrag.sx) + Math.abs(e.clientY - pdrag.sy));
        if (pdrag.moved < 6) return;
        const [x, z] = pv.from(e.clientX - pv.left, e.clientY - pv.top);
        if (pdrag.k === 'work') {
          const n = nearestWall(x, z); if (!n) return;
          const was = st.placements[pdrag.id], r = constrain(n.wl, n.a, was && was.wall === n.wl.name ? was.y : design.centre / 100, pdrag.id);
          putWork(pdrag.id, n.wl, r.a, r.y);
        } else if (pdrag.k === 'spin') {      // an end of the wall follows the finger round its middle
          const q = stPlinth(pdrag.id), deg = Math.atan2(z - q.z, x - q.x) * 180 / Math.PI;
          q.rot = ((Math.round(deg / STAND.turn) * STAND.turn) % 180 + 180) % 180; fitStand(q);
        } else if (pdrag.k === 'plinth') {
          const r = constrainPlinth(x - pdrag.off[0], z - pdrag.off[1], pdrag.id); putPlinth(pdrag.id, r.x, r.z);
        } else {
          const q = stPlinth(pdrag.id), snap = n => Math.round(n * 20) / 20;
          q.x = snap(x - pdrag.off[0]); q.z = snap(z - pdrag.off[1]); fitStand(q);
        }
        refresh(); return;
      }
      const d = pdrag; pdrag = null;
      if (d.moved >= 6) { if (d.k === 'stand' || d.k === 'spin') soon(d.pre); else { push(d.pre); save(); refresh(); } }
    }
    function setPlan(on) {
      plan = on; outerPlan = on; if (!on) pop = ''; ui.hp.hidden = !on; api.root.classList.toggle('planning', on);
      ui.bar.querySelector('[data-a=line]').hidden = on;
      if (!on && sel) {                                       // walking in: stand in front of what was chosen on the plan
        if (sel.k === 'work' && st.placements[sel.id] && wallOf(st.placements[sel.id].wall) && sizes[sel.id]) {
          const pl = st.placements[sel.id], wl = wallOf(pl.wall), to = V(wl.origin).addScaledVector(V(wl.u), pl.a).setY(pl.y);
          const at = to.clone().addScaledVector(V(wl.normal), Math.max(2.8, sizes[sel.id][0] * 1.4 + 1.4)).setY(api.EYE);
          api.setPose(api.clamp(at).toArray(), to.toArray());
        }
        if (sel.k === 'plinth' && stPlinth(sel.id)) {      // a plinth: a few steps from it, from the side with the most room
          const q = stPlinth(sel.id), to = V([q.x, 1, q.z]), at = api.clamp(V([q.x + (q.x > W / 2 ? -3 : 3), api.EYE, q.z]));
          api.setPose(at.toArray(), to.toArray());
        }
        if (sel.k === 'stand') { sel = null; mark(); }
      }
      refresh();
    }

    // --- the panel ---------------------------------------------------------------------------------------------------------
    const thumb = w => esc(src(w.thumb || w.image));
    function popHtml() {
      if (pop === 'add') {
        const rest = library.filter(w => !st.ids.includes(w.id));
        return rest.length ? `<p class="he-h">${sel && sel.k === 'plinth' && !stPlinth(sel.id).work ? T('Add to the show: objects go on the selected plinth') : T('Add to the show')}${rest.filter(can).length > 1 ? `<button type="button" class="he-all" data-addall>${rest.filter(can).every(w => picked.has(w.id)) ? T('Clear') : T('Choose all')}</button>` : ''}</p><div class="he-grid">${[...rest.filter(can), ...rest.filter(w => !can(w))].map(w => !can(w) ? `<button type="button" class="he-no3" data-need3d="${esc(w.id)}" ${w.need3d === 'none' && onNeed3d ? '' : 'disabled'}><img src="${thumb(w)}" alt=""><span>${esc(w.title)}</span><em>${esc(w.need3dText)}</em>${w.need3d === 'none' && onNeed3d ? `<u>${T('Make it 3D')}</u>` : ''}</button>` : `<button type="button" data-add="${esc(w.id)}" aria-pressed="${picked.has(w.id)}"><img src="${thumb(w)}" alt=""><span>${esc(w.title)}</span>${w.kind === 'object' ? `<i>${T('object')}</i>` : ''}<b class="he-ck" aria-hidden="true">✓</b></button>`).join('')}</div><button type="button" class="he-addgo" data-addgo ${rest.some(w => picked.has(w.id)) ? '' : 'disabled'}>${goLabel()}</button>`
          : `<p class="he-note">${T('Every work you have is already in the show. Bring more in under Works.')}</p>`;
      }
      const step = (label, val, key, less = '−', more = '+') => `<div class="he-step"><span>${label}</span><button type="button" data-st="${key}:-1" aria-label="${T('{x}: less', { x: label })}">${less}</button><b>${val}</b><button type="button" data-st="${key}:1" aria-label="${T('{x}: more', { x: label })}">${more}</button></div>`;
      if (pop === 'stand') {
        const q = sel && sel.k === 'stand' && stPlinth(sel.id);
        if (!q) return `<p class="he-h">${T('A wall that stands in the room: paintings hang on both sides')}</p><div class="he-row he-row1"><button type="button" data-st="add:1"><b>${T('Stand a wall here')}</b><span>${T('3 m wide, in front of you')}</span></button></div>`;
        return `<div class="he-steps">${step(T('Width'), q.len.toFixed(2) + ' ' + T('m'), 'len')}${step(T('Angle'), Math.round(q.rot) + '°', 'rot')}${step(T('Move sideways'), T('25 cm'), 'side', '←', '→')}${step(T('Move away'), T('25 cm'), 'away', '↓', '↑')}</div>
          <div class="he-acts"><button type="button" data-st="here:1">${T('Bring it here')}</button><button type="button" data-st="add:1">${T('Another wall')}</button><button type="button" class="he-del" data-st="rm:1">${T('Remove')}</button></div>`;
      }
      if (pop === 'text' && sel && sel.id === WALL_TEXT && st.placements[WALL_TEXT]) {
        const t = st.placements[WALL_TEXT], ink = t.ink || '#1e1c18', bg = t.bg || '#f6f5f1';
        const sw = (attr, list, cur) => list.map(([k, n, c]) => `<button type="button" ${attr}="${k}" aria-label="${n}" aria-pressed="${cur === k}" style="background:${c}"></button>`).join('');
        return `<div class="he-steps">${step(T('Width'), Math.round((+t.w || 1.5) * 100) + ' ' + T('cm'), 'tw')}</div>
          <div class="he-scope he-fonts" role="group" aria-label="${T('Font')}">${Object.entries(TEXT_FONTS).map(([k, [n, f]]) => `<button type="button" data-tfont="${k}" aria-pressed="${(t.font || 'sans') === k}" style="font-family:${f.replace(/"/g, "'")}">${T(n, null, 'font')}</button>`).join('')}</div>
          <div class="he-cols"><span>${T('Text')}</span>${sw('data-tink', [['#1e1c18', T('Black', null, 'colour'), '#1e1c18'], ['#4a463d', T('Graphite', null, 'colour'), '#4a463d'], ['#ffffff', T('White', null, 'colour'), '#ffffff'], ['#2f6e52', T('Green', null, 'colour'), '#2f6e52'], ['#8a2f2a', T('Red', null, 'colour'), '#8a2f2a']], ink)}<label class="he-pick" aria-label="${T('Any text colour')}"><input type="color" data-tinkc value="${ink}"></label></div>
          <div class="he-cols"><span>${T('Ground')}</span><button type="button" data-tbg="none" aria-label="${T('Clear: the letters on the wall')}" aria-pressed="${bg === 'none'}" class="he-clear"></button>${sw('data-tbg', [['#f6f5f1', T('Paper', null, 'colour'), '#f6f5f1'], ['#ffffff', T('White', null, 'colour'), '#ffffff'], ['#1e1c18', T('Black', null, 'colour'), '#1e1c18'], ['#d9cfbd', T('Sand', null, 'colour'), '#d9cfbd']], bg)}<label class="he-pick" aria-label="${T('Any ground colour')}"><input type="color" data-tbgc value="${bg === 'none' ? '#f6f5f1' : bg}"></label></div>`;
      }
      if (pop === 'plinth' && sel && sel.k === 'plinth' && stPlinth(sel.id)) {
        const d = plinthDims(stPlinth(sel.id));
        return `<div class="he-steps">${step(T('Width'), d[0] + ' ' + T('cm'), 'pw')}${step(T('Length'), d[1] + ' ' + T('cm'), 'pd')}${step(T('Height'), d[2] + ' ' + T('cm'), 'ph')}<div class="he-step he-pre"><span>${T('Made sizes')}</span>${Object.keys(PLINTHS).map(k => `<button type="button" data-plinth="${k}" aria-label="${PNAME[k]}: ${PLINTHS[k].join(' × ')} ${T('cm')}">${T(k.toUpperCase(), null, 'plsize')}</button>`).join('')}</div></div>
          <div class="he-cols"><span>${T('Colour')}</span>${[['', T('White', null, 'colour'), '#e9e6df'], ['grey', T('Grey', null, 'colour'), '#9b9b98'], ['black', T('Black', null, 'colour'), '#232325'], ['wood', T('Wood', null, 'colour'), '#b08a5e']].map(([k, n, c]) => `<button type="button" data-col="${k}" aria-label="${n}" aria-pressed="${(stPlinth(sel.id).colour || '') === k}" style="background:${c}"></button>`).join('')}</div>`;
      }
      if (pop === 'plinth') return `<p class="he-h">${sel && sel.k === 'plinth' ? T('Change the plinth’s size') : T('Stand a plinth on the floor')}</p><div class="he-row">${Object.entries(PLINTHS).map(([k, [w, d, h]]) => `<button type="button" data-plinth="${k}"><b>${PNAME[k]}</b><span>${T('{w} × {d} cm, {h} high', { w, d, h })}</span></button>`).join('')}</div>`;
      if (pop === 'line') {
        const ch = (list, attr, cls = '') => `<div class="he-row ${cls}">${list.map(([k, n]) => `<button type="button" ${attr}="${k}"><b>${n}</b></button>`).join('')}</div>`;
        const tabs = `<div class="he-scope he-tabs" role="tablist" aria-label="${T('Arrange')}">${[['height', T('Height line')], ['along', T('Position')], ['gaps', T('Gaps')]].map(([k, n]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${arrTab === k}" aria-pressed="${arrTab === k}">${n}</button>`).join('')}</div>`;
        if (arrTab === 'along') return `${tabs}<p class="he-h">${T('Place the selected work along its wall')}</p>${ch([['mid', T('In the middle')], ['gaps', T('Equal gaps, ends too')], ['l20', T('20 cm from the left end')], ['r20', T('20 cm from the right end')]], 'data-along', 'he-row2')}`;
        if (arrTab === 'gaps') return `${tabs}<p class="he-h">${T('A fixed gap between the works of this wall (the group stays in the middle)')}</p>${ch([['0.1', T('10 cm')], ['0.2', T('20 cm')], ['0.3', T('30 cm')], ['0.5', T('50 cm')]], 'data-gap', 'he-row4')}${ch([['spread', T('Spread evenly between the outer works')]], 'data-along', 'he-row1')}`;
        return `${tabs}<div class="he-laser"><button type="button" class="he-sw" data-las="tog" aria-pressed="${laser.on}"><i></i>${laser.on ? T('Laser on') : T('Laser off')}</button>
            <div class="he-las-step"><button type="button" data-las="-5" aria-label="${T('5 cm lower')}">−5</button><button type="button" data-las="-1" aria-label="${T('1 cm lower')}">−1</button><output aria-live="polite"><b>${Math.round(laser.h * 100)}</b> ${T('cm')}</output><button type="button" data-las="1" aria-label="${T('1 cm higher')}">+1</button><button type="button" data-las="5" aria-label="${T('5 cm higher')}">+5</button></div></div>
          ${ch([['p140', '140'], ['p150', '150'], ['p160', '160'], ['sel', T('Selected work')]], 'data-las', 'he-row4')}
          <div class="he-scope" role="group" aria-label="${T('Which works')}" style="margin-top:10px">${[['wall', T('This wall')], ['room', T('Whole room')]].map(([k, n]) => `<button type="button" data-scope="${k}" aria-pressed="${lineScope === k}">${n}</button>`).join('')}</div>
          ${ch([['c', T('Centre on the line')], ['t', T('Top on the line')], ['b', T('Bottom on the line')]], 'data-lline')}
          <p class="he-h" style="margin-top:10px">${T('Or like the selected work')}</p>${ch([['c', T('Centre')], ['t', T('Top')], ['b', T('Bottom')]], 'data-line')}`;
      }
      return '';
    }
    function refresh() {
      if (!ui) return;
      const work = sel && sel.k === 'work';
      ui.bar.querySelector('[data-a=line]').disabled = !work; ui.bar.querySelector('[data-a=undo]').disabled = !undo.length;
      ui.bar.querySelectorAll('[data-a=add],[data-a=plinth],[data-a=stand],[data-a=line]').forEach(b => b.setAttribute('aria-pressed', String(pop === b.dataset.a)));
      ui.pop.classList.toggle('he-full', pop === 'add'); ui.pop.classList.toggle('he-tall', pop === 'line');                  // (choosing works: the tray fills the screen under the bar)
      if (pop) { ui.pop.hidden = false; ui.pop.innerHTML = popHtml(); } else if (!noteT || ui.pop.querySelector('.he-note') == null) ui.pop.hidden = true;
      drawPlan(); ui.std.hidden = !(plan && sel && sel.k === 'stand'); const isText = !!(sel && sel.k === 'work' && sel.id === WALL_TEXT); ui.more.hidden = !(sel && (sel.k === 'plinth' || isText)); ui.more.textContent = isText ? T('Size, font, colour') : T('Size, colour');
      if (!sel || (sel.k === 'stand' && !plan)) { ui.sel.hidden = true; return; }      // (in the room a standing wall's panel has its own Remove)
      ui.sel.hidden = false; ui.nudge.hidden = !work;
      if (work) {
        const w = byId(sel.id), p = st.placements[sel.id], [sw, sh] = sizes[sel.id];
        ui.sel.querySelector('.he-t').innerHTML = `<b>${esc(w ? w.title : '')}</b><span>${(typed[sel.id] ? [...typed[sel.id]].reverse() : [cm(sh), cm(sw)]).join(' × ')} ${T('cm')}</span><span>${T('{a} cm from the left · {h} cm high', { a: cm(p.a - sw / 2), h: cm(p.y) })}</span>`;
      } else {
        const q = stPlinth(sel.id), o = q && q.work ? byId(q.work) : null;
        if (sel.k === 'stand') { ui.sel.querySelector('.he-t').innerHTML = q ? `<b>${T('Standing wall')}</b><span>${T('{w} m wide · {r}°', { w: q.len.toFixed(2), r: Math.round(q.rot) })}</span><span>${T('Paintings hang on both sides')}</span>` : ''; return; }
        ui.sel.querySelector('.he-t').innerHTML = q ? `<b>${q.dims ? T('Plinth') : T('{size} plinth', { size: PNAME[q.size] })}</b><span>${plinthDims(q).join(' × ')} ${T('cm')}</span><span>${o ? esc(o.title) : T('Empty: add an object to it')}</span>` : '';
      }
    }
    const follow = () => {
      for (const id of st.ids) { const p = st.placements[id], wl = p && wallOf(p.wall), pc = pieceOf(id); if (wl && pc) api.movePiece(pc, wl, p.a, p.y); }
      for (const q of st.plinths) if (!q.kind) { const b = plinthOf(q.id); if (b && (Math.abs(b.group.position.x - q.x) > 0.001 || Math.abs(b.group.position.z - q.z) > 0.001)) api.movePlinth(b, q.x, q.z); }
    };
    function attach(a) {
      api = a;
      if (!st.ids.length && library.length && api.root.querySelector('.sv-hint')) api.root.querySelector('.sv-hint').innerHTML = T('Tap a work above to hang it<br>Then drag it where you want it');
      const box = document.createElement('div'); box.className = 'he';
      box.innerHTML = `<div class="he-bar" role="toolbar" aria-label="${T('Hang the works')}">
          <button type="button" data-a="add"><b>${T('Add', null, 'bar')}</b><span>${T('work', null, 'bar')}</span></button><button type="button" data-a="plinth"><b>${T('Plinth', null, 'bar')}</b><span>${T('floor', null, 'bar')}</span></button><button type="button" data-a="stand"><b>${T('Wall', null, 'bar')}</b><span>${T('standing', null, 'bar')}</span></button>
          <button type="button" data-a="line"><b>${T('Arrange', null, 'bar')}</b><span>${T('line · gaps', null, 'bar')}</span></button><button type="button" data-a="undo"><b>${T('Undo', null, 'bar')}</b><span>${T('last', null, 'bar')}</span></button></div>
        <div class="hp" hidden><p class="hp-h">${T('Drag a work to a wall. Drag standing walls and plinths, turn a wall by its ends. Then walk in.')}</p><svg class="hp-svg" aria-label="${T('Plan of the room')}"></svg><button type="button" class="hp-fit" hidden>${T('Whole room')}</button><div class="hp-zoom"><button type="button" class="hp-zi" aria-label="${T('Zoom in')}">+</button><button type="button" class="hp-zo" aria-label="${T('Zoom out')}">−</button></div><button type="button" class="hp-go">${T('Walk in')}</button></div>
        <button type="button" class="hp-open">${T('Plan')}</button>
        <div class="he-pop" hidden></div>
        <div class="he-sel" hidden><div class="he-t"></div><div class="he-nudge" hidden role="group" aria-label="${T('Nudge the work by 5 cm')}"><button type="button" data-nudge="l" aria-label="${T('5 cm left')}">◀</button><button type="button" data-nudge="r" aria-label="${T('5 cm right')}">▶</button><button type="button" data-nudge="u" aria-label="${T('5 cm up')}">▲</button><button type="button" data-nudge="d" aria-label="${T('5 cm down')}">▼</button></div><div class="he-std" hidden><button type="button" data-st="len:-1" aria-label="${T('Narrower')}">−</button><button type="button" data-st="len:1" aria-label="${T('Wider')}">+</button><button type="button" data-st="rot:3" aria-label="${T('Turn 45 degrees')}">${T('Turn')}</button></div><button type="button" class="he-more" hidden>${T('Size, colour')}</button><button type="button" class="he-rm">${T('Remove')}</button></div>`;
      api.root.append(box);
      ui = { bar: box.querySelector('.he-bar'), pop: box.querySelector('.he-pop'), sel: box.querySelector('.he-sel'), hp: box.querySelector('.hp'), svg: box.querySelector('.hp-svg'), fit: box.querySelector('.hp-fit'), std: box.querySelector('.he-std'), more: box.querySelector('.he-more'), nudge: box.querySelector('.he-nudge') };
      ui.more.onclick = () => { const k = sel && sel.id === WALL_TEXT ? 'text' : 'plinth'; pop = pop === k ? '' : k; refresh(); };
      drawLaser();
      ui.nudge.onclick = e => { const b = e.target.closest('button'); if (b) nudge(b.dataset.nudge); };
      ui.std.onclick = e => { const b = e.target.closest('button'); if (b) { const [k, v] = b.dataset.st.split(':'); editStand(k, +v); } };
      box.querySelector('.hp-go').onclick = () => setPlan(false);
      ui.fit.onclick = () => zoomTo(1, 0, 0); ui.fit.hidden = zoom.s < 1.02;
      ui.hp.querySelector('.hp-zi').onclick = () => zoomAbout(Math.min(5, zoom.s * 1.5), pv.w / 2, pv.h / 2, pv.w / 2, pv.h / 2);
      ui.hp.querySelector('.hp-zo').onclick = () => zoomAbout(Math.max(1, zoom.s / 1.5), pv.w / 2, pv.h / 2, pv.w / 2, pv.h / 2);
      ui.svg.addEventListener('wheel', planWheel, { passive: false });
      box.querySelector('.hp-open').onclick = () => setPlan(true);
      const map = api.root.querySelector('.sv-map');      // the small plan by the door opens the large one
      if (map) map.addEventListener('click', e => { e.stopImmediatePropagation(); setPlan(true); }, true);
      for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) ui.svg.addEventListener(t, planPointer);
      addEventListener('resize', drawPlan);
      const toggle = k => { pop = pop === k ? '' : k; clearTimeout(noteT); noteT = 0; refresh(); };
      ui.bar.onclick = e => {
        const b = e.target.closest('button'); if (!b || b.disabled) return;
        const k = b.dataset.a;
        if (k === 'add' || k === 'plinth' || k === 'stand' || k === 'line') toggle(k); else if (k === 'even') even(); else if (k === 'undo') doUndo();
      };
      const popTap = b => {
        if (b.dataset.st) {
          const [k, v] = b.dataset.st.split(':'), by = +v;
          if (k === 'tw') styleText({ w: Math.min(4, Math.max(0.4, +((+(st.placements[WALL_TEXT] || {}).w || 1.5) + by * 0.1).toFixed(2))) }); else if (k === 'add') addStand(); else if (k === 'rm') removeSel(); else if (k === 'pw') dimPlinth(0, by * 5); else if (k === 'pd') dimPlinth(1, by * 5); else if (k === 'ph') dimPlinth(2, by * 5); else editStand(k, by);
        } else if (b.dataset.tfont) styleText({ font: b.dataset.tfont }); else if (b.dataset.tink) styleText({ ink: b.dataset.tink }); else if (b.dataset.tbg) styleText({ bg: b.dataset.tbg }); else if (b.dataset.col != null) colourPlinth(b.dataset.col); else if (b.dataset.addall != null) pickAll(); else if (b.dataset.addgo != null) addPicked(); else if (b.dataset.need3d) { left = true; ctl.off(); view.close(); made.revoke(); onNeed3d(b.dataset.need3d); } else if (b.dataset.add) pickWork(b.dataset.add); else if (b.dataset.plinth) sizePlinth(b.dataset.plinth); else if (b.dataset.line) lineUp(b.dataset.line); else if (b.dataset.along) along(b.dataset.along); else if (b.dataset.scope) { lineScope = b.dataset.scope; ui.pop.innerHTML = popHtml(); } else if (b.dataset.tab) { arrTab = b.dataset.tab; ui.pop.innerHTML = popHtml(); } else if (b.dataset.las) laserAct(b.dataset.las); else if (b.dataset.lline) lineUp(b.dataset.lline, laser.h); else if (b.dataset.gap) spaceWith(+b.dataset.gap);
      };
      // A finger that went down just before the room was drawn again lifts over this new panel: no click follows,
      // and the tap would be lost. A lift here with no press here and no click after it is taken as the tap.
      let popDown = false, popClick = 0;
      ui.pop.addEventListener('pointerdown', () => { popDown = true; });
      ui.pop.onclick = e => { const b = e.target.closest('button'); popDown = false; if (!b) return; popClick = performance.now(); popTap(b); };
      ui.pop.addEventListener('pointerup', e => { const b = e.target.closest('button'), was = popDown, t = performance.now(); popDown = false; if (was || !b || b.disabled) return;
        setTimeout(() => { if (popClick < t && b.isConnected) popTap(b); }, 90); });
      ui.sel.querySelector('.he-rm').onclick = removeSel;
      ui.pop.addEventListener('change', e => { const i = e.target; if (i.dataset.tinkc != null) styleText({ ink: i.value }); else if (i.dataset.tbgc != null) styleText({ bg: i.value }); });
      if (!startAt) startAt = api.pose().at;      // (where a visitor's walk begins: marked on the plan)
      if (pose) api.setPose(pose.at, pose.to);
      // what was moved on the plan while this room was being drawn: its works and plinths go where the plan has them
      follow();
      if (sel) mark();
      if (outerPlan) setPlan(true); else refresh();
    }
    const ctlObj = { off: () => { removeEventListener('resize', drawPlan); if (ui) ui.hp.closest('.he').remove(); }, pointer, attach, note: t => note(t, 9000), get api() { return api; }, setSel(s) { sel = s; }, sel: () => sel, pop: () => pop, plan: () => plan, panels(on) { const he = ui.hp.closest('.he'); if (on) api.root.append(he); else he.remove(); }, sync(s, p, on) { sel = s; pop = p; if (plan !== on) setPlan(on); ui.fit.hidden = zoom.s < 1.02; follow(); mark(); refresh(); }, busy: () => !!(pdrag || drag || pinch) };
    return ctlObj;
  }

  // the first time: a work or a plinth just added stays selected after the room is rebuilt
  await open();
  return { close: () => { left = true; if (ctl) ctl.off(); if (view) view.close(); } };
}
