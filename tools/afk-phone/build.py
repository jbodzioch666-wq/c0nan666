"""The hosted copy of Depthcrawl AFK (an artifact page, for the phone).

  python tools/afk-phone/build.py <outdir>

Copies afk/ (no tests, no notes) to <outdir> and changes three things there, none in afk/ itself:
  - the 1100 icons come in a few script files (src/iconpack<N>.js) in place of 1100 files; each becomes a blob address the first time it is asked for;
  - pictures, sounds and 3D shapes are packed without loss (an artifact holds at most 256 MB): shapes deflated after a filter, everything written as dense text in place of base64 (dense.js, by node);
    src/unpack.js gives the game the same bytes back. `node tools/afk-phone/check.js <outdir>` compares every one. So publish from <outdir>, never art/ from afk/ (that works too, but takes the room back);
  - files nothing in the game asks for stay out (`UNUSED`; a name found in afk/src/ again stops the build);
  - the scripts of the town's shops and of the house are joined, in index.html's order, into src/townpack.js, src/housepack.js and (the foes' motion and skins) src/foepack.js (an artifact holds at most 512 files);
  - the Menu's Download button is hidden (a hosted page may not start downloads; Export and copy the text instead).
Writes beside <outdir>: batches.json, the files in lots of at most 58 MB, index.html in the last, as the publishing tool takes them; and manifest.json, every file's hash. An unchanged source gives an
unchanged file: with `--sent <manifest.json of the version that is online>` the lots hold only what changed, and what to delete there is printed. Fails when the copy is over 268.4 MB or 512 files.
"""
import base64, glob, hashlib, json, os, re, shutil, subprocess, sys, tempfile, zlib
from concurrent.futures import ProcessPoolExecutor

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
AFK = os.path.join(HERE, '..', '..', 'afk')
PACK = 1_900_000      # characters of a pack file
LOT = 58 * 1024 * 1024
# script files joined into one: name, first, last (neighbours in index.html, all in the same folder: they find art/ from their own address)
JOIN = [('townpack', 'trees3d', 'cookery3d'), ('housepack', 'housekit3d', 'house3d'), ('foepack', 'foe3d', 'foeskin3d')]
# recorded motion joined by kind: motion3d.js asks for the pack in place of the single file
MOTION = {'fights': lambda n: n.startswith(('fight_', 'foe_')), 'trades': lambda n: not n.startswith(('fight_', 'foe_'))}
MOST = 512              # files of an artifact version
BYTES = 268_435_456
# what no code asks for (pieces of the old small house); their only mention in afk/src is the table of sizes in props3d.js
UNUSED = ['art/props/%s.js' % n for n in ('dog_kennel', 'herb_bed', 'herb_box', 'loom_big')]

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


def ways(r, ix=0):
    """The bytes as they are, then as differences from the point before, byte planes apart; ix (bytes a number): a list of corners, also as steps below the highest one so far."""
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
    if ix and len(r) % ix == 0:
        v = np.frombuffer(r, '<u%d' % ix).astype(np.int64)
        d = np.maximum.accumulate(np.concatenate([[-1], v[:-1]])) + 1 - v
        if d.min() >= 0:
            yield 'h%d' % ix, d.astype('<u%d' % ix).view(np.uint8).reshape(-1, ix).T.tobytes()


def deflate(b):
    c = zlib.compressobj(9, zlib.DEFLATED, -15); return c.compress(b) + c.flush()


def best(r, ix=0):
    return min(((k, deflate(x)) for k, x in ways(r, ix)), key=lambda q: len(q[1]))


def pack(path):
    """The shapes of an art file: "~<way><length>:<base64>" (dense.js writes them as dense text)."""
    b = open(path, 'rb').read(); wide = b'"i32":' in b

    def one(m):
        r = base64.b64decode(m.group(2)); k, z = best(r, (4 if wide and len(r) % 4 == 0 else 2) if m.group(1).strip().startswith((b'"i"', b'i')) else 0)
        return m.group(1) + b'~%s%d:%s"' % (k.encode(), len(r), base64.b64encode(z)) if len(z) < 0.97 * len(r) else m.group(0)
    o = FIELD.sub(one, b)
    if o != b:
        open(path, 'wb').write(o)


