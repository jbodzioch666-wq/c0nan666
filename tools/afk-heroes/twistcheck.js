#!/usr/bin/env node
/* Depthcrawl AFK - twistcheck.js: what the twist and half-way joints (afk/src/twist3d.js) do to a body, measured and shown.
 *   node tools/afk-heroes/twistcheck.js [--cls=warden,reaver] [--trade=woodcutting] [--out=DIR] [--shots] [--extra]
 * For each class's work body, over one stroke of the trade (the scene stepped by hand, 1/30 s): the same pose skinned with the
 * file's own weights (before) and the new ones (after) - per region the smallest cross-section kept against the bound body
 * (rings of skin round the bone) and the most stretched triangles. --shots: close-ups of the wind-up, the impact and the
 * follow-through, before and after side by side (DIR/<cls>-<view>.png). --extra: a fight blow, the rest stance and the death fall.
 * Playwright from %USERPROFILE%/c0nan666/tools/tests/node_modules; headed on the left monitor (DC_TEST_POS). */
'use strict';
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url');
const argv = process.argv.slice(2), opt = (n) => { const a = argv.find(x => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : null; };
const CLS = (opt('cls') || 'warden,reaver').split(','), TRADE = opt('trade') || 'woodcutting', OUT = opt('out') || path.join(__dirname, '..', '..', 'shots', 'trial');
const SHOTS = argv.includes('--shots'), EXTRA = argv.includes('--extra'), POS = process.env.DC_TEST_POS || '-1608,228';
const URL = pathToFileURL(path.join(__dirname, '..', '..', 'afk', 'index.html')).href;
const pw = require(path.join(process.env.USERPROFILE || '', 'c0nan666/tools/tests/node_modules/playwright'));
fs.mkdirSync(OUT, { recursive: true });
const TASK = { woodcutting: { type: 'gather', node: 'log1' }, mining: { type: 'gather', node: 'ore1' }, smithing: { type: 'craft', recipe: 'bar1' } };

// ---- in the page
function install() {
  const T = window.THREE, V = new T.Vector3(), M = new T.Matrix4();
  const K = window.__tw = {};
  K.fig = () => __afk.scene.heroFig;
  // the body's skin in the mesh's frame, by one of the two sets of weights (the bones as they stand)
  K.skin = (which) => {
    const B = K.fig().afkBody, m = B.mesh, g = m.geometry, tw = B.twist && B.twist.sets, pa = g.attributes.position.array, n = pa.length / 3;   // (a skirt's own geometry: measured by the body's sets, its hem with the hips)
    const si = tw ? tw[which].si : g.attributes.skinIndex.array, sw = tw ? tw[which].sw : g.attributes.skinWeight.array;
    K.fig().h.object3D.updateMatrixWorld(true); m.skeleton.update();
    const bm = m.skeleton.boneMatrices, out = new Float32Array(n * 3), b = m.bindMatrix.elements, bi = m.bindMatrixInverse.elements;
    for (let i = 0; i < n; i++) {
      const x0 = pa[i * 3], y0 = pa[i * 3 + 1], z0 = pa[i * 3 + 2];
      const x = b[0] * x0 + b[4] * y0 + b[8] * z0 + b[12], y = b[1] * x0 + b[5] * y0 + b[9] * z0 + b[13], z = b[2] * x0 + b[6] * y0 + b[10] * z0 + b[14];
      let ox = 0, oy = 0, oz = 0, tot = 0;
      for (let j = 0; j < 4; j++) {
        const w = sw[i * 4 + j]; if (!w) continue; const o = si[i * 4 + j] * 16; tot += w;
        ox += w * (bm[o] * x + bm[o + 4] * y + bm[o + 8] * z + bm[o + 12]); oy += w * (bm[o + 1] * x + bm[o + 5] * y + bm[o + 9] * z + bm[o + 13]); oz += w * (bm[o + 2] * x + bm[o + 6] * y + bm[o + 10] * z + bm[o + 14]);
      }
      ox /= tot; oy /= tot; oz /= tot;
      out[i * 3] = bi[0] * ox + bi[4] * oy + bi[8] * oz + bi[12]; out[i * 3 + 1] = bi[1] * ox + bi[5] * oy + bi[9] * oz + bi[13]; out[i * 3 + 2] = bi[2] * ox + bi[6] * oy + bi[10] * oz + bi[14];
    }
    return out;
  };
  // the rings and the regions' triangles, from the bound body (metres of the file)
  K.plan = () => {
    const f = K.fig(), B = f.afkBody, g = B.mesh.geometry, tw = B.twist && B.twist.sets, key = B.key, d = window.AFKArt['hero_' + key], J = d.joints, H = d.hosts;
    const kb = (f.h.e.dcH || 0.86) / (d.h || 1.75), hs = (d.h || 1.75) / 1.75, pa = g.attributes.position.array, n = pa.length / 3;
    const si = tw ? tw.off.si : g.attributes.skinIndex.array, sw = tw ? tw.off.sw : g.attributes.skinWeight.array;
    const P = (i) => [pa[i * 3] / kb, pa[i * 3 + 1] / kb, pa[i * 3 + 2] / kb];
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.sqrt(dot(a, a));
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const rings = [], seg = [];
    const limbW = (i, set) => { let w = 0; for (let j = 0; j < 4; j++) if (set[si[i * 4 + j]]) w += sw[i * 4 + j] / 255; return w; };
    [['R', -1], ['L', 1]].forEach(([c, s]) => {
      const arm = {}, leg = {}; ['sh', 'el', 'hand'].forEach((nm) => { arm[H.indexOf(nm + s)] = 1; }); ['hip', 'knee', 'ankle'].forEach((nm) => { leg[H.indexOf(nm + s)] = 1; });
      H.forEach((nm, i) => { if (nm === 'hand' + s) arm[i] = 1; }); for (let i = H.length; i < 200; i++) arm[i] = arm[i] || 0;
      const S = [[J['sh' + c], J['el' + c], arm, 'upper'], [J['el' + c], J['wr' + c], arm, 'fore'], [J['hip' + c], J['knee' + c], leg, 'thigh'], [J['knee' + c], J['ankle' + c], leg, 'shin']];
      S.forEach(([A, Bq, set, nm]) => {
        const ax = sub(Bq, A), L = len(ax), u = ax.map((x) => x / L), e1 = cross(u, Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]), l1 = len(e1), a1 = e1.map((x) => x / l1), a2 = cross(u, a1);
        seg.push({ side: c, nm, A, u, L, set, rmax: (set === arm ? 0.13 : 0.2) * hs });
        // rings at t = 0, 0.1 ... 1: the outermost point in each of 20 directions round the bone, within a slab
        for (let q = 0; q <= 10; q++) {
          const t0 = q / 10, bins = new Array(20).fill(-1), br = new Array(20).fill(0), slab = 0.022 * hs, rmax = (set === arm ? 0.13 : 0.2) * hs;
          for (let i = 0; i < n; i++) {
            const p = sub(P(i), A), al = dot(p, u); if (Math.abs(al - t0 * L) > slab) continue;
            const x = dot(p, a1), y = dot(p, a2), r = Math.hypot(x, y); if (r > rmax || limbW(i, set) < (t0 <= 0.1 ? 0.3 : 0.6)) continue;
            const b = Math.min(19, Math.floor((Math.atan2(y, x) + Math.PI) / (2 * Math.PI) * 20)); if (r > br[b]) { br[b] = r; bins[b] = i; }
          }
          const ids = bins.filter((i) => i >= 0), rr = br.filter((x) => x > 0).sort((a, b) => a - b); if (ids.length >= 16 && rr[rr.length - 1] < 2.2 * rr[rr.length >> 1]) rings.push({ side: c, nm, t: t0, ids });
        }
      });
    });
    // the region of a ring / of a point
    const regOf = (nm, t) => nm === 'upper' ? (t <= 0.15 ? 'shoulder' : t >= 0.85 ? 'elbow' : 'upperarm') : nm === 'fore' ? (t <= 0.15 ? 'elbow' : t >= 0.85 ? 'wrist' : 'forearm') : nm === 'thigh' ? (t <= 0.15 ? 'hip' : t >= 0.85 ? 'knee' : 'thigh') : (t <= 0.15 ? 'knee' : t >= 0.85 ? 'ankle' : 'shin');
    rings.forEach((r) => { r.reg = regOf(r.nm, r.t); });
    // triangles by region (their middle against each segment)
    const ix = g.index.array, tris = [];
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t], b = ix[t + 1], c = ix[t + 2], pa3 = P(a), pb = P(b), pc = P(c), mid = [(pa3[0] + pb[0] + pc[0]) / 3, (pa3[1] + pb[1] + pc[1]) / 3, (pa3[2] + pb[2] + pc[2]) / 3];
      let reg = null, side = null;
      for (const s of seg) {
        if (Math.min(limbW(a, s.set), limbW(b, s.set), limbW(c, s.set)) < 0.5) continue;
        const p = sub(mid, s.A), al = dot(p, s.u) / s.L; if (al < -0.2 || al > 1.1) continue;
        const r = len(sub(p, s.u.map((x) => x * al * s.L))); if (r > s.rmax) continue;
        reg = regOf(s.nm, al); side = s.side; if (al >= 0 && al <= 1) break;
      }
      if (!reg) continue;
      const e = [len(sub(pa3, pb)), len(sub(pb, pc)), len(sub(pc, pa3))]; if (Math.min(...e) < 0.0015 * hs) continue;   // (slivers: their ratio is noise)
      tris.push({ a, b, c, e, reg, side });
    }
    K.P = { rings, tris, kb, key };
    return { key, rings: rings.length, tris: tris.length, twist: !!tw, changed: tw ? tw.changed : 0, bones: B.mesh.skeleton.bones.length };
  };
  const area = (p, ids, k) => {   // the ring's vector area
    let cx = 0, cy = 0, cz = 0; ids.forEach((i) => { cx += p[i * 3]; cy += p[i * 3 + 1]; cz += p[i * 3 + 2]; }); cx /= ids.length; cy /= ids.length; cz /= ids.length;
    let ax = 0, ay = 0, az = 0;
    for (let q = 0; q < ids.length; q++) { const i = ids[q], j = ids[(q + 1) % ids.length], x1 = p[i * 3] - cx, y1 = p[i * 3 + 1] - cy, z1 = p[i * 3 + 2] - cz, x2 = p[j * 3] - cx, y2 = p[j * 3 + 1] - cy, z2 = p[j * 3 + 2] - cz; ax += y1 * z2 - z1 * y2; ay += z1 * x2 - x1 * z2; az += x1 * y2 - y1 * x2; }
    return 0.5 * Math.hypot(ax, ay, az) / (k * k);
  };
  K.measure = () => {
    const Pn = K.P, g = K.fig().afkBody.mesh.geometry, rest = g.attributes.position.array, out = {};
    if (!Pn.rest) Pn.rest = Pn.rings.map((r) => area(rest, r.ids, 1));
    // (the skin's own scale: the bones may carry the figure's; measured on a rigid part - none needed, ratios of the two sets are what is compared, and the bind's scale is 1)
    ['off', 'on'].forEach((w) => {
      if (w === 'on' && !(K.fig().afkBody.twist && K.fig().afkBody.twist.sets)) return;
      const p = K.skin(w), o = out[w] = { ring: {}, tri: {} };
      Pn.rings.forEach((r, q) => { const a = area(p, r.ids, 1) / Pn.rest[q], k = r.reg + r.side; if (!(o.ring[k] <= a)) o.ring[k] = a; });
      const d = (i, j) => Math.hypot(p[i * 3] - p[j * 3], p[i * 3 + 1] - p[j * 3 + 1], p[i * 3 + 2] - p[j * 3 + 2]) / Pn.kb, by = {};
      Pn.tris.forEach((t) => { const s = Math.max(d(t.a, t.b) / t.e[0], d(t.b, t.c) / t.e[1], d(t.c, t.a) / t.e[2]), c = Math.min(d(t.a, t.b) / t.e[0], d(t.b, t.c) / t.e[1], d(t.c, t.a) / t.e[2]); (by[t.reg + t.side] || (by[t.reg + t.side] = [])).push([s, c]); });
      for (const k in by) { const s = by[k].map((x) => x[0]).sort((a, b) => a - b), c = by[k].map((x) => x[1]).sort((a, b) => a - b); o.tri[k] = { max: s[s.length - 1], p99: s[Math.floor(s.length * 0.99)], over: s.filter((x) => x > 1.3).length / s.length, min: c[0], p01: c[Math.floor(c.length * 0.01)] }; }
    });
    return out;
  };
  K.step = (dt) => { __afk.scene.frame(dt); const w = __afk.scene.info().work; return w ? w.t : null; };
  // the body shown with one set of weights (the mesh's own geometry, which may be a copy)
  K.show = (which) => { const g = K.fig().afkBody.mesh.geometry, tw = g.userData.twist; if (!tw || g.attributes.skinIndex.array.length !== tw[which].si.length) return false; g.attributes.skinIndex.array.set(tw[which].si); g.attributes.skinWeight.array.set(tw[which].sw); g.attributes.skinIndex.needsUpdate = g.attributes.skinWeight.needsUpdate = true; return true; };
  // a close-up: the camera `dist` metres from a point between joints, from a direction in the figure's frame
  K.shot = (view) => {
    const f = K.fig(), fo = f.h.object3D, rig = f.h.e.rig, R = __afk.scene.renderer, sc = __afk.scene.scene, by = (a, s) => a.find((x) => x.s === s);
    const Ar = by(rig.arms, -1), Al = by(rig.arms, 1), Lr = by(rig.legs, -1), Ll = by(rig.legs, 1);
    const J = { shR: Ar.sh, elR: Ar.el, wrR: Ar.hand, shL: Al.sh, elL: Al.el, wrL: Al.hand, hipR: Lr.hip, kneeR: Lr.knee, hipL: Ll.hip, kneeL: Ll.knee, head: rig.head, hips: rig.hips };
    fo.updateMatrixWorld(true);
    const tgt = new T.Vector3(); view.at.forEach((nm) => { tgt.add(J[nm].getWorldPosition(new T.Vector3())); }); tgt.multiplyScalar(1 / view.at.length);
    const m = fo.matrixWorld, unit = new T.Vector3().setFromMatrixColumn(m, 1).length() * (f.h.e.dcH || 0.86) / 1.75;
    const dir = new T.Vector3(view.from[0], view.from[1], view.from[2]).normalize().transformDirection(m);
    const c = R.domElement, cam = new T.PerspectiveCamera(26, c.width / c.height, 0.02, 80);
    cam.position.copy(tgt).addScaledVector(dir, view.dist * unit); cam.lookAt(tgt); cam.updateMatrixWorld(true);
    const hid = []; sc.children.forEach((o) => { if (o !== fo && !o.isLight && o.visible) { let has = false; o.traverse((x) => { if (x.isLight) has = true; }); if (!has) { o.visible = false; hid.push(o); } } });
    const bg = sc.background, fog = sc.fog; sc.background = new T.Color(0x5a626c); sc.fog = null;
    R.render(sc, cam); const url = c.toDataURL('image/jpeg', 0.92);
    hid.forEach((o) => { o.visible = true; }); sc.background = bg; sc.fog = fog;
    return url;
  };
  K.cost = () => {
    const B = K.fig().afkBody, bs = B.twist ? B.twist.bones.filter((b) => b.afkSolve) : [], fo = K.fig().h.object3D; if (!bs.length) return null;
    let n = 0; const b0 = bs[0], old = b0.afkSolve; const t0 = performance.now(); for (let i = 0; i < 2000; i++) bs.forEach((b) => b.afkSolve(b)); const per = (performance.now() - t0) / 2000;
    const um = b0.updateMatrixWorld; b0.updateMatrixWorld = function (f2) { n++; um.call(this, f2); }; const uw = b0.updateWorldMatrix; b0.updateWorldMatrix = function (p, c) { n++; uw.call(this, p, c); };
    __afk.scene.frame(1 / 60); b0.updateMatrixWorld = um; b0.updateWorldMatrix = uw;
    const t1 = performance.now(); for (let i = 0; i < 300; i++) fo.updateMatrixWorld(true); const walk = (performance.now() - t1) / 300;
    return { bones: bs.length, msPerSolveAll: +per.toFixed(4), solvesPerFrame: n, msFigureWalk: +walk.toFixed(4), skeleton: B.mesh.skeleton.bones.length };
  };
}

