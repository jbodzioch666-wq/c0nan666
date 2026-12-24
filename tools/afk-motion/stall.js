/* Depthcrawl AFK - tools/afk-motion/stall.js: what the arms do when the page stalls. The clock is ours: at chosen moments of the stroke one frame of
 * 100 to 400 ms comes (the game's clock leaps as it does when the page hangs), then smooth frames again; read as trade-motion reads it (degrees a 1/60 s
 * of the frame's own length, how deep an arm is in the body).
 *   node tools/afk-motion/stall.js [trades] [classes] [--at=0.13] [--fresh]
 * --fresh: the elbow tables thrown away before every stall and made one small slice a frame, as on a loaded machine: they arrive in the middle of strokes. */
'use strict';
const H = require('./harness.js');
const A = process.argv.slice(2).filter((x) => !x.startsWith('--')), arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? +a.slice(k.length + 3) : d; };
const ALL = ['woodcutting', 'herbalism', 'mining', 'smithing', 'woodworking', 'fishing', 'cooking', 'alchemy', 'tailoring', 'jewelcrafting', 'leatherworking'];
(async () => {
  const { browser, page, errors } = await H.open();
  try {
    for (const cls of (A[1] || H.CLASSES.join(',')).split(',')) for (const tr of (A[0] || ALL.join(',')).split(',')) {
      await H.work(page, cls, tr); await H.hold(page);
      await page.evaluate(() => { window.__afkTableNow = true; }); await H.step(page, 1 / 60, 40); await page.evaluate(() => { window.__afkTableNow = false; });
      const r = await page.evaluate(([at, fresh]) => {
        const s = __afk.scene, K = s.heroFig.afkWork, R = K.r, T = THREE, J = [R.arms[0].sh, R.arms[0].hand, R.arms[1].sh, R.arms[1].hand], q0 = J.map((j) => j.quaternion.clone()), real = performance.now.bind(performance);
        const o = { turn: 0, at: '', deep: 0, deepAt: '', bad: 0, n: 0, takes: {}, list: [] }; let t0 = null, skip = 0; const rn = s.renderer.render; s.renderer.render = () => {};   // (nothing drawn: only the pose is read)
        const go = (dt, tag) => {
          if (fresh) { let f = real(); performance.now = () => (f += 1.1); }
          window.__frame(dt); performance.now = real; const w = s.info().work; o.n++; if (w.take) o.takes[w.take[0]] = 1;
          const D = Math.max(dt, w.dt || 0); let tn = 0, wh = ''; J.forEach((j, i) => { const u = q0[i].angleTo(j.quaternion) * 180 / Math.PI * Math.min(1, 1 / 60 / D); if (u > tn) { tn = u; wh = 'RrLl'[i]; } q0[i].copy(j.quaternion); });
          const de = w.deep ? Math.max(w.deep[0], w.deep[1]) * 203 : 0, id = `${tag} ${wh} ${w.take ? w.take[0] : ''}:${t0 == null ? '' : (+t0).toFixed(2)}>${(+w.t).toFixed(2)}${w.table ? '' : ' (no table)'}`; t0 = w.t; if (skip) { skip--; return; }   // (the table taken away: the figure is put back in DC3D's pose at once, as at a trade's beginning)
         
          if (tn > o.turn) { o.turn = tn; o.at = id; } if (de > o.deep) { o.deep = de; o.deepAt = id; } if (tn > 60 || de > 3.5) { o.bad++; if (o.list.length < 6) o.list.push(tn.toFixed(0) + ' ' + de.toFixed(1) + ' ' + id); }
        };
        const dts = [0.1, 0.2, 0.3, 0.4];
        for (let k = 0; k < 48; k++) { const L = dts[k % 4]; if (fresh && k % 3 === 0 && K.mo) { K.mo.tabs.length = 0; K.mo.tab = K.mo.job = null; K.mo.ti = 0; K.tk = 0; skip = 2; } const n = Math.round((at * 5 + at * (k * 7 % 11)) * 60); for (let i = 0; i < n; i++) go(1 / 60, k ? 'after ' + dts[(k + 3) % 4] : 'plain'); go(L, 'in ' + L); }
        for (let i = 0; i < 90; i++) go(1 / 60, 'after');
        s.renderer.render = rn; return o;
      }, [arg('at', 0.13), process.argv.includes('--fresh')]);
      console.log((H.PEOPLE[cls] + ' ' + tr).padEnd(26), `turn ${r.turn.toFixed(0)} (${r.at}) deep ${r.deep.toFixed(1)} (${r.deepAt}) bad ${r.bad}/${r.n} strokes ${Object.keys(r.takes).join('')}`, r.bad && process.argv.includes('--list') ? '\n    ' + r.list.join('\n    ') : '');
    }
    if (errors.length) console.log(errors.slice(0, 3));
  } finally { await browser.close(); }
})();
