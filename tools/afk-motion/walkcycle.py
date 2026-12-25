"""A walk cycle out of recorded walks, for afk/src/walk3d.js.

  python -P tools/afk-motion/walkcycle.py tools/afk-motion/clips/walk.json      writes afk/art/motion/walk.js

The recipe: dir and takes [{name, file}] (CMU takes in Bruce Hahne's BVH conversion), fps (subjects 07, 08, 16, 35: 120), keys a cycle, even: how much
of the difference between the left and the right half of the cycle is taken out (1: the same step on both sides). All whole cycles of a
take are averaged. The clip's time is the PHASE of the cycle: 0 the left heel comes down, 0.5 the right one, 1 the left one again.

Channels (f: the frame of the way he goes, +Z ahead, +X his left, +Y up; free of sizes: lengths in leg lengths, hip joint to ankle):
  hp [x, y, z]   the pelvis: from side to side over the feet, up and down from standing, ahead of and behind an even pace
  hr / tr / nr [pitch, yaw, roll]   the turn of pelvis, chest and head against f, radians (pitch > 0 bows forward, yaw > 0 to his left, roll > 0 to
                 his right side down); chest and head less their mean yaw, so he looks where he goes
  pl / pr [1]    the foot's pitch, radians: > 0 the heel up, < 0 the toes up; 0 flat on the ground
  sl / sr [2]    the foot in the air: how far of its way it is (0 .. 1: 0 before it leaves, 1 from the heel strike on), and how much higher the ankle goes
                 than on the straight way from toe-off to heel strike
  al / ar [3]    the arm against the chest: the upper arm's swing forward, its lift to the side, the elbow's bend, radians
Beside them: off (the phase of the left toe-off), step (a step's length in legs), pace (legs a second), mid (how far the pelvis is ahead of the
middle between the two planted ankles, both on the ground, in legs)."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from bvhanim import Bvh
from glbanim import qmul, qconj, qrot

MIR = {'hp': [-1, 1, 1], 'hr': [1, -1, -1], 'tr': [1, -1, -1], 'nr': [1, -1, -1]}
PAIR = [('pl', 'pr'), ('sl', 'sr'), ('al', 'ar')]

def euler(q):   # q = Ry(yaw) Rx(pitch) Rz(roll): the turn's three angles
    z = qrot(q, np.tile([0, 0, 1.0], (len(q), 1))); x = qrot(q, np.tile([1.0, 0, 0], (len(q), 1))); y = qrot(q, np.tile([0, 1.0, 0], (len(q), 1)))
    return np.stack([-np.arcsin(np.clip(z[:, 1], -1, 1)), np.unwrap(np.arctan2(z[:, 0], z[:, 2])), np.arctan2(x[:, 1], y[:, 1])], 1)

def smooth(a, s):   # gaussian over frames
    r = int(3 * s) + 1; k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum(); p = np.pad(a, [(r, r)] + [(0, 0)] * (a.ndim - 1), mode='edge')
    return np.apply_along_axis(lambda c: np.convolve(c, k, 'valid'), 0, p)

def cycle(path, fps, K):
    g = Bvh(path, fps=fps); R = g.rest(); W = {k: v[1:] for k, v in g.world['pos'].items()}; Q = {k: v[1:] for k, v in g.world['rot'].items()}
    n = len(W['pelvis']); mid = 0.5 * (W['thigh_l'] + W['thigh_r'])
    leg = np.mean([np.linalg.norm(R['pos']['thigh_' + s][0] - R['pos']['calf_' + s][0]) + np.linalg.norm(R['pos']['calf_' + s][0] - R['pos']['foot_' + s][0]) for s in 'lr'])
    d = mid[-30] - mid[30]; yaw = np.arctan2(d[0], d[2]); f = np.array([np.sin(yaw), 0, np.cos(yaw)]); left = np.array([np.cos(yaw), 0, -np.sin(yaw)])
    qf = np.array([[0, np.sin(yaw / 2), 0, np.cos(yaw / 2)]]); turn = lambda k: qmul(np.repeat(qconj(qf), n, 0), qmul(Q[k], np.repeat(qconj(R['rot'][k]), n, 0)))
    ahead = lambda p: p @ f; side = lambda p: p @ left
    hs = {}
    for s in 'lr':
        a = ahead(W['foot_' + s] - mid); w = int(0.17 * fps); hs[s] = [i for i in range(w, n - w) if a[i] == a[i - w:i + w + 1].max() and a[i] > 0.15]
    acc = None; m = 0; info = []; mids = []
    for c0, c1 in zip(hs['l'][:-1], hs['l'][1:]):
        T = c1 - c0; t = np.arange(c0, c1 + 1); ph = (t - c0) / T; ch = {}
        A = ahead(mid)[t]; v = (A[-1] - A[0]) / T
        ch['hp'] = np.stack([side(mid)[t] - np.linspace(side(mid)[c0], side(mid)[c1], T + 1), mid[t, 1], A - A[0] - v * (t - c0)], 1) / leg
        for nm, k in (('hr', 'pelvis'), ('tr', 'spine_03'), ('nr', 'Head')): ch[nm] = smooth(euler(turn(k)), 1.5)[t]
        for s in 'lr':
            u = W['ball_' + s] - W['foot_' + s]; pit = -np.arcsin(np.clip(u[:, 1] / np.linalg.norm(u, axis=1), -1, 1)); pit = smooth(pit, 1.0)
            # flat: what the pitch is in the middle of this foot's stance
            k0 = c0 if s == 'l' else min(hs['r'], key=lambda i: abs(i - (c0 + T // 2))); flat = np.median(pit[k0 + int(0.17 * T):k0 + int(0.27 * T)]); ch['p' + s] = (pit[t] - flat)[:, None]
            # in the air: from the toe's own start to the heel strike
            toe = ahead(W['ball_' + s]); sp = np.gradient(smooth(toe, 1.0)) * fps; ks = [i for i in hs[s] if i > k0 + 10]; st = ks[0] if ks else k0 + T
            off = next(i for i in range(k0 + int(0.4 * T), n) if sp[i] > 0.55); a = ahead(W['foot_' + s]); y = W['foot_' + s][:, 1]; o = np.arange(n); u = np.clip((o - off) / (st - off), 0, 1)
            j = np.clip(o, off, st); j = np.clip(j, 0, n - 1); go = (a[j] - a[off]) / (a[min(st, n - 1)] - a[off]); up = (y[j] - (y[off] + (y[min(st, n - 1)] - y[off]) * go)) / leg
            pic = np.stack([go, np.maximum(0, up)], 1); far = o < off - 0.28 * T; pic[far] = [1, 0]   # (on the ground since the last heel strike: there, until long before it leaves)
            # (as phases of this foot's own cycle, put where they belong in the left's)
            own = ((ph - (0 if s == 'l' else 0.5)) % 1.0); idx = k0 + own * T; idx = np.where(own * T + k0 > st, st, idx); ch['s' + s] = np.stack([np.interp(idx, o, pic[:, q]) for q in (0, 1)], 1)
            info.append((off - k0) / T)
            # the arm against the chest
            up_ = W['lowerarm_' + s] - W['upperarm_' + s]; lo = W['hand_' + s] - W['lowerarm_' + s]; qc = qmul(Q['spine_03'], np.repeat(qconj(R['rot']['spine_03']), n, 0))
            a1 = qrot(qconj(qc), up_); a1 /= np.linalg.norm(a1, axis=1, keepdims=True); a2 = qrot(qconj(qc), lo); a2 /= np.linalg.norm(a2, axis=1, keepdims=True)
            sg = 1 if s == 'l' else -1
            ch['a' + s] = smooth(np.stack([np.arctan2(a1[:, 2], -a1[:, 1]), np.arctan2(sg * a1[:, 0], np.hypot(a1[:, 1], a1[:, 2])), np.arccos(np.clip((a1 * a2).sum(1), -1, 1))], 1), 1.5)[t]
        x = np.arange(K) / K; c = {k: np.stack([np.interp(x, ph, v_[:, i]) for i in range(v_.shape[1])], 1) for k, v_ in ch.items()}
        # (closed: what the last frame lacks of the first is dealt out over the cycle)
        for k in c:
            if k[0] != 's' and k != 'pr': c[k] -= np.outer(x - 0.5, ch[k][-1] - ch[k][0])
        # (where the pelvis is between the two feet, both on the ground: half way from this heel strike to the other foot's toe-off)
        i0 = int(c0 + (np.mean(info) - 0.5) / 2 * T); r0 = hs['r'][np.argmin([abs(i - (c0 - T // 2)) for i in hs['r']])] if hs['r'][0] < c0 else None
        if r0 is not None: k9 = r0 + int(0.22 * T); mids.append((ahead(mid)[i0] - 0.5 * (ahead(W['foot_l'])[c0 + int(0.15 * T)] + ahead(W['foot_r'])[k9])) / leg)
        acc = c if acc is None else {k: acc[k] + c[k] for k in c}; m += 1; pace = v * fps / leg; stp = v * T / 2 / leg
    c = {k: v / m for k, v in acc.items()}
    h0 = R['pos']['thigh_l'][0, 1] - min(R['pos']['ball_l'][0, 1], R['pos']['ball_r'][0, 1]) + 0.0
    lo = min(W['ball_l'][:, 1].min(), W['ball_r'][:, 1].min()); c['hp'][:, 1] -= (h0 + lo) / leg
    c['hp'][:, 0] -= c['hp'][:, 0].mean(); c['hp'][:, 2] -= c['hp'][:, 2].mean()
    for k in ('hr', 'tr', 'nr'): c[k][:, 1:] -= c[k][:, 1:].mean(0)
    return c, {'off': float(np.mean(info)), 'pace': float(pace), 'step': float(stp), 'mid': float(np.mean(mids)) if mids else 0.0, 'cycles': m, 'leg': float(leg)}

def evened(c, e, K):
    h = K // 2; o = {}
    for k, s in MIR.items(): o[k] = c[k] * (1 - e / 2) + np.roll(c[k], h, 0) * np.array(s) * e / 2
    for a, b in PAIR: o[a] = c[a] * (1 - e / 2) + np.roll(c[b], h, 0) * e / 2; o[b] = c[b] * (1 - e / 2) + np.roll(c[a], h, 0) * e / 2
    return o

def main():
    J = json.load(open(sys.argv[1])); K = J['keys']; out = []
    for q in J['takes']:
        c, m = cycle(os.path.join(J['dir'], q['file']), J['fps'], K); c = evened(c, J.get('even', 1), K); r = 2
        idx = np.arange(-r, K + r + 1) % K; t = [round(i / K, 5) for i in range(-r, K + r + 1)]
        ch = {k: [round(float(x), 4) for x in v[idx].reshape(-1)] for k, v in c.items()}
        out.append({'name': q['name'], 'off': round(m['off'], 3), 'step': round(m['step'], 3), 'pace': round(m['pace'], 3), 'mid': round(m['mid'], 3), 't': t, 'ch': ch}); n = {k: v.shape[1] for k, v in c.items()}
        print(q['name'], q['file'], {k: round(v, 3) for k, v in m.items()})
        for k, v in c.items(): print('  %s' % k, ' '.join('%.3f..%.3f' % (v[:, i].min(), v[:, i].max()) for i in range(v.shape[1])))
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'afk', 'art', 'motion', J['name'] + '.js')
    src = ', '.join(q['file'][:-4] for q in J['takes'])
    with open(root, 'w', encoding='utf-8', newline='\n') as f:
        f.write('/* Depthcrawl AFK - recorded walk, made by tools/afk-motion/walkcycle.py from takes %s of the CMU Motion Capture Database\n' % src)
        f.write(' * (mocap.cs.cmu.edu; funded by NSF EIA-0196217). Not to be sold or handed out as motion data. See CREDITS.md. */\n')
        f.write('(window.AFKMotionData = window.AFKMotionData || {}).%s = ' % J['name'] + json.dumps({'v': 3, 'kind': 'cycle', 'n': n, 'takes': out}, separators=(',', ':')) + ';\n')
    print(os.path.getsize(root), 'bytes')

if __name__ == '__main__': main()
