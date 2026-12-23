"""Depthcrawl AFK heroes: another body's hands (the same person's: same height, same A-pose) put on a body whose own came out with a finger short. After body.sh `model`, before `head`.
1. python handswap.py outdir name json      2. blender -b --factory-startup -P handswap.py -- outdir name
json: from (the other body), skin [[L, a, b, tolerance] ...] this body's own skin in the model's colours, fskin the other's, z (what is under it may be hand, 0.86), wrist (its own is left over this height, so none looks up an empty sleeve), top (the other's hand is taken up to here), `lw` what lightness counts in the other's (0.4), `grey` (its colourless points under this chroma are given its skin's colour: mail on the back of a hand), `turn` 0..1 the hand turned to this body's own wrist-to-palm line, d [out, front, up] (m, moved by hand after wrist and palm were laid on each other).
3. python handswap.py outdir name json joints   (after `low`)
Works on the files `head` starts from (<name>_s1.blend.prebust, _V.npy.prebust, _C.npz.prebust; the ones before kept as *.prehand). <name>_hs.png to look at."""
import sys, os, json, shutil
import numpy as np
BL = '--' in sys.argv; outd, name = (sys.argv[sys.argv.index('--') + 1:] if BL else sys.argv[1:])[:2]; p = lambda s, n=name: os.path.join(outd, n + s); FS = ('_s1.blend', '_V.npy', '_C.npz')
if not BL and len(sys.argv) > 4:   # (3.) after `low`: the wrist and palm landmarks go with the new hands (hands3d.js starts at the wrist), the wrist `wrist2` m further along
    O = json.loads(sys.argv[3]); R = json.load(open(p('_rig.json'))); j1 = json.load(open(p('_rig.json', O['from'])))['joints']; d = O.get('d', [0, 0, 0])
    for s, k in (('L', 1), ('R', -1)): w, h = [np.array(j1[q + s]) + [k * d[0], d[2], d[1]] for q in ('wr', 'hand')]; a = (h - w) / np.linalg.norm(h - w); R['joints']['wr' + s] = (w + a * O.get('wrist2', .02)).round(4).tolist(); R['joints']['hand' + s] = h.round(4).tolist()
    json.dump(R, open(p('_rig.json'), 'w')); print(name, 'wrists', R['joints']['wrL'], R['joints']['wrR']); sys.exit()
