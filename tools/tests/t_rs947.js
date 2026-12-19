// RS-947: Hell. The volcano's crater is the Hellmouth (hellApproach, a dialog); down it Hell is a site of its own (siteKind 'hell', slot MAX_SITE_SLOT + 2,
// six circles from about level 100, demons and the undead of HELL_SKIN); at the bottom Orcus (the ORC figure, level 126, three blows, raises the dead);
// cast down, he drops the Wand of Orcus (a Unique staff, his alone, held in one hand as his wand), and Hell stays where it was
module.exports = async page=>{ page.setDefaultTimeout(0); const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const r = await page.evaluate(()=>{ const out = {};
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing');
    const lm = hellLm(); out.volcano = !!lm;
    if (lm){ G.gameMode = 0; G.owPos.x = lm.x; G.owPos.y = lm.y + 6; out.near = !!hellNear(); G.owPos.y = lm.y + 5; out.asked = hellApproach() && G.ui==='wevent' && G.wevDlg.title==='The Hellmouth'; setUi('playing');
      out.again = hellApproach(true); hellApproach.t = performance.now(); setUi('playing'); hellApproach(true); out.quiet = G.ui!=='wevent'; setUi('playing'); }
    const ex = lm ? lm.x : G.owPos.x, ey = lm ? lm.y : G.owPos.y, t0 = G.ow.map[ex][ey];
    G.gameMode = 0; G.pendingDungeon = { x:ex, y:ey }; G.pendingDungeonModifier = null; G.pendingHell = 1; enterDungeonConfirm(true);
    out.kind = G.siteKind; out.slot = G.dungeonSlot===MAX_SITE_SLOT + 2; out.max = G.dungeonMaxDepth; out.cb1 = floorCb(1); out.cb5 = floorCb(5);
    out.mons = [...new Set(G.mon.filter(m=>m.alive).map(m=>m.nm))]; out.inSkin = out.mons.every(n=>HELL_SKIN.some(e=>n.toLowerCase().includes(e.nm)) || /summoned|risen|champion|rat|treasure/.test(n.toLowerCase()));
    loadLevel(HELL_CIRCLES, false); const b = G.mon[G.bossIdx]; out.boss = b ? { nm:b.nm, orcus:!!b.orcus, hp:b.maxHp, cb:b.cb, sz:monSizeK(b), ai:monAi(b).role, pt:monsterPortraitFor(b.nm, b.undead)===MONSTER_PORTRAITS['orcus'] } : null;
    const inv0 = G.player.inventory ? G.player.inventory.length : 0; G.player.orcusSlain = 0; b.hp = 0; bossDefeated();
    const w = (G.victoryLoot||[]).find(i=>i.orcWand); out.wand = w ? { nm:w.nm, q:w.quality, uid:w.uniqueId, staff:!!w.rsStaff, aff:(w.aff||[]).length } : null;
    out.slain = G.player.orcusSlain; out.stays = G.ow.map[ex][ey]===t0; out.roll = Array.from({ length:400 }, ()=>rollUnique('weapon')).every(id=>id!==ORCUS_UID);
    G.gear.weapon = w; const pt = rsPlayerLook(), e = m3dInstance({}, pt); let wd = false; if (e.rig.weapon) e.rig.weapon.traverse(q=>{ if (q.userData.part==='wand') wd = true; });
    out.held = { orcWand:!!pt.o.orcWand, wand:wd, two:!!e.rig.twoHand };
    return out; });
  const A = (c, m)=>{ if (!c) throw new Error(m + ' :: ' + JSON.stringify(r)); };
  if (r.volcano) A(r.near && r.asked && r.again && r.quiet, 'the volcano asks you down the Hellmouth, and its slopes not at every step');
  A(r.kind==='hell' && r.slot && r.max===6, 'Hell is its own site, six circles deep, on its own slot'); A(r.cb1 >= 90 && r.cb5 > r.cb1, 'its circles are levelled from about 95');
  A(r.mons.length && r.inSkin, "Hell's own roster");
  A(r.boss && r.boss.orcus && /Orcus/.test(r.boss.nm) && r.boss.cb===126 && r.boss.hp >= 1000 && r.boss.sz===2.5 && r.boss.ai==='summoner' && r.boss.pt, 'Orcus waits at the bottom, wears his own figure and raises the dead');
  A(r.wand && r.wand.nm==='Wand of Orcus' && r.wand.q===4 && r.wand.staff && r.wand.aff >= 3, 'he drops the Wand of Orcus, a Unique staff'); A(r.slain===1 && r.stays, 'Hell stays where it was');
  A(r.roll, 'the wand is never a random drop'); A(r.held.orcWand && r.held.wand && !r.held.two, 'wielded, it is his wand, in one hand');
  A(!errs.length, errs.join(' | ')); console.log('rs947 ok', JSON.stringify(r)); };
