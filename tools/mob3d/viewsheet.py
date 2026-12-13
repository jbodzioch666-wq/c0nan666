"""python tools/mob3d/viewsheet.py <glb> <out.jpg>: view.py's six renders in one sheet (front, right, back / left, top, below)"""
import sys, os, subprocess, glob
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import mob
src, out = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2]); tmp = out.replace('.jpg', '.png')
log = out.replace('.jpg', '_blender.txt')
with open(log, 'w') as f: subprocess.run([mob.BLENDER, '-b', '--factory-startup', '-P', os.path.join(mob.HERE, 'view.py'), '--', src, tmp], stdout=f, stderr=subprocess.STDOUT)
import time
names = ['front', 'right', 'back', 'left', 'top', 'below']
for _ in range(120):
    fs = [tmp.replace('.png', '_' + n + '.png') for n in names]
    if all(os.path.exists(f) for f in fs) and ('VIEWDONE' in open(log).read() or time.time() - max(os.path.getmtime(f) for f in fs) > 3): break   # (the launcher's log can stay empty: six renders settled will do)
    time.sleep(1)
ims = [Image.open(tmp.replace('.png', '_' + n + '.png')).convert('RGB') for n in names]
W, H = ims[0].size; sh = Image.new('RGB', (W * 3, H * 2))
for i, im in enumerate(ims): sh.paste(im, ((i % 3) * W, (i // 3) * H))
sh.save(out, quality=85)
for n in names: os.remove(tmp.replace('.png', '_' + n + '.png'))
print(out)
