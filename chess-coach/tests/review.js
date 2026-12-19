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
  for (let k=0;k<12 && s==='ok';k++){ const mv = await pg.evaluate((k)=>{ const C=window.__coach, p=C.posAt(), ms=p.legalMoves(); if (k%3!==2 && C.turn.ideas.cands.length) return C.turn.ideas.cands[0].uci; return p.uci(ms[Math.floor(Math.random()*ms.length)]); }, k); await tap(mv.slice(0,2)); await tap(mv.slice(2,4)); s=await st(); }
  if (s==='ok') { await pg.locator('[data-act="resign"]').first().click(); await pg.waitForTimeout(800); }
  console.log('result', await pg.evaluate(()=>JSON.stringify(window.__coach.G.result && window.__coach.G.result.result)));
  console.log('END BUBBLE:', (await pg.locator('#coachTop').innerText()).replace(/\n/g,' / '));
  await pg.screenshot({path:'rv_end.png'});
  await pg.locator('#coachTop [data-act="review"]').click(); await pg.waitForTimeout(400);
  console.log('SUMMARY:', (await pg.locator('#coachTop').innerText()).replace(/\n/g,' / '));
  await pg.screenshot({path:'rv_sum.png'});
  await pg.locator('#navLast').click(); await pg.waitForTimeout(600);
  console.log('PAUSED AT:', (await pg.locator('#coachTop').innerText()).replace(/\n/g,' / '), '| arrows', await pg.evaluate(()=>document.querySelectorAll('#board svg polygon').length));
  await pg.screenshot({path:'rv_bad.png'});
  const lab = pg.locator('#coachTop [data-act^="lab:"]');
  if (await lab.count()) { await lab.click(); for (let i=0;i<60;i++){ if (await pg.evaluate(()=>!document.querySelector('#coachTop .thinking'))) break; await pg.waitForTimeout(200);} console.log('LAB hdr:', (await pg.locator('#coachTop .th').first().innerText()).replace(/\n/g,' / ')); await pg.locator('#coachTop [data-act="labx"]').click(); await pg.waitForTimeout(300); console.log('back:', (await pg.locator('#coachTop .th').first().innerText()).replace(/\n/g,' / ')); }
  await pg.locator('#navPrev').click(); await pg.waitForTimeout(300); console.log('navPrev ->', (await pg.locator('#coachTop .th').first().innerText()).replace(/\n/g,' / '));
  await pg.locator('#navNext').click(); await pg.waitForTimeout(300);
  await pg.locator('#navNext').click(); await pg.waitForTimeout(300);
  console.log('GOOD/BOT:', (await pg.locator('#coachTop').innerText()).replace(/\n/g,' / ').slice(0,300));
  await pg.screenshot({path:'rv_mv.png'});
  const box = await pg.locator('#rvBar .rvg').boundingBox(); await pg.mouse.click(box.x+box.width*0.3, box.y+box.height*0.5); await pg.waitForTimeout(300);
  console.log('graph tap ->', await pg.evaluate(()=>document.querySelector('#coachTop .th').innerText.replace(/\n/g,' ')));
  const txt = await pg.locator('#coachTop').innerText(); console.log('coords leaked?', /\b[a-h][1-8]\b/.test(txt), (txt.match(/\b[a-h][1-8]\b/g)||[]).slice(0,5));
  await pg.locator('#coachTop [data-act="rvx"]').click(); await pg.waitForTimeout(300);
  console.log('after exit:', (await pg.locator('#coachTop').innerText()).replace(/\n/g,' / ').slice(0,120));
  console.log('ERRORS', errs); await b.close();
})();
