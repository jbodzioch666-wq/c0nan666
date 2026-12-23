# Depthcrawl AFK heroes, stage 2 (Blender 5.3, -b): the reference photo projected onto the model's front (where a ray from the front
# sees the surface and it faces the camera), the model's own colours elsewhere matched to the photo (per-channel gains on an x-z grid
# taken from the front), a low copy (decimated, unwrapped with the head given more texture), baked colour, normal and (metal) maps.
#   blender -b --factory-startup -P stage2.py -- outdir name faces [metal]
import bpy, sys, os, math, json
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]
outd, name, FACES = argv[0], argv[1], int(argv[2])
METAL = len(argv) > 3 and argv[3] == 'metal'
RES = int(os.environ.get('RES', '2048'))
log = open(os.path.join(outd, name + '_s2.log'), 'w'); sys.stdout = log; sys.stderr = log
bpy.ops.wm.open_mainfile(filepath=os.path.join(outd, name + '_s1.blend'))
hi = bpy.data.objects['hi']; me = hi.data
fit = json.load(open(os.path.join(outd, name + '_fit.json')))
K, TX, TY, PW, PH = fit['k'], fit['tx'], fit['ty'], fit['W'], fit['H']
n = len(me.vertices)
V = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3)
# (register.py bent the model to its picture and laid the picture on it by a field of small shifts: its points and that field)
REG = np.load(os.path.join(outd, name + '_front.npz')) if fit.get('reg') else None
def field(z, u, v, ch):
    f = z[ch]; q = float(z['Q']); a = np.clip((v + 0.5) / q - 0.5, 0, f.shape[0] - 1.001); b = np.clip((u + 0.5) / q - 0.5, 0, f.shape[1] - 1.001); i = a.astype(int); j = b.astype(int); a = a - i; b = b - j
    return (f[i, j] * (1 - b) + f[i, j + 1] * b) * (1 - a) + (f[i + 1, j] * (1 - b) + f[i + 1, j + 1] * b) * a
if REG is not None:
    V = np.load(os.path.join(outd, name + '_V.npy')).astype(np.float32); me.vertices.foreach_set('co', V.ravel()); me.update()
    if os.path.exists(os.path.join(outd, name + '_tusk.png')):   # (small tusks painted on the picture: raised off the lip, rounded)
        ti = bpy.data.images.load(os.path.join(outd, name + '_tusk.png')); ti.colorspace_settings.name = 'Non-Color'; tw, th = ti.size; TP = np.array(ti.pixels[:], np.float32).reshape(th, tw, 4)[::-1, :, 0]
        u_, v_ = V[:, 0] * K + TX, TY - V[:, 2] * K; u_, v_ = u_ + field(REG, u_, v_, 'fx'), v_ + field(REG, u_, v_, 'fy'); f_ = V[:, 1] < np.median(V[V[:, 2] > V[:, 2].max() * 0.86, 1])
        a_ = TP[np.clip(np.round(v_ * th / PH).astype(int), 0, th - 1), np.clip(np.round(u_ * tw / PW).astype(int), 0, tw - 1)] * f_
        V[:, 1] -= float(os.environ.get('TUSKH', '0.006')) * np.sqrt(np.clip(a_, 0, 1)); me.vertices.foreach_set('co', V.ravel()); me.update(); print('tusk points', int((a_ > 0.5).sum()))
# (HEADZ, the chin's height: 1.45 m on a 1.75 m body by default, scaled with a shorter body's height - set it from the grid for a
# race whose head is bigger for its height)
if 'HEADZ' not in os.environ: os.environ['HEADZ'] = '%.3f' % (1.45 * float(V[:, 2].max()) / 1.75)
N = np.empty(n * 3, np.float32); me.vertices.foreach_get('normal', N); N = N.reshape(-1, 3)
# the model's colours per vertex (linear)
ca = me.color_attributes[0]
cl = np.empty(len(ca.data) * 4, np.float32); ca.data.foreach_get('color', cl); cl = cl.reshape(-1, 4)[:, :3]
if ca.domain == 'CORNER':
    vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi)
    C = np.zeros((n, 3)); np.add.at(C, vi, cl); cnt = np.bincount(vi, minlength=n)[:, None]; C = C / np.maximum(cnt, 1)
else:
    C = cl.astype(np.float64)
# the photo (its pixels as stored: sRGB values, bottom row first)
ref = bpy.data.images.load(fit['ref']); ref.colorspace_settings.name = 'sRGB'
P = np.array(ref.pixels[:], np.float32).reshape(PH, PW, 4)[::-1, :, :3]
bg = np.array(fit['bg'], np.float32)
Pm = np.abs(P - bg).max(2) > 0.10
# the backdrop is what joins the photo's border through backdrop-coloured pixels (a flood from the edges): pale skin and
# eye whites inside the figure that happen to be near the backdrop's grey stay the figure's
if REG is not None:   # (the cut-out picture's own mask)
    M_ = REG['mask']; q_ = float(REG['Q']); Pm = M_[np.clip((np.arange(PH) / q_).astype(int), 0, M_.shape[0] - 1)][:, np.clip((np.arange(PW) / q_).astype(int), 0, M_.shape[1] - 1)]
bgc = ~Pm; out = np.zeros_like(bgc); out[0, :] = bgc[0, :]; out[-1, :] = bgc[-1, :]; out[:, 0] = bgc[:, 0]; out[:, -1] = bgc[:, -1]
for _ in range(0 if REG is not None else 4000):
    g = out.copy(); g[1:] |= out[:-1]; g[:-1] |= out[1:]; g[:, 1:] |= out[:, :-1]; g[:, :-1] |= out[:, 1:]; g &= bgc
    if (g == out).all(): break
    out = g
