// RS-979: the plesiosaurus from the user's own reference sheet (tools/mob3d/ref/sheet_plesio.jpg), rigged by tools/mob3d/fliprig.py - a
// flipper mode qrig never had: the trunk's mirror plane, the mesh cut on it and mirrored, a centre line through the solid's middle
// slice (tail, trunk, neck, head), four flippers labelled over the surface from thin seeds, two bones each, a cut jaw - and worn by
// m3dFlipKit on the old sea serpent's own joints: ten neck links, eight tail links, and each flipper under a group that takes the
// old flipper's own turn (so the old rowing drives it).
// Checks: the kit loads skinned on its 29 bones; the old length within 10% (the measure it was set by) and the flippers' span within
// 20%; it rests on the floor; the flippers' groups turn exactly as the old figure's through a stroke, their tips rise and fall, and
// nothing is torn through the stroke, the wind-up, the strike and death; the head looks forward and is upright; dead it lies on a
// flank on the floor over three seeds (both flanks by the seed), the same again for the same seed; the back and the belly are the
// sheet's colours; before its kit is here it is the old figure, rebuilt in place as the kit; the earlier kits are unchanged.
const fs = require('fs'), path = require('path'), cp = require('child_process'), ROOT = path.join(__dirname, '..', '..');
const KITS = ['plesio'], LOG = !!process.env.RS979_LOG;
module.exports = async page=>{ page.setDefaultTimeout(0);
  { const changed = []; let head = ''; try{ head = cp.execSync('git ls-tree --name-only HEAD models/', { cwd:ROOT, encoding:'utf8' }); }catch(e){ head = ''; }
    for (const p of head.split('\n').map(s=>s.trim()).filter(s=>/^models\/\w+\.js$/.test(s) && !KITS.includes(s.slice(7, -3)))){ const was = cp.execSync('git show HEAD:' + p, { cwd:ROOT, maxBuffer:1 << 26 }), now = fs.readFileSync(path.join(ROOT, p)); if (!was.equals(now)) changed.push(p); }
    if (changed.length) throw new Error('the earlier kits are as they were: ' + changed); }
  { const t = fs.readFileSync(path.join(ROOT, 'models', 'plesio.js'), 'utf8'); if (!/^mobkLoaded\('plesio','[A-Za-z0-9+\/=]+',\{.*\}\);\n$/.test(t) || /[^\x00-\x7f]/.test(t) || t.split('\n').length!==2) throw new Error('models/plesio.js is one ASCII line that hands the kit over'); }
  const pic = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'tools', 'mob3d', 'img', 'u_plesio_s.png')).toString('base64');
  const gain = (JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'mob3d', 'mobs.json'), 'utf8')).u_plesio.flip || {}).gain || 1;
  const r = await page.evaluate(async ([pic, gain])=>{ const T = THREE, out = {}; const K = 'plesiosaurus';
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); saveCurrentGame = ()=>{}; const keepDt = FP.dt; FP.dt = 1/30;
    const PT = k=>MONSTER_PORTRAITS[k], sc = new T.Scene(), V = ()=>new T.Vector3();
    const make = (k, pt, seed)=>{ const m = { nm:k, x:5, y:5, hp:10, maxHp:10, alive:true }; const e = m3dInstance(m, pt || PT(k)); e.pt = pt || PT(k); if (seed != null) e.seed = seed; e.holder.position.set(5.5, 0, 5.5); sc.add(e.holder); M3D.inst.set(m, e); return [m, e]; };
    const drop = (m, e)=>{ e.holder.parent && e.holder.parent.remove(e.holder); M3D.inst.delete(m); M3D.live.delete(e); };
    const pose = (e, t, mv, wind, strike, ph)=>{ e.fol = strike ? 0.3 : 0; e.mvS = mv; e.wph = ph; e.lift = 0; e._lt = performance.now()/1000; e.anim(e.rig, t, mv, wind, strike, 0, e); e.holder.updateMatrixWorld(true); };
    const skOf = e=>{ let s = null; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk' && !s) s = q; }); return s; };
    const verts = sk=>{ sk.skeleton.update(); const n = sk.geometry.attributes.position.count, Q = new Float32Array(n*3), v = V(); for (let i=0;i<n;i++){ sk.getVertexPosition(i, v); v.applyMatrix4(sk.matrixWorld); Q[i*3] = v.x; Q[i*3+1] = v.y; Q[i*3+2] = v.z; } return Q; };
    const stretch = (sk, Q)=>{ const P = sk.geometry.attributes.position, I = sk.geometry.index.array, S = sk.matrixWorld.getMaxScaleOnAxis(); let bad = 0; for (let t=0;t<I.length;t+=3) for (const [a, b] of [[I[t], I[t+1]], [I[t+1], I[t+2]], [I[t], I[t+2]]]){ const r0 = S*Math.hypot(P.getX(a)-P.getX(b), P.getY(a)-P.getY(b), P.getZ(a)-P.getZ(b)), r1 = Math.hypot(Q[a*3]-Q[b*3], Q[a*3+1]-Q[b*3+1], Q[a*3+2]-Q[b*3+2]); if (r1/Math.max(1e-6, r0) > 2.5 && r1 > 0.01) bad++; } return bad; };
    const qbox = Q=>{ const b = new T.Box3(), v = V(); for (let i=0;i<Q.length;i+=3) b.expandByPoint(v.set(Q[i], Q[i+1], Q[i+2])); return b; };
    const obox = e=>{ const b = new T.Box3(); e.holder.traverse(q=>{ if (q.isMesh && !q.isSprite && q.visible) b.expandByObject(q, true); }); return b; };
    const oldOf = pt=>Object.assign({}, pt, { o:Object.assign({}, pt.o, { mobk:undefined }) });
    /* the stand-in */
    { const [m, e] = make(K); M3D.live.add(e); const w = { holder:e.holder, root0:e.root, skin:!!skOf(e), wait:MOBK_WAIT.has(e), names:mobkNames(PT(K)).join(), drk:e.rig.drk };
      out.ready = await mobkReady(['plesio']); const e2 = M3D.inst.get(m);
      out.standin = { names:w.names, oldSkin:w.skin, oldDrk:w.drk, waited:w.wait, same:e2===e && e.holder===w.holder, newRoot:e.root!==w.root0 && !w.root0.parent, skin:!!skOf(e), swapped:e.mkSwapped, wait:MOBK_WAIT.has(e) }; drop(m, e); }
    const S = MOBK_PARTS.plesio.skin, R = MOBK_RIGS.plesio, [m, e] = make(K), sk = skOf(e), [mo, eo] = make(K, oldOf(PT(K)));
    out.kit = { skinned:!!(sk && sk.skeleton && sk.skeleton.bones.length===S.bones.length), bones:S.bones.length, pts:sk.geometry.attributes.position.count, tris:sk.geometry.index.count/3, flip:R.flip, legs:e.rig.legs.filter(L=>L.flip).length, neck:e.rig.necks[0].J.length, oldNeck:eo.rig.necks[0].J.length, tail:e.rig.tailJ.length, oldTail:eo.rig.tailJ.length, kind:m3dDeathKind(e, m), oldDrk:eo.rig.drk };
    const POSES = { stand:[1.3, 0, 0, 0, 0], walkA:[1.3, 0.6, 0, 0, 0.7], walkB:[1.3, 0.6, 0, 0, 2.3], windup:[1.3, 0, 1, 0, 0], strike:[1.3, 0, 0, 1, 0] };
    { pose(eo, ...POSES.stand); pose(e, ...POSES.stand); const bo = obox(eo), Q = verts(sk), bn = qbox(Q);
      out.size = { top:[bo.max.y, bn.max.y], len:[bo.max.z - bo.min.z, bn.max.z - bn.min.z], wid:[bo.max.x - bo.min.x, bn.max.x - bn.min.x] }; out.ground = { low:+bn.min.y.toFixed(3), H:+bn.max.y.toFixed(3) };
      const hq = e.rig.head.getWorldQuaternion(new T.Quaternion()), hold = e.holder.getWorldQuaternion(new T.Quaternion()).invert(), hp = e.rig.head.getWorldPosition(V()), f = e.rig.head.localToWorld(e.rig.necks[0].mouth.clone()).sub(hp).applyQuaternion(hold).normalize(), u = new T.Vector3(1, 0, 0).applyQuaternion(hq).applyQuaternion(hold);   /* (the head's line from its joint to the nose - the head is bound as modelled, looking down, and the rest bends lift it - and its ear-to-ear axis) */
      out.head = { fwd:+f.z.toFixed(3), pitch:+f.y.toFixed(3), roll:+Math.abs(u.y).toFixed(3), side:+Math.abs(f.x).toFixed(3), y:+(hp.y/bn.max.y).toFixed(2), ahead:+((hp.z - (bn.min.z + bn.max.z)/2)/(bn.max.z - bn.min.z)).toFixed(2) }; }
    out.stretch = {}; for (const pn in POSES){ pose(e, ...POSES[pn]); out.stretch[pn] = stretch(sk, verts(sk)); }
    /* the paddle stroke: the kit's flipper groups against the old figure's, the tips' rise and fall */
    { const N = 8, per = 2*Math.PI/5, kk = e.rig.kitK; let dMax = 0, bad = 0; const ty = e.rig.legs.map(()=>[1e9, -1e9]);
      for (let i=0;i<N;i++){ const a = [1.3 + per*i/N, 1, 0, 0, 0]; pose(e, ...a); pose(eo, ...a); bad = Math.max(bad, stretch(sk, verts(sk)));
        e.rig.legs.forEach((L, li)=>{ const O = eo.rig.legs.find(q=>q.fx===L.fx && q.fz===L.fz); for (const ax of ['x', 'y', 'z']) dMax = Math.max(dMax, Math.abs(L.flip.rotation[ax] - O.flip.rotation[ax]));
          const tip = L.tipG.localToWorld(new T.Vector3((L.kf.t[0] - L.kf.m[0])*kk, (L.kf.t[1] - L.kf.m[1])*kk, (L.kf.t[2] - L.kf.m[2])*kk)); ty[li][0] = Math.min(ty[li][0], tip.y); ty[li][1] = Math.max(ty[li][1], tip.y); }); }
      pose(e, ...POSES.stand); const bn = qbox(verts(sk)); out.stroke = { follow:+dMax.toFixed(6), bad, swing:ty.map(q=>+((q[1] - q[0])/bn.max.y).toFixed(3)), out:e.rig.legs.map(L=>{ const p0 = L.hip.getWorldPosition(V()), p1 = L.tipG.localToWorld(new T.Vector3((L.kf.t[0] - L.kf.m[0])*kk, (L.kf.t[1] - L.kf.m[1])*kk, (L.kf.t[2] - L.kf.m[2])*kk)), d = p1.sub(p0).applyQuaternion(e.holder.getWorldQuaternion(new T.Quaternion()).invert()); return [+(L.fx*d.x/d.length()).toFixed(2), +(d.y/d.length()).toFixed(2)]; }) }; }
    /* colour by region against the sheet's side view (the picture the mesh was made from): the dark back, the pale belly */
    { const im = new Image(); im.src = pic; await im.decode(); const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const x = cv.getContext('2d'); x.drawImage(im, 0, 0); const D = x.getImageData(0, 0, cv.width, cv.height).data, px = [];
      for (let o=0;o<D.length;o+=16) if (Math.min(D[o], D[o+1], D[o+2]) < 230) px.push([0.2126*D[o] + 0.7152*D[o+1] + 0.0722*D[o+2], D[o]/255, D[o+1]/255, D[o+2]/255]);
      const band = (A, a, b)=>{ A.sort((p, q)=>p[0] - q[0]); const s = A.slice(Math.floor(A.length*a), Math.floor(A.length*b)), m = [0, 0, 0]; for (const p of s) for (let q=0;q<3;q++) m[q] += p[q + 1]/s.length; return m.map(v=>+v.toFixed(3)); };
      const C = sk.geometry.attributes.color, Nn = sk.geometry.attributes.normal, sRGB = c=>c <= 0.0031308 ? 12.92*c : 1.055*Math.pow(c, 1/2.4) - 0.055, vx = [];
      for (let i=0;i<C.count;i+=2){ if (Nn.getX(i) < 0.3) continue; const c = [sRGB(C.getX(i))/gain, sRGB(C.getY(i))/gain, sRGB(C.getZ(i))/gain];   /* (the paint is the sheet's, then lifted by the kit's gain for the game's light: mobs.json flip.gain) */ vx.push([0.2126*c[0] + 0.7152*c[1] + 0.0722*c[2], c[0], c[1], c[2]]); }
      out.col = { back:{ now:band(vx, 0.2, 0.5), pic:band(px, 0.2, 0.5) }, belly:{ now:band(vx, 0.94, 0.99), pic:band(px, 0.94, 0.99) } }; }
    drop(m, e); drop(mo, eo);
    /* death: on the floor on a flank, three seeds and the first again */
    { const D = [], rnd0 = Math.random; for (const [seed, face] of [[11, 0], [12, 0], [13, 0], [11, 0], [11, 2.2]]){ let sd = 12345 + seed*7919; Math.random = ()=>{ sd = (sd*16807) % 2147483647; return (sd - 1)/2147483646; }; const [m2, e2] = make(K, null, seed); e2.holder.rotation.y = face; pose(e2, ...POSES.stand); const hgt = qbox(verts(skOf(e2))).max.y; sc.remove(e2.holder); FPD.scene && FPD.scene.add(e2.holder); if (!e2.holder.parent) new T.Group().add(e2.holder);
        m3dKill(m2, { dmg:30, maxHp:10, kind:'melee', crit:true }); for (let i=0;i<260;i++) m3dSweep(); e2.holder.parent && e2.holder.parent.remove(e2.holder); sc.add(e2.holder); e2.holder.updateMatrixWorld(true);
        const s2 = skOf(e2), Q = verts(s2); let lo = 1e9, hi = -1e9, sum = 0; for (let i=0;i<Q.length/3;i++){ const y = Q[i*3+1]; if (y < lo) lo = y; if (y > hi) hi = y; sum += Q[i*3]*0.31 + y*0.53 + Q[i*3+2]*0.17; }
        const up = new T.Vector3(0, 1, 0).applyQuaternion(e2.rig.body.getWorldQuaternion(new T.Quaternion())), hp = e2.rig.head.getWorldPosition(V()); let hLow = 1e9, nLow = 1e9; { const SI = s2.geometry.attributes.skinIndex, SW = s2.geometry.attributes.skinWeight, bn = MOBK_PARTS.plesio.skin.bones.map(b=>typeof b==='string' ? b : (b.n || b.name || b[0])); for (let i=0;i<Q.length/3;i++){ let bw = 0, bi = 0; for (const c of ['X', 'Y', 'Z', 'W']){ const w = SW['get' + c](i); if (w > bw){ bw = w; bi = SI['get' + c](i); } } const nm = bn[bi] || ''; if (/head|jaw/.test(nm)) hLow = Math.min(hLow, Q[i*3+1]); else if (/neck[5-9]/.test(nm)) nLow = Math.min(nLow, Q[i*3+1]); } }
        D.push({ seed, face, span:+(hp.distanceTo(e2.rig.tailJ[e2.rig.tailJ.length - 1].j.getWorldPosition(V()))/hgt).toFixed(2), kind:e2.dkind, side:e2.rd && e2.rd.fSide, low:+lo.toFixed(3), lowH:+(lo/hgt).toFixed(3), top:+(hi/hgt).toFixed(2), upY:+up.y.toFixed(2), headY:+(hp.y/hgt).toFixed(2), headLow:+(hLow/hgt).toFixed(3), neckLow:+(nLow/hgt).toFixed(3), sum:+sum.toFixed(1), bad:stretch(s2, Q) }); drop(m2, e2); }
      Math.random = rnd0; out.dead = D; }
    FP.dt = keepDt; return out; }, [pic, gain]);
  if (LOG) console.log(JSON.stringify(r, null, 1));
  const fail = (t, d)=>{ throw new Error(t + ': ' + JSON.stringify(d)); };
  { const s = r.standin; if (s.names!=='plesio' || s.oldSkin || s.oldDrk!=='plesio' || !s.waited || !s.same || !s.newRoot || !s.skin || s.swapped!==1 || s.wait) fail('before its kit is here the plesiosaurus is the old figure, and is rebuilt in place as the kit', s); }
  { const a = r.kit; if (!a.skinned || a.bones!==29 || a.flip!==1 || a.legs!==4 || a.neck!==a.oldNeck || a.tail!==a.oldTail || a.kind!=='body') fail('the plesiosaurus wears the plesio kit, skinned on its 29 bones: the old neck\'s and tail\'s links, four flippers', a); }
  { const q = r.size.len[1]/r.size.len[0], w = r.size.wid[1]/r.size.wid[0]; if (!(q > 0.9 && q < 1.1)) fail('the plesiosaurus keeps the old length within 10%', r.size); if (!(w > 0.8 && w < 1.2)) fail('and the old span across its flippers within 20%', r.size); }
  if (Math.abs(r.ground.low) > 0.03*r.ground.H) fail('it rests on the floor', r.ground);
  { const h = r.head; if (!(h.fwd > 0.85) || Math.abs(h.pitch) > 0.4 || h.roll > 0.15 || h.side > 0.35 || !(h.y > 0.6) || !(h.ahead > 0.25)) fail('its head looks forward (the old idle sway apart), about level, upright, high at the front', h); }
  for (const pn in r.stretch) if (r.stretch[pn] > (pn==='windup' || pn==='strike' ? 60 : 20)) fail('it is not torn in the ' + pn + ' pose', r.stretch);
  { const s = r.stroke; if (s.follow > 1e-6) fail('each flipper\'s group turns exactly as the old figure\'s through a stroke', s); if (s.bad > 20) fail('the stroke tears nothing', s); if (!s.swing.every(v=>v > 0.08)) fail('every flipper\'s tip rises and falls through a stroke', s); if (!s.out.every(q=>q[0] > 0.5 && Math.abs(q[1]) < 0.5)) fail('the flippers lie out to the sides, flat: paddles, not legs under the body', s); }
  { const D = r.dead; for (const d of D){ if (d.kind!=='body' || d.low > 0.03 || d.lowH < -0.03 || d.top > 0.9 || Math.abs(d.upY) > 0.6 || d.headLow > 0.06 || d.neckLow > 0.1 || d.bad > 150) fail('the dead plesiosaurus lies on a flank on the floor, its neck let down and its head on the floor, untorn', D); }
    if (new Set(D.map(d=>d.side)).size!==2) fail('which flank by the seed', D);
    if (Math.abs(D[4].span - D[0].span) > 0.05 || D[4].side!==D[0].side || !(D[0].span > 1.5)) fail('it is laid out at full length, the same whichever way it faced', D);
    if (Math.abs(D[0].sum - D[3].sum) > Math.max(2, Math.abs(D[0].sum)*0.002) || D[0].low!==D[3].low || D[0].side!==D[3].side) fail('it lies the same again for the same seed', D); }
  for (const g in r.col){ const c = r.col[g], d = Math.max(...[0, 1, 2].map(q=>Math.abs(c.now[q] - c.pic[q]))); if (d > 0.12) fail('its ' + g + ' is the sheet\'s colour (within 0.12)', r.col); }
  if (!(r.col.back.now[2] > r.col.back.now[0]) || !(r.col.belly.now[0] + r.col.belly.now[1] + r.col.belly.now[2] > 1.5*(r.col.back.now[0] + r.col.back.now[1] + r.col.back.now[2]))) fail('a blue-grey back and a pale belly', r.col);
  console.log('kit ' + JSON.stringify(r.kit)); console.log('size ' + ['top', 'len', 'wid'].map(q=>q + ' ' + r.size[q].map(v=>v.toFixed(3)).join(' -> ') + ' (' + (r.size[q][1]/r.size[q][0]).toFixed(2) + ')').join('; ') + ' ground ' + JSON.stringify(r.ground));
  console.log('head ' + JSON.stringify(r.head) + ' stretch ' + JSON.stringify(r.stretch) + ' stroke ' + JSON.stringify(r.stroke));
  console.log('dead ' + r.dead.map(d=>'#' + d.seed + ' side ' + d.side + ' low ' + d.low + ' top ' + d.top + ' span ' + d.span + ' up ' + d.upY + ' head low ' + d.headLow + ' neck low ' + d.neckLow + ' bad ' + d.bad).join(', ')); console.log('colour ' + JSON.stringify(r.col)); };
