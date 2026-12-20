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
// src/icons.js is optional (another job makes it): while it is missing, its failed load is not an error
const NO_ICONS = !fs.existsSync(path.join(__dirname, '..', 'src', 'icons.js'));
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
  p.on('console', (m) => { if (m.type() === 'error' && !(NO_ICONS && /Failed to load resource/.test(m.text()))) errors.push('console: ' + m.text()); });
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
  await page.click('[data-cls="pyro"]'); await page.click('[data-people="dwarf"]');
  check(await page.$eval('[data-cls="pyro"]', b => b.classList.contains('on')), 'class pick not shown');
  check(await page.$eval('#ngSum', e => /Dwarf Pyromancer/.test(e.textContent) && /Kindling/.test(e.textContent)), 'perk summary not shown');
  await waitFn(page, () => { const i = document.querySelector('#ngPortrait img'); return i && !document.querySelector('#ngPortrait').classList.contains('loading'); }, null, 60000);
  await shot(page, '01-newgame');
  await page.click('[data-cls="warden"]'); await page.click('[data-people="human"]');
  await page.fill('#ngName', 'Tester');
  await page.click('#ngStart');
  await waitFn(page, () => document.querySelector('#newgame').classList.contains('hidden') && __afk.state && __afk.state.name === 'Tester');
  // the three columns are there and the page does not scroll
  await waitFn(page, () => document.querySelectorAll('#nav .nv').length === 8);
  const lay = await page.evaluate(() => ({ nav: document.querySelectorAll('#nav .nv').length, sh: document.documentElement.scrollHeight, h: innerHeight, inv: document.querySelector('#inv').offsetWidth, card: document.querySelector('#taskCard').textContent }));
  check(lay.nav === 8, 'nav rows ' + lay.nav);
  check(lay.sh <= lay.h, 'the page scrolls: ' + lay.sh + ' > ' + lay.h);
  check(lay.inv > 300, 'right column missing');
  check(/Bramblewood/.test(lay.card), 'task card: ' + lay.card);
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
    if (cls === 'pyro') {
      check(i.counts.cast > 0, 'the Pyromancer never cast');
      check(await page.$eval('#hMana', e => e.style.display !== 'none'), 'mana bar hidden for the Pyromancer');
    } else check(await page.$eval('#hMana', e => e.style.display === 'none'), 'mana bar shown for a non-caster');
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
    await page.evaluate((zone) => { AFK.setTask(__afk.state, { type: 'fight', zone, elite: 'never' }); __afk.timeScale = 1; __afk.ui.page('combat'); }, zone);
    await waitFn(page, (zone) => __afk.scene.info().ctx.zone === zone, zone);
    await waitStage(page, true);
    await waitFn(page, () => __afk.view().phase === 'fight', null, 20000);
    await page.evaluate(() => { document.querySelectorAll('.fnum').forEach(e => e.remove()); });
    await page.evaluate(() => { __afk.timeScale = 2; });
    await waitFn(page, () => { const c = document.querySelector('.fnum.crit'); const ok = c && parseFloat(c.style.opacity || '1') > 0.9; if (ok) __afk.timeScale = 1; return ok; }, null, 120000);
    await sleep(320);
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
  check(await page.$eval('#taskCard', e => e.classList.contains('elite') && /Elite/.test(e.textContent)), 'elite not shown on the task card');
  await shot(page, '03-elite');
});

test('nav', async () => {
  await ensure();
  for (const [p, name] of [['mining', 'Mining'], ['fishing', 'Fishing'], ['smithing', 'Smithing'], ['cooking', 'Cooking'], ['combat', 'Combat'], ['hero', 'Hero'], ['merchant', 'Merchant'], ['records', 'Records']]) {
    await page.click('#nav [data-page="' + p + '"]');
    await waitFn(page, ([p, name]) => document.querySelector('#nav .nv.on') && document.querySelector('#nav .nv.on').getAttribute('data-page') === p && document.querySelector('#page h2') && document.querySelector('#page h2').textContent.indexOf(name) >= 0, [p, name], 5000);
  }
  // a level that opens something marks the nav row; visiting the page clears it
  await page.evaluate(() => { __afk.ui.page('hero'); __afk.ui.events([{ type: 'tradeLevel', trade: 'mining', level: 5 }]); });
  await waitFn(page, () => !!document.querySelector('#nav [data-page="mining"] .new'), null, 3000);
  await page.click('#nav [data-page="mining"]');
  await waitFn(page, () => !document.querySelector('#nav [data-page="mining"] .new'), null, 3000);
});

