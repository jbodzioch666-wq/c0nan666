# Depthcrawl AFK heroes: a body's gear piece (helm, cape, weapon, shield) from a TRELLIS.2 glb (Blender 5.3, -b).
#   blender -b --factory-startup -P gear.py -- raw.glb outdir name params_json
# The raw model is turned into the game's frame (metres, +Y up, +Z the hero's front), cleaned, scaled, given its origin, then a low copy
# is decimated, unwrapped and baked from the high one: colour (the model's vertex colours, brightened), tangent normals, and a
# metal mask by colour (little saturation, not dark). Writes <outdir>/<name>_lo.json (positions, normals, uvs, indices) and
# <name>_col.png, _nrm.png, _mr.png (R 1, G roughness, B metal); packgear.py makes the game file.
# params: rot [[axis, deg], ...] applied in order (after the glTF frame: the picture's camera looks down -Z at the model's +Z face);
#   len (metres along sizeAxis X|Y|Z), origin: centre | top (top centre) | grip (gripf up the Y extent, the handle's middle) | base,
#   tris, res (texture size), keep (island fraction), shell (cape: keep only faces whose normal z < shell, the outer back sheet),
#   bright (85th percentile luminance target), sat, metalSat (the saturation under which a texel is steel), brass ([sat, bright, brightest]: warm texels over these are brass, metal without the tier's tint), ember ([height, radius]: a charred stone with glowing cracks), cage (bake extrusion, m), cut (an expression of x y z nx ny nz: what goes), move ([[x', y', z'] ...]: the points redrawn),
#   sheet ([nx, nz]: a cape's low copy as a grid cast onto the model from behind; sheetTop, sheetSlope, sheetWrap), remesh (voxel size, m: a clean watertight low copy first), solid (thicken by this, m, before the remesh: thin sheets), project (the FLUX picture, projected onto the front faces), projBg, projBack
import bpy, bmesh, sys, os, math, json
import numpy as np
argv = sys.argv[sys.argv.index('--') + 1:]
src, outd, name, P = argv[0], argv[1], argv[2], json.loads(argv[3])
os.makedirs(outd, exist_ok=True)
log = open(os.path.join(outd, name + '_gear.log'), 'w'); sys.stdout = log; sys.stderr = log
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in objs: o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
if len(objs) > 1: bpy.ops.object.join()
hi = bpy.context.view_layer.objects.active; hi.name = 'hi'
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(bpy.context.scene.objects):
    if o.type != 'MESH': bpy.data.objects.remove(o)
me = hi.data
print('verts', len(me.vertices), 'faces', len(me.polygons), 'colattrs', [(a.name, a.domain, a.data_type) for a in me.color_attributes])
n = len(me.vertices)
# colours per vertex (linear): a colour attribute, else the base colour texture by uv
def cols():
    if len(me.color_attributes):
        ca = me.color_attributes[0]
        cl = np.empty(len(ca.data) * 4, np.float32); ca.data.foreach_get('color', cl); cl = cl.reshape(-1, 4)[:, :3]
        if ca.domain == 'CORNER':
            vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi)
            C = np.zeros((n, 3)); np.add.at(C, vi, cl); cnt = np.bincount(vi, minlength=n)[:, None]; return C / np.maximum(cnt, 1)
        return cl.astype(np.float64)
    mat = me.materials[0] if me.materials else None; img = None
    if mat and mat.use_nodes:
        for nd in mat.node_tree.nodes:
            if nd.type == 'TEX_IMAGE' and nd.image: img = nd.image; break
    C = np.full((n, 3), 0.5)
    if img is not None and me.uv_layers:
        w, h = img.size; px = np.array(img.pixels[:]).reshape(h, w, 4)
        uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi)
        x = np.clip((uv[:, 0] * w).astype(int), 0, w - 1); y = np.clip((uv[:, 1] * h).astype(int), 0, h - 1)
        acc = np.zeros((n, 3)); np.add.at(acc, vi, px[y, x, :3]); cnt = np.bincount(vi, minlength=n)[:, None]; C = acc / np.maximum(cnt, 1)
    return C
