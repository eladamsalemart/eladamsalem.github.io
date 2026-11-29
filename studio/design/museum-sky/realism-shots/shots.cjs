// Realism pass shots, as a phone sees the museum (390x844, DPR 2, isMobile), normal boost.
//   NODE_PATH=$(npm root -g) VIEWS='{"name":[[x,y,z],[x,y,z]]}' node shots.cjs <out dir> <tag> [base]
const { chromium } = require('playwright');
const [out, tag = 'x', base = 'http://localhost:8088/studio/app/'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto(`${base}?guest&hour=14#/museum`);
  await p.waitForFunction(() => window.__spaceView && document.querySelector('canvas'), null, { timeout: 180000, polling: 200 });
  await p.waitForTimeout(9000);
  const views = JSON.parse(process.env.VIEWS);
  for (const [k, v] of Object.entries(views)) {
    if (v) await p.evaluate(([a, t]) => window.__spaceView.inspect.place(a, t), v);
    await p.waitForTimeout(6000);
    await p.screenshot({ path: `${out}/${tag}-${k}.png` });
  }
  console.log(JSON.stringify(await p.evaluate(() => ({ s: window.__spaceView.inspect.stats(), m: window.__spaceView.inspect.memory() }))));
  await b.close();
})();