test('trades', async () => {
  await ensure();
  await page.evaluate(() => { __afk.newGame({ name: 'Smith', people: 'dwarf', cls: 'warden' }); const S = __afk.state; S.bag.ore1 = 30; S.bag.fish1 = 20; S.trades.mining.lvl = 3; S.trades.mining.xp = 77; S.tools.pick = 2; __afk.timeScale = 2; });
  await page.click('#nav [data-page="mining"]');
  await page.click('#page [data-act="gather"][data-id="ore1"]');
  await waitFn(page, () => __afk.state.tasks[0] && __afk.state.tasks[0].node === 'ore1');
  await waitFn(page, () => __afk.scene.info().region === 'construct');
  await waitStage(page, false);
  await waitFn(page, () => (__afk.scene.info().counts.gather || 0) >= 2, null, 30000);
  check(await page.$eval('#taskCard', e => /Mine Copper Ore/i.test(e.textContent) && /done/.test(e.textContent) && /s each/.test(e.textContent)), 'task card for mining');
  await sleep(300);
  await shot(page, '04-mining');
  const n0 = await page.evaluate(() => __afk.state.bag.ore1);
  check(n0 > 30, 'mining gave no ore');
  for (const [pg, act, id, region, name] of [['smithing', 'craft', 'bar1', 'afkSmithy', '05-smithing'], ['fishing', 'gather', 'fish1', 'swamp', '06-fishing'], ['cooking', 'craft', 'food1', 'afkCamp', '07-cooking']]) {
    const before = await page.evaluate(() => (__afk.scene.info().counts.craft || 0) + (__afk.scene.info().counts.gather || 0));
    await page.click('#nav [data-page="' + pg + '"]');
    await page.click('#page [data-act="' + act + '"][data-id="' + id + '"]');
    await waitFn(page, (r) => __afk.scene.info().region === r && __afk.scene.info().sceneryReady, region, 60000);
    await waitFn(page, (b) => (__afk.scene.info().counts.craft || 0) + (__afk.scene.info().counts.gather || 0) > b, before, 30000);
    await sleep(500);
    await shot(page, name);
  }
  // the queue: a second task as a chip on the task card, removed with its x
  await page.click('#page [data-act="count"][data-n="5"]');
  await page.click('#page [data-act="qcraft"][data-id="food1"]');
  await waitFn(page, () => __afk.state.tasks.length === 2 && __afk.state.tasks[1].count === 5 && document.querySelectorAll('#taskCard .qchip').length === 1);
  await page.click('#taskCard [data-act="cancel"][data-i="1"]');
  await waitFn(page, () => __afk.state.tasks.length === 1 && document.querySelectorAll('#taskCard .qchip').length === 0);
  // Stop ends the task
  await page.click('#taskCard [data-act="cancel"][data-i="0"]');
  await waitFn(page, () => __afk.state.tasks.length === 0 && /No task/.test(document.querySelector('#taskCard').textContent));
  await page.evaluate(() => { __afk.timeScale = 1; });
});

test('combat-page', async () => {
  await ensure();
  await page.evaluate(() => { __afk.newGame({ name: 'Hunter', people: 'human', cls: 'stalker' }); });
  await prep(page, 3, 1);
  await page.click('#nav [data-page="combat"]');
  await waitFn(page, () => document.querySelectorAll('#page .foe').length === 6);
  check(await page.$eval('#page .cstats', e => /Health/.test(e.textContent) && /Damage \/ s/.test(e.textContent) && /Grilled Minnow/.test(e.textContent)), 'combat stats grid');
  check(await page.evaluate(() => document.querySelectorAll('#page .bands .chip').length === AFK_DATA.ZONES.length), 'band tabs');
  // hunt the giant spider (level 2) by its card
  await page.click('#page .foe[data-lvl="2"] [data-act="hunt-go"]');
  await waitFn(page, () => { const t = __afk.state.tasks[0]; return t && t.foeLvl === 2 && t.zone === 'bramblewood'; });
  await waitFn(page, () => document.querySelector('#page .foe[data-lvl="2"]').classList.contains('cur'));
  await waitStage(page, true);
  await waitFn(page, () => __afk.view().foe && __afk.view().foe.name === 'giant spider' && __afk.view().phase === 'fight', null, 30000);
  // the portraits come in
  await waitFn(page, () => document.querySelectorAll('#page .foe .pt img').length >= 4, null, 60000);
  await sleep(1500);
  await shot(page, '08-combat');
  // another band; the elite card queues elite:'only'
  await page.click('#page .bands [data-zone="delvings"]');
  await waitFn(page, () => /Old Delvings/.test(document.querySelector('#page .zhead').textContent));
  await page.click('#page .bands [data-zone="bramblewood"]');
  await page.click('#page .foe.elite [data-act="hunt-q"]');
  await waitFn(page, () => __afk.state.tasks.length === 2 && __afk.state.tasks[1].elite === 'only');
});

