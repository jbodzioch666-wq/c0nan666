"""Depthcrawl AFK heroes: the Hexbinder's third shape, its silver moon bands brought to one look in both pictures (after the picks, before `paint`; run in the work folder; keeps r/hex3_{f,b}_0.png).
Front: the bands' ground from grey-violet to the back's near black, the silver as it is. Back: the smeared strip over the middle moons laid anew from the clean embroidery beside it."""
import os, shutil, numpy as np
from PIL import Image, ImageDraw, ImageFilter
for s in 'fb':
    if not os.path.exists(f'r/hex3_{s}_0.png'): shutil.copy(f'r/hex3_{s}.png', f'r/hex3_{s}_0.png')
im = Image.open('r/hex3_f_0.png').convert('RGB'); m = Image.new('L', im.size); d = ImageDraw.Draw(m); k = 1344 / 429.3; P = lambda q: [(x * k, y * k) for x, y in q]
c = lambda x, y: ((336 + (x - 859) * .7823) / k, (1411 + y * .7823) / k)   # (points read in the enlarged picture)
for q in ([c(*p) for p in ((913, 128), (1010, 185), (1150, 222), (1300, 232), (1450, 222), (1580, 188), (1687, 128), (1702, 283), (1600, 338), (1450, 372), (1300, 382), (1150, 372), (1000, 335), (889, 283))],
          [(233.5, 303), (249.5, 303), (253, 497), (234.5, 497)], [(247, 135), (262, 139), (249, 215), (248, 256), (234, 256), (232, 215)], [(62, 306), (106, 326), (96, 347), (52, 327)], [(335, 326), (376, 306), (386, 327), (346, 348)]): d.polygon(P(q), fill=255)
a = np.asarray(im).astype(float) / 255; w = (np.asarray(m.filter(ImageFilter.GaussianBlur(1.5))) / 255.)[..., None]; l = a.mean(-1, keepdims=True)
t = np.clip((l - .22) / .42, 0, 1); n = l * (.22 + .78 * t * t * (3 - 2 * t)) * np.array([1, .985, 1.02]); Image.fromarray((np.clip(a * (1 - w) + n * w, 0, 1) * 255 + .5).astype(np.uint8)).save('r/hex3_f.png')
b = np.asarray(Image.open('r/hex3_b_0.png').convert('RGB')).astype(float); X = lambda x: int(336 + (x - 1718) * .7823); Y = lambda y: int(1411 + y * .7823)
y0, y1 = Y(139), Y(186); src = b[y0:y1, X(1916):X(1958)]; n = X(2335) - X(1992); row = np.concatenate([src if i % 2 else src[:, ::-1] for i in range(n // src.shape[1] + 2)], 1)[:, :n]
q = b[y0:y1, X(1992):X(1992) + n]; g = q.mean(-1); h = np.arange(y1 - y0)[:, None]; cx = np.arange(n)[None] + X(1992)
keep = np.zeros(g.shape, bool)
for mx, my, r in ((2119, 236, 60), (2250, 232, 57), (1996, 232, 52), (2352, 220, 48)): keep |= (cx - X(mx)) ** 2 + (h + y0 - Y(my)) ** 2 < (r * .7823) ** 2
f = np.asarray(Image.fromarray((~keep * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))) / 255.; b[y0:y1, X(1992):X(1992) + n] = q * (1 - f[..., None]) + row * f[..., None]; Image.fromarray(np.clip(b, 0, 255).astype(np.uint8)).save('r/hex3_b.png')
