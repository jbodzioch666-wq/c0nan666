// The icons of the fine pieces, photographed from what the hall shows: node 6_icons.js [--only a,b] [--sheet=DIR] -> <DIR or the temp folder>/<id>.png, cut out (no background); then python 6_icons.py lays them on the dark ground
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), H = require('../afk-motion/harness.js');
const arg = (n) => { const a = process.argv.find((x) => x.startsWith('--' + n + '=')); return a && a.slice(n.length + 3); }, out = arg('sheet') || path.join(os.tmpdir(), 'afk-hall-icons'), Q = JSON.parse(fs.readFileSync(path.join(__dirname, 'picks.json'), 'utf8')).fine;
(async () => {
  const { browser, page, errors } = await H.open({ w: 900, h: 700 }); fs.mkdirSync(out, { recursive: true });
  try {
    for (const id of (arg('only') || Object.keys(Q).join()).split(',')) {
      const url = await page.evaluate(async ([id, look]) => {
        const T = THREE, N = 768, R = window.__icR || (window.__icR = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })), S = new T.Scene(); R.setSize(N, N); R.setClearColor(0, 0); R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
        // (a plain studio to mirror: a dark room with two bright panes and a warm floor)
        const E = new T.Scene(), pane = (w, h, x, y, z, c) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(...c), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); E.add(m); }; E.background = new T.Color(0.16, 0.15, 0.14); pane(5, 6, -5, 4, 4, [6, 5.6, 5]); pane(2.5, 6, 6, 1, 2, [3, 2.6, 2.1]); pane(9, 9, 0, -5, 0, [0.3, 0.2, 0.12]);
        const env = new T.PMREMGenerator(R).fromScene(E, 0.03).texture, m = await AFKShow.fine(T, id, env); if (!m) return null;
        const b = new T.Box3().setFromObject(m), c = b.getCenter(new T.Vector3()), g = new T.Group(); m.position.sub(c); g.rotation.y = look; g.add(m); S.add(g);
        const k = new T.DirectionalLight(0xfff0dd, 3.1); k.position.set(-2, 2.6, 3.2); const f = new T.DirectionalLight(0xffb070, 1.5); f.position.set(3, 1, -1.5); S.add(k, f, new T.HemisphereLight(0xcfd6e6, 0x2c2018, 0.9));
        const q = new T.Box3().setFromObject(g), s = q.getSize(new T.Vector3()), h = Math.max(s.x, s.y) / 2 * 1.02, cam = new T.PerspectiveCamera(14, 1, 0.1, 20); cam.position.set(0, h * 0.4, h / Math.tan(7 * Math.PI / 180) + s.z / 2); cam.lookAt(0, 0, 0);
        R.render(S, cam); await new Promise((r) => setTimeout(r, 60)); R.render(S, cam); return R.domElement.toDataURL('image/png');
      }, [id, Q[id].icon || 0]);
      if (!url) throw new Error('no piece ' + id); fs.writeFileSync(path.join(out, id + '.png'), Buffer.from(url.split(',')[1], 'base64'));
    }
    console.log(out, errors);
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
