"""Depthcrawl AFK - tools/afk-motion/retarget.py: a humanoid clip of a GLB -> the game's joints, as afk/art/motion/<name>.js.

  python -P retarget.py clips/chop.json [--root C:/Users/c0nan/Tools/anim/quaternius] [--out ../../afk/art/motion] [--sheet out.png]

What it writes is free of both skeletons' sizes, so one file serves every body (motion3d.js puts the sizes back in):
  hp  the pelvis: x, z from the clip's own origin and y from its standing height, in leg lengths (hip joint to ankle)
  hq  the pelvis's turn from the rest pose (a quaternion in the figure's frame: +Y up, +Z ahead, +X its left)
  tq  the chest's turn from rest, seen from the pelvis (the last spine bone: the one the arms hang from)
  nq  the head's turn from rest, seen from the chest
  fl, fr  each foot: the ankle's x, z (leg lengths), its lift over its rest height, the foot's yaw and its pitch (heel up +);
          planted spans are found (low and still) and locked to one spot, so a planted foot cannot slide
  rh, lh  each fist's place from its shoulder in the chest's frame, in arm lengths (shoulder to fist); the shoulder is the rest
          pose's, so what the collar bone adds is in it. re, le: the upper arm's way in the same frame (the elbow's side)
  tv  the tool's handle (grip to head) where the recipe has a `tool`; a: its roll axis (the striking face = tv x a)
Rest-pose alignment: every turn is taken from the file's bind pose in world axes, so an A or a T pose, or bones that lie
along other axes, make no difference; arms and legs go by where their ends are, not by bone angles.
Time: the recipe's `time` knots [game seconds around the impact, clip seconds after the impact] (a monotone cubic through
them; "loop" = one whole loop later, the impact again), so a clip can be slowed where the game needs it.
Keys: sampled at 120 a second, then only the keys kept that a cubic through them needs to stay within TOL of the samples.
The GLB is data: read with numpy, nothing in it is run. Run with python -P (the data's folder is never on the path).
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from glbanim import Glb, qmul, qconj, qrot, qnorm, qslerp

HERE = os.path.dirname(os.path.abspath(__file__))
TOL = 0.004          # metres (turns: over a 0.5 m lever)
FIST = 0.09          # wrist to the fist's middle, along the hand bone (m)
B = dict(pelvis='pelvis', chest='spine_03', head='Head', thigh='thigh_%s', calf='calf_%s', foot='foot_%s', ball='ball_%s',
         upper='upperarm_%s', lower='lowerarm_%s', hand='hand_%s')

def pchip(xk, yk, x):
    """monotone cubic (Fritsch-Carlson) through the knots"""
    xk = np.asarray(xk, float); yk = np.asarray(yk, float); h = np.diff(xk); d = np.diff(yk) / h
    m = np.zeros_like(yk); m[0] = d[0]; m[-1] = d[-1]
    for i in range(1, len(xk) - 1):
        if d[i - 1] * d[i] > 0:
            w1 = 2 * h[i] + h[i - 1]; w2 = h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    i = np.clip(np.searchsorted(xk, x, 'right') - 1, 0, len(xk) - 2); u = (x - xk[i]) / h[i]
    return ((2 * u ** 3 - 3 * u ** 2 + 1) * yk[i] + (u ** 3 - 2 * u ** 2 + u) * h[i] * m[i]
            + (-2 * u ** 3 + 3 * u ** 2) * yk[i + 1] + (u ** 3 - u ** 2) * h[i] * m[i + 1])

def smooth(u): u = np.clip(u, 0, 1); return u * u * (3 - 2 * u)

def hermite(tk, yk, t):
    """the game's own in-between (motion3d.js sample()): a cubic through the keys, tangents by finite differences"""
    tk = np.asarray(tk); yk = np.asarray(yk); n = len(tk)
    m = np.zeros_like(yk)
    m[1:-1] = (yk[2:] - yk[:-2]) / (tk[2:] - tk[:-2])[:, None]
    m[0] = (yk[1] - yk[0]) / (tk[1] - tk[0]); m[-1] = (yk[-1] - yk[-2]) / (tk[-1] - tk[-2])
    i = np.clip(np.searchsorted(tk, t, 'right') - 1, 0, n - 2); h = (tk[i + 1] - tk[i])[:, None]; u = ((t - tk[i]) / (tk[i + 1] - tk[i]))[:, None]
    return ((2 * u ** 3 - 3 * u ** 2 + 1) * yk[i] + (u ** 3 - 2 * u ** 2 + u) * h * m[i] + (-2 * u ** 3 + 3 * u ** 2) * yk[i + 1] + (u ** 3 - u ** 2) * h * m[i + 1])

