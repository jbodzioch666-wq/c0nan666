"""Image-to-3D creatures for Depthcrawl: one driver for every step. Run from anywhere with the system python.

  python tools/mob3d/mob.py gen  <name> [--n 4] [--seed S] [--view q|s|qr]   FLUX pictures (a beast's view: three-quarter front, side) -> ~/Tools/comfy-gen/out/mob_<name>_*.png (ComfyUI must be running)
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
BEAST = ('{desc}, the whole animal standing square on all four legs in a calm neutral stance, all four legs straight down and clearly apart, '
         'the four paws flat on the ground, the tail held out behind clear of the hind legs, the mouth closed, the head level and looking ahead, '
         '{view}, centred with the whole body in frame, photorealistic wildlife photograph, real fur, neutral studio lighting, even soft light, '
         'plain white background, no shadow, no ground, nothing else in the picture')   # (RS-962: four-legged beasts, rigged by qrig.py)
DRAGON = ('{desc}, the whole creature standing square on its legs in a calm neutral stance, every leg straight down and clearly apart, the feet flat on the ground, '
          'the neck raised in a gentle curve, the head level and looking ahead, the mouth closed, both wings lifted high above the back and clearly apart from the body, '
          'the tail held out straight behind clear of the hind legs, {view}, centred with the whole body and both wing tips in frame, photorealistic, a real living animal, '
          'realistic detailed scales, neutral studio lighting, even soft light, plain white background, no shadow, no ground, nothing else in the picture')   # (RS-964: dragons and wyverns, rigged by qrig.py's dragon mode)
DRAGON2 = ('{desc}, the whole creature standing on its four legs in a calm neutral stance, the body long and low and level like a giant monitor lizard, every leg clearly apart, the feet flat on the ground, '
           'the long neck held forward and up in an S curve, the head level in profile, the jaws slightly open showing the teeth, both wings raised and half open above the back, clearly apart from the body and from each other, '
           'the long tail stretched straight out behind clear of the hind legs, {view}, centred with the whole body, the nose, the tail tip and both wing tips in frame, photorealistic, a real living animal, '
           'realistic detailed crocodile scales, neutral studio lighting, even soft light, plain white background, no shadow, no ground, nothing else in the picture')   # (RS-965: the long-bodied dragon, wide frame, mouth a little open for the jaw cut)
SERPENT = ('{desc}, the whole snake lying stretched out flat on the ground in one long gentle S-shaped curve, no coils, no loops, the body never touching or crossing itself, '
           'the head at one end resting low and looking ahead along the body, the mouth closed, the long tail tapering to a thin pointed tip at the other end, {view}, '
           'the whole snake from the nose to the tail tip in frame and centred, photorealistic wildlife photograph, real detailed scales, neutral studio lighting, even soft light, '
           'plain white background, no shadow, no ground, nothing else in the picture')   # (RS-966: serpents, rigged by srig.py on a spine chain; a body that touches itself fuses in the mesh)
SERPENT_LINE = ('{desc}, the whole snake lying stretched out on the ground in an almost straight line with only a slight gentle wave, no coils, no loops, '
                'the head at one end held low and level and looking ahead along the body, the mouth closed, the long tail tapering to a thin pointed tip at the other end, {view}, '
                'the whole snake from the nose to the tail tip in frame, photorealistic wildlife photograph, real detailed scales, neutral studio lighting, even soft light, '
                'plain white background, no shadow, no ground, nothing else in the picture')   # (RS-966: the straight variant)
BIRD = ('{desc}, the whole bird gliding in level flight with both wings spread fully open and straight out to the sides, the long flight feathers spread, both wing tips clearly in frame, '
        'the tail fanned out behind, the legs and talons tucked up under the body, the head level and looking ahead along the body, the beak closed, {view}, '
        'centred with the whole bird and both wing tips in frame, photorealistic wildlife photograph, real detailed feathers, neutral studio lighting, even soft light, '
        'plain white background, no shadow, no ground, nothing else in the picture')   # (RS-967: birds, rigged by brig.py on the old bird figure's rig)
SPIDER = ('{desc}, the whole spider standing on the ground with all eight long legs spread wide out to the sides, every leg clearly apart from the others, no leg crossing or touching another, '
          'the body level, {view}, centred with the whole spider and every leg tip in frame, photorealistic macro photograph of a real spider, real glossy chitin, real hairs, '
          'neutral studio lighting, even soft light, plain white background, no shadow, no ground, no web, nothing else in the picture')   # (RS-967: the giant spider trial)
CROC = ('{desc}, the whole animal lying low in a sprawling stance, the belly just above the ground, all four short thick legs bent and splayed out to the sides with the clawed feet flat and clearly apart, '
        'the long thick tail stretched straight out behind along the ground clear of the hind legs, the jaws closed with the teeth showing along the edge, the head level and looking ahead along the body, {view}, '
        'the whole animal from the snout tip to the tail tip in frame and centred, photorealistic wildlife photograph, real detailed scales, neutral studio lighting, even soft light, '
        'plain white background, no shadow, no ground, no water, nothing else in the picture')   # (RS-968: crocodiles, low and long, rigged by qrig.py's chain mode with a jaw)
FROG = ('{desc}, the whole animal sitting squat on the ground in a calm resting pose, the long hind legs folded beside the body with the webbed hind feet flat on the ground, '
        'the short front legs straight down in front with the hands flat on the ground, every leg clearly apart, the wide mouth closed, the head level and looking ahead, {view}, '
        'centred with the whole animal in frame, photorealistic wildlife macro photograph, real detailed moist skin, neutral studio lighting, even soft light, '
        'plain white background, no shadow, no ground, no water, nothing else in the picture')   # (RS-968: frogs and toads)
HYDRA = ('{desc}, the whole creature standing on its four legs in a calm neutral stance, the body long and low and level like a giant monitor lizard, every leg clearly apart, the feet flat on the ground, '
         'the one long neck held forward and up in a gentle S curve, the head level in profile, the jaws slightly open showing the teeth, no wings, '
         'the long tail stretched straight out behind clear of the hind legs, {view}, centred with the whole body, the nose and the tail tip in frame, photorealistic, a real living animal, '
         'realistic detailed reptile scales, neutral studio lighting, even soft light, plain white background, no shadow, no ground, nothing else in the picture')   # (RS-968: the hydra's body and one neck, the neck copied per head in the game)
WYVERN = ('{desc}, the whole creature standing on its two hind legs with its body leaning forward and level, the two legs clearly apart, the feet flat on the ground, its two wings are its only forelimbs, '
          'both wings raised and half open above the back, clearly apart from the body and from each other, the wing wrists high, no arms and no front legs, the long neck forward and up in an S curve, '
          'the head level in profile, the jaws slightly open showing the teeth, the long tail stretched straight out behind, {view}, centred with the whole body, the nose, the tail tip and both wing tips in frame, '
          'photorealistic, a real living animal, realistic detailed reptile scales, neutral studio lighting, even soft light, plain white background, no shadow, no ground, nothing else in the picture')   # (RS-968: the wyvern)
OCTO = ('{desc}, the whole animal lying flat on the ground seen from directly above, its eight arms spread out evenly in a star all round its body, each arm long, gently curving and clearly apart from the others, '
        'no arm touching, crossing or curling over another, the arm tips in frame, the mantle in the middle, both eyes visible, {view}, photorealistic wildlife photograph of a real octopus, real wet skin, '
        'the suckers visible along the arms, neutral studio lighting, even soft light, plain white background, no shadow, no ground, no water, nothing else in the picture')   # (RS-968: the giant octopus, a chain per arm)
FISH = ('{desc}, the whole fish swimming level in open water, the body straight and level from the snout tip to the tail fin, every fin spread and clearly apart from the body, the pectoral fins held out to the sides, '
        'the mouth closed, {view}, the whole fish from the snout tip to the tail fin tip in frame and centred, photorealistic wildlife photograph, real skin, neutral studio lighting, even soft light, '
        'plain white background, no water, no bubbles, no shadow, nothing else in the picture')   # (RS-969: sharks, rigged by fishrig.py on a short spine chain)
WORM = ('{desc}, the whole worm lying stretched out on the ground in an almost straight line with only a slight gentle wave, no coils, no loops, the body never touching or crossing itself, '
        'the mouth end raised a little off the ground and facing ahead along the body, the round open mouth and its rings of teeth clearly visible, {view}, '
        'the whole worm from the mouth to the tail tip in frame and centred, photorealistic wildlife photograph, real detailed wet skin, neutral studio lighting, even soft light, '
        'plain white background, no shadow, no ground, no sand, no dirt, nothing else in the picture')   # (RS-971: worms, srig.py with the maw modelled open)
MIMIC = ('{desc}, the whole creature standing on its legs in a calm stance, every leg clearly apart, the lid open about 60 degrees, {view}, centred with the whole creature in frame, '
         'photorealistic, real weathered wood, iron and wet flesh, neutral studio lighting, even soft light, plain white background, no shadow, no ground, nothing else in the picture')   # (RS-971: the mimic trial)
TURTLE = ('{desc}, the whole animal standing on its four legs in a calm neutral stance, every leg clearly apart, the feet flat on the ground, the neck held forward and a little up, the head level in profile, '
          'the jaws slightly open showing the teeth, the tail stretched straight out behind, {view}, centred with the whole animal, the nose and the tail tip in frame, photorealistic, a real living animal, '
          'realistic detailed scales, neutral studio lighting, even soft light, plain white background, no shadow, no ground, no water, nothing else in the picture')   # (RS-971: the dragon turtle trial)
PLESIO = ('{desc}, the whole animal resting on the ground, its four flippers spread flat out to the sides and clearly apart, the long neck raised forward in a gentle curve, the head level in profile, the jaws closed, '
          'the short tail straight out behind, {view}, centred with the whole animal, the nose and the tail tip in frame, photorealistic, a real living animal, realistic detailed skin, '
          'neutral studio lighting, even soft light, plain white background, no shadow, no ground, no water, nothing else in the picture')   # (RS-971: the plesiosaurus trial)
BUG = ('{desc}, the whole insect standing on the ground with all six legs spread wide out to the sides, three legs each side, every leg clearly apart from the others and from the body, no leg crossing or touching another, '
       'the body level and straight, the head pointing ahead along the body, the mandibles closed, {view}, centred with the whole insect and every leg tip in frame, photorealistic macro photograph of a real insect, '
       'real glossy chitin, neutral studio lighting, even soft light, plain white background, no shadow, no ground, no sand, nothing else in the picture')   # (batch 15: the kalphite trial, irig.py)
OCTOBODY = ('{desc}, the whole animal resting on the ground, its big rounded mantle raised up high behind its head, the two eyes on the sides of the head clearly visible, '
            'its arms gathered loosely beneath the body, {view}, centred with the whole animal in frame, photorealistic wildlife photograph of a real octopus, real wet skin, '
            'neutral studio lighting, even soft light, plain white background, no shadow, no ground, no water, nothing else in the picture')   # (batch 16: the octopus's body, its arms cut off at the root by trig.py)
TENTACLE = ('{desc}, one single long detached octopus tentacle on its own, cut off cleanly at its thick round base, no head, no eyes, no face, no body, no mantle, just the arm, lying out in an almost straight horizontal line with only a slight gentle wave, no coils, no curl, '
            'a smooth even cone from the thickest end on the left, sliced off flat there like a cut sausage, tapering evenly all along to a long thin pointed tip on the right, no bulge, no swelling, no knob, two rows of round pale suckers along its underside clearly visible along the bottom edge, '
            'the smooth upper side mottled, {view}, the whole arm from the base to the tip in frame and centred, photorealistic macro photograph, real wet skin, '
            'neutral studio lighting, even soft light, plain white background, no shadow, nothing else in the picture')   # (batch 16: one arm, copied on each of the old figure's arm chains)
LONGDRAGON = ('{desc}, the whole creature standing on its four short legs in a calm neutral stance, the very long serpentine body stretched out straight and level, every leg clearly apart, the feet flat on the ground, '
              'the neck forward, the head level in strict profile, the jaws closed, both wings folded tight against the back, the long tail stretched straight out behind clear of the hind legs, {view}, '
              'centred with the whole body, the nose and the tail tip in frame, photorealistic, a real living animal, realistic detailed scales, neutral studio lighting, even soft light, '
              'plain white background, no shadow, no ground, nothing else in the picture')   # (batch 16: the great wyrm)
# (RS-983) the arachnids, for arachrig.py: seen from straight above, every limb spread flat and apart, so each is a separate piece of the
# top view. FLUX rarely draws a scorpion's eight legs when asked for eight: asked for six it draws six or eight; count them on the mesh
ARACH_END = ('{view}, the head pointing to the top of the picture, centred with the whole animal and every leg tip in frame, neutral studio lighting, even soft light, '
             'plain white background, no shadow, no ground, no sand, nothing else in the picture')
SCORPION = ('photorealistic macro photograph of a real animal, {desc}, two huge fat pincers on thick arms reaching straight forward well ahead of the head and wide apart, the claws open, '
            'six thick stout armoured walking legs, three legs on its left side and three legs on its right side, spread flat wide out to the sides evenly like a fan with big gaps between them, '
            'every leg clearly apart from the others and from the pincers and from the body, no leg crossing or touching another, '
            'its thick fat segmented tail of five barrel-shaped segments stretched out completely straight behind it lying flat on the ground, not curled, not raised, ending in a round venom bulb '
            'with a long curved sharp sting pointing back, the straight tail pointing to the bottom of the picture, real glossy chitin, ' + ARACH_END)
TARANTULA = ('photorealistic macro photograph of a real animal, {desc}, its eight long thick legs spread flat wide out to the sides evenly like the spokes of a wheel with big gaps between them, '
             'four legs on its left side and four legs on its right side, every leg stretched out nearly straight and clearly apart from the others and from the body, no leg crossing or touching another, '
             'no leg bent under the body, no feelers, the round abdomen pointing to the bottom of the picture, ' + ARACH_END)   # (Pixal3D still adds limbs: count them on the view sheet; "hairy" comes out as shredded cards, so the entry asks for short velvet fur)
CRAB = ('photorealistic photograph of a real animal, {desc}, two big heavy fat claws with black tips on short thick arms at the front beside the eyes, held out forward toward the top of the picture and wide apart, the claws open, '
        'eight short thick stout armoured walking legs with dark pointed tips, four on its left side and four on its right side, spread flat wide out to the sides evenly like a fan with big gaps between them, '
        'every leg stretched out and clearly apart from the others and from the claws and from the shell, no leg crossing or touching another, no leg folded under the shell, '
        'the eyes and the claws at the top of the picture, the rear of the shell at the bottom, wet real shell, ' + ARACH_END)   # (without "the eyes and the claws at the top" most pictures come out facing down, or with the claws at the rear)
RECIPES = {'scorpion': SCORPION, 'tarantula': TARANTULA, 'crab': CRAB, 'octobody': OCTOBODY, 'tentacle': TENTACLE, 'longdragon': LONGDRAGON, 'bug': BUG, 'croc': CROC, 'frog': FROG, 'hydra': HYDRA, 'wyvern': WYVERN, 'octo': OCTO, 'fish': FISH, 'worm': WORM, 'mimic': MIMIC, 'turtle': TURTLE, 'plesio': PLESIO}
VIEWS = {'q': 'three-quarter view from the front left, the animal turned 45 degrees toward the camera, its head in line with its body and facing the same way as the body, not turned to the camera', 's': 'side view from the left, the animal in profile facing left',
         'top': 'seen from high above at a steep angle looking down on its back, the camera above the middle of the snake', 'hq': 'seen from a high three-quarter angle above and to one side, looking down on its back and one flank',
         'qr': 'three-quarter view from the front right, the animal turned 45 degrees toward the camera',
         'bf': 'seen from the front and a little above, the bird flying toward the camera at a slight three-quarter angle, the top of both spread wings visible', 'hs': 'seen from a high three-quarter angle above and in front, looking down on its back and every leg',
         'bfa': 'seen from above and in front at a steep 45 degree angle, the bird flying toward the camera and below it, looking down on its head, its back and the top of both spread wings, its face visible', 'bt': 'seen from directly above, looking straight down on its back and the top of both spread wings, the head pointing to the top of the picture', 'bq': 'seen from above and behind at a steep three-quarter angle, looking down on its back and the top of both spread wings, the head pointing away to the top of the picture',
         'down': 'seen from directly above, looking straight down on it, the camera high over its middle', 'pl': 'exact side view from the left, the camera low and level with the animal and square to its left side, the whole body in strict profile in one long straight horizontal line from the snout tip on the left to the tail tip on the right, the head in strict profile, only its left eye visible', 'p': 'strict side profile view, the camera exactly level with the animal and square to its left side, the animal facing left, its head in strict profile looking straight ahead along its body, level, muzzle pointing left, only its left eye visible, both ears up, not turned toward the camera'}   # (RS-962: a head turned to the camera stays turned in the mesh)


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
    for v in (('side', 'top', 'under', 'wt', 'head', 'headwt', 'head3q', 'headtop') if os.path.exists(o + 'side.png') else ('jl', 'jt', 'wl', 'wr', 'cl', 'cr', 'cf', 'ct', 'cb', 'kl') if os.path.exists(o + 'jl.png') else ('jf', 'js', 'wf', 'wb', 'kf', 'pf', 'ps', 'pw')):   # (RS-962: a beast's views)
        if not os.path.exists(o + v + '.png'): continue
        bg = Image.new('RGBA', Image.open(o + v + '.png').size, (128, 128, 128, 255)); bg.alpha_composite(Image.open(o + v + '.png').convert('RGBA'))
        if os.path.exists(o + v + '_j.png'): bg.alpha_composite(Image.open(o + v + '_j.png').convert('RGBA'))
        ims.append(bg.convert('RGB'))
    if not ims: return
    if os.path.exists(o + 'side.png'):   # (RS-966 a snake's: the long views stacked, the head's in a row under them)
        lg = [i for i in ims if i.width > 2 * i.height]; sm = [i for i in ims if i.width <= 2 * i.height]; Wd = max([i.width for i in lg] + [sum(i.width for i in sm)])
        im = Image.new('RGB', (Wd, sum(i.height for i in lg) + max([i.height for i in sm] or [0])), (128, 128, 128)); y = 0
        for i in lg: im.paste(i, (0, y)); y += i.height
        x = 0
        for i in sm: im.paste(i, (x, y)); x += i.width
        im.save(o + 'sheet.jpg', quality=88); print('->', o + 'sheet.jpg'); return
    nc = 5 if len(ims) > 8 else len(ims); nr = (len(ims) + nc - 1) // nc   # (a beast's ten views in two rows)
    im = Image.new('RGB', (nc * ims[0].width, nr * ims[0].height))
    for k, i in enumerate(ims): im.paste(i, ((k % nc) * ims[0].width, (k // nc) * ims[0].height))
    im.save(o + 'sheet.jpg', quality=88); print('->', o + 'sheet.jpg')


def main(a):
    step, rest = a[0], a[1:]
    if step == 'pack':
        run([sys.executable, os.path.join(HERE, 'pack.py')] + rest); return
    name = rest[0]; M = mobs()[name]
    if step == 'gen':
        beast = M.get('body') in ('beast', 'dragon', 'serpent', 'bird', 'spider', 'octopus', 'fish', 'bug', 'arachnid'); view = opt(rest, '--view', M.get('view', 'q'))
        prompt = (RECIPES[M['recipe']] if M.get('recipe') in RECIPES else BIRD if M.get('body') == 'bird' else SPIDER if M.get('body') == 'spider' else SERPENT_LINE if M.get('recipe') == 'line' else SERPENT if M.get('body') == 'serpent' else DRAGON2 if M.get('recipe') == 'dragon2' else DRAGON if M.get('body') == 'dragon' else BEAST).format(desc=M['desc'], view=VIEWS.get(view, view)) if beast else RECIPE.format(desc=M['desc'])
        cmd = [sys.executable, os.path.join(GEN, 'gen.py'), prompt, '--n', opt(rest, '--n', '4'), '--name', 'mob_' + name + ('_' + view if beast else ''), '--h', str(M.get('h', 1024)), '--w', str(M.get('w', 1024))]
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
        if M.get('body') == 'flipper':   # (RS-979: a flippered swimmer: fliprig.py runs in plain Python and starts Blender itself, for the read-out only - flipdump.py)
            run([sys.executable, os.path.join(HERE, 'fliprig.py'), name, '--redump', '--plot']); return
        if M.get('body') == 'arachnid':   # (RS-983: a scorpion, spider or crab: arachrig.py, plain Python as fliprig.py)
            run([sys.executable, os.path.join(HERE, 'arachrig.py'), name, '--redump', '--plot']); return
        os.makedirs(os.path.join(HERE, 'out'), exist_ok=True); log = os.path.join(HERE, 'out', name + '_log.txt')
        script = 'trig.py' if M.get('body') == 'octopus' else 'irig.py' if M.get('body') == 'bug' else 'mrig.py' if M.get('body') == 'mimic' else 'fishrig.py' if M.get('body') == 'fish' else 'frig.py' if M.get('body') == 'frog' else 'brig.py' if M.get('body') == 'bird' else 'arig.py' if M.get('body') == 'spider' else 'srig.py' if M.get('body') == 'serpent' else 'qrig.py' if M.get('body') in ('beast', 'dragon') else 'rig.py'   # (RS-966: a snake on its spine chain)   # (RS-962: a four-legged beast on the beast rig)
        if os.path.exists(log): os.remove(log)
        with open(os.path.join(HERE, 'out', name + '_blender.txt'), 'w') as f:
            subprocess.run([BLENDER, '-b', '--factory-startup', '-P', os.path.join(HERE, script), '--', name], stdout=f, stderr=subprocess.STDOUT)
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
