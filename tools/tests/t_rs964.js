// RS-964: batch 7 of the image-to-3D monsters - the rest of the beasts (tools/mob3d qrig.py, m3dBeastKit).
// The jackal (jackal, tomb jackal), manticore (lion body, bat wings on four wing bones of its
// own: 28 bones), giant elk and displacer beast (the back tentacles part of the hide). The dragons and the hyena pack stay on the old
// figure for now: no dragon portrait wears a kit (the drake kit was held back; m3dBeastKit's dragon branch waits for a dragon job).
// Each kit file is one ASCII line; each loads as one skinned hide on its rig; every wired
// portrait stands at its old figure's height (winged ones by the body, wings left out of both) within 10%, paws on the ground, head along
// the body; the hide holds together through walk, run, wind-up, strike and lying dead (three seeds the same, on its side, on the floor);
// coats close to the pictures by region; winged kits spread their wings wider in the wind-up than folded at rest; a manticore
// built before its kit is the old figure, rebuilt in place as the kit when it comes; and the earlier kits in models/ are unchanged
const fs = require('fs'), path = require('path'), cp = require('child_process');
module.exports = async page=>{ const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const ROOT = path.resolve(__dirname, '../..'), BEASTS = ['jackal', 'manticore', 'elk', 'displacer'];
  for (const k of BEASTS){ const f = path.join(ROOT, 'models', k + '.js'); if (!fs.existsSync(f)) throw new Error('models/' + k + '.js is there'); const t = fs.readFileSync(f, 'latin1');
    if (!t.startsWith("mobkLoaded('" + k + "','") || /[^\x00-\x7f]/.test(t) || t.includes('\r') || !t.includes('"beast":')) throw new Error(k + '.js: one ASCII line, mobkLoaded, a beast rig'); }
  { /* the people's kits unchanged */ const changed = []; let head = '';
    try{ head = cp.execSync('git ls-tree --name-only HEAD models/', { cwd:ROOT, encoding:'utf8' }); }catch(e){ head = ''; }
    for (const p of head.split('\n').map(s=>s.trim()).filter(s=>/^models\/\w+\.js$/.test(s) && s!=='models/dragon.js')){ const was = cp.execSync('git show HEAD:' + p, { cwd:ROOT, maxBuffer:1 << 26 }), now = fs.readFileSync(path.join(ROOT, p)); if (!was.equals(now)) changed.push(p); }
    if (changed.length) throw new Error('the people\'s kits are as they were: ' + changed); }

  /* a manticore built before its kit has come: the old figure, waiting for it */
  const a = await page.evaluate(()=>{ const out = { st0:MOBK_ST.manticore || null };
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); G.player.wildWarned = 1; saveCurrentGame = ()=>{};
    const m = { nm:'manticore', x:0, y:0, alive:1, hp:5, maxHp:5 }, pt = m3dPortrait(m), e = m3dInstance(m, pt); e.pt = pt; M3D.inst.set(m, e);
    const sc = (typeof O3!=='undefined' && O3.scene) || (typeof FPD!=='undefined' && FPD.scene); if (sc) sc.add(e.holder);
    let skin = 0, meshes = 0; e.holder.traverse(q=>{ if (q.isMesh) meshes++; if (q.isSkinnedMesh && q.userData.part==='mobk') skin++; });
    window.__w = { m, e, holder:e.holder, root0:e.root, H:e.H };
    try{ e.anim(e.rig, 1.3, 1, 0, 0, 0, e); out.posed = true; }catch(err){ out.posed = String(err); }
    Object.assign(out, { names:mobkNames(pt), skin, meshes, wait:MOBK_WAIT.has(e), st:MOBK_ST.manticore, old:!e.rig.mobkBeast && e.rig.legs && e.rig.legs.length===4 });
    return out; });
  console.log(JSON.stringify(a));
  if (a.st0) throw new Error('the manticore kit is not asked for before a manticore is built: ' + a.st0);
  if (a.names.join()!=='manticore' || a.skin || !a.old || !(a.meshes >= 1) || !a.wait || a.st!=='load' || a.posed!==true) throw new Error('a manticore before its kit is the old figure, waiting: ' + JSON.stringify(a));

  const b = await page.evaluate(async (BEASTS)=>{ const T = THREE, out = { kits:{}, pts:[], swap:null, seeded:{}, col:{} };
    out.ready = await mobkReady(BEASTS);
    { const w = window.__w, e = M3D.inst.get(w.m); let skin = 0; w.e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') skin++; });
      out.swap = { same:e===w.e && w.e.holder===w.holder, newRoot:w.e.root!==w.root0 && !w.root0.parent, skin, kit:w.e.rig.mobkBeast, H:w.e.H===w.H, wait:MOBK_WAIT.has(w.e), swapped:w.e.mkSwapped }; }
    for (let i=-4;i<=4;i++) for (let j=-4;j<=4;j++) if (G.map[5+i] && G.map[5+i][5+j]!==undefined) G.map[5+i][5+j] = T_FLOOR;
    const keepDt = FP.dt; FP.dt = 1/30;
    const verts = sk=>{ const P = sk.geometry.attributes.position, n = P.count, Q = new Float32Array(n*3), v = new T.Vector3(); sk.skeleton.update(); for (let k=0;k<n;k++){ sk.getVertexPosition(k, v); v.applyMatrix4(sk.matrixWorld); Q[k*3] = v.x; Q[k*3+1] = v.y; Q[k*3+2] = v.z; } return Q; };
    const stretch = (sk, Q, top)=>{ const g = sk.geometry, P = g.attributes.position, I = g.index.array, s = sk.matrixWorld.getMaxScaleOnAxis(); let bad = 0, nan = 0;
      for (let k=0;k<Q.length;k++) if (!isFinite(Q[k])) nan++;
      for (let t=0;t<I.length;t+=3){ let worst = 0; for (const [a, c] of [[I[t], I[t+1]], [I[t+1], I[t+2]], [I[t], I[t+2]]]){ const r0 = s*Math.hypot(P.getX(a)-P.getX(c), P.getY(a)-P.getY(c), P.getZ(a)-P.getZ(c)), r1 = Math.hypot(Q[a*3]-Q[c*3], Q[a*3+1]-Q[c*3+1], Q[a*3+2]-Q[c*3+2]); if (r1 > 0.02*top) worst = Math.max(worst, r1/Math.max(1e-6, r0)); } if (worst > 2.5) bad++; }
      return { bad, tris:I.length/3, nan }; };
    const pose = (e, mv, wind, strike, ph)=>{ e.fol = 0; e.mvS = mv; e.wph = ph; e.anim(e.rig, 1.3, mv, wind, strike, 0, e); e.holder.updateMatrixWorld(true); };
    for (const k of BEASTS){ const R = MOBK_RIGS[k]; out.kits[k] = { wings:!!(R && R.wings), beast:!!(R && R.beast), legs:R && R.legs && R.legs.length, tail:R && R.tail && R.tail.length };
      /* the coat by region against the picture's own: the kit's colours as stored (sRGB), grouped by the bone that leads each point */ const g = mobkBeastGeo(k, {}), C = g.attributes.color.array, J = g.attributes.skinIndex, sr = v=>{ v = Math.max(0, v/1.12); return v <= 0.0031308 ? v*12.92 : 1.055*Math.pow(v, 1/2.4) - 0.055; };
      const grp = b=>b===3 ? 'head' : b===2 ? 'neck' : b < 2 ? 'torso' : b < 20 ? 'legs' : 'tail', S = {}; let pur = 0, grn = 0, n = 0;
      for (let i=0;i<J.count;i++){ const c = [sr(C[i*3]), sr(C[i*3+1]), sr(C[i*3+2])], gn = grp(J.getX(i)); const s_ = S[gn] || (S[gn] = [0, 0, 0, 0]); for (let q=0;q<3;q++) s_[q] += c[q]; s_[3]++;
        const mx = Math.max(...c), mn = Math.min(...c), sat = (mx - mn)/Math.max(1e-4, mx); if (sat > 0.18 && mx > 0.08){ let h = mx===c[0] ? 60*(((c[1] - c[2])/(mx - mn)) % 6) : mx===c[1] ? 60*((c[2] - c[0])/(mx - mn) + 2) : 60*((c[0] - c[1])/(mx - mn) + 4); if (h < 0) h += 360; if (h > 255 && h < 335) pur++; if (h > 75 && h < 165) grn++; } n++; }
      out.col[k] = { d:{}, pur:+(pur/n).toFixed(4), grn:+(grn/n).toFixed(4), ref:R.chue || null }; for (const gn in S){ const ref = R.cref && R.cref[gn]; if (ref) out.col[k].d[gn] = +Math.max(...[0, 1, 2].map(q=>Math.abs(S[gn][q]/S[gn][3] - ref[q]))).toFixed(3); } }
    const PT = k=>{ const p = MONSTER_PORTRAITS[k]; return p && p.paint===mpSwarm && p.o && p.o.o ? { paint:p.o.paint, o:p.o.o, h:p.h } : p; };   /* (a pack's name stands for one of its members) */
    const wired = Object.keys(MONSTER_PORTRAITS).filter(k=>{ const p = PT(k); return p && (p.paint===mpBeast || p.paint===mpDragon) && p.o && BEASTS.includes(p.o.mobk); });
    for (const nm of wired){ const pt = PT(nm), r = { nm, kit:pt.o.mobk }, WG = !!MOBK_RIGS[pt.o.mobk].wings;
      try{ const o2 = Object.assign({}, pt.o); delete o2.mobk; delete o2.mobTint; delete o2.mobSkin; delete o2.mobFur; delete o2.mobBelly; const eo = m3dInstance({ nm }, Object.assign({}, pt, { o:o2 }));
        eo.anim(eo.rig, 1.3, 0, 0, 0, 0, eo); eo.holder.updateMatrixWorld(true);
        if (!WG) r.hOld = new T.Box3().setFromObject(eo.holder).max.y;
        else { /* a winged one by its body, on the old figure's template: its wings taken off, its meshes measured (not its sprites - an ancient's aura), at the instance's scale */ const tp = eo.tpl, tm = M3D.meta.get(tp), W = (tm.rig.wings || []).map(w=>w.w || w.g).filter(Boolean).map(w=>[w, w.parent]); W.forEach(([w, p])=>p.remove(w)); tp.updateMatrixWorld(true);
          const bx = new T.Box3(); tp.traverse(q=>{ if (q.isMesh && !q.isSprite) bx.expandByObject(q, true); }); W.forEach(([w, p])=>p.add(w)); tp.updateMatrixWorld(true); r.hOld = (bx.max.y - tp.position.y)*eo.root.scale.y; r.nw = W.length; }
        const m = { nm, x:5, y:5, hp:10, maxHp:10, alive:true }, e = m3dInstance(m, pt); e.holder.position.set(5.5, 0, 5.5); let sk = null, nsk = 0; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk'){ nsk++; sk = sk || q; } });
        r.sc = [+eo.root.scale.y.toFixed(3), +e.root.scale.y.toFixed(3)]; r.skin = nsk; r.bones = sk ? sk.skeleton.bones.length : 0; r.rigKit = e.rig.mobkBeast; r.beast = !!e.anim && e.rig.legs && e.rig.legs.length===4 && !!e.rig.tailJ;
        if (sk){ pose(e, 0, 0, 0, 0); let Q = verts(sk); let top = -1e9; for (let i=1;i<Q.length;i+=3) top = Math.max(top, Q[i]); r.hNew = top; if (WG){ const si0 = sk.geometry.attributes.skinIndex; let hb = -1e9; for (let i=0;i<si0.count;i++) if (si0.getX(i) < 24) hb = Math.max(hb, Q[i*3+1]); r.hNew = hb; }
          const si = sk.geometry.attributes.skinIndex; r.paws = [4, 8, 12, 16].map(bn=>{ let lo = 1e9; for (let i=0;i<si.count;i++){ const x = si.getX(i); if (x >= bn && x < bn + 4) lo = Math.min(lo, Q[i*3+1]); } return +(lo/top).toFixed(3); });   /* (each leg's lowest point, of the points its own bones lead) */
          { const R = MOBK_RIGS[r.kit], kk = e.rig.kitK, hd = e.rig.head, V = (p, o)=>hd.localToWorld(new T.Vector3((p[0] - o[0])*kk, (p[1] - o[1])*kk, (p[2] - o[2])*kk));
            if (R.skull && R.nose){ const a = V(R.skull, R.head), b = V(R.nose, R.head), d = b.sub(a), fw = new T.Vector3(0, 0, 1).applyQuaternion(e.holder.getWorldQuaternion(new T.Quaternion()));
              r.yaw = +(Math.atan2(d.x*fw.z - d.z*fw.x, d.x*fw.x + d.z*fw.z)*180/Math.PI).toFixed(1); r.pitch = +(Math.atan2(d.y, Math.hypot(d.x, d.z))*180/Math.PI).toFixed(1);
              /* (the nose not the head's highest point - no howl at the sky: below the head's top (its ears) by a fifth of the head's height) */ const si = sk.geometry.attributes.skinIndex, sw = sk.geometry.attributes.skinWeight; let hy0 = 1e9, hy1 = -1e9; for (let i=0;i<si.count;i++) if (si.getX(i)===3 && sw.getX(i) > 0.6){ hy0 = Math.min(hy0, Q[i*3+1]); hy1 = Math.max(hy1, Q[i*3+1]); }
              r.noseUp = +((V(R.nose, R.head).y - hy0)/Math.max(1e-6, hy1 - hy0)).toFixed(2); }
            r.eyes = e.rig.eyes ? e.rig.eyes.length : 0; r.mobEyes = !!pt.o.mobEyes; }
          if (WG){ /* the wings: their points' spread across the body, folded at rest and in the wind-up */ const si = sk.geometry.attributes.skinIndex, span = Q=>{ let a = 1e9, b = -1e9; for (let i=0;i<si.count;i++) if (si.getX(i) >= 24){ a = Math.min(a, Q[i*3]); b = Math.max(b, Q[i*3]); } return b - a; }; e.holder.rotation.y = 0; pose(e, 0, 0, 0, 0); r.wFold = +span(verts(sk)).toFixed(3); pose(e, 0, 1, 0, 0); r.wSpread = +span(verts(sk)).toFixed(3); pose(e, 0, 0, 0, 0); }
          r.st = {}; for (const [pn, mv, w, s, ph] of [['stand', 0, 0, 0, 0], ['walk', 0.5, 0, 0, 0.7], ['walk2', 0.5, 0, 0, 2.3], ['run', 1, 0, 0, 0.7], ['run2', 1, 0, 0, 2.3], ['windup', 0, 1, 0, 0], ['strike', 0, 0, 1, 0]]){ pose(e, mv, w, s, ph); const S = stretch(sk, verts(sk), top); r.st[pn] = S.bad + (S.nan ? 1e6 : 0); r.tris = S.tris; }
          /* killed by a blow: the death chain lays it on its side */
          pose(e, 0, 0, 0, 0); const g = new T.Group(); g.add(e.holder); M3D.inst.set(m, e); m3dKill(m, { dmg:30, maxHp:10, kind:'melee', crit:true }); for (let i=0;i<220;i++) m3dSweep();
          e.holder.updateMatrixWorld(true); Q = verts(sk); let low = 1e9; for (let i=1;i<Q.length;i+=3) low = Math.min(low, Q[i]); low -= e.holder.getWorldPosition(new T.Vector3()).y;
          const S = stretch(sk, Q, top), bu = new T.Vector3(0, 1, 0).applyQuaternion(e.rig.body.getWorldQuaternion(new T.Quaternion())); r.dead = { kind:e.dkind, upY:+bu.y.toFixed(2), low:+(low/top).toFixed(3), bad:S.bad + (S.nan ? 1e6 : 0) };
          if (e.holder.parent) e.holder.parent.remove(e.holder); M3D.inst.delete(m); M3D.live.delete(e);
          if (!out.seeded[r.kit]){ out.seeded[r.kit] = 1; r.seeds = []; const rnd0 = Math.random;   /* (three more deaths, each its own seed, blow and facing: the pose it ends in is the same) */
            for (let si=0;si<3;si++){ let sd = 777 + si*7919; Math.random = ()=>{ sd = (sd*16807) % 2147483647; return (sd - 1)/2147483646; };
              const m2 = { nm, x:5, y:5, hp:10, maxHp:10, alive:true }, e2 = m3dInstance(m2, pt); e2.holder.position.set(5.5, 0, 5.5); e2.holder.rotation.y = si*2.1; new T.Group().add(e2.holder); M3D.inst.set(m2, e2); pose(e2, 0, 0, 0, 0); let sk2 = null; e2.holder.traverse(q=>{ if (q.isSkinnedMesh && !sk2) sk2 = q; });
              m3dKill(m2, { dmg:[30, 12, 60][si], maxHp:10, kind:['melee', 'ranged', 'magic'][si], crit:si!==1 }); for (let i=0;i<220;i++) m3dSweep(); e2.holder.updateMatrixWorld(true);
              const Q2 = verts(sk2), hy = e2.holder.getWorldPosition(new T.Vector3()).y; let lo2 = 1e9, hi2 = -1e9; for (let i=1;i<Q2.length;i+=3){ lo2 = Math.min(lo2, Q2[i]); hi2 = Math.max(hi2, Q2[i]); }
              const S2 = stretch(sk2, Q2, top), u2 = new T.Vector3(0, 1, 0).applyQuaternion(e2.rig.body.getWorldQuaternion(new T.Quaternion()));
              r.seeds.push({ upY:+u2.y.toFixed(2), low:+((lo2 - hy)/top).toFixed(3), hgt:+((hi2 - lo2)/top).toFixed(3), bad:S2.bad + (S2.nan ? 1e6 : 0) });
              if (e2.holder.parent) e2.holder.parent.remove(e2.holder); M3D.inst.delete(m2); M3D.live.delete(e2); }
            Math.random = rnd0; } } }
      catch(err){ r.err = String(err).slice(0, 160); }
      out.pts.push(r); }
    out.dragonKits = Object.keys(MONSTER_PORTRAITS).filter(k=>{ const p = PT(k); return p && p.paint===mpDragon && p.o && p.o.mobk; }).map(k=>k + ':' + PT(k).o.mobk);   /* (RS-965: a dragon wears only the dragon kit) */
    FP.dt = keepDt; return out; }, BEASTS);
  console.log(JSON.stringify(b.swap)); console.log(JSON.stringify(b.kits)); console.log(JSON.stringify(b.col));
  for (const k of BEASTS){ const c = b.col[k]; if (!c.ref || Object.keys(c.d).length < 4 || !Object.values(c.d).every(d=>d <= 0.08)) throw new Error('the ' + k + ' coat measures close to its picture by region (within 0.08 a channel): ' + JSON.stringify(c));
    if (c.pur > Math.max(0.01, c.ref[0]*2) || c.grn > Math.max(0.01, c.ref[1]*2)) throw new Error('no purple or green on the ' + k + ' the picture has not: ' + JSON.stringify(c)); } for (const r of b.pts) console.log(JSON.stringify(r));
  for (const r of b.pts) if (r.wFold!=null && !(r.wSpread > r.wFold*1.15)) throw new Error(r.nm + ' spreads its wings wider in the wind-up than folded at rest: ' + r.wFold + ' / ' + r.wSpread);
  for (const k of BEASTS) if (b.ready[k]!=='ok' || !b.kits[k].beast || b.kits[k].legs!==4 || !(b.kits[k].tail >= 2 || k==='elk'))   /* (the elk's tail is a stub: none of its own) */ throw new Error('the ' + k + ' kit loads as a beast rig: ' + JSON.stringify([b.ready[k], b.kits[k]]));
  const s = b.swap; if (!s.same || !s.newRoot || s.skin!==1 || s.kit!=='manticore' || !s.H || s.wait || s.swapped!==1) throw new Error('the live manticore was rebuilt in place as the kit: ' + JSON.stringify(s));
  if (b.dragonKits.some(k=>!k.endsWith(':dragon') && !['dragon turtle:dturtle', 'wyvern:wyvern', 'forest wyrm:wyvern', 'great wyrm:wyrm'].includes(k)))   /* (RS-977: the wyvern and great wyrm kits, t_rs977; batch 15: the dragon turtle's own kit on the dragon kit's wingless branch, t_rs972) */ throw new Error('no dragon portrait wears a beast kit (RS-965: the four-legged ones wear the dragon kit, t_rs965): ' + b.dragonKits);
  if (b.pts.length < 6) throw new Error('six portraits or more are wired to batch 7\'s kits: ' + b.pts.length);
  for (const r of b.pts){ const tag = r.nm + ' [' + r.kit + '] ';
    if (r.err) throw new Error(tag + 'builds: ' + r.err);
    if (r.skin!==1 || r.bones!==(b.kits[r.kit].wings ? 28 : 24) || r.rigKit!==r.kit || !r.beast) throw new Error(tag + 'is one skinned hide on the beast rig: ' + JSON.stringify(r));
    if (!(Math.abs(r.hNew/r.hOld - 1) <= 0.1)) throw new Error(tag + 'stands at its old height within 10%: ' + r.hNew + ' / ' + r.hOld);
    if (!r.paws.every(p=>p > -0.03 && p < 0.08)) throw new Error(tag + 'stands with its paws on the ground: ' + r.paws);
    if (!(Math.abs(r.yaw) <= 15) || !(r.noseUp < 0.8)) throw new Error(tag + 'looks along its body in the stand, the nose under the ears: yaw ' + r.yaw + ' nose at ' + r.noseUp + ' of the head (pitch skull to nose ' + r.pitch + ')');
    if ((r.eyes > 0)!==r.mobEyes) throw new Error(tag + 'wears lit eyes only as o.mobEyes asks: ' + r.eyes + ' ' + r.mobEyes);
    if (r.seeds){ const h0 = r.seeds[0].hgt; for (const q of r.seeds) if (!(Math.abs(q.upY) < 0.2) || !(q.low > -0.03 && q.low < 0.03) || !(Math.abs(q.hgt - h0) < 0.12) || !(q.bad <= r.tris*0.04)) throw new Error(tag + 'lies on its side the same way over three seeds (its own pose, on whichever side the fall leans it - a beast is not quite symmetric, so the two sides lie a little differently): ' + JSON.stringify(r.seeds)); }
    const lim = r.tris*0.02;   /* (under 2% of the hide's triangles stretched past 2.5 times, lying dead 4%: a torn joint, a leg through the belly or a hide folded in two runs to thousands) */ for (const [pn, n] of Object.entries(r.st)) if (!(n <= lim)) throw new Error(tag + 'holds together in the ' + pn + ': ' + n + ' stretched of ' + r.tris);
    if (r.dead.kind!=='quad' || !(Math.abs(r.dead.upY) < 0.2) || !(r.dead.low > -0.03 && r.dead.low < 0.03) || !(r.dead.bad <= lim*2)) throw new Error(tag + 'lies dead on its side, on the floor, whole: ' + JSON.stringify(r.dead)); }
  if (errs.length) throw new Error('no page errors: ' + errs.join(' | '));
};
