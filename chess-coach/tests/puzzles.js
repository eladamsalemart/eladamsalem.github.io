const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 14'] }); const pg = await ctx.newPage();
  const errs=[]; pg.on('pageerror', e => errs.push('pageerror: '+e.message)); pg.on('console', m => { if (m.type()==='error'||m.type()==='warning') errs.push(m.text()); });
  await pg.goto('' + (process.env.APP_URL || 'http://localhost:8765/chess-coach/') + ''); await pg.evaluate(()=>localStorage.clear()); await pg.reload(); await pg.waitForTimeout(1200);
  console.log('INVITE:', (await pg.locator('.pzinv').first().innerText()).replace(/\n/g,' / '));
  async function tap(sq){ await pg.evaluate(()=>window.scrollTo(0,0)); const box=await pg.locator('#board').boundingBox(); const f='abcdefgh'.indexOf(sq[0]), r=+sq[1]-1; const flip=await pg.evaluate(()=>window.__coach.drill.items[window.__coach.drill.k].you===1); const c=flip?7-f:f, row=flip?r:7-r; await pg.mouse.click(box.x+(c+.5)*box.width/8, box.y+(row+.5)*box.height/8); }
  await pg.locator('.pzinv [data-act="puz"]').click(); await pg.waitForTimeout(600);
  const D = () => pg.evaluate(()=>{ const d=window.__coach.drill; if(!d) return null; const it=d.items[d.k]; return {k:d.k, step:d.step, state:d.state, line:it.line, rating:it.rating, main:it.main, you:it.you, fen: it.fen}; });
  console.log('puzzle 1', await D());
  await pg.screenshot({path:'p1a.png'});
  // solve puzzle 1 correctly
  let d = await D();
  while (d.state==='ask') { const u=d.line[d.step]; await tap(u.slice(0,2)); await tap(u.slice(2,4)); await pg.waitForTimeout(1000); d = await D(); }
  console.log('after solve', d.state, (await pg.locator('.card.puz').innerText()).replace(/\n/g,' / ').slice(0,400));
  await pg.screenshot({path:'p1b.png'});
  await pg.locator('[data-act="dnext"]').click(); await pg.waitForTimeout(400);
  // puzzle 2: hint twice, then wrong move twice -> shown
  d = await D(); console.log('puzzle 2', d);
  await pg.locator('[data-act="dhint"]').click(); await pg.waitForTimeout(150); await pg.locator('[data-act="dhint"]').click(); await pg.waitForTimeout(150);
  console.log('hints:', (await pg.locator('.card.puz .alert.hintbox').allInnerTexts()).join(' | '));
  const wrong = await pg.evaluate(()=>{ const d=window.__coach.drill, it=d.items[d.k]; const ms=d.pos.legalMoves().map(m=>d.pos.uci(m)).filter(u=>u!==it.line[0]); return ms.slice(0,2); });
  for (const u of wrong) { await tap(u.slice(0,2)); await tap(u.slice(2,4)); await pg.waitForTimeout(400); }
  await pg.waitForTimeout(5000); d = await D();
  console.log('after fail', d.state, (await pg.locator('.card.puz').innerText()).replace(/\n/g,' / ').slice(0,300));
  // finish set by skipping through show
  for (let i=0;i<3;i++){ await pg.locator('[data-act="dnext"]').click(); await pg.waitForTimeout(300); await pg.locator('[data-act="dshow"]').click(); await pg.waitForTimeout(6000); }
  await pg.locator('[data-act="dnext"]').click(); await pg.waitForTimeout(500);
  console.log('drill after set', await D(), await pg.evaluate(()=>JSON.stringify({r:window.__coach.S.puz.r,n:window.__coach.S.puz.n,ok:window.__coach.S.puz.ok,streak:window.__coach.S.puz.streak,today:window.__coach.S.puz.today,th:window.__coach.S.puz.th})));
  console.log('INVITE2:', (await pg.locator('.pzinv').first().innerText()).replace(/\n/g,' / '));
  console.log('ERRORS', errs); await b.close();
})();
