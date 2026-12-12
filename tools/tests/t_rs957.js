// RS-957: seven more image-to-3D monster kits (tools/mob3d): the kobold (with its own swaying tail, rig.tail), orc, hobgoblin, bugbear,
// gnoll, ogre and troll, each one skinned mesh on the humanoid rig (mobKit) worn by every portrait of its family: standing on the ground,
// no NaN or torn points through walk and attack poses, the weapon in hand, a shield hand folded behind its shield, the head where the old
// model's stood; the trolls of other lands the same body in their own hide (mobSkin)
const OLD_HEAD = { kobold:0.461, orc:0.622, hobgoblin:0.61, gnoll:0.659, troll:0.72, 'cave troll':0.732 };   /* (the old models' head heights, RS-956; the bugbear and the ogre were made bigger) */
const FAM = { kobold:['kobold', 'kobold miner', 'kobold chieftain'], orc:['orc', 'orc warrior', 'orc archer', 'orc shaman', 'orc champion', 'orc overlord', 'orc warlord'],
  hobgoblin:['hobgoblin'], bugbear:['bugbear'], gnoll:['gnoll'], ogre:['ogre'], troll:['troll', 'cave troll', 'forest troll', 'swamp troll', 'frost troll', 'ice troll', 'giant sea troll'] };
