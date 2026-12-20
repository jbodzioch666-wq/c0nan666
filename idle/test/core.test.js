#!/usr/bin/env node
/* Depthcrawl Idle - core tests.   node idle/test/core.test.js   (exit code 1 on any failure) */
'use strict';
const assert = require('node:assert');
const path = require('path');
const DCCore = require('../core.js');
const { loadRosters, mimicRosters, makeBot } = require('./sim.js');

const A = DCCore.actions, V = DCCore.view;
const ROSTERS = loadRosters();
let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + String(e && e.stack || e).split('\n').slice(0, 4).join('\n       ')); }
}
function ms(fn) { const t = process.hrtime.bigint(); fn(); return Number(process.hrtime.bigint() - t) / 1e6; }

// every number anywhere in `x` must be finite
function assertFinite(x, where, allowInf) {
  const stack = [[x, where]];
  while (stack.length) {
    const [v, p] = stack.pop();
    if (typeof v === 'number') {
      if (v !== v) assert.fail('NaN at ' + p);
      if (!allowInf && (v === Infinity || v === -Infinity)) assert.fail('Infinity at ' + p);
    } else if (v && typeof v === 'object') {
      for (const k of Object.keys(v)) stack.push([v[k], p + '.' + k]);
    }
  }
}
function allViews(s) {
  const out = {};
  for (const k of Object.keys(V)) { if (k === 'bulk' || k === 'biome') continue; out[k] = V[k](s); }
  out.biome = V.biome(s); out.biomeN = V.biome(123); out.hazardN = V.hazard(s, 1234);
  out.talents = DCCore.DEFS.party.map(p => V.talents(s, p.id));
  out.bulkT = V.bulk(s, 'training', 'might', 'max'); out.bulkP = V.bulk(s, 'party', 'fighter', 10); out.bulkR = V.bulk(s, 'rune', 'ash', 'max');
  return out;
}
// a scripted "player": deterministic mix of ticks and actions
function script(s, steps) {
  for (let i = 0; i < steps; i++) {
    DCCore.tick(s, 0.25 + (i % 7) * 0.11);
    if (i % 3 === 0) A.strike(s);
    if (i % 11 === 0) A.buyTraining(s, ['might', 'vitality', 'fortune', 'swiftness', 'precision'][i % 5], 1);
    if (i % 17 === 0) A.buyTraining(s, 'might', 'max');
    if (i % 23 === 0) for (const p of DCCore.DEFS.party) A.levelParty(s, p.id, 1);
    if (i % 41 === 0) { A.equipBest(s); A.salvageAll(s, 0); for (const sl of DCCore.DEFS.slots) A.reforge(s, sl.id); }
    if (i % 97 === 0) A.setTrade(s, DCCore.DEFS.trades[(i / 97) % 4].id);
    if (i % 131 === 0) A.toggleAuto(s, 'descend', true);
    if (i % 50 === 0) DCCore.drainEvents(s);
  }
  return s;
}
// a bot-played game of `secs` seconds
function played(secs, seed, craft) {
  const s = DCCore.create(ROSTERS, { seed: seed || 7 }), bot = makeBot(s, { stall: 600, craft: craft ? 1 : 0 });
  for (let t = 1; t <= secs; t++) { DCCore.tick(s, 1); DCCore.drainEvents(s); if (t % 10 === 0) bot.act(); }
  return s;
}
const MID = DCCore.save(played(1500)); // ~25 min in: party, gear, a boss wall

console.log('core.js v' + DCCore.VERSION + ' - rosters: ' + Object.keys(ROSTERS).join(', '));

// ============================================================ v3 stage B helpers (the averaged skill model)
// ---- the reference micro-simulator (stage B): one long farm at a fixed depth, played step by step by the design's
// rules for the main abilities (no RNG: hero crits and misses averaged in, blows discrete). It checks the closed forms
// of the averaged model (uptimes, overkill, shatter, heal suppression, wards); live play is checked by the
// live-vs-analytic tests further down once stage A2 is merged.
function microSim(s, opts) {
  const AN = DCCore._analytic, BALm = DCCore.DEFS.balance, d = s.depth;
  const S = AN.stats(s), e = AN.monDef(s, d), f = e.f, sk = S.sk, PP = DCCore.DEFS.party;
  const mods = opts.mods || [], X = AN.monHp(e, d, false) * (mods.length ? BALm.eliteHp : 1), secs = opts.secs || 600, dt = 0.01;
  const IV = [1.0, 0.6, 1.6, 0.9, 2.0, 1.3, 1.5, 1.8], spawnT = 0.2 + BALm.spawnDelay;
  const has = (k) => mods.indexOf(k) >= 0;
  const srcM = (i, hpFrac) => { // srcMul of the core, for a plain (non-boss) foe
    let m = 1; const id = PP[i].id;
    if (id === 'wizard' || id === 'warlock') { if (f.vulnFire) m *= 1.5; }
    else if (id === 'cleric' || id === 'paladin') { if (e.undead) m *= 2; if (f.vulnBludgeon) m *= 1.5; }
    else if (id === 'barbarian' && hpFrac < 0.5) m *= 2;
    return m;
  };
  const on = sk.map(k => k.on), P = sk.map(k => k.on && !(k.passive > 0) ? k.cd : Infinity), F = sk.map(k => k.on ? k.flags : {});
  const cd = sk.map(() => 0), au = { cry: 0, mark: 0, hex: 0, hallow: 0, rage: 0, dmark: 0, aegis: 0 };
  let m = 0, sh = 0, spawn = spawnT, kills = 0, taken = 0, healed = 0, carry = 0, ward = 0, heroT = 0, monT = 0, t = 0;
  const pT = PP.map(() => 0), dots = [], later = []; let stun = 0; // dots: {left, perSec} (poison, ignite: carry on)
  const interval = BALm.monInterval / S.hz.monSpd;
  const dr = Math.min(0.8, S.armor / (S.armor + 40 + 12 * d));
  // the hero's loss per swing before the skills, as in the core (no breath / spell monsters here)
  const monDmg = AN.monDmg(d, false) * f.fierce * S.taken * (1 - dr) * f.multiMul * (mods.length ? BALm.eliteDmg : 1);
  const A = has('armoured') ? BALm.armour * X : 0;
  function M() { return (1 + (au.cry > 0 ? sk[0].pow : 0)) * (1 + (au.mark > 0 ? sk[3].pow : 0)) * (1 + (au.hex > 0 ? sk[7].pow : 0)) * (1 + (au.dmark > 0 ? (F[1].deathMark || 0) : 0)); }
  function hit(dmg, pierce, n) { // one blow (n hits for armour); returns true on a kill
    if (m <= 0 || spawn > 0) return false;
    if (A > 0 && !pierce) { n = n || 1; dmg = n * Math.max(BALm.armourMin * dmg / n, dmg / n - A); }
    if (sh > 0) { if (dmg <= sh) { sh -= dmg; return false; } dmg -= sh; sh = 0; }
    m -= dmg;
    if (m <= 0) { kills++; m = 0; spawn = spawnT; return true; }
    return false;
  }
  function pd(i) { return S.pd[i]; }
  function cast(i) {
    const k = sk[i], mm = M();
    cd[i] = P[i];
    if (i === 0) { au.cry = k.dur; if (F[0].commander) for (let j = 1; j < 8; j++) cd[j] = Math.max(0, cd[j] - F[0].commander); }
    else if (i === 1) {
      hit(k.B * k.mul * pd(1) * srcM(1, 0.5) * mm, true, k.n);
      if (F[1].poison) dots.push({ left: 3, perSec: F[1].poison * pd(1) * mm / 3, pierce: true });
      if (F[1].deathMark) au.dmark = 3;
    } else if (i === 2) { healed += k.pow * S.maxHp; au.hallow = k.dur; if (F[2].consecrate) dots.push({ left: k.dur, perSec: F[2].consecrate * pd(2) * srcM(2, 0.5) * mm }); }
    else if (i === 3) {
      if (F[3].rain) dots.push({ left: F[3].rain, perSec: k.B * k.mul * pd(3) * mm / F[3].rain }); // the barrage carries on
      else hit(k.B * k.mul * pd(3) * srcM(3, 0.5) * mm, false, k.n);
      au.mark = k.dur;
    }
    else if (i === 4) {
      sh = 0; // a Fireball shatters the shield
      hit(k.B * k.mul * pd(4) * srcM(4, 0.5) * mm, false, k.n);
      if (F[4].ignite) dots.push({ left: 3, perSec: F[4].ignite * pd(4) * mm / 3 });
      if (F[4].twin) later.push({ at: t + 1, dmg: F[4].twin * k.B * k.mul * pd(4) * srcM(4, 0.5) * mm, n: k.n });
      if (F[4].stun) stun = F[4].stun;
    } else if (i === 5) { au.rage = k.dur; if (k.B > 0) hit(k.B * k.mul * pd(5) * (F[5].juggernaut || 2) * mm, false, k.n); if (F[5].stun) stun = F[5].stun; }
    else if (i === 6) { ward = k.pow * S.maxHp; au.aegis = k.dur; if (F[6].smite) hit(F[6].smite * pd(6) * srcM(6, 0.5) * mm, false, 1); }
    else if (i === 7) { au.hex = k.dur; if (F[7].siphon) dots.push({ left: k.dur, perSec: F[7].siphon * pd(7) * srcM(7, 0.5) * mm / k.dur }); }
  }
  for (t = 0; t < secs; t += dt) {
    for (let i = 0; i < 8; i++) if (cd[i] > 0) cd[i] = Math.max(0, cd[i] - dt);
    for (const k in au) if (au[k] > 0) au[k] = Math.max(0, au[k] - dt);
    if (au.aegis <= 0) ward = 0;
    for (const q of dots) if (q.left > 0) { q.left -= dt; carry += q.perSec * dt; }
    if (spawn > 0) {
      spawn -= dt;
      if (spawn <= 0) { spawn = 0; m = X; sh = has('shielded') ? BALm.shield * X : 0; monT = 0; }
      continue;
    }
    if (carry > 0) { const c = carry; carry = 0; if (hit(c, true, 1)) continue; }
    for (const q of later) if (q.at > 0 && t >= q.at) { q.at = 0; hit(q.dmg, false, q.n); }
    if (m <= 0) continue;
    // monster heals (its Regeneration, Regenerating; Hallowed Ground stops them)
    const hr = (f.regen ? 0.03 : 0) + (has('regenerating') ? BALm.eliteRegen : 0);
    if (hr > 0 && au.hallow <= 0) m = Math.min(X, m + hr * X * dt);
    // hero and party blows
    heroT += dt * S.aps;
    let dead = false;
    while (heroT >= 1 && !dead) { heroT -= 1; dead = hit(S.heroDps / S.aps * M(), false, 1); }
    for (let i = 0; i < 8 && !dead; i++) {
      if (!S.pd[i]) continue;
      const rage = i === 5 && au.rage > 0;
      pT[i] += dt * S.pSpd / IV[i] * (rage ? sk[5].pow : 1);
      if (pT[i] < 1) continue;
      pT[i] -= 1;
      const rm = i === 5 ? (rage ? (F[5].juggernaut || 2) : (m < X / 2 ? 2 : 1)) : srcM(i, 0.5);
      dead = hit(S.pd[i] * IV[i] / S.pSpd * rm * M(), false, 1);
    }
    if (dead) continue;
    for (let i = 0; i < 8; i++) if (on[i] && P[i] < Infinity && cd[i] <= 0 && m > 0 && spawn <= 0) { cast(i); if (m <= 0) break; }
    if (m <= 0) continue;
    // the monster swings
    if (stun > 0) { stun = Math.max(0, stun - dt); continue; }
    monT += dt / interval * (au.mark > 0 ? 0.8 : 1);
    if (monT >= 1) {
      monT -= 1;
      let raw = monDmg * (au.hex > 0 ? 1 - Math.max(sk[7].pow, F[7].weakness || 0) : 1) * (au.rage > 0 && F[5].taunt ? 1 - F[5].taunt : 1);
      const ab = Math.min(ward, raw); ward -= ab; raw -= ab;
      taken += raw;
    }
  }
  return { kills, perSec: kills / secs, taken, healed, takenPerKill: taken / Math.max(1, kills), ttk: secs / Math.max(1, kills) - spawnT };
}

const BALB = DCCore.DEFS.balance;
function withBalB(k, v, fn) { const old = BALB[k]; BALB[k] = v; try { return fn(); } finally { BALB[k] = old; } }
// a state with the given companions at level lv (hero and training in step), auto-talents on, at depth 1
function skParty(lv, ids, seed) {
  const s = DCCore.create(ROSTERS, { seed: seed || 3 });
  for (const id of ids) s.party[id] = lv;
  s.training.might = 2 * lv; s.training.vitality = 2 * lv; s.hero.lvl = lv; s.stats.bestDepth = 600;
  A.toggleAuto(s, 'talents', true); A.toggleAuto(s, 'descend', false); A.toggleAuto(s, 'equip', false);
  DCCore.tick(s, 0.001);
  return s;
}
// live play for secs seconds in 0.1 s steps with progress frozen (no xp, no auto-equip): view.rates describes the
// state as it is, so the hero must not grow during the window -> {kps, deaths}
function liveFarm(s, secs) {
  return withBalB('xp', 0, () => withBalB('bossXp', 0, () => withBalB('eliteXp', 0, () => withBalB('tradeXp', 0, () => {
    A.toggleAuto(s, 'equip', false);
    const k0 = s.stats.kills, d0 = s.stats.deaths;
    for (let i = 0; i < secs * 10; i++) DCCore.tick(s, 0.1);
    DCCore.drainEvents(s);
    return { kps: (s.stats.kills - k0) / secs, deaths: s.stats.deaths - d0 };
  }))));
}
// move s to the first depth whose monster has no special ability and takes >= lo seconds to kill (elites off)
function skFit(s, lo) {
  return withBalB('eliteFrom', 1e9, () => {
    for (let d = 1; d <= 600; d++) {
      s.maxDepth = Math.max(s.maxDepth, d); A.setDepth(s, d);
      const f = DCCore._analytic.monDef(s, d).f;
      if (f.regen || f.miss || f.breath || f.spell || f.legendary || f.frightful || f.paralyze || f.drain || f.poison || f.surprise) continue;
      if (DCCore._analytic.estimate(s, d, DCCore._analytic.stats(s), false).ttk >= lo) break;
    }
    return s;
  });
}
// micro-simulator vs estimate(): kill time (plain, or one elite combination) and hp lost per kill
function skAgree(s, mods) {
  const AN = DCCore._analytic;
  return withBalB('eliteFrom', 1e9, () => {
    DCCore.tick(s, 0.001);
    const S = AN.stats(s), est = mods ? AN.estimate(s, s.depth, S, false, mods) : AN.estimate(s, s.depth, S, false);
    const mic = microSim(s, { mods, secs: 1200 });
    // the same with skills off: the ratio of the two cancels what both models share (the base fight model)
    const off = withBalB('skills', 0, () => { DCCore.tick(s, 0.001); const S0 = AN.stats(s);
      return { est: (mods ? AN.estimate(s, s.depth, S0, false, mods) : AN.estimate(s, s.depth, S0, false)).ttk, mic: microSim(s, { mods, secs: 1200 }).ttk }; });
    DCCore.tick(s, 0.001);
    return { d: s.depth, est: est.ttk, mic: mic.ttk, r: mic.ttk / est.ttk, diff: (mic.ttk / off.mic) / (est.ttk / off.est),
      tEst: est.taken, tMic: mic.takenPerKill, share: est.skillShare || 0 };
  });
}
// live skills (stage A2) present? 30 s of live play with a hired Lv 10 rogue must emit a 'cast' event
let LIVE_SKILLS = null;
function liveSkills() {
  if (LIVE_SKILLS !== null) return LIVE_SKILLS;
  const s = DCCore.create(ROSTERS, { seed: 5 });
  s.party.rogue = 10; s.training.might = 20; s.maxDepth = 6; A.setDepth(s, 3); A.toggleAuto(s, 'descend', false);
  let cast = false;
  for (let i = 0; i < 300 && !cast; i++) { DCCore.tick(s, 0.1); if (DCCore.drainEvents(s).some(e => e.t === 'cast')) cast = true; }
  return (LIVE_SKILLS = cast);
}
function skipNoLive(what) { if (liveSkills()) return false; console.log('       (live skills not present yet - stage A2 - ' + what + ' skipped; runs after the merge)'); return true; }
// a farm at depth d: every companion hired at one level, health to spare (vitality 20 x level), a plain kill cycle in
// lo..hi s (default 2.5..7) and safe with skills on and off. The averaged model is not meant for glass cannons that one
// swing kills, nor for fights of a blow or two (discrete blows; the base model's own limit). Might fine-tunes the kill
// time between the levels (each 25th level multiplies the party's damage)
function farmAt(d, seed, lo, hi) {
  lo = lo || 2.5; hi = hi || 7;
  for (let lv = 1; lv <= 400; lv = Math.ceil(lv * 1.08)) for (const mk of [0, 0.25, 0.5, 1, 2, 4, 8]) {
    const s = skParty(lv, PIDS_B, seed); s.training.might = Math.floor(mk * lv); s.training.vitality = 20 * lv;
    s.maxDepth = d + 1; A.setDepth(s, d); A.toggleAuto(s, 'descend', false); DCCore.tick(s, 0.001);
    const r = V.rates(s);
    if (r.killTime > hi || r.killTime < lo || !r.safe) continue;
    if (!withBalB('skills', 0, () => { DCCore.tick(s, 0.001); return V.rates(s).safe; })) continue;
    DCCore.tick(s, 0.001); s.hero.hp = V.hero(s).maxHp;
    return s;
  }
  return null;
}
const PIDS_B = DCCore.DEFS.party.map(p => p.id);

// ------------------------------------------------------------ v3 stage B: the averaged (analytic) skill model
test('skills B: mexp, neutral when off, effDps and skillShare', () => {
  const AN = DCCore._analytic;
  assert.strictEqual(AN.mexp(0, 10), 0); assert.strictEqual(AN.mexp(5, 0), 0);
  assert.strictEqual(AN.mexp(10, 10), 5); assert.strictEqual(AN.mexp(40, 10), 5);
  assert.ok(Math.abs(AN.mexp(4, 10) - (4 - 16 / 20)) < 1e-12);
  const s = skParty(50, PIDS_B); skFit(s, 3);
  const h = V.hero(s), r = V.rates(s);
  assert.ok(h.effDps > h.totalDps * 1.05, 'skills add to effDps: ' + h.effDps / h.totalDps);
  assert.ok(r.skillShare > 0.05 && r.skillShare < 0.95, 'skillShare ' + r.skillShare);
  withBalB('skills', 0, () => {
    DCCore.tick(s, 0.001);
    const h0 = V.hero(s), r0 = V.rates(s);
    assert.strictEqual(h0.effDps, h0.totalDps); assert.strictEqual(r0.skillShare, 0);
    assert.strictEqual(AN.skillAverages(s, AN.stats(s), s.depth, false, null).M, 1);
    assert.strictEqual(AN.skillAverages(s, AN.stats(s), s.depth, false, null).rec, null);
  });
  DCCore.tick(s, 0.001);
  // the pacing offset: monster health x(1 + skillHp * min(1, (d - 1) / skillHpTau)) only while skills are on
  const e = AN.monDef(s, 31), on = AN.monHp(e, 31, false), off = withBalB('skills', 0, () => AN.monHp(e, 31, false));
  assert.ok(Math.abs(on / off - (1 + BALB.skillHp * Math.min(1, 30 / BALB.skillHpTau))) < 0.01, 'offset ' + on / off);
  assert.strictEqual(AN.monHp(AN.monDef(s, 1), 1, false), withBalB('skills', 0, () => AN.monHp(AN.monDef(s, 1), 1, false)), 'no offset at depth 1');
});

test('skills B: the reference micro-simulator agrees with the averaged model (kill time, elites, wards)', () => {
  const rows = [], bad = [];
  // tolT bounds the skill differential (micro on/off vs estimate on/off) where a kill takes 4 s or more (faster, the
  // two base models part on discrete blows); the raw kill times within 25%. The micro-simulator is a simplified
  // reference (Wizard Lv 50: +12% here while live play agrees within 2%): the live tests below are the binding check
  const check = (name, s, mods, tolT, tolH) => {
    const a = skAgree(s, mods);
    rows.push(name.padEnd(26) + ' d' + String(a.d).padStart(3) + '  ttk ' + a.est.toFixed(2).padStart(6) + ' vs ' + a.mic.toFixed(2).padStart(6) +
      ' (' + ((a.r - 1) * 100).toFixed(1).padStart(5) + '%)  skills ' + ((a.diff - 1) * 100).toFixed(1).padStart(5) + '%' +
      (tolH ? '  hp lost/kill ' + ((a.tMic / a.tEst - 1) * 100).toFixed(1) + '%' : '') + '  share ' + (a.share * 100).toFixed(0) + '%');
    if (a.est >= 4 && !(Math.abs(a.diff - 1) <= tolT)) bad.push(name + ' skills ' + a.diff.toFixed(3));
    if (!(Math.abs(a.r - 1) <= 0.25)) bad.push(name + ' ttk ' + a.r.toFixed(3));
    if (tolH && !(Math.abs(a.tMic / a.tEst - 1) <= tolH)) bad.push(name + ' hp ' + (a.tMic / a.tEst).toFixed(3));
  };
  // the pacing offset off on both sides (with it, skills off would also mean a different monster)
  withBalB('skillHp', 0, () => {
  for (const lv of [25, 50, 100]) for (const id of ['rogue', 'cleric', 'ranger', 'wizard', 'barbarian', 'paladin', 'warlock'])
    check(id + ' Lv ' + lv, skFit(skParty(lv, ['fighter', id]), 6), null, 0.15);
  check('party of 5, Lv 25', skFit(skParty(25, PIDS_B.slice(0, 5)), 5), null, 0.15);
  check('party of 8, Lv 25', skFit(skParty(25, PIDS_B), 5), null, 0.15);
  for (const lo of [3, 6]) {
    check('Wizard vs Shielded >' + lo + 's', skFit(skParty(30, ['fighter', 'rogue', 'cleric', 'ranger', 'wizard']), lo), ['shielded'], 0.15);
    check('Cleric vs Regenerating >' + lo + 's', skFit(skParty(30, ['fighter', 'rogue', 'cleric']), lo), ['regenerating'], 0.15);
    check('Rogue vs Armoured >' + lo + 's', skFit(skParty(30, ['fighter', 'rogue']), lo), ['armoured'], 0.15);
  }
  for (const lo of [3, 8]) check('Paladin ward >' + lo + 's', skFit(skParty(30, PIDS_B.slice(0, 7)), lo), null, 0.15, 0.20);
  });
  for (const r of rows) console.log('       ' + r);
  assert.ok(bad.length === 0, bad.join('; '));
});

test('skills B: every talent choice and both formations stay finite at depths 1, 200 and 2000, weak and godlike', () => {
  for (const k of [1, 2, 3]) for (const flip of [false, true]) for (const god of [false, true]) {
    const s = DCCore.create(ROSTERS, { seed: 9 });
    A.toggleAuto(s, 'talents', false);
    for (const id of PIDS_B) { s.party[id] = god ? 400 : 100; for (let t = 0; t < 5; t++) A.pickTalent(s, id, t, Math.min(k, t === 2 ? 3 : 2)); }
    if (flip) A.setFormation(s, ['cleric', 'ranger', 'wizard', 'warlock']);
    if (god) { s.training.might = 2000; s.training.vitality = 2000; s.hero.lvl = 900; }
    for (const d of [1, 200, 2000]) {
      s.maxDepth = d; A.setDepth(s, d); DCCore.tick(s, 0.01);
      const AN = DCCore._analytic, S = AN.stats(s);
      for (const boss of [false, true]) {
        const e = AN.estimate(s, d, S, boss);
        assertFinite({ gold: e.gold, xp: e.xp, dps: e.dps, share: e.skillShare, elite: e.elite, drops: e.drops }, 'estimate k' + k + ' d' + d);
        assert.ok(!(e.ttk !== e.ttk) && !(e.cycle !== e.cycle) && !(e.loss !== e.loss), 'no NaN k' + k + ' d' + d);
        for (const m of [['shielded', 'armoured'], ['enraged'], ['splitting', 'vampiric'], ['regenerating']]) { const p = AN.estimate(s, d, S, false, m); assert.ok(p.ttk === p.ttk && p.taken === p.taken, 'probe ' + m); }
      }
      assertFinite(allViews(s), 'views k' + k + ' d' + d, true);
      DCCore.tick(s, 3600); assertFinite(s, 'state after a catch-up k' + k + ' d' + d);
    }
  }
});

test('skills B: applyOffline(1e9) and tick(1e12) stay under 50 ms with all eight at Lv 125 and every T50 C pick', () => {
  const mk = () => {
    const s = DCCore.load(ROSTERS, MID);
    A.toggleAuto(s, 'talents', false);
    for (const id of PIDS_B) { s.party[id] = 125; for (let t = 0; t < 5; t++) A.pickTalent(s, id, t, t === 2 ? 3 : 1); }
    s.training.might = 300; s.training.vitality = 300; A.toggleAuto(s, 'descend', true);
    DCCore.tick(s, 0.01); return s;
  };
  mk(); DCCore.applyOffline(mk(), 1e9); // warm up
  let worst = 0;
  for (let i = 0; i < 2; i++) {
    const a = mk(), b = mk();
    worst = Math.max(worst, ms(() => DCCore.applyOffline(a, 1e9)), ms(() => DCCore.tick(b, 1e12)));
    assertFinite(a, 'offline state'); assertFinite(b, 'catch-up state');
  }
  assert.ok(worst < 50, 'slowest ' + worst.toFixed(1) + ' ms');
});

test('skills B: Resurrection in the fast-forward - a fall keeps the depth and auto-descend, once per 5 minutes', () => {
  const AN = DCCore._analytic;
  // a party that can kill at a depth where the hero would fall now and then (unsafe, a few kills from death)
  let vit = 0, d = 0;
  const mk = (res) => {
    const s = skParty(100, PIDS_B, 4); A.toggleAuto(s, 'talents', false);
    for (const id of PIDS_B) for (let t = 0; t < 5; t++) A.pickTalent(s, id, t, 1);
    if (!res) { s.tal.cleric[4] = 0; DCCore.tick(s, 0.001); } // the T100 tier left empty (auto-pick is off)
    s.training.vitality = vit; s.stats.bestDepth = 600; DCCore.tick(s, 0.001);
    return s;
  };
  // a depth where he kills in time but falls after 5..11 kills (a fall within the quota): survival is close to
  // all-or-nothing in vitality, so it is searched in small steps
  for (let x = 80; x <= 110 && !d; x += 2) for (let v = 60; v <= 400; v += 4) {
    vit = v; const s = mk(true); s.maxDepth = x + 1; A.setDepth(s, x); DCCore.tick(s, 0.001);
    const e = AN.estimate(s, x, AN.stats(s), false);
    if (e.safe) break;
    if (e.surviveKills >= 5 && e.surviveKills < 11 && e.ttk >= 1 && e.ttk < 20) { d = x; break; }
  }
  assert.ok(d > 0, 'found an unsafe depth');
  // 12 s away, auto-descend on, at the frontier: without it he falls and goes back up; with it he rises where he fell
  const run = (res) => { const s = mk(res); s.maxDepth = d; A.setDepth(s, d); A.toggleAuto(s, 'descend', true); s.kills = 0; const d0 = s.stats.deaths; const sum = DCCore.applyOffline(s, 12); return { s, sum, falls: s.stats.deaths - d0 }; };
  const off = run(false), on = run(true);
  assert.ok(off.sum.deaths >= 1 && off.s.auto.descend === false && off.s.depth < d, 'without it he falls: ' + off.sum.deaths);
  assert.strictEqual(on.sum.deaths, 0, 'risen: no fall that costs a depth');
  assert.ok(on.falls >= 1, 'a rise counts in stats.deaths, as in live play');
  assert.strictEqual(on.s.auto.descend, true, 'auto-descend stays on');
  assert.strictEqual(on.s.depth, d, 'no depth lost');
  assert.ok(on.s.saveT.rise > 0 && on.s.saveT.rise <= 300, 'cooldown running: ' + on.s.saveT.rise);
  // on cooldown: the next fall is a real one
  const sum2 = DCCore.applyOffline(on.s, 12);
  assert.ok(sum2.deaths >= 1, 'a second fall within 5 min is a death');
});

test('skills B: effDps makes Fighter / utility levels worth buying (Battle Cry at a milestone)', () => {
  const s = skParty(9, PIDS_B.slice(0, 5)); s.maxDepth = 31; A.setDepth(s, 30); DCCore.tick(s, 0.001);
  const on = V.party(s).find(r => r.id === 'fighter').dDps;
  const off = withBalB('skills', 0, () => { DCCore.tick(s, 0.001); return V.party(s).find(r => r.id === 'fighter').dDps; });
  DCCore.tick(s, 0.001);
  assert.ok(on > 0 && on > off * 1.5, 'Lv 9 -> 10 fighter dDps ' + on + ' vs ' + off + ' without skills');
  const h = V.hero(s); assert.ok(h.effDps > h.totalDps, 'effDps ' + h.effDps + ' > ' + h.totalDps);
});

// -- live vs analytic (design section 5 tolerances; they need stage A2's live casting and skip until then) --
test('skills B: live kill rate farming depth 45 / 60 / 120 / 200 for 900 s within 12% of view.rates', () => {
  if (skipNoLive('kill-rate agreement')) return;
  const out = [];
  for (const [d, seed] of [[45, 6], [60, 7], [120, 6], [200, 6]]) { // (depth 15 / 30 kill too fast even at Lv 1)
    const s = farmAt(d, seed); assert.ok(s, 'a farm at ' + d);
    const an = V.rates(s).killsPerSec, live = liveFarm(s, 900);
    out.push(d + ': live ' + live.kps.toFixed(3) + ' an ' + an.toFixed(3));
    assert.strictEqual(live.deaths, 0, 'depth ' + d + ' is safe');
    assert.ok(Math.abs(live.kps / an - 1) <= 0.12, 'depth ' + d + ' live ' + live.kps + ' vs analytic ' + an);
  }
  console.log('       ' + out.join('   '));
});

