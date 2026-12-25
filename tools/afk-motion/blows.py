"""Depthcrawl AFK - tools/afk-motion/blows.py: a class's fighting guard, blows and shield bash out of recorded (key-framed, CC0) sword clips
-> afk/art/motion/fight_<class>.js, which afk/src/fight3d.js plays on the hero in a fight.

  python -P blows.py clips/fight_warden.json [--root C:/Users/c0nan/Tools/anim/quaternius] [--out ../../afk/art/motion] [--sheet DIR]

(swords.py draws a raw clip with its blade: to choose one and find its times.) `--sheet DIR` draws every take as made: stick figures with blade and
shield from the game's side (the foe to the right), from the foe's side and from above, over the tip's speed.
The frame of all of it is the FIGHT'S: +Z to the foe, +Y up, +X the hero's left; fight3d.js turns it to where the foe stands. Seconds are the game's,
round the impact at 0; `far` how far before the hero the blow lands, `go` how much of it the hips' way is (leg lengths): fight3d.js makes the steps longer or
shorter to the foe. Channels, free of any body's sizes (leg lengths, arm lengths = shoulder to fist):
  hp the hips' place over the middle between the feet of the guard (y: from their standing height), hq their turn, tq the chest's from the hips, nq the
  head's from the chest; fl fr the ankles [x, y over standing, z, yaw, pitch]; rh the right fist from its shoulder in the chest's frame, re the side
  of that elbow (same frame); bq the sword's turn (+Y the blade, -X its leading edge);
  lh the left fist from its shoulder in the fight's frame, le the side of that elbow (same frame), sn where the shield faces
Recipe:
  weapon  [tip, butt] metres from the fist to both ends of what he holds (a man of 1.75 m; the sword's 0.95 and 0.1 when absent): only for the numbers and `--sheet`
  guard   {file, clip, t: the clip's moment the body is taken from; hip [x, y, z], yaw, feet {l, r: [x, z, yaw degrees]} metres and degrees over it;
          chest / head [pitch, yaw, roll] degrees further; rh, re, blade, edge, lh, le, sn: the arms (metres; rh in the chest's frame)}
  takes   [{name, file, clip,
          time   [[game s, clip s] ...] (a monotone cubic),
          in, out  [from, to] game seconds: the guard goes over into the clip, and the clip into the guard (they may lie apart for the arm: armin, armout)
          sm     seconds of the bell every turn and path is smoothed with (the clips hold 30 poses a second, a blow four or five of them)
          feet   {l, r: [[lift, land, x, z, yaw, height] ...]} steps from the guard's place (metres): a foot stands still between its steps
          heel   {l, r: [[t, degrees] ...]} the heel up over the ball of the foot
          hip    [[t, x, y, z] ...] the hips' way over the guard's (metres; the clip's own lunges are deeper than plate allows)
          share  how much of the clip's turns of hips, chest and head is taken over the guard's (1)
          lean   how much of the clip's bow and tilt of the chest is kept (1; a hero in plate does not fold up)
          bend   [[t, pitch, yaw, roll] ...] degrees the chest is turned further
          fist   [[t, x, y, z] ...] metres the right fist is moved (chest's frame);  tip [[t, x, y, z] ...] the blade drawn that way (0.. 1 long)
          elbow  [[t, degrees] ...] the right elbow swung further about the line from shoulder to fist;  lelbow [[t, x, y, z] ...] the left one's side
          blade  [[t, share, x, y, z] ...] the blade's own way given, that share of it
          edges  [[t, share, x, y, z] ...] the same for its leading edge (a clip may cock the sword back to front and roll it round in the blow)
          (a recipe's own "len": the weapon from fist to end, metres (0.95, a sword); "body": {leg, arm, blade}: this hero's own lengths in the scene, for `far`)
          shield [[t, x, y, z, nx, ny, nz] ...] metres and turn the shield is moved from its place in the guard
          shk    how much the shield goes with the left shoulder's own travel (1: rigid with it, 0: it keeps its place before the hips)
          made: true  no blade or fist from the clip at all: guard's arms with `fist` and `blade` over them}]
WHAT IS RECORDED: the turns of hips, chest and head, the fist's and blade's way in the blow, the elbow. WHAT IS MADE: the guard's arms, the shield's
arm all through, the steps, the hips' travel, the time, and the edge turned to lead along the blade's own way."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from glbanim import Glb, qmul, qconj, qrot, qnorm, qslerp
from retarget import pchip, smooth, hermite
from swords import blade as blade_of
import blades   # (a weapon in both hands, a blade in each: `two`, `twin` in the guard)

HERE = os.path.dirname(os.path.abspath(__file__)); FPS = 240; FIST = 0.09; TOE = 0.13; HELD = [0.95, 0.1]
D2R = np.pi / 180
def euler(p, y, r):
    """turned by r about z, p about x, then y about +Y (degrees; pitch > 0 bows forward, yaw > 0 to the left)"""
    p, y, r = [np.asarray(a, float) * D2R / 2 for a in (p, y, r)]; z = np.zeros_like(p + y + r); c = lambda a: np.cos(a) + z; s = lambda a: np.sin(a) + z
    qx = np.stack([s(p), z, z, c(p)], -1); qy = np.stack([z, s(y), z, c(y)], -1); qz = np.stack([z, z, s(r), c(r)], -1); return qmul(qy, qmul(qx, qz))
def unit(v): return v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))
def basis(y, e):
    """the sword's turn from its blade's way y and its leading edge's way e (-X)"""
    y = unit(y); x = -e; x = unit(x - y * np.sum(x * y, -1, keepdims=True)); z = np.cross(x, y); m = np.stack([x, y, z], -1)
    w = np.sqrt(np.maximum(0, 1 + m[..., 0, 0] + m[..., 1, 1] + m[..., 2, 2])) / 2; a = np.sqrt(np.maximum(0, 1 + m[..., 0, 0] - m[..., 1, 1] - m[..., 2, 2])) / 2
    b = np.sqrt(np.maximum(0, 1 - m[..., 0, 0] + m[..., 1, 1] - m[..., 2, 2])) / 2; c = np.sqrt(np.maximum(0, 1 - m[..., 0, 0] - m[..., 1, 1] + m[..., 2, 2])) / 2
    q = np.stack([np.copysign(a, m[..., 2, 1] - m[..., 1, 2]), np.copysign(b, m[..., 0, 2] - m[..., 2, 0]), np.copysign(c, m[..., 1, 0] - m[..., 0, 1]), w], -1); return qnorm(q)
