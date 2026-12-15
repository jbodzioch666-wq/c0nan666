// batch 16 of the image-to-3D monsters: the octopus family on one body hide (tools/mob3d/trig.py: a whole octopus, its arms cut off
// under the mantle, one bone) and copies of one arm hide (srig.py's tentacle mode: a detached arm, 40 bones base to tip) laid on the
// old figure's arm lines (m3dTentKit, mobkTentArm): the giant octopus in the picture's colours, the kraken, tentacled horror, chosen of
// the deep and the drowned god's herald by dye; and the giant eel on the serpent kit. Each kit file is one ASCII line; a giant octopus
// built before its kits is the old figure, rebuilt in place when both come; each wired octopus is one body hide and one arm hide per old
// arm, at its old top within 10%, its body as low as the old figure's, each arm's base inside the body and every arm at least as thick as the old
// one; nothing stretches through walk, wind-up and strike; dead (three seeds) it lies on the floor the same way; the body's paint and
// the eel's hide texture close to their pictures' colours by region; the aberration, avatar of the depths, roper, great wyrm, plesiosaurus, xorn,
// shambling mound and giant leech stay on the old figure; and the earlier kits are unchanged
const fs = require('fs'), path = require('path'), cp = require('child_process');
module.exports = async page=>{ const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const ROOT = path.resolve(__dirname, '../..'), KITS = ['octopus', 'tentacle', 'eel'];
  for (const k of KITS){ const f = path.join(ROOT, 'models', k + '.js'); if (!fs.existsSync(f)) throw new Error('models/' + k + '.js is there'); const t = fs.readFileSync(f, 'latin1');
    if (!t.startsWith("mobkLoaded('" + k + "','") || /[^\x00-\x7f]/.test(t) || t.includes('\r') || t.trim().includes('\n')) throw new Error(k + '.js: one ASCII line, mobkLoaded'); }
  /* (RS-977 rigged and wired the great wyrm, models/wyrm.js: t_rs977) */
  { /* the earlier kits unchanged */ const changed = []; let head = '';
    try{ head = cp.execSync('git ls-tree --name-only HEAD models/', { cwd:ROOT, encoding:'utf8' }); }catch(e){ head = ''; }
    for (const p of head.split('\n').map(s=>s.trim()).filter(s=>/^models\/\w+\.js$/.test(s) && !KITS.includes(path.basename(s, '.js')))){ const was = cp.execSync('git show HEAD:' + p, { cwd:ROOT, maxBuffer:1 << 26 }), now = fs.readFileSync(path.join(ROOT, p)); if (!was.equals(now)) changed.push(p); }
    if (changed.length) throw new Error('the earlier kits are as they were: ' + changed); }

  /* a giant octopus built before its kits have come: the old figure (its tube arms), waiting for both */
  const a = await page.evaluate(()=>{ const out = { st0:MOBK_ST.octopus || null, st1:MOBK_ST.tentacle || null };
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); G.player.wildWarned = 1; saveCurrentGame = ()=>{};
    const m = { nm:'giant octopus', x:0, y:0, alive:1, hp:5, maxHp:5 }, pt = m3dPortrait(m), e = m3dInstance(m, pt); e.pt = pt; M3D.inst.set(m, e);
    const sc = (typeof O3!=='undefined' && O3.scene) || (typeof FPD!=='undefined' && FPD.scene); if (sc) sc.add(e.holder);
    let skin = 0; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') skin++; });
    window.__w = { m, e, holder:e.holder, root0:e.root, H:e.H };
    Object.assign(out, { names:mobkNames(pt), skin, wait:MOBK_WAIT.has(e), tubes:(e.rig.arms || []).filter(A=>A.tb && A.tb.parent).length, armSet:!!e.rig.armSet });
    return out; });
  console.log(JSON.stringify(a));
  if (a.st0 || a.st1) throw new Error('the octopus kits are not asked for before an octopus is built: ' + a.st0 + ' ' + a.st1);
  if (a.names.join()!=='octopus,tentacle' || a.skin || a.tubes!==8 || a.armSet || !a.wait) throw new Error('a giant octopus before its kits is the old figure with its eight tube arms, waiting for both kits: ' + JSON.stringify(a));

  const b = await page.evaluate(async (KITS)=>{ const T = THREE, out = { pts:[], col:{}, old:{} };
    out.ready = await mobkReady(KITS);
    { const w = window.__w, e = M3D.inst.get(w.m); let skin = 0; w.e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') skin++; });
      out.swap = { same:e===w.e && w.e.holder===w.holder, newRoot:w.e.root!==w.root0 && !w.root0.parent, skin, kit:w.e.rig.mobkTent, H:w.e.H===w.H, wait:MOBK_WAIT.has(w.e), swapped:w.e.mkSwapped }; }
    for (let i=-4;i<=4;i++) for (let j=-4;j<=4;j++) if (G.map[5+i] && G.map[5+i][5+j]!==undefined) G.map[5+i][5+j] = T_FLOOR;
    const keepDt = FP.dt; FP.dt = 1/30;
    const verts = sk=>{ const P = sk.geometry.attributes.position, n = P.count, Q = new Float32Array(n*3), v = new T.Vector3(); sk.skeleton.update(); for (let k=0;k<n;k++){ sk.getVertexPosition(k, v); v.applyMatrix4(sk.matrixWorld); Q[k*3] = v.x; Q[k*3+1] = v.y; Q[k*3+2] = v.z; } return Q; };
    const stretch = (sk, Q, top)=>{ const g = sk.geometry, P = g.attributes.position, I = g.index.array, s = sk.matrixWorld.getMaxScaleOnAxis(); let bad = 0, nan = 0;
      for (let k=0;k<Q.length;k++) if (!isFinite(Q[k])) nan++;
      for (let t=0;t<I.length;t+=3){ let worst = 0; for (const [p, c] of [[I[t], I[t+1]], [I[t+1], I[t+2]], [I[t], I[t+2]]]){ const r0 = s*Math.hypot(P.getX(p)-P.getX(c), P.getY(p)-P.getY(c), P.getZ(p)-P.getZ(c)), r1 = Math.hypot(Q[p*3]-Q[c*3], Q[p*3+1]-Q[c*3+1], Q[p*3+2]-Q[c*3+2]); if (r1 > 0.02*top) worst = Math.max(worst, r1/Math.max(1e-6, r0)); } if (worst > 2.5) bad++; }
      return { bad:bad + (nan ? 1e6 : 0), tris:I.length/3 }; };
    const pose = (e, t, mv, wind, strike, ph)=>{ e.fol = 0; e.mvS = mv; e.wph = ph; e.lift = 0; if (e.anim) e.anim(e.rig, t, mv, wind, strike, 0, e); else if (e.beast) m3dPoseBeast(e.rig, t, mv, wind, strike, 0, e); else m3dPoseHumanoid(e.rig, t, mv, wind, strike, 0, e); e.holder.updateMatrixWorld(true); };
    const meshBox = o=>{ const bx = new T.Box3(); o.updateMatrixWorld(true); o.traverse(q=>{ if (q.isMesh && !q.isSprite && q.visible) bx.expandByObject(q, true); }); return bx; };
    const skins = e=>{ const a = []; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') a.push(q); }); return a; };
    const sr = v=>{ v = Math.max(0, v/1.12); return v <= 0.0031308 ? v*12.92 : 1.055*Math.pow(v, 1/2.4) - 0.055; };
    { /* the body's colours against the picture's (trig.py's head and mantle regions: in front of and behind 0.45 of the way back to front) */ const R = MOBK_RIGS.octopus, g = mobkTentBodyGeo('octopus'), C = g.attributes.color.array, P = g.attributes.position, S = { head:[0, 0, 0, 0], mantle:[0, 0, 0, 0] }, zc = R.back + (R.front - R.back)*0.45;
      for (let i=0;i<P.count;i++){ const s_ = S[P.getZ(i) > zc ? 'head' : 'mantle']; for (let q=0;q<3;q++) s_[q] += sr(C[i*3+q]*1.12); s_[3]++; }
      out.col.octopus = {}; for (const gn in S) if (R.cref[gn] && S[gn][3] > 200) out.col.octopus[gn] = +Math.max(...[0, 1, 2].map(q=>Math.abs(S[gn][q]/S[gn][3] - R.cref[gn][q]))).toFixed(3); }
    { /* the eel's hide texture (what shows: it replaces the vertex paint), sampled at each point as the shader does - along its straight
         length by stz, round it by the angle - and grouped by srig.py's own regions (the tail the last fifth of the length, the head past the
         last bone), against the picture's */ const R = MOBK_RIGS.eel, F = mobkSerpTex('eel'), t0 = performance.now(); while (F && !F.on.value && performance.now() - t0 < 8000) await new Promise(r=>setTimeout(r, 50));
      if (R && R.cref && F && F.on.value){ const img = F.map.value.image, cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const x = cv.getContext('2d'); x.drawImage(img, 0, 0); const D = x.getImageData(0, 0, cv.width, cv.height).data;
        const B = MOBK_PARTS.eel.skin.bones, g = mobkSerpGeo('eel'), J = g.attributes.skinIndex, P = g.attributes.position, n = R.n, S = {}; g.computeBoundingBox(); const z0 = g.boundingBox.min.z, zL = g.boundingBox.max.z - z0;
        for (let i=0;i<J.count;i++){ if (P.getY(i) < 0) continue;   /* (the upper half: the picture, from high three-quarter, never shows the belly) */ const m = /^sp(\d+)$/.exec(B[J.getX(i)]), gn = !m || +m[1] >= n - 1 ? 'head' : P.getZ(i) - z0 < 0.2*zL ? 'tail' : 'torso', s_ = S[gn] || (S[gn] = [0, 0, 0, 0]);
          const u = Math.max(0, Math.min(1, (P.getZ(i) - R.stz[0])/(R.stz[1] - R.stz[0]))), v = Math.atan2(P.getX(i), P.getY(i))/(2*Math.PI) + 0.5, px = Math.min(cv.width - 1, Math.floor(u*cv.width)), py = Math.min(cv.height - 1, Math.floor((1 - v)*cv.height)), o = (py*cv.width + px)*4;
          for (let q=0;q<3;q++) s_[q] += D[o + q]/255; s_[3]++; }
        out.col.eel = {}; for (const gn in S){ const ref = R.cref[gn]; if (ref && S[gn][3] > 200) out.col.eel[gn] = +Math.max(...[0, 1, 2].map(q=>Math.abs(S[gn][q]/S[gn][3] - ref[q]))).toFixed(3); } out.eelMean = Object.fromEntries(Object.entries(S).map(([k, v])=>[k, v.slice(0, 3).map(q=>+(q/v[3]).toFixed(3))])); } }
    for (const nm of ['aberration', 'avatar of the depths', 'roper']){   /* (RS-978 put the xorn, the shambling mound and the giant leech on kits: t_rs978; RS-979 the plesiosaurus: t_rs979) */ const p = MONSTER_PORTRAITS[nm]; out.old[nm] = !p || !(p.o && p.o.mobk); }
    const wired = Object.keys(MONSTER_PORTRAITS).filter(k=>{ const p = MONSTER_PORTRAITS[k]; return p && p.o && KITS.includes(p.o.mobk); });
    for (const nm of wired){ const pt = MONSTER_PORTRAITS[nm], kit = pt.o.mobk, r = { nm, kit };
      try{ const o2 = JSON.parse(JSON.stringify(pt.o, (kk, v)=>['mobk', 'kitArm', 'kitDye', 'kitEyes'].includes(kk) ? undefined : v)), eo = m3dInstance({ nm }, Object.assign({}, pt, { o:o2 }));
        pose(eo, 1.3, 0, 0, 0, 0); const bo = meshBox(eo.holder); r.old = bo.max.y; r.oldLow = bo.min.y; r.oldArms = (eo.rig.arms || []).length;
        const m = { nm, x:5, y:5, hp:10, maxHp:10, alive:true }, e = m3dInstance(m, pt); e.holder.position.set(5.5, 0, 5.5); const sks = skins(e); r.skin = sks.length;
        pose(e, 1.3, 0, 0, 0, 0); const bx = meshBox(e.holder); r.now = bx.max.y; let lo = 1e9; for (const q of sks){ const Q = verts(q); for (let i=1;i<Q.length;i+=3) lo = Math.min(lo, Q[i]); } const H = r.now; r.low = +(lo/H).toFixed(3); r.lowOld = +(r.oldLow/r.old).toFixed(3);
        if (kit==='octopus'){ const rg = e.rig, body = rg.skf, bb = new T.Box3(), Qb = verts(body); for (let i=0;i<Qb.length;i+=3) bb.expandByPoint(new T.Vector3(Qb[i], Qb[i+1], Qb[i+2])); bb.expandByScalar(0.01*H);
          r.arms = rg.arms.filter(A=>A.km).length; r.tubes = rg.arms.filter(A=>A.tb && A.tb.parent).length; r.rooted = 0; r.thin = [];
          const g0 = TNT_KIT.girth, rs = e.root.matrixWorld.getMaxScaleOnAxis();
          for (const A of rg.arms){ if (!A.km) continue; const Q = verts(A.km), si = A.km.geometry.attributes.skinIndex, sw = A.km.geometry.attributes.skinWeight, c = new T.Vector3(); let n = 0;
            for (let i=0;i<si.count;i++) if (si.getX(i) <= 1 && sw.getX(i) > 0.5){ c.x += Q[i*3]; c.y += Q[i*3+1]; c.z += Q[i*3+2]; n++; } if (n){ c.multiplyScalar(1/n); if (bb.containsPoint(c)) r.rooted++; }
            /* thickness: the hide's half width round a bone a third of the way out against the old tube's radius there */ const bi = Math.round((rg.tnt.NB - 1)*(rg.tnt.sk + 0.3)/(1 + rg.tnt.sk)), h = A.kb[bi].getWorldPosition(new T.Vector3()), tq = new T.Vector3(0, 0, 1).applyQuaternion(A.kb[bi].getWorldQuaternion(new T.Quaternion())), ds = [];
            for (let i=0;i<si.count;i++) if (si.getX(i)===bi && sw.getX(i) > 0.5){ const d = new T.Vector3(Q[i*3], Q[i*3+1], Q[i*3+2]).sub(h); ds.push(d.sub(tq.clone().multiplyScalar(d.dot(tq))).length()); }
            ds.sort((x, y)=>x - y); const kr = ds.length ? ds[Math.floor(ds.length*0.8)] : 0, u = rg.tnt.u[bi], orad = rg.rad(u)[0]/g0*rs; r.thin.push(+(kr/orad).toFixed(2)); } }
        r.st = {}; let tris = 0; for (const [pn, t, mv, w, s, ph] of [['stand', 1.3, 0, 0, 0, 0], ['walk', 1.3, 0.6, 0, 0, 0.7], ['walk2', 1.55, 0.6, 0, 0, 2.3], ['windup', 1.3, 0, 1, 0, 0], ['strike', 1.3, 0, 0, 1, 0]]){ pose(e, t, mv, w, s, ph); let bad = 0; tris = 0; for (const q of sks){ const S = stretch(q, verts(q), H); bad += S.bad; tris += S.tris; } r.st[pn] = bad; } r.tris = tris;
        const rnd0 = Math.random; r.seeds = [];
        for (let sd_=0;sd_<3;sd_++){ let sd = 777 + sd_*7919; Math.random = ()=>{ sd = (sd*16807) % 2147483647; return (sd - 1)/2147483646; };
          const m2 = { nm, x:5, y:5, hp:10, maxHp:10, alive:true }, e2 = m3dInstance(m2, pt); e2.holder.position.set(5.5, 0, 5.5); e2.holder.rotation.y = sd_*2.1; (FPD.scene || new T.Group()).add(e2.holder); M3D.inst.set(m2, e2); pose(e2, 1.3, 0, 0, 0, 0);
          m3dKill(m2, { dmg:[30, 12, 60][sd_], maxHp:10, kind:['melee', 'ranged', 'magic'][sd_], crit:sd_!==1 }); for (let i=0;i<240;i++) m3dSweep(); e2.holder.updateMatrixWorld(true);
          const hy = e2.holder.getWorldPosition(new T.Vector3()).y; let lo2 = 1e9, hi2 = -1e9, bad = 0; for (const q of skins(e2)){ const Q2 = verts(q); for (let i=1;i<Q2.length;i+=3){ lo2 = Math.min(lo2, Q2[i]); hi2 = Math.max(hi2, Q2[i]); } bad += stretch(q, Q2, H).bad; }
          r.seeds.push({ kind:e2.dkind, low:+((lo2 - hy)/H).toFixed(3), hgt:+((hi2 - lo2)/H).toFixed(3), bad }); if (e2.holder.parent) e2.holder.parent.remove(e2.holder); M3D.inst.delete(m2); M3D.live.delete(e2); }
        Math.random = rnd0; }
      catch(err){ r.err = String(err && err.stack || err).slice(0, 300); }
      out.pts.push(r); }
    FP.dt = keepDt; return out; }, KITS);
  console.log(JSON.stringify(b.swap)); console.log(JSON.stringify(b.col), JSON.stringify(b.eelMean)); console.log(JSON.stringify(b.old));
  for (const r of b.pts) console.log(JSON.stringify(r));
  for (const k of KITS) if (b.ready[k]!=='ok') throw new Error('the ' + k + ' kit loads: ' + b.ready[k]);
  for (const k in b.col) for (const [gn, d] of Object.entries(b.col[k])) if (!(d <= 0.1)) throw new Error('the ' + k + ' ' + gn + ' measures close to its picture (within 0.1 a channel): ' + JSON.stringify(b.col[k]));
  if (!Object.keys(b.col.octopus || {}).length || !Object.keys(b.col.eel || {}).length) throw new Error('the colours were measured: ' + JSON.stringify(b.col));
  const s = b.swap; if (!s.same || !s.newRoot || s.skin!==9 || s.kit!=='octopus' || !s.H || s.wait || s.swapped!==1) throw new Error('the live giant octopus was rebuilt in place as the kit (a body and eight arms): ' + JSON.stringify(s));
  for (const nm in b.old) if (!b.old[nm]) throw new Error(nm + ' stays on the old figure');
  for (const nm of ['giant octopus', 'the kraken', 'tentacled horror', 'chosen of the deep', "the drowned god's herald", 'giant eel']) if (!b.pts.some(r=>r.nm===nm)) throw new Error(nm + ' wears its kit');
  for (const r of b.pts){ const tag = r.nm + ' [' + r.kit + '] ';
    if (r.err) throw new Error(tag + 'builds: ' + r.err);
    if (!(Math.abs(r.now/r.old - 1) <= 0.1)) throw new Error(tag + 'is its old height within 10% (the top of its meshes): ' + r.now + ' / ' + r.old);
    if (r.kit==='octopus'){
      if (r.skin!==1 + r.oldArms || r.arms!==r.oldArms || r.tubes) throw new Error(tag + 'is one body hide and one arm hide on each of its ' + r.oldArms + ' old arms, the tubes gone: ' + JSON.stringify(r));
      if (!(r.low > -0.03 && r.low <= r.lowOld + 0.01)) throw new Error(tag + 'stands as low as the old figure (it floats its arms a little off the floor too): ' + r.low + ' / ' + r.lowOld);
      if (r.rooted!==r.arms) throw new Error(tag + 'roots every arm inside its body: ' + r.rooted + ' of ' + r.arms);
      if (!(Math.min(...r.thin) >= 1)) throw new Error(tag + 'has arms at least as thick as the old ones: ' + r.thin); }
    else if (r.skin!==1 || !(Math.abs(r.low - r.lowOld) < 0.08)) throw new Error(tag + 'is one hide, swimming as high as the old eel: ' + JSON.stringify(r));
    const lim = r.tris*0.03; for (const [pn, n] of Object.entries(r.st)) if (!(n <= lim)) throw new Error(tag + 'holds together in the ' + pn + ': ' + n + ' stretched of ' + r.tris);
    const h0 = r.seeds[0].hgt; for (const q of r.seeds) if (!(q.low > -0.03 && q.low < 0.03) || !(Math.abs(q.hgt - h0) < 0.1) || !(q.bad <= r.tris*0.05) || (r.kit==='octopus' && q.kind!=='tent')) throw new Error(tag + 'lies dead on the floor the same way over three seeds: ' + JSON.stringify(r.seeds)); }
  if (errs.length) throw new Error('no page errors: ' + errs.join(' | '));
};
