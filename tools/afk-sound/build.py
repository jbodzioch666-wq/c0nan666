"""Cuts the recordings named in sounds.json, evens them out and packs them as afk/art/sound/<group>.js.

  python -I build.py <folder with the sources> [--only=slot,...] [--groups=group,...] [--sheets=DIR] [--wav=DIR]

sounds.json (README.md explains it): {"sources": {id: {file, name, author, page, licence}}, "slots": {name: {group, takes: [...]}}}"""
import sys, os, json, base64, tempfile, re
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import numpy as np
from scipy.signal import resample_poly
import snd

OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'afk', 'art', 'sound'))
T = json.load(open(os.path.join(HERE, 'sounds.json'), encoding='utf8'))
args = [a for a in sys.argv[1:] if not a.startswith('--')]
opt = dict((a[2:].split('=', 1) + ['1'])[:2] for a in sys.argv[1:] if a.startswith('--'))
SRC = args[0]
only = set(opt['only'].split(',')) if 'only' in opt else None
grp = set(opt['groups'].split(',')) if 'groups' in opt else None   # (only these files are written again)


def layer(L):
    a = snd.load(os.path.join(SRC, T['sources'][str(L['src'])]['file']))
    t0, t1 = L['cut']
    pad = int(0.05 * snd.SR)
    i0, i1 = int(t0 * snd.SR), int(t1 * snd.SR)
    x = a[max(0, i0 - pad):i1 + pad]
    x = snd.filt(x, L.get('hp', 45), L.get('lp', 0))
    p0 = i0 - max(0, i0 - pad)
    x = x[p0:p0 + i1 - i0]
    if L.get('rev'):
        x = x[::-1]
    x = snd.pitch(x, L.get('rate', 1))
    return snd.fades(x, L.get('in', 0.004), L.get('out', min(0.25, 0.35 * len(x) / snd.SR)))


def take(K, S):
    if 'layers' not in K:
        x = layer(K)
    else:
        parts = []
        for L in K['layers']:
            y = layer(L)
            y = y * 10 ** ((-20 + L.get('db', 0) - snd.loud(y)) / 20)
            parts.append((int(L.get('at', 0) * snd.SR), y))
        x = np.zeros(max(i + len(y) for i, y in parts))
        for i, y in parts:
            x[i:i + len(y)] += y
    return x


