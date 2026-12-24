/* Depthcrawl AFK - the picture's last touch (AFKPost): the glow round flames, sparks and spells, soft shadow where things meet, a little less light at the edges.
 *
 *   AFKPost.create(R) -> { render(scene, cam), info(), dispose() }     scene3d.js draws its frame through it
 *   AFKPost.get() / set({ on })                                        the Menu's switch; a browser's, not a hero's (localStorage)
 *   AFKPost.beam(material)                                             light that lies on things (a sunbeam, a coloured window's pattern on the floor): it gets no glow
 *   AFKPost.shine(material, k, own)                                    a solid thing that shines by itself (coals, a lantern's pane, runes): k 0..1 how strongly it glows at full light;
 *                                                                      own: GLSL for its own light (a vec3), else its emissive (a MeshBasicMaterial: all of its colour). Returns the material.
 *   AFKPost.lights(object)                                             shine for a ready piece's coals, lamp glass and candle flames, found by their materials
 *                                                                      (shine) Call it last, when onBeforeCompile and customProgramCacheKey are set, and again on a clone (three copies neither).
 *
 * The scene is drawn into a target of our own that three.js takes for the screen (isXRRenderTarget): the same programs, the same tone mapping, the same colours as straight
 * to the canvas, so nothing is compiled again when the switch is thrown and the approved looks keep their colours.
 * What glows: only what is drawn as light. An additive material adds its own alpha to the target's, so alpha over 1 is light on top of the scene; a white wall stays at 1.
 * A solid thing says it itself (shine): it writes alpha 1 + its own light. That is the same program with the switch on or off and for every other renderer: a canvas holds
 * alpha to 1, so nothing there turns see-through and the portraits stay as they were. See-through materials are left alone (their alpha is what they cover).
 * The shadow is worked out at half size from the scene's own depth (Depthcrawl's way, RS-557), blurred without crossing edges. Until the passes' programs are ready, on a card
 * that can't draw into half-float targets, or after any error, the frame goes straight to the canvas as before.
 */
