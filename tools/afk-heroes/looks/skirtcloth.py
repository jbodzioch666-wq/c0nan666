"""Depthcrawl AFK heroes: which points of a packed body file are the cloth of a coat or robe hanging round the legs (2026-12-23, the Hexbinder's four).
python skirtcloth.py in.js out.js ['{"leg": [0.115, 0.095, 0.08], "low": 0.2}']
Written into the file as `skirt` (a byte a point): body3d.js lets that cloth fall on the legs and the ground when the figure lies dead. The same points lose what weight Blender's heat gave them on
the thighs, shins and hands (patches behind the calves flew along with a leg and drew the coat out into a sharp fan): the hips carry them, as the rest of the skirt.
thick: how thick the coat is with its lining; leg: how far the legs' own cloth reaches from the line hip - knee - ankle (m, at each); hue, mask, legs: see below; low: nothing below it; out: boxes [x0, y0, z0, x1, y1, z1] that are never cloth, in: boxes that always are."""
import sys, json, base64, numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
f, out = sys.argv[1:3]; O = {"leg": [.115, .095, .08], "low": .2, "in": [], "out": []}; O.update(json.loads(sys.argv[3]) if len(sys.argv) > 3 else {})
s = open(f, newline='').read(); i0 = s.index("'] = ") + 5; e = s.rindex(';'); d = json.loads(s[i0:e]); H = d['hosts']; J = {k: np.array(v) for k, v in d['joints'].items()}
g = lambda k, t, w: np.frombuffer(base64.b64decode(d[k]), t).reshape(-1, w).copy(); p, si, sw = g('p', np.uint16, 3), g('si', np.uint8, 4), g('sw', np.uint8, 4); I = g('i', np.uint32 if d.get('i32') else np.uint16, 3).astype(int)
b = np.array(d['box']); P = p / 65535 * (b[3:] - b[:3]) + b[:3]; n = len(P); W = np.zeros((n, len(H))); [np.add.at(W, (np.arange(n), si[:, k]), sw[:, k] / 255.) for k in range(4)]
at = np.unique(p, axis=0, return_inverse=True)[1].ravel(); m = at.max() + 1; T = at[I]; Q = np.zeros((m, 3)); Q[at] = P; ed = np.r_[T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]
far = np.full(m, 9.)   # (metres past the leg's own cloth)
for c in 'RL':
    for a, z, ra, rz in ((J['hip' + c], J['knee' + c], O['leg'][0], O['leg'][1]), (J['knee' + c], J['ankle' + c], O['leg'][1], O['leg'][2])):
        v = z - a; t = np.clip((Q - a) @ v / (v @ v), 0, 1); far = np.minimum(far, np.linalg.norm(Q - a - np.outer(t, v), axis=1) - (ra + (rz - ra) * t))
y1 = J['hips'][1]; w = np.zeros((m, len(H))); np.add.at(w, at, W); w /= np.bincount(at)[:, None]; hip = w[:, H.index('hips')]; hand = w[:, [i for i, h in enumerate(H) if h[:4] == 'hand' or h[:2] in ('el', 'sh')]].sum(1); band = (Q[:, 1] < y1) & (Q[:, 1] > O['low'])
# (the outermost thing at its height and side, from the line between the hips: the coat; what lies further in than `thick` is the legs' own)
x0 = (Q - [0, 0, J['hips'][2]]) / [O.get('wide', 1.25), 1, 1]; rad = np.hypot(x0[:, 0], x0[:, 2]); ia = ((np.arctan2(x0[:, 0], x0[:, 2]) / (2 * np.pi) % 1) * 36).astype(int) % 36; iy = np.clip((Q[:, 1] / .04).astype(int), 0, 39); R = np.zeros((36, 40)); q = band & (hand < .5); np.maximum.at(R, (ia[q], iy[q]), rad[q])
R = np.maximum(R, np.minimum(np.roll(R, 1, 0), np.roll(R, -1, 0))); c = band & (hand < .5) & (far > -O.get('deep', .05)) & (rad > R[ia, iy] - O.get('thick', .035))
if O.get('hue'):   # (the coat's lining, stuck to the trousers in places: known by its colour) [x0, y0, z0, x1, y1, z1] where, how much more red and blue than green
    import io; from PIL import Image; q = O['hue']; uv = g('uv', np.uint16, 2) / 65535.; im = np.asarray(Image.open(io.BytesIO(base64.b64decode(d['tex']['col'].split(',')[1]))).convert('RGB')).astype(float)
    px = im[np.clip((uv[:, 1] * im.shape[0]).astype(int), 0, im.shape[0] - 1), np.clip((uv[:, 0] * im.shape[1]).astype(int), 0, im.shape[1] - 1)]; k1 = np.minimum(px[:, 0], px[:, 2]) > px[:, 1] * q[6] + 2; z = np.zeros(m); np.add.at(z, at, k1); z /= np.bincount(at)
    c |= band & (z > .5) & ((Q >= q[:3]) & (Q <= q[3:6])).all(1)
