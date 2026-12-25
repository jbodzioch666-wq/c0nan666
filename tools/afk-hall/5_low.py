"""Blender: a raw model as a low one with a picture's layout of its own. blender -b --factory-startup -P 5_low.py -- list.json   (list: [{glb, out, tris, voxel, rot (3x3, y up), cut}]) -> out: .npz (v, f, uv: a pair a corner; y up)
What no eye in the hall can reach (seen from no side up to 120 degrees round from the front) is left out, so the picture's room goes to what is seen."""
import bpy, bmesh, sys, json, os, math, numpy as np
A = sys.argv[sys.argv.index('--') + 1:]; L = json.load(open(A[0])); log = open(A[0] + '.log', 'w')


def tris(me):
    me.calc_loop_triangles(); v = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', v); f = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('vertices', f); return v.reshape(-1, 3), f.reshape(-1, 3)


def seen(v, f):   # faces some eye in front of the piece sees (Blender's axes: the front is -y), by dense points and a depth picture for each look
    rng = np.random.default_rng(1); a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; n = np.cross(b - a, c - a); ar = np.linalg.norm(n, axis=1); n /= ar[:, None] + 1e-12; M = 1600000
    i = np.concatenate([np.repeat(np.arange(len(f)), 3), rng.choice(len(f), M, p=ar / ar.sum())]); r = rng.random((len(i), 2)); q = r.sum(1) > 1; r[q] = 1 - r[q]; P = a[i] + (b - a)[i] * r[:, :1] + (c - a)[i] * r[:, 1:]; P -= (v.min(0) + v.max(0)) / 2; S = np.ptp(v, axis=0).max() * .9; G = 420; out = np.zeros(len(f), int)
    for yaw in range(-120, 121, 15):
        for up in (-8, 12, 32):
            y, u = math.radians(yaw), math.radians(up); d = np.array([math.sin(y) * math.cos(u), -math.cos(y) * math.cos(u), math.sin(u)]); s = np.array([math.cos(y), math.sin(y), 0]); t = np.cross(s, -d) * -1
            x, z, e = ((P @ s) / S * G / 2 + G / 2).astype(int).clip(0, G - 1), ((P @ t) / S * G / 2 + G / 2).astype(int).clip(0, G - 1), P @ d; D = np.full(G * G, -9.); k = z * G + x; np.maximum.at(D, k, e); g = (e > D[k] - S * .012) & (n[i] @ d > .02); out += np.bincount(i[g], minlength=len(f))
    return out > 2


for q in L:
    try:
        bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=q['glb'])
        o = [x for x in bpy.context.scene.objects if x.type == 'MESH'][0]; bpy.context.view_layer.objects.active = o; o.select_set(True); me = o.data
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=max(o.dimensions) * .0004); bm.to_mesh(me); bm.free(); bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        v = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); y = np.c_[v[:, 0], v[:, 2], -v[:, 1]] @ np.array(q['rot']).T; me.vertices.foreach_set('co', np.c_[y[:, 0], -y[:, 2], y[:, 1]].ravel()); me.update()
        if q.get('cut'):   # (what goes, in the piece's own axes: x right, y up, z to the front, its height about 1)
            bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); dead = eval(q['cut'], dict(np=np), dict(x=y[:, 0], y=y[:, 1], z=y[:, 2])); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.where(dead)[0]], context='VERTS'); bm.to_mesh(me); bm.free()
        if q.get('voxel'): r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = max(o.dimensions) / q['voxel']; bpy.ops.object.modifier_apply(modifier='r')
        # (scraps go first: they stall the collapse)
        bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); mark = set()
        for s in bm.verts:
            if s in mark: continue
            part, todo = [s], [s]; mark.add(s)
            while todo:
                for e in todo.pop().link_edges:
                    for w in e.verts:
                        if w not in mark: mark.add(w); part.append(w); todo.append(w)
            if len(part) < len(bm.verts) * .0015: q.setdefault('dead', []).extend(part)
        bmesh.ops.delete(bm, geom=q.pop('dead', []), context='VERTS'); bm.to_mesh(me); bm.free()
        for w in (0, .003, .006):
            if w: bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=max(o.dimensions) * w); bm.to_mesh(me); bm.free()
            m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, q['tris'] / len(me.polygons)); m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d'); me = o.data
            if len(me.polygons) < q['tris'] * 1.2: break
        v, f = tris(me); ok = seen(v, f); n0 = len(f)
        bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.faces[i] for i in np.where(~ok)[0]], context='FACES'); bm.to_mesh(me); bm.free()
        for p in me.polygons: p.select = True
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(q.get('angle', 72)), island_margin=.003, area_weight=.6, correct_aspect=False, scale_to_bounds=False); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True, margin=.004); bpy.ops.object.mode_set(mode='OBJECT')
        v, f = tris(me); lp = np.empty(len(f) * 3, int); me.loop_triangles.foreach_get('loops', lp); uv = np.empty(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)[lp].reshape(-1, 3, 2)
        np.savez(q['out'], v=np.c_[v[:, 0], v[:, 2], -v[:, 1]], f=f, uv=uv); log.write('%s ok, %d of %d faces seen\n' % (q['out'], len(f), n0))
    except Exception as e:
        import traceback; log.write(q['out'] + ' ' + traceback.format_exc() + '\n')
    log.flush()
log.write('done\n'); log.close()
