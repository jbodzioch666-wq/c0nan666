"""The octopus of Depthcrawl AFK, made from numbers and a skin in space: one closed skin (sac, head, web, eight arms), suckers, eyes with lids, a siphon, papillae; barnacles and a crest as parts of their own.
  python make.py <workdir> [--size 2048] [--quick]      writes <workdir>/col.png nrm.png mr.png, view of the atlas, and afk/art/octopus.js
Lengths are those of DC3D's tentacle rig (its arms 0.48 long); y up, +z the face, the origin DC3D's head joint; the arms lie straight out from the crown, which is at y CY. README.md tells the rest."""
import base64, io, json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from noise import value, fbm, ridged, cells, sm

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'afk', 'art', 'octopus.js')
CY, R0, LA, NB = -0.07, 0.07, 0.95, 24          # the crown's height, where an arm's line begins, its length, its bones
S0, WEB, DIP = 0.045, 0.27, 0.42                # the web: from, to (along the arm, units), how far its edge hangs back between two arms
NA, TOP, BOT, WM = 8, 8, 8, 4                   # arms; quads over an arm, under it, across the web
AT, WB = np.radians(np.linspace(-100, 100, TOP + 1)), np.radians([122, 141, 160, 180, 200, 219, 238])
RING = np.concatenate([AT, WB])
EYE = dict(v=0.335, th=0.93, r=0.0205)          # where the eyes sit on the body (v along it, th round it from the front)
lerp = lambda a, b, t: a + (b - a) * t


def wid(s):
    """half an arm's width at s units along it"""
    u = np.clip(s / LA, 0, 1); return 0.0375 * (1 - u) ** 1.05 * (1 + 0.10 * np.exp(-u * 14)) + 0.0011


# ---------------------------------------------------------------- the body: a surface round a bent line
AX = np.array([[-0.075, 0.006], [-0.036, 0.009], [0.002, 0.012], [0.036, 0.008], [0.068, -0.012], [0.093, -0.046], [0.110, -0.092], [0.114, -0.148], [0.104, -0.205], [0.082, -0.257], [0.050, -0.298]])   # y, z
#        v     x      top    under
RAD = np.array([[0, .098, .098, .098], [.10, .096, .094, .094], [.2, .089, .087, .086], [.32, .085, .082, .078], [.42, .091, .080, .066], [.52, .112, .092, .072], [.63, .133, .108, .088], [.75, .139, .115, .102], [.86, .119, .100, .094], [.94, .082, .070, .068], [1.0, .0, .0, .0]])


def spl(x, y, q):
    from scipy.interpolate import PchipInterpolator
    return PchipInterpolator(x, y)(q)


def axis(v):
    d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(AX, axis=0).T))]); d /= d[-1]
    from scipy.interpolate import CubicSpline
    c = CubicSpline(d, AX); p = c(v); t = c(v, 1); t /= np.linalg.norm(t, axis=-1, keepdims=True)
    return p[..., 0], p[..., 1], t[..., 0], t[..., 1]


def body0(th, v):
    """the plain form: a point for each (th, v), and its way outward"""
    y, z, ty, tz = axis(v)
    ny, nz = -tz, ty                                            # (square to the line, from the face over the crown to the sac's back)
    x = v * 1.0
    r = [spl(RAD[:, 0], RAD[:, k], x) for k in (1, 2, 3)]
    e = np.sqrt(np.clip(1 - ((v - 0.86) / 0.14).clip(0, 1) ** 2, 0, 1)); base = [spl(RAD[:-1, 0], RAD[:-1, k], np.minimum(x, 0.94)) for k in (1, 2, 3)]
    r = [np.where(v > 0.86, spl([0.86, 0.94, 1.0], [RAD[8, k], RAD[8, k], RAD[8, k]], np.clip(v, 0.86, 1)) * e, b) for k, b in zip((1, 2, 3), base)]
    c, s = np.cos(th), np.sin(th); rn = np.where(c > 0, r[1], r[2])
    return np.stack([s * r[0], y + ny * c * rn, z + nz * c * rn], -1), np.stack([s, ny * c, nz * c], -1)


def bump(P, at, r):
    return np.exp(-((P - np.asarray(at)) ** 2).sum(-1) / (r * r))


EYEP = {}
def eyeat():
    if not EYEP:
        p, o = body0(np.array([EYE['th'], -EYE['th']]), np.array([EYE['v']] * 2)); EYEP['p'] = p + o * 0.0165; EYEP['o'] = o
    return EYEP


def big(P, th, v):
    """what the low mesh itself shows, along the way outward: the brow and eye mounds, the sac's folds and slackness, the groove where the sac's edge lies on the head"""
    E = eyeat(); Ps = P * [1, 1, 1]; h = 0
    head = 1 - sm(0.36, 0.52, v); sac = sm(0.4, 0.56, v); tip = 1 - sm(0.9, 1.0, v)
    for p in E['p']:
        h = h + 0.030 * bump(P, p + [0, -0.004, -0.004], 0.036) * head
        h = h + 0.013 * bump(P, p + [-0.3 * p[0], 0.026, 0.012], 0.026) * head          # (the brow over it, toward the middle)
    h = h - 0.010 * np.exp(-((v - 0.27) / 0.09) ** 2) * np.exp(-(th / 0.33) ** 2)                                      # (between the eyes)
    h = h - 0.012 * np.exp(-((v - 0.445 - 0.035 * np.cos(th)) / 0.028) ** 2) * sm(0.5, 1.4, np.abs(th))                                       # (under the sac's edge)
    h = h + 0.007 * np.exp(-((v - 0.505 - 0.035 * np.cos(th)) / 0.03) ** 2) * sm(0.5, 1.4, np.abs(th))
    lo = (fbm(Ps, 9, 2, 3) - 0.5) * 0.050 + (fbm(Ps, 19, 2, 5) - 0.5) * 0.026
    q = np.stack([th * 0.10 + 0.6 * (fbm(Ps, 8, 2, 11) - 0.5) * 0.2, v * 0.10, v * 0], -1)          # (long folds from the eyes over the sac, as a slack bag hangs)
    lo = lo + 0.016 * (ridged(q * [1, 0.35, 1] + 3, 34, 2, 7) - 0.45) * sm(0.42, 0.55, v) * (1 - 0.6 * sm(0.75, 0.95, v))
    q2 = np.stack([th * 0.03, v * 0.42 + 0.05 * fbm(Ps, 14, 2, 23), v * 0], -1)                          # (creases across the neck and the head's side)
    lo = lo + 0.011 * (ridged(q2, 34, 2, 13) - 0.45) * np.exp(-((v - 0.4) / 0.12) ** 2)
    return h + lo * (0.35 * head + sac) * tip


# ---------------------------------------------------------------- the skin: colour, relief, wetness at a point
C = lambda *c: np.array(c, np.float32) / 255
DARK, DEEP, RUST, BRICK, OCHRE, PALE, CREAM, ROSE = C(44, 17, 15), C(82, 29, 22), C(142, 58, 36), C(168, 82, 52), C(196, 138, 92), C(214, 176, 142), C(224, 196, 176), C(196, 128, 112)


