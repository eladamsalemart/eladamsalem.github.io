// How a virtual show is hung, as plain rules with no drawing and no browser in them (metres; tested by tests/hang_rules.mjs).
//   layout(...)     where each work goes: the artist's own places stay, the rest are spread over the free wall round them
//   textSpot(...)   where the title and text stand when the artist never placed them: solid wall, clear of works, windows and doors
//   hangOf(row)     a saved show's hang (works, plinths, the wall text with its look), one reader for the studio, the app and the control room
//   checkShow(...)  what is wrong with a show before it is sent, in plain words (space/show-check: the artist can't fall past it)
// A run is a free stretch of a wall, { wall (its name), from, to, h (the wall's height), last (the door's wall), stand }, walked from
// its high end to its low end. An item is { i, w, h, at: { wall, a, y } | null, only (a wall's name) | null, y (its own height) | null }.
export const GAPS = [0.9, 0.5, 0.3];              // the least distance between two works: a gallery's, a full wall's, the last before a second row
const IDEAL = 1.2, WIDEST = 1.9, NEAR = 0.9, HEAD = 0.2, ROW = 0.25;      // (the distance a wall looks right at; no wider inside a group, closer on the first wall seen: a phone held upright takes in under 5 m of it; free above a work; between two rows)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// the runs that are left once the placed things have taken their places ([wall, a0, a1], with their distance already in them)
export function without(runs, taken) {
  let out = runs.map(r => ({ ...r }));
  for (const [wall, a0, a1] of taken) out = out.flatMap(r => r.wall !== wall || a1 <= r.to || a0 >= r.from ? [r] : [{ ...r, to: Math.max(r.to, a1) }, { ...r, from: Math.min(r.from, a0) }].filter(q => q.from - q.to > 0.25));
  return out;
}

// the works in their order, cut into one group per run so that every wall breathes: no group tighter than `gap`, the first wall seen never empty
function share(cols, runs, gap, facing, lead = 0) {
  const n = cols.length, R = runs.length, INF = 1e9, best = Array.from({ length: R + 1 }, () => new Array(n + 1).fill(INF)), cut = Array.from({ length: R + 1 }, () => new Array(n + 1).fill(0));
  const big = Math.max(...cols.map(c => c.w * c.h), 0.01); best[0][0] = 0;
  const seen = runs.findIndex(r => r.wall === facing);
  for (let r = 0; r < R; r++) {
    const run = runs[r], S = run.from - run.to - (r === seen ? lead : 0);
    for (let k = 0; k <= n; k++) {
      if (best[r][k] >= INF) continue;
      let T = 0, area = 0;
      for (let m = k; m <= n; m++) {
        if (m > k) { const c = cols[m - 1]; if (c.h > run.h - HEAD || (c.only && c.only !== run.wall)) break; T += c.w; area = Math.max(area, c.w * c.h); }
        const c = m - k; if (c && S - T < gap * (c - 1) - 1e-6) break;
        const g = c ? Math.max(0.05, (S - T) / (c + 1)) : 0;
        const cost = c ? Math.sqrt(c) * Math.log(g / IDEAL) ** 2 + (run.last ? 1.5 * c : run.stand ? 0.2 * c : 0) - (r === seen ? 0.8 * area / big : 0) : r === seen ? 9 : run.last ? 0 : S < 2 ? 0.4 : 2.5;
        if (best[r][k] + cost < best[r + 1][m]) { best[r + 1][m] = best[r][k] + cost; cut[r + 1][m] = k; }
      }
    }
  }
  if (best[R][n] >= INF) return null;
  const out = []; for (let r = R, m = n; r > 0; r--) { out[r - 1] = [cut[r][m], m]; m = cut[r][m]; } return out;
}

// two small works one over the other, for a wall that is full in one row
function rows(items, H) {
  const out = [];
  for (let k = 0; k < items.length; k++) { const a = items[k], b = items[k + 1];
    if (b && !a.only && !b.only && a.y == null && b.y == null && a.h + b.h + ROW <= H - 0.55 - HEAD) { out.push({ w: Math.max(a.w, b.w), h: a.h + b.h + ROW, two: [a, b] }); k++; } else out.push({ w: a.w, h: a.h, only: a.only, one: a }); }
  return out;
}

