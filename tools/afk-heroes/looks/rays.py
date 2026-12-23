"""Clean cast ornaments of flat facets set on a finished piece: python rays.py outdir name json   (after finish.py, before packgear.py; finish.py again before running it twice)
FLUX and TRELLIS give rays and star points as needles, stumps and torn edges, though the picture shows plain cut facets: press the lump flat in gear.py's `move`, then set the clean one here.
json { move: [x', y', z'] expressions of x y z: the piece's points redrawn first (a neck guard made shorter), glow: how strongly its ridges burn with the last tier (0..1, needs _glow.png), gold: [r, g, b], and one or both of
 crown: { base: [y at z 0, y a metre of z] the band's top line, band: [x half, z half, z middle] the ellipse the rays stand on, dome: [[y, radius] ...] what they lean on (its x half), gap: metres off it, lean: straight points, 1 the tip on the dome, 0 upright (without it they follow the dome),
   rays: [[azimuth degrees (both sides), height, width] ...], thick: metres the ridge stands out, sink: metres they start under the line }
 back: { r, z, like: [x, y] a quiet place of its back whose texture it takes, span: of the atlas }  a plain disc behind a shield: holes and an emblem's print hidden
 stars: [{ at: [x, y], surf: [[distance from the piece's middle, z] ...] what it lies on, long, short: its points' reach (upright and level ones, slanting ones), valley, thick, edge: how far its rim stands off }] }
The metal lies in a free place of the atlas: mask G, polished, fine scratches."""
import sys, os, json
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
o, n, P = sys.argv[1], sys.argv[2], json.loads(sys.argv[3]); p = lambda s: os.path.join(o, n + s); R = json.load(open(p('_lo.json')))
S = Image.open(p('_mask.png')).width; im = Image.new('L', (S, S)); d_ = ImageDraw.Draw(im); U = np.array(R['uv']) * [S, -S] + [0, S]
for t in np.array(R['idx']).reshape(-1, 3): d_.polygon([tuple(q) for q in U[t]], fill=255)
e = nd.distance_transform_cdt(~np.pad(np.asarray(im) > 0, 1, constant_values=True), 'chessboard')[1:-1, 1:-1]; cy, cx = np.unravel_index(np.argmax(e), e.shape); h = int(min(e[cy, cx] - 3, 90)); print('free square', 2 * h, 'at', cx, cy)
if h < 8 and (P.get('crown') or P.get('stars')): sys.exit('no free place in the atlas')
if P.get('move'): A = np.array(R['pos']); v_ = {'np': np, 'x': A[:, 0], 'y': A[:, 1], 'z': A[:, 2]}; R['pos'] = np.stack([np.broadcast_to(eval(q, dict(v_)), len(A)) for q in P['move']], 1).tolist()
N0 = len(R['pos']); rg = np.random.default_rng(2); k = 2 * h; f = nd.gaussian_filter(rg.random((k, k)), (0.6, 5)); f = (f - f.mean()) / f.std(); cl = nd.gaussian_filter(rg.random((k, k)), k / 9); cl = (cl - cl.mean()) / cl.std(); L = 1 + 0.035 * f + 0.06 * cl
for s, v in (('_col', np.array(P.get('gold', [186, 138, 62]))[None, None] * L[..., None]), ('_nrm', np.stack([128 + 3 * f, 128 + 0 * f, 255 + 0 * f], 2)), ('_mr', np.stack([0 * f, 98 - 8 * cl, 255 + 0 * f], 2)), ('_mask', np.stack([0 * f, 255 + 0 * f, 0 * f], 2)), ('_glow', 255 * P.get('glow', 0) * np.exp(-(np.arange(k)[:, None] / k if P.get('stars') else abs(np.arange(k)[None] / k - 0.5)) / 0.13) + 0 * f)):
    if os.path.exists(p(s + '.png')) and (P.get('crown') or P.get('stars')): A = np.array(Image.open(p(s + '.png'))); z = A.shape[0] / S; a, b = (int((q - h) * z) for q in (cy, cx)); m = int(k * z); v = np.asarray(Image.fromarray(np.clip(v, 0, 255).astype(np.uint8)).resize((m, m))); A[a:a + m, b:b + m] = v; Image.fromarray(A).save(p(s + '.png'))
h -= 3
def add(tri):   # flat facets; each corner (point, (u, v) in the gold square)
    for a, b, c in tri:
        m = np.cross(b[0] - a[0], c[0] - a[0]); l = np.linalg.norm(m)
        if l < 1e-12: continue
        for v, w in (a, b, c): R['idx'].append(len(R['pos'])); R['pos'].append(v.tolist()); R['nrm'].append((m / l).tolist()); R['uv'].append([(cx + (w[0] * 2 - 1) * h) / S, 1 - (cy + (w[1] * 2 - 1) * h) / S])
