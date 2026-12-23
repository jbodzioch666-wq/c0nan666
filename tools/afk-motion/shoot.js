/* Depthcrawl AFK - tools/afk-motion/shoot.js: stills and frames of a stroke, old keys against the recorded motion.
 *   node tools/afk-motion/shoot.js sheet   [--out=shots/trial/frames]   8 moments of one stroke: Human and Half-Orc, old and new, game camera and close; the impact of all 8 bodies
 *   node tools/afk-motion/shoot.js video   [--out=shots/trial/vframes]  about 2 strokes at 30 a second, old and new, Human, the close camera
 *   node tools/afk-motion/shoot.js look cls t [yaw]                      one close still (to try things)
 * Then tools/afk-motion/sheet.py lays them out. One browser, headed, on the left monitor. */
'use strict';
const fs = require('fs'), path = require('path');
const H = require('./harness.js');
const args = process.argv.slice(2), argv = args.filter((a) => !a.startsWith('--')), mode = argv[0] || 'sheet';
const opt = (n, d) => { const a = args.find((x) => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : d; };
const ROOT = path.join(__dirname, '..', '..');
const MOMENTS = [-0.72, -0.45, -0.24, -0.12, -0.05, 0, 0.1, 0.32];
const CLOSE = { yaw: 0.25, D: 1.85, ly: 0.44, dx: 0.12 }, GAME_BOX = [300, 300], CLOSE_BOX = [560, 600];

async function setOld(page, old) { await page.evaluate((o) => { window.__afkOldChop = !!o; }, old); }
// the close camera: on the hero's middle; null: the game's own
async function cam(page, c) {
  await page.evaluate((c) => { const s = __afk.scene, p = s.heroFig.h.object3D.position; s.camHold = c ? { cx: p.x + (c.dx == null ? 0.22 : c.dx), cz: p.z + (c.dz || 0), ly: c.ly, D: c.D, yaw: c.yaw } : null; }, c);
}
// the scene's own canvas (no page furniture over it), a frame of dt run first in the same task so the drawing is still there;
// box: [width, height] cut out about the hero and the trunk (canvas pixels)
async function grab(page, file, box, dt) {
  const url = await page.evaluate(([box, dt]) => {
    window.__frame(dt || 0);
    const s = __afk.scene, cv = s.renderer.domElement, p = s.heroFig.h.object3D.position, v = new THREE.Vector3(p.x + 0.2, 0.44, p.z).project(s.camera);
    const cx = (v.x * 0.5 + 0.5) * cv.width, cy = (-v.y * 0.5 + 0.5) * cv.height, w = Math.min(box[0], cv.width), h = Math.min(box[1], cv.height);
    const x = Math.max(0, Math.min(cv.width - w, cx - w / 2)), y = Math.max(0, Math.min(cv.height - h, cy - h / 2));
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(cv, x, y, w, h, 0, 0, w, h);
    return c.toDataURL('image/png');
  }, [box, dt || 0]);
  fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
}
// a fresh stroke, then to each moment in turn
async function moments(page, list, each) {
  await H.seek(page, 0.45, 1 / 120);          // past a stroke's end: the next one from its start
  for (const t of list) { const at = await H.seek(page, t, 1 / 240); await each(t, at); }
}

(async () => {
  const out = path.resolve(ROOT, opt('out', mode === 'video' ? 'shots/trial/vframes' : 'shots/trial/frames')); fs.mkdirSync(out, { recursive: true });
  const { browser, page, errors } = await H.open({ dsf: 2 });
  try {
    if (mode === 'look') {
      const cls = argv[1] || 'warden', t = +(argv[2] || 0);
      await H.chop(page, cls); await H.hold(page);
      await setOld(page, args.includes('--old'));
      await H.step(page, 1 / 60, 30);
      await page.evaluate((t) => { for (let n = 0; n < 4000; n++) { window.__frame(1 / 60); if (Math.abs(__afk.scene.info().work.t - t) < 0.012) return; } throw new Error('look: never at ' + t); }, t);
      await (async (each) => each())(async () => {
        for (const yaw of (argv[3] ? [+argv[3]] : [-1.2, -0.8, -0.45, 0, 0.4])) { await cam(page, Object.assign({}, CLOSE, { yaw })); await grab(page, path.join(out, 'look_' + cls + '_' + t + '_' + yaw + '.png'), CLOSE_BOX); }
        await cam(page, null); await grab(page, path.join(out, 'look_' + cls + '_' + t + '_game.png'), GAME_BOX);
        console.log(JSON.stringify(await page.evaluate(() => __afk.scene.info().work)));
      });
    } else if (mode === 'sheet') {
      for (const cls of H.CLASSES) {
        await H.chop(page, cls); await H.hold(page);
        const full = cls === 'warden' || cls === 'reaver';
        for (const old of [true, false]) {
          await setOld(page, old); await H.step(page, 1 / 30, 150);   // (the game's camera settled)
          const tag = cls + '_' + (old ? 'old' : 'new');
          await moments(page, full ? MOMENTS : [0], async (t) => {
            const k = MOMENTS.indexOf(t);
            await cam(page, CLOSE); await grab(page, path.join(out, tag + '_close_' + k + '.png'), CLOSE_BOX);
            if (full) { await cam(page, null); await grab(page, path.join(out, tag + '_game_' + k + '.png'), GAME_BOX); }
          });
        }
        console.log('shot', cls);
      }
    } else if (mode === 'strip') {   // (twelve moments from -0.5 to +0.1 s, close camera: `strip warden,reaver`; the fists' distances to the bit are printed)
      const ST = []; for (let i = 0; i < 12; i++) ST.push(+(-0.5 + i * 0.6 / 11).toFixed(3));
      for (const cls of (argv[1] || 'warden,reaver').split(',')) {
        await H.chop(page, cls); await H.hold(page); await setOld(page, args.includes('--old')); await cam(page, Object.assign({}, CLOSE, { yaw: +opt('yaw', CLOSE.yaw) })); await H.step(page, 1 / 60, 40);
        const rows = [];
        await moments(page, ST, async (t) => {
          await grab(page, path.join(out, 'strip_' + cls + '_' + String(ST.indexOf(t)).padStart(2, '0') + '.png'), CLOSE_BOX);
          rows.push(await page.evaluate(() => { const s = __afk.scene, K = s.heroFig.afkWork, w = s.info().work, T = THREE, a = K.gR.getWorldPosition(new T.Vector3()), b = K.gL.getWorldPosition(new T.Vector3()), tp = new T.Vector3().fromArray(w.tip), el = K.r.arms[0].el.getWorldPosition(new T.Vector3()), hf = tp.clone().sub(a).normalize(), fa = a.clone().sub(el).normalize(), ch = K.r.chest ? K.r.chest.getWorldPosition(new T.Vector3()) : a;
            return [w.t.toFixed(2), (a.distanceTo(tp) * 203).toFixed(0), (b.distanceTo(tp) * 203).toFixed(0), (Math.acos(hf.dot(fa)) * 57.3).toFixed(0), (Math.asin(hf.y) * 57.3).toFixed(0), (a.y * 203).toFixed(0)].join('/'); }));
        });
        console.log(cls, 't / R fist to bit cm / L fist to bit cm / haft to forearm deg / haft up deg / R fist height cm:', rows.join('  '));
      }
    } else if (mode === 'wind') {   // (the wind-up from the game's camera, every body: are the fists clear of the face?)
      for (const cls of H.CLASSES) {
        await H.chop(page, cls); await H.hold(page); await setOld(page, args.includes('--old')); await H.step(page, 1 / 30, 150); const CL = args.includes('--close'); await cam(page, CL ? CLOSE : null);
        await moments(page, [-0.55, -0.38, -0.2], async (t) => { await grab(page, path.join(out, 'wind_' + cls + '_' + (t + 1).toFixed(2) + '.png'), CL ? CLOSE_BOX : GAME_BOX); });
      }
    } else if (mode === 'video') {
      const cls = argv[1] || 'warden';
      for (const old of [true, false]) {
        await H.chop(page, cls); await H.hold(page); await setOld(page, old); await cam(page, CLOSE); await H.step(page, 1 / 60, 40);
        await H.seek(page, 0.45, 1 / 120);
        const n = +opt('n', 84);
        for (let i = 0; i < n; i++) { await H.step(page, 1 / 120, 3); await grab(page, path.join(out, cls + '_' + (old ? 'old' : 'new') + '_' + String(i).padStart(3, '0') + '.png'), CLOSE_BOX, 1 / 120); }
        console.log('frames', cls, old ? 'old' : 'new', n);
      }
    }
    if (errors.length) console.log('PAGE ERRORS', errors.slice(0, 6));
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
