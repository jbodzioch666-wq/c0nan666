"""Blender: rig an image-to-3D frog or toad as one skinned hide on the old frog figure's joints (RS-968).

  blender-launcher.exe -b --factory-startup -P tools/mob3d/frig.py -- <name>      (or: python tools/mob3d/mob.py rig <name>)

The mobs.json entry has "body": "frog"; its picture is a frog sitting, seen from the side, its head on the left (the FROG recipe).
rig.py's helpers (the mesh load, the projection) and qrig.py's (turn_frame, paint_proj, colour_stats, colour_fix, gsmooth) are used
as they are. Writes out/<name>.json ({skin, rig}) in the packed form of the other kits, with rig.frog = 1, the log out/<name>_log.txt
ending in DONE, and out/<name>_dbg.npz (the points in the frog's frame and their leading bone, for dbgplot.py).

The game's old frog (m3dFrog) sits on a body; it hops by swinging two hind legs at the hip (hip.rotation.x) and two arms (arm), its
lower jaw hinged at the back of the head (jaw.rotation.x) carrying the throat sac. The kit's seven bones are those: body, jaw, sac (the
throat, swelling on the croak), hip.L, hip.R, arm.L, arm.R - so the old hop, gape and croak drive the hide (m3dFrogKit).

Steps:
  frame   - qrig's turn_frame (the head the picture's left; groundFit levels a tilted mesh), then x across, y up, z forward;
  mouth   - the lips' line from the nose back to the mouth's corner: over.mouth [[z, y], [z, y]] in fractions (z of the length from the
            rear, y of the height), between them straight; in front of the corner a triangle under the line is the jaw's, and the
            points the two sides share are copied (the jaw opens on a gap, its inside dark, not a curtain of skin);
  weights - the jaw: under the lips down to jawDepth of the height, eased in over the corner; the sac: the throat under the jaw;
            the hind legs: the lumps at the sides of the rear (|x| past hindX of the height, behind hindZ, below hindY), the arms: the
            fore limbs under the chest (in front of armZ0, behind armZ1, below armY, past armX); each eased in over blend x height;
            the rest the body;
  colour  - the picture where it sees the frog, the far side its mirror across the middle, the rest filled along the surface; each
            region brought to the picture's colours (colour_fix).
"""
import os, sys, math, json
HERE_ = os.path.dirname(os.path.abspath(__file__))
_qs = open(os.path.join(HERE_, 'qrig.py'), encoding='utf-8').read()
_qcut = _qs.rindex('\ntry:\n    main_q()')
exec(compile(_qs[:_qcut], os.path.join(HERE_, 'qrig.py'), 'exec'), globals())
BB = ['body', 'jaw', 'sac', 'hip.L', 'hip.R', 'arm.L', 'arm.R']   # (L: x < 0, the old rig's s = -1)


def ss(e0, e1, x):
    q = np.clip((x - e0) / (e1 - e0), 0, 1); return q * q * (3 - 2 * q)


