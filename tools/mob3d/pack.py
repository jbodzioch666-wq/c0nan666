"""Put image-to-3D creature kits into depthcrawl.html, in place (CRLF kept), idempotent.

  python tools/mob3d/pack.py [name ...]      (no names: every mobs.json entry that has out/<name>.json)
  python tools/mob3d/pack.py --drop=<kit>   (take a kit out again)

Each kit is tools/mob3d/out/<name>.json from rig.py. Everything pack.py owns in the html sits between the MOBK-BEGIN and MOBK-END
lines (just before the mind flayer's MFL): the kits' data, MOBK_PARTS = { <kit>: mobkData('<base64>'), ... } and
MOBK_RIGS = { <kit>: {joints}, ... }, and the code that builds them (mobKit, MOBK_PAINT, mobkData). Each run rewrites that block,
replacing the named kits' data and keeping the others. The first run also hooks m3dHumanoid (a portrait asks for a kit with
HUM({ mobk:'<kit>', outfit:'none', leafDress:1, legWear:'skin', ... })) and lets skfKit take decoded arrays.

The data is packed tighter than the older kits' JSON: triangles in a spatial (Morton) order, vertices in order of first use,
indices as high-water codes and positions (12 bits) as deltas, both varints; colours, bones, weights and classes planar;
the whole raw-deflated once (zInflate) and base64'd. About 0.28 MB a 30k-face kit, against 0.45 MB as JSON.
"""
import json, os, re, sys, zlib, base64, struct
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
F = os.path.abspath(os.path.join(HERE, '..', '..', 'depthcrawl.html'))
B0, B1 = '/* MOBK-BEGIN (tools/mob3d/pack.py writes everything down to MOBK-END: edit pack.py, not this) */', '/* MOBK-END */'
BITS = 12

