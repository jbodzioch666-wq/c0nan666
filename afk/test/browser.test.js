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
const partsMissing = new Set();
async function newPage(o) {
  const c = await browser.newContext(Object.assign({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 }, o || {}));
  const p = await c.newPage();
  // (a failed file load is judged by its URL below, not by the console line it also makes)
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  // models/parts/<race>_PARTS.js of the peoples Depthcrawl Idle never needed (Tiefling, Dragonborn, Gnome) are not in afk/models/:
  // DC3D builds those heroes without the shapes and says so; noted, not failed
  p.on('requestfailed', (r) => {
    const u = r.url(), m = /models\/parts\/(\w+)\.js/.exec(u);
    if (m) partsMissing.add(m[1]);
    else if (!(NO_ICONS && /icons/.test(u))) errors.push('load failed: ' + u.replace(/^.*\/afk\//, ''));
  });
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
// one allowed people per class (all eight peoples used once)
const PAIRS = [['warden', 'human'], ['purse', 'halfling'], ['pyro', 'gnome'], ['stalker', 'woodelf'], ['lantern', 'dwarf'], ['vow', 'dragonborn'], ['reaver', 'orc'], ['hex', 'tiefling']];
const NAV_PAGES = ['mining', 'woodcutting', 'herbalism', 'fishing', 'skinning', 'smithing', 'woodworking', 'leatherworking', 'tailoring', 'alchemy', 'cooking', 'enchanting', 'jewelcrafting', 'combat', 'hero', 'collection', 'merchant', 'records'];
const ngReady = () => { const i = document.querySelector('#ngPortrait img'); return i && !document.querySelector('#ngPortrait').classList.contains('loading'); };
const sceneOk = (i) => (i.counts.hit || 0) + (i.counts.crit || 0) > 0 && (i.counts.swing || 0) + (i.counts.cast || 0) > 0 && i.counts.spawn >= 1;
// a page with this save in its localStorage (a fresh context: its own storage)
async function pageWithSave(save, o) {
  const { c, p } = await newPage(o);
  await c.addInitScript(([k, v]) => { if (!sessionStorage.getItem('s')) { localStorage.setItem(k, v); sessionStorage.setItem('s', 1); } }, [KEY, save]);
  await p.goto(URL);
  await waitFn(p, () => !!(window.__afk && __afk.state));
  return { c, p };
}

test('newgame', async () => {
  await page.goto(URL);
  await page.evaluate((k) => localStorage.removeItem(k), KEY);
  await page.reload();
  await waitFn(page, () => !document.querySelector('#newgame').classList.contains('hidden') && document.querySelectorAll('#newgame .opt.cl').length === 8 && document.querySelectorAll('#newgame .opt.pp').length === 8);
  check(await page.evaluate(() => document.querySelectorAll('#newgame .fac').length === 2 && /Hearthward/.test(document.querySelector('#newgame .fac.f-hearth').textContent) && /Thornmarch/.test(document.querySelector('#newgame .fac.f-thorn').textContent)), 'faction groups');
  await waitFn(page, ngReady, null, 60000);
  await page.click('[data-cls="pyro"]'); await page.click('[data-people="dwarf"]');
  check(await page.$eval('[data-cls="pyro"]', b => b.classList.contains('on')), 'class pick not shown');
  check(await page.$eval('#ngSum', e => /Dwarf Pyromancer/.test(e.textContent) && /Kindling/.test(e.textContent)), 'perk summary not shown');
  await waitFn(page, ngReady, null, 60000);
  // the class rows' small pictures come in
  await waitFn(page, () => document.querySelectorAll('#newgame .cpic img').length === 8, null, 90000);
  await sleep(300);
  await shot(page, '01-newgame');
  await page.click('[data-cls="warden"]'); await page.click('[data-people="human"]');
  await page.fill('#ngName', 'Tester');
  await page.click('#ngStart');
  await waitFn(page, () => document.querySelector('#newgame').classList.contains('hidden') && __afk.state && __afk.state.name === 'Tester');
  await waitFn(page, () => document.querySelectorAll('#nav .nv').length === 18);
  const lay = await page.evaluate(() => ({ nav: [...document.querySelectorAll('#nav .nv')].map(b => b.getAttribute('data-page')), groups: [...document.querySelectorAll('#nav .ng-h')].map(h => h.textContent), sh: document.documentElement.scrollHeight, h: innerHeight, inv: document.querySelector('#inv').offsetWidth, card: document.querySelector('#taskCard').textContent }));
  check(lay.nav.join() === NAV_PAGES.join(), 'nav rows ' + lay.nav.join());
  check(lay.groups.join() === 'Gathering,Crafting,Adventure,Town', 'nav groups ' + lay.groups.join());
  check(lay.sh <= lay.h, 'the page scrolls: ' + lay.sh + ' > ' + lay.h);
  check(lay.inv > 300, 'right column missing');
  check(/Bramblewood/.test(lay.card), 'task card: ' + lay.card);
});

test('disallowed-pair', async () => {
  await ensure();
  await page.evaluate(() => __afk.ui.showNewGame());
  await page.click('[data-cls="vow"]');
  // a Gnome can't be a Vowblade: greyed, disabled, with the reason; clicking it changes nothing
  const g = await page.$eval('[data-people="gnome"]', b => ({ dis: b.disabled, off: b.classList.contains('off'), why: b.textContent }));
  check(g.dis && g.off && /never Vowblades/.test(g.why), 'gnome row for a vowblade: ' + JSON.stringify(g));
  await page.click('[data-people="gnome"]', { force: true });
  check(await page.evaluate(() => __afk.ui.ngPick().people !== 'gnome'), 'a disallowed people was picked');
  // a class the chosen people can't be moves the people to one who can
  await page.click('[data-cls="warden"]'); await page.click('[data-people="gnome"]');
  await page.click('[data-cls="vow"]');
  const pk = await page.evaluate(() => __afk.ui.ngPick());
  check(pk.cls === 'vow' && pk.people !== 'gnome' && await page.evaluate((pk) => AFK.canPlay(pk.cls, pk.people), pk), 'class switch kept a disallowed people: ' + JSON.stringify(pk));
  await page.click('#ngStart');
  await waitFn(page, () => document.querySelector('#newgame').classList.contains('hidden') && __afk.state.cls === 'vow' && AFK.canPlay('vow', __afk.state.people));
});

for (const [cls, people] of PAIRS) {
  test('class-' + cls, async () => {
    await ensure();
    await page.evaluate(([cls, people]) => { __afk.newGame({ name: 'T-' + cls, people, cls }); __afk.timeScale = 1; }, [cls, people]);
    await waitStage(page, true);
    const i0 = await page.evaluate(() => __afk.scene.info());
    check(i0.hero.model !== 'pending' && i0.foe.model !== 'pending', 'figures not built: ' + JSON.stringify([i0.hero, i0.foe]));
    await page.evaluate(() => { __afk.timeScale = 3; });
    const t0 = Date.now();
    await waitFn(page, () => (__afk.scene.info().counts.foeDeath || 0) >= 1 && __afk.state.stats.kills >= 1, null, 90000);
    const i = await page.evaluate(() => __afk.scene.info());
    check(sceneOk(i), 'scene counts ' + JSON.stringify(i.counts));
    check((await page.evaluate(() => __afk.state.stats.defeats)) === 0, 'lost the first fight');
    const caster = await page.evaluate((c) => !!AFK_DATA.CLASSES[c].caster, cls);
    check(await page.$eval('#hMana', (e, c) => (e.style.display !== 'none') === c, caster), 'mana bar shown wrongly');
    if (cls === 'pyro' || cls === 'hex') check(i.counts.cast > 0, cls + ' never cast');
    if (cls === 'stalker' || cls === 'hex') check(i.pet && i.pet.key === (cls === 'hex' ? 'spirit' : 'wolf') && i.pet.shown && i.pet.ready, 'companion figure: ' + JSON.stringify(i.pet));
    notes.push(cls + '/' + people + ': first kill after ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s at x3; hero ' + i0.hero.model + ', foe ' + i0.foe.name + ' (' + i0.foe.model + (i0.foe.kit ? ' ' + i0.foe.kit : '') + ')' + (i.pet ? ', companion ' + i.pet.name + ' (' + i.pet.model + ')' : ''));
    await page.evaluate(() => { __afk.timeScale = 1; });
  });
}

// one zone of each band, each with another class: the arena is built, the fight runs, a shot mid-fight
const BAND_ZONES = [['bramblewood', 'warden', 'human'], ['barrows', 'purse', 'dwarf'], ['saltmarrow', 'pyro', 'tiefling'], ['crownkeep', 'stalker', 'halfling'],
  ['rimefang', 'lantern', 'human'], ['necropolis', 'vow', 'dwarf'], ['wyrmspine', 'reaver', 'dragonborn'], ['brinewrack', 'hex', 'woodelf'], ['abyss', 'warden', 'orc']];
async function zoneSetup(zone) {
  await page.evaluate((zone) => {
    const Z = AFK.zoneById(zone), L = Math.min(100, Z.min + 3);
    __afk.setLevel(L); __afk.grantGear(AFK_DATA.tierFor(L), 2);
    AFK.setTask(__afk.state, { type: 'fight', zone, elite: 'never' });
  }, zone);
  await waitFn(page, (zone) => __afk.scene.info().ctx.zone === zone, zone);
  await waitStage(page, true);
  await waitFn(page, () => __afk.view().phase === 'fight', null, 30000);
}
async function regionCheck(zone, tag) {
  const i = await page.evaluate(() => __afk.scene.info());
  const want = await page.evaluate((z) => AFKScene.ZONE_REGION[z], zone);
  check(i.region === want && i.sceneryReady, 'wrong region ' + i.region + ' for ' + zone);
  notes.push(tag + ' ' + zone + ': region ' + i.region + ', foe ' + (i.foe ? i.foe.name + ' (' + i.foe.model + ')' : '(fallen)') + (i.pet ? ', companion ' + i.pet.name : '') + ', camera ' + i.camD + ', ' + i.renderer.calls + ' calls, ' + i.renderer.triangles + ' tris');
}
BAND_ZONES.forEach(([zone, cls, people], b) => {
  test('zone-' + zone, async () => {
    await ensure();
    await page.evaluate(([zone, cls, people]) => { __afk.newGame({ name: 'Z-' + zone, people, cls }); __afk.timeScale = 1; __afk.ui.page('combat'); }, [zone, cls, people]);
    await zoneSetup(zone);
    await page.evaluate(() => { __afk.timeScale = 1.5; });
    await waitFn(page, () => (__afk.scene.info().counts.hit || 0) + (__afk.scene.info().counts.crit || 0) >= 3, null, 60000);
    await page.evaluate(() => { __afk.timeScale = 1; });
    await sleep(700);
    await shot(page, '02-band' + b + '-' + zone + '-' + cls);
    await regionCheck(zone, 'band ' + b + ' ' + cls);
  });
});
// the other nine zones: a quick tour of their arenas
test('zone-tour', async () => {
  await ensure();
  await page.evaluate(() => { __afk.newGame({ name: 'Tourist', people: 'human', cls: 'warden' }); __afk.timeScale = 1; });
  const done = BAND_ZONES.map(z => z[0]);
  const rest = await page.evaluate((done) => AFK_DATA.ZONES.map(z => z.id).filter(id => done.indexOf(id) < 0), done);
  for (const zone of rest) {
    await zoneSetup(zone);
    await sleep(1200);
    await shot(page, '03-tour-' + zone);
    await regionCheck(zone, 'tour');
  }
});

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
  await shot(page, '04-elite');
});

test('rare', async () => {
  await ensure();
  // roam until a rare beast comes (1 in 200 spawns; the rules' own seeded rng, stepped here without the scene, foes cut down fast)
  await page.evaluate(() => { __afk.newGame({ name: 'Rare', people: 'human', cls: 'warden' }); __afk.setLevel(12); __afk.grantGear(2, 3); AFK.setTask(__afk.state, { type: 'fight', zone: 'bramblewood' }); __afk.timeScale = 0; });
  const got = await page.evaluate(() => {
    const S = __afk.state;
    for (let k = 0; k < 40000; k++) {
      const E = AFK.step(S, 0.5);
      const sp = E.find(e => e.type === 'spawn' && e.foe.rare);
      if (sp) { __afk.ui.events(E); __afk.scene.events(E); return sp.foe.title; }
      if (S.act.foe && !S.act.foe.rare) S.act.foe.hp = 0.0001;
      S.hero.hp = AFK.heroStats(S).maxHp;
    }
    return null;
  });
  await page.evaluate(() => { __afk.timeScale = 1; });
  check(got, 'no rare beast in 40000 steps');
  await waitFn(page, () => __afk.view().foe && __afk.view().foe.rare && document.querySelector('#taskCard').classList.contains('rare'), null, 10000);
  await waitStage(page, true);
  await sleep(1200);
  await shot(page, '05-rare');
  check(await page.$eval('#logList', e => /A rare beast appears/.test(e.textContent)), 'rare not in the log');
  check(await page.evaluate(() => (__afk.scene.info().counts.rareSeen || 0) >= 1), 'no rare callout in the scene');
  notes.push('rare beast: ' + got);
});

test('nav', async () => {
  await ensure();
  for (const p of NAV_PAGES) {
    await page.click('#nav [data-page="' + p + '"]');
    await waitFn(page, (p) => { const on = document.querySelector('#nav .nv.on'), h = document.querySelector('#page h2'); return on && on.getAttribute('data-page') === p && h && h.textContent.toLowerCase().indexOf(on.querySelector('.nm').textContent.toLowerCase()) >= 0; }, p, 5000);
  }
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
  check(await page.$eval('#page', e => /can reach level/.test(e.textContent) && /Tool:/.test(e.textContent)), 'trade cap notice / tool line');
  const n0 = await page.evaluate(() => __afk.state.bag.ore1);
  check(n0 > 30, 'mining gave no ore');
  await page.click('#page [data-act="count"][data-n="5"]');
  await page.click('#nav [data-page="cooking"]');
  await page.click('#page [data-act="qcraft"][data-id="food1"]');
  await waitFn(page, () => __afk.state.tasks.length === 2 && __afk.state.tasks[1].count === 5 && document.querySelectorAll('#taskCard .qchip').length === 1);
  await page.click('#taskCard [data-act="cancel"][data-i="1"]');
  await waitFn(page, () => __afk.state.tasks.length === 1 && document.querySelectorAll('#taskCard .qchip').length === 0);
  await page.click('#taskCard [data-act="cancel"][data-i="0"]');
  await waitFn(page, () => __afk.state.tasks.length === 0 && /No task/.test(document.querySelector('#taskCard').textContent));
  await page.evaluate(() => { __afk.timeScale = 1; });
});

// every trade page renders, starts a task from its first row and the scene goes to its work place
const TRADE_START = { mining: 'ore1', woodcutting: 'log1', herbalism: 'herb1', fishing: 'fish1', skinning: 'skin1', smithing: 'bar1', woodworking: 'plank1', leatherworking: 'leather1',
  tailoring: 'cloth1', alchemy: 'pot1', cooking: 'food1', enchanting: 'ench_weapon_1', jewelcrafting: 'ring1' };
test('trade-pages', async () => {
  await ensure();
  await page.evaluate(() => {
    __afk.newGame({ name: 'Crafter', people: 'gnome', cls: 'pyro' });
    const S = __afk.state, D = AFK_DATA;
    for (const id in D.RECIPES) { const R = D.RECIPES[id]; if (R.tier <= 2) for (const k in R.ins) S.bag[k] = Math.max(S.bag[k] || 0, R.ins[k] * 30); }
    S.trades.alchemy.lvl = 6; S.trades.enchanting.lvl = 4; S.trades.woodcutting.lvl = 8; S.trades.jewelcrafting.lvl = 3;
    __afk.timeScale = 4;
  });
  for (const t of await page.evaluate(() => AFK_DATA.TRADE_IDS)) {
    const id = TRADE_START[t], isNode = await page.evaluate((id) => !!AFK_DATA.NODES[id], id);
    await page.click('#nav [data-page="' + t + '"]');
    await waitFn(page, (t) => document.querySelector('#page h2') && document.querySelector('#page h2').textContent.indexOf(AFK_DATA.TRADES[t].name) >= 0 && /level/.test(document.querySelector('#page h2').textContent), t, 5000);
    check(await page.$eval('#page', e => /can reach level/.test(e.textContent)), t + ': no trade cap notice');
    if (t === 'enchanting') check(await page.evaluate(() => document.querySelectorAll('#page .eslot').length === 10), 'enchanting slots');
    else check(await page.evaluate(() => document.querySelectorAll('#page .tiers .chip').length === 12), t + ': tier pills');
    if (t !== 'enchanting') await page.click('#page .tiers [data-t="1"]');
    await page.click('#page [data-act="count"][data-n="0"]');
    const before = await page.evaluate(() => (__afk.scene.info().counts.craft || 0) + (__afk.scene.info().counts.gather || 0));
    await page.click('#page [data-act="' + (isNode ? 'gather' : 'craft') + '"][data-id="' + id + '"]');
    await waitFn(page, (id) => __afk.state.tasks[0] && (__afk.state.tasks[0].node === id || __afk.state.tasks[0].recipe === id), id, 5000);
    const want = await page.evaluate((t) => AFKScene.WORK_REGION[t], t);
    await waitFn(page, (r) => __afk.scene.info().region === r && __afk.scene.info().sceneryReady, want, 60000);
    await waitStage(page, false);
    await waitFn(page, (b) => (__afk.scene.info().counts.craft || 0) + (__afk.scene.info().counts.gather || 0) > b, before, 40000);
    await page.evaluate(() => { __afk.timeScale = 1; }); await sleep(1600); await shot(page, '06-trade-' + t); await page.evaluate(() => { __afk.timeScale = 4; });
    notes.push('trade ' + t + ': region ' + want + (await page.evaluate(() => { const s = __afk.scene.info().station; return s ? ', station ' + s.key + (s.fig ? ' (' + s.fig.name + ')' : '') : ''; })));
  }
  check(await page.evaluate(() => !!__afk.state.ench.weapon), 'the weapon enchant did not land');
  await page.evaluate(() => { __afk.timeScale = 1; AFK.cancelTask(__afk.state, 0); });
});

test('combat-page', async () => {
  await ensure();
  await page.evaluate(() => { __afk.newGame({ name: 'Hunter', people: 'human', cls: 'stalker' }); });
  await prep(page, 3, 1);
  await page.evaluate(() => { __afk.state.bag.pot1 = 6; });
  await page.click('#nav [data-page="combat"]');
  const nCards = await page.evaluate(() => { const Z = AFK.zoneById('bramblewood'); return Z.foes.length + 1 + Z.rares.length; });
  await waitFn(page, (n) => document.querySelectorAll('#page .foe').length === n, nCards);
  check(await page.$eval('#page .cstats', e => /Health/.test(e.textContent) && /Damage \/ s/.test(e.textContent) && /Grilled Minnow/.test(e.textContent) && /Healing Draught/.test(e.textContent) && /Elixirs/.test(e.textContent)), 'combat stats grid');
  check(await page.evaluate(() => document.querySelectorAll('#page .bands .chip').length === AFK_DATA.BANDS.length && document.querySelectorAll('#page .ztabs .ztab').length === 2), 'band pills / zone tabs');
  check(await page.$eval('#page .foe.rare', e => /Rare: appears now and then/.test(e.textContent) && /Collar/.test(e.textContent)), 'rare card');
  check(await page.$eval('#page .foe.elite', e => /Crest/.test(e.textContent)), 'elite trophy');
  // hunt the giant spider (foe index 1) by its card
  await page.click('#page .foe[data-i="1"] [data-act="hunt-go"]');
  await waitFn(page, () => { const t = __afk.state.tasks[0]; return t && t.foe === 1 && t.zone === 'bramblewood'; });
  await waitFn(page, () => document.querySelector('#page .foe[data-i="1"]').classList.contains('cur'));
  await waitStage(page, true);
  await waitFn(page, () => __afk.view().foe && __afk.view().foe.name === 'giant spider' && __afk.view().phase === 'fight', null, 30000);
  await waitFn(page, () => document.querySelectorAll('#page .foe .pt img').length >= 6, null, 90000);
  await sleep(1500);
  await shot(page, '07-combat');
  await page.evaluate(() => { document.querySelector('#page .foe.rare').scrollIntoView({ block: 'center' }); });
  await sleep(300);
  await shot(page, '07b-combat-rare');
  // another band and zone; the elite card queues elite:'only'
  await page.click('#page .bands [data-band="1"]');
  await page.click('#page .ztabs [data-zone="barrows"]');
  await waitFn(page, () => { const e = document.querySelector('#page .zhead'); return e && /Barrow/i.test(e.textContent); });
  await page.click('#page .bands [data-band="0"]');
  await page.click('#page .ztabs [data-zone="bramblewood"]');
  await page.click('#page .foe.elite [data-act="hunt-q"]');
  await waitFn(page, () => __afk.state.tasks.length === 2 && __afk.state.tasks[1].elite === 'only');
  // the roam button: no foe fixed, so rares can come
  await page.click('#page .zhead [data-act="roam-go"]');
  await waitFn(page, () => { const t = __afk.state.tasks[0]; return t && t.foe == null && !t.foeLvl && t.elite === 'auto'; });
});

test('guide', async () => {
  await ensure();
  await page.evaluate(() => { __afk.newGame({ name: 'Guided', people: 'human', cls: 'warden' }); __afk.timeScale = 1; });
  await waitFn(page, () => /0 of 8/.test(document.querySelector('#guide').textContent) && /First blood/i.test(document.querySelector('#guide').textContent));
  const c0 = await page.evaluate(() => __afk.state.coins);
  await page.evaluate(() => { __afk.timeScale = 4; });
  await waitFn(page, () => __afk.state.stats.kills >= 1, null, 60000);
  await page.evaluate(() => { __afk.timeScale = 1; });
  await waitFn(page, () => /1 of 8/.test(document.querySelector('#guide').textContent) && /Break the rock/i.test(document.querySelector('#guide').textContent), null, 5000);
  const c1 = await page.evaluate(() => __afk.state.coins);
  const reward = await page.evaluate(() => AFK_DATA.GUIDE[0].reward);
  check(c1 >= c0 + reward, 'guide paid no coins: ' + c0 + ' -> ' + c1);
  await page.click('#guide [data-g="show"]');
  await waitFn(page, () => __afk.ui.st.page === 'mining');
  await page.click('#logTabs [data-log="story"]');
  await waitFn(page, () => /First steps: First blood/.test(document.querySelector('#logList').textContent));
  await page.click('#guide [data-g="hide"]');
  await waitFn(page, () => document.querySelector('#guide').classList.contains('hidden') && __afk.state.guide.hidden);
  await page.evaluate(() => AFK.guideHide(__afk.state, false));
  await waitFn(page, () => !document.querySelector('#guide').classList.contains('hidden'));
});

test('log-tabs', async () => {
  await ensure();
  await page.evaluate(() => { __afk.timeScale = 4; AFK.setTask(__afk.state, { type: 'fight', zone: 'bramblewood' }); });
  await waitFn(page, () => __afk.state.stats.kills >= 2, null, 60000);
  await page.evaluate(() => {
    __afk.timeScale = 1;
    __afk.ui.events([{ type: 'gather', trade: 'mining', out: 'ore1', n: 1 }, { type: 'craft', trade: 'enchanting', recipe: 'ench_weapon_1', out: 'ench', ench: { slot: 'weapon', stat: 'power', tier: 1, value: 1 } },
      { type: 'drink', potion: 'pot1', amount: 40 }, { type: 'collect', key: 'bramblewood_trophy', name: 'Owlbear Crest', kind: 'trophy', first: true },
      { type: 'buff', key: 'might1', kind: 'might', v: 0.05, until: __afk.state.clock + 3600 }]);
  });
  await page.click('#logTabs [data-log="combat"]');
  const comb = await page.$$eval('#logList .ln', ls => ls.map(l => l.textContent));
  check(comb.length > 3 && !comb.some(t => /Copper Ore|Loot:|Collected/.test(t)) && comb.some(t => /You drink Healing Draught/.test(t)) && comb.some(t => /Might Elixir/.test(t)), 'combat tab not filtered: ' + comb.slice(0, 6).join(' | '));
  await page.click('#logTabs [data-log="loot"]');
  const loot = await page.$$eval('#logList .ln', ls => ls.map(l => l.textContent));
  check(loot.length >= 1 && loot.every(t => /Loot|Made|Collected|Found another/.test(t)) && loot.some(t => /Collected: Owlbear Crest/.test(t)), 'loot tab not filtered: ' + loot.slice(0, 5).join(' | '));
  await page.click('#logTabs [data-log="trades"]');
  check(await page.$$eval('#logList .ln', ls => ls.length >= 2 && ls.every(l => /^\d\d:\d\d(\+\d|Made|Burnt|Enchanted|\w+ reaches)/.test(l.textContent))), 'trades tab not filtered');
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
    S.gear.head = AFK.makeItem(S, 'hood', 2, 0);
    S.gear.ring1 = AFK.makeItem(S, 'ring', 3, 2); S.gear.ring2 = AFK.makeItem(S, 'ring', 2, 1); S.gear.neck = AFK.makeItem(S, 'amulet', 3, 3);
    S.ench.weapon = { tier: 2, stat: 'power' }; S.ench.ring1 = { tier: 1, stat: 'crit' };
    for (const [b, t, r] of [['hood', 3, 3], ['bow', 3, 4], ['treads', 2, 2], ['jerkin', 3, 0], ['quiver', 3, 2], ['sword', 3, 1], ['ring', 3, 3], ['amulet', 2, 1]]) S.items.push(AFK.makeItem(S, b, t, r));
    Object.assign(S.bag, { ore3: 14, bar2: 6, fish2: 9, hide: 12, resin: 3, log2: 8, herb1: 20, gem2: 2, ess2: 5, pot2: 4, might1: 2, food3: 12 });
    S.coins = 1234; AFK.setTask(S, { type: 'fight', zone: 'fen' });
    __afk.ui.invTab('bag');
  });
  await waitStage(page, true);
  await waitFn(page, () => document.querySelectorAll('#invBody .tile[data-item]').length === 8 && document.querySelectorAll('#invBody .tile[data-mat]').length >= 12);
  check(await page.$eval('#invBody', e => /Bag: 8 of 40/.test(e.textContent) && /Mythic/.test(e.textContent) && /Ore and bars/.test(e.textContent) && /Food and drink/.test(e.textContent)), 'bag help line / legend / groups');
  const hoodId = await page.evaluate(() => __afk.state.items.find(i => i.base === 'hood').id);
  await page.click('#invBody .tile[data-item="' + hoodId + '"]');
  await waitFn(page, () => !document.querySelector('#pop').classList.contains('hidden') && /Heroic/.test(document.querySelector('#pop').textContent));
  check(await page.$eval('#pop', e => /this is better/.test(e.textContent) && !!e.querySelector('[data-act="equip"]')), 'popover compare / equip');
  await sleep(200);
  await shot(page, '10-item-popover');
  await page.click('#pop [data-act="equip"]');
  await waitFn(page, (id) => __afk.state.gear.head.id === id && document.querySelector('#pop').classList.contains('hidden'), hoodId);
  // a ring: wear it on the right hand
  const ringId = await page.evaluate(() => __afk.state.items.find(i => i.base === 'ring').id);
  await page.click('#invBody .tile[data-item="' + ringId + '"]');
  await waitFn(page, () => !!document.querySelector('#pop [data-slot="ring2"]'));
  await page.click('#pop [data-act="equip"][data-slot="ring2"]');
  await waitFn(page, (id) => __afk.state.gear.ring2.id === id, ringId);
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
  await sleep(200);
  await shot(page, '11-bag');
  await page.click('#invTabs [data-inv="equipment"]');
  await waitFn(page, () => document.querySelectorAll('#invBody .body .tile[data-worn]').length === 10 && document.querySelectorAll('#invBody .slotbox.ench').length === 2);
  await sleep(200);
  await shot(page, '12-equipment');
  await page.click('#invBody .tile[data-worn="feet"]');
  await page.click('#pop [data-act="unequip"]');
  await waitFn(page, () => !__afk.state.gear.feet);
  await page.click('#invTabs [data-inv="abilities"]');
  await waitFn(page, () => __afk.view().phase === 'fight', null, 30000);
  await waitFn(page, () => /Aimed Shot/.test(document.querySelector('#invBody').textContent) && /Next in/.test(document.querySelector('#invBody').textContent) && /Grey Wolf/.test(document.querySelector('#invBody').textContent), null, 10000);
  await page.click('#invTabs [data-inv="bag"]');
});

