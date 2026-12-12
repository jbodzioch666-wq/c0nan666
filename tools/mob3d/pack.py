"""Pack image-to-3D creature kits for depthcrawl.html: each kit is a side file, models/<kit>.js, loaded by the game on demand.

  python tools/mob3d/pack.py [name ...]      (no names: every mobs.json entry that has out/<name>.json)
  python tools/mob3d/pack.py --drop=<kit>   (take a kit out again: deletes models/<kit>.js)
  python tools/mob3d/pack.py --list         (only rewrite the html's block and its list of kits from models/)

Each kit is tools/mob3d/out/<name>.json from rig.py. It is written to models/<kit>.js (beside depthcrawl.html, ASCII, LF) as one line,
mobkLoaded('<kit>', '<base64>', {rig}); a script the game adds as a <script src> tag the first time it wants the kit (RS-959: the html
held the kits until then, and the playable copy's host takes one file of at most 32 MiB). Everything pack.py owns in the html sits
between the MOBK-BEGIN and MOBK-END lines (just before the mind flayer's MFL): MOBK_LIST (the kits in models/, each with a hash of its
file, to get past a host's cache) and the loader (mobkLoad, mobkLoaded, mobkReady, mobKit, MOBK_PAINT, mobkData). Each run rewrites that
block (CRLF kept). The first run also hooks m3dHumanoid (a portrait asks for a kit with HUM({ mobk:'<kit>', outfit:'none', leafDress:1,
legWear:'skin', ... })) and lets skfKit take decoded arrays. A block from before RS-959, with the kits' data in it, is moved out to
models/ as it is (the same base64, byte for byte).

The data is packed tighter than the older kits' JSON: triangles in a spatial (Morton) order, vertices in order of first use,
indices as high-water codes and positions (12 bits) as deltas, both varints; colours, bones, weights and classes planar;
the whole raw-deflated once (zInflate) and base64'd. About 0.28 MB a 30k-face kit, against 0.45 MB as JSON.
"""
import json, os, re, sys, io, zlib, base64, struct, hashlib
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
F = os.path.abspath(os.path.join(HERE, '..', '..', 'depthcrawl.html'))
MODELS = os.path.abspath(os.path.join(HERE, '..', '..', 'models'))
B0, B1 = '/* MOBK-BEGIN (tools/mob3d/pack.py writes everything down to MOBK-END: edit pack.py, not this) */', '/* MOBK-END */'
BITS = 12

