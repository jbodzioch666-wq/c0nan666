/* Depthcrawl AFK - quarry3d.js (window.AFKQuarry): skinning's twelve hunting grounds and the animal that lies in each (node ids skin1..12).
 * No rules, no lights of its own (the places use scenery3d.js's pooled ones), no motion: the hero kneels and cuts as before (work3d.js).
 *
 * THE LANDS: this file adds the regions afkHunt1 .. afkHunt12 to scenery3d.js (loaded before it), built with its kit; `LIGHT[t]` is each one's light for scene3d.js.
 *   To change one: its entry in LANDS. Everything between the camera and the hero stays low: the hero kneels at about (0.45, -0.2), the knife meets the hide at KNIFE.
 * THE ANIMAL: AFKQuarry.create({scene}) -> manager
 *     .set(node | null)           the animal wanted ('skin5'); null frees all
 *     .frame(dt, {R, cam, busy, shown})   each frame (scene3d); shown: the place is in the scene
 *     .lie()                      the points of the hide as it lies (world, [[x, y, z] ...]), null until it is there: work3d.js reads how high it is under knife and hand
 *     .failed(node)               there is no such file: scene3d.js lays the old carcass down
 *     .info()                     {beast, want, shown, building, fallback, tris, flank: how far under the knife the hide is (units), readyMs}
 *   AFKQuarry.pending()           the wanted animal is not ready yet (the region's build waits for it)
 *   AFKQuarry.region(tier), .light(tier), .chip(tier), .wide(tier)
 * ART: afk/art/quarry/<node>.js (window.AFKArt.quarry_<node>; tools/afk-quarry): one still mesh in metres lying on y 0, its head toward +x, its legs toward +z, with
 * col and nrm pictures and `f`, how long the fur is at each point. BEASTS says where the knife goes in, how it is turned, its fur and shine. */
