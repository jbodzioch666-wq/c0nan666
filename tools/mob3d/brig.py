"""Blender: rig an image-to-3D bird as one skinned hide on the old bird figure's joints (RS-967).

  blender-launcher.exe -b --factory-startup -P tools/mob3d/brig.py -- <name>      (or: python tools/mob3d/mob.py rig <name>)

The bird's mobs.json entry has "body": "bird"; its picture is a bird gliding with both wings spread out flat (the BIRD recipe, seen from
above: views bt, bq, bfa). rig.py's helpers (the mesh load, the projection) and qrig.py's colour helpers (paint_proj, colour_stats,
colour_fix, gsmooth) are used as they are. Writes out/<name>.json ({skin, rig}) in the packed form of the other kits, with rig.bird = 1,
the log out/<name>_log.txt ending in DONE, and out/<name>_facetex.png (the picture, for the feather texture).

The game's old bird (m3dBird) flies on a body, a neck and head, a tail fan, two legs and two wings, each a shoulder that beats (sh) and a
hand that flexes (hand). The kit's ten bones hang on those same joints, laid where the kit's own are (m3dBirdKit), so the old wing beat,
dive, swoop and strike drive the hide; the hide is modelled with its wings spread flat, as the old figure's rest.

Steps:
  frame   - the points' spread: the widest axis across the wings, the next along the body, the least up; up the side the picture saw
            (rig.upCam: 1 the back was seen, -1 the belly), the head the thicker end of the body (rig.headSign to override);
  joints  - a thickness map over the ground plane (each cell's height range): the body is thick, the wings thin. The body's half width
            from the rows across its middle, the shoulder inside it at the wings' leading edge, the wrist on the leading edge wristF of
            the way out, the tip the farthest point; along the middle, the head joint at the thinnest section behind the head
            (else headF of the length from the beak), the neck half way back to the body, the tail's root where the middle thins out;
  weights - by place: a wing's share ramps in across the shoulder (wingIn .. wingOut x the half width) and splits between its two
            bones round the wrist (wristBlend x the span); the rest goes to the head, the neck, the body and the tail by where it lies
            along the body, each step ramped (blendL x the length); legs only when rig.legs (talons hanging clear of the belly);
  colour  - the picture where it sees the bird, the far side its mirror image across the middle, the rest filled along the surface;
            each region brought to the picture's colours (colour_fix); and the picture itself as a texture (fu, fw: the face texture's
            route, RS-960) where it saw the bird squarely, so barred and mottled feathers stay crisp (texPx, texKB in pack.py).
"""
import os, sys, math, json
HERE_ = os.path.dirname(os.path.abspath(__file__))
_qs = open(os.path.join(HERE_, 'qrig.py'), encoding='utf-8').read()
_qcut = _qs.rindex('\ntry:\n    main_q()')
exec(compile(_qs[:_qcut], os.path.join(HERE_, 'qrig.py'), 'exec'), globals())
QU = QV = QPX = None
exec(compile(_psrc.replace(_old, "    global QA, QS, QU, QV, QPX; QA = a.copy(); QS = smp.copy(); QU = U.copy(); QV = Vv.copy(); QPX = px\n" + _old), os.path.join(HERE_, 'rig.py'), 'exec'), globals())
BB = ['body', 'neck', 'head', 'tail', 'wa.L', 'wb.L', 'wa.R', 'wb.R', 'leg.L', 'leg.R']   # (L: the wing at x < 0, the old rig's s = -1)


def ss(e0, e1, x):
    q = np.clip((x - e0) / (e1 - e0), 0, 1); return q * q * (3 - 2 * q)


