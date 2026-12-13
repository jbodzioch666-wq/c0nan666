"""Blender: an octopus's body (head, eyes and mantle) without its arms, for the tentacled kits (batch 16).

  blender-launcher.exe -b --factory-startup -P tools/mob3d/trig.py -- <name>      (or: python tools/mob3d/mob.py rig <name>)

The mobs.json entry has "body": "octopus". A whole octopus from FLUX meshes with its arms fused into a mass under it, so they are cut
off and the body alone kept: the game lays copies of one arm hide (srig.py's tentacle mode) on the old figure's arm chains under it.
rig.py's and qrig.py's helpers (load, neighbours, the projection, cap_holes) are used as they are.

Steps:
  frame   - the picture's octopus faces front (rig.front, a Blender direction, default -x: the picture faces left), up +z; turned to the
            game's frame (x across, y up, z forward);
  cut     - a plane under the head and mantle, cutF of the height at the front, cutB at the back (shares of the height from the ground),
            straight across; what lies below it goes, and what is left joined to the top of the mantle is kept, the hole capped;
            rig.cutR keeps only points within cutR x the height of the mantle's axis (arms that curl up beside it);
  colour  - Pixal3D's own paint (paint 'own', the default: the spots and the golden eyes stay crisp at density), each region (the head
            in front, the mantle behind) brought to the picture's mean and spread over the points it sees (colourFix); or 'proj';
  bone    - one, 'head': the game carries it rigid on the old figure's head group;
  out     - out/<name>.json, units of the kept body's height, the origin under its middle at the cut; rig.tbody = 1, the cut ring's
            middle and radius (ring), the eyes (the brightest yellow patch each side of the head), the top.
"""
import os, sys, math, json
HERE_ = os.path.dirname(os.path.abspath(__file__))
_qs = open(os.path.join(HERE_, 'qrig.py'), encoding='utf-8').read()
_qcut = _qs.rindex('\ntry:\n    main_q()')
exec(compile(_qs[:_qcut], os.path.join(HERE_, 'qrig.py'), 'exec'), globals())
QU = QV = QPX = None
exec(compile(_psrc.replace(_old, "    global QA, QS, QU, QV, QPX; QA = a.copy(); QS = smp.copy(); QU = U.copy(); QV = Vv.copy(); QPX = px\n" + _old), os.path.join(HERE_, 'rig.py'), 'exec'), globals())


