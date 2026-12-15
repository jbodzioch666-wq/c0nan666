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
    for (let i=0;i<n;i++){ if (k && k[i]===1 && !d.all && !(d.warmL && L(c[i*3], c[i*3+1], c[i*3+2]) < d.warmL)) continue; if (sk){ let t = 0; for (let q=0;q<4;q++) if (sk.has(S.j[i*4 + q])) t += S.w[i*4 + q]; if (t > 127) continue; } const r = c[i*3], g = c[i*3+1], b = c[i*3+2], mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx < 1e-4) continue; const sat = (mx - mn)/mx; let a, wk = 1; if (d.warm && r > b*1.12 && g > b*1.02 && sat > d.warm){ if (!d.warmL) continue; wk = 1 - Math.max(0, Math.min(1, (L(r, g, b) - d.warmL*0.5)/(d.warmL*0.5))); if (!(wk > 0)) continue; }   /* (RS-976 d.warmL: only warm points at least this bright are kept - a skin's light; the dark warm browns of a black-brown robe and hood were kept undyed in patches, blotching the dyed robe) */   /* (d.warm: warm points - skin, lips, a face's shadows - kept from a grey dye, which otherwise darkened a hooded face's shadows with the robe) */
      if (d.grey){ a = Math.max(0, Math.min(1, (s0 - sat)/(s0*0.4))); if (d.vmax) a *= Math.max(0, Math.min(1, (d.vmax - L(r, g, b))/(d.vmax*0.3))); }
      else { if (sat < s0*0.6) continue; let hh = mx===mn ? 0 : mx===r ? 60*(((g - b)/(mx - mn)) % 6) : mx===g ? 60*((b - r)/(mx - mn) + 2) : 60*((r - g)/(mx - mn) + 4); if (hh < 0) hh += 360;
        const dh = Math.abs(((hh - h0 + 540) % 360) - 180); a = Math.max(0, Math.min(1, (hw - dh)/(hw*0.35))) * Math.max(0, Math.min(1, (sat - s0*0.6)/(s0*0.4))); }
      a *= wk; if (!(a > 0)) continue; A[i] = a; m += a*L(r, g, b); ma += a; }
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
function mobkFaceMat(mats, R, kind){ if (!R || !R.fk || !mobkFace(R.fk)) return null; const k = 'mobkface|' + R.fk + (kind ? '|' + kind : ''); if (mats[k]) return mats[k];
  const c = m3dMat(mats, '#ffffff', kind || 'skin', true).clone(); c.userData.face = R.fk; m3dRimify(c); return (mats[k] = c); }
function mobKit(n){
  if (!n || typeof n!=='string') return null; if (MOBK[n]) return MOBK[n];
  if (!MOBK_RIGS[n]){ if (MOBK_LIST[n]!==undefined) mobkLoad(n); return null; }   /* (not here yet: asked for, and the figure is built without it for now) */
  const R = MOBK_RIGS[n]; if (R.face && !R.fk) R.fk = n;
  const ex = (rig, s)=>{ if (s < 0){ if (!R.cape) return null; const g = new THREE.Group(); g.position.set(...R.cape); rig.hips.add(g); rig.mkCape = g; return g; }   /* (RS-976: a kit's cape on bone 15, hung from the hips at its top's middle (R.cape, tools/mob3d/cape.py) - standing it moves with the hips as before; dead, mobkCapeFlat lays it down) */
    if (!R.tail) return null; const g = new THREE.Group(); g.position.set(...R.tail); rig.hips.add(g); rig.tfxTail = g; return g; };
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
/* (RS-962) four-legged beasts by image-to-3D (tools/mob3d/qrig.py): one skinned body (rig.beast) on the joints the sculpted beasts are
   posed by - the body (its pivot mid-spine), the chest bending from it, neck, head, four legs of shoulder or hip, elbow or stifle, wrist
   or hock and paw, and a chain of tail joints. The old figure (m3dWolf / m3dQuad, from the same portrait without its kit) is built for
   its gait, bite, pounce and its size: the kit is sized to the old figure's height, its bones hang from joints laid out where the kit's
   own are, and the old figure's animation drives them; the death chain (m3dChainMakeQuad) lies it down as it did the old one. Until the
   kit has loaded the old figure is the stand-in (mobkNote/mobkSwap as for the people) */
const MOBK_BGEO = {};
const FUR_PALE_FLOOR = 0.9, FUR_PALE_DARK = 0.12;   /* (RS-975: a pale coat (the polar bear, the winter wolf) no darker than this share of its colour: the brown bear's dark eye patches and muzzle shading came through as grey patches on a white face; FUR_PALE_DARK: the kept class (eyes, nose, pads) on a pale coat keeps only points darker than this share of the coat's mean - the brown bear's wide eye patches had been classed with the eyes and stayed grey-brown) */
function mobkBeastGeo(n, o){
  const S = MOBK_PARTS[n] && MOBK_PARTS[n].skin; if (!S) return null; const T = THREE, fur = o && o.mobFur, key = n + '|' + MOBK_PAINT.key(o || {}) + (fur ? '|f' + fur + (o.mobBelly ? '/' + o.mobBelly : '') : ''); if (MOBK_BGEO[key]) return MOBK_BGEO[key];
  let base = MOBK_BGEO[n + '|'];
  if (!base){ const b64 = s=>{ if (typeof s!=='string') return s; const r = atob(s), u = new Uint8Array(r.length); for (let i=0;i<r.length;i++) u[i] = r.charCodeAt(i); return u; }, lin = v=>{ v /= 255; return v <= 0.04045 ? v/12.92 : Math.pow((v + 0.055)/1.055, 2.4); };
    const q = new Uint16Array(b64(S.p).buffer), c = b64(S.c), nv = q.length/3, pos = new Float32Array(nv*3), col = new Float32Array(nv*3);
    for (let i=0;i<nv;i++) for (let k=0;k<3;k++){ pos[i*3+k] = S.lo[k] + q[i*3+k]/65535*(S.hi[k] - S.lo[k]); col[i*3+k] = lin(c[i*3+k])*1.12; }
    base = new T.BufferGeometry(); base.setAttribute('position', new T.BufferAttribute(pos, 3)); base.setAttribute('color', new T.BufferAttribute(col, 3));
    base.setAttribute('skinIndex', new T.BufferAttribute(b64(S.j), 4)); base.setAttribute('skinWeight', new T.BufferAttribute(b64(S.w), 4, true)); base.setIndex(new T.BufferAttribute(new Uint16Array(b64(S.i).buffer), 1));
    base.computeVertexNormals(); m3dUV(base, 16); base.computeBoundingBox(); base.computeBoundingSphere(); MOBK_BGEO[n + '|'] = base; }
  if (!MOBK_PAINT.key(o || {}).replace(/\|/g, '') && !fur) return base;
  const g = new T.BufferGeometry(); for (const k in base.attributes) if (k!=='color') g.setAttribute(k, base.attributes[k]); g.setIndex(base.index); g.boundingBox = base.boundingBox; g.boundingSphere = base.boundingSphere;
  const c = base.attributes.color.array.slice(); MOBK_PAINT.paint(o || {}, S, c);
  if (fur){ /* (o.mobFur: the coat recoloured - the fur class (1) takes the colour, each point keeping its light and dark against the coat's mean, a third of its own hue kept; the nose, lips, eyes and pads (class 0) as they were) */ const q = new T.Color(fur), L = (a, b, d)=>0.2126*a + 0.7152*b + 0.0722*d, k = S.k, n = c.length/3; let m = 0, cnt = 0;
    for (let i=0;i<n;i++) if (!k || k[i]===1){ m += L(c[i*3], c[i*3+1], c[i*3+2]); cnt++; } m = Math.max(0.004, m/Math.max(1, cnt)); if (!(T.ColorManagement && T.ColorManagement.enabled)) q.convertSRGBToLinear();   /* (the hide's colours are linear: the coat's hex too, the game keeps colour management off) */ const lq = Math.max(0.004, L(q.r, q.g, q.b)), qa = [q.r, q.g, q.b];
    let qb = null, lb = 0; if (o.mobBelly){ qb = new T.Color(o.mobBelly); if (!(T.ColorManagement && T.ColorManagement.enabled)) qb.convertSRGBToLinear(); lb = Math.max(0.004, L(qb.r, qb.g, qb.b)); qb = [qb.r, qb.g, qb.b]; }   /* (RS-964 o.mobBelly: a second colour for the pale underside - a dragon's belly plates: points paler and greyer than the coat take it, by how much) */
    const ss = (a, b, x)=>{ const t = Math.max(0, Math.min(1, (x - a)/(b - a))); return t*t*(3 - 2*t); };
    for (let i=0;i<n;i++){ if (k && k[i]!==1 && !(lq > 0.5 && L(c[i*3], c[i*3+1], c[i*3+2]) > FUR_PALE_DARK*m)) continue; const l = L(c[i*3], c[i*3+1], c[i*3+2]), f = Math.min(2.2, Math.max(lq > 0.5 ? FUR_PALE_FLOOR : 0, Math.pow(l/m, lq > 0.5 ? 0.55 : 0.85))); let pb = 0, fb = 1;
      if (qb){ const g0 = Math.pow(Math.max(0, c[i*3]), 0.4545), g1 = Math.pow(Math.max(0, c[i*3+1]), 0.4545), g2 = Math.pow(Math.max(0, c[i*3+2]), 0.4545), mx = Math.max(g0, g1, g2, 1e-3), sat = (mx - Math.min(g0, g1, g2))/mx; pb = ss(0.34, 0.22, sat)*ss(1.4, 2.6, l/m); fb = Math.min(1.5, Math.pow(l/(m*3.2), 0.5)); }
      for (let j=0;j<3;j++){ const own = l > 1e-4 ? c[i*3+j]/l*lq*f : 0, a = qb ? (qa[j]*f)*0.94 + own*0.06 : (qa[j]*f)*0.72 + own*0.28;   /* (a recoloured dragon keeps less of the red's hue: a white one came out pink) */ c[i*3+j] = Math.min(1.2, pb > 0 ? a + ((qb[j]*fb)*0.8 + (l > 1e-4 ? c[i*3+j]/l*lb*fb : 0)*0.2 - a)*pb : a); } } }
  g.setAttribute('color', new T.BufferAttribute(c, 3)); return (MOBK_BGEO[key] = g);
}
/* RS-967 a kit's own eyes (o.kitEye): on each side of the head its pale facial disc (E.disc, an owl's) and the iris-coloured points inside
   it - the eye their middle, its size theirs, facing the way the disc faces; without a disc, the iris points alone. A side the picture
   never saw (Pixal3D's guess: a few points facing wrong) takes the other's, mirrored across the head's middle. Once a kit; null if
   neither side has one */
function mobkEyeSpots(n, geo, E){ const R = MOBK_RIGS[n]; if (!R) return null; if (R._eyeSp !== undefined) return R._eyeSp;
  const P = geo.attributes.position, C = geo.attributes.color, N = geo.attributes.normal, J = geo.attributes.skinIndex, W = geo.attributes.skinWeight; if (!P || !C || !N || !J) return (R._eyeSp = null);
  const H = R.H || 1, hb = 3, at = i=>[P.getX(i), P.getY(i), P.getZ(i)], dd = (i, c)=>Math.hypot(P.getX(i) - c[0], P.getY(i) - c[1], P.getZ(i) - c[2]);
  const med = (L, q)=>{ const v = L.map(i=>at(i)[q]).sort((x, y)=>x - y); return v[v.length >> 1]; }, mean = L=>[0, 1, 2].map(q=>L.reduce((s_, i)=>s_ + at(i)[q], 0)/L.length);
  const core = (L, near)=>{ let c = [0, 1, 2].map(q=>med(L, q)); for (let it=0;it<2;it++){ const K = L.filter(i=>dd(i, c) < near*H); if (K.length < 3) break; L = K; c = mean(L); } return [L, c]; };
  let mx = 0, nh = 0; for (let i=0;i<P.count;i++) if (J.getX(i)===hb && W.getX(i) > 0.5){ mx += P.getX(i); nh++; } if (!nh) return (R._eyeSp = null); mx /= nh;
  const D = [[], []], O = [[], []], rg = E.ratio || 2.6;
  for (let i=0;i<P.count;i++){ if (J.getX(i)!==hb || W.getX(i) < 0.5) continue; const r = C.getX(i), g = C.getY(i), b = C.getZ(i), sd = P.getX(i) < mx ? 0 : 1, mn = Math.min(r, g, b), mxc = Math.max(r, g, b);
    if (E.disc && mn > (E.light || 0.45) && mxc - mn < (E.grey || 0.28)*mxc) D[sd].push(i); if (r > 0.12 && r > rg*g && b < 0.5*g + 0.02) O[sd].push(i); }
  const out = [null, null], mn_ = E.min || 4;
  for (let s=0;s<2;s++){ let c = null, L = null, nL = null;
    if (E.disc && D[s].length >= mn_){ const [Ld, cd] = core(D[s], E.near || 0.1); nL = Ld; const Oi = O[s].filter(i=>dd(i, cd) < (E.eyeNear || 0.07)*H); if (Oi.length >= 3){ [L, c] = core(Oi, 0.03); } else c = cd; }
    else if (!E.disc && O[s].length >= mn_){ [L, c] = core(O[s], E.near || 0.04); nL = L; }
    if (!c) continue; const nn = [0, 0, 0]; for (const i of nL){ nn[0] += N.getX(i); nn[1] += N.getY(i); nn[2] += N.getZ(i); } nn[1] *= (E.tiltK == null ? 0.4 : E.tiltK); const nl = Math.hypot(...nn) || 1;
    const ds = (L || []).map(i=>dd(i, c)).sort((x, y)=>x - y), r75 = ds.length ? ds[Math.floor(ds.length*0.75)]*(E.grow || 1.4) : (E.r || 0.02)*H;
    out[s] = { p:c, r:Math.min((E.rMax || 0.04)*H, Math.max((E.rMin || 0.016)*H, r75)), n:nn.map(v=>v/nl), k:(L || nL).length, own:!!L }; }
  if (!out[0] && !out[1]) return (R._eyeSp = null);
  if (out[0] && out[1] && out[0].own && out[1].own && Math.abs(out[0].p[1] - out[1].p[1]) > (E.dy || 0.05)*H){   /* (two eyes at different heights: the weaker side looked again in the other's band, and else mirrored) */
    const g_ = (E.disc ? D[0].length >= D[1].length : out[0].k >= out[1].k) ? 0 : 1, s = 1 - g_, G_ = out[g_], xm_ = Array.isArray(R.nose) ? R.nose[0] : mx, Ob = O[s].filter(i=>Math.abs(P.getY(i) - G_.p[1]) < (E.dyB || 0.03)*H && Math.abs(P.getZ(i) - G_.p[2]) < 0.1*H && Math.abs(P.getX(i) - xm_) < Math.abs(G_.p[0] - xm_)*(E.xK || 1.0));
    if (Ob.length >= 3){ const [L, c] = core(Ob, 0.03), ds = L.map(i=>dd(i, c)).sort((x, y)=>x - y); out[s] = { p:[c[0], G_.p[1], c[2]], r:G_.r, n:[-G_.n[0], G_.n[1], G_.n[2]], k:L.length, own:true, band:true }; }   /* (level with the other) */ else out[s] = null; }
  for (let s=0;s<2;s++) if (!out[s] || (!out[s].own && out[1 - s] && out[1 - s].own)){ const G_ = out[1 - s], xm = Array.isArray(R.nose) ? R.nose[0] : mx; out[s] = { p:[2*xm - G_.p[0], G_.p[1], G_.p[2]], r:G_.r, n:[-G_.n[0], G_.n[1], G_.n[2]], k:G_.k, mirrored:true }; }
  return (R._eyeSp = out); }
/* (RS-975) a beast kit's own painted eyes, for its lit beads (o.mobEyes: the hellhound, the giant rat): qrig.py's rig.eyes is the darkest
   small patch on the face, and on the wolf it fell on the bridge of the muzzle (0.057 H behind the nose, 0.024 H apart), on the rat out on
   the cheeks level with the nose - the beads sat forward on the muzzle, not on the eyes. Looked for again on the kit's own colours (before
   a coat's recolour): head points between E.z0 and E.z1 of the way back from the nose to the head joint, above the nose's line by E.up of
   that length (and below E.up1 of it) and off the head's middle by E.x0 of it, each side's darkest E.q of them, pulled to their densest core; a side whose core
   is off the other's height or depth by E.dz of the length takes the other's mirrored. E.bones: the lead bones looked at (the head, 3; the
   giant rat's eyes sit behind its head bone's reach, led by the neck, 2). Once a kit; null when neither side has one */
function mobkDarkEyes(n, E){ const R = MOBK_RIGS[n]; E = E || {}; if (!R || !Array.isArray(R.nose) || !Array.isArray(R.head)) return null; if (R._dkEye !== undefined) return R._dkEye;
  const g = mobkBeastGeo(n, {}); if (!g) return (R._dkEye = null); const P = g.attributes.position, C = g.attributes.color, J = g.attributes.skinIndex, W = g.attributes.skinWeight;
  const nz = R.nose, hz = R.head, Lz = Math.hypot(nz[1] - hz[1], nz[2] - hz[2]) || 0.1, dz = (nz[2] - hz[2])/Lz, dy = (nz[1] - hz[1])/Lz, xm = nz[0];
  const z0 = E.z0 == null ? 0.35 : E.z0, z1 = E.z1 == null ? 1.0 : E.z1, up = E.up == null ? 0.15 : E.up, x0 = E.x0 == null ? 0.12 : E.x0, q = E.q || 0.04, S = [[], []];
  for (let i=0;i<P.count;i++){ if (!(E.bones || [3]).includes(J.getX(i)) || W.getX(i) < 0.5) continue; const ry = P.getY(i) - nz[1], rz = P.getZ(i) - nz[2], back = -(ry*dy + rz*dz)/Lz, h = (ry*dz - rz*dy)/Lz, ax = Math.abs(P.getX(i) - xm)/Lz;
    if (back < z0 || back > z1 || h < up || h > (E.up1 || 9) || ax < x0) continue; S[P.getX(i) < xm ? 0 : 1].push([0.2126*C.getX(i) + 0.7152*C.getY(i) + 0.0722*C.getZ(i), i]); }
  const at = i=>[P.getX(i), P.getY(i), P.getZ(i)], out = [null, null];
  for (let s=0;s<2;s++){ const A = S[s].sort((a, b)=>a[0] - b[0]); if (A.length < 12) continue; let L = A.slice(0, Math.max(6, Math.floor(A.length*q))).map(a=>a[1]);
    let c = [0, 1, 2].map(k=>L.map(i=>at(i)[k]).sort((a, b)=>a - b)[L.length >> 1]);
    for (let it=0;it<3;it++){ const K = L.filter(i=>Math.hypot(...at(i).map((v, k)=>v - c[k])) < (E.r || 0.12)*Lz); if (K.length < 3) break; L = K; c = [0, 1, 2].map(k=>L.reduce((t, i)=>t + at(i)[k], 0)/L.length); }
    out[s] = { p:c, k:L.length, lum:L.reduce((t, i)=>t + C.getX(i), 0)/L.length }; }
  if (!out[0] && !out[1]) return (R._dkEye = null);
  if (out[0] && out[1] && (Math.abs(out[0].p[1] - out[1].p[1]) > (E.dz || 0.12)*Lz || Math.abs(out[0].p[2] - out[1].p[2]) > (E.dz || 0.12)*Lz)) out[out[0].lum <= out[1].lum ? 1 : 0] = null;   /* (the far side is Pixal3D's guess: the darker, the picture's side, kept) */
  for (let s=0;s<2;s++) if (!out[s]){ const G_ = out[1 - s]; out[s] = { p:[2*xm - G_.p[0], G_.p[1], G_.p[2]], k:G_.k, mirrored:true }; }
  return (R._dkEye = out.map(o_=>o_.p)); }
function m3dBeastKit(o, form){
  const n = o && o.mobk, R = n ? MOBK_RIGS[n] : null; if (!n) return null;
  if (!R){ if (MOBK_LIST[n]!==undefined) mobkLoad(n); return null; }   /* (not here yet: the old figure stands in) */
  if (!R.beast || !Array.isArray(R.legs) || R.legs.length!==4) return null;
  const T = THREE, o2 = Object.assign({}, o); delete o2.mobk; delete o2.mobTint; delete o2.mobSkin;
  const dr = form==='dragon', old = dr ? m3dDragon(o2) : m3dBeast(o2), om = M3D.meta.get(old); if (!om || !om.anim || !om.rig) return null;
  const geo = MOBK_PARTS[n] && MOBK_PARTS[n].skin && MOBK_PARTS[n].skin.fu ? mobkBirdGeo(n, o) : mobkBeastGeo(n, o); if (!geo) return null;   /* (RS-967: a beast with a face texture - its head from the picture, as the people's faces - takes its coordinates as a bird's) */
  let tgt = o.kitH || om.height; if (R.Hb && !o.kitH){ /* (RS-964: a winged kit stands as tall as the old figure's body, its wings left out of both: an old dragon's height is its body's or six tenths of its length, whichever is more) */
    const W = ((om.rig.wings || []).map(w=>w.w || w.g).filter(Boolean)).map(w=>[w, w.parent]); W.forEach(([w, p])=>p.remove(w)); old.updateMatrixWorld(true); const bx = new T.Box3(); old.traverse(q=>{ if (q.isMesh && !q.isSprite) bx.expandByObject(q, true); }); const bt = bx.max.y;   /* (its meshes only: an ancient's aura is a sprite as tall as it) */ W.forEach(([w, p])=>p.add(w)); if (bt > 0.05) tgt = bt; }
  const k = tgt/Math.max(0.05, R.Hb || R.H), V3_ = a=>new T.Vector3(a[0]*k, a[1]*k, a[2]*k), sub = (a, b)=>[a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mats = {}, root = new T.Group(), rig = { legs:[], ears:[], mobkBeast:n, kitK:k }; if (om.rig.wolf) rig.wolf = true; if (om.rig.quad) rig.quad = om.rig.quad;
  const body = new T.Group(); body.position.copy(V3_(R.mid)); root.add(body); rig.body = body;
  const chest = new T.Group(); body.add(chest); rig.chest = chest;
  const neck = new T.Group(); neck.position.copy(V3_(sub(R.neck, R.mid))); chest.add(neck); rig.neck = neck;
  const head = new T.Group(); head.position.copy(V3_(sub(R.head, R.neck))); neck.add(head); rig.head = head;
  const jaw = new T.Group(); head.add(jaw); rig.jaw = jaw;
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([fx, fz], i)=>{ const P = R.legs[i], hip = new T.Group(), up = new T.Group(), knee = new T.Group(), ank = new T.Group(), paw = new T.Group();
    hip.position.copy(V3_(sub(P[0], R.mid))); (fz > 0 ? chest : body).add(hip); hip.add(up); knee.position.copy(V3_(sub(P[1], P[0]))); up.add(knee);
    ank.position.copy(V3_(sub(P[2], P[1]))); knee.add(ank); paw.position.copy(V3_(sub(P[3], P[2]))); ank.add(paw);
    paw.userData.toe = V3_(sub(P[4], P[3]));
    rig.legs.push({ hip, up, knee, ank, paw, fx, fz, ph:(fx*fz > 0 ? 0 : Math.PI), r0:[0, 0, 0, 0] }); });
  rig.tailJ = []; { let par = body, prev = R.mid; const tp = Array.isArray(R.tail) && R.tail.length > 1 ? R.tail.slice(0, -1) : [[0, R.mid[1], R.mid[2] - R.L*0.45]];
    for (const p of tp){ const j = new T.Group(); j.position.copy(V3_(sub(p, prev))); par.add(j); rig.tailJ.push({ j, x0:0 }); par = j; prev = p; } }
  rig.tail = rig.tailJ[0].j; rig.tilt = 0; rig.hx0 = 0;
  if (dr){ /* (RS-964: a dragon kit wears the old dragon's joint names too, so its walk, breath, bite and wing-beat (DRK's anim) drive it: one neck link, the head with a jaw, each foot flat (a foreleg's on its wrist, a hind leg's on its paw); it dies as a beast does, on its side, wings folded) */
    const E0 = ()=>({ x:0, y:0, z:0 });   /* (plain, as DRK's own: an instance copies its rig field by field, and a THREE.Euler loses its getters) */ rig.legs.forEach(L=>{ L.foot = L.fz > 0 ? L.ank : L.paw; L.r0 = [E0(), E0(), E0(), E0()]; }); rig.tailJ.forEach(x=>{ x.r0 = E0(); });
    rig.necks = [{ J:[neck], rest:[0], restE:[E0()], head, hRest:0, hRest0:E0(), jaw, jRest:0, ph:0 }]; rig.drkKit = om.rig.drk || 'drake';
    if (o.aura){ const sp = new T.Sprite(M3D.glowMat(m3dRgb(o.aura), 0.25)); sp.scale.setScalar(1.3*tgt/Math.max(0.05, om.height)); sp.position.y = 0.3*tgt/Math.max(0.05, om.height); root.add(sp); } }
  if (Array.isArray(R.wings) && R.wings.length===2){ /* (RS-964: a winged beast's wings - the manticore's - each on two bones of its own, root to wrist and wrist to tip, hung from the chest where the kit's own are; posed by mobkBeastWings, not the old figure's flap) */
    rig.mkBW = R.wings.map((w, i)=>{ const a = new T.Group(), b = new T.Group(); a.position.copy(V3_(sub(w[0], R.mid))); chest.add(a); b.position.copy(V3_(sub(w[1], w[0]))); a.add(b); return { a, b, s:i ? 1 : -1 }; });
    rig.mkWingF = o.wingFold || R.wingFold || [0.75, 0.75, 0.5, 0.55]; }
  if (o.breath){ const sp = new T.Sprite(M3D.glowMat(m3dRgb(o.breath), 0.6)); sp.scale.setScalar(0.08*k); sp.position.copy(V3_(sub(R.nose, R.head))); sp.position.y -= 0.03*k; head.add(sp); rig.breath = sp; }
  if (o.crown){ /* (the rat king's crown, on the kit's own crown of the head: the highest of the head bone's points) */ const P = geo.attributes.position, J = geo.attributes.skinIndex, W = geo.attributes.skinWeight; let top = -1e9, cx = 0, cz = 0, cn = 0;
    for (let i=0;i<P.count;i++) if (J.getX(i)===3 && W.getX(i) > 0.6 && P.getY(i) > top) top = P.getY(i);
    for (let i=0;i<P.count;i++) if (J.getX(i)===3 && W.getX(i) > 0.6 && P.getY(i) > top - 0.04*R.H){ cx += P.getX(i); cz += P.getZ(i); cn++; }
    if (cn){ const gm = m3dMat(mats, '#e0b040', 'metal'), cr = new T.Group(), rr = 0.085*R.H*k, band = new T.Mesh(new T.CylinderGeometry(rr, rr*0.9, rr*0.55, 20, 1, true), gm); band.position.y = rr*0.27; cr.add(band);
      for (let i=0;i<6;i++){ const a = i/6*Math.PI*2, sp = new T.Mesh(new T.ConeGeometry(rr*0.22, rr*0.7, 8), gm); sp.position.set(Math.cos(a)*rr*0.92, rr*0.85, Math.sin(a)*rr*0.92); cr.add(sp); }
      cr.position.set(cx/cn*k - head.position.x - neck.position.x - body.position.x, top*k - rr*0.25 - head.position.y - neck.position.y - body.position.y, cz/cn*k - head.position.z - neck.position.z - body.position.z); cr.rotation.x = -0.25; cr.traverse(q=>{ if (q.isMesh) q.castShadow = true; }); head.add(cr); rig.crown = cr; } }
  if (o.mobEyes && o.eyes && Array.isArray(R.eyes) && R.eyes.length===2){ /* (o.mobEyes: eyes that glow or burn red - the hellhound's, the rats' - as the old figure had: small lit beads where the kit's own eyes are, found by qrig.py on the picture's side and mirrored) */
    const ec = new T.Color('rgb(' + o.eyes + ')'), em = new T.MeshStandardMaterial({ color:ec, emissive:ec, emissiveIntensity:1.1, roughness:0.3 }), eg = new T.SphereGeometry(0.009*R.H*k, 12, 8); rig.eyes = [];
    const EP = mobkDarkEyes(n, o.mobEyesAt) || R.eyes;   /* (RS-975: on the kit's painted eyes, not qrig.py's darkest patch) */
    for (const p of EP){ const b = new T.Mesh(eg, em); b.position.copy(V3_(sub(p, R.head))); b.userData.part = 'eye'; head.add(b); rig.eyes.push(b); } mats.eye = em; }
  const EY = o.kitEye ? mobkEyeSpots(n, geo, o.kitEye) : null;
  if (EY){ /* (RS-967 o.kitEye: an eye as the picture's - a glossy iris with a black pupil and a dark rim - on each eye qrig.py found, where Pixal3D's own paint left a dull dot a few vertices wide: the owlbear's) */
    const E = o.kitEye, key = 'kitEye|' + (E.iris || '#e08018'); let em = mats[key];
    if (!em){ const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'), gr = g.createRadialGradient(64, 64, 8, 64, 64, 62); gr.addColorStop(0, '#000'); gr.addColorStop(0.34, '#000'); gr.addColorStop(0.37, E.iris || '#e08018'); gr.addColorStop(0.8, E.iris2 || '#c05a10'); gr.addColorStop(0.9, '#1a1008'); gr.addColorStop(1, '#0a0604'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(50, 46, 7, 0, Math.PI*2); g.fill(); const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace;
      em = mats[key] = new T.MeshStandardMaterial({ map:tx, roughness:0.12, metalness:0, emissive:new T.Color('#ffffff'), emissiveMap:tx, emissiveIntensity:E.glow==null ? 0.25 : E.glow }); }
    const eg = new T.CircleGeometry(1, 28); rig.kitEyes = [];
    for (const S of EY){ const b = new T.Mesh(eg, em), d = new T.Vector3(...S.n); b.scale.setScalar(S.r*k); b.position.copy(V3_(sub(S.p, R.head))).addScaledVector(d, (E.out || 0.006)*R.H*k); b.lookAt(b.position.clone().add(d)); b.userData.part = 'eye'; head.add(b); rig.kitEyes.push(b); } }
  root.updateMatrixWorld(true); rig.y0 = body.position.y;
  const host = [body, chest, neck, head]; for (const L of rig.legs) host.push(L.up, L.knee, L.ank, L.paw); for (let i=0;i<4;i++) host.push((rig.tailJ[i] || rig.tailJ[rig.tailJ.length - 1]).j);
  if (rig.mkBW) for (const W of rig.mkBW) host.push(W.a, W.b);
  const bones = host.map(h=>{ const b = new T.Bone(); h.add(b); return b; }); root.updateMatrixWorld(true);
  let mt = null; if (geo.attributes.faceUv && typeof mobkFaceMat==='function') try{ mt = mobkFaceMat(mats, R, 'fur'); }catch(e){ console.warn(e); }
  if (!mt) mt = m3dMat(mats, '#ffffff', 'fur', true); mt.side = T.DoubleSide;   /* (where the tail was cut from a hock, the hide's inside shows, not the ground behind) */
  const m = new T.SkinnedMesh(geo, mt); m.scale.setScalar(k); m.castShadow = m.receiveShadow = true; m.userData.part = 'mobk'; root.add(m); root.updateMatrixWorld(true);
  m.bind(new T.Skeleton(bones)); rig.skf = m;
  const a0 = om.anim, wolf = !!om.rig.wolf;
  const anim = (r, t, mv, wind, strike, hurt, e)=>{ a0(r, t, mv, wind, strike, hurt, e); if (strike > 0 && !dr) for (const L of r.legs) if (L.fz > 0){ L.up.rotation.x *= 0.55; L.up.rotation.z *= 0.5; L.knee.rotation.x *= 0.7; }   /* (the pounce's forelegs reach a little less: the hide at the shoulder is one piece) */
    if (!wolf && r.tailJ.length > 1){ const y0 = r.tailJ[0].j.rotation.y, x0 = r.tailJ[0].j.rotation.x; for (let i=1;i<r.tailJ.length;i++){ r.tailJ[i].j.rotation.y = y0*0.45 + Math.sin(t*1.6 - i*0.7)*0.06; r.tailJ[i].j.rotation.x = x0*0.3; } }
    if (r.mkBW) mobkBeastWings(r, t, mv, wind, strike, e); };   /* (the sculpted cats and bears swing one tail joint: the kit's chain follows it) */
  const box = new T.Box3().setFromObject(old);
  M3D.meta.set(root, { rig, anim, height: (R.Hb && !o.kitH) || o.kitLow ? om.height : k*R.H,   /* (RS-967 o.kitLow: built kitH tall but sized as the old figure was - a giant mole, long and low, as long as the old one, not stretched to its height) */ beast:dr ? !!om.beast : true, kitOld:{ h:om.height, len:box.max.z - box.min.z } });
  return root;
}
/* (RS-962) a kit beast lying dead: the death chain (m3dChainMakeQuad) throws its body as it did the old figure's, but one skin over the
   legs tears where a leg swings far from how it stood, and a chain that lands it on its back or curled leaves it so - the legs and the
   neck keep a share of the chain's swing, limited, and from 0.25 s to 0.8 s of the fall (the chain's own steps run to about 0.9 s) the whole of it is blended into one pose of its
   own (mobkBeastRest): on its side, the way the chain leans it, legs out along the ground, head down, facing where the chain faced it;
   the hide then set on the floor by its own lowest points (a thinned sample of the skin, as posed) */
/* (RS-964) a kit beast's wings: modelled raised and spread, folded back and down over its back at rest (rig.mkWingF: the inner bone
   lowered by F[0] and swept back by F[1], the outer by F[2] and F[3]), a little sway as it walks; spread as modelled and beating
   through the wind-up and strike and in flight (e.lift); dead >= 0 folds them flat along its flanks (1 the whole fold, a little past the rest's) */
function mobkBeastWings(r, t, mv, wind, strike, e, dead){
  const F = r.mkWingF, D = dead!=null, fly = !D && !!(e && e.lift), k = D ? 0 : fly ? 1 : Math.max(0, Math.min(1, Math.max(wind || 0, strike || 0)*1.6)), f = D ? 1 + 0.25*dead : 1 - k;
  const fl = D ? 0 : fly ? 0.45*Math.sin(t*6) : ((strike || 0)*0.45 - (wind || 0)*0.3)*k, br = D ? 0 : (1 - k)*(mv ? 0.06*Math.sin(t*2) : 0.025*Math.sin(t*1.3));
  for (const W of r.mkBW){ const s = W.s; W.a.rotation.set(0, s*F[1]*f, -s*(F[0]*f + fl + br)); W.b.rotation.set(0, s*F[3]*f, -s*F[2]*f); }
}
function mobkBeastRest(r, side){
  const T = THREE, E = (x, y, z)=>new T.Quaternion().setFromEuler(new T.Euler(x, y, z)), Q = { side };
  Q.legs = r.legs.map(L=>{ const top = L.fx===side; return { up:E(L.fz > 0 ? -0.35 : 0.3, 0, -side*(top ? 0.22 : 0.06)), knee:E(L.fz > 0 ? 0.12 : -0.15, 0, 0), ank:E(L.fz > 0 ? -0.1 : 0.12, 0, 0) }; });
  Q.chest = E(0, -side*0.08, 0); Q.neck = E(0.12, -side*0.3, 0); Q.head = E(0.1, -side*0.22, 0); Q.tail = r.tailJ.map((_, i)=>E(0.08, -side*(i ? 0.12 : 0.2), 0));
  if (r.mobkDragon){ /* (RS-966: a dragon dies in one pose of its own, the same whatever threw it: on its belly, the body low, the legs splayed flat out to its sides (forelegs reaching forward, hind legs back), the long neck stretched forward and down along the ground in a gentle curve, the head flat on it, the tail laid out behind curving the other way; its wings collapse flat on the ground beside it (mobkDragonWings, DRK_KIT.wd.dead). DRK_KIT.dead holds the angles) */
    const D = r.mkDead || DRK_KIT.dead; Q.side = 1; Q.belly = 1; Q.chest = E(0, 0, 0);
    Q.legs = r.legs.map(L=>{ const sx = Math.sign(L.hip.position.x) || L.fx, P = L.fz > 0 ? D.fore : D.hind; return { up:E(P[0], 0, sx*P[1]), knee:E(P[2], 0, sx*(P[4] || 0)), ank:E(P[3], 0, 0) }; });
    Q.neckJ = r.neckJ.map((_, i)=>E(D.neck[i] || 0, D.neckY, 0)); Q.neck = Q.neckJ[0]; Q.head = E(D.head, D.neckY, 0); Q.tail = r.tailJ.map((_, i)=>E(D.tail[i] || 0, D.tailY*(i ? 1 : 0.5), 0)); }
  return Q;
}
function mobkBeastDead(e){
  const r = e.rig, C = e.chain, T = THREE, S = mobkBeastDead, I = S.I || (S.I = new T.Quaternion()), q = S.q || (S.q = new T.Quaternion()), v = S.v || (S.v = new T.Vector3());
  const lim = (o, k, a)=>{ q.copy(o.quaternion); q.slerp(I, k); const w = Math.min(1, Math.abs(q.w)), ang = 2*Math.acos(w); if (ang > a) q.slerp(I, 1 - a/ang); o.quaternion.copy(q); };
  for (const L of r.legs){ lim(L.up, 0.6, 0.55); lim(L.knee, 0.6, 0.5); lim(L.ank, 0.6, 0.5); }
  lim(r.chest, 0.7, 0.2); lim(r.neck, 0.4, 0.5); lim(r.head, 0.4, 0.45); if (r.tail) lim(r.tail, 0.5, 0.45);   /* (the chest's pivot is mid-back on the kit: bent there as far as the old figure's chest, the hide folded in two) */
  const tt = C.t || 0, k0 = Math.max(0, Math.min(1, (tt - 0.25)/0.55)), k = k0*k0*(3 - 2*k0); if (k0 < 1) C.rest = 0;   /* (the chain kept stepping until the pose is whole: it stops once it has lain still a while) */
  if (k > 0){ const b = r.body;
    if (!C.mkRest){ const up = v.set(0, 1, 0).applyQuaternion(b.quaternion), fw = new T.Vector3(0, 0, 1).applyQuaternion(b.quaternion), sd = new T.Vector3(1, 0, 0).applyQuaternion(b.quaternion);
      C.mkRest = mobkBeastRest(r, up.dot(new T.Vector3(0, 1, 0).cross(fw).normalize()) >= 0 ? -1 : 1); C.mkYaw = Math.atan2(fw.x, fw.z); void sd; }   /* (the side it already leans to: up tipped toward its right lies it on its right) */
    const Q = C.mkRest; S.qb = S.qb || new T.Quaternion(); const Dk = r.mkDead || DRK_KIT.dead; S.qb.setFromEuler(new T.Euler(Q.belly && Dk ? Dk.pitch || 0 : 0, C.mkYaw, Q.belly ? (Dk && Dk.roll ? Dk.roll*(mobkSeed(e) % 2 < 1 ? -1 : 1) : 0) : Q.side*Math.PI/2, 'YXZ'));
    b.quaternion.slerp(S.qb, k); if (r.chest) r.chest.quaternion.slerp(Q.chest, k);
    r.legs.forEach((L, i)=>{ L.up.quaternion.slerp(Q.legs[i].up, k); L.knee.quaternion.slerp(Q.legs[i].knee, k); L.ank.quaternion.slerp(Q.legs[i].ank, k); });
    (r.neckJ || [r.neck]).forEach((o, i)=>o.quaternion.slerp((Q.neckJ || [Q.neck])[i], k)); r.head.quaternion.slerp(Q.head, k); r.tailJ.forEach((x, i)=>x.j.quaternion.slerp(Q.tail[i], k));
    if (r.mkDead && r.mkDead.jaw && r.jaw) r.jaw.rotation.x = r.jaw.rotation.x*(1 - k) + CRK_KIT.jaw*r.mkDead.jaw*k; }   /* (RS-975: the croc's jaw let fall slack) */
  if (r.mkBW) mobkBeastWings(r, 0, 0, 0, 0, null, k);
  if (r.hydN){ const kn0 = Math.min(1, tt/0.6), kn = kn0*kn0*(3 - 2*kn0); if (kn > 0) mobkHydraDead(r, kn); }   /* (batch 13: a hydra's five necks laid out on the ground, from the first of the fall: held up, they dug into the floor as it tipped) */
  if (r.dkW){ r.dkSide = C.mkRest ? C.mkRest.side : 1; mobkDragonWings(r, 0, 0, 0, 0, null, k, e); }   /* (RS-964: the wings folded flat along its flanks as it falls) */   /* (RS-965: a dragon's spread out on the ground to its sides) */
  const m = r.skf; if (!m || !m.skeleton) return; e.holder.updateMatrixWorld(true); m.skeleton.update();
  const P = m.geometry.attributes.position, st = S.st || 13, hy = e.holder.matrixWorld.elements[13]; let low = Infinity;
  const U = m.userData; U.lowN = (U.lowN || 0) + 1;
  if (!U.lowIx || U.lowN % 20===1){ const ys = []; for (let i=0;i<P.count;i++){ m.getVertexPosition(i, v); ys.push([v.applyMatrix4(m.matrixWorld).y, i]); } ys.sort((a, b)=>a[0] - b[0]); U.lowIx = ys.slice(0, 48).map(q=>q[1]); }   /* (RS-966: now and then every point, the lowest kept: a stride missed claw and wing tips under the floor) */
  for (let i=0;i<P.count;i+=st){ m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < low) low = v.y; }
  for (const i of U.lowIx){ m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < low) low = v.y; }
  if (r.hydN) for (const H of r.hydN){ const M = H.msh, P2 = M.geometry.attributes.position; M.skeleton.update(); for (let i=0;i<P2.count;i+=st*2){ M.getVertexPosition(i, v); v.applyMatrix4(M.matrixWorld); if (v.y < low) low = v.y; } }   /* (batch 13: and the hydra's necks, kept out of the floor) */
  low -= hy; if (Math.abs(low) > 0.002){ e.root.position.y -= low; C.lift = (C.lift || 0) - low; e.holder.updateMatrixWorld(true); }   /* (down onto the floor as well as up off it: the chain's own lift reads the hide's standing bounds) */
}
/* (batch 15) a swarm's kit beast (one of the hyena pack) laid down before the swarm's scatter throws it: its rig in the kit's own lying pose
   (mobkBeastRest: legs out along the ground, the head and tail down) and the whole figure rolled onto that side, so the box the scatter
   tumbles lands on its flank and comes to rest lying, not standing */
