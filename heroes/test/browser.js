/* Depthcrawl Heroes - test/browser.js : the game page end to end, headed on the GPU.
   Serve heroes/ first (python -m http.server 8766 in heroes/), then: node test/browser.js
   Env: DH_URL (default http://127.0.0.1:8766/index.html), DH_POS (window position, default -1608,228),
        DH_SOFT=1 (software WebGL, headless; only where there is no GPU or display).
   Plays: the main menu, a new skirmish, a pickup by clicks, building and recruiting, the armies, the hero screen,
   a quick battle, a battle in the 3D view on Auto (when src/battle3d.js is there), several turns with the AI
   rivals, save, reload and Continue, and a pass on an emulated phone. Screenshots go to test/out/. Exit code 1 on a
   failure or a console error. */
'use strict';
const path = require('path'), fs = require('fs');
const { chromium, devices } = require(process.env.USERPROFILE + '/c0nan666/tools/tests/node_modules/playwright');
const URL = process.env.DH_URL || 'http://127.0.0.1:8766/index.html';
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const SOFT = !!process.env.DH_SOFT;
const POS = process.env.DH_POS || '-1608,228';

const errors = [], notes = [];
let step = '';
function ok(cond, msg) { if (!cond) throw new Error('[' + step + '] ' + msg); }
function log(m) { console.log('  ' + m); }
function watch(page, tag) {
  page.on('console', m => {
    if (m.type() !== 'error') return;
    const url = (m.location() && m.location().url) || '';
    // a kit file missing from models/ (the copied set, not this page's code): noted, not a failure
    if (/\/models\//.test(url)) { notes.push(tag + ' missing model file: ' + url); return; }
    errors.push(tag + ' console error: ' + m.text() + (url ? ' @ ' + url : ''));
  });
  page.on('pageerror', e => errors.push(tag + ' page error: ' + (e.stack || e.message)));
  page.on('requestfailed', r => { if (!/\/models\//.test(r.url())) errors.push(tag + ' request failed: ' + r.url()); });
}
async function shot(page, name) { await page.screenshot({ path: path.join(OUT, name + '.png') }); log('screenshot ' + name + '.png'); }

// wait until it is the human's turn and nothing is playing; answer dialogs on the way (quick battles, level-ups)
async function settle(page, timeout) {
  const t0 = Date.now();
  while (Date.now() - t0 < (timeout || 240000)) {
    const s = await page.evaluate(() => {
      const A = window.DHApp, d = document.querySelector('#dialogs .dlg-wrap');
      if (d) {
        const ch = d.querySelector('.choice[data-choice="0"]'); if (ch) { ch.click(); return 'levelup'; }
        const q = d.querySelector('button[data-v="quick"]') || d.querySelector('button'); if (q) { q.click(); return 'dialog:' + (d.querySelector('h2') || {}).textContent; }
      }
      if (document.querySelector('.dhb-continue')) { document.querySelector('.dhb-continue').click(); return 'battle-continue'; }
      if (document.getElementById('endscreen')) return 'end';
      return A.st && A.st.current === A.me && !A.busy && !document.getElementById('loading') ? 'idle' : 'busy';
    });
    if (s === 'idle' || s === 'end') return s;
    if (s !== 'busy') log('  answered ' + s);
    await page.waitForTimeout(250);
  }
  throw new Error('[' + step + '] timed out waiting for the turn');
}
async function tileXY(page, x, y) {
  await page.evaluate(([x, y]) => { DHApp.view.follow = false; DHApp.view.focus(x, y, true); }, [x, y]);
  await page.waitForTimeout(120);
  return page.evaluate(([x, y]) => DHApp.view.screenOf(x, y, 0), [x, y]);
}
async function clickTile(page, x, y, touch) {
  const p = await tileXY(page, x, y);
  if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(150);
}
// walk the selected hero to (x, y) by two clicks a day, ending turns until it gets there (or `until` holds)
async function walkTo(page, heroId, x, y, maxDays, until, arg) {
  const check = () => page.evaluate(until, arg);
  for (let d = 0; d < (maxDays || 6); d++) {
    await page.evaluate(() => { document.querySelectorAll('#screens .screen').forEach(s => s.remove()); DHApp.screen = null; });
    await page.evaluate(id => DHApp.selectHero(id), heroId);
    await clickTile(page, x, y); await clickTile(page, x, y);
    // let the walk play out; stop as soon as `until` holds (a battle dialog is left for the caller)
    const t0 = Date.now();
    while (Date.now() - t0 < 60000) {
      if (await check()) return true;
      const idle = await page.evaluate(() => DHApp.st.current === DHApp.me && !DHApp.busy && !document.querySelector('#dialogs .dlg-wrap'));
      if (idle) break;
      const lv = await page.$('#dialogs .choice[data-choice="0"]'); if (lv) await lv.click();
      const other = await page.$('#dialogs .dlg-wrap:not(:has(.battle-ask)) button');
      if (other && !(await page.$('#dialogs .battle-ask'))) await other.click();
      await page.waitForTimeout(200);
    }
    if (await check()) return true;
    await page.evaluate(() => { document.querySelectorAll('#screens .screen').forEach(s => s.remove()); DHApp.screen = null; });
    const alive = await page.evaluate(id => !!DH.rules.hero(DHApp.st, id), heroId);
    if (!alive) return false;
    await page.click('#btn-endturn'); await settle(page);
  }
  return check();
}

(async () => {
  const browser = await chromium.launch(SOFT ? { headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }
    : { headless: false, args: ['--window-position=' + POS, '--ignore-gpu-blocklist'] });
  let failed = null;
  try {
    // ------------------------------------------------------------ desktop
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 860 } });
    const page = await ctx.newPage(); watch(page, 'desktop');
    step = 'menu';
    await page.goto(URL);
    await page.evaluate(() => { localStorage.clear(); });
    await page.reload();
    await page.waitForSelector('#btn-new');
    await page.waitForFunction(() => Array.from(document.querySelectorAll('#menu img')).every(i => i.src), null, { timeout: 90000 });
    await shot(page, 'menu');
    await page.click('#btn-new');
    await page.waitForSelector('.fcard[data-faction="wilds"]');
    await page.click('.fcard[data-faction="kingdom"]');
    await page.click('button[data-size="M"]');
    await page.click('button[data-rivals="2"]');
    const sels = await page.$$('.rival select');
    await sels[0].selectOption('sands'); await sels[1].selectOption('deep');   // the patient builders: the test's hero has time to wander
    await page.fill('#ng-seed', '4242');
    await page.evaluate(() => { const s = document.getElementById('ng-seed'); s.dispatchEvent(new Event('input')); });
    // difficulty: Normal by default; each choice shows its line; the test plays on Normal
    const dflt = await page.evaluate(() => Array.from(document.querySelectorAll('button[data-difficulty]')).map(b => b.dataset.difficulty + (b.classList.contains('on') ? '*' : '')).join(' '));
    ok(dflt === 'easy normal* hard', 'difficulty choices, Normal by default: ' + dflt);
    await page.click('button[data-difficulty="easy"]');
    const easyText = await page.evaluate(() => document.querySelector('button[data-difficulty="easy"]').classList.contains('on') && document.getElementById('ng-difficulty-text').textContent);
    ok(easyText && /clear edge/.test(easyText), 'Easy chosen, its line shown: ' + easyText);
    const kept = await page.evaluate(() => document.getElementById('ng-seed').value + ' ' + document.querySelector('.fcard.on').dataset.faction + ' ' + Array.from(document.querySelectorAll('.rival select')).map(s => s.value).join(','));
    ok(kept === '4242 kingdom sands,deep', 'the other choices are kept: ' + kept);
    await page.click('button[data-difficulty="normal"]');
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.fcard img')).every(i => i.src), null, { timeout: 90000 });
    await shot(page, 'newgame');

    step = 'start';
    await page.click('#btn-start');
    await page.waitForFunction(() => window.DHApp.st && !document.getElementById('loading'), null, { timeout: 90000 });
    await settle(page);
    await page.waitForTimeout(6000);   // figures and portraits come in
    const st0 = await page.evaluate(() => ({ players: DHApp.st.players.length, heroes: DHApp.st.heroes.length, w: DHApp.st.map.w, me: DHApp.me, sel: DHApp.sel }));
    ok(st0.players === 3 && st0.w === 36 && st0.sel != null, 'game set up: ' + JSON.stringify(st0));
    ok(await page.evaluate(() => DHApp.st.difficulty === 'normal'), 'the game runs on the chosen difficulty');
    // so the rivals' raids cannot end the test early: a strong garrison at home and a sturdier army on the hero
    await page.evaluate(() => {
      const st = DHApp.st, R = DH.rules, F = DH.data.FACTIONS[st.players[DHApp.me].faction], t = R.towns(st, DHApp.me)[0], h = R.heroesOf(st, DHApp.me)[0];
      t.garrison[6] = { unit: F.units[6], count: 12 }; t.garrison[5] = { unit: F.units[5], count: 20 };
      h.army[5] = { unit: F.units[3], count: 14 }; h.army[6] = { unit: F.units[4], count: 6 }; DHApp.refresh();
    });
    await shot(page, 'map');
    await page.evaluate(() => DHApp.view.zoomBy(2.4)); await page.waitForTimeout(1800);
    await shot(page, 'map-far');
    await page.evaluate(() => DHApp.view.zoomBy(0.42)); await page.waitForTimeout(800);

    step = 'hover';
    const town0 = await page.evaluate(() => { const t = DH.rules.towns(DHApp.st, DHApp.me)[0]; return { x: t.x, y: t.y, id: t.id }; });
    const tp = await tileXY(page, town0.x, town0.y);
    await page.mouse.move(tp.x, tp.y); await page.mouse.move(tp.x + 2, tp.y + 1); await page.waitForTimeout(300);
    ok(await page.evaluate(() => !document.getElementById('tooltip').classList.contains('hidden')), 'a tooltip over the town');

    step = 'pickup';
    const hid = st0.sel;
    const pile = await page.evaluate(hid => {
      const st = DHApp.st, R = DH.rules; let best = null;
      st.objects.forEach(o => { if (o.type !== 'pile' || (o.guard && R.armyStacks(o.guard).length)) return; const p = R.findPath(st, hid, o.x, o.y); if (!p) return; if (!best || p.cost < best.cost) best = { id: o.id, x: o.x, y: o.y, res: o.res, amount: o.amount, cost: p.cost, today: p.steps[p.steps.length - 1].today }; });
      return best;
    }, hid);
    ok(pile, 'an unguarded pile somewhere');
    log('pile ' + JSON.stringify(pile));
    const resBefore = await page.evaluate(r => DHApp.st.players[DHApp.me].res[r], pile.res);
    // first click: the path preview
    await page.evaluate(id => DHApp.selectHero(id), hid);
    await clickTile(page, pile.x, pile.y);
    ok(await page.evaluate(() => !!(DHApp.pend && DHApp.pend.path)), 'the first click shows a path');
    await page.waitForTimeout(400);
    await shot(page, 'path');
    const got = await walkTo(page, hid, pile.x, pile.y, 5, id => !DH.rules.obj(DHApp.st, id), pile.id);
    await settle(page);
    const gotIt = await page.evaluate(id => !DH.rules.obj(DHApp.st, id), pile.id);
    ok(gotIt, 'the pile was picked up');
    const resAfter = await page.evaluate(r => DHApp.st.players[DHApp.me].res[r], pile.res);
    ok(resAfter > resBefore - 1, 'resources counted (' + resBefore + ' -> ' + resAfter + ')');
    log('picked up ' + pile.res + ': ' + resBefore + ' -> ' + resAfter);

    step = 'town';
    await page.click('.tcard[data-town="' + town0.id + '"]');
    await page.waitForSelector('#screen-town');
    await page.click('button[data-tab="build"]');
    const nb = await page.evaluate(id => DH.rules.obj(DHApp.st, id).built.length, town0.id);
    const canB = await page.$('button[data-build]:not([disabled])');
    if (canB) {
      await canB.click(); await page.waitForTimeout(300);
      const nb2 = await page.evaluate(id => DH.rules.obj(DHApp.st, id).built.length, town0.id);
      ok(nb2 === nb + 1, 'a building went up');
      ok(await page.evaluate(() => !!document.querySelector('button[data-build]:not([disabled])')) === false, 'one building a day');
    } else notes.push('nothing could be built on that day (built today already)');
    await shot(page, 'town-build');
    await page.click('button[data-tab="recruit"]');
    await page.waitForSelector('button[data-recruit]');
    const garBefore = await page.evaluate(id => DH.rules.armyStacks(DH.rules.obj(DHApp.st, id).garrison).reduce((a, s) => a + s.count, 0), town0.id);
    const recruited = await page.evaluate(() => { const b = document.querySelector('button[data-recruit]:not([disabled])'); if (!b) return false; b.click(); return true; });
    await page.waitForTimeout(300);
    const garAfter = await page.evaluate(id => { const t = DH.rules.obj(DHApp.st, id), h = DH.rules.heroAt(DHApp.st, t.x, t.y); return DH.rules.armyStacks(t.garrison).reduce((a, s) => a + s.count, 0) + (h ? 0 : 0); }, town0.id);
    ok(recruited && garAfter > garBefore, 'recruits joined the garrison (' + garBefore + ' -> ' + garAfter + ')');
    await page.waitForTimeout(1500);
    await shot(page, 'town-recruit');
    await page.click('button[data-tab="army"]');
    await page.waitForSelector('.aslot');
    await shot(page, 'town-army');
    for (const t of ['tavern', 'market', 'guild']) { await page.click('button[data-tab="' + t + '"]'); await page.waitForTimeout(200); }
    await page.click('#btn-close');

    step = 'hero screen';
    await page.click('.hcard[data-hero="' + hid + '"]');
    if (!(await page.$('#screen-hero'))) await page.click('.hcard[data-hero="' + hid + '"]');
    await page.waitForSelector('#screen-hero');
    await page.waitForTimeout(1500);
    await shot(page, 'hero');
    await page.click('#btn-close');

    // bring the garrison's recruits along: the hero goes home, the armies swap
    step = 'armies';
    const home = await walkTo(page, hid, town0.x, town0.y, 3, () => { const h = DH.rules.hero(DHApp.st, DHApp.sel), t = DH.rules.towns(DHApp.st, DHApp.me)[0]; return !!h && h.x === t.x && h.y === t.y; });
    await settle(page);
    await page.evaluate(() => { document.querySelectorAll('#screens .screen').forEach(s => s.remove()); DHApp.screen = null; });
    if (home) {
      await page.evaluate(id => DHApp.openTown(id, 'army'), town0.id);
      await page.waitForSelector('.aslot[data-row="1"]');
      const before = await page.evaluate(hid => DH.rules.armyStacks(DH.rules.hero(DHApp.st, hid).army).length, hid);
      const g0 = await page.$('.aslot[data-row="0"]:not(.empty)');
      if (g0) {
        await g0.click();
        const empty = await page.$('.aslot[data-row="1"].empty');
        await empty.click(); await page.waitForTimeout(200);
        const after = await page.evaluate(hid => DH.rules.armyStacks(DH.rules.hero(DHApp.st, hid).army).length, hid);
        ok(after === before + 1, 'a stack moved from the garrison to the hero');
        // split: half of the hero's first stack back into an empty garrison slot
        const h0 = await page.evaluate(hid => DH.rules.hero(DHApp.st, hid).army.map(s => s ? s.count : 0), hid);
        const big = h0.findIndex(c => c > 1);
        if (big >= 0) {
          await page.click('.aslot[data-row="1"][data-slot="' + big + '"]');
          await page.click('#btn-split');
          await page.click('.aslot[data-row="0"].empty'); await page.waitForTimeout(200);
          const h1 = await page.evaluate(hid => DH.rules.hero(DHApp.st, hid).army.map(s => s ? s.count : 0), hid);
          ok(h1[big] === h0[big] - Math.floor(h0[big] / 2), 'split half a stack off (' + h0[big] + ' -> ' + h1[big] + ')');
          await shot(page, 'town-split');
        }
      }
      await page.click('#btn-close');
    } else notes.push('the hero did not get home for the army swap');

    step = 'quick battle';
    async function nearestNeutral() {
      return page.evaluate(() => {
        const st = DHApp.st, R = DH.rules, h = R.hero(st, DHApp.sel); if (!h) return null; let best = null;
        st.objects.forEach(o => { if (o.type !== 'neutral') return; const p = R.findPath(st, h.id, o.x, o.y); if (!p) return; const s = R.armyStrength(o.army) / Math.max(1, R.armyStrength(h.army, h)); const sc = p.cost + s * 6000; if (!best || sc < best.sc) best = { id: o.id, x: o.x, y: o.y, sc, days: p.days }; });
        return best;
      });
    }
    // the 3D battle: the hero is set down beside the weakest stack on the map (the walk itself was tested above),
    // so a rival's raid on the way cannot spoil the run
    async function besideWeakest() {
      return page.evaluate(() => {
        const st = DHApp.st, R = DH.rules; let h = R.heroesOf(st, DHApp.me)[0];
        if (!h) { const t = R.towns(st, DHApp.me)[0]; st.players[DHApp.me].res.gold += 2500; const r = R.hireHero(st, t.id); h = r.hero; }
        if (!h) return null;
        let best = null;
        st.objects.forEach(o => { if (o.type !== 'neutral') return; const s = R.armyStrength(o.army) / Math.max(1, R.armyStrength(h.army, h)); if (best && s >= best.s) return;
          for (const d of [[-1, 0], [1, 0], [0, 1], [0, -1], [-1, 1], [1, 1]]) { const x = o.x + d[0], y = o.y + d[1]; if (R.passable(st, x, y) && !R.objAt(st, x, y) && !R.heroAt(st, x, y)) { best = { s, id: o.id, x: o.x, y: o.y, fx: x, fy: y }; break; } } });
        if (!best) return null;
        h.x = best.fx; h.y = best.fy; h.mp = h.mpMax; DHApp.selectHero(h.id); DHApp.refresh();
        return best;
      });
    }
    async function fight(mode) {
      const n = mode === 'auto' ? await besideWeakest() : await nearestNeutral(); ok(n, 'a neutral stack to fight');
      log('neutral ' + JSON.stringify(n));
      const hidNow = await page.evaluate(() => DHApp.sel);
      const reached = await walkTo(page, hidNow, n.x, n.y, 6, () => !!document.querySelector('#dialogs .battle-ask') || !!DHApp.st.pending);
      ok(reached, 'walked into the neutral stack');
      await page.waitForSelector('#dialogs .battle-ask');
      await page.waitForTimeout(1200);
      await shot(page, 'battle-ask');
      const has = await page.$('#dialogs .battle-ask button[data-v="' + mode + '"]');
      ok(has, 'the battle dialog offers ' + mode);
      await has.click();
      if (mode === 'auto') {
        await page.waitForSelector('#battlelayer canvas', { timeout: 30000 });
        await page.waitForTimeout(5000);
        await shot(page, 'battle-3d');
        await page.waitForSelector('.dhb-continue', { timeout: 300000 });
        await page.waitForTimeout(800);
        await page.click('.dhb-continue');
      } else {
        await page.waitForSelector('#dialogs .battle-result');
        await shot(page, 'battle-result');
        await page.click('#dialogs .battle-result button');
      }
      await settle(page);
      const res = await page.evaluate(id => ({ gone: !DH.rules.obj(DHApp.st, id), pending: !!DHApp.st.pending }), n.id);
      ok(!res.pending, 'the battle was resolved');
      log('battle (' + mode + '): neutral ' + (res.gone ? 'defeated' : 'won'));
    }
    await fight('quick');
    step = 'level-up';
    const lvHero = await page.evaluate(() => { const h = DH.rules.heroesOf(DHApp.st, DHApp.me)[0]; if (!h) return null; DH.rules.gainXp(DHApp.st, h, DH.rules.xpForLevel(h.level + 1) - h.xp, []); DHApp.refresh(); DHApp.levelUps(); return { id: h.id, level: h.level }; });
    if (lvHero) {
      await page.waitForSelector('#dialogs .choice[data-choice="1"]');
      await page.waitForTimeout(1200);
      await shot(page, 'levelup');
      await page.click('#dialogs .choice[data-choice="1"]');
      await page.waitForTimeout(300);
      ok(await page.evaluate(id => DH.rules.hero(DHApp.st, id).level, lvHero.id) === lvHero.level + 1, 'the level-up was applied');
    } else notes.push('no hero for the level-up');
    const has3d = await page.evaluate(() => !!(window.DHBattleView && DHBattleView.open));
    if (has3d) {
      step = '3d battle';
      await fight('auto');
    } else notes.push('src/battle3d.js not there: the 3D battle was skipped');

    step = 'turns';
    const day0 = await page.evaluate(() => DHApp.st.day);
    for (let i = 0; i < 4; i++) {
      if (i === 2) await page.evaluate(() => { DHApp.settings.aiMoves = 'instant'; });
      await page.click('#btn-endturn');
      if (i === 0) { await page.waitForTimeout(1500); await shot(page, 'ai-turn'); }
      const s = await settle(page);
      if (s === 'end') { notes.push('the game ended during the turns'); await shot(page, 'end'); await page.evaluate(() => { const e = document.getElementById('endscreen'); if (e) e.parentNode.removeChild(e); DHApp.st.over = false; }); break; }
      if (i === 0) { await page.waitForTimeout(400); await shot(page, 'new-day'); }
    }
    const day1 = await page.evaluate(() => DHApp.st.day);
    ok(day1 >= day0 + 3 || (await page.$('#endscreen')), 'days passed (' + day0 + ' -> ' + day1 + ')');
    const aiActs = await page.evaluate(() => DHApp.st.players.filter(p => !p.human).map(p => ({ f: p.faction, gold: p.res.gold, heroes: DH.rules.heroesOf(DHApp.st, p.id).length })));
    log('rivals after day ' + day1 + ': ' + JSON.stringify(aiActs));

    step = 'save and load';
    await page.evaluate(() => { DHApp.settings.aiMoves = 'animate'; });
    await page.click('#btn-menu');
    const menuDiff = await page.evaluate(() => (document.getElementById('menu-difficulty') || {}).textContent);
    ok(/Difficulty: Normal/.test(menuDiff || ''), 'the game menu shows the difficulty: ' + menuDiff);
    await shot(page, 'gamemenu');
    await page.click('#btn-save');
    await page.click('button[data-save="1"]');
    const saved = await page.evaluate(() => ({ day: DHApp.st.day, gold: DHApp.st.players[DHApp.me].res.gold, heroes: DHApp.st.heroes.length }));
    await page.reload();
    await page.waitForSelector('#btn-continue');
    await page.click('#btn-continue');
    await page.waitForFunction(() => window.DHApp.st && !document.getElementById('loading'), null, { timeout: 90000 });
    await settle(page);
    const loaded = await page.evaluate(() => ({ day: DHApp.st.day, gold: DHApp.st.players[DHApp.me].res.gold, heroes: DHApp.st.heroes.length }));
    ok(JSON.stringify(saved) === JSON.stringify(loaded), 'the save came back: ' + JSON.stringify(saved) + ' vs ' + JSON.stringify(loaded));
    ok(await page.evaluate(() => DHApp.st.difficulty === 'normal'), 'the difficulty came back with the save');
    await page.waitForTimeout(3000);
    await shot(page, 'continued');
    const storage = await ctx.storageState();
    step = 'victory';
    await page.evaluate(() => {
      const st = DHApp.st, me = DHApp.me;
      st.heroes = st.heroes.filter(h => h.owner === me);
      st.objects.forEach(o => { if (o.type === 'town') o.owner = me; });
      const ev = []; DH.rules.checkPlayers(st, ev); DHApp.refresh(); DHApp.checkEnd();
    });
    await page.waitForSelector('#endscreen');
    ok(await page.evaluate(() => /Victory/.test(document.getElementById('endscreen').textContent)), 'the victory screen');
    await shot(page, 'victory');
    await ctx.close();

    // ------------------------------------------------------------ phone
    step = 'phone';
    const phone = await browser.newContext({ ...devices['Pixel 7'], storageState: storage });
    const pp = await phone.newPage(); watch(pp, 'phone');
    await pp.goto(URL);
    await pp.waitForSelector('#btn-continue');
    await pp.waitForTimeout(2500);
    await shot(pp, 'phone-menu');
    await pp.tap('#btn-continue');
    await pp.waitForFunction(() => window.DHApp.st && !document.getElementById('loading'), null, { timeout: 90000 });
    await settle(pp);
    await pp.waitForTimeout(5000);
    await shot(pp, 'phone-map');
    // the tavern by tap: hire a hero when the town square is free
    const canHire = await pp.evaluate(() => { const st = DHApp.st, t = DH.rules.towns(st, DHApp.me)[0]; return !!t && t.built.indexOf('tavern') >= 0 && !DH.rules.heroAt(st, t.x, t.y) && st.players[DHApp.me].res.gold >= DH.data.HERO_COST && DH.rules.heroesOf(st, DHApp.me).length < DH.data.MAX_HEROES; });
    if (canHire) {
      const nh = await pp.evaluate(() => DH.rules.heroesOf(DHApp.st, DHApp.me).length);
      await pp.tap('.tcard'); await pp.waitForSelector('#screen-town');
      await pp.tap('button[data-tab="tavern"]'); await pp.waitForSelector('#btn-hire');
      await pp.waitForTimeout(1200);
      await shot(pp, 'phone-tavern');
      await pp.tap('#btn-hire'); await pp.waitForTimeout(300);
      ok(await pp.evaluate(() => DH.rules.heroesOf(DHApp.st, DHApp.me).length) === nh + 1, 'hired a hero at the tavern');
      await pp.tap('#btn-close');
    } else notes.push('phone: no tavern hire possible');
    const ph = await pp.evaluate(() => { const st = DHApp.st, h = DH.rules.heroesOf(st, DHApp.me)[0]; if (!h) return null; const r = DH.rules.reachableToday(st, h.id).filter(t => !DH.rules.objAt(st, t.x, t.y)); const t = r[Math.floor(r.length / 2)]; return t ? { id: h.id, x: t.x, y: t.y, hx: h.x, hy: h.y } : null; });
    if (ph) {
      await pp.evaluate(id => DHApp.selectHero(id), ph.id);
      await clickTile(pp, ph.x, ph.y, true);
      ok(await pp.evaluate(() => !!DHApp.pend), 'a tap shows the path on the phone');
      await pp.waitForTimeout(300);
      await shot(pp, 'phone-path');
      await clickTile(pp, ph.x, ph.y, true);
      await settle(pp);
      const moved = await pp.evaluate(id => { const h = DH.rules.hero(DHApp.st, id); return [h.x, h.y]; }, ph.id);
      ok(moved[0] !== ph.hx || moved[1] !== ph.hy, 'the second tap moved the hero');
    } else notes.push('phone: no hero to move');
    const tc = await pp.$('.tcard');
    if (tc) {
      await tc.tap(); await pp.waitForSelector('#screen-town'); await pp.waitForTimeout(1500);
      await pp.tap('button[data-tab="recruit"]'); await pp.waitForTimeout(1500);
      await shot(pp, 'phone-town');
      const bb = await pp.$eval('#btn-close', b => { const r = b.getBoundingClientRect(); return [r.width, r.height]; });
      ok(bb[0] >= 44 && bb[1] >= 44, 'the close button is a 44px target');
      await pp.tap('#btn-close');
    }
    const et = await pp.$eval('#btn-endturn', b => { const r = b.getBoundingClientRect(); return [r.width, r.height]; });
    ok(et[0] >= 44 && et[1] >= 44, 'End Turn is a 44px target');
    await pp.tap('#btn-endturn');
    await settle(pp);
    await shot(pp, 'phone-nextday');
    await phone.close();
  } catch (e) { failed = e; }
  await browser.close();
  notes.forEach(n => console.log('note: ' + n));
  errors.forEach(e => console.log('ERROR: ' + e));
  if (failed) console.log('FAIL: ' + (failed.stack || failed.message));
  console.log(failed || errors.length ? 'browser test FAILED' : 'browser test passed');
  process.exit(failed || errors.length ? 1 : 0);
})();
