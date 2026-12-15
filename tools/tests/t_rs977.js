// RS-977: four hard rigging cases of the image-to-3D remake.
//   wyvern, forest wyrm (kit wyvern): the two-legged dragon kit with wings rigged by tools/mob3d/wingrig.py (two mirror-image wings on
//     three bones each, rig.wingRig 2) that follow the old figure's own wing turn (mobkWingFollow): through the idle sway, the walk, the
//     wind-up, the strike and flight the kit wing's line stays within WING_DEG of the old membrane's, with few stretched edges; it dies
//     onto a flank by its seed (DRK_KIT.deadW roll), wings laid to the floor
//   great wyrm (kit wyrm): both wings cut from the mane, the body drawn out long and low (wingrig.py stretch)
//   giant vulture, giant owl: brig.py's headBy narrow / upBy wings / pitch / headPitch - the head at the front and forward, the back up.
//     Both kits are rigged right now but LEFT OFF their portraits (the vulture's mesh has no face and is modelled landing, talons
//     down; the owl's is a flat relief of a front view with a hollow back): the portraits are checked to be the old figure, and the
//     kits are checked on trial portraits built here
// Checks: each kit loads skinned on its rig; the wired portraits keep the old size within 10% (a dragon by its length, a bird by its
// span); wings follow; stretch under a limit in every pose; the head forward and the back up; death on the floor over three seeds, the
// same again for the same seed; colour by region; the stand-in is the old figure and swaps in place; the earlier kits are unchanged.
const fs = require('fs'), path = require('path'), cp = require('child_process'), ROOT = path.join(__dirname, '..', '..');
const KITS = ['wyvern', 'wyrm', 'vulture', 'owl'], WING_DEG = 12, LOG = !!process.env.RS977_LOG;
module.exports = async page=>{ page.setDefaultTimeout(0);
  { const changed = []; let head = ''; try{ head = cp.execSync('git ls-tree --name-only HEAD models/', { cwd:ROOT, encoding:'utf8' }); }catch(e){ head = ''; }
    for (const p of head.split('\n').map(s=>s.trim()).filter(s=>/^models\/\w+\.js$/.test(s) && !KITS.includes(s.slice(7, -3)))){ const was = cp.execSync('git show HEAD:' + p, { cwd:ROOT, maxBuffer:1 << 26 }), now = fs.readFileSync(path.join(ROOT, p)); if (!was.equals(now)) changed.push(p); }
    if (changed.length) throw new Error('the earlier kits are as they were: ' + changed); }
  const r = await page.evaluate(async KITS=>{ const T = THREE, out = { kits:{}, size:{}, follow:{}, stretch:{}, head:{}, dead:{}, col:{} };
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); saveCurrentGame = ()=>{}; const keepDt = FP.dt; FP.dt = 1/30;
    out.owlOld = !(MONSTER_PORTRAITS['giant owl'].o || {}).mobk; MONSTER_PORTRAITS['giant owl'] = MP(mpBird, { mobk:'owl', feather:'#8a7458', owl:true }, 0.72);
    out.vultureOld = !(MONSTER_PORTRAITS['giant vulture'].o || {}).mobk; MONSTER_PORTRAITS['giant vulture'] = MP(mpBird, { mobk:'vulture', feather:'#4a3a30', bald:true }, 0.72);   /* (the trial portrait) */
    const PT = k=>MONSTER_PORTRAITS[k], sc = new T.Scene(), V = ()=>new T.Vector3();
    const make = (k, pt, seed)=>{ const m = { nm:k, x:5, y:5, hp:10, maxHp:10, alive:true }; const e = m3dInstance(m, pt || PT(k)); e.pt = pt || PT(k); if (seed != null) e.seed = seed; e.holder.position.set(5.5, 0, 5.5); sc.add(e.holder); M3D.inst.set(m, e); return [m, e]; };
    const drop = (m, e)=>{ e.holder.parent && e.holder.parent.remove(e.holder); M3D.inst.delete(m); M3D.live.delete(e); };
    const pose = (e, t, mv, wind, strike, ph, lift)=>{ e.fol = strike ? 0.3 : 0; e.mvS = mv; e.wph = ph; e.lift = lift || 0; e._lt = performance.now()/1000; e.anim(e.rig, t, mv, wind, strike, 0, e); e.holder.updateMatrixWorld(true); };
    const skOf = e=>{ let s = null; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk' && !s) s = q; }); return s; };
    const verts = sk=>{ sk.skeleton.update(); const n = sk.geometry.attributes.position.count, Q = new Float32Array(n*3), v = V(); for (let i=0;i<n;i++){ sk.getVertexPosition(i, v); v.applyMatrix4(sk.matrixWorld); Q[i*3] = v.x; Q[i*3+1] = v.y; Q[i*3+2] = v.z; } return Q; };
    const leadOf = (sk, kit)=>{ const nb = MOBK_PARTS[kit].skin.bones, si = sk.geometry.attributes.skinIndex, sw = sk.geometry.attributes.skinWeight, n = si.count, L = new Array(n), W = new Uint8Array(n); for (let i=0;i<n;i++){ let b = 0, bw = -1; for (let c=0;c<4;c++){ const w = sw.getComponent(i, c); if (w > bw){ bw = w; b = si.getComponent(i, c); } if (w > 0.03 && /^w[abc]\./.test(nb[si.getComponent(i, c)] || '')) W[i] = 1; } L[i] = nb[b]; } return { L, W }; };
    const stretch = (sk, Q, LW)=>{ const P = sk.geometry.attributes.position, I = sk.geometry.index.array, S = sk.matrixWorld.getMaxScaleOnAxis(); let bad = 0, wing = 0; for (let t=0;t<I.length;t+=3) for (const [a, b] of [[I[t], I[t+1]], [I[t+1], I[t+2]], [I[t], I[t+2]]]){ const r0 = S*Math.hypot(P.getX(a)-P.getX(b), P.getY(a)-P.getY(b), P.getZ(a)-P.getZ(b)), r1 = Math.hypot(Q[a*3]-Q[b*3], Q[a*3+1]-Q[b*3+1], Q[a*3+2]-Q[b*3+2]); if (r1/Math.max(1e-6, r0) > 2.5 && r1 > 0.01){ bad++; if (LW.W[a] || LW.W[b]) wing++; } } return { bad, wing }; };
    const box = e=>{ const b = new T.Box3(); e.holder.traverse(q=>{ if (q.isMesh && !q.isSprite && q.visible) b.expandByObject(q, true); }); return b; };
    const POSES = { stand:[1.3, 0, 0, 0, 0, 0], swayA:[2.4, 0, 0, 0, 0, 0], swayB:[4.8, 0, 0, 0, 0, 0], walkA:[1.3, 0.6, 0, 0, 0.7, 0], walkB:[1.3, 0.6, 0, 0, 2.3, 0], windup:[1.3, 0, 1, 0, 0, 0], strike:[1.3, 0, 0, 1, 0, 0], flyA:[1.42, 0.5, 0, 0, 0, 1], flyB:[1.94, 0.5, 0, 0, 0, 1] };
    /* the stand-in: before its kit is here a wired portrait is the old figure, and is rebuilt in place when the kit comes */
    const W0 = {}; for (const k of ['wyvern', 'giant owl']){ const [m, e] = make(k); M3D.live.add(e); W0[k] = { m, e, holder:e.holder, root0:e.root, skin:!!skOf(e), wait:MOBK_WAIT.has(e), names:mobkNames(PT(k)).join() }; }
    out.ready = await mobkReady(KITS);
    out.standin = {}; for (const k in W0){ const w = W0[k], e = M3D.inst.get(w.m); out.standin[k] = { names:w.names, oldSkin:w.skin, waited:w.wait, same:e===w.e && w.e.holder===w.holder, newRoot:w.e.root!==w.root0 && !w.root0.parent, skin:!!skOf(w.e), swapped:w.e.mkSwapped, wait:MOBK_WAIT.has(w.e) }; drop(w.m, w.e); }
    const LIST = { 'wyvern':'wyvern', 'forest wyrm':'wyvern', 'great wyrm':'wyrm', 'giant vulture':'vulture', 'giant owl':'owl' };
    for (const k in LIST){ const kit = LIST[k], pt = PT(k), dragon = pt.paint===mpDragon, R = MOBK_RIGS[kit], S = MOBK_PARTS[kit].skin;
      const [m, e] = make(k); const sk = skOf(e), LW = leadOf(sk, kit);
      out.kits[k] = { kit:mobkNames(pt).join(), skinned:!!(sk && sk.skeleton && sk.skeleton.bones.length===S.bones.length), bones:S.bones.length, pts:sk.geometry.attributes.position.count, tris:sk.geometry.index.count/3, wingRig:R.wingRig || 0, biped:!!e.rig.biped, follow:!!e.rig.dkF };
      /* size against the old figure */
      { const po = Object.assign({}, pt, { o:Object.assign({}, pt.o) }); delete po.o.mobk; const [mo, eo] = make(k, po); pose(eo, 1.3, 0, 0, 0, 0, 0); pose(e, 1.3, 0, 0, 0, 0, 0); const bo = box(eo), bn = box(e), wingless = ee=>{ const s = skOf(ee); if (!s) return null; const Q = verts(s); let hi = -1e9; for (let i=0;i<LW.W.length;i++) if (!LW.W[i] && Q[i*3+1] > hi) hi = Q[i*3+1]; return hi; };
        out.size[k] = dragon ? { by:'length', old:bo.max.z - bo.min.z, now:bn.max.z - bn.min.z, topOld:bo.max.y, topNow:bn.max.y, bodyTop:wingless(e) } : { by:'span', old:bo.max.x - bo.min.x, now:bn.max.x - bn.min.x, topOld:bo.max.y, topNow:bn.max.y, lenOld:bo.max.z - bo.min.z, lenNow:bn.max.z - bn.min.z };
        /* the wings follow the old wings: the kit wing's line (root to the sheet's middle) against the old membrane's, pose by pose on both figures */
        if (e.rig.dkF){ const F = {}; let worst = 0, tip = 0, swing = [1e9, -1e9];
          const oldDir = (W, Wk)=>{ const r0 = W.w.getWorldPosition(V()), d = V().fromArray(Wk.so).applyQuaternion(W.w.getWorldQuaternion(new T.Quaternion())).multiplyScalar(Wk.cl*W.w.getWorldScale(V()).y); return { r0, c:r0.clone().add(d), d }; };
          for (const pn in POSES){ const a = POSES[pn]; pose(eo, ...a); pose(e, ...a); let deg = 0, td = 0;
            for (const Wk of e.rig.dkW){ const Wo = eo.rig.wings.find(q=>q.s===Wk.s), O = oldDir(Wo, Wk), q = Wk.al.getWorldQuaternion(new T.Quaternion()), d = V().fromArray(Wk.sk).applyQuaternion(q), ang = d.angleTo(O.d)*180/Math.PI; deg = Math.max(deg, ang);
              const rk = Wk.tw.getWorldPosition(V()), pk = rk.clone().addScaledVector(d, O.d.length()), po2 = O.c.clone().sub(eo.holder.position).add(e.holder.position); td = Math.max(td, pk.distanceTo(po2)); if (Wk.s > 0){ swing[0] = Math.min(swing[0], Wk.w.rotation.z); swing[1] = Math.max(swing[1], Wk.w.rotation.z); } }
            F[pn] = +deg.toFixed(1); worst = Math.max(worst, deg); tip = Math.max(tip, td); }
          out.follow[k] = { F, worst:+worst.toFixed(1), tip:+(tip/(bo.max.y - bo.min.y)).toFixed(3), swing:+(swing[1] - swing[0]).toFixed(2) }; }
        drop(mo, eo); }
      /* stretch, pose by pose */
      { const st = {}; for (const pn in POSES){ pose(e, ...POSES[pn]); st[pn] = stretch(sk, verts(sk), LW); } out.stretch[k] = st; }
      /* the head forward and the back up, standing */
      { pose(e, 1.3, 0, 0, 0, 0, 0); const Q = verts(sk), P = sk.geometry.attributes.position, hi = sk.matrixWorld.clone().invert(), fz = V().set(0, 0, 1).applyQuaternion(e.holder.getWorldQuaternion(new T.Quaternion()));
        const near = p=>{ let b = 0, bd = 1e9; for (let i=0;i<P.count;i++){ const d = Math.hypot(P.getX(i) - p[0], P.getY(i) - p[1], P.getZ(i) - p[2]); if (d < bd){ bd = d; b = i; } } return V().set(Q[b*3], Q[b*3+1], Q[b*3+2]); };
        const nose = near(R.nose), hj = e.rig.head.getWorldPosition(V()), d = nose.clone().sub(hj), H = out.size[k].topNow; let wy = 0, wn = 0, by = 0, bn2 = 0; for (let i=0;i<LW.L.length;i++){ if (LW.W[i] || /^w[ab]\./.test(LW.L[i])){ wy += Q[i*3+1]; wn++; } else if (LW.L[i]==='body' || LW.L[i]==='chest'){ by += Q[i*3+1]; bn2++; } }
        out.head[k] = { fwd:+(d.dot(fz)/d.length()).toFixed(2), up:+(d.y/d.length()).toFixed(2), ahead:+(d.dot(fz)/H).toFixed(3), wingsOver:+((wy/Math.max(1, wn) - by/Math.max(1, bn2))/H).toFixed(3), bodyUp:+V().set(0, 1, 0).applyQuaternion(e.rig.body.getWorldQuaternion(new T.Quaternion())).y.toFixed(2) }; }
      /* colour by region: the paint's mean by the leading bone's part */
      { const C = sk.geometry.attributes.color, acc = {}; for (let i=0;i<C.count;i++){ const b = LW.L[i], g = LW.W[i] ? 'wing' : /^(head|jaw)/.test(b) ? 'head' : /^neck/.test(b) ? 'neck' : /^tail/.test(b) ? 'tail' : /^(body|chest)/.test(b) ? 'body' : 'limb', a = acc[g] || (acc[g] = [0, 0, 0, 0]); a[0] += C.getX(i); a[1] += C.getY(i); a[2] += C.getZ(i); a[3]++; } out.col[k] = {}; for (const g in acc) out.col[k][g] = acc[g].slice(0, 3).map(x=>+(x/acc[g][3]).toFixed(3)); }
      drop(m, e);
      /* death: on the floor, three seeds and the first again */
      { const D = [], rnd0 = Math.random; for (const seed of [11, 12, 13, 11]){ let sd = 12345 + seed*7919; Math.random = ()=>{ sd = (sd*16807) % 2147483647; return (sd - 1)/2147483646; }; const [m2, e2] = make(k, null, seed); pose(e2, 1.3, 0, 0, 0, 0, 0); const hb = box(e2), hgt = hb.max.y - hb.min.y; sc.remove(e2.holder); FPD.scene && FPD.scene.add(e2.holder); if (!e2.holder.parent) new T.Group().add(e2.holder);
          m3dKill(m2, { dmg:30, maxHp:10, kind:'melee', crit:true }); for (let i=0;i<260;i++) m3dSweep(); e2.holder.parent && e2.holder.parent.remove(e2.holder); sc.add(e2.holder); e2.holder.updateMatrixWorld(true);
          const s2 = skOf(e2), Q = verts(s2); let lo = 1e9, lob = 1e9, hi = -1e9, sum = 0; for (let i=0;i<LW.L.length;i++){ const y = Q[i*3+1]; if (y < lo) lo = y; if (y > hi) hi = y; if (!LW.W[i] && y < lob) lob = y; sum += Q[i*3]*0.31 + y*0.53 + Q[i*3+2]*0.17; }
          D.push({ seed, lowH:+(lo/hgt).toFixed(3), low:+lo.toFixed(3), bodyLow:+lob.toFixed(3), top:+(hi/hgt).toFixed(2), sum:+sum.toFixed(1), side:e2.rd && e2.rd.wSide || 0, bad:stretch(s2, Q, LW) }); drop(m2, e2); }
        Math.random = rnd0; out.dead[k] = D; } }
    FP.dt = keepDt; return out; }, KITS);
  if (LOG) console.log(JSON.stringify(r, null, 1));
  const fail = (t, d)=>{ throw new Error(t + ': ' + JSON.stringify(d)); };
  for (const k in r.standin){ const s = r.standin[k]; if (s.oldSkin || !s.waited || !s.same || !s.newRoot || !s.skin || s.swapped!==1 || s.wait) fail('before its kit is here the ' + k + ' is the old figure, and is rebuilt in place as the kit', s); }
  if (!r.vultureOld || !r.owlOld) fail('the giant vulture and the giant owl stay on the old figure (their kits are not good enough)', [r.vultureOld, r.owlOld]);
  const WANT = { 'wyvern':['wyvern', 39], 'forest wyrm':['wyvern', 39], 'great wyrm':['wyrm', 39], 'giant vulture':['vulture', 10], 'giant owl':['owl', 10] };
  for (const k in WANT){ const a = r.kits[k]; if (!a || a.kit!==WANT[k][0] || !a.skinned || a.bones!==WANT[k][1]) fail('the ' + k + ' is the ' + WANT[k][0] + ' kit, skinned on its ' + WANT[k][1] + ' bones', a); }
  for (const k of ['wyvern', 'forest wyrm']){ const a = r.kits[k]; if (a.wingRig!==2 || !a.biped || !a.follow) fail('the ' + k + ' stands on two legs with wings rigged by wingrig.py that follow the old wings', a); }
  if (r.kits['great wyrm'].wingRig!==2 || r.kits['great wyrm'].biped) fail('the great wyrm walks on four legs with both wings rigged by wingrig.py', r.kits['great wyrm']);
  for (const k in WANT){ const s = r.size[k], q = s.now/s.old; if (!(q > 0.9 && q < 1.1)) fail('the ' + k + (/^giant/.test(k) ? ' (trial)' : '') + ' keeps the old size within 10% (' + s.by + ')', s); }
  for (const k of ['wyvern', 'forest wyrm']){ const f = r.follow[k]; if (!f || f.worst > WING_DEG || f.tip > 0.3 || f.swing < 0.5) fail('the ' + k + "'s wings follow the old wings through the sway, walk, wind-up, strike and flight (line within " + WING_DEG + ' degrees, the middle of the sheet within 0.3 of the old height from the old one, the roots sitting apart, and they do beat)', f); }
  const LIM = { 'wyvern':[160, 90, 1400], 'forest wyrm':[160, 90, 1400], 'great wyrm':[80, 40, 220], 'giant vulture':[60, 30, 60], 'giant owl':[60, 30, 60] };   /* (stretched edges: standing and moving, on the wings in any pose, in the wind-up and strike) */
  for (const k in LIM){ const st = r.stretch[k], L = LIM[k]; for (const pn in st){ const hard = pn==='windup' || pn==='strike'; if (st[pn].bad > (hard ? L[2] : L[0]) || st[pn].wing > L[1]) fail('the ' + k + ' is not torn in the ' + pn + ' pose (limits ' + L + ')', st); } }
  for (const k of ['giant vulture', 'giant owl']){ const h = r.head[k]; if (h.fwd < 0.3 || h.ahead < 0.02 || h.wingsOver < 0 || h.bodyUp < 0.9) fail('the ' + k + "'s beak is ahead of its head's joint and points forward, its wings over its body (the back up)", h); }
  if (r.head['giant vulture'].up > 0.3) fail("the vulture's beak does not point at the sky", r.head['giant vulture']);
  for (const k of ['wyvern', 'forest wyrm', 'great wyrm']){ const h = r.head[k]; if (h.fwd < 0.5 || h.bodyUp < 0.85) fail('the ' + k + "'s head is forward of its joint and its body upright", h); }
  for (const k in WANT){ const D = r.dead[k], wy = WANT[k][0]==='wyvern';
    for (const d of D){ if (Math.abs(d.bodyLow) > 0.03 || d.low > 0.03 || d.lowH < (wy ? -0.09 : -0.03) || d.top > 0.9) fail('the dead ' + k + ' lies on the floor' + (wy ? ' (its body; the under wing\'s root may sink 0.09 of its standing height)' : ''), D); }
    if (Math.abs(D[0].sum - D[3].sum) > Math.max(2, Math.abs(D[0].sum)*0.002) || D[0].low!==D[3].low) fail('the dead ' + k + ' lies the same again for the same seed', D);
    if (k==='giant vulture' && D.some(d=>d.top > 0.75)) fail('the dead vulture lies on its back, not left standing on its talons', D);
    if (wy && (D[0].side!==D[3].side || new Set(D.map(d=>d.side)).size < 2)) fail('the dead ' + k + ' lies on a flank by its seed, either one', D); }
  { const c = r.col, g = (k, p)=>c[k][p] || [0, 0, 0], lum = a=>0.2126*a[0] + 0.7152*a[1] + 0.0722*a[2];
    if (!(g('wyvern', 'body')[1] > g('wyvern', 'body')[2]*1.2)) fail("the wyvern's body is the picture's mossy green", c.wyvern);
    if (!(g('forest wyrm', 'body')[1] > g('forest wyrm', 'body')[0]*1.25 && g('forest wyrm', 'body')[1]/Math.max(1e-4, g('forest wyrm', 'body')[0]) > g('wyvern', 'body')[1]/Math.max(1e-4, g('wyvern', 'body')[0])*1.1)) fail('the forest wyrm is the wyvern kit dyed a stronger green', [c.wyvern.body, c['forest wyrm'].body]);
    if (!(g('great wyrm', 'body')[0] > g('great wyrm', 'body')[1]*1.3 && g('great wyrm', 'body')[1] > g('great wyrm', 'body')[2]*1.1)) fail("the great wyrm's body is burnt orange", c['great wyrm']);
    if (!(lum(g('giant vulture', 'head')) > lum(g('giant vulture', 'body'))*1.3)) fail("the vulture's bare head and ruff are paler than its dark body", c['giant vulture']);
    if (!(g('giant owl', 'body')[0] > g('giant owl', 'body')[2]*1.2)) fail('the owl is tawny brown', c['giant owl']); }
  console.log('kits ' + Object.keys(WANT).map(k=>k + ' ' + r.kits[k].pts + ' points ' + r.kits[k].tris + ' triangles').join('; '));
  console.log('size ' + Object.keys(WANT).map(k=>k + ' ' + r.size[k].by + ' ' + r.size[k].old.toFixed(2) + ' -> ' + r.size[k].now.toFixed(2) + ' (top ' + r.size[k].topOld.toFixed(2) + ' -> ' + r.size[k].topNow.toFixed(2) + ')').join('; '));
  console.log('wings follow ' + ['wyvern', 'forest wyrm'].map(k=>k + ' worst ' + r.follow[k].worst + ' deg, middle ' + r.follow[k].tip + ' H, swing ' + r.follow[k].swing + ' rad ' + JSON.stringify(r.follow[k].F)).join('; '));
  console.log('stretch ' + Object.keys(WANT).map(k=>k + ' ' + Object.entries(r.stretch[k]).map(([p, s])=>p + ' ' + s.bad + '/' + s.wing).join(' ')).join('; '));
  console.log('head ' + JSON.stringify(r.head)); console.log('dead ' + Object.keys(WANT).map(k=>k + ' ' + r.dead[k].map(d=>'#' + d.seed + ' low ' + d.low + ' body ' + d.bodyLow + ' top ' + d.top + (d.side ? ' side ' + d.side : '')).join(', ')).join('; ')); console.log('colour ' + JSON.stringify(r.col)); };
