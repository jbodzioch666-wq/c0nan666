"""Depthcrawl AFK heroes: the weights round the shoulders of a packed body file made anew under the arm; si, sw and the pictures' texels of the few stretched triangles are written (2026-12-23, the Bloodreaver's four).
python armpit.py in.js out.js ['{"arm": [0.15, 0.55], "top": [0.0, 0.09], "sides": [-1, 1], ...}']
Blender's heat weights gave the arm a quarter to a third of the whole side of the chest: with both arms over the head the vest went up with them like a sail and its lower edge, leather
and skin smeared across the same few triangles, was drawn out into a rag. Here what is cloth on the trunk (the finish mask says what is cloth; fur by its colour) stays with the chest, the arm's
own skin goes with the arm from `arm` (shares of the upper arm's length) on, and the skin between them takes the whole stretch evenly: a harmonic field over the welded surface.
Above the joint (`top`: metres under it, none of the new to all of it) the straps, plates and furs keep the weights they had."""
import sys, json, base64, io, numpy as np
from PIL import Image
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import spsolve
f, out = sys.argv[1:3]; O = {"arm": [.2, .6], "top": [0., .09], "sides": [-1, 1], "r": .42, "cloth": 90}; O.update(json.loads(sys.argv[3]) if len(sys.argv) > 3 else {})
s = open(f, newline='').read(); i0 = s.index("'] = ") + 5; e = s.rindex(';'); d = json.loads(s[i0:e]); H = d['hosts']; J = {k: np.array(v) for k, v in d['joints'].items()}
g = lambda k, t, w: np.frombuffer(base64.b64decode(d[k]), t).reshape(-1, w).copy(); p, nr, uv, si, sw = g('p', np.uint16, 3), g('n', np.int8, 3), g('uv', np.uint16, 2), g('si', np.uint8, 4), g('sw', np.uint8, 4); I = g('i', np.uint32 if d.get('i32') else np.uint16, 3).astype(int)
b = np.array(d['box']); P = p / 65535 * (b[3:] - b[:3]) + b[:3]; n = len(P); W = np.zeros((n, len(H))); [np.add.at(W, (np.arange(n), si[:, k]), sw[:, k] / 255.) for k in range(4)]; W0 = W.copy()
def samp(k):
    a = np.array(Image.open(io.BytesIO(base64.b64decode(d['tex'][k].split(',')[1])))).astype(float); h, w = a.shape[:2]; q = 0
    for dx, dy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)): q = q + a[np.clip(((1 - uv[:, 1] / 65535) * h).astype(int) + dy, 0, h - 1), np.clip((uv[:, 0] / 65535 * w).astype(int) + dx, 0, w - 1)]
    return q / 5
