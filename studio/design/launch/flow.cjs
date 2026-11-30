// signs in with the emailed code (CODE), then runs STEP in the saved profile
const { chromium, devices } = require('playwright');
const B = 'http://localhost:8088/studio/app/', OUT = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext(process.env.PROFILE, { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = ctx.pages()[0] || await ctx.newPage();
  p.on('console', m => { if (/note picture|upload|rror/.test(m.text())) console.log('console:', m.text().slice(0, 220)); });
  await p.goto(B + '#/welcome'); await p.waitForTimeout(2000);
  if (process.env.CODE) {
    const r = await p.evaluate(async code => { const a = await import('./auth.js'); const c = await a.client(); const { data, error } = await c.auth.verifyOtp({ email: 'ooopenstudio@gmail.com', token: code, type: 'email' }); return error ? error.message : data.user.id; }, process.env.CODE);
    console.log('verify:', r);
  }
  const step = require(process.env.STEP);
  await step(p, B, OUT);
  await ctx.close();
})().catch(e => { console.error(e.message); process.exit(1); });
