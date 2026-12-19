// RS-941 (head remade in RS-942): the dragonborn's head on the RS-940 body: a long snout well out in front of the neck,
// slit eyes, the creator's crest on it; a helm sits on it where it sat on the drake head; townsfolk the same
module.exports = async page=>{ page.setDefaultTimeout(0); const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const r = await page.evaluate(()=>{ const T = THREE, out = {};
    goToCharCreate(); G.chosenRace = RACES.findIndex(r=>r[0]==='Dragonborn'); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing');
    for (const s of ['head','chest','legs','arms','feet','weapon','offhand','cape','ranged']) G.gear[s] = newItem();
    const snout = pt=>{ const e = m3dInstance({}, pt); m3dPoseHumanoid(e.rig, 1, 0, 0, 0, 0, e); e.root.updateMatrixWorld(true); const c = e.rig.head.getWorldPosition(new T.Vector3()), v = new T.Vector3(); let n = 0, fwd = -9;
      e.root.traverse(q=>{ if (!q.isMesh || !q.visible) return; for (let a = q.parent; a && a!==e.root; a = a.parent) if (!a.visible) return; const p = q.geometry.attributes.position; for (let i=0;i<p.count;i+=3){ if (q.isSkinnedMesh) q.getVertexPosition(i, v); else v.fromBufferAttribute(p, i); v.applyMatrix4(q.matrixWorld); if (v.y > c.y - 0.01 && Math.abs(v.x - c.x) < 0.2){ n++; fwd = Math.max(fwd, v.z - c.z); } } });
      return { n, fwd:+fwd.toFixed(3), dbn:!!pt.o.dbn, leaf:!!pt.o.leafDress }; };
    out.player = snout(rsPlayerLook());
    out.crest = [0, 1, 2].map(f=>{ G.player.look = Object.assign({}, G.player.look, { feat:f }); return snout(rsPlayerLook()).n; });
    G.gear.head = rsMakeArmour('metal', 3, 'head'); out.helm = snout(rsPlayerLook()); G.gear.head = newItem();
    G.villageRace = 'dragon'; out.town = [0, 1, 2, 3].map(i=>snout(v3RaceDress(HUM({ outfit:'rags', cloth:'#6a4a2a' }), i)).fwd);
    return out; });
  const A = (c, m)=>{ if (!c) throw new Error(m + ' :: ' + JSON.stringify(r)); };
  A(r.player.dbn && r.player.leaf && r.player.fwd > 0.13, 'the player is on the new body, in the war-tunic, with the long drake snout');
  A(new Set(r.crest).size > 1, 'each crest choice changes the head'); A(r.helm.fwd > 0.05, 'a helm goes on over the head (RS-942: a closed helm tucks the snout in)');
  A(r.town.every(f=>f > 0.13), 'townsfolk have the drake snout too'); A(!errs.length, errs.join(' | ')); console.log('rs941 ok', JSON.stringify(r)); };