if REG is None: Pm = ~out
if os.environ.get('SILMASK') == '1':   # (the fitted model's silhouette from fit.py added: pale cloth near the backdrop's grey)
    sm = bpy.data.images.load(os.path.join(outd, name + '_silmask.png')); sm.colorspace_settings.name = 'Non-Color'
    S_ = np.array(sm.pixels[:], np.float32).reshape(PH, PW, 4)[::-1, :, 0] > 0.5; print('silmask adds', int((S_ & ~Pm).sum()), 'px'); Pm |= S_
Plin = np.where(P <= 0.04045, P / 12.92, ((P + 0.055) / 1.055) ** 2.4)
u = V[:, 0] * K + TX; v = TY - V[:, 2] * K
if REG is not None: u, v = u + field(REG, u, v, 'fx'), v + field(REG, u, v, 'fy')
hf = fit.get('head')
if hf:   # (the head's own fit, blended in over the 5 cm under the chin: the photo's eyes on the model's sockets)
    hw = np.clip((V[:, 2] - hf['z0'] + 0.06) / 0.05, 0, 1)
    u = u * (1 - hw) + (V[:, 0] * hf['k'] + hf['tx']) * hw; v = v * (1 - hw) + (hf['ty'] - V[:, 2] * hf['k']) * hw
ui = np.clip(np.round(u).astype(int), 0, PW - 1); vi_ = np.clip(np.round(v).astype(int), 0, PH - 1)
inimg = (u >= 0) & (u < PW) & (v >= 0) & (v < PH)
# seen from the front: the first surface a ray from -Y meets at this x, z is this point
dg = bpy.context.evaluated_depsgraph_get(); tree = BVHTree.FromObject(hi, dg)
vis = np.zeros(n, bool); d = Vector((0, 1, 0)); HFV = float(os.environ.get('HEADZ', '1.45')) + 0.02
for i in range(n):
    x, y, z = V[i]
    hit = tree.ray_cast(Vector((float(x), -3.0, float(z))), d)
    # (the face's hollows - eye sockets, under the brow and nose - are 1-3 cm behind what the ray meets first: still the face)
    fc = z > HFV and abs(x) < 0.09
    if hit[0] is not None and hit[0].y >= y - (0.045 if fc else 0.006): vis[i] = True
facing = np.clip((-N[:, 1] - 0.12) / 0.38, 0, 1)
# (the head: projected round to the cheeks and ears too - a stretched photo there matches better than the model's own colours)
HF = float(os.environ.get('HEADZ', '1.45'))
facing = np.where(V[:, 2] > HF, np.clip((-N[:, 1] + 0.35) / 0.4, 0, 1), facing)
facing = np.where((V[:, 2] > HF + 0.02) & (np.abs(V[:, 0]) < 0.09), 1.0, facing)   # the front of the face: all photo
er = Pm.copy()   # the photo's own edge (its background) is not projected: the mask eroded a little
for _ in range(3):
    e2 = er.copy(); e2[1:] &= er[:-1]; e2[:-1] &= er[1:]; e2[:, 1:] &= er[:, :-1]; e2[:, :-1] &= er[:, 1:]; er = e2
w = vis * facing * inimg * er[vi_, ui]
# the middle of the face takes the photo whatever the ray found (a crease under an eye or beside the nose hid points from the ray, and
# the model's own grey showed through there): the front half of the head, 5.5 cm either side of the middle, chin to brow
_hm = (V[:, 2] > HF + 0.02) & (np.abs(V[:, 0]) < 0.055)
if _hm.any():
    _yc = float(np.median(V[_hm, 1])); _top = float(V[:, 2].max())
    w = np.where(_hm & (V[:, 1] < _yc) & (V[:, 2] < _top - 0.09) & (N[:, 1] < 0.2) & inimg, 1.0, w)
print('verts', n, 'visible', int(vis.sum()), 'projected', int((w > 0.5).sum()))
# per-channel gains photo / model on a 2 cm grid over x, z from the well-seen points; filled outward, smoothed
G = 0.02; x0 = V[:, 0].min()
gx = np.clip(((V[:, 0] - x0) / G).astype(int), 0, None); gz = np.clip((V[:, 2] / G).astype(int), 0, None)
NX, NZ = gx.max() + 1, gz.max() + 1
good = w > 0.6
lr = np.log((Plin[vi_, ui] + 0.03) / (C + 0.03))
S = np.zeros((NX, NZ, 3)); Wt = np.zeros((NX, NZ))
np.add.at(S, (gx[good], gz[good]), lr[good]); np.add.at(Wt, (gx[good], gz[good]), 1)
have = Wt > 2; R = np.zeros((NX, NZ, 3)); R[have] = S[have] / Wt[have][:, None]
glob = np.median(lr[good], 0); print('global log gain', glob)
known = have.copy()
for it in range(400):
    if known.all(): break
    acc = np.zeros_like(R); c = np.zeros((NX, NZ))
    for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        acc += np.roll(np.roll(R * known[..., None], dx, 0), dz, 1); c += np.roll(np.roll(known, dx, 0), dz, 1)
    new = (~known) & (c > 0); R[new] = acc[new] / c[new][:, None]; known |= new
R[~known] = glob
for it in range(6):
    R = (R * 4 + np.roll(R, 1, 0) + np.roll(R, -1, 0) + np.roll(R, 1, 1) + np.roll(R, -1, 1)) / 8
