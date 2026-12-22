"""Depthcrawl AFK heroes: a head made on its own (a TRELLIS bust from a three-quarter picture of the head alone: ten times the detail a head
gets in a full figure) put on a body in place of its own head (after register.py bent the body, before register.py NOBEND=1).
1. python bust.py outdir body bust.glb json         (numpy, scipy) places it: writes <body>_bust.npz and <body>_bust.png to check
2. blender -b --factory-startup -P bust.py -- outdir body   joins it into <body>_s1.blend, <body>_V.npy, <body>_C.npz (with `part`: 1 = the bust)
json: yaw (degrees that turn the bust's face to the front: 0, or 90 when TRELLIS stood it sideways), fit [z0, z1] (the body's own head between
these heights is what the bust is fitted to), d [x, y, z] metres and s, pitch (degrees) added by hand after the fit; or `at` {s, d, pitch}: no
fit at all; clear [[y, z] ...] (the body's points over this line, within x of the middle, go), near (and so do the body's points this
close to the bust or inside it, over nearz: the old neck and beard; default 0.008), cut [[y, z] ...] (the bust kept over this line), neck [[z, r] ...] (and
within this distance of the neck's axis `ax` [y0, z0, y1, z1] by height: no bust shoulders), taper [[z, factor] ...] (the neck drawn in), taperb (its back only), drop [z, factor] (its foot drawn down inside the clothes), back [[z, y] ...] (nor behind y at that height: a neck inside its collar), keepcol (body points of a colour like this are never cleared: cloth), dark (cloth darker than this is not cleared for being near), skin [[r, g, b, tolerance], z, least brightness, |x|] (the bare throat over z goes; only within |x|: a red surcoat beside the collar went with it)."""
import sys, os, json
import numpy as np
BL = '--' in sys.argv
if not BL:
    import struct
    from scipy.spatial import cKDTree
    from scipy.optimize import minimize
    outd, body, glb = sys.argv[1:4]; P = json.loads(sys.argv[4]) if len(sys.argv) > 4 else {}
    p = lambda s: os.path.join(outd, body + s)
    b = open(glb, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); D = b[28 + n:]; pr = J['meshes'][0]['primitives'][0]
    def acc(i):
        a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; t = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}[a['componentType']]; c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        x = np.frombuffer(D, t, a['count'] * c, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c); return x / np.iinfo(t).max if a.get('normalized') else x
    B = acc(pr['attributes']['POSITION']).astype(float); BC = acc(pr['attributes']['COLOR_0'])[:, :3].astype(np.float32); F = acc(pr['indices']).reshape(-1, 3).astype(np.int64)
    a = np.radians(P.get('yaw', 0)); B = np.stack([np.cos(a) * B[:, 0] - np.sin(a) * B[:, 2], B[:, 1], np.sin(a) * B[:, 0] + np.cos(a) * B[:, 2]], 1); B = np.stack([B[:, 0], -B[:, 2], B[:, 1]], 1)   # (Blender's frame: up +Z, the face to -Y)
    B -= (B.min(0) + B.max(0)) / 2
    V = np.load(p('_V.npy')).astype(float); C = np.load(p('_C.npz')); VC = C['C'][:len(V)]; E = C['E']
    def place(q, X): s, x, y, z, pt = q; t = np.radians(pt * 10); X = X * s; return np.stack([X[:, 0] + x, np.cos(t) * X[:, 1] - np.sin(t) * X[:, 2] + y, np.sin(t) * X[:, 1] + np.cos(t) * X[:, 2] + z], 1)
    if 'at' in P: A = P['at']; q = np.array([A['s'], *A['d'], A.get('pitch', 0) / 10])
    else:
        z0, z1 = P['fit']; hd = V[(V[:, 2] > z0) & (V[:, 2] < z1) & (np.abs(V[:, 0]) < 0.2 * V[:, 2].max())]; rng = np.random.default_rng(1); hd = hd[rng.choice(len(hd), min(4000, len(hd)), False)]; Bs = B[rng.choice(len(B), 20000, False)]
        s0 = (V[:, 2].max() - z0) / (B[:, 2].max() - B[:, 2].min()) * P.get('s0', 1.35); q = np.array([s0, 0, np.median(hd[:, 1]), V[:, 2].max() - s0 * B[:, 2].max(), 0.0])
        def cost(q):   # (the body's head to the bust, the worst fifth left out; and the bust's upper part to the body's head)
            X = place(q, Bs); d1 = np.sort(cKDTree(X).query(hd)[0])[: int(len(hd) * 0.85)]; u = X[X[:, 2] > z0 + 0.02]; d2 = np.sort(cKDTree(hd).query(u[::4])[0])[: int(len(u[::4]) * 0.85)] if len(u) > 50 else np.array([1.0]); return np.sqrt((d1 ** 2).mean()) + np.sqrt((d2 ** 2).mean())
        best = None
        for f in (0.85, 1.0, 1.15):
            for dy in (-0.03, 0.03):
                r = minimize(cost, [q[0] * f, 0, q[2] + dy, V[:, 2].max() - q[0] * f * B[:, 2].max(), 0], method='Nelder-Mead', options={'maxiter': 500, 'initial_simplex': None, 'xatol': 1e-4, 'fatol': 1e-6}); best = r if best is None or r.fun < best.fun else best
        q = best.x; print('fit rms sum %.4f' % best.fun)
    q = np.array(q, float); q[0] *= P.get('s', 1); q[1:4] += P.get('d', [0, 0, 0]); q[4] += P.get('pitch', 0) / 10
    X = place(q, B); print('placed: s %.4f d %s pitch %.2f' % (q[0], np.round(q[1:4], 4).tolist(), q[4] * 10), 'box', X.min(0).round(3), X.max(0).round(3))
    if 'taper' in P:   # ([[z, factor] ...]: the neck drawn in about its axis `ax`, to go inside a collar)
        y0, z0_, y1, z1_ = P['ax']; ay = np.interp(X[:, 2], [z0_, z1_], [y0, y1]); k_ = np.interp(X[:, 2], [a_[0] for a_ in P['taper']], [a_[1] for a_ in P['taper']]); X[:, 0] *= k_; X[:, 1] = ay + (X[:, 1] - ay) * k_
    if 'taperx' in P: X[:, 0] *= np.interp(X[:, 2], [a_[0] for a_ in P['taperx']], [a_[1] for a_ in P['taperx']])   # (its width only: a neck that fills an open collar)
    if 'taperb' in P:   # (the same for the back of the neck only, front to back)
        y0, z0_, y1, z1_ = P['ax']; ay = np.interp(X[:, 2], [z0_, z1_], [y0, y1]); k_ = np.interp(X[:, 2], [a_[0] for a_ in P['taperb']], [a_[1] for a_ in P['taperb']]); X[:, 1] = np.where(X[:, 1] > ay, ay + (X[:, 1] - ay) * k_, X[:, 1])
    if 'drop' in P:   # ([z, factor, in]: what is under z drawn down by the factor, into the clothes: no gap to look through between neck and collar; `in`: its front goes back by this share of the way down)
        zd = np.maximum(P['drop'][0] - X[:, 2], 0) * P['drop'][1]; X[:, 2] = np.where(zd > 0, P['drop'][0] - zd, X[:, 2])
        if len(P['drop']) > 2: X[:, 1] += zd * P['drop'][2] * np.clip((0.03 - X[:, 1]) / 0.06, 0, 1)
    line = lambda pts, y: np.interp(y, [a_[0] for a_ in pts], [a_[1] for a_ in pts])
    keep = np.ones(len(X), bool)
    if 'cut' in P: keep &= X[:, 2] > line(P['cut'], X[:, 1])
    if 'neck' in P: y0, z0_, y1, z1_ = P['ax']; ay = np.interp(X[:, 2], [z0_, z1_], [y0, y1]); keep &= np.hypot(X[:, 0], X[:, 1] - ay) < np.interp(X[:, 2], [a_[0] for a_ in P['neck']], [a_[1] for a_ in P['neck']])
    if 'back' in P: keep &= X[:, 1] < np.interp(X[:, 2], [a_[0] for a_ in P['back']], [a_[1] for a_ in P['back']])
    N = np.zeros_like(X); f = np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]])
    for k in range(3): np.add.at(N, F[:, k], f)
    N /= np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]; F = F[keep[F].all(1)]; used = np.unique(F); re = np.full(len(X), -1); re[used] = np.arange(len(used)); F = re[F]; X, BC, N = X[used], BC[used], N[used]
    kill = np.zeros(len(V), bool); xl = P.get('x', 0.12)
    if 'clear' in P: kill |= (V[:, 2] > line(P['clear'], V[:, 1])) & (np.abs(V[:, 0]) < xl)
    up = np.where((V[:, 2] > P.get('nearz', 0)) & (np.abs(V[:, 0]) < xl))[0]; tr = cKDTree(X[::2]); d, i = tr.query(V[up]); ins = ((V[up] - X[::2][i]) * N[::2][i]).sum(1) < 0; nr = P.get('near', 0.008)
    kill[up] |= ((d < nr) | (ins & (d < 0.05))) & (VC[up].max(1) > P.get('dark', 0))
    if P.get('keepcol'):   # (cloth keeps out of it: [r, g, b, tolerance] ... linear, whatever is nearer than the tolerance)
        for r_, g_, b_, t_ in P['keepcol']: kill &= ~((np.abs(VC / np.maximum(VC.sum(1, keepdims=True), 1e-3) - np.array([r_, g_, b_]) / (r_ + g_ + b_)).max(1) < t_) & (V[:, 2] < P.get('keepz', 9)))
    if P.get('skin'):   # ([[r, g, b, tolerance], z]: the body's own bare throat over z goes: the bust brings its own)
        (r_, g_, b_, t_), zs_ = P['skin'][:2]; mx_ = P['skin'][2] if len(P['skin']) > 2 else 0.15; kill |= (np.abs(VC / np.maximum(VC.sum(1, keepdims=True), 1e-3) - np.array([r_, g_, b_]) / (r_ + g_ + b_)).max(1) < t_) & (VC.max(1) > mx_) & (V[:, 2] > zs_) & (np.abs(V[:, 0]) < (P['skin'][3] if len(P['skin']) > 3 else xl))
        # (what is left of it lies just under the bust's: two skins in one place showed a ragged edge)
        sk_ = np.where(~kill & (np.abs(VC / np.maximum(VC.sum(1, keepdims=True), 1e-3) - np.array([r_, g_, b_]) / (r_ + g_ + b_)).max(1) < t_) & (V[:, 2] > zs_ - 0.05) & (np.abs(V[:, 0]) < xl))[0]
        if len(sk_): d_, i_ = tr.query(V[sk_]); h_ = ((V[sk_] - X[::2][i_]) * N[::2][i_]).sum(1); V[sk_] -= N[::2][i_] * (np.clip(h_ + 0.005, 0, 0.012) * np.clip((0.016 - d_) / 0.008, 0, 1))[:, None]
    # what is left of the old head in loose pieces goes too
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    e = E[~kill[E].any(1)]; nc, lb = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V), len(V))), False); sz = np.bincount(lb, minlength=nc); small = (sz[lb] < 0.02 * sz.max()) & (V[:, 2] > P.get('nearz', 0)); kill |= small
    print('body points cleared', int(kill.sum()), 'bust points', len(X)); np.savez(p('_bust.npz'), V=X.astype(np.float32), C=BC, F=F, kill=kill, body=V.astype(np.float32))
    from PIL import Image
    A_ = np.r_[V[~kill], X]; K_ = np.r_[np.clip(VC[~kill] * 1.0, 0, 1), BC]; tag = np.r_[np.zeros((~kill).sum()), np.ones(len(X))]; H = V[:, 2].max(); zc = P.get('viewz', H * 0.84); S = 640 / (H * 0.4); out = []
    for flat in (0, 1):
        for h, dep in ((A_[:, 0], A_[:, 1]), (A_[:, 1], A_[:, 0]), (A_[:, 1], np.abs(A_[:, 0])), (-A_[:, 0], -A_[:, 1])):
            im = np.full((640, 640, 3), 90, np.uint8); u = (h * S + 320).astype(int); v = (320 - (A_[:, 2] - zc) * S).astype(int); ok = (u > 0) & (u < 638) & (v > 0) & (v < 638) & ((dep < 0.004) if h is A_[:, 1] and False else True); o = np.argsort(-dep[ok]); c = np.clip(K_, 0, 1) ** 0.45 * 255; c = c if not flat else np.where(tag[:, None] > 0, [255, 170, 60], [90, 170, 255]) * (0.35 + 0.65 * np.clip((dep - dep.min()) / np.ptp(dep), 0, 1))[:, None]
            for du in (0, 1):
                for dv in (0, 1): im[v[ok][o] + dv, u[ok][o] + du] = c[ok][o]
            out.append(im)
    Image.fromarray(np.concatenate([np.concatenate(out[:4], 1), np.concatenate(out[4:], 1)], 0)).save(p('_bust.png'))