test('skills B: differential - live on/off vs analytic on/off within 7% (plain fights)', () => {
  if (skipNoLive('differential agreement')) return;
  // elites off: ~20 elites in 900 s move a run's kill rate by +-5% each way (the elite test checks them per fight);
  // 4..9 s kills, where the base model itself is within a few % (past depth 200 its skills-off side is ~8% fast)
  const out = [];
  for (const [d, seed] of [[60, 7], [120, 6]]) withBalB('eliteFrom', 1e9, () => {
    const s0 = farmAt(d, seed, 4, 9); assert.ok(s0, 'a farm at ' + d);
    const snap = DCCore.save(s0);
    const both = (skills) => withBalB('skills', skills, () => {
      const s = DCCore.load(ROSTERS, snap); DCCore.tick(s, 0.001);
      const an = V.rates(s).killsPerSec;
      return { live: liveFarm(s, 900).kps, an };
    });
    const on = both(1), off = both(0);
    const rl = on.live / off.live, ra = on.an / off.an;
    out.push('depth ' + d + ': live on/off ' + rl.toFixed(3) + ', analytic ' + ra.toFixed(3));
    assert.ok(Math.abs(rl / ra - 1) <= 0.07, 'depth ' + d + ': ' + rl + ' vs ' + ra);
  });
  console.log('       ' + out.join('   '));
});

test('skills B: elites - each live elite fight (Shielded vs a Wizard, Regenerating vs a Cleric, ...) within 15% of its probe', () => {
  if (skipNoLive('elite agreement')) return;
  const out = [];
  for (const ids of [['fighter', 'rogue', 'cleric', 'ranger', 'wizard'], ['fighter', 'rogue', 'cleric']]) {
    const s = withBalB('eliteFrom', 1e9, () => skFit(skParty(30, ids), 2));
    s.training.vitality = 900; s.hero.hp = V.hero(s).maxHp;
    // every foe an elite; each fight timed from its spawn to its kill, grouped by modifier
    const fights = withBalB('eliteFrom', 1, () => withBalB('eliteChance', 1, () => withBalB('eliteMax', 1, () => {
      const f = {}, AN = DCCore._analytic; let t = 0, cur = null, t0 = 0;
      withBalB('xp', 0, () => withBalB('eliteXp', 0, () => withBalB('tradeXp', 0, () => {
        for (let i = 0; i < 18000; i++) {
          DCCore.tick(s, 0.1); t += 0.1;
          for (const e of DCCore.drainEvents(s)) {
            if (e.t === 'spawn') { cur = e.copy || !e.elite ? null : e.elite.join('+'); t0 = t; }
            else if (e.t === 'kill' && cur) { (f[cur] = f[cur] || []).push(t - t0); cur = null; }
          }
        }
      })));
      DCCore.tick(s, 0.001);
      const S = AN.stats(s), r = {};
      for (const k in f) r[k] = { n: f[k].length, live: f[k].reduce((a, b) => a + b, 0) / f[k].length, est: AN.estimate(s, s.depth, S, false, k.split('+')).ttk };
      return r;
    })));
    for (const k of ['shielded', 'regenerating', 'armoured', 'vampiric']) {
      const r = fights[k]; assert.ok(r && r.n >= 8, k + ' fights seen: ' + (r && r.n));
      out.push(ids.length + ' ' + k + ' ' + (r.live / r.est).toFixed(3));
      assert.ok(Math.abs(r.live / r.est - 1) <= 0.15, ids.length + ' companions vs ' + k + ': live ' + r.live.toFixed(2) + ' s vs ' + r.est.toFixed(2));
    }
  }
  console.log('       ' + out.join('  '));
});

test('skills B: safety - rates.safe means no death in 600 s; a clearly deadly depth kills', () => {
  if (skipNoLive('safety agreement')) return;
  const s = farmAt(45, 6); assert.ok(s && V.rates(s).safe);
  assert.strictEqual(liveFarm(s, 600).deaths, 0, 'safe means safe');
  const t = farmAt(45, 6); t.maxDepth = 120; A.setDepth(t, 100); A.toggleAuto(t, 'descend', false); DCCore.tick(t, 0.001);
  assert.ok(!V.rates(t).safe, 'depth 100 is not safe for a depth-40 farm');
  assert.ok(liveFarm(t, 600).deaths > 0, 'deadly depth kills');
});

test('skills B: 1800 s of live play vs tick(1800) - gold within 35%', () => {
  if (skipNoLive('gold agreement')) return;
  const src = played(4200, 8), snap = DCCore.save(src);
  const a = DCCore.load(ROSTERS, snap), b = DCCore.load(ROSTERS, snap), g0 = a.stats.gold;
  for (let i = 0; i < 1800; i++) DCCore.tick(a, 1);
  DCCore.tick(b, 1800);
  const ra = a.stats.gold - g0, rb = b.stats.gold - g0;
  assert.ok(Math.abs(rb / ra - 1) <= 0.35, 'live ' + ra + ' vs fast ' + rb);
});
// ------------------------------------------------------------ (end of stage B tests)


// ------------------------------------------------------------ basics
test('create: sane fresh state, all views work', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  assert.strictEqual(s.v, DCCore.VERSION);
  assert.strictEqual(s.depth, 1); assert.strictEqual(s.gold, 0); assert.strictEqual(s.loadError, null);
  assertFinite(s, 'state'); assertFinite(allViews(s), 'views', true);
  const m = V.monster(s);
  assert.strictEqual(m.biome, 'dungeon'); assert.strictEqual(m.index, 0); assert.strictEqual(m.nm, ROSTERS.dungeon[0].nm);
  assert.strictEqual(V.training(s).length, DCCore.DEFS.training.length);
  assert.strictEqual(V.party(s).length, 8); assert.strictEqual(V.gear(s).length, 8);
  assert.ok(DCCore.DEFS.achievements.length >= 20);
  for (const p of DCCore.DEFS.party) assert.ok(typeof p.cls === 'string' && p.cls.length > 0);
});

test('biomes cycle every 20 depths through all ten rosters', () => {
  const keys = DCCore.DEFS.biomes.map(b => b.key);
  assert.deepStrictEqual(keys, ['dungeon', 'beast', 'swamp', 'desert', 'tundra', 'sea', 'human', 'cultist', 'construct', 'undead']);
  assert.strictEqual(V.biome(1).key, 'dungeon'); assert.strictEqual(V.biome(20).key, 'dungeon'); assert.strictEqual(V.biome(21).key, 'beast');
  assert.strictEqual(V.biome(200).key, 'undead'); assert.strictEqual(V.biome(201).key, 'dungeon'); assert.strictEqual(V.biome(201).cycle, 1);
  assert.strictEqual(V.biome(25).index, 4); assert.strictEqual(V.biome(25).isBossDepth, true); assert.strictEqual(V.biome(24).isBossDepth, false);
  const s = DCCore.create(ROSTERS, { seed: 1 });
  s.maxDepth = 400;
  for (const d of [1, 21, 47, 105, 399]) {
    A.setDepth(s, d);
    const m = V.monster(s), b = V.biome(d);
    assert.strictEqual(m.biome, b.key); assert.strictEqual(m.nm, ROSTERS[b.key][(d - 1) % 20].nm);
  }
});

test('missing / partial / junk rosters fall back to dungeon', () => {
  for (const r of [null, undefined, {}, { dungeon: ROSTERS.dungeon }, { dungeon: [], beast: 'x' }, { beast: [{ nm: 'only one' }] }, mimicRosters()]) {
    const s = DCCore.create(r, { seed: 3 });
    s.maxDepth = 60; A.setDepth(s, 30);
    for (let i = 0; i < 50; i++) DCCore.tick(s, 0.5);
    const m = V.monster(s);
    assert.ok(typeof m.nm === 'string' && m.nm.length > 0);
    assertFinite(s, 'state'); assertFinite(allViews(s), 'views', true);
  }
  const s = DCCore.create({ dungeon: ROSTERS.dungeon }, { seed: 3 });
  s.maxDepth = 60; A.setDepth(s, 25);
  assert.strictEqual(V.monster(s).biome, 'dungeon'); assert.strictEqual(V.biome(25).key, 'beast');
});

test('format / formatTime', () => {
  assert.strictEqual(DCCore.format(0), '0'); assert.strictEqual(DCCore.format(999), '999'); assert.strictEqual(DCCore.format(12.34), '12.3');
  assert.strictEqual(DCCore.format(1234), '1.23K'); assert.strictEqual(DCCore.format(4.56e6), '4.56M'); assert.strictEqual(DCCore.format(999999), '1.00M');
  assert.strictEqual(DCCore.format(1e9), '1.00B'); assert.strictEqual(DCCore.format(1.5e33), '1.50Dc'); assert.strictEqual(DCCore.format(1.234e45), '1.23e45');
  assert.strictEqual(DCCore.format(-1500), '-1.50K'); assert.strictEqual(DCCore.format(NaN), '0'); assert.strictEqual(DCCore.format(Infinity), '\u221e');
  assert.strictEqual(DCCore.format(1e300), '1.00e300'); assert.strictEqual(DCCore.format(undefined), '0');
  assert.strictEqual(DCCore.formatTime(5), '5s'); assert.strictEqual(DCCore.formatTime(65), '1m 05s'); assert.strictEqual(DCCore.formatTime(3720), '1h 02m');
  assert.strictEqual(DCCore.formatTime(90000), '1d 01h'); assert.strictEqual(DCCore.formatTime(NaN), '0s'); assert.strictEqual(DCCore.formatTime(-3), '0s');
});

// ------------------------------------------------------------ determinism / saves
test('determinism: same seed + same actions = identical save', () => {
  const a = script(DCCore.create(ROSTERS, { seed: 42 }), 3000), b = script(DCCore.create(ROSTERS, { seed: 42 }), 3000);
  assert.strictEqual(DCCore.save(a), DCCore.save(b));
  assert.ok(a.stats.kills > 50, 'the script should actually play');
  const c = script(DCCore.create(ROSTERS, { seed: 43 }), 3000);
  assert.notStrictEqual(DCCore.save(a), DCCore.save(c));
});

test('save: plain JSON without events / loadError', () => {
  const s = script(DCCore.create(ROSTERS, { seed: 5 }), 400);
  assert.ok(s.events.length > 0);
  const o = JSON.parse(DCCore.save(s));
  assert.ok(!('events' in o)); assert.ok(!('loadError' in o)); assert.strictEqual(o.v, DCCore.VERSION);
  assert.ok(DCCore.save(s).length < 20000, 'save stays compact');
});

test('save/load round trip mid-game, and both copies continue identically', () => {
  const a = DCCore.load(ROSTERS, MID);
  assert.strictEqual(a.loadError, null);
  assert.strictEqual(DCCore.save(a), MID);
  assert.ok(a.inv.length + V.gear(a).filter(g => g.item).length > 0, 'fixture has gear');
  const b = DCCore.load(ROSTERS, JSON.parse(MID)); // object input works too
  script(a, 1500); script(b, 1500);
  assert.strictEqual(DCCore.save(a), DCCore.save(b));
  // mid-fight round trip (monster alive, timers running)
  const c = DCCore.create(ROSTERS, { seed: 9 });
  for (let i = 0; i < 37; i++) DCCore.tick(c, 0.05);
  assert.ok(c.mon.hp > 0);
  const d = DCCore.load(ROSTERS, DCCore.save(c));
  assert.strictEqual(DCCore.save(d), DCCore.save(c));
  script(c, 300); script(d, 300);
  assert.strictEqual(DCCore.save(c), DCCore.save(d));
});

test('load: garbage never throws, returns a fresh state with loadError', () => {
  const junk = [undefined, null, '', 'not json', '{', '[]', '[1,2]', 'null', '42', '"str"', 42, true, [], '{}', {}, { gold: 5 }, '{"v":"x"}', { v: NaN }];
  for (const j of junk) {
    const s = DCCore.load(ROSTERS, j);
    assert.ok(typeof s.loadError === 'string' && s.loadError.length > 0, 'expected an error flag for ' + JSON.stringify(j));
    assert.strictEqual(s.depth, 1); assert.strictEqual(s.gold, 0);
    DCCore.tick(s, 1); assertFinite(s, 'state');
  }
});

test('load: partial / old / hostile saves are repaired field by field', () => {
  let s = DCCore.load(ROSTERS, { v: 1 });
  assert.strictEqual(s.loadError, null); assert.strictEqual(s.depth, 1);
  s = DCCore.load(ROSTERS, { v: 0, gold: 500, depth: 7, maxDepth: 3 }); // older version, inconsistent depth
  assert.strictEqual(s.loadError, null); assert.strictEqual(s.gold, 500); assert.strictEqual(s.depth, 7); assert.ok(s.maxDepth >= 7);
  s = DCCore.load(ROSTERS, { v: 99, gold: 1 });
  assert.ok(/newer/.test(s.loadError)); assert.strictEqual(s.gold, 1);
  const hostile = {
    v: 1, gold: -5, shards: 'lots', runes: 1e999, depth: -3, maxDepth: 'deep', kills: null, rng: 'x', seed: -1,
    hero: { lvl: 0, xp: NaN, hp: -1, dead: 999, stun: 'y' }, mon: { hp: 5, max: 0 }, training: { might: -4, swiftness: 9999, bogus: 3 },
    party: [1, 2, 3], pT: 'no', gear: { weapon: { s: 'ring', q: 2, il: 5, a: [] }, head: 'hat', chest: { s: 'chest', q: 99, il: -4, up: 1e9, a: [['dmg', 5], ['nope', 1], 7] } },
    inv: [null, 5, { s: 'weapon' }, { s: 'pants' }].concat(new Array(100).fill({ s: 'ring', q: 1, il: 3, a: [['gold', 0.7]] })),
    auto: { descend: 'yes', salvage: 77 }, trades: { active: 'baking', xp: { mining: -1, fishing: 1e999 } }, runeUp: { ash: 2.7, iron: 500 },
    ach: { first_blood: true, nope: 1 }, stats: { kills: 'many', bestDepth: 4 }, run: null, nextId: -1, extra: { a: 1 }
  };
  s = DCCore.load(ROSTERS, JSON.stringify(hostile));
  assert.strictEqual(s.loadError, null);
  assert.strictEqual(s.gold, 0); assert.strictEqual(s.depth, 1); assert.strictEqual(s.hero.lvl, 1);
  assert.strictEqual(s.training.might, 0); assert.strictEqual(s.training.swiftness, 50); assert.ok(!('bogus' in s.training));
  assert.strictEqual(s.gear.weapon, null); assert.strictEqual(s.gear.head, null);
  assert.strictEqual(s.gear.chest.q, 4); assert.strictEqual(s.gear.chest.il, 1); assert.strictEqual(s.gear.chest.up, DCCore.DEFS.balance.maxUp);
  assert.deepStrictEqual(s.gear.chest.a, [['dmg', 1]]);
  assert.strictEqual(s.inv.length, DCCore.DEFS.balance.invCap);
  assert.strictEqual(new Set(s.inv.map(i => i.id)).size, s.inv.length, 'item ids are unique');
  assert.strictEqual(s.trades.active, 'mining'); assert.strictEqual(s.runeUp.ash, 2); assert.strictEqual(s.runeUp.iron, 20);
  assert.deepStrictEqual(s.ach, { first_blood: 1 }); assert.strictEqual(s.auto.salvage, 4);
  assert.ok(!('extra' in s));
  assertFinite(s, 'state');
  script(s, 300); assertFinite(s, 'state'); assertFinite(allViews(s), 'views', true);
  // every single field knocked out of a real save still loads
  const base = JSON.parse(MID);
  for (const k of Object.keys(base)) {
    for (const bad of [undefined, null, 'x', -1, [], {}]) {
      const o = JSON.parse(MID);
      if (bad === undefined) delete o[k]; else o[k] = bad;
      if (k === 'v' && typeof bad !== 'number') { assert.ok(DCCore.load(ROSTERS, o).loadError); continue; }
      const t = DCCore.load(ROSTERS, o);
      DCCore.tick(t, 2); assertFinite(t, 'state after bad ' + k); assertFinite(allViews(t), 'views after bad ' + k, true);
    }
  }
});

// ------------------------------------------------------------ actions
test('strike: hits, cooldown, refusals', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  assert.strictEqual(A.strike(s), false, 'nothing spawned yet');
  DCCore.tick(s, 0.5);
  s.mon.hp = s.mon.max = 1e6; // a punching bag
  DCCore.drainEvents(s);
  assert.strictEqual(V.hero(s).strikeReady, true);
  assert.strictEqual(A.strike(s), true);
  const ev = DCCore.drainEvents(s).filter(e => e.src === 'strike');
  assert.strictEqual(ev.length, 1);
  assert.ok(ev[0].t === 'hit' && ev[0].dmg >= V.hero(s).strikeDamage - 1e-9);
  assert.strictEqual(A.strike(s), false, 'cooldown');
  DCCore.tick(s, 0.25);
  assert.strictEqual(A.strike(s), true);
  assert.strictEqual(s.stats.strikes, 2);
  s.hero.dead = 3; s.sCd = 0;
  assert.strictEqual(A.strike(s), false, 'dead heroes do not strike');
});

test('buyTraining: costs, bulk, max levels, refusals', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  assert.strictEqual(A.buyTraining(s, 'might'), false, 'no gold');
  assert.strictEqual(A.buyTraining(s, 'nope', 1), false);
  s.gold = 1e6;
  const row = V.training(s).find(r => r.id === 'might');
  assert.ok(row.affordable && row.dDps > 0);
  const dmg0 = V.hero(s).damage;
  assert.strictEqual(A.buyTraining(s, 'might'), true);
  assert.strictEqual(s.gold, 1e6 - row.cost); assert.strictEqual(s.training.might, 1);
  assert.ok(V.hero(s).damage > dmg0);
  for (const bad of [0, -1, 'lots', NaN, null, 0.5]) assert.strictEqual(A.buyTraining(s, 'might', bad), false);
  const b = V.bulk(s, 'training', 'might', 10), g = s.gold;
  assert.strictEqual(b.count, 10); assert.strictEqual(A.buyTraining(s, 'might', 10), true);
  assert.strictEqual(s.training.might, 11); assert.ok(Math.abs(g - s.gold - b.cost) < 1e-6);
  s.gold = 100;
  assert.strictEqual(A.buyTraining(s, 'vitality', 1000), false, 'cannot afford all 1000 -> refuse');
  assert.strictEqual(s.training.vitality, 0);
  const bm = V.bulk(s, 'training', 'vitality', 'max');
  assert.ok(bm.count >= 1 && bm.cost <= 100);
  assert.strictEqual(A.buyTraining(s, 'vitality', 'max'), true);
  assert.strictEqual(s.training.vitality, bm.count); assert.ok(s.gold >= 0);
  assert.strictEqual(V.bulk(s, 'training', 'vitality', 'max').count, 0);
  assert.strictEqual(A.buyTraining(s, 'vitality', 'max'), false);
  s.gold = 1e300;
  assert.strictEqual(A.buyTraining(s, 'swiftness', 'max'), true);
  assert.strictEqual(s.training.swiftness, 50);
  assert.strictEqual(A.buyTraining(s, 'swiftness', 1), false, 'maxed');
  const sw = V.training(s).find(r => r.id === 'swiftness');
  assert.ok(sw.maxed && !sw.affordable);
  assert.strictEqual(A.buyTraining(s, 'precision', 1000), true, 'count is clamped to the cap');
  assert.strictEqual(s.training.precision, 45);
});

test('levelParty / hire: order, costs, milestones', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  assert.strictEqual(A.hire(s, 'fighter'), false, 'no gold');
  s.gold = 1e12;
  assert.strictEqual(A.hire(s, 'rogue'), false, 'must hire in order');
  assert.strictEqual(A.levelParty(s, 'warlock', 1), false);
  assert.strictEqual(A.hire(s, 'bard'), false);
  const rows = V.party(s);
  assert.ok(rows[0].unlocked && !rows[1].unlocked && !rows[0].hired && rows[0].nextDps > 0);
  assert.strictEqual(A.hire(s, 'fighter'), true);
  assert.strictEqual(A.hire(s, 'fighter'), false, 'already hired');
  assert.strictEqual(s.party.fighter, 1); assert.strictEqual(s.gold, 1e12 - rows[0].cost);
  assert.ok(V.party(s)[1].unlocked);
  const d1 = V.party(s)[0].dps;
  assert.strictEqual(A.levelParty(s, 'fighter', 9), true);
  const r10 = V.party(s)[0];
  assert.strictEqual(r10.level, 10); assert.strictEqual(r10.milestoneMult, 2); assert.strictEqual(r10.nextMilestone, 25);
  assert.ok(Math.abs(r10.dps / d1 - 20) < 1e-6, 'level 10 = 10 levels x2 milestone');
  for (const p of DCCore.DEFS.party.slice(1)) assert.strictEqual(A.hire(s, p.id), true);
  assert.strictEqual(V.party(s).filter(r => r.hired).length, 8);
  const h = V.hero(s);
  assert.strictEqual(h.breakdown.length, 9);
  assert.ok(Math.abs(h.breakdown.reduce((a, b) => a + b.share, 0) - 1) < 1e-9);
  assert.ok(Math.abs(h.heroDps + h.partyDps - h.totalDps) < h.totalDps * 1e-9);
  s.gold = 0;
  assert.strictEqual(A.levelParty(s, 'fighter', 'max'), false);
});

function giveItem(s, slot, q, il) {
  const it = { id: s.nextId++, s: slot, n: 'Test ' + slot, q: q, il: il, up: 0, a: q > 0 ? [['dmg', 0.8]] : [] };
  s.inv.push(it);
  return it;
}
test('equip / unequip / salvage / reforge / equipBest', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  assert.strictEqual(A.equip(s, 12345), false); assert.strictEqual(A.salvage(s, 12345), false);
  assert.strictEqual(A.unequip(s, 'weapon'), false); assert.strictEqual(A.reforge(s, 'weapon'), false);
  assert.strictEqual(A.salvageAll(s), false); assert.strictEqual(A.equipBest(s), false);
  const w1 = giveItem(s, 'weapon', 0, 5), w2 = giveItem(s, 'weapon', 2, 10), r1 = giveItem(s, 'ring', 1, 5), r2 = giveItem(s, 'ring', 1, 6), r3 = giveItem(s, 'ring', 3, 9);
  let iv = V.inventory(s);
  assert.strictEqual(iv.count, 5);
  assert.ok(iv.items[0].compare.upgrade && iv.items[0].compare.dDps > 0 && iv.items[0].compare.slot === 'weapon');
  assert.strictEqual(A.equip(s, w1.id, 'head'), false, 'wrong slot');
  const dps0 = V.hero(s).totalDps;
  assert.strictEqual(A.equip(s, w1.id), true);
  assert.ok(V.hero(s).totalDps > dps0); assert.strictEqual(s.gear.weapon.id, w1.id); assert.strictEqual(s.inv.length, 4);
  assert.strictEqual(A.equip(s, w1.id), false, 'no longer in the inventory');
  assert.strictEqual(A.equip(s, w2.id), true, 'swap');
  assert.strictEqual(s.gear.weapon.id, w2.id); assert.ok(s.inv.some(i => i.id === w1.id));
  assert.strictEqual(V.inventory(s).items.find(i => i.id === w1.id).compare.upgrade, false);
  assert.strictEqual(A.equip(s, r1.id), true); assert.strictEqual(s.gear.ring1.id, r1.id);
  assert.strictEqual(A.equip(s, r2.id), true); assert.strictEqual(s.gear.ring2.id, r2.id, 'second ring takes the empty slot');
  assert.strictEqual(A.equip(s, r3.id, 'weapon'), false);
  assert.strictEqual(A.equip(s, r3.id, 'ring2'), true); assert.strictEqual(s.gear.ring2.id, r3.id);
  // salvage
  const g = s.gold, sh = s.shards, v = V.inventory(s).items.find(i => i.id === w1.id).salvage;
  assert.strictEqual(A.salvage(s, w1.id), true);
  assert.ok(Math.abs(s.gold - g - v.gold) < 1e-9); assert.strictEqual(s.shards - sh, v.shards); assert.ok(v.shards >= 1);
  // reforge
  const gv = V.gear(s).find(x => x.slot === 'weapon');
  assert.ok(gv.item.equipped && gv.item.reforgeCost > 0);
  s.shards = 0; assert.strictEqual(A.reforge(s, 'weapon'), false, 'no shards');
  s.shards = 1e9;
  const before = V.hero(s).allDamageMult;
  assert.strictEqual(A.reforge(s, 'weapon'), true);
  assert.strictEqual(s.gear.weapon.up, 1); assert.strictEqual(s.shards, 1e9 - gv.item.reforgeCost); assert.ok(V.hero(s).allDamageMult > before);
  while (A.reforge(s, 'weapon')) { /* to the cap */ }
  assert.strictEqual(s.gear.weapon.up, DCCore.DEFS.balance.maxUp);
  assert.strictEqual(V.gear(s).find(x => x.slot === 'weapon').item.reforgeCost, null);
  assert.strictEqual(A.reforge(s, 'nope'), false);
  // unequip
  assert.strictEqual(A.unequip(s, 'weapon'), true); assert.strictEqual(s.gear.weapon, null);
  assert.strictEqual(A.unequip(s, 'weapon'), false);
  while (s.inv.length < DCCore.DEFS.balance.invCap) giveItem(s, 'head', 0, 1);
  assert.strictEqual(A.unequip(s, 'ring1'), false, 'inventory full');
  // equipBest + salvageAll
  assert.strictEqual(A.equipBest(s), true);
  assert.ok(s.gear.weapon && s.gear.head);
  assert.strictEqual(A.equipBest(s), false, 'nothing left to improve');
  giveItem(s, 'chest', 4, 3);
  const n = s.inv.length;
  assert.strictEqual(A.salvageAll(s, 0), true);
  assert.ok(s.inv.length < n && s.inv.every(i => i.q > 0));
  assert.strictEqual(A.salvageAll(s, -1), false); assert.strictEqual(A.salvageAll(s, 'x'), false);
  assert.strictEqual(A.salvageAll(s), true); assert.strictEqual(s.inv.length, 0);
  assertFinite(s, 'state');
});

test('auto-equip, auto-salvage and the inventory cap on drops', () => {
  const s = played(900, 11);
  assert.ok(s.stats.items > 5, 'loot dropped');
  assert.ok(V.gear(s).filter(g => g.item).length >= 3, 'auto-equip filled slots');
  assert.ok(s.inv.length <= DCCore.DEFS.balance.invCap);
  const t = DCCore.create(ROSTERS, { seed: 11 });
  A.toggleAuto(t, 'equip', false); assert.strictEqual(A.setAutoSalvage(t, 4), true);
  t.gold = 1e7; A.buyTraining(t, 'might', 60); A.buyTraining(t, 'vitality', 60);
  for (let i = 0; i < 900; i++) DCCore.tick(t, 1);
  assert.ok(t.stats.items > 5);
  assert.ok(V.gear(t).every(g => !g.item), 'auto-equip off');
  assert.ok(t.inv.every(i => i.q === 4), 'everything below Unique was salvaged');
  assert.ok(t.stats.salvaged > 0 && t.shards > 0);
  const lootEv = DCCore.drainEvents(t).filter(e => e.t === 'loot');
  assert.ok(lootEv.length > 0 && lootEv.every(e => e.item && (e.auto === 'salvaged' || e.auto === null)));
});

test('setTrade / toggleAuto / setAutoSalvage', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  assert.strictEqual(A.setTrade(s, 'mining'), false, 'already active');
  assert.strictEqual(A.setTrade(s, 'smithing'), false);
  assert.strictEqual(A.setTrade(s, 'fishing'), true); assert.strictEqual(V.trades(s).active, 'fishing');
  assert.strictEqual(A.toggleAuto(s, 'nope'), false);
  assert.strictEqual(A.toggleAuto(s, 'descend'), true); assert.strictEqual(V.settings(s).autoDescend, false);
  assert.strictEqual(A.toggleAuto(s, 'descend', true), true); assert.strictEqual(s.auto.descend, true);
  assert.strictEqual(A.toggleAuto(s, 'equip', false), true); assert.strictEqual(V.settings(s).autoEquip, false);
  for (const bad of [-1, 5, 1.5, 'x', NaN]) assert.strictEqual(A.setAutoSalvage(s, bad), false);
  assert.strictEqual(A.setAutoSalvage(s, 2), true); assert.strictEqual(V.inventory(s).autoSalvage, 2);
});

test('trades: xp, levels 1-99, bonuses, only the active one trains', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  A.setTrade(s, 'woodcutting');
  const g0 = V.hero(s).goldMult;
  for (let i = 0; i < 600; i++) DCCore.tick(s, 1);
  const rows = V.trades(s).rows, wc = rows.find(r => r.id === 'woodcutting');
  assert.ok(wc.level >= 5 && wc.active && wc.progress >= 0 && wc.progress < 1 && wc.bonus > 0);
  assert.ok(rows.filter(r => r.id !== 'woodcutting').every(r => r.level === 1 && r.xp === 0));
  assert.ok(V.hero(s).goldMult > g0);
  assert.ok(DCCore.drainEvents(s).some(e => e.t === 'tradeLevel' && e.trade === 'woodcutting'));
  s.trades.xp.mining = 1e12;
  DCCore.tick(s, 1);
  const mi = V.trades(s).rows.find(r => r.id === 'mining');
  assert.strictEqual(mi.level, 99); assert.strictEqual(mi.progress, 1); assert.strictEqual(mi.nextMilestone, null);
  A.setTrade(s, 'mining'); DCCore.tick(s, 100); DCCore.applyOffline(s, 1000);
  assertFinite(s, 'state');
});

