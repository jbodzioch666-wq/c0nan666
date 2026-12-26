/* ==========================================================================
 * DEPTHCRAWL AFK - foeskin3d.js  (a foe's own skin over DC3D's joints; THREE only, no rules)
 * ==========================================================================
 * One classic script, one global: AFKFoeSkin. DC3D builds the foe, moves its joints, lets it fall; foe3d.js lays its motion over that. Here the kit's skin is
 * taken off and a body of our own is bound to the same joints (as body3d.js does for the heroes), its legs and arms at their own length. A kit without a line in
 * KIN, a file that does not come, or AFKFoeSkin.off = true: the figure stays as DC3D made it.
 *
 *   KIN    { kit: { file, tall (its height against the kit's), rank(name) -> the body in the file, ember {rank: [r, g, b]} } }
 *   want(kit) / zone(id)       the file asked for ahead (scene3d: when a zone with such a foe is entered)
 *   tend(fig, env)             every frame of a foe (scene3d; env { R, cam, scene, busy }): the skin made in slices, its pictures sent, its shaders linked, and only then
 *                              is the figure shown; after WAIT ms without it, DC3D's own is
 *   move(fig, dt)              after the pose: loose ends of linen hang and swing, the ember in the sockets
 *   drop(fig)                  before the figure is thrown away: our own points and pictures are taken out of DC3D's hands
 *   wear(fig) -> bool          the skin on at once when its file is there (scene3d's foe cards), pictures(fig) what it still has to send; kitOf(name) -> which kit's skin a foe of that name wears, or null
 *   fig.skin { st, rank, on, why, mesh }        info(fig)
 *
 * The file (tools/afk-mummy/pack.js; window.AFKArt.foe_<kit>): { bodies: { rank: { h, box, p, n, uv, si, sw, i, hosts, joints, bones [{ parent, at, k: 'finger' | 'rag', len, dir, stiff, front, legs }],
 * hands { ease, claw, grip: [quaternion a finger bone, right then left], at: the middle of what the right fist holds, a: the way it runs }, tex { col, nrm, mr } } },
 * staff: { ... } }. Metres, +Y up, facing +Z, bound in its A-pose. tex.mr: R what glows (the sockets), G roughness, B metal.
 * ========================================================================== */