// title: { w, h } the show's title panel, hung with the first works a visitor sees (on the `facing` wall, at the left of its group), when there is room for both
export function layout({ runs, items, centre = 1.5, facing = '', title = null }) {
  const placed = [], left = [], walls = new Set(runs.map(r => r.wall));
  const mine = items.filter(it => it.at), rest = items.filter(it => !it.at);
  const taken = mine.map(it => [it.at.wall, it.at.a - it.w / 2 - GAPS[1], it.at.a + it.w / 2 + GAPS[1]]);
  const free = without(runs, taken).filter(r => r.from - r.to > 0.25);
  const yOf = (it, h) => it.y ? it.y(h) : clamp(Math.min(centre, h / 2 + 0.2), it.h / 2 + 0.25, Math.max(it.h / 2 + 0.05, h - it.h / 2 - HEAD));
  // a work no free wall can hold at all is set aside first, with its reason; the others are never lost with it
  const longest = Math.max(0, ...free.map(r => r.from - r.to)), whole = Math.max(0, ...runs.map(r => r.from - r.to)), tallest = Math.max(0, ...runs.map(r => r.h));
  let go = rest.filter(it => { const ok = free.some(r => (!it.only || it.only === r.wall) && it.w <= r.from - r.to + 1e-6 && it.h <= r.h - HEAD); if (!ok) left.push({ i: it.i, why: it.h > tallest - HEAD ? 'tall' : it.w > whole ? 'wide' : 'full' }); return ok; });
  const seen = free.filter(r => r.wall === facing).sort((p, q) => (q.from - q.to) - (p.from - p.to))[0], head = title && !mine.length && go.length && seen && seen.from - seen.to >= title.w + 0.6 + Math.min(...go.map(it => it.w)) ? title.w + 0.6 : 0; let text = null;
  const height = Math.min(...free.map(r => r.h), 99);
  for (;;) {
    if (!go.length) break;
    let cols = null, cuts = null, gap = 0;
    for (const g of GAPS) { cols = go.map(it => ({ w: it.w, h: it.h, only: it.only && walls.has(it.only) ? it.only : null, one: it })); cuts = share(cols, free, gap = g, facing, head); if (cuts) break; }
    if (!cuts) { cols = rows(go, height); cuts = share(cols, free, gap = GAPS[2], facing, head); }
    // the widest gives way, the rest hang (the artist is told which)
    if (!cuts) { const w = go.reduce((a, b) => (b.w > a.w ? b : a)); left.push({ i: w.i, why: 'full' }); go = go.filter(x => x !== w); continue; }
    cuts.forEach(([k, m], r) => {
      if (m <= k) return; const run = free[r], S = run.from - run.to, on = cols.slice(k, m), T = on.reduce((t, c) => t + c.w, 0), n = on.length;
      const lead = run === seen ? head : 0, room = S - T - lead;
      const g = n > 1 ? Math.min(run.wall === facing ? NEAR : WIDEST, Math.max(room / (n + 1), Math.min(gap, room / (n - 1)))) : 0;
      let a = run.from - (room - g * (n - 1)) / 2;
      for (const c of on) {
        const mid = a - c.w / 2; a -= c.w + g;
        if (c.one) placed.push({ i: c.one.i, wall: run.wall, a: mid, y: yOf(c.one, run.h) });
        else { const [p, q] = c.two, m0 = clamp(centre, c.h / 2 + 0.5, run.h - HEAD - c.h / 2), top = m0 + c.h / 2; placed.push({ i: p.i, wall: run.wall, a: mid, y: top - p.h / 2 }, { i: q.i, wall: run.wall, a: mid, y: m0 - c.h / 2 + q.h / 2 }); }
      }
      if (lead) text = { wall: run.wall, a: a + g - 0.6 - title.w / 2, w: title.w };
    });
    break;
  }
  placed.sort((p, q) => p.i - q.i); left.sort((p, q) => p.i - q.i);
  return { placed, left, text };
}

// The title and text when the artist never placed them. walls: [{ name, len, h, stand, cut: [[a0, a1]] (windows, glass, the door) }]; on: works as { wall, a, w };
// order: wall names, the first seen first. The panel gets a little smaller before it gives up a wall. -> { wall, a, w } or null
export function textSpot({ walls, on, order = [], widths = [2.3, 1.9, 1.5, 1.2] }) {
  const rank = w => { const k = order.indexOf(w.name); return (k < 0 ? 50 : k) + (w.stand ? 100 : 0); }, list = [...walls].sort((p, q) => rank(p) - rank(q));
  for (const PW of widths) for (const wl of list) {
    const end = wl.stand ? 0.15 : 0.5, cut = [...(wl.cut || []).map(([p, q]) => [p - 0.2, q + 0.2]), ...on.filter(q => q.wall === wl.name).map(q => [q.a - q.w / 2 - 0.35, q.a + q.w / 2 + 0.35])];
    const r = without([{ wall: wl.name, from: wl.len - end, to: end }], cut.map(([p, q]) => [wl.name, p, q])).filter(q => q.from - q.to >= PW - 1e-6).sort((p, q) => (q.from - q.to) - (p.from - p.to))[0];
    if (r) return { wall: wl.name, a: Math.min((r.from + r.to) / 2, r.to + PW / 2 + 1.2), w: PW };
  }
  return null;
}

// The hang as it is kept in the database: each work carries its own place, and the wall text (its place, its size, its font, its colours, or that it was taken
// away) goes with the plinths as { id: 'wall-text', kind: 'text', ... }: until 28.12 it was not kept at all, and visitors never saw the panel where its artist put it.
export const TEXT_ID = 'wall-text';
export function hangOf(row) {
  const t = (row.plinths || []).find(p => p && p.kind === 'text'), placements = Object.fromEntries((row.works || []).filter(w => w && w.id && w.wall).map(w => [w.id, { wall: w.wall, a: w.a, y: w.y }]));
  if (t) { const { id, kind, ...look } = t; placements[TEXT_ID] = look; }
  return { placements, plinths: (row.plinths || []).filter(p => p && p.kind !== 'text') };
}
export const withText = v => { const t = (v.placements || {})[TEXT_ID], p = (v.plinths || []).filter(q => q && q.kind !== 'text'); return t && (t.wall || t.off) ? [...p, { ...t, id: TEXT_ID, kind: 'text' }] : p; };