C = cols()
V = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3).astype(np.float64)
# the game's frame: Blender (x, y, z) -> (x, z, -y)
G = np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1)
for ax, deg in P.get('rot', []):
    t = math.radians(deg); c, s = math.cos(t), math.sin(t); i = 'XYZ'.index(ax); j, k = (i + 1) % 3, (i + 2) % 3
    a_, b_ = G[:, j].copy(), G[:, k].copy(); G[:, j] = c * a_ - s * b_; G[:, k] = s * a_ + c * b_
sa = 'XYZ'.index(P.get('sizeAxis', 'Y'))
G *= P['len'] / np.ptp(G[:, sa])
mn, mx = G.min(0), G.max(0); mode = P.get('origin', 'centre')
if mode == 'top': o = np.array([(mn[0] + mx[0]) / 2, mx[1], (mn[2] + mx[2]) / 2])
elif mode == 'base': o = np.array([(mn[0] + mx[0]) / 2, mn[1], (mn[2] + mx[2]) / 2])
elif mode == 'grip':
    gy = mn[1] + P.get('gripf', 0.1) * (mx[1] - mn[1]); band = np.abs(G[:, 1] - gy) < 0.01 * (mx[1] - mn[1]) + 0.003
    o = np.array([np.median(G[band, 0]), gy, np.median(G[band, 2])])
else: o = (mn + mx) / 2
G -= o
# back to Blender's frame for the bake (the game's (x, y, z) stored as Blender (x, -z, y): exported back the same way)
me.vertices.foreach_set('co', np.stack([G[:, 0], -G[:, 2], G[:, 1]], 1).astype(np.float32).ravel()); me.update()
if P.get('move'):   # ([[x', y', z'] expressions of x, y, z (the game's frame, metres from the origin), az (degrees round the up axis from the front) ...], one after another: flaps drawn up into a rim, points made smaller; `cut` still speaks of the points as they were)
    G0 = G.copy()
    for ex in P['move']:
        v_ = {'np': np, 'x': G[:, 0], 'y': G[:, 1], 'z': G[:, 2], 'az': np.degrees(np.arctan2(G[:, 0], G[:, 2]))}; G = np.stack([np.broadcast_to(eval(e_, v_), len(G)) for e_ in ex], 1)
    me.vertices.foreach_set('co', np.stack([G[:, 0], -G[:, 2], G[:, 1]], 1).astype(np.float32).ravel()); me.update(); print('moved', G.min(0), G.max(0))
# drop small islands; the shell (a cape's outer sheet)
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
OI = bm.verts.layers.int.new('oi')
for v in bm.verts: v[OI] = v.index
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
kill = [v for c in isl[1:] if len(c) < P.get('keep', 0.03) * len(isl[0]) for v in c]
if P.get('cut'):   # (an expression of x, y, z - the game's frame, metres from the origin - and the normal nx, ny, nz: the points it is true for go: a floor TRELLIS closed a cap with, a hem too long)
    bm.normal_update(); g_ = np.array([v.co for v in bm.verts]) if not P.get('move') else np.stack([G0[:, 0], -G0[:, 2], G0[:, 1]], 1); n_ = np.array([v.normal for v in bm.verts]); q_ = eval(P['cut'], {'np': np, 'x': g_[:, 0], 'y': g_[:, 2], 'z': -g_[:, 1], 'nx': n_[:, 0], 'ny': n_[:, 2], 'nz': -n_[:, 1]}); k_ = set(np.where(q_)[0].tolist()); print('cut', len(k_)); kill = list({v.index: v for v in kill + [v for v in bm.verts if v.index in k_]}.values())
