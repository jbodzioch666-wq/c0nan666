// RS-946: Orcus, the Demon Prince of the Undead, modelled in Blender (ORC_PARTS): his own head with horns and beard, a bare torso and belly, goat's legs on
// hooves, clawed hands, his own bat wings (one piece, mirrored), a scorpion's tail, and the Wand of Orcus in his right fist, held in one hand
module.exports = async page=>{ page.setDefaultTimeout(0); const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const r = await page.evaluate(()=>{ const T = THREE, out = {};
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing');
    const pt = MONSTER_PORTRAITS['orcus']; out.has = !!pt;
    const e = m3dInstance({}, pt), p = {}; e.root.traverse(q=>{ if (q.userData.part) p[q.userData.part] = (p[q.userData.part]||0) + 1; }); out.parts = p;
    out.keys = ['skin', 'eyes', 'wand'].filter(k=>!(k in ORC_PARTS));
    out.wings = (e.rig.wings||[]).map(w=>w.w.children.filter(c=>c.userData.part==='wing').map(c=>Math.sign(c.scale.x)).join()).join('|');
    out.twoHand = !!e.rig.twoHand; let wd = null; if (e.rig.weapon) e.rig.weapon.traverse(q=>{ if (q.userData.part==='wand') wd = q; }); out.wand = !!wd;
    m3dPoseHumanoid(e.rig, 1, 0, 0, 0, 0, e); e.root.updateMatrixWorld(true); const bx = new T.Box3().setFromObject(e.root); out.h = +(bx.max.y - bx.min.y).toFixed(3); out.nan = isNaN(out.h);
    const glow = []; e.root.traverse(q=>{ if (q.isMesh && q.material && q.material.isMeshBasicMaterial) glow.push(q.material.color.getHexString()); }); out.glow = glow.length;
    return out; });
  const A = (c, m)=>{ if (!c) throw new Error(m + ' :: ' + JSON.stringify(r)); };
  A(r.has && !r.keys.length, 'the Orcus look and all his Blender pieces are in'); A(r.parts.orcus===1 && r.parts.eyes===1, 'he is his own model (RS-948: one skinned body), with his eyes');
  A(r.wings.split('|').length===2, 'a wing joint each side'); A(r.wand && !r.twoHand, 'the Wand of Orcus in one fist'); A(r.glow > 0, 'his eyes and the runes glow');
  A(!r.nan && r.h > 1.1, 'he stands up'); A(!errs.length, errs.join(' | ')); console.log('rs946 ok', JSON.stringify(r)); };