test('depth travel: setDepth / descend / ascendStairs, quota unlocks stairs', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  A.toggleAuto(s, 'descend', false);
  assert.strictEqual(A.descend(s), false, 'stairs locked'); assert.strictEqual(A.ascendStairs(s), false, 'already at the top');
  for (const bad of [0, -1, 2, 1.5, 'x', NaN, 1]) assert.strictEqual(A.setDepth(s, bad), false);
  s.gold = 1e5; A.buyTraining(s, 'might', 40);
  let guard = 0;
  while (s.maxDepth < 2 && guard++ < 2000) DCCore.tick(s, 0.1);
  const p = V.progress(s);
  assert.strictEqual(p.kills, p.quota); assert.strictEqual(p.depth, 1); assert.strictEqual(p.canDescend, true);
  assert.strictEqual(A.descend(s), true); assert.strictEqual(s.depth, 2); assert.strictEqual(s.kills, 0);
  assert.strictEqual(A.descend(s), false);
  assert.strictEqual(A.ascendStairs(s), true); assert.strictEqual(s.depth, 1);
  s.maxDepth = 50;
  assert.strictEqual(A.setDepth(s, 50), true); assert.strictEqual(A.setDepth(s, 51), false);
  assert.strictEqual(V.monster(s).isBoss, true, 'depth 50 at the frontier is a boss');
  A.setDepth(s, 45); assert.strictEqual(V.monster(s).isBoss, false, 'cleared boss depths are ordinary');
  s.hero.dead = 2; assert.strictEqual(A.setDepth(s, 3), false, 'not while dead');
});

test('combat: boss timer fail pushes back, boss kill unlocks, death retreats and stops auto-descend', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  s.maxDepth = 5; A.setDepth(s, 5);
  s.gold = 1e6; A.buyTraining(s, 'vitality', 80); s.hero.hp = V.hero(s).maxHp; // sturdy but weak
  let ev = [], guard = 0;
  while (s.depth === 5 && guard++ < 1000) { DCCore.tick(s, 0.1); ev = ev.concat(DCCore.drainEvents(s)); }
  assert.ok(ev.some(e => e.t === 'bossStart' && e.depth === 5 && e.time === 30));
  assert.ok(ev.some(e => e.t === 'bossFail' && e.depth === 5));
  assert.strictEqual(s.depth, 4); assert.strictEqual(s.stats.bossFails, 1); assert.strictEqual(s.maxDepth, 5);
  assert.ok(guard > 250 && guard < 400, 'the timer is 30s');
  A.buyTraining(s, 'might', 60); // now strong
  ev = []; guard = 0;
  while (s.maxDepth < 6 && guard++ < 3000) { DCCore.tick(s, 0.1); ev = ev.concat(DCCore.drainEvents(s)); }
  assert.ok(ev.some(e => e.t === 'bossKill' && e.depth === 5));
  assert.ok(ev.some(e => e.t === 'kill' && e.boss && e.gold > 0 && e.xp > 0));
  assert.ok(ev.some(e => e.t === 'loot'), 'bosses always drop');
  assert.ok(ev.some(e => e.t === 'depth' && e.depth === 5 && e.from === 4), 'auto-descend retried the boss');
  assert.ok(ev.some(e => e.t === 'levelUp'));
  assert.strictEqual(s.stats.bosses, 1);
  // death
  const d = DCCore.create(ROSTERS, { seed: 2 });
  d.maxDepth = 60; A.setDepth(d, 60);
  ev = []; guard = 0;
  while (d.stats.deaths === 0 && guard++ < 3000) { DCCore.tick(d, 0.1); ev = ev.concat(DCCore.drainEvents(d)); }
  assert.strictEqual(d.stats.deaths, 1); assert.strictEqual(d.depth, 59); assert.strictEqual(d.auto.descend, false);
  assert.ok(ev.some(e => e.t === 'heroHurt' && e.dmg > 0)); assert.ok(ev.some(e => e.t === 'death' && e.depth === 60));
  assert.ok(V.hero(d).dead && V.hero(d).reviveIn > 0 && !V.monster(d).alive);
  assert.strictEqual(A.strike(d), false);
  DCCore.tick(d, 6);
  assert.ok(!V.hero(d).dead && V.hero(d).hp > 0);
  assert.ok(DCCore.drainEvents(d).some(e => e.t === 'revive'));
});

test('buyRune + ascend: validation and reset correctness', () => {
  const s = DCCore.load(ROSTERS, MID);
  assert.strictEqual(A.buyRune(s, 'ash'), false, 'no runes yet'); assert.strictEqual(A.buyRune(s, 'nope'), false);
  s.maxDepth = 20; s.stats.bestDepth = 20;
  assert.strictEqual(V.prestige(s).available, false); assert.strictEqual(A.ascend(s), false);
  s.maxDepth = 30; assert.strictEqual(A.ascend(s), false, 'depth 30 must be cleared, not merely reached');
  s.maxDepth = 46; s.stats.bestDepth = 46; s.gold = 12345; s.shards = 77; s.trades.xp.fishing = 5000;
  s.runeUp.iron = 2; s.runes = 3; s.stats.runes = 9; s.ach.first_blood = 1;
  const p = V.prestige(s);
  assert.ok(p.available && p.runesNow >= 5 && p.cleared === 45 && p.nextAt > 45 && p.runesNext > p.runesNow);
  let prev = 0;
  for (let d = 30; d < 2000; d += 7) { s.maxDepth = d + 1; const r = V.prestige(s).runesNow; assert.ok(r >= prev && r > 0); prev = r; } // monotone
  s.maxDepth = 46;
  const keep = JSON.parse(DCCore.save(s)), time = s.stats.time;
  DCCore.drainEvents(s);
  assert.strictEqual(A.ascend(s), true);
  assert.strictEqual(s.runes, 3 + p.runesNow); assert.strictEqual(s.stats.runes, 9 + p.runesNow); assert.strictEqual(s.stats.ascensions, keep.stats.ascensions + 1);
  assert.strictEqual(s.depth, 11); assert.strictEqual(s.maxDepth, 11); assert.strictEqual(p.startDepth, 11, 'Iron 2 = start at depth 11');
  assert.ok(s.gold > 0 && s.gold < 12345 * 1e3, 'head-start gold only'); assert.strictEqual(s.shards, 0); assert.strictEqual(s.kills, 0);
  assert.deepStrictEqual(s.hero.lvl, 1); assert.strictEqual(s.hero.xp, 0); assert.strictEqual(s.hero.hp, V.hero(s).maxHp);
  assert.ok(Object.values(s.training).every(v => v === 0)); assert.ok(Object.values(s.party).every(v => v === 0));
  assert.ok(Object.values(s.gear).every(v => v === null)); assert.strictEqual(s.inv.length, 0);
  assert.deepStrictEqual(s.trades, keep.trades); assert.deepStrictEqual(s.runeUp, keep.runeUp);
  assert.ok(s.ach.first_blood && s.ach.ascended, 'achievements kept (+ Ascended earned)');
  assert.strictEqual(s.stats.kills, keep.stats.kills); assert.strictEqual(s.stats.bestDepth, 46); assert.strictEqual(s.stats.time, time);
  assert.strictEqual(s.stats.fastest, keep.run.time); assert.strictEqual(s.run.time, 0);
  assert.deepStrictEqual(s.auto, keep.auto);
  const ev = DCCore.drainEvents(s);
  assert.ok(ev.some(e => e.t === 'ascend' && e.runes === p.runesNow && e.depth === 46));
  assert.strictEqual(A.ascend(s), false, 'not again until depth 30 is cleared again');
  // runes
  const rr = V.runes(s);
  assert.strictEqual(rr.runes, s.runes); assert.strictEqual(rr.rows.length, 4);
  const dmg0 = V.hero(s).allDamageMult, gold0 = V.hero(s).goldMult, hp0 = V.hero(s).maxHp, off0 = V.offline(s);
  const have = s.runes, c = rr.rows.find(r => r.id === 'ash').cost;
  assert.strictEqual(A.buyRune(s, 'ash'), true); assert.strictEqual(s.runes, have - c);
  assert.ok(Math.abs(V.hero(s).allDamageMult / dmg0 - 1.5) < 1e-9);
  s.runes = 1000;
  assert.strictEqual(A.buyRune(s, 'bone', 2), true); assert.ok(Math.abs(V.hero(s).goldMult / gold0 - 2) < 1e-9);
  assert.strictEqual(A.buyRune(s, 'iron', 1), true); assert.ok(V.hero(s).maxHp > hp0);
  assert.strictEqual(A.buyRune(s, 'void', 'max'), true);
  assert.strictEqual(s.runeUp.void, 10); assert.strictEqual(A.buyRune(s, 'void'), false, 'maxed');
  const off1 = V.offline(s);
  assert.ok(off1.cap > off0.cap && off1.efficiency > off0.efficiency && off1.efficiency <= 1);
  s.runes = 0; assert.strictEqual(A.buyRune(s, 'ash'), false);
  script(s, 500); assertFinite(s, 'state');
});

test('achievements unlock, pay out and fire one event each', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  assert.ok(V.achievements(s).every(a => !a.done && a.progress >= 0 && a.progress < 1 && a.bonusText));
  const base = V.hero(s).allDamageMult;
  let ev = [];
  for (let i = 0; i < 200 && !s.ach.first_blood; i++) { DCCore.tick(s, 0.1); ev = ev.concat(DCCore.drainEvents(s)); }
  assert.strictEqual(ev.filter(e => e.t === 'achievement' && e.id === 'first_blood').length, 1);
  assert.ok(V.achievements(s).find(a => a.id === 'first_blood').done);
  assert.ok(V.hero(s).allDamageMult > base);
  for (let i = 0; i < 100; i++) DCCore.tick(s, 0.1);
  assert.strictEqual(DCCore.drainEvents(s).filter(e => e.t === 'achievement' && e.id === 'first_blood').length, 0);
  const st = V.stats(s);
  assert.ok(st.length >= 12 && st.every(r => typeof r.text === 'string' && r.label));
  assert.ok(st.find(r => r.id === 'kills').value >= 1);
});

// ------------------------------------------------------------ events
test('events: bounded queue, drain empties it, shapes are sane', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  s.gold = 1e9; A.buyTraining(s, 'might', 50); for (const p of DCCore.DEFS.party) A.levelParty(s, p.id, 5);
  const seen = new Set();
  for (let i = 0; i < 3000; i++) {
    DCCore.tick(s, 0.1);
    assert.ok(s.events.length <= DCCore.DEFS.balance.maxEvents);
    if (i % 400 === 399) for (const e of DCCore.drainEvents(s)) { assert.ok(typeof e.t === 'string'); seen.add(e.t); }
  }
  for (let i = 0; i < 3000; i++) DCCore.tick(s, 0.1); // never drained
  assert.strictEqual(s.events.length, DCCore.DEFS.balance.maxEvents);
  const ev = DCCore.drainEvents(s);
  assert.strictEqual(ev.length, DCCore.DEFS.balance.maxEvents); assert.strictEqual(s.events.length, 0);
  assert.deepStrictEqual(DCCore.drainEvents(s), []);
  for (const t of ['spawn', 'hit', 'kill', 'depth', 'levelUp']) assert.ok(seen.has(t), 'saw ' + t);
  assert.ok(ev.filter(e => e.t === 'hit').every(e => e.dmg > 0 && typeof e.crit === 'boolean' && typeof e.src === 'string'));
  delete s.events; DCCore.tick(s, 1); assert.ok(Array.isArray(s.events), 'a missing queue is recreated');
});

// ------------------------------------------------------------ big dt / offline
test('tick: bad dt is ignored; huge dt is safe, fast and summarised', () => {
  const s = DCCore.load(ROSTERS, MID), snap = DCCore.save(s);
  for (const bad of [0, -5, NaN, Infinity, -Infinity, 'x', null, undefined]) DCCore.tick(s, bad);
  assert.strictEqual(DCCore.save(s), snap);
  DCCore.drainEvents(s);
  for (const dt of [31, 600, 3600, 86400, 1e7, 1e12]) {
    const t = DCCore.load(ROSTERS, MID), gold = t.stats.gold;
    const took = ms(() => DCCore.tick(t, dt));
    assert.ok(took < 50, 'tick(' + dt + ') took ' + took.toFixed(1) + 'ms');
    assertFinite(t, 'state after dt ' + dt);
    const ev = DCCore.drainEvents(t);
    assert.strictEqual(ev.length, 1); assert.strictEqual(ev[0].t, 'catchup'); assert.strictEqual(ev[0].seconds, Math.min(dt, 30 * 86400));
    if (dt >= 600) assert.ok(t.stats.gold > gold && ev[0].kills > 0 && ev[0].gold > 0);
    assert.ok(t.stats.time - s.stats.time <= 30 * 86400 + 1, 'catch-up is capped at 30 days');
  }
  // dt just under the threshold is really simulated, in bounded time
  const t = DCCore.load(ROSTERS, MID);
  const took = ms(() => DCCore.tick(t, 30));
  assert.ok(took < 50, 'tick(30) took ' + took.toFixed(1) + 'ms');
  assert.ok(Math.abs(t.stats.time - s.stats.time - 30) < 1e-6);
  // real and analytic paths agree to within an order of magnitude
  const a = DCCore.load(ROSTERS, MID), b = DCCore.load(ROSTERS, MID), g0 = a.stats.gold;
  for (let i = 0; i < 1800; i++) DCCore.tick(a, 1);
  DCCore.tick(b, 1800);
  const ra = a.stats.gold - g0, rb = b.stats.gold - g0;
  assert.ok(rb > ra / 10 && rb < ra * 10, 'real ' + ra + ' vs fast ' + rb);
  assert.ok(Math.abs(a.maxDepth - b.maxDepth) <= 10);
});

test('applyOffline: cap, efficiency, timing, summary, no events', () => {
  const base = DCCore.load(ROSTERS, MID);
  DCCore.drainEvents(base);
  const info = V.offline(base);
  assert.strictEqual(info.cap, 12 * 3600); assert.strictEqual(info.efficiency, 0.5);
  for (const bad of [0, -1, NaN, Infinity, 'x', undefined]) {
    const s = DCCore.load(ROSTERS, MID), sum = DCCore.applyOffline(s, bad);
    assert.strictEqual(sum.seconds, 0); assert.strictEqual(sum.gold, 0); assert.strictEqual(DCCore.save(s), MID);
  }
  const s = DCCore.load(ROSTERS, MID);
  let sum;
  const took = ms(() => { sum = DCCore.applyOffline(s, 7 * 86400); });
  assert.ok(took < 50, 'offline cap took ' + took.toFixed(1) + 'ms');
  assert.strictEqual(sum.requested, 7 * 86400); assert.strictEqual(sum.seconds, 12 * 3600); assert.strictEqual(sum.capped, true);
  assert.strictEqual(sum.cap, 12 * 3600); assert.strictEqual(sum.efficiency, 0.5);
  for (const k of ['gold', 'xp', 'kills', 'bosses', 'deaths', 'levels', 'items', 'depthFrom', 'depthTo', 'depthGained', 'tradeXp']) assert.ok(typeof sum[k] === 'number' && sum[k] >= 0, k);
  assert.ok(sum.gold > 0 && sum.xp > 0 && sum.kills > 100 && sum.tradeXp > 0);
  assert.strictEqual(sum.depthTo - sum.depthFrom, sum.depthGained); assert.strictEqual(sum.depthTo, s.maxDepth);
  assert.deepStrictEqual(Object.keys(sum.tradeLevels).sort(), ['fishing', 'foraging', 'mining', 'woodcutting']);
  assert.ok(Object.values(sum.tradeLevels).reduce((a, b) => a + b, 0) > 0);
  assert.ok(Array.isArray(sum.achievements));
  assert.ok(Math.abs(s.stats.gold - base.stats.gold - sum.gold) <= sum.gold * 0.5 + 1, 'summary gold matches what was banked (salvage aside)');
  assert.strictEqual(s.stats.time - base.stats.time, 12 * 3600); assert.strictEqual(s.stats.offline, 12 * 3600);
  assert.strictEqual(s.events.length, 0, 'offline progress is silent');
  assertFinite(s, 'state'); assertFinite(sum, 'summary'); assertFinite(allViews(s), 'views', true);
  // short absences are not capped; efficiency halves the take
  const a = DCCore.load(ROSTERS, MID), b = DCCore.load(ROSTERS, MID);
  A.toggleAuto(a, 'descend', false); A.toggleAuto(b, 'descend', false);
  const sa = DCCore.applyOffline(a, 600);
  assert.strictEqual(sa.capped, false); assert.strictEqual(sa.seconds, 600);
  b.runeUp.void = 10;
  const sb = DCCore.applyOffline(b, 600);
  assert.strictEqual(sb.efficiency, 1); assert.strictEqual(sb.cap, 32 * 3600);
  assert.ok(sb.gold > sa.gold * 1.5, 'Void improves offline efficiency');
  // deterministic
  const c = DCCore.load(ROSTERS, MID), d = DCCore.load(ROSTERS, MID);
  DCCore.applyOffline(c, 5000); DCCore.applyOffline(d, 5000);
  assert.strictEqual(DCCore.save(c), DCCore.save(d));
  // a brand-new game left alone
  const n = DCCore.create(ROSTERS, { seed: 1 }), sn = DCCore.applyOffline(n, 86400);
  assert.ok(sn.depthGained >= 1 && sn.kills > 0); assertFinite(n, 'state');
});

// ------------------------------------------------------------ numbers
test('no NaN/Infinity after a long bot run (2h, with ascensions)', () => {
  const s = played(7200, 3);
  assertFinite(s, 'state'); assertFinite(allViews(s), 'views', true);
  assert.ok(s.stats.bestDepth >= 30 && s.stats.kills > 1000);
  const o = DCCore.load(ROSTERS, DCCore.save(s));
  assert.strictEqual(DCCore.save(o), DCCore.save(s));
});

test('no NaN/Infinity at depth 2000 and beyond (force-set), weak and godlike heroes', () => {
  for (const depth of [500, 1000, 2000, 2400, 5000, 100000]) {
    for (const god of [false, true]) {
      const s = DCCore.create(ROSTERS, { seed: depth });
      s.maxDepth = depth; s.stats.bestDepth = depth; A.setDepth(s, depth);
      if (god) {
        s.training.might = 20000; s.training.vitality = 20000; s.training.fortune = 5000; s.hero.lvl = 3000;
        for (const p of DCCore.DEFS.party) s.party[p.id] = 15000;
        s.runeUp.ash = 1000; s.runeUp.bone = 1000; s.runeUp.iron = 20; s.gold = 1e299;
        s.gear.weapon = { id: s.nextId++, s: 'weapon', n: 'Big Stick', q: 4, il: depth, up: 10, a: [['dmg', 1], ['critDmg', 1], ['speed', 1]] };
      }
      for (let i = 0; i < 300; i++) { DCCore.tick(s, 0.1); if (i % 5 === 0) A.strike(s); }
      assertFinite(s, 'state d' + depth); assertFinite(allViews(s), 'views d' + depth, true);
      if (god && depth <= 2000) assert.ok(s.stats.kills > 0, 'a godlike hero still kills at depth ' + depth);
      A.buyTraining(s, 'might', 'max'); A.levelParty(s, 'fighter', 'max'); A.buyTraining(s, 'fortune', 10);
      DCCore.tick(s, 5000);
      const sum = DCCore.applyOffline(s, 1e6);
      assertFinite(sum, 'summary d' + depth); assertFinite(s, 'state d' + depth + ' after offline');
      if (s.maxDepth > 30) { assert.strictEqual(A.ascend(s), true); assertFinite(s, 'state after ascend'); }
      DCCore.tick(s, 10); assertFinite(allViews(s), 'views after ascend', true);
      const r = DCCore.load(ROSTERS, DCCore.save(s));
      assertFinite(r, 'reloaded');
      for (const k of ['monster', 'hero', 'progress']) assert.ok(DCCore.format(V[k](r).depth || 0) !== undefined);
    }
  }
  const s = DCCore.create(ROSTERS, { seed: 1 });
  s.maxDepth = 2000; A.setDepth(s, 2000); DCCore.tick(s, 1);
  const m = V.monster(s);
  assert.ok(m.maxHp > 1e100 && m.maxHp < 1e300, 'depth-2000 health is a real number: ' + m.maxHp);
  assert.ok(V.rates(s).goldPerKill > 1e50 && V.rates(s).goldPerKill < 1e300);
  assert.ok(/e\d+$/.test(DCCore.format(m.maxHp)));
});

test('offline / catch-up at every stage of a run is fast (<50ms) and finite', () => {
  const s = DCCore.create(ROSTERS, { seed: 21 }), bot = makeBot(s, { stall: 600 });
  let worst = 0;
  for (let t = 1; t <= 5400; t++) {
    DCCore.tick(s, 1); DCCore.drainEvents(s);
    if (t % 10 === 0) bot.act();
    if (t % 300 === 0) {
      const c = DCCore.load(ROSTERS, DCCore.save(s));
      worst = Math.max(worst, ms(() => DCCore.applyOffline(c, 1e9)));
      assertFinite(c, 'offline copy at t=' + t);
      assert.ok(c.maxDepth >= s.maxDepth && c.stats.gold >= s.stats.gold);
    }
  }
  assert.ok(worst < 50, 'worst offline call ' + worst.toFixed(1) + 'ms');
});

test('stats view: depth / level are plain integers and "fastest ascension" is a dash until there is one (QA regression)', () => {
  const s = DCCore.create(ROSTERS, { seed: 3 });
  const txt = (id) => V.stats(s).find((r) => r.id === id).text;
  assert.strictEqual(txt('fastest'), '\u2014');
  s.stats.bestDepth = 2000; s.stats.bestLevel = 6000; s.stats.fastest = 754;
  assert.strictEqual(txt('bestDepth'), '2000');
  assert.strictEqual(txt('bestLevel'), '6000');
  assert.strictEqual(txt('fastest'), DCCore.formatTime(754));
  assert.strictEqual(txt('kills'), '0');
});

// ------------------------------------------------------------ the Workshop
const BAL = DCCore.DEFS.balance;
function fill(s, n) { for (const k of ['ore', 'fish', 'logs', 'herbs']) s.mats[k] = n; s.shards = n; }
const noParty = (s) => { for (const k of Object.keys(s.party)) s.party[k] = 0; };

test('materials: the active trade produces its material; live, catch-up and offline agree', () => {
  const mk = () => { const s = DCCore.create(ROSTERS, { seed: 4 }); A.toggleAuto(s, 'descend', false); A.setTrade(s, 'foraging'); return s; };
  const a = mk(), b = mk(), c = mk();
  const rate = V.trades(a).rows.find(r => r.id === 'foraging').matPerMin;
  assert.ok(Math.abs(rate - 0.8) < 1e-9, 'level 1: 0.8 herbs a minute');
  assert.strictEqual(V.workshop(a).mats.find(m => m.id === 'herbs').perMin, rate);
  for (let i = 0; i < 1800; i++) DCCore.tick(a, 1);
  DCCore.tick(b, 1800);
  const sum = DCCore.applyOffline(c, 1800);
  assert.ok(a.mats.herbs > 24, 'about half an hour of foraging: ' + a.mats.herbs);
  assert.ok(Math.abs(a.mats.herbs - b.mats.herbs) < 0.01 * a.mats.herbs, 'live ' + a.mats.herbs + ' vs catch-up ' + b.mats.herbs);
  assert.ok(Math.abs(a.mats.herbs - c.mats.herbs) < 0.01 * a.mats.herbs, 'live ' + a.mats.herbs + ' vs offline ' + c.mats.herbs);
  assert.ok(Math.abs(sum.mats.herbs - c.mats.herbs) < 1e-6, 'the offline summary lists the materials');
  assert.strictEqual(a.mats.ore + a.mats.fish + a.mats.logs, 0, 'only the active trade produces');
  // a first craft inside ten minutes for a fresh player on the default trade (Mining -> a Chipped gem)
  const f = DCCore.create(ROSTERS, { seed: 4 });
  let at = 0;
  for (let t = 1; t <= 900 && !at; t++) { DCCore.tick(f, 1); if (A.craft(f, 'ruby1')) at = t; }
  assert.ok(at > 0 && at <= 600, 'first craft at ' + at + 's');
  // elites and bosses drop the region's material
  const g = DCCore.create(ROSTERS, { seed: 5 });
  g.gold = 1e12; A.buyTraining(g, 'might', 200); A.buyTraining(g, 'vitality', 200); A.setTrade(g, 'fishing');
  for (let i = 0; i < 1200; i++) DCCore.tick(g, 1);
  assert.ok(g.stats.bosses > 0 && g.mats.ore >= 3, 'dungeon bosses and elites drop ore: ' + g.mats.ore);
});

test('recipes: every cost is taken and every product arrives', () => {
  const W0 = V.workshop(DCCore.create(ROSTERS, { seed: 1 }));
  assert.strictEqual(W0.recipes.length, DCCore.DEFS.recipes.length);
  assert.ok(W0.recipes.every(r => !r.affordable && r.max === 0 && r.cost.length > 0 && r.desc));
  for (const r of DCCore.DEFS.recipes) {
    const s = DCCore.create(ROSTERS, { seed: 1 });
    assert.strictEqual(A.craft(s, r.id), false, 'nothing to craft with: ' + r.id);
    fill(s, 100);
    if (r.cost.gem) { const g = r.cost.gem; s.gems[g.slice(0, -1)][Number(g.slice(-1)) - 1] = 10; }
    const before = JSON.parse(JSON.stringify({ mats: s.mats, gems: s.gems, shards: s.shards }));
    const row = V.workshop(s).recipes.find(x => x.id === r.id);
    assert.ok(row.affordable && row.max >= 1, r.id);
    assert.strictEqual(A.craft(s, r.id, 2), true, r.id);
    for (const k of ['ore', 'fish', 'logs', 'herbs']) assert.ok(Math.abs(before.mats[k] - s.mats[k] - 2 * (r.cost[k] || 0)) < 1e-9, r.id + ' ' + k);
    assert.strictEqual(before.shards - s.shards, 2 * (r.cost.shards || 0), r.id + ' shards');
    if (r.cost.gem) { const g = r.cost.gem; assert.strictEqual(s.gems[g.slice(0, -1)][Number(g.slice(-1)) - 1], 10 - 2 * r.cost.gemN); }
    if (r.group === 'potion') assert.strictEqual(s.potions[r.id], 2);
    else if (r.group === 'gem') assert.strictEqual(s.gems[r.id.slice(0, -1)][Number(r.id.slice(-1)) - 1], 2);
    else assert.strictEqual(s.reagents[r.id], 2);
    assert.strictEqual(s.stats.crafted, 2);
    // max: as many as the stock allows, never more
    assert.ok(V.bulk(s, 'craft', r.id, 'max').count >= 1);
    assert.strictEqual(A.craft(s, r.id, 'max'), true);
    assert.strictEqual(V.bulk(s, 'craft', r.id, 'max').count, 0); assert.strictEqual(A.craft(s, r.id), false);
    assertFinite(s, 'state after crafting ' + r.id);
  }
  const s = DCCore.create(ROSTERS, { seed: 1 }); fill(s, 1000);
  for (const bad of [0, -1, 'x', NaN, 1.5e9]) assert.strictEqual(A.craft(s, 'might', bad), false, 'count ' + bad);
  assert.strictEqual(A.craft(s, 'nope'), false);
});

test('potions: effects, timers, one of a kind, auto-drink (also across a fast-forward)', () => {
  const s = DCCore.create(ROSTERS, { seed: 2 });
  A.toggleAuto(s, 'descend', false);
  fill(s, 1000);
  for (const p of DCCore.DEFS.potions) A.craft(s, p.id, 3);
  const h0 = V.hero(s), r0 = h0.resist;
  assert.strictEqual(A.drink(s, 'nope'), false);
  for (const p of DCCore.DEFS.potions) assert.strictEqual(A.drink(s, p.id), true, p.id);
  assert.strictEqual(A.drink(s, 'might'), false, 'one of each kind at a time');
  const h1 = V.hero(s);
  assert.ok(Math.abs(s.buffs.might.p - 0.1) < 1e-9, 'Foraging 1: base strength');
  assert.ok(Math.abs(h1.allDamageMult / h0.allDamageMult - 1.1) < 1e-9, 'Might');
  assert.ok(h1.maxHp / h0.maxHp > 1.115 && h1.regenPerSec / h1.maxHp > h0.regenPerSec / h0.maxHp, 'Vigour');
  assert.ok(Math.abs(h1.goldMult / h0.goldMult - 1.3) < 1e-9 && Math.abs(h1.xpMult / h0.xpMult - 1.3) < 1e-9, 'Fortune, Insight');
  for (const k of ['poison', 'cold', 'heat', 'shadow']) assert.ok(Math.abs(h1.resist[k] - r0[k] - 0.4) < 1e-9, 'tonic ' + k);
  assert.strictEqual(V.buffs(s).length, 8); assert.ok(V.buffs(s).every(b => b.timeLeft === 600 && b.effectText));
  assert.strictEqual(s.stats.potions, 8);
  for (let i = 0; i < 599; i++) DCCore.tick(s, 1);
  assert.strictEqual(V.buffs(s).length, 8);
  DCCore.drainEvents(s); DCCore.tick(s, 2);
  assert.strictEqual(V.buffs(s).length, 0, 'ten minutes of game time');
  assert.ok(DCCore.drainEvents(s).some(e => e.t === 'buffEnd' && e.id === 'might'));
  assert.ok(s.buffs.might.t === 0 && s.buffs.might.p === 0);
  const dNow = V.hero(s).allDamageMult; s.buffs.might = { t: 5, p: 0.2 }; DCCore.tick(s, 0.01);
  assert.ok(Math.abs(V.hero(s).allDamageMult / dNow - 1.2) < 1e-9, 'the buff is all that changed');
  DCCore.tick(s, 6); assert.ok(Math.abs(V.hero(s).allDamageMult / dNow - 1) < 1e-3);
  // strength grows with Foraging
  s.trades.xp.foraging = 1e9; A.drink(s, 'might');
  assert.ok(Math.abs(s.buffs.might.p - 0.1 * (1 + 0.01 * 98)) < 1e-9);
  // auto-drink: live
  const a = DCCore.create(ROSTERS, { seed: 2 }); A.toggleAuto(a, 'descend', false); a.potions.might = 3;
  assert.strictEqual(A.setAutoDrink(a, 'might', true), true); assert.strictEqual(A.setAutoDrink(a, 'nope', true), false);
  DCCore.tick(a, 0.5);
  assert.ok(a.buffs.might.t > 0 && a.potions.might === 2, 'auto-drink starts one at once');
  for (let i = 0; i < 1500; i++) DCCore.tick(a, 1);
  assert.strictEqual(a.potions.might, 0); assert.ok(a.buffs.might.t > 0 && a.buffs.might.t < 600);
  for (let i = 0; i < 400; i++) DCCore.tick(a, 1);
  assert.strictEqual(a.buffs.might.t, 0, 'runs out with the stock');
  // auto-drink across a fast-forward (catch-up and offline)
  for (const how of ['tick', 'offline']) {
    const b = DCCore.create(ROSTERS, { seed: 2 }); A.toggleAuto(b, 'descend', false); b.potions.vigour = 3; A.setAutoDrink(b, 'vigour', true);
    DCCore.tick(b, 0.5);
    if (how === 'tick') DCCore.tick(b, 1500); else { const sum = DCCore.applyOffline(b, 1500); assert.strictEqual(sum.potionsUsed.vigour, 2); }
    assert.strictEqual(b.potions.vigour, 0, how); assert.ok(Math.abs(b.buffs.vigour.t - (1800 - 1500.5)) < 1e-6, how + ' ' + b.buffs.vigour.t);
    DCCore.tick(b, 1000);
    assert.strictEqual(b.buffs.vigour.t, 0, how);
  }
});

