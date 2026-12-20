const { chromium } = require(process.env.USERPROFILE + '/c0nan666/tools/tests/node_modules/playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const dir = process.argv[2], out = process.argv[3], names = process.argv[4].split(',');
  const b = await chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--window-position=-1608,228'] });
  const cell = 300, W = 6 * cell, H = Math.ceil(names.length / 6) * cell;
  const p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('console', m => console.log('page:', m.text())); p.on('pageerror', e => console.log('err:', e.message));
  await p.goto('file:///' + path.resolve(__dirname, 'sheet.html').replace(/\\/g, '/'));
  for (const n of names) await p.addScriptTag({ path: path.join(dir, n + '.js') });
  const info = await p.evaluate(([n, c, v]) => window.renderSheet(n, c, v), [names, cell, process.argv[5] || '3q']);
  await p.evaluate(() => new Promise(r => requestAnimationFrame(r)));
  await p.locator('canvas').screenshot({ path: out });
  console.log(JSON.stringify(info));
  await b.close();
})();