def frame_b(P):
    """the bird's own frame: x across the wings, y up, z forward (the head)"""
    c = P.mean(0); Q = P - c; w, v = np.linalg.eigh(np.cov(Q.T)); ax = v[:, np.argsort(-w)]
    e1, e2, e3 = ax[:, 0], ax[:, 1], ax[:, 2]
    if RC.get('axes'): e1, e2, e3 = [np.array(a, float) for a in RC['axes']]
    if RC.get('spanAxis') or RC.get('bodyAxis', True):   # (the body's own long axis: the middle band across the wings, its spread in the plane across the span - a bird pictured from above often lies pitched in the mesh)
        if RC.get('spanAxis'): e1 = np.array(RC['spanAxis'], float); e1 /= np.linalg.norm(e1)
        X0 = Q @ e1; mb = np.abs(X0 - np.median(X0)) < float(RC.get('midBand', .06)) * np.ptp(X0)
        M = Q[mb] - np.outer(Q[mb] @ e1, e1); w2, v2 = np.linalg.eigh(np.cov(M.T)); e2 = v2[:, np.argmax(w2)]; e2 -= (e2 @ e1) * e1; e2 /= np.linalg.norm(e2); e3 = np.cross(e1, e2)
    up = e3 * (1 if (e3 @ np.array([0, -1.0, 0])) * float(RC.get('upCam', 1)) >= 0 else -1)
    if RC.get('upBy') == 'wings':   # (RS-977: the back is the side the wings are on - a bird's wings leave the top of its body, the breast and belly hang under them. Which side the picture saw says nothing: asked for from above, the owl was still drawn face and breast to the camera, and came out belly up)
        X0 = Q @ e1; sp0 = np.ptp(X0); xm = np.abs(X0 - np.median(X0)); y3 = Q @ e3; dy = float(np.mean(y3[xm > .2 * sp0]) - np.mean(y3[xm < .06 * sp0])); up = e3 * (1 if dy >= 0 else -1)
        log('frame: up by the wings: wings', round(dy, 4), 'over the body along', np.round(e3, 3).tolist())
    Z = Q @ e2; Y = Q @ up
    # the head the thicker end: the middle band's height range near each end
    X = Q @ e1; span = np.ptp(X); mid = np.abs(X - np.median(X)) < .05 * span
    lo, hi = np.percentile(Z[mid], [2, 98]); L = hi - lo
    th = lambda m: np.ptp(Y[m]) if m.sum() > 10 else 0
    tF = th(mid & (Z > hi - .2 * L)); tB = th(mid & (Z < lo + .2 * L))
    sg = float(RC.get('headSign', 1 if tF >= tB else -1))
    if RC.get('headBy') == 'narrow' and RC.get('headSign') is None:   # (RS-977: the head is the body's narrow end, the tail a fan: by the body's width across at each end, not its depth - a vulture's bare neck is thin and its talons hang at the tail end, so the thicker end was the tail and the head was put there)
        nb = np.abs(X - np.median(X)) < .22 * span; wd = lambda m: float(np.percentile(X[m], 95) - np.percentile(X[m], 5)) if m.sum() > 10 else 9.0
        wF, wB = wd(nb & (Z > hi - .15 * L)), wd(nb & (Z < lo + .15 * L)); sg = 1.0 if wF <= wB else -1.0; log('frame: head by the narrow end: widths', round(wF, 4), round(wB, 4), 'sign', sg)
    fwd = e2 * sg
    if RC.get('pitch'):   # (RS-977 pitch, degrees: the body's line turned about the span, + the head up. The middle band's long axis runs from the neck to wherever most of the rest hangs - the vulture's dangling legs pulled it a third of a right angle off its back's line)
        a_ = math.radians(float(RC['pitch'])); fwd, up = fwd * math.cos(a_) - up * math.sin(a_), up * math.cos(a_) + fwd * math.sin(a_)
    xa = np.cross(up, fwd); xa /= np.linalg.norm(xa)
    S = np.stack([Q @ xa, Q @ up, Q @ fwd], 1)
    log('frame: span axis', np.round(e1, 3).tolist(), 'fwd', np.round(fwd, 3).tolist(), 'up', np.round(up, 3).tolist(), 'end thickness', round(float(tF), 4), round(float(tB), 4))
    return S, (c, xa, up, fwd)


