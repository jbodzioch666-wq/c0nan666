import bpy, bmesh, sys, math, json, struct, base64, time, os
from mathutils import Vector as V, Quaternion
P0 = 'C:/Users/c0nan/AppData/Local/Temp/claude/d64c9706dc9ed255/e6029d12-a503-4849-a43a-1bd84703eea5/scratchpad/'
sys.path.insert(0, P0 + 'bl'); sys.stdout = sys.stderr = open(P0 + 'bl/orig_log.txt', 'w')
import importlib, oseg_common; importlib.reload(oseg_common); from oseg_common import J, TAIL, classify
FACES = int(os.environ.get('FACES', '80000')); SHOT = os.environ.get('SHOT', '1') == '1'
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=P0 + 'orc3d/rm/front_pixal3d.glb')
mo = [x for x in bpy.data.objects if x.type == 'MESH'][0]; bpy.context.view_layer.objects.active = mo; mo.select_set(True); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
m = mo.modifiers.new('d', 'DECIMATE'); m.ratio = FACES / len(mo.data.polygons); bpy.ops.object.modifier_apply(modifier='d'); print('faces', len(mo.data.polygons), 'verts', len(mo.data.vertices)); sys.stdout.flush()
sc = bpy.context.scene
arm = bpy.data.armatures.new('rig'); ao = bpy.data.objects.new('rig', arm); sc.collection.objects.link(ao)
bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = ao; ao.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); eb = arm.edit_bones
def bone(n, h, t, par=None, con=False):
    b = eb.new(n); b.head = h; b.tail = t
    if par: b.parent = eb[par]; b.use_connect = con
    return b
bone('hips', J['pelvis'], J['waist']); bone('chest', J['waist'], J['neck'], 'hips', True); bone('head', J['neck'], J['crown'], 'chest', True)
WT = ((.2, .13, .47), (.33, .16, .3), (.43, .17, -.03), (.25, .16, -.0))
for s, sd in ((-1, 'R'), (1, 'L')):
    bone('thigh.' + sd, J['hip', s], J['knee', s], 'hips'); bone('shin.' + sd, J['knee', s], J['hock', s], 'thigh.' + sd, True); bone('foot.' + sd, J['hock', s], J['hoof', s], 'shin.' + sd, True)
    bone('upper.' + sd, J['sh', s], J['el', s], 'chest'); bone('fore.' + sd, J['el', s], J['wr', s], 'upper.' + sd, True); bone('hand.' + sd, J['wr', s], J['tip', s], 'fore.' + sd, True)
    r0 = J['wing', s]
    for k, t in enumerate(WT): bone('wing%d.%s' % (k, sd), r0, V((s * t[0], t[1], t[2])), 'chest')
prev = 'hips'
for k, (a, b) in enumerate(zip(TAIL, TAIL[1:])): bone('tail%d' % k, a, b, prev, k > 0); prev = 'tail%d' % k
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT'); mo.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao
t0 = time.time(); bpy.ops.object.parent_set(type='ARMATURE_AUTO'); print('auto weights', round(time.time() - t0), 's'); sys.stdout.flush()
GB = ['hips', 'chest', 'head', 'thigh.R', 'shin.R', 'foot.R', 'upper.R', 'fore.R', 'hand.R', 'thigh.L', 'shin.L', 'foot.L', 'upper.L', 'fore.L', 'hand.L', 'wing.R', 'wing.L']
def gidx(n):
    if n.startswith('tail'): return 0
    if n.startswith('wing'): return GB.index('wing.' + n[-1])
    return GB.index(n)
names = [g.name for g in mo.vertex_groups]; me = mo.data
W = []; zero = 0
CL = {('chest', 0): 'chest', ('hips', 0): 'hips', ('head', 0): 'head', ('tail', 0): 'hips'}
for v in me.vertices:
    acc = {}
    for g in v.groups:
        if g.weight > 0: k = gidx(names[g.group]); acc[k] = acc.get(k, 0) + g.weight
    if not acc:
        zero += 1; c = classify(v.co); n = CL.get(c) or (c[0].replace('C', '').replace('open', 'hand').replace('boot', 'foot') + ('.R' if c[1] < 0 else '.L')); acc = {gidx(n): 1}
    top = sorted(acc.items(), key=lambda q: -q[1])[:4]; tot = sum(w for _, w in top); W.append([(k, w / tot) for k, w in top])
print('unweighted', zero)
from collections import Counter; print('dominant', Counter(GB[w[0][0]] for w in W))
# the arms brought down to hang 16 degrees out from the body - the game's rest pose
TH = math.radians(16); arms = {}
bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='POSE')
for s, sd in ((-1, 'R'), (1, 'L')):
    sh, el, wr = J['sh', s], J['el', s], J['wr', s]; q = (wr - sh).normalized().rotation_difference(V((s * math.sin(TH), 0, -math.cos(TH))))
    pb = ao.pose.bones['upper.' + sd]; pb.rotation_mode = 'QUATERNION'; R0 = pb.bone.matrix_local.to_quaternion(); pb.rotation_quaternion = R0.inverted() @ q @ R0
    arms[s] = (sh, sh + q @ (el - sh), sh + q @ (wr - sh))
