"""Depthcrawl AFK heroes: the finish mask of a packed body or gear file (afk/art/heroes/<name>.js), worked out and written back into the file as tex.mask.
python mask.py file.js [more.js ...] [options]
The mask is a lossless WebP the size of the normal map: R = plate metal (steel), G = trim metal (brass, gold: borders, rivets, emblem), B = dyed cloth
(surcoat, cape, gambeson, painted shield face); leather, skin, hair, dark sleeves black; R + G + B never over 1. body3d.js recolours by it (finish3d.js).
The other families (finish3d.js famOf): leather: R leather, G metal, B dyed cloth or fur; cloth: R the main cloth, G trim, B the second cloth; wood: R wood,
G fittings, B wraps. R is called steel here in all of them (or: main). For those give --like: the rules below know only metal.
What is what, texel by texel, in this order: steel = the metal map (mr's B) or plain grey of some brightness; trim = metal whose own colour is
yellow (or mr's R near 0); cloth = the dye's hue (crimson) with some colour in it. The head (the points the head bone carries) and skin are left out. Then every
texel takes the vote of its neighbours on the surface (not in the atlas: bakes are full of single wrong texels), edges soft by about a texel.
Options (repeat freely; the later wins):
  --hue cloth:320:14[:minsat[:minval:maxval]]   a kind's hue range in degrees (may pass 0), with least colour and brightness (0..1). kinds: cloth, trim
  --like KIND:#rrggbb[,#rrggbb...]                in place of the rules: every texel is the kind of the colour it is nearest to (repeat, `none` too)
  --bones hand,neck                              what these bones carry is left out (bare hands), as the head and long hair always are
  --smooth 0.008                                 --like reads the colour averaged over so many metres of the surface (dark, noisy cloth beside dark leather)
  --box KIND:x0,y0,z0,x1,y1,z1[:WHAT]            the texels of that box (metres, the file's own frame; the model's right hand on -x) become KIND:
                                                 steel | trim | cloth | none. WHAT limits it to texels that are now steel | trim | cloth | none, or pale
                                                 (little colour, bright), dark, bright, yellow, coloured, h20-50 (that hue, with some
                                                 colour in it), any (default)
  --box KIND:@sh,el[;x0,...][:WHAT]              the same by the bones that carry it (both sides), within the box if one is given
  --box KIND:~r0,r1[:WHAT]                       the same by the distance from the z axis (a round shield's boss and rim)
  --poly KIND:front;x,y;x,y;x,y...[:WHAT]        the same by an outline drawn on the front (or back, or both) view, on what faces that way; front1, back1: only
                                                 what lies outermost there (a coat, not the legs in it). Worked after the boxes, in order
  --soft 0.01                                    the borders fade over so many metres (a border the texture itself leaves unclear)
  --hem 0.05                                     alpha: how near a hem, cuff or border the main stuff is (1 open cloth .. 0.25 at the edge), reaching so far in:
                                                 finish3d.js puts woven and tooled patterns there
  --fill                                         texels that are nothing take the nearest kind on the surface (a piece with no bare leather: a shield)
  --pic mask.png                                 a picture over the atlas: its red / green / blue / black texels are taken as they are, its transparent ones not
  --only steel,cloth                             the kinds this piece has (the others stay black)
  --grey 0.16:0.24                               how colourless and how bright a texel is steel though the metal map does not say so (0: metal map alone)
  --near 0.004   --vote 20                       the vote: neighbours within so many metres, how many (0: none)
  --glow glow.png                                also writes tex.glow (grey, half the size) from a picture over the atlas
  --view out.png                                 a sheet: the atlas, the mask, the mask over the colours, and the piece from the front and back so
  --out other.js                                 write there, not into the file itself   --dry  write nothing
With the mask goes tex.lum: the mean brightness (linear) of the piece's steel, trim and cloth, which body3d divides by, so a finish looks the same on every piece.
The present set (looked at 2026-12-22):
  python mask.py $H/warden.js --box none:-0.24,0.98,-0.3,0.24,1.06,0.3 --box trim:-0.035,0.98,0.1,0.035,1.05,0.3:pale --box none:-1,0.6,-1,-0.4,0.97,1:cloth --box none:0.4,0.6,-1,1,0.97,1:cloth --box none:-1,-1,-1,1,0.085,1
  python mask.py $H/warden_helm.js --box trim:-1,-1,-1,1,1,1:coloured
  python mask.py $H/warden_cape.js --only cloth
  python mask.py $H/warden_sword.js --fill --box none:-0.04,-0.04,-0.04,0.04,0.133,0.04:cloth --box trim:-0.2,-0.3,-0.1,0.2,0.152,0.1:steel
  python mask.py $H/warden_shield.js --fill --box cloth:-0.2,-0.08,-1,0.2,0.345,1 --box trim:-0.112,-0.085,0,0.112,0.2,1:pale --box trim:-0.05,0.2,0,0.05,0.312,1:pale
The seven other classes' present sets: masks7.sh. Line endings are kept as they are."""
import sys, os, json, base64, io, argparse
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
KINDS = ['steel', 'trim', 'cloth']; NAME = {'steel': 1, 'main': 1, 'trim': 2, 'cloth': 3}


