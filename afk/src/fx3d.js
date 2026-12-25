/* ==========================================================================
   Copied unchanged into Depthcrawl AFK from Depthcrawl Idle's idle/fx3d.js (branch claude/jolly-euler-pyeobq, same author).
   AFK's scene3d.js uses fireball (the Pyromancer's casts), rage (Cinderfall's fire on the foe), volley (Aimed Shot), backstab
   (Opening Strike), warcry (Shield Slam), heal (food and the level-up glow).
   ==========================================================================
   Depthcrawl Idle - fx3d.js : spell and skill effects for the 3D battle
   --------------------------------------------------------------------------
   One classic script, one global: DCFx3D. It draws the party's spells and
   skills in the battle scene of scene3d.js (heals, holy light, fire, frost,
   lightning, arrows, shields, war cries, curses ...). It knows nothing of the
   game rules: whoever calls cast() decides who casts what at whom, and
   reads back when the blow lands so the damage number can appear then.

   Everything is built once, at create: a few pooled meshes, one particle
   system and one ribbon system, all drawn with additive or premultiplied
   blending, depthWrite off and depth test on (figures and scenery hide what
   is behind them; effects never hide each other). No textures: every look
   is drawn in its shader. No lights of its own (a new light would rebuild
   every shader in the scene); an effect may borrow a light the caller lends
   it (opts.light) and gives it back as it was. Nothing is allocated per frame.

   DCFx3D.KINDS            the effect names, in gallery order
   DCFx3D.QUALITY          { high, medium, low } the settings of each level
   DCFx3D.create(o)        -> fx | null (no THREE)
       o = { scene: the THREE.Scene, camera: the camera it is drawn with,
             renderer: (optional) compiles every shader at once, so the first cast never hitches,
             quality: 'high'|'medium'|'low', calm: false }

   fx
     .cast(kind, from, to, opts) -> { duration, hitAt } seconds from now: hitAt is when the blow lands
                                (show the damage or heal number then); duration is when the last of it is gone.
                                lightning also returns hits: [the time each chained target is struck];
                                drain also returns arriveAt: when the stolen life reaches the caster.
           from, to   where it starts and ends. Each is a figure handle from DC3D (its object3D, height and radius
                      are used, so the effect fits the figure), a THREE.Object3D, or a THREE.Vector3 - always the
                      FEET of whoever stands there. Handles and objects are followed while the effect lives (a
                      Vector3 too: it is read every frame). The self effects (rage, warcry) use `from` only;
                      to may be null.
           opts       { light: a THREE.PointLight to borrow for the flash (restored after),
                        chain: [more ends] lightning jumps on to (up to 4),
                        duration: seconds a shield or a rage lasts (default 4 / 3),
                        count: arrows in a volley (5 - 7 by default) or ice shards (6),
                        fromHeight / toHeight: the height of an end given as an Object3D or a Vector3 (default 0.86) }
           kinds      heal      green-gold motes rise round the target, a soft ring at its feet   (1.7 s, lands 0.35)
                      smite     a shaft of holy light comes down on the target, widens, narrows away  (1.4 s, lands 0.22)
                      fireball  a ball of fire flies at the target, then bursts: shockwave, embers (lands on arrival)
                      frost     a volley of spinning ice crystals that shatter on the target, then a burst of frost (lands with the first shard)
                      lightning a jagged bolt; opts.chain lets it jump on                           (0.7 s+, lands 0.06)
                      volley    5 - 7 arrows loosed in an arc (the game's own arrows, DC3D.projectile), a faint streak and glint on each
                      shield    a hexagonal bubble round the target; it ripples when struck         (4 s, up 0.2)
                      warcry    a shockwave runs over the ground from the caster, kicking up dust  (1.3 s, 0.15)
                      backstab  a dark violet-edged streak to the target's back, shadow after-images, a slash (0.85 s, 0.3)
                      curse     violet tendrils wind up round the target                            (2 s, lands 0.6)
                      rage      red flames burn round the caster                                    (3 s)
                      drain     a stream of red motes flows from the target to the caster           (1.7 s, 0.25)
     .hit(target, from)         the target is struck (from: where the blow came from): its shield ripples.
                                Every effect that lands on a shielded target does this by itself.
     .stop(target, kind)        ends that kind on that figure now (a shield breaks into shards, a rage dies down).
                                kind omitted: everything on it.
     .update(dt)                advance every effect. Call it each frame AFTER the camera and figures are placed
                                and BEFORE rendering (ribbons are turned to face the camera here).
     .setQuality(q)             'high' | 'medium' | 'low' (fewer particles; low draws no soft glow layers)
     .setCalm(b)                reduced motion: every effect becomes a brief plain flash and ring
     .warm(renderer)            compile the shaders again (after the scene's lights or fog changed, cheap when nothing did).
                                With o.renderer they are compiled at create and once more after the first frame.
     .setCamera(camera)         when the scene is drawn with another camera
     .clear()                   ends everything at once        .dispose()   frees everything it made
     .info()                    { live, kinds, particles (live / pool), ribbons, pools, drawCalls (what it adds now), quality, calm }

   COST: one draw call for all particles, one for all ribbons, one per live ring, glow card, column, bubble or fireball,
   one for all ice shards and fragments, three for all arrows; 0 when idle. Eight companions casting every 1.5 - 3 s: about 22 draw
   calls on average (34 at most), fx.update about 0.03 ms a frame. Pools: 40 effects, 4096 particles (High; 3072
   Medium, 1536 Low), 48 ribbons of 32 points, 16 rings, 12 glow cards, 8 columns, 4 bubbles, 6 fireballs, 96 shards (ice and its fragments),
   32 arrows. A cast that finds a pool empty draws less; with every effect slot taken the oldest effect ends.
   ========================================================================== */