def oneside(q):
    q = q.copy()
    for i in range(1, len(q)):
        if np.dot(q[i], q[i - 1]) < 0: q[i] = -q[i]
    return q
def bell(a, sg, quat=False):
    if sg <= 0: return a
    if quat: a = oneside(a)
    n = int(sg * FPS * 3.2); k = np.exp(-0.5 * (np.arange(-n, n + 1) / (sg * FPS)) ** 2); k /= k.sum(); p = np.pad(a, ((n, n), (0, 0)), 'edge')
    o = np.stack([np.convolve(p[:, c], k, 'valid') for c in range(a.shape[1])], 1); return qnorm(o) if quat else o
def track(K, T, w):
    if not K: return np.zeros((len(T), w))
    K = np.array(K, float); return np.stack([pchip(K[:, 0], K[:, c + 1], np.clip(T, K[0, 0], K[-1, 0])) if len(K) > 1 else np.full(len(T), K[0, c + 1]) for c in range(w)], 1)
def mix(a, b, w, quat=False): w = w[:, None]; return qslerp(a, b, w) if quat else a + (b - a) * w

def upright(q, k):
    """a turn whose lean out of the upright is only k of what it is; which way it faces stays"""
    u = qrot(q, np.tile([0, 1.0, 0], (len(q), 1))); s = qnorm(np.stack([u[:, 2], 0 * u[:, 0], -u[:, 0], 1 + u[:, 1]], 1)); return qnorm(qmul(qslerp(np.tile([0, 0, 0, 1.0], (len(q), 1)), s, k), qmul(qconj(s), q)))

ARM0 = unit(np.array([[-0.2, -0.6, 0.75]]))[0]
def swivel(rh, re):
    """which way round the line from shoulder to fist the elbow stands, as an angle from a direction carried along with that line without a twist"""
    ax = unit(rh); n = len(ax); c = np.cross(np.tile(ARM0, (n, 1)), ax); q = qnorm(np.concatenate([c, 1 + (ax @ ARM0)[:, None]], 1)); r = qrot(q, np.tile(unit(np.cross([0, 1.0, 0], ARM0)[None])[0], (n, 1))); u = np.cross(ax, r); return ax, r, u
