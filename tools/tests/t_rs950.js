// RS-950: tiefling townsfolk are image-to-3D bodies (TFX): four of them, skinned, painted in each person's skin and hair, with a swaying tail
module.exports = async page=>{
  const r = await page.evaluate(async ()=>{ const T = THREE, out = {}; goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing');
    out.kits = TFX.length; G.villageRace = 'tiefling'; const seen = new Set(), sexes = {}, built = [];
    for (let i=0;i<40;i++){ const dr = v3VillagerLook(i); if (dr.o.tfx==null) continue; seen.add(dr.o.tfx); sexes[dr.o.tfx] = (sexes[dr.o.tfx] || '') + (dr.o.fem ? 'f' : 'm'); if (built.length < 6) built.push(dr); }
    out.seen = [...seen].sort(); out.sexes = sexes;
    out.guard = (()=>{ const g = v3RaceDress(HUM({ outfit:'chain', helm:'kettle', weapon:'spear' }), 0); return g.o.tfx==null; })();
    const geos = [], stretch = [];
    for (const dr of built){ const e = m3dInstance({}, dr); let sk = null, n = 0; e.holder.traverse(q=>{ if (q.isSkinnedMesh){ sk = q; n++; } });
      if (!sk){ out.noSkin = true; continue; } out.bones = sk.skeleton.bones.length; out.meshes = n; out.tail = !!e.rig.tfxTail; geos.push([dr.o.tfx, dr.o.skin, dr.o.hair, sk.geometry]);
      const P = sk.geometry.attributes.position, I = sk.geometry.index.array, v = new T.Vector3(), Q = new Float32Array(P.count*3);
      m3dPoseHumanoid(e.rig, 0.37, 1, 0, 0, 0, e); e.holder.updateMatrixWorld(true); sk.skeleton.update();
      for (let k=0;k<P.count;k++){ sk.getVertexPosition(k, v); Q[k*3] = v.x; Q[k*3+1] = v.y; Q[k*3+2] = v.z; }
      let bad = 0; for (let t=0;t<I.length;t+=3) for (const [a, b] of [[I[t], I[t+1]], [I[t+1], I[t+2]]]){ const r0 = Math.hypot(P.getX(a)-P.getX(b), P.getY(a)-P.getY(b), P.getZ(a)-P.getZ(b)), r1 = Math.hypot(Q[a*3]-Q[b*3], Q[a*3+1]-Q[b*3+1], Q[a*3+2]-Q[b*3+2]); if (r1 > 0.03 && r1 > r0*4){ bad++; break; } }
      stretch.push(bad/(I.length/3));
      const bb = new T.Box3().setFromObject(e.holder); out.h = +(bb.max.y - bb.min.y).toFixed(3);
      const t0 = e.rig.tfxTail.rotation.y; m3dPoseHumanoid(e.rig, 2.1, 0, 0, 0, 0, e); out.sway = Math.abs(e.rig.tfxTail.rotation.y - t0) > 0.01; }
    out.stretch = Math.max(...stretch);
    G.villageRace = 'human'; { const e = m3dInstance({}, v3VillagerLook(4)); m3dPoseHumanoid(e.rig, 2.1, 0, 0, 0, 0, e); e.holder.updateMatrixWorld(true); const bb = new T.Box3().setFromObject(e.holder); out.hh = +(bb.max.y - bb.min.y).toFixed(3); }
    const a = geos.find(g=>g[0]===geos[0][0] && (g[1]!==geos[0][1] || g[2]!==geos[0][2])), g0 = geos[0];
    out.paint = a ? (a[3]!==g0[3] && a[3].attributes.position===g0[3].attributes.position && a[3].attributes.color.array.some((x, k)=>Math.abs(x - g0[3].attributes.color.array[k]) > 0.02)) : 'none';
    const same = geos.filter(g=>g[0]===g0[0] && g[1]===g0[1] && g[2]===g0[2]); out.shared = same.every(g=>g[3]===g0[3]);
    const S = TFX_PARTS[0].skin, k = atob(S.k); let skinV = 0, hairV = 0; for (let i=0;i<k.length;i++){ if (k.charCodeAt(i)===1) skinV++; else if (k.charCodeAt(i)===2) hairV++; } out.cls = [skinV, hairV];
    G.villageRace = null; return out; });
  console.log(JSON.stringify(r));
  if (r.kits!==4) throw new Error('four TFX bodies: ' + r.kits);
  if (r.seen.join()!=='0,1,2,3') throw new Error('all four bodies in a town: ' + r.seen);
  for (const k of [0, 1]) if (/f/.test(r.sexes[k] || '')) throw new Error('the men are men: ' + JSON.stringify(r.sexes));
  for (const k of [2, 3]) if (/m/.test(r.sexes[k] || '')) throw new Error('the women are women: ' + JSON.stringify(r.sexes));
  if (!r.guard) throw new Error('a guard in chain keeps the made figure');
  if (r.noSkin || r.meshes!==1 || r.bones!==17) throw new Error('one skinned mesh of 17 bones: ' + r.meshes + ' ' + r.bones);
  if (!r.tail || !r.sway) throw new Error('the tail has a bone of its own and sways');
  if (r.stretch > 0.01) throw new Error('walking tears it: ' + r.stretch);
  if (!(r.h > r.hh*0.85 && r.h < r.hh*1.2)) throw new Error('as tall as other townsfolk: ' + r.h + ' to ' + r.hh);
  if (r.paint!==true) throw new Error('painted per person, sharing the shape: ' + r.paint);
  if (!r.shared) throw new Error('the same colouring shares one geometry');
  if (r.cls[0] < 300 || r.cls[1] < 300) throw new Error('skin and hair classes: ' + r.cls);
};
