"""The hosted copy of Depthcrawl AFK (an artifact page, for the phone).

  python tools/afk-phone/build.py <outdir>

Copies afk/ (no tests, no notes) to <outdir> and changes two things there, none in afk/ itself:
  - the 1100 icons come in a few script files (src/iconpack<N>.js) in place of 1100 files; each becomes a blob address the first time it is asked for;
  - the Menu's Download button is hidden (a hosted page may not start downloads; Export and copy the text instead).
Writes <outdir>/../batches.json: the files in lots of at most 58 MB, index.html in the last, as the publishing tool takes them.
"""
import base64, json, os, shutil, sys

HERE = os.path.dirname(os.path.abspath(__file__))
AFK = os.path.join(HERE, '..', '..', 'afk')
PACK = 1_900_000      # characters of a pack file
LOT = 58 * 1024 * 1024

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


def main(out):
    out = os.path.abspath(out)
    if os.path.isdir(out):
        if not os.path.isfile(os.path.join(out, 'm3d.js')) and os.listdir(out):
            sys.exit('not a build of ours: ' + out)
        shutil.rmtree(out)
    shutil.copytree(AFK, out, ignore=lambda d, n: [x for x in n if x in ('test', 'icons') and os.path.samefile(d, AFK) or x.endswith('.md')])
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
    ix = os.path.join(out, 'index.html')
    t = open(ix, encoding='utf-8', newline='').read()
    for a, b in (('</title>', '</title>\n' + META + '\n<style>[data-m=download] { display: none !important; }</style>'),
                 ('<script src="src/icons.js"></script>', '<script src="src/icons.js"></script>\n' + '\n'.join(tags))):
        assert t.count(a) == 1, a
        t = t.replace(a, b)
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
    print(len(files), 'files,', len(packs), 'icon packs, lots:', [len(l) for l in lots])


main(sys.argv[1])