(function () {
  'use strict';
  var KEY = 'depthcrawl-afk-picture', set = { on: true };
  try { var was = JSON.parse(localStorage.getItem(KEY) || 'null'); if (was && typeof was.on === 'boolean') set.on = was.on; } catch (e) { /* the default */ }
  var N = 5, GLOW = 0.5, EDGE = 0.16, REACH = 0.16;   // (glow's levels and strength, the edges' shade, how far a soft shadow reaches: about 30 cm)

  var LIFT = '7.0';   // (a solid thing's cracks and panes are a few points wide where a flame is a cloud: how much brighter their glow may be)

  var VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  var FS = {
    // the light alone, its brightest most
    pick: 'uniform sampler2D t; void main(){ vec4 q = texture2D(t, vUv); vec3 c = clamp(q.rgb, 0.0, 1.0); float l = max(c.r, max(c.g, c.b)), own = smoothstep(4.0, 9.0, q.a); gl_FragColor = vec4(c*c*mix(vec3(1.0), c, own)*smoothstep(0.45 - 0.25*own, 0.95 - 0.1*own, l)*smoothstep(0.12, 0.5, q.a - 1.0)*(1.0 + ' + LIFT + '*clamp((q.a - 9.0)/24.0, 0.0, 1.0)), 1.0); }',
    down: 'uniform sampler2D t; uniform vec2 p; void main(){ vec3 c = texture2D(t, vUv).rgb*4.0 + texture2D(t, vUv + p).rgb + texture2D(t, vUv - p).rgb + texture2D(t, vUv + vec2(p.x, -p.y)).rgb + texture2D(t, vUv + vec2(-p.x, p.y)).rgb; gl_FragColor = vec4(c/8.0, 1.0); }',
    up: 'uniform sampler2D t, b; uniform vec2 p; void main(){ vec3 c = vec3(0.0); for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) c += texture2D(t, vUv + vec2(float(x), float(y))*p).rgb*(x == 0 ? 2.0 : 1.0)*(y == 0 ? 2.0 : 1.0); gl_FragColor = vec4(texture2D(b, vUv).rgb + c/16.0*0.85, 1.0); }',
    shade: 'uniform sampler2D tD; uniform vec2 res; uniform float rad, pscale; uniform mat4 invP; float dep(vec2 u){ return textureLod(tD, u, 0.0).r; } vec3 at(vec2 u, float d){ vec4 v = invP*vec4(vec3(u, d)*2.0 - 1.0, 1.0); return v.xyz/v.w; }'
      + ' void main(){ float d0 = dep(vUv); if (d0 > 0.99995){ gl_FragColor = vec4(1.0); return; } vec2 e = 1.0/res; vec3 p = at(vUv, d0);'
      + ' vec3 r = at(vUv + vec2(e.x, 0.0), dep(vUv + vec2(e.x, 0.0))) - p, l = p - at(vUv - vec2(e.x, 0.0), dep(vUv - vec2(e.x, 0.0))), u = at(vUv + vec2(0.0, e.y), dep(vUv + vec2(0.0, e.y))) - p, b = p - at(vUv - vec2(0.0, e.y), dep(vUv - vec2(0.0, e.y)));'
      + ' vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b) + vec3(0.0, 0.0, 1e-9)); float pr = rad*pscale/max(0.05, -p.z), occ = 0.0, h = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)))*43758.5453)*6.2832;'
      + ' for (int i = 0; i < 16; i++){ float f = float(i), a = f*2.39996 + h, q = sqrt((f + 0.5)/16.0); vec2 w = vUv + vec2(cos(a), sin(a))*q*pr/res; vec3 v = at(w, dep(w)) - p; float m = length(v); occ += max(0.0, dot(n, v)/max(0.004, m) - 0.12)*(1.0 - smoothstep(rad*0.3, rad*1.6, m)); }'
      + ' float s = clamp(1.0 - occ/16.0*2.2, 0.0, 1.0); gl_FragColor = vec4(vec3(mix(s, 1.0, smoothstep(12.0, 26.0, -p.z))), 1.0); }',
    soft: 'uniform sampler2D t, tD; uniform vec2 d; uniform mat4 invP; float z(vec2 u){ vec4 v = invP*vec4(vec3(u, textureLod(tD, u, 0.0).r)*2.0 - 1.0, 1.0); return v.z/v.w; }'
      + ' void main(){ float z0 = z(vUv), w = 1.0, a = texture2D(t, vUv).r; for (int i = -4; i < 5; i++){ if (i == 0) continue; vec2 u = vUv + d*float(i); float k = exp(-float(i*i)*0.09)*(1.0 - smoothstep(0.02, 0.08, abs(z(u) - z0))); a += textureLod(t, u, 0.0).r*k; w += k; } gl_FragColor = vec4(vec3(a/w), 1.0); }',
    // (bright things take less of the shadow: a flame is not darkened by the logs it stands on)
    // (a solid thing's own colours stay: its glow falls on what is round it)
    put: 'uniform sampler2D tS, tB, tA; uniform float glow, edge; void main(){ vec4 q = texture2D(tS, vUv); vec3 c = q.rgb; float a = mix(texture2D(tA, vUv).r, 1.0, smoothstep(0.75, 1.0, max(c.r, max(c.g, c.b)))*0.7); c *= a; c += texture2D(tB, vUv).rgb*glow*(1.0 - clamp(c, 0.0, 1.0)*0.8)*(1.0 - 0.85*smoothstep(4.0, 9.0, q.a));'
      + ' c *= 1.0 - edge*smoothstep(0.35, 0.85, length(vUv - 0.5)); gl_FragColor = vec4(clamp(c, 0.0, 1.0), min(q.a, 1.0)); }'
  };

  var SHONE = new WeakSet();   // (a clone's userData is a copy: that it says `shine` proves nothing)
  // the solid things' own light, as the pick reads it: up to 0.5 over 1 as any light, from 8 over 1 on (where stacked flames never come) brighter up to 32; what the fog hides does not glow through it
  function shine(m, k, own) {
    var was = m.onBeforeCompile, key = m.customProgramCacheKey, keyed = key !== window.THREE.Material.prototype.customProgramCacheKey, U = { value: k };
    own = own || (m.isMeshBasicMaterial ? 'outgoingLight' : 'totalEmissiveRadiance');
    m.onBeforeCompile = function (sh, r) {
      was.call(m, sh, r); sh.uniforms.uOwnLight = U;
      sh.fragmentShader = 'uniform float uOwnLight;\n' + sh.fragmentShader.replace('#include <premultiplied_alpha_fragment>', '#include <premultiplied_alpha_fragment>\n#ifdef OPAQUE\n  { vec3 oL = ' + own + '; float oK = min(max(oL.r, max(oL.g, oL.b))*uOwnLight, 1.0);\n'
        + '#ifdef USE_FOG\n  oK *= 1.0 - fogFactor;\n#endif\n  gl_FragColor.a = 1.0 + smoothstep(0.03, 0.12, oK)*8.0 + max(oK, 0.0)*24.0*step(0.03, oK); }\n#endif');
    };
    m.customProgramCacheKey = function () { return (keyed ? key.call(m) : was.toString()) + '|shine:' + own; };
    m.userData.shine = U; SHONE.add(m); m.needsUpdate = true; return m;
  }
  // a finished piece of furniture's coals, lit glass and candle flames (its strong emissives and plain bright flame colours), found by themselves
  function lights(root) {
    root.traverse(function (o) {
      var m = o.isMesh && o.material; if (!m || Array.isArray(m) || m.transparent || m.blending !== window.THREE.NormalBlending || SHONE.has(m)) return; var c = m.isMeshBasicMaterial ? m.color : m.emissive; if (!c) return;
      var hi = Math.max(c.r, c.g, c.b), lo = Math.min(c.r, c.g, c.b); if (m.isMeshBasicMaterial ? !m.map && hi > 0.8 && hi - lo > 0.4 : hi * m.emissiveIntensity > 0.6) shine(m, 0.28);
    });
    return root;
  }

  function create(R) {
    var T = window.THREE, gl = R.getContext(), P = null, bad = null, frames = 0;
    if (!R.capabilities.isWebGL2 || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) bad = 'no half-float targets';

    function tgt(o) { return new T.WebGLRenderTarget(4, 4, Object.assign({ type: T.HalfFloatType, depthBuffer: false }, o || {})); }
    function mat(fs, u) {
      var U = {}; for (var k in u) U[k] = { value: u[k] };
      return new T.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: 'varying vec2 vUv; ' + fs, depthTest: false, depthWrite: false, toneMapped: false });
    }
    function make() {
      var i, v = function () { return new T.Vector2(); };
      P = { w: 0, h: 0, ready: false, wait: 0, down: [], up: [], size: v(), M: {
        pick: mat(FS.pick, { t: null }), down: mat(FS.down, { t: null, p: v() }), up: mat(FS.up, { t: null, b: null, p: v() }),
        shade: mat(FS.shade, { tD: null, res: v(), rad: REACH, pscale: 1, invP: new T.Matrix4() }), soft: mat(FS.soft, { t: null, tD: null, d: v(), invP: new T.Matrix4() }),
        put: mat(FS.put, { tS: null, tB: null, tA: null, glow: GLOW, edge: EDGE }) } };
      P.scene = tgt({ depthBuffer: true, samples: 4 }); P.scene.isXRRenderTarget = true; P.scene.texture.colorSpace = R.outputColorSpace;
      P.scene.depthTexture = new T.DepthTexture(4, 4); P.scene.depthTexture.type = T.UnsignedIntType;
      P.a = tgt({ type: T.UnsignedByteType }); P.b = tgt({ type: T.UnsignedByteType });
      for (i = 0; i < N; i++) { P.down.push(tgt()); if (i < N - 1) P.up.push(tgt()); }
      P.quad = new T.Mesh(new T.PlaneGeometry(2, 2), P.M.put); P.quad.frustumCulled = false; P.qs = new T.Scene(); P.qs.matrixWorldAutoUpdate = false; P.qs.add(P.quad); P.qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      // the programs are asked for now and used once the card has them
      var rt = R.getRenderTarget();
      try { for (var k in P.M) { P.quad.material = P.M[k]; R.setRenderTarget(k === 'put' ? null : k === 'shade' || k === 'soft' ? P.a : P.down[0]); R.compile(P.qs, P.qc); } } finally { R.setRenderTarget(rt); }
    }
    function ready() {
      if (P.ready) return true;
      for (var k in P.M) { var p = R.properties.get(P.M[k]).currentProgram; if (p && p.isReady && !p.isReady()) return false; }
      return P.ready = true;
    }
    function size(w, h) {
      var i; P.w = w; P.h = h; P.scene.setSize(w, h); var hw = Math.max(2, w >> 1), hh = Math.max(2, h >> 1); P.a.setSize(hw, hh); P.b.setSize(hw, hh);
      for (i = 0; i < N; i++) { var x = Math.max(2, w >> (i + 1)), y = Math.max(2, h >> (i + 1)); P.down[i].setSize(x, y); if (P.up[i]) P.up[i].setSize(x, y); }
      // (a card may take the format and still not draw into it: asked once a size)
      R.setRenderTarget(P.scene); var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; R.setRenderTarget(P.down[0]); ok = ok && gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      if (!ok && !gl.isContextLost()) throw new Error('target not complete');
    }
    // what the scene copies out of its own picture half way (the desert's hot air): the card can't copy from samples, so they are put together first, then laid into the texture
    var copy = R.copyFramebufferToTexture, lay = null;
    R.copyFramebufferToTexture = function (at, tex, level) {
      if (!P || R.getRenderTarget() !== P.scene) return copy.call(R, at, tex, level);
      R.initTexture(tex); var q = R.properties.get(P.scene), ms = q.__webglMultisampledFramebuffer, one = q.__webglFramebuffer, w = tex.image.width, h = tex.image.height, x = Math.floor(at.x), y = Math.floor(at.y), sc = gl.isEnabled(gl.SCISSOR_TEST);
      if (sc) gl.disable(gl.SCISSOR_TEST);
      if (ms) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, one); gl.blitFramebuffer(0, 0, P.w, P.h, 0, 0, P.w, P.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
      if (!lay) lay = gl.createFramebuffer();
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, one); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, lay); gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, R.properties.get(tex).__webglTexture, 0);
      gl.blitFramebuffer(x, y, x + w, y + h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms || one); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, ms || one); if (sc) gl.enable(gl.SCISSOR_TEST);
    };
    function pass(m, rt) { P.quad.material = m; R.setRenderTarget(rt); R.render(P.qs, P.qc); }

    function draw(scene, cam) {
      R.getDrawingBufferSize(P.size); var w = Math.max(4, P.size.x | 0), h = Math.max(4, P.size.y | 0), i, u, M = P.M, info = R.info, auto = info.autoReset;
      if (P.w !== w || P.h !== h) size(w, h);
      R.setRenderTarget(P.scene); R.render(scene, cam);
      info.autoReset = false;   // (the counts stay the scene's own)
      var calls = info.render.calls, tris = info.render.triangles;
      try {
        var D = P.scene.depthTexture; u = M.shade.uniforms; u.tD.value = D; u.res.value.set(P.a.width, P.a.height); u.pscale.value = P.a.height * cam.projectionMatrix.elements[5] * 0.5; u.invP.value.copy(cam.projectionMatrixInverse); pass(M.shade, P.a);
        u = M.soft.uniforms; u.tD.value = D; u.invP.value.copy(cam.projectionMatrixInverse); u.t.value = P.a.texture; u.d.value.set(1 / P.a.width, 0); pass(M.soft, P.b); u.t.value = P.b.texture; u.d.value.set(0, 1 / P.a.height); pass(M.soft, P.a);
        M.pick.uniforms.t.value = P.scene.texture; pass(M.pick, P.down[0]);
        u = M.down.uniforms; for (i = 1; i < N; i++) { u.t.value = P.down[i - 1].texture; u.p.value.set(1 / P.down[i - 1].width, 1 / P.down[i - 1].height); pass(M.down, P.down[i]); }
        var up = P.down[N - 1]; u = M.up.uniforms; for (i = N - 2; i >= 0; i--) { u.t.value = up.texture; u.b.value = P.down[i].texture; u.p.value.set(1 / up.width, 1 / up.height); pass(M.up, P.up[i]); up = P.up[i]; }
        u = M.put.uniforms; u.tS.value = P.scene.texture; u.tB.value = up.texture; u.tA.value = P.a.texture; pass(M.put, null);
      } finally { info.autoReset = auto; info.render.calls = calls; info.render.triangles = tris; R.setRenderTarget(null); }
      frames++;
    }
    function free() {
      if (lay) { gl.deleteFramebuffer(lay); lay = null; }
      if (!P) return; var p = P; P = null;
      [p.scene, p.a, p.b].concat(p.down, p.up).forEach(function (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); }); for (var k in p.M) p.M[k].dispose(); p.quad.geometry.dispose();
    }
    return {
      render: function (scene, cam) {
        if (set.on && !bad) {
          try { if (!P) make(); if (ready()) { draw(scene, cam); return; } }
          catch (e) { bad = String(e && e.message || e); console.warn('AFKPost: off, ' + bad); R.setRenderTarget(null); free(); }
        } else if (P) free();   // (switched off: its memory given back)
        R.render(scene, cam);
      },
      info: function () { return { on: set.on, live: !!(set.on && !bad && P && P.ready), why: bad, frames: frames, size: P ? [P.w, P.h] : null }; },
      dispose: free
    };
  }

  window.AFKPost = {
    create: create,
    get: function () { return { on: set.on }; },
    set: function (o) { if (typeof o.on === 'boolean') set.on = o.on; try { localStorage.setItem(KEY, JSON.stringify(set)); } catch (e) { /* this visit only */ } },
    shine: shine, lights: lights,
    beam: function (m) { var T = window.THREE; m.blending = T.CustomBlending; m.blendSrc = T.SrcAlphaFactor; m.blendDst = T.OneFactor; m.blendSrcAlpha = T.ZeroFactor; m.blendDstAlpha = T.OneFactor; return m; }
  };
})();
