"""The hosted copy of Depthcrawl AFK (an artifact page, for the phone).

  python tools/afk-phone/build.py <outdir>

Copies afk/ (no tests, no notes) to <outdir> and changes three things there, none in afk/ itself:
  - the 1100 icons come in a few script files (src/iconpack<N>.js) in place of 1100 files; each becomes a blob address the first time it is asked for;
  - the 3D shapes in art/ are packed without loss (an artifact holds at most 256 MB); src/unpack.js gives the game the same bytes back. `node tools/afk-phone/check.js <outdir>`
    compares every one. So publish from <outdir>, never art/ from afk/ (that works too, but takes the room back);
  - the scripts of the town's shops and of the house are joined, in index.html's order, into src/townpack.js and src/housepack.js (an artifact holds at most 512 files);
  - the Menu's Download button is hidden (a hosted page may not start downloads; Export and copy the text instead).
Writes <outdir>/../batches.json: the files in lots of at most 58 MB, index.html in the last, as the publishing tool takes them.
"""
import base64, json, os, re, shutil, sys, zlib
from concurrent.futures import ProcessPoolExecutor

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
AFK = os.path.join(HERE, '..', '..', 'afk')
PACK = 1_900_000      # characters of a pack file
LOT = 58 * 1024 * 1024
# script files joined into one: name, first, last (neighbours in index.html, all in the same folder: they find art/ from their own address)
JOIN = [('townpack', 'trees3d', 'cookery3d'), ('housepack', 'housekit3d', 'house3d')]
MOST = 512              # files of an artifact version
LEAST = 60_000          # a file that would save less is left as it is (every packed one has to be sent)

SHIM = """/* tools/afk-phone: icons out of the packs, each a blob address made when it is first asked for */
(function () {
  var A = window.AFK_ICONS, P = window.AFK_ICON_PACK || {}, U = {}, N = {};
  function u(p) {
    if (!p) return p; if (U[p]) return U[p];
    var k = p.slice(6, -5), s = P[k]; if (!s) return p;
    var b = atob(s), n = b.length, a = new Uint8Array(n); for (var i = 0; i < n; i++) a[i] = b.charCodeAt(i);
    delete P[k]; return (U[p] = URL.createObjectURL(new Blob([a], { type: 'image/webp' })));
  }
  Object.keys(A).forEach(function (k) { Object.defineProperty(N, k, { enumerable: true, get: function () { return u(A[k]); } }); });
  function put(n, v) { Object.defineProperty(N, n, { value: v }); }
  put('get', function (k) { return u(A.get(k)); }); put('gear', function (b, t, c) { return u(A.gear(b, t, c)); });
  put('tool', function (b, t) { return u(A.tool(b, t)); }); put('portrait', function (k, i) { return u(A.portrait(k, i)); });
  put('lookOf', A.lookOf); put('GEAR_BASES', A.GEAR_BASES); put('TOOLS', A.TOOLS); put('FILES', A.FILES);
  window.AFK_ICONS = N;
})();
"""
META = ('<meta name="claude:search" content="Depthcrawl AFK, a single-player idle role-playing game with 3D fights and recorded sound. Pick one of eight heroes, '
        'send them to fight in a zone, gather or craft, close the page and come back to the results. Dark, warm fantasy look; works on a phone and on a computer.">')


FIELD = re.compile(rb'("?\b(?:p|n|t|uv|si|sw|i|w|c|hair|free|skirt|fall)"?\s*:\s*")([A-Za-z0-9+/]{2000,}={0,2})"')


def ways(r):
    """The bytes as they are, then as differences from the point before, byte planes apart."""
    yield '00', r
    for w in (1, 2):
        for n in (1, 2, 3, 4):
            s = w * n
            if len(r) % s:
                continue
            v = np.frombuffer(r, '<u2' if w == 2 else np.uint8).reshape(-1, n)
            d = v.copy(); d[1:] = v[1:] - v[:-1]
            if w == 2:
                d = ((d << 1) ^ np.where(d >> 15, 0xffff, 0).astype('<u2')).astype('<u2')
                b = b''.join((d[:, j] & 255).astype(np.uint8).tobytes() + (d[:, j] >> 8).astype(np.uint8).tobytes() for j in range(n))
            else:
                b = d.T.tobytes()
            yield '%d%d' % (w, n), b


def deflate(b):
    c = zlib.compressobj(9, zlib.DEFLATED, -15); return c.compress(b) + c.flush()


def pack(path):
    b = open(path, 'rb').read()

    def one(m):
        r = base64.b64decode(m.group(2))
        k, z = min(((k, deflate(x)) for k, x in ways(r)), key=lambda q: len(q[1]))
        s = b'~%s%d:%s' % (k.encode(), len(r), base64.b64encode(z))
        return m.group(1) + s + b'"' if len(s) < 0.95 * len(m.group(2)) else m.group(0)
    o = FIELD.sub(one, b)
    if len(b) - len(o) < LEAST:
        return 0
    if o != b:
        open(path, 'wb').write(o)
    return len(b) - len(o)