R = 0.6 * R + 0.4 * glob
Fix = np.clip((C + 0.03) * np.exp(R[gx, gz]) - 0.03, 0, 1)
# the head's sides (cheeks, the beard round the jaw, under the brow) take the photo's colour of the nearest well-projected
# head points: the model's own colours there are grey and do not meet the photo
hd = V[:, 2] > HF + 0.01; yc = float(np.median(V[hd, 1])) if hd.any() else 0.0
src = np.where(hd & (w > 0.7))[0]; dst = np.where(hd & (w < 0.7) & (V[:, 2] < HF + 0.15) & (V[:, 1] < yc - 0.015))[0]
if len(src) and len(dst) and 'part' not in me.attributes:   # (not for a head made on its own, bust.py: photobake.py colours that, and half a million points here took 10 GB)
    PS = Plin[vi_[src], ui[src]]; VS = V[src]
    for c0_ in range(0, len(dst), 2000):
        dd = dst[c0_:c0_ + 2000]; D2 = ((V[dd][:, None, :] - VS[None, :, :]) ** 2).sum(2)
        kk = np.argpartition(D2, 8, axis=1)[:, :8]; dk = np.sqrt(np.take_along_axis(D2, kk, 1)); wk = 1 / (dk + 0.004)
        nc = (PS[kk] * wk[..., None]).sum(1) / wk.sum(1)[:, None]
        f = np.clip((0.06 - dk.min(1)) / 0.03, 0, 1)[:, None]
        Fix[dd] = Fix[dd] * (1 - f) + nc * f
    print('head fill', len(dst), 'from', len(src))
at = me.attributes.new('Fix', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.c_[Fix, np.ones(n)].astype(np.float32).ravel())
at2 = me.attributes.new('pw', 'FLOAT', 'POINT'); at2.data.foreach_set('value', w.astype(np.float32))
# the bake material: the photo where projected, the matched colours elsewhere (emission)
mh = bpy.data.materials.new('hiE'); mh.use_nodes = True; nt = mh.node_tree; nt.nodes.clear()
oo = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission')
fx = nt.nodes.new('ShaderNodeAttribute'); fx.attribute_name = 'Fix'
pw_ = nt.nodes.new('ShaderNodeAttribute'); pw_.attribute_name = 'pw'
tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'], sp.inputs[0])
def mad(inp, a, b):
    m = nt.nodes.new('ShaderNodeMath'); m.operation = 'MULTIPLY_ADD'; nt.links.new(inp, m.inputs[0]); m.inputs[1].default_value = a; m.inputs[2].default_value = b; return m.outputs[0]
if REG is not None:
    au = me.attributes.new('puv', 'FLOAT_VECTOR', 'POINT'); au.data.foreach_set('vector', np.stack([u / PW, 1 - v / PH, 0 * u], 1).astype(np.float32).ravel())
    pa = nt.nodes.new('ShaderNodeAttribute'); pa.attribute_name = 'puv'; ps = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(pa.outputs['Vector'], ps.inputs[0]); uu, vv = ps.outputs['X'], ps.outputs['Y']
else:
    uu = mad(sp.outputs['X'], K / PW, TX / PW)
    vv = mad(sp.outputs['Z'], K / PH, 1 - TY / PH)
cm = nt.nodes.new('ShaderNodeCombineXYZ'); nt.links.new(uu, cm.inputs['X']); nt.links.new(vv, cm.inputs['Y'])
tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = ref; tx.extension = 'EXTEND'; tx.interpolation = 'Cubic'; nt.links.new(cm.outputs[0], tx.inputs['Vector'])
mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'
nt.links.new(pw_.outputs['Fac'], mx.inputs['Factor']); nt.links.new(fx.outputs['Color'], mx.inputs[6]); nt.links.new(tx.outputs['Color'], mx.inputs[7])
nt.links.new(mx.outputs[2], em.inputs['Color']); nt.links.new(em.outputs[0], oo.inputs['Surface'])
me.materials.clear(); me.materials.append(mh)
# ---- the low copy
lo = hi.copy(); lo.data = me.copy(); lo.name = 'lo'; bpy.context.scene.collection.objects.link(lo)
bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo
import bmesh
def dec(ob, faces):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    m_ = ob.modifiers.new('dec', 'DECIMATE'); m_.ratio = min(1, faces / max(1, len(ob.data.polygons))); m_.use_collapse_triangulate = True
    want = int(os.environ.get('BUSTSKIN', '0')) if ob.name.startswith('bust_') else 0
    if want:   # (BUSTSKIN n: about n of the bust's triangles for its skin (red over blue past 2 in its own colours): strands and curls took nearly all, and the face came out in facets)
        ca_ = ob.data.color_attributes[0]; c_ = np.empty(len(ca_.data) * 4, np.float32); ca_.data.foreach_get('color', c_); c_ = c_.reshape(-1, 4); nv_ = len(ob.data.vertices)
        if ca_.domain == 'CORNER': vi_ = np.empty(len(ob.data.loops), np.int32); ob.data.loops.foreach_get('vertex_index', vi_); t_ = np.zeros((nv_, 4)); np.add.at(t_, vi_, c_); c_ = t_ / np.maximum(np.bincount(vi_, minlength=nv_), 1)[:, None]
        sk_ = ((c_[:, 0] > float(os.environ.get('BUSTRB', '2.0')) * c_[:, 2]) & (c_[:, 0] > 0.05)).astype(float); e_ = np.empty(len(ob.data.edges) * 2, np.int32); ob.data.edges.foreach_get('vertices', e_); e_ = e_.reshape(-1, 2); dg_ = np.maximum(np.bincount(e_.ravel(), minlength=nv_), 1)
        for _ in range(12): a_ = np.zeros(nv_); np.add.at(a_, e_[:, 0], sk_[e_[:, 1]]); np.add.at(a_, e_[:, 1], sk_[e_[:, 0]]); sk_ = 0.5 * sk_ + 0.5 * a_ / dg_
        g_ = ob.vertex_groups.new(name='dens'); lv_ = np.round((1 - np.clip(sk_ * 1.6 - 0.3, 0, 1)) * 10).astype(int)
        for q_ in range(11): g_.add(np.where(lv_ == q_)[0].tolist(), max(q_ / 10, 0.02), 'REPLACE')
        mk_ = ob.data.attributes.new('skn', 'FLOAT', 'POINT'); mk_.data.foreach_set('value', sk_.astype(np.float32)); m_.vertex_group = 'dens'; best_ = None
        for f_ in (0.3, 1, 3, 10, 30, 100, 300):
            m_.vertex_group_factor = f_; em_ = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; s_ = np.empty(len(em_.vertices), np.float32); em_.attributes['skn'].data.foreach_get('value', s_); p_ = np.empty(len(em_.polygons) * 3, np.int32); em_.loops.foreach_get('vertex_index', p_); k_ = int((s_[p_.reshape(-1, 3)].mean(1) > 0.5).sum()); print('skin factor', f_, 'triangles', k_, 'of', len(em_.polygons))
            if best_ is None or abs(k_ - want) < abs(best_[1] - want): best_ = (f_, k_)
            if k_ > want: break
        m_.vertex_group_factor = best_[0]
    bpy.ops.object.modifier_apply(modifier='dec')
    if want: ob.data.attributes.remove(ob.data.attributes['skn']); ob.vertex_groups.clear()