CODE = r'''/* (RS-956) monsters made by image-to-3D (tools/mob3d): a FLUX painting in an A-pose, Pixal3D, rigged in Blender by rig.py with the
   joints found from the mesh's own sections and the arms swung down to hang; one SkinnedMesh on the humanoid rig (skfKit), decoded
   the first time one is built, coloured from the picture itself (rig.py's project). o.mobk names the kit; o.mobSkin repaints its skin, o.mobTint tints it all (the golden goblin) */
/* (RS-959) the kits live beside the page, one script a kit (models/<kit>.js: mobkLoaded(name, data, rig)), so the page stays small as more come
   (the playable copy's host takes one file of at most 32 MiB). MOBK_LIST names them, with a hash of each file to get past a host's cache.
   mobKit(name) stays synchronous: a kit not here yet starts loading (a script tag, which works from file:// too, where fetch doesn't) and
   gives null, so the figure is built as it was before the remake - the plain body in the creature's skin, its own head and gear. When the
   kit comes, every copy built without it is rebuilt in place, in the same holder (mobkSwap), and the templates made without it are let go
   (m3dTplKey says which kits a template had). Areas ask for their creatures' kits as they're made (mobkWantMons: a floor, the land's
   roamers, a monster's first turn); mobkReady(names) is a Promise for tests and probes. A kit that can't be had (no file, a broken one,
   15 s) leaves the stand-in, with one warning */
function mobkData(b64){ let D = null; return { get skin(){ if (D) return D; const r = atob(b64), z = new Uint8Array(r.length); for (let i=0;i<r.length;i++) z[i] = r.charCodeAt(i);
  const u = zInflate(z), hl = u[0] | u[1] << 8 | u[2] << 16 | u[3] << 24, H = JSON.parse(new TextDecoder().decode(u.subarray(4, 4 + hl))), nv = H.nv, n3 = H.nt*3; let o = 4 + hl;
  const vi = n=>{ const a = new Int32Array(n); for (let k=0;k<n;k++){ let v = 0, s = 0, c; do { c = u[o++]; v += (c & 127)*Math.pow(2, s); s += 7; } while (c & 128); a[k] = v; } return a; };
  const cd = vi(n3), idx = new Uint16Array(n3); let hw = -1; for (let k=0;k<n3;k++){ const v = hw + 1 - cd[k]; idx[k] = v; if (v > hw) hw = v; }
  const dp = vi(nv*3), pos = new Uint16Array(nv*3), Q = 65535/((1 << H.bits) - 1); for (let a=0;a<3;a++){ let x = 0; for (let k=0;k<nv;k++){ const q = dp[a*nv + k]; x += (q & 1) ? -((q + 1)/2) : q/2; pos[k*3 + a] = Math.round(x*Q); } }
  const pl = m=>{ const a = new Uint8Array(nv*m); for (let c=0;c<m;c++) for (let k=0;k<nv;k++) a[k*m + c] = u[o + c*nv + k]; o += nv*m; return a; };
  const c = pl(3), j = pl(4), w = pl(4), k = pl(1); let fu = null, fw = null;
  if (H.fx && o + nv*5 <= u.length){ fu = new Uint16Array(nv*2); for (let q=0;q<2;q++){ for (let t=0;t<nv;t++) fu[t*2 + q] = u[o + t] | u[o + nv + t] << 8; o += nv*2; } fw = u.slice(o, o + nv); o += nv; }   /* (RS-960: a face texture's coordinates and weights, when the kit has one) */
  return (D = { lo:H.lo, hi:H.hi, ref:H.ref, bones:H.bones, p:new Uint8Array(pos.buffer), i:new Uint8Array(idx.buffer), c, j, w, k, fu, fw }); } }; }
const MOBK = {}, MOBK_PARTS = {}, MOBK_RIGS = {}, MOBK_ST = {}, MOBK_CB = {}, MOBK_WAIT = new Set(), MOBK_NM = new WeakMap(), MOBK_SEEN = new WeakSet();   /* (the kits here: built, their data, their rigs; each one's state: 'load', 'ok' or 'fail'; who waits for one; the figures built without one; a portrait's kit names; the monsters asked for) */
const MOBK_PAINT = { key:o=>(o.mobSkin || '') + '|' + (o.mobTint || '') + '|' + (o.mobDye ? JSON.stringify(o.mobDye) : ''), paint:(o, S, c)=>{   /* (the kit's own colours are the picture's; o.mobSkin, if given, repaints the skin class (1 in S.k) keeping the shading, o.mobTint tints it all, o.mobDye dyes one colour of cloth) */
  const k = S.k, L = (a, b, d)=>0.2126*a + 0.7152*b + 0.0722*d, lin = v=>v <= 0.04045 ? v/12.92 : Math.pow((v + 0.055)/1.055, 2.4), n = c.length/3;
  if (o.mobSkin && k && S.ref && S.ref[0]){ const q = new THREE.Color(o.mobSkin), g = L(q.r, q.g, q.b), w = [q.r, q.g, q.b].map(x=>x*0.75 + g*0.25), r0 = S.ref[0].map(lin), ref = Math.max(0.004, L(r0[0], r0[1], r0[2])*1.7);
    for (let i=0;i<n;i++){ if (k[i]!==1) continue; const f = Math.min(2.4, Math.max(0.3, L(c[i*3], c[i*3+1], c[i*3+2])/ref)); c[i*3] = w[0]*f; c[i*3+1] = w[1]*f; c[i*3+2] = w[2]*f; } }
  if (o.mobTint){ const q = new THREE.Color(o.mobTint); let m = 0; for (let i=0;i<n;i++) m += L(c[i*3], c[i*3+1], c[i*3+2]); m = Math.max(0.004, m/n);
    for (let i=0;i<n;i++){ const f = Math.min(2.6, L(c[i*3], c[i*3+1], c[i*3+2])/m), a = k && k[i]===1 ? 1 : 0.7;
      c[i*3] = c[i*3]*(1 - a) + q.r*f*a; c[i*3+1] = c[i*3+1]*(1 - a) + q.g*f*a; c[i*3+2] = c[i*3+2]*(1 - a) + q.b*f*a; } }
  for (const d of [].concat(o.mobDye || [])){   /* (RS-960: o.mobDye {h, w, s, to} (or a list of them, in turn): the cloth of hue h (degrees) give or take w, at least s saturated, dyed to the colour to - the dyed cloth's mean takes it, each point keeping its own light and dark (a tabard, a surcoat, a robe); g (under 1) softens its light and dark; grey:1 takes the greys instead (less than s saturated, darker than vmax if given: a black robe, steel plate); the skin class (the face) is never dyed unless all:1 (a knight's skin class is his steel) */
    if (!d || d.to==null) continue; const q = new THREE.Color(d.to), h0 = d.h || 0, hw = d.w || 25, s0 = d.s==null ? 0.2 : d.s, A = new Float32Array(n); let m = 0, ma = 0;
    const sk = d.skipB && S.j && S.w ? new Set(d.skipB) : null;   /* (d.skipB: bones whose points are never dyed - a robe's dye kept off the boots ([4, 5, 10, 11] the shins and feet), a red or brown dye off the face and bare forearms ([2, 7, 8, 13, 14])) */
    for (let i=0;i<n;i++){ if (k && k[i]===1 && !d.all) continue; if (sk){ let t = 0; for (let q=0;q<4;q++) if (sk.has(S.j[i*4 + q])) t += S.w[i*4 + q]; if (t > 127) continue; } const r = c[i*3], g = c[i*3+1], b = c[i*3+2], mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx < 1e-4) continue; const sat = (mx - mn)/mx; let a; if (d.warm && r > b*1.12 && g > b*1.02 && sat > d.warm) continue;   /* (d.warm: warm points - skin, lips, a face's shadows - kept from a grey dye, which otherwise darkened a hooded face's shadows with the robe) */
      if (d.grey){ a = Math.max(0, Math.min(1, (s0 - sat)/(s0*0.4))); if (d.vmax) a *= Math.max(0, Math.min(1, (d.vmax - L(r, g, b))/(d.vmax*0.3))); }
      else { if (sat < s0*0.6) continue; let hh = mx===mn ? 0 : mx===r ? 60*(((g - b)/(mx - mn)) % 6) : mx===g ? 60*((b - r)/(mx - mn) + 2) : 60*((r - g)/(mx - mn) + 4); if (hh < 0) hh += 360;
        const dh = Math.abs(((hh - h0 + 540) % 360) - 180); a = Math.max(0, Math.min(1, (hw - dh)/(hw*0.35))) * Math.max(0, Math.min(1, (sat - s0*0.6)/(s0*0.4))); }
      if (!(a > 0)) continue; A[i] = a; m += a*L(r, g, b); ma += a; }
    if (!ma) continue; m = Math.max(0.004, m/ma);
    for (let i=0;i<n;i++){ const a = A[i]; if (!a) continue; const f = Math.min(2.6, Math.pow(L(c[i*3], c[i*3+1], c[i*3+2])/m, d.g || 1));   /* (d.g < 1 softens the cloth's own light and dark: a near-black robe's creases and sheens, dyed, came out blotchy) */
      c[i*3] = c[i*3]*(1 - a) + q.r*f*a; c[i*3+1] = c[i*3+1]*(1 - a) + q.g*f*a; c[i*3+2] = c[i*3+2]*(1 - a) + q.b*f*a; } } } };
function mobTintAt(hex, L){ const c = new THREE.Color(hex), l = 0.2126*c.r + 0.7152*c.g + 0.0722*c.b; return '#' + c.multiplyScalar(L/Math.max(0.01, l)).getHexString(); }   /* (RS-958: a colour's hue at the brightness L - a mobTint is the colour the kit's mean takes, and a kit's mean is dark) */
/* (RS-960) a kit's face texture: vertex colours can't hold eyes and a mouth, so a kit may carry a small crop of its picture round the face
   (R.face, a JPEG) and each vertex's place on it and weight (S.fu, S.fw: 0 off the face, fading to 1 over a few rings). One material and
   one draw: m3dRimify's shader mixes the crop over the vertex colour by the weight (mobkFaceSh), so every copy of the material - a
   figure's own, the bestiary's, a dyed variant's - keeps it (userData.face names the kit). The crop decodes once per kit; until it has
   (or if it can't), the face is its vertex colours, uFaceOn 0. Kits without one are drawn as before */
const MOBK_FACE = {};
function mobkFace(n){ let F = MOBK_FACE[n]; if (F) return F; const R = MOBK_RIGS[n]; if (!R || typeof R.face!=='string' || !R.face) return null;
  const T = THREE; F = MOBK_FACE[n] = { map:{ value:(MOBK_FACE.__w = MOBK_FACE.__w || (()=>{ const t = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })()) }, on:{ value:0 }, gain:{ value:1.12 } };
  try{ const img = new Image(); img.onload = ()=>{ try{ const t = new T.Texture(img); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = T.ClampToEdgeWrapping; t.needsUpdate = true; F.map.value = t; F.on.value = 1; }catch(e){ console.warn('Depthcrawl: the ' + n + ' face', e); } };
    img.onerror = ()=>console.warn('Depthcrawl: the ' + n + ' kit\'s face texture would not decode: its face keeps its colours'); img.src = 'data:image/jpeg;base64,' + R.face; }catch(e){ console.warn(e); }
  return F; }
function mobkFaceSh(sh, F){   /* (the crop takes the place of the skin's tiled pattern and its bumps there: their box-projected coordinates jump where a face turns down, an eye bag's underside, and drew grey bars under the eyes); and matte: the picture is lit already, and a sheen on Pixal3D's own folds drew them again) */
  sh.uniforms.uFaceMap = F.map; sh.uniforms.uFaceOn = F.on; sh.uniforms.uFaceGain = F.gain;
  sh.vertexShader = 'attribute vec2 faceUv;\nattribute float faceW;\nvarying vec2 vFaceUv;\nvarying float vFaceW;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n  vFaceUv = faceUv; vFaceW = faceW;');
  sh.fragmentShader = 'uniform sampler2D uFaceMap;\nuniform float uFaceOn;\nuniform float uFaceGain;\nvarying vec2 vFaceUv;\nvarying float vFaceW;\n' + sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 1.0, clamp(vFaceW, 0.0, 1.0));').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize(mix(normal, nonPerturbedNormal, clamp(vFaceW, 0.0, 1.0)));').replace('#include <color_fragment>', '#include <color_fragment>\n  { vec3 fcT = texture2D(uFaceMap, vFaceUv).rgb; vec3 fcB = diffuse*uFaceGain;\n  diffuseColor.rgb = mix(diffuseColor.rgb, fcB*fcT, clamp(vFaceW*uFaceOn, 0.0, 1.0)); }');
}
function mobkFaceMat(mats, R){ if (!R || !R.fk || !mobkFace(R.fk)) return null; const k = 'mobkface|' + R.fk; if (mats[k]) return mats[k];
  const c = m3dMat(mats, '#ffffff', 'skin', true).clone(); c.userData.face = R.fk; m3dRimify(c); return (mats[k] = c); }
function mobKit(n){
  if (!n || typeof n!=='string') return null; if (MOBK[n]) return MOBK[n];
  if (!MOBK_RIGS[n]){ if (MOBK_LIST[n]!==undefined) mobkLoad(n); return null; }   /* (not here yet: asked for, and the figure is built without it for now) */
  const R = MOBK_RIGS[n]; if (R.face && !R.fk) R.fk = n;
  const ex = (rig, s)=>{ if (s < 0 || !R.tail) return null; const g = new THREE.Group(); g.position.set(...R.tail); rig.hips.add(g); rig.tfxTail = g; return g; };
  ex.more = rig=>{ const W = R.wing; if (!W) return []; rig.mkWings = []; rig.mkWingF = W.f; const h = [];   /* (RS-961: a winged kit's wings, two bones a side - the inner from its root on the back to the wing's wrist (W.r, from the pelvis, in the chest's frame), the outer from the wrist out (W.e) - bones 17 to 20, posed by m3dPoseMkWings) */
    for (const s of [-1, 1]){ const a = new THREE.Group(), b = new THREE.Group(); a.position.set(-s*W.r[0], W.r[1], W.r[2]); rig.torsoIn.add(a); b.position.set(-s*W.e[0], W.e[1], W.e[2]); a.add(b); rig.mkWings.push({ s, a, b }); h.push(a, b); }
    return h; };
  try{ return (MOBK[n] = skfKit(MOBK_PARTS[n], R, 'mobk', ex, false, MOBK_PAINT)); }
  catch(e){ console.warn('Depthcrawl: the ' + n + ' kit is broken (' + e + '): its creatures keep their stand-in'); delete MOBK_RIGS[n]; delete MOBK_PARTS[n]; MOBK_ST[n] = 'fail'; return null; }
}
/* (RS-961) a winged kit's wings: folded back along its back at rest (the inner bone swept back F[0] and lowered F[1], the outer folded back
   along it F[2], and down F[3]), spread as it winds up and strikes (raised on the wind-up, beaten down on the blow), spread and beating
   while it flies (e.lift) */
function m3dPoseMkWings(r, t, mv, wind, strike, e){
  const F = r.mkWingF || [0.8, -0.15, 0.8, 0.9], fly = !!(e && e.lift), k = fly ? 1 : Math.max(0, Math.min(1, Math.max(wind || 0, strike || 0)*1.6)), fl = fly ? 0.45*Math.sin(t*7) : (strike || 0)*0.4 - (wind || 0)*0.3, br = (1 - k)*(mv ? 0.07*Math.sin(t*2) : 0.03*Math.sin(t*1.3));   /* (folded half way behind the shoulders; a walker's sway a little wider) */
  for (const W of r.mkWings){ const s = W.s; W.a.rotation.set(0, s*(F[0]*(1 - k) + 0.12*k), -s*(F[1]*(1 - k) + fl*k + br)); W.b.rotation.set(0, s*F[2]*(1 - k), -s*(F[3] || 0)*(1 - k)); }
}
/* the kit files call this as they load (models/<kit>.js) */
function mobkLoaded(n, b64, rig){
  if (typeof n!=='string' || !/^\w+$/.test(n) || typeof b64!=='string' || !rig || typeof rig!=='object' || MOBK_RIGS[n]) return;
  MOBK_PARTS[n] = mobkData(b64); MOBK_RIGS[n] = rig;
  if (MOBK_ST[n]==='fail'){ MOBK_ST[n] = 'ok'; try{ mobkArrived(n); }catch(e){ console.error(e); } }   /* (late, after its 15 s were up: taken all the same) */
}
/* asks for a kit (once): a script tag for models/<n>.js, relative to the page. Gives its state */
function mobkLoad(n){
  if (typeof n!=='string' || !/^\w+$/.test(n)) return 'fail'; if (MOBK_ST[n]) return MOBK_ST[n];
  if (MOBK_RIGS[n]) return (MOBK_ST[n] = 'ok');
  MOBK_ST[n] = 'load'; let done = false, to = 0;
  const fin = why=>{ if (done) return; done = true; clearTimeout(to); if (MOBK_ST[n]==='load') MOBK_ST[n] = MOBK_RIGS[n] ? 'ok' : 'fail';
    if (MOBK_ST[n]==='fail') console.warn('Depthcrawl: the ' + n + ' kit (models/' + n + '.js) ' + why + ': its creatures keep their stand-in');
    try{ mobkArrived(n); }catch(e){ console.error(e); } };
  try{ const s = document.createElement('script'), h = MOBK_LIST[n]; s.src = 'models/' + n + '.js' + (h && location.protocol!=='file:' ? '?v=' + h : ''); s.async = true;
    s.onload = ()=>fin('holds no kit'); s.onerror = ()=>fin('did not load'); to = setTimeout(()=>fin('took over 15 s'), 15000); (document.head || document.documentElement).appendChild(s); }
  catch(e){ fin('could not be asked for (' + e + ')'); }
  return MOBK_ST[n];
}
/* the kit names a portrait asks for (a group's members' too) */
function mobkNames(pt){
  if (!pt || typeof pt!=='object') return []; let a = MOBK_NM.get(pt); if (a) return a; a = [];
  try{ const j = JSON.stringify(pt.o || {}); if (j.indexOf('"mobk"') >= 0) j.replace(/"mobk":"(\w+)"/g, (s, n)=>{ if (!a.includes(n)) a.push(n); return s; }); }catch(e){}
  MOBK_NM.set(pt, a); return a;
}
function mobkKey(pt){ const a = mobkNames(pt); if (!a.length) return ''; let s = '|mk'; for (const n of a) s += ':' + n + (MOBK_RIGS[n] ? '+' : '-'); return s; }   /* (in a template's key: which of its kits it was built with) */
/* asks for a portrait's kits; true while one of them is still on its way */
function mobkPend(pt){ let p = false; for (const n of mobkNames(pt)) if (MOBK_LIST[n]!==undefined && !MOBK_RIGS[n] && mobkLoad(n)==='load') p = true; return p; }
/* asks for the kits of the creatures an area holds, as it's made (each monster once) */
function mobkWantMons(list){
  for (const m of list || []){ if (!m || typeof m!=='object' || MOBK_SEEN.has(m)) continue; MOBK_SEEN.add(m);
    try{ const pt = m3dPortrait(m); if (pt) mobkPend(pt); }catch(e){} }
}
/* a Promise that settles when these kits are here or have failed: { name:'ok'|'fail' } (for tests and probes) */
function mobkReady(names){
  const a = [].concat(names || []);
  return Promise.all(a.map(n=>new Promise(res=>{ const st = mobkLoad(n); if (st!=='load') return res(MOBK_ST[n] || 'fail'); (MOBK_CB[n] = MOBK_CB[n] || []).push(res); })))
    .then(r=>{ const o = {}; a.forEach((n, i)=>{ o[n] = r[i]; }); return o; });
}
/* a figure built without its kit (m3dInstance notes it), waiting for it */
function mobkNote(E, pt){
  const w = mobkNames(pt).filter(n=>MOBK_LIST[n]!==undefined && !MOBK_RIGS[n] && MOBK_ST[n]!=='fail'); if (!w.length) return;
  for (const n of w) mobkLoad(n); E.mkWait = w; E.mkPt = pt; E.mkC = M3D_COARSE; E.mkL = M3D_LOOSE; MOBK_WAIT.add(E);
}
function mobkArrived(n){
  const ok = MOBK_ST[n]==='ok';
  if (ok) for (const k of [...M3D.tpl.keys()]){ const i = k.lastIndexOf('|mk'); if (i >= 0 && k.indexOf(':' + n + '-', i) >= 0) M3D.tpl.delete(k); }   /* (the templates made without it: let go, freed with the last copy drawn from them) */
  if (typeof BV!=='undefined' && BV.e && MOBK_WAIT.has(BV.e) && BV.e.mkWait.includes(n)){ MOBK_WAIT.delete(BV.e); if (ok) BV.key = ''; }   /* (the bestiary's figure is made again, centred on its new self) */
  mobkSwap();
  const cb = MOBK_CB[n]; delete MOBK_CB[n]; if (cb) for (const f of cb) try{ f(MOBK_ST[n]); }catch(e){ console.error(e); }
}
function mobkSwap(){
  for (const E of [...MOBK_WAIT]){
    if (E.released){ MOBK_WAIT.delete(E); continue; }
    if (E.mkWait.some(n=>MOBK_ST[n]==='load')) continue;
    MOBK_WAIT.delete(E); if (!E.mkWait.some(n=>MOBK_ST[n]==='ok') || E.dying >= 0) continue;   /* (every kit failed, or it is falling: left as it is) */
    try{ mobkRebuild(E); }catch(err){ console.error(err); }
  }
}
/* the same figure made again with its kit, swapped into the copy in place: same holder (where it stands, its scale, its group), same owner */
function mobkRebuild(E){
  const c0 = M3D_COARSE, l0 = M3D_LOOSE; let N = null;
  M3D_COARSE = E.mkC || 1; M3D_LOOSE = !!E.mkL; try{ N = m3dInstance(E.owner, E.mkPt); } finally { M3D_COARSE = c0; M3D_LOOSE = l0; }
  const old = E.root, oldTpl = E.tpl, h = E.holder;
  if (E.rig && E.rig.ups) for (const p of E.rig.ups) M3D_UPS.delete(p);
  N.holder.remove(N.root); h.remove(old); h.add(N.root);
  for (const k of ['tpl', 'root', 'rig', 'mats', 'beast', 'anim', 'skinned', 'skinnedParts', 'lift']) E[k] = N[k];
  delete E.fadeMats; delete h.userData.shL; delete h.userData.shOn; E.mkWait = null;
  if (MOBK_WAIT.has(N)){ MOBK_WAIT.delete(N); E.mkWait = N.mkWait; MOBK_WAIT.add(E); }   /* (another of its kits still on its way) */
  try{ m3dRelease({ holder:old, tpl:oldTpl }); }catch(e){}
  h.updateMatrixWorld(true); E.mkSwapped = (E.mkSwapped || 0) + 1;
}
'''


