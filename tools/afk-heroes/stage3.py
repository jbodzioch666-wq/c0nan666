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
bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
n = len(me.vertices)
W = np.zeros((n, len(HOSTS)))
for gi, g in enumerate(lo.vertex_groups):
    if g.name not in HOSTS: continue
    hi_ = HOSTS.index(g.name)
    for v in me.vertices:
        for ge in v.groups:
            if ge.group == g.index: W[v.index, hi_] = ge.weight
empty = W.sum(1) < 1e-6
print('verts', n, 'unweighted', int(empty.sum()))
V = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3)
# unweighted points (heat weighting failed somewhere): the nearest bone segment
def segd(p, a, b):
    ab = b - a; t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(p - (a + t[:, None] * ab), axis=1)
D = np.stack([segd(V, J[h], J[t]) for b, h, t in BONES], 1)
order = [HOSTS.index(b) for b, h, t in BONES]
if empty.any():
    nb = np.argmin(D[empty], 1); W[np.where(empty)[0], np.array(order)[nb]] = 1
# the skirt: between zlo and zhi, points outside the thigh (farther than R from its bone) ride mostly on the hips
sk = spec.get('skirt')
if sk:
    zlo, zhi, R = sk
    dR = segd(V, J['hipR'], J['kneeR']); dL = segd(V, J['hipL'], J['kneeL'])
    d = np.minimum(dR, dL); side = np.where(dR < dL, HOSTS.index('hip-1'), HOSTS.index('hip1'))
    inz = np.clip((zhi - V[:, 2]) / 0.05, 0, 1) * np.clip((V[:, 2] - zlo + 0.02) / 0.04, 0, 1)
    # (not the hands and forearms, which hang at the hem's height in the A-pose: only within the body's width, away from the arms)
    da = np.minimum.reduce([segd(V, J['el' + s], J['wr' + s]) for s in 'RL'] + [segd(V, J['wr' + s], J['hand' + s]) for s in 'RL'])
    k = inz * np.clip((d - R) / 0.03, 0, 1) * np.clip((0.30 - np.abs(V[:, 0])) / 0.04, 0, 1) * np.clip((da - 0.10) / 0.04, 0, 1)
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
