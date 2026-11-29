// mechanism: floor pixels under the bench with the contact shadows hidden vs shown, + the bench's own triangles
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })).newPage();
  await p.goto('http://localhost:8765/studio/app/?guest#/museum');
  await p.waitForFunction(() => window.__spaceView && document.querySelector('canvas'), null, { timeout: 300000, polling: 300 });
  await p.waitForTimeout(6000);
  const I = 'window.__spaceView.inspect';
  await p.evaluate(() => window.__spaceView.inspect.place([50.9, 1.4, 44.3], [50, 0.3, 40.2])); await p.waitForTimeout(3000);
  const shot = async () => (await p.screenshot()).toString('base64');
  const a = await shot(); await p.evaluate(() => window.__spaceView.inspect.setVisible('benchshade', false)); await p.waitForTimeout(1500); const h = await shot();
  const r = await p.evaluate(async ([A, H]) => { const g = async d => { const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + d)).blob()), c = new OffscreenCanvas(im.width, im.height), x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, im.width, im.height).data; };
    const a = await g(A), h = await g(H); let n = 0, sum = 0; for (let y = 360; y < 470; y++) for (let x = 40; x < 380; x++) { const i = (y * 390 + x) * 4, d = (h[i] + h[i + 1] + h[i + 2]) - (a[i] + a[i + 1] + a[i + 2]); if (d > 12) { n++; sum += d / 3; } } return [n, n ? sum / n : 0]; }, [a, h]);
  const n = r[0], sum = r[1] * r[0];
  console.log('px darkened by shadows:', n, 'mean drop', n ? (sum / n).toFixed(1) : 0); await b.close();
})();
