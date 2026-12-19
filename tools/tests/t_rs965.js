// RS-965: the dragons by image-to-3D (tools/mob3d qrig.py's chain mode, m3dDragonKit). One kit, 'dragon': a long-bodied western dragon,
// one skinned hide on 39 bones - body, chest, a neck of five links, the head and a hinged jaw, four legs of four bones, a tail of eight,
// three bones a wing. It is worn by the eleven four-legged dragons (DRG with mobk:'dragon'); the wyverns, forest wyrm, great wyrm,
// dragon turtle, plesiosaurus and King Black Dragon stay on the old figure. Checks: models/dragon.js one ASCII line; the earlier kits in
// models/ unchanged; a dragon built before its kit is the old figure, swapped in place as the kit when it comes; the kit's rig and bones;
// every wired portrait as long as its old figure, its spread wings as wide, its height within 10%; spread wings 1.6x as wide as folded;
// the jaw opens on the bite and the breath; the neck and tail bend with the old animation; the breath leaves from the mouth; the hide
// holds together through walk, wind-up, breath, bite and death; dead (RS-966) it lies on its belly on the floor, low, its wings flat, the same over three seeds;
// each colour's scales, belly and membranes by region; the scales' finish, not fur
const fs = require('fs'), path = require('path'), cp = require('child_process');
module.exports = async page=>{ const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200))); page.setDefaultTimeout(0);
  const ROOT = path.resolve(__dirname, '../..');
  { const f = path.join(ROOT, 'models', 'dragon.js'); if (!fs.existsSync(f)) throw new Error('models/dragon.js is there'); const t = fs.readFileSync(f, 'latin1');
    if (!t.startsWith("mobkLoaded('dragon','") || /[^\x00-\x7f]/.test(t) || t.includes('\r') || !t.includes('"dragon":1') || !t.includes('"neckJ":')) throw new Error('dragon.js: one ASCII line, mobkLoaded, a dragon rig'); }
  { const changed = []; let head = ''; try{ head = cp.execSync('git ls-tree --name-only HEAD models/', { cwd:ROOT, encoding:'utf8' }); }catch(e){ head = ''; }
    for (const p of head.split('\n').map(s=>s.trim()).filter(s=>/^models\/\w+\.js$/.test(s) && s!=='models/dragon.js')){ const was = cp.execSync('git show HEAD:' + p, { cwd:ROOT, maxBuffer:1 << 26 }), now = fs.readFileSync(path.join(ROOT, p)); if (!was.equals(now)) changed.push(p); }
    if (changed.length) throw new Error('the earlier kits are as they were: ' + changed); }

  const a = await page.evaluate(()=>{ const out = { st0:MOBK_ST.dragon || null };
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); G.player.wildWarned = 1; saveCurrentGame = ()=>{};
    const m = { nm:'blue dragon', x:0, y:0, alive:1, hp:5, maxHp:5 }, pt = m3dPortrait(m), e = m3dInstance(m, pt); e.pt = pt; M3D.inst.set(m, e);
    const sc = (typeof O3!=='undefined' && O3.scene) || (typeof FPD!=='undefined' && FPD.scene); if (sc) sc.add(e.holder);
    let skin = 0; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') skin++; });
    window.__w = { m, e, holder:e.holder, root0:e.root, H:e.H };
    try{ e.anim(e.rig, 1.3, 1, 0, 0, 0, e); out.posed = true; }catch(err){ out.posed = String(err); }
    const wired = Object.keys(MONSTER_PORTRAITS).filter(k=>MONSTER_PORTRAITS[k].paint===mpDragon && (MONSTER_PORTRAITS[k].o || {}).mobk==='dragon');
    const left = Object.keys(MONSTER_PORTRAITS).filter(k=>MONSTER_PORTRAITS[k].paint===mpDragon && !(MONSTER_PORTRAITS[k].o || {}).mobk);   /* (batch 15: the dragon turtle wears its own kit, dturtle - see t_rs972) */
    Object.assign(out, { names:mobkNames(pt), skin, wait:MOBK_WAIT.has(e), st:MOBK_ST.dragon, old:e.rig.drk==='drake' && !e.rig.mobkDragon, wired, left });
    return out; });
  console.log(JSON.stringify(a));
  if (a.st0) throw new Error('the dragon kit is not asked for before a dragon is built: ' + a.st0);
  if (a.names.join()!=='dragon' || a.skin || !a.old || !a.wait || a.st!=='load' || a.posed!==true) throw new Error('a dragon before its kit is the old figure, waiting: ' + JSON.stringify(a));
  if (a.wired.length!==11 || ['king black dragon'].some(k=>!a.left.includes(k))   /* (RS-977 wired the wyvern, the forest wyrm and the great wyrm on their own kits: t_rs977; RS-979 the plesiosaurus on the plesio kit: t_rs979) */) throw new Error('the eleven four-legged dragons wear the kit, the rest the old figure: ' + JSON.stringify(a));

  const b = await page.evaluate(async (wired)=>{ const T = THREE, out = { por:{}, var:{}, dead:[] };
    out.ready = await mobkReady(['dragon']);
    { const w = window.__w, e = M3D.inst.get(w.m); let skin = 0; w.e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') skin++; });
      out.swap = { same:e===w.e && w.e.holder===w.holder, newRoot:w.e.root!==w.root0 && !w.root0.parent, skin, kit:w.e.rig.mobkDragon, H:w.e.H===w.H, wait:MOBK_WAIT.has(w.e) }; }
    for (let i=-4;i<=4;i++) for (let j=-4;j<=4;j++) if (G.map[5+i] && G.map[5+i][5+j]!==undefined) G.map[5+i][5+j] = T_FLOOR;
    const keepDt = FP.dt; FP.dt = 1/30;
    const verts = sk=>{ const P = sk.geometry.attributes.position, n = P.count, Q = new Float32Array(n*3), v = new T.Vector3(); sk.skeleton.update(); for (let k=0;k<n;k++){ sk.getVertexPosition(k, v); v.applyMatrix4(sk.matrixWorld); Q[k*3] = v.x; Q[k*3+1] = v.y; Q[k*3+2] = v.z; } return Q; };
    const stretch = (sk, Q, top)=>{ const g = sk.geometry, P = g.attributes.position, I = g.index.array, s = sk.matrixWorld.getMaxScaleOnAxis(); let bad = 0, nan = 0;
      for (let k=0;k<Q.length;k++) if (!isFinite(Q[k])) nan++;
      for (let t=0;t<I.length;t+=3){ let worst = 0; for (const [a, c] of [[I[t], I[t+1]], [I[t+1], I[t+2]], [I[t], I[t+2]]]){ const r0 = s*Math.hypot(P.getX(a)-P.getX(c), P.getY(a)-P.getY(c), P.getZ(a)-P.getZ(c)), r1 = Math.hypot(Q[a*3]-Q[c*3], Q[a*3+1]-Q[c*3+1], Q[a*3+2]-Q[c*3+2]); if (r1 > 0.02*top) worst = Math.max(worst, r1/Math.max(1e-6, r0)); } if (worst > 2.5) bad++; }
      return { bad, tris:I.length/3, nan }; };
    const pose = (e, t, mv, wind, strike, ph, x)=>{ x = x || {}; e.fol = 0; e.mvS = mv; e.wph = ph; e._lt = performance.now()/1000; e.breathK = x.breath!=null ? x.breath : 9; e.lift = x.lift || 0; e.anim(e.rig, t, mv, wind, strike, 0, e); e.holder.updateMatrixWorld(true); };
    const box = e=>{ const bb = new T.Box3(); e.holder.updateMatrixWorld(true); e.holder.traverse(q=>{ if (q.isMesh && !q.isSprite && q.visible) bb.expandByObject(q, true); }); return bb; };
    /* the rig */ const R = MOBK_RIGS.dragon, S = MOBK_PARTS.dragon.skin; out.rig = { dragon:R.dragon, neckJ:R.neckJ.length, jaw:!!R.jaw, wings:R.wings.map(w=>w.length), bones:S.bones.length, tris:S.i ? null : 0,
      has:['neck', 'neck1', 'neck2', 'neck3', 'neck4', 'head', 'jaw', 'tail0', 'tail7', 'wa.L', 'wb.L', 'wc.L', 'wa.R', 'wb.R', 'wc.R', 'FL.paw', 'HR.up'].every(n=>S.bones.includes(n)) };
    /* sizes, against the old figure at the same portrait */
    for (const k of wired){ const p = MONSTER_PORTRAITS[k], o2 = Object.assign({}, p.o); delete o2.mobk; const eo = m3dInstance({ nm:k }, Object.assign({}, p, { o:o2 })), en = m3dInstance({ nm:k }, p);
      pose(eo, 1.3, 0, 0, 0, 0); pose(en, 1.3, 0, 0, 0, 0); const bo = box(eo), bn = box(en); pose(en, 1.3, 0, 1, 0, 0); const bs = box(en);
      out.por[k] = { kit:!!en.rig.mobkDragon, oL:+(bo.max.z - bo.min.z).toFixed(3), nL:+(bn.max.z - bn.min.z).toFixed(3), oS:+(bo.max.x - bo.min.x).toFixed(3), nF:+(bn.max.x - bn.min.x).toFixed(3), nS:+(bs.max.x - bs.min.x).toFixed(3), oT:+bo.max.y.toFixed(3), nT:+bn.max.y.toFixed(3), H:en.H===eo.H }; }
    /* one dragon through its poses */ { const m = { nm:'black dragon', x:5, y:5, hp:10, maxHp:10, alive:true }, e = m3dInstance(m, MONSTER_PORTRAITS['black dragon']); e.holder.position.set(5.5, 0, 5.5);
      const sc = (typeof FPD!=='undefined' && FPD.scene) || new T.Scene(); sc.add(e.holder); const sk = e.rig.skf, N = e.rig.necks[0]; pose(e, 1.3, 0, 0, 0, 0); const top = box(e).max.y;
      out.mat = { scales:sk.material.map && sk.material.map===m3dMat({}, '#ffffff', 'scales', true).map, fur:sk.material.map===m3dMat({}, '#ffffff', 'fur', true).map, skins:0 }; e.holder.traverse(q=>{ if (q.isSkinnedMesh) out.mat.skins++; });
      const jr = ()=>N.jaw.rotation.x, nk = ()=>N.J.map(j=>j.rotation.x), tl = ()=>e.rig.tailJ.map(x=>x.j.rotation.y);
      const j0 = jr(), n0 = nk(), t0 = tl(); pose(e, 1.3, 0, 0, 1, 0); const jb = jr(), nb = nk(); pose(e, 1.3, 0, 0, 0, 0, { breath:0.7 }); const jB = jr(); pose(e, 2.9, 0, 0, 0, 0); const t1 = tl();
      out.anim = { jaw0:+j0.toFixed(2), bite:+jb.toFixed(2), breath:+jB.toFixed(2), neckBend:+Math.max(...nb.map((x, i)=>Math.abs(x - n0[i]))).toFixed(3), tailWave:+Math.max(...t1.map((x, i)=>Math.abs(x - t0[i]))).toFixed(3) };
      /* the breath from its mouth: the point isoDrawBreath takes, by the nearest point of the hide */ pose(e, 1.3, 0, 0, 0, 0, { breath:0.7 }); { const v = N.mouth.clone(); N.head.localToWorld(v); const Q = verts(sk); let d = 1e9; for (let i=0;i<Q.length;i+=3) d = Math.min(d, Math.hypot(Q[i]-v.x, Q[i+1]-v.y, Q[i+2]-v.z)); out.mouth = { d:+d.toFixed(3), top:+top.toFixed(3), fwd:+(v.z - e.holder.position.z).toFixed(3) }; }
      /* the wings: folded at rest, spread in the wind-up */ pose(e, 1.3, 0, 0, 0, 0); const wf = box(e); pose(e, 1.3, 0, 1, 0, 0); const ws = box(e); out.wings = { fold:+(wf.max.x - wf.min.x).toFixed(3), spread:+(ws.max.x - ws.min.x).toFixed(3) };
      out.st = {}; for (const [nm, mv, w, s, ph, x] of [['stand', 0, 0, 0, 0], ['walkA', 0.5, 0, 0, 0.7], ['walkB', 0.5, 0, 0, 2.3], ['windup', 0, 1, 0, 0], ['breath', 0, 0, 0, 0, { breath:0.7 }], ['bite', 0, 0, 1, 0], ['flight', 0.6, 0, 0, 0.7, { lift:1 }]]){ pose(e, 1.3, mv, w, s, ph, x); out.st[nm] = stretch(sk, verts(sk), top); }
      sc.remove(e.holder); }
    /* dead, three seeds */ const rnd0 = Math.random;
    for (let si=0;si<3;si++){ let sd = 4242 + si*7919; Math.random = ()=>{ sd = (sd*16807) % 2147483647; return (sd - 1)/2147483646; };
      const m = { nm:'black dragon', x:5, y:5, hp:10, maxHp:10, alive:true }, e = m3dInstance(m, MONSTER_PORTRAITS['black dragon']); e.holder.position.set(5.5, 0, 5.5); e.holder.rotation.y = si*2.1; if (typeof FPD!=='undefined' && FPD.scene) FPD.scene.add(e.holder); if (!e.holder.parent) new T.Group().add(e.holder); M3D.inst.set(m, e);
      pose(e, 1.3, 0, 0, 0, 0); const top = box(e).max.y; m3dKill(m, { dmg:[30, 12, 60][si], maxHp:10, kind:['melee', 'ranged', 'magic'][si], crit:si!==1 }); for (let i=0;i<240;i++) m3dSweep(); e.holder.updateMatrixWorld(true);
      const sk = e.rig.skf, Q = verts(sk), hy = e.holder.matrixWorld.elements[13]; let lo = 1e9, hi = -1e9; for (let i=1;i<Q.length;i+=3){ lo = Math.min(lo, Q[i]); hi = Math.max(hi, Q[i]); }
      const up = new T.Vector3(0, 1, 0).applyQuaternion(e.rig.body.getWorldQuaternion(new T.Quaternion()));
      let wy = -1e9; { const BN = MOBK_PARTS.dragon.skin.bones, si = sk.geometry.attributes.skinIndex; for (let i=0;i<si.count;i++) if (/^w[abc]\./.test(BN[si.getX(i)])) wy = Math.max(wy, Q[i*3+1]); }   /* (RS-966: the wings' highest point) */
      out.dead.push({ low:+(lo - hy).toFixed(3), top:+((hi - hy)/top).toFixed(2), wing:+((wy - hy)/top).toFixed(2), upY:+up.y.toFixed(2), st:stretch(sk, Q, top) });
      e.holder.parent && e.holder.parent.remove(e.holder); M3D.inst.delete(m); M3D.live.delete(e); }
    Math.random = rnd0;
    /* each colour by region: the scales near its scale, the belly near its belly, the membranes darker than the scales */
    const lin = h=>{ const c = new T.Color(h); return c; }, K = S.k;
    for (const k of ['ancient dragon', 'black dragon', 'blue dragon', 'white dragon', 'greater forest wyrm']){ const o = MONSTER_PORTRAITS[k].o, g = mobkDragonGeo('dragon', o), C = g.attributes.color.array, sum = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
      for (let i=0;i<K.length;i++){ const s = sum[K[i]]; s[0] += C[i*3]; s[1] += C[i*3+1]; s[2] += C[i*3+2]; s[3]++; }
      const av = s=>s.slice(0, 3).map(x=>x/Math.max(1, s[3])), L = c=>0.2126*c[0] + 0.7152*c[1] + 0.0722*c[2], want = h=>{ const c = new T.Color(h); if (!(T.ColorManagement && T.ColorManagement.enabled)) c.convertSRGBToLinear(); return [c.r, c.g, c.b]; };
      const hue = c=>{ const q = new T.Color(c[0], c[1], c[2]), hsl = {}; q.getHSL(hsl); return hsl; };
      const sc = av(sum[1]), be = av(sum[2]), mb = av(sum[3]), ws = want(o.scale), wb = want(o.belly || o.scale);
      const dh = (a, b)=>{ const h1 = hue(a), h2 = hue(b); const d = Math.abs(h1.h - h2.h); return Math.min(d, 1 - d); };
      out.var[k] = { scaleL:+(L(sc)/Math.max(1e-4, L(ws))).toFixed(2), scaleH:+dh(sc, ws).toFixed(3), bellyL:+(L(be)/Math.max(1e-4, L(wb))).toFixed(2), bellyH:+dh(be, wb).toFixed(3), membDark:+(L(mb)/Math.max(1e-4, L(sc))).toFixed(2), sat:+hue(ws).s.toFixed(2) }; }
    FP.dt = keepDt; return out; }, a.wired);
  console.log(JSON.stringify(b));
  const A = (c, m)=>{ if (!c) throw new Error(m + ' :: ' + JSON.stringify(b).slice(0, 3000)); };
  A(b.ready && b.ready.dragon==='ok' && b.swap.same && b.swap.newRoot && b.swap.skin===1 && b.swap.kit && b.swap.H && !b.swap.wait, 'the dragon is rebuilt in place as the kit when it comes');
  A(b.rig.dragon===1 && b.rig.neckJ===6 && b.rig.jaw && b.rig.wings.every(n=>n===4) && b.rig.bones===39 && b.rig.has, 'the kit: a neck of five links, a jaw, three bones a wing, eight in the tail (39 bones)');
  for (const [k, d] of Object.entries(b.por)){ A(d.kit && d.H, k + ': wears the kit, at the old height H');
    A(d.nL >= d.oL*0.97, k + ': as long as the old figure (' + d.nL + ' vs ' + d.oL + ')'); A(d.nS >= d.oS*0.97, k + ': its spread wings as wide as the old figure\'s (' + d.nS + ' vs ' + d.oS + ')');
    A(Math.abs(d.nT/d.oT - 1) <= 0.1, k + ': as tall as the old figure within 10% (' + d.nT + ' vs ' + d.oT + ')'); }
  A(b.wings.spread >= 1.6*b.wings.fold, 'the wings spread 1.6x as wide as folded (' + b.wings.fold + ' -> ' + b.wings.spread + ')');
  A(b.anim.bite > b.anim.jaw0 + 0.35 && b.anim.breath > b.anim.jaw0 + 0.35, 'the jaw opens on the bite and the breath');
  A(b.anim.neckBend > 0.08 && b.anim.tailWave > 0.03, 'the neck chain and the tail bend with the old animation');
  A(b.mouth.d < 0.05*b.mouth.top && b.mouth.fwd > 0, 'the breath leaves from the mouth');
  A(b.mat.scales && !b.mat.fur && b.mat.skins===1, 'one skinned hide in the scales\' finish, no fur');
  for (const [nm, s] of Object.entries(b.st)) A(!s.nan && s.bad <= s.tris*(['stand', 'walkA', 'walkB', 'flight'].includes(nm) ? 0.004 : 0.012), 'the hide holds together: ' + nm + ' ' + s.bad + ' of ' + s.tris);
  for (const d of b.dead){ A(Math.abs(d.low) < 0.03 && d.top < 0.55 && d.upY > 0.9, 'dead (RS-966): on its belly on the floor, low - its top under 55% of its standing height ' + JSON.stringify(d)); A(d.wing < 0.5, 'dead (RS-966): the wings collapsed flat, under half its standing height ' + JSON.stringify(d)); A(!d.st.nan && d.st.bad <= d.st.tris*0.012, 'dead: the hide holds together ' + JSON.stringify(d.st)); }
  A(b.dead.every(d=>d.top===b.dead[0].top || Math.abs(d.top - b.dead[0].top) < 0.08), 'dead: the same over three seeds');
  for (const [k, v] of Object.entries(b.var)){ A(v.scaleL > 0.5 && v.scaleL < 2 && (v.scaleH < (v.sat < 0.5 ? 0.1 : 0.06)), k + ': the scales in its own colour ' + JSON.stringify(v));
    A(v.bellyL > 0.5 && v.bellyL < 2 && v.membDark < 1, k + ': the belly in its own colour, the membranes darker ' + JSON.stringify(v)); }
  A(!errs.length, 'no page errors: ' + errs.join(' | '));
  console.log('rs965 ok'); };