def varint(a):
    out = bytearray()
    for v in a:
        v = int(v); assert v >= 0
        while v >= 128: out.append((v & 127) | 128); v >>= 7
        out.append(v)
    return bytes(out)


def morton(q):
    r = np.zeros(len(q), np.int64)
    for bit in range(10):
        for a in range(3): r |= ((q[:, a] >> bit) & 1) << (3 * bit + a)
    return r


def encode(S):
    b = lambda k: base64.b64decode(S[k])
    p = np.frombuffer(b('p'), '<u2').reshape(-1, 3).astype(np.int64); I = np.frombuffer(b('i'), '<u2').reshape(-1, 3).astype(np.int64); n = len(p)
    c = np.frombuffer(b('c'), 'u1').reshape(-1, 3); j = np.frombuffer(b('j'), 'u1').reshape(-1, 4); w = np.frombuffer(b('w'), 'u1').reshape(-1, 4)
    k = np.frombuffer(b('k'), 'u1') if S.get('k') else np.zeros(n, 'u1')
    pq = np.round(p * ((1 << BITS) - 1) / 65535).astype(np.int64)
    I = I[np.argsort(morton(pq[I].mean(1).astype(np.int64) >> (BITS - 10)), kind='stable')]
    seen = np.full(n, -1); order = []
    for t in I.ravel():
        if seen[t] < 0: seen[t] = len(order); order.append(t)
    for v in range(n):
        if seen[v] < 0: seen[v] = len(order); order.append(v)
    order = np.array(order); fl = seen[I].ravel(); codes = []; hw = -1
    for v in fl: codes.append(hw + 1 - v); hw = max(hw, v)
    d = np.diff(np.vstack([[0, 0, 0], pq[order]]), axis=0).T.ravel(); zz = np.where(d < 0, -2 * d - 1, 2 * d)
    hd_ = dict(nv=n, nt=len(I), bits=BITS, lo=S['lo'], hi=S['hi'], ref=S.get('ref'), bones=S['bones']); fx = b''
    if S.get('fu') and S.get('fw'):   # (RS-960 a face texture's coordinates (u, v: u16, by planes, low bytes then high) and weights (u8))
        fu = np.frombuffer(b('fu'), '<u2').reshape(-1, 2)[order]; fw = np.frombuffer(b('fw'), 'u1')[order]; hd_['fx'] = 1
        fx = b''.join(np.stack([fu[:, q] & 255, fu[:, q] >> 8]).astype('u1').tobytes() for q in (0, 1)) + fw.tobytes()
    head = json.dumps(hd_, separators=(',', ':')).encode()
    blob = struct.pack('<I', len(head)) + head + varint(codes) + varint(zz) + b''.join(a[order].T.copy().tobytes() for a in (c, j, w, k.reshape(-1, 1))) + fx
    cz = zlib.compressobj(9, zlib.DEFLATED, -15, 9); dd = cz.compress(blob) + cz.flush()
    return base64.b64encode(dd).decode()