bpy.ops.object.mode_set(mode='OBJECT'); dg = bpy.context.evaluated_depsgraph_get(); me2 = mo.evaluated_get(dg).to_mesh()
PP = [v.co.copy() for v in me2.vertices]; assert len(PP) == len(me.vertices)
a = me.color_attributes.active_color; acc = [[0, 0, 0, 0] for _ in me.vertices]
for l in me.loops:
    c = a.data[l.index].color_srgb; q_ = acc[l.vertex_index]; q_[0] += c[0]; q_[1] += c[1]; q_[2] += c[2]; q_[3] += 1
col = [(q_[0] / max(1, q_[3]), q_[1] / max(1, q_[3]), q_[2] / max(1, q_[3])) for q_ in acc]
me.calc_loop_triangles(); T = [tuple(t.vertices) for t in me.loop_triangles]
GZ = -.417; K = .47 / (J['pelvis'].z - GZ); PY = J['pelvis'].y
G = lambda p: V((p.x * K, (p.z - GZ) * K, -(p.y - PY) * K))
P = [G(p) for p in PP]
lo = [min(p[k] for p in P) for k in range(3)]; hi = [max(p[k] for p in P) for k in range(3)]
e_ = lambda b: base64.b64encode(b).decode(); assert len(P) < 65536
jb = bytes(x for w in W for x in ([k for k, _ in w] + [0] * (4 - len(w)))); wb = bytes(x for w in W for x in ([min(255, int(round(f * 255))) for _, f in w] + [0] * (4 - len(w))))
skin = dict(lo=[round(x, 5) for x in lo], hi=[round(x, 5) for x in hi], p=e_(b''.join(struct.pack('<3H', *[int(round((p[k] - lo[k]) / (hi[k] - lo[k] or 1) * 65535)) for k in range(3)]) for p in P)),
            c=e_(bytes(max(0, min(255, int(round(x * 255)))) for c in col for x in c)), i=e_(b''.join(struct.pack('<3H', *t) for t in T)), j=e_(jb), w=e_(wb), bones=GB)
pel = G(J['pelvis']); r4 = lambda v: [round(x, 4) for x in v]; sh, el, wr = arms[-1]
rig = {'hipY': round(pel.y, 4), 'waist': round(G(J['waist']).y - pel.y, 4), 'hip': r4(G(J['hip', -1]) - pel), 'knee': r4(G(J['knee', -1]) - G(J['hip', -1])), 'hock': r4(G(J['hock', -1]) - G(J['knee', -1])),
       'sh': r4(G(sh) - pel), 'el': r4(G(el) - G(sh)), 'wr': r4(G(wr) - G(el)), 'neck': r4(G(J['neck']) - pel), 'wing': r4(G(J['wing', -1]) - pel)}
print('rig', rig, 'verts', len(P), 'tris', len(T))
json.dump({'skin': skin, 'rig': rig}, open(P0 + 'bl/orcus_skin.json', 'w'), separators=(',', ':'))
if SHOT:   # the weights, each vertex the colour of its strongest bone, in the posed mesh
    import colorsys
    pal = [colorsys.hsv_to_rgb((i * .37) % 1, .75, .95) for i in range(len(GB))]
    ca = me.color_attributes.new('wt', 'FLOAT_COLOR', 'POINT')
    for i, w in enumerate(W):
        c = [0, 0, 0]
        for k, f in w:
            for x in range(3): c[x] += pal[k][x] * f
        ca.data[i].color = (*c, 1)
    mat = bpy.data.materials.new('vc'); mat.use_nodes = True; nt = mat.node_tree; bs = nt.nodes['Principled BSDF']
    nn = nt.nodes.new('ShaderNodeAttribute'); nn.attribute_name = 'wt'; nt.links.new(nn.outputs['Color'], bs.inputs['Base Color']); me.materials.clear(); me.materials.append(mat)
    sc.render.engine = 'BLENDER_EEVEE'; sc.render.resolution_x = sc.render.resolution_y = 700
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs['Color'].default_value = (.85, .85, .85, 1)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (math.radians(50), 0, math.radians(30)); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.0; ao.hide_render = True
    mid = V((0, .007, .0388))
    for vn, ang in (('f', 0), ('s', 90), ('b', 180), ('q', 215)):
        a_ = math.radians(ang); cam.location = mid + V((math.sin(a_) * 3, -math.cos(a_) * 3, 0)); cam.rotation_euler = (math.radians(90), 0, a_)
        sc.render.filepath = P0 + 'orc3d/wt_' + vn + '.png'; bpy.ops.render.render(write_still=True)
print('DONE')
