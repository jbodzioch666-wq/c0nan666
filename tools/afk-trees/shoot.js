/* Depthcrawl AFK - tools/afk-trees/shoot.js: the woods looked at through the game's own camera, while the hero chops.
 *   node tools/afk-trees/shoot.js --out=DIR [--cls=warden,pyro] [--tiers=1,6,12] [--phone] [--close] [--banner] [--time] [--fps] [--src=DIR]
 * --close: the camera held at the blow; --banner: only the 3D banner; --time: cold and warm `ready` times; --fps: ms a frame; --src: another checkout's afk/ */
'use strict';
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url');
const pw = require(path.join(process.env.USERPROFILE, 'c0nan666/tools/tests/node_modules/playwright'));
const args = process.argv.slice(2), opt = (n, d) => { const a = args.find((x) => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : d; }, has = (n) => args.includes('--' + n);
const out = path.resolve(opt('out', 'shots/trees')), SRC = path.resolve(opt('src', path.join(__dirname, '../../afk')));
const phone = has('phone'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CLS = opt('cls', 'warden').split(','), TIERS = opt('tiers', '1,2,3,4,5,6,7,8,9,10,11,12').split(',').map(Number);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await pw.chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--window-position=-1608,228', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'].concat(has('fps') ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []) });
  const c = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1600, height: 900 } });
  const p = await c.newPage(); p.on('console', (m) => { if (/deprecated/.test(m.text())) return; if (m.type() === 'error' || m.type() === 'warning') console.log('  [' + m.type() + '] ' + m.text().slice(0, 300)); }); p.on('pageerror', (e) => console.log('  [pageerror] ' + (e.stack || e).slice(0, 600)));
  const open = async () => { await p.goto(pathToFileURL(path.join(SRC, 'index.html')).href); await p.waitForFunction(() => !!(window.__afk && __afk.scene && __afk.ui), null, { timeout: 30000 }); };
  const go = (cls, t) => p.evaluate(([cls, t]) => {
    if (cls) __afk.newGame({ name: 'Woodcutter', cls }); const S = __afk.state; S.hero.lvl = Math.max(S.hero.lvl, 90); for (const k in S.trades) S.trades[k].lvl = 90; if (S.tools.axe && typeof S.tools.axe === 'object') S.tools.axe.tier = t; else S.tools.axe = Math.max(t, 1);
    AFK.clearTasks(S); const r = AFK.setTask(S, { type: 'gather', node: 'log' + t }); if (!r.ok) throw new Error(r.why); }, [cls, t]);
  const ready = (t) => p.waitForFunction((t) => { const i = __afk.scene.info(); return i.sceneryReady && !i.heroPending && i.hero && i.hero.ready && i.heroBody !== 'dc3d' && i.work && i.work.pose === 'woodcutting' && i.work.blend >= 1 && i.work.table && (!i.trees || (i.trees.tier === t && i.trees.shown)); }, t, { timeout: 60000, polling: 30 });
  await open();
  if (has('time')) {
    for (let k = 0; k < 3; k++) { await p.evaluate(() => 0); await go('warden', TIERS[0]); await p.evaluate(() => __afk.save()); await open(); const t = await p.evaluate(() => new Promise((res) => { const f = () => { const i = __afk.scene.info(); if (i.sceneryReady) return res([performance.now(), i.scenery.buildMs, i.scenery.maxStepMs, i.scenery.steps]); setTimeout(f, 10); }; f(); })); console.log('cold: ready ' + t[0].toFixed(0) + ' ms after the page began, build ' + t[1] + ' ms, longest step ' + t[2] + ', steps ' + t[3]); }
    for (let k = 0; k < 3; k++) { await p.evaluate(() => { AFK.clearTasks(__afk.state); AFK.setTask(__afk.state, { type: 'gather', node: 'ore1' }); }); await sleep(300); await p.waitForFunction(() => __afk.scene.info().region === 'construct' && __afk.scene.info().sceneryReady, null, { timeout: 60000 }); await go(null, TIERS[k % TIERS.length]); const t = await p.evaluate(() => new Promise((res) => { let last = performance.now(), top = 0; const f = () => { const n = performance.now(); top = Math.max(top, n - last); last = n; const i = __afk.scene.info(); if (i.region === 'afkGrove' && i.sceneryReady) return res([i.scenery.buildMs, i.scenery.maxStepMs, top]); requestAnimationFrame(f); }; f(); })); console.log('warm: build ' + t[0] + ' ms, longest step ' + t[1] + ', longest frame ' + t[2].toFixed(0)); }
  }
  for (const cls of CLS) {
    let first = true;
    for (const t of TIERS) {
      const t0 = Date.now(); await go(first ? cls : null, t); first = false; await ready(t); const ms = Date.now() - t0;
      if (has('fps')) { const f = await p.evaluate(() => new Promise((res) => { let n = 0, t0 = 0; const f = (t) => { if (!t0) t0 = t; else n++; if (t - t0 > 2500) return res([(t - t0) / n, __afk.scene.info().renderer]); requestAnimationFrame(f); }; setTimeout(() => requestAnimationFrame(f), 800); })); console.log(cls + ' ' + t + ': ' + f[0].toFixed(2) + ' ms a frame', JSON.stringify(f[1])); }
      if (args.includes('--noshot')) continue;
      if (has('close')) await p.evaluate((o) => { const w = AFKWork.TRADES.woodcutting.tree; __afk.scene.camHold = Object.assign({ cx: w.x - 0.12, cz: w.z + 0.05, ly: 0.42, D: 1.5, yaw: 0.25 }, o); }, JSON.parse(opt('cam', '{}')));
      await sleep(+opt("wait", has("close") ? 200 : 2600));
      const n = await p.evaluate(() => __afk.scene.info().work.impacts); await p.waitForFunction((n) => __afk.scene.info().work.impacts > n, n, { timeout: 20000, polling: 'raf' });
      const w = await p.evaluate(() => { const w = __afk.scene.info().work; return { tip: w.tip, err: w.err }; });
      if (!has('close')) await sleep(+opt('after', 0));
      const f = path.join(out, (opt('name', '') + (phone ? 'phone_' : '') + (has('close') ? 'close_' : '') + cls + '_' + String(t).padStart(2, '0') + '.png'));
      if (has('banner') || has('close')) await p.locator('#stage').screenshot({ path: f }); else await p.screenshot({ path: f });
      if (has('close')) await p.evaluate(() => { __afk.scene.camHold = null; });
      console.log(cls, t, ms + ' ms', JSON.stringify(w.tip && w.tip.map((x) => +x.toFixed(3))), JSON.stringify(await p.evaluate(() => { const i = __afk.scene.info(); return { fps: i.fps, tri: i.renderer.triangles, calls: i.renderer.calls, lights: i.lights, camD: i.camD, trees: i.trees }; })));
    }
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
