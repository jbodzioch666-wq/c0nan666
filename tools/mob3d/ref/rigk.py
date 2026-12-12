import bpy, bmesh, sys, math, json, struct, base64, colorsys, os
from mathutils import Vector as V
from mathutils.geometry import intersect_point_line
P = 'C:/Users/c0nan/AppData/Local/Temp/claude/d64c9706dc9ed255/e6029d12-a503-4849-a43a-1bd84703eea5/scratchpad/tf/'
K_ = sys.argv[sys.argv.index('--') + 1]; sys.stdout = sys.stderr = open(P + 'rig_log_' + K_ + '.txt', 'w')
# per model: centre x, body y; heights of neck, crown, shoulder, elbow, wrist, tip, hip, knee, ankle; half-widths at shoulder, elbow, wrist, tip, hip, knee, ankle
M = {'m1': dict(cx=-.045, y=-.04, nk=.265, cr=.44, sh=.225, el=.085, wr=-.005, tp=-.08, hp=0, kn=-.21, an=-.4, wsh=.095, wel=.125, wwr=.14, wtp=.145, whp=.05, wkn=.055, wan=.065),
     'm2': dict(cx=-.025, y=-.01, nk=.28, cr=.45, sh=.23, el=.11, wr=.02, tp=-.08, hp=-.01, kn=-.2, an=-.39, wsh=.1, wel=.15, wwr=.16, wtp=.17, whp=.055, wkn=.06, wan=.075),
     'f1': dict(cx=-.05, y=-.07, nk=.28, cr=.43, sh=.23, el=.1, wr=0, tp=-.06, hp=0, kn=-.2, an=-.39, wsh=.09, wel=.12, wwr=.135, wtp=.14, whp=.05, wkn=.05, wan=.055),
     'f2': dict(cx=-.055, y=-.02, nk=.29, cr=.44, sh=.23, el=.11, wr=.01, tp=-.07, hp=0, kn=-.2, an=-.4, wsh=.09, wel=.125, wwr=.15, wtp=.16, whp=.05, wkn=.05, wan=.06)}[K_]
HEM = {'m1': .9, 'm2': 0, 'f1': 1, 'f2': 1}[K_]; HEMZ = {'f1': -.335, 'f2': -.315, 'm1': -.27}.get(K_)   # how much of a hem stays with the hips
FACES = int(os.environ.get('FACES', '30000'))
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=P + 'tf_' + K_ + '.glb')
mo = [x for x in bpy.data.objects if x.type == 'MESH'][0]; bpy.context.view_layer.objects.active = mo; mo.select_set(True); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
m = mo.modifiers.new('d', 'DECIMATE'); m.ratio = FACES / len(mo.data.polygons); bpy.ops.object.modifier_apply(modifier='d')
me = mo.data; print('faces', len(me.polygons), 'verts', len(me.vertices))
ca = me.color_attributes.active_color; acc = [[0, 0, 0, 0] for _ in me.vertices]
for l in me.loops:
    c = ca.data[l.index].color_srgb; q = acc[l.vertex_index]; q[0] += c[0]; q[1] += c[1]; q[2] += c[2]; q[3] += 1
col = [(q[0] / max(1, q[3]), q[1] / max(1, q[3]), q[2] / max(1, q[3])) for q in acc]
cx, y0 = M['cx'], M['y']; Y = lambda z: y0
J = {'pelvis': V((cx, y0, M['hp'])), 'waist': V((cx, y0, M['hp'] + .1)), 'neck': V((cx, y0 - .01, M['nk'])), 'crown': V((cx, y0, M['cr']))}
for s in (-1, 1):
    J['hip', s] = V((cx + s * M['whp'], y0, M['hp'] - .02)); J['knee', s] = V((cx + s * M['wkn'], y0 - .01, M['kn'])); J['ank', s] = V((cx + s * M['wan'], y0 + .01, M['an'])); J['toe', s] = V((cx + s * M['wan'], y0 - .07, -.43))
    J['sh', s] = V((cx + s * M['wsh'], y0, M['sh'])); J['el', s] = V((cx + s * M['wel'], y0 + .005, M['el'])); J['wr', s] = V((cx + s * M['wwr'], y0, M['wr'])); J['tip', s] = V((cx + s * M['wtp'], y0 - .005, M['tp']))
