#!/usr/bin/env node
/* Depthcrawl AFK - a sheet of a class's looks by material tier, side by side in the game's own light (no test: a picture to look at).
 *   node afk/test/looks.js [--class=warden] [--tiers=1-12] [--view=front|back|side|left] [--close[=chest|head|legs|gear]] [--mix=chest:12,head:1,weapon:7,offhand:4] [--no=head,offhand]
 *        [--size=WxH a figure] [--per=6 a row] [--light=forest|dungeon] [--rest] [--pose=JSON] [--art=DIR] [--out=FILE.png]
 * --tiers takes lists too (4,5,6). --mix: those slots at those tiers, the rest at the column's. --no: slots left empty. --rest: the portraits' stance.
 * --art=DIR: hero art files taken from there first (art not merged yet); a file that is nowhere is stood in for by the class's nearest shape.
 * Default out: %TEMP%/afk-shots/looks-<class>[-view].png. Playwright as in browser.test.js. */
'use strict';
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url');
const argv = process.argv.slice(2), opt = (n, d) => { const a = argv.find((x) => x === '--' + n || x.startsWith('--' + n + '=')); return a ? (a.includes('=') ? a.slice(n.length + 3) : true) : d; };
const pw = require(path.join(process.env.USERPROFILE || '', 'c0nan666/tools/tests/node_modules/playwright'));
const cls = opt('class', 'warden'), view = opt('view', 'front'), close = opt('close', null), light = opt('light', 'forest');
const tiers = String(opt('tiers', '1-12')).split(',').flatMap((s) => { const [a, b] = s.split('-').map(Number); return Array.from({ length: (b || a) - a + 1 }, (_, i) => a + i); });
const mix = Object.fromEntries(String(opt('mix', '')).split(',').filter(Boolean).map((s) => { const [k, v] = s.split(':'); return [k, +v]; })), no = String(opt('no', '')).split(',').filter(Boolean);
const [W, H] = String(opt('size', close ? '420x420' : '300x470')).split('x').map(Number), per = Math.min(+opt('per', 6), tiers.length), art = opt('art', null);
const out = path.resolve(opt('out', path.join(process.env.TEMP || '.', 'afk-shots', 'looks-' + cls + (view === 'front' ? '' : '-' + view) + (close ? '-close' : '') + '.png')));
(async () => {
  const b = await pw.chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--window-position=' + (process.env.DC_TEST_POS || '-1608,228')] });
  const p = await b.newPage({ viewport: { width: 1200, height: 700 } });
  if (opt('notwist', null)) await p.addInitScript(() => { window.__afkNoTwist = true; });   // (--notwist: the arms without twist3d's bones, to compare)
  p.on('console', (m) => { if (/error|warn/.test(m.type()) && !/Failed to load|deprecated|three.min/.test(m.text())) console.log(m.type() + ': ' + m.text().slice(0, 1500)); }); p.on('pageerror', (e) => console.log('pageerror: ' + e.message));
  if (art) await p.route(/\/art\/heroes\/\w+\.js/, (r) => { const f = path.join(art, path.basename(new URL(r.request().url()).pathname)); return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'text/javascript' }) : r.continue(); });
  await p.goto(pathToFileURL(path.join(__dirname, '..', 'index.html')).href);
  await p.waitForFunction(() => window.AFKScene && window.AFKBody && window.DC3D && window.__afk);
  if (opt('pose', null)) await p.evaluate((o) => { window.__afkPose = { idle: o }; }, JSON.parse(opt('pose')));   // (--pose: a stance to try, body3d's pose.idle)
  const res = await p.evaluate(async (q) => {
    const T = THREE, D = AFK_DATA, K = D.CLASSES[q.cls], F = D.FAMILIES[K.fam].bases, cols = q.per, rows = Math.ceil(q.tiers.length / cols), LB = 54, dpr = 1;
    const cv = document.createElement('canvas'), R = DC3D.renderer({ canvas: cv, antialias: true, shadows: true, pixelRatio: dpr, preserveDrawingBuffer: true }); R.setSize(q.W, q.H, false); 
    const sc = new T.Scene(), L = DC3D.lights(sc, 'dungeon'), sun = new T.DirectionalLight(0xffffff, 0.6); sc.background = new T.Color(0.006, 0.006, 0.007);
    // (scene3d.js LIGHT: Bramblewood's, the dungeon's)
    if (q.light !== 'dungeon') { L.hemi.color.setHex(0xd6ead0); L.hemi.groundColor.setHex(0x1e2a16); L.hemi.intensity = 0.72; L.key.color.setHex(0xfff0c8); L.key.intensity = 1.3; L.rim.color.setHex(0xa8d8a0); L.rim.intensity = 0.85; L.torch.intensity = 0.25; }
    else { L.hemi.color.setHex(0xd8dcea); L.hemi.groundColor.setHex(0x2a2018); L.hemi.intensity = 0.58; L.key.color.setHex(0xffd6a0); L.key.intensity = 1.25; L.rim.color.setHex(0x9fb4ff); L.rim.intensity = 0.9; L.torch.intensity = 1.4; }
    L.key.position.copy(new T.Vector3(0.35, 1.0, 0.85).normalize()).multiplyScalar(8); L.torch.position.set(-1.8, 1.6, 1.4); sun.position.set(2.8, 10, 3.2); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.left = sun.shadow.camera.bottom = -1.2; sun.shadow.camera.right = sun.shadow.camera.top = 1.2; sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.02; sc.add(sun);
    const floor = new T.Mesh(new T.CircleGeometry(6, 48).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: new T.Color(0.02, 0.02, 0.022), roughness: 0.95 })); floor.receiveShadow = true; sc.add(floor); sc.fog = new T.Fog(new T.Color(0.008, 0.008, 0.009), 3.2, 5.5);
    const cam = new T.PerspectiveCamera(20, q.W / q.H, 0.05, 30), BODY = AFKBody.create({ T }), sheet = document.createElement('canvas'); sheet.width = cols * q.W; sheet.height = rows * (q.H + LB); const x = sheet.getContext('2d'); x.fillStyle = '#121214'; x.fillRect(0, 0, sheet.width, sheet.height);
    const wear = [];
    for (let i = 0; i < q.tiers.length; i++) {
      const t = q.tiers[i], g = {}, at = (s) => q.mix[s] || t;
      ['chest', 'legs', 'hands', 'feet', 'head'].forEach((s) => { if (!q.no.includes(s)) g[s] = { tier: at(s === 'head' ? 'head' : 'chest'), fam: K.fam, base: F[s] }; });
      if (!q.no.includes('weapon')) g.weapon = { tier: at('weapon'), base: K.weapon }; if (K.offhand && !q.no.includes('offhand')) g.offhand = { tier: at('offhand'), base: K.offhand };
      const spec = { cls: q.cls, people: K.people, gear: g }, look = AFKScene.heroLook(spec), h = DC3D.hero(look, {}), f = { h, ready: false, dead: false, kind: 'hero' };
      sc.add(h.object3D); await h.ready; f.ready = true; h.play('idle'); h.update(0.016); const bo = AFKScene.bodyOpt(spec, look, false); if (q.rest) bo.rest = true;
      BODY.set(f, AFKBody.pick(spec, false), bo); await BODY.ready(f); for (let k = 0; k < 90; k++) { h.update(1 / 60); BODY.update(f, 1 / 60); }
      h.object3D.traverse((m) => { if (m.isMesh) m.castShadow = true; }); h.object3D.rotation.y = { front: 0.42, back: Math.PI + 0.35, side: Math.PI / 2, left: -0.75 }[q.view] || 0;
      const bx = new T.Box3(); h.object3D.updateMatrixWorld(true); h.object3D.traverse((m) => { if (m.isMesh && !m.isSkinnedMesh && /^afkGear:/.test(m.name) && m.visible) bx.expandByObject(m, true); });   // (what is held: a tall staff, a long axe)
      const bh = f.afkBody ? (f.h.e.dcH || 0.86) : h.height, C = { true: [0.72, 0.62], chest: [0.72, 0.5], head: [0.92, 0.32], legs: [0.28, 0.6], gear: [0.55, 0.85] }[q.close];
      const cy = C ? C[0] * bh : bh * 0.52, hh = C ? C[1] * bh : Math.max(bh * 1.26, bx.isEmpty() ? 0 : Math.max((bx.max.y - cy) * 2.12, Math.max(-bx.min.x, bx.max.x) * 2.75 * q.H / q.W)), dist = hh / 2 / Math.tan(10 * Math.PI / 180); sc.fog.near = dist + 0.2; sc.fog.far = dist + 2.4; cam.position.set(0, cy + dist * 0.15, dist); cam.lookAt(0, cy, 0);
      R.render(sc, cam);
      const cx = (i % cols) * q.W, y0 = Math.floor(i / cols) * (q.H + LB); x.drawImage(cv, cx, y0, q.W, q.H);
      const nm = D.TIERS[t - 1], fk = { metal: 'ore', hide: 'lea', cloth: 'fibre' }[K.fam], name = (nm && nm[fk]) || 'Tier ' + t, lv = nm && (nm.lvl || nm.level); x.textAlign = 'center'; x.fillStyle = '#e8d9b8'; x.font = '600 21px Georgia, serif'; x.fillText(name, cx + q.W / 2, y0 + q.H + 23); x.fillStyle = '#8d8778'; x.font = '15px Georgia, serif'; x.fillText('Level ' + lv + ' - tier ' + t, cx + q.W / 2, y0 + q.H + 43);
      const gi = BODY.gearInfo(f); wear.push(t + ': ' + BODY.info(f) + ' ' + (gi ? ['helm', 'hood', 'cape', 'cloak', 'weapon', 'shield', 'offhand', 'bow', 'quiver', 'book', 'censer'].map((k) => gi[k]).filter(Boolean).join(' ') : ''));
      BODY.detach(f); sc.remove(h.object3D); try { h.dispose(); } catch (e) { /* ignore */ }
    }
    return { png: sheet.toDataURL('image/png'), wear, programs: R.info.programs.length };
  }, { cls, view, close: close && String(close), light, tiers, mix, no, W, H, per, rest: !!opt('rest', false) });
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, Buffer.from(res.png.split(',')[1], 'base64'));
  console.log(res.wear.join('\n') + '\nshader programs ' + res.programs + '\n' + out); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
