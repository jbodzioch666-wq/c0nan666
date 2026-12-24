/* Depthcrawl AFK - tools/afk-motion/harness.js: the game's page in headed Chromium with its clock in our hands.
 * The page's requestAnimationFrame is ours (addInitScript): frames run only when step(page, dt) asks, each with exactly
 * dt seconds, so a stroke can be shot moment by moment and measured the same way twice.
 * Playwright from %USERPROFILE%/c0nan666/tools/tests/node_modules; the window on the left monitor (DC_TEST_POS). */
'use strict';
const path = require('path');
const { pathToFileURL } = require('url');
const pw = require(path.join(process.env.USERPROFILE || '', 'c0nan666/tools/tests/node_modules/playwright'));
const URL = pathToFileURL(path.join(__dirname, '..', '..', 'afk', 'index.html')).href;
const POS = process.env.DC_TEST_POS || '-1608,228';
const CLASSES = ['warden', 'reaver', 'vow', 'stalker', 'pyro', 'purse', 'hex', 'lantern'];   // human, half-orc, dwarf, wood elf, gnome, halfling, tiefling, dragonborn
const PEOPLE = { warden: 'Human', reaver: 'Half-Orc', vow: 'Dwarf', stalker: 'Wood Elf', pyro: 'Gnome', purse: 'Halfling', hex: 'Tiefling', lantern: 'Dragonborn' };

async function open(o) {
  o = o || {};
  const browser = await pw.chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--mute-audio', '--window-position=' + POS, '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling'] });
  const ctx = await browser.newContext({ viewport: { width: o.w || 1600, height: o.h || 900 }, deviceScaleFactor: o.dsf || 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript((flags) => {
    Object.assign(window, flags || {});
    // work3d's update timed (window.__wk = { ms, n }): its driver is wrapped as the scene makes it
    let AW; window.__wk = { ms: 0, n: 0 };
    Object.defineProperty(window, 'AFKWork', { configurable: true, get() { return AW; }, set(v) {
      AW = v; const mk = v.create; v.create = function (o) { const d = mk(o), up = d.update; d.update = function () { const t = performance.now(); const r = up.apply(d, arguments); window.__wk.ms += performance.now() - t; window.__wk.n++; return r; }; return d; };
    } });
    const q = []; let now = 1000; window.__held = false;
    const real = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => { if (window.__held) { q.push(cb); return 0; } return real(cb); };
    // run one frame of dt seconds (the page's loop reads the time it is given)
    window.__frame = (dt) => { now += dt * 1000; const l = q.splice(0); l.forEach((cb) => cb(now)); };
    window.__hold = () => { window.__held = true; return new Promise((res) => real((t) => { now = t; res(); })); };
  }, o.flags || null);
  await page.goto(URL);
  await page.waitForFunction(() => !!(window.__afk && window.__afk.scene && window.__afk.ui), null, { timeout: 60000 });
  return { browser, page, errors };
}
// a hero of that class felling a tree, the work look built and the motion running (the page's own clock still on)
async function chop(page, cls) {
  await page.evaluate((cls) => {
    if (window.__held) { window.__held = false; window.__frame(0.016); }   // (the page's own clock on again)
    localStorage.clear(); __afk.newGame({ name: 'Chop', cls }); const S = __afk.state;
    if (AFK.guideHide) AFK.guideHide(S, true);
    for (const t in S.trades) S.trades[t].lvl = 20;
    S.bag.log1 = 5; __afk.timeScale = 1;
    AFK.clearTasks(S); const r = AFK.setTask(S, { type: 'gather', node: 'log1' }); if (!r.ok) throw new Error('task ' + r.why);
    __afk.ui.page('woodcutting');
  }, cls);
  await page.waitForFunction(() => { const i = __afk.scene.info(); return i.sceneryReady && i.hero && i.hero.ready && !i.heroPending && i.heroBody && i.heroBody === (AFKBody.BODIES[__afk.state.cls] || {}).bare && i.look && i.look.work === 'woodcutting' && i.work && i.work.pose === 'woodcutting' && i.work.blend >= 1 && i.work.tool && i.work.tool.art; }, null, { timeout: 90000, polling: 50 });
  await page.waitForFunction(() => window.__afkOldChop || __afk.scene.info().work.table, null, { timeout: 30000, polling: 50 });   // (the elbow table made and eased in)
  await page.waitForTimeout(400);
}
// the same for any trade: a hero of that class at that work, its clip loaded and its first stroke's elbows made
const TASKS = { mining: { type: 'gather', node: 'ore1' }, woodcutting: { type: 'gather', node: 'log1' }, herbalism: { type: 'gather', node: 'herb1' }, fishing: { type: 'gather', node: 'fish1' }, skinning: { type: 'gather', node: 'skin1' },
  smithing: { type: 'craft', recipe: 'bar1' }, woodworking: { type: 'craft', recipe: 'plank1' }, leatherworking: { type: 'craft', recipe: 'leather1' }, tailoring: { type: 'craft', recipe: 'cloth1' }, alchemy: { type: 'craft', recipe: 'pot1' },
  cooking: { type: 'craft', recipe: 'food1' }, enchanting: { type: 'craft', recipe: 'ench_weapon_1' }, jewelcrafting: { type: 'craft', recipe: 'ring1' } };
async function work(page, cls, tr) {
  await page.evaluate(([cls, tr, task]) => {
    if (window.__held) { window.__held = false; window.__frame(0.016); }
    window.__afkOldChop = false; localStorage.clear(); __afk.newGame({ name: 'Work', cls }); const S = __afk.state; if (AFK.guideHide) AFK.guideHide(S, true);
    for (const t in S.trades) S.trades[t].lvl = 20;
    for (const k of ['ore1', 'log1', 'skin1', 'fibre1', 'fish1', 'herb1', 'ess1', 'fang', 'bar1', 'gem1']) S.bag[k] = 500;
    __afk.timeScale = 1; AFK.clearTasks(S); const r = AFK.setTask(S, task); if (!r.ok) throw new Error('task ' + r.why); __afk.ui.page(tr);
  }, [cls, tr, TASKS[tr]]);
  await page.waitForFunction((tr) => { const i = __afk.scene.info(); return i.sceneryReady && i.hero && i.hero.ready && !i.heroPending && i.heroBody && i.heroBody === (AFKBody.BODIES[__afk.state.cls] || {}).bare && i.look && i.look.work === tr && i.work && i.work.pose === tr && i.work.blend >= 1 && i.work.tool && i.work.tool.art; }, tr, { timeout: 90000, polling: 50 });
  await page.waitForFunction((tr) => !AFKWork.TRADES[tr].clip || __afk.scene.info().work.table, tr, { timeout: 30000, polling: 50 });
  await page.waitForTimeout(400);
}
// from here on frames run only by step()
async function hold(page) { await page.evaluate(() => window.__hold()); }
async function step(page, dt, n) { await page.evaluate(([dt, n]) => { for (let i = 0; i < n; i++) window.__frame(dt); }, [dt, n || 1]); }
// step until the stroke clock (work3d's stat.t, seconds around the impact) passes `t` going up; returns the t reached
async function seek(page, t, dt) {
  return page.evaluate(([t, dt]) => {
    let last = __afk.scene.info().work.t, n = 0;
    for (; n < 4000; n++) { window.__frame(dt); const now = __afk.scene.info().work.t; if (last < t && now >= t) return now; last = now; }
    throw new Error('seek: the stroke clock never passed ' + t);
  }, [t, dt || 1 / 240]);
}
module.exports = { open, chop, work, TASKS, hold, step, seek, CLASSES, PEOPLE, URL };
