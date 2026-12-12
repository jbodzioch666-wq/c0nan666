// RS-942: the dragonborn's head and coat remade in Blender after painted dragonborn: the Blender head again (not the old drake), each crest its own
// piece (crest1-3), the eyes glowing in the creator's eye colour, the long snout kept; the coat's high collar and layered pauldrons in the parts
module.exports = async page=>{ page.setDefaultTimeout(0); const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const r = await page.evaluate(()=>{ const T = THREE, out = {};
    goToCharCreate(); G.chosenRace = RACES.findIndex(r=>r[0]==='Dragonborn'); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing');
    for (const s of ['head','chest','legs','arms','feet','weapon','offhand','cape','ranged']) G.gear[s] = newItem();
    const parts = pt=>{ const e = m3dInstance({}, pt), p = {}; e.root.traverse(q=>{ if (q.userData.part) p[q.userData.part] = 1; }); return Object.keys(p); };
    out.parts = parts(rsPlayerLook());
    out.crest = [0, 1, 2].map(f=>{ G.player.look = Object.assign({}, G.player.look, { feat:f }); return parts(rsPlayerLook()).filter(k=>/^crest/.test(k)).join(); });
    const g = DBN.put(new T.Group(), 'head', {}, { v:{ skin:'#2a4aa8' }, C:'#5a2a24', Y:'#30c040' }, 1); out.glow = g.children.filter(q=>q.material.isMeshBasicMaterial).map(q=>q.material.color.getHexString());
    out.keys = ['head', 'headF', 'ears', 'crest1', 'crest2', 'crest3', 'chest', 'upperC'].filter(k=>!(k in DBN_PARTS));
    G.gear.head = rsMakeArmour('metal', 3, 'head'); out.helm = parts(rsPlayerLook()).filter(k=>/^crest/.test(k)).length; G.gear.head = newItem();
    return out; });
  const A = (c, m)=>{ if (!c) throw new Error(m + ' :: ' + JSON.stringify(r)); };
  A(r.parts.includes('head') && !r.keys.length, 'the Blender head and coat pieces are in'); A(r.crest.join('|')==='crest1|crest2|crest3', 'each crest choice is its own piece');
  A(r.glow.length > 0, 'the eyes glow'); A(r.helm===0, 'a helm hides the crest'); A(!errs.length, errs.join(' | ')); console.log('rs942 ok', JSON.stringify(r)); };
