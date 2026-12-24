"""The hall's pieces made small: python 3_pack.py <workdir> bronzes|trophies [--sheet out.png] [--lib DIR] -> afk/art/hall/<name>.js
Each raw model of <workdir>/m picked in picks.json is welded, decimated (pip install fast-simplification; --lib DIR where it lies), given its normals and its shade
(how hollow it is there) from the raw model, and quantised: window.AFKArt.hall_<name> = {<piece>: {box, p u16, n i8, c u8 (shade, 1 a point), i u16, metal}}.
A trophy's colours are a picture of the raw model from straight before it (raw points' colours), a cell each in one sheet: window.AFKArt.hall_trophies.sheet = {n: cells a side,
src: webp}, and the piece's cell number `at`: its u and v are its own x and y over its box.
A bronze stands on the floor 0.36 long at most and 0.4 high, a trophy hangs with its middle at 0 and its back at z 0, 0.42 across (picks.json: size, turn, pitch, roll, tris, weld, tint, gamma)."""
import sys, os, json, base64, struct, io
import numpy as np
A = sys.argv; W, kind = A[1], A[2]; opt = lambda n, d=None: A[A.index(n) + 1] if n in A else d
if opt('--lib'): sys.path.insert(0, opt('--lib'))
import trimesh, fast_simplification
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt, median_filter
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); PICKS = json.load(open(os.path.join(HERE, 'picks.json')))[kind]
b64 = lambda a: base64.b64encode(a.tobytes()).decode()


def colours(f):   # (trimesh leaves COLOR_0 out when a material is there)
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); a = j['accessors'][j['meshes'][0]['primitives'][0]['attributes']['COLOR_0']]; v = j['bufferViews'][a['bufferView']]
    return np.frombuffer(b, np.float32, a['count'] * 3, 28 + n + v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, 3)


CELL = 176
def front(P, C, b, B):   # the raw model's colours seen from the front, in its box; what no point fell on from its neighbours
    k = (CELL - 1) / (B - b + 1e-9); x = ((P[:, 0] - b[0]) * k[0]).round().astype(int); y = ((B[1] - P[:, 1]) * k[1]).round().astype(int); o = np.argsort(P[:, 2]); I = np.zeros((CELL, CELL, 3)); D = np.full((CELL, CELL), -9.); np.maximum.at(D, (y, x), P[:, 2])
    q = P[:, 2] > D[y, x] - (B[2] - b[2]) * .03; S = np.zeros((CELL, CELL)); np.add.at(I, (y[q], x[q]), C[q]); np.add.at(S, (y[q], x[q]), 1); have = S > 0; I[have] /= S[have][:, None]; I = I.clip(0, 1)
    ix = distance_transform_edt(~have, return_distances=False, return_indices=True); I = I[ix[0], ix[1]]; return np.stack([median_filter(I[..., c], 3) for c in range(3)], -1)


