// Phone e2e (390x844, isMobile): the owner writes on the chat page, lead-wait prints it, lead-say answers, the page shows it in real
// time, the heartbeat shows "הראשי מקשיב", and the Lab shows the same thread. Needs a signed-in profile (tests-signin.cjs) and a local serve on 8197.
const { chromium, devices } = require('playwright'); const { spawn, execFileSync } = require('child_process'); const path = require('path');
const R = path.resolve(__dirname, '..', '..', '..'), SH = path.join(__dirname, 'shots');
const T = 'בדיקת טלפון ' + Date.now() % 100000;
(async () => {
  const ctx = await chromium.launchPersistentContext(process.env.PROFILE, { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, isMobile: true });
  const p = ctx.pages()[0] || await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  let out = ''; const w = spawn('node', ['studio/agent/lead-wait.mjs'], { cwd: R }); w.stdout.on('data', d => out += d);
  await p.goto('http://localhost:8197/studio/desk/chat/'); await p.waitForSelector('#t');
  await p.waitForFunction(() => /מקשיב/.test(document.querySelector('#st').textContent), null, { timeout: 15000 });
  console.log('status:', await p.textContent('#st'));
  await p.fill('#t', T); await p.screenshot({ path: SH + '/chat-typed-390.png' }); await p.click('#f .send');
  await p.waitForSelector(`.m.owner:has-text("${T}")`); console.log('owner row shown');
  for (let i = 0; i < 20 && !out.includes(T); i++) await new Promise(r => setTimeout(r, 1000));
  console.log('lead-wait printed it:', out.includes(T)); console.log(out.trim().split('\n').slice(-1)[0]);
  const box = await p.$eval('#f .send', e => { const r = e.getBoundingClientRect(); return [r.width, r.height]; }); console.log('send button', box);
  execFileSync('node', ['studio/agent/lead-say.mjs', 'work', 'קיבלתי: ' + T], { cwd: R });
  await p.waitForSelector(`.m.lead:has-text("קיבלתי: ${T}")`, { timeout: 8000 }); console.log('lead reply shown in real time');
  await p.screenshot({ path: SH + '/chat-thread-390.png' });
  console.log('status after wake:', await p.textContent('#st'));
  // the Lab: same thread
  await p.goto('http://localhost:8197/studio/desk/dev/#/work'); await p.waitForSelector('#c-lg', { timeout: 15000 });
  await p.waitForFunction(t => document.querySelector('#c-lg').textContent.includes(t), T, { timeout: 12000 }); console.log('Lab shows the thread (owner + lead):', (await p.textContent('#c-lg')).includes('קיבלתי: ' + T));
  console.log('page errors:', errs.length, errs.slice(0, 2));
  w.kill(); await ctx.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
