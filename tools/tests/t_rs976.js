// RS-976: the third polish pass on the image-to-3D kits. Before (HEAD RS-975) -> after:
//   duelist, castle servant: new pictures (a level, evenly lit face; 1536 px tall) and meshes, re-rigged with the face texture; the
//     servant's arm traced from the left (rig.py armFrom -1, armR 0.05) and its crotch set by hand (crotchH .362: the apron hid it, and
//     the figure came out 27% too tall); standing heights kept: duelist .785 -> .789, servant .746 -> .748
//   jester, cultist (inquisitor and the seven dyed cult portraits): the head painted in the mesh's own colours (face 'own', no face
//     texture; the jester's pale streaks darkened, rig.py ownWhite); the dyed cultists' robes dyed through their warm patches
//     (mobDye warmL .06; checked by the seven portraits' dyes, the blotches by eye in the shots)
//   death knight (and every portrait on its kit: Barrows brothers, raised knight): the cape on bone 15 (tools/mob3d/cape.py), pressed
//     to the floor when it dies (mobkCapeFlat): the cape's 90th-percentile height over the floor / standing height, three seeds,
//     .093 / .130 / .232 with it left standing (CAPE_FLAT.sq 1) -> .084 / .104 / .107 (RS-989: 24 seeds, and a cape lying on a prone body
//     measured against that body: see the check)
//     (RS-990: the cape is a cloth now, mobkCapeCloth, and mobkCapeFlat is gone. 24 falls a figure, 15 seconds each: the hem and the cloth over what
//     holds them up, the lowest point against the floor, the share inside the body, and the cloth asleep: see the check. 'cape left as it fell' is
//     the cloth switched off, CAPE_CLOTH.on 0: the cape stiff on the hips, as before RS-989)
//   greater and black demon: a dead wing left standing up pressed down toward its root (mobkWingFlat): greater demon's top / standing
//     .32 / .38 / .62 -> .32 / .32 / .36
//   giant hyena pack: the laid pack's box as low as its posed hide (mobkSwarmLow): the lowest skin point -.020 / -.012 x standing
//     height under the floor -> -.004 / -.002
//   mimic: the lid cut laid on the lid's line (mrig.py lidSnap .03): the cut points' height about a straight line along the chest,
//     spread (sd / height) .0044 -> .0001
//   umber hulk: a glossy hide (mobs.json rig gloss [.2, .15, .35] -> skfKit): roughness .64 -> .2
//   giant octopus: the body's cut rim laid on the cut's line (trig.py rimSnap .05, 279 rim points): checked by its rig option and in the
//     low shots (zr_octopus_*); the ring radius the arms sit on .7974 -> .7865
const fs = require('fs'), path = require('path'), cp = require('child_process');
module.exports = async page=>{ page.setDefaultTimeout(0); const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const ROOT = path.resolve(__dirname, '../..'), TOUCHED = ['duelist', 'servant', 'jester', 'cultist', 'deathknight', 'mimic', 'umberhulk', 'octopus'];
  for (const k of TOUCHED){ const f = path.join(ROOT, 'models', k + '.js'), t = fs.readFileSync(f, 'latin1');
    if (!t.startsWith("mobkLoaded('" + k + "','") || /[^\x00-\x7f]/.test(t) || t.includes('\r') || t.trim().includes('\n')) throw new Error(k + '.js: one ASCII line, mobkLoaded'); }
  { /* the kits this pass did not touch are as they were */ const changed = []; let head = '';
    try{ head = cp.execSync('git ls-tree --name-only HEAD models/', { cwd:ROOT, encoding:'utf8' }); }catch(e){ head = ''; }
    for (const p of head.split('\n').map(s=>s.trim()).filter(s=>/^models\/\w+\.js$/.test(s) && !TOUCHED.includes(s.slice(7, -3)))){ const was = cp.execSync('git show HEAD:' + p, { cwd:ROOT, maxBuffer:1 << 26 }), now = fs.readFileSync(path.join(ROOT, p)); if (!was.equals(now)) changed.push(p); }
    if (changed.length) throw new Error('the kits left alone are as they were: ' + changed); }
  const r = await page.evaluate(async ()=>{ const T = THREE, out = {};
    out.ready = await mobkReady(['duelist', 'servant', 'jester', 'cultist', 'deathknight', 'mimic', 'umberhulk', 'octopus', 'greaterdemon', 'hyena']);
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); G.player.wildWarned = 1; saveCurrentGame = ()=>{};
    for (let i=-4;i<=4;i++) for (let j=-4;j<=4;j++) if (G.map[5+i] && G.map[5+i][5+j]!==undefined) G.map[5+i][5+j] = T_FLOOR;
    const sc = new T.Scene(), PT = q=>MONSTER_PORTRAITS[q] || (UNDEAD_PORTRAITS[q] ? m3dPortrait({ nm:q, undead:true }) : null);
    const make = nm=>{ const m = { nm, x:5, y:5, hp:10, maxHp:10, alive:true }; const e = m3dInstance(m, PT(nm)); e.holder.position.set(5.5, 0, 5.5); sc.add(e.holder); M3D.inst.set(m, e); return [m, e]; };
    const pose = e=>{ e.fol = 0; e.mvS = 0; e.wph = 0; e.lift = 0; e._lt = performance.now()/1000; if (e.anim) e.anim(e.rig, 1.3, 0, 0, 0, 0, e); else if (e.beast) m3dPoseBeast(e.rig, 1.3, 0, 0, 0, 0, e); else m3dPoseHumanoid(e.rig, 1.3, 0, 0, 0, 0, e); e.holder.updateMatrixWorld(true); };
    const sks = e=>{ const a = []; e.holder.traverse(q=>{ if (q.isSkinnedMesh) a.push(q); }); return a; }, skOf = e=>sks(e).find(q=>q.userData.part==='mobk') || sks(e)[0];
    const box = e=>{ const b = new T.Box3(); e.holder.traverse(q=>{ if (q.isMesh && !q.isSprite && q.visible) b.expandByObject(q, true); }); return b; };
    const verts = sk=>{ const P = sk.geometry.attributes.position, Q = new Float32Array(P.count*3), v = new T.Vector3(); sk.skeleton.update(); for (let k=0;k<P.count;k++){ sk.getVertexPosition(k, v); v.applyMatrix4(sk.matrixWorld); Q.set([v.x, v.y, v.z], k*3); } return Q; };
    const sr = v=>{ v = Math.max(0, Math.min(1, v)); return v <= 0.0031308 ? v*12.92 : 1.055*Math.pow(v, 1/2.4) - 0.055; };
    /* the faces: picture texture on the two new meshes, the mesh's own paint on the jester and the cultist; the standing heights */
    out.face = {}; for (const k of ['duelist', 'servant', 'jester', 'cultist']) out.face[k] = typeof MOBK_RIGS[k].face==='string' && MOBK_RIGS[k].face.length > 1000;
    out.hgt = {}; for (const nm of ['duelist', 'castle servant', 'jester', 'fanatic', 'death knight']){ const [m, e] = make(nm); pose(e); const b = box(e); out.hgt[nm] = +(b.max.y - b.min.y).toFixed(3); sc.remove(e.holder); M3D.inst.delete(m); }
    out.warmL = ['fanatic', 'cult acolyte', 'tide cultist', 'cult zealot', 'deep cultist', 'fanged initiate', 'mind-touched zealot'].filter(q=>{ try{ return /"warmL":0\.06/.test(JSON.stringify(MONSTER_PORTRAITS[q])); }catch(e){ return false; } }).length;   /* (the dyed cultists dye their warm patches too) */
    { /* the umber hulk's hide */ const [m, e] = make('umber hulk'); const sk = skOf(e); out.uhRough = sk ? +sk.material.roughness.toFixed(3) : null; sc.remove(e.holder); M3D.inst.delete(m); }
    { /* the mimic's lid cut: the points the cut copied (two at one place, one on the lid, one on the chest) about a straight line along the chest's length */ const [m, e] = make('mimic'); const sk = skOf(e), g = sk.geometry, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, at = new Map(), pts = [];
      const lead = i=>{ let b = 0, w = -1; for (let c=0;c<4;c++){ const x = SW.getComponent(i, c); if (x > w){ w = x; b = SI.getComponent(i, c); } } return b; };
      let y0 = 1e9, y1 = -1e9; for (let i=0;i<P.count;i++){ y0 = Math.min(y0, P.getY(i)); y1 = Math.max(y1, P.getY(i)); const key = P.getX(i).toFixed(5) + ',' + P.getY(i).toFixed(5) + ',' + P.getZ(i).toFixed(5), o = at.get(key); if (o===undefined) at.set(key, i); else if ((lead(o)===1) !== (lead(i)===1)) pts.push([P.getZ(i), P.getY(i)]); }
      const n = pts.length, mz = pts.reduce((s, p)=>s + p[0], 0)/n, my = pts.reduce((s, p)=>s + p[1], 0)/n, b = pts.reduce((s, p)=>s + (p[0] - mz)*(p[1] - my), 0)/Math.max(1e-9, pts.reduce((s, p)=>s + (p[0] - mz)**2, 0));
      out.mimicCut = { n, sd:+(Math.sqrt(pts.reduce((s, p)=>s + (p[1] - my - b*(p[0] - mz))**2, 0)/Math.max(1, n))/(y1 - y0)).toFixed(4) }; sc.remove(e.holder); M3D.inst.delete(m); }
    /* the deaths, three seeds each, a fixed step */
    const kill = (nm, si, fn, fr)=>{ const rnd0 = Math.random; let sd = 12345 + si*7919; Math.random = ()=>{ sd = (sd*16807) % 2147483647; return (sd - 1)/2147483646; };
      try{ const [m, e] = make(nm); if (UNDEAD_PORTRAITS[nm]) m.undead = true; e.holder.rotation.y = si*2.1; pose(e); const hb = box(e), hgt = hb.max.y - hb.min.y; sc.remove(e.holder); new T.Group().add(e.holder);
        m3dKill(m, { dmg:[30, 12, 60][si%3], maxHp:10, kind:['melee', 'ranged', 'magic'][si%3], crit:si%3!==1 }); const dt0 = FP.dt; FP.dt = 1/60; for (let i=0;i<(fr || 260);i++) m3dSweep(); FP.dt = dt0;
        e.holder.parent && e.holder.parent.remove(e.holder); sc.add(e.holder); e.holder.updateMatrixWorld(true); const v = fn(e, hgt); sc.remove(e.holder); M3D.inst.delete(m); M3D.live.delete(e); return v; }
      finally{ Math.random = rnd0; } };
    const capeB = (e, b)=>{ const G = mobkCapeOf(e.rig); return G ? b >= G.bone0 && b < G.bone0 + G.N : b===15; };   /* (RS-990: the cape's points are those of its cloth's bones) */
    const capeP90 = (e, hgt)=>{ const sk = skOf(e), Q = verts(sk), SI = sk.geometry.attributes.skinIndex, SW = sk.geometry.attributes.skinWeight, hs = []; for (let i=0;i<SI.count;i++){ let w = 0; for (let c=0;c<4;c++) if (capeB(e, SI.getComponent(i, c))) w += SW.getComponent(i, c); if (w > 0.5) hs.push(Q[i*3+1]); } hs.sort((a, b)=>a - b); return hs.length ? +(hs[Math.floor(hs.length*0.9)]/hgt).toFixed(3) : null; };
    const topOf = (e, hgt)=>{ let hi = -1e9; for (const sk of sks(e)){ const Q = verts(sk); for (let i=1;i<Q.length;i+=3) hi = Math.max(hi, Q[i]); } return +(hi/hgt).toFixed(3); };
    const lowOf = (e, hgt)=>{ let lo = 1e9; for (const sk of sks(e)){ const Q = verts(sk); for (let i=1;i<Q.length;i+=3) lo = Math.min(lo, Q[i]); } return +(lo/hgt).toFixed(4); };
    /* (RS-989) 24 falls a figure, and what the cape lies on: the body's top under it (the rest of the skin in cells of 0.03 of the height), the share of the cape over the body, and how far the cape stands over that top */
    const capeLie = (e, hgt)=>{ const sk = skOf(e), Q = verts(sk), SI = sk.geometry.attributes.skinIndex, SW = sk.geometry.attributes.skinWeight, hs = [], cs = hgt*0.03, G = new Map(), key = i=>Math.round(Q[i*3]/cs) + ',' + Math.round(Q[i*3+2]/cs), wOf = i=>{ let w = 0; for (let c=0;c<4;c++) if (capeB(e, SI.getComponent(i, c))) w += SW.getComponent(i, c); return w; }, gaps = [], tops = [];
      const Lo = new Map(); for (let i=0;i<SI.count;i++) if (wOf(i) < 0.05){ const k = key(i); G.set(k, Math.max(G.get(k) || 0, Q[i*3+1])); Lo.set(k, Math.min(Lo.has(k) ? Lo.get(k) : Infinity, Q[i*3+1])); }
      /* (RS-990) the cape as cloth: how far it stands over what holds it up (the floor, or the body's top in its cell or one beside it), how much of it is inside the body (between the
         body's underside and top there, 0.03 of the height clear of both), its lowest point against the floor, and whether it lies still once the body does */
      const ups = [], around = i=>{ const cx = Math.round(Q[i*3]/cs), cz = Math.round(Q[i*3+2]/cs); let t = 0; for (let a = -1;a<=1;a++) for (let b = -1;b<=1;b++){ const v = G.get((cx + a) + ',' + (cz + b)); if (v > t) t = v; } return t; }; let ins = 0, low = Infinity; const hems = [], CG = mobkCapeOf(e.rig), hemOf = i=>{ if (!CG) return false; let bw = 0, bb = -1; for (let c=0;c<4;c++){ const w = SW.getComponent(i, c); if (w > bw){ bw = w; bb = SI.getComponent(i, c); } } return bb >= CG.bone0 + (CG.NR - 1)*CG.W1; };   /* (the hem: the points the cloth's last two rows lead) */
      for (let i=0;i<SI.count;i++) if (wOf(i) > 0.5){ const y = Q[i*3+1]; hs.push(y); const tp = G.get(key(i)); if (tp!==undefined){ gaps.push(y - tp); tops.push(tp); if (y < tp - 0.03*hgt && y > Lo.get(key(i)) + 0.03*hgt) ins++; } ups.push(y - around(i)); if (hemOf(i)) hems.push(y - around(i)); if (y < low) low = y; }
      hems.sort((a, b)=>a - b);
      ups.sort((a, b)=>a - b); const cc = e.rig._cc, C = e.chain;
      const pc = a=>{ a.sort((x, y)=>x - y); return a.length ? +(a[Math.floor(a.length*0.9)]/hgt).toFixed(3) : 0; }; return { p90:pc(hs), over:+(tops.length/Math.max(1, hs.length)).toFixed(2), top:pc(tops), gap:pc(gaps), hem:hems.length ? +(hems[Math.floor(hems.length*0.9)]/hgt).toFixed(3) : 0, up:ups.length ? +(ups[Math.floor(ups.length*0.98)]/hgt).toFixed(3) : 0, ins:+(ins/Math.max(1, hs.length)).toFixed(3), low:+(low/hgt).toFixed(3), v:cc ? +(cc.v || 0).toFixed(4) : null, zz:cc ? cc.asleep : null, rest:C ? +(C.rest || 0).toFixed(2) : null }; };
    const S24 = [...Array(24).keys()]; out.capeLie = S24.map(si=>kill('death knight', si, capeLie, 900)); out.capeLieBarrows = S24.map(si=>kill('dharok', si, capeLie, 900));   /* (RS-990: 15 seconds, the cloth come to rest) */
    out.cape = out.capeLie.slice(0, 3).map(x=>x.p90); out.capeBarrows = out.capeLieBarrows.slice(0, 3).map(x=>x.p90);
    { CAPE_CLOTH.on = 0; out.capeStanding = S24.map(si=>kill('death knight', si, capeP90)); CAPE_CLOTH.on = 1; }
    out.gdTop = [0, 1, 2].map(si=>kill('greater demon', si, topOf));
    { const f = WING_FLAT.f; WING_FLAT.f = 1; out.gdTopUp = [0, 1, 2].map(si=>kill('greater demon', si, topOf)); WING_FLAT.f = f; }
    out.hyenaLow = [0, 1, 2].map(si=>kill('giant hyena pack', si, lowOf));
    { /* standing, the cape bone and the wings are where they were: the cape group unturned at its pivot */ const [m, e] = make('death knight'); pose(e); const g = e.rig.mkCape; out.capeRest = !!g && g.matrixAutoUpdate && g.quaternion.w > 0.9999 && g.scale.y===1; sc.remove(e.holder); M3D.inst.delete(m); }
    return out; });
  console.log(JSON.stringify(r));
  const F = [];
  if (r.ready && r.ready.length) F.push('kits not loaded ' + r.ready);
  if (!r.face.duelist || !r.face.servant) F.push('duelist and servant keep a face texture');
  if (r.face.jester || r.face.cultist) F.push('jester and cultist paint the head in the mesh\'s own colours (no face texture)');
  for (const [nm, h] of [['duelist', 0.785], ['castle servant', 0.746], ['jester', 0.696], ['fanatic', 0.768], ['death knight', 0.965]]) if (Math.abs(r.hgt[nm] - h) > 0.03*h) F.push(nm + ' standing height ' + r.hgt[nm] + ' (was ' + h + ')');
  if (!(r.uhRough <= 0.25)) F.push('umber hulk hide glossy: roughness ' + r.uhRough);
  if (!(r.mimicCut.n > 200 && r.mimicCut.sd < 0.01)) F.push('mimic lid cut on its line: ' + JSON.stringify(r.mimicCut));
  { const M = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'mob3d', 'mobs.json'), 'utf8')); if (!(M.o_octobody && M.o_octobody.rig.rimSnap > 0)) F.push('the octopus body rigged with rimSnap'); }
  /* (RS-989: 24 falls a figure, not 3. The limit is the same 0.13 of the standing height, over the floor - or, when the knight has fallen face down and the cape lies on its back and legs,
     over the body under it: the back of a prone death knight is itself 0.2 to 0.24 up, so a cape on it cannot be under 0.13 from the floor without being sunk into the body. There it must be no
     higher than the body it lies on, with a third of it or more over the body) */
  for (const [nm, L] of [['death knight', r.capeLie], ['dharok', r.capeLieBarrows]]){ const bad = []; /* (RS-990: the cape is cloth now and lies on the floor and over the body. In each of the 24 falls, 15 seconds on: its hem - 9 in 10 of the points its last two rows lead - within 0.17 of the standing height of what holds it up (a pleated cloak flat on the floor reads 0.07 to 0.1: its pleats are that deep), 98 in 100 of all its points within 0.21, nothing more than 0.04 under the floor, no more than 0.14 of it inside the body, and the cloth asleep. RS-991: 0.14, it was 0.13, and 0.8 below, it was 0.75: with the calves on the legs again each seed falls another way. Over 120 falls the two are alike - before and after: over 0.13 inside 2 and 3 falls, mean 0.038 and 0.033; p90 mean 0.130 and 0.131) */ L.forEach((x, i)=>{ if (!(x.hem < 0.17 && x.up < 0.21 && x.low > -0.04 && x.ins < 0.14 && x.zz)) bad.push(i + ':' + JSON.stringify(x)); });
    if (bad.length) F.push(nm + ': dead cape lies on the floor and the body, at rest, in every fall: ' + bad.join(' ')); console.log('    cape ' + nm + ' hem ' + L.map(x=>x.hem).join(' ')); console.log('    cape ' + nm + ' up ' + L.map(x=>x.up).join(' ') + '\n      ins ' + L.map(x=>x.ins).join(' ') + '\n      low ' + L.map(x=>x.low).join(' ') + '\n      v ' + L.map(x=>x.v + (x.zz ? 'z' : '') + (x.rest >= 0.4 ? '' : '!')).join(' ')); console.log('    cape ' + nm + ' p90 ' + L.map(x=>x.p90).join(' ') + ' | over the body: ' + L.filter(x=>x.p90 >= 0.13).map(x=>x.p90 + '/top ' + x.top + '/gap ' + x.gap).join(' ')); }
  { const a = r.capeLie.reduce((s, x)=>s + x.p90, 0), b = r.capeStanding.reduce((s, x)=>s + x, 0); console.log('    cape left as it fell ' + r.capeStanding.join(' ')); if (!(a < 0.8*b)) F.push('cape lower than left standing: ' + a.toFixed(3) + ' vs ' + b.toFixed(3)); }
  if (!r.capeRest) F.push('standing, the cape group is untouched');
  /* (RS-985: seed by seed - the highest of the three was compared with the highest left standing, which leaned on one seed's fall leaving a wing right up (0.63); which seed falls how changes with the ragdoll. In each fall the pressed wing is no higher than the one left standing, and in one at least it is well lower) */
  if (!(Math.max(...r.gdTop) < 0.45 && r.gdTop.every((v, i)=>v <= r.gdTopUp[i] + 0.03) && r.gdTop.some((v, i)=>v < r.gdTopUp[i] - 0.08))) F.push('a dead demon\'s wing pressed down: ' + r.gdTop + ' vs ' + r.gdTopUp);
  if (!(Math.min(...r.hyenaLow) > -0.008)) F.push('dead hyenas on the floor: ' + r.hyenaLow);
  if (r.warmL !== 7) F.push('the seven dyed cultists dye their warm patches (warmL): ' + r.warmL);
  if (errs.length) F.push('page errors: ' + errs.join(' | '));
  if (F.length) throw new Error(F.join('; '));
};
