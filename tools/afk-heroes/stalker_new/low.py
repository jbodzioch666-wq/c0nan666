# Depthcrawl AFK (Blender, -b): the low body out of painted high pieces (paintglb.py, place.py) - decimated piece by piece, unwrapped, colour and normals baked.
#   blender -b --factory-startup -P low.py -- outdir name params.json
# reads <name>_hi.npz: for each piece k V<k> F<k> C<k> (Blender's frame, metres; linear colours); params {faces [per piece], uv [texture scale per piece], res, smooth, chart,
# keep [[z0, z1, factor] ...] (decimation: more triangles kept there)}.
# writes <name>_s2.blend (object lo), _col.png, _nrm.png, and _V.npy / _C.npz with `part` for stage3.py.
import bpy, bmesh, sys, os, json, math
import numpy as np
H = os.path.dirname(os.path.abspath(__file__)); outd, name, pj = sys.argv[sys.argv.index('--') + 1:][:3]; P = json.load(open(pj)); log = open(os.path.join(outd, name + '_low.log'), 'w'); sys.stdout = log; sys.stderr = log; p = lambda s: os.path.join(outd, name + s)
bpy.ops.wm.read_factory_settings(use_empty=True); Z = np.load(p('_hi.npz')); n = int(Z['n']); SC = bpy.context.scene.collection.objects; his, los = [], []
mh = bpy.data.materials.new('hiE'); mh.use_nodes = True; nt = mh.node_tree; nt.nodes.clear(); oo = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission'); at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'col'; nt.links.new(at.outputs['Color'], em.inputs['Color']); nt.links.new(em.outputs[0], oo.inputs['Surface'])
def only(*o):
    bpy.ops.object.select_all(action='DESELECT'); [x.select_set(True) for x in o]; bpy.context.view_layer.objects.active = o[-1]
def dec(ob, faces):
    for _ in range(6):
        nf = len(ob.data.polygons)
        if nf <= faces * 1.03: break
        only(ob); m = ob.modifiers.new('dec', 'DECIMATE'); m.ratio = max(faces / nf, 0.12); m.use_collapse_triangulate = True
        if 'keep' in ob.vertex_groups: m.vertex_group = 'keep'; m.vertex_group_factor = 0.6; m.invert_vertex_group = True
        bpy.ops.object.modifier_apply(modifier='dec')
for k in range(n):
    V, F, C = Z['V%d' % k], Z['F%d' % k], Z['C%d' % k]; me = bpy.data.meshes.new('hi%d' % k); me.from_pydata(V.tolist(), [], F.tolist()); me.update(); a = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[C, np.ones(len(C))].astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.materials.append(mh); hi = bpy.data.objects.new('hi%d' % k, me); SC.link(hi); his.append(hi)
    lo = hi.copy(); lo.data = me.copy(); lo.name = 'lo%d' % k; SC.link(lo); lo.data.color_attributes.remove(lo.data.color_attributes[0]); bm = bmesh.new(); bm.from_mesh(lo.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0002); bm.to_mesh(lo.data); bm.free()
    if P.get('keep'):
        vg = lo.vertex_groups.new(name='keep'); co = np.empty(len(lo.data.vertices) * 3, np.float32); lo.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        for x0, x1, z0, z1, f in P['keep']: vg.add(np.where((np.abs(co[:, 0]) >= x0) & (np.abs(co[:, 0]) <= x1) & (co[:, 2] >= z0) & (co[:, 2] <= z1))[0].tolist(), f, 'REPLACE')
    if P.get('calm', [0] * n)[k]:   # (strands: their fuzz smoothed before the collapse; the bake takes it from the high piece)
        bm = bmesh.new(); bm.from_mesh(lo.data)
        for _ in range(P['calm'][k]): bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        bm.to_mesh(lo.data); bm.free()
    dec(lo, P['faces'][k]); lo.vertex_groups.clear(); q = lo.data.attributes.new('piece', 'INT', 'POINT'); q.data.foreach_set('value', np.full(len(lo.data.vertices), k, np.int32)); lo.data.materials.clear(); los.append(lo); print('piece', k, len(F), '->', len(lo.data.polygons))
only(*los[1:], los[0]); bpy.ops.object.join() if n > 1 else None; lo = los[0]; lo.name = 'lo'; lm = lo.data; bm = bmesh.new(); bm.from_mesh(lm); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=0.0003); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(lm); bm.free(); only(lo); bpy.ops.object.shade_smooth()
nv = len(lm.vertices); L0 = np.empty(nv * 3, np.float32); lm.vertices.foreach_get('co', L0); L0 = L0.reshape(-1, 3); pc = np.empty(nv, np.int32); lm.attributes['piece'].data.foreach_get('value', pc); us = np.array(P.get('uv', [1] * n))[pc]
for z0, z1, y1, f in P.get('uvz', []): us = np.where((L0[:, 2] > z0) & (L0[:, 2] < z1) & (L0[:, 1] < y1), us * f, us)   # (the face finer)
# unwrapped on a copy smoothed a little (stage2.py's charts: large pieces, no confetti)
Ls = L0.copy(); ev = np.empty(len(lm.edges) * 2, np.int64); lm.edges.foreach_get('vertices', ev); ev = ev.reshape(-1, 2); cnt = np.bincount(ev.ravel(), minlength=nv)
for _ in range(P.get('smooth', 8)): acc = np.zeros_like(Ls); np.add.at(acc, ev[:, 0], Ls[ev[:, 1]]); np.add.at(acc, ev[:, 1], Ls[ev[:, 0]]); Ls = Ls * 0.5 + 0.5 * acc / np.maximum(cnt, 1)[:, None]
lm.vertices.foreach_set('co', Ls.astype(np.float32).ravel()); lm.update(); lm.uv_layers.new(name='UVMap')
s = open(os.path.join(H, '..', 'stage2.py')).read(); exec(s[s.index('def charts'):s.index("bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')\nbpy.ops.uv.smart_project")]); charts(lm, P.get('chart', 40))
if P.get('split', 1): exec(open(os.path.join(H, '..', 'hdet', 'uvsplit.py')).read()); uvsplit(lm, np)
# each island scaled by its piece's share
tri = np.empty(len(lm.loops), np.int64); lm.loops.foreach_get('vertex_index', tri); uv = np.empty(len(lm.loops) * 2, np.float32); lm.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 3, 2); fs = us[tri.reshape(-1, 3)].mean(1)
key = {}; par = list(range(len(uv)))
def fd(x):
    while par[x] != x: par[x] = par[par[x]]; x = par[x]
    return x
