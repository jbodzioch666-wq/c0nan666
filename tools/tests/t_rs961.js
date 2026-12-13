// RS-961: fourteen image-to-3D monster kits (tools/mob3d), batch 5: stone, iron, ice and sand golems, the ushabti, the sahuagin, the hag,
// the dryad, the mephit, the imp, the succubus, the balor, the vrock and the anubis warden, each one skinned mesh on the humanoid rig (mobKit,
// MKIT) worn by every portrait of its family (and two champions on the knight kit): on the ground, no NaN or torn points through walk and
// attack poses, the portrait's own weapon in hand, the old figure's height (the head, or for the golems, whose heads sit low, the top);
// kin by mobTint/mobSkin/mobDye. The winged kits fold their own wings (bones 17 to 20, m3dPoseMkWings) at rest and spread them to strike or
// fly, and draw no generic wings or tail of their own; the imp, succubus and mephit carry their own tails (bone 16). The warlock's familiars
// and the treasure imp use these kits (the aberrant thrall, the vine horror and the umber hulk, left old here, have their own since RS-969)
const FAM = { stonegolem:['animated statue', 'mine golem', 'the buried titan'], irongolem:['iron golem'], icegolem:['ice golem', 'ice golem elder', 'the frozen titan'],
  sandgolem:['sand golem', 'the sandstorm titan'], ushabti:['ushabti', 'tomb colossus'], sahuagin:['sahuagin raider', 'deep one hybrid', 'deep one elder', 'merrow', 'merfolk raider'],
  hag:['sea hag', 'bog hag'], dryad:['dryad', 'ancient dryad queen'], mephit:['dust mephit', 'ice mephit'], imp:['imp', 'treasure imp'], succubus:['succubus'], balor:['balor'],
  vrock:['vrock'], anubis:['anubis warden'], knight:["castellan's blade", "king's champion"] };
const WINGED = ['mephit', 'imp', 'succubus', 'balor', 'vrock'], TAILED = ['mephit', 'imp', 'succubus'], FACED = ['ushabti', 'hag', 'dryad'], GOLEM = ['stonegolem', 'irongolem', 'icegolem', 'sandgolem'];
/* (the old figures' head and top at probe size, measured on RS-960's html by t_zhead961) */
const OLD = { 'animated statue':[0.659, 0.788], 'mine golem':[0.701, 0.839], 'the buried titan':[0.808, 0.966], 'iron golem':[0.762, 0.912], 'ice golem':[0.683, 0.817], 'ice golem elder':[0.762, 0.912],
  'the frozen titan':[0.808, 0.966], 'sand golem':[0.683, 0.817], 'the sandstorm titan':[0.808, 0.966], ushabti:[0.61, 0.73], 'tomb colossus':[0.793, 0.949], 'sahuagin raider':[0.61, 0.759],
  'deep one hybrid':[0.61, 0.759], 'deep one elder':[0.671, 0.834], merrow:[0.732, 0.91], 'merfolk raider':[0.61, 0.759], 'sea hag':[0.586, 0.704], 'bog hag':[0.586, 0.704], dryad:[0.61, 0.747],
  'ancient dryad queen':[0.659, 0.806], 'dust mephit':[0.451, 0.569], 'ice mephit':[0.451, 0.569], imp:[0.434, 0.547], 'treasure imp':[0.434, 0.547], succubus:[0.598, 0.753], balor:[0.793, 0.999],
  vrock:[0.61, 0.768], 'anubis warden':[0.659, 0.863], "castellan's blade":[0.659, 0.83], "king's champion":[0.683, 0.836] };
