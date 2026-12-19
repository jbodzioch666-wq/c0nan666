// RS-949: the mind flayer - a rare family of deep plain dungeons (MON_FAMILIES.illithid), modelled by image-to-3D from the Monster Manual's
// drawing and rigged as one skinned body (MFL, on the shared skfKit with Orcus), bound in the standing pose, tentacles on bones of their own
// that sway (rig.tents). It looses a mind blast (a psionic cone that stuns on a failed save), its tentacles drain your prayer and heal it,
// spells slide off its mind half the time, and it flees when the fight turns
module.exports = async page=>{ page.setDefaultTimeout(0); const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 300)));
  const r = await page.evaluate(async ()=>{ const T = THREE, out = {}, fr = async n=>{ for (let i=0;i<n;i++){ renderGame(); await new Promise(r=>setTimeout(r, 30)); } };
    goToCharCreate(); ccBegin(); wgRegenerate(12345); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); saveCurrentGame = ()=>{}; weatherSync = ()=>{};
    /* where it lives */
    const F = MON_FAMILIES.illithid; out.fam = !!F && F.t[0][0]==='mind flayer' && F.rare > 0 && F.rare < 1; out.eco = ['dungeon', 'dgCrystal', 'dgHaunt', 'dgAsh'].every(k=>MON_ECOSYS[k].includes('illithid'));
    const fe = famEntry('illithid', 0); out.ab = ['mindBlast', 'brainDrain', 'magicResist', 'nimbleEscape'].every(a=>fe.abilities.includes(a)); out.labels = ['mindBlast', 'brainDrain', 'magicResist'].every(a=>ABILITY_LABELS[a]);
    let dd = 1; for (let d=1;d<=40;d++) if (Math.abs(floorCb(d) - 74) < Math.abs(floorCb(dd) - 74)) dd = d; out.depth = [dd, floorCb(dd)]; let seen = 0; for (let k=0;k<1000;k++){ if (famForFloor(dd).includes('illithid')) seen++; } out.rare = seen;
    /* the model */
    const e = m3dInstance({}, MONSTER_PORTRAITS['mind flayer']); let sk = null; e.root.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mindflayer') sk = q; });
    out.skin = !!sk; if (sk){ out.tris = sk.geometry.index.count/3; out.bones = sk.skeleton.bones.length; out.tents = (e.rig.tents||[]).length; out.tentHosted = e.rig.tents && sk.skeleton.bones[15].parent===e.rig.tents[0] && sk.skeleton.bones[16].parent===e.rig.tents[1];
      const g = sk.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight; let hv = -1, tv = -1; for (let i=0;i<si.count && (hv < 0 || tv < 0);i++){ if (si.getX(i)===8 && sw.getX(i) > 0.99 && hv < 0) hv = i; if (si.getX(i)===16 && sw.getX(i) > 0.99 && tv < 0) tv = i; }
      const at = i=>{ e.root.updateMatrixWorld(true); const v = new T.Vector3().fromBufferAttribute(g.attributes.position, i); sk.applyBoneTransform(i, v); return v; };
      m3dPoseHumanoid(e.rig, 0, 0, 0, 0, 0, e); const h0 = at(hv), b0 = new T.Vector3().fromBufferAttribute(g.attributes.position, hv); out.restBind = h0.distanceTo(b0) < 0.02;   /* standing, its hand where the model has it */
      const t0 = at(tv); m3dPoseHumanoid(e.rig, 0.5, 0, 0, 0.9, 0, e); const t1 = at(tv); out.lash = t1.z - t0.z;   /* a strike lashes the tentacles forward */
      m3dPoseHumanoid(e.rig, 0.37, 1, 0, 0.55, 0, e); e.root.updateMatrixWorld(true); const bx = new T.Box3().setFromObject(e.root); out.h = +(bx.max.y - bx.min.y).toFixed(3); }
    /* its abilities, in a dungeon */
    const m0 = G.ow.map; let c = null; for (let x=0;x<OW_COLS && !c;x++) for (let y=0;y<OW_ROWS;y++) if (m0[x][y]===OW_DUNGEON && !owSeaSite(x, y)){ c = { x, y }; break; }
    let spot = null; for (let tr=0; tr<12 && !spot; tr++){ G.gameMode = 0; G.pendingDungeon = { x:c.x, y:c.y }; enterDungeonConfirm(); setUi('playing'); G.mon.forEach(mo=>mo.alive = false); await fr(5);
      for (let x=1;x<COLS-9 && !spot;x++) for (let y=1;y<ROWS-1;y++){ let ok = true; for (let k=0;k<=8;k++) if (G.map[x+k][y]!==T_FLOOR || dgOpaque(x+k, y)){ ok = false; break; } if (ok && shotClear(x, y, x+8, y)){ spot = { x, y }; break; } }
      if (!spot){ G.gameMode = 0; setUi('playing'); } }
    const p = G.player; p.x = spot.x; p.y = spot.y; const logs = []; const ol = logMsg; logMsg = (t, k)=>{ logs.push(t); return ol(t, k); };
    const mk = d=>{ G.mon.forEach(mo=>mo.alive = false); const m = Object.assign(newMonster(), famEntry('illithid', 0)); m.alive = 1; m.hp = m.maxHp = 400; m.x = p.x + d; m.y = p.y; m.engaged = true; G.mon.push(m); return m; };
    let m = mk(3); p.hp = p.maxHp = 99999; p.stunTurns = 0; p.paraGuard = 0; ISO.shots = []; logs.length = 0; tickMonsters(); if (typeof foeFlush==='function') foeFlush();
    out.blast = logs.some(t=>/mind blast/.test(t)); out.blastHurt = p.hp < 99999; out.blastFx = (ISO.shots||[]).some(s=>s.kind==='breath' && s.elem==='psychic'); out.recharge = m.blastCharged===false;
    let stuns = 0, saves = 0; for (let k=0;k<40;k++){ m.blastCharged = true; p.stunTurns = 0; p.paraGuard = 0; logs.length = 0; tickMonsters(); if (logs.some(t=>/stunned/.test(t))) stuns++; if (logs.some(t=>/steel your mind/.test(t))) saves++; } out.stuns = stuns; out.saves = saves;
    m = mk(1); let drained = 0, healed = false; for (let k=0;k<60 && !drained;k++){ p.prayPts = 50; p.hp = 99999; m.hp = 200; logs.length = 0; monsterAttacks(G.mon.indexOf(m)); if (logs.some(t=>/tentacles reach into your skull/.test(t))){ drained = 50 - p.prayPts; healed = m.hp > 200; } } out.drained = drained; out.healed = healed;
    m = mk(2); const sp = RS_SPELLS ? RS_SPELLS.find(s=>s[7] && s[7].k!=='cc') || RS_SPELLS[0] : null; let turned = 0; if (sp) for (let k=0;k<200;k++){ m.hp = 400; logs.length = 0; rsSpellHit(G.mon.indexOf(m), sp); if (logs.some(t=>/turns your/.test(t))) turned++; } out.turned = turned;
    return out; });
  const A = (c, msg)=>{ if (!c) throw new Error(msg + ' :: ' + JSON.stringify(r)); };
  A(r.fam && r.eco, 'a rare family of the deep plain dungeons'); A(r.rare > 20 && r.rare < 250, 'it lives on only some floors of its depth (about one in fifteen)');
  A(r.ab && r.labels, 'mind blast, brain extraction, magic resistance and flight, with names');
  A(r.skin && r.tris > 40000 && r.bones===17 && r.tents===2 && r.tentHosted, 'one skinned body from the image-to-3D mesh, tentacles on bones of their own');
  A(r.restBind, 'standing it looks as modelled (bound in the standing pose)'); A(r.lash > 0.005, 'a strike lashes its tentacles forward'); A(r.h > 0.7 && r.h < 1.3, 'man-sized');
  A(r.blast && r.blastHurt && r.blastFx && r.recharge, 'a mind blast at range, seen, then recharging'); A(r.stuns > 3 && r.saves > 3, 'a failed save stuns, a made one halves it');
  A(r.drained > 0 && r.healed, 'its tentacles drain prayer and heal it'); A(r.turned > 30 && r.turned < 150, 'spells slide off its mind half the time');
  A(!errs.length, errs.join(' | ')); console.log('rs949 ok', JSON.stringify(r)); };