if 'part' in lo.data.attributes:   # (a head made on its own, bust.py: its share of the triangles (BUSTF) told apart, or its scales and strands would take most of the body's)
    BF = int(os.environ.get('BUSTF', '9000')); bu = lo.copy(); bu.name = 'bust_'; bu.data = lo.data.copy(); bpy.context.scene.collection.objects.link(bu)
    for ob_, k_, nf_ in ((lo, 1, FACES - BF), (bu, 0, BF)):
        bm = bmesh.new(); bm.from_mesh(ob_.data); L_ = bm.verts.layers.float['part']; bmesh.ops.delete(bm, geom=[v for v in bm.verts if (v[L_] > 0.5) == bool(k_)], context='VERTS'); bm.to_mesh(ob_.data); bm.free(); dec(ob_, nf_)
    if os.environ.get('BUSTLO'):   # (a low head made by itself - orc_head/lowhead.py: {V, F} in Blender's frame - in place of the bust's own decimation: the same head on every body)
        zl = np.load(os.environ['BUSTLO']); ml = bpy.data.meshes.new('bustlo'); ml.from_pydata(zl['V'].tolist(), [], zl['F'].tolist()); ml.materials.append(mh); ml.polygons.foreach_set('use_smooth', np.ones(len(ml.polygons), bool)); bu.data = ml
    print('body', len(lo.data.polygons), 'bust', len(bu.data.polygons)); bpy.ops.object.select_all(action='DESELECT'); bu.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo; bpy.ops.object.join()
else: dec(lo, FACES)
for a in list(lo.data.color_attributes): lo.data.color_attributes.remove(a)
for nm_ in ('pw', 'Fix', 'puv'):
    if nm_ in lo.data.attributes: lo.data.attributes.remove(lo.data.attributes[nm_])
# (points drawn together - a pressed-in hair tail - are one point: flat faces there made the bones' heat weights fail for the whole body)
bm = bmesh.new(); bm.from_mesh(lo.data); own_ = []; pl_ = bm.verts.layers.float.get('part')   # (the bust and the body each on its own: welded together, the paint and the weights could not tell hair from the plate it lies on)
if os.environ.get('BUSTLO'): own_ = set(map(tuple, np.load(os.environ['BUSTLO'])['V'].astype(np.float32).round(5).tolist()))   # (such a head is left as it was made)
bd_ = [v for v in bm.verts if not own_ or tuple(np.float32(v.co[:]).round(5).tolist()) not in own_]
for g_ in ([[v for v in bd_ if v[pl_] > 0.5], [v for v in bd_ if v[pl_] <= 0.5]] if pl_ else [bd_]): bmesh.ops.remove_doubles(bm, verts=g_, dist=0.0012)
bd_ = [v for v in bd_ if v.is_valid] if own_ else bm.verts; bmesh.ops.dissolve_degenerate(bm, edges=bm.edges if not own_ else list({e for v in bd_ for e in v.link_edges}), dist=0.0004)
if pl_: bm.verts.layers.float.remove(pl_)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(lo.data); bm.free()
bpy.ops.object.shade_smooth()
print('lo faces', len(lo.data.polygons), 'verts', len(lo.data.vertices))
# unwrapped with the head made bigger for the time of the unwrap: more texture there
lm = lo.data; nv = len(lm.vertices)
L0 = np.empty(nv * 3, np.float32); lm.vertices.foreach_get('co', L0); L0 = L0.reshape(-1, 3)
HZ = float(os.environ.get('HEADZ', '1.45'))
sz = 1 + float(os.environ.get('HEADK', '1.3')) * np.clip((L0[:, 2] - HZ) / 0.06, 0, 1)
up = L0[:, 2] > HZ + 0.06
c0 = np.array([0, float(np.median(L0[up, 1])) if up.any() else 0.0, HZ])
Ls = c0 + (L0 - c0) * sz[:, None]
Lf = Ls.copy()   # (the face island's points: never smoothed)
# (UVSMOOTH n: the unwrap made on a copy smoothed n times by its neighbours - a fuzzy wool robe with a ragged hem decimates to a
# surface so noisy that smart_project cut it into confetti: the Gnome Pyromancer's; 0, the default, as before)
for _it in range(int(os.environ.get('UVSMOOTH', '0'))):
    ev = np.empty(len(lm.edges) * 2, np.int64); lm.edges.foreach_get('vertices', ev); ev = ev.reshape(-1, 2)
    acc = np.zeros_like(Ls); cnt = np.zeros(nv, np.float32)
    np.add.at(acc, ev[:, 0], Ls[ev[:, 1]]); np.add.at(acc, ev[:, 1], Ls[ev[:, 0]]); np.add.at(cnt, ev[:, 0], 1); np.add.at(cnt, ev[:, 1], 1)
    Ls = Ls * 0.5 + 0.5 * acc / np.maximum(cnt, 1)[:, None]
