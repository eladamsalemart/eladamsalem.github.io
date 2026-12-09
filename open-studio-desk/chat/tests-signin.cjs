// Signs in to the chat as an admin by emailed code, in a phone-sized persistent profile (PROFILE). The code is read from the file CODEFILE once it exists.
const fs = require('fs'); const { chromium, devices } = require('playwright');
(async () => {
  const ctx = await chromium.launchPersistentContext(process.env.PROFILE, { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, isMobile: true });
  const p = ctx.pages()[0] || await ctx.newPage();
  await p.goto((process.env.BASE || 'http://localhost:8197') + '/studio/desk/chat/'); await p.waitForTimeout(2500);
  if (await p.$('#em')) {
    await p.fill('#em', process.env.EMAIL); await p.click('#g .send'); await p.waitForSelector('#code', { timeout: 15000 }); console.log('code asked');
    for (let i = 0; i < 120 && !fs.existsSync(process.env.CODEFILE); i++) await p.waitForTimeout(1000);
    await p.fill('#code', fs.readFileSync(process.env.CODEFILE, 'utf8').trim()); await p.click('#g .send');
  }
  await p.waitForSelector('#t', { timeout: 15000 }); console.log('signed in'); await ctx.close();
})().catch(e => { console.error(e.message); process.exit(1); });
