// batch 14 of the image-to-3D monsters: the death knight on the people's rig (the Barrows brothers Dharok, Guthan, Verac and Torag and
// the necromancer's raised knight too, all one portrait), keeping its greatsword; the mimic on a rig of its own (tools/mob3d/mrig.py:
// the chest, the lid hinged at the back, four legs; m3dMimicKit); the hydra of the tides on the hydra kit, its necks' hide texture dyed
// to the sea's colour (o.kitDye); and the greater demon re-rigged (rig.py splitCuts, the hide drawn two-sided, rig.back). Each kit
// file is one ASCII line; every wired portrait is one skinned hide (the hydra six) at its old size within 10% (the death knight and the
// hydra of the tides and the mimic by their top - the mimic's legs squashed and thickened by mrig.py's legSquash and legThick, its top
// MMK_KIT.top over the old chest's open lid); the death knight's head over its chest, the mimic's lid over its chest, feet on the ground; the mimic gapes on the
// wind-up and claps shut on the bite; the hide holds together through walk, wind-up and strike; dead (three seeds) it lies on the floor
// the same way; the mimic's chest close to its picture's colour; a mimic built before its kit is the old figure, swapped in place when
// it comes; the worms, the leech, the asp, the eel, the remorhaz, the shambling mound, the werewolf, the xorn, the dragon turtle and the
// plesiosaurus stay on the old figure; and the earlier kits are unchanged but the greater demon's stated re-rig
const fs = require('fs'), path = require('path'), cp = require('child_process');
module.exports = async page=>{ const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const ROOT = path.resolve(__dirname, '../..'), KITS = { deathknight:'man', mimic:'mimic', greaterdemon:'man', hydra:'hydra', hydraneck:'neck' };
  for (const k in KITS){ const f = path.join(ROOT, 'models', k + '.js'); if (!fs.existsSync(f)) throw new Error('models/' + k + '.js is there'); const t = fs.readFileSync(f, 'latin1');
    if (!t.startsWith("mobkLoaded('" + k + "','") || /[^\x00-\x7f]/.test(t) || t.includes('\r') || t.trim().includes('\n')) throw new Error(k + '.js: one ASCII line, mobkLoaded'); }
  { /* the earlier kits unchanged, but the greater demon's re-rig */ const changed = []; let head = '';
    try{ head = cp.execSync('git ls-tree --name-only HEAD models/', { cwd:ROOT, encoding:'utf8' }); }catch(e){ head = ''; }
    for (const p of head.split('\n').map(s=>s.trim()).filter(s=>/^models\/\w+\.js$/.test(s) && s!=='models/greaterdemon.js')){ const was = cp.execSync('git show HEAD:' + p, { cwd:ROOT, maxBuffer:1 << 26 }), now = fs.readFileSync(path.join(ROOT, p)); if (!was.equals(now)) changed.push(p); }
    if (changed.length) throw new Error('the earlier kits are as they were: ' + changed); }

  /* a mimic built before its kit has come: the old figure, waiting for it */
  const a = await page.evaluate(()=>{ const out = { st0:MOBK_ST.mimic || null };
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); G.player.wildWarned = 1; saveCurrentGame = ()=>{};
    const m = { nm:'mimic', x:0, y:0, alive:1, hp:5, maxHp:5 }, pt = m3dPortrait(m), e = m3dInstance(m, pt); e.pt = pt; M3D.inst.set(m, e);
    const sc = (typeof O3!=='undefined' && O3.scene) || (typeof FPD!=='undefined' && FPD.scene); if (sc) sc.add(e.holder);
    let skin = 0, meshes = 0; e.holder.traverse(q=>{ if (q.isMesh) meshes++; if (q.isSkinnedMesh && q.userData.part==='mobk') skin++; });
    window.__w = { m, e, holder:e.holder, root0:e.root, H:e.H };
    Object.assign(out, { names:mobkNames(pt), skin, meshes, wait:MOBK_WAIT.has(e), st:MOBK_ST.mimic, old:!!e.rig.mimic && !!e.rig.lid && !e.rig.mobkMimic && !!(e.rig.legs && e.rig.legs.length===6) });
    return out; });
  console.log(JSON.stringify(a));
  if (a.st0) throw new Error('the mimic kit is not asked for before a mimic is built: ' + a.st0);
  if (a.names.join()!=='mimic' || a.skin || !a.old || !(a.meshes >= 1) || !a.wait || a.st!=='load') throw new Error('a mimic before its kit is the old figure, waiting: ' + JSON.stringify(a));

  const b = await page.evaluate(async (KITS)=>{ const T = THREE, out = { pts:[], col:{}, old:{}, share:{} };
    out.ready = await mobkReady(Object.keys(KITS));
    { const w = window.__w, e = M3D.inst.get(w.m); let skin = 0; w.e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') skin++; });
      out.swap = { same:e===w.e && w.e.holder===w.holder, newRoot:w.e.root!==w.root0 && !w.root0.parent, skin, kit:w.e.rig.mobkMimic, H:w.e.H===w.H, wait:MOBK_WAIT.has(w.e), swapped:w.e.mkSwapped }; }
    for (let i=-4;i<=4;i++) for (let j=-4;j<=4;j++) if (G.map[5+i] && G.map[5+i][5+j]!==undefined) G.map[5+i][5+j] = T_FLOOR;
    const keepDt = FP.dt; FP.dt = 1/30;
    const verts = sk=>{ const P = sk.geometry.attributes.position, n = P.count, Q = new Float32Array(n*3), v = new T.Vector3(); sk.skeleton.update(); for (let k=0;k<n;k++){ sk.getVertexPosition(k, v); v.applyMatrix4(sk.matrixWorld); Q[k*3] = v.x; Q[k*3+1] = v.y; Q[k*3+2] = v.z; } return Q; };
    const stretch = (sk, Q, top)=>{ const g = sk.geometry, P = g.attributes.position, I = g.index.array, s = sk.matrixWorld.getMaxScaleOnAxis(); let bad = 0, nan = 0;
      for (let k=0;k<Q.length;k++) if (!isFinite(Q[k])) nan++;
      for (let t=0;t<I.length;t+=3){ let worst = 0; for (const [p, c] of [[I[t], I[t+1]], [I[t+1], I[t+2]], [I[t], I[t+2]]]){ const r0 = s*Math.hypot(P.getX(p)-P.getX(c), P.getY(p)-P.getY(c), P.getZ(p)-P.getZ(c)), r1 = Math.hypot(Q[p*3]-Q[c*3], Q[p*3+1]-Q[c*3+1], Q[p*3+2]-Q[c*3+2]); if (r1 > 0.02*top) worst = Math.max(worst, r1/Math.max(1e-6, r0)); } if (worst > 2.5) bad++; }
      return { bad:bad + (nan ? 1e6 : 0), tris:I.length/3 }; };
    const pose = (e, t, mv, wind, strike, ph)=>{ e.fol = 0; e.mvS = mv; e.wph = ph; e.lift = 0; if (e.anim) e.anim(e.rig, t, mv, wind, strike, 0, e); else if (e.beast) m3dPoseBeast(e.rig, t, mv, wind, strike, 0, e); else m3dPoseHumanoid(e.rig, t, mv, wind, strike, 0, e); e.holder.updateMatrixWorld(true); };
    const meshBox = (o, skip)=>{ const bx = new T.Box3(); o.updateMatrixWorld(true); o.traverse(q=>{ if (q.isMesh && !q.isSprite && q.visible){ let p = q; while (p){ if (skip && p===skip) return; p = p.parent; } bx.expandByObject(q, true); } }); return bx; };
    const sr = v=>{ v = Math.max(0, v/1.12); return v <= 0.0031308 ? v*12.92 : 1.055*Math.pow(v, 1/2.4) - 0.055; };
    { /* the mimic's chest against its picture's colour, by the bone that leads each point */ const R = MOBK_RIGS.mimic, S0 = MOBK_PARTS.mimic.skin, g = mobkBeastGeo('mimic', {}), C = g.attributes.color.array, J = g.attributes.skinIndex, S = {};
      for (let i=0;i<J.count;i++){ const gn = J.getX(i) < 2 ? 'torso' : 'legs', s_ = S[gn] || (S[gn] = [0, 0, 0, 0]); for (let q=0;q<3;q++) s_[q] += sr(C[i*3+q]); s_[3]++; }
      out.col.mimic = { bones:S0.bones.join() }; for (const gn of ['torso']){ const ref = R.cref && R.cref[gn]; if (ref && S[gn]) out.col.mimic[gn] = +Math.max(...[0, 1, 2].map(q=>Math.abs(S[gn][q]/S[gn][3] - ref[q]))).toFixed(3); } }
    { /* who else wears these: the Barrows brothers and the necromancer's raised knight; the hydra of the tides' necks dyed to the sea, the hydra's not */
      for (const nm of ['death knight', 'dharok', 'guthan', 'verac', 'torag']) out.share[nm] = mobkNames(m3dPortrait({ nm, undead:true })).join();
      const knight = NECRO_MINIONS.find(d=>d.k==='knight'); out.share.minion = mobkNames(m3dPortrait({ nm:knight.nm, undead:true, minion:true })).join();
      const dye = nm=>{ const e = m3dInstance({ nm }, MONSTER_PORTRAITS[nm]), H = e.rig.hydN || []; return { n:H.length, dye:H.map(h=>{ const t = h.msh.material.userData.stTint; return t && t.dye || null; }).join() }; };
      out.share.tides = dye('hydra of the tides'); out.share.hydra = dye('hydra');
      { const e = m3dInstance({ nm:'greater demon' }, MONSTER_PORTRAITS['greater demon']); let back = 0; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.material && q.material.userData.kitBack && q.material.side===T.DoubleSide) back++; }); out.share.demonBack = back; } }
    for (const nm of [   /* (batch 16 put the giant eel on the serpent kit: t_rs973; RS-978 the giant leech, the shambling mound, the bog beast, the werewolf and the xorn: t_rs978; RS-979 the plesiosaurus: t_rs979; RS-980 the asp, the sandworms, the purple worm and the remorhaz pair: t_rs980 - none left here) */]){ const p = MONSTER_PORTRAITS[nm]; out.old[nm] = !p || !(p.o && p.o.mobk); }
    const DKO = { paint:mpHumanoid, o:{ head:'human', skin:'#5a5a60', outfit:'plate', plate:'#2a2a30', helm:'great', helmCol:'#24242a', weapon:'greatsword', cape:'#5a0a0a', eyes:'255,80,40', pauldrons:true, aura:'200,40,20', auraA:0.2 } };   /* (the death knight's old figure: plate, a great helm, a cape) */
    const list = [['death knight', m3dPortrait({ nm:'death knight', undead:true })], ['mimic', MONSTER_PORTRAITS['mimic']], ['hydra of the tides', MONSTER_PORTRAITS['hydra of the tides']], ['greater demon', MONSTER_PORTRAITS['greater demon']]];
    for (const [nm, pt] of list){ const kit = pt.o.mobk, kind = KITS[kit], r = { nm, kit, kind };
      try{ const ptO = nm==='death knight' ? Object.assign({}, pt, DKO, { h:pt.h/DKN_S }) : Object.assign({}, pt, { o:JSON.parse(JSON.stringify(pt.o, (kk, v)=>kk==='mobk' || kk==='mobTint' || kk==='kitNeck' || kk==='kitDye' ? undefined : v)) }), eo = m3dInstance({ nm, undead:nm==='death knight' }, ptO);
        pose(eo, 1.3, 0, 0, 0, 0); const bo = meshBox(eo.holder, eo.rig.weapon); r.old = bo.max.y/(nm==='greater demon' ? GDM_S : 1); r.oldV = Math.cbrt((bo.max.x - bo.min.x)*(bo.max.y - bo.min.y)*(bo.max.z - bo.min.z));
        const m = { nm, x:5, y:5, hp:10, maxHp:10, alive:true, undead:nm==='death knight' }, e = m3dInstance(m, pt); e.holder.position.set(5.5, 0, 5.5); let sk = null, nsk = 0; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk'){ nsk++; sk = sk || q; } });
        r.skin = nsk; r.bones = sk ? sk.skeleton.bones.length : 0; if (kind==='hydra' || kind==='mimic') sk = e.rig.skf;
        r.weapon = !!(e.rig.weapon && e.rig.weapon.children.length);
        if (sk){ const B = MOBK_PARTS[kit].skin.bones, bi = nm=>B.indexOf(nm), si = sk.geometry.attributes.skinIndex, sw = sk.geometry.attributes.skinWeight;
          pose(e, 1.3, 0, 0, 0, 0); let Q = verts(sk); let top = -1e9, lo = 1e9; for (let i=0;i<Q.length;i+=3){ top = Math.max(top, Q[i+1]); lo = Math.min(lo, Q[i+1]); }
          const nb = meshBox(e.holder, e.rig.weapon); r.now = kind==='hydra' ? nb.max.y : top; r.nowV = Math.cbrt((nb.max.x - nb.min.x)*(nb.max.y - nb.min.y)*(nb.max.z - nb.min.z)); r.low = +(lo/top).toFixed(3); const H = top - Math.min(0, lo);
          const mean = (Q2, b, w)=>{ let x = 0, y = 0, z = 0, n = 0; for (let i=0;i<si.count;i++) if (si.getX(i)===b && sw.getX(i) > (w || 0.5)){ x += Q2[i*3]; y += Q2[i*3+1]; z += Q2[i*3+2]; n++; } return n ? [x/n, y/n, z/n, n] : null; };
          if (kind==='man'){ const h = mean(Q, bi('head')), c = mean(Q, bi('chest')); r.headUp = h && c ? +((h[1] - c[1])/H).toFixed(3) : null; }
          if (kind==='mimic'){ const l = mean(Q, bi('lid')), c = mean(Q, bi('body')); r.lidUp = l && c ? +((l[1] - c[1])/H).toFixed(3) : null; pose(e, 1.3, 0, 0, 0, 0); const l0 = e.rig.lid.rotation.x; pose(e, 1.3, 0, 1, 0, 0); const lw = e.rig.lid.rotation.x; pose(e, 1.3, 0, 0, 1, 0); const ls = e.rig.lid.rotation.x; r.lid = { l0:+l0.toFixed(3), wind:+lw.toFixed(3), strike:+ls.toFixed(3) }; }
          if (kind==='hydra'){ pose(e, 1.3, 0, 0, 0, 0); const j0 = e.rig.hydN.map(H=>H.jk.rotation.x); pose(e, 1.3, 0, 0, 1, 0); const js = e.rig.hydN.map(H=>H.jk.rotation.x); r.jaw = { gap0:Math.min(...j0), gapS:Math.min(...js) }; }
          r.st = {}; const sks = kind==='hydra' ? [sk].concat(e.rig.hydN.map(H=>H.msh)) : [sk]; for (const [pn, t, mv, w, s, ph] of [['stand', 1.3, 0, 0, 0, 0], ['walk', 1.3, 0.6, 0, 0, 0.7], ['walk2', 1.55, 0.6, 0, 0, 2.3], ['windup', 1.3, 0, 1, 0, 0], ['strike', 1.3, 0, 0, 1, 0]]){ pose(e, t, mv, w, s, ph); let bad = 0, tris = 0; for (const q of sks){ const S = stretch(q, verts(q), H); bad += S.bad; tris += S.tris; } r.st[pn] = bad; r.tris = tris; }
          const rnd0 = Math.random; r.seeds = [];
          for (let sd_=0;sd_<3;sd_++){ let sd = 777 + sd_*7919; Math.random = ()=>{ sd = (sd*16807) % 2147483647; return (sd - 1)/2147483646; };
            const m2 = { nm, x:5, y:5, hp:10, maxHp:10, alive:true, undead:nm==='death knight' }, e2 = m3dInstance(m2, pt); e2.holder.position.set(5.5, 0, 5.5); e2.holder.rotation.y = sd_*2.1; (FPD.scene || new T.Group()).add(e2.holder); M3D.inst.set(m2, e2); pose(e2, 1.3, 0, 0, 0, 0); let sk2 = e2.rig.skf || null; if (!sk2) e2.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk' && !sk2) sk2 = q; });
            m3dKill(m2, { dmg:[30, 12, 60][sd_], maxHp:10, kind:['melee', 'ranged', 'magic'][sd_], crit:sd_!==1 }); for (let i=0;i<240;i++) m3dSweep(); e2.holder.updateMatrixWorld(true);
            const Q2 = verts(sk2), hy = e2.holder.getWorldPosition(new T.Vector3()).y; let lo2 = 1e9, hi2 = -1e9; for (let i=1;i<Q2.length;i+=3){ lo2 = Math.min(lo2, Q2[i]); hi2 = Math.max(hi2, Q2[i]); }
            r.seeds.push({ kind:e2.dkind, low:+((lo2 - hy)/H).toFixed(3), hgt:+((hi2 - lo2)/H).toFixed(3), bad:stretch(sk2, Q2, H).bad }); if (kind==='mimic'){ const u = new THREE.Vector3(0, 1, 0).applyQuaternion(e2.rig.body.getWorldQuaternion(new THREE.Quaternion())); Object.assign(r.seeds[r.seeds.length - 1], { upY:+u.y.toFixed(3), lidX:+e2.rig.lid.rotation.x.toFixed(3) }); }   /* (RS-971 mobkMimicDead: on its base, the lid fallen back) */ if (kind==='hydra'){ let nl = 1e9; for (const Hn of e2.rig.hydN){ const Qn = verts(Hn.msh); for (let i=1;i<Qn.length;i+=3) nl = Math.min(nl, Qn[i]); } r.seeds[r.seeds.length - 1].neckLow = +((nl - hy)/H).toFixed(3); }
            if (e2.holder.parent) e2.holder.parent.remove(e2.holder); M3D.inst.delete(m2); M3D.live.delete(e2); }
          Math.random = rnd0; } }
      catch(err){ r.err = String(err && err.stack || err).slice(0, 300); }
      out.pts.push(r); }
    FP.dt = keepDt; return out; }, KITS);
  console.log(JSON.stringify(b.swap)); console.log(JSON.stringify(b.col)); console.log(JSON.stringify(b.share)); console.log(JSON.stringify(b.old));
  for (const r of b.pts) console.log(JSON.stringify(r));
  for (const k in KITS) if (b.ready[k]!=='ok') throw new Error('the ' + k + ' kit loads: ' + b.ready[k]);
  if (b.col.mimic.bones!=='body,lid,leg0,leg1,leg2,leg3' || !(b.col.mimic.torso <= 0.1)) throw new Error('the mimic kit: six bones, its chest close to its picture\'s colour (within 0.1 a channel): ' + JSON.stringify(b.col.mimic));
  const s = b.swap; if (!s.same || !s.newRoot || s.skin!==1 || s.kit!=='mimic' || !s.H || s.wait || s.swapped!==1) throw new Error('the live mimic was rebuilt in place as the kit: ' + JSON.stringify(s));
  for (const nm of ['death knight', 'dharok', 'guthan', 'verac', 'torag', 'minion']) if (b.share[nm]!=='deathknight') throw new Error(nm + ' wears the death knight kit: ' + JSON.stringify(b.share));
  if (b.share.tides.n!==5 || b.share.tides.dye!==Array(5).fill('#3a6a78').join() || b.share.hydra.n!==5 || b.share.hydra.dye!==',,,,') throw new Error('the hydra of the tides wears the hydra kit, its necks dyed to the sea, the hydra\'s not: ' + JSON.stringify(b.share));
  if (!(b.share.demonBack >= 1)) throw new Error('the re-rigged greater demon\'s hide is drawn two-sided, its inside dark: ' + b.share.demonBack);
  for (const nm in b.old) if (!b.old[nm]) throw new Error(nm + ' stays on the old figure');
  for (const r of b.pts){ const tag = r.nm + ' [' + r.kit + '] ';   /* (the death knight's cape is a stiff sheet: fallen on its side, it stands up off the back - its dead height spreads wider) */
    if (r.err) throw new Error(tag + 'builds: ' + r.err);
    if (r.skin!==(r.kind==='hydra' ? 6 : 1)) throw new Error(tag + 'is one skinned hide on its rig: ' + JSON.stringify(r));
    if (!(Math.abs(r.now/r.old - 1) <= 0.1)) throw new Error(tag + 'is its old size within 10%: ' + JSON.stringify([r.now, r.old, r.nowV, r.oldV]));
    if (!(r.low > -0.03 && r.low < 0.04)) throw new Error(tag + 'stands on the ground: ' + r.low);
    if (r.kind==='man' && !(r.headUp > 0.08)) throw new Error(tag + 'holds its head over its chest: ' + r.headUp);
    if (r.nm==='death knight' && !r.weapon) throw new Error(tag + 'keeps its greatsword');
    if (r.kind==='mimic' && (!(r.lidUp > 0.1) || !(r.lid.wind < r.lid.l0 - 0.2) || !(r.lid.strike > r.lid.l0 + 0.1))) throw new Error(tag + 'gapes on the wind-up and claps shut on the bite, its lid over its chest: ' + JSON.stringify([r.lidUp, r.lid]));
    if (r.jaw && !(r.jaw.gapS > r.jaw.gap0 + 0.1)) throw new Error(tag + 'opens its jaws on the bite: ' + JSON.stringify(r.jaw));
    const lim = r.tris*0.03; for (const [pn, n] of Object.entries(r.st)) if (!(n <= lim)) throw new Error(tag + 'holds together in the ' + pn + ': ' + n + ' stretched of ' + r.tris);
    const h0 = r.seeds[0].hgt; for (const q of r.seeds) if (!(q.low > -0.03 && q.low < 0.03) || !(Math.abs(q.hgt - h0) < (r.kit==='deathknight' ? 0.2 : 0.08)) || !(q.bad <= r.tris*0.05) || !(q.hgt < 1.15) || (q.neckLow!=null && !(q.neckLow > -0.06)) || (q.upY!=null && !(q.upY > 0.8 && q.lidX < -1.5))) throw new Error(tag + 'lies dead on the floor the same way over three seeds: ' + JSON.stringify(r.seeds)); }
  if (errs.length) throw new Error('no page errors: ' + errs.join(' | '));
};