raw = open(F, 'rb').read(); assert b'\r\r' not in raw, 'the html has CR CR line ends: repair it first'
s = raw.decode('utf8'); crlf = '\r\n' in s; s = s.replace('\r\n', '\n'); size0 = len(raw)


def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:120], s.count(a)); s = s.replace(a, b)


if B0 not in s:   # once: the block's place, the hooks in the humanoid builder, skfKit taking decoded arrays
    rep("const MFL = skfKit(MFL_PARTS,", B0 + '\n' + B1 + '\n' + "const MFL = skfKit(MFL_PARTS,")
    rep("    if (!geo){ const b64 = s=>{ const r = atob(s),", "    if (!geo){ const b64 = s=>{ if (typeof s!=='string') return s; const r = atob(s),")
    rep("|| !!o.dbn || !!o.orc || !!o.mfl, wD = !!o.dwf || wQ, FG = o.orc ? ORC : ",
        "|| !!o.dbn || !!o.orc || !!o.mfl || !!mobKit(o.mobk), wD = !!o.dwf || wQ, FG = mobKit(o.mobk) ? mobKit(o.mobk) : o.orc ? ORC : ")
    rep("q.rotation.y = o.orc || o.mfl || o.tfx!=null ? 0 : s*0.16;", "q.rotation.y = o.orc || o.mfl || o.tfx!=null || o.mobk ? 0 : s*0.16;")
    rep("  if (o.orc || o.mfl || (o.tfx!=null && TFX[o.tfx])){ const R = (o.orc ? ORC : o.mfl ? MFL : TFX[o.tfx]).rig,",
        "  if (o.orc || o.mfl || (o.tfx!=null && TFX[o.tfx]) || mobKit(o.mobk)){ const R = (mobKit(o.mobk) || (o.orc ? ORC : o.mfl ? MFL : TFX[o.tfx])).rig,")
    rep("  if (o.orc || o.mfl || (o.tfx!=null && TFX[o.tfx])) try{ (o.orc ? ORC : o.mfl ? MFL : TFX[o.tfx]).skin(root, rig, mats, o); }",
        "  if (o.orc || o.mfl || (o.tfx!=null && TFX[o.tfx]) || mobKit(o.mobk)) try{ (mobKit(o.mobk) || (o.orc ? ORC : o.mfl ? MFL : TFX[o.tfx])).skin(root, rig, mats, o); }")