def segd0(p, a, b):
    q, t = intersect_point_line(p, a, b); t = max(0, min(1, t)); return (p - (a + (b - a) * t)).length
fz = sorted([c for c, v in zip(col, me.vertices) if min(segd0(v.co, J['wr', s] * .3 + J['tip', s] * .7, J['tip', s]) for s in (-1, 1)) < .02], key=lambda c: sum(c))
fz = fz[len(fz) // 4: len(fz) * 3 // 4]
FREF = [sum(c[j] for c in fz) / max(1, len(fz)) for j in range(3)]; FH, FS, FV = colorsys.rgb_to_hsv(*FREF); print('face', [round(x, 3) for x in FREF], len(fz))
hz = sorted([(v.co.y, c) for c, v in zip(col, me.vertices) if abs(v.co.x - cx) < .03 and M['nk'] + .06 < v.co.z < M['nk'] + .12], key=lambda q: -q[0])
hz = sorted([c for _, c in hz[:max(8, len(hz) // 6)]], key=lambda c: sum(c)); hz = hz[len(hz) // 4: len(hz) * 3 // 4]; HREF = [sum(c[j] for c in hz) / max(1, len(hz)) for j in range(3)]; print('hair', [round(x, 3) for x in HREF], len(hz))
def near(c, r, tol):
    return sum((c[j] - r[j]) ** 2 for j in range(3)) ** .5 < tol
def cls(c, p):   # 1 skin (near the face's own colour), 2 hair, 0 the rest
    h, s_, v = colorsys.rgb_to_hsv(*c); dh = min(abs(h - FH), 1 - abs(h - FH))
    if dh < .045 and abs(s_ - FS) < .22 and FV * .55 < v < FV * 1.45 and not (M['hp'] + .03 < p.z < M['sh'] - .04 and abs(p.x - cx) < M['wsh'] - .01): return 1
    if p.z > M['hp'] - .02 and abs(p.x - cx) < M['wsh'] - .01 and (p.z > M['sh'] - .05 or p.y > y0 + .03) and near(c, HREF, .07 + .25 * max(HREF)): return 2
    return 0
KC = [cls(c, v.co) for c, v in zip(col, me.vertices)]
cz = sorted([c for c, v in zip(col, me.vertices) if M['sh'] - .1 < v.co.z < M['sh'] - .04 and .04 < abs(v.co.x - cx) < .08 and v.co.y < y0 - .02], key=lambda c: sum(c))
cz = cz[len(cz) // 4: len(cz) * 3 // 4]; CREF = [sum(c[j] for c in cz) / max(1, len(cz)) for j in range(3)]; print('coat', [round(x, 3) for x in CREF], len(cz))
sl = [v.co for v in me.vertices if abs(v.co.z - (M['an'] + .05)) < .012 and cx - .14 < v.co.x < cx - .004]   # the right leg's axis from the mesh: the middle of its slice just above the ankle; the left mirrors it (the tail curls by the left foot)
LX = (min(q.x for q in sl) + max(q.x for q in sl)) / 2 - cx; LY = (min(q.y for q in sl) + max(q.y for q in sl)) / 2
for s in (-1, 1):
    if len(sl) > 10:
        lx = cx - s * LX; ly = LY; print('leg', s, round(lx, 3), round(ly, 3), 'was', round(J['ank', s].x, 3), round(J['ank', s].y, 3))
        J['ank', s] = V((lx, ly, M['an'])); J['knee', s] = V((lx, ly - .01, M['kn'])); J['toe', s] = V((lx, ly - .07, -.43)); J['hip', s] = V((J['hip', s].x, (ly + y0) / 2, J['hip', s].z))
sc = bpy.context.scene
arm = bpy.data.armatures.new('rig'); ao = bpy.data.objects.new('rig', arm); sc.collection.objects.link(ao)
bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = ao; ao.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); eb = arm.edit_bones
def bone(n, h, t, par=None, con=False):
    b = eb.new(n); b.head = h; b.tail = t
    if par: b.parent = eb[par]; b.use_connect = con
bone('hips', J['pelvis'], J['waist']); bone('chest', J['waist'], J['neck'], 'hips', True); bone('head', J['neck'], J['crown'], 'chest', True)
for s, sd in ((-1, 'R'), (1, 'L')):
    bone('thigh.' + sd, J['hip', s], J['knee', s], 'hips'); bone('shin.' + sd, J['knee', s], J['ank', s], 'thigh.' + sd, True); bone('foot.' + sd, J['ank', s], J['toe', s], 'shin.' + sd, True)
    bone('upper.' + sd, J['sh', s], J['el', s], 'chest'); bone('fore.' + sd, J['el', s], J['wr', s], 'upper.' + sd, True); bone('hand.' + sd, J['wr', s], J['tip', s], 'fore.' + sd, True)
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT'); mo.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
GB = ['hips', 'chest', 'head', 'thigh.R', 'shin.R', 'foot.R', 'upper.R', 'fore.R', 'hand.R', 'thigh.L', 'shin.L', 'foot.L', 'upper.L', 'fore.L', 'hand.L', 'x.R', 'x.L']
LEG = (3, 4, 5, 9, 10, 11)
def cls(c, p):   # 1 skin, 2 hair, 0 the rest
    h, s, v = colorsys.rgb_to_hsv(*c)
    if (h < .045 or h > .94) and s > .4 and .14 < v < .95: return 1
    if v < .17 and s < .55 and p.z > -.02 and abs(p.x - cx) < .14: return 2
    return 0

def segd(p, a, b):
    q, t = intersect_point_line(p, a, b); t = max(0, min(1, t)); return (p - (a + (b - a) * t)).length
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); NB = [[e.other_vert(v).index for e in v.link_edges] for v in bm.verts]; bm.free()
bad = {i for i, v in enumerate(me.vertices) if KC[i] == 1 and v.co.y < y0 + .02 and M['tp'] - .06 < v.co.z < M['hp'] + .04 and abs(v.co.x - cx) < M['wwr'] - .035
       and min(segd(v.co, J['wr', s], J['tip', s]) for s in (-1, 1)) > .014}
for it in range(30):
    if not bad: break
    nxt = set()
    for i in bad:
        g_ = [col[j] for j in NB[i] if j not in bad]
        if g_: col[i] = tuple(sum(c[x] for c in g_) / len(g_) for x in range(3)); KC[i] = 0
        else: nxt.add(i)
    bad = nxt
TAILV = set(); names = [g.name for g in mo.vertex_groups]; W = []; zero = 0; nhip = 0
for v, c, k in zip(me.vertices, col, KC):
    p = v.co; acc_ = {}
    for gg in v.groups:
        if gg.weight > 0: b = GB.index(names[gg.group]); acc_[b] = acc_.get(b, 0) + gg.weight
    if not acc_: zero += 1; acc_ = {1: 1} if p.z > M['hp'] else {0: 1}
    handz = abs(p.x - cx) > M['wwr'] - .03 and p.z > M['tp'] - .03
    dl0 = min(min(segd(p, J['hip', s], J['knee', s]), segd(p, J['knee', s], J['ank', s])) for s in (-1, 1))
    if k == 1 and p.x - cx > -.01 and p.z < M['hp'] - .02 and not handz and (p.z > M['kn'] + .02 or (p.x - cx > M['wan'] and dl0 > .05)):   # bare skin below the hips, not a hand or a bare leg: the tail
        acc_ = {0: 1}; TAILV.add(v.index)
    elif HEMZ is not None and HEMZ + .005 < p.z < M['hp'] - .02 and (K_ != 'm1' or p.y > y0 + .012 or (k == 0 and near(col[v.index], CREF, .12))) and not (abs(p.x - cx) > M['wwr'] - .03 and p.z > M['tp'] - .03):   # (a long skirt: with the hips, swaying a little with its own side's thigh)
        sd = 3 if p.x < cx else 9; acc_ = {0: .82, sd: .18}
    elif p.z < M['hp'] + .02:
        dl = min(segd(p, J['hip', s], J['knee', s]) if p.z > M['kn'] else min(segd(p, J['knee', s], J['ank', s]), segd(p, J['ank', s], J['toe', s]) - .03) for s in (-1, 1))
        if dl > .075 and not (abs(p.x - cx) > M['wwr'] - .03 and p.z > M['tp'] - .03): acc_ = {0: 1}; nhip += 1; TAILV.add(v.index) if k == 1 and p.x - cx > -.01 else None   # the tail, a wide skirt: with the hips, not a leg
        elif HEM and k != 1 and p.z < -.05 and p.z > M['an'] + .03 and any(b in LEG for b in acc_):   # a hem follows the legs only partly
            lg = sum(w for b, w in acc_.items() if b in LEG); f_ = HEM * max(0, min(1, (-.05 - p.z) / .12 + .4)) * max(0, min(1, (dl - .035) / .03))   # (trousers stay on the legs, the cloth outside them goes with the hips)
            acc_ = {b: (w * (1 - f_) if b in LEG else w) for b, w in acc_.items()}; acc_[0] = acc_.get(0, 0) + lg * f_
    if k == 2 and p.z > M['sh'] - .25:   # long hair hangs from the head, not the arms
        fh = max(0, min(1, (p.z - (M['nk'] - .06)) / .08)); acc_ = {2: fh, 1: 1 - fh} if fh < 1 else {2: 1}
    top = sorted(acc_.items(), key=lambda q: -q[1])[:4]; tot = sum(w for _, w in top); W.append([(b, w / tot) for b, w in top if w / tot > .003])
bk = [i for i in TAILV if me.vertices[i].co.y > y0] or list(TAILV)   # the tail: its own bone (slot 16) from where it leaves the body, swaying
ROOT = max((me.vertices[i].co for i in bk), key=lambda q: q.z).copy() if bk else J['pelvis'].copy(); print('tail', len(TAILV), 'root', [round(x, 3) for x in ROOT])
for i in TAILV:
    f = max(0, min(1, ((me.vertices[i].co - ROOT).length - .015) / .05)); W[i] = [(16, f), (0, 1 - f)] if f < 1 else [(16, 1)]
ARMLO = {7, 8, 13, 14}; ARMUP = {6, 12}; BODY = {0, 3, 4, 9, 10}
def grp(w):   # where a vertex mostly moves: 2 hand and forearm, 1 upper arm, 0 the body below the chest, -1 elsewhere
    a_ = sum(f for b, f in w if b in ARMLO); u_ = sum(f for b, f in w if b in ARMUP); d_ = sum(f for b, f in w if b in BODY)
    return 2 if a_ > .5 else 1 if u_ > .5 else 0 if d_ > .5 else -1
GR = [grp(w) for w in W]; SM = int(os.environ.get('SMOOTH', '6'))
for it in range(SM):   # smooth the weights over the surface, never across a hand-to-hip cut, so a seam between rules stretches instead of tearing
    W2 = []
    for i, w in enumerate(W):
        nb = [j for j in NB[i] if not ({GR[i], GR[j]} >= {0, 2} or {GR[i], GR[j]} >= {0, 1})]
        if not nb: W2.append(w); continue
        d = {}
        for b, f in w: d[b] = d.get(b, 0) + .5 * f
        for j in nb:
            for b, f in W[j]: d[b] = d.get(b, 0) + .5 * f / len(nb)
        top = sorted(d.items(), key=lambda q: -q[1])[:4]; tot = sum(f for _, f in top); W2.append([(b, f / tot) for b, f in top if f / tot > .003])
    W = W2
print('unweighted', zero, 'to hips', nhip, 'skin', KC.count(1), 'hair', KC.count(2))
me.calc_loop_triangles(); T = [tuple(t.vertices) for t in me.loop_triangles]
GR = [grp(w) for w in W]; n0 = len(T)
T = [t for t in T if not ({GR[i] for i in t} >= {0, 2} or {GR[i] for i in t} >= {0, 1})]   # (the hands fused to the coat: cut, or they drag sheets when the arm swings)
par = list(range(len(me.vertices)))
def fnd(x):
    while par[x] != x: par[x] = par[par[x]]; x = par[x]
    return x
for t in T:
    a_, b_, c_ = fnd(t[0]), fnd(t[1]), fnd(t[2]); par[b_] = a_; par[fnd(c_)] = a_
cnt = {}
for t in T: r_ = fnd(t[0]); cnt[r_] = cnt.get(r_, 0) + 1
n1 = len(T); T = [t for t in T if cnt[fnd(t[0])] >= 80]   # (crumbs the cut left: they float by the hand)
print('cut', n0 - n1, 'of', n0, 'crumbs', n1 - len(T), 'pieces', sorted(cnt.values())[-4:])
GZ = min(v.co.z for v in me.vertices); Kk = .47 / (J['pelvis'].z - GZ)
G = lambda p: V(((p.x - cx) * Kk, (p.z - GZ) * Kk, -(p.y - y0) * Kk))
Pp = [G(v.co) for v in me.vertices]
lo = [min(p[k] for p in Pp) for k in range(3)]; hi = [max(p[k] for p in Pp) for k in range(3)]
avg = lambda kk: [sum(col[i][j] for i in range(len(col)) if KC[i] == kk) / max(1, KC.count(kk)) for j in range(3)]
e_ = lambda b: base64.b64encode(b).decode(); assert len(Pp) < 65536
jb = bytes(x for w in W for x in ([b for b, _ in w] + [0] * (4 - len(w)))); wb = bytes(x for w in W for x in ([min(255, int(round(f * 255))) for _, f in w] + [0] * (4 - len(w))))
skin = dict(lo=[round(x, 5) for x in lo], hi=[round(x, 5) for x in hi], p=e_(b''.join(struct.pack('<3H', *[int(round((p[k] - lo[k]) / (hi[k] - lo[k] or 1) * 65535)) for k in range(3)]) for p in Pp)),
            c=e_(bytes(max(0, min(255, int(round(x * 255)))) for c in col for x in c)), i=e_(b''.join(struct.pack('<3H', *t) for t in T)), j=e_(jb), w=e_(wb), k=e_(bytes(KC)),
            ref=[[round(x, 4) for x in avg(1)], [round(x, 4) for x in avg(2)]], bones=GB)
pel = G(J['pelvis']); r4 = lambda v: [round(x, 4) for x in v]
rig = {'hipY': round(pel.y, 4), 'waist': round(G(J['waist']).y - pel.y, 4), 'hip': r4(G(J['hip', -1]) - pel), 'knee': r4(G(J['knee', -1]) - G(J['hip', -1])), 'hock': r4(G(J['ank', -1]) - G(J['knee', -1])),
       'sh': r4(G(J['sh', -1]) - pel), 'el': r4(G(J['el', -1]) - G(J['sh', -1])), 'wr': r4(G(J['wr', -1]) - G(J['el', -1])), 'neck': r4(G(J['neck']) - pel), 'tail': r4(G(ROOT) - pel), 'H': round(hi[1] - lo[1], 4)}
print('rig', rig, 'ref', skin['ref'], 'verts', len(Pp), 'tris', len(T))
json.dump({'skin': skin, 'rig': rig}, open(P + 'tfx_' + K_ + '.json', 'w'), separators=(',', ':'))
pal = [colorsys.hsv_to_rgb((i * .37) % 1, .75, .95) for i in range(len(GB))]
wa = me.color_attributes.new('wt', 'FLOAT_COLOR', 'POINT'); kc = me.color_attributes.new('kc', 'FLOAT_COLOR', 'POINT')
for i, w in enumerate(W):
    c = [0, 0, 0]
    for b, f in w:
        for x in range(3): c[x] += pal[b][x] * f
    wa.data[i].color = (*c, 1); kc.data[i].color = ((1, .2, .2, 1), (1, 1, 1, 1), (.1, .3, 1, 1))[[1, 0, 2][KC[i]] if False else 0] if False else (((.5, .5, .5), (1, .15, .15), (.1, .3, 1))[KC[i]] + (1,))
mat = bpy.data.materials.new('vc'); mat.use_nodes = True; ntr = mat.node_tree; bs = ntr.nodes['Principled BSDF']
an = ntr.nodes.new('ShaderNodeAttribute'); ntr.links.new(an.outputs['Color'], bs.inputs['Base Color']); me.materials.clear(); me.materials.append(mat)
sc.render.engine = 'BLENDER_EEVEE'; sc.render.resolution_x = sc.render.resolution_y = 500
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs['Color'].default_value = (.85, .85, .85, 1)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.0; ao.hide_render = True
for vn, ang, attr in (('wf', 0, 'wt'), ('ws', 90, 'wt'), ('wb', 180, 'wt'), ('kf', 0, 'kc'), ('kb', 180, 'kc')):
    an.attribute_name = attr; a_ = math.radians(ang); cam.location = V((math.sin(a_) * 3, -math.cos(a_) * 3, 0)); cam.rotation_euler = (math.radians(90), 0, a_)
    sc.render.filepath = P + 'r' + K_ + '_' + vn + '.png'; bpy.ops.render.render(write_still=True)
print('DONE')