def load(path):
    s = open(path, encoding='utf8', newline='').read(); i0 = s.index('= {"') + 2; i1 = s.rindex(';')
    return s[:i0], json.loads(s[i0:i1]), s[i1:]


def arr(o, k, t): return np.frombuffer(base64.b64decode(o[k]), t)


def pic(o, k, R, mode=Image.BILINEAR):
    im = Image.open(io.BytesIO(base64.b64decode(o['tex'][k].split(',')[1]))).convert('RGB')
    if im.size != (R, R): im = im.resize((R, R), Image.LANCZOS if im.width > R else mode)
    return np.asarray(im).astype(np.float32) / 255


def points(o, R, bones=()):
    """each texel's point on the surface (nan: none), and how much of it is head (its bone's, `bones`', long hair), the bone that carries it most, its normal"""
    if 'p' not in o: y, x = np.mgrid[0:R, 0:R] / R; return np.stack([x, y, x * 0], -1), x * 0, x * 0, np.stack([x * 0, x * 0, x * 0 + 1], -1)   # (a flat repeating cloth or leather: a strap)
    b = np.array(o['box']); P = arr(o, 'p', np.uint16).reshape(-1, 3) / 65535 * (b[3:] - b[:3]) + b[:3]; UV = arr(o, 'uv', np.uint16).reshape(-1, 2) / 65535
    I = arr(o, 'i', np.uint32 if o.get('i32') else np.uint16).reshape(-1, 3); head = np.zeros(len(P)); main = np.zeros(len(P))
    if 'hosts' in o and 'head' in o['hosts']:
        si = arr(o, 'si', np.uint8).reshape(-1, 4); sw = arr(o, 'sw', np.uint8).reshape(-1, 4) / 255; main = si[np.arange(len(si)), sw.argmax(1)].astype(float); head = (sw * (si == o['hosts'].index('head'))).sum(1)
        for j, n in enumerate(o['hosts']):
            if n.rstrip('-1') in bones: head = np.maximum(head, np.minimum(1, head + (sw * (si == j)).sum(1)))
        for k in ('hair', 'free'):
            if k in o: head = np.maximum(head, (arr(o, k, np.uint8) > 0) * 1.0)
    NO = arr(o, 'n', np.int8).reshape(len(P), -1)[:, :3] / 127.0; pos = np.full((R, R, 8), np.nan); xy = UV * [R, -R] + [0, R]; V = np.concatenate([P, head[:, None], NO, main[:, None]], 1)
    for q in I:
        p = xy[q]; x0, y0 = np.maximum(np.floor(p.min(0) - 1).astype(int), 0); x1, y1 = np.minimum(np.ceil(p.max(0) + 1).astype(int), R - 1)
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5); (ax, ay), (bx, by), (cx, cy) = p; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-9: continue
        l0 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d; l1 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d; l2 = 1 - l0 - l1
        e = -0.75 / max(abs(d), 1) ** 0.5; m = (l0 >= e) & (l1 >= e) & (l2 >= e); pos[(ys[m] - 0.5).astype(int), (xs[m] - 0.5).astype(int)] = np.concatenate([np.stack([l0[m], l1[m], l2[m]], 1) @ V[q][:, :7], V[q][np.argmax(np.stack([l0[m], l1[m], l2[m]], 1), 1), 7:]], 1)
    return pos[..., :3], np.nan_to_num(pos[..., 3]), np.nan_to_num(pos[..., 7]), np.nan_to_num(pos[..., 4:7])


