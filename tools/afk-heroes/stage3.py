# Depthcrawl AFK heroes, stage 3 (Blender 5.3, -b): the low model skinned to an armature at its joints (automatic heat weights), the
# hem of a skirt (surcoat, tassets, vest) moved mostly onto the hips, then everything written out for pack.py in the game's frame.
#   blender -b --factory-startup -P stage3.py -- outdir name
# Bones (each named by the DC3D joint that will drive it): hips (pelvis), torsoIn (spine), neck, head, and per side (R = the model's
# right, x < 0 = DC3D's arm/leg s -1) hip (thigh), knee (shin), ankle (foot), sh (upper arm), el (forearm), hand.
import bpy, sys, os, math, json
import numpy as np
argv = sys.argv[sys.argv.index('--') + 1:]
outd, name = argv[0], argv[1]
log = open(os.path.join(outd, name + '_s3.log'), 'w'); sys.stdout = log; sys.stderr = log
bpy.ops.wm.open_mainfile(filepath=os.path.join(outd, name + '_s2.blend'))
lo = bpy.data.objects['lo']; me = lo.data
spec = json.load(open(os.path.join(outd, name + '_joints.json')))
J = {k: np.array(v) for k, v in spec['joints'].items()}
HOSTS = ['hips', 'torsoIn', 'neck', 'head', 'hip-1', 'knee-1', 'ankle-1', 'sh-1', 'el-1', 'hand-1', 'hip1', 'knee1', 'ankle1', 'sh1', 'el1', 'hand1']
BONES = [('hips', 'hips', 'torso'), ('torsoIn', 'torso', 'neck'), ('neck', 'neck', 'head'), ('head', 'head', 'top')]
for s, k in (('-1', 'R'), ('1', 'L')):
    BONES += [('hip' + s, 'hip' + k, 'knee' + k), ('knee' + s, 'knee' + k, 'ankle' + k), ('ankle' + s, 'ankle' + k, 'toe' + k),
              ('sh' + s, 'sh' + k, 'el' + k), ('el' + s, 'el' + k, 'wr' + k), ('hand' + s, 'wr' + k, 'hand' + k)]
PARENT = {'torsoIn': 'hips', 'neck': 'torsoIn', 'head': 'neck', 'hip-1': 'hips', 'hip1': 'hips', 'knee-1': 'hip-1', 'knee1': 'hip1', 'ankle-1': 'knee-1', 'ankle1': 'knee1',
          'sh-1': 'torsoIn', 'sh1': 'torsoIn', 'el-1': 'sh-1', 'el1': 'sh1', 'hand-1': 'el-1', 'hand1': 'el1'}
arm = bpy.data.armatures.new('rig'); ao = bpy.data.objects.new('rig', arm); bpy.context.scene.collection.objects.link(ao)
bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
for b, h, t in BONES:
    eb = arm.edit_bones.new(b); eb.head = J[h].tolist(); eb.tail = J[t].tolist()
for b, p in PARENT.items(): arm.edit_bones[b].parent = arm.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT')
n = len(me.vertices); V = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3)
# a head made on its own (bust.py): which points are its (nearer the bust's points than the body's)
_c = os.path.join(outd, name + '_C.npz'); Z_ = np.load(_c) if os.path.exists(_c) else None; bust = None
if Z_ is not None and 'part' in Z_.files:
    from mathutils.kdtree import KDTree
    VV, pt = np.load(os.path.join(outd, name + '_V.npy')), Z_['part'] > 0.5
    def near(P):
        P = P[::2]; t = KDTree(len(P)); [t.insert(p_, i_) for i_, p_ in enumerate(P.tolist())]; t.balance(); return np.array([t.find(v)[2] for v in V.tolist()])
    bust = near(VV[pt]) < near(VV[~pt & (VV[:, 2] > J['torso'][2])])
    # (a loose piece is the one or the other as a whole - the two were joined, never sewn: plate beside long hair went with the hair in points)
    e_ = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', e_); e_ = e_.reshape(-1, 2); lb = np.arange(n)
    while True:
        m_ = np.minimum(lb[e_[:, 0]], lb[e_[:, 1]]); l2 = lb.copy(); np.minimum.at(l2, e_[:, 0], m_); np.minimum.at(l2, e_[:, 1], m_); l2 = l2[l2]
        if (l2 == lb).all(): break
        lb = l2
    fr_ = (np.bincount(lb, weights=bust, minlength=n) / np.maximum(np.bincount(lb, minlength=n), 1))[lb]; bust = np.where(fr_ > 0.85, True, np.where(fr_ < 0.15, False, bust))   # (a mixed one - welded at the collar - stays told point by point)
