// RS-958: ten more image-to-3D monster kits (tools/mob3d), batch 3: the hill, fire, frost and stone giants, the yeti, the lizardfolk
// (with its own tail, rig.tfxTail), the duergar, the zombie and the mummy, each one skinned mesh on the humanoid rig (mobKit) worn by every
// portrait of its family (the undead through m3dFromUndead): on the ground, no NaN or torn points through walk and attack poses, the weapon
// in hand, the head where the old model's stood (the yeti made to tower, level with the ogre); the giants clearly over the ogre at their game sizes; the skeletons stay sculpted (SK3)
const OLD_HEAD = { 'hill giant':0.808, 'moss giant':0.793, 'stone giant':0.808, 'sand giant':0.808, 'fire giant':0.808, 'frost giant':0.808, 'ice giant':0.808,
  lizardfolk:0.61, 'lizardfolk chieftain':0.671, 'duergar scout':0.481, 'duergar warrior':0.49, 'duergar warlord':0.512, 'deep dwarf king':0.549,
  zombie:0.61, 'the rot king':0.683, mummy:0.61, 'mummy lord':0.646, 'royal mummy':0.659, 'risen pharaoh':0.695 };   /* (the old models' head heights at m={}, t_zhead958) */
const FAM = { hillgiant:['hill giant', 'moss giant'], firegiant:['fire giant'], frostgiant:['frost giant', 'frost giant jarl', 'frost giant warlord', 'ice giant'],
  stonegiant:['stone giant', 'sand giant'], yeti:['yeti', 'yeti alpha'], lizardfolk:['lizardfolk', 'lizardfolk shaman', 'lizardfolk chieftain'],
  duergar:['duergar scout', 'duergar warrior', 'duergar warlord', 'deep dwarf king'], zombie:['zombie', 'bog zombie', 'zombie brute', 'drowned wretch', 'the rot king'],
  mummy:['mummy', 'mummy lord', 'mummy priest', 'royal mummy', 'risen pharaoh'] };
