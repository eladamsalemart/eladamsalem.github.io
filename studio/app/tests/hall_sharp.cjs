// Sharpness of works in the museum's own halls, as a phone: 1 m in front of N works spread through the museum,
// the picture's pixels held against the pixels the screen draws it at (px/m). usage: BASE=<url> [N=6] node studio/app/tests/hall_sharp.cjs
const { chromium } = require('playwright');
const BASE = (process.env.BASE || 'https://eladamsalem.com/open-studio/').replace(/\/?$/, '/'), N = +(process.env.N || 6);
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })).newPage();
  await p.goto(BASE + '?guest#/museum');
  await p.waitForFunction(() => window.__spaceView && document.querySelector('canvas'), null, { timeout: 300000, polling: 300 });
  await p.waitForTimeout(15000);
  const ws = await p.evaluate(() => window.__spaceView.inspect.works().map((w, i) => ({ i, ...w })).filter(w => w.inScene && w.image[0] > 1));
  console.log('works in scene', ws.length);
  const step = Math.max(1, Math.floor(ws.length / N)), pick = []; for (let k = 0; k < ws.length && pick.length < N; k += step) pick.push(ws[k]);
  for (const w of pick) {
    const n = [w.stand[0] - w.at[0], 0, w.stand[2] - w.at[2]], k = 1 / Math.hypot(n[0], n[2]) || 1;
    const eye = [w.at[0] + n[0] * k, w.at[1], w.at[2] + n[2] * k];
    for (let j = 0; j < 10; j++) { await p.evaluate(([e, a, j]) => window.__spaceView.inspect.place([e[0] + 1e-4 * (j % 2), e[1], e[2]], a), [eye, w.at, j]); await p.waitForTimeout(1500); }
    const r = await p.evaluate(([i, t]) => { const I = window.__spaceView.inspect; return { sp: I.screenPx(i), held: I.works()[i].image, tier: I.tiers().find(x => x[0] === t) }; }, [w.i, w.title]);
    console.log(JSON.stringify({ title: w.title.slice(0, 28), x: Math.round(w.at[0]), z: Math.round(w.at[2]), cm: w.cm, held: r.held, needLong: Math.round(r.sp.long), ppm: Math.round(r.sp.ppm), tier: r.tier }));
  }
  await b.close();
})();