def bed(K, S):
    """A loop: the tail is laid over the head (equal power), then a little of each end is added on the outside, so a decoder's own
    few milliseconds of padding never fall inside the loop points."""
    x = take(dict(K, **{'in': 0.0, 'out': 0.0}) if 'layers' not in K else {'layers': [dict(L, **{'in': 0.0, 'out': 0.0}) for L in K['layers']]}, S)
    n = int(S.get('xf', 2.0) * snd.SR)
    # slow level drift out (someone stepping nearer), so the loop's joint does not breathe
    if S.get('even', 1):
        w = int(2.5 * snd.SR)
        c = np.concatenate([[0], np.cumsum(np.pad(x * x, (w // 2, w - w // 2 - 1), 'reflect'))])
        e = np.sqrt((c[w:] - c[:-w]) / w) + 1e-6
        x = x * (np.median(e) / e) ** S.get('even', 0.7)
    t = np.linspace(0, np.pi / 2, n)
    y = x[:-n].copy()
    y[:n] = y[:n] * np.sin(t) + x[-n:] * np.cos(t)
    e = int(0.15 * snd.SR)
    return np.concatenate([y[-e:], y, y[:e]]), len(y) / snd.SR


def music(K, S):
    """A piece of music: its own dynamics kept, or (even: 0..1) the slow swells drawn in over 8 s so that a quiet opening is still heard
    under a fight; -20 LUFS over the whole of it."""
    x = take(K, S)
    if S.get('even'):
        w = int(8 * snd.SR)
        c = np.concatenate([[0], np.cumsum(np.pad(x * x, (w // 2, w - w // 2 - 1), 'reflect'))])
        e = np.sqrt((c[w:] - c[:-w]) / w) + 1e-4
        x = x * np.minimum(4, (np.median(e) / e) ** S['even'])
    return x * 10 ** ((-20 - snd.whole(x)) / 20)


files, info, sheets, bad = {}, {}, [], []
for name, S in T['slots'].items():
    if only and name not in only or grp and S['group'] not in grp:
        continue
    r = []
    for K in S['takes']:
        if S.get('loop'):
            x, ln = bed(K, S)
            x = x * 10 ** ((-26 - snd.loud(x, 3.0)) / 20)
        elif S.get('music'):
            x, ln = music(K, S), 0
        else:
            x, ln = take(K, S), 0
            # evened by the loudest 0.1 s (a voice or anything long by the loudest 0.3)
            x = x * 10 ** ((-14 - snd.loud(x, 0.3 if len(x) > 0.9 * snd.SR else 0.1)) / 20)
        pk = np.abs(x).max()
        if pk > 1.9:   # (a spike over quiet: the limiter would crush it, so the whole take stays quieter)
            x *= 1.9 / pk
        x = snd.limit(x, 0.3) if S.get('loop') else snd.limit(x)   # (a fire's crack in a bed must not stand over the fight)
        r.append((x, ln))
        if pk > 3.5:
            bad.append('%s: a take is very spiky (%.1f before the limiter)' % (name, pk))
    info[name] = r
    files.setdefault(S['group'], []).append(name)
    if 'wav' in opt:
        from scipy.io import wavfile
        os.makedirs(opt['wav'], exist_ok=True)
        for i, (x, ln) in enumerate(r):
            wavfile.write(os.path.join(opt['wav'], '%s_%d.wav' % (name, i)), snd.SR, (x * 32767).astype(np.int16))

if 'sheets' in opt:
    from PIL import Image, ImageDraw
    os.makedirs(opt['sheets'], exist_ok=True)
    for g, names in files.items():
        rows = []
        for n in names:
            for q in range(0, len(info[n]), 6):
                row = Image.new('RGB', (1560, 164), (22, 18, 14))
                d = ImageDraw.Draw(row)
                for i, (x, ln) in enumerate(info[n][q:q + 6]):
                    row.paste(Image.fromarray(snd.spectro(x, 250)), (i * 260 + 2, 16))
                    K = T['slots'][n]['takes'][q + i]
                    s = '+'.join(str(L['src']) for L in K['layers']) if 'layers' in K else str(K['src'])
                    d.text((i * 260 + 4, 2), '%s.%d %s %.2fs' % (n, q + i, s[:22], len(x) / snd.SR), fill=(240, 220, 170))
                rows.append(row)
        for p in range(0, len(rows), 9):
            im = Image.new('RGB', (1560, 166 * len(rows[p:p + 9])))
            for i, r in enumerate(rows[p:p + 9]):
                im.paste(r, (0, i * 166))
            im.save(os.path.join(opt['sheets'], '%s_%d.png' % (g, p // 9)))

if only is None and 'dry' not in opt:
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if not grp and f.endswith('.js') and f[:-3] not in files:
            os.remove(os.path.join(OUT, f))
    tot = 0
    size = {}
    for g, names in sorted(files.items()):
        o = {}
        for n in names:
            S = T['slots'][n]
            L = []
            for x, ln in info[n]:
                p = os.path.join(tempfile.gettempdir(), 'afk_snd_%d.mp3' % os.getpid())
                snd.mp3(x, p, S.get('kbps', 64 if S.get('loop') else 72))
                for _ in range(4):   # (the MP3's own ringing, and a 48 kHz card's resampling, go over the top of what was put in)
                    y = snd.load(p)
                    snd._cache.pop(p, None)
                    pk = max(np.abs(y).max(), np.abs(resample_poly(y, 160, 147)).max())
                    if pk <= 0.96:
                        break
                    x = x * 0.92 / pk
                    snd.mp3(x, p, S.get('kbps', 64 if S.get('loop') else 72))
                b = open(p, 'rb').read()
                os.remove(p)
                L.append(base64.b64encode(b).decode())
            o[n] = {'t': L}
            if S.get('loop'):
                o[n]['loop'] = [0.15, round(0.15 + info[n][0][1], 5)]
        s = '(window.AFKArt = window.AFKArt || {})[' + json.dumps('sound_' + g) + '] = ' + json.dumps(o, separators=(',', ':')) + ';\n'
        with open(os.path.join(OUT, g + '.js'), 'w', encoding='utf8', newline='\n') as f:
            f.write('// made by tools/afk-sound/build.py from CC0 and public domain recordings (CREDITS.md)\n' + s)
        size[g] = len(s)
        tot += len(s)
    # which file holds which sound: the block in afk/src/sound.js
    m = {}
    for n, S in T['slots'].items():
        m.setdefault(S['group'], {})[n] = len(S['takes'])
    m = dict(sorted(m.items()))
    p = os.path.normpath(os.path.join(HERE, '..', '..', 'afk', 'src', 'sound.js'))
    if os.path.exists(p):
        raw = open(p, 'rb').read().decode('utf8')
        nl = '\r\n' if '\r\n' in raw else '\n'
        block = '/* FILES (written by tools/afk-sound/build.py) */' + nl + '  var FILES = {' + nl + (',' + nl).join('    ' + g + ': ' + json.dumps(v).replace('"', '') for g, v in m.items()) + nl + '  };' + nl + '  /* END FILES */'
        raw2 = re.sub(r'/\* FILES \(written.*?/\* END FILES \*/', lambda _: block, raw, flags=re.S)
        open(p, 'wb').write(raw2.encode('utf8'))
    # the credits
    used = {}
    for n, S in T['slots'].items():
        for K in S['takes']:
            for L in K.get('layers', [K]):
                used.setdefault(str(L['src']), []).append(n)
    with open(os.path.join(OUT, 'CREDITS.md'), 'w', encoding='utf8', newline='\n') as f:
        f.write(open(os.path.join(HERE, 'credits_head.md'), encoding='utf8').read())
        f.write('\n| Source | Name | Author | Page | Licence | Became |\n| --- | --- | --- | --- | --- | --- |\n')
        c = lambda s: re.sub(r'\s+', ' ', str(s)).replace('|', '/')
        for k in sorted(used, key=lambda k: (not k.isdigit(), int(k) if k.isdigit() else 0, k)):
            s = T['sources'][k]
            f.write('| %s | %s | %s | %s | %s | %s |\n' % (k, c(s['name']), c(s['author']), s['page'], s['licence'], ', '.join(sorted(set(used[k])))))
    print('%d sounds, %d clips, %d sources, %.2f MB' % (len(info), sum(len(r) for r in info.values()), len(used), tot / 1e6))
    print(' '.join('%s %dk' % (g, size[g] / 1000) for g in size))
for b in bad:
    print('note', b)
