"""The emblems of the achievements' medals: python 4_medals.py <workdir> [--sheet out.png] [--only a,b] -> afk/art/hall/medals.js
Each raw model (the emblem alone: image-to-3D left the disc of the picture away) is seen from straight before it as a map of heights and pressed flat as a die would; disc and rim are the game's own (showcase3d.js).
window.AFKArt.hall_medals = {ids: [category ...], n: cells a side, nx, ny: webp sheets (the slope across and down), h: webp sheet (the height, small cells), hollow: webp sheet (dark in the hollows), deep}."""
import sys, os, json, base64, io
import numpy as np, trimesh
from scipy.ndimage import gaussian_filter, median_filter
from PIL import Image
A = sys.argv; W = A[1]; opt = lambda n, d=None: A[A.index(n) + 1] if n in A else d
HERE = os.path.dirname(os.path.abspath(__file__)); PK = json.load(open(os.path.join(HERE, 'picks.json')))['medals']; N = 512; S = 128
if opt('--only'): PK = {k: v for k, v in PK.items() if k in opt('--only').split(',')}
H = {}
def soft(D, M, r): return gaussian_filter(D * M, r) / (gaussian_filter(M.astype(float), r) + 1e-6)


for k, q in PK.items():
    q = dict(file=q) if isinstance(q, str) else q; f = os.path.join(W, 'm', q['file'] + '_trellis.glb')
    if not os.path.exists(f): print(k, 'has no raw model'); continue
    m = trimesh.load(f).to_geometry(); P, _ = trimesh.sample.sample_surface(m, 5000000, seed=2)
    for ax, n in ((0, 'pitch'), (1, 'turn'), (2, 'roll')):
        if q.get(n): r = np.radians(q[n]); a, b = [(1, 2), (2, 0), (0, 1)][ax]; u, v = P[:, a] * np.cos(r) - P[:, b] * np.sin(r), P[:, a] * np.sin(r) + P[:, b] * np.cos(r); P = P.copy(); P[:, a], P[:, b] = u, v
    b, B = P.min(0), P.max(0); c = (b + B) / 2; R0 = np.hypot(P[:, 0] - c[0], P[:, 1] - c[1]).max(); k0 = q.get('size', .8) / R0   # (the emblem inside a circle, clear of the rim)
    for x0, y0, x1, y1 in q.get('cut', []):   # (a scrap of the picture's disc: boxes in pixels of the map as it comes without `cut`)
        px, py = ((P[:, 0] - c[0]) * k0 * .5 + .5) * N, ((c[1] - P[:, 1]) * k0 * .5 + .5) * N; P = P[~((px >= x0) & (px < x1) & (py >= y0) & (py < y1))]
    if q.get('cut'): b, B = P.min(0), P.max(0); c = (b + B) / 2; k0 = q.get('size', .8) / np.hypot(P[:, 0] - c[0], P[:, 1] - c[1]).max()
    px = ((P[:, 0] - c[0]) * k0 * .5 + .5) * N; py = ((c[1] - P[:, 1]) * k0 * .5 + .5) * N; D = np.full((N, N), -9.); np.maximum.at(D, (py.astype(int).clip(0, N - 1), px.astype(int).clip(0, N - 1)), P[:, 2] * k0)
    M = D > -8; D = np.where(M, D, 0); lo, hi = np.percentile(D[M], [3, 99.8]); D = ((D - lo) / (hi - lo)).clip(-.3, 1); D = np.where(M, median_filter(D, 3), D)
    # (struck, not cut out: what lies deep and what stands high brought nearer to one another, the small forms kept)
    L = soft(D, M, 34); F = soft(D, M, 9); E = .3 * L + .7 * (F - L) + 1.25 * (D - F); e0, e1 = np.percentile(E[M], [2, 99.7]); E = ((E - e0) / (e1 - e0)).clip(0, 1.05); H[k] = gaussian_filter(np.where(M, .34 + .66 * E, 0), 1.3); print(k, 'deep', round(float((hi - lo)), 3), flush=True)
ids = [k for k in PK if k in H]; n = int(np.ceil(np.sqrt(len(ids)))); hs = lambda s: np.zeros((n * s, n * s)); NX, NY, HO, HH = hs(N), hs(N), hs(N // 2), hs(S); DEEP = .15   # (the relief's height, in half widths of the map)
for i, k in enumerate(ids):
    D = H[k]; a, b = i // n, i % n; gy, gx = np.gradient(D * DEEP * N / 2); l = 1 / np.sqrt(gx ** 2 + gy ** 2 + 1); NX[a * N:a * N + N, b * N:b * N + N] = -gx * l; NY[a * N:a * N + N, b * N:b * N + N] = gy * l
    hol = np.clip((gaussian_filter(D, 9) - D) * 1.6 + (gaussian_filter(D, 3) - D) * 3, 0, 1); lit = np.clip(1 - hol * 1.5, 0, 1) * (.8 + .2 * np.clip(D, 0, 1)); s = N // 2; HO[a * s:a * s + s, b * s:b * s + s] = lit.reshape(s, 2, s, 2).mean((1, 3))
    s = S; w = N // S; HH[a * s:a * s + s, b * s:b * s + s] = np.clip(gaussian_filter(D, 2), 0, 1).reshape(s, w, s, w).mean((1, 3))
def webp(a, q): f = io.BytesIO(); Image.fromarray((a.clip(0, 1) * 255).round().astype(np.uint8)).convert('RGB').save(f, 'webp', quality=q, method=6); s = base64.b64encode(f.getvalue()).decode(); print(a.shape, len(s)); return 'data:image/webp;base64,' + s
o = dict(ids=ids, n=n, deep=DEEP, nx=webp(NX * .5 + .5, 86), ny=webp(NY * .5 + .5, 86), h=webp(HH, 92), hollow=webp(HO, 70))
if opt('--sheet'): L = np.array([-.45, .55, .7]); Image.fromarray((np.clip(NX * L[0] + NY * L[1] + np.sqrt(np.clip(1 - NX ** 2 - NY ** 2, 0, 1)) * L[2], 0, 1) * 255).astype(np.uint8)).save(opt('--sheet'))
J = os.path.join(HERE, '..', '..', 'afk', 'art', 'hall', 'medals.js'); open(J, 'w', newline='\n').write('window.AFKArt = window.AFKArt || {}; window.AFKArt.hall_medals = %s;\n' % json.dumps(o, separators=(',', ':'))); print(len(ids), 'emblems,', os.path.getsize(J), 'bytes')
