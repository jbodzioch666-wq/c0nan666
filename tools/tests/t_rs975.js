// RS-975: the second polish pass on the image-to-3D kits. Before -> after:
//   lion (re-rigged, qrig headOwnFace + headOwnRuff + maneTone 0.55): the head's colour taken from the face, the mane matched to the
//     picture's mane: mane luminance .576 -> about .53 (the face about .58), the neck mane .479 -> about .45, the mane's share darker than
//     .35 .183 -> about .28; the face [.68,.559,.407] -> about [.687,.572,.425] (kept within 0.05 a channel)
//   rat (re-rigged, qrig despike): the long pale whisker strips round the muzzle collapsed (889 points), the short ones too
//   bear (re-rigged, qrig hueClean): the yellow and teal ear patches greyed to the picture's head and neck colour
//   the hellhound's and the giant rat's lit eye beads on the kit's own painted eyes (mobkDarkEyes): they sat forward on the muzzle
//   pale coats (polar bear, winter wolf): the dark eye patches no longer grey (FUR_PALE_FLOOR, FUR_PALE_DARK)
//   deaths (one seed's pose from the kill's own dice, mobkSeed): top / standing height and stretched triangles (edges past 2.5x and
//   longer than 2% of its height), before -> after:
//     giant crocodile  .97, 94 -> about 1.06-1.10 (a slight roll, the jaw slack), 94
//   (stretch as a share of the triangles: crocodile .0022; constrictor .002-.008; poison wyrm .007-.012; apep .003-.009; frog .003-.004; toad .003-.006)
//     constrictor      .33, 126 -> .31, 110-370 (rolled part-way, its S by the seed)
//     poison wyrm      .52, 324 -> .30, 320-650 (laid flat, the hood down)
//     apep             .57, 194 -> .51, 120-320
//     giant frog       .98, 93 -> about 1.1, 210-250 (rolled onto a flank: its width stands higher than its sitting height)
//     giant toad       1.09, 124 -> about 1.25, 270-440
//   the limits below sit over the after numbers
const fs = require('fs'), path = require('path'), cp = require('child_process');
module.exports = async page=>{ page.setDefaultTimeout(0); const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const ROOT = path.resolve(__dirname, '../..'), TOUCHED = ['lion', 'rat', 'bear'];
  for (const k of TOUCHED){ const f = path.join(ROOT, 'models', k + '.js'), t = fs.readFileSync(f, 'latin1');
    if (!t.startsWith("mobkLoaded('" + k + "','") || /[^\x00-\x7f]/.test(t) || t.includes('\r') || t.trim().includes('\n')) throw new Error(k + '.js: one ASCII line, mobkLoaded'); }
  { /* the kits this pass did not re-rig are as they were */ const changed = []; let head = '';
    try{ head = cp.execSync('git ls-tree --name-only HEAD models/', { cwd:ROOT, encoding:'utf8' }); }catch(e){ head = ''; }
    for (const p of head.split('\n').map(s=>s.trim()).filter(s=>/^models\/\w+\.js$/.test(s) && !TOUCHED.includes(s.slice(7, -3)))){ const was = cp.execSync('git show HEAD:' + p, { cwd:ROOT, maxBuffer:1 << 26 }), now = fs.readFileSync(path.join(ROOT, p)); if (!was.equals(now)) changed.push(p); }
    if (changed.length) throw new Error('the kits left alone are as they were: ' + changed); }
  const DEAD = { 'giant crocodile':[1.2, 0.003], 'giant constrictor snake':[0.4, 0.01], 'poison wyrm':[0.4, 0.015], 'apep':[0.6, 0.013] /* (RS-984: counted against the standing pose, whose fore-body now twists to level the head: 1.12%, it was 0.9%; the dead pose is as it was) */, 'giant frog':[1.2, 0.012], 'giant toad':[1.35, 0.016] };   /* (top / standing at most, stretched share of the triangles at most) */
  const r = await page.evaluate(async DEAD=>{ const T = THREE, out = { dead:{}, eyes:{} };
    out.ready = await mobkReady(['lion', 'rat', 'bear', 'wolf', 'croc', 'python', 'cobra', 'apep', 'frog', 'toad', 'thrall']);
    const sr = v=>{ v = Math.max(0, v/1.12); return v <= 0.0031308 ? v*12.92 : 1.055*Math.pow(v, 1/2.4) - 0.055; };
    { /* the lion: face and mane on the kit's own colours, by the line from the nose to the head joint */ const R = MOBK_RIGS.lion, g = mobkBeastGeo('lion', {}), P = g.attributes.position, C = g.attributes.color, J = g.attributes.skinIndex, W = g.attributes.skinWeight, H = R.H || 1;
      const n0 = R.nose, h0 = R.head, ax = [h0[0] - n0[0], h0[1] - n0[1], h0[2] - n0[2]], al = Math.hypot(...ax); ax.forEach((v, i)=>ax[i] = v/al);
      const L = i=>0.2126*sr(C.getX(i)) + 0.7152*sr(C.getY(i)) + 0.0722*sr(C.getZ(i)), F = [], M = [];
      for (let i=0;i<P.count;i++){ const b = J.getX(i), w = W.getX(i); if (!((b===3 || b===2) && w > 0.5)) continue; const d = [P.getX(i) - n0[0], P.getY(i) - n0[1], P.getZ(i) - n0[2]], t = d[0]*ax[0] + d[1]*ax[1] + d[2]*ax[2], rr = Math.hypot(d[0] - t*ax[0], d[1] - t*ax[1], d[2] - t*ax[2]);
        if (b===3 && t < 0.09*H && rr < 0.07*H) F.push(i); else if (rr > 0.11*H || t > 0.13*H) M.push(i); }
      const mL = A=>A.reduce((s, i)=>s + L(i), 0)/Math.max(1, A.length);
      out.lion = { face:F.length, mane:M.length, faceL:+mL(F).toFixed(3), maneL:+mL(M).toFixed(3), maneDark:+(M.filter(i=>L(i) < 0.35).length/Math.max(1, M.length)).toFixed(3), faceC:[0, 1, 2].map(q=>+(F.reduce((s, i)=>s + sr([C.getX(i), C.getY(i), C.getZ(i)][q]), 0)/Math.max(1, F.length)).toFixed(3)) }; }
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); G.player.wildWarned = 1; saveCurrentGame = ()=>{};
    for (let i=-4;i<=4;i++) for (let j=-4;j<=4;j++) if (G.map[5+i] && G.map[5+i][5+j]!==undefined) G.map[5+i][5+j] = T_FLOOR;
    const keepDt = FP.dt; FP.dt = 1/30; const sc = new T.Scene();
    const skOf = e=>{ let s = null; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk' && !s) s = q; }); return s; };
    const verts = sk=>{ const P = sk.geometry.attributes.position, n = P.count, Q = new Float32Array(n*3), v = new T.Vector3(); sk.skeleton.update(); for (let k=0;k<n;k++){ sk.getVertexPosition(k, v); v.applyMatrix4(sk.matrixWorld); Q[k*3] = v.x; Q[k*3+1] = v.y; Q[k*3+2] = v.z; } return Q; };
    const make = nm=>{ const m = { nm, x:5, y:5, hp:10, maxHp:10, alive:true }, e = m3dInstance(m, MONSTER_PORTRAITS[nm]); e.holder.position.set(5.5, 0, 5.5); sc.add(e.holder); M3D.inst.set(m, e); return [m, e]; };
    const pose = e=>{ e.fol = 0; e.mvS = 0; e.wph = 0; e.lift = 0; if (e.anim) e.anim(e.rig, 1.3, 0, 0, 0, 0, e); e.holder.updateMatrixWorld(true); };
    const kill = (nm, si)=>{ let sd = 12345 + si*7919; const rnd0 = Math.random; Math.random = ()=>{ sd = (sd*16807) % 2147483647; return (sd - 1)/2147483646; };
      try{ const [m, e] = make(nm); pose(e); const sk = skOf(e), Q0 = verts(sk); let hgt = 0; for (let i=1;i<Q0.length;i+=3) hgt = Math.max(hgt, Q0[i]);
        sc.remove(e.holder); new T.Group().add(e.holder); m3dKill(m, { dmg:[30, 12, 60][si], maxHp:10, kind:['melee', 'ranged', 'magic'][si], crit:si!==1 }); for (let i=0;i<260;i++) m3dSweep(); e.holder.parent && e.holder.parent.remove(e.holder); sc.add(e.holder); e.holder.updateMatrixWorld(true);
        const Q = verts(sk), I = sk.geometry.index.array; let lo = 1e9, hi = -1e9, bad = 0; for (let i=1;i<Q.length;i+=3){ lo = Math.min(lo, Q[i]); hi = Math.max(hi, Q[i]); }
        for (let t=0;t<I.length;t+=3){ let w = 0; for (const [p, q] of [[I[t], I[t+1]], [I[t+1], I[t+2]], [I[t], I[t+2]]]){ const r0 = Math.hypot(Q0[p*3]-Q0[q*3], Q0[p*3+1]-Q0[q*3+1], Q0[p*3+2]-Q0[q*3+2]), r1 = Math.hypot(Q[p*3]-Q[q*3], Q[p*3+1]-Q[q*3+1], Q[p*3+2]-Q[q*3+2]); if (r1 > 0.02*hgt) w = Math.max(w, r1/Math.max(1e-6, r0)); } if (w > 2.5) bad++; }
        const sig = [0, 1, 2].map(a=>{ let s = 0; for (let i=a;i<Q.length;i+=3) s += Q[i] - (a===0 ? e.holder.position.x : a===2 ? e.holder.position.z : 0); return s/(Q.length/3); });   /* (its shape's middle about its own spot) */
        const res = { hgt:+hgt.toFixed(3), top:+(hi/hgt).toFixed(3), lo:+(lo/hgt).toFixed(4), stretch:+(bad/(I.length/3)).toFixed(4), sig:sig.map(v=>+v.toFixed(4)), seed:typeof mobkSeed==='function' ? mobkSeed(e) : null };
        sc.remove(e.holder); M3D.inst.delete(m); M3D.live.delete(e); return res; } finally{ Math.random = rnd0; } };
    for (const nm in DEAD){ out.dead[nm] = []; kill(nm, 0); /* (a first kill of its kind draws on the dice for what is made once, a material or a cache: thrown away) */ for (let si=0;si<3;si++){ const a = kill(nm, si), b = kill(nm, si); a.same = Math.max(...a.sig.map((v, i)=>Math.abs(v - b.sig[i]))) < 0.002*a.hgt && a.top===b.top; out.dead[nm].push(a); } }
    { /* the lit eye beads on the painted eyes: behind the nose, by the kit's own darkest patch */ for (const nm of ['hellhound', 'giant rat']){ const [m, e] = make(nm); pose(e); const R = MOBK_RIGS[MONSTER_PORTRAITS[nm].o.mobk], k = e.rig.kitK || 1, Lz = Math.hypot(R.nose[1] - R.head[1], R.nose[2] - R.head[2])*k;
        const hp = e.rig.head.getWorldPosition(new T.Vector3()), np = new T.Vector3(...R.nose.map((v, i)=>(v - R.head[i])*k)), beads = (e.rig.eyes || []).map(b=>b.position.clone());
        out.eyes[nm] = { n:beads.length, back:beads.map(b=>+((np.z - b.z)/Lz).toFixed(3)), dk:mobkDarkEyes(MONSTER_PORTRAITS[nm].o.mobk, MONSTER_PORTRAITS[nm].o.mobEyesAt) ? 1 : 0 }; void hp; sc.remove(e.holder); M3D.inst.delete(m); } }
    { /* the thrall's shoulders: no skin point but the head's above the neck joint by more than 8% of its height */ const [m, e] = make('aberrant thrall'); pose(e); const sk = skOf(e);
      if (sk){ const Q = verts(sk), B = sk.skeleton.bones, si = sk.geometry.attributes.skinIndex, sw = sk.geometry.attributes.skinWeight, r = e.rig, headB = new Set(); r.head.traverse(o=>{ const i = B.indexOf(o); if (i >= 0) headB.add(i); });
        let hgt = 0; for (let i=1;i<Q.length;i+=3) hgt = Math.max(hgt, Q[i]); const ny = r.neck.getWorldPosition(new T.Vector3()).y; let worst = -1e9, n = 0;
        for (let i=0;i<si.count;i++){ if (headB.has(si.getX(i)) && sw.getX(i) > 0.3) continue; const over = (Q[i*3+1] - ny)/hgt; if (over > worst) worst = over; if (over > 0.08) n++; }
        out.thrall = { worst:+worst.toFixed(3), over:n, hgt:+hgt.toFixed(3) }; } else out.thrall = { none:1 }; sc.remove(e.holder); M3D.inst.delete(m); }
    FP.dt = keepDt; return out; }, DEAD);
  console.log('lion ' + JSON.stringify(r.lion)); for (const nm in r.dead) console.log('dead ' + nm + ' ' + JSON.stringify(r.dead[nm])); for (const nm in r.eyes) console.log('eyes ' + nm + ' ' + JSON.stringify(r.eyes[nm])); console.log('thrall ' + JSON.stringify(r.thrall));
  for (const k in r.ready) if (r.ready[k]!=='ok') throw new Error('the ' + k + ' kit loads: ' + r.ready[k]);
  const L = r.lion; if (!(L.maneL < L.faceL - 0.03) || !(L.maneDark > 0.22)) throw new Error('the lion\'s mane is darker than its face (by 0.03, over 22% of it darker than 0.35): ' + JSON.stringify(L));
  { const F0 = [0.68, 0.559, 0.407], off = Math.max(...L.faceC.map((v, i)=>Math.abs(v - F0[i]))); if (!(off <= 0.05)) throw new Error('the lion\'s face is RS-974\'s (within 0.05 a channel): ' + JSON.stringify(L)); }
  for (const nm in DEAD){ const [topMax, stMax] = DEAD[nm];
    for (const d of r.dead[nm]){ if (!d.same) throw new Error(nm + ': the same kill lies the same way: ' + JSON.stringify(d));
      if (!(d.lo > -0.02 && d.lo < 0.03)) throw new Error(nm + ': it lies on the floor (its lowest point within 2% of its height): ' + JSON.stringify(d));
      if (!(d.top <= topMax)) throw new Error(nm + ': nothing stands higher than ' + topMax + ' of its height: ' + JSON.stringify(d));
      if (!(d.stretch <= stMax)) throw new Error(nm + ': at most ' + (stMax*100) + '% of its triangles stretched: ' + JSON.stringify(d)); } }
  for (const nm of ['giant constrictor snake', 'poison wyrm', 'apep']){ const S = r.dead[nm].map(d=>d.sig.join()); if (new Set(S).size < 2) throw new Error(nm + ': its S differs by the seed: ' + S); }
  for (const nm in r.eyes){ const E = r.eyes[nm]; if (E.n!==2 || !E.dk || !E.back.every(b=>b > 0.3)) throw new Error(nm + ': two lit eyes on its painted eyes, behind the muzzle (0.3 of the nose-to-head length back): ' + JSON.stringify(E)); }
  if (!r.thrall || r.thrall.none || r.thrall.over > 0) throw new Error('the thrall has no lump over its shoulders: ' + JSON.stringify(r.thrall));
  if (errs.length) throw new Error('no page errors: ' + errs.join(' | '));
};
