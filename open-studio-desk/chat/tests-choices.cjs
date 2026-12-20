// Tappable answers, as a phone (390x844, isMobile), in the demo thread (?guest, nothing is written anywhere): phone chat and Lab.
// Needs a local serve on 8197 (python -m http.server 8197 from the repo root).
const { chromium, devices } = require('playwright'); const path = require('path'); const SH = path.join(__dirname, 'shots-choices');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, isMobile: true });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  for (const [name, url, log, own, chips] of [['chat', 'http://localhost:8197/studio/desk/chat/?guest', '#log', '.m.owner', '#log .ch-b'], ['lab', 'http://localhost:8197/studio/desk/dev/?guest#/work', '#c-lg', '.m.owner', '#c-lg .ch-b']]) {
    await p.goto(url); await p.waitForSelector(chips, { timeout: 15000 });
    const sizes = await p.$$eval(chips, els => els.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
    console.log(name, 'chips', sizes.length, 'min size', Math.min(...sizes.map(s => s[0])), Math.min(...sizes.map(s => s[1])));
    await p.screenshot({ path: `${SH}/${name}-1-asked-390.png` });
    await p.locator(chips).nth(0).tap(); await p.locator(chips).nth(1).tap();                    // q1 -> א then change to ב
    console.log(name, 'after q1 only: owner lines =', await p.locator(`${log} ${own}`).count());
    await p.screenshot({ path: `${SH}/${name}-2-one-picked-390.png` });
    await p.locator(chips).nth(4).tap();                                                          // q2 -> ב : complete, sends
    await p.waitForSelector(`${log} ${own}`); const txt = await p.locator(`${log} ${own}`).first().innerText(); console.log(name, 'owner line:', JSON.stringify(txt.replace(/\n/g, ' | ')));
    console.log(name, 'chips disabled after send:', await p.$$eval(chips, e => e.every(x => x.disabled)), 'on:', await p.$$eval(chips + '.on', e => e.map(x => x.textContent)));
    console.log(name, 'hidden block leaked:', /<!--/.test(await p.locator(log).innerText()));
    await p.screenshot({ path: `${SH}/${name}-3-answered-390.png` });
  }
  console.log('page errors:', errs.length, errs.slice(0, 2)); await b.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