def hsv(C):
    mx, mn = C.max(-1), C.min(-1); d = np.maximum(mx - mn, 1e-6); r, g, b = C[..., 0], C[..., 1], C[..., 2]
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, (mx - mn) / np.maximum(mx, 1e-3), mx


def inhue(h, a, b): return (h >= a) & (h <= b) if a <= b else (h >= a) | (h <= b)


def views(pos, have, img, H=900, dot=3):
    """the piece from the front and from behind, texel by texel (a quick look, no light)"""
    Q = pos[have]; col = img[have]; lo, hi = Q.min(0), Q.max(0); s = (H - 20) / max(hi[1] - lo[1], (hi[0] - lo[0])); W = int((hi[0] - lo[0]) * s) + 20; out = []; D = [(i, j) for i in range(dot) for j in range(dot)]
    for sg in (1, -1):
        x = ((Q[:, 0] - lo[0]) if sg > 0 else (hi[0] - Q[:, 0])) * s + 10; y = (hi[1] - Q[:, 1]) * s + 10; im = np.full((H * W, 3), 0.25, np.float32)
        k = np.concatenate([np.clip(y.astype(int) + j, 0, H - 1) * W + np.clip(x.astype(int) + i, 0, W - 1) for i, j in D]); z = np.tile(Q[:, 2] * sg, len(D)); o_ = np.argsort(z, kind='stable'); im[k[o_]] = np.tile(col, (len(D), 1))[o_]
        out.append(im.reshape(H, W, 3))
    return np.concatenate(out, 1)


