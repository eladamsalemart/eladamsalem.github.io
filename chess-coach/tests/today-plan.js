// Today's training: the checklist on the game's opening card, its buttons, and the training summary on the progress screen.
const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch(); const pg = await (await b.newContext({ ...devices['iPhone 14'] })).newPage();
  const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  await pg.goto(process.env.APP_URL || 'http://localhost:8765/chess-coach/'); await pg.evaluate(()=>localStorage.clear()); await pg.reload(); await pg.waitForTimeout(800);
  await pg.evaluate(()=>{
    const fen='rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
    const games=[0,1,2].map(i=>({id:'g'+i,d:Date.now()-(3-i)*864e5,r:'win',reason:'מט',you:0,bot:1000,delta:10,rating:1010+i*10,acc:70,n:40,op:'משחק פתוח',tb:0,hints:0}));
    const drills=[{id:'a',gid:'g1',fen,you:0,last:'d8h4',played:'d3',playedUci:'d2d3',mv:'3.d3',ok:[{uci:'f3h4',san:'Nxh4',t:'',cp:900}],best:900,why:'',c:'',cls:'blunder',solved:0,box:0,at:Date.now()-1000}];
    localStorage.setItem('chessCoach.v2', JSON.stringify({rating:1030,games,drills,settings:{autoHints:false,sound:false,offset:0,coords:true,noteDepth:2},read:{},issues:{},game:null,calibrated:true,egs:{kq:{tries:1,ok:1,best:12,last:Date.now()-864e5}}}));
  });
  await pg.reload(); await pg.waitForTimeout(1500);
  const plan = async () => (await pg.locator('#coach .plan').first().innerText()).replace(/\n/g,' / ');
  console.log('PLAN:', await plan());
  console.log('bubble chip', await pg.locator('#coachTop [data-act="plansheet"]').innerText().catch(()=>'none'));
  await pg.locator('#coachTop [data-act="plansheet"]').click(); await pg.waitForTimeout(300);
  console.log('SHEET:', (await pg.locator('#sheetBody .plan').innerText()).replace(/\n/g,' / ').slice(0,120));
  await pg.screenshot({path:'plan.png'});
  // do the review from the plan
  await pg.locator('#sheetBody .plan [data-act="drill-warm"]').click(); await pg.waitForTimeout(500);
  console.log('sheet closed', await pg.evaluate(()=>document.getElementById('sheet').classList.contains('hidden')), 'drill', await pg.evaluate(()=>!!window.__coach.drill));
  const box=await pg.locator('#board').boundingBox(); const tap=async sq=>{const f='abcdefgh'.indexOf(sq[0]), r=+sq[1]-1; await pg.mouse.click(box.x+(f+.5)*box.width/8, box.y+(7-r+.5)*box.height/8);};
  await tap('f3'); await tap('h4'); await pg.waitForTimeout(400);
  await pg.locator('[data-act="dnext"]').click(); await pg.waitForTimeout(600);
  console.log('PLAN after review:', await plan());
  // the progress screen shows the training summary
  await pg.locator('#ratingBtn').click(); await pg.waitForTimeout(400);
  const t = (await pg.locator('#sheetBody').innerText()).replace(/\n+/g,' / ');
  console.log('SUMMARY:', t.slice(t.indexOf('📚 התרגולים'), t.indexOf('📚 התרגולים') + 200));
  console.log('ERRORS', errs); await b.close();
})();
