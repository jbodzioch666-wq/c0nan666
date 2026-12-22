"""Depthcrawl AFK heroes: clean a body's baked head colour (after stage 3, before pack.py).
python texfix.py outdir name [--eye Y] [--photo] [--nrad M] [--dry]
Works in the texture on the surface's own 3D points (the low mesh of <name>_rig.json rasterised in its uvs). Keeps the first
colour as <name>_col_orig.png and writes the cleaned <name>_col.png:
  1. skin tone: the head's front texels that came out grey or blue (the model's own colours where the photo did not reach: under
     the eyes, beside the nose) take the skin's hue nearby, at their own brightness (eye whites and dark pupils left alone);
     pale patches on the cheeks are brought down to the skin's brightness round them;
  2. stripes: the photo smeared over the head's sides (ears, cheeks to the ears) is replaced, by how much the surface turns away
     from the front, with a 3D blur of the colours (the streaks run front to back: the blur is long in depth, short up and down),
     with a fine noise so it is not plastic;
  3. the nape and the collar behind: dark blotches (well under their neighbourhood's brightness) are filled from it;
  4. the back of the head: fine hair strands (a 3D noise drawn out along the fall of the hair) over the blurry colours;
  5. the face's normal map softened (the photo carries its own shading); 6. the face's vertex normals smoothed (<name>_rig.json,
     the first kept as <name>_rig_orig.json). Re-runnable: it always starts from the _orig files.
"""
import sys, os, json, argparse
import numpy as np
from PIL import Image
from scipy import ndimage
ap = argparse.ArgumentParser(); ap.add_argument('outd'); ap.add_argument('name')
ap.add_argument('--eye', type=float, default=None, help='the eyes\' height (m); default head + 0.4 (top - head)')
ap.add_argument('--dry', action='store_true')
ap.add_argument('--nrad', type=float, default=0.010, help='the face normals\' smoothing radius (m; the gaussian is 0.6 of it)')
ap.add_argument('--normals', action='store_true', help='the colour was painted by photobake.py: leave it, only soften the normals (5 and 6)')
ap.add_argument('--photo', action='store_true', help='the face came out a clean photo: skip the skin-tone fixes (1, 1b) and flatten its normal map fully')
ap.add_argument('--pale', action='store_true', help='also fill pale blotches on the nape and the hairline behind (the backdrop baked in under the hair: 3b)')
ap.add_argument('--palelo', type=float, default=-0.12, help='with --pale: the lowest height looked at, from the neck joint (m)')
a = ap.parse_args()
rp = os.path.join(a.outd, a.name + '_rig_orig.json')
R = json.load(open(rp if os.path.exists(rp) else os.path.join(a.outd, a.name + '_rig.json')))
src = os.path.join(a.outd, a.name + '_col_orig.png')
if not os.path.exists(src): Image.open(os.path.join(a.outd, a.name + '_col.png')).save(src)
img = np.asarray(Image.open(src).convert('RGB')).astype(np.float64) / 255.0
H, W = img.shape[:2]
P = np.array(R['pos']); N = np.array(R['nrm']); UV = np.array(R['uv']); I = np.array(R['idx']).reshape(-1, 3)
J = R['joints']; neckY, headY, topY = J['neck'][1], J['head'][1], J['top'][1]
eyeY = a.eye if a.eye is not None else headY + 0.42 * (topY - headY)
# ---- rasterise the head and neck triangles into texel -> (3D point, normal)
pos = np.full((H, W, 3), np.nan); nrm = np.zeros((H, W, 3))
tri = I[(P[I][:, :, 1].max(1) > neckY - 0.12)]
print('triangles near the head', len(tri))
for t in tri:
    uv = UV[t] * [W, H]; uv[:, 1] = H - uv[:, 1]   # image rows from the top
    x0, y0 = np.floor(uv.min(0)).astype(int); x1, y1 = np.ceil(uv.max(0)).astype(int)
    x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, W - 1), min(y1, H - 1)
    if x1 < x0 or y1 < y0: continue
    xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
    (ax, ay), (bx, by), (cx, cy) = uv
    d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(d) < 1e-9: continue
    l0 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d; l1 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d; l2 = 1 - l0 - l1
    e = -0.6 / max(abs(d), 1.0) ** 0.5   # (a little past the edge: the bake's margin)
    m = (l0 >= e) & (l1 >= e) & (l2 >= e)
    if not m.any(): continue
    L = np.stack([l0[m], l1[m], l2[m]], 1)
    yy, xx = (ys[m] - 0.5).astype(int), (xs[m] - 0.5).astype(int)
    pos[yy, xx] = L @ P[t]; nn = L @ N[t]; nrm[yy, xx] = nn / np.maximum(np.linalg.norm(nn, axis=1), 1e-9)[:, None]
