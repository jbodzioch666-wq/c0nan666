#!/usr/bin/env node
/* Depthcrawl Idle - browser regression tests (Playwright, real Chromium).
 *   node idle/test/browser.test.js [--headed] [--soft] [--only=name[,name]] [--pos=X,Y]
 * Exit code 1 on any failure, 2 when Playwright cannot be found. See README.md.
 * Waits are by the clock or by waitForFunction on game state, never by counting frames. */
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

// ------------------------------------------------------------------ arguments
const argv = process.argv.slice(2);
const flag = (n) => argv.includes('--' + n);
const opt = (n) => { const a = argv.find(x => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : null; };
const HEADED = flag('headed'), SOFT = flag('soft');
const ONLY = opt('only') ? opt('only').split(',') : null;
const POS = (opt('pos') || process.env.DC_TEST_POS || '-1608,228');
const GAME_URL = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const SAVE_KEY = 'depthcrawl-idle-save-v1';

// ------------------------------------------------------------- find playwright
function findPlaywright() {
  const tries = [];
  if (process.env.DC_PLAYWRIGHT) tries.push(process.env.DC_PLAYWRIGHT);
  tries.push('playwright', 'C:/Users/c0nan/c0nan666/tools/tests/node_modules/playwright');
  for (const t of tries) { try { return require(t); } catch (e) { /* next */ } }
  console.error('Playwright not found. Set DC_PLAYWRIGHT to its folder, install it (npm i playwright), or keep\n' +
    'C:/Users/c0nan/c0nan666/tools/tests/node_modules/playwright. Tried: ' + tries.join(', '));
  process.exit(2);
}
const { chromium } = findPlaywright();

// ------------------------------------------------------------------ plumbing
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const T_SCALE = SOFT ? 2.5 : 1;            // software GL is slow: stretch every wait
const tmo = (ms) => Math.round(ms * T_SCALE);
const cases = [];
function test(name, o, fn) { if (typeof o === 'function') { fn = o; o = {}; } cases.push({ name, o, fn }); }
function check(cond, msg) { if (!cond) throw new Error(msg); }

let browser = null;
async function launch() {
  const args = ['--ignore-gpu-blocklist'];
  if (SOFT) args.push('--use-angle=swiftshader', '--enable-unsafe-swiftshader');
  if (HEADED) args.push('--window-position=' + POS, '--window-size=1400,960');
  browser = await chromium.launch({ headless: !HEADED, args });
}

// A test gets t.page(ctxOptions, seedSave) -> page. Every page's console errors and page errors are collected.
function makeT() {
  const t = { errors: [], contexts: [], notes: [], skipped: null };
  t.skip = (why) => { t.skipped = why; throw Object.assign(new Error('skip'), { isSkip: true }); };
  t.page = async (ctxOpts, seed) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 }, ctxOpts || {}));
    t.contexts.push(ctx);
    // the Google Fonts stylesheet: answer it empty so the run needs no network and logs no failed request
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    // seed localStorage once (the game saves again on unload, so a plain reload must not re-seed)
    if (seed != null) {
      await ctx.addInitScript(([k, v]) => {
        try { if (!sessionStorage.getItem('__seeded')) { localStorage.setItem(k, v); sessionStorage.setItem('__seeded', '1'); } } catch (e) { /* ignore */ }
      }, [SAVE_KEY, typeof seed === 'string' ? seed : JSON.stringify(seed)]);
    }
    const page = await ctx.newPage();
    // (camp3d.js is optional: while it is not in the tree its script tag fails to load, which the page tolerates)
    page.on('console', (m) => { if (m.type() === 'error' && !(/ERR_FILE_NOT_FOUND/.test(m.text()) && /camp3d\.js$/.test((m.location() || {}).url || ''))) t.errors.push('console: ' + m.text()); });
    page.on('pageerror', (e) => t.errors.push('pageerror: ' + (e && e.message || e)));
    return page;
  };
  return t;
}

// ------------------------------------------------------------------- helpers
async function boot(page, o) {
  o = o || {};
  await page.goto(GAME_URL);
  await page.waitForFunction(() => !!window.DCIdle && !!window.DCIdle.state, null, { timeout: tmo(30000) });
  // the auto quality step-down would make slow machines flaky: switch it off (a manual choice does the same)
  await page.evaluate(() => { window.DCIdle.scene3d.auto.on = false; });
  if (o.figures !== false) await waitFigures(page);
}
const has3d = (page) => page.evaluate(() => window.DCIdle.scene3d.mode === '3d');
// 3D: every figure built and the region's scenery up. 2D: nothing to wait for.
async function waitFigures(page, timeout) {
  await page.waitForFunction(() => {
    const d = window.DCIdle.scene3d; if (d.mode !== '3d') return true;
    const i = d.info(); const s3 = d.s3;
    return i.figures.length > 0 && i.figures.every(f => f.ready) && !s3.busy() && (!i.scenery || i.scenery.ready || i.scenery.failed);
  }, null, { timeout: tmo(timeout || 60000) });
}
const giveGold = (page, n) => page.evaluate((n) => { window.DCIdle.state.gold = n; }, n === undefined ? 1e9 : n);
const hireAll = (page) => page.evaluate(() => {
  const { core, state } = window.DCIdle; state.gold = 1e12;
  for (const d of core.DEFS.party) core.actions.hire(state, d.id);
  return core.DEFS.party.filter(d => state.party[d.id] > 0).length;
});
const gotoDepth = (page, d) => page.evaluate((d) => { const { core, state } = window.DCIdle; if (state.maxDepth < d) state.maxDepth = d; return core.actions.setDepth(state, d); }, d);
const tickCore = (page, secs, step) => page.evaluate(([s, st]) => { const { core, state } = window.DCIdle; for (let t = 0; t < s; t += st) core.tick(state, st); }, [secs, step || 1]);
const stat = (page, fn, arg) => page.evaluate(fn, arg);
const strikes = (page) => page.evaluate(() => window.DCIdle.state.stats.strikes);
// a strike only lands on a live monster (and after its cooldown): repeat the input until the counter moves
async function strikeVia(page, input, ms) {
  const end = Date.now() + tmo(ms || 15000);
  while (Date.now() < end) {
    const s0 = await strikes(page);
    await input();
    try { await page.waitForFunction((s) => window.DCIdle.state.stats.strikes > s, s0, { timeout: 700 }); return; } catch (e) { /* monster dead or on cooldown: try again */ }
  }
  throw new Error('no strike registered from the input within ' + (ms || 15000) + 'ms');
}
async function openSettings(page) { await page.click('#btnSettings'); await page.waitForSelector('#modal .dialog', { timeout: tmo(5000) }); }
async function closeDialog(page) { await page.keyboard.press('Escape'); await page.waitForFunction(() => document.getElementById('modal').hidden, null, { timeout: tmo(5000) }); }
// a screenshot of `sel` is decoded in the page: how many different colours does a coarse grid of it hold?
async function colourCount(page, sel) {
  const el = await page.$(sel); check(el, 'no element ' + sel);
  const png = (await el.screenshot()).toString('base64');
  return page.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const seen = new Set(); const N = 24;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const d = x.getImageData(Math.min(img.width - 1, Math.floor((i + 0.5) * img.width / N)), Math.min(img.height - 1, Math.floor((j + 0.5) * img.height / N)), 1, 1).data;
      seen.add((d[0] >> 3) + ',' + (d[1] >> 3) + ',' + (d[2] >> 3));
    }
    return seen.size;
  }, png);
}
// every number reachable from the game state must be finite
const finiteState = (page) => page.evaluate(() => {
  const bad = []; const walk = (v, p, d) => {
    if (d > 8) return;
    if (typeof v === 'number') { if (!isFinite(v)) bad.push(p + '=' + v); }
    else if (v && typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], p + '.' + k, d + 1);
  };
  walk(window.DCIdle.state, 'state', 0); return bad.slice(0, 5);
});
const TAB_IDS = ['hero', 'party', 'gear', 'trades', 'camp', 'ascend', 'records'];
// which region key a depth belongs to, and one mid-region depth per region
const regionDepths = (page) => page.evaluate(() => {
  const { core, state } = window.DCIdle, out = {};
  for (let d = 1; d <= 400; d++) { const k = core.view.biome(d).key; (out[k] = out[k] || []).push(d); }
  const res = []; for (const k of Object.keys(out)) res.push({ key: k, depth: out[k][Math.min(out[k].length - 1, 10)] });
  return res;
});

