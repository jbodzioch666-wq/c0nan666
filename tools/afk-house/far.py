"""python tools/afk-house/far.py <dir of far.js's pictures> [preview.jpg]: afk/art/house_far.js, the trees of the land beyond the yards
(AFKArt.house_far = {cells: {name: [u0, v foot, u1, v top, width / height]}, pic}); colours calmed toward one evening, edges bled."""
import sys, os, io, base64, json
import numpy as np
from PIL import Image
src, H = sys.argv[1], 384
CELLS = {'oak': [1.0, .92, .80], 'ash': [1.12, .92, 1.0], 'birch': [1.0, .90, 1.0], 'yew': [1.05, .92, .95], 'fir': [1.05, .98, .85], 'hedge': [1.08, .90, 1.0]}
ims = []
for n, tint in CELLS.items():
    a = np.asarray(Image.open(os.path.join(src, n + '.png')).convert('RGBA')).astype(np.float32) / 255
    al = a[..., 3]; ys, xs = np.where(al > .3); a = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    pm = a.copy(); pm[..., :3] *= a[..., 3:]; h = H if n != 'hedge' else 150; w = max(1, round(h * a.shape[1] / a.shape[0]))
    ch = [np.asarray(Image.fromarray(pm[..., i]).resize((w, h), Image.BOX)) for i in range(4)]; al = np.clip(ch[3], 0, 1)
    c = np.stack(ch[:3], -1) / np.maximum(al, 1e-3)[..., None]
    g = c.mean(-1, keepdims=True); c = g + (c - g) * .72                      # (calmer greens)
    c = c * np.array(tint) * np.array([1.0, .95, .86])
    k = al.copy(); f = c * al[..., None]                                       # bleed the colour out under the soft edge
    for s in (2, 6, 20):
        from PIL import ImageFilter
        fa = np.stack([np.asarray(Image.fromarray((np.clip(f[..., i], 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(s))) / 255. for i in range(3)], -1)
        ka = np.asarray(Image.fromarray((k * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(s))) / 255.
        fill = fa / np.maximum(ka, 1e-3)[..., None]; m = np.clip(al * 3, 0, 1)[..., None]; c = np.where(ka[..., None] > .01, c * m + fill * (1 - m), c)
    ims.append((n, np.dstack([np.clip(c, 0, 1), al])))
W = 1024; sheet = np.zeros((1024, W, 4), np.float32); x = y = 6; row = 0; cells = {}
for n, i in ims:
    h, w = i.shape[:2]
    if x + w + 6 > W: x = 6; y += row + 8; row = 0
    sheet[y:y + h, x:x + w] = i; cells[n] = (x, y, w, h); x += w + 8; row = max(row, h)
hh = 1024
out = {n: [round(x / W, 5), round(1 - (y + h) / hh, 5), round((x + w) / W, 5), round(1 - y / hh, 5), round(w / h, 4)] for n, (x, y, w, h) in cells.items()}
im = Image.fromarray((np.clip(sheet, 0, 1) * 255).astype('uint8'), 'RGBA'); b = io.BytesIO(); im.save(b, 'WEBP', quality=78, method=6, alpha_quality=80, exact=True)
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../afk/art/house_far.js')
open(p, 'w', newline='\n').write('/* made by tools/afk-house/far.py: trees of the land beyond the house */\n(window.AFKArt = window.AFKArt || {}).house_far = ' + json.dumps({'cells': out, 'pic': 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()}) + ';\n')
print(os.path.getsize(p), out)
if len(sys.argv) > 2: bg = Image.new('RGB', im.size, (205, 190, 184)); bg.paste(im, (0, 0), im); bg.save(sys.argv[2])