have = ~np.isnan(pos[..., 0])
print('texels with a point', int(have.sum()))
Q = pos[have]; Nq = nrm[have]; Cq = img[have].copy()
lum = lambda c: c @ np.array([0.2126, 0.7152, 0.0722])
# 3D splat helpers: average a value over a voxel grid (cell metres), blur the grid (sigma in cells per axis), read it back
def gblur(vals, wts, cell, sig):
    lo = Q.min(0) - 3 * cell; ijk = np.floor((Q - lo) / cell).astype(int); sh = ijk.max(0) + 4
    S = np.zeros(tuple(sh) + (vals.shape[1],)); Wg = np.zeros(tuple(sh))
    np.add.at(S, (ijk[:, 0], ijk[:, 1], ijk[:, 2]), vals * wts[:, None]); np.add.at(Wg, (ijk[:, 0], ijk[:, 1], ijk[:, 2]), wts)
    for c in range(vals.shape[1]): S[..., c] = ndimage.gaussian_filter(S[..., c], sig)
    Wg = ndimage.gaussian_filter(Wg, sig)
    out = S[ijk[:, 0], ijk[:, 1], ijk[:, 2]] / np.maximum(Wg[ijk[:, 0], ijk[:, 1], ijk[:, 2]], 1e-9)[:, None]
    return out, Wg[ijk[:, 0], ijk[:, 1], ijk[:, 2]]
def noise3(p, cell, sig=(1.0, 1.0, 1.0), seed=7):
    # value noise: random numbers on a grid of this cell size, blurred (sigma in cells per axis: a long one draws strands out),
    # read back trilinearly; about -1..1
    lo = p.min(0) - 4 * cell; sh = np.ceil((p.max(0) - lo) / cell).astype(int) + 6
    G = ndimage.gaussian_filter(np.random.RandomState(seed).normal(size=tuple(sh)).astype(np.float32), sig)
    G /= max(G.std(), 1e-6)
    return ndimage.map_coordinates(G, ((p - lo) / cell).T, order=1) / 2.0