test('guide', async () => {
  await ensure();
  await page.evaluate(() => { __afk.newGame({ name: 'Guided', people: 'human', cls: 'warden' }); __afk.timeScale = 1; });
  await waitFn(page, () => /0 of 8/.test(document.querySelector('#guide').textContent) && /First blood/i.test(document.querySelector('#guide').textContent));
  await sleep(400);
  await shot(page, '09-guide');
  const c0 = await page.evaluate(() => __afk.state.coins);
  await page.evaluate(() => { __afk.timeScale = 4; });
  await waitFn(page, () => __afk.state.stats.kills >= 1, null, 60000);
  await page.evaluate(() => { __afk.timeScale = 1; });
  await waitFn(page, () => /1 of 8/.test(document.querySelector('#guide').textContent) && /Break the rock/i.test(document.querySelector('#guide').textContent), null, 5000);
  const c1 = await page.evaluate(() => __afk.state.coins);
  const reward = await page.evaluate(() => AFK_DATA.GUIDE[0].reward);
  check(c1 >= c0 + reward, 'guide paid no coins: ' + c0 + ' -> ' + c1);
  // Show me opens the goal's page; the story tab has the step
  await page.click('#guide [data-g="show"]');
  await waitFn(page, () => __afk.ui.st.page === 'mining');
  await page.click('#logTabs [data-log="story"]');
  await waitFn(page, () => /First steps: First blood/.test(document.querySelector('#logList').textContent));
  // Hide, then back
  await page.click('#guide [data-g="hide"]');
  await waitFn(page, () => document.querySelector('#guide').classList.contains('hidden') && __afk.state.guide.hidden);
  await page.evaluate(() => AFK.guideHide(__afk.state, false));
  await waitFn(page, () => !document.querySelector('#guide').classList.contains('hidden'));
});

test('log-tabs', async () => {
  await ensure();
  await page.evaluate(() => { __afk.timeScale = 4; AFK.setTask(__afk.state, { type: 'fight', zone: 'bramblewood' }); });
  await waitFn(page, () => __afk.state.stats.kills >= 2, null, 60000);
  await page.evaluate(() => { __afk.timeScale = 1; __afk.ui.events([{ type: 'gather', out: 'ore1', n: 1 }]); });
  await page.click('#logTabs [data-log="combat"]');
  const comb = await page.$$eval('#logList .ln', ls => ls.map(l => l.textContent));
  check(comb.length > 3 && !comb.some(t => /Copper Ore|Loot:/.test(t)), 'combat tab not filtered: ' + comb.slice(0, 5).join(' | '));
  await page.click('#logTabs [data-log="loot"]');
  const loot = await page.$$eval('#logList .ln', ls => ls.map(l => l.textContent));
  check(loot.length >= 1 && loot.every(t => /Loot|Smithed/.test(t)), 'loot tab not filtered: ' + loot.slice(0, 5).join(' | '));
  await page.click('#logTabs [data-log="trades"]');
  check(await page.$$eval('#logList .ln', ls => ls.length >= 1 && ls.every(l => /^\d\d:\d\d(\+\d|Made|Burnt|Smithed|\w+ reaches)/.test(l.textContent))), 'trades tab not filtered');
  await page.click('#logTabs [data-log="all"]');
  check(await page.$$eval('#logList .ln', ls => ls.length > 5), 'all tab');
});

