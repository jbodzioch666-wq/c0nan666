"""python 1_pictures.py workdir [--n 3] [names] : the pictures (FLUX.2 klein through a running ComfyUI): workdir/p/<name>_<seed>.png"""
import sys, os, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from pieces import P, S, SEED
a = sys.argv[1:]; n = 3
if '--n' in a: i = a.index('--n'); n = int(a[i + 1]); del a[i:i + 2]
GEN = os.path.join(os.path.expanduser('~'), 'Tools', 'comfy-gen', 'gen.py')
for i, k in enumerate(P):
    if a[1:] and k not in a[1:]: continue
    size, foot, room, pr = P[k]; tall = size[1] > max(size[0], size[2]) * 1.35; wide = size[0] > size[1] * 1.35
    w, h = (896, 1184) if tall else (1184, 896) if wide else (1024, 1024)
    subprocess.run([sys.executable, GEN, pr + S, '--n', str(n), '--w', str(w), '--h', str(h), '--seed', str(SEED + 100 * i), '--name', k, '--out', os.path.join(a[0], 'p')], check=True)
