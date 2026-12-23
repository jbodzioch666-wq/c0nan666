// RS-980: four long-bodied monsters from the user's own reference sheets (tools/mob3d/ref/sheet_*_straight.jpg), on the serpent kit.
//   asp (kit asp): the TOP view meshed, a cut jaw, the hood carried on the head bone, the hide painted from the sheet (stexsheet.py)
//   sandworm and greater sandworm (kit sandworm): the SIDE view meshed; the lower lobe is a cut jaw on the sheet's lip line (srig jawLine),
//     the upper rigid on the head; it rises from its old mound with its hide running on down the hole (o.kitDeep, mobkWormDeep), and a
//     funnel of teeth sits deep in the gape (o.kitMouth.funnel); the greater one larger and paler (kitTint)
//   purple worm (kit purpleworm): the TOP view meshed, the head and its four mandibles rigid (srig noJaw), the sheet's round toothed
//     maw on its face (kitMouth funnel, pulse), rising from its mound as the sandworm does
//   remorhaz and remorhaz elder (kit remorhaz): the SIDE view meshed, legs and all on the chain, a cut jaw with the hooked mandibles, its
//     heat ridge glowing from the hide's own orange (o.kitGlow); the elder larger and darker (kitTint)
//   A dead worm topples out of its hole along the floor, its tail left in the ground (mobkWormDead).
// Checks: each kit loads skinned; the old size within 10% (by the measure each was set by); on the floor (a worm: out of its hole,
// nothing of it under the floor away from the hole); stretched edges under a limit standing, walking, in the wind-up and the strike; the
// mouth at the front (the worms' maw ahead of the head bone; the asp and the remorhaz open their jaws to strike); dead on the floor over
// three seeds and the same again for the same seed; colour by region against srig's picture colours (cref); the remorhaz's ridge glows
// and the others' hides don't; the stand-in is the old figure and swaps in place; the earlier kits are unchanged.
const fs = require('fs'), path = require('path'), cp = require('child_process'), ROOT = path.join(__dirname, '..', '..');
const KITS = ['asp', 'sandworm', 'purpleworm', 'remorhaz'], LOG = !!process.env.RS980_LOG;
module.exports = async page=>{ page.setDefaultTimeout(0);
  { const changed = []; let head = ''; try{ head = cp.execSync('git ls-tree --name-only HEAD models/', { cwd:ROOT, encoding:'utf8' }); }catch(e){ head = ''; }
    for (const p of head.split('\n').map(s=>s.trim()).filter(s=>/^models\/\w+\.js$/.test(s) && !KITS.includes(s.slice(7, -3)))){ const was = cp.execSync('git show HEAD:' + p, { cwd:ROOT, maxBuffer:1 << 26 }), now = fs.readFileSync(path.join(ROOT, p)); if (!was.equals(now)) changed.push(p); }
    if (changed.length) throw new Error('the earlier kits are as they were: ' + changed); }
  const r = await page.evaluate(async KITS=>{ const T = THREE, out = { kits:{}, size:{}, stretch:{}, ground:{}, dead:{}, col:{}, head:{}, glow:{} };
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); saveCurrentGame = ()=>{}; const keepDt = FP.dt; FP.dt = 1/30;
    const PT = k=>MONSTER_PORTRAITS[k], sc = new T.Scene(), V = ()=>new T.Vector3();
    const make = (k, pt, seed)=>{ const m = { nm:k, x:5, y:5, hp:10, maxHp:10, alive:true }; const e = m3dInstance(m, pt || PT(k)); e.pt = pt || PT(k); if (seed != null) e.seed = seed; e.holder.position.set(5.5, 0, 5.5); sc.add(e.holder); M3D.inst.set(m, e); return [m, e]; };
    const drop = (m, e)=>{ e.holder.parent && e.holder.parent.remove(e.holder); M3D.inst.delete(m); M3D.live.delete(e); };
    const pose = (e, t, mv, wind, strike, ph)=>{ e.fol = strike ? 0.3 : 0; e.mvS = mv; e.wph = ph; e.lift = 0; e._lt = performance.now()/1000; e.anim(e.rig, t, mv, wind, strike, 0, e); e.holder.updateMatrixWorld(true); };
    const skOf = e=>{ let s = null; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk' && !s) s = q; }); return s; };
    const verts = sk=>{ sk.skeleton.update(); const n = sk.geometry.attributes.position.count, Q = new Float32Array(n*3), v = V(); for (let i=0;i<n;i++){ sk.getVertexPosition(i, v); v.applyMatrix4(sk.matrixWorld); Q[i*3] = v.x; Q[i*3+1] = v.y; Q[i*3+2] = v.z; } return Q; };
    const stretch = (sk, Q)=>{ const P = sk.geometry.attributes.position, I = sk.geometry.index.array, S = sk.matrixWorld.getMaxScaleOnAxis(); let bad = 0; for (let t=0;t<I.length;t+=3) for (const [a, b] of [[I[t], I[t+1]], [I[t+1], I[t+2]], [I[t], I[t+2]]]){ const r0 = S*Math.hypot(P.getX(a)-P.getX(b), P.getY(a)-P.getY(b), P.getZ(a)-P.getZ(b)), r1 = Math.hypot(Q[a*3]-Q[b*3], Q[a*3+1]-Q[b*3+1], Q[a*3+2]-Q[b*3+2]); if (r1/Math.max(1e-6, r0) > 2.5 && r1 > 0.01) bad++; } return bad; };
    /* the box of what shows: a buried worm's skin only above the floor, its mound and maw as they are; the old figure all of it */
    const box = e=>{ const b = new T.Box3(); e.holder.traverse(q=>{ if (!q.isMesh || q.isSprite || !q.visible) return; if (q.isSkinnedMesh && e.rig.deep){ const Q = verts(q); for (let i=0;i<Q.length;i+=3) if (Q[i+1] > -0.005) b.expandByPoint(new T.Vector3(Q[i], Q[i+1], Q[i+2])); } else b.expandByObject(q, true); }); return b; };
    const POSES = { stand:[1.3, 0, 0, 0, 0], walkA:[1.3, 0.6, 0, 0, 0.7], walkB:[1.3, 0.6, 0, 0, 2.3], windup:[1.3, 0, 1, 0, 0], strike:[1.3, 0, 0, 1, 0] };
    const oldOf = pt=>Object.assign({}, pt, { o:Object.assign({}, pt.o, { mobk:undefined }) });
    /* the stand-in: before its kit is here a wired portrait is the old figure, and is rebuilt in place when the kit comes */
    const W0 = {}; for (const k of ['asp', 'purple worm', 'remorhaz']){ const [m, e] = make(k); M3D.live.add(e); W0[k] = { m, e, holder:e.holder, root0:e.root, skin:!!skOf(e), wait:MOBK_WAIT.has(e), names:mobkNames(PT(k)).join() }; }
    out.ready = await mobkReady(KITS);
    out.standin = {}; for (const k in W0){ const w = W0[k], e = M3D.inst.get(w.m); out.standin[k] = { names:w.names, oldSkin:w.skin, waited:w.wait, same:e===w.e && w.e.holder===w.holder, newRoot:w.e.root!==w.root0 && !w.root0.parent, skin:!!skOf(w.e), swapped:w.e.mkSwapped, wait:MOBK_WAIT.has(w.e) }; drop(w.m, w.e); }
    const LIST = { 'asp':'asp', 'sandworm':'sandworm', 'greater sandworm':'sandworm', 'purple worm':'purpleworm', 'remorhaz':'remorhaz', 'remorhaz elder':'remorhaz' };
    for (const k in LIST){ const kit = LIST[k], pt = PT(k), S = MOBK_PARTS[kit].skin, R = MOBK_RIGS[kit];
      const [m, e] = make(k); const sk = skOf(e), deep = !!e.rig.deep;
      out.kits[k] = { kit:mobkNames(pt).join(), skinned:!!(sk && sk.skeleton && sk.skeleton.bones.length===S.bones.length), bones:S.bones.length, pts:sk.geometry.attributes.position.count, tris:sk.geometry.index.count/3, deep };
      /* size against the old figure, and on the floor */
      { const [mo, eo] = make(k, oldOf(pt)); pose(eo, ...POSES.stand); pose(e, ...POSES.stand); const bo = box(eo), bn = box(e);
        out.size[k] = { top:[bo.max.y, bn.max.y], len:[bo.max.z - bo.min.z, bn.max.z - bn.min.z], wid:[bo.max.x - bo.min.x, bn.max.x - bn.min.x] };
        const Q = verts(sk), hp = e.holder.position; let lo = 1e9, under = 0, n = 0, hole = 0; const mr = e.rig.mound ? (()=>{ const b = new T.Box3().setFromObject(e.rig.mound); return Math.max(b.max.x - b.min.x, b.max.z - b.min.z)/2; })() : 0;
        for (let i=0;i<Q.length;i+=3){ lo = Math.min(lo, Q[i+1]); if (deep){ const d = Math.hypot(Q[i] - hp.x, Q[i+2] - hp.z); if (Q[i+1] < -0.03){ n++; if (d > mr) under++; } if (Math.abs(Q[i+1]) < 0.02) hole = Math.max(hole, d); } }
        out.ground[k] = { low:+lo.toFixed(3), H:+bn.max.y.toFixed(3), deep, under, buried:n, hole:+hole.toFixed(3), mound:+mr.toFixed(3) }; drop(mo, eo); }
      /* stretch, pose by pose */
      { const st = {}; for (const pn in POSES){ pose(e, ...POSES[pn]); st[pn] = stretch(sk, verts(sk)); } out.stretch[k] = st; }
      /* the mouth: a worm's maw ahead of its head bone; a jaw that opens to strike */
      { pose(e, ...POSES.stand); const hd = e.rig.head, hp = hd.getWorldPosition(V()), hf = new T.Vector3(0, 0, 1).applyQuaternion(hd.getWorldQuaternion(new T.Quaternion())), sc0 = e.root.scale.x;
        const j0 = e.rig.jaw ? e.rig.jaw.rotation.x : 0; pose(e, ...POSES.strike); const j1 = e.rig.jaw ? e.rig.jaw.rotation.x : 0; pose(e, ...POSES.stand);
        const mo = e.rig.mouth && e.rig.mouth.isObject3D ? e.rig.mouth : null; out.head[k] = { mouth:!!mo, teeth:mo ? mo.children.length : 0, jaw:+(j1 - j0).toFixed(3) };
        if (mo){ const mp = mo.getWorldPosition(V()); out.head[k].ahead = +(mp.clone().sub(hp).dot(hf)/sc0).toFixed(3); } }
      /* colour by region: the hide texture against srig's picture colours */
      { const F = mobkSerpTex(kit), t0 = performance.now(); while (F && !F.on.value && performance.now() - t0 < 8000) await new Promise(r=>setTimeout(r, 50));
        if (R.cref && F && F.on.value){ const img = F.map.value.image, cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const x = cv.getContext('2d'); x.drawImage(img, 0, 0); const D = x.getImageData(0, 0, cv.width, cv.height).data;
          const g = mobkSerpGeo(kit), J = g.attributes.skinIndex, P = g.attributes.position, n = R.n, A = {}; g.computeBoundingBox(); const z0 = g.boundingBox.min.z, zL = g.boundingBox.max.z - z0;
          for (let i=0;i<J.count;i++){ if (P.getY(i) < 0) continue; const mm = /^sp(\d+)$/.exec(S.bones[J.getX(i)]), gn = !mm || +mm[1] >= n - 1 ? 'head' : P.getZ(i) - z0 < 0.2*zL ? 'tail' : 'torso', s_ = A[gn] || (A[gn] = [0, 0, 0, 0]);
            const u = Math.max(0, Math.min(1, (P.getZ(i) - R.stz[0])/(R.stz[1] - R.stz[0]))), v = Math.atan2(P.getX(i), P.getY(i))/(2*Math.PI) + 0.5, px = Math.min(cv.width - 1, Math.floor(u*cv.width)), py = Math.min(cv.height - 1, Math.floor((1 - v)*cv.height)), o = (py*cv.width + px)*4;
            for (let q=0;q<3;q++) s_[q] += D[o + q]/255; s_[3]++; }
          out.col[k] = {}; for (const gn in A){ const ref = R.cref[gn]; if (ref && A[gn][3] > 200) out.col[k][gn] = { now:A[gn].slice(0, 3).map(q=>+(q/A[gn][3]).toFixed(3)), pic:ref }; } } }
      /* the glow: the hide's material asks for it (kitGlow) only on the remorhaz */
      { let gl = null; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.material && q.material.userData.stTint && q.material.userData.stTint.glow) gl = q.material.userData.stTint.glow; }); out.glow[k] = gl ? gl[1] : 0; }
      drop(m, e);
      /* death: on the floor, three seeds and the first again */
      { const D = [], rnd0 = Math.random; for (const seed of [11, 12, 13, 11]){ let sd = 12345 + seed*7919; Math.random = ()=>{ sd = (sd*16807) % 2147483647; return (sd - 1)/2147483646; }; const [m2, e2] = make(k, null, seed); pose(e2, ...POSES.stand); const hb = box(e2), hgt = hb.max.y - Math.max(0, hb.min.y); sc.remove(e2.holder); FPD.scene && FPD.scene.add(e2.holder); if (!e2.holder.parent) new T.Group().add(e2.holder);
          m3dKill(m2, { dmg:30, maxHp:10, kind:'melee', crit:true }); for (let i=0;i<260;i++) m3dSweep(); e2.holder.parent && e2.holder.parent.remove(e2.holder); sc.add(e2.holder); e2.holder.updateMatrixWorld(true);
          const s2 = skOf(e2), Q = verts(s2), hp = e2.holder.position, mr = e2.rig.mound ? 0.6*e2.root.scale.x : 0; let lo = 1e9, hi = -1e9, sum = 0;
          for (let i=0;i<Q.length/3;i++){ const y = Q[i*3+1]; if (e2.rig.deep && (y < -0.03 && Math.hypot(Q[i*3] - hp.x, Q[i*3+2] - hp.z) < mr || y < -0.2)) continue; if (y < lo) lo = y; if (y > hi) hi = y; sum += Q[i*3]*0.31 + y*0.53 + Q[i*3+2]*0.17; }
          D.push({ seed, kind:e2.dkind, low:+lo.toFixed(3), lowH:+(lo/hgt).toFixed(3), top:+(hi/hgt).toFixed(2), sum:+sum.toFixed(1), bad:stretch(s2, Q) }); drop(m2, e2); }
        Math.random = rnd0; out.dead[k] = D; } }
    FP.dt = keepDt; return out; }, KITS);
  if (LOG) console.log(JSON.stringify(r, null, 1));
  const fail = (t, d)=>{ throw new Error(t + ': ' + JSON.stringify(d)); };
  for (const k in r.standin){ const s = r.standin[k]; if (s.oldSkin || !s.waited || !s.same || !s.newRoot || !s.skin || s.swapped!==1 || s.wait) fail('before its kit is here the ' + k + ' is the old figure, and is rebuilt in place as the kit', s); }
  const WANT = { 'asp':['asp', 'len'], 'sandworm':['sandworm', 'top'], 'greater sandworm':['sandworm', 'top'], 'purple worm':['purpleworm', 'top'], 'remorhaz':['remorhaz', 'len'], 'remorhaz elder':['remorhaz', 'len'] };
  for (const k in WANT){ const a = r.kits[k]; if (!a || a.kit!==WANT[k][0] || !a.skinned) fail('the ' + k + ' wears the ' + WANT[k][0] + ' kit, skinned on its bones', a); }
  for (const k in WANT){ const s = r.size[k][WANT[k][1]], q = s[1]/s[0]; if (!(q > 0.9 && q < 1.1)) fail('the ' + k + ' keeps the old size within 10% (by ' + WANT[k][1] + ')', r.size[k]); }
  if (!(r.size['greater sandworm'].top[1] > r.size['sandworm'].top[1]*1.1)) fail('the greater sandworm is the larger', r.size);
  if (!(r.size['remorhaz elder'].len[1] > r.size['remorhaz'].len[1]*1.1)) fail('the remorhaz elder is the larger', r.size);
  for (const k in WANT){ const g = r.ground[k];
    if (g.deep){ if (g.under > 0.002*g.buried + 5 || !(g.hole < g.mound*1.2) || !(g.buried > 100)) fail('the ' + k + ' rises out of its hole: its tail down the hole, nothing under the floor away from it', g); }
    else if (Math.abs(g.low) > 0.03*g.H) fail('the ' + k + ' stands on the floor', g); }
  const LIM = { 'asp':[20, 110] /* (RS-984: its fore-body twists to level the head - 70 on the wind-up, it was 26) */, 'sandworm':[20, 60], 'greater sandworm':[20, 60], 'purple worm':[20, 60], 'remorhaz':[30, 120], 'remorhaz elder':[30, 120] };
  for (const k in LIM){ const st = r.stretch[k], L = LIM[k]; for (const pn in st){ const hard = pn==='windup' || pn==='strike'; if (st[pn] > (hard ? L[1] : L[0])) fail('the ' + k + ' is not torn in the ' + pn + ' pose (limits ' + L + ')', st); } }
  for (const k of ['sandworm', 'greater sandworm', 'purple worm']){ const h = r.head[k]; if (!h.mouth || h.teeth < 20 || !(h.ahead > -0.02)) fail("the " + k + "'s maw of teeth is at its front, at or ahead of the head bone (the sandworm's deep in its gape, at the hinge)", h); }
  for (const k of ['asp', 'remorhaz', 'remorhaz elder']){ const h = r.head[k]; if (!(Math.abs(h.jaw) > 0.1)) fail('the ' + k + ' opens its jaw to strike', h); }
  for (const k in WANT){ const D = r.dead[k];
    for (const d of D){ if (d.low < -0.03 || d.top > 1.05 || (r.kits[k].deep && d.top > 0.8)) fail('the dead ' + k + ' lies on the floor', D); if (d.bad > (/remorhaz/.test(k) ? 200 : 120)) fail('the dead ' + k + ' is not torn', D); }   /* (the remorhaz's 80 to 160 of its 120,000 edges: legs folded on the S's inner bend, sp21/sp22, and at the neck; they don't show) */
    if (Math.abs(D[0].sum - D[3].sum) > Math.max(2, Math.abs(D[0].sum)*0.002) || D[0].low!==D[3].low) fail('the dead ' + k + ' lies the same again for the same seed', D); }
  const COL_TOL = 0.14;   /* (largest channel difference of a region's mean against srig's picture colours) */
  for (const k of ['asp', 'sandworm', 'purple worm', 'remorhaz']){ const c = r.col[k]; if (!c || Object.keys(c).length < 2) fail('the ' + k + "'s colours were measured", c);
    for (const g in c){ const d = Math.max(...[0, 1, 2].map(q=>Math.abs(c[g].now[q] - c[g].pic[q]))); if (d > COL_TOL) fail('the ' + k + "'s " + g + ' is the picture\'s colour (within ' + COL_TOL + ')', c); } }
  for (const k in WANT){ const want = /remorhaz/.test(k); if (want ? !(r.glow[k] > 0.5) : r.glow[k]) fail(want ? 'the ' + k + "'s heat ridge glows" : 'the ' + k + "'s hide doesn't glow", r.glow); }
  console.log('kits ' + Object.keys(WANT).map(k=>k + ' ' + r.kits[k].bones + ' bones ' + r.kits[k].pts + ' points ' + r.kits[k].tris + ' triangles').join('; '));
  console.log('size ' + Object.keys(WANT).map(k=>k + ' by ' + WANT[k][1] + ' ' + r.size[k][WANT[k][1]].map(v=>v.toFixed(3)).join(' -> ') + ' (' + ['top', 'len', 'wid'].map(q=>q + ' ' + (r.size[k][q][1]/r.size[k][q][0]).toFixed(2)).join(' ') + ')').join('; '));
  console.log('ground ' + JSON.stringify(r.ground)); console.log('stretch ' + JSON.stringify(r.stretch)); console.log('head ' + JSON.stringify(r.head) + ' glow ' + JSON.stringify(r.glow));
  console.log('dead ' + Object.keys(WANT).map(k=>k + ' ' + r.dead[k].map(d=>'#' + d.seed + ' ' + d.kind + ' low ' + d.low + ' top ' + d.top + ' bad ' + d.bad).join(', ')).join('; ')); console.log('colour ' + JSON.stringify(r.col)); };
