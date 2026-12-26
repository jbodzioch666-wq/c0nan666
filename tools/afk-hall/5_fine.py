"""The showpieces that have a picture of their own: python 5_fine.py <workdir> [--only a,b] [--look dir] -> puts them into afk/art/hall/grand.js (run by 3_pack.py at its end), those marked "two" into grand2.js (a new one: its name in showcase3d.js TWO as well)
picks.json "fine": {<piece>: {file, pitch, turn, roll, cut, voxel, tris, tex, ...}}; raw models <workdir>/trophies2/m/<file>_trellis.glb, made with --remesh 1024 --faces 900000: their colours are as fine as the picture and go right round,
so every texel takes the colour and the normal of the raw points nearest to it. Where the model lost its markings ("paint"): view.py draws it from the front, FLUX paints over that, and the picture is laid on.
A fine piece = {box, nv, nt, uv: 1, z: as in 3_pack.py and after it u and v (2 planes of steps, 12 bits), col, nrm (the normal in the piece's own axes), mr (G how rough, B metal), glow (what is hot in it, in its own light: "glow" [least red over blue, all of it, how strong]): webp}."""
import sys, os, json, base64, io, struct, subprocess, time, zlib
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates, maximum_filter
from PIL import Image
A = sys.argv; W = os.path.join(A[1], 'trophies2'); opt = lambda n, d=None: A[A.index(n) + 1] if n in A else d
HERE = os.path.dirname(os.path.abspath(__file__)); J = os.path.join(HERE, '..', '..', 'afk', 'art', 'hall', 'grand.js')
L = json.load(open(os.path.join(HERE, 'picks.json')))['fine']
if opt('--only'): L = {k: v for k, v in L.items() if k in opt('--only').split(',')}


def rot(q):
    R = np.eye(3)
    for n, ax in (('turn', 1), ('pitch', 0), ('roll', 2)):
        r = np.radians(q.get(n, 0)); c, s = np.cos(r), np.sin(r); R = {1: np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]), 0: np.array([[1, 0, 0], [0, c, -s], [0, s, c]]), 2: np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])}[ax] @ R
    return R


def glb(f):
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); p = j['meshes'][0]['primitives'][0]
    def acc(i): a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]; c = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]; return np.frombuffer(b, t, a['count'] * c, 28 + n + v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c)
    return acc(p['attributes']['POSITION']).astype(float), acc(p['indices']).reshape(-1, 3), acc(p['attributes']['COLOR_0'])[:, :3].astype(float)


def pixel(p, P): b, e = P.min(0), P.max(0); k = 920 / max((e - b)[:2]); return (p[:, 0] - (b[0] + e[0]) / 2) * k + 512, 512 - (p[:, 1] - (b[1] + e[1]) / 2) * k   # (view.py's picture)


def texels(uv, N):   # for every texel its face and its place in it (faces drawn a little too big: no gaps at the seams)
    F = np.full((N, N), -1); B = np.zeros((N, N, 3)); D = np.full((N, N), -9.)
    for i, t in enumerate(uv * N):
        x0, y0 = np.floor(t.min(0) - 1).astype(int).clip(0, N - 1); x1, y1 = np.ceil(t.max(0) + 1).astype(int).clip(0, N - 1); gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); d = (t[1, 0] - t[0, 0]) * (t[2, 1] - t[0, 1]) - (t[2, 0] - t[0, 0]) * (t[1, 1] - t[0, 1])
        if abs(d) < 1e-9: continue
        b = ((gx - t[0, 0]) * (t[2, 1] - t[0, 1]) - (t[2, 0] - t[0, 0]) * (gy - t[0, 1])) / d; c = ((t[1, 0] - t[0, 0]) * (gy - t[0, 1]) - (gx - t[0, 0]) * (t[1, 1] - t[0, 1])) / d; w = np.stack([1 - b - c, b, c], -1); m = w.min(-1); h = np.sqrt(abs(d)); s = (slice(y0, y1 + 1), slice(x0, x1 + 1)); g = (m * h > -1.2) & (np.minimum(m, 0) > D[s])
        F[s][g] = i; B[s][g] = w[g]; D[s][g] = np.minimum(m, 0)[g]
    return F, B.clip(0, 1) / B.clip(0, 1).sum(-1, keepdims=True).clip(1e-9)