def mix(a, b, t):
    return a + (b - a) * np.asarray(t)[..., None]


def skin(P, pale, along=None):
    """P: points; pale 0 the back .. 1 the underside. -> colour (sRGB 0..1), relief (units), roughness, scars, glow"""
    w = P + 0.012 * (np.stack([fbm(P, 22, 2, 40), fbm(P, 22, 2, 41), fbm(P, 22, 2, 42)], -1) - 0.5)
    n1, n2, n3 = fbm(w, 11, 4, 50), fbm(w, 26, 4, 51), fbm(w, 90, 3, 52)
    d1, b1, c1 = cells(w, 62, 60); d2, b2, c2 = cells(w, 150, 61); d3, b3, c3 = cells(P, 330, 62)
    net = 1 - sm(0.02, 0.24, b1); net2 = 1 - sm(0.02, 0.3, b2)                                           # (the dark net between the pads of skin)
    big_, up = sm(0.47, 0.64, n1), 1 - pale
    col = mix(np.broadcast_to(RUST, P.shape), BRICK, sm(0.35, 0.65, n2))
    col = mix(col, OCHRE, 0.75 * sm(0.52, 0.72, fbm(w, 17, 3, 53)) * (0.45 + 0.55 * c1))
    col = mix(col, DEEP, 0.88 * big_ * (0.7 + 0.3 * n3))                                                    # (the dark blotches: chromatophores open)
    col = mix(col, DARK, 0.62 * sm(0.58, 0.74, n1) * sm(0.3, 0.7, n3))
    col = mix(col, DEEP, 0.66 * net * (0.4 + 0.6 * big_ + 0.25 * n2)); col = mix(col, DARK, 0.38 * net2 * (0.35 + 0.65 * sm(0.4, 0.6, n2)))
    # (pads lit pale in their middle, and scattered white-ish flecks in clusters)
    col = mix(col, PALE, 0.42 * sm(0.42, 0.05, d1) * sm(0.55, 0.9, c1) * (1 - 0.6 * big_)); fl = sm(0.24, 0.10, d2) * sm(0.80, 0.93, c2) * sm(0.45, 0.62, fbm(w, 14, 2, 54))
    col = mix(col, CREAM, 0.7 * fl)
    col = mix(col, DARK, 0.30 * sm(0.30, 0.12, d3) * sm(0.55, 0.8, c3) * up)                                  # (single dots, seen near)
    col = col * (0.86 + 0.28 * n3)[..., None]
    # the underside: cream and rose, the dots of colour thinning out over the edge
    un = mix(np.broadcast_to(CREAM, P.shape), ROSE, 0.55 * sm(0.4, 0.7, n2)); un = mix(un, BRICK, 0.55 * sm(0.34, 0.14, d2) * sm(0.45, 0.75, c2)); un = un * (0.88 + 0.2 * n3)[..., None]
    col = mix(col, un, pale)
    # relief: pads and their grooves, small warts, fine crinkle
    pads = np.sqrt(np.clip(sm(0.0, 0.42, b1), 0, 1)); wart = sm(0.42, 0.0, d2) * sm(0.62, 0.95, c2)
    rel = 0.0024 * pads * (0.55 + 0.45 * c1) + 0.0011 * np.sqrt(sm(0, 0.4, b2)) + 0.0024 * wart + 0.0009 * n3 + 0.0016 * (ridged(w, 40, 2, 56) - 0.5)
    rel = rel * (0.25 + 0.75 * up) + 0.0005 * (1 - up) * n3
    wet = sm(0.44, 0.62, fbm(P, 8, 3, 57)); rough = 0.66 - 0.29 * wet + 0.13 * (n3 - 0.5) + 0.07 * net - 0.05 * pale
    # scars: long pale weals, the round marks of suckers (the Kraken shows them)
    a = ridged(w * [1, 0.35, 0.8], 9, 1, 70); sc = sm(0.982, 0.997, a) * sm(0.5, 0.6, fbm(P, 7, 2, 71))
    d4, b4, c4 = cells(P, 21, 72); q = np.abs(d4 - (0.10 + 0.13 * c4 ** 2)); ring = sm(0.045, 0.012, q) * (c4 > 0.62)
    scar = np.clip(np.maximum(sc, 0.85 * ring), 0, 1)
    # glow: small lights in lines and clusters (the Thing Below)
    d5, b5, c5 = cells(P, 74, 80); g = sm(0.30, 0.07, d5) * sm(0.35, 0.5, c5) * sm(0.46, 0.58, fbm(P, 10, 2, 81)) * (1 - 0.8 * pale); g = np.maximum(g, 0.10 * sm(0.55, 0.8, fbm(w, 13, 3, 82)) * (1 - pale))
    return np.clip(col, 0, 1), rel, np.clip(rough, 0.2, 0.9), scar, np.clip(g, 0, 1)


def paleof(beta, P):
    a = np.abs(np.arctan2(np.sin(beta), np.cos(beta))); return sm(1.45, 2.0, a + 0.7 * (fbm(P, 45, 2, 90) - 0.5))


def armP(s, beta):
    w = wid(s); return np.stack([w * np.sin(beta), w * 0.94 * np.cos(beta), s + 3.0], -1)   # (an arm's own frame: aside, up, along)


# ---------------------------------------------------------------- the atlas: x0, y0, w, h of 2048
CH = dict(body=(0, 0, 2048, 1100), arm=(0, 1108, 2048, 560), web=(0, 1676, 900, 364), cup=(908, 1676, 180, 180), eye=(1096, 1676, 360, 360), barn=(1464, 1676, 284, 364), horn=(1756, 1676, 284, 364))
UM = 1.0


def uv(ch, a, b):
    """a, b 0..1 in a chart (its edge kept 3 px in) -> the picture's u, v (v up)"""
    x, y, w, h = CH[ch]; return np.stack([(x + 3 + np.asarray(a) * (w - 6)) / 2048, 1 - (y + 3 + np.asarray(b) * (h - 6)) / 2048], -1)


def texels(ch, S):
    x, y, w, h = [int(round(q * S / 2048)) for q in CH[ch]]; m = 3 * S / 2048
    b, a = np.mgrid[0:h, 0:w].astype(np.float32); return (slice(y, y + h), slice(x, x + w)), (a + 0.5 - m) / (w - 2 * m), (b + 0.5 - m) / (h - 2 * m)


def normal(rel, du, dv):
    """relief (units) -> normal map; du, dv: units a texel (x right, y down)"""
    gy, gx = np.gradient(rel); nx, ny = -gx / du, gy / dv; k = 1 / np.sqrt(nx * nx + ny * ny + 1); return np.stack([nx * k, ny * k, k], -1)


