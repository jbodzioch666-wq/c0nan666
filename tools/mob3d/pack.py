"""Pack image-to-3D creature kits for depthcrawl.html: each kit is a side file, models/<kit>.js, loaded by the game on demand.

  python tools/mob3d/pack.py [name ...]      (no names: every mobs.json entry that has out/<name>.json)
  python tools/mob3d/pack.py --drop=<kit>   (take a kit out again: deletes models/<kit>.js)
  python tools/mob3d/pack.py --list         (make the html's list of kits anew from models/)

Each kit is tools/mob3d/out/<name>.json from rig.py. It is written to models/<kit>.js (beside depthcrawl.html, ASCII, LF) as one line,
mobkLoaded('<kit>', '<base64>', {rig}); a script the game adds as a <script src> tag the first time it wants the kit (RS-959: the html
held the kits until then, and the playable copy's host takes one file of at most 32 MiB). In the html only the entries of the kits named
in MOBK_LIST change (each a hash of the kit's file, to get past a host's cache); every other byte stays (RS-991).
The game's side of the kits (between the MOBK-BEGIN and MOBK-END lines, and their hooks in the humanoid and beast builders) is the html's
own code: edit it there. Until RS-991 this script held a copy of it and wrote it over the html's.

The data is packed tighter than the older kits' JSON: triangles in a spatial (Morton) order, vertices in order of first use,
indices as high-water codes and positions (12 bits) as deltas, both varints; colours, bones, weights and classes planar;
the whole raw-deflated once (zInflate) and base64'd. About 0.28 MB a 30k-face kit, against 0.45 MB as JSON.
"""
import json, os, re, sys, io, zlib, base64, struct, hashlib
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
F = os.path.abspath(os.path.join(HERE, '..', '..', 'depthcrawl.html'))
MODELS = os.path.abspath(os.path.join(HERE, '..', '..', 'models'))
BITS = 12


def varint(a):
    out = bytearray()
    for v in a:
        v = int(v); assert v >= 0
        while v >= 128: out.append((v & 127) | 128); v >>= 7
        out.append(v)
    return bytes(out)


def morton(q):
    r = np.zeros(len(q), np.int64)
    for bit in range(10):
        for a in range(3): r |= ((q[:, a] >> bit) & 1) << (3 * bit + a)
    return r


def encode(S):
    b = lambda k: base64.b64decode(S[k])
    p = np.frombuffer(b('p'), '<u2').reshape(-1, 3).astype(np.int64); I = np.frombuffer(b('i'), '<u2').reshape(-1, 3).astype(np.int64); n = len(p)
    c = np.frombuffer(b('c'), 'u1').reshape(-1, 3); j = np.frombuffer(b('j'), 'u1').reshape(-1, 4); w = np.frombuffer(b('w'), 'u1').reshape(-1, 4)
    k = np.frombuffer(b('k'), 'u1') if S.get('k') else np.zeros(n, 'u1')
    pq = np.round(p * ((1 << BITS) - 1) / 65535).astype(np.int64)
    I = I[np.argsort(morton(pq[I].mean(1).astype(np.int64) >> (BITS - 10)), kind='stable')]
    seen = np.full(n, -1); order = []
    for t in I.ravel():
        if seen[t] < 0: seen[t] = len(order); order.append(t)
    for v in range(n):
        if seen[v] < 0: seen[v] = len(order); order.append(v)
    order = np.array(order); fl = seen[I].ravel(); codes = []; hw = -1
    for v in fl: codes.append(hw + 1 - v); hw = max(hw, v)
    d = np.diff(np.vstack([[0, 0, 0], pq[order]]), axis=0).T.ravel(); zz = np.where(d < 0, -2 * d - 1, 2 * d)
    hd_ = dict(nv=n, nt=len(I), bits=BITS, lo=S['lo'], hi=S['hi'], ref=S.get('ref'), bones=S['bones']); fx = b''
    if S.get('fu') and S.get('fw'):   # (RS-960 a face texture's coordinates (u, v: u16, by planes, low bytes then high) and weights (u8))
        fu = np.frombuffer(b('fu'), '<u2').reshape(-1, 2)[order]; fw = np.frombuffer(b('fw'), 'u1')[order]; hd_['fx'] = 1
        fx = b''.join(np.stack([fu[:, q] & 255, fu[:, q] >> 8]).astype('u1').tobytes() for q in (0, 1)) + fw.tobytes()
    head = json.dumps(hd_, separators=(',', ':')).encode()
    blob = struct.pack('<I', len(head)) + head + varint(codes) + varint(zz) + b''.join(a[order].T.copy().tobytes() for a in (c, j, w, k.reshape(-1, 1))) + fx
    cz = zlib.compressobj(9, zlib.DEFLATED, -15, 9); dd = cz.compress(blob) + cz.flush()
    return base64.b64encode(dd).decode()


mobs = json.load(open(os.path.join(HERE, 'mobs.json')))
FACE_PX, FACE_KB = 256, 25
STEX_KB = 190
args = sys.argv[1:]
drop = [a[7:] for a in args if a.startswith('--drop=')]   # (--drop=<kit>: take a kit out)
only = '--list' in args                                   # (--list: MOBK_LIST made anew from models/)
names = [a for a in args if not a.startswith('--')] or (None if drop or only else [n for n in mobs if not n.startswith('_') and os.path.exists(os.path.join(HERE, 'out', n + '.json'))])
os.makedirs(MODELS, exist_ok=True); made = []


