const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 14'] });
  const pg = await ctx.newPage();
  const errs=[]; pg.on('console', m => { if (m.type()==='error'||m.type()==='warning') errs.push(m.type()+': '+m.text()); }); pg.on('pageerror', e => errs.push('pageerror: '+e.message));
  pg.on('dialog', d => d.accept());
  await pg.goto('' + (process.env.APP_URL || 'http://localhost:8765/chess-coach/') + ''); await pg.evaluate(()=>localStorage.clear()); await pg.reload(); await pg.waitForTimeout(1500); await pg.evaluate(()=>{window.__coach.S.settings.pause=false;});
  console.log('header buttons:', await pg.locator('header button').count(), 'sheet hidden:', await pg.locator('#sheet.hidden').count());
  console.log('INTRO1:\n'+await pg.locator('.card.intro').innerText());
  await pg.screenshot({ path: 's3a.png' });
  await pg.locator('[data-r="1200"]').click(); await pg.waitForTimeout(300);
  console.log('after calib rating', await pg.locator('#rYou').innerText(), await pg.locator('#rBot').innerText(), 'calib buttons left', await pg.locator('[data-r]').count());
  async function tap(sq){ await pg.evaluate(()=>window.scrollTo(0,0)); const box=await pg.locator('#board').boundingBox(); const f='abcdefgh'.indexOf(sq[0]), r=+sq[1]-1; const flip=await pg.evaluate(()=>window.__coach.G.you===1 !== !!window.__coach.G.flipped); const c=flip?7-f:f, row=flip?r:7-r; await pg.mouse.click(box.x+(c+.5)*box.width/8, box.y+(row+.5)*box.height/8); }
  async function waitTurn(){ for(let i=0;i<150;i++){ if (await pg.locator('#coachTop [data-act="chkgo"]:visible').count()) await pg.locator('#coachTop [data-act="chkgo"]').click(); const st=await pg.evaluate(()=>{const C=window.__coach,G=C.G; if(G.result) return 'end'; const p=C.posAt(); return (p.side===G.you && C.turn && C.turn.ready && document.querySelector('#coachTop .q[data-lens="hint"]'))?'ok':'';}); if(st) return st; await pg.waitForTimeout(200);} return 'timeout'; }
  for (let g=0; g<4; g++) {
    let st=await waitTurn(), n=0;
    if (g>0) console.log(`INTRO game ${g+1}:\n`+await pg.locator('.card.intro').innerText());
    if (g===2) await pg.screenshot({ path: 's3b.png' });
    while(st==='ok' && n<9){
      const mv = await pg.evaluate(()=>{ const C=window.__coach; const p=C.posAt(); const ms=p.legalMoves(); const cand=C.turn.ideas.cands.map(c=>c.uci); if(cand.length && Math.random()<0.6) return cand[0]; return p.uci(ms[Math.floor(Math.random()*ms.length)]); });
      await tap(mv.slice(0,2)); await tap(mv.slice(2,4)); await pg.waitForTimeout(150);
      if (await pg.locator('.promo button').count()) await pg.locator('.promo button').first().click();
      st=await waitTurn(); n++;
    }
    if (st==='ok') { console.log('resign btn', await pg.locator('[data-act="resign"]').count()); await pg.locator('[data-act="resign"]').click(); await pg.waitForTimeout(600); }
    console.log('game',g+1,'you',await pg.evaluate(()=>window.__coach.G.you),'moves',await pg.evaluate(()=>window.__coach.G.moves.length), 'sheet open:', await pg.locator('#sheet:not(.hidden)').count());
    if (g===3) {
      console.log('END CARD:\n'+await pg.locator('.card.end').innerText());
      await pg.screenshot({ path: 's3c.png' });
      await pg.locator('details.more summary').first().click(); await pg.locator('details.prof summary').click(); await pg.waitForTimeout(200);
      console.log('details open', await pg.locator('details.prof[open]').count());
      await pg.locator('[data-act="review"]').first().click(); await pg.waitForTimeout(300);
      console.log('reviewing', await pg.evaluate(()=>document.body.classList.contains('reviewing')));
      await pg.evaluate(()=>window.__coach.newGame && 0); await pg.waitForTimeout(100);
      console.log('details still open', await pg.locator('details.prof[open]').count());
      await pg.screenshot({ path: 's3d.png', fullPage: false });
    }
    if (await pg.locator('[data-act="new"]:visible').count()) await pg.locator('[data-act="new"]:visible').first().click(); else await pg.evaluate(()=>window.__coach.newGame('w')); await pg.waitForTimeout(400);
  }
  // opening bar sheet and lesson chip still work
  await pg.evaluate(()=>window.scrollTo(0,0)); await pg.locator('#openingBar').click(); await pg.waitForTimeout(300); console.log('opening sheet open:', await pg.locator('#sheet:not(.hidden)').count(), await pg.locator('#sheetTitle').innerText()); await pg.locator('#sheetClose').click();
  console.log('ERRORS', errs);
  await b.close();
})();
