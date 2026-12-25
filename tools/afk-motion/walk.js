/* Depthcrawl AFK - tools/afk-motion/walk.js: the hero's walk in the 3D places (afk/src/walk3d.js) looked at and measured, the old one beside it.
 *   node tools/afk-motion/walk.js strip   <class,...> --out=DIR [--armed] [--way=NAME] [--t=0,0.1,...] [--yaw=1.57 --D=2 --ly=0.42 --dx=0] [--old] [--tier=3]   moments of a walk, a sheet a class
 *   node tools/afk-motion/walk.js video   <class,...> --out=DIR [--way=NAME] [--n=150] [--fps=30]       frames, the old walk and the new
 *   node tools/afk-motion/walk.js measure <class,...> [--armed] [--way=NAME,...] [--old]                numbers (cm of a 1.75 m man's world, degrees)
 * WAYS: the stands he goes to, one after the other ([x, z, yaw, via, more], metres of the room). --armed: in fight gear in the Guild of Hands, else in work
 * clothes in the Trophy Hall. t: seconds from the moment he is sent off. Sheets: <out>/walk_<class>_<way>.png (one row of moments, cropped round him). */
'use strict';
const fs = require('fs'), path = require('path'), H = require('./harness.js');
const args = process.argv.slice(2), argv = args.filter((a) => !a.startsWith('--')), mode = argv[0], LISTC = (argv[1] || H.CLASSES.join(',')).split(',');
const opt = (n, d) => { const a = args.find((x) => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : d; }, has = (n) => args.includes('--' + n);
const out = path.resolve(opt('out', 'shots/walk')), PI = Math.PI;
const WAYS = {
  straight: [[-1.6, -1, PI / 2], [1.9, -1, PI / 2]],
  corner: [[-1.7, -0.6, PI / 2], [1.2, -2.0, PI, [[1.1, -0.6]]]],
  back: [[-0.5, -1, PI / 2], [-2.2, -1, 0]],
  short: [[0, -1, 0], [0.35, -1.1, 0.4]],
  spin: [[0, -1, 0], [0.02, -1, PI]],
  up: [[-1.2, -1, PI / 2], [0.8, -1.2, 0, null, { lift: 0.13 }]],
  sit: [[-1.2, -1, PI / 2], [0.8, -1.4, 0, null, { seat: 0.27, clip: 'sit' }]],
  change: [[-1.7, -1, PI / 2], [1.8, -1, PI / 2], 1.3, [0.2, -2.0, PI]],
  turnback: [[-1.7, -1, PI / 2], [1.8, -1, PI / 2], 1.3, [-1.4, -1.3, PI]]
};
async function ready(page, cls, armed) {
  await page.evaluate(([cls, armed, tier]) => {
    if (window.__held) { window.__held = false; window.__frame(0.016); }
    localStorage.clear(); __afk.newGame({ name: 'Walk', cls }); __afk.setLevel(60); if (AFK.guideHide) AFK.guideHide(__afk.state, true); __afk.grantGear(tier, 2); for (const r of AFK_DATA.ROOM_IDS) __afk.state.house[r] = 2; __afk.timeScale = 1;
    __afk.ui.page(armed ? 'orders' : 'house'); if (!armed) __afk.ui.placeSpot('house', 'trophy');
  }, [cls, armed, +opt('tier', 6)]);
  await page.waitForFunction((armed) => { const i = __afk.scene.info(); return AFKMotion.clip('walk') && i.place && i.place.ready && i.place.id === (armed ? 'guild' : 'house') && (armed || i.place.extra.shown === 'trophy' && !i.place.extra.way) && i.hero.ready && !i.heroPending && i.heroBody && (armed ? i.heroBody.replace(/\d$/, '') === __afk.state.cls : i.heroBody === AFKBody.BODIES[__afk.state.cls].bare) && !i.place.hero.walk; }, armed, { timeout: 90000, polling: 60 });
  await page.waitForTimeout(500);
}
const U = 0.86 / 1.75;
// sent to a stand (at once: put there)
async function send(page, s, at) {
  await page.evaluate(([s, at, U]) => {
    const PL = __afk.scene.places, P = PL.P, d = PL.def, sp = d.spots[P.spot || P.focus] || d.spots[d.first], k = __afk.scene.info().place, st = Object.assign({ x: s[0] * U, z: s[1] * U, yaw: s[2], via: (s[3] || []).map((q) => [q[0] * U, q[1] * U]) }, s[4] || {});
    d.aisle = P.aisle = null; d.sync = null; Object.keys(d.spots).forEach((n) => { const v = Object.assign({}, d.spots[n], { stand: st }); Object.defineProperty(d.spots, n, { configurable: true, enumerable: true, get: () => v, set() {} }); });   // (the room must not put its own back)
    if (at) P.cut(null);
  }, [s, at, U]);
}
async function cam(page, c) { await page.evaluate((c) => { const s = __afk.scene, p = s.heroFig.h.object3D.position; s.camera.clearViewOffset(); s.camHold = c ? { cx: c.fix ? c.fix[0] : p.x + c.dx, cz: c.fix ? c.fix[1] : p.z, ly: c.ly, D: c.D, yaw: c.yaw } : null; }, c); }
async function grab(page, file, box) {
  const url = await page.evaluate((box) => {
    window.__frame(0); const cv = __afk.scene.renderer.domElement, w = Math.min(box[0], cv.width), h = Math.min(box[1], cv.height), c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(cv, (cv.width - w) / 2, (cv.height - h) / 2, w, h, 0, 0, w, h); return c.toDataURL('image/png');
  }, box);
  fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
}
const MEASURE = (sec) => {
  const T = THREE, s = __afk.scene, F = s.heroFig, r = F.h.e.rig, CM = 203.5, D = 180 / Math.PI, prev = {}, v = new T.Vector3(), W = s.walker, K = W.kitOf(F), O = F.h.object3D;
  const js = { hips: r.hips, chest: r.torso, head: r.head, shR: r.arms[0].sh, elR: r.arms[0].el, shL: r.arms[1].sh, elL: r.arms[1].el, hipR: r.legs[0].hip, kneeR: r.legs[0].knee, ankR: r.legs[0].ankle, hipL: r.legs[1].hip, kneeL: r.legs[1].knee, ankL: r.legs[1].ankle };
  const o = { secs: 0, slide: 0, slideAt: '', turn: 0, at: '', jump: 0, jumpAt: '', under: 0, underAt: '', over: 0, overAt: '', legs: 99, legsAt: '', knee: 180, dev: 0, ms: 0, end: null, vmax: 0, low: 0, steps: 0 };
  const q0 = new T.Quaternion(), foot = [null, null]; let was = null, arrived = 0, lp = null, lc = null; const p0 = W.step; let hold = null;
  // (the soles by the body's own skin: the points of heel and ball that lie lowest)
  const soles = [], M = F.afkBody.mesh, ga = M.geometry.attributes, pts = r.legs.map((g, i) => {
    const ix = M.skeleton.bones.findIndex((b) => b.name === 'afkBody:ankle' + (g.s > 0 ? '1' : '-1')), l = []; for (let j = 0; j < ga.position.count; j++) { let w = 0; for (let m = 0; m < 4; m++) if (ga.skinIndex.getComponent(j, m) === ix) w += ga.skinWeight.getComponent(j, m); if (w > 0.97 && ga.position.getY(j) < K.foot[i].h * 0.16) l.push([ga.position.getZ(j), j]); }
    l.sort((a, b) => a[0] - b[0]); const all = []; for (let j = 0; j < ga.position.count; j++) { if (ga.position.getY(j) > K.foot[i].h * 0.7) continue; let w = 0; for (let m = 0; m < 4; m++) if (ga.skinIndex.getComponent(j, m) === ix) w += ga.skinWeight.getComponent(j, m); if (w > 0.05) all.push(j); } soles.push(all); const m = M.skeleton.boneInverses[ix].clone().invert().premultiply(M.bindMatrix.clone().invert()), z0 = m.elements[14], at = (z) => l.slice().sort((a, b) => Math.abs(a[0] - z0 - z) - Math.abs(b[0] - z0 - z)).slice(0, 2).map((q) => q[1]); return at(-K.foot[i].heel).concat(at(K.foot[i].toe));
  });
  for (let n = 0; n < sec * 60; n++) {
    window.__frame(1 / 60); const I = W.info(), P = s.places.P.hero, tk = (n / 60).toFixed(2); O.updateMatrixWorld(true);
    if (P.clip === 'walk') o.secs = n / 60; else arrived++;
    for (const k in js) { const q = js[k].quaternion; if (prev[k]) { const d = 2 * Math.acos(Math.min(1, Math.abs(prev[k].dot(q)))) * D; if (d > o.turn) { o.turn = d; o.at = k + ' ' + tk; } prev[k].copy(q); } else prev[k] = q.clone(); }
    r.hips.getWorldPosition(v); if (lp) { const c = v.clone().sub(lp), sp = c.length() * 60 / 0.4914; o.vmax = Math.max(o.vmax, sp); if (lc) { const j = c.clone().sub(lc).length() * CM; if (j > o.jump) { o.jump = j; o.jumpAt = tk; } } lc = c; } lp = v.clone();
    const seg = r.legs.map((g) => [g.knee.getWorldPosition(new T.Vector3()), g.ankle.getWorldPosition(new T.Vector3())]);
    r.legs.forEach((g, i) => {
      const w = pts[i].map((j) => M.localToWorld(M.getVertexPosition(j, new T.Vector3()))), low = Math.min(...soles[i].map((j) => M.localToWorld(M.getVertexPosition(j, v)).y)), gr = I.y || 0, sd = g.s > 0 ? 1 : 0; o.knee = Math.min(o.knee, g.knee.rotation.x * D);
      if (P.clip !== 'sit' && low * CM < o.under) { o.under = low * CM; o.underAt = tk; }
      const S = I.sole, on = S && S.on[sd];
      // (the old walk tells nothing: the lower foot stands, and its sole's middle should not go anywhere)
      if (P.clip === 'walk' && !P.own) { const other = Math.min(...soles[1 - i].map((j) => M.localToWorld(M.getVertexPosition(j, v)).y)), c = w[0].clone().add(w[1]).add(w[2]).add(w[3]).multiplyScalar(0.25); if (low < other) { if (foot[i]) { const d = Math.hypot(c.x - foot[i].x, c.z - foot[i].z) * CM; if (d > o.slide) { o.slide = d; o.slideAt = tk; } } else { foot[i] = c; o.steps++; } } else foot[i] = null; }
      if (on) { const h = low - (I.y || 0); if (h * CM > o.over && !(I.y > 0)) { o.over = h * CM; o.overAt = tk + ' ' + sd + ' pit ' + S.pit[sd].toFixed(2) + ' ph ' + S.ph.toFixed(2); }
        // (the part of the sole that is on the ground must not go anywhere: heel or toes, whichever is the lower)
        const heel = w[0].y + w[1].y < w[2].y + w[3].y, fl = Math.abs(S.pit[sd]) < 0.02, c = (fl ? w[0].clone().add(w[1]).add(w[2]).add(w[3]).multiplyScalar(0.5) : heel ? w[0].clone().add(w[1]) : w[2].clone().add(w[3])).multiplyScalar(0.5), key = fl ? 'flat' : heel ? 'heel' : 'toe', b = foot[i];
        if (b && b.key === key) { const d = Math.hypot(c.x - b.c.x, c.z - b.c.z) * CM; if (d > o.slide) { o.slide = d; o.slideAt = tk + ' ' + key + sd; } } else { foot[i] = { key, c }; if (key === 'heel') o.steps++; } } else if (P.own) foot[i] = null;
    });
    // (how near the shins and ankles come to one another)
    for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) { const d = seg[0][0].clone().lerp(seg[0][1], a / 4).distanceTo(seg[1][0].clone().lerp(seg[1][1], b / 4)) * CM; if (d < o.legs) { o.legs = d; o.legsAt = tk; } }
    if (arrived > 80) break;
  }
  const h = s.places.P.hero, sp = s.places.def.spots, st = sp[s.places.P.spot || s.places.P.focus].stand; o.end = [(h.x - st.x) * CM, (h.z - st.z) * CM, Math.atan2(Math.sin(O.rotation.y - st.yaw), Math.cos(O.rotation.y - st.yaw)) * D].map((x) => +x.toFixed(2));
  for (const k in o) if (typeof o[k] === 'number') o[k] = +o[k].toFixed(2); return o;
};
module.exports = { MEASURE, WAYS, U, ready, send, cam, grab };
if (require.main === module) (async () => {
  fs.mkdirSync(out, { recursive: true }); const { browser, page, errors } = await H.open({ dsf: mode === 'measure' ? 1 : 1.5 }), armed = has('armed'), ways = opt('way', 'straight').split(',');
  const old = (v) => page.evaluate((v) => { window.__afkOldWalk = v; }, v);
  const start = async (W) => { await send(page, W[0], true); await H.step(page, 1 / 60, 50); await send(page, W[1]); };
  try {
    for (const cls of LISTC) {
      await old(false); await ready(page, cls, armed); await H.hold(page);
      for (const way of ways) {
        const W = WAYS[way], C = { yaw: +opt('yaw', 0.9), D: +opt('D', 2), ly: +opt('ly', 0.42), dx: +opt('dx', 0) };
        if (mode === 'measure') {
          await old(has('old')); await start(W); if (typeof W[2] === 'number') { await H.step(page, 1 / 60, Math.round(W[2] * 60)); await send(page, W[3]); }
          console.log(cls, way, JSON.stringify(await page.evaluate(MEASURE, 9)));
        } else if (mode === 'strip') {
          await old(has('old')); const L = opt('t', '0.02,0.2,0.4,0.6,0.8,1,1.2,1.4,1.6,1.8,2,2.2,2.4,2.6,2.8,3').split(',').map(Number); await start(W); let t = 0, sent = false, n = 0; const files = [];
          for (const x of L) {
            while (t < x - 1e-6) { await H.step(page, 1 / 60, 1); t += 1 / 60; if (typeof W[2] === 'number' && !sent && t >= W[2]) { sent = true; await send(page, W[3]); } }
            await cam(page, C); const f = path.join(out, `w_${cls}_${way}_${String(n++).padStart(2, '0')}.png`); await grab(page, f, opt('box', '420,620').split(',').map(Number)); files.push(f);
          }
          require('child_process').execFileSync('python', ['-P', path.join(__dirname, 'sheet.py'), 'row', path.join(out, `walk_${cls}_${way}${armed ? '_armed' : ''}${has('old') ? '_old' : ''}.png`), opt('cols', '8'), ...files]); files.forEach((f) => fs.unlinkSync(f));
        } else for (const o of [true, false]) {
          await old(o); await start(W); const dt = 1 / +opt('fps', 30); await cam(page, Object.assign({ fix: opt('at', '-0.1,-0.5').split(',').map(Number) }, C));
          for (let i = 0; i < +opt('n', 150); i++) { await H.step(page, dt / 2, 2); await grab(page, path.join(out, `v_${cls}_${way}_${o ? 'old' : 'new'}_${String(i).padStart(3, '0')}.png`), opt('box', '1400,760').split(',').map(Number)); }
        }
        await cam(page, null);
      }
      await old(false);
    }
  } finally { if (errors.length) console.log('page errors:', errors.slice(0, 5).join('\n')); await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
