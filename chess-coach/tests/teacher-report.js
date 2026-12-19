const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 14'] }); const pg = await ctx.newPage();
  const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  pg.on('dialog', d => d.accept());
  await pg.goto('' + (process.env.APP_URL || 'http://localhost:8765/chess-coach/') + ''); await pg.evaluate(()=>localStorage.clear()); await pg.reload(); await pg.waitForTimeout(1500);
  await pg.evaluate(()=>{ window.__coach.S.settings.pause=false; if (window.__coach.G.you===1) window.__coach.newGame('w'); });
  async function tap(sq){ await pg.evaluate(()=>window.scrollTo(0,0)); const box=await pg.locator('#board').boundingBox(); const f='abcdefgh'.indexOf(sq[0]), r=+sq[1]-1; await pg.mouse.click(box.x+(f+.5)*box.width/8, box.y+(7-r+.5)*box.height/8); }
  async function st(){ for(let i=0;i<200;i++){ if (await pg.locator('#coachTop [data-act="chkgo"]:visible').count()) await pg.locator('#coachTop [data-act="chkgo"]').click(); const s=await pg.evaluate(()=>{const C=window.__coach,G=C.G; if(G.result) return 'end'; const p=C.posAt(); return (p.side===G.you && C.turn && C.turn.ready && !document.querySelector('.thinking'))?'ok':'';}); if(s) return s; await pg.waitForTimeout(150);} return 'timeout'; }
  let s = await st();
  for (let k=0;k<16 && s==='ok';k++){ const mv = await pg.evaluate((k)=>{ const C=window.__coach, p=C.posAt(), ms=p.legalMoves(); if (k%3!==2 && C.turn.ideas.cands.length) return C.turn.ideas.cands[0].uci; return p.uci(ms[Math.floor(Math.random()*ms.length)]); }, k); await tap(mv.slice(0,2)); await tap(mv.slice(2,4)); s=await st(); }
  if (s==='ok') { await pg.locator('[data-act="resign"]').first().click(); await pg.waitForTimeout(800); }
  console.log('END BUBBLE:', (await pg.locator('#coachTop').innerText()).replace(/\n/g,' / '));
  await pg.locator('#coachTop [data-act="report"]').click(); await pg.waitForTimeout(500);
  console.log('REPORT:', (await pg.locator('#sheetBody').innerText()).replace(/\n+/g,' / ').slice(0,1800));
  console.log('boards', await pg.locator('#sheetBody .mini.rep').count(), 'arrows', await pg.locator('#sheetBody .mini.rep polygon').count());
  await pg.screenshot({path:'rep_top.png'});
  await pg.evaluate(()=>{ const b=document.getElementById('sheetBody'); b.scrollTop = 520; }); await pg.waitForTimeout(200); await pg.screenshot({path:'rep_mid.png'});
  const goal = pg.locator('#sheetBody [data-rp^="goal:"]'); if (await goal.count()) { await goal.click(); await pg.waitForTimeout(200); console.log('goal ->', await goal.innerText(), await pg.evaluate(()=>JSON.stringify(window.__coach.S.nextFocus))); }
  const show = pg.locator('#sheetBody [data-rp^="show:"]').first(); if (await show.count()) { await show.click(); await pg.waitForTimeout(500); console.log('SHOW ->', (await pg.locator('#coachTop').innerText()).replace(/\n/g,' / ').slice(0,200), '| sheet hidden', await pg.evaluate(()=>document.getElementById('sheet').classList.contains('hidden'))); }
  // new game picks the goal
  await pg.evaluate(()=>window.__coach.newGame('w')); await pg.waitForTimeout(800);
  console.log('NEW GAME GOALS:', await pg.evaluate(()=>JSON.stringify(window.__coach.G.goals.map(g=>g.title))));
  console.log('ERRORS', errs); await b.close();
})();