lm.vertices.foreach_set('co', Ls.astype(np.float32).ravel()); lm.update()
def charts(lm, least):
    # (UVCHART n, for cloth with tatters and strands of hair, which smart_project cuts to confetti: every face goes to the nearest of 14
    # directions by its smoothed normal, pieces of fewer than n faces join the neighbour they share the longest border with, each piece is laid flat along its direction)
    nf = len(lm.polygons); tri = np.empty(len(lm.loops), np.int64); lm.loops.foreach_get('vertex_index', tri); tri = tri.reshape(-1, 3); q = Ls[tri]; nr = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); ar = np.linalg.norm(nr, axis=1); nr = nr / np.maximum(ar, 1e-12)[:, None]
    ek = {}; pairs = []
    for f, t_ in enumerate(tri):
        for i_ in range(3):
            k_ = (min(t_[i_], t_[i_ - 1]), max(t_[i_], t_[i_ - 1])); o_ = ek.get(k_)
            if o_ is None: ek[k_] = f
            else: pairs.append((o_, f, float(np.linalg.norm(Ls[k_[0]] - Ls[k_[1]]))))
    pr = np.array([p_[:2] for p_ in pairs]); pl = np.array([p_[2] for p_ in pairs])
    for _ in range(6):
        acc = nr * (ar[:, None] + 1e-9); np.add.at(acc, pr[:, 0], nr[pr[:, 1]] * ar[pr[:, 1]][:, None]); np.add.at(acc, pr[:, 1], nr[pr[:, 0]] * ar[pr[:, 0]][:, None]); nr = acc / np.maximum(np.linalg.norm(acc, axis=1), 1e-12)[:, None]
    D_ = np.array([(x, y, z) for x in (-1, 0, 1) for y in (-1, 0, 1) for z in (-1, 0, 1) if abs(x) + abs(y) + abs(z) in (1, 3)], float); D_ /= np.linalg.norm(D_, axis=1)[:, None]; w_ = nr @ D_.T; w_[:, np.abs(D_).max(1) > 0.99] += 0.12; cls = np.argmax(w_, 1)
    def comps2(cls):
        par = np.arange(nf)
        def fd(x):
            while par[x] != x: par[x] = par[par[x]]; x = par[x]
            return x
        for (a_, b_) in pr[cls[pr[:, 0]] == cls[pr[:, 1]]]:
            ra, rb = fd(a_), fd(b_)
            if ra != rb: par[ra] = rb
        return np.unique([fd(x) for x in range(nf)], return_inverse=True)[1]
    for rnd in range(12):
        lb = comps2(cls); sz = np.bincount(lb); bad = sz < least
        if not bad.any(): break
        A_, B_ = lb[pr[:, 0]], lb[pr[:, 1]]; m_ = A_ != B_; best = {}
        for a_, b_, l_ in zip(A_[m_], B_[m_], pl[m_]):
            for x_, y_ in ((a_, b_), (b_, a_)):
                if bad[x_] and (sz[y_], y_) > (sz[x_], x_): best.setdefault(x_, {}); best[x_][y_] = best[x_].get(y_, 0) + l_
        if not best: break
        for x_, d_ in best.items(): y_ = max(d_, key=d_.get); cls[lb == x_] = cls[np.argmax(lb == y_)]
    # (a piece that lies over itself - an arm beside the skirt, seen along the same way - would share its texels: what is hidden behind the rest of the piece becomes a piece of its own)
    lay = np.zeros(nf, int); ctr = q.mean(1); w3 = np.random.default_rng(0).dirichlet([1, 1, 1], 12)
    for rnd in range(4):
        lb = comps2(cls * 8 + lay); new = np.zeros(nf, bool)
        for c_ in range(lb.max() + 1):
            g_ = np.where(lb == c_)[0]; d_ = D_[cls[g_[0]]]; u_ = np.cross([0, 0, 1.0] if abs(d_[2]) < 0.9 else [0, 1.0, 0], d_); u_ /= np.linalg.norm(u_); v_ = np.cross(d_, u_); smp = np.concatenate([np.einsum('k,fkj->fj', w_, q[g_]) for w_ in w3] + [ctr[g_]]); cu, cv = np.round(smp @ u_ / 0.004).astype(int), np.round(smp @ v_ / 0.004).astype(int); cu -= cu.min(); cv -= cv.min(); zz = np.full((cu.max() + 1, cv.max() + 1), -9.0); np.maximum.at(zz, (cu, cv), smp @ d_)
            n0 = len(g_); new[g_] = ctr[g_] @ d_ < zz[cu[-n0:], cv[-n0:]] - 0.015
        for _ in range(3):
            v2 = np.zeros(nf); same = lb[pr[:, 0]] == lb[pr[:, 1]]; np.add.at(v2, pr[same, 0], new[pr[same, 1]] * 2.0 - 1); np.add.at(v2, pr[same, 1], new[pr[same, 0]] * 2.0 - 1); new = np.where(v2 > 0, True, np.where(v2 < 0, False, new))
        if new.sum() < 40: break
        lay = np.minimum(lay + new, 7)
    key = cls * 8 + lay; lb = comps2(key)
    for rnd in range(8):   # (crumbs of that cut join a neighbour again)
        sz = np.bincount(lb); bad = sz < 12
        if not bad.any(): break
        A_, B_ = lb[pr[:, 0]], lb[pr[:, 1]]; m_ = A_ != B_; best = {}
        for a_, b_, l_ in zip(A_[m_], B_[m_], pl[m_]):
            for x_, y_ in ((a_, b_), (b_, a_)):
                if bad[x_] and (sz[y_], y_) > (sz[x_], x_): best.setdefault(x_, {}); best[x_][y_] = best[x_].get(y_, 0) + l_
        if not best: break
        for x_, d_ in best.items(): y_ = max(d_, key=d_.get); o_ = np.argmax(lb == y_); key[lb == x_] = key[o_]
        lb = comps2(key)
    cls = key // 8
    print('charts', lb.max() + 1, 'small', int((np.bincount(lb) < least).sum())); out = np.empty((nf, 3, 2))
    for c_ in range(lb.max() + 1):
        g_ = lb == c_; d_ = D_[cls[np.argmax(g_)]]; u_ = np.cross([0, 0, 1.0] if abs(d_[2]) < 0.9 else [0, 1.0, 0], d_); u_ /= np.linalg.norm(u_); v_ = np.cross(d_, u_); out[g_] = np.stack([q[g_] @ u_, q[g_] @ v_], -1) + [c_ * 3.0, 0]
    lm.uv_layers.active.data.foreach_set('uv', (out * 0.1).astype(np.float32).ravel()); lm.update()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.002, area_weight=0.0)
