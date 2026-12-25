"""Blender: every raw model of the list welded and decimated. blender -b --factory-startup -P 2_low.py -- list.json   (list: [{glb, out, tris}]) -> out: .npz (v, f)"""
import bpy, sys, json, os, numpy as np
A = sys.argv[sys.argv.index('--') + 1:]; L = json.load(open(A[0])); log = open(A[0] + '.log', 'w')
for q in L:
    try:
        if not os.path.exists(q['out']):
            bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=q['glb'])
            o = [x for x in bpy.context.scene.objects if x.type == 'MESH'][0]; bpy.context.view_layer.objects.active = o; o.select_set(True)
            import bmesh; bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=max(o.dimensions) * 0.0006); bm.to_mesh(o.data); bm.free()
            bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
            if q.get('voxel'): r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = max(o.dimensions) / q['voxel']; bpy.ops.object.modifier_apply(modifier='r')   # (fur, moss: one closed skin)
            n = len(o.data.polygons); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, q['tris'] / n); m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
            for w in (.003, .006, .01):   # (hair and loose scraps stall the collapse: welded coarser, then again)
                n = len(o.data.polygons)
                if n < q['tris'] * 1.25: break
                bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=max(o.dimensions) * w); bm.to_mesh(o.data); bm.free(); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, q['tris'] / len(o.data.polygons)); m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
            me = o.data; me.calc_loop_triangles(); v = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', v); f = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('vertices', f)
            v = (np.array(o.matrix_world) @ np.c_[v.reshape(-1, 3), np.ones(len(v) // 3)].T).T[:, :3]; np.savez(q['out'], v=np.c_[v[:, 0], v[:, 2], -v[:, 1]], f=f.reshape(-1, 3))   # (back to y up)
        log.write(q['out'] + ' ok\n')
    except Exception as e: log.write(q['out'] + ' ' + repr(e) + '\n')
    log.flush()
log.write('done\n'); log.close()
