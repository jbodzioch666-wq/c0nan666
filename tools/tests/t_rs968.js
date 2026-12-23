// RS-968: batch 11 of the image-to-3D monsters - the crocodiles (one low hide by tools/mob3d/qrig.py's chain mode on the old croc's
// joints: a jaw cut along the lips, eight tail bones, the giant crocodile, the sacred crocodile with its gold collar and the ammit with
// its mane, m3dCrocKit) and the frog and toad (each one hide by tools/mob3d/frig.py on the old frog's body, jaw, throat sac, hind legs
// and arms, m3dFrogKit). Each kit file is one ASCII line and loads as one skinned hide on its rig; every wired portrait is its old
// figure's length within 10%; the head forward of the body and level; belly and feet on the ground; the jaws open on the wind-up (a
// crocodile's snap shut on the bite, a frog's gape wide for its tongue); the hide holds together through walk, wind-up and strike; dead (three seeds) it lies the same way on
// the floor; its colours close to the picture's by region; a frog built before its kit is the old figure, swapped in place when it
// comes; the hydra, the wyverns and the octopus stay on the old figure; and the earlier kits are unchanged
const fs = require('fs'), path = require('path'), cp = require('child_process');
module.exports = async page=>{ const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const ROOT = path.resolve(__dirname, '../..'), KITS = { croc:'croc', frog:'frog', toad:'frog' };
  for (const k in KITS){ const f = path.join(ROOT, 'models', k + '.js'); if (!fs.existsSync(f)) throw new Error('models/' + k + '.js is there'); const t = fs.readFileSync(f, 'latin1');
    if (!t.startsWith("mobkLoaded('" + k + "','") || /[^\x00-\x7f]/.test(t) || t.includes('\r') || t.trim().includes('\n')) throw new Error(k + '.js: one ASCII line, mobkLoaded'); }
  { /* the earlier kits unchanged */ const changed = []; let head = '';
    try{ head = cp.execSync('git ls-tree --name-only HEAD models/', { cwd:ROOT, encoding:'utf8' }); }catch(e){ head = ''; }
    for (const p of head.split('\n').map(s=>s.trim()).filter(s=>/^models\/\w+\.js$/.test(s))){ const was = cp.execSync('git show HEAD:' + p, { cwd:ROOT, maxBuffer:1 << 26 }), now = fs.readFileSync(path.join(ROOT, p)); if (!was.equals(now)) changed.push(p); }
    if (changed.length) throw new Error('the earlier kits are as they were: ' + changed); }

  /* a giant frog built before its kit has come: the old figure, waiting for it */
  const a = await page.evaluate(()=>{ const out = { st0:MOBK_ST.frog || null };
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); G.player.wildWarned = 1; saveCurrentGame = ()=>{};
    const m = { nm:'giant frog', x:0, y:0, alive:1, hp:5, maxHp:5 }, pt = m3dPortrait(m), e = m3dInstance(m, pt); e.pt = pt; M3D.inst.set(m, e);
    const sc = (typeof O3!=='undefined' && O3.scene) || (typeof FPD!=='undefined' && FPD.scene); if (sc) sc.add(e.holder);
    let skin = 0, meshes = 0; e.holder.traverse(q=>{ if (q.isMesh) meshes++; if (q.isSkinnedMesh && q.userData.part==='mobk') skin++; });
    window.__w = { m, e, holder:e.holder, root0:e.root, H:e.H };
    Object.assign(out, { names:mobkNames(pt), skin, meshes, wait:MOBK_WAIT.has(e), st:MOBK_ST.frog, old:!e.rig.mobkFrog && !!e.rig.frog && !!e.rig.sac && e.rig.legs.length===2 });
    return out; });
  console.log(JSON.stringify(a));
  if (a.st0) throw new Error('the frog kit is not asked for before a frog is built: ' + a.st0);
  if (a.names.join()!=='frog' || a.skin || !a.old || !(a.meshes >= 1) || !a.wait || a.st!=='load') throw new Error('a frog before its kit is the old figure, waiting: ' + JSON.stringify(a));

  const b = await page.evaluate(async (KITS)=>{ const T = THREE, out = { pts:[], col:{}, old:{} };
    out.ready = await mobkReady(Object.keys(KITS));
    { const w = window.__w, e = M3D.inst.get(w.m); let skin = 0; w.e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') skin++; });
      out.swap = { same:e===w.e && w.e.holder===w.holder, newRoot:w.e.root!==w.root0 && !w.root0.parent, skin, kit:w.e.rig.mobkFrog, H:w.e.H===w.H, wait:MOBK_WAIT.has(w.e), swapped:w.e.mkSwapped }; }
    for (let i=-4;i<=4;i++) for (let j=-4;j<=4;j++) if (G.map[5+i] && G.map[5+i][5+j]!==undefined) G.map[5+i][5+j] = T_FLOOR;
    const keepDt = FP.dt; FP.dt = 1/30;
    const verts = sk=>{ const P = sk.geometry.attributes.position, n = P.count, Q = new Float32Array(n*3), v = new T.Vector3(); sk.skeleton.update(); for (let k=0;k<n;k++){ sk.getVertexPosition(k, v); v.applyMatrix4(sk.matrixWorld); Q[k*3] = v.x; Q[k*3+1] = v.y; Q[k*3+2] = v.z; } return Q; };
    const stretch = (sk, Q, top)=>{ const g = sk.geometry, P = g.attributes.position, I = g.index.array, s = sk.matrixWorld.getMaxScaleOnAxis(); let bad = 0, nan = 0;
      for (let k=0;k<Q.length;k++) if (!isFinite(Q[k])) nan++;
      for (let t=0;t<I.length;t+=3){ let worst = 0; for (const [p, c] of [[I[t], I[t+1]], [I[t+1], I[t+2]], [I[t], I[t+2]]]){ const r0 = s*Math.hypot(P.getX(p)-P.getX(c), P.getY(p)-P.getY(c), P.getZ(p)-P.getZ(c)), r1 = Math.hypot(Q[p*3]-Q[c*3], Q[p*3+1]-Q[c*3+1], Q[p*3+2]-Q[c*3+2]); if (r1 > 0.02*top) worst = Math.max(worst, r1/Math.max(1e-6, r0)); } if (worst > 2.5) bad++; }
      return { bad:bad + (nan ? 1e6 : 0), tris:I.length/3 }; };
    const pose = (e, t, mv, wind, strike, ph)=>{ e.fol = 0; e.mvS = mv; e.wph = ph; e.lift = 0; if (e.anim) e.anim(e.rig, t, mv, wind, strike, 0, e); else if (e.beast) m3dPoseBeast(e.rig, t, mv, wind, strike, 0, e); else m3dPoseHumanoid(e.rig, t, mv, wind, strike, 0, e); e.holder.updateMatrixWorld(true); };
    const meshBox = o=>{ const bx = new T.Box3(); o.updateMatrixWorld(true); o.traverse(q=>{ if (q.isMesh && !q.isSprite && q.visible) bx.expandByObject(q, true); }); return bx; };
    const sr = v=>{ v = Math.max(0, v/1.12); return v <= 0.0031308 ? v*12.92 : 1.055*Math.pow(v, 1/2.4) - 0.055; };
    for (const k in KITS){ const R = MOBK_RIGS[k]; if (!R || !R.cref) continue;   /* the colours by region against the picture's own, grouped by the bone that leads each point */
      const S0 = MOBK_PARTS[k].skin, B = S0.bones, g = KITS[k]==='croc' ? mobkDragonGeo(k, {}) : mobkBeastGeo(k, {}), C = g.attributes.color.array, J = g.attributes.skinIndex, S = {};
      const grp = nm=>KITS[k]==='frog' ? (nm==='jaw' || nm==='sac' ? 'head' : nm==='body' ? 'torso' : 'legs') : (nm==='head' || nm==='jaw' ? 'head' : /^neck/.test(nm) ? 'neck' : /^tail/.test(nm) ? 'tail' : /\./.test(nm) ? 'legs' : 'torso');
      for (let i=0;i<J.count;i++){ const gn = grp(B[J.getX(i)]), s_ = S[gn] || (S[gn] = [0, 0, 0, 0]); for (let q=0;q<3;q++) s_[q] += sr(C[i*3+q]); s_[3]++; }
      out.col[k] = {}; for (const gn in S){ const ref = R.cref[gn]; if (ref) out.col[k][gn] = +Math.max(...[0, 1, 2].map(q=>Math.abs(S[gn][q]/S[gn][3] - ref[q]))).toFixed(3); } }
    for (const nm of []){   /* (RS-977 wired the wyvern: t_rs977; the hydra of the tides went onto the hydra kit in RS-971: t_rs971; the giant octopus and the kraken onto the octopus kits in batch 16: t_rs973) */ const p = MONSTER_PORTRAITS[nm]; out.old[nm] = !!p && !(p.o && p.o.mobk); }
    const wired = Object.keys(MONSTER_PORTRAITS).filter(k=>{ const p = MONSTER_PORTRAITS[k]; return p && p.o && KITS[p.o.mobk]; });
    for (const nm of wired){ const pt = MONSTER_PORTRAITS[nm], kit = pt.o.mobk, kind = KITS[kit], r = { nm, kit, kind };
      try{ const o2 = JSON.parse(JSON.stringify(pt.o, (kk, v)=>kk==='mobk' ? undefined : v)), eo = m3dInstance({ nm }, Object.assign({}, pt, { o:o2 }));
        pose(eo, 1.3, 0, 0, 0, 0); if (eo.rig.tongue) eo.rig.tongue.visible = eo.rig.tip.visible = false; const bo = meshBox(eo.holder); r.old = bo.max.z - bo.min.z; r.oldH = bo.max.y;
        const m = { nm, x:5, y:5, hp:10, maxHp:10, alive:true }, e = m3dInstance(m, pt); e.holder.position.set(5.5, 0, 5.5); let sk = null, nsk = 0; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk'){ nsk++; sk = sk || q; } });
        r.skin = nsk; r.bones = sk ? sk.skeleton.bones.length : 0; r.rigKit = e.rig.mobkFrog || e.rig.mobkBeast;
        if (sk){ const B = MOBK_PARTS[kit].skin.bones, bi = nm=>B.indexOf(nm), si = sk.geometry.attributes.skinIndex, sw = sk.geometry.attributes.skinWeight;
          pose(e, 1.3, 0, 0, 0, 0); let Q = verts(sk); let top = -1e9, lo = 1e9, z0 = 1e9, z1 = -1e9; for (let i=0;i<Q.length;i+=3){ top = Math.max(top, Q[i+1]); lo = Math.min(lo, Q[i+1]); z0 = Math.min(z0, Q[i+2]); z1 = Math.max(z1, Q[i+2]); }
          r.now = z1 - z0; r.nowH = top; r.low = +(lo/top).toFixed(3); const H = top, L = z1 - z0, hz0 = e.holder.position.z;
          /* the head forward of the body's middle and level: the head's (a frog's jaw's) points ahead of the body's, not below its middle */ { const hb = kind==='frog' ? bi('jaw') : bi('head'); let hz = 0, hy = 0, n = 0, bz = 0, by = 0, nb = 0;
            for (let i=0;i<si.count;i++){ const b0 = si.getX(i); if (b0===hb && sw.getX(i) > 0.5){ hz += Q[i*3+2]; hy += Q[i*3+1]; n++; } else if (b0===bi('body')){ bz += Q[i*3+2]; by += Q[i*3+1]; nb++; } }
            r.headF = n && nb ? +((hz/n - bz/nb)/L).toFixed(3) : null; r.headUp = n && nb ? +((hy/n - by/nb)/H).toFixed(3) : null; }
          /* the jaws open on the bite: the jaw's points drop against the head's (the snout stays where it was) */ { const jb = bi('jaw'), ub = kind==='frog' ? bi('body') : bi('head'), at = (Q2, b)=>{ let y = 0, z = 0, n = 0; for (let i=0;i<si.count;i++) if (si.getX(i)===b && sw.getX(i) > 0.9 && Q2[i*3+2] - hz0 > (kind==='frog' ? 0.3*L : 0.3*L)){ y += Q2[i*3+1]; z += Q2[i*3+2]; n++; } return n ? [y/n, z/n, n] : [0, 0, 0]; };
            const j0 = at(Q, jb), u0 = at(Q, ub); pose(e, 1.3, 0, 0, 1, 0); const Qs = verts(sk); pose(e, 1.3, 0, 1, 0, 0); const Qw = verts(sk); const js = at(Qs, jb), us = at(Qs, ub), jw = at(Qw, jb), uw = at(Qw, ub);
            r.jaw = { n:j0[2], gap0:+((u0[0] - j0[0])/H).toFixed(3), gapS:+((us[0] - js[0])/H).toFixed(3), gapW:+((uw[0] - jw[0])/H).toFixed(3) }; }
          r.st = {}; for (const [pn, t, mv, w, s, ph] of [['stand', 1.3, 0, 0, 0, 0], ['walk', 1.3, 0.6, 0, 0, 0.7], ['walk2', 1.55, 0.6, 0, 0, 2.3], ['windup', 1.3, 0, 1, 0, 0], ['strike', 1.3, 0, 0, 1, 0]]){ pose(e, t, mv, w, s, ph); const S = stretch(sk, verts(sk), H); r.st[pn] = S.bad; r.tris = S.tris; }
          const rnd0 = Math.random; r.seeds = [];
          for (let sd_=0;sd_<3;sd_++){ let sd = 777 + sd_*7919; Math.random = ()=>{ sd = (sd*16807) % 2147483647; return (sd - 1)/2147483646; };
            const m2 = { nm, x:5, y:5, hp:10, maxHp:10, alive:true }, e2 = m3dInstance(m2, pt); e2.holder.position.set(5.5, 0, 5.5); e2.holder.rotation.y = sd_*2.1; (FPD.scene || new T.Group()).add(e2.holder); M3D.inst.set(m2, e2); pose(e2, 1.3, 0, 0, 0, 0); let sk2 = null; e2.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk' && !sk2) sk2 = q; });
            m3dKill(m2, { dmg:[30, 12, 60][sd_], maxHp:10, kind:['melee', 'ranged', 'magic'][sd_], crit:sd_!==1 }); for (let i=0;i<240;i++) m3dSweep(); e2.holder.updateMatrixWorld(true);
            const Q2 = verts(sk2), hy = e2.holder.getWorldPosition(new T.Vector3()).y; let lo2 = 1e9, hi2 = -1e9; for (let i=1;i<Q2.length;i+=3){ lo2 = Math.min(lo2, Q2[i]); hi2 = Math.max(hi2, Q2[i]); }
            r.seeds.push({ kind:e2.dkind, low:+((lo2 - hy)/H).toFixed(3), hgt:+((hi2 - lo2)/H).toFixed(3), bad:stretch(sk2, Q2, H).bad });
            if (e2.holder.parent) e2.holder.parent.remove(e2.holder); M3D.inst.delete(m2); M3D.live.delete(e2); }
          Math.random = rnd0; } }
      catch(err){ r.err = String(err && err.stack || err).slice(0, 300); }
      out.pts.push(r); }
    FP.dt = keepDt; return out; }, KITS);
  console.log(JSON.stringify(b.swap)); console.log(JSON.stringify(b.col)); console.log(JSON.stringify(b.old));
  for (const r of b.pts) console.log(JSON.stringify(r));
  for (const k in KITS) if (b.ready[k]!=='ok') throw new Error('the ' + k + ' kit loads: ' + b.ready[k]);
  for (const k in b.col) for (const [gn, d] of Object.entries(b.col[k])) if (!(d <= 0.1)) throw new Error('the ' + k + ' ' + gn + ' measures close to its picture (within 0.1 a channel): ' + JSON.stringify(b.col[k]));
  const s = b.swap; if (!s.same || !s.newRoot || s.skin!==1 || s.kit!=='frog' || !s.H || s.wait || s.swapped!==1) throw new Error('the live frog was rebuilt in place as the kit: ' + JSON.stringify(s));
  for (const nm in b.old) if (!b.old[nm]) throw new Error(nm + ' stays on the old figure');
  for (const nm of ['giant crocodile', 'sacred crocodile', 'ammit', 'giant frog', 'giant toad']) if (!b.pts.some(r=>r.nm===nm)) throw new Error(nm + ' wears its kit');
  const BONES = { frog:7 };
  for (const r of b.pts){ const tag = r.nm + ' [' + r.kit + '] ';
    if (r.err) throw new Error(tag + 'builds: ' + r.err);
    if (r.skin!==1 || (BONES[r.kind] && r.bones!==BONES[r.kind]) || r.rigKit!==r.kit) throw new Error(tag + 'is one skinned hide on its rig: ' + JSON.stringify(r));
    if (!(Math.abs(r.now/r.old - 1) <= 0.1)) throw new Error(tag + 'is its old length within 10%: ' + r.now + ' / ' + r.old);
    if (!(r.low > -0.03 && r.low < 0.04)) throw new Error(tag + 'stands on the ground: ' + r.low);
    if (!(r.headF > 0.15) || !(r.headUp > -0.1)) throw new Error(tag + 'holds its head forward and level: ' + r.headF + ' ' + r.headUp);
    const J = r.jaw; if (!(J.n > 20) || !(J.gapW > J.gap0 + (r.kind==='croc' ? 0.1 : 0.01)) || !(r.kind==='croc' ? J.gapS < J.gap0 + 0.01 : J.gapS > J.gap0 + 0.02)) throw new Error(tag + (r.kind==='croc' ? 'gapes on the wind-up and snaps shut on the bite: ' : 'opens its jaws on the wind-up and wide on the strike (the tongue): ') + JSON.stringify(J));
    const lim = r.tris*0.03; for (const [pn, n] of Object.entries(r.st)) if (!(n <= lim)) throw new Error(tag + 'holds together in the ' + pn + ': ' + n + ' stretched of ' + r.tris);
    const h0 = r.seeds[0].hgt; for (const q of r.seeds) if (!(q.low > -0.03 && q.low < 0.03) || !(Math.abs(q.hgt - h0) < 0.06) || !(q.bad <= r.tris*0.04) || !(q.hgt < 1.3) /* RS-975: dead frogs and toads lie on a flank, taller than they sit */) throw new Error(tag + 'lies dead on the floor the same way over three seeds: ' + JSON.stringify(r.seeds)); }
  if (errs.length) throw new Error('no page errors: ' + errs.join(' | '));
};
