"""The green of the hero's garden and yard: one picture (2048 x 1024) put together from the pictures AFK already has (afk/art/trees, afk/art/plants) and a
drawn cabbage leaf. Used by afk/src/houseyard3d.js: ivy, espaliers, hedges, trees, flowers and kitchen beds, all with one material.
   python tools/afk-house/green.py        writes afk/art/house_green.js: leaf (WebP), cells {name: [u0, v tip, u1, v foot, width / height]} """
import re, base64, io, json, math, os, random
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'afk', 'art')
def leaf(f):
    s = open(os.path.join(A, f + '.js'), encoding='utf8').read()
    return Image.open(io.BytesIO(base64.b64decode(re.search(r'"leaf":"data:image/\w+;base64,([^"]+)"', s).group(1)))).convert('RGBA')
def tight(im):
    a = np.array(im)[:, :, 3] > 40; y, x = np.where(a); return im.crop((x.min(), y.min(), x.max() + 1, y.max() + 1))
def tone(im, m, sat=1.0):
    a = np.array(im).astype(float); g = a[:, :, :3].mean(2, keepdims=True); a[:, :, :3] = np.clip((g + (a[:, :, :3] - g) * sat) * np.array(m), 0, 255); return Image.fromarray(a.astype('uint8'))
def bleed(im):   # the leaves' colour carried out past their edges, so the small pictures have no rim
    a = np.array(im).astype(float); al = a[:, :, 3:] / 255 * (a[:, :, 3:] > 90); c = np.concatenate([a[:, :, :3] * al, al], 2); out = c.copy(); miss = al[:, :, 0] < 0.35
    for k in range(1, 8):
        n = 2 ** k; h, w = miss.shape; s = c.reshape(h // n, n, w // n, n, 4).sum((1, 3)); s = s.repeat(n, 0).repeat(n, 1); m = miss & (s[:, :, 3] > 0.3) & (out[:, :, 3] < 0.35); out[m] = s[m]
    rgb = np.where(miss[:, :, None], out[:, :, :3] / np.maximum(out[:, :, 3:], 1e-4), a[:, :, :3]); rgb[miss & (out[:, :, 3] < .3)] = 70; a[:, :, :3] = rgb; return Image.fromarray(np.clip(a, 0, 255).astype('uint8'))
def cabbage():   # one outer leaf, its foot below: ribs pale, blue-green, a ruffled edge
    S = 640; im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im); R = random.Random(4); P = []
    for i in range(240):
        t = i / 240 * 2 * math.pi; r = 0.43 * (1 + 0.035 * math.sin(t * 9 + 1) + 0.025 * math.sin(t * 17) + 0.02 * math.sin(t * 31 + 2)); x = math.sin(t) * r * 0.98; y = -math.cos(t) * r * 1.02
        if y > 0: x *= 1 - 0.55 * (y / 0.44) ** 2
        P.append((S * (0.5 + x), S * (0.49 + y)))
    d.polygon(P, fill=(96, 128, 92, 255)); m = im.split()[3]
    yy, xx = np.mgrid[0:S, 0:S] / S; n = np.array(Image.fromarray((np.random.RandomState(3).rand(40, 40) * 255).astype('uint8')).resize((S, S), 3)).astype(float) / 255; rr = np.hypot(xx - .5, yy - .55)
    base = np.stack([88 + 60 * n + 50 * (rr > 0.36) * (rr - .36) / .1, 122 + 52 * n + 34 * (rr > .36) * (rr - .36) / .1, 92 + 40 * n], 2); im = Image.fromarray(np.dstack([np.clip(base, 0, 255), np.array(m)]).astype('uint8')); v = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(v)
    def rib(x, y, a, l, w, k):
        for i in range(int(l / 4)):
            nx, ny = x + math.sin(a) * 4, y - math.cos(a) * 4; ww = max(1, w * (1 - i * 4 / l)); d.line((x, y, nx, ny), fill=(196, 208, 168, 220), width=int(ww)); x, y = nx, ny; a += (R.random() - .5) * 0.09
            if k and i % 13 == 6: 
                for s in (-1, 1): rib(x, y, a + s * (0.75 + R.random() * .25), l * (0.52 - 0.3 * i * 4 / l), ww * 0.55, k - 1)
    rib(S * .5, S * .95, 0, S * .84, 30, 2); v = v.filter(ImageFilter.GaussianBlur(1.6)); im.alpha_composite(v); im.putalpha(m); return im
