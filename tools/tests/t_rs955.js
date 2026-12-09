// RS-955: a bare tiefling's body from the waist to the wrists is one skin bound to the torso, upper arms and forearms (no rigid arm pieces), to the elbows under gloves; the head's own neck is cut off under the jaw and closes onto the body's neck
module.exports = async page=>{ const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const r = await page.evaluate(()=>{ const T = THREE, out = {}; goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing');
    out.data = ['bodyB', 'bodyBF'].map(k=>{ const d = TFB_PARTS[k] && TFB_PARTS[k].S; return d ? { k, w:!!d.w, b:!!d.b, n:!!d.n, n0:d.n0 } : { k }; });
    out.head = [TFH_PARTS, TFHF_PARTS].map(P=>P.head.S.lo[1]);
    const mk = x=>{ const o = Object.assign({ tfl:1, skin:'#b05050', hair:'#1c1612', hairStyle:'bald', outfit:'none', legWear:'skin', leafDress:0, tail:'spade', dwfC:TFL_CLOTH[0], dwfG:TFL_TRIM[0] }, x); Object.assign(o, tieflingLook(o)); const e = m3dInstance({}, HUM(o)); m3dPoseHumanoid(e.rig, 1, 0, 0, 0, 0, e); e.holder.updateMatrixWorld(true);
      const sk = [], rigid = []; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part && q.userData.part.startsWith('bodyB')) sk.push(q); if (q.userData && /^(upper|fore|torsoB)/.test(q.userData.part || '')) rigid.push(q.userData.part); });
      const wide = ()=>{ e.holder.updateMatrixWorld(true); let lo = Infinity, hi = -Infinity, top = -Infinity; const v = new T.Vector3(); for (const m of sk){ m.skeleton.update(); const n = m.geometry.attributes.position.count; for (let i=0;i<n;i+=7){ m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (!isFinite(v.x)) return NaN; lo = Math.min(lo, v.x); hi = Math.max(hi, v.x); top = Math.max(top, v.y); } } return [hi - lo, top]; };
      const rest = wide(); for (const a of e.rig.arms) a.sh.rotation.z = a.s*1.3; const out2 = wide(); for (const a of e.rig.arms){ a.sh.rotation.z = 0; a.el.rotation.x = -1.5; } const bent = wide();
      return { sk:sk.length, bones:sk[0] ? sk[0].skeleton.bones.length : 0, idx:sk[0] ? sk[0].geometry.index.count : 0, rigid, rest, out:out2, bent, own:sk[0] ? sk[0].skeleton.bones[1].parent===e.rig.arms[0].sh : false }; };
    out.man = mk({}); out.woman = mk({ fem:true }); out.gloved = mk({ gloves:{ col:'#4a3420', kind:'leather' } }); out.coat = mk({ leafDress:1 }); out.plate = mk({ outfit:'plate' });
    return out; });
  console.log(JSON.stringify(r)); if (errs.length) throw new Error(errs.join(' | '));
  for (const d of r.data) if (!d.w || !d.b || !d.n || !(d.n0 > 3000)) throw new Error(d.k + ' carries its joints and normals: ' + JSON.stringify(d));
  for (const y of r.head) if (y < -0.03) throw new Error('the head keeps its old neck: ' + y);
  for (const k of ['man', 'woman', 'gloved']){ const a = r[k]; if (a.sk < 1 || a.bones!==5 || !a.own) throw new Error(k + ': no body skin on its own joints ' + JSON.stringify(a)); if (a.rigid.length) throw new Error(k + ': rigid arm pieces left ' + a.rigid);
    if (!(a.out[0] > a.rest[0]*1.5)) throw new Error(k + ': the arms lift with the shoulders ' + a.rest + ' -> ' + a.out); if (!(a.out[1] > 0)) throw new Error(k + ': bad points'); }
  if (!(r.gloved.idx < r.man.idx*0.9)) throw new Error('under gloves the skin stops at the elbows: ' + r.gloved.idx + ' / ' + r.man.idx);
  if (r.coat.sk || r.plate.sk) throw new Error('a coat or armour wears no body skin');
};
