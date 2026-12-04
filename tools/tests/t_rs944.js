// RS-944: a dragonborn in a great helm wears a mail neck guard over the long neck; not under an open helm or with no helm
module.exports = async page=>{ page.setDefaultTimeout(0); const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const r = await page.evaluate(()=>{ const T = THREE, out = {};
    goToCharCreate(); G.chosenRace = RACES.findIndex(r=>r[0]==='Dragonborn'); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing');
    for (const s of ['head','chest','legs','arms','feet','weapon','offhand','cape','ranged']) G.gear[s] = newItem();
    const mail = o2=>{ const h = new T.Group(), o = Object.assign({ skin:'#2a4aa8', hornStyle:4 }, o2); DBN.head(h, o, {}, { v:{ skin:o.skin }, C:'#5a2a24' }); let n = 0; h.traverse(q=>{ if (q.isMesh && q.geometry.type==='CylinderGeometry' && q.material.side===T.DoubleSide) n++; }); return n; };
    out.great = mail({ helm:'great' }); out.kettle = mail({ helm:'kettle' }); out.none = mail({});
    G.gear.head = rsMakeArmour('metal', 3, 'head'); G.gear.chest = rsMakeArmour('metal', 3, 'chest'); const pt = rsPlayerLook(); out.helm = pt.o.helm; const e = m3dInstance({}, pt); e.root.updateMatrixWorld(true); out.built = !!e.rig.head;
    return out; });
  const A = (c, m)=>{ if (!c) throw new Error(m + ' :: ' + JSON.stringify(r)); };
  A(r.great===1 && r.kettle===0 && r.none===0, 'a mail neck guard under a great helm only'); A(r.built, 'the figure in plate and a great helm builds');
  A(!errs.length, errs.join(' | ')); console.log('rs944 ok', JSON.stringify(r)); };