W = Image.new('RGBA', (2048, 1024)); cells = {}; X0 = 6
def put(name, im, x, y, w, h):
    im = im.copy(); k = min((w - 12) / im.width, (h - 12) / im.height); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS); px, py = x + (w - im.width) // 2, y + (h - im.height) // 2; W.paste(im, (px, py))
    cells[name] = [px / 2048, 1 - py / 1024, (px + im.width) / 2048, 1 - (py + im.height) / 1024, round(im.width / im.height, 4)]
q = lambda f, i: tight(leaf('trees/' + f).crop(((i % 2) * 512 + 4, (i // 2) * 512 + 4, (i % 2) * 512 + 508, (i // 2) * 512 + 508)))
def berryless(im):
    a = np.array(im); r = a[:, :, 0].astype(int); g = a[:, :, 1].astype(int); m = r > g + 25; a[m] = [58, 74, 38, 255]; a[:, :, 3] = np.array(im)[:, :, 3]; return Image.fromarray(a)
# sprays (hanging: the twig at the top) turned foot down as the stalks are
f = lambda im: im.transpose(Image.ROTATE_180)
put('bay', f(tone(q('worldroot', 0), (1.25, 1.2, 1.0))), 0, 0, 341, 512); put('bay2', f(tone(q('worldroot', 2), (1.25, 1.2, 1.0))), 341, 0, 341, 512); put('birch', f(q('birch', 1)), 682, 0, 342, 512)
put('ash', f(tone(q('ash', 0), (0.95, 0.95, 0.95), .85)), 0, 512, 341, 512); put('yew', f(berryless(q('yew', 2))), 341, 512, 341, 512); put('vine', f(tone(q('birch', 0), (0.8, 0.86, 0.62))), 682, 512, 342, 256); put('cabbage', cabbage(), 682, 768, 256, 256)
def st(f, i):
    s = open(os.path.join(A, 'plants', f + '.js'), encoding='utf8').read(); c = json.loads(re.search(r'"st":(\[\[.*?\]\])', s).group(1))[i]; im = leaf('plants/' + f); w, h = im.size
    return tight(im.crop((int(c[0] * w), int((1 - c[1]) * h), int(c[2] * w), int((1 - c[3]) * h))))
L = [('mint', 'herb1', 0, None), ('spire', 'herb3', 1, None), ('tulip', 'herb4', 1, (1.0, 0.97, 0.9)), ('flame', 'herb5', 0, None), ('bell', 'herb6', 2, None), ('thistle', 'herb8', 1, None), ('nettle', 'fibre2', 2, (1.05, 1.0, .9)), ('laven', 'fibre10', 1, (1.45, 1.2, 1.2))]
for i, (n, fl, k, t) in enumerate(L): im = st(fl, k); put(n, tone(im, t) if t else im, 1024 + (i % 4) * 256, (i // 4) * 512, 256, 512)
# the mint once more, small, under the vine: a leafy filler
put('fill', st('herb1', 1), 938, 768, 86, 256)
W = bleed(W); b = io.BytesIO(); W.save(b, 'WEBP', quality=84, alpha_quality=80, method=6, exact=True); p = os.path.join(A, 'house_green.js')
open(p, 'w', newline='\n').write('/* made by tools/afk-house/green.py */\n(window.AFKArt = window.AFKArt || {}).house_green = ' + json.dumps({'cells': {k: [round(v, 5) for v in c] for k, c in cells.items()}, 'leaf': 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()}, separators=(',', ':')) + ';\n')
print(os.path.getsize(p)); import sys
if len(sys.argv) > 1: bg = Image.new('RGBA', W.size, (120, 125, 130, 255)); bg.alpha_composite(W); bg.convert('RGB').save(sys.argv[1])
