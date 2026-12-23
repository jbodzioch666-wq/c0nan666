"""A stick-figure contact sheet of a clip (front, side and top views), to see what it does before retargeting.
  python -P sticks.py file.glb Clip out.png [frames=10]"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # (our own folder only: run with python -P so the data's folder is never on the path)
import numpy as np
from PIL import Image, ImageDraw
from glbanim import Glb

BONES = [('pelvis', 'spine_01'), ('spine_01', 'spine_02'), ('spine_02', 'spine_03'), ('spine_03', 'neck_01'), ('neck_01', 'Head')]
for s in 'lr':
    BONES += [('spine_03', 'clavicle_' + s), ('clavicle_' + s, 'upperarm_' + s), ('upperarm_' + s, 'lowerarm_' + s), ('lowerarm_' + s, 'hand_' + s),
              ('pelvis', 'thigh_' + s), ('thigh_' + s, 'calf_' + s), ('calf_' + s, 'foot_' + s), ('foot_' + s, 'ball_' + s), ('ball_' + s, 'ball_leaf_' + s)]

def main():
    g = Glb(sys.argv[1]); clip = sys.argv[2]; out = sys.argv[3]; nf = int(sys.argv[4]) if len(sys.argv) > 4 else 10
    fr = g.sample(clip); n = len(fr['t']); pick = [int(round(i * (n - 1) / (nf - 1))) for i in range(nf)]
    W = 230; im = Image.new('RGB', (W * nf, W * 3 + 20), (24, 24, 28)); d = ImageDraw.Draw(im)
    views = [(0, 1, 'front (x right = its left)'), (2, 1, 'side (z right = forward)'), (0, 2, 'top (z up = forward)')]
    for c, f in enumerate(pick):
        for r, (ax, ay, lab) in enumerate(views):
            ox, oy = c * W + W // 2, r * W + (W - 20 if ay == 1 else W // 2)
            P = lambda nm: (ox + fr['pos'][nm][f][ax] * 100, oy - fr['pos'][nm][f][ay] * 100)
            d.line([(c * W + 5, oy), (c * W + W - 5, oy)], fill=(60, 60, 60))
            for a, b in BONES:
                col = (230, 90, 90) if a.endswith('_r') or b.endswith('_r') else (90, 160, 240) if a.endswith('_l') or b.endswith('_l') else (220, 220, 220)
                d.line([P(a), P(b)], fill=col, width=3)
            d.line([P('hand_l'), P('hand_r')], fill=(240, 220, 80), width=2)
            if c == 0: d.text((4, r * W + 2), lab, fill=(200, 200, 200))
        d.text((c * W + 4, W * 3 + 4), 'f%d t=%.2f' % (f, fr['t'][f]), fill=(200, 200, 200))
    im.save(out); print(out, n, 'frames')

if __name__ == '__main__': main()