test('sockets and gems: counts by quality, socket / unsocket, compare, salvage and Ascend return them', () => {
  const s = DCCore.create(ROSTERS, { seed: 3 });
  assert.deepStrictEqual(DCCore.DEFS.sockets, [0, 1, 1, 2, 2]);
  const w = giveItem(s, 'weapon', 3, 10), n = giveItem(s, 'head', 0, 10), u = giveItem(s, 'chest', 4, 10);
  s.gems.ruby = [5, 1, 1]; s.gems.diamond = [2, 0, 0];
  assert.strictEqual(A.socket(s, n.id, 'ruby1'), false, 'Normal items have no socket');
  assert.strictEqual(A.socket(s, w.id, 'nope'), false); assert.strictEqual(A.socket(s, 999, 'ruby1'), false);
  assert.strictEqual(A.equip(s, w.id), true);
  const dmg0 = V.hero(s).allDamageMult;
  assert.strictEqual(A.socket(s, w.id, 'ruby3'), true);
  assert.ok(Math.abs(V.hero(s).allDamageMult / dmg0 - 1.075) < 1e-9, 'a Brilliant Ruby multiplies all damage');
  assert.strictEqual(A.socket(s, w.id, 'ruby1'), true);
  assert.strictEqual(A.socket(s, w.id, 'ruby1'), false, 'two sockets on a Set item');
  assert.deepStrictEqual(s.gems.ruby, [4, 1, 0]);
  const iv = V.gear(s).find(g => g.slot === 'weapon').item;
  assert.strictEqual(iv.sockets, 2); assert.strictEqual(iv.gems.length, 2);
  assert.ok(/Brilliant Ruby/.test(iv.gems[0].name) && /\+7\.5% all damage/.test(iv.gems[0].text), iv.gems[0].text);
  // a pack item's gems count in its compare
  const cmp0 = V.inventory(s).items.find(i => i.id === u.id).compare.dHp;
  assert.strictEqual(A.socket(s, u.id, 'diamond1'), true); s.gems.emerald = [0, 0, 1]; assert.strictEqual(A.socket(s, u.id, 'emerald3'), true);
  assert.ok(V.inventory(s).items.find(i => i.id === u.id).compare.dHp > cmp0, 'an Emerald raises the compare');
  const r0 = V.hero(s).resist.heat;
  assert.strictEqual(A.equip(s, u.id), true);
  assert.ok(Math.abs(V.hero(s).resist.heat - r0 - 0.06) < 1e-9, 'Diamond: every resistance');
  // unsocket costs shards
  s.shards = 3;
  assert.strictEqual(A.unsocket(s, w.id, 0), false, 'a Brilliant costs 12 shards');
  assert.strictEqual(A.unsocket(s, w.id, 1), true); assert.strictEqual(s.shards, 1); assert.deepStrictEqual(s.gems.ruby, [5, 1, 0]);
  assert.strictEqual(A.unsocket(s, w.id, 5), false); assert.strictEqual(A.unsocket(s, w.id, -1), false);
  // equipping over a socketed item carries its gems into the new one's free sockets
  const w2 = giveItem(s, 'weapon', 4, 12);
  assert.strictEqual(A.equip(s, w2.id), true);
  assert.deepStrictEqual(s.gear.weapon.g, ['ruby3']); assert.deepStrictEqual(s.inv.find(i => i.id === w.id).g, []);
  // salvage returns gems
  A.unequip(s, 'weapon');
  assert.strictEqual(A.salvage(s, w2.id), true); assert.deepStrictEqual(s.gems.ruby, [5, 1, 1]);
  // Ascend returns everything socketed, keeps materials / potions / gems
  A.equip(s, w.id); A.socket(s, w.id, 'ruby3'); const keepMats = { ore: 7, fish: 1, logs: 2, herbs: 3 }; s.mats = Object.assign({}, keepMats); s.potions.might = 4;
  s.maxDepth = 46; s.stats.bestDepth = 46;
  assert.strictEqual(A.ascend(s), true);
  assert.deepStrictEqual(s.gems.ruby, [5, 1, 1]); assert.deepStrictEqual(s.gems.diamond, [2, 0, 0]); assert.deepStrictEqual(s.gems.emerald, [0, 0, 1]);
  assert.deepStrictEqual(s.mats, keepMats); assert.strictEqual(s.potions.might, 4);
  assertFinite(s, 'state');
});

test('reagents: Chisel rerolls one affix, Socket Punch adds one socket', () => {
  const s = DCCore.create(ROSTERS, { seed: 6 });
  const it = { id: s.nextId++, s: 'ring', n: 'Test Ring', q: 2, il: 20, up: 0, a: [['dmg', 0.8], ['gold', 0.6]], g: [], x: 0 };
  s.inv.push(it);
  assert.strictEqual(A.chisel(s, it.id, 0), false, 'no chisel'); assert.strictEqual(A.punch(s, it.id), false, 'no punch');
  s.reagents.chisel = 200; s.reagents.punch = 2;
  assert.strictEqual(A.chisel(s, it.id, 2), false, 'no third affix'); assert.strictEqual(A.chisel(s, 999, 0), false);
  const seen = new Set();
  for (let i = 0; i < 150; i++) {
    assert.strictEqual(A.chisel(s, it.id, 0), true);
    assert.strictEqual(it.a[1][0], 'gold', 'the other affix stays'); assert.strictEqual(it.a[1][1], 0.6);
    assert.notStrictEqual(it.a[0][0], 'gold', 'never a duplicate'); assert.ok(it.a[0][1] >= 0.5 && it.a[0][1] <= 1);
    seen.add(it.a[0][0]);
  }
  assert.strictEqual(s.reagents.chisel, 50);
  assert.ok(seen.size >= 6 && ![...seen].some(k => /^res/.test(k)), 'item level 20: no resistances, got ' + [...seen]);
  // resistances roll from the depth their hazard first appears
  const hi = { id: s.nextId++, s: 'ring', n: 'Deep Ring', q: 1, il: 150, up: 0, a: [['dmg', 0.8]], g: [], x: 0 }; s.inv.push(hi);
  const deep = new Set(); for (let i = 0; i < 50; i++) { A.chisel(s, hi.id, 0); deep.add(hi.a[0][0]); }
  for (const k of ['resPoison', 'resHeat', 'resCold', 'resShadow']) assert.ok(deep.has(k), 'il 150 rolls ' + k);
  const mid = { id: s.nextId++, s: 'ring', n: 'Mid Ring', q: 1, il: 70, up: 0, a: [['dmg', 0.8]], g: [], x: 0 }; s.inv.push(mid);
  const m2 = new Set(); s.reagents.chisel = 60; for (let i = 0; i < 60; i++) { A.chisel(s, mid.id, 0); m2.add(mid.a[0][0]); }
  assert.ok(m2.has('resPoison') && m2.has('resHeat') && !m2.has('resCold') && !m2.has('resShadow'), 'il 70: poison and heat only, got ' + [...m2]);
  // punch
  assert.strictEqual(V.inventory(s).items.find(i => i.id === it.id).sockets, 1);
  assert.strictEqual(A.punch(s, it.id), true);
  assert.strictEqual(V.inventory(s).items.find(i => i.id === it.id).sockets, 2);
  assert.strictEqual(A.punch(s, it.id), false, 'one punch per item');
  const nm = { id: s.nextId++, s: 'head', n: 'Cap', q: 0, il: 5, up: 0, a: [], g: [], x: 0 }; s.inv.push(nm);
  assert.strictEqual(A.chisel(s, nm.id, 0), false, 'a Normal item has no affix to chisel');
  assert.strictEqual(A.punch(s, nm.id), true); s.gems.topaz = [1, 0, 0];
  assert.strictEqual(A.socket(s, nm.id, 'topaz1'), true, 'a punched Normal item takes a gem');
  assertFinite(s, 'state');
});

// ------------------------------------------------------------ elites
function strongAt(seed, depth, k) {
  const s = DCCore.create(ROSTERS, { seed });
  s.maxDepth = depth + 1; s.stats.bestDepth = depth + 1; A.setDepth(s, depth); A.toggleAuto(s, 'descend', false);
  k = k || 1; s.training.might = 400 * k; s.training.vitality = 400 * k; s.hero.lvl = 200 * k;
  for (const p of DCCore.DEFS.party) s.party[p.id] = 300 * k;
  s.hero.hp = V.hero(s).maxHp;
  return s;
}
test('elites: none before depth 6, ~10% rising to 20%, two modifiers past depth 200, rewards and stats', () => {
  const count = (depth, n) => {
    const s = strongAt(11, depth, depth > 200 ? 8 : 1); let sp = 0, el = 0, two = 0; const kills = [];
    for (let i = 0; i < 60000 && sp < n; i++) {
      DCCore.tick(s, 0.1);
      for (const e of DCCore.drainEvents(s)) {
        if (e.t === 'spawn' && !e.boss && !e.copy) { sp++; if (e.elite) { el++; if (e.elite.length === 2) two++; } }
        if (e.t === 'kill') kills.push(e);
      }
    }
    return { s, sp, el, two, kills };
  };
  const a = count(4, 300); assert.strictEqual(a.el, 0, 'no elites before depth 6');
  const b = count(30, 1500), fb = b.el / b.sp;
  assert.ok(b.sp >= 1500 && fb > 0.07 && fb < 0.14, 'about 10% at depth 30: ' + fb + ' of ' + b.sp);
  assert.strictEqual(b.two, 0);
  const c = count(250, 1500), fc = c.el / c.sp;
  assert.ok(c.sp >= 1500 && fc > 0.14 && fc < 0.26, 'about 20% deep down: ' + fc); assert.strictEqual(c.two, c.el, 'two modifiers each past depth 200');
  const ek = b.kills.find(e => e.elite && !e.copy), nk = b.kills.find(e => !e.elite && !e.copy && !e.boss);
  assert.ok(ek && nk && Math.abs(ek.gold / nk.gold - BAL.eliteGold) < 0.01 * BAL.eliteGold, 'elites pay 4x gold');
  assert.ok(b.s.stats.elites > 0 && b.s.stats.elites === b.kills.filter(e => e.elite).length);
  assert.ok(b.s.ach.elite_1 && b.s.ach.elite_100, 'elite achievements');
  assert.ok(V.stats(b.s).find(r => r.id === 'elites').value > 0);
});

// a sturdy hero (no party) facing a freshly spawned elite with `mods` at depth 17 (no abilities, no hazard)
function eliteBag(mods, depth) {
  const s = strongAt(13, depth || 17);
  noParty(s); s.training.might = 50; s.hero.lvl = 50; s.hero.hp = V.hero(s).maxHp;
  DCCore.tick(s, 0.5); // spawn
  const m = s.mon;
  m.el = mods.slice(); m.max = m.hp = 1e9; m.tl = 45; m.sh = m.shm = mods.indexOf('shielded') >= 0 ? 3e8 : 0;
  DCCore.drainEvents(s);
  return s;
}
function passive(s) { noParty(s); s.hero.atkT = -1e9; } // nobody hits the monster
function strikeHit(s) { // a Strike that lands -> its hit event
  for (let i = 0; i < 20; i++) { s.sCd = 0; A.strike(s); const h = DCCore.drainEvents(s).find(e => e.t === 'hit' && e.src === 'strike'); if (h) return h; }
  return null;
}
test('elite modifiers: shielded, regenerating, splitting, enraged, vampiric, armoured, and slipping away', () => {
  // shielded: the shield takes the blows first, Strike twice as hard
  let s = eliteBag(['shielded']);
  let ev = strikeHit(s), hv = V.hero(s);
  assert.ok(ev.shield > 0 && s.mon.hp === 1e9 && Math.abs(3e8 - s.mon.sh - ev.shield) < 1, 'the shield took it');
  assert.ok(Math.abs(ev.shield - 2 * hv.strikeDamage * (ev.crit ? hv.critMult : 1)) < 1e-6 * ev.shield, 'Strike: double against shields');
  assert.ok(V.monster(s).isElite && V.monster(s).shield > 0 && V.monster(s).shieldMax === 3e8);
  s.mon.sh = 1; strikeHit(s);
  assert.ok(s.mon.sh === 0 && s.mon.hp < 1e9, 'a broken shield lets the rest through');
  // regenerating: heals 2.5%/s
  s = eliteBag(['regenerating']); passive(s);
  s.mon.hp = 5e8; s.mon.atkT = -1e9; DCCore.tick(s, 1);
  assert.ok(Math.abs(s.mon.hp - 5e8 - 0.025 * 1e9) < 1e3, 'regenerating: ' + (s.mon.hp - 5e8));
  // vampiric: every landed blow heals 5%
  s = eliteBag(['vampiric']); passive(s);
  s.mon.hp = 5e8; s.mon.atkT = 1.49; DCCore.tick(s, 0.05);
  assert.ok(Math.abs(s.mon.hp - 5.5e8) < 1, 'vampiric: ' + s.mon.hp);
  // enraged: below half health it hits 50% harder and swings 50% faster
  const swing = (hp) => {
    const t = eliteBag(['enraged']); passive(t); t.mon.hp = hp; let n = 0, dmg = 0;
    for (let i = 0; i < 300; i++) { DCCore.tick(t, 0.1); t.hero.hp = V.hero(t).maxHp; for (const e of DCCore.drainEvents(t)) if (e.t === 'heroHurt') { n++; dmg = e.dmg; } }
    return { n, dmg, enr: V.monster(t).enraged };
  };
  const calm = swing(9e8), mad = swing(4e8);
  assert.ok(!calm.enr && mad.enr);
  assert.ok(Math.abs(mad.dmg / calm.dmg - 1.5) < 1e-6, 'enraged damage x1.5');
  assert.ok(mad.n >= calm.n * 1.4, 'enraged speed: ' + calm.n + ' -> ' + mad.n);
  // armoured: every hit loses 0.6% of its health, a fifth always gets through
  s = eliteBag(['armoured']); ev = strikeHit(s); hv = V.hero(s);
  const raw = hv.strikeDamage * (ev.crit ? hv.critMult : 1);
  assert.ok(Math.abs(ev.dmg - Math.max(raw * 0.2, raw - 0.006 * 1e9)) < 1e-6 * raw, 'armour: ' + raw + ' -> ' + ev.dmg);
  s.mon.max = 1e3; ev = strikeHit(s); const raw2 = hv.strikeDamage * (ev.crit ? hv.critMult : 1);
  assert.ok(raw2 > 100 && Math.abs(ev.dmg - (raw2 - 6)) < 1e-6 * raw2, 'a big blow barely notices');
  // splitting: two lesser copies follow (35% health each), paid a quarter, not counted toward the quota
  s = eliteBag(['splitting']); s.mon.max = s.mon.hp = 1000; const kills0 = s.kills;
  ev = []; for (let i = 0; i < 200 && ev.filter(e => e.t === 'kill').length < 3; i++) { DCCore.tick(s, 0.1); ev = ev.concat(DCCore.drainEvents(s)); }
  const ks = ev.filter(e => e.t === 'kill'), sp = ev.filter(e => e.t === 'spawn');
  assert.ok(ev.some(e => e.t === 'split' && e.n === 2));
  assert.ok(ks[0].elite && ks[1].copy && ks[2].copy, 'elite, copy, copy');
  assert.ok(sp[0].copy && sp[1].copy && /^lesser /.test(sp[0].nm));
  assert.ok(Math.abs(ks[1].gold / ks[0].gold - BAL.splitReward / BAL.eliteGold) < 0.02);
  assert.strictEqual(s.kills, kills0 + 1, 'copies do not count toward the quota');
  // an elite not slain in 45 s slips away
  s = eliteBag(['regenerating']); passive(s); s.training.vitality = 5000;
  for (let i = 0; i < 460; i++) { DCCore.tick(s, 0.1); s.hero.hp = V.hero(s).maxHp; }
  assert.ok(DCCore.drainEvents(s).some(e => e.t === 'flee')); assert.strictEqual(s.kills, 0);
  // view: plate data
  s = eliteBag(['shielded', 'enraged'], 250);
  const mv = V.monster(s);
  assert.deepStrictEqual(mv.elite.map(e => e.id), ['shielded', 'enraged']); assert.ok(mv.elite.every(e => e.name && e.desc));
  assert.ok(mv.name.startsWith('Shielded Enraged ')); assert.ok(mv.fleeIn > 0 && mv.isElite);
  assertFinite(mv, 'monster view');
});

// ------------------------------------------------------------ hazards
test('hazards: one per region (not the Dungeon), stronger each cycle, scaled down by resistance', () => {
  const at = (d, res, setup) => {
    const s = DCCore.create(ROSTERS, { seed: 1 });
    s.training.might = 50; s.training.vitality = 50; s.training.swiftness = 10; s.training.precision = 20;
    for (const p of DCCore.DEFS.party.slice(0, 4)) s.party[p.id] = 20;
    s.gear.chest = { id: s.nextId++, s: 'chest', n: 'Plate', q: 0, il: 60, up: 0, a: [], g: [], x: 0 };
    if (setup) setup(s);
    s.maxDepth = d + 1; A.setDepth(s, d);
    if (res) for (const p of DCCore.DEFS.potions) if (p.res) s.buffs[p.id] = { t: 600, p: 1 };
    return { h: V.hero(s), z: V.hazard(s), s };
  };
  const ids = DCCore.DEFS.biomes.map((b, i) => (V.hazard(DCCore.create(ROSTERS), i * 20 + 1) || { id: null }).id);
  assert.deepStrictEqual(ids, [null, 'savage', 'miasma', 'scorching', 'cold', 'crushing', 'drilled', 'curse', 'furnace', 'undying']);
  for (const d of [41, 61, 81, 101, 141, 161, 181]) {
    const off = at(d), on = at(d, true);
    assert.ok(off.z.effect > 0 && off.z.resistance === 0 && off.z.effectText && off.z.counter && off.z.resName, 'hazard at ' + d);
    assert.strictEqual(on.z.resistance, 1); assert.strictEqual(on.z.effect, 0, 'full resistance: no effect at ' + d);
  }
  const sc = at(61), scR = at(61, true);
  assert.ok(Math.abs(sc.h.attackSpeed / scR.h.attackSpeed - 0.8) < 1e-9 && Math.abs(sc.h.partyDps / scR.h.partyDps - 0.8) < 1e-9, 'Scorching: -20% attack speed');
  const co = at(81), coR = at(81, true);
  assert.ok(Math.abs(co.h.attackSpeed / coR.h.attackSpeed - 0.88) < 1e-9 && Math.abs(co.h.regenPerSec / coR.h.regenPerSec - 0.52) < 1e-9, 'Bitter Cold');
  const cr = at(101), crR = at(101, true);
  assert.ok(Math.abs(cr.h.armor / crR.h.armor - 0.5) < 1e-9, 'Crushing Deep: armour halved');
  const cu = at(141), cuR = at(141, true);
  assert.ok(Math.abs(cu.h.critChance / cuR.h.critChance - 0.5) < 1e-9 && Math.abs(cu.h.goldMult / cuR.h.goldMult - 0.75) < 1e-9, 'Curse');
  const fu = at(161), fuR = at(161, true);
  assert.ok(Math.abs((1 - fu.h.damageReduction) / (1 - fuR.h.damageReduction) - 1.3) < 1e-9, 'Furnace Heat: +30% damage taken');
  const dr = at(121), drR = at(121, true), dun = at(19);
  assert.ok(Math.abs(dr.h.partyDps / dun.h.partyDps - 0.7) < 1e-9 && dr.h.damage === dun.h.damage, 'Drilled Ranks: the party -30%, the hero untouched');
  assert.strictEqual(dr.z.res, null); assert.strictEqual(drR.z.effect, dr.z.effect, 'Drilled Ranks cannot be resisted');
  assert.strictEqual(at(21, true).z.effect, at(21).z.effect, 'Savage cannot be resisted');
  // half resistance: half the effect; the next cycle: x1.5
  const half = at(61, false, (s) => { s.buffs.cooling = { t: 600, p: 0.5 }; });
  assert.ok(Math.abs(half.z.effect - 0.1) < 1e-9);
  const deep = at(261); assert.ok(Math.abs(deep.z.effect - 0.3) < 1e-9 && deep.z.cycle === 1, 'cycle II: x1.5');
  // live effects: Miasma drains health, Undying heals monsters, Savage speeds their swings
  const m = at(41).s; passive(m);
  DCCore.tick(m, 1); m.hero.hp = V.hero(m).maxHp * 0.5; const hp0 = m.hero.hp; m.mon.atkT = -1e9; DCCore.tick(m, 1);
  const net = (m.hero.hp - hp0) / V.hero(m).maxHp;
  assert.ok(Math.abs(net - (V.hero(m).regenPerSec / V.hero(m).maxHp - 0.008)) < 1e-6, 'Miasma: -0.8%/s, ' + net);
  const u = at(181).s; passive(u); DCCore.tick(u, 0.5);
  u.mon.hp = u.mon.max / 2; const mh = u.mon.hp; DCCore.tick(u, 1);
  assert.ok(u.mon.hp > mh * 1.02, 'Undying heals monsters');
  const sw = (d) => { const t = at(d).s; passive(t); t.training.vitality = 5000; let n = 0;
    for (let i = 0; i < 300; i++) { DCCore.tick(t, 0.1); t.hero.hp = V.hero(t).maxHp; for (const e of DCCore.drainEvents(t)) if (e.t === 'heroHurt') n++; } return n; };
  assert.ok(sw(21) >= sw(17) * 1.2, 'Savage: faster swings');
  // the depth bar's data
  const pv = V.progress(at(41).s); assert.strictEqual(pv.hazard.name, 'Miasma'); assert.strictEqual(pv.hazard.res, 'poison');
  assert.strictEqual(V.progress(at(15).s).hazard, null);
});

// ------------------------------------------------------------ saves v1 -> v2, live vs fast-forward with the new systems
test('a v1 save loads with the new systems defaulted, and v2 round-trips them', () => {
  const v1 = JSON.parse(MID);
  for (const k of ['mats', 'potions', 'buffs', 'autoDrink', 'gems', 'reagents']) delete v1[k];
  for (const it of v1.inv.concat(Object.values(v1.gear).filter(Boolean))) { delete it.g; delete it.x; }
  for (const k of ['el', 'sh', 'shm', 'lc', 'cp', 'cph']) delete v1.mon[k];
  delete v1.stats.elites; delete v1.stats.crafted; delete v1.stats.potions;
  v1.v = 1;
  const s = DCCore.load(ROSTERS, JSON.stringify(v1));
  assert.strictEqual(s.loadError, null); assert.strictEqual(s.v, DCCore.VERSION);
  assert.deepStrictEqual(s.mats, { ore: 0, fish: 0, logs: 0, herbs: 0 });
  assert.ok(Object.values(s.potions).every(v => v === 0) && Object.values(s.buffs).every(b => b.t === 0) && Object.values(s.autoDrink).every(v => v === false));
  assert.ok(Object.values(s.gems).every(g => g.join() === '0,0,0') && s.reagents.chisel === 0 && s.reagents.punch === 0);
  assert.ok(s.inv.concat(Object.values(s.gear).filter(Boolean)).every(it => Array.isArray(it.g) && it.g.length === 0 && it.x === 0));
  assert.strictEqual(s.stats.elites, 0); assert.strictEqual(s.gold, v1.gold); assert.strictEqual(s.maxDepth, v1.maxDepth);
  assertFinite(s, 'state'); assertFinite(allViews(s), 'views', true);
  // the new state survives a round trip
  fill(s, 50); A.craft(s, 'might', 2); A.drink(s, 'might'); A.setAutoDrink(s, 'might', true); A.craft(s, 'ruby1', 3); A.craft(s, 'chisel');
  const slot = Object.keys(s.gear).find(k => s.gear[k] && s.gear[k].q >= 1);
  if (slot) assert.strictEqual(A.socket(s, s.gear[slot].id, 'ruby1'), true);
  const txt = DCCore.save(s), r = DCCore.load(ROSTERS, txt);
  assert.strictEqual(DCCore.save(r), txt);
  assert.deepStrictEqual(r.buffs.might, s.buffs.might); assert.strictEqual(r.autoDrink.might, true); assert.strictEqual(r.reagents.chisel, 1);
  if (slot) assert.deepStrictEqual(r.gear[slot].g, ['ruby1']);
  // hostile new fields
  const bad = JSON.parse(txt);
  bad.mats = { ore: -5, fish: 'x', logs: 1e999 }; bad.potions = { might: -2, vigour: 1.5 }; bad.buffs = { might: { t: 1e9, p: NaN }, fortune: 'x' };
  bad.gems = { ruby: [1, -1, 'x'], topaz: 'no' }; bad.reagents = { chisel: 1e999 }; bad.autoDrink = { might: 'yes' };
  bad.inv = [{ s: 'ring', q: 0, il: 5, a: [], g: ['ruby1', 'nope'], x: 7 }, { s: 'ring', q: 4, il: 5, a: [], g: ['ruby1', 'ruby9', 'emerald3', 'topaz2', 'topaz1'], x: 1 }];
  bad.mon = { hp: 5, max: 10, el: ['shielded', 'bogus', 'shielded'], sh: 99, shm: 3, cp: 9 };
  const h = DCCore.load(ROSTERS, bad);
  assert.strictEqual(h.loadError, null);
  assert.deepStrictEqual(h.mats, { ore: 0, fish: 0, logs: 0, herbs: 0 }); assert.strictEqual(h.potions.vigour, 1); assert.strictEqual(h.buffs.might.t, 600);
  assert.deepStrictEqual(h.gems.ruby, [1, 0, 0]); assert.strictEqual(h.autoDrink.might, false);
  assert.deepStrictEqual(h.inv[0].g, [], 'a Normal item has no socket'); assert.strictEqual(h.inv[0].x, 0);
  assert.deepStrictEqual(h.inv[1].g, ['ruby1', 'emerald3', 'topaz2'], 'Unique + punch: three sockets');
  assert.deepStrictEqual(h.mon.el, ['shielded']); assert.strictEqual(h.mon.sh, 3); assert.strictEqual(h.mon.cp, 2);
  DCCore.tick(h, 5); assertFinite(h, 'state'); assertFinite(allViews(h), 'views', true);
});

test('live play and the analytic fast-forward agree with hazards and elites on', () => {
  const src = played(4200, 8); // a bot game down in the hazard regions, elites about
  assert.ok(src.maxDepth > 25 && V.hazard(src, src.maxDepth) && V.rates(src).killTime > 0, 'fixture deep enough: ' + src.maxDepth);
  const snap = DCCore.save(src);
  const a = DCCore.load(ROSTERS, snap), b = DCCore.load(ROSTERS, snap), g0 = a.stats.gold, e0 = a.stats.elites;
  for (let i = 0; i < 1800; i++) DCCore.tick(a, 1);
  DCCore.tick(b, 1800);
  const ra = a.stats.gold - g0, rb = b.stats.gold - g0;
  assert.ok(rb > ra / 10 && rb < ra * 10, 'real ' + ra + ' vs fast ' + rb);
  assert.ok(Math.abs(a.maxDepth - b.maxDepth) <= 10, 'depth ' + a.maxDepth + ' vs ' + b.maxDepth);
  const ea = a.stats.elites - e0, eb = b.stats.elites - e0;
  assert.ok(ea > 0 && eb > ea / 4 && eb < ea * 4, 'elites ' + ea + ' vs ' + eb + ' at depth ' + src.depth);
});

test('no NaN/Infinity: a crafting bot for 2h, and the Workshop at depth 2000', () => {
  const s = played(7200, 5, true);
  assert.ok(s.stats.potions > 5 && s.stats.crafted > 10, 'the bot crafted: ' + s.stats.crafted + ', drank ' + s.stats.potions);
  assertFinite(s, 'state'); assertFinite(allViews(s), 'views', true);
  const o = DCCore.load(ROSTERS, DCCore.save(s)); assert.strictEqual(DCCore.save(o), DCCore.save(s));
  const d = DCCore.create(ROSTERS, { seed: 1 }); d.maxDepth = 2000; A.setDepth(d, 2000); fill(d, 1e9);
  for (const r of DCCore.DEFS.recipes) A.craft(d, r.id, 'max');
  for (const p of DCCore.DEFS.potions) A.drink(d, p.id);
  DCCore.tick(d, 10); DCCore.tick(d, 5000); DCCore.applyOffline(d, 1e6);
  assertFinite(d, 'state'); assertFinite(allViews(d), 'views', true);
});

// ------------------------------------------------------------ v3: companion skills, talents, formation (stage A1)
const PIDS = DCCore.DEFS.party.map(p => p.id);
const NEW_FIELDS = ['cd', 'aura', 'ext', 'ward', 'wardBlk', 'bash', 'carry', 'saveT', 'tal', 'form'];
function withBal(k, v, fn) { const old = BAL[k]; BAL[k] = v; try { return fn(); } finally { BAL[k] = old; } }
function frontOf(s) { return V.formation(s).front; }

