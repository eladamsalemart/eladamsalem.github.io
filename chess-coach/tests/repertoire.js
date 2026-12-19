// Opening repertoire: book lines you play, move by move as your colour; wrong move explained; spaced repetition.
const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch(); const pg = await (await b.newContext({ ...devices['iPhone 14'] })).newPage();
  const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  await pg.goto(process.env.APP_URL || 'http://localhost:8765/chess-coach/'); await pg.evaluate(()=>localStorage.clear()); await pg.reload(); await pg.waitForTimeout(1200);
  await pg.locator('#openingBar').click(); await pg.waitForTimeout(400);
  console.log('GUIDE TOP:', (await pg.locator('#sheetBody .alert.teach').first().innerText()).replace(/\n/g,' / '));
  await pg.locator('#sheetBody [data-act="repall"]').click(); await pg.waitForTimeout(500);
  const D = () => pg.evaluate(()=>{ const d=window.__coach.drill; if(!d) return null; const it=d.items[d.k]; return {k:d.k, n:d.items.length, step:d.step, state:d.state, seq:it.seq, you:it.you, fen:d.pos.fen()}; });
  async function tap(sq){ await pg.evaluate(()=>window.scrollTo(0,0)); const box=await pg.locator('#board').boundingBox(); const fl=await pg.evaluate(()=>window.__coach.drill.items[window.__coach.drill.k].you===1); let f='abcdefgh'.indexOf(sq[0]), r=+sq[1]-1; if(fl){f=7-f;r=7-r;} await pg.mouse.click(box.x+(f+.5)*box.width/8, box.y+(7-r+.5)*box.height/8); }
  const uciOf = (san) => pg.evaluate(san => { const p = window.__coach.drill.pos, m = p.parseSan(san); return m ? p.uci(m) : null; }, san);
  let d = await D(); console.log('lines', d.n, 'first', d.you, d.seq.join(' '));
  for (let k = 0; k < d.n; k++) {
    d = await D(); console.log('line', k, 'you', d.you, d.seq.join(' '), 'start step', d.step);
    if (k === 0) { // a wrong first move, then the right ones
      await tap('a2'); await tap('a3'); await pg.waitForTimeout(300);
      console.log('WRONG:', (await pg.locator('.card.drill .alert').first().innerText()));
      await pg.screenshot({path:'rep_wrong.png'});
    }
    let guard = 0;
    while (d.state === 'ask' && guard++ < 12) { const u = await uciOf(d.seq[d.step]); await tap(u.slice(0,2)); await tap(u.slice(2,4)); await pg.waitForTimeout(700); d = await D(); }
    console.log('  done', d.state, (await pg.locator('.card.drill').first().innerText()).replace(/\n/g,' / ').slice(0,260));
    if (k === 1) await pg.screenshot({path:'rep_done.png'});
    await pg.locator('[data-act="dnext"]').click(); await pg.waitForTimeout(400);
  }
  console.log('toast', await pg.locator('#toast').innerText());
  console.log('REP', await pg.evaluate(()=>JSON.stringify(Object.fromEntries(Object.entries(window.__coach.S.rep).map(([k,v])=>[k.slice(0,20), [v.box, Math.round((v.at-Date.now())/864e5)]])))));
  console.log('ERRORS', errs); await b.close();
})();