def elbow_angle(rh, re): ax, r, u = swivel(rh, re); return np.unwrap(np.arctan2(np.sum(re * u, 1), np.sum(re * r, 1)))
def elbow_way(rh, a): ax, r, u = swivel(rh, None); return r * np.cos(a)[:, None] + u * np.sin(a)[:, None]

class Src:
    def __init__(self, path):
        self.g = Glb(path); self.r = self.g.rest(); self.bl = blade_of(self.g); self.c = {}
        P = self.r['pos']; n = lambda a, b: float(np.linalg.norm(P[a][0] - P[b][0])); self.leg = n('thigh_r', 'calf_r') + n('calf_r', 'foot_r'); self.arm = n('upperarm_r', 'lowerarm_r') + n('lowerarm_r', 'hand_r') + FIST
        self.hipy = P['pelvis'][0][1]; self.up = n('upperarm_r', 'lowerarm_r')
    def at(self, clip, t):
        fr = self.c.get(clip) or self.c.setdefault(clip, self.g.sample(clip, 60)); x = np.clip(np.atleast_1d(t) * 60, 0, len(fr['t']) - 1.001); i = np.floor(x).astype(int); u = (x - i)[:, None]
        P = lambda k: fr['pos'][k][i] * (1 - u) + fr['pos'][k][i + 1] * u; Q = lambda k: qslerp(fr['rot'][k][i], fr['rot'][k][i + 1], u); R = lambda k: qnorm(qmul(Q(k), np.tile(qconj(self.r['rot'][k][0]), (len(x), 1))))
        h, c, d = R('pelvis'), R('spine_03'), R('Head'); one = np.ones((len(x), 1)); rp = self.r['pos']; hr = Q('hand_r')
        sh = P('spine_03') + qrot(c, one * (rp['upperarm_r'][0] - rp['spine_03'][0])); fist = P('hand_r') + qrot(hr, one * self.bl[2]) * 0.8
        el = P('lowerarm_r') - sh; ax = unit(fist - sh); el = unit(el - ax * np.sum(el * ax, -1, keepdims=True))
        return dict(hq=h, tq=qnorm(qmul(qconj(h), c)), nq=qnorm(qmul(qconj(c), d)), cq=c, hip=P('pelvis'), rh=qrot(qconj(c), fist - sh), re=qrot(qconj(c), el), bq=basis(qrot(hr, one * self.bl[0]), qrot(hr, one * self.bl[1])))

