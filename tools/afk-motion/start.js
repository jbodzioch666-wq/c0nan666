/* Depthcrawl AFK - tools/afk-motion/start.js: how long from picking a trade to the first real stroke, and what is seen meanwhile.
 *   node tools/afk-motion/start.js [--cls=warden,pyro] [--trades=woodcutting,mining,...] [--again]
 * Each hero starts new at the first trade, then changes trade to trade (--again: and goes through them a second time). Seconds from setTask:
 * place (the trade's place shown), body (the work body on the figure), tool (its art in hand), table (the elbows worked out and eased in),
 * blow (the first impact seen). ms: the making of the table and its longest slice; frame: the longest update of work3d, and the longest frame after the
 * body is on. Run it alone: other work on the machine shows in it. */
'use strict';
const H = require('./harness.js');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
(async () => {
  const { browser, page, errors } = await H.open();
  try {
    for (const cls of arg('cls', 'warden,pyro').split(',')) {
      let list = arg('trades', 'woodcutting,mining,smithing,woodworking,fishing').split(','); if (process.argv.includes('--again')) list = list.concat(list);
      for (let n = 0; n < list.length; n++) {
        const tr = list[n];
        const r = await page.evaluate(([cls, tr, task, fresh]) => new Promise((done) => {
          if (fresh) { localStorage.clear(); __afk.newGame({ name: 'Start', cls }); }
          const S = __afk.state; if (AFK.guideHide) AFK.guideHide(S, true); for (const t in S.trades) S.trades[t].lvl = 20;
          for (const k of ['ore1', 'log1', 'skin1', 'fibre1', 'fish1', 'herb1', 'ess1', 'fang', 'bar1', 'gem1']) S.bag[k] = 500;
          const t0 = performance.now(), out = { cls, tr, fresh }, sec = () => +((performance.now() - t0) / 1000).toFixed(2); let n0 = -1, last = t0, top = 0, wk = window.__wk.ms, wt = 0, table0 = null;
          AFK.clearTasks(S); const q = AFK.setTask(S, task); if (!q.ok) return done({ why: q.why }); __afk.ui.page(tr);
          const bare = (AFKBody.BODIES[cls] || {}).bare;
          const tick = () => {
            const i = __afk.scene.info(), w = i.work, now = performance.now(), dt = now - last, u = window.__wk.ms - wk; last = now; wk = window.__wk.ms;
            if (out.place == null && i.sceneryReady && i.look && i.look.work === tr) out.place = sec();
            const on = i.heroBody === bare && !i.heroPending && i.look && i.look.work === tr; if (out.body == null && on) out.body = sec();
            if (on && out.tool == null && w && w.tool && w.tool.art) out.tool = sec();
            if (on) { wt = Math.max(wt, u); top = Math.max(top, dt); }
            if (on && w && w.pose === tr && out.table == null && w.table) { out.table = sec(); out.made = +w.tableMs.toFixed(0); out.slice = +w.tableTop.toFixed(1); n0 = w.impacts; }
            if (out.table != null && out.blow == null && (w.impacts > n0)) out.blow = sec();
            if (out.blow != null || sec() > 40) { out.work = +wt.toFixed(1); out.frame = +top.toFixed(0); out.takes = w && w.take; return done(out); }
            requestAnimationFrame(tick);
          }; requestAnimationFrame(tick);
        }), [cls, tr, H.TASKS[tr], n === 0]);
        console.log((H.PEOPLE[cls] + (r.fresh ? ' (new)' : '')).padEnd(16), tr.padEnd(14), r.why || `place ${r.place} body ${r.body} tool ${r.tool} table ${r.table} blow ${r.blow} | table ${r.made} ms, slice ${r.slice} | work3d at most ${r.work} ms, frame ${r.frame} ms`);
        await page.waitForTimeout(3500);
      }
    }
    if (errors.length) console.log(errors.slice(0, 3));
  } finally { await browser.close(); }
})();
