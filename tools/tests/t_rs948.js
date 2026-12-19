// RS-948: Orcus remade by image-to-3D from the reference sheets and rigged in Blender - one skinned body (ORC_PARTS.skin) on bones at the rig's
// own joints (ORC_RIG), so he bends at the shoulder, hip and knee with no seams; his glowing eyes and the Wand of Orcus are pieces of their own
module.exports = async page=>{ page.setDefaultTimeout(0); const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const r = await page.evaluate(()=>{ const T = THREE, out = {};
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing');
    const e = m3dInstance({}, MONSTER_PORTRAITS['orcus']), sk = []; e.root.traverse(q=>{ if (q.isSkinnedMesh) sk.push(q); });
    out.skinned = sk.length; const m = sk.find(q=>q.userData.part==='orcus'); out.orc = !!m; if (!m) return out;
    const g = m.geometry, S = ORC_PARTS.skin; out.verts = g.attributes.position.count; out.tris = g.index.count/3; out.bones = m.skeleton.bones.length; out.names = S.bones.length;
    const rig = e.rig, by = (a, s)=>a.find(q=>q.s===s), want = [rig.hips, rig.torsoIn, rig.head]; for (const s of [-1, 1]){ const l = by(rig.legs, s), a = by(rig.arms, s); want.push(l.hip, l.knee, l.ankle, a.sh, a.el, a.hand); } for (const s of [-1, 1]) want.push(by(rig.wings, s).w);
    out.hosted = m.skeleton.bones.every((b, i)=>b.parent===want[i]);
    out.hipY = rig.hipY===ORC_RIG.hipY; out.shoulder = Math.abs(by(rig.arms, -1).sh.position.x - ORC_RIG.sh[0]) < 1e-6 && Math.abs(by(rig.arms, 1).sh.position.x + ORC_RIG.sh[0]) < 1e-6;
    const sw = g.attributes.skinWeight, si = g.attributes.skinIndex; let hv = -1, fv = -1;   /* a vertex all on the head, one all on the right hoof */
    for (let i=0;i<sw.count && (hv < 0 || fv < 0);i++){ if (sw.getX(i) > 0.99 && si.getX(i)===2 && hv < 0) hv = i; if (sw.getX(i) > 0.99 && si.getX(i)===5 && fv < 0) fv = i; }
    const at = i=>{ e.root.updateMatrixWorld(true); const v = new T.Vector3().fromBufferAttribute(g.attributes.position, i); m.applyBoneTransform(i, v); return v; };
    const h0 = at(hv), f0 = at(fv); rig.head.rotation.y += 0.6; const h1 = at(hv), f1 = at(fv); rig.head.rotation.y -= 0.6;
    out.headTurns = h0.distanceTo(h1) > 0.01; out.hoofStays = f0.distanceTo(f1) < 1e-6;
    m3dPoseHumanoid(rig, 0.37, 1, 0, 0.55, 0, e); e.root.updateMatrixWorld(true); const bx = new T.Box3().setFromObject(e.root); out.h = +(bx.max.y - bx.min.y).toFixed(3);
    let wd = null; if (rig.weapon) rig.weapon.traverse(q=>{ if (q.userData.part==='wand') wd = q; }); out.wand = !!wd && !rig.twoHand;
    const ey = []; e.root.traverse(q=>{ if (q.userData.part==='eyes') ey.push(q.children.length); }); out.eyes = ey.join();
    return out; });
  const A = (c, m)=>{ if (!c) throw new Error(m + ' :: ' + JSON.stringify(r)); };
  A(r.orc && r.skinned >= 1, 'Orcus is one skinned body'); A(r.verts > 30000 && r.tris > 60000, 'made from the image-to-3D mesh, in detail');
  A(r.bones===17 && r.names===17 && r.hosted, 'his seventeen bones each on the rig joint it was weighted to'); A(r.hipY && r.shoulder, 'the rig moved to his own joints');
  A(r.headTurns && r.hoofStays, 'turning his head moves his face and not his hooves'); A(r.h > 1, 'he stands up mid-stride'); A(r.wand, 'the Wand of Orcus in one fist'); A(r.eyes==='1', 'his eyes glow');
  A(!errs.length, errs.join(' | ')); console.log('rs948 ok', JSON.stringify(r)); };
