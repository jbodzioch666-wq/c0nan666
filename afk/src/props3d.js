/* Depthcrawl AFK - furniture and fittings for the 3D places (window.AFKProps).
 *
 *   AFKProps.load(name) -> Promise<Object3D | null>   a copy to place: metres, +Y up, +Z the front, the origin in the middle of the foot (a wall
 *                                                     piece: the middle of its back's lower edge, so z = 0 is the wall). Copies share geometry and
 *                                                     material. It resolves when the maps are ready too, so a piece never shows white; null when
 *                                                     there is no such file (draw the place without it).
 *   AFKProps.make(name) -> Object3D | null            the same at once, if the piece is loaded already
 *   AFKProps.want([names])                            start loading, no waiting
 *   AFKProps.info(name) -> {w, h, d, wall, room} | null   its size (known before the file is loaded for the pieces in SIZE)
 *   AFKProps.from(file, [names])                     these pieces lie together in art/props/<file>.js (a file is asked for once)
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
  function b64(s, Type) { if (Uint8Array.fromBase64) return new Type(Uint8Array.fromBase64(s).buffer); var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Type(u.buffer); }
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
  // (several files come at once: each is unpacked in a task of its own, 5-12 ms, so the frames go on between them)
  var Q = [], at = 0;
  function turn(fn) { Q.push(fn); if (!at) at = setTimeout(next, 0); }
  function next() { var f = Q.shift(); at = Q.length ? setTimeout(next, 4) : 0; f(); }
  var IN = {}, ASK = {};   // (the file a piece lies in, if not its own; a file on its way: the pieces that wait for it)
  function start(name) {
    if (ST[name]) return;
    ST[name] = 'loading';
    var made = function () {
      var d = art(name); if (!d) return settle(name, 'bad');
      try { build(name, d, function () { settle(name, 'ok'); }); } catch (e) { console.warn('AFKProps ' + name + ': ' + (e && e.message || e)); settle(name, 'bad'); }
    };
    if (art(name)) return made();
    var file = IN[name] || name, l = ASK[file], all = function (bad) { var q = ASK[file]; delete ASK[file]; q.forEach(function (f) { f(bad); }); }, mine = function (bad) { if (bad) settle(name, 'none'); else turn(made); };
    if (l) { l.push(mine); return; } ASK[file] = [mine];
    var s = document.createElement('script'); s.src = 'art/props/' + file + '.js'; s.async = true;
    s.onload = function () { all(false); }; s.onerror = function () { all(true); };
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
  window.AFKProps = { from: function (file, l) { l.forEach(function (n) { IN[n] = file; }); }, load: load, make: make, want: function (l) { (l || []).forEach(start); }, info: info, names: function () { return Object.keys(SIZE); }, state: function (name) { return ST[name] || null; } };
})();
/* Pictures to the card without a stall (window.AFKPics): an <img> is decoded in the call that sends it (a 2048 px picture: 35 ms of the frame),
 * so its file is decoded off the page's thread to a bitmap first and that is sent (2-4 ms), a few ms of it a frame over everything that is
 * waiting. The bitmap is let go of at once and the texture keeps its <img> (three asks for it again after a lost context or a dispose).
 *   AFKPics.send(R, list) -> true when every texture in the list is on R's card (those sent are taken out of the list); call it each frame
 *   AFKPics.linked(R, mats) -> true when the shaders of these materials are linked and their uniforms asked for. (That question waits for all
 *                            the card has been given so far: asked in the frame that first draws them, right behind their pictures, it took 30-120 ms)
 *   AFKPics.frame(busy)      a new frame begins (scene3d); busy: this frame has long work of its own, nothing is sent in it
 * (Only pictures three turns the right way up, flipY, as all of the game's: a bitmap is made turned already. Others go the old way.)
 * No fetch and no worker: the page also runs from a file and under a policy that forbids both. */
