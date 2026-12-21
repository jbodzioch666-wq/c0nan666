"""Depthcrawl AFK heroes: the joints of a model.
python landmarks.py outdir name [spec.json]
Without a spec: <name>_grid.png, the photo with a 5 cm grid in model metres (x right of the picture = the model's left).
With a spec {"joints": {name: [x, z]}, ...} (x, z read off the grid; right side x < 0): each joint's depth y is the middle of the
model's thickness there; writes <name>_joints.json {joints: {name: [x, y, z]}} and <name>_jov.png (front and side, the joints marked)."""
import sys, os, json
import numpy as np
from PIL import Image, ImageDraw
outd, name = sys.argv[1], sys.argv[2]
V = np.load(os.path.join(outd, name + '_V.npy'))
fit = json.load(open(os.path.join(outd, name + '_fit.json')))
K, TX, TY = fit['k'], fit['tx'], fit['ty']
im = Image.open(fit['ref']).convert('RGB')
def px(x, z): return (x * K + TX, TY - z * K)
if len(sys.argv) < 4:
    d = ImageDraw.Draw(im)
    for zc in range(0, int(V[:, 2].max() * 100) + 6, 5):   # (to the model's own height: the Dragonborn is 1.89 m)
        z = zc / 100; y = TY - z * K; col = (255, 0, 0) if zc % 10 == 0 else (255, 160, 160)
        d.line([(0, y), (im.width, y)], fill=col, width=1)
        if zc % 10 == 0: d.text((4, y - 11), '%.2f' % z, fill=(200, 0, 0))
    for xc in range(-60, 61, 5):
        x = xc / 100; X = x * K + TX; col = (0, 0, 255) if xc % 10 == 0 else (160, 160, 255)
        d.line([(X, 0), (X, im.height)], fill=col, width=1)
        if xc % 10 == 0: d.text((X + 2, 4), '%.1f' % x, fill=(0, 0, 200))
    im.save(os.path.join(outd, name + '_grid.png')); sys.exit()
spec = json.load(open(sys.argv[3]))
J = {}
for k, (x, z) in spec['joints'].items():
    r = 0.025
    m = (np.abs(V[:, 0] - x) < r) & (np.abs(V[:, 2] - z) < r)
    if k in ('hips', 'torso', 'neck', 'head', 'chest', 'top'): m = (np.abs(V[:, 0] - x) < 0.04) & (np.abs(V[:, 2] - z) < 0.015)
    y = 0.5 * (V[m, 1].min() + V[m, 1].max()) if m.any() else 0.0
    if k in spec.get('yoff', {}): y += spec['yoff'][k]
    J[k] = [float(x), float(y), float(z)]
out = dict(spec); out['joints'] = J
json.dump(out, open(os.path.join(outd, name + '_joints.json'), 'w'), indent=1)
# front: on the photo; side: the points seen from the model's left (x > 0 hidden behind nothing: a y-z scatter)
d = ImageDraw.Draw(im)
for k, (x, y, z) in J.items():
    X, Y = px(x, z); d.ellipse([X - 6, Y - 6, X + 6, Y + 6], outline=(255, 0, 255), width=3); d.text((X + 8, Y - 6), k, fill=(255, 0, 255))
S = 600; side = Image.new('RGB', (S, int(S * 1.0)), (60, 60, 64)); ds = ImageDraw.Draw(side)
ks = (S - 40) / 1.8
for p in V[::3]:
    X = S / 2 + p[1] * ks; Y = S - 20 - p[2] * ks; ds.point((X, Y), fill=(150, 150, 150) if p[0] > 0 else (110, 110, 120))
for k, (x, y, z) in J.items():
    X = S / 2 + y * ks; Y = S - 20 - z * ks; c = (255, 0, 255) if x >= -0.001 else (0, 255, 255)
    ds.ellipse([X - 4, Y - 4, X + 4, Y + 4], outline=c, width=2)
w = im.width * S // im.height
both = Image.new('RGB', (w + S, S)); both.paste(im.resize((w, S)), (0, 0)); both.paste(side, (w, 0))
both.save(os.path.join(outd, name + '_jov.png'))
print(json.dumps(J))
