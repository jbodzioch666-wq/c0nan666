"""Depthcrawl AFK: the quiver's strap: a stitched band cut from the quiver's own picture, made to repeat along its length. python strap.py picture x0 y0 x1 y1 slope out.js [name] [description]
body3d.js bends it round the wearer (strapOn): the file holds only the leather, across the strap in u, along it in v (tile: the metres one repeat covers)."""
import sys, io, json, base64
import numpy as np
from PIL import Image
from scipy import ndimage as N
f, (x0, y0, x1, y1, sl), out = sys.argv[1], [float(q) for q in sys.argv[2:7]], sys.argv[7]; a = (np.asarray(Image.open(f).convert('RGB')).astype(float) / 255) ** 2.2
W, H = 96, 256; u, v = np.meshgrid((np.arange(W) + .5) / W, (np.arange(H) + .5) / H); X = x0 + v * (x1 - x0); Y = y0 + u * (y1 - y0) + (X - x0) * sl; c = np.stack([N.map_coordinates(a[..., k], [Y, X], order=1) for k in range(3)], -1)
L = c.mean(2); al = N.gaussian_filter1d(L.mean(1), 20, mode='nearest'); c = c * (L.mean() / al)[:, None, None]; c = np.concatenate([c, c[::-1]], 0) * 0.95
l = N.gaussian_filter(c.mean(2) ** (1 / 2.2), 0.7, mode='wrap'); hp = (l - N.gaussian_filter(l, 5)) / 0.4; gy, gx = np.gradient(hp); e = np.linspace(-1, 1, W)[None]; n = np.stack([-gx * 5 + 0.7 * np.sign(e) * np.clip((np.abs(e) - 0.8) / 0.2, 0, 1), gy * 5, np.ones_like(l)], -1); n /= np.linalg.norm(n, axis=2, keepdims=True)
def uri(im): b = io.BytesIO(); Image.fromarray(im).save(b, 'WEBP', quality=90); return 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
nm = sys.argv[8] if len(sys.argv) > 8 else 'stalker_strap'; d = {'name': nm, 'desc': sys.argv[9] if len(sys.argv) > 9 else "the strap of the user's quiver: stitched reddish brown leather", 'tile': 0.2, 'w': 0.034, 'tex': {'col': uri((np.clip(c, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8)), 'nrm': uri(((n + 1) * 127.5).clip(0, 255).astype(np.uint8))}}
open(out, 'w', newline='\n').write('(window.AFKArt = window.AFKArt || {}).gear_' + nm + ' = ' + json.dumps(d) + ';\n'); print(out, 'mean', (np.median(c.reshape(-1, 3), 0) ** (1 / 2.2) * 255).round()); Image.fromarray((np.clip(c, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save('strap.png')
