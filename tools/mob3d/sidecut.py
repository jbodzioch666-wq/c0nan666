"""Blender (RS-978): cut a stray limb or loop off a straight long body - Pixal3D gave the forest wyrm (a legless serpent on the user's
sheet) a leg or a looped strand on the side the picture doesn't show, on every seed.

  blender-launcher.exe -b --factory-startup -P tools/mob3d/sidecut.py -- <in.glb> <out.glb> [f 1.7] [ends 0.08] [upK 0.5] [passes 3] [top.txt|- topK 1.15] [nearK 0]   (top.txt: python tools/mob3d/sidecut.py --profile img/x_t.png top.txt)

The body's long axis by PCA. Slabs of 1% of the length: each slab's centre the median of its points, its radius the median distance from
that centre. A point further from its slab's centre than f x the slab's radius goes, unless it points mostly up (its offset's up share
over upK: the back's spikes and fronds stay) or lies within `ends` of the length of either end (horns, jaw, tail spines). Then only the
largest connected piece is kept and the holes are filled. Writes out.glb (vertex colours kept, no normals or UVs) and <out>.txt."""
import sys
import numpy as np
if '--profile' in sys.argv:   # (plain python: the TOP picture's half-width per column, over the figure's length, head left)
    from PIL import Image
    i = sys.argv.index('--profile'); A = np.asarray(Image.open(sys.argv[i + 1]).convert('RGB')).min(2) < 235; cols = np.nonzero(A.any(0))[0]; x0, x1 = cols.min(), cols.max()
    hw = np.array([(lambda ys: (ys.max() - ys.min()) / 2 if len(ys) else 0)(np.nonzero(A[:, x])[0]) for x in range(x0, x1 + 1)]) / (x1 - x0)
    np.savetxt(sys.argv[i + 2], hw, fmt='%.5f'); print(sys.argv[i + 2], len(hw)); sys.exit(0)
import bpy, bmesh
import numpy as np
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]; src, dst = a[0], a[1]; f = float(a[2]) if len(a) > 2 else 1.7; ends = float(a[3]) if len(a) > 3 else .08; upK = float(a[4]) if len(a) > 4 else .5
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
ob = [o for o in bpy.data.objects if o.type == 'MESH'][0]; bpy.context.view_layer.objects.active = ob; ob.select_set(True)
me = ob.data; M = ob.matrix_world; P = np.array([(M @ v.co)[:] for v in me.vertices])
c = P.mean(0); X = P - c; w, V = np.linalg.eigh(X.T @ X); ax = V[:, -1]; t = X @ ax; t0, t1 = t.min(), t.max(); L = t1 - t0
up = np.array([0, 0, 1.0]); up = up - (up @ ax) * ax; up /= np.linalg.norm(up)   # (glTF's y up is Blender's z)
nb = 100; k = np.minimum(((t - t0) / L * nb).astype(int), nb - 1); drop = np.zeros(len(P), bool)
its = int(a[5]) if len(a) > 5 else 3
for it in range(its):   # (each pass measures the slabs on what the last kept: the loop's own points pulled a slab's centre and radius toward it)
  for s in range(nb):
    m = np.nonzero(k == s)[0]
    if len(m) < 8: continue
    mk = m[~drop[m]]
    if len(mk) < 8: mk = m
    q0 = X[mk] - np.outer(t[mk], ax); cc = np.median(q0, 0); med = np.median(np.linalg.norm(q0 - cc, axis=1))
    q = X[m] - np.outer(t[m], ax); d = q - cc; r = np.linalg.norm(d, axis=1)
    upS = (d @ up) / np.maximum(r, 1e-9)
    far = (r > f * med) & (upS < upK)
    tt = (t[m] - t0) / L; far &= (tt > ends) & (tt < 1 - ends)
    drop[m[far]] = True
