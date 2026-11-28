// Calm outdoors: as an iPhone (390x844, DPR 1) stand inside the museum glass looking out at the plants and at the pond, take
// 6 frames over ~3 s of the running room and print the mean per-pixel luminance change (0-255) between consecutive frames ~0.7 s apart inside the region
// (p25 is the steady figure: a frame where the viewer changed its draw size differs everywhere and is not wind). (plants: whole lower picture; pond: the water's rectangle). Real light breeze: small. Writes shots to the out dir.
//   node studio/app/tests/outside_calm.cjs [base] [out dir] [tag]
const { chromium } = require('playwright');
const fs = require('fs'), zlib = require('zlib');
const base = process.argv[2] || 'http://localhost:8088/studio/app/', out = process.argv[3] || 'outside-calm', tag = process.argv[4] || 'run';
fs.mkdirSync(out, { recursive: true });
function png(buf) {      // a PNG screenshot (8-bit RGB/RGBA, no interlace) to { w, h, lum[] }
  let p = 8, w, h, ct, idat = [];
  while (p < buf.length) { const n = buf.readUInt32BE(p), t = buf.toString('ascii', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + n); if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; } else if (t === 'IDAT') idat.push(d); p += 12 + n; }
  const bpp = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), st = w * bpp, lum = new Float32Array(w * h), prev = Buffer.alloc(st), cur = Buffer.alloc(st);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (st + 1)]; raw.copy(cur, 0, y * (st + 1) + 1, (y + 1) * (st + 1));
    for (let i = 0; i < st; i++) { const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0; let v = cur[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; } cur[i] = v & 255; }
    for (let x = 0; x < w; x++) lum[y * w + x] = 0.299 * cur[x * bpp] + 0.587 * cur[x * bpp + 1] + 0.114 * cur[x * bpp + 2];
    cur.copy(prev);
  }
  return { w, h, lum };
}

const VIEWS = { plants: { at: [93, 1.6, 36], to: [123, 0.5, 27], box: [0, 250, 390, 760] }, pond: { at: [116, 3.5, 27], to: [126, 0, 27], box: [0, 440, 390, 760] }, pondnear: { at: [104, 3, 27], to: [123, 0, 27], box: [0, 440, 390, 760] } };   // (the pond view stands outside, higher than a visitor: the planting hides the water from inside)
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.setFixedTime(new Date('2026-11-23T14:00:00'));
  await p.goto(base + '?guest#/museum');
  await p.waitForFunction(() => window.__spaceView && document.querySelector('canvas'), null, { timeout: 240000, polling: 200 });
  await p.waitForTimeout(8000);
  const res = {};
  for (const [name, v] of Object.entries(VIEWS)) {
    await p.evaluate(v => window.__spaceView.inspect.walkTo(v.at, v.to), v); await p.waitForTimeout(10000);
    await p.evaluate(v => { clearInterval(window.__keep); window.__keep = setInterval(() => window.__spaceView.inspect.walkTo(v.at, v.to), 30); }, v);   // a still room draws nothing: keep it running, as it runs while a visitor walks
    await p.waitForTimeout(6000);
    const fr = [], ts = [];
    for (let i = 0; i < 14; i++) { const t0 = Date.now(); const buf = await p.screenshot(); ts.push(Date.now()); fr.push(png(buf)); if (i === 0) fs.writeFileSync(`${out}/${tag}-${name}.png`, buf); const w = 700 - (Date.now() - t0); if (w > 0) await p.waitForTimeout(w); }
    const [x0, y0, x1, y1] = v.box, d = [];
    for (let i = 1; i < fr.length; i++) { let s = 0, n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { s += Math.abs(fr[i].lum[y * fr[i].w + x] - fr[i - 1].lum[y * fr[i].w + x]); n++; } d.push(s / n); }
    const nz = d.filter(q => q > 0).sort((a, q) => a - q); res[name] = { p25PerFrame: +(nz[nz.length >> 2] || 0).toFixed(2), medianPerFrame: +(nz[nz.length >> 1] || 0).toFixed(2), each: d.map(q => +q.toFixed(3)) };
  }
  await p.evaluate(() => clearInterval(window.__keep));
  console.log(tag, JSON.stringify(res), 'errors', errs.slice(0, 3));
  console.log('stats', JSON.stringify(await p.evaluate(() => ({ cube: window.__pondCube, s: window.__spaceView.inspect.stats(), m: window.__spaceView.inspect.memory() }))).slice(0, 400));
  await b.close();
})();
