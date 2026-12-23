/* Depthcrawl AFK - tools/afk-motion/measure.js: one stroke of the chop in numbers, old keys against the recorded motion.
 *   node tools/afk-motion/measure.js [class,class...]     (default: all eight)
 * Stepped at 60 frames a second over one whole stroke. Lengths in centimetres of a 1.75 m man's world (0.86 units high).
 *   slide   the furthest a planted ankle strays from where it stood (both feet)
 *   sink    the deepest an ankle joint goes under its standing height
 *   miss    how far the tool's working end is from the trunk's bark at the frame the impact fires
 *   gap     the worst distance from the second (left) fist to the haft's line
 *   jump    the biggest turn of any one joint between two frames (degrees) and which
 *   elbow / knee  the range of their bends (degrees; an elbow under 2 or a knee under 0 would be locked straight or bent back)
 *   wrist roll  the furthest each hand is turned about its forearm from the hand's rest (degrees, signed; R then L), and the most a wrist bends
 *   ms      work3d.update's own time a frame */
'use strict';
const H = require('./harness.js');
const ARGS = process.argv.slice(2), NS = +((ARGS.find((a) => a.startsWith('--strokes=')) || '=1').split('=')[1]);
const list = (ARGS.find((a) => !a.startsWith('--')) || H.CLASSES.join(',')).split(',');
(async () => {
  const { browser, page, errors } = await H.open(ARGS.includes('--noclear') ? { flags: { __afkNoClear: true } } : {});
  const rows = [];
  try {
    for (const cls of list) {
      await H.chop(page, cls); await H.hold(page);
      for (const old of [true, false]) {
        await page.evaluate((o) => { window.__afkOldChop = o; }, old);
        await H.step(page, 1 / 60, 90);
        await H.seek(page, 0.45, 1 / 120);
        const r = await page.evaluate((NS) => {
          const T = THREE, s = __afk.scene, f = s.heroFig, K = f.afkWork, r = K.r, O = f.h.object3D, CM = 100 * 1.75 / 0.86, tree = AFKWork.TRADES.woodcutting.tree;
          const js = { hips: r.hips, chest: r.torso, head: r.head, shoulderR: r.arms[0].sh, elbowR: r.arms[0].el, wristR: r.arms[0].hand, shoulderL: r.arms[1].sh, elbowL: r.arms[1].el, wristL: r.arms[1].hand,
            hipR: r.legs[0].hip, kneeR: r.legs[0].knee, ankleR: r.legs[0].ankle, hipL: r.legs[1].hip, kneeL: r.legs[1].knee, ankleL: r.legs[1].ankle };
          const prev = {}, ank = [[], []], out = { slide: 0, sink: 0, gap: 0, jump: 0, jumpAt: '', miss: null, elbow: [9, -9], knee: [9, -9], frames: 0, legErr: 0, armErr: 0, wr: 0, fist: [0, 0], roll: [0, 0], rollAt: ['', ''], bend: [0, 0], deep: [0, 0], deepAt: ['', ''] };
          const v = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(); let t0 = null, imp0 = s.info().work.impacts, last = s.info().work.t, done = false;
          window.__wk.ms = 0; window.__wk.n = 0;
          let wraps = 0; for (let n = 0; n < 600 * NS && !done; n++) {
            window.__frame(1 / 60); const w = s.info().work; out.frames++;
            if (last < 0.45 && w.t >= 0.45 && n > 10 && ++wraps >= NS) done = true; last = w.t;
            for (const k in js) { const q = js[k].quaternion; if (prev[k]) { const d = 2 * Math.acos(Math.min(1, Math.abs(prev[k].dot(q)))) * 180 / Math.PI; if (d > out.jump) { out.jump = d; out.jumpAt = k + ' at ' + w.t; } if (k === 'wristR') out.wr = Math.max(out.wr, d); prev[k].copy(q); } else prev[k] = q.clone(); }
            r.legs.forEach((L, i) => { L.ankle.getWorldPosition(v); ank[i].push(v.clone()); out.sink = Math.max(out.sink, ((r.afkAnkleY || 0) - v.y) * CM); });
            const P = K.tool; if (P) {
              P.g.updateMatrixWorld(true); a.set(0, 0, 0); P.g.localToWorld(a); b.set(0, 1, 0); P.g.localToWorld(b); b.sub(a).normalize(); K.gL.getWorldPosition(v).sub(a);
              out.gap = Math.max(out.gap, v.addScaledVector(b, -v.dot(b)).length() * CM);
            }
            r.arms.forEach((A, i) => { const q = A.hand.quaternion, s2 = q.w < 0 ? -1 : 1, tw = 2 * Math.atan2(q.y * s2, q.w * s2) * 180 / Math.PI, bd = 2 * Math.acos(Math.min(1, Math.hypot(q.y, q.w))) * 180 / Math.PI; if (Math.abs(tw) > Math.abs(out.roll[i])) { out.roll[i] = tw; out.rollAt[i] = w.t; } out.bend[i] = Math.max(out.bend[i], bd); });
            for (const A of r.arms) { const pS = A.sh.getWorldPosition(new T.Vector3()), pE = A.el.getWorldPosition(new T.Vector3()), pW = A.hand.getWorldPosition(new T.Vector3()), e = pE.clone().sub(pS).angleTo(pW.sub(pE)) * 180 / Math.PI;   /* (the bend itself, from the joints' places) */ if (e < (out.elbow[0] === 9 ? 999 : out.elbow[0])) out.elbowAt = (A === r.arms[0] ? 'R' : 'L') + ' at ' + w.t; out.elbow[0] = Math.min(out.elbow[0] === 9 ? e : out.elbow[0], e); out.elbow[1] = Math.max(out.elbow[1], e); }
            for (const L of r.legs) { const e = L.knee.rotation.x * 180 / Math.PI; out.knee[0] = Math.min(out.knee[0] === 9 ? e : out.knee[0], e); out.knee[1] = Math.max(out.knee[1], e); }
            if (w.deep) w.deep.forEach((d, i) => { if (d * CM > out.deep[i]) { out.deep[i] = d * CM; out.deepAt[i] = w.t; } }); out.fist[0] = Math.max(out.fist[0], w.err[0] * CM); out.fist[1] = Math.max(out.fist[1], w.err[1] * CM); out.armErr = Math.max(out.armErr, w.err[0] * CM, w.err[1] * CM); out.legErr = Math.max(out.legErr, w.err[2] * CM, w.err[3] * CM);
            if (out.miss == null && w.impacts > imp0 && w.tip) out.miss = Math.abs(Math.hypot(w.tip[0] - tree.x, w.tip[2] - tree.z) - tree.r) * CM;
          }
          ank.forEach((l) => { const m = l.reduce((p, q) => p.add(q), new T.Vector3()).multiplyScalar(1 / l.length); l.forEach((q) => { out.slide = Math.max(out.slide, Math.hypot(q.x - m.x, q.z - m.z) * CM); }); });
          out.ms = window.__wk.ms / window.__wk.n; out.clip = s.info().work.clip;
          return out;
        }, NS);
        rows.push(Object.assign({ who: H.PEOPLE[cls], how: old ? 'old' : 'new' }, r));
        const f = (x) => (x == null ? '  -  ' : x.toFixed(2).padStart(5));
        console.log((H.PEOPLE[cls] + ' ' + (old ? 'old' : 'new')).padEnd(15), 'slide', f(r.slide), 'sink', f(r.sink), 'miss', f(r.miss), 'gap', f(r.gap), 'jump', f(r.jump), ('(' + r.jumpAt + ')').padEnd(24), 'elbow', r.elbow.map((x) => x.toFixed(0)).join('..') + ' (' + r.elbowAt + ')', 'knee', r.knee.map((x) => x.toFixed(0)).join('..'), 'reach err arm', f(r.armErr), 'leg', f(r.legErr), 'ms', r.ms.toFixed(3), 'frames', r.frames, '| fist off R/L', r.fist.map((x) => x.toFixed(1)).join('/'), 'wristR turn', r.wr.toFixed(0), '| wrist roll R', r.roll[0].toFixed(0) + ' (at ' + r.rollAt[0] + ') L', r.roll[1].toFixed(0) + ' (at ' + r.rollAt[1] + ')', 'bend', r.bend.map((x) => x.toFixed(0)).join('/'), '| arm in body R', r.deep[0].toFixed(1) + ' (at ' + r.deepAt[0] + ') L', r.deep[1].toFixed(1) + ' (at ' + r.deepAt[1] + ')');
      }
    }
    if (errors.length) console.log('PAGE ERRORS', errors.slice(0, 6));
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