function mobkSwarmLie(S2, rnd){ const r = S2.meta && S2.meta.rig, g = S2.sub; if (r && r.mobkArach && g && typeof mobkArachLie==='function') return mobkArachLie(S2);   /* (RS-983: an arachnid kit lands on its back) */ if (!r || !r.mobkBeast || !g) return; const side = rnd(-1, 1) < 0 ? -1 : 1, Q = mobkBeastRest(r, side);
  r.legs.forEach((L, i)=>{ L.up.quaternion.copy(Q.legs[i].up); L.knee.quaternion.copy(Q.legs[i].knee); L.ank.quaternion.copy(Q.legs[i].ank); });
  if (r.chest) r.chest.quaternion.copy(Q.chest); r.neck.quaternion.copy(Q.neck); r.head.quaternion.copy(Q.head); r.tailJ.forEach((x, i)=>x.j.quaternion.copy(Q.tail[i])); if (r.jaw) r.jaw.rotation.x = 0.15;
  S2.meta.anim = null; S2.meta.beast = false;   /* (the swarm's own anim leaves it lying) */
  g.rotateZ(side*Math.PI/2); g.updateMatrixWorld(true); return true; }   /* (the whole figure turned, so the scatter's box - the hide's bind box - turns with it) */
/* (RS-976) a laid kit's box reaches down as far as its posed hide: the scatter's box is the hide's bind box, turned - lying, its legs
   folded past it, and a dead hyena sank 1 to 2 % of its height into the floor */
function mobkSwarmLow(g2, hold, box){ const T = THREE, v = new T.Vector3(), inv = new T.Matrix4().copy(hold.matrixWorld).invert(); let low = Infinity; g2.updateMatrixWorld(true);
  g2.traverse(o=>{ if (!o.isSkinnedMesh || !o.geometry || o.visible===false) return; const P = o.geometry.attributes.position, st = Math.max(1, Math.floor(P.count/3000));
    for (let i=0;i<P.count;i+=st){ v.fromBufferAttribute(P, i); o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld).applyMatrix4(inv); if (v.y < low) low = v.y; } });
  if (low < box.min.y || (g2.userData.arkLie && isFinite(low))) box.min.y = low; }   /* (RS-983: an arachnid kit on its back rests on its posed hide, lower or higher than the bind box: its pincers are bound held high) */
/* (batch 15) an insect kit: one hide (tools/mob3d/irig.py: the carapace, the head, three bones a leg) on a rig of its own laid where
   the old figure stood (the kalphite's old scorpion stands in until it loads): each leg hung from a hip turned along it (rig.legs' hip,
   its yaw y0), the femur raised (fe), the tibia bent down at the knee (kn) and the foot flattened at the ankle (an), each joint about
   its own segment's level axis (+z raises the outer end); sized by the old figure's length (BUG_KIT.len), set on its feet by the
   skin's lowest points; it walks in a tripod gait, rears on the wind-up and lunges with its head down on the bite; dead, the old
   beetle's tumble and leg curl (m3dDeathKind 'bug') */
const BUG_KIT = { len:0.78, rough:0.3, met:0.12, lift:0.45, clear:0.13, ankleK:0.45, gait:15, step:0.24, raise:0.4, front:0.08 };
function m3dBugKit(o){
  const n = o && o.mobk, R = n ? MOBK_RIGS[n] : null; if (!n) return null;
  if (!R){ if (MOBK_LIST[n]!==undefined) mobkLoad(n); return null; }   /* (not here yet: the old figure stands in) */
  const S = MOBK_PARTS[n] && MOBK_PARTS[n].skin; if (!S || !R.bug || !Array.isArray(R.legs) || R.legs.length < 6) return null;
  const T = THREE, o2 = Object.assign({}, o); delete o2.mobk;
  const old = m3dArachnid(o2), om = M3D.meta.get(old); if (!om || !om.rig) return null;
  const geo = mobkBeastGeo(n, {}); if (!geo) return null;
  const ob = new T.Box3(); old.updateMatrixWorld(true); old.traverse(q=>{ if (q.isMesh && !q.isSprite) ob.expandByObject(q, true); });
  const oLen = ob.max.z - ob.min.z, k = (o.kitLen || BUG_KIT.len)*oLen/Math.max(0.05, R.len || 1);
  const V3_ = a=>new T.Vector3(a[0]*k, a[1]*k, a[2]*k);
  const mats = {}, root = new T.Group(), rig = { legs:[], bug:true, mobkBug:n, kitK:k };
  const body = new T.Group(); root.add(body); rig.body = body;
  const head = new T.Group(); head.position.copy(V3_(R.neck)); body.add(head); rig.head = head;
  const host = [body, head], yawTo = (a, b)=>Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
  R.legs.slice(0, 6).forEach((J, i)=>{ const s = i%2 ? 1 : -1, pr = i >> 1, y0 = yawTo(J[0], J[1]);
    const hip = new T.Group(); hip.position.copy(V3_(J[0])); hip.rotation.y = y0; body.add(hip);
    const fe = new T.Group(); hip.add(fe); root.updateMatrixWorld(true);
    const kY = new T.Group(); kY.position.copy(fe.worldToLocal(V3_(J[1]))); kY.rotation.y = yawTo(J[1], J[2]) - y0; fe.add(kY);
    const kn = new T.Group(); kY.add(kn); root.updateMatrixWorld(true);
    const aY = new T.Group(); aY.position.copy(kn.worldToLocal(V3_(J[2]))); aY.rotation.y = yawTo(J[2], J[3]) - yawTo(J[1], J[2]); kn.add(aY);
    const an = new T.Group(); aY.add(an);
    host.push(fe, kn, an);
    rig.legs.push({ hip, fe, kn, an, s, pr, y0, tip:V3_(J[3]), ph:((pr + (s > 0 ? 1 : 0))%2) ? Math.PI : 0 }); });
  root.updateMatrixWorld(true);
  const bones = host.map(h=>{ const b = new T.Bone(); h.add(b); return b; }); root.updateMatrixWorld(true);
  const mt = m3dMat(mats, '#ffffff', 'skin', true).clone(); mt.map = null; mt.normalScale.set(0.15, 0.15); mt.roughness = BUG_KIT.rough; mt.metalness = BUG_KIT.met; mt.side = T.DoubleSide; mt.userData.dkBack = 1; m3dRimify(mt);   /* (glossy chitin: the paint alone, no skin pattern over it) */
  const msh = new T.SkinnedMesh(geo, mt); msh.scale.setScalar(k); msh.castShadow = msh.receiveShadow = true; msh.userData.part = 'mobk'; root.add(msh); root.updateMatrixWorld(true);
  msh.bind(new T.Skeleton(bones)); rig.skf = msh;
  const stance = (L, f)=>{ L.fe.rotation.z = BUG_KIT.lift + (L.pr===0 ? BUG_KIT.front : 0) + f; L.kn.rotation.z = L.kA; L.an.rotation.z = -L.kA*BUG_KIT.ankleK; };
  { /* (on its feet: the body lifted clear of the floor by BUG_KIT.clear of its length, each leg's knee bent till its foot reaches the floor -
       the picture's legs lie at different heights, so each leg finds its own bend; then the lowest skin point set on the floor) */
    root.updateMatrixWorld(true); body.position.y = Math.max(0, BUG_KIT.clear - (R.belly || 0))*k; const v = new T.Vector3();
    for (const L of rig.legs){ const tl = L.an.worldToLocal(L.tip.clone()); L.tipL = tl; let best = 0, bd = Infinity;
      for (let a=0;a>=-2.6;a-=0.05){ L.kA = a; stance(L, 0); L.hip.updateMatrixWorld(true); const y = L.an.localToWorld(v.copy(tl)).y; if (Math.abs(y) < bd){ bd = Math.abs(y); best = a; } if (y <= 0) break; }
      L.kA = best; stance(L, 0); }   /* (kA: not 'knee', which the dying beast's limbs read as a joint) */
    root.updateMatrixWorld(true); msh.skeleton.update(); let low = Infinity;
    for (let i=0;i<geo.attributes.position.count;i+=3){ msh.getVertexPosition(i, v); v.applyMatrix4(msh.matrixWorld); if (v.y < low) low = v.y; }
    if (isFinite(low)) body.position.y -= low; }
  rig.y0 = body.position.y;
  const anim = (r, t, mv, wind, strike, hurt)=>{
    r.body.position.set(0, r.y0 + Math.abs(Math.sin(t*BUG_KIT.gait))*0.006*k*mv + wind*0.03*k, strike*0.12*k - wind*0.03*k);
    r.body.rotation.set(hurt*0.12 - wind*0.16 + strike*0.1, 0, Math.sin(t*BUG_KIT.gait)*0.02*mv);   /* (it rears on the wind-up, lunges nose down on the bite) */
    r.head.rotation.set(-wind*0.25 + strike*0.4 + Math.sin(t*2.1)*0.03, Math.sin(t*1.3)*0.06, 0);
    for (const L of r.legs){ const w = Math.sin(t*BUG_KIT.gait + L.ph), up = Math.max(0, Math.cos(t*BUG_KIT.gait + L.ph));
      L.hip.rotation.y = L.y0 - L.s*w*BUG_KIT.step*mv;
      stance(L, up*BUG_KIT.raise*mv + (L.pr===0 ? wind*0.6 - strike*0.2 : L.pr===2 ? -wind*0.1 : 0)); }
  };
  anim(rig, 0, 0, 0, 0, 0);
  M3D.meta.set(root, Object.assign({}, om, { rig, anim, kitOld:{ h:om.height, len:oLen } }));   /* (the old figure's height and foot: hit as before) */
  return root;
}
/* ARACH-KIT-BEGIN */
/* (RS-983) an arachnid's kit (tools/mob3d/arachrig.py, rig.arach: the scorpion, the spider, the crab): one hide on a rig that wears the
   old m3dArachnid figure's own names, so the old figure's animation drives it as it is and the old beetle death (m3dDeathKind 'bug')
   tumbles it onto its back and curls its legs. The old figure (the same portrait without its kit) is built for its animation, its
   size and its meta (height, foot: hit as before), and stands in until the kit has loaded. Under the body (posed by the old
   animation, in the old figure's units) hangs rig.fix, scaled to the kit's size, and under it:
   - eight legs, each hip > up|fe|me > al > [bone a] kY > kn > [bone b] aY > an > [bone c] tip. The hip takes the old hip's yaw
     (y0 is the kit leg's own, from the picture), the next group the old femur's turn about z (the old base angle taken out by al,
     which holds the kit's own stance: the femur raised to ARK_KIT's femur, the knee bent till the foot reaches the floor, the
     ankle a share of it back); the last child at every level leads to the foot, as the death's curl looks for it;
   - the pincers: g (the old arm's pitch) > gr (the rest drop) > [bone a] el > [bone b] fh > f1 (the moving finger, about the hinge
     the rigger found: the old claw's own axis is laid along it, and turned so the old opening opens it) > [bone f];
   - a scorpion's tail: tb > six joints, bound straight, curled over the back by rig.tail0 (the old animation adds the sway, the
     draw-back and the strike);
   - the spider's abdomen on rig.ab (the old breathing), lit eyes at the rig's own eye points.
   Sized by the posed hide's length against the old figure's (ARK_KIT's len); o.kitDye recolours the hide (mobkBeastGeo's coat),
   o.kitSize scales it, o.kitArk overrides ARK_KIT's values for one portrait */
const ARK_KIT = {
  dead:{ hip:0.9, knee:0.8, ankle:0.5, claw:0.25 },
  scorpion:{ len:1, femur:0.55, clear:0.055, ankleK:0.1, kneeMax:2.4, femurMore:1.2, tail:[0.42, 0.6, 0.66, 0.66, 0.6, 0.4], clawDrop:0.3, rough:0.36, met:0.08, ax:'y', eyeR:0 },
  spider:{ len:1, femur:0.6, clear:0.1, ankleK:0, kneeMax:2.4, clawDrop:0, rough:0.62, met:0.02, ax:'y', eyeR:0.016, eyes:'255,60,40' },
  crab:{ len:1.03, femur:0.15, clear:0.06, ankleK:0.25, kneeMax:2.4, femurMore:0.9, clawDrop:0, rough:0.42, met:0.05, ax:'x', eyeR:0 } };
/* a kit's hide dyed (o.kitDye): each point takes the dye, lit by its own light against the hide's mean - the contrast pressed flat
   (K.g, a dark shell with pale legs comes out one colour, its pattern kept faintly), a share of its own hue kept (K.keep) */
function mobkArachGeo(n, dye, K){
  const base = mobkBeastGeo(n, {}); if (!base || !dye) return base; K = Object.assign({ g:0.45, lo:0.4, hi:1.7, keep:0.2 }, K || {});
  const key = n + '|ark|' + dye + '|' + [K.g, K.lo, K.hi, K.keep].join(','); if (MOBK_BGEO[key]) return MOBK_BGEO[key];
  const T = THREE, g = new T.BufferGeometry(); for (const k in base.attributes) if (k!=='color') g.setAttribute(k, base.attributes[k]); g.setIndex(base.index); g.boundingBox = base.boundingBox; g.boundingSphere = base.boundingSphere;
  const c = base.attributes.color.array.slice(), nn = c.length/3, L = (a, b, d)=>0.2126*a + 0.7152*b + 0.0722*d, q = new T.Color(dye); if (!(T.ColorManagement && T.ColorManagement.enabled)) q.convertSRGBToLinear();
  let m = 0; for (let i=0;i<nn;i++) m += L(c[i*3], c[i*3+1], c[i*3+2]); m = Math.max(0.004, m/Math.max(1, nn)); const qa = [q.r, q.g, q.b], lq = Math.max(0.004, L(q.r, q.g, q.b));
  for (let i=0;i<nn;i++){ const l = L(c[i*3], c[i*3+1], c[i*3+2]), f = Math.min(K.hi, Math.max(K.lo, Math.pow(l/m, K.g)));
    for (let j=0;j<3;j++) c[i*3+j] = Math.min(1.25, qa[j]*f*(1 - K.keep) + (l > 1e-4 ? c[i*3+j]/l*lq*f : 0)*K.keep); }
  g.setAttribute('color', new T.BufferAttribute(c, 3)); return (MOBK_BGEO[key] = g);
}
/* an arachnid kit lying dead: the old beetle death tumbles it onto its back and curls its legs at the hip; here the knees fold in
   after them and the pincers sag, eased in as it comes to rest */
function mobkArachDead(e){ const r = e.rig, R = e.rd; if (!R || !r.legs) return; const k0 = Math.min(1, (R.t || 0)*1.4), k = k0*k0*(3 - 2*k0), D = ARK_KIT.dead;
  for (const L of r.legs){ if (!L.kn || L.kA==null) continue; L.kn.rotation.z = L.s*(L.kA - D.knee*k); L.an.rotation.z = L.s*(-L.kA*(r.ankleK || 0) - D.ankle*k); }
  for (const W of r.claws || []) if (W.gr) W.gr.rotation.x = (r.clawDrop || 0) + D.claw*k;
  const m = r.skf; if (!m || !m.skeleton) return;   /* (set on the floor by its hide's own lowest point: the tumble's lift samples it too thinly for the hairs and spikes of these) */
  const v = mobkArachDead.v || (mobkArachDead.v = new THREE.Vector3()), P = m.geometry.attributes.position, U = m.userData; e.holder.updateMatrixWorld(true); m.skeleton.update(); const hy = e.holder.matrixWorld.elements[13]; let low = Infinity; U.lowN = (U.lowN || 0) + 1;
  if (!U.lowIx || U.lowN % 5===1 || (R.t || 0) < 1.6 || !(R.rest > 0.3) || R.slump){ const ys = []; for (let i=0;i<P.count;i+=2){ m.getVertexPosition(i, v); ys.push([v.applyMatrix4(m.matrixWorld).y, i]); } ys.sort((a, b)=>a[0] - b[0]); U.lowIx = ys.slice(0, 64).map(q=>q[1]); }   /* (which points are lowest: looked for on every step while it folds, tumbles, is rolled over by a last spasm or slumps - a list kept through a spasm's roll at 2 s left the tail a hand under the floor - and every fifth step once it lies still) */
  for (const i0 of U.lowIx) for (let i=Math.max(0, i0 - 1), n = Math.min(P.count, i0 + 2); i<n; i++){ m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < low) low = v.y; }   /* (and the points between the ones looked at) */
  e.root.traverse(q=>{ if (q.isMesh && !q.isSkinnedMesh && q.visible && q.geometry && q.geometry.type==='ConeGeometry'){ v.set(0, q.geometry.parameters.height/2, 0).applyMatrix4(q.matrixWorld); if (v.y < low) low = v.y; } });   /* (and the frost spider's ice: its spikes' points) */
  low -= hy; if (isFinite(low) && Math.abs(low) > 0.0008){ e.root.position.y -= low; R.lift = (R.lift || 0) - low; e.holder.updateMatrixWorld(true); } }
/* one of a swarm's arachnid kits thrown dead (mobkSwarmLie): turned onto its back, legs folded, tail slack */
function mobkArachLie(S2){ const r = S2.meta.rig, g = S2.sub, D = ARK_KIT.dead;
  for (const L of r.legs){ const J = L.up || L.fe || L.me; if (J) J.rotation.z += L.s*D.hip; if (L.kn && L.kA!=null){ L.kn.rotation.z = L.s*(L.kA - D.knee); L.an.rotation.z = L.s*(-L.kA*(r.ankleK || 0) - D.ankle); } }
  for (const j of r.tail || []) j.rotation.x *= 0.12;
  S2.meta.anim = null; g.userData.arkLie = 1; g.rotateZ(Math.PI); g.updateMatrixWorld(true); return true; }
function m3dArachKit(o){
  const n = o.mobk, R = MOBK_RIGS[n], S = MOBK_PARTS[n] && MOBK_PARTS[n].skin; if (!R || !S || !R.arach || !Array.isArray(R.legs) || R.legs.length!==8 || !Array.isArray(R.bones)) return null;
  const T = THREE, kind = R.kind || 'spider', C = Object.assign({}, ARK_KIT[kind] || ARK_KIT.spider, o.kitArk || {}), o2 = Object.assign({}, o); delete o2.mobk;
  const old = m3dArachnid(o2), om = M3D.meta.get(old); if (!om || !om.rig || !om.anim || !om.rig.body || !Array.isArray(om.rig.legs) || om.rig.legs.length!==8) return null;
  const geo = mobkArachGeo(n, o.kitDye, o.kitDyeK); if (!geo) return null;
  om.anim(om.rig, 0, 0, 0, 0, 0, null); old.updateMatrixWorld(true);
  const ob = new T.Box3(); old.traverse(q=>{ if (q.isMesh && !q.isSprite) ob.expandByObject(q, true); });
  const oLen = ob.max.z - ob.min.z, oWid = ob.max.x - ob.min.x, Y0 = om.rig.body.position.y;
  const mats = {}, root = new T.Group(), rig = { legs:[], mobkArach:n, arKind:kind, ankleK:C.ankleK, clawDrop:C.clawDrop || 0 };
  const body = new T.Group(); root.add(body); rig.body = body;
  const fix = new T.Group(); body.add(fix); rig.fix = fix;
  const V = a=>new T.Vector3(a[0], a[1], a[2]), sub = (a, b)=>[a[0] - b[0], a[1] - b[1], a[2] - b[2]], host = { body:fix }, last = [];
  const ab = new T.Group(); ab.position.copy(V(R.waist || R.mid || [0, 0, 0])); fix.add(ab); rig.ab = ab; host.abd = ab;
  const key = kind==='scorpion' ? 'up' : kind==='crab' ? 'me' : 'fe', into = (g, p)=>{ root.updateMatrixWorld(true); return g.worldToLocal(fix.localToWorld(V(p))); };
  R.legs.forEach((J, i)=>{ const s = i%2 ? 1 : -1, O = om.rig.legs[i], OJ = O.up || O.fe || O.me, yw = (a, b)=>Math.atan2(-s*(b[2] - a[2]), s*(b[0] - a[0]));
    const hip = new T.Group(), up = new T.Group(), al = new T.Group(), kY = new T.Group(), kn = new T.Group(), aY = new T.Group(), an = new T.Group(), tip = new T.Group(), y0 = yw(J[0], J[1]);
    hip.position.copy(V(J[0])); hip.rotation.y = y0; fix.add(hip); hip.add(up); up.add(al);
    al.add(kY); kY.position.copy(into(al, J[1])); kY.rotation.y = yw(J[1], J[2]) - y0; kY.add(kn);
    kn.add(aY); aY.position.copy(into(kn, J[2])); aY.rotation.y = yw(J[2], J[3]) - yw(J[1], J[2]); aY.add(an);
    an.add(tip); tip.position.copy(into(an, J[3]));
    host['l' + i + 'a'] = al; host['l' + i + 'b'] = kn; host['l' + i + 'c'] = an; last.push([al, kY], [kn, aY], [an, tip]);
    const L = { hip, kn, an, al, tipG:tip, s, ph:O.ph, y0, base:OJ ? s*OJ.rotation.z : 2, e1:Math.atan2(J[1][1] - J[0][1], Math.hypot(J[1][0] - J[0][0], J[1][2] - J[0][2])), kA:0 }; L[key] = up; rig.legs.push(L); });
  const axV = C.ax==='x' ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0);
  if (Array.isArray(R.claws) && R.claws.length===2){ rig.claws = [];
    R.claws.forEach((W, j)=>{ const s = W.r[0] < 0 ? -1 : 1, g = new T.Group(), gr = new T.Group(), el = new T.Group(), fh = new T.Group(), f1 = new T.Group(), un = new T.Group(), tm = new T.Group();
      g.position.copy(V(W.r)); fix.add(g); g.add(gr); el.position.copy(V(sub(W.e, W.r))); gr.add(el); fh.position.copy(V(sub(W.h || W.tip, W.e))); el.add(fh); fh.add(f1); f1.add(un); tm.position.copy(V(sub(W.tm || W.tip, W.h || W.tip))); un.add(tm);
      host['c' + j + 'a'] = gr; host['c' + j + 'b'] = el; host['c' + j + 'f'] = un; last.push([gr, el], [un, tm]);
      rig.claws.push({ g, gr, f1, f2:el, fh, un, tm, s, pinch:kind==='crab', nrm:W.n || [0, 1, 0], tf:W.tf || W.tip }); }); }
  if (Array.isArray(R.tail) && R.tail.length > 2){ const tb = new T.Group(); tb.position.copy(V(R.tail[0])); fix.add(tb); rig.tail = []; let par = tb, pv = R.tail[0];
    for (let i=0;i<R.tail.length-1;i++){ const j = new T.Group(); j.position.copy(V(sub(R.tail[i], pv))); par.add(j); host['t' + i] = j; rig.tail.push(j); if (i) last.push([par, j]); par = j; pv = R.tail[i]; }
    rig.tail0 = rig.tail.map((j, i)=>(C.tail || [])[i] || 0); }
  root.updateMatrixWorld(true);
  const bones = R.bones.map(nm=>{ const b = new T.Bone(); (host[nm] || fix).add(b); return b; }); for (const [p, c] of last) p.add(c);   /* (each chain's next link the last child again, after its bone) */
  const mt = m3dMat(mats, '#ffffff', 'skin', true).clone(); mt.map = null; mt.normalScale.set(0.15, 0.15); mt.roughness = C.rough; mt.metalness = C.met; mt.side = T.DoubleSide; mt.userData.dkBack = 1; m3dRimify(mt);
  const msh = new T.SkinnedMesh(geo, mt); msh.castShadow = msh.receiveShadow = true; msh.userData.part = 'mobk'; fix.add(msh); root.updateMatrixWorld(true);
  msh.bind(new T.Skeleton(bones)); rig.skf = msh;
  /* after the bind: the fingers' hinges, the stance, the tail's curl */
  const v = new T.Vector3(), w = new T.Vector3();
  for (const W of rig.claws || []){ const nv = V(W.nrm).normalize(), tf = V(W.tf), test = C.ax==='x' ? -0.3 : W.s*0.3, gap = a=>{ W.f1.rotation[C.ax] = a; root.updateMatrixWorld(true); return W.tm.getWorldPosition(v).distanceTo(fix.localToWorld(w.copy(tf))); };
    const lay = q=>{ W.fh.quaternion.setFromUnitVectors(axV, q); W.un.quaternion.copy(W.fh.quaternion).invert(); }; lay(nv);
    if (gap(test) < gap(-test)) lay(nv.negate());   /* (the old claw's opening turn must part the kit's fingers) */
    W.f1.rotation[C.ax] = 0; W.gr.rotation.x = C.clawDrop || 0; delete W.nrm; delete W.tf; }
  const setLeg = L=>{ L.al.rotation.z = L.s*(C.femur - (L.fd || 0) - L.e1 - L.base); L.kn.rotation.z = L.s*L.kA; L.an.rotation.z = -L.s*L.kA*C.ankleK; };
  om.anim(rig, 0, 0, 0, 0, 0, null); body.position.y = 0; fix.position.y = C.clear - (R.belly || 0);
  for (const L of rig.legs){ let best = 0, bd = Infinity, bf = 0;   /* (the knee bent until the foot is on the floor; a leg too short for that drops its upper part further, a step at a time) */
    for (let fd=0;fd<=(C.femurMore || 0) + 1e-6 && bd > 0.006;fd+=0.06){ L.fd = fd;
      for (let a=0;a>=-C.kneeMax;a-=0.04){ L.kA = a; setLeg(L); root.updateMatrixWorld(true); const y = L.tipG.getWorldPosition(v).y; if (Math.abs(y) < bd){ bd = Math.abs(y); best = a; bf = fd; } if (y <= 0) break; } }
    L.kA = best; L.fd = bf; setLeg(L); }
  root.updateMatrixWorld(true); msh.skeleton.update(); const P = geo.attributes.position, bb = new T.Box3();
  for (let i=0;i<P.count;i+=2){ msh.getVertexPosition(i, v); bb.expandByPoint(v.applyMatrix4(msh.matrixWorld)); }
  const kLen = Math.max(0.05, bb.max.z - bb.min.z), k = (o.kitSize || 1)*C.len*oLen/kLen; rig.kitK = k;
  fix.scale.setScalar(k); fix.position.y = (C.clear - (R.belly || 0) - bb.min.y)*k - Y0; body.position.y = Y0;
  const eh = o.eyes || C.eyes, er = (R.eyeR || C.eyeR || 0);
  if (eh && er && Array.isArray(R.eyes)){ const hx = '#' + eh.split(',').map(q=>(+q).toString(16).padStart(2, '0')).join(''), em = m3dMat(mats, hx, 'glow'); for (const p of R.eyes) m3dSphere(fix, er*(p[3] || 1), em, p[0], p[1], p[2]); }
  if (o.frost && R.ab){ const A = R.ab, wp = R.waist || R.mid, im = m3dSpecialMat(mats, '#d8f0ff', 'slime');   /* (the frost spider's ice: spikes standing out of the abdomen's back, as the old figure's) */
    for (let i=0;i<9;i++){ const u = (fpHash(i, 1, 3) - 0.5)*1.5, w2 = (fpHash(i, 2, 3) - 0.5)*1.5, nx = u*0.6, nz = w2*0.6, ny = Math.sqrt(Math.max(0.1, 1 - nx*nx - nz*nz)), h = (0.1 + fpHash(i, 4, 3)*0.1)*A.r[2]*2;
      const c = new T.Mesh(new T.ConeGeometry(h*0.2, h, 7), im); c.position.set(A.c[0] + nx*A.r[0] - wp[0], A.c[1] + ny*A.r[1]*0.92 - wp[1], A.c[2] + nz*A.r[2] - wp[2]); c.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(nx*0.8, ny, nz*0.8 - 0.25).normalize()); c.translateY(h*0.3); c.castShadow = true; ab.add(c); } }
  om.anim(rig, 0, 0, 0, 0, 0, null);
  M3D.meta.set(root, Object.assign({}, om, { rig, anim:om.anim, kitOld:{ h:om.height, len:oLen, wid:oWid }, kitNow:{ len:kLen*k, wid:(bb.max.x - bb.min.x)*k, h:(bb.max.y - bb.min.y)*k } }));
  return root;
}
/* ARACH-KIT-END */
/* (RS-965) the dragon by image-to-3D (tools/mob3d/qrig.py's chain mode, rig.dragon): one skinned hide over its own joints - the body and
   chest, a neck of five links from the shoulders to the head, the head with a jaw on its hinge, four legs of four bones, a tail of eight
   and each wing on three bones (root to elbow, elbow to wrist, wrist to the tip). The old figure (DRK's drake, the same portrait without
   its kit) is built for its walk, breath rear, bite and size: the kit's groups wear DRK's names (necks[0] with its five links, the head
   and jaw, the legs' feet, the tail's links) so DRK's own animation drives the long neck, the jaw and the tail; the wings are posed by
   mobkDragonWings - folded along the back at rest, spread wide in the wind-up, the breath and in flight. Sized to the old figure's length
   nose to tail (its meta height kept, so it is scaled and hit as before). Scales: the 'scales' finish (its pattern and relief), the
   paint classes from qrig.py's drake_class recoloured per portrait (mobkDragonGeo: o.scale on the scales, o.belly on the plates, the
   membranes a darker shade of the scale; horns, claws, teeth and eyes kept); the hide's inside drawn dark (userData.dkBack) */
