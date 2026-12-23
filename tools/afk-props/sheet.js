#!/usr/bin/env node
/* The house props in the game's own light (its renderer, its lights, the overhead shadow light), on the page's real scripts.
 *   node sheet.js outdir name,name|all [--light=human|dungeon] [--pics=workdir/p with <name>.png picked in params.json]   one sheet a piece: the picture, front,
 *                                                                                            three-quarter, back and side, a hero of 1.75 m in the front view
 *   node sheet.js outdir --line=name,name,...      a line-up with the hero in the middle
 *   node sheet.js outdir name --yaws               eight views round it (to find its front) */
'use strict';
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url');
const { chromium } = require(path.join(process.env.USERPROFILE, 'c0nan666/tools/tests/node_modules/playwright'));
const argv = process.argv.slice(2), opt = n => { const a = argv.find(x => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : null; };
const pos = argv.filter(a => !a.startsWith('--')), OUT = pos[0], LIGHT = opt('light') || 'human'; fs.mkdirSync(OUT, { recursive: true });
const AFK = path.join(__dirname, '..', '..', 'afk');
const PAGE = '<!doctype html><body style="margin:0;background:#222">' + ['vendor/three.min.js', 'm3d.js', 'src/data.js', 'src/hands3d.js', 'src/twist3d.js', 'src/body3d.js', 'src/scene3d.js', 'src/props3d.js'].map(s => `<script src="${s}"></script>`).join('') + '</body>';
(async () => {
  const b = await chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--window-position=-1608,228', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 800 } }); p.on('pageerror', e => console.log('pageerror', e.message)); p.on('console', m => { if (m.type() === 'error') console.log(m.text()); });
  // (a page of our own at the game's address, so its scripts and art load from file:// as in the game; nothing is written to the repository)
  const U = pathToFileURL(path.join(AFK, 'index.html')).href;
  await p.route(U, r => r.fulfill({ contentType: 'text/html', body: PAGE })); await p.goto(U); await p.waitForFunction(() => window.AFKProps && window.DC3D && window.AFKBody);
  await p.evaluate(async (LIGHT) => {
    const T = THREE, D3 = DC3D, cv = document.createElement('canvas'); const R = D3.renderer({ canvas: cv, antialias: true, shadows: true, pixelRatio: 1, preserveDrawingBuffer: true }); R.shadowMap.type = T.PCFSoftShadowMap;
    const sc = new T.Scene(); sc.background = new T.Color(0x3a342d); const L = D3.lights(sc, 'dungeon'), tg = new T.Object3D(); sc.add(tg); L.key.target = tg;
    const B = { human: { hemi: [0xdcdcea, 0x24202a, 0.66], key: [0xffe8c8, 1.25], rim: [0xa0b0e8, 0.85], torch: 0.8 }, dungeon: { hemi: [0xd8dcea, 0x2a2018, 0.58], key: [0xffd6a0, 1.25], rim: [0x9fb4ff, 0.9], torch: 1.4 } }[LIGHT];
    L.hemi.color.setHex(B.hemi[0]); L.hemi.groundColor.setHex(B.hemi[1]); L.hemi.intensity = B.hemi[2]; L.key.color.setHex(B.key[0]); L.key.intensity = B.key[1]; L.rim.color.setHex(B.rim[0]); L.rim.intensity = B.rim[1]; L.torch.intensity = B.torch;
    const sun = new T.DirectionalLight(0xffffff, 0.6); sun.target = tg; sun.castShadow = true; sc.add(sun); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3; sun.position.set(0.28, 1, 0.32).normalize().multiplyScalar(10); const q = sun.shadow.camera; q.left = q.bottom = -6; q.right = q.top = 6; q.near = 0.5; q.far = 24;
    L.key.position.set(0.35, 1, 0.85).normalize().multiplyScalar(8); L.torch.position.set(-1.8, 1.6, 1.4);
    const fl = new T.Mesh(new T.PlaneGeometry(30, 30), new T.MeshStandardMaterial({ color: new T.Color().setRGB(0.10, 0.075, 0.055), roughness: 0.95 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; sc.add(fl);
    const U = 0.86 / 1.75, G = new T.Group(); G.scale.setScalar(U); sc.add(G); const cam = new T.PerspectiveCamera(30, 1, 0.02, 60);
    // the hero, as the portraits stand him up
    const o = { cls: 'warden', people: 'human', gear: {} }, look = AFKScene.heroLook ? AFKScene.heroLook(o) : { cls: 'Fighter', race: 'human' }, h = D3.hero(look, {}); let fig = null;
    if (h) { sc.add(h.object3D); await h.ready; fig = { kind: 'hero', h, ready: true, dead: false }; h.play('idle'); h.update(0.016); const BD = AFKBody.create({ T, onChange() { } }); BD.set(fig, AFKBody.WORK.human, { set: null, tiers: {} }); await BD.ready(fig); for (let i = 0; i < 30; i++) { h.update(1 / 60); BD.update(fig, 1 / 60); } h.object3D.traverse(m => { if (m.isMesh) m.castShadow = true; }); h.object3D.visible = false; }
    window.SH = { G, U, fl, h, sc,
      async put(list) { G.clear(); for (const [n, x, z, yaw] of list) { const m = await AFKProps.load(n); if (!m) { console.error('no piece ' + n); continue; } m.position.set(x || 0, 0, z || 0); m.rotation.y = yaw || 0; G.add(m); } },
      hero(x, z, yaw) { if (!h) return; h.object3D.visible = x !== null; if (x !== null) { h.object3D.position.set(x * U, 0, z * U); h.object3D.rotation.y = yaw || 0; } },
      shot(W, H, c, size, yaw, pitch) {   // c: the point looked at, metres; size: [w, h] metres to fit
        R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); const f = Math.tan(cam.fov * Math.PI / 360), D = Math.max(size[1] / 2 / f, size[0] / 2 / f / cam.aspect) * 1.12 * U + 0.35 * U;
        cam.position.set(c[0] * U + Math.sin(yaw) * Math.cos(pitch) * D, c[1] * U + Math.sin(pitch) * D, c[2] * U + Math.cos(yaw) * Math.cos(pitch) * D); cam.lookAt(c[0] * U, c[1] * U, c[2] * U); R.render(sc, cam); return cv.toDataURL('image/jpeg', 0.92); } };
  }, LIGHT);
  const join = async (imgs, W, H, file, labels) => {   // pictures side by side
    const s = await p.evaluate(async ([imgs, W, H, labels]) => { const c = document.createElement('canvas'); let x = 0; const I = []; for (const s of imgs) { const i = new Image(); i.src = s; await i.decode(); I.push(i); } const ws = I.map(i => Math.round(i.width * H / i.height)); c.width = ws.reduce((a, b) => a + b, 0); c.height = H; const g = c.getContext('2d'); I.forEach((i, k) => { g.drawImage(i, x, 0, ws[k], H); g.fillStyle = '#ffd070'; g.font = '18px sans-serif'; g.fillText(labels[k] || '', x + 8, 22); x += ws[k]; }); return c.toDataURL('image/jpeg', 0.9); }, [imgs, W, H, labels]);
    fs.writeFileSync(path.join(OUT, file), Buffer.from(s.split(',')[1], 'base64')); console.log(path.join(OUT, file));
  };
  const par = JSON.parse(fs.readFileSync(path.join(__dirname, 'params.json'), 'utf8'));
  if (opt('line')) {
    const names = opt('line').split(','), s = await p.evaluate(async ([names, U]) => { let x = 0; const L = [], gap = 0.25; const half = Math.ceil(names.length / 2); names.forEach((n, i) => { if (i === half) { L.hero = x + 0.4; x += 0.8 + gap; } const f = AFKProps.info(n); L.push([n, x + f.w / 2, f.wall ? -0.4 : 0, 0]); x += f.w + gap; }); L.forEach(l => { l[1] -= x / 2; }); await SH.put(L); SH.hero(L.hero - x / 2, 0.1, 0); return SH.shot(2000, Math.round(2000 * 2.7 / x), [0, 1.1, 0], [x, 2.5], 0, 0.08); }, [names]);
    fs.writeFileSync(path.join(OUT, (opt('as') || 'lineup') + '.jpg'), Buffer.from(s.split(',')[1], 'base64')); console.log('line-up');
  } else {
    const all = await p.evaluate(() => AFKProps.names());
    for (const n of pos[1] === 'all' ? all : pos[1].split(',')) {
      const v = await p.evaluate(async ([n, yaws]) => {
        await SH.put([[n, 0, 0, 0]]); SH.hero(null); const f = AFKProps.info(n), zc = f.wall ? f.d / 2 : 0, r = Math.hypot(f.w, f.d), c = [0, f.h / 2, zc], sz = [r, f.h], W = 480, H = 520;
        if (yaws) return [...Array(8).keys()].map(i => SH.shot(240, 260, c, sz, i * Math.PI / 4, 0.2));
        const out = []; SH.hero(-(f.w / 2 + 0.45), zc, 0.2); out.push(SH.shot(560, H, [-0.4, Math.max(0.95, f.h / 2), zc], [f.w + 1.3, Math.max(1.9, f.h)], 0, 0.08)); SH.hero(null);
        out.push(SH.shot(W, H, c, sz, 0.62, 0.22), SH.shot(W, H, c, sz, -0.62, 0.22), SH.shot(W, H, c, sz, Math.PI - 0.5, 0.25)); return out;
      }, [n, argv.includes('--yaws')]);
      if (argv.includes('--yaws')) { await join(v, 0, 260, n + '_yaws.jpg', v.map((_, i) => String(i * 45))); continue; }
      const pic = opt('pics') && par[n] && par[n].pick ? path.join(opt('pics'), n + '_' + par[n].pick + '.png') : null, L = ['front, a man of 1.75 m', 'from the right', 'from the left', 'back'];
      if (pic && fs.existsSync(pic)) { v.unshift('data:image/png;base64,' + fs.readFileSync(pic).toString('base64')); L.unshift('picture'); }
      await join(v, 0, 420, n + '.jpg', L);
    }
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
