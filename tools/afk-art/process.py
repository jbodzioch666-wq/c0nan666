# Blender -b -P process.py -- in.glb out.json params_json
# Import an image-to-3D glb, orient it (PCA), scale to real size, decimate to N triangles keeping vertex colours,
# pack positions/normals/colours/indices the AFK way and write JSON {box,p,n,c,i,i32?,grip,len,tris}.
import bpy, bmesh, sys, json, base64, math
import numpy as np
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:]
src, out, P = argv[0], argv[1], json.loads(argv[2])
log = open(out + '.log', 'w'); sys.stdout = log; sys.stderr = log

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in bpy.context.scene.objects: o.select_set(False)
for o in objs: o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
if len(objs) > 1: bpy.ops.object.join()
ob = bpy.context.view_layer.objects.active
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
me = ob.data
print('verts', len(me.vertices), 'faces', len(me.polygons), 'attrs', [a.name for a in me.attributes])

# vertex colours -> a point colour attribute named 'col'
def get_cols(me):
    ca = None
    for a in me.color_attributes: ca = a; break
    n = len(me.vertices)
    if ca is None:
        # try texture: sample base colour image by uv
        mat = me.materials[0] if me.materials else None
        img = None
        if mat and mat.use_nodes:
            for nd in mat.node_tree.nodes:
                if nd.type == 'TEX_IMAGE' and nd.image: img = nd.image; break
        cols = np.full((n, 3), 0.5)
        if img is not None and me.uv_layers:
            w, h = img.size; px = np.array(img.pixels[:]).reshape(h, w, 4)
            uv = me.uv_layers.active.data
            acc = np.zeros((n, 3)); cnt = np.zeros(n)
            for l in me.loops:
                u, v = uv[l.index].uv
                x = min(w - 1, max(0, int(u * w))); y = min(h - 1, max(0, int(v * h)))
                acc[l.vertex_index] += px[y, x, :3]; cnt[l.vertex_index] += 1
            cols = acc / np.maximum(cnt, 1)[:, None]
            print('colours from texture', img.name)
        return cols   # linear
    d = np.array([c.color for c in ca.data])[:, :3]
    if ca.domain == 'CORNER':
        acc = np.zeros((n, 3)); cnt = np.zeros(n)
        vi = np.array([l.vertex_index for l in me.loops])
        np.add.at(acc, vi, d); np.add.at(cnt, vi, 1)
        d = acc / np.maximum(cnt, 1)[:, None]
    print('colours from attribute', ca.name, ca.domain, ca.data_type)
    return d

V = np.array([v.co for v in me.vertices])
C = get_cols(me)

# drop small floating pieces: keep components with >= keep fraction of verts
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
seen = np.zeros(len(bm.verts), bool); comps = []
for v in bm.verts:
    if seen[v.index]: continue
    st = [v]; seen[v.index] = True; comp = []
    while st:
        x = st.pop(); comp.append(x.index)
        for e in x.link_edges:
            y = e.other_vert(x)
            if not seen[y.index]: seen[y.index] = True; st.append(y)
    comps.append(comp)
comps.sort(key=len, reverse=True)
keepf = P.get('keep', 0.03)
drop = [i for c in comps if len(c) < keepf * len(comps[0]) for i in c]
print('components', [len(c) for c in comps[:8]], 'drop', len(drop))
if drop:
    dv = set(drop)
    bmesh.ops.delete(bm, geom=[bm.verts[i] for i in sorted(dv)], context='VERTS')
    keepmask = np.ones(len(V), bool); keepmask[list(dv)] = False
    V = V[keepmask]; C = C[keepmask]
bm.to_mesh(me); bm.free()
assert len(me.vertices) == len(V)

# orientation: PCA axes sorted by spread -> (A0, A1, A2) mapped to target axes by P['axes'] e.g. 'YZX' (tools: longest Y, then Z, then X)
mu = V.mean(0); X = V - mu
w, E = np.linalg.eigh(np.cov(X.T)); order = np.argsort(w)[::-1]; E = E[:, order]
if P.get('pca', True):
    axes = P.get('axes', 'YZX')
    R = np.zeros((3, 3))
    for k, ax in enumerate(axes): R['XYZ'.index(ax)] = E[:, k]
    if np.linalg.det(R) < 0: R['XYZ'.index(axes[2])] *= -1
    Y = X @ R.T
