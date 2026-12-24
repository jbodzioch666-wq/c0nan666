#!/usr/bin/env node
/* Moments of a clip, close up: one row a body and camera, one column a time (one time: one column a camera), the clock stopped and the clip stepped by hand in the game's own scene.
 *   node moments.js out.jpg reaver1,reaver3 [--clip=attack|death|cast|walk|hurt|idle] [--times=0.2,0.3,0.4] [--views=game,left:0.4:10:sh1:0.5,...] [--size=420x420] [--art=DIR] [--src=DIR] [--seed=1] [--bare: the scenery hidden] [--show=stretch|sh1: the skin coloured by it] [--pick=x,y,r: the points near that place of the picture, nearest first: distance, number, x y z as bound]
 * A view: name:yaw:pitch:joint:height - yaw (radians) from the way the figure looks (w1.2: from the world's +z, as the game's camera stands), pitch (degrees, down), the joint it looks at (a DC3D joint of the
 * body file, or `mid`: the middle of what is drawn), the picture's height in body heights. Named ones are in VIEWS. --art, --src: files taken from there first (before and after side by side). --seed: a fall is the same every time. */
'use strict';
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url'), sleep = ms => new Promise(r => setTimeout(r, ms));
const { chromium } = require(path.join(process.env.USERPROFILE, 'c0nan666/tools/tests/node_modules/playwright'));
const argv = process.argv.slice(2), opt = (n, d) => { const a = argv.find(x => x === '--' + n || x.startsWith('--' + n + '=')); return a ? (a.includes('=') ? a.slice(n.length + 3) : true) : d; }, [OUT, KEYS] = argv.filter(a => !a.startsWith('--'));
const VIEWS = { game: 'game:w0.1:11:mid:1.15', armpit: 'armpit:0.55:4:sh1:0.42', armpitlow: 'armpitlow:0.9:-15:sh1:0.42', armpitR: 'armpitR:-0.55:4:sh-1:0.42', back: 'back:2.7:8:torsoIn:0.7', deadlow: 'deadlow:w0.1:3:mid:1.0', feet: 'feet:w1.57:8:mid:0.8', feet2: 'feet2:w-1.57:8:mid:0.8', dead2: 'dead2:w3.2:14:mid:1.15', over: 'over:w0.1:60:mid:1.15' };
const AFK = path.join(__dirname, '..', '..', '..', 'afk'), clip = opt('clip', 'attack'), times = String(opt('times', '0.2,0.3,0.4,0.5')).split(',').map(Number), [W, H] = String(opt('size', '420x420')).split('x').map(Number);
const views = String(opt('views', 'armpit')).split(',').map(v => (VIEWS[v] || v).split(':')).map(v => ({ name: v[0], world: v[1][0] === 'w', yaw: +v[1].replace('w', ''), pitch: +v[2] * Math.PI / 180, at: v[3], hh: +v[4] }));
(async () => {
  const b = await chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--mute-audio', '--window-position=-1608,228', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  const p = await b.newPage({ viewport: { width: 900, height: 700 } }); p.on('pageerror', e => console.log('pageerror', e.message)); p.on('console', m => { if (/AFK|Shader/.test(m.text())) console.log(m.text().slice(0, 1500)); });
  for (const [o, re] of [['art', /\/art\/heroes\/\w+\.js/], ['src', /\/src\/\w+\.js/]]) if (opt(o)) await p.route(re, r => { const f = path.join(opt(o), path.basename(new URL(r.request().url()).pathname)); return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'text/javascript' }) : r.continue(); });
  await p.goto(pathToFileURL(path.join(AFK, 'index.html')).href); await p.waitForFunction(() => window.__afk && __afk.scene && __afk.ui);
  const rows = [];
  for (const key of KEYS.split(',')) {
    const cls = key.replace(/\d+$/, ''), tier = { 1: 2, 3: 8, 4: 11 }[key.slice(-1)] || 5;
    await p.evaluate(([cls, tier]) => { __afk.timeScale = 1; __afk.scene.camHold = null; __afk.newGame({ name: 'Probe', cls }); AFK.guideHide(__afk.state, true); __afk.setLevel(Math.max(12, tier * 8)); __afk.grantGear(tier, 2); __afk.ui.refresh(); AFK.setTask(__afk.state, { type: 'fight', zone: 'bramblewood' }); }, [cls, tier]);
    await p.waitForFunction(k => { const i = __afk.scene.info(), g = i.heroGear, s = AFKBody.BODIES[__afk.state.cls].set; return i.sceneryReady && i.hero && i.hero.ready && !i.heroPending && i.heroBody === k && g && (!s.helm || g.helm) && (!s.weapon || g.weapon) && (!s.book || g.book); }, key, { timeout: 60000 }); await sleep(900);
    rows.push(...await p.evaluate(async q => {
      const s = __afk.scene, T = THREE, f = s.heroFig, h = f.h, O = h.object3D, d = h.e.dcH, cam = new T.PerspectiveCamera(20, q.W / q.H, 0.01, 60), R = s.renderer, rows = q.views.map(() => []);
      __afk.timeScale = 0; for (const n of ['foeFig']) if (s[n] && s[n].h) s[n].h.object3D.visible = false; const old = new T.Vector2(); R.getSize(old); const pr = R.getPixelRatio();
      let r = q.seed * 7919 + 1; const rnd = Math.random; Math.random = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
      h.play('idle'); for (let i = 0; i < 30; i++) s.frame(0.02);
      if (q.bare) s.scene.children.forEach(c => { if (c.isLight || c === O || c.isCamera) return; let own = false; c.traverse(m => { if (m === O || m.isLight) own = true; }); if (!own) c.visible = false; });
      h.play(q.clip, q.clip === 'death' ? { dmg: 5, maxHp: 10 } : {}); let u = 0;
      for (const t of q.times) {
        while (u < t - 1e-6) { s.frame(0.02); u += 0.02; }
        O.updateMatrixWorld(true); const mesh = f.afkBody.mesh, bx = new T.Box3(), v = new T.Vector3(); mesh.skeleton.update(); for (let i = 0; i < mesh.geometry.attributes.position.count; i += 7) { mesh.getVertexPosition(i, v); bx.expandByPoint(mesh.localToWorld(v)); }
        if (q.show) {   // (--show=stretch: blue as bound, green 1.5, yellow 2.5, red 4 times and more; --show=sh1: that bone's share, with its half-way bone's)
          const g = mesh.geometry, n = g.attributes.position.count, c = new Float32Array(n * 3), ix = g.index.array, a = new T.Vector3(), e = new T.Vector3(), P = new Float32Array(n * 3), B = g.attributes.position, val = new Float32Array(n), K = new T.Color();
          if (q.show === 'stretch') { for (let i = 0; i < n; i++) { mesh.getVertexPosition(i, a); P.set([a.x, a.y, a.z], i * 3); } const ln = (A, i, j) => Math.hypot(A[i * 3] - A[j * 3], A[i * 3 + 1] - A[j * 3 + 1], A[i * 3 + 2] - A[j * 3 + 2]); for (let t = 0; t < ix.length; t += 3) for (let k = 0; k < 3; k++) { const i = ix[t + k], j = ix[t + (k + 1) % 3], l = ln(B.array, i, j); if (l > 1e-4) { const x = ln(P, i, j) / l; val[i] = Math.max(val[i], x); val[j] = Math.max(val[j], x); } } for (let i = 0; i < n; i++) val[i] = Math.min(1, Math.max(0, Math.log(val[i]) / Math.log(4))); }
          else { const J = g.attributes.skinIndex, Wt = g.attributes.skinWeight, on = mesh.skeleton.bones.map(z => z.name.startsWith('afkBody:' + q.show) ? (z.name.includes('mid') ? 0.5 : 1) : 0); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) val[i] += Wt.getComponent(i, k) * on[J.getComponent(i, k)]; }
          for (let i = 0; i < n; i++) { K.setHSL(0.66 * (1 - val[i]), 1, 0.45); c.set([K.r, K.g, K.b], i * 3); } g.setAttribute('color', new T.BufferAttribute(c, 3)); mesh.material = q.mat = q.mat || new T.MeshLambertMaterial({ vertexColors: true, side: 2, wireframe: q.wire });
        }
        R.setPixelRatio(1); R.setSize(q.W, q.H, false);
        q.views.forEach((V, j) => {
          const at = V.at === 'mid' ? bx.getCenter(new T.Vector3()) : mesh.skeleton.bones.find(z => z.name === 'afkBody:' + V.at).getWorldPosition(new T.Vector3()), yaw = V.yaw + (V.world ? 0 : O.rotation.y), D = V.hh * d / 2 / Math.tan(10 * Math.PI / 180);
          cam.position.set(at.x + Math.sin(yaw) * Math.cos(V.pitch) * D, at.y + Math.sin(V.pitch) * D, at.z + Math.cos(yaw) * Math.cos(V.pitch) * D); if (cam.position.y < 0.03) cam.position.y = 0.03; cam.lookAt(at); cam.updateMatrixWorld(true);
          R.setRenderTarget(null); R.render(s.scene, cam); rows[j].push(R.domElement.toDataURL('image/png'));
          if (q.pick) { const px = q.pick, N = mesh.geometry.attributes.position.count, bp = mesh.geometry.attributes.position, sk = (d => d / (f.h.e.dcH / 1.75))(1), out = []; for (let i = 0; i < N; i++) { mesh.getVertexPosition(i, v); mesh.localToWorld(v); const dist = v.distanceTo(cam.position); v.project(cam); const X = (v.x + 1) / 2 * q.W, Y = (1 - v.y) / 2 * q.H; if (Math.hypot(X - px[0], Y - px[1]) < px[2]) out.push([dist, i, bp.getX(i) * sk, bp.getY(i) * sk, bp.getZ(i) * sk]); } out.sort((a, b) => a[0] - b[0]); console.log('AFK pick ' + q.key + ' ' + V.name + ' t' + t + ' ' + out.slice(0, 14).map(o => o.map(x => +x.toFixed(3)).join(' ')).join(' | ')); }
        });
        R.setPixelRatio(pr); R.setSize(old.x, old.y, false);
      }
      Math.random = rnd; return rows.map((im, j) => ({ name: q.key + ' ' + q.views[j].name, im }));
    }, { key, views, times, W, H, clip, seed: +opt('seed', 1), bare: !!opt('bare'), show: opt('show', null), pick: opt('pick') ? String(opt('pick')).split(',').map(Number) : null, wire: !!opt('wire') }));
  }
  if (times.length === 1) { const all = rows.splice(0), n = views.length; for (let i = 0; i < all.length; i += n) rows.push({ names: all.slice(i, i + n).map(r => r.name), im: all.slice(i, i + n).map(r => r.im[0]) }); }   // (one time: the views side by side)
  const s = await p.evaluate(async ([rows, times, W, H]) => { const c = document.createElement('canvas'), LB = 20; c.width = W * rows[0].im.length; c.height = (H + LB) * rows.length; const g = c.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, c.width, c.height); g.font = '14px sans-serif'; g.fillStyle = '#ddd';
    for (let r = 0; r < rows.length; r++) for (let k = 0; k < rows[r].im.length; k++) { const i = new Image(); i.src = rows[r].im[k]; await i.decode(); g.drawImage(i, k * W, r * (H + LB) + LB); g.fillText(rows[r].names ? rows[r].names[k] : rows[r].name + '  t ' + times[k], k * W + 6, r * (H + LB) + 15); } return c.toDataURL('image/jpeg', 0.92); }, [rows, times, W, H]);
  fs.writeFileSync(OUT, Buffer.from(s.split(',')[1], 'base64')); console.log(OUT); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