def oklab(C):
    L = np.where(C <= 0.04045, C / 12.92, ((C + 0.055) / 1.055) ** 2.4) @ np.array([[0.4122, 0.2119, 0.0883], [0.5363, 0.6807, 0.2817], [0.0514, 0.1074, 0.6300]]); L = np.cbrt(np.maximum(L, 0))
    return L @ np.array([[0.2105, 1.9780, 0.0259], [0.7936, -2.4286, 0.7828], [-0.0041, 0.4506, -0.8087]])


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('files', nargs='+')
    for k in ('hue', 'box', 'like', 'poly'): ap.add_argument('--' + k, action='append', default=[])
    ap.add_argument('--pic'); ap.add_argument('--soft', type=float, default=0); ap.add_argument('--hem', type=float, default=0); ap.add_argument('--smooth', type=float, default=0); ap.add_argument('--bones', default=''); ap.add_argument('--only', default='steel,trim,cloth'); ap.add_argument('--grey', default='0.16:0.24'); ap.add_argument('--near', type=float, default=0.004)
    ap.add_argument('--vote', type=int, default=20); ap.add_argument('--glow'); ap.add_argument('--view'); ap.add_argument('--out'); ap.add_argument('--fill', action='store_true'); ap.add_argument('--dry', action='store_true')
    a = ap.parse_args([x if not (x.startswith('-') and x[1:2].isdigit()) else ' ' + x for x in sys.argv[1:]])
    for f in a.files:
        pre, o, post = load(f); nim = Image.open(io.BytesIO(base64.b64decode(o['tex']['nrm'].split(',')[1]))); R = nim.width
        pos, head, bone, nor = points(o, R, a.bones.split(',') if a.bones else ()); have = ~np.isnan(pos[..., 0]); C = pic(o, 'col', R); M = pic(o, 'mr', R) if 'mr' in o['tex'] else np.zeros_like(C)
        h, s, v = hsv(C); only = a.only.split(',')
        rng = {'cloth': [318, 14, 0.24, 0.07, 0.75], 'trim': [22, 62, 0.28, 0.2, 1.0]}
        for q in a.hue:
            q = q.split(':'); w = [float(x) for x in q[1:]]; rng[q[0]] = w + rng[q[0]][len(w):]
        w = {k: inhue(h, r[0], r[1]) & (s >= r[2]) & (v >= r[3]) & (v <= r[4]) for k, r in rng.items()}
        gs, gv = [float(x) for x in (a.grey + ':0.24').split(':')[:2]]
        metal = M[..., 2] > 0.5; grey = (s < gs) & (v > gv); body = head < 0.4
        K = np.zeros((R, R), np.int8)   # 0 none, 1 steel, 2 trim, 3 cloth
        K[w['cloth'] & ~metal] = 3; K[(metal | grey) & ~(w['cloth'] & ~metal)] = 1; K[metal & (w['trim'] | (M[..., 0] < 0.4))] = 2; K[~body | (inhue(h, 4, 40) & (s > 0.25) & (v > 0.42) & ~metal & ('hosts' in o))] = 0
        if a.like:
            pr = [(-1 if t.split(':')[0] == 'none' else NAME[t.split(':')[0]], [int(c.lstrip('#')[i:i + 2], 16) / 255 for i in (0, 2, 4)]) for t in a.like for c in t.split(':')[1].split(',')]
            CS = C.copy()
            if a.smooth:
                Q0 = pos[have]; d, ix = cKDTree(Q0).query(Q0, k=60, distance_upper_bound=a.smooth, workers=-1); ok = np.isfinite(d); CS[have] = (C[have][np.where(ok, ix, 0)] * ok[..., None]).sum(1) / np.maximum(ok.sum(1), 1)[:, None]
            lab = oklab(CS) * [0.55, 1.6, 1.6]; pl = oklab(np.array([q[1] for q in pr])) * [0.55, 1.6, 1.6]; K = np.array([q[0] for q in pr], np.int8)[np.argmin(((lab[:, :, None] - pl) ** 2).sum(-1), -1)]; K[~body] = -1
        what = {'any': lambda: np.ones_like(have), 'pale': lambda: (s < 0.22) & (v > 0.45), 'dark': lambda: v < 0.2, 'bright': lambda: v > 0.45, 'yellow': lambda: w['trim'], 'coloured': lambda: (s > 0.38) & (v > 0.05),
                'none': lambda: K <= 0, 'main': lambda: K == 1, 'steel': lambda: K == 1, 'trim': lambda: K == 2, 'cloth': lambda: K == 3}
        which = lambda t: inhue(h, *[float(x) for x in t[1:].split('-')]) & (s > 0.18) & (v > 0.04) if t[0] == 'h' and t[1].isdigit() else what[t]()
        for q in a.box:
            q = q.strip().split(':'); ring = [float(x) for x in q[1][1:].split(',')] if q[1][0] == '~' else None
            if ring: q[1] = '-9,-9,-9,9,9,9'
            by, _, bx = q[1].partition(';') if q[1][0] == '@' else ('', '', q[1]); b = [float(x) for x in (bx or '-9,-9,-9,9,9,9').split(',')]; on = np.isin(bone.astype(int), [j for j, n in enumerate(o['hosts']) if n.rstrip('-1') in by[1:].split(',')]) if by else True; P = np.nan_to_num(pos, nan=1e9); wh = q[2] if len(q) > 2 else 'any'
            m = on & (True if not ring else (np.hypot(P[..., 0], P[..., 1]) >= ring[0]) & (np.hypot(P[..., 0], P[..., 1]) < ring[1])) & np.all((P >= b[:3]) & (P <= b[3:]), -1) & which(wh) & (body | ('hosts' not in o)); K[m] = -1 if q[0] == 'none' else NAME[q[0]]
        if a.poly:
            P = np.nan_to_num(pos, nan=1e9); gx, gy = [np.clip(np.floor(P[..., i] / 0.005).astype(int) + 600, 0, 1199) for i in (0, 1)]; far = {}
            for sg in (1, -1): Z = np.full((1200, 1200), -9.0); np.maximum.at(Z, (gy[have], gx[have]), P[..., 2][have] * sg); far[sg] = ndimage.maximum_filter(Z, 3)
        for q in a.poly:
            q = q.strip().split(':'); side, *pts = q[1].split(';'); pts = [tuple(float(v) for v in t.split(',')) for t in pts]; m = np.zeros((R, R), bool); X, Y = P[..., 0], P[..., 1]; ins = np.zeros((R, R), bool)
            for (ax, ay), (bx, by) in zip(pts, pts[1:] + pts[:1]):
                if ay != by: ins ^= ((ay > Y) != (by > Y)) & (X < (bx - ax) * (Y - ay) / (by - ay) + ax)
            for sg, w in ((1, 'front'), (-1, 'back')):
                if side.rstrip('1') in (w, 'both'): m |= (nor[..., 2] * sg >= -0.02) & ((P[..., 2] * sg > far[sg][gy, gx] - 0.022 - 0.02 * np.minimum(4, np.hypot(nor[..., 0], nor[..., 1]) / np.maximum(np.abs(nor[..., 2]), 1e-3))) if side[-1] == '1' else True)
            m &= ins & have & body & which(q[2] if len(q) > 2 else 'any'); K[m] = -1 if q[0] == 'none' else NAME[q[0]]
        if a.pic:
            A = np.asarray(Image.open(a.pic).convert('RGBA').resize((R, R), Image.NEAREST)).astype(int); m = A[..., 3] > 127; c = A[..., :3]
            K[m] = np.where(c.max(-1) < 60, 0, c.argmax(-1) + 1)[m]
        for i, k in enumerate(KINDS):
            if k not in only: K[K == i + 1] = 0
        if a.fill:
            e = have & (K == 0); g = have & (K > 0); K[e] = K[g][cKDTree(pos[g]).query(pos[e], workers=-1)[1]]
        K[K < 0] = 0
        W = np.stack([K == 1, K == 2, K == 3], -1).astype(np.float32); Q = pos[have]
        if a.vote:   # the neighbours' vote on the surface; a rivet or a thin border of trim counts double
            d, ix = cKDTree(Q).query(Q, k=a.vote, distance_upper_bound=a.near, workers=-1); ok = np.isfinite(d); ix = np.where(ok, ix, 0); wq = W[have]
            m = (wq[ix] * ok[..., None]).sum(1) / np.maximum(ok.sum(1), 1)[:, None]; m[:, 1] *= 2; W[have] = np.clip((m - 0.5) * 4 + 0.5, 0, 1)
        if a.soft:
            T_ = cKDTree(Q); wq = W[have]; k_ = min(160, len(Q)); d, ix = T_.query(Q, k=k_, distance_upper_bound=a.soft, workers=-1); ok = np.isfinite(d) * np.maximum(0, 1 - d / a.soft); ok[~np.isfinite(d)] = 0; W[have] = (wq[np.where(np.isfinite(d), ix, 0)] * ok[..., None]).sum(1) / np.maximum(ok.sum(1), 1e-6)[:, None] * (body[have][:, None])
        H = np.zeros((R, R), np.float32)
        big = lambda P, r, n: cKDTree(P).query_ball_point(P, r, workers=-1, return_length=True) >= n * (R / 1024.0) ** 2
        if a.hem:
            wq = W[have][:, 0]; nq = nor[have]; T_ = cKDTree(Q); g = wq > 0.5; far_ = np.full(len(Q), 9.0); rest = Q[~g][:]; rest = rest[big(rest, 0.012, 60)] if len(rest) else rest
            if len(rest): far_[g] = cKDTree(rest).query(Q[g], workers=-1)[0]
            pick = np.random.default_rng(1).permutation(len(Q))[:120000]; dd, ii = cKDTree(Q[pick]).query(Q, k=24, distance_upper_bound=0.011, workers=-1); ok = np.isfinite(dd); fold = np.linalg.norm((nq[pick][np.where(ok, ii, 0)] * ok[..., None]).sum(1), axis=1) / np.maximum(ok.sum(1), 1) < 0.5   # (cloth that turns right round within a centimetre: its edge)
            fold = Q[fold]; fold = fold[big(fold, 0.02, 90)] if len(fold) else fold   # (specks and pinholes have no hem)
            if len(fold) > 50: far_ = np.minimum(far_, cKDTree(fold).query(Q, workers=-1)[0])
            H[have] = np.clip(1 - far_ / a.hem, 0, 1) * g
        W *= have[..., None]; near = ndimage.distance_transform_edt(~have, return_distances=False, return_indices=True); W = W[tuple(near)]; H = H[tuple(near)]   # (the margins round the islands)
        W = W / np.maximum(W.sum(-1, keepdims=True), 1); W8 = (np.round(W * 8) * 31.875).astype(np.uint8)
        bio = io.BytesIO(); Image.fromarray(np.concatenate([W8, (np.round((1 - 0.75 * H) * 51) * 5).astype(np.uint8)[..., None]], -1) if a.hem else W8).save(bio, 'WEBP', lossless=True, exact=True, quality=100, method=6); o['tex']['mask'] = 'data:image/webp;base64,' + base64.b64encode(bio.getvalue()).decode()
        lin = np.where(C <= 0.04045, C / 12.92, ((C + 0.055) / 1.055) ** 2.4) @ np.array([0.2126, 0.7152, 0.0722]); o['tex']['lum'] = [round(float((lin * W[..., i])[have].sum() / max(W[..., i][have].sum(), 1)), 4) for i in range(3)]
        if a.glow:
            bg = io.BytesIO(); Image.open(a.glow).convert('L').resize((R // 2, R // 2), Image.LANCZOS).convert('RGB').save(bg, 'WEBP', quality=88, method=6); o['tex']['glow'] = 'data:image/webp;base64,' + base64.b64encode(bg.getvalue()).decode()
        print(os.path.basename(f), R, 'share of the surface:', ' '.join('%s %.2f' % (k, W[have][:, i].mean()) for i, k in enumerate(KINDS)), 'lum', o['tex']['lum'], 'mask', len(bio.getvalue()), 'bytes')
        if a.view:
            ov = C * 0.35 + W * 0.65; S = 900; r = lambda A: np.asarray(Image.fromarray((np.clip(A, 0, 1) * 255).astype(np.uint8)).resize((S, S))) / 255.0
            row = np.concatenate([r(C), r(W), r(ov)], 1); vw = np.concatenate([views(pos, have, C, S), views(pos, have, ov, S)], 1); vw = vw[:, :max(row.shape[1], vw.shape[1])]; X = max(row.shape[1], vw.shape[1])
            pad = lambda A: np.pad(A, ((0, 0), (0, X - A.shape[1]), (0, 0))); vp = a.view if len(a.files) == 1 else a.view.replace('.png', '_' + os.path.basename(f)[:-3] + '.png')
            Image.fromarray((np.clip(np.concatenate([pad(row), pad(vw)], 0), 0, 1) * 255).astype(np.uint8)).save(vp)
        if not a.dry: open(a.out or f, 'w', encoding='utf8', newline='').write(pre + json.dumps(o, separators=(',', ':')) + post)


if __name__ == '__main__': main()
