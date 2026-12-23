"""Depthcrawl AFK heroes: a body's own head taken off (the class's finished head goes on in its place: keephead.py).
1. python headoff.py outdir name json      2. blender -b --factory-startup -P headoff.py -- outdir name      (after register.py; numpy, scipy)
json: line [[y, z] ...] (Blender's frame, the front is -y: what is over this line within |x| < `x` goes), skin [r, g, b, tolerance, z, (least brightness: dark red leather has skin's hue, and a collar came out full of holes)] (linear; what has that hue over z goes too, within `skinx`, else `x`), neck [y, z0, z1, factor] (the stump that is left between
z0 and z1 drawn in about the axis x 0, y; neckskin [r, g, b, tolerance]: only what has that hue), keep (points of the body `line` never takes: |x| over this),
wide {head: npz, y: the neck's axis, gap, fade, z: [from, to]} (the collar drawn out by direction and height until the finished head's own neck stands inside it: a lizard's throat reaches forward where the picture's did not),
trim [[y, z], [y, z]] (the collar cut off clean and straight at the plane through these two points, front and back, within `x`), lip [in, down] (m: the cut edge turned in and down, so a thin collar has a thick rim),
fit [head.npz, z0, z1, gap, ring z0, ring z1, front degrees] (the body's own neck stays and goes up inside a head that has none: between z0 and z1 its sides and back are brought to `gap` inside the head's own ring,
its points between the ring heights; the front - under the chin - left as it is; about x 0, y `axis`; `like` [r, g, b shares, tolerance]: only what has the skin's colour),
cut [[x, y, z, nx, ny, nz, r, (least |x|)], ...] (what lies beyond that plane within r of its point goes: a hand at the cuff, not the skirt beside it)."""
import sys, os, json
import numpy as np
BL = '--' in sys.argv
outd, name = (sys.argv[sys.argv.index('--') + 1:] if BL else sys.argv[1:])[:2]; p = lambda s: os.path.join(outd, name + s)
if not BL:
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; from PIL import Image
    O = json.loads(sys.argv[3]); V = np.load(p('_V.npy')).astype(float); z = np.load(p('_C.npz')); C, E = z['C'][:len(V)], z['E']; xl = O.get('x', .12); kill = (V[:, 2] > np.interp(V[:, 1], *np.array(O['line']).T)) & (np.abs(V[:, 0]) < xl)
    if 'skin' in O: r, g, b, t, zs = O['skin'][:5]; kill |= (np.abs(C / np.maximum(C.sum(1, keepdims=True), 1e-3) - np.array([r, g, b]) / (r + g + b)).max(1) < t) & (V[:, 2] > zs) & (C.mean(1) > (O['skin'] + [0])[5]) & (np.abs(V[:, 0]) < xl)
    for q in O.get('cut', []): d = V - q[:3]; kill |= (d @ np.array(q[3:6]) > 0) & (np.linalg.norm(d, axis=1) < q[6]) & (np.abs(V[:, 0]) > (q + [0])[7])
    if 'neck' in O:
        y, z0, z1, f = O['neck']; m = (V[:, 2] > z0) & (np.hypot(V[:, 0], V[:, 1] - y) < O.get('r', .1))
        if 'neckskin' in O: r_, g_, b_, t_ = O['neckskin']; m &= np.abs(C / np.maximum(C.sum(1, keepdims=True), 1e-3) - np.array([r_, g_, b_]) / (r_ + g_ + b_)).max(1) < t_
        k = 1 - (1 - f) * np.clip((V[m, 2] - z0) / (z1 - z0), 0, 1); V[m, 0] *= k; V[m, 1] = y + (V[m, 1] - y) * k
    if 'fit' in O:
        hf, z0, z1, gap, r0, r1, fr = O['fit']; ay = O.get('axis', 0); V[:, 1] -= ay; H = np.load(hf)['pos']; H = np.stack([H[:, 0], -H[:, 2] - ay, H[:, 1]], 1); a_ = lambda X: np.arctan2(X[:, 0], X[:, 1]); q = H[(H[:, 2] > r0) & (H[:, 2] < r1)]; q = q[np.abs(a_(q)) < np.pi - np.radians(fr)]   # (angle 0: the nape)
        g = np.linspace(-np.pi, np.pi, 73); d = np.abs((a_(q)[None] - g[:, None] + np.pi) % (2 * np.pi) - np.pi); w = np.exp(-(d / .12) ** 2) + 1e-9; ring = (w * np.hypot(q[:, 0], q[:, 1])).sum(1) / w.sum(1); m = (V[:, 2] > z0) & (np.hypot(V[:, 0], V[:, 1]) < O.get('r', .1)) & ~kill; m &= (np.abs(C / np.maximum(C.sum(1, keepdims=True), 1e-3) - np.array(O['like'][:3])).max(1) < O['like'][3]) if 'like' in O else True; X = V[m]; an = a_(X); rr = np.hypot(X[:, 0], X[:, 1])
        top = (X[:, 2] > z1 - .012) & (X[:, 2] < z1 + .012); d = np.abs((an[top][None] - g[:, None] + np.pi) % (2 * np.pi) - np.pi); w = np.exp(-(d / .12) ** 2) + 1e-9; mine = (w * rr[top]).sum(1) / w.sum(1); k = np.interp(an, g, (ring - gap) / mine); s = lambda t: t * t * (3 - 2 * t); u = s(np.clip((X[:, 2] - z0) / (z1 - z0), 0, 1)) * s(np.clip((np.pi - np.abs(an) - np.radians(fr)) / .35, 0, 1)); k = 1 + (k - 1) * u
        V[m, 0] *= k; V[m, 1] *= k; V[:, 1] += ay; print('neck brought to the head: share of its own radius', np.percentile(k, [5, 50, 95]).round(2))
    if 'wide' in O:
        w = O['wide']; H = np.load(w['head'])['pos']; ay, gap, fade, (z0, z1) = w['y'], w.get('gap', .005), w.get('fade', .1), w['z']; NA, dz = 48, .008; NZ = int((z1 - z0) / dz) + 1
        def pol(x, y, z): return np.hypot(x, y - ay), ((np.arctan2(x, ay - y) / (2 * np.pi) + 1) % 1) * NA, (z - z0) / dz
        hr, ha, hz = pol(H[:, 0], -H[:, 2], H[:, 1]); hb = np.full((NZ, NA), np.nan); bi = np.full((NZ, NA), np.nan)
        ok = (hz >= -.5) & (hz < NZ - .5)
        for a, r, z_ in zip(ha[ok], hr[ok], hz[ok]):
            for da in (-1, 0, 1): i, q = int(round(z_)), int(a + da) % NA; hb[i, q] = np.nanmax([hb[i, q], r])
        r, a, z_ = pol(V[:, 0], V[:, 1], V[:, 2]); ok = ~kill & (z_ >= -.5) & (z_ < NZ - .5) & (r < .22)
        for a_, r_, q_ in zip(a[ok].astype(int) % NA, r[ok], np.round(z_[ok]).astype(int)): bi[q_, a_] = np.nanmin([bi[q_, a_], r_])
        from scipy import ndimage as nd
        fl = lambda A: A[tuple(nd.distance_transform_edt(np.tile(np.isnan(A), (1, 3)), return_distances=False, return_indices=True)[:, :, NA:2 * NA] % [[[A.shape[0] * 9]], [[NA]]])]
        need = np.maximum(np.where(np.isnan(hb) | np.isnan(bi), 0, hb + gap - bi), 0); need = np.maximum(nd.gaussian_filter(nd.maximum_filter(need, (3, 5), mode=('nearest', 'wrap')), (2, 2), mode=('nearest', 'wrap')), 0); inn = fl(bi)
        at = [np.clip(z_, 0, NZ - 1), a]; t = np.clip((r - nd.map_coordinates(inn, at, order=1, mode='grid-wrap')) / fade, 0, 1); m = (z_ > -4) & (r < .3); d = nd.map_coordinates(need, at, order=1, mode='grid-wrap') * (1 - t * t * (3 - 2 * t)) * np.clip((z_ + 4) / 4, 0, 1) * m
        k = 1 + d / np.maximum(r, .02); V[:, 0] *= k; V[:, 1] = ay + (V[:, 1] - ay) * k; print('collar out mm: front', (need[:, 0] * 1000).round(0).tolist(), 'side', (need[:, 12] * 1000).round(0).tolist())
    e = E[~kill[E].any(1)]; nc, lb = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V),) * 2), False); sz = np.bincount(lb, minlength=nc); kill |= (sz[lb] < .004 * sz.max()) & (V[:, 2] > O.get('loose', 1.3)); np.savez(p('_off.npz'), kill=kill, V=V.astype(np.float32), trim=np.array(O.get('trim', [])), lip=np.array(O.get('lip', [0, 0])), x=xl); print('head points off', int(kill.sum()), 'left', int((~kill).sum()))
    out = []; A, K = V[~kill], np.clip(C[~kill], 0, 1) ** .45; S = 1000
    for h, d in ((A[:, 0], A[:, 1]), (A[:, 1], A[:, 0]), (-A[:, 0], -A[:, 1])):
        im = np.full((600, 600, 3), 90, np.uint8); u, v = (h * S + 300).astype(int), (300 - (A[:, 2] - 1.4) * S).astype(int); ok = (u > 0) & (u < 598) & (v > 0) & (v < 598); o = np.argsort(-d[ok])
        for a in (0, 1): im[v[ok][o] + a, u[ok][o]] = K[ok][o] * 255; im[v[ok][o] + a, u[ok][o] + 1] = K[ok][o] * 255
        out.append(im)
    Image.fromarray(np.concatenate(out, 1)).save(p('_off.png'))