// ---------------------------------------------------------------------- tests
test('boot', async (t) => {
  const page = await t.page();
  await boot(page);
  check(await page.evaluate(() => !!window.DCIdle.core && !!window.DCIdle.ui && !!window.DCIdle.scene), 'DCIdle handle incomplete');
  const box = await (await page.$('#scene')).boundingBox();
  check(box && box.width > 100 && box.height > 100, 'scene canvas has no size: ' + JSON.stringify(box));
  check(await page.evaluate(() => { const c = document.getElementById('scene'); return c.width > 0 && c.height > 0; }), 'scene canvas backing store is empty');
  await page.waitForFunction(() => document.getElementById('mpName').textContent.trim().length > 0, null, { timeout: tmo(20000) });
  const g0 = await page.evaluate(() => window.DCIdle.state.gold);
  await page.waitForFunction((g) => window.DCIdle.state.gold > g, g0, { timeout: tmo(30000) });
  await page.waitForFunction(() => parseFloat(document.getElementById('cGold').textContent) >= 0 && document.getElementById('cGold').textContent.length > 0);
});

test('3D mode', async (t) => {
  const page = await t.page();
  await boot(page, { figures: false });
  if (!(await has3d(page))) { const off = await page.evaluate(() => window.DCIdle.scene3d.off); t.skip('WebGL unavailable (3D off=' + off + ')'); }
  await waitFigures(page);
  const info = await page.evaluate(() => window.DCIdle.scene3d.info());
  check(info.figures.length >= 2, 'expected hero and monster figures, got ' + info.figures.length);
  check(info.figures.every(f => f.ready), 'figures not ready');
  await page.waitForFunction(() => { const i = window.DCIdle.scene3d.info(); return i.renderer && i.renderer.calls > 0; }, null, { timeout: tmo(15000) });
  // let the opaque scenery come up, then the picture must hold many colours
  await page.waitForFunction(() => { const i = window.DCIdle.scene3d.info(); return i.scenery && i.scenery.ready; }, null, { timeout: tmo(60000) });
  const n = await colourCount(page, '#scenewrap');
  check(n >= 6, 'the 3D scene looks blank: only ' + n + ' distinct colours in the grid');
});

test('quality switch', { timeout: 240000 }, async (t) => {
  const page = await t.page();
  await boot(page);
  const can3d = await has3d(page);
  if (!can3d) t.notes.push('no WebGL: only the 2D button is tested');
  const order = can3d ? ['high', 'medium', 'low', '2d', 'medium'] : ['2d'];
  const label = { high: 'High', medium: 'Medium', low: 'Low', '2d': '2D' };
  for (const q of order) {
    await openSettings(page);
    const btn = page.locator('#modal .seg[aria-label="Scene quality"] button', { hasText: new RegExp('^' + label[q] + '$') });
    await btn.click({ timeout: tmo(5000) });
    await page.waitForFunction((q) => window.DCIdle.scene3d.quality === q, q);
    await closeDialog(page);
    if (q === '2d' || !can3d) check(await page.evaluate(() => window.DCIdle.scene3d.mode === '2d'), 'expected 2D mode after ' + q);
    else { await page.waitForFunction(() => window.DCIdle.scene3d.mode === '3d', null, { timeout: tmo(20000) }); await waitFigures(page); }
    // the game keeps running at every setting
    const g = await page.evaluate(() => window.DCIdle.state.run.time);
    await page.waitForFunction((g) => window.DCIdle.state.run.time > g + 0.5, g, { timeout: tmo(15000) });
  }
});

test('strike', async (t) => {
  const page = await t.page();
  await boot(page);
  const box = await (await page.$('#scene')).boundingBox();
  await strikeVia(page, () => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2));
  await strikeVia(page, () => page.keyboard.press('Space'));
});

test('tabs', async (t) => {
  const page = await t.page();
  await boot(page, { figures: false });
  const names = { hero: 'Hero', party: 'Party', gear: 'Gear', trades: 'Trades', camp: 'Camp', ascend: 'Ascend', records: 'Records' };
  const expectOnly = async (id, how) => {
    for (const o of TAB_IDS) {
      const vis = await page.isVisible('#panel-' + o), sel = await page.getAttribute('#tab-' + o, 'aria-selected');
      check(vis === (o === id), how + ': panel-' + o + ' visible=' + vis + ' (wanted ' + (o === id) + ')');
      check(sel === String(o === id), how + ': tab-' + o + ' aria-selected=' + sel);
    }
  };
  for (let i = 0; i < TAB_IDS.length; i++) { await page.keyboard.press(String(i + 1)); await expectOnly(TAB_IDS[i], 'key ' + (i + 1)); }
  await page.keyboard.press('1');
  for (const id of TAB_IDS.slice().reverse()) {
    await page.click('#tab-' + id); await expectOnly(id, 'click ' + names[id]);
    check((await page.textContent('#tab-' + id)).includes(names[id]), 'tab label for ' + id);
  }
});

test('buy', async (t) => {
  const page = await t.page();
  await boot(page);
  await giveGold(page, 1e9);
  const tid = await page.evaluate(() => window.DCIdle.core.DEFS.training[0].id);
  const l0 = await page.evaluate((id) => window.DCIdle.state.training[id] | 0, tid);
  await page.keyboard.press('1');
  const buy = page.locator('#panel-hero .up-row .buy').first();
  await page.waitForFunction(() => !document.querySelector('#panel-hero .up-row .buy').classList.contains('is-off') && !document.querySelector('#panel-hero .up-row .buy').disabled, null, { timeout: tmo(10000) });
  await buy.click();
  await page.waitForFunction(([id, l]) => window.DCIdle.state.training[id] > l, [tid, l0], { timeout: tmo(5000) });
  // hire the first companion with its button: a party figure joins the 3D scene
  await giveGold(page, 1e9);
  await page.keyboard.press('2');
  const hire = page.locator('#panel-party .up-row .buy').first();
  check((await hire.textContent()).includes('Hire'), 'first party button should say Hire: ' + await hire.textContent());
  await page.waitForFunction(() => { const b = document.querySelector('#panel-party .up-row .buy'); return !b.disabled && !b.classList.contains('is-off'); }, null, { timeout: tmo(10000) });
  const n0 = await page.evaluate(() => window.DCIdle.scene3d.mode === '3d' ? window.DCIdle.scene3d.info().figures.filter(f => f.kind !== 'mon' && f.kind !== 'hero').length : -1);
  await hire.click();
  const pid = await page.evaluate(() => window.DCIdle.core.DEFS.party[0].id);
  await page.waitForFunction((id) => window.DCIdle.state.party[id] > 0, pid, { timeout: tmo(5000) });
  if (n0 >= 0) {
    await page.waitForFunction((n) => window.DCIdle.scene3d.info().figures.filter(f => f.kind !== 'mon' && f.kind !== 'hero').length > n, n0, { timeout: tmo(20000) });
    await waitFigures(page);
  } else t.notes.push('2D: only the state change was checked');
});

