"""Blender: rig an image-to-3D creature (an A-pose glb) as one skinned body on Depthcrawl's humanoid rig.

  blender-launcher.exe -b --factory-startup -P tools/mob3d/rig.py -- <name>      (or: python tools/mob3d/mob.py rig <name>)

Reads tools/mob3d/mobs.json[name] and tools/mob3d/glb/<glb>. Writes tools/mob3d/out/<name>.json ({skin, rig, joints}), a log
out/<name>_log.txt ending in DONE, and checking renders out/<name>_*.png (joints on the model, weights, the posed body).

The joints are found from the mesh itself, by cutting it into horizontal sections (closed loops of the surface):
  legs   - the two loops beside the middle just above the feet, followed up until they join (the crotch);
  arms   - the outermost loop on each side at mid height, followed up until it joins the trunk (the armpit) and down to its end (the tips);
  shoulder - over the armpit, between it and the top of the shoulder, on the line of the upper arm;
  elbow, wrist - by proportion along the arm (the wrist moved to the narrowest section near there);
  neck   - the narrowest section of the trunk between the shoulders and the widest part of the head; crown the top;
  hips, knees, ankles - by proportion from the crotch and the ground, each on its own leg's centre line.
Both sides are averaged and mirrored (the game mirrors the right side). mobs.json 'over' can replace any joint.
Weights: Blender's bone heat, then rules (cloth hanging off the legs goes with the hips, hems part-way; no hand or arm weights on the
trunk or legs, and the triangles that bridge them are cut; crumbs dropped; weights smoothed over the surface). The arms are then
swung down to hang armDeg out from the body (the game's arms hang straight at rest and its poses swing them from there), using
these same weights, and that posed body is what is exported.
"""
import bpy, bmesh, sys, os, math, json, struct, base64, colorsys, traceback
import numpy as np
from mathutils import Vector as V, Quaternion, Matrix

NAME = sys.argv[sys.argv.index('--') + 1]
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
LOG = open(os.path.join(OUT, NAME + '_log.txt'), 'w'); sys.stdout = sys.stderr = LOG
CFG = json.load(open(os.path.join(HERE, 'mobs.json')))[NAME]; RC = CFG.get('rig', {}); OV = CFG.get('over', {})
EVEN_SRC = None; FACES = int(RC.get('faces', 30000)); ARMDEG = float(RC.get('armDeg', 6)); HEM = float(RC.get('hem', 0.6)); SMOOTH = int(RC.get('smooth', 6))
SHOTS = os.environ.get('SHOTS', '1') == '1'
TAIL = bool(RC.get('tail', False))   # (a tail: found by find_tail, weighted to bone 16 (x.L), exported as rig.tail)
GB = ['hips', 'chest', 'head', 'thigh.R', 'shin.R', 'foot.R', 'upper.R', 'fore.R', 'hand.R', 'thigh.L', 'shin.L', 'foot.L', 'upper.L', 'fore.L', 'hand.L', 'x.R', 'x.L']
WINGS = bool(RC.get('wings', False))   # (RS-961 wings: membranes spread out behind the back, found by find_wings, on four bones of their own (17 to 20: the inner and outer bone of the right wing, then the left), exported as rig.wing)
if WINGS: GB = GB + ['wa.R', 'wb.R', 'wa.L', 'wb.L']
WINGB = {17, 18, 19, 20}
WPL = None   # (the wing sheet's plane: (coefficients, tolerance, ground), for find_joints to skip what is left of the wings by the shoulders)
MIDB = []   # (True where no wing may reach: the middle of the back, see main)
WM = None   # (the wing mask: True on the wings' vertices; made by wing_mask)
TA_SHOT = None
FT = None   # (RS-960 the face texture: the picture's crop round the face and each vertex's place on it, its weight; made by face_tex)
LEGB = {-1: (3, 4, 5), 1: (9, 10, 11)}; ARMB = {-1: (6, 7, 8), 1: (12, 13, 14)}


DUP = []   # (RS-971 splitCuts: (point copied, its weights, the point they came from))

def log(*a):
    print(*a); LOG.flush()