def join(out, t):
    for name, first, last in JOIN:
        a, b = ('<script src="src/%s.js"></script>' % n for n in (first, last))
        assert t.count(a) == 1 and t.count(b) == 1, name
        i, j = t.index(a), t.index(b) + len(b)
        part = re.findall(r'src="src/(\w+)\.js"', t[i:j])
        assert len(part) == len(t[i:j].split()) // 2, 'something else stands between ' + first + ' and ' + last
        with open(os.path.join(out, 'src', name + '.js'), 'wb') as h:
            for n in part:
                f = os.path.join(out, 'src', n + '.js')
                h.write(b'/* ==== %s.js */\n' % n.encode() + open(f, 'rb').read().replace(b'\r\n', b'\n') + b'\n;\n'); os.remove(f)
        t = t[:i] + '<script src="src/%s.js"></script>' % name + t[j:]
    return t


def main(out):
    out = os.path.abspath(out)
    if os.path.isdir(out):
        if not os.path.isfile(os.path.join(out, 'm3d.js')) and os.listdir(out):
            sys.exit('not a build of ours: ' + out)
        shutil.rmtree(out)
    shutil.copytree(AFK, out, ignore=lambda d, n: [x for x in n if x in ('test', 'icons') and os.path.samefile(d, AFK) or x.endswith('.md')])
    art = [os.path.join(d, f) for d, _, n in os.walk(os.path.join(out, 'art')) for f in n if f.endswith('.js') and os.path.basename(d) not in ('sound', 'motion')]
    with ProcessPoolExecutor(6) as ex:
        print('packed away: %.1f MB' % (sum(ex.map(pack, art, chunksize=8)) / 1e6))
    shutil.copy(os.path.join(HERE, 'unpack.js'), os.path.join(out, 'src', 'unpack.js'))
    packs, cur, size = [], {}, 0
    for f in sorted(os.listdir(os.path.join(AFK, 'icons'))):
        if not f.endswith('.webp'):
            continue
        s = base64.b64encode(open(os.path.join(AFK, 'icons', f), 'rb').read()).decode()
        if size + len(s) > PACK:
            packs.append(cur); cur, size = {}, 0
        cur[f[:-5]] = s; size += len(s)
    packs.append(cur)
    tags = []
    for i, p in enumerate(packs, 1):
        with open(os.path.join(out, 'src', 'iconpack%d.js' % i), 'w', newline='\n') as h:
            h.write('Object.assign(window.AFK_ICON_PACK = window.AFK_ICON_PACK || {}, ' + json.dumps(p, indent=0) + ');\n')
        tags.append('<script src="src/iconpack%d.js"></script>' % i)
    with open(os.path.join(out, 'src', 'iconshim.js'), 'w', newline='\n') as h:
        h.write(SHIM)
    tags.append('<script src="src/iconshim.js"></script>')
    tags.append('<script src="src/unpack.js"></script>')
    ix = os.path.join(out, 'index.html')
    t = open(ix, encoding='utf-8', newline='').read()
    for a, b in (('</title>', '</title>\n' + META + '\n<style>[data-m=download] { display: none !important; }</style>'),
                 ('<script src="src/icons.js"></script>', '<script src="src/icons.js"></script>\n' + '\n'.join(tags))):
        assert t.count(a) == 1, a
        t = t.replace(a, b)
    t = join(out, t)
    open(ix, 'w', encoding='utf-8', newline='').write(t)
    files = sorted(os.path.relpath(os.path.join(d, f), out).replace(os.sep, '/') for d, _, n in os.walk(out) for f in n)
    files.remove('index.html'); files.append('index.html')
    lots, lot, size = [], [], 0
    for f in files:
        s = os.path.getsize(os.path.join(out, f))
        if lot and (size + s > LOT or len(lot) >= 250):
            lots.append(lot); lot, size = [], 0
        lot.append({'as': f, 'path': os.path.join(out, f).replace(os.sep, '/')}); size += s
    lots.append(lot)
    json.dump(lots, open(os.path.join(os.path.dirname(out), 'batches.json'), 'w'))
    total = sum(os.path.getsize(os.path.join(out, f)) for f in files)
    print('total %.1f MB of 268.4' % (total / 1e6))
    if total > 268435456:
        print('TOO BIG for one artifact version')
    if len(files) > MOST:
        print('TOO MANY FILES for one artifact version (%d)' % MOST)
    print(len(files), 'files,', len(packs), 'icon packs, lots:', [len(l) for l in lots])


if __name__ == '__main__':
    main(sys.argv[1])
