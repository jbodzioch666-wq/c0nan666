"""Depthcrawl AFK heroes: a body's own head taken off (the class's finished head goes on in its place: keephead.py).
1. python headoff.py outdir name json      2. blender -b --factory-startup -P headoff.py -- outdir name      (after register.py; numpy, scipy)
json: line [[y, z] ...] (Blender's frame, the front is -y: what is over this line within |x| < `x` goes), skin [r, g, b, tolerance, z] (linear; what has that hue over z goes too, within `x`), neck [y, z0, z1, factor] (the stump that is left between
z0 and z1 drawn in about the axis x 0, y), fit [head.npz, z0, z1, gap, ring z0, ring z1, front degrees] (the body's own neck stays and goes up inside a head that has none: between z0 and z1 its sides and back are brought to `gap` inside the head's own
ring (its points between the ring heights), the front - under the chin - left as it is), flood r (of all that only what hangs together with the crown, and is not redder than this share: a high collar, a scarf stay), lean [[z, m] ...] (first of all the figure moved back so much by height, for a man drawn with his head forward), flat [[x0, z0, x1, z1, h, size, side] ...] (what stands out from the front, side -1, or the back, 1, in that window and is narrower than `size` (laces, knives, buckles) laid down to at most h over the surface under it),
slim [[x, y, z, x, y, z, r, r] ...] (round that line nothing further out than r, from the first end's to the second's: a fin at a wrist), keep (points of the body `line` never takes: |x| over this)."""
import sys, os, json
import numpy as np
BL = '--' in sys.argv
outd, name = (sys.argv[sys.argv.index('--') + 1:] if BL else sys.argv[1:])[:2]; p = lambda s: os.path.join(outd, name + s)
if not BL:
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; from PIL import Image
    O = json.loads(sys.argv[3]); V = np.load(p('_V.npy')).astype(float); z = np.load(p('_C.npz')); C, E = z['C'][:len(V)], z['E']; xl = O.get('x', .12); lean = np.array(O.get('lean', [[0, 0]])); V[:, 1] += np.interp(V[:, 2], lean[:, 0], lean[:, 1]); ch = C / np.maximum(C.sum(1, keepdims=True), 1e-3); skin = (ch[:, 0] > .45) & (ch[:, 1] > .16); kill = (V[:, 2] > np.interp(V[:, 1], *np.array(O['line']).T)) & (np.abs(V[:, 0]) < xl)
    if 'flood' in O:   # (only what hangs together with the crown over the line: a collar beside the nape stays)
        ok = kill & (ch[:, 0] < O['flood']); q = ok[E].all(1); lb = connected_components(coo_matrix((np.ones(q.sum()), (E[q, 0], E[q, 1])), shape=(len(V),) * 2), False)[1]; kill = ok & (lb == np.bincount(lb[ok & (V[:, 2] > 1.6)]).argmax())
    if 'skin' in O: r, g, b, t, zs = O['skin']; kill |= (np.abs(C / np.maximum(C.sum(1, keepdims=True), 1e-3) - np.array([r, g, b]) / (r + g + b)).max(1) < t) & (V[:, 2] > zs) & (np.abs(V[:, 0]) < xl)
    if 'neck' in O: y, z0, z1, f = O['neck']; m = (V[:, 2] > z0) & (np.hypot(V[:, 0], V[:, 1] - y) < O.get('r', .1)); k = 1 - (1 - f) * np.clip((V[m, 2] - z0) / (z1 - z0), 0, 1); V[m, 0] *= k; V[m, 1] = y + (V[m, 1] - y) * k
    if 'fit' in O:
        hf, z0, z1, gap, r0, r1, fr = O['fit']; H = np.load(hf)['pos']; H = np.stack([H[:, 0], -H[:, 2], H[:, 1]], 1); a_ = lambda X: np.arctan2(X[:, 0], X[:, 1]); q = H[(H[:, 2] > r0) & (H[:, 2] < r1)]; q = q[np.abs(a_(q)) < np.pi - np.radians(fr)]   # (angle 0: the nape)
        g = np.linspace(-np.pi, np.pi, 73); d = np.abs((a_(q)[None] - g[:, None] + np.pi) % (2 * np.pi) - np.pi); w = np.exp(-(d / .12) ** 2) + 1e-9; ring = (w * np.hypot(q[:, 0], q[:, 1])).sum(1) / w.sum(1); m = (V[:, 2] > z0) & (np.hypot(V[:, 0], V[:, 1]) < O.get('r', .1)) & ~kill & (skin | ('flood' not in O)); X = V[m]; an = a_(X); rr = np.hypot(X[:, 0], X[:, 1])
        top = (X[:, 2] > z1 - .012) & (X[:, 2] < z1 + .012); d = np.abs((an[top][None] - g[:, None] + np.pi) % (2 * np.pi) - np.pi); w = np.exp(-(d / .12) ** 2) + 1e-9; mine = (w * rr[top]).sum(1) / w.sum(1); k = np.interp(an, g, (ring - gap) / mine); s = lambda t: t * t * (3 - 2 * t); u = s(np.clip((X[:, 2] - z0) / (z1 - z0), 0, 1)) * s(np.clip((np.pi - np.abs(an) - np.radians(fr)) / .35, 0, 1)); k = 1 + (k - 1) * u
        V[m, 0] *= k; V[m, 1] *= k; print('neck brought to the head: share of its own radius', np.percentile(k, [5, 50, 95]).round(2))
    from scipy import ndimage
    for x0, z0, x1, z1, h, size, sd in O.get('flat', []):
        c = .006; m = (V[:, 0] > x0 - size) & (V[:, 0] < x1 + size) & (V[:, 2] > z0 - size) & (V[:, 2] < z1 + size); i = ((V[:, 0] - x0 + size) / c).astype(int); k = ((V[:, 2] - z0 + size) / c).astype(int); d = V[:, 1] * sd
        G = np.full((int((z1 - z0 + 2 * size) / c) + 2, int((x1 - x0 + 2 * size) / c) + 2), -9.0); np.maximum.at(G, (k[m], i[m]), d[m]); bad = G < -5; G = G[tuple(ndimage.distance_transform_edt(bad, return_distances=False, return_indices=True))]; s = int(size / c) | 1
        B_ = ndimage.gaussian_filter(ndimage.grey_opening(ndimage.median_filter(G, 3), (s, s)), s / 5); X_ = np.minimum(np.minimum(V[:, 0] - x0, x1 - V[:, 0]), np.minimum(V[:, 2] - z0, z1 - V[:, 2])); w = np.clip(X_ / .012, 0, 1); q = m & (w > 0); b_ = ndimage.map_coordinates(B_, [(V[q, 2] - z0 + size) / c - .5, (V[q, 0] - x0 + size) / c - .5], order=1, mode='nearest'); o = d[q] - b_; p_ = np.where(o > 0, h * (1 - np.exp(-np.maximum(o, 0) / h)), o); V[q, 1] += (p_ - o) * w[q] * sd; print('laid flat', int((o > h).sum()), 'most', round(float(o.max()), 3))
    for a0, a1, a2, b0, b1, b2, r0, r1 in O.get('slim', []):
        a, b_ = np.array([a0, a1, a2]), np.array([b0, b1, b2]); u = b_ - a; t = ((V - a) @ u) / (u @ u); q = (t > 0) & (t < 1) & (np.linalg.norm(V - a - u * t[:, None], axis=1) < .12); c_ = a + u * t[q, None]; o = V[q] - c_; l = np.linalg.norm(o, axis=1); r_ = r0 + (r1 - r0) * t[q]; V[q] = c_ + o * np.minimum(1, (r_ + (l - r_).clip(0) * .08) / l)[:, None]; print('slimmed', int((l > r_).sum()))
    e = E[~kill[E].any(1)]; nc, lb = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V),) * 2), False); sz = np.bincount(lb, minlength=nc); kill |= (sz[lb] < .004 * sz.max()) & (V[:, 2] > O.get('loose', 1.3)); np.savez(p('_off.npz'), kill=kill, V=V.astype(np.float32)); print('head points off', int(kill.sum()), 'left', int((~kill).sum()))
    out = []; A, K = V[~kill], np.clip(C[~kill], 0, 1) ** .45; S = 1000
    for h, d in ((A[:, 0], A[:, 1]), (A[:, 1], A[:, 0]), (-A[:, 0], -A[:, 1])):
        im = np.full((600, 600, 3), 90, np.uint8); u, v = (h * S + 300).astype(int), (300 - (A[:, 2] - 1.4) * S).astype(int); ok = (u > 0) & (u < 598) & (v > 0) & (v < 598); o = np.argsort(-d[ok])
        for a in (0, 1): im[v[ok][o] + a, u[ok][o]] = K[ok][o] * 255; im[v[ok][o] + a, u[ok][o] + 1] = K[ok][o] * 255
        out.append(im)
    Image.fromarray(np.concatenate(out, 1)).save(p('_off.png'))
else:
    import bpy, bmesh
    log = open(p('_off.log'), 'w'); sys.stdout = log; sys.stderr = log; bpy.ops.wm.open_mainfile(filepath=p('_s1.blend')); me = bpy.data.objects['hi'].data; Z = np.load(p('_off.npz')); me.vertices.foreach_set('co', Z['V'].ravel()); c = np.load(p('_C.npz'))['C'][:len(Z['V'])][~Z['kill']]
    bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.where(Z['kill'])[0]], context='VERTS'); bm.to_mesh(me); bm.free(); me.update(); n = len(me.vertices); V = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); E = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', E)
    np.save(p('_V.npy'), V); np.savez(p('_C.npz'), V=V, C=c.astype(np.float32), E=E.reshape(-1, 2)); bpy.ops.wm.save_as_mainfile(filepath=p('_s1.blend')); print('points', n, len(c)); print('done'); log.close()
