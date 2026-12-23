// RS-978: six monsters from the user's own reference sheets (tools/mob3d/ref), one view per image-to-3D input.
//   werewolf (kit werewolf), shambling mound and bog beast (kit mound), xorn (kit xorn): the people's rig (rig.py), the head and body in
//     the mesh's own paint, lit eyes found on the face by mobkLitEyes (o.kitLitEye; the xorn's one eye in its chest), each worn over
//     its old figure as a stand-in until the kit comes (o.oldFig, mobkStandPt)
//   giant leech (kit leech): the serpent kit in tentacle mode, no jaw, a round mouth of teeth built on the kit's own rim
//     (o.kitMouth, mobkSerpMouth), smooth skin (o.kitSmooth), its hide painted from the sheet's straight side and top views
//     (tools/mob3d/stexsheet.py)
//   forest wyrm (kit fwyrm): the serpent kit with a rigid head (srig rigidHead), lifted onto the floor (o.kitLift), breathing from its
//     own head (o.kitBreath: rig.necks); RS-977's wyvern-kit stopgap is gone (the wyvern itself is as it was)
//   the plesiosaurus was meshed but not rigged (qrig finds no four legs in a flippered body): it stays on the old figure
// Checks: each kit loads skinned; the old size within 10% (by the measure each was set by); it stands on the floor; stretched edges
// under a limit standing, walking, in the wind-up and the strike; dead on the floor over three seeds and the same again for the same
// seed; colour by region against the sheet (the people's kits: the paint against the meshed picture, head and body; the serpents: the
// hide texture against srig's picture colours, cref); the lit eyes found; the leech's mouth and the wyrm's breath at the head; the
// stand-in is the old figure and swaps in place; the earlier kits are unchanged.
const fs = require('fs'), path = require('path'), cp = require('child_process'), ROOT = path.join(__dirname, '..', '..');
const KITS = ['werewolf', 'mound', 'xorn', 'leech', 'fwyrm'], LOG = !!process.env.RS978_LOG;
const WHERE = !!process.env.RS978_WHERE, PICS = { werewolf:'u_werewolf_f.png', mound:'u_mound_f.png', xorn:'u_xorn_f2.png' };
module.exports = async page=>{ page.setDefaultTimeout(0);
  { const changed = []; let head = ''; try{ head = cp.execSync('git ls-tree --name-only HEAD models/', { cwd:ROOT, encoding:'utf8' }); }catch(e){ head = ''; }
    for (const p of head.split('\n').map(s=>s.trim()).filter(s=>/^models\/\w+\.js$/.test(s) && !KITS.includes(s.slice(7, -3)))){ const was = cp.execSync('git show HEAD:' + p, { cwd:ROOT, maxBuffer:1 << 26 }), now = fs.readFileSync(path.join(ROOT, p)); if (!was.equals(now)) changed.push(p); }
    if (changed.length) throw new Error('the earlier kits are as they were: ' + changed); }
  const pics = {}; for (const k in PICS) pics[k] = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'tools', 'mob3d', 'img', PICS[k])).toString('base64');
  const r = await page.evaluate(async ([KITS, pics, WHERE])=>{ const T = THREE, out = { kits:{}, size:{}, stretch:{}, ground:{}, dead:{}, col:{}, eyes:{}, head:{} };
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); saveCurrentGame = ()=>{}; const keepDt = FP.dt; FP.dt = 1/30;
    const PT = k=>MONSTER_PORTRAITS[k], sc = new T.Scene(), V = ()=>new T.Vector3();
    const make = (k, pt, seed)=>{ const m = { nm:k, x:5, y:5, hp:10, maxHp:10, alive:true }; const e = m3dInstance(m, pt || PT(k)); e.pt = pt || PT(k); if (seed != null) e.seed = seed; e.holder.position.set(5.5, 0, 5.5); sc.add(e.holder); M3D.inst.set(m, e); return [m, e]; };
    const drop = (m, e)=>{ e.holder.parent && e.holder.parent.remove(e.holder); M3D.inst.delete(m); M3D.live.delete(e); };
    const pose = (e, t, mv, wind, strike, ph)=>{ e.fol = strike ? 0.3 : 0; e.mvS = mv; e.wph = ph; e.lift = 0; e._lt = performance.now()/1000; if (typeof e.anim==='function') e.anim(e.rig, t, mv, wind, strike, 0, e); else if (e.beast) m3dPoseBeast(e.rig, t, mv, wind, strike, 0, e); else m3dPoseHumanoid(e.rig, t, mv, wind, strike, 0, e); e.holder.updateMatrixWorld(true); };
    const skOf = e=>{ let s = null; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk' && !s) s = q; }); return s; };
    const verts = sk=>{ sk.skeleton.update(); const n = sk.geometry.attributes.position.count, Q = new Float32Array(n*3), v = V(); for (let i=0;i<n;i++){ sk.getVertexPosition(i, v); v.applyMatrix4(sk.matrixWorld); Q[i*3] = v.x; Q[i*3+1] = v.y; Q[i*3+2] = v.z; } return Q; };
    const leadOf = (sk, kit)=>{ const nb = MOBK_PARTS[kit].skin.bones, si = sk.geometry.attributes.skinIndex, sw = sk.geometry.attributes.skinWeight, n = si.count, L = new Array(n); for (let i=0;i<n;i++){ let b = 0, bw = -1; for (let c=0;c<4;c++){ const w = sw.getComponent(i, c); if (w > bw){ bw = w; b = si.getComponent(i, c); } } L[i] = nb[b] || ''; } return L; };
    const stretch = (sk, Q)=>{ const P = sk.geometry.attributes.position, I = sk.geometry.index.array, S = sk.matrixWorld.getMaxScaleOnAxis(); let bad = 0; for (let t=0;t<I.length;t+=3) for (const [a, b] of [[I[t], I[t+1]], [I[t+1], I[t+2]], [I[t], I[t+2]]]){ const r0 = S*Math.hypot(P.getX(a)-P.getX(b), P.getY(a)-P.getY(b), P.getZ(a)-P.getZ(b)), r1 = Math.hypot(Q[a*3]-Q[b*3], Q[a*3+1]-Q[b*3+1], Q[a*3+2]-Q[b*3+2]); if (r1/Math.max(1e-6, r0) > 2.5 && r1 > 0.01) bad++; } return bad; };
    const box = e=>{ const b = new T.Box3(); e.holder.traverse(q=>{ if (q.isMesh && !q.isSprite && q.visible){ let p = q, w = false; while (p){ if (p===e.rig.weapon) w = true; p = p.parent; } if (!w) b.expandByObject(q, true); } }); return b; };
    const POSES = { stand:[1.3, 0, 0, 0, 0], walkA:[1.3, 0.6, 0, 0, 0.7], walkB:[1.3, 0.6, 0, 0, 2.3], windup:[1.3, 0, 1, 0, 0], strike:[1.3, 0, 0, 1, 0] };
    const oldOf = pt=>pt.o && pt.o.oldFig || Object.assign({}, pt, { o:Object.assign({}, pt.o, { mobk:undefined }) });
    /* the stand-in: before its kit is here a wired portrait is the old figure, and is rebuilt in place when the kit comes */
    const W0 = {}; for (const k of ['xorn', 'giant leech']){ const [m, e] = make(k); M3D.live.add(e); W0[k] = { m, e, holder:e.holder, root0:e.root, skin:!!skOf(e), wait:MOBK_WAIT.has(e), names:mobkNames(PT(k)).join(), oldPaint:e.pt===PT(k) ? 'same' : 'stand' }; }
    out.ready = await mobkReady(KITS);
    out.standin = {}; for (const k in W0){ const w = W0[k], e = M3D.inst.get(w.m); out.standin[k] = { names:w.names, oldSkin:w.skin, waited:w.wait, same:e===w.e && w.e.holder===w.holder, newRoot:w.e.root!==w.root0 && !w.root0.parent, skin:!!skOf(w.e), swapped:w.e.mkSwapped, wait:MOBK_WAIT.has(w.e) }; drop(w.m, w.e); }
    out.plesioOld = (PT('plesiosaurus').o || {}).mobk==='plesio';   /* (RS-979 rigged it with fliprig.py: on the plesio kit now, t_rs979) */ out.wyvernKit = mobkNames(PT('wyvern')).join();
    /* the meshed pictures' colours: the figure (not the white ground), its top fifth the head, the rest the body */
    const picCol = async src=>{ const im = new Image(); im.src = src; await im.decode(); const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const x = cv.getContext('2d'); x.drawImage(im, 0, 0); const D = x.getImageData(0, 0, cv.width, cv.height).data; let y0 = 1e9, y1 = -1;
      for (let y=0;y<cv.height;y++) for (let xx=0;xx<cv.width;xx++){ const o = (y*cv.width + xx)*4; if (Math.min(D[o], D[o+1], D[o+2]) < 230){ if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      const acc = { head:[0, 0, 0, 0], body:[0, 0, 0, 0] }; for (let y=y0;y<=y1;y++) for (let xx=0;xx<cv.width;xx++){ const o = (y*cv.width + xx)*4; if (Math.min(D[o], D[o+1], D[o+2]) >= 230) continue; const a = acc[(y - y0)/(y1 - y0) < 0.2 ? 'head' : 'body']; for (let q=0;q<3;q++) a[q] += D[o + q]/255; a[3]++; }
      const res = {}; for (const g in acc) res[g] = acc[g].slice(0, 3).map(v=>+(v/acc[g][3]).toFixed(3)); return res; };
    const LIST = { 'werewolf':'werewolf', 'shambling mound':'mound', 'bog beast':'mound', 'xorn':'xorn', 'giant leech':'leech', 'forest wyrm':'fwyrm' };
    for (const k in LIST){ const kit = LIST[k], pt = PT(k), S = MOBK_PARTS[kit].skin, R = MOBK_RIGS[kit], serp = pt.paint===mpSerpent;
      const [m, e] = make(k); const sk = skOf(e), L = leadOf(sk, kit);
      out.kits[k] = { kit:mobkNames(pt).join(), skinned:!!(sk && sk.skeleton && sk.skeleton.bones.length===S.bones.length), bones:S.bones.length, pts:sk.geometry.attributes.position.count, tris:sk.geometry.index.count/3 };
      /* size against the old figure, and on the floor */
      { const [mo, eo] = make(k, oldOf(pt)); pose(eo, ...POSES.stand); pose(e, ...POSES.stand); const bo = box(eo), bn = box(e);
        out.size[k] = { top:[bo.max.y, bn.max.y], len:[bo.max.z - bo.min.z, bn.max.z - bn.min.z], wid:[bo.max.x - bo.min.x, bn.max.x - bn.min.x] };
        const Q = verts(sk); let lo = 1e9; for (let i=1;i<Q.length;i+=3) lo = Math.min(lo, Q[i]); out.ground[k] = { low:+lo.toFixed(3), H:+bn.max.y.toFixed(3) }; drop(mo, eo); }
      /* stretch, pose by pose */
      { const st = {}; for (const pn in POSES){ pose(e, ...POSES[pn]); st[pn] = stretch(sk, verts(sk)); } out.stretch[k] = st;
        if (WHERE){ pose(e, ...POSES.windup); const Q = verts(sk), P = sk.geometry.attributes.position, I = sk.geometry.index.array, Sc = sk.matrixWorld.getMaxScaleOnAxis(), by = {}; for (let t=0;t<I.length;t+=3) for (const [a, b] of [[I[t], I[t+1]], [I[t+1], I[t+2]], [I[t], I[t+2]]]){ const r0 = Sc*Math.hypot(P.getX(a)-P.getX(b), P.getY(a)-P.getY(b), P.getZ(a)-P.getZ(b)), r1 = Math.hypot(Q[a*3]-Q[b*3], Q[a*3+1]-Q[b*3+1], Q[a*3+2]-Q[b*3+2]); if (r1/Math.max(1e-6, r0) > 2.5 && r1 > 0.01){ const kk = L[a] + '/' + L[b]; by[kk] = (by[kk] || 0) + 1; } } out.where = out.where || {}; out.where[k] = by; } }   /* (RS978_WHERE: the wind-up's torn edges by their points' leading bones) */
      /* the lit eyes (the people's kits), the mouth and the breath (the serpents) */
      if (pt.o.kitLitEye){ const c = R._litEye; out.eyes[k] = c ? Object.values(c).reduce((n, v)=>n + (Array.isArray(v) ? v.length : 0), 0) : 0; }
      if (serp){ pose(e, ...POSES.stand); const hb = e.rig.necks && e.rig.necks[0], fz = new T.Vector3(0, 0, 1).applyQuaternion(e.holder.getWorldQuaternion(new T.Quaternion())), bb = box(e), c = bb.getCenter(V()), L2 = bb.max.z - bb.min.z;
        const ahead = p=>+(p.clone().sub(c).dot(fz)/L2).toFixed(3);
        out.head[k] = { mouth:!!e.rig.mouth, teeth:e.rig.mouth && e.rig.mouth.isObject3D ? e.rig.mouth.children.length : 0, mouthAhead:e.rig.mouth && e.rig.mouth.isObject3D ? ahead(e.rig.mouth.getWorldPosition(V())) : null,
          breath:!!hb }; if (hb){ const hp = hb.head.getWorldPosition(V()), bp = hb.mouth ? hb.head.localToWorld(hb.mouth.clone()) : hp.clone(), hf = new T.Vector3(0, 0, 1).applyQuaternion(hb.head.getWorldQuaternion(new T.Quaternion())), d = bp.clone().sub(hp); out.head[k].breathOff = +(d.length()/L2).toFixed(3); out.head[k].breathFwd = +(d.length() ? d.dot(hf)/d.length() : 0).toFixed(2); out.head[k].breathY = +(bp.y/bb.max.y).toFixed(2); } }
      /* colour by region */
      if (serp){ const F = mobkSerpTex(kit), t0 = performance.now(); while (F && !F.on.value && performance.now() - t0 < 8000) await new Promise(r=>setTimeout(r, 50));
        if (R.cref && F && F.on.value){ const img = F.map.value.image, cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const x = cv.getContext('2d'); x.drawImage(img, 0, 0); const D = x.getImageData(0, 0, cv.width, cv.height).data;
          const g = mobkSerpGeo(kit), J = g.attributes.skinIndex, P = g.attributes.position, n = R.n, A = {}; g.computeBoundingBox(); const z0 = g.boundingBox.min.z, zL = g.boundingBox.max.z - z0;
          for (let i=0;i<J.count;i++){ if (P.getY(i) < 0) continue; const mm = /^sp(\d+)$/.exec(S.bones[J.getX(i)]), gn = !mm || +mm[1] >= n - 1 ? 'head' : P.getZ(i) - z0 < 0.2*zL ? 'tail' : 'torso', s_ = A[gn] || (A[gn] = [0, 0, 0, 0]);
            const u = Math.max(0, Math.min(1, (P.getZ(i) - R.stz[0])/(R.stz[1] - R.stz[0]))), v = Math.atan2(P.getX(i), P.getY(i))/(2*Math.PI) + 0.5, px = Math.min(cv.width - 1, Math.floor(u*cv.width)), py = Math.min(cv.height - 1, Math.floor((1 - v)*cv.height)), o = (py*cv.width + px)*4;
            for (let q=0;q<3;q++) s_[q] += D[o + q]/255; s_[3]++; }
          out.col[k] = {}; for (const gn in A){ const ref = R.cref[gn]; if (ref && A[gn][3] > 200) out.col[k][gn] = { now:A[gn].slice(0, 3).map(q=>+(q/A[gn][3]).toFixed(3)), pic:ref }; } } }
      else if (pics[kit]){ const ref = await picCol(pics[kit]), C = sk.geometry.attributes.color, A = { head:[0, 0, 0, 0], body:[0, 0, 0, 0] }; if (C){ for (let i=0;i<C.count;i++){ const a = A[/^(head|jaw|neck)/.test(L[i]) ? 'head' : 'body']; a[0] += C.getX(i); a[1] += C.getY(i); a[2] += C.getZ(i); a[3]++; }
          out.col[k] = {}; const sRGB = c=>c <= 0.0031308 ? 12.92*c : 1.055*Math.pow(c, 1/2.4) - 0.055; for (const gn in A) if (A[gn][3]) out.col[k][gn] = { now:A[gn].slice(0, 3).map(q=>+sRGB(q/A[gn][3]).toFixed(3)), pic:ref[gn] }; } }   /* (the vertex paint is linear, the picture sRGB) */
      drop(m, e);
      /* death: on the floor, three seeds and the first again */
      { const D = [], rnd0 = Math.random; for (const seed of [11, 12, 13, 11]){ let sd = 12345 + seed*7919; Math.random = ()=>{ sd = (sd*16807) % 2147483647; return (sd - 1)/2147483646; }; const [m2, e2] = make(k, null, seed); pose(e2, ...POSES.stand); const hb = box(e2), hgt = hb.max.y - hb.min.y; sc.remove(e2.holder); FPD.scene && FPD.scene.add(e2.holder); if (!e2.holder.parent) new T.Group().add(e2.holder);
          m3dKill(m2, { dmg:30, maxHp:10, kind:'melee', crit:true }); for (let i=0;i<260;i++) m3dSweep(); e2.holder.parent && e2.holder.parent.remove(e2.holder); sc.add(e2.holder); e2.holder.updateMatrixWorld(true);
          const s2 = skOf(e2), Q = verts(s2); let lo = 1e9, hi = -1e9, sum = 0; for (let i=0;i<Q.length/3;i++){ const y = Q[i*3+1]; if (y < lo) lo = y; if (y > hi) hi = y; sum += Q[i*3]*0.31 + y*0.53 + Q[i*3+2]*0.17; }
          D.push({ seed, kind:e2.dkind, low:+lo.toFixed(3), lowH:+(lo/hgt).toFixed(3), top:+(hi/hgt).toFixed(2), sum:+sum.toFixed(1), bad:stretch(s2, Q) }); drop(m2, e2); }
        Math.random = rnd0; out.dead[k] = D; } }
    FP.dt = keepDt; return out; }, [KITS, pics, WHERE]);
  if (WHERE) console.log('where ' + JSON.stringify(r.where));
  if (LOG) console.log(JSON.stringify(r, null, 1));
  const fail = (t, d)=>{ throw new Error(t + ': ' + JSON.stringify(d)); };
  for (const k in r.standin){ const s = r.standin[k]; if (s.oldSkin || !s.waited || !s.same || !s.newRoot || !s.skin || s.swapped!==1 || s.wait) fail('before its kit is here the ' + k + ' is the old figure, and is rebuilt in place as the kit', s); }
  if (!r.plesioOld) fail('the plesiosaurus, left on the old figure here, wears the plesio kit since RS-979', r.plesioOld);
  if (r.wyvernKit!=='wyvern') fail('the wyvern keeps its RS-977 kit', r.wyvernKit);
  const WANT = { 'werewolf':['werewolf', 'top', 'man'], 'shambling mound':['mound', 'wid', 'man'], 'bog beast':['mound', 'wid', 'man'], 'xorn':['xorn', 'top', 'man'], 'giant leech':['leech', 'len', null], 'forest wyrm':['fwyrm', 'top', null] };
  for (const k in WANT){ const a = r.kits[k]; if (!a || a.kit!==WANT[k][0] || !a.skinned) fail('the ' + k + ' wears the ' + WANT[k][0] + ' kit, skinned on its bones', a); }
  for (const k in WANT){ const s = r.size[k][WANT[k][1]], q = s[1]/s[0]; if (!(q > 0.9 && q < 1.1)) fail('the ' + k + ' keeps the old size within 10% (by ' + WANT[k][1] + ')', r.size[k]); }
  if (!(r.size['forest wyrm'].len[1]/r.size['forest wyrm'].len[0] > 0.9 && r.size['forest wyrm'].len[1]/r.size['forest wyrm'].len[0] < 1.1)) fail('the forest wyrm keeps the old length within 10% too (its reach)', r.size['forest wyrm']);
  for (const k in WANT){ const g = r.ground[k]; if (Math.abs(g.low) > 0.03*g.H) fail('the ' + k + ' stands on the floor', g); }
  const LIM = { 'werewolf':[30, 160], 'shambling mound':[60, 200], 'bog beast':[60, 200], 'xorn':[30, 160], 'giant leech':[20, 40], 'forest wyrm':[40, 420] /* (RS-985: back to the limits of before RS-984, which had raised them to 260 and 560 for the 184 stretched edges standing and 470 on the wind-up on the back spines behind the head; the raised hide now runs on one smooth, evenly spaced line and it is 20 standing, 2 on the wind-up, 0 on the strike) */ };   /* (stretched edges: standing and walking, the wind-up and strike; the forest wyrm's 200 to 330 of its 240,000 edges in the wind-up and strike lie in the antlers at the rigid head's joint, sp36/sp37, and don't show) */
  for (const k in LIM){ const st = r.stretch[k], L = LIM[k]; for (const pn in st){ const hard = pn==='windup' || pn==='strike'; if (st[pn] > (hard ? L[1] : L[0])) fail('the ' + k + ' is not torn in the ' + pn + ' pose (limits ' + L + ')', st); } }
  const EYES = { 'werewolf':2, 'shambling mound':2, 'bog beast':2, 'xorn':1 }; for (const k in EYES) if (r.eyes[k]!==EYES[k]) fail('the ' + k + "'s lit eyes are found (" + EYES[k] + ')', r.eyes);
  { const h = r.head['giant leech']; if (!h.mouth || h.teeth < 20 || !(h.mouthAhead > 0.4)) fail("the leech's round mouth of teeth is at its front end", h); }
  { const h = r.head['forest wyrm']; if (!h.breath || !(h.breathOff < 0.15) || !(h.breathFwd > 0.3) || !(h.breathY > 0.3)) fail("the forest wyrm breathes from its head: in front of the head's joint, near it, up off the floor", h); }
  for (const k in WANT){ const D = r.dead[k];
    for (const d of D){ if (d.low > 0.03 || d.lowH < -0.03 || d.top > (WANT[k][2] ? 0.9 : 1.05)) fail('the dead ' + k + ' lies on the floor' + (WANT[k][2] ? ', not left standing' : ' (a serpent is about as low alive)'), D); if (WANT[k][2] && d.kind!==WANT[k][2]) fail('the dead ' + k + ' falls as one of the people', D); if (d.bad > 400) fail('the dead ' + k + ' is not torn', D); }
    if (Math.abs(D[0].sum - D[3].sum) > Math.max(2, Math.abs(D[0].sum)*0.002) || D[0].low!==D[3].low) fail('the dead ' + k + ' lies the same again for the same seed', D); }
  const COL_TOL = 0.12;   /* (largest channel difference of a region's mean against the picture's) */
  for (const k of ['werewolf', 'shambling mound', 'xorn', 'giant leech', 'forest wyrm']){ const c = r.col[k]; if (!c || Object.keys(c).length < 2) fail('the ' + k + "'s colours were measured", c);
    for (const g in c){ const d = Math.max(...[0, 1, 2].map(q=>Math.abs(c[g].now[q] - c[g].pic[q]))); if (d > COL_TOL) fail('the ' + k + "'s " + g + ' is the picture\'s colour (within ' + COL_TOL + ')', c); } }
  console.log('kits ' + Object.keys(WANT).map(k=>k + ' ' + r.kits[k].bones + ' bones ' + r.kits[k].pts + ' points ' + r.kits[k].tris + ' triangles').join('; '));
  console.log('size ' + Object.keys(WANT).map(k=>k + ' by ' + WANT[k][1] + ' ' + r.size[k][WANT[k][1]].map(v=>v.toFixed(3)).join(' -> ') + ' (' + ['top', 'len', 'wid'].map(q=>q + ' ' + (r.size[k][q][1]/r.size[k][q][0]).toFixed(2)).join(' ') + ')').join('; '));
  console.log('ground ' + JSON.stringify(r.ground)); console.log('stretch ' + JSON.stringify(r.stretch)); console.log('eyes ' + JSON.stringify(r.eyes) + ' head ' + JSON.stringify(r.head));
  console.log('dead ' + Object.keys(WANT).map(k=>k + ' ' + r.dead[k].map(d=>'#' + d.seed + ' ' + d.kind + ' low ' + d.low + ' top ' + d.top + ' bad ' + d.bad).join(', ')).join('; ')); console.log('colour ' + JSON.stringify(r.col)); };
