/* ==========================================================================
 * DEPTHCRAWL AFK - body3d.js  (realistic hero bodies on the DC3D rig; THREE and DC3D only, no rules)
 * ==========================================================================
 * One classic script, one global: AFKBody. scene3d.js makes one driver and calls it for each hero figure.
 *
 *   AFKBody.create({ T, onChange }) -> driver
 *     .want(key)             start loading a body's file (art/heroes/<key>.js) ahead of need
 *     .set(fig, key, tier)   the body this figure should wear: 'warden' | 'base' | null (DC3D's own); tier 1..12 tints the plate
 *     .update(fig)           after the figure's DC3D update: puts the body on once the figure and the file are ready, again when
 *                            DC3D stands up a fresh copy (after a death), and mirrors the hit flash
 *     .detach(fig)           take it off (before the figure is dropped)
 *     .info(fig) -> 'warden' | 'base' | 'dc3d'
 *
 * A body file (tools/afk-heroes/pack.py) is an image-to-3D model bound in its A-pose: a skinned mesh whose bones are THREE.Bones
 * added as children of the DC3D joints it names (hips, torsoIn, neck, head; per side hip, knee, ankle, sh, el, hand), the way
 * DC3D's own skinned kits are bound (skfKit). So every DC3D clip, the death ragdoll and work3d.js's IK pose drive it with no copying.
 * Before binding, the rig is fitted to the body: the hips' height (rig.hipY), the leg and shoulder sockets, the neck and head, and the
 * lengths of thigh, shin, upper arm and forearm (the offset groups between the joints) are set from the body's joints, and the
 * joints are turned into the body's A-pose (arms out, legs apart: rotations aimed down each bone), then the bones are made and bound.
 * DC3D re-poses every joint each frame, so the A-pose lasts only for the bind. DC3D's own body and armour meshes stay in the figure
 * (its death ragdoll measures them, work3d seats hats on the head's) but go to layer 31, which no camera or shadow draws; the
 * weapon, shield and off-hand pieces stay drawn. A missing file leaves the DC3D figure as it was.
 * ========================================================================== */
