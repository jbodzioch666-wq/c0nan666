# Depthcrawl AFK heroes (Blender, -b), after both bodies' register.py and hollow.py: one body's head put on another of the same person along a slanted
# cut through the neck (headswap.py without the Half-Orc's fur rules; the Tiefling's work body, whose horns TRELLIS made as closed discs).
#   blender -b --factory-startup -P headput.py -- outdir body from dx dy dz json{"cut": [[y, z] ...], "over": 0.008}
# `cut` is on the body; `from`'s points (moved by dx dy dz) over the line less `over` come, the body's over the line go. Writes the body's _s1.blend, _V.npy, _C.npz (before: *_ownhead).
import bpy, bmesh, sys, os, json, shutil
import numpy as np
a = sys.argv[sys.argv.index('--') + 1:]; outd, body, frm = a[:3]; dd = np.array([float(x) for x in a[3:6]]); P = json.loads(a[6]); p = lambda n, s: os.path.join(outd, n + s); log = open(p(body, '_put.log'), 'w'); sys.stdout = log; sys.stderr = log
for s in ('_s1.blend', '_V.npy', '_C.npz'):
    if os.path.exists(p(body, s + '_ownhead')): shutil.copy(p(body, s + '_ownhead'), p(body, s))
    else: shutil.copy(p(body, s), p(body, s + '_ownhead'))
bpy.ops.wm.open_mainfile(filepath=p(body, '_s1.blend')); bo = bpy.data.objects['hi']; bo.name = 'body'
with bpy.data.libraries.load(p(frm, '_s1.blend')) as (src, dst): dst.objects = ['hi']
hd = dst.objects[0]; bpy.context.scene.collection.objects.link(hd); B = np.load(p(body, '_V.npy')); H = np.load(p(frm, '_V.npy')) + dd.astype(np.float32); bo.data.vertices.foreach_set('co', B.ravel()); hd.data.vertices.foreach_set('co', H.ravel())
line = lambda y: np.interp(y, [q[0] for q in P['cut']], [q[1] for q in P['cut']]); x = P.get('x', 0.16)
def keep(ob, m, big):
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.where(~m)[0]], context='VERTS'); seen = set(); isl = []
    for v in bm.verts:
        if v in seen: continue
        st = [v]; seen.add(v); c = []
        while st:
            u = st.pop(); c.append(u)
            for e in u.link_edges:
                w = e.other_vert(u)
                if w not in seen: seen.add(w); st.append(w)
        isl.append(c)
    k = max(len(c) for c in isl); bmesh.ops.delete(bm, geom=[v for c in isl if len(c) < big * k for v in c], context='VERTS'); bm.to_mesh(ob.data); bm.free(); print(ob.name, 'left', len(ob.data.vertices), 'pieces', len(isl))
keep(hd, (H[:, 2] > line(H[:, 1]) - P.get('over', 0.008)) & (np.abs(H[:, 0]) < x), 0.03); keep(bo, ~((B[:, 2] > line(B[:, 1])) & (np.abs(B[:, 0]) < x) & (B[:, 2] > P.get('z', 1.44))), 0.01)
bpy.ops.object.select_all(action='DESELECT'); hd.select_set(True); bo.select_set(True); bpy.context.view_layer.objects.active = bo; bpy.ops.object.join(); bo.name = 'hi'; me = bo.data; n = len(me.vertices)
V = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); E = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', E); ca = me.color_attributes[0]; c = np.empty(len(ca.data) * 4, np.float32); ca.data.foreach_get('color', c); c = c.reshape(-1, 4)[:, :3]
if ca.domain == 'CORNER': vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); C = np.zeros((n, 3)); np.add.at(C, vi, c); c = C / np.maximum(np.bincount(vi, minlength=n), 1)[:, None]
np.save(p(body, '_V.npy'), V); np.savez(p(body, '_C.npz'), V=V, C=c.astype(np.float32), E=E.reshape(-1, 2)); bpy.ops.wm.save_as_mainfile(filepath=p(body, '_s1.blend')); print('points', n); print('done'); log.close()
