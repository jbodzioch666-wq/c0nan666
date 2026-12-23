#!/usr/bin/env node
/* The realm's pieces in the game's renderer beside the pictures they were made from: node sheet.js out.png picsdir name=picture ... [--cell=300]
 * (a row a piece: the picture, from the front, three-quarter, the left side, the back) */
'use strict';
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url');
const { chromium } = require(path.join(process.env.USERPROFILE, 'c0nan666/tools/tests/node_modules/playwright'));
const pos = process.argv.slice(2).filter(a => !a.startsWith('--')), cell = +((process.argv.find(a => a.startsWith('--cell=')) || '=300').split('=')[1]), AFK = path.join(__dirname, '..', '..', 'afk');
(async () => {
  const b = await chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--window-position=-1608,228', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'] });
  const p = await b.newPage({ viewport: { width: 900, height: 600 } }), U = pathToFileURL(path.join(AFK, 'index.html')).href; p.on('pageerror', e => console.log(e.message));
  const own = fs.existsSync(path.join(AFK, 'src/props3d.js'));
  await p.route(U, r => r.fulfill({ contentType: 'text/html', body: '<body>' + ['vendor/three.min.js', 'm3d.js'].concat(own ? ['src/props3d.js'] : []).map(s => `<script src="${s}"></script>`).join('') }));
  await p.goto(U); if (!own) await p.addScriptTag({ path: process.env.PROPS3D }); await p.waitForFunction(() => window.AFKProps && window.DC3D);
  const L = pos.slice(2).map(a => { const [n, f] = a.split('='); return { n, u: f ? 'data:image/png;base64,' + fs.readFileSync(path.join(pos[1], f + '.png')).toString('base64') : null }; });
  const u = await p.evaluate(async ([L, c]) => {
    const T = THREE, R = DC3D.renderer({ canvas: document.createElement('canvas'), antialias: true, shadows: true, preserveDrawingBuffer: true, pixelRatio: 1 }); R.setSize(c, c, false);
    const cv = document.createElement('canvas'); cv.width = c * 5; cv.height = c * L.length; const x = cv.getContext('2d'), cam = new T.PerspectiveCamera(26, 1, 0.01, 60); x.font = '13px sans-serif';
    for (let j = 0; j < L.length; j++) {
      if (L[j].u) { const im = new Image(); im.src = L[j].u; await im.decode(); x.drawImage(im, 0, j * c, c, c); }
      const o = await AFKProps.load('rl_' + L[j].n); if (!o) { x.fillStyle = '#f00'; x.fillText(L[j].n + ' missing', c + 4, j * c + 20); continue; }
      const s = new T.Scene(); s.background = new T.Color(0x4a4640); s.add(new T.HemisphereLight(0xe0e4ee, 0x3a3228, 0.7)); const d = new T.DirectionalLight(0xffeed8, 1.5); d.position.set(-1.5, 2.6, 2.4); s.add(d); const e = new T.DirectionalLight(0xa8b8e0, 0.7); e.position.set(2, 2, -2); s.add(e);
      s.add(o); const bb = new T.Box3().setFromObject(o), z = bb.getSize(new T.Vector3()), m = bb.getCenter(new T.Vector3()), q = Math.hypot(z.x, z.y, z.z) * 2.15;
      [0, 0.65, Math.PI / 2, Math.PI].forEach((a, i) => { cam.position.set(m.x + Math.sin(a) * q, m.y + q * 0.16, m.z + Math.cos(a) * q); cam.lookAt(m); R.render(s, cam); x.drawImage(R.domElement, (i + 1) * c, j * c); });
      let n = 0; o.traverse(k => { if (k.isMesh) n += k.geometry.index.count / 3; }); x.fillStyle = '#fff'; x.fillText('rl_' + L[j].n + '  ' + z.toArray().map(v => v.toFixed(2)).join(' x ') + ' m  ' + n + ' tris', c + 5, j * c + c - 8);
    }
    return cv.toDataURL('image/png');
  }, [L, cell]);
  fs.writeFileSync(pos[0], Buffer.from(u.split(',')[1], 'base64')); await b.close();
})();
