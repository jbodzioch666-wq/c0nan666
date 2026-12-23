"""Depthcrawl AFK heroes: the hem band of the Hexbinder's third shape, all round in one piece (after clothmap.py, before keephead.py; hex.sh `mat` runs it for hex3). python hex3hem.py outdir name
Where the front, side and back pictures met on the band their moons lay over one another. Here the five clean moons in the middle of the front picture (r/hex3_f.png, after hex3bands.py) are laid round the hem four times by length along the cloth, every second time mirrored, between the two silver pipings."""
import sys, json, numpy as np
from PIL import Image
from scipy import ndimage
o, n = sys.argv[1:3]; j = lambda s: f'{o}/{n}{s}'
R = json.load(open(j('_rig.json'))); P = np.array(R['pos']).reshape(-1, 3); UV = np.array(R['uv']).reshape(-1, 2); I = np.array(R['idx']).reshape(-1, 3)
C = np.asarray(Image.open(j('_col.png')).convert('RGB')).astype(np.float32); S = C.shape[0]; NM = np.asarray(Image.open(j('_nrm.png')).convert('RGB')).astype(np.float32); MA = np.asarray(Image.open(j('_mask.png')).convert('RGB')).astype(np.float32)
Q = np.zeros((S, S, 3), np.float32); H = np.zeros((S, S), bool); T = P[I]; near = (T[..., 1].min(1) < .45) & (T[..., 1].max(1) > .24)
for t in np.where(near)[0]:
    a = np.stack([UV[I[t], 0] * S, (1 - UV[I[t], 1]) * S], 1); x0, y0 = np.floor(a.min(0)).astype(int); x1, y1 = np.ceil(a.max(0)).astype(int) + 1; X, Y = np.meshgrid(np.arange(max(x0, 0), min(x1, S)), np.arange(max(y0, 0), min(y1, S))); d = np.linalg.det(np.c_[a, np.ones(3)])
    if abs(d) < 1e-9: continue
    b = np.linalg.solve(np.c_[a, np.ones(3)].T, np.stack([X.ravel() + .5, Y.ravel() + .5, np.ones(X.size)])); k = (b > -.02).all(0); Q[Y.ravel()[k], X.ravel()[k]] = (b[:, k].T @ T[t]); H[Y.ravel()[k], X.ravel()[k]] = 1
zc = -.02; q = Q[H]; th = np.arctan2(q[:, 0], q[:, 2] - zc); r = np.hypot(q[:, 0], q[:, 2] - zc); NB = 180; hem = (q[:, 1] > .32) & (q[:, 1] < .40); bi = ((th / np.pi + 1) / 2 * NB).astype(int) % NB
rad = np.array([np.percentile(r[hem & (bi == i)], 90) if (hem & (bi == i)).sum() > 20 else np.nan for i in range(NB)]); g = np.isfinite(rad); rad = np.interp(np.arange(NB), np.where(g)[0], rad[g], period=NB); rad = ndimage.gaussian_filter1d(ndimage.median_filter(rad, 7, mode='wrap'), 1.5, mode='wrap')
cen = (np.arange(NB) + .5) / NB * 2 * np.pi - np.pi; px, pz = rad * np.sin(cen), rad * np.cos(cen); seg = np.hypot(np.diff(np.r_[px, px[0]]), np.diff(np.r_[pz, pz[0]])); L = np.r_[0, np.cumsum(seg)]
u = np.interp((th + np.pi) / (2 * np.pi) * NB - .5, np.arange(-1, NB + 1), np.r_[L[0] - seg[-1], L]) / L[-1]
at = lambda d: np.interp((np.radians(d) + np.pi) / (2 * np.pi) * NB - .5, np.arange(-1, NB + 1), np.r_[L[0] - seg[-1], L]) / L[-1]; gap = lambda x: np.round((x - .025) / .05) * .05 + .025; ra, rb = at(-89), at(95); ga, gb = gap(ra), gap(rb); u = np.interp(u, [0, ra, rb, 1], [ga - .05 * round(ra / .05), ga, gb, gb + .05 * round((1 - rb) / .05)]); bare = np.clip((u - (ga - .05)) / .004, 0, 1) * np.clip((ga - .002 - u) / .004, 0, 1)   # (the cloth has a fold's ridge at each side: a gap between two moons lies there, and at the seam behind; before the right one the stance shears the cloth, a moon there smears: plain ground)
w = np.clip((q[:, 2] - zc) / .06 * .5 + .5, 0, 1)
ed = lambda xs, ys, h: np.interp(h, xs, ys)
top = w * ed([-.28, -.2, -.1, 0, .1, .2, .275], [.414, .392, .374, .366, .367, .4, .428], q[:, 0]) + (1 - w) * ed([-.275, -.15, 0, .15, .28], [.43, .425, .424, .426, .43], -q[:, 0])
bot = w * ed([-.29, -.2, -.1, 0, .1, .2, .29], [.303, .283, .267, .263, .268, .283, .313], q[:, 0]) + (1 - w) * ed([-.29, -.2, -.1, 0, .1, .2, .29], [.311, .304, .287, .27, .28, .3, .305], -q[:, 0])
v = (q[:, 1] - bot) / (top - bot); on = (v > -.02) & (v < 1.02) & (r > np.interp(((th + np.pi) / (2 * np.pi) * NB) % NB, np.arange(NB) + .5, rad, period=NB) - .035)
print('band', int(on.sum()), 'texels, round', round(float(L[-1]), 3), 'm')
F = np.asarray(Image.open('r/hex3_f.png').convert('RGB')).astype(np.float32); t = ((u * 4 + .5) % 2); t = np.where(t > 1, 2 - t, t); dx = 992 + t * (1583 - 992)   # (points read in the enlarged picture, as in hex3bands.py)
yt = np.interp(dx, [913, 1010, 1150, 1300, 1450, 1580, 1687], [128, 185, 222, 232, 222, 188, 128]); yb = np.interp(dx, [889, 1000, 1150, 1300, 1450, 1600, 1702], [283, 335, 372, 382, 372, 338, 283]); dy = yb + (yt - yb) * np.clip(v, .01, .99)
smp = np.stack([ndimage.map_coordinates(F[..., c], [1411 + dy * .7823, 336 + (dx - 859) * .7823], order=1) for c in range(3)], 1); bare = (bare * np.clip((v - .1) / .04, 0, 1) * np.clip((.9 - v) / .04, 0, 1))[:, None]; smp = smp * (1 - bare) + 24 * bare; smp = smp.mean(1, keepdims=True) * np.array([1, .99, 1.02]) * .82
a = np.zeros((S, S), np.float32); full = np.zeros((S, S, 3), np.float32); a[H] = on; full[H] = smp; near_ = ndimage.distance_transform_edt(~H, return_distances=False, return_indices=True); a = a[tuple(near_)]; full = full[tuple(near_)]; reach = ndimage.distance_transform_edt(~H) < 6; a = (a * reach)[..., None]
Image.fromarray(np.clip(C * (1 - a) + full * a, 0, 255).astype(np.uint8)).save(j('_col.png')); Image.fromarray(np.clip(MA * (1 - a), 0, 255).astype(np.uint8)).save(j('_mask.png'))
Image.fromarray(np.clip(NM * (1 - a * .75) + np.array([128, 128, 255.]) * a * .75, 0, 255).astype(np.uint8)).save(j('_nrm.png'))   # (the old moons' relief goes)