head = Q[:, 1] > neckY + 0.03
front = Nq[:, 2]
# 1. skin tone
mx = Cq.max(1); mn = Cq.min(1); sat = (mx - mn) / np.maximum(mx, 1e-4); Lq = lum(Cq)
skin = head & (Cq[:, 0] > Cq[:, 1]) & (Cq[:, 1] > Cq[:, 2]) & (sat > 0.18) & (Lq > 0.12) & (Lq < 0.85)
chroma = Cq / np.maximum(Lq, 1e-3)[:, None]
sk, wsk = gblur(chroma, skin.astype(float), 0.004, 3.0)
eyes = (np.abs(Q[:, 1] - eyeY) < 0.013) & (np.abs(np.abs(Q[:, 0]) - 0.033) < 0.02) & (front > 0.3)
grey = head & (Q[:, 1] > headY + 0.015) & (front > 0.1) & ~eyes & ((Cq[:, 2] >= Cq[:, 0] * 0.92) | (sat < 0.16)) & (Lq > 0.06) & (Lq < 0.7) & (wsk > 0.05)
# how grey: full where blue over red, partial for plain low saturation
g = np.clip((Cq[:, 2] - Cq[:, 0] * 0.8) / 0.08, 0, 1); g = np.maximum(g, np.clip((0.2 - sat) / 0.1, 0, 1))
g = g * grey
if a.photo: g = g * 0
C1 = Cq * (1 - g[:, None]) + np.clip(sk * Lq[:, None], 0, 1) * g[:, None]
print('grey texels fixed', int((g > 0.5).sum()))
# 1b. pale patches on the cheeks (a highlight or the backdrop baked onto the face between the eye and the mouth): texels much
#     brighter than the skin round them (a 1 cm blur) are brought down to it
cheek = head & (front > 0.3) & (Q[:, 1] < eyeY - 0.012) & (Q[:, 1] > eyeY - 0.07) & ~eyes
L1_ = lum(C1); blc, _ = gblur(C1, np.ones(len(Q)), 0.004, 2.5); Lc = lum(blc)
wC = np.clip((L1_ / np.maximum(Lc, 1e-3) - 1.08) / 0.12, 0, 1) * cheek * (0 if a.photo else 1)
C1 = C1 * (1 - wC[:, None]) + np.clip(C1 * (Lc / np.maximum(L1_, 1e-3))[:, None], 0, 1) * wC[:, None]
print('pale cheek texels toned', int((wC > 0.5).sum()))
# 2. stripes on the sides: a blur long front to back (z), short up and down
side = head & (Q[:, 1] < topY - 0.05)
wS = np.clip((0.55 - np.abs(front)) / 0.3, 0, 1) * side
# (the face itself, the front 6 cm across, stays sharp)
wS = wS * np.clip((np.abs(Q[:, 0]) - 0.045) / 0.02, 0, 1)
bl, _ = gblur(C1, np.ones(len(Q)), 0.003, (1.2, 1.2, 5.0))
nz = noise3(Q, 0.0012, (1.0, 1.0, 1.0), 3) * 0.05 + noise3(Q, 0.003, (1.0, 1.0, 1.0), 4) * 0.04
C2 = C1 * (1 - wS[:, None]) + np.clip(bl * (1 + nz)[:, None], 0, 1) * wS[:, None]
print('stripe texels blended', int((wS > 0.5).sum()))
# 3. the nape and the collar behind: dark blotches
back = (Q[:, 1] > neckY - 0.12) & (Q[:, 1] < neckY + 0.02) & (front < 0.25)
L2 = lum(C2); bl3, _ = gblur(C2, np.ones(len(Q)), 0.004, 6.0); Lb = lum(bl3)
blot = back & (L2 < 0.78 * Lb)
ok = ~blot; bl3b, _ = gblur(C2, ok.astype(float), 0.004, 6.0)
wB = np.clip((0.8 * Lb - L2) / (0.15 * Lb + 1e-4), 0, 1) * back
C3 = C2 * (1 - wB[:, None]) + bl3b * wB[:, None]
print('blotch texels filled', int((wB > 0.5).sum()))
# 3b. (--pale) pale blotches behind: the nape up to the hairline behind the ears, texels well over the brightness round them and
#     little coloured (the photo's grey backdrop, baked in where the hair meets the neck) are filled from round them
if a.pale:
    backP = (Q[:, 1] > neckY + a.palelo) & (Q[:, 1] < headY + 0.05) & (front < 0.25)
    L3p = lum(C3); mxp = C3.max(1); mnp = C3.min(1); satp = (mxp - mnp) / np.maximum(mxp, 1e-4)
    blp, _ = gblur(C3, np.ones(len(Q)), 0.004, 6.0); Lbp = lum(blp)
    cold = C3[:, 2] >= 0.92 * C3[:, 0]   # (grey or blue-white: not a cream linen collar, not skin)
    pale = backP & cold & (((L3p > 1.3 * Lbp) & (satp < 0.3)) | ((L3p > 0.45) & (satp < 0.25)))
    okp = ~pale; blp2, _ = gblur(C3, okp.astype(float), 0.004, 5.0)
    wP = np.clip(np.maximum((L3p / np.maximum(Lbp, 1e-3) - 1.15) / 0.2, (L3p - 0.4) / 0.1), 0, 1) * pale
    C3 = C3 * (1 - wP[:, None]) + blp2 * wP[:, None]
    print('pale texels filled', int((wP > 0.5).sum()))
# 4. hair strands on the back and top of the head (the hair: darker than the skin, not skin-coloured)
L3 = lum(C3); mx3 = C3.max(1); mn3 = C3.min(1); sat3 = (mx3 - mn3) / np.maximum(mx3, 1e-4)
hair = head & (Q[:, 1] > eyeY - 0.03) & ((front < 0.2) | (Nq[:, 1] > 0.6)) & (L3 < 0.35)
# strands fall down the back: the noise drawn out along y (and along z over the crown)
st = noise3(Q, 0.0008, (1.0, 7.0, 1.0), 5) * 0.65 + noise3(Q, 0.0016, (1.0, 5.0, 1.0), 6) * 0.35
wH = hair * np.clip((0.35 - L3) / 0.1, 0, 1)
C4 = np.clip(C3 * (1 + 0.28 * st * wH)[:, None], 0, 1)
print('hair texels', int((wH > 0.5).sum()))
# 4b. the uv seams on the head: both sides were baked apart (the face island's edge drew a line across the nose and an eye);
#     texels within 6 mm of a seam take a fine 3D blur that reaches across it
from scipy.spatial import cKDTree
P0 = np.array(R['pos']); kq = np.round(P0 / 0.0002).astype(np.int64); _, iv, cnt = np.unique(kq, axis=0, return_inverse=True, return_counts=True)
seamP = P0[cnt[iv.ravel()] > 1]; seamP = seamP[seamP[:, 1] > neckY]
if len(seamP):
    dS, _ = cKDTree(seamP).query(Q, k=1, distance_upper_bound=0.01)
    wE = np.clip(1 - dS / 0.006, 0, 1) * head
    blE, _ = gblur(C4, np.ones(len(Q)), 0.0015, 2.0)
    C4 = C4 * (1 - wE[:, None]) + blE * wE[:, None]
    print('seam texels blended', int((wE > 0.5).sum()))