test('potions', async () => {
  await ensure();
  await page.evaluate(() => { __afk.newGame({ name: 'Brewer', people: 'tiefling', cls: 'hex' }); });
  await prep(page, 8, 1);
  await page.evaluate(() => { const S = __afk.state; while (S.tasks.length) AFK.cancelTask(S, 0); S.bag.pot1 = 5; S.bag.might1 = 2; S.hero.hp = 10; __afk.ui.invTab('bag'); });
  await waitFn(page, () => !!document.querySelector('#invBody .tile[data-mat="pot1"]'));
  await page.click('#invBody .tile[data-mat="pot1"]');
  await waitFn(page, () => !!document.querySelector('#pop [data-act="use"]'));
  const hp0 = await page.evaluate(() => __afk.state.hero.hp);
  await page.click('#pop [data-act="use"]');
  await waitFn(page, (h) => __afk.state.hero.hp > h && __afk.state.bag.pot1 === 4, hp0);
  await waitFn(page, () => /You drink Healing Draught/.test(document.querySelector('#logList').textContent), null, 3000);
  await page.evaluate(() => __afk.ui.closePop());
  await page.click('#invBody .tile[data-mat="might1"]');
  await page.click('#pop [data-act="use"]');
  await waitFn(page, () => !!AFK.buffs(__afk.state).might && __afk.state.bag.might1 === 1);
  await page.evaluate(() => __afk.ui.page('combat'));
  await waitFn(page, () => { const e = document.querySelector('#page .cstats .kv.full'); return e && /Might Elixir/.test(e.textContent); }, null, 5000);
  await page.click('#invTabs [data-inv="abilities"]');
  await page.evaluate(() => { AFK.setTask(__afk.state, { type: 'fight', zone: 'bramblewood' }); __afk.state.hero.hp = AFK.heroStats(__afk.state).maxHp; });
  await waitStage(page, true);
  await waitFn(page, () => /Withering Hex/.test(document.querySelector('#invBody').textContent) && /Bound Spirit/.test(document.querySelector('#invBody').textContent) && /Hellblood/.test(document.querySelector('#invBody').textContent), null, 10000);
  await waitFn(page, () => /Hex on the foe/.test(document.querySelector('#invBody').textContent), null, 30000);
  await sleep(300);
  await shot(page, '13-abilities-hex');
});

