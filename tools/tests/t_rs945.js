// RS-945: every piece of dragonborn headgear is fitted to the dragon's skull (DBN.fitHead): a shape set inside the skull is pushed out to clear it,
// one well outside is left alone, and every helm, hood, hat and crown builds on the player and townsfolk without errors
module.exports = async page=>{ page.setDefaultTimeout(0); const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const r = await page.evaluate(()=>{ const T = THREE, out = {};
    goToCharCreate(); G.chosenRace = RACES.findIndex(r=>r[0]==='Dragonborn'); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing');
    for (const s of ['head','chest','legs','arms','feet','weapon','offhand','cape','ranged']) G.gear[s] = newItem();
    const h = new T.Group(); DBN.head(h, { skin:'#2a4aa8', hornStyle:4 }, {}, { v:{ skin:'#2a4aa8' }, C:'#5a2a24' });
    const rad = rr=>{ const hg = new T.Group(); h.add(hg); const m = new T.Mesh(new T.SphereGeometry(rr, 24, 16), new T.MeshBasicMaterial()); m.position.y = 0.09; hg.add(m); DBN.fitHead(hg, h, 'head'); const p = m.geometry.attributes.position, v = new T.Vector3(); let mx = 0; for (let i=0;i<p.count;i++) mx = Math.max(mx, v.fromBufferAttribute(p, i).length()); h.remove(hg); return +mx.toFixed(3); };
    out.small = rad(0.05); out.big = rad(0.3);
    out.kinds = {}; for (const k of ['great','mask','winged','kettle','horned','dwarf','cowl','bandana','wizard','nemes']){ const pt = rsPlayerLook(); pt.o = Object.assign({}, pt.o, { helm:k, helmCol:'#8a9098' }); const e = m3dInstance({}, pt); out.kinds[k] = !!e.rig.head; }
    { const pt = rsPlayerLook(); pt.o = Object.assign({}, pt.o, { crown:'#d8b040' }); out.kinds.crown = !!m3dInstance({}, pt).rig.head; }
    G.villageRace = 'dragon'; const tw = v3RaceDress(HUM({ outfit:'chain', tabard:'#2a4a8a', weapon:'spear', helm:'kettle' }), 2); out.town = !!m3dInstance({}, tw).rig.head;
    return out; });
  const A = (c, m)=>{ if (!c) throw new Error(m + ' :: ' + JSON.stringify(r)); };
  A(r.small > 0.06, 'a shape inside the skull is pushed out to clear it'); A(Math.abs(r.big - 0.3) < 0.002, 'a shape well clear of the skull is left alone');
  A(Object.values(r.kinds).every(Boolean) && r.town, 'every helm, hood, hat and crown builds'); A(!errs.length, errs.join(' | ')); console.log('rs945 ok', JSON.stringify(r)); };