VB = lambda j: j                                 # rows of the body chart: v itself
def crownskin(P, v, pale):
    """near the crown the body's skin is that of the two arms beside it, run into each other as on the web between them; and how much of it"""
    a = (np.arctan2(P[..., 0], P[..., 2]) / (np.pi / 4) - 0.5) % 8; i = np.floor(a); f = a - i; R = np.hypot(P[..., 0], P[..., 2]); X = []
    for d in (f, f - 1): X.append(skin(np.stack([R * np.sin(d * np.pi / 4), P[..., 1] - CY, R * np.cos(d * np.pi / 4) - R0 + 3.0], -1), pale))
    w = 0.03 + 1.6 * v; q = sm(0.5 - w, 0.5 + w, f); return [mix(x, y, q) if x.ndim == 3 else lerp(x, y, q) for x, y in zip(*X)], 1 - sm(0.03, 0.17, v)


def bake(S):
    col = np.zeros((S, S, 3), np.float32); nrm = np.zeros((S, S, 3), np.float32); nrm[..., 2] = 1; mr = np.zeros((S, S, 3), np.float32); mr[..., 1] = 0.5
    def put(sl, c, n, r, sc, g):
        col[sl] = c; nrm[sl] = n; mr[sl] = np.stack([sc, r, g], -1)
    # the body
    sl, a, b = texels('body', S); th = (a - 0.5) * 2 * np.pi; v = np.clip(b, 0, 1); P0, O = body0(th, v); P = P0 + O * big(P0, th, v)[..., None]
    pale = 0.75 * sm(1.9, 2.9, np.abs(th) + 0.8 * (fbm(P, 24, 2, 91) - 0.5)) * sm(0.3, 0.6, v)
    A = skin(P, pale); B, k = crownskin(P, v, 0 * v); X = [mix(p, q, k) if p.ndim == 3 else lerp(p, q, k) for p, q in zip(A, B)]
    # (skin round the eyes: a dark spoke from the pupil's line, fine rings of folds)
    for p in eyeat()['p']:
        d = np.sqrt(((P - p) ** 2).sum(-1)); X[0] = mix(X[0], DEEP, 0.6 * sm(0.052, 0.024, d)); X[1] = X[1] + 0.0016 * np.sin(d * 900 + 3 * fbm(P, 40, 2, 92)) * sm(0.055, 0.03, d); X[2] = X[2] - 0.12 * sm(0.05, 0.025, d)
    rx = 0.10; ln = 0.52
    ring = np.maximum(np.linalg.norm(np.roll(P, -1, 1) - np.roll(P, 1, 1), axis=-1) / 2, 2e-5); dn = np.maximum(np.linalg.norm(np.gradient(P, axis=0), axis=-1), 2e-5)
    # (folds finer than the mesh)
    fine = 0.0045 * (ridged(np.stack([th * 0.10 + 0.05 * fbm(P, 12, 2, 24), v * 0.05, v * 0], -1), 95, 2, 25) - 0.4) * sm(0.42, 0.56, v) * (1 - sm(0.88, 0.97, v)) + 0.004 * (ridged(np.stack([th * 0.02, v * 0.5 + 0.03 * fbm(P, 20, 2, 26), v * 0], -1), 70, 2, 27) - 0.4) * np.exp(-((v - 0.36) / 0.15) ** 2)
    f = sm(0.0, 0.03, 1 - v); put(sl, X[0], normal((X[1] + fine) * f, ring, dn), X[2], X[3], X[4])
    # an arm
    sl, a, b = texels('arm', S); s = np.clip(a, 0, 1) * LA; be = (b - 0.5) * 2 * np.pi; P = armP(s, be); pale = paleof(be, P); X = list(skin(P, pale))
    u = s / LA; X[1] = X[1] * np.clip(wid(s) / 0.03, 0.12, 1)
    # (its back: a dark line of blotches, paler bars across; the suckers past the ones that stand out are painted)
    X[0] = mix(X[0], DEEP, 0.45 * sm(0.75, 0.2, np.abs(be)) * sm(0.45, 0.6, fbm(P, 30, 2, 93))); X[0] = mix(X[0], OCHRE, 0.28 * sm(0.62, 0.8, value(np.stack([s * 0 + 1, s * 0, s], -1), 34, 94)) * (1 - pale))
    for k, (sk, wk) in enumerate(sucks(200)):
        if k < CUPS: continue
        for sd in (0, 1):
            c = sk + sd * wk * 0.42; lat = (0.43 if sd else -0.43)
            m = np.abs(s - c) < wk; 
            if not m.any(): break
            cols = np.where(m[0])[0]; q = (slice(None), slice(cols[0], cols[-1] + 1)); d = np.hypot((s[q] - c), wid(s[q]) * (np.sin(be[q]) - lat) + (np.cos(be[q]) > 0) * 9) / (0.36 * wk)
            X[0][q] = mix(X[0][q], CREAM, 0.8 * sm(1.15, 0.9, d)); X[0][q] = mix(X[0][q], ROSE * 0.6, 0.85 * sm(0.62, 0.35, d)); X[1][q] = X[1][q] + 0.10 * wk * (sm(1.2, 0.85, d) - 1.3 * sm(0.75, 0.35, d))
    X[0] = mix(X[0], ROSE, 0.35 * sm(0.55, 1.0, u)); put(sl, X[0], normal(X[1], LA / (sl[1].stop - sl[1].start), np.maximum(2 * np.pi * wid(s) / (sl[0].stop - sl[0].start), 2e-5)), X[2], X[3], X[4])
    # the web: rows out from the crown, across from one arm to the next; its top, the skin of both arms run into each other
    sl, a, b = texels('web', S); bot = b > 0.5; k = np.where(bot, (b - 0.51) / 0.49, b / 0.49).clip(0, 1); t = np.clip(a, 0, 1); P, sx = webat(k, t)
    aa = np.arctan2(P[..., 0], P[..., 2]); R = np.hypot(P[..., 0], P[..., 2]); F = [np.stack([R * np.sin(aa - c), P[..., 1] - CY, R * np.cos(aa - c) - R0 + 3.0], -1) for c in (np.pi / 8, 3 * np.pi / 8)]
    pl = np.where(bot, 0.85, 0.0); A, B = skin(F[0], pl), skin(F[1], pl); q = sm(0.25, 0.75, t); X = [mix(x, y, q) if x.ndim == 3 else lerp(x, y, q) for x, y in zip(A, B)]
    edge = sm(0.8, 1.0, k); X[0] = mix(X[0], np.where(bot[..., None], ROSE, BRICK), 0.35 * sm(0.2, 0.9, k)); X[0] = mix(X[0], OCHRE, 0.5 * edge); vein = ridged(np.stack([t * 0.05 * (1 + k), k * 0.01, k * 0], -1) + 7, 120, 2, 95)
    X[1] = X[1] * 0.7 + 0.0016 * vein; X[2] = X[2] - 0.06; put(sl, X[0], normal(X[1], np.maximum(0.785 * R / (sl[1].stop - sl[1].start), 1e-4), (WEB - S0) * 2 / (sl[0].stop - sl[0].start)), X[2], X[3], X[4])
    # a sucker, from above
    sl, a, b = texels('cup', S); x, y = a * 2 - 1, b * 2 - 1; r = np.hypot(x, y); an = np.arctan2(y, x); n = fbm(np.stack([x, y, x * 0], -1), 5, 3, 96); c = mix(np.broadcast_to(CREAM * 0.86, r.shape + (3,)), ROSE, 0.6 * n + 0.35 * sm(0.9, 0.62, r))
    c = mix(c, C(120, 58, 52), 0.8 * sm(0.62, 0.3, r)); c = mix(c, C(58, 22, 22), 0.85 * sm(0.3, 0.12, r)); c = mix(c, C(140, 72, 58), 0.75 * sm(0.80, 1.0, r)); rl = 0.05 * sm(0.62, 0.8, r) * sm(1.05, 0.88, r) + 0.018 * np.cos(an * 18) * sm(0.3, 0.6, r) * sm(0.98, 0.8, r)
    put(sl, c, normal(rl, *(2 / (sl[1].stop - sl[1].start),) * 2), 0.42 + 0.1 * n, 0 * r, 0 * r)
    # an eye, from the front: a gold iris drawn in threads, the level bar of the pupil, its rim dark
    sl, a, b = texels('eye', S); x, y = a * 2 - 1, b * 2 - 1; r = np.hypot(x, y); an = np.arctan2(y, x); Q = np.stack([np.cos(an) * 3, np.sin(an) * 3, r * 0.6], -1); th_ = fbm(Q, 9, 4, 97); fl = fbm(np.stack([x, y, x * 0], -1), 14, 3, 98)
    c = mix(np.broadcast_to(C(188, 132, 52), r.shape + (3,)), C(236, 206, 128), sm(0.35, 0.7, th_)); c = mix(c, C(112, 62, 26), 0.8 * sm(0.5, 0.66, fl)); c = mix(c, C(70, 34, 18), sm(0.56, 0.74, r))
    pu = np.maximum(np.abs(x) / 0.47, 0) ** 4 + np.maximum(np.abs(y + 0.055 * np.cos(x * 5)) / 0.155, 0) ** 2.6; c = mix(c, C(246, 222, 160), 0.6 * sm(2.2, 1.2, pu) * sm(0.6, 0.4, r)); c = mix(c, C(6, 5, 6), sm(1.18, 0.92, pu)); c = mix(c, C(52, 24, 18), sm(0.74, 0.86, r))
    put(sl, c, normal(0 * r, 1, 1), 0 * r + 0.07, 0 * r, 0 * r)
    # barnacle lime, and the horn of the crest
    sl, a, b = texels('barn', S); Q = np.stack([np.cos(a * 6.2832) * 0.5, np.sin(a * 6.2832) * 0.5, b * 0.5], -1); n = fbm(Q, 9, 4, 99); rib = 0.5 + 0.5 * np.cos(a * 6.2832 * 11 + 3 * n); c = mix(np.broadcast_to(C(196, 188, 170), a.shape + (3,)), C(120, 112, 96), 0.7 * n + 0.35 * (1 - rib)); c = mix(c, C(30, 26, 26), sm(0.80, 0.9, b)); c = mix(c, C(96, 104, 82), 0.5 * sm(0.3, 0.0, b))
    put(sl, c, normal(0.012 * rib + 0.02 * n, 1.5 / (sl[1].stop - sl[1].start), 1 / (sl[0].stop - sl[0].start)), 0.85 + 0 * a, 0 * a, 0 * a)
    sl, a, b = texels('horn', S); n = fbm(np.stack([np.cos(a * 6.2832) * 0.4, np.sin(a * 6.2832) * 0.4, b * 3], -1), 7, 4, 100); c = mix(np.broadcast_to(C(120, 74, 54), a.shape + (3,)), C(222, 196, 150), sm(0.15, 0.9, b + 0.4 * (n - 0.5))); c = mix(c, C(60, 34, 28), 0.5 * sm(0.55, 0.7, n)); ringz = 0.5 + 0.5 * np.sin(b * 60 + 4 * n)
    put(sl, c, normal(0.006 * ringz * (1 - b) + 0.006 * n, 0.5 / (sl[1].stop - sl[1].start), 1 / (sl[0].stop - sl[0].start)), 0.38 + 0.2 * n, 0 * a, sm(0.35, 1.0, b))
    return col, nrm, mr


