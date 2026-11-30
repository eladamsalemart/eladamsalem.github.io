const fs = require('fs');
module.exports = async (p, B, OUT) => {
  const get = async path => { const b64 = await p.evaluate(async path => { const a = await import('./auth.js'); const c = await a.client(); const { data } = await c.storage.from('feedback').download(path); const buf = new Uint8Array(await data.arrayBuffer()); let s = ''; for (const x of buf) s += String.fromCharCode(x); return btoa(s); }, path); return Buffer.from(b64, 'base64'); };
  const rows = await p.evaluate(async () => { const a = await import('./auth.js'); const c = await a.client(); return (await c.from('feedback').select('id,shot_path').like('body', 'TEST NOTE%')).data; });
  for (const r of []) if (r.shot_path) { const b = await get(r.shot_path); fs.writeFileSync(OUT + `stored-shot-${r.id}.jpg`, b); console.log('shot', r.id, b.length, 'bytes'); }
  // the owner answers (admin session)
  const id = Math.max(...rows.map(r => r.id));
  console.log('owner reply', JSON.stringify(await p.evaluate(async id => { const a = await import('./auth.js'); const c = await a.client(); const r = await c.from('feedback_replies').insert({ feedback_id: id, author: 'owner', body: 'Thank you, we are looking at this today.' }); return r.error || 'ok'; }, id)));
  await p.goto(B + '#/studio'); await p.reload(); await p.waitForSelector('.fb-btn:not([hidden])'); await p.waitForTimeout(2500);
  console.log('dot', await p.evaluate(() => document.querySelector('.fb-btn').classList.contains('fb-new')));
  await p.screenshot({ path: OUT + 'note-dot.png' });
  await p.tap('.fb-btn'); await p.waitForSelector('.fb-mine'); await p.tap('.fb-mine'); await p.waitForSelector('.fb-t'); await p.waitForTimeout(500);
  await p.fill('.fb-t .fb-rf input', 'Great, thanks!'); await p.tap('.fb-t .fb-rf .fb-send'); await p.waitForTimeout(1500);
  await p.screenshot({ path: OUT + 'note-thread.png' });
  console.log('dot after read', await p.evaluate(() => document.querySelector('.fb-btn').classList.contains('fb-new')));
  console.log('thread', await p.evaluate(async id => { const a = await import('./auth.js'); const c = await a.client(); return (await c.from('feedback_replies').select('author,body,seen_at').eq('feedback_id', id)).data; }, id));
};