M = samp('mask'); mk, col = M[:, 0], samp('col'); at = np.unique(p, axis=0, return_inverse=True)[1].ravel(); m = at.max() + 1; cnt = np.bincount(at); weld = lambda v: np.bincount(at, v, m) / cnt
warm = (col[:, 0] - col[:, 2]) / (col.max(1) + 1)   # (skin is olive to brown, fur grey or black)
cloth = np.clip((weld(mk) - O['cloth'] * .6) / (O['cloth'] * .8), 0, 1); fur = np.clip(np.maximum((weld(M[:, 2]) - 60) / 60, (O.get('fur', .16) - weld(warm)) / .06), 0, 1) * (1 - cloth); Q = np.zeros((m, 3)); Q[at] = P
T = at[I]; ed = np.unique(np.sort(np.r_[T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]], 1), axis=0); ed = ed[ed[:, 0] != ed[:, 1]]; iT = H.index('torsoIn'); step = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
ARM = []
for sd in O['sides']:
    c = 'L' if sd > 0 else 'R'; S, E = J['sh' + c], J['el' + c]; iS, iE, iH = [H.index(k + str(sd)) for k in ('sh', 'el', 'hand')]; L = np.linalg.norm(E - S); ax = (E - S) / L
    arm = np.array([weld(W[:, k]) for k in (iS, iE, iH)]); t0 = weld(W[:, iT]); pool = arm[0] + t0; s0 = arm[0] / np.maximum(pool, 1e-6); v = Q - S; t = v @ ax / L; off = np.linalg.norm(v - np.outer(np.clip(t, 0, 1), ax * L), axis=1)
    near = (np.linalg.norm(v, axis=1) < O['r']) & (Q[:, 0] * sd > .02) & (pool > .02); ix = -np.ones(m, int); ix[near] = np.arange(near.sum()); k = near.sum()
    inw = np.array([-sd, 0, 0.]); inw -= ax * (inw @ ax); inw /= np.linalg.norm(inw); fu = fur * (sd not in O.get('nofur', []))
    for _ in range(O.get('grow', 0)): z = np.zeros(m); np.maximum.at(z, ed[:, 0], fu[ed[:, 1]]); np.maximum.at(z, ed[:, 1], fu[ed[:, 0]]); fu = np.maximum(fu, z * .85)
    under = step((v @ inw + O.get('out', .02)) / .05) * (1 - fu) * step((-v[:, 1] - O['top'][0]) / (O['top'][1] - O['top'][0])) * (1 - step((v[:, 2] - O.get('front', [9, 10])[0]) / (O.get('front', [9, 10])[1] - O.get('front', [9, 10])[0])))
    # the arm's own: past `arm` along the bone and near it, or what the elbow has a share in
    own = np.clip(np.maximum(step((t - O['arm'][0]) / (O['arm'][1] - O['arm'][0])) * (off < O.get('wide', .085)), (arm[1] + arm[2]) * 3), 0, 1); own *= 1 - np.maximum(cloth, fu) * (t < O.get('sleeve', .7)); cl = cloth * (own < .5)
    x = ed[near[ed].all(1)]; w = 1 / np.maximum(np.linalg.norm(Q[x[:, 0]] - Q[x[:, 1]], axis=1), .002); A = coo_matrix((np.r_[w, w], (np.r_[ix[x[:, 0]], ix[x[:, 1]]], np.r_[ix[x[:, 1]], ix[x[:, 0]]])), shape=(k, k)).tocsr()
    # (the straps' rear edge over the joint rode with the arm and turned over into the pit: `strap`, how much of its old share it keeps)
    g0 = s0 * (1 - (1 - O.get('strap', 1)) * cl * step((-v[:, 2] - .03) / .04) * step((v[:, 1] + .09) / .05))
    big = 3000.; edge = np.linalg.norm(v, axis=1) > O['r'] - .03; keep = np.where(edge, big, 0) + (1 - under) * O.get('hold', 800) + O.get('tie', .3)
    kc = under * cl * O.get('stiff', 2000); ko = under * np.where(own > .97, big, 0); den = keep + kc + ko; goal = ((keep + kc * O.get('share', .35)) * g0 + ko * np.maximum(s0, 1)) / den
    x_ = spsolve(diags(np.asarray(A.sum(1)).ravel() + den[near]) - A, den[near] * goal[near]); sn = s0.copy(); sn[near] = np.clip(x_, 0, 1)
    skin = np.zeros(m, bool)   # (`lining`: boxes from the joint, metres, x outward: the pit's own skin that the mask took for leather)
    for q in O.get('lining', []): skin |= ((v * [sd, 1, 1] >= q[:3]) & (v * [sd, 1, 1] <= q[3:])).all(1)
    clean = near & (own > .5) & (np.maximum(cloth, fu) < .1) & (arm[1] + arm[2] < .5); ARM.append((S, ax, sn, near, sd, np.maximum(cl, fu) * ~skin, under, clean))
    a = near[at]; pl = W[a, iS] + W[a, iT]; W[a, iS] = pl * sn[at][a]; W[a, iT] = pl * (1 - sn[at][a])
    print(f.split('/')[-1], c, 'points', int(near.sum()), 'cloth', int((cl[near] > .5).sum()), 'arm', int((own[near] > .97).sum()), 'most change', round(float(np.abs(W - W0)[:, iS].max()), 2))