# ---------------------------------------------------------------- the mesh
CUPS = 21
def sucks(n):
    """(where along the arm, the arm's half width there) of the suckers of the left row"""
    s, o = 0.02, []
    for _ in range(n):
        w = float(wid(s)); 
        if s > LA * 0.93: break
        o.append((s, w)); s += 0.80 * w
    return o


def webat(k, t):
    """the web between arm 0 and arm 1 (their middle lines at 22.5 and 67.5 degrees): row k 0..1 outward, t 0..1 across. -> point, how far along the arm it goes by"""
    k, t = np.asarray(k, float), np.asarray(t, float); s = S0 + (WEB - S0) * k; s = S0 + (s - S0) * (1 - DIP * (4 * t * (1 - t)) ** 0.75)
    w = wid(s); out = 0
    for i, sg, q in ((0, 1, 1 - t), (1, -1, t)):
        a = (i + 0.5) * np.pi / 4; d = np.array([np.sin(a), 0, np.cos(a)]); p = np.array([np.cos(a), 0, -np.sin(a)]); la = sg * w * np.sin(AT[-1])
        out = out + q[..., None] * ((R0 + s)[..., None] * d + la[..., None] * p)
    out = out + np.array([0, 1, 0]) * (CY + w * 0.94 * np.cos(AT[-1]) + 0.006 * np.sin(np.pi * t) * (1 - k))[..., None]; return out, s


class Mesh:
    def __init__(s): s.p, s.uv, s.w, s.k, s.t, s.n = [], [], [], [], [], 0
    def add(s, P, UV, W, K):
        """points, their uv, weights [(bone, share) x4], kinds (ao, thin, eye); -> the first one's number"""
        P = np.asarray(P, float).reshape(-1, 3); m = len(P); s.p.append(P); s.uv.append(np.asarray(UV, float).reshape(-1, 2)); s.w += W; s.k.append(np.broadcast_to(np.asarray(K, float), (m, 3)) if np.ndim(K) == 1 else np.asarray(K, float).reshape(-1, 3)); s.n += m; return s.n - m
    def tri(s, *T): s.t += [t for t in T if len(set(t)) == 3]
    def quad(s, a, b, c, d): s.tri((a, b, c), (a, c, d))


HEAD, SAC = 0, 1                                  # bones: 0 the head, 1..3 along the sac, then 24 an arm
AB = lambda i, j: 4 + i * NB + j
BU = np.linspace(0, 1, NB) ** 0.94                # where along an arm its bones sit (0..1): a little nearer to one another at the end


