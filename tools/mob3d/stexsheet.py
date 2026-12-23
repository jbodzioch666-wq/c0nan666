"""A serpent kit's unrolled hide texture made from a user's straight turnaround views (RS-978): the TOP view for the back and the SIDE
view for the flanks and belly, in place of srig.py's single-picture bake (whose far side and belly were filled by guesses).

  python tools/mob3d/stexsheet.py <name> [--side img/x_s.png] [--top img/x_t.png] [--flipTop] [--topW 2.0] [--inset .04] [--blur 0] [--belly R,G,B --bellyW .7 --bellyP 1.5] [--endIn .012] [--keepHead 0 --keepBand .03]  (STEX_WHITE: the darkest channel above which a texel counts as background, .86)

The texture is srig.py's: 2048 x 256, u (left to right) along the straight body from the tail end (z 0) to the head (z 1, rig.stz),
v round it: row 0 and the last the belly, the middle row the back, the upper half the body's +x side (as mobkSerpSh samples it: v =
atan2(x, y) / 2pi + 0.5, row (1 - v) H). Each picture's figure (its non-white pixels) gives per column its top and bottom edge; a column
x stands for u by the figure's own length, the head at the picture's left (both straight sheets draw the head left). Round the body, a
point at angle a from the back is where an orthographic camera sees it: in the side view at height cos(a) across the column's span
(both flanks from the one side view, mirrored), in the top view at sin(a) across it; the two are blended by cos(a)^topW (top) and
sin(a)^2 (side), the top view only above the flanks. `inset` keeps samples off the dark rim. Writes out/<name>_stex.png (the old one
kept as out/<name>_stex_srig.png) and out/<name>_stex_check.png (the texture beside both pictures' strips)."""
import sys, os, json, shutil, argparse
import numpy as np
from PIL import Image
from scipy import ndimage as nd
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser(); ap.add_argument('name'); ap.add_argument('--side'); ap.add_argument('--top'); ap.add_argument('--flipTop', action='store_true')
ap.add_argument('--topW', type=float, default=2.0); ap.add_argument('--inset', type=float, default=.04); ap.add_argument('--blur', type=float, default=0)
ap.add_argument('--belly'); ap.add_argument('--bellyW', type=float, default=.7); ap.add_argument('--bellyP', type=float, default=1.5); ap.add_argument('--keepHead', type=float, default=0); ap.add_argument('--keepBand', type=float, default=.03); ap.add_argument('--endIn', type=float, default=.012); ap.add_argument('--W', type=int, default=2048); ap.add_argument('--H', type=int, default=256)
a = ap.parse_args()
M = json.load(open(os.path.join(HERE, 'mobs.json')))[a.name]
side = a.side or os.path.join(HERE, 'img', M['img'].replace('_t.png', '_s.png')); top = a.top or os.path.join(HERE, 'img', M['img'].replace('_s.png', '_t.png'))


def strip(f):
    A = np.asarray(Image.open(f).convert('RGB')).astype(np.float32) / 255
    if a.blur: A = nd.gaussian_filter(A, (a.blur, a.blur, 0))
    fg = (A.min(2) < .93); fg = nd.binary_opening(fg, iterations=1)
    lab, n = nd.label(fg); sz = nd.sum(fg, lab, range(1, n + 1)); fg = lab == 1 + int(np.argmax(sz))
    cols = np.nonzero(fg.any(0))[0]; x0, x1 = cols.min(), cols.max()
    t = np.full(A.shape[1], -1); b = np.full(A.shape[1], -1)
    for x in range(x0, x1 + 1):
        ys = np.nonzero(fg[:, x])[0]
        if len(ys): t[x], b[x] = ys.min(), ys.max()
    return A, x0, x1, t, b


S, sx0, sx1, st, sb = strip(side); P, px0, px1, pt_, pb = strip(top)
W, H = a.W, a.H; out = np.zeros((H, W, 3), np.float32)
ang = (0.5 - (np.arange(H) + .5) / H) * 2 * np.pi   # (the angle from the back, + toward +x)