if 'rig.mobk = o.mobk' not in s:   # once: the weapon in the kit's own fist, the shield toward the wrist and the hand folded behind it
    rep("    rig.neck.position.set(...R.neck); rig.head.position.y = 0; }\n",
        "    rig.neck.position.set(...R.neck); rig.head.position.y = 0; }\n"
        "  if (mobKit(o.mobk)){ const K = mobKit(o.mobk).rig, A0 = rig.arms[0], A1 = rig.arms[1]; rig.mobk = o.mobk; root.updateMatrixWorld(true);   /* (RS-956) an image-to-3D figure's weapon sits in its own fist (K.grip, from the wrist), not the generic hand's; its shield nearer the wrist, so the long hand folds behind it */\n"
        "    if (K.grip && rig.weapon){ let q = rig.weapon; while (q.parent && q.parent!==A0.hand) q = q.parent; if (q.parent===A0.hand){ const g0 = m3dGrip(b); q.position.x += K.grip[0] - g0[0]; q.position.y += K.grip[1] - g0[1]; q.position.z += K.grip[2] - g0[2]; } }\n"
        "    if (rig.shield){ A1.el.updateWorldMatrix(true, true); rig.shield.position.addScaledVector(A1.el.worldToLocal(A1.hand.getWorldPosition(new T.Vector3())), 0.25); } }\n")
    rep("  if (!r.shield && !r.twoHand) Lf.el.rotation.x -= Math.max(0, sw)*0.38*moving;\n",
        "  if (!r.shield && !r.twoHand) Lf.el.rotation.x -= Math.max(0, sw)*0.38*moving;\n"
        "  if (r.mobk && Lf.hand) Lf.hand.rotation.z = r.shield && !r.sheathed ? -1.5 : 0;   /* (RS-956: an image-to-3D figure's long open hand folded at the wrist behind its raised shield) */\n")

