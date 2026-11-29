// Do the museum's 3D modules start loading together (modulepreload) on a cold 4G phone? Compares request START
// times, not totals, so a slow network on the day does not hide the answer.
// usage: BASE=<the app's url> node studio/app/tests/preload_timing.cjs
// PASS: every watched module is requested within 1.5 s of three.module.js (in a chain each waits for the one before)
const { chromium } = require('playwright');
const BASE = (process.env.BASE || 'https://eladamsalem.com/open-studio/').replace(/\/?$/, '/');
const WATCH = ['three.module.js', 'Reflector.js', 'KTX2Loader.js', 'BufferGeometryUtils.js', 'props.js'];

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 9e6 / 8, uploadThroughput: 3e6 / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const t0 = Date.now(), start = {};
  p.on('request', r => { const n = r.url().split('?')[0].split('/').pop(); if (WATCH.includes(n) && !(n in start)) start[n] = +((Date.now() - t0) / 1000).toFixed(2); });
  await p.goto(BASE + '?guest&v=' + Date.now() + '#/museum');
  const pre = await p.evaluate(() => document.querySelectorAll('link[rel=modulepreload]').length);
  await p.waitForFunction(w => w.every(n => performance.getEntriesByType('resource').some(e => e.name.split('?')[0].endsWith('/' + n))), WATCH, { timeout: 300000, polling: 250 }).catch(() => {});
  await b.close();
  const t3 = start['three.module.js'] ?? 999, spread = Math.max(...WATCH.map(n => (start[n] ?? 999) - t3));
  console.log(JSON.stringify({ pass: pre > 0 && spread <= 1.5, modulepreload_links: pre, spread_s: +spread.toFixed(2), start_s: start }));
})();