const VIEWS = [
  { name: 'forearmR', at: ['elR', 'wrR'], from: [-1, 0.35, 0.7], dist: 0.75 },
  { name: 'forearmR-in', at: ['elR', 'wrR'], from: [0.6, 0.3, 1], dist: 0.75 },
  { name: 'wristR', at: ['wrR'], from: [-1, 0.4, 0.5], dist: 0.42 },
  { name: 'wristL', at: ['wrL'], from: [1, 0.4, 0.5], dist: 0.42 },
  { name: 'elbowR', at: ['elR'], from: [-1, 0.2, -0.4], dist: 0.55 },
  { name: 'elbowL', at: ['elL'], from: [1, 0.2, -0.4], dist: 0.55 },
  { name: 'shoulders-front', at: ['shR', 'shL'], from: [0, 0.3, 1], dist: 1.35 },
  { name: 'shoulders-back', at: ['shR', 'shL'], from: [0, 0.35, -1], dist: 1.35 },
  { name: 'shoulderR-side', at: ['shR'], from: [-1, 0.25, 0.25], dist: 0.9 },
  { name: 'shoulderL-side', at: ['shL'], from: [1, 0.25, 0.25], dist: 0.9 },
  { name: 'knees', at: ['kneeR', 'kneeL'], from: [-0.5, 0.15, 1], dist: 1.3 },
  { name: 'knees-side', at: ['kneeR', 'kneeL'], from: [-1, 0.1, 0.15], dist: 1.3 }
];
const MOMENTS = [['wind-up', -0.46], ['impact', 0.0], ['follow', 0.13]];
const REG = ['wrist', 'forearm', 'elbow', 'upperarm', 'shoulder', 'hip', 'thigh', 'knee'];