bpy.ops.object.mode_set(mode='OBJECT')
if os.environ.get('UVCHART'): charts(lm, int(os.environ['UVCHART']))
if os.environ.get('UVSPLIT'): exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hdet', 'uvsplit.py')).read()); uvsplit(lm, np)   # (faces lying over one another in the atlas put apart)
# the front of the face as one island, projected from the front (smart_project cut it across the eyes: a seam there smears them)
FZ0 = float(os.environ.get('FACEZ', str(HZ - 0.03))); FS = float(os.environ.get('FACES_UV', '0.1' if os.environ.get('UVCHART') else '0.5'))
pc = np.empty(len(lm.polygons) * 3, np.float32); lm.polygons.foreach_get('center', pc); pc = pc.reshape(-1, 3)
pn = np.empty(len(lm.polygons) * 3, np.float32); lm.polygons.foreach_get('normal', pn); pn = pn.reshape(-1, 3)
fm = (pc[:, 2] > FZ0) & (pn[:, 1] < -0.35) & (np.abs(pc[:, 0]) < 0.09)
# (and the creases in the middle of the face - under the eyes, beside the nose, polygons tilted up or down - so they take the photo
# too: left to smart_project they made their own small islands, baked from the model's own grey colours there)
yc_ = float(np.median(pc[(pc[:, 2] > FZ0) & (np.abs(pc[:, 0]) < 0.09), 1])) if ((pc[:, 2] > FZ0) & (np.abs(pc[:, 0]) < 0.09)).any() else 0.0
fm |= (pc[:, 2] > FZ0 + 0.02) & (np.abs(pc[:, 0]) < 0.055) & (pn[:, 1] < 0.2) & (pc[:, 1] < yc_)
uvl = lm.uv_layers.active.data; ls = np.empty(len(lm.polygons), np.int64); lm.polygons.foreach_get('loop_start', ls)
lt = np.empty(len(lm.polygons), np.int64); lm.polygons.foreach_get('loop_total', lt)
lv = np.empty(len(lm.loops), np.int64); lm.loops.foreach_get('vertex_index', lv)
uv = np.empty(len(lm.loops) * 2, np.float32); uvl.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
for f in np.where(fm)[0]:
    for li in range(ls[f], ls[f] + lt[f]):
        q = Lf[lv[li]]; uv[li] = (q[0] * FS - 5.0, (q[2] - HZ) * FS + 0.5)