topI = a[6] if len(a) > 6 and a[6] != '-' else None; topK = float(a[7]) if len(a) > 7 else 1.15
if topI:   # (RS-978 top: the width by the user's own TOP view in place of the slab rule - every point further across than the top view's half-width at its place along the body (x topK, + 1% of the length) goes; the picture drawn head left, the mesh's head the thicker end)
    hw = np.loadtxt(topI)   # (the profile from `python sidecut.py --profile top.png out.txt`, outside Blender: its Python has no PIL)
    sz = lambda lo, hi: np.median(np.linalg.norm((X - np.outer(t, ax))[(t >= lo) & (t <= hi)], axis=1))
    head_hi = sz(t1 - .1 * L, t1) > sz(t0, t0 + .1 * L); u = (t1 - t) / L if head_hi else (t - t0) / L   # (u 0 at the head, as the picture's left)
    lim = hw[np.clip((u * (len(hw) - 1)).astype(int), 0, len(hw) - 1)] * L * topK + .01 * L
    side = np.cross(ax, up); lat = X @ side
    for s in range(nb):
        m = np.nonzero(k == s)[0]
        if len(m) < 8: continue
        cl = np.median(lat[m]); drop[m] = np.abs(lat[m] - cl) > lim[m]
nearK = float(a[8]) if len(a) > 8 else 0
if nearK:   # (RS-978 near: the side the picture saw is clean - its half-width per slab (95th percentile, a 5-slab running median) - and on the far side nothing reaches further than nearK x that: the far side is Pixal3D's guess, where the stray limbs grow)
    side = np.cross(ax, up); lat = X @ side; cl = np.zeros(nb); hwN = np.zeros(nb); hwF = np.zeros(nb)
    for s in range(nb):
        m = np.nonzero(k == s)[0]
        if len(m) < 8: continue
        cl[s] = np.median(lat[m]); d = lat[m] - cl[s]
        hwN[s] = np.percentile(d[d > 0], 95) if (d > 0).sum() > 4 else 0; hwF[s] = np.percentile(-d[d < 0], 95) if (d < 0).sum() > 4 else 0
    near = 1 if np.median(hwN) <= np.median(hwF) else -1   # (the far side the one that spreads further)
    H = hwN if near == 1 else hwF; H = np.array([np.median(H[max(0, i - 2):i + 3]) for i in range(nb)])
    Z = X @ up; rv = np.zeros(nb); ne = np.zeros(nb)   # (a slab the stray limb crosses is a third limb: its median drifts across. So the body's radius from its height (10th-90th percentile, the back's spikes thin), its middle the clean side's edge (98th percentile of lat x near) less that radius)
    for s in range(nb):
        m = np.nonzero(k == s)[0]
        if len(m) < 8: continue
        rv[s] = (np.percentile(Z[m], 90) - np.percentile(Z[m], 10)) / 2; ne[s] = np.percentile(lat[m] * near, 98)
    rv = np.array([np.median(rv[max(0, i - 2):i + 3]) for i in range(nb)]); mid = (ne - rv) * near
    e0 = int(ends * nb); lim = nearK * rv; lim[:e0] = 1e9; lim[nb - e0:] = 1e9   # (the ends - horns, jaw, tail spines - uncut)
    drop |= ((lat - mid[k]) * near < -lim[k])
    open(dst.rsplit('.', 1)[0] + '.near.txt', 'w').write('near side %d; half-widths near %s\n far %s\n' % (near, np.round(hwN, 3).tolist(), np.round(hwF, 3).tolist()))
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); n0 = len(bm.verts)
bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.nonzero(drop)[0]], context='VERTS')
bm.verts.ensure_lookup_table(); seen = set(); best = []
for v in bm.verts:   # (the largest connected piece)
    if v.index in seen: continue
    comp = []; st = [v]; seen.add(v.index)
    while st:
        u = st.pop(); comp.append(u)
        for e_ in u.link_edges:
            o = e_.other_vert(u)
            if o.index not in seen: seen.add(o.index); st.append(o)
    if len(comp) > len(best): best = comp
keep = set(x.index for x in best); lost = [v for v in bm.verts if v.index not in keep]; nl = len(lost)
bmesh.ops.delete(bm, geom=lost, context='VERTS')
bnd = [e_ for e_ in bm.edges if e_.is_boundary]
if bnd: bmesh.ops.holes_fill(bm, edges=bnd, sides=0)
n1 = len(bm.verts); bm.to_mesh(me); bm.free(); me.update()
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=True, export_normals=False, export_texcoords=False)
open(dst.rsplit('.', 1)[0] + '.txt', 'w').write('cut %d points off the side, %d in loose pieces; %d of %d kept\nDONE\n' % (int(drop.sum()), nl, n1, n0))
