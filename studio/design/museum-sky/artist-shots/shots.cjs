// heading + reader of a museum exhibition's wall text, as a phone (390x844 DPR1). node shots.cjs [base] [outdir]
const { chromium } = require('playwright'); const path = require('path');
const base = (process.argv[2] || 'http://localhost:8088/studio/app/'), out = process.argv[3] || __dirname;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(base + '?guest#/museum'); await p.waitForFunction(() => window.__spaceView && window.__spaceView.inspect, null, { timeout: 90000 });
  await p.waitForTimeout(4000);
  const specs = await p.evaluate(() => window.__spaceView.inspect.hotSpecs().filter(h => h.kind === 'text').map(h => ({ id: h.id, title: h.title, artists: (h.artists || []).map(a => a.name), origin: h.origin, u: h.u, size: h.size, normal: h.normal })));
  console.log(JSON.stringify(specs.map(s => [s.id, s.title, s.artists])));
  const pick = specs.filter(s => s.artists.length)[+process.env.N || 0]; if (!pick) { console.log('NO hotspot with artists'); process.exit(1); }
  const [ox, oy, oz] = pick.origin, [w, h] = pick.size, c = [ox + pick.u[0] * w / 2, oy - h / 2, oz + pick.u[2] * w / 2], n = pick.normal;
  await p.evaluate(([at, to]) => window.__spaceView.inspect.walkTo(at, to), [[c[0] + n[0] * 2.4, 1.6, c[2] + n[2] * 2.4], [c[0], c[1] + 0.3, c[2]]]);
  await p.waitForTimeout(5000);
  await p.screenshot({ path: path.join(out, 'heading-390.png') });
  await p.evaluate(id => window.__spaceView.inspect.openHot(id), pick.id); await p.waitForTimeout(600);
  await p.evaluate(() => { const e = document.querySelector('.sv-read'); e.scrollTop = e.scrollHeight; }); await p.waitForTimeout(300); await p.screenshot({ path: path.join(out, 'reader-390.png') });
  const r = await p.evaluate(() => { const b = document.querySelector('.sv-fo'); if (!b) return null; const q = b.getBoundingClientRect(), a = document.querySelector('.sv-by-a').getBoundingClientRect(); return { fo: [q.width, q.height], by: [a.width, a.height], was: b.textContent }; });
  console.log('reader', JSON.stringify(r));
  const slug = await p.evaluate(() => document.querySelector('.sv-fo').dataset.slug);
  const st = () => p.evaluate(s => JSON.parse(localStorage.getItem('os-following') || 'null'), 0);
  const before = await st();
  await p.tap('.sv-fo'); await p.waitForTimeout(200);
  const after = await st(), btn = await p.evaluate(() => document.querySelector('.sv-fo').textContent);
  console.log('follow', slug, JSON.stringify(before), '->', JSON.stringify(after), btn);
  await p.tap('.sv-fo'); await p.waitForTimeout(200); console.log('unfollow', JSON.stringify(await st()));
  console.log('errors', JSON.stringify(errs)); await b.close();
})();