uvl.foreach_set('uv', uv.ravel()); lm.update()
print('face island polygons', int(fm.sum()))
if os.environ.get('UVRELAX'):   # (the body's pieces - all under the head - laid out again on their real shape with the least stretch: laid flat along one direction of a smoothed copy a texel was 2.6 times as long as wide)
    lm.vertices.foreach_set('co', Lf.astype(np.float32).ravel()); lm.update(); keep = uv.copy(); bm = bmesh.new(); bm.from_mesh(lm); bm.faces.ensure_lookup_table(); ul = bm.loops.layers.uv.active
    for e in bm.edges:
        lk = e.link_loops; e.seam = len(lk) != 2 or any((x_ - y_).length > 1e-5 for x_, y_ in ((lk[0][ul].uv, lk[1].link_loop_next[ul].uv), (lk[0].link_loop_next[ul].uv, lk[1][ul].uv)))
    bm.to_mesh(lm); bm.free()
    t3 = lv.reshape(-1, 3); p3 = Lf[t3].astype(np.float64)   # the pieces, by the seams
    par = np.arange(len(t3)); ek = {}
    def fd(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    sm_ = np.empty(len(lm.edges), bool); lm.edges.foreach_get('use_seam', sm_); le = np.empty(len(lm.loops), np.int64); lm.loops.foreach_get('edge_index', le)
    for li, e in enumerate(le):
        if sm_[e]: continue
        if e in ek: par[fd(li // 3)] = fd(ek[e])
        else: ek[e] = li // 3
    lab = np.unique([fd(x) for x in range(len(t3))], return_inverse=True)[1].ravel(); e1, e2 = p3[:, 1] - p3[:, 0], p3[:, 2] - p3[:, 0]; a3 = np.linalg.norm(np.cross(e1, e2), axis=1) + 1e-12
    z3 = L0[t3][:, :, 2].mean(1); low_ = ((np.bincount(lab, a3 * z3) / np.bincount(lab, a3) < HZ - 0.01) & (np.bincount(lab, fm) == 0))[lab]
    lm.polygons.foreach_set('select', np.zeros(len(lm.polygons), bool)); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='FACE'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT'); lm.polygons.foreach_set('select', low_); lm.update(); bpy.ops.object.mode_set(mode='EDIT')
    try: bpy.ops.uv.unwrap(method='MINIMUM_STRETCH', fill_holes=True, correct_aspect=True, iterations=int(os.environ['UVRELAX']), no_flip=True, margin=0.001)
    except TypeError as e: print('unwrap', e); bpy.ops.uv.unwrap(method='MINIMUM_STRETCH', margin=0.001)
    bpy.ops.object.mode_set(mode='OBJECT'); uvl = lm.uv_layers.active.data; new = np.empty(len(lm.loops) * 2, np.float32); uvl.foreach_get('uv', new); new = np.nan_to_num(new).reshape(-1, 3, 2).astype(np.float64); old_ = keep.reshape(-1, 3, 2).astype(np.float64);
    # each brought to one scale (0.1 a metre), or left as it was where that is the better of the two
    def strain(u3):   # (the least texels a metre of each triangle, and its area there)
        x = np.linalg.norm(e1, axis=1) + 1e-9; bx = (e2 * e1).sum(1) / x; by = a3 / x; d1, d2 = u3[:, 1] - u3[:, 0], u3[:, 2] - u3[:, 0]; J = np.zeros((len(u3), 2, 2)); J[:, :, 0] = d1 / x[:, None]; J[:, :, 1] = (d2 - J[:, :, 0] * bx[:, None]) / by[:, None]; return np.linalg.svd(J, compute_uv=False)[:, 1], d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]
    res = keep.reshape(-1, 3, 2).copy(); took = 0; (so, ao), (sn, an) = strain(old_), strain(new)
    for c_ in range(lab.max() + 1):
        g_ = np.where((lab == c_) & low_)[0]
        if not len(g_): continue
        best = None
        for u3, s_, a_ in ((old_, so, ao), (new, sn, an)):
            f_ = 0.1 * np.sqrt(a3[g_].sum() / max(np.abs(a_[g_]).sum(), 1e-15)); o_ = np.argsort(s_[g_]); w_ = np.cumsum(a3[g_][o_]); q_ = s_[g_][o_][np.searchsorted(w_, w_[-1] * 0.1)] * f_ * (0.3 if min((a3[g_] * (a_[g_] > 0)).sum(), (a3[g_] * (a_[g_] < 0)).sum()) > 0.03 * w_[-1] and u3 is new else 1)
            f_ = min(f_, 0.13 * np.linalg.norm(np.ptp(p3[g_].reshape(-1, 3), axis=0)) / max(np.ptp(u3[g_].reshape(-1, 2), axis=0).max(), 1e-12))   # (a sliver of no breadth is not blown up)
            if best is None or q_ > best[0] * 1.02: took += best is not None; best = (q_, u3, f_)
        res[g_] = (best[1][g_] - best[1][g_].mean((0, 1))) * best[2] * float(os.environ.get('UVBODY', '1')) + [20 + c_ * 2, 0]
    uvl.foreach_set('uv', res.astype(np.float32).ravel()); lm.update(); print('relaxed', took, 'of', lab.max() + 1, 'least before', round(float(np.median(so[low_])), 4))
if os.environ.get('KEEPHEAD'):   # (looks/keephead.py: a finished head's own pieces are laid in the atlas beside the body's: KEEPSHARE of what is filled; the head itself is joined after matmap.py)
    zk = np.load(os.environ['KEEPHEAD']); nb_ = len(lm.polygons); uvl = lm.uv_layers.active; q_ = np.empty(len(lm.loops) * 2, np.float32); uvl.data.foreach_get('uv', q_); q_ = q_.reshape(-1, 3, 2); ar_ = lambda t: np.abs((t[:, 1, 0] - t[:, 0, 0]) * (t[:, 2, 1] - t[:, 0, 1]) - (t[:, 1, 1] - t[:, 0, 1]) * (t[:, 2, 0] - t[:, 0, 0])).sum() / 2
    ku = zk['uv'][zk['idx']]; sh_ = float(os.environ.get('KEEPSHARE', '0.32')); ku = ku * math.sqrt(ar_(q_) * sh_ / (1 - sh_) / ar_(ku)) + [-60, 0]; kp = zk['pos']; mk = bpy.data.meshes.new('keep'); mk.from_pydata(np.stack([kp[:, 0], -kp[:, 2], kp[:, 1]], 1).tolist(), [], zk['idx'].tolist()); mk.uv_layers.new(name=uvl.name); mk.uv_layers[0].data.foreach_set('uv', ku.astype(np.float32).ravel())
    ko = bpy.data.objects.new('keep', mk); bpy.context.scene.collection.objects.link(ko); bpy.ops.object.select_all(action='DESELECT'); ko.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo; bpy.ops.object.join(); print('kept head', len(lm.polygons) - nb_, 'of', len(zk['idx']))
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, margin=float(os.environ.get('UVGAP', '0.002')))
bpy.ops.object.mode_set(mode='OBJECT')
if os.environ.get('KEEPHEAD'):
    q_ = np.empty(len(lm.loops) * 2, np.float32); lm.uv_layers.active.data.foreach_get('uv', q_); np.save(os.path.join(outd, name + '_headuv.npy'), q_.reshape(-1, 3, 2)[nb_:]); bm = bmesh.new(); bm.from_mesh(lm); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.faces[i_] for i_ in range(nb_, len(bm.faces))], context='FACES'); bm.verts.ensure_lookup_table(); [bm.verts.remove(v_) for v_ in list(bm.verts)[nv:]]; bm.to_mesh(lm); bm.free(); lm.update(); print('body again', len(lm.polygons), len(lm.vertices), nv)
