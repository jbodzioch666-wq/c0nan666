// RS-954: a tiefling woman's own head and bare limbs, the bare body (RS-955: one skin, bodyB) and pelvis (both sexes) and the tail are image-to-3D pieces; the tail bends along its curve
module.exports = async page=>{ const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const r = await page.evaluate(()=>{ const T = THREE, out = {}; goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing');
    const NAMES = ['bodyB', 'pelvisB', 'bodyBF', 'pelvisBF', 'upperF', 'foreF', 'thighF', 'shinF', 'footF', 'openF', 'tail']; out.missing = NAMES.filter(k=>!(k in TFB_PARTS)); out.headF = ['head', 'ears', 'horn0', 'horn1', 'horn2', 'horn3'].filter(k=>!(k in TFHF_PARTS));
    const cnt = g=>{ let n = 0; g.traverse(q=>{ if (q.isMesh) n += q.geometry.attributes.position.count; }); return n; };
    const info = name=>{ const g = new T.Group(); TFL.put(g, name, {}, { v:{ skin:'#b05050' } }, 1); g.updateMatrixWorld(true); const b = new T.Box3().setFromObject(g); return { n:cnt(g), lo:b.min.toArray().map(v=>+v.toFixed(3)), hi:b.max.toArray().map(v=>+v.toFixed(3)) }; };
    out.parts = {}; for (const k of NAMES) out.parts[k] = info(k);
    const hd = fem=>{ const o = Object.assign({ tfl:1, skin:'#b05050', hair:'#1c1612', hairStyle:'bald', fem }, {}); Object.assign(o, tieflingLook(o)); const g = new T.Group(); TFL.head(g, o, {}, { v:{ skin:o.skin } }); g.updateMatrixWorld(true); const b = new T.Box3().setFromObject(g); return { n:cnt(g), w:+(b.max.x - b.min.x).toFixed(3), h:+(b.max.y - b.min.y).toFixed(3) }; };
    out.hm = hd(false); out.hf = hd(true);
    const pts = [new T.Vector3(0, 0, 0), new T.Vector3(0, -0.05, -0.08), new T.Vector3(0, -0.16, -0.12), new T.Vector3(0.03, -0.26, -0.1), new T.Vector3(0.05, -0.3, -0.04)];
    const tg = TFL.tailOn(pts, {}, { v:{ skin:'#b05050' } }, 1); const tb = new T.Box3().setFromObject(tg); out.tail = { n:cnt(tg), lo:tb.min.toArray().map(v=>+v.toFixed(3)), hi:tb.max.toArray().map(v=>+v.toFixed(3)) }; out.tailSame = TFL.tailOn(pts, {}, { v:{ skin:'#b05050' } }, 1).children[0].geometry===tg.children[0].geometry;
    const mk = x=>{ const o = Object.assign({ tfl:1, skin:'#b05050', hair:'#1c1612', hairStyle:'bald', outfit:'none', legWear:'skin', leafDress:0, tail:'spade', dwfC:TFL_CLOTH[0], dwfG:TFL_TRIM[0] }, x); Object.assign(o, tieflingLook(o)); const e = m3dInstance({}, HUM(o)); for (let i=0;i<6;i++) m3dPoseHumanoid(e.rig, i*0.3, i % 2, 0, i===3 ? 1 : 0, 0, e); m3dPoseHumanoid(e.rig, 1, 0, 0, 0, 0, e); e.holder.updateMatrixWorld(true); const b = new T.Box3().setFromObject(e.holder); let nan = 0; e.holder.traverse(q=>{ if (q.isMesh){ const p = q.geometry.attributes.position.array; for (let i=0;i<p.length;i+=97) if (!isFinite(p[i])) nan++; } }); return { y0:+b.min.y.toFixed(3), h:+(b.max.y - b.min.y).toFixed(3), n:cnt(e.holder), nan, tail:!!e.rig.tail, chest:!!e.rig.chestMesh }; };
    out.man = mk({}); out.woman = mk({ fem:true }); out.coat = mk({ fem:true, leafDress:1 }); out.plate = mk({ fem:true, outfit:'plate', helm:'great' }); out.human = mk({ tfl:0, hmn:1, tail:null });
    return out; });
  console.log(JSON.stringify(r)); if (errs.length) throw new Error(errs.join(' | '));
  if (r.missing.length || r.headF.length) throw new Error('pieces missing: ' + r.missing + ' ' + r.headF);
  const P = r.parts; for (const k in P) if (P[k].n < 800) throw new Error(k + ' is too plain to be the image-to-3D piece: ' + P[k].n);
  for (const [k, len] of [['upperF', 0.1816], ['foreF', 0.1855], ['thighF', 0.23], ['shinF', 0.191]]) if (P[k].lo[1] > -len*0.95 || P[k].lo[1] < -len - 0.06) throw new Error(k + ' reaches its joint: ' + P[k].lo[1]);
  if (Math.abs(P.footF.lo[1] + 0.048) > 0.004) throw new Error('her soles on the ground: ' + P.footF.lo[1]);
  for (const k of ['bodyB', 'bodyBF']) if (P[k].hi[1] < 0.33 || P[k].hi[1] > 0.47 || P[k].hi[0] < 0.1 || P[k].hi[0] > 0.18) throw new Error(k + ' fits the rig: ' + P[k].hi);
  if (P.upperF.hi[0] - P.upperF.lo[0] >= 0.075) throw new Error('her arm is slim: ' + (P.upperF.hi[0] - P.upperF.lo[0]));
  if (r.hf.n < 8000 || r.hf.n===r.hm.n) throw new Error('her head is her own: ' + r.hf.n + ' / ' + r.hm.n);
  if (r.tail.n < 2000 || !r.tailSame) throw new Error('the tail, built once: ' + r.tail.n + ' ' + r.tailSame);
  if (r.tail.lo[1] > -0.3 || r.tail.lo[1] < -0.42 || r.tail.hi[1] > 0.03 || Math.abs(r.tail.lo[2]) > 0.2) throw new Error('the tail follows its curve: ' + r.tail.lo + ' / ' + r.tail.hi);
  for (const k of ['man', 'woman', 'coat', 'plate']){ const a = r[k]; if (a.nan) throw new Error(k + ': bad points'); if (Math.abs(a.y0 - r.human.y0) > 0.02) throw new Error(k + ' stands on the ground: ' + a.y0 + ' vs ' + r.human.y0); if (a.h < 0.6 || a.h > 1.0) throw new Error(k + ' height ' + a.h); if (!a.tail) throw new Error(k + ': no tail'); }
  if (r.man.chest || r.woman.chest) throw new Error('the bare torso is the made one'); if (r.woman.n < 60000) throw new Error('bare woman: too few points ' + r.woman.n);
};