module.exports = async page=>{ await page.evaluate(()=>mobkReady(Object.keys(MOBK_LIST))); const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const r = await page.evaluate(([FAM, WINGED])=>{ const T = THREE, out = { K:{} }; goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing');
    const poses = [[1.3, 0, 0, 0], [0.37, 1, 0, 0], [1.2, 1, 0, 0], [1.3, 0, 1, 0], [1.3, 0, 0, 1], [2.0, 1, 0.5, 0.3]];
    for (const kit in FAM){ const R = MOBK_RIGS[kit]; out.K[kit] = { kit:!!mobKit(kit) && !!R && typeof MOBK_PARTS[kit].skin==='object', grip:(R.grip || []).length===3, wing:!!R.wing, tail:!!R.tail, face:typeof R.face==='string', inList:!!MOBK_LIST[kit] };
      for (const kind of FAM[kit]){ const pt = MONSTER_PORTRAITS[kind], e = m3dInstance({}, pt), res = { kind, pt:!!pt, wantW:!!(pt && pt.o && pt.o.weapon && pt.o.weapon!=='claws'), lift:pt ? pt.lift || 0 : 0 };
        const sk = []; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') sk.push(q); }); res.sk = sk.length; const m = sk[0]; if (!m){ out[kind] = res; continue; }
        res.bones = m.skeleton.bones.length; res.mobk = e.rig.mobk; res.geo = m.geometry; res.weapon = !!e.rig.weapon && !!e.rig.weapon.parent;
        res.genWings = (e.rig.wings || []).length; res.mkWings = (e.rig.mkWings || []).length; res.tfx = !!e.rig.tfxTail;
        { let gw = 0; e.holder.traverse(q=>{ if (q.isMesh && !q.isSkinnedMesh && /wing|tail/i.test(q.userData.part || '')) gw++; }); res.genParts = gw; }
        const P = m.geometry.attributes.position, I = m.geometry.index.array, v = new T.Vector3(); let nan = 0, worst = 0, low = Infinity;
        for (const [t, mv, wd, st] of poses){ m3dPoseHumanoid(e.rig, t, mv, wd, st, 0, e); e.holder.updateMatrixWorld(true); m.skeleton.update(); const Q = new Float32Array(P.count*3);
          for (let k=0;k<P.count;k++){ m.getVertexPosition(k, v); v.applyMatrix4(m.matrixWorld); if (!isFinite(v.x + v.y + v.z)) nan++; Q[k*3] = v.x; Q[k*3+1] = v.y; Q[k*3+2] = v.z; if (t===1.3 && !mv && !wd && !st) low = Math.min(low, v.y); }
          let bad = 0; const s = m.matrixWorld.getMaxScaleOnAxis();
          for (let i=0;i<I.length;i+=3) for (const [a, b] of [[I[i], I[i+1]], [I[i+1], I[i+2]], [I[i], I[i+2]]]){ const r0 = Math.hypot(P.getX(a)-P.getX(b), P.getY(a)-P.getY(b), P.getZ(a)-P.getZ(b))*s, r1 = Math.hypot(Q[a*3]-Q[b*3], Q[a*3+1]-Q[b*3+1], Q[a*3+2]-Q[b*3+2]); if (r1 > r0*4 && r1 > 0.01){ bad++; break; } }
          worst = Math.max(worst, bad/(I.length/3)); }
        res.nan = nan; res.stretch = +worst.toFixed(5); res.low = +low.toFixed(4);
        if (res.mkWings){   /* (the wings: their span across, folded at rest and spread to strike; a flyer's (lift) always spread) */
          const span = ()=>{ e.holder.updateMatrixWorld(true); m.skeleton.update(); let x0 = Infinity, x1 = -Infinity; const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight;
            for (let k=0;k<P.count;k++){ let w = 0; for (let c=0;c<4;c++) if (si.getComponent(k, c) >= 17) w += sw.getComponent(k, c); if (w < 0.9) continue; m.getVertexPosition(k, v); v.applyMatrix4(m.matrixWorld); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); } return x1 - x0; };
          m3dPoseHumanoid(e.rig, 1.3, 0, 0, 0, 0, e); res.spanRest = +span().toFixed(3); m3dPoseHumanoid(e.rig, 1.3, 0, 1, 0, 0, e); res.spanWind = +span().toFixed(3);
          { let n = 0; const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight; for (let k=0;k<P.count;k++){ let w = 0, a = 0; for (let c=0;c<4;c++){ const b = si.getComponent(k, c); if (b >= 17) w += sw.getComponent(k, c); if ([2, 6, 7, 8, 12, 13, 14, 0, 3, 4, 5, 9, 10, 11].includes(b)) a += sw.getComponent(k, c); } if (w > 0.1 && a > 0.1) n++; } res.wingMix = n; } }
        m3dPoseHumanoid(e.rig, 1.3, 0, 0, 0, 0, e); e.holder.updateMatrixWorld(true);
        if (e.rig.weapon){ const wp = new T.Vector3(), hp = new T.Vector3(); new T.Box3().setFromObject(e.rig.weapon).getCenter(wp); e.rig.arms[0].hand.getWorldPosition(hp); res.wpHand = +wp.distanceTo(hp).toFixed(3); e.rig.arms[1].hand.getWorldPosition(hp); res.wpHand = Math.min(res.wpHand, +wp.distanceTo(hp).toFixed(3)); }
        { const hp = new T.Vector3(); e.rig.head.getWorldPosition(hp); res.head = +hp.y.toFixed(3); m.geometry.computeBoundingBox(); const bb = new T.Box3().setFromObject(m); res.top = +bb.max.y.toFixed(3); }
        out[kind] = res; } }
    for (const kit in FAM){ const g = FAM[kit].map(k=>out[k].geo).filter(Boolean); out.K[kit].share = g.every(x=>x.attributes.position===g[0].attributes.position); }
    { /* (kin: the mean colour of each, to tell the family apart) */ const mean = k=>{ const c = out[k].geo.attributes.color.array, s = [0, 0, 0]; for (let i=0;i<c.length;i+=3){ s[0] += c[i]; s[1] += c[i+1]; s[2] += c[i+2]; } return s.map(x=>+(x/(c.length/3)).toFixed(3)); };
      out.mean = {}; for (const k of ['animated statue', 'mine golem', 'ushabti', 'tomb colossus', 'sea hag', 'bog hag', 'dust mephit', 'ice mephit', 'imp', 'treasure imp', 'sahuagin raider', 'merfolk raider', 'ice golem', 'the frozen titan', 'knight', "castellan's blade", "king's champion"]){ if (!out[k]){ const e = m3dInstance({}, MONSTER_PORTRAITS[k]); let mm = null; e.holder.traverse(q=>{ if (q.isSkinnedMesh && !mm) mm = q; }); out[k] = { geo:mm.geometry }; } out.mean[k] = mean(k); } }
    for (const k in out) if (out[k] && out[k].geo) delete out[k].geo;
    out.fam = {}; for (const k of ['imp', 'vrock', 'succubus', 'balor']){ const nm = COMPANION_KINDS[k].nm, pt = monsterPortraitFor(nm), e = m3dInstance({ nm }, pt); out.fam[k] = { nm, mobk:e.rig.mobk || null, wings:(e.rig.mkWings || []).length }; }
    out.left = {}; for (const k of []){   /* (RS-969 gave the aberrant thrall, the vine horror and the umber hulk kits of their own: t_rs969 checks them) */ const pt = MONSTER_PORTRAITS[k]; out.left[k] = pt ? (pt.o && pt.o.mobk) || null : 'none'; }
    { const hd = k=>{ const e = m3dInstance({ nm:k }, MONSTER_PORTRAITS[k]); m3dPoseHumanoid(e.rig, 1.3, 0, 0, 0, 0, e); e.holder.updateMatrixWorld(true); const hp = new T.Vector3(); e.rig.head.getWorldPosition(hp); return +hp.y.toFixed(3); };
      out.game = {}; for (const k of ['goblin', 'orc', 'imp', 'sahuagin raider', 'iron golem', 'balor', 'the frozen titan']) out.game[k] = hd(k); }
    return out; }, [FAM, WINGED]);
  console.log(JSON.stringify(r)); if (errs.length) throw new Error(errs.join(' | '));
  for (const kit in FAM){ const K = r.K[kit]; if (!K.kit || !K.inList) throw new Error(kit + ': no kit'); if (!K.share) throw new Error(kit + ': its portraits share one shape'); if (!K.grip) throw new Error(kit + ': the kit has its fist (rig.grip)');
    const winged = WINGED.includes(kit); if (K.wing!==winged) throw new Error(kit + (winged ? ': its own wings (rig.wing)' : ': no wings')); if (kit!=='knight' && K.tail!==TAILED.includes(kit)) throw new Error(kit + ': its tail ' + K.tail);
    if (kit!=='knight' && K.face!==FACED.includes(kit)) throw new Error(kit + ': face texture ' + K.face + ' (the human-like faces carry one, the monsters keep the model\'s own paint)');
    for (const kind of FAM[kit]){ const a = r[kind]; if (!a.pt) throw new Error(kind + ': a portrait');
      if (a.sk!==1 || a.mobk!==kit || a.bones!==(winged ? 21 : 17)) throw new Error(kind + ': one skinned ' + kit + ' body on the rig ' + JSON.stringify(a));
      if (a.nan) throw new Error(kind + ': NaN points ' + a.nan);
      if (a.stretch > 0.004) throw new Error(kind + ': poses tear it ' + a.stretch);
      if (Math.abs(a.low) > 0.02) throw new Error(kind + ': the feet on the ground ' + a.low);
      if (a.wantW!==a.weapon) throw new Error(kind + ': keeps its own weapon (or none) ' + a.wantW + ' ' + a.weapon);
      if (a.weapon && !(a.wpHand < 0.3*Math.max(1, a.head/0.6))) throw new Error(kind + ': holds its weapon ' + a.wpHand);
      const [oh, ot] = OLD[kind], ok = GOLEM.includes(kit) || kit==='ushabti' ? Math.abs(a.top - ot) < ot*0.1 : Math.abs(a.head - oh) < oh*0.12;
      if (!ok) throw new Error(kind + ': as tall as the old figure: head ' + a.head + ' / ' + oh + ', top ' + a.top + ' / ' + ot);
      if (winged){ if (a.mkWings!==2 || a.genWings || a.genParts) throw new Error(kind + ': its own wings only ' + JSON.stringify(a));
        if (a.lift ? !(a.spanRest > a.spanWind*0.8) : !(a.spanWind > a.spanRest*1.2)) throw new Error(kind + ': the wings half fold at rest (still showing beside the shoulders, so not as narrow as a full fold) and spread to strike (a flyer\'s stay spread) ' + a.spanRest + ' ' + a.spanWind);
        if (a.wingMix > 300) throw new Error(kind + ': the wings keep off the arms, head and legs ' + a.wingMix); }
      if (TAILED.includes(kit) && !a.tfx) throw new Error(kind + ': its tail on the hips'); } }
  const M = r.mean, lum = c=>0.2126*c[0] + 0.7152*c[1] + 0.0722*c[2], blu = c=>c[2]/Math.max(0.01, c[0]);
  if (!(blu(M.ushabti) > blu(M['tomb colossus'])*1.3)) throw new Error('the tomb colossus is sandstone, not turquoise ' + JSON.stringify(M));
  if (!(blu(M['ice mephit']) > blu(M['dust mephit'])*1.5)) throw new Error('the ice mephit is icy ' + JSON.stringify(M));
  if (!(M['treasure imp'][1] > M.imp[1]*1.5)) throw new Error('the treasure imp is gilded ' + JSON.stringify(M));
  if (!(blu(M['merfolk raider']) > blu(M['sahuagin raider'])*1.1)) throw new Error('the merfolk are bluer than the sahuagin ' + JSON.stringify(M));
  if (!(M['mine golem'][0] > M['mine golem'][2]*1.05)) throw new Error('the mine golem is brown stone ' + JSON.stringify(M));
  if (Math.abs(lum(M['sea hag']) - lum(M['bog hag'])) + Math.abs(M['sea hag'][1] - M['bog hag'][1]) < 0.005) throw new Error('the sea hag and the bog hag differ ' + JSON.stringify(M));
  if (!(M["castellan's blade"][0] > M.knight[0]*1.05)) throw new Error('the castellan\'s blade wears red ' + JSON.stringify(M));
  for (const k in r.fam){ const f = r.fam[k]; if (f.mobk!==k || f.wings!==2) throw new Error('the warlock\'s ' + k + ' familiar is the ' + k + ' kit ' + JSON.stringify(f)); }
  for (const k in r.left) if (r.left[k]) throw new Error(k + ' stays on the old model ' + r.left[k]);
  const g = r.game; if (!(g['iron golem'] > g.orc*1.15) || !(g.balor > g['iron golem']) || !(g['the frozen titan'] > g.orc*1.5)) throw new Error('the big ones stay big in the game ' + JSON.stringify(g));
  if (!(g.imp < g.goblin)) throw new Error('the imp is small ' + JSON.stringify(g));
};