test('skills: a fresh state has idle timers, the default 4/4 formation, and well-formed DEFS', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  assert.deepStrictEqual(s.cd, [0, 0, 0, 0, 0, 0, 0, 0]);
  assert.ok(Object.values(s.aura).every(v => v === 0) && Object.keys(s.aura).length === 14);
  assert.ok(Object.values(s.ext).every(v => v === 0));
  assert.strictEqual(s.ward, 0); assert.strictEqual(s.wardBlk, 0); assert.strictEqual(s.bash, 0); assert.strictEqual(s.carry, 0);
  assert.deepStrictEqual(s.saveT, { last: 0, rise: 0 }); assert.strictEqual(s.mon.st, 0); assert.strictEqual(s.auto.talents, true);
  for (const id of PIDS) assert.deepStrictEqual(s.tal[id], [0, 0, 0, 0, 0]);
  assert.deepStrictEqual(frontOf(s), ['fighter', 'rogue', 'barbarian', 'paladin']);
  assert.deepStrictEqual(V.formation(s).back, ['cleric', 'ranger', 'wizard', 'warlock']);
  const D = DCCore.DEFS;
  assert.deepStrictEqual(D.skillOrder, ['cry', 'backstab', 'hallow', 'volley', 'fireball', 'rage', 'aegis', 'hex']);
  assert.deepStrictEqual(D.talentLevels, [10, 25, 50, 75, 100]);
  for (const [i, id] of D.skillOrder.entries()) {
    const k = D.skills[id];
    assert.ok(k.name && k.desc && k.fx && k.strike && k.hooks.length > 0 && k.cd > 0, id);
    assert.strictEqual(k.owner, PIDS[i]);
  }
  for (const id of PIDS) {
    const tiers = D.talents[id];
    assert.deepStrictEqual(tiers.map(t => t.length), [2, 2, 3, 2, 2], id);
    const keys = new Set();
    for (const t of tiers) {
      assert.strictEqual(t.filter(c => c.rec).length, 1); assert.ok(t[0].rec);
      for (const [j, c] of t.entries()) {
        assert.strictEqual(c.n, j + 1); assert.ok(c.name && c.desc && typeof c.changes === 'boolean' && c.mods && Object.keys(c.mods).length);
        assert.ok(!keys.has(c.key), 'unique key ' + c.key); keys.add(c.key);
      }
    }
    assert.ok(tiers[2].filter(c => c.changes).length === 2, id + ': two T50 choices change the ability');
    const P = D.formation.perks[id];
    assert.ok(P.front.name && P.front.desc && P.back.name && P.back.desc && D.formation.guard[id] > 0);
  }
  assert.strictEqual(D.formation.guardCap, 0.25);
  // the views: neutral, finite, the right shapes
  const h = V.hero(s);
  assert.strictEqual(h.guard, 0, 'nobody hired, no guard'); assert.strictEqual(h.ward, 0); assert.strictEqual(h.wardMax, 0);
  assert.deepStrictEqual(h.strikeBonus, { mult: 1, crit: false, why: [] }); assert.strictEqual(h.effDps, h.totalDps);
  assert.deepStrictEqual(V.auras(s), []);
  DCCore.tick(s, 0.6);
  const m = V.monster(s); assert.ok(m.alive); assert.deepStrictEqual(m.suppressed, []); assert.deepStrictEqual(m.marks, []);
  const rows = V.party(s);
  for (const r of rows) {
    const k = r.skill;
    assert.ok(k.name && k.text && k.cd > 0 && k.cdLeft === 0 && k.ready === false && k.active === false, r.id + ' unhired: not ready');
    assert.strictEqual(r.talents.length, 5); assert.strictEqual(r.talentPending, false);
    assert.ok(r.row === 'front' || r.row === 'back'); assert.ok(r.slot >= 0 && r.slot < 4); assert.strictEqual(r.guard, 0);
    assert.ok(/^(Front|Back): /.test(r.perkText));
  }
  s.gold = 1e9; A.hire(s, 'fighter');
  const f = V.party(s)[0];
  assert.ok(f.skill.ready && f.skill.cdLeft === 0 && f.skill.id === 'cry' && f.skill.fx === 'warcry' && f.guard === 0.10);
  assert.strictEqual(V.hero(s).guard, 0.10);
  assert.strictEqual(V.talents(s, 'nobody'), null);
  const tv = V.talents(s, 'rogue');
  assert.strictEqual(tv.tiers.length, 5); assert.deepStrictEqual(tv.tiers.map(t => t.choices.length), [2, 2, 3, 2, 2]);
  assert.ok(tv.tiers.every(t => !t.reached && t.free && t.cost === 0 && t.pick === 0));
  assert.strictEqual(V.settings(s).autoTalents, true);
  assertFinite(s, 'state'); assertFinite(allViews(s), 'views', true);
});

test('skills: new views are finite at depths 1, 200 and 2000, weak and godlike', () => {
  for (const depth of [1, 200, 2000]) for (const god of [false, true]) {
    const s = DCCore.create(ROSTERS, { seed: depth }); s.maxDepth = depth; if (depth > 1) A.setDepth(s, depth);
    if (god) { for (const id of PIDS) s.party[id] = 5000; s.training.vitality = 5000; s.hero.lvl = 2000; }
    else s.party.fighter = 3;
    DCCore.tick(s, 1);
    for (const v of [V.party(s), V.formation(s), V.auras(s), V.hero(s), V.monster(s), PIDS.map(id => V.talents(s, id))]) assertFinite(v, 'd' + depth + (god ? ' god' : ''));
    if (god) {
      const rows = V.party(s);
      assert.ok(rows.every(r => r.skill.cd >= 1 && r.talents.every(t => t.reached)));
      // all hired at Lv 5000: the unpicked tiers count as their auto picks (auto on), so Shieldbrothers lifts the cap
      assert.ok(Math.abs(V.hero(s).guard - 0.35) < 1e-12, 'guard ' + V.hero(s).guard);
    }
  }
});

test('skills: v2 saves (and MID) load with defaults; hostile v3 fields are clamped; round trips are stable', () => {
  const v2 = JSON.parse(MID);
  for (const k of NEW_FIELDS) delete v2[k];
  delete v2.auto.talents; delete v2.mon.st; v2.v = 2;
  const s = DCCore.load(ROSTERS, JSON.stringify(v2));
  assert.strictEqual(s.loadError, null); assert.strictEqual(s.v, DCCore.VERSION);
  assert.deepStrictEqual(s.cd, [0, 0, 0, 0, 0, 0, 0, 0]); assert.ok(Object.values(s.aura).every(v => v === 0));
  assert.strictEqual(s.auto.talents, true); assert.deepStrictEqual(frontOf(s), ['fighter', 'rogue', 'barbarian', 'paladin']);
  // reached tiers of the v2 party were auto-picked on load (the recommended choice, marked auto)
  for (const id of PIDS) {
    const lv = s.party[id];
    [10, 25, 50, 75, 100].forEach((L, t) => assert.strictEqual(s.tal[id][t], lv >= L ? 11 : 0, id + ' tier ' + t));
  }
  assert.ok(PIDS.some(id => s.party[id] >= 10), 'fixture has a companion past Lv 10');
  assert.strictEqual(DCCore.save(DCCore.load(ROSTERS, DCCore.save(s))), DCCore.save(s));
  assert.strictEqual(DCCore.save(DCCore.load(ROSTERS, MID)), MID);
  assertFinite(s, 'state'); assertFinite(allViews(s), 'views', true);
  // auto off in a v2-style save: nothing is picked, the tiers are pending
  const v2off = JSON.parse(JSON.stringify(v2)); v2off.auto.talents = false;
  const so = DCCore.load(ROSTERS, v2off);
  assert.ok(PIDS.every(id => so.tal[id].every(x => x === 0)));
  assert.ok(V.party(so).some(r => r.talentPending));
  // hostile values
  const bad = JSON.parse(MID);
  bad.cd = [5, -3, 'x', 1e9, NaN, null, 2.5]; bad.aura = { cry: 99, mark: -1, hex: 'x', bogus: 5, hallow: 3 }; bad.ext = { cry: 1e9, nope: 1 };
  bad.ward = 1e12; bad.wardBlk = 7; bad.bash = true; bad.carry = -4; bad.saveT = { last: 1e6, rise: -2 };
  bad.tal = { fighter: [1, 2, 3, 4, 5], rogue: [11, 13, 13, 12, 10], cleric: 'x', ranger: [0.5, -1, 3, 12, 99], bogus: [1, 1, 1, 1, 1] };
  bad.form = { fighter: 0, rogue: 0, cleric: 0, ranger: 0, wizard: 0, barbarian: 1, paladin: 1, warlock: 1 };
  bad.auto.talents = false; bad.pT = [-5, 0.5, 11, 'x']; bad.mon = { hp: 5, max: 10, st: 99 };
  const h = DCCore.load(ROSTERS, bad);
  assert.strictEqual(h.loadError, null);
  assert.deepStrictEqual(h.cd, [5, 0, 0, 120, 0, 0, 2.5, 0]);
  assert.strictEqual(h.aura.cry, 60); assert.strictEqual(h.aura.mark, 0); assert.strictEqual(h.aura.hex, 0); assert.strictEqual(h.aura.hallow, 3);
  assert.ok(!('bogus' in h.aura) && !('nope' in h.ext)); assert.strictEqual(h.ext.cry, 60);
  assert.strictEqual(h.ward, V.hero(h).maxHp); assert.strictEqual(h.wardBlk, 0); assert.strictEqual(h.bash, 0); assert.strictEqual(h.carry, 0);
  assert.deepStrictEqual(h.saveT, { last: 300, rise: 0 });
  assert.deepStrictEqual(h.tal.fighter, [1, 2, 3, 0, 0], 'a choice past the tier\'s count becomes 0');
  assert.deepStrictEqual(h.tal.rogue, [11, 0, 13, 12, 0]);
  assert.deepStrictEqual(h.tal.cleric, [0, 0, 0, 0, 0]); assert.deepStrictEqual(h.tal.ranger, [0, 0, 3, 12, 0]); assert.ok(!('bogus' in h.tal));
  assert.deepStrictEqual(frontOf(h), ['fighter', 'rogue', 'barbarian', 'paladin'], 'a 5/3 formation falls back to the default');
  assert.deepStrictEqual(h.pT.slice(0, 4), [-1, 0.5, 10, 0]); assert.strictEqual(h.mon.st, 5); assert.strictEqual(h.auto.talents, false);
  const ok = JSON.parse(MID); ok.form = { fighter: 1, rogue: 0, cleric: 0, ranger: 1, wizard: 1, barbarian: 0, paladin: 1, warlock: 0 };
  assert.deepStrictEqual(frontOf(DCCore.load(ROSTERS, ok)), ['rogue', 'cleric', 'barbarian', 'warlock'], 'a valid 4/4 formation is kept');
  const t1 = DCCore.save(h); assert.strictEqual(DCCore.save(DCCore.load(ROSTERS, t1)), t1);
  DCCore.tick(h, 5); assertFinite(h, 'state'); assertFinite(allViews(h), 'views', true);
});

test('skills: determinism with talents and formation in play', () => {
  const run = (seed) => {
    const s = DCCore.create(ROSTERS, { seed });
    for (let i = 0; i < 2500; i++) {
      DCCore.tick(s, 0.3 + (i % 5) * 0.1);
      if (i % 3 === 0) A.strike(s);
      if (i % 19 === 0) for (const id of PIDS) A.levelParty(s, id, 'max');
      if (i % 101 === 0) A.swapRow(s, 'fighter', 'cleric');
      if (i % 307 === 0) A.pickTalent(s, 'rogue', 0, 2);
      if (i % 50 === 0) DCCore.drainEvents(s);
    }
    return DCCore.save(s);
  };
  const a = run(11);
  assert.strictEqual(a, run(11)); assert.notStrictEqual(a, run(12));
  assert.ok(JSON.parse(a).stats.kills > 50);
});

test('skills: RNG parity - with BAL.skills = 0 a 600 s run equals the pre-skills core (ignoring the new fields)', () => {
  // the reference: core.js as committed before the skills system (3de2bda); skipped when git is not at hand
  let Old = null;
  try {
    const cp = require('child_process'), os = require('os'), fs = require('fs');
    const src = cp.execSync('git show 3de2bda:idle/core.js', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    const f = path.join(os.tmpdir(), 'dc-core-before-skills-' + process.pid + '.js');
    fs.writeFileSync(f, src);
    const g = globalThis.DCCore;
    try { Old = require(f); } finally { globalThis.DCCore = g; fs.unlinkSync(f); }
  } catch (e) { console.log('       (git reference not available - skipped)'); return; }
  const play = (M, seed) => {
    const s = M.create(ROSTERS, { seed }), parties = M.DEFS.party.map(p => p.id), tr = ['might', 'vitality', 'fortune', 'swiftness', 'precision'];
    for (let i = 0; s.stats.time < 600; i++) {
      M.tick(s, 0.25 + (i % 7) * 0.11);
      if (i % 3 === 0) M.actions.strike(s);
      if (i % 11 === 0) M.actions.buyTraining(s, tr[i % 5], 1);
      if (i % 23 === 0) for (const id of parties) M.actions.levelParty(s, id, 1);
      if (i % 41 === 0) { M.actions.equipBest(s); M.actions.salvageAll(s, 0); }
      if (i % 50 === 0) M.drainEvents(s);
    }
    return s;
  };
  const strip = (txt) => { const o = JSON.parse(txt); for (const k of NEW_FIELDS) delete o[k]; delete o.v; delete o.auto.talents; delete o.mon.st; delete o.camp; return JSON.stringify(o); };
  for (const seed of [42, 7]) {
    const ref = Old.save(play(Old, seed));
    const now = withBal('skills', 0, () => DCCore.save(play(DCCore, seed)));
    assert.strictEqual(strip(now), strip(ref), 'seed ' + seed);
    assert.ok(JSON.parse(ref).stats.kills > 50, 'the run actually plays');
  }
});

test('skills: cooldowns scale with milestones (x max(0.6, 1 - 0.04 per milestone)); talents and perks resolve', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  const cdAt = (id, lv) => { s.party[id] = lv; DCCore.tick(s, 0.01); return V.party(s).find(r => r.id === id).skill; };
  assert.strictEqual(cdAt('fighter', 9).cd, 20);
  assert.ok(Math.abs(cdAt('fighter', 10).cd - 20 * 0.96) < 1e-9);
  assert.ok(Math.abs(cdAt('fighter', 125).cd - 20 * 0.76) < 1e-9, 'Lv 125 = 6 milestones');
  assert.ok(Math.abs(cdAt('fighter', 1000).cd - 20 * 0.6) < 1e-9, 'the floor');
  // the cry's strength: +3% per milestone, capped at 45%
  assert.ok(Math.abs(cdAt('fighter', 9).pow - 0.15) < 1e-9 && Math.abs(cdAt('fighter', 25).pow - 0.21) < 1e-9 && Math.abs(cdAt('fighter', 1000).pow - 0.45) < 1e-9);
  // Rallying Cry (auto pick at Lv 10) adds 3 s; Legion (T100 choice 2) cuts the cooldown by 35% once reached
  s.tal.fighter = [11, 11, 11, 11, 2];
  assert.strictEqual(cdAt('fighter', 9).dur, 6, 'tier not reached: no talent');
  assert.strictEqual(cdAt('fighter', 10).dur, 9);
  assert.ok(Math.abs(cdAt('fighter', 99).cd - 20 * 0.84) < 1e-9, 'Lv 99: Legion planned but not reached');
  assert.ok(Math.abs(cdAt('fighter', 100).cd - 20 * 0.8 * 0.65) < 1e-9);
  // rogue: Quick Hands (-2 s) in front; Shadows (back perk, -1.5 s) after a swap; Flanking (front) x1.25 burst
  s.party.rogue = 10; s.tal.rogue = [11, 0, 0, 0, 0];
  let r = cdAt('rogue', 10);
  assert.ok(Math.abs(r.cd - 6 * 0.96) < 1e-9 && r.mul === 1.25 && r.B === 3);
  A.swapRow(s, 'rogue', 'cleric'); r = cdAt('rogue', 10);
  assert.ok(Math.abs(r.cd - 4.5 * 0.96) < 1e-9 && r.mul === 1);
  // a form-changing pick: Flurry sets 3 hits worth 4.2 s
  s.tal.rogue = [11, 11, 1, 0, 0]; r = cdAt('rogue', 50);
  assert.ok(r.n === 3 && r.B === 4.2 && r.flags.flurry === 0.3);
  // with the system off nothing resolves
  withBal('skills', 0, () => { DCCore.tick(s, 0.01); const k = V.party(s).find(x => x.id === 'rogue').skill; assert.ok(k.mul === 1 && k.n === 1 && !k.ready); });
});

test('skills: guard - only hired front-liners, x(1 - guard) on every swing, capped at 25% / 35%', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  s.party.fighter = 1; DCCore.tick(s, 0.01);
  assert.strictEqual(V.hero(s).guard, 0.10);
  s.party.rogue = 1; s.party.cleric = 1; DCCore.tick(s, 0.01);
  assert.ok(Math.abs(V.hero(s).guard - 0.13) < 1e-12, 'cleric hired but in the back');
  A.swapRow(s, 'fighter', 'cleric');
  assert.ok(Math.abs(V.hero(s).guard - 0.07) < 1e-12, 'rogue + cleric in front');
  A.setFormation(s, ['fighter', 'rogue', 'barbarian', 'paladin']);
  for (const id of PIDS) s.party[id] = 5; DCCore.tick(s, 0.01);
  assert.strictEqual(V.hero(s).guard, 0.25, '27% capped at 25%');
  assert.strictEqual(V.formation(s).guard, 0.25); assert.strictEqual(V.formation(s).guardCap, 0.25);
  s.party.fighter = 75; s.tal.fighter = [11, 11, 11, 11, 0]; DCCore.tick(s, 0.01); // Shieldbrothers: +2% per front-liner, cap 35%
  assert.ok(Math.abs(V.hero(s).guard - 0.35) < 1e-12); assert.ok(Math.abs(V.hero(s).guardCap - 0.35) < 1e-12);
  s.tal.fighter[3] = 2; DCCore.tick(s, 0.01);
  assert.strictEqual(V.hero(s).guard, 0.25, 'Second Wind instead: back to 25%');
  // the damage itself: same seed, guard on vs off -> the first swing is x0.9 (fighter alone in front), and his front
  // perk Hold the Line (stage A2) makes Vanguard -20% instead of -15%: x0.80 / 0.85
  const hurt = (skills) => withBal('skills', skills, () => {
    const t = DCCore.create(ROSTERS, { seed: 3 }); t.maxDepth = 20; A.setDepth(t, 20); t.party.fighter = 1; DCCore.drainEvents(t);
    for (let i = 0; i < 400; i++) { DCCore.tick(t, 0.1); const ev = DCCore.drainEvents(t).find(e => e.t === 'heroHurt'); if (ev) return ev; }
    return null;
  });
  const on = hurt(1), off = hurt(0);
  assert.ok(on && off && on.kind === off.kind);
  assert.ok(Math.abs(on.dmg / off.dmg - 0.9 * 0.8 / 0.85) < 1e-9, on.dmg + ' vs ' + off.dmg);
  // the analytic side sees it too (S.taken): damage reduction rises by the guard
  const u = DCCore.create(ROSTERS, { seed: 1 }); u.party.fighter = 1; DCCore.tick(u, 0.01);
  const dr1 = V.hero(u).damageReduction, dr0 = withBal('skills', 0, () => { DCCore.tick(u, 0.01); return V.hero(u).damageReduction; });
  assert.ok(Math.abs((1 - dr1) / (1 - dr0) - 0.9 * 0.8 / 0.85) < 1e-9);

});

test('skills: pickTalent - free and paid paths, refusals, auto-pick once with its events', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  s.gold = 1e12; A.hire(s, 'fighter'); A.hire(s, 'rogue'); DCCore.drainEvents(s);
  // auto-pick when a tier is reached: talentReady + talent, once
  assert.strictEqual(A.levelParty(s, 'rogue', 9), true);
  let ev = DCCore.drainEvents(s);
  assert.deepStrictEqual(ev.filter(e => e.t === 'talentReady'), [{ t: 'talentReady', id: 'rogue', tier: 0, pending: false }]);
  assert.deepStrictEqual(ev.filter(e => e.t === 'talent'), [{ t: 'talent', id: 'rogue', tier: 0, pick: 1, auto: true, cost: 0 }]);
  assert.strictEqual(s.tal.rogue[0], 11);
  A.levelParty(s, 'rogue', 1); assert.strictEqual(DCCore.drainEvents(s).filter(e => /^talent/.test(e.t)).length, 0, 'not again');
  // bulk across two tiers: both announced
  A.levelParty(s, 'rogue', 20); ev = DCCore.drainEvents(s);
  assert.deepStrictEqual(ev.filter(e => e.t === 'talentReady').map(e => e.tier), [1]); assert.strictEqual(s.tal.rogue[1], 11);
  // validation
  for (const bad of [['nobody', 0, 1], ['rogue', 5, 1], ['rogue', -1, 1], ['rogue', 0.5, 1], ['rogue', 0, 0], ['rogue', 0, 3], ['rogue', 2, 4], ['rogue', 'x', 1], ['rogue', 0, 1.5]])
    assert.strictEqual(A.pickTalent(s, ...bad), false, JSON.stringify(bad));
  // first change of an auto pick is free
  let g = s.gold;
  assert.strictEqual(A.pickTalent(s, 'rogue', 0, 2), true); assert.strictEqual(s.gold, g); assert.strictEqual(s.tal.rogue[0], 2);
  ev = DCCore.drainEvents(s).filter(e => e.t === 'talent');
  assert.deepStrictEqual(ev, [{ t: 'talent', id: 'rogue', tier: 0, pick: 2, auto: false, cost: 0 }]);
  // the same manual pick again: refused; a changed manual pick of a reached tier: paid (5 levels' worth)
  assert.strictEqual(A.pickTalent(s, 'rogue', 0, 2), false);
  const tv = V.talents(s, 'rogue'), cost = tv.respecCost;
  assert.ok(cost > 0 && tv.tiers[0].cost === cost && !tv.tiers[0].free && tv.tiers[1].free && tv.tiers[2].free, 'auto pick and unreached tiers are free');
  g = s.gold;
  assert.strictEqual(A.pickTalent(s, 'rogue', 0, 1), true); assert.strictEqual(s.gold, g - cost); assert.strictEqual(s.tal.rogue[0], 1);
  assert.strictEqual(DCCore.drainEvents(s).find(e => e.t === 'talent').cost, cost);
  s.gold = cost - 1; assert.strictEqual(A.pickTalent(s, 'rogue', 0, 2), false, 'short of gold'); assert.strictEqual(s.tal.rogue[0], 1);
  assert.strictEqual(V.talents(s, 'rogue').tiers[0].affordable, false);
  // confirming an auto pick makes it manual, free
  assert.strictEqual(A.pickTalent(s, 'rogue', 1, 1), true); assert.strictEqual(s.tal.rogue[1], 1); assert.strictEqual(s.gold, cost - 1);
  // planning an unreached tier is free, also over and over; T50 has three choices
  s.gold = 0;
  assert.strictEqual(A.pickTalent(s, 'rogue', 2, 3), true); assert.strictEqual(A.pickTalent(s, 'rogue', 2, 2), true); assert.strictEqual(s.tal.rogue[2], 2);
  assert.strictEqual(V.party(s).find(r => r.id === 'rogue').talents[2].reached, false);
  // auto off: a reached tier stays pending (talentReady pending:true, no talent event) until toggled back on
  assert.strictEqual(A.toggleAuto(s, 'talents', false), true); assert.strictEqual(s.auto.talents, false);
  s.gold = 1e12; DCCore.drainEvents(s);
  A.levelParty(s, 'fighter', 9); ev = DCCore.drainEvents(s);
  assert.deepStrictEqual(ev.filter(e => /^talent/.test(e.t)), [{ t: 'talentReady', id: 'fighter', tier: 0, pending: true }]);
  assert.strictEqual(s.tal.fighter[0], 0); assert.strictEqual(V.party(s)[0].talentPending, true);
  assert.strictEqual(A.pickTalent(s, 'fighter', 0, 2), true, 'unchosen: free'); assert.strictEqual(s.tal.fighter[0], 2);
  s.tal.fighter[0] = 0; DCCore.drainEvents(s);
  assert.strictEqual(A.toggleAuto(s, 'talents'), true); assert.strictEqual(s.tal.fighter[0], 11);
  assert.deepStrictEqual(DCCore.drainEvents(s).filter(e => /^talent/.test(e.t)), [{ t: 'talent', id: 'fighter', tier: 0, pick: 1, auto: true, cost: 0 }]);
});

test('skills: Ascend keeps talents, formation and auto.talents, resets the timers; talents work again at their level', () => {
  const s = DCCore.load(ROSTERS, MID);
  s.maxDepth = 46; s.stats.bestDepth = 46; s.gold = 1e12;
  A.levelParty(s, 'fighter', 30); A.pickTalent(s, 'fighter', 0, 2); A.swapRow(s, 'fighter', 'wizard'); A.toggleAuto(s, 'talents', false);
  s.cd = [1, 2, 3, 4, 5, 6, 7, 8]; s.aura.cry = 4; s.aura.hex = 2; s.ext.cry = 1; s.ward = 10; s.wardBlk = 1; s.bash = 1; s.carry = 99; s.saveT = { last: 30, rise: 200 }; s.mon.st = 1;
  const tal = JSON.parse(JSON.stringify(s.tal)), form = JSON.parse(JSON.stringify(s.form));
  assert.strictEqual(V.party(s)[0].skill.flags.shieldWall, 0.25);
  assert.strictEqual(A.ascend(s), true);
  assert.deepStrictEqual(s.tal, tal); assert.deepStrictEqual(s.form, form); assert.strictEqual(s.auto.talents, false);
  assert.deepStrictEqual(s.cd, [0, 0, 0, 0, 0, 0, 0, 0]); assert.ok(Object.values(s.aura).every(v => v === 0)); assert.ok(Object.values(s.ext).every(v => v === 0));
  assert.strictEqual(s.ward, 0); assert.strictEqual(s.wardBlk, 0); assert.strictEqual(s.bash, 0); assert.strictEqual(s.carry, 0);
  assert.deepStrictEqual(s.saveT, { last: 0, rise: 0 }); assert.strictEqual(s.mon.st, 0);
  let f = V.party(s)[0];
  assert.ok(f.talents.every(t => !t.reached) && f.talents[0].pick === 2 && !('shieldWall' in f.skill.flags), 'kept but asleep');
  s.gold = 1e12; DCCore.drainEvents(s);
  A.levelParty(s, 'fighter', 10);
  f = V.party(s)[0];
  assert.ok(f.talents[0].reached && f.skill.flags.shieldWall === 0.25, 'works again at Lv 10');
  assert.deepStrictEqual(DCCore.drainEvents(s).filter(e => /^talent/.test(e.t)), [{ t: 'talentReady', id: 'fighter', tier: 0, pending: false }], 'planned: no new pick');
  // a fast-forward leaves no timer running
  s.cd[3] = 9; s.aura.mark = 3; s.ward = 5; s.carry = 7; s.saveT.rise = 100;
  DCCore.tick(s, 600);
  assert.deepStrictEqual(s.cd, [0, 0, 0, 0, 0, 0, 0, 0]); assert.strictEqual(s.aura.mark, 0); assert.strictEqual(s.ward, 0); assert.strictEqual(s.carry, 0);
  assert.strictEqual(s.saveT.rise, 0, 'saveT runs down in the fast-forward too (stage B)');
});

test('skills: setFormation / swapRow validation; rows, slots, guard and perks follow', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  for (const bad of [null, 'fighter', [], ['fighter', 'rogue', 'cleric'], ['fighter', 'rogue', 'cleric', 'ranger', 'wizard'], ['fighter', 'fighter', 'rogue', 'cleric'],
    ['fighter', 'rogue', 'cleric', 'bard'], [1, 2, 3, 4]]) assert.strictEqual(A.setFormation(s, bad), false, JSON.stringify(bad));
  assert.deepStrictEqual(frontOf(s), ['fighter', 'rogue', 'barbarian', 'paladin']);
  assert.strictEqual(A.swapRow(s, 'fighter', 'rogue'), false, 'same row'); assert.strictEqual(A.swapRow(s, 'fighter', 'bard'), false);
  assert.strictEqual(A.swapRow(s, 'fighter', 'fighter'), false);
  assert.strictEqual(A.setFormation(s, ['warlock', 'wizard', 'ranger', 'cleric']), true);
  const fm = V.formation(s);
  assert.deepStrictEqual(fm.front, ['cleric', 'ranger', 'wizard', 'warlock'], 'PARTY order within a row');
  assert.deepStrictEqual(fm.back, ['fighter', 'rogue', 'barbarian', 'paladin']);
  assert.deepStrictEqual(fm.rows.map(r => r.slot), [0, 1, 0, 1, 2, 2, 3, 3]);
  assert.ok(fm.rows.every(r => r.hired === false && r.perkText && r.front.name && r.back.name));
  assert.strictEqual(A.swapRow(s, 'fighter', 'warlock'), true);
  assert.deepStrictEqual(frontOf(s), ['fighter', 'cleric', 'ranger', 'wizard']);
  // guard and perks follow the rows
  s.party.fighter = 1; s.party.ranger = 1; DCCore.tick(s, 0.01);
  assert.ok(Math.abs(V.hero(s).guard - 0.12) < 1e-12);
  let rows = V.party(s);
  assert.strictEqual(rows[3].row, 'front'); assert.ok(/^Front: Point Blank/.test(rows[3].perkText)); assert.strictEqual(rows[3].skill.mul, 1.4);
  assert.strictEqual(rows[0].skill.cd, 20, 'fighter in front: no Orders');
  A.swapRow(s, 'ranger', 'rogue'); A.swapRow(s, 'fighter', 'barbarian');
  rows = V.party(s);
  assert.ok(/^Back: Overwatch/.test(rows[3].perkText) && rows[3].skill.dur === 6 && rows[3].skill.mul === 1);
  assert.strictEqual(rows[0].skill.cd, 16, 'Orders: x0.8'); assert.strictEqual(V.hero(s).guard, 0);
  assert.strictEqual(rows[0].guard, 0); assert.strictEqual(rows[0].row, 'back');
  const t = DCCore.load(ROSTERS, DCCore.save(s));
  assert.deepStrictEqual(t.form, s.form, 'formation survives a save');
});

