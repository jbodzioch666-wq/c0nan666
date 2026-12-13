// RS-294: the monster heads that were still boxes and balls are sculpted - fish-men, mind flayers, the umber hulk (whose mandibles
// open and snap); a dragonborn's helmets sit on his skull, his cowl opens wide for the snout.
// RS-961: brought up to date. The golems, sahuagin, anubis, gnolls, bugbears, yetis, kobolds and lizardfolk are image-to-3D kits now
// (RS-956 to RS-961): their heads are part of the kit's one skinned mesh, so for them the check is that the kit is on and its mesh is dense,
// and the gnoll's hinged jaw went with the old head. The player's figure is merged into one skinned mesh even with M3D_SKIN off (no
// drakeSkull or helmet mesh to find by name or by geometry), so the dragonborn checks watch which helmet m3dHelmGeo is asked for and
// measure the figure's vertices round the head instead; his own figure (o.dbn) seats helmets on its fitted head (FG.helmAt), so his cowl
// is the plain hood now, which fits round the snout (checked by eye in the zmhead4 probe's shot), not the wide one the raised group needed.
module.exports = async page=>{
  await page.evaluate(()=>mobkReady(Object.keys(MOBK_LIST)));
  await page.evaluate(()=>{ M3D_SKIN = false; if (M3D.tpl) M3D.tpl.clear(); });   /* (the parts as built, not merged into skinned meshes (RS-379) nor the atlas (RS-578): this test looks at them one by one) */
  const r = await page.evaluate(()=>{
    const out = {};
    const verts = h=>{ let n = 0, boxes = 0; h.traverse(x=>{ if (x.isMesh){ n += x.geometry.attributes.position.count; if (x.geometry.type==='BoxGeometry' && x.geometry.parameters.width > 0.05) boxes++; } }); return { n, boxes }; };
    for (const nm of ['dagannoth','aberrant thrall','umber hulk']){
      const pt0 = m3dPortrait({ nm }), e = m3dInstance({ nm }, pt0.o && pt0.o.mobk ? Object.assign({}, pt0, { o:Object.assign({}, pt0.o, { mobk:undefined }) }) : pt0), h = e.rig.head; out[nm] = verts(h);   /* (RS-969: the thrall and the umber hulk wear kits now - their sculpted heads are the stand-in's, built here without the kit) */
      if (nm==='umber hulk'){ m3dPoseHumanoid(e.rig, 0.7, 0, 0, 0, 0, e); const a = e.rig.mandibles.map(m=>m.rotation.y); m3dPoseHumanoid(e.rig, 0.7, 0, 1, 0, 0, e); out.mand = { n:e.rig.mandibles.length, open:+(Math.abs(e.rig.mandibles[0].rotation.y) - Math.abs(a[0])).toFixed(2) }; } }
    for (const nm of ['iron golem','ice golem','sahuagin raider','gnoll','anubis warden','bugbear','yeti','kobold','lizardfolk']){   /* (the kits) */
      const e = m3dInstance({ nm }, m3dPortrait({ nm })); let n = 0; e.holder.traverse(x=>{ if (x.isSkinnedMesh) n = Math.max(n, x.geometry.attributes.position.count); }); out[nm] = { mobk:e.rig.mobk || null, n }; }
    out.kits969 = {}; for (const nm of ['aberrant thrall','umber hulk']){ const e = m3dInstance({ nm }, m3dPortrait({ nm })); let n = 0; e.holder.traverse(x=>{ if (x.isSkinnedMesh) n = Math.max(n, x.geometry.attributes.position.count); }); out.kits969[nm] = { mobk:e.rig.mobk || null, n }; }   /* (RS-969 the kits over those two) */
    goToCharCreate(); G.ccLookTouched = false; ccSelectRace(RACES.findIndex(r=>r[0]==='Dragonborn')); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); o3Pref = false; try{ v3Pref = false; }catch(e){}
    for (const sl of ['head','chest','legs','arms','feet','cape','offhand','weapon']) G.gear[sl] = newItem();
    const asked = []; const hg0 = window.m3dHelmGeo; window.m3dHelmGeo = k=>{ asked.push(k); return hg0(k); };
    const fit = it=>{ G.gear.head = it; asked.length = 0; if (M3D.tpl) M3D.tpl.clear(); const look = rsPlayerLook(), e = m3dInstance({}, look); m3dPoseHumanoid(e.rig, 1.3, 0, 0, 0, 0, e); e.holder.updateMatrixWorld(true);
      const hp = new THREE.Vector3(); e.rig.head.getWorldPosition(hp); let n = 0, top = -Infinity, wide = 0; const v = new THREE.Vector3();
      e.holder.traverse(x=>{ if (!x.isMesh) return; const P = x.geometry.attributes.position; for (let k=0;k<P.count;k++){ if (x.isSkinnedMesh) x.getVertexPosition(k, v); else v.fromBufferAttribute(P, k); v.applyMatrix4(x.matrixWorld); n++; if (v.y > hp.y){ top = Math.max(top, v.y); if (v.y > hp.y + 0.06) wide = Math.max(wide, Math.abs(v.x - hp.x)); } } });
      return { helm:(look.o || look).helm || null, asked:asked.slice(), n, top:+(top - hp.y).toFixed(3), wide:+wide.toFixed(3) }; };
    out.bare = fit(newItem()); out.great = fit(rsMakeArmour('metal', 1, 'head')); out.cowl = fit(rsMakeArmour('hide', 2, 'head')); out.hat = fit(rsMakeArmour('cloth', 1, 'head'));
    window.m3dHelmGeo = hg0;
    return out; });
  const A = (c, m)=>{ if (!c) throw new Error(m+' :: '+JSON.stringify(r)); };
  for (const nm of ['dagannoth','aberrant thrall','umber hulk']) A(r[nm].n > 8000 && r[nm].boxes===0, nm+': a sculpted head, not boxes');
  for (const nm in r.kits969) A(r.kits969[nm].mobk && r.kits969[nm].n > 8000, nm+': its image-to-3D kit, a dense mesh (RS-969)');
  A(r.mand.n===2 && r.mand.open > 0.3, "the umber hulk's mandibles open as it winds up");
  for (const nm of ['iron golem','ice golem','sahuagin raider','gnoll','anubis warden','bugbear','yeti','kobold','lizardfolk']) A(r[nm].mobk && r[nm].n > 8000, nm+': its image-to-3D kit, a dense mesh');
  A(r.great.helm==='great' && r.great.asked.includes('great') && r.great.n > r.bare.n, "a dragonborn's full helm is built on him");
  A(r.cowl.helm==='cowl' && (r.cowl.asked.includes('hood') || r.cowl.asked.includes('hoodw')) && r.cowl.n > r.bare.n, "a dragonborn's cowl is built on him (on his own figure (o.dbn) FG.helmAt puts it on the fitted head, so the plain hood: the wide one (hoodw) was for the old raised helm group)");
  A(r.great.wide > r.bare.wide * 0.9 && r.great.top > 0.1, "the helm stands round and over his crown");
  console.log('mhead ok', JSON.stringify(r));
};