(function () {
'use strict';

const KINDS = ['heal', 'smite', 'fireball', 'frost', 'lightning', 'volley', 'shield', 'warcry', 'backstab', 'curse', 'rage', 'drain'];
const QUALITY = {
  //        particle counts x, soft glow layers, particle pool in use
  high:   { name: 'High',   parts: 1.0,  glow: true,  cap: 4096 },
  medium: { name: 'Medium', parts: 0.6,  glow: true,  cap: 3072 },
  low:    { name: 'Low',    parts: 0.33, glow: false, cap: 1536 }
};
// pool sizes (fixed at create; a cast that finds a pool empty simply draws less)
const MAX_FX = 40, P_CAP = 4096, RB = 48, RP = 32, N_RING = 16, N_FLARE = 12, N_COL = 8, N_DOME = 4, N_CORE = 6, N_SHARD = 96, N_ARROW = 32;

// colours, as they show on screen (the effects draw in display space, untouched by tone mapping)
function C(h) { return [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255]; }
const COL = {
  gold: C(0xffd77a), green: C(0x8cff9e), healW: C(0xfff6c8), holy: C(0xfff0c0), holyG: C(0xffc860),
  fireW: C(0xfff0b8), fire: C(0xff8a2a), fireR: C(0xff4010), smoke: C(0x2a2018), ember: C(0xffffff),
  ice: C(0xa8e4ff), iceB: C(0x4ab4ff), iceW: C(0xeefcff), mist: C(0xd8f0ff),
  bolt: C(0xb8d4ff), boltV: C(0x9a86ff), boltW: C(0xf4f8ff),
  shield: C(0x6cc8ff), shieldW: C(0xc8f0ff),
  dust: C(0x7a6c58), cry: C(0xffe0b0), air: C(0xfff4e0),
  shadow: C(0x8a5cff), shadowD: C(0x140a22), blood: C(0xff2840), steel: C(0xf0f4ff),
  curse: C(0xa850ff), curseD: C(0x16081e), curseM: C(0xd890ff),
  rage: C(0xff3a18), rageO: C(0xff8a24), drain: C(0xff2a50), drainP: C(0xff7aa0), white: C(0xffffff)
};
const CALM_COL = { heal: COL.gold, smite: COL.holy, fireball: COL.fire, frost: COL.ice, lightning: COL.bolt, volley: COL.steel,
  shield: COL.shield, warcry: COL.cry, backstab: COL.shadow, curse: COL.curse, rage: COL.rage, drain: COL.drain };

// ---------------------------------------------------------------- shaders
const GLSL_NOISE = `
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a*vn(p); p = p*2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
float h31(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x + p.y + p.z)); }
float vn3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0 - 2.0*f);
  return mix(mix(mix(h31(i), h31(i + vec3(1.0,0.0,0.0)), f.x), mix(h31(i + vec3(0.0,1.0,0.0)), h31(i + vec3(1.0,1.0,0.0)), f.x), f.y),
             mix(mix(h31(i + vec3(0.0,0.0,1.0)), h31(i + vec3(1.0,0.0,1.0)), f.x), mix(h31(i + vec3(0.0,1.0,1.0)), h31(i + vec3(1.0,1.0,1.0)), f.x), f.y), f.z); }
float fbm3(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++){ s += a*vn3(p); p = p*2.07 + vec3(3.1, 1.7, 5.3); a *= 0.5; } return s; }
`;

// particles: one instanced quad each, moved entirely on the GPU from where and when they were born
const P_VS = `
uniform float uTime;
attribute vec4 iP; attribute vec4 iV; attribute vec4 iC; attribute vec4 iS; attribute vec4 iX; attribute vec4 iY;
varying vec2 vUv; varying vec4 vCol; varying vec4 vX; varying vec3 vY;
void main(){
  float age = uTime - iP.w, life = iV.w;
  if (age < 0.0 || age >= life){ gl_Position = vec4(0.0, 0.0, -2.0, 1.0); vUv = vec2(2.0); vCol = vec4(0.0); vX = vec4(0.0); vY = vec3(0.0); return; }
  float k = age / life, dr = iS.w;
  float m = dr > 0.0001 ? (1.0 - exp(-dr*age)) / dr : age;
  vec3 p = iP.xyz + iV.xyz*m; p.y -= 0.5*iS.z*age*age;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float size = mix(iS.x, iS.y, k);
  if (iY.x > 0.0){ float d0 = length(mv.xyz), d1 = max(d0 - iY.x, 0.05); mv.xyz *= d1 / d0; size *= d1 / d0; }
  vec2 c = position.xy;
  if (iX.y > 0.0){
    vec3 vel = iV.xyz*exp(-dr*age); vel.y -= iS.z*age;
    vec3 vv = (modelViewMatrix * vec4(vel, 0.0)).xyz;
    vec2 d2 = vv.xy - mv.xy*(vv.z / min(mv.z, -0.01));
    float L = length(d2); vec2 dir = L > 1e-5 ? d2 / L : vec2(1.0, 0.0), nrm = vec2(-dir.y, dir.x);
    mv.xy += dir*c.x*(size + length(vel)*iX.y) + nrm*c.y*size;
  } else {
    float a = iX.z*age + iX.w*6.2832, cs = cos(a), sn = sin(a);
    mv.xy += vec2(c.x*cs - c.y*sn, c.x*sn + c.y*cs)*size;
  }
  gl_Position = projectionMatrix * mv;
  vUv = c; vCol = iC; vX = vec4(iX.x, iX.w, age, k); vY = iY.yzw;
}`;
const P_FS = `
varying vec2 vUv; varying vec4 vCol; varying vec4 vX; varying vec3 vY;
${GLSL_NOISE}
void main(){
  vec2 uv = vUv; float r2 = dot(uv, uv); if (r2 >= 1.0) discard;
  float shape = vX.x, seed = vX.y, age = vX.z, k = vX.w;
  vec3 col = vCol.rgb; float e = 0.0, cov = 0.0;
  if (shape < 0.5){ e = exp(-r2*4.5) - 0.011; }                                                   // soft glow
  else if (shape < 1.5){ e = exp(-r2*5.0) - 0.007; col = mix(col, vec3(1.0), exp(-r2*22.0)*0.85); } // hot spark
  else if (shape < 2.5){                                                                         // smoke / dust / mist
    float n = fbm(uv*1.8 + vec2(seed*17.0, seed*5.0 - age*0.35));
    float fall = (1.0 - r2); fall *= fall;
    cov = clamp(fall*(1.6*n - 0.15), 0.0, 1.0);
  }
  else if (shape < 3.5){                                                                         // twinkling mote
    float tw = 0.6 + 0.4*sin(age*13.0 + seed*40.0);
    float rays = exp(-abs(uv.x)*22.0)*(1.0 - abs(uv.y)) + exp(-abs(uv.y)*22.0)*(1.0 - abs(uv.x));
    e = (exp(-r2*16.0)*1.3 + exp(-r2*3.5)*0.3 + rays*0.45*tw)*tw; col = mix(col, vec3(1.0), exp(-r2*40.0)*0.7);
  }
  else if (shape < 4.5){                                                                         // ember: white hot, orange, dull red
    vec3 h = mix(vec3(1.0, 0.92, 0.65), vec3(1.0, 0.48, 0.1), smoothstep(0.0, 0.35, k));
    h = mix(h, vec3(0.6, 0.08, 0.02), smoothstep(0.35, 1.0, k)); col *= h;
    e = (exp(-r2*7.0)*1.4 + exp(-r2*2.0)*0.2)*(0.75 + 0.25*sin(age*30.0 + seed*20.0));
  }
  else if (shape < 5.5){                                                                         // star flare
    float a = seed*3.0, cs = cos(a), sn = sin(a); vec2 q = vec2(uv.x*cs - uv.y*sn, uv.x*sn + uv.y*cs);
    float rays = exp(-abs(q.x)*40.0)*(1.0 - abs(q.y)) + exp(-abs(q.y)*40.0)*(1.0 - abs(q.x));
    vec2 q2 = vec2(q.x + q.y, q.x - q.y)*0.7071;
    rays += 0.4*(exp(-abs(q2.x)*50.0)*(1.0 - abs(q2.y)*1.4) + exp(-abs(q2.y)*50.0)*(1.0 - abs(q2.x)*1.4));
    e = exp(-r2*24.0)*1.6 + exp(-r2*4.0)*0.35 + max(rays, 0.0)*0.8; col = mix(col, vec3(1.0), exp(-r2*50.0));
  }
  else {                                                                                         // crystal splinter
    float d = abs(uv.x)*1.7 + abs(uv.y);
    e = smoothstep(1.0, 0.6, d)*0.55 + smoothstep(0.35, 0.0, d)*0.9 + exp(-abs(uv.x)*30.0)*0.3;
    col = mix(col, vec3(1.0), smoothstep(0.3, 0.0, d)*0.6);
  }
  float fade = smoothstep(0.0, max(vY.x, 0.001), k)*(1.0 - smoothstep(vY.y, 1.0, k));
  e = max(e, 0.0)*vCol.a*fade; cov *= vCol.a*fade;
  gl_FragColor = vec4(col*(e + cov), cov);
}`;

// ribbons: camera-facing strips laid along points the CPU writes each frame (trails, bolts, tendrils, slashes)
const R_VS = `
attribute vec2 aUv; attribute vec4 aCol; attribute vec4 aSt;
varying vec2 vUv; varying vec4 vCol; varying vec4 vSt;
void main(){ vUv = aUv; vCol = aCol; vSt = aSt; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const R_FS = `
uniform float uTime;
varying vec2 vUv; varying vec4 vCol; varying vec4 vSt;
${GLSL_NOISE}
void main(){
  float u = vUv.x, v = vUv.y, st = vSt.x, seed = vSt.y, a = vCol.a;
  if (a <= 0.001) discard;
  vec3 c = vCol.rgb, e = vec3(0.0); float cov = 0.0, v2 = v*v;
  if (st < 0.5){                                     // beam: a white-hot core in a coloured glow (lightning, holy, streaks)
    float core = exp(-v2*vSt.z), glow = exp(-v2*3.0)*0.55;
    e = mix(c, vec3(1.0), core*0.85)*(core*1.25 + glow);
  } else if (st < 1.5){                              // fire trail: turbulent, white at the head to smoky red at the tail
    float n = fbm(vec2(u*7.0 - uTime*5.0 + seed*13.0, v*1.3 + seed)), n2 = vn(vec2(u*11.0 - uTime*7.0, seed*3.0));
    float vv = v/(0.55 + 0.55*n2); v2 = vv*vv;
    float body = exp(-v2*(2.2 + (1.0 - u)*3.0))*(0.45 + 0.95*n)*smoothstep(1.0, 0.86, u);
    vec3 h = mix(vec3(0.75, 0.12, 0.03), vec3(1.0, 0.5, 0.1), smoothstep(0.15, 0.6, u));
    h = mix(h, vec3(1.0, 0.92, 0.7), smoothstep(0.75, 1.0, u)*exp(-v2*4.0));
    e = h*body*1.3*smoothstep(0.0, 0.45, u);
    cov = exp(-v2*2.0)*(1.0 - u)*0.25*n;
  } else if (st < 2.5){                              // tendril: a dark core between glowing edges, pulses running along it
    float pulse = 0.55 + 0.45*sin(u*26.0 - uTime*9.0 + seed*10.0);
    float edge = exp(-pow(abs(v) - 0.5, 2.0)*26.0), core = exp(-v2*7.0), n = vn(vec2(u*12.0 - uTime*3.0, seed*7.0));
    e = c*(edge*0.75 + core*0.25*pulse + exp(-v2*60.0)*0.5*pulse)*(0.7 + 0.5*n);
    cov = core*0.55*(0.6 + 0.4*n);
  } else if (st < 3.5){                              // slash: a crescent, keenest on its outer edge
    float edge = smoothstep(-1.0, 0.7, v)*smoothstep(1.0, 0.72, v);
    float hot = exp(-pow(v - 0.72, 2.0)*90.0);
    e = mix(c, vec3(1.0), hot*0.8)*(edge*edge*0.9 + hot*1.3)*smoothstep(0.0, 0.25, u)*smoothstep(1.0, 0.8, u);
  } else {                                           // shadow streak: a dark core between keen violet edges, a steel line at the rim
    float n = fbm(vec2(u*5.0 - uTime*4.0, v*2.0 + seed)), av = abs(v);
    float ends = smoothstep(0.0, 0.07, u)*smoothstep(1.0, 0.95, u);
    cov = smoothstep(1.0, 0.5, av)*(0.6 + 0.4*n)*0.92;
    float edge = exp(-pow(av - 0.74, 2.0)*90.0)*(0.55 + 0.7*n), rim = exp(-pow(av - 0.83, 2.0)*500.0);
    e = c*(edge*1.15 + exp(-v2*30.0)*0.18*n) + vec3(0.86, 0.9, 1.0)*rim*(0.35 + 0.5*u);
    e *= ends; cov *= mix(0.5, 1.0, ends);
  }
  vec3 dark = c*0.06;
  gl_FragColor = vec4((e + dark*cov)*a, cov*a);
}`;

// a flat disc on the ground: shockwaves, soft rings, sigils, frost, glows
const RING_VS = `
varying vec2 vUv; varying vec3 vW;
void main(){ vUv = position.xz; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const RING_FS = `
uniform float uTime; uniform vec3 uCol; uniform float uA; uniform float uR; uniform float uW; uniform float uStyle; uniform float uSeed;
varying vec2 vUv; varying vec3 vW;
${GLSL_NOISE}
void main(){
  float d = length(vUv); if (d >= 1.0 || uA <= 0.001) discard;
  float ang = atan(vUv.y, vUv.x), x = (d - uR) / max(uW, 0.001);
  vec3 col = uCol; float e = 0.0, cov = 0.0;
  if (uStyle < 0.5){                                 // shockwave: a keen front, a soft wake inside it, broken up
    float front = x > 0.0 ? exp(-x*x*9.0) : exp(-x*x*0.9)*0.8;
    float br = 0.55 + 0.6*fbm(vec2(ang*5.0 + uSeed*9.0, d*5.0 - uTime*2.0));
    e = front*br*smoothstep(0.0, 0.08, d); col = mix(col, vec3(1.0), exp(-x*x*20.0)*0.6);
  } else if (uStyle < 1.5){                          // soft ring with a faint glowing floor inside
    e = exp(-x*x*2.5) + 0.22*smoothstep(uR, 0.0, d)*(0.7 + 0.3*sin(d*30.0 - uTime*4.0));
  } else if (uStyle < 2.5){                          // sigil: two rings, runes between them, a star inside, darkness under it
    float a = ang + uTime*0.35, r1 = abs(d - uR), r2 = abs(d - uR*0.82);
    e = exp(-r1*r1/(uW*uW)*3.0) + exp(-r2*r2/(uW*uW)*6.0)*0.7;
    float band = smoothstep(uR*0.84, uR*0.86, d)*smoothstep(uR*0.98, uR*0.96, d);
    float cell = floor(a*24.0/6.2832), rune = step(0.45, h21(vec2(cell, uSeed)))*step(0.2, fract(a*24.0/6.2832))*step(fract(a*24.0/6.2832), 0.8);
    e += band*rune*0.55*(0.6 + 0.4*sin(uTime*3.0 + cell));
    float st = 0.0; for (int i = 0; i < 5; i++){ float t0 = float(i)*1.2566 - uTime*0.35, t1 = t0 + 2.5133;
      vec2 p0 = vec2(cos(t0), sin(t0))*uR*0.8, p1 = vec2(cos(t1), sin(t1))*uR*0.8, ab = p1 - p0;
      float h = clamp(dot(vUv - p0, ab)/dot(ab, ab), 0.0, 1.0); float dl = length(vUv - p0 - ab*h); st += exp(-dl*dl/(uW*uW)*8.0); }
    e += st*0.5*step(d, uR*0.82);
    cov = smoothstep(uR, uR*0.3, d)*0.45;
  } else if (uStyle < 3.5){                          // frost: a jagged crystalline front and rime left behind
    float rj = uR*(1.0 + 0.16*(vn(vec2(ang*6.0 + uSeed*5.0, uSeed)) - 0.5) + 0.05*sin(ang*31.0));
    float xx = (d - rj)/max(uW, 0.001);
    float rime = smoothstep(rj, rj*0.2, d)*(0.2 + 0.8*fbm(vUv*9.0 + uSeed))*0.5;
    float spikes = pow(abs(sin(ang*18.0 + uSeed)), 18.0)*smoothstep(rj*1.25, rj, d)*smoothstep(rj*0.6, rj, d);
    e = (xx > 0.0 ? exp(-xx*xx*7.0) : exp(-xx*xx*0.8))*0.9 + rime + spikes*0.8;
    col = mix(col, vec3(1.0), rime*0.6);
    cov = rime*0.25;
  } else {                                           // glow: a soft pool of light on the ground
    e = exp(-d*d/(max(uR, 0.01)*max(uR, 0.01))*2.6)*(0.85 + 0.15*sin(uTime*7.0 + d*8.0));
  }
  e *= uA; cov *= uA;
  gl_FragColor = vec4(col*e + col*0.05*cov, cov);
}`;

// a glow card that always faces the camera, pulled a little towards it so a figure's body does not cut it
const FL_VS = `
uniform float uSize; uniform float uPull;
varying vec2 vUv;
void main(){
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float s = uSize;
  if (uPull > 0.0){ float d0 = length(mv.xyz), d1 = max(d0 - uPull, 0.05); mv.xyz *= d1/d0; s *= d1/d0; }
  mv.xy += position.xy*s; vUv = position.xy; gl_Position = projectionMatrix * mv;
}`;
const FL_FS = `
uniform float uTime; uniform vec3 uCol; uniform float uA; uniform float uStyle; uniform float uSeed;
varying vec2 vUv;
void main(){
  float r2 = dot(vUv, vUv); if (r2 >= 1.0 || uA <= 0.001) discard;
  vec3 col = uCol; float e;
  if (uStyle < 0.5){ e = exp(-r2*12.0)*1.1 + exp(-r2*3.0)*0.42 - 0.02; col = mix(col, vec3(1.0), exp(-r2*30.0)*0.6); }
  else {
    float a = uSeed + uTime*0.4, cs = cos(a), sn = sin(a); vec2 q = vec2(vUv.x*cs - vUv.y*sn, vUv.x*sn + vUv.y*cs);
    float rays = exp(-abs(q.x)*36.0)*(1.0 - abs(q.y)) + exp(-abs(q.y)*36.0)*(1.0 - abs(q.x));
    e = exp(-r2*22.0)*1.5 + exp(-r2*3.5)*0.35 + max(rays, 0.0)*0.75 - 0.02; col = mix(col, vec3(1.0), exp(-r2*40.0));
  }
  gl_FragColor = vec4(col*max(e, 0.0)*uA, 0.0);
}`;

// an open cylinder: the holy column, the rage flames, the heal's rising light
const COL_VS = `
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vWy;
void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vWy = w.y; vec4 mv = viewMatrix * w;
  vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const COL_FS = `
uniform float uTime; uniform vec3 uCol; uniform vec3 uCol2; uniform float uA; uniform float uStyle; uniform float uSeed; uniform float uCut;
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vWy;
${GLSL_NOISE}
void main(){
  if (vWy < 0.0 || uA <= 0.001) discard;
  float facing = abs(dot(normalize(vN), normalize(vV))), v = vUv.y, u = vUv.x;
  vec3 e = vec3(0.0);
  if (uStyle < 0.5){                                 // holy column: a shaft of light, soft to its edges, rays pouring down in it, a keen core
    if (v < uCut) discard;
    float x2 = 1.0 - facing*facing;                  // (how far off the axis, as seen)^2: 0 at the heart, 1 at the edge
    float body = pow(1.0 - x2, 1.8), core = exp(-x2*60.0);
    float a = u*6.2832;                              // (rays sampled round the circle, so they have no seam)
    vec3 q = vec3(cos(a)*5.0, sin(a)*5.0, v*1.6 + uTime*2.6 + uSeed);
    float r1 = vn3(q*vec3(1.0, 1.0, 1.0)), r2 = vn3(q*vec3(1.9, 1.9, 0.7) + vec3(7.0, 3.0, uTime*1.3));
    float rays = 0.3 + 1.1*pow(r1, 3.0) + 0.8*pow(r2, 4.0);
    float front = exp(-pow((v - uCut)*16.0, 2.0))*step(0.001, uCut);
    float low = mix(0.38, 1.0, smoothstep(0.03, 0.3, v));   // (dimmer where the target stands, so it shows through)
    vec3 c = mix(uCol2, uCol, body);
    e = (c*body*rays*0.62*low + mix(uCol, vec3(1.0), 0.6)*core*(0.55 + 0.35*low) + uCol*front*body*1.2)*smoothstep(1.0, 0.45, v)*smoothstep(0.0, 0.02, v);
  } else if (uStyle < 1.5){                          // flames licking upward round a figure
    float n = fbm(vec2(u*10.0 + uSeed, v*2.4 - uTime*2.6)), n2 = vn(vec2(u*27.0, v*6.0 - uTime*5.0));
    float tall = 0.45 + 0.75*vn(vec2(u*7.0 + uSeed, uTime*0.7));
    float f = n*1.1 + n2*0.3 - v/tall*0.95 - 0.12;
    float flame = smoothstep(0.02, 0.3, f);
    vec3 h = mix(uCol2*0.5, uCol, smoothstep(0.05, 0.35, f)); h = mix(h, vec3(1.0, 0.85, 0.55), smoothstep(0.4, 0.7, f));
    e = h*flame*0.8*smoothstep(0.0, 0.35, facing)*(1.0 - 0.65*pow(facing, 3.0))*smoothstep(0.0, 0.1, v);
  } else {                                           // heal: a soft light rising out of the ground, threads climbing in it
    float s = vn(vec2(u*26.0 + uSeed, v*2.0 - uTime*1.6));
    float threads = pow(s, 4.0)*1.6;
    e = mix(uCol2, uCol, s)*(pow(facing, 1.6)*0.55 + threads*facing)*pow(1.0 - v, 1.6);
  }
  gl_FragColor = vec4(e*uA, 0.0);
}`;

// the shield: a geodesic bubble whose cells (hexagons round each vertex) glow at their edges
const DOME_VS = `
attribute vec3 bary; attribute vec3 c0; attribute vec3 c1; attribute vec3 c2;
varying vec3 vB; varying vec3 vC0; varying vec3 vC1; varying vec3 vC2; varying vec3 vO; varying vec3 vN; varying vec3 vV; varying float vWy;
void main(){
  vB = bary; vO = normalize(position); vC0 = c0; vC1 = c1; vC2 = c2;
  vec4 w = modelMatrix * vec4(position, 1.0); vWy = w.y; vec4 mv = viewMatrix * w;
  vN = normalize(normalMatrix * position); vV = -mv.xyz; gl_Position = projectionMatrix * mv;
}`;
const DOME_FS = `
uniform float uTime; uniform vec3 uCol; uniform vec3 uCol2; uniform float uA; uniform float uGrow; uniform float uFade; uniform float uSeed;
uniform vec4 uHits[4];
varying vec3 vB; varying vec3 vC0; varying vec3 vC1; varying vec3 vC2; varying vec3 vO; varying vec3 vN; varying vec3 vV; varying float vWy;
${GLSL_NOISE}
void main(){
  if (vWy < 0.0 || uA <= 0.001) discard;
  float facing = abs(dot(normalize(vN), normalize(vV))), rim = pow(1.0 - facing, 2.4);
  vec3 b = vB; float m1 = max(b.x, max(b.y, b.z)), m3 = min(b.x, min(b.y, b.z)), m2 = b.x + b.y + b.z - m1 - m3;
  float hex = 1.0 - smoothstep(0.0, 0.07, m1 - m2);
  // the cell this fragment belongs to: the vertex nearest it (each corner was given to the vertex's three triangles alike)
  vec3 cp = normalize(b.x >= b.y && b.x >= b.z ? vC0 : (b.y >= b.z ? vC1 : vC2));
  float ch = h31(floor(cp*41.0 + uSeed));
  float flick = 0.5 + 0.5*sin(uTime*2.3 + ch*40.0);
  float rip = 0.0, imp = 0.0;
  for (int i = 0; i < 4; i++){ vec4 h = uHits[i]; if (h.w < 0.0 || h.w > 1.5) continue;
    float ang = acos(clamp(dot(vO, normalize(h.xyz)), -1.0, 1.0));
    rip += exp(-pow((ang - h.w*2.2)/0.3, 2.0))*exp(-h.w*1.8); imp += exp(-ang*ang*10.0)*exp(-h.w*5.0); }
  float y01 = vO.y*0.5 + 0.5;
  float grow = step(y01, uGrow), front = exp(-pow((y01 - uGrow)/0.035, 2.0))*step(uGrow, 0.999);
  float keep = step(1.0 - uFade, ch*0.98 + 0.01), edgeF = (1.0 - smoothstep(0.0, 0.08, abs(ch - (1.0 - uFade))))*step(0.001, uFade)*step(uFade, 0.999);
  float e = hex*(0.28 + rim*1.1 + rip*4.0 + imp*2.5)*(0.7 + 0.3*flick) + rim*0.5 + 0.05*flick + rip*0.45 + imp*0.9;
  e = e*grow*keep + front*2.0 + edgeF*hex*2.0;
  vec3 col = mix(uCol, uCol2, clamp(hex*0.5 + rip + imp, 0.0, 1.0));
  gl_FragColor = vec4(col*e*uA, 0.0);
}`;

// the fireball: a ball of churning fire
const CORE_VS = `
uniform float uTime;
varying vec3 vO; varying vec3 vN; varying vec3 vV;
void main(){ vO = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const CORE_FS = `
uniform float uTime; uniform float uA; uniform float uSeed;
varying vec3 vO; varying vec3 vN; varying vec3 vV;
${GLSL_NOISE}
void main(){
  if (uA <= 0.001) discard;
  float facing = abs(dot(normalize(vN), normalize(vV)));
  float n = fbm3(vO*3.2 + vec3(uSeed, -uTime*4.0, uTime*1.3));
  float heat = facing*0.75 + n*0.65 - 0.15;
  vec3 c = mix(vec3(0.7, 0.1, 0.02), vec3(1.0, 0.45, 0.08), smoothstep(0.15, 0.5, heat));
  c = mix(c, vec3(1.0, 0.93, 0.72), smoothstep(0.55, 0.9, heat));
  gl_FragColor = vec4(c*(0.3 + heat*1.05)*smoothstep(0.0, 0.4, facing)*uA, 0.0);
}`;

// ice shards: faceted crystals of clear ice - each facet shaded from a fixed key light, a glassy rim, keen edges,
// a bright core seen through the ice, the floor behind showing through tinted
const ICE_VS = `
attribute float aF; attribute vec3 aB;
varying vec3 vN; varying vec3 vV; varying vec3 vO; varying float vF; varying vec3 vB;
void main(){
  #ifdef USE_INSTANCING
    mat4 im = instanceMatrix;
  #else
    mat4 im = mat4(1.0);
  #endif
  vF = aF; vO = position; vB = aB;
  vec4 mv = modelViewMatrix * im * vec4(position, 1.0);
  vec3 s2 = vec3(dot(im[0].xyz, im[0].xyz), dot(im[1].xyz, im[1].xyz), dot(im[2].xyz, im[2].xyz));   // (normals under a stretched instance)
  vN = normalize(normalMatrix * (mat3(im) * (normal / max(s2, vec3(1e-8))))); vV = -mv.xyz; gl_Position = projectionMatrix * mv;
}`;
const ICE_FS = `
uniform float uTime;
varying vec3 vN; varying vec3 vV; varying vec3 vO; varying float vF; varying vec3 vB;
${GLSL_NOISE}
void main(){
  if (vF <= 0.001) discard;
  vec3 n = normalize(vN), vd = normalize(vV); if (dot(n, vd) < 0.0) n = -n;
  float facing = clamp(dot(n, vd), 0.0, 1.0), fr = pow(1.0 - facing, 2.2);
  vec3 key = normalize((viewMatrix * vec4(0.45, 0.8, 0.4, 0.0)).xyz), fill = normalize((viewMatrix * vec4(-0.6, -0.2, 0.5, 0.0)).xyz);
  float lam = max(dot(n, key), 0.0), back = max(dot(n, fill), 0.0);
  float spec = pow(max(dot(reflect(-vd, n), key), 0.0), 36.0);
  float edge = 1.0 - smoothstep(0.0, 0.09, min(vB.x, min(vB.y, vB.z)));
  float axis = 1.0 - smoothstep(0.0, 0.03, length(vO.xy));
  float core = pow(facing, 3.0)*(0.45 + 0.55*axis);
  float glit = step(0.86, vn3(vO*170.0 + vec3(0.0, 0.0, uTime*3.0)))*facing;
  vec3 deep = vec3(0.06, 0.3, 0.68), mid = vec3(0.36, 0.72, 1.0), pale = vec3(0.84, 0.96, 1.0);
  vec3 e = deep*0.34 + mid*(lam*0.5 + back*0.12) + pale*(fr*0.7 + edge*0.62) + vec3(0.92, 0.98, 1.0)*(core*0.42 + glit*0.45) + vec3(1.0)*spec*1.4;
  float cov = clamp(0.15 + fr*0.3 + edge*0.16 + lam*0.05, 0.0, 0.8);
  gl_FragColor = vec4((e + deep*0.1*cov)*vF, cov*vF);
}`;

// ---------------------------------------------------------------- the manager
function create(o) {
  o = o || {};
  const T3 = window.THREE;
  if (!T3 || !o.scene) return null;
  const D3 = window.DC3D || null;
  const scene = o.scene;
  let camera = o.camera || null, R = o.renderer || null;
  let qName = QUALITY[o.quality] ? o.quality : 'high', Q = QUALITY[qName], calm = !!o.calm, disposed = false, warmFrames = R ? 2 : 0;
  const root = new T3.Group(); root.name = 'fx3d'; root.matrixAutoUpdate = false; scene.add(root);
  const uT = { value: 0 };   // the clock every shader reads (shared uniform object)
  let now = 0, nextId = 1;
  const owned = { geo: [], mat: [] };
  const own = (g, m) => { if (g) owned.geo.push(g); if (m) owned.mat.push(m); };
  const BLEND = { transparent: true, depthWrite: false, depthTest: true, blending: T3.CustomBlending,
    blendSrc: T3.OneFactor, blendDst: T3.OneMinusSrcAlphaFactor, blendSrcAlpha: T3.OneFactor, blendDstAlpha: T3.OneMinusSrcAlphaFactor };
  function shader(vs, fs, uniforms, extra) {
    const m = new T3.ShaderMaterial(Object.assign({ vertexShader: vs, fragmentShader: fs, uniforms: Object.assign({ uTime: uT }, uniforms || {}), toneMapped: false, fog: false }, BLEND, extra || {}));
    own(null, m); return m;
  }
  function addMesh(m, order) { m.frustumCulled = false; m.renderOrder = order === undefined ? 3 : order; m.visible = false; m.matrixAutoUpdate = true; root.add(m); return m; }

  // ------------------------------------------------ particles (ring buffer of P_CAP, written where they are born)
  const PS = 24, pData = new Float32Array(P_CAP * PS);
  for (let i = 0; i < P_CAP; i++) pData[i * PS + 3] = -1e9;
  const pGeo = new T3.InstancedBufferGeometry();
  pGeo.setAttribute('position', new T3.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  pGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const pBuf = new T3.InstancedInterleavedBuffer(pData, PS, 1); pBuf.setUsage(T3.DynamicDrawUsage);
  ['iP', 'iV', 'iC', 'iS', 'iX', 'iY'].forEach((n, i) => pGeo.setAttribute(n, new T3.InterleavedBufferAttribute(pBuf, 4, i * 4)));
  pGeo.instanceCount = Q.cap; own(pGeo);
  const pMesh = addMesh(new T3.Mesh(pGeo, shader(P_VS, P_FS)), 4); pMesh.name = 'fx3d:particles';
  let pHead = 0, pLo = 1e9, pHi = -1, pWrap = false, pLive = -1;
  const pRange = { start: 0, count: 0 };
  // the brush: what the next emit() draws (set with brush(), adjusted with the fields, read by emit)
  const Bp = { shape: 0, c: COL.white, a: 1, life: 1, s0: 0.05, s1: 0.05, g: 0, drag: 0, st: 0, spin: 0, fin: 0.1, fout: 0.5, pull: 0, jl: 0.5, js: 0.4 };
  function brush(shape, c, a, life, s0, s1, g, drag, st) {
    Bp.shape = shape; Bp.c = c; Bp.a = a; Bp.life = life; Bp.s0 = s0; Bp.s1 = s1; Bp.g = g || 0; Bp.drag = drag || 0; Bp.st = st || 0;
    Bp.spin = 0; Bp.fin = 0.08; Bp.fout = 0.45; Bp.jl = 0.5; Bp.js = 0.4;
    // (smoke is drawn a little nearer the camera than it is, by about its size, so the floor never slices it with a straight edge)
    Bp.pull = shape === 2 ? Math.max(s0, s1) * 1.3 : 0;
  }
  function emit(x, y, z, vx, vy, vz) {
    const i = pHead, b = i * PS, life = Bp.life * (1 - Bp.jl * 0.5 + Bp.jl * Math.random()), sj = 1 - Bp.js * 0.5 + Bp.js * Math.random();
    pHead = (pHead + 1) % Q.cap; if (pHead === 0) pWrap = true;
    pData[b] = x; pData[b + 1] = y; pData[b + 2] = z; pData[b + 3] = now;
    pData[b + 4] = vx; pData[b + 5] = vy; pData[b + 6] = vz; pData[b + 7] = life;
    pData[b + 8] = Bp.c[0]; pData[b + 9] = Bp.c[1]; pData[b + 10] = Bp.c[2]; pData[b + 11] = Bp.a;
    pData[b + 12] = Bp.s0 * sj; pData[b + 13] = Bp.s1 * sj; pData[b + 14] = Bp.g; pData[b + 15] = Bp.drag;
    pData[b + 16] = Bp.shape; pData[b + 17] = Bp.st; pData[b + 18] = Bp.spin * (Math.random() * 2 - 1); pData[b + 19] = Math.random();
    pData[b + 20] = Bp.pull; pData[b + 21] = Bp.fin; pData[b + 22] = Bp.fout; pData[b + 23] = 0;
    if (i < pLo) pLo = i; if (i > pHi) pHi = i;
    if (now + life > pLive) pLive = now + life;
  }
  const N = (n) => Math.max(1, Math.round(n * Q.parts));
  // a burst of n, from (x,y,z), speeds sp0..sp1 in random directions; up biases them upward (0..1); flat squashes y
  function burst(n, x, y, z, sp0, sp1, up, flat) {
    n = N(n);
    for (let i = 0; i < n; i++) {
      let dx = Math.random() * 2 - 1, dy = Math.random() * 2 - 1, dz = Math.random() * 2 - 1; const l = Math.hypot(dx, dy, dz) || 1;
      dx /= l; dy /= l; dz /= l; dy = dy * (1 - (flat || 0)) + (up || 0); const s = sp0 + (sp1 - sp0) * Math.random();
      emit(x, y, z, dx * s, dy * s, dz * s);
    }
  }
  function pUpload() {
    if (pHi < 0 && !pWrap) return;
    pBuf.updateRanges.length = 0;
    if (pWrap || pHi - pLo > Q.cap * 0.75) { pRange.start = 0; pRange.count = Q.cap * PS; }
    else { pRange.start = pLo * PS; pRange.count = (pHi - pLo + 1) * PS; }
    pBuf.updateRanges.push(pRange); pBuf.needsUpdate = true;
    pLo = 1e9; pHi = -1; pWrap = false;
  }
  function pKillAll() { for (let i = 0; i < P_CAP; i++) pData[i * PS + 3] = -1e9; pBuf.updateRanges.length = 0; pBuf.needsUpdate = true; pLive = -1; pLo = 1e9; pHi = -1; pWrap = false; }

  // ------------------------------------------------ ribbons (RB strips of up to RP points, one mesh)
  const RV = RB * RP * 2;
  const rGeo = new T3.BufferGeometry();
  const rPos = new Float32Array(RV * 3), rUv = new Float32Array(RV * 2), rCol = new Float32Array(RV * 4), rSt = new Float32Array(RV * 4);
  const rPt = new Float32Array(RB * RP * 3), rW = new Float32Array(RB * RP), rPc = new Float32Array(RB * RP * 4);
  const rUsed = new Uint8Array(RB), rN = new Uint8Array(RB);
  for (let i = 0; i < RV; i++) rUv[i * 2 + 1] = (i & 1) ? 1 : -1;
  rGeo.setAttribute('position', new T3.BufferAttribute(rPos, 3).setUsage(T3.DynamicDrawUsage));
  rGeo.setAttribute('aUv', new T3.BufferAttribute(rUv, 2).setUsage(T3.DynamicDrawUsage));
  rGeo.setAttribute('aCol', new T3.BufferAttribute(rCol, 4).setUsage(T3.DynamicDrawUsage));
  rGeo.setAttribute('aSt', new T3.BufferAttribute(rSt, 4).setUsage(T3.DynamicDrawUsage));
  { const idx = new Uint16Array(RB * (RP - 1) * 6); let k = 0;
    for (let r = 0; r < RB; r++) for (let j = 0; j < RP - 1; j++) { const v = (r * RP + j) * 2; idx[k++] = v; idx[k++] = v + 1; idx[k++] = v + 2; idx[k++] = v + 1; idx[k++] = v + 3; idx[k++] = v + 2; }
    rGeo.setIndex(new T3.BufferAttribute(idx, 1)); }
  own(rGeo);
  const rMesh = addMesh(new T3.Mesh(rGeo, shader(R_VS, R_FS, {}, { side: T3.DoubleSide })), 5); rMesh.name = 'fx3d:ribbons';
  let rLive = 0, rDirty = false;
  // style: 0 beam, 1 fire, 2 tendril, 3 slash, 4 shadow streak; core: the beam's core keenness (bigger = thinner)
  function rbTake(style, core) {
    for (let i = 0; i < RB; i++) if (!rUsed[i]) {
      rUsed[i] = 1; rN[i] = 0; rLive++; const sd = Math.random();
      for (let v = i * RP * 2; v < (i + 1) * RP * 2; v++) { rSt[v * 4] = style; rSt[v * 4 + 1] = sd; rSt[v * 4 + 2] = core || 30; rSt[v * 4 + 3] = 0; }
      rGeo.attributes.aSt.needsUpdate = true; return i;
    }
    return -1;
  }
  function rbGive(i) {
    if (i < 0 || !rUsed[i]) return; rUsed[i] = 0; rLive--; rN[i] = 0;
    for (let v = i * RP * 2; v < (i + 1) * RP * 2; v++) { rCol[v * 4 + 3] = 0; rPos[v * 3] = rPos[v * 3 + 1] = rPos[v * 3 + 2] = 0; }
    rDirty = true;
  }
  function rbPt(i, j, x, y, z, w, c, a) {
    if (i < 0 || j >= RP) return; const k = i * RP + j;
    rPt[k * 3] = x; rPt[k * 3 + 1] = y; rPt[k * 3 + 2] = z; rW[k] = w; rPc[k * 4] = c[0]; rPc[k * 4 + 1] = c[1]; rPc[k * 4 + 2] = c[2]; rPc[k * 4 + 3] = a;
    if (j + 1 > rN[i]) rN[i] = j + 1;
  }
  function rbLen(i, n) { if (i >= 0) rN[i] = Math.min(RP, n); }
  function rbBuild() {
    if (!rLive && !rDirty) return;
    const me = camera ? camera.matrixWorld.elements : null, cx = me ? me[12] : 0, cy = me ? me[13] : 2, cz = me ? me[14] : 6;
    for (let r = 0; r < RB; r++) {
      if (!rUsed[r]) continue;
      const n = rN[r], base = r * RP;
      for (let j = 0; j < RP; j++) {
        const v = (base + j) * 2;
        if (j >= n || n < 2) { rCol[v * 4 + 3] = rCol[v * 4 + 7] = 0; const kk = (base + Math.max(0, n - 1)) * 3;
          rPos[v * 3] = rPos[v * 3 + 3] = rPt[kk]; rPos[v * 3 + 1] = rPos[v * 3 + 4] = rPt[kk + 1]; rPos[v * 3 + 2] = rPos[v * 3 + 5] = rPt[kk + 2]; continue; }
        const k = base + j, ka = base + Math.max(0, j - 1), kb = base + Math.min(n - 1, j + 1);
        const px = rPt[k * 3], py = rPt[k * 3 + 1], pz = rPt[k * 3 + 2];
        let tx = rPt[kb * 3] - rPt[ka * 3], ty = rPt[kb * 3 + 1] - rPt[ka * 3 + 1], tz = rPt[kb * 3 + 2] - rPt[ka * 3 + 2];
        const vx = cx - px, vy = cy - py, vz = cz - pz;
        let sx = ty * vz - tz * vy, sy = tz * vx - tx * vz, sz = tx * vy - ty * vx; const sl = Math.hypot(sx, sy, sz);
        if (sl < 1e-7) { sx = 0; sy = 1; sz = 0; } else { sx /= sl; sy /= sl; sz /= sl; }
        const w = rW[k];
        rPos[v * 3] = px - sx * w; rPos[v * 3 + 1] = py - sy * w; rPos[v * 3 + 2] = pz - sz * w;
        rPos[v * 3 + 3] = px + sx * w; rPos[v * 3 + 4] = py + sy * w; rPos[v * 3 + 5] = pz + sz * w;
        const u = j / (n - 1); rUv[v * 2] = rUv[v * 2 + 2] = u;
        for (let c = 0; c < 4; c++) rCol[v * 4 + c] = rCol[v * 4 + 4 + c] = rPc[k * 4 + c];
      }
    }
    rGeo.attributes.position.needsUpdate = true; rGeo.attributes.aUv.needsUpdate = true; rGeo.attributes.aCol.needsUpdate = true;
    rDirty = false;
  }

  // ------------------------------------------------ pooled meshes
  function pool(n, make) { const a = []; for (let i = 0; i < n; i++) { const it = make(i); it.busy = false; a.push(it); } return a; }
  function take(p) { for (let i = 0; i < p.length; i++) if (!p[i].busy) { p[i].busy = true; p[i].mesh.visible = true; return p[i]; } return null; }
  function give(it) { if (!it) return; it.busy = false; it.mesh.visible = false; }
  const v3 = (x, y, z) => new T3.Vector3(x || 0, y || 0, z || 0);
  // rings on the ground
  const ringGeo = new T3.PlaneGeometry(2, 2, 1, 1); ringGeo.rotateX(-Math.PI / 2); own(ringGeo);
  const rings = pool(N_RING, () => {
    const u = { uCol: { value: v3() }, uA: { value: 0 }, uR: { value: 0.5 }, uW: { value: 0.05 }, uStyle: { value: 0 }, uSeed: { value: 0 } };
    const m = shader(RING_VS, RING_FS, u, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const mesh = addMesh(new T3.Mesh(ringGeo, m), 2); mesh.name = 'fx3d:ring'; return { mesh, u };
  });
  // glow cards
  const flGeo = new T3.PlaneGeometry(2, 2); own(flGeo);
  const flares = pool(N_FLARE, () => {
    const u = { uCol: { value: v3() }, uA: { value: 0 }, uSize: { value: 0.3 }, uPull: { value: 0.3 }, uStyle: { value: 0 }, uSeed: { value: 0 } };
    const mesh = addMesh(new T3.Mesh(flGeo, shader(FL_VS, FL_FS, u)), 6); mesh.name = 'fx3d:flare'; return { mesh, u };
  });
  // columns
  const colGeo = new T3.CylinderGeometry(1, 1, 1, 40, 8, true); colGeo.translate(0, 0.5, 0); own(colGeo);
  const cols = pool(N_COL, () => {
    const u = { uCol: { value: v3() }, uCol2: { value: v3() }, uA: { value: 0 }, uStyle: { value: 0 }, uSeed: { value: 0 }, uCut: { value: 0 } };
    const mesh = addMesh(new T3.Mesh(colGeo, shader(COL_VS, COL_FS, u, { side: T3.DoubleSide })), 3); mesh.name = 'fx3d:column'; return { mesh, u };
  });
  // shield bubbles
  const domeGeo = (() => {
    const g = new T3.IcosahedronGeometry(1, 5), P = g.attributes.position, n = P.count;
    const bary = new Float32Array(n * 3), c0 = new Float32Array(n * 3), c1 = new Float32Array(n * 3), c2 = new Float32Array(n * 3);
    for (let t = 0; t < n; t += 3) for (let k = 0; k < 3; k++) {
      const v = t + k; bary[v * 3 + k] = 1;
      for (let a = 0; a < 3; a++) { c0[v * 3 + a] = P.getComponent(t, a); c1[v * 3 + a] = P.getComponent(t + 1, a); c2[v * 3 + a] = P.getComponent(t + 2, a); }
    }
    g.setAttribute('bary', new T3.BufferAttribute(bary, 3)); g.setAttribute('c0', new T3.BufferAttribute(c0, 3));
    g.setAttribute('c1', new T3.BufferAttribute(c1, 3)); g.setAttribute('c2', new T3.BufferAttribute(c2, 3));
    g.deleteAttribute('uv'); own(g); return g;
  })();
  const domes = pool(N_DOME, () => {
    const hits = []; for (let i = 0; i < 4; i++) hits.push(new T3.Vector4(1, 0, 0, -1));
    const u = { uCol: { value: v3() }, uCol2: { value: v3() }, uA: { value: 0 }, uGrow: { value: 0 }, uFade: { value: 1 }, uSeed: { value: 0 }, uHits: { value: hits } };
    const mesh = addMesh(new T3.Mesh(domeGeo, shader(DOME_VS, DOME_FS, u, { side: T3.DoubleSide })), 3); mesh.name = 'fx3d:shield'; return { mesh, u };
  });
  // fireball cores
  const coreGeo = new T3.IcosahedronGeometry(1, 3); own(coreGeo);
  const cores = pool(N_CORE, () => {
    const u = { uA: { value: 0 }, uSeed: { value: 0 } };
    const mesh = addMesh(new T3.Mesh(coreGeo, shader(CORE_VS, CORE_FS, u)), 5); mesh.name = 'fx3d:fireball'; return { mesh, u };
  });
  // ice shards (one instanced mesh)
  // an elongated, slightly irregular hexagonal bipyramid with a short waist: a long point forward (-z), a short one behind;
  // flat facets (every triangle its own normal) and barycentrics so the shader can light the facet edges
  const shardGeo = (() => {
    const pos = [], bc = [], S = 6, r0 = [], r1 = [], RAD = [0.034, 0.027, 0.032, 0.025, 0.035, 0.028], TW = 0.35;
    for (let k = 0; k < S; k++) { const a = k / S * Math.PI * 2, r = RAD[k];
      r0.push([Math.cos(a) * r, Math.sin(a) * r, -0.025]); r1.push([Math.cos(a + TW) * r * 0.92, Math.sin(a + TW) * r * 0.92, 0.02]); }
    const tip = [0.004, -0.003, -0.2], tail = [-0.003, 0.002, 0.085];
    const tri = (a, b, c) => { pos.push(...a, ...c, ...b); bc.push(1, 0, 0, 0, 1, 0, 0, 0, 1); };   // (wound to face out)
    for (let k = 0; k < S; k++) { const j = (k + 1) % S;
      tri(r0[k], r0[j], tip); tri(r0[j], r0[k], r1[k]); tri(r0[j], r1[k], r1[j]); tri(r1[j], r1[k], tail); }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    g.setAttribute('aB', new T3.Float32BufferAttribute(bc, 3));
    g.setAttribute('aF', new T3.InstancedBufferAttribute(new Float32Array(N_SHARD), 1).setUsage(T3.DynamicDrawUsage));
    own(g); return g;
  })();
  const shardMesh = new T3.InstancedMesh(shardGeo, shader(ICE_VS, ICE_FS), N_SHARD);
  shardMesh.instanceMatrix.setUsage(T3.DynamicDrawUsage); addMesh(shardMesh, 4); shardMesh.name = 'fx3d:shards';
  const shardUsed = new Uint8Array(N_SHARD); let shardLive = 0, shardDirty = false;
  // arrows: the game's own (DC3D.projectile), instanced: three meshes for every arrow in flight
  const arrowMeshes = [], arrowUsed = new Uint8Array(N_ARROW); let arrowLive = 0, arrowDirty = false;
  if (D3 && D3.projectile) {
    try {
      const g = D3.projectile('arrow');
      g.traverse((m) => {
        if (!m.isMesh) return;
        const mat = m.material.clone(); mat.fog = false; own(null, mat);
        const im = new T3.InstancedMesh(m.geometry, mat, N_ARROW); im.instanceMatrix.setUsage(T3.DynamicDrawUsage);
        im.castShadow = false; im.receiveShadow = false; addMesh(im, 0); im.name = 'fx3d:arrows'; arrowMeshes.push(im);
      });
    } catch (e) { arrowMeshes.length = 0; }
  }
  const _p = new T3.Vector3(), _m4 = new T3.Matrix4(), _q = new T3.Quaternion(), _q2 = new T3.Quaternion(), _s = new T3.Vector3(), _z0 = new T3.Matrix4().makeScale(0, 0, 0), _negZ = new T3.Vector3(0, 0, -1), _ax = new T3.Vector3();
  // the arrow model's point (its least z, the model points -z): the glint rides there
  let arrowTip = -0.3;
  if (arrowMeshes.length) { let z = 0; for (const im of arrowMeshes) { const g = im.geometry; if (!g.boundingBox) g.computeBoundingBox(); z = Math.min(z, g.boundingBox.min.z); } if (z < 0) arrowTip = z; }
  for (let i = 0; i < N_SHARD; i++) shardMesh.setMatrixAt(i, _z0);
  for (const im of arrowMeshes) for (let i = 0; i < N_ARROW; i++) im.setMatrixAt(i, _z0);
  function instTake(used, n) { for (let i = 0; i < n; i++) if (!used[i]) { used[i] = 1; return i; } return -1; }
  // place instance i along direction (dx,dy,dz), size s; fade (shards only); spin: turned that far about its long axis; th: its thickness (x s)
  function shardSet(i, x, y, z, dx, dy, dz, s, f, spin, th) {
    if (i < 0) return; _s.set(dx, dy, dz).normalize(); _q.setFromUnitVectors(_negZ, _s);
    if (spin) { _q2.setFromAxisAngle(_negZ, spin); _q.multiply(_q2); }
    th = th || 1; _s.set(s * th, s * th, s); _m4.compose(_p.set(x, y, z), _q, _s);
    shardMesh.setMatrixAt(i, _m4); shardGeo.attributes.aF.array[i] = f; shardDirty = true;
  }
  // a tumbling fragment: turned ang about the axis seed picks, size s (squat: half as long), fade f
  function shardChip(i, x, y, z, seed, ang, s, f) {
    if (i < 0) return; _ax.set(Math.sin(seed * 7.1), Math.cos(seed * 13.7), Math.sin(seed * 3.3 + 1)).normalize(); _q.setFromAxisAngle(_ax, ang + seed * 6);
    _s.set(s, s, s * 0.5); _m4.compose(_p.set(x, y, z), _q, _s);
    shardMesh.setMatrixAt(i, _m4); shardGeo.attributes.aF.array[i] = f; shardDirty = true;
  }
  function shardGive(i) { if (i < 0 || !shardUsed[i]) return; shardUsed[i] = 0; shardLive--; shardMesh.setMatrixAt(i, _z0); shardGeo.attributes.aF.array[i] = 0; shardDirty = true; }
  function arrowSet(i, x, y, z, dx, dy, dz, s) {
    if (i < 0 || !arrowMeshes.length) return; _s.set(dx, dy, dz).normalize(); _q.setFromUnitVectors(_negZ, _s); _s.set(s, s, s); _m4.compose(_p.set(x, y, z), _q, _s);
    for (const im of arrowMeshes) im.setMatrixAt(i, _m4); arrowDirty = true;
  }
  function arrowHide(i) { if (i < 0) return; for (const im of arrowMeshes) im.setMatrixAt(i, _z0); arrowDirty = true; }
  function arrowGive(i) { if (i < 0 || !arrowUsed[i]) return; arrowUsed[i] = 0; arrowLive--; arrowHide(i); }

  // ------------------------------------------------ ends ("spots") and scratch
  const V0 = new T3.Vector3(), V1 = new T3.Vector3(), V2 = new T3.Vector3(), V3 = new T3.Vector3(), V4 = new T3.Vector3(), V5 = new T3.Vector3();
  function mkSpot() { return { key: null, v: null, o: null, hd: null, h0: 0.86, p: new T3.Vector3(), H: 0.86, R: 0.3, ok: false }; }
  function setSpot(s, x, h) {
    s.key = x || null; s.v = s.o = s.hd = null; s.h0 = h > 0 ? h : 0.86; s.ok = false;
    if (!x) return;
    if (x.isVector3) s.v = x; else if (x.isObject3D) s.o = x; else if (x.object3D && x.object3D.isObject3D) { s.hd = x; s.o = x.object3D; } else return;
    s.ok = true; resolve(s);
  }
  function resolve(s) {
    if (!s.ok) return;
    if (s.v) s.p.copy(s.v);
    else { s.o.updateWorldMatrix(true, false); const e = s.o.matrixWorld.elements; s.p.set(e[12], e[13], e[14]); }
    let H = s.h0, Rr = H * 0.35;
    if (s.hd && s.hd.height > 0) { H = s.hd.height * (s.o.scale.y || 1); Rr = (s.hd.radius || H * 0.35) * (s.o.scale.x || 1); }
    s.H = H; s.R = Math.max(0.12, Math.min(Rr, H * 0.8));
  }
  function copySpot(d, s) { d.key = s.key; d.v = s.v; d.o = s.o; d.hd = s.hd; d.h0 = s.h0; d.ok = s.ok; d.p.copy(s.p); d.H = s.H; d.R = s.R; }
  // the caster's hand: chest high, a little towards the other end
  // (Depthcrawl AFK) opts.src(out) -> bool: a fireball born somewhere else - the ember stone of a staff: followed until the ball leaves
  // it, held there after, so the ball does not swing with the staff on its way
  function hand(e, s, out) {
    if (e.src && s === e.A) { if (!e.srcOk || e.t <= e.f[0]) e.srcOk = !!e.src(e.srcP) || e.srcOk; if (e.srcOk) return out.copy(e.srcP); }
    return out.set(s.p.x + e.dx * (s.R * 0.7 + 0.06), s.p.y + s.H * 0.66, s.p.z + e.dz * (s.R * 0.7 + 0.06)); }
  function chest(s, out, f) { out.set(s.p.x, s.p.y + s.H * (f === undefined ? 0.55 : f), s.p.z); return out; }

  // ------------------------------------------------ effects
  function mkFx() {
    const e = { on: false, kind: '', id: 0, t: 0, dur: 0, hit: 0, A: mkSpot(), B: mkSpot(), C: [], nC: 0, rb: new Int16Array(16), ms: [], si: new Int16Array(48),
      f: new Float32Array(384), light: null, ls: { i: 0, c: new T3.Color(), p: new T3.Vector3(), d: 0, dc: 2 }, calm: false, dx: 1, dz: 0, done: 0, ccol: null, onB: true };
    for (let i = 0; i < 4; i++) e.C.push(mkSpot());
    for (let i = 0; i < 10; i++) e.ms.push(null);
    return e;
  }
  const FX = []; for (let i = 0; i < MAX_FX; i++) FX.push(mkFx());
  const env = (t, a, b, c, d) => (b > a ? Math.min(1, Math.max(0, (t - a) / (b - a))) : 1) * (d > c ? 1 - Math.min(1, Math.max(0, (t - c) / (d - c))) : 1);
  const cl = (x) => x < 0 ? 0 : x > 1 ? 1 : x;
  const eo = (x) => { x = cl(x); return 1 - (1 - x) * (1 - x) * (1 - x); };
  const rr = (a, b) => a + (b - a) * Math.random();
  const once = (e, bit) => { if (e.done & bit) return false; e.done |= bit; return true; };

  function ringOn(e, slot, style, c, Rmax, seed) {
    const it = take(rings); e.ms[slot] = it; if (!it) return null;
    it.u.uStyle.value = style; it.u.uCol.value.set(c[0], c[1], c[2]); it.u.uA.value = 0; it.u.uR.value = 0.5; it.u.uW.value = 0.05; it.u.uSeed.value = seed === undefined ? Math.random() * 10 : seed;
    it.mesh.scale.set(Rmax, 1, Rmax); it.mesh.rotation.set(0, Math.random() * 6.28, 0); return it;
  }
  function ringAt(it, s, y) { if (it) it.mesh.position.set(s.p.x, s.p.y + (y || 0.014), s.p.z); }
  function flareOn(e, slot, style, c, size, pull) {
    const it = take(flares); e.ms[slot] = it; if (!it) return null;
    it.u.uStyle.value = style; it.u.uCol.value.set(c[0], c[1], c[2]); it.u.uA.value = 0; it.u.uSize.value = size; it.u.uPull.value = pull === undefined ? 0.35 : pull; it.u.uSeed.value = Math.random() * 6;
    return it;
  }
  function colOn(e, slot, style, c, c2) {
    const it = take(cols); e.ms[slot] = it; if (!it) return null;
    it.u.uStyle.value = style; it.u.uCol.value.set(c[0], c[1], c[2]); it.u.uCol2.value.set(c2[0], c2[1], c2[2]); it.u.uA.value = 0; it.u.uCut.value = 0; it.u.uSeed.value = Math.random() * 10;
    return it;
  }
  // light borrowed from the caller: lit() each frame while it should glow
  function lit(e, x, y, z, c, k) {
    const L = e.light; if (!L || L.userData.fx3dOwner !== e.id) return;
    L.position.set(x, y, z); L.color.setRGB(c[0], c[1], c[2]); L.intensity = e.ls.i + k; L.distance = 5; L.decay = 1.6;
  }
  function lightBack(e) {
    const L = e.light; if (!L) return;
    if (L.userData.fx3dOwner === e.id) { L.intensity = e.ls.i; L.color.copy(e.ls.c); L.position.copy(e.ls.p); L.distance = e.ls.d; L.decay = e.ls.dc; L.userData.fx3dOwner = 0; }
    e.light = null;
  }
  // a struck target's shield ripples (from: where the blow came from)
  function hitShields(s, fx, fy, fz) {
    if (!s.key) return;
    for (const e of FX) {
      if (!e.on || e.kind !== 'shield' || e.B.key !== s.key || e.t > e.dur - 0.3) continue;
      const k = e.f[20] | 0; e.f[20] = (k + 1) % 4;
      const cy = e.B.p.y + e.f[1] * 0.35;
      let dx = -e.dx, dy = 0.3, dz = 0.6 - e.dz;
      if (fx !== undefined) { const ax = fx - e.B.p.x, ay = fy - cy, az = fz - e.B.p.z, l = Math.hypot(ax, ay, az); if (l > 1e-4) { dx = ax / l; dy = ay / l; dz = az / l; } }
      { const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; }
      e.f[21 + k * 4] = dx; e.f[22 + k * 4] = dy; e.f[23 + k * 4] = dz; e.f[24 + k * 4] = e.t;
      // sparks where it struck
      const r = e.f[1];
      brush(1, COL.shieldW, 1.2, 0.4, 0.03, 0.005, 2.5, 1.5, 0.05);
      burst(8, e.B.p.x + dx * r, cy + dy * r, e.B.p.z + dz * r, 0.6, 1.6, 0.2);
    }
  }

  // ---- each kind: start(e, opts) sets it up and returns nothing; step(e, dt) runs it, e.t seconds in
  const K = {};

  K.heal = {
    start(e) {
      const B = e.B, Rr = Math.max(B.R * 2.0, B.H * 0.7);
      const r = ringOn(e, 0, 1, COL.gold, Rr); if (r) r.u.uW.value = 0.045;
      colOn(e, 1, 2, COL.gold, COL.green);
      if (Q.glow) flareOn(e, 2, 0, COL.gold, B.H * 0.45, 0.35);
      e.f[0] = Math.hypot(e.A.p.x - B.p.x, e.A.p.z - B.p.z) > 0.15 ? 1 : 0;
      e.dur = 1.7; e.hit = 0.35;
    },
    step(e, dt) {
      const B = e.B, t = e.t, H = B.H, sc = H / 0.86;
      const r = e.ms[0]; if (r) { ringAt(r, B); r.u.uR.value = 0.3 + 0.62 * eo(t / 0.8); r.u.uA.value = env(t, 0, 0.15, 0.9, 1.6) * 1.1; r.mesh.rotation.y += dt * 0.6; }
      const c = e.ms[1]; if (c) { c.mesh.position.copy(B.p); c.mesh.scale.set(B.R * 0.95, H * 1.35, B.R * 0.95); c.u.uA.value = env(t, 0, 0.3, 0.8, 1.5) * 0.6; }
      const f = e.ms[2]; if (f) { chest(B, f.mesh.position, 0.5); f.u.uA.value = env(t, 0.05, 0.35, 0.5, 1.3) * 0.35; f.u.uSize.value = H * (0.45 + 0.25 * Math.exp(-Math.abs(t - 0.35) * 8)); }
      // motes rising round the body
      if (t < 1.15) {
        e.f[60] += dt * 60 * Q.parts;
        while (e.f[60] >= 1) { e.f[60] -= 1;
          const a = Math.random() * 6.283, rad = Math.sqrt(Math.random()) * B.R * 1.3;
          brush(3, Math.random() < 0.55 ? COL.gold : COL.green, 1.1, 1.15, 0.05 * sc, 0.014 * sc, -0.25, 0.5); Bp.fin = 0.15; Bp.fout = 0.55;
          emit(B.p.x + Math.cos(a) * rad, B.p.y + Math.random() * H * 0.45, B.p.z + Math.sin(a) * rad, -Math.sin(a) * 0.12, rr(0.35, 0.8) * sc, Math.cos(a) * 0.12);
        }
        e.f[61] += dt * 9 * Q.parts;
        while (e.f[61] >= 1) { e.f[61] -= 1; brush(5, COL.healW, 0.8, 0.45, 0.1 * sc, 0.02 * sc); Bp.fin = 0.2; Bp.pull = 0.2;
          emit(B.p.x + rr(-1, 1) * B.R, B.p.y + rr(0.15, 1.0) * H, B.p.z + rr(-1, 1) * B.R * 0.6 + B.R * 0.4, 0, 0.15, 0); }
      }
      if (t >= e.hit && once(e, 1)) { brush(3, COL.healW, 1.2, 0.9, 0.05 * sc, 0.01 * sc, -0.2, 2.5); Bp.pull = 0.15; chest(B, V0); burst(18, V0.x, V0.y, V0.z, 0.5, 1.1, 0.25); }
      // a thread of light from the healer to the healed
      if (e.f[0] && t < 0.4) {
        hand(e, e.A, V1); chest(B, V2, 0.6);
        e.f[62] += dt * 70 * Q.parts;
        while (e.f[62] >= 1) { e.f[62] -= 1; const s = Math.random() * Math.min(1, t / 0.3), up = Math.sin(s * Math.PI) * 0.25;
          brush(3, COL.gold, 1, 0.35, 0.04 * sc, 0.01 * sc, 0, 1);
          emit(V1.x + (V2.x - V1.x) * s, V1.y + (V2.y - V1.y) * s + up, V1.z + (V2.z - V1.z) * s, (V2.x - V1.x) * 1.2, (V2.y - V1.y) * 1.2, (V2.z - V1.z) * 1.2); }
      }
    }
  };

  K.smite = {
    start(e) {
      const B = e.B;
      const c = colOn(e, 0, 0, COL.holy, COL.holyG);
      if (Q.glow) colOn(e, 1, 0, COL.holyG, COL.holyG);
      ringOn(e, 2, 0, COL.holy, Math.max(1.0, B.H * 1.3));
      ringOn(e, 3, 4, COL.holyG, B.R * 2.0);
      if (Q.glow) flareOn(e, 4, 1, COL.holy, B.H * 0.9, 0.5);
      e.dur = 1.4; e.hit = 0.22; void c;
    },
    step(e, dt) {
      const B = e.B, t = e.t, H = B.H, sc = H / 0.86, hit = e.hit;
      const top = Math.max(5, H * 6);
      // the shaft comes down narrow, widens as it strikes, then narrows to a thread and fades
      const open = t < hit ? 0 : eo((t - hit) / 0.12), shut = cl((t - hit - 0.12) / 0.85), wk = (0.32 + 0.78 * open) * (1 - 0.72 * shut * shut * (3 - 2 * shut));
      const c = e.ms[0];
      if (c) { c.mesh.position.copy(B.p); const w = B.R * 1.05 * wk; c.mesh.scale.set(w, top, w); c.mesh.rotation.y = t * 0.6;
        c.u.uCut.value = t < hit ? 1 - eo(t / hit) : 0; c.u.uA.value = env(t, 0, 0.03, hit + 0.3, 1.25) * (t < hit ? 0.8 : 0.62 + 0.25 * Math.exp(-(t - hit) * 9)); }
      const g = e.ms[1];
      if (g) { g.mesh.position.copy(B.p); const w = B.R * 2.1 * wk + 0.05; g.mesh.scale.set(w, top, w); g.mesh.rotation.y = -t * 0.4;
        g.u.uCut.value = t < hit ? 1 - eo(t / hit) : 0; g.u.uA.value = env(t, 0, 0.05, hit + 0.1, 1.0) * 0.2; }
      const r = e.ms[2]; if (r) { ringAt(r, B); const u = (t - hit) / 0.55; r.u.uR.value = 0.08 + 0.85 * eo(u); r.u.uW.value = 0.05; r.u.uA.value = t < hit ? 0 : env(u, 0, 0.05, 0.3, 1) * 1.1; }
      const gl = e.ms[3]; if (gl) { ringAt(gl, B, 0.012); gl.u.uR.value = 0.75 * (0.5 + 0.5 * wk); gl.u.uA.value = env(t, hit - 0.1, hit, hit + 0.2, 1.25) * 0.75; }
      const f = e.ms[4]; if (f) { f.mesh.position.set(B.p.x, B.p.y + H * 0.6, B.p.z); f.u.uA.value = t < hit ? 0 : Math.exp(-(t - hit) * 7) * 0.4; f.u.uSize.value = H * (0.4 + 0.3 * eo((t - hit) / 0.3)); }
      if (t >= hit && once(e, 1)) {
        brush(1, COL.holy, 1.3, 0.75, 0.035 * sc, 0.006 * sc, 3.5, 1.2, 0.06); Bp.fout = 0.3;
        for (let i = 0, n = N(44); i < n; i++) { const a = Math.random() * 6.283, s = rr(1.2, 3.2) * sc; emit(B.p.x + Math.cos(a) * B.R * 0.5, B.p.y + 0.05, B.p.z + Math.sin(a) * B.R * 0.5, Math.cos(a) * s * 0.55, rr(1.2, 3.0) * sc, Math.sin(a) * s * 0.55); }
                brush(2, COL.holyG, 0.25, 1.0, 0.1 * sc, 0.3 * sc, -0.2, 2); Bp.fin = 0.1;
        for (let i = 0, n = N(10); i < n; i++) { const a = Math.random() * 6.283; emit(B.p.x + Math.cos(a) * B.R, B.p.y + 0.04, B.p.z + Math.sin(a) * B.R, Math.cos(a) * 0.8, 0.12, Math.sin(a) * 0.8); }
        hitShields(B, B.p.x, B.p.y + top, B.p.z);
      }
      if (t > 0.05 && t < 1.0) {   // light falling like feathers
        e.f[60] += dt * 26 * Q.parts;
        while (e.f[60] >= 1) { e.f[60] -= 1; brush(3, COL.holy, 0.9, 1.0, 0.04 * sc, 0.015 * sc, -0.1, 0.5);
          emit(B.p.x + rr(-1.4, 1.4) * B.R, B.p.y + rr(0.6, 1.8) * H, B.p.z + rr(-1.2, 1.2) * B.R, rr(-0.05, 0.05), rr(-0.5, -0.25) * sc, 0); }
      }
      lit(e, B.p.x, B.p.y + H * 0.8, B.p.z + 0.5, COL.holy, t < hit ? 0.4 * t / hit : 2.0 * Math.exp(-(t - hit) * 3));
    }
  };

  // the fireball's path: from the hand to the target's chest, a shallow arc
  function fbPos(e, u, out) {
    hand(e, e.A, V3); chest(e.B, V4, 0.55);
    const d = V3.distanceTo(V4);
    out.lerpVectors(V3, V4, u); out.y += Math.sin(u * Math.PI) * d * 0.09; return out;
  }
  K.fireball = {
    start(e, op) {
      hand(e, e.A, V0); chest(e.B, V1, 0.55);
      const d = V0.distanceTo(V1), tr = Math.max(0.25, Math.min(0.7, d / 6.5)), t0 = op && op.charge != null ? op.charge : 0.14;   // (Depthcrawl AFK: opts.charge, how long it gathers before it leaves; opts.size)
      e.f[0] = t0; e.f[1] = tr; e.f[2] = op && op.size || 1; e.hit = t0 + tr; e.dur = e.hit + 1.5;
      const c = take(cores); e.ms[0] = c; if (c) { c.u.uA.value = 0; c.u.uSeed.value = Math.random() * 20; }
      flareOn(e, 1, 0, COL.fire, 0.3, 0.05);
      e.rb[0] = rbTake(1);
      ringOn(e, 2, 0, COL.fire, Math.max(1.0, e.B.H * 1.3));
      ringOn(e, 3, 4, COL.fireR, e.B.R * 2.4);
      if (Q.glow) flareOn(e, 4, 1, COL.fireW, 0.5, 0.45);
      if (Q.glow) flareOn(e, 5, 0, COL.fire, 0.8, 0.45);
    },
    step(e, dt) {
      const t = e.t, t0 = e.f[0], tr = e.f[1], hit = e.hit, B = e.B, sc = e.A.H / 0.86, bsc = B.H / 0.86;
      const rad = 0.085 * sc * e.f[2];
      const u = cl((t - t0) / tr), flying = t < hit;
      fbPos(e, flying ? u * u * (1.2 - 0.2 * u) : 1, V0);   // (speeds up a touch as it goes)
      const c = e.ms[0];
      if (c) { c.mesh.visible = flying; c.mesh.position.copy(V0); const g = t < t0 ? eo((t - Math.max(0, t0 - 0.45)) / Math.min(t0, 0.45)) : 1; c.mesh.scale.setScalar(rad * g * (1 + 0.08 * Math.sin(t * 40))); c.u.uA.value = 1; c.mesh.rotation.set(t * 3, t * 2, 0); }
      const f = e.ms[1]; if (f) { f.mesh.position.copy(V0); f.u.uA.value = flying ? 0.9 : 0; f.u.uSize.value = rad * (t < t0 ? 1 + 3 * Math.max(0, t - Math.max(0, t0 - 0.45)) / Math.min(t0, 0.45) : 4.2); }
      // the trail: the path behind the ball, back over a fixed stretch of time
      const ri = e.rb[0];
      if (ri >= 0) {
        const n = 20, back = Math.min(u, 0.45), fade = flying ? 1 : Math.max(0, 1 - (t - hit) / 0.25);
        const tu = flying ? u : 1;
        for (let j = 0; j < n; j++) { const s = j / (n - 1), uu = Math.max(0, tu - back * (1 - s)); fbPos(e, uu * uu * (1.2 - 0.2 * uu), V1);
          rbPt(ri, j, V1.x, V1.y, V1.z, rad * (0.35 + 1.5 * Math.min(1, s / 0.85)) * (flying ? 1 : 1 + (t - hit) * 3), COL.white, fade * (t < t0 ? 0 : 1)); }
        rbLen(ri, n);
      }
      if (flying && t > t0 * 0.5) {
        e.f[60] += dt * 110 * Q.parts;
        while (e.f[60] >= 1) { e.f[60] -= 1; brush(4, COL.ember, 1.1, 0.55, 0.03 * sc, 0.004, -0.6, 1.5); Bp.fin = 0.02;
          emit(V0.x + rr(-1, 1) * rad, V0.y + rr(-1, 1) * rad, V0.z + rr(-1, 1) * rad, rr(-0.5, 0.5), rr(-0.2, 0.6), rr(-0.5, 0.5)); }
        e.f[61] += dt * 28 * Q.parts;
        while (e.f[61] >= 1) { e.f[61] -= 1; brush(2, COL.smoke, 0.55, 0.8, 0.05 * sc, 0.17 * sc, -0.35, 1.2); Bp.fin = 0.15;
          emit(V0.x, V0.y, V0.z, rr(-0.15, 0.15), rr(0.05, 0.3), rr(-0.15, 0.15)); }
      }
      if (t < t0) { hand(e, e.A, V1); brush(0, COL.fire, 0.8, 0.25, 0.06 * sc, 0.01, 0, 3); Bp.pull = 0.1; if (Math.random() < Q.parts) emit(V1.x + rr(-0.12, 0.12), V1.y + rr(-0.12, 0.12), V1.z + rr(-0.12, 0.12), 0, 0, 0); }
      // the blast
      const r = e.ms[2]; if (r) { ringAt(r, B); const k = (t - hit) / 0.5; r.u.uR.value = 0.05 + 0.9 * eo(k); r.u.uW.value = 0.07; r.u.uA.value = t < hit ? 0 : env(k, 0, 0.04, 0.35, 1) * 1.2; }
      const g = e.ms[3]; if (g) { ringAt(g, B, 0.012); g.u.uR.value = 0.7; g.u.uA.value = t < hit ? 0 : env(t - hit, 0, 0.05, 0.15, 1.3) * 1.1; }
      const fs = e.ms[4]; if (fs) { chest(B, fs.mesh.position, 0.5); fs.u.uA.value = t < hit ? 0 : Math.exp(-(t - hit) * 8) * 0.8; fs.u.uSize.value = B.H * (0.35 + 0.4 * eo((t - hit) / 0.25)); }
      const fg = e.ms[5]; if (fg) { chest(B, fg.mesh.position, 0.5); fg.u.uA.value = t < hit ? 0 : env(t - hit, 0, 0.04, 0.1, 0.7) * 0.55; fg.u.uSize.value = B.H * (0.9 + 0.7 * eo((t - hit) / 0.4)); }
      if (t >= hit && once(e, 1)) {
        chest(B, V1, 0.5);
        // the fire cloud: big soft balls of flame rushing out and slowing
        brush(0, COL.fireR, 0.3, 0.45, 0.12 * bsc, 0.26 * bsc, -0.4, 4.5); Bp.fin = 0.02; Bp.fout = 0.2; Bp.pull = 0.15;
        burst(20, V1.x, V1.y, V1.z, 0.8, 2.4, 0.25);
        brush(0, COL.fire, 0.35, 0.25, 0.08 * bsc, 0.16 * bsc, 0, 5); Bp.fin = 0.01; Bp.fout = 0.15; Bp.pull = 0.2;
        burst(8, V1.x, V1.y, V1.z, 0.4, 1.4, 0.2);
        // sparks and embers thrown wide, falling
        brush(1, COL.fire, 1.3, 0.75, 0.025 * bsc, 0.006, 4.5, 0.9, 0.045); Bp.fout = 0.4;
        burst(46, V1.x, V1.y, V1.z, 2.0, 4.8, 0.45);
        brush(4, COL.ember, 1.0, 1.3, 0.03 * bsc, 0.008, 1.2, 1.4); Bp.fin = 0.02;
        burst(24, V1.x, V1.y, V1.z, 0.6, 2.0, 0.6);
        // smoke rolling up after
        brush(2, COL.smoke, 0.7, 1.6, 0.14 * bsc, 0.45 * bsc, -0.45, 1.6); Bp.fin = 0.18; Bp.fout = 0.4; Bp.spin = 1.2;
        burst(14, V1.x, V1.y, V1.z, 0.3, 0.9, 0.5);
        hand(e, e.A, V2); hitShields(B, V2.x, V2.y, V2.z);
      }
      if (flying) lit(e, V0.x, V0.y, V0.z, COL.fire, 0.8); else { chest(B, V1, 0.6); lit(e, V1.x, V1.y, V1.z + 0.5, COL.fire, 2.2 * Math.exp(-(t - hit) * 3.2)); }
    }
  };

  // frost: faceted ice shards spinning about their long axes, a cold mist and sparkle behind each; each shatters where it
  // strikes into small tumbling fragments (the same instanced crystal, squat and small), then a burst of frost
  const FROST_SIZE = [1.0, 0.78, 1.18, 0.88, 1.3, 0.72, 1.06, 0.94];
  function bez(P0, P1, P2, k, out) { const a = (1 - k) * (1 - k), b = 2 * (1 - k) * k, c = k * k; return out.set(a * P0.x + b * P2.x + c * P1.x, a * P0.y + b * P2.y + c * P1.y, a * P0.z + b * P2.z + c * P1.z); }
  K.frost = {
    start(e, op) {
      const n = Math.max(3, Math.min(8, op.count || 6)), A = e.A;
      hand(e, A, V0); chest(e.B, V1, 0.5); const d = V0.distanceTo(V1), tr = Math.max(0.22, Math.min(0.6, d / 7.5));
      e.f[0] = n; e.f[1] = tr; e.f[2] = Q.parts > 0.5 ? 4 : 2;     // the fragments each shard breaks into
      for (let i = 0; i < n; i++) {
        const si = instTake(shardUsed, N_SHARD); e.si[i] = si; if (si >= 0) shardLive++;
        const b = 100 + i * 12;
        e.f[b] = 0.06 + i * 0.05;                                  // launch
        e.f[b + 1] = rr(-0.5, 0.5); e.f[b + 2] = rr(0.3, 0.8);     // the target point: across, up (of the body)
        e.f[b + 3] = rr(-1, 1) * 0.45; e.f[b + 4] = rr(0.05, 0.4); // the curve's bend: sideways, up (x distance)
        e.f[b + 5] = rr(-1, 1) * 0.25;                             // depth spread
        e.f[b + 6] = -1;                                           // when it struck (-1: not yet)
        e.f[b + 7] = rr(6, 10) * (Math.random() < 0.5 ? -1 : 1);   // its spin (radians a second)
        e.f[b + 8] = FROST_SIZE[i];                                // its size
        e.f[b + 9] = 0.78 + 0.34 * ((i * 0.618) % 1);               // its thickness
        e.rb[i] = rbTake(0, 34);                                   // its trail
      }
      e.hit = 0.06 + tr; e.dur = 0.06 + (n - 1) * 0.05 + tr + 1.0;
      ringOn(e, 0, 3, COL.ice, Math.max(0.9, e.B.H * 1.1));
      if (Q.glow) flareOn(e, 1, 0, COL.ice, 0.4, 0.45);
      flareOn(e, 2, 0, COL.iceW, 0.18, 0.05);
    },
    step(e, dt) {
      const t = e.t, n = e.f[0], tr = e.f[1], nf = e.f[2], B = e.B, sc = e.A.H / 0.86, bsc = B.H / 0.86, FL = 0.7, ground = B.p.y + 0.012 * bsc;
      hand(e, e.A, V0);
      const hf = e.ms[2]; if (hf) { hf.mesh.position.copy(V0); hf.u.uA.value = env(t, 0, 0.06, (n - 1) * 0.05 + 0.06, (n - 1) * 0.05 + 0.25) * 0.9; hf.u.uSize.value = 0.16 * sc * (1 + 0.2 * Math.sin(t * 50)); }
      let last = 0;
      for (let i = 0; i < n; i++) {
        const b = 100 + i * 12, t0 = e.f[b], si = e.si[i], u = (t - t0) / tr, sz = e.f[b + 8], ri = e.rb[i];
        last = Math.max(last, t0 + tr);
        if (u < 0) { if (ri >= 0) rbLen(ri, 0); continue; }
        if (e.f[b + 6] < 0) {
          // target point on the body, and the curve's bend
          V1.set(B.p.x + e.f[b + 1] * B.R * 0.8, B.p.y + e.f[b + 2] * B.H, B.p.z + e.f[b + 5] * B.R);
          const d = V0.distanceTo(V1);
          V2.lerpVectors(V0, V1, 0.5); V2.x += -e.dz * e.f[b + 3] * d; V2.z += e.dx * e.f[b + 3] * d + e.f[b + 5] * d * 0.3; V2.y += e.f[b + 4] * d;
        }
        if (u < 1) {
          const k = u; bez(V0, V1, V2, k, V3);
          V4.set(2 * (1 - k) * (V2.x - V0.x) + 2 * k * (V1.x - V2.x), 2 * (1 - k) * (V2.y - V0.y) + 2 * k * (V1.y - V2.y), 2 * (1 - k) * (V2.z - V0.z) + 2 * k * (V1.z - V2.z));
          shardSet(si, V3.x, V3.y, V3.z, V4.x, V4.y, V4.z, sc * 1.12 * sz * Math.min(1, u * 6 + 0.3), 1, e.f[b + 7] * (t - t0) + i * 1.3, e.f[b + 9]);
          // a pale streak of cold air behind it
          if (ri >= 0) { const m = 8, back = Math.min(u, 0.28);
            for (let j = 0; j < m; j++) { const s = j / (m - 1); bez(V0, V1, V2, u - back * (1 - s), V5);
              rbPt(ri, j, V5.x, V5.y, V5.z, 0.026 * sc * sz * (0.2 + 0.8 * s), COL.ice, 0.42 * s * s); }
            rbLen(ri, m); }
          // cold mist curling off it, and sparkle
          if (Math.random() < 0.55 * Q.parts) { brush(2, COL.mist, 0.17, 0.5, 0.03 * sc, 0.09 * sc, -0.12, 2.2); Bp.fin = 0.12; Bp.fout = 0.35; Bp.spin = 1;
            emit(V3.x, V3.y, V3.z, rr(-0.12, 0.12), rr(-0.08, 0.08), rr(-0.12, 0.12)); }
          if (Math.random() < 0.7 * Q.parts) { brush(0, COL.iceB, 0.14, 0.26, 0.03 * sc, 0.05 * sc, 0, 2); Bp.fin = 0.05; emit(V3.x, V3.y, V3.z, rr(-0.1, 0.1), rr(-0.05, 0.1), rr(-0.1, 0.1)); }
          if (Math.random() < 0.45 * Q.parts) { brush(3, COL.iceW, 0.9, 0.55, 0.026 * sc, 0.006, 0.35, 1.6); Bp.fin = 0.05;
            emit(V3.x + rr(-0.03, 0.03), V3.y + rr(-0.03, 0.03), V3.z + rr(-0.03, 0.03), -V4.x * 0.15 + rr(-0.2, 0.2), -V4.y * 0.15 + rr(-0.1, 0.2), -V4.z * 0.15 + rr(-0.2, 0.2)); }
        } else if (e.f[b + 6] < 0) {
          // it strikes: the shard breaks into fragments thrown back and out, tumbling and falling
          e.f[b + 6] = t; e.f[b + 10] = V1.x; e.f[b + 11] = V1.y;
          if (si >= 0) { shardGive(si); e.si[i] = -1; }
          if (ri >= 0) { rbGive(ri); e.rb[i] = -1; }
          V4.subVectors(V1, V2).normalize();      // its heading as it struck
          for (let k = 0; k < nf; k++) {
            const fi = instTake(shardUsed, N_SHARD), c = 8 + i * 4 + k, fb = 200 + (i * 4 + k) * 4; e.si[c] = fi; if (fi >= 0) shardLive++;
            let rx = rr(-1, 1), ry = rr(-1, 1), rz = rr(-1, 1); const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
            const sp = rr(0.8, 1.9) * bsc;
            e.f[fb] = (-V4.x * 0.55 + rx) * sp; e.f[fb + 1] = (Math.abs(ry) * 0.6 + 0.55) * sp; e.f[fb + 2] = (-V4.z * 0.55 + rz) * sp; e.f[fb + 3] = Math.random();
          }
          e.f[b + 4] = V1.z;   // (the bend is no longer needed: the strike point's z lives there now)
          brush(6, COL.iceW, 1.1, 0.45, 0.026 * bsc, 0.008, 3.5, 1.2, 0.03); burst(6, V1.x, V1.y, V1.z, 0.8, 2.2, 0.35);
          brush(5, COL.iceW, 0.6, 0.16, 0.14 * bsc, 0.2 * bsc); Bp.pull = 0.35; emit(V1.x, V1.y, V1.z, 0, 0, 0);
          brush(2, COL.mist, 0.3, 0.7, 0.06 * bsc, 0.2 * bsc, -0.1, 3); Bp.fin = 0.05; burst(3, V1.x, V1.y, V1.z, 0.2, 0.5, 0.2);
          hitShields(B, V0.x, V0.y, V0.z);
        }
        // the fragments
        if (e.f[b + 6] >= 0) {
          const age = t - e.f[b + 6], x0 = e.f[b + 10], y0 = e.f[b + 11], z0 = e.f[b + 4];
          for (let k = 0; k < nf; k++) {
            const c = 8 + i * 4 + k, fi = e.si[c]; if (fi < 0) continue;
            if (age >= FL) { shardGive(fi); e.si[c] = -1; continue; }
            const fb = 200 + (i * 4 + k) * 4, sd = e.f[fb + 3], dr = Math.exp(-age * 0.8);
            const y = Math.max(ground, y0 + e.f[fb + 1] * age * dr - 4.2 * age * age);
            shardChip(fi, x0 + e.f[fb] * age * dr, y, z0 + e.f[fb + 2] * age * dr, sd, age * (9 + 8 * sd) * (y > ground ? 1 : 0.2),
              bsc * (0.45 + 0.4 * sd) * (k ? 0.85 : 1.15), 1 - cl((age - FL * 0.55) / (FL * 0.45)));
          }
        }
      }
      // the frost burst when the last has struck
      const tb = last;
      const r = e.ms[0]; if (r) { ringAt(r, B); const k = (t - tb + 0.05) / 0.6; r.u.uR.value = 0.08 + 0.8 * eo(k); r.u.uW.value = 0.06; r.u.uA.value = k < 0 ? 0 : env(k, 0, 0.08, 0.5, 1.5) * 1.1; }
      const f = e.ms[1]; if (f) { chest(B, f.mesh.position, 0.45); const k = t - tb + 0.05; f.u.uA.value = k < 0 ? 0 : Math.exp(-k * 5) * 0.5; f.u.uSize.value = B.H * (0.55 + 0.3 * eo(k / 0.3)); }
      if (t >= tb - 0.05 && once(e, 1)) {
        chest(B, V1, 0.45);
        brush(2, COL.mist, 0.3, 1.1, 0.1 * bsc, 0.36 * bsc, -0.1, 2.5); Bp.fin = 0.05; Bp.fout = 0.35;
        for (let i = 0, m = N(16); i < m; i++) { const a = Math.random() * 6.283, s = rr(0.6, 1.4); emit(B.p.x + Math.cos(a) * 0.1, B.p.y + rr(0.05, 0.5) * B.H, B.p.z + Math.sin(a) * 0.1, Math.cos(a) * s, rr(0, 0.2), Math.sin(a) * s); }
        brush(6, COL.ice, 1.2, 0.8, 0.035 * bsc, 0.01, 4, 1, 0.03); burst(22, V1.x, V1.y, V1.z, 1.2, 3.2, 0.5);
        brush(3, COL.iceW, 0.9, 1.0, 0.04 * bsc, 0.01, -0.05, 1.5); burst(16, V1.x, V1.y, V1.z, 0.3, 1.0, 0.2);
      }
      chest(B, V1, 0.5); lit(e, V1.x, V1.y, V1.z + 0.3, COL.ice, t < e.hit ? 0.4 : 2.6 * Math.exp(-(t - e.hit) * 2.5));
    }
  };

  // lightning: a bolt is midpoint-displaced over 17 points; it is re-drawn every few hundredths of a second (flicker)
  const LP = 17;
  function boltJitter(e, seg) {
    const b = 40 + seg * 40; e.f[b] = 0; e.f[b + 1] = 0; e.f[b + (LP - 1) * 2] = 0; e.f[b + (LP - 1) * 2 + 1] = 0;
    let step = LP - 1, amp = 0.32;
    while (step > 1) { const h = step >> 1;
      for (let i = h; i < LP; i += step) { const a = i - h, c = i + h; e.f[b + i * 2] = (e.f[b + a * 2] + e.f[b + c * 2]) / 2 + rr(-amp, amp); e.f[b + i * 2 + 1] = (e.f[b + a * 2 + 1] + e.f[b + c * 2 + 1]) / 2 + rr(-amp, amp); }
      step = h; amp *= 0.55; }
    e.f[b + 34] = 3 + Math.floor(Math.random() * 10);     // where a branch forks off
    e.f[b + 35] = rr(-1, 1); e.f[b + 36] = rr(0.2, 1);    // its heading (across, up)
    e.f[b + 37] = rr(0.25, 0.45);                         // its length (of the bolt's)
  }
  // a segment's end points: seg 0 from the caster's hand, then from each target struck to the next
  function boltEnds(e, seg, P, Qv) {
    if (seg === 0) hand(e, e.A, P); else chest(seg === 1 ? e.B : e.C[seg - 2], P, 0.55);
    chest(seg === 0 ? e.B : e.C[seg - 1], Qv, 0.55);
  }
  function boltDraw(e, seg, a, w) {
    const ri = e.rb[seg * 2], rj = e.rb[seg * 2 + 1], b = 40 + seg * 40;
    boltEnds(e, seg, V0, V1);
    const d = V0.distanceTo(V1) || 1;
    V2.subVectors(V1, V0).divideScalar(d);                  // along
    V3.set(-V2.z, 0, V2.x); if (V3.lengthSq() < 1e-6) V3.set(1, 0, 0); V3.normalize();   // across, level
    V4.crossVectors(V2, V3).normalize();                    // across, up-ish
    for (let i = 0; i < LP; i++) {
      const s = i / (LP - 1), env1 = Math.sin(s * Math.PI) * 0.75 + 0.25 * (s > 0 && s < 1 ? 1 : 0), ox = e.f[b + i * 2] * d * 0.33 * env1, oy = e.f[b + i * 2 + 1] * d * 0.33 * env1;
      const x = V0.x + V2.x * d * s + V3.x * ox + V4.x * oy, y = V0.y + V2.y * d * s + V3.y * ox + V4.y * oy, z = V0.z + V2.z * d * s + V3.z * ox + V4.z * oy;
      rbPt(ri, i, x, y, z, w * (0.75 + 0.25 * Math.sin(s * Math.PI)), COL.bolt, a);
      if (i === (e.f[b + 34] | 0)) V5.set(x, y, z);
    }
    rbLen(ri, LP);
    if (rj >= 0) {
      const L = d * e.f[b + 37], hx = V2.x * 0.6 + V3.x * e.f[b + 35] + V4.x * e.f[b + 36], hy = V2.y * 0.6 + V3.y * e.f[b + 35] + V4.y * e.f[b + 36], hz = V2.z * 0.6 + V3.z * e.f[b + 35] + V4.z * e.f[b + 36];
      const hl = Math.hypot(hx, hy, hz) || 1;
      for (let i = 0; i < 8; i++) { const s = i / 7, jx = i ? rr(-1, 1) * L * 0.12 : 0, jy = i ? rr(-1, 1) * L * 0.12 : 0;
        rbPt(rj, i, V5.x + hx / hl * L * s + V3.x * jx, V5.y + hy / hl * L * s + jy, V5.z + hz / hl * L * s + V3.z * jx, w * 0.55 * (1 - s * 0.8), COL.boltV, a * (1 - s * 0.6)); }
      rbLen(rj, 8);
    }
    return V1;
  }
  K.lightning = {
    start(e, op) {
      const ch = op.chain || []; e.nC = 0;
      for (let i = 0; i < ch.length && e.nC < 4; i++) { setSpot(e.C[e.nC], ch[i], op.toHeight); if (e.C[e.nC].ok) e.nC++; }
      const segs = 1 + e.nC;
      for (let s = 0; s < segs; s++) { e.rb[s * 2] = rbTake(0, 26); e.rb[s * 2 + 1] = Q.glow || Q.parts > 0.5 ? rbTake(0, 40) : -1; boltJitter(e, s); e.f[248 + s] = 0; }
      e.f[0] = segs; e.hit = 0.06; e.dur = 0.06 + e.nC * 0.13 + 0.62;
      if (Q.glow) flareOn(e, 0, 1, COL.boltW, 0.6, 0.45);
      ringOn(e, 1, 1, COL.bolt, Math.max(0.6, e.B.R * 2.2));
      flareOn(e, 2, 0, COL.bolt, 0.25, 0.1);
    },
    step(e, dt) {
      const t = e.t, segs = e.f[0], B = e.B;
      for (let s = 0; s < segs; s++) {
        const t0 = s * 0.13, k = t - t0;
        const ri = e.rb[s * 2], rj = e.rb[s * 2 + 1];
        if (k < 0) { rbLen(ri, 0); rbLen(rj, 0); continue; }
        e.f[240 + s] += dt; if (e.f[240 + s] > 0.045) { e.f[240 + s] = 0; boltJitter(e, s); }
        // the strike: a fast growing leader, then the full bolt flickering, then gone
        const on = k < 0.4 ? (Math.random() < 0.82 ? 1 : 0.35) : Math.max(0, 1 - (k - 0.4) / 0.18);
        const tgt = boltDraw(e, s, on * Math.min(1, k / 0.04), 0.055 * (e.A.H / 0.86) * (k < 0.1 ? 1.3 : 1));
        if (k < 0.06) { const grow = Math.max(2, Math.round(LP * k / 0.06)); rbLen(ri, grow); rbLen(rj, 0); }
        if (k >= 0.06 && !e.f[248 + s]) {
          e.f[248 + s] = 1; const ts = s === 0 ? B : e.C[s - 1], bsc = ts.H / 0.86;
          brush(1, COL.bolt, 1.4, 0.45, 0.022 * bsc, 0.005, 3, 1.5, 0.05); burst(22, tgt.x, tgt.y, tgt.z, 1.5, 4.0, 0.3);
          brush(5, COL.boltW, 0.8, 0.16, 0.26 * bsc, 0.34 * bsc); Bp.pull = 0.4; emit(tgt.x, tgt.y, tgt.z, 0, 0, 0);
          brush(0, COL.boltV, 0.7, 0.35, 0.3 * bsc, 0.5 * bsc); Bp.pull = 0.35; Bp.fin = 0.02; emit(tgt.x, tgt.y, tgt.z, 0, 0, 0);
          if (s === 0) hand(e, e.A, V2); else chest(s === 1 ? B : e.C[s - 2], V2);
          hitShields(ts, V2.x, V2.y, V2.z);
        }
      }
      const f = e.ms[0]; if (f) { chest(B, f.mesh.position, 0.55); const k = t - 0.06; f.u.uA.value = k < 0 ? 0 : Math.exp(-k * 7) * (0.45 + 0.2 * Math.random()); f.u.uSize.value = B.H * 0.6; }
      const r = e.ms[1]; if (r) { ringAt(r, B); const k = (t - 0.06) / 0.4; r.u.uR.value = 0.15 + 0.8 * eo(k); r.u.uW.value = 0.08; r.u.uA.value = k < 0 ? 0 : env(k, 0, 0.05, 0.3, 1) * 0.9; }
      const h = e.ms[2]; if (h) { hand(e, e.A, h.mesh.position); h.u.uA.value = env(t, 0, 0.03, 0.3, 0.5) * (0.6 + 0.4 * Math.random()); h.u.uSize.value = 0.2 * e.A.H / 0.86; }
      chest(B, V1, 0.7); lit(e, V1.x, V1.y, V1.z + 0.3, COL.bolt, t < 0.45 ? (Math.random() < 0.7 ? 4.5 : 1.2) : 0);
    }
  };

  K.volley = {
    start(e, op) {
      const n = Math.max(1, Math.min(8, op.count || (5 + Math.floor(Math.random() * 3))));
      e.f[0] = n;
      hand(e, e.A, V0); chest(e.B, V1, 0.5); const d = V0.distanceTo(V1);
      const miss = n >= 6 ? 2 : n >= 4 ? 1 : 0;
      let first = 9;
      for (let i = 0; i < n; i++) {
        const b = 100 + i * 10;
        e.f[b] = i * 0.055 + rr(0, 0.02);                         // loosed
        e.f[b + 1] = Math.max(0.45, d / 5.2) + rr(-0.04, 0.06);   // flight time
        const isMiss = i >= n - miss; e.f[b + 2] = isMiss ? 1 : 0;
        if (isMiss) { e.f[b + 3] = rr(0.2, 0.7) * (Math.random() < 0.5 ? -1 : 1); e.f[b + 4] = 0; e.f[b + 5] = rr(-0.6, 0.6); }
        else { e.f[b + 3] = rr(-0.5, 0.5); e.f[b + 4] = rr(0.35, 0.85); e.f[b + 5] = rr(-0.4, 0.4); }
        e.f[b + 6] = rr(0.1, 0.17);                               // arc height (x distance)
        e.f[b + 7] = 0;                                           // arrived
        const ai = instTake(arrowUsed, N_ARROW); e.si[i] = ai; if (ai >= 0) arrowLive++;
        e.rb[i] = rbTake(0, 50);
        if (!isMiss) first = Math.min(first, e.f[b] + e.f[b + 1]);
      }
      e.hit = first < 9 ? first : 0.6; e.dur = (n - 1) * 0.075 + Math.max(0.45, d / 5.2) + 0.06 + 1.0;
    },
    step(e, dt) {
      const t = e.t, n = e.f[0], B = e.B, sc = e.A.H / 0.86, bsc = B.H / 0.86, AS = 1.35 * sc;
      hand(e, e.A, V0);
      for (let i = 0; i < n; i++) {
        const b = 100 + i * 10, t0 = e.f[b], T = e.f[b + 1], ai = e.si[i], ri = e.rb[i], u = (t - t0) / T;
        V1.set(B.p.x + e.f[b + 3] * B.R * (e.f[b + 2] ? 2.2 : 0.8), B.p.y + e.f[b + 4] * B.H, B.p.z + e.f[b + 5] * B.R * (e.f[b + 2] ? 1.6 : 0.8));
        const d = V0.distanceTo(V1), hA = e.f[b + 6] * d;
        if (u < 0) { if (ai >= 0) arrowHide(ai); continue; }
        if (u < 1) {
          V2.lerpVectors(V0, V1, u); V2.y += 4 * hA * u * (1 - u);
          V3.subVectors(V1, V0); V3.y += 4 * hA * (1 - 2 * u);
          arrowSet(ai, V2.x, V2.y, V2.z, V3.x, V3.y, V3.z, AS);
          // a faint streak of disturbed air behind it, thickest at the fletching, and the glint of its head catching the light
          if (ri >= 0) { const m = 8; for (let j = 0; j < m; j++) { const s = j / (m - 1), uu = Math.max(0, u - 0.24 * (1 - s)); V4.lerpVectors(V0, V1, uu); V4.y += 4 * hA * uu * (1 - uu);
            rbPt(ri, j, V4.x, V4.y, V4.z, 0.028 * sc * Math.pow(s, 0.8), COL.air, 0.6 * s * s * Math.min(1, u * 5)); } rbLen(ri, m); }
          { const L = Math.hypot(V3.x, V3.y, V3.z) || 1, g = Math.pow(0.5 + 0.5 * Math.sin(t * 23 + i * 2.1), 6), tz = -arrowTip * AS / L;
            brush(1, COL.steel, 0.55 + 0.75 * g, 0.05, (0.024 + 0.034 * g) * sc, 0.016 * sc); Bp.fin = 0; Bp.fout = 0.5; Bp.jl = 0; Bp.js = 0;
            emit(V2.x + V3.x * tz, V2.y + V3.y * tz, V2.z + V3.z * tz, 0, 0, 0); }
        } else {
          if (!e.f[b + 7]) {
            e.f[b + 7] = 1;
            V3.subVectors(V1, V0); V3.y += 4 * hA * -1; e.f[b + 8] = 0;
            if (e.f[b + 2]) { // in the ground: it stays a moment, a puff of dust
              brush(2, COL.dust, 0.45, 0.7, 0.05 * bsc, 0.16 * bsc, -0.1, 3); burst(5, V1.x, B.p.y + 0.03, V1.z, 0.2, 0.6, 0.5, 0.6);
            } else {
              brush(1, COL.steel, 1.1, 0.3, 0.018 * bsc, 0.004, 3, 2, 0.04); burst(7, V1.x, V1.y, V1.z, 0.8, 2.0, 0.3);
              brush(2, COL.dust, 0.3, 0.5, 0.04 * bsc, 0.1 * bsc, 0, 3); burst(3, V1.x, V1.y, V1.z, 0.1, 0.3, 0);
              if (ai >= 0) { arrowGive(ai); e.si[i] = -1; }
              hitShields(B, V0.x, V0.y, V0.z);
            }
            if (ri >= 0) { rbGive(ri); e.rb[i] = -1; }
          }
          if (e.f[b + 2] && ai >= 0) {  // stuck in the ground, sinking a little, then gone
            const k = t - t0 - T, sh = k > 0.6 ? Math.max(0, 1 - (k - 0.6) / 0.15) : 1;
            V3.subVectors(V1, V0); V3.y += -4 * hA; V3.normalize();
            if (sh <= 0) { arrowGive(ai); e.si[i] = -1; }
            else arrowSet(ai, V1.x - V3.x * 0.04 * AS, B.p.y + 0.06 * AS - V3.y * 0.0, V1.z - V3.z * 0.04 * AS, V3.x, V3.y, V3.z, AS * sh);
          }
        }
      }
    }
  };

  K.shield = {
    start(e, op) {
      const B = e.B, rad = Math.max(B.R * 1.3, B.H * 0.58);
      e.f[1] = rad; e.dur = Math.max(1, op.duration || 4); e.hit = 0.2;
      const d = take(domes); e.ms[0] = d;
      if (d) { d.u.uCol.value.set(COL.shield[0], COL.shield[1], COL.shield[2]); d.u.uCol2.value.set(COL.shieldW[0], COL.shieldW[1], COL.shieldW[2]); d.u.uSeed.value = Math.random() * 10;
        for (const h of d.u.uHits.value) h.w = -1; }
      ringOn(e, 1, 1, COL.shield, rad * 1.25);
      if (Q.glow) flareOn(e, 2, 0, COL.shieldW, B.H * 0.7, 0.4);
      for (let k = 0; k < 4; k++) e.f[24 + k * 4] = -9;
      e.f[20] = 0;
    },
    step(e, dt) {
      const B = e.B, t = e.t, rad = e.f[1], dur = e.dur, broke = e.f[2] > 0;
      const d = e.ms[0];
      if (d) {
        d.mesh.position.set(B.p.x, B.p.y + rad * 0.35, B.p.z); d.mesh.scale.setScalar(rad * (1 + 0.012 * Math.sin(t * 3)));
        d.u.uGrow.value = eo(t / 0.35) * 1.05; d.u.uA.value = broke ? Math.max(0, 1 - (t - e.f[2]) / 0.15) : 1;
        d.u.uFade.value = broke ? 1 : 1 - cl((t - (dur - 0.5)) / 0.5);
        for (let k = 0; k < 4; k++) { const h = d.u.uHits.value[k], ht = e.f[24 + k * 4]; h.set(e.f[21 + k * 4], e.f[22 + k * 4], e.f[23 + k * 4], ht < -1 ? -1 : t - ht); }
      }
      const r = e.ms[1]; if (r) { ringAt(r, B); r.u.uR.value = 0.4 + 0.5 * eo(t / 0.4); r.u.uW.value = 0.05; r.u.uA.value = env(t, 0, 0.05, 0.3, 0.9) * 1.0; }
      const f = e.ms[2]; if (f) { chest(B, f.mesh.position, 0.5); f.u.uA.value = env(t, 0, 0.08, 0.15, 0.5) * 0.35; }
      if (t > 0.05 && t < dur - 0.4 && !broke) {   // a few motes drifting inside it
        e.f[60] += dt * 6 * Q.parts;
        while (e.f[60] >= 1) { e.f[60] -= 1; const a = Math.random() * 6.283, el = rr(0.1, 1.2);
          brush(3, COL.shieldW, 0.6, 0.9, 0.03, 0.01, -0.1, 0.5);
          emit(B.p.x + Math.cos(a) * Math.cos(el) * rad * 0.95, B.p.y + rad * 0.35 + Math.sin(el) * rad * 0.95, B.p.z + Math.sin(a) * Math.cos(el) * rad * 0.95, 0, 0.05, 0); }
      }
      if (broke && once(e, 2)) {
        brush(6, COL.shieldW, 1.2, 0.7, 0.04, 0.01, 3, 1, 0.03);
        for (let i = 0, n = N(40); i < n; i++) { const a = Math.random() * 6.283, el = rr(0, 1.4), s = rr(0.8, 2.2);
          const x = Math.cos(a) * Math.cos(el), y = Math.sin(el), z = Math.sin(a) * Math.cos(el);
          emit(B.p.x + x * rad, B.p.y + rad * 0.35 + y * rad, B.p.z + z * rad, x * s, y * s, z * s); }
        brush(5, COL.shieldW, 1.0, 0.2, B.H * 0.6, B.H * 0.8); Bp.pull = 0.5; chest(B, V0); emit(V0.x, V0.y, V0.z, 0, 0, 0);
      }
    },
    stop(e) { if (e.f[2] > 0) return; e.f[2] = e.t; e.dur = e.t + 0.8; }
  };

  K.warcry = {
    start(e) {
      const A = e.A, Rm = Math.max(1.7, A.H * 2.3);
      ringOn(e, 0, 0, COL.cry, Rm);
      ringOn(e, 1, 0, COL.air, Rm * 0.8);
      ringOn(e, 2, 4, COL.rageO, A.R * 2.6);
      if (Q.glow) flareOn(e, 3, 1, COL.cry, A.H * 0.7, 0.45);
      e.dur = 1.3; e.hit = 0.15;
    },
    step(e, dt) {
      const A = e.A, t = e.t, sc = A.H / 0.86;
      const r = e.ms[0]; if (r) { ringAt(r, A); const k = (t - 0.08) / 0.75; r.u.uR.value = 0.03 + 0.95 * eo(k); r.u.uW.value = 0.035; r.u.uA.value = k < 0 ? 0 : env(k, 0, 0.04, 0.3, 1) * 0.9; }
      const r2 = e.ms[1]; if (r2) { ringAt(r2, A, 0.016); const k = (t - 0.2) / 0.8; r2.u.uR.value = 0.03 + 0.95 * eo(k); r2.u.uW.value = 0.025; r2.u.uA.value = k < 0 ? 0 : env(k, 0, 0.04, 0.3, 1) * 0.5; }
      const g = e.ms[2]; if (g) { ringAt(g, A, 0.012); g.u.uR.value = 0.7; g.u.uA.value = env(t, 0.02, 0.1, 0.2, 0.9) * 0.6; }
      const f = e.ms[3]; if (f) { f.mesh.position.set(A.p.x + e.dx * A.R * 0.5, A.p.y + A.H * 0.85, A.p.z + e.dz * A.R * 0.5 + 0.1); f.u.uA.value = env(t, 0.02, 0.08, 0.12, 0.45) * 0.5; f.u.uSize.value = A.H * (0.35 + 0.25 * eo(t / 0.3)); }
      if (t >= 0.08 && once(e, 1)) {
        brush(2, COL.dust, 0.55, 1.0, 0.07 * sc, 0.26 * sc, -0.1, 2.6); Bp.fin = 0.05; Bp.fout = 0.4; Bp.spin = 0.8;
        for (let i = 0, n = N(30); i < n; i++) { const a = Math.random() * 6.283, s = rr(1.6, 3.0) * sc; emit(A.p.x + Math.cos(a) * A.R * 0.8, A.p.y + 0.1 * sc, A.p.z + Math.sin(a) * A.R * 0.8, Math.cos(a) * s, rr(0.1, 0.4), Math.sin(a) * s); }
        brush(1, COL.air, 0.5, 0.38, 0.012 * sc, 0.004, 0, 2.2, 0.07);
        for (let i = 0, n = N(22); i < n; i++) { const a = Math.random() * 6.283, s = rr(3, 5) * sc; emit(A.p.x + Math.cos(a) * 0.15, A.p.y + rr(0.25, 0.85) * A.H, A.p.z + Math.sin(a) * 0.15, Math.cos(a) * s, rr(-0.2, 0.3), Math.sin(a) * s); }
        brush(1, COL.rageO, 1.2, 0.5, 0.02 * sc, 0.005, 2, 1.5, 0.04); burst(14, A.p.x, A.p.y + 0.05, A.p.z, 1, 2.4, 0.6, 0.7);
      }
      lit(e, A.p.x, A.p.y + A.H, A.p.z + 0.5, COL.cry, 1.2 * env(t, 0.05, 0.1, 0.15, 0.6));
    }
  };

  // an after-image's half-width, feet to crown: legs, hips, a broad back, shoulders, the neck, the head
  const GHOST = [0.5, 0.6, 0.62, 0.66, 0.74, 0.85, 0.92, 0.98, 1.0, 1.0, 0.8, 0.42, 0.55, 0.6, 0.5, 0.2];
  K.backstab = {
    start(e) {
      e.rb[0] = rbTake(4); e.rb[1] = rbTake(3); e.rb[2] = Q.glow ? rbTake(3) : -1;
      // after-images of the rogue left along the dash: shadow silhouettes, dark with violet edges (three; two on Low)
      e.f[1] = Q.glow ? 3 : 2; for (let k = 0; k < e.f[1]; k++) e.rb[3 + k] = rbTake(4);
      e.dur = 0.85; e.hit = 0.3;
      e.f[0] = rr(0.35, 0.6);       // the slash's tilt
    },
    step(e, dt) {
      const A = e.A, B = e.B, t = e.t, sc = A.H / 0.86, bsc = B.H / 0.86;
      // the streak: from the rogue round to the far side of the target (behind it, as the camera sees it)
      chest(A, V0, 0.5); V1.set(B.p.x + e.dx * B.R * 0.9, B.p.y + B.H * 0.5, B.p.z - B.R * 0.9 + e.dz * B.R * 0.5);
      const ri = e.rb[0], head = eo(t / 0.22);
      if (ri >= 0) {
        const tail = cl((t - 0.12) / 0.2), n = 18;
        for (let j = 0; j < n; j++) { const s = tail + (head - tail) * j / (n - 1);
          V2.lerpVectors(V0, V1, s); V2.y += Math.sin(s * Math.PI) * 0.12; V2.z -= Math.sin(s * Math.PI) * 0.35;
          rbPt(ri, j, V2.x, V2.y, V2.z, 0.16 * sc * (0.2 + 0.8 * j / (n - 1)), COL.shadow, (1 - tail) * 1.0); }
        rbLen(ri, n);
        if (t < 0.24) { e.f[60] += dt * 140 * Q.parts;
          while (e.f[60] >= 1) { e.f[60] -= 1; const s = head * Math.random(); V2.lerpVectors(V0, V1, s); V2.y += Math.sin(s * Math.PI) * 0.12; V2.z -= Math.sin(s * Math.PI) * 0.35;
            if (Math.random() < 0.7) { brush(2, COL.shadowD, 0.8, 0.45, 0.05 * sc, 0.13 * sc, -0.2, 2); Bp.fin = 0.05; emit(V2.x, V2.y, V2.z, rr(-0.2, 0.2), rr(0, 0.2), rr(-0.2, 0.2)); }
            else { brush(1, COL.shadow, 1.1, 0.3, 0.018 * sc, 0.004, -0.3, 2.5, 0.05); emit(V2.x, V2.y + rr(-0.08, 0.08), V2.z, rr(-0.4, 0.4), rr(-0.1, 0.4), rr(-0.4, 0.4)); } } }
      }
      // the after-images: each appears as the dash passes it and fades, rising a little, the last strongest
      for (let k = 0; k < e.f[1]; k++) {
        const rg = e.rb[3 + k]; if (rg < 0) continue;
        const s0 = (k + 1) / (e.f[1] + 1), born = 0.22 * s0, age = t - born;
        if (head < s0 || age < 0) { rbLen(rg, 0); continue; }
        const a = (0.1 + 0.08 * s0) * Math.max(0, 1 - age / 0.26);
        if (a <= 0) { rbLen(rg, 0); continue; }
        V2.lerpVectors(A.p, B.p, s0 * 0.85); V2.z -= Math.sin(s0 * Math.PI) * 0.35;
        const m = GHOST.length, Hh = A.H * 1.02, lean = 0.22 * A.H, hw = Math.min(A.R * 0.62, A.H * 0.2);
        for (let j = 0; j < m; j++) { const s = j / (m - 1), ls = lean * s * s;
          rbPt(rg, j, V2.x + e.dx * ls - e.dx * age * 0.3, V2.y + Hh * s * (1 - 0.08 * s) + age * 0.08, V2.z + e.dz * ls, hw * GHOST[j] * (1 + age * 0.5), COL.shadow, a); }
        rbLen(rg, m);
      }
      // the slash: a crescent drawn across the target, a second crossing it
      for (let k = 0; k < 2; k++) {
        const rj = e.rb[1 + k]; if (rj < 0) continue;
        const ts = e.hit - 0.04 + k * 0.07, kk = (t - ts) / 0.09;
        if (kk < 0) { rbLen(rj, 0); continue; }
        const fade = 1 - cl((t - ts - 0.1) / 0.3), n = 18, R0 = B.R * 1.25 + 0.08 * bsc, tilt = k ? -e.f[0] - 0.3 : e.f[0];
        const a0 = 2.5, a1 = -0.75, aEnd = a0 + (a1 - a0) * eo(kk);
        const cx = B.p.x, cy = B.p.y + B.H * 0.52, cz = B.p.z + B.R * 0.6;
        for (let j = 0; j < n; j++) { const s = j / (n - 1), a = a0 + (aEnd - a0) * s, rx = Math.cos(a) * R0, ry = Math.sin(a) * R0 * 0.8;
          const x = cx + rx * Math.cos(tilt) - ry * Math.sin(tilt), y = cy + rx * Math.sin(tilt) + ry * Math.cos(tilt);
          rbPt(rj, j, x, y, cz + Math.sin(a) * 0.05, 0.075 * bsc * Math.sin(s * Math.PI * 0.9 + 0.15), k ? COL.blood : COL.steel, fade * 1.2); }
        rbLen(rj, n);
      }
      if (t >= e.hit && once(e, 1)) {
        chest(B, V2, 0.52); V2.z += B.R * 0.5;
        brush(1, COL.blood, 1.3, 0.5, 0.025 * bsc, 0.005, 3.5, 1.2, 0.05); burst(18, V2.x, V2.y, V2.z, 1.0, 3.0, 0.3);
        brush(5, COL.steel, 0.7, 0.14, 0.22 * bsc, 0.3 * bsc); Bp.pull = 0.4; emit(V2.x, V2.y, V2.z, 0, 0, 0);
        hitShields(B, V1.x, V1.y, V1.z);
      }
    }
  };

  // the curse on its way from the wand (e.f[3] seconds of gathering, then 0.14 of flight; e.f[4]: drawn back)
  function thread(e, dt) {
    const t = e.t - e.f[3], sc = e.A.H / 0.86, pull = e.f[4] > 0, fly = 0.14, end = pull ? 0.62 : 0.34; hand(e, e.A, V3); chest(e.B, V4, 0.55);
    const f = e.ms[2]; if (f) { const g = t < 0 ? eo(1 + t / Math.min(0.5, e.f[3])) : 1 - cl(t / 0.3); f.mesh.position.copy(V3); f.u.uA.value = 0.95 * g; f.u.uSize.value = (0.04 + 0.1 * g + (t > 0 ? 0.07 * Math.exp(-t * 14) : 0)) * sc; }
    if (t < 0 && e.t > e.f[3] - 0.5) {   // motes drawn in to the tip
      e.f[62] += dt * 60 * Q.parts; while (e.f[62] >= 1) { e.f[62] -= 1; const a = Math.random() * 6.283, b = rr(-1, 1), c = Math.sqrt(1 - b * b), d = rr(0.09, 0.2) * sc; brush(3, COL.curseM, 1, 0.24, 0.03 * sc, 0.008 * sc, 0, 0.2); Bp.fin = 0.2; emit(V3.x + Math.cos(a) * c * d, V3.y + b * d, V3.z + Math.sin(a) * c * d, -Math.cos(a) * c * d * 4, -b * d * 4, -Math.sin(a) * c * d * 4); }
    }
    const h = cl(t / fly), tail = pull ? cl((t - 0.42) / 0.2) : cl((t - 0.1) / 0.22), a = t < 0 || t > end ? 0 : 1, m = 24;
    for (let i = 0; i < 2; i++) { const ri = e.rb[4 + i]; if (ri < 0) continue;
      for (let j = 0; j < m; j++) { const k = j / (m - 1), s = pull ? h * k * (1 - tail) : tail + (h - tail) * k, w = Math.sin(Math.PI * s) * 0.07 * sc, q = s * 11 - e.t * 16 + i * 3.1416;
        rbPt(ri, j, V3.x + (V4.x - V3.x) * s, V3.y + (V4.y - V3.y) * s + Math.cos(q) * w, V3.z + (V4.z - V3.z) * s + Math.sin(q) * w, (0.012 + 0.03 * Math.sin(Math.PI * Math.min(1, k + 0.15))) * sc, i ? COL.curse : COL.curseM, a * (pull ? 1 - tail * 0.7 : 1 - tail)); }
      rbLen(ri, a ? m : 0); }
    if (pull && t > fly && t < 0.55) { e.f[63] += dt * 70 * Q.parts; while (e.f[63] >= 1) { e.f[63] -= 1; brush(3, COL.curseM, 1.1, 0.36, 0.045 * sc, 0.012 * sc, 0, 0.3); Bp.fin = 0.1; const l = 1 / 0.34; emit(V4.x + rr(-0.1, 0.1), V4.y + rr(-0.14, 0.14), V4.z + rr(-0.06, 0.06), (V3.x - V4.x) * l, (V3.y - V4.y) * l, (V3.z - V4.z) * l); } }
  }
  K.curse = {
    start(e, op) {
      const B = e.B, n = Q.glow ? 4 : 3;
      e.f[0] = n;
      for (let i = 0; i < n; i++) { e.rb[i] = rbTake(2); e.f[100 + i] = i / n * 6.283 + rr(-0.3, 0.3); e.f[110 + i] = rr(1.0, 1.5) * (i % 2 ? -1 : 1); e.f[120 + i] = rr(-0.08, 0.08); }
      ringOn(e, 0, 2, COL.curse, Math.max(B.R * 2.2, B.H * 0.75) + 0.1);
      if (Q.glow) flareOn(e, 1, 0, COL.curse, B.H * 0.6, 0.4);
      // (Depthcrawl AFK) opts.src with opts.charge: gathered at a wand's tip for so long, then a thread of it flies to the target and winds round it; opts.pull: the
      // thread stays and is drawn back to the wand with what it took
      e.f[2] = 0; e.f[3] = -1; if (e.src && op && op.charge != null) { e.f[3] = op.charge; e.f[2] = op.charge + 0.08; e.f[4] = op.pull ? 1 : 0; e.rb[4] = rbTake(2); e.rb[5] = rbTake(2); flareOn(e, 2, 0, COL.curseM, 0.2, 0.1); }
      e.dur = 2.0 + e.f[2]; e.hit = e.f[2] + (e.f[3] >= 0 ? 0.4 : 0.6);
    },
    step(e, dt) {
      if (e.f[3] >= 0) thread(e, dt); if (e.t < e.f[2]) return;
      const B = e.B, t = Math.max(0, e.t - e.f[2]), n = e.f[0], sc = B.H / 0.86;
      const r = e.ms[0]; if (r) { ringAt(r, B); r.u.uR.value = 0.85; r.u.uW.value = 0.035; r.u.uA.value = env(t, 0, 0.3, 1.4, 2.0) * 1.0; }
      const f = e.ms[1]; if (f) { chest(B, f.mesh.position, 0.5); f.u.uA.value = env(t, 0.25, e.f[3] >= 0 ? 0.4 : 0.6, 0.7, 1.4) * 0.8; f.u.uSize.value = B.H * (0.45 + 0.3 * Math.exp(-Math.abs(t - 0.6) * 6)); }
      const head = eo((t - 0.05) / 0.55), tight = eo((t - 0.5) / 0.4), fade = 1 - cl((t - 1.35) / 0.6), m = 26;
      for (let i = 0; i < n; i++) {
        const ri = e.rb[i]; if (ri < 0) continue;
        const ph = e.f[100 + i], tw = e.f[110 + i];
        for (let j = 0; j < m; j++) { const s = head * j / (m - 1);
          const ang = ph + s * tw * 6.283 + t * 0.9 * Math.sign(tw), rad = (B.R * 1.15 + 0.05) * (1 - 0.18 * tight) * (1 - 0.25 * s) + Math.sin(s * 9 + t * 5 + ph) * 0.02;
          rbPt(ri, j, B.p.x + Math.cos(ang) * rad, B.p.y + s * B.H * (1.02 + e.f[120 + i]), B.p.z + Math.sin(ang) * rad, (0.05 * (1 - s * 0.85) + 0.008) * sc, j === m - 1 ? COL.curseM : COL.curse, fade * Math.min(1, (1 - s) * 4 + 0.2)); }
        rbLen(ri, head > 0.01 ? m : 0);
      }
      if (t < 1.5) {
        e.f[60] += dt * 34 * Q.parts;
        while (e.f[60] >= 1) { e.f[60] -= 1; const a = Math.random() * 6.283, rad = B.R * rr(0.6, 1.5);
          brush(2, COL.curseD, 0.7, 1.1, 0.08 * sc, 0.26 * sc, -0.25, 1.5); Bp.fin = 0.2; Bp.spin = 1;
          emit(B.p.x + Math.cos(a) * rad, B.p.y + 0.08 * sc, B.p.z + Math.sin(a) * rad, -Math.cos(a) * 0.1, rr(0.15, 0.4), -Math.sin(a) * 0.1); }
        e.f[61] += dt * 22 * Q.parts;
        while (e.f[61] >= 1) { e.f[61] -= 1; const a = Math.random() * 6.283, rad = B.R * rr(0.5, 1.3);
          brush(3, COL.curseM, 0.9, 0.9, 0.035 * sc, 0.01 * sc, -0.2, 0.6); emit(B.p.x + Math.cos(a) * rad, B.p.y + rr(0, 0.7) * B.H, B.p.z + Math.sin(a) * rad, 0, rr(0.2, 0.5), 0); }
      }
      if (e.t >= e.hit && once(e, 1)) {
        chest(B, V0, 0.55); brush(1, COL.curseM, 1.2, 0.55, 0.02 * sc, 0.004, -0.5, 2.5, 0.04); burst(16, V0.x, V0.y, V0.z, 0.6, 1.8, 0.2);
        hitShields(B, B.p.x, B.p.y + B.H * 2, B.p.z);
      }
      chest(B, V0, 0.4); lit(e, V0.x, V0.y, V0.z + 0.3, COL.curse, 1.6 * env(t, 0.1, 0.6, 0.8, 1.8));
    }
  };

  K.rage = {
    start(e, op) {
      const A = e.A; e.dur = Math.max(1, op.duration || 3); e.hit = 0.1;
      colOn(e, 0, 1, COL.rageO, COL.rage);
      if (Q.glow) colOn(e, 1, 1, COL.rage, COL.rage);
      ringOn(e, 2, 4, COL.rage, A.R * 2.8);
      if (Q.glow) flareOn(e, 3, 1, COL.rageO, A.H * 0.8, 0.45);
    },
    step(e, dt) {
      const A = e.A, t = e.t, sc = A.H / 0.86, end = e.dur, a = env(t, 0, 0.25, end - 0.45, end), pulse = 0.85 + 0.15 * Math.sin(t * 9);
      const c = e.ms[0]; if (c) { c.mesh.position.copy(A.p); c.mesh.scale.set(A.R * 0.95 + 0.03, A.H * 1.15, A.R * 0.95 + 0.03); c.u.uA.value = a * 0.8 * pulse; }
      const c2 = e.ms[1]; if (c2) { c2.mesh.position.copy(A.p); c2.mesh.scale.set(A.R * 1.25 + 0.05, A.H * 0.9, A.R * 1.25 + 0.05); c2.mesh.rotation.y = 1.3; c2.u.uA.value = a * 0.35; }
      const r = e.ms[2]; if (r) { ringAt(r, A, 0.012); r.u.uR.value = 0.7; r.u.uA.value = a * 0.9 * pulse; }
      const f = e.ms[3]; if (f) { chest(A, f.mesh.position, 0.55); f.u.uA.value = env(t, 0, 0.06, 0.1, 0.45) * 0.55; }
      if (t < end - 0.3) {
        e.f[60] += dt * 46 * Q.parts;
        while (e.f[60] >= 1) { e.f[60] -= 1; const an = Math.random() * 6.283, rad = A.R * rr(0.4, 1.2);
          brush(4, COL.ember, 1.1, 0.85, 0.028 * sc, 0.006, -0.5, 0.8); Bp.fin = 0.05;
          emit(A.p.x + Math.cos(an) * rad, A.p.y + rr(0, 0.6) * A.H, A.p.z + Math.sin(an) * rad, rr(-0.15, 0.15), rr(0.6, 1.3) * sc, rr(-0.15, 0.15)); }
      }
      if (once(e, 1)) { chest(A, V0, 0.5); brush(1, COL.rageO, 1.3, 0.6, 0.025 * sc, 0.005, 2.5, 1.2, 0.04); burst(22, V0.x, V0.y, V0.z, 1.2, 2.8, 0.5); }
      chest(A, V0, 0.6); lit(e, V0.x, V0.y, V0.z + 0.3, COL.rage, 1.6 * a * pulse);
    }
  };

  // drain: the stream bends up between them; s = 0 at the target, 1 at the caster
  function drainPt(e, s, wob, ph, t, out) {
    chest(e.B, V3, 0.55); chest(e.A, V4, 0.6);
    const d = V3.distanceTo(V4), a = (1 - s) * (1 - s), b = 2 * (1 - s) * s, c = s * s;
    const mx = (V3.x + V4.x) / 2, my = (V3.y + V4.y) / 2 + d * 0.13, mz = (V3.z + V4.z) / 2 + d * 0.05;
    out.set(a * V3.x + b * mx + c * V4.x, a * V3.y + b * my + c * V4.y, a * V3.z + b * mz + c * V4.z);
    const w = Math.sin(s * Math.PI) * wob, a2 = s * d * 9 - t * 10 + ph;
    out.y += Math.sin(a2) * w; out.z += Math.cos(a2) * w; return out;
  }
  K.drain = {
    start(e) {
      e.rb[0] = rbTake(2); e.rb[1] = rbTake(2); if (Q.glow) e.rb[2] = rbTake(0, 60); else e.rb[2] = -1;
      if (Q.glow) flareOn(e, 0, 0, COL.drain, e.B.H * 0.5, 0.4);
      flareOn(e, 1, 0, COL.drainP, e.A.H * 0.55, 0.4);
      ringOn(e, 2, 1, COL.drain, Math.max(0.7, e.A.R * 2.4));
      e.dur = 1.7; e.hit = 0.25;
    },
    step(e, dt) {
      const t = e.t, sc = e.B.H / 0.86, head = eo((t - 0.05) / 0.45), tail = cl((t - 1.05) / 0.45), m = 24;
      for (let k = 0; k < 3; k++) {
        const ri = e.rb[k]; if (ri < 0) continue;
        for (let j = 0; j < m; j++) { const s = tail + (head - tail) * j / (m - 1);
          drainPt(e, s, k === 2 ? 0 : 0.07 * sc, k * 3.1416, t, V0);
          rbPt(ri, j, V0.x, V0.y, V0.z, (k === 2 ? 0.02 : 0.04) * sc * (0.5 + 0.5 * Math.sin(s * Math.PI)), k === 2 ? COL.drainP : COL.drain, (k === 2 ? 0.6 : 1) * Math.min(1, j / 3)); }
        rbLen(ri, head > 0.02 ? m : 0);
      }
      if (t < 1.4 && head > 0.05) {
        e.f[60] += dt * 90 * Q.parts;
        while (e.f[60] >= 1) { e.f[60] -= 1; const s = tail + (head - tail) * Math.random();
          drainPt(e, s, 0.1 * sc * Math.random(), Math.random() * 6, t, V0); drainPt(e, Math.min(1, s + 0.05), 0, 0, t, V1);
          brush(3, Math.random() < 0.6 ? COL.drain : COL.drainP, 1.0, 0.4, 0.035 * sc, 0.012 * sc, 0, 0.5); Bp.fin = 0.15;
          emit(V0.x + rr(-0.04, 0.04), V0.y + rr(-0.04, 0.04), V0.z + rr(-0.04, 0.04), (V1.x - V0.x) * 24, (V1.y - V0.y) * 24, (V1.z - V0.z) * 24); }
      }
      const f0 = e.ms[0]; if (f0) { chest(e.B, f0.mesh.position, 0.55); f0.u.uA.value = env(t, 0.05, 0.25, 0.9, 1.4) * 0.75; }
      const f1 = e.ms[1]; if (f1) { chest(e.A, f1.mesh.position, 0.6); f1.u.uA.value = env(t, 0.45, 0.7, 1.1, 1.7) * 0.8; f1.u.uSize.value = e.A.H * (0.4 + 0.2 * Math.sin(t * 12)); }
      const r = e.ms[2]; if (r) { ringAt(r, e.A); const k = (t - 0.6) / 0.8; r.u.uR.value = 0.95 - 0.6 * eo(k); r.u.uW.value = 0.06; r.u.uA.value = k < 0 ? 0 : env(k, 0, 0.15, 0.6, 1) * 1.0; }
      if (t >= e.hit && once(e, 1)) { chest(e.B, V0, 0.55); brush(1, COL.drain, 1.2, 0.45, 0.022 * sc, 0.005, 1.5, 2.0, 0.04); burst(14, V0.x, V0.y, V0.z, 0.6, 1.6, 0.1); chest(e.A, V1); hitShields(e.B, V1.x, V1.y, V1.z); }
      if (t >= 0.65 && once(e, 2)) { chest(e.A, V0, 0.6); brush(3, COL.drainP, 1.1, 0.7, 0.04, 0.01, -0.3, 2.5); Bp.pull = 0.2; burst(16, V0.x, V0.y, V0.z, 0.4, 1.0, 0.3); }
      chest(e.A, V0, 0.6); lit(e, V0.x, V0.y, V0.z + 0.3, COL.drain, 1.4 * env(t, 0.4, 0.7, 1.0, 1.6));
    }
  };

  // reduced motion: a brief plain flash and a ring where it lands
  K.calm = {
    start(e) {
      const s = e.onB ? e.B : e.A;
      flareOn(e, 0, 0, e.ccol, s.H * 0.7, 0.4);
      ringOn(e, 1, 1, e.ccol, Math.max(0.5, s.R * 2.2));
      e.dur = 0.55; e.hit = 0.12;
    },
    step(e) {
      const s = e.onB ? e.B : e.A, t = e.t;
      const f = e.ms[0]; if (f) { chest(s, f.mesh.position, 0.5); f.u.uA.value = env(t, 0, 0.1, 0.15, 0.5) * 0.8; }
      const r = e.ms[1]; if (r) { ringAt(r, s); r.u.uR.value = 0.6 + 0.25 * eo(t / 0.5); r.u.uW.value = 0.06; r.u.uA.value = env(t, 0, 0.1, 0.2, 0.55) * 0.9; }
    }
  };

  // ------------------------------------------------ the effect list
  const SELF = { rage: 1, warcry: 1 };
  function endFx(e) {
    if (!e.on) return;
    for (let i = 0; i < e.ms.length; i++) { give(e.ms[i]); e.ms[i] = null; }
    for (let i = 0; i < e.rb.length; i++) { if (e.rb[i] >= 0) rbGive(e.rb[i]); e.rb[i] = -1; }
    for (let i = 0; i < e.si.length; i++) { if (e.si[i] >= 0) { if (e.kind === 'frost') shardGive(e.si[i]); else if (e.kind === 'volley') arrowGive(e.si[i]); } e.si[i] = -1; }
    lightBack(e);
    e.on = false; e.src = null; e.A.key = e.B.key = null; e.A.v = e.A.o = e.A.hd = e.B.v = e.B.o = e.B.hd = null;
    for (const c of e.C) { c.key = null; c.v = c.o = c.hd = null; c.ok = false; }
  }
  const EMPTY = {};
  const S = {
    KINDS, QUALITY,
    get quality() { return qName; },
    get calm() { return calm; },
    cast(kind, from, to, opts) {
      if (disposed || !K[kind]) return { duration: 0, hitAt: 0 };
      opts = opts || EMPTY;
      let e = null; for (const x of FX) if (!x.on) { e = x; break; }
      if (!e) { // every slot taken: the oldest goes
        let old = FX[0]; for (const x of FX) if (x.id < old.id) old = x; endFx(old); e = old;
      }
      e.src = opts.src || null; e.srcOk = false; if (e.src && !e.srcP) e.srcP = new T3.Vector3();
      e.on = true; e.kind = kind; e.id = nextId++; e.t = 0; e.done = 0; e.nC = 0;
      e.rb.fill(-1); e.si.fill(-1); e.f.fill(0); for (let i = 0; i < e.ms.length; i++) e.ms[i] = null;
      setSpot(e.A, from, opts.fromHeight); setSpot(e.B, to || from, to ? opts.toHeight : opts.fromHeight);
      if (!e.A.ok && e.B.ok) copySpot(e.A, e.B); if (!e.B.ok && e.A.ok) copySpot(e.B, e.A);
      if (!e.A.ok) { e.on = false; return { duration: 0, hitAt: 0 }; }
      let dx = e.B.p.x - e.A.p.x, dz = e.B.p.z - e.A.p.z; const dl = Math.hypot(dx, dz);
      if (dl < 1e-3) { dx = 1; dz = 0; } else { dx /= dl; dz /= dl; } e.dx = dx; e.dz = dz;
      // the borrowed light
      e.light = null;
      const L = opts.light;
      if (L && L.isLight && !calm) {
        for (const x of FX) if (x !== e && x.on && x.light === L) lightBack(x);
        e.light = L; L.userData.fx3dOwner = e.id; e.ls.i = L.intensity; e.ls.c.copy(L.color); e.ls.p.copy(L.position); e.ls.d = L.distance; e.ls.dc = L.decay;
      }
      if (calm) { e.calm = true; e.onB = !SELF[kind]; e.ccol = CALM_COL[kind] || COL.white; e.kind = kind; K.calm.start(e, opts); e.step = K.calm.step; }
      else { e.calm = false; K[kind].start(e, opts); e.step = K[kind].step; }
      const out = { duration: e.dur, hitAt: e.hit };
      if (kind === 'lightning' && !calm) { out.hits = []; for (let s = 0; s <= e.nC; s++) out.hits.push(0.06 + s * 0.13); }
      if (kind === 'drain') out.arriveAt = calm ? e.hit : 0.65;
      return out;
    },
    hit(target, from) {
      if (!target) return; const s = SPOT_TMP; setSpot(s, target); if (!s.ok) return;
      if (from) { setSpot(SPOT_TMP2, from); chest(SPOT_TMP2, V5); hitShields(s, V5.x, V5.y, V5.z); } else hitShields(s);
      s.key = null; s.v = s.o = s.hd = null; SPOT_TMP2.key = null; SPOT_TMP2.v = SPOT_TMP2.o = SPOT_TMP2.hd = null;
    },
    stop(target, kind) {
      for (const e of FX) {
        if (!e.on || (kind && e.kind !== kind)) continue;
        if (target && e.A.key !== target && e.B.key !== target) continue;
        if (!e.calm && K[e.kind].stop) K[e.kind].stop(e); else if (!e.calm && (e.kind === 'rage')) e.dur = Math.min(e.dur, e.t + 0.45); else endFx(e);
      }
    },
    update(dt) {
      if (disposed) return;
      dt = Math.min(0.1, Math.max(0, dt || 0)); now += dt; uT.value = now;
      if (warmFrames > 0 && --warmFrames === 0 && R) S.warm(R);
      for (const e of FX) {
        if (!e.on) continue;
        e.t += dt;
        resolve(e.A); resolve(e.B); for (let i = 0; i < e.nC; i++) resolve(e.C[i]);
        if (e.t >= e.dur) { endFx(e); continue; }
        e.step(e, dt);
        if (e.t >= e.dur) endFx(e);
      }
      // the rare reset of the clock, while nothing is alive (keeps the shaders' float time precise)
      if (now > 3000 && now > pLive + 1) { let busy = false; for (const e of FX) if (e.on) { busy = true; break; } if (!busy) { pKillAll(); now = 0; uT.value = 0; } }
      pUpload(); pMesh.visible = now < pLive;
      rbBuild(); rMesh.visible = rLive > 0;
      if (shardDirty) { shardMesh.instanceMatrix.needsUpdate = true; shardGeo.attributes.aF.needsUpdate = true; shardDirty = false; }
      shardMesh.visible = shardLive > 0;
      if (arrowDirty) { for (const im of arrowMeshes) im.instanceMatrix.needsUpdate = true; arrowDirty = false; }
      for (const im of arrowMeshes) im.visible = arrowLive > 0;
    },
    setQuality(q) {
      if (!QUALITY[q] || disposed) return; qName = q; Q = QUALITY[q];
      pGeo.instanceCount = Q.cap; if (pHead >= Q.cap) pHead = 0;
    },
    setCalm(b) { calm = !!b; },
    warm(r) {
      r = r || R; if (!r || !camera || disposed) return;
      try { r.compile(root, camera, scene); } catch (err) { console.warn('fx3d: compile ' + (err && err.message || err)); }
    },
    setCamera(c) { camera = c; },
    clear() {
      for (const e of FX) endFx(e);
      pKillAll(); pMesh.visible = false; rMesh.visible = false;
    },
    info() {
      let live = 0; const kinds = {};
      for (const e of FX) if (e.on) { live++; kinds[e.kind] = (kinds[e.kind] || 0) + 1; }
      let pl = 0; for (let i = 0; i < Q.cap; i++) { const b = i * PS; if (now - pData[b + 3] < pData[b + 7] && now >= pData[b + 3]) pl++; }
      const used = (p) => p.reduce((n, it) => n + (it.busy ? 1 : 0), 0);
      let calls = 0; root.traverse((m) => { if (m.isMesh && m.visible) calls++; });
      return { live, kinds, quality: qName, calm, time: +now.toFixed(2),
        particles: { live: pl, pool: Q.cap, max: P_CAP },
        ribbons: { live: rLive, pool: RB, points: RP },
        pools: { effects: MAX_FX, rings: [used(rings), N_RING], flares: [used(flares), N_FLARE], columns: [used(cols), N_COL], shields: [used(domes), N_DOME],
          fireballs: [used(cores), N_CORE], shards: [shardLive, N_SHARD], arrows: [arrowLive, N_ARROW] },
        drawCalls: calls };
    },
    dispose() {
      if (disposed) return;
      S.clear(); disposed = true;
      if (root.parent) root.parent.remove(root);
      for (const im of arrowMeshes) im.dispose(); shardMesh.dispose();
      for (const g of owned.geo) g.dispose(); for (const m of owned.mat) m.dispose();
      owned.geo.length = 0; owned.mat.length = 0;
    }
  };
  const SPOT_TMP = mkSpot(), SPOT_TMP2 = mkSpot();
  if (R && camera) S.warm(R);
  return S;
}

window.DCFx3D = { create, KINDS, QUALITY };
})();