test('gear tooltip', async (t) => {
  const page = await t.page();
  await boot(page);
  // speed the drops up: tick the core until something is worn
  const got = await page.evaluate(() => {
    const { core, state } = window.DCIdle; state.hero.hp = 1e9; state.gold = 1e9;
    for (let i = 0; i < 6000; i++) { core.tick(state, 1); if (Object.values(state.gear).some(Boolean)) break; }
    return Object.entries(state.gear).filter(e => e[1]).map(e => e[0]);
  });
  check(got.length > 0, 'no gear dropped after 6000 simulated seconds');
  const slot = got[0];
  await page.keyboard.press('3');
  const idx = await page.evaluate((s) => window.DCIdle.core.DEFS.slots.findIndex(x => x.id === s), slot);
  const btn = page.locator('#panel-gear .doll-slot').nth(idx);
  const name = await page.evaluate((s) => window.DCIdle.state.gear[s].n, slot);
  await page.waitForFunction(([i]) => { const c = document.querySelectorAll('#panel-gear .doll-slot')[i]; return c && c.querySelector('.up') !== null; }, [idx]);
  await btn.hover();
  await page.waitForFunction(() => !document.getElementById('tooltip').hidden, null, { timeout: tmo(5000) });
  let txt = await page.textContent('#tooltip');
  check(txt.includes(name), 'tooltip lacks item name "' + name + '": ' + txt);
  check(!txt.includes('(base'), 'unforged item should not show (base: ' + txt);
  // reforge through the core, then hover again
  const forged = await page.evaluate((s) => { const { core, state } = window.DCIdle; state.shards = 1e6; return core.actions.reforge(state, s); }, slot);
  check(forged, 'reforge refused');
  // the panel refreshes a few times a second: wait until the slot shows the upgrade
  await page.waitForFunction(([i]) => /\+1/.test(document.querySelectorAll('#panel-gear .doll-slot')[i].querySelector('.up').textContent), [idx], { timeout: tmo(8000) });
  await page.mouse.move(5, 5);
  await page.waitForFunction(() => document.getElementById('tooltip').hidden, null, { timeout: tmo(5000) });
  await btn.hover();
  await page.waitForFunction(() => !document.getElementById('tooltip').hidden, null, { timeout: tmo(5000) });
  txt = await page.textContent('#tooltip');
  check(txt.includes('(base'), 'reforged item tooltip lacks "(base": ' + txt);
});

test('save and reload', async (t) => {
  const page = await t.page();
  await boot(page);
  await hireAll(page);
  await giveGold(page, 5e6);
  await gotoDepth(page, 4);
  const before = await page.evaluate(() => {
    const { core, state } = window.DCIdle; window.DCIdle.save();
    return { depth: state.depth, maxDepth: state.maxDepth, gold: state.gold, party: JSON.parse(JSON.stringify(state.party)) };
  });
  await page.reload();
  await page.waitForFunction(() => !!window.DCIdle, null, { timeout: tmo(30000) });
  const after = await page.evaluate(() => { const s = window.DCIdle.state; return { depth: s.depth, maxDepth: s.maxDepth, gold: s.gold, party: s.party }; });
  check(after.depth === before.depth, 'depth ' + before.depth + ' -> ' + after.depth);
  check(after.maxDepth === before.maxDepth, 'maxDepth lost');
  check(after.gold >= before.gold * 0.99, 'gold ' + before.gold + ' -> ' + after.gold);
  check(JSON.stringify(after.party) === JSON.stringify(before.party), 'party differs: ' + JSON.stringify(before.party) + ' vs ' + JSON.stringify(after.party));
  await waitFigures(page);
  if (await has3d(page)) {
    const cnt = () => window.DCIdle.scene3d.info().figures.filter(f => f.kind !== 'mon' && f.kind !== 'hero').length;
    await page.waitForFunction("(" + cnt.toString() + ")() >= 1", null, { timeout: tmo(8000) }).catch(() => {});
    const n = await page.evaluate(cnt);
    check(n >= 1, 'party figures missing after reload');
  }
});

test('corrupt save', async (t) => {
  const page = await t.page(null, 'this is {not a save');
  await boot(page, { figures: false });
  await page.waitForFunction(() => document.getElementById('toasts').textContent.includes('Saved game unreadable'), null, { timeout: tmo(10000) });
  const s = await page.evaluate(() => ({ depth: window.DCIdle.state.depth, gold: window.DCIdle.state.gold, kept: localStorage.getItem('depthcrawl-idle-save-v1-unreadable') }));
  check(s.depth === 1, 'a fresh game should start at depth 1, got ' + s.depth);
  check(s.gold < 1000, 'fresh game gold ' + s.gold);
  check(s.kept === 'this is {not a save', 'the unreadable save was not set aside');
});

test('offline gains dialog', async (t) => {
  // 1. play a little in a throwaway page and take its save
  const p1 = await t.page();
  await boot(p1, { figures: false });
  await p1.evaluate(() => { const { core, state } = window.DCIdle; state.gold = 1e5; for (const d of core.DEFS.training) core.actions.buyTraining(state, d.id, 5); });
  await tickCore(p1, 300, 1);
  const wrapper = await p1.evaluate(() => { const { core, state, ui } = window.DCIdle; return { app: 'depthcrawl-idle', v: 1, at: Date.now() - 6 * 3600 * 1000, ui: ui, core: JSON.parse(core.save(state)) }; });
  const goldThen = wrapper.core.gold;
  await p1.context().close();
  // 2. a save that is six hours old
  const page = await t.page(null, wrapper);
  await boot(page, { figures: false });
  await page.waitForSelector('#modal .dialog', { timeout: tmo(10000) });
  const txt = await page.textContent('#modal .dialog');
  check(txt.includes('While you were away'), 'no offline dialog title: ' + txt.slice(0, 80));
  check(/Gold earned/.test(txt) && /Monsters slain/.test(txt), 'no gains listed: ' + txt.slice(0, 200));
  check(/6h/.test(txt), 'away time not shown as ~6h: ' + txt.slice(0, 200));
  check(await page.evaluate((g) => window.DCIdle.state.gold > g, goldThen), 'gold did not grow while away');
  await page.locator('#modal .dialog button', { hasText: 'Back to the depths' }).click();
  await page.waitForFunction(() => document.getElementById('modal').hidden, null, { timeout: tmo(5000) });
});