const MOBK_DGEO = {}, DRK_KIT = { neck:[0.22, 0.1, 0, -0.08, -0.14], head:0.04, uv:14, rough:0.62, len:1.01, deadIn:[0.5, 0.3], deadDrop:0.7, deadSq:0.6, belly:0 };
function mobkDragonGeo(n, o){
  const S = MOBK_PARTS[n] && MOBK_PARTS[n].skin; if (!S) return null; const T = THREE, key = n + '|' + (o.scale || '') + '|' + (o.belly || '') + '|' + (o.memb || ''); if (MOBK_DGEO[key]) return MOBK_DGEO[key];
  let base = MOBK_DGEO[n + '|'];
  if (!base){ const b64 = s=>{ if (typeof s!=='string') return s; const r = atob(s), u = new Uint8Array(r.length); for (let i=0;i<r.length;i++) u[i] = r.charCodeAt(i); return u; }, lin = v=>{ v /= 255; return v <= 0.04045 ? v/12.92 : Math.pow((v + 0.055)/1.055, 2.4); };
    const q = new Uint16Array(b64(S.p).buffer), c = b64(S.c), nv = q.length/3, pos = new Float32Array(nv*3), col = new Float32Array(nv*3);
    for (let i=0;i<nv;i++) for (let k=0;k<3;k++){ pos[i*3+k] = S.lo[k] + q[i*3+k]/65535*(S.hi[k] - S.lo[k]); col[i*3+k] = lin(c[i*3+k])*1.12; }
    base = new T.BufferGeometry(); base.setAttribute('position', new T.BufferAttribute(pos, 3)); base.setAttribute('color', new T.BufferAttribute(col, 3));
    base.setAttribute('skinIndex', new T.BufferAttribute(b64(S.j), 4)); base.setAttribute('skinWeight', new T.BufferAttribute(b64(S.w), 4, true)); base.setIndex(new T.BufferAttribute(new Uint16Array(b64(S.i).buffer), 1));
    base.computeVertexNormals(); m3dUV(base, DRK_KIT.uv); base.computeBoundingBox(); base.computeBoundingSphere(); MOBK_DGEO[n + '|'] = base; }
  if (!o.scale) return base;
  const g = new T.BufferGeometry(); for (const k in base.attributes) if (k!=='color') g.setAttribute(k, base.attributes[k]); g.setIndex(base.index); g.boundingBox = base.boundingBox; g.boundingSphere = base.boundingSphere;
  const c = base.attributes.color.array.slice(), K = S.k, n3 = c.length/3, L = (a, b, d)=>0.2126*a + 0.7152*b + 0.0722*d, cm = !(T.ColorManagement && T.ColorManagement.enabled);
  const col = h=>{ const q = new T.Color(h); if (cm) q.convertSRGBToLinear(); return q; }, sc = col(o.scale), be = col(o.belly || o.scale), mb = o.memb ? col(o.memb) : sc.clone().lerp(be, 0.05).multiplyScalar(0.6);   /* (the membrane: the scale's colour, a touch of the belly's, darker - DRK's own) */
  const tg = [null, sc, be, mb, mb], m = [0, 0, 0, 0, 0], cnt = [0, 0, 0, 0, 0], PX = base.attributes.position.array, slot = i=>{ const k = K ? K[i] : 1; return k===3 && PX[i*3] > 0 ? 4 : k; };   /* (each wing's membrane by its own mean: the far wing Pixal3D guessed came out paler) */
  for (let i=0;i<n3;i++){ const k = slot(i); if (!k) continue; m[k] += L(c[i*3], c[i*3+1], c[i*3+2]); cnt[k]++; }
  for (let k=1;k<5;k++) m[k] = Math.max(0.004, m[k]/Math.max(1, cnt[k]));
  const ta = tg.map(q=>q && [q.r, q.g, q.b]);
  for (let i=0;i<n3;i++){ const k = slot(i); if (!k) continue; const q = tg[k], qa = ta[k], l = L(c[i*3], c[i*3+1], c[i*3+2]), lq = L(q.r, q.g, q.b), f = Math.min(2.2, Math.max(0.2, Math.pow(l/m[k], lq > 0.4 ? 0.6 : 0.9))), own = l > 1e-4 ? lq/l*f : 0;
    for (let j=0;j<3;j++) c[i*3+j] = Math.min(1.3, qa[j]*f*0.93 + c[i*3+j]*own*0.07); }
  g.setAttribute('color', new T.BufferAttribute(c, 3)); return (MOBK_DGEO[key] = g);
}
/* (RS-979) a flippered swimmer's kit (tools/mob3d/fliprig.py, rig.flip: the plesiosaurus): one hide on the old sea serpent's own
   joints - the body, a neck of as many links as the old one's (so the old sway, wind-up and strike turn it link for link), the head
   and a cut jaw, the tail's links, and four flippers of two bones each. A flipper hangs under a group that takes the old flipper's
   own turn (hip > flip, as DRK's plesio: the old rowing drives it), laid part-way (FLK_KIT.align, o.kitFlip) from where the mesh
   holds it toward the old paddle's line and sized toward its reach; its outer bone trails the stroke a little (flex, lag). The neck
   is bound as modelled and bent after: the picture's swimmer holds its trunk tilted up and its head level, so with the trunk laid
   level the head would look at the floor (FLK_KIT.neck, head: the rest bends that lift it again) */
const FLK_KIT = { len:1, jawK:0.6, neck:[0, 0, 0, -0.02, -0.06, -0.1, -0.13, -0.14, -0.12, -0.08], head:-0.04, align:0.6, size:[0.85, 1.2], flex:0.9, lag:0.9, rough:0.5, nrm:0.1, old:[0.74, 0, 0.16],
  dead:{ roll:1.25, neck:[0.16, 0.14, 0.1, 0.06, 0.02, 0, -0.04, -0.06, -0.06, -0.04], neckY:[0.2, 0.16, 0.1, 0.04, 0, -0.06, -0.1, -0.12, -0.1, -0.06], head:0.1, headY:-0.2, tailY:0.06, tail:0.02, fold:[1.15, 0.12], foldUp:[1.25, -1.2], jaw:0.1, curl:0.5, dropN:5, nr:[0.1, 0.07, 0.05] } };
function m3dFlipKit(o, R){
  const n = o.mobk, S = MOBK_PARTS[n] && MOBK_PARTS[n].skin; if (!S || !Array.isArray(R.neckJ) || !Array.isArray(R.tail) || !Array.isArray(R.fl) || R.fl.length!==4) return null;
  const T = THREE, o2 = Object.assign({}, o); delete o2.mobk; delete o2.mobTint; delete o2.mobSkin;
  const old = m3dDragon(o2), om = M3D.meta.get(old); if (!om || !om.anim || !om.rig || !om.rig.legs || om.rig.legs.length!==4) return null;
  const geo = mobkDragonGeo(n, {}); if (!geo) return null;
  const ob = new T.Box3(); old.updateMatrixWorld(true); old.traverse(q=>{ if (q.isMesh && !q.isSprite) ob.expandByObject(q, true); });
  const oLen = ob.max.z - ob.min.z, k = (o.kitLen || FLK_KIT.len)*oLen/Math.max(0.05, R.L), F = Object.assign({}, FLK_KIT, o.kitFlip || {});
  const V3_ = a=>new T.Vector3(a[0]*k, a[1]*k, a[2]*k), sub = (a, b)=>[a[0] - b[0], a[1] - b[1], a[2] - b[2]], E0 = ()=>({ x:0, y:0, z:0 });
  const mats = {}, root = new T.Group(), rig = { legs:[], mobkBeast:n, mobkFlip:1, kitK:k, drkKit:'flip', tilt:0 };
  const body = new T.Group(); body.position.copy(V3_(R.mid)); root.add(body); rig.body = body;
  const NJ = R.neckJ, nn = NJ.length - 1, J = []; let par = body, prev = R.mid;
  for (let i=0;i<nn;i++){ const g = new T.Group(); g.position.copy(V3_(sub(NJ[i], prev))); par.add(g); J.push(g); par = g; prev = NJ[i]; }
  const head = new T.Group(); head.position.copy(V3_(sub(NJ[nn], prev))); par.add(head); rig.head = head; rig.neck = J[0]; rig.neckJ = J;
  const jaw = new T.Group(); jaw.position.copy(V3_(sub(R.jaw[0], NJ[nn]))); head.add(jaw); rig.jaw = jaw;
  const nR = o.neckRest || F.neck, restE = J.map((_, i)=>({ x:nR[i] || 0, y:0, z:0 })), hR = o.headRest != null ? o.headRest : F.head;
  const mouth = V3_(sub(R.nose, NJ[nn]));
  rig.necks = [{ J, rest:restE.map(e=>e.x), restE, head, hRest:hR, hRest0:{ x:hR, y:0, z:0 }, jaw, jRest:0, ph:0, mouth }];
  rig.tailJ = []; { let tp = body, pv = R.mid; for (const p of R.tail.slice(0, -1)){ const j = new T.Group(); j.position.copy(V3_(sub(p, pv))); tp.add(j); rig.tailJ.push({ j, x0:0, r0:E0() }); tp = j; pv = p; } }
  rig.tail = rig.tailJ[0].j;
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([fx, fz], i)=>{ const P = R.fl[i], hip = new T.Group(), flip = new T.Group(), al = new T.Group(), tipG = new T.Group();
    hip.position.copy(V3_(sub(P.r, R.mid))); body.add(hip); hip.add(flip); flip.add(al); tipG.position.copy(V3_(sub(P.m, P.r))); al.add(tipG);
    rig.legs.push({ hip, fx, fz, flip, al, tipG, r0:E0(), kf:P }); });
  root.updateMatrixWorld(true); rig.y0 = body.position.y;
  const hostOf = nm=>{ if (nm==='body') return body; if (nm==='head') return head; if (nm==='jaw') return jaw;
    let m = /^neck(\d+)$/.exec(nm); if (m) return J[+m[1]] || head; m = /^tail(\d+)$/.exec(nm); if (m) return (rig.tailJ[+m[1]] || rig.tailJ[rig.tailJ.length - 1]).j;
    m = /^f(\d)([ab])$/.exec(nm); if (m){ const L = rig.legs[+m[1]]; return L ? (m[2]==='a' ? L.al : L.tipG) : body; } return body; };
  const bones = S.bones.map(nm=>{ const b = new T.Bone(); hostOf(nm).add(b); return b; }); root.updateMatrixWorld(true);
  const mt = m3dMat(mats, '#ffffff', 'scales', true); mt.side = T.DoubleSide; mt.roughness = F.rough; if (mt.normalScale) mt.normalScale.set(F.nrm, F.nrm); mt.userData.dkBack = 1; m3dRimify(mt);   /* (a wet hide, smooth: the scales' relief faint; its inside, where the jaw opens, dark) */
  const msh = new T.SkinnedMesh(geo, mt); msh.scale.setScalar(k); msh.castShadow = msh.receiveShadow = true; msh.userData.part = 'mobk'; root.add(msh); root.updateMatrixWorld(true);
  msh.bind(new T.Skeleton(bones)); rig.skf = msh;
  /* after the bind: the neck's rest bends, and each flipper laid toward the old paddle's line under the old flipper's own turn */
  J.forEach((g, i)=>g.rotation.x = restE[i].x); head.rotation.x = hR;
  const basis = (d, nq)=>{ const c = new T.Vector3().crossVectors(d, nq).normalize(), n2 = new T.Vector3().crossVectors(c, d).normalize(); return new T.Matrix4().makeBasis(d, n2, c); }, I = new T.Quaternion();
  rig.legs.forEach((L, i)=>{ const P = L.kf, oL = om.rig.legs.find(q=>q.fx===L.fx && q.fz===L.fz) || om.rig.legs[i], r0 = (oL && oL.r0 && typeof oL.r0.x==='number') ? oL.r0 : E0(); L.r0 = { x:r0.x, y:r0.y, z:r0.z };
    const qOld = new T.Quaternion().setFromEuler(new T.Euler(r0.x, r0.y, r0.z)), dT = new T.Vector3(L.fx*F.old[0], F.old[1], F.old[2]).normalize().applyQuaternion(qOld), nT = new T.Vector3(0, 1, 0).applyQuaternion(qOld);
    const d0 = new T.Vector3(...sub(P.t, P.r)), len = d0.length()*k; d0.normalize(); const n0 = new T.Vector3(...P.n);
    const A = new T.Quaternion().setFromRotationMatrix(basis(dT, nT).multiply(basis(d0, n0).transpose())), Aq = I.clone().slerp(A, F.align);
    L.al.quaternion.copy(qOld.clone().invert().multiply(Aq)); L.flip.rotation.set(r0.x, r0.y, r0.z);
    const want = new T.Vector3(...F.old).length()*DRK.K, sz = Math.max(F.size[0], Math.min(F.size[1], want/Math.max(1e-4, len))); L.al.scale.setScalar(1 + (sz - 1)*F.align);
    L.cx = new T.Vector3(0, 0, 1).applyQuaternion(Aq.clone().invert()); });
  const a0 = om.anim, anim = (r, t, mv, wind, strike, hurt, e)=>{ a0(r, t, mv, wind, strike, hurt, e);
    if (r.jaw) r.jaw.rotation.x *= F.jawK;   /* (the share of the old gape: the mesh's mouth is modelled a little open already) */
    for (const L of r.legs){ const sc = Math.sin(t*(mv > 0.2 ? 5 : 1.4) + (L.fz > 0 ? 0 : 1.5) - F.lag); L.tipG.quaternion.setFromAxisAngle(L.cx, L.fx*F.flex*((sc > 0 ? sc : sc*(0.4 + 0.6*mv))*(0.07 + 0.3*mv) + wind*0.12)); } };   /* (the outer bone trails the stroke) */
  anim(rig, 0, 0, 0, 0, 0, null);
  M3D.meta.set(root, Object.assign({}, om, { rig, anim, kitOld:{ h:om.height, len:oLen } }));   /* (the old figure's height and foot: scaled and hit as before) */
  return root;
}
/* (RS-979) a flipper kit lying dead: it falls as a tumbling body, and its own pose is eased in over it - rolled onto a flank (which
   one by mobkSeed), the neck let down along the floor in a slack curve to that side, the head on its cheek, the flippers swept back
   along the body, the jaw a little open - turned only about the upright and set on the floor by its skin */
function mobkFlipDead(e){
  const r = e.rig, Rd = e.rd, T = THREE, S = mobkFlipDead, v = S.v || (S.v = new T.Vector3()); if (!Rd || !r.body) return;
  const k0 = Math.min(1, (Rd.t || 0)/0.7), k = k0*k0*(3 - 2*k0), D = FLK_KIT.dead, E = (x, y, z)=>new T.Quaternion().setFromEuler(new T.Euler(x, y, z));
  if (!Rd.fq){ const sd = mobkSeed(e), side = Rd.fSide = (sd & 1) ? 1 : -1, cu = 1 + D.curl*(((sd >> 1) % 5)/4 - 0.5), N = r.necks[0];   /* (the flank it lies on: +1 its x > 0 side down; how far the neck curls, by the seed) */
    Rd.fq = { body:E(0, 0, 0), neck:N.J.map((o, i)=>E(N.restE[i].x + (D.neck[i] || 0), side*(D.neckY[i] || 0)*cu, 0)), head:E(N.hRest0.x + D.head, side*D.headY, 0),
      tail:r.tailJ.map((x, i)=>E(D.tail, side*D.tailY, 0)), legs:r.legs.map(L=>{ const H = L.fx===side ? D.fold : D.foldUp; return E(L.r0.x, L.r0.y + L.fx*H[0], L.r0.z + L.fx*H[1]); }) }; }
  if (!Rd.fq.set){ Rd.fq.set = 1;   /* (once: the neck let down onto the floor. In the pose it will end in, each neck link from the trunk outward keeps the way it runs over the floor and is turned to bring the next joint down a smooth slope - on the floor by the neck's thickness after D.dropN links - and the head until its muzzle rests) */
    const Qf = Rd.fq, N = r.necks[0], m = r.skf, keep = [e.root, r.body, r.head].concat(N.J, r.tailJ.map(x=>x.j), r.legs.map(L=>L.flip), r.legs.map(L=>L.tipG)).map(o=>[o, o.quaternion.clone()]), py = e.root.position.y;
    { const q = e.root.quaternion, f = new T.Vector3(0, 0, 1).applyQuaternion(q); Rd.fYaw = Math.atan2(f.x, f.z); q.setFromEuler(new T.Euler(0, Rd.fYaw, -Rd.fSide*D.roll, 'YXZ')); }
    r.body.quaternion.copy(Qf.body); N.J.forEach((o, i)=>o.quaternion.copy(Qf.neck[i])); r.head.quaternion.copy(Qf.head); r.tailJ.forEach((x, i)=>x.j.quaternion.copy(Qf.tail[i])); r.legs.forEach((L, i)=>{ L.flip.quaternion.copy(Qf.legs[i]); L.tipG.quaternion.identity(); });
    if (m && m.skeleton){ e.holder.updateMatrixWorld(true); m.skeleton.update(); const P = m.geometry.attributes.position; let fl = Infinity; for (let i=0;i<P.count;i+=5){ m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < fl) fl = v.y; }
      const ch = N.J.slice(1).concat([r.head]), nn = N.J.length, kk = (r.kitK || 1)*e.root.scale.x, qa = new T.Quaternion(), qp = new T.Quaternion(), W = o=>o.getWorldPosition(new T.Vector3());
      const P0 = N.J.map(W).concat([W(r.head), r.head.localToWorld(N.mouth.clone())]), rad = i=>kk*(i > nn ? D.nr[2] : D.nr[0] + (D.nr[1] - D.nr[0])*i/nn), y0 = P0[0].y, hd = new T.Vector3(0, 0, 1), tg = P0[0].clone();
      for (let i=0;i<=nn;i++){ const o = i < nn ? N.J[i] : r.head, a = P0[i], b = P0[i + 1], len = a.distanceTo(b), hz = Math.hypot(b.x - a.x, b.z - a.z); if (hz > len*0.2) hd.set((b.x - a.x)/hz, 0, (b.z - a.z)/hz);   /* (the way this link runs over the floor in the eased pose; the last way where it stood up) */
        const u = Math.min(1, (i + 1)/D.dropN), yT = fl + rad(i + 1) + Math.max(0, y0 - fl - rad(0))*(1 - u*u*(3 - 2*u)), dy = Math.max(-len*0.9, Math.min(len*0.9, yT - tg.y)), h1 = Math.sqrt(len*len - dy*dy), nx = new T.Vector3(tg.x + hd.x*h1, tg.y + dy, tg.z + hd.z*h1);
        const p = W(o), c = i < nn ? W(ch[i]) : r.head.localToWorld(N.mouth.clone()), d0 = c.sub(p).normalize(), d1 = nx.clone().sub(p).normalize(); qa.setFromUnitVectors(d0, d1); o.parent.getWorldQuaternion(qp); o.quaternion.premultiply(qp.clone().invert().multiply(qa).multiply(qp)); e.holder.updateMatrixWorld(true); tg.copy(nx); }
      N.J.forEach((o, i)=>Qf.neck[i].copy(o.quaternion)); Qf.head.copy(r.head.quaternion); }
    for (const [o, q] of keep) o.quaternion.copy(q); e.root.position.y = py; e.holder.updateMatrixWorld(true); }
  const Q = Rd.fq;
  { const q = e.root.quaternion, f = (S.f || (S.f = new T.Vector3())).set(0, 0, 1).applyQuaternion(q), yaw = Math.atan2(f.x, f.z), tq = (S.q || (S.q = new T.Quaternion())).setFromEuler((S.eu || (S.eu = new T.Euler())).set(0, Rd.fYaw != null ? Rd.fYaw : (Rd.fYaw = yaw), -Rd.fSide*D.roll, 'YXZ')); q.slerp(tq, k); }
  r.body.quaternion.slerp(Q.body, k); r.necks[0].J.forEach((o, i)=>o.quaternion.slerp(Q.neck[i], k)); r.head.quaternion.slerp(Q.head, k); r.tailJ.forEach((x, i)=>x.j.quaternion.slerp(Q.tail[i], k));
  r.legs.forEach((L, i)=>{ L.flip.quaternion.slerp(Q.legs[i], k); L.tipG.quaternion.slerp(S.I || (S.I = new T.Quaternion()), k); });
  if (r.jaw) r.jaw.rotation.x = D.jaw*k;
  const m = r.skf; if (!m || !m.skeleton) return; e.holder.updateMatrixWorld(true); m.skeleton.update();
  const P = m.geometry.attributes.position, st = 11, hy = e.holder.matrixWorld.elements[13], U = m.userData; let low = Infinity; U.lowN = (U.lowN || 0) + 1;
  if (!U.lowIx || U.lowN % 20===1){ const ys = []; for (let i=0;i<P.count;i+=3){ m.getVertexPosition(i, v); ys.push([v.applyMatrix4(m.matrixWorld).y, i]); } ys.sort((a, b)=>a[0] - b[0]); U.lowIx = ys.slice(0, 48).map(q=>q[1]); }
  for (let i=0;i<P.count;i+=st){ m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < low) low = v.y; }
  for (const i of U.lowIx){ m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < low) low = v.y; }
  low -= hy; if (isFinite(low) && Math.abs(low) > 0.001){ e.root.position.y -= low; Rd.lift = (Rd.lift || 0) - low; e.holder.updateMatrixWorld(true); }
}
function m3dDragonKit(o){
  const n = o && o.mobk, R = n ? MOBK_RIGS[n] : null; if (!n) return null;
  if (!R){ if (MOBK_LIST[n]!==undefined) mobkLoad(n); return null; }   /* (not here yet: the old figure stands in) */
  if (R.flip) return m3dFlipKit(o, R);   /* (RS-979: a flippered swimmer, see m3dFlipKit) */
  if (!R.dragon) return m3dBeastKit(o, 'dragon');
  if (o.hydra) return m3dHydraKit(o, R);   /* (batch 13: the hydra's body and its five necks, see m3dHydraKit) */
  const S = MOBK_PARTS[n] && MOBK_PARTS[n].skin; if (!S || !Array.isArray(R.neckJ) || !Array.isArray(R.legs) || R.legs.length!==4) return null;
  const T = THREE, o2 = Object.assign({}, o); delete o2.mobk; delete o2.mobTint; delete o2.mobSkin;
  const old = m3dDragon(o2), om = M3D.meta.get(old); if (!om || !om.anim || !om.rig) return null;
  const geo = mobkDragonGeo(n, o.kitOwn ? {} : o); if (!geo) return null;   /* (RS-969 o.kitOwn: the picture's own colours, the portrait's scale for the stand-in only) */
  const ob = new T.Box3(); old.updateMatrixWorld(true); old.traverse(q=>{ if (q.isMesh && !q.isSprite) ob.expandByObject(q, true); });
  const oLen = ob.max.z - ob.min.z, k = (o.kitLen || DRK_KIT.len)*oLen/Math.max(0.05, R.L);   /* (as long nose to tail as the old figure, a little more) */
  const V3_ = a=>new T.Vector3(a[0]*k, a[1]*k, a[2]*k), sub = (a, b)=>[a[0] - b[0], a[1] - b[1], a[2] - b[2]], E0 = ()=>({ x:0, y:0, z:0 });
  const mats = {}, root = new T.Group(), rig = { legs:[], ears:[], mobkBeast:n, mobkDragon:1, kitK:k, drkKit:'kit', tilt:0 };
  const body = new T.Group(); body.position.copy(V3_(R.mid)); root.add(body); rig.body = body;
  const chest = new T.Group(); body.add(chest); rig.chest = chest;
  const NJ = R.neckJ, nn = NJ.length - 1, J = []; let par = chest, prev = R.mid;
  for (let i=0;i<nn;i++){ const g = new T.Group(); g.position.copy(V3_(sub(NJ[i], prev))); par.add(g); J.push(g); par = g; prev = NJ[i]; }
  const head = new T.Group(); head.position.copy(V3_(sub(NJ[nn], prev))); par.add(head); rig.head = head; rig.neck = J[0]; rig.neckJ = J;
  const jaw = new T.Group(); jaw.position.copy(V3_(sub(R.jaw[0], NJ[nn]))); head.add(jaw); rig.jaw = jaw;
  const nR = o.neckRest || DRK_KIT.neck, restE = J.map((_, i)=>({ x:nR[i] || 0, y:0, z:0 }));
  const mouth = V3_(sub(R.nose, NJ[nn])); mouth.y -= 0.02*k; mouth.z += 0.01*k;
  rig.necks = [{ J, rest:restE.map(e=>e.x), restE, head, hRest:DRK_KIT.head, hRest0:{ x:DRK_KIT.head, y:0, z:0 }, jaw, jRest:0, ph:0, mouth }];
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([fx, fz], i)=>{ if (R.biped && fz > 0) return; /* (RS-969: a wyvern's fore stubs hang in its chest) */ const P = R.legs[i], hip = new T.Group(), up = new T.Group(), knee = new T.Group(), ank = new T.Group(), paw = new T.Group();
    hip.position.copy(V3_(sub(P[0], R.mid))); (fz > 0 ? chest : body).add(hip); hip.add(up); knee.position.copy(V3_(sub(P[1], P[0]))); up.add(knee);
    ank.position.copy(V3_(sub(P[2], P[1]))); knee.add(ank); paw.position.copy(V3_(sub(P[3], P[2]))); ank.add(paw); paw.userData.toe = V3_(sub(P[4], P[3]));
    rig.legs.push({ hip, up, knee, ank, paw, foot:paw, fx, fz, nm:['FL', 'FR', 'HL', 'HR'][i], ph:(fx*fz > 0 ? 0 : Math.PI), r0:[E0(), E0(), E0(), E0()] }); });
  rig.tailJ = []; { let tp = body, pv = R.mid; for (const p of R.tail.slice(0, -1)){ const j = new T.Group(); j.position.copy(V3_(sub(p, pv))); tp.add(j); rig.tailJ.push({ j, x0:0, r0:E0() }); tp = j; pv = p; } }
  rig.tail = rig.tailJ[0].j;
  rig.dkW = (R.wings || []).map((w, i)=>{   /* (batch 15: a wingless kit - the dragon turtle - has none) */ const s = i ? 1 : -1, g = [], d0 = []; let pp = chest, pv = R.mid;
    if (R.wingRig===2) return mobkWingFollowMake(R, i, chest, V3_, sub);   /* (RS-977: wings rigged by wingrig.py follow the old figure's own wing turn) */
    for (let q=0;q<3;q++){ const x = new T.Group(); x.position.copy(V3_(sub(w[q], pv))); pp.add(x); g.push(x); pp = x; pv = w[q]; d0.push(sub(w[q+1], w[q])); }
    const F = o.wingDirs || (R.biped ? DRK_KIT.wdW : DRK_KIT.wd), aim = D=>mobkDragonAim(d0, D, s);
    return { g, s, d0, qf:aim(F.fold), qs:aim(F.spread), qd:aim(F.dead) }; });
  if (o.aura){ const sp = new T.Sprite(M3D.glowMat(m3dRgb(o.aura), 0.25)); sp.scale.setScalar(1.3); sp.position.y = 0.3; root.add(sp); }
  if (o.breath){ const sp = new T.Sprite(M3D.glowMat(m3dRgb(o.breath), 0.6)); sp.scale.setScalar(0.05*k); sp.position.copy(mouth); head.add(sp); rig.breath = sp; }
  if (Array.isArray(R.eyes) && R.eyes.length===2){ /* (lit eyes, as the old dragon's: small glowing beads where the kit's own are, in its eye colour) */
    const hx = m3dRgb(o.eyes, '#ffcc33'), ec = new T.Color(hx), em = new T.MeshStandardMaterial({ color:ec, emissive:ec, emissiveIntensity:0.45, roughness:0.15 }), eg = new T.SphereGeometry(0.011*R.H*k*(o.kitEyeK || 1), 14, 10); rig.eyes = [];   /* (RS-977 o.kitEyeK: the beads' size - the great wyrm's head is small on its long body) */
    for (const p of R.eyes){ const b = new T.Mesh(eg, em); b.position.copy(V3_(sub(o.kitEyeTo ? [p[0], p[1] + (R.nose[1] - p[1])*o.kitEyeTo, p[2] + (R.nose[2] - p[2])*o.kitEyeTo] : p, NJ[nn])));   /* (RS-977 o.kitEyeTo: the beads moved this share of the way to the nose, up and along - qrig.py found the great wyrm's eyes at its ears) */ b.scale.set(0.8, 1, 1.25); b.userData.part = 'eye'; head.add(b); rig.eyes.push(b); } mats.eye = em; }
  root.updateMatrixWorld(true); rig.y0 = body.position.y;
  const legB = { up:'up', low:'knee', meta:'ank', paw:'paw' }, LN = ['FL', 'FR', 'HL', 'HR'];
  const hostOf = nm=>{ if (nm==='body') return body; if (nm==='chest') return chest; if (nm==='neck') return J[0]; if (nm==='head') return head; if (nm==='jaw') return jaw;
    let m = /^neck(\d+)$/.exec(nm); if (m) return J[+m[1]]; m = /^tail(\d+)$/.exec(nm); if (m) return (rig.tailJ[+m[1]] || rig.tailJ[rig.tailJ.length - 1]).j;
    m = /^w([abc])\.([LR])$/.exec(nm); if (m) return rig.dkW[m[2]==='L' ? 0 : 1].g['abc'.indexOf(m[1])];
    m = /^(FL|FR|HL|HR)\.(\w+)$/.exec(nm); if (m){ const L = rig.legs.find(q=>q.nm===m[1]); return L ? L[legB[m[2]]] : chest; } return chest; };
  const bones = S.bones.map(nm=>{ const b = new T.Bone(); hostOf(nm).add(b); return b; }); root.updateMatrixWorld(true);
  const mt = m3dMat(mats, '#ffffff', 'scales', true); mt.side = T.DoubleSide; mt.roughness = DRK_KIT.rough; if (mt.normalScale) mt.normalScale.set(o.kitNrm != null ? o.kitNrm : 0.85, o.kitNrm != null ? o.kitNrm : 0.85); mt.userData.dkBack = 1; m3dRimify(mt);   /* (a dragon's scales, glossy; its inside, where the jaw opens or a cut shows, dark; batch 15 o.kitNrm: the tiled scales' relief fainter - the dragon turtle's own shell plates and scutes are in its paint) */
  const msh = new T.SkinnedMesh(geo, mt); msh.scale.setScalar(k); msh.castShadow = msh.receiveShadow = true; msh.userData.part = 'mobk'; root.add(msh); root.updateMatrixWorld(true);
  msh.bind(new T.Skeleton(bones)); rig.skf = msh;
  J.forEach((g, i)=>g.rotation.x = restE[i].x); head.rotation.x = DRK_KIT.head;
  if (R.wingRig===2) mobkWingFollowSet(o, R, rig, om, k);   /* (RS-977: after the bind, the wings turned and sized to the old figure's) */
  if (o.kitNeckStraight && Array.isArray(R.eyes) && R.eyes.length===2){ /* (batch 15: a head the picture turned to one side - the dragon turtle's - turned back to look along the body, the turn spread down the neck's links, after the bind) */
    const ex = (R.eyes[0][0] + R.eyes[1][0])/2, ez = (R.eyes[0][2] + R.eyes[1][2])/2, yw = -Math.atan2(ex - NJ[0][0], ez - NJ[0][2])*o.kitNeckStraight; J.forEach((g, i)=>{ restE[i].y = yw/J.length; g.rotation.y = restE[i].y; }); }
  if (o.kitTailStraight && Array.isArray(R.tail)){ const TP = [R.mid].concat(R.tail), ph = TP.slice(1).map((p, i)=>Math.atan2(-(p[0] - TP[i][0]), -(p[2] - TP[i][2]))); rig.tailJ.forEach((x, i)=>{ x.r0.y = -((ph[i + 1] || 0) - (i ? ph[i] || 0 : 0))*o.kitTailStraight; x.j.rotation.y = x.r0.y; }); }   /* (RS-969: a tail the mesh curls to one side laid out straight behind, after the bind - the wyvern's) */   /* (its neck's rest bend after the bind: bound as modelled, the hide then follows the bend) */
  rig.biped = !!R.biped; if (o.kitDead && DRK_KIT[o.kitDead]) rig.mkDead = DRK_KIT[o.kitDead];   /* (batch 15: a kit's own dead pose by name - the dragon turtle's DRK_KIT.deadT) */
  const nk0 = o.kitNeckRoot, tl0 = o.kitTailLevel || 0, jk0 = o.kitJawK, a0 = om.anim, anim = (r, t, mv, wind, strike, hurt, e)=>{ a0(r, t, mv, wind, strike, hurt, e); if (nk0 != null && r.necks[0]){ const N = r.necks[0], j = N.J[0], R0 = N.restE[0]; j.rotation.x = R0.x + (j.rotation.x - R0.x)*nk0; j.rotation.y = R0.y + (j.rotation.y - R0.y)*nk0; }   /* (batch 15 o.kitNeckRoot: the neck's root link swings this share of DRK's - the dragon turtle's neck leaves a rigid shell, and its whole swing tore the hide there) */ if (r.biped && r.tailJ[0]) r.tailJ[0].j.rotation.x += -r.body.rotation.x*1.4 + 0.18*wind; else if (tl0 && r.tailJ[0]) r.tailJ[0].j.rotation.x += -(r.body.rotation.x - (r.tilt || 0))*tl0; if (jk0 != null && r.jaw) r.jaw.rotation.x *= jk0;   /* (RS-977 o.kitJawK: the share of the old jaw's gape a kit's jaw opens - the great wyrm's mouth is modelled shut in a maned face, with no clean lip line to cut) */   /* (RS-977 o.kitTailLevel: a four-legged kit's long tail lies on the ground as modelled, and the body's lean back in the wind-up pushed it through the floor - the great wyrm's) */ mobkDragonWings(r, t, mv, wind, strike, e); };   /* (RS-969: a wyvern's long tail held level as it rears back, not swung into the ground) */
  M3D.meta.set(root, Object.assign({}, om, { rig, anim, kitOld:{ h:om.height, len:oLen } }));   /* (the old figure's height and foot: scaled and hit as before) */
  return root;
}
/* (batch 13) the hydra by image-to-3D: its body one hide (tools/mob3d/qrig.py's chain mode with headless: the picture's own head and neck
   cut off at the shoulders, the hole capped, the stump on the neck's root bone), laid out as the dragon kit's on its own joints; and five
   copies of ONE neck-and-head hide (tools/mob3d/srig.py, the 'hydraneck' kit: a straightened neck with its head carried whole, rigidHead,
   and a jaw cut along the mouth), each its own skinned mesh on a chain of its own copied from the old figure's neck (five links, the head
   and the jaw), rooted round the stump. The old hydra (DRK's, the same portrait without its kit) is built for its meta, and its anim
   drives the copy: the necks' sway, rear and bite, every jaw. The neck hide's 40 spine bones are folded onto the chain's seven at load
   (mobkHydraNeckGeo), bound straight along the first link and then bent to the old necks' rest; thicker toward the shoulders
   (HYD_KIT.base: the picture's neck runs on into a thin tail). It dies as the dragon kit does, belly down, the necks fanned out flat on
   the ground (mobkHydraDead) */