def armw(i, s, k=1.0):
    """an arm's smooth weights (three bones, a quadratic spline) at s units, together `k`"""
    u = np.clip(s / LA, 0, 1); x = np.interp(u, BU, np.arange(NB)); j = int(np.clip(np.round(x), 1, NB - 2)); f = x - j; w = [0.5 * (0.5 - f) ** 2, 0.75 - f * f, 0.5 * (0.5 + f) ** 2]
    if j == 1 and x < 0.5: w = [1 - x, x, 0]; j = 1
    if j == NB - 2 and x > NB - 1.5: w = [0, NB - 1 - x, x - (NB - 2)]
    return [(AB(i, j + q - 1), k * w[q]) for q in range(3)]


def bodyw(v):
    """the head, then three bones along the sac"""
    if v < 0.40: return [(HEAD, 1.0)]
    x = np.interp(v, [0.40, 0.56, 0.74, 0.92], [0, 1, 2, 3]); j = min(2, int(x)); f = x - j; f = f * f * (3 - 2 * f); return [(j, 1 - f), (j + 1, f)]


def join(a, b, t):
    d = {}
    for l, q in ((a, 1 - t), (b, t)):
        for i, w in l: d[i] = d.get(i, 0) + w * q
    l = sorted(d.items(), key=lambda x: -x[1])[:4]; z = sum(w for _, w in l); return [(i, w / z) for i, w in l]


def arm_pt(i, s, be):
    a = (i + 0.5) * np.pi / 4; w = wid(s); return np.array([np.sin(a), 0, np.cos(a)]) * (R0 + s) + np.array([np.cos(a), 0, -np.sin(a)]) * w * np.sin(be) + np.array([0, CY + w * 0.94 * np.cos(be), 0])


def headshare(s): return 0.55 * (1 - sm(S0 - 0.01, 0.15, s))


def build():
    M = Mesh(); E = eyeat()
    # stations along an arm: the web's rows, then on to the end
    KR = np.linspace(0, 1, 8) ** 0.9; sw = S0 + (WEB - S0) * KR; rest = WEB + (LA - WEB) * (np.linspace(0, 1, 28)[1:] ** 0.93); st = np.concatenate([sw, rest]); nw = len(sw)
    vb = lambda be: np.where(np.abs(be) <= np.pi, be, be - 2 * np.pi) / (2 * np.pi) + 0.5
    ring = []; seam = []                          # ring[i][k][j]: numbers of the arms' points
    for i in range(NA):
        R = []
        for k, s in enumerate(st):
            hs = headshare(s); W = join(armw(i, s), [(HEAD, 1.0)], hs); P = [arm_pt(i, s, b) for b in RING]; be = np.where(RING > np.pi, RING - 2 * np.pi, RING); ao = [1.0 if j <= TOP else 0.82 for j in range(16)]
            q = M.add(P, uv('arm', np.full(16, s / LA), be / (2 * np.pi) + 0.5), [W] * 16, np.stack([ao, np.full(16, 0.12), np.zeros(16)], -1)); r = list(range(q, q + 16))
            r.append(M.add([P[12]], uv('arm', [s / LA], [0.0]), [W], [0.82, 0.12, 0]))          # (the chart's edge runs along the middle of the underside: that point twice)
            R.append(r)
        ring.append(R)
        for k in range(len(st) - 1):
            for j in range(16):
                if k < nw - 1 and j in (8, 15): continue                                               # (inside the web)
                x, y = 16 if j == 12 else j, (j + 1) % 16; A, B = R[k], R[k + 1]; M.quad(A[x], B[x], B[y], A[y])
        # the tip
        a = (i + 0.5) * np.pi / 4; q = M.add([arm_pt(i, LA, 0) + 0.004 * np.array([np.sin(a), 0, np.cos(a)])], uv('arm', [1.0], [0.5]), [armw(i, LA)], [1, 0.3, 0]); L = R[-1]
        for j in range(16): M.tri((L[j], q, L[(j + 1) % 16]))
    # the web, top and underside
    web = []
    for i in range(NA):
        a = i * np.pi / 4; ca, sa = np.cos(a), np.sin(a); T = [[], []]
        for side in (0, 1):
            for k in range(nw):
                row = [None] * (WM + 1); ts = np.linspace(0, 1, WM + 1)
                for j, t in enumerate(ts):
                    p, s = webat(np.array([KR[k]]), np.array([t])); p = p[0]; s = float(s[0]); p = np.array([ca * p[0] + sa * p[2], p[1], -sa * p[0] + ca * p[2]])
                    if side: p = p - [0, (0.0045 if k < nw - 1 else 0.0014) + 0.010 * (1 - KR[k]) , 0]
                    if side and j in (0, WM): p = arm_pt(i if j == 0 else (i + 1) % 8, sw[k], RING[9] if j == 0 else RING[15])
                    W = join(join(armw(i, s), armw((i + 1) % 8, s), t * t * (3 - 2 * t)), [(HEAD, 1.0)], headshare(s) * (1 + 0.3 * 4 * t * (1 - t)))
                    thin = 0.35 + 0.65 * 4 * t * (1 - t) * (0.3 + 0.7 * KR[k]) if 0 < j < WM else 0.25
                    row[j] = M.add([p], uv('web', [t], [KR[k] * 0.49 + (0.51 if side else 0)]), [W], [0.80 + 0.2 * KR[k] if not side else 0.7, thin, 0])
                T[side].append(row)
            for k in range(nw - 1):
                for j in range(WM):
                    A, B = T[side][k], T[side][k + 1]; f = (A[j], B[j], B[j + 1], A[j + 1]); M.quad(*(f if not side else f[::-1]))
        web.append(T); e, f = T[0][-1], T[1][-1]; g = ring[i][nw - 1]; h = ring[(i + 1) % 8][nw - 1]
        M.tri((g[8], g[9], e[1]), (h[15], h[0], e[WM - 1]))
    # the loop the body grows from: over each arm, then the web to the next; angles from -180 (behind) round over the front
    def loop(fn_arm, fn_web):
        o = []
        for q in range(8):
            i = (q + 4) % 8                                                                      # (arm 4 lies just past -180)
            for j in range(TOP + 1): o.append(fn_arm(i, j))
            for j in range(1, WM): o.append(fn_web(i, j))
        o.append(o[0]); return o
    L0 = np.array(loop(lambda i, j: arm_pt(i, S0, AT[j]), lambda i, j: M.p_at(web[i][0][0][j])))
    ang = np.arctan2(L0[:, 0], L0[:, 2]); ang[:-1] = np.unwrap(ang[:-1]); ang -= 2 * np.pi * np.round((ang[0] + np.pi) / (2 * np.pi)); ang[-1] = ang[0] + 2 * np.pi; col0 = ang.copy(); even = np.linspace(-np.pi, np.pi, len(ang))
    vs = np.concatenate([[0.0], np.linspace(0.035, 0.19, 6), np.linspace(0.22, 0.47, 14), np.linspace(0.505, 0.9, 14), [0.935, 0.962, 0.983, 0.995]]); rows = []
    # (columns drawn toward the eyes on the head)
    def col(v):
        th = lerp(col0, even, sm(0.0, 0.18, v)); k = 0.42 * np.exp(-((v - EYE['v']) / 0.10) ** 2)
        for sg in (-1, 1): d = th - sg * EYE['th']; th = th - k * d * np.exp(-(d / 0.42) ** 2)
        return th
    for r, v in enumerate(vs):
        th = col(v); P0, O = body0(th, np.full_like(th, v)); P = P0 + O * big(P0, th, np.full_like(th, v))[..., None]; P[-1] = P[0]
        k = sm(-0.01, 0.17, v); Lp = L0 * [1 - 0.22 * k, 1, 1 - 0.22 * k] + [0, 0.085 * k, 0]; P = lerp(Lp, P, sm(0.0, 0.185, v))
        W = []
        for c in range(len(th)):
            if v < 0.2:
                a = (np.degrees(col0[c]) % 360) / 45; i = int(a) % 8; W.append(join(armw(i, 0.02), bodyw(v), 0.62 + 0.38 * sm(0, 0.12, v)))
            else: W.append(bodyw(v))
        ao = 0.80 + 0.20 * sm(0.0, 0.25, v); under = sm(1.7, 2.8, np.abs(th)) * sm(0.35, 0.55, v); q = M.add(P, uv('body', th / (2 * np.pi) + 0.5, np.full_like(th, v)), W, np.stack([ao - 0.42 * under, 0 * th + 0.10, 0 * th], -1)); rows.append(list(range(q, q + len(th))))
    for A, B in zip(rows, rows[1:]):
        for c in range(len(A) - 1): M.quad(A[c], A[c + 1], B[c + 1], B[c])
    q = M.add([body0(np.array([0.0]), np.array([1.0]))[0][0] + [0, -0.0, 0]], uv('body', [0.5], [1.0]), [bodyw(1.0)], [0.8, 0.1, 0])
    for c in range(len(rows[-1]) - 1): M.tri((rows[-1][c], rows[-1][c + 1], q))
    # its underside, in to the mouth
    under = lambda R, dy: loop2(M, ring, web, R, dy)
    Ls = []
    for i in range(NA): Ls += [(i, 'a', j) for j in list(range(8, 16)) + [0]] + [(i, 'w', j) for j in range(1, WM)]
    base = np.array([arm_pt(i, S0, RING[j]) if t == 'a' else M.p_at(web[i][1][0][j]) for i, t, j in Ls]); prev = None
    # (order round: the arm's own right side first, so the loop runs one way)
    order = []
    for i in range(NA): order += [i * 12 + 8 - q for q in range(9)] + [i * 12 + 9 + q for q in range(WM - 1)]
    base = base[order]; meta = [Ls[o] for o in order]
    for k, dy in ((1.0, 0), (0.74, 0.0), (0.45, 0.010), (0.16, 0.026)):
        P = base * [k, 1, k]; P[:, 1] = lerp(base[:, 1], CY - 0.030, 0.8 * (1 - k)) + dy; U = []; W = []
        for i, t, j in meta:
            U.append(uv('arm', [np.clip((S0 + (1 - k) * 0.07) / LA, 0, 1)], [((RING[j] - 2 * np.pi if RING[j] > np.pi + 1e-6 else RING[j]) / (2 * np.pi) + 0.5)])[0] if t == 'a' else uv('web', [j / WM], [0.55])[0]); W.append(join(armw(i, 0.02), [(HEAD, 1.0)], 0.6 + 0.4 * (1 - k)))
        q = M.add(P, U, W, [0.25 + 0.4 * k, 0.1, 0]); cur = list(range(q, q + len(P)))
        if prev:
            for c in range(len(P)): d = (c + 1) % len(P); M.quad(prev[c], cur[c], cur[d], prev[d])
        prev = cur
    q = M.add([[0, CY + 0.02, 0]], uv('cup', [0.5], [0.5]), [[(HEAD, 1.0)]], [0.15, 0, 0])
    for c in range(len(prev)): M.tri((prev[c], q, prev[(c + 1) % len(prev)]))
    skinned = M.n
    cups(M); eyes(M); siphon(M); papillae(M)
    main = len(M.t); parts = {}
    barnacles(M); parts['barn'] = [main * 3, (len(M.t) - main) * 3]; a = len(M.t)
    crest(M); parts['crest'] = [a * 3, (len(M.t) - a) * 3]
    return M, main, parts