def main_t():
    mo, me, P0, T, col = load()
    NB = neighbours(me); n = len(P0)
    proj, a = project_q(me, P0, col); smp = QS if QS is not None else proj
    f = np.array(RC.get('front', [-1, 0, 0]), float); f /= np.linalg.norm(f); up = np.array([0, 0, 1.0]); f = f - (f @ up) * up; f /= np.linalg.norm(f)
    xg = np.cross(up, f); M = np.stack([xg, up, f])   # (rows: the game's x, y, z in Blender's frame; a turn, det +1)
    log('frame det', round(float(np.linalg.det(M)), 3))
    G = P0 @ M.T; y0 = G[:, 1].min(); H = float(np.ptp(G[:, 1])); G[:, 1] -= y0
    zf, zb = G[:, 2].max(), G[:, 2].min()
    cF, cB = float(RC.get('cutF', .4)), float(RC.get('cutB', .22))
    cutY = lambda z: H * (cB + (cF - cB) * np.clip((z - zb) / (zf - zb), 0, 1))
    keepV = G[:, 1] > cutY(G[:, 2])
    if RC.get('cutR'):
        top = G[np.argmax(G[:, 1])]; ax = G[G[:, 1] > .75 * H][:, [0, 2]].mean(0)
        keepV &= np.hypot(G[:, 0] - ax[0], G[:, 2] - ax[1]) < float(RC['cutR']) * H
    TR = np.array([t.vertices[:] for t in me.loop_triangles], dtype=np.int64)
    kt = keepV[TR].all(1)
    # (what is joined to the top of the mantle)
    adj = {}
    for t in TR[kt]:
        for a_, b_ in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): adj.setdefault(a_, set()).add(b_); adj.setdefault(b_, set()).add(a_)
    s0 = int(np.argmax(np.where(keepV, G[:, 1], -1e9))); seen = {s0}; st = [s0]
    while st:
        i = st.pop()
        for j in adj.get(i, ()):
            if j not in seen: seen.add(j); st.append(j)
    ok = np.zeros(n, bool); ok[list(seen)] = True; kt &= ok[TR].all(1)
    keep = [list(map(int, t)) for t in TR[kt]]
    log('cut at', cF, 'front', cB, 'back of the height', round(H, 4), '- triangles kept', len(keep), 'of', len(TR))
    if RC.get('rimSnap'):   # (RS-976: the cut runs along triangle edges - kept only whole above the line, the rim between the arm roots was a jagged saw: each point on the hole's rim laid down on the cut's line, when it lies within rimSnap x height above it)
        ec = {}
        for t_ in keep:
            for a_, b_ in ((t_[0], t_[1]), (t_[1], t_[2]), (t_[2], t_[0])): k_ = (min(a_, b_), max(a_, b_)); ec[k_] = ec.get(k_, 0) + 1
        rim = sorted({i for e_, c_ in ec.items() if c_ == 1 for i in e_}); bs = float(RC['rimSnap']) * H; ns = 0
        for i in rim:
            ly = float(cutY(np.array([G[i, 2]]))[0])
            if 0 <= G[i, 1] - ly < bs: G[i, 1] = ly; ns += 1
        log('rim: points laid on the cut', ns, 'of', len(rim))
    keep = cap_holes(keep, G, np.zeros(n, int))
    used = sorted({i for t in keep for i in t}); remap = {o: k for k, o in enumerate(used)}
    # colours: the mesh's own paint, or the projection; each region to the picture's
    mode = RC.get('paint', 'own')
    if mode == 'proj': out, src = paint_proj(a, smp, G, col, {'cx': float(np.median(G[:, 0]))}, H, NB)
    else: out = col.copy(); src = np.ones(n, int)
    gz = G[:, 2]; zh = float(RC.get('headZ', .45)); zc = zb + (zf - zb) * zh
    lab = np.where(gz > zc, 0, 2)   # (0 head in front, 2 the mantle behind: qrig's RGN 'head', 'back')
    colour_stats(out, lab, smp, a, 'own')
    if mode == 'rank':   # (batch 16: Pixal3D's light and dark at a point - its broad pale cast over the unseen top smoothed away - ranked within its region, given the picture's colour at that rank over the points the picture sees there)
        L = out @ LUM; Lb = gsmooth(L[:, None], NB, int(RC.get('rankSmooth', 40)))[:, 0]; Dl = L - Lb * float(RC.get('rankBroad', .85))
        for k in (0, 2):
            m = lab == k; ms = m & (a > .5)
            if ms.sum() < 30 or m.sum() < 30: continue
            ps = smp[ms]; po = np.argsort(ps @ LUM); ps = ps[po]; ps = gsmooth_1d_rows(ps, 6)
            idx = np.nonzero(m)[0]; rk = np.argsort(np.argsort(Dl[idx])) / max(1, len(idx) - 1)
            out[idx] = ps[np.clip((rk * (len(ps) - 1)).astype(int), 0, len(ps) - 1)]
        out = gsmooth(out, NB, 1) * .4 + out * .6
        c0 = col; mx0 = c0.max(1); mn0 = c0.min(1); st0 = (mx0 - mn0) / np.maximum(1e-4, mx0); hu0 = np.where(mx0 == c0[:, 0], ((c0[:, 1] - c0[:, 2]) / np.maximum(1e-4, mx0 - mn0)) % 6, 9) * 60
        eye = ((st0 > .3) & (mx0 > .35) & (hu0 > 28) & (hu0 < 75)).astype(float)   # (the golden eyes keep the mesh's own paint, and the dark pupils inside them)
        for _ in range(2): eye = np.maximum(eye, gsmooth(eye[:, None], NB, 1)[:, 0] * (c0 @ LUM < .25))
        ew = np.clip(gsmooth(eye[:, None], NB, 1)[:, 0] * 1.5, 0, 1); out = out * (1 - ew[:, None]) + c0 * ew[:, None]; log('eye points kept', int((ew > .5).sum()))
    if RC.get('colourFix', True):
        seenM = a > .5
        for k in (0, 2):
            m = lab == k; ms = m & seenM
            if ms.sum() < 30: continue
            mp, sp = smp[ms].mean(0), smp[ms].std(0) + 1e-3; mk, sk = out[m].mean(0), out[m].std(0) + 1e-3
            gk = np.clip(sp / sk, .7, 1.4) * float(RC.get('spread', 1)); D = np.zeros((n, 3)); D[m] = (out[m] - mk) * gk + mp - out[m]
            D = gsmooth(D, NB, 4); out = np.clip(out + D * float(RC.get('fixK', 1)), 0, 1)
    crow, chue = colour_stats(out, lab, smp, a, 'final')
    # the cut ring: the middle and radius of the cap's rim
    cutPts = G[used][np.abs(G[used, 1] - cutY(G[used, 2])) < .03 * H]
    cx, cz = float(np.median(cutPts[:, 0])), float(np.median(cutPts[:, 2])); cy = float(cutY(np.array([cz]))[0])
    rr = float(np.percentile(np.hypot(cutPts[:, 0] - cx, cutPts[:, 2] - cz), 85))
    Gk = G[used]; Hk = float(Gk[:, 1].max() - cy)
    O = np.array([cx, cy, cz]); K = 1.0 / Hk; Q = (Gk - O) * K
    # the eyes: bright, saturated yellow on the head, either side
    C = out[used]; mx = C.max(1); mn = C.min(1); sat = (mx - mn) / np.maximum(1e-4, mx)
    hue = np.where(mx == C[:, 0], ((C[:, 1] - C[:, 2]) / np.maximum(1e-4, mx - mn)) % 6, 0) * 60
    ye = (sat > .35) & (mx > .45) & (hue > 30) & (hue < 70) & (Q[:, 2] > 0)
    eyes = []
    for s in (-1, 1):
        m = ye & (Q[:, 0] * s > 0)
        if m.sum() >= 3: eyes.append([round(float(v), 4) for v in Q[m].mean(0)])
    log('eyes', eyes, 'yellow points', int(ye.sum()))
    Tu = [tuple(remap[i] for i in t) for t in keep]
    lo = Q.min(0).tolist(); hi = Q.max(0).tolist(); assert len(Q) < 65536
    e_ = lambda b: base64.b64encode(b).decode()
    skin = dict(lo=[round(x, 5) for x in lo], hi=[round(x, 5) for x in hi],
                p=e_(b''.join(struct.pack('<3H', *[int(round((p[k] - lo[k]) / (hi[k] - lo[k] or 1) * 65535)) for k in range(3)]) for p in Q)),
                c=e_(bytes(max(0, min(255, int(round(x * 255)))) for c in C for x in c)), i=e_(b''.join(struct.pack('<3H', *t) for t in Tu)),
                j=e_(bytes([0, 0, 0, 0] * len(Q))), w=e_(bytes([255, 0, 0, 0] * len(Q))), k=e_(bytes([1] * len(Q))),
                ref=[[round(float(x), 4) for x in C.mean(0)]], bones=['head'])
    rig = {'tbody': 1, 'H': round(Hk / H, 4), 'ring': [0, 0, 0, round(rr * K, 4)], 'top': round(float(Q[:, 1].max()), 4), 'eyes': eyes,
           'front': round(float(Q[:, 2].max()), 4), 'back': round(float(Q[:, 2].min()), 4), 'half': round(float(np.abs(Q[:, 0]).max()), 4)}
    if crow:
        rig['cref'] = {('head' if nm == 'head' else 'mantle'): [round(c_ / 255, 3) for c_ in r_['pic']] for nm, r_ in crow.items() if r_.get('pic')}
    log('rig', json.dumps(rig)); log('verts', len(Q), 'tris', len(Tu))
    json.dump({'skin': skin, 'rig': rig}, open(os.path.join(OUT, NAME + '.json'), 'w'), separators=(',', ':'))
    if SHOTS: shots_t(Q, Tu, C)
    log('DONE')


