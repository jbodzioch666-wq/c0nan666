"""Blender (RS-978): trim a thin spike off the end of a long body's mesh and cap the hole - Pixal3D grew a peg out of the giant leech's
round mouth that the picture doesn't have, and srig.py's centre line ran out to its tip.

  blender-launcher.exe -b --factory-startup -P tools/mob3d/endtrim.py -- <in.glb> <out.glb> [end: lo|hi|both] [keep 0.45] [core 0] [coreL 0.05]

The body's long axis by PCA; along it, slabs of 1% of the length, each slab's radius the 90th percentile of its points' distance from
the axis line through the slab's middle. From the chosen end inward, the first slab whose radius reaches `keep` x the body's median
radius is the end of the body: every point beyond it goes, and the hole is filled. Writes out.glb with the vertex colours and
<out>.txt (what was cut)."""
import bpy, sys, bmesh
import numpy as np
a = sys.argv[sys.argv.index('--') + 1:]; src, dst = a[0], a[1]; end = a[2] if len(a) > 2 else 'both'; keep = float(a[3]) if len(a) > 3 else .45
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
ob = [o for o in bpy.data.objects if o.type == 'MESH'][0]
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
me = ob.data; P = np.array([(ob.matrix_world @ v.co)[:] for v in me.vertices])
c = P.mean(0); X = P - c; w, V = np.linalg.eigh(X.T @ X); ax = V[:, -1]; t = X @ ax; t0, t1 = t.min(), t.max(); L = t1 - t0
nb = 100; e = np.linspace(t0, t1, nb + 1); R = np.zeros(nb); mid = np.zeros((nb, 3))
for k in range(nb):
    m = (t >= e[k]) & (t <= e[k + 1])
    if m.sum() < 4: continue
    mid[k] = P[m].mean(0); d = P[m] - mid[k]; d -= np.outer(d @ ax, ax); R[k] = np.percentile(np.linalg.norm(d, axis=1), 90)
med = np.median(R[R > 0]); cut_lo, cut_hi = t0 - 1, t1 + 1; log = []
if end in ('lo', 'both'):
    k = 0
    while k < nb and R[k] < keep * med: k += 1
    if k > 0: cut_lo = e[k]; log.append('lo: %d slabs (%.3f of the length) under %.2f x the median radius' % (k, k / nb, keep))
if end in ('hi', 'both'):
    k = nb - 1
    while k >= 0 and R[k] < keep * med: k -= 1
    if k < nb - 1: cut_hi = e[k + 1]; log.append('hi: %d slabs (%.3f of the length) under %.2f x the median radius' % (nb - 1 - k, (nb - 1 - k) / nb, keep))
rad = np.linalg.norm(X - np.outer(t, ax), axis=1); big = rad > keep * med   # (RS-978: and past the rim - the farthest point at full radius - nothing thin is kept: the peg stood out of the mouth's hole)
if end in ('lo', 'both'): cut_lo = max(cut_lo, t[big & (t < t0 + .05 * L)].min() if (big & (t < t0 + .05 * L)).any() else cut_lo)
if end in ('hi', 'both'): cut_hi = min(cut_hi, t[big & (t > t1 - .05 * L)].max() if (big & (t > t1 - .05 * L)).any() else cut_hi)
log.append('cut at %.4f / %.4f of the length' % ((cut_lo - t0) / L, (cut_hi - t0) / L))
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
core = float(a[4]) if len(a) > 4 else 0; coreL = float(a[5]) if len(a) > 5 else .05   # (and within coreL of the length from that end, points nearer the axis than core x the median radius: a peg inside a hollow mouth)
def _drop(v):
    q = np.array((ob.matrix_world @ v.co)[:]) - c; tt = q @ ax; rr = np.linalg.norm(q - tt * ax)
    if not (cut_lo <= tt <= cut_hi): return True
    if core and rr < core * med and ((end in ('hi', 'both') and tt > t1 - coreL * L) or (end in ('lo', 'both') and tt < t0 + coreL * L)): return True
    return False
gone = [v for v in bm.verts if _drop(v)]
log.append('removed %d of %d points' % (len(gone), len(bm.verts)))
bmesh.ops.delete(bm, geom=gone, context='VERTS')
bnd = [e_ for e_ in bm.edges if e_.is_boundary]
if bnd: bmesh.ops.holes_fill(bm, edges=bnd, sides=0)
bm.to_mesh(me); bm.free(); me.update()
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=True, export_normals=False, export_texcoords=False)   # (no normals or UVs: a point is written once, its triangles still joined)
open(dst.rsplit('.', 1)[0] + '.txt', 'w').write('radius profile (x median): ' + ' '.join('%.2f' % (r / med) for r in R) + '\n' + '\n'.join(log) + '\nDONE\n')