def order(t):   # faces from neighbour to neighbour (3_pack.py's walk)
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


def split(z): z = z.astype(np.uint16); return (z >> 8).astype(np.uint8).tobytes() + (z & 255).astype(np.uint8).tobytes()
def steps(a): d = np.diff(a.astype(np.int32), prepend=0).astype(np.int16).astype(np.int32); return split(((d << 1) ^ (d >> 31)).astype(np.uint16))
def small(v): return np.diff(v, prepend=v.dtype.type(0)).astype(v.dtype).tobytes()


def below(t):
    o = np.empty(t.size, np.uint16); top = 0
    for i, c in enumerate(t.reshape(-1)):
        o[i] = top - c
        if c == top: top += 1
    return o.reshape(-1, 3)


def webp(a, q): f = io.BytesIO(); Image.fromarray((a.clip(0, 1) * 255).round().astype(np.uint8)).save(f, 'webp', quality=q, method=6); return 'data:image/webp;base64,' + base64.b64encode(f.getvalue()).decode()
def lum(c): return c @ np.array([.3, .59, .11])


def near(C, q):   # how much a colour is of the stuff q = [r, g, b, width]: by hue and strength, less by how light it is
    a, b = C / (C.sum(-1, keepdims=True) + .06), np.array(q[:3]) / (sum(q[:3]) + .06); d = np.linalg.norm(a - b, axis=-1) + .12 * abs(lum(C) - lum(np.array(q[:3]))); return np.clip(1.5 - d / q[3], 0, 1)


def grade(C, q):   # the raw colours toward the picture's
    C = C ** (1 / q.get('gamma', 1)); g = lum(C)[..., None]; C = g + (C - g) * q.get('sat', 1); m = np.zeros(C.shape[:-1])
    for w, k in q.get('dye', []): a = near(C, w)[..., None]; C = C * (1 - a) + a * C * np.array(k)
    if q.get('brass'): w, k = q['brass']; m = near(C, w); C = C * (1 - m[..., None]) + m[..., None] * np.clip(lum(C)[..., None] * np.array(k), 0, 1)
    return (C * np.array(q.get('tint', [1, 1, 1]))).clip(0, 1), m


os.makedirs(os.path.join(W, 'low'), exist_ok=True); raw = lambda q: os.path.join(W, 'm', q['file'] + '_trellis.glb').replace('\\', '/'); todo = []
for k, q in L.items():
    d = dict(glb=raw(q), rot=rot(q).tolist(), cut=q.get('cut'), voxel=q.get('voxel'), tris=q.get('tris', 9000), angle=q.get('angle', 72)); q['low'] = os.path.join(W, 'low', '%s_%08x.npz' % (q['file'], zlib.crc32(json.dumps(d).encode()))).replace('\\', '/')
    if not os.path.exists(q['low']): todo.append(dict(d, out=q['low']))
if todo:
    Q = os.path.join(W, 'low', 'list.json'); json.dump(todo, open(Q, 'w')); os.path.exists(Q + '.log') and os.remove(Q + '.log')
    subprocess.run([os.path.expandvars(r'%LOCALAPPDATA%\Microsoft\WindowsApps\blender-launcher.exe'), '-b', '--factory-startup', '-P', os.path.join(HERE, '5_low.py'), '--', Q]); t0 = time.time()
    while time.time() - t0 < 900 and not (os.path.exists(Q + '.log') and 'done\n' in open(Q + '.log').read()): time.sleep(1)
    print(open(Q + '.log').read())

