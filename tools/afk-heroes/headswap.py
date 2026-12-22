# Depthcrawl AFK heroes (Blender, -b), after both models' stage 1 and register.py: one body's head put on another of the same person,
# where the image-to-3D made one head badly (the Bloodreaver's, thin shards at the brow and hairline).
#   blender -b --factory-startup -P headswap.py -- outdir body from dx dy dz json{"plane": [[y, z] front, [y, z] back], "clear": [[y, z] ...], "x": 0.115, "pale": 0.55, "neck": z, "lining": 1}
# From `from` the points over the plane and not pale (the shirt's collar) are taken, moved by dx dy dz; on `body` the points over the
# line `clear` within x of the middle are removed (the head: the line runs over the mantle's collar). Writes the body's _s1.blend, _V.npy and _C.npz again.
import bpy, bmesh, sys, os, json
import numpy as np
argv = sys.argv[sys.argv.index('--') + 1:]; outd, body, frm = argv[:3]; dd = np.array([float(x) for x in argv[3:6]]); P = json.loads(argv[6])
log = open(os.path.join(outd, body + '_swap.log'), 'w'); sys.stdout = log; sys.stderr = log
p = lambda n, s: os.path.join(outd, n + s)
bpy.ops.wm.open_mainfile(filepath=p(body, '_s1.blend'))
with bpy.data.libraries.load(p(frm, '_s1.blend')) as (src, dst): dst.objects = ['hi']
hd = dst.objects[0]; bpy.context.scene.collection.objects.link(hd); bo = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o is not hd][0]
def cols(me):
    ca = me.color_attributes[0]; c = np.empty(len(ca.data) * 4, np.float32); ca.data.foreach_get('color', c); c = c.reshape(-1, 4)[:, :3]; vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi)
    C = np.zeros((len(me.vertices), 3)); np.add.at(C, vi, c); return C / np.maximum(np.bincount(vi, minlength=len(C)), 1)[:, None]
def keep(ob, m):
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.where(~m)[0]], context='VERTS'); bm.to_mesh(ob.data); bm.free()
line = lambda q, y: np.interp(y, [a[0] for a in q], [a[1] for a in q])
V = np.load(p(body, '_V.npy')); bo.data.vertices.foreach_set('co', V.ravel()); H = np.load(p(frm, '_V.npy')); hd.data.vertices.foreach_set('co', (H + dd).astype(np.float32).ravel())
Ch = cols(hd.data); pale = (Ch.min(1) > P['pale']) & (H[:, 2] < P.get('palez', 1.56)); take = (H[:, 2] > line(P['plane'], H[:, 1])) & (np.abs(H[:, 0]) < P['x'])
if P.get('lining'):   # (the shirt's collar comes along and becomes the mantle's own lining, fur-dark: it closes the gap between the neck and the mantle; the vest stays behind)
    take &= ~((H[:, 2] < 1.5) & ((H[:, 1] > 0.03) | (np.abs(H[:, 0]) > 0.085)) & (Ch.max(1) < 0.15) & (Ch[:, 0] > 1.2 * Ch[:, 2]))
    ca = hd.data.color_attributes[0]; vi = np.empty(len(hd.data.loops), np.int32); hd.data.loops.foreach_get('vertex_index', vi); cc = np.empty(len(ca.data) * 4, np.float32); ca.data.foreach_get('color', cc); cc = cc.reshape(-1, 4)
    pv = pale | ((Ch.min(1) > 0.12) & (Ch[:, 0] < 1.1 * Ch[:, 2]) & (H[:, 2] < P.get('palez', 1.56))); q = pv[vi] if ca.domain == 'CORNER' else pv; cc[q, :3] = (0.045, 0.05, 0.05); ca.data.foreach_set('color', cc.ravel())
else: take &= ~pale
keep(hd, take)
Cb = cols(bo.data); fur = (Cb[:, 2] > 0.95 * Cb[:, 0]) & (Cb.max(1) < 0.13)   # (the mantle: cold dark points stay whatever the line says)
neck = (V[:, 2] < P.get('neck', 0)) & (V[:, 1] > -0.155) & (Cb.max(1) > 0.1)     # (and the body's own neck under the new jaw)
keep(bo, ~((V[:, 2] > line(P['clear'], V[:, 1])) & (np.abs(V[:, 0] - dd[0]) < np.clip(0.08 + (V[:, 2] - 1.42) * 0.35, 0.08, P['x'])) & ~fur & ~neck))
# only the big pieces of the taken head
bm = bmesh.new(); bm.from_mesh(hd.data); seen = set(); isl = []
for v in bm.verts:
    if v.index in seen: continue
    st = [v]; seen.add(v.index); comp = []
    while st:
        x = st.pop(); comp.append(x)
        for e in x.link_edges:
            y = e.other_vert(x)
            if y.index not in seen: seen.add(y.index); st.append(y)
    isl.append(comp)
big = max(len(c) for c in isl); bmesh.ops.delete(bm, geom=[v for c in isl if len(c) < 0.05 * big for v in c], context='VERTS'); bm.to_mesh(hd.data); bm.free()
bpy.ops.object.select_all(action='DESELECT'); hd.select_set(True); bo.select_set(True); bpy.context.view_layer.objects.active = bo; bpy.ops.object.join(); bo.name = 'hi'; me = bo.data
V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); E = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', E)
np.save(p(body, '_V.npy'), V); np.savez(p(body, '_C.npz'), V=V, C=cols(me).astype(np.float32), E=E.reshape(-1, 2)); bpy.ops.wm.save_as_mainfile(filepath=p(body, '_s1.blend')); print('points', len(V)); print('done'); log.close()
