// "Stop — did you check?": a move that hangs a piece is stopped; rethink keeps the position, "play anyway" plays it.
const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch(); const pg = await (await b.newContext({ ...devices['iPhone 14'] })).newPage();
  const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  await pg.goto(process.env.APP_URL || 'http://localhost:8765/chess-coach/'); await pg.evaluate(()=>localStorage.clear()); await pg.reload(); await pg.waitForTimeout(1200);
  await pg.evaluate(()=>window.__coach.loadFen('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', 0));
  const ready = async () => { for (let i=0;i<100;i++){ if (await pg.evaluate(()=>window.__coach.turn && window.__coach.turn.ready)) return true; await pg.waitForTimeout(150);} return false; };
  async function tap(sq){ await pg.evaluate(()=>window.scrollTo(0,0)); const box=await pg.locator('#board').boundingBox(); const f='abcdefgh'.indexOf(sq[0]), r=+sq[1]-1; await pg.mouse.click(box.x+(f+.5)*box.width/8, box.y+(7-r+.5)*box.height/8); }
  console.log('ready', await ready());
  await tap('f3'); await tap('g5'); await pg.waitForTimeout(300);
  console.log('BUBBLE:', (await pg.locator('#coachTop').innerText()).replace(/\n+/g,' / ').slice(0,400));
  await pg.locator('#coachTop [data-act="chkshow"]').click(); await pg.waitForTimeout(200);
  console.log('SHOWN:', (await pg.locator('#coachTop').innerText()).replace(/\n+/g,' / ').slice(0,400), '| red marks', await pg.locator('#board circle').count());
  await pg.screenshot({path:'chk_sheet.png'});
  await pg.locator('#coachTop [data-act="chkre"]').click(); await pg.waitForTimeout(300);
  console.log('after rethink moves', await pg.evaluate(()=>window.__coach.G.moves.length));
  await pg.screenshot({path:'chk_re.png'});
  await tap('f3'); await tap('g5'); await pg.waitForTimeout(300);
  console.log('asked again', await pg.locator('#coachTop [data-act="chkgo"]:visible').count());
  await pg.locator('#coachTop [data-act="chkgo"]').click(); await pg.waitForTimeout(600);
  console.log('after play anyway moves', await pg.evaluate(()=>window.__coach.G.moves.length), 'checksUsed', await pg.evaluate(()=>window.__coach.G.checksUsed), 'S.chk', await pg.evaluate(()=>JSON.stringify(window.__coach.S.chk)));
  // a safe good move must NOT be stopped
  await pg.evaluate(()=>window.__coach.loadFen('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', 0)); await ready();
  await tap('f1'); await tap('c4'); await pg.waitForTimeout(400);
  console.log('safe move stopped?', await pg.locator('#coachTop [data-act="chkgo"]:visible').count(), 'moves', await pg.evaluate(()=>window.__coach.G.moves.length));
  console.log('ERRORS', errs); await b.close();
})();
