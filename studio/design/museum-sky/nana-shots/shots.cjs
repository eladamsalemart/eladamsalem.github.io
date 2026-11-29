// Realism pass shots, as a phone sees the museum (390x844, DPR 2, isMobile), normal boost.
//   NODE_PATH=$(npm root -g) VIEWS='{"name":[[x,y,z],[x,y,z]]}' node shots.cjs <out dir> <tag> [base]
const { chromium } = require('playwright');
const [out, tag = 'x', base = 'http://localhost:8088/studio/app/'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => { if (/ORIG/.test(m.text())) console.log('C', m.text().slice(0, 900)); });
  await p.goto(`${base}?guest&hour=14`); await p.waitForTimeout(14000); await p.evaluate(() => { location.hash = '#/museum'; });
  await p.waitForFunction(() => window.__spaceView && document.querySelector('canvas'), null, { timeout: 180000, polling: 200 });
  await p.waitForTimeout(9000);
  console.log(JSON.stringify(await p.evaluate(() => window.__spaceView.inspect.works().filter(w => /nana|^(?!Gathering)/i.test(w.title) && w.at[2] > 44).map(w => [w.title, w.at.map(v => +v.toFixed(1))]).slice(0, 12))));
  const views = JSON.parse(process.env.VIEWS);
  for (const [k, v] of Object.entries(views)) {
    if (v) await p.evaluate(([a, t]) => window.__spaceView.inspect.place(a, t), v);
    if (v) await p.waitForFunction(([a]) => { const w = window.__spaceView.inspect.where(); return Math.hypot(w.pos[0] - a[0], w.pos[2] - a[2]) < 0.4; }, [v], { timeout: 90000, polling: 500 }).catch(() => console.log('NOT AT', k));
    await p.waitForTimeout(4000);
    await p.screenshot({ path: `${out}/${tag}-${k}.png` });
  }
  console.log(JSON.stringify(await p.evaluate(() => ({ s: window.__spaceView.inspect.stats(), m: window.__spaceView.inspect.memory() }))));
  await b.close();
})();