// ------------------------------------------------------------ optional: the real art.js rosters
test('works with the rosters exported by ../art.js (skipped if art.js is not loadable yet)', () => {
  let art = null;
  try { art = require(path.join(__dirname, '..', 'art.js')); } catch (e) { /* not ready */ }
  const r = art && (art.ROSTERS || (globalThis.DCArt && globalThis.DCArt.ROSTERS));
  if (!r) { console.log('       (art.js rosters not available - skipped)'); return; }
  const s = DCCore.create(r, { seed: 1 });
  s.maxDepth = 200;
  for (let d = 1; d <= 200; d += 13) {
    A.setDepth(s, d); DCCore.tick(s, 1);
    const m = V.monster(s), b = V.biome(d);
    assert.strictEqual(m.biome, b.key); assert.strictEqual(m.nm, r[b.key][m.index].nm);
  }
  assertFinite(s, 'state');
});

// ------------------------------------------------------------ v3: companion skills in live play (stage A2)
const TLV = DCCore.DEFS.talentLevels;
// a frozen fight: only o.party hired (auto-pick off, o.tal as given), the foe spawned at o.depth (17: no abilities,
// no hazard) with o.el and o.hp; nobody swings or hits unless the test says so. o.boss: a boss depth's boss;
// o.eliteSpawn: the spawn is forced elite (its own modifiers kept)
function a2rig(o) {
  o = o || {};
  const s = DCCore.create(ROSTERS, { seed: o.seed || 5 }), d = o.depth || 17;
  s.maxDepth = o.boss ? d : d + 1; s.stats.bestDepth = d + 1; A.setDepth(s, d); A.toggleAuto(s, 'descend', false);
  s.auto.talents = false;
  s.training.might = o.might || 50; s.training.vitality = o.vit !== undefined ? o.vit : 400; s.hero.lvl = 50;
  for (const id of PIDS) { s.party[id] = 0; s.tal[id] = [0, 0, 0, 0, 0]; }
  for (const id in (o.party || {})) s.party[id] = o.party[id];
  for (const id in (o.tal || {})) s.tal[id] = o.tal[id].slice();
  if (o.front) A.setFormation(s, o.front);
  DCCore.tick(s, 0.01); s.hero.hp = V.hero(s).maxHp;
  const sp = () => { for (let i = 0; i < 20 && !V.monster(s).alive; i++) DCCore.tick(s, 0.1); };
  if (o.eliteSpawn) withBal('eliteChance', 1, () => withBal('eliteMax', 1, sp)); else sp();
  const m = s.mon;
  if (!o.eliteSpawn) m.el = (o.el || []).slice();
  m.max = m.hp = o.hp || 1e12; m.tl = m.boss ? 30 : 45; m.atkT = -1e9;
  m.sh = m.shm = m.el.indexOf('shielded') >= 0 ? 0.3 * m.max : 0;
  s.hero.atkT = -1e9; for (let i = 0; i < 8; i++) s.pT[i] = -1e9;
  s.hero.hp = V.hero(s).maxHp;
  DCCore.drainEvents(s);
  return s;
}
function a2ev(s, secs, dt) {
  dt = dt || 0.1; let out = [];
  for (let t = 0; t < secs - 1e-9; t += dt) { DCCore.tick(s, Math.min(dt, secs - t)); out = out.concat(DCCore.drainEvents(s)); }
  return out;
}
const a2casts = (ev, note) => ev.filter(e => e.t === 'cast' && (note === undefined || e.note === note));
const a2hits = (ev, skill) => ev.filter(e => e.t === 'hit' && e.skill === skill);
const a2dmg = (ev, skill) => a2hits(ev, skill).reduce((a, e) => a + e.dmg, 0);
const a2sk = (s, id) => V.party(s).find(r => r.id === id).skill;
const rel = (a, b) => Math.abs(a / b - 1);
// one ordinary swing of the foe (not the first, not a breath) -> its heroHurt event
function a2swing(s) { s.mon.n = 1; s.mon.atkT = 1.4999; const h = a2ev(s, 0.1).find(e => e.t === 'heroHurt'); s.mon.atkT = -1e9; return h || null; }
// a breath / spell (the foe's 5th / 4th swing) -> all its events
function a2special(s, n) { s.mon.n = n; s.mon.atkT = 1.4999; const ev = a2ev(s, 0.001, 0.001); s.mon.atkT = -1e9; return ev; }
// a Strike that lands -> its damage without the crit factor
function a2strike(s) { const h = strikeHit(s); return h ? h.dmg / (h.crit ? V.hero(s).critMult : 1) : 0; }
// the foe dies to a Strike -> the kill event
function a2kill(s) {
  s.mon.hp = 1e-6; s.mon.sh = 0;
  for (let i = 0; i < 20; i++) { s.sCd = 0; A.strike(s); const k = DCCore.drainEvents(s).find(e => e.t === 'kill'); if (k) return k; }
  return null;
}
// a named talent: picked at its tier's level vs the tier left empty (check(on, off)); one level short, picked vs
// empty must not differ (a plan does nothing until it is reached). o = more rig options; o.lv = the level to test at
function a2flag(id, tier, choice, scen, check, o) {
  o = o || {};
  const tal = [0, 0, 0, 0, 0]; tal[tier] = choice;
  const run = (lv, t) => scen(a2rig(Object.assign({}, o, { party: Object.assign({}, o.party, { [id]: lv }), tal: Object.assign({}, o.tal, { [id]: t }) })));
  const lv = o.lv || TLV[tier];
  check(run(lv, tal), run(lv, [0, 0, 0, 0, 0]));
  assert.deepStrictEqual(run(TLV[tier] - 1, tal), run(TLV[tier] - 1, [0, 0, 0, 0, 0]), id + ' tier ' + tier + ' planned but not reached');
}

test('skills A2: casts need a live foe and a living hero; cd resets to the resolved value; the cast event carries the fx', () => {
  const g = DCCore.create(ROSTERS, { seed: 2 });
  for (const id of PIDS) g.party[id] = 1;
  g.cd[0] = 5; DCCore.tick(g, 0.2);
  assert.ok(!V.monster(g).alive && !DCCore.drainEvents(g).some(e => e.t === 'cast'), 'nothing casts in the spawn gap');
  assert.ok(Math.abs(g.cd[0] - 4.8) < 1e-9, 'but the cooldowns run');
  g.hero.dead = 3; DCCore.tick(g, 1);
  assert.ok(Math.abs(g.cd[0] - 4.8) < 1e-9 && !DCCore.drainEvents(g).some(e => e.t === 'cast'), 'frozen while the hero is dead');
  const all = {}; for (const id of PIDS) all[id] = 1;
  const s = a2rig({ party: all });
  assert.deepStrictEqual(s.cd, [0, 0, 0, 0, 0, 0, 0, 0]);
  const ev = a2ev(s, 0.1), cs = a2casts(ev);
  assert.deepStrictEqual(cs.map(c => c.skill), DCCore.DEFS.skillOrder, 'one cast each, in PARTY order');
  cs.forEach((c, i) => {
    const d = DCCore.DEFS.skills[c.skill];
    assert.strictEqual(c.src, PIDS[i]); assert.strictEqual(c.fx, d.fx); assert.strictEqual(c.target, d.target);
    assert.strictEqual(s.cd[i], a2sk(s, PIDS[i]).cd, c.skill + ': the resolved cooldown');
  });
  assert.ok(ev.some(e => e.t === 'hit' && e.skill === 'volley' && e.n === 6), 'six arrows, one event');
  const v = V.party(s);
  assert.ok(v.every(r => !r.skill.ready && r.skill.cdLeft > 0));
  assert.ok(v.find(r => r.id === 'fighter').skill.active && V.auras(s).some(a => a.id === 'cry'));
  assert.ok(V.monster(s).marks.indexOf('mark') >= 0 && V.monster(s).marks.indexOf('hex') >= 0);
  assert.ok(V.hero(s).ward > 0 && V.hero(s).wardMax >= V.hero(s).ward);
  const cd1 = s.cd.slice(); a2ev(s, 0.5);
  assert.ok(!a2casts(DCCore.drainEvents(s)).length);
  s.cd.forEach((c, i) => assert.ok(Math.abs(cd1[i] - 0.5 - c) < 1e-9));
  assertFinite(allViews(s), 'views', true);
});

test('skills A2: Backstab ignores Armoured and Legendary (B x D exactly) and always crits', () => {
  let s = a2rig({ party: { rogue: 1 }, el: ['armoured'], hp: 1e9 });
  const ev = a2ev(s, 0.1), h = ev.find(e => e.t === 'hit' && e.skill === 'backstab'), k = a2sk(s, 'rogue'), D = V.party(s)[1].dps;
  assert.ok(h && h.crit && k.mul === 1.25);
  assert.ok(rel(h.dmg, k.B * k.mul * D) < 1e-9, h.dmg + ' vs ' + k.B * k.mul * D);
  assert.ok(rel(a2casts(ev)[0].dmg, h.dmg) < 1e-12);
  s.pT[1] = 1; const n = a2ev(s, 0.01, 0.01).find(e => e.t === 'hit' && e.src === 'rogue' && !e.skill);
  assert.ok(n && rel(n.dmg, 0.2 * D * 0.6) < 1e-9, 'a normal blow keeps a fifth');
  s = a2rig({ party: { rogue: 1 }, depth: 19 }); // a Legendary lich above half health
  const h2 = a2ev(s, 0.1).find(e => e.t === 'hit' && e.skill === 'backstab'), D2 = V.party(s)[1].dps;
  assert.ok(rel(h2.dmg, 3 * 1.25 * D2) < 1e-9, 'no Legendary cut');
  s.pT[1] = 1; const n2 = a2ev(s, 0.01, 0.01).find(e => e.t === 'hit' && e.src === 'rogue' && !e.skill);
  assert.ok(rel(n2.dmg, 0.8 * D2 * 0.6) < 1e-9, 'normal blows do take it');
});

test('skills A2: Fireball shatters a shield first (mon.sh = 0, note shatter), then burns in full', () => {
  const s = a2rig({ party: { wizard: 1 }, el: ['shielded'], hp: 1e9 });
  assert.ok(s.mon.sh === 3e8);
  const ev = a2ev(s, 0.1), c = a2casts(ev)[0], h = ev.find(e => e.t === 'hit' && e.skill === 'fireball'), k = a2sk(s, 'wizard');
  assert.strictEqual(c.note, 'shatter'); assert.strictEqual(s.mon.sh, 0); assert.ok(ev.some(e => e.t === 'shieldBreak'));
  assert.ok(h.shield === 0 && rel(h.dmg, k.B * k.mul * V.party(s)[4].dps) < 1e-9 && rel(1e9 - s.mon.hp, h.dmg) < 1e-9);
  assert.ok(s.aura.warm === k.dur && s.aura.fan === 1, 'Kindling and the Fan the Flames window');
  const u = a2rig({ party: { wizard: 1 }, el: ['regenerating'], hp: 1e9 });
  assert.strictEqual(a2casts(a2ev(u, 0.1))[0].note, null, 'no shield: no note');
});

test('skills A2: Hallowed Ground stops every monster heal and Miasma', () => {
  const noGain = (o, swing) => {
    const s = a2rig(Object.assign({ party: { cleric: 1 } }, o));
    s.mon.hp = s.mon.max / 2; a2ev(s, 0.1); // the cast
    assert.ok(s.aura.hallow > 0);
    let hp = s.mon.hp, n = 0;
    for (let i = 0; i < 50; i++) {
      if (swing && i % 10 === 0) { s.mon.n = 1; s.mon.atkT = 1.4999; }
      DCCore.tick(s, 0.1); for (const e of DCCore.drainEvents(s)) if (e.t === 'heroHurt') n++;
      assert.ok(s.mon.hp <= hp, 'no heal at ' + i); hp = s.mon.hp; s.hero.hp = V.hero(s).maxHp;
    }
    if (swing) assert.ok(n >= 4, 'it did swing');
    s.aura.hallow = 0; s.mon.n = 1; s.mon.atkT = 1.4999; DCCore.tick(s, 1); // (Life Drain heals on a swing)
    assert.ok(s.mon.hp > hp, 'healing comes back when it ends');
  };
  noGain({ depth: 14, el: ['regenerating', 'vampiric'] }, true); // troll: Regeneration, Regenerating, Vampiric
  noGain({ depth: 11 }, true);                                 // wight: Life Drain
  noGain({ depth: 181 }, false);                               // the Necropolis: Undying
  const s = a2rig({ party: { cleric: 1 }, depth: 45 });       // the Mire: Miasma
  a2ev(s, 0.1); const mh = V.hero(s).maxHp, r = V.hero(s).regenPerSec;
  s.hero.hp = mh / 2; DCCore.tick(s, 1);
  assert.ok(rel(s.hero.hp - mh / 2, r) < 1e-6, 'no drain: ' + (s.hero.hp - mh / 2) + ' vs ' + r);
  s.aura.hallow = 0; s.hero.hp = mh / 2; DCCore.tick(s, 1);
  assert.ok(s.hero.hp - mh / 2 < r - 0.005 * mh, 'Miasma drains again');
});

test('skills A2: Aegis blocks one breath whole (block event, heroHurt.absorbed); Oathbound blocks every one in a boss fight', () => {
  let s = a2rig({ party: { paladin: 1 }, depth: 37 });
  const c = a2casts(a2ev(s, 0.1))[0], mh = V.hero(s).maxHp, k = a2sk(s, 'paladin');
  assert.ok(rel(c.ward, k.pow * mh) < 1e-9 && s.wardBlk === 1 && rel(s.ward, k.pow * mh) < 1e-9);
  const hp0 = s.hero.hp, w0 = s.ward;
  let ev = a2special(s, 4), hh = ev.find(e => e.t === 'heroHurt'), b = ev.find(e => e.t === 'block');
  assert.ok(hh.kind === 'breath' && hh.dmg === 0 && hh.absorbed > 0 && b && b.src === 'paladin' && b.dmg === hh.absorbed);
  assert.ok(s.hero.hp >= hp0 && s.ward === w0 && s.wardBlk === 0, 'the ward itself is untouched');
  ev = a2special(s, 9); hh = ev.find(e => e.t === 'heroHurt');
  assert.ok(hh.kind === 'breath' && !ev.some(e => e.t === 'block') && hh.absorbed > 0, 'the second breath is soaked by the ward');
  assert.ok(rel(hh.absorbed + hh.dmg, b.dmg) < 1e-6 && s.ward === Math.max(0, w0 - hh.absorbed));
  const boss = (tal) => {
    const t = a2rig({ party: { paladin: 50 }, tal: { paladin: tal }, depth: 20, boss: true });
    assert.ok(t.mon.boss);
    let blocked = 0; for (const n of [4, 9, 14, 19]) if (a2special(t, n).some(e => e.t === 'block')) blocked++;
    return { aegis: t.aura.aegis > 0, blocked };
  };
  assert.deepStrictEqual(boss([0, 0, 1, 0, 0]), { aegis: true, blocked: 4 });
  assert.deepStrictEqual(boss([0, 0, 0, 0, 0]), { aegis: true, blocked: 1 });
});

test('skills A2: Hex suppresses the first modifier (Unmake: two); a Splitting foe slain under it does not split', () => {
  let s = a2rig({ party: { warlock: 1 }, el: ['regenerating', 'vampiric'] });
  assert.strictEqual(a2casts(a2ev(s, 0.1))[0].note, 'suppress:regenerating');
  assert.deepStrictEqual(V.monster(s).suppressed, ['regenerating']);
  s.mon.hp = s.mon.max / 2; DCCore.tick(s, 1);
  assert.strictEqual(s.mon.hp, s.mon.max / 2, 'a suppressed Regenerating does not heal');
  s.aura.hex = 0; assert.deepStrictEqual(V.monster(s).suppressed, []);
  s = a2rig({ party: { warlock: 25 }, tal: { warlock: [0, 1, 0, 0, 0] }, el: ['regenerating', 'vampiric'] });
  assert.strictEqual(a2casts(a2ev(s, 0.1))[0].note, 'suppress:regenerating,vampiric');
  assert.deepStrictEqual(V.monster(s).suppressed, ['regenerating', 'vampiric']);
  const split = (party) => {
    const t = a2rig({ party, el: ['splitting'], hp: 1000, might: 400 });
    a2ev(t, 0.1); const k = a2kill(t);
    const ev = DCCore.drainEvents(t);
    return { killed: !!(k && k.elite), cp: t.mon.cp, hexed: t.aura.hex > 0 };
  };
  assert.deepStrictEqual(split({ warlock: 1 }), { killed: true, cp: 0, hexed: true });
  assert.deepStrictEqual(split({}), { killed: true, cp: 2, hexed: false });
});

test('skills A2: Berserk cows an Enraged foe; Taunt halves damage only from the front row', () => {
  let s = a2rig({ party: { barbarian: 1 }, el: ['enraged'] });
  s.mon.hp = 0.4 * s.mon.max;
  assert.ok(V.monster(s).enraged);
  const c = a2casts(a2ev(s, 0.1))[0];
  assert.ok(c.skill === 'rage' && c.note === 'cowed' && !V.monster(s).enraged);
  a2ev(s, 6.5);
  assert.ok(s.aura.rage === 0 && V.monster(s).enraged, 'enraged again once Berserk ends');
  const ratio = (front) => {
    const t = a2rig({ party: { barbarian: 1 }, front });
    a2ev(t, 0.1); const on = a2swing(t).dmg;
    t.aura.rage = 0; const off = a2swing(t).dmg;
    return on / off;
  };
  assert.ok(Math.abs(ratio(null) - 0.5) < 1e-9, 'front row: half');
  assert.ok(Math.abs(ratio(['fighter', 'rogue', 'cleric', 'paladin']) - 1) < 1e-9, 'back row: no taunt');
});

test('skills A2: a breath or spell staggers the hired front-liners (pT - 1, floor -1); the back row is untouched', () => {
  for (const [depth, n, kind] of [[37, 4, 'breath'], [39, 3, 'spell']]) {
    const s = a2rig({ party: { fighter: 1, rogue: 1, cleric: 1, ranger: 1 }, depth });
    s.cd = s.cd.map(() => 99);
    s.pT = [0.5, -0.8, 0.5, 0.5, 0, 0, 0, 0];
    let ev = a2special(s, n);
    assert.ok(ev.find(e => e.t === 'heroHurt').kind === kind);
    assert.deepStrictEqual(ev.find(e => e.t === 'stagger').ids, ['fighter', 'rogue']);
    assert.ok(Math.abs(s.pT[0] - (-0.5 + 0.001 / 1.0)) < 1e-9 && s.pT[1] === -1, 'front: ' + s.pT);
    assert.ok(Math.abs(s.pT[2] - (0.5 + 0.001 / 1.6)) < 1e-9 && Math.abs(s.pT[3] - (0.5 + 0.001 / 0.9)) < 1e-9, 'back untouched');
    ev = a2special(s, 1);
    assert.ok(!ev.some(e => e.t === 'stagger'), 'an ordinary swing does not stagger');
  }
  // the guarded swing names the front-liner who took part of it
  const s = a2rig({ party: { fighter: 1, rogue: 1 } });
  const h = a2swing(s), g = V.hero(s).guard;
  assert.ok(h.guard && h.guard.id === 'fighter' && rel(h.guard.dmg, h.dmg / (1 - g) * g) < 1e-9);
});

test('skills A2: Strike - cry +50% and its 3 s extension cap, Opening, Momentum, Called Shot, Shield Bash; nothing without a Strike', () => {
  let s = a2rig({ party: { fighter: 1 } });
  const base = a2strike(s);
  s.aura.cry = 0; s.cd[0] = 0; a2ev(s, 0.1);
  assert.ok(s.aura.cry > 0);
  const k = a2sk(s, 'fighter');
  assert.deepStrictEqual(V.hero(s).strikeBonus, { mult: 1.5, crit: false, why: ['Battle Cry: +50%'] });
  assert.ok(rel(a2strike(s), base * 1.5 * (1 + k.pow)) < 1e-9);
  const c0 = s.aura.cry, e0 = s.ext.cry;
  for (let i = 0; i < 20; i++) { s.sCd = 0; A.strike(s); }
  assert.ok(Math.abs(s.aura.cry - (c0 + 3 - e0)) < 1e-9 && s.ext.cry === 3, 'extended by 3 s at most');
  s.cd[0] = 10; s.sCd = 0; A.strike(s);
  assert.ok(Math.abs(s.cd[0] - 9.95) < 1e-12, 'Momentum');
  const c1 = s.aura.cry; DCCore.tick(s, 0.5);
  assert.ok(Math.abs(s.aura.cry - (c1 - 0.5)) < 1e-9 && s.ext.cry === 3 && Math.abs(s.cd[0] - 9.45) < 1e-9, 'time alone only counts down');
  // Opening: every Strike within 1.5 s of a Backstab crits
  s = a2rig({ party: { rogue: 1 } }); s.training.precision = 0; DCCore.tick(s, 0.01); s.aura.open = 1.5; s.cd[1] = 99;
  assert.ok(V.hero(s).strikeBonus.crit);
  let crits = 0; for (let i = 0; i < 12; i++) { const h = strikeHit(s); if (h.crit) crits++; }
  assert.strictEqual(crits, 12);
  s.aura.open = 0; crits = 0; for (let i = 0; i < 30; i++) { const h = strikeHit(s); if (h.crit) crits++; }
  assert.ok(crits < 30 && !V.hero(s).strikeBonus.crit);
  // Called Shot +25% on a marked foe; Shield Bash +100% once, pushing the swing back 0.5 s
  s = a2rig({ party: { ranger: 1, paladin: 1 } }); s.cd = s.cd.map(() => 99);
  const b0 = a2strike(s);
  s.aura.mark = 2; const mk = a2sk(s, 'ranger').pow;
  assert.ok(rel(a2strike(s), b0 * 1.25 * (1 + mk)) < 1e-9);
  s.aura.mark = 0; s.aura.aegis = 5; s.bash = 1; s.mon.atkT = 1;
  assert.strictEqual(V.hero(s).strikeBonus.mult, 2);
  assert.ok(rel(a2strike(s), b0 * 2) < 1e-9 && s.bash === 0 && Math.abs(s.mon.atkT - 0.5) < 1e-9);
  assert.ok(rel(a2strike(s), b0) < 1e-9, 'only the first Strike');
  // Fan the Flames: the first Strike within 1 s adds a quarter of the fireball again
  s = a2rig({ party: { wizard: 1 } });
  const fb = a2ev(s, 0.1).find(e => e.t === 'hit' && e.skill === 'fireball').dmg;
  s.sCd = 0; A.strike(s); let ev = DCCore.drainEvents(s);
  const fan = ev.filter(e => e.t === 'hit' && e.skill === 'fireball');
  assert.ok(fan.length === 1 && rel(fan[0].dmg, fb / 4) < 1e-9 && a2casts(ev, 'fan').length === 1);
  s.sCd = 0; A.strike(s); assert.ok(!DCCore.drainEvents(s).some(e => e.skill === 'fireball'));
  // Hallowed Ground: each Strike heals 1%
  s = a2rig({ party: { cleric: 1 } }); a2ev(s, 0.1); const mh = V.hero(s).maxHp; s.hero.hp = mh / 2;
  s.sCd = 0; A.strike(s); assert.ok(rel(s.hero.hp - mh / 2, 0.01 * mh) < 1e-9);
});

test('skills A2: Resurrection - a fall costs no depth and keeps auto-descend, once per 5 minutes; Last Stand', () => {
  const s = a2rig({ party: { cleric: 100 }, tal: { cleric: [0, 0, 0, 0, 1] }, vit: 0 });
  s.auto.descend = true; s.cd[2] = 999;
  s.hero.hp = 1e-6; let ev = a2special(s, 1);
  assert.ok(ev.some(e => e.t === 'rise') && !ev.some(e => e.t === 'death'));
  assert.ok(s.depth === 17 && s.auto.descend && s.hero.dead === 1 && s.stats.deaths === 1 && s.saveT.rise === 300);
  ev = a2ev(s, 1.1);
  assert.ok(ev.some(e => e.t === 'revive') && s.hero.hp === V.hero(s).maxHp && s.depth === 17 && V.monster(s).alive);
  assert.ok(s.saveT.rise <= 300 && s.saveT.rise > 299.7, 'frozen while he was down: ' + s.saveT.rise);
  s.hero.hp = 1e-6; ev = a2special(s, 1);
  assert.ok(ev.some(e => e.t === 'death') && s.depth === 16 && !s.auto.descend, 'the second fall within 5 minutes is a real death');
  // Last Stand: 1 hp and a free cry (the cooldown untouched), once a minute
  const t = a2rig({ party: { fighter: 100 }, tal: { fighter: [0, 0, 0, 0, 1] }, vit: 0 });
  t.cd[0] = 50; t.hero.hp = 1e-6; ev = a2special(t, 1);
  assert.ok(ev.some(e => e.t === 'lastStand') && a2casts(ev, 'free').length === 1 && !ev.some(e => e.t === 'death'));
  assert.ok(t.hero.hp === 1 && t.aura.cry > 0 && Math.abs(t.cd[0] - 49.999) < 1e-9 && t.saveT.last === 60);
  t.hero.hp = 1e-6; ev = a2special(t, 1);
  assert.ok(ev.some(e => e.t === 'death'));
});

test('skills A2: hazard and elite hooks - Kindling, Chill, the cry vs Drilled Ranks, the Hex vs the Curse, Mark, Hex both ways', () => {
  // Kindling lifts Bitter Cold's slow (hero and party); Chill lifts Scorching's and Furnace Heat
  const spd = (depth, tal, lv) => {
    const s = a2rig({ party: { wizard: lv || 1 }, tal: { wizard: tal || [0, 0, 0, 0, 0] }, depth });
    s.hero.atkT = 0; s.pT[4] = -100; const p0 = s.pT[4];
    DCCore.tick(s, 0.05); const h1 = s.hero.atkT, q1 = s.pT[4] - p0; // the cast lands in this step
    s.hero.atkT = 0; const p1 = s.pT[4]; DCCore.tick(s, 0.05);
    return { before: h1, after: s.hero.atkT, pb: q1, pa: s.pT[4] - p1, slow: 1 - V.hazard(s).effect };
  };
  let r = spd(81);
  assert.ok(rel(r.after / r.before, 1 / r.slow) < 1e-9 && rel(r.pa / r.pb, 1 / r.slow) < 1e-9, 'Kindling: ' + JSON.stringify(r));
  r = spd(61); assert.ok(rel(r.after, r.before) < 1e-9, 'Kindling does nothing for Scorching');
  r = spd(61, [0, 0, 3, 0, 0], 50); assert.ok(rel(r.after / r.before, 1 / r.slow) < 1e-9, 'Chill (Frost Nova) does');
  let s = a2rig({ party: { wizard: 50 }, tal: { wizard: [0, 0, 3, 0, 0] }, depth: 161 }); s.cd[4] = 99;
  const f0 = a2swing(s).dmg; s.cd[4] = 0; a2ev(s, 0.1); s.aura.frostSlow = 0;
  assert.ok(rel(a2swing(s).dmg, f0 / (1 + V.hazard(s).effect)) < 1e-9, 'Chill lifts Furnace Heat');
  // the cry suspends Drilled Ranks for party blows (the hero is never drilled)
  s = a2rig({ party: { fighter: 1 }, depth: 121 }); s.cd[0] = 99; s.pT[0] = 1;
  const p0 = a2ev(s, 0.01, 0.01).find(e => e.t === 'hit' && e.src === 'fighter').dmg;
  s.aura.cry = 5; s.pT[0] = 1; const p1 = a2ev(s, 0.01, 0.01).find(e => e.t === 'hit' && e.src === 'fighter').dmg;
  assert.ok(rel(p1, p0 * (1 + a2sk(s, 'fighter').pow) / (1 - V.hazard(s).effect)) < 1e-9);
  // the Hex suspends the Curse: gold back to full
  s = a2rig({ party: { warlock: 1 }, depth: 141 }); s.cd[7] = 99;
  const g0 = a2kill(s).gold;
  s = a2rig({ party: { warlock: 1 }, depth: 141 }); a2ev(s, 0.1);
  const hx = a2sk(s, 'warlock').pow;
  assert.ok(rel(a2kill(s).gold, g0 / (1 - V.hazard(s).effect / 2)) < 1e-6, 'gold uncursed');
  // the Hex: +pow taken, -pow dealt; Mark: +pow taken, swings 20% slower; Volley never misses
  s = a2rig({ party: { warlock: 1, ranger: 1 } }); s.cd = s.cd.map(() => 99);
  const st0 = a2strike(s), sw0 = a2swing(s).dmg;
  s.aura.hex = 5; assert.ok(rel(a2strike(s), st0 * (1 + hx)) < 1e-9 && rel(a2swing(s).dmg, sw0 * (1 - hx)) < 1e-9);
  s.aura.hex = 0; s.aura.mark = 5; const mk = a2sk(s, 'ranger').pow;
  assert.ok(rel(a2strike(s), st0 * (1 + mk) * 1.25) < 1e-9, 'Mark, and Called Shot on top');
  s.mon.atkT = 0; DCCore.tick(s, 1); assert.ok(Math.abs(s.mon.atkT - 0.8) < 1e-9, 'Mark: swings 20% slower');
  s = a2rig({ party: { ranger: 1 }, depth: 3 }); // nimble goblins: normal shots miss, arrows never do
  const ev = a2ev(s, 0.1);
  assert.ok(ev.some(e => e.t === 'hit' && e.skill === 'volley') && !ev.some(e => e.t === 'miss'));
});