if 'mobkFaceSh(sh, MOBK_FACE' not in s:   # once (RS-960): a kit's face texture - its coordinates on the geometry, its material, and the rim shader that draws it
    rep("geo.setIndex(new T.BufferAttribute(new Uint16Array(b64(S.i).buffer), 1));\n      geo.computeVertexNormals(); m3dUV(geo, 16);",
        "geo.setIndex(new T.BufferAttribute(new Uint16Array(b64(S.i).buffer), 1));\n      if (S.fu && S.fw && S.fu.length===n*2 && S.fw.length===n){ geo.setAttribute('faceUv', new T.BufferAttribute(S.fu, 2, true)); geo.setAttribute('faceW', new T.BufferAttribute(S.fw, 1, true)); }   /* (RS-960: a kit's face texture, see mobkFace) */\n      geo.computeVertexNormals(); m3dUV(geo, 16);")
    rep("const m = new T.SkinnedMesh(g1, m3dMat(mats, '#ffffff', 'skin', true));",
        "let fm = null; if (g1.attributes.faceUv && typeof mobkFaceMat==='function') try{ fm = mobkFaceMat(mats, RIG); }catch(e){ console.warn(e); }\n    const m = new T.SkinnedMesh(g1, fm || m3dMat(mats, '#ffffff', 'skin', true));")
    rep("  m.customProgramCacheKey = ()=>m.userData.kind==='skin' ? 'm3drimskin' : 'm3drim';\n  m.userData.rim = true;\n",
        "  m.customProgramCacheKey = ()=>m.userData.kind==='skin' ? 'm3drimskin' : 'm3drim';\n  m.userData.rim = true;\n"
        "  const fF = m.userData.face && typeof MOBK_FACE!=='undefined' ? MOBK_FACE[m.userData.face] : null;   /* (RS-960: an image-to-3D kit's face texture, drawn by the same shader in every copy of its material) */\n"
        "  if (fF){ const r0 = m.onBeforeCompile; m.onBeforeCompile = sh=>{ r0(sh); mobkFaceSh(sh, MOBK_FACE[m.userData.face]); }; m.customProgramCacheKey = ()=>'m3drimskinface'; }\n")

