// RS-246: the dwarf after Bakshi's - short and immensely broad on short thick legs, a big nose and heavy brow, and a great
// beard to the belt with gold-bound braids; a clean-shaven dwarf has no great beard; the dwarven townsfolk look the same
module.exports = async page=>{
  await page.evaluate(()=>{ M3D_SKIN = false; if (M3D.tpl) M3D.tpl.clear(); });   // (the parts as built, not merged into skinned meshes - this test looks at them one by one)
  const r = await page.evaluate(()=>{
    const out = {};
    const mk = nm=>{ goToCharCreate(); G.ccLookTouched = false; ccSelectRace(RACES.findIndex(r=>r[0]===nm)); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); o3Pref = false; try{ v3Pref = false; }catch(e){} };
    const build = ()=>{ const pt = rsPlayerLook(), e = m3dInstance({}, pt), [R] = e.rig.arms; return { o:pt.o, hipY:e.rig.hipY, shX:Math.abs(R.sh.position.x) }; };
    mk('Human'); const hu = build();
    mk('Dwarf'); const dw = build(); out.dw = { beard:dw.o.greatBeard, nose:dw.o.bigNose, brow:dw.o.heavyBrow, buckle:dw.o.buckle, broad:dw.o.broad, head:dw.o.headScale, hipY:dw.hipY, shX:dw.shX }; out.hu = { hipY:hu.hipY, shX:hu.shX };
    // RS-247: a full beard and the long braid are different beards
    const beardSig = st=>{ G.player.look = Object.assign({}, lookOf(G.player), { beard:st }); const pt = rsPlayerLook(), e = m3dInstance({}, pt); let n = 0, rings = 0; e.root.updateMatrixWorld(true); const b = new THREE.Box3(); e.rig.head.traverse(x=>{ if (x.isMesh){ n++; b.expandByObject(x); } if (x.name==='beardRing') rings++; }); return [n + '/' + (b.max.x - b.min.x).toFixed(3) + '/' + b.min.y.toFixed(3), rings]; };   /* (RS-932: the rings are named, the shapes told apart by their parts and size) */
    out.full = beardSig(3); out.braid = beardSig(4);
    // RS-248: more braided styles - twin braids, three braids, a braided moustache, a forked beard - each its own shape
    out.styles = LOOK_BEARD.length; out.sigs = [3,4,5,6,7,8,9,10,11,12,13].map(st=>beardSig(st).join(':'));
    G.player.look = Object.assign({}, lookOf(G.player), { beard:0 }); out.shaven = !!rsPlayerLook().o.greatBeard;
    const f = v3RaceDress(v3VillagerLook(1), 1); G.villageRace = 'dwarf'; const f2 = v3RaceDress(v3VillagerLook(1), 1); out.folk = { beard:!!f2.o.greatBeard, broad:f2.o.broad, nose:!!f2.o.bigNose };
    return out; });
  // RS-247: the figure previews hold still until you drag them
  const spin = await page.evaluate(async ()=>{ const wait = ms=>new Promise(r=>setTimeout(r, ms)); goToCharCreate(); renderOverlay(); await wait(500); LP.hold = 0; const y0 = LP.yaw, heads = []; for (let i=0;i<6;i++){ await wait(600); heads.push(LP.e && LP.e.rig.head ? +LP.e.rig.head.rotation.y.toFixed(3) : 0); } return [y0, LP.yaw, Math.max(...heads.map(Math.abs))]; });
  r.spin = spin;
  const A = (c, m)=>{ if (!c) throw new Error(m+' :: '+JSON.stringify(r)); };
  A(r.dw.beard && r.dw.nose && r.dw.brow && r.dw.buckle && r.dw.broad > 1.1 && r.dw.head >= 1.14, 'the dwarf look');
  A(r.dw.hipY < r.hu.hipY && r.dw.shX > r.hu.shX, 'short legs, wide shoulders: '+JSON.stringify([r.dw, r.hu]));
  A(!r.shaven, 'a clean-shaven dwarf has no great beard');
  A(r.braid[1] - r.full[1]===3 && r.full[0]!==r.braid[0], 'a full beard and the long braid differ: the braid has its gold rings (RS-247): '+JSON.stringify([r.full, r.braid]));
  A(r.spin[0]===r.spin[1] && r.spin[2]===0, 'the preview does not turn by itself, nor its head (RS-248): '+JSON.stringify(r.spin));
  A(r.styles===14 && new Set(r.sigs).size===11, 'eleven different long beards, nine of them braided (RS-248/249): '+JSON.stringify(r.sigs));
  A(r.folk.beard && r.folk.broad > 1.1 && r.folk.nose, 'the dwarven townsfolk look the same');
  console.log('dwarf ok');
};