lm.vertices.foreach_set('co', L0.ravel()); lm.update()
img = bpy.data.images.new(name + '_col', RES, RES); img.colorspace_settings.name = 'sRGB'
nim = bpy.data.images.new(name + '_nrm', RES, RES); nim.colorspace_settings.name = 'Non-Color'
ml = bpy.data.materials.new('loM'); ml.use_nodes = True; nt2 = ml.node_tree
bs = nt2.nodes['Principled BSDF']; t1 = nt2.nodes.new('ShaderNodeTexImage'); t1.image = img
nt2.links.new(t1.outputs['Color'], bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = 0.7
t2 = nt2.nodes.new('ShaderNodeTexImage'); t2.image = nim; nm2 = nt2.nodes.new('ShaderNodeNormalMap')
lm.materials.clear(); lm.materials.append(ml)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'
try:
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
    for d_ in pr.devices: d_.use = True
    sc.cycles.device = 'GPU'
except Exception as e: print('gpu', e)
sc.cycles.samples = 4
bk = sc.render.bake; bk.use_selected_to_active = True; bk.cage_extrusion = 0.012; bk.max_ray_distance = 0.04; bk.margin = 6
bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo
nt2.nodes.active = t1; bpy.ops.object.bake(type='EMIT')
img.filepath_raw = os.path.join(outd, name + '_col.png'); img.file_format = 'PNG'; img.save()
nt2.nodes.active = t2; bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT')
nim.filepath_raw = os.path.join(outd, name + '_nrm.png'); nim.file_format = 'PNG'; nim.save()
nt2.links.new(t2.outputs['Color'], nm2.inputs['Color']); nt2.links.new(nm2.outputs['Normal'], bs.inputs['Normal'])
if METAL:
    # steel by its colour: little saturation, not dark (the photo's highlights included)
    px = np.array(img.pixels[:]).reshape(-1, 4); rgb = px[:, :3]
    mxc = rgb.max(1); mnc = rgb.min(1); sat = (mxc - mnc) / np.maximum(mxc, 1e-4)
    m = np.clip((0.24 - sat) / 0.10, 0, 1) * np.clip((mxc - 0.10) / 0.10, 0, 1)
    # not the head: a pale forehead or a bald crown in the light reads as steel by colour (baked mask: object z over the gorget)
    zm = bpy.data.materials.new('zm'); zm.use_nodes = True; zt = zm.node_tree; zt.nodes.clear()
    zo = zt.nodes.new('ShaderNodeOutputMaterial'); ze = zt.nodes.new('ShaderNodeEmission'); zc = zt.nodes.new('ShaderNodeTexCoord')
    zs = zt.nodes.new('ShaderNodeSeparateXYZ'); zg = zt.nodes.new('ShaderNodeMath'); zg.operation = 'GREATER_THAN'
    zg.inputs[1].default_value = float(os.environ.get('HEADZ', '1.45')) + 0.03
    zt.links.new(zc.outputs['Object'], zs.inputs[0]); zt.links.new(zs.outputs['Z'], zg.inputs[0]); zt.links.new(zg.outputs[0], ze.inputs['Color'])
    zt.links.new(ze.outputs[0], zo.inputs['Surface'])
    old = [ms for ms in hi.data.materials]; hi.data.materials.clear(); hi.data.materials.append(zm)
    zim = bpy.data.images.new(name + '_zm', RES, RES); zim.colorspace_settings.name = 'Non-Color'
    tz = nt2.nodes.new('ShaderNodeTexImage'); tz.image = zim; nt2.nodes.active = tz; bpy.ops.object.bake(type='EMIT')
    hz = np.array(zim.pixels[:]).reshape(-1, 4)[:, 0]
    m = m * np.clip(1 - hz * 2, 0, 1)
    print('head texels', float((hz > 0.5).mean()))
    print('metal share', float((m > 0.5).mean()))
    mr = bpy.data.images.new(name + '_mr', RES, RES); mr.colorspace_settings.name = 'Non-Color'
    q = np.zeros_like(px); q[:, 0] = 1; q[:, 1] = 0.72 - 0.38 * m; q[:, 2] = m; q[:, 3] = 1
    mr.pixels[:] = q.ravel(); mr.filepath_raw = os.path.join(outd, name + '_mr.png'); mr.file_format = 'PNG'; mr.save()
    t3 = nt2.nodes.new('ShaderNodeTexImage'); t3.image = mr; sp3 = nt2.nodes.new('ShaderNodeSeparateColor')
    nt2.links.new(t3.outputs['Color'], sp3.inputs['Color']); nt2.links.new(sp3.outputs['Green'], bs.inputs['Roughness']); nt2.links.new(sp3.outputs['Blue'], bs.inputs['Metallic'])
    mr.pack()
for im_ in (img, nim): im_.pack()
bpy.data.objects.remove(hi)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(outd, name + '_s2.blend'))
print('done'); log.close()