print('islands', [len(c) for c in isl[:8]], 'removing', len(kill))
bmesh.ops.delete(bm, geom=kill, context='VERTS')
# a mesh TRELLIS turned inside out (signed volume < 0: the hammer) breaks the voxel remesh (the inside is taken for outside): faces reversed
bm.faces.ensure_lookup_table()
_vol = sum(f.verts[0].co.dot(f.verts[1].co.cross(f.verts[2].co)) for f in bm.faces if len(f.verts) == 3) / 6
print('signed volume', _vol)
if _vol < 0 and P.get('flip', not ('shell' in P or 'sheet' in P)): bmesh.ops.reverse_faces(bm, faces=bm.faces[:]); print('faces reversed')
def shell_bm(bm, lim):
    # a cape's outer sheet: the faces facing back (game normal z = -Blender normal y < lim), then the biggest connected piece
    bm.faces.ensure_lookup_table(); bm.normal_update()
    gone = [f for f in bm.faces if -f.normal.y >= lim]
    print('shell: removing faces', len(gone), 'of', len(bm.faces))
    bmesh.ops.delete(bm, geom=gone, context='FACES_ONLY')
    loose = [v for v in bm.verts if not v.link_faces]; bmesh.ops.delete(bm, geom=loose, context='VERTS')
    bm.verts.ensure_lookup_table(); seen = set(); isl = []
    for v in bm.verts:
        if v.index in seen: continue
        st = [v]; comp = []; seen.add(v.index)
        while st:
            x = st.pop(); comp.append(x)
            for f in x.link_faces:
                for y in f.verts:
                    if y.index not in seen: seen.add(y.index); st.append(y)
        isl.append(comp)
    isl.sort(key=len, reverse=True)
    bmesh.ops.delete(bm, geom=[v for c in isl[1:] for v in c], context='VERTS')
if 'shell' in P and not P.get('remesh'):
    shell_bm(bm, P['shell'])
bm.verts.ensure_lookup_table(); idx = np.array([v[OI] for v in bm.verts], np.int64)
bm.to_mesh(me); bm.free()
if 'oi' in me.attributes: me.attributes.remove(me.attributes['oi'])
# the colours of the points kept (the deletes renumbered them; 'oi' carried the first numbers)
V2 = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V2); V2 = V2.reshape(-1, 3)
C = C[idx]
lum = C @ np.array([0.2126, 0.7152, 0.0722])
gain = P.get('gain') or min(4.0, max(1.0, P.get('bright', 0.32) / max(np.percentile(lum, 85), 1e-4)))
C = np.clip(C * gain, 0, 1)
if P.get('sat', 1.0) != 1.0:
    l = (C @ np.array([0.2126, 0.7152, 0.0722]))[:, None]; C = np.clip(l + (C - l) * P['sat'], 0, 1)
print('gain', gain, 'verts', len(V2), 'bbox', V2.min(0), V2.max(0))
if P.get('ember'):   # ([up, radius]: a cracked ember round the axis there, which the image-to-3D left pale: its crust charred, its cracks glowing by their depth under the crust)
    uy, er = P['ember']; Rl = V2 - np.array([0, 0, uy]); rr = np.linalg.norm(Rl, axis=1); em = rr < er; d_ = Rl[em] / rr[em][:, None]; r_ = rr[em]
    ti = np.clip(((d_[:, 2] + 1) * 6).astype(int), 0, 11); pi = np.clip(((np.arctan2(d_[:, 1], d_[:, 0]) / np.pi + 1) * 12).astype(int), 0, 23); R_ = np.zeros((12, 24)); np.maximum.at(R_, (ti, pi), r_)
    for _ in range(2): R_ = np.maximum(R_, 0.97 * np.maximum.reduce([np.roll(R_, 1, 1), np.roll(R_, -1, 1), np.vstack([R_[1:], R_[-1:]]), np.vstack([R_[:1], R_[:-1]])]))
    dep = np.clip((R_[ti, pi] - r_) / er, 0, 1); g_ = np.clip((dep - P.get('crack', 0.12)) / 0.12, 0, 1)[:, None]; rg = np.random.default_rng(3); cr = 0.022 * (0.7 + 0.6 * rg.random(len(r_)))[:, None] * np.array([1, 0.62, 0.44])
    C[em] = cr * (1 - g_) + np.array([0.95, 0.30, 0.035]) * g_; print('ember points', int(em.sum()), 'glowing', float((g_ > 0.5).mean()))