def heat(ob):   # Blender's automatic weights, points x HOSTS
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao
    bpy.ops.object.parent_set(type='ARMATURE_AUTO'); w = np.zeros((len(ob.data.vertices), len(HOSTS))); hs = {g.index: HOSTS.index(g.name) for g in ob.vertex_groups if g.name in HOSTS}
    for v in ob.data.vertices:
        for ge in v.groups:
            if ge.group in hs: w[v.index, hs[ge.group]] = ge.weight
    return w
W = None
if bust is not None:   # (the body weighted without the bust: its neck, reaching down inside the clothes, hid the spine from them, and a vest's upper back went to the arms)
    import bmesh
    c2 = lo.copy(); c2.data = me.copy(); bpy.context.scene.collection.objects.link(c2); bm = bmesh.new(); bm.from_mesh(c2.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i_] for i_ in np.where(bust)[0]], context='VERTS'); bm.to_mesh(c2.data); bm.free()
    Wb = heat(c2); bpy.data.objects.remove(c2)
W = heat(lo)
if bust is not None: W[~bust] = Wb
empty = W.sum(1) < 1e-6
print('verts', n, 'unweighted', int(empty.sum()))
if empty.sum() > 50:   # (torn or loose pieces stop Blender's heat: a closed copy of the figure, 1 cm cells, weighted instead, and each such point takes its nearest points' there)
    from mathutils.kdtree import KDTree
    c3 = lo.copy(); c3.data = me.copy(); bpy.context.scene.collection.objects.link(c3); m3 = c3.modifiers.new('r', 'REMESH'); m3.mode = 'VOXEL'; m3.voxel_size = 0.01; bpy.ops.object.select_all(action='DESELECT'); c3.select_set(True); bpy.context.view_layer.objects.active = c3; bpy.ops.object.modifier_apply(modifier='r')
    W3 = heat(c3); g3 = np.where(W3.sum(1) > 1e-6)[0]; t3 = KDTree(max(len(g3), 1)); [t3.insert(c3.data.vertices[int(i_)].co, k_) for k_, i_ in enumerate(g3)]; t3.balance()
    if len(g3) > 100:
        for i_ in np.where(empty)[0]:
            q_ = t3.find_n(V[i_].tolist(), 4)
            if q_[0][2] < 0.03: w_ = np.array([1 / (x[2] + 0.002) for x in q_]); W[i_] = (W3[g3[[x[1] for x in q_]]] * w_[:, None]).sum(0) / w_.sum()
    bpy.data.objects.remove(c3); empty = W.sum(1) < 1e-6; print('after the closed copy unweighted', int(empty.sum()))
# unweighted points (heat weighting failed somewhere): the nearest bone segment
def segd(p, a, b):
    ab = b - a; t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(p - (a + t[:, None] * ab), axis=1)
D = np.stack([segd(V, J[h], J[t]) for b, h, t in BONES], 1)
order = [HOSTS.index(b) for b, h, t in BONES]
if empty.any():
    nb = np.argmin(D[empty], 1); W[np.where(empty)[0], np.array(order)[nb]] = 1
# a head made on its own (bust.py): the clothes round it ride the chest, never the neck (a collar and a vest's upper back swung up behind when
# the head bowed), and the foot of the bust's neck, inside them, rides the chest too, giving way to the neck's own weights above the neck joint
if bust is not None:
    iT, iN, iH = [HOSTS.index(q) for q in ('torsoIn', 'neck', 'head')]; h_ = V[:, 2].max() / 1.75
    k = np.where(bust, np.clip((J['neck'][2] + 0.045 * h_ - V[:, 2]) / (0.06 * h_), 0, 1), 0.0 if (spec.get('bust') or {}).get('hang') else 1.0);   # (hang: only the hair is the bust's, the head is the body's own)
    mv = (W[:, iN] + W[:, iH]) * k; W[:, iT] += mv; W[:, iN] *= 1 - k; W[:, iH] *= 1 - k
    hg = (spec.get('bust') or {}).get('hang')
    if hg:   # (long hair hanging on the back, [z0, z1]: the head's over z1, the chest's under z0, slowly between: no crease at the nape, no slit at the crown)
        hb_ = np.where(bust)[0]; t_ = np.clip((V[hb_, 2] - hg[0]) / (hg[1] - hg[0]), 0, 1); W[hb_] = 0; W[hb_, iH] = t_; W[hb_, iT] = 1 - t_
    print('bust points', int(bust.sum()), 'moved to the chest', int((mv > 0.2).sum()))
if spec.get('headless'):   # (the head is put on later, keephead.py: collar and breast ride the chest, never the neck)
    iT, iN, iH = [HOSTS.index(q) for q in ('torsoIn', 'neck', 'head')]; W[:, iT] += W[:, iN] + W[:, iH]; W[:, iN] = 0; W[:, iH] = 0