test('pet', async () => {
  await ensure();
  await page.evaluate(() => { __afk.newGame({ name: 'Beastfriend', people: 'woodelf', cls: 'stalker' }); });
  await prep(page, 6, 1);
  await page.evaluate(() => { AFK.setTask(__afk.state, { type: 'fight', zone: 'bramblewood' }); __afk.ui.page('hero'); });
  await waitFn(page, () => document.querySelectorAll('#page .petc').length === 4);
  await page.click('#page [data-act="pet"][data-fam="panther"]');
  await waitFn(page, () => __afk.state.pet.fam === 'panther' && document.querySelector('#page .petc.on').getAttribute('data-fam') === 'panther');
  await waitFn(page, () => { const p = __afk.scene.info().pet; return p && p.key === 'panther' && p.ready; }, null, 60000);
  await waitFn(page, () => document.querySelectorAll('#page .petc .pt img').length === 4, null, 60000);
  await sleep(300);
  await shot(page, '14-hero-pet');
  await page.click('#invTabs [data-inv="abilities"]');
  await waitStage(page, true);
  await waitFn(page, () => /Companion: Panther/.test(document.querySelector('#invBody').textContent), null, 10000);
  await waitFn(page, () => __afk.view().phase === 'fight', null, 30000);
  await sleep(1200);
  await shot(page, '15-abilities-stalker');
});