if 'm3dPoseMkWings(r, t,' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (RS-961): a kit's wings on four bones of their own (skfKit's extra.more), its own wings and tail in place of the generic ones, and their pose
    rep("    for (const s of [-1, 1]) host.push((extra && extra(rig, s)) || rig.torsoIn);\n",
        "    for (const s of [-1, 1]) host.push((extra && extra(rig, s)) || rig.torsoIn);\n    if (extra && extra.more) for (const h of extra.more(rig)) host.push(h);   /* (RS-961: more bones of the creature's own - a winged kit's wings) */\n")
    rep("  if (o.wings){\n    const wm = m3dMat(mats, o.wingCol", "  if (o.wings && !(mobKit(o.mobk) && mobKit(o.mobk).rig.wing)){   /* (RS-961: a kit with wings of its own wears them) */\n    const wm = m3dMat(mats, o.wingCol")
    rep("  if (o.tail){\n    const tm = m3dMat(mats, o.tailCol", "  if (o.tail && !(mobKit(o.mobk) && mobKit(o.mobk).rig.tail)){   /* (RS-961: and a kit's own tail) */\n    const tm = m3dMat(mats, o.tailCol")
    rep("  if (r.wings) r.wings.forEach(W=>{ W.w.rotation.y = W.s*(-0.5 + Math.sin(t*(e.lift ? 7 : 2.5))*0.35); });\n",
        "  if (r.wings) r.wings.forEach(W=>{ W.w.rotation.y = W.s*(-0.5 + Math.sin(t*(e.lift ? 7 : 2.5))*0.35); });\n  if (r.mkWings) m3dPoseMkWings(r, t, moving, wind, strike, e);\n")

