// Notes -> instruction to the lead, end to end (needs tests-signin.cjs's profile as an admin, and a local serve on 8197).
// Makes 4 test notes with a screenshot (as the signed-in admin), then: phone "שלח לראשי" and "אין צורך", Lab "שלח לראשי" and
// "אין צורך"; checks the work_item + lead_chat rows, that lead-wait --peek prints the note with a local screenshot, and cleans up.
const { chromium, devices } = require('playwright'); const { execFileSync } = require('child_process'); const path = require('path'), fs = require('fs');
const R = path.resolve(__dirname, '..', '..', '..'), SH = path.join(__dirname, 'shots', 'notes'); fs.mkdirSync(SH, { recursive: true });
const U = 'https://hlpzqeosdavfuzjgpwhy.supabase.co', K = 'sb_publishable_VKboaeE8UE3iwVKhyr4FSA_faDO17fu', TAG = 'בדיקת הערות ' + Date.now() % 100000;
const ok = (n, v) => { console.log((v ? 'PASS ' : 'FAIL ') + n); if (!v) process.exitCode = 1; };
(async () => {
  const ctx = await chromium.launchPersistentContext(process.env.PROFILE, { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, isMobile: true });
  const p = ctx.pages()[0] || await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8197/studio/desk/chat/'); await p.waitForSelector('#t');
  const png = await p.screenshot({ type: 'jpeg', quality: 70 });                      // a real phone screenshot stands in for the note's picture
  await p.goto('http://localhost:8197/studio/app/?guest#/museum'); await p.waitForTimeout(2500); const png2 = await p.screenshot({ type: 'jpeg', quality: 70 });
  await p.goto('http://localhost:8197/studio/desk/chat/'); await p.waitForSelector('#t');
  const made = await p.evaluate(async ([U, K, TAG, a, b]) => {
    const c = window.supabase.createClient(U, K, { auth: { storageKey: 'os-auth', persistSession: true } }); const s = (await c.auth.getSession()).data.session, uid = s.user.id, ids = [];
    const toBlob = x => fetch('data:image/jpeg;base64,' + x).then(r => r.blob());
    for (const [i, kind, screen, img] of [[1, 'improve', '#/museum', b], [2, 'improve', '#/studio', a], [3, 'keep', '#/show/ritual', b], [4, 'improve', '#/home', a]]) {
      const path = `${uid}/test-notes-${i}-${Date.now()}.jpg`; const up = await c.storage.from('feedback').upload(path, await toBlob(img), { contentType: 'image/jpeg' }); if (up.error) throw up.error;
      const r = await c.from('feedback').insert({ kind, body: `${TAG} ${i}: ${kind === 'keep' ? 'שימרו את האור הזה' : 'הכפתור קטן מדי ולא ברור'}`, screen, viewport: '390x844', app_version: 'test', shot_path: path }).select('id,role').single(); if (r.error) throw r.error; ids.push(r.data);
    } return ids;
  }, [U, K, TAG, png.toString('base64'), png2.toString('base64')]);
  console.log('made', JSON.stringify(made)); const [n1, n2, n3, n4] = made.map(x => x.id); ok('admin note carries role owner', made.every(x => x.role === 'owner'));
  // --- phone: the הערות tab
  await p.goto('http://localhost:8197/studio/desk/chat/'); await p.waitForSelector('#tab-notes'); await p.click('#tab-notes');
  await p.waitForSelector(`.nt[data-id="${n1}"] .nt-th img`, { timeout: 15000 }); ok('phone shows the note with its screenshot thumbnail', true);
  const tap = await p.$$eval('.nt:first-of-type button, .nt:first-of-type .nt-pl a, #tab-notes', es => es.map(e => { const r = e.getBoundingClientRect(); return Math.round(r.width) + 'x' + Math.round(r.height); })); console.log('touch boxes', tap.join(' '));
  await p.waitForFunction(() => { const a = [...document.querySelectorAll('#nts .nt-th')].slice(0, 2); return a.length >= 2 && a.every(x => x.querySelector('img') && x.querySelector('img').complete && x.querySelector('img').naturalWidth); }, null, { timeout: 15000 }); await p.screenshot({ path: SH + '/phone-notes-390.png' });
  await p.fill(`.nt[data-id="${n1}"] textarea`, 'תגדיל את הכפתור ל-44 פיקסל ותבדוק בטלפון'); await p.screenshot({ path: SH + '/phone-notes-typed-390.png' });
  await p.click(`.nt[data-id="${n1}"] [data-nt=send]`); await p.waitForSelector(`.nt[data-id="${n1}"] .nt-sent`, { timeout: 10000 });
  ok('phone badge after send: ' + (await p.textContent(`.nt[data-id="${n1}"] .nt-sent`)).trim(), /נשלח לראשי · משימה #/.test(await p.textContent(`.nt[data-id="${n1}"] .nt-sent`)));
  await p.screenshot({ path: SH + '/phone-notes-sent-390.png' });
  await p.click(`.nt[data-id="${n4}"] [data-nt=skip]`); await p.waitForSelector(`.nt[data-id="${n4}"]`, { state: 'detached', timeout: 8000 }); ok('phone "אין צורך" removes the note from the open list', true);
  // --- DB
  const db = await p.evaluate(async ([U, K, ids]) => {
    const c = window.supabase.createClient(U, K, { auth: { storageKey: 'os-auth', persistSession: true } });
    const f = (await c.from('feedback').select('id,status,item_id,instruction').in('id', ids)).data;
    const w = (await c.from('work_items').select('id,title,area,status,details').in('id', f.map(x => x.item_id).filter(Boolean))).data;
    const m = (await c.from('lead_chat').select('id,body,feedback_id,item_id,section,read_at').in('feedback_id', ids)).data; return { f, w, m };
  }, [U, K, made.map(x => x.id)]);
  console.log(JSON.stringify(db.w.map(x => ({ t: x.title, area: x.area, st: x.status })))); const w1 = db.w[0];
  ok('work_item created (area museum, status new, details carry instruction + place + screenshot link)', db.w.length === 1 && w1.area === 'museum' && w1.status === 'new' && /הוראה: תגדיל/.test(w1.details) && /מקום: #\/museum/.test(w1.details) && /token=/.test(w1.details));
  ok('lead_chat row by owner references the note', db.m.length === 1 && db.m[0].feedback_id === n1 && db.m[0].item_id === w1.id);
  ok('skipped note archived with no task', db.f.find(x => x.id === n4).status === 'archived' && !db.f.find(x => x.id === n4).item_id);
  // --- the chat LINE for that note shows its screenshot (loaded) and its place, on the phone and in the Lab
  await p.click('#tab-chat'); const line = `#log .nt-card[data-fb="${n1}"]`; await p.waitForSelector(line + ' img', { timeout: 15000 });
  await p.waitForFunction(s => { const i = document.querySelector(s + ' img'); return i && i.complete && i.naturalWidth > 0; }, line, { timeout: 15000 });
  ok('phone chat line shows the note screenshot (naturalWidth>0)', true);
  ok('phone chat line shows place incl. viewport', /museum/.test(await p.textContent(line)) && /390x844/.test(await p.textContent(line)));
  await p.locator(line).screenshot({ path: SH + '/phone-chatline-390.png' });
  // --- lead-wait prints it (the live lead session may already have taken the chat line, so ask for the note by id)
  const out = execFileSync('node', ['studio/agent/lead-wait.mjs', '--note', String(n1)], { cwd: R, encoding: 'utf8' }); console.log(out.split('\n').filter(l => l.includes('#' + n1) || /place:|open here|screenshot:/.test(l)).join('\n'));
  const jpg = path.join(R, 'studio/agent/lead/shots', n1 + '.jpg'); ok('lead-wait printed the note, place, open-here and a local screenshot', out.includes(`NOTE #${n1}`) && /open here: https:\/\/eladamsalem\.com\/open-studio\/#\/museum/.test(out) && fs.existsSync(jpg) && fs.statSync(jpg).size > 2000);
  // --- the Lab 1440x900
  const lab = await ctx.newPage(); await lab.setViewportSize({ width: 1440, height: 900 }); lab.on('pageerror', e => errs.push(e.message));
  await lab.goto('http://localhost:8197/studio/desk/dev/#/notes'); await lab.waitForSelector(`.fbk-n[data-id="${n2}"] .fbk-shot img`, { timeout: 20000 });
  await lab.waitForSelector(`.fbk-n[data-id="${n1}"] .nt-sent`); ok('Lab shows the phone-sent note with its badge', true);
  await lab.waitForFunction(() => { const a = [...document.querySelectorAll('.fbk-shot img')].slice(0, 2); return a.length >= 2 && a.every(x => x.complete && x.naturalWidth); }, null, { timeout: 15000 }); await lab.screenshot({ path: SH + '/lab-notes-1440.png' });
  { const l2 = await ctx.newPage(); await l2.setViewportSize({ width: 1440, height: 900 }); l2.on('pageerror', e => errs.push(e.message)); await l2.goto('http://localhost:8197/studio/desk/dev/#/work');
    await l2.waitForSelector(`#c-lg .nt-card[data-fb="${n1}"] img`, { timeout: 25000 });
    await l2.waitForFunction(id => { const i = document.querySelector(`#c-lg .nt-card[data-fb="${id}"] img`); return i && i.complete && i.naturalWidth > 0; }, n1, { timeout: 15000 });
    ok('Lab chat line shows the note screenshot (naturalWidth>0)', true); ok('Lab chat line shows place incl. viewport', /390x844/.test(await l2.textContent(`#c-lg .nt-card[data-fb="${n1}"]`)));
    await l2.locator('#c-lg').screenshot({ path: SH + '/lab-chatline.png' }); await l2.close(); }
  await lab.fill(`.fbk-n[data-id="${n2}"] textarea`, 'להוסיף כותרת ברורה למסך הסטודיו'); await lab.click(`.fbk-n[data-id="${n2}"] [data-nt=send]`);
  await lab.waitForSelector(`.fbk-n[data-id="${n2}"] .nt-sent`, { timeout: 10000 }); ok('Lab send -> badge', true);
  await lab.click(`.fbk-n[data-id="${n3}"] [data-nt=skip]`); await lab.waitForSelector(`.fbk-n[data-id="${n3}"]`, { state: 'detached', timeout: 8000 }); ok('Lab "אין צורך" archives', true);
  await lab.screenshot({ path: SH + '/lab-notes-after-1440.png' });
  // live task status: the lead moves the task, the badge follows
  await p.evaluate(async ([U, K, id]) => { const c = window.supabase.createClient(U, K, { auth: { storageKey: 'os-auth', persistSession: true } }); await c.from('work_items').update({ status: 'in_progress' }).eq('id', id); }, [U, K, w1.id]);
  await lab.waitForFunction(id => /בעבודה/.test(document.querySelector(`.fbk-n[data-id="${id}"] .nt-sent`).textContent), n1, { timeout: 20000 }); ok('badge follows the task status live (בעבודה)', true);
  // --- clean up
  const clean = await p.evaluate(async ([U, K, ids]) => {
    const c = window.supabase.createClient(U, K, { auth: { storageKey: 'os-auth', persistSession: true } });
    const f = (await c.from('feedback').select('id,item_id,shot_path').in('id', ids)).data;
    await c.from('lead_chat').delete().in('feedback_id', ids); await c.from('work_items').delete().in('id', f.map(x => x.item_id).filter(Boolean));
    await c.from('feedback').delete().in('id', ids); await c.storage.from('feedback').remove(f.map(x => x.shot_path).filter(Boolean)); return 'rows and pictures removed (admin delete policy, migration 2026-12-09: a note must never outlive its picture, the 404 NoSuchKey of note 11)';
  }, [U, K, made.map(x => x.id)]); console.log('cleanup:', clean);
  console.log('page errors:', errs.length, errs.slice(0, 3)); await ctx.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
