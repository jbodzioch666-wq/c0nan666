#!/usr/bin/env node
/* Depthcrawl AFK - browser tests (Playwright, real Chromium, headed on the GPU).
 *   node afk/test/browser.test.js [--only=name,name] [--shots=DIR] [--soft]
 * Playwright comes from %USERPROFILE%/c0nan666/tools/tests/node_modules (never npm install it here).
 * The window opens on the left monitor (--window-position=-1608,228; DC_TEST_POS overrides). --soft: software GL, headless.
 * Screenshots go to --shots (default: %TEMP%/afk-shots). Exit code 1 on any failure. Waits are on game state, not frames. */
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const argv = process.argv.slice(2);
const opt = (n) => { const a = argv.find(x => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : null; };
const SOFT = argv.includes('--soft');
const ONLY = opt('only') ? opt('only').split(',') : null;
const POS = process.env.DC_TEST_POS || '-1608,228';
const SHOTS = opt('shots') || path.join(process.env.TEMP || process.env.TMP || '.', 'afk-shots');
const URL = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const KEY = 'depthcrawl-afk';
fs.mkdirSync(SHOTS, { recursive: true });

let pw;
try { pw = require(path.join(process.env.USERPROFILE || '', 'c0nan666/tools/tests/node_modules/playwright')); }
catch (e) { console.error('Playwright not found in %USERPROFILE%/c0nan666/tools/tests/node_modules'); process.exit(2); }

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const K = SOFT ? 3 : 1;
function check(c, msg) { if (!c) throw new Error(msg); }
const results = [], notes = [];
const cases = [];
function test(name, fn) { cases.push({ name, fn }); }

let browser, ctx, page, errors = [];
async function newPage(o) {
  const c = await browser.newContext(Object.assign({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 }, o || {}));
  const p = await c.newPage();
  p.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  p.on('pageerror', (e) => errors.push('pageerror: ' + (e && e.message || e)));
  return { c, p };
}
const shot = (p, name) => p.screenshot({ path: path.join(SHOTS, name + '.png') });
async function waitFn(p, fn, arg, ms) { return p.waitForFunction(fn, arg, { timeout: (ms || 30000) * K, polling: 50 }); }
// the hero and (in a fight) the foe built and standing in a finished place
async function waitStage(p, foe) {
  await waitFn(p, (foe) => {
    const i = window.__afk && window.__afk.scene && window.__afk.scene.info();
    if (!i || !i.sceneryReady || !i.hero || !i.hero.ready || i.heroPending || i.hero.model === 'pending') return false;
    return !foe || (i.foe && i.foe.ready && i.foe.model !== 'pending');
  }, foe, 60000);
}
// a hero of level lvl in Fine gear of tier t, full health, plenty of food
async function prep(p, lvl, t) {
  await p.evaluate(([lvl, t]) => {
    const S = __afk.state, A = AFK, D = AFK_DATA, K = D.CLASSES[S.cls];
    S.hero.lvl = lvl; S.hero.xp = 0;
    const bases = { weapon: K.weapon, offhand: K.offhand, head: 'helm', chest: 'hauberk', legs: 'greaves', hands: 'gloves', feet: 'boots' };
    for (const sl in bases) S.gear[sl] = A.makeItem(S, bases[sl], t, sl === 'weapon' ? 2 : 1);
    S.bag['food' + t] = 40;
    const st = A.heroStats(S); S.hero.hp = st.maxHp; S.hero.mana = st.maxMana;
  }, [lvl, t]);
}

// the page loaded (a test run alone with --only starts on a blank page)
async function ensure() {
  if (page.url() === URL && await page.evaluate(() => !!(window.__afk && window.__afk.scene))) return;
  await page.goto(URL);
  await waitFn(page, () => !!(window.__afk && window.__afk.scene && window.__afk.ui));
  await page.evaluate(() => { if (!__afk.state) __afk.newGame({ name: 'Boot', people: 'human', cls: 'warden' }); });
}

// ------------------------------------------------------------------ tests
test('newgame', async () => {
  await page.goto(URL);
  await page.evaluate((k) => localStorage.removeItem(k), KEY);
  await page.reload();
  await waitFn(page, () => !document.querySelector('#newgame').classList.contains('hidden') && document.querySelectorAll('#newgame .opt').length === 7);
  await waitFn(page, () => { const i = document.querySelector('#ngPortrait img'); return i && !document.querySelector('#ngPortrait').classList.contains('loading'); }, null, 60000);
  await shot(page, '01-newgame');
  // pick the Pyromancer and the Dwarf, check the picks show
  await page.click('[data-cls="pyro"]'); await page.click('[data-people="dwarf"]');
  check(await page.$eval('[data-cls="pyro"]', b => b.classList.contains('on')), 'class pick not shown');
  await page.click('[data-cls="warden"]'); await page.click('[data-people="human"]');
  await page.fill('#ngName', 'Tester');
  await page.click('#ngStart');
  await waitFn(page, () => document.querySelector('#newgame').classList.contains('hidden') && __afk.state && __afk.state.name === 'Tester');
});

for (const cls of ['warden', 'purse', 'pyro', 'stalker']) {
  test('class-' + cls, async () => {
  await ensure();
    await page.evaluate((cls) => { __afk.newGame({ name: 'T-' + cls, people: cls === 'purse' ? 'dwarf' : cls === 'stalker' ? 'orc' : 'human', cls }); __afk.timeScale = 1; }, cls);
    await waitStage(page, true);
    const i0 = await page.evaluate(() => __afk.scene.info());
    check(i0.hero.model !== 'pending' && i0.foe.model !== 'pending', 'figures not built: ' + JSON.stringify([i0.hero, i0.foe]));
    await page.evaluate(() => { __afk.timeScale = 3; });
    const t0 = Date.now();
    await waitFn(page, () => (__afk.scene.info().counts.foeDeath || 0) >= 1, null, 60000);
    const i = await page.evaluate(() => __afk.scene.info());
    check((i.counts.hit || 0) + (i.counts.crit || 0) > 0, 'no hits reached the scene');
    check(i.counts.swing > 0 && i.counts.spawn >= 1, 'no swings / spawn in the scene');
    if (cls === 'pyro') check(i.counts.cast > 0, 'the Pyromancer never cast');
    notes.push(cls + ': first kill after ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s at x3; hero ' + i0.hero.model + ', foe ' + i0.foe.name + ' (' + i0.foe.model + (i0.foe.kit ? ' ' + i0.foe.kit : '') + ')');
    await page.evaluate(() => { __afk.timeScale = 1; });
  });
}

const ZONES = [['bramblewood', 'warden', 4, 1], ['delvings', 'purse', 9, 2], ['fen', 'pyro', 14, 3], ['barrows', 'stalker', 19, 4]];
for (const [zone, cls, lvl, tier] of ZONES) {
  test('zone-' + zone, async () => {
  await ensure();
    await page.evaluate(([zone, cls]) => { __afk.newGame({ name: 'Z-' + zone, people: 'human', cls }); }, [zone, cls]);
    await prep(page, lvl, tier);
    await page.evaluate((zone) => { AFK.setTask(__afk.state, { type: 'fight', zone, elite: 'never' }); __afk.timeScale = 1; }, zone);
    await waitFn(page, (zone) => __afk.scene.info().ctx.zone === zone, zone);
    await waitStage(page, true);
    // wait for the foe to stand and a crit number to show, then shoot at once (the hero mid-blow)
    await waitFn(page, () => __afk.view().phase === 'fight', null, 20000);
    await page.evaluate(() => { document.querySelectorAll('.fnum').forEach(e => e.remove()); });
    // (at x2 until a crit is up, then x1 for the shot: a Shieldwarden's crits are rare)
    await page.evaluate(() => { __afk.timeScale = 2; });
    await waitFn(page, () => { const c = document.querySelector('.fnum.crit'); const ok = c && parseFloat(c.style.opacity || '1') > 0.9; if (ok) __afk.timeScale = 1; return ok; }, null, 120000);
    await sleep(320);   // (past the white hit flash, the number still up)
    await shot(page, '02-zone-' + zone);
    const i = await page.evaluate(() => __afk.scene.info());
    check(i.region === { bramblewood: 'beast', delvings: 'dungeon', fen: 'swamp', barrows: 'undead' }[zone], 'wrong region ' + i.region);
    notes.push(zone + ': foe ' + (i.foe ? i.foe.name + ' (' + i.foe.model + ')' : '(fallen)') + ', camera ' + i.camD + ', ' + i.renderer.calls + ' calls, ' + i.renderer.triangles + ' tris');
  });
}

test('elite', async () => {
  await ensure();
  await page.evaluate(() => { __afk.newGame({ name: 'Elite', people: 'orc', cls: 'warden' }); });
  await prep(page, 6, 2);
  await page.evaluate(() => { AFK.setTask(__afk.state, { type: 'fight', zone: 'bramblewood', elite: 'only' }); });
  await waitStage(page, true);
  await waitFn(page, () => __afk.view().phase === 'fight', null, 20000);
  await sleep(1500);
  const v = await page.evaluate(() => __afk.view());
  check(v.foe && v.foe.elite, 'no elite');
  check(await page.$eval('#foeBar', e => e.classList.contains('elite')), 'elite tag not shown');
  await shot(page, '03-elite');
});

test('trades', async () => {
  await ensure();
  await page.evaluate(() => { __afk.newGame({ name: 'Smith', people: 'dwarf', cls: 'warden' }); const S = __afk.state; S.bag.ore1 = 30; S.bag.fish1 = 20; AFK.setTask(S, { type: 'gather', node: 'ore1' }); __afk.timeScale = 2; });
  await waitFn(page, () => __afk.scene.info().region === 'construct');
  await waitStage(page, false);
  await waitFn(page, () => (__afk.scene.info().counts.gather || 0) >= 2, null, 30000);
  await page.click('[data-tab="trades"]');
  await sleep(400);
  await shot(page, '04-trade-mining');
  const n0 = await page.evaluate(() => __afk.state.bag.ore1);
  check(n0 > 30, 'mining gave no ore');
  // smithing a bar, then the work places of fishing and cooking
  for (const [task, region, name] of [[{ type: 'craft', recipe: 'bar1' }, 'afkSmithy', '05-trade-smithing'], [{ type: 'gather', node: 'fish1' }, 'swamp', '06-trade-fishing'], [{ type: 'craft', recipe: 'food1' }, 'afkCamp', '07-trade-cooking']]) {
    const before = await page.evaluate(() => (__afk.scene.info().counts.craft || 0) + (__afk.scene.info().counts.gather || 0));
    await page.evaluate((t) => { const r = AFK.setTask(__afk.state, t); if (!r.ok) throw new Error('task refused: ' + r.why); }, task);
    await waitFn(page, (r) => __afk.scene.info().region === r && __afk.scene.info().sceneryReady, region, 60000);
    await waitFn(page, (b) => (__afk.scene.info().counts.craft || 0) + (__afk.scene.info().counts.gather || 0) > b, before, 30000);
    await sleep(500);
    await shot(page, name);
  }
  // the queue: two tasks, the second cancelled from the panel
  await page.evaluate(() => { AFK.queueTask(__afk.state, { type: 'gather', node: 'ore1', count: 5 }); __afk.ui.refresh(); });
  await waitFn(page, () => document.querySelectorAll('#queue .q').length === 2);
  await page.click('#queue [data-act="cancel"][data-i="1"]');
  await waitFn(page, () => __afk.state.tasks.length === 1 && document.querySelectorAll('#queue .q').length === 1);
  await page.evaluate(() => { __afk.timeScale = 1; });
});

test('hero-panel', async () => {
  await ensure();
  await page.evaluate(() => { __afk.newGame({ name: 'Brenna', people: 'human', cls: 'stalker' }); });
  await prep(page, 12, 3);
  await page.evaluate(() => {
    const S = __afk.state;
    for (const [b, t, r] of [['helm', 3, 3], ['bow', 3, 4], ['boots', 2, 2], ['hauberk', 3, 0], ['quiver', 3, 2]]) S.items.push(AFK.makeItem(S, b, t, r));
    S.coins = 1234; AFK.setTask(S, { type: 'fight', zone: 'fen' });
  });
  await waitStage(page, true);
  await page.click('[data-tab="hero"]');
  await sleep(300);
  await page.hover('.gear .slot [data-item]');
  await sleep(200);
  check(await page.$eval('#tip', e => !e.classList.contains('hidden') && e.textContent.length > 10), 'no item tooltip');
  await shot(page, '08-hero-panel');
  await page.click('[data-tab="bag"]');
  await sleep(300);
  await page.hover('.items .irow [data-item]');
  await sleep(200);
  await shot(page, '09-bag-panel');
  // wear an item from the bag, sell one, salvage one
  const r = await page.evaluate(() => { const S = __afk.state; return { n: S.items.length, coins: S.coins }; });
  await page.click('.items .irow button[data-act="sell"]');
  await waitFn(page, (n) => __afk.state.items.length === n - 1, r.n);
  await page.click('.items .irow button[data-act="salvage"]');
  await waitFn(page, (n) => __afk.state.items.length === n - 2, r.n);
  check(await page.evaluate((c) => __afk.state.coins > c, r.coins), 'selling gave no coins');
  await page.click('[data-tab="log"]');
  await sleep(300);
});

test('save-reload', async () => {
  await ensure();
  await page.evaluate(() => { __afk.timeScale = 4; });
  await sleep(4000);
  const a = await page.evaluate(() => { __afk.save(); const S = __afk.state; return { name: S.name, lvl: S.hero.lvl, kills: S.stats.kills, coins: S.coins, items: S.items.length, task: JSON.stringify(S.tasks[0] && S.tasks[0].zone) }; });
  await page.reload();
  await waitFn(page, () => !!(window.__afk && __afk.state));
  const b = await page.evaluate(() => { const S = __afk.state; return { name: S.name, lvl: S.hero.lvl, kills: S.stats.kills, coins: S.coins, items: S.items.length, task: JSON.stringify(S.tasks[0] && S.tasks[0].zone) }; });
  check(a.name === b.name && a.lvl === b.lvl && a.items === b.items && a.task === b.task && b.kills >= a.kills && b.coins >= a.coins, 'state changed over a reload: ' + JSON.stringify([a, b]));
  await page.evaluate(() => { __afk.timeScale = 1; });
});

test('offline', async () => {
  await ensure();
  await page.evaluate(() => { __afk.newGame({ name: 'Away', people: 'human', cls: 'warden' }); });
  await prep(page, 3, 1);
  await page.evaluate(() => { AFK.setTask(__afk.state, { type: 'fight', zone: 'bramblewood' }); AFK.queueTask(__afk.state, { type: 'gather', node: 'ore1', count: 20 }); __afk.save(); });
  const before = await page.evaluate(() => ({ kills: __afk.state.stats.kills, lvl: __afk.state.hero.lvl }));
  await page.evaluate(() => __afk.awayFor(2 * 3600));
  await waitFn(page, () => !!(window.__afk && __afk.lastOffline) && !document.querySelector('#modal').classList.contains('hidden'));
  const s = await page.evaluate(() => __afk.lastOffline);
  check(s.seconds > 7000 && s.summary.kills > 10, 'offline summary too small: ' + JSON.stringify({ secs: s.seconds, kills: s.summary.kills }));
  check(await page.$eval('#modal', e => /While you were away/.test(e.textContent) && /Foes slain/.test(e.textContent)), 'offline modal text');
  await sleep(500);
  await shot(page, '10-offline');
  notes.push('offline 2 h: ' + s.summary.kills + ' kills, +' + s.summary.xp + ' XP, level ' + s.summary.lvlFrom + ' -> ' + s.summary.lvlTo + ', ' + s.summary.coins + ' coins, ' + s.summary.items.length + ' items');
  await page.click('#modal [data-m="close"]');
});

test('fps', async () => {
  await ensure();
  await page.evaluate(() => { __afk.newGame({ name: 'Fps', people: 'human', cls: 'pyro' }); });
  await prep(page, 13, 3);
  await page.evaluate(() => { AFK.setTask(__afk.state, { type: 'fight', zone: 'fen' }); __afk.timeScale = 1; });
  await waitStage(page, true);
  await sleep(1500);
  const samples = [];
  for (let i = 0; i < 6; i++) { await sleep(1000); samples.push(await page.evaluate(() => __afk.scene.info().fps)); }
  const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
  notes.push('fps (Sunken Fen, Pyromancer, 1600x900): ' + samples.join(', ') + ' (avg ' + avg.toFixed(1) + ')');
  check(avg > 20, 'fps too low: ' + avg);
});

test('phone', async () => {
  await ensure();
  const save = await page.evaluate(() => { __afk.save(); return localStorage.getItem('depthcrawl-afk'); });
  const { c, p } = await newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await c.addInitScript(([k, v]) => { if (!sessionStorage.getItem('s')) { localStorage.setItem(k, v); sessionStorage.setItem('s', 1); } }, [KEY, save]);
  await p.goto(URL);
  await waitFn(p, () => !!(window.__afk && __afk.state));
  await p.evaluate(() => { if (!document.querySelector('#modal').classList.contains('hidden')) __afk.ui.closeModal(); });
  await waitStage(p, true);
  await sleep(2500);
  await p.screenshot({ path: path.join(SHOTS, '11-phone.png') });
  await p.evaluate(() => window.scrollTo(0, 500));
  await p.click('[data-tab="trades"]');
  await sleep(300);
  await p.screenshot({ path: path.join(SHOTS, '12-phone-trades.png') });
  await c.close();
});

// ------------------------------------------------------------------ run
(async () => {
  // (a window covered by others on the desk must still draw at full rate: no occlusion throttling)
  const args = ['--ignore-gpu-blocklist', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'];
  if (SOFT) args.push('--use-angle=swiftshader', '--enable-unsafe-swiftshader');
  else args.push('--window-position=' + POS);
  browser = await pw.chromium.launch({ headless: SOFT, args });
  ({ c: ctx, p: page } = await newPage());
  let fail = 0;
  for (const t of cases) {
    if (ONLY && !ONLY.some(o => t.name.startsWith(o))) continue;
    const e0 = errors.length, t0 = Date.now();
    try {
      await t.fn();
      if (errors.length > e0) throw new Error('console errors: ' + errors.slice(e0).join(' | '));
      results.push(['PASS', t.name, Date.now() - t0]);
    } catch (e) {
      fail++; results.push(['FAIL', t.name, Date.now() - t0, e.message.split('\n')[0]]);
      try { await shot(page, 'fail-' + t.name); } catch (er) { /* ignore */ }
    }
    console.log(results[results.length - 1].join('  '));
  }
  await browser.close();
  console.log('\n' + notes.join('\n'));
  console.log('\n' + results.filter(r => r[0] === 'PASS').length + ' passed, ' + fail + ' failed. Screenshots: ' + SHOTS);
  process.exit(fail ? 1 : 0);
})();
