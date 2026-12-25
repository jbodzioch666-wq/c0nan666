"""Depthcrawl AFK - tools/afk-motion/folk.py: what the two-legged foes' own motion (afk/src/foe_folk3d.js) needs beside blows.py's clips.

  python -P folk.py clips/foe_run.json       a jog's cycle   -> afk/art/motion/foe_run.js (the channels walkcycle.py explains; it wants a walk with both feet down in turn)
  python -P folk.py clips/foe_claw.json      blows with bare hands, both arms recorded -> afk/art/motion/foe_claw.js

Kind `run`: file (CMU, BVH), fps, keys, l / r: [this foot comes down, comes down again] (frames), up {l, r}: frames after it came down when it leaves.
Kind `bare`: as blows.py's recipes (files, takes with file, clip, from, to, time, in, out, sm, share, lean, bend, feet, heel, hip) with
  guard   {turn [pitch, yaw, roll] of the hips, chest and head [..] further (degrees), hip, feet, rh, re, lh, le (metres, chest's frame)}
  arms    how much of the recorded right and left arm is taken in the blow ([1, 1]); fistr, fistl [[t, x, y, z] ...] metres the fists are moved (chest's frame)
  both    the left arm does what the right one does, mirrored (a blow with both fists)
  mirror  a second take of this name: the same with the other hand
Channels as blows.py's, but lh and le lie in the CHEST's frame too, and there is no blade: hands hr, hl: how far each is bent (radians: > 0 the palm toward the forearm's inside)."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import blows as B, walkcycle as C
from bvhanim import Bvh
from glbanim import qmul, qconj, qrot, qnorm
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', 'afk', 'art', 'motion')
rnd = lambda x, d: [round(float(v), d) for v in np.asarray(x).ravel()]

def write(J, data):
    p = os.path.join(OUT, J['name'] + '.js'); head = '/* Depthcrawl AFK - afk/art/motion/%s.js: %s\n * Made by tools/afk-motion/folk.py from %s. Do not edit: change the recipe (tools/afk-motion/clips/%s.json) and run it again. */\n' % (J['name'], J['about'], J['credit'], J['name'])
    open(p, 'w', newline='\n').write(head + '(window.AFKMotionData = window.AFKMotionData || {}).%s = %s;\n' % (J['name'], json.dumps(data, separators=(',', ':')))); print(p, os.path.getsize(p), 'bytes')

def run(J):
    K = J['keys']; fps = J['fps']; g = Bvh(os.path.join(J['dir'], J['file']), fps=fps); R = g.rest(); W = {k: v[1:] for k, v in g.world['pos'].items()}; Q = {k: v[1:] for k, v in g.world['rot'].items()}; n = len(W['pelvis'])
    mid = 0.5 * (W['thigh_l'] + W['thigh_r']); leg = np.mean([np.linalg.norm(R['pos']['thigh_' + s][0] - R['pos']['calf_' + s][0]) + np.linalg.norm(R['pos']['calf_' + s][0] - R['pos']['foot_' + s][0]) for s in 'lr'])
    d = mid[-20] - mid[20]; yaw = np.arctan2(d[0], d[2]); f = np.array([np.sin(yaw), 0, np.cos(yaw)]); left = np.array([np.cos(yaw), 0, -np.sin(yaw)]); qf = np.array([[0, np.sin(yaw / 2), 0, np.cos(yaw / 2)]])
    turn = lambda k: qmul(np.repeat(qconj(qf), n, 0), qmul(Q[k], np.repeat(qconj(R['rot'][k]), n, 0))); x = np.arange(K) / K; o = np.arange(n); c = {}; offs = []
    c0, c1 = J['l']; T = c1 - c0; at = lambda a, p: np.stack([np.interp(p, o, a[:, i]) for i in range(a.shape[1])], 1); t = c0 + x * T
    A = mid @ f; v = (A[c1] - A[c0]) / T; hp = np.stack([mid @ left, mid[:, 1], A - v * o], 1); hp = C.smooth(hp, 1.5)
    def closed(a, k0, k1): q = at(a, k0 + x * (k1 - k0)); e = at(a, np.array([k1], float)) - at(a, np.array([k0], float)); return q - np.outer(x - 0.5, e[0])
    c['hp'] = closed(hp, c0, c1) / leg
    for nm, k in (('hr', 'pelvis'), ('tr', 'spine_03'), ('nr', 'Head')): c[nm] = closed(C.smooth(C.euler(turn(k)), 1.5), c0, c1)
    qc = qmul(Q['spine_03'], np.repeat(qconj(R['rot']['spine_03']), n, 0))
    for s in 'lr':
        k0, k1 = J[s]; Ts = k1 - k0; up = J['up'][s]; offs.append(up / Ts); u = W['ball_' + s] - W['foot_' + s]; pit = C.smooth(-np.arcsin(np.clip(u[:, 1] / np.linalg.norm(u, axis=1), -1, 1))[:, None], 1.0); pit = pit - np.median(pit[k0 + 5:k0 + 12])
        own = x if s == 'l' else (x - 0.5) % 1.0; idx = k0 + own * Ts; c['p' + s] = at(pit, idx)
        a = W['foot_' + s] @ f; y = W['foot_' + s][:, 1]; ao, an = a[k0 + up], a[k1]; yo, yn = y[k0 + up], y[k1]; go = np.clip((np.interp(idx, o, a) - ao) / (an - ao), 0, 1); hi = np.maximum(0, np.interp(idx, o, y) - (yo + (yn - yo) * go)) / leg; far = own < up / Ts; go[far] = 1; hi[far] = 0
        if s == 'l': pass
        c['s' + s] = np.stack([go, hi], 1)
        up_ = W['lowerarm_' + s] - W['upperarm_' + s]; lo = W['hand_' + s] - W['lowerarm_' + s]; un = lambda z: z / np.linalg.norm(z, axis=1, keepdims=True); a1 = un(qrot(qconj(qc), up_)); a2 = un(qrot(qconj(qc), lo)); sg = 1 if s == 'l' else -1
        c['a' + s] = closed(C.smooth(np.stack([np.arctan2(a1[:, 2], -a1[:, 1]), np.arctan2(sg * a1[:, 0], np.hypot(a1[:, 1], a1[:, 2])), np.arccos(np.clip((a1 * a2).sum(1), -1, 1))], 1), 1.5), c0, c1)
    h0 = R['pos']['thigh_l'][0, 1] - min(R['pos']['ball_l'][0, 1], R['pos']['ball_r'][0, 1]); lo = min(W['ball_l'][:, 1].min(), W['ball_r'][:, 1].min()); c['hp'][:, 1] -= (h0 + lo) / leg; c['hp'][:, 0] -= c['hp'][:, 0].mean(); c['hp'][:, 2] -= c['hp'][:, 2].mean()
    for k in ('hr', 'tr', 'nr'): c[k][:, 1:] -= c[k][:, 1:].mean(0)
    c = C.evened(c, J.get('even', 1), K); r = 2; ix = np.arange(-r, K + r + 1) % K
    for k, q in c.items(): print('  %s' % k, ' '.join('%.3f..%.3f' % (q[:, i].min(), q[:, i].max()) for i in range(q.shape[1])))
    pace = v * fps / leg; print('leg %.3f pace %.2f step %.2f off %.3f' % (leg, pace, v * T / 2 / leg, np.mean(offs)))
    write(J, {'v': 3, 'kind': 'cycle', 'n': {k: q.shape[1] for k, q in c.items()}, 'takes': [{'name': 'jog', 'off': round(float(np.mean(offs)), 3), 'step': round(float(v * T / 2 / leg), 3), 'pace': round(float(pace), 3), 'mid': 0, 't': [round(i / K, 5) for i in range(-r, K + r + 1)], 'ch': {k: rnd(q[ix], 4) for k, q in c.items()}}]})

M3 = np.array([-1, 1, 1.0]); MQ = np.array([1, -1, -1, 1.0])
class Src(B.Src):
    def two(self, clip, t):
        a = self.at(clip, t); fr = self.c[clip]; x = np.clip(np.atleast_1d(t) * 60, 0, len(fr['t']) - 1.001); i = np.floor(x).astype(int); u = (x - i)[:, None]; P = lambda k: fr['pos'][k][i] * (1 - u) + fr['pos'][k][i + 1] * u; rp = self.r['pos']; one = np.ones((len(x), 1)); c = a['cq']
        for s in 'rl':
            sh = P('spine_03') + qrot(c, one * (rp['upperarm_' + s][0] - rp['spine_03'][0])); w = P('hand_' + s); e = P('lowerarm_' + s); fist = w + B.unit(w - e) * B.FIST * 0.9; ax = B.unit(fist - sh); el = e - sh; el = B.unit(el - ax * np.sum(el * ax, -1, keepdims=True)); a[s + 'h'] = qrot(qconj(c), fist - sh); a[s + 'e'] = qrot(qconj(c), el)
        return a

def bare(J):
    srcs = {}; root = 'C:/Users/c0nan/Tools/anim/quaternius'; src = lambda f: srcs.get(f) or srcs.setdefault(f, Src(os.path.join(root, J['files'][f]))); G = J['guard']; s = src(list(J['files'])[0]); leg, arm = s.leg, s.arm; one = lambda v: np.array([v], float); E = lambda v: B.euler(*[np.array([float(q)]) for q in v])
    ghq = E(G['turn']); gcq = qnorm(qmul(ghq, E(G['chest']))); gtq = qnorm(qmul(qconj(ghq), gcq)); gnq = qnorm(qmul(qconj(gcq), E(G.get('look', [4, 0, 0])))); F0 = {k: np.array(G['feet'][k], float) for k in 'lr'}
    base = dict(hp=one(G['hip']), hq=ghq, tq=gtq, nq=gnq, rh=one(G['rh']), re=B.unit(one(G['re'])), lh=one(G['lh']), le=B.unit(one(G['le']))); takes = []; FPS = B.FPS
    def feet(tk, T):
        o = {}
        for k in 'lr':
            x, z, yaw = F0[k]; X = np.full(len(T), x); Z = np.full(len(T), z); W = np.full(len(T), yaw); Y = np.zeros(len(T))
            for t0, t1, nx, nz, ny, hi in tk.get('feet', {}).get(k, []):
                u = np.clip((T - t0) / (t1 - t0), 0, 1); e = u ** 3 * (10 - 15 * u + 6 * u * u); nx, nz, ny = F0[k][0] + nx, F0[k][1] + nz, F0[k][2] + ny; X += (nx - x) * e; Z += (nz - z) * e; W += (ny - yaw) * e; Y += hi * (np.sin(np.pi * u ** 0.85) ** 1.6); x, z, yaw = nx, nz, ny
            pt = B.track(tk.get('heel', {}).get(k), T, 1)[:, 0] * B.D2R; o['f' + k] = np.stack([X / leg, Y / leg, Z / leg, W * B.D2R, pt], 1)
        return o
    def finish(name, T, ch, F, meta):
        O = dict(hp=ch['hp'] / leg, hq=ch['hq'], tq=ch['tq'], nq=ch['nq'], rh=ch['rh'] / arm, re=ch['re'], lh=ch['lh'] / arm, le=ch['le'], **F); n = len(T)
        for k in ('hq', 'tq', 'nq'): O[k] = B.oneside(O[k]); O[k] = O[k] if O[k][0][3] >= 0 else -O[k]
        lever = dict(hp=leg, hq=0.5, tq=0.5, nq=0.3, fl=leg, fr=leg, rh=arm, re=0.15, lh=arm, le=0.15); keys = sorted({0, n - 1, int(np.argmin(np.abs(T)))})
        while n > 2:
            e = np.zeros(n)
            for k in O: e = np.maximum(e, np.abs(B.hermite(T[keys], O[k][keys], T) - O[k]).max(1) * lever[k])
            q = int(np.argmax(e))
            if e[q] < 0.006: break
            keys = sorted(set(keys + [q]))
        takes.append(dict(name=name, first=round(float(T[0]), 4), last=round(float(T[-1]), 4), **meta, t=rnd(T[keys], 4), ch={k: rnd(O[k][keys], 5 if k in ('hq', 'tq', 'nq') else 4) for k in O})); return len(keys)
    T = np.array([0, 1.0]); finish('guard', T, {k: np.repeat(v, 2, 0) for k, v in base.items()}, feet({}, T), dict(free=0, kind='guard', far=0, go=0))
    for tk in J['takes']:
        s = src(tk['file']); T = np.arange(int(round(tk['from'] * FPS)), int(round(tk['to'] * FPS)) + 1) / FPS; n = len(T); sg = tk.get('sm', 0.03); ct = B.pchip([k[0] for k in tk['time']], [k[1] for k in tk['time']], np.clip(T, tk['time'][0][0], tk['time'][-1][0])); c = s.two(tk['clip'], ct); b = {k: np.repeat(v, n, 0) for k, v in base.items()}
        i, o = tk['in'], tk['out']; w = B.smooth((T - i[0]) / (i[1] - i[0])) * (1 - B.smooth((T - o[0]) / (o[1] - o[0]))); sh = tk.get('share', 1); ar = tk.get('arms', [1, 1]); ch = {}
        ch['hq'] = B.bell(B.mix(b['hq'], c['hq'], w * sh, True), sg, True); cq = B.mix(np.repeat(gcq, n, 0), B.upright(c['cq'], tk.get('lean', 1)), w * sh, True); cq = B.bell(qnorm(qmul(cq, B.euler(*B.track(tk.get('bend'), T, 3).T))), sg, True)
        ch['tq'] = qnorm(qmul(qconj(ch['hq']), cq)); look = B.mix(np.repeat(qmul(gcq, gnq), n, 0), qmul(c['cq'], c['nq']), w * 0.3, True); ch['nq'] = qnorm(qmul(qconj(cq), B.bell(look, sg, True))); ch['hp'] = b['hp'] + B.bell(B.track(tk.get('hip'), T, 3), sg)
        if tk.get('both'): c['lh'] = c['rh'] * M3; c['le'] = c['re'] * M3
        for q, k in enumerate('rl'):
            ch[k + 'h'] = B.bell(B.mix(b[k + 'h'], c[k + 'h'], w * ar[q]) + B.track(tk.get('fist' + k), T, 3), sg); ch[k + 'e'] = B.unit(B.bell(B.mix(b[k + 'e'], c[k + 'e'], w * ar[q]), sg * 1.5))
        F = feet(tk, T); i0 = int(np.argmin(np.abs(T))); pel = s.r['pos']['pelvis'][0]; piv = s.r['pos']['spine_03'][0]; fist = B.chestpt(ch, cq, pel, piv, s.r['pos']['upperarm_r'][0], s.hipy) + qrot(cq, ch['rh']); sp = np.linalg.norm(np.gradient(fist, T, axis=0), axis=1); meta = dict(free=tk['free'], kind='blow', far=round(float(fist[i0][2]) / leg, 3), go=round(float(ch['hp'][i0][2]) / leg, 3))
        nk = finish(tk['name'], T, ch, F, meta); rl = np.linalg.norm(ch['rh'], axis=1) / arm; print('%-7s %.2f..%.2f s, %d keys; fist %.1f m/s at the hit, most %.1f at %.2f; %.2f m before the hips, %.2f aside, %.2f high; right arm %.2f-%.2f of its length' % (tk['name'], T[0], T[-1], nk, sp[i0], sp.max(), T[np.argmax(sp)], fist[i0][2] - ch['hp'][i0][2], fist[i0][0], fist[i0][1], rl.min(), rl.max()))
        if tk.get('mirror'):   # (from the guard's own feet: the turns and arms mirrored, eased back into the unmirrored guard at both ends by the game)
            m = dict(hp=ch['hp'] * M3, hq=ch['hq'] * MQ, tq=ch['tq'] * MQ, nq=ch['nq'] * MQ, rh=ch['lh'] * M3, re=ch['le'] * M3, lh=ch['rh'] * M3, le=ch['re'] * M3); f1 = np.array([-1, 1, 1, -1, 1.0]); finish(tk['mirror'], T, m, dict(fl=F['fr'] * f1, fr=F['fl'] * f1), dict(meta, left=1))
    write(J, dict(v=3, bare=1, leg=round(leg, 4), arm=round(arm, 4), n={k: len(takes[0]['ch'][k]) // 2 for k in takes[0]['ch']}, takes=takes))

if __name__ == '__main__':
    J = json.load(open(sys.argv[1], encoding='utf8')); (run if J['kind'] == 'run' else bare)(J)
