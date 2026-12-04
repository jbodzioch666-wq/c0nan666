// RS-930: the wood elf modelled in Blender, worn by the townsfolk of a wood elf town: built whole on the same joints, lit by its own
// colours, standing on the ground, with green eyes that show; a robed one keeps the robe, the player's own figure is as it was
module.exports = async page=>{ page.setDefaultTimeout(0); const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const r = await page.evaluate(()=>{ const T = THREE, out = {};
    const mk = (o, k)=>{ G.villageRace = 'woodelf'; const pt = v3RaceDress(HUM(Object.assign({ outfit:'rags', cloth:'#6a4a2a' }, o)), k); G.villageRace = null; const e = m3dInstance({}, pt); return { pt, e }; };
    const look = (o, k)=>{ const { pt, e } = mk(o, k), R = e.rig; let tris = 0, nan = 0; e.root.updateMatrixWorld(true); const B = new T.Box3();
      for (let i=0;i<12;i++) m3dPoseHumanoid(R, i*0.2, i % 2, i===4 ? 1 : 0, i===5 ? 1 : 0, 0, e);
      m3dPoseHumanoid(R, 1, 0, 0, 0, 0, e); e.root.updateMatrixWorld(true);
      e.root.traverse(q=>{ if (!q.isMesh || !q.visible) return; for (let a = q.parent; a && a!==e.root; a = a.parent) if (!a.visible || a===R.weapon) return; const p = q.geometry.attributes.position, v = new T.Vector3(); tris += (q.geometry.index ? q.geometry.index.count : p.count)/3; for (let i=0;i<p.count;i+=5){ v.fromBufferAttribute(p, i); if (q.isSkinnedMesh) q.applyBoneTransform(i, v); v.applyMatrix4(q.matrixWorld); e.root.worldToLocal(v); if (!isFinite(v.x + v.y + v.z)) nan++; else B.expandByPoint(v); } });
      return { welf:pt.o.welf, outfit:pt.o.outfit, helm:pt.o.helm, weapon:pt.o.weapon, tris:Math.round(tris), nan, lo:+B.min.y.toFixed(3), hi:+B.max.y.toFixed(3), joints:R.legs.length + R.arms.length, quiver:!!R.quiver, bowParts:R.bowPiv ? !!R.bowPiv.getObjectByName('bowArrow') : null, stoop:R.stoop }; };
    out.plain = look({}, 0); out.bow = look({}, [0,1,2,3,4,5].find(k=>mk({}, k).pt.o.weapon==='bow')); out.fem = look({}, 1); out.robe = look({ outfit:'robe' }, 0); out.warden = look({ outfit:'chain', tabard:'#2a4a8a', emblem:'#d8b050', weapon:'spear', helm:'kettle', cape:'#2a3a6a' }, 0);
    const iris = WELF.geo('head', 'E'), c = iris.attributes.color, p = iris.attributes.position, I = iris.index.array; let vol = 0, n = 0;   // the irises face out
    for (let i=0;i<I.length;i+=3){ const a = I[i]; if (!(c.getY(a) > c.getX(a)*1.25 && c.getY(a) > c.getZ(a)*1.5)) continue; n++; const q = k=>new T.Vector3().fromBufferAttribute(p, I[i+k]); vol += q(0).dot(q(1).cross(q(2))); }
    out.iris = { n, vol };
    goToCharCreate(); G.chosenRace = RACES.findIndex(r=>r[0]==='Wood Elf'); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); out.me = !!rsPlayerLook().o.welf;
    return out; });
  const A = (c, m)=>{ if (!c) throw new Error(m + ' :: ' + JSON.stringify(r)); };
  for (const k of ['plain', 'bow', 'fem', 'robe', 'warden']){ const q = r[k]; A(q.welf && !q.nan && q.joints===4, k + ': built on the joints'); A(q.lo > -0.06 && q.lo < 0.02, k + ': stands on the ground'); A(q.hi > 1 && q.hi < 1.3, k + ': as tall as it should be'); A(q.tris > 40000 && q.tris < 220000, k + ': triangles'); }
  A(r.bow.quiver && r.bow.bowParts && !r.plain.quiver, 'one carries a longbow that can be drawn, and a quiver');
  A(r.robe.outfit==='robe', 'a robe stays a robe'); A(!r.warden.helm && r.warden.weapon==='spear', 'a warden keeps the spear, under the leaf cap');
  A(r.iris.n > 50 && r.iris.vol > 0, 'green irises, facing out'); A(!r.me, 'the player is as they were'); A(!errs.length, errs.join(' | '));
  console.log('rs930 ok', JSON.stringify(r)); };