def joints_b(S):
    X, Y, Z = S[:, 0], S[:, 1], S[:, 2]
    span = np.ptp(X); cs = span / 90
    # the middle across: the wings' tips' midpoint, refined by the thick cells' middle
    cx = (X.max() + X.min()) / 2
    gx = np.floor((X - X.min()) / cs).astype(int); gz = np.floor((Z - Z.min()) / cs).astype(int); nx, nz = gx.max() + 1, gz.max() + 1
    lo = np.full((nx, nz), np.inf); hi = np.full((nx, nz), -np.inf)
    np.minimum.at(lo, (gx, gz), Y); np.maximum.at(hi, (gx, gz), Y); TH = np.where(np.isfinite(lo), hi - lo, 0)
    ti = TH[gx, gz]   # (each point's column thickness)
    tmax = np.percentile(ti, 99)
    thick = ti > float(RC.get('thickF', .42)) * tmax
    if thick.sum() > 50: cx = float(np.median(X[thick]))
    S[:, 0] -= cx; X = S[:, 0]
    mid = np.abs(X) < .04 * span
    zlo, zhi = np.percentile(Z[mid], [1, 99.5]); L = zhi - zlo
    # the middle's height profile along the body
    zb = np.linspace(zlo, zhi, 60); prof = np.array([np.ptp(Y[mid & (np.abs(Z - z) < L / 60)]) if (mid & (np.abs(Z - z) < L / 60)).sum() > 3 else 0 for z in zb])
    yb = np.array([np.mean(Y[mid & (np.abs(Z - z) < L / 60)]) if (mid & (np.abs(Z - z) < L / 60)).sum() > 3 else 0 for z in zb])
    # the body: where the middle is thick; its half width from the thick points across its middle rows
    pk = prof.max(); bodyZ = zb[prof > .55 * pk]; zc = float(np.median(bodyZ))
    rows = thick & (np.abs(Z - zc) < .18 * L)
    bw = float(np.percentile(np.abs(X[rows]), 92)) if rows.sum() > 30 else .1 * span
    if RC.get('bw'): bw = float(RC['bw']) * span
    yc = float(np.interp(zc, zb, yb))
    # the head: the thinnest section in front of the body and behind the beak
    zt = zhi; hz = None
    k = np.nonzero((zb > zt - float(RC.get('headMax', .5)) * L) & (zb < zt - .12 * L) & (zb > zc))[0]
    if len(k) > 2:
        j = k[np.argmin(prof[k])]; front = prof[(zb > zb[j]) & (zb < zt - .03 * L)]
        if len(front) and prof[j] < .85 * front.max(): hz = float(zb[j])
    if hz is None: hz = zt - float(RC.get('headF', .3)) * L
    if RC.get('headZ') is not None: hz = zt - float(RC['headZ']) * L
    nkz = (hz + zc) / 2 if RC.get('neckZ') is None else zt - float(RC['neckZ']) * L
    # the tail's root: behind the body where the middle thins to a fan
    k = np.nonzero(zb < zc)[0][::-1]; tz = zlo + .25 * L
    for j in k:
        if prof[j] < float(RC.get('tailThin', .35)) * pk: tz = float(zb[j]); break
    if RC.get('tailZ') is not None: tz = zlo + float(RC['tailZ']) * L
    # the wings: the shoulder inside the body at the leading edge, the wrist on the leading edge, the tip the farthest point
    W = {}
    for s, nm in ((-1, 'L'), (1, 'R')):
        side = (X * s > bw) & (X * s < bw + .08 * span)
        if side.sum() < 10: side = X * s > bw
        zf = float(np.percentile(Z[side], 92)); zr = float(np.percentile(Z[side], 10))
        sh = np.array([s * bw * float(RC.get('shIn', .7)), yc + .15 * pk, zf - .35 * (zf - zr)])
        far = X * s; ti_ = np.argmax(far); tip = S[ti_].copy()
        wf = float(RC.get('wristF', .42)); xw = s * (abs(sh[0]) + wf * (abs(tip[0]) - abs(sh[0])))
        band = np.abs(X - xw) < .02 * span
        zw = float(np.percentile(Z[band], 90)) if band.sum() > 5 else sh[2]
        yw = float(np.mean(Y[band & (Z > zw - .1 * L)])) if (band & (Z > zw - .1 * L)).sum() > 3 else sh[1]
        wr = np.array([xw, yw, zw - .02 * L])
        W[nm] = dict(sh=sh, wr=wr, tip=tip)
    for k_, v in OV.items():   # (over: 'sh.L', 'wr.R', ...: [x, y, z] in the turned frame, units of the span)
        a, b = (k_.split('.') + [None])[:2]
        if b in W and a in W[b]: W[b][a] = np.array(v, float) * span
    J = dict(span=span, L=L, bw=bw, yc=yc, zc=zc, hz=hz, nkz=nkz, tz=tz, zt=zt, zlo=zlo, pk=pk, W=W)
    log('joints:', json.dumps({k: (round(float(v), 4) if not isinstance(v, dict) else {a: {c: np.round(d, 4).tolist() for c, d in b.items()} for a, b in v.items()}) for k, v in J.items()}))
    return J


