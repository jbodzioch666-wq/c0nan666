"""Image-to-3D creatures for Depthcrawl: one driver for every step. Run from anywhere with the system python.

  python tools/mob3d/mob.py gen  <name> [--n 4] [--seed S]   FLUX pictures -> ~/Tools/comfy-gen/out/mob_<name>_*.png (ComfyUI must be running)
  python tools/mob3d/mob.py pick <name> <picture.png>          copy the chosen picture to tools/mob3d/img/<name>.png
  python tools/mob3d/mob.py to3d <name> [--seed S]             Pixal3D (remeshed, watertight) -> tools/mob3d/glb/<name>.glb (ComfyUI must be running)
  python tools/mob3d/mob.py rig  <name>                        Blender: joints, weights, arms posed down -> tools/mob3d/out/<name>.json, renders out/<name>_*.png
  python tools/mob3d/mob.py pack [name ...]                    write the kits to models/<kit>.js and list them in depthcrawl.html (MOBK_LIST), idempotent

The FLUX prompt is the creature's desc in mobs.json inside RECIPE below.
"""
import json, os, shutil, subprocess, sys, glob, time

HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.path.expanduser('~')
GEN = os.path.join(HOME, 'Tools', 'comfy-gen')
BLENDER = os.path.join(os.environ.get('LOCALAPPDATA', ''), 'Microsoft', 'WindowsApps', 'blender-launcher.exe')
RECIPE = ('{desc}, full body, standing in a relaxed A-pose with arms held 30 degrees away from the body and legs slightly apart, '
          'empty hands open, front view, centred, realistic detailed fantasy character render, neutral studio lighting, plain white background, '
          'no weapon, nothing in the hands, a calm neutral face with the mouth closed, both eyes open looking straight at the camera, the head level, '
          'even soft front light on the face, nothing shading the eyes')   # (RS-960: a grin or a squint is sculpted into the mesh and can't be painted away)


def mobs():
    return json.load(open(os.path.join(HERE, 'mobs.json')))


def run(cmd, **kw):
    print('>', ' '.join(cmd)); r = subprocess.run(cmd, **kw)
    if r.returncode: sys.exit('failed: %d' % r.returncode)


def opt(args, k, d=None):
    return args[args.index(k) + 1] if k in args else d


def sheet(name):
    """out/<name>_sheet.jpg: the joints on the model (front, side), the weights (front, back), the posed body (front, side, weights)"""
    try:
        from PIL import Image
    except ImportError:
        print('(no PIL: no sheet)'); return
    o = os.path.join(HERE, 'out', name + '_'); ims = []
    for v in ('jf', 'js', 'wf', 'wb', 'kf', 'pf', 'ps', 'pw'):
        if not os.path.exists(o + v + '.png'): continue
        bg = Image.new('RGBA', Image.open(o + v + '.png').size, (128, 128, 128, 255)); bg.alpha_composite(Image.open(o + v + '.png').convert('RGBA'))
        if os.path.exists(o + v + '_j.png'): bg.alpha_composite(Image.open(o + v + '_j.png').convert('RGBA'))
        ims.append(bg.convert('RGB'))
    if not ims: return
    im = Image.new('RGB', (sum(i.width for i in ims), ims[0].height)); x = 0
    for i in ims: im.paste(i, (x, 0)); x += i.width
    im.save(o + 'sheet.jpg', quality=88); print('->', o + 'sheet.jpg')


def main(a):
    step, rest = a[0], a[1:]
    if step == 'pack':
        run([sys.executable, os.path.join(HERE, 'pack.py')] + rest); return
    name = rest[0]; M = mobs()[name]
    if step == 'gen':
        cmd = [sys.executable, os.path.join(GEN, 'gen.py'), RECIPE.format(desc=M['desc']), '--n', opt(rest, '--n', '4'), '--name', 'mob_' + name, '--h', '1024', '--w', '1024']
        if opt(rest, '--seed'): cmd += ['--seed', opt(rest, '--seed')]
        run(cmd)
        print('\n'.join(sorted(glob.glob(os.path.join(GEN, 'out', 'mob_' + name + '*.png')), key=os.path.getmtime)[-int(opt(rest, '--n', '4')):]))
    elif step == 'pick':
        os.makedirs(os.path.join(HERE, 'img'), exist_ok=True); dst = os.path.join(HERE, 'img', M.get('img', name + '.png'))
        shutil.copy(rest[1], dst); print('->', dst)
    elif step == 'to3d':
        img = os.path.join(HERE, 'img', M.get('img', name + '.png')); t0 = time.time()
        cmd = [sys.executable, os.path.join(GEN, 'to3d.py'), img, '--remesh', opt(rest, '--remesh', '768')]
        if opt(rest, '--seed'): cmd += ['--seed', opt(rest, '--seed')]
        run(cmd)
        new = [f for f in glob.glob(os.path.join(GEN, 'out3d', '*.glb')) if os.path.getmtime(f) > t0 - 1]
        if not new: sys.exit('no glb made')
        os.makedirs(os.path.join(HERE, 'glb'), exist_ok=True); dst = os.path.join(HERE, 'glb', M.get('glb', name + '.glb'))
        shutil.copy(max(new, key=os.path.getmtime), dst); print('->', dst)
    elif step == 'rig':
        os.makedirs(os.path.join(HERE, 'out'), exist_ok=True); log = os.path.join(HERE, 'out', name + '_log.txt')
        if os.path.exists(log): os.remove(log)
        with open(os.path.join(HERE, 'out', name + '_blender.txt'), 'w') as f:
            subprocess.run([BLENDER, '-b', '--factory-startup', '-P', os.path.join(HERE, 'rig.py'), '--', name], stdout=f, stderr=subprocess.STDOUT)
        for _ in range(600):   # (the launcher can return before Blender is done)
            if os.path.exists(log) and open(log).read().rstrip().endswith(('DONE', 'FAILED')): break
            time.sleep(1)
        txt = open(log).read() if os.path.exists(log) else '(no log)'
        print(txt[-3000:])
        if not txt.rstrip().endswith('DONE'): sys.exit('rig.py did not finish: see ' + log)
        sheet(name)
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main(sys.argv[1:] or ['help'])
