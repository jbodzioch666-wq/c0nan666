// RS-282: a cloak that hangs from both shoulders - its yoke curves round behind the neck, clear of the pauldrons, and it
// falls in folds to a flared hem, pinned with a cord and two brooches, swaying with the stride; a kite shield (curved face,
// iron rim and rivets, a cross) for anyone with an emblem - knights, and you with a metal kiteshield - point down; round
// shields stay round
module.exports = async page=>{
  await page.evaluate(()=>{ M3D_SKIN = false; if (M3D.tpl) M3D.tpl.clear(); });   // (the parts as built, not merged into skinned meshes - this test looks at them one by one)
  const r = await page.evaluate(()=>{
    const out = {};
    const info = pt=>{ const e = m3dInstance({}, pt), rig = e.rig; m3dPoseHumanoid(rig, 0.7, 0, 0, 0, 0, e); e.holder.updateMatrixWorld(true);
      const c = rig.cape, cp = c && c.geometry.attributes.position; let top = [], hem = [], brooch = 0;
      if (cp) for (let i=0;i<cp.count;i++){ const y = cp.getY(i); if (y > -0.01) top.push([cp.getX(i), cp.getZ(i)]); if (y < -0.5) hem.push(cp.getX(i)); }
      (rig.torsoIn || rig.torso).children.forEach(x=>{ if (x.isMesh && x.geometry.type==='SphereGeometry' && Math.abs(x.position.y - 0.3) < 0.001 && Math.abs(Math.abs(x.position.x) - 0.085*(pt.o.bulk||1)) < 0.001) brooch++; });
      const sg = rig.shield; let kite = false, round = false, pointY = null, midY = null;
      if (sg){ const f = sg.children[0]; kite = f.geometry.type==='ExtrudeGeometry'; round = f.geometry.type==='LatheGeometry';
        if (kite){ const p = f.geometry.attributes.position; let zmin = 1, imin = 0; for (let i=0;i<p.count;i++) if (p.getZ(i) < zmin){ zmin = p.getZ(i); imin = i; }
          const v = new THREE.Vector3(p.getX(imin), p.getY(imin), p.getZ(imin)); f.localToWorld(v); pointY = v.y; midY = sg.getWorldPosition(new THREE.Vector3()).y; } }
      const topW = top.length ? Math.max(...top.map(q=>q[0])) - Math.min(...top.map(q=>q[0])) : 0, hemW = hem.length ? Math.max(...hem) - Math.min(...hem) : 0;
      const shoulderZ = top.filter(q=>Math.abs(Math.abs(q[0]) - 0.1) < 0.02).map(q=>q[1]);
      return { cape:!!c, topW:+topW.toFixed(3), hemW:+hemW.toFixed(3), shoulderZ:shoulderZ.length ? +Math.max(...shoulderZ).toFixed(3) : null, brooch, kite, round, pointY, midY }; };
    const OLDKN = HUM({outfit:'plate', weapon:'sword', shield:{col:'#e0e0e0',rim:'#8a8a8a',emblem:'#b02424'}, helm:'great', cape:'#8a2424'}, 1.04);   /* (RS-960: the knight foe is a scanned kit with no drawn cape now; the plate knight he was stands in) */
    out.knight = info(OLDKN); out.goblin = info(m3dPortrait({ nm:'goblin' }));
    goToCharCreate(); G.ccLookTouched = false; ccSelectRace(RACES.findIndex(r=>r[0]==='Human')); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); o3Pref = false; try{ v3Pref = false; }catch(e){}
    for (const sl of ['head','chest','legs','arms','feet','cape']) G.gear[sl] = newItem(); G.gear.offhand = rsMakeArmour('metal', 2, 'offhand'); G.gear.cape = newItem();
    out.player = info(rsPlayerLook());
    const sway = (()=>{ const e = m3dInstance({}, OLDKN), c = e.rig.cape, hem = ()=>{ const p = c.geometry.attributes.position; return p.getZ(p.count - 1) + p.getZ(p.count - 19); };   /* (RS-458: cloth, stepped as it walks) */
      m3dPoseHumanoid(e.rig, 0.3, 1, 0, 0, 0, e); const a = hem(); for (let i=0;i<40;i++){ e.holder.position.z += 0.035; m3dPoseHumanoid(e.rig, 0.3 + i/60, 1, 0, 0, 0, e); e.holder.updateMatrixWorld(true); m3dCapeCloth(c, e.rig, 1/60); } return Math.abs(hem() - a); })();
    out.sway = +sway.toFixed(3);
    return out; });
  const A = (c, m)=>{ if (!c) throw new Error(m+' :: '+JSON.stringify(r)); };
  A(r.knight.cape && r.knight.topW > 0.27 && r.knight.hemW > r.knight.topW*1.15, 'the cloak spans the shoulders and flares to the hem');
  A(r.knight.shoulderZ !== null && r.knight.shoulderZ > -0.04, 'the yoke lies over the shoulders and the pauldrons (RS-415: it used to stop in a line behind them, floating off the back)');
  A(r.knight.brooch===2, 'a brooch at each shoulder');
  A(r.knight.kite && r.knight.pointY < r.knight.midY - 0.1, 'the knight carries a kite shield, point down');
  A(r.goblin.round && !r.goblin.kite, 'the goblin keeps a round shield');
  A(r.player.kite, 'your metal kiteshield is a kite shield');
  A(r.sway > 0.005, 'the cloak sways with the stride');
  console.log('cloak ok', JSON.stringify(r));
};
