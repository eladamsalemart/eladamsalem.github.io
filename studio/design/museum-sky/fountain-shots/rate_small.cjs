// Draw-rate mechanism proof with a tiny canvas (SwiftShader draws a 390x844 hall frame in ~500 ms, so there the cap of 10 fps cannot show): ticks = rAF callbacks, draws = frames rendered.
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://localhost:8088/studio/app/';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 150, height: 260 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })).newPage();
  await p.goto(`${base}?guest&hour=14&waterfps=3#/museum`); await p.waitForFunction(() => window.__spaceView && document.querySelector('canvas'), null, { timeout: 240000, polling: 300 }); await p.waitForTimeout(8000);
  const I = (f, ...a) => p.evaluate(([f, a]) => window.__spaceView.inspect[f](...a), [f, a]);
  const rate = async ms => { const a = await I('water'); await p.waitForTimeout(ms); const c = await I('water'); return { drawsPerS: +((c.draws - a.draws) / (ms / 1000)).toFixed(1), ticksPerS: +((c.ticks - a.ticks) / (ms / 1000)).toFixed(1) }; };
  const R = {};
  await I('place', [50, 1.6, 44.5], [50, 1.8, 34]); await p.waitForTimeout(20000); R.stillInView = await rate(5000);
  await I('place', [50, 1.6, 44.5], [50, 1.8, 60]); await p.waitForTimeout(20000); R.stillOut = await rate(5000);
  await I('place', [50, 1.6, 47], [50, 1.8, 34]); await p.waitForTimeout(15000); await I('walkTo', [50, 1.6, 41], [50, 1.8, 34]); R.moving = await rate(2000);
  console.log(JSON.stringify(R)); await b.close();
})();
