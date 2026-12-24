/* Depthcrawl AFK - tools/afk-motion/tables.js: the elbow tables made again and again, begun at different moments of the stroke: each should come out the same.
 *   node tools/afk-motion/tables.js [trades] [classes] [--times=8]
 * Prints a stroke's quickest joint (degrees a 1/60 s, tab.sp) over the makings, least and most, and how far the elbows' ways differ (radians). */
'use strict';
const H = require('./harness.js');
const A = process.argv.slice(2).filter((x) => !x.startsWith('--')), T = +((process.argv.find((x) => x.startsWith('--times=')) || '=8').split('=')[1]);
const ALL = ['herbalism', 'mining', 'smithing', 'woodworking', 'fishing', 'cooking', 'alchemy', 'tailoring', 'jewelcrafting', 'leatherworking'];
(async () => {
  const { browser, page, errors } = await H.open();
  try {
    for (const cls of (A[1] || H.CLASSES.join(',')).split(',')) for (const tr of (A[0] || ALL.join(',')).split(',')) {
      await H.work(page, cls, tr); await H.hold(page);
      console.log((H.PEOPLE[cls] + ' ' + tr).padEnd(25), await page.evaluate((times) => {
        const s = __afk.scene, K = s.heroFig.afkWork, rn = s.renderer.render, n = AFKMotion.clip(AFKWork.TRADES[s.info().work.pose].clip).takes.length, got = []; s.renderer.render = () => {}; window.__afkTableNow = true;
        for (let k = 0; k < times; k++) { for (let i = 0; i < 23; i++) window.__frame(1 / 60); K.mo.tabs.length = 0; K.mo.tab = K.mo.job = null; K.mo.ti = 0; for (let i = 0; i < 2 * n + 3; i++) window.__frame(1 / 60); got.push(K.mo.tabs.slice()); }
        window.__afkTableNow = false; s.renderer.render = rn; const out = [];
        for (let j = 0; j < n; j++) { const m = got.map((g) => Math.max(...g[j].sp)); let d = 0; got.forEach((g) => [0, 1].forEach((h) => g[j].th[h].forEach((x, q) => { d = Math.max(d, Math.abs(x - got[0][j].th[h][q])); }))); out.push(j + ': ' + Math.min(...m).toFixed(0) + '-' + Math.max(...m).toFixed(0) + ' (' + d.toFixed(2) + ')'); }
        return out.join('  ');
      }, T));
    }
    if (errors.length) console.log(errors.slice(0, 3));
  } finally { await browser.close(); }
})();