def piece(name, q):
    f = os.path.join(W, 'm', q['file'] + '_trellis.glb')
    if not os.path.exists(f): print(name, 'missing', f); return None
    m = trimesh.load(f).to_geometry(); P, fi = trimesh.sample.sample_surface(m, 90000, seed=3); N = m.face_normals[fi]
    V = np.asarray(m.vertices, float); key = np.round(V / (np.ptp(V, axis=0).max() * q.get('weld', .0022))).astype(np.int64); _, a, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); V = V[a]; F = inv.reshape(-1)[m.faces]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    n = q.get('tris', 1300 if kind == 'bronzes' else 1000); g = trimesh.Trimesh(V, F, process=False); parts = g.split(only_watertight=False, repair=False) if q.get('clean', 1) else [g]
    big = max(len(x.faces) for x in parts); parts = [x for x in parts if len(x.faces) > big * 0.004]; g = trimesh.util.concatenate(parts) if len(parts) > 1 else parts[0]
    v, t = g.vertices.astype(np.float32), g.faces.astype(np.int32)
    for agg in (3, 5, 7, 8, 9, 10):   # (what will not go down gently goes down harder)
        if len(t) > n * 1.06: v, t = fast_simplification.simplify(v, t, target_count=n, agg=agg)
    v = np.asarray(v, float)
    T = cKDTree(P); d, ix = T.query(v, 24); span = np.ptp(P, axis=0).max(); lo = trimesh.Trimesh(v, t, process=False); ln = lo.vertex_normals
    w = np.clip(np.einsum('ijk,ik->ij', N[ix], ln), 0, 1) + 1e-3; nn = (N[ix] * w[..., None]).sum(1); nn = nn * .6 + ln * w.sum(1)[:, None] * .4; nn /= np.linalg.norm(nn, axis=1)[:, None] + 1e-9
    _, ir = T.query(v, 500); hollow = np.einsum('ijk,ik->i', P[ir] - v[:, None], nn) / ir.shape[1] / span; shade = np.clip(.8 - hollow * 42, .25, 1.0)
    if kind == 'trophies': RP, fr = trimesh.sample.sample_surface(m, 420000, seed=4); RC = colours(f)[m.faces[fr]].mean(1)
    else: RP = v; RC = None
    ry = np.radians(q.get('turn', 0)); c, s = np.cos(ry), np.sin(ry); R = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]); v, nn, RP = v @ R.T, nn @ R.T, RP @ R.T
    if 'pitch' in q: r = np.radians(q['pitch']); c, s = np.cos(r), np.sin(r); R = np.array([[1, 0, 0], [0, c, -s], [0, s, c]]); v, nn, RP = v @ R.T, nn @ R.T, RP @ R.T   # (its top toward us)
    if 'roll' in q: r = np.radians(q['roll']); c, s = np.cos(r), np.sin(r); R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]); v, nn, RP = v @ R.T, nn @ R.T, RP @ R.T
    b, B = v.min(0), v.max(0); e = B - b
    if RC is not None: SHEET.append(front(RP, RC, RP.min(0), RP.max(0)) ** (1 / (2.2 * q.get('gamma', 1.0))) * np.array(q.get('tint', [1, 1, 1])))
    if kind == 'bronzes': k = min(.40 / e[0], .40 / e[1], .25 / e[2]) * q.get('size', 1); v = (v - [(b[0] + B[0]) / 2, b[1], (b[2] + B[2]) / 2]) * k
    else: k = .42 / max(e[0], e[1]) * q.get('size', 1); v = (v - [(b[0] + B[0]) / 2, (b[1] + B[1]) / 2, b[2]]) * k; v[:, 2] *= min(1, q.get('deep', .16) / (e[2] * k))
    b, B = v.min(0), v.max(0); u = np.round((v - b) / (B - b + 1e-9) * 65535).astype(np.uint16)
    cc = np.round(shade * 255).astype(np.uint8)
    print(name, len(t), len(v), 'size', np.round(B - b, 3)); return dict(box=[round(float(x), 4) for x in [*b, *B]], p=b64(u), n=b64(np.round(nn * 127).astype(np.int8)), c=b64(cc), i=b64(t.astype(np.uint16)), metal=q.get('metal', 1 if kind == 'bronzes' else 0)), v, t, nn, cc


out, S, SHEET = {}, [], []
for name, q in PICKS.items():
    if isinstance(q, str): q = dict(file=q)
    r = piece(name, q)
    if r: out[name] = r[0]; r[0].update(at=len(SHEET) - 1) if SHEET else None
if SHEET:
    n = int(np.ceil(np.sqrt(len(SHEET)))); I = np.zeros((n * CELL, n * CELL, 3))
    for i, c in enumerate(SHEET): I[i // n * CELL:(i // n + 1) * CELL, i % n * CELL:(i % n + 1) * CELL] = c
    im = Image.fromarray((I.clip(0, 1) * 255).astype(np.uint8)); f = io.BytesIO(); im.save(f, 'webp', quality=82); out['sheet'] = dict(n=n, src='data:image/webp;base64,' + base64.b64encode(f.getvalue()).decode())
    if opt('--sheet'): im.save(opt('--sheet'))
J = os.path.join(HERE, '..', '..', 'afk', 'art', 'hall', kind + '.js'); os.makedirs(os.path.dirname(J), exist_ok=True)
open(J, 'w', newline='\n').write('window.AFKArt = window.AFKArt || {}; window.AFKArt.hall_%s = %s;\n' % (kind, json.dumps(out, separators=(',', ':')))); print(len(PICKS), 'asked,', len(out), 'written,', os.path.getsize(J), 'bytes')
