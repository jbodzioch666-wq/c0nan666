// RS-985: three things a dying two-legged figure did wrong (the hero looks, which the townsfolk, the raiders and Depthcrawl AFK's heroes wear).
// 1. A dragonborn's or tiefling's tail is one stiff piece on the hips: under a body on its back it stuck down, and the figure was raised by the tail's
//    length to keep it out of the floor - the corpse floated, propped on its tail. It now goes limp and lies along the floor (m3dTailLay).
// 2. A dropped bow or staff was boxed along the holder's axes - a fat box with the shaft as its diagonal - and rested on that box: propped at a slant, or
//    standing on its end. It now falls in its own box (m3dRbObb) and is not at rest until it lies on a broad side.
// 3. A body that slid to its tile's reach (or against a wall) had its joints pinned on the spot while its bones went on being solved, and was thrown
//    metres straight up. Joints now slide along the reach and the walls, and a step's solving may not leave the body as a whole rising faster than it came in.
// Shots: shots/rs985_*.png. RS985_N sets the falls per case (default 16)
const shotlib = require('./shotlib');
module.exports = async page=>{ page.setDefaultTimeout(0); await shotlib.install(page);
  const N = +(process.env.RS985_N || 16);
  const r = await page.evaluate(async (N)=>{ goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); saveCurrentGame = ()=>{};
    for (let i=0;i<200 && !(sk3Init() && SK3.ok);i++) await new Promise(r=>setTimeout(r, 50));
    const T = THREE, sc = new T.Group(), out = { shots:{} }, ROW = new Proxy({}, { get:()=>-1 }), OPEN = new Proxy({}, { get:()=>ROW });
    /* a passage one tile wide, walls either side of the tile it stands on (x = 5) */
    const WALLROW = new Proxy({}, { get:()=>T_WALL }), LANE = new Proxy({}, { get:(t, k)=>+k===5 ? ROW : WALLROW });
    const wallAt = (wx, wz)=>{ const t = G.map && G.map[Math.floor(wx)] ? G.map[Math.floor(wx)][Math.floor(wz)] : undefined; return t===undefined || t===T_WALL; };
    let seed = 12345; const rnd = ()=>{ seed = (seed*1664525 + 1013904223) >>> 0; return seed/4294967296; }, R0 = Math.random; Math.random = rnd;
    const GEAR = { sword:g=>{ g.weapon = rsMakeWeapon(3, 1); g.offhand = rsMakeOffhand(30); g.chest = rsMakeArmour('metal', 2, 'chest'); g.legs = rsMakeArmour('metal', 2, 'legs'); },
      bare:g=>{ g.weapon = rsMakeWeapon(3, 1); g.chest = rsMakeArmour('metal', 2, 'chest'); g.legs = rsMakeArmour('metal', 2, 'legs'); },
      bow:g=>{ g.ranged = rsMakeBow(3, true); g.chest = rsMakeArmour('hide', 2, 'chest'); g.legs = rsMakeArmour('hide', 2, 'legs'); G.player.rsLastType = 'ranged'; },
      staff:g=>{ g.weapon = rsMakeStaff(2); g.chest = rsMakeArmour('cloth', 3, 'chest'); g.legs = rsMakeArmour('cloth', 3, 'legs'); } };
    const mk = (race, gear)=>{ G.player.race = race; G.player.rsLastType = 'melee'; for (const k of ['weapon','offhand','ranged','cape','chest','legs','head','arms','feet']) G.gear[k] = newItem(); GEAR[gear](G.gear); if (typeof rsSync==='function') rsSync();
      const m = { nm:'', x:5, y:5, hp:10, maxHp:10, alive:true }, pt = rsPlayerLook({ race }), e = m3dInstance(m, pt); e.holder.scale.setScalar(0.86*(pt.stature||1)/e.H); e.holder.position.set(5.5, 0, 5.5); sc.add(e.holder); M3D.inst.set(m, e); return { m, e, H:0.86*(pt.stature||1) }; };
    const floorShot = (F, name, yaws)=>{ const e = F.e, fl = new T.Mesh(new T.CylinderGeometry(2.6, 2.6, 0.01, 48), new T.MeshStandardMaterial({ color:'#6a6258', roughness:1 })); fl.position.y = -0.005/e.holder.scale.y; fl.scale.setScalar(1/e.holder.scale.y); e.holder.add(fl);
      out.shots[name] = __shot(e.holder, { yaws:yaws || [0.6, 2.4], w:640, h:420, pitch:0.35, span:1.5, focus:e.rig.hips.getWorldPosition(new T.Vector3()).setY(0.2) }); e.holder.remove(fl); };
    const fall = (race, gear, o)=>{ o = o || {}; G.map = o.map || OPEN; const F = mk(race, gear), e = F.e, m = F.m, rg = e.rig, t0 = rnd()*6; G.gameMode = 2;
      for (let k=0;k<6;k++){ FP.t = t0 + k/60; m3dPoseHumanoid(rg, t0 + k/60, 0, 0, 0, 0, e); } if (o.pose) o.pose(rg); e.holder.updateMatrixWorld(true);
      const a = o.dir!==undefined ? o.dir : rnd()*6.283; G.player.x = m.x + Math.cos(a); G.player.y = m.y + Math.sin(a); m.alive = false;
      m3dKill(m, { dmg:3 + rnd()*12, maxHp:10, kind:['melee','ranged','magic'][Math.floor(rnd()*3)], elem:['fire','air','earth','water'][Math.floor(rnd()*4)], crit:rnd() < 0.3 });
      const live = M3D.live, one = new Set([e]), v = new T.Vector3(), hy = ()=>e.holder.matrixWorld.elements[13], S = e.holder.scale.y; let maxP = 0, maxT = 0;
      const in0 = e.chain ? e.chain.p.map(p=>wallAt(e.chain.hx + p.x.x*Math.cos(e.chain.rot) + p.x.z*Math.sin(e.chain.rot), e.chain.hz - p.x.x*Math.sin(e.chain.rot) + p.x.z*Math.cos(e.chain.rot))) : [];
      M3D.live = one; try{ for (let f=0;f<300;f++){ FP.dt = 1/60; FP.t += 1/60; e.diedAt = performance.now(); e.deathTurn = G.player.turnCount||0; m3dSweep(); e.holder.updateMatrixWorld(true);
        if (e.chain) for (const p of e.chain.p) maxP = Math.max(maxP, p.x.y*S); maxT = Math.max(maxT, rg.torso.getWorldPosition(v).y - hy()); } } finally { M3D.live = live; }
      const C = e.chain, res = { kind:e.dkind, maxP:maxP/F.H, maxT:maxT/F.H, endT:(rg.torso.getWorldPosition(v).y - hy())/F.H, lift:C ? C.lift : 0, drops:[], inWall:0 };
      if (C) C.p.forEach((p, i)=>{ const wx = C.hx + p.x.x*Math.cos(C.rot) + p.x.z*Math.sin(C.rot), wz = C.hz - p.x.x*Math.sin(C.rot) + p.x.z*Math.cos(C.rot), D = 0.03;   /* (more than 0.03 inside a wall: the bones are solved last and may leave a joint a hair in) */
        if (!in0[i] && wallAt(wx, wz) && wallAt(wx - D, wz) && wallAt(wx + D, wz) && wallAt(wx, wz - D) && wallAt(wx, wz + D)) res.inWall++; });
      if (C && C.hipLim && C.p.length > 16){ /* (how far past its limit a thigh lies at the end: the hip's own measure, m3dChainStep's hipPass) */ const X = i=>C.p[i].x, sp = X(0).clone().sub(X(1)).normalize(), sx = X(7).clone().sub(X(4)).normalize(), fw = X(2).clone().sub(X(1)).normalize(); fw.crossVectors(sx, fw); fw.addScaledVector(sp, -fw.dot(sp)).normalize(); res.hipOver = 0;
        for (const hl of C.hipLim){ const d = X(hl.k).clone().sub(X(hl.h)), len = d.length() || 1e-6, us = d.dot(sp)/len, uf = d.dot(fw)/len, th = Math.atan2(uf, us), lo = -(hl.back || 0.35), hi = hl.fwd || 2.1; if (Math.hypot(us, uf) > 0.2) res.hipOver = Math.max(res.hipOver, th < lo ? lo - th : th > hi ? th - hi : 0); } }
      if (rg.tailLay && rg.tailTip){ const J = rg.tailLay; res.tip = (v.set(rg.tailTip[0], rg.tailTip[1], rg.tailTip[2]).applyMatrix4((rg.tailPiv ? J : J).matrixWorld).y - hy())/F.H; if (rg.tailPiv){ /* (the sculpted tail's part sits on the hips: its tip is the tail group's tip from the tail's root) */ v.set(rg.tailPiv[0] + rg.tailTip[0], rg.tailPiv[1] + rg.tailTip[1], rg.tailPiv[2] + rg.tailTip[2]).applyMatrix4(J.matrixWorld); res.tip = (v.y - hy())/F.H; } }
      for (const R of e.drops||[]){ const he = [R.he.x, R.he.y, R.he.z], li = he.indexOf(Math.max(...he)), ax = new T.Vector3(li===0 ? 1 : 0, li===1 ? 1 : 0, li===2 ? 1 : 0).applyQuaternion(R.q), bx = new T.Box3(); R.obj.updateMatrixWorld(true); R.obj.traverse(q=>{ if (q.isMesh && q.geometry && q.visible && !(q.material && q.material.visible===false)){ if (!q.geometry.boundingBox) q.geometry.computeBoundingBox(); bx.union(new T.Box3().copy(q.geometry.boundingBox).applyMatrix4(q.matrixWorld)); } });   /* (its solid parts: a staff's glow is a sprite) */
        res.drops.push({ long:Math.max(...he)*2*S, up:Math.abs(ax.y), top:bx.max.y - hy(), low:bx.min.y - hy(), rest:R.rest }); }
      if (o.shot) floorShot(F, o.shot, o.yaws); sc.remove(e.holder); M3D.inst.delete(m); try{ m3dRelease(e); }catch(err){} return res; };
    const stat = (race, gear, n, o)=>{ const L = []; for (let i=0;i<n;i++) L.push(fall(race, gear, Object.assign({}, o, { shot:o && o.shot && i < (o.shots || 1) ? o.shot + (i ? '_' + i : '') : null }))); const mx = k=>+Math.max(...L.map(q=>q[k])).toFixed(3), av = k=>+(L.reduce((a, q)=>a + q[k], 0)/L.length).toFixed(3);
      const D = L.map(q=>q.drops[0]).filter(Boolean), tips = L.map(q=>q.tip).filter(x=>x!==undefined);
      return { kind:L[0].kind, n, maxP:mx('maxP'), maxT:mx('maxT'), endT:av('endT'), endTmax:mx('endT'), lift:av('lift'), liftMax:mx('lift'), inWall:mx('inWall'), hipOver:L[0].hipOver===undefined ? null : [av('hipOver'), mx('hipOver'), L.filter(q=>q.hipOver > 0.3).length], tip:tips.length ? [+Math.min(...tips).toFixed(3), +Math.max(...tips).toFixed(3)] : null,
        drop:D.length ? { n:D.length, long:+D[0].long.toFixed(2), upright:D.filter(d=>d.up > 0.5).length, top:+Math.max(...D.map(d=>d.top)).toFixed(3), low:+Math.min(...D.map(d=>d.low)).toFixed(3), resting:D.filter(d=>d.rest >= 0.4).length } : null }; };
    out.human = stat('Human', 'sword', N, { shot:'human' }); out.dragon = stat('Dragonborn', 'bare', N, { shot:'dragonborn', shots:3 }); out.tief = stat('Tiefling', 'bare', N, { shot:'tiefling' });
    out.bow = stat('Wood Elf', 'bow', N, { shot:'bow', shots:2 }); out.staff = stat('High Elf', 'staff', N, { shot:'staff', shots:2 });
    const down = rg=>{ const A = rg.arms[1]; A.sh.rotation.set(0.05, 0, 0.05); A.el.rotation.set(-0.1, 0, 0); };   /* (the off arm let down by the hip, as Depthcrawl AFK's lantern arm hangs) */
    out.flingDragon = stat('Dragonborn', 'bare', N*3, { pose:down }); out.flingHuman = stat('Human', 'bare', N*2, { pose:down });
    out.lane = stat('Human', 'bare', N*2, { map:LANE }); out.laneDragon = stat('Dragonborn', 'bare', N*2, { map:LANE, pose:down });
    Math.random = R0; return out; }, N);
  for (const k in r.shots) shotlib.save(r.shots[k], 'rs985_' + k); delete r.shots;
  for (const k in r) console.log(k, JSON.stringify(r[k]));
  const A = (c, m)=>{ if (!c) throw new Error('assert: ' + m); };
  for (const k in r) A(r[k].kind==='man', k + ' falls as a chain of joints');
  // 1. the tail
  A(r.dragon.tip && r.tief.tip, 'a dragonborn and a tiefling carry a tail the death can lay down');
  A(r.dragon.endT < r.human.endT + 0.08 && r.dragon.endTmax < r.human.endTmax + 0.08, 'a dead dragonborn lies as low as a dead man, not propped on its tail: waist at ' + r.dragon.endT + ' of its height (a man ' + r.human.endT + '), at most ' + r.dragon.endTmax);
  A(r.dragon.liftMax < r.human.liftMax + 0.06, 'and is not raised by its tail: ' + r.dragon.liftMax + ' (a man ' + r.human.liftMax + ')');
  A(r.tief.endT < r.human.endT + 0.08 && r.tief.liftMax < r.human.liftMax + 0.06, 'nor a tiefling: ' + r.tief.endT + ', raised ' + r.tief.liftMax);
  for (const k of ['dragon', 'tief']) A(r[k].tip[0] > -0.04 && r[k].tip[1] < 0.08, k + ': the tail\'s tip lies on the floor: ' + r[k].tip);
  // 2. what it held
  for (const k of ['bow', 'staff']){ const d = r[k].drop; A(d && d.n===N && d.long > 0.5, k + ': a long thing is dropped: ' + JSON.stringify(d));
    A(d.upright===0 && d.top < 0.2, k + ': it lies on the floor, not on its end or propped up: ' + JSON.stringify(d)); A(d.low > -0.03, k + ': on the floor, not in it: ' + d.low); A(d.resting >= N - 1, k + ': and comes to rest: ' + d.resting + ' of ' + N); }
  A(r.human.drop && r.human.drop.upright===0 && r.human.drop.top < 0.2 && r.human.drop.resting >= N - 1, 'a sword lies flat too: ' + JSON.stringify(r.human.drop));
  // 3. nothing is thrown into the air
  for (const k in r) A(r[k].maxP < 1.3 && r[k].maxT < 1.3, k + ': no joint ever rises past 1.3 of its height: ' + r[k].maxP + ' (the waist ' + r[k].maxT + ')');
  for (const k in r) if (r[k].hipOver) A(r[k].hipOver[2]===0, k + ': no thigh is left folded back past its hip (more than 0.3 over the limit in ' + r[k].hipOver[2] + ' of ' + r[k].n + ' falls, at most ' + r[k].hipOver[1] + ')');
  for (const k of ['lane', 'laneDragon']) A(r[k].inWall===0, k + ': no joint ends inside a wall it was not in to begin with: ' + r[k].inWall);
};