for a in list(me.color_attributes): me.color_attributes.remove(a)
ca = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.c_[C, np.ones(len(C))].astype(np.float32).ravel())
me.update()
def decimate(ob, target):
    # in steps (one collapse from tens of millions of faces to thousands stalls far short of the target)
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    stuck = 0
    for _ in range(12):
        nf = len(ob.data.polygons)
        if nf <= target * 1.05: break
        if stuck:
            # (a collapse that no longer takes: flat runs merged first (a blade, a shield's face), then collapsed again)
            md = ob.modifiers.new('dis', 'DECIMATE'); md.decimate_type = 'DISSOLVE'; md.angle_limit = math.radians(2 + 3 * stuck)
            bpy.ops.object.modifier_apply(modifier='dis')
            bm_ = bmesh.new(); bm_.from_mesh(ob.data); bmesh.ops.triangulate(bm_, faces=bm_.faces); bm_.to_mesh(ob.data); bm_.free()
        md = ob.modifiers.new('dec', 'DECIMATE'); md.ratio = max(target / len(ob.data.polygons), 0.08); md.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier='dec')
        n2 = len(ob.data.polygons); print('decimated', nf, '->', n2)
        stuck = stuck + 1 if n2 > nf * 0.9 else 0
# the bake's source at most HI faces (the raw models run to tens of millions)
# (the raw model's own uvs pin its island edges: the collapse stalls on them, and the bake makes new ones anyway)
while len(me.uv_layers): me.uv_layers.remove(me.uv_layers[0])
# (and its split normals and sharp edges: the collapse keeps those too)
for a_ in [a_.name for a_ in me.attributes if not a_.name.startswith('.') and a_.name not in ('position', 'col')]:
    try: me.attributes.remove(me.attributes[a_])
    except Exception as e: print('attr', a_, e)