def _p_at(s, i):
    for a in s.p:
        if i < len(a): return a[i]
        i -= len(a)
Mesh.p_at = _p_at


def cups(M):
    for i in range(NA):
        a = (i + 0.5) * np.pi / 4; F, X = np.array([np.sin(a), 0, np.cos(a)]), np.array([np.cos(a), 0, -np.sin(a)])
        for k, (s, w) in enumerate(sucks(CUPS)):
            for sd in (-1, 1):
                c = s + (0.40 * w if sd > 0 else 0); w1 = float(wid(c)); be = np.pi - sd * 0.47; o = arm_pt(i, c, be); n = X * np.sin(be) + np.array([0, np.cos(be), 0]); t = np.cross(F, n); r = 0.385 * w1; m = 7; P, U = [], []
                for rr, h, ur in ((0.80, -0.10, 1.0), (1.0, 0.62, 0.86)):
                    for q in range(m): g = q / m * 2 * np.pi; P.append(o + r * (rr * (np.cos(g) * F + np.sin(g) * t) + h * n)); U.append((0.5 + 0.5 * ur * np.cos(g), 0.5 + 0.5 * ur * np.sin(g)))
                P.append(o + r * 0.12 * n); U.append((0.5, 0.5)); U = np.array(U); W = join(armw(i, c), [(HEAD, 1.0)], headshare(c)); z = M.add(P, uv('cup', U[:, 0], U[:, 1]), [W] * len(P), [0.72, 0.15, 0])
                for q in range(m): d = (q + 1) % m; M.quad(z + q, z + d, z + m + d, z + m + q); M.tri((z + m + q, z + m + d, z + 2 * m))


def onbody(P):
    """the (th, v) of the body chart nearest to a point"""
    if not hasattr(onbody, 'T'):
        from scipy.spatial import cKDTree
        t, v = np.meshgrid(np.linspace(-np.pi, np.pi, 361), np.linspace(0.02, 0.99, 260), indexing='ij'); p, o = body0(t, v); q = p + o * big(p, t, v)[..., None]; onbody.T = cKDTree(q.reshape(-1, 3)); onbody.a = np.stack([t.ravel(), v.ravel()], -1); onbody.P = q.reshape(-1, 3); onbody.O = o.reshape(-1, 3)
    _, i = onbody.T.query(P); return onbody.a[i], onbody.P[i], onbody.O[i]


def frame(n, up=(0, 1, 0)):
    n = n / np.linalg.norm(n); x = np.cross(up, n); x /= np.linalg.norm(x); return x, np.cross(n, x), n