module.exports = async page=>{ await page.evaluate(()=>mobkReady(Object.keys(MOBK_LIST)));   /* (RS-959: the kits load on demand: all here before the figures are built) */ const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const r = await page.evaluate(([FAM])=>{ const T = THREE, out = { K:{} }; goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing');
    const poses = [[1.3, 0, 0, 0], [0.37, 1, 0, 0], [1.2, 1, 0, 0], [1.3, 0, 1, 0], [1.3, 0, 0, 1], [2.0, 1, 0.5, 0.3]];
    for (const kit in FAM){ out.K[kit] = { kit:!!mobKit(kit) && !!MOBK_RIGS[kit] && typeof MOBK_PARTS[kit].skin==='object', grip:(MOBK_RIGS[kit].grip || []).length===3, tail:(MOBK_RIGS[kit].tail || []).length===3 };
      for (const kind of FAM[kit]){ const pt = MONSTER_PORTRAITS[kind], e = m3dInstance({}, pt), res = { kind };
        const sk = []; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') sk.push(q); }); res.sk = sk.length; const m = sk[0]; if (!m){ out[kind] = res; continue; }
        res.part = m.userData.part; res.bones = m.skeleton.bones.length; res.mobk = e.rig.mobk; res.geo = m.geometry; res.weapon = !!e.rig.weapon && !!e.rig.weapon.parent; res.shield = !!e.rig.shield; res.tfxTail = !!e.rig.tfxTail;
        const P = m.geometry.attributes.position, I = m.geometry.index.array, v = new T.Vector3(); let nan = 0, worst = 0, low = Infinity;
        for (const [t, mv, wd, st] of poses){ m3dPoseHumanoid(e.rig, t, mv, wd, st, 0, e); e.holder.updateMatrixWorld(true); m.skeleton.update(); const Q = new Float32Array(P.count*3);
          for (let k=0;k<P.count;k++){ m.getVertexPosition(k, v); v.applyMatrix4(m.matrixWorld); if (!isFinite(v.x + v.y + v.z)) nan++; Q[k*3] = v.x; Q[k*3+1] = v.y; Q[k*3+2] = v.z; if (t===1.3 && !mv && !wd && !st) low = Math.min(low, v.y); }
          let bad = 0; const s = m.matrixWorld.getMaxScaleOnAxis();
          for (let i=0;i<I.length;i+=3) for (const [a, b] of [[I[i], I[i+1]], [I[i+1], I[i+2]], [I[i], I[i+2]]]){ const r0 = Math.hypot(P.getX(a)-P.getX(b), P.getY(a)-P.getY(b), P.getZ(a)-P.getZ(b))*s, r1 = Math.hypot(Q[a*3]-Q[b*3], Q[a*3+1]-Q[b*3+1], Q[a*3+2]-Q[b*3+2]); if (r1 > r0*4 && r1 > 0.01){ bad++; break; } }
          worst = Math.max(worst, bad/(I.length/3)); }
        res.nan = nan; res.stretch = +worst.toFixed(5); res.low = +low.toFixed(4);
        m3dPoseHumanoid(e.rig, 1.3, 0, 0, 0, 0, e); e.holder.updateMatrixWorld(true);
        if (e.rig.weapon){ const wp = new T.Vector3(), hp = new T.Vector3(); new T.Box3().setFromObject(e.rig.weapon).getCenter(wp); e.rig.arms[0].hand.getWorldPosition(hp); res.wpHand = +wp.distanceTo(hp).toFixed(3); e.rig.arms[1].hand.getWorldPosition(hp); res.wpHand = Math.min(res.wpHand, +wp.distanceTo(hp).toFixed(3)); }   /* (a bow in the left hand) */
        res.fold = +e.rig.arms[1].hand.rotation.z.toFixed(2);
        { const hp = new T.Vector3(); e.rig.head.getWorldPosition(hp); res.head = +hp.y.toFixed(3); }
        if (e.rig.tfxTail){ /* (the tail's own points follow its bone: swung, they move and nothing else much does) */ const sw = m.geometry.attributes.skinWeight, si = m.geometry.attributes.skinIndex; let nt = 0; for (let k=0;k<P.count;k++) for (let c=0;c<4;c++) if (si.getComponent(k, c)===16 && sw.getComponent(k, c) > 0.5) nt++; res.tailVerts = nt;
          m.skeleton.update(); const A = new Float32Array(P.count*3); for (let k=0;k<P.count;k++){ m.getVertexPosition(k, v); A[k*3] = v.x; A[k*3+1] = v.y; A[k*3+2] = v.z; }
          e.rig.tfxTail.rotation.y += 0.5; e.holder.updateMatrixWorld(true); m.skeleton.update(); let moved = 0; for (let k=0;k<P.count;k++){ m.getVertexPosition(k, v); if (Math.hypot(v.x - A[k*3], v.y - A[k*3+1], v.z - A[k*3+2]) > 0.01) moved++; } res.tailMoved = moved; e.rig.tfxTail.rotation.y -= 0.5; }
        out[kind] = res; } }
    for (const kit in FAM){ const g = FAM[kit].map(k=>out[k].geo).filter(Boolean); out.K[kit].share = g.every(x=>x.attributes.position===g[0].attributes.position); }
    out.trollOwn = out['cave troll'].geo!==out.troll.geo && out['frost troll'].geo!==out['cave troll'].geo;
    { const c = out.troll.geo.attributes.color.array, f = out['frost troll'].geo.attributes.color.array; let g = 0, b = 0; for (let k=0;k<c.length;k+=3){ if (c[k+1] > c[k] && c[k+1] >= c[k+2]) g++; if (f[k+2] > f[k] && f[k+2] > f[k+1]*0.95) b++; } out.trollGreen = +(g/(c.length/3)).toFixed(3); out.frostBlue = +(b/(f.length/3)).toFixed(3); }
    for (const k in out) if (out[k] && out[k].geo) delete out[k].geo;
    { const e = m3dInstance({}, HUM({head:'orc', skin:'#5f8a45', outfit:'fur', weapon:'axe'}, 1)); let sk = 0; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') sk++; }); out.oldSkin = sk; }
    return out; }, [FAM]);
  console.log(JSON.stringify(r)); if (errs.length) throw new Error(errs.join(' | '));
  for (const kit in FAM){ const K = r.K[kit]; if (!K.kit) throw new Error(kit + ': no kit'); if (!K.share) throw new Error(kit + ': its portraits share one shape');
    if (kit!=='troll' && !K.grip) throw new Error(kit + ': the kit has its fist (rig.grip)');
    for (const kind of FAM[kit]){ const a = r[kind];
      if (a.sk!==1 || a.part!=='mobk' || a.bones!==17 || a.mobk!==kit) throw new Error(kind + ': one skinned ' + kit + ' body on the rig ' + JSON.stringify(a));
      if (a.nan) throw new Error(kind + ': NaN points ' + a.nan);
      if (a.stretch > 0.002) throw new Error(kind + ': poses tear it ' + a.stretch);
      if (Math.abs(a.low) > 0.02) throw new Error(kind + ': the feet on the ground ' + a.low);
      if (kit!=='troll' && (!a.weapon || !(a.wpHand < 0.3))) throw new Error(kind + ': holds its weapon ' + a.weapon + ' ' + a.wpHand);
      if (a.shield && !(a.fold < -1)) throw new Error(kind + ': the shield hand folds behind the shield ' + a.fold);
      if (!a.shield && !(Math.abs(a.fold) < 0.01)) throw new Error(kind + ': no shield, the hand stays open ' + a.fold);
      if (OLD_HEAD[kind] && !(Math.abs(a.head - OLD_HEAD[kind]) < OLD_HEAD[kind]*0.1)) throw new Error(kind + ': the head stands where the old one did ' + a.head + ' / ' + OLD_HEAD[kind]); } }
  if (!r.K.kobold.tail || !r.kobold.tfxTail || !(r.kobold.tailVerts > 300) || !(r.kobold.tailMoved > r.kobold.tailVerts*0.6)) throw new Error('the kobold sways its own tail ' + JSON.stringify(r.kobold));
  for (const kit of ['orc', 'hobgoblin', 'bugbear', 'gnoll', 'ogre', 'troll']) if (r.K[kit].tail || r[kit].tfxTail) throw new Error(kit + ' has no tail');
  if (!r.hobgoblin.shield || !r['orc warrior'].shield || !r['kobold chieftain'].shield) throw new Error('the shields kept');
  if (!(r['orc overlord'].head > r.orc.head)) throw new Error('the overlord stands taller');
  if (!(r.ogre.head > r.orc.head*1.2) || !(r.bugbear.head > r.orc.head*1.05)) throw new Error('the ogre stands clearly over an orc, the bugbear over it too ' + r.ogre.head + ' ' + r.bugbear.head + ' ' + r.orc.head);
  if (!r.trollOwn || !(r.trollGreen > 0.3) || !(r.frostBlue > 0.3)) throw new Error('the trolls in their own hides ' + r.trollOwn + ' ' + r.trollGreen + ' ' + r.frostBlue);
  if (r.oldSkin) throw new Error('a plain humanoid wears no kit');
};
