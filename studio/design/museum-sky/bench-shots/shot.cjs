// one phone shot of the pool's south bench + numbers: node shot.cjs <out.png>   (BASE env)
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8765/studio/app/';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '?guest#/museum');
  await p.waitForFunction(() => window.__spaceView && document.querySelector('canvas'), null, { timeout: 300000, polling: 300 });
  await p.waitForTimeout(6000);
  await p.evaluate(() => window.__spaceView.inspect.place([50.9, 1.4, 44.3], [50, 0.3, 40.2])); await p.waitForTimeout(3500);
  const s = await p.evaluate(() => { const I = window.__spaceView.inspect, st = I.stats(); let tri = 0, n = 0; return { st }; });
  const bench = await p.evaluate(() => { const o = window.__spaceView.inspect.meshes(); return o.length; });
  await p.screenshot({ path: process.argv[2] });
  console.log(JSON.stringify({ ...s, meshes: bench, errs }));
  await b.close();
})();