def kit_file(kit, b64, rig):   # (one ASCII line, LF: the script that hands the kit to the game)
    assert re.match(r'^\w+$', kit) and re.match(r'^[A-Za-z0-9+/=]*$', b64)
    txt = "mobkLoaded('%s','%s',%s);\n" % (kit, b64, rig)
    assert all(ord(c) < 128 for c in txt) and '\r' not in txt
    open(os.path.join(MODELS, kit + '.js'), 'w', encoding='ascii', newline='\n').write(txt)


for k in drop:
    f = os.path.join(MODELS, k + '.js')
    if os.path.exists(f): os.remove(f); print(k, 'dropped')
for n in names or []:
    d = json.load(open(os.path.join(HERE, 'out', n + '.json'))); kit = mobs.get(n, {}).get('kit', n)
    b = encode(d['skin']); rg = dict(d['rig']); ft = os.path.join(HERE, 'out', n + '_facetex.png'); fj = ''
    if d['skin'].get('fu') and os.path.exists(ft):   # (RS-960 the face texture: the picture's crop, FACE_PX square, as a JPEG under FACE_KB; RS-967 a bird's whole picture, texPx square under texKB)
        from PIL import Image
        FPX, FKB = (int(mobs[n]['rig'].get('texPx', 1024)), int(mobs[n]['rig'].get('texKB', 200))) if d['rig'].get('bird') or mobs[n]['rig'].get('texPx') else (FACE_PX, FACE_KB)
        im = Image.open(ft).convert('RGB').resize((FPX, FPX), Image.LANCZOS)
        for qu in (88, 82, 76, 70, 62, 55):
            bio = io.BytesIO(); im.save(bio, 'JPEG', quality=qu, optimize=True, progressive=False, subsampling=0 if qu >= 76 else 2)
            if (bio.tell() + 2) // 3 * 4 <= FKB * 1024: break   # (its base64 under FACE_KB)
        rg['face'] = fj = base64.b64encode(bio.getvalue()).decode()
    st = os.path.join(HERE, 'out', n + '_stex.png'); sq = 0
    if d['rig'].get('serpent') and os.path.exists(st):   # (RS-966 a serpent's body texture, unrolled: a JPEG under STEX_KB)
        from PIL import Image
        im = Image.open(st).convert('RGB')
        for sq in (86, 80, 74, 68, 60):
            bio = io.BytesIO(); im.save(bio, 'JPEG', quality=sq, optimize=True, progressive=False, subsampling=0 if sq >= 80 else 2)
            if (bio.tell() + 2) // 3 * 4 <= STEX_KB * 1024: break
        rg['stex'] = base64.b64encode(bio.getvalue()).decode()
    if mobs.get(n, {}).get('rig', {}).get('gloss'): rg['gloss'] = mobs[n]['rig']['gloss']   # (RS-976: [roughness, metalness, bump] for a glossy hide - the umber hulk's chitin, matte as Pixal3D's paint, shone like lacquer in its picture)
    if mobs.get(n, {}).get('rig', {}).get('splitCuts') or mobs.get(n, {}).get('rig', {}).get('back'): rg['back'] = 1   # (RS-971: the hide drawn two-sided, the inside dark - what shows through a hole the image-to-3D mesh left, or a cut, is the dark inside, not the floor behind)
    made.append(kit); kit_file(kit, b, json.dumps(rg, separators=(',', ':')))
    print(kit, 'packed', len(b), 'bytes', ('face %d px q%d %d bytes' % (FPX, qu, len(fj))) if fj else '' + ((' hide texture q%d %d bytes' % (sq, len(rg['stex']))) if rg.get('stex') else ''))
raw = open(F, 'rb').read(); s = raw.decode('utf8'); nl = '\r\n' if '\r\n' in s else '\n'
i0 = s.index('const MOBK_LIST = {', s.index('/* MOBK-BEGIN')); i0 = s.index(nl, i0) + len(nl); i1 = s.index('};' + nl, i0)
was = s[i0:i1]; have = dict(re.findall(r"^  (\w+):'(\w+)',\r?$", was, re.M)); assert len(have) == was.count('\n'), 'MOBK_LIST has a line that is not a kit'
file_hash = lambda k: hashlib.sha1(open(os.path.join(MODELS, k + '.js'), 'rb').read().replace(b'\r\n', b'\n')).hexdigest()[:8]   # (of the file as git keeps it, LF: a checkout may have made it CRLF)
if only: have = {f[:-3]: 0 for f in os.listdir(MODELS) if re.match(r'^\w+\.js$', f)}; made = list(have)
for k in made: have[k] = file_hash(k)
for k in drop: have.pop(k, None)
s = s[:i0] + ''.join("  %s:'%s',%s" % (k, have[k], nl) for k in sorted(have)) + s[i1:]; out = s.encode('utf8')
if out != raw: open(F, 'wb').write(out)
print('html: MOBK_LIST', 'changed' if out != raw else 'as it was', '-', len(have), 'kits')