def sample(A, x0, x1, t, b, u, f):
    e = int(a.endIn * (x1 - x0)); x = int(round(x0 + (1 - u) * (x1 - x0))); x = min(max(x, x0 + e), x1 - e)   # (endIn: the end columns' thin edge of the figure - white fringe - not sampled; the end caps take the colour just inside)
    if t[x] < 0: return None
    m = (t[x] + b[x]) / 2; h = (b[x] - t[x]) / 2 * (1 - a.inset); y = np.clip(m + f * h, 0, A.shape[0] - 1)
    y0 = np.floor(y).astype(int); y1 = np.minimum(y0 + 1, A.shape[0] - 1); w = (y - y0)[:, None]
    return A[y0, x] * (1 - w) + A[y1, x] * w


for c in range(W):
    u = (c + .5) / W
    s = sample(S, sx0, sx1, st, sb, u, -np.cos(ang))                       # (side: the back at the top edge, the belly at the bottom)
    p = sample(P, px0, px1, pt_, pb, u, (1 if a.flipTop else -1) * np.sin(ang))   # (top: across the back)
    if s is None and p is None: continue
    ws = np.sin(ang) ** 2; wp = np.clip(np.cos(ang), 0, 1) ** a.topW
    if p is None: wp = wp * 0
    if s is None: ws = ws * 0
    tot = ws + wp + 1e-6
    out[:, c] = ((s if s is not None else 0) * ws[:, None] + (p if p is not None else 0) * wp[:, None]) / tot[:, None]
ap_white = float(os.environ.get('STEX_WHITE', .86)); bad = out.min(2) > ap_white   # (RS-978: the picture's white between spikes and horns, sampled where a column's span reaches past the body: each such texel takes its nearest good neighbour)
if bad.any() and (~bad).any():
    _, (iy, ix) = nd.distance_transform_edt(bad, return_indices=True); out = out[iy, ix]
    print('white texels filled', int(bad.sum()))
if a.belly:   # (RS-978: the belly toward a colour the straight views can't show - the leech's reared sheet has a pale olive belly - keeping the pictures' light and dark: the colour times each texel's brightness over the strip's mean)
    bc = np.array([float(v) for v in a.belly.split(',')]) / 255; w = a.bellyW * np.clip(-np.cos(ang), 0, 1) ** a.bellyP
    lum = out.mean(2, keepdims=True); lum = lum / max(1e-4, float(np.median(lum[lum > 0])))
    out = out * (1 - w[:, None, None]) + np.clip(bc[None, None, :] * lum, 0, 1) * w[:, None, None]
if a.keepHead:   # (RS-978 keepHead: the head's end from srig.py's own bake - horns and jaw stand far off the body's line, and sampling them round a cylinder smeared them - blended in over keepBand)
    sr = os.path.join(HERE, 'out', a.name + '_stex_srig.png'); sr = sr if os.path.exists(sr) else os.path.join(HERE, 'out', a.name + '_stex.png')
    S0 = np.asarray(Image.open(sr).convert('RGB').resize((W, H))).astype(np.float32) / 255; u = (np.arange(W) + .5) / W
    wk = np.clip((u - (1 - a.keepHead)) / max(1e-4, a.keepBand) + .5, 0, 1)[None, :, None]; out = out * (1 - wk) + S0 * wk
dst = os.path.join(HERE, 'out', a.name + '_stex.png'); old = os.path.join(HERE, 'out', a.name + '_stex_srig.png')
if os.path.exists(dst) and not os.path.exists(old): shutil.copy(dst, old)
Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(dst)
ck = Image.new('RGB', (W // 2, H // 2 * 3), (128, 128, 128)); ck.paste(Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).resize((W // 2, H // 2)), (0, 0))
for k, (A, x0, x1, t, b) in enumerate(((S, sx0, sx1, st, sb), (P, px0, px1, pt_, pb))):
    y0 = int(max(0, t[t >= 0].min())); y1 = int(b.max()) + 1
    ck.paste(Image.fromarray((A[y0:y1, x0:x1 + 1] * 255).astype(np.uint8)).resize((W // 2, H // 2)), (0, H // 2 * (k + 1)))
ck.save(os.path.join(HERE, 'out', a.name + '_stex_check.png')); print(dst)