CODE = r'''/* (RS-956) monsters made by image-to-3D (tools/mob3d): a FLUX painting in an A-pose, Pixal3D, rigged in Blender by rig.py with the
   joints found from the mesh's own sections and the arms swung down to hang; one SkinnedMesh on the humanoid rig (skfKit), decoded
   the first time one is built, coloured from the picture itself (rig.py's project). o.mobk names the kit; o.mobSkin repaints its skin, o.mobTint tints it all (the golden goblin) */
function mobkData(b64){ let D = null; return { get skin(){ if (D) return D; const r = atob(b64), z = new Uint8Array(r.length); for (let i=0;i<r.length;i++) z[i] = r.charCodeAt(i);
  const u = zInflate(z), hl = u[0] | u[1] << 8 | u[2] << 16 | u[3] << 24, H = JSON.parse(new TextDecoder().decode(u.subarray(4, 4 + hl))), nv = H.nv, n3 = H.nt*3; let o = 4 + hl;
  const vi = n=>{ const a = new Int32Array(n); for (let k=0;k<n;k++){ let v = 0, s = 0, c; do { c = u[o++]; v += (c & 127)*Math.pow(2, s); s += 7; } while (c & 128); a[k] = v; } return a; };
  const cd = vi(n3), idx = new Uint16Array(n3); let hw = -1; for (let k=0;k<n3;k++){ const v = hw + 1 - cd[k]; idx[k] = v; if (v > hw) hw = v; }
  const dp = vi(nv*3), pos = new Uint16Array(nv*3), Q = 65535/((1 << H.bits) - 1); for (let a=0;a<3;a++){ let x = 0; for (let k=0;k<nv;k++){ const q = dp[a*nv + k]; x += (q & 1) ? -((q + 1)/2) : q/2; pos[k*3 + a] = Math.round(x*Q); } }
  const pl = m=>{ const a = new Uint8Array(nv*m); for (let c=0;c<m;c++) for (let k=0;k<nv;k++) a[k*m + c] = u[o + c*nv + k]; o += nv*m; return a; };
  const c = pl(3), j = pl(4), w = pl(4), k = pl(1);
  return (D = { lo:H.lo, hi:H.hi, ref:H.ref, bones:H.bones, p:new Uint8Array(pos.buffer), i:new Uint8Array(idx.buffer), c, j, w, k }); } }; }
const MOBK = {};
const MOBK_PAINT = { key:o=>(o.mobSkin || '') + '|' + (o.mobTint || ''), paint:(o, S, c)=>{   /* (the kit's own colours are the picture's; o.mobSkin, if given, repaints the skin class (1 in S.k) keeping the shading, o.mobTint tints it all) */
  const k = S.k, L = (a, b, d)=>0.2126*a + 0.7152*b + 0.0722*d, lin = v=>v <= 0.04045 ? v/12.92 : Math.pow((v + 0.055)/1.055, 2.4), n = c.length/3;
  if (o.mobSkin && k && S.ref && S.ref[0]){ const q = new THREE.Color(o.mobSkin), g = L(q.r, q.g, q.b), w = [q.r, q.g, q.b].map(x=>x*0.75 + g*0.25), r0 = S.ref[0].map(lin), ref = Math.max(0.004, L(r0[0], r0[1], r0[2])*1.7);
    for (let i=0;i<n;i++){ if (k[i]!==1) continue; const f = Math.min(2.4, Math.max(0.3, L(c[i*3], c[i*3+1], c[i*3+2])/ref)); c[i*3] = w[0]*f; c[i*3+1] = w[1]*f; c[i*3+2] = w[2]*f; } }
  if (o.mobTint){ const q = new THREE.Color(o.mobTint); let m = 0; for (let i=0;i<n;i++) m += L(c[i*3], c[i*3+1], c[i*3+2]); m = Math.max(0.004, m/n);
    for (let i=0;i<n;i++){ const f = Math.min(2.6, L(c[i*3], c[i*3+1], c[i*3+2])/m), a = k && k[i]===1 ? 1 : 0.7;
      c[i*3] = c[i*3]*(1 - a) + q.r*f*a; c[i*3+1] = c[i*3+1]*(1 - a) + q.g*f*a; c[i*3+2] = c[i*3+2]*(1 - a) + q.b*f*a; } } } };
function mobKit(n){
  if (!n || !MOBK_RIGS[n]) return null; if (MOBK[n]) return MOBK[n]; const R = MOBK_RIGS[n];
  return (MOBK[n] = skfKit(MOBK_PARTS[n], R, 'mobk', (rig, s)=>{ if (s < 0 || !R.tail) return null; const g = new THREE.Group(); g.position.set(...R.tail); rig.hips.add(g); rig.tfxTail = g; return g; }, false, MOBK_PAINT));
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
    head = json.dumps(dict(nv=n, nt=len(I), bits=BITS, lo=S['lo'], hi=S['hi'], ref=S.get('ref'), bones=S['bones']), separators=(',', ':')).encode()
    blob = struct.pack('<I', len(head)) + head + varint(codes) + varint(zz) + b''.join(a[order].T.copy().tobytes() for a in (c, j, w, k.reshape(-1, 1)))
    cz = zlib.compressobj(9, zlib.DEFLATED, -15, 9); dd = cz.compress(blob) + cz.flush()
    return "mobkData('" + base64.b64encode(dd).decode() + "')"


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

mobs = json.load(open(os.path.join(HERE, 'mobs.json')))
drop = [a[7:] for a in sys.argv[1:] if a.startswith('--drop=')]   # (--drop=<kit>: take a kit out of the html)
names = [a for a in sys.argv[1:] if not a.startswith('--')] or (None if drop else [n for n in mobs if not n.startswith('_') and os.path.exists(os.path.join(HERE, 'out', n + '.json'))])
i0 = s.index(B0); i1 = s.index(B1); blk = s[i0:i1]
parts = dict(re.findall(r"^  (\w+): (mobkData\('[^']*'\)),$", blk, re.M)); rigs = dict(re.findall(r"^  (\w+): (\{.*\}),$", blk[blk.find('const MOBK_RIGS = {'):blk.find('\n};', blk.find('const MOBK_RIGS = {'))] if 'const MOBK_RIGS = {' in blk else '', re.M))
for k in drop: parts.pop(k, None); rigs.pop(k, None); print(k, 'dropped')
for n in names or []:
    d = json.load(open(os.path.join(HERE, 'out', n + '.json'))); kit = mobs.get(n, {}).get('kit', n)
    parts[kit] = encode(d['skin']); rigs[kit] = json.dumps(d['rig'], separators=(',', ':'))
    print(kit, 'packed', len(parts[kit]), 'bytes')
new = (B0 + '\nconst MOBK_PARTS = {\n' + ''.join('  %s: %s,\n' % (k, parts[k]) for k in sorted(parts)) + '};\nconst MOBK_RIGS = {\n'
       + ''.join('  %s: %s,\n' % (k, rigs[k]) for k in sorted(rigs)) + '};\n' + CODE)
s = s[:i0] + new + s[i1:]
out = (s.replace('\n', '\r\n') if crlf else s).encode('utf8')
assert b'\r\r' not in out
open(F, 'wb').write(out); print('html', size0, '->', len(out), 'bytes')