out = img.copy(); out[have] = C4
# 5. the face's normal map softened: the photo already carries the face's light and shade, and the baked hollows of the eyes and
#    nose shaded it a second time (dark smears round the eyes, grey facets beside the nose)
nsrc = os.path.join(a.outd, a.name + '_nrm_orig.png')
if not os.path.exists(nsrc): Image.open(os.path.join(a.outd, a.name + '_nrm.png')).save(nsrc)
nimg = np.asarray(Image.open(nsrc).convert('RGB')).astype(np.float64) / 255.0
wF = head & (Q[:, 1] > headY + 0.01) & (front > 0.2)
wF = np.clip((front - 0.2) / 0.3, 0, 1) * wF * (1.0 if a.photo else 0.7)
if a.photo:   # (the face's middle flat whichever way its texels face: folded facets kept their baked bumps and glinted)
    _hz = np.median(Q[Q[:, 1] > headY, 2]) if (Q[:, 1] > headY).any() else 0.0
    wF = np.maximum(wF, ((Q[:, 1] > headY) & (Q[:, 1] < topY - 0.09) & (Q[:, 2] > _hz)) * np.clip((0.07 - np.abs(Q[:, 0])) / 0.02, 0, 1))
nq = nimg[have]; nq = nq * (1 - wF[:, None]) + np.array([0.5, 0.5, 1.0]) * wF[:, None]
nout = nimg.copy(); nout[have] = nq
if a.photo:   # (and the bake's margins round those texels: filtering pulled their bumps in as bright lines along the seams)
    fm_ = np.zeros((H, W)); fm_[have] = wF; fm_ = ndimage.grey_dilation(fm_, size=(9, 9)); fm_[have] = wF
    nout = nout * (1 - fm_[..., None]) + np.array([0.5, 0.5, 1.0]) * fm_[..., None]
# 6. the face's vertex normals smoothed (1 cm round each point; creases in the image-to-3D face across the nose and under an
#    eye caught the light as lines and grey patches), fading out by the face's edge
from scipy.spatial import cKDTree as KD
P0 = np.array(R['pos']); N0 = np.array(R['nrm'])
fv = (P0[:, 1] > headY + 0.0) & (N0[:, 2] > 0.1)
if a.photo:   # (and the folds in the face's middle whatever way they face - folded facets glinted on the cheeks)
    _hz = np.median(P0[P0[:, 1] > headY, 2]) if (P0[:, 1] > headY).any() else 0.0
    fv |= (P0[:, 1] > headY) & (P0[:, 1] < topY - 0.09) & (P0[:, 2] > _hz) & (np.abs(P0[:, 0]) < 0.07)
Nw = N0.copy()
if fv.any():
    tr = KD(P0); idxs = tr.query_ball_point(P0[fv], a.nrad)
    for j, (vi, nb) in enumerate(zip(np.where(fv)[0], idxs)):
        d = np.linalg.norm(P0[nb] - P0[vi], axis=1); w = np.exp(-(d / (0.6 * a.nrad)) ** 2)
        Nw[vi] = (N0[nb] * w[:, None]).sum(0)
    Nw[fv] /= np.maximum(np.linalg.norm(Nw[fv], axis=1), 1e-9)[:, None]
    k = np.clip((N0[fv, 2] - 0.1) / 0.3, 0, 1)
    if a.photo: k = np.maximum(k, np.clip((0.07 - np.abs(P0[fv, 0])) / 0.02, 0, 1))
    k = k[:, None]; Nw[fv] = N0[fv] * (1 - k) + Nw[fv] * k
    Nw[fv] /= np.maximum(np.linalg.norm(Nw[fv], axis=1), 1e-9)[:, None]
print('face normals smoothed', int(fv.sum()))
if not a.dry:
    Image.fromarray(np.clip(nout * 255 + 0.5, 0, 255).astype(np.uint8)).save(os.path.join(a.outd, a.name + '_nrm.png'))
    rsrc = os.path.join(a.outd, a.name + '_rig_orig.json')
    if not os.path.exists(rsrc): json.dump(R, open(rsrc, 'w'))
    R['nrm'] = Nw.round(5).tolist(); json.dump(R, open(os.path.join(a.outd, a.name + '_rig.json'), 'w'))
    if a.normals: out = img
    Image.fromarray(np.clip(out * 255 + 0.5, 0, 255).astype(np.uint8)).save(os.path.join(a.outd, a.name + '_col.png'))
    print('wrote', os.path.join(a.outd, a.name + '_col.png'))
# a mask picture of what changed (for checking)
dm = np.zeros((H, W, 3)); dm[have] = np.stack([g, wS, np.maximum(wB, wH)], 1)
Image.fromarray((dm * 255).astype(np.uint8)).resize((1024, 1024)).save(os.path.join(a.outd, a.name + '_fixmask.png'))
