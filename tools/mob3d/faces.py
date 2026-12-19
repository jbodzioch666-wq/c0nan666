"""RS-960: the faces sheet - each kit's face (tools/tests/shots/zmob_<kit>_face.jpg, from the zmob probe) beside the same crop of its
reference picture, large, with the skin's mean colour in each measured (skin-hued, not dark, near its median) and their difference.
    python tools/mob3d/faces.py bandit pirate ... [--out=tools/tests/shots/zmob_faces960.jpg]"""
import sys, os, numpy as np
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); SHOTS = os.path.join(HERE, '..', 'tests', 'shots')
args = [a for a in sys.argv[1:] if not a.startswith('--')]; opt = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--') and '=' in a)
OUT = opt.get('out', os.path.join(SHOTS, 'zmob_faces960.jpg')); S = 420


def skin_mean(im):
    a = np.asarray(im.convert('RGB'), np.float32) / 255; mx = a.max(2); mn = a.min(2); d = mx - mn; dd = np.maximum(d, 1e-6); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    h = np.where(mx == r, ((g - b) / dd) % 6, np.where(mx == g, (b - r) / dd + 2, (r - g) / dd + 4)) / 6; s = np.where(mx > 0, d / np.maximum(mx, 1e-6), 0)
    m = ((h < .13) | (h > .96)) & (s > .12) & (s < .68) & (mx > .33) & (mx < .985); p = a[m]
    if len(p) < 50: return None
    md = np.median(p, 0); p = p[np.linalg.norm(p - md, axis=1) < .16]; return p.mean(0)


def ref_crop(kit):
    im = Image.open(os.path.join(HERE, 'img', kit + '.png')).convert('RGB'); a = np.asarray(im, np.float32) / 255
    fig = (a.min(2) < .8) | (a.max(2) - a.min(2) > .1); rows = np.nonzero(fig.sum(1) >= 2)[0]; r0, r1 = rows[0], rows[-1]; Hf = r1 - r0
    # (RS-961: the body's middle from the trunk (40-55% down), not the top band - wings or a raised arm above the head pulled it aside; then the
    # head is the run of figure through that middle from its top down to the neck, the narrowest row below it, and the crop is framed on it)
    tr = fig[int(r0 + .4 * Hf):int(r0 + .55 * Hf)]; xs = np.nonzero(tr.any(0))[0]; cx = float(np.median(np.nonzero(tr)[1])) if tr.any() else a.shape[1] / 2
    band = fig[:, max(0, int(cx - .04 * Hf)):int(cx + .04 * Hf)]; top = int(np.nonzero(band.any(1))[0][0]) if band.any() else r0
    Hh = r1 - top; hx = cx; cy = top + .1 * Hh; half = .11 * Hh   # (the height from the crown, not from wing tips above it)
    return im.crop((int(hx - half), int(cy - half), int(hx + half), int(cy + half))).resize((S, S), Image.LANCZOS)


rows = []
for k in args:
    f = os.path.join(SHOTS, 'zmob_%s_face.jpg' % k)
    if not os.path.exists(f): print(k, 'no face shot'); continue
    r = ref_crop(k); g = Image.open(f).convert('RGB').resize((S, S), Image.LANCZOS); mr, mg = skin_mean(r), skin_mean(g)
    d = None if mr is None or mg is None else float(np.abs(mr - mg).max())
    print('%-14s ref skin %s  render skin %s  max channel diff %s' % (k, None if mr is None else (mr * 255).round().astype(int).tolist(), None if mg is None else (mg * 255).round().astype(int).tolist(), None if d is None else round(d * 255)))
    rows.append((k, r, g, d))
cols = 2; W = cols * (2 * S + 20); Hh = ((len(rows) + cols - 1) // cols) * (S + 30)
sheet = Image.new('RGB', (W, Hh), (60, 64, 60)); dr = ImageDraw.Draw(sheet)
for i, (k, r, g, d) in enumerate(rows):
    x = (i % cols) * (2 * S + 20); y = (i // cols) * (S + 30)
    sheet.paste(r, (x, y + 26)); sheet.paste(g, (x + S, y + 26)); dr.text((x + 6, y + 6), '%s   (reference | kit)   skin diff %s' % (k, '-' if d is None else round(d * 255)), fill=(255, 255, 255))
sheet.save(OUT, quality=90); print('->', OUT)
# (and zmob_faces960_q.jpg: each kit's face from three-quarter left and right, beside its front, smaller - a face texture must not slide or double)
q = []
for k, r, g, d in rows:
    f = os.path.join(SHOTS, 'zmob_%s_faceq.jpg' % k)
    if os.path.exists(f): q.append((k, g, Image.open(f).convert('RGB')))
if q:
    s3 = 300; cols = 2; W = cols * (3 * s3 + 20); Hh = ((len(q) + cols - 1) // cols) * (s3 + 30)
    sh = Image.new('RGB', (W, Hh), (60, 64, 60)); dr = ImageDraw.Draw(sh)
    for i, (k, g, fq) in enumerate(q):
        x = (i % cols) * (3 * s3 + 20); y = (i // cols) * (s3 + 30); hw = fq.width // 2
        sh.paste(fq.crop((0, 0, hw, fq.height)).resize((s3, s3), Image.LANCZOS), (x, y + 26)); sh.paste(g.resize((s3, s3), Image.LANCZOS), (x + s3, y + 26)); sh.paste(fq.crop((hw, 0, 2 * hw, fq.height)).resize((s3, s3), Image.LANCZOS), (x + 2 * s3, y + 26))
        dr.text((x + 6, y + 6), '%s   (three-quarter | front | three-quarter)' % k, fill=(255, 255, 255))
    qo = OUT[:-4] + '_q.jpg'; sh.save(qo, quality=90); print('->', qo)
