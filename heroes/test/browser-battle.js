/* Depthcrawl Heroes - test/browser-battle.js : the 3D battle view (src/battle3d.js) in a real browser.

   Serve heroes/ first (python -m http.server 8765 in heroes/), then:  node test/browser-battle.js [only...]
   Runs headed on the GPU, the window on the user's left monitor (DH_TEST_POS="-1608,228" to move it; DH_HEADLESS=1 for
   a headless run). Parts (all by default): auto, clicks, phone. Screenshots go to test/out/ (gitignored).
     auto    whole AI-vs-AI battles for several faction pairs and terrains: no console errors, the battle ends, the end
             screen's Continue resolves open() with a result equal to B.result(b), the view closes. One is played with
             Skip held down. The mixed battle (fliers, shooters, the big ones) takes the screenshots: start, a missile
             in flight, a death, the end screen.
     clicks  a human-commanded side: hover shows the damage preview, a click on a lit hex moves, a click on an enemy
             attacks (or shoots), Wait, the spell book (Ember Bolt on an enemy), then Auto to the end.
     phone   an emulated phone (touch, landscape): the first tap only previews a move, the second confirms it; a
             portrait shot; close() mid-battle resolves null.
   Exit code 1 on any failure. */
'use strict';
const path = require('path');
const fs = require('fs');
const PW = require(process.env.USERPROFILE + '/c0nan666/tools/tests/node_modules/playwright');

const BASE = process.env.DH_URL || 'http://localhost:8765/';
const OUT = path.join(__dirname, 'out');
const POS = (process.env.DH_TEST_POS || '-1608,228');
const HEADLESS = process.env.DH_HEADLESS === '1';
const ONLY = process.argv.slice(2);
// the great wyrm's kit file is not in models/ (m3d.js falls back to its stand-in figure): a known 404, not ours
const KNOWN = /models\/wyrm\.js|status of 404 \(File not found\)/;

fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) { pass++; } else { fail++; console.log('  FAIL ' + msg); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function newPage(browser, ctxOpts, speed) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1400, height: 860 } }, ctxOpts || {}));
  const page = await ctx.newPage();
  page._errors = [];
  page.on('console', m => { if (m.type() === 'error' && !KNOWN.test(m.text())) page._errors.push(m.text()); });
  page.on('pageerror', e => page._errors.push('pageerror: ' + e.message));
  await page.addInitScript(s => { try { localStorage.dh_battle_speed = s; } catch (e) { /* ignore */ } }, String(speed || 4));
  return { ctx, page };
}
async function openBattle(page, query) {
  await page.goto(BASE + 'battle-test.html?' + query);
  await page.waitForFunction(() => window.DHBattleView && DHBattleView.state() && DHBattleView.state().phase !== 'loading', null, { timeout: 120000 });
}
const state = page => page.evaluate(() => DHBattleView.state());

