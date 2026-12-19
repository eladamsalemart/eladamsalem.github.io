const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch(); const pg = await (await b.newContext({ ...devices['iPhone 14'] })).newPage();
  const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  await pg.goto('' + (process.env.APP_URL || 'http://localhost:8765/chess-coach/') + ''); await pg.evaluate(()=>localStorage.clear()); await pg.reload(); await pg.waitForTimeout(1200);
  const rating0 = await pg.evaluate(()=>window.__coach.S.rating), games0 = await pg.evaluate(()=>window.__coach.S.games.length);
  await pg.locator('.morerow [data-act="egmenu"]').first().click(); await pg.waitForTimeout(300);
  console.log('MENU:', (await pg.locator('#sheetBody').innerText()).replace(/\n+/g,' / ').slice(0,700));
  await pg.screenshot({path:'eg_menu.png'});
  async function tap(sq){ await pg.evaluate(()=>window.scrollTo(0,0)); const box=await pg.locator('#board').boundingBox(); const fl=await pg.evaluate(()=>window.__coach.G.you===1); let f='abcdefgh'.indexOf(sq[0]), r=+sq[1]-1; if(fl){f=7-f;r=7-r;} await pg.mouse.click(box.x+(f+.5)*box.width/8, box.y+(7-r+.5)*box.height/8); }
  async function st(){ for(let i=0;i<200;i++){ if (await pg.locator('.promo [data-t="5"]:visible').count()) await pg.locator('.promo [data-t="5"]:visible').click(); if (await pg.locator('#coachTop [data-act="cont"]:visible').count()) await pg.locator('#coachTop [data-act="cont"]:visible').first().click(); const s=await pg.evaluate(()=>{const C=window.__coach,G=C.G; if(G.result) return 'end'; const p=C.posAt(); return (p.side===G.you && C.turn && C.turn.ready && !document.querySelector('.thinking'))?'ok':'';}); if(s) return s; await pg.waitForTimeout(150);} return 'timeout'; }
  async function play(id, pick, n){
    await pg.evaluate(id=>window.__coach.startEg(id), id); await pg.waitForTimeout(400);
    let s = await st(); let k=0;
    if (id==='sq') { console.log('INTRO:', (await pg.locator('#coachTop').innerText()).replace(/\n+/g,' / ')); await pg.screenshot({path:'eg_intro.png'}); }
    while (s==='ok' && k<n) { const mv = await pg.evaluate(async (pick)=>{ const C=window.__coach, p=C.posAt(); if (pick) return pick; const r=await C.askFen(p.fen(),{maxDepth:12,timeMs:700,multiPV:1}); return r.lines[0].uci; }, pick && pick[k]); await tap(mv.slice(0,2)); await tap(mv.slice(2,4)); k++; s = await st(); }
    const R = await pg.evaluate(()=>JSON.stringify(window.__coach.G.result)); console.log(id, 'moves', k, 'state', s, 'RESULT', R);
    return s;
  }
  await play('sq', ['h4h5','h5h6','h6h7','h7h8'], 4);
  console.log('END BUBBLE:', (await pg.locator('#coachTop').innerText()).replace(/\n+/g,' / '));
  console.log('END CARD:', (await pg.locator('#coach').innerText()).replace(/\n+/g,' / ').slice(0,300));
  await pg.screenshot({path:'eg_win.png'});
  // a failing one: hold with a wrong king move
  await play('hold', ['e1f1'], 1); await pg.waitForTimeout(500);
  let s = await st(); for (let i=0;i<6 && s==='ok';i++){ const mv = await pg.evaluate(()=>{const p=window.__coach.posAt(); return p.uci(p.legalMoves()[0]);}); await tap(mv.slice(0,2)); await tap(mv.slice(2,4)); s=await st(); }
  console.log('HOLD RESULT', await pg.evaluate(()=>JSON.stringify(window.__coach.G.result)));
  console.log('HOLD BUBBLE:', (await pg.locator('#coachTop').innerText()).replace(/\n+/g,' / '));
  await pg.screenshot({path:'eg_fail.png'});
  // mate with two rooks, engine moves
  await play('rr', null, 12);
  console.log('opening bar', await pg.locator('#openingName').innerText());
  console.log('rating unchanged', rating0 === await pg.evaluate(()=>window.__coach.S.rating), 'games unchanged', games0 === await pg.evaluate(()=>window.__coach.S.games.length), 'egs', await pg.evaluate(()=>JSON.stringify(window.__coach.S.egs)));
  console.log('ERRORS', errs); await b.close();
})();