def main_f():
    mo, me, P0, T, col = load()
    NB = neighbours(me); n = len(P0)
    proj, a = project_q(me, P0, col); smp = proj
    c, R = turn_frame(P0); C = (P0 - c) @ R.T   # (head toward -y, z up)
    S = np.stack([C[:, 0], C[:, 2], -C[:, 1]], 1)   # (x across, y up, z forward)
    if RC.get('autoYaw', True):   # (a picture from the front quarter leaves the body turned: laid straight by the line from the rear's middle (both hind legs) to the head's front)
        for _ in range(2):
            zl, zh = np.percentile(S[:, 2], [1, 99]); Lq = zh - zl; fr = S[:, 2] > zh - .12 * Lq; rr = S[:, 2] < zl + .3 * Lq
            dx = float(S[fr, 0].mean() - S[rr, 0].mean()); dz = float(S[fr, 2].mean() - S[rr, 2].mean()); t = math.atan2(dx, dz)
            Ry = np.array([[math.cos(t), 0, -math.sin(t)], [0, 1, 0], [math.sin(t), 0, math.cos(t)]]); S = S @ Ry.T; log('yaw: turned', round(math.degrees(t), 1), 'deg')
    cx = float(np.median(S[:, 0])); S[:, 0] -= cx
    S[:, 1] -= S[:, 1].min(); H = float(S[:, 1].max()); z0 = float(S[:, 2].min()); Lz = float(S[:, 2].max()) - z0
    X, Y, Z = S[:, 0], S[:, 1], S[:, 2]; zf = (Z - z0) / Lz; yf = Y / H; xf = X / H
    log('frame: height', round(H, 4), 'length', round(Lz, 4), 'width', round(float(np.ptp(X)), 4))
    # the mouth's line and the jaw
    M = OV.get('mouth', [[1.0, .72], [.62, .66]]); (zn, yn), (zc, yc) = M
    line = lambda z: yn + (yc - yn) * np.clip((zn - z) / max(1e-6, zn - zc), 0, 1.5)
    hw = float(RC.get('headX', .32))   # (the head's half width, in heights)
    rz = ss(zc - .03, zc + .06, zf)   # (eased in over the mouth's corner)
    dep = float(RC.get('jawDepth', .14)); bl = float(RC.get('blend', .03))
    under = yf < line(zf)
    wj = rz * under * ss(line(zf) - dep - bl, line(zf) - dep + bl, yf) * (np.abs(xf) < hw)
    sac = rz * under * ss(line(zf) - dep + bl, line(zf) - dep - 2 * bl, yf) * ss(float(RC.get('sacY', .3)) - bl, float(RC.get('sacY', .3)) + bl, yf) * (np.abs(xf) < hw * .8)
    # the limbs
    hx, hz, hy = float(RC.get('hindX', .2)), float(RC.get('hindZ', .45)), float(RC.get('hindY', .5))
    wh = ss(hx - bl, hx + bl, np.abs(xf)) * ss(hz + bl, hz - bl, zf) * ss(hy + bl, hy - bl, yf)
    ax_, az0, az1, ay = float(RC.get('armX', .1)), float(RC.get('armZ0', .4)), float(RC.get('armZ1', .9)), float(RC.get('armY', .3))
    wa = ss(ax_ - bl, ax_ + bl, np.abs(xf)) * ss(az0 - bl, az0 + bl, zf) * ss(az1 + bl, az1 - bl, zf) * ss(ay + bl, ay - bl, yf) * (1 - wh)
    Wt = []
    for i in range(n):
        s = 1 if X[i] > 0 else 0
        ws = [(1, wj[i]), (2, sac[i] * (1 - wj[i])), (3 + s, wh[i]), (5 + s, wa[i])]
        rest = max(0.0, 1 - sum(f for _, f in ws)); ws.append((0, rest))
        ws = [(b, f) for b, f in ws if f > .004]; sm = sum(f for _, f in ws) or 1; Wt.append(sorted([(b, f / sm) for b, f in ws], key=lambda x: -x[1])[:4])
    log('weights: jaw', int((wj > .5).sum()), 'sac', int((sac > .5).sum()), 'hind', int((wh > .5).sum()), 'arms', int((wa > .5).sum()), 'of', n)
    # the mouth cut: a triangle in front of the corner, inside the head's width and under the lips is the jaw's
    TT = [tuple(int(v) for v in tt) for tt in T]; jawT = []
    for tt in TT:
        cz = float(np.mean(zf[list(tt)])); cy = float(np.mean(yf[list(tt)])); cxx = float(np.mean(np.abs(xf[list(tt)])))
        jawT.append(cz > zc + .02 and cxx < hw and cy < float(line(cz)) and cy > float(line(cz)) - dep - 2 * bl)
    inJ = set(i for t, j in zip(TT, jawT) if j for i in t); inH = set(i for t, j in zip(TT, jawT) if not j for i in t)
    dup = sorted(i for i in inJ & inH if abs(float(yf[i]) - float(line(zf[i]))) < float(RC.get('lipBand', .045)) and abs(float(xf[i])) < hw * .92); D = {i: n + k for k, i in enumerate(dup)}   # (split only along the lips: the jaw's sides and its bottom edge stay joined to the throat)
    hd = lambda w: sorted([(b, f) for b, f in w if b != 1] + [(0, sum(f for b, f in w if b == 1))], key=lambda x: -x[1])   # (the head's side: none of the jaw)
    jd = lambda w, k: sorted([(1, k)] + [(b, f * (1 - k)) for b, f in w if b != 1], key=lambda x: -x[1])
    W2 = []
    for i in dup:
        k = float(rz[i]); W2.append([x for x in jd(Wt[i], k) if x[1] > .004]); Wt[i] = hd(Wt[i])
    for i in inJ - inH: Wt[i] = [x for x in jd(Wt[i], max(float(rz[i]), dict(Wt[i]).get(1, 0))) if x[1] > .004]
    T2 = [tuple(D.get(i, i) for i in t) if j else t for t, j in zip(TT, jawT)]
    if RC.get('lipSnap', True) and dup:   # (the cut runs along triangle edges, a saw of little teeth: the shared points laid on the lips' line, so the lips meet on a clean seam)
        for i in dup: S[i, 1] = float(line(zf[i])) * H
    log('mouth cut: points copied', len(dup), 'triangles to the jaw', int(sum(jawT)))
    # colours (on the points as they were; the copies take their originals')
    if RC.get('own'): out = np.clip(np.asarray(col, float)[:, :3], 0, 1); src = np.ones(n, int); log('paint: the mesh\'s own')   # (the mesh's own paint, when it is good all round)
    else: out, src = paint_proj(a, smp, S, col, {'cx': 0.0}, H * float(RC.get('mirrorL', .08)), NB)
    me.update(); NRM0 = np.array([v.normal[:] for v in me.vertices]); NY = (NRM0 @ R.T)[:, 2]
    lab = np.array([0 if w[0][0] in (1, 2) else 5 + (w[0][0] - 5) if w[0][0] in (5, 6) else 7 + (w[0][0] - 3) if w[0][0] in (3, 4) else (2 if NY[i] > .3 else 4 if NY[i] < -.3 else 3) for i, w in enumerate(Wt)])
    colour_stats(out, lab, smp, a, 'proj')
    if RC.get('colourFix', True): out = colour_fix(out, lab, smp, a, src, NB)
    crow, chue = colour_stats(out, lab, smp, a, 'final')
    Sx = np.vstack([S, S[dup]]); out = np.vstack([out, out[dup]]); Wt = Wt + W2
    np.savez(os.path.join(OUT, NAME + '_dbg.npz'), S=Sx / H, b=np.array([w[0][0] for w in Wt]), c=out)
    # out: scaled so the height is 1, the body's middle over the origin, the floor at y 0
    K = 1.0 / H; zm = z0 + Lz / 2
    Gp = lambda p: [round(float(p[0] * K), 5), round(float(p[1] * K), 5), round(float((p[2] - zm) * K), 5)]
    keep = T2; used = sorted({i for tt in keep for i in tt}); remap = {o: k for k, o in enumerate(used)}
    Pp = [Gp(Sx[i]) for i in used]; Wu = [Wt[i] for i in used]; Cu = [out[i] for i in used]; Tu = [tuple(remap[i] for i in tt) for tt in keep]
    Ku = [3 if Wt[i][0][0] in (1, 2) else 1 for i in used]
    lo = [min(p[k] for p in Pp) for k in range(3)]; hi = [max(p[k] for p in Pp) for k in range(3)]
    assert len(Pp) < 65536
    e_ = lambda b: base64.b64encode(b).decode()
    jb = bytes(x for w_ in Wu for x in ([b for b, _ in w_] + [0] * (4 - len(w_))))
    wb_ = bytearray()
    for w_ in Wu:
        q = [int(round(f * 255)) for _, f in w_]; q[0] += 255 - sum(q); wb_ += bytes([max(0, min(255, x)) for x in q] + [0] * (4 - len(w_)))
    skin = dict(lo=[round(x, 5) for x in lo], hi=[round(x, 5) for x in hi],
                p=e_(b''.join(struct.pack('<3H', *[int(round((p[k] - lo[k]) / (hi[k] - lo[k] or 1) * 65535)) for k in range(3)]) for p in Pp)),
                c=e_(bytes(max(0, min(255, int(round(x * 255)))) for c in Cu for x in c)), i=e_(b''.join(struct.pack('<3H', *tt) for tt in Tu)),
                j=e_(jb), w=e_(bytes(wb_)), k=e_(bytes(Ku)), ref=[[round(float(x), 4) for x in np.mean(Cu, 0)]], bones=BB)
    # the joints (in the kit's units: height 1, floor y 0, the length's middle z 0)
    zat = lambda f: round(float((z0 + f * Lz - zm) * K), 4)
    yat = lambda f: round(float(f), 4)
    def cen(m, dflt):
        return [round(float(np.mean(Sx[:n][m][:, k])) * K - (zm * K if k == 2 else 0), 4) for k in range(3)] if m.sum() > 10 else dflt
    hips = [cen((wh > .5) & (X * s > 0), [s * .3, .25, zat(.25)]) for s in (-1, 1)]
    arms = [cen((wa > .5) & (X * s > 0), [s * .2, .15, zat(.6)]) for s in (-1, 1)]
    for p_, top in zip(hips + arms, [hy * .8] * 2 + [ay] * 2): p_[1] = round(min(top, p_[1] + .1), 4)   # (the joint toward the top of the limb, where it meets the body)
    sacm = sac > .5
    rig = {'frog': 1, 'H': 1.0, 'L': round(Lz * K, 4), 'W': round(float(np.ptp(X)) * K, 4),
           'hinge': [0, yat(yc), zat(zc)], 'nose': [0, yat(yn), zat(zn)],
           'sac': cen(sacm, [0, yat(.3), zat(.85)]), 'hips': hips, 'arms': arms,
           'mouthIn': [0, yat((yn + yc) / 2 - .03), zat((zn + zc) / 2)]}
    if crow:
        gs = {}
        for nm, r_ in crow.items():
            if r_.get('pic'): gs.setdefault(GRP[nm], []).append((r_['seen'], r_['pic']))
        rig['cref'] = {g: [round(sum(w_ * c[k] for w_, c in v) / sum(w_ for w_, _ in v) / 255, 3) for k in range(3)] for g, v in gs.items()}
        rig['chue'] = [round(x, 4) for x in chue[:2]]
    log('rig', json.dumps(rig)); log('verts', len(Pp), 'tris', len(Tu))
    json.dump({'skin': skin, 'rig': rig}, open(os.path.join(OUT, NAME + '.json'), 'w'), separators=(',', ':'))
    log('DONE')


try:
    main_f()
except Exception:
    log(traceback.format_exc()); log('FAILED')