def eyes(M):
    E = eyeat(); r = EYE['r']
    for sg, p in zip((1, -1), E['p']):
        n = np.array([sg * 0.80, 0.16, 0.55]); X, Y, N = frame(n); (tv,), (s,), (o,) = onbody(p[None]); at = s - N * r * 0.30 + N * 0.001
        # the ball: its front half and a little more, the picture laid on from the front
        P, U, ra, m = [at + N * r], [(0.5, 0.5)], np.radians([14, 28, 42, 58, 76, 98]), 20
        for g in ra:
            for q in range(m): b = q / m * 2 * np.pi; P.append(at + r * (np.sin(g) * (np.cos(b) * X + np.sin(b) * Y) + np.cos(g) * N)); k = min(1.0, g / 1.32); U.append((0.5 + 0.5 * k * np.cos(b), 0.5 - 0.5 * k * np.sin(b)))
        U = np.array(U); z = M.add(P, uv('eye', U[:, 0], U[:, 1]), [[(HEAD, 1.0)]] * len(P), [1, 0, 1])
        for q in range(m): M.tri((z, z + 1 + q, z + 1 + (q + 1) % m))
        for k in range(len(ra) - 1):
            for q in range(m): d = (q + 1) % m; a = z + 1 + k * m; M.quad(a + q, a + m + q, a + m + d, a + d)
        # the lids: a thick fold round it, the upper one heavy and slanting down toward the front
        # (their picture: the skin of the chart that lies under the eye)
        m = 22; rows = []; fr = -1 if sg > 0 else 1; fx = np.sign(np.dot(X, [0, 0, 1])) or 1
        for ph, (kr, hh) in enumerate(((2.15, None), (1.62, 0.42), (1.22, 0.86), (0.97, 0.90), (0.90, 0.40))):
            P, U = [], []
            for q in range(m):
                b = q / m * 2 * np.pi; cx, cy = np.cos(b), np.sin(b); lid = (0.60 if cy > 0 else 0.70); y = cy * lid if ph >= 2 else cy * lerp(1, lid, 0.35 if ph == 1 else 0); fo = cx * fx; y = y - (0.20 * fo * (0.4 + 0.6 * max(cy, 0)) if ph >= 2 else 0.1 * fo * max(cy, 0) * (ph == 1)) + (0.05 if cy > 0 else 0)
                k = 1 + (0.10 * np.sin(b * 5 + 1) + 0.06 * np.sin(b * 9)) * (ph in (1, 2)); w = at + r * kr * k * (cx * X + y * Y)
                if hh is None: (a_,), (s_,), (o_,) = onbody((w + N * r * 0.3)[None]); w = s_ - o_ * 0.0015
                else: w = w + N * r * hh * (1.10 if cy > 0.2 else 0.92)
                (a_,), _, _ = onbody((at + r * (2.15, 1.5, 0.95, 0.55, 0.3)[ph] * (cx * X + cy * Y))[None]); P.append(w); U.append((a_[0] / (2 * np.pi) + 0.5, a_[1]))
            U = np.array(U); z = M.add(P, uv('body', U[:, 0], U[:, 1]), [[(HEAD, 1.0)]] * m, [(1, 0.9, 0.85, 0.6, 0.3)[ph], 0.25, 0]); rows.append(z)
        for a, c in zip(rows, rows[1:]):
            for q in range(m): d = (q + 1) % m; M.quad(a + q, a + d, c + d, c + q)


def tube(M, C, R, uvf, W, ao, m=10, inner=False):
    C = np.array(C, float); T = np.gradient(C, axis=0); rows = []
    for j, (c, t, r) in enumerate(zip(C, T, R)):
        X, Y, _ = frame(t); P = [c + r * (np.cos(b) * X + np.sin(b) * Y) for b in np.arange(m + 1) / m * 2 * np.pi]; rows.append(M.add(P, [uvf(j / (len(C) - 1), q / m) for q in range(m + 1)], [W] * (m + 1), [ao[j], 0.4, 0]))
    for a, c in zip(rows, rows[1:]):
        for q in range(m): M.quad(a + q, a + q + 1, c + q + 1, c + q)


def siphon(M):
    # (the funnel, out of the gap under the sac's edge, bent back; its mouth turns in on itself)
    tube(M, [[0.050, 0.020, -0.040], [0.074, 0.012, -0.052], [0.093, 0.006, -0.058], [0.108, 0.006, -0.058], [0.119, 0.011, -0.055], [0.122, 0.013, -0.054], [0.112, 0.008, -0.056], [0.092, 0.005, -0.057]], [0.034, 0.024, 0.0165, 0.0135, 0.0150, 0.0135, 0.0095, 0.008],
         lambda a, b: uv('body', 0.80 + 0.14 * b, 0.50 + 0.16 * a), [(HEAD, 1.0)], [0.4, 0.7, 0.9, 1, 1, 0.6, 0.12, 0.03])


PAP = 30
def papillae(M):
    """soft horns of skin: two above each eye, more over the head and the sac"""
    rs = np.random.default_rng(11); E = eyeat(); at = []
    for sg, p in zip((1, -1), E['p']):
        at += [(p + [-sg * 0.018, 0.045, -0.006], 0.022, 0.0095), (p + [-sg * 0.004, 0.036, -0.030], 0.014, 0.0085), (p + [-sg * 0.030, 0.040, 0.016], 0.010, 0.0075)]
    while len(at) < PAP:
        th, v = rs.uniform(-1.9, 1.9), rs.uniform(0.44, 0.90); p, o = body0(np.array([th]), np.array([v])); 
        if min(np.linalg.norm(p[0] - q[0]) for q in at) > 0.042: at.append((p[0] + o[0] * 0.02, rs.uniform(0.005, 0.012), rs.uniform(0.006, 0.0095)))
    m = 8
    for p, h, r in at:
        (tv,), (s,), (o,) = onbody(np.asarray(p)[None]); X, Y, N = frame(o / np.linalg.norm(o), (0.3, 0.2, 1)); ln = -0.35 * h * Y + 0.25 * h * np.array([0, 1, 0]); rows = []; W = bodyw(tv[1])
        for k, (rr, u) in enumerate(((1.9, -0.12), (1.05, 0.38), (0.66, 0.80))):
            P = [s + N * h * u + ln * max(u, 0) ** 2 + r * rr * (np.cos(b) * X + (0.8 if k else 1) * np.sin(b) * Y) for b in np.arange(m) / m * 2 * np.pi]; U = [uv('body', tv[0] / (2 * np.pi) + 0.5 + 0.017 * rr * np.cos(b), np.clip(tv[1] + 0.020 * rr * np.sin(b), 0, 1)) for b in np.arange(m) / m * 2 * np.pi]; rows.append(M.add(P, U, [W] * m, [1, 0.2, 0]))
        t = M.add([s + N * h + ln], [uv('body', tv[0] / (2 * np.pi) + 0.5, tv[1])], [W], [1, 0.5, 0])
        for a, c in zip(rows, rows[1:]):
            for q in range(m): d = (q + 1) % m; M.quad(a + q, a + d, c + d, c + q)
        for q in range(m): M.tri((rows[-1] + q, rows[-1] + (q + 1) % m, t))


