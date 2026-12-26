"""Depthcrawl AFK mummies: the three rigged bodies and the staff in one file for the page (afk/src/foeskin3d.js says how it is read).
python pack.py outdir [--col 1536] [--nrm 1024] [--mr 512] [--only plain]
outdir: <mummy|mummyking|mummypriest>_rig.json (stage3), _col.png _nrm.png _mr.png; staff.npz + staff_*.png (staff.py). Writes afk/art/foes/mummy.js."""
import sys, os, json, base64, io, argparse, subprocess
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import cloth
ap = argparse.ArgumentParser(); ap.add_argument('outd'); ap.add_argument('--col', type=int, default=1536); ap.add_argument('--nrm', type=int, default=1024); ap.add_argument('--mr', type=int, default=512)
ap.add_argument('--q', default='80,76,80'); ap.add_argument('--art', default=None); ap.add_argument('--only', default=None)
a = ap.parse_args(); HERE = os.path.dirname(os.path.abspath(__file__)); BODY = {'plain': 'mummy', 'royal': 'mummyking', 'priest': 'mummypriest'}; QU = [int(v) for v in a.q.split(',')]
b = lambda x: base64.b64encode(np.ascontiguousarray(x).tobytes()).decode(); SPECS = os.path.join(HERE, '..', 'afk-heroes', 'spec')
def tex(im, size, q):
    im = (Image.open(im) if isinstance(im, str) else im).convert('RGB')
    if im.width != size: im = im.resize((size, size), Image.LANCZOS)
    f = io.BytesIO(); im.save(f, 'WEBP', quality=q, method=6); return 'data:image/webp;base64,' + base64.b64encode(f.getvalue()).decode()
def geo(P, N, UV, I):
    lo, hi = P.min(0), P.max(0); assert len(P) < 65536
    return {'box': [round(float(x), 5) for x in [*lo, *hi]], 'p': b(np.round((P - lo) / (hi - lo) * 65535).astype(np.uint16)), 'n': b(np.round(N * 127).astype(np.int8)), 'uv': b(np.round(np.clip(UV, 0, 1) * 65535).astype(np.uint16)), 'i': b(I.astype(np.uint16))}
def weights(R, S, P, CL):
    """No share of the hips - nor of the other leg - on a shin: it hangs on its own bones (the duergar's and ogre's fault), unless it is hanging cloth (spec `cloths`)."""
    si = np.array(R['si']); sw = np.array(R['sw'], float); H = R['hosts']; J = R['joints']; ix = {n: H.index(n) for n in H}; W = np.zeros((len(P), len(H))); np.add.at(W, (np.arange(len(P))[:, None], si), sw); cloth = np.zeros(len(P), bool); cloth[list(CL)] = True
    n = 0
    for s, o, c in ((-1, 1, 'R'), (1, -1, 'L')):
        kn = J['knee' + c][1]; side = (P[:, 0] * s > 0) & ~cloth; t = np.clip((P[:, 1] - (kn + 0.03)) / 0.22, 0, 1)   # (0 at the knee and under it, all it had a hand and more above)
        m = side & (P[:, 1] < kn + 0.25); before = W[m][:, ix['hips']].copy()
        for h in ('hips', 'torsoIn', 'neck', 'head'): W[m, ix[h]] *= t[m]
        for h in ('hip%d', 'knee%d', 'ankle%d'): W[side & (P[:, 1] < J['hip' + c][1] - 0.05), ix[h % o]] = 0
        n += int((before > 0.02).sum())
        low = side & (P[:, 1] < kn - 0.14); W[low, ix['hip%d' % s]] = 0
    e = W.sum(1); bad = e < 1e-6
    if bad.any():   # (what is left with nothing: its nearest bone of the leg)
        for i in np.where(bad)[0]: W[i, ix[('knee%d' if P[i, 1] > J['ankleR'][1] else 'ankle%d') % (-1 if P[i, 0] < 0 else 1)]] = 1
    W /= W.sum(1, keepdims=True); o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w /= w.sum(1, keepdims=True); w8 = np.floor(w * 255).astype(int); w8[:, 0] += 255 - w8.sum(1); print('  shin points freed of the hips', n, 'cloth', int(cloth.sum())); return o, w8