// ---- every named talent flag: it does what it says, only when picked and reached ----
const A2_FLAGS = [
  // fighter
  ['fighter T10 Shield Wall: -25% damage taken during the cry', () => a2flag('fighter', 0, 2, s => { a2ev(s, 0.1); return a2swing(s).dmg; }, (on, off) => assert.ok(rel(on, off * 0.75) < 1e-9))],
  ['fighter T25 Commander: every other cooldown -2 s per cry', () => a2flag('fighter', 1, 1, s => { s.cd[1] = 5; a2ev(s, 0.1); return s.cd[1]; }, (on, off) => assert.ok(Math.abs(off - on - 2) < 1e-9), { party: { rogue: 1 } })],
  ['fighter T25 Iron Discipline: Vanguard -25%', () => a2flag('fighter', 1, 2, s => 1 - V.hero(s).damageReduction, (on, off) => assert.ok(rel(on / off, 0.75 / 0.8) < 1e-9))],
  ['fighter T50 Warlord: the cry also raises gold', () => a2flag('fighter', 2, 1, s => { a2ev(s, 0.1); return a2kill(s).gold; }, (on, off) => assert.ok(rel(on / off, 1.24) < 1e-9))],
  ['fighter T50 Drillmaster: no cast, the cry always on at 60%', () => a2flag('fighter', 2, 2, s => { const n = a2casts(a2ev(s, 0.1)).length; s.aura.cry = 0; return [n, a2strike(s), a2sk(s, 'fighter').active]; },
    (on, off) => { assert.ok(on[0] === 0 && off[0] === 1 && on[2] && !off[2]); assert.ok(rel(on[1] / off[1], 1 + 0.6 * 0.24) < 1e-9); })],
  ['fighter T50 Challenge: an elite appearing sets off the cry for free', () => a2flag('fighter', 2, 3, s => [s.aura.cry > 0, s.cd[0]], (on, off) => { assert.deepStrictEqual(on, [true, 0]); assert.deepStrictEqual(off, [false, 0]); }, { eliteSpawn: true })],
  ['fighter T75 Second Wind: each cry heals 8%', () => a2flag('fighter', 3, 2, s => { const mh = V.hero(s).maxHp; s.hero.hp = mh / 2; a2ev(s, 0.1); return s.hero.hp / mh; }, (on, off) => assert.ok(Math.abs(on - off - 0.08) < 1e-9))],
  ['fighter T100 Last Stand: a killing blow leaves 1 hp', () => a2flag('fighter', 4, 1, s => { s.hero.hp = 1e-6; a2special(s, 1); return [s.hero.dead > 0, s.depth]; }, (on, off) => { assert.deepStrictEqual(on, [false, 17]); assert.deepStrictEqual(off, [true, 16]); }, { vit: 0 })],
  // rogue
  ['rogue T10 Cutpurse: each Backstab pockets gold', () => a2flag('rogue', 0, 2, s => { const g = s.gold; a2ev(s, 0.1); return s.gold - g; }, (on, off) => assert.ok(on > 0 && off === 0))],
  ['rogue T25 Poisoned Blade: +1.5 s of damage over 3 s', () => a2flag('rogue', 1, 1, s => a2dmg(a2ev(s, 3.2), 'backstab'), (on, off) => assert.ok(rel(on / off, 1.5) < 1e-9, on / off))],
  ['rogue T25 Hamstring: the foe swings 30% slower for 3 s', () => a2flag('rogue', 1, 2, s => { a2ev(s, 0.1); s.mon.atkT = 0; DCCore.tick(s, 1); return s.mon.atkT; }, (on, off) => assert.ok(rel(on / off, 0.7) < 1e-9))],
  ['rogue T50 Flurry: three stabs of 1.4 s', () => a2flag('rogue', 2, 1, s => { const ev = a2hits(a2ev(s, 1), 'backstab'); return [ev.length, ev.reduce((a, e) => a + e.dmg, 0)]; },
    (on, off) => { assert.ok(on[0] === 3 && off[0] === 1); assert.ok(rel(on[1] / off[1], 1.4) < 1e-9); })],
  ['rogue T50 Assassinate: held until the foe is below 35%, then x2.5', () => a2flag('rogue', 2, 2, s => { const n = a2casts(a2ev(s, 0.1)).length; s.mon.hp = 0.3 * s.mon.max; const ev = a2ev(s, 0.1); return [n, a2dmg(ev, 'backstab')]; },
    (on, off) => { assert.ok(on[0] === 0 && off[0] === 1 && on[1] > 0 && off[1] === 0); })],
  ['rogue T50 Shadowstep: a killing Backstab refunds 60% of its cooldown', () => a2flag('rogue', 2, 3, s => { const cd = a2sk(s, 'rogue').cd; a2ev(s, 0.1); return s.cd[1] / cd; }, (on, off) => assert.ok(Math.abs(on - 0.4) < 1e-9 && off === 1), { hp: 1 })],
  ['rogue T75 Fence: Pickpocket +1% gold per level', () => a2flag('rogue', 3, 1, s => V.hero(s).goldMult, (on, off) => assert.ok(rel(on / off, 1.75 / 1.375) < 1e-9))],
  ['rogue T100 Death Mark: +15% damage taken for 3 s after a Backstab', () => a2flag('rogue', 4, 1, s => { a2ev(s, 0.1); const a = a2strike(s); DCCore.tick(s, 3); return [a, a2strike(s)]; },
    (on, off) => { assert.ok(rel(on[0] / off[0], 1.15) < 1e-9 && rel(on[1], off[1]) < 1e-9); })],
  ['rogue T100 Thousand Cuts: normal blows ignore Armoured, +40% attack speed', () => a2flag('rogue', 4, 2, s => { s.pT[1] = 0; const ev = a2ev(s, 3).filter(e => e.t === 'hit' && e.src === 'rogue' && !e.skill); return [ev.length, ev[0].dmg]; },
    (on, off) => { assert.ok(on[0] > off[0] * 1.3 && on[1] > off[1] * 4); }, { el: ['armoured'], hp: 1e9 })],
  // cleric
  ['cleric T25 Purify: Hallowed Ground also lifts Bitter Cold\'s regeneration cut and the Curse', () => {
    a2flag('cleric', 1, 1, s => { a2ev(s, 0.1); const mh = V.hero(s).maxHp; s.hero.hp = mh / 2; DCCore.tick(s, 1); return s.hero.hp - mh / 2; }, (on, off) => assert.ok(rel(on / off, 1 / (1 - 4 * 0.12)) < 1e-6, on / off), { depth: 81 });
    a2flag('cleric', 1, 1, s => { a2ev(s, 0.1); return a2kill(s).gold; }, (on, off) => assert.ok(rel(on / off, 1 / 0.75) < 1e-6), { depth: 141 });
  }],
  ['cleric T25 Smite the Dead: each cast smites undead foes', () => {
    a2flag('cleric', 1, 2, s => a2dmg(a2ev(s, 0.1), 'hallow'), (on, off) => assert.ok(on > 0 && off === 0), { depth: 4 });
    a2flag('cleric', 1, 2, s => a2dmg(a2ev(s, 0.1), 'hallow'), (on, off) => assert.ok(on === 0 && off === 0));
  }],
  ['cleric T50 Consecrate: the ground burns 1 s of damage a second', () => a2flag('cleric', 2, 1, s => { const ev = a2ev(s, 7); return [a2hits(ev, 'hallow').length, a2dmg(ev, 'hallow') / V.party(s)[2].dps]; },
    (on, off) => { assert.ok(on[0] === 6 && off[0] === 0 && Math.abs(on[1] - 6) < 1e-6, JSON.stringify(on)); })],
  ['cleric T50 Prayer of Mending: held until the hero is below 60%', () => a2flag('cleric', 2, 2, s => { const a = a2casts(a2ev(s, 0.1)).length; s.hero.hp = V.hero(s).maxHp / 2; return [a, a2casts(a2ev(s, 0.1)).length]; },
    (on, off) => { assert.deepStrictEqual(on, [0, 1]); assert.deepStrictEqual(off, [1, 0]); })],
  ['cleric T50 Sanctuary: no cast; monsters never heal; mending +1%', () => a2flag('cleric', 2, 3, s => {
    s.mon.hp = s.mon.max / 2; const n = a2casts(a2ev(s, 8)).length, mg = s.mon.hp - s.mon.max / 2, mh = V.hero(s).maxHp; s.hero.hp = mh / 2; DCCore.tick(s, 1);
    return [n, mg, (s.hero.hp - mh / 2) / mh]; },
    (on, off) => { assert.ok(on[0] === 0 && off[0] === 1 && on[1] === 0 && off[1] > 0 && Math.abs(on[2] - off[2] - 0.01) < 1e-9); }, { depth: 14 })],
  ['cleric T75 Devotion: mending can reach 5%', () => a2flag('cleric', 3, 1, s => V.hero(s).regenPerSec / V.hero(s).maxHp, (on, off) => assert.ok(Math.abs(on - off - 0.02) < 1e-9, on + ' ' + off), { lv: 500 })],
  ['cleric T75 Warding: each cast wards 10%', () => a2flag('cleric', 3, 2, s => { a2ev(s, 0.1); return s.ward / V.hero(s).maxHp; }, (on, off) => assert.ok(Math.abs(on - 0.1) < 1e-9 && off === 0))],
  ['cleric T100 Resurrection: a fall is not a death', () => a2flag('cleric', 4, 1, s => { s.hero.hp = 1e-6; s.cd[2] = 99; a2special(s, 1); return [s.hero.dead, s.depth]; }, (on, off) => { assert.deepStrictEqual(on, [1, 17]); assert.deepStrictEqual(off, [5, 16]); }, { vit: 0 })],
  // ranger
  ['ranger T25 Scatter: arrows past the kill carry into the next foe', () => a2flag('ranger', 1, 2, s => { a2ev(s, 0.1); const c = s.carry > 0; const ev = a2ev(s, 0.5); return [c, a2dmg(ev, 'volley') > 0, s.carry]; },
    (on, off) => { assert.ok(on[0] && on[1] && !off[0] && !off[1]); }, { hp: 1 })],
  ['ranger T50 Rain of Arrows: a 6 s barrage of 12 arrows; Mark covers it', () => a2flag('ranger', 2, 1, s => { let ev = a2ev(s, 0.1); const now = a2hits(ev, 'volley').length, mk = s.aura.mark; ev = ev.concat(a2ev(s, 6.5));
    return [now, a2hits(ev, 'volley').reduce((a, e) => a + (e.n || 1), 0), mk, a2dmg(ev, 'volley') / V.party(s)[3].dps / (1 + a2sk(s, 'ranger').pow)]; },
    (on, off) => { assert.ok(on[0] === 0 && off[0] === 1 && on[1] === 12 && off[1] === 6 && on[2] === off[2] + 4); assert.ok(Math.abs(on[3] - 4.8) < 1e-6); })],
  ['ranger T50 Sniper: one arrow of 7 s past armour and shields', () => a2flag('ranger', 2, 2, s => { const h = a2hits(a2ev(s, 0.1), 'volley')[0]; return [h.n || 1, h.shield, h.dmg / V.party(s)[3].dps]; },
    (on, off) => { assert.ok(on[0] === 1 && on[1] === 0 && Math.abs(on[2] - 7) < 1e-6 && off[0] === 6 && off[1] > 0); }, { el: ['armoured', 'shielded'], hp: 1e9 })],
  ['ranger T50 Trapper: the foe skips its next swing', () => a2flag('ranger', 2, 3, s => { a2ev(s, 0.1); return !!a2swing(s); }, (on, off) => assert.ok(on === false && off === true))],
  ['ranger T75 Lore: +2% experience per level', () => a2flag('ranger', 3, 1, s => V.hero(s).xpMult, (on, off) => assert.ok(rel(on / off, 2.5 / 1.75) < 1e-9))],
  ['ranger T75 Pack Hunter: Called Shot +75%', () => a2flag('ranger', 3, 2, s => { a2ev(s, 0.1); return V.hero(s).strikeBonus.mult; }, (on, off) => assert.ok(on === 1.75 && off === 1.25))],
  ['ranger T100 Deadeye: normal shots +50% at a marked foe', () => a2flag('ranger', 4, 2, s => { a2ev(s, 0.1); s.pT[3] = 1; return a2ev(s, 0.01, 0.01).find(e => e.t === 'hit' && e.src === 'ranger' && !e.skill).dmg; }, (on, off) => assert.ok(rel(on / off, 1.5) < 1e-9))],
  // wizard
  ['wizard T10 Ignite: +1.5 s of burn over 3 s', () => a2flag('wizard', 0, 1, s => a2dmg(a2ev(s, 3.2), 'fireball'), (on, off) => assert.ok(rel(on / off, 5.5 / 4) < 1e-9))],
  ['wizard T25 Mana Shield: each cast wards 8%', () => a2flag('wizard', 1, 2, s => { a2ev(s, 0.1); return s.ward / V.hero(s).maxHp; }, (on, off) => assert.ok(Math.abs(on - 0.08) < 1e-9 && off === 0))],
  ['wizard T50 Meteor: x2.4 and a 1.5 s stun', () => a2flag('wizard', 2, 1, s => { const d = a2dmg(a2ev(s, 0.1), 'fireball'); const st = s.mon.st; s.mon.atkT = 0; DCCore.tick(s, 1); return [d, st, s.mon.atkT]; },
    (on, off) => { assert.ok(rel(on[0] / off[0], 2.4) < 1e-9 && on[1] === 1.5 && off[1] === 0 && on[2] === 0 && Math.abs(off[2] - 1) < 1e-9); })],
  ['wizard T50 Chain Lightning: three bolts that carry past a kill; no Kindling', () => a2flag('wizard', 2, 2, s => { const ev = a2ev(s, 0.1), h = a2hits(ev, 'fireball')[0]; return [h.n || 1, s.carry > 0, s.aura.warm > 0, a2casts(ev)[0].fx]; },
    (on, off) => { assert.deepStrictEqual(on, [3, true, false, 'lightning']); assert.deepStrictEqual(off, [1, false, true, 'fireball']); }, { hp: 1 })],
  ['wizard T50 Frost Nova: 40% slower swings for 6 s and Chill instead of Kindling', () => a2flag('wizard', 2, 3, s => { const c = a2casts(a2ev(s, 0.1))[0]; const r = [c.fx, s.aura.chill, s.aura.warm > 0]; s.mon.atkT = 0; DCCore.tick(s, 1); return r.concat(s.mon.atkT); },
    (on, off) => { assert.ok(on[0] === 'frost' && on[1] === 6 && !on[2] && Math.abs(on[3] - 0.6) < 1e-9); assert.ok(off[0] === 'fireball' && off[1] === 0 && off[2] && Math.abs(off[3] - 1) < 1e-9); })],
  ['wizard T75 Archmage: x4 against bosses instead of x3', () => {
    a2flag('wizard', 3, 1, s => a2dmg(a2ev(s, 0.1), 'fireball'), (on, off) => assert.ok(rel(on / off, 4 / 3) < 1e-9), { depth: 20, boss: true });
    a2flag('wizard', 3, 1, s => a2dmg(a2ev(s, 0.1), 'fireball'), (on, off) => assert.ok(rel(on, off) < 1e-12));
  }],
  ['wizard T100 Twin Spell: each cast repeats 1 s later at 60%', () => a2flag('wizard', 4, 1, s => { const ev = a2hits(a2ev(s, 1.3), 'fireball'); return [ev.length, ev.reduce((a, e) => a + e.dmg, 0)]; },
    (on, off) => { assert.ok(on[0] === 2 && off[0] === 1 && rel(on[1] / off[1], 1.6) < 1e-9); })],
  ['wizard T100 Time Warp: every other cooldown -2 s per cast', () => a2flag('wizard', 4, 2, s => { s.cd[0] = 5; a2ev(s, 0.1); return s.cd[0]; }, (on, off) => assert.ok(Math.abs(off - on - 2) < 1e-9), { party: { fighter: 1 } })],
  // barbarian
  ['barbarian T10 Thick Skin: +15% guard during Berserk in the front row', () => a2flag('barbarian', 0, 2, s => { a2ev(s, 0.1); return a2swing(s).dmg; }, (on, off) => assert.ok(rel(on / off, (1 - 0.06 - 0.15) / 0.94) < 1e-9))],
  ['barbarian T25 Executioner: a foe below 8% dies to the next blow', () => a2flag('barbarian', 1, 1, s => { s.mon.hp = 0.07 * s.mon.max; s.pT[5] = 1; return a2ev(s, 0.05, 0.05).filter(e => e.t === 'kill').length; }, (on, off) => assert.ok(on === 1 && off === 0))],
  ['barbarian T25 Unstoppable: the hero ignores the Scorching slow during Berserk', () => a2flag('barbarian', 1, 2, s => { a2ev(s, 0.1); s.hero.atkT = 0; DCCore.tick(s, 0.05); return s.hero.atkT; }, (on, off) => assert.ok(rel(on / off, 1 / 0.8) < 1e-9), { depth: 61 })],
  ['barbarian T50 Rampage: no cooldown, Berserk when a foe drops below half', () => a2flag('barbarian', 2, 2, s => { const a = a2casts(a2ev(s, 0.1)).length; s.mon.hp = 0.4 * s.mon.max; const b = a2casts(a2ev(s, 0.3)); return [a, b.length, b.length ? b[0].dur : 0]; },
    (on, off) => { assert.deepStrictEqual(on, [0, 1, 3]); assert.deepStrictEqual(off, [1, 0, 0]); })],
  ['barbarian T50 Earthshaker: a 4 s slam that stuns 1 s', () => a2flag('barbarian', 2, 3, s => { const ev = a2ev(s, 0.1); return [a2dmg(ev, 'rage') > 0, s.mon.st]; }, (on, off) => { assert.deepStrictEqual(on, [true, 1]); assert.deepStrictEqual(off, [false, 0]); })],
  ['barbarian T75 Juggernaut: Rage x2.5', () => a2flag('barbarian', 3, 1, s => { a2ev(s, 0.1); s.pT[5] = 1; return a2ev(s, 0.01, 0.01).find(e => e.t === 'hit' && e.src === 'barbarian').dmg; }, (on, off) => assert.ok(rel(on / off, 1.25) < 1e-9))],
  ['barbarian T75 Warpath: Berserk 50% longer against elites', () => a2flag('barbarian', 3, 2, s => { a2ev(s, 0.1); return s.aura.rage; }, (on, off) => assert.ok(Math.abs(on / off - 1.5) < 1e-9), { el: ['regenerating'] })],
  ['barbarian T100 Titan\'s Grip: +50% damage at all times', () => a2flag('barbarian', 4, 2, s => V.party(s)[5].dps, (on, off) => assert.ok(rel(on / off, 1.5) < 1e-9))],
  // paladin
  ['paladin T10 Retribution: the ward bursts when it fades', () => a2flag('paladin', 0, 2, s => { const ev = a2ev(s, 10.5); return [a2dmg(ev, 'aegis') > 0, a2casts(ev, 'retribution').length]; }, (on, off) => { assert.deepStrictEqual(on, [true, 1]); assert.deepStrictEqual(off, [false, 0]); })],
  ['paladin T25 Smite: each cast smites for 3 s of damage', () => a2flag('paladin', 1, 1, s => a2dmg(a2ev(s, 0.1), 'aegis') / V.party(s)[6].dps, (on, off) => assert.ok(Math.abs(on - 3) < 1e-6 && off === 0))],
  ['paladin T25 Lay on Hands: each cast heals 20%', () => a2flag('paladin', 1, 2, s => { const mh = V.hero(s).maxHp; s.hero.hp = mh / 2; a2ev(s, 0.1); return s.hero.hp / mh; }, (on, off) => assert.ok(Math.abs(on - off - 0.2) < 1e-9))],
  ['paladin T50 Oathbound: a boss appearing sets off Aegis for free', () => a2flag('paladin', 2, 1, s => [s.aura.aegis > 0, s.cd[6]], (on, off) => { assert.deepStrictEqual(on, [true, 0]); assert.deepStrictEqual(off, [false, 0]); }, { depth: 20, boss: true })],
  ['paladin T50 Aura of Protection: no cast; -15% damage taken always', () => a2flag('paladin', 2, 2, s => { s.cd[6] = 99; const d = a2swing(s).dmg; s.cd[6] = 0; return [a2casts(a2ev(s, 0.1)).length, d]; },
    (on, off) => { assert.ok(on[0] === 0 && off[0] === 1 && rel(on[1] / off[1], 0.85) < 1e-9); })],
  ['paladin T50 Divine Shield: immune for the first 2 s of each Aegis', () => a2flag('paladin', 2, 3, s => { a2ev(s, 0.1); const w = s.ward; a2swing(s); const a = s.ward === w; DCCore.tick(s, 2); a2swing(s); return [a, s.ward < w]; },
    (on, off) => { assert.deepStrictEqual(on, [true, true]); assert.deepStrictEqual(off, [false, true]); })],
  ['paladin T75 Devotion: Aura +3% max health per level', () => a2flag('paladin', 3, 1, s => V.hero(s).maxHp, (on, off) => assert.ok(rel(on / off, 3.25 / 2.5) < 1e-6))],
  ['paladin T75 Holy Avenger: +50% against undead', () => {
    a2flag('paladin', 3, 2, s => { s.cd[6] = 99; s.pT[6] = 1; return a2ev(s, 0.01, 0.01).find(e => e.t === 'hit' && e.src === 'paladin').dmg; }, (on, off) => assert.ok(rel(on / off, 1.5) < 1e-9), { depth: 4 });
    a2flag('paladin', 3, 2, s => { s.cd[6] = 99; s.pT[6] = 1; return a2ev(s, 0.01, 0.01).find(e => e.t === 'hit' && e.src === 'paladin').dmg; }, (on, off) => assert.ok(rel(on, off) < 1e-12));
  }],
  // warlock
  ['warlock T25 Unmake: two modifiers suppressed', () => a2flag('warlock', 1, 1, s => { a2ev(s, 0.1); return V.monster(s).suppressed; }, (on, off) => { assert.deepStrictEqual(on, ['armoured', 'regenerating']); assert.deepStrictEqual(off, ['armoured']); }, { el: ['armoured', 'regenerating'] })],
  ['warlock T25 Soul Harvest: +20% experience under the Hex', () => a2flag('warlock', 1, 2, s => { a2ev(s, 0.1); return a2kill(s).xp; }, (on, off) => assert.ok(rel(on / off, 1.2) < 1e-9))],
  ['warlock T50 Siphon: three draining ticks that heal 2% each', () => a2flag('warlock', 2, 1, s => { const mh = V.hero(s).maxHp; s.hero.hp = mh / 2; const ev = a2ev(s, 12); return [a2casts(ev, 'siphon').length, a2dmg(ev, 'hex') / V.party(s)[7].dps, a2sk(s, 'warlock').pow]; },
    (on, off) => { assert.ok(on[0] === 3 && off[0] === 0 && Math.abs(on[1] - (2 * (1 + on[2]) + 1)) < 1e-6 && off[1] === 0, JSON.stringify(on)); })],
  ['warlock T50 Doom: the Hex ends in a 6 s blast', () => a2flag('warlock', 2, 2, s => { const ev = a2ev(s, 12); return [a2casts(ev, 'doom').length, a2dmg(ev, 'hex') / V.party(s)[7].dps]; },
    (on, off) => { assert.ok(on[0] === 1 && Math.abs(on[1] - 6) < 1e-6 && off[0] === 0 && off[1] === 0); })],
  ['warlock T50 Pact: no cast, the Hex always on at half strength, nothing suppressed', () => a2flag('warlock', 2, 3, s => { s.cd[7] = 99; const st = a2strike(s); s.cd[7] = 0; return [a2casts(a2ev(s, 0.1)).length, V.monster(s).suppressed.length, st]; },
    (on, off) => { assert.ok(on[0] === 0 && off[0] === 1 && on[1] === 0 && off[1] === 1); assert.ok(rel(on[2] / off[2], 1 + 0.5 * 0.18) < 1e-9); }, { el: ['regenerating'] })],
  ['warlock T75 Patron\'s Gift: +15% all damage per milestone', () => a2flag('warlock', 3, 1, s => V.hero(s).allDamageMult, (on, off) => assert.ok(rel(on / off, 1.6 / 1.4) < 1e-9))],
  ['warlock T75 Weakness: monsters deal 25% less under the Hex instead of 12%', () => a2flag('warlock', 3, 2, s => { a2ev(s, 0.1); return a2swing(s).dmg; }, (on, off) => assert.ok(rel(on / off, (1 - 0.33) / (1 - 0.2)) < 1e-9))],
  ['warlock T100 Soulfire: the Hex\'s damage bonus x2 against elites', () => a2flag('warlock', 4, 2, s => { s.cd[7] = 99; const a = a2strike(s); s.cd[7] = 0; a2ev(s, 0.1); return a2strike(s) / a; },
    (on, off) => assert.ok(rel(on, 1 + 2 * 0.22) < 1e-9 && rel(off, 1.22) < 1e-9, on + ' ' + off), { el: ['regenerating'] })],
  // row perks that are named flags
  ['perks: Taunt and Beacon work from their rows only', () => {
    const heal = (front) => { const s = a2rig({ party: { paladin: 1 }, front }), mh = V.hero(s).maxHp; s.hero.hp = mh / 2; a2ev(s, 0.1); return s.hero.hp / mh; };
    assert.ok(Math.abs(heal(['fighter', 'rogue', 'barbarian', 'cleric']) - heal(null) - 0.1) < 1e-9, 'Beacon from the back row only');
    const taunt = (front) => { const s = a2rig({ party: { barbarian: 1 }, front }); a2ev(s, 0.1); return a2swing(s).dmg; };
    const g = (front) => { const s = a2rig({ party: { barbarian: 1 }, front }); return 1 - V.hero(s).guard; };
    assert.ok(rel(taunt(null) / g(null), 0.5 * taunt(['fighter', 'rogue', 'cleric', 'paladin']) / g(['fighter', 'rogue', 'cleric', 'paladin'])) < 1e-9, 'Taunt from the front row only');
  }]
];
for (const [name, fn] of A2_FLAGS) test('skills A2 talent: ' + name, fn);

test('skills A2: determinism with every skill casting, and a save mid-fight continues identically', () => {
  const act = (s, i) => {
    DCCore.tick(s, 0.1 + (i % 4) * 0.07);
    if (i % 2 === 0) A.strike(s);
    if (i % 40 === 0) for (const id of PIDS) A.levelParty(s, id, 'max');
    if (i % 25 === 0) DCCore.drainEvents(s);
  };
  const start = (seed) => { const s = strongAt(seed, 60, 1); for (const id of PIDS) { s.party[id] = 125; s.tal[id] = [11, 11, 11, 11, 11]; } s.tal.rogue = [1, 1, 1, 1, 1]; s.tal.wizard = [1, 1, 2, 1, 1]; return s; };
  const run = (seed) => { const s = start(seed); for (let i = 0; i < 1500; i++) act(s, i); return s; };
  const a = run(3), sa = DCCore.save(a);
  assert.strictEqual(sa, DCCore.save(run(3)));
  assert.ok(a.stats.kills > 20, 'it fights: ' + a.stats.kills);
  const s = start(4);
  for (let i = 0; i < 700; i++) act(s, i);
  const t = DCCore.load(ROSTERS, DCCore.save(s));
  for (let i = 700; i < 1400; i++) { act(s, i); act(t, i); }
  assert.strictEqual(DCCore.save(t), DCCore.save(s), 'a reloaded copy plays on identically');
});

test('skills A2: no NaN / Infinity at depths 1, 200 and 2000 with every skill and talent on, weak and godlike', () => {
  for (const depth of [1, 200, 2000]) for (const pick of [1, 2, 3]) for (const god of [false, true]) {
    withBal('eliteChance', 1, () => withBal('eliteMax', 1, () => {
      const s = DCCore.create(ROSTERS, { seed: depth + pick });
      s.maxDepth = depth + 1; s.stats.bestDepth = depth + 1; A.setDepth(s, depth); A.toggleAuto(s, 'descend', false);
      const lv = god ? 15000 : 125;
      for (const id of PIDS) { s.party[id] = lv; s.tal[id] = DCCore.DEFS.talents[id].map(c => Math.min(pick, c.length)); }
      if (god) { s.training.might = 20000; s.training.vitality = 20000; s.hero.lvl = 3000; }
      s.form = { fighter: 1, rogue: 0, cleric: 0, ranger: 0, wizard: 1, barbarian: 0, paladin: 1, warlock: 1 };
      for (let i = 0; i < 400; i++) { DCCore.tick(s, 0.1); if (i % 2 === 0) A.strike(s); if (i % 100 === 0) DCCore.drainEvents(s); }
      assertFinite(s, 'state d' + depth + ' pick ' + pick); assertFinite(allViews(s), 'views', true);
      assertFinite(DCCore.drainEvents(s), 'events');
      const r = DCCore.load(ROSTERS, DCCore.save(s));
      assert.strictEqual(DCCore.save(r), DCCore.save(s), 'round trip d' + depth + ' pick ' + pick + (god ? ' god' : ''));
    }));
  }
});

test('skills A2: a full party at Lv 125 with talents does not slow the simulation much', () => {
  // the same endless fight (no kills, so the work per step is comparable): every blow, swing and cast, skills on / off
  const fight = (skills, tal) => withBal('skills', skills, () => {
    const all = {}, tt = {}; for (const id of PIDS) { all[id] = 125; tt[id] = [tal, tal, tal, tal, tal]; }
    const s = a2rig({ party: all, tal: tt, hp: 1e300, vit: 5000 });
    s.hero.atkT = 0; s.pT = s.pT.map(() => 0); s.mon.atkT = 0;
    DCCore.tick(s, 0.1); // (warm-up)
    const t = ms(() => { for (let i = 0; i < 20000; i++) { DCCore.tick(s, 0.1); s.hero.hp = 1e30; if (i % 100 === 0) DCCore.drainEvents(s); } });
    return { t, casts: s.stats.time };
  });
  const off = fight(0, 0), on1 = fight(1, 1), on2 = fight(1, 2);
  console.log('       (20000 steps of one endless fight: ' + off.t.toFixed(0) + ' ms off, ' + on1.t.toFixed(0) + ' / ' + on2.t.toFixed(0) + ' ms with all eight casting)');
  // (most of the difference is computeStats() re-resolving talents after each tick's dirty(), and the extra blows)
  assert.ok(on1.t < off.t * 3 + 50 && on2.t < off.t * 3 + 50, 'skills cost: ' + on1.t + ', ' + on2.t + ' vs ' + off.t);

});