const HYD_KIT = { zh:0.86, len:0.68, at:0.5, base:1.8, girth:1.3, head:1.2, fat:1, reach:1.15, pitch:0.25, lift:0.25, spread:1.15, fan:1.1, lean:0.15, dead:[0.5, -0.12, -0.14, -0.12, -0.08], deadBend:0.6, deadS:[0.8, 1, -0.4, -1, -0.8], deadHead:0.05, deadFan:1.35 };
function mobkHydraNeckGeo(nk, Ln, zh){
  const key = nk + '|' + Ln.map(x=>x.toFixed(3)).join(',') + '|' + zh; const C = MOBK_SGEO.__h || (MOBK_SGEO.__h = {}); if (C[key]) return C[key];
  const g0 = mobkSerpGeo(nk), R = MOBK_RIGS[nk]; if (!g0 || !R) return null; const T = THREE, nb = R.n, P0 = g0.attributes.position, nv = P0.count;
  const pf = Array.isArray(R.prof) ? R.prof : [], rp = p=>Math.max(1e-3, ((p[1] - p[2])/2 + p[3])/2), cy = p=>(p[1] + p[2])/2;
  const at = (s, f)=>{ if (!pf.length) return f===rp ? R.R : 0; let i = 0; while (i < pf.length - 2 && pf[i+1][0] < s) i++; const a = pf[i], b = pf[i + 1] || a, t = b[0] > a[0] ? Math.max(0, Math.min(1, (s - a[0])/(b[0] - a[0]))) : 0; return f(a)*(1 - t) + f(b)*t; };
  const rh = at(zh*0.9, rp), pos = new Float32Array(P0.array);
  for (let i=0;i<nv;i++){ const z = pos[i*3+2]; if (z >= zh*0.9) continue; const u = Math.max(0, z/(zh*0.9)), want = rh*(1 + (HYD_KIT.base - 1)*Math.pow(1 - u, 1.3)), f = Math.min(6, want/at(z, rp)), c = at(z, cy);
    pos[i*3] *= f; pos[i*3+1] = c + (pos[i*3+1] - c)*f; }   /* (the picture's neck runs on into a thin tail: as thick at the shoulders as the old necks, tapering to the head as drawn) */
  for (let i=0;i<nv;i++){ const z = pos[i*3+2]; if (z >= zh) continue; const g = 1 + (HYD_KIT.girth - 1)*Math.min(1, (zh - z)/0.12), c = at(z, cy); pos[i*3] *= g; pos[i*3+1] = c + (pos[i*3+1] - c)*g; }   /* (a muscular neck, its girth eased back to the head's own just behind the skull; the head is made bigger by its bone, HYD_KIT.head, so its hide texture, read off the points' own z, stays as it was) */
  const L = Ln[Ln.length - 1], mid = Ln.slice(0, -1).map((c, i)=>(c + Ln[i + 1])/2).concat([L]);   /* (each link's weight peaks at its middle; the head's from its pivot on) */
  const si = g0.attributes.skinIndex.array, sw = g0.attributes.skinWeight.array, SI = new Uint16Array(nv*4), SW = new Float32Array(nv*4), w = new Float32Array(7);
  for (let i=0;i<nv;i++){ w.fill(0);
    for (let q=0;q<4;q++){ const b = si[i*4+q], ww = sw[i*4+q]; if (!(ww > 0)) continue; if (b >= nb){ w[6] += ww; continue; }
      const zz = b/(nb - 1); if (zz >= zh){ w[5] += ww; continue; } const u = zz/zh*L; let j = 0; while (j < 5 && mid[j] < u) j++;
      if (j===0) w[0] += ww; else { const a = mid[j - 1], c = mid[j], t = c > a ? (u - a)/(c - a) : 1; w[j - 1] += ww*(1 - t); w[j] += ww*t; } }
    const ix = [0, 1, 2, 3, 4, 5, 6].sort((a, b)=>w[b] - w[a]).slice(0, 4), tot = ix.reduce((s, k)=>s + w[k], 0) || 1; ix.forEach((k, q)=>{ SI[i*4+q] = k; SW[i*4+q] = w[k]/tot; }); }
  const g = new T.BufferGeometry(); for (const k in g0.attributes) if (k!=='skinIndex' && k!=='skinWeight' && k!=='position') g.setAttribute(k, g0.attributes[k]);
  g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('skinIndex', new T.BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(SW, 4)); g.setIndex(g0.index);
  g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere(); return (C[key] = g);
}
function m3dHydraKit(o, R){
  const n = o.mobk, nk = (o.kitNeck && o.kitNeck.mobk) || 'hydraneck', RN = MOBK_RIGS[nk]; if (!RN){ if (MOBK_LIST[nk]!==undefined) mobkLoad(nk); return null; }   /* (both kits or the old figure) */
  const S = MOBK_PARTS[n] && MOBK_PARTS[n].skin; if (!S || !RN.serpent || !Array.isArray(R.neckJ) || !Array.isArray(R.legs) || R.legs.length!==4 || !Array.isArray(R.tail)) return null;
  const T = THREE, o2 = Object.assign({}, o); delete o2.mobk; delete o2.mobTint; delete o2.kitNeck;
  const old = m3dDragon(o2), om = M3D.meta.get(old); if (!om || !om.anim || !om.rig || !om.rig.necks || om.rig.necks.length < 2) return null;
  const geo = mobkDragonGeo(n, o.kitOwn ? {} : o); if (!geo) return null;
  const ob = new T.Box3(); old.updateMatrixWorld(true); old.traverse(q=>{ if (q.isMesh && !q.isSprite) ob.expandByObject(q, true); });
  const oLen = ob.max.z - ob.min.z, k = (o.kitLen || HYD_KIT.len)*oLen/Math.max(0.05, R.L);
  const V3_ = a=>new T.Vector3(a[0]*k, a[1]*k, a[2]*k), sub = (a, b)=>[a[0] - b[0], a[1] - b[1], a[2] - b[2]], E0 = ()=>({ x:0, y:0, z:0 });
  const mats = {}, root = new T.Group(), rig = { legs:[], ears:[], mobkBeast:n, mobkDragon:1, mobkHydra:1, kitK:k, drkKit:'hydra', tilt:0, necks:[], hydN:[] };
  const body = new T.Group(); body.position.copy(V3_(R.mid)); root.add(body); rig.body = body;
  const chest = new T.Group(); body.add(chest); rig.chest = chest;
  const NJ = R.neckJ, nn = NJ.length - 1, J = []; let par = chest, prev = R.mid;   /* (the stump's own joints, still: the body hide's neck root is bound to them) */
  for (let i=0;i<nn;i++){ const g = new T.Group(); g.position.copy(V3_(sub(NJ[i], prev))); par.add(g); J.push(g); par = g; prev = NJ[i]; }
  const sHead = new T.Group(); sHead.position.copy(V3_(sub(NJ[nn], prev))); par.add(sHead); const sJaw = new T.Group(); sHead.add(sJaw); rig.neck = J[0]; rig.neckJ = J;
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([fx, fz], i)=>{ const P = R.legs[i], hip = new T.Group(), up = new T.Group(), knee = new T.Group(), ank = new T.Group(), paw = new T.Group();
    hip.position.copy(V3_(sub(P[0], R.mid))); (fz > 0 ? chest : body).add(hip); hip.add(up); knee.position.copy(V3_(sub(P[1], P[0]))); up.add(knee);
    ank.position.copy(V3_(sub(P[2], P[1]))); knee.add(ank); paw.position.copy(V3_(sub(P[3], P[2]))); ank.add(paw); paw.userData.toe = V3_(sub(P[4], P[3]));
    rig.legs.push({ hip, up, knee, ank, paw, foot:paw, fx, fz, nm:['FL', 'FR', 'HL', 'HR'][i], ph:(fx*fz > 0 ? 0 : Math.PI), r0:[E0(), E0(), E0(), E0()] }); });
  rig.tailJ = []; { let tp = body, pv = R.mid; for (const p of R.tail.slice(0, -1)){ const j = new T.Group(); j.position.copy(V3_(sub(p, pv))); tp.add(j); rig.tailJ.push({ j, x0:0, r0:E0() }); tp = j; pv = p; } }
  rig.tail = rig.tailJ[0].j;
  if (o.aura){ const sp = new T.Sprite(M3D.glowMat(m3dRgb(o.aura), 0.25)); sp.scale.setScalar(1.3); sp.position.y = 0.3; root.add(sp); }
  root.updateMatrixWorld(true); rig.y0 = body.position.y;
  const legB = { up:'up', low:'knee', meta:'ank', paw:'paw' };
  const hostOf = nm=>{ if (nm==='body') return body; if (nm==='chest') return chest; if (nm==='neck') return J[0]; if (nm==='head') return sHead; if (nm==='jaw') return sJaw;
    let m = /^neck(\d+)$/.exec(nm); if (m) return J[+m[1]] || sHead; m = /^tail(\d+)$/.exec(nm); if (m) return (rig.tailJ[+m[1]] || rig.tailJ[rig.tailJ.length - 1]).j;
    m = /^(FL|FR|HL|HR)\.(\w+)$/.exec(nm); if (m){ const L = rig.legs.find(q=>q.nm===m[1]); return L ? L[legB[m[2]]] : chest; } return chest; };
  const bones = S.bones.map(nm=>{ const b = new T.Bone(); hostOf(nm).add(b); return b; }); root.updateMatrixWorld(true);
  const mt = m3dMat(mats, '#ffffff', 'scales', true); mt.side = T.DoubleSide; mt.roughness = DRK_KIT.rough; if (mt.normalScale) mt.normalScale.set(0.85, 0.85); mt.userData.dkBack = 1; m3dRimify(mt);
  const msh = new T.SkinnedMesh(geo, mt); msh.scale.setScalar(k); msh.castShadow = msh.receiveShadow = true; msh.userData.part = 'mobk'; root.add(msh); root.updateMatrixWorld(true);
  msh.bind(new T.Skeleton(bones)); rig.skf = msh;
  J.forEach(g=>g.rotation.x = 0);
  /* the five necks: each the old figure's chain copied (its links' places and turns, the head and the jaw), rooted round the stump */
  const or = om.rig, oB = or.body; oB.updateMatrixWorld(true); const iB = new T.Matrix4().copy(oB.matrixWorld).invert(), Ms = or.necks.map(N=>new T.Matrix4().multiplyMatrices(iB, N.J[0].matrixWorld));
  const mean = new T.Vector3(); Ms.forEach(M=>mean.add(new T.Vector3().setFromMatrixPosition(M))); mean.multiplyScalar(1/Ms.length);
  const tgt = V3_(sub(NJ[0], R.mid)).lerp(V3_(sub(NJ[Math.min(1, nn)], R.mid)), o.kitNeckAt==null ? HYD_KIT.at : o.kitNeckAt);
  const nmt = m3dMat(mats, '#ffffff', 'scales', true).clone(); nmt.side = T.DoubleSide; nmt.roughness = SRP_KIT.rough; if (nmt.normalScale) nmt.normalScale.set(0.6, 0.6); if (mobkSerpTex(nk)){ nmt.userData.stex = nk; nmt.userData.stTint = o.kitDye ? { dye:o.kitDye, tint:o.kitTint || null } : o.kitTint || null; if (o.kitGlow) mt.userData.stTint = Object.assign(typeof mt.userData.stTint==='object' && mt.userData.stTint ? mt.userData.stTint : { tint:mt.userData.stTint }, { glow:o.kitGlow }); } m3dRimify(nmt);
  const zh = o.kitHeadAt || HYD_KIT.zh;   /* (where the neck hide's head begins, along its straightened length: the head carried whole from there) */
  or.necks.forEach((N, ni)=>{ const M = Ms[ni], p = new T.Vector3(), q = new T.Quaternion(), sc = new T.Vector3(); M.decompose(p, q, sc); p.sub(mean).multiplyScalar(HYD_KIT.spread).add(tgt); { const side = (Ms.length > 1 ? (ni - (Ms.length - 1)/2)/((Ms.length - 1)/2) : 0), e = new T.Euler().setFromQuaternion(q, 'YXZ'); e.y *= HYD_KIT.fan; e.z *= HYD_KIT.fan; e.x += HYD_KIT.pitch - Math.abs(side)*HYD_KIT.lift; q.setFromEuler(e); q.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -side*HYD_KIT.lean)); }   /* (fanned wider than the old necks: the hide's necks are rounder and would crowd) */
    const j0 = new T.Group(); j0.position.copy(p); j0.quaternion.copy(q); chest.add(j0); const NJs = [j0]; let pp = j0;
    for (let i=1;i<N.J.length;i++){ const g = new T.Group(); g.position.copy(N.J[i].position).multiplyScalar(HYD_KIT.reach); g.quaternion.copy(N.J[i].quaternion); pp.add(g); NJs.push(g); pp = g; }
    const hd = new T.Group(); hd.position.copy(N.head.position).multiplyScalar(HYD_KIT.reach); hd.quaternion.copy(N.head.quaternion); pp.add(hd);
    const jw = new T.Group(); jw.position.copy(N.jaw.position); jw.quaternion.copy(N.jaw.quaternion); N.jaw.parent===N.head ? hd.add(jw) : hd.add(jw);
    const Ln = [0]; for (let i=1;i<NJs.length;i++) Ln.push(Ln[i - 1] + NJs[i].position.length()); Ln.push(Ln[Ln.length - 1] + hd.position.length());
    const ng = mobkHydraNeckGeo(nk, Ln, zh); if (!ng) return; const kk = Ln[Ln.length - 1]/zh;
    const jk = new T.Group(); jk.position.set(0, RN.jaw[1]*kk, (RN.jaw[2] - zh)*kk); hd.add(jk);
    const keep = NJs.slice(1).map(g=>g.quaternion.clone()).concat([hd.quaternion.clone()]); NJs.slice(1).forEach(g=>g.quaternion.identity()); hd.quaternion.identity(); hd.position.set(0, 0, hd.position.length());
    NJs.slice(1).forEach(g=>g.position.set(0, 0, g.position.length())); root.updateMatrixWorld(true);   /* (bound straight along the first link: the hide was straightened so) */
    const bn = NJs.concat([hd, jk]).map(h=>{ const b = new T.Bone(); h.add(b); return b; });
    const m = new T.SkinnedMesh(ng, nmt); j0.matrixWorld.decompose(m.position, m.quaternion, sc); m.scale.set(kk*HYD_KIT.fat, kk*HYD_KIT.fat, kk); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.part = 'mobk'; root.add(m); root.updateMatrixWorld(true);
    m.bind(new T.Skeleton(bn));
    NJs.slice(1).forEach((g, i)=>{ g.position.copy(N.J[i + 1].position).multiplyScalar(HYD_KIT.reach); g.quaternion.copy(keep[i]); }); hd.position.copy(N.head.position).multiplyScalar(HYD_KIT.reach); hd.quaternion.copy(keep[keep.length - 1]); hd.scale.setScalar(HYD_KIT.head);   /* (the necks a little longer than the old ones, the heads bigger: five heads that read at play distance) */
    const yaw = new T.Euler().setFromQuaternion(q, 'YXZ').y;
    rig.necks.push({ J:NJs, rest:N.rest.slice(), restE:N.restE.map((e, i)=>i ? { x:e.x, y:e.y, z:e.z } : { x:j0.rotation.x, y:j0.rotation.y, z:j0.rotation.z }),   /* (the root link's rest its own, fanned) */ head:hd, hRest:N.hRest, hRest0:{ x:N.hRest0.x, y:N.hRest0.y, z:N.hRest0.z }, jaw:jw, jRest:N.jRest, ph:N.ph });
    rig.hydN.push({ J:NJs, head:hd, jk, jw, jRest:N.jRest, msh:m, yaw, q0:q.clone(), bend:(ni % 2 ? 1 : -1)*(ni===2 ? 0.5 : 1) }); });
  if (!rig.hydN.length) return null;
  const mid = rig.necks[Math.floor(rig.necks.length/2)]; rig.head = mid.head; rig.jaw = mid.jaw;
  const a0 = om.anim, anim = (r, t, mv, wind, strike, hurt, e)=>{ a0(r, t, mv, wind, strike, hurt, e); for (const H of r.hydN) H.jk.rotation.x = Math.max(0, H.jw.rotation.x - H.jRest)*(o.kitJaw || 1.4); };
  M3D.meta.set(root, Object.assign({}, om, { rig, anim, kitOld:{ h:om.height, len:oLen } }));
  return root;
}
/* a hydra lying dead: each neck from its shoulder down to the ground and out along it, fanned wider than it stood, the heads flat */
/* (batch 13) a dying two-legged kit's tail (rig.tfxTail, one stiff bone: a demon's long curled tail) is turned as it falls so the plane it curls in
   lies flat on the floor, not arcing up into the air from a body on its back. Its plane is found once from its own skin, in the bone's frame. */
function mobkTailFlat(e, r, C){ const T = THREE, g = r.tfxTail, M = r.skf; if (!g || !M || !M.skeleton) return;
  if (!C.tf){ C.tf = { n:null };
    try{ const bi = []; M.skeleton.bones.forEach((b, i)=>{ if (b.parent===g || b===g) bi.push(i); }); if (!bi.length) return;
      e.holder.updateMatrixWorld(true); M.skeleton.update(); const SI = M.geometry.attributes.skinIndex, SW = M.geometry.attributes.skinWeight, inv = new T.Matrix4().copy(g.matrixWorld).invert(), P = [];
      for (let i=0;i<SI.count && P.length < 600;i+=2){ let w = 0; for (let c=0;c<4;c++) if (bi.indexOf(SI.getComponent(i, c)) >= 0) w += SW.getComponent(i, c); if (w < 0.8) continue;
        const v = M.getVertexPosition(i, new T.Vector3()); M.applyBoneTransform(i, v); v.applyMatrix4(M.matrixWorld).applyMatrix4(inv); P.push(v); }
      if (P.length < 12) return; const c = P.reduce((a, p)=>a.add(p), new T.Vector3()).multiplyScalar(1/P.length), cv = [0, 0, 0, 0, 0, 0, 0, 0, 0];
      for (const p of P){ const d = [p.x - c.x, p.y - c.y, p.z - c.z]; for (let a=0;a<3;a++) for (let b=0;b<3;b++) cv[a*3 + b] += d[a]*d[b]; }
      const pw = (v, dfl)=>{ for (let it=0;it<40;it++){ const x = [0, 1, 2].map(a=>cv[a*3]*v.x + cv[a*3 + 1]*v.y + cv[a*3 + 2]*v.z); v.set(x[0], x[1], x[2]); if (dfl) v.addScaledVector(dfl, -v.dot(dfl)); v.normalize(); } return v; };
      const a1 = pw(new T.Vector3(1, 0.3, 0.2).normalize()), a2 = pw(new T.Vector3(0.2, 1, 0.3).normalize(), a1); C.tf.n = new T.Vector3().crossVectors(a1, a2).normalize(); C.tf.q0 = g.quaternion.clone();
    }catch(err){ C.tf.n = null; } }
  const F = C.tf; if (!F.n) return; const k0 = Math.min(1, C.t/0.8), k = k0*k0*(3 - 2*k0);
  const qW = g.parent.getWorldQuaternion(new T.Quaternion()), nw = F.n.clone().applyQuaternion(qW.clone().multiply(F.q0)), up = new T.Vector3(0, nw.y < 0 ? -1 : 1, 0);
  const qA = new T.Quaternion().setFromUnitVectors(nw, up), tq = qW.clone().invert().multiply(qA).multiply(qW).multiply(F.q0); g.quaternion.copy(F.q0).slerp(tq, k); }
/* (RS-976) a dead kit's cape laid down: a cape hung behind the back is one stiff sheet on the hips, and a body that fell on its side
   stood it up beside itself like a wall. Its sheet (the points bone 15 holds, cape.py: its plane from their spread, as mobkTailFlat
   finds a tail's) is pressed toward the floor by how far it stands off level - over the back of a body face down or under one face up
   it is level, and left as it lies - down to CAPE_FLAT.sq of its height once it stands CAPE_FLAT.tilt of a quarter turn off level: the
   cloth lies crumpled on the ground behind the back. (Turning it level about its top, CAPE_FLAT.turn, tore it from the waist and swung it
   out behind as a board: off.) Over the 0.8 s of the fall (CAPE_FLAT.t) */
const CAPE_FLAT = { t:0.8, sq:0.05, tilt:0.25, turn:0 };
function mobkCapeFlat(e, r, C){ const T = THREE, g = r.mkCape, M = r.skf; if (!g || !M || !M.skeleton) return;
  if (!C.cf){ C.cf = { n:null };
    try{ const bi = M.skeleton.bones.findIndex(b=>b.parent===g); if (bi < 0) return;
      const SI = M.geometry.attributes.skinIndex, SW = M.geometry.attributes.skinWeight, PA = M.geometry.attributes.position, inv = new T.Matrix4().multiplyMatrices(M.skeleton.boneInverses[bi], M.bindMatrix), P = [];   /* (the bind pose in the bone's frame - the bone sits on g unturned - whatever pose the body is in) */
      for (let i=0;i<SI.count && P.length < 800;i+=2){ let w = 0; for (let c=0;c<4;c++) if (SI.getComponent(i, c)===bi) w += SW.getComponent(i, c); if (w < 0.8) continue;
        P.push(new T.Vector3().fromBufferAttribute(PA, i).applyMatrix4(inv)); }
      if (P.length < 12) return; const c = P.reduce((a, p)=>a.add(p), new T.Vector3()).multiplyScalar(1/P.length), cv = [0, 0, 0, 0, 0, 0, 0, 0, 0];
      for (const p of P){ const d = [p.x - c.x, p.y - c.y, p.z - c.z]; for (let a=0;a<3;a++) for (let b=0;b<3;b++) cv[a*3 + b] += d[a]*d[b]; }
      const pw = (v, dfl)=>{ for (let it=0;it<40;it++){ const x = [0, 1, 2].map(a=>cv[a*3]*v.x + cv[a*3 + 1]*v.y + cv[a*3 + 2]*v.z); v.set(x[0], x[1], x[2]); if (dfl) v.addScaledVector(dfl, -v.dot(dfl)); v.normalize(); } return v; };
      const a1 = pw(new T.Vector3(0.1, 1, 0.2).normalize()), a2 = pw(new T.Vector3(1, 0.1, 0.3).normalize(), a1); C.cf.n = new T.Vector3().crossVectors(a1, a2).normalize(); C.cf.q0 = g.quaternion.clone(); C.cf.p0 = g.position.clone(); C.cf.c = c;
    }catch(err){ C.cf.n = null; } }
  const F = C.cf; if (!F.n) return; const k0 = Math.min(1, C.t/CAPE_FLAT.t), k = k0*k0*(3 - 2*k0);
  g.matrixAutoUpdate = true; g.position.copy(F.p0); g.scale.set(1, 1, 1); g.quaternion.copy(F.q0); g.updateMatrixWorld(true);
  const qW = g.parent.getWorldQuaternion(new T.Quaternion()), nw = F.n.clone().applyQuaternion(qW.clone().multiply(F.q0)), up = new T.Vector3(0, nw.y < 0 ? -1 : 1, 0), tilt = 1 - Math.abs(nw.y);
  if (CAPE_FLAT.turn){ const qA = new T.Quaternion().setFromUnitVectors(nw, up), tq = qW.clone().invert().multiply(qA).multiply(qW).multiply(F.q0); g.quaternion.copy(F.q0).slerp(tq, k*CAPE_FLAT.turn); g.updateMatrixWorld(true); }   /* (turning it level about its top tore it from the waist and swung it out behind as a board: off) */
  const f = 1 - (1 - CAPE_FLAT.sq)*Math.min(1, tilt/CAPE_FLAT.tilt)*k; if (f > 0.999) return;   /* (pressed toward the floor: the sheet's world heights scaled about the floor by f) */
  const fy = e.holder.matrixWorld.elements[13], S = new T.Matrix4().set(1, 0, 0, 0, 0, f, 0, fy*(1 - f), 0, 0, 1, 0, 0, 0, 0, 1), Wm = S.multiply(g.matrixWorld);
  g.matrixAutoUpdate = false; g.matrix.copy(g.parent.matrixWorld).invert().multiply(Wm); g.matrixWorld.copy(Wm); for (const ch of g.children) ch.updateMatrixWorld(true); }
/* (RS-976) a dead winged kit's wing that the fall left standing up off the body - lying on its side, the upper wing stood straight up in
   the air from the shoulder, its membrane stretched taut like a sail - is pressed down toward its own root: the wing's world heights over
   its root scaled by f, by how far its wrist points up from the root (WING_FLAT.f once it points WING_FLAT.up of the way straight up),
   eased in over WING_FLAT.t s. A wing hanging down is left as it lies (it lies on the floor). Called before the floor lift (m3dKitLift),
   so the body is still set down by what it shows */
const WING_FLAT = { f:0.3, up:0.3, t:0.8 };
function mobkWingFlat(e){ const T = THREE, r = e.rig, C = e.chain, S = mobkWingFlat; if (!r || !r.mkWings || !C) return; const k0 = Math.min(1, C.t/WING_FLAT.t), k = k0*k0*(3 - 2*k0);
  const v = S.v || (S.v = new T.Vector3()), w = S.w || (S.w = new T.Vector3()), M = S.M || (S.M = new T.Matrix4());
  for (const W of r.mkWings){ const g = W.a; g.matrixAutoUpdate = true; g.updateMatrix(); g.matrixWorld.multiplyMatrices(g.parent.matrixWorld, g.matrix); W.b.updateMatrixWorld(true);
    v.setFromMatrixPosition(g.matrixWorld); w.setFromMatrixPosition(W.b.matrixWorld); const d = v.distanceTo(w), up = d > 1e-5 ? Math.max(0, w.y - v.y)/d : 0;
    const f = 1 - (1 - WING_FLAT.f)*Math.min(1, up/WING_FLAT.up)*k; if (f > 0.999) continue; const ry = v.y;
    M.set(1, 0, 0, 0, 0, f, 0, ry*(1 - f), 0, 0, 1, 0, 0, 0, 0, 1).multiply(g.matrixWorld); g.matrixAutoUpdate = false; g.matrix.copy(g.parent.matrixWorld).invert().multiply(M); g.matrixWorld.copy(M);
    for (const ch of g.children) ch.updateMatrixWorld(true); } }
function mobkHydraDead(r, k){ const T = THREE, D = HYD_KIT.dead, S = mobkHydraDead, q = S.q || (S.q = new T.Quaternion()), e = S.e || (S.e = new T.Euler());
  for (const H of r.hydN){ if (!H.dq) H.dq = H.J.map((_, i)=>new T.Quaternion().setFromEuler(i ? new T.Euler(D[i] || 0, (H.bend || 0)*HYD_KIT.deadBend*(HYD_KIT.deadS[i - 1] == null ? 1 : HYD_KIT.deadS[i - 1]), 0) : new T.Euler(D[0], H.yaw*HYD_KIT.deadFan, 0, 'YXZ')));   /* (each link turned a little the same way: a loose curve along the ground, the next neck curving the other way) */
    H.J.forEach((g, i)=>g.quaternion.slerp(H.dq[i], k)); q.setFromEuler(e.set(HYD_KIT.deadHead, 0, 0)); H.head.quaternion.slerp(q, k); H.jk.rotation.x *= 1 - k*0.6; } }
/* (RS-968) crocodiles by image-to-3D (tools/mob3d/qrig.py's chain mode with two neck links, a jaw and eight tail bones; groundFit
   levels the mesh a picture taken from a little above left tilted): one skinned hide on its own joints, laid out as the dragon kit's
   (necks[0], legs with feet, tailJ), the old crocodile (m3dFrog's croc, the same portrait without its kit) built for its length and
   meta - the kit is as long nose to tail as it was (CRK_KIT.len), scaled and hit as before. Its own walk after the old one: a low
   sprawling gait, the legs swinging round the shoulder and hip and lifting out to the side by diagonal pairs, the body swaying,
   the tail waving down its chain; it draws back with its jaws wide and lunges, twisting its head into the bite. The sacred crocodile's
   gold collar and the ammit's mane sit round its neck (sized from the hide there). Dies on its belly, legs out flat, the tail curved
   (CRK_KIT.dead through mobkBeastRest, as the dragon kit) */
const CRK_KIT = { len:1.0, uv:14, rough:0.55, jaw:0.7, dead:{ fore:[0.25, 0.3, -0.15, 0.1, 0], hind:[-0.25, 0.3, 0.15, -0.1, 0], neck:[0.12, 0.06], neckY:0.14, head:0.04, tail:[0.04, 0, 0, 0, 0, 0, 0, 0], tailY:-0.16, pitch:0, roll:0.2, jaw:0.17 } };   /* (RS-975: roll, a slight lean onto the side it falls to (radians), and jaw, the dead jaw hanging slack (CRK_KIT.jaw's share): it lay as it stood, jaw shut) */
function m3dCrocKit(o){
  const n = o && o.mobk, R = n ? MOBK_RIGS[n] : null; if (!n) return null;
  if (!R){ if (MOBK_LIST[n]!==undefined) mobkLoad(n); return null; }   /* (not here yet: the old figure stands in) */
  const S = MOBK_PARTS[n] && MOBK_PARTS[n].skin; if (!S || !R.dragon || !Array.isArray(R.neckJ) || !Array.isArray(R.legs) || R.legs.length!==4 || !Array.isArray(R.tail)) return null;
  const T = THREE, o2 = Object.assign({}, o); delete o2.mobk;
  const old = m3dFrog(o2), om = M3D.meta.get(old); if (!om || !om.rig) return null;
  const geo = mobkDragonGeo(n, o.kitScale ? { scale:o.kitScale, belly:o.kitBelly } : {}); if (!geo) return null;
  const ob = new T.Box3(); old.updateMatrixWorld(true); old.traverse(q=>{ if (q.isMesh && !q.isSprite) ob.expandByObject(q, true); });
  const TP = R.tail, phi = [], arc = TP.slice(1).reduce((a, p, i)=>{ const dx = p[0] - TP[i][0], dz = p[2] - TP[i][2]; phi.push(Math.atan2(-dx, -dz)); return a + Math.hypot(dx, dz); }, 0);   /* (the tail as modelled curves away to one side: laid straight out behind by its joints' rest turns, and the kit sized by that straight length) */
  const oLen = ob.max.z - ob.min.z, Lst = Math.max(R.L*0.5, R.nose[2] - (TP[0][2] - arc)), k = (o.kitLen || CRK_KIT.len)*oLen/Math.max(0.05, Lst);
  const V3_ = a=>new T.Vector3(a[0]*k, a[1]*k, a[2]*k), sub = (a, b)=>[a[0] - b[0], a[1] - b[1], a[2] - b[2]], E0 = ()=>({ x:0, y:0, z:0 });
  const mats = {}, root = new T.Group(), rig = { legs:[], ears:[], mobkBeast:n, mobkDragon:1, mobkCroc:1, mkDead:CRK_KIT.dead, dragon:true, kitK:k, drkKit:'croc', tilt:0 };
  const body = new T.Group(); body.position.copy(V3_(R.mid)); root.add(body); rig.body = body;
  const NJ = R.neckJ, nn = NJ.length - 1, J = [], CM = [(R.mid[0] + NJ[0][0])/2, (R.mid[1] + NJ[0][1])/2, (R.mid[2] + NJ[0][2])/2];   /* (the chest half way to the neck: at the body's origin it put the dying chain's neck root on its tail root) */
  const chest = new T.Group(); chest.position.copy(V3_(sub(CM, R.mid))); body.add(chest); rig.chest = chest;
  let par = chest, prev = CM;
  for (let i=0;i<nn;i++){ const g = new T.Group(); g.position.copy(V3_(sub(NJ[i], prev))); par.add(g); J.push(g); par = g; prev = NJ[i]; }
  const head = new T.Group(); head.position.copy(V3_(sub(NJ[nn], prev))); par.add(head); rig.head = head; rig.neck = J[0]; rig.neckJ = J;
  const jaw = new T.Group(); jaw.position.copy(V3_(sub(R.jaw[0], NJ[nn]))); head.add(jaw); rig.jaw = jaw;
  rig.necks = [{ J, rest:J.map(()=>0), restE:J.map(E0), head, hRest:0, hRest0:E0(), jaw, jRest:0, ph:0, mouth:V3_(sub(R.nose, NJ[nn])) }];
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([fx, fz], i)=>{ const P = R.legs[i], hip = new T.Group(), up = new T.Group(), knee = new T.Group(), ank = new T.Group(), paw = new T.Group();
    hip.position.copy(V3_(sub(P[0], fz > 0 ? CM : R.mid))); (fz > 0 ? chest : body).add(hip); hip.add(up); knee.position.copy(V3_(sub(P[1], P[0]))); up.add(knee);
    ank.position.copy(V3_(sub(P[2], P[1]))); knee.add(ank); paw.position.copy(V3_(sub(P[3], P[2]))); ank.add(paw); paw.userData.toe = V3_(sub(P[4], P[3]));
    rig.legs.push({ hip, up, knee, ank, paw, foot:paw, fx, fz, ph:(fx*fz > 0 ? 0 : Math.PI), r0:[E0(), E0(), E0(), E0()] }); });
  rig.tailJ = []; { let tp = body, pv = R.mid; for (const p of R.tail.slice(0, -1)){ const j = new T.Group(); j.position.copy(V3_(sub(p, pv))); tp.add(j); rig.tailJ.push({ j, x0:0, r0:E0(), ry:0 }); tp = j; pv = p; } }
  rig.tail = rig.tailJ[0].j;
  root.updateMatrixWorld(true); rig.y0 = body.position.y; rig.z0 = body.position.z;
  if (o.sacred || o.mane){ /* (round the neck where the first link sits: its radius from the hide's own points there, as modelled) */
    const Pg = geo.attributes.position, c0 = NJ[0], c1 = NJ[Math.min(1, nn)], cz = (c0[2] + c1[2])/2, cy = (c0[1] + c1[1])/2, ds = [];
    const SI = geo.attributes.skinIndex, nb = new Set(['neck', 'neck1'].map(x=>S.bones.indexOf(x)).filter(x=>x >= 0));   /* (the neck's own points: the shoulders and forelegs share its band) */
    for (let i=0;i<Pg.count;i++) if (Math.abs(Pg.getZ(i) - cz) < 0.06*R.H && nb.has(SI.getX(i))) ds.push(Math.hypot(Pg.getX(i) - (c0[0] + c1[0])/2, Pg.getY(i) - cy));
    ds.sort((a, b)=>a - b); const rr = (ds.length > 8 ? ds[Math.floor(ds.length*0.8)] : 0.15*R.H)*k, ring = new T.Group(); ring.position.copy(V3_(sub([(c0[0] + c1[0])/2, cy, cz], NJ[0]))); J[0].add(ring);
    if (o.sacred){ const gm = new T.MeshStandardMaterial({ color:new T.Color('#e8b840'), roughness:0.25, metalness:0.85 }); m3dRimify(gm); const col = new T.Mesh(new T.TorusGeometry(rr*1.04, rr*0.14, 16, 48), gm); ring.add(col);
      for (let i=0;i<9;i++){ const a = Math.PI - 1.4 + i*0.35, gem = new T.Mesh(new T.SphereGeometry(rr*0.11, 14, 10), new T.MeshStandardMaterial({ color:new T.Color(i%2 ? '#2a5ad0' : '#c83a2a'), roughness:0.15, metalness:0.1 })); gem.position.set(Math.sin(a)*rr*1.06, Math.cos(a)*rr*1.06, rr*0.13); ring.add(gem); } }
    if (o.mane){ const mm = new T.MeshStandardMaterial({ color:0xffffff, roughness:0.85, vertexColors:true }); m3dRimify(mm); const lerpC = (a, b, x)=>a.clone().lerp(b, Math.max(0, Math.min(1, x))), mc = t=>lerpC(new T.Color('#8a5a24'), new T.Color('#d0a050'), Math.pow(t, 1.2)).convertSRGBToLinear();   /* (the ammit's lion's mane: a ruff of tapering locks swept back) */
      for (let i=0;i<44;i++){ const a = -2.7 + (i%22)/21*5.4, z = i < 22 ? 0 : -rr*0.35, r0 = rr*0.9;
        ring.add(m3dTaper([[Math.sin(a)*r0, Math.cos(a)*r0, z],[Math.sin(a)*r0*1.35, Math.cos(a)*r0*1.3, z - rr*0.6],[Math.sin(a)*r0*1.5, Math.cos(a)*r0*1.15, z - rr*1.15]], rr*0.2, rr*0.03, mm, 10, 8, mc)); } }
    ring.traverse(q=>{ if (q.isMesh) q.castShadow = true; }); rig.collar = ring; }
  const legB = { up:'up', low:'knee', meta:'ank', paw:'paw' }, LN = ['FL', 'FR', 'HL', 'HR'];
  const hostOf = nm=>{ if (nm==='body') return body; if (nm==='chest') return chest; if (nm==='neck') return J[0]; if (nm==='head') return head; if (nm==='jaw') return jaw;
    let m = /^neck(\d+)$/.exec(nm); if (m) return J[Math.min(+m[1], J.length - 1)]; m = /^tail(\d+)$/.exec(nm); if (m) return (rig.tailJ[+m[1]] || rig.tailJ[rig.tailJ.length - 1]).j;
    m = /^(FL|FR|HL|HR)\.(\w+)$/.exec(nm); if (m) return rig.legs[LN.indexOf(m[1])][legB[m[2]]]; return chest; };
  const bones = S.bones.map(nm=>{ const b = new T.Bone(); hostOf(nm).add(b); return b; }); root.updateMatrixWorld(true);
  const mt = m3dMat(mats, '#ffffff', 'scales', true); mt.side = T.DoubleSide; mt.roughness = CRK_KIT.rough; if (mt.normalScale) mt.normalScale.set(0.9, 0.9); mt.userData.dkBack = 1; m3dRimify(mt);
  const msh = new T.SkinnedMesh(geo, mt); msh.scale.setScalar(k); msh.castShadow = msh.receiveShadow = true; msh.userData.part = 'mobk'; root.add(msh); root.updateMatrixWorld(true);
  msh.bind(new T.Skeleton(bones)); rig.skf = msh; const L = Lst*k;
  rig.tailJ.forEach((x, i)=>{ x.ry = -((phi[i] || 0) - (i ? phi[i - 1] || 0 : 0))*(o.kitTailStraight == null ? 1 : o.kitTailStraight); x.r0.y = x.ry; });   /* (after the bind: the hide follows the straightened tail) */
  const anim = (r, t, mv, wind, strike, hurt, e)=>{ const wk = m3dStride(e, t, mv), sw = Math.sin(wk)*mv, idle = 1 - Math.min(1, mv + wind + strike);
    r.body.position.y = r.y0 + Math.abs(Math.sin(wk))*0.004*L*mv; r.body.position.z = r.z0 + (-wind*0.02 + strike*0.05)*L; r.body.rotation.set(-hurt*0.1, sw*0.06, 0);
    const N = r.necks[0]; N.J.forEach((j, i)=>j.rotation.set(-wind*0.16 + strike*0.06, (-sw*0.08 + Math.sin(t*0.4)*0.06*idle)*(i ? 0.6 : 1), i===N.J.length - 1 ? strike*0.3 : 0));
    N.head.rotation.set(-wind*0.1 + strike*0.04, 0, 0); N.jaw.rotation.x = CRK_KIT.jaw*(0.01 + wind*0.75 + strike*0.25 - (strike > 0.5 ? (strike - 0.5)*0.6 : 0) + Math.max(0, Math.sin(t*0.5) - 0.9)*3*idle);
    r.tailJ.forEach((x, i)=>x.j.rotation.set(0, (x.ry || 0) + Math.sin(t*(mv > 0.1 ? 6 : 1.2) - i*0.6)*(0.04 + 0.07*mv) + (i===0 ? -sw*0.12 : 0) + strike*0.12*Math.cos(i*0.8), 0));
    for (const Lg of r.legs){ const ph = wk + Lg.ph, s2 = Math.sin(ph), lift = Math.max(0, -Math.cos(ph))*mv;
      Lg.up.rotation.set(0, -Lg.fx*s2*0.42*mv*(Lg.fz > 0 ? 1 : 0.85), Lg.fx*lift*0.32); Lg.knee.rotation.set(0, 0, -Lg.fx*lift*0.18); Lg.ank.rotation.set(0, 0, 0); Lg.paw.rotation.set(0, Lg.fx*s2*0.3*mv, -Lg.fx*lift*0.14); } };
  anim(rig, 0.7, 0, 0, 0, 0, null);
  M3D.meta.set(root, Object.assign({}, om, { rig, anim, beast:!!om.beast, kitOld:{ h:om.height, len:oLen } }));   /* (the old figure's height and foot: scaled and hit as before) */
  return root;
}
DRK_KIT.dead = { fore:[0.5, 0.6, -1.4, 0.9, 0], hind:[-0.5, 0.6, 1.4, -0.9, 0], neck:[0.7, 0.35, 0.2, 0.1, 0.05], neckY:0.08, head:-1.25, tail:[0.35, 0.1, 0, 0, 0, 0, -0.15, -0.2], tailY:-0.1, pitch:0 };   /* (RS-966: the dead pose's angles - legs [up pitch, up splay out, knee, ankle, knee splay], fore and hind; the neck's links and the head by pitch (+ forward and down), neckY/tailY the curve to one side) */
DRK_KIT.deadT = { fore:[0.1, 1.0, -0.45, 0.3, 0], hind:[-0.1, 1.0, 0.45, -0.3, 0], neck:[0.55, 0.45, 0.3, 0.05], neckY:0.1, head:-0.5, tail:[0.0, -0.05, 0, 0.05, 0.05, 0], tailY:-0.1, pitch:0 };   /* (batch 15: the dragon turtle dead - on its belly under the shell, the short legs splayed limp out to its sides, the neck laid forward along the ground, the head flat, the tail down) */
DRK_KIT.lairRear = [0.25, 0.15, 0.05, 0, 0, -0.05, -0.15];   /* (RS-966: the lair's dragon rearing: its neck's links and head by pitch (+ forward and down), then the body's pitch) */
DRK_KIT.wd = { dead:[[1, 0, -0.1], [0.5, -0.6, -0.6], [0.4, -0.1, -1]], fold:[[0.6, 0.8, 0.05], [0.5, 0.6, -0.8], [0.3, 0, -1]], spread:[[0.9, 0.45, 0.05], [1, 0.2, 0], [0.9, -0.05, -0.5]] };
DRK_KIT.deadW = { roll:1.5, pitch:0, neck:[0.1, 0.08, 0.06, 0.04, 0.02], neckY:0.05, head:-0.1, hind:[0.3, -0.3, 0.35, -0.25], hindUp:[0.55, -0.35, 0.5, -0.3], tail:[0.05, 0.03, 0.02, 0.02, 0.02, 0.02, 0.02, 0.02, 0], tailY:0.03 };   /* (RS-977: the wyvern dies onto a flank, by its seed - roll; its upright stand lay crouched on folded legs with the breast torn. The neck, legs (hind the under one, hindUp the upper: thigh, splay, knee, ankle) and tail only go slack) */   /* (RS-969: the wyvern's dead pose as changes on its own joints - body pitched forward onto its chest, the neck lowered forward along the ground, the head lifted level, the hind legs folded under, the tail laid down and curved a little) */
DRK_KIT.wdW = { dead:[[0.6, 0.3, -0.75], [0.3, 0.6, 0.75], [0.3, -0.45, -0.85]], fold:[[0.5, 0.5, -0.7], [0.25, 0.75, 0.6], [0.25, -0.35, -0.9]], spread:[[0.8, 0.6, 0.05], [1, 0.35, 0], [0.9, 0.15, -0.4]] };   /* (RS-969: the wyvern's wing-arms, folded at rest, spread on the wind-up and in flight, flat out dead) */
/* (RS-965) the dragon kit's wings: each bone turned to aim along a direction set per pose in the chest's frame (DRK_KIT.wd, the right
   wing's; the left mirrored) - folded up and back along its back at rest (a little sway as it walks), spread out wide through the
   wind-up, the strike, the breath's rear and blast and in flight (e.lift), beating then; dead >= 0 turns the folded wings in over its back about the body's
   long axis (the line the sheet meets the body along, so the skin there barely stretches), so they lie flat on the ground as it lies on its side */
