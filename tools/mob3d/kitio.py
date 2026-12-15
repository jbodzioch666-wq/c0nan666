"""Read and write a rigged kit (out/<name>.json) as numpy arrays, for the post-processing stages (wingrig.py) and their plots (wdbg.py).

  K = kitio.load(name): K.P (n, 3) points in the game's frame (x to its left side +, y up, z forward, units of its height), K.T (m, 3)
  triangles, K.J / K.W (n, 4) bone numbers and weights (0-255), K.C (n, 3) colours 0-255, K.K (n,) paint class, K.bones, K.rig, K.d
  kitio.save(K): written back in the same packed form (the box lo/hi refitted), extra per-point planes (fu, fw) are refused
"""
import base64, json, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))


class Kit: pass


def load(name, path=None):
    K = Kit(); K.name = name; K.f = path or os.path.join(HERE, 'out', name + '.json'); K.d = d = json.load(open(K.f)); S = d['skin']
    q = np.frombuffer(base64.b64decode(S['p']), dtype='<u2').reshape(-1, 3).astype(float) / 65535
    K.P = np.array(S['lo']) + q * (np.array(S['hi']) - np.array(S['lo']))
    K.T = np.frombuffer(base64.b64decode(S['i']), dtype='<u2').reshape(-1, 3).astype(int)
    K.J = np.frombuffer(base64.b64decode(S['j']), dtype=np.uint8).reshape(-1, 4).astype(int)
    K.W = np.frombuffer(base64.b64decode(S['w']), dtype=np.uint8).reshape(-1, 4).astype(int)
    K.C = np.frombuffer(base64.b64decode(S['c']), dtype=np.uint8).reshape(-1, 3).astype(int)
    K.K = np.frombuffer(base64.b64decode(S['k']), dtype=np.uint8).astype(int) if 'k' in S else np.ones(len(K.P), int)
    K.bones = S['bones']; K.rig = d['rig']
    return K


def save(K, path=None):
    S = K.d['skin']; assert 'fu' not in S, 'a kit with a face texture: its planes are not carried'
    P = np.asarray(K.P, float); assert len(P) < 65536
    lo, hi = P.min(0), P.max(0); q = np.round((P - lo) / np.where(hi - lo > 0, hi - lo, 1) * 65535).astype('<u2')
    W = np.clip(np.asarray(K.W), 0, 255).astype(int)
    for i in np.nonzero(W.sum(1) != 255)[0]: W[i, int(np.argmax(W[i]))] += 255 - W[i].sum()
    e = lambda b: base64.b64encode(b).decode()
    S['lo'] = [round(float(x), 5) for x in lo]; S['hi'] = [round(float(x), 5) for x in hi]; S['p'] = e(q.tobytes())
    S['i'] = e(np.asarray(K.T).astype('<u2').tobytes()); S['j'] = e(np.asarray(K.J).astype(np.uint8).tobytes()); S['w'] = e(W.astype(np.uint8).tobytes())
    S['c'] = e(np.clip(np.asarray(K.C), 0, 255).astype(np.uint8).tobytes()); S['k'] = e(np.asarray(K.K).astype(np.uint8).tobytes())
    json.dump(K.d, open(path or K.f, 'w'), separators=(',', ':'))


def lead(K):
    return K.J[np.arange(len(K.J)), K.W.argmax(1)]


def neighbours(n, T):
    NB = [set() for _ in range(n)]
    for a, b, c in T: NB[a].update((b, c)); NB[b].update((a, c)); NB[c].update((a, b))
    return [np.fromiter(s, int, len(s)) for s in NB]
