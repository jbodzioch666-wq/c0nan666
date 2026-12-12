// RS-951/952: the tiefling's head, ears and horns are the image-to-3D ones (TFH_PARTS), fitted to the old skull: skin colours, face sliders, helms, four horns
module.exports = async page=>{
  const r = await page.evaluate(async ()=>{ const T = THREE, out = {}; goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing');
    const MATS = (()=>{ try{ m3dMat({}, '#ffffff', 'skin', true); return {}; }catch(e){ return new Map(); } })();
    out.parts = ['head', 'ears', 'horn0', 'horn1', 'horn2', 'horn3'].filter(k=>TFH_PARTS[k]).length + (TFHF_PARTS.head ? 1 : 0);   /* (RS-954: a woman's head in its own set) */
    const mk = x=>{ const o = Object.assign({ tfl:1, skin:'#b05050', iris:'#e0a020', hair:'#1c1612', hairStyle:'bald', hornStyle:0 }, x); Object.assign(o, tieflingLook(o)); delete o.eyes; const h = new T.Group(); TFL.head(h, o, MATS, { v:{ skin:o.skin } }); return { rig:{ head:h } }; };   /* (the head alone: a built figure merges its skin pieces) */
    const part = (e, n)=>{ let g = null; e.rig.head.traverse(q=>{ if (!g && q.userData && q.userData.part===n) g = q; }); return g; };
    const skinMesh = g=>{ let m = null; g.traverse(q=>{ if (q.isMesh && (!m || q.geometry.attributes.position.count > m.geometry.attributes.position.count)) m = q; }); return m; };
    const mean = m=>{ const c = m.geometry.attributes.color.array, a = [0, 0, 0]; for (let i=0;i<c.length;i+=3){ a[0] += c[i]; a[1] += c[i+1]; a[2] += c[i+2]; } const mc = m.material.color; return [a[0]*mc.r, a[1]*mc.g, a[2]*mc.b].map(v=>v/(c.length/3)); };
    const a = mk({}), hd = part(a, 'head'); out.head = !!hd; out.verts = hd ? skinMesh(hd).geometry.attributes.position.count : 0; out.brow = !!part(a, 'brow'); out.ears = !!part(a, 'ears'); out.horn = !!part(a, 'horn0');
    let eyeV = 0; hd.traverse(q=>{ if (q.isMesh && q.geometry.attributes.position.count < 2000) eyeV = q.geometry.attributes.position.count; }); out.eyeballs = eyeV;   /* RS-952: two whole eyeballs, one piece */
    const bb = new T.Box3().setFromObject(hd); out.box = [bb.min.x, bb.max.x, bb.max.y - bb.min.y].map(v=>+v.toFixed(3));
    const red = mean(skinMesh(hd)), vio = mean(skinMesh(part(mk({ skin:'#7a4a8a' }), 'head'))); out.red = red.map(v=>+v.toFixed(3)); out.vio = vio.map(v=>+v.toFixed(3));
    const P = e=>skinMesh(part(e, 'head')).geometry.attributes.position.array, p0 = P(mk({ face:{ noseLen:0, jaw:0 } })), p1 = P(mk({ face:{ noseLen:1, jaw:1 } })); let dm = 0; for (let i=0;i<p0.length;i++) dm = Math.max(dm, Math.abs(p0[i] - p1[i])); out.slide = +dm.toFixed(4);
    const f = mk({ fem:true }); out.fem = !part(f, 'headF') && !!part(f, 'head') && (()=>{ let a = 0, b = 0; part(f, 'head').traverse(q=>{ if (q.isMesh) a += q.geometry.attributes.position.count; }); hd.traverse(q=>{ if (q.isMesh) b += q.geometry.attributes.position.count; }); return a!==b; })();   /* (RS-954: her own head, from its own parts) */
    const g = mk({ outfit:'plate', helm:'great', leafDress:0 }); out.greatHorn = !!part(g, 'horn0'); out.greatEars = !!part(g, 'ears'); const c = mk({ crown:1 }); out.crownHorn = !!part(c, 'horn0');
    out.horns = [0, 1, 2, 3].map(k=>{ const h = part(mk({ hornStyle:k }), 'horn' + k); if (!h) return null; const b = new T.Box3().setFromObject(h); return +(b.max.x - b.min.x).toFixed(3); });
    const hr = mk({ hair:'#3a1418', hairStyle:'long' }); let hairN = 0; hr.rig.head.traverse(q=>{ if (q.isMesh && q.material && q.material.userData && q.material.userData.kind==='hair') hairN++; }); out.hairParts = hr.rig.head.children.length;
    return out; });
  console.log(JSON.stringify(r));
  if (r.parts!==7) throw new Error('the head, a woman\'s, ears and four horns: ' + r.parts);
  if (!r.head || r.verts < 6000) throw new Error('the image-to-3D head: ' + r.verts);
  if (r.eyeballs < 600 || r.eyeballs > 900) throw new Error('RS-952: the eyes are two round eyeballs: ' + r.eyeballs);
  if (r.brow) throw new Error('its brows are its own, no brow piece');
  if (!r.ears || !r.horn) throw new Error('ears and horns');
  if (!(r.vio[2] > r.vio[1]*1.2 && r.red[0] > r.red[2]*1.3)) throw new Error('takes the skin colour: ' + r.red + ' / ' + r.vio);
  if (r.slide < 0.003) throw new Error('the face sliders move it: ' + r.slide);
  if (!r.fem) throw new Error('a woman\'s head');
  if (r.greatHorn || r.greatEars || !r.crownHorn) throw new Error('no horns or ears in a great helm, horns with a crown');
  if (r.horns.some(v=>!v) || new Set(r.horns).size < 3) throw new Error('four horn styles: ' + r.horns);
};