/* (RS-977) wings that follow the old figure's. A kit whose wings were rigged by tools/mob3d/wingrig.py (rig.wingRig 2: two mirror-image
   wings, each on three bones laid along its span from the root, with the sheet's upper normal and its middle in the rig) does not aim
   its wing bones along authored directions (mobkDragonWings): the kit rig gets rig.wings, a group at each wing's root in the old
   figure's body frame (tw, tilted as the old body is), so the old animation itself turns it - the idle sway, the walk's beat, the
   wind-up and strike, the breath, the beat in flight (W.w.rotation.z). Under it `al` turns the modelled wing so its span (root to the
   sheet's middle) and its upper face lie as the old wing's membrane does (measured from the old figure's own membrane mesh), sized
   to the old wing's reach (DRK_KIT.follow.size limits). The wing turns whole about its root, so the membrane keeps its modelled shape:
   nothing in it stretches; only the two joints along the span roll the sheet a little about the line across it (flex x the beat: the
   tips trail), which bends a sheet without stretching it. Dead (dead 0..1, ed the instance): each wing is laid from its root down to
   the floor, out to its side and swept back, its outer part flat on the ground - the same every time */
DRK_KIT.follow = { align:1, size:[0.8, 1.1], flex:0.3, sweep:0.75, split:0.3, deadUp:0.2, t2:0.66, deadK:1 };
function mobkWingFollowMake(R, i, chest, V3_, sub){ const T = THREE, s = i ? 1 : -1, w0 = R.wings[i], tw = new T.Group(), w = new T.Group(), wd = new T.Group(), al = new T.Group(), g = [new T.Group(), new T.Group(), new T.Group()];
  tw.position.copy(V3_(sub(w0[0], R.mid))); chest.add(tw); tw.add(w); w.add(wd); wd.add(al);   /* (w the old animation's and the old death's own turn; wd the laid wing's, worked out over whatever w holds) */ al.add(g[0]); g[1].position.copy(V3_(sub(w0[1], w0[0]))); g[0].add(g[1]); g[2].position.copy(V3_(sub(w0[2], w0[1]))); g[1].add(g[2]);
  return { g, s, w, wd, tw, al, i }; }
function mobkWingBasis(sv, nv){ const T = THREE, a = sv.clone().normalize(), b = nv.clone().addScaledVector(a, -nv.dot(a)).normalize(), c = new T.Vector3().crossVectors(a, b); return new T.Matrix4().makeBasis(a, b, c); }
function mobkWingFollowSet(o, R, rig, om, k){ const T = THREE, F = Object.assign({}, DRK_KIT.follow, o.kitWing || {}), ow = (om.rig && om.rig.wings) || [], tilt = (om.rig && om.rig.tilt) || 0, V = a=>new T.Vector3(a[0], a[1], a[2]);
  for (const W of rig.dkW){ const i = W.i, s = W.s, sk = V(R.wingC[i]).normalize(), nk = V(R.wingN[i]); nk.addScaledVector(sk, -nk.dot(sk)).normalize(); const Lk = R.wingL*k;
    W.ax = new T.Vector3().crossVectors(nk, sk).toArray(); W.sk = sk.toArray(); W.nk = nk.toArray(); W.L = R.wingL; W.sc = 1; W.t2 = F.t2; W.flex = F.flex; W.sweep = F.sweep; W.deadUp = F.deadUp; W.deadK = F.deadK; W.split = F.split;
    const qT = new T.Quaternion().setFromEuler(new T.Euler(-tilt, 0, 0)); let qA = qT.clone(), sc = 1; const O = ow.find(q=>q.s===s); let mesh = null; if (O && O.w) O.w.traverse(q=>{ if (!mesh && q.isMesh && q.geometry && q.geometry.attributes.position && q.geometry.attributes.position.count > 200 && q.geometry.index) mesh = q; });
    if (mesh){ const P = mesh.geometry.attributes.position, I = mesh.geometry.index.array, c = new T.Vector3(), nn = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), d = new T.Vector3(), n = P.count, at = (j, v)=>v.set(P.getX(j)*s, P.getY(j), P.getZ(j));
      for (let j=0;j<n;j++) c.add(at(j, a)); c.multiplyScalar(1/n);
      for (let j=0;j<I.length;j+=3){ at(I[j], a); at(I[j+1], b); at(I[j+2], d); b.sub(a); d.sub(a); b.cross(d); if (b.y < 0) b.negate(); nn.add(b); }   /* (the old sheet's upper normal: its triangles' own, each turned up) */
      const so = c.clone().normalize(); let Lo = 0; for (let j=0;j<n;j++) Lo = Math.max(Lo, at(j, a).dot(so)); Lo *= O.w.getWorldScale(new T.Vector3()).y;
      const M = mobkWingBasis(so, nn).multiply(mobkWingBasis(sk, nk).transpose()); qA = new T.Quaternion().setFromRotationMatrix(M); if (F.align < 1) qA = qT.clone().slerp(qA, F.align);
      if (F.turn) qA.premultiply(new T.Quaternion().setFromEuler(new T.Euler(F.turn[0], s*F.turn[1], s*F.turn[2])));   /* (o.kitWing.turn: a turn more, in the old body's frame, mirrored) */
      sc = Math.min(F.size[1], Math.max(F.size[0], Lo/Math.max(1e-4, Lk))); W.Lo = Lo; W.so = so.toArray(); W.cl = c.length(); }   /* (so, cl: the old sheet's middle from its root, in the old wing's own frame - t_rs977 holds the kit wing against it) */
    W.tw.rotation.x = tilt; W.al.quaternion.copy(qA); W.al.scale.setScalar(sc); W.sc = sc; }
  rig.wings = rig.dkW.map(W=>({ w:W.w, s:W.s, z0:0 })); rig.dkF = 1; }
function mobkWingFollow(r, t, mv, wind, strike, e, dead, ed){ const T = THREE, S = mobkWingFollow, ax = S.ax || (S.ax = new T.Vector3()), q = S.q || (S.q = new T.Quaternion()), qP = S.qP || (S.qP = new T.Quaternion()), p0 = S.p0 || (S.p0 = new T.Vector3()), f = S.f || (S.f = new T.Vector3()), rt = S.rt || (S.rt = new T.Vector3()), d = S.d || (S.d = new T.Vector3()), n = S.n || (S.n = new T.Vector3()), up = S.up || (S.up = new T.Vector3(0, 1, 0)), sv = S.sv || (S.sv = new T.Vector3()), nv = S.nv || (S.nv = new T.Vector3()), sc3 = S.sc3 || (S.sc3 = new T.Vector3());
  for (const W of r.dkW){ ax.fromArray(W.ax);
    if (dead == null){ const a = W.flex*W.w.rotation.z*W.s; W.w.rotation.x = 0; W.w.rotation.y = 0; W.wd.quaternion.identity(); W.g[0].quaternion.identity(); W.g[1].quaternion.setFromAxisAngle(ax, a); W.g[2].quaternion.setFromAxisAngle(ax, a); continue; }
    const kd = Math.min(1, dead)*W.deadK; W.w.updateWorldMatrix(true, false); W.tw.getWorldQuaternion(qP); W.tw.getWorldPosition(p0); W.tw.getWorldScale(sc3);
    const floor = ed && ed.holder ? ed.holder.matrixWorld.elements[13] : p0.y - 0.3, Lw = W.L*W.sc*sc3.x, h = p0.y - floor - W.deadUp*Lw, a = Math.asin(Math.max(-0.3, Math.min(0.9, h/Math.max(1e-4, W.t2*Lw))));   /* (deadUp of its length: how far over the floor the laid sheet's middle rests - its camber's room) */
    f.set(0, 0, 1).applyQuaternion(qP); f.y = 0; if (f.lengthSq() < 1e-6) f.set(0, 0, 1); f.normalize();
    rt.set(1, 0, 0).applyQuaternion(qP); const upS = rt.y; rt.y = 0; rt.multiplyScalar(W.s); n.set(0, 1, 0).applyQuaternion(qP); n.y = 0; rt.add(n); rt.addScaledVector(f, -rt.dot(f)); if (rt.lengthSq() < 1e-6) rt.crossVectors(up, f).multiplyScalar(W.s); rt.normalize();   /* (out from the body along the floor: to the wing's own side of a body that stands, to the back's side of one lying on its flank - both wings then, the upper swept less than the under one) */
    const sw = W.sweep + W.split*W.s*upS; d.copy(rt).multiplyScalar(Math.cos(sw)).addScaledVector(f, -Math.sin(sw)).multiplyScalar(Math.cos(a)).addScaledVector(up, -Math.sin(a)); n.copy(up);
    const M = mobkWingBasis(d, n).multiply(mobkWingBasis(sv.fromArray(W.sk), nv.fromArray(W.nk)).transpose()); q.setFromRotationMatrix(M);   /* (the wing's own frame laid on the floor's, in the world; then into the root's frame under the fitted turn) */
    q.premultiply(W.w.getWorldQuaternion(qP).invert()).multiply(S.qi ? S.qi.copy(W.al.quaternion).invert() : (S.qi = W.al.quaternion.clone().invert()));
    W.wd.quaternion.identity().slerp(q, kd); W.g[0].quaternion.identity(); W.g[1].quaternion.identity(); W.g[2].quaternion.setFromAxisAngle(ax, -a*kd); }
}
/* (RS-965) a wing's three bones turned to lie along three directions (the right wing's, in the chest's frame; s -1 mirrors them for the left): each
   bone's turn taken from its own rest direction, in the frame its parent has after its own turn; kept as plain numbers - an instance's rig is copied */
function mobkDragonAim(d0, D, s){ const T = THREE, out = []; let acc = new T.Quaternion();
  for (let q=0;q<3;q++){ const loc = new T.Vector3(D[q][0]*s, D[q][1], D[q][2]).normalize().applyQuaternion(acc.clone().invert()), qq = new T.Quaternion().setFromUnitVectors(new T.Vector3(...d0[q]).normalize(), loc); out.push(qq.toArray()); acc = acc.clone().multiply(qq); }
  return out; }
function mobkDragonWings(r, t, mv, wind, strike, e, dead, ed){
  if (r.dkF) return mobkWingFollow(r, t, mv, wind, strike, e, dead, ed);   /* (RS-977) */
  const T = THREE, S = mobkDragonWings, q = S.q || (S.q = new T.Quaternion()), qa = S.qa || (S.qa = new T.Quaternion()), ax = S.ax || (S.ax = new T.Vector3(0, 0, 1)), D = dead!=null, bk = e && e.breathK!=null ? e.breathK : 9;
  const rear = bk < 0.3 ? Math.sin(bk/0.3*Math.PI/2) : bk < 0.45 ? 1 - (bk - 0.3)/0.15 : 0, blast = bk >= 0.3 && bk < 1.45 ? Math.min(1, (bk - 0.3)/0.1)*Math.min(1, (1.45 - bk)/0.25) : 0;
  const fly = !D && !!(e && e.lift), k = D ? 0 : fly ? 1 : Math.min(1, Math.max(wind || 0, strike || 0, rear, blast)*1.6);
  const flap = D ? 0 : fly ? 0.55*Math.sin(t*6) : 0.12*blast*Math.sin(t*9) + 0.2*(strike || 0) - 0.12*(wind || 0), sway = D ? 0 : (1 - k)*(mv ? 0.05*Math.sin(t*2.2) : 0.02*Math.sin(t*1.3));
  for (const W of r.dkW){ for (let i=0;i<3;i++){ const o = W.g[i]; o.quaternion.fromArray(W.qf[i]); if (k > 0) o.quaternion.slerp(qa.fromArray(W.qs[i]), k); }
    if (D){ const kd = Math.min(1, dead), qd = W.qd || mobkDragonAim(W.d0, DRK_KIT.wd.dead, W.s); for (let i=0;i<3;i++) W.g[i].quaternion.slerp(qa.fromArray(qd[i]), kd); W.g[0].scale.x = 1; continue; }   /* (RS-966: dead, each wing collapses flat on the ground beside the body, the membrane down) */
    const fl = flap; W.g[0].scale.x = 1;
    if (fl || sway){ q.setFromAxisAngle(ax, W.s*(fl + sway)); W.g[0].quaternion.premultiply(q); } }
}
/* (RS-966) a serpent kit: one hide modelled straight (tools/mob3d/srig.py - x across, y up, z from the tail's tip to the neck at 1,
   the head beyond), skinned to a chain of R.n bones at even steps along it, the last the head's, and a jaw. Each bone is put on the
   old figure's own line of spine points (m3dSerpent's spine, or its crawl along the trail it lays) at its share of the way along it,
   in that line's frame (m3dSpineFrames, as the old tube was swept), so the old slither, rear, strike and swim drive the hide; the
   hide as thick as the old tube (SRP_KIT.fat), its belly on the floor where the old belly was (r.off along each bone's up); a
   cobra's hood (o.frill) the neck's bones spread wide and flat as it rears or strikes. Its colours a texture unrolled from the
   picture (R.stex, by length and the way round), the vertex colours under it until it decodes */
const MOBK_SGEO = {}, MOBK_STEX = {}, SRP_KIT = { fat:1.12, jaw:0.8, uv:12, rough:0.46, hoodW:1.9, hoodY:0.65, hood:[0.86, 0.945, 0.998] };
function mobkSerpGeo(n){
  if (MOBK_SGEO[n]) return MOBK_SGEO[n]; const S = MOBK_PARTS[n] && MOBK_PARTS[n].skin; if (!S) return null; const T = THREE;
  const b64 = s=>{ if (typeof s!=='string') return s; const r = atob(s), u = new Uint8Array(r.length); for (let i=0;i<r.length;i++) u[i] = r.charCodeAt(i); return u; }, lin = v=>{ v /= 255; return v <= 0.04045 ? v/12.92 : Math.pow((v + 0.055)/1.055, 2.4); };
  const q = new Uint16Array(b64(S.p).buffer), c = b64(S.c), nv = q.length/3, pos = new Float32Array(nv*3), col = new Float32Array(nv*3);
  for (let i=0;i<nv;i++) for (let k=0;k<3;k++){ pos[i*3+k] = S.lo[k] + q[i*3+k]/65535*(S.hi[k] - S.lo[k]); col[i*3+k] = lin(c[i*3+k]); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new T.BufferAttribute(b64(S.j), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(b64(S.w), 4, true)); g.setIndex(new T.BufferAttribute(new Uint16Array(b64(S.i).buffer), 1));
  g.computeVertexNormals(); m3dUV(g, SRP_KIT.uv); g.computeBoundingBox(); g.computeBoundingSphere(); return (MOBK_SGEO[n] = g);
}
/* the body texture: decoded once a kit, shared by every material that draws it (a uniform each, as MOBK_FACE) */
function mobkSerpTex(n){ let F = MOBK_STEX[n]; if (F) return F; const R = MOBK_RIGS[n]; if (!R || typeof R.stex!=='string' || !R.stex || !Array.isArray(R.stz)) return null;
  const T = THREE; F = MOBK_STEX[n] = { map:{ value:(MOBK_FACE.__w = MOBK_FACE.__w || (()=>{ const t = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })()) }, on:{ value:0 }, z:{ value:new T.Vector2(R.stz[0], 1/Math.max(1e-4, R.stz[1] - R.stz[0])) }, lum:{ value:0.08 } };
  try{ const img = new Image(); img.onload = ()=>{ try{ const t = new T.Texture(img); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.wrapS = T.ClampToEdgeWrapping; t.wrapT = T.RepeatWrapping; t.needsUpdate = true; F.map.value = t; F.on.value = 1;
      try{ const cv = document.createElement('canvas'); cv.width = 64; cv.height = 16; const x = cv.getContext('2d'); x.drawImage(img, 0, 0, 64, 16); const d = x.getImageData(0, 0, 64, 16).data, li = v=>{ v /= 255; return v <= 0.04045 ? v/12.92 : Math.pow((v + 0.055)/1.055, 2.4); }; let L = 0; for (let i=0;i<d.length;i+=4) L += 0.2126*li(d[i]) + 0.7152*li(d[i+1]) + 0.0722*li(d[i+2]); F.lum.value = Math.max(0.004, L/(d.length/4)); }catch(e){}   /* (RS-971: the hide's mean brightness, which a dye takes its colour at) */ }catch(e){ console.warn('Depthcrawl: the ' + n + ' hide', e); } };
    img.onerror = ()=>console.warn('Depthcrawl: the ' + n + ' kit\'s hide texture would not decode: it keeps its vertex colours'); img.src = 'data:image/jpeg;base64,' + R.stex; }catch(e){ console.warn(e); }
  return F; }
/* (the texture's place from the hide's own straight shape, as bound: along it z, round it the angle from the back - the seam under the belly, its
   mip level from the angle measured from the other side there; inside the hide - the mouth as the jaw drops - dark) */
function mobkSerpSh(sh, F, tint){
  const gl = tint && typeof tint==='object' && tint.glow ? tint.glow : null;   /* (RS-980 kitGlow [colour, k, lo, hi]: the hide glows where its texture runs orange - red over blue by lo to hi - the remorhaz's heat ridge; for every other hide k is 0 and nothing changes) */
  const dye = tint && typeof tint==='object' && tint.dye ? (()=>{ const q = new THREE.Color(tint.dye); if (!(THREE.ColorManagement && THREE.ColorManagement.enabled)) q.convertSRGBToLinear(); return q; })() : null; if (tint && typeof tint==='object') tint = tint.tint || null;   /* (RS-971: {dye, tint}: a dye recolours the hide by its brightness, as mobkDragonGeo does a dragon's scales - the hydra of the tides' necks) */
  sh.uniforms.uStMap = F.map; sh.uniforms.uStOn = F.on; sh.uniforms.uStZ = F.z; sh.uniforms.uStTint = { value:new THREE.Color(tint || '#ffffff') }; sh.uniforms.uStDye = { value:new THREE.Vector4(dye ? dye.r : 1, dye ? dye.g : 1, dye ? dye.b : 1, dye ? 1 : 0) }; sh.uniforms.uStLum = F.lum || { value:0.08 }; { const c = new THREE.Color(gl ? gl[0] : '#000000'); sh.uniforms.uStGlow = { value:new THREE.Vector4(c.r, c.g, c.b, gl ? gl[1] : 0) }; sh.uniforms.uStGlowR = { value:new THREE.Vector2(gl ? gl[2] || 0.12 : 0.12, gl ? gl[3] || 0.4 : 0.4) }; }
  sh.vertexShader = 'varying vec3 vStr;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vStr = position;');
  sh.fragmentShader = 'uniform sampler2D uStMap;\nuniform float uStOn;\nuniform vec2 uStZ;\nuniform vec3 uStTint;\nuniform vec4 uStDye;\nuniform float uStLum;\nuniform vec4 uStGlow;\nuniform vec2 uStGlowR;\nvarying vec3 vStr;\nfloat stGm = 0.0;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += uStGlow.rgb*uStGlow.w*stGm*uStOn;').replace('#include <color_fragment>', '#include <color_fragment>\n'
    + '  { float sa = atan(vStr.x, vStr.y)*0.15915494; vec2 su = vec2((vStr.z - uStZ.x)*uStZ.y, sa + 0.5); vec2 sb = vec2(su.x, fract(sa + 1.0));\n'
    + '    vec2 dx = dFdx(su), dy = dFdy(su), dx2 = dFdx(sb), dy2 = dFdy(sb); if (abs(dx2.y) + abs(dy2.y) < abs(dx.y) + abs(dy.y)){ dx = dx2; dy = dy2; }\n'
    + '    vec3 st = textureGrad(uStMap, su, dx, dy).rgb; stGm = smoothstep(uStGlowR.x, uStGlowR.y, st.r - st.b); if (uStDye.w > 0.5){ float sl = dot(st, vec3(0.2126, 0.7152, 0.0722)); st = uStDye.rgb*clamp(pow(max(sl, 1e-4)/uStLum, 0.9), 0.2, 2.2)*0.93 + st*0.07; }\n'
    + '    diffuseColor.rgb = mix(diffuseColor.rgb, st*uStTint, uStOn); }\n'
    + '  if (!gl_FrontFacing) diffuseColor.rgb = min(diffuseColor.rgb*0.4, vec3(0.1, 0.035, 0.04));');
}
function mobkSerpMouth(head, msh, q){   /* (RS-978 kitMouth: a round sucker mouth on the head bone - a lip ring, a dark throat and rings of teeth pointing in - for a jawless kit whose mesh has only a hollow there; placed on the mesh's own mouth: its last band of points (band of the length), skinned in the first pose and read in the head bone's space; q: r (x that rim's radius), z (x the mouth's radius, back from the rim), y, band, rings, n, tl and tw (a tooth's length and width, x the mouth's radius), lip, tooth, throat) */
  const T = THREE, g = new T.Group(), P = msh.geometry.attributes.position, bt = (msh.applyBoneTransform || msh.boneTransform); let zMax = -1e9; for (let i=0;i<P.count;i++) zMax = Math.max(zMax, P.getZ(i)); const zc = zMax - (q.band || 0.02);
  msh.updateMatrixWorld(true); head.updateMatrixWorld(true); const V = [], v = new T.Vector3(); for (let i=0;i<P.count;i++) if (P.getZ(i) > zc){ v.fromBufferAttribute(P, i); bt.call(msh, i, v); v.applyMatrix4(msh.matrixWorld); V.push(head.worldToLocal(v.clone())); }
  if (!V.length) return null; const c = new T.Vector3(); for (const p of V) c.add(p); c.multiplyScalar(1/V.length); let zF = -1e9; for (const p of V) zF = Math.max(zF, p.z);
  const rs = V.map(p=>Math.hypot(p.x - c.x, p.y - c.y)).sort((a, b)=>a - b), rim = rs[Math.floor(rs.length*0.6)];
  let rr = rim*(q.r || 0.8); const lipC = q.lip || '#b07070', thC = q.throat || '#2a0e12', toC = q.tooth || '#e6dcc0';
  g.position.set(c.x, c.y + (q.y || 0)*rr, zF - (q.z || 0.15)*rr);
  if (Array.isArray(q.at)){ const k = q.k || 1; g.position.set(0, q.at[1]*k, (q.at[0] - 1)*k); rr = (q.ar || 0.03)*k; g.rotation.x = q.tilt || 0; }   /* (RS-980 at [z, y], ar: the throat set deep in an open mouth, in the kit's own units (the neck at z 1; k the kit's length), turned down tilt along the gape - the sandworm's mouth is open wide, and its rim is not the end of the mesh) */
  if (q.funnel){ mobkMouthFunnel(g, rr, q, lipC, thC, toC); g.traverse(m=>{ if (m.isMesh){ m.castShadow = true; m.userData.part = 'mouth'; } }); head.add(g); return g; }
  const lipM = new T.MeshStandardMaterial({ color:lipC, roughness:0.35 }), thM = new T.MeshStandardMaterial({ color:thC, roughness:0.6, side:T.DoubleSide }), toM = new T.MeshStandardMaterial({ color:toC, roughness:0.3 });
  const lip = new T.Mesh(new T.TorusGeometry(rr, rr*(q.lipW || 0.16), 14, 48), lipM); g.add(lip);
  const th = new T.Mesh(new T.CircleGeometry(rr*0.98, 40), thM); th.position.z = -rr*0.12; g.add(th);
  const inner = new T.Mesh(new T.RingGeometry(rr*0.25, rr*0.98, 40, 1), new T.MeshStandardMaterial({ color:lipC, roughness:0.4, side:T.DoubleSide })); inner.position.z = -rr*0.06; g.add(inner);
  const rings = q.rings || 3, n0 = q.n || 16, cg = new T.ConeGeometry(1, 1, 10); cg.translate(0, 0.5, 0);
  for (let j=0;j<rings;j++){ const rad = rr*(0.88 - j*0.2), n = Math.max(6, Math.round(n0*(1 - j*0.22))), len = rr*(q.tl || 0.32)*(1 - j*0.18), w = rr*(q.tw || 0.075)*(1 - j*0.15);
    for (let i=0;i<n;i++){ const a = (i + j*0.5)/n*Math.PI*2, t = new T.Mesh(cg, toM); t.scale.set(w, len, w); t.position.set(Math.cos(a)*rad, Math.sin(a)*rad, -rr*0.04 - j*rr*0.05);
      t.lookAt(0, 0, -rr*0.6); t.rotateX(Math.PI/2); g.add(t); } }   /* (each tooth leans in and back, toward the throat) */
  g.traverse(m=>{ if (m.isMesh){ m.castShadow = true; m.userData.part = 'mouth'; } }); head.add(g); return g; }
function mobkMouthFunnel(g, rr, q, lipC, thC, toC){   /* (RS-980 kitMouth.funnel: the sheet's maw - a fleshy funnel from a rolled lip down to a black throat, shaded from lip to throat, its wall lined with rings of hooked teeth that point in to the throat - for the worms; fd its depth, x the radius) */
  const T = THREE, fd = q.fd || 0.9, F = [[1.14, 0.06], [1.08, 0.1], [1.0, 0.03], [0.86, -0.16], [0.68, -0.4], [0.5, -0.65], [0.36, -0.86], [0.3, -0.97], [0, -1.0]];
  const pts = F.map(([r, z])=>new T.Vector2(r*rr, z*fd*rr)), geo = new T.LatheGeometry(pts, 48); geo.rotateX(Math.PI/2);
  const P = geo.attributes.position, C = new Float32Array(P.count*3), a = new T.Color(lipC), b = new T.Color(q.flesh || lipC).multiplyScalar(q.flesh ? 1 : 0.62), c = new T.Color(thC), x = new T.Color();
  for (let i=0;i<P.count;i++){ const d = Math.min(1, Math.max(0, -P.getZ(i)/(fd*rr))); if (d < 0.6) x.copy(a).lerp(b, d/0.6); else x.copy(b).lerp(c, Math.pow((d - 0.6)/0.4, 0.7)); C[i*3] = x.r; C[i*3+1] = x.g; C[i*3+2] = x.b; }
  geo.setAttribute('color', new T.BufferAttribute(C, 3)); geo.computeVertexNormals();
  g.add(new T.Mesh(geo, new T.MeshStandardMaterial({ color:'#ffffff', vertexColors:true, roughness:0.72, side:T.DoubleSide })));
  const th = new T.Mesh(new T.CircleGeometry(rr*0.34, 32), new T.MeshBasicMaterial({ color:'#050102' })); th.position.z = -fd*rr*0.95; g.add(th);
  const toM = new T.MeshStandardMaterial({ color:toC, roughness:0.55 }), cg = new T.ConeGeometry(1, 1, 10); cg.translate(0, 0.5, 0);
  const at = u=>{ const f = u*(F.length - 2), i = Math.min(F.length - 3, Math.floor(f)), t = f - i; return [(F[i][0] + (F[i+1][0] - F[i][0])*t)*rr, (F[i][1] + (F[i+1][1] - F[i][1])*t)*fd*rr]; };
  const rings = q.rings || 3, n0 = q.n || 16;
  for (let j=0;j<rings;j++){ const [rad, z] = at(0.3 + j*0.5/Math.max(1, rings - 1)), n = Math.max(7, Math.round(n0*(1 - j*0.2))), len = rr*(q.tl || 0.4)*(1 - j*0.2), w = rr*(q.tw || 0.12)*(1 - j*0.15);
    for (let i=0;i<n;i++){ const an = (i + j*0.5)/n*Math.PI*2, t = new T.Mesh(cg, toM); t.scale.set(w, len, w*0.8); t.position.set(Math.cos(an)*rad*0.97, Math.sin(an)*rad*0.97, z);
      t.lookAt(0, 0, z - rad*0.55); t.rotateX(Math.PI/2); g.add(t); } } }
