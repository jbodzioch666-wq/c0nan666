"""python 1_pictures.py workdir [--n 3] [names] : the pictures (FLUX.2 klein through a running ComfyUI) -> workdir/p/<name>_<seed>.png"""
import sys, os, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from beasts import *
a = sys.argv[1:]; n = 3; add = 0
if '--n' in a: i = a.index('--n'); n = int(a[i + 1]); del a[i:i + 2]
if '--from' in a: i = a.index('--from'); add = int(a[i + 1]); del a[i:i + 2]
GEN = os.path.join(os.path.expanduser('~'), 'Tools', 'comfy-gen', 'gen.py')
for i, (k, pr) in enumerate(B.items()):
    if a[1:] and k not in a[1:]: continue
    subprocess.run([sys.executable, GEN, pr + OWN.get(k, HOW), '--n', str(n), '--w', '1280', '--h', '896', '--seed', str(SEED + 100 * i + add), '--name', k, '--out', os.path.join(a[0], 'p')], check=True)