for f in range(len(uv)):
    for i in range(3):
        k_ = (tri[f * 3 + i], round(float(uv[f, i, 0]) * 4e4), round(float(uv[f, i, 1]) * 4e4)); o = key.get(k_)
        if o is None: key[k_] = f
        else: a_, b_ = fd(o), fd(f); par[a_] = b_
isl = np.array([fd(x) for x in range(len(uv))]); u_, inv = np.unique(isl, return_inverse=True); sc = np.bincount(inv, weights=fs) / np.bincount(inv); cen = np.stack([np.bincount(inv, weights=uv.mean(1)[:, c]) / np.bincount(inv) for c in (0, 1)], 1); uv = (uv - cen[inv][:, None]) * sc[inv][:, None, None] + cen[inv][:, None]; lm.uv_layers.active.data.foreach_set('uv', uv.astype(np.float32).ravel()); print('islands', len(u_))
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin=P.get('gap', 0.0016)); bpy.ops.object.mode_set(mode='OBJECT'); lm.vertices.foreach_set('co', L0.ravel()); lm.update()
RES = P.get('res', 2048); img = bpy.data.images.new(name + '_col', RES, RES); img.colorspace_settings.name = 'sRGB'; nim = bpy.data.images.new(name + '_nrm', RES, RES); nim.colorspace_settings.name = 'Non-Color'; ml = bpy.data.materials.new('loM'); ml.use_nodes = True; nt2 = ml.node_tree; t1 = nt2.nodes.new('ShaderNodeTexImage'); t1.image = img; t2 = nt2.nodes.new('ShaderNodeTexImage'); t2.image = nim; lm.materials.append(ml); lm.polygons.foreach_set('material_index', np.zeros(len(lm.polygons), np.int32))
sc_ = bpy.context.scene; sc_.render.engine = 'CYCLES'
try:
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
    for d_ in pr.devices: d_.use = True
    sc_.cycles.device = 'GPU'
except Exception as e: print('gpu', e)
sc_.cycles.samples = 4; bk = sc_.render.bake; bk.use_selected_to_active = True; bk.cage_extrusion = P.get('cage', 0.006); bk.max_ray_distance = P.get('ray', 0.02); bk.margin = 8; only(*his, lo)
only(*his, lo); nt2.nodes.active = t1; bpy.ops.object.bake(type='EMIT'); img.filepath_raw = p('_col.png'); img.file_format = 'PNG'; img.save(); nt2.nodes.active = t2; bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT'); nim.filepath_raw = p('_nrm.png'); nim.file_format = 'PNG'; nim.save()
VV = np.concatenate([Z['V%d' % k] for k in range(n)]).astype(np.float32); CC = np.concatenate([Z['C%d' % k] for k in range(n)]).astype(np.float32); pt = np.concatenate([np.full(len(Z['V%d' % k]), float(k > 0), np.float32) for k in range(n)]); np.save(p('_V.npy'), VV); np.savez(p('_C.npz'), V=VV, C=CC, E=np.zeros((0, 2), np.int32), part=pt)
if P.get('gear'):   # (a gear piece: gear.py's own output, for gearfin.py and packgear.py: positions, normals, uvs in the game's frame, split by corner)
    cn = np.array([c.vector for c in lm.corner_normals]); uvd = np.empty(len(lm.loops) * 2, np.float32); lm.uv_layers.active.data.foreach_get('uv', uvd); uvd = uvd.reshape(-1, 2); lv = np.empty(len(lm.loops), np.int64); lm.loops.foreach_get('vertex_index', lv); ky = np.c_[lv, np.round(cn * 30), np.round(uvd * 8192)].astype(np.int64); _, fi, iv = np.unique(ky, axis=0, return_index=True, return_inverse=True); g_ = lambda a_: np.stack([a_[:, 0], a_[:, 2], -a_[:, 1]], 1); json.dump({'pos': g_(L0[lv[fi]]).astype(float).round(5).tolist(), 'nrm': g_(cn[fi]).astype(float).round(4).tolist(), 'uv': uvd[fi].astype(float).round(5).tolist(), 'idx': iv.ravel().tolist()}, open(p('_lo.json'), 'w')); open(p('_gear.log'), 'w').write('done')
[bpy.data.objects.remove(o) for o in his]; bpy.ops.wm.save_as_mainfile(filepath=p('_s2.blend')); print('faces', len(lm.polygons), 'points', nv); print('done'); log.close()
