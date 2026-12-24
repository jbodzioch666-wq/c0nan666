// node tools/afk-house/far.js <dir>   pictures of whole trees for the land beyond the yards (house_far.js, put together by far.py): the
// woodcutter's species (trees3d.js), several of one kind put together to a full crown, in the light of the house's evening
const path = require('path'), fs = require('fs'), pw = require(process.env.USERPROFILE + '/c0nan666/tools/tests/node_modules/playwright'), out = process.argv[2];
// name: [tier, crown: [half width, foot, top (the whole is 1 high)], n boughs, their size, shape (0 round, 1 a cone, 2 a clipped row), tint, trunk's thickness]
const L = {
  oak: [7, [0.52, 0.24, 1], 150, 0.082, 0, [1.7, 1.35, 0.5], 1.1],
  ash: [2, [0.36, 0.22, 1], 130, 0.066, 0, [0.72, 0.8, 0.6], 0.8],
  birch: [1, [0.25, 0.2, 1], 95, 0.066, 0, [0.8, 0.8, 0.6], 0.6],
  yew: [3, [0.5, 0.1, 0.92], 150, 0.085, 0, [0.85, 0.95, 0.65], 1],
  fir: [10, [0.23, 0.08, 1], 120, 0.06, 1, [1.15, 1.1, 0.6], 0.6],
  hedge: [2, [0.5, 0.0, 0.3], 210, 0.05, 2, [0.66, 0.74, 0.55], 0]
};
(async () => {
  const b = await pw.chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--window-position=-1608,228', '--mute-audio', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'] });
  try {
    const p = await (await b.newContext({ viewport: { width: 1000, height: 700 } })).newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
    await p.goto('file:///' + path.resolve(__dirname, '../../afk/index.html').replace(/\\/g, '/')); await p.waitForFunction(() => window.AFKTrees && window.__afk);
    for (const n in L) {
      const url = await p.evaluate(async ([tier, [cw, y0, y1], n, size, shape, tint, thick]) => {
        const T = THREE, W = 2048, R = window.__R || (window.__R = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })), S = new T.Scene(), cam = new T.PerspectiveCamera(14, 1, 1, 200);
        R.setSize(W, W); R.setClearColor(0, 0); R.outputColorSpace = T.SRGBColorSpace; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
        const M = AFKTrees.create({ scene: S }); M.set(tier); for (const t0 = performance.now(); M.pending && performance.now() - t0 < 60000;) { if (window.AFKPics) AFKPics.frame(false); M.frame(0.016, { R, cam, shown: true }); await new Promise((r) => setTimeout(r, 10)); }
        S.add(new T.HemisphereLight(0xd6cfd8, 0x4a4028, 1.7)); const k = new T.DirectionalLight(0xffd2a0, 3.2); k.position.set(-14, 20, 14); k.castShadow = true; k.shadow.mapSize.set(2048, 2048); Object.assign(k.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, far: 60 }); k.shadow.bias = -0.002; S.add(k); const r2 = new T.DirectionalLight(0xffa860, 1.2); r2.position.set(-8, 5, -12); S.add(r2);
        const get = (n) => M.root.children.find((m) => m.name === n), leaf = get('afkTree:old:leaf'), bark = get('afkTree:old:bark'), H = 10; M.root.visible = false; leaf.geometry.computeBoundingBox(); const bb = leaf.geometry.boundingBox, hh = bb.max.y, midY = (bb.max.y + bb.min.y) / 2;
        let sd = tier * 77 + shape; const Q = () => (sd = (sd * 16807) % 2147483647) / 2147483647, X = new T.InstancedMesh(leaf.geometry, leaf.material, n), at = new T.Matrix4(); leaf.material.color.setRGB(...tint); X.castShadow = X.receiveShadow = true; X.frustumCulled = false;
        // lumps: the crown is a heap of rounded heads, not one ball
        const heads = []; for (let i = 0; i < 11; i++) { const a = i * 2.4, u = i / 10; heads.push([Math.cos(a) * 0.55 * Math.sqrt(1 - Math.pow(u * 1.7 - 0.8, 2) * 0.8), u, Math.sin(a) * 0.5]); }
        for (let i = 0; i < n; i++) {
          let x, y, z, lx = 0, ly = 0; let k = size * (0.75 + 0.5 * Q()) * H * 5 / hh; const a = Q() * 6.283, rr = Math.sqrt(Q());
          if (shape === 1) { const t = Math.pow(Q(), 0.75), w = cw * (0.12 + 0.95 * (t)); y = y1 - (y1 - y0) * t; x = Math.cos(a) * w * rr; z = Math.sin(a) * w * rr; k *= 0.35 + 0.8 * t; lx = -Math.cos(a) * rr; ly = 0.1; }
          else if (shape === 2) { x = (Q() - 0.5) * 2 * cw * 0.93; z = (Q() - 0.5) * 0.14; y = y0 + (y1 - y0) * (0.12 + 0.62 * Q()) * (0.75 + 0.25 * Math.sin(x * 23)); }
          else { const h = heads[(Q() * heads.length) | 0], u = Q() * 2 - 1, c = Math.sqrt(1 - u * u); x = cw * (h[0] + 0.38 * c * Math.cos(a)); z = cw * (h[2] + 0.38 * c * Math.sin(a)); y = y0 + (y1 - y0) * (0.13 + 0.7 * h[1] + 0.15 * u); lx = -c * Math.cos(a) * 0.7 - h[0] * 0.8; ly = u * 0.6 + h[1] - 0.45; }
          at.compose(new T.Vector3(x * H, y * H - midY * k, z * H), new T.Quaternion().setFromEuler(new T.Euler((Q() - 0.5) * 0.5, Q() * 6.283, (Q() - 0.5) * 0.5)), new T.Vector3(k, k, k)); X.setMatrixAt(i, at); const sh = Math.max(0.3, 0.86 + 0.34 * lx + 0.42 * ly); X.setColorAt(i, new T.Color(sh * 1.03, sh, sh * (1.12 - 0.12 * sh)));
        }
        S.add(X); if (thick) { bark.geometry.computeBoundingBox(); const kb = H * 0.8 / bark.geometry.boundingBox.max.y, Y = new T.InstancedMesh(bark.geometry, bark.material, 4); for (let i = 0; i < 4; i++) { at.compose(new T.Vector3(0, i ? H * (0.1 + i * 0.05) : 0, 0), new T.Quaternion().setFromEuler(new T.Euler(i ? 0.35 * Math.cos(i * 2) : 0, i * 1.9, i ? 0.4 * Math.sin(i * 2) : 0)), new T.Vector3(kb * thick * (i ? 0.3 : 0.42), kb * (i ? 0.75 : 1), kb * thick * (i ? 0.3 : 0.42))); Y.setMatrixAt(i, at); } Y.castShadow = Y.receiveShadow = true; Y.frustumCulled = false; S.add(Y); }
        const s = H * 1.24; cam.position.set(0, s * 0.5, s / 2 / Math.tan(7 * Math.PI / 180)); cam.lookAt(0, s / 2, 0); cam.updateMatrixWorld(true); R.render(S, cam); R.render(S, cam);
        const u = R.domElement.toDataURL('image/png'); M.dispose(); return u;
      }, L[n]);
      fs.writeFileSync(path.join(out, n + '.png'), Buffer.from(url.split(',')[1], 'base64')); console.log(n, url.length);
    }
  } finally { await b.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
