# Depthcrawl AFK heroes (Blender, -b), after register.py and before stage 2: what nobody can see goes. TRELLIS's bodies are double - a shirt inside
# the vest, a vest's own inner wall - and after the decimation the inner skin came through the outer one in patches; it also took triangles.
#   blender -b --factory-startup -P hollow.py -- outdir name [rays=220] [boxes]
# A point stays when a ray from just off its surface, in one of `rays` directions, gets away from the model (not from steeply below: up a vest's hem
# lies only its lining; two such rays, for a chink is not a view), and so does whatever is within three
# edges of such a point. boxes: json [[|x|0, |x|1, y0, y1, z0, z1] ...], bits to cut off (an earring TRELLIS invented). Writes <name>_s1.blend, _V.npy and _C.npz again (the ones before kept as *_full).
import bpy, bmesh, sys, os, shutil
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
a = sys.argv[sys.argv.index('--') + 1:]; outd, name = a[:2]; NR = int(a[2]) if len(a) > 2 else 220; p = lambda s: os.path.join(outd, name + s)
BU = len(a) > 4 and a[4] == 'bust'   # (after bust.py: only the head that is not the body's own, nothing restored first)
log = open(p('_hollow.log'), 'w'); sys.stdout = log; sys.stderr = log
for s in ('_s1.blend', '_V.npy', '_C.npz'):
    if BU: pass
    elif os.path.exists(p(s + '_full')): shutil.copy(p(s + '_full'), p(s))
    else: shutil.copy(p(s), p(s + '_full'))
bpy.ops.wm.open_mainfile(filepath=p('_s1.blend')); hi = bpy.data.objects['hi']; me = hi.data; V = np.load(p('_V.npy')).astype(np.float32); me.vertices.foreach_set('co', V.ravel()); me.update(); n = len(V)
N = np.empty(n * 3, np.float32); me.vertices.foreach_get('normal', N); N = N.reshape(-1, 3); tree = BVHTree.FromObject(hi, bpy.context.evaluated_depsgraph_get())
i = np.arange(NR) + 0.5; ph = np.arccos(1 - 2 * i / NR); th = np.pi * (1 + 5 ** 0.5) * i; D = np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1); DV = [Vector(d) for d in D]; UP = D[:, 2] > -0.3
seen = np.zeros(n, bool); part = np.zeros(n, np.float32)
if BU: me.attributes['part'].data.foreach_get('value', part); seen = part < 0.5
if BU and len(a) > 6: UP[:] = True   # (a last argument, `below`: the bust is closed underneath (solid.py), what is seen from below - a chin - stays)
O = V + N * 0.0015
for k in np.where(~seen)[0]:
    c = D @ N[k]; hits = 0; o = Vector(O[k].tolist())
    for q in np.argsort(-c)[: NR // 2]:
        if c[q] < 0.08: break
        if not UP[q] and V[k, 2] > 0.08: continue
        if tree.ray_cast(o, DV[q], 3.0)[0] is None:
            hits += 1
            if hits > 1: seen[k] = True; break
ed = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', ed); ed = ed.reshape(-1, 2); keep = seen.copy()
for _ in range(3): m = keep[ed].any(1); keep[ed[m].ravel()] = True
js = p('_joints.json')
if os.path.exists(js):   # (the hands whole: skin hidden between two fingers that touch is needed when they part, hands3d.js)
    J = __import__('json').load(open(js))['joints']
    for q in 'RL': keep |= (np.linalg.norm(V - np.array(J['wr' + q]), axis=1) < 0.24) & (np.abs(V[:, 0]) > abs(J['wr' + q][0]) - 0.04)
for b in __import__('json').loads(a[3]) if len(a) > 3 else []: ax = np.abs(V[:, 0]); keep &= ~((ax > b[0]) & (ax < b[1]) & (V[:, 1] > b[2]) & (V[:, 1] < b[3]) & (V[:, 2] > b[4]) & (V[:, 2] < b[5]))
print('points', n, 'seen', int(seen.sum()), 'kept', int(keep.sum()))
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[k] for k in np.where(~keep)[0]], context='VERTS'); done = set(); crumbs = []
for v in bm.verts:
    if v in done: continue
    st = [v]; done.add(v); c = []
    while st:
        x = st.pop(); c.append(x)
        for e in x.link_edges:
            y = e.other_vert(x)
            if y not in done: done.add(y); st.append(y)
    if len(c) < (int(a[5]) if BU and len(a) > 5 else 400): crumbs += c
print('crumbs', len(crumbs)); bmesh.ops.delete(bm, geom=crumbs, context='VERTS'); f = bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=80)['faces']; bmesh.ops.triangulate(bm, faces=f); print('small holes closed', len(f)); bm.to_mesh(me); bm.free(); me.update()
n = len(me.vertices); V = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); E = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', E); ca = me.color_attributes[0]; c = np.empty(len(ca.data) * 4, np.float32); ca.data.foreach_get('color', c); c = c.reshape(-1, 4)[:, :3]
if ca.domain == 'CORNER': vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); C = np.zeros((n, 3)); np.add.at(C, vi, c); c = C / np.maximum(np.bincount(vi, minlength=n), 1)[:, None]
np.save(p('_V.npy'), V); kw = {}
if BU: pt = np.empty(n, np.float32); me.attributes['part'].data.foreach_get('value', pt); kw['part'] = pt
np.savez(p('_C.npz'), V=V, C=c.astype(np.float32), E=E.reshape(-1, 2), **kw); bpy.ops.wm.save_as_mainfile(filepath=p('_s1.blend')); print('left', n); print('done'); log.close()
