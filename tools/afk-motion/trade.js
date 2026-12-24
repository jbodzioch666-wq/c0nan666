/* Depthcrawl AFK - tools/afk-motion/trade.js: any trade's motion looked at and measured, old keys against its clip (shoot.js and measure.js are the chop's).
 *   node tools/afk-motion/trade.js strip   <trade> <class,class...> --out=DIR [--t=-0.8,-0.4,0] [--yaw=0.6 --D=1.9 --dx= --ly=] [--old] [--game]   moments of a stroke, one sheet row a class
 *   node tools/afk-motion/trade.js video   <trade> <class> --out=DIR [--n=100]     frames at 30 a second, old and new, the same camera
 *   node tools/afk-motion/trade.js measure <trade> [class,...] [--strokes=n]       one round of all its strokes in numbers (cm of a 1.75 m man's world; degrees)
 * sheet.py trade / tvideo lay the pictures out. __t: the clip's seconds (a loop: 0 .. its length). */
'use strict';
const fs = require('fs'), path = require('path'), H = require('./harness.js');
const args = process.argv.slice(2), argv = args.filter((a) => !a.startsWith('--')), [mode, trade] = argv;
const opt = (n, d) => { const a = args.find((x) => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : d; };
const out = path.resolve(opt('out', 'shots/trade')), CAM = { yaw: +opt('yaw', 0.6), D: +opt('D', 1.9), dx: +opt('dx', 0.05), ly: +opt('ly', 0.45) };
const LIST = { mining: [-1.2, -0.9, -0.6, -0.35, -0.2, -0.1, -0.04, 0, 0.12, 0.22], smithing: [-0.78, -0.55, -0.35, -0.2, -0.1, -0.04, 0, 0.1, 0.18], cooking: [0.05, 0.3, 0.55, 0.8, 1.05, 1.3, 1.55, 1.8], alchemy: [0.05, 0.25, 0.5, 0.75, 1, 1.25, 1.5], woodworking: [0.02, 0.15, 0.3, 0.45, 0.6, 0.75], fishing: [-1.95, -1.6, -1.42, -1.2, -0.6, -0.1, 0.02, 0.25, 0.5, 0.7, 0.9] };
async function cam(page, c) { await page.evaluate((c) => { const s = __afk.scene, p = s.heroFig.h.object3D.position; s.camHold = c ? { cx: p.x + c.dx, cz: p.z, ly: c.ly, D: c.D, yaw: c.yaw } : null; }, c); }
async function grab(page, file, box) {
  const url = await page.evaluate((box) => { window.__frame(0); const s = __afk.scene, cv = s.renderer.domElement, p = s.heroFig.h.object3D.position, v = new THREE.Vector3(p.x + 0.12, 0.47, p.z).project(s.camera), w = Math.min(box[0], cv.width), h = Math.min(box[1], cv.height), x = Math.max(0, Math.min(cv.width - w, (v.x * 0.5 + 0.5) * cv.width - w / 2)), y = Math.max(0, Math.min(cv.height - h, (-v.y * 0.5 + 0.5) * cv.height - h / 2)), c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(cv, x, y, w, h, 0, 0, w, h); return c.toDataURL('image/png'); }, box);
  fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
}
(async () => {
  fs.mkdirSync(out, { recursive: true }); const { browser, page, errors } = await H.open({ dsf: mode === 'measure' ? 1 : 2 });
  const old = (v) => page.evaluate((v) => { window.__afkOldChop = v; }, v);
  // both clocks: the clip's own seconds; the old keys' loops have only their phase
  const clock = (p) => p.evaluate(() => { const w = __afk.scene.info().work; return w.t; });
  try {
    if (mode === 'strip') {
      const L = opt('t') ? opt('t').split(',').map(Number) : LIST[trade];
      for (const cls of (argv[2] || 'warden,pyro,reaver,lantern').split(',')) {
        await H.work(page, cls, trade); await H.hold(page); if (args.includes('--old')) await old(true); await cam(page, args.includes('--game') ? null : CAM); await H.step(page, 1 / 30, args.includes('--game') ? 150 : 30);
        const loop = await page.evaluate((t) => AFKWork.TRADES[t].kind === 'loop', trade);
        if (!loop) await H.seek(page, L[L.length - 1] - 0.02, 1 / 120);
        for (let i = 0; i < L.length; i++) { if (loop && args.includes('--old')) await H.step(page, 0.9 / L.length, 1); else await H.seek(page, L[i], 1 / 240); await grab(page, path.join(out, 'tr_' + trade + '_' + cls + (args.includes('--old') ? '_old' : '') + (args.includes('--game') ? '_game' : '') + '_' + String(i).padStart(2, '0') + '.png'), args.includes('--game') ? [420, 420] : [560, 600]); }
        console.log(cls, JSON.stringify(await page.evaluate(() => { const w = __afk.scene.info().work; return { t: w.t, clip: w.clip, take: w.take, err: w.err, tool: w.tool && w.tool.name }; })), 'D', JSON.stringify(await page.evaluate(() => { const m = __afk.scene.heroFig.afkWork.mo; return m && m.D ? { D: m.D.map((x) => +(x * 203).toFixed(1)), dy: +(m.dy * 203).toFixed(1), corr: m.corr.map((c) => c && c.map((x) => +(x * 203).toFixed(1))), lz: m.lz.map((x) => +(x * 203).toFixed(1)) } : null; })));
      }
    } else if (mode === 'video') {
      const cls = argv[2] || 'warden';
      for (const o of [true, false]) {
        await H.work(page, cls, trade); await H.hold(page); await old(o); await cam(page, CAM); await H.step(page, 1 / 60, 60);
        for (let i = 0; i < +opt('n', 100); i++) { await H.step(page, 1 / 120, 4); await grab(page, path.join(out, 'tv_' + trade + '_' + cls + '_' + (o ? 'old' : 'new') + '_' + String(i).padStart(3, '0') + '.png'), [560, 600]); }
      }
    } else for (const cls of (argv[2] || H.CLASSES.join(',')).split(',')) {
      await H.work(page, cls, trade); await H.hold(page);
      await page.evaluate(() => { window.__afkTableNow = true; }); await H.step(page, 1 / 60, 40); await page.evaluate(() => { window.__afkTableNow = false; });
      for (const o of args.includes('--both') ? [true, false] : [false]) {
        await old(o); await H.step(page, 1 / 60, 90);
        const r = await page.evaluate((sec) => {
          const T = THREE, s = __afk.scene, K = s.heroFig.afkWork, r = K.r, CM = 203.5, D = 180 / Math.PI, prev = {}, ank = [[], []], P = K.tool, st = AFKWork.STATION && AFKWork.STATION[s.info().work.pose], v = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3();
          const js = { hips: r.hips, chest: r.torso, head: r.head, shR: r.arms[0].sh, elR: r.arms[0].el, handR: r.arms[0].hand, shL: r.arms[1].sh, elL: r.arms[1].el, handL: r.arms[1].hand, hipR: r.legs[0].hip, kneeR: r.legs[0].knee, hipL: r.legs[1].hip, kneeL: r.legs[1].knee };
          const o = { slide: 0, errR: 0, errL: 0, leg: 0, turn: 0, at: '', el: 999, kn: 999, deep: [0, 0], deepAt: [0, 0], tips: [], bend: [0, 0], takes: {}, face: 99, haft: 999, see: 999, seeAt: '', open: 999, openAt: '', off: 0, offAt: '' }; window.__wk.ms = window.__wk.n = 0; let n0 = s.info().work.impacts;
          for (let n = 0; n < sec * 60; n++) {
            window.__frame(1 / 60); const w = s.info().work; if (w.take) o.takes[w.take[0]] = 1;
            for (const k in js) { const q = js[k].quaternion; if (prev[k]) { const d = 2 * Math.acos(Math.min(1, Math.abs(prev[k].dot(q)))) * D; if (d > o.turn) { o.turn = d; o.at = k + ' ' + (w.take ? w.take[0] + ':' : '') + w.t; } prev[k].copy(q); } else prev[k] = q.clone(); }
            r.legs.forEach((L, i) => { L.ankle.getWorldPosition(v); ank[i].push(v.clone()); o.kn = Math.min(o.kn, L.knee.rotation.x * D); });
            r.arms.forEach((A, i) => { const S = A.sh.getWorldPosition(new T.Vector3()), E = A.el.getWorldPosition(new T.Vector3()), W = A.hand.getWorldPosition(new T.Vector3()); const eb = E.clone().sub(S).angleTo(W.sub(E)) * D; if (eb < o.el) { o.el = eb; o.elAt = (i ? 'L ' : 'R ') + (w.take ? w.take[0] + ':' : '') + w.t; } const q = A.hand.quaternion; o.bend[i] = Math.max(o.bend[i], 2 * Math.acos(Math.min(1, Math.hypot(q.y, q.w))) * D); });
            o.errR = Math.max(o.errR, w.err[0] * CM); o.errL = Math.max(o.errL, w.err[1] * CM); o.leg = Math.max(o.leg, w.err[2] * CM, w.err[3] * CM);
            if (w.deep) w.deep.forEach((d, i) => { if (d * CM > o.deep[i]) { o.deep[i] = d * CM; o.deepAt[i] = (w.take ? w.take[0] + ':' : '') + w.t; } });
            r.head.getWorldPosition(a); [K.gR, K.gL].forEach((g) => { o.face = Math.min(o.face, g.getWorldPosition(v).distanceTo(a) * CM); });
            if (P && w.tip) { r.head.updateWorldMatrix(true, false); const hb = r.afkHeadBox; if (hb) { a.set((hb[0] + hb[3]) / 2, (hb[1] + hb[4]) / 2, (hb[2] + hb[5]) / 2); r.head.localToWorld(a); } K.gR.getWorldPosition(v); b.fromArray(w.tip).sub(v); const l = b.lengthSq(), u = Math.max(0, Math.min(1, a.clone().sub(v).dot(b) / l)), d = v.addScaledVector(b, u).distanceTo(a) * CM; if (d < o.haft) { o.haft = d; o.haftAt = (w.take ? w.take[0] + ':' : '') + w.t; } }
            {   // (what the game's camera sees: how far the fists, forearms and the tool pass beside the face, across the line of sight; less than 0: before it. And the right hand: the handle's angle to the forearm, and to the line across the palm)
              const tk = (w.take ? w.take[0] + ':' : '') + w.t, hb = r.afkHeadBox, H1 = (s.heroFig.afkBody.e.dcH || 0.86) / 0.86, C = s.camera.getWorldPosition(new T.Vector3()), W = (o2) => o2.getWorldPosition(new T.Vector3()), F = [], cap = [];
              if (hb) { r.head.updateWorldMatrix(true, false); for (const y of [0.25, 0.42, 0.6]) for (const [x, z] of [[0.2, 0.75], [0.5, 0.95], [0.8, 0.75]]) F.push(r.head.localToWorld(new T.Vector3(hb[0] + (hb[3] - hb[0]) * x, hb[1] + (hb[4] - hb[1]) * y, hb[2] + (hb[5] - hb[2]) * z))); }
              const f0 = W(K.gR), f1 = W(K.gL); cap.push([W(r.arms[0].el), f0, 4.5 * H1], [W(r.arms[1].el), f1, 4.5 * H1], [f0, f0, 5.5 * H1], [f1, f1, 5.5 * H1]);
              if (P && P.tip) { const tp = P.g.localToWorld(new T.Vector3().fromArray(P.tip)), md = f0.clone().lerp(tp, 0.8); cap.push([f0, tp, 2], [md, tp, 5]); }
              for (const p of F) for (const c of cap) for (let u = 0; u <= 1; u += 0.125) { const q = c[0].clone().lerp(c[1], u), e = p.clone().sub(C), l = e.length(); e.divideScalar(l); const t = q.clone().sub(C).dot(e); if (t > l + 0.02) continue; const g = q.sub(C).addScaledVector(e, -t).length() * CM * (l / t) - c[2]; if (g < o.see) { o.see = g; o.seeAt = tk; } }
              const HA = r.afkHands, A = r.arms[0]; if (HA && HA.has(0) && !(AFKWork.TOOLS[P && P.name] || {}).free) { const v3 = P && P.hold ? null : new T.Vector3(0, 1, 0).applyQuaternion(K.gR.getWorldQuaternion(new T.Quaternion())); if (v3) { const an = W(A.hand).sub(W(A.el)).angleTo(v3) * D, of = HA.line(0, new T.Vector3()).angleTo(v3) * D; if (an < o.open) { o.open = an; o.openAt = tk; } if (of > o.off) { o.off = of; o.offAt = tk; } } }
            }
            if (w.impacts > n0) { n0 = w.impacts; o.tips.push(w.tip.slice()); }
          }
          ank.forEach((l) => l.forEach((q) => { o.slide = Math.max(o.slide, Math.hypot(q.x - l[0].x, q.z - l[0].z) * CM); }));
          const m = o.tips.reduce((p, q) => p.map((x, i) => x + q[i] / o.tips.length), [0, 0, 0]); o.spread = Math.max(0, ...o.tips.map((q) => Math.hypot(q[0] - m[0], q[1] - m[1], q[2] - m[2]) * CM)); o.tip = m.map((x) => +x.toFixed(3)); o.hits = o.tips.length; delete o.tips; o.ms = window.__wk.ms / window.__wk.n; o.clip = s.info().work.clip; o.takes = Object.keys(o.takes).join(''); o.step = s.info().step; return o;
        }, +opt('sec', /^(woodworking|cooking|alchemy)$/.test(trade) ? 10 : trade === 'mining' ? 9 : 7));
        const f = (x) => x.toFixed(1); console.log((H.PEOPLE[cls] + (o ? ' old' : '')).padEnd(15), 'clip', r.clip, 'takes', r.takes, 'hits', r.hits, '| fist off R/L', f(r.errR) + '/' + f(r.errL), 'leg', f(r.leg), '| ankles stray', f(r.slide), '| tip', r.tip.join(), 'spread', f(r.spread), '| turn', f(r.turn), '(' + r.at + ')', '| least bend elbow', f(r.el), '(' + r.elAt + ')', 'knee', f(r.kn), '| in body', r.deep.map(f).join('/') + ' (' + r.deepAt.join(' ') + ')', '| wrist', r.bend.map((x) => x.toFixed(0)).join('/'), '| fist-head', f(r.face), 'tool-head', f(r.haft), '(' + r.haftAt + ')', '| beside the face', f(r.see), '(' + r.seeAt + ')', '| handle-forearm least', f(r.open), '(' + r.openAt + ')', 'aslant', f(r.off), '(' + r.offAt + ')', '| ms', r.ms.toFixed(2));
      }
    }
    if (errors.length) console.log('PAGE ERRORS', errors.slice(0, 5));
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