(function () {
  'use strict';
  var SC = window.DCScenery3D, U = 1 / 2.035, KNIFE = { x: 0.82, z: -0.05, y: 0.15 }, HERE = (document.currentScript && document.currentScript.src || '').replace(/src\/[^\/]*$/, '');
  if (!SC || !SC.REGIONS) return;

  // ------------------------------------------------------------------ the lands: what they are made of
  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
  const h2 = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = sm(0, 1, x - i), v = sm(0, 1, y - j); return mix(mix(h2(i, j), h2(i + 1, j), u), mix(h2(i, j + 1), h2(i + 1, j + 1), u), v); };
  const fb = (x, y) => vn(x, y) * 0.55 + vn(x * 2.1 + 7, y * 2.1) * 0.3 + vn(x * 4.3, y * 4.3 + 3) * 0.15;
  // how far a spot is from where hero and animal are (0 on it, 1 well off it)
  const away = (x, z) => sm(0.75, 1.9, Math.hypot((x - 0.95) / 1.25, (z + 0.02) / 0.85));
  const lane = (x, z) => sm(0, 1.4, Math.max(-1.2 - x, x - 3, -1.5 - z, 0));   // (the open ground before the camera stays flat)
  const raw = (T, hex) => new T.Color().setHex(hex, T.LinearSRGBColorSpace);

  // the sky: from the horizon's colour (the region's air, `low` under eye height where the land falls away) up to the top's; a sun or moon, clouds, stars
  function sky(K, o) {
    const T = K.T, root = K.add(new T.Group()).parent; K.sky({ top: 0, horizon: 0 });
    const me = root.children.filter((m) => m.name === 'idle:sky').pop(), m = me.material, c = raw(T, 0);
    Object.assign(m.uniforms, { top: { value: raw(T, o.top) }, hor: { value: raw(T, o.hor) }, moon: { value: new T.Vector3().fromArray(o.sun || [0, -1, 0]).normalize() }, moonCol: { value: raw(T, o.sunCol || 0) },
      uCl: { value: raw(T, o.cloudCol || 0xffffff) }, uP: { value: new T.Vector4(o.cloud || 0, o.stars || 0, o.disc || 0, o.rise || 3.5) }, uT: { value: 0 }, uLow: { value: o.low || 0 } });
    m.fragmentShader = ['uniform vec3 top, hor, moon, moonCol, uCl; uniform vec4 uP; uniform float uT, uLow; varying vec3 vD;',
      'float h(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }',
      'float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }',
      'float fbm(vec2 p){ float a = 0.0, k = 0.5; for (int i = 0; i < 5; i++){ a += k*n(p); p = p*2.03+vec2(17.1, 9.2); k *= 0.5; } return a; }',
      'void main(){ vec3 d = normalize(vD); float e = clamp((d.y+uLow)*uP.w, 0.0, 1.0); vec3 c = mix(hor, top, sqrt(e)); float s = max(dot(d, moon), 0.0);',
      ' c += moonCol*(pow(s, 6.0)*0.22 + pow(s, 40.0)*0.35 + uP.z*smoothstep(0.9985, 0.9991, s));',
      ' if (uP.y > 0.0) { vec2 q = vec2(atan(d.x, -d.z), asin(d.y))*46.0; vec2 i = floor(q), f = fract(q)-0.5; float r = h(i); vec2 o2 = (vec2(h(i+3.1), h(i+7.7))-0.5)*0.7; float b = step(1.0-0.42*uP.y, r)*h(i+1.7);',
      '  float tw = 0.75+0.25*sin(uT*(1.0+3.0*h(i+5.0))+r*60.0); c += vec3(0.85, 0.92, 1.0)*b*b*tw*smoothstep(0.11*b+0.03, 0.0, length(f-o2))*1.5*smoothstep(-uLow, 0.08-uLow, d.y);',
      '  float mw = fbm(vec2(d.x*2.2+d.y*3.0, d.y*2.0-d.x)*3.0)*smoothstep(0.55, 0.0, abs(d.x*0.6-d.y+0.1)); c += vec3(0.16, 0.2, 0.36)*mw*uP.y; }',
      ' if (uP.x > 0.0 && d.y > -0.02) { vec2 p = d.xz/(d.y+0.16)*0.9+vec2(uT*0.006, 0.0); float f = fbm(p); float a = smoothstep(1.0-uP.x*0.62, 1.05-uP.x*0.35, f+0.12)*smoothstep(-0.02, 0.1, d.y);',
      '  vec3 cc = uCl*(0.72+0.5*fbm(p*1.7+4.0))+moonCol*pow(s, 8.0)*0.3; c = mix(c, cc, a*0.92); }',
      ' gl_FragColor = vec4(c, 1.0); }'].join('\n');
    K.anim((t) => { m.uniforms.uT.value = t; }); void c; return m;
  }
  // the ground with its own colours painted on it: paint(x, z, y) -> [r, g, b] over the picture
  function land(K, mat, o) {
    const g = K.ground(Object.assign({ mat, x0: -26, x1: 28, z0: -30, z1: 22, step: 0.42, vary: 0.2, seed: 5 }, o)), P = g.geometry.attributes.position, C = g.geometry.attributes.color, N = g.geometry.attributes.normal;
    if (o.paint) for (let i = 0; i < P.count; i++) { const q = o.paint(P.getX(i), P.getZ(i), P.getY(i), N.getY(i)), k = C.getX(i); C.setXYZ(i, k * q[0], k * q[1], k * q[2]); }
    return g;
  }
  // grass over all of the ground in the picture, low in front and where the work is
  function turf(K, o) {
    const T = K.T, R = rng(o.seed || 3), want = Math.round(o.n * K.q.grass), A = new Float32Array(want * 4), B = new Float32Array(want * 4), y = o.y || (() => 0); let n = 0;
    for (let t = 0; n < want && t < want * 5; t++) {
      // (thinner with the distance: the picture shows less of each square there)
      const u = R(), z = o.z1 === undefined ? 1.7 - 9.5 * Math.pow(u, 1.25) : o.z1 - (o.z1 - o.z0) * u, w = o.x0 === undefined ? 4.6 + Math.max(0, 0.9 - z) * 1.05 : 0, x = w ? 0.9 + (R() * 2 - 1) * w : o.x0 + R() * (o.x1 - o.x0), d = o.dens ? o.dens(x, z) : 1; if (R() > d) continue;
      const a = away(x, z), f = sm(1.9, 0.7, z), k = (0.16 + 0.84 * a) * (0.35 + 0.65 * f), h = (o.h[0] + (o.h[1] - o.h[0]) * R() * (0.5 + 0.5 * R())) * (o.tall ? 1 : k); if (a < 0.02 && R() < 0.65) continue;
      if (o.tall && (a < 0.9 || z > -0.75 && x > -1.6 && x < 3.2)) continue;
      A[n * 4] = x; A[n * 4 + 1] = y(x, z) - 0.004; A[n * 4 + 2] = z; A[n * 4 + 3] = R(); B[n * 4] = h; B[n * 4 + 1] = (o.w ? o.w[0] + (o.w[1] - o.w[0]) * R() : 0.007 + 0.006 * R()); B[n * 4 + 2] = R() * 6.283; B[n * 4 + 3] = (0.25 + 0.5 * R()) * (o.lean || 0.6); n++;
    }
    const m = K.S.grass(A.slice(0, n * 4), B.slice(0, n * 4), { tint: o.tint, sun: o.sun || [0.3, 0.8, -0.7], sunCol: o.sunCol || [1, 1, 0.8] }); m.name = 'afkHunt:grass'; void T; return K.add(m, { receive: true });
  }
  // small plants as crossed cards: their picture drawn here once a build. kinds: 'meadow' 'heather' 'bramble' 'fern' 'reed' 'dry'
  const DRAW = {
    stem(x, h, col, bend) { x.strokeStyle = col; x.beginPath(); x.moveTo(64, 256); x.quadraticCurveTo(64 + bend, 256 - h * 0.6, 64 + bend * 0.6, 256 - h); x.stroke(); return [64 + bend * 0.6, 256 - h]; },
    leaf(x, a, b, l, w, ang, col) { x.save(); x.translate(a, b); x.rotate(ang); x.fillStyle = col; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(w, -l * 0.5, 0, -l); x.quadraticCurveTo(-w, -l * 0.5, 0, 0); x.fill(); x.restore(); },
    meadow(x, q, R) {
      const C = ['#e23a2c', '#fbfaf2', '#6d7fe0', '#f6cc36'][q], n = [5, 16, 11, 5][q]; x.lineWidth = 3;
      for (let s = 0; s < 3; s++) { const h = 120 + R() * 105, p = DRAW.stem(x, h, '#4d7a34', (R() - 0.5) * 70); for (let i = 0; i < 4; i++) DRAW.leaf(x, 64 + (R() - 0.5) * 14, 250 - R() * h * 0.55, 30 + R() * 34, 7, (R() - 0.5) * 2.4, ['#4a7a30', '#5d8f3a'][i & 1]);
        const r = [19, 21, 17, 15][q]; x.save(); x.translate(p[0], p[1]); x.scale(1, 0.72); for (let i = 0; i < n; i++) { x.save(); x.rotate(i / n * 6.283 + R() * 0.2); x.fillStyle = C; x.beginPath(); x.ellipse(0, -r * 0.62, q === 1 ? 3.4 : r * 0.46, r * 0.62, 0, 0, 6.3); x.fill(); x.strokeStyle = 'rgba(60,20,20,0.18)'; x.lineWidth = 1; x.stroke(); x.restore(); }
        x.fillStyle = ['#241a1a', '#efb92c', '#3a3a86', '#d89a1c'][q]; x.beginPath(); x.arc(0, 0, [6, 7, 5, 5][q], 0, 6.3); x.fill(); x.restore(); }
    },
    heather(x, q, R) {
      x.lineWidth = 2.4; for (let s = 0; s < 11; s++) { const h = 110 + R() * 120, b = (R() - 0.5) * 120, p = DRAW.stem(x, h, '#4a3a34', b);
        for (let i = 0; i < 46; i++) { const t = 0.3 + 0.7 * i / 46, k = 2 * t * (1 - t), X = 64 + k * b + t * t * b * 0.6, Y = 256 - (k * h * 0.6 + t * t * h); x.fillStyle = t < 0.45 ? ['#46563a', '#54633f'][i & 1] : ['#a65bb8', '#c583cf', '#8a479e', '#d9a4dc'][(R() * 4) | 0]; x.beginPath(); x.ellipse(X + (R() - 0.5) * 9, Y + (R() - 0.5) * 4, 3.2, 4.2, R() * 3, 0, 6.3); x.fill(); } void p; }
    },
    fern(x, q, R) {
      const G = [['#3f6a2c', '#58853a'], ['#4a6a2a', '#6d8a3a'], ['#37592a', '#4c7434'], ['#7a6a30', '#94813a']][q];
      for (let s = 0; s < 6; s++) { const h = 130 + R() * 95, b = (s - 2.5) * 38 + (R() - 0.5) * 16; x.lineWidth = 2.5; DRAW.stem(x, h, G[0], b);
        for (let i = 4; i < 24; i++) { const t = i / 24, k = 2 * t * (1 - t), X = 64 + k * b + t * t * b * 0.6, Y = 256 - (k * h * 0.6 + t * t * h), l = 32 * Math.sin(Math.min(1, 1.15 - t) * 1.7), a = b * 0.004 * t * 2; DRAW.leaf(x, X, Y, l, 5, a + 1.15, G[i & 1]); DRAW.leaf(x, X, Y, l, 5, a - 1.15, G[(i + 1) & 1]); } }
    },
    bramble(x, q, R) {
      for (let s = 0; s < 5; s++) { const h = 90 + R() * 120, b = (R() - 0.5) * 130; x.lineWidth = 3.4; DRAW.stem(x, h, '#5a3a34', b);
        for (let i = 2; i < 17; i++) { const t = i / 17, k = 2 * t * (1 - t), X = 64 + k * b + t * t * b * 0.6, Y = 256 - (k * h * 0.6 + t * t * h); for (let j = -1; j < 2; j++) DRAW.leaf(x, X, Y, 20 + R() * 9, 9, j * 0.95 + (i & 1 ? 0.9 : -0.9) + (R() - 0.5) * 0.4, ['#3c5a2a', '#4d6e33', '#5d5a2c', '#6e4630'][(R() * (q === 3 ? 4 : 3)) | 0]);
          if (R() < 0.2) { x.fillStyle = '#23182c'; x.beginPath(); x.arc(X + 5, Y + 6, 4.6, 0, 6.3); x.fill(); } } }
    },
    dry(x, q, R) {
      const G = ['#cdb478', '#b89a5c', '#dcc890', '#a5854c'][q]; for (let s = 0; s < 15; s++) { const h = 120 + R() * 125, b = (R() - 0.5) * 120, p = (x.lineWidth = 1.6 + R(), DRAW.stem(x, h, G, b)); for (let i = 0; i < 9; i++) DRAW.leaf(x, p[0] - b * 0.02 * i, p[1] + i * 5, 11, 2.6, (i & 1 ? 0.5 : -0.5) + b * 0.004, '#e4d29c'); }
    },
    reed(x, q, R) {
      for (let s = 0; s < 9; s++) { const h = 170 + R() * 80, b = (R() - 0.5) * 74; x.lineWidth = 3; const p = DRAW.stem(x, h, ['#7d8a44', '#6d7c3a', '#96924e', '#5c6e34'][q], b); if (s < 3) { x.save(); x.translate(p[0], p[1]); x.rotate(b * 0.003); x.fillStyle = '#5b3a20'; x.beginPath(); x.roundRect(-5, 4, 10, 42, 5); x.fill(); x.fillStyle = '#a88a50'; x.fillRect(-1, -14, 2, 18); x.restore(); }
        DRAW.leaf(x, 64 + (R() - 0.5) * 20, 256, 130 + R() * 110, 6, (R() - 0.5) * 0.7, ['#7c8f42', '#93a052', '#6b7f3a'][s % 3]); }
    }
  };
  function plants(K, kind, o) {
    const T = K.T, c = document.createElement('canvas'), R = rng(o.seed || 9); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.lineCap = 'round';
    for (let q = 0; q < 4; q++) { x.save(); x.beginPath(); x.rect(q * 128, 0, 128, 256); x.clip(); x.translate(q * 128, 0); DRAW[kind](x, q, R); x.restore(); }
    // (no dark rims: the empty texels take the colour beside them)
    const im = x.getImageData(0, 0, 512, 256), d = im.data; let ar = 0, ag = 0, ab = 0, an = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { ar += d[i]; ag += d[i + 1]; ab += d[i + 2]; an++; } for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = ar / an; d[i + 1] = ag / an; d[i + 2] = ab / an; d[i + 3] = 1; } x.putImageData(im, 0, 0);
    const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8;
    const pos = [], nor = [], uv = [], col = [], ix = [], y = o.y || (() => 0), n = K.n(o.n), tn = o.tint || [1, 1, 1];
    for (let k = 0, t = 0; k < n && t < n * 8; t++) {
      const z = o.z1 - (o.z1 - o.z0) * Math.pow(R(), o.pow || 1), X = o.x0 + R() * (o.x1 - o.x0), a = away(X, z); if (R() > (o.dens ? o.dens(X, z) : 1) || a < 0.55 || z > 0.55 && X > -1.7 && X < 3.4) continue; k++;
      const h = (o.h[0] + R() * (o.h[1] - o.h[0])) * (z > -0.6 ? 0.45 + 0.4 * a : 1), w = h * (o.wide || 0.5), a0 = R() * 3.14, q = (R() * 4) | 0, Y = y(X, z) - 0.01, sh = 0.75 + 0.4 * R();
      for (let j = 0; j < 2; j++) { const a1 = a0 + j * 1.57, dx = Math.cos(a1) * w / 2, dz = Math.sin(a1) * w / 2, b = pos.length / 3, lx = (R() - 0.5) * h * 0.3, lz = (R() - 0.5) * h * 0.3;
        pos.push(X - dx, Y, z - dz, X + dx, Y, z + dz, X + dx + lx, Y + h, z + dz + lz, X - dx + lx, Y + h, z - dz + lz); uv.push(q / 4 + 0.004, 0, (q + 1) / 4 - 0.004, 0, (q + 1) / 4 - 0.004, 1, q / 4 + 0.004, 1);
        for (let v = 0; v < 4; v++) { nor.push(0, 0.9, 0.44); const s = v < 2 ? 0.4 * sh : sh; col.push(s * tn[0], s * tn[1], s * tn[2]); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeBoundingSphere();
    const m = new T.MeshLambertMaterial({ map: tx, vertexColors: true, alphaTest: 0.4, side: T.DoubleSide, name: 'afkHunt:' + kind }); m.userData.dcNoJoin = true;
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); }; m.customProgramCacheKey = () => 'afkHuntPlant';   // (both faces of a card are lit from the same side: no black backs)
    const me = new T.Mesh(g, m); me.name = 'afkHunt:' + kind; me.userData.dcNoJoin = true; return K.add(me, { receive: true });
  }
  // stones: [x, z, radius, height x] or scattered
  function stones(K, list, cols, seed, y) { list.forEach((s, i) => { K.add(K.boulder(s[2], seed + i, { color: cols[i % cols.length] }), { at: [s[0], (y ? y(s[0], s[1]) : 0) + s[2] * (s[4] === undefined ? 0.1 : s[4]), s[1]], rot: i * 2.4, scale: [1, s[3] || 0.7, 1], cast: s[1] > -6, merge: true }); }); }
  function strew(R, n, o) { const L = []; for (let i = 0; i < n * 6 && L.length < n; i++) { const x = o.x0 + R() * (o.x1 - o.x0), z = o.z0 + R() * (o.z1 - o.z0), r = o.r[0] + R() * R() * (o.r[1] - o.r[0]); if (away(x, z) < 1 || z > -0.9 && r > 0.12 || z > 0.4 && r > 0.05) continue; L.push([x, z, r, o.up || 0.7]); } return L; }
  // a bent tapering bone from its foot: points [x, y, z, radius] in a row, drawn round
  function bone(K, mat, pts, flat) {
    const T = K.T, cv = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(p[0], p[1], p[2]))), n = 26, m = 10, pos = [], uv = [], col = [], ix = [], F = cv.computeFrenetFrames(n), v = new T.Vector3();
    for (let i = 0; i <= n; i++) { const t = i / n, c = cv.getPoint(t), f = t * (pts.length - 1), a = Math.min(pts.length - 2, Math.floor(f)), r = mix(pts[a][3], pts[a + 1][3], f - a);
      for (let j = 0; j <= m; j++) { const b = j / m * 6.2832, q = r * (1 + 0.16 * (fb(i * 0.5 + pts[0][0] * 9, Math.cos(b) * 1.2 + 4) - 0.5)); v.copy(F.normals[i]).multiplyScalar(Math.cos(b) * q * (flat || 1)).addScaledVector(F.binormals[i], Math.sin(b) * q).add(c); pos.push(v.x, v.y, v.z); uv.push(j / m * 0.7, t * 2.2); const s = 0.62 + 0.38 * sm(-0.05, 0.5, v.y); col.push(s, s, s); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j; ix.push(a, a + m + 1, a + 1, a + 1, a + m + 1, a + m + 2); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals();
    return K.add(new T.Mesh(g, mat), { cast: true, merge: true });
  }
  const wait = function* () { for (const t0 = performance.now(); NOW && NOW.pending && performance.now() - t0 < 16000;) yield 'wait'; };

  // ------------------------------------------------------------------ the twelve lands
  const LANDS = {
    1: { name: 'Hare Meadow', look: { fog: 0xc3d6dc, near: 9, far: 46 }, light: { hemi: [0xe6f0ff, 0x5a6a34, 0.95], key: [0xfff2d0, 1.55], rim: [0xfff0c0, 0.7], torch: 0.05, sun: 1.1 },
      build: function* (K) {
        const R = K.rng(11), hg = (x, z) => lane(x, z) * (0.2 * fb(x * 0.35, z * 0.35) + 1.5 * sm(-5, -20, z) * fb(x * 0.09 + 3, z * 0.1));
        const e = K.mat('dgForest', 'floor', { vc: true, tint: [0.62, 0.72, 0.36] }); yield;
        land(K, e, { height: hg, uv: { s: 0.5, r: 0.4 }, paint: (x, z) => { const g = Math.min(1, away(x, z) + 0.45); return [mix(1.1, 0.72, g), mix(0.95, 1.12, g), mix(0.9, 0.55, g)]; } }); yield;
        sky(K, { top: 0x5b93d2, hor: 0xc3d6dc, sun: [0.5, 0.5, -1], sunCol: 0xffeecc, cloud: 0.62, cloudCol: 0xffffff }); yield;
        K.skyline({ kind: 'hills', col: 0x86a894, seed: 4, r: 52, h: 9, layer: 2 }); K.skyline({ kind: 'trees', col: 0x5f8158, seed: 8, r: 40, h: 5.5, layer: 0 }); yield;
        turf(K, { n: 62000, h: [0.12, 0.27], y: hg, tint: [1.15, 1.12, 0.7], sunCol: [1, 1, 0.7], seed: 5, dens: (x, z) => 0.35 + 0.65 * fb(x * 0.9, z * 0.9) + 0.2 }); yield;
        plants(K, 'meadow', { n: 1500, x0: -9, x1: 11, z0: -9.5, z1: 1.5, pow: 1.3, h: [0.2, 0.34], wide: 0.5, y: hg, seed: 21, dens: (x, z) => sm(0.36, 0.62, fb(x * 0.7 + 9, z * 0.7)) }); yield;
        K.add(K.trees([{ kind: 'oak', x: -4.2, y: hg(-4.2, -7), z: -7, scale: 1.5, seed: 4 }, { kind: 'oak', x: 8.2, y: hg(8.2, -8), z: -8, scale: 1.7, seed: 9 }], { tint: [0.95, 1.05, 0.7] }), { cast: true }); yield;
        stones(K, strew(R, 7, { x0: -5, x1: 7, z0: -5, z1: -1.6, r: [0.08, 0.28] }), ['#a19c8c', '#8f8c7c'], 210, hg); yield;
        K.motes({ n: K.n(70), x0: -4, x1: 5, z0: -3.5, z1: 1, y0: 0.15, y1: 1.4, col: 0xfff2c0, size: 0.022 });
      } },
    2: { name: 'Boar Thicket', look: { fog: 0x2b3324, near: 3.5, far: 17 }, light: { hemi: [0xd4dcb8, 0x2a2416, 0.75], key: [0xffeac0, 1.25], rim: [0xc8d890, 0.8], torch: 0.1 },
      build: function* (K) {
        const R = K.rng(12), hg = (x, z) => lane(x, z) * 0.3 * fb(x * 0.6, z * 0.6);
        const e = K.mat('dgForest', 'floor', { vc: true, tint: [0.6, 0.52, 0.4] }); yield;
        land(K, e, { height: hg, z0: -16, uv: { s: 0.5, r: 0.9 }, vary: 0.35 }); yield;
        sky(K, { top: 0x4a5a44, hor: 0x2b3324 }); K.skyline({ kind: 'trees', col: 0x222b1c, seed: 3, r: 26, h: 15, layer: 0 }); yield;
        const T1 = []; for (let i = 0; i < K.n(15); i++) { const x = -7.5 + i * 1.15 + R() * 0.6, z = -2.7 - R() * 2.6; T1.push({ kind: 'oak', x, z, scale: 0.62 + R() * 0.4, seed: 700 + (i % 5) }); }
        K.add(K.trees(T1, { tint: [0.62, 0.68, 0.42], bark: [0.55, 0.48, 0.4] }), { cast: true }); yield;
        K.add(K.trees([[-3.6, -5.6, 2], [0.4, -6.2, 2.3], [3.4, -5.4, 2.1], [7, -5.8, 2.2], [-7.6, -5.4, 2.1]].map((t, i) => ({ kind: 'oak', x: t[0], z: t[1], scale: t[2], seed: 720 + i })), { tint: [0.4, 0.46, 0.3], bark: [0.4, 0.36, 0.32], leafK: 0.6 }), { cast: true }); yield;
        plants(K, 'bramble', { n: 560, x0: -7, x1: 8.5, z0: -5.4, z1: -0.9, pow: 0.8, h: [0.35, 0.95], wide: 0.95, y: hg, seed: 31, tint: [0.7, 0.68, 0.62] }); yield;
        plants(K, 'fern', { n: 330, x0: -6, x1: 7.5, z0: -4.5, z1: 0.6, h: [0.22, 0.42], wide: 0.9, y: hg, seed: 33, tint: [0.68, 0.68, 0.6] }); yield;
        turf(K, { n: 20000, h: [0.06, 0.18], y: hg, tint: [0.85, 0.8, 0.5], seed: 6, dens: (x, z) => 0.2 + 0.8 * sm(0.45, 0.65, fb(x, z)) }); yield;
        K.decals({ kind: 'litter', n: K.n(190), x0: -7, x1: 9, z0: -5, z1: 4, s: [0.5, 1.2], y: hg, col: [0.62, 0.5, 0.36], seed: 19 }); yield;
        stones(K, strew(R, 6, { x0: -5, x1: 7, z0: -4, z1: -1.6, r: [0.1, 0.3] }), ['#6a6a58', '#5c5e4c'], 230, hg); yield;
        K.shaft({ x: 2.6, z: -2.6, w: 1.8, h: 7, col: 0xf0eab0, opacity: 0.07, tilt: 0.2 }); K.motes({ n: K.n(90), x0: -4, x1: 5, z0: -3.5, z1: 1, y0: 0.2, y1: 2, col: 0xe8e0a0, size: 0.024 });
      } },
    3: { name: 'Elk Run', look: { fog: 0xcdb48c, near: 9, far: 44 }, light: { hemi: [0xf4e2c8, 0x5a4a28, 0.86], key: [0xffdca0, 1.6], rim: [0xffc878, 0.95], torch: 0.05, sun: 1.0 },
      build: function* (K) {
        const R = K.rng(13), hg = (x, z) => lane(x, z) * (0.16 * fb(x * 0.4, z * 0.4) + 2.6 * sm(3.2, 14, Math.abs(x - 1.2) - Math.max(0, -z - 3) * 0.12) * sm(-1, -5, z) + 2.2 * sm(-9, -26, z) * fb(x * 0.08, z * 0.1));
        const e = K.mat('dgForest', 'floor', { vc: true, tint: [0.9, 0.68, 0.36] }); yield;
        land(K, e, { height: hg, uv: { s: 0.5, r: 0.2 }, paint: (x, z) => { const p = sm(0.9, 0.2, Math.abs(x - 1.2 - 0.6 * Math.sin(z * 0.4)) / 1.5) * sm(-1.6, -3, z); return [mix(1, 0.8, p), mix(1, 0.72, p), mix(1, 0.75, p)]; } }); yield;
        sky(K, { top: 0x7f9cc0, hor: 0xcdb48c, sun: [-0.7, 0.16, -1], sunCol: 0xffd890, cloud: 0.5, cloudCol: 0xf6dcc0, disc: 1 }); yield;
        K.skyline({ kind: 'hills', col: 0x9a8a78, seed: 14, r: 54, h: 13, layer: 2 }); K.skyline({ kind: 'trees', col: 0x7a6a4c, seed: 6, r: 42, h: 6, layer: 0 }); yield;
        turf(K, { n: 60000, h: [0.14, 0.34], y: hg, tint: [2.1, 1.3, 0.62], sunCol: [1, 0.85, 0.5], seed: 8, dens: (x, z) => (0.45 + 0.75 * fb(x * 0.8, z * 0.8)) * (1 - 0.8 * sm(0.9, 0.2, Math.abs(x - 1.2 - 0.6 * Math.sin(z * 0.4)) / 1.5) * sm(-1.6, -3, z)) }); yield;
        plants(K, 'dry', { n: 620, x0: -8, x1: 10, z0: -8, z1: 1.2, h: [0.28, 0.5], wide: 0.55, y: hg, seed: 41, tint: [0.62, 0.55, 0.42], dens: (x, z) => sm(0.4, 0.6, fb(x * 0.6, z * 0.6 + 5)) }); yield;
        const P = []; for (let i = 0; i < K.n(20); i++) { const s = i & 1 ? 1 : -1, z = -3.6 - R() * 8, x = 1.2 + s * (3.6 + R() * 6 + Math.max(0, -z - 4) * 0.1); P.push({ kind: i % 5 ? 'pine' : 'oak', x, y: hg(x, z), z, scale: 1.0 + R() * 0.9, seed: 800 + (i % 6) }); }
        K.add(K.trees(P.filter((p) => p.kind === 'pine'), { tint: [0.6, 0.66, 0.44] }), { cast: true }); yield; K.add(K.trees(P.filter((p) => p.kind === 'oak'), { tint: [1.7, 0.95, 0.3] }), { cast: true }); yield;
        stones(K, strew(R, 7, { x0: -5, x1: 7, z0: -6, z1: -1.7, r: [0.1, 0.4] }), ['#a08c70', '#8c7c66'], 250, hg);
      } },
    4: { name: 'Bear Hollow', look: { fog: 0x4c5358, near: 5, far: 22 }, light: { hemi: [0xd8dfe6, 0x2e2a22, 0.8], key: [0xf6eed8, 1.3], rim: [0xb8c8d8, 0.9], torch: 0.1 },
      build: function* (K) {
        const R = K.rng(14), T = K.T, ZB = -4.6, hg = (x, z) => lane(x, z) * (0.25 * fb(x * 0.7, z * 0.7) + 0.7 * sm(-2.4, -4.6, z) + 0.8 * sm(3.5, 7, Math.abs(x - 0.9)));
        const e = K.mat('dgForest', 'floor', { vc: true, tint: [0.56, 0.54, 0.46] }); yield;
        land(K, e, { height: hg, z0: -12, uv: { s: 0.55, r: 0.6 }, vary: 0.32 }); yield;
        const rk = K.rockMat({ color: '#7c7f7c' }); yield;
        const cave = (x, y) => sm(1.0, 0.72, Math.hypot((x - 2.7) / 1.15, Math.max(0, y) / 1.75));
        K.rockFace({ mat: rk, x0: -16, x1: 18, y0: -0.4, y1: 9, z: ZB, step: 0.3, uv: 0.5, dz: (x, y) => (fb(x * 0.5, y * 0.4) - 0.5) * 2.4 + (fb(x * 1.6, y * 1.4) - 0.5) * 0.6 + 0.16 * Math.abs(x - 1) - y * 0.16 - 2.3 * cave(x, y), ao: (x, y, d) => (1 - 0.94 * cave(x, y)) * Math.min(1.2, 0.8 + d * 0.3) * mix(0.6, 1, sm(-0.2, 0.7, y)) }); yield;
        sky(K, { top: 0x8294a4, hor: 0x9aa8b0, cloud: 0.8, cloudCol: 0xc8d0d6 }); yield;
        stones(K, [[-2.9, -3.0, 0.75, 0.85], [-4.3, -2.2, 0.55], [-1.5, -3.7, 0.5], [1.15, -3.5, 0.55, 0.9], [4.3, -3.2, 0.85, 0.9], [5.4, -2.2, 0.6], [6.8, -2.6, 0.9], [-6.2, -2.4, 0.9], [3.6, -2.3, 0.22], [-2.2, -2.0, 0.2]].concat(strew(R, 16, { x0: -6, x1: 8, z0: -3.6, z1: -1.4, r: [0.05, 0.2] })), ['#7e807a', '#8b8a80', '#6c7070'], 270, hg); yield;
        const P = [[-5, -4.3, 1.4], [-2.4, -4.6, 1.0], [5.6, -4.2, 1.5], [8.2, -3.4, 1.4], [-7.6, -3.4, 1.5], [0.2, -4.7, 0.8]].map((p, i) => ({ kind: 'pine', x: p[0], y: hg(p[0], p[1]), z: p[1], scale: p[2], seed: 820 + i })); K.add(K.trees(P, { tint: [0.55, 0.66, 0.5], bark: [0.7, 0.66, 0.6] }), { cast: true }); yield;
        plants(K, 'fern', { n: 260, x0: -6, x1: 8, z0: -4, z1: 0.6, h: [0.2, 0.42], wide: 0.9, y: hg, seed: 43, tint: [0.6, 0.66, 0.6], dens: (x, z) => sm(0.42, 0.6, fb(x, z)) }); yield;
        turf(K, { n: 24000, h: [0.06, 0.16], y: hg, tint: [0.8, 0.85, 0.6], seed: 9, dens: (x, z) => 0.12 + 0.88 * sm(0.42, 0.62, fb(x * 0.8, z * 0.8)) }); yield;
        void T;
        const B = K.bones(); yield; B.heap(3.3, -2.9, 0.4, 91); B.heap(2.1, -2.9, 1.7, 92); K.add(B.build(), { cast: false }); K.mist({ y: 0.12, x0: -12, x1: 14, z0: -6, z1: -1.6, col: '205,214,220', opacity: 0.22, layers: 1 });
      } },
    5: { name: 'Drake Fen', look: { fog: 0x4a5a44, near: 5, far: 25 }, light: { hemi: [0xdce8c4, 0x222c18, 0.82], key: [0xf4f0c4, 1.3], rim: [0xa0d8a0, 0.95], torch: 0.1 }, tint: [1.25, 1.25, 1.05], leaf: [1.05, 1.15, 0.7],
      build: function* (K) {
        // (the Mire's own bank and black water; the reeds come closer round, lilies on the water)
        const W = Object.create(K); W.sky = () => sky(K, { top: 0x6a7a6c, hor: 0x4a5a44, cloud: 0.7, cloudCol: 0x8a9a80, sun: [0.3, 0.2, -1], sunCol: 0x9aa060 }); W.skyline = (o) => K.skyline(Object.assign({}, o, { col: o.layer ? 0x54664e : 0x40503c }));
        yield* SC.REGIONS.swamp.build(W); const edge = (x) => -2.25 - 0.6 * Math.sin(x * 0.55 + 1.2) - 0.35 * Math.sin(x * 1.3);
        plants(K, 'reed', { n: 420, x0: -7.5, x1: 9, z0: -5, z1: -0.9, h: [0.55, 1.05], wide: 0.5, y: (x, z) => Math.min(0, (z - edge(x)) * 0.3), seed: 51, tint: [0.62, 0.62, 0.55], dens: (x, z) => sm(0.42, 0.56, fb(x * 0.8 + 3, z * 1.1)) * (Math.abs(z - edge(x)) < 1.3 ? 1 : 0.25) }); yield;
        const T = K.T, g = new T.CircleGeometry(1, 20, 0.25, 5.8); g.rotateX(-Math.PI / 2); const m = new T.MeshPhongMaterial({ color: 0x4c7434, specular: 0x30402a, shininess: 30, side: T.DoubleSide }), R = rng(5), im = new T.InstancedMesh(g, m, 90), M = new T.Matrix4(), Q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0);
        for (let i = 0; i < 90; i++) { let x, z, t = 0; do { x = -6 + R() * 14; z = -2.6 - R() * 4.5; } while ((z > edge(x) - 0.35 || fb(x * 0.9, z * 0.9 + 8) < 0.47) && ++t < 40); const s = 0.07 + R() * 0.09; im.setMatrixAt(i, M.compose(new T.Vector3(x, -0.062, z), Q.setFromAxisAngle(Y, R() * 6.3), new T.Vector3(s, s, s))); }
        im.name = 'afkHunt:lilies'; im.frustumCulled = false; K.add(im, { receive: true });
      } },
    6: { name: 'Storm Crags', look: { fog: 0x3b4450, near: 5, far: 24 }, light: { hemi: [0xc8d4e4, 0x262a30, 0.74], key: [0xe0e8f6, 1.2], rim: [0x90b0e0, 1.15], torch: 0.08 },
      build: function* (K) {
        const R = K.rng(16), hg = (x, z) => lane(x, z) * (0.35 * fb(x * 0.8, z * 0.8) + 0.5 * sm(-2, -5, z) - 5 * sm(-6.4, -8.5, z));
        const e = K.mat('dgForest', 'floor', { vc: true, tint: [0.42, 0.46, 0.5] }); yield;
        land(K, e, { height: hg, z0: -14, uv: { s: 0.5, r: 1.1 }, vary: 0.3 }); yield;
        sky(K, { top: 0x20262f, hor: 0x3b4450, cloud: 0.95, cloudCol: 0x56606e }); K.skyline({ kind: 'hills', col: 0x2b333e, seed: 31, r: 44, h: 15, layer: 1 }); yield;
        stones(K, [[-3.4, -4.4, 1.0, 3.4], [-4.6, -3.8, 0.8, 2.3], [-2.3, -5.2, 0.8, 2.6], [2.5, -5.4, 0.9, 3.0], [3.5, -4.6, 1.1, 3.8], [4.7, -4.2, 0.9, 2.4], [6.3, -4.8, 1.3, 3.6], [-6.6, -4.4, 1.2, 3.8], [0.4, -5.7, 0.6, 1.6], [8.4, -4, 1.1, 2.6], [-1.6, -3.4, 0.35, 0.9], [1.7, -3.7, 0.42, 1.0], [-2.7, -2.4, 0.3], [3.9, -2.4, 0.34], [5.2, -2.6, 0.5, 1.1]].concat(strew(R, 26, { x0: -5, x1: 7, z0: -4, z1: 0.3, r: [0.03, 0.18] })), ['#6d7680', '#7c8590', '#5d656f'], 290, hg); yield;
        turf(K, { n: 15000, h: [0.06, 0.2], y: hg, tint: [0.75, 0.85, 0.8], lean: 1.1, seed: 10, dens: (x, z) => sm(0.46, 0.64, fb(x * 0.9 + 2, z * 0.9)) }); yield;
        K.drift({ n: 260, box: [-6.5, 0, -5, 8, 5, 2.2], vel: [1.5, -7.5, 0.2], size: 0.11, map: 'drop', col: 0xc8d8ec, k: 1.1, alpha: 0.5, add: true, front: 0.4, ef: [0.03, 0.05, 0.05] }); K.drift({ n: 26, box: [-5, 0.012, -4, 7, 0.013, 1.4], map: 'ring', life: 1.6, size: 0.16, sq: 2.6, col: 0xc0d0e8, k: 1.1, alpha: 0.6, add: true, ef: [0.03, 0, 0.03] }); yield;
        K.haze({ x0: -18, x1: 20, y0: 0, y1: 4, z: -5.9, col: 0x7a8696, col2: 0x3a4450, opacity: 0.45, vert: true, sc: [0.08, 0.14], v1: [-0.09, 0.01], v2: [-0.14, 0.02], warp: 0.4, edge: [0.08, 0.05, 0.5] });
        // (far lightning: the cloud behind the crags lights up now and then, seen on their edges)
        const fl = (t) => { const p = t % 9.3; return p > 7.2 && p < 7.75 ? Math.max(0, Math.sin((p - 7.2) * 40)) * Math.exp(-(p - 7.2) * 4) : 0; }; K.hzLight(1.2, 3.4, -5.4, 0xb8ccff, 7, 12, fl);
        const gl = K.glowAt(1.6, 3.2, -9, 13, 0x90a8e8, 0.0001); K.hzAnim((t) => { gl.material.opacity = 0.0001 + 0.75 * fl(t); });
      } },
    7: { name: 'Dusk Moor', look: { fog: 0x5b4568, near: 5, far: 32 }, light: { hemi: [0xccb4e0, 0x3a2838, 0.72], key: [0xffc0a0, 1.15], rim: [0xc088ff, 1.2], torch: 0.08 },
      build: function* (K) {
        const R = K.rng(17), hg = (x, z) => lane(x, z) * (0.28 * fb(x * 0.5, z * 0.5) + 0.3 * sm(-3, -6, z) * fb(x * 0.3 + 6, 2) - 7 * sm(-7, -15, z));
        const e = K.mat('dgForest', 'floor', { vc: true, tint: [0.46, 0.36, 0.4] }); yield;
        land(K, e, { height: hg, uv: { s: 0.5, r: 0.5 }, paint: (x, z) => { const g = sm(0.3, 0.6, fb(x * 0.6, z * 0.6)) * away(x, z); return [mix(1, 0.95, g), mix(1, 0.62, g), mix(1, 1.15, g)]; } }); yield;
        sky(K, { top: 0x2e2650, hor: 0xb06a72, sun: [0.55, 0.05, -1], sunCol: 0xff9a60, cloud: 0.6, cloudCol: 0x6a4470, disc: 0.8, rise: 2.6, stars: 0.12, low: 0.1 }); K.skyline({ kind: 'hills', col: 0x4c3a5c, seed: 22, r: 50, h: 3.4, layer: 1 }); yield;
        plants(K, 'heather', { n: 1500, x0: -8.5, x1: 10.5, z0: -9, z1: 1.3, pow: 1.2, h: [0.16, 0.3], wide: 1.1, y: hg, seed: 61, tint: [0.62, 0.55, 0.68], dens: (x, z) => 0.12 + 0.88 * sm(0.38, 0.55, fb(x * 0.6, z * 0.6)) }); yield;
        turf(K, { n: 36000, h: [0.08, 0.22], y: hg, tint: [1.1, 0.7, 0.85], sunCol: [1, 0.6, 0.6], seed: 12, dens: (x, z) => 0.25 + 0.6 * fb(x, z) }); yield;
        // (old stones set on end)
        stones(K, [[-2.5, -3.6, 0.34, 3.0, 0.9], [-1.1, -4.8, 0.32, 2.6, 0.8], [3.1, -4.4, 0.4, 3.2, 1], [4.7, -3.4, 0.34, 2.4, 0.7], [-4.4, -4.2, 0.4, 2.9, 0.9], [6.6, -4.6, 0.45, 3.1, 1]].concat(strew(R, 9, { x0: -5, x1: 7, z0: -5, z1: -1.6, r: [0.06, 0.26] })), ['#6e6674', '#7b7280', '#5e5866'], 310, hg); yield;
        K.add(K.trees([{ kind: 'oak', x: 6.2, y: hg(6.2, -6.6), z: -6.6, scale: 1.3, seed: 505, leaves: false }, { kind: 'oak', x: -6.4, y: hg(-6.4, -5.6), z: -5.6, scale: 1.1, seed: 503, leaves: false }], { bark: [0.36, 0.3, 0.38] }), { cast: true }); yield;
        K.mist({ y: 0.16, x0: -18, x1: 20, z0: -16, z1: -1.7, col: '196,160,206', opacity: 0.38, layers: 2 }); K.motes({ n: K.n(60), x0: -4, x1: 6, z0: -4, z1: 1, y0: 0.1, y1: 1.2, col: 0xffc890, size: 0.024 });
      } },
    8: { name: 'Sunscale Dunes', look: { fog: 0xeccb90, near: 9, far: 42 }, light: { hemi: [0xffe8c4, 0x8a5c28, 0.6], key: [0xffdca0, 1.1], rim: [0xffd490, 0.8], torch: 0.03, sun: 1.1 },
      build: function* (K) {
        const R = K.rng(18), ridge = (a) => { const f = a - Math.floor(a); return f < 0.72 ? sm(0, 1, f / 0.72) : sm(0, 1, (1 - f) / 0.28); };
        const hg = (x, z) => lane(x, z) * (1.25 * sm(-1.2, -4, z) * ridge(x * 0.16 + z * 0.2 + 0.7 * fb(x * 0.16, z * 0.16)) + 3.4 * sm(-6, -20, z) * ridge(x * 0.045 - z * 0.05 + 0.8 * fb(x * 0.05, z * 0.05)) + 0.75 * sm(3, 7, Math.abs(x - 1)) * fb(x * 0.3, z * 0.3)) + 0.012 * Math.sin(x * 9 + z * 21 + 5 * fb(x * 0.8, z * 0.8)) * Math.min(1, away(x, z) + 0.2);
        const e = K.mat('pyramid', 'floor', { vc: true, tint: [0.92, 0.72, 0.44] }); yield; const lee = (x, z) => { const q = sm(-0.04, 0.5, (hg(x + 0.12, z + 0.05) - hg(x - 0.12, z - 0.05)) / 0.26), v = sm(0.05, 0.45, (hg(x - 0.12, z - 0.05) - hg(x + 0.12, z + 0.05)) / 0.26); return [1 + 0.22 * q - 0.34 * v, 1 + 0.2 * q - 0.42 * v, 1 + 0.15 * q - 0.46 * v]; };
        land(K, e, { height: hg, paint: lee, step: 0.13, x0: -9, x1: 11, z0: -7, z1: 5, vary: 0.1, uv: { s: 0.4, r: 0.3 } }); yield; land(K, e, { height: (x, z) => hg(x, z) - (x > -8.8 && x < 10.8 && z > -6.8 ? 0.4 : 0), paint: lee, vary: 0.1, uv: { s: 0.4, r: 0.3 } }); yield;
        sky(K, { top: 0x5c9ccc, hor: 0xeccb90, sun: [0.35, 0.42, -1], sunCol: 0xfff0c0, cloud: 0.16, cloudCol: 0xffffff }); K.skyline({ kind: 'hills', col: 0xd8a868, seed: 41, r: 52, h: 8, layer: 1 }); yield;
        plants(K, 'dry', { n: 70, x0: -6, x1: 8, z0: -5, z1: 0.3, h: [0.22, 0.42], wide: 0.8, y: hg, seed: 71, tint: [0.7, 0.62, 0.45], dens: (x, z) => sm(0.52, 0.62, fb(x * 0.9 + 4, z * 0.9)) }); yield;
        stones(K, [[-3.1, -3.3, 0.5, 0.9], [-3.9, -2.9, 0.3], [4.7, -3.6, 0.65, 1.1], [5.6, -3.1, 0.35]].concat(strew(R, 9, { x0: -5, x1: 7, z0: -4, z1: 0.2, r: [0.03, 0.14] })), ['#c99a5c', '#b78a50'], 330, hg); yield;
        K.drift({ n: 130, box: [-7, 0.02, -4.8, 8.5, 0.6, 2], vel: [1.7, 0, 0.1], gust: 1.2, sway: [0, 0.05, 0.1], swayF: 1.5, size: 0.24, map: 'streak', col: 0xfff0cc, col2: 0xf0d090, k: 1.1, alpha: 0.5, front: 0.25, ef: [0.12, 0.25, 0.08] });
        if (K.q.density >= 1) K.shimmer({ quads: [[-8, 9, 0.2, 2.6, -5.4]], k: 0.008 });
      } },
    9: { name: 'Void Rift', look: { fog: 0x0f0a18, near: 4, far: 19 }, light: { hemi: [0xb4acc8, 0x1a1026, 0.6], key: [0xe4dcf4, 1.05], rim: [0xa060ff, 1.6], torch: 0.12 },
      build: function* (K) {
        const T = K.T, R = K.rng(19), mid = (x) => -2.75 + 0.5 * Math.sin(x * 0.8) + 0.45 * (fb(x * 1.4, 2) - 0.5), wd = (x) => 0.26 + 0.42 * fb(x * 0.9 + 5, 7);
        const hg = (x, z) => { const d = Math.abs(z - mid(x)) / wd(x); return lane(x, z) * (0.3 * fb(x * 0.8, z * 0.8) + 0.8 * sm(-3.6, -6, z)) - 1.5 * sm(1, 0.45, d) + 0.12 * sm(1.9, 1.1, d) * sm(0.9, 1.1, d); };
        const e = K.rockMat({ color: '#2c2932' }); yield;
        land(K, e, { height: hg, step: 0.14, x0: -9, x1: 11, z0: -7, z1: 5, vary: 0.2, uv: { s: 0.55, r: 0.3 }, paint: (x, z) => { const d = Math.abs(z - mid(x)) / wd(x), g = sm(2.6, 0.7, d); return [0.8 + 1.5 * g, 0.78 + 0.1 * g, 0.86 + 3.4 * g]; } }); yield;
        land(K, e, { height: (x, z) => hg(x, z) - (x > -8.8 && x < 10.8 && z > -6.8 && z < 4.8 ? 2 : 0), uv: { s: 0.55, r: 0.3 } }); yield;
        sky(K, { top: 0x07040e, hor: 0x1c1030, cloud: 0.55, cloudCol: 0x2c1a48, stars: 0.35 }); K.skyline({ kind: 'hills', col: 0x120b1e, seed: 51, r: 34, h: 12, layer: 0 }); yield;
        // the light in the deep of it: a ribbon down in the crack, its glow standing over it
        const pos = [], ix = [], uv = []; for (let i = 0; i <= 90; i++) { const x = -8 + i * 0.2; pos.push(x, -0.55, mid(x) - 0.42, x, -0.55, mid(x) + 0.42); uv.push(i / 9, 0, i / 9, 1); if (i) { const b = i * 2; ix.push(b - 2, b - 1, b, b, b - 1, b + 1); } }
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); K.add(new T.Mesh(g, AFKPost.shine(new T.MeshBasicMaterial({ color: 0x9a50ff, side: T.DoubleSide, fog: false }), 0.3)), { receive: false });
        K.haze({ x0: -8, x1: 10, y0: -0.4, y1: 1.7, z: -2.85, col: 0x9a58ff, col2: 0x3a1470, opacity: 0.34, add: true, vert: true, sc: [0.22, 0.3], v1: [0.01, -0.06], v2: [-0.02, -0.1], warp: 0.7, edge: [0.08, 0.02, 0.7], lo: 0.1, hi: 0.9 }); yield;
        for (const x of [-3.6, 0.2, 3.9]) K.light(x, 0.35, mid(x) + 0.25, 0x9050ff, 2.2, 5, 0.06);
        stones(K, [[-3.6, -4.6, 0.9, 2.4], [-5.4, -4, 1, 2.8], [2.4, -5, 0.8, 2.2], [4.6, -4.8, 1.1, 3], [7, -4.2, 1.1, 2.4], [-1.2, -5.2, 0.7, 1.8], [3.3, -1.9, 0.24], [-1.9, -1.9, 0.26]].concat(strew(R, 20, { x0: -5, x1: 7, z0: -2, z1: 0.3, r: [0.03, 0.14] })), ['#35323e', '#2b2832', '#403c4a'], 350, hg); yield;
        const cr = K.S.crystal(), cm = AFKPost.shine(new T.MeshStandardMaterial({ color: 0x1c1030, emissive: 0x5a20c0, emissiveIntensity: 0.8, roughness: 0.15, metalness: 0.2 }), 0.28); for (const [x, z, s, n] of [[-2.7, -2.0, 3, 5], [2.9, -3.6, 4.5, 6], [5.2, -2.4, 3.4, 5], [-4.8, -3.0, 5, 5], [1.2, -3.9, 3, 4]]) for (let k = 0; k < n; k++) { const m = new T.Mesh(cr, cm); m.rotation.set((R() - 0.5) * 0.9, 0, (R() - 0.5) * 0.9); K.add(m, { at: [x + (R() - 0.5) * 0.4, hg(x, z) - 0.02, z + (R() - 0.5) * 0.3], rot: R() * 6, scale: [s * (0.4 + R() * 0.4), s * (0.6 + R() * 0.8), s * (0.4 + R() * 0.4)], cast: true, merge: true }); } yield;
        K.drift({ n: 110, box: [-6, -0.2, -3.6, 8, 3, -1.9], vel: [0, 0.3, 0], sway: [0.2, 0.05, 0.15], swayF: 0.6, size: 0.05, col: 0xb070ff, col2: 0x6a40ff, k: 1.5, add: true, alpha: 0.95, tw: 2, twK: 0.5, ef: [0.06, 0.25, 0.1] });
        // (chips of the rock that hang over the rift)
        const fl = []; for (let i = 0; i < 9; i++) { const x = -4.5 + i * 1.25, r = 0.05 + R() * 0.11, m = K.boulder(r, 370 + i, { color: '#565064' }); K.add(m, { at: [x, 0.5 + R() * 1.1, mid(x) - 0.1], rot: R() * 6, cast: false }); fl.push([m, m.position.y, R() * 6]); }
        K.anim((t) => { for (const f of fl) { f[0].position.y = f[1] + 0.05 * Math.sin(t * 0.6 + f[2]); f[0].rotation.y = f[2] + t * 0.1; f[0].updateMatrixWorld(true); } });
      } },
    10: { name: 'Starfall Plain', look: { fog: 0x1b2748, near: 6, far: 34 }, light: { hemi: [0xb4c8f4, 0x1c2440, 0.76], key: [0xd4e0ff, 1.15], rim: [0x80a8ff, 1.35], torch: 0.08 },
      build: function* (K) {
        const T = K.T, R = K.rng(20), S0 = [-1.75, -2.35], S1 = [4.6, -3.7], pit = (x, z) => { let y = 0; for (const [a, r] of [[S0, 0.75], [S1, 1.1]]) { const d = Math.hypot(x - a[0], (z - a[1]) * 1.2) / r; y += -0.28 * r * sm(1, 0.2, d) + 0.2 * r * Math.exp(-(((d - 1.1) / 0.28) ** 2)); } return y; };
        const hg = (x, z) => lane(x, z) * (0.18 * fb(x * 0.4, z * 0.4) - 9 * sm(-5.2, -10, z)) + pit(x, z);
        const e = K.mat('dgForest', 'floor', { vc: true, tint: [0.4, 0.46, 0.62] }); yield;
        land(K, e, { height: hg, step: 0.3, uv: { s: 0.5, r: 0.7 }, paint: (x, z) => { const s = sm(1, 0.3, Math.hypot(x - S0[0], z - S0[1])) + sm(1.4, 0.4, Math.hypot(x - S1[0], z - S1[1])); return [1 - 0.55 * Math.min(1, s), 1 - 0.5 * Math.min(1, s), 1 - 0.35 * Math.min(1, s)]; } }); yield;
        const sk = sky(K, { top: 0x060b20, hor: 0x2a3f74, stars: 1, sun: [-0.5, 0.35, -1], sunCol: 0x304070, rise: 2.4, low: 0.26 }); void sk; yield;
        turf(K, { n: 52000, h: [0.08, 0.2], y: hg, tint: [0.62, 0.62, 1.9], sun: [-0.5, 0.5, -1], sunCol: [0.5, 0.6, 1.3], seed: 14, dens: (x, z) => (0.4 + 0.7 * fb(x * 0.8, z * 0.8)) * sm(0.7, 1.0, Math.hypot(x - S0[0], z - S0[1]) / 0.75) * sm(0.7, 1.0, Math.hypot(x - S1[0], z - S1[1]) / 1.1) }); yield;
        // the fallen stars, still alight in their pits
        const m = AFKPost.shine(new T.MeshStandardMaterial({ color: 0x8aa8e8, emissive: 0x7aa8ff, emissiveIntensity: 1.6, roughness: 0.4 }), 0.3), rg = K.S.rockGeo(5);
        for (const [a, r] of [[S0, 0.13], [S1, 0.2]]) { K.add(new T.Mesh(rg, m), { at: [a[0], hg(a[0], a[1]) + r * 0.6, a[1]], scale: r, rot: 1 }); K.light(a[0], hg(a[0], a[1]) + 0.4, a[1] + 0.25, 0x80b0ff, 2.4, 4.5, 0.05); K.glowAt(a[0], hg(a[0], a[1]) + r, a[1] + 0.1, r * 9, 0x80b0ff, 0.6, true); } yield;
        stones(K, strew(R, 12, { x0: -5, x1: 7, z0: -5, z1: -1.4, r: [0.05, 0.22] }), ['#5a6888', '#4c5878'], 380, hg); yield;
        K.drift({ n: 80, box: [-6, 0.05, -4.5, 8, 2, 1], vel: [0, 0.06, 0], sway: [0.2, 0.1, 0.2], swayF: 0.35, size: 0.04, col: 0xd0e4ff, col2: 0x90b8ff, k: 1.5, add: true, alpha: 1, tw: 2.2, twK: 0.7, front: 0.5 });
        // (a star falls now and then)
        K.drift({ n: 3, box: [-8, 1.6, -14, 10, 6, -13], vel: [7, -2.6, 0], size: 0.9, map: 'streak', col: 0xe8f2ff, k: 1.6, add: true, alpha: 1, life: 0.35, win: 0.4, ef: [0.1, 0.1, 0] });
      } },
    11: { name: 'Aether Heights', look: { fog: 0xcfe6ea, near: 7, far: 34 }, light: { hemi: [0xecfaff, 0x7a9a98, 0.92], key: [0xfff8ea, 1.45], rim: [0xb0f4f0, 1.0], torch: 0.03, sun: 1.0 },
      build: function* (K) {
        const T = K.T, R = K.rng(21), rim = (x) => -2.9 - 0.5 * Math.sin(x * 0.7 + 1) - 0.7 * (fb(x * 0.6, 3) - 0.5), hg = (x, z) => lane(x, z) * 0.35 * fb(x * 0.6, z * 0.6) + 0.12 * sm(0.9, 0, Math.abs(z - rim(x) - 0.2)) - 9 * sm(0, -1.6, z - rim(x));
        const e = K.mat('dgForest', 'floor', { vc: true, tint: [0.95, 1.1, 1.02] }); yield;
        land(K, e, { height: hg, step: 0.26, z0: -8, uv: { s: 0.5, r: 0.8 }, vary: 0.14, paint: (x, z, y, n) => { const g = sm(0.8, 0.5, n); return [mix(1, 1.05, g), mix(1.1, 1.0, g), mix(1.05, 1.0, g)]; } }); yield;
        sky(K, { top: 0x4f9fc4, hor: 0xcfe6ea, sun: [0.6, 0.4, -1], sunCol: 0xffffff, cloud: 0.45, cloudCol: 0xffffff, low: 0.2, rise: 2.6 }); yield;
        // peaks standing out of the cloud beyond the edge, some of them on nothing
        const rk = ['#c4d2d0', '#b2c4c4', '#d4dcd6']; stones(K, [[-4.6, -9, 1.5, 3.2, -0.3], [-1.4, -12, 1.4, 2.7, -0.4], [3.2, -10, 1.3, 2.9, -0.4], [7.6, -11, 2.1, 3.0, -0.2], [-9, -11, 2, 3.0, -0.2]], rk, 400, () => 0); yield;
        const isl = []; for (const [x, y, z, r] of [[1.0, 1.75, -7.5, 0.5], [-2.7, 1.35, -6.4, 0.34], [5.0, 1.7, -7, 0.42]]) { const m = K.boulder(r, 420 + isl.length, { color: '#bccac8' }), G = new T.Group(); m.scale.set(1.3, 0.75, 1.1); G.add(m); const A = [], B = []; for (let i = 0; i < 260; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * r; A.push(Math.cos(a) * d * 1.1, r * 0.5 * Math.sqrt(Math.max(0, 1 - d * d / (r * r))) + 0.02, Math.sin(a) * d, R()); B.push(0.05 + R() * 0.09, 0.01, R() * 6.28, 0.3); } G.add(K.S.grass(new Float32Array(A), new Float32Array(B), { tint: [0.7, 1.35, 1.2], sun: [0.4, 0.8, -0.5], sunCol: [1, 1, 1] })); K.add(G, { at: [x, y, z] }); isl.push([G, y, x]); }
        K.anim((t) => { for (const f of isl) { f[0].position.y = f[1] + 0.05 * Math.sin(t * 0.35 + f[2]); f[0].updateMatrixWorld(true); } }); yield;
        turf(K, { n: 46000, h: [0.07, 0.19], y: hg, tint: [0.9, 1.15, 2.3], sunCol: [0.8, 1.1, 1.1], seed: 15, dens: (x, z) => (0.35 + 0.8 * fb(x * 0.9, z * 0.9)) * sm(0.05, 0.4, z - rim(x)) }); yield;
        plants(K, 'meadow', { n: 260, x0: -7, x1: 9, z0: -3.6, z1: 1, h: [0.12, 0.2], y: hg, seed: 81, tint: [1.0, 1.5, 1.5], dens: (x, z) => sm(0.5, 0.64, fb(x * 0.8, z * 0.8)) * (z > rim(x) + 0.3 ? 1 : 0) }); yield;
        stones(K, [[-2.6, -2.7, 0.45, 1.1], [-3.6, -2.4, 0.3], [4.2, -2.8, 0.55, 1.2], [5.3, -2.3, 0.35], [2.5, -3.1, 0.25]].concat(strew(R, 12, { x0: -5, x1: 7, z0: -2.9, z1: 0.3, r: [0.03, 0.16] })), rk, 440, hg); yield;
        const cr = K.S.crystal(), cm = new T.MeshPhongMaterial({ color: 0x8ff0e4, emissive: 0x1c6c68, specular: 0xffffff, shininess: 90, transparent: true, opacity: 0.86 }); for (const [x, z, s, n] of [[-3.0, -2.2, 3, 5], [4.7, -2.2, 3.4, 5], [1.4, -3.0, 2, 4]]) for (let k = 0; k < n; k++) { const m = new T.Mesh(cr, cm); m.rotation.set((R() - 0.5) * 0.8, 0, (R() - 0.5) * 0.8); K.add(m, { at: [x + (R() - 0.5) * 0.35, hg(x, z) - 0.02, z + (R() - 0.5) * 0.25], rot: R() * 6, scale: [s * (0.4 + R() * 0.4), s * (0.6 + R() * 0.8), s * 0.5], merge: true }); } yield;
        for (const [z, y, o] of [[-5.4, -0.55, 0.75], [-9, 0.1, 0.7], [-14, 0.8, 0.6]]) K.haze({ x0: -26, x1: 28, y0: y - 1.6, y1: y + 1.1, z, col: 0xffffff, col2: 0xd0e8ee, opacity: o, vert: true, sc: [0.07, 0.24], v1: [0.012, 0], v2: [0.02, 0.004], warp: 0.35, edge: [0.02, 0, 0.5], lo: 0.02, hi: 0.5 });
        K.motes({ n: K.n(80), x0: -4, x1: 6, z0: -4, z1: 1, y0: 0.2, y1: 2, col: 0xd0fff8, size: 0.024 });
      } },
    12: { name: 'Wyrm Graveyard', look: { fog: 0x6b4c40, near: 6, far: 28 }, light: { hemi: [0xeccdb8, 0x3a2620, 0.76], key: [0xffd4ac, 1.35], rim: [0xff9068, 1.0], torch: 0.06 },
      build: function* (K) {
        const R = K.rng(22), hg = (x, z) => lane(x, z) * (0.3 * fb(x * 0.6, z * 0.6) + 1.6 * sm(-6, -18, z) * fb(x * 0.12 + 2, z * 0.14));
        const e = K.rockMat({ color: '#6e564c' }); yield;
        land(K, e, { height: hg, uv: { s: 0.5, r: 0.5 }, vary: 0.4, paint: (x, z) => { const g = sm(0.35, 0.65, fb(x * 0.5 + 3, z * 0.7)); return [mix(0.8, 1.25, g), mix(0.74, 1.12, g), mix(0.74, 1.02, g)]; } }); yield;
        sky(K, { top: 0x3c2c34, hor: 0x9a6248, sun: [-0.4, 0.1, -1], sunCol: 0xff9050, cloud: 0.75, cloudCol: 0x6e4a44, disc: 0.5, rise: 2.4 }); K.skyline({ kind: 'hills', col: 0x553a34, seed: 81, r: 46, h: 10, layer: 1 }); yield;
        const bn = K.rockMat({ color: '#d9ccae', bump: 0.4 }); yield;
        // a wyrm's cage of ribs, a row of them to each side of a broken back; [x, z of the back's near end, turn, size, pairs]
        const cage = (cx, cz, rot, s, n, lean) => { const c = Math.cos(rot), q = Math.sin(rot), at = (u, y, w) => [cx + (u * c + w * q) * s, hg(cx + u * c * s, cz - u * q * s) + y * s, cz + (-u * q + w * c) * s];
          for (let i = 0; i < n; i++) { const u = i * 0.62, k = 1 - 0.55 * Math.abs(i / (n - 1) - 0.4) - 0.1 * h2(i, 7), L = (lean || 0) + (h2(i, 3) - 0.5) * 0.14; K.add(K.boulder(0.2 * s * k, 460 + i, { color: '#cfc2a4' }), { at: at(u, 0.12, 0), rot: rot, scale: [1, 1.2, 1.3], cast: true, merge: true });
            for (const sd of [-1, 1]) { if (h2(i, sd + 5) < 0.14) continue; const top = h2(i, sd + 9) < 0.2 ? 0.55 : 1, P = [[0, 0.1, 0.05, 0.085], [0.02, 0.75, 0.85, 0.08], [0.06, 1.75, 1.15, 0.07], [0.12, 2.6, 0.85, 0.055], [0.2, 3.05, 0.3, 0.02]].slice(0, top < 1 ? 3 : 5); bone(K, bn, P.map((p) => at(u + (p[0] + L * p[1]) , p[1] * k, p[2] * k * sd).concat(p[3] * s * k * (top < 1 && p === P[2] ? 0.7 : 1))), 0.62); } } };
        cage(2.1, -3.9, 0.12, 0.78, 8, 0.1); yield; cage(-7.6, -5.2, 0.35, 0.8, 7, 0.05); yield;
        // the back of one more, half sunk, and single bones
        for (let i = 0; i < 9; i++) { const x = -3.4 + i * 0.42, z = -2.9 - 0.25 * Math.sin(i * 0.5) - i * 0.06, r = 0.2 - i * 0.013; K.add(K.boulder(r, 480 + i, { color: '#cbbd9e' }), { at: [x, hg(x, z) + 0.04, z], rot: i, scale: [0.85, 1, 1.15], cast: true, merge: true }); bone(K, bn, [[x, hg(x, z) + r * 0.6, z, 0.06], [x - 0.04, r * 1.9 + 0.12, z, 0.045], [x - 0.12, r * 2.6 + 0.2, z, 0.012]], 0.5); } yield;
        for (const [x, z, a, l] of [[-1.7, -1.75, 0.5, 0.75], [3.6, -1.9, 2.5, 0.9], [4.7, -2.6, 1.2, 1.1], [-3.2, -1.6, 2.2, 0.6]]) { const dx = Math.cos(a) * l / 2, dz = Math.sin(a) * l / 2; bone(K, bn, [[x - dx, 0.05, z - dz, 0.07], [x - dx * 0.8, 0.055, z - dz * 0.8, 0.045], [x, 0.05, z, 0.036], [x + dx * 0.8, 0.05, z + dz * 0.8, 0.045], [x + dx, 0.045, z + dz, 0.072]]); } yield;
        stones(K, strew(R, 14, { x0: -5, x1: 7, z0: -4.5, z1: 0.3, r: [0.03, 0.24] }), ['#7c5e50', '#6b5046'], 500, hg); yield;
        plants(K, 'dry', { n: 150, x0: -6, x1: 8, z0: -6, z1: 0.4, h: [0.16, 0.34], wide: 0.7, y: hg, seed: 91, tint: [0.42, 0.36, 0.32], dens: (x, z) => sm(0.5, 0.62, fb(x * 0.8, z * 0.8)) }); yield;
        K.haze({ x0: -16, x1: 18, z0: -9, z1: 3, y: 0.08, col: 0xd8a888, col2: 0x8a6050, opacity: 0.35, sc: [0.1, 0.25], v1: [-0.04, 0.01], v2: [-0.07, -0.01], warp: 0.4, lane: 0.35, front: 0.25 });
        K.drift({ n: 80, box: [-6.5, 0.1, -5, 8, 3, 1.5], vel: [0.25, 0.08, 0], sway: [0.3, 0.2, 0.2], swayF: 0.5, size: 0.036, col: 0xffb080, k: 1.2, add: true, alpha: 0.7, tw: 1.6, twK: 0.6 });
      } }
  };
  for (const t in LANDS) { const Q = LANDS[t]; SC.REGIONS['afkHunt' + t] = { name: Q.name, look: Q.look, tint: Q.tint, leaf: Q.leaf, build: function* (K) { yield* Q.build(K); yield* wait(); } }; }

  // ------------------------------------------------------------------ the animals
  // rough, metal: the hide's; sheen [colour, how much]: a gleam toward its edges; shells: layers of fur, comb [x, y, z]: the way it lies (the animal's own frame, head +x);
  // stars: specks that shine; on: what it is laid on ('stone', its top at the file's `up`); chip: what the knife brings off; r: how far to the right of him the camera takes in
  const BEASTS = {
    skin1: { what: 'hare', rough: 0.95, shells: 10, comb: [-0.9, -0.2, 0], on: 'stone', chip: 0xa39c92 },
    skin2: { what: 'boar', rough: 0.9, shells: 12, comb: [-1.2, -0.3, 0], chip: 0x3a2c22 },
    skin3: { what: 'elk', rough: 0.95, shells: 10, comb: [-1, -0.3, 0.1], chip: 0xb99a6c, r: 0.62 },
    skin4: { what: 'bear', rough: 0.9, shells: 14, comb: [-0.8, -0.5, 0.2], chip: 0x2a201a, r: 0.55 },
    skin5: { what: 'marsh drake', rough: 0.5, metal: 0.1, sheen: [0x90c070, 0.12], chip: 0x5c7a34, r: 0.6 },
    skin6: { what: 'crag cat', rough: 0.95, shells: 12, comb: [-0.9, -0.4, 0.1], sheen: [0x90b8f0, 0.16], chip: 0x8494ac, r: 0.55 },
    skin7: { what: 'moor shag', rough: 0.85, shells: 18, comb: [-0.7, -0.8, 0.35], sheen: [0xa060e0, 0.16], chip: 0x4a2c5c, r: 0.55 },
    skin8: { what: 'dune lizard', rough: 0.5, metal: 0.22, chip: 0xd8a838, r: 0.6 },
    skin9: { what: 'rift hound', rough: 0.46, metal: 0.05, sheen: [0x8040ff, 0.32], chip: 0x3a2850, r: 0.5 },
    skin10: { what: 'star stag', rough: 0.9, shells: 9, comb: [-1, -0.3, 0], sheen: [0x6090ff, 0.14], stars: true, chip: 0x5070b0, r: 0.6 },
    skin11: { what: 'height hind', rough: 0.45, metal: 0.05, sheen: [0xb0fff4, 0.2], chip: 0x9adcd0, r: 0.5 },
    skin12: { what: 'wyrm', rough: 0.6, metal: 0.08, sheen: [0xff6040, 0.1], chip: 0x9a2a24, r: 0.75 }
  };
  const ST = {};   // node -> {ok 0 loading | 1 | -1, d, geo, tex {}, pts}
  let NOW = null, told = false;
  function b64(s, Type) { if (Uint8Array.fromBase64) return new Type(Uint8Array.fromBase64(s).buffer); const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Type(u.buffer); }
  function take(node) {
    let p = ST[node]; if (p) { p.n++; return p; }
    p = ST[node] = { node, ok: 0, n: 1, tex: {} }; const art = () => (window.AFKArt || {})['quarry_' + node];
    const come = () => { p.d = art(); p.ok = p.d ? 1 : -1; };
    if (art()) come(); else { const s = document.createElement('script'); s.src = HERE + 'art/quarry/' + node + '.js'; s.async = true; s.onload = come; s.onerror = () => { p.ok = -1; }; document.head.appendChild(s); }
    return p;
  }
  function drop(p) { if (!p || --p.n > 0) return; if (p.geo) p.geo.dispose(); for (const k in p.tex) p.tex[k].dispose(); if (p.ok === 1) delete window.AFKArt['quarry_' + p.node]; delete ST[p.node]; }
  function pic(p, k, srgb) {
    const T = window.THREE, im = new Image(), t = new T.Texture(im); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; p.left++;
    const done = () => { p.left--; }; im.onload = () => { t.needsUpdate = true; done(); }; im.onerror = done; im.src = p.d.tex[k]; return p.tex[k] = t;
  }
  const FN = 'float qh(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }\n';
  // the gleam of scales and sleek hides, the shining specks: added to three's own material
  function gloss(m, B, W) {
    if (!B.sheen && !B.stars) return; const T = window.THREE, sh = B.sheen || [0, 0];
    m.onBeforeCompile = (s) => {
      s.uniforms.qSheen = { value: new T.Color(sh[0]).multiplyScalar(sh[1]) }; s.uniforms.qT = W;
      s.fragmentShader = 'uniform vec3 qSheen; uniform float qT;\n' + FN + s.fragmentShader.replace('#include <opaque_fragment>', [
        'float qE = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5); outgoingLight += qSheen * qE;',
        B.stars ? STAR : '', '#include <opaque_fragment>'].join('\n'));
    };
    m.customProgramCacheKey = () => 'afkQuarry' + (B.stars ? 's' : 'g');
  }
  const STAR = '{ vec2 qp = vMapUv*46.0, qi = floor(qp); float qr = qh(qi+0.7); if (qr > 0.62) { vec2 qo = vec2(qh(qi+3.1), qh(qi+7.7))*0.6+0.2; float qd = length(fract(qp)-qo), qs = 0.05+0.09*qh(qi+1.9); outgoingLight += vec3(0.75, 0.86, 1.0)*smoothstep(qs, qs*0.3, qd)*(0.55+0.45*sin(qT*(0.8+2.0*qh(qi+5.0))+qr*70.0))*step(diffuseColor.b*0.9, diffuseColor.b-diffuseColor.r*0.25+0.004); } }';
  // fur: the hide drawn again and again a little further out, thinner each time, its tips combed over
  function furOf(p, B, W) {
    const T = window.THREE, n = B.shells, sh = B.sheen || [0, 0], m = new T.MeshStandardMaterial({ map: p.tex.col, roughness: 1, metalness: 0, transparent: true, depthWrite: false, name: 'afkQuarry:fur' });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { qN: { value: n }, qL: { value: p.d.fur }, qC: { value: new T.Vector3().fromArray(B.comb) }, qD: { value: p.d.fur > 0.05 ? 210 : 420 }, qSheen: { value: new T.Color(sh[0]).multiplyScalar(sh[1]) }, qT: W });
      s.vertexShader = 'attribute float aF; uniform float qN, qL; uniform vec3 qC; varying float vH, vF;\n' + s.vertexShader.replace('#include <begin_vertex>', [
        'vH = (float(gl_InstanceID)+1.0)/qN; vF = aF; vec3 qn = normalize(normal); vec3 qc = qC-qn*dot(qC, qn);',
        'vec3 transformed = position + (qn*(1.0-0.35*vH) + qc*vH*0.75)*vH*qL*aF;'].join('\n'));
      s.fragmentShader = 'varying float vH, vF; uniform float qD, qT; uniform vec3 qSheen;\n' + FN + s.fragmentShader.replace('#include <map_fragment>', ['#include <map_fragment>',
        'vec2 qp = mat2(0.8, 0.6, -0.6, 0.8)*vMapUv*qD; float qw = max(length(dFdx(qp)), length(dFdy(qp))); qp.x += 0.35*sin(qp.y*0.61)+7.0*qh(vec2(floor(qp.y), 1.3)); vec2 qi = floor(qp), qg = vMapUv*qD*0.27;',
        'float qr = qh(qi), qd = length(fract(qp)-0.5-0.5*(vec2(qh(qi+2.0), qh(qi+4.0))-0.5)), qk = 1.0-vH/(0.35+0.65*qr);',
        'float qa = smoothstep(0.0, 0.25, qk)*smoothstep(0.62, 0.3, qd/max(0.35, sqrt(max(qk, 0.0)))); float qm = pow(1.0-vH, 1.4)*0.75;',
        'vec2 gi = floor(qg), gf = fract(qg); gf = gf*gf*(3.0-2.0*gf); float qt = mix(mix(qh(gi), qh(gi+vec2(1,0)), gf.x), mix(qh(gi+vec2(0,1)), qh(gi+vec2(1,1)), gf.x), gf.y);',
        'float al = mix(qa, qm, smoothstep(0.5, 1.6, qw))*smoothstep(0.02, 0.2, vF); al *= clamp(1.35-vH*(1.7-1.3*qt), 0.0, 1.0); if (al < 0.02) discard;',
        'diffuseColor.a = al; diffuseColor.rgb *= (0.55+0.62*vH)*(0.8+0.4*qt);'].join('\n')).replace('#include <opaque_fragment>', ['float qE = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5); outgoingLight += qSheen * qE * 1.4;', B.stars ? STAR : '', '#include <opaque_fragment>'].join('\n'));
    };
    m.customProgramCacheKey = () => 'afkQuarryFur' + (B.stars ? 's' : '');
    const g = p.geo, im = new T.InstancedMesh(g, m, n), I = new T.Matrix4(); for (let i = 0; i < n; i++) im.setMatrixAt(i, I);
    im.name = 'afkQuarry:fur'; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true; im.renderOrder = 1; return im;
  }
  // a hide already off, rolled up with a thong: its hair outside, the pale leather inside; L long, r thick (metres)
  function roll(p, L, r) {
    const T = window.THREE, G = new T.Group(), turns = 3.6, n = 96, m = 8, th = r / turns * 0.42, out = [[], [], []], ix = [[], [], []], uv = [[], [], []];
    const R = (a) => r * (0.16 + 0.84 * a) + 0.004 * Math.sin(a * 40);
    for (let i = 0; i <= n; i++) { const a = i / n, t = a * turns * 6.2832 + 2.2, c = Math.cos(t), s = Math.sin(t) * 0.88;
      for (let j = 0; j <= m; j++) { const z = (j / m - 0.5) * L * (1 + 0.03 * Math.sin(a * 23)), b = 1 + 0.05 * Math.sin(z * 30 + 1); out[0].push(z, s * R(a) * b, c * R(a) * b); uv[0].push(j / m, a * 1.6); out[1].push(z, s * (R(a) - th), c * (R(a) - th)); uv[1].push(j / m, a); }
      for (const e of [-0.5, 0.5]) { const z = e * L * (1 + 0.03 * Math.sin(a * 23)); out[2].push(z, s * R(a), c * R(a), z, s * (R(a) - th), c * (R(a) - th)); uv[2].push(0, a, 1, a); }
      if (i) { for (let j = 0; j < m; j++) { const b = i * (m + 1) + j, q = b - m - 1; ix[0].push(q, q + 1, b, b, q + 1, b + 1); ix[1].push(q, b, q + 1, b, b + 1, q + 1); } const b = i * 4, q = b - 4; ix[2].push(q, q + 1, b, b, q + 1, b + 1, q + 2, b + 2, q + 3, b + 2, b + 3, q + 3); } }
    const B = BEASTS[p.node], hm = new T.MeshStandardMaterial({ map: p.tex.hide, roughness: B.rough, metalness: B.metal || 0, side: T.DoubleSide, name: 'afkQuarry:roll' }), lm = new T.MeshStandardMaterial({ color: 0xa8845c, roughness: 0.8, side: T.DoubleSide, name: 'afkQuarry:leather' });
    for (let k = 0; k < 3; k++) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(out[k], 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv[k], 2)); g.setIndex(ix[k]); g.computeVertexNormals(); const me = new T.Mesh(g, k ? lm : hm); me.castShadow = me.receiveShadow = true; G.add(me); }
    const cord = new T.MeshStandardMaterial({ color: 0x4a2f1c, roughness: 0.85, name: 'afkQuarry:thong' });
    for (const z of [-0.24, 0.24]) { const g = new T.TorusGeometry(r * 1.02, 0.007, 6, 30); g.rotateY(Math.PI / 2); g.scale(1, 0.9, 1); const me = new T.Mesh(g, cord); me.position.x = z * L; me.castShadow = true; G.add(me); }
    G.name = 'afkQuarry:roll'; G.position.y = r * 0.86; return G;
  }
  // a flat stone, `top` high (metres), under a small animal
  function slab(top, w, d) {
    const T = window.THREE, S = window.DC3D.scenery, b = S.boulder(1, 77, { color: '#6a6355' }), g = b.geometry.clone(), P = g.attributes.position; g.computeBoundingBox(); const q = g.boundingBox;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i) / Math.max(q.max.x, -q.min.x) * w / 2, z = P.getZ(i) / Math.max(q.max.z, -q.min.z) * d / 2, y = P.getY(i) / q.max.y * top * 1.9; P.setXYZ(i, x, Math.min(y, top + 0.006 * Math.sin(x * 17 + z * 9)), z); }
    g.computeVertexNormals(); const m = new T.Mesh(g, b.material); m.castShadow = m.receiveShadow = true; m.name = 'afkQuarry:stone'; m.userData.keepMat = true; return m;
  }
  function create(o) {
    const T = window.THREE, scene = o.scene, W = { value: 0 }, old = [], bad = {}; let want = null, cur = null, next = null, ask = null;
    function* build(s) {
      const p = s.p, B = BEASTS[s.key]; while (p.ok === 0) { if (performance.now() - s.t0 > 15000) break; yield 'wait'; }
      if (p.ok !== 1) { bad[s.key] = true; if (!told) { told = true; console.warn('quarry: no art/quarry/' + s.key + '.js: the old carcass lies there'); } return; }
      const d = p.d; if (!p.geo) {
        const q = b64(d.p, Uint16Array), pos = new Float32Array(q.length), b = d.box; for (let i = 0; i < q.length; i++) { const a = i % 3; pos[i] = b[a] + (b[a + 3] - b[a]) * q[i] / 65535; } yield;
        const g = p.geo = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(b64(d.n, Int8Array), 3, true)); g.setAttribute('uv', new T.BufferAttribute(b64(d.uv, Uint16Array), 2, true)); g.setIndex(new T.BufferAttribute(b64(d.i, Uint16Array), 1));
        if (d.f) g.setAttribute('aF', new T.BufferAttribute(b64(d.f, Uint8Array), 1, true)); g.computeBoundingSphere(); yield; p.left = 0; for (const k in d.tex) pic(p, k, k !== 'nrm'); if (p.tex.hide) p.tex.hide.wrapS = p.tex.hide.wrapT = T.MirroredRepeatWrapping;
      } yield;
      const m = new T.MeshStandardMaterial({ map: p.tex.col, normalMap: p.tex.nrm, roughness: B.rough, metalness: B.metal || 0, name: 'afkQuarry:' + B.what }); gloss(m, B, W);
      const G = s.root, A = new T.Group(), me = new T.Mesh(p.geo, m); me.name = 'afkQuarry:' + B.what; me.castShadow = me.receiveShadow = true; A.add(me); if (d.f && B.shells) A.add(furOf(p, B, W));
      A.scale.setScalar(U); A.rotation.y = d.at[0]; A.position.set(d.at[1], (d.up || 0) * U, d.at[2]); G.add(A); s.animal = A; yield;
      if (B.on === 'stone' && d.up) { const st = slab(d.up + 0.004, (d.box[3] - d.box[0]) * 1.12, (d.box[5] - d.box[2]) * 1.25); st.scale.setScalar(U); st.rotation.y = d.at[0]; st.position.set(d.at[1], 0, d.at[2]); G.add(st); yield; }
      if (p.tex.hide) { const r = roll(p, 0.5, 0.085); r.position.multiplyScalar(U); r.scale.setScalar(U); r.position.x = ROLL.x; r.position.z = ROLL.z; r.rotation.y = ROLL.yaw; G.add(r); yield; }
      // (its points as they lie, for the knife and the hand)
      G.updateMatrixWorld(true); const v = new T.Vector3(), P = p.geo.attributes.position, n = P.count, L = []; for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(A.matrixWorld); if (Math.hypot(v.x - KNIFE.x, v.z - KNIFE.z) < 1.1) L.push([v.x, v.y, v.z]); } s.pts = L;
      G.traverse((x) => { if (x.isMesh) s.tris += (x.geometry.index ? x.geometry.index.count : x.geometry.attributes.position.count) / 3 * (x.isInstancedMesh ? x.count : 1); });
      while (p.left > 0) yield 'wait'; s.pics = Object.keys(p.tex).map((k) => p.tex[k]);
    }
    function free(s) { if (!s) return; if (s.root.parent) s.root.parent.remove(s.root); s.root.traverse((m) => { if (!m.isMesh) return; if (m.isInstancedMesh) m.dispose(); if (m.geometry !== s.p.geo) m.geometry.dispose(); if (!m.userData.keepMat) m.material.dispose(); }); s.it = null; drop(s.p); }
    function set(key) {
      ask = key; key = key && BEASTS[key] && !bad[key] ? key : null; if (key === want) return; want = key; if (next) { free(next); next = null; }
      if (!key) { free(cur); cur = null; return; }
      if (!cur || cur.key !== key) { next = { key, p: take(key), root: new T.Group(), tris: 0, ms: 0, top: 0, t0: performance.now() }; next.root.name = 'afkQuarry:' + key; next.it = build(next); }
    }
    function work(R, cam, busy) {
      const s = next; if (!s || busy && cur) return; const t0 = performance.now(), P = window.AFKPics; let r;
      if (s.it) {
        try { do { const t1 = performance.now(); r = s.it.next(); s.top = Math.max(s.top, performance.now() - t1); } while (!r.done && r.value !== 'wait' && performance.now() - t0 < 5); if (r.done) s.it = null; } catch (e) { console.warn('quarry: ' + (e && e.stack || e)); s.it = null; bad[s.key] = true; }
        s.ms += performance.now() - t0; if (bad[s.key]) { free(s); next = null; free(cur); cur = null; } return;
      }
      if (!s.asked) { s.asked = true; try { s.wait = Array.from(R.compile(s.root, cam, scene)); } catch (e) { s.wait = []; } s.askT = performance.now(); return; }
      if (P && t0 - s.askT < 8000) { const a = P.send(R, s.pics), b = P.linked(R, s.wait); if (!a || !b) return; }
      s.readyMs = Math.round(performance.now() - s.t0); if (cur) { scene.remove(cur.root); old.push(cur); } cur = s; next = null; scene.add(s.root); s.root.visible = false;
    }
    const Me = {
      set, get pending() { return !!next; }, failed: (k) => !!bad[k], lie: () => cur && !next ? cur.pts : null,
      frame(dt, v) { W.value += dt; if (old.length) free(old.shift()); work(v.R, v.cam, v.busy && v.busy()); if (cur) cur.root.visible = !!v.shown; },
      info() { const s = cur || next; return s || ask ? { beast: s ? s.key : ask, what: s ? BEASTS[s.key].what : null, want, shown: !!(cur && cur.root.visible), building: !!next, fallback: !!bad[ask], tris: s ? Math.round(s.tris) : 0, ms: s ? Math.round(s.ms) : 0, step: s ? +s.top.toFixed(1) : 0, readyMs: s ? s.readyMs || 0 : 0 } : null; },
      dispose() { set(null); old.forEach(free); old.length = 0; if (NOW === Me) NOW = null; }
    };
    NOW = Me; return Me;
  }
  const ROLL = { x: 0.27, z: 0.36, yaw: 0.35 };
  window.AFKQuarry = { create, LANDS, BEASTS, KNIFE, region: (t) => LANDS[t] ? 'afkHunt' + t : 'afkHunt', light: (t) => LANDS[t] && LANDS[t].light, chip: (t) => BEASTS['skin' + t] && BEASTS['skin' + t].chip, wide: (t) => BEASTS['skin' + t] && BEASTS['skin' + t].r || 0.45, pending: () => !!(NOW && NOW.pending), lie: () => NOW && NOW.lie() };
})();
