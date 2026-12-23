"""Depthcrawl AFK heroes: the Bloodreaver's braids, which lie out on the present mantle, let down on another body's lower fur.
python braids.py head.npz out.npz fall z0 z1   what lies behind z0 comes down, `fall` metres at z1 and beyond"""
import sys
import numpy as np
H = dict(np.load(sys.argv[1])); f, a, b = map(float, sys.argv[3:6]); P = H['pos'].copy(); t = np.clip((a - P[:, 2]) / (a - b), 0, 1) * (P[:, 1] < 1.62) * (P[:, 1] > 1.46); P[:, 1] -= f * t; H['pos'] = P; np.savez_compressed(sys.argv[2], **H); print('braid points', int((t > .1).sum()), 'most down', round(float((f * t).max()), 3))
