# Depthcrawl AFK heroes: stage2.py runs this after smart_project when UVSPLIT is set. The unwrap of a smoothed copy lays an arm over the hip it hangs
# before in one island: 2-5% of the faces shared their texels with faces elsewhere on the body (a hand's skin on a vest, dark notches in a hairline).
# Island by island, face by face outward from the first, whatever would lie over a face 1.2 cm or more away goes to a sheet of its own beside it.
def uvsplit(lm, np, S=3000):
    nf = len(lm.polygons); tri = np.empty(nf * 3, np.int64); lm.loops.foreach_get('vertex_index', tri); tri = tri.reshape(-1, 3); co = np.empty(len(lm.vertices) * 3, np.float32); lm.vertices.foreach_get('co', co); co = co.reshape(-1, 3); cen = co[tri].mean(1)
    L = lm.uv_layers.active.data; uv = np.empty(nf * 6, np.float32); L.foreach_get('uv', uv); uv = uv.reshape(nf, 3, 2); ek = {}; nb = [[] for _ in range(nf)]; q = np.round(uv * 1e5).astype(np.int64)
    for f in range(nf):
        for i in range(3):
            a, b = (tri[f, i], *q[f, i]), (tri[f, i - 1], *q[f, i - 1]); k = (a, b) if a < b else (b, a); o = ek.get(k)
            if o is None: ek[k] = f
            else: nb[f].append(o); nb[o].append(f)
    def cells(f):
        p = uv[f] * S; x0, y0 = np.floor(p.min(0)).astype(int); x1, y1 = np.ceil(p.max(0)).astype(int); xs, ys = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); X, Y = xs + .5, ys + .5; (ax, ay), (bx, by), (cx, cy) = p; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-9: return []
        a = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / d; b = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / d; m = (a > .03) & (b > .03) & (1 - a - b > .03); return list(zip(xs[m].tolist(), ys[m].tolist()))
    lay = np.full(nf, -1); sheets = [dict() for _ in range(6)]
    for s in range(nf):
        if lay[s] >= 0: continue
        todo = [(s, 0)]; i = 0
        while i < len(todo):
            f, want = todo[i]; i += 1
            if lay[f] >= 0: continue
            cs = cells(f); order = [want] + [k for k in range(6) if k != want]
            for k in order:
                if all(o is None or np.linalg.norm(cen[o] - cen[f]) < 0.012 for o in (sheets[k].get(c) for c in cs)): break
            lay[f] = k; sheets[k].update((c, f) for c in cs); todo += [(g, k) for g in nb[f] if lay[g] < 0]
    print('uvsplit: faces on sheets', np.bincount(lay, minlength=6).tolist()); uv[..., 0] += lay[:, None] * 2.0; L.foreach_set('uv', uv.astype(np.float32).ravel()); lm.update()
