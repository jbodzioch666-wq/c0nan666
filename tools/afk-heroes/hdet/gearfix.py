"""Depthcrawl AFK heroes: a packed gear piece's maps repaired in place (art round 3).
python gearfix.py wand|helm|normals in.js out.js
Reads the game file itself (afk/art/heroes/<name>.js), finds each texel's 3D point, mends the colour and metal maps and writes the file again
with the same mesh. wand: the violet cord dark and dull (the crystal kept). helm: the specks (single texels the bake called steel among
soot, or soot among steel) taken out by a median over
each texel's neighbours on the surface, not in the atlas, and its broken normal map made anew. normals: only that (every
piece gear.py made from a TRELLIS model that was not remeshed first has 30-60% of its normals on their side)."""
import sys, os, json, base64, io
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab import lab, rgb, s2l, l2s
what, src, dst = sys.argv[1:4]; s = open(src).read(); i0 = s.index("'] = ") + 5; o = json.loads(s[i0:].rstrip().rstrip(';'))
g = lambda k, t: np.frombuffer(base64.b64decode(o[k]), t); b = np.array(o['box']); P = g('p', np.uint16).reshape(-1, 3) / 65535 * (b[3:] - b[:3]) + b[:3]; UV = g('uv', np.uint16).reshape(-1, 2) / 65535
I = g('i', np.uint32 if o.get('i32') else np.uint16).reshape(-1, 3); im = lambda k: Image.open(io.BytesIO(base64.b64decode(o['tex'][k].split(',')[1]))).convert('RGB')
def points(R):   # each texel's point on the surface
    pos = np.full((R, R, 3), np.nan); xy = UV * [R, -R] + [0, R]
    for q in I:
        p = xy[q]; x0, y0 = np.maximum(np.floor(p.min(0) - 1).astype(int), 0); x1, y1 = np.minimum(np.ceil(p.max(0) + 1).astype(int), R - 1); xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5); (ax, ay), (bx, by), (cx, cy) = p; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-9: continue
        l0 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d; l1 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d; l2 = 1 - l0 - l1; e = -0.75 / max(abs(d), 1) ** 0.5; m = (l0 >= e) & (l1 >= e) & (l2 >= e)
        L = np.stack([l0[m], l1[m], l2[m]], 1); pos[(ys[m] - 0.5).astype(int), (xs[m] - 0.5).astype(int)] = L @ P[q]
    return pos
def out(k, A, q): bio = io.BytesIO(); Image.fromarray((np.clip(A, 0, 1) * 255 + 0.5).astype(np.uint8)).save(bio, 'WEBP', quality=q, method=6); o['tex'][k] = 'data:image/webp;base64,' + base64.b64encode(bio.getvalue()).decode()
C = np.asarray(im('col')).astype(np.float32) / 255; R = C.shape[0]; pos = points(R); have = ~np.isnan(pos[..., 0]); Q = pos[have]
spread = lambda A, m: A[tuple(ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True))]
if what == 'normals': pass
elif what == 'wand':
    L = lab(C); ch = np.hypot(L[..., 1], L[..., 2]); v = np.clip((ch - 14) / 10, 0, 1) * (L[..., 1] > 8) * (L[..., 2] < -4); y = np.where(have, np.nan_to_num(pos[..., 1]), 0); v = v * (y < b[4] - 0.045)
    v = ndimage.gaussian_filter(v.astype(np.float32), 0.7)[..., None]; N = L.copy(); N[..., 0] = 7 + L[..., 0] * 0.33; N[..., 1:] = L[..., 1:] * 0.27; print('cord texels', int((v > 0.5).sum()), 'L', L[v[..., 0] > 0.5].mean(0).round(1), '->', N[v[..., 0] > 0.5].mean(0).round(1)); out('col', rgb(L * (1 - v) + N * v), 90)
else:
    MR = np.asarray(im('mr').resize((R, R), Image.BILINEAR)).astype(np.float32) / 255; tr = cKDTree(Q); d, i = tr.query(Q, k=48, distance_upper_bound=0.006); i = np.where(np.isfinite(d), i, np.arange(len(Q))[:, None])
    c = C[have]; m = MR[have]; lc = s2l(c); lum = lc.mean(1); ml = np.median(lum[i], 1); mm = np.median(m[i], 1); sat = (c.max(1) - c.min(1)) / np.maximum(c.max(1), 1e-3)
    # brass (coloured) keeps its own; the steel and soot share one smooth metal map, the colour drawn to its neighbourhood's
    br = np.clip((np.median(sat[i], 1) - 0.22) / 0.1, 0, 1); mc = np.median(lc[i], 1); r = np.clip(lum / np.maximum(ml, 1e-4), 0.86, 1.14)[:, None]; c2 = mc * r
    wide = cKDTree(Q[::7]).query(Q, k=60)[1]; wl = lc[::7][wide].mean(1); c2 = c2 * 0.45 + wl * 0.55 * r; lo = 0.13; g_ = np.maximum(c2.mean(1), lo)[:, None] / np.maximum(c2.mean(1), 1e-4)[:, None]; c2 = c2 * np.where(br[:, None] > 0.5, 1, g_)
    c3 = c2 * (1 - br[:, None]) + mc * r * br[:, None]; met = mm.copy(); met[:, 2] = np.where(br > 0.5, mm[:, 2], 1.0); met[:, 1] = np.where(br > 0.5, mm[:, 1], np.clip(0.52 - (c3.mean(1) - 0.13) * 0.8, 0.36, 0.55)); met[:, 0] = 1
    A = C.copy(); A[have] = l2s(c3); B = MR.copy(); B[have] = met; print('steel texels', int((br < 0.5).sum()), 'dark before', float((lum < 0.05).mean()), 'after', float((c3.mean(1) < 0.05).mean())); out('col', spread(A, have), 90); out('mr', np.asarray(Image.fromarray((spread(B, have) * 255).astype(np.uint8)).resize((512, 512), Image.BILINEAR)) / 255.0, 90)
def relief(A, keep=True):   # the relief bake had put half the texels' normals on their side (specks, black patches): those flat again, the good ones kept, with the colour's own fine relief - scratches, rivets' edges, weave - for a height
    n0 = np.asarray(im('nrm').resize((R, R), Image.BILINEAR)).astype(np.float32) / 127.5 - 1; n0 = spread(n0, have); ok = ndimage.gaussian_filter(ndimage.binary_opening(n0[..., 2] > 0.8, iterations=2).astype(np.float32), 2) * keep; n0 = np.stack([ndimage.gaussian_filter(n0[..., k] * (n0[..., 2] > 0.8), 0.8) for k in (0, 1)], -1)
    h = spread(A, have).mean(2); h = ndimage.gaussian_filter(h, 1.2) - ndimage.gaussian_filter(h, 8); gy, gx = np.gradient(h); N = np.stack([-gx * 5 + n0[..., 0] * ok, gy * 5 + n0[..., 1] * ok, np.ones_like(h)], -1); N /= np.linalg.norm(N, axis=2, keepdims=True); print('normals kept %.2f' % float((ok > 0.5)[have].mean())); out('nrm', (N + 1) / 2, 90)
relief(A if what == 'helm' else C, what != 'helm')
open(dst, 'w', newline='\n').write(s[:i0] + json.dumps(o, separators=(',', ':')) + ';\n'); print(dst, os.path.getsize(src), '->', os.path.getsize(dst))