function m3dSerpentKit(o){
  const n = o && o.mobk, R = n ? MOBK_RIGS[n] : null; if (!n) return null;
  if (!R){ if (MOBK_LIST[n]!==undefined) mobkLoad(n); return null; }   /* (not here yet: the old figure stands in) */
  const S = MOBK_PARTS[n] && MOBK_PARTS[n].skin; if (!R.serpent || !S || !(R.n > 2)) return null;
  const T = THREE, o2 = Object.assign({}, o); delete o2.mobk; const old = m3dSerpent(o2), om = M3D.meta.get(old); if (!om || !om.rig || !om.rig.spine) return null;
  const geo = mobkSerpGeo(n); if (!geo) return null;
  const or = om.rig, kind = o.kind || 'snake', p0 = or.spine(0.7, 0, 0, 0); let al = 0; for (let i=1;i<p0.length;i++) al += p0[i].distanceTo(p0[i-1]);
  const dp = o.kitDeep ? o.kitDeep*al : 0;   /* (RS-980 kitDeep: a burrowing worm's hide runs on down its hole, so many times the old line's length under the floor - the line extended straight down, mobkWormDeep - and only its fore-body shows, as thick as the old worm) */
  const k = (al + dp)*(o.kitLen || 1), th = o.thick || 1, R0 = kind==='eel' ? 0.034 : kind==='worm' && o.kitDeep ? 0.105*th : 0.04*th, fat = (o.kitFat || SRP_KIT.fat)*R0/Math.max(1e-4, R.R*k);   /* (as long along its spine as the old tube; as thick, a little more) */
  const root = new T.Group(), mats = {}, rig = { serpent:true, spine:or.spine, crawl:or.crawl, rad:or.rad, up0:or.up0, mobkSerp:n, kitK:k, fat, kind, sb:[] }; if (dp) rig.deep = dp; if (o.kitJawRest) rig.jawRest = o.kitJawRest; if (o.kitEnd) rig.end = o.kitEnd; if (o.kitHeadRamp) rig.headRamp = o.kitHeadRamp;   /* (RS-980 kitHeadRamp: the dead S's heights eased up into the head's over so many of its points - a big horned head lifted at its last two points tore the remorhaz's neck) */   /* (RS-980 kitEnd: the bones ride only the old line's first share - the asp's long hooded head runs on past its last bone, and ends about where the old small head did) */
  const NB = R.n, hd = SRP_KIT.hood, bump = s=>s <= hd[0] || s >= hd[2] ? 0 : s < hd[1] ? Math.sin((s - hd[0])/(hd[1] - hd[0])*Math.PI/2) : Math.cos((s - hd[1])/(hd[2] - hd[1])*Math.PI/2);
  for (let i=0;i<NB;i++){ const h = new T.Group(), s = i/(NB - 1); h.position.set(0, 0, s*k); root.add(h); rig.sb.push({ h, s, hood:o.frill ? bump(s) : 0, last:i===NB - 1 ? 1 : 0 }); }
  const head = rig.sb[NB - 1].h, jaw = new T.Group(); jaw.position.set(0, R.jaw[1]*k, (R.jaw[2] - 1)*k); head.add(jaw); rig.head = head; rig.jaw = jaw; rig.hoodN = !!o.frill;
  rig.off = kind==='eel' || dp ? 0 : -R.bot*k*fat - R0*0.62*0.9;   /* (RS-980: a buried worm's line is its middle, as the eel's) */
  if (o.kitLift) rig.off += o.kitLift*R.R*k*fat;   /* (RS-978 kitLift: raised by so many of its own radii - the forest wyrm's moss and belly plates hang below its line and sank the coil into the floor) */   /* (the hide's belly where the old tube's flattened belly lay: on the floor) */
  const bones = []; for (const q of rig.sb){ const b = new T.Bone(); q.h.add(b); bones.push(b); } { const b = new T.Bone(); jaw.add(b); bones.push(b); }
  if (or.tongue){ const tg = or.tongue; tg.parent && tg.parent.remove(tg); tg.scale.setScalar(1.15*th*0.85); tg.position.set(0, (R.jaw[1] + 0.004)*k, (R.L - 1)*k*0.6); tg.visible = false; head.add(tg); rig.tongue = tg; rig.tz = tg.position.z; }   /* (the old figure's forked tongue, flicking from the kit's mouth) */
  const mt = m3dMat(mats, '#ffffff', 'scales', true); mt.side = T.DoubleSide; mt.roughness = SRP_KIT.rough; if (mt.normalScale) mt.normalScale.set(0.6, 0.6);
  if (mobkSerpTex(n)){ mt.userData.stex = n; mt.userData.stTint = o.kitDye ? { dye:o.kitDye, tint:o.kitTint || null } : o.kitTint || null; if (o.kitGlow) mt.userData.stTint = Object.assign(typeof mt.userData.stTint==='object' && mt.userData.stTint ? mt.userData.stTint : { tint:mt.userData.stTint }, { glow:o.kitGlow }); }
  if (o.kitSmooth){ mt.normalMap = null; mt.roughness = o.kitSmooth; mt.userData.kitSmooth = 1; }   /* (RS-978 kitSmooth: a wet smooth hide - the leech - with no scale relief, the number its roughness) */
  m3dRimify(mt);
  const msh = new T.SkinnedMesh(geo, mt); msh.scale.setScalar(k); msh.castShadow = msh.receiveShadow = true; msh.frustumCulled = false; msh.userData.part = 'mobk'; root.add(msh); root.updateMatrixWorld(true);
  msh.bind(new T.Skeleton(bones)); rig.skf = msh; rig.tube = msh;
  const jawK = o.kitJaw || SRP_KIT.jaw, eel = kind==='eel', jr = o.kitJawRest || 0; if (o.kitMouth && o.kitMouth.pulse) rig.mPulse = 1;   /* (RS-980 kitJawRest: the jaw's turn at rest, below zero to shut a mouth the mesh was made open - the sandworm's) */
  const anim = (r, t, mv, wind, strike, hurt, e)=>{ const crawl = r.crawl && e && e.holder; let pts = crawl ? r.crawl(r, t, mv, wind, strike, e) : r.spine(t, mv, wind, strike); if (crawl) r.livePts = pts;
    if (mv > 0.01 && !crawl){ const nn = pts.length - 1; pts = pts.map((p, i)=>{ const s = i/nn; return new T.Vector3(p.x + Math.sin(t*7 - s*10)*0.05*mv*(1 - s*0.75), p.y, p.z); }); }   /* (the old figure's slither, off its trail) */
    if (r.deep) pts = mobkWormDeep(pts, r.deep);   /* (RS-980) */
    pts = mobkSerpSmooth(pts, 3);   /* (the corner where its trail leaves the coil, and the trail's own steps, smoothed: one skin over them creased there) */
    const F = m3dSpineFrames(pts, r.up0); let fl = 0;
    if (r.hoodN){ const iH = Math.floor(0.93*(pts.length - 1)), up = Math.abs(F.T[iH] ? F.T[iH].y : 0), rq = r.rearQ===undefined ? 1 : Math.max(0, (r.rearQ - 0.18)/0.82); fl = Math.max(strike, Math.min(rq, Math.min(1, Math.max(0, (up - 0.15)/0.4)))); fl = fl*fl*(3 - 2*fl); }   /* (as the old hood: flared as it rears or strikes) */
    mobkSerpPlace(r, pts, F, fl, null, r.off);
    r.jaw.rotation.x = Math.max(0, (eel ? 0.05 + wind*0.3 + strike*0.65 : 0.03 + wind*0.45 + strike*1.0) - 0.04)*jawK + jr;
    if (r.tongue){ r.tongue.visible = (Math.sin(t*3.1) > 0.55 || Math.sin(t*7.3) > 0.9) && strike < 0.2 && wind < 0.3; r.tongue.position.z = r.tz + Math.max(0, Math.sin(t*20))*0.008; }
    if (r.mouth && r.mPulse) r.mouth.scale.setScalar(1 + strike*0.2 + wind*0.1 + Math.sin(t*2)*0.03); };   /* (RS-980 kitMouth.pulse: the maw flexes wide on the wind-up and the bite, as the old worm's did) */
  anim(rig, 0.7, 0, 0, 0, 0, null);
  if (o.kitMouth){ root.updateMatrixWorld(true); rig.mouth = mobkSerpMouth(head, msh, o.kitMouth.at ? Object.assign({ k }, o.kitMouth) : o.kitMouth); }   /* (RS-978) */
  if (or.mound){ or.mound.parent && or.mound.parent.remove(or.mound); root.add(or.mound); rig.mound = or.mound; }   /* (RS-980: a worm's mound of broken ground comes with it) */
  if (o.kitBreath) rig.necks = [{ head, mouth:new T.Vector3(0, R.jaw[1]*k*0.5, R.R*k*fat*0.5) }];   /* (RS-978 kitBreath: a breathing serpent - the forest wyrm - breathes from its own nose: isoDrawBreath reads rig.necks' heads and mouths) */
  M3D.meta.set(root, Object.assign({}, om, { rig, anim, kitOld:{ h:om.height, len:al } }));   /* (the old figure's height and foot: scaled and hit as before) */
  return root;
}
/* (RS-980) a burrowing worm's line run on down its hole: the old worm's line starts under the floor; so much more of it (d) straight down from there, in even steps */
function mobkWormDeep(P, d){ const T = THREE, n = P.length; if (n < 2 || !(d > 0)) return P; let st = 0; for (let i=1;i<n;i++) st += P[i].distanceTo(P[i-1]); st /= (n - 1); const m = Math.max(4, Math.round(d/Math.max(1e-4, st))), out = [];
  for (let j=m;j>=1;j--) out.push(new T.Vector3(P[0].x, P[0].y - d*j/m, P[0].z)); return out.concat(P); }
/* (RS-980) a burrowing worm dies half out of its hole: its tail stays down the hole, the body above the floor topples out over the rim (bending over it by its own girth) and lies out along the floor the way its head
   faced, in a loose S (its bend and side by the seed), rolled a little onto a flank, the head first; the jaw slack. The same every time for the same seed. Each laid point as high as the hide's own underside there */
const WORM_DEAD = { amp:[0.05, 0.11], wave:[1.1, 1.8], roll:[0.18, 0.4], jaw:0.3, rim:3 };
function mobkWormDead(e){
  const T = THREE, C = e.chain, r = e.rig, root = e.root, R = MOBK_RIGS[r.mobkSerp], tt = C.t || 0, WD = WORM_DEAD; root.position.set(0, 0, 0); root.rotation.set(0, 0, 0);
  if (!C.wk){ const P = mobkSerpSmooth(mobkWormDeep(r.spine(0.7, 0, 0, 0), r.deep), 3), n = P.length, A = [0]; for (let i=1;i<n;i++) A.push(A[i-1] + P[i].distanceTo(P[i-1])); const Lt = A[n-1];
    let i0 = 0; while (i0 < n - 1 && P[i0].y < 0) i0++; const E = P[i0].clone(); E.y = 0;
    const H = P[n-1].clone().sub(E); H.y = 0; if (H.lengthSq() < 1e-6) H.set(0, 0, 1); H.normalize(); const Pp = new T.Vector3(H.z, 0, -H.x);
    const sd = mobkSeed(e), h1 = ((sd*7919 + 13) % 1009)/1009, h2 = ((sd*104729 + 7) % 997)/997, h3 = ((sd*1299709 + 3) % 991)/991;
    const k = r.kitK*(r.fat || 1), pr = R && R.prof || [], bot = z=>{ let b = 0.04, best = 1e9; for (const q of pr){ const d = Math.abs(q[0] - z); if (d < best){ best = d; b = -q[2]; } } return b*k; }, wid = z=>{ let w = 0.04, best = 1e9; for (const q of pr){ const d = Math.abs(q[0] - z); if (d < best){ best = d; w = q[1]; } } return w*k; };
    const zOf = i=>A[i]/Lt;   /* (a point's place along the hide in its own units: the line runs from the tail's tip, 0, to the neck, 1) */
    const rb = bot(zOf(i0)), re = Math.max(rb, wid(zOf(i0)))*WD.rim, am = (WD.amp[0] + (WD.amp[1] - WD.amp[0])*h1)*(h2 < 0.5 ? -1 : 1), wv = WD.wave[0] + (WD.wave[1] - WD.wave[0])*h3, Le = Math.max(1e-4, Lt - A[i0]), rs = (h1 < 0.5 ? 1 : -1)*(WD.roll[0] + (WD.roll[1] - WD.roll[0])*h2);
    const tg = [], roll = [], u = []; for (let i=0;i<n;i++){ if (i < i0){ tg.push(P[i].clone()); roll.push(0); u.push(-1); continue; }
      const a = A[i] - A[i0], f = a/Le, ar = Math.PI/2*Math.sqrt((re*re + rb*rb)/2); let p;   /* (over the rim: a quarter ellipse, out re along the floor and up its own underside's height, rb - the body bends from upright to lying without rising off the floor) */
      if (a < ar){ const th = a/ar*Math.PI/2; p = E.clone().addScaledVector(H, re*(1 - Math.cos(th))); p.y = rb*Math.sin(th); }
      else { const x = a - ar; p = E.clone().addScaledVector(H, re + x).addScaledVector(Pp, am*Le*Math.sin(Math.PI*wv*(x/Le))*Math.min(1, x/(0.3*Le))); p.y = Math.max(bot(zOf(i))*(1 - 0.25*Math.abs(Math.sin(rs))) + 0.002*k, rb*Math.max(0, 1 - x/(0.12*Le))); }
      tg.push(p); roll.push(rs*Math.min(1, a/(0.35*Le))); u.push(f); }
    for (let q=0;q<12;q++){ const Y = tg.map(p=>p.y); for (let i=i0+2;i<n-1;i++) tg[i].y = Math.max(Y[i], 0.25*Y[i-1] + 0.5*Y[i] + 0.25*Y[i+1]); } { let hm = 0; for (let i=Math.max(i0, n-7);i<n;i++) hm = Math.max(hm, tg[i].y); const a0 = Math.max(i0, n-16); for (let i=a0;i<n;i++){ const w = Math.min(1, (i - a0)/9), e = w*w*(3 - 2*w); tg[i].y = Math.max(tg[i].y, tg[i].y + (hm - tg[i].y)*e); } }   /* (the last steps level: the neck's deeper section set the last point higher than the one before, and that step pitched the rigid head up on its back) */   /* (the heights eased along the body, never lowered: the hanging jaw's deep section raised the neck in a step, and the skin tore there) */
    C.wk = { P, tg, roll, u, i0 }; }
  const M = C.wk, pts = [], ro = [];
  for (let i=0;i<M.P.length;i++){ const f = M.u[i]; if (f < 0){ pts.push(M.P[i].clone()); ro.push(0); continue; } const q0 = Math.min(1, Math.max(0, (tt - 0.25*(1 - f))/0.9)), q = q0*q0*(3 - 2*q0);
    const p = M.P[i].clone().lerp(M.tg[i], q); if (q > 0 && q < 1) p.y += Math.sin(Math.PI*q)*0.15*(1 - f)*r.kitK*0.1; pts.push(p); ro.push(M.roll[i]*q); }
  const F = m3dSpineFrames(pts, r.up0); mobkSerpPlace(r, pts, F, 0, ro, 0);
  if (r.jaw) r.jaw.rotation.x = (r.jawRest || 0) + WD.jaw*Math.min(1, tt/0.5); C.lift = 0; C.upY = 0; }
function mobkSerpSmooth(P, k){ const T = THREE, n = P.length; let A = P.map(p=>p.clone()); if (n < 3) return A;
  for (let q=0;q<k;q++){ const B = A.map(p=>p.clone()); for (let i=1;i<n-1;i++) B[i].copy(A[i-1]).add(A[i+1]).addScaledVector(A[i], 2).multiplyScalar(0.25); A = B; } return A; }
/* each bone on the line at its share of the way (the last, the head's, at the end), raised along its own up by off; a hood's bones
   spread (fl); roll[] turns the line's frames about it (the dead) */
function mobkSerpPlace(r, pts, F, fl, roll, off){
  const T = THREE, S = mobkSerpPlace, v = S.v || (S.v = new T.Vector3()), np = pts.length;
  if (roll) for (let i=0;i<np;i++){ const a = roll[i]; if (!a) continue; const ca = Math.cos(a), sa = Math.sin(a), N0 = F.N[i], B0 = F.B[i], N1 = N0.clone().multiplyScalar(ca).addScaledVector(B0, sa), B1 = B0.clone().multiplyScalar(ca).addScaledVector(N0, -sa); F.N[i] = N1; F.B[i] = B1; }
  const f = r.fat || 1, hw = SRP_KIT.hoodW - 1, hy = 1 - SRP_KIT.hoodY;
  const e1 = r.end || 1; for (const q of r.sb){ m3dOnSpine(q.h, pts, F, q.s*e1); if (off){ v.set(0, off, 0).applyQuaternion(q.h.quaternion); q.h.position.add(v); }
    const hk = q.hood*fl; q.h.scale.set(f*(1 + hw*hk), f*(1 - hy*hk), q.last ? f : 1); }
}
/* (RS-966) a serpent kit dies in one pose of its own: from where it fell, its body laid out along the floor the way it lay, head to tail,
   in a loose S as long as it is (its waves by the seed, RS-975), rolled part-way onto its side along its middle (its back and its pale belly both showing, RS-975; it was most of the way onto its back), its head back down on its jaw (RS-975; it was on its side),
   its jaw a little open (RS-975: it hung wide); the fore-body first. Each point at the height its own section needs, rolled so, to lie on the floor */
/* (RS-975) a dead figure's own number for the poses chosen by seed: its seed if it has one (the townsfolk), else one drawn from the sideways
   throw m3dKill rolled for it (e.fz, from Math.random: the game's own dice), so a death is the same for the same roll; monsters had
   no seed, and every one died one way */
function mobkSeed(e){ if (typeof e.seed==='number') return Math.abs(Math.floor(e.seed)); if (e._mkSd==null) e._mkSd = Math.floor(((e.fz || 0) + 0.6)*104729) % 100003; return e._mkSd; }
const SRP_DEAD = { wave:[1.4, 2.2], amp:[0.13, 0.2], phase:2.4, roll:[0.36, 0.46], head:[0.8, 0.93, 0.04], jaw:0.16 };   /* (RS-975: a dead serpent's S - its waves along the body, the height of each by the length, the phase by the seed - its roll (of a half turn: past 0.5 the belly faces up) and where along it the head comes back down (u from, u to, its own roll); jaw, the dead jaw's drop, the mouth all but shut as the head lies on it - it hung 0.5 open, and with the head laid flat it dug into the floor) */
function mobkSerpDead(e){
  if (e.rig && e.rig.deep){ mobkWormDead(e); return; }   /* (RS-980: a buried worm dies half out of its hole) */
  const T = THREE, C = e.chain, P = C.p, r = e.rig, root = e.root, s = C.s || 1, R = MOBK_RIGS[r.mobkSerp], N = 64;
  root.position.set(0, 0, 0); root.rotation.set(0, 0, 0);
  if (!C.mk){ const st = P.map(p=>p.x.clone().multiplyScalar(1/s)), n = st.length; let L = 0; for (let i=1;i<n;i++) L += st[i].distanceTo(st[i-1]);
    const c = new T.Vector3(); for (const p of st) c.add(p); c.multiplyScalar(1/n); const D = st[n-1].clone().sub(st[0]); D.y = 0; if (D.lengthSq() < 1e-6) D.set(0, 0, 1); D.normalize(); const Pp = new T.Vector3(D.z, 0, -D.x);
    const sd = mobkSeed(e), h1 = ((sd*7919 + 13) % 1009)/1009, h2 = ((sd*104729 + 7) % 997)/997, h3 = ((sd*1299709 + 3) % 991)/991, SD = SRP_DEAD;   /* (RS-975: the S by the seed: its waves, phase, height and which way it bends - one curve for every seed before) */
    const wv = SD.wave[0] + (SD.wave[1] - SD.wave[0])*h1, ph = SD.phase*h2, am = (SD.amp[0] + (SD.amp[1] - SD.amp[0])*h3)*(h1 < 0.5 ? -1 : 1);
    const curve = f=>{ const q = []; for (let j=0;j<N;j++){ const u = j/(N - 1), x = (u - 0.5)*f*L, y = am*L*Math.sin(u*Math.PI*wv + 0.4 + ph)*(0.6 + 0.4*u); q.push(c.clone().addScaledVector(D, x).addScaledVector(Pp, y)); } let a = 0; for (let j=1;j<N;j++) a += q[j].distanceTo(q[j-1]); return [q, a]; };
    let f = 0.85, tg = null; for (let it=0;it<4;it++){ const [q, a] = curve(f); tg = q; f *= L/Math.max(1e-4, a); }
    const src = []; for (let j=0;j<N;j++){ const x = j/(N - 1)*(n - 1), i0 = Math.min(n - 2, Math.floor(x)); src.push(st[i0].clone().lerp(st[i0+1], x - i0)); }
    const k = r.kitK*(r.fat || 1), pr = R && R.prof || [], ext = (z, a)=>{ let w = 0.04, b = 0.04, t = 0.04, best = 1e9; for (const q of pr){ const d = Math.abs(q[0] - z); if (d < best){ best = d; w = q[1]; b = -q[2]; t = q[3]; } } const ca = Math.cos(a), sa = Math.sin(a), h = ca >= 0 ? b : t; return k*Math.sqrt(h*h*ca*ca + w*w*sa*sa); };
    const rs = h2 < 0.5 ? 1 : -1, rm = SD.roll[0] + (SD.roll[1] - SD.roll[0])*h3;   /* (RS-975: rolled part-way, to one side or the other by the seed, so its back's scales and its belly both show; the head turned back down onto its jaw, a hood laid flat - it rolled 0.64 of a half turn, belly up, the cobra's hood standing) */
    const roll = [], ty = []; for (let j=0;j<N;j++){ const u = j/(N - 1), hd = Math.min(1, Math.max(0, (u - SD.head[0])/(SD.head[1] - SD.head[0]))), a = rs*Math.PI*((0.1 + (rm - 0.1)*Math.min(1, Math.max(0, (u - 0.06)/0.3)) + 0.06*Math.sin(u*9 + ph))*(1 - hd) + SD.head[2]*hd); roll.push(a); ty.push(ext(u, Math.abs(a)) + 0.002*k); }
    if (R){ let hm = 0; for (const q of pr) if (q[0] > 1) hm = Math.max(hm, ext(q[0], roll[N-1])); ty[N-1] = Math.max(ty[N-1], hm); ty[N-2] = Math.max(ty[N-2], hm*0.9); if (r.headRamp){ const a0 = N - 1 - r.headRamp; for (let j=Math.max(0, a0);j<N;j++){ const w = (j - a0)/r.headRamp, e2 = w*w*(3 - 2*w); ty[j] = Math.max(ty[j], ty[j] + (hm - ty[j])*e2); } } }   /* (its head as high as its own side needs) */
    C.mk = { src, tg, roll, ty }; }
  const M = C.mk, pts = [], ro = [], tt = C.t || 0; let km = 0;
  for (let j=0;j<N;j++){ const u = j/(N - 1), q0 = Math.min(1, Math.max(0, (tt - 0.18*(1 - u))/0.8)), q = q0*q0*(3 - 2*q0); km += q/N;
    const p = M.src[j].clone().lerp(M.tg[j], q); p.y = M.src[j].y + (M.ty[j] - M.src[j].y)*q + (r.off || 0)*(1 - q); pts.push(p); ro.push(M.roll[j]*q); }
  const F = m3dSpineFrames(pts, r.up0); mobkSerpPlace(r, pts, F, 0, ro, 0);   /* (the living offset let go point by point as each settles: a shared one sank the settled points, RS-966 restrig) */
  if (r.jaw) r.jaw.rotation.x = 0.08 + (SRP_DEAD.jaw - 0.08)*Math.min(1, tt/0.35); if (r.tongue){ r.tongue.visible = tt > 0.3; r.tongue.position.z = r.tz + 0.006; r.tongue.rotation.x = 0.4; }
  C.lift = 0; C.upY = 0;
  { /* (RS-975: kept on top of the floor by its own skin - rolled onto its side, a thick body's flank or a jaw sat lower than the profile's guess: the poison wyrm's skin went 0.08 under) */ const m = r.skf, S = mobkSerpDead, v = S.v || (S.v = new T.Vector3()); if (m && m.skeleton){ e.holder.updateMatrixWorld(true); m.skeleton.update();
    const P = m.geometry.attributes.position, hy = e.holder.matrixWorld.elements[13], U = m.userData; let low = Infinity; U.lowN = (U.lowN || 0) + 1;
    if (!U.lowIx || U.lowN % 20===1){ const ys = []; for (let i=0;i<P.count;i++){ m.getVertexPosition(i, v); ys.push([v.applyMatrix4(m.matrixWorld).y, i]); } ys.sort((a, b)=>a[0] - b[0]); U.lowIx = ys.slice(0, 64).map(q=>q[1]); }
    for (let i=0;i<P.count;i+=13){ m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < low) low = v.y; } for (const i of U.lowIx){ m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < low) low = v.y; }
    low -= hy; if (isFinite(low) && low < -0.001){ root.position.y = -low; e.holder.updateMatrixWorld(true); } } }
}
/* (RS-967) treants by image-to-3D (tools/mob3d rig.py, a two-legged kit like the dryad's): a treant portrait with o.mobk is built by
   m3dTreantKit - the humanoid figure on the kit (o.hum: its humanoid options; o.mobTint its kin's bark), walking, swinging its branch
   arms and dying as a two-legged figure does (the chain, settled on the floor by its skin, RS-963). Until the kit has loaded the old
   sculpted treant stands in (the same portrait without the kit), and is swapped in place when it comes */
function m3dTreantKit(o){
  const n = o && o.mobk; if (!n) return null;
  if (!MOBK_RIGS[n]){ if (MOBK_LIST[n]!==undefined) mobkLoad(n); return null; }
  const h = Object.assign({ mobk:n, outfit:'none', leafDress:1, legWear:'skin', openHand:1, head:'golem', skin:o.bark || '#5a4028' }, o.hum || {}); if (o.mobTint) h.mobTint = o.mobTint;
  const K = m3dHumanoid(h), meta = M3D.meta.get(K); if (meta && meta.rig) meta.rig.treantKit = n;
  if (meta){ /* (sized by its crown's top as the old treant was: the people's height leaves a tree's crown out) */ const T = THREE, bx = new T.Box3(); K.updateMatrixWorld(true); K.traverse(q=>{ if (q.isMesh && !q.isSprite) bx.expandByObject(q, true); }); if (isFinite(bx.max.y) && bx.max.y > meta.height) meta.height = bx.max.y; }
  if (meta && meta.rig && o.eyes && meta.rig.head){ /* (its eyes glow in the bark as the old figure's did: two small lit beads where the kit's own eyes are, R.eyes, if it has them) */ const R = MOBK_RIGS[n]; if (Array.isArray(R.eyes) && R.eyes.length===2){ const T = THREE, ec = m3dRgb(o.eyes, '#ffd060'), em = new T.MeshStandardMaterial({ color:ec, emissive:ec, emissiveIntensity:1.2, roughness:0.3 }); for (const p of R.eyes){ const b = new T.Mesh(new T.SphereGeometry(R.eyeR || 0.012, 12, 8), em); b.position.set(p[0], p[1], p[2]); b.userData.part = 'eye'; meta.rig.head.add(b); } } }
  return K;
}
/* (RS-967) birds by image-to-3D (tools/mob3d/brig.py, rig.bird): one hide modelled gliding with its wings spread flat, on ten bones hung where
   the old bird figure's joints are - the body, the neck and head, the tail fan, each wing's shoulder (sh, the beat) and hand (hand, the
   flex), the legs - laid where the kit's own lie. The old figure (m3dBird, the same portrait without the kit) is built for its flight and
   its size: its anim drives these groups as it drove its own (the wing beat, the hand flexing on the upstroke, the dive and talon strike,
   the tail spreading), the old wing's mirrored hand turned back to the kit's own frame (z and y by the side). Sized to the old figure's
   span, wings level (MOBK_BIRD.span x); its meta (height, lift) the old one's, so it flies, is scaled and hit as before. The picture
   itself is drawn over the hide where it saw the bird squarely (the face texture's route: R.face, the kit's fu/fw), so barred and
   mottled feathers stay crisp; the rest its vertex colours. Dead: as the old bird (the rigid body slumps belly down), its own pose
   blended in over 0.7 s - wings folded back along its flanks, the head turned and laid down - and set on the floor by its skin */
const MOBK_BIRD = { span:1.0, beat:0.72, dead:{ sh:[0, 0.32, 0.16], hand:[0.35, 0.05], neck:[0.35, 0.8], head:0.35, tail:-0.1, legs:-1.1, pitch:0.06 },
  deadBy:{ vulture:{ roll:Math.PI, pitch:-0.3, sh:[0, 0.1, 0.75], hand:[0.2, 0.3], neck:[0.35, 0.6], head:0.2 } } };   /* (RS-977 deadBy: a kit's own death pose over dead - the vulture is modelled with its wings raised and its talons hanging, and belly down it was left standing on them, wings up: it lies on its back (roll), wings pressed down to the floor, talons in the air) */
function mobkBirdGeo(n, o){ const T = THREE, base = mobkBeastGeo(n, {}); if (!base) return null; const S = MOBK_PARTS[n].skin;
  if (S.fu && S.fw && !base.attributes.faceUv && S.fu.length===base.attributes.position.count*2){ base.setAttribute('faceUv', new T.BufferAttribute(S.fu, 2, true)); base.setAttribute('faceW', new T.BufferAttribute(S.fw, 1, true)); }
  const g = mobkBeastGeo(n, o || {}); if (g && g!==base && base.attributes.faceUv && !g.attributes.faceUv){ g.setAttribute('faceUv', base.attributes.faceUv); g.setAttribute('faceW', base.attributes.faceW); } return g; }
function m3dBirdKit(o){
  const n = o && o.mobk, R = n ? MOBK_RIGS[n] : null; if (!n) return null;
  if (!R){ if (MOBK_LIST[n]!==undefined) mobkLoad(n); return null; }   /* (not here yet: the old figure stands in) */
  if (!R.bird || !Array.isArray(R.wings) || R.wings.length!==2) return null;
  const T = THREE, o2 = Object.assign({}, o); delete o2.mobk; delete o2.mobFur; delete o2.mobTint;
  const old = m3dBird(o2), om = M3D.meta.get(old); if (!om || !om.anim || !om.rig) return null;
  const geo = mobkBirdGeo(n, o); if (!geo) return null;
  om.anim(om.rig, 0, 0, 0, 0, 0, {}); old.updateMatrixWorld(true); const ob = new T.Box3(); old.traverse(q=>{ if (q.isMesh && !q.isSprite) ob.expandByObject(q, true); });
  const k = (o.kitSpan || MOBK_BIRD.span)*(ob.max.x - ob.min.x)/(R.span || 1), V3_ = a=>new T.Vector3(a[0]*k, a[1]*k, a[2]*k), sub = (a, b)=>[a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mats = {}, root = new T.Group(), rig = { bird:true, mobkBird:n, kitK:k, legs:[], wings:[] };
  const body = new T.Group(); root.add(body); rig.body = body;
  const neck = new T.Group(); neck.position.copy(V3_(R.neck)); body.add(neck); rig.neck = neck;
  const head = new T.Group(); head.position.copy(V3_(sub(R.head, R.neck))); neck.add(head); rig.head = head;
  const tail = new T.Group(); tail.position.copy(V3_(R.tail)); body.add(tail); rig.tail = tail;
  R.wings.forEach((w, i)=>{ const s = i ? 1 : -1, sh = new T.Group(), hand = new T.Group(); sh.position.copy(V3_(w[0])); body.add(sh); hand.position.copy(V3_(sub(w[1], w[0]))); sh.add(hand); rig.wings.push({ sh, arm:sh, hand, s, feathers:[] }); });
  (R.legs || [[-0.03, -0.03, 0], [0.03, -0.03, 0]]).forEach(p=>{ const g = new T.Group(); g.position.copy(V3_(p)); body.add(g); rig.legs.push(g); });
  root.updateMatrixWorld(true);
  const host = [body, neck, head, tail, rig.wings[0].sh, rig.wings[0].hand, rig.wings[1].sh, rig.wings[1].hand, rig.legs[0], rig.legs[1]];
  const bones = host.map(h=>{ const b = new T.Bone(); h.add(b); return b; }); root.updateMatrixWorld(true);
  let mt = null; if (geo.attributes.faceUv && typeof mobkFaceMat==='function') try{ mt = mobkFaceMat(mats, R); }catch(e){ console.warn(e); }
  if (!mt) mt = m3dMat(mats, '#ffffff', 'fur', true); mt.side = T.DoubleSide;   /* (a wing is a sheet: its underside shows from below) */
  const m = new T.SkinnedMesh(geo, mt); m.scale.setScalar(k); m.castShadow = m.receiveShadow = true; m.userData.part = 'mobk'; root.add(m); root.updateMatrixWorld(true);
  m.bind(new T.Skeleton(bones)); rig.skf = m; if (R.headPitch) bones[2].rotation.x = R.headPitch;   /* (RS-977 rig.headPitch: the head's own rest turn about its joint, on its bone under the old head's group - brig.py's headLevel: the vulture's head was modelled bent up over its back) */
  const a0 = om.anim, anim = (r, t, mv, wind, strike, hurt, e)=>{ a0(r, t, mv, wind, strike, hurt, e); for (const W of r.wings){ W.hand.rotation.z *= W.s; W.hand.rotation.y *= W.s; W.sh.rotation.z *= MOBK_BIRD.beat; W.hand.rotation.z *= MOBK_BIRD.beat; } };   /* (the old hand sat in a mirrored frame: its turns come back by the side) */
  anim(rig, 0, 0, 0, 0, 0, {});
  M3D.meta.set(root, Object.assign({}, om, { rig, anim, kitOld:{ span:ob.max.x - ob.min.x, len:ob.max.z - ob.min.z } }));
  return root;
}
function mobkBirdDead(e){
  const r = e.rig, Rd = e.rd, T = THREE, DB = MOBK_BIRD.deadBy[r.mobkBird], D = DB ? (DB._d || (DB._d = Object.assign({}, MOBK_BIRD.dead, DB))) : MOBK_BIRD.dead, S = mobkBirdDead, v = S.v || (S.v = new T.Vector3()); if (!Rd) return;
  const k0 = Math.min(1, (Rd.t || 0)/0.7), k = k0*k0*(3 - 2*k0);
  { /* (the body as it fell, turned only about the upright: belly down and level, eased in from the tumble) */ const q = e.root.quaternion, f = (S.f || (S.f = new T.Vector3())).set(0, 0, 1).applyQuaternion(q), yaw = Math.atan2(f.x, f.z), tq = (S.q || (S.q = new T.Quaternion())).setFromEuler((S.eu || (S.eu = new T.Euler())).set(D.pitch, yaw, D.roll || 0, 'YXZ')); q.slerp(tq, k); }
  for (const W of r.wings){ const s = W.s; W.sh.rotation.set(D.sh[0]*k, s*D.sh[1]*k, -s*D.sh[2]*k); W.hand.rotation.set(0, s*D.hand[0]*k, -s*D.hand[1]*k); }
  r.body.rotation.x *= 1 - k; r.body.rotation.y *= 1 - k; r.body.rotation.z *= 1 - k;   /* (the flight's bank and pitch let go) */
  r.neck.rotation.set(D.neck[0]*k, D.neck[1]*k, 0); r.head.rotation.set(D.head*k, 0, 0); r.tail.rotation.set(D.tail*k, 0, 0); r.tail.scale.set(1, 1, 1); for (const g of r.legs){ g.rotation.set(D.legs*k, 0, 0); g.scale.setScalar(1 - 0.75*k); }   /* (the legs drawn up into the belly feathers) */
  const m = r.skf; if (!m || !m.skeleton) return; e.holder.updateMatrixWorld(true); m.skeleton.update();
  const P = m.geometry.attributes.position, st = 11, hy = e.holder.matrixWorld.elements[13], U = m.userData; let low = Infinity; U.lowN = (U.lowN || 0) + 1;
  if (!U.lowIx || U.lowN % 20===1){ const ys = []; for (let i=0;i<P.count;i++){ m.getVertexPosition(i, v); ys.push([v.applyMatrix4(m.matrixWorld).y, i]); } ys.sort((a, b)=>a[0] - b[0]); U.lowIx = ys.slice(0, 48).map(q=>q[1]); }
  for (let i=0;i<P.count;i+=st){ m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < low) low = v.y; }
  for (const i of U.lowIx){ m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < low) low = v.y; }
  low -= hy; if (isFinite(low) && Math.abs(low) > 0.001){ e.root.position.y -= low; Rd.lift = (Rd.lift || 0) - low; e.holder.updateMatrixWorld(true); }
}
/* (RS-968) a frog or toad kit: one hide (tools/mob3d/frig.py) on the old frog's joints - the body, the lower jaw hinged at the back of
   the head with the throat sac under it, two hind legs swung at the hip and two arms - so the old hop, gape, croak and tongue drive
   it; sized to the old figure's length; dead, it rolls over onto one flank (by the seed, RS-975; it slumped belly down, as it sat), the limbs
   on the lower side loose along the ground and the upper side's flopped over */
