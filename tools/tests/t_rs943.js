// RS-943: helmets fit the dragonborn's snout: a great helm or a mask no longer squashes the snout but covers it with a metal guard shaped to it;
// every helm and the crown sit on the dragon's bigger skull (DBN.helmAt), for the player and for townsfolk
module.exports = async page=>{ page.setDefaultTimeout(0); const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const r = await page.evaluate(()=>{ const T = THREE, out = {};
    goToCharCreate(); G.chosenRace = RACES.findIndex(r=>r[0]==='Dragonborn'); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing');
    for (const s of ['head','chest','legs','arms','feet','weapon','offhand','cape','ranged']) G.gear[s] = newItem();
    const fwd = (o2, pick)=>{ const pt = rsPlayerLook(); pt.o = Object.assign({}, pt.o, o2); const e = m3dInstance({}, pt); m3dPoseHumanoid(e.rig, 1, 0, 0, 0, 0, e); e.root.updateMatrixWorld(true); const c = e.rig.head.getWorldPosition(new T.Vector3()), v = new T.Vector3(); let f = -9, metal = 0;
      e.root.traverse(q=>{ if (!q.isMesh || !q.visible) return; const p = q.geometry.attributes.position; for (let i=0;i<p.count;i+=3){ if (q.isSkinnedMesh) q.getVertexPosition(i, v); else v.fromBufferAttribute(p, i); v.applyMatrix4(q.matrixWorld); if (v.y > c.y - 0.01 && Math.abs(v.x - c.x) < 0.2){ f = Math.max(f, v.z - c.z); if (v.z - c.z > 0.12 && q.material && q.material.metalness > 0.5) metal++; } } });
      return { f:+f.toFixed(3), metal }; };
    out.bare = fwd({}); out.great = fwd({ helm:'great', helmCol:'#8a9098' }); out.mask = fwd({ helm:'mask', helmCol:'#8a9098' }); out.kettle = fwd({ helm:'kettle', helmCol:'#8a9098' });
    const h = new T.Group(), a = DBN.helmAt(h, 'kettle'), b = DBN.helmAt(h, 'crown'); out.at = [+a.position.y.toFixed(3), +a.scale.x.toFixed(2), +b.position.y.toFixed(3)];
    G.villageRace = 'dragon'; const tw = v3RaceDress(HUM({ outfit:'chain', tabard:'#2a4a8a', weapon:'spear', helm:'great' }), 2); const e = m3dInstance({}, tw); let ga = 0; e.root.traverse(q=>{ if (q.isGroup && q.scale.x > 1.04 && q.scale.x < 1.12) ga++; }); out.town = [!!tw.o.dbn, ga];
    return out; });
  const A = (c, m)=>{ if (!c) throw new Error(m + ' :: ' + JSON.stringify(r)); };
  A(r.great.f >= r.bare.f - 0.002 && r.great.metal > 0, 'under a great helm the snout is whole and covered in metal');
  A(r.mask.f >= r.bare.f - 0.002 && r.mask.metal > 0, 'a mask is a metal guard over the snout'); A(r.kettle.f >= r.bare.f - 0.002 && r.kettle.metal===0, 'an open helm leaves the snout bare');
  A(r.at[1] > 1.03 && r.at[2] < r.at[0], 'helms sit on the bigger skull, a crown lower down on it'); A(r.town[0] && r.town[1] > 0, 'townsfolk helms sit the same way');
  A(!errs.length, errs.join(' | ')); console.log('rs943 ok', JSON.stringify(r)); };
