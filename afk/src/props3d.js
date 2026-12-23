/* Depthcrawl AFK - furniture and fittings for the 3D places (window.AFKProps).
 *
 *   AFKProps.load(name) -> Promise<Object3D | null>   a copy to place: metres, +Y up, +Z the front, the origin in the middle of the foot (a wall
 *                                                     piece: the middle of its back's lower edge, so z = 0 is the wall). Copies share geometry and
 *                                                     material. It resolves when the maps are ready too, so a piece never shows white; null when
 *                                                     there is no such file (draw the place without it).
 *   AFKProps.make(name) -> Object3D | null            the same at once, if the piece is loaded already
 *   AFKProps.want([names])                            start loading, no waiting
 *   AFKProps.info(name) -> {w, h, d, wall, room} | null   its size (known before the file is loaded for the pieces in SIZE)
 *   AFKProps.names() -> [name]                        the pieces in SIZE
 *
 * Files: art/props/<name>.js sets window.AFKArt.prop_<name> = {box, p, n, uv, i, tex {col, nrm, mr}} (tools/afk-props/packprop.py; the format of
 * the hero gear in body3d.js). mr: G roughness, B metal; R 1 is steel or iron, 0 a metal of its own colour (nothing here is tinted by tier, so
 * R is only kept for the format). The scenes use 0.86 / 1.75 units a metre: scale the group the pieces stand in, not the pieces.
 * Geometry, material and maps are kept for the page's life (userData.keep): a place that goes away must not dispose of them. */
