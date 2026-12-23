#!/usr/bin/env node
/* Packed gear pieces beside their pictures, in the fight's light (no reflections) and in the portraits' studio.
 *   node sheet.js out.jpg name[=picture.png] ...  [--maps] also the colour, mask, metal and normal maps  [--studio] the portraits' light  [--art=dir] another folder of packed files */
'use strict';
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url');
const { chromium } = require(path.join(process.env.USERPROFILE, 'c0nan666/tools/tests/node_modules/playwright'));
const argv = process.argv.slice(2), opt = n => { const a = argv.find(x => x.startsWith('--' + n + '=')); return a && a.slice(n.length + 3); }, pos = argv.filter(a => !a.startsWith('--'));
const AFK = path.join(__dirname, '..', '..', '..', 'afk'), ART = opt('art') || path.join(AFK, 'art', 'heroes');
(async () => {
  const b = await chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--window-position=-1608,228', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'] });
  const p = await b.newPage({ viewport: { width: 900, height: 600 } }); p.on('pageerror', e => console.log('pageerror', e.message));
  const U = pathToFileURL(path.join(AFK, 'index.html')).href;
  await p.route(U, r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body><script src="vendor/three.min.js"></script><script src="m3d.js"></script></body>' }));
  await p.goto(U); await p.waitForFunction(() => window.DC3D);
  const items = pos.slice(1).map(s => { const [n, f] = s.split('='); return { n, js: fs.readFileSync(path.join(ART, n + '.js'), 'utf8'), pic: f ? 'data:image/png;base64,' + fs.readFileSync(f).toString('base64') : null }; });
  for (const it of items) await p.addScriptTag({ content: it.js });
  const s = await p.evaluate(async ([L, maps, studio]) => {
    const T = THREE, D3 = DC3D, cv = document.createElement('canvas'), R = D3.renderer({ canvas: cv, antialias: true, pixelRatio: 1, preserveDrawingBuffer: true }), sc = new T.Scene(); sc.background = new T.Color(studio ? 0x6a675f : 0x3a342d);
    if (studio) {
      sc.add(new T.HemisphereLight(0xdfe4ee, 0x2a2219, 0.75)); [[0xffe6c8, 2.1, -1.4, 2.2, 2], [0xc8d4ff, 0.55, 1.8, 0.8, 1.2], [0xb0c4ff, 1.3, 1.2, 1.8, -2.2]].forEach(l => { const d = new T.DirectionalLight(l[0], l[1]); d.position.set(l[2], l[3], l[4]); sc.add(d); });
      const room = new T.Scene(), g = new T.SphereGeometry(5, 32, 16), c = [], pa = g.attributes.position; for (let i = 0; i < pa.count; i++) { const k = new T.Color().setRGB(0.18, 0.15, 0.12).lerp(new T.Color(0.95, 0.95, 1), Math.max(0, Math.min(1, pa.getY(i) / 5 * 0.6 + 0.45))).multiplyScalar(1 + Math.max(0, -pa.getX(i) / 5) * 0.6); c.push(k.r, k.g, k.b); }
      g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); room.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide }))); sc.environment = new T.PMREMGenerator(R).fromScene(room, 0.04).texture;
    } else { const l = D3.lights(sc, 'dungeon'); l.hemi.color.setHex(0xdcdcea); l.hemi.groundColor.setHex(0x24202a); l.hemi.intensity = 0.66; l.key.color.setHex(0xffe8c8); l.key.intensity = 1.25; l.rim.color.setHex(0xa0b0e8); l.rim.intensity = 0.85; l.torch.intensity = 0.8; l.key.position.set(0.35, 1, 0.85).normalize().multiplyScalar(8); l.torch.position.set(-1.8, 1.6, 1.4); const sun = new T.DirectionalLight(0xffffff, 0.6); sun.position.set(0.28, 1, 0.32).multiplyScalar(10); sc.add(sun); }
    const cam = new T.PerspectiveCamera(24, 1, 0.02, 60), im = async u => { const i = new Image(); i.src = u; await i.decode(); return i; };
    const by = (s, A) => { const q = atob(s), u = new Uint8Array(q.length); for (let i = 0; i < q.length; i++) u[i] = q.charCodeAt(i); return new A(u.buffer); };
    const H = 420, rows = [];
    for (const it of L) {
      const d = AFKArt['gear_' + it.n], P = by(d.p, Uint16Array), B = d.box, V = new Float32Array(P.length); for (let i = 0; i < P.length; i++) V[i] = B[i % 3] + (B[i % 3 + 3] - B[i % 3]) * P[i] / 65535;
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(V, 3)); g.setAttribute('normal', new T.BufferAttribute(by(d.n, Int8Array), 3, true)); g.setAttribute('uv', new T.BufferAttribute(by(d.uv, Uint16Array), 2, true)); g.setIndex(new T.BufferAttribute(by(d.i, d.i32 ? Uint32Array : Uint16Array), 1));
      const I = {}; for (const k in d.tex) if (typeof d.tex[k] === 'string') I[k] = await im(d.tex[k]); const tx = (k, srgb) => { if (!I[k]) return null; const t = new T.Texture(I[k]); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; }, mr = tx('mr');
      const cape = /cape/.test(it.n), m = new T.Mesh(g, new T.MeshStandardMaterial({ map: tx('col', 1), normalMap: tx('nrm'), roughnessMap: mr, metalnessMap: mr, metalness: 0.62, roughness: 0.85, side: cape ? T.DoubleSide : T.FrontSide })); m.material.normalScale.set(cape ? 1 : 0.8, cape ? 1 : 0.8);
      sc.add(m); const c = [0, 1, 2].map(i => (B[i] + B[i + 3]) / 2), h = B[4] - B[1], w = Math.max(B[3] - B[0], B[5] - B[2]), O = [];
      const shot = (yaw, pitch, z, cy) => { const asp = Math.max(0.42, Math.min(1.1, w / h * 1.25)); R.setSize(Math.round(H * asp), H, false); cam.aspect = asp; cam.updateProjectionMatrix(); const D = Math.max(h, w / asp) / 2 / Math.tan(12 * Math.PI / 180) * 1.12 / (z || 1) + w / 2, y = cy == null ? c[1] : cy; cam.position.set(c[0] + Math.sin(yaw) * Math.cos(pitch) * D, y + Math.sin(pitch) * D, c[2] + Math.cos(yaw) * Math.cos(pitch) * D); cam.lookAt(c[0], y, c[2]); R.render(sc, cam); const k = document.createElement('canvas'); k.width = cv.width; k.height = cv.height; k.getContext('2d').drawImage(cv, 0, 0); O.push(k); };
      if (it.pic) O.push(await im(it.pic));
      const pi = Math.PI; if (cape) { shot(pi, 0.05); shot(pi - 0.7, 0.1); shot(pi, 0, 3, B[1] + h * 0.16); shot(0, 0.05); } else if (h > 0.7 && w < 0.4) { shot(0, 0.05); shot(0.8, 0.05); shot(pi / 2, 0); shot(0.5, 0.15, 3.6, 0.03); shot(0.3, 0.1, 3.6, B[1] + h * 0.6); } else { shot(0, 0.05); shot(0.65, 0.18); shot(-pi / 2, 0.05); shot(pi - 0.5, 0.2); }
      if (maps) for (const k of ['col', 'mask', 'mr', 'nrm', 'glow']) if (I[k]) O.push(I[k]);
      sc.remove(m); rows.push([it.n + '  ' + g.index.count / 3 + ' tris', O]);
    }
    const W = rows.map(r => r[1].reduce((a, k) => a + Math.round(k.width * H / k.height) + 4, 0)), C = document.createElement('canvas'); C.width = Math.max(...W); C.height = rows.length * (H + 4); const x = C.getContext('2d'); x.fillStyle = '#222'; x.fillRect(0, 0, C.width, C.height);
    rows.forEach((r, j) => { let q = 0; for (const k of r[1]) { const w = Math.round(k.width * H / k.height); x.drawImage(k, q, j * (H + 4), w, H); q += w + 4; } x.fillStyle = '#ffd070'; x.font = '18px sans-serif'; x.fillText(r[0], 8, j * (H + 4) + 22); }); return C.toDataURL('image/jpeg', 0.92);
  }, [items.map(i => ({ n: i.n, pic: i.pic })), argv.includes('--maps'), argv.includes('--studio')]);
  fs.mkdirSync(path.dirname(path.resolve(pos[0])), { recursive: true }); fs.writeFileSync(pos[0], Buffer.from(s.split(',')[1], 'base64')); console.log(pos[0]); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