(async () => {
  const browser = await pw.chromium.launch({ headless: false, args: ['--window-position=' + POS, '--window-size=1320,940', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', (e) => errs.push(String(e && e.stack || e))); page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource/.test(m.text())) errs.push(m.type() + ': ' + m.text()); });
  const wait = (fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms || 60000, polling: 50 });
  await page.goto(URL); await wait(() => !!(window.__afk && __afk.scene && __afk.ui));
  await page.evaluate(install);
  if (opt('off')) await page.evaluate((o) => { o.split(',').forEach((e) => { const [k, ps] = e.split(':'); AFKTwist.OFF[k] = {}; ps.split('+').forEach((p) => { AFKTwist.OFF[k][p] = true; }); }); }, opt('off'));   // (--off=base:shmid+shtw: parts left out, for trying)
  const sheet = async (file, title, cells, cols) => {   // cells: [{ label, url }]
    const p = await ctx.newPage(); await p.setViewportSize({ width: cols * 644 + 8, height: 100 });
    await p.setContent('<body style="margin:4px;background:#111;color:#ddd;font:14px sans-serif"><div style="padding:4px 2px 8px;font-size:17px">' + title + '</div><div style="display:grid;grid-template-columns:repeat(' + cols + ',640px);gap:4px">' +
      cells.map((c) => '<div><div style="padding:2px">' + c.label + '</div><img src="' + c.url + '" style="width:640px;display:block"></div>').join('') + '</div></body>');
    await p.waitForFunction(() => [...document.images].every((i) => i.complete)); await p.screenshot({ path: file, fullPage: true }); await p.close();
  };
  const report = {}; let plan = null;
  for (const cls of CLS) {
    if (!argv.includes('--nowork')) {
    await page.evaluate(([cls, task]) => { __afk.newGame({ name: 'Twist', cls }); const S = __afk.state; for (const t in S.trades) S.trades[t].lvl = 20; __afk.timeScale = 1; AFK.clearTasks(S); AFK.setTask(S, task); }, [cls, TASK[TRADE]]);
    await wait((tr) => { const i = __afk.scene.info(); return i.sceneryReady && i.hero && i.hero.ready && !i.heroPending && i.look && i.look.work === tr && i.work && i.work.pose === tr && i.work.blend >= 1 && i.heroBody === AFKBody.pick({ cls: __afk.state.cls, gear: __afk.state.gear }, true) && __afk.scene.heroFig.afkBody && __afk.scene.heroFig.afkBody.key === i.heroBody; }, TRADE);
    await page.waitForTimeout(600);
    await page.evaluate(() => { __afk.timeScale = 0; });
    plan = await page.evaluate(() => __tw.plan());
    // one whole stroke, from a follow-through's end to the next
    const rows = await page.evaluate(() => {
      const K = __tw, rows = []; let t = K.step(1 / 30), guard = 0, last = t;
      while (guard++ < 400) { last = t; t = K.step(1 / 30); if (t != null && last != null && t < last - 0.3) break; }   // (to the start of a stroke)
      guard = 0; do { rows.push({ t, m: K.measure(), r: K.fig().afkBody.twist ? K.fig().afkBody.twist.rolls() : null }); last = t; t = K.step(1 / 60); } while (guard++ < 400 && !(t < last - 0.3));
      return rows;
    });
    const sum = {};
    ['off', 'on'].forEach((w) => { sum[w] = {}; REG.forEach((rg) => ['R', 'L'].forEach((sd) => {
      const k = rg + sd; let ring = 9, rt = null, mx = 0, mt = null, p99 = 0, over = 0, mn = 9;
      rows.forEach((r) => { const m = r.m[w]; if (!m) return; if (m.ring[k] < ring) { ring = m.ring[k]; rt = r.t; } const q = m.tri[k]; if (q) { if (q.max > mx) { mx = q.max; mt = r.t; } p99 = Math.max(p99, q.p99); over = Math.max(over, q.over); mn = Math.min(mn, q.p01); } });
      sum[w][k] = { area: ring === 9 ? null : +ring.toFixed(3), areaAt: rt, stretch: +mx.toFixed(2), stretchAt: mt, p99: +p99.toFixed(2), over130: +(over * 100).toFixed(2), short01: mn === 9 ? null : +mn.toFixed(2) };
    })); });
    const cost = await page.evaluate(() => __tw.cost());
    if (rows[0].r) { const rg = {}; rows.forEach((r) => { for (const k in r.r) { const d = r.r[k] * 180 / Math.PI; rg[k] = rg[k] || [d, d]; rg[k][0] = Math.min(rg[k][0], d); rg[k][1] = Math.max(rg[k][1], d); } }); console.log('rolls over the stroke, degrees: ' + Object.keys(rg).map((k) => k + ' ' + rg[k][0].toFixed(0) + '..' + rg[k][1].toFixed(0)).join(', ')); }
    report[plan.key] = { plan, frames: rows.length, sum, cost };
    console.log('\n== ' + cls + ' -> ' + plan.key + '  (' + rows.length + ' frames of ' + TRADE + '; rings ' + plan.rings + ', triangles ' + plan.tris + ', points re-weighted ' + plan.changed + ', bones ' + plan.bones + ')');
    console.log('region      | smallest cross-section kept (before > after) | longest edge x (before > after) | p99 (before > after) | tris over 1.3x % | shortest edge p01');
    REG.forEach((rg) => ['R', 'L'].forEach((sd) => { const a = sum.off[rg + sd], b = sum.on[rg + sd] || {}; if (a.area == null && !a.stretch) return;
      console.log((rg + ' ' + sd).padEnd(12) + '| ' + (String(a.area) + ' > ' + String(b.area) + '   (at ' + (a.areaAt == null ? '-' : a.areaAt.toFixed(2)) + ' / ' + (b.areaAt == null ? '-' : b.areaAt.toFixed(2)) + ' s)').padEnd(45) + '| ' + (a.stretch + ' > ' + b.stretch).padEnd(32) + '| ' + (a.p99 + ' > ' + b.p99).padEnd(21) + '| ' + (a.over130 + ' > ' + b.over130).padEnd(17) + '| ' + a.short01 + ' > ' + b.short01); }));
    console.log('cost ' + JSON.stringify(cost));
    if (SHOTS) {
      for (const [mn, mt] of MOMENTS.filter((m) => !opt('moments') || opt('moments').split(',').includes(m[0]))) {
        await page.evaluate((mt) => { const K = __tw; let t = K.step(1 / 60), last = t, g = 0; while (g++ < 900 && !(t < last - 0.3)) { last = t; t = K.step(1 / 60); } g = 0; while (g++ < 900 && t < mt) t = K.step(1 / 120); }, mt);
        const cells = [];
        for (const v of VIEWS.filter((v) => !opt('views') || opt('views').split(',').includes(v.name))) for (const w of ['off', 'on']) { const url = await page.evaluate(([v, w]) => { __tw.show(w); return __tw.shot(v); }, [v, w]); cells.push({ label: v.name + ' - ' + (w === 'off' ? 'BEFORE' : 'AFTER'), url }); }
        await page.evaluate(() => __tw.show(window.AFKTwist.on(__tw.fig().afkBody.key) ? 'on' : 'off'));
        await sheet(path.join(OUT, plan.key + '-' + TRADE + '-' + mn + (opt('tag') ? '-' + opt('tag') : '') + '.png'), plan.key + ' - ' + TRADE + ' - ' + mn + ' (left: before, right: after)', cells, +(opt('cols') || 4));
      }
    }
    }
    if (EXTRA) {
      // a fight: the rest stance, a blow, the death fall - the same poses before and after; then the switch itself (bound again)
      const TIER = +(opt('tier') || 4);
      const fight = async () => {
        await page.evaluate(([cls, bare, tier]) => { __afk.timeScale = 1; __afk.newGame({ name: 'Twist', cls }); const S = __afk.state; S.hero.lvl = 15; __afk.grantGear(tier, 1); if (bare) S.gear.chest = null; AFK.clearTasks(S); AFK.setTask(S, { type: 'fight', zone: 'bramblewood' }); }, [cls, argv.includes('--bare'), TIER]);
        await wait(() => { const i = __afk.scene.info(), f = __afk.scene.heroFig; return i.sceneryReady && i.hero && i.hero.ready && !i.heroPending && i.ctx && i.ctx.mode !== 'work' && f && f.afkBody && f.afkBody.key === AFKBody.pick({ cls: __afk.state.cls, gear: __afk.state.gear }, false) && __afk.scene.foeFig && __afk.scene.foeFig.ready; });
        await page.waitForTimeout(1200);
        return page.evaluate(() => {
          const K = __tw, f = K.fig(), o = [], full = { at: ['hips', 'head'], from: [-0.45, 0.2, 1], dist: 4.2 }, up = { at: ['shR', 'shL'], from: [-0.3, 0.25, 1], dist: 1.9 }, back = { at: ['shR', 'shL'], from: [0.4, 0.3, -1], dist: 2.2 }, legs = { at: ['kneeR', 'kneeL', 'hips'], from: [-0.6, 0.15, 1], dist: 1.9 }, down = { at: ['hips', 'head'], from: [-0.4, 1, 0.8], dist: 4.2 };
          const both = !!f.afkBody.mesh.geometry.userData.twist, name = window.__afkNoTwist ? 'BEFORE (switch off)' : 'AFTER';
          const two = (label, v) => { if (!both) { o.push([label + ' - ' + name, K.shot(v)]); return; } ['off', 'on'].forEach((w) => { K.show(w); o.push([label + ' - ' + (w === 'off' ? 'BEFORE' : 'AFTER'), K.shot(v)]); }); };
          const plan = K.plan(), rows = [], rec = () => rows.push(K.measure());
          __afk.timeScale = 0;
          f.h.play('idle'); for (let i = 0; i < 20; i++) { K.step(1 / 30); rec(); } two('rest', full); two('rest, arms', up); two('rest, back', back);
          f.h.play('attack'); for (let i = 0; i < 5; i++) { K.step(1 / 30); rec(); } two('blow, early', up); for (let i = 0; i < 4; i++) { K.step(1 / 30); rec(); } two('blow, late', up); two('blow, back', back); for (let i = 0; i < 12; i++) { K.step(1 / 30); rec(); }
          f.h.play('walk'); for (let i = 0; i < 14; i++) { K.step(1 / 30); rec(); } two('walk', full); two('walk, legs', legs);
          f.h.play('death'); for (let i = 0; i < 12; i++) { K.step(1 / 30); rec(); } two('death fall', full); for (let i = 0; i < 70; i++) { K.step(1 / 30); if (i % 5 === 0) rec(); } two('fallen', down);
          if (both) K.show(window.AFKTwist.on(f.afkBody.key) ? 'on' : 'off');
          const mn = { off: {}, on: {} }; rows.forEach((r) => ['off', 'on'].forEach((w) => { if (r[w]) for (const k in r[w].ring) if (!(mn[w][k] <= r[w].ring[k])) mn[w][k] = r[w].ring[k]; }));
          return { o, plan, mn, both, state: f.h.state };
        });
      };
      let ex = await fight();
      if (!ex.both) {   // (a body with a skirt has a geometry of its own: the same poses again with the switch off)
        await page.evaluate(() => { window.__afkNoTwist = true; }); const e2 = await fight(); await page.evaluate(() => { window.__afkNoTwist = false; });
        const o = []; ex.o.forEach((c, i) => { o.push(e2.o[i], c); }); ex.o = o;
      }
      // the switch: off binds the body again with the file's own weights, on puts the new ones back
      const sw = await page.evaluate(async () => {
        const f0 = __tw.fig(); __afk.timeScale = 1; f0.h.play('idle');
        const st = () => { const f = __tw.fig(), B = f.afkBody, tw = B && B.mesh.geometry.userData.twist; return B ? { n: B.n, state: tw ? tw.state : null, bones: B.mesh.skeleton.bones.length } : null; };
        const a = st(); window.__afkNoTwist = true; await new Promise((r) => setTimeout(r, 700)); const b = st();
        window.__afkNoTwist = false; await new Promise((r) => setTimeout(r, 700)); const c = st();
        return { a, b, c };
      });
      const key = ex.plan.key, bad = [];
      for (const k in ex.mn.on) if (ex.mn.on[k] < ex.mn.off[k] - 0.03) bad.push(k + ' ' + ex.mn.off[k].toFixed(2) + '>' + ex.mn.on[k].toFixed(2));
      const gain = Object.keys(ex.mn.on).map((k) => ex.mn.on[k] - ex.mn.off[k]), worstB = Math.min(...Object.values(ex.mn.off)), worstA = Math.min(...Object.values(ex.mn.on));
      console.log('\n== ' + cls + ' in a fight -> ' + key + ': rest, blow, walk, death. smallest ring kept ' + worstB.toFixed(2) + ' > ' + worstA.toFixed(2) + '; mean change ' + (gain.reduce((a, b) => a + b, 0) / gain.length).toFixed(3) + '; rings worse by 0.03: ' + (bad.join(', ') || 'none') + '; switch ' + JSON.stringify(sw));
      console.log('   by region (smallest over the poses, before > after): ' + REG.map((rg) => ['R', 'L'].map((sd) => ex.mn.off[rg + sd] == null || ex.mn.on[rg + sd] == null ? null : rg + sd + ' ' + ex.mn.off[rg + sd].toFixed(2) + '>' + ex.mn.on[rg + sd].toFixed(2)).filter(Boolean).join(' ')).filter(Boolean).join(' | '));
      report['fight_' + key] = { mn: ex.mn, sw };
      await sheet(path.join(OUT, key + '-fight-rest-death.png'), key + ' (' + cls + ' in a fight) - rest, blow, walk, death (left: before, right: after)', ex.o.map(([label, url]) => ({ label, url })), 4);
    }
  }
  fs.writeFileSync(path.join(OUT, 'numbers-' + CLS.join('-') + '.json'), JSON.stringify(report, null, 1));
  if (errs.length) console.log('\nPAGE ERRORS / WARNINGS:\n' + [...new Set(errs)].slice(0, 20).join('\n'));
  await browser.close();
  console.log('DONE');
})().catch((e) => { console.error(e); process.exit(1); });
