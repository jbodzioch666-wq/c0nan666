"""python hexbook.py gem | moons  (in gear_hex.sh's workdir): two things TRELLIS did not give the Hexbinder's books.
gem    hex4_grimoire, after its bake: the crystal in the bone claw came out hollow, its front torn: its rest goes, a cut stone of 32 facets takes its place, its colour from the clean violet texels.
moons  p/hex3_cover.png: the violet cover seen square-on, a black border with the moon's phases in silver thread between two silver lines (the model had only smears of them)."""
import sys, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
if sys.argv[1] == 'gem':
    f = 'g/hex4_grimoire_lo.json'; r = json.load(open(f)); P = np.array(r['pos'], float).reshape(-1, 3); N = np.array(r['nrm'], float).reshape(-1, 3); U = np.array(r['uv'], float).reshape(-1, 2); F = np.array(r['idx']).reshape(-1, 3); C = np.asarray(Image.open('g/hex4_grimoire_col.png').convert('RGB')).astype(int); h, w = C.shape[:2]
    px = np.clip(np.stack([(1 - U[:, 1]) * h, U[:, 0] * w], 1).astype(int), 0, h - 1); c = C[px[:, 0], px[:, 1]]; v = (c[:, 2] > c[:, 1] + 40) & (P[:, 2] > .033); vm = (C[..., 2] > C[..., 1] + 50).astype(np.uint8); clean = np.asarray(Image.fromarray(vm * 255).filter(ImageFilter.MinFilter(9))) > 0
    F = F[~(v[F].sum(1) > 1)]; bone = (c[:, 0] > c[:, 2] + 12) & (c.sum(1) > 200); e_ = (np.hypot((P[:, 0] - .0015) / .0205, (P[:, 1] - .0085) / .030) < 1) & (P[:, 2] > .0305) & ~bone; F = F[~(e_[F].sum(1) > 1)]; ok = np.argwhere(clean); ok = ok[np.linspace(0, len(ok) - 1, 64).astype(int)]; cx, cy, z0, z1 = .0015, .0085, .031, .0475; n = 12; t = np.arange(n) / n * 2 * np.pi
    ring = lambda k, z: np.stack([cx + .0195 * k * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** 1.0, cy + .0285 * k * np.sin(t), np.full(n, z)], 1)
    A, B, T = ring(1, z0), ring(.93, z0 + .008), ring(.48, z1); tri = []
    for i in range(n): j = (i + 1) % n; m = (B[i] + B[j]) / 2 * .5 + (T[i] + T[j]) / 2 * .5 + [0, 0, .0012]; tri += [[A[i], A[j], B[j]], [A[i], B[j], B[i]], [B[i], B[j], m], [B[j], T[j], m], [T[j], T[i], m], [T[i], B[i], m], [T[i], T[j], np.array([cx, cy, z1 + .0004])]]
    p2, n2, u2 = [], [], []
    for k, q in enumerate(tri): q = np.array(q); nn = np.cross(q[1] - q[0], q[2] - q[0]); nn /= np.linalg.norm(nn); y, x = ok[k * 7 % 64]; p2 += list(q); n2 += [nn] * 3; u2 += [[(x + .5 + a) / w, 1 - (y + .5 + b) / h] for a, b in ((-1.5, -1.5), (1.5, -1.5), (0, 1.5))]
    k0 = len(P); P = np.concatenate([P, p2]); N = np.concatenate([N, n2]); U = np.concatenate([U, u2]); F = np.concatenate([F, np.arange(len(p2)).reshape(-1, 3) + k0]); r.update(pos=np.round(P, 6).tolist(), nrm=np.round(N, 5).tolist(), uv=np.round(U, 6).tolist(), idx=F.ravel().tolist()); json.dump(r, open(f, 'w')); print('gem', len(tri), 'facets, points', len(P))
else:
    k = 8; W, H = 217 * k, 270 * k; X = lambda x: (x + 108.5) * k; Y = lambda y: (135 - y) * k; g = np.random.default_rng(3); im = Image.new('RGB', (W, H), (58, 30, 84)); d = ImageDraw.Draw(im); S, B = (176, 178, 188), (22, 19, 26)
    for a, c in ((0, S), (1.6, B), (18.4, S), (20, (58, 30, 84))): d.rectangle([X(-76 + a), Y(122 - a), X(100 - a), Y(-122 + a)], fill=c)
    def moon(x, y, ph, r=5.6):   # ph -1 .. 1: new, waxing, full (0), waning
        s = Image.new('L', (W, H), 0); e = ImageDraw.Draw(s); e.ellipse([X(x - r), Y(y + r), X(x + r), Y(y - r)], fill=255)
        if abs(ph) > .05: o = (1 - abs(ph)) * 2 * r * 1.05 * (1 if ph > 0 else -1); e.ellipse([X(x - r + o), Y(y + r), X(x + r + o), Y(y - r)], fill=0)
        im.paste(S, (0, 0), s)
    ph = [-.75, -.5, -.25, 0, .25, .5, .75]
    for i in range(9): moon(-46 + i * 14.5, 112, ph[i % 7]); moon(-46 + i * 14.5, -112, ph[i % 7])
    for i in range(13): moon(-66, 87 - i * 14.5, ph[(i + 3) % 7]); moon(90, 87 - i * 14.5, ph[(i + 3) % 7])
    a = np.asarray(im).astype(float); t = np.indices((H, W)); th = np.sin((t[0] + t[1]) * 2 * np.pi / 7) * 9 + g.normal(0, 5, (H, W)); m = np.asarray(Image.fromarray((g.normal(0, 1, (H // 60, W // 60)) * 40 + 128).clip(0, 255).astype(np.uint8)).resize((W, H), 3)).astype(float) / 128; a = np.where(a.max(2, keepdims=True) > 120, a + th[..., None], a * (.75 + .25 * m[..., None]) + g.normal(0, 3, (H, W))[..., None]); Image.fromarray(a.clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8)).save('p/hex3_cover.png'); Image.new('L', (W, H), 255).save('p/hex3_cover_m.png')
