"""Read a GLB's skeleton and animation clips with numpy only: world joint positions and rotations per frame.

  from glbanim import Glb;  g = Glb(path);  fr = g.sample('TreeChopping_Loop', fps=30)
  fr['t'] (n,), fr['pos'][name] (n,3), fr['rot'][name] (n,4 xyzw), world space, metres, glTF axes (+Y up).
  g.rest() gives the same for the bind pose (one frame).
The file is data: nothing in it is executed.
"""
import json, struct
import numpy as np

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def qmul(a, b):
    ax, ay, az, aw = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    bx, by, bz, bw = b[..., 0], b[..., 1], b[..., 2], b[..., 3]
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
                     aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)

def qconj(q): return q * np.array([-1, -1, -1, 1.0])

def qrot(q, v):
    u = q[..., :3]; w = q[..., 3:4]
    t = 2 * np.cross(u, v)
    return v + w * t + np.cross(u, t)

def qnorm(q): return q / np.linalg.norm(q, axis=-1, keepdims=True)

def qslerp(a, b, u):
    d = np.sum(a * b, -1, keepdims=True)
    b = np.where(d < 0, -b, b); d = np.abs(d)
    th = np.arccos(np.clip(d, -1, 1)); s = np.sin(th)
    small = s < 1e-5
    wa = np.where(small, 1 - u, np.sin((1 - u) * th) / np.where(small, 1, s))
    wb = np.where(small, u, np.sin(u * th) / np.where(small, 1, s))
    return qnorm(wa * a + wb * b)

class Glb:
    def __init__(self, path):
        b = open(path, 'rb').read()
        assert b[:4] == b'glTF', 'not a GLB'
        n = struct.unpack('<I', b[12:16])[0]
        self.js = json.loads(b[20:20 + n]); self.bin = b[20 + n + 8:]
        self.nodes = self.js['nodes']
        self.par = {}
        for i, nd in enumerate(self.nodes):
            for c in nd.get('children', []): self.par[c] = i
        self.name = {nd.get('name', str(i)): i for i, nd in enumerate(self.nodes)}
        # parents before children
        self.order = []
        def walk(i):
            self.order.append(i)
            for c in self.nodes[i].get('children', []): walk(c)
        for i in range(len(self.nodes)):
            if i not in self.par: walk(i)
        self.clips = {a['name']: a for a in self.js.get('animations', [])}

    def acc(self, i):
        a = self.js['accessors'][i]; bv = self.js['bufferViews'][a['bufferView']]
        dt = np.dtype(CT[a['componentType']]); nc = NC[a['type']]
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0); st = bv.get('byteStride')
        if st and st != dt.itemsize * nc:
            raw = np.frombuffer(self.bin, np.uint8, st * a['count'], off).reshape(a['count'], st)[:, :dt.itemsize * nc]
            arr = np.frombuffer(raw.tobytes(), dt).reshape(a['count'], nc)
        else:
            arr = np.frombuffer(self.bin, dt, a['count'] * nc, off).reshape(a['count'], nc)
        return arr.astype(np.float64)

    def _local(self, n):
        T = np.zeros((len(self.nodes), n, 3)); R = np.zeros((len(self.nodes), n, 4)); R[..., 3] = 1; S = np.ones((len(self.nodes), n, 3))
        for i, nd in enumerate(self.nodes):
            if 'translation' in nd: T[i] = nd['translation']
            if 'rotation' in nd: R[i] = nd['rotation']
            if 'scale' in nd: S[i] = nd['scale']
        return T, R, S

    def _world(self, T, R, S, t):
        n = T.shape[1]
        WP = np.zeros_like(T); WR = np.zeros_like(R); WS = np.ones_like(S)
        for i in self.order:
            p = self.par.get(i)
            if p is None: WP[i], WR[i], WS[i] = T[i], qnorm(R[i]), S[i]
            else:
                WP[i] = WP[p] + qrot(WR[p], T[i] * WS[p]); WR[i] = qnorm(qmul(WR[p], qnorm(R[i]))); WS[i] = WS[p] * S[i]
        return {'t': t, 'pos': {k: WP[i] for k, i in self.name.items()}, 'rot': {k: WR[i] for k, i in self.name.items()}}

    def rest(self):
        T, R, S = self._local(1)
        return self._world(T, R, S, np.zeros(1))

    def length(self, clip):
        a = self.clips[clip]
        return max(self.js['accessors'][s['input']]['max'][0] for s in a['samplers'])

    def sample(self, clip, fps=30):
        a = self.clips[clip]; L = self.length(clip)
        n = int(round(L * fps)) + 1; t = np.arange(n) / fps
        T, R, S = self._local(n)
        for ch in a['channels']:
            sm = a['samplers'][ch['sampler']]; node = ch['target'].get('node'); path = ch['target']['path']
            if node is None or path == 'weights': continue
            ti = self.acc(sm['input'])[:, 0]; v = self.acc(sm['output'])
            if sm.get('interpolation') == 'CUBICSPLINE': v = v[1::3]
            if len(ti) == 1: idx = np.zeros(n, int); u = np.zeros((n, 1))
            else:
                idx = np.clip(np.searchsorted(ti, t, 'right') - 1, 0, len(ti) - 2)
                u = np.clip((t - ti[idx]) / np.maximum(1e-9, ti[idx + 1] - ti[idx]), 0, 1)[:, None]
                if sm.get('interpolation') == 'STEP': u = np.zeros_like(u)
            a0 = v[idx]; a1 = v[np.minimum(idx + 1, len(ti) - 1)]
            if path == 'rotation': R[node] = qslerp(qnorm(a0), qnorm(a1), u)
            elif path == 'translation': T[node] = a0 + (a1 - a0) * u
            elif path == 'scale': S[node] = a0 + (a1 - a0) * u
        return self._world(T, R, S, t)
