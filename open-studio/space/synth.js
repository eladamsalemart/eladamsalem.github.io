import { envFor, tintHex } from './outdoors.js';
import { t as T, isHe } from '../i18n/i18n.js';
import { placementOf } from './viewer3d.js';      // (a 3D work's placement: on a plinth of its size and colour, or on the floor)      // (English is the key; Hebrew from i18n/he.js: room names, sizes, paints, the words painted in the rooms)
const DIR = isHe ? 'rtl' : 'inherit';
// a room's label as the rooms index writes it ('Hall under a skylight, 15 × 10 m'): the words translated, the measure kept
const roomLabel = s => { s = String(s || ''); const i = s.lastIndexOf(', '); return i < 0 ? T(s, null, 'roomsize') : T(s.slice(0, i), null, 'roomsize') + ', ' + s.slice(i + 2).replace(/ m$/, isHe ? ' מ׳' : ' m'); };
// Virtual rooms: spaces that exist only in Open Studio, for exhibitions an artist (or a curator) designs here.
//
// A design is small: a room, a wall colour, the works in walking order and the height they hang at.
// buildRoom() turns it into the same room description the photo-built tours use (data/spaces/<slug>.json, v2),
// with every surface drawn here, in the browser: the paint, the light the room's own fixtures throw (a pool over
// each work, the corners and the foot of each wall a little darker), the floor's material and the ceiling's
// lights. The viewer (space.js) shows it as it shows a real room, so a designed show walks like a real one.
// Coordinates are metres, y up, floor at 0; the door is in the wall at x = w, and the walk starts there.

export const ROOMS = {
  'white-cube': {
    name: T('White Cube'), size: T('11 × 7 m'), blurb: T('A clean gallery: polished concrete, white walls, a spot over every work.'),
    w: 11, d: 7, h: 3.6, paint: 'white', floor: 'concrete', ceiling: 'track', light: 'spots', door: 1.7,
  },
  'long-hall': {
    name: T('Long Hall'), size: T('18 × 6.5 m'), blurb: T('A tall hall under skylights, an oak floor, soft daylight all along.'),
    w: 18, d: 6.5, h: 5.2, paint: 'bone', floor: 'oak', ceiling: 'skylight', light: 'daylight', door: 2.2,
  },
  'vault': {
    name: T('The Vault'), size: T('9 × 9 m'), blurb: T('A dark, quiet room of dark stone; each work in its own light.'),
    w: 9, d: 9, h: 4.4, paint: 'charcoal', floor: 'stone', ceiling: 'dark', light: 'narrow', door: 1.5,
  },
};
// The ten kinds of room built and lit in Blender (space/rooms/build_rooms.py, the "Studio rooms" workflow), each in its
// sizes: every surface of the empty room photographed square on, with its own light and, through its windows, a real
// view (data/rooms/<slug>/). The works are hung here, at their real size, with the light of the room's fixtures.
export const KINDS = {
  'white-cube': [T('White cube'), T('White walls, polished concrete, a track spot over every work.')],
  'loft': [T('Industrial loft'), T('Painted brick, a worn concrete floor, daylight from a sawtooth roof.')],
  'skylit-hall': [T('Skylit museum hall'), T('Lime plaster and oak under a vault of daylight.')],
  'salon': [T('Salon'), T('Deep coloured walls, parquet, works in two rows under a lantern.')],
  'concrete': [T('Raw concrete'), T('Cast concrete with the marks of its formwork, light from above.')],
  'studio': [T('Artist studio'), T('Limewashed brick, old boards, a tall north window onto the street.')],
  'apartment': [T("Collector's home"), T('A living room: parquet, a sofa, a window onto a quiet street.')],
  'black-box': [T('Black box'), T('A dark room; each work in its own light.')],
  'glass-pavilion': [T('Glass pavilion'), T('Terrazzo and white walls, a wall of glass onto a park.')],
  'japanese': [T('Japanese room'), T('Earth plaster, tatami, shoji slid open onto a garden.')],
};
// THE ARCHIVE SWITCH (owner, 10.11): only these kinds are offered to artists, in this order. Every other kind keeps all its
// data and files in data/rooms and stays loadable (shows already in one still open); it is just not offered. To bring a
// kind back, add its key here. The 2/3-rooms variants follow their kind.
export const ACTIVE_KINDS = ['white-cube', 'concrete', 'glass-pavilion'];
export const isActiveKind = k => ACTIVE_KINDS.includes(k);
const SIZE = { small: T('Small', null, 'size'), large: T('Large', null, 'size'), medium: T('Medium', null, 'size') };
const BAKED = new URL('../data/rooms/', import.meta.url).href;
try {
  const idx = await (await fetch(BAKED + 'index.json', { cache: 'no-cache' })).json();
  for (const [slug, m] of Object.entries(idx)) {
    if (ROOMS[slug]) continue;           // (the three drawn rooms keep their names)
    const variant = slug === m.type ? 'medium' : slug.slice(m.type.length + 1);
    ROOMS[slug] = {
      name: (KINDS[m.type] || [m.type])[0], size: roomLabel(m.label), blurb: (KINDS[m.type] || ['', ''])[1], kind: m.type, variant, sizeName: SIZE[variant] || variant,
      w: m.w, d: m.d, h: m.h, door: m.door ? m.door.to - m.door.from : 0, doorSpan: m.door ? [m.door.from, m.door.to] : null,
      doorHeight: m.door ? m.door.height : 0, blocks: m.blocks || {}, plates: m.plates || [], light: m.light, floorReflect: m.floorReflect,
      baked: BAKED + slug + '/', cover: BAKED + slug + '/view.jpg', paint: 'white', archived: !isActiveKind(m.type),
    };
  }
  // several rooms: the same room, 2 or 3 times in a row, joined by a doorway in a partition wall (see wallsOf)
  for (const [slug, r] of Object.entries(ROOMS)) {
    if (!r.baked || r.cells) continue;
    const bl = r.blocks || {};
    if (Object.keys(bl).length > 3 || ((bl['wall-x0'] || []).length && (bl['wall-z1'] || []).length)) continue;      // (glass on every side: no wall to partition with)
    for (const n of [2, 3]) ROOMS[`${slug}-${n}r`] = { ...r, cells: n, cell: r.w, w: r.w * n, rooms: n, size: T('{n} rooms in a row · {size}', { n, size: r.size }), sizeName: T('{name}, {n} rooms', { name: r.sizeName, n }) };
  }
} catch { /* no rooms published yet: the three drawn ones */ }
const loadImg = u => new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = u; });

export const PAINTS = {
  white: [T('White', null, 'paint'), '#f2f0eb'], bone: [T('Bone', null, 'paint'), '#ebe4d6'], sage: [T('Sage', null, 'paint'), '#c7cdbd'], clay: [T('Clay', null, 'paint'), '#c99a80'],
  oxblood: [T('Oxblood', null, 'paint'), '#6a2b2b'], ink: [T('Ink', null, 'paint'), '#28324b'], charcoal: [T('Charcoal', null, 'paint'), '#3d3c3f'],
};

const MARGIN = 0.7, GAP = 0.9, MIN_GAP = 0.5, DEPTH = 0.035;
// plinths an artist can place on the floor: width, depth, height in cm
export const PLINTHS = { s: [30, 30, 100], m: [40, 40, 90], l: [60, 60, 70] };
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
// a plinth's width, depth and height in cm: one of the three made sizes, or the artist's own (p.dims)
export const PLINTH_LIMITS = { w: [20, 200], d: [20, 200], h: [20, 150] };
export const plinthDims = p => {
  const d = Array.isArray(p.dims) && p.dims.length === 3 && p.dims.every(v => v > 0) ? p.dims : PLINTHS[p.size] || PLINTHS.m;
  return [clampN(+d[0], ...PLINTH_LIMITS.w), clampN(+d[1], ...PLINTH_LIMITS.d), clampN(+d[2], ...PLINTH_LIMITS.h)];
};
// A freestanding wall (a coulisse) the artist stands in the room, to hang paintings on both its faces: in the list of plinths as
// { id, kind: 'stand', x, z, len (m), rot (degrees, 0 = along the room's width) }. Its height suits paintings and is the room's to set.
export const STAND = { t: 0.24, len: [1.5, 6], step: 0.25, turn: 15 };
export const isStand = p => !!p && p.kind === 'stand';
export const standHeight = R => +Math.min(2.8, Math.max(2.2, (R.h || 3) - 0.5)).toFixed(2);
// the stands a room comes with (the Glass pavilion's picture shows two): only while the artist has set none and has not taken them all away
function defaultStands(R) {
  if (R.kind !== 'glass-pavilion' || R.cells > 1) return [];
  // as in the room's picture: wings across the room on the side away from the glass, the middle left open, so the way in looks
  // down the hall with a wall and its work at each step and the garden beside
  const len = R.w < 12 ? 2.5 : R.w > 20 ? 4 : 3, at = R.w < 12 ? [0.45] : R.w > 20 ? [0.6, 0.4, 0.2] : [0.55, 0.28];
  return at.map((kx, i) => ({ id: 'stand-' + (i + 1), kind: 'stand', x: +(R.w * kx).toFixed(2), z: +(R.d * 0.7).toFixed(2), len, rot: 90 }));
}
export function standsOf(design, R) {
  const list = design.plinths || [];
  const own = list.filter(isStand);
  const src = own.length || list.some(p => p && p.kind === 'no-stands') ? own : defaultStands(R);
  return src.map(p => {
    const len = clampN(+p.len || 3, ...STAND.len), rot = ((+p.rot || 0) % 180 + 180) % 180, r = rot * Math.PI / 180;
    const ex = Math.abs(Math.cos(r)) * len / 2 + 0.6, ez = Math.abs(Math.sin(r)) * len / 2 + 0.6;       // (both ends stay inside the room, with room to walk round)
    return { id: p.id, kind: 'stand', x: +clampN(+p.x || R.w / 2, Math.min(ex, R.w / 2), Math.max(R.w - ex, R.w / 2)).toFixed(3), z: +clampN(+p.z || R.d / 2, Math.min(ez, R.d / 2), Math.max(R.d - ez, R.d / 2)).toFixed(3), len: +len.toFixed(2), rot, h: standHeight(R) };
  });
}
// each face of a stand as a wall a work hangs on (the same shape as the room's walls: origin at the top, u along it, normal out of it)
function standWalls(stands) {
  const out = [];
  for (const s of stands) {
    const r = s.rot * Math.PI / 180, n = [-Math.sin(r), Math.cos(r)];
    for (const [k, sg] of [['a', 1], ['b', -1]]) {
      const N = [n[0] * sg, n[1] * sg], U = [N[1], -N[0]];
      out.push({ name: `${s.id}-${k}`, stand: s.id, h: s.h, len: s.len, blocks: [], normal: [N[0], 0, N[1]], u: [U[0], 0, U[1]],
        origin: [s.x + N[0] * STAND.t / 2 - U[0] * s.len / 2, s.h, s.z + N[1] * STAND.t / 2 - U[1] * s.len / 2] });
    }
  }
  return out;
}

// --- helpers ---------------------------------------------------------------------------------------------
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = s => [...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const lum = hex => { const [r, g, b] = rgb(hex); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
const url = c => new Promise(res => c.toBlob(b => res(URL.createObjectURL(b)), 'image/jpeg', 0.9));
const urlPng = c => new Promise(res => c.toBlob(b => res(URL.createObjectURL(b)), 'image/png'));

// tileable value noise, a few octaves, as grey levels around 128 (n × n pixels, repeating seamlessly)
function noiseCanvas(n, cells, seed, octaves = 3, amp = 1) {
  const r = rng(seed), c = canvas(n, n), ctx = c.getContext('2d'), img = ctx.createImageData(n, n);
  const acc = new Float32Array(n * n);
  let total = 0;
  for (let o = 0, k = cells, a = 1; o < octaves; o++, k *= 2, a *= 0.5) {
    const g = Float32Array.from({ length: k * k }, r);
    for (let y = 0; y < n; y++) {
      const fy = y / n * k, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), y1 = (y0 + 1) % k;
      for (let x = 0; x < n; x++) {
        const fx = x / n * k, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % k;
        const v = (g[y0 * k + x0] * (1 - sx) + g[y0 * k + x1] * sx) * (1 - sy) + (g[y1 * k + x0] * (1 - sx) + g[y1 * k + x1] * sx) * sy;
        acc[y * n + x] += v * a;
      }
    }
    total += a;
  }
  for (let i = 0; i < n * n; i++) { const v = 128 + (acc[i] / total - 0.5) * 255 * amp; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
  ctx.putImageData(img, 0, 0);
  return c;
}
// fine grain: per-pixel noise, tiled
let grainC = null;
function grain() {
  if (grainC) return grainC;
  const n = 256, c = canvas(n, n), ctx = c.getContext('2d'), img = ctx.createImageData(n, n), r = rng(7);
  for (let i = 0; i < n * n; i++) { const v = 128 + (r() - 0.5) * 70; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
  ctx.putImageData(img, 0, 0);
  return (grainC = c);
}
function texture(ctx, w, h, seed, mottle, grainAmt) {
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  const nz = noiseCanvas(256, 6, seed, 4);
  ctx.globalAlpha = mottle; ctx.imageSmoothingQuality = 'high';
  for (let x = 0; x < w; x += h * 1.5) ctx.drawImage(nz, x, 0, h * 1.5, h * 1.5);
  ctx.globalAlpha = grainAmt; ctx.fillStyle = ctx.createPattern(grain(), 'repeat'); ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
function pool(ctx, x, y, rx, ry, alpha, tint = '255,247,232') {
  ctx.save(); ctx.translate(x, y); ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(${tint},${alpha})`); g.addColorStop(0.5, `rgba(${tint},${alpha * 0.8})`); g.addColorStop(0.8, `rgba(${tint},${alpha * 0.3})`); g.addColorStop(1, `rgba(${tint},0)`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
function edgeShade(ctx, x0, y0, x1, y1, w, h, alpha) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, `rgba(0,0,0,${alpha})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), w, h);
}

// --- the size of a work, the right way up --------------------------------------------------------------
// Records mix height × width and width × height: the pair is turned to match the image.
const known = u => import('./texopt.js').then(m => m.sizeKnown(u)).catch(() => null);      // (the server's measured size: no download of the whole original)
const aspectOf = async u => { const k = await known(u); return k ? k[0] / k[1] : aspectLoad(u); };
const aspectLoad = u => new Promise(res => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i.naturalWidth / i.naturalHeight || 1); i.onerror = () => res(null); i.src = u; });
export async function sizeOf(work, src) {
  const a = await aspectOf(src(work.image));
  const pairs = (work.pairs && work.pairs.length ? work.pairs : work.width && work.height ? [[+work.height, +work.width]] : []).filter(p => p[0] > 0 && p[1] > 0);
  if (!pairs.length) { const r = a || 1, long = 90; return { w: r >= 1 ? long : long * r, h: r >= 1 ? long / r : long, aspect: r, guessed: true }; }
  let best = null;
  for (const [p, q] of pairs.slice(0, 1)) for (const [h, w] of [[p, q], [q, p]]) {
    const err = a ? Math.abs((w / h) / a - 1) : (w >= h ? 0 : 1);
    if (!best || err < best.err) best = { w, h, err };
  }
  // the picture keeps its photograph's proportions: the long side as typed in cm, the other from the photo (a size typed for a differently cropped photo,
  //   Nana's Sunflower 60 x 65 for a 0.77 picture, stretched it 20% on every wall it hung on: the baked room, the drawn rooms and the museum, 22.12 note 74)
  if (a && best.err > 0.005) return best.w >= best.h ? { w: best.w, h: best.w / a, aspect: a, typed: [best.w, best.h] } : { w: best.h * a, h: best.h, aspect: a, typed: [best.w, best.h] };
  return { w: best.w, h: best.h, aspect: a || best.w / best.h };
}

// --- the walls, in walking order from the door --------------------------------------------------------
const PART = 0.3;                                   // a partition wall's thickness
function wallsOf(R) {
  const { w: W, d: D, h: H } = R, door = R.door;
  if (R.baked && R.cells > 1) {
    // several rooms in a row (x): the long walls in one piece per room, partitions between, the door at the far end
    const N = R.cells, C = R.cell, bl = R.blocks || {}, span = R.doorSpan || [D / 2 - 0.7, D / 2 + 0.7];
    const src = (bl['wall-x0'] || []).length ? 'wall-z1' : 'wall-x0';        // a wall without windows, for the partitions
    const out = [], seg = (name, file, o) => ({ name, file, blocks: bl[file] || [], ...o });
    for (let k = N - 1; k >= 0; k--) out.push(seg(`wall-z0-c${k}`, 'wall-z0', { origin: [k * C, H, 0], u: [1, 0, 0], normal: [0, 0, 1], len: C }));
    out.push(seg('wall-x0', 'wall-x0', { origin: [0, H, D], u: [0, 0, -1], normal: [1, 0, 0], len: D }));
    for (let k = 0; k < N; k++) out.push(seg(`wall-z1-c${k}`, 'wall-z1', { origin: [(k + 1) * C, H, D], u: [-1, 0, 0], normal: [0, 0, -1], len: C }));
    out.push(seg('wall-x1', 'wall-x1', { origin: [W, H, 0], u: [0, 0, 1], normal: [-1, 0, 0], len: D, ...(R.doorSpan ? { door: R.doorSpan } : {}) }));
    for (let p = 1; p < N; p++) {
      const x = p * C;
      out.push({ name: `part-${p}a`, file: src, flip: true, blocks: [], origin: [x - PART / 2, H, 0], u: [0, 0, 1], normal: [-1, 0, 0], len: D, door: span, partition: p });
      out.push({ name: `part-${p}b`, file: src, blocks: [], origin: [x + PART / 2, H, D], u: [0, 0, -1], normal: [1, 0, 0], len: D, door: [D - span[1], D - span[0]], partition: p, bare: true });
    }
    return out;
  }
  if (R.baked) return [
    { name: 'wall-z0', origin: [0, H, 0], u: [1, 0, 0], normal: [0, 0, 1], len: W },
    { name: 'wall-x0', origin: [0, H, D], u: [0, 0, -1], normal: [1, 0, 0], len: D },
    { name: 'wall-z1', origin: [W, H, D], u: [-1, 0, 0], normal: [0, 0, -1], len: W },
    { name: 'wall-x1', origin: [W, H, 0], u: [0, 0, 1], normal: [-1, 0, 0], len: D, ...(R.doorSpan ? { door: R.doorSpan } : {}) },
  ];
  return [
    { name: 'wall-z0', origin: [0, H, 0], u: [1, 0, 0], normal: [0, 0, 1], len: W },
    { name: 'wall-x0', origin: [0, H, D], u: [0, 0, -1], normal: [1, 0, 0], len: D },
    { name: 'wall-z1', origin: [W, H, D], u: [-1, 0, 0], normal: [0, 0, -1], len: W },
    { name: 'wall-x1', origin: [W, H, 0], u: [0, 0, 1], normal: [-1, 0, 0], len: D, door: [D / 2 - door / 2, D / 2 + door / 2] },
  ];
}
// the stretches of wall a work may hang on, in walking order (a = metres along the wall's u; the walk runs
// from high a to low a on every wall)
function stretches(walls, R = {}) {
  const out = [];
  if (R.baked) {
    // the free stretches of each wall, between its windows, glass and door, each walked from high a to low a
    for (const wl of walls) {
      if (wl.stand) { if (wl.len - 0.7 >= 0.6) out.push({ wall: wl, from: wl.len - 0.35, to: 0.35 }); continue; }
      const cut = [...(wl.blocks || R.blocks[wl.name] || []), ...(wl.door ? [wl.door] : [])].map(([a, b]) => [a - 0.4, b + 0.4]).sort((p, q) => q[0] - p[0]);
      let hi = wl.len - MARGIN;
      for (const [a, b] of cut) { if (hi - Math.max(b, MARGIN) >= 0.6) out.push({ wall: wl, from: hi, to: Math.max(b, MARGIN), ...(wl.door ? { last: true } : {}) }); hi = Math.min(hi, a); }
      if (hi - MARGIN >= 0.6) out.push({ wall: wl, from: hi, to: MARGIN, ...(wl.door ? { last: true } : {}) });
    }
    return out;
  }
  for (const wl of walls) {
    if (wl.door) {
      out.push({ wall: wl, from: wl.door[0] - 0.5, to: MARGIN, last: true });
    } else if (wl.stand) { if (wl.len - 0.7 >= 0.6) out.push({ wall: wl, from: wl.len - 0.35, to: 0.35 }); }
    else out.push({ wall: wl, from: wl.len - MARGIN, to: MARGIN });
  }
  return out;
}

// hang the works: in order, filling each stretch while the works and their gaps fit, then spacing each
// stretch's works evenly. Returns placements and the works that didn't fit.
export function hang(design, sized) {
  const R = { ...ROOMS[design.room] }, stands = standsOf(design, R), walls = [...wallsOf(R), ...standWalls(stands)], H = R.h;
  const centre = Math.min(Math.max(+(design.centre || 145) / 100, 1.3), 1.7);
  const order = sized.map((s, i) => ({ ...s, i }));
  // works on the door wall only if the other walls are full
  const runs = stretches(walls, R).map(s => ({ ...s, items: [] }));
  let r = 0;
  const gap = design._tight ? MIN_GAP : GAP;
  const fits = (run, extra) => run.items.reduce((t, x) => t + x.w / 100, 0) + extra + gap * Math.max(0, run.items.length) <= (run.from - run.to);
  // a work the artist has placed (design.placements) stays exactly where it was put; the rest are hung round it
  const manual = order.filter(x => x.at && walls.some(w => w.name === x.at.wall));
  const rest = order.filter(x => !manual.includes(x));
  const pinned = rest.filter(x => x.wall), free = rest.filter(x => !x.wall);
  for (const p of pinned) { const run = runs.find(s => s.wall.name === p.wall); if (run) run.items.push(p); else free.push(p); }
  const left = [];
  for (const it of free) {
    while (r < runs.length && !fits(runs[r], it.w / 100)) r++;
    if (r >= runs.length) { left.push(it); continue; }
    runs[r].items.push(it);
  }
  // too many: try again with tighter gaps before giving up on any
  if (left.length && !design._tight) return hang({ ...design, _tight: true }, sized);
  const placed = [];
  for (const run of runs) {
    if (!run.items.length) continue;
    run.items.sort((a, b) => a.i - b.i);
    const total = run.items.reduce((t, x) => t + x.w / 100, 0), span = run.from - run.to;
    const g = (span - total) / (run.items.length + 1);
    let a = run.from - g;
    for (const it of run.items) {
      const wm = it.w / 100, hm = it.h / 100;
      const WH = run.wall.h || H, y = Math.min(Math.max(Math.min(centre, WH / 2 + 0.2), hm / 2 + 0.5), Math.max(WH - hm / 2 - 0.2, WH / 2));
      placed.push({ ...it, wall: run.wall, a: a - wm / 2, y });
      a -= wm + g;
    }
  }
  for (const it of manual) {
    const wl = walls.find(w => w.name === it.at.wall), wm = it.w / 100, hm = it.h / 100;
    placed.push({ ...it, wall: wl, a: clampN(it.at.a, Math.min(wm / 2, wl.len / 2), Math.max(wl.len - wm / 2, wl.len / 2)), y: clampN(it.at.y, hm / 2 + 0.1, Math.max(hm / 2 + 0.1, (wl.h || H) - hm / 2 - 0.1)) });
  }
  placed.sort((p, q) => p.i - q.i);
  return { R, walls, placed, left, stands };
}

// where no work may hang on each wall (windows, glass, the door), with a margin, as [from, to] along the wall
export function blocksOf(roomSlug) {
  const R = ROOMS[roomSlug], out = {};
  if (!R || !R.baked) return out;
  for (const wl of wallsOf(R)) out[wl.name] = [...(wl.blocks || R.blocks[wl.name] || []), ...(wl.door ? [wl.door] : [])].map(([a, b]) => [a - 0.3, b + 0.3]);
  return out;
}

// --- drawing the room -----------------------------------------------------------------------------------
function drawBakedWall(R, wl, works, img, editing) {
  const cap = wl.partition ? Math.min(1, 2304 / img.naturalWidth) : 1;           // (partitions at a little less: there are up to four)
  const c = canvas(img.naturalWidth * cap, img.naturalHeight * cap), ctx = c.getContext('2d'), k = c.width / wl.len;
  if (wl.flip) { ctx.translate(c.width, 0); ctx.scale(-1, 1); }
  ctx.drawImage(img, 0, 0, c.width, c.height);
  if (wl.flip) ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (R.light === 'daylight' || editing) return c;   // daylight is already on the wall: nothing aims at a work (and while hanging, the pools wait)
  ctx.globalCompositeOperation = 'lighter';
  for (const p of works) {
    const wm = p.w / 100, hm = p.h / 100, x = p.a * k, y = (R.h - p.y) * k;
    if (R.light === 'narrow') pool(ctx, x, y - 0.05 * k, (wm / 2 + 0.35) * k, (hm / 2 + 0.35) * k, 0.2, '255,236,205');
    else { pool(ctx, x, y - 0.1 * k, (wm / 2 + 0.6) * k, (hm / 2 + 0.62) * k, 0.1); pool(ctx, x, y - (hm / 2 + 0.55) * k, (wm / 2 + 0.2) * k, 0.9 * k, 0.03); }
  }
  ctx.globalCompositeOperation = 'source-over';
  return c;
}

// a freestanding wall's face: smooth white paint (charcoal in a dark room), a little brighter towards the top, in shade at its foot,
// and a soft pool of light on each work
function drawStandFace(R, wl, works, editing) {
  const ppm = 96, c = canvas(wl.len * ppm, wl.h * ppm), ctx = c.getContext('2d'), dark = R.light === 'narrow' || R.kind === 'black-box';
  ctx.fillStyle = dark ? '#2e2e31' : '#efede8'; ctx.fillRect(0, 0, c.width, c.height);
  const g = ctx.createLinearGradient(0, 0, 0, c.height);
  g.addColorStop(0, dark ? 'rgba(255,255,255,.03)' : 'rgba(255,255,255,.35)'); g.addColorStop(0.55, 'rgba(255,255,255,0)'); g.addColorStop(0.9, 'rgba(0,0,0,.03)'); g.addColorStop(1, 'rgba(0,0,0,.12)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, c.width, c.height);
  if (!editing) {
    ctx.globalCompositeOperation = 'lighter';
    for (const p of works) { const wm = p.w / 100, hm = p.h / 100; pool(ctx, p.a * ppm, (wl.h - p.y) * ppm - 0.1 * ppm, (wm / 2 + 0.6) * ppm, (hm / 2 + 0.62) * ppm, dark ? 0.2 : 0.07, dark ? '255,236,205' : undefined); }
    ctx.globalCompositeOperation = 'source-over';
  }
  return c;
}

function drawWall(R, wl, works, paint, seed) {
  const H = R.h, ppm = Math.min(220, 4096 / wl.len), cw = wl.len * ppm, ch = H * ppm;
  const c = canvas(cw, ch), ctx = c.getContext('2d');
  ctx.fillStyle = paint; ctx.fillRect(0, 0, c.width, c.height);
  texture(ctx, c.width, c.height, seed, lum(paint) > 0.5 ? 0.05 : 0.09, 0.035);
  // the light: ambient, then the fixtures' pools, then the corners and the wall's foot in shade
  const L = canvas(c.width / 2, c.height / 2), l = L.getContext('2d'), k = ppm / 2;
  const dark = lum(paint) < 0.3;
  const amb = R.light === 'narrow' ? 0.62 : R.light === 'daylight' ? 0.86 : 0.83;
  l.fillStyle = `rgb(${amb * 255},${amb * 254},${amb * 250})`; l.fillRect(0, 0, L.width, L.height);
  if (R.light === 'daylight') {
    // light from the skylights: the top of the wall a little brighter, softly falling to the floor
    const g = l.createLinearGradient(0, 0, 0, L.height); g.addColorStop(0, 'rgba(255,253,248,.55)'); g.addColorStop(0.5, 'rgba(255,253,248,.12)'); g.addColorStop(1, 'rgba(255,253,248,0)');
    l.fillStyle = g; l.fillRect(0, 0, L.width, L.height);
  }
  l.globalCompositeOperation = 'lighter';
  for (const p of works) {
    const wm = p.w / 100, hm = p.h / 100, x = p.a * k, y = (H - p.y) * k;
    if (R.light === 'spots') {
      // a spot from the track: a pool a little wider than the work, brightest just above its middle,
      // and the beam's faint upper edge rising on the wall
      pool(l, x, y - 0.1 * k, (wm / 2 + 0.6) * k, (hm / 2 + 0.62) * k, 0.17);
      pool(l, x, y - (hm / 2 + 0.55) * k, (wm / 2 + 0.2) * k, 0.9 * k, 0.05);
    } else if (R.light === 'narrow') {
      pool(l, x, y - 0.05 * k, (wm / 2 + 0.3) * k, (hm / 2 + 0.3) * k, dark ? 0.5 : 0.34, '255,240,215');
    } else {
      pool(l, x, y, (wm / 2 + 1.1) * k, (hm / 2 + 1.0) * k, 0.1);
    }
  }
  l.globalCompositeOperation = 'source-over';
  const s = k;
  edgeShade(l, 0, 0, 0.45 * s, 0, 0.45 * s, L.height, 0.2);
  edgeShade(l, L.width, 0, L.width - 0.45 * s, 0, 0.45 * s, L.height, 0.2);
  edgeShade(l, 0, 0, 0, 0.3 * s, L.width, 0.3 * s, R.light === 'daylight' ? 0.05 : 0.14);
  edgeShade(l, 0, L.height, 0, L.height - 0.18 * s, L.width, 0.18 * s, 0.24);
  ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(L, 0, 0, c.width, c.height); ctx.restore();
  // a shadow gap where the wall meets the floor
  ctx.fillStyle = 'rgba(20,18,16,.55)'; ctx.fillRect(0, c.height - 0.012 * ppm, c.width, 0.012 * ppm);
  return c;
}

function drawFloorTile(kind, seed) {
  const n = 1024, c = canvas(n, n), ctx = c.getContext('2d'), r = rng(seed);
  if (kind === 'oak') {
    // planks 18 cm wide running down the room's length, 1.8 or 2.4 m long, ends staggered; the tile is 2.16 m
    const pw = n / 12, ppm = n / 2.16;
    for (let i = 0; i < 12; i++) {
      // a row of planks exactly one tile long, starting anywhere and wrapping round (the tile repeats)
      const lens = []; let t = 0;
      while (t < n) { const L = (r() < 0.5 ? 1.8 : 2.4) * ppm; lens.push(L); t += L; }
      lens[lens.length - 1] -= t - n;
      if (lens.length > 1 && lens[lens.length - 1] < 0.6 * ppm) lens[lens.length - 2] += lens.pop();
      let x0 = r() * n;
      for (const len of lens) {
        const tone = 0.86 + r() * 0.2, base = [176 * tone, 134 * tone, 92 * tone], streaks = Array.from({ length: 26 }, () => [r(), 0.04 + r() * 0.08, r() < 0.5, 0.6 + r() * 1.6, 60 + r() * 40]);
        for (const dx of [0, -n]) {
          const x = x0 + dx;
          if (x >= n || x + len <= 0) continue;
          ctx.fillStyle = `rgb(${base.join(',')})`; ctx.fillRect(x, i * pw, len, pw);
          for (const [fy, a, darkS, lw, per] of streaks) {
            const y = i * pw + fy * pw;
            ctx.strokeStyle = darkS ? `rgba(90,58,30,${a})` : `rgba(230,200,160,${a})`; ctx.lineWidth = lw;
            ctx.beginPath(); ctx.moveTo(x, y);
            for (let q = 0; q <= len; q += 40) ctx.lineTo(x + q, y + Math.sin((x0 + q) / per) * 1.6);
            ctx.stroke();
          }
          ctx.fillStyle = 'rgba(40,26,14,.55)'; ctx.fillRect(x, i * pw, 1.5, pw);
        }
        x0 = (x0 + len) % n;
      }
      ctx.fillStyle = 'rgba(40,26,14,.5)'; ctx.fillRect(0, i * pw, n, 1.5);
    }
    texture(ctx, n, n, seed + 1, 0.06, 0.04);
    return { c, tile: 2.16 };
  }
  if (kind === 'stone') {
    ctx.fillStyle = '#3a3836'; ctx.fillRect(0, 0, n, n);
    ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.35; ctx.drawImage(noiseCanvas(n, 5, seed, 5), 0, 0); ctx.restore();
    for (let i = 0; i < 2600; i++) { ctx.fillStyle = r() < 0.5 ? 'rgba(200,196,190,.18)' : 'rgba(10,10,10,.25)'; const s = 0.6 + r() * 1.8; ctx.fillRect(r() * n, r() * n, s, s); }
    // slabs of 1.2 m: the tile is 2.4 m, two slabs each way
    ctx.fillStyle = 'rgba(0,0,0,.45)'; for (const p of [0, n / 2]) { ctx.fillRect(p, 0, 2, n); ctx.fillRect(0, p, n, 2); }
    return { c, tile: 2.4 };
  }
  // polished concrete
  ctx.fillStyle = '#b7b3ac'; ctx.fillRect(0, 0, n, n);
  // a calm, even slab: broad soft clouding, a finer mottle, and the sand in it
  ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.16; ctx.drawImage(noiseCanvas(n, 3, seed, 3), 0, 0);
  ctx.globalAlpha = 0.1; ctx.drawImage(noiseCanvas(n, 32, seed + 3, 2), 0, 0); ctx.restore();
  for (let i = 0; i < 1400; i++) { ctx.fillStyle = r() < 0.6 ? 'rgba(90,86,80,.18)' : 'rgba(240,238,232,.16)'; const s = 0.5 + r() * 1.4; ctx.beginPath(); ctx.arc(r() * n, r() * n, s, 0, 7); ctx.fill(); }
  // a saw-cut joint every 3.2 m (the tile's edge)
  ctx.fillStyle = 'rgba(70,66,60,.35)'; ctx.fillRect(0, 0, n, 1.5); ctx.fillRect(0, 0, 1.5, n);
  return { c, tile: 3.2 };
}

function drawFloorLight(R, placed) {
  const ppm = 48, c = canvas(R.w * ppm, R.d * ppm), l = c.getContext('2d');
  const amb = R.light === 'narrow' ? 0.5 : R.light === 'daylight' ? 0.74 : 0.66;
  l.fillStyle = `rgb(${amb * 255},${amb * 255},${amb * 255})`; l.fillRect(0, 0, c.width, c.height);
  l.globalCompositeOperation = 'lighter';
  if (R.light === 'daylight') for (let x = 1.5; x < R.w - 1; x += 3) pool(l, x * ppm, R.d / 2 * ppm, 1.6 * ppm, (R.d / 2) * ppm, 0.16, '255,255,255');
  // the light from each work's fixture lands on the floor in front of it
  for (const p of placed) {
    const [ox, , oz] = p.wall.origin, [ux, , uz] = p.wall.u, [nx, , nz] = p.wall.normal;
    const x = ox + ux * p.a + nx * 0.5, z = oz + uz * p.a + nz * 0.5;
    const r = R.light === 'narrow' ? 0.6 : 1.0;
    pool(l, x * ppm, z * ppm, (p.w / 200 + r) * ppm * (Math.abs(ux) || 0.6), (p.w / 200 + r) * ppm * (Math.abs(uz) || 0.6), R.light === 'narrow' ? 0.22 : 0.1, '255,250,240');
  }
  l.globalCompositeOperation = 'source-over';
  // darker along the walls
  const s = ppm;
  edgeShade(l, 0, 0, 0.5 * s, 0, 0.5 * s, c.height, 0.22); edgeShade(l, c.width, 0, c.width - 0.5 * s, 0, 0.5 * s, c.height, 0.22);
  edgeShade(l, 0, 0, 0, 0.5 * s, c.width, 0.5 * s, 0.22); edgeShade(l, 0, c.height, 0, c.height - 0.5 * s, c.width, 0.5 * s, 0.22);
  return c;
}

function drawCeiling(R, placed, paint) {
  const ppm = 90, c = canvas(R.w * ppm, R.d * ppm), ctx = c.getContext('2d');
  // the ceiling is lit only by what the room throws back: darker than the walls
  const base = R.ceiling === 'dark' ? '#262527' : R.ceiling === 'skylight' ? '#d6d2ca' : '#cfccc6';
  ctx.fillStyle = base; ctx.fillRect(0, 0, c.width, c.height);
  texture(ctx, c.width, c.height, 11, 0.05, 0.03);
  // (the image's top is the ceiling's z = d edge; x runs left to right)
  const X = x => x * ppm, Z = z => (R.d - z) * ppm;
  if (R.ceiling === 'skylight') {
    for (let x = 1.5; x < R.w - 1; x += 3) {
      const x0 = X(x - 1.1), w = 2.2 * ppm, z0 = Z(R.d / 2 + 1.4), h = 2.8 * ppm;
      ctx.fillStyle = '#9d988f'; ctx.fillRect(x0 - 8, z0 - 8, w + 16, h + 16);
      const g = ctx.createLinearGradient(0, z0, 0, z0 + h); g.addColorStop(0, '#f6f7f6'); g.addColorStop(0.5, '#fdfdfb'); g.addColorStop(1, '#f2f3f2');
      ctx.fillStyle = g; ctx.fillRect(x0, z0, w, h);
      ctx.fillStyle = 'rgba(120,116,108,.6)'; for (let i = 1; i < 4; i++) ctx.fillRect(x0, z0 + h * i / 4 - 1.5, w, 3); ctx.fillRect(x0 + w / 2 - 1.5, z0, 3, h);
    }
    return c;
  }
  // track lights: a rail 1.2 m in from the walls all round, a can on it aimed at each work
  const inset = Math.min(1.2, R.d / 4);
  if (R.ceiling === 'track') {
    ctx.strokeStyle = '#2a2826'; ctx.lineWidth = 0.035 * ppm;
    ctx.strokeRect(X(inset), Z(R.d - inset), X(R.w - 2 * inset), (R.d - 2 * inset) * ppm);
  }
  for (const p of placed) {
    const [ox, , oz] = p.wall.origin, [ux, , uz] = p.wall.u, [nx, , nz] = p.wall.normal;
    const x = ox + ux * p.a + nx * inset, z = oz + uz * p.a + nz * inset;
    ctx.fillStyle = R.ceiling === 'dark' ? '#111' : '#2a2826';
    ctx.beginPath(); ctx.ellipse(X(x), Z(z), 0.07 * ppm, 0.07 * ppm, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,250,235,.85)'; ctx.beginPath(); ctx.arc(X(x) + nx * 0.03 * ppm, Z(z) - nz * 0.03 * ppm, 0.03 * ppm, 0, 7); ctx.fill();
  }
  return c;
}

function drawWorkLight(R) {
  const n = 64, c = canvas(n, n), l = c.getContext('2d');
  // the fixture's pool across the canvas: brightest a little above its middle
  const top = R.light === 'narrow' ? 1.0 : R.light === 'daylight' ? 0.97 : 1.0, edge = R.light === 'narrow' ? 0.74 : R.light === 'daylight' ? 0.92 : 0.86;
  const g = l.createRadialGradient(n / 2, n * 0.35, 0, n / 2, n * 0.35, n * 0.95);
  g.addColorStop(0, `rgb(${top * 255},${top * 252},${top * 246})`); g.addColorStop(1, `rgb(${edge * 255},${edge * 251},${edge * 244})`);
  l.fillStyle = g; l.fillRect(0, 0, n, n);
  return c;
}

// --- the room, ready for the viewer ----------------------------------------------------------------------
// design: { title, room, paint, centre (cm), works: [{ title, image, pairs | width/height, wall? }] }
// Returns { spec, left (works that didn't fit), revoke() }.
// a sculpture or vessel stands on a plinth, whatever the artist filed it as (kind object, category Sculpture, a deep piece, or a
// medium that is clay, bronze, stone...); a painting, drawing or print never does
const FLAT = /oil|acrylic|canvas|paint|gouache|tempera|watercolou?r|pastel|print|drawing|ink|photograph|collage|etching|lithograph|שמן|אקריליק|על בד|גואש|טמפרה|צבעי מים|פסטל|הדפס|רישום|דיו|צילום|קולאז|תחריט|ליתוגרפ/i;
export const isObject = w => w.kind === 'object' || /sculpt|object|ceramic|installation/i.test(w.category || '') || (+w.depth > 0 && !FLAT.test(w.medium || ''))
  || (!w.category && !FLAT.test(w.medium || '') && /ceramic|clay|porcelain|bronze|sculpt|marble|plaster|terracotta|stoneware|קרמיקה|חימר|חרס|פורצלן|ברונזה|פיסול|שיש|גבס|טרקוטה/i.test(w.medium || ''));
// The exhibition's own words on a wall, set as gallery wall text is (IBM Plex Sans, ragged, about 50 characters a line, dark on a matte
// pale panel). The wall text is the artist's to place, like a work: its placement, under WALL_TEXT, also holds its look (w in metres,
// font, ink, bg, or bg 'none' for the letters straight on the wall). A show whose artist never placed it keeps the old way: the first
// free wall, 2.3 m wide.
export const WALL_TEXT = 'wall-text';
export const TEXT_FONTS = { sans: ['Sans', '"IBM Plex Sans"', '"IBM Plex Sans Hebrew"'], serif: ['Serif', '"Fraunces"', '"IBM Plex Sans Hebrew"'], hand: ['Hand', '"Waiting for the Sunrise"', '"IBM Plex Sans Hebrew"'], mono: ['Mono', '"IBM Plex Mono"', '"IBM Plex Sans Hebrew"'] };
export async function wallTextImage(design, lab = {}, under) {
  const words = Array.isArray(design.text) ? design.text.join('\n\n') : String(design.text || '');
  const he = /[\u0590-\u05ff]/.test(`${design.title}${words}${design.by || ''}`), F = TEXT_FONTS[lab.font] || TEXT_FONTS.sans, hand = lab.font === 'hand';
  const fam = (he ? [F[2], F[1]] : [F[1], F[2]]).join(',') + (lab.font === 'serif' ? ',serif' : ',sans-serif');
  const tw = hand ? 400 : 300, tf = hand ? 70 : 58, bf = hand ? 33 : 27, LH = hand ? 44 : 39;
  try { await Promise.all([`${tw} ${tf}px ${fam}`, `400 ${bf}px ${fam}`, '500 17px "IBM Plex Mono"'].map(f => document.fonts.load(f, he ? 'אבג' : 'Abc'))); } catch { /* the page's own fonts */ }
  const W = 920, Hmax = 1400, pad = 56, c = canvas(W, Hmax), x = c.getContext('2d'), maxW = W - 2 * pad;
  const ink = lab.ink || '#1e1c18', bg = lab.bg === 'none' ? (under || null) : (lab.bg || '#f6f5f1');
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, W, Hmax); }
  x.direction = he ? 'rtl' : 'ltr'; x.textAlign = he ? 'right' : 'left'; x.textBaseline = 'alphabetic';
  const X = he ? W - pad : pad;
  const wrap = (txt, font) => { x.font = font; const out = []; let line = ''; for (const wd of String(txt).split(/\s+/).filter(Boolean)) { const t = line ? line + ' ' + wd : wd; if (x.measureText(t).width > maxW && line) { out.push(line); line = wd; } else line = t; } if (line) out.push(line); return out; };
  let y = pad + 12;
  x.fillStyle = ink; x.globalAlpha = 0.6; x.font = '500 17px "IBM Plex Mono",monospace'; x.fillText(`MY OPEN STUDIO${design.by ? '  ·  ' + String(design.by).toUpperCase() : ''}`, X, y);
  x.globalAlpha = 1; y += 20;
  const tl = wrap(String(design.title || 'MY OPEN STUDIO').slice(0, 80), `${tw} ${tf}px ${fam}`).slice(0, 2); y += tf - 2; tl.forEach((ln, i) => { x.font = `${tw} ${tf}px ${fam}`; x.fillText(ln, X, y + i * (tf + 6)); }); y += (tl.length - 1) * (tf + 6) + 26;
  x.globalAlpha = 0.3; x.fillRect(he ? W - pad - 84 : pad, y, 84, 2); x.globalAlpha = 0.88; y += 40;
  outer: for (const para of words.split(/\n+/).map(t => t.trim()).filter(Boolean)) {
    for (const ln of wrap(para, `400 ${bf}px ${fam}`)) { if (y > Hmax - pad + 6) { x.fillText('…', X, y); break outer; } x.font = `400 ${bf}px ${fam}`; x.fillText(ln, X, y); y += LH; }
    y += 14;
  }
  x.globalAlpha = 1;
  const hh = Math.min(Hmax, Math.max(300, Math.round(y + pad - 28))), c2 = canvas(W, hh); c2.getContext('2d').drawImage(c, 0, 0, W, hh, 0, 0, W, hh);       // (as tall as its words)
  const wm = Math.min(4, Math.max(0.4, +lab.w || 1.5));
  return { canvas: c2, wm, hm: wm * hh / W };
}
// the panel on a wall, its middle at a (along the wall) and y (high): a plain surface or, with no ground, the letters alone
async function textSurface(t, wl, a, y, clear, keep) {
  const N = wl.normal, off = 0.014, a0 = a - t.wm / 2;
  return { name: 'intro', kind: 'wall', ...(clear ? { glass: true } : {}), texture: await keep(t.canvas, clear), origin: [wl.origin[0] + wl.u[0] * a0 + N[0] * off, y + t.hm / 2, wl.origin[2] + wl.u[2] * a0 + N[2] * off], u: wl.u, v: [0, -1, 0], size: [t.wm, t.hm], normal: N, openings: [] };
}
async function introSurface(design, walls, placed, keep, R) {
  if (design.editing || !design.title) return null;
  const t = await wallTextImage(design, { w: 2.3 }), PW = t.wm;
  // where: the first wall that has room for it beside the works (the left wall first, where a visitor comes in)
  let pick = null;
  for (const name of ['wall-x0', 'wall-z0', 'wall-x1', 'wall-z1']) {
    const wl = walls.find(w => w.name === name && !w.stand && (w.len || 0) >= PW + 1.1); if (!wl) continue;
    const used = placed.filter(q => q.wall === wl).map(q => [q.a - q.w / 200 - 0.35, q.a + q.w / 200 + 0.35]);
    for (let a0 = 0.6; a0 + PW <= wl.len - 0.5; a0 += 0.2) if (!used.some(([s0, e0]) => a0 < e0 && a0 + PW > s0)) { pick = { wl, a0 }; break; }
    if (pick) break;
  }
  if (!pick) return null;
  const top = Math.min(2.55, (R.h || 3.2) - 0.5);
  return textSurface(t, pick.wl, pick.a0 + PW / 2, top - t.hm / 2, false, keep);
}
export async function buildRoom(design, src) {
  const pl = design.placements || {}, lab = pl[WALL_TEXT] || {};
  const wallWorks = design.works.filter(w => !isObject(w) && w.id !== WALL_TEXT), objects = design.works.filter(isObject);
  const sized = await Promise.all(wallWorks.map(async w => ({ work: w, ...(await sizeOf(w, src)), wall: w.wall, at: w.id ? pl[w.id] : null })));
  // the wall text, where the artist placed it (or, in the editor, wherever it goes first): hung like a work, drawn as a panel
  const textOn = design.editing ? design.works.some(w => w.id === WALL_TEXT) : !!(lab.wall && !lab.off);
  const paint0 = (PAINTS[design.paint] || PAINTS[ROOMS[design.room].paint])[1];
  const tImg = textOn ? await wallTextImage(design, lab) : null;
  if (tImg) sized.push({ work: { id: WALL_TEXT, title: T('Wall text'), kind: 'wall-text' }, w: tImg.wm * 100, h: tImg.hm * 100, aspect: tImg.wm / tImg.hm, at: lab.wall ? lab : null });
  const { R, walls, placed, left, stands } = hang(design, sized);
  const tAt = placed.findIndex(p => p.work.id === WALL_TEXT), tPlace = tAt >= 0 ? placed[tAt] : null;
  if (tPlace && !design.editing) placed.splice(tAt, 1);
  // plinths: those the artist set, and one in the middle of the room for each object not yet on one
  const plinths = (design.plinths || []).filter(p => !p.kind && (PLINTHS[p.size] || p.dims)).map(p => ({ ...p }));
  const free = objects.filter(o => !plinths.some(p => p.work === o.id));
  free.forEach((o, i) => plinths.push({ id: 'p-' + (o.id || i), x: R.w * (i + 1) / (free.length + 1), z: R.d / 2, size: 'm', work: o.id }));
  // a 3D work stands as its artist placed it (on a plinth of their size and colour, or on the floor), else on a plinth that suits its size;
  // the plinth the artist set in the hang editor keeps its own size and colour. Only for the room's drawing: the saved plinths stay as they are.
  const look = new Map();
  for (const p of plinths) {
    const o = p.work && objects.find(q => q.id === p.work); if (!o || !(o.model || o.placement)) continue;
    const pc = placementOf(o);
    if (pc.on === 'floor') look.set(p.id, { floor: true, dims: [clampN(+o.width || 40, PLINTH_LIMITS.w[0], PLINTH_LIMITS.w[1]), clampN(+o.depth || +o.width || 40, PLINTH_LIMITS.d[0], PLINTH_LIMITS.d[1]), PLINTH_LIMITS.h[0]] });
    else look.set(p.id, { dims: p.dims || (p.size && PLINTHS[p.size] && p.size !== 'm' ? null : [pc.w, pc.d, pc.h]), colour: p.colour || pc.color });
  }
  const dimsOf = p => { const l = look.get(p.id); return plinthDims(l && l.dims ? { dims: l.dims } : p); };
  for (const p of plinths) { const [pw, pd] = dimsOf(p); p.x = clampN(p.x, pw / 200 + 0.4, Math.max(pw / 200 + 0.4, R.w - pw / 200 - 0.4)); p.z = clampN(p.z, pd / 200 + 0.4, Math.max(pd / 200 + 0.4, R.d - pd / 200 - 0.4)); }
  const objSized = await Promise.all(objects.map(async o => ({ o, ...(await sizeOf(o, src)) })));
  const paint = (PAINTS[design.paint] || PAINTS[ROOMS[design.room].paint])[1];
  const seed = hash(design.title + design.room);
  const urls = [];
  const keep = async (c, png) => { const u = await (png ? urlPng(c) : url(c)); urls.push(u); return u; };
  const surfaces = [];
  for (const wl of walls) {
    const on = placed.filter(p => p.wall === wl && p.work.id !== WALL_TEXT);
    if (wl.stand) {     // a freestanding wall's face: white paint, lit like the room, drawn here
      surfaces.push({ name: wl.name, kind: 'wall', stand: wl.stand, texture: await keep(drawStandFace(R, wl, on, !!design.editing)),
        origin: wl.origin, u: wl.u, v: [0, -1, 0], size: [wl.len, wl.h], normal: wl.normal, openings: [] });
      continue;
    }
    const file = R.baked + (wl.file || wl.name) + '.jpg';
    const plain = R.baked && !wl.flip && !wl.partition && (!on.length || R.light === 'daylight' || design.editing);   // (nothing to add to the photograph)
    const img = R.baked && !plain ? await loadImg(file).catch(() => null) : null;
    surfaces.push({
      name: wl.name, kind: 'wall', texture: plain ? file : await keep(img ? drawBakedWall(R, wl, on, img, design.editing) : drawWall(R, wl, on, paint, seed + surfaces.length)),
      origin: wl.origin, u: wl.u, v: [0, -1, 0], size: [wl.len, R.h], normal: wl.normal,
      openings: wl.door ? [{ from: wl.door[0], to: wl.door[1], height: R.doorHeight || Math.min(2.6, R.h - 0.6), arch: false, depth: PART, ...(wl.partition ? { through: true, bare: !!wl.bare } : {}) }] : [],
    });
  }
  if (R.baked) {
    // the floor and the ceiling as photographed (the floor whole, not a repeating tile)
    surfaces.push({ name: 'floor', kind: 'floor', texture: R.baked + 'floor.jpg', tileXY: [R.w, R.d], origin: [0, 0, 0], u: [1, 0, 0], v: [0, 0, 1], size: [R.w, R.d], normal: [0, 1, 0], openings: [], ...(R.cells > 1 ? { repeat: [R.cells, 1] } : {}) });
    surfaces.push({ name: 'ceiling', kind: 'ceiling', texture: R.baked + 'ceiling.jpg', origin: [0, R.h, R.d], u: [1, 0, 0], v: [0, 0, -1], size: [R.w, R.d], normal: [0, -1, 0], openings: [], ...(R.cells > 1 ? { repeat: [R.cells, 1] } : {}) });
  } else {
    const tile = drawFloorTile(R.floor, seed);
    surfaces.push({
      name: 'floor', kind: 'floor', texture: await keep(tile.c), tile: tile.tile, light: await keep(drawFloorLight(R, placed), true),
      lightScale: R.light === 'narrow' ? 1.25 : 1.3, origin: [0, 0, 0], u: [1, 0, 0], v: [0, 0, 1], size: [R.w, R.d], normal: [0, 1, 0], openings: [],
    });
    surfaces.push({ name: 'ceiling', kind: 'ceiling', texture: await keep(drawCeiling(R, placed, paint)), origin: [0, R.h, R.d], u: [1, 0, 0], v: [0, 0, -1], size: [R.w, R.d], normal: [0, -1, 0], openings: [] });
  }
  { const it = tPlace ? (design.editing ? null : await textSurface(tImg, tPlace.wall, tPlace.a, tPlace.y, lab.bg === 'none', keep)) : lab.off ? null : await introSurface(design, walls, placed, keep, R); if (it) surfaces.push(it); }
  const plaster = canvas(512, 512), pc = plaster.getContext('2d');
  pc.fillStyle = paint; pc.fillRect(0, 0, 512, 512); texture(pc, 512, 512, seed + 9, 0.05, 0.03);
  pc.fillStyle = 'rgba(0,0,0,.12)'; pc.fillRect(0, 0, 512, 512);
  const workLight = await keep(drawWorkLight(R), true);
  const textUrl = tImg && design.editing ? await keep(tImg.canvas, true) : null;
  const works = placed.map(p => {
    const flat = p.work.id === WALL_TEXT, [ox, , oz] = p.wall.origin, [ux, , uz] = p.wall.u, N = p.wall.normal, off = flat ? 0.006 : DEPTH + 0.004;
    return {
      id: p.work.id, work: p.work.title, image: p.work.id === WALL_TEXT ? textUrl : p.work.image, imageSmall: p.work.imageSmall, size: [p.w, p.h], measured: [p.w, p.h],
      centre: [ox + ux * p.a + N[0] * off, p.y, oz + uz * p.a + N[2] * off], axes: [p.wall.u, [0, 1, 0], N], depth: flat ? 0.002 : DEPTH, ...(flat ? { flat: true } : {}),
      light: workLight, lightScale: 1, ...(p.guessed ? { guessed: true } : {}), ...(flat ? {} : frameOf(p.work)),
    };
  });
  const floorReflect = R.floorReflect || (R.floor === 'oak' ? [0.03, 0.12] : R.floor === 'stone' ? [0.08, 0.34] : [0.06, 0.26]);
  const spec = {
    ...(R.kind === 'apartment' ? { furniture: { kind: 'apartment', w: R.cell || R.w, d: R.d } } : {}),
    plinthRoom: { h: R.h, dark: R.kind === 'black-box' || R.light === 'narrow' },
    version: 2, title: design.title, source: T('{name}, a virtual room', { name: ROOMS[design.room].name }), virtual: true, ordered: true, ...(R.baked ? { baked: { kind: R.kind, plates: (R.plates || []).flatMap(p => R.cells > 1 && p.wall !== 'wall-x0' && p.wall !== 'wall-x1' ? Array.from({ length: R.cells }, (_, k) => ({ ...p, wall: `${p.wall}-c${k}`, texture: R.baked + p.file })) : [{ ...p, texture: R.baked + p.file }]) },
      ...(R.cells > 1 ? { partitions: Array.from({ length: R.cells - 1 }, (_, i) => ({ x: (i + 1) * R.cell, t: PART, door: (R.doorSpan || [R.d / 2 - 0.7, R.d / 2 + 0.7]) })) } : {}) } : {}),
    room: { x0: 0, x1: R.w, z0: 0, z1: R.d, height: R.h }, surfaces, works, views: [], floorReflect, plaster: await keep(plaster),
    stands: stands.map(s => ({ ...s, t: STAND.t })),
    solids: stands.map(s => { const r = s.rot * Math.PI / 180, dx = Math.cos(r) * s.len / 2, dz = Math.sin(r) * s.len / 2; return [s.x - dx, s.z - dz, s.x + dx, s.z + dz]; }),
    plinths: plinths.map(p => { const x = objSized.find(q => q.o.id === p.work), l = look.get(p.id) || {}, sz = dimsOf(p); return { id: p.id, x: p.x, z: p.z, size: l.floor ? [sz[0], sz[1], 0] : sz, key: p.size, colour: l.colour || p.colour || '', work: p.work || null, ...(l.floor ? { floor: true } : {}),
      obj: x ? { id: x.o.id, title: x.o.title, image: x.o.image, w: x.o.model && +x.o.width ? +x.o.width : x.w, h: x.o.model && +x.o.height ? +x.o.height : x.h, ...(x.o.model ? { model: x.o.model } : {}) } : null }; }),
    blocks: blocksOf(design.room),
    // the pavilion is first seen as in its picture: from the corner by the way in, across the wings to the glass and the garden
    ...(R.kind === 'glass-pavilion' && !(R.cells > 1) ? { start: { pos: [R.w - 1.2, R.d - 0.9], look: [R.w * 0.3, 0.5] } } : {}),
  };
  const placements = {};
  for (const p of placed) if (p.work.id) placements[p.work.id] = { ...(p.work.id === WALL_TEXT ? lab : {}), wall: p.wall.name, a: +p.a.toFixed(3), y: +p.y.toFixed(3) };
  return { spec, placements, plinths: [...plinths.map(({ id, x, z, size, dims, work, colour }) => ({ id, x: +x.toFixed(3), z: +z.toFixed(3), size, ...(dims ? { dims: plinthDims({ dims }) } : {}), ...(colour ? { colour } : {}), work: work || null })),
      ...stands.map(({ id, x, z, len, rot }) => ({ id, kind: 'stand', x, z, len, rot })), ...((design.plinths || []).some(p => p && p.kind === 'no-stands') ? [{ id: 'no-stands', kind: 'no-stands' }] : [])], left: left.map(x => x.work), revoke: () => urls.forEach(u => URL.revokeObjectURL(u)) };
}


// =====================================================================================================================
// The museum street (night 10.11): one long straight axis on one level, fully indoors, the exhibitions' rooms open off it.
// Each room has a short colour threshold (a vestibule painted in one saturated colour that announces the show), the
// street has a luminous ceiling whose hue shifts along the walk, and the walls stay light so the art reads. Everything is
// flat, baked colour (unlit materials, no live lights), so it is cheap on a phone. Drawn into the same room description
// the viewer reads (space.js: spec.solids are its walls, spec.start where the walk begins, spec.noSpots no live lights).
// =====================================================================================================================

const hex2 = n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
export function hslHex(h, s, l) {
  const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return '#' + [f(0), f(8), f(4)].map(v => hex2(v * 255)).join('');
}
export function hexHsl(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = d === 0 ? 0 : mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}
// the colour an exhibition's works suggest: the most common saturated hue among small samples of a few of them
export async function suggestColour(urls, src, fallbackHue = 30) {
  const bins = new Float64Array(24);
  await Promise.all(urls.slice(0, 5).map(u => new Promise(res => {
    const i = new Image(); i.crossOrigin = 'anonymous';
    i.onload = () => {
      try {
        const c = canvas(24, 24), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0, 24, 24);
        const d = x.getImageData(0, 0, 24, 24).data;
        for (let k = 0; k < d.length; k += 4) {
          const [h, s, l] = hexHsl('#' + hex2(d[k]) + hex2(d[k + 1]) + hex2(d[k + 2]));
          if (s < 0.28 || l < 0.15 || l > 0.9) continue;
          bins[Math.floor(h / 15) % 24] += s * s * (1 - Math.abs(l - 0.5));
        }
      } catch {}
      res();
    };
    i.onerror = () => res(); i.src = src(u);
  })));
  const sc = b => bins[b] + 0.5 * (bins[(b + 23) % 24] + bins[(b + 1) % 24]);
  let best = 0; for (let b = 1; b < 24; b++) if (sc(b) > sc(best)) best = b;
  if (bins[best] < 0.02) return hslHex(fallbackHue, 0.62, 0.47);
  return hslHex(best * 15 + 7.5, 0.62, 0.47);
}

// a hue of its own for a show with no suggestion, from its name (the app and the control room agree)
export const slugHue = slug => { let h = 7; for (const c of String(slug)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };

// the exhibitions that hang in the street: the virtual rooms and the online shows that have works
// where the doorways of a house that holds an original design are, for the Desk's plan: b metres to the right of the house's door
// (walking in), w wide. The same choice as buildOriginal in the sky museum: change one, change both.
export async function houseDoors(o, src = u => u) {
  const sp = o.design ? (await buildRoom(o.design, src)).spec : o.spec || await (await fetch(o.tour)).json();
  const virt = o.design && sp.surfaces.find(s => s.name === 'wall-x1' && (s.openings || []).length);
  if (virt) return [{ b: 0, w: virt.openings[0].to - virt.openings[0].from }];
  const walkable = op => !(op.sill > 0.05) && op.height >= 2.1 && op.to - op.from >= 0.9;
  const dr = sp.surfaces.filter(q => q.kind === 'wall').flatMap(q => (q.openings || []).filter(walkable).map(op => ({ s: q, op })))
    .sort((a, b) => (b.op.arch ? 1 : 0) - (a.op.arch ? 1 : 0) || (b.op.to - b.op.from) - (a.op.to - a.op.from))[0];
  if (!dr) return [{ b: 0, w: 1.5 }];
  const { s, op } = dr, at = q => { const m = (q.from + q.to) / 2; return [s.origin[0] + s.u[0] * m, s.origin[2] + s.u[2] * m]; }, dc = at(op), t = [-s.normal[2], s.normal[0]];
  return s.openings.filter(walkable).map(q => { const g = at(q); return { b: (g[0] - dc[0]) * t[0] + (g[1] - dc[1]) * t[1], w: q.to - q.from }; }); }
export const streetShows = M => M.exhibitions.filter(e => (e.virtual || e.kind === 'online') && (e.works || []).length >= 3).slice(0, 8);

// proportions after the approved spec (street_spec.py, concept 6): a street 7 m wide and 5 m high, rooms 3.8 m high, doors 3.2 x 3.3 m, thresholds 1.8 m deep
// a work hung by hand keeps its real size up to 2.6 m on its longest side (the automatic hang caps at 1.4 m)
export const streetFit = (w, h) => { const k = Math.min(1, 260 / Math.max(w, h)); return [w * k, h * k]; };
const SH = { H: 5.0, RH: 3.8, W: 7, RD: 6, RW: 8, VD: 1.8, PITCH: 10, MOUTH: 1.8, DOOR_H: 2.7, RIM: 0.22 };
const shade = (hex, k) => '#' + [1, 3, 5].map(i => hex2(parseInt(hex.slice(i, i + 2), 16) * k)).join('');
const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
// the hall's floor and roof, drawn at 16 px a metre (12 on a phone: 5 MB less each, both seen from over 2 m and lit softly; the roof's openings stay crisp at its 5 px edge)
const HALL_PX = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 12 : 16;
const jpg = (c, q = 0.92) => c.toDataURL('image/jpeg', q);
// --- wall labels (M8) --------------------------------------------------------------------------------------------------------------------------------
// A museum's label: the artist, then the title (italic) and year, the medium, the size (height x width), the words, the credit. Drawn at 600 px a metre
// (a 0.4 m label is 240 px wide: crisp from 30 cm), every line WRAPPED to the label's width and, if the text is longer than the label, set a little smaller
// and then the label grows down: no line is ever cut ("The Birth of Ven" was). All of a room's labels are packed into ONE picture and drawn as ONE mesh.
const LAB_PPM = 600, LAB_STYLE = { by: ['600', 0.0215, 1.28, 'rgba(30,27,22,0.95)'], title: ['italic 400', 0.0215, 1.28, 'rgba(30,27,22,0.92)'],
  plain: ['400', 0.0185, 1.3, 'rgba(40,36,30,0.78)'], fine: ['italic 400', 0.0158, 1.3, 'rgba(40,36,30,0.58)'] };
const labelLines = (lines, work, wm, hm) => {
  const [title, by, ...rest] = lines.map(String), m = /^(.*?)(?:,\s*|\s+)?((?:c\.?\s*|ca\.?\s*)?\d{3,4}(?:\s*[–-]\s*\d{2,4})?)$/.exec(by || ''), artist = m ? m[1] : by, year = m ? m[2] : '';
  const sz = work && work.size_cm ? work.size_cm : [Math.round(hm * 100), Math.round(wm * 100)], cm = isHe ? 'ס״מ' : 'cm';
  const out = [artist && { t: artist, k: 'by' }, { t: title + (year ? ', ' + year : ''), k: 'title' }, rest[0] && { t: rest[0], k: 'plain' }];
  if (!rest.some(r => /\bcm\b|ס״מ/.test(r)) && wm > 0) out.push({ t: `${sz[0]} × ${sz[1]} ${cm}`, k: 'plain' });
  for (const r of rest.slice(1)) out.push({ t: r, k: /^In: /.test(r) ? 'plain' : 'fine' });
  if (work && work.credit) out.push({ t: String(work.credit), k: 'fine' });
  return out.filter(Boolean);
};
const addLabel = (Q, lines, cx, cy, cz, N, w, h) => {
  const ppm = LAB_PPM, W = Math.round(w * ppm), pad = Math.round(0.017 * ppm), inner = W - 2 * pad, x = canvas(8, 8).getContext('2d');
  const items = lines.map((l, k) => typeof l === 'string' ? { t: l, k: k === 0 ? 'title' : k === 1 ? 'by' : 'plain' } : l).filter(l => l.t);
  const wrap = (s, font) => { x.font = font; const out = []; let cur = '';
    for (const word of String(s).split(/\s+/)) {
      let wd = word; if (x.measureText(wd).width > inner) { while (x.measureText(wd).width > inner && wd.length > 1) { let n = wd.length - 1; while (n > 1 && x.measureText(wd.slice(0, n)).width > inner) n--; if (cur) { out.push(cur); cur = ''; } out.push(wd.slice(0, n)); wd = wd.slice(n); } }
      const t = cur ? cur + ' ' + wd : wd; if (cur && x.measureText(t).width > inner) { out.push(cur); cur = wd; } else cur = t; }
    if (cur) out.push(cur); return out; };
  const lay = sc => { let y = pad; const rows = items.map((it, i) => { const [wt, em, lh] = LAB_STYLE[it.k] || LAB_STYLE.plain, px = Math.round(em * ppm * sc * 10) / 10, font = `${wt} ${px}px Georgia, serif`, ls = wrap(it.t, font);
      const r = { it, font, px, ls, y: y + (i && it.k === 'title' ? 0 : i ? px * 0.18 : 0) }; y = r.y + ls.length * px * lh; return r; }); return { rows, H: Math.ceil(y + pad) }; };
  let sc = 1, L = lay(sc); const H0 = Math.round(h * ppm);
  while (L.H > H0 && sc > 0.8) { sc -= 0.04; L = lay(sc); }                // smaller first, then the label grows: nothing is cut
  const Hh = Math.max(H0, L.H), c = canvas(W, Hh), g = c.getContext('2d');
  g.fillStyle = 'rgb(251,249,245)'; g.fillRect(0, 0, W, Hh); g.fillStyle = 'rgba(40,36,30,0.14)'; g.fillRect(0, 0, W, 1); g.fillRect(0, Hh - 1, W, 1);
  g.textBaseline = 'top'; g.direction = DIR; g.textAlign = isHe ? 'right' : 'left';
  for (const r of L.rows) { g.font = r.font; g.fillStyle = (LAB_STYLE[r.it.k] || LAB_STYLE.plain)[3]; r.ls.forEach((s, j) => g.fillText(s, isHe ? W - pad : pad, r.y + j * r.px * (LAB_STYLE[r.it.k] || LAB_STYLE.plain)[2])); }
  Q.push({ c, w, h: Hh / ppm, top: cy + h / 2, o: [cx, cz], u: [N[2], -N[0]], n: [N[0], N[2]] });
};
// every label of a room in ONE picture (a shelf-packed atlas, 2048 px wide, 6 px apart) and the quads that read it: space.js draws them as one mesh
const takeLabels = Q => {
  if (!Q.length) return null;
  const AW = 2048, G = 6, atlases = []; let cur = null;
  const fresh = () => { cur = { rows: [], y: 0, x: 0, rh: 0, q: [] }; atlases.push(cur); };
  fresh();
  for (const l of Q) {
    const w = l.c.width, h = l.c.height;
    if (cur.x + w > AW) { cur.y += cur.rh + G; cur.x = 0; cur.rh = 0; }
    if (cur.y + h > 4096) { fresh(); }
    cur.q.push({ l, x: cur.x, y: cur.y }); cur.x += w + G; cur.rh = Math.max(cur.rh, h);
  }
  return atlases.map(a => { const H = Math.min(4096, 1 << Math.ceil(Math.log2(Math.max(8, a.y + a.rh)))), c = canvas(AW, H), g = c.getContext('2d'); g.fillStyle = 'rgb(251,249,245)'; g.fillRect(0, 0, AW, H);
    for (const { l, x, y } of a.q) g.drawImage(l.c, x, y);
    return { url: jpg(c, 0.93), w: AW, h: H, quads: a.q.map(({ l, x, y }) => ({ o: [l.o[0] - l.u[0] * l.w / 2, l.top, l.o[1] - l.u[1] * l.w / 2], u: l.u, n: l.n, w: l.w, h: l.h, r: [x, y, l.c.width, l.c.height] })) }; });
};
// --- frames and glass (M5; opt-in since 22.12, owner #75) ---------------------------------------------------------------------------------------------
//   A work hangs BARE, like a contemporary gallery, unless its artist chose a frame: work.frame = { kind: 'none' | 'black' | 'white' | 'oak' | 'gilt' | 'box', glass: bool }
//   (a plain string 'gilt' is read as { kind: 'gilt' }). Museum works (public domain) keep no frame unless the Desk sets one on the work. space.js builds the profile: ONE mesh for the room.
const FRAME_KINDS = ['black', 'white', 'oak', 'gilt', 'box'];
const frameOf = w => {
  const f = w && w.frame; if (!f) return {};
  const o = typeof f === 'string' ? { kind: f } : f, kind = FRAME_KINDS.includes(o.kind) ? o.kind : null;
  return { ...(kind ? { frame: kind } : {}), ...(o.glass ? { glass: true } : {}) };
};
// terrazzo up close, as a grey tile that repeats without a seam (mean 128: it only lightens and darkens the floor's own colour):
// marble chips of 2-14 mm in white, grey and near-black set in a fine cement, a soft cloud of polishing, a few pores.
// 512 px over 0.8 m (1.6 mm a pixel); one picture for the whole hall, drawn once
let terrazzoTile = null;
// the pavilions' outer skin: Poly Haven's CC0 plaster as a grey detail tile (space/rooms/detail_tiles.py), laid at its true scale
const PLASTER_TILE = new URL('../data/rooms/detail/plaster.jpg', import.meta.url).href;
const PAINTED_TILE = new URL('../data/rooms/detail/painted.jpg', import.meta.url).href, CONCRETE_TILE = new URL('../data/rooms/detail/concrete.jpg', import.meta.url).href, CLAY_TILE = new URL('../data/rooms/detail/clay.jpg', import.meta.url).href;
// the real surfaces (ROADMAP 16, 20.12; Poly Haven CC0, studio/app/data/rooms/detail/README.md): grey tiles the viewer multiplies into the baked colour and the shell's
// lightmap, each with a KTX2 beside it. `mat: 1` marks a layer that ?nomat leaves out (or swaps for its `was`).
const D_ = n => new URL('../data/rooms/detail/' + n + '.jpg', import.meta.url).href;
const TERRAZZO_TILE = D_('terrazzo'), PIER_TILE = D_('concrete-pier'), FLOORC_TILE = D_('concrete-floor'), OAK_TILE = D_('oak');
function terrazzoDetail() {
  if (terrazzoTile) return terrazzoTile;
  const N = 512, r = rng(77), c = canvas(N, N), x = c.getContext('2d');
  x.fillStyle = 'rgb(126,126,126)'; x.fillRect(0, 0, N, N);
  x.globalAlpha = 0.5; x.drawImage(noiseCanvas(N, 4, 78, 3, 0.25), 0, 0); x.globalAlpha = 1;
  const chip = (cx, cy, s, v, a) => { const k = 5 + Math.floor(r() * 3), rot = r() * 7; x.fillStyle = `rgba(${v},${v},${v},${a})`; x.beginPath();
    for (let i = 0; i < k; i++) { const t = rot + i / k * Math.PI * 2, rr = s * (0.55 + r() * 0.45); x.lineTo(cx + Math.cos(t) * rr, cy + Math.sin(t) * rr * (0.7 + r() * 0.3)); } x.closePath(); x.fill(); };
  const put = (s, v, a) => { const cx = r() * N, cy = r() * N; for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) if (cx + dx > -s - 2 && cx + dx < N + s + 2 && cy + dy > -s - 2 && cy + dy < N + s + 2) chip(cx + dx, cy + dy, s, v, a); };
  for (let i = 0; i < 2600; i++) put(0.6 + r() * 1.4, r() < 0.5 ? 150 : 108, 0.55);                 // sand of the cement
  for (let i = 0; i < 520; i++) { const t = r(); put(1.5 + r() * 3.5, t < 0.6 ? 168 + r() * 20 : t < 0.88 ? 100 + r() * 14 : 70, 0.9); }      // small chips
  for (let i = 0; i < 70; i++) { const t = r(); put(4 + r() * 4.5, t < 0.65 ? 172 + r() * 14 : t < 0.9 ? 104 : 74, 0.95); }                  // big chips
  for (let i = 0; i < 160; i++) put(0.6 + r() * 0.7, 60, 0.6);                                        // pores
  terrazzoTile = c.toDataURL('image/jpeg', 0.86);
  return terrazzoTile;
}

// rooms: [{ slug, title, colour: '#rrggbb', works: [work as the app has it: title, image, pairs] }]
export async function buildStreet(rooms, src, thumbOf = w => w.image, opts = {}) {
  const LQ = [];      // this street's wall labels, drawn into ONE atlas when it is done (M8)
  const { H, RH, W, RD, RW, VD, PITCH, MOUTH, DOOR_H, RIM } = SH;
  const Z0 = VD + RD + 0.2, Z1 = Z0 + W, ZS = Z1 + VD + RD, ZC = (Z0 + Z1) / 2;
  const n = rooms.length, S = Math.ceil(n / 2), L = 7 + PITCH * S;
  const surfaces = [], solids = [], works = [], plinthsOut = [], flat = new Map();
  const plain = c => { if (!flat.has(c)) { const cv = canvas(4, 4), x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 4, 4); flat.set(c, cv.toDataURL('image/png')); } return flat.get(c); };
  const slot = i => 6 + PITCH * Math.floor(i / 2), mouthOf = i => [slot(i) + RW / 2 + 1 - MOUTH / 2, slot(i) + RW / 2 + 1 + MOUTH / 2];
  const idx = rooms.map((r, i) => i), north = idx.filter(i => i % 2 === 0), south = idx.filter(i => i % 2 === 1);

  // the hue along the street: the rooms' own hues, blended slowly, so the ceiling is one continuous glow and not bands
  const pts = [];
  for (let s = 0; s < S; s++) {
    const hs = [rooms[2 * s], rooms[2 * s + 1]].filter(Boolean).map(r => hexHsl(r.colour)[0] * Math.PI / 180);
    pts.push([(slot(2 * s) + RW / 2 + 1) / L, (Math.atan2(hs.reduce((a, h) => a + Math.sin(h), 0), hs.reduce((a, h) => a + Math.cos(h), 0)) * 180 / Math.PI + 360) % 360]);
  }
  const hueAt = t => {
    if (t <= pts[0][0]) return pts[0][1]; if (t >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
    let k = 1; while (pts[k][0] < t) k++;
    const [t0, h0] = pts[k - 1], [t1, h1] = pts[k]; let dh = h1 - h0; if (dh > 180) dh -= 360; if (dh < -180) dh += 360;
    const u = (t - t0) / (t1 - t0), e = u * u * (3 - 2 * u); return (h0 + dh * e + 360) % 360;
  };
  const glowAt = x => hslHex(hueAt(x / L), 0.5, 0.72);                 // the ceiling's light as it falls on the walls and floor at x

  // a wall from (x, z) running along u = (nz, -nx) for len, facing (nx, nz); holes [a, b] along it are open doorways
  const wall = (name, x, z, nx, nz, len, o = {}) => {
    const ux = nz, uz = -nx, holes = o.holes || [], h = o.h || H;
    surfaces.push({ name, kind: 'wall', texture: o.tex, origin: [x, h, z], u: [ux, 0, uz], v: [0, -1, 0], size: [len, h], normal: [nx, 0, nz],
      openings: holes.map(([a, b]) => ({ from: a, to: b, height: DOOR_H, arch: false, depth: 0.1, through: true, bare: true })) });
    let a = 0; for (const [f, t] of [...holes, [len, len]].sort((p, q) => p[0] - q[0])) { if (f > a + 0.01) solids.push([x + ux * a, z + uz * a, x + ux * f, z + uz * f]); a = Math.max(a, t); }
  };
  // a flat plane at height y: facing up (texture top = smaller z) or down (texture bottom = smaller z)
  const plane = (name, kind, x, z, w, d, y, up, tex) => surfaces.push({ name, kind, texture: tex, origin: [x, y, up ? z : z + d], u: [1, 0, 0], v: up ? [0, 0, 1] : [0, 0, -1], size: [w, d], normal: [0, up ? 1 : -1, 0], openings: [] });
  const noise = (x, w, h, count, a) => { for (let i = 0; i < count; i++) { const v = Math.random() < 0.5 ? 255 : 0; x.fillStyle = `rgba(${v},${v},${v},${Math.random() * a})`; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 1.5, 1 + Math.random() * 1.5); } };

  // --- a street wall, painted once: plaster, the ceiling's glow falling down from the top, a soft foot, a skirting line, the
  //     colour of each threshold spilling onto the wall beside it, and the exhibition's name, small and quiet
  const PPM = 72;
  const streetWall = isN => {
    const w = Math.round(L * PPM), h = Math.round(H * PPM), c = canvas(w, h), x = c.getContext('2d'), X = v => (isN ? v : L - v) * PPM;
    x.fillStyle = '#f2efe9'; x.fillRect(0, 0, w, h);
    for (let px = 0; px < w; px += 6) {
      const wx = (isN ? px : w - px) / PPM, g = x.createLinearGradient(0, 0, 0, 2.4 * PPM);
      g.addColorStop(0, rgba(glowAt(wx), 0.4)); g.addColorStop(0.45, rgba(glowAt(wx), 0.13)); g.addColorStop(1, rgba(glowAt(wx), 0));
      x.fillStyle = g; x.fillRect(px, 0, 6, 2.4 * PPM);
    }
    for (const i of (isN ? north : south)) {
      const [a, b] = mouthOf(i), m = (a + b) / 2, col = rooms[i].colour;
      x.save(); x.translate(X(m), (H - 1.5) * PPM); x.scale(3.3 * PPM, 2.6 * PPM);
      const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, rgba(col, 0.3)); g.addColorStop(0.5, rgba(col, 0.11)); g.addColorStop(1, rgba(col, 0));
      x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore();
    }
    const ao = x.createLinearGradient(0, h - 0.7 * PPM, 0, h); ao.addColorStop(0, 'rgba(70,58,44,0)'); ao.addColorStop(1, 'rgba(70,58,44,0.2)'); x.fillStyle = ao; x.fillRect(0, h - 0.7 * PPM, w, 0.7 * PPM);
    x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(0, h - 0.12 * PPM, w, 0.12 * PPM); x.fillStyle = 'rgba(60,50,40,0.3)'; x.fillRect(0, h - 0.125 * PPM, w, 1.5);
    noise(x, w, h, 14000, 0.05);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const i of (isN ? north : south)) {
      const [a, b] = mouthOf(i), cx = X((a + b) / 2), cy = (H - (DOOR_H + (H - DOOR_H) / 2)) * PPM, t = rooms[i].title;
      let fs = 0.3 * PPM; x.font = `500 ${fs}px Georgia, serif`; while (x.measureText(t).width > 3.0 * PPM && fs > 10) { fs -= 1; x.font = `500 ${fs}px Georgia, serif`; }
      x.fillStyle = 'rgba(40,36,30,0.82)'; x.fillText(t, cx, cy - 0.05 * PPM);
      x.fillStyle = rooms[i].colour; x.fillRect(cx - 0.35 * PPM, cy + 0.2 * PPM, 0.7 * PPM, 3);
      x.fillStyle = 'rgba(40,36,30,0.5)'; x.font = `${0.14 * PPM}px Georgia, serif`; x.direction = DIR; x.fillText(T('{n} works', { n: rooms[i].works.length }), cx, cy + 0.38 * PPM); x.direction = 'inherit';
    }
    return jpg(c);
  };
  wall('street-n', 0, Z0, 0, 1, L, { holes: north.map(mouthOf), tex: streetWall(true) });
  wall('street-s', L, Z1, 0, -1, L, { holes: south.map(i => { const [a, b] = mouthOf(i); return [L - b, L - a]; }), tex: streetWall(false) });

  // the ends: the entrance (the street's name) and, at the far end, the last hue's glow
  const endWall = title => {
    const w = W * 80, h = H * 80, c = canvas(w, h), x = c.getContext('2d'), hue = title ? pts[0][1] : pts[pts.length - 1][1];
    x.fillStyle = '#f2efe9'; x.fillRect(0, 0, w, h);
    const g = x.createLinearGradient(0, 0, 0, 2.6 * 80); g.addColorStop(0, rgba(hslHex(hue, 0.5, 0.72), 0.55)); g.addColorStop(1, rgba(hslHex(hue, 0.5, 0.72), 0)); x.fillStyle = g; x.fillRect(0, 0, w, 2.6 * 80);
    const ao = x.createLinearGradient(0, h - 56, 0, h); ao.addColorStop(0, 'rgba(70,58,44,0)'); ao.addColorStop(1, 'rgba(70,58,44,0.2)'); x.fillStyle = ao; x.fillRect(0, h - 56, w, 56);
    x.fillStyle = 'rgba(60,50,40,0.3)'; x.fillRect(0, h - 11, w, 1.5);
    if (title) { x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = 'rgba(40,36,30,0.85)'; x.font = '500 46px Georgia, serif'; x.direction = DIR; x.fillText(T('The Street'), w / 2, h * 0.5);
      x.fillStyle = 'rgba(40,36,30,0.5)'; x.font = '17px Georgia, serif'; x.fillText(T('the exhibitions open off this walk'), w / 2, h * 0.5 + 40); x.direction = 'inherit'; }
    noise(x, w, h, 3000, 0.05);
    return jpg(c);
  };
  wall('end-w', 0, Z1, 1, 0, W, { tex: endWall(true) }); wall('end-e', L, Z0, -1, 0, W, { tex: endWall(false) });

  // --- the street's floor: pale polished terrazzo, a faint reflection of the ceiling's glow down the middle, the foot of each wall
  //     a little darker, and each threshold's colour spilled onto it
  const FP = 64, fw = Math.round(L * FP), fh = Math.round(W * FP), fc = canvas(fw, fh), fx = fc.getContext('2d');
  fx.fillStyle = '#d8d3ca'; fx.fillRect(0, 0, fw, fh);
  for (let px = 0; px < fw; px += 8) {
    const g = fx.createLinearGradient(0, 0, 0, fh), gl = glowAt(px / FP);
    g.addColorStop(0, 'rgba(90,76,60,0.2)'); g.addColorStop(0.18, rgba(gl, 0)); g.addColorStop(0.5, rgba(gl, 0.16)); g.addColorStop(0.82, rgba(gl, 0)); g.addColorStop(1, 'rgba(90,76,60,0.2)');
    fx.fillStyle = g; fx.fillRect(px, 0, 8, fh);
  }
  for (let i = 0; i < 9000; i++) { const t = Math.random(); fx.fillStyle = t < 0.4 ? 'rgba(255,255,255,0.35)' : t < 0.8 ? 'rgba(80,70,60,0.18)' : 'rgba(190,160,130,0.25)'; fx.fillRect(Math.random() * fw, Math.random() * fh, 1 + Math.random() * 2, 1 + Math.random() * 2); }
  for (const i of idx) {
    const [a, b] = mouthOf(i), isN = i % 2 === 0, col = rooms[i].colour, m = (a + b) / 2 * FP;
    fx.save(); fx.translate(m, isN ? 0 : fh); fx.scale(MOUTH * 1.15 * FP, 2.7 * FP);
    const g = fx.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, rgba(col, 0.5)); g.addColorStop(0.5, rgba(col, 0.18)); g.addColorStop(1, rgba(col, 0));
    fx.fillStyle = g; fx.fillRect(-1, isN ? 0 : -1, 2, 1); fx.restore();
  }
  plane('street-floor', 'wall', 0, Z0, L, W, 0.003, true, jpg(fc, 0.9));

  // the base floor (taps), under everything
  surfaces.push({ name: 'floor', kind: 'floor', texture: plain('#cfc9be'), tileXY: [2, 2], origin: [0, 0, 0], u: [1, 0, 0], v: [0, 0, 1], size: [L, ZS], normal: [0, 1, 0], openings: [] });

  // the luminous ceiling: one continuous glow, brightest down the middle, deeper toward the walls like light from a cove
  const cw = 1024, ch = 64, cc = canvas(cw, ch), cx = cc.getContext('2d');
  for (let px = 0; px < cw; px++) {
    const hh = hueAt(px / cw * (L - 0) / L), col = cx.createLinearGradient(px, 0, px, ch);
    col.addColorStop(0, hslHex(hh, 0.42, 0.76)); col.addColorStop(0.5, hslHex(hh, 0.26, 0.95)); col.addColorStop(1, hslHex(hh, 0.42, 0.76));
    cx.fillStyle = col; cx.fillRect(px, 0, 1, ch);
  }
  surfaces.push({ name: 'street-ceiling', kind: 'ceiling', texture: jpg(cc, 0.95), origin: [0, H, Z1], u: [1, 0, 0], v: [0, 0, -1], size: [L, W], normal: [0, -1, 0], openings: [] });

  // room walls: light plaster with a soft foot and cornice and a skirting line
  const roomWall = (() => { const c = canvas(64, 256), x = c.getContext('2d'); x.fillStyle = '#f4f1ec'; x.fillRect(0, 0, 64, 256);
    const t = x.createLinearGradient(0, 0, 0, 40); t.addColorStop(0, 'rgba(120,108,92,0.16)'); t.addColorStop(1, 'rgba(120,108,92,0)'); x.fillStyle = t; x.fillRect(0, 0, 64, 40);
    const b = x.createLinearGradient(0, 190, 0, 256); b.addColorStop(0, 'rgba(70,58,44,0)'); b.addColorStop(1, 'rgba(70,58,44,0.2)'); x.fillStyle = b; x.fillRect(0, 190, 64, 66);
    x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(0, 243, 64, 13); x.fillStyle = 'rgba(60,50,40,0.3)'; x.fillRect(0, 242, 64, 1.5); return jpg(c); })();
  // a threshold's inside: the show's colour, a little brighter at the street and deeper toward the room
  const inside = (col, k, mode) => { const c = canvas(32, 64), x = c.getContext('2d'), g = mode === 'side' ? x.createLinearGradient(0, 0, 32, 0) : x.createLinearGradient(0, 0, 0, 64), bright = mode !== 'bottom';
    g.addColorStop(0, shade(col, k * (bright ? 1.06 : 0.84))); g.addColorStop(1, shade(col, k * (bright ? 0.84 : 1.06))); x.fillStyle = g; x.fillRect(0, 0, 32, 64); return c.toDataURL('image/png'); };

  // the rooms
  for (let i = 0; i < n; i++) {
    const r = rooms[i], isN = i % 2 === 0, x0 = slot(i), rx0 = x0 + 1, rx1 = x0 + 1 + RW, [ma, mb] = mouthOf(i), c = r.colour;
    const zf = isN ? Z0 - VD : Z1 + VD, zb = isN ? Z0 - VD - RD : ZS, dir = isN ? -1 : 1, zs = isN ? Z0 : Z1, vz = isN ? zf : Z1, zmin = Math.min(zf, zb), dpt = RD;
    // the threshold, a real volume: its two sides, ceiling and floor all in the show's colour
    for (const [xx, k, sn] of [[ma, 0.8, 1], [mb, 0.92, -1]]) {
      surfaces.push({ name: `th${i}${sn}`, kind: 'wall', texture: inside(c, k, 'side'), origin: [xx, DOOR_H, zs], u: [0, 0, dir], v: [0, -1, 0], size: [VD, DOOR_H], normal: [sn, 0, 0], openings: [] });
      solids.push([xx, zs, xx, zs + dir * VD]);
    }
    // (a ceiling's texture bottom is its smaller z, a floor's top: the street end is brighter)
    plane(`th${i}-ceil`, 'ceiling', ma, vz, MOUTH, VD, DOOR_H, false, inside(c, 1.0, isN ? 'top' : 'bottom'));
    plane(`th${i}-floor`, 'wall', ma, vz, MOUTH, VD, 0.006, true, inside(c, 0.88, isN ? 'bottom' : 'top'));
    // a darker rim round the doorway on the street wall
    const rimTex = plain(shade(c, 0.7)), zz = isN ? Z0 + 0.012 : Z1 - 0.012, ux = isN ? 1 : -1;
    const rim = (nm, xa, xb, ya, yb) => surfaces.push({ name: `rim${i}${nm}`, kind: 'wall', texture: rimTex, origin: [isN ? xa : xb, yb, zz], u: [ux, 0, 0], v: [0, -1, 0], size: [xb - xa, yb - ya], normal: [0, 0, isN ? 1 : -1], openings: [] });
    rim('l', ma - RIM, ma, 0, DOOR_H + RIM); rim('r', mb, mb + RIM, 0, DOOR_H + RIM); rim('t', ma - RIM, mb + RIM, DOOR_H, DOOR_H + RIM);
    // the room: its floor (pale oak, soft at the walls, the threshold's colour spilling in at the door), front wall, three more walls, ceiling
    {
      const P = 80, w = RW * P, h = RD * P, c2 = canvas(w, h), x = c2.getContext('2d');
      x.fillStyle = '#d3bd9a'; x.fillRect(0, 0, w, h);
      for (let k = 0; k < h; k += 0.18 * P) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '90,66,40'},${0.03 + Math.random() * 0.05})`; x.fillRect(0, k, w, 0.18 * P); x.fillStyle = 'rgba(80,60,40,0.14)'; x.fillRect(0, k, w, 1); }
      const e = 0.5 * P, edge = (ax, ay, bx, by, rx, ry, rw, rh) => { const g = x.createLinearGradient(ax, ay, bx, by); g.addColorStop(0, 'rgba(60,44,28,0.2)'); g.addColorStop(1, 'rgba(60,44,28,0)'); x.fillStyle = g; x.fillRect(rx, ry, rw, rh); };
      edge(0, 0, 0, e, 0, 0, w, e); edge(0, h, 0, h - e, 0, h - e, w, e); edge(0, 0, e, 0, 0, 0, e, h); edge(w, 0, w - e, 0, w - e, 0, e, h);
      x.save(); x.translate(((ma + mb) / 2 - rx0) * P, isN ? h : 0); x.scale(MOUTH * 1.1 * P, 2.4 * P);
      const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, rgba(c, 0.42)); g.addColorStop(0.55, rgba(c, 0.14)); g.addColorStop(1, rgba(c, 0)); x.fillStyle = g; x.fillRect(-1, isN ? -1 : 0, 2, 1); x.restore();
      plane(`r${i}-floor`, 'wall', rx0, zmin, RW, RD, 0.004, true, jpg(c2, 0.9));
    }
    if (isN) {
      wall(`r${i}-front`, rx1, zf, 0, -1, RW, { holes: [[rx1 - mb, rx1 - ma]], h: RH, tex: roomWall });
      wall(`r${i}-left`, rx0, zf, 1, 0, dpt, { h: RH, tex: roomWall }); wall(`r${i}-back`, rx0, zb, 0, 1, RW, { h: RH, tex: roomWall }); wall(`r${i}-right`, rx1, zb, -1, 0, dpt, { h: RH, tex: roomWall });
    } else {
      wall(`r${i}-front`, rx0, zf, 0, 1, RW, { holes: [[ma - rx0, mb - rx0]], h: RH, tex: roomWall });
      wall(`r${i}-left`, rx0, zb, 1, 0, dpt, { h: RH, tex: roomWall }); wall(`r${i}-back`, rx1, zb, 0, -1, RW, { h: RH, tex: roomWall }); wall(`r${i}-right`, rx1, zf, -1, 0, dpt, { h: RH, tex: roomWall });
    }
    plane(`r${i}-ceil`, 'ceiling', rx0, zmin, RW, RD, RH, false, plain('#f7f4ee'));
    // hang the works along the left wall, the back wall and the right wall, in walking order
    const runs = isN
      ? [{ n: [1, 0], len: dpt, at: a => [rx0, zf - a] }, { n: [0, 1], len: RW, at: a => [rx0 + a, zb] }, { n: [-1, 0], len: dpt, at: a => [rx1, zb + a] }]
      : [{ n: [1, 0], len: dpt, at: a => [rx0, zf + a] }, { n: [0, -1], len: RW, at: a => [rx0 + a, zb] }, { n: [-1, 0], len: dpt, at: a => [rx1, zb - a] }];
    // a plate with a work's words, beside it on the wall
    const plate = (name, lines, cx, cy, cz, N, w, h) => addLabel(LQ, lines, cx, cy, cz, N, w, h);
    const put = (work, wm, hm, run, ac, y) => {
      const [px, pz] = run.at(ac), N = [run.n[0], 0, run.n[1]], off = 0.039, ux = N[2], uz = -N[0];
      works.push({ id: work.slug || work.id, work: work.title, image: work.image, imageSmall: thumbOf(work), ...(work.full ? { imageFull: work.full } : {}), size: [wm * 100, hm * 100], measured: [wm * 100, hm * 100],
        centre: [px + N[0] * off, y, pz + N[2] * off], axes: [[N[2], 0, -N[0]], [0, 1, 0], N], depth: 0.035, lightScale: 1, ...frameOf(work) });
      if (r.labels) {
        const sg = ac + wm / 2 + 0.55 > run.len ? -1 : 1, d = sg * (wm / 2 + 0.3);
        plate(`r${i}-lab${works.length}`, labelLines([work.title, [work.artist && (work.artist.name || work.artist), work.year].filter(Boolean).join(', '), work.medium || '', work.note || ''].filter(Boolean), work, wm, hm),
          px + ux * d + N[0] * 0.012, 1.4, pz + uz * d + N[2] * 0.012, N, 0.4, 0.28);
      }
    };
    // manual hang (the Desk: s = metres along the three walls in walking order, y = height of the work's middle), else the automatic one
    const manual = r.works.filter(w => w.s != null), autoW = r.works.filter(w => w.s == null).slice(0, 8);
    for (const work of manual) {
      const sz = await sizeOf({ ...work, image: thumbOf(work) }, src), [wm, hm] = streetFit(sz.w, sz.h).map(v => v / 100);
      // (s is as a visitor at the door sees the room: left wall, back wall, right wall; a room on the south side is built the other way round)
      const sv = isN ? work.s : 2 * dpt + RW - work.s;
      const k = sv < dpt ? 0 : sv < dpt + RW ? 1 : 2, a0 = k === 0 ? 0 : k === 1 ? dpt : dpt + RW;
      put(work, wm, hm, runs[k], Math.min(Math.max(sv - a0, wm / 2 + 0.1), runs[k].len - wm / 2 - 0.1), work.y != null ? work.y : 1.45);
    }
    // sculptures stand on plinths: the room's own coordinates (x across 0..8, z from the front wall 0..6) become the street's
    for (const p of r.plinths || []) {
      const key = PLINTHS[p.size] ? p.size : 'm', ob = (r.objects || {})[p.work], px = Math.min(Math.max(p.x, 0.5), RW - 0.5), pz = Math.min(Math.max(p.z, 0.5), RD - 0.5);
      plinthsOut.push({ id: `${i}-${p.id}`, x: isN ? rx0 + px : rx1 - px, z: isN ? zf - pz : zf + pz, size: PLINTHS[key], key, work: p.work || null,
        obj: ob ? { id: ob.id, title: ob.title, image: ob.image, w: ob.w, h: ob.h } : null });
    }
    // the exhibition's own words, on the front wall beside the door
    if (r.text) {
      const lines = String(r.text).split(/\n+/).join(' ').match(/.{1,46}(\s|$)/g) || [];
      const c = canvas(640, 520), x = c.getContext('2d'); x.fillStyle = 'rgba(250,248,244,0.97)'; x.fillRect(0, 0, 640, 520); x.fillStyle = 'rgba(40,36,30,0.9)'; x.textBaseline = 'top';
      x.font = 'italic 600 34px Georgia, serif'; x.fillText(String(r.title).slice(0, 30), 30, 28); x.font = '400 20px Georgia, serif';
      if (r.curator) { x.fillStyle = 'rgba(40,36,30,0.55)'; x.fillText(T('Curated by {name}', { name: r.curator }), 30, 78); x.fillStyle = 'rgba(40,36,30,0.9)'; }
      lines.slice(0, 11).forEach((ln, k) => x.fillText(ln.trim(), 30, 122 + k * 32));
      const nz = isN ? -1 : 1, cx = isN ? mb + 1.3 : ma - 1.3;
      surfaces.push({ name: `r${i}-intro`, kind: 'wall', texture: jpg(c, 0.92), origin: [cx - nz * 0.8, 2.6, zf + nz * 0.012], u: [nz, 0, 0], v: [0, -1, 0], size: [1.6, 1.3], normal: [0, 0, nz], openings: [] });
    }
    const sized = await Promise.all(autoW.map(async work => {
      const s = await sizeOf({ ...work, image: thumbOf(work) }, src), k = Math.min(1, 140 / Math.max(s.w, s.h));
      return { work, w: s.w * k, h: s.h * k };
    }));
    const GAP = 0.5, MG = 0.7, bucket = runs.map(() => []);
    let ri = 0;
    for (const s of sized) {
      while (ri < runs.length && bucket[ri].reduce((t, q) => t + q.w / 100 + GAP, 0) + s.w / 100 > runs[ri].len - 2 * MG) ri++;
      if (ri >= runs.length) break;
      bucket[ri].push(s);
    }
    bucket.forEach((items, k) => {
      if (!items.length) return;
      const run = runs[k], total = items.reduce((t, q) => t + q.w / 100, 0), g = (run.len - total) / (items.length + 1);
      let a = g;
      for (const s of items) {
        const wm = s.w / 100, hm = s.h / 100, y = Math.min(Math.max(1.45, hm / 2 + 0.5), RH - hm / 2 - 0.5);
        put(s.work, wm, hm, run, a + wm / 2, y);
        a += wm + g;
      }
    });
  }
  const spec = {
    version: 2, title: T('The Street'), source: T('Open Studio museum'), virtual: true, ordered: true, far: 90, noSpots: true,
    baked: { kind: 'white-cube', plates: [] },                  // (the viewer's fine plaster grain over the walls, as in the baked rooms)
    room: { x0: 0, x1: L, z0: 0, z1: ZS, height: H }, surfaces, works, labelAtlas: takeLabels(LQ), views: [], floorReflect: [0, 0], solids,
    start: { pos: [2.8, ZC], look: [L, ZC] },
    ...(plinthsOut.length ? { plinths: plinthsOut } : {}),
  };
  if (opts.focus != null && rooms[opts.focus]) {                  // the Desk's preview: stand in the street facing that room's door
    const [fa, fb] = mouthOf(opts.focus), cxm = (fa + fb) / 2, nth = opts.focus % 2 === 0;
    spec.start = { pos: [Math.max(2.8, cxm - 2.2), ZC], look: [cxm, nth ? Z0 - 3 : Z1 + 3] };
  }
  return { spec, length: L };
}

// =====================================================================================================================
// The Court (13.11): a trial of a museum that is not a street, behind a switch (open the app with ?hall; the street stays
// the default until the owner chooses). One top-lit hall, 20 x 16.6 m and 6 m high; the eight rooms open off its four sides,
// two a side, each through its colour threshold; you come in at the middle of the south side and face a single work on the
// north wall between two doors. In the hall stand two freestanding walls (coulisses) and, when an exhibition has objects,
// plinths: each carries ONE work, the first of an exhibition, with the exhibition's name beside it. The rooms are the
// street's rooms (the Desk's walls, plinths, labels and words are read the same way), so nothing changes on the Desk.
// Design and the two other plans: studio/design/museum-hall/.
// =====================================================================================================================
const CT = { W: 20, D: 16.6, H: 6, O: 8.2 };
// where the rooms open, in the order the slots fill them: the two ahead of you, then the sides from far to near, then beside the way in
// (side, the door's middle along that side, and how far the room's middle lies from the door's: the two ahead have their doors toward the
// middle of the wall, so that a phone, which sees a narrow slice, has both in view from the way in with the single work between them)
const CT_PLACES = [['n', 6.3, -2.2], ['n', 13.7, 2.2], ['w', 4.15, 0], ['e', 4.15, 0], ['w', 12.45, 0], ['e', 12.45, 0], ['s', 4.1, 0], ['s', 15.9, 0]];
export async function buildHall(rooms, src, thumbOf = w => w.image, opts = {}) {
  const { RH, RD, RW, VD, MOUTH, DOOR_H, RIM } = SH, { W, D, H, O } = CT;
  const X0 = O, X1 = O + W, Z0 = O, Z1 = O + D, TX = W + 2 * O, TZ = D + 2 * O, CX = X0 + W / 2, CZ = Z0 + D / 2;
  rooms = rooms.slice(0, 8);
  const surfaces = [], solids = [], works = [], plinthsOut = [], flat = new Map();
  const plain = c => { if (!flat.has(c)) { const cv = canvas(4, 4), x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 4, 4); flat.set(c, cv.toDataURL('image/png')); } return flat.get(c); };
  const noise = (x, w, h, count, a) => { for (let i = 0; i < count; i++) { const v = Math.random() < 0.5 ? 255 : 0; x.fillStyle = `rgba(${v},${v},${v},${Math.random() * a})`; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 1.5, 1 + Math.random() * 1.5); } };
  // a wall by its middle (cx, cz), facing (nx, nz); it runs along u = (nz, -nx), the right hand of someone looking at it
  const wall = (name, cx, cz, nx, nz, len, o = {}) => {
    const ux = nz, uz = -nx, x = cx - ux * len / 2, z = cz - uz * len / 2, holes = o.holes || [], h = o.h || H;
    surfaces.push({ name, kind: 'wall', texture: o.tex, origin: [x, h, z], u: [ux, 0, uz], v: [0, -1, 0], size: [len, h], normal: [nx, 0, nz],
      openings: holes.map(([a, b]) => ({ from: a, to: b, height: DOOR_H, arch: false, depth: 0.1, through: true, bare: true })) });
    let a = 0; for (const [f, t] of [...holes, [len, len]].sort((p, q) => p[0] - q[0])) { if (f > a + 0.01) solids.push([x + ux * a, z + uz * a, x + ux * f, z + uz * f]); a = Math.max(a, t); }
    return { n: [nx, nz], len, at: s => [x + ux * s, z + uz * s] };
  };
  // a flat rectangle between two corners at height y, facing up or down
  const rect = (name, kind, a, b, y, up, tex) => { const x = Math.min(a[0], b[0]), z = Math.min(a[1], b[1]), w = Math.abs(b[0] - a[0]), d = Math.abs(b[1] - a[1]);
    surfaces.push({ name, kind, texture: tex, origin: [x, y, up ? z : z + d], u: [1, 0, 0], v: up ? [0, 0, 1] : [0, 0, -1], size: [w, d], normal: [0, up ? 1 : -1, 0], openings: [] }); };
  const LQ = [];      // this room's wall labels, drawn into ONE atlas (one draw) when the room is done (M8)
  const plate = (name, lines, cx, cy, cz, N, w, h) => addLabel(LQ, lines, cx, cy, cz, N, w, h);
  // a work on a wall: p = its middle on the wall's face, n = the wall's normal
  const hangAt = (work, wm, hm, p, n, y, label) => {
    const N = [n[0], 0, n[1]], off = 0.039, ux = N[2], uz = -N[0];
    works.push({ id: work.slug || work.id, work: work.title, image: work.image, imageSmall: thumbOf(work), ...(work.full ? { imageFull: work.full } : {}), size: [wm * 100, hm * 100], measured: [wm * 100, hm * 100],
      centre: [p[0] + N[0] * off, y, p[1] + N[2] * off], axes: [[N[2], 0, -N[0]], [0, 1, 0], N], depth: 0.035, lightScale: 1, ...frameOf(work) });
    if (label) { const d = (label.side || 1) * (wm / 2 + 0.3);
      plate(`lab${works.length}`, labelLines(label.lines, work, wm, hm), p[0] + ux * d + N[0] * 0.012, 1.4, p[1] + uz * d + N[2] * 0.012, N, 0.4, 0.28); }
  };

  // the four sides of the hall: o points out of the hall (into the rooms), r is the right hand of someone walking out through a door
  const SIDE = { n: { o: [0, -1], mid: [CX, Z0], len: W, at: t => [X0 + t, Z0] }, s: { o: [0, 1], mid: [CX, Z1], len: W, at: t => [X0 + t, Z1] },
    w: { o: [-1, 0], mid: [X0, CZ], len: D, at: t => [X0, Z0 + t] }, e: { o: [1, 0], mid: [X1, CZ], len: D, at: t => [X1, Z0 + t] } };
  const doors = rooms.map((room, i) => { const [k, t, sh0] = CT_PLACES[i], S = SIDE[k], o = S.o, r = [-o[1], o[0]], c = S.at(t), sh = sh0 * (k === 'n' ? 1 : 1);
    const start = [S.mid[0] - r[0] * S.len / 2, S.mid[1] - r[1] * S.len / 2], m = (c[0] - start[0]) * r[0] + (c[1] - start[1]) * r[1];
    return { i, room, side: k, o, r, c, m, sh, P: (a, b) => [c[0] + r[0] * a + o[0] * b, c[1] + r[1] * a + o[1] * b] }; });

  // --- the hall's walls: light plaster under daylight from above, each threshold's colour on the wall beside it, the exhibition's name over its door
  const PPM = 64;
  const hallWall = (k, extra) => {
    const S = SIDE[k], w = Math.round(S.len * PPM), h = Math.round(H * PPM), c = canvas(w, h), x = c.getContext('2d');
    x.fillStyle = '#f3f1ec'; x.fillRect(0, 0, w, h);
    const top = x.createLinearGradient(0, 0, 0, 2.6 * PPM); top.addColorStop(0, 'rgba(255,255,255,0.75)'); top.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = top; x.fillRect(0, 0, w, 2.6 * PPM);
    for (const d of doors.filter(q => q.side === k)) {
      x.save(); x.translate(d.m * PPM, (H - 1.5) * PPM); x.scale(3.3 * PPM, 2.6 * PPM);
      const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, rgba(d.room.colour, 0.3)); g.addColorStop(0.5, rgba(d.room.colour, 0.11)); g.addColorStop(1, rgba(d.room.colour, 0));
      x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore();
    }
    const ao = x.createLinearGradient(0, h - 0.7 * PPM, 0, h); ao.addColorStop(0, 'rgba(70,58,44,0)'); ao.addColorStop(1, 'rgba(70,58,44,0.2)'); x.fillStyle = ao; x.fillRect(0, h - 0.7 * PPM, w, 0.7 * PPM);
    x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(0, h - 0.12 * PPM, w, 0.12 * PPM); x.fillStyle = 'rgba(60,50,40,0.3)'; x.fillRect(0, h - 0.125 * PPM, w, 1.5);
    noise(x, w, h, 9000, 0.05);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const d of doors.filter(q => q.side === k)) {
      const cx = d.m * PPM, cy = (H - (DOOR_H + 0.75)) * PPM, t = d.room.title;
      let fs = 0.34 * PPM; x.font = `500 ${fs}px Georgia, serif`; while (x.measureText(t).width > 3.4 * PPM && fs > 10) { fs -= 1; x.font = `500 ${fs}px Georgia, serif`; }
      x.fillStyle = 'rgba(40,36,30,0.85)'; x.fillText(t, cx, cy - 0.05 * PPM);
      x.fillStyle = d.room.colour; x.fillRect(cx - 0.4 * PPM, cy + 0.22 * PPM, 0.8 * PPM, 3);
      x.fillStyle = 'rgba(40,36,30,0.5)'; x.font = `${0.15 * PPM}px Georgia, serif`; x.direction = DIR; x.fillText(T('{n} works', { n: d.room.works.length }), cx, cy + 0.42 * PPM); x.direction = 'inherit';
    }
    if (extra) extra(x, w, h);
    return jpg(c);
  };
  for (const k of ['n', 's', 'w', 'e']) {
    const S = SIDE[k];
    wall('hall-' + k, S.mid[0], S.mid[1], -S.o[0], -S.o[1], S.len, { holes: doors.filter(d => d.side === k).map(d => [d.m - MOUTH / 2, d.m + MOUTH / 2]),
      tex: hallWall(k, k === 's' ? (x, w, h) => {            // the way in: the museum's name, behind you as you come in
        x.fillStyle = 'rgba(40,36,30,0.85)'; x.font = `500 ${0.5 * PPM}px Georgia, serif`; x.direction = DIR; x.fillText(T('The Museum'), w / 2, h - 2.5 * PPM);
        x.fillStyle = 'rgba(40,36,30,0.5)'; x.font = `${0.17 * PPM}px Georgia, serif`; x.fillText(T('{n} exhibitions open off this hall', { n: rooms.length }), w / 2, h - 2.0 * PPM); x.direction = 'inherit'; } : null) });
  }

  // --- the hall's floor (pale terrazzo, daylight pooled in the middle, each threshold's colour spilled at its door) and its ceiling (one skylight in a grid of beams)
  {
    const FP = 48, fw = Math.round(W * FP), fh = Math.round(D * FP), c = canvas(fw, fh), x = c.getContext('2d');
    x.fillStyle = '#d9d5cc'; x.fillRect(0, 0, fw, fh);
    const day = x.createRadialGradient(fw / 2, fh / 2, 0, fw / 2, fh / 2, fw * 0.6); day.addColorStop(0, 'rgba(255,255,255,0.3)'); day.addColorStop(1, 'rgba(90,76,60,0.16)'); x.fillStyle = day; x.fillRect(0, 0, fw, fh);
    for (let i = 0; i < 9000; i++) { const t = Math.random(); x.fillStyle = t < 0.4 ? 'rgba(255,255,255,0.35)' : t < 0.8 ? 'rgba(80,70,60,0.18)' : 'rgba(190,160,130,0.25)'; x.fillRect(Math.random() * fw, Math.random() * fh, 1 + Math.random() * 2, 1 + Math.random() * 2); }
    for (const d of doors) {
      x.save(); x.translate((d.c[0] - X0) * FP, (d.c[1] - Z0) * FP); x.scale(MOUTH * 1.15 * FP, MOUTH * 1.15 * FP);
      const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, rgba(d.room.colour, 0.5)); g.addColorStop(0.5, rgba(d.room.colour, 0.18)); g.addColorStop(1, rgba(d.room.colour, 0));
      x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore();
    }
    rect('hall-floor', 'wall', [X0, Z0], [X1, Z1], 0.003, true, jpg(c, 0.9));
    const cw = 800, ch = Math.round(800 * D / W), cc = canvas(cw, ch), y = cc.getContext('2d');
    y.fillStyle = '#e9e6df'; y.fillRect(0, 0, cw, ch);
    const nx = 5, nz = 4, bw = 14, m = 46;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const px = m + i * (cw - 2 * m) / nx + bw / 2, pz = m + j * (ch - 2 * m) / nz + bw / 2, pw = (cw - 2 * m) / nx - bw, ph = (ch - 2 * m) / nz - bw;
      const g = y.createRadialGradient(px + pw / 2, pz + ph / 2, 0, px + pw / 2, pz + ph / 2, pw * 0.8); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#eef3f6'); y.fillStyle = g; y.fillRect(px, pz, pw, ph);
    }
    surfaces.push({ name: 'hall-ceiling', kind: 'ceiling', texture: jpg(cc, 0.95), origin: [X0, H, Z1], u: [1, 0, 0], v: [0, 0, -1], size: [W, D], normal: [0, -1, 0], openings: [] });
  }
  surfaces.push({ name: 'floor', kind: 'floor', texture: plain('#cfc9be'), tileXY: [2, 2], origin: [0, 0, 0], u: [1, 0, 0], v: [0, 0, 1], size: [TX, TZ], normal: [0, 1, 0], openings: [] });

  const roomWall = (() => { const c = canvas(64, 256), x = c.getContext('2d'); x.fillStyle = '#f4f1ec'; x.fillRect(0, 0, 64, 256);
    const t = x.createLinearGradient(0, 0, 0, 40); t.addColorStop(0, 'rgba(120,108,92,0.16)'); t.addColorStop(1, 'rgba(120,108,92,0)'); x.fillStyle = t; x.fillRect(0, 0, 64, 40);
    const b = x.createLinearGradient(0, 190, 0, 256); b.addColorStop(0, 'rgba(70,58,44,0)'); b.addColorStop(1, 'rgba(70,58,44,0.2)'); x.fillStyle = b; x.fillRect(0, 190, 64, 66);
    x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(0, 243, 64, 13); x.fillStyle = 'rgba(60,50,40,0.3)'; x.fillRect(0, 242, 64, 1.5); return jpg(c); })();
  const oak = (() => { const P = 64, w = RW * P, h = RD * P, c = canvas(w, h), x = c.getContext('2d'); x.fillStyle = '#d3bd9a'; x.fillRect(0, 0, w, h);
    for (let k = 0; k < h; k += 0.18 * P) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '90,66,40'},${0.03 + Math.random() * 0.05})`; x.fillRect(0, k, w, 0.18 * P); x.fillStyle = 'rgba(80,60,40,0.14)'; x.fillRect(0, k, w, 1); }
    const e = 0.5 * P, edge = (ax, ay, bx, by, rx, ry, rw, rh) => { const g = x.createLinearGradient(ax, ay, bx, by); g.addColorStop(0, 'rgba(60,44,28,0.2)'); g.addColorStop(1, 'rgba(60,44,28,0)'); x.fillStyle = g; x.fillRect(rx, ry, rw, rh); };
    edge(0, 0, 0, e, 0, 0, w, e); edge(0, h, 0, h - e, 0, h - e, w, e); edge(0, 0, e, 0, 0, 0, e, h); edge(w, 0, w - e, 0, w - e, 0, e, h); return jpg(c, 0.9); })();

  // --- the rooms: each as the street builds it (threshold in the show's colour, three walls to hang on), turned to its side of the hall
  for (const d of doors) {
    const { i, room: r, o, P } = d, c = r.colour, R = d.r, M2 = MOUTH / 2, A0 = d.sh - RW / 2, A1 = d.sh + RW / 2;     // (the room runs from A0 to A1 across, the door's middle at 0)
    wall(`th${i}l`, ...P(-M2, VD / 2), R[0], R[1], VD, { h: DOOR_H, tex: plain(shade(c, 0.8)) });
    wall(`th${i}r`, ...P(M2, VD / 2), -R[0], -R[1], VD, { h: DOOR_H, tex: plain(shade(c, 0.92)) });
    rect(`th${i}-ceil`, 'ceiling', P(-M2, 0), P(M2, VD), DOOR_H, false, plain(shade(c, 0.96)));
    rect(`th${i}-floor`, 'wall', P(-M2, 0), P(M2, VD), 0.006, true, plain(shade(c, 0.88)));
    const rimTex = plain(shade(c, 0.7));
    const rim = (nm, a0, a1, y0, y1) => { const q = P(a0, -0.012); surfaces.push({ name: `rim${i}${nm}`, kind: 'wall', texture: rimTex, origin: [q[0], y1, q[1]], u: [R[0], 0, R[1]], v: [0, -1, 0], size: [a1 - a0, y1 - y0], normal: [-o[0], 0, -o[1]], openings: [] }); };
    rim('l', -M2 - RIM, -M2, 0, DOOR_H + RIM); rim('r', M2, M2 + RIM, 0, DOOR_H + RIM); rim('t', -M2 - RIM, M2 + RIM, DOOR_H, DOOR_H + RIM);
    rect(`r${i}-floor`, 'wall', P(A0, VD), P(A1, VD + RD), 0.004, true, oak);
    rect(`r${i}-ceil`, 'ceiling', P(A0, VD), P(A1, VD + RD), RH, false, plain('#f7f4ee'));
    wall(`r${i}-front`, ...P(d.sh, VD), o[0], o[1], RW, { holes: [[A1 - M2, A1 + M2]], h: RH, tex: roomWall });
    const runs = [wall(`r${i}-left`, ...P(A0, VD + RD / 2), R[0], R[1], RD, { h: RH, tex: roomWall }), wall(`r${i}-back`, ...P(d.sh, VD + RD), -o[0], -o[1], RW, { h: RH, tex: roomWall }), wall(`r${i}-right`, ...P(A1, VD + RD / 2), -R[0], -R[1], RD, { h: RH, tex: roomWall })];
    const put = (work, wm, hm, run, ac, y) => hangAt(work, wm, hm, run.at(ac), run.n, y, r.labels ? { side: ac + wm / 2 + 0.55 > run.len ? -1 : 1,
      lines: [work.title, [work.artist && (work.artist.name || work.artist), work.year].filter(Boolean).join(', '), work.medium || '', work.note || ''].filter(Boolean) } : null);
    // the Desk's hang (s = metres along the left, back and right walls as seen from the door; y = the height of the work's middle), else the automatic one
    const manual = r.works.filter(w => w.s != null), autoW = r.works.filter(w => w.s == null).slice(0, 8);
    for (const work of manual) {
      const sz = await sizeOf({ ...work, image: thumbOf(work) }, src), [wm, hm] = streetFit(sz.w, sz.h).map(v => v / 100);
      const k = work.s < RD ? 0 : work.s < RD + RW ? 1 : 2, a0 = k === 0 ? 0 : k === 1 ? RD : RD + RW;
      put(work, wm, hm, runs[k], Math.min(Math.max(work.s - a0, wm / 2 + 0.1), runs[k].len - wm / 2 - 0.1), work.y != null ? work.y : 1.45);
    }
    for (const p of r.plinths || []) {
      const key = PLINTHS[p.size] ? p.size : 'm', ob = (r.objects || {})[p.work], q = P(Math.min(Math.max(p.x, 0.5), RW - 0.5) + A0, VD + Math.min(Math.max(p.z, 0.5), RD - 0.5));
      plinthsOut.push({ id: `${i}-${p.id}`, x: q[0], z: q[1], size: PLINTHS[key], key, work: p.work || null, obj: ob ? { id: ob.id, title: ob.title, image: ob.image, w: ob.w, h: ob.h } : null });
    }
    if (r.text) {
      const lines = String(r.text).split(/\n+/).join(' ').match(/.{1,46}(\s|$)/g) || [];
      const cv = canvas(640, 520), x = cv.getContext('2d'); x.fillStyle = 'rgba(250,248,244,0.97)'; x.fillRect(0, 0, 640, 520); x.fillStyle = 'rgba(40,36,30,0.9)'; x.textBaseline = 'top';
      x.font = 'italic 600 34px Georgia, serif'; x.fillText(String(r.title).slice(0, 30), 30, 28); x.font = '400 20px Georgia, serif';
      if (r.curator) { x.fillStyle = 'rgba(40,36,30,0.55)'; x.fillText(T('Curated by {name}', { name: r.curator }), 30, 78); x.fillStyle = 'rgba(40,36,30,0.9)'; }
      lines.slice(0, 11).forEach((ln, k) => x.fillText(ln.trim(), 30, 122 + k * 32));
      const q = P(M2 + 2.3 < A1 ? M2 + 2.1 : -M2 - 0.5, VD + 0.012);      // (beside the door, on the side that has the wall for it)
      surfaces.push({ name: `r${i}-intro`, kind: 'wall', texture: jpg(cv, 0.92), origin: [q[0], 2.6, q[1]], u: [-R[0], 0, -R[1]], v: [0, -1, 0], size: [1.6, 1.3], normal: [o[0], 0, o[1]], openings: [] });
    }
    const sized = await Promise.all(autoW.map(async work => { const s = await sizeOf({ ...work, image: thumbOf(work) }, src), k = Math.min(1, 140 / Math.max(s.w, s.h)); return { work, w: s.w * k, h: s.h * k }; }));
    const GAP = 0.5, MG = 0.7, bucket = runs.map(() => []);
    let ri = 0;
    for (const s of sized) {
      while (ri < runs.length && bucket[ri].reduce((t, q) => t + q.w / 100 + GAP, 0) + s.w / 100 > runs[ri].len - 2 * MG) ri++;
      if (ri >= runs.length) break;
      bucket[ri].push(s);
    }
    bucket.forEach((items, k) => {
      if (!items.length) return;
      const run = runs[k], total = items.reduce((t, q) => t + q.w / 100, 0), g = (run.len - total) / (items.length + 1);
      let a = g;
      for (const s of items) { const wm = s.w / 100, hm = s.h / 100; put(s.work, wm, hm, run, a + wm / 2, Math.min(Math.max(1.45, hm / 2 + 0.5), RH - hm / 2 - 0.5)); a += wm + g; }
    });
  }

  // --- in the hall: single works. One from each exhibition (its first), on the north wall between the two doors ahead and on the
  //     two faces of each coulisse, the exhibition's name beside it; and the exhibitions' objects (up to three) on plinths
  const stands = [{ id: 'hall-a', x: X0 + 5.6, z: Z0 + 10.6, len: 3.6, rot: 0, h: 2.8 }, { id: 'hall-b', x: X0 + 14.4, z: Z0 + 6.6, len: 3.6, rot: 0, h: 2.8 }];
  const faces = standWalls(stands), face = (() => { const c = canvas(256, 256), x = c.getContext('2d'); x.fillStyle = '#f6f4ef'; x.fillRect(0, 0, 256, 256);
    const b = x.createLinearGradient(0, 200, 0, 256); b.addColorStop(0, 'rgba(70,58,44,0)'); b.addColorStop(1, 'rgba(70,58,44,0.16)'); x.fillStyle = b; x.fillRect(0, 200, 256, 56); return jpg(c); })();
  for (const f of faces) surfaces.push({ name: f.name, kind: 'wall', stand: f.stand, texture: face, origin: f.origin, u: f.u, v: [0, -1, 0], size: [f.len, f.h], normal: f.normal, openings: [] });
  for (const s of stands) solids.push([s.x - s.len / 2, s.z, s.x + s.len / 2, s.z]);
  const mid = f => [f.origin[0] + f.u[0] * f.len / 2, f.origin[2] + f.u[2] * f.len / 2];
  const spots = [{ p: [CX, Z0], n: [0, 1], max: 250, y: 1.85 }, ...[0, 2, 1, 3].map(k => ({ p: mid(faces[k]), n: [faces[k].normal[0], faces[k].normal[2]], max: 150, y: 1.5 }))];
  const heralds = rooms.map(r => ({ r, w: r.works.find(w => w.image) })).filter(q => q.w).slice(0, spots.length);
  for (const [k, q] of heralds.entries()) {
    const sp = spots[k], s = await sizeOf({ ...q.w, image: thumbOf(q.w) }, src), f = Math.min(sp.max / Math.max(s.w, s.h), k === 0 ? 3 : 1.6);
    hangAt(q.w, s.w * f / 100, s.h * f / 100, sp.p, sp.n, sp.y, { lines: [q.w.title, [q.w.artist && (q.w.artist.name || q.w.artist), q.w.year].filter(Boolean).join(', '), 'In: ' + q.r.title].filter(Boolean) });
  }
  const objs = rooms.flatMap(r => Object.values(r.objects || {}).slice(0, 1)).slice(0, 3), at = [[CX, CZ + 0.4], [X0 + 15.2, Z0 + 12.2], [X0 + 4.8, Z0 + 4.6]];
  objs.forEach((ob, k) => plinthsOut.push({ id: 'hall-p' + k, x: at[k][0], z: at[k][1], size: PLINTHS.m, key: 'm', work: ob.id, obj: { id: ob.id, title: ob.title, image: ob.image, w: ob.w, h: ob.h } }));

  const spec = {
    version: 2, title: T('The Museum'), source: T('Open Studio museum'), virtual: true, ordered: true, far: 60, noSpots: true,
    baked: { kind: 'white-cube', plates: [] }, plinthRoom: { h: H },
    room: { x0: 0, x1: TX, z0: 0, z1: TZ, height: H }, surfaces, works, labelAtlas: takeLabels(LQ), views: [], floorReflect: [0, 0], solids,
    stands: stands.map(s => ({ ...s, kind: 'stand', t: STAND.t })),
    start: { pos: [CX, Z1 - 1.1], look: [CX, Z0] },
    ...(plinthsOut.length ? { plinths: plinthsOut } : {}),
  };
  if (opts.focus != null && doors[opts.focus]) { const d = doors[opts.focus]; spec.start = { pos: d.P(0, -3.2), look: d.P(0, 3) }; }
  return { spec, size: [W, D] };
}

// =====================================================================================================================
// The Cluster (16.11): the owner chose it from studio/design/museum-open/ ("an open museum, not a street, not a hall with doors").
// A trial behind a switch (open the app with ?cluster; the street stays the default until the owner says). There is no building
// round the visitor: they land on a plaza of pale terrazzo in a garden, with freestanding walls and (when an exhibition has
// objects) plinths each carrying ONE work, the first of an exhibition; and the exhibitions are houses, each of its own height
// and finish, each turned a little differently, on two rings of different radius so no two stand in line. Each house is the
// street's room (same walls, same hang, same plinths and words), so nothing changes on the Desk; a house's way in has its
// colour as a threshold and its title above it.
// =====================================================================================================================
const CL = { C: [60, 60], PLAZA: 12, RAD: [12.5, 16.2], JIT: [6, -7, 5, -6, 7, -5, 6, -6], RH: [4.2, 4.0, 4.4, 4.5, 4.2, 4.4, 4.0, 4.5] };
// where the eight houses stand: round the plaza, leaving the south open (the way in), the slots filling from the two ahead of the way in outward
export function clusterLayout() {
  const A = Array.from({ length: 8 }, (_, k) => k === 7 ? 405 : 135 + k * 270 / 7), order = [3, 4, 2, 5, 1, 6, 0, 7];
  return order.map((j, slot) => {
    const base = A[j] * Math.PI / 180, phi = (A[j] + CL.JIT[j]) * Math.PI / 180, rho = CL.RAD[j % 2];
    const o = [Math.cos(phi), Math.sin(phi)];
    return { slot, j, c: [CL.C[0] + rho * Math.cos(base), CL.C[1] + rho * Math.sin(base)], o, r: [-o[1], o[0]] };
  });
}
export async function buildCluster(rooms, src, thumbOf = w => w.image, opts = {}) {
  const { RD, RW, VD, MOUTH, DOOR_H, RIM } = SH, [CX, CZ] = CL.C, TOT = 170, env = envFor(opts.hour);
  rooms = rooms.slice(0, 8);
  const surfaces = [], solids = [], works = [], plinthsOut = [], flat = new Map();
  const plain = c => { if (!flat.has(c)) { const cv = canvas(4, 4), x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 4, 4); flat.set(c, cv.toDataURL('image/png')); } return flat.get(c); };
  const noise = (x, w, h, count, a) => { for (let i = 0; i < count; i++) { const v = Math.random() < 0.5 ? 255 : 0; x.fillStyle = `rgba(${v},${v},${v},${Math.random() * a})`; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 1.5, 1 + Math.random() * 1.5); } };
  const wall = (name, cx, cz, nx, nz, len, o = {}) => {
    const ux = nz, uz = -nx, x = cx - ux * len / 2, z = cz - uz * len / 2, holes = o.holes || [], h = o.h || 3.8;
    surfaces.push({ name, kind: 'wall', texture: o.tex, origin: [x, h, z], u: [ux, 0, uz], v: [0, -1, 0], size: [len, h], normal: [nx, 0, nz],
      openings: holes.map(([a, b, sill, top]) => ({ from: a, to: b, height: top || DOOR_H, sill: sill || 0, arch: false, depth: 0.25, through: true, bare: true })) });
    if (o.noSolid) return { n: [nx, nz], len, at: s => [x + ux * s, z + uz * s] };
    let a = 0; for (const [f, t] of [...holes.filter(q => !q[2]), [len, len]].sort((p, q) => p[0] - q[0])) { if (f > a + 0.01) solids.push([x + ux * a, z + uz * a, x + ux * f, z + uz * f]); a = Math.max(a, t); }
    for (const q of holes.filter(q => q[2])) solids.push([x + ux * q[0], z + uz * q[0], x + ux * q[1], z + uz * q[1]]);       // (a window is not a way through)
    return { n: [nx, nz], len, at: s => [x + ux * s, z + uz * s] };
  };
  // a flat rectangle on the ground or ceiling, on a house's own axes: from P(a0, b0), a along r, b along o
  const orect = (name, kind, P, R, o, a0, a1, b0, b1, y, up, tex) => { const q = P(a0, b0);
    surfaces.push({ name, kind, texture: tex, origin: [q[0], y, q[1]], u: [R[0], 0, R[1]], v: [o[0], 0, o[1]], size: [a1 - a0, b1 - b0], normal: [0, up ? 1 : -1, 0], openings: [] }); };
  const rect = (name, kind, a, b, y, up, tex) => { const x = Math.min(a[0], b[0]), z = Math.min(a[1], b[1]), w = Math.abs(b[0] - a[0]), d = Math.abs(b[1] - a[1]);
    surfaces.push({ name, kind, texture: tex, origin: [x, y, up ? z : z + d], u: [1, 0, 0], v: up ? [0, 0, 1] : [0, 0, -1], size: [w, d], normal: [0, up ? 1 : -1, 0], openings: [] }); };
  const LQ = [];      // this room's wall labels, drawn into ONE atlas (one draw) when the room is done (M8)
  const plate = (name, lines, cx, cy, cz, N, w, h) => addLabel(LQ, lines, cx, cy, cz, N, w, h);
  const hangAt = (work, wm, hm, p, n, y, label) => {
    const N = [n[0], 0, n[1]], off = 0.039, ux = N[2], uz = -N[0];
    works.push({ id: work.slug || work.id, work: work.title, image: work.image, imageSmall: thumbOf(work), ...(work.full ? { imageFull: work.full } : {}), size: [wm * 100, hm * 100], measured: [wm * 100, hm * 100],
      centre: [p[0] + N[0] * off, y, p[1] + N[2] * off], axes: [[N[2], 0, -N[0]], [0, 1, 0], N], depth: 0.035, lightScale: 1, ...frameOf(work) });
    if (label) { const d = (label.side || 1) * (wm / 2 + 0.3);
      plate(`lab${works.length}`, labelLines(label.lines, work, wm, hm), p[0] + ux * d + N[0] * 0.012, 1.4, p[1] + uz * d + N[2] * 0.012, N, 0.4, 0.28); }
  };

  // --- the garden (the 'floor': the grass, drawn once, wide) and the plaza (pale terrazzo, a darker border, daylight pooled in the middle)
  {
    const g = canvas(256, 256), x = g.getContext('2d'); x.fillStyle = '#9fb27f'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5200; i++) { const t = Math.random(); x.fillStyle = t < 0.5 ? 'rgba(255,255,230,0.12)' : t < 0.85 ? 'rgba(60,90,40,0.14)' : 'rgba(140,120,70,0.14)'; x.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 2); }
    const lite = (x, w, h) => { x.save(); x.globalCompositeOperation = 'multiply'; x.fillStyle = `rgb(${env.tint.map(v => Math.round(255 * v))})`; x.fillRect(0, 0, w, h); x.restore(); };
    lite(x, 256, 256);
    surfaces.push({ name: 'floor', kind: 'floor', texture: jpg(g, 0.9), tileXY: [4, 4], origin: [CX - TOT / 2, -0.05, CZ - TOT / 2], u: [1, 0, 0], v: [0, 0, 1], size: [TOT, TOT], normal: [0, 1, 0], openings: [] });
    const PZ = CL.PLAZA, FP = 36, fw = Math.round(2 * PZ * FP), c = canvas(fw, fw), y = c.getContext('2d');
    y.fillStyle = '#d9d5cc'; y.fillRect(0, 0, fw, fw);
    const day = y.createRadialGradient(fw / 2, fw / 2, 0, fw / 2, fw / 2, fw * 0.62); day.addColorStop(0, 'rgba(255,255,255,0.32)'); day.addColorStop(1, 'rgba(90,76,60,0.14)'); y.fillStyle = day; y.fillRect(0, 0, fw, fw);
    for (let i = 0; i < 16000; i++) { const t = Math.random(); y.fillStyle = t < 0.4 ? 'rgba(255,255,255,0.35)' : t < 0.8 ? 'rgba(80,70,60,0.18)' : 'rgba(190,160,130,0.25)'; y.fillRect(Math.random() * fw, Math.random() * fw, 1 + Math.random() * 2, 1 + Math.random() * 2); }
    y.strokeStyle = 'rgba(80,70,60,0.22)'; y.lineWidth = 2; for (let k = 0; k <= 8; k++) { const p = k * fw / 8; y.beginPath(); y.moveTo(p, 0); y.lineTo(p, fw); y.moveTo(0, p); y.lineTo(fw, p); y.stroke(); }
    y.strokeStyle = 'rgba(70,60,50,0.4)'; y.lineWidth = 8; y.strokeRect(4, 4, fw - 8, fw - 8);
    lite(y, fw, fw);
    rect('plaza', 'wall', [CX - PZ, CZ - PZ], [CX + PZ, CZ + PZ], 0.003, true, jpg(c, 0.9));
  }
  const tints = ['#f4f1ec', '#cfcdc8', '#e8dccb', '#f1efe9', '#c9a690', '#e4e8e2', '#d8d3c8', '#f4f1ec'];     // the houses' walls: white, concrete, sand, ... (their own finish, not one tone)
  const wallTex = (hex, dark) => { const c = canvas(64, 256), x = c.getContext('2d'); x.fillStyle = hex; x.fillRect(0, 0, 64, 256);
    const t = x.createLinearGradient(0, 0, 0, 40); t.addColorStop(0, 'rgba(120,108,92,0.16)'); t.addColorStop(1, 'rgba(120,108,92,0)'); x.fillStyle = t; x.fillRect(0, 0, 64, 40);
    const b = x.createLinearGradient(0, 190, 0, 256); b.addColorStop(0, 'rgba(70,58,44,0)'); b.addColorStop(1, 'rgba(70,58,44,0.2)'); x.fillStyle = b; x.fillRect(0, 190, 64, 66);
    x.fillStyle = 'rgba(255,255,255,0.3)'; x.fillRect(0, 243, 64, 13); x.fillStyle = 'rgba(60,50,40,0.3)'; x.fillRect(0, 242, 64, 1.5); if (dark) noise(x, 64, 256, 500, 0.08); return jpg(c); };
  const floorTex = k => { const P = 64, w = RW * P, h = RD * P, c = canvas(w, h), x = c.getContext('2d');
    if (k === 0) { x.fillStyle = '#d3bd9a'; x.fillRect(0, 0, w, h); for (let q = 0; q < h; q += 0.18 * P) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '90,66,40'},${0.03 + Math.random() * 0.05})`; x.fillRect(0, q, w, 0.18 * P); x.fillStyle = 'rgba(80,60,40,0.14)'; x.fillRect(0, q, w, 1); } }
    else if (k === 1) { x.fillStyle = '#a8a6a0'; x.fillRect(0, 0, w, h); noise(x, w, h, 6000, 0.12); x.strokeStyle = 'rgba(60,58,54,0.18)'; for (let q = 0; q <= w; q += 2 * P) { x.beginPath(); x.moveTo(q, 0); x.lineTo(q, h); x.stroke(); } }
    else { x.fillStyle = '#e1d6c2'; x.fillRect(0, 0, w, h); for (let q = 0; q < h; q += 0.3 * P) { x.fillStyle = `rgba(255,255,255,${0.04 + Math.random() * 0.06})`; x.fillRect(0, q, w, 0.3 * P); } }
    const e = 0.5 * P, edge = (ax, ay, bx, by, rx, ry, rw, rh) => { const g = x.createLinearGradient(ax, ay, bx, by); g.addColorStop(0, 'rgba(60,44,28,0.2)'); g.addColorStop(1, 'rgba(60,44,28,0)'); x.fillStyle = g; x.fillRect(rx, ry, rw, rh); };
    edge(0, 0, 0, e, 0, 0, w, e); edge(0, h, 0, h - e, 0, h - e, w, e); edge(0, 0, e, 0, 0, 0, e, h); edge(w, 0, w - e, 0, w - e, 0, e, h); return jpg(c, 0.9); };
  const sky = (() => { const c = canvas(256, 192), x = c.getContext('2d'); x.fillStyle = '#e9e7e1'; x.fillRect(0, 0, 256, 192); x.fillStyle = '#ffffff'; x.fillRect(40, 34, 176, 124);
    const g = x.createRadialGradient(128, 96, 0, 128, 96, 120); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(220,226,230,0.5)'); x.fillStyle = g; x.fillRect(40, 34, 176, 124); return jpg(c); })();

  // --- the houses: each as the street builds its room (a porch in the show's colour, three walls to hang on), turned to its own place
  const places = clusterLayout();
  for (const [i, r] of rooms.entries()) {
    const d = places[i], { o, c } = d, R = d.r, P = (a, b) => [c[0] + R[0] * a + o[0] * b, c[1] + R[1] * a + o[1] * b];
    const col = r.colour, M2 = MOUTH / 2, A0 = -RW / 2, A1 = RW / 2, rh = CL.RH[i], dark = i === 1 || i === 4, fl = i % 3, ft = tints[d.j];
    const roomWall = wallTex(dark ? '#8d8b85' : ft, dark), ceil = i % 2 === 0 ? sky : plain('#f7f4ee');
    wall(`th${i}l`, ...P(-M2, VD / 2), R[0], R[1], VD, { h: DOOR_H, tex: plain(tintHex(shade(col, 0.8), env)) });
    wall(`th${i}r`, ...P(M2, VD / 2), -R[0], -R[1], VD, { h: DOOR_H, tex: plain(tintHex(shade(col, 0.92), env)) });
    orect(`th${i}-ceil`, 'ceiling', P, R, o, -M2, M2, 0, VD, DOOR_H, false, plain(shade(col, 0.96)));
    orect(`th${i}-floor`, 'wall', P, R, o, -M2, M2, 0, VD, 0.006, true, plain(shade(col, 0.88)));
    const rimTex = plain(tintHex(shade(col, 0.7), env));
    const rim = (nm, a0, a1, y0, y1) => { const q = P(a0, -0.012); surfaces.push({ name: `rim${i}${nm}`, kind: 'wall', texture: rimTex, origin: [q[0], y1, q[1]], u: [R[0], 0, R[1]], v: [0, -1, 0], size: [a1 - a0, y1 - y0], normal: [-o[0], 0, -o[1]], openings: [] }); };
    rim('l', -M2 - RIM, -M2, 0, DOOR_H + RIM); rim('r', M2, M2 + RIM, 0, DOOR_H + RIM); rim('t', -M2 - RIM, M2 + RIM, DOOR_H, DOOR_H + RIM);
    orect(`r${i}-floor`, 'wall', P, R, o, A0, A1, VD, VD + RD, 0.004, true, floorTex(fl));
    orect(`r${i}-ceil`, 'ceiling', P, R, o, A0, A1, VD, VD + RD, rh, false, ceil);
    const WIN = [[0.55, 2.05, 0.9, 3.0], [5.95, 7.45, 0.9, 3.0]];                       // (two windows, either side of the way in: the visitor looks out at the plaza)
    wall(`r${i}-front`, ...P(0, VD), o[0], o[1], RW, { holes: [[A1 - M2, A1 + M2], ...WIN], h: rh, tex: roomWall });
    const runs = [wall(`r${i}-left`, ...P(A0, VD + RD / 2), R[0], R[1], RD, { h: rh, tex: roomWall }), wall(`r${i}-back`, ...P(0, VD + RD), -o[0], -o[1], RW, { h: rh, tex: roomWall }), wall(`r${i}-right`, ...P(A1, VD + RD / 2), -R[0], -R[1], RD, { h: rh, tex: roomWall })];
    { const sk = plain(tintHex(dark ? '#7d7b76' : ft, env)), W0 = [[0, VD, o[0], o[1], RW, [[A1 - M2, A1 + M2], ...WIN], 0], [0, VD + RD, -o[0], -o[1], RW, [], 0], [A0, VD + RD / 2, R[0], R[1], RD, [], 0], [A1, VD + RD / 2, -R[0], -R[1], RD, [], 0]];
      for (const [k, [a, b, nx, nz, len, holes]] of W0.entries()) { const q = P(a, b); wall(`r${i}-skin${k}`, q[0] - nx * 0.03, q[1] - nz * 0.03, -nx, -nz, len, { h: rh, tex: sk, noSolid: true, holes: holes.map(([f, t, sl, tp]) => [f, t, sl, tp]) }); } }
    // its title, above the way in, on the face that looks at the plaza
    { const cv = canvas(1024, 256), x = cv.getContext('2d'); x.fillStyle = dark ? '#8d8b85' : ft; x.fillRect(0, 0, 1024, 256);
      x.fillStyle = dark ? 'rgba(250,248,244,0.95)' : 'rgba(40,36,30,0.88)'; x.textAlign = 'center'; x.textBaseline = 'middle'; let fs = 120, t = r.title; x.font = `500 ${fs}px Georgia, serif`; while (x.measureText(t).width > 940 && fs > 24) { fs -= 4; x.font = `500 ${fs}px Georgia, serif`; }
      x.fillText(t, 512, 108); x.fillStyle = col; x.fillRect(512 - 90, 190, 180, 8); const q = P(0, VD - 0.01), th = Math.min(0.8, rh - DOOR_H - RIM - 0.2), y1 = DOOR_H + RIM + 0.1 + th;
      surfaces.push({ name: `r${i}-title`, kind: 'wall', texture: jpg(cv, 0.92), origin: [q[0] - R[0] * 1.8, y1, q[1] - R[1] * 1.8], u: [R[0], 0, R[1]], v: [0, -1, 0], size: [3.6, th], normal: [-o[0], 0, -o[1]], openings: [] }); }
    const put = (work, wm, hm, run, ac, y) => hangAt(work, wm, hm, run.at(ac), run.n, y, r.labels ? { side: ac + wm / 2 + 0.55 > run.len ? -1 : 1,
      lines: [work.title, [work.artist && (work.artist.name || work.artist), work.year].filter(Boolean).join(', '), work.medium || '', work.note || ''].filter(Boolean) } : null);
    const manual = r.works.filter(w => w.s != null), autoW = r.works.filter(w => w.s == null).slice(0, 8);
    for (const work of manual) {
      const sz = await sizeOf({ ...work, image: thumbOf(work) }, src), [wm, hm] = streetFit(sz.w, sz.h).map(v => v / 100);
      const k = work.s < RD ? 0 : work.s < RD + RW ? 1 : 2, a0 = k === 0 ? 0 : k === 1 ? RD : RD + RW;
      put(work, wm, hm, runs[k], Math.min(Math.max(work.s - a0, wm / 2 + 0.1), runs[k].len - wm / 2 - 0.1), work.y != null ? work.y : 1.45);
    }
    for (const p of r.plinths || []) {
      const key = PLINTHS[p.size] ? p.size : 'm', ob = (r.objects || {})[p.work], q = P(Math.min(Math.max(p.x, 0.5), RW - 0.5) + A0, VD + Math.min(Math.max(p.z, 0.5), RD - 0.5));
      plinthsOut.push({ id: `${i}-${p.id}`, x: q[0], z: q[1], size: PLINTHS[key], key, work: p.work || null, obj: ob ? { id: ob.id, title: ob.title, image: ob.image, w: ob.w, h: ob.h } : null });
    }
    if (r.text) {
      const lines = String(r.text).split(/\n+/).join(' ').match(/.{1,46}(\s|$)/g) || [];
      const cv = canvas(640, 520), x = cv.getContext('2d'); x.fillStyle = 'rgba(250,248,244,0.97)'; x.fillRect(0, 0, 640, 520); x.fillStyle = 'rgba(40,36,30,0.9)'; x.textBaseline = 'top';
      x.font = 'italic 600 34px Georgia, serif'; x.fillText(String(r.title).slice(0, 30), 30, 28); x.font = '400 20px Georgia, serif';
      if (r.curator) { x.fillStyle = 'rgba(40,36,30,0.55)'; x.fillText(T('Curated by {name}', { name: r.curator }), 30, 78); x.fillStyle = 'rgba(40,36,30,0.9)'; }
      lines.slice(0, 11).forEach((ln, k) => x.fillText(ln.trim(), 30, 122 + k * 32));
      const q = P(M2 + 2.3 < A1 ? M2 + 2.1 : -M2 - 0.5, VD + 0.012);
      surfaces.push({ name: `r${i}-intro`, kind: 'wall', texture: jpg(cv, 0.92), origin: [q[0], 2.6, q[1]], u: [-R[0], 0, -R[1]], v: [0, -1, 0], size: [1.6, 1.3], normal: [o[0], 0, o[1]], openings: [] });
    }
    const sized = await Promise.all(autoW.map(async work => { const s = await sizeOf({ ...work, image: thumbOf(work) }, src), k = Math.min(1, 140 / Math.max(s.w, s.h)); return { work, w: s.w * k, h: s.h * k }; }));
    const GAP = 0.5, MG = 0.7, bucket = runs.map(() => []);
    let ri = 0;
    for (const s of sized) {
      while (ri < runs.length && bucket[ri].reduce((t, q) => t + q.w / 100 + GAP, 0) + s.w / 100 > runs[ri].len - 2 * MG) ri++;
      if (ri >= runs.length) break;
      bucket[ri].push(s);
    }
    bucket.forEach((items, k) => {
      if (!items.length) return;
      const run = runs[k], total = items.reduce((t, q) => t + q.w / 100, 0), g = (run.len - total) / (items.length + 1);
      let a = g;
      for (const s of items) { const wm = s.w / 100, hm = s.h / 100; put(s.work, wm, hm, run, a + wm / 2, Math.min(Math.max(1.45, hm / 2 + 0.5), rh - hm / 2 - 0.5)); a += wm + g; }
    });
  }

  // --- on the plaza: three freestanding walls at their own angles, the first work of each exhibition on their faces (the name beside it);
  //     and the exhibitions' objects (up to three) on plinths
  const stands = [{ id: 'pl-a', x: CX - 4.2, z: CZ + 2.4, len: 4, rot: 14, h: 2.8 }, { id: 'pl-b', x: CX + 3.6, z: CZ - 0.6, len: 4, rot: -22, h: 2.8 }, { id: 'pl-c', x: CX - 0.5, z: CZ - 6.2, len: 3.6, rot: 8, h: 2.8 }];
  const faces = standWalls(stands), face = (() => { const c = canvas(256, 256), x = c.getContext('2d'); x.fillStyle = tintHex('#f6f4ef', { tint: env.tint.map(v => Math.pow(v, 0.55)) }); x.fillRect(0, 0, 256, 256);
    const b = x.createLinearGradient(0, 200, 0, 256); b.addColorStop(0, 'rgba(70,58,44,0)'); b.addColorStop(1, 'rgba(70,58,44,0.16)'); x.fillStyle = b; x.fillRect(0, 200, 256, 56); return jpg(c); })();
  for (const f of faces) surfaces.push({ name: f.name, kind: 'wall', stand: f.stand, texture: face, origin: f.origin, u: f.u, v: [0, -1, 0], size: [f.len, f.h], normal: f.normal, openings: [] });
  for (const s of stands) { const a = s.rot * Math.PI / 180; solids.push([s.x - Math.cos(a) * s.len / 2, s.z - Math.sin(a) * s.len / 2, s.x + Math.cos(a) * s.len / 2, s.z + Math.sin(a) * s.len / 2]); }
  const mid = f => [f.origin[0] + f.u[0] * f.len / 2, f.origin[2] + f.u[2] * f.len / 2];
  const spots = [4, 0, 2, 5, 1, 3].map(k => ({ p: mid(faces[k]), n: [faces[k].normal[0], faces[k].normal[2]], max: 150, y: 1.5 }));
  const heralds = rooms.map(r => ({ r, w: r.works.find(w => w.image) })).filter(q => q.w).slice(0, spots.length);
  for (const [k, q] of heralds.entries()) {
    const sp = spots[k], s = await sizeOf({ ...q.w, image: thumbOf(q.w) }, src), f = Math.min(sp.max / Math.max(s.w, s.h), 1.6);
    hangAt(q.w, s.w * f / 100, s.h * f / 100, sp.p, sp.n, sp.y, { lines: [q.w.title, [q.w.artist && (q.w.artist.name || q.w.artist), q.w.year].filter(Boolean).join(', '), 'In: ' + q.r.title].filter(Boolean) });
  }
  const objs = rooms.flatMap(r => Object.values(r.objects || {}).slice(0, 1)).slice(0, 3), at = [[CX + 0.8, CZ + 3.8], [CX + 6.4, CZ + 5.4], [CX - 7.2, CZ - 1.6]];
  objs.forEach((ob, k) => plinthsOut.push({ id: 'pl-p' + k, x: at[k][0], z: at[k][1], size: PLINTHS.m, key: 'm', work: ob.id, obj: { id: ob.id, title: ob.title, image: ob.image, w: ob.w, h: ob.h } }));

  // --- history sections (wings): data, not the Desk. A section is a chain of bays that widen and rise as you walk, each open to the next
  //     through a wide opening; paintings hang at their real size (the long side as the credits say, the shape from the picture), sculpture and
  //     maquettes stand on plinths (props.js). Its door is in the plaza's south edge, facing south. Data: data/museum/sections.json
  const props = [];
  let endZ = 0;
  for (const sec of opts.sections || []) {
    const dx = CX + (sec.door.lateral || 0), dz = CZ + (sec.door.radius || 13.5), o = [0, 1], R = [-1, 0], P = (a, b) => [dx + R[0] * a + o[0] * b, dz + R[1] * a + o[1] * b];
    const cr = sec.credits || {}, bays = sec.bays, stoneTex = plain(tintHex('#c9bba3', env));
    // what the walker's frame means for a wall facing +o (u runs to -a) or -o (u runs to +a): the position along the wall of the point a
    const along = (plus, aC, len, a) => plus ? (aC + len / 2) - a : a - (aC - len / 2);
    const finish = {
      stone: () => { const c = canvas(512, 512), x = c.getContext('2d'); x.fillStyle = '#cfc4ae'; x.fillRect(0, 0, 512, 512); noise(x, 512, 512, 5000, 0.1); x.strokeStyle = 'rgba(70,60,48,0.22)'; for (let k = 0; k <= 512; k += 128) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, 512); x.moveTo(0, k); x.lineTo(512, k); x.stroke(); } return jpg(c, 0.88); },
      oak: () => floorTex(0), marble: () => { const c = canvas(512, 512), x = c.getContext('2d'); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#e6e1d6' : '#c8c3b8'; x.fillRect(i * 128, j * 128, 128, 128); } noise(x, 512, 512, 4000, 0.06); return jpg(c, 0.88); },
      slate: () => { const c = canvas(512, 512), x = c.getContext('2d'); x.fillStyle = '#5a5a58'; x.fillRect(0, 0, 512, 512); noise(x, 512, 512, 7000, 0.12); x.strokeStyle = 'rgba(20,20,20,0.3)'; for (let k = 0; k <= 512; k += 170) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, 512); x.stroke(); } return jpg(c, 0.88); },
    };
    let b0 = 0, prev = null; const sects = [];
    // its other doorways (the plan's `ways`): a side one in the bay its place falls in (kept clear of the bay's text and its ends), the back one in the middle of the last bay
    const WS = sec.ways || [], backWay = WS.some(g => g.wall === 'back'), totLen = bays.reduce((t, q) => t + q.len, 0);
    for (const [i, bay] of bays.entries()) {
      const aL = bay.aL, aR = bay.aR, len = bay.len, h = bay.h, wtex = wallTex(bay.wall || '#efe9de', false), fTex = (finish[bay.floor] || finish.oak)(), b1 = b0 + len, last = i === bays.length - 1;
      const sideAt = nm => { const g = WS.find(q => q.wall === nm); if (!g) return null; const at = Math.min(Math.max(g.at, 0), totLen - 0.01); if (at < b0 || (at >= b1 && !last)) return null;
        return Math.min(Math.max(at, b0 + 1.3), b1 - 1.3); };      // (b along the wing: from the front; where the plan has it, inside its bay)
      const wL = sideAt('left'), wR = sideAt('right'), DWY = WAY.w, cut = b => [[b - DWY / 2, b + DWY / 2]];
      orect(`${sec.id}${i}-floor`, 'wall', P, R, o, aL, aR, b0, b1, 0.004, true, fTex);
      orect(`${sec.id}${i}-ceil`, 'ceiling', P, R, o, aL, aR, b0, b1, h, false, bay.sky ? sky : plain('#f5f2ec'));
      // (a wall's own s: the left wall runs with the walk (s = b - b0), the right against it (s = b1 - b); a doorway goes through the 30 cm to the stone skin, its jambs and head at that depth)
      const left = wall(`${sec.id}${i}-l`, ...P(aL, b0 + len / 2), R[0], R[1], len, { h, tex: wtex, ...(wL != null ? { holes: cut(wL - b0), depth: 0.3 } : {}) });
      const right = wall(`${sec.id}${i}-r`, ...P(aR, b0 + len / 2), -R[0], -R[1], len, { h, tex: wtex, ...(wR != null ? { holes: cut(b1 - wR), depth: 0.3 } : {}) });
      const skL = len + (last && backWay ? 0.3 : 0);      // (with a back doorway the far wall's skin stands at the full 30 cm: the side skins run on to meet it)
      for (const [nm, a, nx, nz, wb, sOf] of [['l', aL - 0.3, -R[0], -R[1], wL, b => b0 + skL - b], ['r', aR + 0.3, R[0], R[1], wR, b => b - b0]]) wall(`${sec.id}${i}-sk${nm}`, ...P(a, b0 + skL / 2), nx, nz, skL, { h, tex: stoneTex, noSolid: true, ...(wb != null ? { holes: cut(sOf(wb)) } : {}) });
      // the dividing wall at the end of this bay (or the facade, for the first): spans both bays, one opening
      const next = bays[i + 1];
      if (i === 0) {                                                       // the facade, with the way in and the title over it
        const A0 = aL, A1 = aR, aC = (A0 + A1) / 2, w = A1 - A0, dw = bay.door || 3.4, oc = (aL + aR) / 2, s0 = along(true, aC, w, oc + dw / 2), s1 = along(true, aC, w, oc - dw / 2);
        wall(`${sec.id}-facade`, ...P(aC, 0), o[0], o[1], w, { h, tex: wtex, holes: [[s0, s1]], depth: 0.3 });      // (the wing's walls are 30 cm thick: the doorway shows its jambs and head)
        wall(`${sec.id}-facade-sk`, ...P(aC, -0.3), -o[0], -o[1], w + 0.6, { h, tex: stoneTex, noSolid: true, holes: [[along(false, aC, w + 0.6, oc - dw / 2), along(false, aC, w + 0.6, oc + dw / 2)]] });
        const cv = canvas(1024, 256), x = cv.getContext('2d'); x.fillStyle = tintHex('#c9bba3', { tint: [1, 1, 1] }); x.fillRect(0, 0, 1024, 256); x.fillStyle = 'rgba(40,36,30,0.9)'; x.textAlign = 'center'; x.textBaseline = 'middle';
        let fs = 120, t = sec.title; x.font = `500 ${fs}px Georgia, serif`; while (x.measureText(t).width > 940 && fs > 24) { fs -= 4; x.font = `500 ${fs}px Georgia, serif`; } x.fillText(t, 512, 100);
        x.font = '400 46px Georgia, serif'; x.fillStyle = 'rgba(40,36,30,0.62)'; x.fillText(sec.years || '', 512, 200);
        const q = P(oc, -0.31), th = Math.min(0.9, h - DOOR_H - RIM - 0.2), y1 = DOOR_H + RIM + 0.1 + th;
        surfaces.push({ name: `${sec.id}-title`, kind: 'wall', texture: jpg(cv, 0.92), origin: [q[0] - R[0] * 1.8, y1, q[1] - R[1] * 1.8], u: [R[0], 0, R[1]], v: [0, -1, 0], size: [3.6, th], normal: [-o[0], 0, -o[1]], openings: [] });
      }
      if (next) {
        const A0 = Math.min(aL, next.aL), A1 = Math.max(aR, next.aR), aC = (A0 + A1) / 2, w = A1 - A0, lo = Math.max(aL, next.aL), hi = Math.min(aR, next.aR), oc = (lo + hi) / 2, dw = Math.min(bay.open || 5, hi - lo - 1.6);
        const H = Math.max(h, next.h), wide = next.aR - next.aL > aR - aL ? next : bay;
        wall(`${sec.id}${i}-div`, ...P(aC, len + b0), o[0], o[1], w, { h: H, tex: wallTex(next.wall || '#efe9de', false), holes: [[along(true, aC, w, oc + dw / 2), along(true, aC, w, oc - dw / 2)]], depth: 0.3 });
        { const bc = (aL + aR) / 2, bw = aR - aL; wall(`${sec.id}${i}-divb`, ...P(bc, len + b0 - 0.3), -o[0], -o[1], bw, { h, tex: wtex, noSolid: true, holes: [[along(false, bc, bw, oc - dw / 2), along(false, bc, bw, oc + dw / 2)]] }); }      // (its face toward this bay, 30 cm before the next one's: a wall with a body)
        // outside faces of the step (where one bay is wider than the other) in the plain outdoor colour, looking back at the narrower bay
        for (const [x0, x1] of [[A0, lo], [hi, A1]]) if (x1 - x0 > 0.2) { const m = (x0 + x1) / 2; wall(`${sec.id}${i}-stp${x0 > A0 ? 'r' : 'l'}`, ...P(m, b0 + len - 0.3), -o[0], -o[1], x1 - x0, { h: H, tex: stoneTex, noSolid: true }); }
        void wide;
      } else {                                                             // the last bay: a closed far wall with what comes next
        const aC = (aL + aR) / 2, w = aR - aL;
        const bg = WS.find(q => q.wall === 'back'), aW = bg ? Math.min(Math.max((bg.c[0] - dx) * R[0] + (bg.c[1] - dz) * R[1], aL + 1.3), aR - 1.3) : aC;      // (the back doorway where the plan has it, inside the last bay)
        const fw = wall(`${sec.id}-far`, ...P(aC, b1), -o[0], -o[1], w, { h, tex: wtex, ...(backWay ? { holes: cut(aW - aL), depth: 0.3 } : {}) });
        if (backWay) wall(`${sec.id}-far-sk`, ...P(aC, b1 + 0.3), o[0], o[1], w + 0.6, { h, tex: stoneTex, noSolid: true, holes: cut(aC + (w + 0.6) / 2 - aW) });      // (a way on into the hall: the far wall at the wing's 30 cm)
        else wall(`${sec.id}-far-sk`, ...P(aC, b1 + 0.03), o[0], o[1], w, { h, tex: stoneTex, noSolid: true });
        if (sec.after) { const cv = canvas(640, 260), x = cv.getContext('2d'); x.fillStyle = 'rgba(250,248,244,0.97)'; x.fillRect(0, 0, 640, 260); x.fillStyle = 'rgba(40,36,30,0.9)'; x.textBaseline = 'top'; x.font = 'italic 600 40px Georgia, serif'; x.fillText('Next: ' + sec.after, 30, 40);
          x.font = '400 24px Georgia, serif'; x.fillStyle = 'rgba(40,36,30,0.6)'; if (isHe) { x.direction = 'rtl'; x.textAlign = 'right'; x.fillText(T('A new wing opens here.'), 610, 110); x.direction = 'inherit'; x.textAlign = 'left'; } else x.fillText('A new wing opens here.', 30, 110);
          const c = fw.at(aW - aL), u = [fw.n[1], 0, -fw.n[0]]; surfaces.push({ name: `${sec.id}-next`, kind: 'wall', texture: jpg(cv, 0.92), origin: [c[0] + fw.n[0] * 0.012 - u[0] * 1.6, backWay ? Math.min(h - 0.3, WAY.h + 0.25 + 1.3) : 2.7, c[1] + fw.n[1] * 0.012 - u[2] * 1.6], u, v: [0, -1, 0], size: [3.2, 1.3], normal: [fw.n[0], 0, fw.n[1]], openings: [] }); }      // (over the doorway when there is one)
      }
      // the bay's wall text, beside the way in, on the left wall
      const ps = wL != null && wL - b0 - DWY / 2 < 1.9 + 0.8 + 0.3 ? wL - b0 + DWY / 2 + 1.1 : Math.min(1.9, len / 2);      // (beside the way in, or just past a doorway there)
      { const cv = canvas(640, 520), x = cv.getContext('2d'); x.fillStyle = 'rgba(250,248,244,0.97)'; x.fillRect(0, 0, 640, 520); x.fillStyle = 'rgba(40,36,30,0.92)'; x.textBaseline = 'top'; x.font = 'italic 600 34px Georgia, serif'; x.fillText(String(bay.title).slice(0, 32), 30, 28);
        x.font = '400 20px Georgia, serif'; x.fillStyle = 'rgba(40,36,30,0.55)'; x.fillText(bay.years || '', 30, 78); x.fillStyle = 'rgba(40,36,30,0.9)';
        (String(bay.text || '').match(/.{1,46}(\s|$)/g) || []).slice(0, 10).forEach((ln, k) => x.fillText(ln.trim(), 30, 122 + k * 32));
        const c = left.at(ps), n = left.n, u = [n[1], 0, -n[0]];
        surfaces.push({ name: `${sec.id}${i}-text`, kind: 'wall', texture: jpg(cv, 0.92), origin: [c[0] + n[0] * 0.012 - u[0] * 0.8, 2.5, c[1] + n[1] * 0.012 - u[2] * 0.8], u, v: [0, -1, 0], size: [1.6, 1.3], normal: [n[0], 0, n[1]], openings: [] }); }
      // paintings: along the left wall (from the way in) and the right wall, at their real size
      // (a wall with a doorway hangs on either side of it, never across it)
      const runsOf = (w, from, d) => d == null ? [{ w, from, to: len }] : [{ w, from, to: d - DWY / 2 - 0.15 }, { w, from: d + DWY / 2 + 0.05, to: len }].filter(q => q.to - q.from > 1.2);
      const runs = [...runsOf(left, Math.max(3.6, ps + 1.1), wL != null ? wL - b0 : null), ...runsOf(right, 0.6, wR != null ? b1 - wR : null)], ws = (bay.works || []).map(s => cr[s]).filter(Boolean);
      const sized = [];
      for (const c of ws) {
        const a = (await sizeOf({ image: c.thumb }, src)).aspect || 1, long = Math.min(280, Math.max(...(c.size_cm || [70, 90]).map(Number).filter(v => v > 0)) || 90);
        sized.push({ c, w: (a >= 1 ? long : long * a) / 100, h: (a >= 1 ? long / a : long) / 100 });
      }
      const GAP = 0.55; let ri = 0; const bucket = runs.map(() => []);
      for (const s of sized) { while (ri < runs.length && bucket[ri].reduce((t, q) => t + q.w + GAP, 0) + s.w > runs[ri].to - runs[ri].from - 0.5) ri++; if (ri >= runs.length) break; bucket[ri].push(s); }
      bucket.forEach((items, k) => { let at = runs[k].from + 0.3; for (const s of items) {
        const wm = s.w, hm = s.h, c = s.c, y = Math.min(Math.max(1.45, hm / 2 + 0.5), h - hm / 2 - 0.45), run = runs[k].w, ac = at + wm / 2;
        hangAt({ slug: c.slug, id: c.slug, title: c.title, image: c.image, thumb: c.thumb, full: c.full, year: c.year, medium: c.medium, period: c.period, frame: c.frame, credit: c.collection }, wm, hm, run.at(ac), run.n, y, { side: 1, lines: [c.title, [c.artist, c.year].filter(Boolean).join(', '), c.medium || '', String(c.licence || '').split(' (')[0]].filter(Boolean) });
        at += wm + GAP; } });
      // sculpture and maquettes
      for (const p of bay.props || []) { const q = P(p.a, b0 + p.b), pl = p.plinth || { w: 0.7, d: 0.7, h: 1.0 };
        props.push({ ...p, x: q[0], z: q[1], rot: p.rot || 0, plinth: pl }); const m = Math.max(pl.w, pl.d) / 2 + 0.35; solids.push([q[0] - m, q[1] - m, q[0] + m, q[1] - m], [q[0] + m, q[1] - m, q[0] + m, q[1] + m], [q[0] + m, q[1] + m, q[0] - m, q[1] + m], [q[0] - m, q[1] + m, q[0] - m, q[1] - m]); }
      sects.push({ i, b0, b1 }); prev = bay; b0 = b1;
    }
    endZ = Math.max(endZ, dz + b0 + 4); void prev; void sects;
  }
  const lamps = [70, 110, ...Array.from({ length: 7 }, (_, k) => 135 + 19.3 + k * 38.6)].map(a => [CX + 9.5 * Math.cos(a * Math.PI / 180), CZ + 9.5 * Math.sin(a * Math.PI / 180)]);
  const spec = {
    version: 2, title: T('The Museum'), source: T('Open Studio museum'), virtual: true, ordered: true, far: 150, noSpots: true, sky: ['#9fbfd9', '#e9eef0'],
    slow: PLAN.spaces.map(sp => { const o = sp.type === 'house' ? [Math.cos(sp.dir * Math.PI / 180), Math.sin(sp.dir * Math.PI / 180)] : sp.dir, R = [-o[1], o[0]], [l0, l1, d0, d1] = sp.type === 'house' ? [-4.6, 4.6, -0.8, 8.4] : [-5.5, 11.5, -0.5, 41.5];       // where the visitor is inside an exhibition: the walk slows to a stroll (the hall itself is run across)
      return [[l0, d0], [l1, d0], [l1, d1], [l0, d1]].map(([a, d]) => [+(sp.door[0] + R[0] * a + o[0] * d).toFixed(2), +(sp.door[1] + R[1] * a + o[1] * d).toFixed(2)]); }),
    outdoors: { hour: env.hour, centre: [CX, CZ], lamps, treeline: 'data/rooms/outside/treeline.webp', treeRadius: 70, treeHeight: 30 },
    baked: { kind: 'white-cube', plates: [] }, plinthRoom: { h: 4 },
    room: { x0: 22, x1: TOT - 22, z0: 22, z1: Math.max(TOT - 22, endZ), height: 6 }, surfaces, works, labelAtlas: takeLabels(LQ), views: [], floorReflect: [0, 0], solids,
    stands: stands.map(s => ({ ...s, kind: 'stand', t: STAND.t })), ...(props.length ? { props } : {}),
    start: { pos: [CX + 1.2, CZ + 10.5], look: [CX - 0.5, CZ - 5] },
    ...(plinthsOut.length ? { plinths: plinthsOut } : {}),
  };
  if (opts.focus != null && places[opts.focus]) { const d = places[opts.focus]; spec.start = { pos: [d.c[0] - d.o[0] * 3.2, d.c[1] - d.o[1] * 3.2], look: [d.c[0] + d.o[0] * 3, d.c[1] + d.o[1] * 3] }; }
  return { spec, size: [TOT, TOT] };
}
// =====================================================================================================================
// Under One Sky (16.11, chosen by the owner from studio/design/museum-directions/): ONE building, 96 x 72 m, one roof 14 m high with a field of round openings whose light
// is painted soft on the floor (it slides with the visitor's hour), glass all round (the garden, the sky and the trees are seen only through it), six piers, and under the roof
// a small town: the eight Desk houses (the same rooms as ever: 8 x 6 m, the Desk's hang, plinths and words), the Renaissance wing (a history section: a chain of bays), a square with a
// pool, three freestanding walls and plinths. The plan in the viewer is tappable and lists everything (spec.directory).
// =====================================================================================================================
// THE MUSEUM IS A DESCRIPTION. The building is generated from a plan (a list of spaces and the base), not from a fixed street. This is the base plan; the Desk may store its
// own in the table museum_plan (key 'main'), and any valid description builds. Format (v1), documented in studio/design/museum-sky/README.md:
//   hall: { w, d, h }            the base: one building under one roof (metres; the glass walls and the roof follow it)
//   entrance: { at: [from, to] }  the way in: a gap in the south glass wall, metres along it
//   start: { pos: [x, z], look: [x, z] }
//   pool: [x0, z0, x1, z1] | null   the pool in the Square; piers: [[x, z], ...]; stands: [{ id, x, z, len, rot, h, show?, works?: { a: [work], b: [work] } }]  (freestanding walls); objects: [[x, z], ...] (plinths with an exhibition's object)
//   public: [{ id, x?, z?, rot? }] | absent   the public works (scans of famous works at their real size, data/museum/public/works.json by id; absent: the default ones at their own place)
//   spaces: [ { id, type: 'house', slot, door: [x, z], dir }                the room of Desk slot `slot` (8 x 6 m), its door at `door`, running `dir` degrees from it (0 east, 90 south, 270 north)
//             { id, type: 'section', section, door: [x, z], dir: [ox, oz] } a history section (data/museum/sections.json, by id), attached at `door`, running `dir` (a unit vector)
//             { id, type: ..., enabled: false }                            any space can be switched off (stage 2: add / remove a space on the Desk; the app already builds any valid plan) ]
// where the Sistine room stands by default (22.12, the owner: "just place it", then he moves it on the Desk like any pavilion; design/museum-sky/sistine/PLACEMENT.md):
//   a (the default): beside David and the Renaissance wing's door (door to the south); b: on the walk in from the entrance (door to the east, at the axis); c: off the Square by
//   the sculptures (door to the north); n: the north wall, as first merged. ?chapel=a|b|c|n shows each; a plan the Desk saved with the Sistine in it decides, whatever this says.
const CHAPEL_OPTS = { a: { door: [35, 61.5], dir: [0, -1] }, b: { door: [47.15, 54], dir: [-1, 0] }, c: { door: [63, 45], dir: [0, 1] }, n: { door: [48.25, 4.75], dir: [-1, 0] } };
const CHAPEL_AT = CHAPEL_OPTS[typeof location !== 'undefined' && (/[?&]chapel=([abcn])\b/.exec(location.search + location.hash) || [])[1]] || CHAPEL_OPTS.a;
// the pool in the Square is off (23.12, the owner, note 79: on his phone the water was black with blue patches; a replacement is still to be chosen): the floor runs on where it stood,
// with no basin, no walls to walk round, no benches about it and nothing of it baked. ?pool brings the old one back.
const POOL_ON = typeof location !== 'undefined' && /[?&]pool\b/.test(location.search + location.hash);
export const SKY_PLAN = {
  version: 1,
  hall: { w: 96, d: 72, h: 14 }, entrance: { at: [43, 53] }, start: { pos: [48, 66.5], look: [48, 34] },
  pool: POOL_ON ? [40, 30, 60, 38] : null, piers: [[29, 26], [70, 24], [29, 48], [70, 48], [48, 26], [48, 48]],
  stands: [{ id: 'pl-a', x: 38, z: 26.5, len: 4, rot: 12, h: 3.2 }, { id: 'pl-b', x: 62, z: 43, len: 4, rot: -20, h: 3.2 }, { id: 'pl-c', x: 44, z: 45.5, len: 3.6, rot: 6, h: 3.2 }],
  objects: [[56, 46], [27.5, 40], [67, 33]],      // (the second pedestal moved from (37, 43) for the Sistine room, 22.12)
  spaces: [
    { id: 'house-1', type: 'house', slot: 1, door: [41, 21], dir: 270 }, { id: 'house-2', type: 'house', slot: 2, door: [52, 18.5], dir: 273 }, { id: 'house-3', type: 'house', slot: 3, door: [31, 19.5], dir: 268 },
    { id: 'house-4', type: 'house', slot: 4, door: [63, 20.5], dir: 272 }, { id: 'house-5', type: 'house', slot: 5, door: [78, 26], dir: 2 }, { id: 'house-6', type: 'house', slot: 6, door: [77.5, 44], dir: -3 },
    { id: 'house-7', type: 'house', slot: 7, door: [21, 53], dir: 92 }, { id: 'house-8', type: 'house', slot: 8, door: [64, 54.5], dir: 88 },
    { id: 'ritual', type: 'house', slot: 57, tour: 'ritual', door: [79, 60], dir: 0 },
    { id: 'renaissance', type: 'section', section: 'renaissance', door: [14, 47], dir: [0, -1] },
    // the half-scale Sistine Chapel (22.12): its door in the middle of its east end, the room running west to the altar wall, as in Rome; foot: its outline [across0, across1, 0, length] in metres
    { id: 'sistine', type: 'section', section: 'sistine', ...CHAPEL_AT, foot: [-3.65, 3.65, 0, 21.05] },
  ],
};
// the public works standing in the hall: the plan's list (ids, a place of its own or the work's default place), or, with none in the plan, every default work at its place
export const publicOf = (P, list) => { const L = (list || []).filter(w => w && w.id && w.model && Array.isArray(w.model.levels) && w.model.levels.length === 3), by = id => L.find(w => w.id === id);
  const q = Array.isArray(P.public) ? P.public.map(x => ({ x, w: by(x.id) })).filter(o => o.w) : L.filter(w => w.default).map(w => ({ x: { id: w.id }, w }));
  return q.map(({ x, w }) => ({ w, x: x.x ?? w.at.x, z: x.z ?? w.at.z, rot: x.rot ?? w.at.rot ?? 0 })); };
// a description from the Desk (or anywhere) is trusted only as far as it is valid: whatever is wrong falls back to the base plan, so the museum always opens
export function planOf(p) {
  const num = (v, a, b, d) => (typeof v === 'number' && isFinite(v) && v >= a && v <= b ? v : d), pt = (q, d) => Array.isArray(q) && q.length === 2 && q.every(v => typeof v === 'number' && isFinite(v)) ? q : d;
  if (!p || typeof p !== 'object') return SKY_PLAN;
  const D = SKY_PLAN, h = p.hall || {}, hall = { w: num(h.w, 30, 220, D.hall.w), d: num(h.d, 30, 220, D.hall.d), h: num(h.h, 6, 30, D.hall.h) };
  const spaces = (Array.isArray(p.spaces) ? p.spaces : D.spaces).filter(sp => sp && sp.enabled !== false && (sp.type === 'house' ? Number.isInteger(sp.slot) && sp.slot >= 1 && sp.slot <= 64 && pt(sp.door) && typeof sp.dir === 'number'
    : sp.type === 'section' ? typeof sp.section === 'string' && pt(sp.door) && pt(sp.dir) : false))
    .map(sp => 'ways' in sp && !Array.isArray(sp.ways) ? (({ ways, ...q }) => q)(sp) : Array.isArray(sp.ways) ? { ...sp, ways: [...new Set(sp.ways.filter(w => WAY_WALLS.includes(w)))].slice(0, WAYS_MAX - 1) } : sp);      // (ways: the space's other doorways, below)
  const P = { version: 1, hall, entrance: { at: Array.isArray(p.entrance && p.entrance.at) && p.entrance.at.length === 2 ? p.entrance.at : D.entrance.at },
    start: { pos: pt(p.start && p.start.pos, [hall.w / 2, hall.d - 5.5]), look: pt(p.start && p.start.look, [hall.w / 2, hall.d / 2]) },
    pool: !POOL_ON || p.pool === null ? null : (Array.isArray(p.pool) && p.pool.length === 4 && p.pool.every(v => typeof v === 'number') ? p.pool : D.pool),
    piers: (Array.isArray(p.piers) ? p.piers : D.piers).filter(q => pt(q)), stands: (Array.isArray(p.stands) ? p.stands : D.stands).filter(q => q && [q.x, q.z, q.len, q.rot, q.h].every(v => typeof v === 'number' && isFinite(v)) && q.len >= 0.5 && q.len <= 14 && q.h >= 1 && q.h <= 8).slice(0, 24).map((q, i) => ({ ...q, id: typeof q.id === 'string' && q.id ? q.id : 'st-' + i })),
    objects: (Array.isArray(p.objects) ? p.objects : D.objects).filter(q => Array.isArray(q) && q.length >= 2 && pt(q.slice(0, 2))).slice(0, 24), spaces,
    ...(Array.isArray(p.public) ? { public: p.public.filter(q => q && typeof q.id === 'string' && q.id).slice(0, 24).map(q => ({ id: q.id, ...(typeof q.x === 'number' && isFinite(q.x) && typeof q.z === 'number' && isFinite(q.z) ? { x: q.x, z: q.z } : {}), ...(typeof q.rot === 'number' && isFinite(q.rot) ? { rot: q.rot } : {}) })) } : {}) };
  // a history wing that is new in the base (the Sistine room, 22.12) and that a stored plan never mentions (not even switched off) joins it at its base place, when nothing is in the way
  // there (placeWhy, the Desk's own rule); the Desk can then move it or switch it off like any space
  // (off: the wings the Desk switched off, kept by id so a later save, which writes only what is on, does not bring them back)
  const off = [...new Set([...(Array.isArray(p.off) ? p.off.filter(x => typeof x === 'string') : []), ...(Array.isArray(p.spaces) ? p.spaces.filter(q => q && q.enabled === false && q.id).map(q => q.id) : [])])];
  if (off.length) P.off = off;
  if (Array.isArray(p.spaces)) for (const sp of D.spaces) if (sp.type === 'section' && sp.foot && !off.includes(sp.id) && !p.spaces.some(q => q && (q.id === sp.id || (q.type === 'section' && q.section === sp.section))) && !placeWhy(sp, P)) P.spaces = [...P.spaces, sp];
  return P;      // (public: the scanned public works standing in the hall, by id; absent = every default one at its own place, data/museum/public/works.json)      // (a pedestal: [x, z, size 's'|'m'|'l', which exhibition's object it carries: its slug | 'none' | nothing = in turn])
}
// ONE rule for where a space may stand, shared by the Desk (it shows red and refuses) and tests. The app itself builds whatever planOf keeps, so the Desk is the gate.
// a space's footprint on the floor: four corners (house: 8 x 6 m and its porch; history wing: a long chain of bays), `pad` metres larger than the walls
// (a history wing with no foot of its own: the Renaissance wing's bays with their 30 cm walls, across -9.3..11.3 and 41.6 m deep; it was [-5, 11, 0, 41], which left its
//  widest bays outside the rule, 22.12)
const footDims = sp => sp.type === 'house' ? [-4.1, 4.1, -0.3, 7.9] : Array.isArray(sp.foot) && sp.foot.length === 4 ? sp.foot : [-9.3, 11.3, -0.3, 41.3];
const axesOf = sp => { const o = sp.type === 'house' ? [Math.cos(sp.dir * Math.PI / 180), Math.sin(sp.dir * Math.PI / 180)] : sp.dir; return { o, R: [-o[1], o[0]], c: (a, b) => [sp.door[0] - o[1] * a + o[0] * b, sp.door[1] + o[0] * a + o[1] * b] }; };
export const placeFoot = (sp, pad = 0) => { const [l0, l1, d0, d1] = footDims(sp), { c } = axesOf(sp);
  return [c(l0 - pad, d0 - pad), c(l1 + pad, d0 - pad), c(l1 + pad, d1 + pad), c(l0 - pad, d1 + pad)]; };
export const placeSat = (A, B) => { for (const P of [A, B]) for (let i = 0; i < 4; i++) { const p = P[i], q = P[(i + 1) % 4], nx = q[1] - p[1], nz = p[0] - q[0], pr = Q => Q.map(v => v[0] * nx + v[1] * nz), a = pr(A), b = pr(B);
    if (Math.max(...a) < Math.min(...b) || Math.max(...b) < Math.min(...a)) return false; } return true; };
export const placeRect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const PED_R = { s: 0.3, m: 0.4, l: 0.6 };
const standRect = (s, half) => { const a = s.rot * Math.PI / 180, c = [Math.cos(a), Math.sin(a)], n = [-c[1], c[0]], h = s.len / 2;
  return [[s.x - c[0] * h - n[0] * half, s.z - c[1] * h - n[1] * half], [s.x + c[0] * h - n[0] * half, s.z + c[1] * h - n[1] * half], [s.x + c[0] * h + n[0] * half, s.z + c[1] * h + n[1] * half], [s.x - c[0] * h + n[0] * half, s.z - c[1] * h + n[1] * half]]; };
// several ways in (22.12, the owner: "let's have several openings for big pavilions"): a space of at least WAYS_M2 on the floor (today the history wings and the Sistine room;
// a house is 8 x 6 m) may have a doorway on more walls than its front, WAYS_MAX in all. sp.ways: its other walls, in its own frame as seen walking in at the front door
// ('left' | 'right' | 'back'); absent: the default of its kind, kept only where nothing stands in front of it; [] = the front alone. Each is M4's door, WAY.w x WAY.h,
// through the wall's whole depth, with WAY.clear metres in front of it kept free by placeWhy (no opening is ever blocked). The Sistine's back is the altar wall: never cut.
export const WAYS_M2 = 80, WAYS_MAX = 3, WAY = { w: 1.8, h: 2.7, clear: 1.6 }, WAY_WALLS = ['left', 'right', 'back'];
const WAY_DEF = { sistine: ['right'], renaissance: ['back'] }, WAY_N = { left: 'בקיר השמאלי', right: 'בקיר הימני', back: 'בקיר האחורי' };
export const wayWallsOf = sp => { const [l0, l1, d0, d1] = footDims(sp); return sp.type !== 'section' || (l1 - l0) * (d1 - d0) < WAYS_M2 ? [] : sp.section === 'sistine' ? ['left', 'right'] : WAY_WALLS; };
// where each doorway is: `at` metres from the front along a side (the Sistine's in its fifth bay from the altar, under the fresco band), the back's across its whole width;
// c: its middle on the outer face, n: outward, clear: the floor in front of it that stays free
const wayGeom = (sp, wall) => { const [l0, l1, d0, d1] = footDims(sp), { o, R, c } = axesOf(sp), K = WAY.clear, hw = WAY.w / 2 + 0.4;
  if (wall === 'back') return { wall, at: null, c: c((l0 + l1) / 2, d1), n: o, w: WAY.w, h: WAY.h, clear: [c(l0, d1), c(l1, d1), c(l1, d1 + K), c(l0, d1 + K)] };
  const at = sp.section === 'sistine' ? 5.4 : (d0 + d1) / 2, e = wall === 'left' ? l0 : l1, s = wall === 'left' ? -1 : 1;
  return { wall, at, c: c(e, at), n: [R[0] * s, R[1] * s], w: WAY.w, h: WAY.h, clear: [c(e, at - hw), c(e, at + hw), c(e + s * K, at + hw), c(e + s * K, at - hw)] }; };
// what stands in front of a doorway (Hebrew, for the Desk), or null
export const wayBlock = (g, sp, P) => { const Q = g.clear, { w, d } = P.hall;
  if (Q.some(([x, z]) => x < 0.3 || z < 0.3 || x > w - 0.3 || z > d - 0.3)) return 'מול קיר הזכוכית';
  for (const o of P.spaces) if (o.id !== sp.id && placeSat(Q, placeFoot(o))) return 'מול מרחב אחר';
  if (P.pool && placeSat(Q, placeRect(P.pool[0] - 0.3, P.pool[1] - 0.3, P.pool[2] + 0.3, P.pool[3] + 0.3))) return 'מול הבריכה';
  for (const [x, z] of P.piers) if (placeSat(Q, placeRect(x - 1, z - 1, x + 1, z + 1))) return 'מול עמוד';
  for (const s of P.stands) if (placeSat(Q, standRect(s, 0.5))) return 'מול קוליסה';
  for (const q of P.objects) { const h = (PED_R[q[2]] || 0.4) / 2 + 0.3; if (placeSat(Q, placeRect(q[0] - h, q[1] - h, q[0] + h, q[1] + h))) return 'מול פודיום'; }
  return null; };
// a space's other doorways as built: the ones the Desk set (it checked them), or its kind's default where nothing is in front of it (P given)
export const waysOf = (sp, P) => { const ok = wayWallsOf(sp); if (!ok.length) return [];
  const set = Array.isArray(sp.ways), L = [...new Set(set ? sp.ways : (WAY_DEF[sp.section] || []))].filter(w => ok.includes(w)).slice(0, WAYS_MAX - 1).map(w => wayGeom(sp, w));
  return set || !P ? L : L.filter(g => !wayBlock(g, sp, P)); };
export function placeWhy(sp, P) {                                                // null when the place is good, else what is in the way (Hebrew, for the Desk)
  const rad = d => d * Math.PI / 180, F = placeFoot(sp, 0.4), { w, d } = P.hall, sat = placeSat, rectPts = placeRect;
  if (F.some(([x, z]) => x < 0.6 || z < 0.6 || x > w - 0.6 || z > d - 0.6)) return 'חורג מהבניין';
  for (const o of P.spaces) if (o.id !== sp.id && sat(F, placeFoot(o))) return 'נוגע במרחב אחר';
  if (P.pool && sat(F, rectPts(P.pool[0] - 1, P.pool[1] - 1, P.pool[2] + 1, P.pool[3] + 1))) return 'על הבריכה';
  for (const [x, z] of P.piers) if (sat(F, rectPts(x - 1.5, z - 1.5, x + 1.5, z + 1.5))) return 'על עמוד';
  for (const s of P.stands) if (sat(F, standRect(s, 0.8))) return 'על קוליסה';
  for (const q of P.objects) { const h = Math.max(0.5, (PED_R[q[2]] || 0.4) / 2 + 0.3); if (sat(F, rectPts(q[0] - h, q[1] - h, q[0] + h, q[1] + h))) return 'על פודיום'; }
  if (sat(F, rectPts(P.entrance.at[0] - 2, d - 9, P.entrance.at[1] + 2, d))) return 'חוסם את הכניסה';
  if (sat(F, rectPts(P.start.pos[0] - 3, P.start.pos[1] - 3, P.start.pos[0] + 3, P.start.pos[1] + 3))) return 'על נקודת ההגעה';
  if (Array.isArray(sp.ways)) for (const g of waysOf(sp)) { const why = wayBlock(g, sp, P); if (why) return `הפתח ${WAY_N[g.wall]} ${why}`; }      // (its own doorways open onto free floor)
  for (const o of P.spaces) if (o.id !== sp.id) for (const g of waysOf(o, P)) if (sat(F, g.clear)) return 'חוסם פתח של מרחב אחר';      // (and it stands in front of nobody's)
  return null; }
export function skyLayout(plan = SKY_PLAN) {
  return planOf(plan).spaces.filter(sp => sp.type === 'house').map((sp, slot) => { const a = sp.dir * Math.PI / 180, o = [Math.cos(a), Math.sin(a)]; return { slot, j: slot % 8, c: sp.door, o, r: [-o[1], o[0]], id: sp.id, no: sp.slot }; });
}
// the artists of an exhibition on one line for its wall text: one name, 'A & B', or 'A, B & 2 more'
const byLine = r => { const n = (r.artists || []).map(a => a.name).filter(Boolean); return n.length < 3 ? n.join(' & ') : n.slice(0, 2).join(', ') + ' & ' + (n.length - 2) + ' more'; };
// the text of an exhibition as paragraphs: its own, or (a show with none) its title, artist and dates
const textOf = r => { const t = (Array.isArray(r.text) ? r.text : String(r.text || '').split(/\n+/)).map(x => String(x).trim()).filter(Boolean); if (t.length) return t;
  const by = [...new Set((r.works || []).map(w => w.artist && (w.artist.name || w.artist)).filter(a => a && typeof a === 'string'))].slice(0, 3).join(', ');
  return [r.title, by, r.sub].filter(Boolean); };
// the space an exhibition was designed in, as a room description in its own coordinates: built from its design, or read from the photographed tour
async function originalSpec(o, src) {
  const fix = (v, b) => typeof v === 'string' ? (/^data\//.test(v) ? b + v : v) : Array.isArray(v) ? v.map(x => fix(x, b)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fix(x, b)])) : v;
  let sp;
  if (o.design) { const m = await buildRoom(o.design, src); sp = o.base ? fix(m.spec, o.base) : m.spec; }
  else { sp = JSON.parse(JSON.stringify(o.spec || await (await fetch(o.tour)).json())); if (o.base) sp = fix(sp, o.base); }
  // a phone holds the whole museum in its memory: the room's big pictures (walls, floor, ceiling) are brought down to what a phone shows
  const small = new Map(), shrink = async (u, cap, png) => typeof u !== 'string' || !u ? u : ((await known(u)) || [1e9])[0] <= cap && ((await known(u)) || [1e9])[1] <= cap ? u : (small.get(u + cap) || (small.set(u + cap, new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => { const k = Math.min(1, cap / Math.max(im.naturalWidth, im.naturalHeight)); if (k >= 0.99) return res(u); const c = canvas(im.naturalWidth * k, im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(png ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.86)); };
    im.onerror = () => res(u); im.src = u; })), small.get(u + cap)));
  const K = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 1 : 2;      // (a laptop shows the room as sharp as the original tour; only a phone gets it smaller)
  // the walls at the room's own tour level on a phone too: 1024 left a 14 m wall at 73 px/m, the tour has 200 (the owner, 23.11)
  await Promise.all((sp.surfaces || []).map(async s => { if (s.texture) { s.texture = await shrink(s.texture, 4096); if (s.kind === 'wall') s.maxPx = 4096; } if (s.light) s.light = await shrink(s.light, 512 * K, true); }));
  // the works' first images as the room's own tour has them (1024 px; 640 on a phone made Ritual's paintings softer in the museum than in its tour)
  await Promise.all((sp.works || []).map(async w => { if (w.imageSmall) w.imageSmall = await shrink(w.imageSmall, 1024); if (w.light) w.light = await shrink(w.light, 256 * K, true); }));
  if (sp.plaster) sp.plaster = await shrink(sp.plaster, 512 * K);
  // the floor is a small tile repeated over the room, as in the room's own tour (333 px a metre for Ritual's terrazzo): repeated, never baked into
  // one picture (baked at 80 px/m on a phone it read blurred and flat next to the tour; the owner, 24.11)
  const fl = (sp.surfaces || []).find(q => q.kind === 'floor' && typeof q.texture === 'string' && q.size);
  if (fl) { const tx = fl.tileXY || [fl.tile || 1, fl.tile || 1], [w, d] = fl.size; if (tx[0] > 0 && tx[1] > 0 && (w > tx[0] * 1.5 || d > tx[1] * 1.5)) { fl.repeat = [w / tx[0], d / tx[1]]; delete fl.tileXY; } }
  return sp;
}
// (a pause between the museum's big drawings: the phone's main thread never freezes for the whole hall at once; first frame 22.12)
const breathe = () => new Promise(r => setTimeout(r, 0));
export async function buildSky(rooms, src, thumbOf = w => w.image, opts = {}) {
  const PLAN = planOf(opts.plan), { RD, RW, VD, MOUTH, DOOR_H, RIM } = SH, HX = PLAN.hall.w, HZ = PLAN.hall.d, HH = PLAN.hall.h, [CX, CZ] = [HX / 2, HZ / 2], TOT = Math.max(260, HX * 2.6), env = envFor(opts.hour), LIT = [0.97, 0.86, 0.7], tIn = env.tint.map((v, i) => v + (LIT[i] - v) * env.night * 0.8), envIn = { ...env, tint: tIn };      // (tIn: inside the hall by night the warm lamps, not the blue of the dark outside)
  rooms = rooms.slice(0, 64);
  // the night band (vision p11 "Night", 22.12): after 18:30 until dawn the hall is dark and calm, the houses glow from inside, warm lamps wash their faces and pool on
  // the floor, the roof's openings hold the night sky (stars, the moon in one). NB: 0 by day and at dusk (golden hour is another band), 1 from 18:30 to 05:00.
  const NB = (h => h >= 18.5 || h < 5 ? 1 : h >= 18 ? (h - 18) / 0.5 : h < 6 ? 6 - h : 0)(((env.hour % 24) + 24) % 24) * env.night;
  const nightDoors = []; let nightFloor = null;
  const nightSkin = hex => NB > 0 ? tintHex(hex, { tint: [1 - 0.26 * NB, 1 - 0.37 * NB, 1 - 0.52 * NB] }) : hex;      // (a house's outer plaster by night: warm stone in the lamps' wash, as p11's houses (round 2: the grey of round 1 read unlit))
  // the pavilions as tall volumes (vision p13, OPTIONS for the owner, 22.12; ?pav=A|B|C, the default unchanged): the outer plaster stands higher than the room
  //   inside (the rooms, their ceilings, works and doors as they are) and thicker, so every way in is a deep reveal. A: all 6.8 m, 0.6 m walls; B: 7 / 5.2 / 9 m by
  //   house; C: A with a top band and warm plaster washed by the roof's light. outH(i, h): the outer height of house i over a room h high.
  const PAV = (typeof location !== 'undefined' && (location.search.match(/[?&]pav=([ABC0])/) || [])[1]) || 'D', PAV0 = PAV === '0';      // (D, the default since the owner's pick 22.12: B's heights with C's band, plaster and washes; ?pav=0 the old low boxes)
  const outH = (i, h) => PAV0 ? h : Math.max(h + 0.5, PAV === 'B' || PAV === 'D' ? [7, 5.2, 9][i % 3] : 6.8), PAV_WT = PAV0 ? 0.22 : 0.6, PAV_SAND = PAV === 'C' || PAV === 'D';
  const washTex = hex => { const c = canvas(128, 512), x = c.getContext('2d'); x.fillStyle = hex; x.fillRect(0, 0, 128, 512);
    const t = x.createLinearGradient(0, 0, 0, 300); t.addColorStop(0, 'rgba(255,246,228,0.34)'); t.addColorStop(1, 'rgba(255,246,228,0)'); x.fillStyle = t; x.fillRect(0, 0, 128, 300);
    for (const [cx, w, a] of [[30, 34, 0.16], [92, 46, 0.12]]) { const g = x.createRadialGradient(cx, 0, 2, cx, 0, 380); g.addColorStop(0, `rgba(255,248,232,${a})`); g.addColorStop(1, 'rgba(255,248,232,0)'); x.save(); x.translate(cx, 0); x.scale(w / 190, 1); x.translate(-cx, 0); x.fillStyle = g; x.fillRect(cx - 190, 0, 380, 420); x.restore(); }
    const m = x.createLinearGradient(0, 300, 0, 512); m.addColorStop(0, 'rgba(90,66,40,0)'); m.addColorStop(1, 'rgba(90,66,40,0.16)'); x.fillStyle = m; x.fillRect(0, 300, 128, 212);
    noise(x, 128, 512, 1400, 0.05); return jpg(c, 0.9); };
  const corniceTex = (() => { const c = canvas(8, 64), x = c.getContext('2d'), [br, bg, bb] = (h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16)))(nightSkin(tintHex('#fffaf0', { tint: tIn })));      // (an unlit overlay: its light follows the hour as the plaster does, golden at 17, dark and warm by night)
    x.fillStyle = `rgba(${br},${bg},${bb},0.32)`; x.fillRect(0, 0, 8, 44); x.fillStyle = `rgba(${br},${bg},${bb},0.5)`; x.fillRect(0, 0, 8, 3);
    const g = x.createLinearGradient(0, 44, 0, 64); g.addColorStop(0, 'rgba(50,38,26,0.55)'); g.addColorStop(1, 'rgba(50,38,26,0)'); x.fillStyle = g; x.fillRect(0, 44, 8, 20); return c.toDataURL('image/png'); })();
  const P13 = ['#dcc3a0', '#d6bb96', '#e0c9a8', '#d9bf9b'];      // (C: the p13 pavilions' warm sand plaster)
  const MOON = (() => { const [sx, sz] = PLAN.start.pos, [lx, lz] = PLAN.start.look, L = Math.hypot(lx - sx, lz - sz) || 1, fx = (lx - sx) / L, fz = (lz - sz) / L;      // (the moon: in the big opening about 24 m ahead of where the visitor comes in, a little to the right)
    let best = null; for (let i = 0; i < HX / 4; i++) for (let j = 0; j < HZ / 4; j++) { if ((i + j) % 2) continue; const x = 2 + i * 4, z = 2 + j * 4, a = (x - sx) * fx + (z - sz) * fz, b = (x - sx) * -fz + (z - sz) * fx, e = Math.abs(a - 24) + Math.abs(b - 3);
      if (!best || e < best[2]) best = [x, z, e]; } return best; })();       // each house's way in and its front face, for the night's lamps: { c: door centre, o: into the house, R: along the face, faces: [{ p0, u, len, n, h, holes }] }
  const surfaces = [], solids = [], works = [], plinthsOut = [], flat = new Map();
  const plain = c => { if (!flat.has(c)) { const cv = canvas(4, 4), x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 4, 4); flat.set(c, cv.toDataURL('image/png')); } return flat.get(c); };
  const noise = (x, w, h, count, a) => { for (let i = 0; i < count; i++) { const v = Math.random() < 0.5 ? 255 : 0; x.fillStyle = `rgba(${v},${v},${v},${Math.random() * a})`; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 1.5, 1 + Math.random() * 1.5); } };
  const skirted = new Set();                         // (the painted-plaster pictures that carry a skirting line: the wall shader dresses its top, realism pass 4)
  const wall = (name, cx, cz, nx, nz, len, o = {}) => {
    const ux = nz, uz = -nx, x = cx - ux * len / 2, z = cz - uz * len / 2, holes = o.holes || [], h = o.h || 3.8;
    surfaces.push({ name, kind: 'wall', texture: o.tex, origin: [x, h, z], u: [ux, 0, uz], v: [0, -1, 0], size: [len, h], normal: [nx, 0, nz], ...(skirted.has(o.tex) ? { skirt: true } : {}),
      openings: holes.map(([a, b, sill, top]) => ({ from: a, to: b, height: top || DOOR_H, sill: sill || 0, arch: false, depth: o.depth || 0.1, through: true, bare: true })) });
    if (o.noSolid) return { n: [nx, nz], len, at: s => [x + ux * s, z + uz * s] };
    let a = 0; for (const [f, t] of [...holes.filter(q => !q[2]), [len, len]].sort((p, q) => p[0] - q[0])) { if (f > a + 0.01) solids.push([x + ux * a, z + uz * a, x + ux * f, z + uz * f]); a = Math.max(a, t); }
    for (const q of holes.filter(q => q[2])) solids.push([x + ux * q[0], z + uz * q[0], x + ux * q[1], z + uz * q[1]]);       // (a window is not a way through)
    return { n: [nx, nz], len, at: s => [x + ux * s, z + uz * s] };
  };
  // a flat rectangle on the ground or ceiling, on a house's own axes: from P(a0, b0), a along r, b along o
  const orect = (name, kind, P, R, o, a0, a1, b0, b1, y, up, tex) => { const q = P(a0, b0);
    surfaces.push({ name, kind, texture: tex, origin: [q[0], y, q[1]], u: [R[0], 0, R[1]], v: [o[0], 0, o[1]], size: [a1 - a0, b1 - b0], normal: [0, up ? 1 : -1, 0], openings: [] }); };
  const rect = (name, kind, a, b, y, up, tex) => { const x = Math.min(a[0], b[0]), z = Math.min(a[1], b[1]), w = Math.abs(b[0] - a[0]), d = Math.abs(b[1] - a[1]);
    surfaces.push({ name, kind, texture: tex, origin: [x, y, up ? z : z + d], u: [1, 0, 0], v: up ? [0, 0, 1] : [0, 0, -1], size: [w, d], normal: [0, up ? 1 : -1, 0], openings: [] }); };
  const LQ = [];      // this room's wall labels, drawn into ONE atlas (one draw) when the room is done (M8)
  const plate = (name, lines, cx, cy, cz, N, w, h) => addLabel(LQ, lines, cx, cy, cz, N, w, h);
  const hangAt = (work, wm, hm, p, n, y, label) => {
    const N = [n[0], 0, n[1]], off = 0.039, ux = N[2], uz = -N[0];
    works.push({ id: work.slug || work.id, work: work.title, image: work.image, imageSmall: thumbOf(work), ...(work.full ? { imageFull: work.full } : {}), size: [wm * 100, hm * 100], measured: [wm * 100, hm * 100],
      centre: [p[0] + N[0] * off, y, p[1] + N[2] * off], axes: [[N[2], 0, -N[0]], [0, 1, 0], N], depth: 0.035, lightScale: 1, ...frameOf(work) });
    if (label) { const d = (label.side || 1) * (wm / 2 + 0.3);
      plate(`lab${works.length}`, labelLines(label.lines, work, wm, hm), p[0] + ux * d + N[0] * 0.012, 1.4, p[1] + uz * d + N[2] * 0.012, N, 0.4, 0.28); }
  };

  const places = skyLayout(PLAN), bySlot = new Map(rooms.map((r, i) => [r.slot ?? i + 1, r])), houseList = places.map((d, k) => ({ d, r: bySlot.get(d.no), k })).filter(q => q.r);      // (a house stands only where its slot holds an exhibition)
  // --- ONE building: a floor of pale terrazzo under one roof of soft light (96 x 72 m, 14 m high), glass all round; outside, a garden seen only through the glass.
  //     The roof's round openings are painted as soft, wide pools of light on the floor (gentle falloff, no hard edges) and slide with the visitor's hour.
  const lite = (x, w, h, k = 1) => { x.save(); x.globalCompositeOperation = 'multiply'; x.fillStyle = `rgb(${tIn.map(v => Math.round(255 * Math.min(1, Math.pow(v, k))))})`; x.fillRect(0, 0, w, h); x.restore(); };
  const goldW = env.hour >= 15.5 && env.hour <= 18.5 && env.day > 0.12 ? ((t => t * t * (3 - 2 * t))(Math.max(0, Math.min(1, (env.warm - 0.05) / 0.4)))) * Math.min(1, env.day * 1.6) : 0;      // (golden hour, p10 22.12: 0..1 over the afternoon's low warm sun, 15:30-18:30 only: the floor's low sun and long shadows, the roof's warm bounce)
  const sunA = Math.PI * (env.hour - 6.5) / 11, sunEl = Math.max(30, Math.min(70, 56 * Math.sin(Math.max(0, sunA)))) * Math.PI / 180;      // (a low sun is held at 30 degrees: the pools would leave the floor)
  {
    const g = canvas(256, 256), x = g.getContext('2d'); x.fillStyle = '#9fb27f'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5200; i++) { const t = Math.random(); x.fillStyle = t < 0.5 ? 'rgba(255,255,230,0.12)' : t < 0.85 ? 'rgba(60,90,40,0.14)' : 'rgba(140,120,70,0.14)'; x.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 2); }
    lite(x, 256, 256);
    surfaces.push({ name: 'floor', kind: 'floor', texture: jpg(g, 0.9), tileXY: [4, 4], origin: [CX - TOT / 2, -0.05, CZ - TOT / 2], u: [1, 0, 0], v: [0, 0, 1], size: [TOT, TOT], normal: [0, 1, 0], openings: [] });
  }
  {
    const FP = HALL_PX, fw = HX * FP, fh = HZ * FP, c = canvas(fw, fh), y = c.getContext('2d');
    y.fillStyle = '#a9a8a2'; y.fillRect(0, 0, fw, fh);        // (the floor away from the sun is the sky-lit grey of the path-traced reference, studio/design/museum-sky/blender/)
    for (let i = 0; i < 42000; i++) { const t = Math.random(); y.fillStyle = t < 0.4 ? 'rgba(255,255,255,0.16)' : t < 0.8 ? 'rgba(80,70,60,0.16)' : 'rgba(190,160,130,0.22)'; y.fillRect(Math.random() * fw, Math.random() * fh, 1 + Math.random() * 2, 1 + Math.random() * 2); }
    y.strokeStyle = 'rgba(80,70,60,0.15)'; y.lineWidth = 2; for (let k = 0; k <= HX; k += 4) { y.beginPath(); y.moveTo(k * FP, 0); y.lineTo(k * FP, fh); y.stroke(); } for (let k = 0; k <= HZ; k += 4) { y.beginPath(); y.moveTo(0, k * FP); y.lineTo(fw, k * FP); y.stroke(); }
    // contact shadows, painted into the floor: the soft dark that gathers where a wall, a pier or a stand meets the floor (ambient occlusion, baked: it costs nothing while walking)
    { const soft = (pts, reach, a) => { const mx = pts.reduce((t, q) => t + q[0], 0) / pts.length, mz = pts.reduce((t, q) => t + q[1], 0) / pts.length;
        for (let s = 14; s >= 1; s--) { const t = reach * s / 14, k = t * 2 / 8, grow = q => { const dx = q[0] - mx, dz = q[1] - mz, L = Math.hypot(dx, dz) || 1; return [q[0] + dx / L * t, q[1] + dz / L * t]; };
          y.fillStyle = `rgba(52,42,32,${(a / 14 * (0.35 + 0.65 * (1 - s / 15))).toFixed(4)})`; y.beginPath(); pts.map(grow).forEach((q, j) => j ? y.lineTo(q[0] * FP, q[1] * FP) : y.moveTo(q[0] * FP, q[1] * FP)); y.closePath(); y.fill(); void k; } };
      for (const { d } of houseList) { const [c, o, R] = [d.c, d.o, d.r], q = (a, b) => [c[0] + R[0] * a + o[0] * b, c[1] + R[1] * a + o[1] * b]; soft([q(-4.1, -0.3), q(4.1, -0.3), q(4.1, 7.9), q(-4.1, 7.9)], 1.1, 1.15); }
      for (const [px, pz] of PLAN.piers) soft([[px - 0.7, pz - 0.7], [px + 0.7, pz - 0.7], [px + 0.7, pz + 0.7], [px - 0.7, pz + 0.7]], 0.9, 1.1);
      for (const s of PLAN.stands) { const a = s.rot * Math.PI / 180, c = [Math.cos(a), Math.sin(a)], n = [-c[1], c[0]], h = s.len / 2, w = 0.12; soft([[s.x - c[0] * h - n[0] * w, s.z - c[1] * h - n[1] * w], [s.x + c[0] * h - n[0] * w, s.z + c[1] * h - n[1] * w], [s.x + c[0] * h + n[0] * w, s.z + c[1] * h + n[1] * w], [s.x - c[0] * h + n[0] * w, s.z - c[1] * h + n[1] * w]], 0.9, 1.1); }
      for (const [ox, oz] of PLAN.objects) soft([[ox - 0.5, oz - 0.5], [ox + 0.5, oz - 0.5], [ox + 0.5, oz + 0.5], [ox - 0.5, oz + 0.5]], 0.7, 0.9);
      const edge = (x0, z0, x1, z1, w, h) => { const g = y.createLinearGradient(x0 * FP, z0 * FP, x1 * FP, z1 * FP); g.addColorStop(0, 'rgba(52,42,32,0.34)'); g.addColorStop(1, 'rgba(52,42,32,0)'); y.fillStyle = g; y.fillRect(Math.min(x0, x1) * FP, Math.min(z0, z1) * FP, w * FP, h * FP); };       // the glass walls' foot
      edge(0, 0, 0, 0.9, HX, 0.9); edge(0, HZ, 0, HZ - 0.9, HX, 0.9); edge(0, 0, 0.9, 0, 0.9, HZ); edge(HX, 0, HX - 0.9, 0, 0.9, HZ); }
    for (const { d, r } of houseList) { const px = (d.c[0] - d.o[0] * 2) * FP, pz = (d.c[1] - d.o[1] * 2) * FP, rad = 4.6 * FP, gr = y.createRadialGradient(px, pz, 0, px, pz, rad);      // each house's colour spills on the floor before its door
      gr.addColorStop(0, rgba(r.colour, 0.34)); gr.addColorStop(1, rgba(r.colour, 0)); y.fillStyle = gr; y.fillRect(px - rad, pz - rad, 2 * rad, 2 * rad); }
    // (vision-bake 22.12) before 15:30 the sun on the floor is Blender's (shell.js: sun-<key>, through the roof's real openings, the shadows of what stands in the way):
    // the painted pools, streaks and cast shadows below stay out of the picture so the sun is never drawn twice; ?nolm (no baked light) paints them as before
    const SUNBAKED = env.hour < 15.5 && !(globalThis.location && /[?&]nolm\b/.test(location.search));      // (from 15:30 the golden hour's low sun stays painted: shell.js sunKeyOf gives no key then)
    if (env.day > 0.12 && SUNBAKED) { if (goldW > 0) { y.save(); y.globalCompositeOperation = 'multiply'; y.fillStyle = `rgb(${[0.6, 0.62, 0.7].map(v => Math.round(255 * (1 - goldW * (1 - v))))})`; y.fillRect(0, 0, fw, fh); y.restore(); } }      // (out of the low sun the hall is lit by the sky alone, as below)
    else if (env.day > 0.12) {
      // golden hour (p10, 22.12: the vision's "At five, the sun lies down along the floor"): gw 0..1 over the afternoon's low warm sun (15:30-18:30 only). The sun is taken at its
      // real elevation (not held at 30 degrees), so the roof's pools slide far and stretch into long sharp streaks, the low sun comes in through the sunward glass and lies along
      // the floor, and everything standing (piers, houses, stands, plinths, the statues) throws its long, sharp-edged shadow across it. Painted once at load: no draw, no texture added.
      const gw = goldW, elG = gw > 0 ? sunEl + (Math.max(6 * Math.PI / 180, env.elev * Math.PI / 180) - sunEl) * gw : sunEl;
      const sx = -Math.cos(sunA), sz = -Math.sin(sunA), shift = HH / Math.tan(elG), ang = Math.atan2(sz, sx), wp = Math.round(Math.min(1, env.warm * 1.2) * 100) / 100, a = 0.62 * env.day * (1 - 0.3 * wp);      // (wp: a low sun's pools are warm and long, and weaker: exposure-1222)
      const pl = canvas(fw, fh), py = pl.getContext('2d'); py.globalCompositeOperation = 'lighter';
      const stretch = 1 / Math.sqrt(Math.sin(sunEl)) + (Math.min(4, 1 / Math.sin(elG)) - 1 / Math.sqrt(Math.sin(sunEl))) * gw, edge = 0.6 + 0.3 * gw;      // (a low sun: an ellipse 1/sin(el) long, and a sharp rim)
      for (let i = 0; i < HX / 4; i++) for (let j = 0; j < HZ / 4; j++) {
        const big = (i + j) % 2 === 0, r = (big ? 1.05 : 0.6) * 2.1 * (1 - 0.2 * gw), cx = (2 + i * 4 + sx * shift) * FP, cz = (2 + j * 4 + sz * shift) * FP, R = r * FP * stretch;
        if (cx < -R * 2 || cz < -R * 2 || cx > fw + R * 2 || cz > fh + R * 2) continue;
        py.save(); py.translate(cx, cz); py.rotate(ang); py.scale(stretch, 1);
        const gr = py.createRadialGradient(0, 0, 0, 0, 0, r * FP); gr.addColorStop(0, `rgba(255,${246 - wp * 50},${226 - wp * 96},${a})`); gr.addColorStop(edge, `rgba(255,${244 - wp * 52},${222 - wp * 98},${a * 0.9})`); gr.addColorStop(1, `rgba(255,${240 - wp * 54},${215 - wp * 95},0)`);
        py.fillStyle = gr; py.fillRect(-r * FP, -r * FP, 2 * r * FP, 2 * r * FP); py.restore();
      }
      if (gw > 0) {      // the low sun through the glass on the sun's side: brightest at the glass, falling off across the hall (each wall by its share of the sun), the mullions' thin shadows in it
        const sun = (x0, z0, x1, z1, k) => { if (k <= 0.02) return; const g = py.createLinearGradient(x0 * FP, z0 * FP, x1 * FP, z1 * FP), A = 0.8 * gw * k;      // (added to a floor darkened for the hour, below: the sun warm and bright, the floor out of it the sky's cool grey, never clipped to white)
          for (const [t, f] of [[0, 1], [0.2, 0.9], [0.5, 0.72], [0.8, 0.55], [1, 0.45]]) g.addColorStop(t, `rgba(255,${Math.round(190 - 16 * t)},${Math.round(118 - 18 * t)},${(A * f).toFixed(3)})`);
          py.fillStyle = g; py.fillRect(0, 0, fw, fh); };
        const kx = Math.abs(sx) / (Math.abs(sx) + Math.abs(sz)), kz = 1 - kx, reach = HX;
        if (sx > 0) sun(0, 0, reach, 0, kx); else sun(HX, 0, HX - reach, 0, kx);
        if (sz > 0) sun(0, 0, 0, reach, kz); else sun(0, HZ, 0, HZ - reach, kz);
        py.save(); py.globalCompositeOperation = 'destination-out'; py.strokeStyle = 'rgba(0,0,0,0.7)'; py.lineWidth = Math.max(1, 0.07 * FP);
        const along = (wx, wz) => { py.beginPath(); py.moveTo(wx * FP, wz * FP); py.lineTo((wx + sx * 200) * FP, (wz + sz * 200) * FP); py.stroke(); };
        if (kx > 0.02) for (let m = 1.9; m < HZ; m += 1.9) along(sx > 0 ? 0 : HX, m);
        if (kz > 0.2) for (let m = 1.9; m < HX; m += 1.9) along(m, sz > 0 ? 0 : HZ);
        py.restore();
      }
      // what stands in the sun's way keeps the light off the floor behind it: each house, pier and stand throws a soft shadow along the slant, cut out of the pools (the roof only lets the sun in through its openings, so the shadow shows only where there is light)
      { py.globalCompositeOperation = 'destination-out';
        const hull = pts => { pts = pts.slice().sort((p1, p2) => p1[0] - p2[0] || p1[1] - p2[1]); const cr = (o, p1, p2) => (p1[0] - o[0]) * (p2[1] - o[1]) - (p1[1] - o[1]) * (p2[0] - o[0]), lo = [], up = [];
          for (const q of pts) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); } for (const q of pts.slice().reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); } return lo.slice(0, -1).concat(up.slice(0, -1)); };
        const cast = (pts, h, top = 1) => { const d = h / Math.tan(elG), bx = pts.reduce((t, q) => t + q[0], 0) / pts.length, bz = pts.reduce((t, q) => t + q[1], 0) / pts.length,
            all = [...pts, ...pts.map(q => [bx + (q[0] - bx) * top + sx * d, bz + (q[1] - bz) * top + sz * d])], H = hull(all), mx = H.reduce((t, q) => t + q[0], 0) / H.length, mz = H.reduce((t, q) => t + q[1], 0) / H.length;      // (top: a statue narrows upwards, its shadow with it)
          for (let k = 6; k >= 0; k--) { const g = k * (0.16 - 0.12 * gw) /* (a low sun's shadow edge is sharp: a 1 m blur by day, ~0.25 m at five) */; py.fillStyle = `rgba(0,0,0,${k === 0 ? 0.55 : 0.12})`; py.beginPath(); H.forEach((q, n) => { const dx = q[0] - mx, dz = q[1] - mz, Ld = Math.hypot(dx, dz) || 1, X = (q[0] + dx / Ld * g) * FP, Z = (q[1] + dz / Ld * g) * FP; n ? py.lineTo(X, Z) : py.moveTo(X, Z); }); py.closePath(); py.fill(); } };
        for (const { d, k } of houseList) { const [c, o, Rr] = [d.c, d.o, d.r], q = (a, b) => [c[0] + Rr[0] * a + o[0] * b, c[1] + Rr[1] * a + o[1] * b]; cast([q(-4, 0), q(4, 0), q(4, 7.8), q(-4, 7.8)], CL.RH[k % 8]); }
        for (const [px, pz] of PLAN.piers) cast([[px - 0.7, pz - 0.7], [px + 0.7, pz - 0.7], [px + 0.7, pz + 0.7], [px - 0.7, pz + 0.7]], HH);
        for (const st of PLAN.stands) { const a2 = st.rot * Math.PI / 180, c2 = [Math.cos(a2), Math.sin(a2)], n2 = [-c2[1], c2[0]], hh = st.len / 2; cast([[st.x - c2[0] * hh - n2[0] * 0.1, st.z - c2[1] * hh - n2[1] * 0.1], [st.x + c2[0] * hh - n2[0] * 0.1, st.z + c2[1] * hh - n2[1] * 0.1], [st.x + c2[0] * hh + n2[0] * 0.1, st.z + c2[1] * hh + n2[1] * 0.1], [st.x - c2[0] * hh + n2[0] * 0.1, st.z - c2[1] * hh + n2[1] * 0.1]], st.h); }
        if (gw > 0) {      // the plinths and the public works (statue on its pedestal) throw theirs too: at five they are the long shadows across the floor
          for (const [ox, oz] of PLAN.objects) cast([[ox - 0.4, oz - 0.4], [ox + 0.4, oz - 0.4], [ox + 0.4, oz + 0.4], [ox - 0.4, oz + 0.4]], 1.1);
          for (const q of publicOf(PLAN, opts.publicWorks)) { const M = q.w.model, f = M.foot || [-0.3, -0.3, 0.3, 0.3], ped = q.w.pedestal, ph = ped ? ped.h : 0, r = q.rot * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r);
            const box = (hx0, hz0, hx1, hz1) => [[hx0, hz0], [hx1, hz0], [hx1, hz1], [hx0, hz1]].map(([lx, lz]) => [q.x + lx * cs + lz * sn, q.z - lx * sn + lz * cs]);
            const pw = Math.max(0.6, f[2] - f[0] + 0.3) / 2, pd = Math.max(0.6, f[3] - f[1] + 0.3) / 2;
            if (ph > 0) cast(box(-pw, -pd, pw, pd), ph);
            cast(box(f[0] * 0.8, f[1] * 0.8, f[2] * 0.8, f[3] * 0.8), ph + (M.dims_m ? M.dims_m[1] : 1.5), 0.55); } }
      }
      if (gw > 0) { y.save(); y.globalCompositeOperation = 'multiply'; y.fillStyle = `rgb(${[0.6, 0.62, 0.7].map(v => Math.round(255 * (1 - gw * (1 - v))))})`; y.fillRect(0, 0, fw, fh); y.restore(); }      // (out of the low sun the hall is lit by the sky alone: a little darker and cooler, so the sun reads)
      y.save(); y.globalCompositeOperation = 'lighter'; y.drawImage(pl, 0, 0); y.restore();
    }
    if (env.day <= 0.3) {                                           // by night only a faint cool glow under the roof's openings (exposure-1222: the warm 'lamp' pools read as sun in a moonlit hall)
      const k = (1 - env.day / 0.3) * (1 - NB); y.save(); y.globalCompositeOperation = 'lighter';      // (the night band has no moonlight pools: its light is the lamps', painted after the houses)
      for (let i = 0; i < HX / 4; i++) for (let j = 0; j < HZ / 4; j++) { const big = (i + j) % 2 === 0, r = (big ? 1.05 : 0.6) * 2.2 * FP, cx = (2 + i * 4) * FP, cz = (2 + j * 4) * FP, g = y.createRadialGradient(cx, cz, 0, cx, cz, r);
        g.addColorStop(0, `rgba(196,208,232,${(0.08 * k).toFixed(3)})`); g.addColorStop(1, 'rgba(196,208,232,0)'); y.fillStyle = g; y.fillRect(cx - r, cz - r, 2 * r, 2 * r); }
      y.restore(); }
    lite(y, fw, fh, 0.5);
    // the night band: the floor carries its light in its own picture (no baked map: the night bake lit pools under the roof's openings as if the sun stood above them), the
    // stone dark and warm; the lamps' pools and the houses' doorways are painted on it once the houses stand (nightFloor, below)
    if (NB > 0) { y.save(); y.globalCompositeOperation = 'multiply'; const m = [1 - 0.05 * NB, 1 - 0.16 * NB, 1 - 0.34 * NB]; y.fillStyle = `rgb(${m.map(v => Math.round(255 * v))})`; y.fillRect(0, 0, fw, fh);
      y.globalCompositeOperation = 'lighter'; y.fillStyle = `rgb(${[30, 20, 9].map(v => Math.round(v * NB))})`; y.fillRect(0, 0, fw, fh); y.restore(); }      // (round 2: p11's floor is warm and lit, the lamps' glow everywhere on the polished stone)
    rect('hall-floor', 'wall', [0, 0], [HX, HZ], 0.02, true, NB > 0 ? null : jpg(c, 0.88));
    if (NB > 0) nightFloor = { c, y, FP, s: surfaces[surfaces.length - 1] };
    surfaces[surfaces.length - 1].detail = { texture: TERRAZZO_TILE, m: 4.8, k: 4, aligned: true, mat: 1, was: { texture: terrazzoDetail(), m: 0.8, k: 3.5 } }; surfaces[surfaces.length - 1].foot = 'stone';      // (terrazzo_tiles: 8 x 8 tiles in 4.8 m = 0.6 m tiles with their joints, chips of ~2 cm; read straight, a turned second read would skew the joints)      // (the painted floor is 16 px a metre: up close its chips are this tile, at their true size)
  }
  await breathe();
  // the pool of the Square, as a basin: a curb of honed dark basalt (0.42 m high, 0.45 m wide at the top), the water a hand below its rim: black-green, with the roof's round
  // openings lying on it (the sky, by day; the lamps, by night), a darker band of shade under the curb. The walk stays outside it (the pool's solids).
  if (PLAN.pool) {
    const [px0, pz0, px1, pz1] = PLAN.pool, RWD = 0.45, RHT = 0.42, WY = 0.3, xi0 = px0 + RWD, zi0 = pz0 + RWD, xi1 = px1 - RWD, zi1 = pz1 - RWD, mxp = (px0 + px1) / 2, mzp = (pz0 + pz1) / 2;
    const stone = (hex, w, h, grain) => { const c = canvas(w, h), x = c.getContext('2d'); x.fillStyle = tintHex(hex, { tint: tIn.map(v => Math.pow(v, 0.7)) }); x.fillRect(0, 0, w, h); noise(x, w, h, grain, 0.12); return jpg(c, 0.9); };
    const rimT = stone('#d8ccb2', 256, 64, 900), outT = stone('#c9bc9f', 256, 64, 700), inT = stone('#a99c82', 256, 64, 500);      // (travertine: the pool became the fountain's basin, 29.11)
    rect('pool-rim-n', 'wall', [px0, pz0], [px1, zi0], RHT, true, rimT); rect('pool-rim-s', 'wall', [px0, zi1], [px1, pz1], RHT, true, rimT);
    rect('pool-rim-w', 'wall', [px0, zi0], [xi0, zi1], RHT, true, rimT); rect('pool-rim-e', 'wall', [xi1, zi0], [px1, zi1], RHT, true, rimT);
    for (const [nm, cx, cz, nx, nz, len] of [['n', mxp, pz0, 0, -1, px1 - px0], ['s', mxp, pz1, 0, 1, px1 - px0], ['w', px0, mzp, -1, 0, pz1 - pz0], ['e', px1, mzp, 1, 0, pz1 - pz0]]) wall(`pool-out-${nm}`, cx, cz, nx, nz, len, { h: RHT, tex: outT, noSolid: true });
    for (const [nm, cx, cz, nx, nz, len] of [['n', mxp, zi0, 0, 1, xi1 - xi0], ['s', mxp, zi1, 0, -1, xi1 - xi0], ['w', xi0, mzp, 1, 0, zi1 - zi0], ['e', xi1, mzp, -1, 0, zi1 - zi0]]) wall(`pool-in-${nm}`, cx, cz, nx, nz, len, { h: RHT, tex: inT, noSolid: true });
    const W = xi1 - xi0, D = zi1 - zi0, PPM = 54, c = canvas(Math.round(W * PPM), Math.round(D * PPM)), y = c.getContext('2d'), day = env.day;
    const g = y.createLinearGradient(0, 0, 0, c.height); const wq = hex => NB > 0 ? tintHex(hex, { tint: [1 - 0.6 * NB, 1 - 0.6 * NB, 1 - 0.56 * NB] }) : hex; g.addColorStop(0, wq('#2f5552')); g.addColorStop(0.55, wq('#3d6c68')); g.addColorStop(1, wq('#335c58'));      // (by night the water is near black) y.fillStyle = g; y.fillRect(0, 0, c.width, c.height);
    y.globalCompositeOperation = 'lighter';
    for (let i = 0; i < HX / 4; i++) for (let j = 0; j < HZ / 4; j++) {          // the roof's openings (the same grid as the pools of sun on the floor), as they lie in dark water
      const big = (i + j) % 2 === 0, r = (big ? 1.05 : 0.6) * 1.5, cx = (2 + i * 4 - xi0) * PPM, cz = (2 + j * 4 - zi0) * PPM, rr = r * PPM;
      if (cx < -rr || cz < -rr || cx > c.width + rr || cz > c.height + rr) continue;
      const gr = y.createRadialGradient(cx, cz, 0, cx, cz, rr * 1.15); const a = 0.2 + 0.6 * day;
      gr.addColorStop(0, day > 0.3 ? `rgba(150,190,235,${a})` : NB > 0.5 ? 'rgba(52,78,140,0.42)' : 'rgba(255,200,140,0.3)'); gr.addColorStop(0.7, day > 0.3 ? `rgba(120,165,215,${a * 0.7})` : NB > 0.5 ? 'rgba(40,62,120,0.26)' : 'rgba(255,190,130,0.18)');      // (night band: the openings lie in the water as the night sky) gr.addColorStop(1, 'rgba(120,165,215,0)');
      y.save(); y.translate(cx, cz); y.scale(1, 0.62); y.translate(-cx, -cz); y.fillStyle = gr; y.fillRect(cx - rr * 1.2, cz - rr * 1.2, rr * 2.4, rr * 2.4); y.restore();
    }
    y.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 70; i++) { const rx = Math.random() * c.width, rz = Math.random() * c.height, l = 20 + Math.random() * 90; y.fillStyle = `rgba(210,230,240,${0.02 + Math.random() * 0.05})`; y.fillRect(rx - l / 2, rz, l, 1 + Math.random() * 1.2); }     // (a few faint ripple lines)
    if (NB > 0.5) for (let i = 0; i < 90; i++) { const rx = Math.random() * c.width, rz = c.height * (0.15 + 0.85 * Math.random()), l = 14 + Math.random() * 70; y.fillStyle = `rgba(255,190,120,${(0.04 + Math.random() * 0.1).toFixed(3)})`; y.fillRect(rx - l / 2, rz, l, 1 + Math.random()); }      // (night band: the lit doorways broken in the ripples)
    const sh = y.createLinearGradient(0, 0, 0, 26); sh.addColorStop(0, 'rgba(0,0,0,0.55)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); y.fillStyle = sh; y.fillRect(0, 0, c.width, 26);          // (the curb's shade on the water)
    rect('pool-water', 'wall', [xi0, zi0], [xi1, zi1], WY, true, jpg(c, 0.9));
  }
  {
    const FP = HALL_PX, fw = HX * FP, fh = HZ * FP, c = canvas(fw, fh), y = c.getContext('2d'), night = env.day < 0.3;
    // (realism 21.12, gap 1: the soffit is lit only by the bounce from the floor and the glass, so by day it is the darkest plane of the hall, as at Louvre-Lens: it was the
    //  floor's own brightness (luma 0.79 against the photo's 0.26-0.58); now a mid stone grey, brighter within ~9 m of the glass walls, with the bright openings standing out of it)
    y.fillStyle = night ? (NB > 0.5 ? '#665241' : '#4a4846') : '#98928a'; y.fillRect(0, 0, fw, fh);      // (night band: the concrete a little warm, lit from below by the lamps)
    if (NB > 0) for (const { d } of houseList) { const hx = (d.c[0] + d.o[0] * 4) * FP, hz = (d.c[1] + d.o[1] * 4) * FP, rr = 12 * FP, gw = y.createRadialGradient(hx, hz, 0, hx, hz, rr);      // the lit houses' bounce on the soffit above them
      gw.addColorStop(0, `rgba(255,190,120,${(0.24 * NB).toFixed(3)})`); gw.addColorStop(1, 'rgba(255,196,130,0)'); y.fillStyle = gw; y.fillRect(hx - rr, hz - rr, 2 * rr, 2 * rr); }
    if (!night) { const side = (x0, z0, x1, z1) => { const g = y.createLinearGradient(x0 * FP, z0 * FP, x1 * FP, z1 * FP); g.addColorStop(0, 'rgba(236,232,224,0.42)'); g.addColorStop(1, 'rgba(236,232,224,0)'); y.fillStyle = g; y.fillRect(0, 0, fw, fh); };
      side(0, 0, 9, 0); side(HX, 0, HX - 9, 0); side(0, 0, 0, 9); side(0, HZ, 0, HZ - 9); }
    if (goldW > 0) { y.save(); y.globalCompositeOperation = 'multiply'; y.fillStyle = `rgb(${[1, 0.9, 0.76].map(v => Math.round(255 * (1 - goldW * (1 - v))))})`; y.fillRect(0, 0, fw, fh); y.restore(); }      // (at five the soffit is lit by the bounce off a sunlit floor: warm)
    noise(y, fw, fh, 9000, 0.07);
    for (let i = 0; i < HX / 4; i++) for (let j = 0; j < HZ / 4; j++) {
      const r = ((i + j) % 2 === 0 ? 1.05 : 0.6) * 1.35 * FP, cx = (2 + i * 4) * FP, cz = (2 + j * 4) * FP, gr = y.createRadialGradient(cx, cz, 0, cx, cz, r);
      if (night && NB > 0.5) {      // the night band: the opening holds the night sky, deep blue with a crisp edge, a few stars, the lit reveal of the roof's thickness round it; the moon in one
        y.fillStyle = 'rgba(150,128,104,0.55)'; y.beginPath(); y.arc(cx, cz, r * 1.06, 0, Math.PI * 2); y.fill();
        const gs = y.createRadialGradient(cx, cz, 0, cx, cz, r); gs.addColorStop(0, 'rgb(24,44,92)'); gs.addColorStop(0.8, 'rgb(30,52,104)'); gs.addColorStop(1, 'rgb(40,62,116)'); y.fillStyle = gs; y.beginPath(); y.arc(cx, cz, r, 0, Math.PI * 2); y.fill();
        let sd = (i * 92821 + j * 68917) % 2147483647 || 7; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
        for (let k = 0, n = 1 + Math.floor(rn() * 3); k < n; k++) { const t = rn() * Math.PI * 2, q = Math.sqrt(rn()) * r * 0.86, z2 = rn() < 0.2 ? 1.6 : 1; y.fillStyle = `rgba(232,236,255,${(0.35 + rn() * 0.4).toFixed(2)})`; y.fillRect(cx + Math.cos(t) * q - 0.5, cz + Math.sin(t) * q - 0.5, z2, z2); }
        if (2 + i * 4 === MOON[0] && 2 + j * 4 === MOON[1]) { const mx = cx + r * 0.34, mz = cz - r * 0.3, mr = 0.3 * FP, gm = y.createRadialGradient(mx, mz, mr * 0.9, mx, mz, mr * 3.2);
          gm.addColorStop(0, 'rgba(200,212,240,0.45)'); gm.addColorStop(1, 'rgba(200,212,240,0)'); y.save(); y.beginPath(); y.arc(cx, cz, r, 0, Math.PI * 2); y.clip(); y.fillStyle = gm; y.fillRect(mx - mr * 3.2, mz - mr * 3.2, mr * 6.4, mr * 6.4); y.restore();
          y.fillStyle = 'rgb(246,244,232)'; y.beginPath(); y.arc(mx, mz, mr, 0, Math.PI * 2); y.fill(); y.fillStyle = 'rgba(190,188,176,0.5)'; y.beginPath(); y.arc(mx - mr * 0.3, mz + mr * 0.2, mr * 0.28, 0, 7); y.arc(mx + mr * 0.25, mz - mr * 0.3, mr * 0.18, 0, 7); y.fill(); }
      } else if (night) { gr.addColorStop(0, 'rgba(74,90,126,1)'); gr.addColorStop(0.5, 'rgba(70,84,118,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); y.fillStyle = gr; y.fillRect(cx - r, cz - r, 2 * r, 2 * r); }
      else {      // (by day, a real opening seen from below: sky blown out to near white with only a trace of blue at the rim, a crisp edge, a thin shade line where the roof's thickness meets it, and the soffit round it lit by the bounce)
        const g2 = y.createRadialGradient(cx, cz, r * 0.9, cx, cz, r * 2.2); g2.addColorStop(0, 'rgba(255,250,238,0.5)'); g2.addColorStop(0.35, 'rgba(255,248,235,0.16)'); g2.addColorStop(1, 'rgba(255,248,235,0)'); y.fillStyle = g2; y.fillRect(cx - r * 2.2, cz - r * 2.2, r * 4.4, r * 4.4);
        y.strokeStyle = 'rgba(96,88,78,0.30)'; y.lineWidth = Math.max(1.5, r * 0.07); y.beginPath(); y.arc(cx, cz, r * 1.01, 0, Math.PI * 2); y.stroke();
        const g3 = y.createRadialGradient(cx, cz, 0, cx, cz, r); const sk = (c, a) => `rgba(${c.map((v, i) => Math.round(v + ([255, 238, 214][i] * (0.97 - 0.12 * a) - v) * goldW * 0.75))},${a < 1 ? 1 : 0})`;      // (the golden sky through the openings: warm and pale, a little deeper at the rim)
        g3.addColorStop(0, sk([253, 254, 255], 0)); g3.addColorStop(0.6, sk([240, 247, 255], 0.6)); g3.addColorStop(0.9, sk([208, 228, 249], 0.9)); g3.addColorStop(0.965, sk([196, 219, 245], 0.965)); g3.addColorStop(1, sk([196, 219, 245], 1)); y.fillStyle = g3; y.fillRect(cx - r, cz - r, 2 * r, 2 * r);
      }
    }
    rect('hall-roof', 'ceiling', [0, 0], [HX, HZ], HH, false, jpg(c, 0.9));
    // light shafts: a few of the roof's round openings let down a faint beam of dusty light along the sun's slant (two crossed soft planes each, one shared small texture); only by day
    if (env.day > 0.12) {
      const sx = -Math.cos(sunA), sz = -Math.sin(sunA), shift = HH / Math.tan(sunEl), L = Math.hypot(shift, HH), vv = [sx * shift / L, -HH / L, sz * shift / L], px = -sz, pz = sx;
      const tc = canvas(64, 256), tx = tc.getContext('2d'), a0 = (0.15 + 0.2 * (1 - Math.sin(sunEl))) * Math.min(1, env.day * 1.4) * (1 - 0.55 * env.warm);      // (a low sun's shafts were a white haze over the whole hall at 17h: exposure-1222)
      const gx = tx.createLinearGradient(0, 0, 64, 0); gx.addColorStop(0, 'rgba(255,246,226,0)'); gx.addColorStop(0.5, `rgba(255,246,226,${a0.toFixed(3)})`); gx.addColorStop(1, 'rgba(255,246,226,0)'); tx.fillStyle = gx; tx.fillRect(0, 0, 64, 256);
      tx.globalCompositeOperation = 'destination-in'; const gy = tx.createLinearGradient(0, 0, 0, 256); gy.addColorStop(0, 'rgba(0,0,0,1)'); gy.addColorStop(0.55, 'rgba(0,0,0,0.55)'); gy.addColorStop(1, 'rgba(0,0,0,0)'); tx.fillStyle = gy; tx.fillRect(0, 0, 64, 256);
      const beam = tc.toDataURL('image/png');
      let n = 0;
      for (let i = 0; i < HX / 4; i++) for (let j = 0; j < HZ / 4; j++) {
        if ((i + j) % 2 !== 0 || (i * 7 + j * 3) % 11 !== 0) continue;
        const r = 1.05 * 1.5, cx = 2 + i * 4, cz = 2 + j * 4, top = [cx, HH - 0.03, cz];
        surfaces.push({ name: `beam${n}a`, kind: 'wall', glass: true, batch: 'beam', texture: beam, origin: [top[0] - px * r, top[1], top[2] - pz * r], u: [px, 0, pz], v: vv, size: [2 * r, L], normal: [sx, 0, sz], openings: [] });
        surfaces.push({ name: `beam${n}b`, kind: 'wall', glass: true, batch: 'beam', texture: beam, origin: [top[0] - sx * r, top[1], top[2] - sz * r], u: [sx, 0, sz], v: vv, size: [2 * r, L], normal: [px, 0, pz], openings: [] });
        n++;
      }
    }
  }
  const glassWall = (name, x0, z0, x1, z1, nx, nz, door) => {
    const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, S = 20, cw = Math.round(L * S), ch = Math.round(HH * S), c = canvas(cw, ch), y = c.getContext('2d');
    // glass that reads as glass (baked, costs nothing while walking): a wash, the sky's and the floor's sheen at the top and the foot, soft diagonal reflections of the room, a green cast at each pane's edge,
    // mullions with a lit edge and a soft shadow, transoms, a little dirt at the foot
    let seed = 7; for (const ch2 of name) seed = (seed * 31 + ch2.charCodeAt(0)) % 9973; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    y.fillStyle = 'rgba(228,240,244,0.06)'; y.fillRect(0, 0, cw, ch);
    let g = y.createLinearGradient(0, 0, 0, ch * 0.4); g.addColorStop(0, 'rgba(238,246,252,0.2)'); g.addColorStop(1, 'rgba(238,246,252,0)'); y.fillStyle = g; y.fillRect(0, 0, cw, ch * 0.4);
    g = y.createLinearGradient(0, ch * 0.78, 0, ch); g.addColorStop(0, 'rgba(214,208,192,0)'); g.addColorStop(1, 'rgba(214,208,192,0.16)'); y.fillStyle = g; y.fillRect(0, ch * 0.78, cw, ch * 0.22);
    for (let b = 0; b < Math.max(2, Math.round(L / 22)); b++) { const bx = rnd() * cw, bw = (1.4 + rnd() * 2.6) * S, lean = ch * 0.22; g = y.createLinearGradient(bx, 0, bx + bw, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${0.06 + rnd() * 0.05})`); g.addColorStop(1, 'rgba(255,255,255,0)'); y.fillStyle = g;
      y.beginPath(); y.moveTo(bx, 0); y.lineTo(bx + bw, 0); y.lineTo(bx + bw - lean, ch); y.lineTo(bx - lean, ch); y.closePath(); y.fill(); }
    const PANE = 1.9, mull = [], trans = [0.3 * HH, 0.62 * HH]; for (let k = 0; k <= L; k += PANE) mull.push(Math.min(cw - 3, k * S));
    for (const m of mull) { for (const sgn of [1, -1]) { g = y.createLinearGradient(m, 0, m + sgn * 0.14 * S, 0); g.addColorStop(0, 'rgba(110,165,150,0.2)'); g.addColorStop(1, 'rgba(110,165,150,0)'); y.fillStyle = g; y.fillRect(sgn > 0 ? m : m - 0.14 * S, 0, 0.14 * S, ch); } }
    for (const m of mull) { g = y.createLinearGradient(m + 3, 0, m + 3 + 0.22 * S, 0); g.addColorStop(0, 'rgba(20,24,28,0.22)'); g.addColorStop(1, 'rgba(20,24,28,0)'); y.fillStyle = g; y.fillRect(m + 3, 0, 0.22 * S, ch);
      y.fillStyle = 'rgba(40,44,48,0.9)'; y.fillRect(m, 0, 3, ch); y.fillStyle = 'rgba(255,255,255,0.32)'; y.fillRect(m - 1, 0, 1, ch); }
    for (const hh of trans) { const ty = hh * S; g = y.createLinearGradient(0, ty + 3, 0, ty + 3 + 0.2 * S); g.addColorStop(0, 'rgba(20,24,28,0.22)'); g.addColorStop(1, 'rgba(20,24,28,0)'); y.fillStyle = g; y.fillRect(0, ty + 3, cw, 0.2 * S); y.fillStyle = 'rgba(40,44,48,0.9)'; y.fillRect(0, ty, cw, 3); y.fillStyle = 'rgba(255,255,255,0.3)'; y.fillRect(0, ty - 1, cw, 1); }
    y.fillStyle = 'rgba(40,44,48,0.9)'; y.fillRect(0, 0, cw, 5); y.fillRect(0, ch - 5, cw, 5);
    for (let d = 0; d < L * 38; d++) { const dy = ch - Math.pow(rnd(), 2.2) * 1.8 * S; y.fillStyle = `rgba(96,86,70,${(0.03 + rnd() * 0.05).toFixed(3)})`; y.fillRect(rnd() * cw, dy, 1 + rnd() * 3, 1 + rnd() * 2); }
    surfaces.push({ name, kind: 'wall', glass: true, texture: c.toDataURL('image/png'), origin: [x0, HH, z0], u: [ux, 0, uz], v: [0, -1, 0], size: [L, HH], normal: [nx, 0, nz], openings: door ? [{ from: door[0], to: door[1], height: 3.8, arch: false, depth: 0.1, through: true, bare: true }] : [] });
    let a = 0; for (const [f, t] of [...(door ? [door] : []), [L, L]].sort((p, q) => p[0] - q[0])) { if (f > a + 0.01) solids.push([x0 + ux * a, z0 + uz * a, x0 + ux * f, z0 + uz * f]); a = Math.max(a, t); }
  };
  await breathe();
  glassWall('glass-n', 0, 0, HX, 0, 0, 1); glassWall('glass-e', HX, 0, HX, HZ, -1, 0); glassWall('glass-w', 0, 0, 0, HZ, 1, 0); glassWall('glass-s', 0, HZ, HX, HZ, 0, -1, PLAN.entrance.at);
  if (PLAN.pool) { const [a0, b0, a1, b1] = PLAN.pool; solids.push([a0, b0, a1, b0], [a1, b0, a1, b1], [a1, b1, a0, b1], [a0, b1, a0, b0]); }                 // (the pool)
  const tints = ['#f2ece2', '#d6ccbc', '#e8dccb', '#efe8dc', '#c9a690', '#e6dccb', '#d8cdbb', '#f2ece2'];     // the houses' outer finish: lime white, limestone, sand, terracotta ... (each its own, all warm: the vision's houses read as warm stone from the hall, look p06)
  // board-formed concrete for the piers: mottled, vertical board grain, pour joints every 2.4 m, tie holes on a 1.2 m grid, the foot a little dirty (baked once; the six piers share it)
  const concreteTex = hex => { const cw = 128, ch = 1280, c = canvas(cw, ch), x = c.getContext('2d'); let sd = 11; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    x.fillStyle = hex; x.fillRect(0, 0, cw, ch);
    for (let k = 0; k < 26; k++) { const cx = r() * cw, cy = r() * ch, rr = 18 + r() * 50, g = x.createRadialGradient(cx, cy, 0, cx, cy, rr), dk = r() < 0.5; g.addColorStop(0, dk ? 'rgba(70,66,60,0.10)' : 'rgba(255,255,255,0.10)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(cx - rr, cy - rr, rr * 2, rr * 2); }
    for (let k = 0; k < 40; k++) { const bx = Math.round(k * cw / 40); x.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '60,56,50'},${(0.025 + r() * 0.04).toFixed(3)})`; x.fillRect(bx, 0, 1 + Math.round(r() * 2), ch); }
    for (let k = 0; k < 5200; k++) { x.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '70,64,58'},${(r() * 0.2).toFixed(3)})`; x.fillRect(r() * cw, r() * ch, 1 + r() * 2, 1 + r() * 2); }
    for (let k = 1; k < 6; k++) { const jy = Math.round(k * 2.4 * ch / 14); x.fillStyle = 'rgba(48,44,40,0.35)'; x.fillRect(0, jy, cw, 2); x.fillStyle = 'rgba(255,255,255,0.22)'; x.fillRect(0, jy + 2, cw, 1); }
    for (let k = 0; k < 12; k++) for (const hx of [cw * 0.2, cw * 0.8]) { const hy = (0.6 + k * 1.2) * ch / 14; x.fillStyle = 'rgba(40,36,32,0.5)'; x.beginPath(); x.arc(hx, hy, 3, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,255,255,0.28)'; x.lineWidth = 1; x.beginPath(); x.arc(hx, hy + 0.6, 3.6, 0.2, 2.9); x.stroke(); }
    const g = x.createLinearGradient(0, ch * 0.88, 0, ch); g.addColorStop(0, 'rgba(70,60,48,0)'); g.addColorStop(1, 'rgba(70,60,48,0.28)'); x.fillStyle = g; x.fillRect(0, ch * 0.88, cw, ch * 0.12);
    const t = x.createLinearGradient(0, 0, 0, ch * 0.08); t.addColorStop(0, 'rgba(70,64,58,0.2)'); t.addColorStop(1, 'rgba(70,64,58,0)'); x.fillStyle = t; x.fillRect(0, 0, cw, ch * 0.08);
    return jpg(c, 0.9); };
  const wallTex = (hex, dark) => { const c = canvas(64, 256), x = c.getContext('2d'); x.fillStyle = hex; x.fillRect(0, 0, 64, 256);
    const t = x.createLinearGradient(0, 0, 0, 40); t.addColorStop(0, 'rgba(120,108,92,0.16)'); t.addColorStop(1, 'rgba(120,108,92,0)'); x.fillStyle = t; x.fillRect(0, 0, 64, 40);
    const b = x.createLinearGradient(0, 190, 0, 256); b.addColorStop(0, 'rgba(70,58,44,0)'); b.addColorStop(1, 'rgba(70,58,44,0.2)'); x.fillStyle = b; x.fillRect(0, 190, 64, 66);
    x.fillStyle = 'rgba(255,255,255,0.3)'; x.fillRect(0, 243, 64, 13); x.fillStyle = 'rgba(60,50,40,0.3)'; x.fillRect(0, 242, 64, 1.5); if (dark) noise(x, 64, 256, 500, 0.08); const u = jpg(c); skirted.add(u); return u; };
  // a house's gallery wall (look p06, the vision's houses): warm white plaster lit from a cove under the ceiling (brightest at the top, a shadow gap where it meets the
  //   ceiling, falling off downwards) and an oiled-oak skirting with its shadow gap. Same 12.5/256 skirting band as wallTex, so the shader's lip sits on its top. 0 draws.
  const galleryWall = hex => { const c = canvas(64, 256), x = c.getContext('2d'); x.fillStyle = hex; x.fillRect(0, 0, 64, 256);
    const t = x.createLinearGradient(0, 0, 0, 120); t.addColorStop(0, 'rgba(255,251,242,0.55)'); t.addColorStop(1, 'rgba(255,251,242,0)'); x.fillStyle = t; x.fillRect(0, 0, 64, 120);
    const m = x.createLinearGradient(0, 90, 0, 242); m.addColorStop(0, 'rgba(96,80,60,0)'); m.addColorStop(1, 'rgba(96,80,60,0.13)'); x.fillStyle = m; x.fillRect(0, 90, 64, 152);
    x.fillStyle = 'rgba(70,60,48,0.45)'; x.fillRect(0, 0, 64, 1.5);
    x.fillStyle = '#86664a'; x.fillRect(0, 243, 64, 13);
    for (let k = 0; k < 9; k++) { x.fillStyle = `rgba(${k % 2 ? '60,40,24' : '170,136,100'},${(0.12 + (k % 3) * 0.05).toFixed(2)})`; x.fillRect(0, 244 + k * 1.3, 64, 0.6); }
    x.fillStyle = 'rgba(220,190,150,0.5)'; x.fillRect(0, 243, 64, 0.8); x.fillStyle = 'rgba(40,30,22,0.55)'; x.fillRect(0, 241.5, 64, 1.5);
    const u = jpg(c); skirted.add(u); return u; };
  // a house's ceiling: warm white with a light cove round its edge (a bright recessed band, its lip's shadow line inside it, the light falling off towards the middle),
  //   and, where the house has one, a laylight in the middle. 8 x 6 m on 256 x 192 px. 0 draws.
  const coveCeil = lay => { const c = canvas(256, 192), x = c.getContext('2d'), B = 11; x.fillStyle = '#eeeae2'; x.fillRect(0, 0, 256, 192);
    const g = x.createRadialGradient(128, 96, 10, 128, 96, 150); g.addColorStop(0, 'rgba(90,78,62,0.1)'); g.addColorStop(1, 'rgba(90,78,62,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 192);
    for (let k = 0; k < 18; k++) { const a = 0.22 * (1 - k / 18); x.strokeStyle = `rgba(255,250,240,${a.toFixed(3)})`; x.lineWidth = 1; x.strokeRect(B + k + 0.5, B + k + 0.5, 256 - 2 * (B + k) - 1, 192 - 2 * (B + k) - 1); }
    x.fillStyle = '#fffdf7'; x.fillRect(0, 0, 256, B); x.fillRect(0, 192 - B, 256, B); x.fillRect(0, 0, B, 192); x.fillRect(256 - B, 0, B, 192);
    const e = (x0, y0, x1, y1) => { const q = x.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(255,236,206,0.5)'); return q; };
    x.fillStyle = e(0, B, 0, 0); x.fillRect(0, 0, 256, B); x.fillStyle = e(0, 192 - B, 0, 192); x.fillRect(0, 192 - B, 256, B);
    x.strokeStyle = 'rgba(80,68,54,0.5)'; x.lineWidth = 1.5; x.strokeRect(B, B, 256 - 2 * B, 192 - 2 * B);
    if (lay) { x.fillStyle = 'rgba(150,140,126,0.55)'; x.fillRect(62, 44, 132, 104); x.fillStyle = '#fbfaf6'; x.fillRect(66, 48, 124, 96);
      x.strokeStyle = 'rgba(190,184,174,0.6)'; x.lineWidth = 1; for (let k = 1; k < 4; k++) { x.beginPath(); x.moveTo(66 + k * 31, 48); x.lineTo(66 + k * 31, 144); x.stroke(); } for (let k = 1; k < 3; k++) { x.beginPath(); x.moveTo(66, 48 + k * 32); x.lineTo(190, 48 + k * 32); x.stroke(); } }
    return jpg(c, 0.9); };
  const floorTex = k => { const P = 64, w = RW * P, h = RD * P, c = canvas(w, h), x = c.getContext('2d');
    if (k === 0) {                                                  // oak boards: each its own tone, long grain, a few knots, bevelled edges, end joints staggered row by row
      x.fillStyle = '#cdb68f'; x.fillRect(0, 0, w, h); const pw = 0.16 * P; let row = 0;
      for (let q = 0; q < h; q += pw, row++) { let px = -((row * 0.37) % 1) * 1.8 * P;
        while (px < w) { const len = (1.1 + Math.random() * 1.3) * P, tone = Math.random(), r0 = 200 + tone * 26 - 10, g0 = 172 + tone * 24 - 10, b0 = 128 + tone * 20 - 10;
          x.fillStyle = `rgb(${r0 | 0},${g0 | 0},${b0 | 0})`; x.fillRect(px, q, len, pw);
          for (let g = 0; g < 7; g++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '120,86,50' : '255,244,220'},${(0.04 + Math.random() * 0.07).toFixed(3)})`; x.fillRect(px, q + Math.random() * pw, len, 0.6 + Math.random()); }
          if (Math.random() < 0.12) { const kx = px + Math.random() * len, ky = q + pw * 0.5, kg = x.createRadialGradient(kx, ky, 0, kx, ky, 3.2); kg.addColorStop(0, 'rgba(96,64,34,0.55)'); kg.addColorStop(1, 'rgba(96,64,34,0)'); x.fillStyle = kg; x.fillRect(kx - 4, ky - 4, 8, 8); }
          x.fillStyle = 'rgba(70,50,30,0.5)'; x.fillRect(px, q, 1, pw); px += len; }
        x.fillStyle = 'rgba(255,248,230,0.3)'; x.fillRect(0, q, w, 1); x.fillStyle = 'rgba(70,50,30,0.38)'; x.fillRect(0, q + pw - 1.2, w, 1.2); }
      const sh = x.createLinearGradient(0, 0, w, h); sh.addColorStop(0, 'rgba(255,255,255,0.05)'); sh.addColorStop(1, 'rgba(70,50,30,0.06)'); x.fillStyle = sh; x.fillRect(0, 0, w, h); }
    else if (k === 1) {                                             // warm polished concrete with its aggregate showing (look p06: the vision's houses stand on a warm, flecked floor, not a grey slab)
      x.fillStyle = '#c7bcab'; x.fillRect(0, 0, w, h); noise(x, w, h, 4000, 0.08);
      for (let q = 0; q < w * h / 90; q++) { const r = Math.random(); x.fillStyle = r < 0.55 ? `rgba(250,246,238,${(0.35 + Math.random() * 0.4).toFixed(2)})` : r < 0.85 ? `rgba(150,128,104,${(0.3 + Math.random() * 0.3).toFixed(2)})` : `rgba(70,60,52,${(0.3 + Math.random() * 0.3).toFixed(2)})`; x.fillRect(Math.random() * w, Math.random() * h, 0.8 + Math.random() * 1.4, 0.8 + Math.random() * 1.2); }
      x.strokeStyle = 'rgba(90,76,60,0.16)'; for (let q = 0; q <= w; q += 2 * P) { x.beginPath(); x.moveTo(q, 0); x.lineTo(q, h); x.stroke(); } }
    else { x.fillStyle = '#e1d6c2'; x.fillRect(0, 0, w, h); for (let q = 0; q < h; q += 0.3 * P) { x.fillStyle = `rgba(255,255,255,${0.04 + Math.random() * 0.06})`; x.fillRect(0, q, w, 0.3 * P); } }
    const e = 0.5 * P, edge = (ax, ay, bx, by, rx, ry, rw, rh) => { const g = x.createLinearGradient(ax, ay, bx, by); g.addColorStop(0, 'rgba(60,44,28,0.2)'); g.addColorStop(1, 'rgba(60,44,28,0)'); x.fillStyle = g; x.fillRect(rx, ry, rw, rh); };
    edge(0, 0, 0, e, 0, 0, w, e); edge(0, h, 0, h - e, 0, h - e, w, e); edge(0, 0, e, 0, 0, 0, e, h); edge(w, 0, w - e, 0, w - e, 0, e, h); return jpg(c, 0.9); };
  const sky = (() => { const c = canvas(256, 192), x = c.getContext('2d'); x.fillStyle = '#e9e7e1'; x.fillRect(0, 0, 256, 192); x.fillStyle = '#ffffff'; x.fillRect(40, 34, 176, 124);
    const g = x.createRadialGradient(128, 96, 0, 128, 96, 120); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(220,226,230,0.5)'); x.fillStyle = g; x.fillRect(40, 34, 176, 124); return jpg(c); })();

  await breathe();
  const pierTex = concreteTex(tintHex('#bfbcb5', { tint: tIn.map(v => Math.pow(v, 0.5)) }));
  for (const [x, z] of PLAN.piers) { const t = pierTex; for (const [nx, nz] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) wall(`pier${x}-${z}-${nx}${nz}`, x + nx * 0.7, z + nz * 0.7, nx, nz, 1.4, { h: HH, tex: t }); }       // (eight piers carry the roof)
  for (const q of surfaces) if (/^pier[0-9]/.test(q.name)) q.detail = { texture: PIER_TILE, m: 1.6, k: 2, mat: 1 };      // (the pier's board joints and tie holes (1.2 m grid) are in its picture; this is the concrete's own pores and brushed grain, at true size)
  const directory = [];
  const hotspots = [], floorPads = [];
  await breathe();
  // --- the houses: each as the street builds its room (a porch in the show's colour, three walls to hang on), turned to its own place
  const extraStands = [];
  // --- a pavilion that holds an exhibition designed before (r.original): the exhibition's OWN space is built in place inside a real
  //     building (plaster skin, a door with depth, the text beside it); stepping through the door is stepping into the original design.
  //     r.original = { design } (an artist's virtual room, built by buildRoom) | { spec } or { tour: url } (a photographed real space), base: path prefix for data/ files
  const buildOriginal = async (i, d, r, ft, col) => {
    const sp = await originalSpec(r.original, src), rm = sp.room, H = rm.height || 3.6, OH = outH(i, H), { o, c, r: R } = d, WT = PAV_WT, DW = 1.5;
    const virt = !!sp.surfaces.find(s => s.name === 'wall-x1' && (s.openings || []).length);
    // the door wall of the original and where its door is (local x/z), then the frame: local inward direction -> the pavilion's `o`
    let n, dc, dw = DW, dh = 2.6, ways = null, dws = null;          // ways: every opening of the door wall that is a way in (local centre, width, height); dws: the door wall and its openings
    if (virt) { const s = sp.surfaces.find(q => q.name === 'wall-x1'), op = s.openings[0]; n = [-1, 0]; dc = [rm.x1, s.origin[2] + (op.from + op.to) / 2]; dw = op.to - op.from; dh = op.height || dh;
      // the virtual room's own door is only marked here (the plaster skin carries the opening): left as it is, the viewer built a plain 'room beyond' box in front of it, which hid the door from the side the visitor comes from whenever the house stood exactly on an axis (what the Desk places at 90/270 degrees)
      for (const q of s.openings) { q.through = true; q.bare = true; q.depth = 0.01; delete q.view; } }
    // a photographed room that has an arch (or a full-height doorway) of its own: the way in is THROUGH it, never through a picture or a hole made elsewhere
    const walkable = op => !(op.sill > 0.05) && op.height >= 2.1 && op.to - op.from >= 0.9;
    const dr = !virt && sp.surfaces.filter(q => q.kind === 'wall').flatMap(q => (q.openings || []).filter(walkable).map(op => ({ s: q, op })))
      .sort((a, b) => (b.op.arch ? 1 : 0) - (a.op.arch ? 1 : 0) || (b.op.to - b.op.from) - (a.op.to - a.op.from))[0];
    if (dr) {
      const { s, op } = dr, m = (op.from + op.to) / 2; n = [s.normal[0], s.normal[2]]; dc = [s.origin[0] + s.u[0] * m, s.origin[2] + s.u[2] * m]; dw = op.to - op.from; dh = op.height;
      // EVERY real opening of that wall is a way out into the museum (the owner, 23.11: Ritual's second arch was left blocked by its photo): none stays a picture of what was behind it
      // one wall, one thickness: the room's own wall only marks the openings (no depth of its own, its photographed reveals dropped); the plaster skin
      //   outside carries the whole thickness, cut to the SAME shapes (the arch as an arch, the doorway as a doorway), so each opening has both jambs
      //   and its head through the full wall (the lead's review, 23.11: a rectangle cut in front of the arch, a jamb missing, a loose slab between)
      ways = s.openings.filter(walkable).map(q => { const mm = (q.from + q.to) / 2; q.through = true; q.bare = true; q.depth = 0.01; delete q.view;
        return { c: [s.origin[0] + s.u[0] * mm, s.origin[2] + s.u[2] * mm], w: q.to - q.from, h: q.height, arch: !!q.arch, rise: q.rise }; });
      const gone = new Set(s.openings.map((q, k) => q.through ? `${s.name}-o${k}-` : null).filter(Boolean));
      sp.surfaces = sp.surfaces.filter(x => !(x.kind === 'reveal' && [...gone].some(g => x.name.startsWith(g))));
      dws = { s, ops: s.openings };
    } else if (!virt) {
      const s = sp.surfaces.find(q => q.kind === 'wall' && Math.abs(q.normal[2] - 1) < 0.01 && q.u[0] > 0.99);
      n = [0, 1]; dc = [(rm.x0 + rm.x1) / 2, rm.z0];
      if (s) { const a = dc[0] - s.origin[0]; (s.openings = s.openings || []).push({ from: a - DW / 2, to: a + DW / 2, height: dh, arch: false, depth: 0.2, through: true, bare: true }); }
    }
    // a wall of glass in the original (the baked glass pavilion: a photograph of a garden over its whole wall, the way in cut into it): inside the museum it is
    //   real glazing, dark mullions with open panes (a transom over the door), so what is seen through it is the museum's own hall, never the show's garden, trees or
    //   sky; the end bays stay plaster (the text hangs there); the outer skin takes the same panes. The walls stay solid: a window is not a way through.
    let glazed = null, gw = null;
    { const w = sp.surfaces.find(x => x.kind === 'wall' && Math.abs(x.normal[2] - 1) < 0.01 && x.u[0] > 0.99 && ((sp.baked && sp.baked.plates) || []).some(p => p.wall === x.name && p.from <= 0.02 && p.to >= x.size[0] - 0.02 && p.z0 <= 0.02 && p.z1 >= x.size[1] - 0.6));
      if (w && w.size[0] >= 6) {
        const L = w.size[0], nb = Math.max(3, Math.round(L / 2)), gh = Math.min(w.size[1] - 0.4, 3.5), PO = 0.05, cuts = (w.openings || []).map(q => [q.from, q.to, q.height]).sort((a, b) => a[0] - b[0]), panes = [];
        for (let k = 1; k < nb - 1; k++) { let a = k * L / nb + PO, b = (k + 1) * L / nb - PO;
          for (const [f, t, dh2] of cuts) if (t > a && f < b) { if (f - PO > a + 0.3) panes.push([a, f - PO, 0, gh]); if (gh - dh2 > 2 * PO + 0.2) panes.push([Math.max(a, f), Math.min(b, t), dh2 + 2 * PO, gh]); a = Math.min(b, t) + PO; }      // (a mullion and a transom bar between the door and the panes: two holes that touch triangulate into a stray wedge across the door, 22.12 note 76/77)
          if (b > a + 0.3) panes.push([a, b, 0, gh]); }
        glazed = { panes, h: gh, door: cuts.length ? [cuts[0][0], cuts[0][1]] : null }; gw = w; if (!dws) dws = { s: w, ops: w.openings };
        const cv = canvas(L * 100, w.size[1] * 100), x = cv.getContext('2d'); x.fillStyle = '#1c1e20'; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#e9e6df';
        x.fillRect(0, 0, L / nb * 100, cv.height); x.fillRect((nb - 1) * L / nb * 100, 0, L / nb * 100, cv.height); w.texture = jpg(cv, 0.9); delete w.maxPx;
        (w.openings = w.openings || []).push(...panes.map(([f, t, sl, hh]) => ({ from: f, to: t, height: hh, sill: sl, arch: false, depth: 0.1, through: true, bare: true })));
        // the panes hold glass (the owner, 22.12 note 76: "the glass walls aren't visible, it looks open"): a faint cool wash, a sheen at the head and the foot and two soft
        //   diagonal reflections, in the panes only (the door stays open), midway between the room's wall and the plaster skin, seen from both sides
        { const S2 = 40, WH = w.size[1], gc = canvas(Math.round(L * S2), Math.round(WH * S2)), y = gc.getContext('2d');
          for (const [f, t, sl, hh] of panes) { const X0 = f * S2, X1 = t * S2, Y0 = (WH - hh) * S2, Y1 = (WH - sl) * S2, pw = X1 - X0, ph = Y1 - Y0;
            y.fillStyle = 'rgba(178,204,216,0.3)'; y.fillRect(X0, Y0, pw, ph);
            let g = y.createLinearGradient(0, Y0, 0, Y0 + ph * 0.35); g.addColorStop(0, 'rgba(240,248,252,0.2)'); g.addColorStop(1, 'rgba(240,248,252,0)'); y.fillStyle = g; y.fillRect(X0, Y0, pw, ph * 0.35);
            g = y.createLinearGradient(0, Y1 - ph * 0.2, 0, Y1); g.addColorStop(0, 'rgba(220,214,200,0)'); g.addColorStop(1, 'rgba(220,214,200,0.14)'); y.fillStyle = g; y.fillRect(X0, Y1 - ph * 0.2, pw, ph * 0.2);
            y.save(); y.beginPath(); y.rect(X0, Y0, pw, ph); y.clip();
            for (const [k, al] of [[0.22, 0.42], [0.6, 0.26]]) { const bx = X0 + pw * k, bw = Math.max(8, pw * 0.22), lean = ph * 0.35; g = y.createLinearGradient(bx, 0, bx + bw, 0);
              g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${al})`); g.addColorStop(1, 'rgba(255,255,255,0)'); y.fillStyle = g;
              y.beginPath(); y.moveTo(bx + lean, Y0); y.lineTo(bx + bw + lean, Y0); y.lineTo(bx + bw, Y1); y.lineTo(bx, Y1); y.closePath(); y.fill(); }
            y.restore(); y.fillStyle = 'rgba(255,255,255,0.4)'; y.fillRect(X0, Y0, pw, 2); y.fillRect(X0, Y0, 2, ph); y.fillStyle = 'rgba(40,52,58,0.3)'; y.fillRect(X0, Y1 - 2, pw, 2); y.fillRect(X1 - 2, Y0, 2, ph); }
          sp.surfaces.push({ name: w.name + '-glass', kind: 'wall', glass: true, texture: gc.toDataURL('image/png'), origin: [w.origin[0] - w.normal[0] * 0.11, w.origin[1], w.origin[2] - w.normal[2] * 0.11], u: w.u, v: w.v, size: [L, WH], normal: w.normal, openings: [] }); } } }
    // the artist's own stand that stands in the way in (in the tour the door was only a picture of glass; here it is the way in): slid sideways, with its works, to clear the door
    if (glazed) for (const st of sp.stands || []) { const hl = st.len / 2, d0 = (glazed.door || [0, 0]);
      if (st.rot % 180 !== 0 || st.z > 3.6 || !glazed.door || st.x + hl < glazed.door[0] - 0.3 || st.x - hl > glazed.door[1] + 0.3) continue;
      const room1 = rm.x1 - 0.6, room0 = rm.x0 + 0.6, right = room1 - (glazed.door[1] + 0.4) - hl * 2 >= (glazed.door[0] - 0.4) - room0 - hl * 2;
      const nx = right ? Math.min(room1 - hl, glazed.door[1] + 0.4 + hl) : Math.max(room0 + hl, glazed.door[0] - 0.4 - hl), dx = nx - st.x; if (Math.abs(dx) < 0.01) continue;
      const ox = st.x; st.x = +nx.toFixed(3);
      for (const q of sp.surfaces) if (q.stand === st.id || q.name.startsWith(st.id + '-')) q.origin = [q.origin[0] + dx, q.origin[1], q.origin[2]];
      sp.solids = (sp.solids || []).map(l => Math.abs(l[1] - st.z) < 0.01 && Math.abs(l[3] - st.z) < 0.01 && Math.min(l[0], l[2]) >= ox - hl - 0.01 && Math.max(l[0], l[2]) <= ox + hl + 0.01 ? [l[0] + dx, l[1], l[2] + dx, l[3]] : l);
      for (const w of sp.works || []) if (Math.abs(w.centre[2] - st.z) < 0.35 && Math.abs(w.centre[0] - ox) <= hl + 0.05) w.centre = [w.centre[0] + dx, w.centre[1], w.centre[2]]; }
    const tt = [-n[1], n[0]], Dp = [c[0] + o[0] * 0.25, c[1] + o[1] * 0.25];                 // (the door wall of the room stands 0.25 m behind the door line; the skin is in front of it)
    const W = (x, z) => { const px = x - dc[0], pz = z - dc[1], a = px * n[0] + pz * n[1], b = px * tt[0] + pz * tt[1]; return [Dp[0] + o[0] * a + R[0] * b, Dp[1] + o[1] * a + R[1] * b]; };
    const V = v => { const a = v[0] * n[0] + v[2] * n[1], b = v[0] * tt[0] + v[2] * tt[1]; return [o[0] * a + R[0] * b, v[1], o[1] * a + R[1] * b]; };
    const pre = `o${i}-`, ang = Math.atan2(V([1, 0, 0])[2], V([1, 0, 0])[0]) * 180 / Math.PI, swap = Math.abs(V([1, 0, 0])[2]) > 0.7;
    for (const s of sp.surfaces) {
      const q = { ...s, name: pre + s.name, normal: V(s.normal), u: V(s.u), v: V(s.v) }, p = W(s.origin[0], s.origin[2]); q.origin = [p[0], s.origin[1], p[1]];
      if (s.kind === 'floor') { q.kind = 'wall'; q.origin[1] = 0.03; delete q.tileXY; floorPads.push({ name: q.name, reflect: sp.floorReflect || [0, 0] }); }      // (its light and its gloss as in the tour: spec.floorPads)
      surfaces.push(q);
    }
    for (const w of sp.works || []) { const p = W(w.centre[0], w.centre[2]); works.push({ ...w, centre: [p[0], w.centre[1], p[1]], axes: w.axes.map(V) }); }
    for (const p of sp.plinths || []) { const q = W(p.x, p.z); plinthsOut.push({ ...p, id: pre + p.id, x: q[0], z: q[1], size: swap && Array.isArray(p.size) ? [p.size[1], p.size[0], p.size[2]] : p.size }); }
    for (const s of sp.stands || []) { const q = W(s.x, s.z); extraStands.push({ ...s, id: pre + s.id, x: q[0], z: q[1], rot: s.rot + ang }); }
    for (const [ax, az, bx, bz] of sp.solids || []) { const a = W(ax, az), b = W(bx, bz); solids.push([a[0], a[1], b[0], b[1]]); }
    // the room's four walls as solids (a gap at the door) and its plaster skin 0.22 m outside them, with the same opening
    const x0 = rm.x0, x1 = rm.x1, z0 = rm.z0, z1 = rm.z1, sides = [[[x0, z0], [x1, z0], [0, -1]], [[x1, z0], [x1, z1], [1, 0]], [[x1, z1], [x0, z1], [0, 1]], [[x0, z1], [x0, z0], [-1, 0]]];
    const skin = PAV_SAND ? washTex(nightSkin(P13[i % 4])) : wallTex(nightSkin(ft), false);
    sides.forEach(([a, b, out], k) => {
      const A = W(a[0], a[1]), B = W(b[0], b[1]), L = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L;
      const isDoor = Math.abs(out[0] * n[0] + out[1] * n[1] + 1) < 0.01, nv = V([out[0], 0, out[1]]);
      let holes = [];
      let shapes = [];
      if (isDoor) { shapes = (ways || [{ c: dc, w: dw, h: dh }]).map(g => { const Dw = W(g.c[0], g.c[1]), s = (Dw[0] - A[0]) * ux + (Dw[1] - A[1]) * uz; return { h: [s - g.w / 2 + WT, s + g.w / 2 + WT, 0, g.h], arch: !!g.arch, rise: g.rise }; }).sort((p, q) => p.h[0] - q.h[0]); holes = shapes.map(x => x.h); }
      if (glazed && isDoor) shapes = shapes.concat(glazed.panes.map(([f, t, sl, hh]) => { const P0 = W(gw.origin[0] + gw.u[0] * f, gw.origin[2] + gw.u[2] * f), P1 = W(gw.origin[0] + gw.u[0] * t, gw.origin[2] + gw.u[2] * t), s0 = (P0[0] - A[0]) * ux + (P0[1] - A[1]) * uz, s1 = (P1[0] - A[0]) * ux + (P1[1] - A[1]) * uz;
        return { h: [Math.min(s0, s1) + WT, Math.max(s0, s1) + WT, sl, hh], arch: false, pane: true }; }));
      let at = 0; for (const [f, t] of [...holes.map(h => [h[0] - WT, h[1] - WT]), [L, L]].sort((p, q) => p[0] - q[0])) { if (f > at + 0.01) solids.push([A[0] + ux * at, A[1] + uz * at, A[0] + ux * f, A[1] + uz * f]); at = Math.max(at, t); }
      wall(`${pre}skin${k}`, (A[0] + B[0]) / 2 + nv[0] * WT, (A[1] + B[1]) / 2 + nv[2] * WT, nv[0], nv[2], L + 2 * WT, { h: OH, tex: skin, holes: holes.map(h => [L - h[1], L - h[0], h[2], h[3]]), noSolid: true });
      // (no plaster-grain layer here: next to the tour's smooth plaster it read noisy, with a seam where its tile repeated; the lead's review, 23.11)
      if (shapes.length) surfaces[surfaces.length - 1].openings = shapes.map(x => ({ from: L + 2 * WT - x.h[1], to: L + 2 * WT - x.h[0], height: x.h[3], sill: x.h[2] || 0, arch: x.arch, rise: x.rise, depth: WT + 0.03, through: true, bare: !x.arch, ...(x.pane ? { pane: true } : {}) }));
      if (isDoor && NB > 0) nightDoors.push({ i, c, o, face: surfaces[surfaces.length - 1] });      // (the night's lamps wash this face: nightLamps, below)
      if (!PAV0) { const S0 = [A[0] - ux * WT + nv[0] * WT, A[1] - uz * WT + nv[2] * WT], LL = L + 2 * WT; let at = 0;      // (a thick wall: the visitor stops at its outer face, not at the room's wall inside it)
        for (const [f, t] of [...holes.map(h => [h[0], h[1]]), [LL, LL]].sort((p, q) => p[0] - q[0])) { if (f > at + 0.01) solids.push([S0[0] + ux * at, S0[1] + uz * at, S0[0] + ux * f, S0[1] + uz * f]); at = Math.max(at, t); }
        if (PAV_SAND) surfaces.push({ name: `${pre}cornice${k}`, kind: 'wall', glass: true, batch: 'cornice', texture: corniceTex, origin: [S0[0] + nv[0] * 0.012, OH, S0[1] + nv[2] * 0.012], u: [ux, 0, uz], v: [0, -1, 0], size: [LL, 0.42], normal: [nv[0], 0, nv[2]], openings: [] }); }
    });
    // a recessed shadow gap at the foot and a dark line under the top, like every house
    directory.push({ title: r.title, kind: 'room', note: T('{n} works', { n: (sp.works || []).length }), at: [c[0] - o[0] * 5.4, c[1] - o[1] * 5.4], look: Dp });
    // its text beside the door, on the skin
    const paras = textOf(r), he = /[֐-׿]/.test(paras.join('')), cv = canvas(640, 860), x = cv.getContext('2d');
    x.fillStyle = 'rgba(250,248,244,1)'; x.fillRect(0, 0, 640, 860); x.strokeStyle = col; x.lineWidth = 8; x.strokeRect(4, 4, 632, 852);
    x.fillStyle = 'rgba(40,36,30,0.94)'; x.textBaseline = 'top'; x.direction = he ? 'rtl' : 'ltr'; x.textAlign = he ? 'right' : 'left'; const X0 = he ? 600 : 40;
    let fs = 62; x.font = `italic 600 ${fs}px Georgia, serif`; while (x.measureText(r.title).width > 560 && fs > 28) { fs -= 2; x.font = `italic 600 ${fs}px Georgia, serif`; }
    x.fillText(r.title, X0, 40); let yy = 40 + fs + 22;
    { const by = byLine(r); if (by) { let bf = 34; x.font = `italic 400 ${bf}px Georgia, serif`; while (x.measureText(by).width > 560 && bf > 22) { bf -= 2; x.font = `italic 400 ${bf}px Georgia, serif`; } x.fillStyle = 'rgba(40,36,30,0.86)'; x.fillText(by, X0, yy); yy += bf + 16; } }
    const sub = r.curator ? T('Curated by {name}', { name: r.curator }) : r.sub; if (sub) { x.font = '400 28px Georgia, serif'; x.fillStyle = 'rgba(40,36,30,0.6)'; x.fillText(String(sub).slice(0, 44), X0, yy); yy += 48; }
    x.fillStyle = 'rgba(40,36,30,0.92)'; x.font = '400 34px Georgia, serif';
    const lines = []; let ln = ''; for (const w of paras.join(' ').split(/\s+/)) { const t = ln ? ln + ' ' + w : w; if (x.measureText(t).width > 560) { lines.push(ln); ln = w; } else ln = t; }
    if (ln) lines.push(ln); const room = Math.floor((790 - yy) / 44); lines.slice(0, room).forEach((l, k) => x.fillText(k === room - 1 && lines.length > room ? l + ' …' : l, X0, yy + k * 44));
    x.font = '600 26px system-ui, sans-serif'; x.fillStyle = col; x.textAlign = 'center'; x.direction = isHe ? 'rtl' : 'ltr'; x.fillText(isHe ? T('Tap to read') : he ? 'Tap to read · לחצו לקריאה' : 'Tap to read', 320, 812);
    // where it hangs: flush on the plaster skin of the door wall (the owner, 23.11: it hung half in the air past the wall's end), in a run of solid wall that holds it
    //   whole with a margin, the run nearest the main way in; never across an opening or past a corner
    let pw = 1.3; const M = 0.3;
    const runsOf = () => { if (!dws) return null; const L = dws.s.size[0], cut = dws.ops.map(q => [q.from, q.to]).sort((a, b) => a[0] - b[0]), out = []; let at = 0;
      for (const [f, t] of [...cut, [L, L]]) { if (f - at > 0) out.push([at, f]); at = Math.max(at, t); } return out; };
    let sLoc = null; const rs = runsOf();
    if (rs) { const mid = dr ? (dr.op.from + dr.op.to) / 2 : 0, fit = rs.filter(([a, b]) => b - a >= pw + 2 * M);
      if (!fit.length) { const best = rs.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0]; if (best) { pw = Math.max(0.7, best[1] - best[0] - 2 * M); fit.push(best); } }
      const at = ([a, b]) => Math.min(Math.max(mid, a + M + pw / 2), b - M - pw / 2);
      const pick = fit.sort((p, q) => Math.abs(at(p) - mid) - Math.abs(at(q) - mid))[0]; if (pick) sLoc = at(pick); }
    const ph = pw * 860 / 640, side = dw / 2 + 0.35 + pw / 2;
    const q = sLoc != null ? (() => { const s0 = dws.s, w = W(s0.origin[0] + s0.u[0] * sLoc, s0.origin[2] + s0.u[2] * sLoc); return [w[0] - o[0] * (WT + 0.004), w[1] - o[1] * (WT + 0.004)]; })()
      : [c[0] + R[0] * side + o[0] * (0.25 - WT - 0.004), c[1] + R[1] * side + o[1] * (0.25 - WT - 0.004)];      // (on the skin: the door wall stands 0.25 behind the door line, the skin WT in front of it)
    const o0 = [q[0] - R[0] * pw / 2, 0.9 + ph, q[1] - R[1] * pw / 2], u = [R[0], 0, R[1]], nrm = [-o[0], 0, -o[1]];
    surfaces.push({ name: `${pre}text`, kind: 'wall', texture: jpg(cv, 0.92), origin: o0, u, v: [0, -1, 0], size: [pw, ph], normal: nrm, openings: [] });
    hotspots.push({ id: r.slug, title: r.title, sub: r.curator ? T('Curated by {name}', { name: r.curator }) : (r.sub || ''), artists: r.artists || [], text: paras, lang: he ? 'he' : 'en', kind: 'text', origin: o0, u, v: [0, -1, 0], size: [pw, ph], normal: nrm, enter: null });
  };
  const WARM = ['#f3eee5', '#f1ebe1', '#f4f0e8', '#efe8dd'];
  const memo = f => { const m = new Map(); return k => { if (!m.has(k)) m.set(k, f(k)); return m.get(k); }; }, wallOf = memo(galleryWall), ceilOf = memo(coveCeil);      // (one picture per tone, shared by the houses that use it)
  for (const { d, r, k: i } of houseList) {
    const { o, c } = d, R = d.r, P = (a, b) => [c[0] + R[0] * a + o[0] * b, c[1] + R[1] * a + o[1] * b];
    const col = r.colour, M2 = MOUTH / 2, A0 = -RW / 2, A1 = RW / 2, rh = CL.RH[i % 8], dark = i % 8 === 1 || i % 8 === 4, fl = i % 3, ft = tints[d.j];
    const roomWall = wallOf(WARM[i % 4]), ceil = ceilOf(i % 2 === 0);      // (inside: warm white plaster, an oak skirting, a cove of light under the ceiling, whatever the outside's finish: look p06)
    if (r.original) { await buildOriginal(i, d, r, ft, col); continue; }
    wall(`th${i}l`, ...P(-M2, VD / 2), R[0], R[1], VD, { h: DOOR_H, tex: plain(tintHex(shade(col, 0.8), envIn)) });
    wall(`th${i}r`, ...P(M2, VD / 2), -R[0], -R[1], VD, { h: DOOR_H, tex: plain(tintHex(shade(col, 0.92), envIn)) });
    orect(`th${i}-ceil`, 'ceiling', P, R, o, -M2, M2, 0, VD, DOOR_H, false, plain(shade(col, 0.96)));
    orect(`th${i}-floor`, 'wall', P, R, o, -M2, M2, 0, VD, 0.032, true, plain(shade(col, 0.88)));
    surfaces[surfaces.length - 1].detail = { texture: FLOORC_TILE, m: 2, k: 1.6, mat: 1 };
    const rimTex = plain(tintHex(shade(col, 0.7), envIn));
    const rim = (nm, a0, a1, y0, y1) => { const q = P(a0, -0.012); surfaces.push({ name: `rim${i}${nm}`, kind: 'wall', texture: rimTex, origin: [q[0], y1, q[1]], u: [R[0], 0, R[1]], v: [0, -1, 0], size: [a1 - a0, y1 - y0], normal: [-o[0], 0, -o[1]], openings: [] }); };
    rim('l', -M2 - RIM, -M2, 0, DOOR_H + RIM); rim('r', M2, M2 + RIM, 0, DOOR_H + RIM); rim('t', -M2 - RIM, M2 + RIM, DOOR_H, DOOR_H + RIM);
    orect(`r${i}-floor`, 'wall', P, R, o, A0, A1, VD, VD + RD, 0.03, true, floorTex(fl));
    surfaces[surfaces.length - 1].detail = fl === 1 ? { texture: FLOORC_TILE, m: 2, k: 2.8, mat: 1, was: { texture: CONCRETE_TILE, m: 2, k: 2.4 } } : fl === 2 ? { texture: CLAY_TILE, m: 1.6, k: 1.8 } : { texture: OAK_TILE, m: 1.8, k: 1.3, mat: 1 };      // (the concrete and the pale plaster floors: the real material's fine grain at its true scale; oak has its boards)
    orect(`r${i}-ceil`, 'ceiling', P, R, o, A0, A1, VD, VD + RD, rh, false, ceil);
    wall(`r${i}-front`, ...P(0, VD), o[0], o[1], RW, { holes: [[A1 - M2, A1 + M2]], h: rh, tex: roomWall });
    const runs = [wall(`r${i}-left`, ...P(A0, VD + RD / 2), R[0], R[1], RD, { h: rh, tex: roomWall }), wall(`r${i}-back`, ...P(0, VD + RD), -o[0], -o[1], RW, { h: rh, tex: roomWall }), wall(`r${i}-right`, ...P(A1, VD + RD / 2), -R[0], -R[1], RD, { h: rh, tex: roomWall })];
    // its own outer skin (a hair outside each face): the lime plaster's true grain on the walls the plaza sees, as the pavilions have; the gallery side keeps its painted wall
    { const skinX = wallTex(nightSkin(ft), false), sk = (nm, a, b, nx, nz, len, holes) => { wall(`r${i}-${nm}`, ...P(a, b), nx, nz, len, { h: rh, tex: skinX, holes, noSolid: true }); surfaces[surfaces.length - 1].detail = { texture: PLASTER_TILE, m: 1.6, k: 3.4 }; };
      sk('skinL', A0 - 0.006, VD + RD / 2, -R[0], -R[1], RD); sk('skinR', A1 + 0.006, VD + RD / 2, R[0], R[1], RD); sk('skinB', 0, VD + RD + 0.006, o[0], o[1], RW); sk('skinF', 0, VD - 0.006, -o[0], -o[1], RW, [[A1 - M2, A1 + M2]]); if (NB > 0) nightDoors.push({ i, c, o, face: surfaces[surfaces.length - 1] }); }
    // its title, above the way in, on the face that looks at the plaza
    { const cv = canvas(1024, 256), x = cv.getContext('2d'); x.fillStyle = dark ? '#76695b' : ft; x.fillRect(0, 0, 1024, 256);
      x.fillStyle = dark ? 'rgba(250,248,244,0.95)' : 'rgba(40,36,30,0.88)'; x.textAlign = 'center'; x.textBaseline = 'middle'; let fs = 120, t = r.title; x.font = `500 ${fs}px Georgia, serif`; while (x.measureText(t).width > 940 && fs > 24) { fs -= 4; x.font = `500 ${fs}px Georgia, serif`; }
      x.fillText(t, 512, 108); x.fillStyle = col; x.fillRect(512 - 90, 190, 180, 8); const q = P(0, VD - 0.01), th = Math.min(0.8, rh - DOOR_H - RIM - 0.2), y1 = DOOR_H + RIM + 0.1 + th;
      surfaces.push({ name: `r${i}-title`, kind: 'wall', texture: jpg(cv, 0.92), origin: [q[0] - R[0] * 1.8, y1, q[1] - R[1] * 1.8], u: [R[0], 0, R[1]], v: [0, -1, 0], size: [3.6, th], normal: [-o[0], 0, -o[1]], openings: [] }); }
    directory.push({ title: r.title, kind: 'room', note: T('{n} works', { n: r.works.length }), at: P(0, -5.4), look: P(0, VD + 3.5) });
    const put = (work, wm, hm, run, ac, y) => hangAt(work, wm, hm, run.at(ac), run.n, y, r.labels ? { side: ac + wm / 2 + 0.55 > run.len ? -1 : 1,
      lines: [work.title, [work.artist && (work.artist.name || work.artist), work.year].filter(Boolean).join(', '), work.medium || '', work.note || ''].filter(Boolean) } : null);
    const manual = r.works.filter(w => w.s != null), autoW = r.works.filter(w => w.s == null).slice(0, 8);
    for (const work of manual) {
      const sz = await sizeOf({ ...work, image: thumbOf(work) }, src), [wm, hm] = streetFit(sz.w, sz.h).map(v => v / 100);
      const k = work.s < RD ? 0 : work.s < RD + RW ? 1 : 2, a0 = k === 0 ? 0 : k === 1 ? RD : RD + RW;
      put(work, wm, hm, runs[k], Math.min(Math.max(work.s - a0, wm / 2 + 0.1), runs[k].len - wm / 2 - 0.1), work.y != null ? work.y : 1.45);
    }
    for (const p of r.plinths || []) {
      const key = PLINTHS[p.size] ? p.size : 'm', ob = (r.objects || {})[p.work], q = P(Math.min(Math.max(p.x, 0.5), RW - 0.5) + A0, VD + Math.min(Math.max(p.z, 0.5), RD - 0.5));
      plinthsOut.push({ id: `${i}-${p.id}`, x: q[0], z: q[1], size: PLINTHS[key], key, work: p.work || null, obj: ob ? { id: ob.id, title: ob.title, image: ob.image, w: ob.w, h: ob.h } : null });
    }
    // its text: a plate on the OUTSIDE wall, beside the way in; tapped like a work, it opens to be read (spec.hotspots), in the language it was written in
    { const paras = textOf(r);
      if (paras.length) {
        const he = /[֐-׿]/.test(paras.join('')), cv = canvas(560, 760), x = cv.getContext('2d');
        x.fillStyle = 'rgba(250,248,244,1)'; x.fillRect(0, 0, 560, 760); x.strokeStyle = col; x.lineWidth = 6; x.strokeRect(3, 3, 554, 754);
        x.fillStyle = 'rgba(40,36,30,0.92)'; x.textBaseline = 'top'; x.direction = he ? 'rtl' : 'ltr'; x.textAlign = he ? 'right' : 'left'; const X0 = he ? 520 : 40;
        let fs = 54; const ty = String(r.title); x.font = `italic 600 ${fs}px Georgia, serif`; while (x.measureText(ty).width > 480 && fs > 26) { fs -= 2; x.font = `italic 600 ${fs}px Georgia, serif`; }
        x.fillText(ty, X0, 36); let yy = 36 + fs + 18;
        { const by = byLine(r); if (by) { let bf = 28; x.font = `italic 400 ${bf}px Georgia, serif`; while (x.measureText(by).width > 480 && bf > 18) { bf -= 2; x.font = `italic 400 ${bf}px Georgia, serif`; } x.fillStyle = 'rgba(40,36,30,0.86)'; x.fillText(by, X0, yy); yy += bf + 14; } }
        if (r.curator || r.sub) { x.font = '400 22px Georgia, serif'; x.fillStyle = 'rgba(40,36,30,0.55)'; x.fillText(String(r.curator ? T('Curated by {name}', { name: r.curator }) : r.sub).slice(0, 40), X0, yy); yy += 40; }
        x.fillStyle = 'rgba(40,36,30,0.88)'; x.font = '400 29px Georgia, serif';
        const words = paras.join(' ').split(/\s+/), lines = []; let ln = '';
        for (const w of words) { const t = ln ? ln + ' ' + w : w; if (x.measureText(t).width > 485) { lines.push(ln); ln = w; } else ln = t; }
        if (ln) lines.push(ln); const room = Math.floor((680 - yy) / 38);
        lines.slice(0, room).forEach((l, k) => x.fillText(k === room - 1 && lines.length > room ? l + ' …' : l, X0, yy + k * 38));
        x.font = '600 22px system-ui, sans-serif'; x.fillStyle = col; x.textAlign = 'center'; x.direction = isHe ? 'rtl' : 'ltr'; x.fillText(isHe ? T('Tap to read') : he ? 'Tap to read · לחצו לקריאה' : 'Tap to read', 280, 702);
        const q = P(2.45, VD - 0.01), pw = 1.4, ph = pw * 760 / 560, o0 = [q[0], 0.95 + ph, q[1]], u = [R[0], 0, R[1]], nrm = [-o[0], 0, -o[1]];
        surfaces.push({ name: `r${i}-text`, kind: 'wall', texture: jpg(cv, 0.92), origin: o0, u, v: [0, -1, 0], size: [pw, ph], normal: nrm, openings: [] });
        hotspots.push({ id: r.slug, title: r.title, sub: r.curator ? T('Curated by {name}', { name: r.curator }) : (r.sub || ''), artists: r.artists || [], text: paras, lang: he ? 'he' : 'en', kind: 'text', origin: o0, u, v: [0, -1, 0], size: [pw, ph], normal: nrm, enter: r.enter || null });
      } }
    // a house that holds a copy of an artist's own exhibition (r.enter): an arched picture of its original space on the back wall, and a tap walks into that space
    if (r.enter && r.enter.image) {
      const img = await new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src(r.enter.image); });
      const PW = 2.2, PH = 3.0, cw = 720, ch = Math.round(cw * PH / PW), cv = canvas(cw, ch), x = cv.getContext('2d'), pad = 26;
      x.fillStyle = dark ? '#76695b' : ft; x.fillRect(0, 0, cw, ch);
      const arch = (g, inset) => { const w = cw - 2 * inset, rr = w / 2; g.beginPath(); g.moveTo(inset, ch - inset); g.lineTo(inset, inset + rr); g.arc(cw / 2, inset + rr, rr, Math.PI, 0); g.lineTo(cw - inset, ch - inset); g.closePath(); };
      arch(x, pad - 10); x.fillStyle = col; x.fill();
      x.save(); arch(x, pad); x.clip();
      if (img) { const s = Math.max((cw - 2 * pad) / img.width, (ch - 2 * pad) / img.height); x.drawImage(img, cw / 2 - img.width * s / 2, ch / 2 - img.height * s / 2, img.width * s, img.height * s); } else { x.fillStyle = '#2b2824'; x.fillRect(0, 0, cw, ch); }
      const g = x.createLinearGradient(0, ch - 260, 0, ch); g.addColorStop(0, 'rgba(20,16,12,0)'); g.addColorStop(1, 'rgba(20,16,12,0.55)'); x.fillStyle = g; x.fillRect(0, ch - 260, cw, 260);
      x.restore();
      x.fillStyle = 'rgba(250,248,244,0.96)'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = '600 34px system-ui, sans-serif'; x.direction = DIR; x.fillText(r.enter.label || T('Walk into the original space'), cw / 2, ch - 70); x.direction = 'inherit';
      const q = P(-PW / 2, VD + RD - 0.03), o0 = [q[0], 0.15 + PH, q[1]], u = [R[0], 0, R[1]], nrm = [-o[0], 0, -o[1]];
      surfaces.push({ name: `r${i}-portal`, kind: 'wall', texture: jpg(cv, 0.93), origin: o0, u, v: [0, -1, 0], size: [PW, PH], normal: nrm, openings: [] });
      hotspots.push({ id: r.slug + '-portal', title: r.title, kind: 'portal', direct: true, origin: o0, u, v: [0, -1, 0], size: [PW, PH], normal: nrm, enter: r.enter });
      runs.splice(1, 1);                                                                       // (the back wall is the portal's: works hang on the other two)
    }
    // the house's outer skin, in small details that read from the plaza: a recessed dark plinth (a shadow gap) at the foot of every outer face and a thin dark line under the top edge
    { const gap = (() => { const c2 = canvas(4, 16), g2 = c2.getContext('2d'), gr = g2.createLinearGradient(0, 0, 0, 16); gr.addColorStop(0, 'rgba(30,26,22,0.78)'); gr.addColorStop(1, 'rgba(30,26,22,0.55)'); g2.fillStyle = gr; g2.fillRect(0, 0, 4, 16); return c2.toDataURL('image/png'); })();
      const edge = (nm, p0, p1, nrm, y1, hgt) => { const L2 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), ux = (p1[0] - p0[0]) / L2, uz = (p1[1] - p0[1]) / L2;
        surfaces.push({ name: `r${i}-${nm}`, kind: 'wall', glass: true, batch: 'trim', texture: gap, origin: [p0[0] + nrm[0] * 0.012, y1, p0[1] + nrm[1] * 0.012], u: [ux, 0, uz], v: [0, -1, 0], size: [L2, hgt], normal: [nrm[0], 0, nrm[1]], openings: [] }); };
      const nL = [-R[0], -R[1]], nR = [R[0], R[1]], nB = [o[0], o[1]], nF = [-o[0], -o[1]];
      for (const [nm, y1, hgt] of [['gap', 0.16, 0.16], ['top', rh, 0.035]]) {
        edge(nm + 'L', P(A0, VD), P(A0, VD + RD), nL, y1, hgt); edge(nm + 'R', P(A1, VD), P(A1, VD + RD), nR, y1, hgt); edge(nm + 'B', P(A0, VD + RD), P(A1, VD + RD), nB, y1, hgt);
        edge(nm + 'F1', P(A0, VD), P(-M2, VD), nF, y1, hgt); edge(nm + 'F2', P(M2, VD), P(A1, VD), nF, y1, hgt); } }
    const sized = await Promise.all(autoW.map(async work => { const s = await sizeOf({ ...work, image: thumbOf(work) }, src), k = Math.min(1, 140 / Math.max(s.w, s.h)); return { work, w: s.w * k, h: s.h * k }; }));
    const GAP = 0.5, MG = 0.7, bucket = runs.map(() => []);
    let ri = 0;
    for (const s of sized) {
      while (ri < runs.length && bucket[ri].reduce((t, q) => t + q.w / 100 + GAP, 0) + s.w / 100 > runs[ri].len - 2 * MG) ri++;
      if (ri >= runs.length) break;
      bucket[ri].push(s);
    }
    bucket.forEach((items, k) => {
      if (!items.length) return;
      const run = runs[k], total = items.reduce((t, q) => t + q.w / 100, 0), g = (run.len - total) / (items.length + 1);
      let a = g;
      for (const s of items) { const wm = s.w / 100, hm = s.h / 100; put(s.work, wm, hm, run, a + wm / 2, Math.min(Math.max(1.45, hm / 2 + 0.5), rh - hm / 2 - 0.5)); a += wm + g; }
    });
  }

  // --- the night band's lamps (vision p11): a floor uplight at the foot of each bay of a house's front face throws a warm scallop up the plaster (one translucent
  //     picture, all scallops ONE draw) and a small pool on the floor; each way in spills its warm light out over the floor in a widening fan. The floor's
  //     picture takes them (it has no baked map by night), and the hall's polished floor mirrors the lit doorways and scallops.
  if (NB > 0 && nightDoors.length) {
    const sc = canvas(64, 128), sx = sc.getContext('2d');
    for (let yy = 0; yy < 128; yy++) { const t = 1 - yy / 127, half = 32 * (0.62 + 0.38 * Math.sqrt(t)), a = 0.7 * (1 - Math.pow(t, 1.5)) * Math.min(1, 0.55 + t * 4) * NB;      // (t: height up the wall; the cone widens from the lamp at the foot and fades toward the top)
      const g = sx.createLinearGradient(32 - half, 0, 32 + half, 0); g.addColorStop(0, 'rgba(255,186,112,0)'); g.addColorStop(0.25, `rgba(255,190,120,${(a * 0.55).toFixed(3)})`); g.addColorStop(0.5, `rgba(255,196,128,${a.toFixed(3)})`); g.addColorStop(0.75, `rgba(255,190,120,${(a * 0.55).toFixed(3)})`); g.addColorStop(1, 'rgba(255,186,112,0)'); sx.fillStyle = g; sx.fillRect(32 - half, yy, 2 * half, 1); }
    const scallop = sc.toDataURL('image/png'), F = nightFloor, FP = F && F.FP, y = F && F.y;
    // the lit room seen through its way in: the warm air of the doorway, a veil a hair inside the opening (the skin in front hides it above an arch), stronger at the threshold
    const dc = canvas(32, 128), dx = dc.getContext('2d');
    for (let yy = 0; yy < 128; yy++) { const t = 1 - yy / 127, a = (0.24 + 0.22 * Math.pow(1 - t, 3)) * NB, g = dx.createLinearGradient(0, 0, 32, 0);
      g.addColorStop(0, `rgba(255,170,96,${(a + 0.08 * NB).toFixed(3)})`); g.addColorStop(0.2, `rgba(255,180,106,${a.toFixed(3)})`); g.addColorStop(0.8, `rgba(255,180,106,${a.toFixed(3)})`); g.addColorStop(1, `rgba(255,170,96,${(a + 0.08 * NB).toFixed(3)})`); dx.fillStyle = g; dx.fillRect(0, yy, 32, 1); }
    const doorGlow = dc.toDataURL('image/png');
    if (y) { y.save(); y.globalCompositeOperation = 'lighter'; }
    const pool = (x, z, rx, rz, ang, a) => { if (!y) return; y.save(); y.translate(x * FP, z * FP); y.rotate(ang); y.scale(1, rz / rx); const g = y.createRadialGradient(0, 0, 0, 0, 0, rx * FP);
      g.addColorStop(0, `rgba(255,190,120,${a.toFixed(3)})`); g.addColorStop(0.45, `rgba(255,176,104,${(a * 0.55).toFixed(3)})`); g.addColorStop(1, 'rgba(255,170,100,0)'); y.fillStyle = g; y.fillRect(-rx * FP, -rx * FP, 2 * rx * FP, 2 * rx * FP); y.restore(); };
    let n = 0;
    // each way in framed in colour (p11: a terracotta portal, an olive one), lit from the floor by the lamps: two pictures, so at most two draws for every frame in the hall
    const FRAMES = ['#a4482a', '#6f6a33'].map(hex => { const fc = canvas(32, 128), fx = fc.getContext('2d'); fx.fillStyle = hex; fx.fillRect(0, 0, 32, 128);
      const g = fx.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(0,0,0,0.18)'); g.addColorStop(0.6, 'rgba(255,200,140,0.06)'); g.addColorStop(1, 'rgba(255,200,140,0.22)'); fx.fillStyle = g; fx.fillRect(0, 0, 32, 128);
      noise(fx, 32, 128, 260, 0.08); return fc.toDataURL('image/png'); });
    for (const { face: f, i: hi } of nightDoors) {
      const [len, h] = f.size, U = f.u, N = f.normal, O = f.origin, at = a => [O[0] + U[0] * a + N[0] * 0.016, O[2] + U[2] * a + N[2] * 0.016], ang = Math.atan2(U[2], U[0]);
      const holes = (f.openings || []).filter(q => !q.sill).map(q => [q.from, q.to]).sort((p, q) => p[0] - q[0]), doors = (f.openings || []).filter(q => !q.sill && !q.pane).map(q => [q.from, q.to]), runs = []; let a0 = 0;
      for (const [fr, to] of [...holes, [len, len]]) { if (fr - a0 > 1.4) runs.push([a0, fr]); a0 = Math.max(a0, to); }
      for (const [r0, r1] of runs) { const L = r1 - r0, k = L > 4.6 ? 2 : 1;
        for (let j = 0; j < k; j++) { const a = r0 + L * (j + 0.5) / k, W = Math.min(2.6, L / k * 0.95), H = Math.min(h, 3.8), p = at(a - W / 2);
          surfaces.push({ name: `nightwash${n++}`, kind: 'wall', glass: true, batch: 'nightwash', texture: scallop, origin: [p[0], H, p[1]], u: U, v: [0, -1, 0], size: [W, H], normal: N, openings: [] });
          const q = at(a); pool(q[0] + N[0] * 0.5, q[1] + N[2] * 0.5, 1.5, 0.9, ang, 0.34 * NB); } }
      for (const op of (f.openings || []).filter(q => !q.sill && !q.pane)) {      // (doors only: a glazed house's panes are windows, no door frame or doorway glow round them)
        const p = at(op.from), d = (op.depth || 0.1) * 0.5 + 0.016;
        const FT = 0.3, w = op.to - op.from, pf = at(op.from - FT), k = (hi || 0) % 2;      // (the frame: a band FT wide round the opening, a hair in front of the skin, cut to the opening's own shape, so it hides nothing of the way in)
        surfaces.push({ name: `nightframe${n++}`, kind: 'wall', glass: true, batch: `nightframe${k}`, texture: FRAMES[k], origin: [pf[0] + N[0] * 0.008, op.height + FT, pf[1] + N[2] * 0.008], u: U, v: [0, -1, 0], size: [w + 2 * FT, op.height + FT + 0.02], normal: N,
          openings: [{ from: FT, to: FT + w, height: op.height + 0.02, sill: 0.02, arch: op.arch, rise: op.rise, through: true, bare: true }] });
        surfaces.push({ name: `nightdoor${n++}`, kind: 'wall', glass: true, batch: 'nightdoor', texture: doorGlow, origin: [p[0] - N[0] * d, op.height, p[1] - N[2] * d], u: U, v: [0, -1, 0], size: [op.to - op.from, op.height], normal: N, openings: [] }); }
      for (const [fr, to] of doors) { const m = (fr + to) / 2, w = to - fr, q = at(m);      // the way in: its light spilling out, a fan that widens and fades over ~4 m
        if (!y) continue; y.save(); y.translate(q[0] * FP, q[1] * FP); y.rotate(Math.atan2(N[2], N[0])); const g = y.createLinearGradient(0, 0, 4.2 * FP, 0);
        g.addColorStop(0, `rgba(255,196,128,${(0.5 * NB).toFixed(3)})`); g.addColorStop(0.35, `rgba(255,184,112,${(0.24 * NB).toFixed(3)})`); g.addColorStop(1, 'rgba(255,176,104,0)'); y.fillStyle = g;
        y.beginPath(); y.moveTo(0, -w / 2 * FP); y.lineTo(4.2 * FP, -(w / 2 + 1.5) * FP); y.lineTo(4.2 * FP, (w / 2 + 1.5) * FP); y.lineTo(0, w / 2 * FP); y.closePath(); y.fill(); y.restore(); }
    }
    if (y) y.restore();
  }
  if (nightFloor) { nightFloor.s.texture = jpg(nightFloor.c, 0.88); nightFloor.s.noLm = true; }
  // the night band, inside the houses (the owner, 22.12, on p11's top picture: "that's how the pavilions should look"): pale plaster lit warm from within, so from the hall
  //   each house reads as a lantern; a warm pool of light on the wall round every work (baked, one translucent picture: ONE draw for all of them), the works themselves untouched
  if (NB > 0) {
    const warm = [1, 1 - 0.1 * NB, 1 - 0.27 * NB];      // (s.tone: space.js multiplies the surface's picture by it: the rooms' own plaster, floor and ceiling, never a work)
    for (const s of surfaces) if ((/^o\d+-/.test(s.name) && !/^o\d+-(skin|text)/.test(s.name)) || /^r\d+-(left|back|right|front|ceil|floor)$/.test(s.name) || /^th\d+/.test(s.name)) s.tone = warm;
    const kc = canvas(128, 128), kx = kc.getContext('2d'), kg = kx.createRadialGradient(64, 56, 0, 64, 60, 64);
    kg.addColorStop(0, `rgba(255,214,150,${(0.55 * NB).toFixed(3)})`); kg.addColorStop(0.55, `rgba(255,200,130,${(0.3 * NB).toFixed(3)})`); kg.addColorStop(1, 'rgba(255,190,120,0)'); kx.fillStyle = kg; kx.fillRect(0, 0, 128, 128);
    const spot = kc.toDataURL('image/png'); let n = 0;
    // (23.12: in a house the pool is baked with its inside, shell_bake.py LM_INSIDE=1, a warm spot on every work: s.over names the wall a pool lies on, and space.js leaves
    //  the painted pool out wherever shell.js lays the baked inside on that wall; a wall the Desk changed since the bake keeps its painted pool)
    const hung = surfaces.filter(q => q.kind === 'wall' && /^o\d+-/.test(q.name) && !/^o\d+-(skin|text)/.test(q.name) && q.u && q.normal && Math.abs(q.normal[1]) < 0.5);
    const overOf = (c, N) => { for (const q of hung) { const d = [c[0] - q.origin[0], c[1] - q.origin[1], c[2] - q.origin[2]], a = d[0] * q.u[0] + d[2] * q.u[2], h = d[0] * q.normal[0] + d[2] * q.normal[2];
      if (Math.abs(h) < 0.15 && N[0] * q.normal[0] + N[2] * q.normal[2] > 0.9 && a > -0.05 && a < q.size[0] + 0.05 && d[1] < 0.05 && d[1] > -q.size[1] - 0.05) return q.name; } return null; };
    for (const w of works) { const [U, Up, N] = w.axes || []; if (!U || !N || Math.abs((Up || [0, 1, 0])[1]) < 0.9 || !w.size) continue;
      const sw = w.size[0] / 100 + 1.1, sh = w.size[1] / 100 + 1.3, c = w.centre, back = 0.025, over = overOf(c, N);
      surfaces.push({ name: `nightspot${n++}`, kind: 'wall', glass: true, batch: 'nightspot', texture: spot, origin: [c[0] - U[0] * sw / 2 - N[0] * back, c[1] + 0.15 + sh / 2, c[2] - U[2] * sw / 2 - N[2] * back],
        u: [U[0], 0, U[2]], v: [0, -1, 0], size: [sw, sh], normal: [N[0], 0, N[2]], openings: [], ...(over ? { over } : {}) }); }
  }      // (the night floor's light is all in its picture: space.js leaves the baked map off it)

  // --- on the plaza: three freestanding walls at their own angles, the first work of each exhibition on their faces (the name beside it);
  //     and the exhibitions' objects (up to three) on plinths
  const stands = PLAN.stands.map(q => ({ ...q }));
  const faces = standWalls(stands), face = (() => { const c = canvas(256, 256), x = c.getContext('2d'); x.fillStyle = tintHex(tintHex('#f6f4ef', { tint: tIn.map(v => Math.pow(v, 0.55)) }), { tint: [1 - 0.28 * NB, 1 - 0.36 * NB, 1 - 0.48 * NB] }); x.fillRect(0, 0, 256, 256);      // (NB: by night the plaza's walls stand in the dark between the lamps)
    const b = x.createLinearGradient(0, 200, 0, 256); b.addColorStop(0, 'rgba(70,58,44,0)'); b.addColorStop(1, 'rgba(70,58,44,0.16)'); x.fillStyle = b; x.fillRect(0, 200, 256, 56); return jpg(c); })();
  for (const f of faces) surfaces.push({ name: f.name, kind: 'wall', stand: f.stand, texture: face, origin: f.origin, u: f.u, v: [0, -1, 0], size: [f.len, f.h], normal: f.normal, openings: [], detail: { texture: PLASTER_TILE, m: 1.6, k: 2.6 }, capT: STAND.t });
  for (const s of stands) { const a = s.rot * Math.PI / 180; solids.push([s.x - Math.cos(a) * s.len / 2, s.z - Math.sin(a) * s.len / 2, s.x + Math.cos(a) * s.len / 2, s.z + Math.sin(a) * s.len / 2]); }
  const mid = f => [f.origin[0] + f.u[0] * f.len / 2, f.origin[2] + f.u[2] * f.len / 2];
  // the work on a coulisse: the Desk may name the exhibition whose works hang on it (stand.show: its slug, or 'none' for bare faces); the rest are filled in turn, the first work of each exhibition
  const roomOfShow = k => rooms.find(r => r.slug === k || r.id === k || r.app === k);
  const taken = new Set(), pinned = [];
  // stand.works: { a: [work, ...], b: [work, ...] }: the works the Desk hung on each face by hand (a work: { id, title, artist, year, image, thumb, width, height, show }); they spread along the face and win over stand.show
  stands.forEach((st, si) => { const own = [0, 1].map(k => ((st.works || {})[k ? 'b' : 'a'] || []).filter(w => w && w.image).slice(0, 6));
    own.forEach((list, k) => { if (!list.length) return; taken.add(2 * si + k); list.forEach((w, i) => pinned.push({ f: faces[2 * si + k], r: { title: w.show || '' }, w: { ...w, artist: w.artist && w.artist.name ? w.artist : { name: w.artist || '' } }, i, n: list.length })); });
    if (!st.show) return; const r = st.show === 'none' ? null : roomOfShow(st.show), ws = r ? r.works.filter(w => w.image) : [];
    [0, 1].forEach(k => { if (own[k].length) return; taken.add(2 * si + k); if (ws[k]) pinned.push({ f: faces[2 * si + k], r, w: ws[k], i: 0, n: 1 }); }); });
  const order = [4, 0, 2, 5, 1, 3, 6, 7, 8, 9, 10, 11, ...Array.from({ length: faces.length }, (_, k) => k + 12)];
  const spots = order.filter(k => k < faces.length && !taken.has(k)).map(k => ({ p: mid(faces[k]), n: [faces[k].normal[0], faces[k].normal[2]], max: 150, y: 1.5 }));
  const heralds = rooms.map(r => ({ r, w: r.works.find(w => w.image) })).filter(q => q.w).slice(0, spots.length);
  const hang = async (w, r, sp) => { const s = await sizeOf({ ...w, image: thumbOf(w) }, src), f = Math.min(sp.max / Math.max(s.w, s.h), 1.6);
    hangAt(w, s.w * f / 100, s.h * f / 100, sp.p, sp.n, sp.y, { lines: [w.title, [w.artist && (w.artist.name || w.artist), w.year].filter(Boolean).join(', '), r.title ? 'In: ' + r.title : ''].filter(Boolean) }); };
  for (const q of pinned) { const f = q.f, t = ((q.i + 0.5) / q.n - 0.5) * f.len, m = mid(f);
    await hang(q.w, q.r, { p: [m[0] + f.u[0] * t, m[1] + f.u[2] * t], n: [f.normal[0], f.normal[2]], max: q.n > 1 ? Math.min(150, f.len * 100 / q.n * 0.8) : 150, y: 1.5 }); }
  for (const [k, q] of heralds.entries()) await hang(q.w, q.r, spots[k]);
  const at = PLAN.objects, usedRoom = new Set(), objOf = r => r && Object.values(r.objects || {})[0];
  at.forEach(q => { if (q[3] && q[3] !== 'none') usedRoom.add(roomOfShow(q[3])); });
  at.forEach((q, k) => { let ob = null;
    if (q[4] && q[4].image) ob = { id: q[4].id, title: q[4].title, image: q[4].image, w: +q[4].w || 30, h: +q[4].h || 40 };      // (q[4]: the object the Desk put on this plinth by hand)
    else if (q[3] === 'none') ob = null; else if (q[3]) ob = objOf(roomOfShow(q[3]));
    else { const r = rooms.find(r => objOf(r) && !usedRoom.has(r)); if (r) { usedRoom.add(r); ob = objOf(r); } }
    const key = PLINTHS[q[2]] ? q[2] : 'm';
    plinthsOut.push({ id: 'pl-p' + k, x: q[0], z: q[1], size: PLINTHS[key], key, work: ob ? ob.id : null, obj: ob ? { id: ob.id, title: ob.title, image: ob.image, w: ob.w, h: ob.h } : null }); });

  // --- history sections (wings): data, not the Desk. A section is a chain of bays that widen and rise as you walk, each open to the next
  //     through a wide opening; paintings hang at their real size (the long side as the credits say, the shape from the picture), sculpture and
  //     maquettes stand on plinths (props.js). Its door is in the plaza's south edge, facing south. Data: data/museum/sections.json
  const props = [];
  // benches around the pool (the Square is a place to sit and look): oak on concrete, props.js; each is a wall to walk round
  if (PLAN.pool) { const [bx0, bz0, bx1, bz1] = PLAN.pool, mx = (bx0 + bx1) / 2, mz = (bz0 + bz1) / 2;
    for (const [x, z, rot] of [[mx, bz1 + 2.2, 0], [mx, bz0 - 2.2, 0], [bx0 - 2.2, mz, Math.PI / 2], [bx1 + 2.2, mz, Math.PI / 2]]) {
      props.push({ kind: 'bench', x, z, rot, h: 0.45, plinth: { w: 0.001, d: 0.001, h: 0 } });
      const lx = rot ? 0.3 : 1.15, lz = rot ? 1.15 : 0.3; solids.push([x - lx, z - lz, x + lx, z - lz], [x + lx, z - lz, x + lx, z + lz], [x + lx, z + lz, x - lx, z + lz], [x - lx, z + lz, x - lx, z - lz]); } }
  // the public works (15.12, in the fountain's place: the owner found it 'an old computer game'): open scans of famous works from public places, at their real size, on their
  // pedestal (public3d.js); a tap opens the card (a hotspot through the statue, two crossed planes so it answers from any side); the plan lists them under Places
  // the statues' key light (look p08): the sun through the openings, from the floor's pools' own direction; by night a weak warm light from above (public3d.js)
  const statueKey = (() => { const d = env.day > 0.05 ? [Math.cos(sunA) * Math.cos(sunEl), Math.sin(sunEl), Math.sin(sunA) * Math.cos(sunEl)] : [0.25, 0.92, 0.3], w = Math.min(1, env.warm || 0), k = 0.3 + 1.05 * env.day;
    return { dir: d.map(v => +v.toFixed(3)), col: [1, 0.97 - 0.2 * w, 0.92 - 0.38 * w].map(v => +(v * k).toFixed(3)) }; })();
  for (const q of publicOf(PLAN, opts.publicWorks)) {
    const w = q.w, M = w.model, f = M.foot || [-0.3, -0.3, 0.3, 0.3], ped = w.pedestal, ext = w.water && w.water.from === 'mouth' ? 0.42 : 0;
    const pw = ped ? Math.max(0.6, f[2] - f[0] + 0.3) : f[2] - f[0], pd = ped ? Math.max(0.6, f[3] - f[1] + 0.3) : f[3] - f[1], T = (ped ? ped.h : 0) + M.dims_m[1], r = q.rot * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r);
    const W = (lx, lz) => [q.x + lx * cs + lz * sn, q.z - lx * sn + lz * cs];      // (the prop's frame: rotation.y = r)
    props.push({ kind: 'work3d', x: q.x, z: q.z, rot: r, h: T, plinth: { w: 0.001, d: 0.001, h: 0 }, work: w, key: statueKey });
    const hx = pw / 2 + 0.25, z0 = -pd / 2 - 0.25, z1 = pd / 2 + ext + 0.25, C = [W(-hx, z0), W(hx, z0), W(hx, z1), W(-hx, z1)];
    for (let i = 0; i < 4; i++) solids.push([...C[i], ...C[(i + 1) % 4]]);
    const he = opts.lang === 'he' && w.he, L = he ? { ...w, ...w.he } : w, span = Math.max(pw, pd) + 0.3;
    const card = { id: 'public-' + w.id, title: L.title, sub: [L.artist, L.year].filter(Boolean).join(', '), lang: he ? 'he' : 'en', kind: 'work',
      text: [...L.text, [L.material, (w.height_m ? `${w.height_m} ${he ? 'מ׳' : 'm'}` : ''), L.place].filter(Boolean).join(' · '), w.credit], enter: null,
      // the card a tap opens (card3d.js): the statue itself, turning; the facts as labelled rows; its words; the scan's credit and licence
      m3d: w.id, reach: 9, paras: L.text, credit: w.credit, licence: w.licence, source: w.source_page,
      facts: he ? [['אמן', L.artist], ['שנה', L.year], ['חומר', L.material], ['גובה', w.height_m ? w.height_m + ' מ׳' : ''], ['כאן', L.place], ['המקור', w.original_he || w.original]]
                : [['Artist', L.artist], ['Year', L.year], ['Material', L.material], ['Height', w.height_m ? w.height_m + ' m' + (w.height_note ? ' (' + w.height_note.replace(/^approx\.: /, 'approx.; ') + ')' : '') : ''], ['Stands', L.place], ['The original', w.original]] };
    for (const [ux, uz] of [[cs, -sn], [sn, cs]]) { const c = W(0, ext / 2); hotspots.push({ ...card, origin: [c[0] - ux * span / 2, T, c[1] - uz * span / 2], u: [ux, 0, uz], v: [0, -1, 0], size: [span, T], normal: [-uz, 0, ux] }); }
    const away = Math.max(3.2, T * 1.1); directory.push({ title: w.title, kind: 'place', note: w.artist, at: W(0, pd / 2 + ext + away), look: W(0, 0) });
  }
  // architectural cards (20.12, the owner: every artwork, even a small architectural element, opens with its information): the roof's round openings, the glass walls and the piers are
  // tapped like a work (invisible planes on them, no draw call) and read in the same full-screen card: what it does here, and the real building it follows. The facts are the plan's own numbers.
  { const he = opts.lang === 'he', hh = HH, paneW = 1.9;
    const ARCH = {
      roof: he ? { title: 'פתחי הגג העגולים', sub: 'אור יום מלמעלה', text: [`הגג הוא לוח אחד בגובה ${hh} מ׳ מעל הרצפה, ובו פתחים עגולים על רשת של 4 מ׳, לסירוגין ברוחב 2.8 מ׳ וברוחב 1.6 מ׳. אור היום יורד דרכם כבריכות רכות של אור שנעות על הרצפה לפי שעת הביקור, וכך האולם מואר מלמעלה בלי חלון אחד גדול.`, 'התקדים: האוקולוס של הפנתאון ברומא (בימי הדריאנוס, בערך 126 לספירה), פתח עגול בגג, ברוחב של כ־8 מ׳, שמאיר אולם עצום בעיגול שמש נע. כאן יש הרבה פתחים קטנים במקום אחד.'] }
        : { title: "The roof's round openings", sub: 'Daylight from above', text: [`The roof is one slab ${hh} m above the floor, with round openings on a 4 m grid, alternately 2.8 m and 1.6 m across. Daylight comes down through them as soft pools of light that slide across the floor with the hour of your visit, so the hall is lit from above without one large window.`, "The precedent: the oculus of the Pantheon in Rome (built under Hadrian, c. 126 AD), a round opening in the roof, about 8 m across, that lights a great room with a moving disc of sun. Here there are many small ones instead of one."] },
      glass: he ? { title: 'קירות הזכוכית', sub: 'זכוכית מסביב', text: [`אין קיר חוץ מלא: ארבע קירות זכוכית בגובה ${hh} מ׳, מחולקים בפרופילים דקים לשמשות ברוחב ${paneW} מ׳, עם שתי מסגרות אופקיות. הגן, השמיים והעצים נראים רק דרך הזכוכית, לפי שעת הביקור, והבניין נשאר אולם אחד פתוח.`, 'התקדים: הגלריה הלאומית החדשה בברלין של מיס ון דר רוהה (1968), אולם זכוכית מרובע מתחת לגג פלדה שטוח שנשען על שמונה עמודים בלבד, כך שהקירות אינם נושאים דבר.'] }
        : { title: 'The glass walls', sub: 'Glass all round', text: [`There is no solid outer wall: four glass walls, ${hh} m high, divided by thin mullions into panes ${paneW} m wide, with two horizontal bars. The garden, the sky and the trees are seen only through the glass, by the hour of your visit, and the building stays one open hall.`, "The precedent: Mies van der Rohe's Neue Nationalgalerie in Berlin (1968), a square glass hall under a flat steel roof that rests on only eight columns, so the walls carry nothing."] },
      pier: he ? { title: 'העמודים', sub: 'שישה עמודי בטון', text: [`שישה עמודי בטון, בחתך של 1.4 מ׳ על 1.4 מ׳ ובגובה ${hh} מ׳, נושאים את הגג. הם עומדים בתוך הזכוכית, ולכן קירות החוץ אינם נושאים דבר. הבטון נוצק בלוחות: אפשר לראות את סימני הלוחות, חיבורי היציקה כל 2.4 מ׳ וחורי הקשירה.`, 'התקדים: הגלריה הלאומית החדשה של מיס ון דר רוהה (גג שנישא על עמודים בלבד, זכוכית חופשית ממבנה) ובטון החשוף של טדאו אנדו, שבו חורי הקשירה וחיבורי היציקה נשארים גלויים (כנסיית האור, אוסקה, 1989).'] }
        : { title: 'The piers', sub: 'Six concrete piers', text: [`Six concrete piers, 1.4 m square and ${hh} m tall, carry the roof. They stand inside the glass, so the outer walls carry nothing. The concrete is board-formed: you can see the board marks, the pour joints every 2.4 m and the tie holes.`, "The precedent: Mies's Neue Nationalgalerie (a roof carried on columns alone, glass free of structure) and Tadao Ando's exposed concrete, whose tie holes and pour joints stay visible (Church of the Light, Osaka, 1989)."] } };
    const arch = (id, k, o) => hotspots.push({ id: 'arch-' + id, kind: 'arch', reach: { roof: 26, glass: 5, pier: 5 }[k], lang: he ? 'he' : 'en', ...ARCH[k], enter: null, ...o });
    arch('roof', 'roof', { origin: [0, hh - 0.04, HZ], u: [1, 0, 0], v: [0, 0, -1], size: [HX, HZ], normal: [0, -1, 0], grid: { o: [2, 2], step: 4, r: [1.4175, 0.81], pad: 0.8 } });
    const gl = (n, x0, z0, x1, z1, nx, nz, a, b) => { const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L; arch('glass-' + n, 'glass', { origin: [x0 + ux * a + nx * 0.06, hh, z0 + uz * a + nz * 0.06], u: [ux, 0, uz], v: [0, -1, 0], size: [b - a, hh], normal: [nx, 0, nz] }); };
    const [g0, g1] = PLAN.entrance.at; gl('n', 0, 0, HX, 0, 0, 1, 0, HX); gl('e', HX, 0, HX, HZ, -1, 0, 0, HZ); gl('w', 0, 0, 0, HZ, 1, 0, 0, HZ); gl('s0', 0, HZ, HX, HZ, 0, -1, 0, g0); gl('s1', 0, HZ, HX, HZ, 0, -1, g1, HX);
    for (const [x, z] of PLAN.piers) for (const [nx, nz] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { const ux = -nz, uz = nx; arch(`pier${x}-${z}-${nx}${nz}`, 'pier', { origin: [x + nx * 0.72 - ux * 0.7, hh, z + nz * 0.72 - uz * 0.7], u: [ux, 0, uz], v: [0, -1, 0], size: [1.4, hh], normal: [nx, 0, nz] }); } }
  let endZ = 0;
  const placed = (opts.sections || []).map(sec => { const sp = PLAN.spaces.find(q => q.type === 'section' && q.section === sec.id); return sp ? { ...sec, door: { x: sp.door[0], z: sp.door[1], o: sp.dir }, ways: waysOf(sp, PLAN) } : null; }).filter(Boolean);      // (ways: its other doorways, the plan's rule)
  // the half-scale Sistine Chapel (22.12, the owner: half scale, from public-domain photographs): a closed brick box with one door in its east end,
  // drawn here like the museum's other walls (its outer faces, the door's jambs and head at the wall's depth, the roof, its label beside the door);
  // its inside (the vault and every fresco) is space/chapel.js, drawn only when near or inside (spec.chapels). Sizes: data/museum/sections.json.
  const chapels = [], wingDrop = [];      // (wingDrop: a wing's works that found no wall to hang on: the check counts them)
  const chapelOf = sec => {
    const L = sec.len || 20.45, Wd = sec.w || 6.7, HS = sec.hs || 8, HC = sec.hc || 10.4, A = Wd / 2, TH = 0.3, HO = HC + TH, dw = sec.doorW || 1.8, dh = sec.doorH || 2.7;
    const o = sec.door.o, ax = [-o[0], -o[1]], cr = [-ax[1], ax[0]], O = [sec.door.x + o[0] * (TH + L), sec.door.z + o[1] * (TH + L)];
    const Wp = (a, s2) => [O[0] + ax[0] * a + cr[0] * s2, O[1] + ax[1] * a + cr[1] * s2], W3 = (a, s2, y) => { const q = Wp(a, s2); return [q[0], y, q[1]]; };
    const cr2 = sec.credits || {}, tone = tintHex(tintHex('#b7a189', envIn), { tint: [1 - 0.5 * NB, 1 - 0.55 * NB, 1 - 0.6 * NB] });      // (night band: the chapel's brick unlit, behind the lit houses)
    // the brick shell (its four faces, the roof, the doorway's jambs and head) is ONE mesh drawn by chapel.js (one draw seen from the Square, 22.12: the Square is
    // near its draw budget); here only the plan's lines: the walker meets the outer faces from outside, the inner faces from inside, the jambs in the doorway
    // its other doorways (the plan's `ways`, M4's door through the side wall's whole depth, in the fifth bay from the altar under the fresco band): 'left' of the walk in is +cr
    const sideWays = (sec.ways || []).filter(g => g.wall === 'left' || g.wall === 'right').map(g => ({ z: g.wall === 'left' ? 1 : -1, a: TH + L - g.at, w: g.w, h: g.h }));
    const run = (s2, x0, x1, cuts) => { let at = x0; for (const [f, t] of cuts.sort((p, q) => p[0] - q[0])) { if (f > at) solids.push([...Wp(at, s2), ...Wp(f, s2)]); at = Math.max(at, t); } if (x1 > at) solids.push([...Wp(at, s2), ...Wp(x1, s2)]); };
    for (const [a0, a1] of [[-A - TH, A + TH], [-A, A]]) { const e0 = a1 === A ? L : L + TH, w0 = a1 === A ? 0 : -TH, c = [Wp(w0, a1), Wp(e0, a1), Wp(e0, a0), Wp(w0, a0)], d0 = Wp(e0, dw / 2), d1 = Wp(e0, -dw / 2);
      const cuts = z => sideWays.filter(g => g.z === z).map(g => [g.a - g.w / 2, g.a + g.w / 2]);
      run(a1, w0, e0, cuts(1)); run(a0, w0, e0, cuts(-1)); solids.push([...c[3], ...c[0]], [...c[1], ...d0], [...d1, ...c[2]]); }
    for (const z of [dw / 2, -dw / 2]) solids.push([...Wp(L, z), ...Wp(L + TH, z)]);
    for (const g of sideWays) for (const a of [g.a - g.w / 2, g.a + g.w / 2]) solids.push([...Wp(a, g.z * A), ...Wp(a, g.z * (A + TH))]);      // (the side doorways' jambs)
    let label = null;
    const lines = Object.values(cr2).map(c => `${c.title}, ${c.artist}${c.year ? ', ' + c.year : ''}: ${c.file} (Wikimedia Commons, ${c.licence || 'public domain'})`);
    const about = T('A reconstruction at half the size of the chapel in the Vatican (40.9 x 13.4 m and 20.7 m high; here 20.5 x 6.7 m and 10.4 m), with public-domain photographs of its frescoes laid where they are painted.');
    const how = T('The ceiling is one stitched photograph of the vault, with sharper photographs of its panels placed by their own features; the walls, windows, painted curtains and floor are drawn. Nothing here is generated.');
    // the label at the way in, on the east face beside the door: what it is and where the pictures come from (a tap reads every credit)
    { const pw = 1.1, ph = pw * 860 / 640, cv2 = canvas(640, 860), x2 = cv2.getContext('2d');
      x2.fillStyle = 'rgba(250,248,244,1)'; x2.fillRect(0, 0, 640, 860); x2.strokeStyle = '#8a7a62'; x2.lineWidth = 8; x2.strokeRect(4, 4, 632, 852);
      x2.fillStyle = 'rgba(40,36,30,0.94)'; x2.textBaseline = 'top'; x2.font = 'italic 600 50px Georgia, serif'; x2.fillText(T('The Sistine Chapel'), 40, 40);
      x2.font = '400 28px Georgia, serif'; x2.fillStyle = 'rgba(40,36,30,0.6)'; x2.fillText(T('at half scale · Rome, 1477-1541'), 40, 104);
      x2.fillStyle = 'rgba(40,36,30,0.92)'; x2.font = '400 29px Georgia, serif'; if (isHe) { x2.direction = 'rtl'; x2.textAlign = 'right'; }
      const wrap = []; for (const para of [about, how, T('Photographs: Wikimedia Commons, public domain.')]) { let ln = ''; for (const w of para.split(/\s+/)) { const t2 = ln ? ln + ' ' + w : w; if (x2.measureText(t2).width > 560) { wrap.push(ln); ln = w; } else ln = t2; } if (ln) wrap.push(ln); wrap.push(''); }
      wrap.slice(0, 17).forEach((l, k) => x2.fillText(l, isHe ? 600 : 40, 160 + k * 38)); x2.direction = 'inherit'; x2.textAlign = 'center';
      x2.font = '600 26px system-ui, sans-serif'; x2.fillStyle = '#8a7a62'; x2.fillText(T('Tap to read'), 320, 812);
      const side = dw / 2 + 0.45 + pw / 2, q = Wp(L + TH + 0.012, side + pw / 2), o0 = [q[0], 0.9 + ph, q[1]], u = [-cr[0], 0, -cr[1]], nrm = [ax[0], 0, ax[1]];
      label = { texture: jpg(cv2, 0.92), origin: o0, u, size: [pw, ph], normal: nrm };      // (drawn by chapel.js with the shell, only within reading distance)
      hotspots.push({ id: `${sec.id}-intro`, title: T('The Sistine Chapel, at half scale'), sub: T('a reconstruction from public-domain photographs'), text: [about, how, ...lines], lang: isHe ? 'he' : 'en', kind: 'text', origin: o0, u, v: [0, -1, 0], size: [pw, ph], normal: nrm, enter: null }); }
    // the cards inside (a tap on a fresco or the vault reads what it is): the plan's lines keep a tap from passing through a wall
    const card = (id, c, o0, u, v, size, normal, reach) => hotspots.push({ id: `${sec.id}-${id}`, kind: 'arch', reach, lang: isHe ? 'he' : 'en', title: c.title, sub: [c.artist, c.year].filter(Boolean).join(', '),
      text: [...(c.text ? [c.text] : []), [c.artist, c.year, 'fresco'].filter(Boolean).join(', ') + '.', T('Photograph: {f}, Wikimedia Commons, public domain.', { f: c.file || '' })], enter: null, origin: o0, u, v, size, normal });
    const lj = cr2.judgment; if (lj) card('judgment', { ...lj, text: T('Painted on the altar wall a generation after the ceiling; here at half its 13.7 x 12 m.') }, W3(0.03, A - 0.3, HS - 0.08), [-cr[0], 0, -cr[1]], [0, -1, 0], [Wd - 0.6, HS - 1.1], [ax[0], 0, ax[1]], 24);
    const ce = cr2.ceiling; if (ce) card('ceiling', { ...ce, text: T('Nine scenes from Genesis along the crown, prophets and sibyls on thrones, the ancestors of Christ above the windows; here at half its 40.9 x 13.4 m.') }, W3(0, A, HC - 0.4), [ax[0], 0, ax[1]], [-cr[0], 0, -cr[1]], [L, Wd], [0, -1, 0], 14);
    const BAY = L / 6;
    for (const c of Object.values(cr2)) if (/^w-[sn]\d$/.test(c.slug)) { const k = +c.slug[3], side = c.slug[2] === 's' ? 1 : -1, cc = (k + 0.5) * BAY, hw = (BAY - 0.3) / 2;
      card(c.slug, c, side > 0 ? W3(cc + hw, A - 0.02, 4.75) : W3(cc - hw, -A + 0.02, 4.75), side > 0 ? [-ax[0], 0, -ax[1]] : [ax[0], 0, ax[1]], [0, -1, 0], [2 * hw, 1.8], side > 0 ? [-cr[0], 0, -cr[1]] : [cr[0], 0, cr[1]], 12); }
    directory.push({ title: T('The Sistine Chapel'), kind: 'history', note: T('at half scale, from public-domain photographs'), at: Wp(L + TH + 4.5, 0), look: Wp(L / 2, 0) });
    chapels.push({ id: sec.id, base: sec.folder, o: O, ax, cr, len: L, w: Wd, hs: HS, hc: HC, door: [dw, dh], th: TH, tone, label, ways: sideWays });
  };
  for (const sec of placed) {
    if (sec.kind === 'chapel') { chapelOf(sec); continue; }      // (the Sistine room: its own architecture, below)
    const dx = sec.door.x ?? CX, dz = sec.door.z ?? CZ + 12, o = sec.door.o || [0, 1], R = [-o[1], o[0]], P = (a, b) => [dx + R[0] * a + o[0] * b, dz + R[1] * a + o[1] * b];
    const cr = sec.credits || {}, bays = sec.bays, stoneTex = plain(tintHex('#c9bba3', envIn));
    directory.push({ title: sec.title, kind: 'history', note: T('the wing: ') + (sec.years || ''), at: P(0, -5.0), look: P(0, 8) });
    // what the walker's frame means for a wall facing +o (u runs to -a) or -o (u runs to +a): the position along the wall of the point a
    const along = (plus, aC, len, a) => plus ? (aC + len / 2) - a : a - (aC - len / 2);
    const finish = {
      stone: () => { const c = canvas(512, 512), x = c.getContext('2d'); x.fillStyle = '#cfc4ae'; x.fillRect(0, 0, 512, 512); noise(x, 512, 512, 5000, 0.1); x.strokeStyle = 'rgba(70,60,48,0.22)'; for (let k = 0; k <= 512; k += 128) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, 512); x.moveTo(0, k); x.lineTo(512, k); x.stroke(); } return jpg(c, 0.88); },
      oak: () => floorTex(0), marble: () => { const c = canvas(512, 512), x = c.getContext('2d'); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#e6e1d6' : '#c8c3b8'; x.fillRect(i * 128, j * 128, 128, 128); } noise(x, 512, 512, 4000, 0.06); return jpg(c, 0.88); },
      slate: () => { const c = canvas(512, 512), x = c.getContext('2d'); x.fillStyle = '#5a5a58'; x.fillRect(0, 0, 512, 512); noise(x, 512, 512, 7000, 0.12); x.strokeStyle = 'rgba(20,20,20,0.3)'; for (let k = 0; k <= 512; k += 170) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, 512); x.stroke(); } return jpg(c, 0.88); },
    };
    let b0 = 0, prev = null; const sects = [];
    // its other doorways (the plan's `ways`): a side one in the bay its place falls in (kept clear of the bay's text and its ends), the back one in the middle of the last bay
    const WS = sec.ways || [], backWay = WS.some(g => g.wall === 'back'), totLen = bays.reduce((t, q) => t + q.len, 0);
    for (const [i, bay] of bays.entries()) {
      const aL = bay.aL, aR = bay.aR, len = bay.len, h = bay.h, wtex = wallTex(bay.wall || '#efe9de', false), fTex = (finish[bay.floor] || finish.oak)(), b1 = b0 + len, last = i === bays.length - 1;
      const sideAt = nm => { const g = WS.find(q => q.wall === nm); if (!g) return null; const at = Math.min(Math.max(g.at, 0), totLen - 0.01); if (at < b0 || (at >= b1 && !last)) return null;
        return Math.min(Math.max(at, b0 + 1.3), b1 - 1.3); };      // (b along the wing: from the front; where the plan has it, inside its bay)
      const wL = sideAt('left'), wR = sideAt('right'), DWY = WAY.w, cut = b => [[b - DWY / 2, b + DWY / 2]];
      orect(`${sec.id}${i}-floor`, 'wall', P, R, o, aL, aR, b0, b1, 0.004, true, fTex);
      surfaces[surfaces.length - 1].detail = bay.floor === 'oak' || !bay.floor ? { texture: OAK_TILE, m: 1.8, k: 1.3, mat: 1 } : { texture: FLOORC_TILE, m: 2, k: 1.2, mat: 1 }; surfaces[surfaces.length - 1].foot = bay.floor === 'oak' || !bay.floor ? 'oak' : 'concrete';      // (the wing's floors: oak's grain, or the fine mottle of cast stone, at true size)
      orect(`${sec.id}${i}-ceil`, 'ceiling', P, R, o, aL, aR, b0, b1, h, false, bay.sky ? sky : plain('#f5f2ec'));
      // (a wall's own s: the left wall runs with the walk (s = b - b0), the right against it (s = b1 - b); a doorway goes through the 30 cm to the stone skin, its jambs and head at that depth)
      const left = wall(`${sec.id}${i}-l`, ...P(aL, b0 + len / 2), R[0], R[1], len, { h, tex: wtex, ...(wL != null ? { holes: cut(wL - b0), depth: 0.3 } : {}) });
      const right = wall(`${sec.id}${i}-r`, ...P(aR, b0 + len / 2), -R[0], -R[1], len, { h, tex: wtex, ...(wR != null ? { holes: cut(b1 - wR), depth: 0.3 } : {}) });
      const skL = len + (last && backWay ? 0.3 : 0);      // (with a back doorway the far wall's skin stands at the full 30 cm: the side skins run on to meet it)
      for (const [nm, a, nx, nz, wb, sOf] of [['l', aL - 0.3, -R[0], -R[1], wL, b => b0 + skL - b], ['r', aR + 0.3, R[0], R[1], wR, b => b - b0]]) wall(`${sec.id}${i}-sk${nm}`, ...P(a, b0 + skL / 2), nx, nz, skL, { h, tex: stoneTex, noSolid: true, ...(wb != null ? { holes: cut(sOf(wb)) } : {}) });
      // the dividing wall at the end of this bay (or the facade, for the first): spans both bays, one opening
      const next = bays[i + 1];
      if (i === 0) {                                                       // the facade, with the way in and the title over it
        const A0 = aL, A1 = aR, aC = (A0 + A1) / 2, w = A1 - A0, dw = bay.door || 3.4, oc = (aL + aR) / 2, s0 = along(true, aC, w, oc + dw / 2), s1 = along(true, aC, w, oc - dw / 2);
        wall(`${sec.id}-facade`, ...P(aC, 0), o[0], o[1], w, { h, tex: wtex, holes: [[s0, s1]], depth: 0.3 });      // (the wing's walls are 30 cm thick: the doorway shows its jambs and head)
        wall(`${sec.id}-facade-sk`, ...P(aC, -0.3), -o[0], -o[1], w + 0.6, { h, tex: stoneTex, noSolid: true, holes: [[along(false, aC, w + 0.6, oc - dw / 2), along(false, aC, w + 0.6, oc + dw / 2)]] });
        const cv = canvas(1024, 256), x = cv.getContext('2d'); x.fillStyle = tintHex('#c9bba3', { tint: [1, 1, 1] }); x.fillRect(0, 0, 1024, 256); x.fillStyle = 'rgba(40,36,30,0.9)'; x.textAlign = 'center'; x.textBaseline = 'middle';
        let fs = 120, t = sec.title; x.font = `500 ${fs}px Georgia, serif`; while (x.measureText(t).width > 940 && fs > 24) { fs -= 4; x.font = `500 ${fs}px Georgia, serif`; } x.fillText(t, 512, 100);
        x.font = '400 46px Georgia, serif'; x.fillStyle = 'rgba(40,36,30,0.62)'; x.fillText(sec.years || '', 512, 200);
        const q = P(oc, -0.31), th = Math.min(0.9, h - DOOR_H - RIM - 0.2), y1 = DOOR_H + RIM + 0.1 + th;
        surfaces.push({ name: `${sec.id}-title`, kind: 'wall', texture: jpg(cv, 0.92), origin: [q[0] - R[0] * 1.8, y1, q[1] - R[1] * 1.8], u: [R[0], 0, R[1]], v: [0, -1, 0], size: [3.6, th], normal: [-o[0], 0, -o[1]], openings: [] });
        // the wing's text at its entrance, beside the door (every exhibition has its text at the way in): what it is and what its rooms are
        { const paras = [[sec.title, sec.years].filter(Boolean).join(', ') + '.', ...(sec.before && sec.after ? [T('From the {a} to the {b}.', { a: sec.before, b: sec.after })] : []), T('{n} rooms: ', { n: bays.length }) + bays.map(q => q.title).join('; ') + '.'];
          const pw = 1.1, ph = pw * 860 / 640, cv2 = canvas(640, 860), x2 = cv2.getContext('2d');
          x2.fillStyle = 'rgba(250,248,244,1)'; x2.fillRect(0, 0, 640, 860); x2.strokeStyle = '#8a7a62'; x2.lineWidth = 8; x2.strokeRect(4, 4, 632, 852);
          x2.fillStyle = 'rgba(40,36,30,0.94)'; x2.textBaseline = 'top'; let f2 = 62; x2.font = `italic 600 ${f2}px Georgia, serif`; while (x2.measureText(sec.title).width > 560 && f2 > 28) { f2 -= 2; x2.font = `italic 600 ${f2}px Georgia, serif`; }
          x2.fillText(sec.title, 40, 40); let yy = 40 + f2 + 22; if (sec.years) { x2.font = '400 28px Georgia, serif'; x2.fillStyle = 'rgba(40,36,30,0.6)'; x2.fillText(sec.years, 40, yy); yy += 48; }
          x2.fillStyle = 'rgba(40,36,30,0.92)'; x2.font = '400 34px Georgia, serif';
          const lines = []; for (const para of paras.slice(1)) { let ln = ''; for (const w of para.split(/\s+/)) { const t = ln ? ln + ' ' + w : w; if (x2.measureText(t).width > 560) { lines.push(ln); ln = w; } else ln = t; } if (ln) lines.push(ln); lines.push(''); }
          const room = Math.floor((790 - yy) / 44); lines.slice(0, room).forEach((l, k) => x2.fillText(l, 40, yy + k * 44));
          x2.font = '600 26px system-ui, sans-serif'; x2.fillStyle = '#8a7a62'; x2.textAlign = 'center'; x2.fillText('Tap to read', 320, 812);
          const side = dw / 2 + 0.35 + pw / 2, qq = P(oc + side - pw / 2, -0.31), o0 = [qq[0], 0.9 + ph, qq[1]], u = [R[0], 0, R[1]], nrm = [-o[0], 0, -o[1]];
          surfaces.push({ name: `${sec.id}-intro`, kind: 'wall', texture: jpg(cv2, 0.92), origin: o0, u, v: [0, -1, 0], size: [pw, ph], normal: nrm, openings: [] });
          hotspots.push({ id: `${sec.id}-intro`, title: sec.title, sub: sec.years || '', text: paras, lang: 'en', kind: 'text', origin: o0, u, v: [0, -1, 0], size: [pw, ph], normal: nrm, enter: null }); }
      }
      if (next) {
        const A0 = Math.min(aL, next.aL), A1 = Math.max(aR, next.aR), aC = (A0 + A1) / 2, w = A1 - A0, lo = Math.max(aL, next.aL), hi = Math.min(aR, next.aR), oc = (lo + hi) / 2, dw = Math.min(bay.open || 5, hi - lo - 1.6);
        const H = Math.max(h, next.h), wide = next.aR - next.aL > aR - aL ? next : bay;
        wall(`${sec.id}${i}-div`, ...P(aC, len + b0), o[0], o[1], w, { h: H, tex: wallTex(next.wall || '#efe9de', false), holes: [[along(true, aC, w, oc + dw / 2), along(true, aC, w, oc - dw / 2)]], depth: 0.3 });
        { const bc = (aL + aR) / 2, bw = aR - aL; wall(`${sec.id}${i}-divb`, ...P(bc, len + b0 - 0.3), -o[0], -o[1], bw, { h, tex: wtex, noSolid: true, holes: [[along(false, bc, bw, oc - dw / 2), along(false, bc, bw, oc + dw / 2)]] }); }      // (its face toward this bay, 30 cm before the next one's: a wall with a body)
        // outside faces of the step (where one bay is wider than the other) in the plain outdoor colour, looking back at the narrower bay
        for (const [x0, x1] of [[A0, lo], [hi, A1]]) if (x1 - x0 > 0.2) { const m = (x0 + x1) / 2; wall(`${sec.id}${i}-stp${x0 > A0 ? 'r' : 'l'}`, ...P(m, b0 + len - 0.3), -o[0], -o[1], x1 - x0, { h: H, tex: stoneTex, noSolid: true }); }
        void wide;
      } else {                                                             // the last bay: a closed far wall with what comes next
        const aC = (aL + aR) / 2, w = aR - aL;
        const bg = WS.find(q => q.wall === 'back'), aW = bg ? Math.min(Math.max((bg.c[0] - dx) * R[0] + (bg.c[1] - dz) * R[1], aL + 1.3), aR - 1.3) : aC;      // (the back doorway where the plan has it, inside the last bay)
        const fw = wall(`${sec.id}-far`, ...P(aC, b1), -o[0], -o[1], w, { h, tex: wtex, ...(backWay ? { holes: cut(aW - aL), depth: 0.3 } : {}) });
        if (backWay) wall(`${sec.id}-far-sk`, ...P(aC, b1 + 0.3), o[0], o[1], w + 0.6, { h, tex: stoneTex, noSolid: true, holes: cut(aC + (w + 0.6) / 2 - aW) });      // (a way on into the hall: the far wall at the wing's 30 cm)
        else wall(`${sec.id}-far-sk`, ...P(aC, b1 + 0.03), o[0], o[1], w, { h, tex: stoneTex, noSolid: true });
        if (sec.after) { const cv = canvas(640, 260), x = cv.getContext('2d'); x.fillStyle = 'rgba(250,248,244,0.97)'; x.fillRect(0, 0, 640, 260); x.fillStyle = 'rgba(40,36,30,0.9)'; x.textBaseline = 'top'; x.font = 'italic 600 40px Georgia, serif'; x.fillText('Next: ' + sec.after, 30, 40);
          x.font = '400 24px Georgia, serif'; x.fillStyle = 'rgba(40,36,30,0.6)'; if (isHe) { x.direction = 'rtl'; x.textAlign = 'right'; x.fillText(T('A new wing opens here.'), 610, 110); x.direction = 'inherit'; x.textAlign = 'left'; } else x.fillText('A new wing opens here.', 30, 110);
          const c = fw.at(aW - aL), u = [fw.n[1], 0, -fw.n[0]]; surfaces.push({ name: `${sec.id}-next`, kind: 'wall', texture: jpg(cv, 0.92), origin: [c[0] + fw.n[0] * 0.012 - u[0] * 1.6, backWay ? Math.min(h - 0.3, WAY.h + 0.25 + 1.3) : 2.7, c[1] + fw.n[1] * 0.012 - u[2] * 1.6], u, v: [0, -1, 0], size: [3.2, 1.3], normal: [fw.n[0], 0, fw.n[1]], openings: [] }); }      // (over the doorway when there is one)
      }
      // the bay's wall text, beside the way in, on the left wall
      const ps = wL != null && wL - b0 - DWY / 2 < 1.9 + 0.8 + 0.3 ? wL - b0 + DWY / 2 + 1.1 : Math.min(1.9, len / 2);      // (beside the way in, or just past a doorway there)
      { const cv = canvas(640, 520), x = cv.getContext('2d'); x.fillStyle = 'rgba(250,248,244,0.97)'; x.fillRect(0, 0, 640, 520); x.fillStyle = 'rgba(40,36,30,0.92)'; x.textBaseline = 'top'; x.font = 'italic 600 34px Georgia, serif'; x.fillText(String(bay.title).slice(0, 32), 30, 28);
        x.font = '400 20px Georgia, serif'; x.fillStyle = 'rgba(40,36,30,0.55)'; x.fillText(bay.years || '', 30, 78); x.fillStyle = 'rgba(40,36,30,0.9)';
        (String(bay.text || '').match(/.{1,46}(\s|$)/g) || []).slice(0, 10).forEach((ln, k) => x.fillText(ln.trim(), 30, 122 + k * 32));
        const c = left.at(ps), n = left.n, u = [n[1], 0, -n[0]];
        surfaces.push({ name: `${sec.id}${i}-text`, kind: 'wall', texture: jpg(cv, 0.92), origin: [c[0] + n[0] * 0.012 - u[0] * 0.8, 2.5, c[1] + n[1] * 0.012 - u[2] * 0.8], u, v: [0, -1, 0], size: [1.6, 1.3], normal: [n[0], 0, n[1]], openings: [] });
        hotspots.push({ id: `${sec.id}${i}-text`, title: bay.title, sub: bay.years || '', text: [String(bay.text || bay.title)], lang: 'en', kind: 'text', origin: [c[0] + n[0] * 0.012 - u[0] * 0.8, 2.5, c[1] + n[1] * 0.012 - u[2] * 0.8], u, v: [0, -1, 0], size: [1.6, 1.3], normal: [n[0], 0, n[1]], enter: null }); }
      // paintings: along the left wall (from the way in) and the right wall, at their real size
      // (a wall with a doorway hangs on either side of it, never across it)
      const runsOf = (w, from, d) => d == null ? [{ w, from, to: len }] : [{ w, from, to: d - DWY / 2 - 0.15 }, { w, from: d + DWY / 2 + 0.05, to: len }].filter(q => q.to - q.from > 1.2);
      const runs = [...runsOf(left, Math.max(3.6, ps + 1.1), wL != null ? wL - b0 : null), ...runsOf(right, 0.6, wR != null ? b1 - wR : null)], ws = (bay.works || []).map(s => cr[s]).filter(Boolean);
      const sized = [];
      for (const c of ws) {
        const a = (await sizeOf({ image: c.thumb }, src)).aspect || 1, long = Math.min(280, Math.max(...(c.size_cm || [70, 90]).map(Number).filter(v => v > 0)) || 90);
        sized.push({ c, w: (a >= 1 ? long : long * a) / 100, h: (a >= 1 ? long / a : long) / 100 });
      }
      const GAP = 0.55; let ri = 0; const bucket = runs.map(() => []);
      for (const s of sized) { while (ri < runs.length && bucket[ri].reduce((t, q) => t + q.w + GAP, 0) + s.w > runs[ri].to - runs[ri].from - 0.5) ri++; if (ri >= runs.length) { wingDrop.push(s.c.slug); break; } bucket[ri].push(s); }
      bucket.forEach((items, k) => { let at = runs[k].from + 0.3; for (const s of items) {
        const wm = s.w, hm = s.h, c = s.c, y = Math.min(Math.max(1.45, hm / 2 + 0.5), h - hm / 2 - 0.45), run = runs[k].w, ac = at + wm / 2;
        hangAt({ slug: c.slug, id: c.slug, title: c.title, image: c.image, thumb: c.thumb, full: c.full, year: c.year, medium: c.medium, period: c.period, frame: c.frame, credit: c.collection }, wm, hm, run.at(ac), run.n, y, { side: 1, lines: [c.title, [c.artist, c.year].filter(Boolean).join(', '), c.medium || '', String(c.licence || '').split(' (')[0]].filter(Boolean) });
        at += wm + GAP; } });
      // sculpture and maquettes
      for (const p of bay.props || []) { const q = P(p.a, b0 + p.b), pl = p.plinth || { w: 0.7, d: 0.7, h: 1.0 };
        props.push({ ...p, x: q[0], z: q[1], rot: p.rot || 0, plinth: pl }); const m = Math.max(pl.w, pl.d) / 2 + 0.35; solids.push([q[0] - m, q[1] - m, q[0] + m, q[1] - m], [q[0] + m, q[1] - m, q[0] + m, q[1] + m], [q[0] + m, q[1] + m, q[0] - m, q[1] + m], [q[0] - m, q[1] + m, q[0] - m, q[1] - m]); }
      directory.push({ title: bay.title, kind: 'history', note: bay.years, at: P((bay.aL + bay.aR) / 2, b0 + 2.4), look: P((bay.aL + bay.aR) / 2, b1) });
      sects.push({ i, b0, b1 }); prev = bay; b0 = b1;
    }
    // the rooms' walls are painted plaster, the outside of the wing is stone: each with its real material's grain at true size (a flat 64 px strip read as cardboard)
    const own = new RegExp(`^${sec.id}([0-9]+-(l|r|div|divb)|-facade)$`), outer = new RegExp(`^${sec.id}([0-9]+-(sk[lr]|stp[lr])|-facade-sk)$`);
    for (const q of surfaces) { if (own.test(q.name)) q.detail = { texture: PAINTED_TILE, m: 1.6, k: 1.6 }; else if (outer.test(q.name)) q.detail = { texture: PLASTER_TILE, m: 1.6, k: 2.6 }; }
    endZ = Math.max(endZ, dz + b0 + 4); void prev; void sects;
  }
  // the hall's exposure (22.12, after realism-1221): our hall sat 2-3 stops brighter than the Louvre-Lens / Kimbell photographs, its soffit as bright as its floor. A real
  // daylit museum is exposed for the art: the roof's underside is the darkest plane, the deep floor a stop or so under the walls, the openings and the glass blaze. Each
  // shell surface gets a luminance curve L -> L^ev (space.js expose(): white stays white, mid-tones go down, colour kept); works, glass, the outside and the houses'
  // hung walls are not touched. By night (lamps) the curve is gentler. Measured: design/museum-sky/exposure-1222/.
  // (golden hour: a low sun reaches the floor only in long slants and the soffit hardly at all, so the curve is steeper by env.warm)
  { const d = env.day, w = env.warm * d, g = (night, day, gold = 0) => +(night + (day - night) * d + gold * w).toFixed(3);
    const EV = [[/^hall-roof$/, g(1.35, 1.9, 0.3)], [/^hall-floor$/, g(1.35, 1.8, 0.25)], [/^pier|skin\d|^pool-(rim|out)/, g(1.2, 1.4, 0.15)], [/^r\d+-(floor|ceil)$/, 1.25]];
    for (const q of surfaces) { const e = EV.find(([re]) => re.test(q.name)); if (e) q.ev = e[1]; if (q.name === 'hall-floor') q.lmK = +(0.25 + 0.75 * d).toFixed(3); } }      // (lmK: the night bake's pools on the floor read as sun under a moonless roof: by night the floor keeps a quarter of it)
  directory.unshift({ title: T('The Square'), kind: 'place', note: T('the heart of the museum'), at: PLAN.start.pos, look: PLAN.start.look });
  const spec = {
    version: 2, title: T('The Museum'), source: T('Open Studio museum'), virtual: true, ordered: true, far: 190, noSpots: true,
    outdoors: { hour: env.hour, centre: [CX, CZ], lamps: [], treeline: 'data/rooms/outside/treeline.webp', treeRadius: 120, treeHeight: 46, tropics: 'data/rooms/outside/tropics.webp', garden3d: !(typeof location !== 'undefined' && /[?&]nogarden3d/.test(location.search)), sky: typeof location !== 'undefined' && /[?&]nohdri/.test(location.search) ? null : 'data/rooms/outside/sky/', hall: [HX, HZ], entrance: PLAN.entrance.at },
    baked: { kind: 'white-cube', plates: [] }, plinthRoom: { h: 4 },
    lazyWalls: true,
    room: { x0: 0, x1: HX, z0: 0, z1: HZ, height: HH }, surfaces, works, labelAtlas: takeLabels(LQ), views: [], floorReflect: [0, 0], mirrorSurface: { name: 'hall-floor', reflect: [0.2, 0.55], y: 0.01, ...(goldW > 0 ? { polish: +goldW.toFixed(3) } : {}) }, floorPads, solids, directory, hotspots,
    stands: [...stands.map(s => ({ ...s, kind: 'stand', t: STAND.t })), ...extraStands.map(s => ({ ...s, kind: 'stand', t: STAND.t }))], ...(props.length ? { props } : {}), ...(chapels.length ? { chapels } : {}), ...(wingDrop.length ? { wingDrop } : {}),
    start: { pos: PLAN.start.pos, look: PLAN.start.look },
    ...(plinthsOut.length ? { plinths: plinthsOut } : {}),
  };
  if (opts.focus != null && places[opts.focus]) { const d = places[opts.focus]; spec.start = { pos: [d.c[0] - d.o[0] * 3.2, d.c[1] - d.o[1] * 3.2], look: [d.c[0] + d.o[0] * 3, d.c[1] + d.o[1] * 3] }; }
  return { spec, size: [HX, HZ] };
}