PART = re.compile(rb"^(.*?mobkLoaded\('\w+',)'([A-Za-z0-9+/=]+)'(,\{dcParts:1\}\);\s*)$", re.S)


def table(path):
    """A figure's table (models/parts): deflated JSON with its shapes as base64 in it. The text without them, and each shape on its own, packed as art/'s are (unpack.js `table0`)."""
    m = PART.match(open(path, 'rb').read())
    if not m:
        print('left as it is:', path); return
    t = zlib.decompress(base64.b64decode(m.group(2) + b'=' * (-len(m.group(2)) % 4)), -15); parts = [None]
    assert b'\x01' not in t

    def one(q):
        r = base64.b64decode(q.group(2)) if len(q.group(2)) % 4 == 0 else b''
        if base64.b64encode(r) != q.group(2):
            return q.group(0)
        k, z = best(r, 2 if q.group(1) == b'"i":"' else 0); parts.append((k, len(r), z)); return q.group(1) + b'\x01"'
    s = re.sub(rb'("\w+":")([A-Za-z0-9+/]{200,}={0,2})"', one, t); parts[0] = ('00', len(s), deflate(s))
    h = json.dumps([[k, n, len(z)] for k, n, z in parts], separators=(',', ':')).encode()
    b = len(h).to_bytes(4, 'little') + h + b''.join(z for _, _, z in parts)
    open(path, 'wb').write(m.group(1) + b"'~J0%d:%s'" % (len(t), base64.b64encode(b)) + m.group(3))


def dense(files):
    """Base64 to dense text, by node, in six processes."""
    run = []
    for i in range(6):
        with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8') as h:
            json.dump(files[i::6], h)
        run.append((h.name, subprocess.Popen(['node', os.path.join(HERE, 'dense.js'), h.name])))
    bad = [p.wait() for _, p in run]
    for n, _ in run:
        os.remove(n)
    if any(bad):
        sys.exit('dense.js failed')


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
                h.write(b'/* ==== %s.js */\n' % n.encode() + open(f, 'rb').read() + b'\n;\n'); os.remove(f)
        t = t[:i] + '<script src="src/%s.js"></script>' % name + t[j:]
    return t


def motion(out):
    d = os.path.join(out, 'art', 'motion'); names = sorted(f[:-3] for f in os.listdir(d) if f.endswith('.js'))
    for k, mine in MOTION.items():
        with open(os.path.join(d, k + '.js'), 'wb') as h:   # (asked for by two clips at once it is loaded twice, and only the first counts)
            h.write(b'window.AFKMotionPack = window.AFKMotionPack || {}; if (!window.AFKMotionPack.%s) { window.AFKMotionPack.%s = 1;\n' % (k.encode(), k.encode()))
            for n in names:
                if mine(n):
                    f = os.path.join(d, n + '.js'); h.write(open(f, 'rb').read() + b'\n;\n'); os.remove(f)
            h.write(b'}\n')
    f = os.path.join(out, 'src', 'motion3d.js'); s = open(f, encoding='utf-8').read(); a = "'art/motion/' + name + '.js'"
    assert s.count(a) == 1
    open(f, 'w', encoding='utf-8', newline='\n').write(s.replace(a, "'art/motion/' + (/^(fight|foe)_/.test(name) ? 'fights' : 'trades') + '.js'"))


