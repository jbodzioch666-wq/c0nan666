"""Finds cut times in a recording for sounds.json: the starts of its hits, or its stretches between silences.

  python -I cuts.py file.wav [--hits=6 --len=0.6] [--parts=4 --min=0.3 --max=2]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import snd


def hits(a, n, ln, gap=0.12, hp=0):
    """The n clearest blows: a fast rise out of quiet; each cut ends when it has died away, at the next blow, or after ln seconds."""
    # (quiet before the start: a recording trimmed right at its blow has that blow found too)
    PRE = 0.06
    a = np.concatenate([np.zeros(int(PRE * snd.SR)), a])
    b = snd.filt(a, hp) if hp else a
    e, h = snd.envelope(b)
    db = 20 * np.log10(e + 1e-6)
    top = db.max()
    w = max(1, int(0.02 / h))
    cand = []
    for i in range(1, len(db) - 1):
        lo = db[max(0, i - int(0.05 / h)):max(1, i - 1)].min() if i > 1 else -90
        if db[i] == db[max(0, i - w):i + w + 1].max() and db[i] > top - 26 and db[i] - lo > 9:
            cand.append((db[i], i))
    cand.sort(reverse=True)
    keep = []
    for v, i in cand:
        if all(abs(i - j) * h > gap for _, j in keep):
            keep.append((v, i))
    order = sorted(j for _, j in keep)
    out = []
    for v, i in keep[:n * 3]:
        s = i
        while s > 0 and db[s] > v - 24 and i - s < 0.06 / h:
            s -= 1
        nx = [j for j in order if (j - i) * h > max(gap, 0.25) and db[j] > v - 14]
        end = min(len(a) / snd.SR, s * h + ln, (nx[0] * h - 0.03) if nx else 1e9)
        k = i
        while k < len(db) - 1 and k * h < end and db[k:k + 8].max() > v - 42:
            k += 1
        end = min(end, k * h + 0.03)
        iso = min(end - s * h, ln)
        if iso > min(0.12, ln * 0.4):
            out.append((v + 12 * iso / ln, round(max(0, s * h - 0.004), 3), round(end, 3)))
    out.sort(reverse=True)
    return sorted((round(max(0, t0 - PRE), 3), round(t1 - PRE, 3)) for _, t0, t1 in out[:n])


def parts(a, n, mn, mx, floor=24):
    """The n loudest stretches between silences (voices)."""
    e, h = snd.envelope(a, 0.03, 0.01)
    db = 20 * np.log10(e + 1e-6)
    on = db > db.max() - floor
    # join gaps under 0.12 s
    out, i = [], 0
    while i < len(on):
        if not on[i]:
            i += 1
            continue
        j = i
        while j < len(on) and on[j:j + 12].any():
            j += 1
        t0, t1 = max(0, i * h - 0.03), min(len(a) / snd.SR, j * h + 0.06)
        i = j + 1
        if t1 - t0 < mn:
            continue
        while t1 - t0 > mx * 1.6:   # a long stretch: cut where it is quietest near mx
            k0, k1 = int((t0 + mx * 0.6) / h), int((t0 + mx) / h)
            c = (k0 + int(np.argmin(db[k0:k1]))) * h
            out.append((t0, c))
            t0 = c
        out.append((t0, min(t1, t0 + mx)))
    sc = [(snd.loud(a[int(x * snd.SR):int(y * snd.SR)], 0.2), x, y) for x, y in out if y - x >= mn]
    sc.sort(reverse=True)
    r = []
    for _, x, y in sc[:n]:   # no long quiet lead: a sound has to start when it is asked for
        q = db[int(x / h):max(int(x / h) + 1, int(y / h))]
        x = max(x, x + int(np.argmax(q > q.max() - 15)) * h - 0.05)
        r.append((round(x, 3), round(y, 3)))
    return sorted(r)


if __name__ == '__main__':
    o = dict(x[2:].split('=') for x in sys.argv[2:])
    a = snd.load(sys.argv[1])
    print('%.2f s' % (len(a) / snd.SR))
    for c in hits(a, int(o['hits']), float(o.get('len', 0.6))) if 'hits' in o else parts(a, int(o.get('parts', 4)), float(o.get('min', 0.3)), float(o.get('max', 2))):
        print(c)
