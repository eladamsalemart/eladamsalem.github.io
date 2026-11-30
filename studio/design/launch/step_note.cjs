module.exports = async (p, B, OUT) => {
  const send = async (label, text) => {
    await p.waitForSelector('.fb-btn:not([hidden])'); await p.waitForTimeout(800);
    await p.tap('.fb-btn'); await p.waitForSelector('.fb-sheet');
    await p.tap('[data-kind=improve]'); await p.fill('#fbBody', text);
    await p.screenshot({ path: OUT + `note-sheet-${label}.png` });
    await p.tap('.fb-send'); await p.waitForSelector('.fb-ok', { timeout: 25000 }); await p.waitForTimeout(2200);
  };
  await p.goto(B + '#/studio'); await p.waitForTimeout(3000);
  //
  await p.goto(B + '#/exhibition/ritual/space'); await p.waitForSelector('.sv', { timeout: 60000 }).catch(() => console.log('no .sv')); await p.waitForTimeout(6000);
  console.log('spaceView', await p.evaluate(() => !!(window.__spaceView && window.__spaceView.inspect && window.__spaceView.inspect.snapshot)));
  await send('room', 'TEST NOTE launch: room capture');
  const rows = await p.evaluate(async () => { const a = await import('./auth.js'); const c = await a.client(); const r = await c.from('feedback').select('id,screen,shot_path,cam,status').like('body', 'TEST NOTE%'); return r; });
  console.log(JSON.stringify(rows).slice(0, 700));
};