// ============================================================ v4: the Camp
const CAMP_IDS = ['forge', 'tavern', 'library', 'shrine', 'storehouse', 'apothecary', 'watchtower'];
const CB = DCCore.DEFS.balance.camp;
// a fresh state with the given building levels (the stats cache follows at once: tick(1e-9) only dirties)
function camped(lv, seed) {
  const s = DCCore.create(ROSTERS, { seed: seed || 11 });
  Object.assign(s.camp.lv, lv || {}); DCCore.tick(s, 1e-9);
  return s;
}
function setCamp(s, lv) { Object.assign(s.camp.lv, lv); DCCore.tick(s, 1e-9); }
function campRow(s, id) { return V.camp(s).rows.find(r => r.id === id); }
function finishJob(s) { while (s.camp.job) DCCore.tick(s, Math.min(30, s.camp.job.t + 0.05)); }

test('camp: DEFS, the empty camp, view shape, tiers, rising cost and time curves', () => {
  assert.deepStrictEqual(DCCore.DEFS.camp.map(b => b.id), CAMP_IDS);
  for (const b of DCCore.DEFS.camp) {
    assert.ok(b.name && b.desc && b.max === 10 && b.mats.length === 2 && b.mats[0] !== b.mats[1] && Array.isArray(b.perks), b.id);
    for (const m of b.mats) assert.ok(['ore', 'fish', 'logs', 'herbs'].includes(m));
    for (const p of b.perks) assert.ok(p.level >= 1 && p.level <= 10 && p.text);
  }
  assert.deepStrictEqual([0, 1, 3, 4, 7, 8, 10].map(DCCore.campTier), [0, 1, 1, 2, 2, 3, 3]);
  const s = DCCore.create(ROSTERS, { seed: 1 });
  assert.deepStrictEqual(s.camp, { lv: { forge: 0, tavern: 0, library: 0, shrine: 0, storehouse: 0, apothecary: 0, watchtower: 0 }, job: null });
  const c = V.camp(s);
  assert.strictEqual(c.busy, null); assert.strictEqual(c.built, 0); assert.strictEqual(c.total, 70); assert.strictEqual(c.standing, 0); assert.strictEqual(c.count, 7);
  assert.deepStrictEqual(c.rows.map(r => r.id), CAMP_IDS);
  for (const r of c.rows) {
    assert.ok(r.level === 0 && r.maxLevel === 10 && !r.maxed && r.tier === 0 && !r.building && r.timeLeft === 0 && r.buildTime === CB.time);
    assert.ok(!r.affordable && !r.canBuild && /^Not enough /.test(r.whyNot) && r.effectText && r.nextText && r.perks.every(p => !p.reached));
    const def = DCCore.DEFS.camp.find(b => b.id === r.id);
    assert.deepStrictEqual(r.cost.map(x => x.k), def.mats, 'primary first');
    assert.ok(r.cost[0].n > r.cost[1].n && r.cost.every(x => x.have === 0 && x.ok === false && x.name));
  }
  // curves: primary > secondary, both rising; time rising from 30 s to a few hours
  const t = DCCore.create(ROSTERS, { seed: 1 }); let lastP = 0, lastT = 0;
  for (let l = 0; l < 10; l++) {
    t.camp.lv.forge = l; const r = campRow(t, 'forge');
    assert.ok(r.cost[0].n > lastP && r.cost[0].n > r.cost[1].n && r.buildTime > lastT, 'level ' + (l + 1));
    lastP = r.cost[0].n; lastT = r.buildTime;
  }
  assert.ok(lastT >= 3 * 3600 && lastT <= 5 * 3600, 'level 10 takes ' + lastT + ' s');
  t.camp.lv.forge = 10; const mx = campRow(t, 'forge');
  assert.ok(mx.maxed && mx.whyNot === 'Fully built' && mx.cost.length === 0 && mx.buildTime === 0 && mx.nextText === '' && mx.tier === 3 && !mx.canBuild);
  assert.ok(mx.perks.every(p => p.reached));
  assertFinite(c, 'camp view');
});

test('camp: build pays at the start, one job at a time, cancel refunds in full; refusals and events', () => {
  const s = DCCore.create(ROSTERS, { seed: 2 });
  A.toggleAuto(s, 'descend', false);
  assert.strictEqual(A.build(s, 'forge'), false, 'nothing to build with');
  assert.strictEqual(A.build(s, 'nope'), false); assert.strictEqual(A.cancelBuild(s), false, 'no job');
  fill(s, 1000); DCCore.drainEvents(s);
  const r0 = campRow(s, 'forge'), cost = r0.cost;
  assert.ok(r0.affordable && r0.canBuild && r0.whyNot === null);
  assert.strictEqual(A.build(s, 'forge'), true);
  assert.strictEqual(s.mats.ore, 1000 - cost[0].n); assert.strictEqual(s.mats.logs, 1000 - cost[1].n);
  assert.deepStrictEqual(s.camp.job, { id: 'forge', t: CB.time, T: CB.time });
  let ev = DCCore.drainEvents(s).filter(e => e.t.startsWith('camp'));
  assert.deepStrictEqual(ev, [{ t: 'campStart', id: 'forge', name: 'Forge', level: 1, time: CB.time }]);
  const c = V.camp(s);
  assert.deepStrictEqual(c.busy, { id: 'forge', name: 'Forge', level: 1, left: CB.time, total: CB.time, progress: 0 });
  assert.ok(c.rows.every(r => !r.canBuild && r.whyNot === 'Builders are busy'));
  assert.ok(c.rows[0].building && c.rows[0].timeLeft === CB.time && c.rows.slice(1).every(r => !r.building));
  assert.strictEqual(A.build(s, 'tavern'), false, 'one job at a time'); assert.strictEqual(A.build(s, 'forge'), false);
  // half way, then cancel: everything back, nothing built
  DCCore.tick(s, CB.time / 2);
  assert.ok(Math.abs(V.camp(s).busy.progress - 0.5) < 1e-6);
  const ore1 = s.mats.ore, logs1 = s.mats.logs; // (Mining kept digging meanwhile)
  assert.strictEqual(A.cancelBuild(s), true);
  assert.strictEqual(s.mats.ore, ore1 + cost[0].n); assert.strictEqual(s.mats.logs, logs1 + cost[1].n);
  assert.strictEqual(s.camp.job, null); assert.strictEqual(s.camp.lv.forge, 0);
  assert.deepStrictEqual(DCCore.drainEvents(s).filter(e => e.t.startsWith('camp')), [{ t: 'campCancel', id: 'forge' }]);
  // build to the end: done event, level 1, the next level costs more and takes longer
  assert.strictEqual(A.build(s, 'forge'), true);
  for (let i = 0; i < CB.time - 1; i++) DCCore.tick(s, 1);
  assert.ok(s.camp.job && s.camp.lv.forge === 0, 'not quite yet');
  DCCore.tick(s, 1.5);
  assert.strictEqual(s.camp.job, null); assert.strictEqual(s.camp.lv.forge, 1);
  ev = DCCore.drainEvents(s).filter(e => e.t.startsWith('camp'));
  assert.deepStrictEqual(ev.slice(-1), [{ t: 'campDone', id: 'forge', name: 'Forge', level: 1 }]);
  const r1 = campRow(s, 'forge');
  assert.ok(r1.level === 1 && r1.tier === 1 && r1.cost[0].n > cost[0].n && r1.buildTime > CB.time);
  // short of the secondary material: named
  const p = DCCore.create(ROSTERS, { seed: 2 }); p.mats.ore = 100;
  assert.strictEqual(campRow(p, 'forge').whyNot, 'Not enough logs'); assert.strictEqual(A.build(p, 'forge'), false);
  // max level
  const m = camped({ shrine: 10 }); fill(m, 1e6);
  assert.strictEqual(A.build(m, 'shrine'), false, 'fully built'); assert.strictEqual(A.build(m, 'library'), true);
  // view.bulk(kind 'camp')
  const b = V.bulk(m, 'camp', 'tavern', 1);
  assert.strictEqual(b.count, 1); assert.strictEqual(b.affordable, true); assert.deepStrictEqual(Object.keys(b.cost), ['fish', 'herbs']);
  assert.strictEqual(V.bulk(m, 'camp', 'shrine', 1).count, 0); assert.strictEqual(V.bulk(m, 'camp', 'nope', 1).count, 0);
  assertFinite(s, 'state'); assertFinite(allViews(s), 'views', true);
});

test('camp: the construction timer across step, catch-up and offline (finishing mid-span), at full rate', () => {
  const mk = () => { const s = camped({ library: 2 }, 5); A.toggleAuto(s, 'descend', false); fill(s, 1000); assert.strictEqual(A.build(s, 'library'), true); DCCore.drainEvents(s); return s; };
  const T = mk().camp.job.T;
  assert.strictEqual(T, Math.round(CB.time * Math.pow(CB.timeGrowth, 2)));
  // live: whole seconds
  const a = mk(); for (let i = 0; i < T + 1; i++) DCCore.tick(a, 1);
  assert.strictEqual(a.camp.lv.library, 3); assert.strictEqual(a.camp.job, null);
  // catch-up: the job ends inside a 10x span; the catchup event lists it, no campDone event
  const b = mk(); DCCore.tick(b, T * 10);
  assert.strictEqual(b.camp.lv.library, 3); assert.strictEqual(b.camp.job, null);
  const ev = DCCore.drainEvents(b);
  assert.strictEqual(ev.length, 1); assert.deepStrictEqual(ev[0].camp, [{ id: 'library', level: 3 }]);
  // catch-up shorter than the job: the timer runs down by exactly the span
  const c = mk(); DCCore.tick(c, 31);
  assert.ok(Math.abs(c.camp.job.t - (T - 31)) < 1e-6 && c.camp.lv.library === 2); assert.deepStrictEqual(DCCore.drainEvents(c)[0].camp, []);
  // offline: real seconds at full rate (not scaled by the 50% efficiency), silent, listed in the summary
  const d = mk(), sum = DCCore.applyOffline(d, T + 5);
  assert.strictEqual(sum.efficiency, 0.5); assert.deepStrictEqual(sum.camp, [{ id: 'library', level: 3 }]);
  assert.strictEqual(d.camp.lv.library, 3); assert.strictEqual(d.events.length, 0);
  const e = mk(), se = DCCore.applyOffline(e, T / 2);
  assert.ok(Math.abs(e.camp.job.t - T / 2) < 1e-6); assert.deepStrictEqual(se.camp, []);
  // the offline cap limits it too
  const f = camped({ library: 9 }, 5); fill(f, 1e6); A.build(f, 'library');
  const Tf = f.camp.job.T, BALc = DCCore.DEFS.balance, oc = BALc.offlineCap;
  let sf; BALc.offlineCap = 3600; try { sf = DCCore.applyOffline(f, 7 * 86400); } finally { BALc.offlineCap = oc; }
  assert.ok(sf.capped && sf.seconds === 3600 && Math.abs(f.camp.job.t - (Tf - 3600)) < 1e-6, 'the job ran for the capped hour only');
  // the bonus counts for the rest of the span: an Insight-free xp gain is larger when the Library ends early in it
  const g = mk(), h = DCCore.create(ROSTERS, { seed: 5 });
  setCamp(h, { library: 2 }); A.toggleAuto(h, 'descend', false); fill(h, 1000); // same state, no job (stays at 2)
  const sg = DCCore.applyOffline(g, 3600), sh = DCCore.applyOffline(h, 3600);
  assert.ok(sg.xp > sh.xp * 1.02, 'library 3 for most of the hour: ' + sg.xp + ' vs ' + sh.xp);
  // a Storehouse finishing mid-span: offline trade output is split at the moment it ends (= live play, step by step)
  const mkS = () => { const x = camped({}, 6); A.toggleAuto(x, 'descend', false); A.setTrade(x, 'foraging'); x.mats.logs = 100; x.mats.ore = 100; assert.strictEqual(A.build(x, 'storehouse'), true); return x; };
  const st = mkS(), lv = mkS(), nj = camped({}, 6); A.toggleAuto(nj, 'descend', false); A.setTrade(nj, 'foraging');
  const sst = DCCore.applyOffline(st, 600); DCCore.applyOffline(nj, 600);
  for (let i = 0; i < 6000; i++) DCCore.tick(lv, 0.1);
  assert.ok(Math.abs(st.mats.herbs - lv.mats.herbs) < 1e-3, 'offline ' + st.mats.herbs + ' vs live ' + lv.mats.herbs);
  assert.ok(st.mats.herbs > nj.mats.herbs * (1 + CB.store * 0.8), 'more than without the Storehouse: ' + st.mats.herbs + ' vs ' + nj.mats.herbs);
  assert.deepStrictEqual(sst.camp, [{ id: 'storehouse', level: 1 }]);
});

test('camp: every building changes the number it claims (live, in the views and in estimate())', () => {
  const AN = DCCore._analytic;
  // Forge: reforge cost -5% per level (rounded up, at least 1); +1 maximum at levels 5 and 10
  for (const fl of [0, 4, 5, 10]) {
    const s = camped({ forge: fl }), w = giveItem(s, 'weapon', 2, 40); A.equip(s, w.id); s.shards = 1e9;
    const base = Math.ceil(4 * (1 + 40 / 25)), iv = V.gear(s).find(g => g.slot === 'weapon').item;
    assert.strictEqual(iv.reforgeCost, fl ? Math.max(1, Math.ceil(4 * (1 + 40 / 25) * (1 - CB.forge * fl))) : base, 'forge ' + fl);
    assert.strictEqual(A.reforge(s, 'weapon'), true); assert.strictEqual(s.shards, 1e9 - iv.reforgeCost);
    while (A.reforge(s, 'weapon')) { /* to the cap */ }
    assert.strictEqual(s.gear.weapon.up, 10 + (fl >= 5 ? 1 : 0) + (fl >= 10 ? 1 : 0)); assert.strictEqual(V.gear(s).find(g => g.slot === 'weapon').item.maxUp, s.gear.weapon.up);
  }
  // Tavern: companion costs -3% per level, in the view, the bulk preview and what levelParty takes
  for (const tl of [0, 5]) {
    const s = camped({ tavern: tl }); s.gold = 1e6;
    const row = V.party(s)[0], expect = Math.ceil(80 * Math.pow(1.07, 0) * (1 - CB.tavern * tl));
    assert.strictEqual(row.cost, tl ? expect : 80); assert.strictEqual(V.bulk(s, 'party', 'fighter', 1).cost, row.cost);
    assert.strictEqual(A.levelParty(s, 'fighter', 1), true); assert.strictEqual(s.gold, 1e6 - row.cost);
  }
  // Library: +4% hero xp per level (view and estimate), respec -6% per level, free at 10
  {
    const s0 = camped({}), s5 = camped({ library: 5 }), s10 = camped({ library: 10 });
    assert.ok(Math.abs(V.hero(s5).xpMult / V.hero(s0).xpMult - (1 + 5 * CB.library)) < 1e-9);
    const e0 = AN.estimate(s0, 3, AN.stats(s0), false), e5 = AN.estimate(s5, 3, AN.stats(s5), false);
    assert.ok(Math.abs(e5.xp / e0.xp - (1 + 5 * CB.library)) < 1e-9, 'estimate xp');
    for (const s of [s0, s5, s10]) { s.party.fighter = 12; s.tal.fighter[0] = 1; DCCore.tick(s, 1e-9); }
    const r0 = V.talents(s0, 'fighter').respecCost, r5 = V.talents(s5, 'fighter').respecCost, r10 = V.talents(s10, 'fighter').respecCost;
    assert.strictEqual(r5, Math.ceil(r0 * (1 - 5 * CB.libraryRespec))); assert.strictEqual(r10, 0);
    s10.gold = 0; assert.strictEqual(A.pickTalent(s10, 'fighter', 0, 2), true, 'free at 10'); assert.strictEqual(s10.gold, 0);
    const t10 = V.talents(s10, 'fighter').tiers[0]; assert.ok(t10.free && t10.cost === 0);
  }
  // Shrine: +3% runes before rounding down; view.prestige and ascend() agree
  for (const sl of [0, 7]) {
    const s = camped({ shrine: sl }); s.maxDepth = 81; s.stats.bestDepth = 81;
    const raw = 4 + Math.pow(50, 0.85), p = V.prestige(s);
    assert.strictEqual(p.runesNow, Math.floor(raw * (1 + CB.shrine * sl)));
    assert.ok(p.runesNext > p.runesNow && p.nextAt > 80);
    s.maxDepth = p.nextAt + 1; assert.strictEqual(V.prestige(s).runesNow, p.runesNext, 'nextAt is where runesNext is paid');
    s.maxDepth = 81; const had = s.runes; assert.strictEqual(A.ascend(s), true); assert.strictEqual(s.runes - had, p.runesNow);
  }
  // Storehouse: +5% trade materials (rates, live output, offline) and +30 min offline cap
  {
    const s0 = camped({}), s4 = camped({ storehouse: 4 });
    for (const s of [s0, s4]) { A.toggleAuto(s, 'descend', false); A.setTrade(s, 'fishing'); }
    const m = (s) => V.trades(s).rows.find(r => r.id === 'fishing').matPerMin;
    assert.ok(Math.abs(m(s4) / m(s0) - (1 + 4 * CB.store)) < 1e-9); assert.strictEqual(V.workshop(s4).mats.find(x => x.id === 'fish').perMin, m(s4));
    for (let i = 0; i < 300; i++) { DCCore.tick(s0, 1); DCCore.tick(s4, 1); }
    assert.ok(Math.abs(s4.mats.fish / s0.mats.fish - (1 + 4 * CB.store)) < 1e-6, 'live');
    assert.strictEqual(V.offline(s4).cap - V.offline(s0).cap, 4 * CB.storeCap);
    assert.ok(V.runes(s4).rows.find(r => r.id === 'void').effectText.startsWith(DCCore.formatTime(12 * 3600 + 4 * CB.storeCap)));
    const o0 = camped({}), o4 = camped({ storehouse: 4 });
    const a0 = DCCore.applyOffline(o0, 20 * 3600), a4 = DCCore.applyOffline(o4, 20 * 3600);
    assert.strictEqual(a4.seconds - a0.seconds, 4 * CB.storeCap); assert.strictEqual(a0.seconds, 12 * 3600);
  }
  // Apothecary: potion duration +8% per level (drink, views, load clamp); the perk is checked below
  {
    const s = camped({ apothecary: 3 }); s.potions.might = 2; A.drink(s, 'might');
    const T = 600 * (1 + 3 * CB.apoth);
    assert.ok(Math.abs(s.buffs.might.t - T) < 1e-9); assert.ok(Math.abs(V.buffs(s)[0].duration - T) < 1e-9);
    assert.ok(Math.abs(V.workshop(s).potions[0].duration - T) < 1e-9); assert.ok(V.workshop(s).recipes[0].desc.includes(DCCore.formatTime(T)));
    const j = JSON.parse(DCCore.save(s)); j.buffs.might.t = 1e9;
    assert.ok(Math.abs(DCCore.load(ROSTERS, j).buffs.might.t - T) < 1e-9, 'a loaded buff is clamped to the longer duration');
  }
  // Watchtower: elites wait +3 s per level and pay +4% per level (live and estimate); level 10 raises the chance cap
  {
    const s0 = camped({}, 21), s6 = camped({ watchtower: 6 }, 21);
    for (const s of [s0, s6]) { s.gold = 1e12; A.buyTraining(s, 'might', 150); A.buyTraining(s, 'vitality', 150); s.maxDepth = 40; A.setDepth(s, 40); A.toggleAuto(s, 'descend', false); }
    assert.strictEqual(V.monster(s6).fleeTime, 45 + 6 * CB.watch);
    const killsOf = (s) => { let g = null, sp = null; for (let i = 0; i < 20000 && (g === null || sp === null); i++) { DCCore.tick(s, 0.05);
      for (const e of DCCore.drainEvents(s)) { if (e.t === 'spawn' && e.elite && sp === null) sp = s.mon.tl; if (e.t === 'kill' && e.elite && g === null) g = e.gold / V.hero(s).goldMult; } } return { g, sp }; };
    const k0 = killsOf(s0), k6 = killsOf(s6);
    assert.ok(Math.abs(k0.sp - 45) < 1e-9 && Math.abs(k6.sp - (45 + 6 * CB.watch)) < 1e-9, 'flee timer at spawn');
    assert.ok(Math.abs(k6.g / k0.g - (1 + 6 * CB.watchReward)) < 1e-9, 'elite gold ' + k0.g + ' / ' + k6.g);
    const e0 = AN.estimate(s0, 40, AN.stats(s0), false), e6 = AN.estimate(s6, 40, AN.stats(s6), false);
    assert.ok(e6.gold > e0.gold && e6.xp > e0.xp, 'estimate pays elites more');
    const d = 600, w9 = camped({ watchtower: 9 }), w10 = camped({ watchtower: 10 });
    for (const s of [w9, w10]) { s.gold = 1e300; A.buyTraining(s, 'might', 3000); A.buyTraining(s, 'vitality', 3000); s.maxDepth = d; A.setDepth(s, d); }
    assert.strictEqual(AN.estimate(w9, d, AN.stats(w9), false).elite, 0.20); assert.ok(Math.abs(AN.estimate(w10, d, AN.stats(w10), false).elite - 0.25) < 1e-12);
  }
});

test('camp: Apothecary level 5 - a quarter of the potions come in pairs, seeded (same seed, same pairs)', () => {
  const brew = (seed, lv) => { const s = camped({ apothecary: lv }, seed); fill(s, 1e5); DCCore.drainEvents(s); s.evs = [];
    for (let i = 0; i < 400; i++) { A.craft(s, 'might', 1); s.evs.push(...DCCore.drainEvents(s)); } return s; };
  const a = brew(3, 5), b = brew(3, 5), c = brew(4, 5), n = brew(3, 4);
  assert.strictEqual(n.potions.might, 400, 'below level 5: one each');
  assert.ok(a.potions.might > 400 + 60 && a.potions.might < 400 + 140, 'about 25% extra: ' + a.potions.might);
  assert.strictEqual(a.potions.might, b.potions.might); assert.strictEqual(a.rng, b.rng); assert.notStrictEqual(a.potions.might, c.potions.might);
  assert.strictEqual(a.stats.crafted, 400, 'crafted counts the brews');
  const ev = a.evs.filter(e => e.t === 'craft');
  assert.strictEqual(ev.reduce((x, e) => x + e.n, 0), a.potions.might); assert.ok(ev.some(e => e.extra === 1 && e.n === 2) && ev.some(e => e.extra === 0 && e.n === 1));
  assert.ok(V.workshop(a).recipes.find(r => r.id === 'might').desc.includes('second one'));
  const g = brew(3, 5); fill(g, 100); A.craft(g, 'ruby1', 3); assert.strictEqual(g.gems.ruby[0], 3, 'gems never double');
});

test('camp: kept through Ascend (levels and a running job); the Tavern brings 2 / 4 / 6 companions hired at level 1', () => {
  for (const [tl, n] of [[0, 0], [2, 0], [3, 2], [6, 4], [9, 6], [10, 6]]) {
    const s = camped({ tavern: tl, forge: 3 }); fill(s, 1e5); A.build(s, 'shrine');
    s.maxDepth = 46; s.stats.bestDepth = 46; s.gold = 1e9; for (const p of DCCore.DEFS.party) A.levelParty(s, p.id, 30);
    const job = JSON.stringify(s.camp.job);
    assert.strictEqual(A.ascend(s), true);
    assert.strictEqual(s.camp.lv.tavern, tl); assert.strictEqual(s.camp.lv.forge, 3); assert.strictEqual(JSON.stringify(s.camp.job), job);
    const lv = DCCore.DEFS.party.map(p => s.party[p.id]);
    assert.deepStrictEqual(lv, DCCore.DEFS.party.map((p, i) => i < n ? 1 : 0), 'tavern ' + tl);
    assert.ok(V.hero(s).totalDps > 0 && s.hero.hp === V.hero(s).maxHp);
    DCCore.tick(s, 5); assertFinite(s, 'after ascend');
  }
});

test('camp: a v3 save loads into v4 with an empty camp; garbage camp data is repaired; round trips are stable', () => {
  const v3 = JSON.parse(MID); delete v3.camp; v3.v = 3;
  const s = DCCore.load(ROSTERS, JSON.stringify(v3));
  assert.strictEqual(s.loadError, null); assert.strictEqual(s.v, 4); assert.strictEqual(DCCore.VERSION, 4);
  assert.ok(Object.values(s.camp.lv).every(v => v === 0) && s.camp.job === null && Object.keys(s.camp.lv).length === 7);
  assert.strictEqual(s.gold, v3.gold); assertFinite(allViews(s), 'views', true);
  // a real camp survives the trip, job and all
  fill(s, 1e4); setCamp(s, { forge: 4, watchtower: 2 }); A.build(s, 'tavern'); DCCore.tick(s, 7);
  const txt = DCCore.save(s), r = DCCore.load(ROSTERS, txt);
  assert.strictEqual(DCCore.save(r), txt); assert.deepStrictEqual(r.camp, s.camp);
  // hostile camp fields
  for (const bad of [null, 'x', 5, [], { lv: 'x', job: 7 }, { lv: { forge: -3, tavern: 99, library: 2.7, shrine: 'x', bogus: 5, storehouse: NaN }, job: { id: 'tavern', t: 1e9, T: -1 } },
    { lv: { forge: 10 }, job: { id: 'forge', t: 5 } }, { lv: {}, job: { id: 'bogus', t: 5 } }, { lv: {}, job: { id: 'shrine', t: -5 } }, { lv: {}, job: { id: 'shrine' } }]) {
    const o = JSON.parse(txt); o.camp = bad;
    const h = DCCore.load(ROSTERS, o);
    assert.strictEqual(h.loadError, null);
    assert.deepStrictEqual(Object.keys(h.camp.lv), CAMP_IDS);
    assert.ok(Object.values(h.camp.lv).every(v => Number.isInteger(v) && v >= 0 && v <= 10), JSON.stringify(h.camp));
    const j = h.camp.job;
    if (j) { assert.ok(CAMP_IDS.includes(j.id) && h.camp.lv[j.id] < 10 && j.t >= 0 && j.t <= j.T && j.T > 0, JSON.stringify(j)); }
    DCCore.tick(h, 2); assertFinite(h, 'state'); assertFinite(allViews(h), 'views', true);
    assert.strictEqual(DCCore.save(DCCore.load(ROSTERS, DCCore.save(h))), DCCore.save(h));
  }
  const h = DCCore.load(ROSTERS, Object.assign(JSON.parse(txt), { camp: { lv: { forge: -3, tavern: 99, library: 2.7 }, job: { id: 'tavern', t: 1e9 } } }));
  assert.strictEqual(h.camp.lv.forge, 0); assert.strictEqual(h.camp.lv.tavern, 10); assert.strictEqual(h.camp.lv.library, 2); assert.strictEqual(h.camp.job, null, 'no job past level 10');
  const k = DCCore.load(ROSTERS, Object.assign(JSON.parse(txt), { camp: { lv: { shrine: 4 }, job: { id: 'shrine', t: 1e9, T: 3 } } }));
  assert.strictEqual(k.camp.job.T, Math.round(CB.time * Math.pow(CB.timeGrowth, 4))); assert.strictEqual(k.camp.job.t, k.camp.job.T, 'clamped to the level\'s time');
  // an item reforged past +10 keeps it only with the Forge that allows it
  const it = JSON.parse(txt); const slot = Object.keys(it.gear).find(x => it.gear[x]); it.gear[slot].up = 12;
  assert.strictEqual(DCCore.load(ROSTERS, it).gear[slot].up, 10);
  it.camp = { lv: { forge: 10 }, job: null }; assert.strictEqual(DCCore.load(ROSTERS, it).gear[slot].up, 12);
});

test('camp: determinism - the same seed and the same building gives the same game (live and offline)', () => {
  const run = (seed) => { const s = DCCore.create(ROSTERS, { seed }); fill(s, 500); setCamp(s, { watchtower: 7, apothecary: 5, storehouse: 3 });
    A.build(s, 'forge'); script(s, 1500); A.cancelBuild(s); A.build(s, 'library'); for (let i = 0; i < 60; i++) A.craft(s, 'vigour'); DCCore.applyOffline(s, 5000); script(s, 300); return DCCore.save(s); };
  assert.strictEqual(run(9), run(9)); assert.notStrictEqual(run(9), run(10));
});

test('camp: achievements - first building, every building, a building at level 10', () => {
  const s = camped({}); fill(s, 1e6); A.toggleAuto(s, 'descend', false); DCCore.drainEvents(s);
  const has = (id) => !!s.ach[id];
  A.build(s, 'forge'); finishJob(s);
  assert.ok(has('camp_1') && !has('camp_all') && !has('camp_max'));
  assert.ok(DCCore.drainEvents(s).some(e => e.t === 'achievement' && e.id === 'camp_1'));
  setCamp(s, { tavern: 1, library: 1, shrine: 1, storehouse: 1, apothecary: 9 }); A.build(s, 'watchtower'); finishJob(s);
  assert.ok(has('camp_all') && !has('camp_max')); assert.strictEqual(V.camp(s).standing, 7);
  A.build(s, 'apothecary'); DCCore.tick(s, 1e9 / 1e3); // finished inside a catch-up
  assert.strictEqual(s.camp.lv.apothecary, 10); assert.ok(has('camp_max'));
  const ach = V.achievements(s).filter(a => a.id.startsWith('camp_'));
  assert.strictEqual(ach.length, 3); assert.ok(ach.every(a => a.done && a.bonusText));
});

test('camp: no measurable per-tick work - a running job and a built camp cost about what an empty one does', () => {
  const rig = (lv, job) => { const s = DCCore.load(ROSTERS, MID); setCamp(s, lv); fill(s, 1e6); if (job) A.build(s, 'library'); return s; };
  const time = (s) => { DCCore.tick(s, 0.1); return ms(() => { for (let i = 0; i < 20000; i++) { DCCore.tick(s, 0.1); if (i % 100 === 0) DCCore.drainEvents(s); } }); };
  const full = { forge: 8, tavern: 8, library: 5, shrine: 8, storehouse: 8, apothecary: 8, watchtower: 8 };
  const t0 = Math.min(time(rig({}, false)), time(rig({}, false))), t1 = Math.min(time(rig(full, true)), time(rig(full, true)));
  console.log('       (20000 steps: ' + t0.toFixed(0) + ' ms with an empty camp, ' + t1.toFixed(0) + ' ms with a built camp and a job running)');
  assert.ok(t1 < t0 * 1.5 + 30, t1 + ' vs ' + t0);
});


console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