if not BL:
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; from scipy.spatial import cKDTree; from PIL import Image
    O = json.loads(sys.argv[3]); src = O['from']; zt = O.get('z', .86)
    for s in FS:
        if not os.path.exists(p(s + '.prehand')): shutil.copy(p(s + '.prebust'), p(s + '.prehand'))
    def lab(c): X = np.clip(c, 0, 1) @ np.array([[.4124, .2126, .0193], [.3576, .7152, .1192], [.1805, .0722, .9505]]) / [.9505, 1, 1.089]; f = np.where(X > .008856, np.cbrt(X), 7.787 * X + 16 / 116); return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)
    def hands(n, suf, skin, joints, w_=.4):
        V = np.load(p('_V.npy' + suf, n)).astype(float); z = np.load(open(p('_C.npz' + suf, n), 'rb')); C, E = z['C'][:len(V)], z['E']; q = lab(C); m = np.zeros(len(V), bool)
        for l, a, b, t in skin: m |= np.linalg.norm((q - [l, a, b]) * [w_, 1, 1], axis=1) < t
        for _ in range(4): cnt = np.zeros(len(V)); np.add.at(cnt, E[:, 0], m[E[:, 1]]); np.add.at(cnt, E[:, 1], m[E[:, 0]]); dg = np.bincount(E.ravel(), minlength=len(V)); m = (cnt + m) / (dg + 1) > .5
        out = []
        for s in (-1, 1):
            h = np.array(joints['handR' if s < 0 else 'handL']); r = m & (s * V[:, 0] > .3) & (V[:, 2] < zt); e = E[r[E].all(1)]; nc, lb = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V),) * 2), False); sz = np.bincount(lb, weights=r, minlength=nc); k = lb == sz.argmax(); e = E[~k[E].any(1)]; nc, lb = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V),) * 2), False); fz = np.bincount(lb, minlength=nc); k = k | ((fz[lb] < O.get('fill', 1500)) & (np.linalg.norm(V - V[k].mean(0), axis=1) < .2)); out.append(k);   # (shaded undersides the colour missed: whatever has no way to the sleeve but over the hand)
            print(n, 'RL'[s > 0], 'hand points', int(k.sum()), 'box', V[k].min(0).round(3), V[k].max(0).round(3))
        return V, C, E, out
    J = lambda n: json.load(open(p('_joints.json', n)))['joints']; j0, j1 = J(name), J(src); V, C, E, old = hands(name, '.prehand', O['skin'], j0); W, D, F, new = hands(src, '.prebust', O['fskin'], j1, O.get('lw', .4)); kill = (old[0] | old[1]) & (V[:, 2] < O.get('wrist', 9)); add = []; pos = W.copy()
    for i, s in enumerate('RL'):
        k = new[i] & (W[:, 2] < O.get('top', .86)); a, b = np.array(j1['wr' + s]), np.array(j0['wr' + s]); u, v = np.array(j1['hand' + s]) - a, np.array(j0['hand' + s]) - b; u /= np.linalg.norm(u); v = u * np.linalg.norm(v) * (1 - O.get('turn', 0)) + v * O.get('turn', 0); v /= np.linalg.norm(v); x = np.cross(u, v); c = u @ v; K = np.array([[0, -x[2], x[1]], [x[2], 0, -x[0]], [-x[1], x[0], 0]]); M = np.eye(3) + K + K @ K / (1 + c)
        d = np.array(O.get('d', [0, 0, 0]), float) * [-1 if s == 'R' else 1, -1, 1]; pos[k] = (W[k] - a) @ M.T + b + d; add.append(k)
    take = add[0] | add[1]
    if O.get('grey'):   # (what is colourless on the other's hand - its mail - in its skin's colour)
        q = lab(D); g_ = take & (np.hypot(q[:, 1], q[:, 2]) < O['grey']); s_ = np.median(D[take & (q[:, 1] > 8)], 0); D[g_] = s_ * np.clip(D[g_].mean(1) / np.median(D[g_].mean(1)), .5, 1.6)[:, None]; print('grey dyed', int(g_.sum()))
    np.savez(p('_hs.npz'), kill=kill, take=take, pos=pos.astype(np.float32), src=src, D=D[take]); print('off', int(kill.sum()), 'on', int(take.sum())); rows = []
    A, KA = np.concatenate([V[~kill], pos[take]]), np.clip(np.concatenate([C[~kill], D[take] * [1, 1, 1]]), 0, 1) ** .45; ty = np.r_[np.zeros((~kill).sum()), np.ones(take.sum())]
    for P_, K_ in ((V, np.clip(C, 0, 1) ** .45), (A, KA)):
        r_ = []
        for s in 'RL':
            h = np.array(j0['hand' + s])
            for t in (0, 90, 180, 270):
                t = np.radians(t); r, d = np.array([np.cos(t), np.sin(t), 0]), np.array([np.sin(t), -np.cos(t), 0]); q = P_ - h; near = np.linalg.norm(q * [1, 1, .8], axis=1) < .17; q, k_ = q[near], K_[near]; o = np.argsort(q @ d); im = np.full((330, 330, 3), 60, np.uint8)
                for dx in (0, 1):
                    for dy in (0, 1): im[np.clip(150 - q[o, 2] * 950 + dy, 0, 329).astype(int), np.clip(165 + q[o] @ r * 950 + dx, 0, 329).astype(int)] = k_[o] * 255
                r_.append(im)
        rows.append(np.concatenate(r_, 1))
    Image.fromarray(np.concatenate(rows)).save(p('_hs.png'))
else:
    import bpy, bmesh
    log = open(p('_hs.log'), 'w'); sys.stdout = log; sys.stderr = log; Z = np.load(p('_hs.npz')); src = str(Z['src'])
    bpy.ops.wm.open_mainfile(filepath=p('_s1.blend.prehand')); hi = bpy.data.objects['hi']; me = hi.data; me.vertices.foreach_set('co', np.load(p('_V.npy.prehand')).astype(np.float32).ravel()); C = np.load(open(p('_C.npz.prehand'), 'rb'))['C'][~Z['kill']]
    with bpy.data.libraries.load(p('_s1.blend.prebust', src)) as (a, b): b.objects = ['hi']
    ot = b.objects[0]; bpy.context.scene.collection.objects.link(ot); ot.data.vertices.foreach_set('co', Z['pos'].ravel()); D = Z['D']
    for ob, gone in ((hi, Z['kill']), (ot, ~Z['take'])): bm = bmesh.new(); bm.from_mesh(ob.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.where(gone)[0]], context='VERTS'); bm.to_mesh(ob.data); bm.free()
    print('colours', [[(c.name, c.domain, c.data_type) for c in o.data.color_attributes] for o in (hi, ot)]); bpy.ops.object.select_all(action='DESELECT'); ot.select_set(True); hi.select_set(True); bpy.context.view_layer.objects.active = hi; bpy.ops.object.join(); me = hi.data; me.update(); n = len(me.vertices)
    V = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); E = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', E); C = np.concatenate([C, D]); assert len(C) == n, (len(C), n)
    np.save(open(p('_V.npy.prebust'), 'wb'), V); np.savez(open(p('_C.npz.prebust'), 'wb'), V=V, C=C.astype(np.float32), E=E.reshape(-1, 2)); bpy.ops.wm.save_as_mainfile(filepath=p('_s1.tmp.blend')); shutil.move(p('_s1.tmp.blend'), p('_s1.blend.prebust')); print('points', n); print('done'); log.close()