CR = b'\r\n' in open(J, 'rb').read()[-4:]; J2 = J.replace('grand.js', 'grand2.js')
def book(f, n): s = open(f).read() if os.path.exists(f) else 'window.AFKArt.%s = {};' % n; head = 'window.AFKArt.%s = ' % n; at = s.index(head) + len(head); return json.loads(s[at:s.rindex(';')])
out, two = book(J, 'hall_grand'), book(J2, 'hall_grand2')
for name, q in L.items():
    z = np.load(q['low']); v, f, uv = z['v'], z['f'], z['uv'].copy(); uv = uv.clip(0, 1); uv[..., 1] = 1 - uv[..., 1]; N = q.get('tex', 1024)
    P, T, C = glb(raw(q)); P = P @ rot(q).T; C = C.clip(0, 1) ** (1 / 2.2)
    if q.get('cut'): x, y, zz = P.T; ok = ~eval(q['cut'], dict(np=np), dict(x=x, y=y, z=zz)); T = T[ok[T].all(1)]
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); vn = np.zeros_like(P); [np.add.at(vn, T[:, i], fn) for i in range(3)]; vn /= np.linalg.norm(vn, axis=1)[:, None] + 1e-12
    r = np.random.default_rng(2); i = np.repeat(np.arange(len(T)), 2); w = r.dirichlet([1, 1, 1], len(i)); S = np.r_[P[np.unique(T)], np.einsum('ijk,ij->ik', P[T[i]], w)]; SN = np.r_[vn[np.unique(T)], np.einsum('ijk,ij->ik', vn[T[i]], w)]; SC = np.r_[C[np.unique(T)], np.einsum('ijk,ij->ik', C[T[i]], w)]; tree = cKDTree(S); span = np.ptp(v, axis=0).max()
    # the low mesh: a point a corner where the picture is cut
    key = np.c_[f.reshape(-1), np.round(uv.reshape(-1, 2) * 4095)].astype(int); u, inv = np.unique(key, axis=0, return_inverse=True); t = order(inv.reshape(-1, 3)); a, first = np.unique(t.reshape(-1), return_index=True); o = a[np.argsort(first)]; back = np.zeros(len(u), int); back[o] = np.arange(len(o)); t = back[t]; u = u[o]; lv = v[u[:, 0]]
    g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); ln = np.zeros_like(v); [np.add.at(ln, f[:, i], g) for i in range(3)]; ln /= np.linalg.norm(ln, axis=1)[:, None] + 1e-12
    # the hollows, darker (as in 3_pack.py), by the raw points round a place
    sub = S[r.permutation(len(S))[:260000]]; st = cKDTree(sub)
    # the picture: each texel the raw points nearest, those that look the same way first
    F, B = texels(uv, N); have = F >= 0; fi = F[have]; bb = B[have]; X = np.einsum('ijk,ij->ik', v[f[fi]], bb); XN = np.einsum('ijk,ij->ik', ln[f[fi]], bb); XN /= np.linalg.norm(XN, axis=1)[:, None] + 1e-12
    dd, ix = tree.query(X, 10, workers=-1); w = np.clip(np.einsum('ijk,ik->ij', SN[ix], XN), 0, 1) ** 2 + 1e-4; w /= (dd + span * .0009) ** 2; w /= w.sum(1, keepdims=True); c = (SC[ix] * w[..., None]).sum(1); nn = (SN[ix] * w[..., None]).sum(1); nn = nn * q.get('relief', 1) + XN * (1 - q.get('relief', 1)); nn /= np.linalg.norm(nn, axis=1)[:, None] + 1e-12
    if q.get('paint'):   # (a picture laid on what faces the front, clear of its edges; what it does not reach takes the nearest painted colour, with "own" the model's own)
        I = np.asarray(Image.open(os.path.join(W, 'v', q['paint'] + '.png')).convert('RGB').resize((1024, 1024), 3)) / 255; x, y = pixel(S, P[T.reshape(-1)]); D = np.full((1024, 1024), -9.); np.maximum.at(D, (y.astype(int), x.astype(int)), S[:, 2]); D = maximum_filter(D, 3); inside = distance_transform_edt(D > -8) > 5; x, y = pixel(X, P[T.reshape(-1)]); xi, yi = x.astype(int).clip(0, 1023), y.astype(int).clip(0, 1023)
        g = np.clip((nn[:, 2] - .22) / .25, 0, 1) * inside[yi, xi] * (X[:, 2] > D[yi, xi] - .03 * span); pc = np.stack([map_coordinates(I[..., a], [y - .5, x - .5], order=1, mode='nearest') for a in range(3)], -1); on = g > .9; _, jx = cKDTree(X[on]).query(X, 6, workers=-1); far = c if q.get('own') else pc[on][jx].mean(1); c = pc * g[:, None] + far * (1 - g[:, None])
        if q.get('carve'): H = gaussian_filter(near(I, q['brass'][0]).clip(0, 1), 3) * -q['carve']; hy, hx = np.gradient(H); at = lambda a: map_coordinates(a, [y - .5, x - .5], order=1, mode='nearest') * g; nn[:, 0] -= at(hx); nn[:, 1] += at(hy); nn /= np.linalg.norm(nn, axis=1)[:, None] + 1e-12   # (what is painted in gold lies in a groove)
    hot = None
    if q.get('glow'): lo, hi, k = q['glow']; hot = (c * (np.clip((c[:, 0] - c[:, 2] - lo) / (hi - lo), 0, 1) * np.clip((c[:, 0] - .45) / .25, 0, 1) * k)[:, None]).clip(0, 1)
    c, m = grade(c, q); _, ir = st.query(lv, 1200, workers=-1); vv = ln[u[:, 0]]; hollow = np.einsum('ijk,ik->i', sub[ir] - lv[:, None], vv) / 1200 / span; shade = np.clip(.86 - hollow * q.get('hollow', 30), .3, 1)
    col, nrm, mr = np.zeros((N, N, 3)), np.zeros((N, N, 3)), np.zeros((N, N, 3)); col[have] = c; nrm[have] = nn * .5 + .5; mr[have] = np.stack([m * 0, q.get('rough', .6) * (1 - m) + .34 * m, m], -1); ix = distance_transform_edt(~have, return_distances=False, return_indices=True); col, nrm, mr = (a[ix[0], ix[1]] for a in (col, nrm, mr))
    if q.get('show'): G = rot(dict(turn=q['show'])); lv, vv, nrm = lv @ G.T, vv @ G.T, (nrm * 2 - 1) @ G.T * .5 + .5   # (hung with another side to the room than the one it was painted from)
    b, e = lv.min(0), lv.max(0); k = .42 / max((e - b)[:2]); lv = (lv - [(b[0] + e[0]) / 2, (b[1] + e[1]) / 2, b[2]]) * k; b, e = lv.min(0), lv.max(0); p = np.round((lv - b) / (e - b) * 65535).astype(np.uint16)
    data = b''.join(steps(p[:, i] >> 5) for i in range(3)) + b''.join(small(np.round(vv[:, i] * 31).astype(np.int8)) for i in range(3)) + small(np.round(shade * 63).astype(np.uint8)) + b''.join(split(below(t)[:, i]) for i in range(3)) + b''.join(steps(u[:, i]) for i in (1, 2))
    half = lambda a, n: np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((n, n), 1)) / 255
    d = dict(box=[round(float(x), 4) for x in [*b, *e]], nv=len(lv), nt=len(t), uv=1, z=base64.b64encode(zlib.compress(data, 9)).decode(), col=webp(col, q.get('q', 78)), nrm=webp(half(nrm, q.get('ntex', 768)), q.get('nq', 62)), rough=q.get('rough', .6), env=q.get('env', .6))
    if q.get('metal'): d['metal'] = q['metal']
    if hot is not None: h = np.zeros((N, N, 3)); h[have] = hot; h = h[ix[0], ix[1]]; d['glow'] = webp(half(h, 512), 70); d['lit'] = q.get('lit', 1)
    if q.get('brass'): d['mr'] = webp(half(mr, 512), 70)
    if q.get('two'): two[name] = d; out.pop(name, None)
    else: out[name] = d
    print(name, len(t), 'triangles', len(lv), 'points; bytes', {k: len(x) for k, x in d.items() if isinstance(x, str)}, flush=True)
    if opt('--look'): os.makedirs(opt('--look'), exist_ok=True); [Image.fromarray((a * 255).astype(np.uint8)).save(os.path.join(opt('--look'), name + n)) for a, n in ((col, '_col.png'), (nrm, '_nrm.png'))]
for f, n, o in ((J, 'hall_grand', out), (J2, 'hall_grand2', two)):
    if o: open(f, 'w', newline='\r\n' if CR else '\n').write('window.AFKArt = window.AFKArt || {}; window.AFKArt.%s = %s;\n' % (n, json.dumps(o, separators=(',', ':')))); print(os.path.basename(f), os.path.getsize(f), 'bytes')