const FRK_KIT = { len:1.0, rough:{ frog:0.3, toad:0.62 }, hop:0.55, jaw:0.9, dead:{ hip:[0.0, 0.18], arm:[-0.15, 0.12], jaw:0.18, pitch:0.26, roll:0.32, flank:1.05, up:[0.15, 0.3, 0.2], dn:[-0.1, 0.0, 0.3] } };   /* (RS-975: flank, the roll onto one side (by the seed) - it sat collapsed belly down, roll 0.32; up and dn, the upper and the lower side's limbs [hip pitch, hip out, arm out]: the upper legs flopped over, the lower ones loose along the ground) */
function m3dFrogKit(o){
  const n = o && o.mobk, R = n ? MOBK_RIGS[n] : null; if (!n) return null;
  if (!R){ if (MOBK_LIST[n]!==undefined) mobkLoad(n); return null; }   /* (not here yet: the old figure stands in) */
  const S = MOBK_PARTS[n] && MOBK_PARTS[n].skin; if (!S || !R.frog || !Array.isArray(R.hips) || !Array.isArray(R.arms)) return null;
  const T = THREE, o2 = Object.assign({}, o); delete o2.mobk;
  const old = m3dFrog(o2), om = M3D.meta.get(old); if (!om || !om.rig) return null;
  const geo = mobkBeastGeo(n, {}); if (!geo) return null;
  const ob = new T.Box3(); old.updateMatrixWorld(true); old.traverse(q=>{ if (q.isMesh && !q.isSprite && q!==om.rig.tongue && q!==om.rig.tip) ob.expandByObject(q, true); });
  const oLen = ob.max.z - ob.min.z, k = (o.kitLen || FRK_KIT.len)*oLen/Math.max(0.05, R.L), zc = (ob.max.z + ob.min.z)/2;
  const V3_ = a=>new T.Vector3(a[0]*k, a[1]*k, a[2]*k), sub = (a, b)=>[a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mats = {}, root = new T.Group(), rig = { legs:[], frog:true, mobkFrog:n, kitK:k };
  const body = new T.Group(); body.position.z = zc; root.add(body); rig.body = body;
  const jaw = new T.Group(); jaw.position.copy(V3_(R.hinge)); body.add(jaw); rig.jaw = jaw;
  const sac = new T.Group(); sac.position.copy(V3_(sub(R.sac, R.hinge))); jaw.add(sac); rig.sac = sac;
  const hips = R.hips.map(p=>{ const g = new T.Group(); g.position.copy(V3_(p)); body.add(g); return g; }), arms = R.arms.map(p=>{ const g = new T.Group(); g.position.copy(V3_(p)); body.add(g); return g; });
  [0, 1].forEach(i=>rig.legs.push({ hip:hips[i], arm:arms[i], s:i ? 1 : -1 }));
  const tongue = om.rig.tongue, tip = om.rig.tip; if (tongue){ root.add(tongue); rig.tongue = tongue; } if (tip){ root.add(tip); rig.tip = tip; }   /* (the old tongue and its sticky tip, shot from the kit's own mouth) */
  root.updateMatrixWorld(true); rig.y0 = body.position.y;
  const host = [body, jaw, sac, hips[0], hips[1], arms[0], arms[1]], bones = host.map(h=>{ const b = new T.Bone(); h.add(b); return b; }); root.updateMatrixWorld(true);
  const toad = /toad/.test(n), mt = m3dMat(mats, '#ffffff', 'skin', true); mt.side = T.DoubleSide; mt.roughness = FRK_KIT.rough[toad ? 'toad' : 'frog']; mt.userData.dkBack = 1; m3dRimify(mt);   /* (the inside of the mouth drawn dark) */
  const msh = new T.SkinnedMesh(geo, mt); msh.scale.setScalar(k); msh.position.z = zc; msh.castShadow = msh.receiveShadow = true; msh.userData.part = 'mobk'; root.add(msh); root.updateMatrixWorld(true);
  msh.bind(new T.Skeleton(bones)); rig.skf = msh;
  const mIn = V3_(sub(R.mouthIn, R.hinge)), nose = V3_(sub(R.nose, R.hinge)), v1 = new T.Vector3(), v2 = new T.Vector3();
  const anim = (r, t, mv, wind, strike, hurt, e)=>{ const hop = mv > 0.05 ? Math.max(0, Math.sin(t*5)) : 0, cro = Math.max(0, Math.sin(t*3))*(1 - Math.min(1, strike + wind));
    r.body.position.y = r.y0 + hop*0.06*mv + strike*0.012; r.body.rotation.set(-hop*0.25*mv - wind*0.12 - strike*0.22 - hurt*0.08, 0, 0);
    r.sac.scale.set(1 + cro*0.18, 1 + cro*0.3, 1 + cro*0.08);
    r.legs.forEach(L=>{ L.hip.rotation.set(hop*FRK_KIT.hop*mv, 0, 0); L.arm.rotation.set(-hop*0.4*mv, 0, 0); });
    r.jaw.rotation.x = FRK_KIT.jaw*(Math.max(wind*0.25, strike*0.62) + Math.max(0, Math.sin(t*0.6) - 0.95)*2.5);
    if (!r.tongue || !r.tip) return;
    const ext = Math.max(0, strike), Lt = ext*0.38; r.body.updateMatrixWorld(true); const st = root.worldToLocal(r.jaw.localToWorld(v1.copy(mIn))), tp0 = root.worldToLocal(r.jaw.localToWorld(v2.copy(nose)));
    const dir = tp0.clone().sub(st).normalize(); dir.y = Math.max(dir.y, -0.05); dir.normalize();
    const pts = []; for (let i=0;i<=10;i++){ const u = i/10; pts.push(st.clone().addScaledVector(dir, u*Math.max(0.002, Lt + 0.12*ext)).add(new T.Vector3(0, Math.sin(u*Math.PI)*0.012*ext, 0))); }
    m3dTubeSet(r.tongue, pts, m3dSpineFrames(pts), u=>[0.012, 0.008, 1]); r.tongue.visible = r.tip.visible = ext > 0.02; r.tip.position.copy(pts[10]); };
  anim(rig, 0, 0, 0, 0, 0, null);
  M3D.meta.set(root, Object.assign({}, om, { rig, anim, kitOld:{ h:om.height, len:oLen } }));   /* (the old figure's height and foot: scaled and hit as before) */
  return root;
}
function mobkFrogDead(e){
  const r = e.rig, Rd = e.rd, T = THREE, D = FRK_KIT.dead, S = mobkFrogDead, v = S.v || (S.v = new T.Vector3()); if (!Rd) return;
  const k0 = Math.min(1, (Rd.t || 0)/0.6), k = k0*k0*(3 - 2*k0);
  { /* (belly down and level, turned only about the upright, eased in from the slump) */ const q = e.root.quaternion, f = (S.f || (S.f = new T.Vector3())).set(0, 0, 1).applyQuaternion(q), yaw = Math.atan2(f.x, f.z), tq = (S.q || (S.q = new T.Quaternion())).setFromEuler((S.eu || (S.eu = new T.Euler())).set(0, yaw, 0, 'YXZ')); q.slerp(tq, k); }
  const fs = mobkSeed(e) % 2 < 1 ? -1 : 1;   /* (the flank it lies on, by the seed) */
  r.body.rotation.set(D.pitch*0.4*k, 0, fs*D.flank*k);   /* (rolled over onto one flank, its chin on the ground) */ r.body.position.y = r.y0; r.jaw.rotation.set(D.jaw*k, 0, 0); r.sac.scale.set(1, 1 - 0.15*k, 1);
  for (const L of r.legs){ const s = L.s, A = s===fs ? D.dn : D.up; L.hip.rotation.set(A[0]*k, 0, s*A[1]*k); L.arm.rotation.set(D.arm[0]*k, 0, s*A[2]*k);   /* (+s about z: the part below the joint swings out to its own side; the lower side's limbs lie along the ground, the upper side's flop over) */ }
  if (r.tongue) r.tongue.visible = false; if (r.tip) r.tip.visible = false;
  const m = r.skf; if (!m || !m.skeleton) return; e.holder.updateMatrixWorld(true); m.skeleton.update();
  const P = m.geometry.attributes.position, st = 11, hy = e.holder.matrixWorld.elements[13], U = m.userData; let low = Infinity; U.lowN = (U.lowN || 0) + 1;
  if (!U.lowIx || U.lowN % 20===1){ const ys = []; for (let i=0;i<P.count;i++){ m.getVertexPosition(i, v); ys.push([v.applyMatrix4(m.matrixWorld).y, i]); } ys.sort((a, b)=>a[0] - b[0]); U.lowIx = ys.slice(0, 48).map(q=>q[1]); }
  for (let i=0;i<P.count;i+=st){ m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < low) low = v.y; }
  for (const i of U.lowIx){ m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < low) low = v.y; }
  low -= hy; if (isFinite(low) && Math.abs(low) > 0.001){ e.root.position.y -= low; Rd.lift = (Rd.lift || 0) - low; e.holder.updateMatrixWorld(true); }
}
/* (RS-971) a mimic kit: one hide (tools/mob3d/mrig.py) on the old mimic's joints - the chest lifted on its legs, the lid hinged at
   the back of the chest's top, four legs swung at the hip - so the old breath, scuttle, gape and bite drive it; the hide's lid stands
   open in its rest pose (rig.open0 of the old breath's opening), gapes wider on the wind-up and claps shut on the bite; sized by the old
   figure's top (MMK_KIT.top); dead, it lies as a broken chest by mobkMimicDead */
const MMK_KIT = { top:1.08, kind:'wood', rough:0.62, nrm:0.25, open0:0.24, lidK:0.8, close:0.2, gape:0.5 };
function m3dMimicKit(o){
  const n = o && o.mobk, R = n ? MOBK_RIGS[n] : null; if (!n) return null;
  if (!R){ if (MOBK_LIST[n]!==undefined) mobkLoad(n); return null; }   /* (not here yet: the old figure stands in) */
  const S = MOBK_PARTS[n] && MOBK_PARTS[n].skin; if (!S || !R.mimic || !Array.isArray(R.hips) || R.hips.length!==4) return null;
  const T = THREE, o2 = Object.assign({}, o); delete o2.mobk;
  const old = m3dMimic(o2), om = M3D.meta.get(old); if (!om || !om.rig) return null;
  const geo = mobkBeastGeo(n, {}); if (!geo) return null;
  const ob = new T.Box3(); old.updateMatrixWorld(true); old.traverse(q=>{ if (q.isMesh && !q.isSprite) ob.expandByObject(q, true); });
  const k = (o.kitSize || 1)*MMK_KIT.top*ob.max.y;   /* (the kit's top is 1: a little over the old chest's open lid, the legs squat - mrig.py legSquash) */
  const V3_ = a=>new T.Vector3(a[0]*k, a[1]*k, a[2]*k), sub = (a, b)=>[a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mats = {}, root = new T.Group(), rig = { legs:[], mimic:true, mobkMimic:n, kitK:k };
  const body = new T.Group(); root.add(body); rig.body = body; rig.y0 = 0;
  const lid = new T.Group(); lid.position.copy(V3_(R.hinge)); body.add(lid); rig.lid = lid;
  const hips = R.hips.map(p=>{ const g = new T.Group(); g.position.copy(V3_(p)); body.add(g); return g; });   /* (on the chest: one hide, the legs lunge with it, not torn from it) */
  hips.forEach((h, i)=>{ const s = i < 2 ? -1 : 1, fr = i%2; rig.legs.push({ hip:h, ph:(fr + (s > 0 ? 1 : 0))%2 ? Math.PI : 0, s, y0:h.position.y }); });
  root.updateMatrixWorld(true);
  const host = [body, lid, hips[0], hips[1], hips[2], hips[3]], bones = host.map(h=>{ const b = new T.Bone(); h.add(b); return b; }); root.updateMatrixWorld(true);
  const mt = m3dMat(mats, '#ffffff', MMK_KIT.kind, true).clone(); mt.map = null; mt.normalScale.set(MMK_KIT.nrm, MMK_KIT.nrm); mt.side = T.DoubleSide; mt.roughness = MMK_KIT.rough; mt.userData.dkBack = 1; m3dRimify(mt);   /* (the paint alone, no planks pattern multiplied over it - that dulled the brass and laid stripes on the teeth; the planks' relief kept faintly; the inside of the mouth and the chest drawn dark) */
  const msh = new T.SkinnedMesh(geo, mt); msh.scale.setScalar(k); msh.castShadow = msh.receiveShadow = true; msh.userData.part = 'mobk'; root.add(msh); root.updateMatrixWorld(true);
  msh.bind(new T.Skeleton(bones)); rig.skf = msh;
  const anim = (r, t, mv, wind, strike, hurt)=>{
    const br = 0.5 + 0.5*Math.sin(t*1.7), open = Math.max(0.02, Math.min(1.3, 0.2 + 0.07*br + wind*0.95 - strike*1.2 + hurt*0.25));   /* (the old mimic's opening) */
    r.lid.rotation.x = Math.max(-MMK_KIT.gape, Math.min(MMK_KIT.close, -(open - MMK_KIT.open0)*MMK_KIT.lidK));   /* (the hide's lid already stands open: it gapes at most gape wider) */
    r.body.position.set(0, r.y0 + Math.abs(Math.sin(t*9))*0.008*mv + br*0.003, strike*0.06 - hurt*0.03); r.body.rotation.x = hurt*0.15 - strike*0.08; r.body.rotation.z = Math.sin(t*9)*0.03*mv;
    for (const L of r.legs){ const w = Math.sin(t*9 + L.ph)*mv; L.hip.rotation.x = w*0.45; L.hip.position.y = L.y0 + Math.max(0, w)*0.012; }
  };
  anim(rig, 0.7, 0, 0, 0, 0);
  M3D.meta.set(root, Object.assign({}, om, { rig, anim, kitOld:{ h:om.height } }));   /* (the old figure's height and foot: hit as before) */
  return root;
}
/* (RS-971) a dead mimic: a broken chest come to rest on its base, tipped back and onto one corner (the side by the seed's coin),
   the lid fallen back past upright on a twisted hinge and the tongue out, the legs splayed flat; set on the floor by its own skin */
MMK_KIT.dead = { roll:0.22, pitch:-0.3, lid:1.95, twist:0.18, hip:1.15, low:0.35 };
function mobkMimicDead(e){
  const r = e.rig, Rd = e.rd, T = THREE, D = MMK_KIT.dead, S = mobkMimicDead, v = S.v || (S.v = new T.Vector3()); if (!Rd || !r.body || !r.lid) return;
  const k0 = Math.min(1, (Rd.t || 0)/0.6), k = k0*k0*(3 - 2*k0); if (!Rd.ms) Rd.ms = ((e.seed || 0)*7919 % 2) < 1 ? -1 : 1; const s = Rd.ms;
  { /* (upright on its base, turned only about the upright, eased in from the tumble) */ const q = e.root.quaternion, f = (S.f || (S.f = new T.Vector3())).set(0, 0, 1).applyQuaternion(q), yaw = Math.atan2(f.x, f.z), tq = (S.q || (S.q = new T.Quaternion())).setFromEuler((S.eu || (S.eu = new T.Euler())).set(0, yaw, 0, 'YXZ')); q.slerp(tq, k); }
  r.body.position.set(0, r.y0, 0); r.body.rotation.set(D.pitch*k, 0, s*D.roll*k); r.lid.rotation.set(-D.lid*k, 0, -s*D.twist*k);
  for (const L of r.legs){ const lo = L.s===s ? 1 + D.low : 1; L.hip.position.y = L.y0; L.hip.rotation.set(0, 0, L.s*D.hip*lo*k); }   /* (+s about z: the leg swings out to its own side, flat; the low side's further) */
  const m = r.skf; if (!m || !m.skeleton) return; e.holder.updateMatrixWorld(true); m.skeleton.update();
  const P = m.geometry.attributes.position, st = 11, hy = e.holder.matrixWorld.elements[13], U = m.userData; let low = Infinity; U.lowN = (U.lowN || 0) + 1;
  if (!U.lowIx || U.lowN % 20===1){ const ys = []; for (let i=0;i<P.count;i++){ m.getVertexPosition(i, v); ys.push([v.applyMatrix4(m.matrixWorld).y, i]); } ys.sort((a, b)=>a[0] - b[0]); U.lowIx = ys.slice(0, 48).map(q=>q[1]); }
  for (let i=0;i<P.count;i+=st){ m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < low) low = v.y; }
  for (const i of U.lowIx){ m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < low) low = v.y; }
  low -= hy; if (isFinite(low) && Math.abs(low) > 0.001){ e.root.position.y -= low; Rd.lift = (Rd.lift || 0) - low; e.holder.updateMatrixWorld(true); }
}
/* (RS-969) a shark kit: one hide (tools/mob3d/fishrig.py) on a chain of spine bones from the snout to the tail stock and a lower jaw,
   laid over the old shark at its length and height; it swims in a wave running down the chain (the tail's swing the widest), the old
   bob, lunge and pitch moving the whole, the jaw gaping on the wind-up and the bite; dead, it lies on a flank, the body curved and
   the jaw slack */
const FSK_KIT = { len:1.0, rough:0.3, wave:[0.03, 0.05, 0.08, 0.11, 0.15, 0.2], lag:0.7, jaw:0.5, dead:{ roll:1.45, bend:0.09, jaw:0.3 } };
function m3dFishKit(o){
  const n = o && o.mobk, R = n ? MOBK_RIGS[n] : null; if (!n) return null;
  if (!R){ if (MOBK_LIST[n]!==undefined) mobkLoad(n); return null; }   /* (not here yet: the old figure stands in) */
  const S = MOBK_PARTS[n] && MOBK_PARTS[n].skin; if (!S || !R.fish || !Array.isArray(R.spine) || R.spine.length < 3 || !R.hinge) return null;
  const T = THREE, o2 = Object.assign({}, o); delete o2.mobk;
  const old = m3dFish(o2), om = M3D.meta.get(old); if (!om || !om.rig) return null;
  const geo = mobkBeastGeo(n, o.mobFur ? { mobFur:o.mobFur, mobBelly:o.mobBelly } : {}); if (!geo) return null;
  const ob = new T.Box3(); old.updateMatrixWorld(true); old.traverse(q=>{ if (q.isMesh && !q.isSprite) ob.expandByObject(q, true); });
  const oLen = ob.max.z - ob.min.z, k = (o.kitLen || FSK_KIT.len)*oLen/Math.max(0.05, R.L), zc = (ob.max.z + ob.min.z)/2, y0 = (ob.max.y + ob.min.y)/2 - 0.5*k;
  const V3_ = a=>new T.Vector3(a[0]*k, a[1]*k, a[2]*k), sub = (a, b)=>[a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mats = {}, root = new T.Group(), rig = { fish:true, mobkFish:n, kitK:k, sp:[], zc };
  const body = new T.Group(); body.position.set(0, y0 + 0.5*k, zc); root.add(body); rig.body = body; rig.y0 = body.position.y;
  let par = body, prev = [0, 0.5, 0];
  R.spine.forEach(p=>{ const g = new T.Group(); g.position.copy(V3_(sub(p, prev))); par.add(g); rig.sp.push(g); par = g; prev = p; });   /* (each bone the child of the one in front of it: a turn carries the rest of the body behind) */
  const jaw = new T.Group(); jaw.position.copy(V3_(sub(R.hinge, R.spine[0]))); rig.sp[0].add(jaw); rig.jaw = jaw;
  rig.front = rig.sp[0]; rig.tail = rig.sp[rig.sp.length - 1];
  root.updateMatrixWorld(true);
  const host = rig.sp.concat([jaw]), bones = host.map(h=>{ const b = new T.Bone(); h.add(b); return b; }); root.updateMatrixWorld(true);
  const mt = m3dMat(mats, '#ffffff', 'skin', true); mt.side = T.DoubleSide; mt.roughness = o.kitRough || FSK_KIT.rough; mt.userData.dkBack = 1; m3dRimify(mt);   /* (wet and smooth; the inside of the mouth drawn dark) */
  const msh = new T.SkinnedMesh(geo, mt); msh.scale.setScalar(k); msh.position.set(0, y0, zc); msh.castShadow = msh.receiveShadow = true; msh.userData.part = 'mobk'; root.add(msh); root.updateMatrixWorld(true);
  msh.bind(new T.Skeleton(bones)); rig.skf = msh;
  const W = FSK_KIT.wave, nS = rig.sp.length;
  const anim = (r, t, mv, wind, strike, hurt, e)=>{ const sw = t*(4 + mv*3);
    r.body.position.y = r.y0 + Math.sin(t*1.3)*0.025 + wind*0.02; r.body.position.z = r.zc + strike*0.16 - wind*0.05; r.body.rotation.set(-hurt*0.3 - wind*0.15 + strike*0.1, 0, 0);
    r.sp[0].rotation.y = Math.sin(sw + 1.2)*0.05*(1 - strike);
    for (let i=1;i<nS;i++) r.sp[i].rotation.y = Math.sin(sw - i*FSK_KIT.lag)*W[Math.min(W.length - 1, i - 1)]*(1 + mv*0.3)*(1 - 0.5*strike);
    r.jaw.rotation.x = FSK_KIT.jaw*Math.min(1, Math.max(wind*0.4, strike) + Math.max(0, Math.sin(t*0.5) - 0.92)*2); };
  anim(rig, 0, 0, 0, 0, 0, null);
  M3D.meta.set(root, Object.assign({}, om, { rig, anim, kitOld:{ h:om.height, len:oLen } }));   /* (the old figure's height: scaled and hit as before) */
  return root;
}
/* (RS-969) a wyvern kit lying dead: the beast chain wants four legs, so it falls as a tumbling body and the dragon's own dead pose
   (mobkBeastRest's dragon branch: belly down, the hind legs splayed back, the neck stretched along the ground, the tail laid out; the
   wings flat to its sides) is eased in over it, turned only about the upright, and set on the floor by its skin */
function mobkWyvernDead(e){
  const r = e.rig, Rd = e.rd, T = THREE, S = mobkWyvernDead, v = S.v || (S.v = new T.Vector3()); if (!Rd || !r.body) return;
  const k0 = Math.min(1, (Rd.t || 0)/0.7), k = k0*k0*(3 - 2*k0), D = DRK_KIT.deadW, E = (x, y, z)=>new T.Quaternion().setFromEuler(new T.Euler(x, y, z));
  if (!Rd.wq){ Rd.wSide = (mobkSeed(e) & 1) ? 1 : -1;   /* (the flank it lies on: +1 its own right (x > 0) side down) */
    const neck = r.neckJ || [r.neck], at = (o, d)=>o.quaternion.clone().multiply(d); Rd.wq = { body:E(D.pitch, 0, 0), chest:r.chest ? r.chest.quaternion.clone() : null,   /* (each joint's turn at death with the dead pose's change on it: the wyvern's own rest is upright, not the four-legged dragon's) */
    neck:neck.map((o, i)=>o ? at(o, E(D.neck[i] || 0, -Rd.wSide*D.neckY, 0)) : null), head:r.head ? at(r.head, E(D.head, 0, 0)) : null, tail:(r.tailJ || []).map((x, i)=>at(x.j, E(D.tail[i] || 0, D.tailY, 0))),
    legs:r.legs.map(L=>{ const sx = Math.sign(L.hip.position.x) || L.fx || 1, H = sx===Rd.wSide ? D.hind : (D.hindUp || D.hind); return { up:at(L.up, E(H[0], 0, sx*H[1])), knee:at(L.knee, E(H[2], 0, 0)), ank:at(L.ank, E(H[3], 0, 0)) }; }) }; }
  const Q = Rd.wq;
  { const q = e.root.quaternion, f = (S.f || (S.f = new T.Vector3())).set(0, 0, 1).applyQuaternion(q), yaw = Math.atan2(f.x, f.z), tq = (S.q || (S.q = new T.Quaternion())).setFromEuler((S.eu || (S.eu = new T.Euler())).set(0, Rd.wYaw != null ? Rd.wYaw : (Rd.wYaw = yaw), -Rd.wSide*(D.roll || 0), 'YXZ')); q.slerp(tq, k); }
  r.body.quaternion.slerp(Q.body, k); if (r.chest && Q.chest) r.chest.quaternion.slerp(Q.chest, k);
  r.legs.forEach((L, i)=>{ L.up.quaternion.slerp(Q.legs[i].up, k); L.knee.quaternion.slerp(Q.legs[i].knee, k); L.ank.quaternion.slerp(Q.legs[i].ank, k); });
  (r.neckJ || [r.neck]).forEach((o, i)=>{ if (o && Q.neck[i]) o.quaternion.slerp(Q.neck[i], k); }); if (r.head && Q.head) r.head.quaternion.slerp(Q.head, k); (r.tailJ || []).forEach((x, i)=>x.j.quaternion.slerp(Q.tail[i], k));
  if (r.jaw) r.jaw.rotation.x = 0.015;
  if (r.dkW){ r.dkSide = 1; mobkDragonWings(r, 0, 0, 0, 0, null, k, e); }
  const m = r.skf; if (!m || !m.skeleton) return; e.holder.updateMatrixWorld(true); m.skeleton.update();
  const P = m.geometry.attributes.position, st = 11, hy = e.holder.matrixWorld.elements[13], U = m.userData; let low = Infinity; U.lowN = (U.lowN || 0) + 1;
  if (r.dkF && !U.wingV){ const nb = (MOBK_PARTS[r.mobkBeast] || {}).skin, bs = nb ? nb.bones : [], si = m.geometry.attributes.skinIndex; U.wingV = new Uint8Array(P.count); const sw_ = m.geometry.attributes.skinWeight; for (let i=0;i<P.count;i++) for (let c=0;c<4;c++) if (sw_.getComponent(i, c) > 0.03 && /^w[abc]\./.test(bs[si.getComponent(i, c)] || '')) U.wingV[i] = 1; }   /* (RS-977: the floor under the body only - a followed wing is laid to the floor from where the body lies, and a body lifted clear by its wings' own tips lifted them further each frame) */
  const WV = U.wingV;
  if (!U.lowIx || U.lowN % 20===1){ const ys = []; for (let i=0;i<P.count;i++){ if (WV && WV[i]) continue; m.getVertexPosition(i, v); ys.push([v.applyMatrix4(m.matrixWorld).y, i]); } ys.sort((a, b)=>a[0] - b[0]); U.lowIx = ys.slice(0, 48).map(q=>q[1]); }
  for (let i=0;i<P.count;i+=st){ if (WV && WV[i]) continue; m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < low) low = v.y; }
  for (const i of U.lowIx){ m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < low) low = v.y; }
  low -= hy; if (isFinite(low) && Math.abs(low) > 0.001){ e.root.position.y -= low; Rd.lift = (Rd.lift || 0) - low; e.holder.updateMatrixWorld(true); }
  if (r.dkF){ mobkDragonWings(r, 0, 0, 0, 0, null, k, e); e.holder.updateMatrixWorld(true); }   /* (RS-977: the followed wings laid again from where the body now lies) */
}
function mobkFishDead(e){
  const r = e.rig, Rd = e.rd, T = THREE, D = FSK_KIT.dead, S = mobkFishDead, v = S.v || (S.v = new T.Vector3()); if (!Rd) return;
  const k0 = Math.min(1, (Rd.t || 0)/0.7), k = k0*k0*(3 - 2*k0); if (!Rd.fs) Rd.fs = Math.random() < 0.5 ? -1 : 1; const s = Rd.fs;
  { /* (on one flank, turned only about the upright, eased in) */ const q = e.root.quaternion, f = (S.f || (S.f = new T.Vector3())).set(0, 0, 1).applyQuaternion(q), yaw = Math.atan2(f.x, f.z), tq = (S.q || (S.q = new T.Quaternion())).setFromEuler((S.eu || (S.eu = new T.Euler())).set(0, yaw, s*D.roll, 'YXZ')); q.slerp(tq, k); }
  r.body.rotation.set(0, 0, 0); r.body.position.y = r.y0; r.body.position.z = r.zc; r.jaw.rotation.x = D.jaw*k;
  r.sp.forEach((g, i)=>{ g.rotation.set(0, i ? s*D.bend*k*(0.6 + 0.4*i/r.sp.length) : 0, 0); });   /* (the body curved a little, its tail toward the sky side) */
  const m = r.skf; if (!m || !m.skeleton) return; e.holder.updateMatrixWorld(true); m.skeleton.update();
  const P = m.geometry.attributes.position, st = 11, hy = e.holder.matrixWorld.elements[13], U = m.userData; let low = Infinity; U.lowN = (U.lowN || 0) + 1;
  if (!U.lowIx || U.lowN % 20===1){ const ys = []; for (let i=0;i<P.count;i++){ m.getVertexPosition(i, v); ys.push([v.applyMatrix4(m.matrixWorld).y, i]); } ys.sort((a, b)=>a[0] - b[0]); U.lowIx = ys.slice(0, 48).map(q=>q[1]); }
  for (let i=0;i<P.count;i+=st){ m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < low) low = v.y; }
  for (const i of U.lowIx){ m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < low) low = v.y; }
  low -= hy; if (isFinite(low) && Math.abs(low) > 0.001){ e.root.position.y -= low; Rd.lift = (Rd.lift || 0) - low; e.holder.updateMatrixWorld(true); }
}
/* (batch 16) the octopus and its kin by image-to-3D: the body one hide (tools/mob3d/trig.py: a whole octopus from its picture, the arms
   cut off under the head and mantle, the hole capped, Pixal3D's own paint ranked onto the picture's colours, on one bone) carried on the
   old figure's head group; and on each of the old figure's arms a copy of ONE arm hide (srig.py's tentacle mode: one detached octopus arm,
   straightened, 40 bones from its cut base to its tip, its picture unrolled as a texture). The old figure (m3dTentacled, the same portrait
   without its kit) is the figure: its sway, curl, the front arms' rear and lash, its bob and its slumping death all drive the hides - each
   arm's line of points is handed to r.armSet, which puts the arm hide's bones on it (m3dOnSpine), the first TNT_KIT.sink of the hide
   inside the body, each bone as thick as the old arm there times TNT_KIT.girth. The old mantle, eyes and tubes are taken off; a crown
   and an aura stay. Kin by o.kitDye (the arms' texture and the body's paint dyed by brightness) and o.kitEyes (the painted eyes recoloured) */
const TNT_KIT = { calm:0.4, h:0.33, y:-0.05, z:-0.02, girth:1.5, sink:0.07, roll:0, rough:0.3, armLen:1.0, eye:0.026 };
const MOBK_TGEO = {};
function mobkTentBodyGeo(n, dye, eyes){
  const key = n + '|' + (dye || '') + '|' + (eyes || ''); if (MOBK_TGEO[key]) return MOBK_TGEO[key]; const g0 = mobkSerpGeo(n); if (!g0) return null;
  const T = THREE, g = g0.clone(), C = g.attributes.color.array.slice(), d = new T.Color(dye), ec = eyes ? new T.Color(m3dRgb(eyes)) : null; if (!(T.ColorManagement && T.ColorManagement.enabled)){ d.convertSRGBToLinear(); if (ec) ec.convertSRGBToLinear(); }
  let L = 0; const nv = C.length/3; for (let i=0;i<nv;i++) L += 0.2126*C[i*3] + 0.7152*C[i*3+1] + 0.0722*C[i*3+2]; L = Math.max(1e-4, L/nv);
  const cm = [0, 0, 0]; for (let i=0;i<nv;i++) for (let q=0;q<3;q++) cm[q] += C[i*3+q]/nv; const kc = TNT_KIT.calm;
  for (let i=0;i<nv;i++){ const l = 0.2126*C[i*3] + 0.7152*C[i*3+1] + 0.0722*C[i*3+2], f = Math.min(2.2, Math.max(0.2, Math.pow(Math.max(0.05, 1 + (l/L - 1)*TNT_KIT.calm), 0.9))), mx = Math.max(C[i*3], C[i*3+1], C[i*3+2]), mn = Math.min(C[i*3], C[i*3+1], C[i*3+2]), eye = mx > 0.12 && (mx - mn)/mx > 0.4 && C[i*3+1] > C[i*3+2]*1.6 && C[i*3] >= C[i*3+1];
    if (!eye) for (let q=0;q<3;q++) C[i*3+q] = cm[q] + (C[i*3+q] - cm[q])*kc;   /* (the mantle's mottling calmed: the ranked paint reads busy from the game's height) */
    if (eye){ if (ec){ const k = Math.min(1.6, Math.max(0.5, l/0.25)); C[i*3] = ec.r*k; C[i*3+1] = ec.g*k; C[i*3+2] = ec.b*k; } continue; } if (!dye) continue; C[i*3] = d.r*f*0.93 + C[i*3]*0.07; C[i*3+1] = d.g*f*0.93 + C[i*3+1]*0.07; C[i*3+2] = d.b*f*0.93 + C[i*3+2]*0.07; }   /* (each point its dye at its own brightness; the eyes in the kin's eye colour, shaded as painted) */
  g.setAttribute('color', new T.BufferAttribute(new Float32Array(C), 3)); return (MOBK_TGEO[key] = g); }
function m3dTentKit(o){
  const n = o && o.mobk, an = (o && o.kitArm && o.kitArm.mobk) || 'tentacle'; if (!n || (o.kind && o.kind!=='octopus')) return null;
  const R = MOBK_RIGS[n], RA = MOBK_RIGS[an]; if (!R || !RA){ for (const k of [n, an]) if (!MOBK_RIGS[k] && MOBK_LIST[k]!==undefined) mobkLoad(k); return null; }   /* (both kits, or the old figure stands in) */
  if (!R.tbody || !RA.serpent || !RA.tentacle) return null;
  const T = THREE, o2 = Object.assign({}, o); delete o2.mobk; delete o2.kitArm; const root = m3dTentacled(o2), om = M3D.meta.get(root); if (!om || !om.rig || !om.rig.head || !om.rig.arms || !om.rig.arms.length) return null;
  const bg = mobkTentBodyGeo(n, o.kitDye, o.kitEyes), ag = mobkSerpGeo(an); if (!bg || !ag) return null;
  const r = om.rig, head = r.head, mats = {}, K = Object.assign({}, TNT_KIT, o.kitTnt || {});
  head.children.slice(0, 3).forEach(c=>head.remove(c));   /* (the old mantle and its two eyes: the hide's own) */
  for (const A of r.arms){ if (A.tb && A.tb.parent) A.tb.parent.remove(A.tb); }
  /* the body: on one bone in the head group, as tall as K.h, its cut a little under the arms' roots */
  const bm = m3dMat(mats, '#ffffff', 'skin', true).clone(); bm.roughness = K.rough; m3dRimify(bm);
  const hb = new T.Group(); hb.position.set(0, K.y, K.z); head.add(hb); const bb = new T.Bone(); hb.add(bb);
  const bodyM = new T.SkinnedMesh(bg, bm); bodyM.scale.setScalar(K.h); bodyM.position.set(0, K.y, K.z); bodyM.castShadow = bodyM.receiveShadow = true; bodyM.frustumCulled = false; bodyM.userData.part = 'mobk'; head.add(bodyM);
  root.updateMatrixWorld(true); bodyM.bind(new T.Skeleton([bb])); r.skf = bodyM; r.mobkTent = n; r.kitBody = { h:K.h, y:K.y, z:K.z };
  for (const ch of head.children) if (ch!==hb && ch!==bodyM && ch.isMesh && ch.geometry && ch.geometry.type!=='OctahedronGeometry'){ ch.position.set(0, K.y + R.top*K.h*0.93, K.z + (R.back + R.front)*0.15*K.h); }   /* (the herald's crown on the hide's own crown) */
  /* the arms: one hide's copy on each old arm's line */
  const am = m3dMat(mats, '#ffffff', 'skin', true).clone(); am.side = T.DoubleSide; am.roughness = K.rough;
  if (mobkSerpTex(an)){ am.userData.stex = an; am.userData.stTint = o.kitDye ? { dye:o.kitDye, tint:null } : null; } m3dRimify(am);
  const L = Math.max(0.05, (r.armL || 0.42 + r.arms.length*0.008))*K.armLen, sk = K.sink, kk = L*(1 + sk), NB = RA.n, pf = Array.isArray(RA.prof) ? RA.prof : [];
  const prof = z=>{ let i = 0; while (i < pf.length - 2 && pf[i+1][0] < z) i++; const a = pf[i] || [0, RA.R, -RA.R, RA.R], b = pf[i+1] || a, t = b[0] > a[0] ? Math.max(0, Math.min(1, (z - a[0])/(b[0] - a[0]))) : 0; return [a[1]*(1 - t) + b[1]*t, ((a[3] - a[2])*(1 - t) + (b[3] - b[2])*t)/2]; };
  const rad0 = r.rad; r.rad = s=>{ const q = rad0(s); return [q[0]*K.girth, q[1]*K.girth, q[2]]; };   /* (the arms' floor clearance from their kit thickness) */
  r.tnt = { sk, L, NB, roll:K.roll, sx:[], sy:[], u:[] };
  for (let i=0;i<NB;i++){ const s = i/(NB - 1), u = s*(1 + sk) - sk, [w, hh] = prof(s), q = rad0(Math.max(0, u)); r.tnt.u.push(u); r.tnt.sx.push(Math.min(1.5, K.girth*q[0]/Math.max(1e-4, w*kk))); r.tnt.sy.push(Math.min(1.5, K.girth*q[1]/Math.max(1e-4, hh*kk))); }   /* (capped: the hide's capped base, inside the body, is narrower than the old arm's root) */
  r.arms.forEach((A, ai)=>{ const hs = [], bones = [];
    for (let i=0;i<NB;i++){ const h = new T.Group(); h.position.set(0, 0, i/(NB - 1)*kk); root.add(h); hs.push(h); const b = new T.Bone(); h.add(b); bones.push(b); }
    const jb = new T.Bone(); hs[NB - 1].add(jb); bones.push(jb);   /* (the hide's unused jaw bone) */
    const m = new T.SkinnedMesh(ag, am); m.scale.setScalar(kk); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.part = 'mobk'; root.add(m); root.updateMatrixWorld(true); m.bind(new T.Skeleton(bones));
    A.kb = hs; A.km = m; });
  r.armSet = mobkTentArm;
  r.pose(r, 0.7, 0, 0, 0, 0); root.updateMatrixWorld(true);
  M3D.meta.set(root, Object.assign({}, om, { rig:r, kitOld:{ h:om.height } }));
  return root;
}
/* an arm's hide on its line: each bone at its share (the first ones back inside the body, along the line's first heading), turned in the
   line's frame as the old tube was swept, as thick as the old arm there times the girth */
