"""python 1_pictures.py workdir [--n 2] [plant | plant:kind ...] : the pictures (FLUX.2 klein through a running ComfyUI) -> workdir/p/<plant>_<kind>_<seed>.png"""
import sys, os, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from plants import *
a = sys.argv[1:]; n = 2
if '--n' in a: i = a.index('--n'); n = int(a[i + 1]); del a[i:i + 2]
GEN = os.path.join(os.path.expanduser('~'), 'Tools', 'comfy-gen', 'gen.py')
for i, (w, d) in enumerate(PLANTS.items()):
    want = [x.split(':')[1] if ':' in x else None for x in a[1:] if x.split(':')[0] == w]
    if a[1:] and not want: continue
    for kind in SEED:
        if kind not in d or a[1:] and None not in want and kind not in want: continue
        pr = d[kind] + (ST % (d['n'], d['bg']) if kind == 'st' else LOW % d['bg'] if kind == 'low' else '' if kind in ('cap', 'gill') else FLAT)
        subprocess.run([sys.executable, GEN, pr, '--n', str(n), '--w', '1024', '--h', '1024', '--seed', str(SEED[kind] + 10 * i), '--name', w + '_' + kind, '--out', os.path.join(a[0], 'p')], check=True)
