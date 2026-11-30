module.exports = async (p, B, OUT) => {
  await p.goto(B + '?cam=-4.5,1.6,1.9,2,1.5,1.9#/exhibition/ritual/space'); await p.waitForSelector('.sv', { timeout: 60000 }); await p.waitForTimeout(5000);
  console.log(await p.evaluate(() => location.href), JSON.stringify(await p.evaluate(() => window.__spaceView.inspect.where())));
  await p.evaluate(() => window.__spaceView.inspect.place([-4.5, 1.6, 1.9], [2, 1.5, 1.9])); await p.waitForTimeout(1500);
  console.log('manual', JSON.stringify(await p.evaluate(() => window.__spaceView.inspect.where())));
};
