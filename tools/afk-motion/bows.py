"""Depthcrawl AFK - tools/afk-motion/bows.py: an archer's guard and shots out of a recorded archer (the CMU take 79_86, "shooting bow and arrow")
-> afk/art/motion/fight_<class>.js, which afk/src/fight3d.js and fight_bow3d.js play on the hero in a fight.

  python -P bows.py clips/fight_stalker.json [--root C:/Users/c0nan/Tools/anim/cmu/bvh] [--out ../../afk/art/motion]

The frame, the units and the body's channels (hp hq tq nq fl fr) are those of blows.py; seconds are the game's, the string let go at 0.
The bow, the string and the string hand are ONE thing, worked out in the game (fight_bow3d.js): the clip only says how far each stage of a shot is.
  rh re  the string hand's own way (chest's frame, arm lengths) while it is neither at the string nor at the quiver, the side of that elbow
  lh le  the bow's grip from the left shoulder in the fight's frame, while it is not aimed; the side of that elbow
  bq     the bow's turn while it is not aimed (+X the arrow's way, +Y the upper limb)
  bw     [aim: the bow on the line from the jaw to the foe, hold: the string hand at the nock, draw: 0 the string at rest .. 1 at the jaw,
          quiver: the string hand at the arrows' nocks, pull: how far it has drawn the arrow out (arm lengths), rock: the bow's nod after the shot (radians),
          slip: how far the string hand flies back past the jaw (arm lengths)]
Recipe:
  guard   {t: the take's moment its body is from, share: how much of the take's lean is kept, hip, yaw [hips, chest], bow [pitch, roll] of the chest, look [pitch, yaw, roll], feet, rh, re, lh, le, way (the arrow's), up (the upper limb's)}
  takes   [{name, from, to, grab: the arrow in the fingers, nock: it is on the string, free: the next shot may begin,
          parts  [{time [[game s, take s] ...], in, out, share [hips, chest]}] pieces of the take laid over the guard one after another
          hand   [[t, share] ...] how much of the string hand's free way is the recorded one's
          feet heel hip bend look  as in blows.py (look: degrees over where the head looks)
          bow    [[t, x, y, z] ...] metres the grip is moved from its place in the guard; way, up [[t, x, y, z] ...] the bow's own turn
          rh     [[t, x, y, z] ...] metres the string hand's free way is moved;  lelbow
          aim hold draw quiver pull rock slip  [[t, value] ...] each a monotone cubic}]
WHAT IS RECORDED: the turns of hips, chest and head, the string arm's way between quiver and bow, its elbow. MADE: the guard's bow arm, the steps, the time, and all that hangs on the bow."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from bvhanim import Bvh
from glbanim import qmul, qconj, qrot, qnorm, qslerp
from retarget import smooth, hermite
from blows import euler, unit, basis, oneside, bell, track, mix, upright, FPS, TOE, D2R, HERE

W = ('aim', 'hold', 'draw', 'quiver', 'pull', 'rock', 'slip')
def frame(x, y): x = unit(np.asarray(x, float)); y = np.asarray(y, float); return basis(unit(y - x * np.sum(x * y, -1, keepdims=True)), -x)


class Take:
    def __init__(self, path, fps):
        self.g = Bvh(path, fps); self.r = self.g.rest(); self.fr = self.g.sample('', 60); P = self.r['pos']; n = lambda a, b: float(np.linalg.norm(P[a][0] - P[b][0])); self.leg = n('thigh_r', 'calf_r') + n('calf_r', 'foot_r'); self.arm = n('upperarm_r', 'lowerarm_r') + n('lowerarm_r', 'hand_r') + 0.07
    def at(self, t):
        fr = self.fr; x = np.clip(np.atleast_1d(t) * 60, 0, len(fr['t']) - 1.001); i = np.floor(x).astype(int); u = (x - i)[:, None]; P = lambda k: fr['pos'][k][i] * (1 - u) + fr['pos'][k][i + 1] * u
        R = lambda k: qnorm(qmul(qslerp(fr['rot'][k][i], fr['rot'][k][i + 1], u), np.tile(qconj(self.r['rot'][k][0]), (len(x), 1)))); h, c, d = R('pelvis'), R('spine_03'), R('Head'); sh = P('upperarm_r'); el = P('lowerarm_r'); hd = P('hand_r'); fist = hd + unit(hd - el) * 0.07
        ax = unit(fist - sh); e = el - sh; e = unit(e - ax * np.sum(e * ax, -1, keepdims=True)); return dict(hq=h, cq=c, dq=d, rh=qrot(qconj(c), fist - sh), re=qrot(qconj(c), e))

def main():
    a = sys.argv[1:]; opt = lambda k, d: a[a.index(k) + 1] if k in a else d; rc = json.load(open(a[0], encoding='utf8')); out = opt('--out', os.path.join(HERE, '..', '..', 'afk', 'art', 'motion'))
    s = Take(os.path.join(opt('--root', 'C:/Users/c0nan/Tools/anim/cmu/bvh'), rc['file']), rc['fps']); leg, arm = s.leg, s.arm; G = rc['guard']; one = lambda v: np.array([v], float); g = s.at(G['t']); F0 = {k: np.array(G['feet'][k], float) for k in 'lr'}
    ey = lambda p, y, r: euler(*[np.array([float(x)]) for x in (p, y, r)])
    base = dict(hp=one(G['hip']), hq=qmul(ey(0, G['yaw'][0], 0), ey(*G.get('hips', [0, 0, 0]))), cq=qmul(ey(0, G['yaw'][1], 0), ey(G['bow'][0], 0, G['bow'][1])), look=ey(*G['look']), rh=one(G['rh']), re=unit(one(G['re'])), lh=one(G['lh']), le=unit(one(G['le'])), bq=frame(one(G['way']), one(G['up'])), bw=one([0, 1, 0, 0, 0, 0, 0]))
    takes = []
    def feet(tk, T):
        o = {}
        for k in 'lr':
            x, z, yaw = F0[k]; X = np.full(len(T), x); Z = np.full(len(T), z); Wy = np.full(len(T), yaw); Y = np.zeros(len(T))
            for t0, t1, nx, nz, nyaw, hi in tk.get('feet', {}).get(k, []):
                u = np.clip((T - t0) / (t1 - t0), 0, 1); e = u ** 3 * (10 - 15 * u + 6 * u * u); nx, nz, nyaw = F0[k][0] + nx, F0[k][1] + nz, F0[k][2] + nyaw
                X += (nx - x) * e; Z += (nz - z) * e; Wy += (nyaw - yaw) * e; Y += hi * (np.sin(np.pi * u ** 0.85) ** 1.6); x, z, yaw = nx, nz, nyaw
            pt = track(tk.get('heel', {}).get(k), T, 1)[:, 0] * D2R; yw = Wy * D2R; back = TOE * (1 - np.cos(pt)); o['f' + k] = np.stack([(X + back * np.sin(yw)) / leg, (Y + TOE * np.sin(np.maximum(0, pt))) / leg, (Z + back * np.cos(yw)) / leg, yw, pt], 1)
        return o
    def finish(name, T, ch, tk):
        n = len(T); O = dict(hp=ch['hp'] / leg, hq=ch['hq'], tq=qnorm(qmul(qconj(ch['hq']), ch['cq'])), nq=qnorm(qmul(qconj(ch['cq']), ch['look'])), rh=ch['rh'] / arm, re=ch['re'], lh=ch['lh'] / arm, le=ch['le'], bq=ch['bq'], bw=ch['bw'], **feet(tk, T)); q0 = takes[0]['ch'] if takes else None
        for k in ('hq', 'tq', 'nq', 'bq'):
            O[k] = oneside(O[k]); r = np.array(q0[k][:4]) if q0 else np.array([0, 0, 0, 1.0]); O[k] = O[k] if np.dot(O[k][0], r) >= 0 else -O[k]
        lever = dict(hp=leg, hq=0.5, tq=0.5, nq=0.3, fl=leg, fr=leg, rh=arm, re=0.12, lh=arm, le=0.12, bq=0.6, bw=0.3); keys = sorted(set([0, n - 1, int(np.argmin(np.abs(T)))]))
        while n > 1:
            e = np.zeros(n)
            for k in O: e = np.maximum(e, np.abs(hermite(T[keys], O[k][keys], T) - O[k]).max(1) * lever[k])
            q = int(np.argmax(e))
            if e[q] < 0.0045: break
            keys = sorted(set(keys + [q]))
        rnd = lambda x, d: [round(float(v), d) for v in np.asarray(x).ravel()]
        takes.append(dict(name=name, first=round(float(T[0]), 4), last=round(float(T[-1]), 4), free=tk.get('free', 0), kind=tk.get('kind', 'shot'), grab=tk.get('grab', 0), nock=tk.get('nock', 0), t=rnd(T[keys], 4), ch={k: rnd(O[k][keys], 5 if k in ('hq', 'tq', 'nq', 'bq') else 4) for k in O})); print('%-7s %.2f .. %.2f s, %d keys' % (name, T[0], T[-1], len(keys)))
    finish('guard', np.array([0, 1.0]), {k: np.repeat(v, 2, 0) for k, v in base.items()}, {'kind': 'guard'})
    for tk in rc['takes']:
        T = np.arange(int(round(tk['from'] * FPS)), int(round(tk['to'] * FPS)) + 1) / FPS; n = len(T); sg = tk.get('sm', 0.03); B = {k: np.repeat(v, n, 0) for k, v in base.items()}; ch = dict(B); rec = (B['rh'], B['re'])
        for p in tk['parts']:
            ct = track(p['time'], T, 1)[:, 0]; c = s.at(ct); w = smooth((T - p['in'][0]) / (p['in'][1] - p['in'][0])) * (1 - smooth((T - p['out'][0]) / (p['out'][1] - p['out'][0]))); sh = p.get('share', [1, 1, 1])
            ch['hq'] = mix(ch['hq'], c['hq'], w * sh[0], True); ch['cq'] = mix(ch['cq'], upright(c['cq'], p.get('lean', 1)), w * sh[1], True); ch['look'] = mix(ch['look'], c['dq'], w * p.get('head', 0), True); rec = (mix(rec[0], c['rh'], w), unit(mix(rec[1], c['re'], w)))
        ch['hq'] = bell(ch['hq'], sg, True); ch['cq'] = bell(qnorm(qmul(ch['cq'], euler(*track(tk.get('bend'), T, 3).T))), sg, True); ch['look'] = bell(qnorm(qmul(ch['look'], euler(*track(tk.get('look'), T, 3).T))), sg, True)
        ch['hp'] = B['hp'] + bell(track(tk.get('hip'), T, 3), sg); w = track(tk.get('hand', [[0, 1]]), T, 1)[:, 0]; ch['rh'] = bell(mix(B['rh'], rec[0], w) + track(tk.get('rh'), T, 3), sg); ch['re'] = unit(bell(mix(B['re'], rec[1], w) + track(tk.get('relbow'), T, 3), sg))
        ch['lh'] = B['lh'] + bell(track(tk.get('bow'), T, 3), sg); ch['le'] = unit(B['le'] + bell(track(tk.get('lelbow'), T, 3), sg)); X = unit(bell(track(tk['way'], T, 3), sg)) if 'way' in tk else np.tile(G['way'], (n, 1)); Y = unit(bell(track(tk['up'], T, 3), sg)) if 'up' in tk else np.tile(G['up'], (n, 1)); ch['bq'] = frame(X, Y)
        ch['bw'] = np.concatenate([track(tk.get(k) or [[0, base['bw'][0][i]]], T, 1) for i, k in enumerate(W)], 1); finish(tk['name'], T, ch, tk)
    data = dict(v=4, leg=round(leg, 4), arm=round(arm, 4), n={k: len(takes[0]['ch'][k]) // 2 for k in takes[0]['ch']}, takes=takes); p = os.path.join(out, rc['name'] + '.js')
    open(p, 'w', newline='\n').write('/* Depthcrawl AFK - afk/art/motion/%s.js: %s\n * Made by tools/afk-motion/bows.py from %s. Do not edit: change the recipe (tools/afk-motion/clips/%s.json) and run it again. */\n(window.AFKMotionData = window.AFKMotionData || {}).%s = %s;\n' % (rc['name'], rc['about'], rc['credit'], rc['name'], rc['name'], json.dumps(data, separators=(',', ':')))); print(p, os.path.getsize(p), 'bytes')

if __name__ == '__main__': main()