test('fullscreen', async (t) => {
  const page = await t.page();
  await boot(page);
  if (!(await page.isVisible('#btnFull'))) t.skip('fullscreen button hidden: fullscreen unavailable here');
  const w0 = await page.evaluate(() => document.getElementById('scene').getBoundingClientRect().width);
  await page.click('#btnFull');
  try { await page.waitForFunction(() => (document.fullscreenElement || document.webkitFullscreenElement) && (document.fullscreenElement || document.webkitFullscreenElement).id === 'scenewrap', null, { timeout: tmo(6000) }); }
  catch (e) { t.skip('the browser refused fullscreen (headless?)'); }
  await page.waitForFunction((w) => document.getElementById('scene').getBoundingClientRect().width !== w || document.getElementById('scenewrap').getBoundingClientRect().height >= window.innerHeight - 2, w0, { timeout: tmo(8000) });
  await page.waitForFunction(() => /Leave/.test(document.getElementById('btnFull').getAttribute('aria-label') || ''), null, { timeout: tmo(4000) }).catch(() => {});
  const r = await page.evaluate(() => { const b = document.getElementById('scenewrap').getBoundingClientRect(); return { w: b.width, h: b.height, iw: innerWidth, ih: innerHeight, label: document.getElementById('btnFull').getAttribute('aria-label') }; });
  check(Math.abs(r.w - r.iw) < 3 && Math.abs(r.h - r.ih) < 3, 'scene does not fill the screen: ' + JSON.stringify(r));
  check(/Leave/.test(r.label), 'fullscreen button label did not flip: ' + r.label);
  await waitFigures(page);
  await page.keyboard.press('f');
  await page.waitForFunction(() => !document.fullscreenElement && !document.webkitFullscreenElement, null, { timeout: tmo(8000) });
  await page.waitForFunction((w) => Math.abs(document.getElementById('scene').getBoundingClientRect().width - w) < 3, w0, { timeout: tmo(8000) });
});

test('regions', { timeout: 600000 }, async (t) => {
  const page = await t.page();
  await boot(page);
  const regions = await regionDepths(page);
  check(regions.length === 10, 'expected 10 regions, found ' + regions.map(r => r.key));
  const is3d = await has3d(page);
  const mem = () => page.evaluate(() => { const i = window.DCIdle.scene3d.info(); return i.renderer ? { g: i.renderer.geometries, tx: i.renderer.textures } : null; });
  const visit = async (r) => {
    // the hero would die far down here and be carried back up: keep it alive and on this depth while the scenery builds
    await page.evaluate((d) => {
      const { core, state } = window.DCIdle; window.__pinDepth = d;
      if (!window.__pin) window.__pin = setInterval(() => {
        const s = window.DCIdle.state, m = window.DCIdle.core.view.hero(s).maxHp;
        if (s.hero.dead) s.hero.dead = 0; s.hero.hp = m;
        if (s.depth !== window.__pinDepth) { s.maxDepth = Math.max(s.maxDepth, window.__pinDepth); window.DCIdle.core.actions.setDepth(s, window.__pinDepth); }
      }, 40);
      if (state.auto.descend) core.actions.toggleAuto(state, 'descend', false);
    }, r.depth);
    await gotoDepth(page, r.depth);
    if (!is3d) { await sleep(150); return; }
    try {
      await page.waitForFunction((k) => { const i = window.DCIdle.scene3d.info(); return i.scenery && i.scenery.key === k && i.scenery.ready && !i.scenery.failed; }, r.key, { timeout: tmo(60000) });
      await waitFigures(page);
    } catch (e) {
      const i = await page.evaluate(() => { const d = window.DCIdle, s = d.scene3d.info().scenery; return { depth: d.state.depth, scenery: s && { key: s.key, ready: s.ready, building: s.building, failed: s.failed }, mode: d.scene3d.mode }; });
      throw new Error('region ' + r.key + ' (depth ' + r.depth + ') never became ready: ' + JSON.stringify(i));
    }
  };
  const seen = [];
  for (const r of regions) { await visit(r); seen.push(r.key); }
  if (!is3d) { t.notes.push('2D: depths only (no scenery)'); return; }
  const m1 = await mem();
  for (const r of regions) await visit(r);
  const m2 = await mem();
  for (const r of regions) await visit(r);
  const m3 = await mem();
  t.notes.push('geometries/textures after cycle 1,2,3: ' + [m1, m2, m3].map(m => m.g + '/' + m.tx).join('  '));
  check(m3.g <= m2.g + Math.max(40, m2.g * 0.15), 'geometries keep growing: ' + m1.g + ' -> ' + m2.g + ' -> ' + m3.g);
  check(m3.tx <= m2.tx + Math.max(20, m2.tx * 0.15), 'textures keep growing: ' + m1.tx + ' -> ' + m2.tx + ' -> ' + m3.tx);
});

