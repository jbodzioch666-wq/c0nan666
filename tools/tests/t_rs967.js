// RS-967: batch 10 of the image-to-3D monsters - the owlbear (an owl's head on a bear, the beast kit), the giant mole (a star-nosed
// mole, long and low: built low and sized by its old figure's length, o.kitLow), the treant (a two-legged kit like
// the people's: the elder treant and the verdant horror its kin by dye) and the hawk (a bird kit by tools/mob3d/brig.py: ten bones on
// the old bird figure's joints, the picture as its feather texture, m3dBirdKit). Each kit file is one ASCII line and loads as one skinned
// hide on its rig; every wired portrait stands (or flies) at its old figure's size within 10% - a beast and a treant by height (the mole by
// length), a bird by its span; paws and roots on the ground; the head forward along the body; the hide holds together through walk, wind-up, strike and
// flight, and dead (three seeds, the same pose, on the floor); colours close to the picture's by region; a bird's wings beat (the tips
// sweep up and down) and it lies with them out on the ground; a hawk built before its kit is the old figure, swapped in place when it
// comes; the giant owl and the giant vulture stay on the old figure (their kits were not good enough); and the earlier kits are unchanged
const fs = require('fs'), path = require('path'), cp = require('child_process');
module.exports = async page=>{ const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const ROOT = path.resolve(__dirname, '../..'), KITS = { owlbear:'beast', mole:'beast', treant:'hum', hawk:'bird' };
  for (const k in KITS){ const f = path.join(ROOT, 'models', k + '.js'); if (!fs.existsSync(f)) throw new Error('models/' + k + '.js is there'); const t = fs.readFileSync(f, 'latin1');
    if (!t.startsWith("mobkLoaded('" + k + "','") || /[^\x00-\x7f]/.test(t) || t.includes('\r') || t.trim().includes('\n')) throw new Error(k + '.js: one ASCII line, mobkLoaded'); }
  { /* the earlier kits unchanged */ const changed = []; let head = '';
    try{ head = cp.execSync('git ls-tree --name-only HEAD models/', { cwd:ROOT, encoding:'utf8' }); }catch(e){ head = ''; }
    for (const p of head.split('\n').map(s=>s.trim()).filter(s=>/^models\/\w+\.js$/.test(s))){ const was = cp.execSync('git show HEAD:' + p, { cwd:ROOT, maxBuffer:1 << 26 }), now = fs.readFileSync(path.join(ROOT, p)); if (!was.equals(now)) changed.push(p); }
    if (changed.length) throw new Error('the earlier kits are as they were: ' + changed); }

  /* a hawk built before its kit has come: the old figure, waiting for it */
  const a = await page.evaluate(()=>{ const out = { st0:MOBK_ST.hawk || null };
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); G.player.wildWarned = 1; saveCurrentGame = ()=>{};
    const m = { nm:'hawk', x:0, y:0, alive:1, hp:5, maxHp:5 }, pt = m3dPortrait(m), e = m3dInstance(m, pt); e.pt = pt; M3D.inst.set(m, e);
    const sc = (typeof O3!=='undefined' && O3.scene) || (typeof FPD!=='undefined' && FPD.scene); if (sc) sc.add(e.holder);
    let skin = 0, meshes = 0; e.holder.traverse(q=>{ if (q.isMesh) meshes++; if (q.isSkinnedMesh && q.userData.part==='mobk') skin++; });
    window.__w = { m, e, holder:e.holder, root0:e.root, H:e.H };
    Object.assign(out, { names:mobkNames(pt), skin, meshes, wait:MOBK_WAIT.has(e), st:MOBK_ST.hawk, old:!e.rig.mobkBird && e.rig.wings && e.rig.wings.length===2 && e.rig.wings[0].feathers.length > 0 });
    return out; });
  console.log(JSON.stringify(a));
  if (a.st0) throw new Error('the hawk kit is not asked for before a hawk is built: ' + a.st0);
  if (a.names.join()!=='hawk' || a.skin || !a.old || !(a.meshes >= 1) || !a.wait || a.st!=='load') throw new Error('a hawk before its kit is the old figure, waiting: ' + JSON.stringify(a));

  const b = await page.evaluate(async (KITS)=>{ const T = THREE, out = { kits:{}, pts:[], col:{}, old:{}, hue:{} };
    out.ready = await mobkReady(Object.keys(KITS));
    { const w = window.__w, e = M3D.inst.get(w.m); let skin = 0; w.e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') skin++; });
      out.swap = { same:e===w.e && w.e.holder===w.holder, newRoot:w.e.root!==w.root0 && !w.root0.parent, skin, kit:w.e.rig.mobkBird, H:w.e.H===w.H, wait:MOBK_WAIT.has(w.e), swapped:w.e.mkSwapped }; }
    for (let i=-4;i<=4;i++) for (let j=-4;j<=4;j++) if (G.map[5+i] && G.map[5+i][5+j]!==undefined) G.map[5+i][5+j] = T_FLOOR;
    const keepDt = FP.dt; FP.dt = 1/30;
    const verts = sk=>{ const P = sk.geometry.attributes.position, n = P.count, Q = new Float32Array(n*3), v = new T.Vector3(); sk.skeleton.update(); for (let k=0;k<n;k++){ sk.getVertexPosition(k, v); v.applyMatrix4(sk.matrixWorld); Q[k*3] = v.x; Q[k*3+1] = v.y; Q[k*3+2] = v.z; } return Q; };
    const stretch = (sk, Q, top)=>{ const g = sk.geometry, P = g.attributes.position, I = g.index.array, s = sk.matrixWorld.getMaxScaleOnAxis(); let bad = 0, nan = 0;
      for (let k=0;k<Q.length;k++) if (!isFinite(Q[k])) nan++;
      for (let t=0;t<I.length;t+=3){ let worst = 0; for (const [p, c] of [[I[t], I[t+1]], [I[t+1], I[t+2]], [I[t], I[t+2]]]){ const r0 = s*Math.hypot(P.getX(p)-P.getX(c), P.getY(p)-P.getY(c), P.getZ(p)-P.getZ(c)), r1 = Math.hypot(Q[p*3]-Q[c*3], Q[p*3+1]-Q[c*3+1], Q[p*3+2]-Q[c*3+2]); if (r1 > 0.02*top) worst = Math.max(worst, r1/Math.max(1e-6, r0)); } if (worst > 2.5) bad++; }
      return { bad:bad + (nan ? 1e6 : 0), tris:I.length/3 }; };
    const pose = (e, t, mv, wind, strike, ph, lift)=>{ e.fol = 0; e.mvS = mv; e.wph = ph; e.lift = lift || 0; if (e.anim) e.anim(e.rig, t, mv, wind, strike, 0, e); else if (e.beast) m3dPoseBeast(e.rig, t, mv, wind, strike, 0, e); else m3dPoseHumanoid(e.rig, t, mv, wind, strike, 0, e); e.holder.updateMatrixWorld(true); };
    const meshBox = (o, skipSprite)=>{ const bx = new T.Box3(); o.updateMatrixWorld(true); o.traverse(q=>{ if (q.isMesh && !(skipSprite && q.isSprite)) bx.expandByObject(q, true); }); return bx; };
    const sr = v=>{ v = Math.max(0, v/1.12); return v <= 0.0031308 ? v*12.92 : 1.055*Math.pow(v, 1/2.4) - 0.055; };
    for (const k in KITS){ const R = MOBK_RIGS[k]; out.kits[k] = { beast:!!(R && R.beast), bird:!!(R && R.bird), cref:!!(R && R.cref) };
      if (KITS[k]==='beast'){ /* (the owlbear keeps Pixal3D's own paint: no purple or green) */ const g = mobkBeastGeo(k, {}), C = g.attributes.color.array; let n = 0, bad = 0; for (let i=0;i<C.length;i+=3){ const c = [sr(C[i]), sr(C[i+1]), sr(C[i+2])], mx = Math.max(...c), mn = Math.min(...c), sat = (mx - mn)/Math.max(1e-4, mx); if (sat > 0.18 && mx > 0.08){ let h = mx===c[0] ? 60*(((c[1] - c[2])/(mx - mn)) % 6) : mx===c[1] ? 60*((c[2] - c[0])/(mx - mn) + 2) : 60*((c[0] - c[1])/(mx - mn) + 4); if (h < 0) h += 360; if ((h > 255 && h < 335) || (h > 75 && h < 165)) bad++; } n++; } (out.hue || (out.hue = {}))[k] = +(bad/n).toFixed(4); }
      if (KITS[k]!=='hum' && R && R.cref){ /* the colours by region against the picture's own: the kit's colours as stored, grouped by the bone that leads each point */
        const g = KITS[k]==='bird' ? mobkBirdGeo(k, {}) : mobkBeastGeo(k, {}), C = g.attributes.color.array, J = g.attributes.skinIndex;
        const grp = KITS[k]==='bird' ? (b=>b===2 ? 'head' : b===1 ? 'neck' : b===3 ? 'tail' : b >= 4 && b < 8 ? 'wing' : 'torso') : (b=>b===3 ? 'head' : b===2 ? 'neck' : b < 2 ? 'torso' : b < 20 ? 'legs' : 'tail'), S = {};
        for (let i=0;i<J.count;i++){ const gn = grp(J.getX(i)), s_ = S[gn] || (S[gn] = [0, 0, 0, 0]); for (let q=0;q<3;q++) s_[q] += sr(C[i*3+q]); s_[3]++; }
        out.col[k] = {}; for (const gn in S){ const ref = R.cref[gn]; if (ref) out.col[k][gn] = +Math.max(...[0, 1, 2].map(q=>Math.abs(S[gn][q]/S[gn][3] - ref[q]))).toFixed(3); } } }
    for (const nm of ['giant owl', 'giant vulture']){ const p = MONSTER_PORTRAITS[nm]; out.old[nm] = !!(p && p.paint===mpBird && !(p.o && p.o.mobk)); }
    const wired = Object.keys(MONSTER_PORTRAITS).filter(k=>{ const p = MONSTER_PORTRAITS[k]; return p && p.o && KITS[p.o.mobk]; });
    for (const nm of wired){ const pt = MONSTER_PORTRAITS[nm], kit = pt.o.mobk, kind = KITS[kit], r = { nm, kit, kind };
      try{ const o2 = JSON.parse(JSON.stringify(pt.o, (kk, v)=>kk==='mobk' || kk==='hum' ? undefined : v)), eo = m3dInstance({ nm }, Object.assign({}, pt, { o:o2 }));
        pose(eo, 1.3, 0, 0, 0, 0, 0); const bo = meshBox(eo.holder, true); r.long = !!pt.o.kitLow; r.old = kind==='bird' ? bo.max.x - bo.min.x : r.long ? bo.max.z - bo.min.z : bo.max.y;
        const m = { nm, x:5, y:5, hp:10, maxHp:10, alive:true }, e = m3dInstance(m, pt); e.holder.position.set(5.5, 0, 5.5); let sk = null, nsk = 0; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk'){ nsk++; sk = sk || q; } });
        r.skin = nsk; r.bones = sk ? sk.skeleton.bones.length : 0; r.rigKit = e.rig.mobkBird || e.rig.mobkBeast || e.rig.mobk;
        if (sk){ pose(e, 1.3, 0, 0, 0, 0, 0); let Q = verts(sk); let top = -1e9, lo = 1e9, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i=0;i<Q.length;i+=3){ top = Math.max(top, Q[i+1]); lo = Math.min(lo, Q[i+1]); x0 = Math.min(x0, Q[i]); x1 = Math.max(x1, Q[i]); z0 = Math.min(z0, Q[i+2]); z1 = Math.max(z1, Q[i+2]); }
          r.now = kind==='bird' ? x1 - x0 : r.long ? z1 - z0 : top; r.low = +(lo/top).toFixed(3); const H = top;
          /* the head forward: the head bone's points ahead of the body's (+z, the way it faces), and level - not below the body's middle */ { const si = sk.geometry.attributes.skinIndex, hb = kind==='bird' ? 2 : kind==='beast' ? 3 : sk.skeleton.bones.indexOf(e.rig.head.children.find(c=>c.isBone)); let hz = 0, hy = 0, n = 0, bz = 0, by = 0, nb = 0;
            for (let i=0;i<si.count;i++){ const b0 = si.getX(i); if (b0===hb){ hz += Q[i*3+2]; hy += Q[i*3+1]; n++; } else if (b0===0){ bz += Q[i*3+2]; by += Q[i*3+1]; nb++; } }
            r.headF = n && nb ? +((hz/n - bz/nb)/H).toFixed(3) : null; r.headUp = n && nb ? +((hy/n - by/nb)/H).toFixed(3) : null; }
          if (kit==='owlbear'){ /* (the owl's face: a pale disc on the head, the head lighter than the bear's body, and two eyes - an orange iris, a black pupil - level, on the face, ahead of the head's middle) */
            pose(e, 1.3, 0, 0, 0, 0, 0); const g = sk.geometry, C = g.attributes.color, J = g.attributes.skinIndex, W = g.attributes.skinWeight; let hn = 0, disc = 0, hl = 0, bl = 0, bn = 0;
            for (let i=0;i<C.count;i++){ const c = [C.getX(i), C.getY(i), C.getZ(i)], mn = Math.min(...c), mx = Math.max(...c), l = 0.3*c[0] + 0.59*c[1] + 0.11*c[2]; if (J.getX(i)===3 && W.getX(i) > 0.5){ hn++; hl += l; if (mn > 0.45 && mx - mn < 0.28*mx) disc++; } else if (J.getX(i) < 2){ bn++; bl += l; } }
            r.face = { disc:+(disc/Math.max(1, hn)).toFixed(4), headVsBody:+((hl/Math.max(1, hn))/(bl/Math.max(1, bn))).toFixed(2) };
            const E = e.rig.kitEyes || [], hp = new T.Vector3(); let hz = 0, n_ = 0; { const si = g.attributes.skinIndex; for (let i=0;i<si.count;i+=3) if (si.getX(i)===3){ hz += Q[i*3+2]; n_++; } } hz /= Math.max(1, n_);
            r.face.eyes = E.map(b=>{ b.getWorldPosition(hp); const m = b.material, im = m.map && m.map.image, cx = im && im.getContext('2d'), px = q=>cx ? Array.from(cx.getImageData(q, 64, 1, 1).data.slice(0, 3)) : null; return { y:+(hp.y/H).toFixed(3), z:+((hp.z - hz)/H).toFixed(3), pupil:px(64), iris:px(64 + 30) }; }); }
          if (r.long){ /* (the mole lies level: its spine from the hips to the shoulders at rest on flat ground) */ pose(e, 1.3, 0, 0, 0, 0, 0); const B = sk.skeleton.bones, w0 = B[0].getWorldPosition(new T.Vector3()), w1 = B[1].getWorldPosition(new T.Vector3()), d = w1.sub(w0); r.spine = +(Math.atan2(d.y, Math.hypot(d.x, d.z))*180/Math.PI).toFixed(1); }
          r.st = {}; for (const [pn, t, mv, w, s, ph, lf] of [['stand', 1.3, 0, 0, 0, 0, 0], ['walk', 1.3, 0.6, 0, 0, 0.7, 0], ['walk2', 1.55, 0.6, 0, 0, 2.3, 0], ['windup', 1.3, 0, 1, 0, 0, 0], ['strike', 1.3, 0, 0, 1, 0, 0], ['fly', 1.42, 0.5, 0, 0, 0, 1]]){ pose(e, t, mv, w, s, ph, lf); const S = stretch(sk, verts(sk), H); r.st[pn] = S.bad; r.tris = S.tris; }
          if (kind==='bird'){ /* the beat: the wing tips' height over a stroke */ const si = sk.geometry.attributes.skinIndex; let ymin = 1e9, ymax = -1e9; for (let f=0;f<8;f++){ pose(e, 1.3 + f*Math.PI/28, 0.6, 0, 0, 0, 1); const Q2 = verts(sk); let tip = -1e9, tipY = 0; for (let i=0;i<si.count;i++){ const b0 = si.getX(i); if (b0===5 && Math.abs(Q2[i*3] - e.holder.position.x) > tip){ tip = Math.abs(Q2[i*3] - e.holder.position.x); tipY = Q2[i*3+1]; } } ymin = Math.min(ymin, tipY); ymax = Math.max(ymax, tipY); } r.beat = +((ymax - ymin)/r.now).toFixed(3); }
          const rnd0 = Math.random; r.seeds = [];
          for (let si=0;si<3;si++){ let sd = 777 + si*7919; Math.random = ()=>{ sd = (sd*16807) % 2147483647; return (sd - 1)/2147483646; };
            const m2 = { nm, x:5, y:5, hp:10, maxHp:10, alive:true }, e2 = m3dInstance(m2, pt); e2.holder.position.set(5.5, 0, 5.5); e2.holder.rotation.y = si*2.1; (FPD.scene || new T.Group()).add(e2.holder); M3D.inst.set(m2, e2); pose(e2, 1.3, 0, 0, 0, 0, 0); let sk2 = null; e2.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk' && !sk2) sk2 = q; });
            m3dKill(m2, { dmg:[30, 12, 60][si], maxHp:10, kind:['melee', 'ranged', 'magic'][si], crit:si!==1 }); for (let i=0;i<240;i++) m3dSweep(); e2.holder.updateMatrixWorld(true);
            const Q2 = verts(sk2), hy = e2.holder.getWorldPosition(new T.Vector3()).y; let lo2 = 1e9, hi2 = -1e9; for (let i=1;i<Q2.length;i+=3){ lo2 = Math.min(lo2, Q2[i]); hi2 = Math.max(hi2, Q2[i]); }
            r.seeds.push({ kind:e2.dkind, low:+((lo2 - hy)/H).toFixed(3), hgt:+((hi2 - lo2)/H).toFixed(3), bad:stretch(sk2, Q2, H).bad });
            if (e2.holder.parent) e2.holder.parent.remove(e2.holder); M3D.inst.delete(m2); M3D.live.delete(e2); }
          Math.random = rnd0; } }
      catch(err){ r.err = String(err && err.stack || err).slice(0, 300); }
      out.pts.push(r); }
    FP.dt = keepDt; return out; }, KITS);
  console.log(JSON.stringify(b.swap)); console.log(JSON.stringify(b.kits)); console.log(JSON.stringify(b.col), JSON.stringify(b.hue)); console.log(JSON.stringify(b.old));
  for (const r of b.pts) console.log(JSON.stringify(r));
  for (const k in KITS) if (b.ready[k]!=='ok') throw new Error('the ' + k + ' kit loads: ' + b.ready[k]);
  if (!b.kits.owlbear.beast || !b.kits.mole.beast || !b.kits.hawk.bird) throw new Error('the owlbear is a beast rig, the hawk a bird rig: ' + JSON.stringify(b.kits));
  for (const k in b.hue) if (b.hue[k] > 0.01) throw new Error('no purple or green on the ' + k + ' (its own paint): ' + b.hue[k]);
  for (const k in b.col) for (const [gn, d] of Object.entries(b.col[k])) if (!(d <= 0.08)) throw new Error('the ' + k + ' ' + gn + ' measures close to its picture (within 0.08 a channel): ' + JSON.stringify(b.col[k]));
  const s = b.swap; if (!s.same || !s.newRoot || s.skin!==1 || s.kit!=='hawk' || !s.H || s.wait || s.swapped!==1) throw new Error('the live hawk was rebuilt in place as the kit: ' + JSON.stringify(s));
  if (!b.old['giant owl'] || !b.old['giant vulture']) throw new Error('the giant owl and the giant vulture stay on the old figure: ' + JSON.stringify(b.old));   /* (RS-977 re-rigged both, t_rs977, and left them off) */
  for (const nm of ['owlbear', 'giant mole', 'treant', 'elder treant', 'the verdant horror', 'hawk']) if (!b.pts.some(r=>r.nm===nm)) throw new Error(nm + ' wears its kit');
  const BONES = { beast:24, bird:10 };
  for (const r of b.pts){ const tag = r.nm + ' [' + r.kit + '] ';
    if (r.err) throw new Error(tag + 'builds: ' + r.err);
    if (r.skin!==1 || (BONES[r.kind] && r.bones!==BONES[r.kind]) || r.rigKit!==r.kit) throw new Error(tag + 'is one skinned hide on its rig: ' + JSON.stringify(r));
    if (!(Math.abs(r.now/r.old - 1) <= 0.1)) throw new Error(tag + 'is its old size within 10% (' + (r.kind==='bird' ? 'span' : 'height') + '): ' + r.now + ' / ' + r.old);
    if (r.kind!=='bird' && !(r.low > -0.03 && r.low < 0.04)) throw new Error(tag + 'stands on the ground: ' + r.low);
    if ((r.kind!=='hum' && !(r.headF > 0)) || !(r.headUp > (r.long ? -0.35 : -0.05)))   /* (a mole carries its snout low) */ throw new Error(tag + 'holds its head forward and up: ' + r.headF + ' ' + r.headUp);
    const lim = r.tris*0.02; for (const [pn, n] of Object.entries(r.st)) if (!(n <= lim)) throw new Error(tag + 'holds together in the ' + pn + ': ' + n + ' stretched of ' + r.tris);
    if (r.face){ const F = r.face, E = F.eyes; if (!(F.disc > 0.005) || !(F.headVsBody > 1.5)) throw new Error(tag + 'has a pale facial disc on a head lighter than its body: ' + JSON.stringify(F));
      if (E.length!==2 || !(Math.abs(E[0].y - E[1].y) < 0.03) || !E.every(q=>q.z > 0 && q.y > 0.6) || !E.every(q=>q.pupil && Math.max(...q.pupil) < 40 && q.iris && q.iris[0] > 180 && q.iris[0] > 1.5*q.iris[1] && q.iris[2] < 80)) throw new Error(tag + 'has two eyes, level, on its face, orange with black pupils: ' + JSON.stringify(E)); }
    if (r.long && !(Math.abs(r.spine) < 3)) throw new Error(tag + 'lies level, its spine within 3 degrees at rest on flat ground: ' + r.spine);
    if (r.kind==='bird' && !(r.beat > 0.12)) throw new Error(tag + 'beats its wings: the tips sweep ' + r.beat + ' of its span');
    const h0 = r.seeds[0].hgt; for (const q of r.seeds) if (!(q.low > -0.03 && q.low < 0.03) || !(Math.abs(q.hgt - h0) < (r.kind==='hum' ? 0.16 : 0.08)) || !(q.bad <= r.tris*0.04) || !(q.hgt < (r.long ? 1.4 : 0.75)))   /* (a mole lying on its side is about as high as it is broad: more than it stood) */ throw new Error(tag + 'lies dead on the floor the same way over three seeds: ' + JSON.stringify(r.seeds)); }
  if (errs.length) throw new Error('no page errors: ' + errs.join(' | '));
};
