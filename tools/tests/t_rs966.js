// RS-966: the serpents by image-to-3D (tools/mob3d srig.py, m3dSerpentKit) and the dragons' own dead pose and lair. A serpent kit is one hide
// modelled straight on a chain of bones down its centre line (the last the head's) and a jaw cut along the mouth, put each frame on the
// old figure's own spine line (its crawl, rear, strike), coloured by a texture unrolled from its picture. Checks: each serpent kit one
// ASCII line in models/, the earlier kits unchanged; each wired portrait one skinned hide on 16+ chain bones and a jaw, as long along its
// spine as the old figure, its bones on the old figure's line through the slither (the same sideways wave), its belly on the floor at
// rest and mid slither; the jaw opens on the strike (the chin drops from the snout); the hide holds through slither, rear, strike and
// death; dead it lies on the floor in a loose curve, low, rolled belly up along its middle, over three seeds; its scales' colour as its
// picture's; a snake built before its kit is the old figure, swapped in place when it comes; the dragon dies on its belly with its
// wings flat (as rs965), and the lair's dragon is the kit, there before or after it loads
const fs = require('fs'), path = require('path'), cp = require('child_process');
module.exports = async page=>{ const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200))); page.setDefaultTimeout(0);
  const ROOT = path.resolve(__dirname, '../..'), KITS = ['python', 'cobra', 'apep'];
  for (const k of KITS){ const f = path.join(ROOT, 'models', k + '.js'); if (!fs.existsSync(f)) throw new Error('models/' + k + '.js is there'); const t = fs.readFileSync(f, 'latin1');
    if (!t.startsWith("mobkLoaded('" + k + "','") || /[^\x00-\x7f]/.test(t) || t.includes('\r') || !t.includes('"serpent":1') || !t.includes('"stex":')) throw new Error(k + '.js: one ASCII line, mobkLoaded, a serpent rig with its texture'); }
  { const changed = []; let head = ''; try{ head = cp.execSync('git ls-tree --name-only HEAD models/', { cwd:ROOT, encoding:'utf8' }); }catch(e){ head = ''; }
    for (const p of head.split('\n').map(s=>s.trim()).filter(s=>/^models\/\w+\.js$/.test(s) && s!=='models/dragon.js')){ const was = cp.execSync('git show HEAD:' + p, { cwd:ROOT, maxBuffer:1 << 26 }), now = fs.readFileSync(path.join(ROOT, p)); if (!was.equals(now)) changed.push(p); }
    if (changed.length) throw new Error('the earlier kits are as they were: ' + changed.join(' ')); }
  const r = await page.evaluate(async KITS=>{ const T = THREE, out = { kits:{}, fails:[] }, fail = s=>out.fails.push(s);
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); saveCurrentGame = ()=>{};
    for (let i=-6;i<=6;i++) for (let j=-6;j<=12;j++) if (G.map[8+i] && G.map[8+i][8+j]!==undefined) G.map[8+i][8+j] = T_FLOOR;
    /* the stand-in: before the kit is here, the old figure; when it comes, the kit in the same holder */
    { const st0 = MOBK_ST.python; const pt = MONSTER_PORTRAITS['giant constrictor snake'], m = { nm:'giant constrictor snake', x:8, y:8, hp:10, maxHp:10, alive:true }, e = m3dInstance(m, pt); e.pt = pt; M3D.inst.set(m, e);
      const sc = (typeof O3!=='undefined' && O3.scene) || (typeof FPD!=='undefined' && FPD.scene); if (sc) sc.add(e.holder); const h0 = e.holder, r0 = e.root;
      const was = !e.rig.mobkSerp && !!e.rig.tube && !e.rig.tube.isSkinnedMesh, wait = MOBK_WAIT.has(e); await mobkReady(['python']); const e2 = M3D.inst.get(m); let kit = false; h0.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') kit = true; });
      out.standIn = { st0:st0 || '', old:was, wait, kitAfter:kit, same:e2===e && e.holder===h0, newRoot:e.root!==r0 }; if (!was || !wait || !kit || !out.standIn.same) fail('stand-in: the old figure first, the kit swapped in its holder ' + JSON.stringify(out.standIn)); M3D.inst.delete(m); M3D.live.delete(e); h0.parent && h0.parent.remove(h0); }
    await mobkReady(KITS.concat(['eel'])); const keepDt = FP.dt; FP.dt = 1/30; const SC = (typeof O3!=='undefined' && O3.scene) || (typeof FPD!=='undefined' && FPD.scene);
    const skOf = e=>{ let s = null; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk' && !s) s = q; }); return s; };
    const verts = sk=>{ const P = sk.geometry.attributes.position, n = P.count, Q = new Float32Array(n*3), v = new T.Vector3(); sk.skeleton.update(); for (let k=0;k<n;k++){ sk.getVertexPosition(k, v); v.applyMatrix4(sk.matrixWorld); Q[k*3] = v.x; Q[k*3+1] = v.y; Q[k*3+2] = v.z; } return Q; };
    const stretch = (sk, Q)=>{ const g = sk.geometry, P = g.attributes.position, I = g.index.array, s = sk.matrixWorld.getMaxScaleOnAxis(); let bad = 0, n = 0;
      for (let t=0;t<I.length;t+=3) for (const [a, b] of [[I[t], I[t+1]], [I[t+1], I[t+2]], [I[t], I[t+2]]]){ n++; const r0 = s*Math.hypot(P.getX(a)-P.getX(b), P.getY(a)-P.getY(b), P.getZ(a)-P.getZ(b)), r1 = Math.hypot(Q[a*3]-Q[b*3], Q[a*3+1]-Q[b*3+1], Q[a*3+2]-Q[b*3+2]); if (r1/Math.max(1e-6, r0) > 2.5 && r1 > 0.02) bad++; }
      return bad/n; };
    const lowBy = (sk, Q, b0, b1)=>{ const si = sk.geometry.attributes.skinIndex, sw = sk.geometry.attributes.skinWeight, lo = {}; for (let k=0;k<si.count;k++){ const b = si.getX(k); if (b < b0 || b > b1 || sw.getX(k) < 0.5) continue; if (lo[b]===undefined || Q[k*3+1] < lo[b]) lo[b] = Q[k*3+1]; } const v = Object.values(lo).sort((a, b)=>a - b); return v[v.length >> 1]; };
    const st = { t:1.3 }, run = (e, n, mv, wind, strike, spd)=>{ for (let i=0;i<n;i++){ st.t += 1/30; if (spd) e.holder.position.z += spd/30; e.mvS = mv; e.anim(e.rig, st.t, mv, wind, strike, 0, e); } e.holder.updateMatrixWorld(true); };
    const arcOf = P=>{ let a = 0; for (let j=1;j<P.length;j++) a += P[j].distanceTo(P[j-1]); return a; };
    const wired = Object.keys(MONSTER_PORTRAITS).filter(k=>MONSTER_PORTRAITS[k].paint===mpSerpent && MONSTER_PORTRAITS[k].o.mobk && !['leech', 'fwyrm', 'asp', 'sandworm', 'purpleworm', 'remorhaz'].includes(MONSTER_PORTRAITS[k].o.mobk));   /* (RS-978's giant leech, no jaw, and forest wyrm, rearing with a rigid head, are checked by t_rs978; RS-980's asp, burrowing worms and remorhaz by t_rs980) */
    out.wired = wired; if (wired.length < 2) fail('at least two serpent portraits wear a kit: ' + wired.join(','));
    for (const kk of wired){ const pt = MONSTER_PORTRAITS[kk], n = pt.o.mobk, R = MOBK_RIGS[n], o = out.kits[kk] = { kit:n };
      const m = { nm:kk, x:8, y:8, hp:10, maxHp:10, alive:true }, e = m3dInstance(m, pt); e.holder.position.set(8.5, 0, 6.5); const sk = skOf(e); let nsk = 0; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') nsk++; });
      o.chain = { skins:nsk, bones:sk ? sk.skeleton.bones.length : 0, n:R && R.n }; if (!R || !R.serpent || !sk || nsk!==1 || !(R.n >= 16) || sk.skeleton.bones.length!==R.n + 1 || !e.rig.mobkSerp) { fail(kk + ': one skinned hide on a chain of 16+ bones and a jaw ' + JSON.stringify(o.chain)); continue; }
      /* (as long as the old figure along its spine: the chain's bones span the old line, end to end) */
      const o2 = Object.assign({}, pt.o); delete o2.mobk; const eo = m3dInstance({ nm:kk, x:8, y:8 }, Object.assign({}, pt, { o:o2 })); eo.holder.position.copy(e.holder.position);
      run(e, 60, 0, 0, 0); st.t -= 2; run(eo, 60, 0, 0, 0);
      const bw = ()=>e.rig.sb.map(q=>q.h.getWorldPosition(new T.Vector3()));
      const sOld = (eo.rig.livePts || eo.rig.spine(st.t, 0, 0, 0)).length ? arcOf(eo.rig.livePts || eo.rig.spine(st.t, 0, 0, 0))*eo.root.scale.x : 0, sNew = arcOf(bw()); o.len = { old:+sOld.toFixed(3), kit:+sNew.toFixed(3) };
      if (!(Math.abs(sNew/sOld - 1) < 0.08)) fail(   /* (RS-985: 8%, was 6% - a raised hide's bones now run on one smooth line, and the fold the raising made inside the bend at the foot of the neck, which was counted in the length (and tore the hide), is cut out: the snake 6.4% and the poison wyrm 6.1% shorter than the old tube's line) */ kk + ': the chain as long as the old spine ' + JSON.stringify(o.len));
      let Q = verts(sk); o.restBelly = +lowBy(sk, Q, 12, 28).toFixed(3); o.restBad = +stretch(sk, Q).toFixed(4);
      /* slither: the kit's bones and the old figure's line move alike - the same sideways wave about the line the holder runs along */
      const wave = (pts, x0)=>{ let a = 0; for (const p of pts) a = Math.max(a, Math.abs(p.x - x0)); return a; };
      run(e, 40, 1, 0, 0, 1.1); st.t -= 40/30; run(eo, 40, 1, 0, 0, 1.1);
      const ow = (eo.rig.livePts || []).map(p=>eo.root.localToWorld(p.clone())); const half = a=>a.slice(0, Math.floor(a.length*0.6));
      o.wave = { old:+wave(half(ow), eo.holder.position.x).toFixed(3), kit:+wave(half(bw()), e.holder.position.x).toFixed(3) };
      const swims = pt.o.kind==='eel';   /* (batch 16: the giant eel swims above the floor on a line of its own - no livePts, no slither: t_rs973 checks it against the old eel) */
      if (!swims && !(o.wave.kit > 0.5*o.wave.old && o.wave.kit < 1.6*o.wave.old + 0.02)) fail(kk + ': the slither\'s sideways wave as the old figure\'s ' + JSON.stringify(o.wave));
      Q = verts(sk); o.slitherBelly = +lowBy(sk, Q, 12, 28).toFixed(3); o.slitherBad = +stretch(sk, Q).toFixed(4);
      const sc = e.root.scale.x, tol = 0.012*sc + 0.02;
      if (!swims && !(Math.abs(o.restBelly) < tol && Math.abs(o.slitherBelly) < tol)) fail(kk + ': its belly on the floor at rest and mid slither ' + o.restBelly + ' ' + o.slitherBelly + ' tol ' + tol.toFixed(3));
      run(e, 90, 0, 0, 0); o.rearBad = +stretch(sk, verts(sk)).toFixed(4); run(e, 15, 0, 1, 0); o.windBad = +stretch(sk, verts(sk)).toFixed(4);
      /* the jaw: the chin drops from the snout on the strike */
      const gap = ()=>{ const a = new T.Vector3(), b = new T.Vector3(); e.rig.head.updateMatrixWorld(true); a.set(0, (R.jaw[1] + 0.02)*e.rig.kitK*e.rig.fat, (R.L - 1)*e.rig.kitK*0.85); b.set(0, (R.jaw[1] - 0.02)*e.rig.kitK*e.rig.fat, (R.L - 1)*e.rig.kitK*0.85); e.rig.jaw.parent.localToWorld(a); e.rig.jaw.localToWorld(b.sub(e.rig.jaw.position)); return a.distanceTo(b); };
      const g0 = gap(); run(e, 10, 0, 0, 1); const g1 = gap(); o.jaw = { rot:+e.rig.jaw.rotation.x.toFixed(2), gap0:+g0.toFixed(3), gap1:+g1.toFixed(3) }; o.strikeBad = +stretch(sk, verts(sk)).toFixed(4);
      if (!(e.rig.jaw.rotation.x > 0.5 && g1 > g0*1.3)) fail(kk + ': the jaw opens on the strike ' + JSON.stringify(o.jaw));
      for (const [nm, v] of [['rest', o.restBad], ['slither', o.slitherBad], ['rear', o.rearBad], ['wind-up', o.windBad], ['strike', o.strikeBad]]) if (!(v < 0.004)) fail(kk + ': the hide holds through ' + nm + ' (' + v + ' of its edges stretched)');
      /* colour: its scales (class 1) as its picture's torso, the texture there */
      { const c = sk.geometry.attributes.color, K = MOBK_PARTS[n].skin.k; let s = [0, 0, 0], cnt = 0; const g = v=>Math.pow(Math.max(0, v), 1/2.2)*255; for (let i=0;i<c.count;i++){ if (K && K[i]!==1) continue; s[0] += g(c.getX(i)); s[1] += g(c.getY(i)); s[2] += g(c.getZ(i)); cnt++; }
        const m3 = s.map(v=>v/Math.max(1, cnt)), ref = (R.cref && R.cref.torso || [0, 0, 0]).map(v=>v*255); o.colour = { kit:m3.map(v=>Math.round(v)), pic:ref.map(v=>Math.round(v)) };
        if (!(m3.every((v, i)=>Math.abs(v - ref[i]) < 45))) fail(kk + ': its scales the picture\'s colour ' + JSON.stringify(o.colour)); if (!MOBK_STEX[n] || !sk.material.userData.stex) fail(kk + ': drawn with its texture'); }
      M3D.live.delete(eo); M3D.live.delete(e);
      /* dead, three seeds: on the floor, low, a loose curve, belly up along its middle */
      o.dead = [];
      for (let si=0;si<3;si++){ const md = { nm:kk, x:8, y:8, hp:10, maxHp:10, alive:true }, ed = m3dInstance(md, pt); ed.seed = si*1.7; ed.holder.position.set(8.5, 0, 6.5); ed.holder.rotation.y = si*0.9; st.t = 1.3 + si;
        run(ed, 50, 1, 0, 0, 1.0); run(ed, 15 + si*12, 0, si===2 ? 1 : 0, 0); if (SC) SC.add(ed.holder); else new T.Group().add(ed.holder); M3D.inst.set(md, ed);
        m3dKill(md, { dmg:[30, 12, 60][si], maxHp:10, kind:['melee', 'ranged', 'magic'][si], crit:si!==1 }); for (let i=0;i<240;i++) m3dSweep(); ed.holder.updateMatrixWorld(true);
        const sk2 = skOf(ed), Q2 = verts(sk2), y0 = ed.holder.getWorldPosition(new T.Vector3()).y; let lo = 1e9, hi = -1e9; for (let k=1;k<Q2.length;k+=3){ lo = Math.min(lo, Q2[k] - y0); hi = Math.max(hi, Q2[k] - y0); }
        const B = ed.rig.sb.map(q=>q.h.getWorldPosition(new T.Vector3())), ch = B[0].distanceTo(B[B.length - 1]), ar = arcOf(B); let up = 0, un = 0; for (const q of ed.rig.sb.slice(10, 26)){ const v = new T.Vector3(0, 1, 0).applyQuaternion(q.h.getWorldQuaternion(new T.Quaternion())); up += v.y; un++; }
        const thick = 2*R.R*ed.rig.kitK*ed.rig.fat*ed.root.scale.x, d = { low:+lo.toFixed(3), top:+hi.toFixed(3), thick:+thick.toFixed(3), curve:+(ch/ar).toFixed(2), backUp:+(up/un).toFixed(2), bad:+stretch(sk2, Q2).toFixed(4) }; o.dead.push(d);
        if (!(d.low > -0.04 && d.low < 0.03 && d.top < thick*2.6 && d.curve < 0.97 && d.curve > 0.5 && d.backUp < 0.7 /* RS-975: rolled part-way, back and belly both show */ && d.bad < 0.004)) fail(kk + ' dead seed ' + si + ': on the floor, low, in a loose curve, rolled belly up, whole ' + JSON.stringify(d));
        M3D.inst.delete(md); M3D.live.delete(ed); ed.holder.parent && ed.holder.parent.remove(ed.holder); } }
    /* the lair's dragon: the kit, on the floor */
    { await mobkReady(['dragon']); O3.smoke = O3.smoke || []; O3.flames = O3.flames || []; O3.heightAt = O3.heightAt || (()=>0); const g = new T.Group(); o3DragonLair(g, {}, k=>o3Hash(k, 3, 77), 0, 0); let kit = false; g.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') kit = true; }); out.lairKit = kit; if (!kit) fail('the lair\'s dragon is the kit'); }
    FP.dt = keepDt; return out; }, KITS);
  console.log(JSON.stringify(r, null, 1).slice(0, 6000)); if (errs.length) console.log('page errors:', errs.slice(0, 5).join(' | '));
  if (r.fails.length) throw new Error(r.fails.join('\n'));
};
