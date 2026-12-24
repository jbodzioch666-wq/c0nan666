/* ==========================================================================
 * DEPTHCRAWL AFK - house_shrine3d.js  (the hero's house: the shrine, the last room of the stone wing; housekit3d.js says how a room is written)
 * ==========================================================================
 * A quiet chapel to nobody in particular: a stone altar with a niche, and light. The hero kneels at its left, never before it. A level at a time:
 *   1  the altar with its two candles in a bare stone room, a slim window that lays the evening on it, two plain benches, wild flowers in a jar
 *   2  slabs, a red runner to the altar, two tall candle stands, a cushion to kneel on
 *   3  dressed stone, the altar on a step under a moulded arch, banks of small candles at both sides
 *   4  the faction's banners, a censer on its chain with a thread of smoke, better benches
 *   5  a rose window over the altar and its colours on the floor, flowers in tall jars, glazed windows beside it
 *   6  squared floor, gilded stands with fire bowls, a ring of candles overhead, gilt on the arch, a night of small gold stars round the rose
 * ========================================================================== */
(function () {
  'use strict';
  const H = window.AFKHouse, S = window.AFKSanctum && window.AFKSanctum.CHAMBER, C = window.AFKCookery && window.AFKCookery.KITCHEN; if (!H || !S || !C) return;
  const PI = Math.PI, KIT = H.kit, { bell } = KIT, ZB = -4.2, HT = 4.76, CANDLE = KIT.CANDLE, KS = 1.12, RX = 0, RY = 3.72, RR = 0.67, LX = -2.95;
  const up = (lv) => lv < 3 ? 0 : 0.17;   // (the step the altar stands on)
  const wins = (lv) => lv < 3 ? [[LX, 1.847, 0.55, 1.5]] : lv < 5 ? [[LX, 1.85, 0.55, 1.9]] : [[LX, 1.8, 0.62, 2.0], [-LX, 1.8, 0.62, 2.0]];
  const light = (lv) => (x, z) => 0.3 + 0.5 * bell(x, 0, 1.5) * bell(z, -3.2, 2.0) + 0.24 * bell(x, LX, 0.9) + (lv > 2 ? 0.17 : 0.04) * bell(x, 0, 3.2) + (lv > 4 ? 0.05 : 0);

  // the rose: twelve petals round a sun, a ring of small rounds, in lead (colours of a dusk; no sign of any faith)
  function rose(x, w) {
    const c = w / 2, R = w * 0.485; x.fillStyle = '#0a0806'; x.fillRect(0, 0, w, w); let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, glass = (h, sat, l, path) => { x.save(); x.beginPath(); path(); x.clip(); const g = x.createRadialGradient(c, c, 0, c, c, R), k = l * (0.9 + 0.22 * rnd()); g.addColorStop(0, `hsl(${h},${sat}%,${k * 1.25}%)`); g.addColorStop(1, `hsl(${h},${sat}%,${k * 0.8}%)`); x.fillStyle = g; x.fillRect(0, 0, w, w); for (let i = 0; i < 16; i++) { x.fillStyle = 'rgba(' + (i % 2 ? '255,255,230' : '20,10,20') + ',0.07)'; x.beginPath(); x.arc(rnd() * w, rnd() * w, 6 + rnd() * 26, 0, 7); x.fill(); } x.restore(); x.beginPath(); path(); x.lineWidth = w * 0.009; x.strokeStyle = '#0c0a08'; x.stroke(); };
    const arc = (r0, r1, a, b) => () => { x.arc(c, c, r1 * R, a, b); x.arc(c, c, r0 * R, b, a, true); x.closePath(); };
    for (let i = 0; i < 24; i++) glass(i % 2 ? 222 : 236, 62, i % 2 ? 30 : 24, arc(0.86, 0.985, i * PI / 12, (i + 1) * PI / 12));
    for (let i = 0; i < 12; i++) { const a = i * PI / 6, b = a + PI / 6, m = a + PI / 12; glass(i % 2 ? 208 : 262, 55, 30, arc(0.3, 0.86, a, b)); glass([354, 28, 10][i % 3], 78, [38, 52, 44][i % 3], () => { const p = (r, t) => [c + Math.cos(t) * r * R, c + Math.sin(t) * r * R], q = (r, t) => p(r, t); const A = p(0.31, m), t = p(0.8, m), l = q(0.62, m - 0.27), r = q(0.62, m + 0.27); x.moveTo(...A); x.quadraticCurveTo(...l, ...t); x.quadraticCurveTo(...r, ...A); x.closePath(); }); glass(44, 80, 58, () => { const t = a; x.arc(c + Math.cos(t) * 0.73 * R, c + Math.sin(t) * 0.73 * R, 0.062 * R, 0, 7); }); }
    for (let i = 0; i < 12; i++) glass(i % 2 ? 40 : 24, 85, i % 2 ? 60 : 50, arc(0.15, 0.3, i * PI / 6, (i + 1) * PI / 6)); glass(48, 90, 74, () => x.arc(c, c, 0.15 * R, 0, 7));
  }
  const P = {
    // the stones round the rose: two rings and twelve spokes that end in round arches
    rose(B, gilt) {
      const z = ZB; for (const [r, t] of [[RR + 0.13, 0.1], [RR + 0.02, 0.055]]) B.tor('stone', r, t, RX, RY, z + 0.03, 0, 0, 0, null, { seg: 64, sc: [1, 1, 0.9] }); const n = 24; for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 2 * PI, r = RR + 0.26; B.box('stone', 2 * PI * r / n - 0.012, 0.18, 0.2, RX + Math.cos(a) * r, RY + Math.sin(a) * r, z + 0.0, 0, 0, a - PI / 2, { col: KIT.GREY(B, 1.02) }); }
      B.tor('stone', RR * 0.31, 0.02, RX, RY, z - 0.05, 0, 0, 0, null, { seg: 40 }); for (let i = 0; i < 12; i++) { const a = i * PI / 6, c = Math.cos(a), s = Math.sin(a); B.tube('stone', [[RX + c * RR * 0.31, RY + s * RR * 0.31, z - 0.05], [RX + c * RR * 0.66, RY + s * RR * 0.66, z - 0.05]], 0.016, { n: 1, seg: 8 }); B.tube('stone', [[RX + c * RR * 0.8, RY + s * RR * 0.8, z - 0.05], [RX + c * RR, RY + s * RR, z - 0.05]], 0.016, { n: 1, seg: 8 }); B.tor('stone', RR * 0.073, 0.009, RX + c * RR * 0.73, RY + s * RR * 0.73, z - 0.05, 0, 0, 0, null, { seg: 18 }); }
      if (gilt) { B.tor('gold', RR + 0.075, 0.012, RX, RY, z + 0.1, 0, 0, 0, null, { seg: 72 }); B.tor('gold', RR + 0.355, 0.01, RX, RY, z + 0.11, 0, 0, 0, null, { seg: 72 }); }
    },
    // the arch over the altar: half pillars with leaf caps, two orders of mouldings
    *arch(B, y0, gilt) {
      const w = 1.02, h = 2.02 + y0, z = ZB + 0.12; for (const s of [-1, 1]) { B.lathe('stone', [[0.15, 0], [0.15, 0.08], [0.12, 0.12], [0.125, 0.16], [0.09, 0.21], [0.085, h - 0.3], [0.1, h - 0.28], [0.088, h - 0.25], [0.115, h - 0.12], [0.15, h - 0.06], [0.15, h], [0, h]], s * w, 0, z + 0.02, 20); for (let i = 0; i < 8; i++) { const a = i * PI / 4; B.tilt(s * w + Math.cos(a) * 0.1, h - 0.2, z + 0.02 + Math.sin(a) * 0.1, 0, -a, 0, () => B.sph(gilt ? 'gold' : 'stone', 0.045, 0, 0.02, 0, [0.35, 1.5, 0.75], { seg: 10 })); } B.box('stone', 0.36, 0.12, 0.36, s * w, 0.06, z); } yield;
      const top = 0.5, A = (r, y, zz, t, m, n) => { const Q = []; for (let i = 0; i <= n; i++) { const a = i / n * PI; Q.push([Math.cos(a) * r, h + 0.02 + Math.sin(a) * y, zz]); } B.tube(m, Q, t, { n: 48, seg: 10 }); }; A(w, w * top, z + 0.02, 0.085, 'stone', 24); A(w + 0.13, w * top + 0.13, z - 0.02, 0.06, 'stone', 24); A(w - 0.1, w * top - 0.1, z - 0.03, 0.045, 'stone', 24); if (gilt) A(w + 0.06, w * top + 0.06, z + 0.08, 0.013, 'gold', 24);
    },
    step(B, m) { for (const [w, d, y] of [[3.3, 1.5, 0.045], [2.75, 1.22, 0.128]]) { B.box(m, w, 0.085, d, 0, y, ZB + d / 2, 0, 0, 0, { col: [0.95, 0.94, 0.92] }); B.box(m, w + 0.04, 0.026, d + 0.02, 0, y + 0.032, ZB + d / 2); } },
    // a bench to kneel at: a sloped board, a pad
    kneeler(B, x, z, ry, pad) { B.at(x, 0, z, ry, () => { for (const s of [-1, 1]) { B.box('oak', 0.045, 0.74, 0.26, s * 0.27, 0.37, 0.18); B.box('oak', 0.05, 0.07, 0.6, s * 0.27, 0.035, 0.02); } B.box('oak', 0.6, 0.03, 0.34, 0, 0.77, 0.17, 0.32); B.box('oak', 0.5, 0.05, 0.03, 0, 0.45, 0.22); B.box('oak', 0.52, 0.04, 0.32, 0, 0.12, -0.14); if (pad) B.sph(pad, 0.5, 0, 0.155, -0.14, [0.5, 0.075, 0.31], { seg: 20 }); B.openbook(0, 0.795, 0.16, 0.8, 0, 0.32); }); },
    flowers(B, x, y, z, k, cols, seed) { B.jar(x, y, z, 0.07 * k, 0.2 * k, 'glazed'); for (let i = 0; i < 13; i++) { const a = i * 2.4 + seed, r = (0.03 + 0.12 * (i % 5) / 4) * k, h = (0.34 + 0.13 * ((i * 7) % 5) / 4) * k, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r * 0.8; B.tube('moss', [[x, y + 0.15 * k, z], [x + (X - x) * 0.4, y + h * 0.65, z + (Z - z) * 0.4], [X, y + h, Z]], 0.0032 * k, { n: 5, seg: 5 }); const m = cols[i % cols.length]; for (let j = 0; j < 6; j++) { const b = j * PI / 3 + i; B.sph(m, 0.02 * k, X + Math.cos(b) * 0.022 * k, y + h + 0.004 + Math.sin(b) * 0.016 * k, Z + 0.006 + Math.sin(b) * 0.01 * k, [1, 0.8, 0.5], { seg: 7 }); } B.sph('straw', 0.009 * k, X, y + h + 0.006 * k, Z + 0.016 * k, null, { seg: 6 }); if (i % 2) B.sph('moss', 0.04 * k, x + (X - x) * 0.7, y + h * 0.62, z + (Z - z) * 0.7, [0.35, 1, 0.12], { seg: 7 }); } },
    // three steps of iron with a row of small candles on each
    bank(B, x, z, ry, n, m) { B.at(x, 0, z, ry, () => { for (const s of [-1, 1]) { B.box(m, 0.024, 0.74, 0.024, s * 0.42, 0.37, 0.16); B.box(m, 0.024, 1.02, 0.024, s * 0.42, 0.51, -0.16); B.box(m, 0.024, 0.024, 0.34, s * 0.42, 0.3, 0); } for (let j = 0; j < 3; j++) { const y = 0.74 + j * 0.14, zz = 0.16 - j * 0.16; B.box(m, 0.9, 0.018, 0.13, 0, y, zz); B.box(m, 0.9, 0.035, 0.008, 0, y + 0.01, zz + 0.065); for (let i = 0; i < n; i++) { const px = -0.38 + 0.76 * i / (n - 1) + 0.012 * (B.R() - 0.5), h = 0.05 + 0.1 * B.R(); B.cyl('wax', 0.019, 0.021, h, px, y + 0.01 + h / 2, zz, 0, 0, 0, { seg: 12 }); if ((i * 5 + j * 3) % 7) B.lick(px, y + 0.012 + h, zz, 0.95); } } }); },
    bench(B, x, z, ry, l, fine) { B.at(x, 0, z, ry, () => { B.box('oak', l, 0.045, 0.34, 0, 0.45, 0); for (const s of [-1, 1]) { B.box('oak', 0.055, 0.44, 0.32, s * (l / 2 - 0.12), 0.22, 0); if (fine) { B.box('dark', 0.05, 0.92, 0.07, s * (l / 2 - 0.03), 0.46, -0.17); B.sph('dark', 0.04, s * (l / 2 - 0.03), 0.95, -0.17); } } B.box('oak', l - 0.2, 0.05, 0.03, 0, 0.2, 0); if (fine) { B.box('oak', l - 0.06, 0.2, 0.026, 0, 0.78, -0.17); B.box('oak', l - 0.06, 0.05, 0.03, 0, 0.55, -0.17); } }); },
    // a stand as high as a man, a wide bowl of fire on it
    bowl(B, x, z, m) { B.lathe(m, [[0, 0], [0.2, 0], [0.21, 0.025], [0.12, 0.06], [0.05, 0.1], [0.032, 0.18], [0.05, 0.24], [0.026, 0.3], [0.024, 0.62], [0.05, 0.68], [0.024, 0.74], [0.022, 1.02], [0.06, 1.08], [0.05, 1.12], [0.16, 1.18], [0.225, 1.27], [0.235, 1.3], [0.215, 1.3], [0.15, 1.215], [0, 1.19]], x, 0, z, 32); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; B.sph(m, 0.045, x + Math.cos(a) * 0.19, 0.03, z + Math.sin(a) * 0.19, [1.2, 0.7, 1.2]); } }
  };

  const DIM = {};
  H.room('shrine', {
    wing: 'stone', size: { x0: -6.0, x1: 6.0, zb: ZB, h: HT }, middle: 0, aisle: -0.2,
    step: (lv) => [0, 1, 1, 2, 2, 3, 3][lv],
    shell: (lv) => ({ floor: ['flags', 'flags', 'slabs', 'slabs', 'slabs', 'slabs', 'chequer'][lv], win: wins(lv), posts: [-1.72, 1.72], skip: [[-1.6, 1.6]], light: light(lv) }),
    level(r, lv, d) {
      const y = up(lv), [a, b] = KIT.cloth(d), gilt = lv > 5, metal = gilt ? 'gold' : lv > 3 ? 'brass' : 'iron';
      // ---- 1: the altar, a window, silence
      r.prop('altar' + (y ? 'up' : ''), 'house_shrine', 0, y, ZB + 0.06, 0, { scale: KS, none: (B) => { B.box('stone', 1.1, 0.95, 0.55, 0, 0.475, 0.3); } }); r.shade('altar', 0, ZB + 0.45, y ? 3.4 : 1.6, y ? 1.9 : 1.1);
      r.glow('niche', 0, y + 1.5 * KS, ZB + 0.75, 1.9, 0xffb860, lv < 5 ? 0.34 : 0.24); r.glow('ca', -0.36 * KS, y + 1.14 * KS, ZB + 0.5, 0.7, CANDLE, 0.6); r.glow('cb', 0.3 * KS, y + 1.12 * KS, ZB + 0.55, 0.7, CANDLE, 0.6); r.lamp('altar', 0, y + 1.75, ZB + 1.35, 0xffb464, [0, 2.3, 2.3, 2.3, 2.3, 2.1, 2.1][lv], 9, 0.06); r.lamp('day', LX + 0.7, 2.2, ZB + 1.3, 0xffd09a, lv < 5 ? 1.5 : 1.7, 8, 0);
      r.make(lv < 2 ? 'kneel1' : 'kneel2', (B) => P.kneeler(B, 1.5, -1.95, -0.5 - PI, lv > 1 ? 'red' : null)); r.shade('kneel', 1.5, -1.95, 0.75, 0.75);
      r.air('motes', (K) => K.motes({ n: K.n(46), x0: -1.7, x1: 0.2, z0: -1.9, z1: -0.7, y0: 0.1, y1: 1.4, col: 0xffe0b0, size: 0.006 }));
      const by = lv < 4; r.make(by ? 'bench1' : 'bench4', function* (B) { for (const s of [-1, 1]) { P.bench(B, s * 3.25, -1.95, -s * 2.3, 1.7, !by); yield; if (lv > 3) P.bench(B, s * 4.25, -1.35, -s * 2.3, 1.7, true); yield; } }); for (const s of [-1, 1]) r.shade('bench' + s, s * 3.25, -1.95, 1.7, 1.5);
      if (lv < 5) r.make('flowers1', (B) => { P.flowers(B, 0.92, y, ZB + 0.55, 1.25, ['linen', 'blue', 'linen', 'ochre'], 1); }); if (lv < 5) { r.bracket('lampR', 2.5, 2.2, ZB + (lv > 2 ? 0.1 : 0), lv < 3 ? 1.5 : 1.2); }
      if (lv === 1) { r.make('plain1', (B) => { B.crate(3.9, 0, ZB + 0.45, 0.62, 0.4, 0.45, 0.12, 'old', false); for (let i = 0; i < 9; i++) B.cyl('wax', 0.017, 0.018, 0.34, 3.72 + (i % 5) * 0.08, 0.4, ZB + 0.38 + (i > 4 ? 0.13 : 0), 0.1, 0, 0.12 * (B.R() - 0.5), { seg: 9 }); B.broom(4.5, ZB + 0.2, 0.1); }); r.shade('plain1', 3.9, ZB + 0.45, 0.8, 0.6); return; }
      // ---- 2: somebody comes here every day
      r.make('runner' + (lv > 3 ? 'b' : ''), (B) => { B.rug(0, -1.15, 1.16, 3.5, 0, lv > 3 ? a : 'red', lv > 3 ? a : 'brown', lv > 3 ? b : 'ochre'); });
      if (lv < 6) { r.make('stands' + (lv > 3 ? 'b' : ''), function* (B) { for (const s of [-1, 1]) { const F = []; S.stand(B, F, s * (lv > 2 ? 1.92 : 1.35), ZB + (lv > 2 ? 1.1 : 0.7), 1.4, 5); F.forEach((f) => B.lick(f[0], f[1] - 0.004, f[2], 1.1)); yield; } }); }
      for (const s of [-1, 1]) if (lv < 6) { const x = s * (lv > 2 ? 1.92 : 1.35), z = ZB + (lv > 2 ? 1.1 : 0.7); r.glow('stand' + s, x, 1.55, z + 0.05, 1.6, CANDLE, 0.34); r.shade('stand' + s, x, z, 0.5, 0.5); } r.lamp('stands', 1.7, 1.8, ZB + 1.7, CANDLE, 1.6, 7, 0.06);
      if (lv < 3) return;
      // ---- 3: the arch and the banks of candles
      r.make('step3', (B) => P.step(B, 'stone')); r.make(gilt ? 'arch6' : 'arch3', (B) => P.arch(B, y, gilt));
      r.make(gilt ? 'banks6' : 'banks3', function* (B) { for (const s of [-1, 1]) { P.bank(B, s * 2.98, ZB + 0.55, -s * 0.12, 8, metal); yield; } }); for (const s of [-1, 1]) { r.glow('bank' + s, s * 2.98, 1.02, ZB + 0.65, 1.9, 0xff9c48, 0.42); r.shade('bank' + s, s * 2.98, ZB + 0.5, 1.1, 0.6); } r.lamp('banks', -2.7, 1.5, ZB + 1.3, CANDLE, 1.5, 6, 0.08);
      if (lv < 4) return;
      // ---- 4: the house's colours, a censer
      r.make('banners', (B) => { for (const s of [-1, 1]) KIT.banner(B, s * 4.45, 3.35, ZB + 0.1, 0.8, 2.0, a, b); }); const cx = 1.25, cz = -2.05, ch = 2.05;
      r.make('censer', (B) => { B.cyl('iron', 0.006, 0.006, HT - ch - 0.5, cx, (HT + ch + 0.5) / 2, cz); B.tor(metal, 0.03, 0.006, cx, ch + 0.5, cz); for (let i = 0; i < 3; i++) { const t = i * 2.094; B.tube('iron', [[cx, ch + 0.48, cz], [cx + Math.cos(t) * 0.115, ch + 0.07, cz + Math.sin(t) * 0.115]], 0.0045, { n: 1, seg: 5 }); } B.lathe(metal, [[0, -0.1], [0.05, -0.1], [0.055, -0.085], [0.025, -0.065], [0.09, -0.025], [0.125, 0.035], [0.125, 0.07], [0.115, 0.07], [0.11, 0.04], [0, 0.0]], cx, ch, cz, 28); B.lathe(metal, [[0.12, 0.085], [0.12, 0.1], [0.095, 0.15], [0.05, 0.195], [0.02, 0.21], [0.026, 0.235], [0, 0.25]], cx, ch, cz, 28); for (let i = 0; i < 9; i++) { const t = i * 2 * PI / 9; B.box(metal, 0.012, 0.03, 0.01, cx + Math.cos(t) * 0.118, ch + 0.078, cz + Math.sin(t) * 0.118, 0, -t, 0); B.sph('ember', 0.012, cx + Math.cos(t + 0.35) * 0.09, ch + 0.07, cz + Math.sin(t + 0.35) * 0.09, null, { seg: 6 }); } });
      r.air('smoke', (K) => { const u = KIT.U; K.drift({ n: 26, box: [(cx - 0.05) * u, (ch + 0.16) * u, (cz - 0.05) * u, (cx + 0.05) * u, (ch + 1.7) * u, (cz + 0.05) * u], vel: [0.012, 0.075, 0.004], sway: [0.045, 0, 0.03], swayF: 0.55, size: 0.085, col: 0xc8bcae, k: 0.55, alpha: 0.085, front: 0.5, ef: [0.1, 0.35, 0.1] }); });
      if (lv < 5) return;
      // ---- 5: the rose
      r.make(gilt ? 'rose6' : 'rose5', (B) => P.rose(B, gilt));
      r.make('side5', (B) => { for (const s of [-1, 1]) B.at(s * 5.93, 0, -0.3, -s * PI / 2, () => KIT.banner(B, 0, 3.7, 0.03, 1.25, 2.5, a, b)); });
      r.obj('roseglass', ({ T }) => {
        const g = new T.Group(), t = S.tex(T, 768, 768, rose), m = new T.Mesh(new T.CircleGeometry(RR + 0.01, 64), new T.MeshBasicMaterial({ map: t, color: 0xffffff, fog: false })); m.material.color.setScalar(1.25); m.position.set(RX, RY, ZB + 0.025); m.name = 'shrine:rose'; g.add(m);
        // its colours on the floor and the runner, laid long by a low sun, soft at the edge
        const p = S.tex(T, 256, 256, (x, w) => { rose(x, w); x.globalCompositeOperation = 'destination-in'; const q = x.createRadialGradient(w / 2, w / 2, w * 0.2, w / 2, w / 2, w / 2); q.addColorStop(0, '#fff'); q.addColorStop(0.85, 'rgba(255,255,255,.8)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(0, 0, w, w); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#000'; x.fillRect(0, 0, w, w); });
        const f = new T.Mesh(new T.PlaneGeometry(1.6, 2.1), AFKPost.beam(new T.MeshBasicMaterial({ map: p, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }))); f.material.color.setScalar(0.34); f.rotation.x = -PI / 2; f.position.set(0.32, 0.024, -1.75); f.renderOrder = 3; f.name = 'shrine:rosefloor'; g.add(f);
        const k = [[-RR, 0], [RR, 0], [0, -RR], [0, RR]], V = [], U = [], I = []; k.forEach(([u, v], j) => { const n = V.length / 3; const far = [0.32 + u * 1.05, 0.03, -1.75 - v * 1.3]; const w = j < 2 ? [0, 0.12] : [0.12, 0]; for (const s of [-1, 1]) { V.push(RX + u * 0.7 + w[0] * s * 3, RY + v * 0.7 + w[1] * s * 3, ZB + 0.06, far[0] * 1 + w[0] * s * 4, far[1], far[2] + w[1] * s * 4); U.push(s * 0.5 + 0.5, 1, s * 0.5 + 0.5, 0); } I.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); });
        const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(V, 3)); G.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); G.setIndex(I); const at = S.tex(T, 32, 64, (x, w, h) => { const im = x.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const e = 255 * Math.pow(Math.sin(PI * (i + 0.5) / w), 2) * Math.pow(1 - j / h, 1.2) * (j < 5 ? j / 5 : 1); im.data.set([e, e, e, 255], (j * w + i) * 4); } x.putImageData(im, 0, 0); });
        const s = new T.Mesh(G, AFKPost.beam(new T.MeshBasicMaterial({ map: at, color: 0x120d0b, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false }))); s.renderOrder = 4; s.name = 'shrine:roseair'; g.add(s); return g;
      });
      r.glow('rose', RX, RY, ZB + 0.3, 2.9, 0xe0a0b0, 0.08); r.lamp('rose', 0.2, 2.6, -2.2, 0xf0b0a0, 1.2, 6, 0);
      r.make('flowers5', (B) => { for (const s of [-1, 1]) { B.lathe('stone', [[0, 0], [0.17, 0], [0.17, 0.05], [0.1, 0.09], [0.085, 0.42], [0.15, 0.48], [0.16, 0.53], [0, 0.53]], s * 1.5, 0, ZB + 0.55 + 1.05, 20); P.flowers(B, s * 1.5, 0.53, ZB + 1.6, 1.5, s < 0 ? ['linen', 'red', 'linen'] : ['linen', 'blue', 'linen'], s + 2); } }); for (const s of [-1, 1]) r.shade('fl' + s, s * 1.5, ZB + 1.6, 0.45, 0.45);
      if (lv < 6) return;
      // ---- 6: gold and fire
      const BX = 2.02, BZ = ZB + 1.25; r.make('bowls6', (B) => { for (const s of [-1, 1]) { P.bowl(B, s * BX, BZ, 'gold'); C.coals(B, s * BX, 1.24, BZ, 0.16, 0.16, 60, 0.7); for (const [x, z, k] of [[0, 0.02, 4.2], [-0.07, 0.06, 2.8], [0.08, 0.05, 3.2]]) B.lick(s * BX + x, 1.27, BZ + z, k); } });
      r.obj('fire6', ({ T }) => { const L = []; for (const s of [-1, 1]) L.push([s * BX, 1.24, BZ, 0.4, 0.66], [s * BX - 0.05, 1.24, BZ + 0.05, 0.3, 0.46], [s * BX + 0.06, 1.24, BZ + 0.04, 0.28, 0.52], [s * BX, 1.24, BZ + 0.07, 0.34, 0.4]); const f = C.flames(T, L, 'shrine:flames'); f.userData.tick = (t) => { f.material.uniforms.uT.value = t; }; return f; });
      for (const s of [-1, 1]) { r.glow('bowl' + s, s * BX, 1.48, BZ + 0.05, 2.3, 0xff8a34, 0.5); r.shade('bowl' + s, s * BX, BZ, 0.55, 0.55); r.lamp('bowl' + s, s * (BX - 0.1), 1.85, BZ + 0.5, 0xff9a48, 2.0, 7, 0.1); }
      r.make('stars6', (B) => { let i = 0; for (const [n, rr] of [[14, 1.32], [18, 1.62]]) for (let k = 0; k < n; k++) { const t = -0.35 + (PI + 0.7) * (k + (rr > 1.5 ? 0.5 : 0)) / (n - 1), x = RX + Math.cos(t) * rr, yy = RY + Math.sin(t) * rr * 0.72; if (yy > HT - 0.12 || Math.abs(x) > 1.6 && Math.abs(x) < 1.9) continue; i++; const z = i % 3 ? 0.045 : 0.065; for (let j = 0; j < 4; j++) B.geo('gold', new B.T.OctahedronGeometry(z, 0), x, yy, ZB + 0.05, 0, 0, j * PI / 4, [j % 2 ? 0.16 : 0.2, j % 2 ? 0.62 : 1, 0.16]); } });
      r.make('ring6', (B) => { for (const X of [-2.55, 2.55]) { const Y = 3.2, Z = -1.9, R = 0.4; for (let i = 0; i < 4; i++) { const t = i * PI / 2 + 0.4; B.tube('iron', [[X + Math.cos(t) * R, Y, Z + Math.sin(t) * R], [X, HT - 0.1, Z]], 0.006, { n: 1, seg: 5 }); } B.tor('gold', R, 0.024, X, Y, Z, PI / 2, 0, 0, null, { seg: 64 }); B.tor('gold', R, 0.012, X, Y + 0.06, Z, PI / 2, 0, 0, null, { seg: 64 }); for (let i = 0; i < 9; i++) { const t = i * 2 * PI / 9, x = X + Math.cos(t) * R, z = Z + Math.sin(t) * R; B.lathe('gold', [[0, 0], [0.04, 0.012], [0.045, 0.022], [0, 0.026]], x, Y + 0.06, z, 14); B.cyl('wax', 0.013, 0.014, 0.12, x, Y + 0.145, z); B.lick(x, Y + 0.207, z, 1); } } }); for (const s of [-1, 1]) r.glow('ring' + s, s * 2.55, 3.35, -1.9, 1.5, 0xffb868, 0.2);
    },
    view: (lv) => ({ at: [0, lv < 5 ? 1.3 : 2.15, -2.8], from: [0.35, lv < 5 ? 2.0 : 2.1, 6.0], w: 6.4, h: lv < 5 ? 3.1 : 4.55, narrow: { at: [-0.25, lv < 5 ? 1.3 : 2.15, -2.8], from: [0.25, 2.0, 6.0], w: 3.3, h: lv < 5 ? 2.75 : 4.5 } }),
    stand: () => ({ x: -1.12, z: -2.08, yaw: 2.55, home: 'pray', via: [[-0.5, -1.0]] }),
    // (a chapel is dimmer than the rooms before it: its candles are what one sees by)
    tick(Q, d, Rm) { const lv = Rm.lv || 0, L = KIT.LIGHT.stone[[0, 1, 1, 2, 2, 3, 3][lv]]; if (!DIM[lv]) { const o = DIM[lv] = Object.assign({}, L), k = lv < 5 ? 0.8 : 0.72; o.hemi = [L.hemi[0], L.hemi[1], L.hemi[2] * k]; o.key = [L.key[0], L.key[1] * k]; } if (Q.focus === 'shrine') Q.light = DIM[lv]; },
    glimpse(B) { B.box('stone', 0.9, 0.95, 0.4, 0, 0.475, 0.25); B.box('red', 0.5, 0.5, 0.42, 0, 0.72, 0.25); for (const x of [-0.3, 0.02, 0.3]) { const h = 0.14 + 0.08 * Math.abs(x); B.cyl('wax', 0.022, 0.024, h, x, 0.95 + h / 2, 0.3); B.lick(x, 0.955 + h, 0.3, 1.2); } P.flowers(B, 0.62, 0, 0.45, 1.2, ['linen', 'blue'], 1); }
  });
})();
