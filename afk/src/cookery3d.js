/* ==========================================================================
 * DEPTHCRAWL AFK - cookery3d.js  (two of the trades' places: the kitchen and the alchemist's still room)
 * ==========================================================================
 * One classic script; it adds two regions to scenery3d.js (loaded before it): DCScenery3D.REGIONS.afkKitchen ('The Kitchen', cooking) and
 * .afkStill ('The Still Room', alchemy), made the way workshops3d.js makes the joiner's shop, with its tools (AFKWorkshops.kit). No rules.
 *
 *   AFKCookery.set(trade | null, tier, kind)   scene3d.js says what is worked (null: another place is shown); kind: the recipe's (food, dish; pot, might,
 *                                              guard, swift; none: food, pot). The fish on the boards is the tier's, in its own shape and colours; the
 *                                              flasks hold the draught of that kind, the demijohn, the vials and the heap on the bench are the tier's herb
 *   AFKCookery.hold(trade, piece, house)       each frame of a hero at either trade (work3d.js): what is in the pan or the mortar he holds (in the house: the mortar)
 *   AFKCookery.KITCHEN, .home, .gone                  the kitchen's pieces and stuffs, for the hearth of the hero's own house (house_hearth3d.js)
 *   AFKCookery.STILL                          the still room's pieces, vault and glass, for the hero's own (house_still3d.js)
 *   AFKCookery.info()                          (tests) { shop, tier, kind, dyed, main, herb, held }
 *
 * The rooms, in metres (a man is 1.75; the group is scaled U; x to the right, +z toward us; the back wall at ZB). The hero stands at x 0.8; the
 * points of contact are work3d's (STATION): the pan lies at PAN_Y over the coals, the mortar's foot at BENCH_Y. The range and the bench have frames of
 * their own: the contact at 0, 0; +x the hero's left (away from us), +z ahead of him (to the right in the picture).
 * On a phone the wall is seen from x -2.4 to 3.8 and, under the cards, up to about 1.4 m: the fires, the still and the demijohns stand there.
 * Lights: the four pooled ones (K.light), no more. Surfaces: wood, plaster, leather; stone, brick and tile are cut one by one from the plaster's grain.
 * ========================================================================== */