else:
    # glTF import is z-up in Blender: back to y-up (x, z, -y)
    Y = np.stack([X[:, 0], X[:, 2], -X[:, 1]], 1)
# auto sign: the end with the larger cross-section spread is +Y (head) for tools
def flip(Y, a):
    Y = Y.copy(); Y[:, a] *= -1; b = (a + 1) % 3; Y[:, b] *= -1; return Y   # keep handedness
if P.get('autoY', True):
    y = Y[:, 1]; lo, hi = np.percentile(y, 15), np.percentile(y, 85)
    def spread(m): return np.ptp(Y[m][:, 2]) + np.ptp(Y[m][:, 0]) if m.sum() > 3 else 0
    if (spread(y < lo) > spread(y > hi)) != (P.get('autoY') == 'inv'): Y = flip(Y, 1)
if P.get('autoZ', True):
    # the head's mass leans to +Z (axe blade, pick point...): the top 25% centroid in z vs the handle's
    y = Y[:, 1]; top = y > np.percentile(y, 75); bot = y < np.percentile(y, 40)
    if Y[top][:, 2].mean() - Y[bot][:, 2].mean() < 0: Y = flip(Y, 2)
for a in P.get('flip', []): Y = flip(Y, 'XYZ'.index(a))
for ax, deg in P.get('rot', []):
    t = math.radians(deg); c, s = math.cos(t), math.sin(t); i = 'XYZ'.index(ax); j, k = (i + 1) % 3, (i + 2) % 3
    a_, b_ = Y[:, j].copy(), Y[:, k].copy(); Y[:, j] = c * a_ - s * b_; Y[:, k] = s * a_ + c * b_

if P.get('faceBlue'):
    b = (C[:, 2] > C[:, 0] * 1.5) & (C[:, 2] > 0.05)
    if b.any():
        cdir = Y[b].mean(0) - Y.mean(0); t = math.atan2(cdir[0], cdir[2])   # rotate about Y so the runes face +Z
        c, s = math.cos(-t), math.sin(-t); x_, z_ = Y[:, 0].copy(), Y[:, 2].copy(); Y[:, 0] = c * x_ + s * z_; Y[:, 2] = -s * x_ + c * z_
        cdir = Y[b].mean(0) - Y.mean(0); t = math.atan2(cdir[1], cdir[2])   # then about X so they face +Z, not up or down
        c, s = math.cos(t), math.sin(t); y_, z_ = Y[:, 1].copy(), Y[:, 2].copy(); Y[:, 1] = c * y_ - s * z_; Y[:, 2] = s * y_ + c * z_
        print('faceBlue', Y[b].mean(0) - Y.mean(0))
# scale: the size along P['sizeAxis'] (default Y) -> P['len'] metres
sa = 'XYZ'.index(P.get('sizeAxis', 'Y'))
Y *= P['len'] / np.ptp(Y[:, sa])

# bend (aprons): z -= x^2 / (2R) so it wraps a body
if P.get('bend'):
    Rb = P['bend']; Y[:, 2] -= Y[:, 0] ** 2 / (2 * Rb)

# origin
mn, mx = Y.min(0), Y.max(0)
mode = P.get('origin', 'grip')
if mode == 'grip':
    gy = mn[1] + P.get('gripf', 0.12) * (mx[1] - mn[1])
    band = np.abs(Y[:, 1] - gy) < 0.02 * (mx[1] - mn[1]) + 0.004
    o = np.array([0.5 * (Y[band][:, 0].min() + Y[band][:, 0].max()), gy, 0.5 * (Y[band][:, 2].min() + Y[band][:, 2].max())])
elif mode == 'waist':   # top-front centre at P['waistf'] down from the top
    gy = mx[1] - P.get('waistf', 0.0) * (mx[1] - mn[1])
    band = np.abs(Y[:, 1] - gy) < 0.03 * (mx[1] - mn[1])
    o = np.array([0.5 * (mn[0] + mx[0]), gy, np.percentile(Y[band][:, 2], 50)])
elif mode == 'waistc':   # a wrap: top centre of the tube
    o = np.array([0.5 * (mn[0] + mx[0]), mx[1] - 0.03 * (mx[1] - mn[1]), 0.5 * (mn[2] + mx[2])])
