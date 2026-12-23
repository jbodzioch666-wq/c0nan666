"""python rescale.py <name>_rig.json factor : a finished rig (stage3's form) made smaller or larger about the ground's middle, points and joints alike (a small people's body, made at a man's 1.75 m)."""
import sys, json
f, k = sys.argv[1], float(sys.argv[2]); R = json.load(open(f)); s = lambda v: [round(x * k, 5) for x in v]; R['pos'] = [s(p) for p in R['pos']]; R['joints'] = {q: s(v) for q, v in R['joints'].items()}; json.dump(R, open(f, 'w'))
