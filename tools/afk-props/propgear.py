# Blender: ../afk-heroes/gear.py with one more parameter for pieces that are half furniture, half leaves (its other parameters unchanged):
#   parts [[expression of x y z (metres, the game's frame), triangles, voxel or 0, thicken or 0] ...]: the low copy cut in pieces by its faces' middles (the first
#   expression that is true; what is left over goes to the last), each decimated on its own. One collapse over all of it eats the flat boards first and stops at the leaves,
#   whose thousands of loops cannot go: a voxel remesh of the leaves alone gives them a surface that can.
import os, sys
H = os.path.dirname(os.path.abspath(__file__)); src = open(os.path.join(H, '..', 'afk-heroes', 'gear.py')).read()
old = "\ndecimate(lo, TR)\n"; assert src.count(old) == 1
new = '''
if P.get('parts'):
    lm_ = lo.data; nf_ = len(lm_.polygons); cf_ = np.empty(nf_ * 3, np.float32); lm_.polygons.foreach_get('center', cf_); cf_ = cf_.reshape(-1, 3)
    env_ = {'np': np, 'x': cf_[:, 0], 'y': cf_[:, 2], 'z': -cf_[:, 1]}; which = np.full(nf_, len(P['parts']) - 1)
    for k_ in range(len(P['parts']) - 1, -1, -1): which[np.broadcast_to(eval(P['parts'][k_][0], env_), nf_)] = k_
    got_ = []
    for k_, (e_, t_, vx_, so_) in enumerate(P['parts']):
        ob_ = lo.copy(); ob_.data = lm_.copy(); bpy.context.scene.collection.objects.link(ob_)
        b_ = bmesh.new(); b_.from_mesh(ob_.data); b_.faces.ensure_lookup_table(); bmesh.ops.delete(b_, geom=[f for f in b_.faces if which[f.index] != k_], context='FACES'); b_.to_mesh(ob_.data); b_.free(); print('part', k_, len(ob_.data.polygons))
        bpy.ops.object.select_all(action='DESELECT'); ob_.select_set(True); bpy.context.view_layer.objects.active = ob_
        if vx_:
            if so_: md = ob_.modifiers.new('so', 'SOLIDIFY'); md.thickness = so_; md.offset = 0; bpy.ops.object.modifier_apply(modifier='so')
            md = ob_.modifiers.new('rm', 'REMESH'); md.mode = 'VOXEL'; md.voxel_size = vx_; md.adaptivity = 0; bpy.ops.object.modifier_apply(modifier='rm'); print('remeshed', len(ob_.data.polygons))
            b_ = bmesh.new(); b_.from_mesh(ob_.data); bmesh.ops.triangulate(b_, faces=b_.faces); b_.to_mesh(ob_.data); b_.free()
        decimate(ob_, t_); got_.append(ob_)
    bpy.data.objects.remove(lo); bpy.ops.object.select_all(action='DESELECT')
    for ob_ in got_: ob_.select_set(True)
    bpy.context.view_layer.objects.active = got_[0]
    if len(got_) > 1: bpy.ops.object.join()
    lo = bpy.context.view_layer.objects.active; lo.name = 'lo'
else: decimate(lo, TR)
'''
exec(compile(src.replace(old, new), 'gear.py', 'exec'))
