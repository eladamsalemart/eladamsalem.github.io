// Personal Woodpecker: missed puzzles form a set; each cycle replays them in order, timed, without moving the rating.
const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch(); const pg = await (await b.newContext({ ...devices['iPhone 14'] })).newPage();
  const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  const URL = process.env.APP_URL || 'http://localhost:8765/chess-coach/';
  await pg.goto(URL); await pg.evaluate(()=>localStorage.clear()); await pg.reload(); await pg.waitForTimeout(1000);
  const ids = await pg.evaluate(async () => (await (await fetch('js/puzzles.json')).json()).slice(0, 5).map(p => p[0]));
  await pg.evaluate(ids => { const S = window.__coach.S; S.puz = { r: 900, n: 10, ok: 5, th: {}, done: {}, day: '', streak: 0, today: 0, miss: ids }; localStorage.setItem('chessCoach.v2', JSON.stringify(S)); }, ids);
  await pg.reload(); await pg.waitForTimeout(1200);
  console.log('INVITE:', (await pg.locator('.pzinv').first().innerText()).replace(/\n/g,' / '));
  async function tap(sq){ await pg.evaluate(()=>window.scrollTo(0,0)); const box=await pg.locator('#board').boundingBox(); const fl=await pg.evaluate(()=>window.__coach.drill.items[window.__coach.drill.k].you===1); let f='abcdefgh'.indexOf(sq[0]), r=+sq[1]-1; if(fl){f=7-f;r=7-r;} await pg.mouse.click(box.x+(f+.5)*box.width/8, box.y+(7-r+.5)*box.height/8); }
  const D = () => pg.evaluate(()=>{ const d=window.__coach.drill; if(!d) return null; const it=d.items[d.k]; return {k:d.k, n:d.items.length, step:d.step, state:d.state, line:it.line, label:d.label}; });
  for (let cyc = 1; cyc <= 2; cyc++) {
    await pg.locator('.pzinv [data-act="wp"]').first().click(); await pg.waitForTimeout(600);
    let d = await D(); console.log('cycle', cyc, 'label', d.label, 'n', d.n);
    for (let k = 0; k < d.n; k++) {
      d = await D(); let guard = 0;
      while (d && d.state === 'ask' && guard++ < 8) { const u = d.line[d.step]; await tap(u.slice(0,2)); await tap(u.slice(2,4)); if (await pg.locator('.promo [data-t="5"]:visible').count()) await pg.locator('.promo [data-t="5"]:visible').click(); await pg.waitForTimeout(900); d = await D(); }
      if (k === 0 && cyc === 1) { console.log('CARD:', (await pg.locator('.card.puz').innerText()).replace(/\n/g,' / ').slice(0,200)); await pg.screenshot({path:'wp_card.png'}); }
      await pg.locator('[data-act="dnext"]').click(); await pg.waitForTimeout(300);
    }
    console.log('toast', await pg.locator('#toast').innerText(), '| state', await pg.evaluate(()=>JSON.stringify({r:window.__coach.S.puz.r, wp:window.__coach.S.puz.wp, done:window.__coach.S.puz.wpDone})));
  }
  console.log('INVITE2:', (await pg.locator('.pzinv').first().innerText()).replace(/\n/g,' / '));
  await pg.screenshot({path:'wp_inv.png'});
  console.log('ERRORS', errs); await b.close();
})();
