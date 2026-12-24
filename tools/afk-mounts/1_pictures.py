"""python 1_pictures.py workdir [--n 3] [names] : the tack's pictures (FLUX.2 klein through a running ComfyUI) -> workdir/p/<name>_<seed>.png"""
import sys, os, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from pieces import PIC, S
a = sys.argv[1:]; n = 3
if '--n' in a: i = a.index('--n'); n = int(a[i + 1]); del a[i:i + 2]
for k, (seed, pr) in PIC.items():
    if a[1:] and k not in a[1:]: continue
    subprocess.run([sys.executable, os.path.join(os.path.expanduser('~'), 'Tools', 'comfy-gen', 'gen.py'), pr + S, '--n', str(n), '--w', '1152', '--h', '1024', '--seed', str(seed), '--name', k, '--out', os.path.join(a[0], 'p')], check=True)
