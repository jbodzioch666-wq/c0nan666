// batch 15 of the image-to-3D monsters: the dragon turtle on a wingless branch of the dragon kit (qrig.py chain mode: the shell rigid
// on the body bone by qrig.py's shell, the far hind leg repainted from its partner by legMatch; m3dDragonKit's kitNeckStraight,
// kitNeckRoot and its own dead pose DRK_KIT.deadT); the giant hyena pack's three hyenas on the beast kit, painted from the picture as a
// whole-body texture (qrig.py bodyTex: the spots crisp), each laid on its side as the swarm dies (mobkSwarmLie); and the kalphite on an
// insect kit of its own (tools/mob3d/irig.py: the carapace, the head, three bones a leg; m3dBugKit), the kalphite queen at her size.
// Each kit file is one ASCII line; every wired portrait is one skinned hide a creature at its old size within 10% (the dragon turtle by
// its length from nose to tail - its shell stands higher than the old one's; the hyenas and the kalphite by their top); the head ahead
// of the body; feet on the ground; the turtle's and the hyenas' jaws open on the bite, the kalphite's head lunges down; the hide holds
// together through walk, wind-up and strike; dead (three seeds) it lies on the floor the same way; each region near its picture's
// colour; a kalphite built before its kit is the old scorpion, swapped in place when it comes; the owl, the vulture, the beetles of the
// old beetle figure and the King Black Dragon stay on the old figure (the great wyrm until RS-977: t_rs977; the owl and the vulture still); and the earlier kits are unchanged
const fs = require('fs'), path = require('path'), cp = require('child_process');
module.exports = async page=>{ const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const ROOT = path.resolve(__dirname, '../..'), KITS = { dturtle:'dragon', hyena:'swarm', kalphite:'bug' };
  for (const k in KITS){ const f = path.join(ROOT, 'models', k + '.js'); if (!fs.existsSync(f)) throw new Error('models/' + k + '.js is there'); const t = fs.readFileSync(f, 'latin1');
    if (!t.startsWith("mobkLoaded('" + k + "','") || /[^\x00-\x7f]/.test(t) || t.includes('\r') || t.trim().includes('\n')) throw new Error(k + '.js: one ASCII line, mobkLoaded'); }
  { /* the earlier kits unchanged */ const changed = []; let head = '';
    try{ head = cp.execSync('git ls-tree --name-only HEAD models/', { cwd:ROOT, encoding:'utf8' }); }catch(e){ head = ''; }
    for (const p of head.split('\n').map(s=>s.trim()).filter(s=>/^models\/\w+\.js$/.test(s))){ const was = cp.execSync('git show HEAD:' + p, { cwd:ROOT, maxBuffer:1 << 26 }), now = fs.readFileSync(path.join(ROOT, p)); if (!was.equals(now)) changed.push(p); }
    if (changed.length) throw new Error('the earlier kits are as they were: ' + changed); }

  /* a kalphite built before its kit has come: the old scorpion, waiting for it */
  const a = await page.evaluate(()=>{ const out = { st0:MOBK_ST.kalphite || null };
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); G.player.wildWarned = 1; saveCurrentGame = ()=>{};
    const m = { nm:'kalphite', x:0, y:0, alive:1, hp:5, maxHp:5 }, pt = m3dPortrait(m), e = m3dInstance(m, pt); e.pt = pt; M3D.inst.set(m, e);
    const sc = (typeof O3!=='undefined' && O3.scene) || (typeof FPD!=='undefined' && FPD.scene); if (sc) sc.add(e.holder);
    let skin = 0, meshes = 0; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') skin++; if (q.isMesh) meshes++; });
    window.__w = { m, e, holder:e.holder, root0:e.root, H:e.H };
    Object.assign(out, { names:mobkNames(pt), skin, meshes, wait:MOBK_WAIT.has(e), st:MOBK_ST.kalphite, old:!e.rig.mobkBug && !!(e.rig.legs && e.rig.legs.length===8) && !!(e.rig.tail && e.rig.tail.length) });
    return out; });
  console.log(JSON.stringify(a));
  if (a.st0) throw new Error('the kalphite kit is not asked for before a kalphite is built: ' + a.st0);
  if (a.names.join()!=='kalphite' || a.skin || !a.old || !(a.meshes >= 1) || !a.wait || a.st!=='load') throw new Error('a kalphite before its kit is the old scorpion, waiting: ' + JSON.stringify(a));

  const b = await page.evaluate(async (KITS)=>{ const T = THREE, out = { pts:[], old:{}, share:{} };
    out.ready = await mobkReady(Object.keys(KITS));
    { const w = window.__w, e = M3D.inst.get(w.m); let skin = 0; w.e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') skin++; });
      out.swap = { same:e===w.e && w.e.holder===w.holder, newRoot:w.e.root!==w.root0 && !w.root0.parent, skin, kit:w.e.rig.mobkBug, H:w.e.H===w.H, wait:MOBK_WAIT.has(w.e), swapped:w.e.mkSwapped }; }
    for (let i=-4;i<=4;i++) for (let j=-4;j<=4;j++) if (G.map[5+i] && G.map[5+i][5+j]!==undefined) G.map[5+i][5+j] = T_FLOOR;
    const keepDt = FP.dt; FP.dt = 1/30;
    const verts = sk=>{ const P = sk.geometry.attributes.position, n = P.count, Q = new Float32Array(n*3), v = new T.Vector3(); sk.skeleton.update(); for (let k=0;k<n;k++){ sk.getVertexPosition(k, v); v.applyMatrix4(sk.matrixWorld); Q[k*3] = v.x; Q[k*3+1] = v.y; Q[k*3+2] = v.z; } return Q; };
    const stretch = (sk, Q, top)=>{ const g = sk.geometry, P = g.attributes.position, I = g.index.array, s = sk.matrixWorld.getMaxScaleOnAxis(); let bad = 0, nan = 0;
      for (let k=0;k<Q.length;k++) if (!isFinite(Q[k])) nan++;
      for (let t=0;t<I.length;t+=3){ let worst = 0; for (const [p, c] of [[I[t], I[t+1]], [I[t+1], I[t+2]], [I[t], I[t+2]]]){ const r0 = s*Math.hypot(P.getX(p)-P.getX(c), P.getY(p)-P.getY(c), P.getZ(p)-P.getZ(c)), r1 = Math.hypot(Q[p*3]-Q[c*3], Q[p*3+1]-Q[c*3+1], Q[p*3+2]-Q[c*3+2]); if (r1 > 0.02*top) worst = Math.max(worst, r1/Math.max(1e-6, r0)); } if (worst > 2.5) bad++; }
      return { bad:bad + (nan ? 1e6 : 0), tris:I.length/3 }; };
    const poseOne = (e, t, mv, wind, strike, ph)=>{ e.fol = 0; e.mvS = mv; e.wph = ph; e.lift = 0; if (e.anim) e.anim(e.rig, t, mv, wind, strike, 0, e); else if (e.beast) m3dPoseBeast(e.rig, t, mv, wind, strike, 0, e); else m3dPoseHumanoid(e.rig, t, mv, wind, strike, 0, e); };
    const pose = (e, t, mv, wind, strike, ph)=>{ poseOne(e, t, mv, wind, strike, ph); if (e.rig.subs) for (const S2 of e.rig.subs){ const M = S2.meta; if (M && M.anim) M.anim(M.rig, t, mv, wind, strike, 0, e); } e.holder.updateMatrixWorld(true); };
    const skins = e=>{ const L = []; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') L.push(q); }); return L; };
    const meshBox = o=>{ const bx = new T.Box3(); o.updateMatrixWorld(true); o.traverse(q=>{ if (q.isMesh && !q.isSprite && q.visible) bx.expandByObject(q, true); }); return bx; };
    const sr = v=>{ v = Math.max(0, v/1.12); return v <= 0.0031308 ? v*12.92 : 1.055*Math.pow(v, 1/2.4) - 0.055; };
    { /* who else wears these: the kalphite queen, workers and soldiers; the pack's three hyenas */
      for (const nm of ['kalphite', 'kalphite queen', 'kalphite worker', 'kalphite soldier', 'giant hyena pack', 'dragon turtle']) out.share[nm] = mobkNames(m3dPortrait({ nm })).join(); }
    for (const nm of ['giant owl', 'giant vulture', 'giant scarab', 'tomb scarab', 'rust monster', 'scarab swarm', 'king black dragon']){   /* (RS-977 wired the great wyrm: t_rs977) */ const p = MONSTER_PORTRAITS[nm]; out.old[nm] = !p || !mobkNames(p).length; }
    const list = [['dragon turtle', 'dturtle'], ['giant hyena pack', 'hyena'], ['kalphite', 'kalphite'], ['kalphite queen', 'kalphite']];
    for (const [nm, kit] of list){ const pt = MONSTER_PORTRAITS[nm], kind = KITS[kit], r = { nm, kit, kind };
      try{ const strip = v=>Array.isArray(v) ? v.map(strip) : v && typeof v==='object' && v.constructor===Object ? Object.fromEntries(Object.entries(v).filter(([k])=>!['mobk', 'kitOwn', 'kitNrm', 'kitNeckStraight', 'kitLen', 'kitNeckRoot', 'kitDead', 'neckRest'].includes(k)).map(([k, x])=>[k, strip(x)])) : v;
        const ptO = Object.assign({}, pt, { o:strip(pt.o) }), eo = m3dInstance({ nm }, ptO); pose(eo, 1.3, 0, 0, 0, 0); const bo = meshBox(eo.holder); r.old = kind==='dragon' ? bo.max.z - bo.min.z : bo.max.y;
        const m = { nm, x:5, y:5, hp:10, maxHp:10, alive:true }, e = m3dInstance(m, pt); e.holder.position.set(5.5, 0, 5.5); const SK = skins(e);
        r.skin = SK.length; r.bones = SK.length ? SK[0].skeleton.bones.length : 0;
        if (SK.length){ pose(e, 1.3, 0, 0, 0, 0); let top = -1e9, lo = 1e9; for (const sk of SK){ const Q = verts(sk); for (let i=0;i<Q.length;i+=3){ top = Math.max(top, Q[i+1]); lo = Math.min(lo, Q[i+1]); } }
          const nb = meshBox(e.holder); r.now = kind==='dragon' ? nb.max.z - nb.min.z : top; r.low = +(lo/top).toFixed(3); const H = top - Math.min(0, lo);
          const sk = SK[0], B = MOBK_PARTS[kit].skin.bones, bi = n_=>B.indexOf(n_), si = sk.geometry.attributes.skinIndex, sw = sk.geometry.attributes.skinWeight;
          const mean = (Q2, b, w)=>{ let x = 0, y = 0, z = 0, n = 0; for (let i=0;i<si.count;i++) if (si.getX(i)===b && sw.getX(i) > (w || 0.5)){ x += Q2[i*3]; y += Q2[i*3+1]; z += Q2[i*3+2]; n++; } return n ? [x/n, y/n, z/n, n] : null; };
          { /* the head ahead of the body, in the creature's own facing */ const q = sk.parent.getWorldQuaternion(new T.Quaternion()), f = new T.Vector3(0, 0, 1).applyQuaternion(e.holder.getWorldQuaternion(new T.Quaternion())); if (kind==='swarm') f.set(0, 0, 1).applyQuaternion(sk.parent.getWorldQuaternion(q));
            const Q = verts(sk), h = mean(Q, bi('head')), c = mean(Q, bi('body')); r.headAhead = h && c ? +(((h[0] - c[0])*f.x + (h[2] - c[2])*f.z)/H).toFixed(3) : null; r.headUp = h && c ? +((h[1] - c[1])/H).toFixed(3) : null; }
          { /* the bite: a jaw opens (the turtle's, the hyenas'), the kalphite's head lunges down */ const R0 = kind==='swarm' ? e.rig.subs[0].meta.rig : e.rig;
            pose(e, 1.3, 0, 0, 0, 0); const j0 = R0.jaw ? R0.jaw.rotation.x : R0.head.rotation.x; pose(e, 1.3, 0, 0, 1, 0); const j1 = R0.jaw ? R0.jaw.rotation.x : R0.head.rotation.x; r.bite = { jaw:!!R0.jaw, d:+(j1 - j0).toFixed(3) }; }
          { /* each region's colour against its picture's (the rig's cref, the picture's mean there), or for a kit painted by Pixal3D alone its hue */ const g = mobkBeastGeo(kit, {}), C = g.attributes.color.array, J = g.attributes.skinIndex, S = {};
            for (let i=0;i<J.count;i++){ const nb_ = B[J.getX(i)] || '', gn = /^(body|chest|back|flank|belly)$/.test(nb_) ? 'torso' : /^(F|H)[LR]|^l\d/.test(nb_) ? 'legs' : /^head|^jaw/.test(nb_) ? 'head' : 'other', s_ = S[gn] || (S[gn] = [0, 0, 0, 0]); for (let q=0;q<3;q++) s_[q] += sr(C[i*3+q]); s_[3]++; }
            r.col = {}; for (const gn in S) r.col[gn] = [0, 1, 2].map(q=>+(S[gn][q]/S[gn][3]).toFixed(3)); const ref = MOBK_RIGS[kit].cref; if (ref) r.cref = ref; }
          r.st = {}; for (const [pn, t, mv, w, s, ph] of [['stand', 1.3, 0, 0, 0, 0], ['walk', 1.3, 0.6, 0, 0, 0.7], ['walk2', 1.55, 0.6, 0, 0, 2.3], ['windup', 1.3, 0, 1, 0, 0], ['strike', 1.3, 0, 0, 1, 0]]){ pose(e, t, mv, w, s, ph); let bad = 0, tris = 0; for (const q of SK){ const S_ = stretch(q, verts(q), H); bad += S_.bad; tris += S_.tris; } r.st[pn] = bad; r.tris = tris; }
          const rnd0 = Math.random; r.seeds = [];
          for (let sd_=0;sd_<3;sd_++){ let sd = 777 + sd_*7919; Math.random = ()=>{ sd = (sd*16807) % 2147483647; return (sd - 1)/2147483646; };
            const m2 = { nm, x:5, y:5, hp:10, maxHp:10, alive:true }, e2 = m3dInstance(m2, pt); e2.holder.position.set(5.5, 0, 5.5); e2.holder.rotation.y = sd_*2.1; e2.pt = pt; (FPD.scene || new T.Group()).add(e2.holder); M3D.inst.set(m2, e2);   /* (as the game does: the portrait tells a beetle's death) */ pose(e2, 1.3, 0, 0, 0, 0);
            m3dKill(m2, { dmg:[30, 12, 60][sd_], maxHp:10, kind:['melee', 'ranged', 'magic'][sd_], crit:sd_!==1 }); for (let i=0;i<240;i++) m3dSweep(); e2.holder.updateMatrixWorld(true);
            const hy = e2.holder.getWorldPosition(new T.Vector3()).y; let lo2 = 1e9, hi2 = -1e9, bad2 = 0; for (const q of skins(e2)){ const Q2 = verts(q); for (let i=1;i<Q2.length;i+=3){ lo2 = Math.min(lo2, Q2[i]); hi2 = Math.max(hi2, Q2[i]); } bad2 += stretch(q, Q2, H).bad; }
            r.seeds.push({ kind:e2.dkind, low:+((lo2 - hy)/H).toFixed(3), hgt:+((hi2 - lo2)/H).toFixed(3), bad:bad2 });
            if (e2.holder.parent) e2.holder.parent.remove(e2.holder); M3D.inst.delete(m2); M3D.live.delete(e2); }
          Math.random = rnd0; } }
      catch(err){ r.err = String(err && err.stack || err).slice(0, 300); }
      out.pts.push(r); }
    FP.dt = keepDt; return out; }, KITS);
  console.log(JSON.stringify(b.swap)); console.log(JSON.stringify(b.share)); console.log(JSON.stringify(b.old));
  for (const r of b.pts) console.log(JSON.stringify(r));
  for (const k in KITS) if (b.ready[k]!=='ok') throw new Error('the ' + k + ' kit loads: ' + b.ready[k]);
  const s = b.swap; if (!s.same || !s.newRoot || s.skin!==1 || s.kit!=='kalphite' || !s.H || s.wait || s.swapped!==1) throw new Error('the live kalphite was rebuilt in place as the kit: ' + JSON.stringify(s));
  for (const nm of ['kalphite', 'kalphite queen', 'kalphite worker', 'kalphite soldier']) if (b.share[nm]!=='kalphite') throw new Error(nm + ' wears the kalphite kit: ' + JSON.stringify(b.share));
  if (b.share['giant hyena pack']!=='hyena' || b.share['dragon turtle']!=='dturtle') throw new Error('the hyena pack and the dragon turtle wear their kits: ' + JSON.stringify(b.share));
  for (const nm in b.old) if (!b.old[nm]) throw new Error(nm + ' stays on the old figure');
  for (const r of b.pts){ const tag = r.nm + ' [' + r.kit + '] ';
    if (r.err) throw new Error(tag + 'builds: ' + r.err);
    if (r.skin!==(r.kind==='swarm' ? 3 : 1)) throw new Error(tag + 'is one skinned hide a creature: ' + JSON.stringify(r));
    if (!(Math.abs(r.now/r.old - 1) <= 0.1)) throw new Error(tag + 'is its old size within 10% (' + (r.kind==='dragon' ? 'length' : 'top') + '): ' + JSON.stringify([r.now, r.old]));
    if (!(r.low > -0.03 && r.low < 0.04)) throw new Error(tag + 'stands on the ground: ' + r.low);
    if (!(r.headAhead > 0.1) || !(r.headUp > -0.35)) throw new Error(tag + 'holds its head ahead of its body: ' + JSON.stringify([r.headAhead, r.headUp]));
    if (r.bite.jaw ? !(r.bite.d > 0.1) : !(r.bite.d > 0.2)) throw new Error(tag + (r.bite.jaw ? 'opens its jaws on the bite: ' : 'lunges its head down on the bite: ') + JSON.stringify(r.bite));
    { const c = r.col.torso, L = r.col.legs; if (!c || !L) throw new Error(tag + 'has a torso and legs: ' + JSON.stringify(r.col));
      if (r.kit==='dturtle' && !(c[1] >= c[0]*0.9 && c[1] > c[2]*1.3)) throw new Error(tag + 'an olive green shell (Pixal3D\'s own paint, no picture means to hold it to): ' + c);
      if (r.kit==='hyena' && (!(c[0] > c[1] && c[1] > c[2] && c[0] > 0.45) || !r.cref || !(Math.max(...[0, 1, 2].map(q=>Math.abs(c[q] - r.cref.torso[q]))) <= 0.1))) throw new Error(tag + 'a tawny coat near its picture\'s: ' + JSON.stringify([c, r.cref && r.cref.torso]));
      if (r.kit==='kalphite' && !(c[0] > c[1] && c[1] > c[2] && c[0] > 0.25 && L[0] < c[0])) throw new Error(tag + 'a sandy gold shell over darker legs: ' + JSON.stringify(r.col)); }
    const lim = r.tris*0.03; for (const [pn, n] of Object.entries(r.st)) if (!(n <= lim)) throw new Error(tag + 'holds together in the ' + pn + ': ' + n + ' stretched of ' + r.tris);
    const h0 = r.seeds[0].hgt;   /* (a swarm's hyenas tumble as rigid boxes from their standing hides' bounds: lying, the skin dips up to 4% of its height under the box) */ for (const q of r.seeds) if (!(q.low > (r.kind==='swarm' ? -0.04 : -0.03) && q.low < 0.03) || !(Math.abs(q.hgt - h0) < 0.08) || !(q.bad <= r.tris*0.05) || !(q.hgt < (r.kind==='bug' ? 1.95 : 1.0))) throw new Error(tag + 'lies dead on the floor the same way over three seeds: ' + JSON.stringify(r.seeds)); }
  if (errs.length) throw new Error('no page errors: ' + errs.join(' | '));
};
