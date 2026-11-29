// Realism pass 2 proof (gap 3 floor reflection, gap 4 wall light pools and work shadows), as a phone sees the museum (390x844, DPR 2, isMobile).
//   NODE_PATH=C:/Users/elada/tools/npm-global/node_modules node pass2.cjs <out dir> <tag> [base]
// Writes <tag>-entrance.png, <tag>-wall.png, <tag>-close.png and <tag>-metrics.json:
//  - seam: the largest 8 px luminance step down the floor columns beside the pillar, over the floor's mean (the reflection's edge)
//  - strength at two floor points (3 m and 14 m ahead of the eye): 1 - L(black mirror) / L(mirror off) at the same pixels = the share of the floor that is reflection
//  - wall: luminance beside a work (column at its edge + 0.55 m) every 0.25 m from 0.3 to 3.6 m high: above / at / below
//  - shadow: luminance of the wall straight under the frame's lower edge, 1 cm to 50 cm below it
const { chromium } = require('playwright');
const fs = require('fs');
const [out, tag = 'x', base = 'http://localhost:8088/studio/app/'] = process.argv.slice(2);
const DPR = 2, W = 390, H = 844;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto(`${base}?guest&hour=14#/museum`);
  await p.waitForFunction(() => window.__spaceView && document.querySelector('canvas'), null, { timeout: 180000, polling: 200 });
  await p.waitForTimeout(9000);
  const lum = async (png, boxes) => p.evaluate(async ([b64, boxes]) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    return boxes.map(([bx, by, bw, bh]) => {
      bx = Math.max(0, Math.round(bx)); by = Math.max(0, Math.round(by));
      const d = x.getImageData(bx, by, Math.max(1, Math.round(bw)), Math.max(1, Math.round(bh))).data; let s = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) { s += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; n++; }
      return s / n; });
  }, [png.toString('base64'), boxes]);
  const proj = (eye, look, fov, q) => {
    const sub = (a, c) => a.map((v, i) => v - c[i]), dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2], nrm = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
    const cross = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
    const f = nrm(sub(look, eye)), r = nrm(cross(f, [0, 1, 0])), u = cross(r, f), d = sub(q, eye), z = dot(d, f), t = Math.tan(fov * Math.PI / 360);
    return [(W / 2 + dot(d, r) / z / (t * W / H) * W / 2) * DPR, (H / 2 - dot(d, u) / z / t * H / 2) * DPR];
  };
  const M = {};
  // 1. entrance: the start camera
  await p.waitForTimeout(3000);
  const hm0 = await p.evaluate(() => !!window.__spaceView.inspect.hallMirror && !!window.__spaceView.inspect.hallMirror());
  const shot = await p.screenshot({ path: `${out}/${tag}-entrance.png` });
  const cols = [[250 * DPR, 500 * DPR, 120 * DPR], [10 * DPR, 500 * DPR, 100 * DPR]];
  const seamCols = async png => { const o = []; for (const [x, y0, w] of cols) o.push(await lum(png, Array.from({ length: 195 }, (_, k) => [x, y0 + k * 2, w, 2]))); return o; };
  const rowsOn = await seamCols(shot);
  if (hm0) {      // the reflection's own contribution down the floor = the picture with the mirror on minus the same picture with it off; its largest 8 px step is the reflection's edge
    await p.evaluate(() => window.__spaceView.inspect.hallMirror().set(false)); await p.waitForTimeout(2500);
    const rowsOff = await seamCols(await p.screenshot());
    await p.evaluate(() => window.__spaceView.inspect.hallMirror().set(true)); await p.waitForTimeout(2500);
    let best = 0, bestY = 0, amp = 0, mean = 0;
    rowsOn.forEach((on, c) => { const D = on.map((v, k) => v - rowsOff[c][k]); mean += on.reduce((a, v) => a + v, 0) / on.length / rowsOn.length;
      for (let k = 4; k < D.length - 4; k++) { amp = Math.max(amp, Math.abs(D[k])); const s = Math.abs(D[k + 4] - D[k - 4]); if (s > best) { best = s; bestY = (cols[c][1] + k * 2) / DPR; } } });
    let b2 = 0, y2 = 0; rowsOn.forEach((on, c) => { const D = on.map((v, k) => v - rowsOff[c][k]); for (let k = 4; k < D.length - 4; k++) { const yy = (cols[c][1] + k * 2) / DPR; if (yy < 540) continue; const s = Math.abs(D[k + 4] - D[k - 4]); if (s > b2) { b2 = s; y2 = yy; } } });
    M.seamFloor = { maxStep: +b2.toFixed(2), atY: Math.round(y2), contrast: +(b2 / mean).toFixed(4) };      // (rows 540 and down: the open floor, not the wall's own contact)
    M.seam = { maxStep: +best.toFixed(2), atY: Math.round(bestY), maxReflection: +amp.toFixed(1), floorMean: +mean.toFixed(1), contrast: +(best / mean).toFixed(4) };
  }
  // 2. the reflection's strength at two angles: the mirror black vs off, the same pixels
  const wh = await p.evaluate(() => window.__spaceView.inspect.where());
  const eye = [wh.pos[0], 1.6, wh.pos[2]]; let dir = [wh.look[0] - wh.pos[0], 0, wh.look[2] - wh.pos[2]]; { const l = Math.hypot(...dir); dir = dir.map(v => v / l); }
  const look = [eye[0] + dir[0] * 10, 1.6, eye[2] + dir[2] * 10];
  await p.evaluate(([a, t]) => window.__spaceView.inspect.place(a, t), [eye, look]); await p.waitForTimeout(3500);
  const pts = { near: 3, far: 14 }, strength = {};
  if (hm0) {
    let dbg = 0; const patch = async () => {
      const png = await p.screenshot({ path: out + "/" + tag + "-dbg" + (dbg++) + ".png" }); const bx = [];
      for (const d of Object.values(pts)) { const [sx, sy] = proj(eye, look, wh.fov, [eye[0] + dir[0] * d, 0, eye[2] + dir[2] * d]); bx.push([sx - 60, sy - 6, 120, 12]); }
      return lum(png, bx);
    };
    await p.evaluate(() => window.__spaceView.inspect.hallMirror().set(false)); await p.waitForTimeout(1200); const off = await patch();
    await p.evaluate(() => { const I = window.__spaceView.inspect, h = I.hallMirror(); h.set(true); h.tint([0, 0, 0]); const w = I.where(); I.place([w.pos[0] + 0.001, w.pos[1], w.pos[2]], w.look); });
    await p.waitForTimeout(3500); const blk = await patch();
    Object.keys(pts).forEach((k, i) => strength[k] = { dist: pts[k], facing: +(1.6 / Math.hypot(1.6, pts[k])).toFixed(3), reflected: +(1 - blk[i] / off[i]).toFixed(3) });
    await p.evaluate(() => window.__spaceView.inspect.hallMirror().tint([1, 1, 1]));
  }
  M.strength = strength;
  if (process.env.ENT) { console.log(JSON.stringify({ seam: M.seam, seamFloor: M.seamFloor, strength })); await b.close(); return; }
  // 3. a work on a wall with room round it
  const works = await p.evaluate(() => window.__spaceView.inspect.works());
  const cand = works.filter(w => w.at && w.stand && w.cm[0] > 40 && w.cm[0] < 200 && w.at[1] > 1.1 && w.at[1] < 2.2 && w.cm[1] < 150);
  const near = w => Math.min(...works.filter(o => o !== w && o.at).map(o => Math.hypot(o.at[0] - w.at[0], o.at[2] - w.at[2])));
  const w = (process.env.WORK && works.find(x => x.title.startsWith(process.env.WORK))) || cand.map(c => [near(c), c]).sort((a, c) => c[0] - a[0])[0][1];
  const fc = [w.stand[0] - w.at[0], 0, w.stand[2] - w.at[2]]; { const l = Math.hypot(...fc); fc[0] /= l; fc[2] /= l; }
  const tg = [-fc[2], 0, fc[0]], hw = w.cm[0] / 200, hh = w.cm[1] / 200;
  M.work = { title: w.title, at: w.at.map(v => +v.toFixed(2)), cm: w.cm, nearestWork: +near(w).toFixed(1) };
  const view = async (dist, y, name) => {
    const e = [w.at[0] + fc[0] * dist, y, w.at[2] + fc[2] * dist];
    await p.evaluate(([a, t]) => window.__spaceView.inspect.place(a, t), [e, w.at]); await p.waitForTimeout(5000);
    const fov = (await p.evaluate(() => window.__spaceView.inspect.where())).fov;
    return { e, fov, png: await p.screenshot({ path: `${out}/${tag}-${name}.png` }) };
  };
  const v1 = await view(4.5, 1.6, 'wall');
  const prof = {};
  for (const side of [1, -1]) {
    const ys = []; for (let y = 0.3; y <= 3.6; y += 0.25) ys.push(y);
    const bx = ys.map(y => { const [sx, sy] = proj(v1.e, w.at, v1.fov, [w.at[0] + tg[0] * side * (hw + 0.55), y, w.at[2] + tg[2] * side * (hw + 0.55)]); return [sx - 6, sy - 5, 12, 10]; });
    prof[side > 0 ? 'right' : 'left'] = (await lum(v1.png, bx)).map((v, i) => [+ys[i].toFixed(2), +v.toFixed(1)]);
  }
  const at = w.at[1], pick = (arr, y) => arr.reduce((a, c) => Math.abs(c[0] - y) < Math.abs(a[0] - y) ? c : a)[1];
  const avg = k => +((pick(prof.left, k) + pick(prof.right, k)) / 2).toFixed(1);
  M.wall = { above: avg(at + hh + 1.2), at: avg(at), below: avg(Math.max(0.5, at - hh - 0.9)), profile: prof };
  // 4. the shadow under the frame, close
  const v2 = await view(1.5, at - hh + 0.15, 'close');
  const under = [0.012, 0.03, 0.06, 0.12, 0.2, 0.3].map(d => { const [sx, sy] = proj(v2.e, w.at, v2.fov, [w.at[0], at - hh - d, w.at[2]]); return [d, [sx - 20, sy - 2, 40, 4]]; });
  const uv = await lum(v2.png, under.map(u => u[1]));
  M.shadow = { below: Object.fromEntries(under.map((u, i) => [u[0] + ' m', +uv[i].toFixed(1)])), darkest: +(1 - Math.min(uv[0], uv[1], uv[2]) / uv[4]).toFixed(3) };
  M.stats = await p.evaluate(() => ({ s: window.__spaceView.inspect.stats(), m: window.__spaceView.inspect.memory() }));
  fs.writeFileSync(`${out}/${tag}-metrics.json`, JSON.stringify(M, null, 1));
  console.log(JSON.stringify({ seam: M.seam, strength: M.strength, work: M.work, wall: { above: M.wall.above, at: M.wall.at, below: M.wall.below }, shadow: M.shadow, draw: M.stats.s }));
  await b.close();
})();
