/* Depthcrawl AFK - tools/afk-plants/shoot.js: the plants looked at through the game's own camera, while the hero reaps.
 *   node tools/afk-plants/shoot.js --out=DIR [--cls=warden,pyro] [--nodes=herb1,fibre12] [--phone] [--close] [--hand] [--t=0.2] [--fps] [--time] [--noshot] [--src=DIR]
 * --close: the camera held at the cut; --hand: at the left fist; --cam=JSON more of it; --t: the moment of the stroke (seconds from the cut); --time: cold and warm `ready` times;
 * --home=LEVEL: in the hero's own herb garden of that level;
 * --measure: where the left fist and the sickle go in one stroke; --src: another checkout's afk/ */
'use strict';
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url');
const pw = require(path.join(process.env.USERPROFILE, 'c0nan666/tools/tests/node_modules/playwright'));
const args = process.argv.slice(2), opt = (n, d) => { const a = args.find((x) => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : d; }, has = (n) => args.includes('--' + n);
const out = path.resolve(opt('out', 'shots/plants')), SRC = path.resolve(opt('src', path.join(__dirname, '../../afk')));
const phone = has('phone'), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), ALL = []; for (const k of ['herb', 'fibre']) for (let t = 1; t <= 12; t++) ALL.push(k + t);
const CLS = opt('cls', 'warden').split(','), NODES = opt('nodes', ALL.join()).split(',');
let BR = null;   // (closed whatever happens: one left open fills the graphics card)
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = BR = await pw.chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--window-position=-1608,228', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'].concat(has('fps') ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []) });
  const c = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1600, height: 900 } });
  const p = await c.newPage(); p.on('console', (m) => { if (/deprecated/.test(m.text())) return; if (m.type() === 'error' || m.type() === 'warning') console.log('  [' + m.type() + '] ' + m.text().slice(0, 600)); }); p.on('pageerror', (e) => console.log('  [pageerror] ' + (e.stack || e).slice(0, 600)));
  const open = async () => { await p.goto(pathToFileURL(path.join(SRC, 'index.html')).href); await p.waitForFunction(() => !!(window.__afk && __afk.scene && __afk.ui), null, { timeout: 30000 }); };
  const go = (cls, node) => p.evaluate(([cls, node, home]) => {
    if (cls) { __afk.newGame({ name: 'Gatherer', cls }); if (AFK.guideHide) AFK.guideHide(__afk.state, true); } const S = __afk.state, t = +node.replace(/\D+/, ''); S.hero.lvl = Math.max(S.hero.lvl, 90); for (const k in S.trades) S.trades[k].lvl = 20 + (t > 5 ? 70 : 0); S.tools.sickle = Math.max(t, 1); S.house.garden = home;
    AFK.clearTasks(S); const r = AFK.setTask(S, { type: 'gather', node }); if (!r.ok) throw new Error(r.why); }, [cls, node, +opt('home', 0)]);
  const ready = (node) => p.waitForFunction((node) => { const i = __afk.scene.info(); return i.sceneryReady && !i.heroPending && i.hero && i.hero.ready && i.heroBody !== 'dc3d' && i.work && i.work.pose === 'herbalism' && i.work.blend >= 1 && i.work.table && (!i.place || !!i.place.extra.here && !i.place.hero.walk && !!__afk.scene.scene.getObjectByName('afkPlants:bed:' + node)) && (!i.plants || (i.plants.plant === node && i.plants.shown)); }, node, { timeout: 60000, polling: 30 });
  await open();
  if (has('time')) {
    for (let k = 0; k < 3; k++) { await go('warden', NODES[0]); await p.evaluate(() => __afk.save()); await open(); const t = await p.evaluate(() => new Promise((res) => { const f = () => { const i = __afk.scene.info(); if (i.sceneryReady && i.region === 'afkHerbs') return res([performance.now(), i.scenery.buildMs, i.scenery.maxStepMs]); setTimeout(f, 10); }; f(); })); console.log('cold: ready ' + t[0].toFixed(0) + ' ms after the page began, build ' + t[1] + ' ms, longest step ' + t[2]); }
    for (let k = 0; k < 3; k++) { await p.evaluate(() => { AFK.clearTasks(__afk.state); AFK.setTask(__afk.state, { type: 'gather', node: 'ore1' }); }); await p.waitForFunction(() => __afk.scene.info().region === 'construct' && __afk.scene.info().sceneryReady, null, { timeout: 60000 }); await sleep(1200); await go(null, NODES[k % NODES.length]); const t = await p.evaluate(() => new Promise((res) => { let last = performance.now(), top = 0; const f = () => { const n = performance.now(); top = Math.max(top, n - last); last = n; const i = __afk.scene.info(); if (i.region === 'afkHerbs' && i.sceneryReady) return res([i.scenery.buildMs, i.scenery.maxStepMs, top]); requestAnimationFrame(f); }; f(); })); console.log('warm: build ' + t[0] + ' ms, longest step ' + t[1] + ', longest frame ' + t[2].toFixed(0)); }
  }
  for (const cls of CLS) {
    let first = true;
    for (const node of NODES) {
      const t0 = Date.now(); await go(first ? cls : null, node); first = false; await ready(node); const ms = Date.now() - t0;
      if (has('fps')) { const f = await p.evaluate(() => new Promise((res) => { let n = 0, t0 = 0; const f = (t) => { if (!t0) t0 = t; else n++; if (t - t0 > 2500) return res([(t - t0) / n, __afk.scene.info().renderer]); requestAnimationFrame(f); }; setTimeout(() => requestAnimationFrame(f), 2500); })); console.log(cls + ' ' + node + ': ' + f[0].toFixed(2) + ' ms a frame', JSON.stringify(f[1])); }
      if (has('measure')) console.log(cls, JSON.stringify(await p.evaluate(() => new Promise((res) => { const o = {}, s = __afk.scene, t0 = performance.now(); const f = () => { const w = s.info().work, K = (s.heroFig || {}).afkWork || {}, v = new THREE.Vector3(), q = new THREE.Quaternion(), r = (x) => x.toArray().map((n) => +n.toFixed(3)); if (w && w.t != null && K.tool) { const a = r(K.gL.getWorldPosition(v)), d = r(v.set(0, 1, 0).applyQuaternion(K.gL.getWorldQuaternion(q))), b = r(K.tool.g.localToWorld(v.fromArray(K.tool.tip))); o[(Math.round(w.t * 5) / 5).toFixed(1)] = { fist: a, up: d, tip: b }; } if (performance.now() - t0 > 5000) res({ hero: r(s.heroFig.h.object3D.position), rot: s.heroFig.h.object3D.rotation.y, key: s.camera.position.toArray(), tip: w.tip, o }); else requestAnimationFrame(f); }; f(); }))));
      if (has('noshot')) continue;
      if (has('close') || has('hand')) await p.evaluate(([hand, o]) => { const v = new THREE.Vector3(); __afk.scene.heroFig.afkWork.gL.getWorldPosition(v); __afk.scene.camHold = Object.assign(hand ? { cx: v.x, cz: v.z, ly: v.y, D: 0.7, yaw: 0.5 } : { cx: 0.35, cz: 0.05, ly: 0.2, D: 1.3, yaw: 0.35 }, o); }, [has('hand'), JSON.parse(opt('cam', '{}'))]);
      await sleep(+opt('wait', 900));
      const t = +opt('t', '0.0'); await p.waitForFunction((t) => { const w = __afk.scene.info().work, l = window.__lt; window.__lt = w.t; return l != null && l < t && w.t >= t; }, t, { timeout: 20000, polling: 'raf' });
      const f = path.join(out, opt('name', '') + (phone ? 'phone_' : '') + (has('close') ? 'close_' : has('hand') ? 'hand_' : '') + cls + '_' + node.replace(/(\D+)(\d)$/, '$10$2') + '.png');
      await p.locator('#stage').screenshot({ path: f }); await p.evaluate(() => { __afk.scene.camHold = null; });
      console.log(cls, node, ms + ' ms', JSON.stringify(await p.evaluate(() => { const i = __afk.scene.info(); return { fps: i.fps, tri: i.renderer.triangles, calls: i.renderer.calls, lights: i.lights, plants: i.plants }; })));
    }
  }
  await b.close();
})().catch(async (e) => { console.error(e); if (BR) await BR.close().catch(() => 0); process.exit(1); });