test('collection', async () => {
  await ensure();
  await page.evaluate(() => {
    const S = __afk.state;
    for (const k of ['bramblewood_trophy', 'bramblewood_rare1', 'delvings_mount', 'fen_trophy', 'rimefang_mount']) S.collection[k] = { n: k === 'fen_trophy' ? 3 : 1, t: 4000 };
    S.stats.rareKills = { bramblewood_rare1: 2 }; S.stats.rares = 2; S.stats.collected = 5;
    __afk.ui.page('collection');
  });
  const want = await page.evaluate(() => Object.keys(AFK_DATA.COLLECTIBLES).length);
  await waitFn(page, (n) => document.querySelectorAll('#page .ctile').length === n && document.querySelectorAll('#page .ctile.got').length === 5, want);
  check(await page.$eval('#page', e => /5 \/ /.test(e.textContent) && /Not found yet/.test(e.textContent) && /Mother Ashpelt/.test(e.textContent)), 'collection text');
  check(await page.evaluate(() => document.querySelectorAll('#page .rarec').length === AFK_DATA.ZONES.reduce((a, z) => a + z.rares.length, 0) && document.querySelectorAll('#page .rarec.got').length === 1), 'rare beast list');
  await waitFn(page, () => document.querySelectorAll('#page .rarec .pt img').length >= 4, null, 60000);
  await sleep(300);
  await shot(page, '16-collection');
});