else:
    import bpy, bmesh
    outd, body = sys.argv[sys.argv.index('--') + 1:][:2]; p = lambda s: os.path.join(outd, body + s); log = open(p('_bust.log'), 'w'); sys.stdout = log; sys.stderr = log
    bpy.ops.wm.open_mainfile(filepath=p('_s1.blend')); hi = bpy.data.objects['hi']; me = hi.data; Z = np.load(p('_bust.npz')); V = Z['body']; me.vertices.foreach_set('co', V.ravel()); ca = me.color_attributes[0]; nm, dom, typ = ca.name, ca.domain, ca.data_type
    bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.where(Z['kill'])[0]], context='VERTS')
    # (the torn edge the cut leaves, evened out along itself)
    ed = [e for e in bm.edges if len(e.link_faces) == 1]; nb = {}
    for e in ed:
        for x_, y_ in ((e.verts[0], e.verts[1]), (e.verts[1], e.verts[0])): nb.setdefault(x_, []).append(y_)
    for _ in range(12):
        new = {v: v.co * 0.5 + sum((w.co for w in l_), v.co * 0) / len(l_) * 0.5 for v, l_ in nb.items() if len(l_) == 2}
        for v, c_ in new.items(): v.co = c_
    bm.to_mesh(me); bm.free()
    m2 = bpy.data.meshes.new('bust'); m2.from_pydata(Z['V'].tolist(), [], Z['F'].tolist()); m2.update(); c2 = m2.color_attributes.new(nm, typ, dom); C = np.c_[Z['C'], np.ones(len(Z['C']))].astype(np.float32)
    if dom == 'CORNER': vi = np.empty(len(m2.loops), np.int32); m2.loops.foreach_get('vertex_index', vi); C = C[vi]
    c2.data.foreach_set('color', C.ravel()); m2.attributes.new('part', 'FLOAT', 'POINT').data.foreach_set('value', np.ones(len(m2.vertices), np.float32)); me.attributes.new('part', 'FLOAT', 'POINT')
    m2.polygons.foreach_set('use_smooth', np.ones(len(m2.polygons), bool)); ob = bpy.data.objects.new('bust', m2); bpy.context.scene.collection.objects.link(ob); bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); hi.select_set(True); bpy.context.view_layer.objects.active = hi; bpy.ops.object.join(); me = hi.data
    n = len(me.vertices); V = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); E = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', E); pt = np.empty(n, np.float32); me.attributes['part'].data.foreach_get('value', pt)
    ca = me.color_attributes[nm]; cl = np.empty(len(ca.data) * 4, np.float32); ca.data.foreach_get('color', cl); cl = cl.reshape(-1, 4)[:, :3]
    if ca.domain == 'CORNER': vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); c = np.zeros((n, 3)); np.add.at(c, vi, cl); cl = c / np.maximum(np.bincount(vi, minlength=n), 1)[:, None]
    np.save(p('_V.npy'), V); np.savez(p('_C.npz'), V=V, C=cl.astype(np.float32), E=E.reshape(-1, 2), part=pt); bpy.ops.wm.save_as_mainfile(filepath=p('_s1.blend')); print('points', n, 'bust', int((pt > 0.5).sum())); print('done'); log.close()