try:
    bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); bpy.context.view_layer.objects.active = hi
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
except Exception as e: print('split normals', e)
print('attributes left', [a_.name for a_ in me.attributes])
bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=P.get('merge', 0.0004)); bm.to_mesh(me); bm.free()
decimate(hi, P.get('hi', 1500000))
# the bake material: the colours as emission
mh = bpy.data.materials.new('hiE'); mh.use_nodes = True; nt = mh.node_tree; nt.nodes.clear()
oo = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission'); at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'col'
nt.links.new(at.outputs['Color'], em.inputs['Color']); nt.links.new(em.outputs[0], oo.inputs['Surface'])
if P.get('project'):
    # the picture itself projected onto the front (a flat piece seen square-on: a shield's face; the model's own colours of a thin
    # face are a blur of front and back): its object's box in the picture (the backdrop told by the corners' colour) laid over
    # the mesh's x / up box; faces turned to the front take it, fading out over normal z 0.25..0.55
    pim = bpy.data.images.load(P['project']); pim.colorspace_settings.name = 'sRGB'
    pw_, ph_ = pim.size; px_ = np.array(pim.pixels[:], np.float32).reshape(ph_, pw_, 4)[:, :, :3]
    # the backdrop: a plane per channel fitted to the picture's 12-texel frame (studio backdrops shade across); the object's box
    # from the texels off it, by percentiles (a stray speck or the cast shadow doesn't stretch it)
    yy_, xx_ = np.mgrid[0:ph_, 0:pw_]; fr = np.zeros((ph_, pw_), bool); fr[:12] = fr[-12:] = True; fr[:, :12] = fr[:, -12:] = True
    A_ = np.stack([xx_[fr] / pw_, yy_[fr] / ph_, np.ones(fr.sum())], 1); bgp = np.linalg.lstsq(A_, px_[fr], rcond=None)[0]
    bgi = (np.stack([xx_ / pw_, yy_ / ph_, np.ones_like(xx_, dtype=np.float64)], 2) @ bgp).astype(np.float32)
    off = np.abs(px_ - bgi).max(2); fg = off > P.get('projBg', 0.12)
    ys_, xs_ = np.where(fg)
    iu0, iu1 = np.percentile(xs_, 0.3) / pw_, (np.percentile(xs_, 99.7) + 1) / pw_
    iv0, iv1 = np.percentile(ys_, P.get('projShadow', 0.3)) / ph_, (np.percentile(ys_, 99.7) + 1) / ph_   # (rows bottom-up in Blender)
    mn3, mx3 = V2.min(0), V2.max(0)   # Blender frame: x across, z up
    print('project', P['project'], 'box in picture', iu0, iu1, iv0, iv1)
    tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'], sp.inputs[0])
    def mad(inp, a_, b_):
        m_ = nt.nodes.new('ShaderNodeMath'); m_.operation = 'MULTIPLY_ADD'; nt.links.new(inp, m_.inputs[0]); m_.inputs[1].default_value = a_; m_.inputs[2].default_value = b_; return m_.outputs[0]
    su = (iu1 - iu0) / (mx3[0] - mn3[0]); sv = (iv1 - iv0) / (mx3[2] - mn3[2])
    bk = bool(P.get('projBack'))   # (a picture of the piece's back, as a cape's: mirrored, onto the faces turned back)
    cm = nt.nodes.new('ShaderNodeCombineXYZ')
    nt.links.new(mad(sp.outputs['X'], -su, iu1 + mn3[0] * su) if bk else mad(sp.outputs['X'], su, iu0 - mn3[0] * su), cm.inputs['X']); nt.links.new(mad(sp.outputs['Z'], sv, iv0 - mn3[2] * sv), cm.inputs['Y'])
    ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = pim; ti.extension = 'EXTEND'; ti.interpolation = 'Cubic'; nt.links.new(cm.outputs[0], ti.inputs['Vector'])
    # the facing: the object-space normal's -y (the game's z), (n - 0.25) / 0.3 clamped
    gn = nt.nodes.new('ShaderNodeNewGeometry'); vt = nt.nodes.new('ShaderNodeVectorTransform'); vt.vector_type = 'NORMAL'; vt.convert_from = 'WORLD'; vt.convert_to = 'OBJECT'
    nt.links.new(gn.outputs['Normal'], vt.inputs[0]); sn = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(vt.outputs[0], sn.inputs[0])
    fac = mad(sn.outputs['Y'], (1 if bk else -1) / 0.3, -0.25 / 0.3); cl_ = nt.nodes.new('ShaderNodeClamp'); nt.links.new(fac, cl_.inputs['Value'])
    mx_ = nt.nodes.new('ShaderNodeMix'); mx_.data_type = 'RGBA'
    nt.links.new(cl_.outputs[0], mx_.inputs['Factor']); nt.links.new(at.outputs['Color'], mx_.inputs[6]); nt.links.new(ti.outputs['Color'], mx_.inputs[7])
    nt.links.new(mx_.outputs[2], em.inputs['Color'])