test('pages', async () => {
  await ensure();
  await page.click('#nav [data-page="hero"]');
  await waitFn(page, () => /Damage \/ s/.test(document.querySelector('#page').textContent) && /Hearthward|Thornmarch/.test(document.querySelector('#page').textContent));
  await page.click('#nav [data-page="merchant"]');
  await waitFn(page, () => /Merchant/.test(document.querySelector('#page h2').textContent));
  await shot(page, '17-merchant');
  const k = await page.evaluate(() => Object.keys(__afk.state.bag).find(k => AFK.matValue(__afk.state, k) > 0));
  const c0 = await page.evaluate(() => __afk.state.coins);
  await page.click('#page [data-act="sellMat"][data-k="' + k + '"]');
  await waitFn(page, ([k, c0]) => !__afk.state.bag[k] && __afk.state.coins > c0, [k, c0]);
  await page.click('#nav [data-page="records"]');
  await waitFn(page, () => /Foes slain/.test(document.querySelector('#page').textContent) && /Time played/.test(document.querySelector('#page').textContent) && /Jewelcrafting level/.test(document.querySelector('#page').textContent));
  await shot(page, '18-records');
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
  await page.evaluate(() => { if (!document.querySelector('#modal').classList.contains('hidden')) __afk.ui.closeModal(); });
  await page.click('#saveBtn');
  await waitFn(page, () => !document.querySelector('#modal').classList.contains('hidden') && document.querySelector('#saveText').value.indexOf('depthcrawl-afk') >= 0);
  await page.click('#modal [data-m="close"]');
  await page.evaluate(() => { __afk.timeScale = 1; });
});