// ------------------------------------------------------------------ auto battles
async function autoBattle(browser, query, label, o) {
  o = o || {};
  const t0 = Date.now();
  const { ctx, page } = await newPage(browser, null, o.speed || 4);
  await openBattle(page, 'auto=1&' + query);
  const st0 = await state(page);
  ok(st0.figures.length > 0 && st0.figures.every(f => f.ready && f.height > 0.2), label + ': every figure built (' + st0.figures.map(f => f.unit + ' ' + f.height.toFixed(2)).join(', ') + ')');
  if (o.shots) { await sleep(600); await page.screenshot({ path: path.join(OUT, 'battle-start.png') }); }
  let shotMissile = !o.shots, shotDeath = !o.shots, last = Date.now();
  while (true) {
    const s = await page.evaluate(() => { const s = DHBattleView.state(); return s ? { phase: s.phase, inFlight: s.inFlight, corpses: s.corpses, round: s.round } : null; });
    if (!s) break;
    if (!shotMissile && s.inFlight > 0) { await page.screenshot({ path: path.join(OUT, 'battle-missile.png') }); shotMissile = true; }
    if (!shotDeath && s.corpses > 0) { await sleep(350); await page.screenshot({ path: path.join(OUT, 'battle-death.png') }); shotDeath = true; }
    if (s.phase === 'end') break;
    if (o.skip && Date.now() - last > 300) { await page.keyboard.press('Space'); last = Date.now(); }
    if (Date.now() - t0 > (o.timeout || 300000)) { ok(false, label + ': timed out in round ' + s.round); break; }
    await sleep(o.shots ? 40 : 250);
  }
  const end = await page.$('.dhb-end:not(.dhb-hidden) .dhb-continue');
  ok(!!end, label + ': the end screen shows');
  if (o.shots) { await sleep(500); await page.screenshot({ path: path.join(OUT, 'battle-end.png') }); }
  if (end) await end.click();
  await page.waitForFunction(() => window.__battle && window.__battle.done, null, { timeout: 10000 }).catch(() => {});
  const chk = await page.evaluate(() => ({
    done: __battle.done, over: __battle.b.over, same: JSON.stringify(__battle.result) === JSON.stringify(DH.battle.result(__battle.b)),
    winner: __battle.result && __battle.result.winner, rounds: __battle.result && __battle.result.rounds, open: DHBattleView.isOpen(), log: __battle.log.length
  }));
  ok(chk.done && chk.over, label + ': the battle is over and open() resolved');
  ok(chk.same, label + ': the result matches B.result(b)');
  ok(!chk.open, label + ': the view closed after Continue');
  ok(chk.log > 5, label + ': the combat log ran (' + chk.log + ' lines)');
  ok(page._errors.length === 0, label + ': no console errors' + (page._errors.length ? ': ' + page._errors.slice(0, 3).join(' | ') : ''));
  console.log((fail ? '' : 'ok   ') + label + ': winner ' + chk.winner + ' in ' + chk.rounds + ' rounds, ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  await ctx.close();
}

// ------------------------------------------------------------------ human clicks
async function waitHuman(page, timeout) {
  await page.waitForFunction(() => { const s = DHBattleView.state(); return !s || (s.phase === 'input' && s.human) || s.phase === 'end'; }, null, { timeout: timeout || 120000 });
  return state(page);
}
async function clicks(browser) {
  const label = 'clicks';
  const { ctx, page } = await newPage(browser, null, 4);
  await openBattle(page, 'a=kingdom&d=undead&tier=3&seed=11&human=attacker&terrain=grass');
  let moved = false, attacked = false, shot = false, waited = false, cast = false, hovered = false, turns = 0;
  while (turns++ < 40 && !(moved && (attacked || shot) && waited && cast)) {
    const s = await waitHuman(page);
    if (!s || s.phase === 'end') break;
    const info = await page.evaluate(() => {
      const b = __battle.b, B = DH.battle, a = B.actions(b), me = B.stack(b, b.active);
      const enemies = b.stacks.filter(t => t.alive && t.side !== me.side);
      const near = h => Math.min.apply(null, enemies.map(t => B.dist(h, t.hex)));
      const moves = a.move.slice().sort((p, q) => near(p) - near(q));
      return { id: me.id, hex: me.hex, unit: me.unit, moves, attack: a.attack, shoot: a.shoot, wait: a.wait, spells: a.spells,
        mana: b.sides[0].hero.mana, cast: b.sides[0].cast, enemyCount: enemies.map(t => [t.id, t.count, t.hp]) };
    });
    const atkIds = Object.keys(info.attack).map(Number);
    if (!cast && !info.cast && info.spells.indexOf('firebolt') >= 0) {
      await page.click('.dhb-btn[data-a="spell"]');
      await page.waitForSelector('.dhb-book:not(.dhb-hidden) .dhb-spell[data-k="firebolt"]', { timeout: 5000 });
      await page.click('.dhb-spell[data-k="firebolt"]');
      const tgt = info.enemyCount[0][0];
      const p = await page.evaluate(id => DHBattleView.stackToScreen(id), tgt);
      await page.mouse.move(p.x, p.y); await sleep(100); await page.mouse.click(p.x, p.y);
      await page.waitForFunction(() => /casts Ember Bolt/.test(__battle.log.join('\n')), null, { timeout: 15000 }).catch(() => {});
      const after = await page.evaluate(() => __battle.b.sides[0].hero.mana);
      ok(after < info.mana, label + ': the spell book cast Ember Bolt (mana ' + info.mana + ' -> ' + after + ')');
      cast = true; continue;
    }
    if (!moved && info.moves.length) {
      const to = info.moves[Math.min(info.moves.length - 1, 2)];
      const p = await page.evaluate(h => DHBattleView.hexToScreen(h), to);
      await page.mouse.move(p.x, p.y); await sleep(120);
      await page.mouse.click(p.x, p.y);
      await page.waitForFunction(([id, h]) => { const s = DH.battle.stack(__battle.b, id); return s.hex === h || __battle.b.active !== id; }, [info.id, to], { timeout: 10000 }).catch(() => {});
      const hex = await page.evaluate(id => DH.battle.stack(__battle.b, id).hex, info.id);
      ok(hex === to, label + ': a click on a lit hex moved the stack (' + info.hex + ' -> ' + hex + ', wanted ' + to + ')');
      moved = true; continue;
    }
    if (atkIds.length || info.shoot.length) {
      const tgt = info.shoot.length ? info.shoot[0] : atkIds[0];
      const p = await page.evaluate(id => DHBattleView.stackToScreen(id), tgt);
      await page.mouse.move(p.x - 3, p.y + 2); await sleep(150);
      if (!hovered) {
        const tipTxt = await page.evaluate(() => { const t = document.querySelector('.dhb-tip'); return t && t.style.display !== 'none' ? t.textContent : ''; });
        ok(/Damage/.test(tipTxt), label + ': hovering an enemy previews the damage ("' + tipTxt.slice(0, 80) + '")');
        hovered = true;
        await page.screenshot({ path: path.join(OUT, 'battle-hover.png') });
      }
      const n0 = await page.evaluate(() => __battle.log.length);
      await page.mouse.click(p.x - 3, p.y + 2);
      await page.waitForFunction(n => __battle.log.slice(n).some(l => / attack | shoot at /.test(l)), n0, { timeout: 15000 }).catch(() => {});
      const did = await page.evaluate(n => __battle.log.slice(n).filter(l => / attack | shoot at /.test(l))[0] || '', n0);
      ok(!!did, label + ': a click on an enemy ' + (info.shoot.length ? 'shoots' : 'attacks') + ' ("' + did + '")');
      if (info.shoot.length) shot = true; else attacked = true;
      continue;
    }
    if (!waited && info.wait) {
      await page.click('.dhb-btn[data-a="wait"]');
      await page.waitForFunction(id => __battle.b.active !== id || DH.battle.stack(__battle.b, id).waited, info.id, { timeout: 5000 }).catch(() => {});
      ok(await page.evaluate(id => DH.battle.stack(__battle.b, id).waited, info.id), label + ': the Wait button waits');
      waited = true; continue;
    }
    // close in on the enemy
    if (info.moves.length) {
      const p = await page.evaluate(h => DHBattleView.hexToScreen(h), info.moves[0]);
      await page.mouse.click(p.x, p.y);
    } else await page.click('.dhb-btn[data-a="defend"]');
    await sleep(200);
  }
  ok(moved, label + ': moved by a click'); ok(attacked || shot, label + ': attacked by a click'); ok(waited, label + ': waited'); ok(cast, label + ': cast a spell');
  await page.screenshot({ path: path.join(OUT, 'battle-human.png') });
  // Auto plays the rest
  const s = await state(page);
  if (s && s.phase !== 'end') await page.click('.dhb-btn[data-a="auto"]');
  await page.waitForFunction(() => { const s = DHBattleView.state(); return !s || s.phase === 'end'; }, null, { timeout: 240000 });
  const end = await page.$('.dhb-end:not(.dhb-hidden) .dhb-continue');
  ok(!!end, label + ': the end screen shows after Auto');
  if (end) await end.click();
  await page.waitForFunction(() => window.__battle.done, null, { timeout: 10000 }).catch(() => {});
  ok(await page.evaluate(() => __battle.done && JSON.stringify(__battle.result) === JSON.stringify(DH.battle.result(__battle.b))), label + ': resolved with B.result');
  ok(page._errors.length === 0, label + ': no console errors' + (page._errors.length ? ': ' + page._errors.slice(0, 3).join(' | ') : ''));
  console.log('done ' + label);
  await ctx.close();
}

// ------------------------------------------------------------------ phone
async function phone(browser) {
  const label = 'phone';
  const mob = { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36' };
  const { ctx, page } = await newPage(browser, mob, 4);
  await openBattle(page, 'a=wilds&d=horde&tier=4&seed=3&human=attacker');
  const s = await waitHuman(page);
  ok(s && s.phase === 'input', label + ': a human turn comes');
  const info = await page.evaluate(() => { const b = __battle.b, a = DH.battle.actions(b); return { id: b.active, hex: DH.battle.stack(b, b.active).hex, to: a.move[Math.floor(a.move.length / 2)] }; });
  const p = await page.evaluate(h => DHBattleView.hexToScreen(h), info.to);
  await page.touchscreen.tap(p.x, p.y); await sleep(250);
  const s1 = await state(page);
  const hex1 = await page.evaluate(id => DH.battle.stack(__battle.b, id).hex, info.id);
  ok(s1.pendingTap === 'm' + info.to && hex1 === info.hex, label + ': the first tap previews the move (pending ' + s1.pendingTap + ')');
  await page.screenshot({ path: path.join(OUT, 'battle-phone.png') });
  await page.touchscreen.tap(p.x, p.y);
  await page.waitForFunction(([id, h]) => DH.battle.stack(__battle.b, id).hex === h, [info.id, info.to], { timeout: 8000 }).catch(() => {});
  ok(await page.evaluate(([id, h]) => DH.battle.stack(__battle.b, id).hex === h, [info.id, info.to]), label + ': the second tap moves');
  const sizes = await page.evaluate(() => Array.from(document.querySelectorAll('.dhb-bar .dhb-btn')).filter(b => b.offsetParent).map(b => [b.offsetWidth, b.offsetHeight]));
  ok(sizes.length > 0 && sizes.every(z => z[0] >= 44 && z[1] >= 44), label + ': buttons at least 44px (' + JSON.stringify(sizes) + ')');
  await sleep(1500);
  await page.screenshot({ path: path.join(OUT, 'battle-phone-2.png') });
  // close mid-battle: open() resolves null
  await page.evaluate(() => DHBattleView.close());
  await page.waitForFunction(() => __battle.done, null, { timeout: 5000 }).catch(() => {});
  ok(await page.evaluate(() => __battle.done && __battle.result === null && !document.querySelector('.dhb-root')), label + ': close() resolves null and removes the view');
  ok(page._errors.length === 0, label + ': no console errors' + (page._errors.length ? ': ' + page._errors.slice(0, 3).join(' | ') : ''));
  await ctx.close();
  // portrait
  const por = await newPage(browser, Object.assign({}, mob, { viewport: { width: 390, height: 844 } }), 2);
  await openBattle(por.page, 'a=deep&d=peaks&tier=7&seed=4&human=attacker');
  await sleep(1500);
  await por.page.screenshot({ path: path.join(OUT, 'battle-phone-portrait.png') });
  ok(por.page._errors.length === 0, label + ' portrait: no console errors');
  await por.ctx.close();
  console.log('done ' + label);
}

(async () => {
  const browser = await PW.chromium.launch({ headless: HEADLESS, args: ['--window-position=' + POS, '--ignore-gpu-blocklist'] });
  const want = k => !ONLY.length || ONLY.indexOf(k) >= 0;
  try {
    if (want('auto')) {
      await autoBattle(browser, 'seed=5', 'mixed (grass)', { shots: true, speed: 2, timeout: 420000 });
      await autoBattle(browser, 'a=kingdom&d=undead&tier=5&seed=2', 'kingdom v undead (dead land)');
      await autoBattle(browser, 'a=inferno&d=horde&tier=7&seed=3&terrain=lava', 'inferno v horde (lava)', { skip: true });
      await autoBattle(browser, 'a=wilds&d=sands&tier=6&seed=4', 'wilds v sands (sand)');
      await autoBattle(browser, 'a=deep&d=peaks&tier=7&seed=6', 'deep v peaks (snow)', { skip: true });
    }
    if (want('clicks')) await clicks(browser);
    if (want('phone')) await phone(browser);
  } catch (e) { ok(false, 'threw: ' + (e && e.stack || e)); }
  await browser.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