(function () {
  'use strict';
  var ART = window.AFKArt = window.AFKArt || {}, WAIT = 5000, HID = 31, T = null, V = null, Q = null;
  var KIN = {
    mummy: { is: /mummy/, file: 'art/foes/mummy.js', tall: 1.04, zones: ['barrows', 'necropolis'], rank: function (n) { return /royal/.test(n) ? 'royal' : /priest/.test(n) ? 'priest' : 'plain'; },
      ember: { plain: [1.0, 0.24, 0.04], royal: [1.7, 0.72, 0.12], priest: [0.42, 0.85, 0.22] } }
  };
  var ST = {}, GEO = {}, TEX = {};
  function setup() { if (T) return; T = window.THREE; V = [0, 1, 2, 3, 4, 5, 6, 7].map(function () { return new T.Vector3(); }); Q = [0, 1, 2].map(function () { return new T.Quaternion(); }); }

  // ---------------------------------------------------------------- the file
  function want(kit) {
    var K = KIN[kit]; if (!K || ST[kit]) return; if (ART['foe_' + kit]) { ST[kit] = 'ready'; return; }
    ST[kit] = 'loading'; var s = document.createElement('script'); s.async = true; s.src = K.file;
    s.onload = function () { ST[kit] = ART['foe_' + kit] ? 'ready' : 'missing'; }; s.onerror = function () { ST[kit] = 'missing'; }; document.head.appendChild(s);
  }
  function zone(id) { if (!API.off) for (var k in KIN) if (KIN[k].zones.indexOf(id) >= 0) want(k); }
  function b64(s, A) { var u; if (Uint8Array.fromBase64) u = Uint8Array.fromBase64(s); else { var b = atob(s), n = b.length; u = new Uint8Array(n); for (var i = 0; i < n; i++) u[i] = b.charCodeAt(i); } return A === Uint8Array ? u : new A(u.buffer, 0, u.byteLength / A.BYTES_PER_ELEMENT); }
  function geo(id, d, k) {
    if (GEO[id]) return GEO[id];
    var g = new T.BufferGeometry(), p = b64(d.p, Uint16Array), B = d.box, P = new Float32Array(p.length), N = new Float32Array(p.length), n = b64(d.n, Int8Array);
    for (var i = 0; i < p.length; i++) { var a = i % 3; P[i] = (B[a] + (B[a + 3] - B[a]) * p[i] / 65535) * k; N[i] = n[i] / 127; }
    g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('uv', new T.BufferAttribute(b64(d.uv, Uint16Array), 2, true));
    if (d.si) { g.setAttribute('skinIndex', new T.BufferAttribute(b64(d.si, Uint8Array), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(b64(d.sw, Uint8Array), 4, true)); }
    g.setIndex(new T.BufferAttribute(b64(d.i, Uint16Array), 1)); g.computeBoundingBox(); g.computeBoundingSphere(); g.userData.keep = true; return (GEO[id] = g);
  }
  function tex(id, src, srgb) {
    if (TEX[id]) return TEX[id]; var im = new Image(), t = TEX[id] = new T.Texture(im); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    im.onload = function () { t.needsUpdate = true; t.userData.ok = true; }; im.onerror = function () { t.userData.ok = true; }; im.src = src; return t;
  }
  function material(id, d, ember) {
    var m = new T.MeshStandardMaterial({ map: tex(id + ':col', d.tex.col, true), normalMap: tex(id + ':nrm', d.tex.nrm), side: d.si ? T.DoubleSide : T.FrontSide, roughness: 1, metalness: 0 });
    if (d.si) m.shadowSide = T.BackSide; m.normalScale.set(0.9, 0.9); var U = m.userData.ember = { value: new T.Vector3() };
    if (d.tex.mr) { m.roughnessMap = m.metalnessMap = tex(id + ':mr', d.tex.mr); m.metalness = 0.62; }
    if (d.tex.mr && ember) {
      m.onBeforeCompile = function (sh) { sh.uniforms.uEmber = U; sh.fragmentShader = 'uniform vec3 uEmber;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  float afkEmber = texture2D(roughnessMap, vRoughnessMapUv).r; afkEmber *= afkEmber; totalEmissiveRadiance += uEmber * afkEmber;'); };
      m.customProgramCacheKey = function () { return 'afkfoeskin-ember'; };
      if (window.AFKPost) window.AFKPost.shine(m, 0.5, 'uEmber * afkEmber');
    }
    return m;
  }

  // ---------------------------------------------------------------- the joints fitted, the skin bound
  function lenNode(from, to) { var n = to.parent, b = null; while (n && n !== from) { if (Math.abs(n.position.y) > 1e-4) b = n; n = n.parent; } return b; }
  function aim(j, to, fo) {
    j.rotation.set(0, 0, 0); j.updateWorldMatrix(true, false); j.getWorldPosition(V[0]); V[1].copy(to); fo.localToWorld(V[1]); var inv = new T.Matrix4().copy(j.parent.matrixWorld).invert();
    var d = V[1].applyMatrix4(inv).sub(V[0].applyMatrix4(inv)).normalize(); j.rotation.set(Math.atan2(-d.z, -d.y), 0, Math.asin(Math.max(-1, Math.min(1, d.x)))); j.updateWorldMatrix(true, false);
  }
  function side(list, s) { for (var i = 0; i < list.length; i++) if (list[i].s === s) return list[i]; return null; }
  function* attach(fig, kit, rank) {
    var D = ART['foe_' + kit], d = D.bodies[rank], K = KIN[kit], h = fig.h, E = h.e, r = E.rig, fo = h.object3D, id = 'foe_' + kit + ':' + rank, i;
    var Ar = side(r.arms, -1), Al = side(r.arms, 1), Lr = side(r.legs, -1), Ll = side(r.legs, 1); if (!Ar || !Al || !Lr || !Ll || !r.skf || !r.torsoIn) return 'no joints';
    var kb = (fig.kitH || (fig.kitH = h.height / fo.scale.y)) * K.tall / d.h, g = geo(id + ':' + kb.toFixed(5), d, kb); yield;
    var mat = material(id, d, true), J = {}; for (var nm in d.joints) J[nm] = new T.Vector3().fromArray(d.joints[nm]).multiplyScalar(kb);
    var st = null; if (r.weapon && D.staff && d.hands) st = { g: geo('foe_' + kit + ':staff:' + kb.toFixed(5), D.staff, kb), m: material('foe_' + kit + ':staff', D.staff, true) }; yield;
    // (from here on in one go: DC3D's joints are ours)
    if (fig.moves && window.AFKFoe) { window.AFKFoe.undo(fig); fig.moves = null; }
    var hold = E.holder.position.clone(), sc = fo.scale.clone(), was = [fo.position.clone(), fo.quaternion.clone()], hipX = r.hips.position.clone(); E.holder.position.set(0, 0, 0); fo.position.set(0, 0, 0); fo.quaternion.identity(); fo.scale.setScalar(1);
    [r.hips, r.torso, r.torsoIn, r.neck, r.head, Ar.sh, Ar.el, Ar.hand, Al.sh, Al.el, Al.hand, Lr.hip, Lr.knee, Lr.ankle, Ll.hip, Ll.knee, Ll.ankle].forEach(function (j) { if (j) j.rotation.set(0, 0, 0); }); r.hips.position.x = 0; r.hips.position.z = 0; fo.updateMatrixWorld(true);
    var inP = function (o, v) { return o.worldToLocal(fo.localToWorld(V[2].copy(v))).clone(); }, unit = function (o) { return o.getWorldScale(V[2]).x; };
    r.hipY = inP(r.hips.parent, J.hips).y; r.hips.position.y = r.hipY; r.hips.updateWorldMatrix(true, true);
    [[Lr, 'R'], [Ll, 'L']].forEach(function (q) {
      var L = q[0], s = q[1]; L.hip.position.copy(inP(L.hip.parent, J['hip' + s])); L.hip.updateWorldMatrix(true, true); var u = unit(L.hip), a = lenNode(L.hip, L.knee), b = lenNode(L.knee, L.ankle);
      if (a) a.position.set(0, -J['hip' + s].distanceTo(J['knee' + s]) / u, 0); if (b) b.position.set(0, -J['knee' + s].distanceTo(J['ankle' + s]) / u, 0); aim(L.hip, J['knee' + s], fo); aim(L.knee, J['ankle' + s], fo);
    });
    if (r.neck) { r.neck.position.copy(inP(r.neck.parent, J.neck)); r.neck.updateWorldMatrix(true, true); } r.head.position.copy(inP(r.head.parent, J.head)); r.head.updateWorldMatrix(true, true);
    [[Ar, 'R'], [Al, 'L']].forEach(function (q) {
      var A = q[0], s = q[1]; A.sh.position.copy(inP(A.sh.parent, J['sh' + s])); A.sh.updateWorldMatrix(true, true); var u = unit(A.sh), a = lenNode(A.sh, A.el), b = lenNode(A.el, A.hand);
      if (a) a.position.set(0, -J['sh' + s].distanceTo(J['el' + s]) / u, 0); if (b) b.position.y = -(J['el' + s].distanceTo(J['wr' + s]) / u - Math.abs(A.hand.position.y)); aim(A.sh, J['el' + s], fo); aim(A.el, J['wr' + s], fo);
    });
    fo.updateMatrixWorld(true);
    var host = { hips: r.hips, torsoIn: r.torsoIn, neck: r.neck || r.torsoIn, head: r.head, 'hip-1': Lr.hip, 'knee-1': Lr.knee, 'ankle-1': Lr.ankle, 'sh-1': Ar.sh, 'el-1': Ar.el, 'hand-1': Ar.hand, hip1: Ll.hip, knee1: Ll.knee, ankle1: Ll.ankle, sh1: Al.sh, el1: Al.el, hand1: Al.hand };
    var bones = d.hosts.map(function (n) { var b = new T.Bone(); b.name = 'afkFoe:' + n; host[n].add(b); return b; }); fo.updateMatrixWorld(true);
    var rags = [], fingers = [];
    (d.bones || []).forEach(function (q, n) {
      var b = new T.Bone(), p = bones[q.parent]; b.name = 'afkFoe:' + (q.k || 'x') + n; b.position.copy(inP(p, V[3].fromArray(q.at).multiplyScalar(kb))); p.add(b); b.updateMatrixWorld(true); bones.push(b);
      if (q.k === 'finger') fingers.push(b); else if (q.k === 'rag') rags.push({ b: b, len: q.len * kb, dir: new T.Vector3().fromArray(q.dir), v: new T.Vector3(), at: null, stiff: q.stiff || 0, front: q.front || 0, legs: q.legs ? [q.legs === 'L' ? null : Lr, q.legs === 'R' ? null : Ll].filter(Boolean) : null, gap: 0.07 * kb, hips: r.hips });
    });
    rags.forEach(function (R0) { R0.dl = R0.dir.clone().applyQuaternion(R0.b.getWorldQuaternion(Q[0]).invert()); });   // (the way it hung as bound, in its own frame)
    var mesh = new T.SkinnedMesh(g, mat); mesh.name = 'afkFoeSkin:' + rank; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; var root = r.skf.parent; root.add(mesh);
    // (in DC3D's own group, for its fall counts what is in there; laid so that its points mean the figure's frame)
    new T.Matrix4().copy(root.matrixWorld).invert().multiply(fo.matrixWorld).decompose(mesh.position, mesh.quaternion, mesh.scale); mesh.updateMatrixWorld(true); mesh.bind(new T.Skeleton(bones), mesh.matrixWorld);
    // (the hands: open claws, the right one closed on the staff; the pose is told in the figure's frame and turned into each hand's own)
    if (d.hands && fingers.length) [Ar, Al].forEach(function (A, s) {
      var P = d.hands[s === 0 && st ? 'grip' : 'claw'], qh = A.hand.getWorldQuaternion(new T.Quaternion()), qi = qh.clone().invert(), n = fingers.length / 2;
      for (var f = 0; f < n; f++) fingers[s * n + f].quaternion.fromArray(P[s * n + f]).premultiply(qi).multiply(qh);
    });
    var hid = []; r.skf.traverse(function (m) { if (m.isMesh) { m.visible = false; m.layers.set(HID); hid.push(m); } });
    root.traverse(function (m) { if ((m.isMesh || m.isSprite || m.isPoints) && m !== mesh && !hid.includes(m)) { for (var a = m; a; a = a.parent) if (a === r.weapon) return; m.visible = false; m.layers.set(HID); hid.push(m); } });
    var skf = r.skf; r.skf = mesh; if (skf.parent) skf.parent.remove(skf);   // (what falls, and what the fall is laid on the floor by, is the skin that is seen)
    r.fists = null;
    if (st) {
      var w = r.weapon, H = d.hands, at = Ar.hand.worldToLocal(fo.localToWorld(new T.Vector3().fromArray(H.at).multiplyScalar(kb))), a = new T.Vector3().fromArray(H.a).applyQuaternion(Ar.hand.getWorldQuaternion(new T.Quaternion()).invert()).normalize();
      w.traverse(function (m) { if (m.isMesh || m.isSprite || m.isPoints) { m.visible = false; m.layers.set(HID); } });
      var sm = new T.Mesh(st.g, st.m), M = new T.Matrix4().compose(at, new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), a), V[3].setScalar(1 / unit(Ar.hand)));
      sm.name = 'afkFoeSkin:staff'; sm.castShadow = sm.receiveShadow = true; w.updateMatrixWorld(true); M.premultiply(Ar.hand.matrixWorld).premultiply(new T.Matrix4().copy(w.matrixWorld).invert()); M.decompose(sm.position, sm.quaternion, sm.scale); w.add(sm); w.visible = true;
      r.fists = { n: '', R: '', L: '', open: '', at: at, way: a };   // (where the grip lies: foe_folk3d.js)
    }
    E.holder.position.copy(hold); fo.scale.copy(sc); fo.position.copy(was[0]); fo.quaternion.copy(was[1]); r.hips.position.x = hipX.x; r.hips.position.z = hipX.z; fo.updateMatrixWorld(true);
    // (DC3D's mats: what flushes when it is hit and what fades with the corpse)
    E.mats = (E.mats || []).filter(function (m) { return !hid.some(function (o) { return o.material === m; }); }).concat(mat, st ? st.m : []);
    h.height = d.h * kb * sc.y; var B = fig.skin; B.mesh = mesh; B.staff = st ? sm : null; B.mats = [mat].concat(st ? st.m : []); B.own = [mesh].concat(st ? sm : []); B.rags = rags; B.kb = kb; B.ember = K.ember[rank]; B.old = skf;
    B.pics = []; B.mats.forEach(function (m) { ['map', 'normalMap', 'roughnessMap'].forEach(function (k) { if (m[k]) B.pics.push(m[k]); }); }); return null;
  }

  // ---------------------------------------------------------------- frame by frame
  function begin(fig) { var k = fig.h && fig.h.kit, K = KIN[k]; if (!K || API.off) return null; want(k); return { st: 'file', kit: k, rank: K.rank(fig.v ? fig.v.name : fig.h.name || ''), t0: performance.now(), on: false, why: null }; }
  function give(fig, why) { var B = fig.skin; B.st = 'none'; B.why = why; fig.h.object3D.visible = true; }
  function tend(fig, env) {
    if (!fig || fig.dead || !fig.ready || !fig.h.e) return; if (fig.skin === undefined) { setup(); fig.skin = begin(fig); if (fig.skin) fig.h.object3D.visible = false; }
    var B = fig.skin; if (!B || B.st === 'none' || B.st === 'on') return;
    if (B.st === 'file') {
      if (ST[B.kit] === 'missing') return give(fig, 'no file'); if (performance.now() - B.t0 > WAIT) return give(fig, 'too long'); if (ST[B.kit] !== 'ready' || env && env.busy && env.busy()) return;
      B.gen = B.gen || attach(fig, B.kit, B.rank);
      try { var n = B.gen.next(); if (!n.done) return; if (n.value) return give(fig, n.value); } catch (e) { console.error('AFKFoeSkin', e); return give(fig, 'error'); } B.gen = null; B.st = 'card';
    }
    if (B.st === 'card') {
      if (env && env.R && performance.now() - B.t0 < 2 * WAIT) {
        var R = env.R, P = window.AFKPics; if (B.pics.some(function (t) { return !t.userData.ok; })) return;
        if (!B.asked) { B.asked = true; fig.h.object3D.visible = true; try { R.compile(fig.h.object3D, env.cam, env.scene); } catch (e) { /* when it is drawn */ } fig.h.object3D.visible = false; return; }
        if (P && !(P.linked(R, B.mats) & P.send(R, B.pics))) return;
      }
      B.st = 'on'; B.on = true; fig.h.object3D.visible = true;
    }
  }
  function kitOf(name) { for (var k in KIN) if (KIN[k].is.test(name || '')) return k; return null; }
  function wear(fig) {
    setup(); var B = fig.skin = begin(fig), g, n; if (!B || ST[B.kit] !== 'ready') return false;
    try { g = attach(fig, B.kit, B.rank); do n = g.next(); while (!n.done); if (n.value) { give(fig, n.value); return false; } } catch (e) { console.error('AFKFoeSkin', e); give(fig, 'error'); return false; }
    B.st = 'on'; B.on = true; return true;
  }
  // a long cloth lies before (or behind) the legs, never in them: its fall `d` from `p` turned out to where the thigh, the knee and the shin let it lie
  function before(r, p, d) {
    var hq = r.hips.getWorldQuaternion(Q[1]), hi = Q[2].copy(hq).invert(), k = r.front, need = -9; d.applyQuaternion(hi); var a = Math.atan2(k * d.z, -d.y), len = Math.hypot(d.y, d.z);
    r.legs.forEach(function (L) {
      var A = L.hip.getWorldPosition(V[4]), B = L.knee.getWorldPosition(V[5]), C = L.ankle.getWorldPosition(V[6]);
      for (var i = 1; i < 9; i++) { V[7].copy(i < 5 ? A : B).lerp(i < 5 ? B : C, i < 5 ? i / 4 : (i - 4) / 4).sub(p).applyQuaternion(hi); var y = -V[7].y; if (y > 0.25 * r.len && y < 1.25 * r.len) need = Math.max(need, Math.atan2(k * V[7].z + r.gap, y)); }
    });
    if (r.legs.length > 1) need = Math.min(need * 0.5, 0.5);   // (between the legs, not before one)
    if (need > a) { a = Math.min(need, 0.95); d.z = k * Math.sin(a) * len; d.y = -Math.cos(a) * len; } d.applyQuaternion(hq);
  }
  // loose ends: each hangs toward the ground from where it is sewn on, late and swinging; dt 0: as it is
  function move(fig, dt) {
    var B = fig && fig.skin; if (!B || !B.mesh || !fig.h.e) return; B.t = (B.t || Math.random() * 9) + dt;
    var f = 0.8 + 0.14 * Math.sin(B.t * 5.3) + 0.1 * Math.sin(B.t * 12.7 + 1) + 0.06 * Math.sin(B.t * 23), dead = fig.dying || /death|dead|fade/.test(fig.h.state); B.lit = dead ? Math.max(0, (B.lit === undefined ? 1 : B.lit) - dt * 1.1) : 1;
    for (var i = 0; i < B.mats.length; i++) B.mats[i].userData.ember.value.fromArray(B.ember).multiplyScalar(1.5 * f * B.lit);
    if (!(dt > 0)) return; dt = Math.min(dt, 0.05);
    if (dead) settle(fig, B, dt);
    B.rags.forEach(function (r) {
      var p = r.b.getWorldPosition(V[0]), tip = r.at; if (!tip) { tip = r.at = p.clone(); tip.y -= r.len; r.v.set(0, 0, 0); }
      r.v.y -= 5 * dt; r.v.multiplyScalar(Math.exp(-3.2 * dt)); V[1].copy(tip).addScaledVector(r.v, dt); if (V[1].y < 0.006) V[1].y = 0.006; V[2].copy(V[1]).sub(p); var l = V[2].length() || 1;
      if (l > 6 * r.len) { r.at = null; return; } V[2].multiplyScalar(r.len / l);
      if (r.stiff) { V[3].copy(r.dl).applyQuaternion(r.b.parent.getWorldQuaternion(Q[0])).multiplyScalar(r.len); V[2].lerp(V[3], 1 - Math.exp(-r.stiff * dt)).setLength(r.len); }
      if (r.legs && !dead) before(r, p, V[2]);
      V[1].copy(p).add(V[2]); r.v.copy(V[1]).sub(tip).divideScalar(dt); if (r.v.length() > 4) r.v.setLength(4); tip.copy(V[1]);
      // (its bone turned the least way from how it hangs in its parent to where the tip is)
      V[2].normalize().applyQuaternion(r.b.parent.getWorldQuaternion(Q[0]).invert()); r.b.quaternion.setFromUnitVectors(r.dl, V[2]); r.b.updateMatrixWorld(true);
    });
  }
  // the dead: DC3D lets its own fuller body fall, so a dried-out one would lie a hand over the ground: the figure sinks (or is raised) until its own lowest skin is on it
  function settle(fig, B, dt) {
    var m = B.mesh, O = fig.h.object3D, i, lo = 9; if (!B.low) { B.low = []; var I = m.geometry.attributes.skinIndex, n = I.count, rag = B.rags.map(function (r) { return m.skeleton.bones.indexOf(r.b); }); for (i = 0; i < n; i += 40) if (rag.indexOf(I.getX(i)) < 0) B.low.push(i); B.base = O.position.y; B.sink = 0; }
    if (O.position.y !== B.set) B.base = O.position.y; O.updateMatrixWorld(true); for (i = 0; i < B.low.length; i++) lo = Math.min(lo, m.localToWorld(m.getVertexPosition(B.low[i], V[3])).y);
    B.sink += Math.max(-0.12, Math.min(0.15, lo - 0.004)) * (1 - Math.exp(-9 * dt)); B.set = O.position.y = B.base - B.sink; O.updateMatrixWorld(true);
  }
  function drop(fig) {
    var B = fig && fig.skin; if (!B || !B.own) return; B.own.forEach(function (m) { if (m.parent) m.parent.remove(m); if (m.skeleton) m.skeleton.dispose(); }); B.mats.forEach(function (m) { m.dispose(); });
    if (B.old && B.old.skeleton && B.old.skeleton.boneTexture) B.old.skeleton.dispose(); B.own = null; B.mesh = null; B.on = false; B.rags = []; B.mats = [];
  }
  function info(fig) { var B = fig && fig.skin; return B ? { st: B.st, rank: B.rank, on: B.on, why: B.why, tri: B.own ? B.own.reduce(function (n, m) { return n + m.geometry.index.count / 3; }, 0) : 0 } : null; }

  var API = window.AFKFoeSkin = { KIN: KIN, off: false, want: want, zone: zone, tend: tend, move: move, drop: drop, info: info, wear: wear, pictures: function (fig) { return fig.skin && fig.skin.pics || []; }, kitOf: kitOf, state: function (k) { return ST[k] || null; }, reset: function (k) { delete ST[k]; } };
})();
