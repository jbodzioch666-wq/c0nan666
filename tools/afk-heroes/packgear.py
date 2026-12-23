"""Depthcrawl AFK heroes: a gear piece (gear.py's <name>_lo.json and maps) packed for the game as afk/art/heroes/<name>.js.
python packgear.py outdir name "description" [--col 1024] [--nrm 1024] [--mr 512]
Sets (window.AFKArt = window.AFKArt || {})['gear_<name>'] = {
  box [x0 y0 z0 x1 y1 z1] (metres, the game's frame: +Y up, +Z the hero's front; the origin per piece: a helm's centre, a cape's
  collar, a weapon's grip, a shield's centre), p (uint16 x3 in box), n (int8 x3), uv (uint16 x2, v up), i (uint16 | uint32 if i32),
  tex {col, nrm, mr} WebP data URIs (mr: G roughness, B metal) }."""
import sys, os, json, base64, io, argparse
import numpy as np
from PIL import Image
ap = argparse.ArgumentParser()
ap.add_argument('outd'); ap.add_argument('name'); ap.add_argument('desc')
ap.add_argument('--col', type=int, default=1024); ap.add_argument('--nrm', type=int, default=1024); ap.add_argument('--mr', type=int, default=512)
ap.add_argument('--rot', default='', help='turn the piece after the bake: "Y,-90" (axis, degrees; several with ;)')
ap.add_argument('--median', type=int, default=0, help='a median filter of this size over the colour map (speckled bakes)')
ap.add_argument('--fill', action='store_true', help='near-black texels (bake rays that missed: folds of cloth) filled from the colours round them')
ap.add_argument('--paint', action='store_true', help='pale paint on a coloured field is not steel: metal patches ringed by coloured texels lose their metal')
ap.add_argument('--art', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'afk', 'art', 'heroes'))
a = ap.parse_args()
R = json.load(open(os.path.join(a.outd, a.name + '_lo.json')))
P = np.array(R['pos']); N = np.array(R['nrm'])
for rr in [x for x in a.rot.split(';') if x]:
    ax, deg = rr.split(','); t = np.radians(float(deg)); c, s_ = np.cos(t), np.sin(t); i = 'XYZ'.index(ax.strip()); j, k = (i + 1) % 3, (i + 2) % 3
    for M in (P, N):
        u, v = M[:, j].copy(), M[:, k].copy(); M[:, j] = c * u - s_ * v; M[:, k] = s_ * u + c * v
lo, hi = P.min(0), P.max(0)   # (turned about the origin: the piece's origin is kept)
q = np.round((P - lo) / np.maximum(hi - lo, 1e-6) * 65535).astype(np.uint16)
N = N / np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]
n = np.round(N * 127).astype(np.int8)
uv = np.round(np.clip(np.array(R['uv']), 0, 1) * 65535).astype(np.uint16)
ix = np.array(R['idx']); i32 = ix.max() > 65535
b = lambda arr: base64.b64encode(np.ascontiguousarray(arr).tobytes()).decode()
from PIL import ImageFilter
def fillblack(im):
    from scipy import ndimage
    A = np.asarray(im, np.float32) / 255; ok = (A.max(2) > 0.03).astype(np.float32)
    for sg in (2, 4, 8, 16):
        num = np.stack([ndimage.gaussian_filter(A[:, :, c] * ok, sg) for c in range(3)], 2); den = ndimage.gaussian_filter(ok, sg)[:, :, None]
        hole = (ok < 0.5)[:, :, None] & (den > 0.05)
        A = np.where(hole, num / np.maximum(den, 1e-4), A); ok = np.maximum(ok, (den[:, :, 0] > 0.05) * (ok < 0.5))
    return Image.fromarray(np.clip(A * 255, 0, 255).astype(np.uint8))
def tex(path, size, q_, med=0, fill=False):
    im = Image.open(path).convert('RGB')
    if fill: im = fillblack(im)
    if med: im = im.filter(ImageFilter.MedianFilter(med))
    if im.width != size: im = im.resize((size, size), Image.LANCZOS)
    bio = io.BytesIO(); im.save(bio, 'WEBP', quality=q_, method=6)
    return 'data:image/webp;base64,' + base64.b64encode(bio.getvalue()).decode()