out = {'bodies': {}}
for rank, name in BODY.items():
    if a.only and rank not in a.only.split(',') or not os.path.exists(os.path.join(a.outd, name + '_rig.json')): continue
    f = lambda s: os.path.join(a.outd, name + s); R = json.load(open(f('_rig.json'))); S = json.load(open(os.path.join(SPECS, name + '.json'))); P, N, UV = (np.array(R[k], float) for k in ('pos', 'nrm', 'uv')); I = np.array(R['idx']); cp = np.asarray(Image.open(f('_col_clean.png')).convert('RGB')).astype(float) / 255; hh = len(cp); C = cp[np.clip(((1 - UV[:, 1]) * hh).astype(int), 0, hh - 1), np.clip((UV[:, 0] * hh).astype(int), 0, hh - 1)]
    CL, _, _ = cloth.cloths(S, R, P, I, C, 0); si, sw = weights(R, S, P, CL)
    o = {'h': S.get('height', 1.75)}; o['hosts'] = list(R['hosts']); o['joints'] = {k: [round(x, 5) for x in v] for k, v in R['joints'].items()}
    tmp = f('_h0.json'); json.dump({'pos': P.ravel().tolist(), 'index': I.tolist(), 'si': si.ravel().tolist(), 'sw': sw.ravel().tolist(), 'joints': R['joints'], 'hosts': R['hosts'], 'h': o['h'], 'rod': 0.013}, open(tmp, 'w'))
    print(' ', subprocess.run(['node', os.path.join(HERE, 'hands.js'), tmp, f('_h1.json')], capture_output=True, text=True).stdout.strip()); h = json.load(open(f('_h1.json'))); os.remove(tmp); os.remove(f('_h1.json'))
    if 'bones' in h: si, sw = np.array(h['si']).reshape(-1, 4), np.array(h['sw']).reshape(-1, 4); o['bones'] = [dict(q, k='finger') for q in h['bones']]; o['hands'] = h['hands']
    nb = len(R['hosts']) + len(o.get('bones', [])); CL, cb, cut = cloth.cloths(S, R, P, I, C, nb); I = I.reshape(-1, 3)[~cut].ravel(); print('  cut', cut.sum()); W4 = [list(zip(a_, b_)) for a_, b_ in zip(si.tolist(), (sw / 255).tolist())]
    for i_, w_ in CL.items(): W4[i_] = w_
    rp, rn, rt, rf, rw, rb = cloth.ribbons(rank, R, P, N, C, UV, nb + len(cb)); UV = np.c_[UV[:, 0], cloth.BAND + UV[:, 1] * (1 - cloth.BAND)]; I = np.r_[I, (rf + len(P)).ravel()]; P, N, UV = np.r_[P, rp], np.r_[N, rn], np.r_[UV, rt]; W4 += rw; o['bones'] = o.get('bones', []) + cb + rb
    si = np.zeros((len(P), 4), int); sw = np.zeros((len(P), 4))
    for i_, w_ in enumerate(W4): w_ = sorted(w_, key=lambda q: -q[1])[:4]; si[i_, :len(w_)] = [q[0] for q in w_]; sw[i_, :len(w_)] = [q[1] for q in w_]
    sw = np.floor(sw / sw.sum(1, keepdims=True) * 255).astype(int); sw[:, 0] += 255 - sw.sum(1); assert len(R['hosts']) + len(o['bones']) < 256; o.update(geo(P, N, UV, I))
    o['si'], o['sw'] = b(si.astype(np.uint8)), b(sw.astype(np.uint8)); o['tex'] = {'col': tex(cloth.atlas(Image.open(f('_col.png')), rank, 'col'), a.col, QU[0]), 'nrm': tex(cloth.atlas(Image.open(f('_nrm.png')), rank, 'nrm'), a.nrm, QU[1]), 'mr': tex(cloth.atlas(Image.open(f('_mr.png')), rank, 'mr'), a.mr, QU[2])}
    out['bodies'][rank] = o; print(rank, len(P), 'points', len(I) // 3, 'triangles', {k: len(v) // 1024 for k, v in o['tex'].items()}, 'KB; points', sum(len(o[k]) for k in ('p', 'n', 'uv', 'i', 'si', 'sw')) // 1024, 'KB')
sf = os.path.join(a.outd, 'staff.npz')
if os.path.exists(sf): z = np.load(sf); s = geo(z['P'], z['N'], z['UV'], z['I']); s['tex'] = {'col': tex(os.path.join(a.outd, 'staff_colf.png'), 512, 84), 'nrm': tex(os.path.join(a.outd, 'staff_nrm.png'), 512, 80), 'mr': tex(os.path.join(a.outd, 'staff_mr.png'), 256, 85)}; out['staff'] = s; print('staff', len(z['P']), len(z['I']) // 3)
art = a.art or os.path.join(HERE, '..', '..', 'afk', 'art', 'foes'); os.makedirs(art, exist_ok=True); p = os.path.join(art, 'mummy.js')
open(p, 'w', newline='\n').write('/* Depthcrawl AFK: the mummies of the Barrow Downs and the Necropolis (three bodies, a staff). FLUX pictures -> TRELLIS.2 image-to-3D -> tools/afk-mummy. Read by src/foeskin3d.js; metres, bound in the A-pose. */\n(window.AFKArt = window.AFKArt || {}).foe_mummy = %s;\n' % json.dumps(out, separators=(',', ':')))
print(p, round(os.path.getsize(p) / 1e6, 2), 'MB')
