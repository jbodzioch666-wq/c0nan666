"""Blender: the mesh for fliprig.py (RS-979) - a Pixal3D glb joined, decimated and written out as plain arrays.

  blender-launcher.exe -b --factory-startup -P tools/mob3d/flipdump.py -- <name>     (fliprig.py runs this itself)

Writes out/<name>_raw.npz: P (n, 3) points in the glb's own frame (z up, the picture's camera at -y), T (m, 3) triangles, C (n, 3)
colours 0-1 (sRGB), and out/<name>_raw.txt ending in DONE. The mobs.json rig options read here: faces (40000), denseHead (the
head's density over the body's, 0 off) with the head's sphere from out/<name>_head.json {c, r} that fliprig.py writes on its first
pass (so the first dump is even and the second has the dense head), denseR (1.0, the sphere's radius scaled), bodyMin (.6).
The decimation is graded as rig.py's denseGrade: all of it to the head's density, then what lies outside the sphere and outside
1.3 x the sphere each by the square root of the rest, so no rim is fanned out in slivers.
"""
import bpy, bmesh, sys, os, json
import numpy as np

NAME = sys.argv[sys.argv.index('--') + 1]
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out')
LOGF = os.path.join(OUT, NAME + '_raw.txt'); LOG = open(LOGF, 'w')
def log(*a): LOG.write(' '.join(str(x) for x in a) + '\n'); LOG.flush()
try:
    CFG = json.load(open(os.path.join(HERE, 'mobs.json')))[NAME]; RC = CFG.get('rig', {})
    FACES = int(RC.get('faces', 40000))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, 'glb', CFG.get('glb', NAME + '.glb')))
    ms = [x for x in bpy.data.objects if x.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for x in ms: x.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1: bpy.ops.object.join()
    mo = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    n0 = len(mo.data.polygons); hj = os.path.join(OUT, NAME + '_head.json'); FD = float(RC.get('denseHead', 0))
    if n0 > FACES and FD > 1 and os.path.exists(hj):
        HJ = json.load(open(hj)); hc = np.array(HJ['c']); hr = float(HJ['r']) * float(RC.get('denseR', 1.0))
        L0 = np.array([float(np.linalg.norm(np.array(p.center[:]) - hc)) < hr for p in mo.data.polygons]); nh = int(L0.sum()); nb = n0 - nh
        rb = FACES / (nb + FD * nh); BMIN = float(RC.get('bodyMin', .6)) * FACES
        R2 = [rb, min(1.0, FD * rb)] if rb * nb >= BMIN else [BMIN / nb, min(1.0, (FACES - BMIN) / max(1, nh))]
        bpy.ops.object.mode_set(mode='EDIT'); bm_ = bmesh.from_edit_mesh(mo.data); bpy.ops.mesh.select_mode(type='FACE')
        gr_ = 1.3; k_ = (R2[0] / R2[1]) ** .5 if R2[1] > 0 else 1
        for sel_, rt in ((None, R2[1]), (hr, k_), (hr * gr_, k_)):
            for v in bm_.verts: v.select = False
            for e in bm_.edges: e.select = False
            for f_ in bm_.faces: f_.select = True if sel_ is None else float(np.linalg.norm(np.array(f_.calc_center_median()[:]) - hc)) >= sel_
            bm_.select_flush_mode(); bmesh.update_edit_mesh(mo.data)
            if rt < 1: bpy.ops.mesh.decimate(ratio=rt)
            bm_ = bmesh.from_edit_mesh(mo.data)
        bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.object.mode_set(mode='OBJECT')
        L1 = np.array([float(np.linalg.norm(np.array(p.center[:]) - hc)) < hr for p in mo.data.polygons])
        log('denseHead', FD, 'sphere', np.round(hc, 4).tolist(), round(hr, 4), 'head', nh, '->', int(L1.sum()), 'body', nb, '->', int((~L1).sum()))
    elif n0 > FACES:
        m = mo.modifiers.new('d', 'DECIMATE'); m.ratio = FACES / n0; bpy.ops.object.modifier_apply(modifier='d')
    me = mo.data; me.calc_loop_triangles()
    P = np.array([v.co[:] for v in me.vertices], dtype=np.float64)
    T = np.array([t.vertices[:] for t in me.loop_triangles], dtype=np.int64)
    ca = me.color_attributes.active_color
    if ca is None: col = np.full((len(P), 3), .6)
    elif ca.domain == 'POINT': col = np.array([d.color_srgb[:3] for d in ca.data])
    else:
        acc = np.zeros((len(P), 4))
        for l in me.loops:
            c = ca.data[l.index].color_srgb; acc[l.vertex_index] += (c[0], c[1], c[2], 1)
        col = acc[:, :3] / np.maximum(1, acc[:, 3:])
    np.savez(os.path.join(OUT, NAME + '_raw.npz'), P=P, T=T, C=col)
    log('faces', n0, '->', len(T), 'verts', len(P)); log('DONE')
except Exception:
    import traceback; log(traceback.format_exc()); log('FAILED')
