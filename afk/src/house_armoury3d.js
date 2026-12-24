/* ==========================================================================
 * DEPTHCRAWL AFK - house_armoury3d.js  (the hero's house: the armoury; housekit3d.js says how a room is written)
 * ==========================================================================
 * What the hero wears in fights stands in the light in the middle of it: the very armour, on a carved wooden figure of the hero's own build (`figure`: the
 * class's body file of the worn chest's look and tier, the head left out, bare skin turned into the figure's wood), helm and cape with it, the weapon and the
 * off-hand on the wall beside it. The hero stands at its shoulder with a cloth, never before it.
 *   1  a bare room: the figure on a plank step, the weapon on two pegs, an iron-bound chest, a bench with oil and rags, two spears in the corner
 *   2  boards and a dado, the weapon rack, the off-hand on the wall, a chest of mail
 *   3  the whetstone, oils on their shelf, painted shields, a training post, cloth behind the figure
 *   4  the faction's banners, a wall of blades, candles at both sides of a proper dais, a carpet
 *   5  a master at arms' hall: a parade cuirass, fine pieces on a dressed table, a chandelier, brass and gold on dais and boards
 * ========================================================================== */
(function () {
  'use strict';
  const H = window.AFKHouse, A = window.AFKWorkshops, WS = A && A.WOODSHOP, J = window.AFKJoinery; if (!H || !WS || !J) return;
  const PI = Math.PI, KIT = H.kit, U = KIT.U, ZB = -4.2, { bell } = A.kit, SX = 0.95, SZ = -2.9, WP = 2.75;   // (the figure; the middle of the weapon's wall)
  const SIZE = { warden: 1, purse: 0.68, pyro: 0.62, stalker: 1.1, lantern: 1.08, vow: 0.8, reaver: 1.06, hex: 1 };   // (a class's height against a man's)
  const light = (x, z) => 0.6 + 0.62 * bell(x, SX, 2.2) * bell(z, -2.9, 2.0) + 0.2 * bell(x, WP, 1.6);

  // ================================================================== the figure
  // bare skin by its colour (hue in degrees, saturation, value), at the neck and on the arms: tools/afk-icons/page.js finds it the same way
  const PALE = ['(h<34.||h>350.)&&s>.16&&s<.62&&v>.42', '(h<34.||h>335.)&&s>.16&&s<.66&&v>.36'], SKIN = { warden: PALE, purse: PALE, pyro: PALE, stalker: PALE, vow: ['(h<35.||h>345.)&&s>.1&&v>.12', '(h<34.||h>335.)&&s>.08&&s<.6&&v>.4'], reaver: ['h>33.&&h<75.&&s>.17&&v>.22', 'h>33.&&h<75.&&s>.17&&v>.22'], hex: ['(h<18.||h>352.)&&s>.42&&v>.25', '(h<18.||h>352.)&&s>.42&&v>.25'], lantern: ['h>8.&&h<48.&&s>.2&&v>.12', 'h>8.&&h<48.&&s>.2&&v>.12'] };
  const b64 = (s, Type) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Type(u.buffer); };
  const LOAD = {}, load = (key, file) => LOAD[key] || (LOAD[key] = new Promise((res) => { const got = () => window.AFKArt && window.AFKArt[key] || null; if (got()) return res(got()); const s = document.createElement('script'); s.src = 'art/heroes/' + file + '.js'; s.async = true; s.onload = () => res(got()); s.onerror = () => { delete LOAD[key]; res(null); }; document.head.appendChild(s); }));
  const rest = () => new Promise((res) => setTimeout(res, 0));
  const points = (d) => { const p = b64(d.p, Uint16Array), b = d.box, o = new Float32Array(p.length); for (let i = 0; i < p.length; i++) { const a = i % 3; o[i] = b[a] + (b[a + 3] - b[a]) * p[i] / 65535; } return o; };
  // a mesh of a hero's art file; pos: its points (moved already), ix: its triangles, sk: how much a point may be bare skin (1 neck, 2 arm)
  async function mesh(P, d, name, cls, tier, pos, ix, sk) {
    const T = P.T, FN = window.AFKFinish, pic = (w, srgb) => !d.tex[w] ? Promise.resolve(null) : new Promise((res) => { const im = new Image(); im.onload = () => { const t = new T.Texture(im); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; res(t); }; im.onerror = () => res(null); im.src = d.tex[w]; });
    const fin = d.tex.mask && FN ? FN.get(FN.famOf(name, cls), tier, cls) : null, t = await Promise.all([pic('col', true), pic('nrm'), pic('mr'), fin || sk ? pic('mask') : null, fin ? pic('glow') : null]);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(b64(d.n, Int8Array), 3, true)); g.setAttribute('uv', new T.BufferAttribute(b64(d.uv, Uint16Array), 2, true)); g.setIndex(new T.BufferAttribute(ix, 1));
    if (sk) g.setAttribute('aSk', new T.BufferAttribute(sk, 1)); await rest(); if (fin) { FN.edges(T, g, 1); await rest(); }
    const m = new T.MeshStandardMaterial({ map: t[0], normalMap: t[1], roughness: 0.8, metalness: 0, side: T.DoubleSide }); if (t[2]) { m.roughnessMap = m.metalnessMap = t[2]; m.metalness = 0.62; m.roughness = 1; m.envMap = P.mats.steel.m.envMap; m.envMapIntensity = 1.1; }
    const f = fin && t[3] ? FN.apply(T, m, { fin, mask: t[3], glow: t[4], lum: d.tex.lum, box: d.box }) : null, U3 = { value: t[3] }, S = SKIN[cls];
    if (f || sk) {
      m.onBeforeCompile = (sh) => {
        if (f) f(sh); if (!sk) return; sh.uniforms.uWdMask = U3;
        sh.vertexShader = 'attribute float aSk; varying float vSk; varying vec3 vWd;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSk = aSk; vWd = position;');
        sh.fragmentShader = 'uniform sampler2D uWdMask; varying float vSk; varying vec3 vWd;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          float wd = 0.; { vec3 c = pow(max(texture2D(map, vMapUv).rgb, 0.), vec3(1. / 2.2)); float v = max(c.r, max(c.g, c.b)), q = v - min(c.r, min(c.g, c.b)), s = q / max(v, 1e-4), h = q < 1e-4 ? 0. : v == c.r ? mod((c.g - c.b) / q, 6.) * 60. : v == c.g ? ((c.b - c.r) / q + 2.) * 60. : ((c.r - c.g) / q + 4.) * 60.;
            bool on = vSk > 1.5 ? (${S[1]}) : vSk > .5 ? (${S[0]}) : false; vec4 k = texture2D(uWdMask, vMapUv); if (on) wd = 1. - smoothstep(.12, .3, k.r + k.g + k.b);
            float gr = .5 + .5 * sin(vWd.x * 210. + sin(vWd.y * 23.) * 2.2 + vWd.z * 160.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.15, .068, .032) * (.78 + .3 * gr) * (.75 + .35 * smoothstep(.3, .8, v)), wd); }`);
      };
      m.customProgramCacheKey = () => 'armoury' + (f ? 1 : 0) + (sk ? cls : ''); if (f) AFKPost.shine(m, FN.SHINE, FN.OWN); m.addEventListener('dispose', () => { if (t[3]) t[3].dispose(); if (t[4]) t[4].dispose(); });
    }
    const o = new T.Mesh(g, m); o.name = 'house:worn'; return o;
  }
  // windings laid as the normals are
  function faced(pos, nrm, ix) { let bad = 0, all = 0; const e = (a, b, k) => pos[a * 3 + k] - pos[b * 3 + k]; for (let i = 0; i + 2 < ix.length; i += 3 * Math.max(1, Math.floor(ix.length / 6000))) { const a = ix[i], b = ix[i + 1], c = ix[i + 2], x = e(b, a, 1) * e(c, a, 2) - e(b, a, 2) * e(c, a, 1), y = e(b, a, 2) * e(c, a, 0) - e(b, a, 0) * e(c, a, 2), z = e(b, a, 0) * e(c, a, 1) - e(b, a, 1) * e(c, a, 0); all++; if (x * nrm[a * 3] + y * nrm[a * 3 + 1] + z * nrm[a * 3 + 2] < 0) bad++; } if (bad > all * 0.7) for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } return ix; }

  async function figure(P, g, d, set, key) {
    const T = P.T, G = d.gear, cls = d.cls, F = await load('hero_' + key, key); if (!F || P.dead) return []; const out = [], h = F.h || 1.75, k = SIZE[cls] * 1.75 / h, Jt = F.joints, hk = (Jt.top[1] - Jt.neck[1]) / 0.3;
    const pos = points(F), si = b64(F.si, Uint8Array), sw = b64(F.sw, Uint8Array), n = pos.length / 3, hair = F.hair ? b64(F.hair, Uint8Array) : null, free = F.free ? b64(F.free, Uint8Array) : null, sk = new Float32Array(n), off = new Uint8Array(n), back = new Float32Array(60).fill(1e9); await rest();
    const grp = F.hosts.map((s) => s === 'head' ? 1 : s === 'neck' ? 2 : /^(sh|el|hand)/.test(s) ? 3 : 0), A0 = 0.13;
    for (let i = 0; i < n; i++) {
      const w = [0, 0, 0, 0]; for (let c = i * 4; c < i * 4 + 4; c++) w[grp[si[c]]] += sw[c] / 255;
      let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; off[i] = w[1] > 0.4 || hair && hair[i] || free && free[i] ? 1 : 0;
      sk[i] = w[3] > 0.5 ? 2 : y > Jt.neck[1] - 0.24 * hk && Math.abs(x) < 0.15 * hk ? 1 : 0;
      if (w[3] > 0) { const s = x < 0 ? 'shR' : 'shL', q = Jt[s], a = A0 * w[3] * (x < 0 ? 1 : -1), c = Math.cos(a), e = Math.sin(a), X = x - q[0], Y = y - q[1]; x = pos[i * 3] = q[0] + X * c - Y * e; y = pos[i * 3 + 1] = q[1] + X * e + Y * c; }   // (the arms a little nearer the sides)
      else if (Math.abs(x) < 0.3 * hk) { const b = Math.floor(y / 0.04); if (b >= 0 && b < 60 && z < back[b]) back[b] = z; }
    }
    await rest(); const ix0 = b64(F.i, F.i32 ? Uint32Array : Uint16Array), ix = []; for (let i = 0; i < ix0.length; i += 3) if (off[ix0[i]] + off[ix0[i + 1]] + off[ix0[i + 2]] < 2) ix.push(ix0[i], ix0[i + 1], ix0[i + 2]);
    const I = faced(pos, b64(F.n, Int8Array), n > 65535 ? new Uint32Array(ix) : new Uint16Array(ix)); await rest(); out.push(await mesh(P, F, key, cls, G.chest.tier, pos, I, sk));
    // its wooden head and neck
    const B = J.maker(T, P.S, P.mats, 5), hy = Jt.neck[1], hz = Jt.top[2], over = G.head && set.helm && !(set.fit && set.fit.helm && set.fit.helm.seat);   // (smaller inside a closed helm)
    B.lathe('oak', [[0, 0], [0.056, 0], [0.047, 0.05], [0.045, 0.085], [0.05, 0.097], [0.066, 0.125], [0.081, 0.175], [0.087, 0.22], [0.081, 0.265], [0.06, 0.3], [0.03, 0.319], [0, 0.323]].map((q) => [q[0] * hk * (over ? 0.84 : 1), q[1] * hk * (over ? 0.9 : 1)]), 0, hy - 0.03 * hk, hz - 0.01, 30, 0, 0, 0, { sc: [1, 1, 1.16] }); out.push(B.done());
    // the helm on it: worn on the skull (a cap, a circlet: `seat`) or over it
    if (G.head && set.helm) { const f = Object.assign({ w: 1.32, top: 0.02 }, set.fit && set.fit.helm), D = await load('gear_' + set.helm, set.helm); if (D) { const b = D.box, S = f.seat, q = points(D), top = Jt.top[1] - 0.012 * hk; let s, y0; if (S) { s = 0.086 * hk / S.rim[0]; y0 = top - (f.at || S.at) * hk - S.rim[3] * s; } else { s = f.w * 0.158 * hk / (b[3] - b[0]); y0 = top + f.top * hk - b[4] * s; } const sy = f.sy || 1, z0 = hz - 0.01 - (S ? (S.rim[1] + S.rim[2]) / 2 : (b[2] + b[5]) / 2) * s, x0 = -(b[0] + b[3]) / 2 * s; if (!S) y0 = top + f.top * hk - b[4] * s * sy;
      const m = await mesh(P, D, set.helm, cls, G.head.tier, q, faced(q, b64(D.n, Int8Array), b64(D.i, D.i32 ? Uint32Array : Uint16Array)), null); m.scale.set(s, S ? s : s * sy, s); m.position.set(x0, y0, z0); if (f.tip) { m.rotation.x = f.tip; m.position.y += Math.sin(-f.tip) * 0.02; } out.push(m); } }
    // the cape: off the back, height by height, falling straight from where it is pushed out furthest
    if (set.cape) { const D = await load('gear_' + set.cape, set.cape); if (D) { const b = D.box, q = points(D), sh = Math.hypot(Jt.shR[0] - Jt.shL[0], Jt.shR[1] - Jt.shL[1]), sx = 1.7 * sh / (b[3] - b[0]), sy = (Jt.neck[1] - 0.2) / (b[4] - b[1]), sz = (sx + sy) / 2, fr = new Float32Array(60).fill(-1e9), pu = new Float32Array(60); let c = 0;
      for (let i = 0; i < q.length; i += 3) { q[i] *= sx; q[i + 1] = q[i + 1] * sy + Jt.neck[1] + 0.01; q[i + 2] = q[i + 2] * sz + Jt.neck[2] - 0.035; const y = Math.floor(q[i + 1] / 0.04); if (y >= 0 && y < 60 && q[i + 2] > fr[y]) fr[y] = q[i + 2]; }
      for (let i = 59; i >= 0; i--) { if (back[i] < 1e8 && fr[i] > -1e8) c = Math.min(c, back[i] - 0.018 - fr[i]); pu[i] = c; }
      for (let i = 0; i < q.length; i += 3) { const y = Math.max(0, Math.min(58.99, q[i + 1] / 0.04 - 0.5)), a = Math.floor(y); q[i + 2] += pu[a] + (pu[a + 1] - pu[a]) * (y - a); }
      out.push(await mesh(P, D, set.cape, cls, G.chest.tier, q, faced(q, b64(D.n, Int8Array), b64(D.i, D.i32 ? Uint32Array : Uint16Array)), null)); } }
    out.forEach((m) => { const w = new T.Group(); w.scale.setScalar(k); w.add(m); m.userData.wrap = w; }); return out.map((m) => m.userData.wrap);
  }

  // ================================================================== small things
  function blade(B, x, y, z, l, k, rz) { const w = 0.046 + (k % 2) * 0.012; B.tilt(x, y, z, 0, 0, rz || 0, () => { const s = new B.T.Shape(); s.moveTo(-w / 2, -0.17); s.lineTo(-w / 2, -l + 0.09); s.lineTo(0, -l); s.lineTo(w / 2, -l + 0.09); s.lineTo(w / 2, -0.17); s.closePath(); B.geo('steel', new B.T.ExtrudeGeometry(s, { depth: 0.003, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.008, bevelSegments: 1 }), 0, 0, 0, 0, 0, 0, null, { box: true, col: [1.15, 1.15, 1.2] }); B.box('dark', w * 0.2, l * 0.6, 0.0125, 0, -0.17 - l * 0.32, 0.0015); B.cyl('iron', 0.011, 0.011, 0.2 + (k % 3) * 0.02, 0, -0.165, 0.002, 0, 0, PI / 2); for (const q of [-1, 1]) B.sph('iron', 0.016, q * (0.1 + (k % 3) * 0.01), -0.165, 0.002); B.cyl('leather', 0.014, 0.015, 0.13, 0, -0.09, 0.002); B.sph(k % 2 ? 'brass' : 'iron', 0.024, 0, -0.012, 0.002, [1, 1, 0.6], { seg: 14 }); }); }
  function spear(B, x, z, l, rx, rz, kind, tassel) { B.tilt(x, 0, z, rx, 0, rz, () => { B.cyl('oak', 0.014, 0.016, l, 0, l / 2, 0); B.cyl('iron', 0.018, 0.02, 0.12, 0, l + 0.03, 0, 0, 0, 0, { seg: 12 }); const s = new B.T.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.045, 0.06, 0.024, 0.15); s.lineTo(0, 0.28); s.lineTo(-0.024, 0.15); s.quadraticCurveTo(-0.045, 0.06, 0, 0); B.geo('steel', new B.T.ExtrudeGeometry(s, { depth: 0.002, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 1 }), 0, l + 0.08, -0.001, 0, 0, 0, null, { box: true, col: [1.1, 1.1, 1.15] });
    if (kind) { const a = new B.T.Shape(); a.moveTo(0.012, 0); a.quadraticCurveTo(0.12, -0.07, 0.17, -0.1); a.quadraticCurveTo(0.21, 0.03, 0.17, 0.16); a.quadraticCurveTo(0.12, 0.11, 0.012, 0.09); a.closePath(); B.geo('steel', new B.T.ExtrudeGeometry(a, { depth: 0.003, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.006, bevelSegments: 1 }), 0, l - 0.02, -0.0015, 0, 0, 0, null, { box: true }); } if (tassel) B.curtain(0, l - 0.04, 0, 0.07, 0.17, tassel, { folds: 5, amp: 0.012 }); }); }
  // a breastplate with its shoulders and tassets, in steel and gold, for show
  function parade(B, x, y, z, ry, s) { B.at(x, y, z, ry, () => { const T = B.T, g = new T.LatheGeometry([[0.2, 0], [0.19, 0.05], [0.172, 0.13], [0.19, 0.22], [0.222, 0.34], [0.232, 0.44], [0.2, 0.54], [0.105, 0.6], [0.086, 0.63]].map((q) => new T.Vector2(q[0] * s, q[1] * s)), 44), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i) / s, Z = p.getZ(i), f = Z > 0 ? 1 + 0.16 * Math.exp(-Math.pow((Y - 0.34) / 0.13, 2)) + 0.05 * Math.exp(-Math.pow(X / (0.03 * s), 2)) : 1; p.setXYZ(i, X, Y * s, Z * 0.7 * f); } g.computeVertexNormals(); B.geo('steel', g, 0, 0, 0, 0, 0, 0, null, { uvs: [1.4, 0.8], col: [1.15, 1.15, 1.25] });
    B.tor('gold', 0.088 * s, 0.01 * s, 0, 0.625 * s, 0, PI / 2, 0, 0, null, { sc: [1, 0.72, 1], seg: 36 }); for (let i = 0; i < 9; i++) { const q = i / 9 * PI * 2; B.tilt(0, 0.4 * s, 0.178 * s, 0, 0, q, () => B.box('gold', 0.008 * s, 0.05 * s, 0.006, 0, 0.058 * s, 0)); } B.sph('gold', 0.032 * s, 0, 0.4 * s, 0.178 * s, [1, 1, 0.45], { seg: 18 });
    for (const q of [-1, 1]) { for (let j = 0; j < 4; j++) { B.sph('steel', (0.112 - j * 0.006) * s, q * (0.212 + j * 0.022) * s, (0.5 - j * 0.045) * s, 0, [0.95, 0.62, 1.05], { seg: 20, rz: q * -0.4, col: [1.1, 1.1, 1.2] }); } B.tor('gold', 0.1 * s, 0.006 * s, q * 0.282 * s, 0.355 * s, 0, PI / 2, q * 0.4, 0, null, { sc: [0.85, 1.05, 1], seg: 28 }); } for (let i = 0; i < 3; i++) B.lathe(i === 2 ? 'gold' : 'steel', [[(0.206 + i * 0.012) * s, (-0.02 - i * 0.055) * s], [(0.194 + i * 0.012) * s, (0.05 - i * 0.055) * s]], 0, 0, 0, 34, 0, 0, 0, { sc: [1, 1, 0.74] }); }); }
  function ringMail(T, M) { if (M.mail) return null; const c = document.createElement('canvas'), n = 64; c.width = c.height = n; const x = c.getContext('2d'); x.fillStyle = '#404040'; x.fillRect(0, 0, n, n); x.lineWidth = 3; for (let r = -1; r < 5; r++) for (let q = -1; q < 5; q++) { x.strokeStyle = r % 2 ? '#d8d8d8' : '#a8a8a8'; x.beginPath(); x.arc(q * 16 + (r % 2 ? 8 : 0), r * 16, 9.4, 0, 7); x.stroke(); } const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; const m = new T.MeshStandardMaterial({ color: 0x15171a, map: t, bumpMap: t, bumpScale: 1.6, metalness: 0.15, roughness: 0.62, envMap: M.steel.m.envMap, envMapIntensity: 0.25, side: T.DoubleSide }); m.name = 'mail'; M.mail = { m, s: [0.1, 0.1] }; return m; }
  const HOLD = { pyro: 1.55, reaver: 1.4, vow: 1.0, warden: 1.05, hex: 0.62, purse: 0.55, lantern: 0.78 };

  H.room('armoury', {
    wing: 'timber', size: { x0: -5.2, x1: 5.4, zb: ZB, h: 3.0 }, middle: 1.0,
    step: (lv) => [0, 1, 2, 2, 3, 3][lv],
    shell: (lv) => ({ floor: ['rough', 'rough', 'boards', 'boards', 'parquet', 'parquet'][lv], dado: [null, null, 'boards', 'boards', 'panel', 'panel'][lv], win: [lv < 2 ? [-1.35, 1.7, 0.95, 0.9] : [-1.35, 1.74, 1.25, 1.1]], posts: [-2.45, -0.3, 4.2], light: lv < 2 ? (x, z) => 0.82 * light(x, z) : light, land: 0.62 }),

    level(r, lv, d) {
      const g = d.gear || {}, set = (window.AFKBody && window.AFKBody.gearSet({ cls: d.cls, gear: g }, false)) || {}, pick = window.AFKBody && window.AFKBody.pick, key = g.chest && pick && pick({ cls: d.cls, people: d.people, gear: g }, false), Hm = 1.75 * (SIZE[d.cls] || 1), top = [0, 0.14, 0.16, 0.18, 0.26, 0.26][lv], up = Math.max(0, 1.72 - Hm) * 0.72, Y = top + up, [a, b] = KIT.cloth(d), DW = 0.62;
      r.obj('mail', ({ T, P }) => { const m = ringMail(T, P.mats); if (m) P.h.keep.add(m); return null; });
      // ---- the figure on its dais (short heroes on a block, so that it is looked in the eye), in the best light of the room
      r.make('dais:' + lv, (B) => {
        if (lv < 3) { B.box(lv < 2 ? 'old' : 'oak', 1.24, 0.035, 0.96, SX, top - 0.018, SZ); for (let i = 1; i < 5; i++) B.box('black', 0.006, 0.002, 0.95, SX - 0.62 + i * 0.248, top + 0.0005, SZ); for (const q of [-1, 1]) B.box('dark', 1.16, top - 0.036, 0.05, SX, (top - 0.036) / 2, SZ + q * 0.42); for (const q of [-1, 1]) B.box('dark', 0.05, top - 0.036, 0.84, SX + q * 0.56, (top - 0.036) / 2, SZ); }
        else { const m = lv > 3 ? 'dark' : 'oak'; for (const [R, y0, y1] of lv > 3 ? [[0.8, 0, 0.13], [0.64, 0.13, top]] : [[0.76, 0, top]]) { B.cyl(m, R, R + 0.012, y1 - y0 - 0.03, SX, (y0 + y1 - 0.03) / 2, SZ, 0, 0, 0, { seg: 8 }); B.cyl('oak', R + 0.03, R + 0.03, 0.03, SX, y1 - 0.015, SZ, 0, 0, 0, { seg: 8 }); if (lv > 4) B.cyl('gold', R + 0.034, R + 0.034, 0.008, SX, y1 - 0.034, SZ, 0, 0, 0, { seg: 8 }); } if (lv > 3) B.cyl(a, 0.56, 0.56, 0.006, SX, top + 0.003, SZ, 0, 0, 0, { seg: 40 }); }
        if (up > 0.03) { B.cyl('dark', DW * 0.52, DW * 0.56, up - 0.04, SX, top + (up - 0.04) / 2, SZ, 0, 0, 0, { seg: 32 }); for (const y of [top + 0.03, Y - 0.03]) { B.cyl('oak', DW * 0.58, DW * 0.6, 0.05, SX, y - 0.004, SZ, 0, 0, 0, { seg: 32 }); if (lv > 4) B.cyl('gold', DW * 0.605, DW * 0.605, 0.012, SX, y - 0.004, SZ, 0, 0, 0, { seg: 32 }); } }
      }); r.shade('dais', SX, SZ, lv > 2 ? 1.95 : 1.6, lv > 2 ? 1.9 : 1.3);
      const ry = -0.12;
      if (key) r.obj('cuirass' + g.chest.fam + g.chest.tier + ':' + key + (g.head ? 'h' + g.head.tier : '') + ':' + lv, ({ T, P }) => {
        const o = new T.Group(); o.position.set(SX, Y, SZ); o.rotation.y = ry; P.pend++;
        const here = () => { let q = o; while (q && q !== P.group) q = q.parent; return !!q; };   // (still, or already, in the room)
        figure(P, o, d, set, key).then(async (L) => { for (let i = 0; i < 300 && !here() && !P.dead; i++) await new Promise((res) => setTimeout(res, 30)); P.pend--; if (!P.dead && here()) L.forEach((m) => { P.add(m, { into: o }); }); else L.forEach((w) => w.traverse((m) => { if (m.isMesh && m.name === 'house:worn') { m.geometry.dispose(); for (const k of ['map', 'normalMap', 'roughnessMap']) if (m.material[k]) m.material[k].dispose(); m.material.dispose(); } })); }, (e) => { P.pend--; console.warn('armoury', e); }); return o;
      });
      else { r.prop('stand', 'armour_stand', SX, top, SZ, ry, {}); if (g.head && set.helm) r.art('helm', set.helm, SX, top + 1.71, SZ, 0, ry, 0, { fit: 0.36, tier: g.head.tier, cls: d.cls }); }
      r.lamp('show', SX - 0.35, 2.0, SZ + 1.75, 0xffe2bc, [0, 1.9, 2.3, 2.5, 2.7, 2.9][lv], 4.6, 0); r.lamp('day', -1.2, 1.8, ZB + 1.2, 0xffd4a0, [0, 0.8, 1.3, 1.4, 1.4, 1.4][lv], 6, 0);
      // ---- the weapon on its wall, the off-hand with it from level 2
      const wy = 1.76, wide = d.cls === 'pyro' || d.cls === 'reaver' || d.cls === 'stalker';
      r.make('pegs:' + wide + (lv > 3), (B) => { const w = wide ? 1.8 : 1.4; B.box(lv > 3 ? 'dark' : 'old', w, 0.11, 0.035, WP, wy - 0.07, ZB + 0.045); if (lv > 3) for (const q of [-1, 1]) B.box('brass', 0.05, 0.13, 0.04, WP + q * (w / 2 - 0.02), wy - 0.07, ZB + 0.046); for (const q of [-1, 1]) { B.cyl('iron', 0.011, 0.012, 0.15, WP + q * (wide ? 0.42 : 0.17), wy - 0.055, ZB + 0.12, PI / 2 - 0.25); B.sph('iron', 0.016, WP + q * (wide ? 0.42 : 0.17), wy - 0.036, ZB + 0.19); } });
      if (g.weapon && (set.weapon || set.bow)) r.art('weapon', set.weapon || set.bow, WP, wy, ZB + 0.13, set.bow ? -PI / 2 : 0, 0, set.bow ? -PI / 2 : PI / 2, { fit: set.bow ? 1.5 : HOLD[d.cls] || 1, tier: g.weapon.tier, cls: d.cls });
      const off = set.shield ? [set.shield, 0.78] : set.quiver ? [set.quiver, 0.78] : set.offhand ? [set.offhand, 0.42] : set.book ? [set.book, 0.34] : set.censer ? [set.censer, 0.46] : null, low = !!(set.book || set.censer);
      if (lv > 1 && g.offhand && off) { r.art('off', off[0], WP, low ? 0.5 : set.offhand ? 1.5 : 1.12, low ? -3.72 : ZB + (set.shield ? 0.07 : 0.14), 0, set.book ? PI / 2 : 0, set.offhand ? PI / 2 : set.quiver ? 0.2 : 0, { fit: off[1], back: !!set.shield, foot: low, tier: g.offhand.tier, cls: d.cls }); if (set.offhand) r.make('pegs2', (B) => { for (const q of [-0.1, 0.1]) B.cyl('iron', 0.009, 0.009, 0.14, WP + q, 1.48, ZB + 0.1, PI / 2 - 0.25); }); if (set.shield || set.quiver) r.make('hook', (B) => B.cyl('iron', 0.011, 0.011, 0.12, WP, 1.36, ZB + 0.06, PI / 2 - 0.3)); }
      // ---- the bench under it: rags and oil; the chest
      r.make('bench:' + (lv > 3), (B) => { B.bench(WP, -3.72, 1.5, 0, lv > 3 ? 'dark' : 'oak', 0.48); B.jar(WP + 0.55, 0.5, -3.74, 0.055, 0.13, 'clay'); B.bottle(WP + 0.4, 0.5, -3.8, 0.035, 0.17, 'glazed'); B.bolt(WP - 0.52, 0.55, -3.7, 0.05, 0.28, 'linen', 0.2, PI / 2); }); r.shade('bench', WP, -3.72, 1.7, 0.55);
      r.make('chest:' + (lv > 3), (B) => { B.at(-1.35, 0, -3.62, 0, () => { const m = lv > 3 ? 'dark' : 'oak'; B.crate(0, 0, 0, 1.0, 0.46, 0.52, 0, m); for (const q of [-0.34, 0.34]) B.box('iron', 0.055, 0.475, 0.54, q, 0.238, 0); B.box('iron', 0.11, 0.13, 0.012, 0, 0.36, 0.266); B.tor('iron', 0.028, 0.007, 0, 0.33, 0.28); }); }); r.shade('chest', -1.35, -3.62, 1.2, 0.75);
      r.bracket('lampL', -0.3, 2.06, ZB, [0, 1.0, 1.3, 1.3, 1.3, 1.3][lv]); if (lv > 1) r.bracket('lampR', 4.2, 2.06, ZB, 1.2);

      if (lv === 1) {
        r.make('spears1', (B) => { spear(B, -2.05, ZB + 0.42, 1.85, -0.17, 0.05); spear(B, -2.2, ZB + 0.4, 1.7, -0.17, -0.04); }); r.make('bucket', (B) => { B.barrel(4.65, 0, -3.65, 0.27, 0.5, { open: 'black', m: 'old' }); B.sack(4.0, 0, -3.8, 0.21, 0.5, { m: 'sacking' }); B.broom(3.75, ZB + 0.3, 0.2); }); r.shade('bucket', 4.5, -3.65, 1.3, 0.7);
        r.make('stool', (B) => B.stool(3.7, -2.75, 0.46, 'old')); r.shade('stool', 3.7, -2.75, 0.42, 0.42); return;
      }
      // ---- 2
      r.prop('rack', 'weapon_rack', -3.62, 0, ZB + 0.08, 0, { none: (B) => { B.box('dark', 1.6, 0.08, 0.36, 0, 0.12, 0.2); B.box('dark', 1.6, 0.07, 0.05, 0, 1.15, 0.1); for (let i = 0; i < 6; i++) spear(B, -0.6 + i * 0.24, 0.24, 1.35, -0.06, 0, i % 3 === 1); } }); r.shade('rack', -3.62, -3.9, 1.8, 0.55);
      r.make('mailchest', (B) => { const x = -2.5, z = -2.75, y = 0.44; B.at(x, 0, z, 0.35, () => { for (const q of [-1, 1]) { B.box('dark', 0.92, y, 0.03, 0, y / 2, q * 0.25); B.box('dark', 0.03, y, 0.47, q * 0.445, y / 2, 0); B.box('iron', 0.05, y + 0.01, 0.55, q * 0.3, y / 2, 0); } B.box('black', 0.88, 0.02, 0.47, 0, 0.24, 0); B.tilt(0, y, -0.265, -0.42, 0, 0, () => { B.box('dark', 0.94, 0.5, 0.035, 0, 0.25, 0); for (const q of [-1, 1]) B.box('iron', 0.05, 0.51, 0.045, q * 0.3, 0.25, 0); });
        for (const [q, s] of [[-0.2, 1], [0.2, 0.9], [0.0, 1.05]]) B.sph('mail', 0.2, q, 0.36, 0.0, [1.05 * s, 0.62, 1], { seg: 22 }); B.curtain(0.12, y + 0.02, 0.283, 0.5, 0.34, 'mail', { folds: 6, amp: 0.018 }); B.box('mail', 0.5, 0.012, 0.16, 0.12, y + 0.022, 0.205); }); }); r.shade('mailchest', -2.5, -2.75, 1.15, 0.85);
      r.make('spears', (B) => { for (let i = 0; i < 3; i++) spear(B, 4.55 + i * 0.17, ZB + 0.42 + i * 0.02, 1.95 - i * 0.05, -0.16, 0.02 * (1 - i), i === 1); });
      if (lv === 2) { r.make('stool', (B) => B.stool(3.7, -2.75, 0.46, 'oak')); r.shade('stool', 3.7, -2.75, 0.42, 0.42); return; }
      // ---- 3
      r.prop('wheel', 'whetstone_wheel', 3.95, 0, -2.55, -0.75, { none: (B) => { B.lathe('stoneware', [[0, -0.05], [0.3, -0.05], [0.31, 0], [0.3, 0.05], [0, 0.05]], 0, 0.66, 0, 34, PI / 2); for (const s of [-1, 1]) B.box('oak', 0.75, 0.6, 0.05, 0, 0.3, s * 0.13); } }); r.shade('wheel', 3.95, -2.55, 1.0, 0.85);
      r.make('oils', (B) => { B.shelf(4.82, 1.5, ZB + 0.01, 0.85, 0.2, 2, 0.34, 'dark'); [4.52, 4.66, 4.8].forEach((x, i) => B.bottle(x, 1.516, ZB + 0.12, 0.04, 0.17 + i * 0.02, i % 2 ? 'glazed' : 'clay')); B.bolt(5.05, 1.56, ZB + 0.12, 0.045, 0.24, 'linen', 0, PI / 2); B.jar(4.6, 1.856, ZB + 0.12, 0.06, 0.13, 'stoneware', true); B.jar(4.8, 1.856, ZB + 0.12, 0.05, 0.16, 'clay', 'cloth'); });
      r.make('shields', (B) => { WS.painted(B, -4.25, 2.1, ZB + 0.09, 0.5, 0.62, 'heater', a, b); WS.painted(B, -3.62, 2.13, ZB + 0.09, 0.56, 0.56, 'round', b, a); WS.painted(B, -2.99, 2.1, ZB + 0.09, 0.5, 0.62, 'heater', a, b); });
      r.make('post', (B) => { const x = -4.35, z = -2.25; B.at(x, 0, z, 0.5, () => { B.box('dark', 0.8, 0.09, 0.12, 0, 0.045, 0); B.box('dark', 0.12, 0.09, 0.8, 0, 0.045, 0); B.cyl('oak', 0.055, 0.065, 1.62, 0, 0.85, 0); B.cyl('oak', 0.035, 0.035, 0.98, 0, 1.3, 0.0, 0, 0, PI / 2); B.lathe('sacking', [[0, 0], [0.13, 0.01], [0.17, 0.12], [0.16, 0.3], [0.2, 0.5], [0.19, 0.6], [0.08, 0.67], [0, 0.68]], 0, 0.8, 0, 26, 0, 0, 0, { sc: [1.05, 1, 0.8] }); B.sph('sacking', 0.115, 0, 1.63, 0, [0.95, 1.15, 1], { seg: 20 }); for (const y of [0.9, 1.12]) B.tor('leather', 0.176, 0.014, 0, y, 0, PI / 2, 0, 0, null, { sc: [1.05, 0.82, 1.6], seg: 30 }); B.tor('bark', 0.085, 0.012, 0, 1.5, 0, PI / 2); for (let i = 0; i < 5; i++) B.tilt(-0.02 + i * 0.02, 1.2 + (i % 3) * 0.08, 0.158, 0, 0, 0.7 - i * 0.35, () => B.box('dark', 0.006, 0.12, 0.004, 0, 0, 0)); }); WS.shield(B, x + 0.46, 1.12, z - 0.12, 0.5, 0.5, 'round', 0, 0.5, true); }); r.shade('post', -4.35, -2.25, 1.1, 1.0);
      if (lv === 3) { r.make('hanging', (B) => { B.curtain(SX, 2.52, ZB + 0.2, 1.5, 2.1, 'linen', { folds: 13, amp: 0.022, rod: 'dark' }); }); r.make('rug', (B) => B.rug(1.0, -1.5, 2.4, 1.1, 0, 'brown', 'leather', 'ochre')); return; }
      // ---- 4
      r.make('drape:' + (lv > 4), (B) => { B.curtain(SX, 2.66, ZB + 0.2, 1.7, 2.56, a, { folds: 15, amp: 0.026, rod: lv > 4 ? 'gold' : 'dark' }); B.box(b, 1.68, 0.05, 0.01, SX, 0.17, ZB + 0.245); });
      r.make('banners', (B) => { KIT.banner(B, SX - 1.25, 2.5, ZB + 0.42, 0.42, 1.35, a, b); KIT.banner(B, 4.2, 2.56, ZB + 0.42, 0.42, 1.0, a, b); });
      r.make('steelwall', (B) => { B.box('dark', 1.5, 0.07, 0.03, WP, 2.4, ZB + 0.045); for (let i = 0; i < 6; i++) blade(B, WP - 0.62 + i * 0.248, 2.45, ZB + 0.085, 0.5 + (i % 2) * 0.05, i); });
      r.make('stands:' + (lv > 4), (B) => { for (const q of [-1, 1]) { const x = SX + q * 1.02, z = SZ - 0.62; B.lathe(lv > 4 ? 'brass' : 'iron', [[0, 0], [0.14, 0], [0.13, 0.02], [0.03, 0.05], [0.016, 0.1], [0.016, 0.6], [0.028, 0.62], [0.016, 0.64], [0.015, 1.18], [0.06, 1.21], [0.07, 1.23], [0, 1.23]], x, 0, z, 20); } }); r.stick('s1', SX - 1.02, 1.23, SZ - 0.62, 0.2); r.stick('s2', SX + 1.02, 1.23, SZ - 0.62, 0.2);
      r.make('rug', (B) => B.rug(1.0, -1.35, 3.0, 1.15, 0, a, 'brown', b));
      if (lv === 4) return;
      // ---- 5
      r.make('table', (B) => { const x = -2.85, z = -1.75; B.table(x, z, 1.35, 0.6, 0.8, 'square', 'dark'); B.box(a, 1.38, 0.006, 0.4, x, 0.803, z); for (const q of [-1, 1]) B.box(a, 0.006, 0.2, 0.4, x + q * 0.69, 0.705, z); B.box(b, 1.38, 0.007, 0.025, x, 0.804, z + 0.18); parade(B, x - 0.3, 0.92, z, 0.25, 0.78); B.cyl('dark', 0.13, 0.15, 0.06, x - 0.3, 0.835, z); const s = 0.78; B.sph('wine', 0.17, x + 0.38, 0.835, z, [1.2, 0.28, 0.85], { seg: 20 }); B.tilt(x + 0.38, 0.895, z, -PI / 2 + 0.05, 0.0, 1.0, () => blade(B, 0, 0.22, 0, 0.44, 1)); for (const q of [-1, 1]) B.sph('gold', 0.018, x + 0.38 + q * 0.2, 0.84, z + 0.1); }); r.shade('table', -2.85, -1.75, 1.6, 0.85);
      r.make('crossed', (B) => { blade(B, -1.72, 2.86, ZB + 0.1, 0.66, 5, 0.85); blade(B, -0.98, 2.86, ZB + 0.12, 0.66, 5, -0.85); });
      r.make('goldtrim', (B) => { for (const q of [-1, 1]) { B.box('gold', 0.016, 0.72, 0.012, WP + q * 0.86, 2.09, ZB + 0.06); } B.box('gold', 1.72, 0.014, 0.012, WP, 2.45, ZB + 0.06); B.sph('gold', 0.035, SX - 0.92, 2.66, ZB + 0.2); B.sph('gold', 0.035, SX + 0.92, 2.66, ZB + 0.2); });
      r.make('ring', (B) => { const x = SX, z = -1.5, y = 2.42; for (let i = 0; i < 3; i++) { const q = i * 2.094; B.cyl('iron', 0.006, 0.006, 0.4, x + Math.cos(q) * 0.25, y + 0.2, z + Math.sin(q) * 0.25, Math.sin(q) * -0.9, 0, Math.cos(q) * 0.9); } B.cyl('iron', 0.01, 0.01, 0.26, x, 2.88, z); B.tor('brass', 0.45, 0.022, x, y, z, PI / 2, 0, 0, null, { seg: 40 }); for (let i = 0; i < 8; i++) { const q = i * PI / 4 + 0.2, cx = x + Math.cos(q) * 0.45, cz = z + Math.sin(q) * 0.45; B.lathe('brass', [[0, 0], [0.045, 0.012], [0.05, 0.02], [0.016, 0.02], [0.016, 0.04], [0, 0.04]], cx, y + 0.018, cz, 14); B.cyl('wax', 0.013, 0.014, 0.08, cx, y + 0.09, cz); B.lick(cx, y + 0.132, cz, 1); } });
      r.glow('ring', SX, 2.54, -1.5, 1.5, 0xffb868, 0.2);
      r.make('chair', (B) => B.chair(3.35, -1.75, -0.7, { m: 'dark', w: 0.62, cushion: a })); r.shade('chair', 3.35, -1.75, 0.85, 0.85);
    },

    view: (lv) => ({ at: [0.85, 1.27, -2.8], from: [0.95, 1.85, 5.4], w: 5.8, h: 2.5, narrow: { at: [1.0, 1.24, -2.8], from: [1.15, 1.75, 5.4], w: 2.5, h: 2.25 } }),
    stand: (lv, d) => { const s = SIZE[d.cls] || 1; return { x: SX - 0.94, z: SZ + 0.42, yaw: 1.95, home: s < 0.9 ? 'muse' : 'rub', via: [[-0.6, -1.35]] }; },
    aisle: -1.15,
    glimpse(B) { B.box('dark', 1.3, 0.09, 0.035, 0, 1.92, 0.04); for (let i = 0; i < 4; i++) blade(B, -0.45 + i * 0.3, 2.0, 0.085, 0.7, i); B.box('dark', 1.3, 0.4, 0.45, 0, 0.2, 0.3); WS.shield(B, 0.1, 0.72, 0.42, 0.6, 0.6, 'round', -0.2, 0, true); }
  });
})();
