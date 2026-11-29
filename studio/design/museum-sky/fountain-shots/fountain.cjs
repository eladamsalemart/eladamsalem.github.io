// Fountain proof (museum 5/6): a phone (390x844 DPR1) in the hall; shot of the fountain, draws per second at rest with it in view / out of view / moving, memory.
// NODE_PATH=C:/Users/elada/tools/npm-global/node_modules node fountain.cjs <out dir> [base] ; RM=1 reduced motion (water frozen)
const { chromium } = require('playwright');
const [out = '.', base = 'http://localhost:8088/studio/app/'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, ...(process.env.RM ? { reducedMotion: 'reduce' } : {}) });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => /WebGLProgram|shader|error|fountain/i.test(m.text()) && console.log('CON', m.text().slice(0, 400)));
  await p.goto(`${base}?guest&hour=14#/museum`);
  await p.waitForFunction(() => window.__spaceView && document.querySelector('canvas'), null, { timeout: 240000, polling: 300 }); await p.waitForTimeout(8000);
  const I = (f, ...a) => p.evaluate(([f, a]) => { const i = window.__spaceView.inspect; return i[f](...a); }, [f, a]);
  const rate = async ms => { const a = await I('water'); await p.waitForTimeout(ms); const c = await I('water'); return { drawsPerS: +((c.draws - a.draws) / (ms / 1000)).toFixed(2), ticksPerS: +((c.ticks - a.ticks) / (ms / 1000)).toFixed(1) }; };
  const R = {};
  // from the south of the Square, 6.5 m from the basin's long side, looking at the fountain (50,34)
  await I('place', [50, 1.6, 44.5], [50, 1.8, 34]); await p.waitForTimeout(+process.env.WAIT || 4000);
  R.water = await I('water'); R.rateStillInView = await rate(4000);
  await p.screenshot({ path: `${out}/fountain-hall.png` });
  await I('place', [50, 1.6, 44.5], [50, 1.8, 60]); await p.waitForTimeout(+process.env.WAIT || 3000); R.rateStillOut = await rate(3000); R.waterOut = await I('water');
  // moving: walk toward the fountain
  await I('place', [50, 1.6, 47], [50, 1.8, 34]); await p.waitForTimeout(2500);
  await I('walkTo', [50, 1.6, 42], [50, 1.8, 34]); R.rateMoving = await rate(2500);
  R.mem = await I('memory'); R.canvas = (await I('boostInfo')).canvas;
  R.tris = await p.evaluate(() => { const s = window.__spaceView; return null; });
  console.log(JSON.stringify(R));
  if (process.env.EXTRA) { await I('place', [44, 1.6, 41], [52, 2.2, 34]); await p.waitForTimeout(4000); await p.screenshot({ path: `${out}/fountain-angle.png` });
    await I('place', [50, 1.6, 40.5], [50, 1.9, 34]); await p.waitForTimeout(4000); await p.screenshot({ path: `${out}/fountain-near.png` }); }
  await b.close();
})();