mobs = json.load(open(os.path.join(HERE, 'mobs.json')))
FACE_PX, FACE_KB = 256, 25
args = sys.argv[1:]
drop = [a[7:] for a in args if a.startswith('--drop=')]   # (--drop=<kit>: take a kit out)
only = '--list' in args                                   # (--list: the block and its list of kits only)
names = [a for a in args if not a.startswith('--')] or (None if drop or only else [n for n in mobs if not n.startswith('_') and os.path.exists(os.path.join(HERE, 'out', n + '.json'))])
os.makedirs(MODELS, exist_ok=True)


def kit_file(kit, b64, rig):   # (one ASCII line, LF: the script that hands the kit to the game)
    assert re.match(r'^\w+$', kit) and re.match(r'^[A-Za-z0-9+/=]*$', b64)
    txt = "mobkLoaded('%s','%s',%s);\n" % (kit, b64, rig)
    assert all(ord(c) < 128 for c in txt) and '\r' not in txt
    open(os.path.join(MODELS, kit + '.js'), 'w', encoding='ascii', newline='\n').write(txt)


i0 = s.index(B0); i1 = s.index(B1); blk = s[i0:i1]
if 'const MOBK_PARTS = {\n' in blk:   # (a block from before RS-959 holds the kits: moved out to models/ as they are, byte for byte)
    parts = re.findall(r"^  (\w+): mobkData\('([^']*)'\),$", blk, re.M)
    r0 = blk.index('const MOBK_RIGS = {'); rigs = dict(re.findall(r"^  (\w+): (\{.*\}),$", blk[r0:blk.index('\n};', r0)], re.M))
    for k, b in parts: kit_file(k, b, rigs[k]); print(k, 'moved to models/')
for k in drop:
    f = os.path.join(MODELS, k + '.js')
    if os.path.exists(f): os.remove(f); print(k, 'dropped')
for n in names or []:
    d = json.load(open(os.path.join(HERE, 'out', n + '.json'))); kit = mobs.get(n, {}).get('kit', n)
    b = encode(d['skin']); rg = dict(d['rig']); ft = os.path.join(HERE, 'out', n + '_facetex.png'); fj = ''
    if d['skin'].get('fu') and os.path.exists(ft):   # (RS-960 the face texture: the picture's crop, FACE_PX square, as a JPEG under FACE_KB)
        from PIL import Image
        im = Image.open(ft).convert('RGB').resize((FACE_PX, FACE_PX), Image.LANCZOS)
        for qu in (88, 82, 76, 70, 62, 55):
            bio = io.BytesIO(); im.save(bio, 'JPEG', quality=qu, optimize=True, progressive=False, subsampling=0 if qu >= 76 else 2)
            if (bio.tell() + 2) // 3 * 4 <= FACE_KB * 1024: break   # (its base64 under FACE_KB)
        rg['face'] = fj = base64.b64encode(bio.getvalue()).decode()
    kit_file(kit, b, json.dumps(rg, separators=(',', ':')))
    print(kit, 'packed', len(b), 'bytes', ('face %d px q%d %d bytes' % (FACE_PX, qu, len(fj))) if fj else '')
kits = sorted(f[:-3] for f in os.listdir(MODELS) if f.endswith('.js') and re.match(r'^\w+\.js$', f))
hsh = {k: hashlib.sha1(open(os.path.join(MODELS, k + '.js'), 'rb').read()).hexdigest()[:8] for k in kits}
new = (B0 + '\nconst MOBK_LIST = {   /* (the kits in models/, each with a hash of its file) */\n' + ''.join("  %s:'%s',\n" % (k, hsh[k]) for k in kits) + '};\n' + CODE)
s = s[:i0] + new + s[i1:]
out = (s.replace('\n', '\r\n') if crlf else s).encode('utf8')
assert b'\r\r' not in out
open(F, 'wb').write(out); print('html', size0, '->', len(out), 'bytes;', len(kits), 'kits in models/,', sum(os.path.getsize(os.path.join(MODELS, k + '.js')) for k in kits), 'bytes')
