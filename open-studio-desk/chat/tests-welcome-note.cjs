// The notes bubble on the sign-up steps (9.12): as an iPhone 390x844, on every welcome step the bubble is visible and its 44x44 box
// overlaps no button/link/input (measured), and a note sent with NO account is accepted (anon insert) with its screenshot.
// Needs a local serve on 8197 of the repo root. Prints the marker of the note it sent (BODY=...): the runner checks the row in the
// database and deletes it (tests-files.cjs does the same cleanup as an admin).
const { chromium, devices } = require('playwright'); const path = require('path'), fs = require('fs');
const SH = path.join(__dirname, 'shots', 'welcome'); fs.mkdirSync(SH, { recursive: true });
const ok = (n, v) => { console.log((v ? 'PASS ' : 'FAIL ') + n); if (!v) process.exitCode = 1; };
const MARK = 'בדיקת פתק אנונימי ' + Date.now() % 100000;
const BASE = 'http://localhost:8211/studio/app/';
const probe = () => {
  const b = document.querySelector('.fb-btn'); if (!b || b.hidden) return { shown: false };
  const r = b.getBoundingClientRect(), vis = e => e.checkVisibility && e.checkVisibility() && e.getBoundingClientRect().width > 0;
  const hit = [...document.querySelectorAll('a[href],button,input,select,textarea,[role=button],[tabindex]:not([tabindex="-1"])')].filter(e => e !== b && !e.closest('.fb-wrap') && vis(e))
    .filter(e => { const q = e.getBoundingClientRect(); return r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top; }).map(e => (e.className || e.tagName) + ':' + (e.textContent || '').trim().slice(0, 20));
  const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { shown: true, w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.left), y: Math.round(r.top), hit, reachable: !!top && (top === b || b.contains(top)) };
};
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  // 1) no account at all: the first step
  await p.goto(BASE + '#/welcome'); await p.waitForSelector('.wl'); await p.waitForTimeout(1500);
  let m = await p.evaluate(probe); console.log('welcome', JSON.stringify(m));
  ok('#/welcome (no account): bubble visible, 44x44, overlaps nothing, reachable', m.shown && m.w >= 44 && m.h >= 44 && !m.hit.length && m.reachable);
  await p.screenshot({ path: SH + '/welcome-390.png' });
  // 2) with an account: details, role, intro, guide
  await p.evaluate(() => localStorage.setItem('os-user', JSON.stringify({ id: '00000000-0000-4000-8000-000000000001', email: 'x@example.com', name: 'Test Person', details: false, intro: false, role: '' })));
  for (const [name, hash, sel] of [['details', '#/welcome/details', '#wl-first'], ['role', '#/welcome/role', '.wl'], ['intro', '#/welcome/intro', '[data-intro]'], ['guide (artist promise)', '#/welcome/artist', '.wl'], ['guide (art lover)', '#/welcome/tour', '.wl-guide']]) {
    await p.evaluate(h => { location.hash = h; }, hash); await p.waitForTimeout(2600);
    if (!(await p.evaluate(h => location.hash === h, hash))) { console.log('SKIP ' + name + ' (the page moved to ' + await p.evaluate(() => location.hash) + ' without a real session)'); continue; }
    m = await p.evaluate(probe); console.log(name, JSON.stringify(m));
    ok(`${hash}: bubble visible, 44x44, overlaps no control, reachable`, m.shown && m.w >= 44 && m.h >= 44 && !m.hit.length && m.reachable);
    await p.screenshot({ path: SH + '/' + hash.split('/').pop() + '-390.png' });
  }
  // 3) send a note with no account
  await p.evaluate(() => { localStorage.removeItem('os-user'); location.hash = '#/welcome'; }); await p.waitForTimeout(1500);
  await p.tap('.fb-btn'); await p.waitForSelector('.fb-sheet'); await p.tap('[data-kind=improve]'); await p.fill('#fbBody', MARK);
  const sheetShot = SH + '/sheet-390.png'; await p.screenshot({ path: sheetShot });
  const resp = p.waitForResponse(r => /rest\/v1\/feedback/.test(r.url()) && r.request().method() === 'POST', { timeout: 20000 });
  const up = p.waitForResponse(r => /storage\/v1\/object\/feedback\/anon\//.test(r.url()), { timeout: 20000 }).catch(() => null);
  await p.tap('.fb-send'); const r = await resp, u = await up;
  ok('anonymous note row accepted: ' + r.status(), r.status() === 201); ok('its screenshot uploaded under feedback/anon/<device>/: ' + (u && u.status()), !!u && u.status() === 200);
  await p.waitForSelector('.fb-ok', { timeout: 8000 }); ok('visitor sees "Thank you"', /Thank you/.test(await p.textContent('.fb-ok')));
  // the anon role can never read notes back
  const read = await p.evaluate(async () => { const r = await fetch('https://hlpzqeosdavfuzjgpwhy.supabase.co/rest/v1/feedback?select=id&limit=1', { headers: { apikey: 'sb_publishable_VKboaeE8UE3iwVKhyr4FSA_faDO17fu' } }); const j = await r.json(); return Array.isArray(j) ? j.length : -1 * r.status; });
  ok('anon cannot read notes back (0 rows or refused): ' + read, read <= 0);
  console.log('BODY=' + MARK); console.log('page errors:', errs.length, errs.slice(0, 3)); await browser.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
