module.exports = async (p, B, OUT) => {
  console.log('account:', await p.evaluate(() => { try { return JSON.stringify(JSON.parse(localStorage.getItem('os-user'))).slice(0, 120); } catch { return 'none'; } }));
  await p.goto(B + '#/welcome/artist'); await p.waitForTimeout(1500);
  for (let i = 1; i <= 6; i++) {
    await p.screenshot({ path: OUT + `guide-${i}.png` });
    const t = await p.evaluate(() => document.querySelector('.wl-guide h1')?.textContent);
    console.log(i, t);
    const nx = p.locator('.wl-go'); await nx.click(); await p.waitForTimeout(500);
  }
};
