// RS-982: the undead remake - realistic image-to-3D kits on the people's rig (tools/mob3d x_skel, x_zombie, x_ghoul, x_wight):
//   uskel   every skeleton rank (skeleton, risen skeleton, skeleton warrior/archer/mage/champion, skeletal warrior and knight), in place of
//           the sculpted skeleton (sk3) once the kit is here (sk3Wanted asks udKitOn); its eyes lit in the rank's colour at given points
//           (kitLitEye.at), each rank its own weapon (sword and shield, sword, bow, staff); hCap lets it stand as tall as the sculpted one
//   uzombie every zombie (the RS-958 zombie kit is kept, unused by them now), the bog zombie, drowned wretch and rot king by mobTint
//   ughoul  the ghouls and ghasts (the ghasts green by mobTint), lit yellow eyes found on the face
//   uwight  the wight and the revenant (red by mobTint), sword or axe, lit eyes at given points
// The liches stay on the sculpted skeleton (the lich kit tore at its sleeves), Karil and Ahrim keep their old figures (noKit).
// Checks: each kit loads skinned; the old size within 10% (head pivot height); the weapon in a hand; it stands on the floor; stretched
// edges under a limit standing, walking, in the wind-up and the strike; dead on the floor over three seeds and the same again for the
// same seed; lit eyes found; colour by region against the meshed picture; the stand-in is the old figure (sk3 for the skeletons) and
// swaps in place; the friendly skeleton and zombie (the necromancer's and the thralls) wear the kits; earlier kits unchanged.
const fs = require('fs'), path = require('path'), cp = require('child_process'), ROOT = path.join(__dirname, '..', '..');
const KITS = ['uskel', 'uzombie', 'ughoul', 'uwight'], LOG = !!process.env.RS982_LOG;
const PICS = { uskel:'x_skel_387337082117.png', uzombie:'x_zombie_25196160444.png', ughoul:'x_ghoul_663040495347.png', uwight:'x_wight_892052367901.png' };
module.exports = async page=>{ page.setDefaultTimeout(0);
  { const changed = []; let head = ''; try{ head = cp.execSync('git ls-tree --name-only HEAD models/', { cwd:ROOT, encoding:'utf8' }); }catch(e){ head = ''; }
    for (const p of head.split('\n').map(s=>s.trim()).filter(s=>/^models\/\w+\.js$/.test(s) && !KITS.includes(s.slice(7, -3)))){ const was = cp.execSync('git show HEAD:' + p, { cwd:ROOT, maxBuffer:1 << 26 }), now = fs.readFileSync(path.join(ROOT, p)); if (!was.equals(now)) changed.push(p); }
    if (changed.length) throw new Error('the earlier kits are as they were: ' + changed); }
  const pics = {}; for (const k in PICS) pics[k] = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'tools', 'mob3d', 'img', PICS[k])).toString('base64');
  const r = await page.evaluate(async ([KITS, pics])=>{ const T = THREE, out = { kits:{}, size:{}, weapon:{}, stretch:{}, ground:{}, dead:{}, col:{}, eyes:{}, standin:{}, other:{} };
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); saveCurrentGame = ()=>{}; const keepDt = FP.dt; FP.dt = 1/30;
    { const t0 = performance.now(); while (!(SK3.ok===true) && performance.now() - t0 < 90000){ sk3Init(); await new Promise(r=>setTimeout(r, 100)); } }
    const sc = new T.Scene(), V = ()=>new T.Vector3(), mon = nm=>({ nm, undead:true, x:5, y:5, hp:10, maxHp:10, alive:true });
    const make = (nm, pt, seed)=>{ const m = mon(nm); pt = pt || m3dPortrait(m); const e = m3dInstance(m, pt); e.pt = pt; if (seed != null) e.seed = seed; e.holder.position.set(5.5, 0, 5.5); sc.add(e.holder); M3D.inst.set(m, e); return [m, e]; };
    const drop = (m, e)=>{ e.holder.parent && e.holder.parent.remove(e.holder); M3D.inst.delete(m); M3D.live.delete(e); };
    const pose = (e, t, mv, wind, strike, ph)=>{ if (e.sk){ sk3Pose(t, mv, strike ? 0.44 : wind ? 0.3 : 0, 0, e.seed, e.rig, ph); e.holder.updateMatrixWorld(true); return; } e.fol = strike ? 0.3 : 0; e.mvS = mv; e.wph = ph; e.lift = 0; e._lt = performance.now()/1000; m3dPoseHumanoid(e.rig, t, mv, wind, strike, 0, e); e.holder.updateMatrixWorld(true); };
    const skOf = e=>{ let s = null; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk' && !s) s = q; }); return s; };
    const verts = sk=>{ sk.skeleton.update(); const n = sk.geometry.attributes.position.count, Q = new Float32Array(n*3), v = V(); for (let i=0;i<n;i++){ sk.getVertexPosition(i, v); v.applyMatrix4(sk.matrixWorld); Q[i*3] = v.x; Q[i*3+1] = v.y; Q[i*3+2] = v.z; } return Q; };
    const leadOf = (sk, kit)=>{ const nb = MOBK_PARTS[kit].skin.bones, si = sk.geometry.attributes.skinIndex, sw = sk.geometry.attributes.skinWeight, n = si.count, L = new Array(n); for (let i=0;i<n;i++){ let b = 0, bw = -1; for (let c=0;c<4;c++){ const w = sw.getComponent(i, c); if (w > bw){ bw = w; b = si.getComponent(i, c); } } L[i] = nb[b] || ''; } return L; };
    const stretch = (sk, Q)=>{ const P = sk.geometry.attributes.position, I = sk.geometry.index.array, S = sk.matrixWorld.getMaxScaleOnAxis(); let bad = 0; for (let t=0;t<I.length;t+=3) for (const [a, b] of [[I[t], I[t+1]], [I[t+1], I[t+2]], [I[t], I[t+2]]]){ const r0 = S*Math.hypot(P.getX(a)-P.getX(b), P.getY(a)-P.getY(b), P.getZ(a)-P.getZ(b)), r1 = Math.hypot(Q[a*3]-Q[b*3], Q[a*3+1]-Q[b*3+1], Q[a*3+2]-Q[b*3+2]); if (r1/Math.max(1e-6, r0) > 2.5 && r1 > 0.01) bad++; } return bad; };
    const box = e=>{ const b = new T.Box3(); e.holder.traverse(q=>{ if (q.isMesh && !q.isSprite && q.visible){ let p = q, w = false; while (p){ if (p===e.rig.weapon || p===e.rig.shield) w = true; p = p.parent; } if (!w) b.expandByObject(q, true); } }); return b; };
    const headY = e=>e.rig.head ? e.rig.head.getWorldPosition(V()).y : NaN;
    const POSES = { stand:[1.3, 0, 0, 0, 0], walkA:[1.3, 0.6, 0, 0, 0.7], walkB:[1.3, 0.6, 0, 0, 2.3], windup:[1.3, 0, 1, 0, 0], strike:[1.3, 0, 0, 1, 0] };
    /* the stand-ins, before any kit is here: the skeleton is the sculpted one (sk3Wanted), the wight its old figure, rebuilt in place when the kit comes */
    out.standin.skelBefore = sk3Wanted(mon('skeleton'));
    { const [m, e] = make('wight'); M3D.live.add(e); const w = { m, e, holder:e.holder, root0:e.root, skin:!!skOf(e), wait:MOBK_WAIT.has(e), names:mobkNames(e.pt).join() };
      out.ready = await mobkReady(KITS); const e2 = M3D.inst.get(m); out.standin.wight = { names:w.names, oldSkin:w.skin, waited:w.wait, same:e2===w.e && w.e.holder===w.holder, newRoot:w.e.root!==w.root0 && !w.root0.parent, skin:!!skOf(w.e), swapped:w.e.mkSwapped, wait:MOBK_WAIT.has(w.e) }; drop(m, e); }
    out.standin.skelAfter = sk3Wanted(mon('skeleton'));
    { const t0 = performance.now(); while (performance.now() - t0 < 3000 && !KITS.every(k=>MOBK_RIGS[k])) await new Promise(r=>setTimeout(r, 50)); }
    /* what stays: the liches on the sculpted skeleton, Karil and Ahrim on their old figures; the friendly ones wear the kits */
    out.other.lich = sk3Wanted(mon('lich')); out.other.archlich = sk3Wanted(mon('archlich'));
    out.other.karil = mobkNames(m3dPortrait(mon('Karil the Tainted'))).join(); out.other.ahrim = mobkNames(m3dPortrait(mon('Ahrim the Blighted'))).join();
    out.other.minionSkel = sk3Wanted({ nm:'skeleton', baseNm:'skeleton', undead:true, minion:true }) ? 'sk3' : mobkNames(m3dPortrait({ nm:'skeleton', baseNm:'skeleton', undead:true, minion:true })).join();
    out.other.minionArcher = mobkNames(m3dPortrait({ nm:'skeleton archer', baseNm:'skeleton archer', undead:true, minion:true })).join();
    out.other.thrallZombie = mobkNames(m3dPortrait({ nm:THRALL_KIND('greater thrall'), undead:true, minion:true }))[0];   /* (its stand-in, the RS-958 zombie, is named after it) */
    out.other.thrallSkel = sk3Wanted({ nm:THRALL_KIND('superior thrall'), undead:true, minion:true }) ? 'sk3' : 'kit';
    out.other.risen = sk3Wanted(mon('risen skeleton')) ? 'sk3' : mobkNames(m3dPortrait(mon('risen skeleton'))).join();
    /* the meshed picture's colours: the figure (the light ground flooded in from the border and left out), its top fifth the head, the rest the body */
    const picCol = async src=>{ const im = new Image(); im.src = src; await im.decode(); const W = im.width, H = im.height, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'); x.drawImage(im, 0, 0); const D = x.getImageData(0, 0, W, H).data;
      const bg = new Uint8Array(W*H), st = [], ok = i=>Math.min(D[i*4], D[i*4+1], D[i*4+2]) > 195 && Math.max(D[i*4], D[i*4+1], D[i*4+2]) - Math.min(D[i*4], D[i*4+1], D[i*4+2]) < 16;
      for (let xx=0;xx<W;xx++) st.push(xx, (H - 1)*W + xx); for (let y=0;y<H;y++) st.push(y*W, y*W + W - 1);
      while (st.length){ const i = st.pop(); if (bg[i] || !ok(i)) continue; bg[i] = 1; const xx = i % W, y = (i - xx)/W; if (xx > 0) st.push(i - 1); if (xx < W - 1) st.push(i + 1); if (y > 0) st.push(i - W); if (y < H - 1) st.push(i + W); }
      let y0 = 1e9, y1 = -1; for (let i=0;i<W*H;i++) if (!bg[i]){ const y = Math.floor(i/W); if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const acc = { head:[0, 0, 0, 0], body:[0, 0, 0, 0] }; for (let i=0;i<W*H;i++){ if (bg[i]) continue; const y = Math.floor(i/W), a = acc[(y - y0)/(y1 - y0) < 0.2 ? 'head' : 'body']; for (let q=0;q<3;q++) a[q] += D[i*4 + q]/255; a[3]++; }
      const res = {}; for (const g in acc) res[g] = acc[g].slice(0, 3).map(v=>+(v/acc[g][3]).toFixed(3)); return res; };
    const LIST = { 'skeleton':'uskel', 'skeleton archer':'uskel', 'skeleton mage':'uskel', 'skeleton champion':'uskel', 'skeletal knight':'uskel', 'zombie':'uzombie', 'the rot king':'uzombie', 'ghoul':'ughoul', 'ghast marauder':'ughoul', 'wight':'uwight', 'revenant':'uwight' };
    for (const k in LIST){ const kit = LIST[k], S = MOBK_PARTS[kit].skin; const [m, e] = make(k); const sk = skOf(e);
      out.kits[k] = { kit:mobkNames(e.pt)[0], skinned:!!(sk && sk.skeleton && sk.skeleton.bones.length===S.bones.length), sk3:!!e.sk, bones:S.bones.length, pts:sk ? sk.geometry.attributes.position.count : 0, tris:sk ? sk.geometry.index.count/3 : 0 };
      if (!sk){ drop(m, e); continue; }
      /* size against the old figure (the sculpted skeleton, or the portrait's old figure) by the head pivot's height, and on the floor */
      { const mo = mon(k); let eo; if (kit==='uskel'){ eo = sk3Instance(mo); } else { eo = m3dInstance(mo, e.pt.o.oldFig); } sc.add(eo.holder); eo.holder.position.set(5.5, 0, 5.5); pose(eo, ...POSES.stand); pose(e, ...POSES.stand); const bo = box(eo), bn = box(e);
        out.size[k] = { head:[headY(eo), headY(e)], top:[bo.max.y, bn.max.y] };
        const Q = verts(sk); let lo = 1e9; for (let i=1;i<Q.length;i+=3) lo = Math.min(lo, Q[i]); out.ground[k] = { low:+lo.toFixed(3), H:+bn.max.y.toFixed(3) }; eo.holder.parent && eo.holder.parent.remove(eo.holder); }
      /* the weapon in a hand: near one of the hand bones */
      { const want = e.pt.o.weapon || null, w = e.rig.weapon; let d = null; if (w){ const wp = w.getWorldPosition(V()); d = Math.min(...sk.skeleton.bones.filter((b, i)=>/^hand/.test(S.bones[i])).map(b=>b.getWorldPosition(V()).distanceTo(wp))); }
        out.weapon[k] = { want, has:!!w, d:d==null ? null : +(d/box(e).max.y).toFixed(3), shield:!!e.rig.shield }; }
      { const st = {}; for (const pn in POSES){ pose(e, ...POSES[pn]); st[pn] = stretch(sk, verts(sk)); } out.stretch[k] = st; }
      if (e.pt.o.kitLitEye){ let n = 0; e.holder.traverse(q=>{ if (q.userData.part==='eye') n++; }); out.eyes[k] = n; }
      drop(m, e);
      /* colour by region: the kit untinted, against its meshed picture */
      if (!out.col[kit] && pics[kit]){ const [m3, e3] = make('x' + kit, HUM(MKIT(kit, {}), 1)); const s3 = skOf(e3), L = leadOf(s3, kit), ref = await picCol(pics[kit]), C = s3.geometry.attributes.color, A = { head:[0, 0, 0, 0], body:[0, 0, 0, 0] };
        for (let i=0;i<C.count;i++){ const a = A[/^(head|jaw|neck)/.test(L[i]) ? 'head' : 'body']; a[0] += C.getX(i); a[1] += C.getY(i); a[2] += C.getZ(i); a[3]++; }
        out.col[kit] = {}; const sRGB = c=>c <= 0.0031308 ? 12.92*c : 1.055*Math.pow(c, 1/2.4) - 0.055; for (const gn in A) if (A[gn][3]) out.col[kit][gn] = { now:A[gn].slice(0, 3).map(q=>+sRGB(q/A[gn][3]).toFixed(3)), pic:ref[gn] }; drop(m3, e3); }
      /* death: on the floor, three seeds and the first again */
      if (!out.dead[kit]){ const D = [], rnd0 = Math.random; for (const seed of [11, 12, 13, 11]){ let sd = 12345 + seed*7919; Math.random = ()=>{ sd = (sd*16807) % 2147483647; return (sd - 1)/2147483646; }; const [m2, e2] = make(k, null, seed); pose(e2, ...POSES.stand); const hb = box(e2), hgt = hb.max.y - hb.min.y; sc.remove(e2.holder); FPD.scene && FPD.scene.add(e2.holder); if (!e2.holder.parent) new T.Group().add(e2.holder);
          m3dKill(m2, { dmg:30, maxHp:10, kind:'melee', crit:true }); for (let i=0;i<260;i++) m3dSweep(); e2.holder.parent && e2.holder.parent.remove(e2.holder); sc.add(e2.holder); e2.holder.updateMatrixWorld(true);
          const s2 = skOf(e2), Q = verts(s2); let lo = 1e9, hi = -1e9, sum = 0; for (let i=0;i<Q.length/3;i++){ const y = Q[i*3+1]; if (y < lo) lo = y; if (y > hi) hi = y; sum += Q[i*3]*0.31 + y*0.53 + Q[i*3+2]*0.17; }
          D.push({ seed, kind:e2.dkind, low:+lo.toFixed(3), lowH:+(lo/hgt).toFixed(3), top:+(hi/hgt).toFixed(2), sum:+sum.toFixed(1), bad:stretch(s2, Q) }); drop(m2, e2); }
        Math.random = rnd0; out.dead[kit] = D; } }
    FP.dt = keepDt; return out; }, [KITS, pics]);
  if (LOG) console.log(JSON.stringify(r, null, 1));
  const fail = (t, d)=>{ throw new Error(t + ': ' + JSON.stringify(d)); };
  if (!r.standin.skelBefore || r.standin.skelAfter) fail('the skeleton is the sculpted one until its kit is here, then the kit', r.standin);
  { const s = r.standin.wight; if (s.oldSkin || !s.waited || !s.same || !s.newRoot || !s.skin || s.swapped!==1 || s.wait) fail('before its kit is here the wight is the old figure, and is rebuilt in place as the kit', s); }
  const o = r.other; if (!o.lich || !o.archlich) fail('the liches stay on the sculpted skeleton', o); if (o.karil || o.ahrim) fail('Karil and Ahrim keep their old figures', o);
  if (o.minionSkel!=='uskel' || o.minionArcher!=='uskel' || o.thrallZombie!=='uzombie' || o.thrallSkel!=='kit' || o.risen!=='uskel') fail("the friendly skeletons and zombies (the necromancer's, the thralls) and the risen skeleton wear the kits", o);
  for (const k in r.kits){ const a = r.kits[k]; if (!a.skinned || a.sk3) fail('the ' + k + ' wears its kit, skinned on its bones', a); }
  for (const k in r.size){ const s = r.size[k].head, q = s[1]/s[0]; if (!(q > 0.9 && q < 1.1)) fail('the ' + k + ' keeps the old size within 10% (by the head pivot)', r.size[k]); }
  for (const k in r.ground){ const g = r.ground[k]; if (Math.abs(g.low) > 0.03*g.H) fail('the ' + k + ' stands on the floor', g); }
  for (const k in r.weapon){ const w = r.weapon[k]; if (w.want && (!w.has || !(w.d < 0.12))) fail('the ' + k + ' holds its ' + w.want + ' in a hand', w); }
  if (!r.weapon['skeleton'].shield || !r.weapon['skeleton champion'].shield || r.weapon['skeleton archer'].want!=='bow' || r.weapon['skeleton mage'].want!=='staff' || r.weapon['revenant'].want!=='axe' || r.weapon['wight'].want!=='sword') fail('each rank keeps its gear (sword and shield, bow, staff, axe)', r.weapon);
  const LIM = { uskel:[100, 500], uzombie:[30, 80], ughoul:[30, 80], uwight:[80, 400] };   /* (stretched edges of about 45,000 to 90,000: standing and walking, the wind-up and strike; the skeleton's between its mail sleeves and ribs as the archer draws both arms up, the wight's along the cloak's edge by the sword arm) */
  for (const k in r.stretch){ const st = r.stretch[k], L = LIM[r.kits[k].kit]; for (const pn in st){ const hard = pn==='windup' || pn==='strike'; if (st[pn] > (hard ? L[1] : L[0])) fail('the ' + k + ' is not torn in the ' + pn + ' pose (limits ' + L + ')', st); } }
  for (const k in r.eyes) if (r.eyes[k]!==2) fail('the ' + k + "'s two lit eyes are found", r.eyes);
  if (Object.keys(r.eyes).length < 6) fail('the skeletons, ghouls and wights have lit eyes', r.eyes);
  const DEADLIM = { uskel:800, uzombie:400, ughoul:400, uwight:1000 };
  for (const kit in r.dead){ const D = r.dead[kit];
    for (const d of D){ if (d.low > 0.03 || d.lowH < -0.03 || d.top > 0.9) fail('the dead ' + kit + ' lies on the floor, not left standing', D); if (d.kind!=='man') fail('the dead ' + kit + ' falls as one of the people (the skeleton collapses whole)', D); if (d.bad > DEADLIM[kit]) fail('the dead ' + kit + ' is not torn', D); }
    if (Math.abs(D[0].sum - D[3].sum) > Math.max(2, Math.abs(D[0].sum)*0.002) || D[0].low!==D[3].low) fail('the dead ' + kit + ' lies the same again for the same seed', D); }
  const COL_TOL = 0.15;   /* (largest channel difference of a region's mean against the picture's) */
  for (const kit of KITS){ const c = r.col[kit]; if (!c || Object.keys(c).length < 2) fail('the ' + kit + "'s colours were measured", c);
    for (const g in c){ const d = Math.max(...[0, 1, 2].map(q=>Math.abs(c[g].now[q] - c[g].pic[q]))); if (d > COL_TOL) fail('the ' + kit + "'s " + g + " is the picture's colour (within " + COL_TOL + ')', c); } }
  console.log('kits ' + Object.keys(r.kits).map(k=>k + ' ' + r.kits[k].kit + ' ' + r.kits[k].bones + ' bones ' + r.kits[k].pts + ' points ' + r.kits[k].tris + ' triangles').join('; '));
  console.log('size (head pivot) ' + Object.keys(r.size).map(k=>k + ' ' + r.size[k].head.map(v=>v.toFixed(3)).join(' -> ') + ' (' + (r.size[k].head[1]/r.size[k].head[0]).toFixed(3) + ', top ' + (r.size[k].top[1]/r.size[k].top[0]).toFixed(2) + ')').join('; '));
  console.log('weapon ' + JSON.stringify(r.weapon)); console.log('ground ' + JSON.stringify(r.ground)); console.log('stretch ' + JSON.stringify(r.stretch)); console.log('eyes ' + JSON.stringify(r.eyes)); console.log('other ' + JSON.stringify(r.other));
  console.log('dead ' + Object.keys(r.dead).map(k=>k + ' ' + r.dead[k].map(d=>'#' + d.seed + ' ' + d.kind + ' low ' + d.low + ' top ' + d.top + ' bad ' + d.bad).join(', ')).join('; ')); console.log('colour ' + JSON.stringify(r.col)); };