me.materials.clear(); me.materials.append(mh)
# ---- the low copy
bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); bpy.context.view_layer.objects.active = hi
bpy.ops.object.shade_smooth()
lo = hi.copy(); lo.data = me.copy(); lo.name = 'lo'; bpy.context.scene.collection.objects.link(lo)
bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo
bm = bmesh.new(); bm.from_mesh(lo.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=P.get('merge', 0.0005)); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(lo.data); bm.free()
TR = P.get('tris', 6000)
if P.get('sheet'):
    # a cape: a clean sheet laid over the model's back. A grid across x and height, each point cast from behind onto the model
    # (the first surface it meets: the cloak's outside), the cells whose four corners all land kept. TRELLIS's cloth is a thick
    # closed shell with folds; a normal-based cut leaves holes, and the collapse tears it.
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    bm = bmesh.new(); bm.from_mesh(me); tree = BVHTree.FromBMesh(bm); bm.free()
    nx, nz = P['sheet']; mn3, mx3 = V2.min(0), V2.max(0)
    xs = np.linspace(mn3[0] + 0.002, mx3[0] - 0.002, nx); zs = np.linspace(mx3[2] - 0.002, mn3[2] + 0.002, nz)
    G = np.full((nz, nx), -1, np.int64); pts = []
    for j, z in enumerate(zs):
        for i, x in enumerate(xs):
            hit = tree.ray_cast(Vector((x, mx3[1] + 0.2, z)), Vector((0, -1, 0)))
            if hit[0] is not None: G[j, i] = len(pts); pts.append(tuple(hit[0]))
    # clean edges: each row keeps the cells between its outermost hits, those bounds smoothed down the height (a median over 9
    # rows) so the sides fall in a line, not a staircase; then cells at each end whose corners differ in depth by more than
    # `sheetSlope` x the cell (rays grazing the wrap round the sides) are trimmed inward; the top `sheetTop` metres go (the
    # collar's inside); cells inside a row keep their folds
    # the sheet may come forward round the sides only `sheetWrap` metres past its row's middle (the cloak's wrap round the
    # body's sides would stand out from the back in steps, and clip the arms); then each column's depth is smoothed
    pts = [list(p_) for p_ in pts]
    for j in range(nz):
        row = [G[j, i] for i in range(nx) if G[j, i] >= 0]
        if not row: continue
        ym = np.median([pts[k][1] for k in row])
        for k in row: pts[k][1] = max(pts[k][1], ym - P.get('sheetWrap', 0.04))
    for i in range(nx):
        col = [G[j, i] for j in range(nz) if G[j, i] >= 0]
        if len(col) < 5: continue
        ys0 = np.array([pts[k][1] for k in col]); ker = np.ones(5) / 5; sm = np.convolve(np.pad(ys0, 2, mode='edge'), ker, 'valid')
        for k, v in zip(col, sm): pts[k][1] = float(v)
    pts = [tuple(p_) for p_ in pts]
    Y_ = np.array([p_[1] for p_ in pts]) if pts else np.zeros(0); cell = (xs[1] - xs[0])
    full = np.zeros((nz - 1, nx - 1), bool); steep = np.zeros((nz - 1, nx - 1), bool)
    for j in range(nz - 1):
        for i in range(nx - 1):
            q_ = [G[j, i], G[j, i + 1], G[j + 1, i + 1], G[j + 1, i]]
            if min(q_) >= 0 and zs[j] < mx3[2] - P.get('sheetTop', 0.03):
                full[j, i] = True; steep[j, i] = np.ptp(Y_[q_]) > P.get('sheetSlope', 2.5) * cell
    lo_ = np.full(nz - 1, -1); hi_ = np.full(nz - 1, -2)
    for j in range(nz - 1):
        w_ = np.where(full[j])[0]
        if len(w_): lo_[j], hi_[j] = w_.min(), w_.max()
    has = hi_ >= lo_; ok = np.zeros_like(full)
    for j in range(nz - 1):
        if not has[j]: continue
        w_ = [k for k in range(max(0, j - 4), min(nz - 1, j + 5)) if has[k]]
        a1, b1 = int(np.median(lo_[w_])), int(np.median(hi_[w_]))
        for _ in range(4):
            if a1 < b1 and (steep[j, a1] or not full[j, a1]): a1 += 1
            if b1 > a1 and (steep[j, b1] or not full[j, b1]): b1 -= 1
        ok[j, a1:b1 + 1] = full[j, a1:b1 + 1]
    faces = []
    for j in range(nz - 1):
        for i in range(nx - 1):
            if ok[j, i]: faces.append((G[j, i], G[j + 1, i], G[j + 1, i + 1], G[j, i + 1]))
    used = sorted(set(k for f in faces for k in f)); rm_ = {k: n for n, k in enumerate(used)}
    gm = bpy.data.meshes.new('sheet'); gm.from_pydata([pts[k] for k in used], [], [tuple(rm_[k] for k in f) for f in faces]); gm.update()
    lo.data = gm; print('sheet', nx, nz, 'points', len(used), 'quads', len(faces))
    bm = bmesh.new(); bm.from_mesh(lo.data); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(lo.data); bm.free()
    TR = max(TR, len(lo.data.polygons))