o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w /= w.sum(1, keepdims=True); w8 = np.floor(w * 255).astype(int); w8[np.arange(n), 0] += 255 - w8.sum(1); same = np.abs(W - W0).max(1) < .002; o[same] = si[same]; w8[same] = sw[same]
# the skin's texels: triangles drawn out more than twice with the arm over the head show whatever little is painted on them as long streaks - the vest's edge most of all. There the skin takes
# the even colour of the skin round it, flat, and the vest ends where the arm's pull begins. Hanging, those triangles lie in the pit, unseen
def enc(a, q, whole=False): z = io.BytesIO(); Image.fromarray(a).save(z, 'WEBP', quality=100 if whole else q, lossless=whole, method=6, exact=True); return 'data:image/webp;base64,' + base64.b64encode(z.getvalue()).decode()
if O.get('paint', 1):
    TX = {k: np.array(Image.open(io.BytesIO(base64.b64decode(d['tex'][k].split(',')[1])))) for k in ('col', 'nrm', 'mr', 'mask') if k in d['tex']}; Z = TX['col'].shape[0]; pic = np.zeros((Z, Z, 4), np.float32); own = np.zeros((Z, Z), bool)
    U = np.c_[uv[:, 0] / 65535, 1 - uv[:, 1] / 65535] * Z - .5; lum = col.mean(1); G = np.zeros(m); SK = np.zeros((m, 3))
    for S, ax, sn, near, sd, cl, under, clean in ARM:
        ang = O.get('raise', 125) * np.pi / 180; R = lambda v, a: v * np.cos(a)[:, None] + np.cross([-1., 0, 0], v) * np.sin(a)[:, None] + np.outer(v[:, 0] * (1 - np.cos(a)), [1., 0, 0])
        X = Q + 0; rr = R(Q - S, np.full(m, ang)) + S; X = np.where(near[:, None], Q * (1 - sn[:, None]) + rr * sn[:, None], Q); tn = near[T].all(1); L0 = np.linalg.norm(Q[T] - Q[np.roll(T, -1, 1)], axis=2); L1 = np.linalg.norm(X[T] - X[np.roll(T, -1, 1)], axis=2)
        st = (L1 / np.maximum(L0, 1e-4)).max(1) * tn; G2 = np.zeros(m); c2 = np.zeros(m); [np.add.at(G2, T[:, k], st) for k in range(3)]; [np.add.at(c2, T[:, k], tn * 1.) for k in range(3)]; G = np.maximum(G, np.where(near, G2 / np.maximum(c2, 1), 0))
        # the skin's own colour: from clean skin of this arm, carried over the surface by smoothing
        rgb = np.array(O.get('skin', [97, 86, 66]), float); med = np.array([np.median(weld(col[:, k])[clean]) for k in range(3)]) if clean.sum() > 20 else rgb   # (hidden under fur: the Half-Orc's as on his other bodies)
        good = near & (cl < .1) & (weld(mk) < 30) & (weld(warm) > .2) & (weld(lum) > O.get('dark', .8) * med.mean()); C = np.where(good[:, None], np.stack([weld(col[:, k]) for k in range(3)], 1), med); x = ed[near[ed].all(1)]; dg = np.bincount(x.ravel(), minlength=m)[:, None] + 1.
        hd = np.where(good & (G < 1.6), .25, 0)[:, None]; C0 = C.copy()
        for _ in range(60): z = C.copy(); np.add.at(z, x[:, 0], C[x[:, 1]]); np.add.at(z, x[:, 1], C[x[:, 0]]); C = z / dg * (1 - hd) + C0 * hd
        SK = np.where(near[:, None], C, SK); print('  skin', med.round(), 'stretched triangles', int((st > 2).sum()))
        # (and the light runs smoothly over them: their normals, made for a crease, drew it in ridges)
        nk = (step((G - 1.4) / .6) * near * (1 - cl) * under)[:, None]; NN = np.stack([weld(nr[:, k].astype(float)) for k in range(3)], 1); N1 = NN.copy()
        for _ in range(O.get('even', 40)): z = N1.copy(); np.add.at(z, x[:, 0], N1[x[:, 1]]); np.add.at(z, x[:, 1], N1[x[:, 0]]); z /= np.linalg.norm(z, axis=1, keepdims=True) + 1e-9; N1 = N1 * (1 - nk) + z * 127 * nk
        z = N1[at]; z /= np.linalg.norm(z, axis=1, keepdims=True) + 1e-9; ch = nk[at, 0] > .05; nr[ch] = np.round(z[ch] * 127).astype(np.int8)
        cut = O.get('cut', .3); F = np.where((st > O.get('from', 1.7)) & (sn[T].max(1) > cut) & (cl[T].min(1) < .5) & (under[T].max(1) > .3))[0]; allT = np.zeros(len(T), bool); allT[F] = 1
        for i in F:   # (the texels of one triangle; share of the arm, skin colour and stretch run across it)
            tu = U[I[i]]; lo = np.floor(tu.min(0) - 1.5).astype(int).clip(0, Z - 1); hi = np.ceil(tu.max(0) + 1.5).astype(int).clip(0, Z - 1); gx, gy = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1)); a, b_, c_ = tu; dt = (b_[0] - a[0]) * (c_[1] - a[1]) - (c_[0] - a[0]) * (b_[1] - a[1])
            if abs(dt) < 1e-6: continue
            u = ((gx - a[0]) * (c_[1] - a[1]) - (c_[0] - a[0]) * (gy - a[1])) / dt; w_ = ((b_[0] - a[0]) * (gy - a[1]) - (gx - a[0]) * (b_[1] - a[1])) / dt; h = max(np.linalg.norm(b_ - a), np.linalg.norm(c_ - a), np.linalg.norm(c_ - b_)); eps = 1.5 * h / abs(dt); ins = (u >= -1e-3) & (w_ >= -1e-3) & (u + w_ <= 1.001); r_ = (u >= -eps) & (w_ >= -eps) & (u + w_ <= 1 + eps)
            bc = np.stack([1 - u - w_, u, w_], -1); q = T[i]; sh = bc @ sn[q]; k = step((bc @ G[q] - O.get('from', 1.7)) / .8) * step((sh - cut) / .06 + .5) * step(bc @ under[q] * 2); v_ = np.concatenate([bc @ SK[q], k[..., None]], -1); y0, x0 = gy[0, 0], gx[0, 0]; sl = (slice(y0, y0 + gx.shape[0]), slice(x0, x0 + gx.shape[1])); put = ins | (r_ & ~own[sl]); pic[sl][put] = v_[put]; own[sl] |= ins
    k = pic[..., 3:]; print('  texels painted', int((k > .5).sum())); TX['col'] = np.clip(TX['col'] * (1 - k) + pic[..., :3] * k, 0, 255).round().astype(np.uint8); d['tex']['col'] = enc(TX['col'], O.get('q', 86))
    for name, to in (('nrm', (128, 128, 255)), ('mr', None), ('mask', None)):
        if name not in TX: continue
        t_ = TX[name]; z = t_.shape[0]; ks = np.asarray(Image.fromarray(np.uint8(k[..., 0] * 255)).resize((z, z), Image.BOX)) / 255.
        if name == 'mask': to = (0, 0, 0) + ((255,) if t_.shape[2] == 4 else ())
        if name == 'mr': sk = samp('mr')[(mk < 20) & (warm > .2)]; to = np.median(sk, 0)
        TX[name] = np.clip(t_ * (1 - ks[..., None]) + np.array(to, float) * ks[..., None], 0, 255).round().astype(np.uint8); d['tex'][name] = enc(TX[name], 90, name == 'mask')
bb = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode(); d['n'] = bb(nr); d['si'], d['sw'] = bb(o.astype(np.uint8)), bb(w8.astype(np.uint8)); open(out, 'w', newline='').write(s[:i0] + json.dumps(d, separators=(',', ':')) + s[e:])
