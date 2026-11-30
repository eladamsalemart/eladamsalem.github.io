module.exports = async (p, B, OUT) => {
  await p.setViewportSize({ width: 1100, height: 1000 });
  await p.goto(B.replace('/app/', '/desk/dev/') + '#/notes'); await p.waitForTimeout(6000);
  console.log((await p.evaluate(() => document.querySelector('#fbk') ? document.querySelector('#fbk').innerText.slice(0, 500) : document.body.innerText.slice(0, 300))));
  await p.screenshot({ path: OUT + 'lab-notes.png' });
  const b = p.locator('[data-st=done]').first(); if (await b.count()) { await b.click(); await p.waitForTimeout(1200); console.log('after done:', await p.evaluate(() => document.querySelector('.fbk-f .lbl:last-child').textContent)); }
  const ln = await p.evaluate(() => [...document.querySelectorAll('.fbk-a a.go')].map(a => a.href).slice(0, 3)); console.log(ln);
};