C = P.get('crown')
if C:
    Y0, YZ = C['base']; bx, bz, zm = C['band']; D = np.array(C['dome']); K = 7; tk = C.get('thick', 0.006); gap = C.get('gap', 0.003); sink = C.get('sink', 0.006)
    for az, H, w in C['rays']:
        for sd in ((1,) if az in (0, 180) else (1, -1)):
            a = np.radians(az * sd); yb = Y0 + YZ * (np.cos(a) * bz + zm); rows = []
            for i in range(K + 1):
                u = i / K; y = yb - sink + (H + sink) * u; r = bx - (bx - np.interp(yb + H, D[:, 0], D[:, 1]) - gap) * u * C.get('lean', 1) if 'lean' in C else bx - (bx - np.interp(y, D[:, 0], D[:, 1]) - gap) * min(1, u * 1.6); hw = w / 2 * (1 - u) ** 0.92; q = lambda da, dr: np.array([np.sin(a + da) * (r + dr), y, np.cos(a + da) * (r + dr) * bz / bx + zm]); da = hw / r; t = tk * (1 - 0.75 * u)
                rows.append([(q(-da, 0), (0, 1 - u)), (q(0, t), (0.5, 1 - u)), (q(da, 0), (1, 1 - u)), (q(0, -0.6 * t), (0.5, 1 - u))])
            for i in range(K):
                for j in range(4): A, B, G, E = rows[i][j], rows[i][(j + 1) % 4], rows[i + 1][(j + 1) % 4], rows[i + 1][j]; add([(A, B, G), (A, G, E)])
for q in P.get('stars', []):
    at = np.array(q['at'], float); sf = np.array(q['surf']); N = 8; tk = q.get('thick', 0.014); ed = q.get('edge', 0.004); zz = lambda v: np.interp(np.hypot(*v), sf[:, 0], sf[:, 1]) + ed
    for i in range(8):
        T = q['long'] if i % 2 == 0 else q['short']; a = np.radians(90 - 45 * i); tip = np.array([np.cos(a), np.sin(a)]) * T
        for sd in (1, -1):
            b = a - sd * np.radians(22.5); val = np.array([np.cos(b), np.sin(b)]) * q['valley']
            def pt(u, v):   # u towards the tip, v towards the valley
                x = at + tip * u + val * v; return (np.array([x[0], x[1], zz(x) + tk * (1 - u - v) + 0.12 * tk * u]), (min(0.98, 0.02 + u), min(0.98, 0.02 + v)))
            for iu in range(N):
                for iv in range(N - iu):
                    A, B, G = pt(iu / N, iv / N), pt((iu + 1) / N, iv / N), pt(iu / N, (iv + 1) / N); t = [(A, G, B)] if sd > 0 else [(A, B, G)]
                    if iu + iv < N - 1: E = pt((iu + 1) / N, (iv + 1) / N); t.append((B, G, E) if sd > 0 else (B, E, G))
                    add(t)
            for iu in range(N):   # its rim, down into the surface
                A, B = pt(iu / N, 1 - iu / N), pt((iu + 1) / N, 1 - (iu + 1) / N); dn = np.array([0, 0, -ed - 0.005]); A2, B2 = (A[0] + dn, A[1]), (B[0] + dn, B[1]); add([(A, A2, B), (B, A2, B2)] if sd > 0 else [(A, B, A2), (B, B2, A2)])
if P.get('back'):   # a shield's plain backing: a disc facing backwards, its texture a small quiet place of the piece's own back
    q = P['back']; X = np.array(R['pos'][:N0]); m = np.where((np.array(R['nrm'][:N0])[:, 2] < -0.5) & (np.hypot(X[:, 0], X[:, 1]) < q['r']))[0]; c = m[np.argmin(np.hypot(*(X[m][:, :2] - q['like']).T))]; u0 = R['uv'][c]; i0 = len(R['pos']); K = 48; g = q.get('span', 0.02)
    for a in [None] + list(range(K)):
        v = np.zeros(2) if a is None else np.array([np.cos(a / K * 2 * np.pi), np.sin(a / K * 2 * np.pi)]); R['pos'].append([v[0] * q['r'], v[1] * q['r'], q['z']]); R['nrm'].append([0, 0, -1]); R['uv'].append([u0[0] + v[0] * g, u0[1] + v[1] * g])
    for a in range(K): R['idx'] += [i0, i0 + 1 + (a + 1) % K, i0 + 1 + a]; R['idx'] += [i0, i0 + 1 + a, i0 + 1 + (a + 1) % K]
json.dump(R, open(p('_lo.json'), 'w')); print(n, 'triangles now', len(R['idx']) // 3)