test('bag', async () => {
  await ensure();
  await page.evaluate(() => { __afk.newGame({ name: 'Brenna', people: 'human', cls: 'stalker' }); });
  await prep(page, 12, 3);
  await page.evaluate(() => {
    const S = __afk.state;
    S.settings.autoEquip = false;
    S.gear.head = AFK.makeItem(S, 'helm', 2, 0);
    for (const [b, t, r] of [['helm', 3, 3], ['bow', 3, 4], ['boots', 2, 2], ['hauberk', 3, 0], ['quiver', 3, 2], ['sword', 3, 1], ['gloves', 3, 1]]) S.items.push(AFK.makeItem(S, b, t, r));
    S.bag.ore3 = 14; S.bag.bar2 = 6; S.bag.fish2 = 9; S.bag.hide = 12; S.bag.resin = 3;
    S.coins = 1234; AFK.setTask(S, { type: 'fight', zone: 'fen' });
    __afk.ui.invTab('bag');
  });
  await waitStage(page, true);
  await waitFn(page, () => document.querySelectorAll('#invBody .tile[data-item]').length === 7 && document.querySelectorAll('#invBody .tile[data-mat]').length >= 5);
  check(await page.$eval('#invBody', e => /Bag: 7 of 40/.test(e.textContent) && /Mythic/.test(e.textContent)), 'bag help line / legend');
  // click the Heroic helm: the popover, then Equip
  const helmId = await page.evaluate(() => __afk.state.items.find(i => i.base === 'helm').id);
  await page.click('#invBody .tile[data-item="' + helmId + '"]');
  await waitFn(page, () => !document.querySelector('#pop').classList.contains('hidden') && /Heroic/.test(document.querySelector('#pop').textContent));
  check(await page.$eval('#pop', e => /this is better/.test(e.textContent) && !!e.querySelector('[data-act="equip"]')), 'popover compare / equip');
  await sleep(200);
  await shot(page, '10-item-popover');
  await page.click('#pop [data-act="equip"]');
  await waitFn(page, (id) => __afk.state.gear.head.id === id && document.querySelector('#pop').classList.contains('hidden'), helmId);
  // sell from the popover; a material popover and its Use
  const n0 = await page.evaluate(() => __afk.state.items.length);
  const c0 = await page.evaluate(() => __afk.state.coins);
  await page.click('#invBody .tile[data-item]');
  await page.click('#pop [data-act="sell"]');
  await waitFn(page, (n) => __afk.state.items.length === n - 1, n0);
  check(await page.evaluate((c) => __afk.state.coins > c, c0), 'selling gave no coins');
  await page.click('#invBody .tile[data-mat="ore3"]');
  await waitFn(page, () => /Blacksteel Ore/.test(document.querySelector('#pop').textContent) && !!document.querySelector('#pop [data-act="usemat"]'));
  await page.click('#pop [data-act="usemat"]');
  await waitFn(page, () => __afk.ui.st.page === 'smithing');
  await shot(page, '11-bag');
  // equipment tab: the body layout, take a piece off
  await page.click('#invTabs [data-inv="equipment"]');
  await waitFn(page, () => document.querySelectorAll('#invBody .body .tile[data-worn]').length === 7);
  await sleep(200);
  await shot(page, '12-equipment');
  await page.click('#invBody .tile[data-worn="feet"]');
  await page.click('#pop [data-act="unequip"]');
  await waitFn(page, () => !__afk.state.gear.feet);
  // abilities tab with live counters in a fight
  await page.click('#invTabs [data-inv="abilities"]');
  await waitFn(page, () => __afk.view().phase === 'fight', null, 30000);
  await waitFn(page, () => /Aimed Shot/.test(document.querySelector('#invBody').textContent) && /Next in/.test(document.querySelector('#invBody').textContent), null, 10000);
  await shot(page, '13-abilities');
  await page.click('#invTabs [data-inv="bag"]');
});

test('pages', async () => {
  await ensure();
  await page.click('#nav [data-page="hero"]');
  await waitFn(page, () => /Damage \/ s/.test(document.querySelector('#page').textContent));
  await shot(page, '14-hero');
  await page.click('#nav [data-page="merchant"]');
  await waitFn(page, () => /Merchant/.test(document.querySelector('#page h2').textContent));
  await shot(page, '15-merchant');
  const k = await page.evaluate(() => Object.keys(__afk.state.bag).find(k => AFK.matValue(__afk.state, k) > 0));
  const c0 = await page.evaluate(() => __afk.state.coins);
  await page.click('#page [data-act="sellMat"][data-k="' + k + '"]');
  await waitFn(page, ([k, c0]) => !__afk.state.bag[k] && __afk.state.coins > c0, [k, c0]);
  await page.click('#nav [data-page="records"]');
  await waitFn(page, () => /Foes slain/.test(document.querySelector('#page').textContent) && /Time played/.test(document.querySelector('#page').textContent));
  await shot(page, '16-records');
});