def barnacles(M):
    rs = np.random.default_rng(5); at = []
    for th0, v0, n in ((0.55, 0.60, 9), (1.35, 0.72, 8), (-0.7, 0.68, 8), (0.1, 0.80, 7), (-1.5, 0.58, 4)):
        for _ in range(n):
            for _ in range(30):
                th, v = th0 + rs.normal(0, 0.16), v0 + rs.normal(0, 0.035); p, o = body0(np.array([th]), np.array([v])); r = rs.uniform(0.0055, 0.0125)
                if not at or min(np.linalg.norm(p[0] - q[0]) - q[1] - r for q in at) > -0.002: at.append((p[0], r)); break
    m = 9
    for p, r in at:
        (tv,), (s,), (o,) = onbody(p[None]); X, Y, N = frame(o / np.linalg.norm(o) + rs.normal(0, 0.12, 3), (0.3, 0.2, 1)); h = r * rs.uniform(0.9, 1.35); W = bodyw(tv[1]); rows = []; jj = rs.uniform(0.9, 1.1, m); a0 = rs.uniform(0, 0.4)
        for k, (rr, u, b_) in enumerate(((1.0, -0.15, 0.0), (0.80, 0.55, 0.4), (0.50, 1.0, 0.78), (0.36, 0.72, 0.95))):
            P = [s + N * h * u * (1 + 0.12 * np.sin(3 * q + a0)) + r * rr * (jj[q % m] if k < 3 else 1) * (1.12 if q % 2 else 0.9) ** (k < 3) * (np.cos(q / m * 6.2832 + a0) * X + np.sin(q / m * 6.2832 + a0) * Y) for q in range(m + 1)]; P[-1] = P[0]; rows.append(M.add(P, [uv('barn', a0 / 1 + (q / m) * 0.55, b_) for q in range(m + 1)], [W] * (m + 1), [(0.6, 1, 1, 0.5)[k], 0, 0]))
        t = M.add([s + N * h * 0.5], [uv('barn', 0.5, 1.0)], [W], [0.2, 0, 0])
        for a, c in zip(rows, rows[1:]):
            for q in range(m): M.quad(a + q, a + q + 1, c + q + 1, c + q)
        for q in range(m): M.tri((rows[-1] + q, rows[-1] + q + 1, t))


def crest(M):
    """the herald's: seven long curved spines in a fan over the brow and back along the sac, a smaller row either side"""
    m = 7; L = [(0.0, 0.40, 0.090, 0.011), (0.0, 0.50, 0.120, 0.0125), (0.0, 0.60, 0.105, 0.012), (0.0, 0.70, 0.078, 0.010), (0.0, 0.79, 0.05, 0.0065)]
    for th, v, h, r in ((0.42, 0.44, 0.088, 0.008), (0.55, 0.55, 0.080, 0.008), (0.62, 0.66, 0.060, 0.007), (0.85, 0.47, 0.055, 0.0065), (1.0, 0.58, 0.045, 0.006)): L += [(th, v, h, r), (-th, v, h, r)]
    for th, v, h, r in L:
        (p,), (o,) = body0(np.array([th]), np.array([v])); (tv,), (s,), (o,) = onbody((p + o * 0.01)[None]); N = o / np.linalg.norm(o); W = bodyw(tv[1]); C_ = [s + N * h * u + np.array([0, 0.10, -0.62]) * h * u * u * 0.8 for u in (-0.08, 0.12, 0.36, 0.62, 0.85, 1.0)]; R = [r * k for k in (1.5, 1.0, 0.8, 0.55, 0.3, 0.05)]
        tube(M, C_, R, lambda a, b: uv('horn', b, a), W, [0.7, 1, 1, 1, 1, 1], m)


def pack(M, main, parts, col, nrm, mr, S, work):
    P = np.concatenate(M.p); U = np.concatenate(M.uv); K = np.concatenate(M.k); I = np.array(M.t, np.int64)
    # normals: by the place, so that the charts' edges do not show; an open lid or cup keeps its own
    key = np.round(P * 20000).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); n = np.zeros((inv.max() + 1, 3))
    for j in range(3): np.add.at(n, inv[I[:, j]], fn)
    N = n[inv]; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    J = np.zeros((len(P), 4), np.uint8); Wt = np.zeros((len(P), 4), np.uint8)
    for i, l in enumerate(M.w):
        l = sorted(((b, w) for b, w in l if w > 0.002), key=lambda q: -q[1])[:4]; z = sum(w for _, w in l); v = [int(round(255 * w / z)) for _, w in l]; v[0] += 255 - sum(v)
        for j, (b, _) in enumerate(l): J[i, j] = b; Wt[i, j] = v[j]
    lo, hi = P.min(0), P.max(0); b64 = lambda a: base64.b64encode(a.tobytes()).decode(); q16 = lambda a, l, h: np.round((a - l) / (h - l) * 65535).astype('<u2')
    def pic(a, name, q, size, lin):
        im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)); im.save(os.path.join(work, name + '.png')); im = im.resize((size, size), Image.LANCZOS) if size != im.size[0] else im; f = io.BytesIO(); im.save(f, 'WEBP', quality=q, method=6); return 'data:image/webp;base64,' + base64.b64encode(f.getvalue()).decode()
    tex = dict(col=pic(col, 'col', 88, S, 0), nrm=pic(nrm * 0.5 + 0.5, 'nrm', 88, S, 1), mr=pic(mr, 'mr', 82, S // 2, 1))
    y, z, ty, tz = axis(np.array([0.40, 0.56, 0.74, 0.92]))
    d = dict(box=[round(float(x), 5) for x in (*lo, *hi)], p=b64(q16(P, lo, hi)), n=b64(np.round(N * 127).astype(np.int8)), uv=b64(np.round(np.clip(U, 0, 1) * 65535).astype('<u2')), k=b64(np.round(np.clip(K, 0, 1) * 255).astype(np.uint8)), si=b64(J), sw=b64(Wt), i=b64(I.astype('<u2').ravel()),
             main=main * 3, parts=parts, nb=NB, bu=[round(float(x), 4) for x in BU], len=LA, r0=R0, cy=CY, sac=[[round(float(a), 4), round(float(b), 4)] for a, b in zip(y, z)][:3], tex=tex)
    s = '/* the giant octopus and its kin (octopus3d.js), made by tools/afk-octopus/make.py */\nwindow.AFKArt = window.AFKArt || {};\nwindow.AFKArt.octopus = ' + json.dumps(d, separators=(',', ':')) + ';\n'
    open(OUT, 'w', newline='\n').write(s); print('points', len(P), 'triangles', main, {k: v[1] // 3 for k, v in parts.items()}, 'MB %.2f' % (len(s) / 1e6), {k: len(v) // 1000 for k, v in tex.items()})


if __name__ == '__main__':
    work = os.path.abspath(os.path.expanduser(sys.argv[1])); os.makedirs(work, exist_ok=True); S = int(sys.argv[sys.argv.index('--size') + 1]) if '--size' in sys.argv else 2048
    M, main, parts = build(); print('mesh', M.n, len(M.t)); col, nrm, mr = bake(S); pack(M, main, parts, col, nrm, mr, S, work)
