// RS-983: the arachnids remade from image-to-3D meshes, rigged by tools/mob3d/arachrig.py (a new rig kind: the mesh seen from above,
// each limb a thin region of the top map with a chain of three bones, a pincer two and a finger, a scorpion's tail six links) and worn
// by m3dArachKit on the old m3dArachnid figure's own records: the old animation turns the kit's hips, upper legs, claws and tail.
// The scorpion kit (giant scorpion, giant desert scorpion dyed sand, the swarm's members), the spider kit (giant spider, cave spider,
// frost spider dyed ice with its spikes and blue eyes, the broodmother) and the crab kit (giant crab).
// Checks: each kit file is one ASCII line; before its kit is here a creature is the old figure, rebuilt in place as the kit; a kit loads
// skinned with eight legs, its bones, pincers and tail; the old size kept within 10% (the length, the crab by its span); the hide rests
// on the floor through a stride and every foot comes down and lifts; the kit's joints turn exactly as the old figure's through a
// stride, a wind-up and a strike; nothing is torn beyond each kit's count; dead it lies on its back on the floor over three seeds;
// the spider's eyes are lit (the frost spider's blue, with its ice), the others have none; the hide's colours are the picture's; the
// variants keep their identities; the swarm's members wear the kit; the earlier kits are unchanged.
const fs = require('fs'), path = require('path'), cp = require('child_process'), ROOT = path.join(__dirname, '..', '..');
const KITS = ['scorpion', 'spider', 'crab'], LOG = !!process.env.RS983_LOG;
const SPEC = { scorpion:{ nm:'giant scorpion', ent:'a_scorpion', bones:38, claws:2, tail:6, tear:20, deadTear:40, size:'len' },
  spider:{ nm:'giant spider', ent:'a_tarantula', bones:38, claws:0, tail:0, tear:260, deadTear:480, size:'len' },
  crab:{ nm:'giant crab', ent:'a_crab', bones:38, claws:2, tail:0, tear:200, deadTear:90, size:'wid' } };