def gsmooth_1d_rows(X, k):
    X = X.copy()
    for _ in range(k): X[1:-1] = (X[:-2] + 2 * X[1:-1] + X[2:]) / 4
    return X


def shots_t(Q, Tu, C):
    sc = bpy.context.scene
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    B = np.stack([Q[:, 0], -Q[:, 2], Q[:, 1]], 1)   # (Blender's frame: the front toward -y)
    m = bpy.data.meshes.new('t'); m.from_pydata([tuple(p) for p in B], [], [tuple(int(v) for v in t) for t in Tu]); m.update()
    ob = bpy.data.objects.new('t', m); sc.collection.objects.link(ob)
    lin = lambda c: [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]
    a_ = m.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
    for i, c in enumerate(C.tolist()): a_.data[i].color = (*lin(c), 1)
    mat = bpy.data.materials.new('vc'); mat.use_nodes = True; nt = mat.node_tree; bs = nt.nodes['Principled BSDF']; bs.inputs['Roughness'].default_value = .4
    an = nt.nodes.new('ShaderNodeAttribute'); an.attribute_name = 'col'; nt.links.new(an.outputs['Color'], bs.inputs['Base Color']); m.materials.append(mat)
    sc.render.engine = 'BLENDER_EEVEE'; sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = 500
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs['Color'].default_value = (.6, .6, .6, 1)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 2.5; sun.rotation_euler = (math.radians(40), 0, math.radians(-30)); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.2
    tgt = V((0, 0, .45))
    for vn, d in (('jl', (-1, -.15, .1)), ('jt', (0, -1, .2)), ('wl', (1, .2, .15)), ('wr', (0, 1, .25)), ('cl', (.5, -.6, .9)), ('cr', (0, 0, -1))):
        dv = V(d).normalized(); cam.location = tgt + dv * 4; cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(OUT, NAME + '_' + vn + '.png'); bpy.ops.render.render(write_still=True)


try:
    main_t()
except Exception:
    traceback.print_exc(); log('FAILED')