(function () {
  'use strict';
  var FLY = 0, MOST = 6, left = 4, can = null, N = 0, BMP = new Map();   // (MOST: bitmaps on their way or waiting at once, 16 MB each at 2048 px)
  var OPT = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  // (a browser that does not know the options would send every picture upside down: asked once, with a picture of two rows)
  function check() {
    can = false; if (!window.createImageBitmap || !window.Blob) return;
    try {
      var d = new ImageData(1, 2); d.data.set([255, 0, 0, 255, 0, 0, 255, 255]);
      createImageBitmap(d, OPT).then(function (b) { var c = document.createElement('canvas'); c.width = 1; c.height = 2; var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); var q = x.getImageData(0, 0, 1, 1).data; can = q[2] > 200 && q[0] < 50; b.close(); }, function () {});
    } catch (e) { /* the old way then */ }
  }
  function blob(src) {
    var m = /^data:([^;,]+);base64,/.exec(src.slice(0, 80)); if (!m) return null; var s = src.slice(m[0].length), u;
    if (Uint8Array.fromBase64) u = Uint8Array.fromBase64(s); else { var bin = atob(s), n = bin.length; u = new Uint8Array(n); for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i); }
    return new Blob([u], { type: m[1] });
  }
  function onCard(R, t) { var q = R.properties.get(t); return q.__version === t.version && !!q.__webglTexture; }
  function small(im) { return (im.naturalWidth || im.width || 0) * (im.naturalHeight || im.height || 0) < 70000; }
  function decode(t) {
    var im = t.image, st = { b: null, bad: false }, B = null; BMP.set(t, st);
    try { B = blob(im.src); } catch (e) { /* below */ } if (!B) { st.bad = true; return; }
    FLY++; createImageBitmap(B, OPT).then(function (b) { st.b = b; st.at = performance.now(); }, function () { st.bad = true; FLY--; });   // (bad: the old way)
  }
  function put(R, t) {
    var st = BMP.get(t), b = st && st.b, im = t.image, t0 = performance.now(); BMP.delete(t);
    try { if (b) t.source.data = b; R.initTexture(t); } catch (e) { /* when it is drawn */ } finally { if (b) { t.source.data = im; b.close(); FLY--; } }
    left -= Math.max(1.5, performance.now() - t0);
  }
  function send(R, list) {
    for (var i = 0, asked = false; i < list.length; i++) {
      var t = list[i], st = BMP.get(t); if (!t.image || !t.version || onCard(R, t)) { list.splice(i--, 1); continue; }
      if (st && !st.bad) { if (st.b && left > 0) { put(R, t); list.splice(i--, 1); } continue; }
      if (left <= 0) continue;
      if (!st && can && t.flipY && !t.premultiplyAlpha && t.image instanceof HTMLImageElement && !small(t.image) && t.image.src.slice(0, 5) === 'data:') { if (FLY < MOST && !asked) { asked = true; decode(t); left -= 1.5; } continue; }
      put(R, t); list.splice(i--, 1);
    }
    return !list.length;
  }
  var READ = new WeakSet();
  function linked(R, mats) {
    for (var i = 0, ok = true; i < mats.length; i++) {
      var p = R.properties.get(mats[i]).currentProgram; if (!p || READ.has(p)) continue;
      if (p.isReady && !p.isReady()) { ok = false; continue; }
      if (left <= 0) return false; var t0 = performance.now(); try { p.getUniforms(); p.getAttributes(); } catch (e) { /* when it is drawn */ } READ.add(p); left -= performance.now() - t0;
    }
    return ok;
  }
  // (a bitmap whose place or figure went away before it was sent is let go of)
  function sweep() { var now = performance.now(); BMP.forEach(function (st, t) { if (st.b && now - st.at > 4000) { BMP.delete(t); st.b.close(); FLY--; } }); }
  function frame(busy) { left = busy ? 0 : 4; if (FLY && ++N % 60 === 0) sweep(); }
  check();
  window.AFKPics = { send: send, linked: linked, frame: frame, get flying() { return FLY; }, get can() { return can; } };
})();
