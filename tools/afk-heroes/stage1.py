# Depthcrawl AFK heroes, stage 1 (Blender 5.3, -b): the raw TRELLIS.2 model cleaned, stood up, scaled to its height (1.75 m, or the
# spec's `height`: a Halfling 1.19), feet on z = 0, facing -Y (three.js +Z). Writes <out>/<name>_s1.blend and <name>_V.npy (the points, for fit.py).
#   blender -b --factory-startup -P stage1.py -- raw.glb ref.png outdir name [rotZdeg] [height]
import bpy, bmesh, sys, os, math, json
import numpy as np
argv = sys.argv[sys.argv.index('--') + 1:]
src, ref, outd, name = argv[:4]
RZ = float(argv[4]) if len(argv) > 4 else 0.0
HT = float(argv[5]) if len(argv) > 5 else 1.75
os.makedirs(outd, exist_ok=True)
log = open(os.path.join(outd, name + '_s1.log'), 'w'); sys.stdout = log; sys.stderr = log
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in objs: o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
if len(objs) > 1: bpy.ops.object.join()
hi = bpy.context.view_layer.objects.active; hi.name = 'hi'
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
hi.rotation_euler.z += math.radians(RZ)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(bpy.context.scene.objects):
    if o.type != 'MESH': bpy.data.objects.remove(o)
me = hi.data
print('verts', len(me.vertices), 'faces', len(me.polygons), 'colattrs', [(a.name, a.domain, a.data_type) for a in me.color_attributes])
# keep the big islands only
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
seen = set(); isl = []
for v in bm.verts:
    if v.index in seen: continue
    st = [v]; comp = []; seen.add(v.index)
    while st:
        x = st.pop(); comp.append(x)
        for e in x.link_edges:
            y = e.other_vert(x)
            if y.index not in seen: seen.add(y.index); st.append(y)
    isl.append(comp)
isl.sort(key=len, reverse=True)
kill = [v for c in isl[1:] if len(c) < 0.02 * len(isl[0]) for v in c]
print('islands', [len(c) for c in isl[:8]], 'removing', len(kill))
bmesh.ops.delete(bm, geom=kill, context='VERTS'); bm.to_mesh(me); bm.free()
V = np.array([v.co for v in me.vertices]); lo_, hi_ = V.min(0), V.max(0)
s = HT / (hi_[2] - lo_[2]); c = (lo_ + hi_) / 2
V = (V - np.array([c[0], c[1], lo_[2]])) * s
me.vertices.foreach_set('co', V.ravel()); me.update()
# centre on the feet / pelvis: x by the mean of the lower body, y by the mean of all
low = V[V[:, 2] < 0.9 * HT / 1.75]
off = np.array([np.median(low[:, 0]), np.median(V[:, 1]), 0]); V = V - off
me.vertices.foreach_set('co', V.ravel()); me.update()
print('bbox', V.min(0), V.max(0))
np.save(os.path.join(outd, name + '_V.npy'), V.astype(np.float32))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(outd, name + '_s1.blend'))
print('done'); log.close()
