# Depthcrawl AFK heroes (Blender, -b), between stage 1 and register.py: pieces TRELLIS invented are cut off the raw model (a third braid down
# the Wood Elves' backs: the pictures only show the front) and the holes closed.
#   blender -b --factory-startup -P cut.py -- outdir name json[{"line": [[z, y] ...], "x": 0.08, "z": [z0, z1]} ...]
# Every point behind the line (y greater than the line's at its height), within x of the middle and between z goes; then loose crumbs, and
# each hole's rim is filled and smoothed. Writes <name>_s1.blend, _V.npy and _C.npz again (the first ones kept as *_precut).
import bpy, bmesh, sys, os, json, shutil
import numpy as np
outd, name, P = sys.argv[sys.argv.index('--') + 1:][:3]; P = json.loads(P); p = lambda s: os.path.join(outd, name + s)
log = open(p('_cut.log'), 'w'); sys.stdout = log; sys.stderr = log
for s in ('_s1.blend', '_V.npy', '_C.npz'):
    if not os.path.exists(p(s + '_precut')): shutil.copy(p(s), p(s + '_precut'))
    shutil.copy(p(s + '_precut'), p(s))
bpy.ops.wm.open_mainfile(filepath=p('_s1.blend')); hi = bpy.data.objects['hi']; me = hi.data; bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
V = np.array([v.co for v in bm.verts]); kill = np.zeros(len(V), bool)
for q in P:
    l = np.array(q['line']); kill |= (V[:, 1] > np.interp(V[:, 2], l[:, 0], l[:, 1])) & (np.abs(V[:, 0] - q.get('cx', 0)) < q['x']) & (V[:, 2] > q['z'][0]) & (V[:, 2] < q['z'][1])
print('cut', int(kill.sum())); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.where(kill)[0]], context='VERTS')
seen = set(); isl = []
for v in bm.verts:
    if v in seen: continue
    st = [v]; seen.add(v); c = []
    while st:
        x = st.pop(); c.append(x)
        for e in x.link_edges:
            y = e.other_vert(x)
            if y not in seen: seen.add(y); st.append(y)
    isl.append(c)
big = max(len(c) for c in isl); bmesh.ops.delete(bm, geom=[v for c in isl if len(c) < 0.02 * big for v in c], context='VERTS')
cl = bm.verts.layers.float_color.get(me.color_attributes[0].name) or bm.verts.layers.color.get(me.color_attributes[0].name) if me.color_attributes[0].domain == 'POINT' else None
rl = bm.verts.layers.int.new('rim'); rim = [e for e in bm.edges if e.is_boundary]; print('rim edges', len(rim))
for e in rim:
    for v in e.verts: v[rl] = 1
n0 = len(bm.verts); f = bmesh.ops.holes_fill(bm, edges=rim, sides=0)['faces']; print('filled', len(f)); bmesh.ops.triangulate(bm, faces=f)
for _ in range(7):   # (the caps made fine enough to be smoothed into the shape round them; the old points keep their places in the list, the new ones follow)
    bm.verts.index_update(); cap = lambda g: all(v.index >= n0 or v[rl] for v in g.verts); es = [e for e in bm.edges if (e.verts[0].index >= n0 or e.verts[0][rl]) and (e.verts[1].index >= n0 or e.verts[1][rl]) and e.calc_length() > 0.006 and all(cap(g) for g in e.link_faces)]
    if not es: break
    bmesh.ops.subdivide_edges(bm, edges=es, cuts=1); bmesh.ops.triangulate(bm, faces=[g for g in bm.faces if len(g.verts) > 3])
bm.verts.index_update(); bm.verts.ensure_lookup_table(); new = [v for v in bm.verts if v.index >= n0]; rv = [v for v in bm.verts if v.index < n0 and v[rl]]; ring = {v.index for v in new} | {v.index for v in rv}
for _ in range(3): ring |= {e.other_vert(bm.verts[i]).index for i in list(ring) for e in bm.verts[i].link_edges}
for _ in range(60): bmesh.ops.smooth_vert(bm, verts=[bm.verts[i] for i in ring], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
bm.verts.ensure_lookup_table(); new = [bm.verts[i] for i in range(n0, len(bm.verts))]; rv = [v for v in bm.verts if v.index < n0 and v[rl]]; print('new points', len(new), 'smoothed', len(ring))
if cl and new:   # (colours of the new points: the rim's)
    R = np.array([v.co for v in rv]); Cr = [tuple(v[cl]) for v in rv]
    for v in new: v[cl] = Cr[int(np.argmin(((R - np.array(v.co)) ** 2).sum(1)))]
bm.verts.layers.int.remove(rl); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); me.update()
n = len(me.vertices); V = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); E = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', E)
ca = me.color_attributes[0]; c = np.empty(len(ca.data) * 4, np.float32); ca.data.foreach_get('color', c); c = c.reshape(-1, 4)[:, :3]
if ca.domain == 'CORNER': vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); C = np.zeros((n, 3)); np.add.at(C, vi, c); c = C / np.maximum(np.bincount(vi, minlength=n), 1)[:, None]
np.save(p('_V.npy'), V); np.savez(p('_C.npz'), V=V, C=c.astype(np.float32), E=E.reshape(-1, 2)); bpy.ops.wm.save_as_mainfile(filepath=p('_s1.blend')); print('points', n); print('done'); log.close()