elif P.get('remesh'):
    # a clean watertight copy first (voxels of this size, metres): the raw surface's collapse stalls (thin blades, folds)
    decimate(lo, 300000)
    if P.get('solid'):
        # thin sheets (a shield's painted face, cloth) thickened first, or the voxels lose them
        md = lo.modifiers.new('so', 'SOLIDIFY'); md.thickness = P['solid']; md.offset = 0; bpy.ops.object.modifier_apply(modifier='so')
    md = lo.modifiers.new('rm', 'REMESH'); md.mode = 'VOXEL'; md.voxel_size = P['remesh']; md.adaptivity = 0
    bpy.ops.object.modifier_apply(modifier='rm'); print('remeshed', len(lo.data.polygons))
    bm = bmesh.new(); bm.from_mesh(lo.data); bmesh.ops.triangulate(bm, faces=bm.faces)
    if 'shell' in P: shell_bm(bm, P['shell'])   # (a cape: the clean surface's back sheet)
    bm.to_mesh(lo.data); bm.free()
decimate(lo, TR)
bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo
for a in list(lo.data.color_attributes): lo.data.color_attributes.remove(a)
try: bpy.ops.object.shade_smooth_by_angle(angle=math.radians(P.get('smoothAngle', 60)))
except Exception as e: print('smooth', e); bpy.ops.object.shade_smooth()
print('lo faces', len(lo.data.polygons))
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(P.get('uvAngle', 66)), island_margin=0.003, area_weight=0.0)
bpy.ops.object.mode_set(mode='OBJECT')
if P.get('uvChart'):   # (n: fur, bones and feathers, which smart_project cuts to confetti: laid out in big pieces of at least n faces, each seen along one of 14 ways; stage2.py's `charts`, by the surface smoothed `uvSmooth` times)
    src_ = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'stage2.py'), encoding='utf8').read(); i_ = src_.index('def charts(lm, least):'); lm = lo.data; Ls = np.empty(len(lm.vertices) * 3, np.float32); lm.vertices.foreach_get('co', Ls); Ls = Ls.reshape(-1, 3).astype(float); ev = np.empty(len(lm.edges) * 2, np.int64); lm.edges.foreach_get('vertices', ev); ev = ev.reshape(-1, 2)
    for _ in range(P.get('uvSmooth', 4)): acc = np.zeros_like(Ls); cnt = np.zeros(len(Ls)); np.add.at(acc, ev[:, 0], Ls[ev[:, 1]]); np.add.at(acc, ev[:, 1], Ls[ev[:, 0]]); np.add.at(cnt, ev.ravel(), 1); Ls = Ls * 0.5 + 0.5 * acc / np.maximum(cnt, 1)[:, None]
    exec(src_[i_:src_.index("\nbpy.ops", i_)]); charts(lm, P['uvChart']); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale()
else: bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.uv.pack_islands(rotate=True, margin=0.003)
bpy.ops.object.mode_set(mode='OBJECT')
RES = P.get('res', 1024)
img = bpy.data.images.new(name + '_col', RES, RES); img.colorspace_settings.name = 'sRGB'
nim = bpy.data.images.new(name + '_nrm', RES, RES); nim.colorspace_settings.name = 'Non-Color'
ml = bpy.data.materials.new('loM'); ml.use_nodes = True; nt2 = ml.node_tree
t1 = nt2.nodes.new('ShaderNodeTexImage'); t1.image = img; t2 = nt2.nodes.new('ShaderNodeTexImage'); t2.image = nim
lo.data.materials.clear(); lo.data.materials.append(ml)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'
try:
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
    for d_ in pr.devices: d_.use = True
    sc.cycles.device = 'GPU'