(function () {
  'use strict';
  // the pieces' sizes [w, h, d, wall 1 | floor 0, room] (packprop.py writes this block)
  var SIZE = {
    // <sizes>
    hearth_stone: [2.12, 2.39, 1.28, 1, 'hearth'],
    arm_chair: [0.77, 1.14, 0.65, 0, 'hearth'],
    larder_shelves: [1.31, 1.94, 0.49, 1, 'larder'],
    salt_barrel: [0.77, 0.75, 0.62, 0, 'larder'],
    armour_stand: [0.82, 1.59, 0.77, 0, 'armoury'],
    weapon_rack: [1.70, 1.69, 0.34, 1, 'armoury'],
    whetstone_wheel: [0.66, 0.99, 0.80, 0, 'armoury'],
    workbench: [1.71, 0.94, 0.68, 0, 'workshop'],
    tanning_frame: [1.64, 1.79, 1.11, 0, 'workshop'],
    loom_big: [1.57, 1.89, 1.12, 0, 'loom'],
    yarn_basket: [0.52, 0.47, 0.52, 0, 'loom'],
    copper_still: [1.30, 1.59, 1.32, 0, 'still'],
    herb_shelf: [1.16, 1.89, 0.50, 1, 'still'],
    herb_bed: [1.85, 0.84, 0.79, 0, 'garden'],
    dog_kennel: [1.15, 1.14, 0.91, 0, 'kennel'],
    bookcase_full: [1.34, 2.19, 0.49, 1, 'library'],
    reading_desk: [1.51, 1.14, 0.89, 0, 'library'],
    vault_door: [1.71, 2.19, 0.44, 1, 'vault'],
    coin_chest: [0.69, 0.84, 0.91, 0, 'vault'],
    trophy_board: [0.29, 0.38, 0.07, 1, 'trophy'],
    house_shrine: [1.14, 1.89, 0.69, 1, 'shrine'],
    forge_bellows: [1.80, 0.88, 0.72, 0, 'forge'],
    dust_sheet_a: [2.11, 0.89, 1.03, 0, 'unbuilt'],
    dust_sheet_b: [1.02, 1.09, 0.91, 0, 'unbuilt'],
    dust_sheet_c: [1.25, 1.79, 0.86, 0, 'unbuilt'],
    herb_box: [1.85, 0.41, 0.79, 0, 'garden']
    // </sizes>
  };
  var ST = {}, WAIT = {}, MESH = {};
  function b64(s, Type) { var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Type(u.buffer); }
  function art(name) { return (window.AFKArt || {})['prop_' + name] || null; }

  function tex(src, srgb, done) {
    var T = window.THREE, img = new Image(), t = new T.Texture(img);
    if (srgb) t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8; t.userData = { keep: true };
    img.onload = function () { t.needsUpdate = true; done(); };
    img.onerror = function () { done(); };
    img.src = src;
    return t;
  }
  // the shared mesh of a piece, from its file; done() when its maps are decoded. A piece may stand on another one (d.on: a garden bed on the
  // empty box) and carry leaf cards (d.cards: photographs of plants on upright cards, cut out by their alpha)
  function build(name, d, done) {
    if (!d.on) return mesh(name, d, false, done);
    var left = d.cards ? 2 : 1, one = function () { if (--left === 0) done(); };
    start(d.on); if (ST[d.on] !== 'loading') one(); else (WAIT[d.on] = WAIT[d.on] || []).push(one);
    if (d.cards) mesh(name, d.cards, true, one);
  }
  function mesh(name, d, leaves, done) {
    var T = window.THREE, B = d.box, q = b64(d.p, Uint16Array), pos = new Float32Array(q.length), left = 1, i;
    var one = function () { if (--left === 0) done(); };
    for (i = 0; i < q.length; i++) { var a = i % 3; pos[i] = B[a] + (B[a + 3] - B[a]) * q[i] / 65535; }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.BufferAttribute(b64(d.n, Int8Array), 3, true));
    g.setAttribute('uv', new T.BufferAttribute(b64(d.uv, Uint16Array), 2, true));
    g.setIndex(new T.BufferAttribute(b64(d.i, d.i32 ? Uint32Array : Uint16Array), 1));
    g.computeBoundingBox(); g.computeBoundingSphere(); g.userData.keep = true;
    var map = function (k, srgb) { if (!d.tex || !d.tex[k]) return null; left++; return tex(d.tex[k], srgb, one); };
    var m = new T.MeshStandardMaterial({ map: map('col', true), normalMap: map('nrm', false), roughness: 0.85, metalness: 0 }), mr = map('mr', false);
    m.normalScale.set(0.9, 0.9);
    // (metal at 0.62 as the heroes' gear: the places have no surroundings for a full metal to mirror, it would go black)
    if (mr) { m.roughnessMap = mr; m.metalnessMap = mr; m.roughness = 1; m.metalness = 0.62; }
    // (leaves: each card is there both ways round with the light of the whole bush in its normals, so one-sided)
    if (leaves) { m.alphaTest = 0.42; m.roughness = 0.8; m.shadowSide = T.DoubleSide; }
    m.name = 'afkProp:' + name; m.userData.keep = true;
    var o = new T.Mesh(g, m);
    o.name = 'afkProp:' + name; o.castShadow = o.receiveShadow = true;
    MESH[name] = o; one();
  }
  function settle(name, st) { ST[name] = st; var w = WAIT[name] || []; delete WAIT[name]; w.forEach(function (f) { f(); }); }
  function start(name) {
    if (ST[name]) return;
    ST[name] = 'loading';
    var made = function () {
      var d = art(name); if (!d) return settle(name, 'bad');
      try { build(name, d, function () { settle(name, 'ok'); }); } catch (e) { console.warn('AFKProps ' + name + ': ' + (e && e.message || e)); settle(name, 'bad'); }
    };
    if (art(name)) return made();
    var s = document.createElement('script'); s.src = 'art/props/' + name + '.js'; s.async = true;
    s.onload = made; s.onerror = function () { settle(name, 'none'); };
    document.head.appendChild(s);
  }
  function make(name) {
    if (ST[name] !== 'ok') return null;
    var g = new window.THREE.Group(), on = art(name).on;
    [MESH[name], on && MESH[on]].forEach(function (m) { if (!m) return; var c = m.clone(); c.castShadow = c.receiveShadow = true; g.add(c); });   // (Mesh.clone shares geometry and material)
    g.name = 'prop:' + name; g.userData.prop = name;
    return g;
  }
  function load(name) {
    start(name);
    return new Promise(function (ok) { if (ST[name] !== 'loading') ok(make(name)); else (WAIT[name] = WAIT[name] || []).push(function () { ok(make(name)); }); });
  }
  function info(name) {
    var s = SIZE[name], d = art(name), b = d && d.box;
    if (s) return { w: s[0], h: s[1], d: s[2], wall: !!s[3], room: s[4] };
    return b ? { w: b[3] - b[0], h: b[4] - b[1], d: b[5] - b[2], wall: !!d.wall, room: d.room || null } : null;
  }
  window.AFKProps = { load: load, make: make, want: function (l) { (l || []).forEach(start); }, info: info, names: function () { return Object.keys(SIZE); }, state: function (name) { return ST[name] || null; } };
})();