def weights_b(S, J):
    X, Y, Z = S[:, 0], S[:, 1], S[:, 2]; n = len(S); span, L, bw = J['span'], J['L'], J['bw']
    wi, wo = float(RC.get('wingIn', .75)), float(RC.get('wingOut', 1.3))
    ww = ss(wi * bw, wo * bw, np.abs(X)); BL = float(RC.get('blendL', .05)) * L
    if RC.get('wingLow'):   # (RS-977 wingLow [a, b]: no wing share on what hangs under the body (a .. b of the body's half depth below its middle) - the vulture's talons hang beside its body under the wings' roots, took a share of the wings by their place across, and were torn off by every down beat)
        ww = ww * (1 - ss(float(RC['wingLow'][0]), float(RC['wingLow'][1]), -(Y - J['yc']) / max(1e-6, J['pk'] / 2)))
    hd = ss(J['hz'] - BL, J['hz'] + BL, Z); nk = ss(J['nkz'] - BL, J['nkz'] + BL, Z) * (1 - hd); tl = ss(J['tz'] + BL, J['tz'] - BL, Z)
    bd = np.clip(1 - hd - nk - tl, 0, 1)
    WB = float(RC.get('wristBlend', .05)) * span; Wt = []
    legs = RC.get('legs'); lw = np.zeros(n)
    if legs: lw = ss(.45, .8, -(Y - J['yc']) / max(1e-6, J['pk'] / 2)) * (np.abs(X) < float(RC.get('legX', 1.6)) * bw) * (Z < J['hz']) * (Z > J['tz'] - .1 * L); log('legs: points', int((lw > .5).sum()))
    for i in range(n):
        s = 1 if X[i] > 0 else -1; side = 'R' if s > 0 else 'L'; a0 = 4 if s < 0 else 6
        xw = abs(J['W'][side]['wr'][0]); fb = float(ss(xw - WB, xw + WB, abs(X[i])))
        r = 1 - ww[i]
        ws = [(0, r * bd[i] * (1 - lw[i])), (1, r * nk[i]), (2, r * hd[i]), (3, r * tl[i]), (a0, ww[i] * (1 - fb)), (a0 + 1, ww[i] * fb), (8 if s < 0 else 9, r * bd[i] * lw[i])]
        ws = [(b, f) for b, f in ws if f > .004]; sm = sum(f for _, f in ws) or 1; Wt.append(sorted([(b, f / sm) for b, f in ws], key=lambda x: -x[1])[:4])
    return Wt


