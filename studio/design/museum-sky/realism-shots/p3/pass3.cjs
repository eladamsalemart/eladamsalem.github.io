// Realism pass 3 proof (gap 5: tiling + edges). NODE_PATH=C:/Users/elada/tools/npm-global/node_modules node pass3.cjs <out dir> <tag> [base]
//  tile: straight-on wall crop (1400x800 desktop-size viewport, DPR 1, only for the autocorrelation), high-passed, horizontal autocorrelation;
//        peak at the detail tile's period (2 m) against the spread of the autocorrelation at other lags.
//  edge: phone (390x844 DPR2) looking at a pier corner; luminance profile across the arris, pixel columns.
const { chromium } = require('playwright'); const fs = require('fs');
const [out, tag = 'x', base = 'http://localhost:8088/studio/app/'] = process.argv.slice(2);
const args = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const open = async (w, h, dpr, mobile) => {
  const b = await chromium.launch({ args }); const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce' });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => /WebGLProgram|shader/i.test(m.text()) && console.log('CON', m.text().slice(0, 200)));
  await p.goto(`${base}?guest&hour=14#/museum`);
  await p.waitForFunction(() => window.__spaceView && document.querySelector('canvas'), null, { timeout: 180000, polling: 200 }); await p.waitForTimeout(9000); return [b, p];
};
const proj = (W, H, eye, look, fov, q) => { const sub = (a, c) => a.map((v, i) => v - c[i]), dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2], nrm = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
  const cross = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
  const f = nrm(sub(look, eye)), r = nrm(cross(f, [0, 1, 0])), u = cross(r, f), d = sub(q, eye), z = dot(d, f), t = Math.tan(fov * Math.PI / 360);
  return [W / 2 + dot(d, r) / z / (t * W / H) * W / 2, H / 2 - dot(d, u) / z / t * H / 2]; };
const pixels = (p, png, box) => p.evaluate(async ([b64, box]) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0); const [bx, by, bw, bh] = box.map(Math.round); const d = x.getImageData(bx, by, bw, bh).data, L = new Float32Array(bw * bh);
  for (let i = 0; i < L.length; i++) L[i] = d[4 * i] * 0.3 + d[4 * i + 1] * 0.59 + d[4 * i + 2] * 0.11; return { w: bw, h: bh, L: Array.from(L) }; }, [png.toString('base64'), box]);
