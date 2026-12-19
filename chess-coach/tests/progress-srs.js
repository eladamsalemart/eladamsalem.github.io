const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 14'] }); const pg = await ctx.newPage();
  const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  await pg.goto('' + (process.env.APP_URL || 'http://localhost:8765/chess-coach/') + '');
  await pg.evaluate(()=>{
    const games=[]; let r=950; const areas=['safety','threats','tactics','opening','king','plan'];
    for(let i=0;i<14;i++){ const d=Math.round(Math.random()*30-10); r+=d; const e=[1,2,1]; const mist=Math.max(0,6-Math.floor(i/3)+(i%2));
      games.push({id:'g'+i,d:Date.now()-(14-i)*864e5,r:d>0?'win':'loss',reason:'מט',you:i%2,bot:1000,delta:d,rating:r,acc:60+i*2+(i%3),n:60,op:null,tb:0,hints:0,areas:[areas[i%3],areas[3+(i%2)]],
        x:{you:i%2,r:d>0?'win':'loss',op:null,f:null,first:'e4',reply:'e5',n:30,ph:{open:[10,800,1],mid:[15,1100,mist-1>0?mist-1:0],end:[5,400,mist>0?1:0]},thr:[2,1],tac:[1,1],hints:0,bad:{},good:{},missedMotifs:{},bookLeft:4,firstErr:12}}); }
    const fen='rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
    const mk=(id,box,at)=>({id,gid:'g3',fen,you:0,last:'d8h4',played:'d3',playedUci:'d2d3',mv:'3.d3',ok:[{uci:'f3h4',san:'Nxh4',t:'לוקחים את המלכה',cp:900}],best:900,why:'המלכה עמדה בלי הגנה',c:'hanging-pieces',cls:'blunder',solved:0,box,at});
    const drills=[mk('a',0,Date.now()-1000), mk('b',2,Date.now()-5000), {id:'old',gid:'g2',fen,you:0,last:null,played:'d3',playedUci:'d2d3',mv:'3.d3',ok:[{uci:'f3h4',san:'Nxh4',t:'',cp:900}],best:900,why:'',c:'',cls:'mistake',solved:1,due:3}, mk('c',3,Date.now()+3*864e5)];
    const hist=[]; for(let i=0;i<10;i++){ const t=new Date(Date.now()-(10-i)*864e5); hist.push([t.getFullYear()+'-'+(t.getMonth()+1)+'-'+t.getDate(), 820+i*12+(i%3)*9]); }
    localStorage.setItem('chessCoach.v2', JSON.stringify({rating:r,games,drills,settings:{autoHints:false,sound:false,offset:0,coords:true,noteDepth:2},read:{},issues:{},game:null,calibrated:true,puz:{r:hist[9][1],n:30,ok:20,th:{},done:{},day:'',streak:0,today:0,hist},srs:{n:6,ok:4,learned:2}}));
  });
  await pg.reload(); await pg.waitForTimeout(1500);
  console.log('MOREROW:', (await pg.locator('.morerow').first().innerText()).replace(/\n/g,' '));
  await pg.locator('#ratingBtn').click(); await pg.waitForTimeout(500);
  console.log('STATS:', (await pg.locator('#sheetBody').innerText()).replace(/\n+/g,' / ').slice(0,1500));
  console.log('charts', await pg.locator('#sheetBody .trend svg').count());
  await pg.screenshot({path:'st_top.png'});
  // tap a point in the accuracy chart
  const r = pg.locator('[data-trend="acc"] .th').nth(3); await r.dispatchEvent('pointerdown'); await pg.waitForTimeout(100);
  console.log('READOUT:', await pg.locator('[data-trend="acc"] .trd').innerText());
  await pg.evaluate(()=>{ document.getElementById('sheetBody').scrollTop=420; }); await pg.waitForTimeout(150); await pg.screenshot({path:'st_mid.png'});
  await pg.evaluate(()=>{ document.getElementById('sheetBody').scrollTop=2000; }); await pg.waitForTimeout(150); await pg.screenshot({path:'st_bot.png'});
  // start review
  await pg.locator('#sheetBody [data-act="drill-warm"]').click(); await pg.waitForTimeout(600);
  console.log('DRILL items', await pg.evaluate(()=>document.querySelector('.card.drill .who')?.innerText));
  const box=await pg.locator('#board').boundingBox(); const tap=async sq=>{const f='abcdefgh'.indexOf(sq[0]), rr=+sq[1]-1; await pg.mouse.click(box.x+(f+.5)*box.width/8, box.y+(7-rr+.5)*box.height/8);};
  await tap('f3'); await tap('h4'); await pg.waitForTimeout(500);
  console.log('AFTER RIGHT:', (await pg.locator('.card.drill').first().innerText()).replace(/\n+/g,' / ').slice(0,300));
  await pg.screenshot({path:'st_drill.png'});
  console.log('DECK', await pg.evaluate(()=>JSON.stringify(window.__coach.S.drills.map(d=>[d.id,d.box,Math.round((d.at-Date.now())/864e5*10)/10])), ), await pg.evaluate(()=>JSON.stringify(window.__coach.S.srs)));
  console.log('ERRORS', errs); await b.close();
})();