module.exports = async page=>{ page.setDefaultTimeout(0);
  { const changed = []; let head = ''; try{ head = cp.execSync('git ls-tree --name-only HEAD models/', { cwd:ROOT, encoding:'utf8' }); }catch(e){ head = ''; }
    for (const p of head.split('\n').map(s=>s.trim()).filter(s=>/^models\/\w+\.js$/.test(s) && !KITS.includes(s.slice(7, -3)))){ const was = cp.execSync('git show HEAD:' + p, { cwd:ROOT, maxBuffer:1 << 26 }), now = fs.readFileSync(path.join(ROOT, p)); if (!was.equals(now)) changed.push(p); }
    if (changed.length) throw new Error('the earlier kits are as they were: ' + changed); }
  const mobs = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'mob3d', 'mobs.json'), 'utf8')), pics = {};
  for (const k of KITS){ const t = fs.readFileSync(path.join(ROOT, 'models', k + '.js'), 'utf8'); if (!new RegExp("^mobkLoaded\\('" + k + "','[A-Za-z0-9+/=]+',\\{.*\\}\\);\\n$").test(t) || /[^\x00-\x7f]/.test(t) || t.split('\n').length!==2) throw new Error('models/' + k + '.js is one ASCII line that hands the kit over');
    pics[k] = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'tools', 'mob3d', 'img', mobs[SPEC[k].ent].img)).toString('base64'); }
  const r = await page.evaluate(async ([SPEC, pics])=>{ const T = THREE, out = {};
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); saveCurrentGame = ()=>{}; const keepDt = FP.dt; FP.dt = 1/30;
    const PT = k=>MONSTER_PORTRAITS[k], sc = new T.Scene(), V = ()=>new T.Vector3();
    const make = (k, pt, seed)=>{ const m = { nm:k, x:5, y:5, hp:10, maxHp:10, alive:true }; const e = m3dInstance(m, pt || PT(k)); e.pt = pt || PT(k); if (seed != null) e.seed = seed; e.holder.position.set(5.5, 0, 5.5); sc.add(e.holder); M3D.inst.set(m, e); return [m, e]; };
    const drop = (m, e)=>{ e.holder.parent && e.holder.parent.remove(e.holder); M3D.inst.delete(m); M3D.live.delete(e); };
    const pose = (e, t, mv, wind, strike, ph)=>{ e.fol = strike ? 0.3 : 0; e.mvS = mv; e.wph = ph; e.lift = 0; e._lt = performance.now()/1000; e.anim(e.rig, t, mv, wind, strike, 0, e); e.holder.updateMatrixWorld(true); };
    const skOf = e=>{ let s = null; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk' && !s) s = q; }); return s; };
    const verts = sk=>{ sk.skeleton.update(); const n = sk.geometry.attributes.position.count, Q = new Float32Array(n*3), v = V(); for (let i=0;i<n;i++){ sk.getVertexPosition(i, v); v.applyMatrix4(sk.matrixWorld); Q[i*3] = v.x; Q[i*3+1] = v.y; Q[i*3+2] = v.z; } return Q; };
    const stretch = (sk, Q)=>{ const P = sk.geometry.attributes.position, I = sk.geometry.index.array, S = sk.matrixWorld.getMaxScaleOnAxis(); let bad = 0; for (let t=0;t<I.length;t+=3) for (const [a, b] of [[I[t], I[t+1]], [I[t+1], I[t+2]], [I[t], I[t+2]]]){ const r0 = S*Math.hypot(P.getX(a)-P.getX(b), P.getY(a)-P.getY(b), P.getZ(a)-P.getZ(b)), r1 = Math.hypot(Q[a*3]-Q[b*3], Q[a*3+1]-Q[b*3+1], Q[a*3+2]-Q[b*3+2]); if (r1/Math.max(1e-6, r0) > 2.5 && r1 > 0.01) bad++; } return bad; };
    const qbox = Q=>{ const b = new T.Box3(), v = V(); for (let i=0;i<Q.length;i+=3) b.expandByPoint(v.set(Q[i], Q[i+1], Q[i+2])); return b; };
    const obox = e=>{ const b = new T.Box3(); e.holder.traverse(q=>{ if (q.isMesh && !q.isSprite && q.visible) b.expandByObject(q, true); }); return b; };
    const oldOf = pt=>Object.assign({}, pt, { o:Object.assign({}, pt.o, { mobk:undefined }) });
    const glow = e=>{ const c = []; e.rig.fix.children.forEach(q=>{ if (q.isMesh && !q.isSkinnedMesh && q.geometry.type==='SphereGeometry'){ const mt = q.material; c.push((mt.emissive && mt.emissive.getHex() ? mt.emissive : mt.color).getHexString()); } }); return c; };   /* (the lit eyes and the frost spider's ice as built: looked for with the parts unmerged, see the variants) */
    const cones = e=>{ let n = 0; e.root.traverse(q=>{ if (q.isMesh && q.geometry.type==='ConeGeometry') n++; }); return n; };
    const sRGB = c=>c <= 0.0031308 ? 12.92*c : 1.055*Math.pow(c, 1/2.4) - 0.055;
    const hide = sk=>{ const C = sk.geometry.attributes.color, m = [0, 0, 0]; for (let i=0;i<C.count;i++){ m[0] += sRGB(C.getX(i))/C.count; m[1] += sRGB(C.getY(i))/C.count; m[2] += sRGB(C.getZ(i))/C.count; } return m.map(v=>+v.toFixed(3)); };
    const band = (A, a, b)=>{ A.sort((p, q)=>p[0] - q[0]); const s = A.slice(Math.floor(A.length*a), Math.floor(A.length*b)), m = [0, 0, 0]; for (const p of s) for (let q=0;q<3;q++) m[q] += p[q + 1]/s.length; return m.map(v=>+v.toFixed(3)); };
    const POSES = { stand:[1.3, 0, 0, 0, 0], walkA:[1.3, 0.6, 0, 0, 0.7], walkB:[1.3, 0.6, 0, 0, 2.3], windup:[1.3, 0, 1, 0, 0], strike:[1.3, 0, 0, 1, 0] };
    for (const kit in SPEC){ const S0 = SPEC[kit], K = S0.nm, o = out[kit] = {};
      /* the stand-in: the old figure, rebuilt in place as the kit */
      { const [m, e] = make(K); M3D.live.add(e); const w = { holder:e.holder, root0:e.root, skin:!!skOf(e), wait:MOBK_WAIT.has(e), names:mobkNames(PT(K)).join(), arach:!!e.rig.mobkArach, legs:e.rig.legs.length };
        o.ready = await mobkReady([kit]); const e2 = M3D.inst.get(m);
        o.standin = { names:w.names, oldSkin:w.skin, oldArach:w.arach, oldLegs:w.legs, waited:w.wait, same:e2===e && e.holder===w.holder, newRoot:e.root!==w.root0 && !w.root0.parent, skin:!!skOf(e), arach:e.rig.mobkArach, wait:MOBK_WAIT.has(e) }; drop(m, e); }
      const S = MOBK_PARTS[kit].skin, R = MOBK_RIGS[kit], [m, e] = make(K), sk = skOf(e), [mo, eo] = make(K, oldOf(PT(K)));
      o.kit = { skinned:!!(sk && sk.skeleton && sk.skeleton.bones.length===S.bones.length), bones:S.bones.length, pts:sk.geometry.attributes.position.count, tris:sk.geometry.index.count/3, arach:R.arach, legs:e.rig.legs.length, oldLegs:eo.rig.legs.length, claws:(e.rig.claws || []).length, oldClaws:(eo.rig.claws || []).length, tail:(e.rig.tail || []).length, oldTail:(eo.rig.tail || []).length, kind:m3dDeathKind(e, m), oldKind:m3dDeathKind(eo, mo), oldArach:!!eo.rig.mobkArach };
      { pose(eo, ...POSES.stand); pose(e, ...POSES.stand); const bo = obox(eo), Q = verts(sk), bn = qbox(Q);
        o.size = { top:[+bo.max.y.toFixed(3), +bn.max.y.toFixed(3)], len:[+(bo.max.z - bo.min.z).toFixed(3), +(bn.max.z - bn.min.z).toFixed(3)], wid:[+(bo.max.x - bo.min.x).toFixed(3), +(bn.max.x - bn.min.x).toFixed(3)] }; o.H = bn.max.y; }
      o.stretch = {}; for (const pn in POSES){ pose(e, ...POSES[pn]); o.stretch[pn] = stretch(sk, verts(sk)); }
      /* a stride: the kit's joints against the old figure's, the hide on the floor, every foot down and up */
      { const N = 8, per = 2*Math.PI/(e.rig.gait || 16), key = L=>L.up || L.fe || L.me; const part = { leg:0, hip:0, claw:0, finger:0, tail:0 }, up2 = (k, v)=>{ part[k] = Math.max(part[k], v); dMax = Math.max(dMax, v); }; let dMax = 0, lowMin = 1e9, lowMax = -1e9, bad = 0; const ty = e.rig.legs.map(()=>[1e9, -1e9]);
        const foot = e.rig.legs.map(()=>[]); { const SI = sk.geometry.attributes.skinIndex, SW = sk.geometry.attributes.skinWeight, bn = S.bones.map(b=>typeof b==='string' ? b : (b.n || b.name || b[0])); for (let i=0;i<SI.count;i++){ let bw = 0, bi = 0; for (const c of ['X', 'Y', 'Z', 'W']){ const w = SW['get' + c](i); if (w > bw){ bw = w; bi = SI['get' + c](i); } } const q = /^l(\d)c$/.exec(bn[bi] || ''); if (q) foot[+q[1]].push(i); } }   /* (a foot: the hide on a leg's last bone) */
        pose(e, ...POSES.stand); pose(eo, ...POSES.stand); const h0 = e.rig.legs.map(L=>L.hip.rotation.y), o0 = eo.rig.legs.map(L=>L.hip.rotation.y), t0 = (e.rig.tail || []).map(j=>j.rotation.x), q0 = (eo.rig.tail || []).map(j=>j.rotation.x), c0 = (e.rig.claws || []).map(W=>W.g.rotation.clone()), d0 = (eo.rig.claws || []).map(W=>W.g.rotation.clone());   /* (the turns from the stand: the old figure's pincers and hips are built at their own angles, the kit's at the mesh's) */
        const cmp = ()=>{ e.rig.legs.forEach((L, i)=>{ const O = eo.rig.legs[i]; up2('leg', Math.abs(key(L).rotation.z - key(O).rotation.z)); up2('hip', Math.abs((L.hip.rotation.y - h0[i]) - (O.hip.rotation.y - o0[i]))); });
          (e.rig.claws || []).forEach((W, j)=>{ const O = eo.rig.claws[j]; for (const ax of ['x', 'y', 'z']){ up2('claw', Math.abs((W.g.rotation[ax] - c0[j][ax]) - (O.g.rotation[ax] - d0[j][ax]))); up2('finger', Math.abs(W.f1.rotation[ax] - O.f1.rotation[ax])); } });
          (e.rig.tail || []).forEach((j, i)=>{ up2('tail', Math.abs((j.rotation.x - t0[i]) - (eo.rig.tail[i].rotation.x - q0[i]))); }); };
        for (let i=0;i<N;i++){ const a = [1.3 + per*i/N, 1, 0, 0, 2*Math.PI*i/N]; pose(e, ...a); pose(eo, ...a); cmp(); const Q = verts(sk), b = qbox(Q); lowMin = Math.min(lowMin, b.min.y); lowMax = Math.max(lowMax, b.min.y); bad = Math.max(bad, stretch(sk, Q));
          foot.forEach((F, li)=>{ let y = 1e9; for (const i of F) y = Math.min(y, Q[i*3+1]); ty[li][0] = Math.min(ty[li][0], y); ty[li][1] = Math.max(ty[li][1], y); }); }
        for (const pn of ['windup', 'strike']){ pose(e, ...POSES[pn]); pose(eo, ...POSES[pn]); cmp(); }
        let reach = 0; { pose(e, ...POSES.stand); const a = (e.rig.claws || []).map(W=>W.tm.getWorldPosition(V())); pose(e, ...POSES.windup); (e.rig.claws || []).forEach((W, j)=>{ reach = Math.max(reach, W.tm.getWorldPosition(V()).distanceTo(a[j])); }); }
        o.stride = { follow:+dMax.toFixed(6), part, low:[+(lowMin/o.H).toFixed(3), +(lowMax/o.H).toFixed(3)], bad, down:ty.map(q=>+(q[0]/o.H).toFixed(3)), lift:ty.map(q=>+((q[1] - q[0])/o.H).toFixed(3)), clawMove:+(reach/o.H).toFixed(2) }; }
      /* the hide's colours against the picture it was made from */
      { const im = new Image(); im.src = pics[kit]; await im.decode(); const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const x = cv.getContext('2d'); x.drawImage(im, 0, 0); const D = x.getImageData(0, 0, cv.width, cv.height).data, px = [], vx = [];
        for (let q=0;q<D.length;q+=16) if (Math.min(D[q], D[q+1], D[q+2]) < 215) px.push([0.2126*D[q] + 0.7152*D[q+1] + 0.0722*D[q+2], D[q]/255, D[q+1]/255, D[q+2]/255]);
        const C = MOBK_PARTS[kit].skin.geo ? null : null, G0 = mobkArachGeo(kit).attributes, Cc = G0.color, Nn = G0.normal;
        for (let i=0;i<Cc.count;i+=2){ if (Nn.getY(i) < 0.3) continue; const c = [sRGB(Cc.getX(i)), sRGB(Cc.getY(i)), sRGB(Cc.getZ(i))]; vx.push([0.2126*c[0] + 0.7152*c[1] + 0.0722*c[2], c[0], c[1], c[2]]); }
        o.col = { dark:{ now:band(vx, 0.15, 0.45), pic:band(px, 0.15, 0.45) }, mid:{ now:band(vx, 0.55, 0.85), pic:band(px, 0.55, 0.85) } }; }
      drop(m, e); drop(mo, eo);
      /* death: on its back on the floor, three seeds */
      { const D = [], rnd0 = Math.random; for (const seed of [11, 12, 13]){ let sd = 12345 + seed*7919; Math.random = ()=>{ sd = (sd*16807) % 2147483647; return (sd - 1)/2147483646; }; const [m2, e2] = make(K, null, seed); pose(e2, ...POSES.stand); const hgt = qbox(verts(skOf(e2))).max.y; sc.remove(e2.holder); FPD.scene && FPD.scene.add(e2.holder); if (!e2.holder.parent) new T.Group().add(e2.holder);
          m3dKill(m2, { dmg:30, maxHp:10, kind:'melee', crit:true }); for (let i=0;i<260;i++) m3dSweep(); e2.holder.parent && e2.holder.parent.remove(e2.holder); sc.add(e2.holder); e2.holder.updateMatrixWorld(true);
          const s2 = skOf(e2), Q = verts(s2), b = qbox(Q), up = new T.Vector3(0, 1, 0).applyQuaternion(e2.rig.body.getWorldQuaternion(new T.Quaternion()));
          D.push({ seed, kind:e2.dkind, low:+(b.min.y - e2.holder.position.y).toFixed(3), top:+(b.max.y/hgt).toFixed(2), upY:+up.y.toFixed(2), bad:stretch(s2, Q) }); drop(m2, e2); }
        Math.random = rnd0; o.dead = D; } }
    /* the variants */
    { const V2 = {}; for (const k of ['giant scorpion', 'giant desert scorpion', 'giant spider', 'cave spider', 'frost spider', 'spider broodmother', 'giant crab']){ const [m, e] = make(k), sk = skOf(e); pose(e, ...POSES.stand); const b = sk ? qbox(verts(sk)) : null;
        V2[k] = { kit:e.rig.mobkArach || null, col:sk ? hide(sk) : null, top:b ? +b.max.y.toFixed(3) : 0, len:b ? +(b.max.z - b.min.z).toFixed(3) : 0, }; drop(m, e); }
      { const sk0 = M3D_SKIN; M3D_SKIN = false; if (M3D.tpl) M3D.tpl.clear(); for (const k in V2){ const [m, e] = make(k); V2[k].eyes = glow(e); V2[k].cones = cones(e); drop(m, e); } M3D_SKIN = sk0; if (M3D.tpl) M3D.tpl.clear(); }   /* (the parts as built, not merged into skinned meshes) */
      V2.sameCave = PT('cave spider')===PT('giant spider') || PT('cave spider').o===PT('giant spider').o; out.vars = V2;
      const [m, e] = make('giant scorpion swarm'); let n = 0, kits = 0, sk = 0; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') sk++; }); for (const s of e.rig.subs || []){ n++; if (s.meta && s.meta.rig && s.meta.rig.mobkArach==='scorpion') kits++; }
      out.swarm = { n, kits, sk }; drop(m, e); }
    FP.dt = keepDt; return out; }, [SPEC, pics]);
  if (LOG) console.log(JSON.stringify(r, null, 1));
  const fail = (t, d)=>{ throw new Error(t + ': ' + JSON.stringify(d)); }, near = (a, b, t)=>a.every((v, i)=>Math.abs(v - b[i]) <= t);
  for (const kit of KITS){ const S = SPEC[kit], o = r[kit], nm = S.nm;
    { const s = o.standin; if (s.names!==kit || s.oldSkin || s.oldArach || s.oldLegs!==8 || !s.waited || !s.same || !s.newRoot || !s.skin || s.arach!==kit || s.wait) fail('before its kit is here the ' + nm + ' is the old figure, and is rebuilt in place as the kit', s); }
    { const a = o.kit; if (!a.skinned || a.bones!==S.bones || a.arach!==1 || a.legs!==8 || a.oldLegs!==8 || a.claws!==S.claws || a.claws!==a.oldClaws || a.tail!==S.tail || a.tail!==a.oldTail || a.kind!=='bug' || a.oldKind!=='bug' || a.oldArach) fail('the ' + nm + ' wears the ' + kit + ' kit, skinned on its ' + S.bones + ' bones: eight legs, the old figure\'s pincers and tail', a);
 }
    { const q = o.size[S.size][1]/o.size[S.size][0]; if (!(q > 0.9 && q < 1.1)) fail('the ' + nm + ' keeps the old ' + (S.size==='len' ? 'length' : 'span') + ' within 10%', o.size); }
    { const s = o.stride; if (!(s.follow < 1e-6)) fail('the ' + nm + '\'s hips, upper legs, pincers and tail turn as the old figure\'s', s);
      if (!(s.low[0] > -0.03 && s.low[1] < 0.08)) fail('the ' + nm + ' rests on the floor through a stride', s);
      if (!s.down.every(v=>v < 0.08) || !(s.lift.filter(v=>v > 0.02).length >= 6)) fail('the ' + nm + '\'s feet come down to the floor and lift', s);
      if (S.claws && !(s.clawMove > 0.1)) fail('the ' + nm + '\'s pincers rise in the wind-up', s);
      if (s.bad > S.tear) fail('the ' + nm + ' is not torn through a stride', s); }
    for (const pn in o.stretch) if (o.stretch[pn] > S.tear) fail('the ' + nm + ' is not torn in the ' + pn, o.stretch);
    for (const d of o.dead) if (d.kind!=='bug' || !(d.upY < -0.9) || !(Math.abs(d.low) < 0.012) || !(d.top < 1.5) || d.bad > S.deadTear) fail('dead the ' + nm + ' lies on its back on the floor', o.dead);
    { const c = o.col; if (kit==='crab'){ if (!(c.mid.now[0] > c.mid.now[1] && c.mid.now[1] > c.mid.now[2] && c.mid.pic[0] > c.mid.pic[1] && c.mid.pic[1] > c.mid.pic[2]) || !near(c.dark.now, c.dark.pic, 0.2)) fail('the crab\'s shell is the picture\'s dark red-brown', c); }
      else if (!near(c.dark.now, c.dark.pic, 0.12) || !near(c.mid.now, c.mid.pic, 0.2)) fail('the ' + nm + '\'s hide is the picture\'s colours', c); } }
  { const v = r.vars, lum = c=>0.2126*c[0] + 0.7152*c[1] + 0.0722*c[2];
    for (const k of ['giant scorpion', 'giant desert scorpion']) if (v[k].kit!=='scorpion') fail(k + ' wears the scorpion kit', v[k]);
    for (const k of ['giant spider', 'cave spider', 'frost spider', 'spider broodmother']) if (v[k].kit!=='spider') fail(k + ' wears the spider kit', v[k]);
    if (v['giant crab'].kit!=='crab') fail('the giant crab wears the crab kit', v['giant crab']);
    for (const k of ['giant scorpion', 'giant desert scorpion', 'giant crab']) if (v[k].eyes.length || v[k].cones) fail(k + ' has no lit eyes and no ice', v[k]);
    { const a = v['giant scorpion'], b = v['giant desert scorpion']; if (!(lum(b.col) > lum(a.col) + 0.12 && b.col[0] > b.col[2] + 0.12 && b.len > a.len*1.05)) fail('the desert scorpion is the larger, sand-yellow one', [a, b]); }
    { const a = v['giant spider'], f = v['frost spider'], b = v['spider broodmother'], c = v['cave spider'];
      if (!(lum(f.col) > lum(a.col) + 0.2 && f.col[2] > f.col[0]) || f.cones!==9 || a.cones || f.eyes.length!==6 || a.eyes.length!==6 || !f.eyes.every(x=>parseInt(x.slice(4), 16) > 2*parseInt(x.slice(0, 2), 16)) || !a.eyes.every(x=>parseInt(x.slice(0, 2), 16) > 4*parseInt(x.slice(4), 16))) fail('the frost spider is pale blue, with its ice and its blue eyes; the giant spider\'s are red', [a, f]);
      if (!(b.top > a.top*1.25) || !(c.top < a.top) || !v.sameCave) fail('the broodmother is the larger spider, the cave spider the smaller', [a, b, c]); } }
  if (!(r.swarm.n >= 3 && r.swarm.kits===r.swarm.n)) fail('the scorpion swarm\'s members wear the kit', r.swarm);
  console.log('rs983 ok', JSON.stringify(Object.fromEntries(KITS.map(k=>[k, { bones:r[k].kit.bones, tris:r[k].kit.tris, size:r[k].size, stride:r[k].stride.low, tear:r[k].stretch, dead:r[k].dead.map(d=>d.low) }]))));
};