class Track:
    """a clip sampled at any clip time (looped), world space"""
    def __init__(self, g, clip, loop, mirror):
        self.fr = g.sample(clip, 60); self.len = g.length(clip); self.loop = loop; self.mirror = mirror; self.rs = g.rest()
    def nm(self, key, side=None):
        s = B[key]
        if side: s = s % ({'l': 'r', 'r': 'l'}[side] if self.mirror else side)
        return s
    def _at(self, arr, c, quat):
        c = np.mod(c, self.len) if self.loop else np.clip(c, 0, self.len)
        x = c * 60; i = np.clip(np.floor(x).astype(int), 0, len(arr) - 2); u = (x - i)[:, None]
        return qslerp(arr[i], arr[i + 1], u) if quat else arr[i] + (arr[i + 1] - arr[i]) * u
    def _mp(self, p): return p * np.array([-1, 1, 1.0]) if self.mirror else p
    def _mq(self, q): return q * np.array([1, -1, -1, 1.0]) if self.mirror else q
    def pos(self, key, c, side=None): return self._mp(self._at(self.fr['pos'][self.nm(key, side)], c, False))
    def rot(self, key, c, side=None):
        """the bone's turn from its rest pose, in world axes"""
        n = self.nm(key, side); q = self._at(self.fr['rot'][n], c, True)
        return self._mq(qnorm(qmul(q, qconj(self.rs['rot'][n][0]))))
    def raw(self, key, c, side=None): return self._at(self.fr['rot'][self.nm(key, side)], c, True)
    def rpos(self, key, side=None): return self._mp(self.rs['pos'][self.nm(key, side)][0])

def find_impact(tr, hand):
    """the moment the striking fist stops: after its fastest, the first time its speed falls under a fifth of that"""
    c = np.arange(0, tr.len, 1 / 240.0); p = tr.pos('hand', c, hand); v = np.linalg.norm(np.gradient(p, 1 / 240.0, axis=0), axis=1)
    k = int(np.argmax(v)); j = k
    while v[j % len(c)] > 0.2 * v[k] and j < k + len(c): j += 1
    return c[j % len(c)], v[k]

def contacts(y, p, t):
    """planted where the ankle is low and still"""
    sp = np.linalg.norm(np.gradient(p[:, [0, 2]], t, axis=0), axis=1)
    return (y < y.min() + 0.025) & (sp < 0.2)