test('v1-save', async () => {
  // a v1 save (the rules test's migration case) in localStorage: the page loads it and plays on
  const v1 = {
    v: 1, seed: 7, rng: 12345, nextId: 20, clock: 5000, name: 'Old', people: 'dwarf', cls: 'stalker',
    hero: { lvl: 20, xp: 0, hp: 200, mana: 0 },
    gear: { weapon: { id: 1, base: 'bow', slot: 'weapon', tier: 5, rar: 2, name: 'Dragonglass-tipped Bow', aff: [['crit', 0.04]] },
      offhand: { id: 2, base: 'quiver', slot: 'offhand', tier: 4, rar: 1, name: 'Moonsilver-banded Quiver', aff: [] },
      head: { id: 3, base: 'helm', slot: 'head', tier: 3, rar: 0, name: 'Blacksteel Helm', aff: [] }, chest: null, legs: null, hands: null, feet: null },
    items: [{ id: 4, base: 'sword', slot: 'weapon', tier: 2, rar: 1, name: 'Iron Sword', aff: [] }],
    bag: { ore3: 5, food4: 12, hide: 3 }, coins: 999,
    trades: { mining: { lvl: 18, xp: 10 }, fishing: { lvl: 9, xp: 0 }, smithing: { lvl: 20, xp: 0 }, cooking: { lvl: 12, xp: 5 } },
    tools: { pick: 4, harpoon: 2 },
    tasks: [{ type: 'fight', zone: 'delvings', foeLvl: 8, elite: 'auto', count: null, done: 3 }, { type: 'gather', node: 'ore3', count: 10, done: 0 }],
    act: { phase: 'idle', left: -1, tm: {}, foe: null, f: null },
    stats: { kills: 900, elites: 4, defeats: 2, streak: 3, bestStreak: 50, xp: 99999, coins: 5000, foodEaten: 30, gathered: 100, crafted: 50, fightTime: 9000, got: { ore1: 10 }, made: { bar1: 5 } },
    settings: { autoEquip: true }, guide: { step: 8, hidden: true }, log: [{ t: 1, msg: 'hi' }]
  };
  const save = JSON.stringify({ v: 1, lastSeen: Date.now(), save: JSON.stringify({ format: 'depthcrawl-afk', v: 1, state: v1 }) });
  const { c, p } = await pageWithSave(save);
  const s = await p.evaluate(() => ({ from: __afk.state.migratedFrom, name: __afk.state.name, nav: document.querySelectorAll('#nav .nv').length, ng: document.querySelector('#newgame').classList.contains('hidden') }));
  check(s.from === 1 && s.name === 'Old' && s.nav === 18 && s.ng, 'v1 save not loaded: ' + JSON.stringify(s));
  await waitStage(p, true);
  await waitFn(p, () => __afk.view().phase === 'fight' || __afk.view().phase === 'approach', null, 30000);
  check(await p.evaluate(() => /Hunt|Delvings/.test(document.querySelector('#taskCard').textContent) && __afk.scene.info().pet && __afk.scene.info().pet.key === 'wolf'), 'v1 save: task card / wolf');
  await p.evaluate(() => __afk.ui.invTab('equipment'));
  await sleep(1500);
  await p.screenshot({ path: path.join(SHOTS, '19-v1-save.png') });
  await c.close();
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
  await shot(page, '20-offline');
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
  const { c, p } = await pageWithSave(save, { viewport: { width: 1920, height: 1080 } });
  await p.evaluate(() => { if (!document.querySelector('#modal').classList.contains('hidden')) __afk.ui.closeModal(); __afk.ui.page('combat'); });
  await waitStage(p, true);
  await waitFn(p, () => document.querySelectorAll('#page .foe .pt img').length >= 4, null, 60000);
  await sleep(2000);
  check(await p.evaluate(() => document.documentElement.scrollHeight <= innerHeight), 'the page scrolls at 1920x1080');
  await p.screenshot({ path: path.join(SHOTS, '21-wide-1920.png') });
  await c.close();
});