(async () => {
  const M = {};
  if (!process.env.SKIPTILE) { // ---- tile
    const W = 1400, H = 800, DP = 2; const [b, p] = await open(W, H, DP, false);
    const works = await p.evaluate(() => window.__spaceView.inspect.works());
    const cand = works.filter(w => w.at && w.stand && w.at[1] > 1.1 && w.at[1] < 2.2);
    const near = w => Math.min(...works.filter(o => o !== w && o.at).map(o => Math.hypot(o.at[0] - w.at[0], o.at[2] - w.at[2])));
    const w = cand.map(c => [near(c), c]).sort((a, c) => c[0] - a[0])[0][1];
    const fc = [w.stand[0] - w.at[0], 0, w.stand[2] - w.at[2]]; { const l = Math.hypot(...fc); fc[0] /= l; fc[2] /= l; }
    const D = 7, e = [w.at[0] + fc[0] * D, 1.9, w.at[2] + fc[2] * D], look = [w.at[0], 1.9, w.at[2]];
    await p.evaluate(([a, t]) => window.__spaceView.inspect.place(a, t), [e, look]); await p.waitForTimeout(6000);
    const fov = (await p.evaluate(() => window.__spaceView.inspect.where())).fov; const png = await p.screenshot({ path: `${out}/${tag}-tile.png` });
    const tg = [-fc[2], 0, fc[0]], P = q => proj(W, H, e, look, fov, q).map(v => v * DP);
    const a0 = P([look[0], 1.9, look[2]]), a1 = P([look[0] + tg[0], 1.9, look[2] + tg[2]]); const pxm = Math.abs(a1[0] - a0[0]);
    const HALF = +(process.env.WALLHALF || 1.7), x0 = a0[0] - HALF * pxm, x1 = a0[0] + HALF * pxm, top = P([look[0], 3.5, look[2]])[1], bot = P([look[0], 0.5, look[2]])[1];
    const cr = await pixels(p, png, [x0, top, x1 - x0, bot - top]);
    const { w: cw, h: ch, L } = cr; const hp = new Float32Array(cw * ch), ok = new Uint8Array(cw * ch).fill(1), R = 12;
    const hw = w.cm[0] / 200 * pxm * 1.12 + 6, hh = w.cm[1] / 200 * pxm * 1.12 + 6, wc = P([w.at[0], w.at[1], w.at[2]]);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (Math.abs(x + x0 - wc[0]) < hw + 20 && Math.abs(y + top - wc[1]) < hh + 20) ok[y * cw + x] = 0;
    for (let y = 0; y < ch; y++) { const pre = new Float32Array(cw + 1); for (let x = 0; x < cw; x++) pre[x + 1] = pre[x] + L[y * cw + x]; for (let x = 0; x < cw; x++) { const q0 = Math.max(0, x - R), q1 = Math.min(cw, x + R + 1); hp[y * cw + x] = L[y * cw + x] - (pre[q1] - pre[q0]) / (q1 - q0); } }
    const ac = (lx, ly) => { let s = 0, s0 = 0; for (let y = 0; y + ly < ch; y++) for (let x = 0; x + lx < cw; x++) { if (!ok[y * cw + x] || !ok[(y + ly) * cw + x + lx]) continue; const a = hp[y * cw + x], c = hp[(y + ly) * cw + x + lx]; s += a * c; s0 += (a * a + c * c) / 2; } return s0 ? s / s0 : 0; };
    const per = (+process.env.PERIOD || 1.6) * pxm, res = {};
    for (const [name, dx, dy, max] of [['u', 1, 0, cw - 120], ['v', 0, 1, ch - 120]]) {
      const lags = []; for (let l = Math.round(per * 0.4); l <= Math.min(max, Math.round(per * 1.2)); l += 2) lags.push([l, ac(dx * l, dy * l)]);
      const pk = lags.filter(q => Math.abs(q[0] - per) < per * 0.03).sort((a, c) => c[1] - a[1])[0] || [0, 0];
      const rest = lags.filter(q => Math.abs(q[0] - per) > per * 0.08).map(q => q[1]); const mu = rest.reduce((a, c) => a + c, 0) / rest.length, sd = Math.sqrt(rest.reduce((a, c) => a + (c - mu) ** 2, 0) / rest.length);
      res[name] = { lagMax: max, peak: +pk[1].toFixed(3), peakLag: pk[0], restMean: +mu.toFixed(3), restSd: +sd.toFixed(3), z: +((pk[1] - mu) / (sd || 1)).toFixed(1) };
    }
    M.tile = { work: w.title, pxPerM: +pxm.toFixed(1), periodPx: +per.toFixed(0), crop: [cw, ch], ...res };
    await b.close();
  }
  { // ---- edge
    const [b, p] = await open(390, 844, 2, true);
    const C = [47.3, 26.7], e = [C[0] - 2.2, 1.6, C[1] + 2.4], look = [C[0], 1.6, C[1]]; // the pier at (48,26): its outer corner toward -x,+z, seen along the diagonal
    await p.evaluate(([a, t]) => window.__spaceView.inspect.place(a, t), [e, look]); await p.waitForTimeout(6000);
    const png = await p.screenshot({ path: `${out}/${tag}-pier.png` });
    const y0 = 800, hh = 400, strip = await pixels(p, png, [120, y0, 540, hh]); const col = []; for (let x = 0; x < strip.w; x++) { let s = 0; for (let y = 0; y < strip.h; y++) s += strip.L[y * strip.w + x]; col.push(s / strip.h); }
    const x0 = 350, prof = col.slice(x0 - 120, x0 - 120 + 90).map(v => +v.toFixed(1)); const mx = Math.max(...prof), L0 = prof.slice(0, 10).reduce((a, c) => a + c) / 10, R0 = prof.slice(-10).reduce((a, c) => a + c) / 10;
    M.edge = { cols: [x0, x0 + 90], profile: prof, peakAboveBothFaces: +(mx - Math.max(L0, R0)).toFixed(1) };
    await b.close();
  }
  fs.writeFileSync(`${out}/${tag}-metrics.json`, JSON.stringify(M, null, 1)); console.log(JSON.stringify({ tile: M.tile, edge: M.edge }));
})();