test('phone layout', async (t) => {
  const page = await t.page({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await boot(page);
  const r = await page.evaluate(() => {
    const iw = window.innerWidth, rect = (id) => { const b = document.querySelector(id).getBoundingClientRect(); return { l: b.left, r: b.right, w: b.width, h: b.height }; };
    return { iw, sw: document.documentElement.scrollWidth, bw: document.body.scrollWidth, scene: rect('#scene'), hero: rect('#herobar'), tabs: rect('#tabs') };
  });
  check(r.sw <= r.iw, 'horizontal scroll: scrollWidth ' + r.sw + ' > innerWidth ' + r.iw);
  for (const k of ['scene', 'hero', 'tabs']) {
    check(r[k].w > 50 && r[k].h > 10, k + ' has no size ' + JSON.stringify(r[k]));
    check(r[k].l >= -1 && r[k].r <= r.iw + 1, k + ' leaves the viewport: ' + JSON.stringify(r[k]) + ' vs ' + r.iw);
  }
  await page.tap('#tab-gear');
  await page.waitForFunction(() => document.getElementById('panel-gear').classList.contains('on'), null, { timeout: tmo(5000) });
  await page.tap('#tab-party');
  await page.waitForFunction(() => document.getElementById('panel-party').classList.contains('on') && !document.getElementById('panel-gear').classList.contains('on'), null, { timeout: tmo(5000) });
  const sw = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  check(sw, 'horizontal scroll after switching tabs');
});

test('reduced motion', async (t) => {
  const page = await t.page({ reducedMotion: 'reduce' });
  await boot(page);
  check(await page.evaluate(() => window.DCIdle.ui.reduced === true), 'ui.reduced should be on under prefers-reduced-motion');
  const g0 = await page.evaluate(() => window.DCIdle.state.gold);
  await page.waitForFunction((g) => window.DCIdle.state.gold > g, g0, { timeout: tmo(30000) });
  await strikeVia(page, () => page.keyboard.press('Space'));
  if (await has3d(page)) await page.waitForFunction(() => { const i = window.DCIdle.scene3d.info(); return i.renderer && i.renderer.calls > 0; }, null, { timeout: tmo(10000) });
  const n = await colourCount(page, '#scenewrap');
  check(n >= 4, 'the scene looks blank under reduced motion: ' + n + ' colours');
});

test('long run', { timeout: 600000 }, async (t) => {
  const page = await t.page();
  await boot(page);
  const heap = () => page.evaluate(() => performance.memory ? performance.memory.usedJSHeapSize : null);
  await page.evaluate(() => { const { core, state } = window.DCIdle; state.gold = 1e9; for (const d of core.DEFS.party) core.actions.hire(state, d.id); for (const d of core.DEFS.training) core.actions.buyTraining(state, d.id, 'max'); });
  await sleep(500);
  const h0 = await heap(); const f0 = await page.evaluate(() => window.DCIdle.perf.n);
  const simulated = { secs: 0 };
  for (let i = 0; i < 12; i++) { // 12 x (30 min analytic + 20 s of normal ticks) with the page drawing in between
    const secs = await page.evaluate(() => { const { core, state } = window.DCIdle; core.tick(state, 1800); for (let k = 0; k < 20; k++) core.tick(state, 1); return 1820; });
    simulated.secs += secs;
    await sleep(120);
    const bad = await finiteState(page);
    check(bad.length === 0, 'non-finite state after ' + simulated.secs + 's: ' + bad.join(', '));
  }
  const info = await page.evaluate(() => { const { core, state } = window.DCIdle; const v = core.view.progress(state); return { gold: state.gold, depth: state.depth, maxDepth: state.maxDepth, level: state.hero.lvl, shown: document.getElementById('cGold').textContent, dd: document.getElementById('dDepth').textContent }; });
  check(isFinite(info.gold) && isFinite(info.depth) && info.depth >= 1, 'bad gold/depth: ' + JSON.stringify(info));
  check(!/NaN|undefined|Infinity/.test(info.shown + info.dd), 'NaN on screen: ' + JSON.stringify(info));
  const f1 = await page.evaluate(() => window.DCIdle.perf.n);
  check(f1 > f0, 'the page stopped drawing during the long run');
  await waitFigures(page);
  const h1 = await heap();
  if (h0 != null && h1 != null) { t.notes.push('heap ' + (h0 / 1e6).toFixed(0) + ' -> ' + (h1 / 1e6).toFixed(0) + ' MB, depth ' + info.depth + ', ' + (simulated.secs / 3600).toFixed(1) + ' simulated h'); check(h1 < h0 + 200e6, 'heap grew from ' + (h0 / 1e6).toFixed(0) + ' to ' + (h1 / 1e6).toFixed(0) + ' MB'); }
  else t.notes.push('performance.memory unavailable: heap not checked');
});

// ------------------------------------------------- companion abilities, talents and formation
// (dev-only: synthetic core events pushed into state.events play as if the core had sent them)
const pushEvents = (page, evs) => page.evaluate((a) => { for (const e of a) window.DCIdle.state.events.push(e); }, evs);
async function openParty(page, touch) {
  if (touch) await page.tap('#tab-party'); else await page.click('#tab-party');
  await page.waitForFunction(() => document.getElementById('panel-party').classList.contains('on'), null, { timeout: tmo(5000) });
}

test('ability badges', async (t) => {
  const page = await t.page();
  await boot(page);
  const n = await hireAll(page);
  await openParty(page);
  await page.waitForFunction((n) => document.querySelectorAll('#panel-party .ab-badge:not(.off)').length === n, n, { timeout: tmo(5000) });
  const r = await page.evaluate(() => [...document.querySelectorAll('#panel-party .up-row')].map(row => ({ badge: !!row.querySelector('.ab-badge'), pips: row.querySelectorAll('.tpips .tp').length, sk: (row.querySelector('.up-sk') || {}).textContent || '' })));
  check(r.length === 8 && r.every(x => x.badge && x.pips === 5 && x.sk.length > 3), 'every companion row needs a badge, 5 talent pips and an ability line: ' + JSON.stringify(r));
  // a cooldown shows as the badge's sweep
  await page.evaluate(() => { const s = window.DCIdle.state; s.cd[1] = 2.5; });
  await page.waitForFunction(() => parseFloat(document.querySelectorAll('#panel-party .ab-badge')[1].style.getPropertyValue('--p')) > 0, null, { timeout: tmo(5000) });
});

test('formation swap', async (t) => {
  const page = await t.page({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await boot(page);
  await hireAll(page);
  await waitFigures(page);
  await openParty(page, true);
  await page.waitForSelector('.fm-tile[data-id="rogue"]', { timeout: tmo(5000) });
  const f0 = await page.evaluate(() => Object.assign({}, window.DCIdle.state.form));
  check(f0.rogue === 0 && f0.wizard === 1, 'unexpected home rows: ' + JSON.stringify(f0));
  await page.tap('.fm-tile[data-id="rogue"]');
  await page.waitForSelector('.fm-tile.sel[data-id="rogue"]', { timeout: tmo(3000) });
  await page.tap('.fm-tile[data-id="wizard"]');
  await page.waitForFunction(() => window.DCIdle.state.form.rogue === 1 && window.DCIdle.state.form.wizard === 0, null, { timeout: tmo(3000) });
  // the tiles move to their new rows and (in 3D) the figures follow
  await page.waitForFunction(() => document.querySelectorAll('.fm-row')[0].querySelector('.fm-tile[data-id="wizard"]') && document.querySelectorAll('.fm-row')[1].querySelector('.fm-tile[data-id="rogue"]'), null, { timeout: tmo(3000) });
  if (await has3d(page)) await page.waitForFunction(() => { const p = window.DCIdle.scene3d.info().party || []; const w = p.find(x => x.id === 'wizard'), r = p.find(x => x.id === 'rogue'); return w && r && w.row === 0 && r.row === 1; }, null, { timeout: tmo(5000) });
  // two in the same row: the second tap only moves the selection
  await page.tap('.fm-tile[data-id="fighter"]'); await page.tap('.fm-tile[data-id="paladin"]');
  check(await page.evaluate(() => window.DCIdle.state.form.fighter === 0 && window.DCIdle.state.form.paladin === 0), 'a same-row tap must not swap');
});

test('talent picker', async (t) => {
  const page = await t.page();
  await boot(page, { figures: false });
  await page.evaluate(() => { const { core, state } = window.DCIdle; state.gold = 1e30; for (const d of core.DEFS.party) core.actions.hire(state, d.id); core.actions.levelParty(state, 'rogue', 59); if (state.auto.talents) core.actions.toggleAuto(state, 'talents', false); state.tal.rogue = [0, 0, 0, 0, 0]; });
  await openParty(page);
  await page.click('#panel-party .tpips >> nth=1'); // (the rogue's row)
  await page.waitForSelector('#modal .tal-card', { timeout: tmo(5000) });
  const tiers = await page.evaluate(() => [...document.querySelectorAll('#modal .tal-tier')].map(x => x.querySelectorAll('.tal-card').length));
  check(tiers.length === 5 && tiers[2] === 3, 'expected 5 tiers, three cards at Lv 50: ' + JSON.stringify(tiers));
  await page.click('#modal .tal-card[data-k="2:2"]');
  await page.waitForFunction(() => window.DCIdle.state.tal.rogue[2] === 2, null, { timeout: tmo(3000) });
  check(await page.evaluate(() => document.querySelector('#modal .tal-card[data-k="2:2"]').classList.contains('on')), 'the chosen card is not marked');
  const a0 = await page.evaluate(() => !!window.DCIdle.state.auto.talents);
  await page.click('#modal .tal-foot .toggle');
  await page.waitForFunction((a) => !!window.DCIdle.state.auto.talents !== a, a0, { timeout: tmo(3000) });
  check(await page.evaluate(() => document.querySelector('#modal .tal-foot .toggle').getAttribute('aria-pressed')) === String(!a0), 'the auto toggle does not show its state');
  await closeDialog(page);
});

test('ability casts', { timeout: 180000 }, async (t) => {
  const page = await t.page();
  await boot(page);
  await hireAll(page);
  await waitFigures(page);
  const casts = [
    { t: 'cast', src: 'fighter', skill: 'cry', fx: 'warcry', target: 'party', dur: 6 },
    { t: 'cast', src: 'rogue', skill: 'backstab', fx: 'backstab', target: 'mon', dur: 0, dmg: 50 }, { t: 'hit', src: 'rogue', skill: 'backstab', dmg: 50, crit: true, n: 3 },
    { t: 'cast', src: 'cleric', skill: 'hallow', fx: 'heal', target: 'hero', dur: 6, heal: 5 },
    { t: 'cast', src: 'ranger', skill: 'volley', fx: 'volley', target: 'mon', dur: 4 }, { t: 'hit', src: 'ranger', skill: 'volley', dmg: 30, crit: false, n: 6 },
    { t: 'cast', src: 'wizard', skill: 'fireball', fx: 'fireball', target: 'mon', dur: 5, dmg: 90, note: 'shatter' },
    { t: 'cast', src: 'barbarian', skill: 'rage', fx: 'rage', target: 'self', dur: 6 },
    { t: 'cast', src: 'paladin', skill: 'aegis', fx: 'shield', target: 'hero', dur: 10, ward: 30 },
    { t: 'cast', src: 'warlock', skill: 'hex', fx: 'curse', target: 'mon', dur: 8, note: 'suppress:shielded' },
    { t: 'cast', src: 'paladin', skill: 'aegis', fx: 'smite', target: 'mon', dur: 0, dmg: 20, note: 'smite' },
    { t: 'cast', src: 'warlock', skill: 'hex', fx: 'drain', target: 'mon', dur: 0, dmg: 20, note: 'siphon' },
    { t: 'block', src: 'paladin', dmg: 10 }, { t: 'heroHurt', dmg: 0, kind: 'breath', hits: 1, absorbed: 10 }, { t: 'stagger', ids: ['fighter', 'paladin'] }
  ];
  for (const mode of ['3d', '2d']) {
    if (mode === '2d') { await page.evaluate(() => window.DCIdle.scene3d.setQuality('2d')); await page.waitForFunction(() => window.DCIdle.scene3d.mode === '2d', null, { timeout: tmo(10000) }); }
    else if (!(await has3d(page))) continue;
    const n0 = await page.evaluate(() => window.DCIdle.perf.n);
    for (const e of casts) { await pushEvents(page, [e]); await sleep(120); }
    await sleep(1500);
    check(await page.evaluate((n) => window.DCIdle.perf.n > n, n0), 'the page stopped drawing during the casts (' + mode + ')');
    if (mode === '3d') { const fx = await page.evaluate(() => window.DCIdle.scene3d.info().fx); check(fx && fx.pools, 'no fx manager in 3D: ' + JSON.stringify(fx)); }
  }
});

test('phone party panel', async (t) => {
  const page = await t.page({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await boot(page);
  await hireAll(page);
  await openParty(page, true);
  await page.waitForSelector('details.form .fm-tile', { timeout: tmo(5000) });
  await page.evaluate(() => { const s = window.DCIdle.state; s.aura.cry = 5; s.aura.rage = 5; s.aura.mark = 3; s.aura.hex = 4; s.ward = 10; });
  await sleep(500);
  const r = await page.evaluate(() => ({ iw: window.innerWidth, sw: document.documentElement.scrollWidth, bw: document.body.scrollWidth,
    wide: [...document.querySelectorAll('#panel-party *, #auraTray *, #herobar *')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.right > window.innerWidth + 1; }).map(e => e.className || e.tagName).slice(0, 5) }));
  check(r.sw <= r.iw && r.bw <= r.iw, 'horizontal scroll with the Party tab open: ' + JSON.stringify(r));
  check(r.wide.length === 0, 'elements past the right edge: ' + JSON.stringify(r.wide));
});

// ------------------------------------------------------------------- the Camp
async function openCamp(page, touch) {
  if (touch) await page.tap('#tab-camp'); else await page.click('#tab-camp');
  await page.waitForFunction(() => document.getElementById('panel-camp').classList.contains('on'), null, { timeout: tmo(5000) });
}
const giveMats = (page, n) => page.evaluate((n) => { const s = window.DCIdle.state; for (const k of ['ore', 'fish', 'logs', 'herbs']) s.mats[k] = n; window.DCIdle.refresh(); }, n);
const campRow = (id) => '#panel-camp .cp-row[data-id="' + id + '"]';
// a fake DCCamp3D that records every call (installed before the page's scripts; a real camp3d.js cannot replace it)
const CAMP_STUB = () => {
  const calls = window.__c3calls = [];
  const rec = (n) => function () { calls.push([n].concat([].slice.call(arguments))); };
  const stub = { create(o) {
    calls.push(['create', o && o.canvas && o.canvas.tagName, o && o.quality, o && o.calm]);
    window.__c3canvas = o && o.canvas;
    return { setState(s) { calls.push(['setState', JSON.parse(JSON.stringify(s))]); }, pick(x, y) { calls.push(['pick', x, y]); return window.__pickId || null; },
      select: rec('select'), start: rec('start'), stop: rec('stop'), resize: rec('resize'), setQuality: rec('setQuality'), setCalm: rec('setCalm'), dispose: rec('dispose'), info() { return { stub: true }; } };
  } };
  Object.defineProperty(window, 'DCCamp3D', { get() { return stub; }, set() { /* keep the stub */ }, configurable: true });
};

test('camp build', async (t) => {
  const page = await t.page();
  await boot(page, { figures: false });
  await page.evaluate(() => window.DCIdle.scene3d.setQuality('2d')); // (the strip: the same in every browser)
  await openCamp(page);
  await page.waitForFunction(() => document.querySelectorAll('#panel-camp .cp-row').length === 7, null, { timeout: tmo(5000) });
  check(await page.isVisible('#panel-camp .cp-hint'), 'the first-time hint is missing while nothing stands');
  await giveMats(page, 999);
  await page.waitForFunction((s) => !document.querySelector(s + ' .cp-buy').classList.contains('is-off'), campRow('forge'), { timeout: tmo(5000) });
  await page.click(campRow('forge') + ' .cp-buy');
  await page.waitForFunction(() => window.DCIdle.state.camp.job && window.DCIdle.state.camp.job.id === 'forge', null, { timeout: tmo(3000) });
  await page.waitForFunction(() => /Building: Forge to level 1/.test(document.querySelector('#panel-camp .cpc-t').textContent), null, { timeout: tmo(3000) });
  const r = await page.evaluate(() => ({ prog: !document.querySelector('#panel-camp .cp-row[data-id="forge"] .cp-prog').hidden,
    others: [...document.querySelectorAll('#panel-camp .cp-row:not([data-id="forge"]) .cp-buy')].map(b => b.classList.contains('is-off') && b.getAttribute('aria-disabled') === 'true'),
    whys: [...document.querySelectorAll('#panel-camp .cp-row:not([data-id="forge"]) .cp-why')].map(w => w.textContent), cancel: !document.querySelector('#panel-camp .cpc-x').hidden }));
  check(r.prog && r.cancel, 'the job shows no progress or no Cancel: ' + JSON.stringify(r));
  check(r.others.every(Boolean) && r.whys.every(w => w === 'Builders are busy'), 'the other Build buttons should be off, saying why: ' + JSON.stringify(r));
  // the time runs on: the Forge stands at level 1, says so, and logs it
  await tickCore(page, 31, 0.5);
  await page.waitForFunction(() => window.DCIdle.state.camp.lv.forge === 1 && /Lv 1 \/ 10/.test(document.querySelector('#panel-camp .cp-row[data-id="forge"] .up-lv').textContent), null, { timeout: tmo(5000) });
  await page.waitForFunction(() => /The Forge is now level 1/.test(document.getElementById('log').textContent), null, { timeout: tmo(5000) });
  check(await page.evaluate(() => /Builders are free/.test(document.querySelector('#panel-camp .cpc-t').textContent)), 'the builders strip did not return to idle');
  check(!(await page.isVisible('#panel-camp .cp-hint')), 'the hint should go once a building stands');
  // the tab dot: something affordable and the builders free
  await page.click('#tab-hero'); await page.evaluate(() => window.DCIdle.refresh());
  check(await page.evaluate(() => document.getElementById('tab-camp').classList.contains('has-buy')), 'the Camp tab has no dot with the builders free and materials in store');
});

test('camp cancel', async (t) => {
  const page = await t.page();
  await boot(page, { figures: false });
  await openCamp(page);
  await giveMats(page, 100);
  await page.evaluate(() => { window.DCIdle.state.camp.lv.tavern = 3; window.DCIdle.refresh(); });
  await page.click(campRow('tavern') + ' .cp-buy');
  await page.waitForFunction(() => window.DCIdle.state.camp.job && window.DCIdle.state.camp.job.id === 'tavern', null, { timeout: tmo(3000) });
  const paid = await page.evaluate(() => ({ fish: window.DCIdle.state.mats.fish, herbs: window.DCIdle.state.mats.herbs }));
  check(paid.fish < 100 && paid.herbs < 100, 'nothing was paid: ' + JSON.stringify(paid));
  await page.click('#panel-camp .cpc-x');
  await page.waitForFunction(() => /Tap again/.test(document.querySelector('#panel-camp .cpc-x').textContent) && /in full/.test(document.querySelector('#panel-camp .cpc-note').textContent), null, { timeout: tmo(3000) });
  check(await page.evaluate(() => !!window.DCIdle.state.camp.job), 'one tap must not cancel');
  await page.click('#panel-camp .cpc-x');
  await page.waitForFunction(() => !window.DCIdle.state.camp.job, null, { timeout: tmo(3000) });
  const back = await page.evaluate(() => ({ fish: window.DCIdle.state.mats.fish, herbs: window.DCIdle.state.mats.herbs, lv: window.DCIdle.state.camp.lv.tavern }));
  check(back.fish >= 99.9 && back.herbs >= 99.9 && back.lv === 3, 'not refunded: ' + JSON.stringify(back));
  await page.waitForFunction(() => /called off/.test(document.getElementById('log').textContent), null, { timeout: tmo(3000) });
});

test('camp 3D wiring', async (t) => {
  const page = await t.page();
  await page.context().addInitScript(CAMP_STUB);
  await boot(page, { figures: false });
  if (!(await page.evaluate(() => window.DCIdle.scene3d.mode === '3d'))) t.skip('no WebGL: the camp stays 2D');
  check(await page.evaluate(() => window.__c3calls.length === 0), 'the 3D camp must wait for the tab');
  await giveMats(page, 999);
  await page.evaluate(() => { window.DCIdle.state.camp.lv.shrine = 4; });
  await openCamp(page);
  await page.waitForFunction(() => window.__c3calls.some(c => c[0] === 'start'), null, { timeout: tmo(3000) });
  let c = await page.evaluate(() => window.__c3calls);
  const creates = c.filter(x => x[0] === 'create');
  check(creates.length === 1 && creates[0][1] === 'CANVAS' && creates[0][2] === (await page.evaluate(() => window.DCIdle.ui.quality)), 'create: ' + JSON.stringify(creates));
  check(await page.evaluate(() => window.__c3canvas === document.querySelector('#panel-camp canvas.camp3d') && !window.__c3canvas.hidden), 'not the camp canvas, or hidden');
  check(await page.evaluate(() => document.querySelector('#panel-camp .cp-strip').hidden), 'the 2D strip shows beside the 3D view');
  const st = c.filter(x => x[0] === 'setState').pop();
  check(st && st[1].levels.shrine === 4 && st[1].levels.forge === 0 && st[1].job === null && Object.keys(st[1].levels).length === 7, 'setState levels: ' + JSON.stringify(st));
  check(await page.evaluate(() => window.DCIdle.camp3d.mode === '3d' && window.DCIdle.camp3d.running), 'QA handle');
  // a job: setState carries it with its progress, a few times a second
  await page.click(campRow('library') + ' .cp-buy');
  await sleep(1500);
  c = await page.evaluate(() => window.__c3calls.filter(x => x[0] === 'setState' && x[1].job));
  check(c.length >= 3 && c[0][1].job.id === 'library' && c[c.length - 1][1].job.progress > c[0][1].job.progress, 'job feed: ' + c.length + ' ' + JSON.stringify(c.slice(-1)));
  check(c.length <= 12, 'setState too often: ' + c.length + ' in 1.5 s');
  // tab switches stop and start it
  const n0 = await page.evaluate(() => window.__c3calls.length);
  await page.click('#tab-hero');
  check(await page.evaluate((n) => window.__c3calls.slice(n).some(x => x[0] === 'stop') && !window.DCIdle.camp3d.running, n0), 'no stop when the tab closed');
  await openCamp(page);
  check(await page.evaluate((n) => window.__c3calls.slice(n).some(x => x[0] === 'start'), n0), 'no start when the tab opened again');
  check(await page.evaluate(() => window.__c3calls.filter(x => x[0] === 'create').length === 1), 'created twice');
  // a tap on the view picks a building: its card is selected and scrolled to
  await page.evaluate(() => { window.__pickId = 'watchtower'; });
  const box = await (await page.$('#panel-camp canvas.camp3d')).boundingBox();
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.5);
  await page.waitForFunction(() => document.querySelector('#panel-camp .cp-row[data-id="watchtower"]').classList.contains('sel'), null, { timeout: tmo(3000) });
  c = await page.evaluate(() => window.__c3calls);
  const pk = c.filter(x => x[0] === 'pick').pop();
  check(pk && Math.abs(pk[1] - (box.x + box.width * 0.6)) < 2, 'pick got no client coordinates: ' + JSON.stringify(pk));
  check(c.filter(x => x[0] === 'select').pop()[1] === 'watchtower', 'select(watchtower) not called');
  await page.waitForFunction(() => { const r = document.querySelector('#panel-camp .cp-row[data-id="watchtower"]').getBoundingClientRect(), p = document.getElementById('panels').getBoundingClientRect(); return r.top >= p.top - 1 && r.bottom <= p.bottom + 1; }, null, { timeout: tmo(3000) }).catch(() => { throw new Error('the picked card was not scrolled into view'); });
  // a tap on a card selects its building in the view
  await page.click(campRow('forge') + ' .cp-name');
  check(await page.evaluate(() => window.__c3calls.filter(x => x[0] === 'select').pop()[1] === 'forge'), 'card tap did not select(forge)');
  // a dialog over it stops it; the settings switch follows
  await openSettings(page);
  check(await page.evaluate(() => !window.DCIdle.camp3d.running), 'still running under a dialog');
  await closeDialog(page);
  check(await page.evaluate(() => window.DCIdle.camp3d.running), 'not restarted after the dialog');
  await page.evaluate(() => window.DCIdle.scene3d.setQuality('2d'));
  check(await page.evaluate(() => window.__c3calls.some(x => x[0] === 'dispose') && !document.querySelector('#panel-camp .cp-strip').hidden), '2D quality should dispose the 3D camp and show the strip');
  await page.evaluate(() => window.DCIdle.scene3d.setQuality('low'));
  check(await page.evaluate(() => { const cr = window.__c3calls.filter(x => x[0] === 'create'); return cr.length === 2 && cr[1][2] === 'low'; }), 'back to 3D should create it again at the new quality');
});

test('camp 2D strip', async (t) => {
  const page = await t.page();
  await boot(page, { figures: false });
  await page.evaluate(() => { window.DCIdle.scene3d.setQuality('2d'); Object.assign(window.DCIdle.state.camp.lv, { forge: 0, tavern: 1, library: 3, shrine: 4, storehouse: 7, apothecary: 8, watchtower: 10 }); });
  await openCamp(page);
  await page.waitForFunction(() => document.querySelectorAll('#panel-camp .cp-tile .cpt-art svg').length === 7, null, { timeout: tmo(5000) });
  const r = await page.evaluate(() => [...document.querySelectorAll('#panel-camp .cp-tile')].map(b => [b.getAttribute('data-id'), [0, 1, 2, 3].find(k => b.classList.contains('tier-' + k)), b.querySelector('.cpt-lv').textContent]));
  const want = { forge: 0, tavern: 1, library: 1, shrine: 2, storehouse: 2, apothecary: 3, watchtower: 3 };
  check(r.length === 7 && r.every(x => want[x[0]] === x[1]), 'tiers: ' + JSON.stringify(r));
  check(await page.evaluate(() => window.DCIdle.camp3d.mode === '2d' && !document.querySelector('#panel-camp .cp-strip').hidden), 'the strip is not the view');
  await page.click('#panel-camp .cp-tile[data-id="apothecary"]');
  await page.waitForFunction(() => document.querySelector('#panel-camp .cp-row[data-id="apothecary"]').classList.contains('sel'), null, { timeout: tmo(3000) });
  // a job shows its ring
  await page.evaluate(() => { const { core, state } = window.DCIdle; Object.assign(state.mats, { ore: 999, fish: 999, logs: 999, herbs: 999 }); core.actions.build(state, 'library'); core.tick(state, 60); window.DCIdle.refresh(); });
  await page.waitForFunction(() => { const t = document.querySelector('#panel-camp .cp-tile[data-id="library"]'); return !t.querySelector('.cpt-ring').hidden && /%/.test(t.querySelector('.cpt-pct').textContent); }, null, { timeout: tmo(3000) });
});

test('camp phone', async (t) => {
  const page = await t.page({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await boot(page, { figures: false });
  await giveMats(page, 300);
  await page.evaluate(() => { const { core, state } = window.DCIdle; Object.assign(state.camp.lv, { forge: 10, tavern: 5 }); core.actions.build(state, 'shrine'); });
  await openCamp(page, true);
  await page.waitForFunction(() => document.querySelectorAll('#panel-camp .cp-row').length === 7, null, { timeout: tmo(5000) });
  await sleep(400);
  const r = await page.evaluate(() => ({ iw: window.innerWidth, sw: document.documentElement.scrollWidth, bw: document.body.scrollWidth,
    wide: [...document.querySelectorAll('#panel-camp *, #tabs *')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.right > window.innerWidth + 1; }).map(e => e.className || e.tagName).slice(0, 5),
    tall: Math.max(...[...document.querySelectorAll('#panel-camp .cp-row')].map(e => e.getBoundingClientRect().height)) }));
  check(r.sw <= r.iw && r.bw <= r.iw, 'horizontal scroll with the Camp tab open: ' + JSON.stringify(r));
  check(r.wide.length === 0, 'elements past the right edge: ' + JSON.stringify(r.wide));
  check(r.tall < 420, 'a building card is too tall on a phone: ' + r.tall + 'px');
});

test('camp save and reload', async (t) => {
  const page = await t.page();
  await boot(page, { figures: false });
  await page.evaluate(() => { const { core, state } = window.DCIdle; Object.assign(state.mats, { ore: 999, fish: 999, logs: 999, herbs: 999 }); Object.assign(state.camp.lv, { forge: 3, watchtower: 6 }); core.actions.build(state, 'apothecary'); core.tick(state, 10); window.DCIdle.save(); });
  const before = await page.evaluate(() => JSON.parse(JSON.stringify(window.DCIdle.state.camp)));
  await page.reload();
  await page.waitForFunction(() => !!window.DCIdle && !!window.DCIdle.state, null, { timeout: tmo(30000) });
  const after = await page.evaluate(() => JSON.parse(JSON.stringify(window.DCIdle.state.camp)));
  check(after.lv.forge === 3 && after.lv.watchtower === 6, 'levels lost: ' + JSON.stringify(after.lv));
  check(after.job && after.job.id === 'apothecary' && after.job.t <= before.job.t + 0.01 && after.job.t > 0, 'the job did not survive: ' + JSON.stringify(before.job) + ' -> ' + JSON.stringify(after.job));
  await openCamp(page);
  await page.waitForFunction(() => /Building: Apothecary to level 1/.test(document.querySelector('#panel-camp .cpc-t').textContent), null, { timeout: tmo(5000) });
});

// ------------------------------------------------------------------- runner

async function runCase(c) {
  const t = makeT();
  const limit = tmo(c.o.timeout || 120000);
  let timer, res = { ok: true };
  try {
    await Promise.race([c.fn(t), new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timeout after ' + limit / 1000 + 's')), limit); })]);
    if (t.errors.length) throw new Error('browser errors:\n    ' + t.errors.slice(0, 8).join('\n    '));
  } catch (e) {
    if (e && e.isSkip) res = { ok: true, skip: t.skipped };
    else res = { ok: false, why: String(e && e.message || e).split('\n').slice(0, 12).join('\n    '), errors: t.errors };
  }
  clearTimeout(timer);
  for (const ctx of t.contexts) { try { await Promise.race([ctx.close(), sleep(8000)]); } catch (e) { /* ignore */ } }
  res.notes = t.notes;
  return res;
}

(async () => {
  const started = Date.now();
  await launch();
  console.log('Depthcrawl Idle browser tests: ' + (HEADED ? 'headed' : 'headless') + (SOFT ? ', software GL' : '') + ', ' + (await browser.version()));
  let pass = 0, fail = 0, skip = 0;
  const failed = [];
  for (const c of cases) {
    if (ONLY && !ONLY.some(o => c.name.includes(o))) continue;
    const t0 = Date.now();
    const r = await runCase(c);
    const secs = ((Date.now() - t0) / 1000).toFixed(1) + 's';
    if (!r.ok) { fail++; failed.push(c.name); console.log('FAIL ' + c.name + ' (' + secs + '): ' + r.why); }
    else if (r.skip) { skip++; console.log('ok   ' + c.name + ' (' + secs + ') - skipped: ' + r.skip); }
    else { pass++; console.log('ok   ' + c.name + ' (' + secs + ')'); }
    for (const n of r.notes) console.log('       note: ' + n);
  }
  try { await browser.close(); } catch (e) { /* ignore */ }
  console.log('\n' + pass + ' passed, ' + fail + ' failed, ' + skip + ' skipped in ' + ((Date.now() - started) / 1000).toFixed(0) + 's' + (fail ? ' (failed: ' + failed.join(', ') + ')' : ''));
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); try { browser && browser.close(); } catch (x) { /* ignore */ } process.exit(1); });