(function () {
  'use strict';
  const SC = window.DCScenery3D, KIT = window.AFKWorkshops && window.AFKWorkshops.kit; if (!SC || !KIT) return;
  const { tex, sm, bell, clamp, ramp, taper, shade, sunbeam, calls, settle, surfaces, parts, windowFrame, view, hills, bracketLamp } = KIT;
  const U = 0.86 / 1.75, PI = Math.PI, ZB = -4.2, X0 = -7.0, X1 = 9.4, H = 3.0, YAW = PI / 2 - 0.42;
  const RANGE = [0.78 / U, 0.12 / U], BENCH = [0.67 / U, -0.04 / U], PAN_Y = 1.172, BENCH_Y = 0.785;
  const local = (at, x, z) => { const c = Math.cos(YAW), s = Math.sin(YAW); return [at[0] + x * c + z * s, at[1] - x * s + z * c]; };

  // ---- what is worked: the colours are the icons'
  const HERB = ['#5fae3c', '#7a5638', '#8fae78', '#c4cae8', '#b8281c', '#4a5ad0', '#7b5c93', '#e0a024', '#4a2a5c', '#5a7a22', '#a0dccb', '#b34a44'];
  const DRAUGHT = { pot: ['#a80c08', '#b8140c', '#9c0a0a', '#c01410', '#8c0808', '#b0201a', '#b81c14', '#a8160c', '#7c0a10', '#a0101c', '#b0140e', '#c00818'], might: ['#e0641c', '#d84a10', '#f07818', '#c83c0c', '#e04010', '#c8300c', '#d8500c', '#b84c10', '#c04414', '#f06018', '#e85820', '#e04420'],
    guard: ['#1c2f9c', '#1a4a90', '#1a54a8', '#2040a8', '#2c2c80', '#28449c', '#3034a0', '#2438b0', '#2a2490', '#1c2c88', '#2060a0', '#3838a8'], swift: ['#c4c8cc', '#b0b6bc', '#a8bccc', '#c8dce8', '#b8b0b4', '#c0c8d8', '#b8b0cc', '#dcd4b4', '#a8a0b8', '#a8b4d0', '#bcdcd8', '#d4bcbc'] };
  // the fish: length and height in metres; back, side, belly, fin; bend (an eel), ray, spots or bars
  const FISH = [
    { l: 0.2, h: 0.046, c: ['#4e6272', '#b4c0c8', '#e8eae6', '#8a98a0'] }, { l: 0.32, h: 0.08, c: ['#5c4430', '#b07c60', '#dcc4a8', '#a0603c'], spot: '#2c1c14' }, { l: 0.4, h: 0.074, c: ['#3e5030', '#8a9860', '#d0d0b0', '#8c6838'], bar: '#c0c488' },
    { l: 0.52, h: 0.036, c: ['#1c2016', '#3c4030', '#787458', '#2a2c20'], bend: 0.075 }, { l: 0.31, h: 0.115, c: ['#122030', '#2c4258', '#5c7084', '#101a26'] }, { l: 0.35, h: 0.105, c: ['#566270', '#94a0ac', '#c8ced2', '#66727e'], bar: '#dce8f0' },
    { l: 0.32, h: 0.3, c: ['#3c2454', '#604080', '#a890bc', '#48305c'], ray: true }, { l: 0.29, h: 0.108, c: ['#d06c10', '#f0a020', '#f8d880', '#e86c10'] }, { l: 0.4, h: 0.068, c: ['#28183c', '#5c3a84', '#a898bc', '#3c2458'] },
    { l: 0.34, h: 0.1, c: ['#0e1a3a', '#264070', '#6c84ac', '#142248'], spot: '#dce8ff' }, { l: 0.31, h: 0.1, c: ['#58b8a8', '#a0e4d8', '#e8f8f2', '#80d0c4'] }, { l: 0.31, h: 0.115, c: ['#841414', '#c83428', '#eca088', '#a01c18'] }];
  const DEF = { cooking: 'food', alchemy: 'pot' }, NAME = { cooking: 'kitchen', alchemy: 'stillroom' };
  let NOW = { trade: null, tier: 1, kind: 'food' }, LIVE = null, HELD = { off: null, key: '', g: null };

  // a fish lying on its side, its back to +z, its head to -x, on y = 0; cooked: browned, barred by the gridiron
  function fishGeo(T, s, cooked) {
    const P = [], C = [], I = [], col = (h) => new T.Color(h), K = s.c.map((c) => { c = col(c); return c.setRGB(Math.pow(c.r, 1.25), Math.pow(c.g, 1.25), Math.pow(c.b, 1.25)); }), brown = col('#7a4418'), burnt = col('#1c0e06'), q = new T.Color(), spot = col(s.spot || s.bar || '#000000');
    const paint = (c, u, v, side) => { q.copy(c); if (cooked) { q.lerp(brown, 0.36); const b = Math.sin((u * 1.0 + v * 0.35) * 46); if (side && u > 0.24 && u < 0.86) q.lerp(burnt, 0.8 * sm(0.55, 0.85, b)); } C.push(q.r, q.g, q.b); };
    const L = s.l, ox = (u) => (u - 0.5) * L * (s.bend ? 0.62 : 1), oz = (u) => s.bend ? s.bend * Math.sin(u * PI * 2.1 + 0.4) : 0;
    const sheet = (nu, nv, f, flip) => { const o = P.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const r = f(i / nu, j / nv); P.push(r[0], r[1], r[2]); const e = r[3]; q.copy(e); if (cooked) q.lerp(brown, 0.5); const k = r[4] == null ? 1 : r[4]; C.push(q.r * k, q.g * k, q.b * k); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * (nu + 1) + i, b = a + nu + 1; flip ? I.push(a, a + 1, b, a + 1, b + 1, b) : I.push(a, b, a + 1, a + 1, b, b + 1); } };
    if (s.ray) {   // (a ray lies flat: a rounded diamond, thick along its middle, a thin tail)
      const nr = 14, na = 44, R = s.h / 2, o = P.length / 3, th = 0.028;
      for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) { const a = j / na * PI * 2, r = i / nr, c = Math.cos(a), n = Math.sin(a), d = 1 / Math.pow(Math.pow(Math.abs(c), 1.35) + Math.pow(Math.abs(n), 1.35), 1 / 1.35), x = c * d * r * R * 0.86, z = n * d * r * R; const y = th * Math.pow(1 - r, 0.8) * (0.75 + 0.5 * bell(z, 0, 0.05)) + 0.004 + 0.008 * Math.sin(a * 5 + 1) * r * r * r + 0.007 * r * r * r; P.push(x, y, z); q.copy(K[0]).lerp(K[1], sm(0.1, 0.8, r) * (0.75 + 0.25 * Math.sin(x * 160) * Math.sin(z * 150))).lerp(K[2], 0.7 * sm(0.88, 1, r)); const base = q.clone(); paint(base, x / 0.3 + 0.5, z / 0.3, true); }
      for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) { const a = o + i * (na + 1) + j, b = a + na + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
      sheet(18, 4, (u, v) => [R * 0.8 + u * 0.15, 0.004 + 0.008 * Math.sin(v * PI) * (1 - u), (v - 0.5) * 0.02 * (1 - 0.9 * u) + 0.03 * Math.sin(u * 2.4), K[0]], true);
    } else {
      const nu = 40, nv = 26, o = P.length / 3, hh = (u) => { const w = Math.pow(Math.max(0, Math.sin(PI * Math.pow(u * 0.94 + 0.012, 0.66))), 0.72); return s.h / 2 * Math.max(w * (s.bend ? 1 - 0.35 * u : 1), 0.2 * sm(0, 0.05, u) + 0.05); }, th = s.bend ? 0.95 : 0.5;
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
        const u = i / nu, a = j / nv * PI * 2, h = hh(u) * (u > 0.96 ? 0.92 : 1), cz = Math.cos(a), cy = Math.sin(a), t = h * th; P.push(ox(u * 0.84), Math.max(0.001, t * 0.8 + cy * t), oz(u * 0.84) + cz * h);
        const k = cz * 0.5 + 0.5; q.copy(K[2]).lerp(K[1], sm(0.12, 0.42, k)).lerp(K[0], sm(0.6, 0.92, k)); const e = u * L * 0.84;
        const sc = 0.5 + 0.5 * Math.sin(e * 560 + (Math.round(cz * h * 300) % 2) * PI) * Math.cos(cz * h * 900); q.multiplyScalar(u > 0.24 ? 0.8 + 0.34 * sc : 0.96);
        if (s.spot && u > 0.2) { const n = Math.sin(e * 210 + 3 * Math.sin(cz * h * 120)) * Math.sin(cz * h * 260 + 2 * Math.sin(e * 90)); q.lerp(spot, sm(0.55, 0.8, n) * sm(0.35, 0.6, k)); } if (s.bar && u > 0.24) q.lerp(spot, 0.4 * sm(0.45, 0.9, Math.sin(e * 120 + cz * 1.2)) * sm(0.2, 0.5, k));
        q.multiplyScalar(1 - 0.6 * bell(u, 0.235 - 0.045 * cz * cz, 0.011)); if (Math.abs(cz) < 0.35) q.multiplyScalar(1 - 0.5 * (1 - sm(0.03, 0.075, u)) * bell(cz, -0.2, 0.12)); const base = q.clone(); paint(base, u, cz, true);
      }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = o + i * (nv + 1) + j, b = a + nv + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
      const xt = ox(0.82), zt = oz(0.84), y = s.h * th * 0.4, mid = (p) => hh(p) * th * 0.8, ray = (v) => 0.72 + 0.4 * Math.abs(Math.sin(v * 31));
      if (!s.bend) sheet(8, 14, (u, v) => { const w = v * 2 - 1, r = s.h * (0.34 + 0.32 * Math.abs(w)); return [xt + u * r * 1.05, mid(0.97) * (1 - 0.6 * u) + 0.002, zt + w * (s.h * 0.1 + u * s.h * 0.44), K[3], ray(v)]; });
      sheet(18, 3, (u, v) => { const p = s.bend ? 0.2 + u * 0.8 : 0.36 + u * 0.3, r = s.h * (s.bend ? 0.2 : 0.3) * Math.pow(Math.sin(PI * Math.pow(clamp(u * 0.94 + 0.05), 0.6)), 0.7); return [ox(p * 0.84) + v * r * 0.5, mid(p) * (1 - 0.6 * v) + 0.001, oz(p * 0.84) + hh(p) * 0.93 + v * r, K[3], ray(u)]; }, true);
      if (!s.bend) { sheet(8, 3, (u, v) => { const p = 0.62 + u * 0.16, r = s.h * 0.24 * (1 - 0.6 * u); return [ox(p * 0.84) + v * r * 0.7, mid(p) * (1 - 0.6 * v) + 0.001, -hh(p) * 0.93 - v * r, K[3], ray(u)]; }); sheet(7, 5, (u, v) => [ox(0.23) + u * s.h * 0.42, y * 2.05 - u * u * s.h * 0.1 + 0.003, -s.h * 0.1 + (v - 0.5) * s.h * (0.07 + 0.24 * u) - u * s.h * 0.08, K[3], ray(v) * 0.9], true); }
      // the eye: a pale ring, a dark middle
      for (const [r, c, dy] of [[0.085, cooked ? '#d8d0c0' : '#d8c890', 0], [0.055, '#050506', 0.35]]) { const e = Math.max(s.h, 0.05) * r, g = new T.SphereGeometry(e, 10, 7), p = g.attributes.position, b = P.length / 3, ey = hh(0.1) * th * 1.66; q.set(c); for (let i = 0; i < p.count; i++) { P.push(ox(0.085) + p.getX(i), ey + p.getY(i) * 0.6 + dy * e, oz(0.085) + hh(0.1) * 0.3 + p.getZ(i)); C.push(q.r, q.g, q.b); } for (const n of g.index.array) I.push(b + n); g.dispose(); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  let FM = null; const fishMat = (T) => FM || (FM = new T.MeshStandardMaterial({ color: 0x969696, vertexColors: true, roughness: 0.46, metalness: 0, side: T.DoubleSide }), FM.userData.keep = true, FM.name = 'cookery:fish', FM);

  // (the scene's lights are strong and near: the icons' colours, deeper)
  const deep = (c) => c.setRGB(Math.pow(c.r, 1.45), Math.pow(c.g, 1.45), Math.pow(c.b, 1.45));
  function dye() {
    if (!LIVE || NAME[NOW.trade] !== LIVE.name) return; const t = NOW.tier - 1, key = NOW.tier + NOW.kind; if (LIVE.dyed === key) return; LIVE.dyed = key;
    const herb = deep(new LIVE.T.Color(HERB[t])), main = deep(new LIVE.T.Color((DRAUGHT[NOW.kind] || DRAUGHT.pot)[t]));
    LIVE.mats.forEach(([m, of, k, e]) => { const c = of === 'herb' ? herb : main; m.color.copy(c).multiplyScalar(k); if (e) m.emissive.copy(c).multiplyScalar(e); });
    if (LIVE.fish.length && LIVE.ft !== t) { LIVE.ft = t; const g = fishGeo(LIVE.T, FISH[t]); LIVE.fish.forEach((m, i) => { const q = m.userData.lie, F = FISH[t], s = Math.min(1, q[4] / F.l), h = (F.h + (F.bend || 0)) * 1.18 * s, n = Math.max(1, Math.min(3, Math.floor(q[5] / h))), o = (m.userData.k - (n - 1) / 2) * h; if (!i) m.geometry.dispose(); m.geometry = g; m.visible = m.userData.k < n; m.scale.setScalar(s); m.position.set(q[0] + Math.sin(q[3]) * o, q[1], q[2] + Math.cos(q[3]) * o); m.rotation.y = q[3] + (m.userData.k - 1) * 0.07; m.updateMatrixWorld(true); }); }
  }
  function set(trade, tier, kind) { if (!trade || !NAME[trade]) { LIVE = null; NOW.trade = null; return; } NOW = { trade, tier: Math.max(1, Math.min(12, tier | 0 || 1)), kind: kind || DEF[trade] }; dye(); }
  // what lies in the pan (its floor 4.5 cm down, tilted as the art is) or in the mortar: in the art's own frame, metres
  function hold(trade, off, house) {
    const on = off && off.art && (!house || trade === 'alchemy') && NAME[trade], key = on ? trade + NOW.tier + NOW.kind : ''; if (!on || NOW.trade !== trade) { if (HELD.g && HELD.g.parent) HELD.g.parent.remove(HELD.g); HELD.key = ''; return; }
    if (HELD.key !== key) {
      const T = window.THREE, g = new T.Group(), t = NOW.tier - 1; if (HELD.g) { if (HELD.g.parent) HELD.g.parent.remove(HELD.g); HELD.g.traverse((m) => { if (m.geometry) m.geometry.dispose(); }); } HELD.g = g; HELD.key = key; g.name = 'cookery:held';
      const add = (geo) => { const m = new T.Mesh(geo, fishMat(T)); m.receiveShadow = true; g.add(m); return m; }, disc = (r, c, n) => { const h = deep(new T.Color(c)), q = new T.CircleGeometry(r, 26, 0, PI * 2).rotateX(-PI / 2), C = []; for (let i = 0; i < q.attributes.position.count; i++) { const k = 0.8 + 0.3 * Math.sin(i * n); C.push(h.r * k, h.g * k, h.b * k); } q.setAttribute('color', new T.Float32BufferAttribute(C, 3)); return q; };
      const leaf = (x, y, z, l, ry, c) => { const p = new T.PlaneGeometry(l * 0.5, l, 2, 3).rotateX(-PI / 2), h = deep(new T.Color(c)), C = [], A = p.attributes.position; for (let i = 0; i < A.count; i++) { const v = A.getZ(i) / l; A.setX(i, A.getX(i) * Math.max(0.05, Math.cos(v * 3))); A.setY(i, Math.abs(A.getX(i)) * 0.4 + 0.005 * Math.cos(v * 4)); const k = 0.7 + 0.5 * Math.abs(v); C.push(h.r * k, h.g * k, h.b * k); } p.setAttribute('color', new T.Float32BufferAttribute(C, 3)); p.computeVertexNormals(); const m = add(p); m.position.set(x, y, z); m.rotation.y = ry; };
      if (trade === 'cooking') {
        const dish = NOW.kind === 'dish'; add(disc(0.112, dish ? '#a8742c' : '#4a2a10', 5)).position.y = 0.001; const f = add(fishGeo(T, FISH[t], true)), s = Math.min(1.15, 0.225 / (FISH[t].l * (FISH[t].bend ? 0.62 : 1))); f.scale.set(s, s * 1.15, s); f.position.set(0, 0.004, 0); f.rotation.y = 0.7;
        for (let i = 0; i < (dish ? 12 : 5); i++) { const a = i * 2.4 + 0.6, r = 0.045 + 0.035 * ((i * 7) % 5) / 5; leaf(Math.cos(a) * r, 0.012 + (dish ? 0.02 * (i % 2) : 0), Math.sin(a) * r, 0.03, a * 3, dish ? HERB[t] : '#5a7a2c'); }
        g.position.set(0.05, 0.3, 0); g.rotation.z = PI / 2 + 0.15;   // (up in the pan: -x of the art)
      } else { add(disc(0.064, HERB[t], 3)); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.02 + 0.036 * ((i * 5) % 7) / 7; leaf(Math.cos(a) * r, 0.004 + 0.004 * (i % 3), Math.sin(a) * r, 0.036, a * 2, HERB[t]); } g.position.set(0, 0.066, 0); }
    }
    if (HELD.g.parent !== off.g) off.g.add(HELD.g);
  }

  // ---- cut stone, brick and tile: a face with its four edges broken, looking along +z (10 triangles); lying: rx -PI / 2
  function chip(B, m, w, h, x, y, z, k, o) {
    const T = B.T, e = o && o.e || 0.012, a = w / 2, b = h / 2, P = [], N = [], I = [], q = Math.SQRT1_2, quad = (p, n) => { const i = P.length / 3; p.forEach((v) => { P.push(v[0], v[1], v[2]); N.push(n[0], n[1], n[2]); }); I.push(i, i + 1, i + 2, i, i + 2, i + 3); };
    quad([[-a + e, -b + e, 0], [a - e, -b + e, 0], [a - e, b - e, 0], [-a + e, b - e, 0]], [0, 0, 1]); quad([[-a, -b, -e], [a, -b, -e], [a - e, -b + e, 0], [-a + e, -b + e, 0]], [0, -q, q]); quad([[a, -b, -e], [a, b, -e], [a - e, b - e, 0], [a - e, -b + e, 0]], [q, 0, q]); quad([[a, b, -e], [-a, b, -e], [-a + e, b - e, 0], [a - e, b - e, 0]], [0, q, q]); quad([[-a, b, -e], [-a, -b, -e], [-a + e, -b + e, 0], [-a + e, b - e, 0]], [-q, 0, q]);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I); B.geo(m, g, x, y, z, o && o.rx || 0, o && o.ry || 0, o && o.rz || 0, null, { box: true, col: k, ao: o && o.ao });
  }
  // a brick face w x h in its own plane (x -w/2 .. w/2, y 0 .. h), arched openings [middle, half width, spring] left out and turned over with brick on edge
  const BRICK = (B) => { const k = 0.7 + B.R() * 0.5, u = B.R(); return [k, k * (0.86 + 0.2 * u), k * (0.8 + 0.3 * u)]; };
  function brickwork(B, w, h, arches, ao) {
    const T = B.T, A = arches || [], ch = h / Math.round(h / 0.068), sh = new T.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, h); sh.lineTo(-w / 2, h); sh.closePath();
    for (const [c, a, s] of A) { const p = new T.Path(); p.moveTo(c - a, 0.001); p.lineTo(c - a, s); p.absarc(c, s, a, PI, 0, true); p.lineTo(c + a, 0.001); p.closePath(); sh.holes.push(p); } B.geo('mortar', new T.ShapeGeometry(sh, 10), 0, 0, -0.008, 0, 0, 0, null, { box: true });
    for (let j = 0; j * ch < h - 0.01; j++) { const y = (j + 0.5) * ch, L = 0.205, cut = A.map(([c, a, s]) => { const v = y - s, r = a + (v > -0.03 ? 0.092 : 0); return v < 0 ? [c - r, c + r] : v < r ? [c - Math.sqrt(r * r - v * v), c + Math.sqrt(r * r - v * v)] : null; }).filter(Boolean);
      for (let x = -w / 2 - (j % 2) * L / 2; x < w / 2; x += L) { let seg = [[Math.max(-w / 2, x), Math.min(w / 2, x + L)]]; for (const [a, b] of cut) seg = seg.flatMap(([p, q]) => [[p, Math.min(q, a)], [Math.max(p, b), q]]); for (const [p, q] of seg) if (q - p > 0.025) chip(B, 'brick', q - p - 0.009, ch - 0.009, (p + q) / 2, y, 0, BRICK(B), { e: 0.006, ao: ao ? () => ao((p + q) / 2, y) : null }); } }
    for (const [c, a, s] of A) { const n = Math.round(PI * (a + 0.045) / 0.066); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * PI, r = a + 0.046; B.box('brick', 0.092, PI * r / n - 0.009, 0.05, c + Math.cos(t) * r, s + Math.sin(t) * r, -0.021, 0, 0, t, { col: BRICK(B) }); } }
  }
  // flames: upright cards [x, y, z, w, h], the fire worked out in the shader
  function flames(T, L, name) {
    const g = new T.BufferGeometry(), P = [], A = [], I = []; L.forEach((f, n) => { const k = n * 4; for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { P.push(f[0] + x * f[3], f[1] + y * f[4], f[2]); A.push(x + 0.5, y, n * 3.7); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); });
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aF', new T.Float32BufferAttribute(A, 3)); g.setIndex(I);
    const m = new T.ShaderMaterial({ uniforms: { uT: { value: 0 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
      vertexShader: 'attribute vec3 aF; varying vec3 vF; void main(){ vF = aF; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); }',
      fragmentShader: 'uniform float uT; varying vec3 vF; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f); return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + vec2(1,1)), f.x), f.y); }'
        + ' void main(){ float y = vF.y, t = uT*1.5 + vF.z; vec2 q = vec2(vF.x*3.2 + vF.z, y*2.4 - t*1.6); float a = n(q)*0.6 + n(q*2.3 + 5.0)*0.28 + n(q*4.9)*0.12; float x = (vF.x - 0.5)*2.0 + (n(vec2(vF.z, y*1.7 - t)) - 0.5)*0.9*y;'
        + ' float b = (1.0 - x*x*(1.0 + 3.0*y))*(1.0 - y); float f = smoothstep(0.28, 0.95, b*0.95 + a*0.72 - 0.22 - y*0.25)*smoothstep(0.0, 0.1, y + 0.03); vec3 c = mix(vec3(0.9, 0.16, 0.02), vec3(1.0, 0.62, 0.2), smoothstep(0.25, 0.95, f)); gl_FragColor = vec4(c*f*0.85, 1.0); }' });
    const me = new T.Mesh(g, m); me.name = name; me.renderOrder = 3; return me;
  }
  const coals = (B, x, y, z, w, d, n, hot) => { for (let i = 0; i < n; i++) { const a = B.R() * 6.28, q = Math.sqrt(B.R()), k = 0.45 + 0.9 * B.R(); B.geo(B.R() < hot ? 'ember' : 'coal', new B.T.IcosahedronGeometry(0.017 + B.R() * 0.02, 0), x + Math.cos(a) * q * w, y + 0.012 + (1 - q) * 0.05, z + Math.sin(a) * q * d, B.R() * 6, B.R() * 6, 0, null, { col: [k, k * 0.8, k * 0.6] }); } };
  const billet = (B, x, y, z, l, r, ry, rz) => { B.cyl('bark', r * 0.9, r, l, x, y, z, 0, ry, PI / 2 + (rz || 0), { seg: 10 }); };
  // (the pictures of the surfaces at half their size: the rooms are seen from eight metres and must not come later than the woods they replace)
  const half = (K) => { const k = Object.create(K); k.surface = (n, o) => K.surface(n + '@2', o); return k; };
  const like = (M, T, n, of, c, s, o) => { const m = M[of].m.clone(); m.color.setRGB(...c); if (o) Object.assign(m, o); m.name = n; M[n] = { m, s: s || M[of].s }; return m; };

  // ================================================================== the kitchen
  // (how much of the hearth's fire, of the window's light reaches a spot)
  const HX = 2.75, HZ = ZB, KX = 5.5, KY = 1.62, KW = 1.5, KH = 1.1, RT = 0.84;
  const lightK = (x, z) => 0.62 + 0.42 * bell(x, 2.3, 2.6) * bell(z, -1.6, 2.6) + 0.4 * bell(x, KX - 0.6, 2.0) * bell(z, -2.4, 2.0) + 0.2 * bell(x, -1.6, 1.8) * bell(z, -3.2, 1.6);
  // glazed tiles on the wall at zb to the height of a table, cream with a green one here and there; skip: [[from, to]] left out; fine: a green lozenge in every fourth, a border under the rail
  function* tiles(B, x0, x1, zb, skip, wao, fine) {
    const s = 0.163; for (let i = 0, x = x0; x < x1 - 0.02; x += s, i++) { if (skip.some(([a, b]) => x > a && x < b)) continue; for (let j = 0; j < 6; j++) { const k = (0.82 + B.R() * 0.26) * wao(x, j * s) * ramp((j + 1) / 3, 0.62), g = j === 5 || (fine ? j === 0 : (i + j) % 4 === 0 && j % 2 === 0), z = zb + 0.02 + B.R() * 0.003; chip(B, g ? 'tileg' : 'tile', s - 0.007, s - 0.007, x + s / 2, (j + 0.5) * s, z, [k, k * (0.97 + 0.04 * B.R()), k * (0.93 + 0.08 * B.R())], { e: 0.007 }); if (fine && !g && (i + j) % 2 === 0) chip(B, 'tileg', 0.066, 0.066, x + s / 2, (j + 0.5) * s, z + 0.004, [k, k, k], { e: 0.003, rz: PI / 4 }); } if (i % 26 === 25) yield; }
  }
  // square red clay tiles, trodden pale before the range, dark along the walls; fine: laid in cream and green squares among the red
  function* cotto(B, x0, x1, zb, z1, lk, fine) {
    const f = 0.33; let n = 0; for (let z = zb; z < z1; z += f) { const o = fine ? 0 : (n % 2) * f / 2; for (let x = x0 - o, i = 0; x < x1; x += f, i++) { const cx = x + f / 2, cz = z + f / 2, k = lk(cx, cz) * ramp((cz - zb) / 1.2, 0.5) * (0.76 + B.R() * 0.4) * (1 + 0.16 * bell(cx, 0.9, 1.0) * bell(cz, 0.4, 0.9)), u = B.R(), c = fine && (n + i) % 2 === 0; chip(B, c ? 'tilef' : 'cotto', f - 0.012, f - 0.012, cx, (B.R() - 0.5) * 0.004, cz, [k, k * (0.88 + 0.2 * u), k * (0.84 + 0.26 * u)], { rx: -PI / 2 + (B.R() - 0.5) * 0.008, e: 0.009 }); if (c && i % 2 === 0) chip(B, 'tilefg', 0.13, 0.13, cx, 0.004, cz, [k * 1.3, k * 1.3, k * 1.3], { rx: -PI / 2, rz: PI / 4, e: 0.004 }); } if (++n % 4 === 0) yield; }
  }
  function* kitchenShell(B) {
    const wao = (x, y) => (0.4 + 0.6 * lightK(x, ZB + 0.8)) * (1 - 0.34 * sm(1.9, 3.0, y)) * (1 - 0.3 * bell(x, HX, 1.0) * sm(1.4, 2.6, y));
    B.face('plaster', { to: '+z', a0: X0, a1: X1, b0: 0.98, b1: H, at: ZB, holes: [[KX - KW / 2, KX + KW / 2, KY - KH / 2, KY + KH / 2]], ao: wao }); B.face('plaster', { to: '+x', a0: ZB, a1: 5, b0: 0, b1: H, at: X0, ao: () => 0.55 }); B.face('plaster', { to: '-x', a0: ZB, a1: 5, b0: 0, b1: H, at: X1, ao: () => 0.6 }); yield;
    // glazed tiles to the height of a table, cream with a green one here and there, under a rail of oak
    B.face('mortar', { to: '+z', a0: X0, a1: X1, b0: 0, b1: 0.98, at: ZB + 0.006, ao: wao }); yield* tiles(B, X0, X1, ZB, [[HX - 1.1, HX + 0.9]], wao);
    B.box('oak', X1 - X0, 0.07, 0.07, (X0 + X1) / 2, 1.01, ZB + 0.04); yield;
    // the floor: square red clay tiles, trodden pale before the range, dark along the walls
    B.face('mortar', { to: '+y', a0: X0, a1: X1, b0: ZB, b1: 6.5, at: -0.014, step: 1, ao: (x, y, z) => 0.62 * lightK(x, z) });
    yield* cotto(B, X0, X1, ZB, 3.6, lightK);
    // the frame, old dark oak: posts, a rail, ties, joists
    for (const x of [X0 + 0.12, -3.05, 0.02, 4.32, 6.75, X1 - 0.12]) B.box('beam', 0.2, H - 1.04, 0.16, x, 1.04 + (H - 1.04) / 2, ZB + 0.09);
    B.box('beam', X1 - X0, 0.18, 0.16, (X0 + X1) / 2, 2.52, ZB + 0.09); for (const x of [-3.05, 0.02, 4.32, 6.75]) { B.box('beam', 0.2, 0.22, 6.6, x, 2.74, ZB + 3.3); B.box('beam', 0.11, 0.66, 0.11, x, 2.42, ZB + 0.42, 0.8); }
    B.face('beam', { to: '-y', a0: X0, a1: X1, b0: ZB, b1: 5, at: H, step: 1.5, ao: () => 0.5 }); yield;
    windowFrame(B, KX, KY, KW, KH, 'oak', 4, 2);
    // the back door, two broad planks high, its straps and ring
    B.box('beam', 1.16, 2.1, 0.1, -4.75, 1.05, ZB + 0.05); for (let i = 0; i < 5; i++) B.box('old', 0.186, 1.96, 0.05, -5.14 + i * 0.195, 0.99, ZB + 0.11); for (const y of [0.45, 1.6]) { B.box('iron', 0.8, 0.05, 0.012, -4.86, y, ZB + 0.142); for (let i = 0; i < 4; i++) B.sph('iron', 0.013, -5.18 + i * 0.2, y, ZB + 0.15, null, { seg: 7 }); } B.tor('iron', 0.05, 0.008, -4.42, 1.05, ZB + 0.16);
  }
  const TX = 5.3, TZ = -1.95, TH = 0.8;
  // a copper pan hung by its handle, its inside tinned
  const hungPan = (B, x, y, z, r, m) => { B.lathe(m || 'copper', [[0, 0], [r * 0.93, 0], [r, 0.01], [r * 1.03, r * 0.42], [r * 1.05, r * 0.43], [r * 1.0, r * 0.43], [r * 0.96, 0.016], [0, 0.007]], x, y - r - 0.24, z, 30, PI / 2); B.box('iron', 0.02, 0.26, 0.007, x, y - 0.12, z + r * 0.4, 0.06); B.tor('iron', 0.015, 0.0035, x, y + 0.005, z + r * 0.4 - 0.008, 0, 0, 0, null, { seg: 12 }); };
  const cloves = (B, m, x, y, z, n, r, c) => { B.cyl('straw', 0.009, 0.006, n * r * 0.62 + 0.12, x, y - (n * r * 0.62 + 0.12) / 2, z, 0, 0, 0, { seg: 5 }); for (let i = 0; i < n; i++) { const a = i * 2.4, k = 0.86 + B.R() * 0.3; B.lathe(m, [[0, 0], [r * 0.55, r * 0.06], [r, r * 0.6], [r * 0.86, r * 1.15], [r * 0.3, r * 1.6], [r * 0.12, r * 2.1], [0, r * 2.15]], x + Math.cos(a) * r * 0.8, y - 0.16 - i * r * 0.62, z + Math.sin(a) * r * 0.8, 12, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5, { col: c.map((v) => v * k) }); } };
  const plate = (B, x, y, z, r, rx) => { B.lathe('glazed', [[0, 0], [r * 0.6, 0.002], [r * 0.7, 0.011], [r, 0.02], [r, 0.024], [r * 0.7, 0.016], [0, 0.007]], x, y, z, 28, rx, 0, 0, { col: [2.6, 2.1, 2.2] }); B.lathe('tileg', [[r * 0.8, 0.0165], [r * 0.93, 0.0215], [r * 0.93, 0.0235], [r * 0.8, 0.0185]], x, y, z, 28, rx); };
  function cabbage(B, x, y, z, r) { const T = B.T; for (let k = 0; k < 3; k++) for (let i = 0; i < 5; i++) { const g = new T.SphereGeometry(r * (0.84 + k * 0.1), 22, 14, 0, 2.1, 0.1, 1.95 - k * 0.25), P = g.attributes.position, W = g.attributes.uv, K = []; for (let j = 0; j < P.count; j++) { const u = W.getX(j) * 2 - 1, v = 1 - W.getY(j), e = Math.pow(Math.abs(u), 4) + sm(0.35, 0, v) * 0.8, rib = bell(u, 0, 0.06) + 0.7 * bell(Math.abs(Math.sin((Math.abs(u) * 1.6 + v * 2.2) * PI * 2)), 0, 0.22) * (1 - Math.abs(u)), f = 1 + e * (0.03 + 0.05 * k + 0.045 * Math.sin(u * 17 + v * 9 + i)) + 0.012 * Math.sin(u * 23 + v * 19 + i); P.setXYZ(j, P.getX(j) * f, P.getY(j) * f * 0.9, P.getZ(j) * f); K.push(0.72 + 0.65 * rib + 0.35 * e - 0.3 * sm(0.6, 1, v)); } g.computeVertexNormals(); const c = 0.8 + 0.3 * B.R(); let q = 0; B.geo('leaf', g, x, y + r * 0.78, z, 0.12 * (k - 1), i * 1.257 + k * 0.6, 0, null, { col: [[0.24 * c, 0.36 * c, 0.12 * c], [0.13 * c, 0.25 * c, 0.065 * c], [0.075 * c, 0.17 * c, 0.05 * c]][k], ao: () => K[q++] }); } }
  const carrot = (B, x, y, z, ry, l) => B.tilt(x, y, z, 0, ry, 0, () => { B.lathe('plain', [[0, -l], [0.004, -l * 0.97], [0.011, -l * 0.6], [0.018, -l * 0.15], [0.016, 0], [0, 0.004]], 0, 0.017, 0, 12, 0, 0, -PI / 2, { col: [0.75, 0.21, 0.025] }); for (let i = 0; i < 6; i++) { const a = (i - 2.5) * 0.16; taper(B, 'leaf', [[0, 0.018, 0], [0.06, 0.03, a * 0.06], [0.13 + 0.02 * (i % 2), 0.012 + 0.01 * (i % 3), a * 0.17]], (t) => 0.0025 + 0.013 * Math.pow(t, 3), 0.4, { n: 8, seg: 5, col: [0.1, 0.22, 0.05] }); } });
  const leek = (B, x, y, z, ry) => B.tilt(x, y, z, 0, ry, 0, () => { B.cyl('plain', 0.016, 0.018, 0.2, 0, 0.018, 0, 0, 0, PI / 2, { col: [0.75, 0.78, 0.6] }); for (let i = 0; i < 5; i++) taper(B, 'leaf', [[-0.1, 0.018, 0], [-0.2, 0.024, (i - 2) * 0.012], [-0.34, 0.01 + (i % 2) * 0.012, (i - 2) * 0.035]], (t) => 0.016 * (1 - 0.6 * t), 0.3, { n: 7, seg: 6, col: [0.12, 0.27 + 0.03 * i, 0.12] }); });
  const loaf = (B, x, y, z, r, l, ry) => B.tilt(x, y, z, 0, ry, 0, () => { const T = B.T, g = new T.SphereGeometry(1, 34, 20), P = g.attributes.position, C = []; for (let i = 0; i < P.count; i++) { const a = P.getX(i), b = P.getY(i), c = P.getZ(i), cut = b > 0.2 ? bell(((a * l / r + c * 0.6) * 0.8 + 40.5) % 1, 0.5, 0.13) * sm(0.2, 0.6, b) * (1 - Math.pow(Math.abs(a), 6)) : 0; P.setXYZ(i, a * l, Math.max(0, r * 0.38 + b * r * 0.72 - cut * r * 0.12), c * r); C.push(cut); } g.computeVertexNormals(); let i = 0; B.geo('bread', g, 0, 0, 0, 0, 0, 0, null, { uvs: [1, 1], col: [0.86, 0.55, 0.34], ao: () => { const k = C[i++]; return 0.8 + 1.5 * k; } }); });
  // a chopping board with a knife on it; a stand-in for the fish lies on it (fish(): a mesh of its own)
  const board = (B, x, y, z, w, d, ry) => B.at(x, y, z, ry, () => { B.box('pale', w, 0.022, d, 0, 0.011, 0); B.box('pale', 0.09, 0.022, 0.05, w / 2 + 0.04, 0.011, 0); B.tor('dark', 0.011, 0.003, w / 2 + 0.06, 0.023, 0, PI / 2); });
  const knife = (B, x, y, z, ry, l) => B.at(x, y, z, ry, () => { const s = new B.T.Shape(); s.moveTo(0, 0); s.lineTo(l * 0.9, 0); s.quadraticCurveTo(l, 0.004, l * 0.94, 0.012); s.quadraticCurveTo(l * 0.6, 0.042, 0.012, 0.036); s.closePath(); B.geo('steel', new B.T.ExtrudeGeometry(s, { depth: 0.002, bevelEnabled: false }), 0, 0.004, 0, PI / 2, 0, 0, null, { box: true, col: [1.9, 1.9, 1.95] }); B.box('dark', 0.11, 0.016, 0.022, -0.055, 0.009, 0.01); });
  // ---- its pieces, one by one: the place in town has them all, the hearth of the hero's house takes them level by level (house_hearth3d.js)
  const PIECES = {
    fire(B) {
      const z = HZ + 0.42;
      for (const s of [-1, 1]) { B.box('iron', 0.03, 0.03, 0.5, HX + s * 0.27, 0.2, z); B.cyl('iron', 0.013, 0.018, 0.34, HX + s * 0.27, 0.25, z + 0.24); B.sph('iron', 0.028, HX + s * 0.27, 0.44, z + 0.24); }
      billet(B, HX - 0.02, 0.27, z - 0.08, 0.74, 0.055, 0.1); billet(B, HX + 0.03, 0.265, z + 0.09, 0.7, 0.05, -0.08); billet(B, HX, 0.36, z, 0.66, 0.045, 0.3, 0.05); coals(B, HX, 0.1, z, 0.42, 0.24, 120, 0.72);
    },
    pot(B) {
      const z = HZ + 0.42;
      B.cyl('iron', 0.012, 0.012, 0.9, HX - 0.5, 0.5, z + 0.16); B.box('iron', 0.56, 0.022, 0.016, HX - 0.23, 0.9, z + 0.16); for (let i = 0; i < 4; i++) B.tor('iron', 0.016, 0.0035, HX + 0.02, 0.87 - i * 0.026, z + 0.16, 0, i % 2 ? PI / 2 : 0, 0, null, { seg: 10, sc: [0.8, 1.25, 1] });
      B.lathe('iron', [[0, 0], [0.09, 0.004], [0.15, 0.05], [0.172, 0.12], [0.16, 0.19], [0.168, 0.215], [0.158, 0.218], [0.148, 0.19], [0.14, 0.17], [0, 0.165]], HX + 0.02, 0.5, z + 0.16, 30); B.tor('iron', 0.155, 0.006, HX + 0.02, 0.7, z + 0.16, 0, 0, 0, PI, { seg: 20, sc: [1, 0.55, 1] });
    },
    mantel(B) {
      const my = 1.31, mz = HZ + 0.84; for (const [x, r] of [[-0.36, 0.1], [-0.12, 0.12], [0.13, 0.1]]) B.lathe('steel', [[0, 0], [r * 0.66, 0.003], [r * 0.74, 0.012], [r, 0.018], [r, 0.022], [r * 0.7, 0.017], [0, 0.007]], HX + x, my + r, mz - 0.06, 26, PI / 2 - 0.2); B.jar(HX + 0.4, my, mz, 0.07, 0.17, 'glazed'); B.mug(HX + 0.62, my, mz, 0.04, 0.1, 'steel'); B.bottle(HX - 0.62, my, mz, 0.04, 0.2, 'clay'); B.candle(HX - 0.84, my, mz, 0.13, 'stick', 'brass'); B.candle(HX + 0.85, my, mz, 0.1, 'stick', 'brass');
    },
    irons(B) {
      B.tilt(HX + 0.98, 0, HZ + 1.0, -0.16, 0, 0.06, () => { for (const x of [-0.05, 0.05]) { B.cyl('iron', 0.007, 0.008, 0.82, x, 0.43, 0); B.sph('brass', 0.017, x, 0.85, 0); } B.box('iron', 0.1, 0.12, 0.006, -0.05, 0.06, 0.006); });
    },
    kettle(B) {
      B.at(HX - 0.72, 0.07, HZ + 1.06, 0.5, () => { B.lathe('copper', [[0, 0], [0.1, 0], [0.125, 0.03], [0.12, 0.1], [0.07, 0.15], [0.05, 0.155], [0.045, 0.17], [0.012, 0.18], [0.016, 0.2], [0, 0.205]], 0, 0, 0, 28); taper(B, 'copper', [[0.1, 0.06, 0], [0.16, 0.1, 0], [0.18, 0.15, 0], [0.21, 0.165, 0]], (t) => 0.022 - 0.011 * t, 1, { n: 12 }); B.tor('iron', 0.09, 0.006, 0, 0.14, 0, 0, 0, 0, PI, { seg: 18, sc: [1, 1.35, 1] }); });
    },
    wood(B) {
      B.basket(HX - 1.42, 0, HZ + 0.68, 0.27, 0.26); for (let i = 0; i < 9; i++) B.tilt(HX - 1.42 + ((i % 3) - 1) * 0.12, 0.3 + (i % 2) * 0.05, HZ + 0.62 + Math.floor(i / 3) * 0.1 - 0.08, 0.5 + B.R() * 0.25, 0, (B.R() - 0.5) * 0.7, () => { B.cyl('bark', 0.04, 0.045, 0.46, 0, 0, 0, 0, B.R() * 6, 0, { seg: 7 }); B.cyl('pale', 0.037, 0.037, 0.005, 0, 0.231, 0, 0, 0, 0, { seg: 7 }); });
    },
    // the range: brick, an arch for the ash and one for the wood, stone slabs on it; on them a fire of coals under an iron gridiron
    range(B) {
      const x0 = -0.4, x1 = 0.46, z0 = -0.23, z1 = 0.92, h = RT - 0.07; B.at(RANGE[0], 0, RANGE[1], YAW, () => {
        const zm = (z0 + z1) / 2, xm = (x0 + x1) / 2, L = z1 - z0; B.at(x0, 0, zm, -PI / 2, () => { brickwork(B, L, h, [[-0.29, 0.17, 0.27], [0.22, 0.22, 0.25]], (x, y) => ramp(y / 0.4, 0.6)); for (const [c, w, sp] of [[-0.29, 0.17, 0.27], [0.22, 0.22, 0.25]]) { B.box('soot', w * 2 + 0.1, sp + w + 0.06, 0.02, c, (sp + w) / 2, -0.44); for (const s of [-1, 1]) B.box('soot', 0.02, sp + w, 0.42, c + s * (w + 0.012), (sp + w) / 2, -0.23); B.box('soot', w * 2, 0.02, 0.44, c, 0.004, -0.22); B.box('soot', w * 2 + 0.04, 0.02, 0.42, c, sp + w + 0.012, -0.23); }
          coals(B, -0.29, 0.02, -0.14, 0.14, 0.1, 40, 0.5); for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - j; i++) { const r = 0.042 + 0.006 * B.R(), px = 0.22 + (i - (3 - j) / 2) * 0.098, py = 0.052 + j * 0.082; B.cyl('bark', r, r, 0.34, px, py, -0.21 + 0.03 * B.R(), PI / 2, 0, 0, { seg: 10 }); B.cyl('pale', r * 0.92, r * 0.92, 0.345, px, py, -0.205 + 0.03 * B.R(), PI / 2, 0, 0, { seg: 10 }); } });
        B.at(xm, 0, z1, 0, () => brickwork(B, x1 - x0, h)); B.at(xm, 0, z0, PI, () => brickwork(B, x1 - x0, h));
        const n = 4; for (let i = 0; i < n; i++) { const w = L / n, k = 0.86 + 0.24 * B.R(); B.box('cut', x1 - x0 + 0.08, 0.07, w - 0.006, xm, RT - 0.035, z0 + w * (i + 0.5), 0, 0, 0, { col: [k, k * 0.98, k * 0.94], ao: (px, py, pz) => { const q = z0 + w * (i + 0.5) + pz; return 1 - 0.55 * bell(q, 0, 0.2) * bell(xm + px, 0.04, 0.22); } }); }
        // the fire: a ring of bricks round the coals, billets, the gridiron on three bent legs over it
        for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2 + 0.2; if (Math.cos(a) * 0.2 - 0.02 > -0.17 || true) B.box('brick', 0.12, 0.055, 0.05, 0.04 + Math.sin(a) * 0.215, RT + 0.027, 0.015 + Math.cos(a) * 0.2, 0, a, 0, { col: BRICK(B).map((v) => v * 0.6) }); }
        coals(B, 0.04, RT + 0.01, 0.015, 0.175, 0.165, 150, 0.7); billet(B, 0.05, RT + 0.075, 0.0, 0.27, 0.024, 0.5); billet(B, 0.03, RT + 0.08, 0.03, 0.25, 0.021, -0.7, 0.06);
        const gx = 0.04, gz = -0.005, gy = PAN_Y - 0.009; B.tor('iron', 0.185, 0.0085, gx, gy, gz, PI / 2, 0, 0, null, { seg: 34 }); for (let i = -2; i <= 2; i++) { const l = Math.sqrt(0.185 * 0.185 - Math.pow(i * 0.062, 2)); B.cyl('iron', 0.006, 0.006, l * 2, gx + i * 0.062, gy, gz, PI / 2, 0, 0, { seg: 7 }); } B.tor('iron', 0.2, 0.006, gx, RT + 0.11, gz, PI / 2, 0, 0, null, { seg: 34 });
        for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4, c = Math.cos(a), s = Math.sin(a); B.tube('iron', [[gx + c * 0.187, gy, gz + s * 0.187], [gx + c * 0.19, gy - 0.12, gz + s * 0.19], [gx + c * 0.205, RT + 0.07, gz + s * 0.2], [gx + c * 0.24, RT + 0.006, gz + s * 0.222]], 0.0095, { n: 14, seg: 7 }); }
      });
    },
    // on the slabs beside it: a glazed casserole with its lid, the fish on its board, salt, a jug of oil; a cloth over the rail and the ladles
    cooking(B) {
      B.at(RANGE[0], 0, RANGE[1], YAW, () => {
        B.lathe('glazed', [[0, 0], [0.115, 0], [0.138, 0.03], [0.142, 0.1], [0.15, 0.104], [0.15, 0.114], [0.13, 0.116], [0, 0.11]], 0.28, RT, 0.4, 32, 0, 0, 0, { col: [1.5, 0.75, 0.45] }); B.lathe('glazed', [[0.143, 0.112], [0.12, 0.13], [0.05, 0.152], [0.016, 0.156], [0.022, 0.18], [0, 0.186]], 0.28, RT, 0.4, 32, 0, 0, 0, { col: [1.4, 0.7, 0.42] }); for (const s of [-1, 1]) B.tor('glazed', 0.03, 0.009, 0.28, RT + 0.075, 0.4 + s * 0.142, PI / 2, 0, s > 0 ? 0 : PI, PI, { seg: 10, col: [1.4, 0.7, 0.42] });
        board(B, -0.13, RT, 0.6, 0.5, 0.23, -PI / 2 + 0.1); knife(B, -0.31, RT + 0.001, 0.52, -1.5, 0.21); B.bowl(0.12, RT, 0.79, 0.055, 0.04, 'pale'); B.sph('wax', 0.045, 0.12, RT + 0.028, 0.79, [1, 0.35, 1]); B.bottle(0.33, RT, 0.68, 0.045, 0.23, 'glazed'); B.jar(0.35, RT, 0.83, 0.055, 0.12, 'clay');
        for (let i = 0; i < 2; i++) B.sph('plain', 0.028, 0.0 + i * 0.05, RT + 0.024, 0.83 - i * 0.05, [1.2, 0.92, 0.92], { seg: 14, col: [0.86, 0.62, 0.06] });
      });
    },
    rail(B) {
      const x0 = -0.4; B.at(RANGE[0], 0, RANGE[1], YAW, () => {
        const rx = x0 - 0.075; B.cyl('iron', 0.008, 0.008, 0.62, rx, RT - 0.1, 0.55, PI / 2, 0, 0); for (const z of [0.27, 0.83]) B.cyl('iron', 0.007, 0.007, 0.08, rx + 0.036, RT - 0.1, z, 0, 0, PI / 2); const T = B.T, g = new T.PlaneGeometry(0.2, 0.66, 14, 24), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const u = P.getX(i), v = P.getY(i), f = 0.007 * Math.sin(u * 60) * sm(0, 0.1, Math.abs(v)); P.setXYZ(i, (v > 0 ? 1 : -1) * Math.min(0.012, Math.abs(v)) + f * 0.6 - (v < 0 ? 0.004 : 0), 0.012 - Math.abs(v) * (v < 0 ? 1 : 0.8), u); } g.computeVertexNormals(); B.geo('linen', g, rx, RT - 0.1, 0.66, 0, 0, 0, null, { uvs: [0.2, 0.66], col: [0.95, 0.93, 0.88] });
        for (const [z, k] of [[0.36, 0], [0.45, 1]]) { B.tube('iron', [[rx - 0.004, RT - 0.09, z], [rx - 0.018, RT - 0.1, z], [rx - 0.014, RT - 0.12, z], [rx - 0.012, RT - 0.36, z]], 0.0045, { n: 14, seg: 6 }); if (k) B.cyl('steel', 0.045, 0.045, 0.005, rx - 0.016, RT - 0.4, z, 0, 0, PI / 2); else B.sph('steel', 0.04, rx - 0.016, RT - 0.39, z, [0.7, 1, 1], { seg: 14 }); }
      });
    },
    // the wall between the shelves and the hearth: pans on their rail (R: their sizes; m: what of), a shelf of crocks; under it the dough table
    pans(B, R, m) {
      B.box('dark', 1.6, 0.08, 0.04, 0.88, 2.24, ZB + 0.19); B.cyl('iron', 0.009, 0.009, 1.56, 0.88, 2.2, ZB + 0.23, 0, 0, PI / 2); (R || [0.17, 0.15, 0.135, 0.115, 0.1]).reduce((x, r) => { hungPan(B, x + r, 2.2, ZB + 0.2, r, m); return x + r * 2 + 0.045; }, 0.16);
    },
    crocks(B) {
      B.shelf(0.88, 1.4, ZB + 0.03, 1.5, 0.24, 1, 0.3, 'dark'); [[0.24, 'stoneware', 0.075, 0.19, 'cloth'], [0.43, 'clay', 0.065, 0.15, 'cloth'], [0.6, 'glazed', 0.07, 0.2, true], [0.79, 'clay', 0.06, 0.13, 'cloth'], [0.96, 'stoneware', 0.08, 0.17, true], [1.16, 'glazed', 0.06, 0.14, 'cloth'], [1.33, 'clay', 0.075, 0.2, true], [1.51, 'stoneware', 0.055, 0.12, 'cloth']].forEach((q) => B.jar(q[0], 1.416, ZB + 0.17, q[2], q[3], q[1], q[4]));
    },
    dough(B) {
      B.table(0.86, ZB + 0.38, 1.42, 0.6, 0.86, 'square', 'oak'); const ty = 0.86, tz = ZB + 0.38; B.bowl(0.36, ty, tz, 0.16, 0.12, 'clay'); B.sph('fat', 0.11, 0.36, ty + 0.09, tz, [1, 0.55, 1], { col: [1.05, 1.1, 1.15] }); B.cyl('pale', 0.027, 0.027, 0.3, 0.78, ty + 0.028, tz + 0.12, 0, 0.3, PI / 2); for (const s of [-1, 1]) B.cyl('pale', 0.012, 0.012, 0.08, 0.78 + s * 0.18 * 0.955, ty + 0.028, tz + 0.12 - s * 0.18 * 0.295, 0, 0.3, PI / 2); B.lathe('fat', [[0, 0.02], [0.1, 0.018], [0.13, 0.008], [0.135, 0]].reverse(), 0.86, ty, tz - 0.1, 26, 0, 0, 0, { col: [1.1, 1.15, 1.2] });
      B.basket(1.25, ty, tz + 0.02, 0.13, 0.09); for (let i = 0; i < 9; i++) B.sph('plain', 0.024, 1.25 + Math.cos(i * 2.4) * 0.07 * Math.sqrt(i / 5), ty + 0.085 + (i < 3 ? 0.02 : 0), tz + 0.02 + Math.sin(i * 2.4) * 0.07 * Math.sqrt(i / 5), [1, 1, 1.3], { seg: 11, ry: i, col: i % 3 ? [0.62, 0.42, 0.28] : [0.8, 0.7, 0.58] }); B.sack(0.5, 0.16, tz, 0.17, 0.4, { m: 'linen' }); B.crate(1.05, 0.16, tz, 0.5, 0.26, 0.36, 0.05, 'old', false); for (let i = 0; i < 12; i++) B.sph('plain', 0.042, 0.88 + (i % 4) * 0.105, 0.4 + (i % 2) * 0.02, tz - 0.09 + Math.floor(i / 4) * 0.1, [1.15, 0.9, 1], { seg: 11, ry: i, col: [0.36, 0.25, 0.14] });
    },
    // sacks of flour and meal, one open; a stack of barrels on their cradle; hung from the beams: hams, sausages, onions, garlic, herbs
    stores(B) {
      B.sack(-0.42, 0, -3.72, 0.25, 0.66, { m: 'linen' }); B.sack(-2.45, 0, -3.5, 0.27, 0.7, { m: 'sacking' }); B.sack(-2.98, 0, -3.72, 0.25, 0.62, { m: 'linen' });
    },
    casks(B, all) {
      B.cradle(-3.72, -3.55, 1.0, 0.3); B.barrel(-3.96, 0.13, -3.55, 0.23, 0.66, { lie: true, tap: true }); B.barrel(-3.48, 0.13, -3.55, 0.23, 0.66, { lie: true, tap: true }); B.barrel(-3.72, 0.52, -3.55, 0.23, 0.66, { lie: true, tap: true }); if (all !== false) B.barrel(-5.95, 0, -3.5, 0.3, 0.86);
    },
    hangRight(B) {
      B.cyl('iron', 0.013, 0.013, 2.9, 5.35, 2.4, -3.0, 0, 0, PI / 2); B.ham(4.25, 2.4, -3.0, 1.15); B.ham(4.62, 2.4, -2.98, 0.95); cloves(B, 'bread', 4.95, 2.4, -3.0, 13, 0.036, [1.0, 0.62, 0.4]); B.bunch(5.25, 2.4, -3.0, 0.38, [0.24, 0.3, 0.14]); B.bunch(5.5, 2.4, -3.0, 0.32, [0.36, 0.3, 0.13]); cloves(B, 'wax', 5.78, 2.4, -3.0, 13, 0.029, [0.95, 0.9, 0.86]); B.ham(6.15, 2.4, -3.0, 1.05); B.sausages(6.42, 2.42, -3.0, 6);
    },
    hangLeft(B) {
      B.cyl('iron', 0.013, 0.013, 2.3, -1.3, 2.4, -3.0, 0, 0, PI / 2);
      cloves(B, 'bread', -0.55, 2.4, -3.0, 14, 0.036, [1.0, 0.6, 0.4]); B.bunch(-0.82, 2.4, -3.0, 0.36, [0.26, 0.32, 0.16]); B.bunch(-1.08, 2.4, -3.0, 0.32, [0.4, 0.3, 0.14]); B.ham(-1.45, 2.4, -3.0, 1.1); cloves(B, 'wax', -1.8, 2.4, -3.0, 12, 0.029, [0.95, 0.9, 0.86]); B.ham(-2.15, 2.4, -3.0, 0.95);
    },
    table(B) {
      B.table(TX, TZ, 2.1, 0.92, TH, 'turned', 'oak'); B.bench(TX - 0.1, TZ + 0.78, 1.5, 0.03, 'oak', 0.44);
    },
    bread(B) {
      const y = TH;
      loaf(B, TX - 0.82, y, TZ - 0.18, 0.105, 0.2, 0.25); loaf(B, TX - 0.7, y, TZ - 0.36, 0.095, 0.17, -0.2); loaf(B, TX - 0.86, y, TZ + 0.16, 0.12, 0.13, 0.7); board(B, TX - 0.18, y, TZ + 0.17, 0.62, 0.32, 0.12); knife(B, TX - 0.2, y, TZ + 0.38, 0.1, 0.22);
    },
    greens(B) {
      const y = TH;
      cabbage(B, TX + 0.37, y, TZ - 0.1, 0.12); cabbage(B, TX + 0.6, y, TZ - 0.24, 0.105); for (let i = 0; i < 6; i++) carrot(B, TX + 0.62 + 0.028 * (i % 3), y + (i > 3 ? 0.028 : 0), TZ + 0.12 + i * 0.038, 0.25 + (B.R() - 0.5) * 0.3, 0.17 + 0.03 * B.R()); for (let i = 0; i < 3; i++) leek(B, TX + 0.93, y, TZ - 0.12 + i * 0.05, PI - 0.1 + i * 0.1);
    },
    fruit(B) {
      const y = TH;
      B.bowl(TX - 0.24, y, TZ - 0.24, 0.17, 0.1, 'clay'); for (let i = 0; i < 9; i++) B.sph('plain', 0.043, TX - 0.24 + Math.cos(i * 2.4) * 0.1 * Math.sqrt(i / 6), y + 0.1 + (i < 3 ? 0.035 : 0), TZ - 0.24 + Math.sin(i * 2.4) * 0.1 * Math.sqrt(i / 6), [1, 0.92, 1], { seg: 12, col: i % 3 ? [0.42 + 0.15 * B.R(), 0.05 + 0.07 * B.R(), 0.035] : [0.36, 0.3, 0.06] }); B.jar(TX + 0.08, y, TZ - 0.33, 0.075, 0.22, 'glazed'); B.cheese(TX + 0.92, y, TZ + 0.28, 0.1, 0.09); B.mug(TX + 0.28, y, TZ + 0.3, 0.04, 0.1, 'steel');
    },
    // under the window a stone sink on its piers, a bucket under it, crocks on the sill; the dresser: plates standing on its shelves, bowls
    sink(B) {
      B.box('cut', 1.25, 0.2, 0.52, KX, 0.8, ZB + 0.3, 0, 0, 0, { col: [1.1, 1.1, 1.08] }); B.box('mortar', 1.05, 0.012, 0.36, KX, 0.896, ZB + 0.31, 0, 0, 0, { col: [0.4, 0.4, 0.42] }); for (const s of [-1, 1]) B.at(KX + s * 0.52, 0, ZB + 0.53, 0, () => brickwork(B, 0.2, 0.7)); B.barrel(KX - 0.1, 0, ZB + 0.38, 0.15, 0.32, { open: 'dark' }); for (const [x, m, r, h] of [[-0.52, 'clay', 0.055, 0.12], [0.5, 'glazed', 0.05, 0.14]]) { B.jar(KX + x, KY - KH / 2 - 0.065, ZB + 0.17, r, h, m); B.herb(KX + x, KY - KH / 2 + h - 0.08, ZB + 0.17, 0.07, 0.17, 20, [0.2, 0.36, 0.1]); }
    },
    dresser(B) {
      const dx = 7.75; B.rackcase(dx, ZB + 0.1, 1.45, 2.05, 0.4, [0.86, 1.25, 1.62], 'dark'); for (const s of [-1, 1]) { B.box('oak', 0.62, 0.7, 0.03, dx + s * 0.335, 0.46, ZB + 0.5); B.box('dark', 0.44, 0.5, 0.02, dx + s * 0.335, 0.46, ZB + 0.512); B.sph('brass', 0.016, dx + s * 0.07, 0.5, ZB + 0.54); } for (let j = 0; j < 2; j++) for (let i = 0; i < 5; i++) plate(B, dx - 0.54 + i * 0.27, 1.27 + j * 0.37 + 0.11, ZB + 0.2, 0.115, PI / 2 - 0.16);
      for (let i = 0; i < 4; i++) { B.bowl(dx - 0.45 + i * 0.3, 0.875, ZB + 0.32, 0.085, 0.065, i % 2 ? 'glazed' : 'clay'); if (i % 2) B.bowl(dx - 0.45 + i * 0.3, 0.91, ZB + 0.32, 0.08, 0.06, 'glazed'); }
    },
    stool(B) {
      B.stool(6.95, -1.6, 0.46, 'oak');
    },
    broom(B) {
      B.broom(4.42, ZB + 0.32, 0.1);
    },
    lamps(B) {
      bracketLamp(B, 0.02, 2.02, ZB + 0.62); bracketLamp(B, 6.75, 2.0, ZB + 0.62);
    }
  };
  const some = (list) => function* (B) { for (const k of list) { PIECES[k](B); yield; } };
  // what the kitchen is made of, beyond joinery3d's: stone, brick and tile in the plaster's grain, bark, copper, coal
  function stuffs(K, M) {
    const T = K.T, L = (n, of, c, s, o) => like(M, T, n, of, c, s, o);
    L('beam', 'oak', [0.32, 0.23, 0.165]); L('bark', 'oak', [0.3, 0.23, 0.18]); L('brick', 'plaster', [0.33, 0.14, 0.09], [0.7, 0.7]); L('mortar', 'plaster', [0.24, 0.2, 0.16], [0.7, 0.7]); L('cut', 'plaster', [0.36, 0.34, 0.31], [0.8, 0.8]); L('soot', 'plaster', [0.035, 0.03, 0.028]); L('cotto', 'plaster', [0.27, 0.13, 0.085], [0.9, 0.9]);
    for (const [n, c] of [['tile', [0.7, 0.64, 0.52]], ['tileg', [0.06, 0.15, 0.115]]]) L(n, 'plaster', c, [1.4, 1.4], { roughness: 0.34, envMap: K.envTex(), envMapIntensity: 0.5 }); L('copper', 'steel', [0.46, 0.15, 0.07], null, { roughness: 0.42, envMapIntensity: 1.25 }); L('brass', 'steel', [0.66, 0.45, 0.18], null, { roughness: 0.42, envMapIntensity: 1.3 }); M.coal = { m: new T.MeshStandardMaterial({ color: 0x0c0b0c, roughness: 0.7, vertexColors: true }), s: [1, 1] };
    L('tilef', 'plaster', [0.33, 0.27, 0.19], [0.9, 0.9], { roughness: 0.95 }); L('tilefg', 'plaster', [0.07, 0.17, 0.12], [0.9, 0.9], { roughness: 0.95 });
    return M;
  }
  // the fish of the tier on the boards: [x, y, z, turn, the board's length, its width]
  function layFish(T, root, L) { const none = new T.BufferGeometry(); return L.flatMap((q) => [0, 1, 2].map((k) => { const m = new T.Mesh(none, fishMat(T)); m.userData.lie = q; m.userData.k = k; m.castShadow = m.receiveShadow = true; m.name = 'kitchen:fish'; root.add(m); return m; })); }

  SC.REGIONS.afkKitchen = {
    name: 'The Kitchen', look: { fog: 0x2a1a10, near: 6, far: 34 },
    build: function* (K) {
      const T = K.T, t0 = performance.now(), Q = calls([['hearth_stone', HX, 0, HZ, 0, 1.0], ['larder_shelves', -1.45, 0, ZB + 0.1, 0, 1.05], ['salt_barrel', -0.95, 0, -3.05, 0.4, 0.72], ['rl_goods_food', 3.98, 0, -2.55, -0.25, 1.0]]), root = new T.Group();
      const M = yield* surfaces(half(K), ['oak', 'dark', 'pale', 'old', 'plaster', 'linen', 'clay', 'stoneware', 'glazed', 'wax', 'glass', 'glow', 'ember', 'bread', 'meat', 'fat', 'apple', 'leaf', 'sacking', 'black'], { oak: [0.74, 0.56, 0.4], dark: [0.36, 0.26, 0.19], old: [0.52, 0.43, 0.34], plaster: [0.86, 0.77, 0.62], linen: [0.8, 0.75, 0.65] });
      stuffs(K, M);
      yield* parts(K, M, 'kitchen', [['shell', kitchenShell, true], ['hearth', some(['fire', 'pot', 'mantel', 'irons', 'kettle', 'wood'])], ['range', some(['range', 'cooking', 'rail'])], ['things', some(['pans', 'crocks', 'dough', 'stores', 'casks', 'hangRight', 'hangLeft'])], ['table', some(['table', 'bread', 'greens', 'fruit', 'sink', 'dresser', 'stool', 'broom', 'lamps'])]]);
      root.name = 'kitchen:light'; root.scale.setScalar(U);
      root.add(view(T, KX, KY, KW, KH, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#9fc0dc'); g.addColorStop(0.5, '#e6e6d4'); g.addColorStop(0.75, '#fff0c8'); g.addColorStop(1, '#c0b070'); x.fillStyle = g; x.fillRect(0, 0, w, h); hills(x, w, h, [['#a8b890', 0.76, 0.08, 0.05], ['#74904e', 0.88, 0.1, 0.2], ['#42602c', 1.0, 0.1, 0.4]]); for (let i = 0; i < 70; i++) { x.fillStyle = ['#d8d060', '#e8e8d8', '#c05040', '#5c8038'][i % 4]; x.fillRect((i * 97) % w, h * (0.9 + 0.09 * ((i * 31) % 10) / 10), 3, 3); } }, 'kitchen:garden')); yield;
      root.add(sunbeam(T, KX, KY, KW, KH, [-0.55, -1.0, 1.35], 0xffe8b8, 0.42, 'kitchen:sun')); yield;
      const rc = local(RANGE, 0.03, 0.345), fp = local(RANGE, 0.04, 0.0), b1 = local(RANGE, -0.13, 0.59);
      root.add(shade(T, [[HX, -3.3, 2.3, 1.9], [rc[0], rc[1], 1.5, 1.35], [TX, TZ, 2.2, 1.1], [TX - 0.1, TZ + 0.78, 1.5, 0.4], [0.86, ZB + 0.38, 1.5, 0.75], [-1.45, -3.9, 1.5, 0.7], [-0.42, -3.72, 0.6, 0.6], [-0.95, -3.05, 0.65, 0.6], [-2.7, -3.6, 1.1, 0.75], [-3.72, -3.55, 1.2, 0.95], [3.98, -2.55, 0.95, 0.75], [KX, -3.9, 1.4, 0.7], [7.75, -3.9, 1.6, 0.7], [HX - 1.42, HZ + 0.68, 0.65, 0.6], [6.95, -1.6, 0.45, 0.45]], 'kitchen:shade'));
      const fl = flames(T, [[HX - 0.16, 0.17, HZ + 0.4, 0.44, 0.52], [HX + 0.16, 0.17, HZ + 0.46, 0.4, 0.46], [HX, 0.2, HZ + 0.34, 0.56, 0.6], [fp[0] - 0.06, RT + 0.05, fp[1] + 0.05, 0.22, 0.26], [fp[0] + 0.07, RT + 0.05, fp[1] - 0.03, 0.24, 0.28], [fp[0], RT + 0.04, fp[1] + 0.1, 0.2, 0.18]], 'kitchen:flames'); root.add(fl);
      const fish = layFish(T, root, [[b1[0], RT + 0.023, b1[1], YAW - PI / 2 + 0.1, 0.46, 0.23], [TX - 0.2, TH + 0.023, TZ + 0.17, 0.12, 0.56, 0.32]]);
      LIVE = { name: 'kitchen', T, mats: [], fish, dyed: '', ft: -1 }; dye(); K.add(root, { receive: true }); fish.forEach((m) => { m.castShadow = true; }); yield;
      const g1 = K.glowAt(HX * U, 0.42 * U, (HZ + 0.75) * U, 1.15, 0xff7a28, 0.42), g2 = K.glowAt(fp[0] * U, (RT + 0.12) * U, (fp[1] + 0.2) * U, 0.42, 0xff7a28, 0.34), g3 = K.glowAt(0.02 * U, 1.83 * U, (ZB + 0.66) * U, 0.5, 0xffb060, 0.45); K.glowAt(KX * U, KY * U, (ZB + 0.2) * U, 1.2, 0xfff0c8, 0.1);
      K.light(HX * U, 0.75 * U, (HZ + 1.45) * U, 0xff8a40, 2.6, 4.2, 0.13); K.light((fp[0] + 0.12) * U, (RT + 0.55) * U, (fp[1] + 0.42) * U, 0xff9448, 0.28, 1.5, 0.13); K.light((KX - 0.3) * U, 1.8 * U, (ZB + 1.4) * U, 0xffecc8, 1.7, 4.2, 0); K.light(-0.5 * U, 1.9 * U, (ZB + 1.2) * U, 0xffc080, 1.3, 3.6, 0.04); yield;
      // steam off the pan and the pot, sparks, dust where the sun comes in
      const puff = (x, y, z, w, h, n, a) => K.drift({ n, box: [(x - w) * U, y * U, (z - w) * U, (x + w) * U, (y + h) * U, (z + w) * U], vel: [0.01, 0.1, 0], sway: [0.05, 0.01, 0.04], swayF: 0.7, size: 0.1, grow: 1.8, map: 'puff', col: 0xf4ece0, col2: 0xb8b0a4, alpha: a, ef: [0.1, 0.4, 0.1] });
      puff(fp[0], PAN_Y + 0.05, fp[1] - 0.05, 0.12, 0.6, 9, 0.2); puff(HX + 0.02, 0.72, HZ + 0.6, 0.12, 0.3, 6, 0.24);
      K.drift({ n: 12, box: [(HX - 0.3) * U, 0.3 * U, (HZ + 0.3) * U, (HX + 0.3) * U, 1.0 * U, (HZ + 0.6) * U], vel: [0.01, 0.26, 0], sway: [0.06, 0.02, 0.04], swayF: 1.5, size: 0.006, col: 0xff7a24, col2: 0xc02c04, k: 1.4, add: true, alpha: 1, tw: 8, twK: 0.5, ef: [0.12, 0.35, 0.12] });
      K.motes({ n: K.n(46), x0: 1.2, x1: 3.2, z0: -1.9, z1: -0.4, y0: 0.1, y1: 1.05, col: 0xffecc0, size: 0.006 }); yield;
      K.anim((t) => { const f = 0.9 + 0.07 * Math.sin(t * 2.3) + 0.05 * Math.sin(t * 7.1 + 1) * Math.sin(t * 3.3); fl.material.uniforms.uT.value = t; M.ember.m.emissiveIntensity = 0.6 * f; g1.material.opacity = 0.42 * f; g2.material.opacity = 0.34 * f; g3.material.opacity = 0.42 * (0.94 + 0.06 * Math.sin(t * 6.1)); });
      yield* settle(K, Q, t0, 500);
    }
  };

  // ================================================================== the still room
  // a vaulted undercroft: bays between stone piers, the wall set back in each
  const BZ = -4.45, FZ = -4.0, SPR = 1.32, RISE = 1.12, BAYS = [[-7.4, -3.95], [-3.55, 0.12], [0.52, 4.12], [4.52, 7.5], [7.9, 11]], AX = -1.12, AZ = -3.35, WX2 = 6.02, WY2 = 1.12, WW2 = 0.92, WS2 = 0.72, COLD = 0x9fc0ff;
  const lightS = (x, z) => 0.5 + 0.4 * bell(x, 1.8, 2.2) * bell(z, -0.6, 2.2) + 0.34 * bell(x, AX, 1.4) * bell(z, -2.7, 1.5) + 0.42 * bell(x, WX2 - 0.8, 1.8) * bell(z, -2.6, 1.8);
  const GREY = (B, k) => { const u = B.R(); k *= 0.82 + B.R() * 0.34; return [k * (0.98 + 0.06 * u), k, k * (1.02 - 0.08 * u)]; };
  // piers and round arches before a wall, the wall over them; V { bays [[from, to]], a0, a1 (the wall's ends), c0, c1 (its stones'), h, light(x, z), grey(B, k), stone, back (behind its joints) }
  function* vault(B, V) {
    const C = V.stone || 'cut';
    // the piers, their feet and caps; the arches between, the wall over them
    V.bays.slice(1).forEach((b, i) => { const x = (b[0] + V.bays[i][1]) / 2, k = 0.4 + 0.6 * V.light(x, FZ + 0.6); for (let j = 0; j < 5; j++) B.box(C, 0.4 - 0.004, 0.232, 0.5, x + (B.R() - 0.5) * 0.008, 0.2 + j * 0.238 + 0.0, FZ - 0.25, 0, 0, 0, { col: V.grey(B, k * (0.75 + 0.07 * j)) }); B.box(C, 0.52, 0.12, 0.6, x, 0.06, FZ - 0.24, 0, 0, 0, { col: V.grey(B, k * 0.8) }); B.box(C, 0.52, 0.09, 0.62, x, SPR - 0.02, FZ - 0.24, 0, 0, 0, { col: V.grey(B, k * 1.15) }); }); yield;
    const T = B.T, sh = new T.Shape(); sh.moveTo(V.a0, SPR); sh.lineTo(V.a0, V.h + 0.1); sh.lineTo(V.a1, V.h + 0.1); sh.lineTo(V.a1, SPR); sh.closePath(); for (const [a, b] of V.bays) { const p = new T.Path(), c = (a + b) / 2, w = (b - a) / 2; p.moveTo(c - w, SPR + 0.001); for (let i = 1; i <= 24; i++) p.lineTo(c - w * Math.cos(i / 24 * PI), SPR + 0.001 + RISE * Math.sin(i / 24 * PI)); p.closePath(); sh.holes.push(p); } B.geo(V.back || 'joint', new T.ShapeGeometry(sh), 0, 0, FZ - 0.02, 0, 0, 0, null, { box: true, col: [0.7, 0.7, 0.7] });
    for (let j = 0; j < 7; j++) { const h = 0.25, y = SPR + (j + 0.5) * h; for (let x = V.c0 - B.R() * 0.3; x < V.c1;) { const w = 0.3 + B.R() * 0.3, c = x + w / 2; x += w; let ok = true; for (const [a, b] of V.bays) { const m = (a + b) / 2, r = (b - a) / 2 + 0.17; for (const px of [c - w / 2, c + w / 2]) for (const py of [y - h / 2, y + h / 2]) if (Math.pow((px - m) / r, 2) + Math.pow((py - SPR) / (RISE + 0.17), 2) < 1) ok = false; } if (ok) chip(B, C, w - 0.014, h - 0.014, c, y, FZ + B.R() * 0.015, V.grey(B, (0.4 + 0.6 * V.light(c, FZ + 0.6)) * (1 - 0.4 * sm(2.2, 3, y))), { e: 0.014 }); } } yield;
    for (const [a, b] of V.bays) { const m = (a + b) / 2, r = (b - a) / 2, N = 21; for (let i = 0; i < N; i++) { const t = (i + 0.5) / N * PI, c = Math.cos(t), s = Math.sin(t), nx = c / r, ny = s / RISE, q = Math.hypot(nx, ny), l = PI * Math.hypot(r * s, RISE * c) / N, ang = Math.atan2(ny / q, nx / q); B.box(C, 0.25, l - 0.01, 0.5, m + r * c + nx / q * 0.125, SPR + RISE * s + ny / q * 0.125, FZ - 0.215 + (i % 2) * 0.006, 0, 0, ang, { col: V.grey(B, (0.42 + 0.6 * V.light(m + r * c, FZ + 0.6)) * 1.08) }); } } yield;
  }
  function* stillShell(B) {
    const T = B.T, back = (x, y) => { const b = BAYS.find((q) => x > q[0] - 0.2 && x < q[1] + 0.2) || BAYS[0], e = Math.min(x - b[0], b[1] - x); return (0.35 + 0.65 * lightS(x, BZ + 1)) * ramp(e / 0.7, 0.5) * (1 - 0.55 * sm(1.4, 2.6, y)) * ramp(y / 0.5, 0.65); };
    B.face('joint', { to: '+z', a0: X0 - 0.4, a1: 11, b0: 0, b1: H, at: BZ - 0.01, step: 0.6, ao: back });
    let n = 0; for (let j = 0; j < 10; j++) { const h = 0.25, y = (j + 0.5) * h; for (const [a, b] of BAYS) for (let x = a - 0.3 - B.R() * 0.3; x < b + 0.2;) { const w = 0.34 + B.R() * 0.36, c = x + w / 2, k = back(c, y); if (Math.abs(c - WX2) > WW2 / 2 + w / 2 || y < WY2 - 0.1 || y > WY2 + WS2 + WW2 / 2 + 0.1) chip(B, 'cut', w - 0.014, h - 0.014, c, y, BZ + B.R() * 0.02, GREY(B, k), { e: 0.014 }); x += w; } if (++n % 3 === 0) yield; }
    yield* vault(B, { bays: BAYS, a0: X0 - 0.4, a1: 11, c0: X0 - 0.3, c1: 10.4, h: H, light: lightS, grey: GREY });
    B.face('cut', { to: '+x', a0: BZ, a1: 5, b0: 0, b1: H, at: X0, step: 1.5, ao: () => 0.6 }); B.face('joint', { to: '-x', a0: BZ, a1: 5, b0: 0, b1: H, at: 10.4, step: 1.5, ao: () => 0.6 }); B.face('joint', { to: '-y', a0: X0, a1: 10.4, b0: BZ, b1: 5, at: H, step: 1.5, ao: () => 0.35 });
    // the floor: slate, dark and light set cornerwise, worn smooth
    B.face('joint', { to: '+y', a0: X0, a1: 10.4, b0: BZ, b1: 6.5, at: -0.014, step: 1, ao: (x, y, z) => 0.6 * lightS(x, z) }); const f = 0.42, d = f * Math.SQRT2 / 2; n = 0;
    for (let i = 0, z = BZ; z < 3.6; z += d, i++) { for (let x = X0 + (i % 2) * d; x < 10.2; x += 2 * d) { const k = lightS(x, z) * ramp((z - BZ) / 1.3, 0.45); chip(B, i % 2 ? 'slate' : 'slate2', f - 0.012, f - 0.012, x, (B.R() - 0.5) * 0.003, z, GREY(B, k), { rx: -PI / 2, rz: PI / 4, e: 0.009 }); } if (i % 5 === 4) yield; }
    // the window's stones
    for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9 * PI, r = WW2 / 2 + 0.07; B.box('cut', 0.14, PI * r / 9 - 0.008, 0.16, WX2 + Math.cos(t) * r, WY2 + WS2 + Math.sin(t) * r, BZ + 0.05, 0, 0, t, { col: GREY(B, 1.15) }); } for (const s of [-1, 1]) for (let i = 0; i < 3; i++) B.box('cut', 0.14, WS2 / 3 - 0.008, 0.16, WX2 + s * (WW2 / 2 + 0.07), WY2 + WS2 / 3 * (i + 0.5), BZ + 0.05, 0, 0, 0, { col: GREY(B, 1.15) }); B.box('cut', WW2 + 0.44, 0.08, 0.32, WX2, WY2 - 0.04, BZ + 0.13, 0, 0, 0, { col: [1.2, 1.2, 1.2] });
  }
  // ---- glass: a flask blown round or drawn tall, filled to `full` (0..1) with m
  const vessel = (B, prof, x, y, z, m, full) => { const top = prof[prof.length - 1][1]; if (m) { const lim = full * top, l = []; for (let i = 0; i < prof.length; i++) { const [r, h] = prof[i]; if (h <= lim) l.push([Math.max(0, r - 0.004), h + 0.003]); else { const [r0, h0] = prof[i - 1], t = (lim - h0) / Math.max(1e-6, h - h0); l.push([Math.max(0, r0 + (r - r0) * t - 0.004), lim], [0, lim]); break; } } B.lathe(m, l, x, y, z, 26); } B.lathe('glass', prof, x, y, z, 30, 0, 0, 0, { col: [1, 1, 1] }); };
  const ROUND = (r, nk, hn) => { const P = []; for (let i = 0; i <= 14; i++) { const a = -PI / 2 + i / 14 * (PI - Math.asin(nk / r)); P.push([Math.max(0, Math.cos(a) * r), r + Math.sin(a) * r]); } const y = P[14][1]; P[14][0] = nk; P.push([nk, y + hn * 0.9], [nk * 1.35, y + hn * 0.97], [nk * 1.3, y + hn]); return P; };
  const CONE = (r, h, nk) => [[0, 0], [r * 0.94, 0], [r, h * 0.04], [r * 0.97, h * 0.1], [nk, h * 0.68], [nk, h * 0.94], [nk * 1.4, h * 0.98], [nk * 1.35, h]], JAR = (r, h) => [[0, 0], [r * 0.95, 0], [r, h * 0.05], [r, h * 0.8], [r * 0.8, h * 0.9], [r * 0.82, h]];
  // a jar with its stuff in it, a cork, a paper label with an alchemist's mark
  const marks = [(B, y) => { B.tor('ink', 0.009, 0.0012, 0, y, 0, 0, 0, 0, null, { seg: 14 }); B.box('ink', 0.002, 0.018, 0.001, 0, y - 0.018, 0); }, (B, y) => { for (const s of [-1, 0, 1]) B.box('ink', 0.002, 0.022, 0.001, s * 0.006, y, 0, 0, 0, s * 0.55); }, (B, y) => { B.tor('ink', 0.009, 0.0012, 0, y, 0, 0, 0, 0.6, 4, { seg: 12 }); B.sph('ink', 0.003, 0, y, 0, null, { seg: 6 }); }, (B, y) => { B.box('ink', 0.02, 0.002, 0.001, 0, y + 0.006, 0); B.box('ink', 0.002, 0.024, 0.001, 0, y, 0); B.box('ink', 0.012, 0.002, 0.001, 0, y - 0.008, 0); }];
  const jar = (B, x, y, z, r, h, m, full, i) => { vessel(B, JAR(r, h), x, y, z, m, full); B.cyl('pale', r * 0.8, r * 0.72, h * 0.13, x, y + h * 1.0, z, 0, 0, 0, { seg: 16, col: [0.62, 0.45, 0.3] }); if (i != null) { const g = new B.T.CylinderGeometry(r + 0.0015, r + 0.0015, h * 0.34, 8, 1, true, -0.62, 1.24); B.geo('paper', g, x, y + h * 0.42, z, 0, 0, 0, null, { uvs: [r, h * 0.3], col: [0.33, 0.27, 0.19] }); B.at(x, 0, z + r + 0.002, 0, () => marks[i % 4](B, y + h * 0.43)); } };
  const tripod = (B, x, y, z, r, h) => { B.tor('iron', r, 0.006, x, y + h, z, PI / 2, 0, 0, null, { seg: 26 }); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; B.tube('iron', [[x + Math.cos(a) * r, y + h, z + Math.sin(a) * r], [x + Math.cos(a) * r * 1.05, y + h * 0.4, z + Math.sin(a) * r * 1.05], [x + Math.cos(a) * r * 1.3, y + 0.004, z + Math.sin(a) * r * 1.3]], 0.0055, { n: 10, seg: 6 }); } };
  const demijohn = (B, x, z, r, m, full) => { const P = [[0, 0.02], [r * 0.86, 0.02], [r, 0.08], [r * 1.02, r * 1.2], [r * 0.8, r * 1.75], [r * 0.24, r * 2.15], [r * 0.22, r * 2.55], [r * 0.3, r * 2.6], [r * 0.28, r * 2.65]]; vessel(B, P, x, 0, z, m, full); for (let i = 0; i < 7; i++) B.tor('straw', r * 1.035, 0.011, x, 0.018 + i * 0.022, z, PI / 2, 0, i, null, { seg: 28, col: i % 2 ? [0.42, 0.33, 0.24] : [0.52, 0.42, 0.3] }); for (let i = 0; i < 12; i++) { const a = i * PI / 6; B.cyl('straw', 0.007, 0.007, 0.3, x + Math.cos(a) * r * 1.045, 0.16, z + Math.sin(a) * r * 1.045, 0, 0, 0, { seg: 5, col: [0.5, 0.4, 0.28] }); } B.tor('straw', r * 1.05, 0.012, x, 0.31, z, PI / 2, 0, 0, null, { seg: 28, col: [0.5, 0.4, 0.28] }); B.cyl('pale', r * 0.21, r * 0.18, 0.06, x, r * 2.66, z, 0, 0, 0, { col: [0.62, 0.45, 0.3] }); };
  // cut herbs of the tier: a bunch lying tied, its leaves the dyed stuff
  const sprigs = (B, m, x, y, z, ry, l, n) => B.at(x, y, z, ry, () => { const T = B.T; for (let i = 0; i < 7; i++) taper(B, 'straw', [[-l * 0.5, 0.012 + 0.004 * (i % 3), (i - 3) * 0.005], [0, 0.016 + 0.006 * (i % 2), (i - 3) * 0.004], [l * 0.45, 0.02 + 0.008 * (i % 3), (i - 3) * 0.022]], (t) => 0.003 - 0.0015 * t, 1, { n: 7, seg: 5, col: [0.42, 0.5, 0.24] }); B.tor('straw', 0.019, 0.004, -l * 0.18, 0.016, 0, 0, PI / 2, 0, null, { seg: 12, sc: [1, 0.8, 1] });
    for (let i = 0; i < n; i++) { const t = B.R(), w = 0.016 + B.R() * 0.012, L = w * 2.4, g = new T.PlaneGeometry(w, L, 2, 4), P = g.attributes.position; for (let j = 0; j < P.count; j++) { const v = P.getY(j) / L + 0.5; P.setXYZ(j, P.getX(j) * Math.sin(Math.min(1, v + 0.1) * PI) * 1.5, v * L, Math.abs(P.getX(j)) * 0.6 + v * v * 0.01); } g.computeVertexNormals(); const k = 0.6 + 0.6 * B.R(); B.geo(m, g, -l * 0.1 + t * l * 0.55, 0.012 + 0.034 * B.R() * (1 - Math.abs(t - 0.5)), (B.R() - 0.5) * (0.03 + 0.12 * t), -PI / 2 + 0.5 * (B.R() - 0.3), 0, -PI / 2 + (B.R() - 0.5) * 2.2, null, { col: [k, k, k] }); } });
  const dried = (B, m, x, y, z, l, c) => { B.cyl('straw', 0.003, 0.003, 0.09, x, y - 0.045, z, 0, 0, 0, { seg: 4 }); B.tor('straw', 0.015, 0.0045, x, y - 0.11, z, PI / 2);
    const T = B.T, ns = 11, one = (w, h, px, py, pz, rx, ry, rz, k) => { const g = new T.PlaneGeometry(w, h, 2, 3), P = g.attributes.position; for (let j = 0; j < P.count; j++) { const v = P.getY(j) / h + 0.5; P.setXYZ(j, P.getX(j) * (0.15 + 1.25 * Math.sin(PI * Math.min(1, v * 0.9 + 0.08))), -v * h, Math.abs(P.getX(j)) * 0.7 - v * v * h * 0.25); } g.computeVertexNormals(); B.geo(m, g, px, py, pz, rx, ry, rz, null, { col: c.map((q) => q * k) }); };
    B.tilt(x, y - 0.07, z, 0, B.R() * 6, 0, () => { for (let i = 0; i < ns; i++) { const a = i * 2.4, r = Math.sqrt((i + 0.5) / ns), L = l * (0.8 + 0.28 * B.R()), at = (v) => [Math.cos(a) * r * (0.012 + 0.085 * v * v), -v * L, Math.sin(a) * r * (0.012 + 0.085 * v * v)], e = at(1), h = at(0); B.tube('straw', [h, at(0.5), e], 0.0016, { n: 5, seg: 4, col: c.map((q) => q * 0.7) }); for (let k = 0; k < 9; k++) { const v = 0.3 + 0.7 * k / 9 + 0.04 * B.R(), p = at(v), w = 0.02 + 0.014 * B.R(); one(w, w * 2.7, p[0], p[1], p[2], 0.5 + 0.5 * B.R(), a + k * 2.2, 0, 0.5 + 0.7 * B.R()); } } }); };
  // ---- its things, one by one: the place in town has them all, the hero's own still room takes them level by level (house_still3d.js)
  const STILLS = {
    // shelves in the middle bay: jars of roots, salts and tinctures, each with its mark
    jars(B) {
      const C = ['j1', 'j2', 'j3', 'j4', 'j5', 'main', 'herbliq']; for (const [y, L] of [[1.0, [0.07, 0.055, 0.08, 0.06, 0.075, 0.055, 0.065, 0.07]], [1.42, [0.055, 0.075, 0.06, 0.07, 0.05, 0.08, 0.06]], [1.84, [0.07, 0.06, 0.075, 0.055, 0.065]]]) { const w = y > 1.8 ? 1.0 : 1.4, x0 = y > 1.8 ? 1.12 : 0.86; B.box('dark', w, 0.036, 0.26, x0 + w / 2 - 0.04, y - 0.018, BZ + 0.16); for (const s of [0.1, w - 0.18]) { B.box('dark', 0.04, 0.17, 0.035, x0 + s, y - 0.11, BZ + 0.05); B.box('dark', 0.034, 0.034, 0.25, x0 + s, y - 0.105, BZ + 0.12, -0.72); } L.reduce((x, r, i) => { const h = r * (1.9 + 0.5 * ((i * 7) % 3)); if ((i + Math.round(y * 10)) % 5 === 3) { B.jar(x + r, y, BZ + 0.17, r, h, i % 2 ? 'clay' : 'stoneware', 'cloth'); } else jar(B, x + r, y, BZ + 0.17, r, h, C[(i * 3 + Math.round(y * 7)) % 7], 0.62 + 0.2 * B.R(), i + Math.round(y)); return x + r * 2 + 0.028; }, x0); }
    },
    // under them two great bottles in wicker: the draught in the making, the herb in spirit
    demijohns(B) { demijohn(B, 1.08, -3.62, 0.21, 'main', 0.62); demijohn(B, 1.62, -3.75, 0.23, 'herbliq', 0.55); },
    // the drying rail
    dried(B) {
      B.cyl('iron', 0.012, 0.012, 3.5, 2.3, 2.3, -3.62, 0, 0, PI / 2); for (const x of [0.62, 4.0]) B.cyl('iron', 0.008, 0.008, 0.4, x, 2.48, -3.62); [['herbleaf', 1], ['leaf', [0.12, 0.14, 0.055]], ['leaf', [0.16, 0.1, 0.2]], ['herbleaf', 1], ['leaf', [0.2, 0.14, 0.05]], ['leaf', [0.08, 0.13, 0.085]], ['herbleaf', 1], ['leaf', [0.18, 0.09, 0.05]], ['leaf', [0.11, 0.13, 0.055]]].forEach((q, i) => dried(B, q[0], 0.86 + i * 0.37, 2.3, -3.62, 0.36 + 0.06 * (i % 3), q[1] === 1 ? [0.75, 0.75, 0.75] : q[1]));
    },
    lamp(B) { bracketLamp(B, 4.32, 1.95, FZ + 0.42); B.cyl('iron', 0.012, 0.012, 0.5, 4.32, 1.99, FZ + 0.17, PI / 2); },
    books(B) { B.bookstack(4.95, 0, -3.95, 5, 1.1); B.stool(5.1, -2.5, 0.5, 'dark'); },
    // left of the furnace: crocks, a bucket of charcoal
    crocks(B) { B.jar(-3.1, 0, -3.8, 0.17, 0.42, 'stoneware', 'cloth'); B.jar(-0.35, 0, -3.72, 0.14, 0.34, 'clay', 'cloth'); B.jar(-0.05, 0, -3.85, 0.11, 0.26, 'glazed', true); },
    charcoal(B) { B.lathe('pale', [[0, 0], [0.14, 0], [0.17, 0.26], [0.16, 0.26], [0.135, 0.02]], -1.75, 0, -3.0, 22, 0, 0, 0, { col: [0.5, 0.4, 0.32] }); for (const y of [0.06, 0.2]) B.tor('iron', 0.147 + y * 0.11, 0.006, -1.75, y, -3.0, PI / 2); coals(B, -1.75, 0.16, -3.0, 0.12, 0.12, 50, 0); },
    // the far bay: casks of spirit, a chest of bottles
    casks(B) { B.cradle(-4.95, -3.85, 1.0, 0.3); for (const [x, y] of [[-5.19, 0.13], [-4.71, 0.13], [-4.95, 0.52]]) B.barrel(x, y, -3.85, 0.23, 0.66, { lie: true, tap: true }); B.barrel(-6.0, 0, -3.8, 0.29, 0.82); },
    bottles(B) { B.crate(-4.15, 0, -3.35, 0.5, 0.3, 0.38, 0.2, 'pale', false); for (let i = 0; i < 6; i++) B.bottle(-4.29 + (i % 3) * 0.13, 0.03, -3.43 + Math.floor(i / 3) * 0.15, 0.045, 0.34, i % 2 ? 'glazed' : 'clay'); },
    // the furnace: a round tower of brick, its fire door open, a bath of copper on it with a retort whose beak runs down into a flask
    furnace(B) {
    const R = 0.34, h = 0.92; B.at(AX, 0, AZ, 0, () => {
      B.cyl('mortar', R - 0.03, R - 0.03, h, 0, h / 2, 0, 0, 0, 0, { seg: 26 }); B.cyl('cut', R + 0.09, R + 0.1, 0.08, 0, 0.04, 0, 0, 0, 0, { seg: 26 });
      for (let j = 0; j < 13; j++) { const y = 0.115 + j * 0.0625, n = 13; for (let i = 0; i < n; i++) { const a = (i + (j % 2) * 0.5) / n * PI * 2, c = Math.sin(a), q = Math.cos(a), d = Math.abs(Math.atan2(c, q)); if (y > 0.3 && y < 0.64 && d < 0.36) continue; B.box('brick', 2 * PI * R / n - 0.012, 0.055, 0.07, c * (R - 0.03), y, q * (R - 0.03), 0, a, 0, { col: BRICK(B).map((v) => v * (0.75 + 0.25 * y)) }); } }
      B.box('soot', 0.24, 0.36, 0.02, 0, 0.47, R - 0.2); for (const s of [-1, 1]) B.box('iron', 0.025, 0.38, 0.05, s * 0.125, 0.47, R - 0.02); for (const y of [0.29, 0.65]) B.box('iron', 0.275, 0.028, 0.055, 0, y, R - 0.02); coals(B, 0, 0.31, R - 0.09, 0.1, 0.07, 46, 0.8); B.at(0.13, 0, R - 0.0, -2.1, () => { B.box('iron', 0.24, 0.35, 0.014, -0.12, 0.47, 0); B.tor('iron', 0.02, 0.004, -0.2, 0.47, -0.02); });
      for (const y of [0.24, 0.78]) B.lathe('iron', [[R + 0.006, y - 0.016], [R + 0.014, y - 0.014], [R + 0.014, y + 0.014], [R + 0.006, y + 0.016]], 0, 0, 0, 36);
      B.lathe('cut', [[0, h], [R + 0.05, h], [R + 0.06, h + 0.02], [R + 0.05, h + 0.05], [0, h + 0.05]], 0, 0, 0, 30); const y = h + 0.05; B.lathe('copper', [[0, 0], [0.19, 0], [0.2, 0.09], [0.215, 0.095], [0.215, 0.105], [0.185, 0.103], [0.18, 0.07], [0, 0.07]], 0, y, 0, 32);
      // the retort: a pear of glass, its neck bent over
      vessel(B, ROUND(0.135, 0.05, 0.02), 0, y + 0.05, 0, 'main', 0.52); taper(B, 'glass', [[0, y + 0.29, 0], [0.03, y + 0.37, 0], [0.14, y + 0.4, 0.02], [0.3, y + 0.28, 0.04], [0.47, y + 0.06, 0.07]], (t) => 0.05 - 0.036 * t, 1, { n: 26, seg: 14, col: [1, 1, 1] });
    });
    // the flask it drips into, on a tall stool
    B.stool(AX + 0.5, AZ + 0.08, 0.74, 'dark'); vessel(B, ROUND(0.1, 0.028, 0.09), AX + 0.5, 0.74, AZ + 0.08, 'main', 0.4);
    },
    // the bench: its frame is the contact's (BENCH)
    table(B) { onBench(B, () => { B.table(0.04, 0.62, 1.64, 0.8, BENCH_Y, 'square', 'oak', -PI / 2); }); },
    alembic(B) { const y = BENCH_Y; onBench(B, () => {
      // the big flask on its tripod over a spirit lamp, its beak bent over into a second one
      const fx = 0.06, fz = 0.56, ty = 0.19; tripod(B, fx, y, fz, 0.075, ty); vessel(B, ROUND(0.12, 0.03, 0.1), fx, y + ty - 0.035, fz, 'main', 0.5); B.lathe('brass', [[0, 0], [0.045, 0], [0.05, 0.02], [0.04, 0.05], [0.014, 0.06], [0.012, 0.075], [0, 0.076]], fx, y, fz, 22);
      taper(B, 'glass', [[fx, y + ty + 0.29, fz], [fx, y + ty + 0.36, fz + 0.03], [fx, y + ty + 0.36, fz + 0.16], [fx + 0.02, y + ty + 0.22, fz + 0.34], [fx + 0.03, y + 0.2, fz + 0.44]], (t) => 0.029 - 0.017 * t, 1, { n: 26, seg: 12, up: [1, 0, 0], col: [1, 1, 1] }); vessel(B, ROUND(0.085, 0.026, 0.07), fx + 0.03, y + 0.012, fz + 0.45, 'main', 0.42); B.tor('straw', 0.05, 0.012, fx + 0.03, y + 0.012, fz + 0.45, PI / 2, 0, 0, null, { seg: 20 });
    }); },
    herbs(B) { const y = BENCH_Y; onBench(B, () => {
      // the herb: a tied bunch, stripped leaves, a cone of it in spirit
      sprigs(B, 'herbleaf', 0.2, y, 0.14, 1.9, 0.3, 90); sprigs(B, 'herbleaf', 0.3, y, 0.3, 2.3, 0.26, 70); vessel(B, CONE(0.075, 0.2, 0.021), 0.34, y, 0.62, 'herbliq', 0.42);
    }); },
    // a rack of vials, an open book, small scales, the candle
    vials(B) { const y = BENCH_Y; onBench(B, () => {
      B.at(-0.2, y, 0.86, -PI / 2, () => { B.box('dark', 0.3, 0.016, 0.07, 0, 0.008, 0); B.box('dark', 0.3, 0.012, 0.06, 0, 0.075, 0); for (const s of [-1, 1]) B.box('dark', 0.014, 0.08, 0.06, s * 0.143, 0.04, 0); for (let i = 0; i < 5; i++) { const x = -0.108 + i * 0.054; vessel(B, [[0, 0], [0.011, 0.002], [0.016, 0.012], [0.016, 0.1], [0.019, 0.104], [0.018, 0.108]], x, 0.016, 0, i % 2 ? 'herbliq' : 'main', 0.55 + 0.08 * (i % 3)); B.cyl('pale', 0.014, 0.012, 0.02, x, 0.128, 0, 0, 0, 0, { col: [0.62, 0.45, 0.3] }); } });
    }); },
    book(B) { onBench(B, () => { B.openbook(-0.1, BENCH_Y, 1.2, 1.05, -PI / 2 - 0.15); }); },
    candle(B) { onBench(B, () => { B.candle(0.33, BENCH_Y, 1.28, 0.12, 'stick', 'brass'); }); },
    scales(B) { const y = BENCH_Y; onBench(B, () => {
      B.at(0.28, y, 1.02, -PI / 2, () => { B.lathe('brass', [[0, 0], [0.05, 0], [0.05, 0.01], [0.014, 0.02], [0.007, 0.05], [0.006, 0.2], [0.012, 0.21], [0, 0.225]], 0, 0, 0, 18); B.box('brass', 0.22, 0.006, 0.006, 0, 0.2, 0, 0, 0, 0.07); for (const s of [-1, 1]) { const px = s * 0.107, py = 0.2 + s * 0.0075; B.lathe('brass', [[0, 0], [0.024, 0.004], [0.034, 0.013], [0.032, 0.013], [0.022, 0.007], [0, 0.003]], px, py - 0.125, 0, 18); for (let i = 0; i < 3; i++) { const a = i * 2.09; B.cyl('brass', 0.0009, 0.0009, 0.118, px + Math.cos(a) * 0.016, py - 0.057, Math.sin(a) * 0.016, -Math.sin(a) * 0.28, 0, Math.cos(a) * 0.28, { seg: 4 }); } } });
    }); }
  };
  const onBench = (B, fn) => B.at(BENCH[0], 0, BENCH[1], YAW, fn), allOf = (list) => function* (B) { for (const k of list) { STILLS[k](B); yield; } };
  // the night through leaded panes: a high moon behind thin cloud, roofs far down
  function night(T) {
    const w = WW2 / 2, sh = new T.Shape(); sh.moveTo(-w, 0); sh.lineTo(w, 0); sh.lineTo(w, WS2); sh.absarc(0, WS2, w, 0, PI, false); sh.closePath(); const g = new T.ShapeGeometry(sh, 20), P = g.attributes.position, UV = g.attributes.uv, top = WS2 + w; for (let i = 0; i < P.count; i++) UV.setXY(i, P.getX(i) / WW2 + 0.5, P.getY(i) / top);
    const t = tex(T, 256, 330, (x, W, h) => { const a = x.createLinearGradient(0, 0, 0, h); a.addColorStop(0, '#22386a'); a.addColorStop(0.6, '#5c7cae'); a.addColorStop(1, '#93a8c4'); x.fillStyle = a; x.fillRect(0, 0, W, h); const m = x.createRadialGradient(165, 105, 2, 165, 105, 130); m.addColorStop(0, '#ffffff'); m.addColorStop(0.13, '#eef6ff'); m.addColorStop(0.17, 'rgba(190,215,255,0.6)'); m.addColorStop(1, 'rgba(120,160,230,0)'); x.fillStyle = m; x.fillRect(0, 0, W, h); for (let i = 0; i < 6; i++) { x.fillStyle = 'rgba(200,216,240,0.1)'; x.beginPath(); x.ellipse(40 + i * 43, 125 + 18 * Math.sin(i * 2), 80, 7 + i % 3 * 4, 0.05, 0, 7); x.fill(); } hills(x, W, h, [['#2a3c5c', 0.93, 0.07, 0.4]]);
      for (let j = 0; j < 9; j++) for (let i = -1; i < 7; i++) { x.fillStyle = 'rgba(220,235,255,' + (0.03 + 0.1 * Math.abs(Math.sin(i * 7.3 + j * 3.1))).toFixed(3) + ')'; x.beginPath(); const cx = i * 43 + (j % 2) * 21.5, cy = j * 40; x.moveTo(cx, cy - 40); x.lineTo(cx + 21.5, cy); x.lineTo(cx, cy + 40); x.lineTo(cx - 21.5, cy); x.fill(); } x.strokeStyle = '#0c1018'; x.lineWidth = 3.4; for (let i = -9; i < 16; i++) { x.beginPath(); x.moveTo(i * 43, 0); x.lineTo(i * 43 + h * 0.5375, h); x.moveTo(i * 43, 0); x.lineTo(i * 43 - h * 0.5375, h); x.stroke(); } x.lineWidth = 8; x.strokeRect(0, 0, W, h); x.beginPath(); x.moveTo(W / 2, 0); x.lineTo(W / 2, h); x.stroke(); });
    const me = new T.Mesh(g, new T.MeshBasicMaterial({ map: t, fog: false })); me.position.set(WX2, WY2, BZ + 0.035); me.name = 'stillroom:night'; return me;
  }

  // charcoal, ink, glass, what is in the glasses, the herb's leaves; -> what takes the colour of what is brewed (dye)
  function glasses(K, M) {
    const T = K.T;
    const P = (n, m) => { m.name = n; M[n] = { m, s: [1, 1] }; return m; }; P('coal', new T.MeshStandardMaterial({ color: 0x0c0b0c, roughness: 0.7, vertexColors: true })); P('ink', new T.MeshStandardMaterial({ color: 0x120c08, roughness: 1, vertexColors: true }));
    // (glass: clear where it is looked through, bright at its edge)
    const gl = P('glass', new T.MeshStandardMaterial({ color: 0x86a09c, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.1, envMap: K.envTex(), envMapIntensity: 0.8, depthWrite: false, vertexColors: true, side: T.DoubleSide })); gl.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n float rimG = 1.0 - abs(dot(normalize(vViewPosition), normal)); diffuseColor.a = mix(diffuseColor.a, 0.72, rimG*rimG*rimG);'); }; gl.customProgramCacheKey = () => 'cookery:glass';
    const liq = (n, c, e) => P(n, new T.MeshStandardMaterial({ color: new T.Color(c || '#ffffff'), emissive: new T.Color(c || '#000000').multiplyScalar(c ? e : 0), roughness: 0.16, metalness: 0, vertexColors: true, envMap: K.envTex(), envMapIntensity: 0.22 })); [['j1', '#4a3014'], ['j2', '#24381a'], ['j3', '#5a4c22'], ['j4', '#1a2c36'], ['j5', '#501f14']].forEach((q) => liq(q[0], q[1], 0.03)); const main = liq('main'), herb = liq('herbliq'), leaf = M.leaf.m.clone(); P('herbleaf', leaf);
    return [[main, 'main', 0.42, 0.06], [herb, 'herb', 0.4, 0.035], [leaf, 'herb', 0.75, 0]];
  }

  SC.REGIONS.afkStill = {
    name: 'The Still Room', look: { fog: 0x0a0e18, near: 5.5, far: 30 },
    build: function* (K) {
      const T = K.T, t0 = performance.now(), Q = calls([['copper_still', 3.12, 0, -3.3, -0.1, 1.05], ['herb_shelf', -2.5, 0, BZ + 0.06, 0, 1.0], ['reading_desk', 6.35, 0, -3.15, -0.22, 0.95], ['bookcase_full', 8.75, 0, BZ + 0.1, 0, 0.95], ['rl_goods_potions', 4.35, 0, -2.75, -0.3, 0.95], ['rl_goods_herbs', 7.5, 0, -2.5, -0.35, 1.0]]), root = new T.Group();
      const M = yield* surfaces(half(K), ['oak', 'dark', 'pale', 'plaster', 'linen', 'clay', 'stoneware', 'glazed', 'paper', 'wax', 'glow', 'ember', 'leaf', 'leather', 'wine', 'moss', 'navy', 'black'], { oak: [0.42, 0.32, 0.24], dark: [0.25, 0.195, 0.16], pale: [1.1, 0.92, 0.7], paper: [0.95, 0.88, 0.72] });
      const L = (n, of, c, s, o) => like(M, T, n, of, c, s, o); L('cut', 'plaster', [0.15, 0.175, 0.225], [0.8, 0.8]); L('joint', 'plaster', [0.06, 0.068, 0.088], [0.8, 0.8]); L('slate', 'plaster', [0.055, 0.066, 0.086], [0.9, 0.9], { roughness: 0.95 }); L('slate2', 'plaster', [0.14, 0.15, 0.17], [0.9, 0.9], { roughness: 0.95 }); L('brick', 'plaster', [0.2, 0.095, 0.07], [0.7, 0.7]); L('mortar', 'plaster', [0.16, 0.13, 0.11]); L('soot', 'plaster', [0.03, 0.026, 0.025]); L('copper', 'steel', [0.46, 0.15, 0.07], null, { roughness: 0.42, envMapIntensity: 1.25 }); L('brass', 'steel', [0.66, 0.45, 0.18], null, { roughness: 0.42, envMapIntensity: 1.3 });
      const dyes = glasses(K, M);
      for (const n of ['clay', 'stoneware', 'glazed']) M[n].m.color.multiplyScalar(0.55); LIVE = { name: 'stillroom', T, mats: dyes, fish: [], dyed: '' }; dye();
      yield* parts(K, M, 'stillroom', [['shell', stillShell, true], ['furnace', allOf(['furnace'])], ['things', allOf(['jars', 'demijohns', 'dried', 'lamp', 'books', 'crocks', 'charcoal', 'casks', 'bottles'])], ['bench', allOf(['table', 'alembic', 'herbs', 'vials', 'book', 'candle', 'scales'])]]);
      root.name = 'stillroom:light'; root.scale.setScalar(U); root.add(night(T)); yield; const beam = sunbeam(T, WX2, WY2 + 0.55, WW2 * 0.9, 1.0, [-0.6, -0.95, 1.2], COLD, 0.42, 'stillroom:moon'); beam.position.z = BZ - ZB; root.add(beam); yield;
      const w = (x, z) => local(BENCH, x, z), bc = w(0.04, 0.62), lp = w(0.06, 0.56), cd = w(0.33, 1.28);
      root.add(shade(T, [[bc[0], bc[1], 1.7, 1.2], [AX, AZ, 1.05, 1.05], [AX + 0.5, AZ + 0.08, 0.4, 0.4], [3.12, -3.3, 1.6, 1.4], [1.35, -3.68, 1.2, 0.7], [-2.5, -4.15, 1.3, 0.7], [6.35, -3.15, 1.6, 1.0], [8.75, -4.1, 1.4, 0.6], [4.35, -2.75, 0.8, 0.6], [7.5, -2.5, 0.9, 0.7], [5.1, -2.5, 0.45, 0.45], [-0.25, -3.78, 0.75, 0.5], [-1.75, -3.0, 0.42, 0.42]], 'stillroom:shade'));
      const fl = flames(T, [[AX - 0.03, 0.33, AZ + 0.26, 0.2, 0.26], [AX + 0.05, 0.33, AZ + 0.28, 0.16, 0.2], [lp[0], BENCH_Y + 0.07, lp[1], 0.045, 0.09], [cd[0], BENCH_Y + 0.182 + 0.12, cd[1], 0.028, 0.075]], 'stillroom:flames'); root.add(fl); K.add(root, { receive: true }); yield;
      const g1 = K.glowAt(AX * U, 0.48 * U, (AZ + 0.42) * U, 0.6, 0xff7228, 0.42), g2 = K.glowAt(4.32 * U, 1.76 * U, (FZ + 0.46) * U, 0.55, 0xffb868, 0.5), g3 = K.glowAt(cd[0] * U, (BENCH_Y + 0.34) * U, cd[1] * U, 0.26, 0xffb060, 0.42); K.glowAt(WX2 * U, (WY2 + 0.65) * U, (BZ + 0.2) * U, 1.3, 0x7ca4ff, 0.16);
      K.light((AX + 0.1) * U, 0.75 * U, (AZ + 0.85) * U, 0xff7c34, 1.0, 3.0, 0.13); K.light(3.9 * U, 1.8 * U, (FZ + 0.95) * U, 0xffc078, 1.2, 4.0, 0.05); K.light((WX2 - 0.5) * U, 1.6 * U, (BZ + 1.4) * U, COLD, 2.2, 4.4, 0); K.light(1.5 * U, 1.75 * U, -2.1 * U, 0xffd0a0, 0.6, 3.0, 0.04); yield;
      const puff = (x, y, z, ww, h, n, a) => K.drift({ n, box: [(x - ww) * U, y * U, (z - ww) * U, (x + ww) * U, (y + h) * U, (z + ww) * U], vel: [0.008, 0.06, 0], sway: [0.04, 0.01, 0.03], swayF: 0.6, size: 0.08, grow: 1.8, map: 'puff', col: 0xdce8f4, col2: 0x94a0b4, alpha: a, ef: [0.1, 0.4, 0.1] }); puff(AX + 0.5, 1.02, AZ + 0.08, 0.05, 0.5, 6, 0.24); puff(3.7, 0.9, -3.0, 0.08, 0.6, 7, 0.24);
      K.motes({ n: K.n(40), x0: 1.4, x1: 3.0, z0: -1.9, z1: -0.7, y0: 0.1, y1: 1.05, col: 0xb8d0ff, size: 0.006 }); yield;
      K.anim((t) => { const f = 0.9 + 0.07 * Math.sin(t * 2.3) + 0.05 * Math.sin(t * 7.1 + 1) * Math.sin(t * 3.3); fl.material.uniforms.uT.value = t; M.ember.m.emissiveIntensity = 0.6 * f; g1.material.opacity = 0.42 * f; g2.material.opacity = 0.5 * (0.94 + 0.06 * Math.sin(t * 5.7)); g3.material.opacity = 0.42 * (0.93 + 0.07 * Math.sin(t * 8.3)); });
      yield* settle(K, Q, t0, 500);
    }
  };

  // the kitchen's parts for the hero's own (house_hearth3d.js): where things stand (metres), its pieces, stuffs, flames; fish(root, boards): the tier's fish to be
  // laid on boards, kept in their tier's kind by home(live, tier, kind) each frame the room is shown
  const KITCHEN = { U, ZB, H, YAW, RANGE, PAN_Y, RT, HX, HZ, KX, KY, KW, KH, TX, TZ, TH, local, lightK, PIECES, stuffs, tiles, cotto, chip, brickwork, BRICK, flames, coals, billet, hungPan, plate, loaf, half, like, cloves, FISH, fishGeo, fishMat,
    fish: (T, root, L) => ({ name: 'kitchen', T, mats: [], fish: layFish(T, root, L), dyed: '', ft: -1 }) };
  // the still room's, the same way (house_still3d.js): its pieces, vault, glass; brew(T, dyes): what home() dyes for the draught and the herb of the tier
  const STILL = { BZ, FZ, SPR, RISE, AX, AZ, BENCH, BENCH_Y, PIECES: STILLS, vault, glasses, vessel, ROUND, CONE, JAR, jar, demijohn, dried, tripod, sprigs,
    brew: (T, dyes) => ({ name: 'stillroom', T, mats: dyes, fish: [], dyed: '' }) };
  function home(live, tier, kind) { if (!live) return; const tr = live.name === 'stillroom' ? 'alchemy' : 'cooking', t = Math.max(1, Math.min(12, tier | 0 || 1)), k = kind || DEF[tr]; if (LIVE === live && NOW.trade === tr && NOW.tier === t && NOW.kind === k) return; LIVE = live; NOW = { trade: tr, tier: t, kind: k }; dye(); }
  function gone(live) { if (LIVE === live) { LIVE = null; NOW.trade = null; } }
  window.AFKCookery = { set, hold, HERB, DRAUGHT, FISH, KITCHEN, STILL, home, gone,
    info: function () { const L = LIVE, hex = (i) => L && L.mats[i] ? L.mats[i][0].color.getHexString() : null; return { shop: L ? L.name : null, tier: NOW.tier, kind: NOW.kind, dyed: L ? L.dyed : '', main: hex(0), herb: hex(1), fish: L && L.fish.length ? L.ft + 1 : 0, held: HELD.key && HELD.g && HELD.g.parent ? HELD.key : '' }; } };
})();