# the skirt: between zlo and zhi, points outside the thigh (farther than R from its bone) ride mostly on the hips
sk = spec.get('skirt')
if sk:
    zlo, zhi, R = sk[:3]
    dR = segd(V, J['hipR'], J['kneeR']); dL = segd(V, J['hipL'], J['kneeL'])
    d = np.minimum(dR, dL); side = np.where(dR < dL, HOSTS.index('hip-1'), HOSTS.index('hip1'))
    zl = np.where(V[:, 1] > 0.5 * (J['kneeR'][1] + J['kneeL'][1]) + 0.04, sk[4], zlo) if len(sk) > 4 else zlo   # (a fifth number: how far down the cloth hangs behind the legs; a sixth: how wide the step from leg to cloth is, m)
    inz = np.clip((zhi - V[:, 2]) / 0.05, 0, 1) * np.clip((V[:, 2] - zl + 0.02) / 0.04, 0, 1)
    # (not the hands and forearms, which hang at the hem's height in the A-pose: only within the body's width, away from the arms)
    da = np.minimum.reduce([segd(V, J['el' + s], J['wr' + s]) for s in 'RL'] + [segd(V, J['wr' + s], J['hand' + s]) for s in 'RL'])
    k = inz * np.clip((d - R) / (sk[5] if len(sk) > 5 else 0.03), 0, 1) * np.clip((0.30 - np.abs(V[:, 0])) / 0.04, 0, 1) * np.clip((da - 0.10) / 0.04, 0, 1)
    if len(sk) > 3: k = k * np.clip((np.minimum(segd(V, J['kneeR'], J['ankleR']), segd(V, J['kneeL'], J['ankleL'])) - sk[3]) / 0.015, 0, 1)   # (a long hem over the boots: what lies this close to a shin is the boot)
    tgt = np.zeros_like(W); tgt[:, HOSTS.index('hips')] = 0.82; tgt[np.arange(n), side] += 0.18
    W = W * (1 - k[:, None]) + tgt * k[:, None]
    print('skirt points', int((k > 0.5).sum()))
# smooth over the mesh a few times (neighbour average), keep the 4 largest, normalise
ed = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', ed); ed = ed.reshape(-1, 2)
for it in range(int(spec.get('smooth', 2))):
    acc = np.zeros_like(W); c = np.zeros(n)
    np.add.at(acc, ed[:, 0], W[ed[:, 1]]); np.add.at(acc, ed[:, 1], W[ed[:, 0]]); np.add.at(c, ed[:, 0], 1); np.add.at(c, ed[:, 1], 1)
    W = 0.5 * W + 0.5 * acc / np.maximum(c, 1)[:, None]
idx = np.argsort(-W, 1)[:, :4]; wt = np.take_along_axis(W, idx, 1); wt = wt / np.maximum(wt.sum(1, keepdims=True), 1e-9)
# ---- out: per corner (uv seams split the points), in the game's frame (x, z, -y), metres
me.calc_tangents()
nl = len(me.loops)
lv = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', lv)
uv = np.empty(nl * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
ln = np.empty(nl * 3, np.float32); me.loops.foreach_get('normal', ln); ln = ln.reshape(-1, 3)
lt = np.empty(nl * 3, np.float32); me.loops.foreach_get('tangent', lt); lt = lt.reshape(-1, 3)
ls = np.empty(nl, np.float32); me.loops.foreach_get('bitangent_sign', ls)
key = np.round(uv * 8192).astype(np.int64); key = lv.astype(np.int64) * (1 << 30) + key[:, 0] * 16384 + key[:, 1]
uk, first, inv = np.unique(key, return_index=True, return_inverse=True)
pv = lv[first]
def g(a): return np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
nrm = np.zeros((len(uk), 3)); np.add.at(nrm, inv, ln); nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-9)
tan = np.zeros((len(uk), 3)); np.add.at(tan, inv, lt); tan /= np.maximum(np.linalg.norm(tan, axis=1, keepdims=True), 1e-9)
sgn = np.sign(np.bincount(inv, weights=ls, minlength=len(uk)) + 1e-6)
tri = []
for p in me.polygons:
    ls_ = list(range(p.loop_start, p.loop_start + p.loop_total))
    for i in range(1, len(ls_) - 1): tri += [inv[ls_[0]], inv[ls_[i]], inv[ls_[i + 1]]]
out = {'name': name, 'pos': g(V[pv]).round(5).tolist(), 'nrm': g(nrm).round(4).tolist(), 'tan': np.c_[g(tan), sgn].round(4).tolist(),
       'uv': uv[first].round(5).tolist(), 'si': idx[pv].tolist(), 'sw': wt[pv].round(4).tolist(), 'idx': [int(x) for x in tri],
       'hosts': HOSTS, 'joints': {k: [float(v[0]), float(v[2]), float(-v[1])] for k, v in J.items()}}
json.dump(out, open(os.path.join(outd, name + '_rig.json'), 'w'))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(outd, name + '_s3.blend'))
print('points', len(uk), 'triangles', len(tri) // 3)
print('done'); log.close()
