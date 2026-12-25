"""The realm hall's showpieces: python 3_pack.py <workdir> <afk-bronze's workdir> [--sheet out.png] [--only a,b] -> afk/art/hall/grand.js
The same raw models as the house's little bronzes and trophies (../afk-bronze) and the ones of 1_pictures.py, with three times the points, for a hall where one is seen as big as the banner.
window.AFKArt.hall_grand = {<piece>: {box, nv, nt, metal, at, z: deflated and base64: positions (11 bits, a plane an axis, zigzag steps from the point before, high
bytes then low), normals (-31..31, 3 planes of steps), shade (0..63, steps), corners (3 planes, how far below the next new point: 0 a new one; high bytes then low)}, sheet: {n: cells a side, src: webp}} - a trophy's colours as in hall_trophies, its u and v are its own x and y over its box."""
import sys, os, json, base64, struct, io, subprocess, time, zlib
import numpy as np, trimesh
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt, median_filter
from PIL import Image
A = sys.argv; W, WB = A[1], A[2]; opt = lambda n, d=None: A[A.index(n) + 1] if n in A else d
HERE = os.path.dirname(os.path.abspath(__file__)); CELL = 288; TRIS = 3400
P0 = json.load(open(os.path.join(HERE, '..', 'afk-bronze', 'picks.json'))); OWN = json.load(open(os.path.join(HERE, 'picks.json')))
L = {}
for k, d in (('bronzes', WB), ('trophies', WB)):
    for n, q in P0[k].items(): q = dict(file=q) if isinstance(q, str) else dict(q); L[n + ('_mount' if k == 'bronzes' else '')] = dict(q, dir=d, bronze=k == 'bronzes')
for n, q in OWN['trophies'].items(): L[n] = dict(q, dir=W, bronze=False)
for n, q in OWN.get('over', {}).items(): L[n].update(q)
if opt('--only'): L = {k: v for k, v in L.items() if k in opt('--only').split(',')}
L = {k: v for k, v in L.items() if os.path.exists(os.path.join(v['dir'], 'm', v['file'] + '_trellis.glb')) or print(k, 'has no raw model')}
os.makedirs(os.path.join(W, 'low'), exist_ok=True); J = os.path.join(W, 'low', 'list.json')
for k, q in L.items(): q['low'] = os.path.join(W, 'low', '%s_%d%s.npz' % (q['file'], q.get('gtris', TRIS), '_v%d' % q['voxel'] if q.get('voxel') else ''))
todo = [dict(glb=os.path.join(q['dir'], 'm', q['file'] + '_trellis.glb'), out=q['low'], tris=q.get('gtris', TRIS), voxel=q.get('voxel')) for q in L.values() if not os.path.exists(q['low'])]
if todo:
    json.dump(todo, open(J, 'w')); os.path.exists(J + '.log') and os.remove(J + '.log')
    subprocess.run([os.path.expandvars(r'%LOCALAPPDATA%\Microsoft\WindowsApps\blender-launcher.exe'), '-b', '--factory-startup', '-P', os.path.join(HERE, '2_low.py'), '--', J]); t0 = time.time()
    while time.time() - t0 < 900 and not (os.path.exists(J + '.log') and 'done' in open(J + '.log').read()): time.sleep(1)
    print(open(J + '.log').read())


def colours(f):
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); a = j['accessors'][j['meshes'][0]['primitives'][0]['attributes']['COLOR_0']]; v = j['bufferViews'][a['bufferView']]
    return np.frombuffer(b, np.float32, a['count'] * 3, 28 + n + v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, 3)


def front(P, C, b, B):   # the raw colours seen from the front, in the piece's box
    k = (CELL - 1) / (B - b + 1e-9); x = ((P[:, 0] - b[0]) * k[0]).round().astype(int).clip(0, CELL - 1); y = ((B[1] - P[:, 1]) * k[1]).round().astype(int).clip(0, CELL - 1); I = np.zeros((CELL, CELL, 3)); D = np.full((CELL, CELL), -9.); np.maximum.at(D, (y, x), P[:, 2])
    q = P[:, 2] > D[y, x] - (B[2] - b[2]) * .03; S = np.zeros((CELL, CELL)); np.add.at(I, (y[q], x[q]), C[q]); np.add.at(S, (y[q], x[q]), 1); have = S > 0; I[have] /= S[have][:, None]; I = I.clip(0, 1)
    ix = distance_transform_edt(~have, return_distances=False, return_indices=True); I = I[ix[0], ix[1]]; return np.stack([median_filter(I[..., c], 3) for c in range(3)], -1)


def rot(q):
    R = np.eye(3)
    for n, ax in (('turn', 1), ('pitch', 0), ('roll', 2)):
        r = np.radians(q.get(n, 0)); c, s = np.cos(r), np.sin(r); R = {1: np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]), 0: np.array([[1, 0, 0], [0, c, -s], [0, s, c]]), 2: np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])}[ax] @ R
    return R


def walk(t):   # the faces in an order that goes from neighbour to neighbour: the next one shares an edge and brings at most one new corner
    E = {}
    for i, f in enumerate(t):
        for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])): E.setdefault((a, b), []).append(i)
    seen = np.zeros(len(t), bool); out = []
    for s in range(len(t)):
        if seen[s]: continue
        S = [(s, 0)]; seen[s] = True
        while S:
            i, r = S.pop(); f = [int(t[i][(r + k) % 3]) for k in range(3)]; out.append(f)
            for a, b in ((f[2], f[0]), (f[1], f[2]), (f[0], f[1])):
                for j in E.get((b, a), []):
                    if not seen[j]: seen[j] = True; g = [int(x) for x in t[j]]; S.append((j, g.index(b)))
    return np.array(out)