def paintfix(colp, mrp):
    # a shield's pale emblem reads as steel (low saturation) and took the tier's tint: patches of metal whose ring (4 texels out)
    # is mostly coloured paint (saturated, not the unbaked black) are paint
    from scipy import ndimage
    C = np.asarray(Image.open(colp).convert('RGB'), np.float32) / 255; M = np.asarray(Image.open(mrp).convert('RGB')).copy()
    mx_, mn_ = C.max(2), C.min(2); sat = (mx_ - mn_) / np.maximum(mx_, 1e-3); coloured = (sat > 0.35) & (mx_ > 0.08)
    lab, n_ = ndimage.label(M[:, :, 2] > 127); fixed = 0
    for k, sl in enumerate(ndimage.find_objects(lab), 1):
        y0, y1, x0, x1 = max(sl[0].start - 5, 0), sl[0].stop + 5, max(sl[1].start - 5, 0), sl[1].stop + 5
        m = lab[y0:y1, x0:x1] == k; ring = ndimage.binary_dilation(m, iterations=4) & ~m
        if ring.sum() and coloured[y0:y1, x0:x1][ring].mean() > 0.7:
            M[y0:y1, x0:x1, 2][m] = 0; M[y0:y1, x0:x1, 1][m] = 200; fixed += int(m.sum())
    out = mrp.replace('.png', '_paint.png'); Image.fromarray(M).save(out); print('paint: texels no longer metal', fixed); return out
mrpath = os.path.join(a.outd, a.name + '_mr.png')
if a.paint: mrpath = paintfix(os.path.join(a.outd, a.name + '_col.png'), mrpath)
T = {'col': tex(os.path.join(a.outd, a.name + '_col.png'), a.col, 88, a.median, a.fill), 'nrm': tex(os.path.join(a.outd, a.name + '_nrm.png'), a.nrm, 90),
     'mr': tex(mrpath, a.mr, 90)}
for k_ in ('mask', 'glow'):   # (looks/finish.py, looks/cape.py: which texels are plate, trim and cloth, for the tiers' finishes; and what burns)
    f_ = os.path.join(a.outd, a.name + '_' + k_ + '.png')
    if os.path.exists(f_):
        im_ = Image.open(f_).convert('RGB' if k_ == 'mask' else 'L').convert('RGB').resize((a.nrm, a.nrm), Image.LANCZOS); bio_ = io.BytesIO(); im_.save(bio_, 'WEBP', lossless=k_ == 'mask', quality=90, method=6); T[k_] = 'data:image/webp;base64,' + base64.b64encode(bio_.getvalue()).decode()
if 'mask' in T:   # (the mean brightness, linear, of its plate, trim and cloth: finish3d.js divides by it; mask.py's `lum`)
    m_ = np.asarray(Image.open(os.path.join(a.outd, a.name + '_mask.png')).convert('RGB'), np.float32) / 255; c_ = np.asarray(Image.open(os.path.join(a.outd, a.name + '_col.png')).convert('RGB'), np.float32) / 255
    l_ = np.where(c_ <= 0.04045, c_ / 12.92, ((c_ + 0.055) / 1.055) ** 2.4) @ np.array([0.2126, 0.7152, 0.0722]); T['lum'] = [round(float((l_ * m_[..., k]).sum() / max(m_[..., k].sum(), 1)), 4) for k in range(3)]
o = {'box': [round(float(x), 5) for x in list(lo) + list(hi)], 'p': b(q), 'n': b(n), 'uv': b(uv), 'i': b(ix.astype(np.uint32 if i32 else np.uint16)), 'tex': T}
if i32: o['i32'] = True
os.makedirs(a.art, exist_ok=True)
out = os.path.join(a.art, a.name + '.js')
with open(out, 'w', newline='\n') as f:
    f.write('/* Depthcrawl AFK hero gear: %s. FLUX picture -> TRELLIS.2 image-to-3D -> tools/afk-heroes/gear.py (game frame, decimated, '
            'unwrapped, colour / normal / metal baked); metres. */\n' % a.desc)
    f.write("(window.AFKArt = window.AFKArt || {})['gear_%s'] = %s;\n" % (a.name, json.dumps(o, separators=(',', ':'))))
print(out, len(P), 'points', len(ix) // 3, 'triangles', os.path.getsize(out), 'bytes')
