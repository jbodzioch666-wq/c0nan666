"""python 1_pictures.py workdir [--n 3] [wood | wood:kind ...] : the pictures (FLUX.2 klein through a running ComfyUI) -> workdir/p/<wood>_<kind>_<seed>.png ; kinds bark cut spray0 spray1 fall"""
import sys, os, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from woods import *
a = sys.argv[1:]; n = 0
if '--n' in a: i = a.index('--n'); n = int(a[i + 1]); del a[i:i + 2]
GEN = os.path.join(os.path.expanduser('~'), 'Tools', 'comfy-gen', 'gen.py')
for i, (w, d) in enumerate(WOODS.items()):
    want = [x.split(':')[1] if ':' in x else None for x in a[1:] if x.split(':')[0] == w]
    if a[1:] and not want: continue
    for kind, pr, num in (('bark', d['bark'] + BARK, 3), ('cut', d['cut'] + CUT, 2), ('spray0', d['spray'][0] + SPRAY % d['bg'], 3), ('spray1', d['spray'][1] + SPRAY % d['bg'], 3), ('fall', d['fall'] + FALL % d['bg'], 2)):
        if a[1:] and None not in want and kind not in want: continue
        subprocess.run([sys.executable, GEN, pr, '--n', str(n or num), '--w', '1024', '--h', '1024', '--seed', str(SEED[kind] + 10 * i), '--name', w + '_' + kind, '--out', os.path.join(a[0], 'p')], check=True)