if O.get('mask'):   # (or by the finish mask: the coat's stuff is red in it, trousers and boots black) below this height
    import io; from PIL import Image; uv = g('uv', np.uint16, 2) / 65535.; im = np.asarray(Image.open(io.BytesIO(base64.b64decode(d['tex']['mask'].split(',')[1]))).convert('RGB'))[:, :, 0]
    z = np.zeros(m); np.add.at(z, at, im[np.clip((uv[:, 1] * im.shape[0]).astype(int), 0, im.shape[0] - 1), np.clip((uv[:, 0] * im.shape[1]).astype(int), 0, im.shape[1] - 1)] > 100); c |= band & (z / np.bincount(at) > .5) & (Q[:, 1] < O['mask'])
for q in O['in']: c |= band & ((Q >= q[:3]) & (Q <= q[3:])).all(1)
for q in O['out']: c &= ~((Q >= q[:3]) & (Q <= q[3:])).all(1)
# (single points and small islands on either side go with what is round them)
for _ in range(O.get('smooth', 6)):
    k = np.zeros(m); q = np.zeros(m); np.add.at(k, ed[:, 0], c[ed[:, 1]]); np.add.at(k, ed[:, 1], c[ed[:, 0]]); np.add.at(q, ed.ravel(), 1); r = k / np.maximum(q, 1); c = np.where(r > .7, True, np.where(r < .3, False, c)) & band
for v in (True, False):
    x = ed[(c[ed] == v).all(1)]; lb = connected_components(coo_matrix((np.ones(len(x)), (x[:, 0], x[:, 1])), shape=(m, m)), False)[1]; z = np.bincount(lb)[lb]; c[(c == v) & (z < O.get('small', 60)) & band] = not v
k = c[at]; mv = np.array([h not in ('hips', 'torsoIn') for h in H]); W1 = W.copy(); off = W1[:, mv].sum(1) * k; W1[np.ix_(k, mv)] = 0; W1[:, H.index('hips')] += off
print(f.split('/')[-1], 'cloth points', int(k.sum()), 'given back to the hips', int((off > .3).sum()))
# (a leg's own points the heat gave partly to the hips: drawn out into strips when the leg lies bent)
q = ~k & (P[:, 1] < O.get('own', .6)) & (hand[at] < .3) & (W1[:, H.index('hips')] > 0); v = np.where(q)[0]; h1 = W1[v, H.index('hips')].copy(); sd = np.where(P[v, 0] > 0, '1', '-1')
near = np.array([H.index(('hip' if y > J['kneeL'][1] else 'knee') + c1) for y, c1 in zip(P[v, 1], sd)], int); W1[v, H.index('hips')] = 0; W1[v, near] += h1; off[v] = 1; mvd = k | q; print('  leg points taken from the hips', int((h1 > .1).sum()))
o = np.argsort(-W1, 1)[:, :4]; w = np.take_along_axis(W1, o, 1); w /= w.sum(1, keepdims=True); w8 = np.floor(w * 255).astype(int); w8[np.arange(n), 0] += 255 - w8.sum(1); same = ~mvd | (off < .004); o[same] = si[same]; w8[same] = sw[same]
# legs: closed trouser legs from hip to boot inside the coat, drawn only when he lies dead (`fall`, triangles of their own), inside what legs the model has
ex = {}
def medpt():   # (a point of the trousers with their middle colour)
    import io; from PIL import Image; uv = g('uv', np.uint16, 2) / 65535.; im = np.asarray(Image.open(io.BytesIO(base64.b64decode(d['tex']['col'].split(',')[1]))).convert('RGB').reduce(4)).astype(float)
    v = np.where(~k & (P[:, 1] > .42) & (P[:, 1] < .68) & (hand[at] < .3) & (W1[:, H.index('hips')] < .3) & (P[:, 2] > 0))[0]; px = im[np.clip((uv[v, 1] * im.shape[0]).astype(int), 0, im.shape[0] - 1), np.clip((uv[v, 0] * im.shape[1]).astype(int), 0, im.shape[1] - 1)]
    print('  trousers', np.median(px, 0)); return int(v[np.argmin(((px - np.median(px, 0)) ** 2).sum(1))])
