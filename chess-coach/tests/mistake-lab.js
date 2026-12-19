const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 14'] }); const pg = await ctx.newPage();
  const errs=[]; pg.on('pageerror', e => errs.push('pageerror: '+e.message)); pg.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  await pg.goto('' + (process.env.APP_URL || 'http://localhost:8765/chess-coach/') + ''); await pg.evaluate(()=>localStorage.clear()); await pg.reload(); await pg.waitForTimeout(1000);
  await pg.evaluate(()=>{ window.__coach.newGame('w'); });
  async function tap(sq){ await pg.evaluate(()=>window.scrollTo(0,0)); const box=await pg.locator('#board').boundingBox(); const f='abcdefgh'.indexOf(sq[0]), r=+sq[1]-1; const c=f, row=7-r; await pg.mouse.click(box.x+(c+.5)*box.width/8, box.y+(row+.5)*box.height/8); }
  async function st(){ for(let i=0;i<200;i++){ if (await pg.locator('#coachTop [data-act="chkgo"]:visible').count()) await pg.locator('#coachTop [data-act="chkgo"]').click(); const s=await pg.evaluate(()=>{const C=window.__coach,G=C.G; if(G.result) return 'end'; if (G.pause!=null && document.querySelector('#coachTop .pausebar')) return 'pause'; const p=C.posAt(); return (p.side===G.you && C.turn && C.turn.ready && !document.querySelector('.thinking'))?'ok':'';}); if(s) return s; await pg.waitForTimeout(150);} return 'timeout'; }
  let s = await st();
  console.log('TOP start:', (await pg.locator('#coachTop').innerText()).replace(/\n/g,' / '));
  // play the worst-looking move: pick the legal move the turn analysis ranks lowest among captures/queen moves -> just random until pause
  for (let k=0;k<30 && s==='ok';k++){
    const mv = await pg.evaluate((k)=>{ const C=window.__coach, p=C.posAt(), ms=p.legalMoves().map(m=>p.uci(m)); if (k<2) return C.turn.ideas.cands[0].uci; return ms[Math.floor(Math.random()*ms.length)]; }, k);
    await tap(mv.slice(0,2)); await tap(mv.slice(2,4)); s = await st();
    if (k===1) console.log('TOP after good move:', (await pg.locator('#coachTop').innerText()).replace(/\n/g,' / ').slice(0,300));
  }
  console.log('state', s);
  if (s!=='pause') { console.log('no pause'); await b.close(); return; }
  console.log('TOP pause:', (await pg.locator('#coachTop').innerText()).replace(/\n/g,' / '));
  await pg.screenshot({path:'lab_a.png'});
  await pg.locator('#coachTop [data-act^="lab:"]').click();
  for (let i=0;i<60;i++){ if (await pg.evaluate(()=>!document.querySelector('#coachTop .thinking'))) break; await pg.waitForTimeout(200); }
  console.log('LAB:', (await pg.locator('#coachTop').innerText()).replace(/\n/g,' / ').slice(0,400));
  await pg.evaluate(()=>{ const l=window.__coach.lab; if (l) { l.play=false; l.step=0; } }); await pg.locator('#coachTop [data-act="labprev"]').click({force:true}).catch(()=>{}); await pg.waitForTimeout(200);
  for (let i=0;i<3;i++) { await pg.locator('#coachTop [data-act="labnext"]').click(); await pg.waitForTimeout(150); console.log(' step', i+1, (await pg.locator('#coachTop .tt').first().innerText()).replace(/\n/g,' / ').slice(0,220), '| arrows', await pg.evaluate(()=>document.querySelectorAll('#board svg polygon').length)); }
  await pg.screenshot({path:'lab_b.png'});
  await pg.locator('#navLast').click(); await pg.waitForTimeout(200);
  console.log('ASK:', (await pg.locator('#coachTop .sumbox.ask').innerText()).replace(/\n/g,' / '));
  await pg.screenshot({path:'lab_q.png'});
  await pg.locator('#coachTop [data-act^="labwhy:"]').first().click(); await pg.waitForTimeout(150);
  console.log('VERDICT:', (await pg.locator('#coachTop .verdict').innerText()).replace(/\n/g,' / '), '| why stats', await pg.evaluate(()=>JSON.stringify(window.__coach.S.why)));
  console.log('SUMMARY:', (await pg.locator('#coachTop .sumbox').innerText()).replace(/\n/g,' / '));
  await pg.screenshot({path:'lab_c.png'});
  await pg.locator('#coachTop [data-act="labmode:good"]').click(); await pg.waitForTimeout(150);
  await pg.locator('#coachTop [data-act="labnext"]').click(); await pg.waitForTimeout(150);
  console.log('GOOD step1:', (await pg.locator('#coachTop .tt').first().innerText()).replace(/\n/g,' / ').slice(0,200));
  // free play: move from base
  await pg.locator('#coachTop [data-act="labmode:free"]').click(); await pg.waitForTimeout(200);
  const fm = await pg.evaluate(()=>{ const p=window.__coach.posAt(window.__coach.G.pause); const ms=p.legalMoves(); return p.uci(ms[0]); });
  await tap(fm.slice(0,2)); await tap(fm.slice(2,4));
  for (let i=0;i<40;i++){ const n = await pg.evaluate(()=>document.querySelectorAll('#coachTop .fb p').length); if (n>=2) break; await pg.waitForTimeout(200); }
  await pg.waitForTimeout(300);
  console.log('FREE:', (await pg.locator('#coachTop .fb').innerText()).replace(/\n/g,' / '));
  await pg.screenshot({path:'lab_d.png'});
  await pg.locator('#coachTop [data-act="labreset"]').click(); await pg.waitForTimeout(200);
  console.log('after reset arrows', await pg.evaluate(()=>document.querySelectorAll('#board svg polygon').length), 'opening bar:', await pg.locator('#openingName').innerText());
  const before = await pg.evaluate(()=>window.__coach.G.moves.length);
  await pg.locator('#coachTop [data-act="labfix"]').click(); await pg.waitForTimeout(800);
  console.log('fix: moves', before, '->', await pg.evaluate(()=>window.__coach.G.moves.length), 'pause', await pg.evaluate(()=>window.__coach.G.pause), '| TOP:', (await pg.locator('#coachTop').innerText()).replace(/\n/g,' / ').slice(0,200));
  console.log('ERRORS', errs); await b.close();
})();