const UNARMED = ['yeti', 'zombie'];   /* (the yeti's shoulder fur pulls along with the raised arm: 0.3% of its triangles, hidden in the fur, so it gets 0.004) */
module.exports = async page=>{ await page.evaluate(()=>mobkReady(Object.keys(MOBK_LIST)));   /* (RS-959: the kits load on demand: all here before the figures are built) */ const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const r = await page.evaluate(([FAM])=>{ const T = THREE, out = { K:{} }; goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing');
    const ptOf = k=>{ const u = undeadPortraitFor(k, true), p = u ? m3dFromUndead(u) : MONSTER_PORTRAITS[k]; return p && p.o && p.o.mobk==='uzombie' ? p.o.oldFig : p; };   /* (RS-982: the zombies wear the uzombie kit; this zombie kit is its stand-in, tested here as that) */
    const poses = [[1.3, 0, 0, 0], [0.37, 1, 0, 0], [1.2, 1, 0, 0], [1.3, 0, 1, 0], [1.3, 0, 0, 1], [2.0, 1, 0.5, 0.3]];
    for (const kit in FAM){ out.K[kit] = { kit:!!mobKit(kit) && !!MOBK_RIGS[kit] && typeof MOBK_PARTS[kit].skin==='object', grip:(MOBK_RIGS[kit].grip || []).length===3, tail:(MOBK_RIGS[kit].tail || []).length===3 };
      for (const kind of FAM[kit]){ const pt = ptOf(kind), e = m3dInstance({}, pt), res = { kind, pt:!!pt };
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
        if (e.rig.weapon){ const wp = new T.Vector3(), hp = new T.Vector3(); new T.Box3().setFromObject(e.rig.weapon).getCenter(wp); e.rig.arms[0].hand.getWorldPosition(hp); res.wpHand = +wp.distanceTo(hp).toFixed(3); e.rig.arms[1].hand.getWorldPosition(hp); res.wpHand = Math.min(res.wpHand, +wp.distanceTo(hp).toFixed(3)); res.wpH = +(new T.Box3().setFromObject(e.rig.weapon).getSize(hp).length()).toFixed(3); }
        res.fold = +e.rig.arms[1].hand.rotation.z.toFixed(2);
        { const hp = new T.Vector3(); e.rig.head.getWorldPosition(hp); res.head = +hp.y.toFixed(3); }
        if (e.rig.tfxTail){ /* (the tail's own points follow its bone: swung, they move and nothing else much does) */ const sw = m.geometry.attributes.skinWeight, si = m.geometry.attributes.skinIndex; let nt = 0; for (let k=0;k<P.count;k++) for (let c=0;c<4;c++) if (si.getComponent(k, c)===16 && sw.getComponent(k, c) > 0.5) nt++; res.tailVerts = nt;
          m.skeleton.update(); const A = new Float32Array(P.count*3); for (let k=0;k<P.count;k++){ m.getVertexPosition(k, v); A[k*3] = v.x; A[k*3+1] = v.y; A[k*3+2] = v.z; }
          e.rig.tfxTail.rotation.y += 0.5; e.holder.updateMatrixWorld(true); m.skeleton.update(); let moved = 0; for (let k=0;k<P.count;k++){ m.getVertexPosition(k, v); if (Math.hypot(v.x - A[k*3], v.y - A[k*3+1], v.z - A[k*3+2]) > 0.01) moved++; } res.tailMoved = moved; e.rig.tfxTail.rotation.y -= 0.5; }
        out[kind] = res; } }
    for (const kit in FAM){ const g = FAM[kit].map(k=>out[k].geo).filter(Boolean); out.K[kit].share = g.every(x=>x.attributes.position===g[0].attributes.position); }
    { const avg = (geo, f)=>{ const c = geo.attributes.color.array; let n = 0; for (let k=0;k<c.length;k+=3) if (f(c[k], c[k+1], c[k+2])) n++; return +(n/(c.length/3)).toFixed(3); };
      out.mossGreen = avg(out['moss giant'].geo, (r, g, b)=>g > r && g > b); out.hillGreen = avg(out['hill giant'].geo, (r, g, b)=>g > r && g > b);
      out.sandWarm = avg(out['sand giant'].geo, (r, g, b)=>r > b*1.15); out.stoneWarm = avg(out['stone giant'].geo, (r, g, b)=>r > b*1.15);
      out.yetiWhite = avg(out.yeti.geo, (r, g, b)=>r > 0.6 && g > 0.6 && b > 0.6); }
    for (const k in out) if (out[k] && out[k].geo) delete out[k].geo;
    { /* (game sizes: monSizeK by name) */ const hd = k=>{ const e = m3dInstance({ nm:k }, ptOf(k)); m3dPoseHumanoid(e.rig, 1.3, 0, 0, 0, 0, e); e.holder.updateMatrixWorld(true); const hp = new T.Vector3(); e.rig.head.getWorldPosition(hp); return +hp.y.toFixed(3); };
      out.game = {}; for (const k of ['ogre', 'orc', 'hill giant', 'fire giant', 'frost giant', 'stone giant', 'moss giant', 'ice giant', 'yeti', 'yeti alpha']) out.game[k] = hd(k); }
    out.skel = ['skeleton', 'skeleton warrior', 'skeleton archer', 'lich'].map(k=>sk3Wanted({ nm:k })); out.skelKit = !!mobKit('skeleton');
    { const u = undeadPortraitFor('ghoul', true), w = undeadPortraitFor('wight', true); out.ghoul = u && m3dFromUndead(u).o.mobk; out.wight = w && m3dFromUndead(w).o.mobk; }
    return out; }, [FAM]);
  console.log(JSON.stringify(r)); if (errs.length) throw new Error(errs.join(' | '));
  for (const kit in FAM){ const K = r.K[kit]; if (!K.kit) throw new Error(kit + ': no kit'); if (!K.share) throw new Error(kit + ': its portraits share one shape');
    if (!UNARMED.includes(kit) && !K.grip) throw new Error(kit + ': the kit has its fist (rig.grip)');
    for (const kind of FAM[kit]){ const a = r[kind];
      if (a.sk!==1 || a.part!=='mobk' || a.bones!==17 || a.mobk!==kit) throw new Error(kind + ': one skinned ' + kit + ' body on the rig ' + JSON.stringify(a));
      if (a.nan) throw new Error(kind + ': NaN points ' + a.nan);
      if (a.stretch > (kit==='yeti' ? 0.004 : 0.002)) throw new Error(kind + ': poses tear it ' + a.stretch);
      if (Math.abs(a.low) > 0.02) throw new Error(kind + ': the feet on the ground ' + a.low);
      if (UNARMED.includes(kit)){ if (a.weapon) throw new Error(kind + ': fights with its hands'); }
      else if (kit!=='mummy' && (!a.weapon || !(a.wpHand < 0.3*Math.max(1, a.head/0.6)))) throw new Error(kind + ': holds its weapon ' + a.weapon + ' ' + a.wpHand);
      if (a.shield && !(a.fold < -1)) throw new Error(kind + ': the shield hand folds behind the shield ' + a.fold);
      if (!a.shield && !(Math.abs(a.fold) < 0.01)) throw new Error(kind + ': no shield, the hand stays open ' + a.fold);
      if (OLD_HEAD[kind] && !(Math.abs(a.head - OLD_HEAD[kind]) < OLD_HEAD[kind]*0.1)) throw new Error(kind + ': the head stands where the old one did ' + a.head + ' / ' + OLD_HEAD[kind]); } }
  if (!r.K.lizardfolk.tail || !r.lizardfolk.tfxTail || !(r.lizardfolk.tailVerts > 300) || !(r.lizardfolk.tailMoved > r.lizardfolk.tailVerts*0.6)) throw new Error('the lizardfolk sways its own tail ' + JSON.stringify(r.lizardfolk));
  for (const kit in FAM) if (kit!=='lizardfolk' && (r.K[kit].tail || r[FAM[kit][0]].tfxTail)) throw new Error(kit + ' has no tail');
  if (!r.lizardfolk.shield || !r['duergar warrior'].shield) throw new Error('the shields kept');
  if (!(r.game.yeti >= r.game.ogre) || !(r.game['yeti alpha'] > r.game.yeti*1.04) || !(r.game.yeti > r.game.orc*1.6)) throw new Error('the yeti towers: its head level with the ogre\'s, the alpha bigger still ' + JSON.stringify(r.game));
  if (!(r['deep dwarf king'].head > r['duergar scout'].head) || !(r['risen pharaoh'].head > r.mummy.head)) throw new Error('the bigger ranks stand taller');
  for (const k of ['hill giant', 'fire giant', 'frost giant', 'stone giant', 'moss giant', 'ice giant']) if (!(r.game[k] > r.game.ogre*1.15)) throw new Error(k + ' stands clearly over the ogre ' + JSON.stringify(r.game));
  if (!(r.mossGreen > r.hillGreen + 0.3)) throw new Error('the moss giant is green ' + r.mossGreen + ' ' + r.hillGreen);
  if (!(r.sandWarm > r.stoneWarm + 0.2)) throw new Error('the sand giant is sandy ' + r.sandWarm + ' ' + r.stoneWarm);
  if (!(r.yetiWhite > 0.4)) throw new Error('the yeti is white ' + r.yetiWhite);
  if (r.skel.some(x=>!x) || r.skelKit) throw new Error('the skeletons stay sculpted (SK3), no skeleton kit ' + r.skel + ' ' + r.skelKit);
  if (r.ghoul!=='ughoul' || r.wight!=='uwight') throw new Error('the ghoul and the wight wear their RS-982 kits ' + r.ghoul + ' ' + r.wight);
};
