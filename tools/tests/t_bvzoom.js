// RS-204: the bestiary's model box zooms (wheel, pinch, + and - buttons) and, zoomed in, drags up and down along the creature;
// picking a creature keeps the list where you'd scrolled it; weapon hands are turned to close round the grip, and a one-handed
// axe leads with its blade
module.exports = async page=>{
  await page.evaluate(()=>{ M3D_SKIN = false; if (M3D.tpl) M3D.tpl.clear(); });   /* (the parts as built, not merged into skinned meshes (RS-379) nor the atlas (RS-578): this test looks at them one by one) */
  const r = await page.evaluate(async ()=>{
    const A = (c, msg)=>{ if (!c) throw new Error('assert: '+msg); }, out = {}, wait = ms=>new Promise(r=>setTimeout(r, ms));
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing');
    G.player.codexSeen = []; for (const k in MON_FAMILIES) for (const t of MON_FAMILIES[k].t) G.player.codexSeen.push(t[0]);
    G.bestSel = 'orc warrior'; setUi('bestiary'); for (let i=0;i<60 && !BV.e;i++) await wait(150);
    // zoom: the buttons, then the wheel
    const z0 = BV.zoom||1; document.querySelector('#bvSlot .bvzoom .btn').click(); A(BV.zoom > z0, 'the + button zooms in');
    const cv = document.querySelector('#bvSlot canvas'); cv.dispatchEvent(new WheelEvent('wheel', { deltaY:-300, bubbles:true, cancelable:true })); A(BV.zoom > z0*1.35, 'the wheel zooms in');
    for (let i=0;i<60 && !(BV.cam.position.z < 3.1/1.3);i++) await wait(100);   /* (the camera follows on the next frame - a software-rendered one can take a while) */
    out.camZ = +BV.cam.position.z.toFixed(2); A(BV.cam.position.z < 3.1/1.3, 'the camera moved in: '+out.camZ);
    document.querySelectorAll('#bvSlot .bvzoom .btn')[1].click(); for (let i=0;i<10;i++) bvZoom(1/1.5); A(BV.zoom===0.7, 'zoom has a floor');
    // picking a creature keeps the list's scroll
    const boxes = [...document.querySelectorAll('#overlay *')].filter(e=>e.scrollHeight > e.clientHeight + 20 && getComputedStyle(e).overflowY!=='visible');
    const list = boxes.find(b=>b.querySelector('[onclick^="bestPick"]')) || document.getElementById('overlay');
    list.scrollTop = 200; const want = list.scrollTop; A(want > 0, 'the list scrolls');
    const row = [...list.querySelectorAll('[onclick^="bestPick"]')].find(e=>{ const rr = e.getBoundingClientRect(), lr = list.getBoundingClientRect(); return rr.top > lr.top + 10 && rr.bottom < lr.bottom - 10; });
    row.click(); await wait(100);
    const list2 = [...document.querySelectorAll('#overlay *')].concat([document.getElementById('overlay')]).find(e=>e.scrollTop===want);
    out.scroll = [want, list2 ? list2.scrollTop : 0]; A(list2, 'the list stayed where it was: '+want);
    setUi('playing');
    // hands and axes
    await mobkReady([...new Set(['orc warrior', 'hobgoblin'].flatMap(n=>mobkNames(monsterPortraitFor(n))))]);
    const war = m3dInstance({ nm:'orc warrior' }, monsterPortraitFor('orc warrior')), hob = m3dInstance({ nm:'hobgoblin' }, monsterPortraitFor('hobgoblin'));
    const handMesh = arm=>arm.hand.children.find(o=>o.isMesh), inFist = e=>{ let q = e.rig.weapon; while (q && q!==e.rig.arms[0].hand) q = q.parent; return !!q; };
    /* (RS-963: since RS-957 the orc warrior, and every armed humanoid but Orcus since RS-960, is an image-to-3D kit - one skinned hide, no hand meshes to
       turn: its weapon sits in its own fist (K.grip, under the weapon hand). A figure that still has hand meshes is checked as before) */
    for (const e of [war, hob]){ if (e.rig.mobk) A(inFist(e), 'a kit holds its weapon in its weapon hand: ' + e.rig.mobk);
      else A(Math.abs(handMesh(e.rig.arms[0]).rotation.y - Math.PI/2) < 1e-6 && Math.abs(handMesh(e.rig.arms[1]).rotation.y + Math.PI/2) < 1e-6, 'weapon wrist a quarter anticlockwise, the other clockwise'); }
    A(war.rig.wk==='axe' && Math.abs(war.rig.weapon.rotation.y + Math.PI/2) < 1e-6, 'a one-handed axe is turned round');
    A(hob.rig.wk==='sword' && Math.abs(hob.rig.weapon.rotation.y + Math.PI/2) < 1e-6, 'and since RS-296 so is a sword, its edge leading');
    return out;
  });
  console.log(JSON.stringify(r));
};