elif mode == 'crown':   # inside the crown: under the top of the hat
    o = np.array([0.5 * (mn[0] + mx[0]), mx[1] - P.get('crownIn', 0.015), 0.5 * (mn[2] + mx[2])])
elif mode == 'base':    # standing object: foot centre on y = 0
    o = np.array([0.5 * (mn[0] + mx[0]), mn[1], 0.5 * (mn[2] + mx[2])])
else:   # centre
    o = 0.5 * (mn + mx)
Y -= o

# colours: linear -> gain so the mean brightness is reasonable, then sRGB
gain = P.get('gain', None)
lum = (C @ np.array([0.2126, 0.7152, 0.0722]))
if gain is None:
    m = np.percentile(lum, 85)
    gain = min(4.0, max(1.0, P.get('bright', 0.32) / max(m, 1e-4)))
C = np.clip(C * gain, 0, 1)
sat = P.get('sat', 1.0)
if sat != 1.0:
    l = (C @ np.array([0.2126, 0.7152, 0.0722]))[:, None]; C = np.clip(l + (C - l) * sat, 0, 1)
print('gain', gain)

for i, v in enumerate(me.vertices): v.co = Vector(Y[i])
# put colours in a point colour attribute so decimation interpolates them
for a in list(me.color_attributes): me.color_attributes.remove(a)
ca = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
ca.data.foreach_set('color', np.hstack([C, np.ones((len(C), 1))]).ravel().tolist())
me.update()

# clean: merge by distance, decimate
bm = bmesh.new(); bm.from_mesh(me)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=P.get('merge', 0.0008))
bmesh.ops.triangulate(bm, faces=bm.faces)
bm.to_mesh(me); bm.free()
tris0 = len(me.polygons)
target = P.get('tris', 3000)
if tris0 > target:
    md = ob.modifiers.new('dec', 'DECIMATE'); md.ratio = target / tris0; md.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='dec')
bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()
me = ob.data
# smooth normals with a split by angle (sharp iron edges)
try:
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(P.get('smoothAngle', 50)))
except Exception as e:
    print('smooth by angle', e); bpy.ops.object.shade_smooth()
me = ob.data
me.update()
# per-corner normals -> split verts where corner normals differ
ca = me.color_attributes['col']
cols = np.array([c.color for c in ca.data])[:, :3]
pos = np.array([v.co for v in me.vertices])
cn = np.array([cn.vector for cn in me.corner_normals]) if hasattr(me, 'corner_normals') else np.array([l.normal for l in me.loops])
verts = {}; P_, N_, C_, I_ = [], [], [], []
for poly in me.polygons:
    for li in poly.loop_indices:
        vi = me.loops[li].vertex_index; n = cn[li]
        key = (vi, int(round(n[0] * 20)), int(round(n[1] * 20)), int(round(n[2] * 20)))
        if key not in verts:
            verts[key] = len(P_); P_.append(pos[vi]); N_.append(n); C_.append(cols[vi])
        I_.append(verts[key])
P_ = np.array(P_); N_ = np.array(N_); C_ = np.array(C_); I_ = np.array(I_)
mn, mx = P_.min(0), P_.max(0); span = np.maximum(mx - mn, 1e-6)
q = np.round((P_ - mn) / span * 65535).astype(np.uint16)
nq = np.clip(np.round(N_ / np.maximum(np.linalg.norm(N_, axis=1), 1e-9)[:, None] * 127), -127, 127).astype(np.int8)
srgb = np.where(C_ <= 0.0031308, C_ * 12.92, 1.055 * np.power(np.clip(C_, 0, 1), 1 / 2.4) - 0.055)
cq = np.clip(np.round(srgb * 255), 0, 255).astype(np.uint8)
i32 = len(P_) > 65535
iq = I_.astype(np.uint32 if i32 else np.uint16)
b64 = lambda a: base64.b64encode(a.tobytes()).decode()
d = {'box': [round(float(x), 5) for x in list(mn) + list(mx)], 'p': b64(q), 'n': b64(nq), 'c': b64(cq), 'i': b64(iq)}
if i32: d['i32'] = True
d['tris'] = len(I_) // 3; d['verts'] = len(P_)
json.dump(d, open(out, 'w'))
print('done tris', d['tris'], 'verts', d['verts'], 'box', d['box'])
log.close()
