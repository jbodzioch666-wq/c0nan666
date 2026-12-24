"""Read a BVH take (numpy only) through the same calls as glbanim.Glb: world joint positions and turns per frame.

  from bvhanim import Bvh;  g = Bvh(path, fps=60);  fr = g.sample('', 60);  g.rest()

Made for the Carnegie Mellon takes in Bruce Hahne's BVH conversion (joint names of MotionBuilder):
  - its frame 0 is an added T pose (the rest pose here), the take itself is frames 1 ..;
  - its "Frame Time" says 120 a second for every file, but CMU's own pages list subjects 62, 79 and 80 at 60: the recipe's `fps`
    is what counts, never the file's (at 120 every stroke plays twice too fast);
  - lengths are inches / 0.45: x 0.056444 is metres (CMU's FAQ).
`names` renames its joints to the ones retarget.py asks for. The hand bone's own way is given by the first finger joint (the finger base lies on the wrist itself).
The file is data: parsed as text, nothing in it is executed.
"""
import numpy as np
from glbanim import qmul, qrot, qnorm, qslerp

SCALE = 0.0254 / 0.45
NAMES = {'Hips': 'pelvis', 'LowerBack': 'spine_01', 'Spine': 'spine_02', 'Spine1': 'spine_03', 'Neck': 'neck_01', 'Head': 'Head'}
for S, s in (('Left', 'l'), ('Right', 'r')):
    NAMES.update({S + 'Shoulder': 'clavicle_' + s, S + 'Arm': 'upperarm_' + s, S + 'ForeArm': 'lowerarm_' + s, S + 'Hand': 'hand_' + s, S + 'HandIndex1': 'finger_' + s,
                  S + 'UpLeg': 'thigh_' + s, S + 'Leg': 'calf_' + s, S + 'Foot': 'foot_' + s, S + 'ToeBase': 'ball_' + s})
AX = {'X': 0, 'Y': 1, 'Z': 2}

class Bvh:
    def __init__(self, path, fps=60, scale=SCALE):
        tok = open(path, 'r', encoding='latin-1').read().split()
        self.fps = float(fps); self.off = []; self.par = []; self.chan = []; self.jn = []
        i = 0; stack = []; end = False; nc = 0
        while tok[i] != 'MOTION':
            w = tok[i]
            if w in ('ROOT', 'JOINT'):
                self.jn.append(tok[i + 1]); self.par.append(stack[-1] if stack else -1); self.off.append(np.zeros(3)); self.chan.append([]); cur = len(self.jn) - 1; i += 2
            elif w == 'End': cur = None; end = True; i += 2
            elif w == '{': stack.append(cur if not end else -9); i += 1
            elif w == '}': stack.pop(); end = False; i += 1
            elif w == 'OFFSET':
                if not end: self.off[cur] = np.array([float(x) for x in tok[i + 1:i + 4]]) * scale
                i += 4
            elif w == 'CHANNELS':
                n = int(tok[i + 1]); self.chan[cur] = [(nc + k, tok[i + 2 + k]) for k in range(n)]; nc += n; i += 2 + n
            else: i += 1
        n = int(tok[i + 2]); a = np.array(tok[i + 6:i + 6 + n * nc], float).reshape(n, nc)
        self.data = a; self.n = n - 1; self.scale = scale; self.clips = {'': None}
        self.world = self._fk(a)

    def _fk(self, a):
        n = len(a); pos = {}; rot = {}; P = []; R = []
        for j, nm in enumerate(self.jn):
            t = np.tile(self.off[j], (n, 1)); q = np.zeros((n, 4)); q[:, 3] = 1
            for c, kind in self.chan[j]:
                if kind.endswith('position'): t[:, AX[kind[0]]] += a[:, c] * self.scale
                else:
                    h = np.radians(a[:, c]) / 2; r = np.zeros((n, 4)); r[:, 3] = np.cos(h); r[:, AX[kind[0]]] = np.sin(h); q = qmul(q, r)
            p = self.par[j]
            if p < 0: P.append(t); R.append(qnorm(q))
            else: P.append(P[p] + qrot(R[p], t)); R.append(qnorm(qmul(R[p], q)))
            k = NAMES.get(nm, nm); pos[k] = P[-1]; rot[k] = R[-1]
        return {'pos': pos, 'rot': rot}

    def rest(self):
        """the T pose of frame 0, its hips over the origin and its feet on the ground as in the take"""
        w = self.world; p0 = w['pos']['pelvis'][:1] * np.array([1, 0, 1.0])
        lo = min(w['pos']['ball_l'][0, 1], w['pos']['ball_r'][0, 1])
        d = p0 + np.array([[0, lo - 0.02, 0]])
        return {'t': np.zeros(1), 'pos': {k: v[:1] - d for k, v in w['pos'].items()}, 'rot': {k: v[:1] for k, v in w['rot'].items()}}

    def length(self, clip=''): return (self.n - 1) / self.fps

    def sample(self, clip='', fps=60):
        n = int(round(self.length() * fps)) + 1; t = np.arange(n) / fps; x = np.clip(t * self.fps, 0, self.n - 1)
        i = np.clip(np.floor(x).astype(int), 0, self.n - 2); u = (x - i)[:, None]; w = self.world
        return {'t': t, 'pos': {k: v[1 + i] + (v[2 + i] - v[1 + i]) * u for k, v in w['pos'].items()},
                'rot': {k: qslerp(v[1 + i], v[2 + i], u) for k, v in w['rot'].items()}}