test('save-reload', async () => {
  await ensure();
  await page.evaluate(() => { __afk.timeScale = 4; });
  await sleep(4000);
  const a = await page.evaluate(() => { __afk.save(); const S = __afk.state; return { name: S.name, lvl: S.hero.lvl, kills: S.stats.kills, coins: S.coins, items: S.items.length, task: JSON.stringify(S.tasks[0] && S.tasks[0].zone), guide: S.guide.step }; });
  await page.reload();
  await waitFn(page, () => !!(window.__afk && __afk.state));
  const b = await page.evaluate(() => { const S = __afk.state; return { name: S.name, lvl: S.hero.lvl, kills: S.stats.kills, coins: S.coins, items: S.items.length, task: JSON.stringify(S.tasks[0] && S.tasks[0].zone), guide: S.guide.step }; });
  check(a.name === b.name && a.lvl === b.lvl && a.items === b.items && a.task === b.task && b.kills >= a.kills && b.coins >= a.coins && b.guide >= a.guide, 'state changed over a reload: ' + JSON.stringify([a, b]));
  // the Save button shows the save text
  await page.evaluate(() => { if (!document.querySelector('#modal').classList.contains('hidden')) __afk.ui.closeModal(); });
  await page.click('#saveBtn');
  await waitFn(page, () => !document.querySelector('#modal').classList.contains('hidden') && document.querySelector('#saveText').value.indexOf('depthcrawl-afk') >= 0);
  await page.click('#modal [data-m="close"]');
  await page.evaluate(() => { __afk.timeScale = 1; });
});

test('offline', async () => {
  await ensure();
  await page.evaluate(() => { __afk.newGame({ name: 'Away', people: 'human', cls: 'warden' }); });
  await prep(page, 3, 1);
  await page.evaluate(() => { AFK.setTask(__afk.state, { type: 'fight', zone: 'bramblewood' }); AFK.queueTask(__afk.state, { type: 'gather', node: 'ore1', count: 20 }); __afk.save(); });
  await page.evaluate(() => __afk.awayFor(2 * 3600));
  await waitFn(page, () => !!(window.__afk && __afk.lastOffline) && !document.querySelector('#modal').classList.contains('hidden'));
  const s = await page.evaluate(() => __afk.lastOffline);
  check(s.seconds > 7000 && s.summary.kills > 10, 'offline summary too small: ' + JSON.stringify({ secs: s.seconds, kills: s.summary.kills }));
  check(await page.$eval('#modal', e => /While you were away/.test(e.textContent) && /Foes slain/.test(e.textContent)), 'offline modal text');
  check(s.summary.guide && s.summary.guide.some(g => g.id === 'firstblood'), 'offline did not tick the guide: ' + JSON.stringify(s.summary.guide));
  await sleep(500);
  await shot(page, '17-offline');
  notes.push('offline 2 h: ' + s.summary.kills + ' kills, +' + s.summary.xp + ' XP, level ' + s.summary.lvlFrom + ' -> ' + s.summary.lvlTo + ', ' + s.summary.coins + ' coins, ' + s.summary.items.length + ' items, guide ' + s.summary.guide.map(g => g.id).join(','));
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

test('wide', async () => {
  await ensure();
  const save = await page.evaluate(() => { __afk.save(); return localStorage.getItem('depthcrawl-afk'); });
  const { c, p } = await newPage({ viewport: { width: 1920, height: 1080 } });
  await c.addInitScript(([k, v]) => { if (!sessionStorage.getItem('s')) { localStorage.setItem(k, v); sessionStorage.setItem('s', 1); } }, [KEY, save]);
  await p.goto(URL);
  await waitFn(p, () => !!(window.__afk && __afk.state));
  await p.evaluate(() => { if (!document.querySelector('#modal').classList.contains('hidden')) __afk.ui.closeModal(); __afk.ui.page('combat'); });
  await waitStage(p, true);
  await waitFn(p, () => document.querySelectorAll('#page .foe .pt img').length >= 4, null, 60000);
  await sleep(2000);
  check(await p.evaluate(() => document.documentElement.scrollHeight <= innerHeight), 'the page scrolls at 1920x1080');
  await p.screenshot({ path: path.join(SHOTS, '18-wide-1920.png') });
  await c.close();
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
  check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'phone page wider than the screen');
  await p.screenshot({ path: path.join(SHOTS, '19-phone-tasks.png') });
  await p.tap('#page .mnav [data-page="mining"]');
  await waitFn(p, () => __afk.ui.st.page === 'mining');
  await sleep(300);
  await p.screenshot({ path: path.join(SHOTS, '20-phone-mining.png') });
  await p.tap('#mTabs [data-m="bag"]');
  await waitFn(p, () => document.body.classList.contains('m-bag') && document.querySelector('#inv').offsetHeight > 300);
  await sleep(300);
  await p.screenshot({ path: path.join(SHOTS, '21-phone-bag.png') });
  await p.tap('#mTabs [data-m="log"]');
  await waitFn(p, () => document.querySelector('#logDock').offsetHeight > 200);
  await sleep(300);
  await p.screenshot({ path: path.join(SHOTS, '22-phone-log.png') });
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