(function () {
  'use strict';
  var HIDE_LAYER = 31;
  var KEEP = ['weapon', 'shield', 'offWpn', 'tomeG', 'ranged', 'bow', 'quiver'];
  // the plate's tint by tier (our metals over the model's own steel, which reads as iron): copper .. worldheart
  var METAL_TINT = ['#c8825a', '#ffffff', '#6a6e78', '#e4ecf8', '#6a9a82', '#b4c4e0', '#c8a060', '#f0c870', '#6a5a82', '#f4f8ff', '#80c0c0', '#b05040'];
  var METAL_ROUGH = [1.1, 1.0, 0.95, 0.85, 0.85, 0.8, 0.8, 0.75, 0.75, 0.7, 0.65, 0.65];

  function create(o) {
    var T = o.T, onChange = o.onChange || function () {};
    var ST = {}, GEO = {}, TEX = {};
    var V1 = new T.Vector3(), V2 = new T.Vector3();

    function data(key) {
      var A = window.AFKArt, nm = 'hero_' + key;
      if (A && A[nm]) { ST[key] = 'ok'; return A[nm]; }
      if (!ST[key] && typeof document !== 'undefined') {
        ST[key] = 'loading';
        var s = document.createElement('script'); s.src = 'art/heroes/' + key + '.js'; s.async = true;
        s.onload = function () { ST[key] = window.AFKArt && window.AFKArt[nm] ? 'ok' : 'bad'; onChange(key); };
        s.onerror = function () { ST[key] = 'none'; onChange(key); };
        document.head.appendChild(s);
      }
      return null;
    }
    function b64(s, Type) { var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Type(u.buffer); }
    // the mesh in the figure's frame: metres x k (k: the figure's units per metre)
    function geo(key, k) {
      var id = key + ':' + k.toFixed(5); if (GEO[id]) return GEO[id];
      var d = data(key); if (!d) return null;
      var p = b64(d.p, Uint16Array), B = d.box, nv = p.length / 3, pos = new Float32Array(nv * 3);
      for (var i = 0; i < nv; i++) for (var a = 0; a < 3; a++) pos[i * 3 + a] = (B[a] + (B[a + 3] - B[a]) * p[i * 3 + a] / 65535) * k;
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3));
      g.setAttribute('normal', new T.BufferAttribute(b64(d.n, Int8Array), 3, true));
      g.setAttribute('tangent', new T.BufferAttribute(b64(d.t, Int8Array), 4, true));
      g.setAttribute('uv', new T.BufferAttribute(b64(d.uv, Uint16Array), 2, true));
      g.setAttribute('skinIndex', new T.BufferAttribute(b64(d.si, Uint8Array), 4));
      g.setAttribute('skinWeight', new T.BufferAttribute(b64(d.sw, Uint8Array), 4, true));
      g.setIndex(new T.BufferAttribute(b64(d.i, d.i32 ? Uint32Array : Uint16Array), 1));
      g.computeBoundingBox(); g.computeBoundingSphere(); g.userData.keep = true;
      GEO[id] = g; return g;
    }
    function tex(key, which, srgb) {
      var id = key + ':' + which; if (TEX[id] !== undefined) return TEX[id];
      var d = data(key); if (!d || !d.tex || !d.tex[which]) return (TEX[id] = null);
      var img = new Image(), t = new T.Texture(img);
      if (srgb) t.colorSpace = T.SRGBColorSpace;
      t.anisotropy = 8;
      img.onload = function () { t.needsUpdate = true; onChange(key); };
      img.src = d.tex[which];
      return (TEX[id] = t);
    }
    function material(key, tier) {
      var d = data(key), mr = tex(key, 'mr', false), i = Math.max(0, Math.min(11, (tier || 2) - 1));
      var m = new T.MeshStandardMaterial({ map: tex(key, 'col', true), normalMap: tex(key, 'nrm', false), roughness: 0.82, metalness: 0 });
      m.normalScale.set(0.8, 0.8);
      if (mr) {
        m.roughnessMap = mr; m.metalnessMap = mr; m.metalness = 0.62; m.roughness = METAL_ROUGH[i];
        var tint = new T.Color(METAL_TINT[i]);
        m.onBeforeCompile = function (sh) {
          sh.uniforms.uTint = { value: tint };
          sh.fragmentShader = 'uniform vec3 uTint;\n' + sh.fragmentShader.replace('#include <map_fragment>',
            '#include <map_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uTint, texture2D(metalnessMap, vMetalnessMapUv).b);');
        };
        m.customProgramCacheKey = function () { return 'afkbody-tint'; };
        m.userData.tint = tint;
      }
      m.userData.afkBody = true;
      return m;
    }

    // ---------------------------------------------------------------- fitting the rig and binding
    function lenNode(from, to) {   // the offset group between two joints (the one that carries the bone's length)
      var n = to.parent, best = null;
      while (n && n !== from) { if (Math.abs(n.position.y) > 1e-4) best = n; n = n.parent; }
      return best;
    }
    // a joint turned (x then z, DC3D's order) so its bone (local -Y) points at a point given in the figure's frame
    function aim(j, tgtFig, fo) {
      j.rotation.set(0, 0, 0); j.updateWorldMatrix(true, false);
      j.getWorldPosition(V1); V2.copy(tgtFig); fo.localToWorld(V2);
      var pinv = new T.Matrix4().copy(j.parent.matrixWorld).invert();
      V1.applyMatrix4(pinv); V2.applyMatrix4(pinv);
      var d = V2.sub(V1).normalize();
      var phi = Math.asin(Math.max(-1, Math.min(1, d.x))), alpha = Math.atan2(-d.z, -d.y);
      j.rotation.set(alpha, 0, phi); j.updateWorldMatrix(true, false);
    }
    function attach(fig, key, tier) {
      var h = fig.h, E = h.e, r = E && E.rig, d = data(key); if (!r || !d) return null;
      var by = function (a, s) { for (var i = 0; i < a.length; i++) if (a[i].s === s) return a[i]; return null; };
      var Ar = by(r.arms, -1), Al = by(r.arms, 1), Lr = by(r.legs, -1), Ll = by(r.legs, 1);
      if (!Ar || !Al || !Lr || !Ll || !r.hips || !r.torso || !r.torsoIn || !r.head) return null;
      var fo = h.object3D, k = (E.dcH || 0.86) / 1.75, Jd = d.joints, J = {};
      for (var nm in Jd) J[nm] = new T.Vector3(Jd[nm][0] * k, Jd[nm][1] * k, Jd[nm][2] * k);
      // (a fresh DC3D copy stands in the template's pose: the joints we fit are zeroed first)
      var joints = [r.hips, r.torso, r.torsoIn, r.neck, r.head, Ar.sh, Ar.el, Ar.hand, Al.sh, Al.el, Al.hand, Lr.hip, Lr.knee, Lr.ankle, Ll.hip, Ll.knee, Ll.ankle];
      joints.forEach(function (j) { if (j) j.rotation.set(0, 0, 0); });
      r.hips.position.x = 0;
      fo.updateMatrixWorld(true);
      var inP = function (obj, v) { V1.copy(v); fo.localToWorld(V1); return obj.worldToLocal(V1).clone(); };
      var unit = function (obj) { obj.getWorldScale(V2); var s0 = V2.x; fo.getWorldScale(V2); return s0 / V2.x; };   // figure units per joint unit
      // the hips (DC3D keeps them rig.hipY up in their parent: the pose sets hips.position.y from it each frame)
      if (r.afkHipDC === undefined) r.afkHipDC = r.hipY;   // (DC3D's own: work3d kneels and crouches to it)
      var hp = inP(r.hips.parent, J.hips); r.hipY = hp.y; r.hips.position.y = hp.y; r.hips.updateWorldMatrix(true, true);
      if (fig.afkWork) fig.afkWork.hipY0 = r.hipY;   // (work3d's kit, made before the body came)
      // legs: the sockets, the lengths, the A-pose stance
      [[Lr, 'R'], [Ll, 'L']].forEach(function (q) {
        var L = q[0], s = q[1];
        L.hip.position.copy(inP(L.hip.parent, J['hip' + s])); L.hip.updateWorldMatrix(true, true);
        var u = unit(L.hip), n1 = lenNode(L.hip, L.knee), n2 = lenNode(L.knee, L.ankle);
        if (n1) n1.position.y = -J['hip' + s].distanceTo(J['knee' + s]) / u;
        if (n2) n2.position.y = -J['knee' + s].distanceTo(J['ankle' + s]) / u;
        aim(L.hip, J['knee' + s], fo); aim(L.knee, J['ankle' + s], fo); L.ankle.rotation.set(0, 0, 0);
      });
      // neck and head
      if (r.neck) { r.neck.position.copy(inP(r.neck.parent, J.neck)); r.neck.updateWorldMatrix(true, true); }
      r.head.position.copy(inP(r.head.parent, J.head)); r.head.updateWorldMatrix(true, true);
      // arms: the shoulders, the lengths (the hand joint sits 0.015 below the forearm's end group), the A-pose
      [[Ar, 'R'], [Al, 'L']].forEach(function (q) {
        var A = q[0], s = q[1];
        A.sh.position.copy(inP(A.sh.parent, J['sh' + s])); A.sh.updateWorldMatrix(true, true);
        var u = unit(A.sh), n1 = lenNode(A.sh, A.el), n2 = lenNode(A.el, A.hand);
        if (n1) n1.position.y = -J['sh' + s].distanceTo(J['el' + s]) / u;
        if (n2) n2.position.y = -(J['el' + s].distanceTo(J['wr' + s]) / u - Math.abs(A.hand.position.y));
        aim(A.sh, J['el' + s], fo); aim(A.el, J['wr' + s], fo); A.hand.rotation.set(0, 0, 0);
      });
      fo.updateMatrixWorld(true);
      // the fist's centre down the hand (work3d holds its tools there; DC3D's own weapon pivot is unchanged)
      r.afkGripY = [Ar, Al].map(function (A, i) { var g = A.hand.worldToLocal(fo.localToWorld(V1.copy(J[i ? 'handL' : 'handR']))); return Math.min(-0.04, g.y); });
      if (fig.afkWork && fig.afkWork.r === r) { fig.afkWork.gR.position.y = r.afkGripY[0]; fig.afkWork.gL.position.y = r.afkGripY[1]; }
      // the bones, children of the joints, and the skin bound where they stand now
      var host = { hips: r.hips, torsoIn: r.torsoIn, neck: r.neck || r.torsoIn, head: r.head,
        'hip-1': Lr.hip, 'knee-1': Lr.knee, 'ankle-1': Lr.ankle, 'sh-1': Ar.sh, 'el-1': Ar.el, 'hand-1': Ar.hand,
        hip1: Ll.hip, knee1: Ll.knee, ankle1: Ll.ankle, sh1: Al.sh, el1: Al.el, hand1: Al.hand };
      var bones = d.hosts.map(function (n) { var b = new T.Bone(); b.name = 'afkBody:' + n; host[n].add(b); return b; });
      fo.updateMatrixWorld(true);
      var g = geo(key, k); if (!g) return null;
      var mesh = new T.SkinnedMesh(g, material(key, tier));
      mesh.name = 'afkBody:' + key; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.afkOwn = true;
      fo.add(mesh); mesh.updateMatrixWorld(true);
      mesh.bind(new T.Skeleton(bones), mesh.matrixWorld);
      // DC3D's own body out of sight (kept in the figure for its ragdoll and the hat's seat); the weapon and the off-hand drawn
      var keep = new Set(); KEEP.forEach(function (kk) { var x = r[kk]; if (x && x.isObject3D) x.traverse(function (m) { keep.add(m); }); });
      E.holder.traverse(function (m) { if (m.isMesh && !keep.has(m) && !m.userData.afkOwn) { m.layers.set(HIDE_LAYER); m.userData.afkHid = true; } });
      return { key: key, tier: tier, e: E, mesh: mesh, bones: bones };
    }
    function drop(B) {
      if (!B) return;
      if (B.mesh.parent) B.mesh.parent.remove(B.mesh);
      B.mesh.material.dispose();
      B.bones.forEach(function (b) { if (b.parent) b.parent.remove(b); });
      if (B.e && B.e.holder) B.e.holder.traverse(function (m) { if (m.userData.afkHid) { m.layers.set(0); m.userData.afkHid = false; } });
    }

    function set(fig, key, tier) { if (!fig) return; fig.bodyKey = key || null; fig.bodyTier = tier || 2; if (key) data(key); }
    function update(fig) {
      if (!fig || fig.dead) return;
      var B = fig.afkBody, want = fig.bodyKey, E = fig.h.e;
      if (B && (B.key !== want || B.tier !== fig.bodyTier || B.e !== E)) { if (B.e === E) drop(B); else { if (B.mesh.parent) B.mesh.parent.remove(B.mesh); B.mesh.material.dispose(); } B = fig.afkBody = null; }
      if (!B && want && fig.ready && E && E.rig && data(want)) {
        try { B = fig.afkBody = attach(fig, want, fig.bodyTier); } catch (e) { console.warn('AFKBody: ' + (e && e.message || e)); fig.bodyKey = null; B = null; }
      }
      if (B) {
        var fl = fig.h.flash || 0, m = B.mesh.material;
        m.emissive.setRGB(fl * 0.3, fl * 0.27, fl * 0.24);
        B.mesh.visible = fig.h.state !== 'gone';
      }
    }
    function detach(fig) { if (fig && fig.afkBody) { drop(fig.afkBody); fig.afkBody = null; } }
    function info(fig) { return fig && fig.afkBody ? fig.afkBody.key : 'dc3d'; }
    function status(key) { return ST[key] || null; }
    return { want: data, set: set, update: update, detach: detach, info: info, status: status };
  }

  window.AFKBody = { create: create };
})();