# ---------------------------------------------------------------- the mesh
def load():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, 'glb', CFG.get('glb', NAME + '.glb')))
    ms = [x for x in bpy.data.objects if x.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for x in ms: x.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1: bpy.ops.object.join()
    mo = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if RC.get('dropLoose'):   # (RS-969 dropLoose: loose pieces standing clear of the body (gap > dropLoose x height) deleted - Pixal3D floated a stray hook over the thrall's head)
        import bmesh as bm0; from mathutils.kdtree import KDTree
        b_ = bm0.new(); b_.from_mesh(mo.data); b_.verts.ensure_lookup_table(); seen_ = [False] * len(b_.verts); parts_ = []
        for v0 in b_.verts:
            if seen_[v0.index]: continue
            st_ = [v0]; seen_[v0.index] = True; g_ = []
            while st_:
                v_ = st_.pop(); g_.append(v_.index)
                for e_ in v_.link_edges:
                    o_ = e_.other_vert(v_)
                    if not seen_[o_.index]: seen_[o_.index] = True; st_.append(o_)
            parts_.append(g_)
        zs = [v.co.z for v in b_.verts]; gap_ = float(RC['dropLoose']) * (max(zs) - min(zs))
        parts_.sort(key=len, reverse=True); keep_ = KDTree(sum(len(g) for g in parts_)); n_ = 0; kept_ = []; drop_ = []
        for g in parts_[:1]:
            for i_ in g: keep_.insert(b_.verts[i_].co, i_); n_ += 1
        keep_.balance()
        for g in parts_[1:]:
            d_ = min(keep_.find(b_.verts[i_].co)[2] for i_ in g[::max(1, len(g) // 200)])
            (drop_ if d_ > gap_ else kept_).append(g)
        bm0.ops.delete(b_, geom=[b_.verts[i_] for g in drop_ for i_ in g], context='VERTS'); b_.to_mesh(mo.data); b_.free(); mo.data.update()
        print('dropLoose: pieces', len(parts_), 'dropped', len(drop_), 'verts', sum(len(g) for g in drop_))
    n0 = len(mo.data.polygons)
    HD = float(RC.get('headDense', 3.5))
    if n0 > FACES and HD > 1:   # (RS-960 headDense: the head above the neck keeps HD x the body's density - a uniform 30k leaves a human face a few hundred triangles, too few vertices for its colours to hold eyes and a mouth; the neck from a quick uniform copy's joints, then head and body decimated apart in edit mode, the seam between them kept)
        cp = mo.copy(); cp.data = mo.data.copy(); bpy.context.scene.collection.objects.link(cp); bpy.ops.object.select_all(action='DESELECT'); cp.select_set(True); bpy.context.view_layer.objects.active = cp
        m = cp.modifiers.new('d', 'DECIMATE'); m.ratio = FACES / n0; bpy.ops.object.modifier_apply(modifier='d'); cm = cp.data; cm.calc_loop_triangles()
        P_ = np.array([v.co[:] for v in cm.vertices]); T_ = np.array([t.vertices[:] for t in cm.loop_triangles], dtype=np.int64)
        J_, D_ = find_joints(P_, body_tris(P_, T_, wing_mask(P_, T_) if WINGS else None)); nz = float(J_['neck'].z - .01 * D_['H']); bpy.data.objects.remove(cp)
        bpy.ops.object.select_all(action='DESELECT'); mo.select_set(True); bpy.context.view_layer.objects.active = mo
        FD = float(RC.get('faceDense', 12)); cx_ = float(J_['crown'].x)
        HB = .055 * D_['H']; lab_ = lambda z, ny, x: 2 if (z > nz and ny < -.25 and abs(x - cx_) < HB) else 1 if z > nz else 0   # (2 the face: the head's front, its middle band (hair hanging beside it is not face); 1 the rest of the head; 0 the body)
        L0 = np.array([lab_(p.center.z, p.normal.y, p.center.x) for p in mo.data.polygons]); cnt = [int((L0 == k).sum()) for k in range(3)]
        TOT = int(RC.get('facesDense', FACES * 1.1)); rb = TOT / (cnt[0] + HD * cnt[1] + FD * cnt[2]); kr = rb
        BMIN = float(RC.get('bodyMin', .6)) * FACES
        if rb * cnt[0] < BMIN: rb = BMIN / cnt[0]; kr = (TOT - BMIN) / (HD * cnt[1] + FD * cnt[2])   # (bodyMin: the body keeps at least .6 x faces - long hair or a big hat made the head take the prisoner's body down to 7k)
        R3 = [rb, min(1.0, HD * kr), min(1.0, FD * kr)]
        bpy.ops.object.mode_set(mode='EDIT'); bm_ = bmesh.from_edit_mesh(mo.data); bpy.ops.mesh.select_mode(type='FACE')
        for part in (2, 1, 0):
            for v in bm_.verts: v.select = False
            for e in bm_.edges: e.select = False
            for f_ in bm_.faces: f_.select = bool(lab_(f_.calc_center_median().z, f_.normal.y, f_.calc_center_median().x) == part)
            bm_.select_flush_mode(); bmesh.update_edit_mesh(mo.data)
            if R3[part] < 1: bpy.ops.mesh.decimate(ratio=R3[part])
            bm_ = bmesh.from_edit_mesh(mo.data)
        bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.object.mode_set(mode='OBJECT')
        L1 = np.array([lab_(p.center.z, p.normal.y, p.center.x) for p in mo.data.polygons]); log('headDense', HD, 'faceDense', FD, 'neck', round(nz, 4), 'face', cnt[2], '->', int((L1 == 2).sum()), 'head', cnt[1], '->', int((L1 == 1).sum()), 'body', cnt[0], '->', int((L1 == 0).sum()))
    elif n0 > FACES and RC.get('denseHead') and os.path.exists(os.path.join(OUT, NAME + '_head.json')):   # (RS-967 denseHead: a beast's head keeps faceDense x the body's density in the sphere the last rig found it in (out/<name>_head.json, written by qrig.py) - at an even 30k an owlbear's eye was a few vertices, its colours a dull smudge)
        HJ = json.load(open(os.path.join(OUT, NAME + '_head.json'))); hc = np.array(HJ['c']); hr = float(HJ['r']) * float(RC.get('denseR', 1.0)); FD = float(RC.get('denseHead'))
        inS = lambda c: float(np.linalg.norm(np.array(c[:]) - hc)) < hr
        L0 = np.array([inS(p.center) for p in mo.data.polygons]); nh = int(L0.sum()); nb = n0 - nh
        TOT = int(RC.get('facesDense', FACES * 1.1)); rb = TOT / (nb + FD * nh); BMIN = float(RC.get('bodyMin', .6)) * FACES
        R2 = [rb, min(1.0, FD * rb)] if rb * nb >= BMIN else [BMIN / nb, min(1.0, (TOT - BMIN) / max(1, nh))]   # (bodyMin: the body keeps at least .6 x faces)
        bpy.ops.object.mode_set(mode='EDIT'); bm_ = bmesh.from_edit_mesh(mo.data); bpy.ops.mesh.select_mode(type='FACE')
        if RC.get('denseGrade'):   # (RS-975: a decimate on a selection never collapses the selection's edge, so the head and the body decimated apart left the sphere's rim at the scan's full density, fanned out to the sparse body in long slivers - the bear's collar of hanging strips, the pale band under the wolf's jaw. Graded instead: all of it to the head's density first, then what lies outside the sphere and then outside denseGradeR x the sphere each by the square root of the rest, so every rim is a step of sqrt(denseHead) at most)
            gr_ = float(RC.get('denseGradeR', 1.3)); k_ = (R2[0] / R2[1]) ** .5 if R2[1] > 0 else 1
            for sel_, rt in ((None, R2[1]), (hr, k_), (hr * gr_, k_)):
                for v in bm_.verts: v.select = False
                for e in bm_.edges: e.select = False
                for f_ in bm_.faces: f_.select = True if sel_ is None else float(np.linalg.norm(np.array(f_.calc_center_median()[:]) - hc)) >= sel_
                bm_.select_flush_mode(); bmesh.update_edit_mesh(mo.data)
                if rt < 1: bpy.ops.mesh.decimate(ratio=rt)
                bm_ = bmesh.from_edit_mesh(mo.data)
        else:
          for part in (1, 0):
            for v in bm_.verts: v.select = False
            for e in bm_.edges: e.select = False
            for f_ in bm_.faces: f_.select = bool(inS(f_.calc_center_median()) == bool(part))
            bm_.select_flush_mode(); bmesh.update_edit_mesh(mo.data)
            if R2[part] < 1: bpy.ops.mesh.decimate(ratio=R2[part])
            bm_ = bmesh.from_edit_mesh(mo.data)
        bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.object.mode_set(mode='OBJECT')
        L1 = np.array([inS(p.center) for p in mo.data.polygons]); log('denseHead', FD, 'head sphere', np.round(hc, 4).tolist(), round(hr, 4), 'head', nh, '->', int(L1.sum()), 'body', nb, '->', int((~L1).sum()))
    elif n0 > FACES and RC.get('evenEdge'):   # (RS-964 evenEdge: collapsing leaves a flat flank a few big triangles - too few vertices for a hyena's spots, which came out blotches; decimated further (evenPre x faces), then every edge longer than evenEdge x the height split, longest first, back up to the faces; each point's colour then the nearest of the full mesh's)
        global EVEN_SRC
        from mathutils.kdtree import KDTree
        m0 = mo.data; P0_ = np.array([v.co[:] for v in m0.vertices]); ca0 = m0.color_attributes.active_color
        if ca0 is not None:
            if ca0.domain == 'POINT': C0_ = np.array([d.color_srgb[:3] for d in ca0.data])
            else:
                acc0 = np.zeros((len(P0_), 4))
                for l in m0.loops: c = ca0.data[l.index].color_srgb; acc0[l.vertex_index] += (c[0], c[1], c[2], 1)
                C0_ = acc0[:, :3] / np.maximum(1, acc0[:, 3:])
            kd0 = KDTree(len(P0_))
            for i, p in enumerate(P0_): kd0.insert(V(p), i)
            kd0.balance(); EVEN_SRC = (kd0, C0_)
        m = mo.modifiers.new('d', 'DECIMATE'); m.ratio = FACES * float(RC.get('evenPre', .55)) / n0; bpy.ops.object.modifier_apply(modifier='d')
        Lmax = float(RC['evenEdge']) * float(np.ptp(P0_[:, 2])); bm_ = bmesh.new(); bm_.from_mesh(mo.data); bmesh.ops.triangulate(bm_, faces=bm_.faces[:])
        for _ in range(12):
            nf = len(bm_.faces); room = (FACES - nf) // 2
            if room <= 0: break
            long_ = sorted((e for e in bm_.edges if e.calc_length() > Lmax), key=lambda e: -e.calc_length())[:room]
            if not long_: break
            bmesh.ops.subdivide_edges(bm_, edges=long_, cuts=1, use_grid_fill=False); bmesh.ops.triangulate(bm_, faces=bm_.faces[:])
        bm_.to_mesh(mo.data); bm_.free(); mo.data.update()
        el = np.array([(mo.data.vertices[e.vertices[0]].co - mo.data.vertices[e.vertices[1]].co).length for e in mo.data.edges]) / max(1e-9, float(np.ptp(P0_[:, 2])))
        log('evenEdge', RC['evenEdge'], 'faces', len(mo.data.polygons), 'edge length / H: median', round(float(np.median(el)), 4), '95%', round(float(np.percentile(el, 95)), 4), 'max', round(float(el.max()), 4))
    elif n0 > FACES:
        m = mo.modifiers.new('d', 'DECIMATE'); m.ratio = FACES / n0; bpy.ops.object.modifier_apply(modifier='d')
    me = mo.data; me.calc_loop_triangles()
    log('faces', n0, '->', len(me.polygons), 'verts', len(me.vertices))
    P = np.array([v.co[:] for v in me.vertices], dtype=np.float64)
    if RC.get('unlean'):   # (RS-982 unlean: Pixal3D stood the zombie slanted, feet behind and head forward, a straight line seen from the side - the depth sheared by this share of the slope of the slices' middles over 5-85% of the height, so it stands upright)
        z0_ = P[:, 2].min(); H_ = np.ptp(P[:, 2]); zz_ = []; yy_ = []
        for f_ in np.linspace(.05, .85, 17):
            m_ = np.abs(P[:, 2] - (z0_ + f_ * H_)) < .02 * H_
            if m_.sum() > 10: zz_.append(z0_ + f_ * H_); yy_.append(float(np.median(P[m_, 1])))
        k_ = float(np.polyfit(zz_, yy_, 1)[0]) * float(RC['unlean']); P[:, 1] -= k_ * (P[:, 2] - z0_)
        for i_, v_ in enumerate(me.vertices): v_.co.y = P[i_, 1]
        me.update(); log('unlean: slope', round(k_, 4))
    T = np.array([t.vertices[:] for t in me.loop_triangles], dtype=np.int64)
    ca = me.color_attributes.active_color
    if ca is None:
        col = np.full((len(P), 3), .6)
    elif ca.domain == 'POINT':
        col = np.array([d.color_srgb[:3] for d in ca.data])
    else:
        acc = np.zeros((len(P), 4))
        for l in me.loops:
            c = ca.data[l.index].color_srgb; acc[l.vertex_index] += (c[0], c[1], c[2], 1)
        col = acc[:, :3] / np.maximum(1, acc[:, 3:])
    if EVEN_SRC is not None:   # (evenEdge: the full mesh's colours, nearest point, not the split edges' blend)
        col = np.array([EVEN_SRC[1][EVEN_SRC[0].find(V(p))[1]] for p in P])
    return mo, me, P, T, col


# ---------------------------------------------------------------- the wings (RS-961)
def wing_mask(P, T):
    """The wings: a sheet spread out behind the back. Seeds are the points far out to the sides above mid height (wingSeed x H from the
    middle, past any hand); a plane y = a + b|x - cx| + c z is fitted to them (the sheet bends back or forward along its span), and the
    wings are the points within its tolerance joined to the seeds over the surface. Returns a boolean mask"""
    zmin = P[:, 2].min(); H = P[:, 2].max() - zmin; cx = float(np.median(P[:, 0])); ax = np.abs(P[:, 0] - cx)
    sd = np.nonzero((ax > float(RC.get('wingSeed', .36)) * H) & (P[:, 2] > zmin + .5 * H))[0]
    if len(sd) < 50: log('wings: no seeds'); return np.zeros(len(P), bool)
    A = np.c_[np.ones(len(sd)), ax[sd], P[sd, 2] - zmin]; co = np.linalg.lstsq(A, P[sd, 1], rcond=None)[0]
    res = P[:, 1] - np.c_[np.ones(len(P)), ax, P[:, 2] - zmin] @ co
    tol = max(float(RC.get('wingTol', .02)) * H, 3 * 1.48 * float(np.median(np.abs(res[sd]))))
    if RC.get('wingTolMax'): tol = min(tol, float(RC['wingTolMax']) * H)   # (RS-961 wingTolMax: thick layered feathers spread the seeds off the plane, and a sheet spread in the body's own plane then took the trunk in)
    E = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0); NB = [[] for _ in range(len(P))]
    for a, b in E: NB[a].append(b); NB[b].append(a)
    cand = np.abs(res) < tol; W = np.zeros(len(P), bool); W[sd] = True; st = list(sd)
    while st:
        i = st.pop()
        for j in NB[i]:
            if not W[j] and cand[j]: W[j] = True; st.append(j)
    global WPL; WPL = (co, tol, zmin)
    log('wings: seeds', len(sd), 'plane', np.round(co, 4).tolist(), 'tol', round(tol / H, 4), 'H, wing vertices', int(W.sum()), 'of', len(P))
    return W


def body_tris(P, T, W):
    return T[~W[T].any(1)] if W is not None and W.any() else T


def wing_bones(P, J, D, W):
    """Each wing's bones from its points: the root on the back (half-way from the spine to the shoulder, a little over it, just inside
    the back), the tip the wing's furthest point from there, the wrist the top of the leading edge between 30% and 70% of the way out.
    Found on the right, mirrored (the game mirrors the right side)"""
    H = D['H']; cx = D['cx']; s = -1; sh = J['sh', s]; side = W & ((P[:, 0] - cx) * s > 0)
    rx = cx + s * float(RC.get('wingRootX', .5)) * abs(sh.x - cx); rz = sh.z + float(RC.get('wingRootZ', .04)) * H
    near = np.nonzero(~W & (np.abs(P[:, 0] - rx) < .03 * H) & (np.abs(P[:, 2] - rz) < .04 * H))[0]
    ry = (P[near, 1].max() - .015 * H) if len(near) else sh.y + .04 * H
    root = np.array([rx, ry, rz]); ix = np.nonzero(side)[0]
    tip = P[ix[np.argmax(np.linalg.norm(P[ix] - root, axis=1))]]
    lat = np.abs(P[ix, 0] - rx) / max(1e-6, abs(tip[0] - rx)); mid = ix[(lat > .3) & (lat < .7)]
    e = P[mid[np.argmax(P[mid, 2])]] if len(mid) else (root + tip) / 2
    mir = lambda v: V((2 * cx - v[0], v[1], v[2]))
    J['wgr', -1] = V(root); J['wge', -1] = V(e); J['wgt', -1] = V(tip)
    for k in ('wgr', 'wge', 'wgt'): J[k, 1] = mir(J[k, -1])
    log('wing bones: root', np.round(root, 4).tolist(), 'wrist', np.round(e, 4).tolist(), 'tip', np.round(tip, 4).tolist(), 'span', round(float(np.linalg.norm(tip - root)) / H, 3), 'H')


# ---------------------------------------------------------------- sections
class Loop:
    __slots__ = ('x0', 'x1', 'y0', 'y1', 'cx', 'cy', 'per', 'n')


def section(P, T, TZ, z0):
    """The closed loops where the plane z = z0 cuts the surface: their extents, centres and perimeters"""
    s = TZ > z0; c = s.sum(1); idx = np.nonzero((c == 1) | (c == 2))[0]
    par = {}
    def f(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    pts = {}; segs = []
    for t in idx:
        tri = T[t]; e = []
        for a, b in ((tri[0], tri[1]), (tri[1], tri[2]), (tri[2], tri[0])):
            if s[t][list(tri).index(a)] != s[t][list(tri).index(b)]:
                k = (a, b) if a < b else (b, a)
                if k not in pts:
                    pa, pb = P[k[0]], P[k[1]]; u = (z0 - pa[2]) / (pb[2] - pa[2]); pts[k] = pa + (pb - pa) * u; par[k] = k
                e.append(k)
        if len(e) == 2:
            segs.append(e); ra, rb = f(e[0]), f(e[1])
            if ra != rb: par[rb] = ra
    groups = {}
    for k in pts: groups.setdefault(f(k), []).append(k)
    per = {}
    for a, b in segs: r = f(a); per[r] = per.get(r, 0) + float(np.linalg.norm(pts[a][:2] - pts[b][:2]))
    out = []
    for r, ks in groups.items():
        q = np.array([pts[k] for k in ks]); L = Loop()
        L.x0, L.x1 = q[:, 0].min(), q[:, 0].max(); L.y0, L.y1 = q[:, 1].min(), q[:, 1].max(); L.cx, L.cy = q[:, 0].mean(), q[:, 1].mean(); L.per = per.get(r, 0); L.n = len(ks)
        out.append(L)
    return out


def fitline(zs, vs, z):
    zs = np.asarray(zs); vs = np.asarray(vs)
    if len(zs) < 3 or np.ptp(zs) < 1e-6: return float(np.mean(vs))
    b, a = np.polyfit(zs, vs, 1); return float(a + b * z)


# ---------------------------------------------------------------- colours from the reference picture
def neighbours(me):
    bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); NB = [[e.other_vert(v).index for e in v.link_edges] for v in bm.verts]; bm.free(); return NB


def gsmooth(X, NB, k):
    for _ in range(k): X = np.array([(X[i] + X[nb].mean(0)) / 2 if nb else X[i] for i, nb in enumerate(NB)])
    return X


def boxb(A, r):
    """a box blur of radius r over both axes (cumulative sums, edges clamped)"""
    for ax in (0, 1):
        n_ = A.shape[ax]; c = np.cumsum(np.concatenate([np.repeat(A.take([0], ax), r + 1, ax), A, np.repeat(A.take([n_ - 1], ax), r, ax)], ax), ax)
        A = (c.take(range(2 * r + 1, n_ + 2 * r + 1), ax) - c.take(range(0, n_), ax)) / (2 * r + 1)
    return A


def hsvn(c):
    mx = c.max(-1); mn = c.min(-1); d = mx - mn; dd = np.maximum(d, 1e-6); r, g, b = c[..., 0], c[..., 1], c[..., 2]
    h = np.where(mx == r, ((g - b) / dd) % 6, np.where(mx == g, (b - r) / dd + 2, (r - g) / dd + 4)) / 6
    return np.where(d > 1e-6, h, 0), np.where(mx > 1e-6, d / np.maximum(mx, 1e-6), 0), mx


def skinlike(c, s0=.12, s1=.68, v0=.33):
    h, s_, v = hsvn(c)
    if RC.get('skinH'):   # (RS-961 skinH [lo, hi], skinS [lo, hi]: a face that is not a person's colour - a hag's grey-green, a dryad's green - by its own hue and saturation)
        hl, hh = RC['skinH']; sl, sh = RC.get('skinS', [.06, .6]); return (h >= hl) & (h <= hh) & (s_ > sl) & (s_ < sh) & (v > v0)
    return ((h < .13) | (h > .96)) & (s_ > s0) & (s_ < s1) & (v > v0) & (c[..., 1] >= .55 * c[..., 0])   # (green at least .55 of red: a red surcoat or scarf is not skin)


LUM = np.array([.2126, .7152, .0722])


def face_colour(out, out0, col, P, a, smp, U, Vv, px, mask, nz, Hh, NB, FC, corr, dt):
    """RS-960: a human face from a 30k scan came out orange, red, grey or blotched, its features smeared. The picture is the truth for the
    skin's tone: the face's skin pixels (skin-hued, not dark, near their own median) in the head's box give its mean and spread per channel.
    The face's vertices are skin where the projection is near that colour (and, where the picture can't see, Pixal3D's own paint near its
    own colour there too), grown two rings over what the skin encloses (eyes, brows, lips). Then the features, by measurement: corr is how
    well the picture's light and dark lie on Pixal3D's own over the visible head after the fits (project's hcor). At faceT (.2) or more
    ('picture') every vertex the picture sees takes the picture's sample - its eyes and mouth; under it ('own') Pixal3D's own paint, which
    puts them where its geometry has them, its blotched colour pulled to the picture's skin hue. Either way the face is moved to the
    picture's skin mean and spread (faceSpread scales the spread). face: 'picture' or 'own' forces a route, false turns the step off."""
    n = len(P); cr = P[:, 2].max(); hd = (P[:, 2] > nz + .1 * Hh)
    hf = hd & (a > .5)
    if hf.sum() < 50: log('face: no front head'); return out
    h, w = px.shape[:2]
    u0, u1 = np.percentile(U[hf], [2, 98]); v0, v1 = np.percentile(Vv[hf], [2, 98])
    box = px[max(0, int(v0)):min(h, int(v1)), max(0, int(u0)):min(w, int(u1))].reshape(-1, 3); bm = mask[max(0, int(v0)):min(h, int(v1)), max(0, int(u0)):min(w, int(u1))].reshape(-1)
    sp = box[bm & skinlike(box)]
    if len(sp) < 600: log('face: too few skin pixels in the picture', len(sp)); return out
    md = np.median(sp, 0); sp = sp[np.linalg.norm(sp - md, axis=1) < .16]
    pm, ps = sp.mean(0), sp.std(0) + 1e-3
    # the face zone, found in the picture: its skin pixels in the head's box, closed over what the skin encloses (eyes, brows, mouth -
    # not the beard, the hair or a helmet, which lie round it), and the vertices the picture sees that land in it
    y0_, y1_, x0_, x1_ = max(0, int(v0)), min(h, int(v1)), max(0, int(u0)), min(w, int(u1)); bxp = px[y0_:y1_, x0_:x1_]
    sk2 = (mask[y0_:y1_, x0_:x1_] & skinlike(bxp) & (np.linalg.norm(bxp - md, axis=2) < .2)).astype(float); rz = max(2, int((x1_ - x0_) * float(RC.get('faceClose', .08))))
    cl = boxb((boxb(sk2, rz) > .02).astype(float), rz) > .98   # (closed: grown rz, shrunk back)
    zm = np.zeros((h, w), bool); zm[y0_:y1_, x0_:x1_] = cl
    ui_ = np.clip(np.round(U).astype(int), 0, w - 1); vi_ = np.clip(np.round(Vv).astype(int), 0, h - 1)
    zn = hd & (a > 0) & zm[vi_, ui_]
    global FZ; FZ = (zm, rz, md)
    wt = gsmooth(zn[:, None].astype(float), NB, 2)[:, 0]; wt = np.clip((wt - .15) / .5, 0, 1) * np.clip((P[:, 2] - (nz + .03 * Hh)) / (.12 * Hh), 0, 1)
    F = zn & (np.sqrt((((smp - pm) / ps) ** 2).mean(1)) < float(RC.get('faceTol', 2.2)))   # (its skin: near the picture's skin colour)
    if F.sum() < 40: log('face: too few skin vertices', int(F.sum())); return out
    # (corr: the head's fit, measured in project)
    route = FC if FC in ('picture', 'own') else ('picture' if corr >= float(RC.get('faceT', .2)) else 'own')
    base = np.where((a > 0)[:, None], smp, out0) if route == 'picture' else out   # (on the picture route every vertex the picture sees takes its sample: a face turns from the camera, and blending its sides with the fill smeared the eyes)
    S_ = F
    mb, sb = base[S_].mean(0), base[S_].std(0) + 1e-3; k_ = float(RC.get('faceSpread', 1))
    new = np.clip((base - mb) / sb * ps * k_ + pm, 0, 1)
    if route == 'own':
        Ln = new @ LUM; ch = new - Ln[:, None]; pc = pm - pm @ LUM; ch = pc + .35 * (ch - pc); new = np.clip(Ln[:, None] + ch, 0, 1)
    res = out.copy()
    if route == 'picture': res[hd] = out0[hd] * (dt[hd][:, None] if RC.get('faceDetail', False) else 1)   # (faceDetail off: Pixal3D's own shading detail is not multiplied onto the head - its paint has its own white eyes, which streaked across the picture's)   # (the picture lies on the head: the rest of it - hair, hat, crown - from the projection too, not Pixal3D's paint (headOwn), which left a short-haired scalp bald)
    res = res * (1 - wt[:, None]) + new * wt[:, None]   # (the face zone; a helmet, the fur and the hair round it keep theirs)
    if route == 'own':
        OW = RC.get('ownWhite')
        if OW:   # (RS-976 ownWhite [k, ring]: Pixal3D paints a face's eyes as white blots, and the own route keeps them - a blank white eye in a three-quarter view; points of the face zone brighter than the picture's skin mean by k of its spread take the picture's dark features' colour (the 6th percentile of its face zone: eyes, brows, lashes), by how far over, eased over a ring)
            zp_ = px[zm & mask]; dk_ = np.percentile(zp_, 6, axis=0) if len(zp_) > 50 else pm * .35
            inb = hd & (U > u0) & (U < u1) & (Vv > v0) & (Vv < v1) & (P[:, 1] < np.median(P[hd, 1]))   # (the head's front half, inside the face's box in the picture)
            Ln2 = res @ LUM; th_ = float(pm @ LUM) + float(OW[0]) * float(ps @ LUM); ov_ = np.clip((Ln2 - th_) / max(1e-3, .5 * float(ps @ LUM)), 0, 1) * inb
            ov_ = np.maximum(ov_, gsmooth(ov_[:, None], NB, int(OW[1]) if len(OW) > 1 else 1)[:, 0]) * inb; res = res * (1 - ov_[:, None]) + dk_[None, :] * ov_[:, None]
            log('ownWhite: threshold', round(th_, 3), 'points', int((ov_ > .5).sum()), 'dark', np.round(dk_, 3).tolist())
    log('face:', route, 'head fit correlation', round(corr, 3), 'picture skin', np.round(pm, 3).tolist(), 'spread', np.round(ps, 3).tolist(), 'was', np.round(mb, 3).tolist(), 'vertices', int(zn.sum()), 'skin pixels', len(sp))
    return res


FZ = None


def face_tex(out, P, nrm, a, U, Vv, px, mask, nz, Hh, NB):
    """RS-960 the face texture: vertex colours can't hold eyes and a mouth (a face is a few thousand vertices), so the face is drawn with
    a small crop of the picture, each face vertex at its place on it (the same projection its colour came from). The zone: the face's
    skin zone in the picture (face_colour's, closed over eyes, brows and mouth) grown by faceGrow (its share of the zone's width) to take
    in the beard and brows, inside the figure, on the head, facing the picture's camera (texFace: the facing, -ny, where the weight starts
    and ends) and seen by it. The weight runs smoothly to 0 over a few rings round it, so the texture fades into the vertex colours."""
    global FT
    if FZ is None: return out
    zm, rz, md = FZ; h, w = px.shape[:2]; g = int(max(1, rz * float(RC.get('faceGrow', 1.2))))
    zg = boxb(zm.astype(float), g) > .02; zg &= mask
    ui_ = np.clip(np.round(U).astype(int), 0, w - 1); vi_ = np.clip(np.round(Vv).astype(int), 0, h - 1)
    f0, f1 = RC.get('texFace', [.3, .6]); fcs = gsmooth(-nrm[:, 1:2], NB, int(RC.get('texFaceRings', 5)))[:, 0]; fc = np.clip((fcs - f0) / (f1 - f0), 0, 1)   # (the facing smoothed over a few rings: the face's sides fade out, but not its own hollows - eye sockets, the nose's sides, under the lip - which kept their smeared colours)
    hd = P[:, 2] > nz + .05 * Hh
    if RC.get('noseFit', True):   # (the texture's nose on the mesh's: the picture's face axis (the column its skin zone mirrors best about) and the mesh's nose tip (the face's most forward point, mid-face) lined up across, the head shifted with it; a nose a few pixels off doubled in a three-quarter view)
        ys, xs = np.nonzero(zm); Lm = px @ LUM.astype(np.float32)
        if len(xs) > 200:
            ya, yb = np.percentile(ys, [15, 85]).astype(int); xa, xb = np.percentile(xs, [5, 95]).astype(int); hw_ = (xb - xa) // 2; best = (-2, 0)
            for c in range(xa + hw_ // 2, xb - hw_ // 2 + 1):
                k = min(c - xa, xb - c, int(hw_ * .8))
                if k < 6: continue
                Lw = Lm[ya:yb, c - k:c]; Rw = Lm[ya:yb, c + 1:c + k + 1][:, ::-1]; Mw = zm[ya:yb, c - k:c] & zm[ya:yb, c + 1:c + k + 1][:, ::-1]
                if Mw.sum() < 100: continue
                l_, r_ = Lw[Mw] - Lw[Mw].mean(), Rw[Mw] - Rw[Mw].mean(); cc = float((l_ * r_).sum() / max(1e-9, np.sqrt((l_ * l_).sum() * (r_ * r_).sum())))
                if cc > best[0]: best = (cc, c)
            fz = np.nonzero(hd & (a > .3) & zm[np.clip(np.round(Vv).astype(int), 0, h - 1), np.clip(np.round(U).astype(int), 0, w - 1)] & (-nrm[:, 1] > .5))[0]
            if best[0] > .3 and len(fz) > 30:
                zz = P[fz, 2]; mid = fz[(zz > np.percentile(zz, 25)) & (zz < np.percentile(zz, 65))]; tip = mid[np.argmin(P[mid, 1])]
                d_ = best[1] - U[tip]
                if abs(d_) < .12 * (xb - xa):
                    U = U + d_ * np.clip((P[:, 2] - (nz - .05 * Hh)) / (.15 * Hh), 0, 1)
                log('noseFit: face axis', best[1], 'mirror', round(best[0], 3), 'nose at', round(float(U[tip] - d_ * 1), 1), 'shift', round(float(d_), 1), 'used' if abs(d_) < .12 * (xb - xa) else 'not used')
    ui_ = np.clip(np.round(U).astype(int), 0, w - 1); vi_ = np.clip(np.round(Vv).astype(int), 0, h - 1)
    z0 = (hd & (fc > 0) & zg[vi_, ui_]).astype(float)   # (seen by the picture or not: a hollow it can't see takes the picture there too)
    wt = np.clip(gsmooth(z0[:, None], NB, int(RC.get('texRings', 3)))[:, 0] * 1.6 - .3, 0, 1)
    wt *= fc * np.clip((P[:, 2] - (nz + .05 * Hh)) / (.1 * Hh), 0, 1)
    wt = gsmooth(wt[:, None], NB, 1)[:, 0]
    sel = wt > .02
    if sel.sum() < 50: log('face texture: no face'); return out
    u0, u1 = np.percentile(U[sel], [0, 100]); v0, v1 = np.percentile(Vv[sel], [0, 100])
    cx, cy = (u0 + u1) / 2, (v0 + v1) / 2; S = max(u1 - u0, v1 - v0) * 1.08 + 4
    x0, y0 = int(round(cx - S / 2)), int(round(cy - S / 2)); S = int(round(S))
    crop = np.ones((S, S, 3), np.float32)
    xa, ya, xb, yb = max(0, x0), max(0, y0), min(w, x0 + S), min(h, y0 + S); crop[ya - y0:yb - y0, xa - x0:xb - x0] = px[ya:yb, xa:xb]
    fu = np.clip((U - x0 + .5) / S, 0, 1); fv = np.clip(1 - (Vv - y0 + .5) / S, 0, 1)   # (v up: the game's texture is flipped)
    nr = gsmooth((wt > 0)[:, None].astype(float), NB, 2)[:, 0] > 0; fu[~nr] = 0; fv[~nr] = 0   # (off the face and its neighbours: 0, which packs small)
    FT = dict(crop=crop, fu=fu, fv=fv, w=wt)
    # the vertex colours under and round the texture baked from it (the picture, blurred to the vertices' spacing), so where the
    # weight is under 1 the blend shows no old smear (eyes and brows streaked across the cheeks) and the edge no seam
    pb = np.stack([boxb(px[..., q], max(1, int(S / 90))) for q in range(3)], 2); bk = gsmooth(sel[:, None].astype(float), NB, 3)[:, 0]; bk = np.clip(bk * 2, 0, 1) * (a > 0) * mask[vi_, ui_]   # (not where it lands on the backdrop: a neck's side came out white)
    out = out * (1 - bk[:, None]) + pb[vi_, ui_] * bk[:, None]
    log('face texture: crop', S, 'px at', (x0, y0), 'vertices', int(sel.sum()), 'full weight', int((wt > .95).sum()))
    return out


def project(me, P, col, J):
    """Pixal3D paints its own guess of the colours (a goblin's green came out brown), so the colours come from the picture the mesh
    was made from: the picture's figure (not-white pixels) fitted to the mesh's front silhouette by bounding box, each vertex that
    faces the front and is not hidden (a ray toward the camera) takes the picture's colour there; the rest are filled from the
    nearest coloured vertices, half the mean of their colour group (k-means on Pixal3D's colours), so the back keeps no face.
    Pixal3D's own brightness, against its smoothed self, is kept as detail (cavities darker, so wrinkles read)."""
    from mathutils.bvhtree import BVHTree
    ip = os.path.join(HERE, 'img', CFG.get('img', NAME + '.png')); im = bpy.data.images.load(ip); w, h = im.size
    px = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1, :, :3]   # (row 0 the top; a PNG's bytes as they are: sRGB)
    mask = (px.min(2) < float(RC.get('bgCut', .8))) | (px.max(2) - px.min(2) > .1)
    if RC.get('bgFlood'):   # (bgFlood: background only where the bright joins the picture's border - a pale face or a white beard inside the figure stays figure)
        br = ~mask; br0 = br.copy()
        if RC.get('bgEdge'):   # (RS-960 bgEdge: nor across an edge - a white apron or cap as bright as the backdrop is still walled off from it by its own outline; the gradient of the blurred brightness over this stops the flood)
            Lm = px.mean(2); Lb = Lm.copy()
            for _ in range(2): Lb = (Lb + np.roll(Lb, 1, 0) + np.roll(Lb, -1, 0) + np.roll(Lb, 1, 1) + np.roll(Lb, -1, 1)) / 5
            gx = (np.roll(Lb, -1, 1) - np.roll(Lb, 1, 1)) / 2; gy = (np.roll(Lb, -1, 0) - np.roll(Lb, 1, 0)) / 2; br &= np.hypot(gx, gy) * 4 < float(RC['bgEdge'])
        bg = np.zeros_like(br); bg[0, :] = br[0, :]; bg[-1, :] = br[-1, :]; bg[:, 0] = br[:, 0]; bg[:, -1] = br[:, -1]
        for _ in range(4000):
            nb = bg | np.roll(bg, 1, 0) | np.roll(bg, -1, 0) | np.roll(bg, 1, 1) | np.roll(bg, -1, 1); nb &= br
            if (nb == bg).all(): break
            bg = nb
        if RC.get('bgEdge'):
            for _ in range(2): bg = (bg | np.roll(bg, 1, 0) | np.roll(bg, -1, 0) | np.roll(bg, 1, 1) | np.roll(bg, -1, 1)) & br0   # (the edge pixels the flood stopped at, back to the backdrop)
        log('bgFlood: figure', int(mask.sum()), '->', int((~bg).sum()), 'pixels'); mask = ~bg
    rows = np.nonzero(mask.sum(1) >= 2)[0]; cols_ = np.nonzero(mask.sum(0) >= 2)[0]
    r0, r1, c0, c1 = rows[0], rows[-1], cols_[0], cols_[-1]
    x0, x1, z0, z1 = P[:, 0].min(), P[:, 0].max(), P[:, 2].min(), P[:, 2].max()
    sx = (c1 - c0) / (x1 - x0); sz = (r1 - r0) / (z1 - z0); log('picture figure', (r0, r1, c0, c1), 'scale x', round(sx, 1), 'z', round(sz, 1))
    # then fitted: scale, aspect and offset that best overlap the mesh's silhouette (its vertices and triangle centres, splatted at
    # a quarter size) with the picture's figure
    Tc = np.array([[t.vertices[0], t.vertices[1], t.vertices[2]] for t in me.loop_triangles]); S_ = np.vstack([P, P[Tc].mean(1)])
    D4 = 4; mk = mask[:h // D4 * D4, :w // D4 * D4].reshape(h // D4, D4, w // D4, D4).mean((1, 3)) > .5; mh, mw = mk.shape
    def iou(q):
        s_, ar, tx, ty = q; u = ((c0 + (S_[:, 0] - x0) * sx * s_ * ar - (c0 + c1) / 2) + (c0 + c1) / 2 + tx) / D4; v = ((r0 + (z1 - S_[:, 2]) * sz * s_ - (r0 + r1) / 2) + (r0 + r1) / 2 + ty) / D4
        g = np.zeros((mh, mw), bool); ok = (u >= 0) & (u < mw - 1) & (v >= 0) & (v < mh - 1); ui_, vi_ = u[ok].astype(int), v[ok].astype(int)
        for dy in (0, 1):
            for dx in (0, 1): g[vi_ + dy, ui_ + dx] = True
        return (g & mk).sum() / max(1, (g | mk).sum())
    q = [1.0, 1.0, 0.0, 0.0]; best = iou(q); log('fit by box: overlap', round(best, 3))
    for step in ((.02, .02, 8, 8), (.01, .01, 4, 4), (.005, .005, 2, 2), (.0025, .0025, 1, 1)):
        moved = True
        while moved:
            moved = False
            for k in range(4):
                for sg in (-1, 1):
                    q2 = list(q); q2[k] += sg * step[k]; v_ = iou(q2)
                    if v_ > best + 1e-5: best, q, moved = v_, q2, True
    log('fitted: scale', round(q[0], 4), 'aspect', round(q[1], 4), 'shift', q[2], q[3], 'overlap', round(best, 3))
    U = ((c0 + (P[:, 0] - x0) * sx * q[0] * q[1]) - (c0 + c1) / 2) + (c0 + c1) / 2 + q[2]; Vv = ((r0 + (z1 - P[:, 2]) * sz * q[0]) - (r0 + r1) / 2) + (r0 + r1) / 2 + q[3]
    NB = neighbours(me); n = len(P)
    lap = np.array([P[nb].mean(0) - P[i] if nb else np.zeros(3) for i, nb in enumerate(NB)]); nr_ = np.array([v.normal[:] for v in me.vertices]); cav = (lap * nr_).sum(1)
    cav = gsmooth(cav[:, None], NB, 2)[:, 0]; cav = cav - gsmooth(cav[:, None], NB, 8)[:, 0]; cav /= cav.std() + 1e-9   # (RS-960: how hollow each point is, at the scale of an eye)
    nrm = np.array([v.normal[:] for v in me.vertices]); H = z1 - z0; FMIN = float(RC.get('faceMin', .15)); FRAMP = float(RC.get('faceRamp', .35))
    bvh = BVHTree.FromPolygons([tuple(p) for p in P], [tuple(p.vertices) for p in me.polygons])
    vis = np.zeros(n, bool); OCC = float(RC.get('occTol', 0))
    for i in range(n):
        if -nrm[i, 1] < min(.1, FMIN): continue
        o = V(P[i]) + V((0, -1, 0)) * .002 * H; hit = bvh.ray_cast(o, V((0, -1, 0)), 10 * H)
        vis[i] = hit[0] is None or hit[3] < OCC * H   # (occTol: something only this near in front - a beard's own strands - doesn't hide it)
    # local correction (a coarse optical flow): in each block of the picture, the shift that best lines up Pixal3D's own brightness on
    # the visible vertices with the picture's (blurred), smoothed over the blocks and spread to the vertices by distance
    U0, V0 = U.copy(), Vv.copy()
    Lim = px @ np.array([.2126, .7152, .0722], dtype=np.float32)
    for _ in range(3): Lim = (Lim + np.roll(Lim, 1, 0) + np.roll(Lim, -1, 0) + np.roll(Lim, 1, 1) + np.roll(Lim, -1, 1)) / 5
    Lp = col @ np.array([.2126, .7152, .0722]); BS = int(RC.get('flowBlock', 64)); R_ = int(RC.get('flowReach', 24)); cen = []; sh = []
    for by in range(0, h, BS // 2):
        for bx in range(0, w, BS // 2):
            sel = np.nonzero(vis & (np.abs(U - bx) < BS / 2) & (np.abs(Vv - by) < BS / 2))[0]
            if len(sel) < 25 or Lp[sel].std() < .02: continue
            a0 = Lp[sel] - Lp[sel].mean(); bestc, bs_ = -2, (0, 0)
            for dy in range(-R_, R_ + 1, 2):
                for dx in range(-R_, R_ + 1, 2):
                    b0 = Lim[np.clip(np.round(Vv[sel] + dy).astype(int), 0, h - 1), np.clip(np.round(U[sel] + dx).astype(int), 0, w - 1)]; b0 = b0 - b0.mean()
                    c_ = (a0 * b0).sum() / max(1e-9, np.sqrt((a0 * a0).sum() * (b0 * b0).sum())) - .0004 * (dx * dx + dy * dy) / 4
                    if c_ > bestc: bestc, bs_ = c_, (dx, dy)
            if bestc > .3: cen.append((bx, by)); sh.append(bs_)
    if cen:
        cen = np.array(cen, float); sh = np.array(sh, float)
        sm = np.array([np.median(sh[np.hypot(*(cen - c).T) <= BS * .8], 0) for c in cen])   # (each block's shift, the median of its neighbours')
        d2 = ((U[:, None] - cen[None, :, 0]) ** 2 + (Vv[:, None] - cen[None, :, 1]) ** 2); wt = np.exp(-d2 / (2 * (BS * .6) ** 2)) + 1e-12
        fl = (wt @ sm) / wt.sum(1)[:, None]
        if RC.get('headNoFlow', True): fl *= 1 - np.clip((P[:, 2] - J['neck'].z) / (.1 * (J['crown'].z - J['neck'].z)), 0, 1)[:, None]   # (RS-960 headNoFlow: the head keeps the fitted projection - blocks this size are as big as the face, and their shifts smeared it)
        U = U + fl[:, 0]; Vv = Vv + fl[:, 1]
        log('flow: blocks', len(cen), 'shift mean', np.round(np.abs(sm).mean(0), 1), 'max', np.round(np.abs(sm).max(0), 1))
    # the head by its eyes: the yellow-or-bright eye spots of Pixal3D's colours (front, above the neck) matched to the picture's in the
    # head's rows; the head above the neck moved and scaled to fit them, fading out down the neck
    hsv = np.array([colorsys.rgb_to_hsv(*c) for c in col]); nz = J['neck'].z; Hh = J['crown'].z - nz
    head = (P[:, 2] > nz + .25 * Hh) & vis
    def eyes2(pts, val):
        if len(pts) < 4: return None
        xm_ = np.median(pts[:, 0]); L_ = pts[pts[:, 0] < xm_]; R_ = pts[pts[:, 0] >= xm_]
        if len(L_) < 2 or len(R_) < 2: return None
        return np.array([np.average(L_, 0, val[pts[:, 0] < xm_]), np.average(R_, 0, val[pts[:, 0] >= xm_])])
    isE = lambda H_, S_, V__: (H_ > .09) & (H_ < .2) & (S_ > .45) & (V__ > .35)
    me_ = np.nonzero(head & isE(hsv[:, 0], hsv[:, 1], hsv[:, 2]))[0]
    eM = eyes2(np.stack([U0[me_], V0[me_]], 1), hsv[me_, 1] * hsv[me_, 2]) if len(me_) else None
    mx_ = px.max(2); mn_ = px.min(2); Sat = (mx_ - mn_) / np.maximum(1e-3, mx_)
    ey = (px[:, :, 0] > px[:, :, 2] * 1.6) & (px[:, :, 1] > px[:, :, 2] * 1.5) & (Sat > .45) & (mx_ > .35)
    eI = None; eyed = False
    if eM is not None:   # (each of the picture's eyes looked for near the mesh's: the ears' edges are yellowish too)
        R0 = int(RC.get('eyeReach', 45)); got = []
        for e in eM:
            x0_, y0_ = int(e[0]) - R0, int(e[1]) - R0; win = ey[max(0, y0_):y0_ + 2 * R0, max(0, x0_):x0_ + 2 * R0]; yy, xx = np.nonzero(win)
            if len(xx) < 3: break
            wv = Sat[max(0, y0_):y0_ + 2 * R0, max(0, x0_):x0_ + 2 * R0][yy, xx]; got.append([np.average(xx, weights=wv) + max(0, x0_), np.average(yy, weights=wv) + max(0, y0_)])
        if len(got) == 2: eI = np.array(got)
    if eM is not None and eI is not None and np.linalg.norm(eM[1] - eM[0]) > 3:
        k_ = np.linalg.norm(eI[1] - eI[0]) / np.linalg.norm(eM[1] - eM[0]); cM = eM.mean(0); cI = eI.mean(0)
        if .7 < k_ < 1.4 and np.linalg.norm(cI - cM) < 60 and abs(eM[1][1] - eM[0][1]) < .25 * abs(eM[1][0] - eM[0][0]):   # (and the mesh's two eyes level: a tilted pair is an ear or a fang)
            f_ = np.clip((P[:, 2] - (nz - .1 * Hh)) / (.35 * Hh), 0, 1)
            U = U + f_ * ((cM[0] + (U0 - cM[0]) * k_ + (cI[0] - cM[0])) - U); Vv = Vv + f_ * ((cM[1] + (V0 - cM[1]) * k_ + (cI[1] - cM[1])) - Vv)
            log('eyes: mesh', np.round(eM, 1).tolist(), 'picture', np.round(eI, 1).tolist(), 'head scale', round(k_, 3)); eyed = True
        else: log('eyes: no good match', round(k_, 3), np.round(cI - cM, 1))
    else: log('eyes: not found', len(me_), eM is not None)
    if RC.get('headFit', True) and not eyed:   # (no eyes to go by: the head above the neck moved and scaled so Pixal3D's own light and dark (sockets, mouth, teeth) best line up with the picture's)
        hv_ = np.nonzero((P[:, 2] > nz + .15 * Hh) & vis)[0]
        if len(hv_) > 50:
            a0 = Lp[hv_] - Lp[hv_].mean(); cu, cv_ = U[hv_].mean(), Vv[hv_].mean()
            def cor(dx, dy, k):
                b0 = Lim[np.clip(np.round(cv_ + (Vv[hv_] - cv_) * k + dy).astype(int), 0, h - 1), np.clip(np.round(cu + (U[hv_] - cu) * k + dx).astype(int), 0, w - 1)]; b0 = b0 - b0.mean()
                return (a0 * b0).sum() / max(1e-9, np.sqrt((a0 * a0).sum() * (b0 * b0).sum()))
            c0_ = cor(0, 0, 1); best_ = (c0_, 0, 0, 1); RH = int(RC.get('headReach', 60))
            for k in (.9, .95, 1, 1.05, 1.1):
                for dy in range(-RH, RH + 1, 3):
                    for dx in range(-RH // 2, RH // 2 + 1, 3):
                        c_ = cor(dx, dy, k) - .00002 * (dx * dx + dy * dy)
                        if c_ > best_[0]: best_ = (c_, dx, dy, k)
            if best_[0] > c0_ + .05:
                _, dx, dy, k = best_; f_ = np.clip((P[:, 2] - (nz - .1 * Hh)) / (.35 * Hh), 0, 1)
                U = U + f_ * (cu + (U - cu) * k + dx - U); Vv = Vv + f_ * (cv_ + (Vv - cv_) * k + dy - Vv)
            log('head fit: correlation', round(c0_, 3), '->', round(best_[0], 3), 'shift', best_[1:], 'used' if best_[0] > c0_ + .05 else 'not used')
    if RC.get('faceFit', True):   # (RS-960 faceFit: the face's own fit at the scale of an eye - the picture's eye-sized light and dark (a band-pass of its brightness) against the geometry's hollows (eye sockets, the mouth's line, nostrils: cav), over the face's front; scaled per axis and shifted, the head above the neck moved with it. Head fit above matches Pixal3D's paint, whose eyes are white, and left the picture's eyes on the cheeks and brows)
        hv4 = (P[:, 2] > nz + .15 * Hh) & vis; cxf = np.median(P[hv4, 0]); hwf = np.percentile(np.abs(P[hv4, 0] - cxf), 90)
        fv = np.nonzero((P[:, 2] > nz + .2 * Hh) & (P[:, 2] < nz + .85 * Hh) & vis & (-nrm[:, 1] > .3) & (np.abs(P[:, 0] - cxf) < .75 * hwf))[0]
        if len(fv) > 150:
            fwp = np.percentile(U[fv], 97) - np.percentile(U[fv], 3); Lf = px @ LUM.astype(np.float32); r2 = max(2, int(fwp / 8))
            Bf = boxb(Lf, max(1, int(fwp / 40))) - boxb(boxb(Lf, r2), r2); A4 = -cav[fv]; A4 = A4 - A4.mean(); cu4, cv4 = U[fv].mean(), Vv[fv].mean()
            def cor4(sx, sy, dx, dy):
                b = Bf[np.clip(np.round(cv4 + (Vv[fv] - cv4) * sy + dy).astype(int), 0, h - 1), np.clip(np.round(cu4 + (U[fv] - cu4) * sx + dx).astype(int), 0, w - 1)]; b = b - b.mean()
                return float((A4 * b).sum() / max(1e-9, np.sqrt((A4 * A4).sum() * (b * b).sum())))
            c4 = cor4(1, 1, 0, 0); b4 = (c4, 1, 1, 0, 0); RR4 = max(3, int(fwp * float(RC.get('faceReach', .12))))
            for sx in (.88, .94, 1, 1.06, 1.12):
                for sy in (.88, .94, 1, 1.06, 1.12):
                    for dy in range(-RR4, RR4 + 1):
                        for dx in range(-RR4, RR4 + 1):
                            c_ = cor4(sx, sy, dx, dy) - .02 * (dx * dx + dy * dy) / (RR4 * RR4)
                            if c_ > b4[0]: b4 = (c_, sx, sy, dx, dy)
            if b4[0] > c4 + .04:
                _, sx, sy, dx, dy = b4; f_ = np.clip((P[:, 2] - (nz - .1 * Hh)) / (.35 * Hh), 0, 1)
                U = U + f_ * (cu4 + (U - cu4) * sx + dx - U); Vv = Vv + f_ * (cv4 + (Vv - cv4) * sy + dy - Vv)
            log('faceFit: face', round(fwp), 'px, correlation', round(c4, 3), '->', round(b4[0], 3), 'scale', b4[1:3], 'shift', b4[3:], 'used' if b4[0] > c4 + .04 else 'not used')
    hv3 = np.nonzero((P[:, 2] > nz + .15 * Hh) & vis)[0]; hcor = 0.0   # (RS-960: how well the picture now lies on the head - its light and dark against Pixal3D's own, over the head the picture sees: the face's route goes by it)
    if len(hv3) > 50:
        a3 = Lp[hv3] - Lp[hv3].mean(); b3 = Lim[np.clip(np.round(Vv[hv3]).astype(int), 0, h - 1), np.clip(np.round(U[hv3]).astype(int), 0, w - 1)]; b3 = b3 - b3.mean(); hcor = float((a3 * b3).sum() / max(1e-9, np.sqrt((a3 * a3).sum() * (b3 * b3).sum())))
    if RC.get('faceDump'): np.savez(os.path.join(OUT, NAME + '_face.npz'), P=P, U=U, V=Vv, cav=cav, vis=vis, ny=nrm[:, 1], Lp=Lp, col=col, nz=nz, Hh=Hh, T=np.array([t.vertices[:] for t in me.loop_triangles]))
    if RC.get('faceFlow', False):   # (RS-960 faceFlow: the face's own optical flow at its scale - small blocks over the face, each shifted so the picture's fine light and dark (eyes, brows, mouth) lines up with Pixal3D's own on the geometry; the 64 px flow above is coarser than an eye)
        fv = np.nonzero((P[:, 2] > nz + .1 * Hh) & vis & (-nrm[:, 1] > .25))[0]
        if len(fv) > 200:
            Lh_ = px @ LUM.astype(np.float32); fwp = np.percentile(U[fv], 97) - np.percentile(U[fv], 3)
            Lq_ = boxb(Lh_, max(1, int(fwp / 40))) - boxb(boxb(Lh_, max(2, int(fwp / 10))), max(2, int(fwp / 10)))   # (features of an eye's size: blurred a little, less a blur of a fifth of the face)
            Lo_ = -cav   # (the geometry's own hollows - eye sockets, the mouth's line, nostrils - are the picture's darks: Pixal3D's paint is no guide, it paints the eyes white)
            fu0, fu1 = np.percentile(U[fv], [3, 97]); fw_ = fu1 - fu0; BS_ = max(10, int(fw_ / float(RC.get('faceBlocks', 4)))); RR = max(3, int(BS_ * .45))
            fv0, fv1 = np.percentile(Vv[fv], [3, 97]); cen_, sh_ = [], []
            for by in np.arange(fv0, fv1, BS_ / 2):
                for bx in np.arange(fu0, fu1, BS_ / 2):
                    sel = fv[(np.abs(U[fv] - bx) < BS_ / 2) & (np.abs(Vv[fv] - by) < BS_ / 2)]
                    if len(sel) < 20 or Lo_[sel].std() < .01: continue
                    a0 = Lo_[sel] - Lo_[sel].mean(); best3 = (-2, 0, 0)
                    for dy in range(-RR, RR + 1):
                        for dx in range(-RR, RR + 1):
                            b0 = Lq_[np.clip(np.round(Vv[sel] + dy).astype(int), 0, h - 1), np.clip(np.round(U[sel] + dx).astype(int), 0, w - 1)]; b0 = b0 - b0.mean()
                            c_ = (a0 * b0).sum() / max(1e-9, np.sqrt((a0 * a0).sum() * (b0 * b0).sum())) - .15 * (dx * dx + dy * dy) / (RR * RR)
                            if c_ > best3[0]: best3 = (c_, dx, dy)
                    if best3[0] > .25: cen_.append((bx, by)); sh_.append(best3[1:])
            if len(cen_) >= 3:
                cen_ = np.array(cen_, float); sh_ = np.array(sh_, float)
                sm_ = np.array([np.median(sh_[np.hypot(*(cen_ - c).T) <= BS_ * 1.1], 0) for c in cen_])
                hv2 = np.nonzero(P[:, 2] > nz)[0]; d2 = ((U[hv2, None] - cen_[None, :, 0]) ** 2 + (Vv[hv2, None] - cen_[None, :, 1]) ** 2); wt_ = np.exp(-d2 / (2 * (BS_ * .7) ** 2))
                fl_ = (wt_ @ sm_) / (wt_.sum(1)[:, None] + 1e-6) * np.clip(wt_.sum(1) / .5, 0, 1)[:, None] * np.clip((P[hv2, 2] - nz) / (.15 * Hh), 0, 1)[:, None]
                U[hv2] += fl_[:, 0]; Vv[hv2] += fl_[:, 1]
                log('faceFlow: block', BS_, 'blocks', len(cen_), 'shift mean', np.round(np.abs(sm_).mean(0), 1), 'max', np.round(np.abs(sm_).max(0), 1))
            else: log('faceFlow: too few blocks', len(cen_))
    ui = np.clip(np.round(U).astype(int), 0, w - 1); vi = np.clip(np.round(Vv).astype(int), 0, h - 1)
    em = mask.copy()   # (the figure's edge eroded: a vertex sampled within edgeErode px of the background is filled instead, so no white rims)
    for _ in range(int(RC.get('edgeErode', 3))): em = em & np.roll(em, 1, 0) & np.roll(em, -1, 0) & np.roll(em, 1, 1) & np.roll(em, -1, 1)
    vis &= em[vi, ui]
    a = np.clip((-nrm[:, 1] - FMIN) / FRAMP, 0, 1) * vis   # (how squarely a vertex faces the picture: faceMin, faceRamp - lower for a face bent down)
    smp = np.zeros((n, 3))
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1): smp += px[np.clip(vi + dy, 0, h - 1), np.clip(ui + dx, 0, w - 1)]
    smp /= 9
    # the colour groups (k-means on Pixal3D's colours: they tell leather from skin, if not the hue)
    rng = np.random.default_rng(1); K = int(RC.get('groups', 5)); C = col[rng.choice(n, K, replace=False)]
    for _ in range(30):
        lab = np.argmin(((col[:, None] - C[None]) ** 2).sum(2), 1); C = np.array([col[lab == k].mean(0) if (lab == k).any() else C[k] for k in range(K)])
    okc = (a > .5) & (smp.min(1) < float(RC.get('bgCut', .8)) * .95)   # (a group's colour from its front samples, not the near-white ones a thin claw or rim picks up from the background)
    gm = np.array([np.median(smp[(lab == k) & okc], 0) if ((lab == k) & okc).sum() > 5 else np.median(smp[okc], 0) for k in range(K)])
    # fill outward from the coloured vertices
    F = np.where(a[:, None] > .5, smp, 0.0); known = a > .5; hop = np.zeros(n)
    for it in range(400):
        new = []
        for i in np.nonzero(~known)[0]:
            kk = [j for j in NB[i] if known[j]]
            if kk: new.append((i, F[kk].mean(0)))
        if not new: break
        for i, c in new: F[i] = c; known[i] = True; hop[i] = it + 1
    F[~known] = gm[lab[~known]]; hop[~known] = 99
    gb = .5 * np.clip((hop - 4) / 20, 0, 1)[:, None]   # (near the picture's edge - fingers, ear rims - the neighbours' colour; far round the back, half its group's)
    back = (1 - gb) * F + gb * gm[lab]
    if RC.get('symBack', True):   # (the back's fill averaged with its mirror image's: the picture's light falls from one side, so a fill spread round from the front leaves one half of the back darker)
        from mathutils.kdtree import KDTree
        cx_ = J['crown'].x; kd = KDTree(n)
        for i in range(n): kd.insert(V((2 * cx_ - P[i, 0], P[i, 1], P[i, 2])), i)
        kd.balance(); mi = np.array([kd.find(V(P[i]))[1] for i in range(n)])
        bk = a <= .5; back = np.where(bk[:, None], (back + back[mi]) / 2, back)
    BM = float(RC.get('backMirror', 0))
    if BM > 0:   # (RS-960 backMirror: below the neck, a point the picture can't see takes the colour of the front point opposite it, through the body's middle plane - a tabard, a robe or a coat is the same cloth behind; the fill alone left a blue tabard's back black and a white shirt's brown)
        from mathutils.kdtree import KDTree
        fr = np.nonzero(a > .5)[0]; kf = KDTree(len(fr))
        for t_, i in enumerate(fr): kf.insert(V(P[i]), t_)
        kf.balance(); yc = (J['neck'].y + J['pelvis'].y) / 2; R_ = float(RC.get('backReach', .05)) * H; zt = J['neck'].z - .01 * H
        for i in np.nonzero((a <= .5) & (P[:, 2] < zt))[0]:
            q_, t_, d_ = kf.find(V((P[i, 0], 2 * yc - P[i, 1], P[i, 2])))
            if t_ is None or d_ > R_: continue
            w_ = BM * (1 - a[i] / .5) * min(1, (zt - P[i, 2]) / (.03 * H)) * (1 - d_ / R_ * .5); back[i] = back[i] * (1 - w_) + smp[fr[t_]] * w_
    Lf_ = smp[a > .5] @ np.array([.2126, .7152, .0722]); cap = np.percentile(Lf_, 97) if len(Lf_) else 1; Lb_ = back @ np.array([.2126, .7152, .0722])
    back = back * np.minimum(1, cap / np.maximum(1e-4, Lb_))[:, None]   # (nothing filled round the back brighter than the picture's own brightest)
    out = a[:, None] * smp + (1 - a[:, None]) * back
    L = col @ np.array([.2126, .7152, .0722]); Ls = gsmooth(L[:, None], NB, int(RC.get('detailBlur', 10)))[:, 0]
    r = np.clip(L / np.maximum(1e-3, Ls), .55, 1.5); dk = float(RC.get('detail', .5)); df = dk * .5 + dk * .5 * (1 - a)
    out = np.clip(out * (r ** df)[:, None], 0, 1)
    out0 = out.copy()
    HO = float(RC.get('headOwn', 0))
    if HO > 0:   # (the head in Pixal3D's own paint, which puts eyes, teeth and muzzle where its geometry has them, colour-matched to the picture's head: each channel's mean and spread; a head bent away from the front takes the picture's colours in the wrong places)
        hd = P[:, 2] > nz + .1 * Hh; ref_ = hd & (a > .5)
        if ref_.sum() > 30:
            mc, sc_ = col[ref_].mean(0), col[ref_].std(0) + 1e-3; mo_, so_ = out[ref_].mean(0), out[ref_].std(0) * float(RC.get('headSpread', 1))   # (headSpread: more contrast than the picture's head, when its face came out flat)
            ct = np.clip((col - mc) / sc_ * so_ + mo_, 0, 1); f_ = HO * np.clip((P[:, 2] - (nz + .02 * Hh)) / (.2 * Hh), 0, 1)
            out = out * (1 - f_[:, None]) + ct * f_[:, None]; log('head in its own paint', int((f_ > 0).sum()), 'vertices, picture mean', np.round(mo_, 3), 'own mean', np.round(mc, 3))
    BO = float(RC.get('bodyOwn', 0))
    if BO > 0:   # (RS-969 bodyOwn: the whole hide in Pixal3D's own paint, matched to the picture where the picture sees it (each channel's mean and spread) - a glossy picture's highlights spread round the back as grey, the mesh's own paint is even all round)
        ref_ = a > .5
        if ref_.sum() > 30:
            mc, sc_ = np.median(col[ref_], 0), col[ref_].std(0) + 1e-3; mo_, so_ = np.median(out[ref_], 0), .7 * out[ref_].std(0)   # (medians: the highlights left out)
            ct = np.clip((col - mc) / sc_ * so_ + mo_, 0, 1); out = out * (1 - BO) + ct * BO; log('body in its own paint, picture mean', np.round(mo_, 3), 'own mean', np.round(mc, 3))
    FC = RC.get('face', True)
    if FC:   # (RS-960 the face: its skin tone is the picture's, measured; its features from whichever paint lines up with the geometry)
        out = face_colour(out, out0 / (r ** df)[:, None], col, P, a, smp, U, Vv, px, mask, nz, Hh, NB, FC, hcor, r ** df)   # (the projection without Pixal3D's light and dark multiplied in: its eyes are white slits)
        if RC.get('faceTex', True): out = face_tex(out, P, nrm, a, U, Vv, px, mask, nz, Hh, NB)
    WC = RC.get('wingCap')
    if WC and WM is not None and WM.sum() > 30:   # (RS-961 wingCap [percentile, blur]: feathers' edges caught the picture's white backdrop through the gaps - bright specks; a wing point brighter than the wing's own percentile is brought down to it, after a blur over the wing)
        Lw_ = out @ np.array([.2126, .7152, .0722]); capw = np.percentile(Lw_[WM], float(WC[0])); f_ = np.minimum(1, capw / np.maximum(1e-4, Lw_))
        f_ = np.where(WM, f_, 1); f_ = gsmooth(f_[:, None], NB, int(WC[1]))[:, 0] if len(WC) > 1 and WC[1] else f_; f_ = np.where(WM, np.minimum(f_, 1), 1)
        out = out * f_[:, None]; log('wingCap: luminance capped at', round(float(capw), 3), 'on', int((f_ < .98).sum()), 'wing points')
    log('front-coloured', int((a > .5).sum()), 'of', n, 'groups', [round(float(x), 2) for x in gm.mean(1)])
    # a check: the picture, with the mesh's vertices on it (green coloured from it, red filled)
    ov = px * .5
    for i in range(0, n, 2): ov[vi[i], ui[i]] = (0, 1, 0) if a[i] > .5 else (1, 0, 0)
    oi = bpy.data.images.new('ov', w, h); oi.pixels[:] = np.concatenate([ov[::-1], np.ones((h, w, 1), np.float32)], 2).ravel().tolist()
    oi.filepath_raw = os.path.join(OUT, NAME + '_proj.png'); oi.file_format = 'PNG'; oi.save()
    return out


def find_joints(P, T):
    TZ = P[T][:, :, 2]
    zmin, zmax = P[:, 2].min(), P[:, 2].max(); H = zmax - zmin
    xm = (P[:, 0].min() + P[:, 0].max()) / 2
    if RC.get('cxTrunk'): xm = float(np.median(P[P[:, 2] > zmin + .5 * H, 0]))   # (the middle from the upper body: a tail out to one side moves the box's middle)
    ZS = zmin + H * np.arange(0.004, 0.999, 0.004)
    S = [section(P, T, TZ, z) for z in ZS]
    log('height', round(H, 4), 'ground', round(zmin, 4), 'slices', len(ZS))
    zi = lambda z: int(np.clip(round((z - zmin) / H / 0.004 - 1), 0, len(ZS) - 1))
    spans = lambda L, cx: L.x0 < cx < L.x1
    wingish = lambda q, z: WPL is not None and q.cy > WPL[0][0] + WPL[0][1] * abs(q.cx - xm) + WPL[0][2] * (z - WPL[2]) - 2 * WPL[1]   # (RS-961: a loop on the wing sheet, not an arm)

    def track(i, L, d, side, cx, jump):
        path = [(ZS[i], L)]
        while 0 <= i + d < len(ZS):
            i += d
            c = [q for q in S[i] if not spans(q, cx) and (q.cx - cx) * side > 0 and not wingish(q, ZS[i])]
            if not c: break
            q = min(c, key=lambda q: math.hypot(q.cx - L.cx, q.cy - L.cy))
            if math.hypot(q.cx - L.cx, q.cy - L.cy) > jump: break
            path.append((ZS[i], q)); L = q
        return path

    # legs: the loops either side of the middle just above the feet, followed up to where they join
    cx = xm; legs = {}
    i0 = zi(zmin + float(RC.get('ankleH', .08)) * H)   # (ankleH: where the legs are looked for; higher when a tail lies by the feet)
    for s in (-1, 1):
        c = [q for q in S[i0] if not spans(q, cx) and (q.cx - cx) * s > 0 and abs(q.cx - cx) < .25 * H]
        if not c: raise RuntimeError('no leg on side %d at the ankles (cx %.4f, loops %s)' % (s, cx, [(round(q.x0, 3), round(q.x1, 3)) for q in S[i0]]))
        L = min(c, key=lambda q: abs(q.cx - cx)); legs[s] = track(i0, L, 1, s, cx, .04 * H) + []
        legs[s] = track(i0, L, -1, s, cx, .04 * H)[::-1][:-1] + legs[s]
    cx = (np.mean([L.cx for z, L in legs[-1][:5]]) + np.mean([L.cx for z, L in legs[1][:5]])) / 2
    crotch = min(legs[-1][-1][0], legs[1][-1][0]) + .002 * H
    if RC.get('crotchH'): crotch = zmin + float(RC['crotchH']) * H   # (RS-969 crotchH: the crotch set by hand, a fraction of the height - the vine horror's vines bridge its legs low down, so the trace stops at its shins)
    log('legs: top', round(legs[-1][-1][0], 4), round(legs[1][-1][0], 4), 'crotch', round(crotch, 4), '(%.3f H)' % ((crotch - zmin) / H), 'cx', round(cx, 4))

    # arms: the outermost loop on each side at mid height (not a finger), followed up to the armpit and down to the tips
    arms = {}
    for s in (-1, 1):
        best = None
        az = RC.get('armZ', [.35, .75])   # (RS-961 armZ: the heights the arm's seed is looked for at; lower for wings, whose inner edge by the shoulders lies further out than the arms)
        for i in range(zi(zmin + az[0] * H), zi(zmin + az[1] * H)):
            for q in S[i]:
                if spans(q, cx) or (q.cx - cx) * s <= 0 or q.per < .05 * H or wingish(q, ZS[i]): continue
                if best is None or abs(q.cx - cx) > abs(best[1].cx - cx): best = (i, q)
        if best is None: raise RuntimeError('no arm on side %d' % s)
        up = track(best[0], best[1], 1, s, cx, .05 * H); dn = track(best[0], best[1], -1, s, cx, .05 * H)
        arms[s] = up[::-1] + dn[1:]   # from the armpit down to the tips
        log('arm', s, 'seed z', round(ZS[best[0]], 4), 'armpit', round(arms[s][0][0], 4), 'tip', round(arms[s][-1][0], 4), 'out', round(abs(best[1].cx - cx), 4))

    # the trunk's width up the body, for the neck and head
    def width(z):
        c = [q for q in S[zi(z)] if spans(q, cx)]
        return (max(q.x1 for q in c) - min(q.x0 for q in c), np.mean([q.cy for q in c])) if c else (None, None)

    J = {}
    for s in (-1, 1):
        ap = arms[s]; zap = ap[0][0]; L0 = ap[0][1]
        near = np.nonzero((np.abs(P[:, 0] - L0.cx) < .03 * H) & (np.abs(P[:, 1] - L0.cy) < .05 * H) & (P[:, 2] > zap))[0]
        ztop = P[near, 2].max() if len(near) else zap + .06 * H
        zsh = zap + .55 * (min(ztop, zap + .12 * H) - zap)
        up = [(z, L) for z, L in ap if z > zap - .14 * H] or ap[:3]
        J['sh', s] = V((fitline([z for z, _ in up], [L.cx for _, L in up], zsh), np.mean([L.cy for _, L in up[:4]]), zsh))
        if RC.get('shH'): J['sh', s] = V((cx + s * float(RC.get('shX', .12)) * H, np.mean([L.cy for _, L in up[:4]]), zmin + float(RC['shH']) * H))   # (RS-982 shH, shX: the shoulder set by hand, its height and its distance out as fractions of the height - a robe's wide sleeves join the robe at the hands, and the trace put the shoulders there)
        pts = [J['sh', s]] + [V((L.cx, L.cy, z)) for z, L in ap]
        ac = [0.0]
        for a, b in zip(pts, pts[1:]): ac.append(ac[-1] + (b - a).length)
        tot = ac[-1]
        at = lambda u: next((pts[k - 1].lerp(pts[k], (u * tot - ac[k - 1]) / max(1e-9, ac[k] - ac[k - 1])) for k in range(1, len(pts)) if ac[k] >= u * tot), pts[-1])
        # the wrist: the narrowest section between 0.68 and 0.84 of the way down the arm
        cand = [(L.per, k) for k, (z, L) in enumerate(ap, 1) if .68 * tot <= ac[k] <= .84 * tot]
        uw = ac[min(cand)[1]] / tot if cand else .76
        J['wr', s] = at(uw); J['el', s] = at(uw * .56); J['tip', s] = pts[-1].copy()
        log('arm', s, 'len', round(tot, 4), 'wrist at', round(uw, 3), 'shoulder top', round(ztop, 4))
    zsh = (J['sh', -1].z + J['sh', 1].z) / 2
    zs = [z for z in ZS if z > zmax - .2 * H]
    zhm = max(zs, key=lambda z: width(z)[0] or 0)
    zn = min([z for z in ZS if zsh < z < zhm and width(z)[0]] or [zsh + .06 * H], key=lambda z: width(z)[0])
    J['neck'] = V((cx, width(zn)[1] if width(zn)[1] is not None else 0, zn - .01 * H))
    J['crown'] = V((cx, J['neck'].y, zmax))
    log('neck at', round(zn, 4), 'width', round(width(zn)[0], 4), 'head widest', round(zhm, 4), round(width(zhm)[0], 4))
    zhip = crotch + .03 * H; zank = zmin + .045 * H; zkn = zank + .5 * (zhip - zank)
    for s in (-1, 1):
        lp = legs[s]; zz = [z for z, _ in lp]
        sel = [(z, L) for z, L in lp if z > zkn - .05 * H]
        if len(sel) < 3: sel = lp[-6:]   # (RS-969: a trace that stopped low (crotchH set by hand) - the hip on the line through its top points)
        J['hip', s] = V((fitline([z for z, _ in sel], [L.cx for _, L in sel], zhip), fitline([z for z, _ in sel], [L.cy for _, L in sel], zhip), zhip))
        kn = min(lp, key=lambda q: abs(q[0] - zkn))[1]; J['knee', s] = V((kn.cx, kn.cy, zkn))
        an = min(lp, key=lambda q: abs(q[0] - (zmin + .085 * H)))[1]; J['ank', s] = V((an.cx, an.cy, zank))
        ft = np.nonzero((P[:, 2] < zank) & (np.abs(P[:, 0] - an.cx) < .08 * H) & ((P[:, 0] - cx) * s > 0))[0]
        k = ft[np.argmin(P[ft, 1])] if len(ft) else None
        J['toe', s] = V((P[k, 0] if k is not None else an.cx, P[k, 1] if k is not None else an.cy - .07 * H, zmin + .01 * H))
    wz = width(zhip + .03 * H)
    pz = zhip + .025 * H
    y0 = ((J['hip', -1].y + J['hip', 1].y) / 2 + (wz[1] if wz[1] is not None else J['hip', -1].y)) / 2
    J['pelvis'] = V((cx, y0, pz)); J['waist'] = V((cx, y0, pz + .36 * (J['neck'].z - pz)))
    # both sides as one, mirrored (the game mirrors the right side)
    mir = lambda v: V((2 * cx - v.x, v.y, v.z))
    for k in ('sh', 'el', 'wr', 'tip', 'hip', 'knee', 'ank', 'toe'):
        a = (J[k, -1] + mir(J[k, 1])) / 2
        if RC.get('armFrom') in (-1, 1) and k in ('sh', 'el', 'wr', 'tip'): a = J[k, -1].copy() if RC['armFrom'] == -1 else mir(J[k, 1])   # (RS-976 armFrom: one side's arm, mirrored - an arm hanging close to an apron was traced down into it on the other side, 0.53 H long against 0.35, and the average hung the hand bone in the apron)
        J[k, -1] = a; J[k, 1] = mir(a)
    # overrides: a height, [x, y, z] for the right side, or {x:, y:, z:}
    for k, v in OV.items():
        keys = [(k, -1), (k, 1)] if (k, -1) in J else [k] if k in J else []
        if not keys: log('override ignored', k); continue
        for kk in keys:
            p = J[kk]
            if isinstance(v, (int, float)): p.z = v
            elif isinstance(v, list): p.x, p.y, p.z = v
            else:
                for a_, x in v.items(): setattr(p, a_, x)
            if kk != k and kk[1] == 1: J[kk] = mir(J[k, -1])
        log('override', k, v)
    return J, dict(H=H, zmin=zmin, cx=cx, y0=J['pelvis'].y, crotch=crotch)


# ---------------------------------------------------------------- the tail
def find_tail(me, P, J, D):
    """A tail: the limb that leaves the body behind the pelvis. The seed is where a ray from the pelvis straight back leaves the
    body; geodesic distances (Dijkstra over the edges) from there; the tip is the furthest vertex that lies clear of the legs, arms
    and trunk (tailClear, x H) below the waist; the path back to the seed, pulled into the tail's middle (the centroid of the
    vertices near each point and at about its geodesic distance), is the tail's centre line. Returns {root, line, g, seed} or None"""
    import heapq
    from mathutils.bvhtree import BVHTree
    H = D['H']; NB = neighbours(me); n = len(P); A = lambda k: np.array(J[k][:])
    sg = [('pelvis', 'waist'), ('waist', 'neck'), ('neck', 'crown')]
    for s in (-1, 1): sg += [(('hip', s), ('knee', s)), (('knee', s), ('ank', s)), (('ank', s), ('toe', s)), (('sh', s), ('el', s)), (('el', s), ('wr', s)), (('wr', s), ('tip', s))]
    dbody = np.min(np.stack([segd(P, A(a), A(b)) for a, b in sg], 1), 1)
    bvh = BVHTree.FromPolygons([tuple(p) for p in P], [tuple(p.vertices) for p in me.polygons])
    pel = J['pelvis']; zs = float(RC.get('tailZ', pel.z - .02 * H)); o = V((pel.x, pel.y, zs))
    hit = bvh.ray_cast(o, V((0, 1, 0)), H)
    if hit[0] is None: log('tail: no surface behind the pelvis'); return None
    seed = int(np.argmin(np.linalg.norm(P - np.array(hit[0][:]), axis=1)))
    g = np.full(n, np.inf); par = np.full(n, -1); g[seed] = 0; hq = [(0.0, seed)]
    while hq:
        d, i = heapq.heappop(hq)
        if d > g[i]: continue
        for j in NB[i]:
            nd = d + float(np.linalg.norm(P[i] - P[j]))
            if nd < g[j]: g[j] = nd; par[j] = i; heapq.heappush(hq, (nd, j))
    cand = np.nonzero((dbody > float(RC.get('tailClear', .1)) * H) & (P[:, 2] < J['waist'].z) & np.isfinite(g) & (~WM if WM is not None else True))[0]
    if RC.get('tailBack') is not None: cand = cand[P[cand, 1] > pel.y + float(RC['tailBack']) * H]   # (RS-978 tailBack: the tip only behind the pelvis by this share of H - the werewolf's search ran round a thigh to a point before the knee)
    if not len(cand): log('tail: nothing clear of the body'); return None
    tip = int(cand[np.argmax(g[cand])])
    if g[tip] < .2 * H: log('tail: too short', round(g[tip] / H, 3)); return None
    path = [tip]
    while path[-1] != seed: path.append(int(par[path[-1]]))
    path = path[::-1]; R = .05 * H; line = []
    for gd in np.arange(0, g[tip], .035 * H):
        k = path[int(np.argmin(np.abs(g[path] - gd)))]; near = np.nonzero((np.linalg.norm(P - P[k], axis=1) < R) & (np.abs(g - g[k]) < .03 * H))[0]
        line.append(P[near].mean(0) if len(near) else P[k])
    line.append(P[tip].copy())
    root = np.array([pel.x, (pel.y + hit[0].y) / 2, zs])   # (inside the body, half-way from the pelvis to the back)
    log('tail: seed', np.round(P[seed], 4).tolist(), 'tip', np.round(P[tip], 4).tolist(), 'length', round(g[tip] / H, 3), 'H, line points', len(line))
    return dict(root=root, line=[root] + line[1:], g=g, seed=seed)


# ---------------------------------------------------------------- weights
def segd(p, a, b):
    ab = b - a; t = np.clip(((p - a) @ ab) / max(1e-12, ab @ ab), 0, 1)
    return np.linalg.norm(p - (a[None, :] + t[:, None] * ab[None, :]), axis=1)


def weigh(mo, me, P, T, col, J, D, TA=None):
    sc = bpy.context.scene; H = D['H']; u = H / .88   # (rigk.py's distances were for a body .88 tall)
    arm = bpy.data.armatures.new('rig'); ao = bpy.data.objects.new('rig', arm); sc.collection.objects.link(ao)
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = ao; ao.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); eb = arm.edit_bones
    def bone(n, h, t, par=None, con=False):
        b = eb.new(n); b.head = h; b.tail = t
        if par: b.parent = eb[par]; b.use_connect = con
    bone('hips', J['pelvis'], J['waist']); bone('chest', J['waist'], J['neck'], 'hips', True); bone('head', J['neck'], J['crown'], 'chest', True)
    for s, sd in ((-1, 'R'), (1, 'L')):
        bone('thigh.' + sd, J['hip', s], J['knee', s], 'hips'); bone('shin.' + sd, J['knee', s], J['ank', s], 'thigh.' + sd, True); bone('foot.' + sd, J['ank', s], J['toe', s], 'shin.' + sd, True)
        bone('upper.' + sd, J['sh', s], J['el', s], 'chest'); bone('fore.' + sd, J['el', s], J['wr', s], 'upper.' + sd, True); bone('hand.' + sd, J['wr', s], J['tip', s], 'fore.' + sd, True)
    if WINGS:
        for s, sd in ((-1, 'R'), (1, 'L')): bone('wa.' + sd, J['wgr', s], J['wge', s], 'chest'); bone('wb.' + sd, J['wge', s], J['wgt', s], 'wa.' + sd, True)
    TL = []
    if TA:   # (the tail as a chain of bones along its centre line, every one counted as the game's one tail bone, 16)
        ln = TA['line']; idx = sorted(set(np.linspace(0, len(ln) - 1, min(len(ln), 7)).round().astype(int).tolist()))
        for k in range(len(idx) - 1):
            nm = 'tail%d' % k; bone(nm, V(ln[idx[k]]), V(ln[idx[k + 1]]), 'tail%d' % (k - 1) if k else 'hips', k > 0); TL.append(nm)
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.select_all(action='DESELECT'); mo.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    names = [g.name for g in mo.vertex_groups]; n = len(P)
    Wd = [dict() for _ in range(n)]
    for v in me.vertices:
        for g in v.groups:
            if g.weight > 0 and (names[g.group] in GB or names[g.group] in TL): b = 16 if names[g.group] in TL else GB.index(names[g.group]); Wd[v.index][b] = Wd[v.index].get(b, 0) + g.weight
    nz = sum(1 for w in Wd if not w); log('bone heat per bone', {GB[b] if b < len(GB) else b: round(sum(w.get(b, 0) for w in Wd)) for b in range(len(GB))})
    if nz > .01 * n:   # (bone heat failed on part of the body - fur and folds make its solver give up: weigh a clean voxel copy instead, and take each vertex's weights from the nearest point of it)
        from mathutils.kdtree import KDTree
        cp = mo.copy(); cp.data = mo.data.copy(); cp.parent = None; cp.matrix_world = mo.matrix_world.copy(); sc.collection.objects.link(cp)
        for m_ in list(cp.modifiers): cp.modifiers.remove(m_)
        cp.vertex_groups.clear()
        bpy.ops.object.select_all(action='DESELECT'); cp.select_set(True); bpy.context.view_layer.objects.active = cp
        rm = cp.modifiers.new('r', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = float(RC.get('voxel', .007)) * H; bpy.ops.object.modifier_apply(modifier='r')
        if len(cp.data.polygons) > 60000: dm = cp.modifiers.new('d', 'DECIMATE'); dm.ratio = 60000 / len(cp.data.polygons); bpy.ops.object.modifier_apply(modifier='d')
        bm_ = bmesh.new(); bm_.from_mesh(cp.data); bmesh.ops.remove_doubles(bm_, verts=bm_.verts, dist=1e-4 * H); bmesh.ops.dissolve_degenerate(bm_, edges=bm_.edges, dist=1e-4 * H)
        bmesh.ops.triangulate(bm_, faces=bm_.faces)
        bm_.verts.ensure_lookup_table(); isl_ = {}; seen_ = set()   # (only the biggest piece: a loose bit that sees no bone leaves the heat solver singular)
        for v0 in bm_.verts:
            if v0.index in seen_: continue
            st_ = [v0]; seen_.add(v0.index); grp_ = []
            while st_:
                v_ = st_.pop(); grp_.append(v_)
                for e_ in v_.link_edges:
                    o_ = e_.other_vert(v_)
                    if o_.index not in seen_: seen_.add(o_.index); st_.append(o_)
            isl_[v0.index] = grp_
        big_ = max(isl_.values(), key=len); bs_ = set(v.index for v in big_)
        bmesh.ops.delete(bm_, geom=[v for v in bm_.verts if v.index not in bs_], context='VERTS')
        log('voxel copy pieces', len(isl_), 'kept', len(big_)); bm_.to_mesh(cp.data); bm_.free(); cp.data.update()
        SC_ = float(RC.get('heatScale', 10)); cp.scale = (SC_,) * 3; ao.scale = (SC_,) * 3; bpy.context.view_layer.update()   # (bone heat's solver is happier at a larger size)
        bpy.ops.object.select_all(action='DESELECT'); cp.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao
        bpy.ops.object.parent_set(type='ARMATURE_AUTO'); ao.scale = (1, 1, 1); bpy.context.view_layer.update()
        cn = [g.name for g in cp.vertex_groups]; cw = [dict() for _ in cp.data.vertices]
        for v in cp.data.vertices:
            for g in v.groups:
                if g.weight > 0 and (cn[g.group] in GB or cn[g.group] in TL): b = 16 if cn[g.group] in TL else GB.index(cn[g.group]); cw[v.index][b] = cw[v.index].get(b, 0) + g.weight
        kd = KDTree(len(cp.data.vertices))
        for v in cp.data.vertices:
            if cw[v.index]: kd.insert(v.co, v.index)
        kd.balance(); Wd = []
        for p in P:
            d_ = {}; got = kd.find_n(V(p), 4); tw = 0
            for co, k, dist in got:
                f_ = 1 / max(1e-6, dist); tw += f_
                for b_, x in cw[k].items(): d_[b_] = d_.get(b_, 0) + x * f_
            Wd.append({b_: x / tw for b_, x in d_.items()} if tw else {})
        log('bone heat failed on', nz, 'vertices: weighed a voxel copy of', len(cp.data.vertices), 'vertices instead; still unweighted', sum(1 for w in Wd if not w))
        bpy.data.objects.remove(cp)
    A = lambda k: np.array(J[k][:])
    # the nearest bone, for whatever bone heat left unweighted
    segs = [(0, 'pelvis', 'waist'), (1, 'waist', 'neck'), (2, 'neck', 'crown')]
    for s, sd in ((-1, 0), (1, 6)):
        segs += [(3 + sd, ('hip', s), ('knee', s)), (4 + sd, ('knee', s), ('ank', s)), (5 + sd, ('ank', s), ('toe', s)), (6 + sd, ('sh', s), ('el', s)), (7 + sd, ('el', s), ('wr', s)), (8 + sd, ('wr', s), ('tip', s))]
    DS = np.stack([segd(P, A(a), A(b)) for _, a, b in segs] + ([segd(P, np.array(TA['line'][k]), np.array(TA['line'][k + 1])) for k in range(len(TA['line']) - 1)] if TA else []), 1)
    if TA: segs += [(16, None, None)] * (len(TA['line']) - 1)
    if WINGS:
        ws_ = [(17, ('wgr', -1), ('wge', -1)), (18, ('wge', -1), ('wgt', -1)), (19, ('wgr', 1), ('wge', 1)), (20, ('wge', 1), ('wgt', 1))]
        DS = np.concatenate([DS, np.stack([segd(P, A(a), A(b)) for _, a, b in ws_], 1)], 1); segs += ws_
    zero = 0
    for i in range(n):
        if not Wd[i]: zero += 1; Wd[i] = {segs[int(np.argmin(DS[i]))][0]: 1.0}
    if RC.get('capeFix'):   # (RS-971 capeFix: a cloak hanging from the shoulders lies far behind the spine and bone heat gives it to the head - below the neck, the head's share goes to the chest above the waist and the hips below it)
        nz_ = J['neck'].z - .02 * u; wz_ = J['waist'].z; nc_ = 0
        for i in range(n):
            h_ = Wd[i].get(2, 0)
            if h_ > 0 and P[i][2] < nz_:
                w_ = dict(Wd[i]); del w_[2]; tb_ = 1 if P[i][2] > wz_ else 0; w_[tb_] = w_.get(tb_, 0) + h_; Wd[i] = w_; nc_ += 1
        log('capeFix: points below the neck off the head', nc_)
    # skin: near the colour of the hands
    fore = np.minimum(segd(P, A(('el', -1)), A(('wr', -1))), segd(P, A(('el', 1)), A(('wr', 1))))   # (skin: the forearms' colour; fingertips run pink)
    fz = col[fore < .025 * u]; fz = fz[np.argsort(fz.sum(1))][len(fz) // 4: len(fz) * 3 // 4]
    FREF = fz.mean(0) if len(fz) else np.array([.5, .6, .4]); FH, FS, FV = colorsys.rgb_to_hsv(*FREF)
    # by chromaticity (the r:g:b mix, whatever the shading) near the forearms', not too dark; then a neighbour majority to clean specks
    ch = col / np.maximum(1e-4, col.sum(1, keepdims=True)); fch = FREF / max(1e-4, FREF.sum()); V_ = col.max(1)
    KC = ((np.linalg.norm(ch - fch, axis=1) < float(RC.get('skinTol', .035))) & (V_ > FV * .55)).astype(int)
    bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); NB = [[e.other_vert(v).index for e in v.link_edges] for v in bm.verts]; bm.free()
    for it in range(2):
        KC = np.array([1 if (KC[i] + sum(KC[j] for j in NB[i])) * 2 > len(NB[i]) + 1 else 0 for i in range(n)])
    # fill the skin's dark creases: a dark non-skin island of fewer than ISL vertices inside the skin becomes skin
    ISL = int(RC.get('skinIsland', 60)); seen = np.zeros(n, bool)
    for i0 in range(n):
        if KC[i0] or seen[i0]: continue
        st = [i0]; seen[i0] = True; isl = []
        while st:
            i = st.pop(); isl.append(i)
            for j in NB[i]:
                if not KC[j] and not seen[j]: seen[j] = True; st.append(j)
        if len(isl) < ISL and V_[isl].mean() < FV * .9: KC[isl] = 1   # (dark creases only: eyes and teeth are bright and keep their own colour)
    KC = KC.tolist()
    log('skin ref', [round(x, 3) for x in FREF], 'skin verts', sum(KC), 'unweighted', zero)
    # below the hips: cloth hanging off the legs goes with the hips; a hem part-way
    hipz = J['hip', -1].z; legd = np.minimum.reduce([np.minimum.reduce([segd(P, A(('hip', s)), A(('knee', s))), segd(P, A(('knee', s)), A(('ank', s))), segd(P, A(('ank', s)), A(('toe', s)))]) for s in (-1, 1)])
    armd = np.minimum.reduce([segd(P, A(('sh', s)), A(('el', s))) for s in (-1, 1)] + [segd(P, A(('el', s)), A(('tip', s))) for s in (-1, 1)])
    nh = nhem = 0; LEG = set(LEGB[-1] + LEGB[1])
    for i in range(n):
        p = P[i]
        if p[2] > hipz + .02 * u or armd[i] < .05 * u or p[2] < J['ank', -1].z + .03 * u: continue   # (not the feet: claws reach far from the leg)
        w = Wd[i]; dl = legd[i]
        if sum(f for b, f in w.items() if b in ARMB[-1] + ARMB[1]) > .25: continue   # (a hand hanging by the hips stays a hand)
        if w.get(16, 0) > .2 or sum(w.get(b, 0) for b in WINGB) > .2: continue   # (nor is the tail or a wing cloth)
        if dl > float(RC.get('clothDist', .075)) * u: Wd[i] = {0: 1.0}; nh += 1; continue   # (clothDist: how far from the leg's bones a point must lie to be cloth; more for thick fur legs, the yeti)
        if HEM and KC[i] != 1 and p[2] < hipz - .05 * u and p[2] > J['ank', -1].z + .03 * u and any(b in LEG for b in w):
            lg = sum(f for b, f in w.items() if b in LEG); f_ = HEM * max(0, min(1, (hipz - .05 * u - p[2]) / (.12 * u) + .4)) * max(0, min(1, (dl - .035 * u) / (.03 * u)))
            if f_ > 0:
                Wd[i] = {b: (f * (1 - f_) if b in LEG else f) for b, f in w.items()}; Wd[i][0] = Wd[i].get(0, 0) + lg * f_; nhem += 1
    log('to hips', nh, 'hem', nhem)
    if WINGS:   # (RS-961: a wing's points go only with its own two bones (the chest too by the root); a point off the wings keeps a wing's weights only behind the back and not on an arm, the head or a leg)
        from mathutils.kdtree import KDTree
        E_ = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0); NBw = [[] for _ in range(n)]
        for a_, b_ in E_: NBw[a_].append(b_); NBw[b_].append(a_)
        dro = np.minimum(np.linalg.norm(P - A(('wgr', -1)), axis=1), np.linalg.norm(P - A(('wgr', 1)), axis=1)); OTH = set(ARMB[-1] + ARMB[1] + LEGB[-1] + LEGB[1] + (2,))
        okg = np.array([sum(f for b, f in w.items() if b in WINGB) >= .25 and sum(f for b, f in w.items() if b in OTH) < .3 for w in Wd]) & (dro > .1 * H)
        hd_ = np.array([sum(f for b, f in w.items() if b in OTH) > .4 and sum(f for b, f in w.items() if b in WINGB) < .5 for w in Wd]); WM[hd_] = False; log('wings: off the mask as head, arm or leg by heat', int(hd_.sum()))   # (hair and horns by the wings' roots: the succubus's head was pulled back as the wings folded)
        st = list(np.nonzero(WM)[0]); m0 = int(WM.sum())   # (the mask grown over what bone heat already gives a wing, away from the root: the leading edge's thick bone bends out of the sheet's plane)
        while st:
            i = st.pop()
            for j in NBw[i]:
                if not WM[j] and okg[j] and not MIDB[j]: WM[j] = True; st.append(j)
        log('wings: mask grown by heat', m0, '->', int(WM.sum()))
        mi = np.nonzero(WM)[0]; kd = KDTree(len(mi))
        for k in mi: kd.insert(V(P[k]), int(k))
        kd.balance()
        wsg = {-1: (17, 18, ('wgr', -1), ('wge', -1), ('wgt', -1)), 1: (19, 20, ('wgr', 1), ('wge', 1), ('wgt', 1))}; nw = nf = 0; ry = J['wgr', -1].y
        for i in range(n):
            w = Wd[i]
            if WM[i]:
                s = -1 if P[i][0] < D['cx'] else 1; a_, b_, r_, e_, t_ = wsg[s]; dr = float(np.linalg.norm(P[i] - A(r_)))
                k_ = {b: f for b, f in w.items() if b in (a_, b_) or (b == 1 and dr < float(RC.get('wingRootR', .04)) * H)}
                if not any(b in (a_, b_) for b in k_): da, db = segd(P[i:i + 1], A(r_), A(e_))[0], segd(P[i:i + 1], A(e_), A(t_))[0]; k_ = {a_ if da < db else b_: 1.0}
                Wd[i] = k_; nw += 1
            elif any(b in WINGB for b in w):
                if MIDB[i]: k_ = {b: f for b, f in w.items() if b not in WINGB}; Wd[i] = k_ or {1: 1.0}; nf += 1; continue
                ot = sum(f for b, f in w.items() if b in ARMB[-1] + ARMB[1] + LEGB[-1] + LEGB[1] + (2,))
                if ot > .3 or P[i][1] < ry - .03 * H:
                    k_ = {b: f for b, f in w.items() if b not in WINGB}; Wd[i] = k_ or {1: 1.0}; nf += 1
                else:   # (the back by the wings: a wing's share fades out over wingReach x H from the wing's own points, the rest to the chest - the whole upper back had folded with the wings)
                    hw = sum(f for b, f in w.items() if b in WINGB)   # (mostly a wing's by bone heat: the wing's inner membrane, left off the mask where it bends out of the sheet's plane - all the wing's, or it tore between chest and wing)
                    fr = 1. if hw > .5 else max(0., min(1., 1 - kd.find(V(P[i]))[2] / (float(RC.get('wingReach', .08)) * H))); k_ = {b: (f * fr if b in WINGB else f) for b, f in w.items()}
                    k_[1] = k_.get(1, 0) + sum(f * (1 - fr) for b, f in w.items() if b in WINGB); Wd[i] = k_
        if RC.get('wingNoHead'):   # (RS-961 wingNoHead: a wing point's head share goes to the chest - the vrock's wing roots lie against its ruff, and the head's heat bled into the wing's inner edge)
            nh_ = 0
            for i, w in enumerate(Wd):
                if w.get(2, 0) > 0 and sum(f for b, f in w.items() if b in WINGB) > .1: w[1] = w.get(1, 0) + w.pop(2); nh_ += 1
            log('wingNoHead: head weight off wing points', nh_)
        log('wings: wing points', nw, 'wing weights taken off the body', nf, 'wing-led points', sum(1 for w in Wd if sum(f for b, f in w.items() if b in WINGB) > .5))
    W = []
    for w in Wd:
        top = sorted(w.items(), key=lambda q: -q[1])[:4]; tot = sum(f for _, f in top); W.append([(b, f / tot) for b, f in top if f / tot > .003])
    ARMLO = {7, 8, 13, 14}; ARMUP = {6, 12}; BODY = {0, 3, 4, 5, 9, 10, 11}; LR = {3, 4, 5}; LL = {9, 10, 11}
    def grp(w):   # 2 forearm and hand, 1 upper arm, 0 hips and legs, 5 a wing, -1 the rest; 3/4 the right/left leg
        a_ = sum(f for b, f in w if b in ARMLO); u_ = sum(f for b, f in w if b in ARMUP); d_ = sum(f for b, f in w if b in BODY); g_ = sum(f for b, f in w if b in WINGB)
        return 2 if a_ > .5 else 1 if u_ > .5 else 0 if d_ > .5 else 5 if g_ > .5 else -1
    def side(w):   # 3/4 the right/left leg, 5 the tail
        r_ = sum(f for b, f in w if b in LR); l_ = sum(f for b, f in w if b in LL); t_ = sum(f for b, f in w if b == 16)
        return 3 if r_ > .5 else 4 if l_ > .5 else 5 if t_ > .5 else 0
    APART = lambda q: q >= {3, 4} or q >= {3, 5} or q >= {4, 5}   # (never smoothed across, and triangles bridging them cut)
    BAD = lambda g: g >= {0, 2} or g >= {0, 1} or g >= {5, 0} or g >= {5, 1} or g >= {5, 2}   # (a wing never joins an arm or the hips)
    ARMS = ARMLO | ARMUP; NOTARM = {0, 3, 4, 5, 9, 10, 11} | WINGB
    def strip(w):   # (bone heat bleeds across touching parts: a hand resting on a thigh, a shoulder against the head, a kilt on the feet)
        a_ = sum(f for b, f in w if b in ARMS); d_ = sum(f for b, f in w if b in BODY); h_ = sum(f for b, f in w if b == 2); ft_ = sum(f for b, f in w if b in (5, 11))
        drop = (ARMS | WINGB) if d_ > .5 else NOTARM if a_ > .5 else {0} if ft_ > .5 else set()
        k_ = [(b, f) for b, f in w if b not in drop]; t_ = sum(f for _, f in k_)
        return [(b, f / t_) for b, f in k_] if k_ and t_ > 0 and drop else w
    W = [strip(w) for w in W]
    if RC.get('armSplit'):   # (RS-961 armSplit: a point shared by a hand and the hip or thigh (a hand hanging by the hip in the picture: the succubus, the anubis) goes wholly to the larger, so the triangles between are cut and don't stretch from wrist to hip)
        ns_ = 0
        for i, w in enumerate(W):
            a_ = sum(f for b, f in w if b in ARMS); d_ = sum(f for b, f in w if b in BODY)
            if a_ > .15 and d_ > .15:
                drop = BODY if a_ >= d_ else ARMS; k_ = [(b, f) for b, f in w if b not in drop]; t_ = sum(f for _, f in k_); W[i] = [(b, f / t_) for b, f in k_]; ns_ += 1
        log('armSplit: points split', ns_)
    AR = float(RC.get('armR', 0))
    if AR > 0:   # (RS-960 armR: below the elbows, a point further than armR x H from the forearm and hand bones is not arm - a coat's skirt by the hand (the warlord) took the hand's weights and swung up with it)
        ez = min(J['el', -1].z, J['el', 1].z); fa = np.minimum.reduce([segd(P, A(('el', s)), A(('tip', s))) for s in (-1, 1)]); na = 0
        for i in range(n):
            if P[i][2] > ez or fa[i] < AR * u: continue
            if not any(b in ARMS for b, f in W[i]): continue
            k_ = [(b, f) for b, f in W[i] if b not in ARMS]; t_ = sum(f for _, f in k_); na += 1
            W[i] = [(b, f / t_) for b, f in k_] if t_ > 0 else [(0, 1.0)]
        log('armR: off the arms', na)
    AF = float(RC.get('armFar', 0)); AMID = float(RC.get('armMid', 0)); AF = AF or (99 if AMID else 0)   # (RS-961 armMid: nor is a point nearer the middle than armMid x the shoulder's distance from it - hair down the back between the arms)
    def armcut(W):
        if AF <= 0: return W
        if True:   # (RS-961 armFar: a point further than armFar x H from both arms' bones is never the arms' - the dryad's long hair down her back took the arms' weights and tore as they swung)
            fa = np.minimum.reduce([segd(P, A(('sh', s)), A(('el', s))) for s in (-1, 1)] + [segd(P, A(('el', s)), A(('tip', s))) for s in (-1, 1)]); na = 0
            for i in range(n):
                if (fa[i] < AF * H and abs(P[i][0] - D['cx']) > AMID * abs(J['sh', -1].x - D['cx'])) or not any(b in ARMS for b, f in W[i]): continue
                k_ = [(b, f) for b, f in W[i] if b not in ARMS]; t_ = sum(f for _, f in k_); na += 1
                W[i] = [(b, f / t_) for b, f in k_] if t_ > 0 else [(1, 1.0)]
            log('armFar: off the arms', na)
        return W
    W = armcut(W)
    GR = [grp(w) for w in W]
    for it in range(SMOOTH):   # over the surface, never across an arm-to-body or leg-to-leg edge
        SD = [side(w) for w in W]; W2 = []
        for i, w in enumerate(W):
            nb = [j for j in NB[i] if not BAD({GR[i], GR[j]}) and not APART({SD[i], SD[j]})]
            if not nb: W2.append(w); continue
            d = {}
            for b, f in w: d[b] = d.get(b, 0) + .5 * f
            for j in nb:
                for b, f in W[j]: d[b] = d.get(b, 0) + .5 * f / len(nb)
            top = sorted(d.items(), key=lambda q: -q[1])[:4]; tot = sum(f for _, f in top); W2.append([(b, f / tot) for b, f in top if f / tot > .003])
        W = W2
    W = armcut([strip(w) for w in W])
    GR = [grp(w) for w in W]; SD = [side(w) for w in W]; n0 = len(T)
    keep = [t for t in T.tolist() if not BAD({GR[i] for i in t}) and not APART({SD[i] for i in t})]
    par = list(range(n))
    def f(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    for t in keep:
        a, b, c = f(t[0]), f(t[1]), f(t[2]); par[b] = a; par[f(c)] = a
    cnt = {}
    for t in keep: r = f(t[0]); cnt[r] = cnt.get(r, 0) + 1
    n1 = len(keep)
    for r_, c_ in cnt.items():
        if c_ < 2000: tt_ = [t for t in keep if f(t[0]) == r_]; cc_ = P[np.array(tt_).ravel()].mean(0); log('small piece', c_, 'tris at', np.round(cc_, 3).tolist(), 'bones', sorted({b for t in tt_ for i in t for b, _ in W[i]}))
    keep = [t for t in keep if cnt[f(t[0])] >= int(RC.get('crumbs', 80))]   # (crumbs: pieces of fewer triangles are dropped)
    if TA: log('tail verts', sum(1 for w in W if sum(f for b, f in w if b == 16) > .5))
    if WINGS:   # (a wing point far from its root that still keeps chest weight stretches when the wing folds)
        fr_ = [i for i, w in enumerate(W) if sum(f for b, f in w if b in WINGB) > .1 and sum(f for b, f in w if b not in WINGB) > .1 and min(np.linalg.norm(P[i] - A(('wgr', -1))), np.linalg.norm(P[i] - A(('wgr', 1)))) > .12 * H]
        log('wings: mixed points far from the root', len(fr_), 'in the mask', int(sum(WM[i] for i in fr_)), 'e.g.', [(np.round(P[i], 3).tolist(), [(b, round(f, 2)) for b, f in W[i]]) for i in fr_[:4]])
    log('cut', n0 - n1, 'of', n0, 'crumbs', n1 - len(keep), 'biggest pieces', sorted(cnt.values())[-4:])
    DUP.clear()
    if RC.get('splitCuts'):   # (RS-971 splitCuts: a cut triangle is kept once for each side it bridged, every copy wholly that side's - the points of the other side copied with the weights of the nearest point of this one - so at rest the hide is closed (the greater demon's cuts between a wing and an arm, a tail and a thigh left holes the background showed through) and as the parts move apart each keeps its own flap over the gap)
        nf_ = 0
        for t in T.tolist():
            if not (BAD({GR[i] for i in t}) or APART({SD[i] for i in t})): continue
            for k in {(GR[i], SD[i]) for i in t}:
                own = [i for i in t if (GR[i], SD[i]) == k]; nt_ = []
                if max(min(float(np.linalg.norm(P[q] - P[i])) for q in own) for i in t) > float(RC.get('splitMax', .02)) * H: continue   # (splitMax: a long triangle bridging a gap - a hand to the hip - is a web, not a seam: its flap would stand off the arm as a shard)
                for i in t:
                    if (GR[i], SD[i]) == k: nt_.append(i); continue
                    j = min(own, key=lambda q: float(np.linalg.norm(P[q] - P[i]))); DUP.append((i, W[j], j)); nt_.append(n + len(DUP) - 1)
                keep.append(nt_); nf_ += 1
        W = W + [w for _, w, _ in DUP]; KC = list(KC) + [KC[j] for _, _, j in DUP]
        log('splitCuts: flaps', nf_, 'new points', len(DUP))
    return ao, W, keep, KC


# ---------------------------------------------------------------- the arms swung down, with these weights
def pose_arms(P, W, J):
    Q = P.copy(); arms = {}
    for s in (-1, 1):
        sh, el, wr, tip = (np.array(J[k, s][:]) for k in ('sh', 'el', 'wr', 'tip'))
        th = math.radians(ARMDEG); d = V(wr - sh).normalized(); q = d.rotation_difference(V((s * math.sin(th), 0, -math.cos(th))))
        R = np.array(q.to_matrix())
        f = np.array([sum(w for b, w in ws if b in ARMB[s]) for ws in W])
        Q += f[:, None] * ((P - sh) @ R.T + sh - P)
        arms[s] = tuple(V((R @ (p - sh)) + sh) for p in (sh, el, wr, tip))
        log('arm', s, 'swung', round(math.degrees(q.angle), 1), 'deg')
    return Q, arms


def curl(Q, W, arms):
    """The weapon hand (right) closed: the fingers past the knuckles turned toward the palm about the knuckle line, more the further
    out (a spiral, like fingers folding at each joint). The palm is the hand's thinnest direction, the side toward the body. Returns the
    middle of the fist, where a grip passes (or None if the hand is left open)"""
    ang = float(RC.get('curl', 2.6)); t0 = float(RC.get('knuckle', .42))
    if ang <= 0: return None
    sh, el, wr, tip = (np.array(v[:]) for v in arms[-1]); ax = tip - wr; Lh = np.linalg.norm(ax); ax /= Lh
    hv = np.array([i for i, w in enumerate(W) if sum(f for b, f in w if b == 8) > .5])
    if len(hv) < 30: return None
    X = Q[hv] - wr; t = X @ ax / Lh
    _, _, vt = np.linalg.svd(X - X.mean(0), full_matrices=False); nrm = vt[-1] - (vt[-1] @ ax) * ax; nrm /= np.linalg.norm(nrm)
    if nrm[0] < 0: nrm = -nrm   # (toward the body: the right hand is on -x)
    k = np.cross(ax, nrm); k /= np.linalg.norm(k)   # the knuckle line
    piv = wr + ax * t0 * Lh
    sg = 1 if (np.array(Quaternion(V(k), .5).to_matrix()) @ ax) @ nrm > 0 else -1   # (the way that turns the fingers toward the palm)
    f = np.clip((t - t0) / (1 - t0), 0, 1) * ang
    for j, i in enumerate(hv):
        if f[j] > 0: Q[i] = piv + np.array(Quaternion(V(k), sg * f[j]).to_matrix()) @ (Q[i] - piv)
    g = piv + nrm * (1 - t0) * Lh / ang * .9
    log('curl: hand verts', len(hv), 'len', round(Lh, 4), 'palm', np.round(nrm, 2), 'grip', np.round(g - wr, 4))
    return g


def main():
    mo, me, P, T, col = load()
    global WM
    WM = wing_mask(P, T) if WINGS else None
    J, D = find_joints(P, body_tris(P, T, WM))
    if WINGS:
        wing_bones(P, J, D, WM); ax_ = np.abs(P[:, 0] - D['cx']); rxa = abs(J['wgr', -1].x - D['cx']); sxa = abs(J['sh', -1].x - D['cx'])
        mid_ = (ax_ < .9 * rxa) | ((P[:, 2] < J['wgr', -1].z - .1 * D['H']) & (ax_ < sxa)); log('wings: off the middle of the back (hair, a ruff)', int((WM & mid_).sum())); WM &= ~mid_; MIDB[:] = mid_   # (between the roots, and below them inside the shoulders, is never a wing: the succubus's hair down her back, the vrock's ruff)
    if RC.get('project', True) and os.path.exists(os.path.join(HERE, 'img', CFG.get('img', NAME + '.png'))): col = project(me, P, col, J)
    if FT is not None and RC.get('faceFill', True):   # (RS-960 faceFill: under the face texture, the mesh's hollows filled - a point behind its neighbours' mean is pulled forward to it, a nose or a brow standing out is kept; Pixal3D sculpts eye bags and sockets of its own, a little off the picture's, and their shading drew grey bars under the texture's eyes)
        NB_ = neighbours(me); wf = np.clip(FT['w'] * 1.5, 0, 1); y0_ = P[:, 1].copy(); Hm = P[:, 2].max() - P[:, 2].min()
        fi = np.nonzero(FT['w'] > .5)[0]; zf = P[fi, 2]; mid = fi[(zf > np.percentile(zf, 25)) & (zf < np.percentile(zf, 65))]; tp = P[mid[np.argmin(P[mid, 1])]] if len(mid) else None
        nose_ = np.ones(len(P)) if tp is None else 1 - np.clip(1.5 - np.hypot((P[:, 0] - tp[0]) / (.012 * Hm), (P[:, 2] - tp[2]) / (.02 * Hm)), 0, 1)   # (bumps flattened too (faceFlat), but not the nose)
        for _ in range(int(RC.get('faceFillIt', 16))):
            ys = gsmooth(P[:, 1:2], NB_, 1)[:, 0]; d_ = P[:, 1] - ys; P[:, 1] -= np.where(d_ > 0, d_ * .7, d_ * float(RC.get('faceFlat', .35)) * nose_) * wf
        for _ in range(int(RC.get('faceRelax', 30))):   # (and the folds relaxed in all three axes: an eyelid's underside, a shelf facing down, drew a grey bar of the ground light under an eye)
            Ps = gsmooth(P, NB_, 1); P += (Ps - P) * (.6 * wf * nose_)[:, None]
        log('faceFill: moved', int((np.abs(P[:, 1] - y0_) > 1e-5).sum()), 'vertices, at most', round(float(np.abs(P[:, 1] - y0_).max() / (P[:, 2].max() - P[:, 2].min())), 4), 'H')
    for k in sorted(J, key=str): log('  J', k, [round(x, 4) for x in J[k]])
    global TA_SHOT
    TA = find_tail(me, P, J, D) if TAIL else None; TA_SHOT = TA['line'] if TA else None
    ao, W, keep, KC = weigh(mo, me, P, T, col, J, D, TA)
    if DUP:   # (RS-971 splitCuts: the copied points take their places, colours and face texture with them)
        ix_ = np.array([i for i, _, _ in DUP]); P = np.vstack([P, P[ix_]]); col = np.vstack([col, col[ix_]])
        if FT is not None:
            for k_ in ('fu', 'fv', 'w'): FT[k_] = np.concatenate([FT[k_], FT[k_][ix_]])
    Q, arms = pose_arms(P, W, J)
    SCT = float(RC.get('stretchCut', 0))
    if SCT > 0:   # (RS-961 stretchCut: a triangle the arms' swing down stretches past this many times its length is a web Pixal3D spun between a hand and the kilt or the hip - cut, with the crumbs it leaves)
        kp_ = np.array(keep); e0 = np.stack([np.linalg.norm(P[kp_[:, a]] - P[kp_[:, b]], axis=1) for a, b in ((0, 1), (1, 2), (0, 2))], 1); e1 = np.stack([np.linalg.norm(Q[kp_[:, a]] - Q[kp_[:, b]], axis=1) for a, b in ((0, 1), (1, 2), (0, 2))], 1)
        ok_ = (e1 / np.maximum(e0, 1e-7)).max(1) <= SCT; n_ = len(keep); keep = [t for t, o in zip(keep, ok_) if o]
        par = list(range(len(P)))
        def f_(x):
            while par[x] != x: par[x] = par[par[x]]; x = par[x]
            return x
        for t in keep: a_, b_, c_ = f_(t[0]), f_(t[1]), f_(t[2]); par[b_] = a_; par[f_(c_)] = a_
        cn_ = {}
        for t in keep: r_ = f_(t[0]); cn_[r_] = cn_.get(r_, 0) + 1
        big_ = max(cn_.values()); m_ = len(keep); keep = [t for t in keep if cn_[f_(t[0])] >= min(big_, int(RC.get('stretchCrumbs', 400)))]
        log('stretchCut', SCT, 'cut', n_ - m_, 'then crumbs', m_ - len(keep), 'pieces left', sorted(cn_.values())[-4:])
    grip = curl(Q, W, arms)
    # into the game's frame: x right, y up, z forward; the pelvis at 0.47
    cx, y0, GZ = J['pelvis'].x, J['pelvis'].y, D['zmin']; K = .47 / (J['pelvis'].z - GZ)
    G = lambda p: V(((p[0] - cx) * K, (p[2] - GZ) * K, -(p[1] - y0) * K))
    used = sorted({i for t in keep for i in t}); remap = {o: k for k, o in enumerate(used)}
    Pp = [G(Q[i]) for i in used]; Wu = [W[i] for i in used]; Cu = [col[i] for i in used]; Ku = [KC[i] for i in used]; Tu = [tuple(remap[i] for i in t) for t in keep]
    lo = [min(p[k] for p in Pp) for k in range(3)]; hi = [max(p[k] for p in Pp) for k in range(3)]
    assert len(Pp) < 65536
    e_ = lambda b: base64.b64encode(b).decode()
    jb = bytes(x for w in Wu for x in ([b for b, _ in w] + [0] * (4 - len(w))))
    wb = bytearray()
    for w in Wu:
        q = [int(round(f * 255)) for _, f in w]; q[0] += 255 - sum(q); wb += bytes([max(0, min(255, x)) for x in q] + [0] * (4 - len(w)))
    skin = dict(lo=[round(x, 5) for x in lo], hi=[round(x, 5) for x in hi],
                p=e_(b''.join(struct.pack('<3H', *[int(round((p[k] - lo[k]) / (hi[k] - lo[k] or 1) * 65535)) for k in range(3)]) for p in Pp)),
                c=e_(bytes(max(0, min(255, int(round(x * 255)))) for c in Cu for x in c)), i=e_(b''.join(struct.pack('<3H', *t) for t in Tu)),
                j=e_(jb), w=e_(bytes(wb)), k=e_(bytes(Ku)), ref=[[round(float(x), 4) for x in np.mean([c for c, k in zip(Cu, Ku) if k == 1] or [[.5, .5, .5]], 0)]], bones=GB)
    sh, el, wr, tip = arms[-1]; pel = G(J['pelvis']); r4 = lambda v: [round(x, 4) for x in v]
    rig = {'hipY': round(pel.y, 4), 'waist': round(G(J['waist']).y - pel.y, 4), 'hip': r4(G(J['hip', -1]) - pel), 'knee': r4(G(J['knee', -1]) - G(J['hip', -1])),
           'hock': r4(G(J['ank', -1]) - G(J['knee', -1])), 'sh': r4(G(sh) - pel), 'el': r4(G(el) - G(sh)), 'wr': r4(G(wr) - G(el)), 'tip': r4(G(tip) - G(wr)),
           'neck': r4(G(J['neck']) - pel), 'toe': r4(G(J['toe', -1]) - G(J['ank', -1])), 'H': round(hi[1] - lo[1], 4)}
    if grip is not None: rig['grip'] = r4(G(grip) - G(wr))
    if FT is not None:   # (RS-960 the face texture: its crop beside the kit, each vertex's place on it (u16) and weight (u8); pack.py makes the JPEG)
        q16 = lambda x: int(round(float(x) * 65535))
        skin['fu'] = e_(b''.join(struct.pack('<2H', q16(FT['fu'][i]), q16(FT['fv'][i])) for i in used)); skin['fw'] = e_(bytes(int(round(float(np.clip(FT['w'][i], 0, 1)) * 255)) for i in used))
        im = bpy.data.images.new('facetex', FT['crop'].shape[1], FT['crop'].shape[0]); c_ = FT['crop'][::-1]
        im.pixels[:] = np.concatenate([c_, np.ones(c_.shape[:2] + (1,), np.float32)], 2).ravel().tolist(); im.filepath_raw = os.path.join(OUT, NAME + '_facetex.png'); im.file_format = 'PNG'; im.save()
    if TA: rig['tail'] = r4(G(TA['root']) - pel)
    if WINGS: rig['wing'] = {'r': r4(G(J['wgr', -1]) - pel), 'e': r4(G(J['wge', -1]) - G(J['wgr', -1])), 'f': [float(x) for x in RC.get('wingFold', [.8, -.15, .8, .9])]}   # (the game hangs bones 17 to 20 from the chest there and folds them by f, see m3dPoseMkWings)   # (the game hangs its swaying rig.tfxTail there, on the hips, as bone 16)
    log('rig', json.dumps(rig)); log('verts', len(Pp), 'tris', len(Tu))
    joints = {('%s.%d' % k if isinstance(k, tuple) else k): r4(G(v)) for k, v in J.items()}
    json.dump({'skin': skin, 'rig': rig, 'joints': joints}, open(os.path.join(OUT, NAME + '.json'), 'w'), separators=(',', ':'))
    if SHOTS: shots(me, P, Q, W, col, J, D, KC)
    log('DONE')


def shots(me, P, Q, W, col, J, D, KC):
    sc = bpy.context.scene; H = D['H']
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    def mk(name, pts, attr):
        m = bpy.data.meshes.new(name); m.from_pydata([tuple(p) for p in pts], [], [tuple(t.vertices) for t in me.loop_triangles]); m.update()
        ob = bpy.data.objects.new(name, m); sc.collection.objects.link(ob)
        for an, cs in attr.items():
            a = m.color_attributes.new(an, 'FLOAT_COLOR', 'POINT')
            for i, c in enumerate(cs): a.data[i].color = (c[0], c[1], c[2], 1)
        return ob
    pal = [colorsys.hsv_to_rgb((i * .37) % 1, .75, .95) for i in range(len(GB))]
    wcol = [tuple(sum(pal[b][x] * f for b, f in w) for x in range(3)) for w in W]
    lin = lambda c: [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]
    vc = [lin(c) for c in col.tolist()]
    rest = mk('rest', P, {'col': vc, 'wt': wcol, 'kc': [(.9, .15, .1) if k == 1 else (.5, .5, .5) for k in KC]}); posed = mk('posed', Q, {'col': vc, 'wt': wcol})
    mat = bpy.data.materials.new('vc'); mat.use_nodes = True; nt = mat.node_tree; bs = nt.nodes['Principled BSDF']; bs.inputs['Roughness'].default_value = .8
    an = nt.nodes.new('ShaderNodeAttribute'); nt.links.new(an.outputs['Color'], bs.inputs['Base Color'])
    for ob in (rest, posed): ob.data.materials.append(mat)
    jm = bpy.data.materials.new('j'); jm.use_nodes = True; jb = jm.node_tree.nodes['Principled BSDF']; jb.inputs['Base Color'].default_value = (1, 0, 0, 1); jb.inputs['Emission Color'].default_value = (1, 0, 0, 1); jb.inputs['Emission Strength'].default_value = 3
    balls = []
    for k, p in list(J.items()) + ([('tail', V(q)) for q in TA_SHOT] if TA_SHOT else []):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.012 * H, location=p); b = bpy.context.active_object; b.data.materials.append(jm); balls.append(b)
    sc.render.engine = 'BLENDER_EEVEE'; sc.render.resolution_x = 500; sc.render.resolution_y = 600
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs['Color'].default_value = (.5, .5, .5, 1)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 2.5; sun.rotation_euler = (math.radians(50), 0, math.radians(-30)); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = H * 1.25
    mid = V((J['pelvis'].x, J['pelvis'].y, D['zmin'] + H / 2))
    sc.render.film_transparent = True
    for vn, ob, attr, ang, show in (('jf', rest, 'col', 0, 1), ('js', rest, 'col', 90, 1), ('wf', rest, 'wt', 0, 0), ('wb', rest, 'wt', 180, 0), ('kf', rest, 'kc', 0, 0), ('pf', posed, 'col', 0, 0), ('ps', posed, 'col', 90, 0), ('pw', posed, 'wt', 0, 0)):
        an.attribute_name = attr; rest.hide_render = ob is not rest; posed.hide_render = ob is not posed
        for b in balls: b.hide_render = not show
        a_ = math.radians(ang); cam.location = mid + V((math.sin(a_) * 3, -math.cos(a_) * 3, 0)); cam.rotation_euler = (math.radians(90), 0, a_)
        sc.render.filepath = os.path.join(OUT, NAME + '_' + vn + '.png'); bpy.ops.render.render(write_still=True)
        if show:
            rest.hide_render = True; sc.render.filepath = os.path.join(OUT, NAME + '_' + vn + '_j.png'); bpy.ops.render.render(write_still=True)


try:
    main()
except Exception:
    traceback.print_exc(); log('FAILED')