def main_b():
    mo, me, P0, T, col = load()
    NB = neighbours(me); n = len(P0)
    proj, a = project_q(me, P0, col); smp = QS if QS is not None else proj
    S, fr = frame_b(P0)
    J = joints_b(S); span = J['span']
    Wt = weights_b(S, J)
    # colours: the picture, its mirror across the middle, filled; each region to the picture's
    out, src = paint_proj(a, smp, S, col, {'cx': 0.0}, span * .5, NB)
    me.update(); NRM0 = np.array([v.normal[:] for v in me.vertices]); NY = NRM0 @ fr[2]
    lab = np.array([0 if w[0][0] == 2 else 1 if w[0][0] == 1 else 10 if w[0][0] in (4, 5, 6, 7) else 9 if w[0][0] == 3 else (2 if NY[i] > .3 else 4 if NY[i] < -.3 else 3) for i, w in enumerate(Wt)])
    colour_stats(out, lab, smp, a, 'proj')
    if RC.get('colourFix', True): out = colour_fix(out, lab, smp, a, src, NB)
    crow, chue = colour_stats(out, lab, smp, a, 'final')
    # the picture as a texture where it saw the bird squarely (the face texture's route)
    FTu = None
    if RC.get('texture', True) and QU is not None:
        h, w = QPX.shape[:2]; ui_ = np.clip(np.round(QU).astype(int), 0, w - 1); vi_ = np.clip(np.round(QV).astype(int), 0, h - 1)
        t0, t1 = RC.get('texA', [.45, .8]); wt = ss(t0, t1, a); wt = gsmooth(wt[:, None], NB, 2)[:, 0]; wt[a < .2] = 0
        sel = wt > .02
        u0, u1 = np.percentile(QU[sel], [0, 100]); v0, v1 = np.percentile(QV[sel], [0, 100]); cxp, cyp = (u0 + u1) / 2, (v0 + v1) / 2; Sx = int(round(max(u1 - u0, v1 - v0) * 1.04 + 4))
        x0, y0 = int(round(cxp - Sx / 2)), int(round(cyp - Sx / 2)); crop = np.ones((Sx, Sx, 3), np.float32)
        xa, ya, xb, yb = max(0, x0), max(0, y0), min(w, x0 + Sx), min(h, y0 + Sx); crop[ya - y0:yb - y0, xa - x0:xb - x0] = QPX[ya:yb, xa:xb]
        fu = np.clip((QU - x0 + .5) / Sx, 0, 1); fv = np.clip(1 - (QV - y0 + .5) / Sx, 0, 1); fu[~sel] = 0; fv[~sel] = 0
        FTu = dict(crop=crop, fu=fu, fv=fv, w=wt); log('texture: crop', Sx, 'px at', (x0, y0), 'vertices', int(sel.sum()), 'full', int((wt > .95).sum()), 'of', n)
    # out: scaled so the span is 1, the body's middle at the origin
    K = 1.0 / span; S = S.copy(); S[:, 1] -= J['yc']; S[:, 2] -= J['zc']
    G3 = lambda p: [round(float(p[0] * K), 5), round(float((p[1] - J['yc']) * K), 5), round(float((p[2] - J['zc']) * K), 5)]
    Gp = lambda p: [round(float(p[0] * K), 5), round(float(p[1] * K), 5), round(float(p[2] * K), 5)]
    keep = [tuple(int(v) for v in tt) for tt in T]
    used = sorted({i for tt in keep for i in tt}); remap = {o: k for k, o in enumerate(used)}
    Pp = [Gp(S[i]) for i in used]; Wu = [Wt[i] for i in used]; Cu = [out[i] for i in used]; Tu = [tuple(remap[i] for i in tt) for tt in keep]
    Ku = [3 if Wt[i][0][0] == 2 else 1 for i in used]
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
    if FTu is not None:
        q16 = lambda x: int(round(float(np.clip(x, 0, 1)) * 65535))
        skin['fu'] = e_(b''.join(struct.pack('<2H', q16(FTu['fu'][i]), q16(FTu['fv'][i])) for i in used)); skin['fw'] = e_(bytes(int(round(float(np.clip(FTu['w'][i], 0, 1)) * 255)) for i in used))
        c_ = FTu['crop']; save_png(np.clip(c_ * 255, 0, 255).astype(np.uint8), os.path.join(OUT, NAME + '_facetex.png'))
    Wd = J['W']; Y0, Z0 = J['yc'], J['zc']
    # the beak's tip and the legs' roots
    mid = np.abs(S[:, 0]) < .05 * span; nose = S[mid][np.argmax(S[mid][:, 2])]
    rig = {'bird': 1, 'span': 1.0, 'L': round(J['L'] * K, 4), 'bw': round(J['bw'] * K, 4), 'top': round(float(S[:, 1].max()) * K, 4), 'bot': round(float(S[:, 1].min()) * K, 4),
           'neck': [0, 0, round((J['nkz'] - Z0) * K, 4)], 'head': [0, round(float(np.mean(S[mid & (np.abs(S[:, 2] - (J['hz'] - Z0)) < .05 * J['L'])][:, 1])) * K, 4) if (mid & (np.abs(S[:, 2] - (J['hz'] - Z0)) < .05 * J['L'])).sum() > 3 else 0, round((J['hz'] - Z0) * K, 4)],
           'nose': Gp(nose), 'tail': [0, 0, round((J['tz'] - Z0) * K, 4)], 'tailTip': round((J['zlo'] - Z0) * K, 4),
           'wings': [[G3(Wd[s][k]) for k in ('sh', 'wr', 'tip')] for s in ('L', 'R')],
           'legs': [[round(-.35 * J['bw'] * K, 4), round(-.25 * J['pk'] * K, 4), round(-.1 * J['L'] * K, 4)], [round(.35 * J['bw'] * K, 4), round(-.25 * J['pk'] * K, 4), round(-.1 * J['L'] * K, 4)]],
           'picView': {'bt': 'top', 'bq': 'top', 'bfa': 'topfront', 'bf': 'front'}.get(CFG.get('view', 'bt'), 'top')}
    if RC.get('headLevel') is not None or RC.get('headPitch') is not None:   # (RS-977: the head's rest turn about its joint, for the game to hold the head's bone at (rig.headPitch, radians about x: + lowers the beak). The mesh makes the head as the picture drew it - the vulture's, seen from above, came out bent up over its back, its beak at the sky. headLevel: the beak's tip (the head's point furthest from its joint) is turned to headLevel radians over the body's line; headPitch gives the turn outright (an owl's beak is too small to find))
        hj = np.array(rig['head']) / K; hp_ = S[(S[:, 2] > hj[2]) & (np.abs(S[:, 0]) < .12 * span)]; tp = hp_[np.argmax(np.linalg.norm(hp_ - hj, axis=1))] - hj; el = math.atan2(float(tp[1]), float(tp[2]))
        rig['headPitch'] = round(float(RC['headPitch']) if RC.get('headPitch') is not None else el - float(RC['headLevel']), 4); log('head: beak elevation', round(math.degrees(el), 1), 'deg; rest turn', rig['headPitch'])
    if FTu is not None: rig['fk'] = CFG.get('kit', NAME)
    if crow:
        gs = {}
        for nm, r_ in crow.items():
            if r_.get('pic'): gs.setdefault(GRP[nm], []).append((r_['seen'], r_['pic']))
        rig['cref'] = {g: [round(sum(w_ * c[k] for w_, c in v) / sum(w_ for w_, _ in v) / 255, 3) for k in range(3)] for g, v in gs.items()}
        rig['chue'] = [round(x, 4) for x in chue[:2]]
    log('rig', json.dumps(rig)); log('verts', len(Pp), 'tris', len(Tu))
    json.dump({'skin': skin, 'rig': rig}, open(os.path.join(OUT, NAME + '.json'), 'w'), separators=(',', ':'))
    log('DONE')


def save_png(A, fp):   # (Blender's Python has no PIL: through a Blender image, rows bottom up)
    hh, ww = A.shape[:2]; im = bpy.data.images.new('btex', ww, hh, alpha=False); im.colorspace_settings.name = 'sRGB'
    rgba = np.concatenate([A[::-1].astype(np.float32) / 255, np.ones((hh, ww, 1), np.float32)], 2)
    im.pixels.foreach_set(rgba.ravel()); im.filepath_raw = fp; im.file_format = 'PNG'; im.save()


try:
    main_b()
except Exception:
    log(traceback.format_exc()); log('FAILED')
