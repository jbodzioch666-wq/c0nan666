/* Depthcrawl AFK - tools/afk-mummy/rigdump.js OUT.json: the DC3D rig of kit 'mummy' as it is (every host joint with all turns at zero, in metres of a 1.75 m body: figure units x 1.75 / 0.86),
 * the soles, the staff in the hand. pose.py lays the model on it, so nothing of the rig has to be fitted in the game. */
'use strict';
const H = require('../afk-motion/harness.js'), fs = require('fs');
(async () => {
  const { browser, page, errors } = await H.open({ w: 900, h: 600 });
  try {
    const out = await page.evaluate(async () => {
      const T = THREE, o = {};
      for (const nm of ['mummy', 'royal mummy', 'mummy priest']) {
        const h = DC3D.creature(nm === 'mummy' ? DC3D.ROSTERS.undead.find((e) => e.nm === nm) : nm, {}); await h.ready; for (let i = 0; i < 400 && !h.kit; i++) await new Promise((r) => setTimeout(r, 50));
        const E = h.e, r = E.rig, fo = h.object3D, by = (a, s) => a.find((q) => q.s === s), Ar = by(r.arms, -1), Al = by(r.arms, 1), Lr = by(r.legs, -1), Ll = by(r.legs, 1);
        const host = { hips: r.hips, torso: r.torso, torsoIn: r.torsoIn, neck: r.neck, head: r.head, 'hip-1': Lr.hip, 'knee-1': Lr.knee, 'ankle-1': Lr.ankle, 'sh-1': Ar.sh, 'el-1': Ar.el, 'hand-1': Ar.hand, hip1: Ll.hip, knee1: Ll.knee, ankle1: Ll.ankle, sh1: Al.sh, el1: Al.el, hand1: Al.hand };
        for (const k in host) if (host[k]) host[k].rotation.set(0, 0, 0); r.hips.position.set(0, r.hipY, 0); E.holder.position.set(0, E.lift || 0, 0); E.holder.rotation.set(0, 0, 0); fo.updateMatrixWorld(true);
        const q = { kit: h.kit, dcH: E.dcH, height: h.height, hipY: r.hipY, j: {}, sc: {}, tris: h.tris(), wk: r.wk, mats: E.mats.length, meshes: [] }, v = new T.Vector3();
        for (const k in host) if (host[k]) { q.j[k] = fo.worldToLocal(host[k].getWorldPosition(v)).toArray().map((x) => +x.toFixed(5)); q.sc[k] = +(host[k].getWorldScale(v).x).toFixed(4); }
        fo.traverse((m) => { if (m.isMesh || m.isSprite) { const b = new T.Box3(); if (m.isSkinnedMesh) { m.skeleton.update(); m.computeBoundingBox(); b.copy(m.boundingBox).applyMatrix4(m.matrixWorld); } else b.setFromObject(m); let p = [], a = m; while ((a = a.parent) && a !== fo) p.push(Object.keys(host).find((k) => host[k] === a) || a.name || a.type[0]); q.meshes.push([m.type, m.name || m.userData.part || '', m.visible, p.join('<'), b.min.toArray().concat(b.max.toArray()).map((x) => +x.toFixed(3)).join(' ')]); } });
        if (r.fists) q.fists = { R: r.fists.R, L: r.fists.L, at: r.fists.at && r.fists.at.toArray ? r.fists.at.toArray() : r.fists.at };
        if (r.weapon) { r.weapon.updateWorldMatrix(true, true); q.weaponInHand = new T.Matrix4().copy(Ar.hand.matrixWorld).invert().multiply(r.weapon.matrixWorld).elements.map((x) => +x.toFixed(4)); }
        const S = r.skf; q.skf = S && { bones: S.skeleton.bones.length, tris: S.geometry.index.count / 3 };
        o[nm] = q; h.dispose();
      }
      return o;
    });
    fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 1)); console.log(JSON.stringify(out).slice(0, 7000)); if (errors.length) console.log(errors.slice(0, 3));
  } finally { await browser.close(); }
})();