def main():
    args = sys.argv[1:]; opt = lambda k, d: args[args.index(k) + 1] if k in args else d
    rc = json.load(open(args[0])); root = opt('--root', 'C:/Users/c0nan/Tools/anim/quaternius'); out = opt('--out', os.path.join(HERE, '..', '..', 'afk', 'art', 'motion'))
    g = Glb(os.path.join(root, rc['source'])); loop = rc['clip'].endswith('_Loop') or rc.get('loop', False)
    tr = Track(g, rc['clip'], loop, rc.get('mirror', False)); TL = rc.get('tool'); hand = (TL or {}).get('hand', 'r')
    ci, vmax = (find_impact(tr, hand) if rc.get('impact', 'auto') == 'auto' else (float(rc['impact']), 0))
    # ---- time: game seconds -> clip seconds
    kn = [(a, tr.len if b == 'loop' else float(b)) for a, b in rc['time']]
    gt = np.array([k[0] for k in kn]); un = np.array([k[1] for k in kn]); i0 = int(np.argmin(np.abs(gt)))
    first, last = gt[0], gt[-1]
    T = np.round(np.arange(first, last + 1e-9, 1 / 120.0), 6)
    # (before the impact the knots count down a loop: clip time runs forward through both halves)
    c = np.where(T <= 0, pchip(gt[:i0 + 1], un[:i0 + 1], np.minimum(T, 0)) - tr.len, pchip(gt[i0:], np.concatenate([[0.0], un[i0 + 1:]]), np.maximum(T, 0))) + ci
    # ---- sizes of the clip's skeleton
    leg = np.linalg.norm(tr.rpos('calf', 'r') - tr.rpos('thigh', 'r')) + np.linalg.norm(tr.rpos('foot', 'r') - tr.rpos('calf', 'r'))
    arm = np.linalg.norm(tr.rpos('lower', 'r') - tr.rpos('upper', 'r')) + np.linalg.norm(tr.rpos('hand', 'r') - tr.rpos('lower', 'r')) + FIST
    hip0 = (tr.rpos('thigh', 'l') + tr.rpos('thigh', 'r')) / 2
    ch = {}
    # ---- pelvis, chest, head
    Dp = tr.rot('pelvis', c); Dc = tr.rot('chest', c); Dh = tr.rot('head', c)
    hipm = (tr.pos('thigh', c, 'l') + tr.pos('thigh', c, 'r')) / 2
    ch['hp'] = (hipm - hip0 * np.array([0, 1, 0])) / leg
    tq = qnorm(qmul(qconj(Dp), Dc))
    if rc.get('lean', 1) != 1:
        # (the chest's bow and tilt made less, its turn about the spine kept: a clip that reaches far with one arm bows deeper
        # than a body does with both hands on a haft; the head and the fists are then worked out from the chest as it now is)
        tw = tq * np.array([0, 1, 0, 1.0]); tw = qnorm(tw); sw = qnorm(qmul(tq, qconj(tw))); idq = np.zeros_like(sw); idq[:, 3] = 1
        sw = np.where(sw[:, 3:4] < 0, -sw, sw); tq2 = qnorm(qmul(qslerp(idq, sw, rc['lean']), tw))
        Dc2 = qnorm(qmul(Dp, tq2)); Dh = qnorm(qmul(Dc2, qmul(qconj(Dc), Dh))); tq = tq2; Dc = Dc2
    if rc.get('coil'):
        # (the chest turned further about the spine while the tool is back, so the far shoulder comes round to the haft and that arm
        # passes before the chest, not through it; the head stays as the clip has it)
        wc = smooth((T - first) / 0.16) * (1 - smooth((T + 0.16) / 0.16)); an = np.radians(rc['coil']) * wc / 2
        qc = np.stack([np.zeros(len(T)), np.sin(an), np.zeros(len(T)), np.cos(an)], 1); tq = qnorm(qmul(tq, qc)); Dc = qnorm(qmul(Dp, tq))
    ch['hq'] = Dp; ch['tq'] = tq; ch['nq'] = qnorm(qmul(qconj(Dc), Dh))
    # ---- feet
    plant = {}
    for s in 'lr':
        p = tr.pos('foot', c, s); y0 = tr.rpos('foot', s)[1]; D = tr.rot('foot', c, s)
        fw = qrot(D, np.array([0, 0, 1.0])); yaw = np.arctan2(fw[:, 0], fw[:, 2]); pitch = -np.arcsin(np.clip(fw[:, 1], -1, 1))
        on = contacts(p[:, 1], p, T); plant[s] = on
        # each planted span: one spot (its mean), flat on the ground; eased over 0.05 s at its ends
        q = p.copy(); lift = p[:, 1] - y0; w = np.zeros(len(T)); i = 0
        while i < len(T):
            if on[i]:
                j = i
                while j + 1 < len(T) and on[j + 1]: j += 1
                m = p[i:j + 1].mean(0); q[i:j + 1] = m; w[i:j + 1] = 1; i = j + 1
            else: i += 1
        if on.all(): q[:] = p.mean(0)
        ws = np.convolve(np.pad(w, 6, mode='edge'), np.ones(13) / 13, 'valid') if not on.all() else w
        ws = np.minimum(ws, w) if not on.all() else w
        px = p + (q - p) * ws[:, None]; lift = lift * (1 - ws); pitch = pitch * (1 - ws * (np.abs(pitch) < 0.12))
        ch['f' + s] = np.stack([px[:, 0] / leg, lift / leg, px[:, 2] / leg, yaw, pitch], 1)
    # ---- fists and elbows, from the rest pose's shoulders, in the chest's frame
    cp = tr.pos('chest', c); cr = tr.rpos('chest')
    def fist(s):
        return tr.pos('hand', c, s) + tr._mp(qrot(tr.raw('hand', c, s), np.array([0, FIST, 0.0])))
    for s in 'lr':
        sh = cp + qrot(Dc, tr.rpos('upper', s) - cr)
        ch[s + 'h'] = qrot(qconj(Dc), fist(s) - sh) / arm
        e = qrot(qconj(Dc), tr.pos('lower', c, s) - tr.pos('upper', c, s)); ch[s + 'e'] = e / np.linalg.norm(e, axis=1, keepdims=True)
    meta = dict(v=1, name=rc['name'], credit=rc['credit'], first=float(first), last=float(last), leg=round(float(leg), 4), arm=round(float(arm), 4))
    # ---- the tool: a swing in one plane, the head let go late (the clip's wrist is a bare hand's: no use for a haft)
    if TL:
        h = TL['hand']; i_imp = int(np.argmin(np.abs(T)))
        gw = cp + qrot(Dc, tr.rpos('upper', h) - cr) + qrot(Dc, ch[h + 'h'] * arm)          # the fist, world (m)
        strike = float(gt[i0 - 1]); wind0 = float(gt[0]); top0 = float(gt[i0 - 2]) if i0 >= 2 else strike; stick = float(TL.get('stick', 0.1))
        # (a heavy two-handed tool is not swung at arm's length as the clip's bare fist is: the fists lower and nearer where it
        # strikes and where it is held between strokes, the clip's own height kept at the top of the wind-up)
        if 'low' in TL:
            wl = np.where(T > 0, 1, 1 - smooth((T - wind0) / (0.6 * (top0 - wind0))) * (1 - smooth((T - strike) / (0 - strike) * 1.25)))
            gw = gw + wl[:, None] * np.array(TL['low'], float)
            if 'top' in TL:
                # (and at the top of the wind-up it is held before the striking shoulder, where both hands reach it, not behind the
                # head as a hatchet in one hand is: `top` from that shoulder in the chest's frame, m)
                sh0 = cp + qrot(Dc, tr.rpos('upper', h) - cr); rl = qrot(qconj(Dc), gw - sh0)
                rl = rl + (np.array(TL['top'], float) - rl) * ((1 - wl) * TL.get('topK', 0.85))[:, None]; gw = sh0 + qrot(Dc, rl)
        u = gw[i_imp] - gw[i_imp - 5]; u /= np.linalg.norm(u)                                 # the way it comes in
        if 'cut' in TL: u = np.array(TL['cut'], float); u /= np.linalg.norm(u)
        a = gw[i_imp] - (cp[i_imp] + qrot(Dc[i_imp], tr.rpos('upper', h) - cr)); a /= np.linalg.norm(a)
        vi = a - a.dot(u) * u; vi /= np.linalg.norm(vi)                                       # the haft at the impact: across the blow, on from the arm
        if 'haft' in TL: vi = np.array(TL['haft'], float); vi -= vi.dot(u) * u; vi /= np.linalg.norm(vi)
        ck = np.radians(TL['cock']); rs = np.radians(TL['rest']); ov = np.radians(TL.get('over', 0)); rel = float(TL.get('release', 1.8))
        ph = np.zeros(len(T))
        for k, t in enumerate(T):
            if t <= top0: ph[k] = rs + (ck - rs) * (1 - (1 - smooth((t - wind0) / (top0 - wind0))) ** float(TL.get('lead', 1)))   # back, ahead of the hands
            elif t <= 0:
                # (the head still going back as the hands start forward, then let go: late and fast)
                tau = (t - top0) / (0 - top0); bump = ov * np.sin(np.pi * min(1, tau / 0.45)) if tau < 0.45 else 0
                x = max(0, (tau - 0.12) / 0.88); ph[k] = (ck + bump) * (1 - (x if TL.get('arc') else smooth(x)) ** rel)   # (`arc`: one even arc that is still moving as it lands)
            elif t <= stick: ph[k] = 0
            else: ph[k] = rs * smooth((t - stick) / (last - stick))
        tv = np.cos(ph)[:, None] * vi - np.sin(ph)[:, None] * u
        ax = np.cross(u, vi)                                                                 # the roll axis: face = tv x ax
        # (wound back, the head stands up out of the swing's plane: over the shoulder, and off the line of both forearms)
        if TL.get('lift'):
            tv = tv - ax * (TL['lift'] * smooth((ph - np.radians(40)) / np.radians(80)))[:, None]; tv /= np.linalg.norm(tv, axis=1, keepdims=True)
        # (the upper hand slides: up the haft toward the head as the tool goes back, down to the other hand as it comes in, as a
        # feller's does - the fist on the clip's path is that hand; the tool and the second hand hang `sl` below it)
        slm = float(TL.get('slide', 0)) * arm * np.clip(ph / ck, 0, 1) ** float(TL.get('slideP', 1))
        # in the wood: the head stays where it struck while the fists shift
        L = TL['length']; head0 = gw[i_imp] + L * vi; inw = (T >= 0) & (T <= stick)
        fade = np.where(T < 0, 0, np.where(T <= stick, 1, 1 - smooth((T - stick) / 0.1)))
        gw = gw + (head0 - (L - slm[:, None]) * tv - gw) * fade[:, None]
        # both hands on it: the grip drawn in until the second hand's place is within that arm's reach (softly: no corner)
        o = {'r': 'l', 'l': 'r'}[h]; so = cp + qrot(Dc, tr.rpos('upper', o) - cr); two = TL.get('two', 0.1); R = TL.get('reach', 0.9) * arm
        d = so - (gw - (two + slm)[:, None] * tv); dl = np.linalg.norm(d, axis=1); ex = dl - R; soft = 0.03 * np.log1p(np.exp(np.clip(ex / 0.03, -30, 30)))
        gw = gw + d / dl[:, None] * soft[:, None]
        sh = cp + qrot(Dc, tr.rpos('upper', h) - cr)
        # (never nearer its own shoulder than an arm folds without the forearm lying along the upper arm)
        dn = gw - sh; ln = np.linalg.norm(dn, axis=1); near = float(TL.get('near', 0)) * arm; pushed = np.maximum(0, near - ln).max()
        gw = sh + dn / ln[:, None] * (ln + 0.04 * np.log1p(np.exp(np.clip((near - ln) / 0.04, -30, 30))))[:, None]
        ch[h + 'h'] = qrot(qconj(Dc), gw - sh) / arm
        ch['sl'] = (slm / arm)[:, None]
        ch['tv'] = tv
        meta.update(a=[round(float(x), 4) for x in ax], strike=strike, top=top0, stick=stick, two=two, tool=h,
                    cut=[round(float(x), 3) for x in u], haft=[round(float(x), 3) for x in vi])
        print('impact at clip %.3f s (fist %.1f m/s); it comes in along %s, the haft %s, roll axis %s' % (ci, vmax, np.round(u, 2), np.round(vi, 2), np.round(ax, 2)))
        print('drawn in for the second hand: up to %.2f m; pushed off its shoulder: up to %.2f m; fist from shoulder %.2f..%.2f arm' % (soft.max(), pushed, np.linalg.norm(gw - sh, axis=1).min() / arm, np.linalg.norm(gw - sh, axis=1).max() / arm))
    # ---- quaternions on one side, then the keys
    for k in ('hq', 'tq', 'nq'):
        q = ch[k]
        for i in range(1, len(q)):
            if np.dot(q[i], q[i - 1]) < 0: q[i] = -q[i]
        if q[0][3] < 0: q *= -1
    lever = dict(hp=leg, hq=0.5, tq=0.5, nq=0.3, fl=leg, fr=leg, rh=arm, lh=arm, re=0.15, le=0.15, tv=0.6, sl=arm)
    names = list(ch.keys()); keys = sorted(set([0, len(T) - 1, int(np.argmin(np.abs(T)))] + [int(np.argmin(np.abs(T - k))) for k in gt]))
    def err(keys):
        e = np.zeros(len(T))
        for n in names:
            r = hermite(T[keys], ch[n][keys], T); e = np.maximum(e, np.abs(r - ch[n]).max(1) * lever[n])
        return e
    while True:
        e = err(keys); k = int(np.argmax(e))
        if e[k] < TOL: break
        keys = sorted(set(keys + [k]))
    print('%d samples -> %d keys (within %.1f mm)' % (len(T), len(keys), err(keys).max() * 1000))
    rnd = lambda a, n=4: [round(float(x), n) for x in np.asarray(a).ravel()]
    data = dict(meta); data['t'] = rnd(T[keys]); data['n'] = {n: ch[n].shape[1] for n in names}
    data['ch'] = {n: rnd(ch[n][keys], 5 if n in ('hq', 'tq', 'nq') else 4) for n in names}
    data['planted'] = {s: bool(plant[s].all()) for s in 'lr'}
    os.makedirs(out, exist_ok=True); path = os.path.join(out, rc['name'] + '.js')
    head = '/* Depthcrawl AFK - afk/art/motion/%s.js: %s\n * Made by tools/afk-motion/retarget.py from %s. Do not edit: change the recipe (tools/afk-motion/clips/%s.json) and run it again. */\n' % (rc['name'], rc['about'], rc['credit'], rc['name'])
    open(path, 'w', newline='\n').write(head + '(window.AFKMotionData = window.AFKMotionData || {}).%s = %s;\n' % (rc['name'], json.dumps(data, separators=(',', ':'))))
    print(path, os.path.getsize(path), 'bytes; pelvis drop %.2f..%.2f leg lengths; planted l/r %s' % (ch['hp'][:, 1].min(), ch['hp'][:, 1].max(), data['planted']))

if __name__ == '__main__': main()