except Exception as e: print('gpu', e)
sc.cycles.samples = 4
size = float(np.ptp(V2, 0).max()); cage = P.get('cage', 0.012 * size)
bk = sc.render.bake; bk.use_selected_to_active = True; bk.cage_extrusion = cage; bk.max_ray_distance = cage * 3; bk.margin = 8
bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo
nt2.nodes.active = t1; bpy.ops.object.bake(type='EMIT')
img.filepath_raw = os.path.join(outd, name + '_col.png'); img.file_format = 'PNG'; img.save()
nt2.nodes.active = t2; bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT')
nim.filepath_raw = os.path.join(outd, name + '_nrm.png'); nim.file_format = 'PNG'; nim.save()
# steel by colour (texels the bake left empty: not steel)
px = np.array(img.pixels[:]).reshape(-1, 4); rgb = px[:, :3]
mxc = rgb.max(1); mnc = rgb.min(1); sat = (mxc - mnc) / np.maximum(mxc, 1e-4)
ms = P.get('metalSat', 0.22)
m = np.clip((ms - sat) / 0.10, 0, 1) * np.clip((mxc - 0.06) / 0.10, 0, 1)
br = np.zeros(len(px))
if P.get('brass'):   # ([least saturation, least brightness, most brightness]: warm metal of its own colour: metal in the map, no tier tint (R 0))
    br = np.clip((sat - P['brass'][0]) / 0.06, 0, 1) * np.clip((mxc - P['brass'][1]) / 0.05, 0, 1) * (rgb[:, 0] > rgb[:, 2] * 1.25) * (mxc < P['brass'][2] if len(P['brass']) > 2 else 1); print('brass share', float((br > 0.5).mean()))
q = np.zeros_like(px); q[:, 0] = 1 - br; q[:, 1] = 0.75 - 0.4 * np.maximum(m, br); q[:, 2] = np.maximum(m, 0.9 * br); q[:, 3] = 1
mr = bpy.data.images.new(name + '_mr', RES, RES); mr.colorspace_settings.name = 'Non-Color'
mr.pixels[:] = q.ravel(); mr.filepath_raw = os.path.join(outd, name + '_mr.png'); mr.file_format = 'PNG'; mr.save()
print('metal share', float((m > 0.5).mean()))
# ---- export the low mesh in the game's frame, split by corner normal and uv
lm = lo.data; lm.update()
pos = np.empty(len(lm.vertices) * 3, np.float32); lm.vertices.foreach_get('co', pos); pos = pos.reshape(-1, 3)
cn = np.array([c.vector for c in lm.corner_normals]) if hasattr(lm, 'corner_normals') else np.array([l.normal for l in lm.loops])
uvd = np.empty(len(lm.loops) * 2, np.float32); lm.uv_layers.active.data.foreach_get('uv', uvd); uvd = uvd.reshape(-1, 2)
lv = np.empty(len(lm.loops), np.int64); lm.loops.foreach_get('vertex_index', lv)
verts = {}; PP, NN, UU, II = [], [], [], []
for poly in lm.polygons:
    for li in poly.loop_indices:
        vi = int(lv[li]); nrm = cn[li]; u = uvd[li]
        key = (vi, int(round(nrm[0] * 30)), int(round(nrm[1] * 30)), int(round(nrm[2] * 30)), int(round(u[0] * 8192)), int(round(u[1] * 8192)))
        if key not in verts:
            verts[key] = len(PP); p = pos[vi]
            PP.append([float(p[0]), float(p[2]), float(-p[1])]); NN.append([float(nrm[0]), float(nrm[2]), float(-nrm[1])]); UU.append([float(u[0]), float(u[1])])
        II.append(verts[key])
json.dump({'pos': PP, 'nrm': NN, 'uv': UU, 'idx': II}, open(os.path.join(outd, name + '_lo.json'), 'w'))
print('done tris', len(II) // 3, 'verts', len(PP)); log.close()