def main(out, sent=None):
    out = os.path.abspath(out)
    if os.path.isdir(out):
        if not os.path.isfile(os.path.join(out, 'm3d.js')) and os.listdir(out):
            sys.exit('not a build of ours: ' + out)
        shutil.rmtree(out)
    shutil.copytree(AFK, out, ignore=lambda d, n: [x for x in n if x in ('test', 'icons') and os.path.samefile(d, AFK) or x.endswith('.md')])
    shutil.copy(os.path.join(HERE, 'unpack.js'), os.path.join(out, 'src', 'unpack.js'))
    for f in [os.path.join(d, f) for d, _, n in os.walk(out) for f in n if f.endswith(('.js', '.css', '.html'))]:   # (git gives a fresh checkout CRLF: the copy must not change with it)
        b = open(f, 'rb').read()
        if b'\r\n' in b:
            open(f, 'wb').write(b.replace(b'\r\n', b'\n'))
    motion(out)
    code = {os.path.basename(f): open(f, encoding='utf-8').read() for f in glob.glob(os.path.join(AFK, 'src', '*.js'))}
    for f in UNUSED:
        n = os.path.basename(f)[:-3]
        if any(re.search(r'\b%s\b' % n, re.sub(r'// <sizes>.*?// </sizes>', '', t, flags=re.S)) for t in code.values()):
            sys.exit(f + ' is used again: take it out of UNUSED')
        if os.path.exists(os.path.join(out, f)):
            os.remove(os.path.join(out, f))
    under = lambda *p: [os.path.join(d, f) for d, _, n in os.walk(os.path.join(out, *p)) for f in sorted(n) if f.endswith('.js')]
    art, parts, kits = under('art'), under('models', 'parts'), under('models')
    with ProcessPoolExecutor(6) as ex:
        list(ex.map(pack, [f for f in art if os.path.basename(os.path.dirname(f)) not in ('sound', 'motion')], chunksize=8)); list(ex.map(table, parts))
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
    dense(art + kits + [os.path.join(out, 'src', 'iconpack%d.js' % i) for i in range(1, len(packs) + 1)])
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
    size = {f: os.path.getsize(os.path.join(out, f)) for f in files}
    have = {f: hashlib.sha256(open(os.path.join(out, f), 'rb').read()).hexdigest() for f in files}
    side = os.path.dirname(out)
    old = json.load(open(sent)) if sent else {}
    json.dump(have, open(os.path.join(side, 'manifest.json'), 'w'), indent=0)
    lots, lot, n = [], [], 0
    for f in files:
        if old.get(f) == have[f]:
            continue
        if lot and (n + size[f] > LOT or len(lot) >= 250):
            lots.append(lot); lot, n = [], 0
        lot.append({'as': f, 'path': os.path.join(out, f).replace(os.sep, '/')}); n += size[f]
    if lot:
        lots.append(lot)
    json.dump(lots, open(os.path.join(side, 'batches.json'), 'w'))
    total, by = sum(size.values()), {}
    for f in files:
        k = '/'.join(f.split('/')[:-1][:2]) or '.'; a = by.setdefault(k, [0, 0]); a[0] += size[f]; a[1] += 1
    for k, a in sorted(by.items(), key=lambda q: -q[1][0]):
        print('%8.2f MB %4d  %s' % (a[0] / 1e6, a[1], k))
    print('total %.1f MB of 268.4, %d files of %d; %d icon packs' % (total / 1e6, len(files), MOST, len(packs)))
    print('to send: %d lots, files %s, MB %s' % (len(lots), [len(l) for l in lots], [round(sum(size[f['as']] for f in l) / 1e6, 1) for l in lots]))
    gone = sorted(set(old) - set(have)) if sent else []
    if gone:
        print('to remove there:', json.dumps(gone))
    if total > BYTES or len(files) > MOST:
        sys.exit('TOO BIG for one artifact version: %.1f MB of 268.4, %d files of %d' % (total / 1e6, len(files), MOST))


if __name__ == '__main__':
    a = sys.argv[1:]; s = a.index('--sent') if '--sent' in a else None
    s = (a.pop(s), a.pop(s))[1] if s is not None else None
    main(a[0], s)