test('phone', async () => {
  await ensure();
  const save = await page.evaluate(() => { __afk.save(); return localStorage.getItem('depthcrawl-afk'); });
  const { c, p } = await pageWithSave(save, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.evaluate(() => { if (!document.querySelector('#modal').classList.contains('hidden')) __afk.ui.closeModal(); });
  await waitStage(p, true);
  await sleep(2500);
  check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'phone page wider than the screen');
  check(await p.evaluate(() => document.querySelectorAll('#page .mnav .chip').length === 18), 'phone page chips');
  await p.screenshot({ path: path.join(SHOTS, '22-phone-tasks.png') });
  await p.tap('#page .mnav [data-page="alchemy"]');
  await waitFn(p, () => __afk.ui.st.page === 'alchemy');
  await sleep(300);
  await p.screenshot({ path: path.join(SHOTS, '23-phone-alchemy.png') });
  await p.evaluate(() => __afk.ui.page('collection'));
  await sleep(500);
  await p.screenshot({ path: path.join(SHOTS, '24-phone-collection.png') });
  await p.tap('#mTabs [data-m="bag"]');
  await waitFn(p, () => document.body.classList.contains('m-bag') && document.querySelector('#inv').offsetHeight > 300);
  await sleep(300);
  await p.screenshot({ path: path.join(SHOTS, '25-phone-bag.png') });
  await p.evaluate(() => __afk.ui.invTab('equipment'));
  await sleep(300);
  await p.screenshot({ path: path.join(SHOTS, '26-phone-equipment.png') });
  await p.tap('#mTabs [data-m="log"]');
  await waitFn(p, () => document.querySelector('#logDock').offsetHeight > 200);
  await sleep(300);
  await p.screenshot({ path: path.join(SHOTS, '27-phone-log.png') });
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
  if (partsMissing.size) notes.push('figure data files missing from afk/models/parts (heroes built without them): ' + [...partsMissing].sort().join(', '));
  console.log('\n' + notes.join('\n'));
  console.log('\n' + results.filter(r => r[0] === 'PASS').length + ' passed, ' + fail + ' failed. Screenshots: ' + SHOTS);
  process.exit(fail ? 1 : 0);
})();
