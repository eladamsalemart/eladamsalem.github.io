// Photos and files in the owner<->lead chat (9.12), end to end, as an iPhone 390x844 signed in as an admin (tests-signin.cjs makes the profile):
// attach a photo and a PDF-ish file on the phone chat, preview, send, see the image inline and the file chip, then the Lab (1440x900) shows the
// same line, and `lead-wait --msg <id>` prints each attachment's URL and saves a local copy. Also: a note whose screenshot object is gone is
// printed as a clear "screenshot missing" (task B), and the anonymous note from tests-welcome-note.cjs is cleaned up (BODY_ANON=...).
// The test's chat rows are inserted ALREADY READ (the request body is edited in flight), so the live lead's listener never sees them.
// Env: PROFILE, BASE (default http://localhost:8197), RELAY_SECRET (for lead-wait), CLEAN_ANON (body of anon notes to delete, optional).
const { chromium, devices } = require('playwright'); const { execFileSync } = require('child_process'); const path = require('path'), fs = require('fs');
const R = path.resolve(__dirname, '..', '..', '..'), SH = path.join(__dirname, 'shots', 'files'); fs.mkdirSync(SH, { recursive: true });
const BASE = process.env.BASE || 'http://localhost:8197';
const U = 'https://hlpzqeosdavfuzjgpwhy.supabase.co', K = 'sb_publishable_VKboaeE8UE3iwVKhyr4FSA_faDO17fu', TAG = 'בדיקת קבצים ' + Date.now() % 100000;
const ok = (n, v) => { console.log((v ? 'PASS ' : 'FAIL ') + n); if (!v) process.exitCode = 1; };
const readOnInsert = async p => p.route(/rest\/v1\/lead_chat(\?|$)/, async route => {   // POST: add read_at so the live listener ignores it
  const rq = route.request(); if (rq.method() !== 'POST') return route.continue();
  const b = JSON.parse(rq.postData() || '{}'); const f = o => ({ ...o, read_at: new Date().toISOString() });
  return route.continue({ postData: JSON.stringify(Array.isArray(b) ? b.map(f) : f(b)) });
});
(async () => {
  const ctx = await chromium.launchPersistentContext(process.env.PROFILE, { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const p = ctx.pages()[0] || await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await readOnInsert(p); const made = { rows: [], files: [] };
  await p.goto(BASE + '/studio/desk/chat/'); await p.waitForSelector('#t'); await p.waitForTimeout(800);
  await p.goto(BASE + '/studio/app/?guest#/welcome'); await p.waitForSelector('.wl-arch img'); await p.waitForTimeout(1500);
  const img = await p.screenshot({ type: 'jpeg', quality: 70 });                      // a real phone picture (a painting on the welcome screen) stands in for the photo
  await p.goto(BASE + '/studio/desk/chat/'); await p.waitForSelector('#t');
  const clip = await p.$eval('.at-clip', e => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height }; });
  ok('paperclip button is at least 44x44 (' + Math.round(clip.w) + 'x' + Math.round(clip.h) + ')', clip.w >= 44 && clip.h >= 44);
  const accept = await p.$eval('.at-in', e => e.accept + '|' + e.multiple); ok('input accepts images and documents, multiple: ' + accept, /image\/\*/.test(accept) && /pdf/.test(accept) && /true$/.test(accept));
  await p.setInputFiles('.at-in', [{ name: 'IMG_0001.jpg', mimeType: 'image/jpeg', buffer: img }, { name: 'brief.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test ' + TAG) }]);
  await p.waitForSelector('.at-strip .at-pv img'); await p.waitForFunction(() => { const i = document.querySelector('.at-strip img'); return i && i.complete && i.naturalWidth > 0; });
  ok('preview shows a thumbnail and a file chip before sending', (await p.$$('.at-strip .at-pv')).length === 2 && !!(await p.$('.at-strip .at-fn')));
  const rm = await p.$eval('.at-rm', e => { const r = e.getBoundingClientRect(), a = getComputedStyle(e, '::after'); return { w: r.width, a: a.inset }; }); console.log('remove button', JSON.stringify(rm));
  await p.fill('#t', TAG + ': תסתכל על התמונה הזו'); await p.screenshot({ path: SH + '/phone-preview-390.png' });
  const post = p.waitForResponse(r => /rest\/v1\/lead_chat/.test(r.url()) && r.request().method() === 'POST', { timeout: 30000 });
  await p.tap('#f .send'); const resp = await post; ok('message row accepted: ' + resp.status(), resp.status() === 201);
  const row = await resp.json(); made.rows.push(row.id); made.files.push(...row.attachments.map(a => a.path));
  ok('row stores 2 attachments with path/name/type/size', row.attachments.length === 2 && row.attachments.every(a => a.path && a.name && a.type && a.size > 0) && row.read_at);
  const line = `#log .m.owner:last-child`; await p.waitForSelector(line + ' .at-img img', { timeout: 20000 });
  await p.waitForFunction(s => { const i = document.querySelector(s + ' .at-img img'); return i && i.complete && i.naturalWidth > 0; }, line, { timeout: 20000 });
  ok('chat shows the image inline (naturalWidth>0)', true);
  const chip = await p.$eval(line + ' .at-chip', e => { const r = e.getBoundingClientRect(); return { h: Math.round(r.height), t: e.textContent.trim(), href: e.href }; });
  ok('file chip shows name and is 44px tall: ' + chip.t + ' h=' + chip.h, /brief\.pdf/.test(chip.t) && chip.h >= 44 && /chat-files/.test(chip.href));
  const href = await p.$eval(line + ' .at-img', e => e.href + '|' + e.target); ok('tap on the image opens it full (new tab link to the signed file)', /chat-files/.test(href) && /_blank$/.test(href));
  ok('the attachment strip is cleared after sending', await p.$eval('.at-strip', e => e.hidden));
  await p.evaluate(() => { const l = document.querySelector('#log'); l.style.scrollBehavior = 'auto'; l.scrollTop = l.scrollHeight; }); await p.waitForTimeout(500); await p.screenshot({ path: SH + '/phone-chat-with-image-390.png' });
  // a message with only a photo (no text): the body is filled, the chat does not repeat it
  await p.setInputFiles('.at-in', [{ name: 'only.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') }]);
  const post2 = p.waitForResponse(r => /rest\/v1\/lead_chat/.test(r.url()) && r.request().method() === 'POST'); await p.tap('#f .send'); const row2 = await (await post2).json(); made.rows.push(row2.id); made.files.push(...row2.attachments.map(a => a.path));
  ok('photo-only message gets a body (' + row2.body + ')', /^📎 only\.png/.test(row2.body));
  // --- lead-wait prints the URLs and keeps a local copy
  const env = { ...process.env }; let out = '';
  try { out = execFileSync('node', ['studio/agent/lead-wait.mjs', '--msg', row.id], { cwd: R, encoding: 'utf8', env }); } catch (e) { out = String(e.stdout || '') + String(e.stderr || ''); }
  console.log(out.split('\n').filter(l => /ATTACHMENT|url:|local:/.test(l)).join('\n'));
  const urls = [...out.matchAll(/url: (\S+)/g)].map(m => m[1]), locals = [...out.matchAll(/local: (.+)/g)].map(m => m[1].trim());
  ok('lead-wait prints the URL of each attachment', urls.length === 2 && urls.every(u => /storage\/v1\/object\/authenticated\/chat-files\//.test(u)));
  ok('lead-wait saved each file locally (same size as sent)', locals.length === 2 && fs.existsSync(locals[0]) && fs.statSync(locals[0]).size === img.length && fs.existsSync(locals[1]) && fs.readFileSync(locals[1], 'utf8').includes(TAG));
  // --- the Lab shows the same line; and sends one itself
  const lab = await ctx.newPage(); await lab.setViewportSize({ width: 1440, height: 900 }); lab.on('pageerror', e => errs.push(e.message)); await readOnInsert(lab);
  await lab.goto(BASE + '/studio/desk/dev/#/work'); await lab.waitForSelector('#c-lg .at-img img', { timeout: 25000 });
  await lab.waitForFunction(() => { const i = document.querySelector('#c-lg .at-img img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 15000 });
  ok('Lab chat shows the phone-sent image and file chip', !!(await lab.$('#c-lg .at-chip')));
  await lab.setInputFiles('#c-f .at-in', [{ name: 'lab-note.txt', mimeType: 'text/plain', buffer: Buffer.from('hello ' + TAG) }]);
  const lp = lab.waitForResponse(r => /rest\/v1\/lead_chat/.test(r.url()) && r.request().method() === 'POST'); await lab.fill('#c-t', TAG + ' מהמחשב'); await lab.click('#c-f button[type=submit]');
  const lr = await lp; ok('Lab send with a file accepted: ' + lr.status(), lr.status() === 201);
  const dbRows = await p.evaluate(async ([U, K, tag]) => { const c = window.supabase.createClient(U, K, { auth: { storageKey: 'os-auth', persistSession: true } }); return (await c.from('lead_chat').select('id,attachments').like('body', tag + '%')).data; }, [U, K, TAG]);
  dbRows.forEach(r => { if (!made.rows.includes(r.id)) made.rows.push(r.id); (r.attachments || []).forEach(a => { if (!made.files.includes(a.path)) made.files.push(a.path); }); });
  await lab.waitForTimeout(600); await lab.screenshot({ path: SH + '/lab-chat-1440.png' });
  // --- task B: a note that names a screenshot that is not in storage prints a clear line (not a bare 404)
  const fbId = await p.evaluate(async ([U, K, tag]) => { const c = window.supabase.createClient(U, K, { auth: { storageKey: 'os-auth', persistSession: true } }); const uid = (await c.auth.getSession()).data.session.user.id;
    const r = await c.from('feedback').insert({ kind: 'improve', body: 'בדיקת הערות 0 ' + tag, screen: '#/test', viewport: '390x844', app_version: 'test', shot_path: uid + '/does-not-exist-' + Date.now() + '.jpg' }).select('id').single(); return r.data && r.data.id; }, [U, K, TAG]);
  let nout = ''; try { nout = execFileSync('node', ['studio/agent/lead-wait.mjs', '--note', String(fbId)], { cwd: R, encoding: 'utf8', env }); } catch (e) { nout = String(e.stdout || ''); }
  console.log(nout.split('\n').filter(l => /screenshot:/.test(l)).join('\n'));
  ok('missing screenshot object is reported as "screenshot missing: the note names ..."', /screenshot: \(screenshot missing: the note names/.test(nout));
  if (process.env.CLEAN_ANON) {                                       // the note sent with no account arrives, with its screenshot, for the lead
    const an = await p.evaluate(async ([U, K, b]) => { const c = window.supabase.createClient(U, K, { auth: { storageKey: 'os-auth', persistSession: true } }); const r = await c.from('feedback').select('id,role,device_id,user_id,shot_path').like('body', b + '%'); return r.data; }, [U, K, process.env.CLEAN_ANON]);
    ok('admin reads the anonymous note (no user, a device id, a screenshot path)', an.length >= 1 && !an[0].user_id && !!an[0].device_id && /^anon\//.test(an[0].shot_path));
    let o2 = ''; try { o2 = execFileSync('node', ['studio/agent/lead-wait.mjs', '--note', String(an[0].id)], { cwd: R, encoding: 'utf8', env }); } catch (e) { o2 = String(e.stdout || ''); }
    const jp = path.join(R, 'studio/agent/lead/shots', an[0].id + '.jpg'); ok('lead-wait prints the anonymous note with a local screenshot', /screenshot: .*\.jpg/.test(o2) && fs.existsSync(jp) && fs.statSync(jp).size > 2000);
    const labn = await ctx.newPage(); await labn.setViewportSize({ width: 1440, height: 900 }); await labn.goto(BASE + '/studio/desk/dev/#/notes'); await labn.waitForSelector(`.fbk-n[data-id="${an[0].id}"] .fbk-shot img`, { timeout: 25000 }); ok('Lab notes list shows the anonymous note with its screenshot', true); await labn.close();
    try { fs.unlinkSync(jp); } catch {}
  }
  // --- clean up (chat rows, files, the test note, and the anonymous note from tests-welcome-note.cjs)
  const anon = process.env.CLEAN_ANON || '';
  const clean = await p.evaluate(async ([U, K, ids, files, fbId, anon]) => { const c = window.supabase.createClient(U, K, { auth: { storageKey: 'os-auth', persistSession: true } });
    const a = await c.from('lead_chat').delete().in('id', ids).select('id'); const s = await c.storage.from('chat-files').remove(files);
    const f = await c.from('feedback').delete().eq('id', fbId).select('id');
    let an = { n: 0, shots: 0 }; if (anon) { const q = await c.from('feedback').select('id,shot_path').like('body', anon + '%'); const sp = (q.data || []).map(x => x.shot_path).filter(Boolean);
      if (sp.length) { const rr = await c.storage.from('feedback').remove(sp); an.shots = (rr.data || []).length; } const d = await c.from('feedback').delete().in('id', (q.data || []).map(x => x.id)).select('id'); an.n = (d.data || []).length; }
    return { rows: (a.data || []).length, removed: (s.data || []).length, note: (f.data || []).length, anon: an }; }, [U, K, made.rows, made.files, fbId, anon]);
  console.log('cleanup', JSON.stringify(clean)); ok('cleanup removed every test row and file', clean.rows === made.rows.length && clean.removed === made.files.length && clean.note === 1);
  for (const f of locals) { try { fs.unlinkSync(f); } catch {} }
  console.log('page errors:', errs.length, errs.slice(0, 3)); await ctx.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