if O.get('legs'):
    Z = O['legs']; R0 = Z['r']; ns, nr = 14, 12; sv = int(np.argmin(((P - Z['at']) ** 2).sum(1))) if 'at' in Z else medpt(); uv = g('uv', np.uint16, 2); LP = P[~k & (hand[at] < .3)]; V = []; N = []; F = []; HS = []; WS = []; hi = H.index
    for c1 in ('-1', '1'):
        S1 = 'R' if c1 == '-1' else 'L'; a, b1, e1 = J['hip' + S1], J['knee' + S1], J['ankle' + S1]; e1 = b1 + (e1 - b1) * Z.get('to', .75); base = n + len(V)
        for r in range(nr):
            t = r / (nr - 1) * 2; o1 = a + (b1 - a) * t if t < 1 else b1 + (e1 - b1) * (t - 1); rr = np.interp(t, [0, 1, 2], R0)
            for q in range(ns):
                an = q / ns * 2 * np.pi; nv = np.array([np.sin(an), 0, np.cos(an)]); D = LP - o1; u1 = D @ nv; c2 = (abs(D[:, 1]) < .035) & (u1 > .02) & (abs(D @ [nv[2], 0, -nv[0]]) < .35 * u1) & (u1 < .16); wob = min(1, (np.percentile(u1[c2], 15) - .008) / rr) if c2.sum() > 2 else 1; V.append(o1 + nv * rr * wob); N.append(nv)
                kn = np.clip((t - .75) / .5, 0, 1); hp = np.clip(1 - t / .35, 0, 1) * .5; HS.append([hi('hips'), hi('hip' + c1), hi('knee' + c1), 0]); w1 = np.array([hp, (1 - hp) * (1 - kn), (1 - hp) * kn]); w1 = np.round(w1 * 255); w1[np.argmax(w1)] += 255 - w1.sum(); WS.append([*w1, 0])
                if r: q2 = (q + 1) % ns; i, j, u, v = base + (r - 1) * ns + q, base + (r - 1) * ns + q2, base + r * ns + q, base + r * ns + q2; F += [[i, u, j], [j, u, v]]
        for r, sg in ((0, 1), (nr - 1, -1)):   # (its ends closed)
            i = n + len(V); V.append(a if r == 0 else e1); N.append([0, sg, 0]); HS.append(HS[base - n + r * ns]); WS.append(WS[base - n + r * ns]); F += [[i, base + r * ns + q, base + r * ns + (q + 1) % ns][::sg] for q in range(ns)]
    V = np.array(V); N = np.array(N, float); m1 = len(V); jit = np.stack([np.zeros(m1), np.zeros(m1)], 1).astype(int)
    p = np.r_[p, np.clip(np.round((V - b[:3]) / (b[3:] - b[:3]) * 65535), 0, 65535).astype(np.uint16)]; o = np.r_[o, np.array(HS)]; w8 = np.r_[w8, np.array(WS, int)]; k = np.r_[k, np.zeros(m1, bool)]; ex['fall'] = np.array(F).astype(np.uint16)
    ex['uv'] = np.r_[uv, np.repeat(uv[sv:sv + 1], m1, 0)]; ex['n'] = np.r_[g('n', np.int8, 3), np.round(N * 127).astype(np.int8)]; tv = np.zeros((m1, 4), np.int8); tv[:, 1] = -127; tv[:, 3] = 127; ex['t'] = np.r_[g('t', np.int8, 4), tv]
    for q in ('free', 'hair'):
        if q in d: ex[q] = np.r_[np.frombuffer(base64.b64decode(d[q]), np.uint8), np.zeros(m1, np.uint8)]
bb = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode(); d['si'], d['sw'], d['skirt'] = bb(o.astype(np.uint8)), bb(w8.astype(np.uint8)), bb(k.astype(np.uint8)); d['p'], d['i'] = bb(p.astype(np.uint16)), bb(I.astype(np.uint32 if d.get('i32') else np.uint16)); d.update({q: bb(v) for q, v in ex.items()}); open(out, 'w', newline='').write(s[:i0] + json.dumps(d, separators=(',', ':')) + s[e:])
