const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 14'] }); const pg = await ctx.newPage();
  const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  await pg.goto('' + (process.env.APP_URL || 'http://localhost:8765/chess-coach/') + ''); await pg.evaluate(()=>localStorage.clear()); await pg.reload(); await pg.waitForTimeout(1500);
  await pg.evaluate(()=>{ window.__coach.S.settings.pause=false; if (window.__coach.G.you===1) window.__coach.newGame('w'); });
  async function tap(sq){ await pg.evaluate(()=>window.scrollTo(0,0)); const box=await pg.locator('#board').boundingBox(); const f='abcdefgh'.indexOf(sq[0]), r=+sq[1]-1; await pg.mouse.click(box.x+(f+.5)*box.width/8, box.y+(7-r+.5)*box.height/8); }
  async function st(){ for(let i=0;i<200;i++){ if (await pg.locator('#coachTop [data-act="chkgo"]:visible').count()) await pg.locator('#coachTop [data-act="chkgo"]').click(); const s=await pg.evaluate(()=>{const C=window.__coach,G=C.G; if(G.result) return 'end'; const p=C.posAt(); return (p.side===G.you && C.turn && C.turn.ready && !document.querySelector('.thinking'))?'ok':'';}); if(s) return s; await pg.waitForTimeout(150);} return 'timeout'; }
  await st();
  const fit = async (tag) => console.log(tag, JSON.stringify(await pg.evaluate(()=>{ const r=id=>document.getElementById(id).getBoundingClientRect(); const cin=document.querySelector('#coachTop .cin'); return {vh:innerHeight, slot:[Math.round(r('coachTop').top),Math.round(r('coachTop').bottom)], cin: cin?[Math.round(cin.getBoundingClientRect().top), Math.round(cin.getBoundingClientRect().bottom)]:null, board:[Math.round(r('board').top),Math.round(r('board').bottom)], ctrlBottom:Math.round(r('ctrl').bottom), exp: !document.querySelector('#coachTop .cexp').hidden}; })));
  await fit('start');
  for (let k=0;k<6;k++){ const mv = await pg.evaluate(()=>window.__coach.turn.ideas.cands[0].uci); await tap(mv.slice(0,2)); await tap(mv.slice(2,4)); await st(); }
  await fit('after 6');
  await pg.screenshot({path:'pl_live.png'});
  await pg.locator('#coachTop [data-act="plan"]').first().click();
  for (let i=0;i<60;i++){ if (await pg.evaluate(()=>!document.querySelector('#coachTop .thinking'))) break; await pg.waitForTimeout(200); }
  console.log('PLAN:', (await pg.locator('#coachTop').innerText()).replace(/\n/g,' / ').slice(0,700), '| arrows', await pg.evaluate(()=>document.querySelectorAll('#board svg polygon').length));
  await fit('plan');
  await pg.screenshot({path:'pl_tree.png'});
  await pg.locator('#coachTop .cexp').click(); await pg.waitForTimeout(200); await fit('expanded'); await pg.screenshot({path:'pl_big.png'});
  await pg.locator('#coachTop .cexp').click(); await pg.waitForTimeout(200);
  await pg.locator('#coachTop [data-act="labgo:b"]').click(); await pg.waitForTimeout(2500);
  console.log('MAP b:', (await pg.locator('#coachTop').innerText()).replace(/\n/g,' / ').slice(0,600), '| arrows', await pg.evaluate(()=>document.querySelectorAll('#board svg polygon').length), 'step', await pg.evaluate(()=>document.querySelector('#coachTop .lnav .muted').textContent));
  await pg.screenshot({path:'pl_map.png'});
  await pg.locator('#coachTop .lchips .lc').nth(2).click(); await pg.waitForTimeout(400);
  console.log('STEP3:', (await pg.locator('#coachTop .tt.step').innerText()).replace(/\n/g,' / '), '| arrows', await pg.evaluate(()=>document.querySelectorAll('#board svg polygon').length));
  await pg.screenshot({path:'pl_branch.png'});
  await pg.waitForTimeout(3000); console.log('still step 3 (no autoplay):', await pg.evaluate(()=>document.querySelector('#coachTop .lnav .muted').textContent));
  await pg.locator('#coachTop .lchips .lc').last().click(); await pg.waitForTimeout(300);
  console.log('END:', (await pg.locator('#coachTop .sumbox').innerText()).replace(/\n/g,' / '));
  await pg.locator('#coachTop [data-act="labmode:free"]').click(); await pg.waitForTimeout(200);
  console.log('FREE:', (await pg.locator('#coachTop').innerText()).replace(/\n/g,' / ').slice(0,300));
  const mv = await pg.evaluate(()=>{const p=window.__coach.curPos ? window.__coach.curPos() : null; return null;});
  const lesson = pg.locator('#coachTop [data-act="labstep:0"], #coachTop [data-act="labx"]');
  await pg.locator('#coachTop [data-act="labx"]').click(); await pg.waitForTimeout(300);
  console.log('back in game, lab null:', await pg.evaluate(()=>!window.__coach.lab), 'moves', await pg.evaluate(()=>window.__coach.G.moves.length));
  await pg.locator('#coachTop [data-act="plan"]').first().click(); for (let i=0;i<60;i++){ if (await pg.evaluate(()=>!document.querySelector('#coachTop .thinking'))) break; await pg.waitForTimeout(200); }
  const l = pg.locator('#coachTop [data-l]'); console.log('lesson chips', await l.count()); if (await l.count()) { await l.first().click(); await pg.waitForTimeout(400); console.log('sheet:', (await pg.locator('#sheet:not(.hidden) h2').innerText().catch(()=>'none'))); }
  console.log('ERRORS', errs); await b.close();
})();