def main():
    a = sys.argv[1:]; opt = lambda k, d: a[a.index(k) + 1] if k in a else d
    rc = json.load(open(a[0], encoding='utf8')); HELD[:] = rc.get('weapon') or [rc.get('len', HELD[0]), HELD[1]]; root = opt('--root', 'C:/Users/c0nan/Tools/anim/quaternius'); out = opt('--out', os.path.join(HERE, '..', '..', 'afk', 'art', 'motion')); srcs = {}
    src = lambda f: srcs.get(f) or srcs.setdefault(f, Src(os.path.join(root, rc['files'][f])))
    G = rc['guard']; s = src(G['file']); g = s.at(G['clip'], G['t']); one = lambda v: np.array([v], float); leg, arm = s.leg, s.arm; SZ = dict(leg=leg, arm=arm)
    sho = {k: s.r['pos']['upperarm_' + k][0] for k in 'lr'}; pel = s.r['pos']['pelvis'][0]; piv = s.r['pos']['spine_03'][0]
    ghq = qmul(euler(0, one([G.get('yaw', 0)])[0], 0), g['hq']); gtq = qnorm(qmul(g['tq'], euler(*[np.array([x]) for x in G.get('chest', [0, 0, 0])]))); gcq = qnorm(qmul(ghq, gtq))
    # (the head keeps looking where the clip's did: at the foe)
    gnq = qnorm(qmul(qconj(gcq), euler(*[np.array([x]) for x in G.get('look', [4, 0, 0])]))); H0 = np.array(G['hip'], float); F0 = {k: np.array(G['feet'][k], float) for k in 'lr'}
    base = dict(hp=H0[None], hq=ghq, tq=gtq, nq=gnq, re=unit(one(G['re'])), le=unit(one(G['le'])))
    own = 'two' in G or 'twin' in G; KITB = sys.modules[__name__]
    if own: blades.guard(G, base, gcq, sho, KITB)
    else: base.update(rh=one(G['rh']), bq=basis(one(G['blade']), one(G['edge'])), lh=one(G['lh']), sn=unit(one(G['sn'])))
    takes = []
    def feet(tk, T):
        o = {}
        for k in 'lr':
            x, z, yaw = F0[k]; X = np.full(len(T), x); Z = np.full(len(T), z); W = np.full(len(T), yaw); Y = np.zeros(len(T))
            for t0, t1, nx, nz, nyaw, hi in tk.get('feet', {}).get(k, []):
                u = np.clip((T - t0) / (t1 - t0), 0, 1); e = u ** 3 * (10 - 15 * u + 6 * u * u); nx, nz, nyaw = F0[k][0] + nx, F0[k][1] + nz, F0[k][2] + nyaw
                X += (nx - x) * e; Z += (nz - z) * e; W += (nyaw - yaw) * e; Y += hi * (np.sin(np.pi * u ** 0.85) ** 1.6); x, z, yaw = nx, nz, nyaw
            pt = track(tk.get('heel', {}).get(k), T, 1)[:, 0] * D2R; yw = W * D2R; back = TOE * (1 - np.cos(pt))
            o['f' + k] = np.stack([(X + back * np.sin(yw)) / leg, (Y + TOE * np.sin(np.maximum(0, pt))) / leg, (Z + back * np.cos(yw)) / leg, yw, pt], 1)
        return o
    def finish(name, T, ch, tk):
        n = len(T); O = dict(hp=ch['hp'] / leg, hq=ch['hq'], tq=ch['tq'], nq=ch['nq'], rh=ch['rh'] / arm, re=ch['re'], bq=ch['bq'], lh=ch['lh'] / arm, le=ch['le'], sn=ch['sn'], **{k: ch[k] / (arm if k == 'sl' else 1) for k in ('sl', 'oq') if k in ch}, **feet(tk, T))
        for k in ('hq', 'tq', 'nq', 'bq') + (('oq',) if 'oq' in O else ()):
            O[k] = oneside(O[k]); O[k] = O[k] if np.dot(O[k][0], base[k][0]) >= 0 else -O[k]
        lever = dict(hp=leg, hq=0.5, tq=0.5, nq=0.3, fl=leg, fr=leg, rh=arm, re=0.15, bq=1.2, lh=arm, le=0.15, sn=0.4, sl=arm, oq=0.4); keys = [0, n - 1, int(np.argmin(np.abs(T)))]; keys = sorted(set(keys))
        while n > 1:
            e = np.zeros(n)
            for k in O: e = np.maximum(e, np.abs(hermite(T[keys], O[k][keys], T) - O[k]).max(1) * lever[k])
            q = int(np.argmax(e))
            if e[q] < 0.004: break
            keys = sorted(set(keys + [q]))
        rnd = lambda x, d: [round(float(v), d) for v in np.asarray(x).ravel()]
        takes.append(dict(name=name, first=round(float(T[0]), 4), last=round(float(T[-1]), 4), free=tk.get('free', 0), kind=tk.get('kind', 'blow'), **tk.get('meta', {}), t=rnd(T[keys], 4), ch={k: rnd(O[k][keys], 5 if k in ('hq', 'tq', 'nq', 'bq', 'oq') else 4) for k in O})); return O, len(keys)
    # the guard: one pose, written twice (a clip needs two keys)
    T = np.array([0, 1.0]); finish('guard', T, {k: np.repeat(v, 2, 0) for k, v in base.items()}, {'kind': 'guard'})
    if '--sheet' in a: sheet(os.path.join(opt('--sheet', '.'), 'guard.png'), T, {k: np.repeat(v, 2, 0) for k, v in base.items()}, feet({}, T), SZ, sho, pel, piv, s, [0])
    for tk in rc['takes']:
        s = src(tk['file']); T0, T1 = tk['from'], tk['to']; T = np.arange(int(round(T0 * FPS)), int(round(T1 * FPS)) + 1) / FPS; n = len(T); sg = tk.get('sm', 0.025)
        ct = pchip([k[0] for k in tk['time']], [k[1] for k in tk['time']], np.clip(T, tk['time'][0][0], tk['time'][-1][0])); c = s.at(tk['clip'], ct); one1 = np.ones((n, 1)); B = {k: np.repeat(v, n, 0) for k, v in base.items()}
        win = lambda i, o: smooth((T - i[0]) / (i[1] - i[0])) * (1 - smooth((T - o[0]) / (o[1] - o[0]))); wb = win(tk['in'], tk['out']); wa = win(tk.get('armin', tk['in']), tk.get('armout', tk['out']))
        sh = tk.get('share', 1); sh = sh if isinstance(sh, list) else [sh, sh, 1]; ch = {}
        ch['hq'] = mix(B['hq'], c['hq'], wb * sh[0], True); cq = mix(np.repeat(gcq, n, 0), upright(c['cq'], tk.get('lean', 1)), wb * sh[1], True); cq = qnorm(qmul(cq, euler(*track(tk.get('bend'), T, 3).T)))
        ch['hq'] = bell(ch['hq'], sg, True); cq = bell(cq, sg, True); ch['tq'] = qnorm(qmul(qconj(ch['hq']), cq)); look = mix(np.repeat(qmul(gcq, gnq), n, 0), qmul(c['cq'], c['nq']), wb * 0.3, True); ch['nq'] = qnorm(qmul(qconj(cq), bell(look, sg, True)))
        ch['hp'] = B['hp'] + bell(track(tk.get('hip'), T, 3), sg)
        if own:
            shR = chestpt(ch, cq, pel, piv, sho['r'], s.hipy); fist, tip, sp = blades.take(tk, G, T, ch, cq, base, shR, sho, KITB); i0 = int(np.argmin(np.abs(T))); tk['meta'] = dict(far=round(float(tip[i0][2]) / leg, 3), go=round(float(ch['hp'][i0][2]) / leg, 3))
            O, nk = finish(tk['name'], T, ch, tk); rl = np.linalg.norm(ch['rh'], axis=1) / arm; ll = np.linalg.norm(ch['lh'], axis=1) / arm; tn = 2 * np.arccos(np.clip(np.abs(np.sum(ch['bq'][4:] * ch['bq'][:-4], 1)), 0, 1))
            print('%-9s %.2f..%.2f s, %d keys; %.0f m/s at the hit, most %.0f at %.2f; %.2f m before the hips, %.2f aside, %.2f high; right arm %.2f-%.2f (%.2f s), left %.2f-%.2f (%.2f s) of its length; turns %.2f rad in a frame at the most (%.2f s)' % (tk['name'], T0, T1, nk, sp[i0], sp.max(), T[np.argmax(sp)], tip[i0][2] - ch['hp'][i0][2], tip[i0][0], tip[i0][1], rl.min(), rl.max(), T[np.argmax(rl)], ll.min(), ll.max(), T[np.argmax(ll)], tn.max(), T[int(np.argmax(tn))]))
            continue
        W = wa if not tk.get('made') else wa * 0
        rh = mix(B['rh'], c['rh'], W) + track(tk.get('fist'), T, 3); ch['rh'] = bell(rh, sg)
        a0 = elbow_angle(B['rh'], B['re']); a1 = elbow_angle(c['rh'], c['re']); i0 = int(np.argmin(np.abs(T))); a1 = a1 + 2 * np.pi * np.round((a0[0] - a1[i0]) / (2 * np.pi)); ch['re'] = elbow_way(ch['rh'], bell((a0 + (a1 - a0) * W + track(tk.get('elbow'), T, 1)[:, 0] * D2R)[:, None], sg * 1.5)[:, 0])
        # the blade: the recorded way, or partly one given; then its edge turned to lead where it is fast
        bq = mix(B['bq'], c['bq'], W, True); Yb = qrot(bq, one1 * np.array([0, 1.0, 0])); Eb = qrot(bq, one1 * np.array([-1.0, 0, 0])); D = track(tk.get('blade'), T, 4)
        if tk.get('blade'): Yb = unit(Yb * (1 - D[:, :1]) + unit(D[:, 1:]) * D[:, :1])
        D2 = track(tk.get('edges'), T, 4)
        if tk.get('edges'): Eb = unit(Eb * (1 - D2[:, :1]) + unit(D2[:, 1:]) * D2[:, :1])
        Yb = unit(Yb + track(tk.get('tip'), T, 3)); Yb = unit(bell(Yb, sg)); Eb = bell(Eb, sg); shR = chestpt(ch, cq, pel, piv, sho['r'], s.hipy); fist = shR + qrot(cq, ch['rh']); tip = fist + Yb * HELD[0]
        v = np.gradient(tip, T, axis=0); sp = np.linalg.norm(v, axis=1); ve = v - Yb * np.sum(v * Yb, -1, keepdims=True); mv = unit(ve); Eb = unit(Eb - Yb * np.sum(Eb * Yb, -1, keepdims=True))
        # (a sword has two edges: the one that leads is the one nearer the way the clip's fist had it at the blow)
        sgE = 1 if np.dot(mv[np.argmin(np.abs(T))], Eb[np.argmin(np.abs(T))]) >= 0 else -1; we = smooth((np.linalg.norm(ve, axis=1) - 4) / 6)[:, None] * tk.get('edge', 1) * smooth(np.sum(mv * Eb, 1) * sgE / 0.6)[:, None]; Eb = unit(bell(Eb * (1 - we) + sgE * mv * we, max(sg, 0.03))); ch['bq'] = basis(Yb, Eb)
        S = track(tk.get('shield'), T, 6); shL = chestpt(ch, cq, pel, piv, sho['l'], s.hipy); shL0 = chestpt(base, gcq, pel, piv, sho['l'], s.hipy); hipd = ch['hp'] - B['hp']; dr = shL - shL0 - hipd
        ch['lh'] = bell(B['lh'] + S[:, :3] - dr * (1 - tk.get('shk', 0.5)), sg); ch['le'] = unit(B['le'] + track(tk.get('lelbow'), T, 3)); ch['sn'] = unit(bell(B['sn'] + S[:, 3:], sg))
        i0 = int(np.argmin(np.abs(T))); far = tip[i0][2] if not tk.get('made') else (shL + ch['lh'])[i0][2] + 0.1
        bd = rc.get('body')
        if bd: hz = ch['hp'][i0][2]; e0 = shL + ch['lh'] if tk.get('made') else fist; far = (hz * bd['leg'] / leg + (e0[i0][2] - hz) * bd['arm'] / arm + (0 if tk.get('made') else Yb[i0][2] * bd['blade'])) * leg / bd['leg']
        tk['meta'] = dict(far=round(float(far) / leg, 3), go=round(float(ch['hp'][i0][2]) / leg, 3))
        O, nk = finish(tk['name'], T, ch, tk); rl = np.linalg.norm(ch['rh'], axis=1) / arm; ll = np.linalg.norm(ch['lh'], axis=1) / arm
        tn = np.append(2 * np.arccos(np.clip(np.abs(np.sum(ch['bq'][4:] * ch['bq'][:-4], 1)), 0, 1)), [0] * 4); ac = np.linalg.norm(np.gradient(unit(v), T, axis=0), axis=1)[sp > 6]; print('%-9s %.2f..%.2f s, %d keys; tip %.0f m/s at the hit, most %.0f at %.2f; it is %.2f m before the hips at %.2f high; right arm %.2f-%.2f, left %.2f-%.2f of its length; sharpest bend of the fast way %.0f rad/s; the sword turns %.2f rad in a frame at the most (%.2f s)' % (tk['name'], T0, T1, nk, sp[i0], sp.max(), T[np.argmax(sp)], tip[i0][2] - ch['hp'][i0][2], tip[i0][1], rl.min(), rl.max(), ll.min(), ll.max(), ac.max() if len(ac) else 0, tn.max(), T[int(np.argmax(tn))]))
        near(tk['name'], T, ch, cq, fist, Yb, shL, pel, piv, s)
        if '--sheet' in a: sheet(os.path.join(opt('--sheet', '.'), tk['name'] + '.png'), T, dict(ch, cq=cq), O, SZ, sho, pel, piv, s, [int(round(i * (n - 1) / 13)) for i in range(14)])
    data = dict(v=3, leg=round(leg, 4), arm=round(arm, 4), n={k: len(takes[0]['ch'][k]) // 2 for k in takes[0]['ch']}, takes=takes); p = os.path.join(out, rc['name'] + '.js')
    head = '/* Depthcrawl AFK - afk/art/motion/%s.js: %s\n * Made by tools/afk-motion/blows.py from %s. Do not edit: change the recipe (tools/afk-motion/clips/%s.json) and run it again. */\n' % (rc['name'], rc['about'], rc['credit'], rc['name'])
    open(p, 'w', newline='\n').write(head + '(window.AFKMotionData = window.AFKMotionData || {}).%s = %s;\n' % (rc['name'], json.dumps(data, separators=(',', ':')))); print(p, os.path.getsize(p), 'bytes')

def chestpt(ch, cq, pel, piv, pt, hipy):
    """a point of the chest (bind pose) where the pose has it: the spine bent at the waist, half between hips and chest"""
    n = len(ch['hp']); one = np.ones((n, 1)); wst = np.array([0, pel[1] + 0.12, pel[2]]); h = ch['hp'] + np.array([0, hipy, 0]); return h + qrot(ch['hq'], one * (wst - pel)) + qrot(cq, one * (pt - wst))

def near(name, T, ch, cq, fist, Yb, shL, pel, piv, s):
    """how near the blade comes to the head, the trunk and the shield (metres; below 0 it is in it), and when"""
    n = len(T); one = np.ones((n, 1)); nk = chestpt(ch, cq, pel, piv, s.r['pos']['neck_01'][0], s.hipy); hd = nk + qrot(qmul(cq, ch['nq']), one * np.array([0, 0.17, 0.03])); hp = ch['hp'] + np.array([0, s.hipy, 0]); FL = shL + ch['lh']
    x = FL - shL; L = np.minimum(np.linalg.norm(x, axis=1, keepdims=True), s.arm * 0.999); x = unit(x); p = unit(ch['le'] - x * np.sum(ch['le'] * x, 1, keepdims=True)); l1, l2 = s.up, s.arm - s.up; c = (l1 * l1 + L * L - l2 * l2) / (2 * L); EL = shL + x * c + p * np.sqrt(np.maximum(0, l1 * l1 - c * c))
    d = unit(FL - EL); f = unit(ch['sn'] - d * np.sum(ch['sn'] * d, 1, keepdims=True)); u = unit(np.array([0, 1.0, 0]) - f * f[:, 1:2]); r = np.cross(u, f); C = EL + (FL - EL) * 0.55 + f * 0.07; o = {}
    for y in np.arange(0.05, HELD[0] + 0.05, 0.05):
        q = fist + Yb * y; w = q - C; X, Y_, Z = [np.sum(w * k, 1) for k in (r, u, f)]; seg = nk - hp; k = np.clip(np.sum((q - hp) * seg, 1) / np.sum(seg * seg, 1), 0, 1)[:, None]
        for nm, dd in (('head', np.linalg.norm(q - hd, axis=1) - 0.15), ('trunk', np.linalg.norm(q - hp - seg * k, axis=1) - 0.16), ('shield', np.sqrt(np.maximum(0, abs(X) - 0.27) ** 2 + np.maximum(0, abs(Y_) - 0.4) ** 2 + np.maximum(0, abs(Z) - 0.03) ** 2))):
            i = int(np.argmin(dd))
            if nm not in o or dd[i] < o[nm][0]: o[nm] = (dd[i], T[i], y)
    fw = np.degrees(np.arccos(np.clip(f[:, 2], -1, 1))); i = int(np.argmax(fw)); print('          the blade off ' + ', '.join('%s %.2f (%.2f s, %.2f up it)' % ((k,) + v) for k, v in o.items()) + '; the shield %.0f degrees off the foe at the most (%.2f s)' % (fw[i], T[i]))

def sheet(path, T, ch, O, SZ, sho, pel, piv, s, pick):
    from PIL import Image, ImageDraw
    W = 260; cq = ch.get('cq'); cq = qnorm(qmul(ch['hq'], ch['tq'])) if cq is None else cq; nq = qmul(cq, ch['nq']); im = Image.new('RGB', (W * max(3, len(pick)), W * 3 + 90), (24, 24, 28)); d = ImageDraw.Draw(im); n = len(T); one = np.ones((n, 1))
    SR = chestpt(ch, cq, pel, piv, sho['r'], s.hipy); SL = chestpt(ch, cq, pel, piv, sho['l'], s.hipy); NK = chestpt(ch, cq, pel, piv, s.r['pos']['neck_01'][0], s.hipy); HD = NK + qrot(nq, one * np.array([0, 0.2, 0.03])); HP = ch['hp'] + np.array([0, s.hipy, 0])
    FR = SR + qrot(cq, ch['rh']); FL = SL + ch['lh']; Y = qrot(ch['bq'], one * np.array([0, 1.0, 0])); E = qrot(ch['bq'], one * np.array([-1.0, 0, 0])); tip = FR + Y * HELD[0]
    def two(A, B_, pole, l1, l2):
        x = B_ - A; L = np.linalg.norm(x, axis=1, keepdims=True); L = np.minimum(L, (l1 + l2) * 0.999); x = unit(x); p = unit(pole - x * np.sum(pole * x, -1, keepdims=True)); c = (l1 * l1 + L * L - l2 * l2) / (2 * L); return A + x * c + p * np.sqrt(np.maximum(0, l1 * l1 - c * c))
    ER = two(SR, FR, qrot(cq, ch['re']), s.up, s.arm - s.up); EL = two(SL, FL, ch['le'], s.up, s.arm - s.up); leg = SZ['leg']; J = {}
    for k, sg in (('l', 1), ('r', -1)):
        f = O['f' + k]; A = np.stack([f[:, 0] * leg, f[:, 1] * leg + 0.104, f[:, 2] * leg], 1); H = HP + qrot(ch['hq'], one * (s.r['pos']['thigh_' + k][0] - pel)); yw = f[:, 3]; pt = f[:, 4]; fw = np.stack([np.sin(yw) * np.cos(pt), -np.sin(pt), np.cos(yw) * np.cos(pt)], 1)
        K = two(H, A, np.stack([np.sin(yw), 0 * yw + .15, np.cos(yw)], 1), leg / 2, leg / 2); J[k] = (H, K, A, A + fw * 0.15 + np.array([0, -0.08, 0]))
    sn = ch['sn']; u = unit(np.array([0, 1.0, 0]) - sn * sn[:, 1:2]); r = np.cross(u, sn); C = FL * 0.62 + EL * 0.38 + sn * 0.06; box = [(-.27, .3), (0, .39), (.27, .3), (.27, .05), (.16, -.22), (0, -.39), (-.16, -.22), (-.27, .05)]
    for ci, f in enumerate(pick):
        for rw, (fx, dp) in enumerate(((lambda v: (v[2], v[1]), 0), (lambda v: (v[0], v[1]), 1), (lambda v: (v[2], -v[0]), 2))):
            ox, oy = ci * W + W // 2 - (20 if rw != 1 else 0), rw * W + (W - 18 if rw < 2 else W // 2); Q = lambda v: (ox + fx(v)[0] * 105, oy - fx(v)[1] * 105 * (1 if rw < 2 else -1)); L = lambda p, col, w=3: d.line([Q(p[0]), Q(p[1])], fill=col, width=w)
            d.line([(ci * W, oy), (ci * W + W, oy)], fill=(50, 50, 55)); d.line([(ci * W, 0), (ci * W, W * 3)], fill=(50, 50, 55))
            if f: d.line([Q(tip[k]) for k in range(0, f + 1)], fill=(140, 140, 70), width=1)
            d.polygon([Q(C[f] + r[f] * x + u[f] * y) for x, y in box], outline=(200, 80, 90)); L((C[f], C[f] + sn[f] * 0.25), (200, 80, 90), 1)
            for k, col in (('l', (90, 160, 240)), ('r', (230, 150, 130))): H, K, A, B_ = J[k]; L((HP[f], H[f]), col); L((H[f], K[f]), col); L((K[f], A[f]), col); L((A[f], B_[f]), col)
            L((HP[f], NK[f]), (220, 220, 220)); L((NK[f], HD[f]), (220, 220, 220), 6); L((SL[f], SR[f]), (220, 220, 220)); L((SL[f], EL[f]), (90, 160, 240)); L((EL[f], FL[f]), (90, 160, 240)); L((SR[f], ER[f]), (230, 150, 130)); L((ER[f], FR[f]), (230, 150, 130))
            L((FR[f] - Y[f] * HELD[1], tip[f]), (255, 70, 60), 4)
            for k in (0.4, 0.6, 0.8): L((FR[f] + Y[f] * k, FR[f] + Y[f] * k + E[f] * 0.1), (250, 230, 90), 2)
        d.text((ci * W + 4, 3), '%.2f' % T[f], fill=(255, 255, 255))
    if n > 2:
        v = np.linalg.norm(np.gradient(tip, T, axis=0), axis=1); X = lambda i: i / (n - 1) * (im.width - 1); d.line([(X(i), W * 3 + 85 - v[i] * 2.2) for i in range(n)], fill=(255, 90, 90)); z = X(int(np.argmin(np.abs(T)))); d.line([(z, W * 3), (z, W * 3 + 88)], fill=(90, 90, 90))
    im.save(path)

if __name__ == '__main__': main()
