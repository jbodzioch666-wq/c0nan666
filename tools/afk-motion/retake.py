"""Depthcrawl AFK - tools/afk-motion/retake.py: strokes of a long recorded take (BVH) -> the game's joints, as afk/art/motion/<name>.js.

  python -P retake.py clips/pick.json [--root C:/Users/c0nan/Tools/anim] [--out ../../afk/art/motion]

retarget.py makes one stroke of a looping GLB clip (the chop, format v1); this one makes several strokes of a mocap take, played one after
the other (format v2, `takes`: each has v1's channels; motion3d.js reads both). Same channels, free of any skeleton's sizes: hp hq tq nq fl fr
rh lh re le (see retarget.py), tv the tool's handle, bd a rod's bend. Differences a real take makes:
  - turns are taken from the performer standing at ease in the same take (`stand`, seconds), not from the file's T pose (a guess);
  - the whole take is turned so that the work lies ahead (`face`) and moved so that the feet's middle is the origin, the ground his own;
  - feet: a foot's ball stays on ONE spot for all strokes; the heel's lift is kept (the ankle goes round the ball), noise under it is not;
  - each stroke's impact is the same: fist (`rh` in the figure's frame) and handle meet all strokes' mean there, eased over +-0.2 s,
    and all strokes begin and end in one common pose (`blend` seconds), so any stroke can follow any other;
  - hands in the air go on where a tool would have stopped: `plant` (s) keeps the fist at the impact's place from the blow to the
    stroke's end and lets it go over that long at the next one's beginning (so a take's stroke runs from one low point to the next).
Recipe (clips/*.json):
  kind    'strike' (seconds around the impact) | 'loop' (0 .. last, the impact at 0)      beat  the seconds a stroke likes to have
  takes   [{file, at (the impact, take seconds), time [[game s, take s from `at`] ...]  or  segs [[[game s, take s] ...] ...] (parts of the
          take joined by a crossfade of 0.24 s about the middle of their overlap), stand, mirror}]
  face    ['fist', take s ...] the way from the hips to the fists then | ['stroke', from, to] the line the right fist moves along
  hand    'mid': the handle's hand is put half of `two` (m) up the handle from the middle of both fists (two-handed); 'r': the right fist
  wrist   [[t, degrees] ...] the handle's rise over the recorded forearm's in the swing's upright plane ('land' at 0: what `v` needs)
  cap     the most the handle rises (180: level, pointing back);  rest  degrees over `v` it lies at between blows
  dir     [[t, [x, y, z]] ...] or, where the forearm says nothing, the handle's way itself;  out [[t, x] ...] its lean sideways (- right)
  v, a    the handle at the impact and the roll axis (as in work3d's keys);  stick  seconds the head stays where it struck
  air     [[t, [x, y, z]] ...] metres the fists are moved off their recorded way (a bare-headed man's hands pass where the game's hats are)
  ease    seconds after the blow in which the small correction that brought the fist to the work is let go again (absent: kept to the stroke's end)
  by      [[t, share, [x, y, z]] ...] the fists drawn that share of the way to a place beside the head joint (metres), where the performer's went behind his head
  elbow   {l | r: [share, [x, y, z]]} an elbow drawn that share to one side of the chest (where 'by' moved the fists, the performer's side no longer fits);
          or [share, [[t, [x, y, z]] ...]]: a side that changes through the stroke
  grow    the fist's way from its impact place made larger; body: the hips' and chest's own swing (from their mean) made larger
  look    [down, to its left] degrees the head is turned further (the performer's block lay elsewhere than our anvil)
  stir    {r, share, fist, len} a tool going round in a pot (a loop): its working end goes `share` of the fist's way across the ground (- against
          it), never more than r metres out (channel tp); the fist's own way times `fist`, never more than `far` out; the handle, `len` metres
          from fist to end, leans as that makes it, from `v` at the middle (channel tv). `lift` [[t, m] ...]: the end taken up
  bow     degrees the chest is bent further forward from the hips, arms and head going with it (his bowl was in his arm, ours is on a table)
  drop    metres the hips are lower than recorded (no knee locked straight at a high bench)
  stoop   degrees the trunk is bent further forward, two fifths of it from the hips (our benches are lower than what he mimed at)
  lean    the chest's bow and tilt made less (1 as recorded)
WHAT IS RECORDED: hips, chest, head, feet, the fists' paths, the elbows' side. WHAT IS MADE: the handle's angle (nobody held a tool),
grow / body / lean / plant / air / by, the time knots, and whatever work3d does to meet the work.
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from glbanim import qmul, qconj, qrot, qnorm, qslerp
from bvhanim import Bvh
from retarget import pchip, smooth, hermite

HERE = os.path.dirname(os.path.abspath(__file__)); FIST = 0.09; TOL = 0.004
yawq = lambda a: np.array([0, np.sin(a / 2), 0, np.cos(a / 2)])
def expand(q, m, k):
    """turns q made k times as far from the turn m"""
    d = qnorm(qmul(q, np.tile(qconj(m), (len(q), 1)))); d = np.where(d[:, 3:] < 0, -d, d); a = np.arccos(np.clip(d[:, 3], -1, 1)); s = np.sin(a); f = np.where(s < 1e-6, k, np.sin(k * a) / np.maximum(s, 1e-9))
    return qnorm(qmul(np.concatenate([d[:, :3] * f[:, None], np.cos(k * a)[:, None]], 1), np.tile(m, (len(q), 1))))
def meanq(qs):
    qs = np.array([q if np.dot(q, qs[0]) >= 0 else -q for q in qs]); return qnorm(qs.mean(0))
def oneside(q):
    q = q.copy()
    for i in range(1, len(q)):
        if np.dot(q[i], q[i - 1]) < 0: q[i] = -q[i]
    return -q if q[0][3] < 0 else q
def knots(k, T): return pchip([a for a, _ in k], [b for _, b in k], np.clip(T, k[0][0], k[-1][0]))

class Take:
    def __init__(self, path, fps, stand, mirror):
        self.g = Bvh(path, fps); self.fr = self.g.sample('', 60); self.mirror = mirror; self.si = int(round(stand * 60)); self.yaw = 0.0
        lat = self.pos_i('thigh_l') - self.pos_i('thigh_r'); self.hs = np.arctan2(-lat[2], lat[0])
        self.low = min(np.median(self._p('ball_l')[:, 1]), np.median(self._p('ball_r')[:, 1]))
    def nm(self, k): return (k[:-1] + {'l': 'r', 'r': 'l'}[k[-1]]) if self.mirror and k[-2:] in ('_l', '_r') else k
    def _p(self, k): p = self.fr['pos'][self.nm(k)]; return p * np.array([-1, 1, 1.0]) if self.mirror else p
    def _q(self, k): q = self.fr['rot'][self.nm(k)]; return q * np.array([1, -1, -1, 1.0]) if self.mirror else q
    def pos_i(self, k): return self._p(k)[self.si - 6:self.si + 7].mean(0)
    def at(self, arr, c, quat):
        x = np.clip(c * 60, 0, len(arr) - 1.001); i = np.floor(x).astype(int); u = (x - i)[:, None]
        return qslerp(arr[i], arr[i + 1], u) if quat else arr[i] + (arr[i + 1] - arr[i]) * u
    def pos(self, k, c): return qrot(np.tile(yawq(-self.yaw), (len(c), 1)), self.at(self._p(k), c, False)) - np.array([0, self.low, 0])
    def rot(self, k, c):
        """the turn from standing at ease, the work ahead"""
        r0 = qnorm(qmul(yawq(-self.hs), self._q(k)[self.si])); q = self.at(self._q(k), c, True)
        return qnorm(qmul(qnorm(qmul(np.tile(yawq(-self.yaw), (len(c), 1)), q)), np.tile(qconj(r0), (len(c), 1))))
    def fist(self, s, c):
        h = self.pos('hand_' + s, c); d = self.pos('finger_' + s, c) - h; return h + d / np.linalg.norm(d, axis=1, keepdims=True) * FIST
    def sizes(self):
        P = self.g.rest()['pos']; n = lambda a, b: float(np.linalg.norm(P[a] - P[b]))
        return n('thigh_r', 'calf_r') + n('calf_r', 'foot_r'), n('upperarm_r', 'lowerarm_r') + n('lowerarm_r', 'hand_r') + FIST

def main():
    args = sys.argv[1:]; opt = lambda k, d: args[args.index(k) + 1] if k in args else d
    rc = json.load(open(args[0])); root = opt('--root', 'C:/Users/c0nan/Tools/anim'); out = opt('--out', os.path.join(HERE, '..', '..', 'afk', 'art', 'motion'))
    first, last = float(rc['first']), float(rc['last']); loop = rc['kind'] == 'loop'; T = np.round(np.arange(first, last + 1e-9, 1 / 120.0), 6); n = len(T); i0 = int(np.argmin(np.abs(T)))
    v0 = np.array(rc['v'], float); v0 /= np.linalg.norm(v0); a0 = np.array(rc.get('a', [-1, 0, 0]), float); S = []
    for tk in rc['takes']:
        tr = Take(os.path.join(root, rc['source'], tk['file'] + '.bvh'), rc['fps'], tk.get('stand', 0.5), tk.get('mirror', rc.get('mirror', False)))
        fc = tk.get('face', rc['face'])
        if fc[0] == 'fist': c = np.array(fc[1:], float); d = (tr.fist('l', c) + tr.fist('r', c)).mean(0) / 2 - tr.pos('pelvis', c).mean(0)
        else:
            c = np.arange(fc[1], fc[2], 1 / 60); q = tr.fist('r', c); d = np.linalg.svd(q - q.mean(0))[2][0]; d = d * np.sign((d * (q.mean(0) - tr.pos('pelvis', c).mean(0)))[[0, 2]].sum())
        tr.yaw = np.arctan2(d[0], d[2]) + np.radians(rc.get('turn', 0))
        segs = tk.get('segs') or [[[a, tk['at'] + b] for a, b in tk.get('time', rc.get('time'))]]; W = np.ones(n); parts = []
        for j, sg in enumerate(segs):   # (the parts of a take, crossfaded where they overlap)
            c = knots(sg, T); w = np.ones(n)
            if j: m = (segs[j - 1][-1][0] + sg[0][0]) / 2; w = smooth((T - m + 0.12) / 0.24)
            parts.append((c, w))
        def P(k, f=tr.pos):
            r = f(k, parts[0][0])
            for c, w in parts[1:]: r = r + (f(k, c) - r) * w[:, None]
            return r
        def Q(k):
            r = tr.rot(k, parts[0][0])
            for c, w in parts[1:]: r = qslerp(r, tr.rot(k, c), w[:, None])
            return r
        leg, arm = tr.sizes(); mid = (P('foot_l') + P('foot_r')).mean(0) / 2 * np.array([1, 0, 1]); X = {}
        X['hip'] = (P('thigh_l') + P('thigh_r')) / 2 - mid; X['leg'], X['arm'] = leg, arm; X['hip0'] = (tr.pos_i('thigh_l')[1] + tr.pos_i('thigh_r')[1]) / 2 - tr.low
        X['hd'] = P('Head') - mid; X['D'] = [Q('pelvis'), Q('spine_03'), Q('Head')]
        for s in 'lr':
            X['sh' + s] = P('upperarm_' + s) - mid; X['el' + s] = P('lowerarm_' + s) - mid; X['fi' + s] = P(s, tr.fist) - mid
            ft = P('foot_' + s) - mid; bl = P('ball_' + s) - mid; f0 = tr.pos_i('foot_' + s)[1] - tr.low; dv = bl - ft; X['yaw' + s] = np.arctan2(dv[:, 0], dv[:, 2])
            p = -np.arctan2(dv[:, 1], np.hypot(dv[:, 0], dv[:, 2])); X['pit' + s] = p; X['ball' + s] = bl; X['ft' + s] = float(np.hypot(*np.median(dv, 0)[[0, 2]])); X['f0'] = f0
        # the forearm's rise in the upright plane ahead, unwrapped (0 ahead, 90 up, 180 back)
        fa = X['fir'] - X['elr'] if rc.get('hand') != 'mid' else (X['fir'] - X['elr']) + (X['fil'] - X['ell']); X['rise'] = np.degrees(np.unwrap(np.arctan2(fa[:, 1], fa[:, 2])))
        X['rise'] -= 360 * np.round(X['rise'][i0] / 360); S.append(X)
    leg, arm = S[0]['leg'], S[0]['arm']; spot = {}
    for s in 'lr': spot[s] = (np.mean([np.median(X['ball' + s], 0) for X in S], 0), float(np.arctan2(np.mean([np.sin(np.median(X['yaw' + s])) for X in S]), np.mean([np.cos(np.median(X['yaw' + s])) for X in S]))), float(np.median([np.percentile(X['pit' + s], 15) for X in S])))
    CH = []
    for X in S:
        ch = {}; Dc0, hip0 = X['D'][1], X['hip'].copy(); F0 = (X['fil'] + X['fir']) / 2 if rc.get('hand') == 'mid' else X['fir'].copy()
        Dp, Dc, Dh = X['D']
        if rc.get('body', 1) != 1: Dp, Dc, Dh = [expand(q, meanq(q[::10]), rc['body']) for q in (Dp, Dc, Dh)]; X['hip'] = X['hip'].mean(0) + (X['hip'] - X['hip'].mean(0)) * rc['body']
        tq = qnorm(qmul(qconj(Dp), Dc)); nq = qnorm(qmul(qconj(Dc), Dh))
        if rc.get('lean', 1) != 1:
            tw = qnorm(tq * np.array([0, 1, 0, 1.0])); sw = qnorm(qmul(tq, qconj(tw))); sw = np.where(sw[:, 3:] < 0, -sw, sw); idq = np.zeros_like(sw); idq[:, 3] = 1
            tq = qnorm(qmul(qslerp(idq, sw, rc['lean']), tw)); Dc2 = qnorm(qmul(Dp, tq)); nq = qnorm(qmul(qconj(Dc2), Dh)); Dc = Dc2
        if 'bow' in rc: a3 = np.radians(rc['bow']) / 2; Dc = qnorm(qmul(np.tile([np.sin(a3), 0, 0, np.cos(a3)], (n, 1)), Dc)); tq = qnorm(qmul(qconj(Dp), Dc))   # (the head keeps its turn on the chest)
        if rc.get('stoop'):   # (two fifths of it from the hips)
            bw = lambda k: np.tile([np.sin(np.radians(rc['stoop']) * k / 2), 0, 0, np.cos(np.radians(rc['stoop']) * k / 2)], (n, 1)); Dp = qnorm(qmul(bw(0.4), Dp)); tq = qnorm(qmul(bw(0.6), tq)); Dc = qnorm(qmul(Dp, tq))
        if Dc is not Dc0:   # (a changed body carries its shoulders, elbows and head along; of a free clip the hands too)
            go = qnorm(qmul(Dc, qconj(Dc0))); carry = lambda p: X['hip'] + qrot(go, p - hip0)
            for k in ('shl', 'shr', 'ell', 'elr', 'hd'): X[k] = carry(X[k])
            if rc.get('free') or rc.get('bow'): F0 = carry(F0); X['fil'] = carry(X['fil'])
        if 'look' in rc: a2 = np.radians(rc['look']) / 2; nq = qnorm(qmul(qmul(np.tile([0, np.sin(a2[1]), 0, np.cos(a2[1])], (n, 1)), nq), np.tile([np.sin(a2[0]), 0, 0, np.cos(a2[0])], (n, 1))))
        X['fi'] = F0; X['Dc'] = Dc; ch['hp'] = (X['hip'] - np.array([0, X['hip0'] + rc.get('drop', 0), 0])) / leg; ch['hq'], ch['tq'], ch['nq'] = Dp, tq, nq
        for s in 'lr':
            b, yw, p0 = spot[s]; L = X['ft' + s]; p = X['pit' + s] - p0; p = np.maximum(0, p - 0.05) if not rc.get('flat') else p * 0   # (under 3 degrees is noise)
            cp = L * np.cos(p + p0); ch['f' + s] = np.stack([(b[0] - np.sin(yw) * cp) / leg, L * (np.sin(p + p0) - np.sin(p0)) / leg, (b[2] - np.cos(yw) * cp) / leg, np.full(n, yw), p], 1)
        CH.append(ch)
    # ---- the fist: larger, one impact for all strokes, not under the work
    g = rc.get('grow', 1); I = np.mean([X['fi'][i0] for X in S], 0)
    for X in S:
        f = X['fi']; d = f[i0]; f = d + (f - d) * g; f = f + (I - d) * np.exp(-(T / 0.2) ** 2)[:, None] if not loop else f + (I - d); w = np.zeros(n)
        if rc.get('plant'):   # (from the blow until the tool is taken up again the fist stays where the work stopped it; the body goes on as recorded)
            w = np.where(T >= 0, 1, 1 - smooth((T - first) / rc['plant'])); f = f + (I - f) * w[:, None]
        if 'air' in rc: f = f + np.stack([knots([[t, o[k]] for t, o in rc['air']], T) for k in range(3)], 1)
        if 'by' in rc: wb = knots([[b[0], b[1]] for b in rc['by']], T)[:, None]; f = f + (X['hd'] + np.stack([knots([[b[0], b[2][k]] for b in rc['by']], T) for k in range(3)], 1) - f) * wb
        X['fi'] = f
        # ---- the handle
        if 'dir' in rc: tv = np.stack([knots([[t, d2[k] / np.linalg.norm(d2)] for t, d2 in rc['dir']], T) for k in range(3)], 1)
        else:
            e0 = np.degrees(np.arctan2(v0[1], v0[2])); kw = [[t, e0 - X['rise'][i0] if x == 'land' else x] for t, x in rc['wrist']]
            e = X['rise'] + knots(kw, T); cap = rc.get('cap', 999); e = e - 8 * np.log1p(np.exp(np.clip((e - cap) / 8, -30, 30)))
            if rc.get('plant'): st = rc.get('stick', 0); rs = e0 + rc.get('rest', 0) * np.where(T >= 0, smooth((T - st) / max(0.05, last - st)), 1); e = e + (rs - e) * w
            e = np.radians(e); ox = knots(rc['out'], T) if 'out' in rc else np.full(n, v0[0]); r = np.sqrt(1 - ox ** 2); tv = np.stack([ox, np.sin(e) * r, np.cos(e) * r], 1); X['e'] = np.degrees(e)
        X['tv'] = tv / np.linalg.norm(tv, axis=1, keepdims=True)
    if 'stir' in rc:
        q = rc['stir']; soft = lambda d, r: d * (1 / (1 + (np.linalg.norm(d, axis=1, keepdims=True) / r) ** 4) ** 0.25)
        for X in S:
            d = (X['fi'] - X['fi'].mean(0)) * np.array([1, 0, 1]); X['tp'] = soft(d * q['share'], q['r'])
            if 'lift' in q: X['tp'] = X['tp'] + knots(q['lift'], T)[:, None] * np.array([0, 1, 0])
            v = X['tp'] - (soft(d * q.get('fist', 1), q.get('far', 9)) - v0 * q['len']); X['tv'] = v / np.linalg.norm(v, axis=1, keepdims=True)
            print('  handle leans %.0f..%.0f deg from upright, end out to %.3f m' % (*np.percentile(np.degrees(np.arccos(-X['tv'][:, 1])), [0, 100]), np.linalg.norm(X['tp'][:, [0, 2]], axis=1).max()))
    if rc.get('hand') == 'mid':
        for X in S: X['fi'] = X['fi'] + X['tv'] * rc['two'] / 2; X['fil'] = X['fi'] - X['tv'] * rc['two']
    for X, ch in zip(S, CH):
        qc = qconj(X['Dc']); ch['rh'] = qrot(qc, X['fi'] - X['shr']) / arm; ch['lh'] = qrot(qc, X['fil'] - X['shl']) / arm
        for s in 'lr': e = qrot(qc, X['el' + s] - X['sh' + s]); e = e / np.linalg.norm(e, axis=1, keepdims=True); sd = rc.get('elbow', {}).get(s); e = e + ((lambda q: q / np.linalg.norm(q, axis=1, keepdims=True))(np.stack([knots([[t, d2[k]] for t, d2 in sd[1]] if isinstance(sd[1][0], list) else [[first, sd[1][k]], [last, sd[1][k]]], T) for k in range(3)], 1)) - e) * sd[0] if sd else e; ch[s + 'e'] = e / np.linalg.norm(e, axis=1, keepdims=True)
        ch['tv'] = X['tv']
        if 'tp' in X: ch['tp'] = X['tp']
        if 'bend' in rc: ch['bd'] = knots(rc['bend'], T)[:, None]
    # ---- one common pose where strokes meet
    names = list(CH[0].keys()); B = rc.get('blend', 0.2); quats = ('hq', 'tq', 'nq')
    for k in quats:
        for ch in CH: ch[k] = oneside(ch[k])
    wa = 1 - smooth((T - first) / B); wb = 1 - smooth((last - T) / B)
    for k in names:
        ends = [e for ch in CH for e in (ch[k][0], ch[k][-1])]
        if k in quats:
            m = meanq(ends)
            for ch in CH: ch[k] = oneside(qslerp(qslerp(ch[k], np.tile(m, (n, 1)), wa[:, None]), np.tile(m, (n, 1)), wb[:, None]))
        else:
            m = np.mean(ends, 0)
            for ch in CH: ch[k] = ch[k] + (m - ch[k][0]) * wa[:, None] + (m - ch[k][-1]) * wb[:, None]
    lever = dict(hp=leg, hq=0.5, tq=0.5, nq=0.3, fl=leg, fr=leg, rh=arm, lh=arm, re=0.12, le=0.12, tv=0.5, bd=0.1, tp=1); rnd = lambda a, d=4: [round(float(x), d) for x in np.asarray(a).ravel()]; takes = []
    for tk, ch, X in zip(rc['takes'], CH, S):
        keys = sorted({0, n - 1, i0})
        while True:
            e = np.max([np.abs(hermite(T[keys], ch[k][keys], T) - ch[k]).max(1) * lever[k] for k in names], 0); k = int(np.argmax(e))
            if e[k] < rc.get('tol', TOL): break
            keys = sorted(set(keys + [k]))
        takes.append(dict(src=tk['file'] + (' at %.2f s' % tk['at'] if 'at' in tk else ''), t=rnd(T[keys]), ch={k: rnd(ch[k][keys], 4 if k in quats or k == 'tp' else 3) for k in names}))
        f = X['fi']; i5 = max(0, i0 - 3); print('%s: %d keys; impact fist %s m, coming in at %.1f m/s; fist height %.2f..%.2f; heels up to %.0f / %.0f deg%s' % (takes[-1]['src'], len(keys), np.round(f[i0], 2), np.linalg.norm(f[i0] - f[i5]) * 120 / max(1, i0 - i5), f[:, 1].min(), f[:, 1].max(), np.degrees(ch['fl'][:, 4].max()), np.degrees(ch['fr'][:, 4].max()), '; handle rise %s' % np.round(X['e'][::12]).astype(int).tolist() if 'e' in X else ''))
    ax = a0 / np.linalg.norm(a0); top = float(T[int(np.argmax(S[0]['fi'][:i0 + 1, 1]))]) if i0 else first
    meta = dict(v=2, name=rc['name'], credit=rc['credit'], kind=rc['kind'], first=first, last=last, beat=rc['beat'], leg=round(leg, 4), arm=round(arm, 4), a=rnd(ax), strike=top, top=top, n={k: CH[0][k].shape[1] for k in names})
    for k in ('stick', 'near', 'far', 'fish', 'free', 'ease'):
        if k in rc: meta[k] = rc[k]
    meta['takes'] = takes; os.makedirs(out, exist_ok=True); path = os.path.join(out, rc['name'] + '.js')
    head = '/* Depthcrawl AFK - afk/art/motion/%s.js: %s\n * Made by tools/afk-motion/retake.py from %s.\n * Do not edit: change the recipe (tools/afk-motion/clips/%s.json) and run it again. */\n' % (rc['name'], rc['about'], rc['credit'], rc['name'])
    open(path, 'w', newline='\n').write(head + '(window.AFKMotionData = window.AFKMotionData || {}).%s = %s;\n' % (rc['name'], json.dumps(meta, separators=(',', ':'))))
    print(path, os.path.getsize(path), 'bytes')

if __name__ == '__main__': main()