else:
    import bpy, bmesh
    log = open(p('_off.log'), 'w'); sys.stdout = log; sys.stderr = log; bpy.ops.wm.open_mainfile(filepath=p('_s1.blend')); me = bpy.data.objects['hi'].data; Z = np.load(p('_off.npz')); me.vertices.foreach_set('co', Z['V'].ravel()); c = np.load(p('_C.npz'))['C'][:len(Z['V'])][~Z['kill']]
    bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.where(Z['kill'])[0]], context='VERTS'); 
    if len(Z['trim']):
        from mathutils import Vector
        from mathutils.kdtree import KDTree
        (ya, za), (yb, zb) = Z['trim'].tolist(); no = Vector((0, -(zb - za) / (yb - ya), 1)).normalized(); at = Vector((0, ya, za)); xl = float(Z['x']); up = lambda v: (v.co - at).dot(no)
        near = lambda v: abs(v.co.x) < xl and abs(up(v)) < .06 and -.16 < v.co.y < .17
        col0 = KDTree(len(bm.verts)); bm.verts.index_update(); [col0.insert(v.co, v.index) for v in bm.verts]; col0.balance(); n0 = len(bm.verts)
        g = [f for f in bm.faces if all(near(v) for v in f.verts)]; g = list({e for f in g for e in f.edges}) + list({v for f in g for v in f.verts}) + g; bmesh.ops.bisect_plane(bm, geom=g, dist=1e-5, plane_co=at, plane_no=no)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if abs(v.co.x) < xl and -.16 < v.co.y < .17 and up(v) > 1e-4], context='VERTS')
        ed = [e for e in bm.edges if e.is_boundary and all(abs(up(v)) < 2e-4 and abs(v.co.x) < xl and -.16 < v.co.y < .17 for v in e.verts)]; inn, dn = Z['lip'].tolist(); print('rim edges', len(ed))
        for k_, d_ in ((inn, 0), (inn * .2, dn)) if inn else ():
            q = bmesh.ops.extrude_edge_only(bm, edges=ed)['geom']; ed = [e for e in q if isinstance(e, bmesh.types.BMEdge) and all(v in q for v in e.verts)]; vs = {v for e in ed for v in e.verts}
            for v in vs: r = Vector((v.co.x, v.co.y - .045, 0)); v.co -= r.normalized() * k_; v.co.z -= d_
        bmesh.ops.recalc_face_normals(bm, faces=[f for f in bm.faces if any(e in ed for e in f.edges)]) if ed else None
        bm.verts.index_update(); c = c[[col0.find(v.co)[1] for v in bm.verts]]
    bm.to_mesh(me); bm.free(); me.update(); n = len(me.vertices); V = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); E = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', E)
    np.save(p('_V.npy'), V); np.savez(p('_C.npz'), V=V, C=c.astype(np.float32), E=E.reshape(-1, 2)); bpy.ops.wm.save_as_mainfile(filepath=p('_s1.blend')); print('points', n, len(c)); print('done'); log.close()