def steps(a):   # 16 bit steps, high bytes then low
    d = np.diff(a.astype(np.int32), prepend=0).astype(np.int16).astype(np.int32); z = ((d << 1) ^ (d >> 31)).astype(np.uint16); return split(z)


def split(z): z = z.astype(np.uint16); return (z >> 8).astype(np.uint8).tobytes() + (z & 255).astype(np.uint8).tobytes()


def below(t):   # corners as how far below the next new one: 0 a new one
    o = np.empty(t.size, np.uint16); top = 0
    for i, c in enumerate(t.reshape(-1)):
        o[i] = top - c
        if c == top: top += 1
    return o.reshape(-1, 3)


out, SHEET, tot = {}, [], 0
for name, q in L.items():
    f = os.path.join(q['dir'], 'm', q['file'] + '_trellis.glb'); m = trimesh.load(f).to_geometry(); P, fi = trimesh.sample.sample_surface(m, 260000, seed=3); N = m.face_normals[fi]; z = np.load(q['low']); v, t = z['v'], z['f']
    g = trimesh.Trimesh(v, t, process=False); parts = g.split(only_watertight=False, repair=False)
    if len(parts) > 1: big = max(len(x.faces) for x in parts); g = trimesh.util.concatenate([x for x in parts if len(x.faces) > big * q.get('scrap', .004)]); v, t = np.asarray(g.vertices, float), g.faces
    # (points in the order the faces ask for them)
    t = walk(np.asarray(t)); u, first = np.unique(t.reshape(-1), return_index=True); order = u[np.argsort(first)]; back = np.zeros(len(v), int); back[order] = np.arange(len(order)); v, t = v[order], back[t]
    T = cKDTree(P); _, ix = T.query(v, 14); span = np.ptp(P, axis=0).max(); ln = trimesh.Trimesh(v, t, process=False).vertex_normals
    w = np.clip(np.einsum('ijk,ik->ij', N[ix], ln), 0, 1) + 1e-3; nn = (N[ix] * w[..., None]).sum(1); nn = nn * .7 + ln * w.sum(1)[:, None] * .3; nn /= np.linalg.norm(nn, axis=1)[:, None] + 1e-9
    _, ir = T.query(v, 1200); hollow = np.einsum('ijk,ik->i', P[ir] - v[:, None], nn) / ir.shape[1] / span; shade = np.clip(.82 - hollow * 42, .22, 1.0)
    R = rot(q); v, nn = v @ R.T, nn @ R.T
    if not q['bronze']:
        RP, fr = trimesh.sample.sample_surface(m, 900000, seed=4); RP = RP @ R.T; C = colours(f)[m.faces[fr]].mean(1); lo, hi = v.min(0), v.max(0); SHEET.append(front(RP, C, lo, hi) ** (1 / (2.2 * q.get('gamma', 1.0))) * np.array(q.get('tint', [1, 1, 1])))
    b, B = v.min(0), v.max(0); e = B - b
    if q['bronze']: k = min(.40 / e[0], .40 / e[1], .25 / e[2]); v = (v - [(b[0] + B[0]) / 2, b[1], (b[2] + B[2]) / 2]) * k
    else: k = .42 / max(e[0], e[1]) * q.get('gsize', 1); v = (v - [(b[0] + B[0]) / 2, (b[1] + B[1]) / 2, b[2]]) * k; v[:, 2] *= min(1, q.get('gdeep', .26) / (e[2] * k))
    b, B = v.min(0), v.max(0); u = np.round((v - b) / (B - b + 1e-9) * 65535).astype(np.uint16)
    raw = b''.join(steps(u[:, i] >> 5) for i in range(3)) + b''.join(np.diff(np.round(nn[:, i] * 31).astype(np.int8), prepend=np.int8(0)).astype(np.int8).tobytes() for i in range(3)) + np.diff(np.round(shade * 63).astype(np.uint8), prepend=np.uint8(0)).tobytes() + b''.join(split(below(t)[:, i]) for i in range(3))
    c = base64.b64encode(zlib.compress(raw, 9)).decode(); tot += len(c)
    out[name] = dict(box=[round(float(x), 4) for x in [*b, *B]], nv=len(v), nt=len(t), z=c, metal=q.get('metal', 1 if q['bronze'] else 0)); q['bronze'] or out[name].update(at=len(SHEET) - 1)
    print(name, len(t), len(v), len(raw), '->', len(c), 'size', np.round(B - b, 3), flush=True)
n = int(np.ceil(np.sqrt(len(SHEET)))) or 1; I = np.zeros((n * CELL, n * CELL, 3))
for i, c in enumerate(SHEET): I[i // n * CELL:(i // n + 1) * CELL, i % n * CELL:(i % n + 1) * CELL] = c
im = Image.fromarray((I.clip(0, 1) * 255).astype(np.uint8)); f = io.BytesIO(); im.save(f, 'webp', quality=78, method=6); s = base64.b64encode(f.getvalue()).decode(); print('pieces', tot, 'sheet', len(s)); out['sheet'] = dict(n=n, src='data:image/webp;base64,' + s)
if opt('--sheet'): im.save(opt('--sheet'))
J = os.path.join(HERE, '..', '..', 'afk', 'art', 'hall', 'grand.js')
open(J, 'w', newline='\n').write('window.AFKArt = window.AFKArt || {}; window.AFKArt.hall_grand = %s;\n' % json.dumps(out, separators=(',', ':'))); print(len(out) - 1, 'pieces,', os.path.getsize(J), 'bytes')
subprocess.run([sys.executable, os.path.join(HERE, '5_fine.py'), W])   # (the three with a picture of their own go in last)
