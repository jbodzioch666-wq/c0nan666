// RS-956: the goblin is an image-to-3D body (tools/mob3d): one skinned mesh on the humanoid rig (mobKit('goblin')), standing on the ground,
// green-skinned from its portrait, its weapon in hand, no torn or NaN points through walk and attack poses; its tiers share it (golden goblin tinted); the weapon in its curled fist (rig.grip), the shield hand folded behind the shield
module.exports = async page=>{ await page.evaluate(()=>mobkReady(Object.keys(MOBK_LIST)));   /* (RS-959: the kits load on demand: all here before the figures are built) */ const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const r = await page.evaluate(()=>{ const T = THREE, out = {}; goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing');
    out.kit = !!mobKit('goblin') && !!MOBK_RIGS.goblin && typeof MOBK_PARTS.goblin.skin==='object'; out.grip = (MOBK_RIGS.goblin.grip || []).length===3; out.none = mobKit('nope')===null;
    const geos = {}, poses = [[1.3, 0, 0, 0], [0.37, 1, 0, 0], [1.2, 1, 0, 0], [1.3, 0, 1, 0], [1.3, 0, 0, 1], [2.0, 1, 0.5, 0.3]];
    for (const kind of ['goblin', 'goblin warrior', 'goblin archer', 'goblin shaman', 'goblin warlord', 'golden goblin']){ const pt = MONSTER_PORTRAITS[kind], e = m3dInstance({}, pt), res = { kind };
      const sk = []; e.holder.traverse(q=>{ if (q.isSkinnedMesh) sk.push(q); }); res.sk = sk.length; const m = sk[0]; if (!m){ out[kind] = res; continue; }
      res.part = m.userData.part; res.bones = m.skeleton.bones.length; res.tris = m.geometry.index.count/3; geos[kind] = m.geometry;
      res.weapon = !!e.rig.weapon && !!e.rig.weapon.parent; res.shield = !!e.rig.shield; res.mobk = e.rig.mobk;
      const P = m.geometry.attributes.position, I = m.geometry.index.array, v = new T.Vector3(); let nan = 0, worst = 0, low = Infinity;
      for (const [t, mv, wd, st] of poses){ m3dPoseHumanoid(e.rig, t, mv, wd, st, 0, e); e.holder.updateMatrixWorld(true); m.skeleton.update(); const Q = new Float32Array(P.count*3);
        for (let k=0;k<P.count;k++){ m.getVertexPosition(k, v); v.applyMatrix4(m.matrixWorld); if (!isFinite(v.x + v.y + v.z)) nan++; Q[k*3] = v.x; Q[k*3+1] = v.y; Q[k*3+2] = v.z; if (t===1.3 && !mv && !wd && !st) low = Math.min(low, v.y); }
        let bad = 0; const s = m.matrixWorld.getMaxScaleOnAxis();
        for (let i=0;i<I.length;i+=3) for (const [a, b] of [[I[i], I[i+1]], [I[i+1], I[i+2]], [I[i], I[i+2]]]){ const r0 = Math.hypot(P.getX(a)-P.getX(b), P.getY(a)-P.getY(b), P.getZ(a)-P.getZ(b))*s, r1 = Math.hypot(Q[a*3]-Q[b*3], Q[a*3+1]-Q[b*3+1], Q[a*3+2]-Q[b*3+2]); if (r1 > r0*4 && r1 > 0.01){ bad++; break; } }
        worst = Math.max(worst, bad/(I.length/3)); }
      res.nan = nan; res.stretch = +worst.toFixed(5); res.low = +low.toFixed(4);
      m3dPoseHumanoid(e.rig, 1.3, 0, 0, 0, 0, e); e.holder.updateMatrixWorld(true);
      if (e.rig.weapon){ const wp = new T.Vector3(), hp = new T.Vector3(); new T.Box3().setFromObject(e.rig.weapon).getCenter(wp); e.rig.arms[0].hand.getWorldPosition(hp); res.wpHand = +wp.distanceTo(hp).toFixed(3); }
      res.fold = +e.rig.arms[1].hand.rotation.z.toFixed(2);
      if (e.rig.shield){ const sp = new T.Vector3(), tp = new T.Vector3(); e.rig.shield.getWorldPosition(sp); const L = e.rig.arms[1]; L.hand.localToWorld(tp.set(0, -0.12, 0)); res.tipOverShield = +(tp.y - sp.y).toFixed(3); }
      const bb = new T.Box3().setFromObject(e.holder); res.h = +(bb.max.y - bb.min.y).toFixed(3);
      { const c = m.geometry.attributes.color.array; let g = 0, rb = 0; for (let k=0;k<c.length;k+=3){ if (c[k+1] > c[k] && c[k+1] > c[k+2]) g++; if (c[k] > c[k+1]*1.25 && c[k] > c[k+2]*1.6) rb++; } res.green = +(g/(c.length/3)).toFixed(3); res.redBrown = +(rb/(c.length/3)).toFixed(3); }   /* (green-skinned: the share of points whose green leads; the jerkin is dark leather) */
      out[kind] = res; }
    out.shareShape = geos['goblin warrior'].attributes.position===geos['goblin'].attributes.position && geos['golden goblin'].attributes.position===geos['goblin'].attributes.position;
    out.goldOwn = geos['golden goblin']!==geos['goblin'];
    { const e = m3dInstance({}, HUM({head:'goblin', skin:'#6f9a4a', outfit:'rags', cloth:'#5a3a24', weapon:'scimitar', headScale:1.25, feet:'none'}, 0.72)); m3dPoseHumanoid(e.rig, 1.3, 0, 0, 0, 0, e); e.holder.updateMatrixWorld(true); const bb = new T.Box3().setFromObject(e.holder); out.oldH = +(bb.max.y - bb.min.y).toFixed(3); let sk = 0; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') sk++; }); out.oldSkin = sk; }
    return out; });
  console.log(JSON.stringify(r)); if (errs.length) throw new Error(errs.join(' | '));
  if (!r.kit || !r.none) throw new Error('the goblin kit: ' + r.kit + ' ' + r.none);
  for (const kind of ['goblin', 'goblin warrior', 'goblin archer', 'goblin shaman', 'goblin warlord', 'golden goblin']){ const a = r[kind];
    if (a.sk!==1 || a.part!=='mobk' || a.bones!==17) throw new Error(kind + ': one skinned body on the rig ' + JSON.stringify(a));
    if (a.nan) throw new Error(kind + ': NaN points ' + a.nan);
    if (a.stretch > 0.002) throw new Error(kind + ': poses tear it ' + a.stretch);
    if (Math.abs(a.low) > 0.02) throw new Error(kind + ': the feet on the ground ' + a.low);
    if (kind!=='golden goblin' && (!a.weapon || !(a.wpHand < 0.25))) throw new Error(kind + ': holds its weapon ' + a.weapon + ' ' + a.wpHand);
    if (kind!=='golden goblin' && !(a.green > 0.15)) throw new Error(kind + ': green-skinned ' + a.green);
  }
  if (!r.goblin.shield || !r['goblin warrior'].shield) throw new Error('the goblin and the warrior keep their shields');
  if (!r.grip) throw new Error('the kit has its fist (rig.grip)');
  for (const kind of ['goblin', 'goblin warrior']){ const a = r[kind]; if (a.mobk!=='goblin' || !(a.fold < -1)) throw new Error(kind + ': the shield hand folds behind the shield ' + a.mobk + ' ' + a.fold); }
  if (!(Math.abs(r['goblin archer'].fold) < 0.01)) throw new Error('no shield, the hand stays open: ' + r['goblin archer'].fold);
  if (!(r.goblin.h > r.oldH*0.8 && r.goblin.h < r.oldH*1.25)) throw new Error('about as tall as the old goblin: ' + r.goblin.h + ' to ' + r.oldH);
  if (!(r['goblin warlord'].h > r.goblin.h)) throw new Error('the warlord stands taller');
  if (!r.shareShape || !r.goldOwn) throw new Error('the tiers share the shape, the golden goblin its own colours');
  if (r.oldSkin) throw new Error('a plain humanoid wears no goblin kit');
};