function mobkTentArm(r, A, pts, F){ const Q = r.tnt, S = mobkTentArm, v = S.v || (S.v = new THREE.Vector3()), n = pts.length; if (!A.kb || !Q) return;
  for (let i=0;i<Q.NB;i++){ const h = A.kb[i], u = Q.u[i];
    if (u >= 0) m3dOnSpine(h, pts, F, u); else { m3dOnSpine(h, pts, F, 0); v.copy(F.T[0]).multiplyScalar(u*Q.L); h.position.add(v); }
    if (Q.roll) h.rotateZ(Q.roll); h.scale.set(Q.sx[i], Q.sy[i], 1); } }
/* (RS-978) a portrait whose kit has another body plan than its old figure (the werewolf, the shambling mound and the xorn on the people's
   rig, the forest wyrm a serpent) names its old figure in o.oldFig ({paint, o, h}, a portrait without a kit): until the kit has come, or if
   it can't be had, that old figure stands in (built by the template's builders in its place; the template's key still says the kit is
   missing, so the copy is rebuilt as the kit when it comes, mobkSwap) */
/* (RS-978) lit eyes on a people's-rig kit (o.kitLitEye: the shambling mound's green, the werewolf's amber, the xorn's one great yellow eye):
   the kit's own painted eye patches, found by hue (E.hue [lo, hi] degrees, E.s and E.v the least saturation and brightness of the
   picture's sRGB colour) on the points led by E.bones (default the head, 2), split left and right (E.n 2) or one (E.n 1), each pulled to
   its densest core (E.near of the height); on each a glossy eye disc (a canvas iris, E.iris to E.iris2, a round or slit pupil E.slit, a
   highlight) facing out along the patch's normal, E.out proud of it, lit (E.glow), and a soft glow sprite (E.halo) - hung on the patch's
   bone so it moves with the face; E.front, E.xw, E.y0 keep the search on the face (a fern on the mound's shoulder was as green). Found
   once a kit and setting */
function mobkLitEyes(m, bones, o, mats, RIG){ const T = THREE, E = o.kitLitEye, n = o.mobk, R = MOBK_RIGS[n]; if (!E || !R) return;
  const key = JSON.stringify(E); R._litEye = R._litEye || {}; let out = R._litEye[key];
  const g = m.geometry, P = g.attributes.position, C = g.attributes.color, N = g.attributes.normal, J = g.attributes.skinIndex, W = g.attributes.skinWeight; if (!P || !C || !N || !J) return;
  if (!g.boundingBox) g.computeBoundingBox(); const H = g.boundingBox.max.y - g.boundingBox.min.y;
  if (out===undefined && E.at){ out = R._litEye[key] = E.at.map(p=>({ p, r:(E.rMax || 0.006)*H, n:[0, 0, 1], b:(E.bones || [2])[0], k:0 })); }   /* (RS-982: E.at - the eyes' places in the kit's own frame, given: a skeleton's sockets are dark, with no lit paint to find once its bone is tinted) */
  if (out===undefined){ const B = E.bones || [2], h0 = (E.hue || [80, 160])[0], h1 = (E.hue || [80, 160])[1], L = [], all = []; let mx = 0;
    const sr = v=>Math.pow(Math.max(0, Math.min(1, v/1.12)), 1/2.2);
    for (let i=0;i<P.count;i++){ if (!B.includes(J.getX(i)) || W.getX(i) < 0.4) continue; all.push(i); mx += P.getX(i);
      const r = sr(C.getX(i)), gg = sr(C.getY(i)), b = sr(C.getZ(i)), mxc = Math.max(r, gg, b), mnc = Math.min(r, gg, b), d = mxc - mnc; if (mxc < (E.v || 0.3) || d/Math.max(1e-6, mxc) < (E.s || 0.35)) continue;
      let h = mxc===r ? ((gg - b)/d) % 6 : mxc===gg ? (b - r)/d + 2 : (r - gg)/d + 4; h *= 60; if (h < 0) h += 360; if (h0 <= h1 ? (h >= h0 && h <= h1) : (h >= h0 || h <= h1)) L.push(i); }
    mx = all.length ? mx/all.length : 0; out = [];
    if (E.front || E.xw){ const zs = all.map(i=>P.getZ(i)).sort((x, y)=>x - y), zq = zs[Math.floor(zs.length*(E.front || 0))] || -1e9; for (let k=L.length-1;k>=0;k--){ const i = L[k]; if (P.getZ(i) < zq || (E.xw && Math.abs(P.getX(i) - mx) > E.xw*H) || (E.y0 != null && P.getY(i) < g.boundingBox.min.y + E.y0*H)) L.splice(k, 1); } }   /* (only the face: in front of E.front of its points, within E.xw of the middle, above E.y0 of the height) */
    const at = i=>[P.getX(i), P.getY(i), P.getZ(i)], dd = (i, c)=>Math.hypot(P.getX(i) - c[0], P.getY(i) - c[1], P.getZ(i) - c[2]), med = (A, q)=>{ const v = A.map(i=>at(i)[q]).sort((x, y)=>x - y); return v[v.length >> 1]; };
    const groups = (E.n || 2)===1 ? [L] : [L.filter(i=>P.getX(i) < mx), L.filter(i=>P.getX(i) >= mx)];
    for (let A of groups){ if (A.length < 3) continue; let c = [0, 1, 2].map(q=>med(A, q));
      for (let it=0;it<3;it++){ const K = A.filter(i=>dd(i, c) < (E.near || 0.03)*H); if (K.length < 3) break; A = K; c = [0, 1, 2].map(q=>A.reduce((s_, i)=>s_ + at(i)[q], 0)/A.length); }
      const ds = A.map(i=>dd(i, c)).sort((x, y)=>x - y), r = Math.min((E.rMax || 0.02)*H, Math.max((E.rMin || 0.006)*H, ds[Math.floor(ds.length*0.75)]*(E.grow || 1.2)));
      const nn = [0, 1, 2].map(q=>A.reduce((s_, i)=>s_ + [N.getX(i), N.getY(i), N.getZ(i)][q], 0)), nl = Math.hypot(...nn) || 1, cnt = {}; for (const i of A) cnt[J.getX(i)] = (cnt[J.getX(i)] || 0) + 1;
      out.push({ p:c, r, n:nn.map(v=>v/nl), b:+Object.keys(cnt).sort((x, y)=>cnt[y] - cnt[x])[0], k:A.length }); }
    if ((E.n || 2)===2 && out.length===1){ const G_ = out[0]; out.push({ p:[2*mx - G_.p[0], G_.p[1], G_.p[2]], r:G_.r, n:[-G_.n[0], G_.n[1], G_.n[2]], b:G_.b, k:G_.k, mirrored:true }); }
    R._litEye[key] = out; }
  if (!out.length) return;
  const mk = 'litEye|' + key; let em = mats[mk];
  if (!em){ const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'), gr = x.createRadialGradient(64, 64, 6, 64, 64, 62);
    gr.addColorStop(0, E.iris || '#c8ff60'); gr.addColorStop(0.75, E.iris2 || '#3aa020'); gr.addColorStop(0.9, '#102008'); gr.addColorStop(1, '#060a04'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    if (E.slit){ x.fillStyle = '#050403'; x.beginPath(); x.ellipse(64, 64, 9, 44, 0, 0, Math.PI*2); x.fill(); } else if (E.pupil){ x.fillStyle = '#050403'; x.beginPath(); x.arc(64, 64, E.pupil*62, 0, Math.PI*2); x.fill(); }
    x.fillStyle = 'rgba(255,255,255,0.8)'; x.beginPath(); x.arc(46, 42, 8, 0, Math.PI*2); x.fill(); const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace;
    em = mats[mk] = new T.MeshStandardMaterial({ map:tx, roughness:0.1, metalness:0, emissive:new T.Color('#ffffff'), emissiveMap:tx, emissiveIntensity:E.glow==null ? 0.6 : E.glow }); }
  let eg = mobkLitEyes.geo; if (!eg){ eg = mobkLitEyes.geo = new T.RingGeometry(0.001, 1, 28, 6); const Pq = eg.attributes.position; for (let i=0;i<Pq.count;i++) Pq.setZ(i, Math.sqrt(Math.max(0, 1 - Pq.getX(i)**2 - Pq.getY(i)**2))); eg.computeVertexNormals(); }   /* (a dome, its iris laid flat across it) */
  m.updateMatrixWorld(true);
  for (const S of out){ const bn = bones[S.b] || bones[2]; if (!bn) continue; const wp = m.localToWorld(new T.Vector3(...S.p)), wn = new T.Vector3(...S.n).transformDirection(m.matrixWorld), sc = m.matrixWorld.getMaxScaleOnAxis();
    const d = new T.Mesh(eg, em), lp = bn.worldToLocal(wp.clone().addScaledVector(wn, (E.out || 0.002)*H*sc)); bn.add(d); d.position.copy(lp); d.scale.set(S.r, S.r, S.r*(E.bulge || 0.35)); d.lookAt(wp.clone().addScaledVector(wn, H*sc)); d.userData.part = 'eye'; d.castShadow = false;
    if (E.halo !== 0 && M3D.glowMat){ const sp = new T.Sprite(M3D.glowMat(E.haloCol || E.iris || '#c8ff60', E.halo || 0.45)); sp.position.copy(lp); sp.scale.setScalar(S.r*(E.haloK || 4)); sp.userData.part = 'eyeGlow'; bn.add(sp); } } }
function mobkStandPt(pt){ const o = pt && pt.o; if (!o || !o.oldFig || !o.mobk || MOBK_RIGS[o.mobk]) return pt; if (MOBK_LIST[o.mobk]!==undefined) mobkLoad(o.mobk); return o.oldFig; }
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

if 'm3dBeastKit(o)' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (RS-962): a beast portrait with a kit of its own (o.mobk) is built by m3dBeastKit
    rep("function m3dBeast(o){\n  if (o.were) return m3dWerewolf(o);",
        "function m3dBeast(o){\n  if (o.mobk && !o.were && typeof m3dBeastKit==='function'){ const K = m3dBeastKit(o); if (K) return K; }   /* (RS-962: an image-to-3D beast; its old figure until the kit loads) */\n  if (o.were) return m3dWerewolf(o);")

if 'mobkBeastDead(e)' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (RS-962): a kit beast's dead pose kept sound
    rep("const need = m3dLiftNeed(e, low); if (need > 0) root.position.y += need; C.lift = need;\n  const F0 = Rg.frames[0];",
        "const need = m3dLiftNeed(e, low); if (need > 0) root.position.y += need; C.lift = need;\n  if (r.mobkBeast && typeof mobkBeastDead==='function') mobkBeastDead(e);   /* (RS-962: one hide over the legs) */\n  const F0 = Rg.frames[0];")

if 'm3dSerpentKit(o)' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (RS-966): a serpent portrait with a kit of its own is built by m3dSerpentKit, drawn with its unrolled texture, and dies in its own pose
    rep("function m3dSerpent(o){\n", "function m3dSerpent(o){\n  if (o.mobk && typeof m3dSerpentKit==='function'){ const K = m3dSerpentKit(o); if (K) return K; }   /* (RS-966: an image-to-3D snake; its old figure until the kit loads) */\n")
    rep("function m3dChainPoseSerpent(e){\n", "function m3dChainPoseSerpent(e){\n  if (e.rig && e.rig.mobkSerp && typeof mobkSerpDead==='function'){ mobkSerpDead(e); return; }   /* (RS-966: a kit snake's own dead pose) */\n")
    rep("  if (m.userData.tri) m3dTriplanar(m, m.userData.tri);", "  if (m.userData.stex && typeof MOBK_STEX!=='undefined' && MOBK_STEX[m.userData.stex]){ const r2 = m.onBeforeCompile; m.onBeforeCompile = sh=>{ r2(sh); mobkSerpSh(sh, MOBK_STEX[m.userData.stex], m.userData.stTint); }; m.customProgramCacheKey = ()=>'m3drimstex'; }   /* (RS-966: a serpent kit's hide texture, unrolled from its picture) */\n  if (m.userData.tri) m3dTriplanar(m, m.userData.tri);")

if 'm3dDragonKit(o)' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (RS-965): a dragon portrait with a chain kit is built by m3dDragonKit, its breath from its own mouth, its hide's inside dark
    rep("  if (o.mobk && typeof m3dBeastKit==='function'){ const K = m3dBeastKit(o, 'dragon'); if (K) return K; }   /* (RS-964: an image-to-3D dragon; its old figure until the kit loads) */",
        "  if (o.mobk && typeof m3dDragonKit==='function'){ const K = m3dDragonKit(o); if (K) return K; }   /* (RS-964/965: an image-to-3D dragon; its old figure until the kit loads) */")
    rep("for (const N of e.rig.necks){ v.set(0, -0.01, 0.15); N.head.localToWorld(v);", "for (const N of e.rig.necks){ if (N.mouth) v.copy(N.mouth); else v.set(0, -0.01, 0.15); N.head.localToWorld(v);")
    rep("  if (fF){ const r0 = m.onBeforeCompile; m.onBeforeCompile = sh=>{ r0(sh); mobkFaceSh(sh, MOBK_FACE[m.userData.face]); }; m.customProgramCacheKey = ()=>'m3drimskinface'; }\n",
        "  if (fF){ const r0 = m.onBeforeCompile; m.onBeforeCompile = sh=>{ r0(sh); mobkFaceSh(sh, MOBK_FACE[m.userData.face]); }; m.customProgramCacheKey = ()=>'m3drimskinface'; }\n"
        "  if (m.userData.dkBack){ const r1 = m.onBeforeCompile; m.onBeforeCompile = sh=>{ r1(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\\n  if (!gl_FrontFacing) diffuseColor.rgb = min(diffuseColor.rgb*0.55, vec3(0.09, 0.05, 0.045));').replace('outgoingLight += uRim * rimF;', 'outgoingLight += uRim * rimF * clamp(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))*3.0 + 0.1, 0.0, 1.0);'); }; m.customProgramCacheKey = ()=>'m3drimdkb' + (m.userData.kind==='skin' ? 's' : ''); }   /* (RS-965: a dragon kit's inside - the mouth, a cut - dark, not its painted scales; a sheet seen from behind - a wing Pixal3D made one layer - darker, never paler; the rim light by how pale the hide is, or a black dragon's thin wings glow grey edge-on; RS-971: its program keyed by skin or not - a skin one has the warm light under the skin, and the shark's, compiled first, gave the mimic's chest and the scaled kits a red cast) */\n")

if 'm3dBirdKit(o)' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (RS-967): a bird portrait with a kit is built by m3dBirdKit and dies in its own pose; a treant portrait with a kit by m3dTreantKit
    rep("function m3dBird(o){\n", "function m3dBird(o){\n  if (o.mobk && typeof m3dBirdKit==='function'){ const K = m3dBirdKit(o); if (K) return K; }   /* (RS-967: an image-to-3D bird; its old figure until the kit loads) */\n")
    rep("function m3dTreant(o){\n", "function m3dTreant(o){\n  if (o.mobk && typeof m3dTreantKit==='function'){ const K = m3dTreantKit(o); if (K) return K; }   /* (RS-967: an image-to-3D treant; its old figure until the kit loads) */\n")
    rep("  const need = m3dLiftNeed(e, low, true); if (need) root.position.y += need; R.lift = need;\n}",
        "  const need = m3dLiftNeed(e, low, true); if (need) root.position.y += need; R.lift = need;\n  if (e.rig && e.rig.mobkBird && typeof mobkBirdDead==='function') mobkBirdDead(e);   /* (RS-967: a kit bird's own dead pose, on the floor by its skin) */\n}")

if 'm3dMimicKit(o)' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (RS-971): a mimic portrait with a kit is built by m3dMimicKit
    rep("function m3dMimic(o){\n", "function m3dMimic(o){\n  if (o && o.mobk && typeof m3dMimicKit==='function'){ const K = m3dMimicKit(o); if (K) return K; }   /* (RS-971: an image-to-3D mimic; its old figure until the kit loads) */\n")
if 'mobkMimicDead(e)' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (RS-971): a kit mimic lies dead in its own pose
    rep("  if (e.rig && e.rig.mobkFish && typeof mobkFishDead==='function') mobkFishDead(e);", "  if (e.rig && e.rig.mobkFish && typeof mobkFishDead==='function') mobkFishDead(e);\n  if (e.rig && e.rig.mobkMimic && typeof mobkMimicDead==='function') mobkMimicDead(e);   /* (RS-971: a kit mimic's own dead pose, a broken chest on the floor by its skin) */")
if 'm3dFrogKit(o)' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (RS-968): a frog or toad portrait with a kit is built by m3dFrogKit; a dead one lies in its own pose
    rep("function m3dFrog(o){\n", "function m3dFrog(o){\n  if (o.mobk && !o.croc && typeof m3dFrogKit==='function'){ const K = m3dFrogKit(o); if (K) return K; }   /* (RS-968: an image-to-3D frog or toad; its old figure until the kit loads) */\n")
    rep("  if (e.rig && e.rig.mobkBird && typeof mobkBirdDead==='function') mobkBirdDead(e);", "  if (e.rig && e.rig.mobkBird && typeof mobkBirdDead==='function') mobkBirdDead(e);\n  if (e.rig && e.rig.mobkFrog && typeof mobkFrogDead==='function') mobkFrogDead(e);   /* (RS-968: a kit frog's own dead pose, on the floor by its skin) */")
if 'm3dCrocKit(o)' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (RS-968): a crocodile portrait with a kit is built by m3dCrocKit
    rep("function m3dFrog(o){\n", "function m3dFrog(o){\n  if (o.mobk && o.croc && typeof m3dCrocKit==='function'){ const K = m3dCrocKit(o); if (K) return K; }   /* (RS-968: an image-to-3D crocodile; its old figure until the kit loads) */\n")

if 'r.mobkDragon && r.biped && r.body) return' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (RS-969): a two-legged dragon kit (the wyvern) dies as a tumbling body and lies in the dragon's own dead pose (mobkWyvernDead): the beast chain wants four legs
    rep("  if (r.legs && r.legs.length >= 4 && r.body && !r.arms && r.legs.every(L=>L && L.hip)) return 'quad';",
        "  if (r.mobkDragon && r.biped && r.body) return 'body';   /* (RS-969: the wyvern kit: tumbled, then laid in the dragon's dead pose by mobkWyvernDead) */\n  if (r.legs && r.legs.length >= 4 && r.body && !r.arms && r.legs.every(L=>L && L.hip)) return 'quad';")
    rep("  if (e.rig && e.rig.mobkFish && typeof mobkFishDead==='function') mobkFishDead(e);", "  if (e.rig && e.rig.mobkFish && typeof mobkFishDead==='function') mobkFishDead(e);\n  if (e.rig && e.rig.mobkDragon && e.rig.biped && typeof mobkWyvernDead==='function') mobkWyvernDead(e);   /* (RS-969: a wyvern kit's own dead pose, on the floor by its skin) */")

if 'm3dBugKit(o)' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (batch 15): an insect portrait with a kit (the kalphite) is built by m3dBugKit
    rep("function m3dArachnid(o){\n  if (o.kind==='beetle') return m3dBeetle(o);\n", "function m3dArachnid(o){\n  if (o && o.mobk && typeof m3dBugKit==='function'){ const K = m3dBugKit(o); if (K) return K; }   /* (batch 15: an image-to-3D insect; its old figure until the kit loads) */\n  if (o.kind==='beetle') return m3dBeetle(o);\n")
if 'm3dArachKit(o)' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (RS-983): an arachnid portrait with an arachnid kit (rig.arach: the scorpion, the spider, the crab) is built by m3dArachKit; any other kit name goes on to m3dBugKit as before
    rep("function m3dArachnid(o){\n  if (o && o.mobk && typeof m3dBugKit==='function'){", "function m3dArachnid(o){\n  if (o && o.mobk && typeof m3dArachKit==='function' && MOBK_RIGS[o.mobk] && MOBK_RIGS[o.mobk].arach){ const K = m3dArachKit(o); if (K) return K; }   /* (RS-983: an image-to-3D scorpion, spider or crab on the old figure's own animation; its old figure until the kit loads) */\n  if (o && o.mobk && typeof m3dBugKit==='function'){")
if 'mobkArachDead(e)' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (RS-983): an arachnid kit's knees fold in as it lies dead
    rep("  if (e.rig && e.rig.mobkFlip && typeof mobkFlipDead==='function') mobkFlipDead(e);   /* (RS-979: a flipper kit's own dead pose, on the floor by its skin) */\n", "  if (e.rig && e.rig.mobkFlip && typeof mobkFlipDead==='function') mobkFlipDead(e);   /* (RS-979: a flipper kit's own dead pose, on the floor by its skin) */\n  if (e.rig && e.rig.mobkArach && e.rd && typeof mobkArachDead==='function') mobkArachDead(e);   /* (RS-983: an arachnid kit's knees fold in after its hips) */\n")

if 'mobkSwarmLie(S2' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (batch 15): a swarm's kit beasts (the hyena pack) laid on their sides, legs out, before the scatter throws them, so they land lying, not standing
    rep("    for (const S2 of e.rig.subs){ const g2 = S2.sub; if (!g2 || !g2.parent) continue; hold.attach(g2);",
        "    for (const S2 of e.rig.subs){ const g2 = S2.sub; if (!g2 || !g2.parent) continue; const lie = typeof mobkSwarmLie==='function' && mobkSwarmLie(S2, rnd); hold.attach(g2);")
    rep("w:new T.Vector3(rnd(-7, 7), rnd(-3, 3), rnd(-7, 7)), g:11, bounce:0.25, mu:0.6 })); }\n    if (!e.parts.length) e.parts = null;",
        "w:lie ? new T.Vector3(0, rnd(-2, 2), 0) : new T.Vector3(rnd(-7, 7), rnd(-3, 3), rnd(-7, 7)), g:11, bounce:0.25, mu:0.6 })); }   /* (batch 15: a kit beast laid on its side slides out, spinning only about the upright, mobkSwarmLie) */\n    if (!e.parts.length) e.parts = null;")

if 'userData.kitBack' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (RS-971): a kit whose rig says back (rig.py's splitCuts) is drawn two-sided, its inside near black - a hole a cut left between a wing and an arm, or a tail and a thigh, shows a dark crease, not the background
    rep("    const m = new T.SkinnedMesh(g1, fm || m3dMat(mats, '#ffffff', 'skin', true));",
        "    let mm = fm || m3dMat(mats, '#ffffff', 'skin', true); if (RIG && RIG.back){ const kb = 'kb|' + mm.uuid; mm = mats[kb] || (mats[kb] = (()=>{ const c = mm.clone(); c.side = THREE.DoubleSide; c.userData.kitBack = 1; return m3dRimify(c); })()); }   /* (RS-971: a kit with cuts in its hide is drawn two-sided, its inside dark, see m3dRimify) */\n    const m = new T.SkinnedMesh(g1, mm);")
    rep("  if (m.userData.tri) m3dTriplanar(m, m.userData.tri);",
        "  if (m.userData.kitBack){ const r3 = m.onBeforeCompile, k3 = m.customProgramCacheKey; m.onBeforeCompile = sh=>{ r3(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\\n  if (!gl_FrontFacing) diffuseColor.rgb = min(diffuseColor.rgb*0.3, vec3(0.045, 0.03, 0.028));'); }; m.customProgramCacheKey = ()=>k3.call(m) + 'kb'; }   /* (RS-971: a kit hide's inside, seen through a cut, near black) */\n  if (m.userData.tri) m3dTriplanar(m, m.userData.tri);")

if 'RIG.gloss' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (RS-976): a kit whose rig says gloss ([roughness, metalness, bump]) gets a glossy clone of its hide's material
    rep("    let mm = fm || m3dMat(mats, '#ffffff', 'skin', true); if (RIG && RIG.back){",
        "    let mm = fm || m3dMat(mats, '#ffffff', 'skin', true); if (RIG && RIG.gloss){ const G3 = RIG.gloss, kg = 'kg|' + mm.uuid + '|' + G3.join(','); mm = mats[kg] || (mats[kg] = (()=>{ const c = mm.clone(); c.roughness = G3[0]; c.metalness = G3[1] || 0; if (c.normalScale && G3[2] != null) c.normalScale.set(G3[2], G3[2]); return m3dRimify(c); })()); }   /* (RS-976: a glossy hide - the umber hulk's chitin) */\n    if (RIG && RIG.back){")

if 'mobkCapeFlat(e, r, C)' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (RS-976): a dead kit's cape laid down (mobkCapeFlat), beside the tail's
    rep("  if (r.tfxTail && r.mobk && typeof mobkTailFlat==='function') mobkTailFlat(e, r, C);   /* (batch 13: a kit's stiff tail laid flat on the floor) */\n",
        "  if (r.tfxTail && r.mobk && typeof mobkTailFlat==='function') mobkTailFlat(e, r, C);   /* (batch 13: a kit's stiff tail laid flat on the floor) */\n  if (r.mkCape && r.mobk && typeof mobkCapeFlat==='function') mobkCapeFlat(e, r, C);   /* (RS-976: and its cape) */\n")

if 'mobkWingFlat(e)' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (RS-976): a dead winged kit's upright wing pressed down (mobkWingFlat), before the floor lift
    rep("  if (e.rig.mkWings){ e.holder.updateMatrixWorld(true); }\n",
        "  if (e.rig.mkWings){ e.holder.updateMatrixWorld(true); if (typeof mobkWingFlat==='function') mobkWingFlat(e); }   /* (RS-976: a wing left standing up pressed down) */\n")

if 'mobkSwarmLow(g2, hold, box)' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (RS-976): a laid swarm kit's box as low as its posed hide (mobkSwarmLow)
    rep("hold.attach(g2); const box = m3dRbBox([g2], hold); if (box.isEmpty()) continue;\n",
        "hold.attach(g2); const box = m3dRbBox([g2], hold); if (box.isEmpty()) continue; if (lie && typeof mobkSwarmLow==='function') mobkSwarmLow(g2, hold, box);   /* (RS-976: as low as its folded legs) */\n")

if 'm3dTentKit(o)' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (batch 16): an octopus portrait with a kit (its body and one arm hide) is built by m3dTentKit; the old pose hands each arm's line to the kit (r.armSet); a skin with a hide texture keyed apart from the scaled ones
    rep("function m3dTentacled(o){\n", "function m3dTentacled(o){\n  if (o && o.mobk && typeof m3dTentKit==='function'){ const K = m3dTentKit(o); if (K) return K; }   /* (batch 16: an image-to-3D octopus; its old figure until the kits load) */\n")
    rep("        const F = m3dSpineFrames(pts); m3dTubeSet(A.tb, pts, F, r.rad); }); };", "        const F = m3dSpineFrames(pts); if (r.armSet) r.armSet(r, A, pts, F); else m3dTubeSet(A.tb, pts, F, r.rad); }); };   /* (batch 16: a kit's arm hide on the line) */")
    rep("    const L = 0.42 + n*0.008; rig.arms = [];", "    const L = 0.42 + n*0.008; rig.arms = []; rig.armL = L;")
    rep("m.customProgramCacheKey = ()=>'m3drimstex'; }", "m.customProgramCacheKey = ()=>'m3drimstex' + (m.userData.kind==='skin' ? 's' : ''); }")

if 'mobkLitEyes(m, bones, o' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (RS-978): a people's-rig kit's own painted eyes lit (o.kitLitEye)
    rep("    m.bind(new T.Skeleton(bones)); rig.skf = m; return m; };", "    m.bind(new T.Skeleton(bones)); rig.skf = m; if (o && o.kitLitEye && typeof mobkLitEyes==='function') try{ mobkLitEyes(m, bones, o, mats, RIG); }catch(err){ console.warn(err); }   /* (RS-978: its painted eyes lit) */\n    return m; };")

if 'mobkStandPt(pt)' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (RS-978): a portrait's old figure (o.oldFig) stands in until its kit comes
    rep("    try{ t = m3dBuilders().get(pt.paint)(pt.o||{}); }catch(e){ err = e; } finally { M3D_COLLECT = null; }",
        "    try{ const sp = typeof mobkStandPt==='function' ? mobkStandPt(pt) : pt; t = m3dBuilders().get(sp.paint)(sp.o||{}); }catch(e){ err = e; } finally { M3D_COLLECT = null; }   /* (RS-978: or its old figure, standing in for a kit still to come) */")
    rep("    if (st.raw){ const t = m3dTemplateSkin(pt, key, st.raw); M3D_TRY.delete(key); return t; }",
        "    if (st.raw){ const t = m3dTemplateSkin(typeof mobkStandPt==='function' ? mobkStandPt(pt) : pt, key, st.raw); M3D_TRY.delete(key); return t; }")
    rep("  const szK = monSizeK(m), ph = pt.paint===mpHumanoid && (pt.h||1) < 0.82 ? 0.82 - (0.82 - pt.h)*0.4 : (pt.h||1),",
        "  const spt = pt.o && pt.o.oldFig && pt.o.mobk && !MOBK_RIGS[pt.o.mobk] ? pt.o.oldFig : pt;   /* (RS-978: an old figure standing in for its kit keeps its own size) */\n  const szK = monSizeK(m), ph = spt.paint===mpHumanoid && (spt.h||1) < 0.82 ? 0.82 - (0.82 - spt.h)*0.4 : (spt.h||1),")
    rep("  return m3dTemplateSkin(pt, key, m3dBuilders().get(pt.paint)(pt.o||{}));\n}",
        "  const sp = typeof mobkStandPt==='function' ? mobkStandPt(pt) : pt;   /* (RS-978: a kit still to come: its old figure stands in) */\n  return m3dTemplateSkin(sp, key, m3dBuilders().get(sp.paint)(sp.o||{}));\n}")

if 'r.mobkFlip && r.body) return' not in s.split(B0)[0] + s.split(B1)[-1]:   # once (RS-979): a flipper kit (the plesiosaurus) dies as a tumbling body and lies in its own dead pose (mobkFlipDead): its legs are flippers, not the beast chain's
    rep("  if (r.mobkDragon && r.biped && r.body) return 'body';",
        "  if (r.mobkFlip && r.body) return 'body';   /* (RS-979: a flipper kit: tumbled, then laid on its flank by mobkFlipDead) */\n  if (r.mobkDragon && r.biped && r.body) return 'body';")
    rep("  if (e.rig && e.rig.mobkFish && typeof mobkFishDead==='function') mobkFishDead(e);", "  if (e.rig && e.rig.mobkFish && typeof mobkFishDead==='function') mobkFishDead(e);\n  if (e.rig && e.rig.mobkFlip && typeof mobkFlipDead==='function') mobkFlipDead(e);   /* (RS-979: a flipper kit's own dead pose, on the floor by its skin) */")

mobs = json.load(open(os.path.join(HERE, 'mobs.json')))
FACE_PX, FACE_KB = 256, 25
STEX_KB = 190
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
    if d['skin'].get('fu') and os.path.exists(ft):   # (RS-960 the face texture: the picture's crop, FACE_PX square, as a JPEG under FACE_KB; RS-967 a bird's whole picture, texPx square under texKB)
        from PIL import Image
        FPX, FKB = (int(mobs[n]['rig'].get('texPx', 1024)), int(mobs[n]['rig'].get('texKB', 200))) if d['rig'].get('bird') or mobs[n]['rig'].get('texPx') else (FACE_PX, FACE_KB)
        im = Image.open(ft).convert('RGB').resize((FPX, FPX), Image.LANCZOS)
        for qu in (88, 82, 76, 70, 62, 55):
            bio = io.BytesIO(); im.save(bio, 'JPEG', quality=qu, optimize=True, progressive=False, subsampling=0 if qu >= 76 else 2)
            if (bio.tell() + 2) // 3 * 4 <= FKB * 1024: break   # (its base64 under FACE_KB)
        rg['face'] = fj = base64.b64encode(bio.getvalue()).decode()
    st = os.path.join(HERE, 'out', n + '_stex.png'); sq = 0
    if d['rig'].get('serpent') and os.path.exists(st):   # (RS-966 a serpent's body texture, unrolled: a JPEG under STEX_KB)
        from PIL import Image
        im = Image.open(st).convert('RGB')
        for sq in (86, 80, 74, 68, 60):
            bio = io.BytesIO(); im.save(bio, 'JPEG', quality=sq, optimize=True, progressive=False, subsampling=0 if sq >= 80 else 2)
            if (bio.tell() + 2) // 3 * 4 <= STEX_KB * 1024: break
        rg['stex'] = base64.b64encode(bio.getvalue()).decode()
    if mobs.get(n, {}).get('rig', {}).get('gloss'): rg['gloss'] = mobs[n]['rig']['gloss']   # (RS-976: [roughness, metalness, bump] for a glossy hide - the umber hulk's chitin, matte as Pixal3D's paint, shone like lacquer in its picture)
    if mobs.get(n, {}).get('rig', {}).get('splitCuts') or mobs.get(n, {}).get('rig', {}).get('back'): rg['back'] = 1   # (RS-971: the hide drawn two-sided, the inside dark - what shows through a hole the image-to-3D mesh left, or a cut, is the dark inside, not the floor behind)
    kit_file(kit, b, json.dumps(rg, separators=(',', ':')))
    print(kit, 'packed', len(b), 'bytes', ('face %d px q%d %d bytes' % (FPX, qu, len(fj))) if fj else '' + ((' hide texture q%d %d bytes' % (sq, len(rg['stex']))) if rg.get('stex') else ''))
kits = sorted(f[:-3] for f in os.listdir(MODELS) if f.endswith('.js') and re.match(r'^\w+\.js$', f))
hsh = {k: hashlib.sha1(open(os.path.join(MODELS, k + '.js'), 'rb').read()).hexdigest()[:8] for k in kits}
new = (B0 + '\nconst MOBK_LIST = {   /* (the kits in models/, each with a hash of its file) */\n' + ''.join("  %s:'%s',\n" % (k, hsh[k]) for k in kits) + '};\n' + CODE)
s = s[:i0] + new + s[i1:]
out = (s.replace('\n', '\r\n') if crlf else s).encode('utf8')
assert b'\r\r' not in out
open(F, 'wb').write(out); print('html', size0, '->', len(out), 'bytes;', len(kits), 'kits in models/,', sum(os.path.getsize(os.path.join(MODELS, k + '.js')) for k in kits), 'bytes')
