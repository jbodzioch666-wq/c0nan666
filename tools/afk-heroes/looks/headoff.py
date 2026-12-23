"""Depthcrawl AFK heroes: a body's own head taken off (the class's finished head goes on in its place: keephead.py).
1. python headoff.py outdir name json      2. blender -b --factory-startup -P headoff.py -- outdir name      (after register.py; numpy, scipy)
json: line [[y, z] ...] (Blender's frame, the front is -y: what is over this line within |x| < `x` goes), skin [r, g, b, tolerance, z] (linear; what has that hue over z goes too, within `x`), neck [y, z0, z1, factor] (the stump that is left between
z0 and z1 drawn in about the axis x 0, y), keep (points of the body `line` never takes: |x| over this), cut [[x, y, z, nx, ny, nz, r], ...] (what lies beyond that plane within r of its point goes: a hand at the cuff)."""
import sys, os, json
import numpy as np
BL = '--' in sys.argv
outd, name = (sys.argv[sys.argv.index('--') + 1:] if BL else sys.argv[1:])[:2]; p = lambda s: os.path.join(outd, name + s)
if not BL:
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; from PIL import Image
    O = json.loads(sys.argv[3]); V = np.load(p('_V.npy')).astype(float); z = np.load(p('_C.npz')); C, E = z['C'][:len(V)], z['E']; xl = O.get('x', .12); kill = (V[:, 2] > np.interp(V[:, 1], *np.array(O['line']).T)) & (np.abs(V[:, 0]) < xl)
    if 'skin' in O: r, g, b, t, zs = O['skin']; kill |= (np.abs(C / np.maximum(C.sum(1, keepdims=True), 1e-3) - np.array([r, g, b]) / (r + g + b)).max(1) < t) & (V[:, 2] > zs) & (np.abs(V[:, 0]) < xl)
    for q in O.get('cut', []): d = V - q[:3]; kill |= (d @ np.array(q[3:6]) > 0) & (np.linalg.norm(d, axis=1) < q[6])
    if 'neck' in O: y, z0, z1, f = O['neck']; m = (V[:, 2] > z0) & (np.hypot(V[:, 0], V[:, 1] - y) < O.get('r', .1)); k = 1 - (1 - f) * np.clip((V[m, 2] - z0) / (z1 - z0), 0, 1); V[m, 0] *= k; V[m, 1] = y + (V[m, 1] - y) * k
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
