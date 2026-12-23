#!/usr/bin/env python3
"""build-idle-3d.py (moved here from the retired Depthcrawl Idle branch, 2026-12-21) - slice Depthcrawl's 3D creature code out of depthcrawl.html into idle/m3d.js

    python3 tools/build-idle-3d.py /path/to/runescape-branch/depthcrawl.html [options]

      --models DIR   the branch's models/ directory        (default: next to the html)
      --out DIR      the game's directory                  (default: <repo>/afk)
      --shim FILE    the hand-written wrapper              (default: tools/idle-3d-shim.js)
      --kits MODE    which kit files to copy to <out>/models/:
                       used  (default) the kits some creature of DC3D.ROSTERS / DC3D.EXTRAS wears
                       all   every kit the game lists (MOBK_LIST)
                       none  copy nothing
      --parts MODE   which figure-data files to write to <out>/models/parts/:
                       used  (default) the ones the shim lists (DC_USED_PARTS: rosters, extras, hero classes)
                       all   every one (16.6 MB: also the other hero races, Orcus, the mind flayer)
      --report       print the closure (what was sliced, why, how big) and write nothing
      --why NAME     print the chain of references that pulls NAME in, and write nothing

What it does (python3 standard library only; node is used, if it is on the PATH, for a syntax check and
for working out which kits the rosters use - without node it copies every kit):

  1. takes the largest <script> block of depthcrawl.html and splits it into its top-level statements with
     a small JavaScript tokenizer (strings, templates, regex literals, comments);
  2. from ROOTS, follows every identifier a statement mentions to the top-level statement that declares
     it (an over-approximation: a local variable that shares a top-level name pulls that statement in
     too - never the other way round), stopping at the names in CUT, which the shim provides instead;
  3. adds the top-level statements that only patch a sliced table (`X.y = ...`, `Object.assign(X, ...)`,
     `X.push(...)`, the loops in SIDE_LOOPS);
  4. applies PATCHES (exact strings, each with the number of matches it must have);
  5. moves every embedded-data literal over BIG_DATA bytes (the people rig's base meshes, zParts('...'))
     out to <out>/models/parts/<NAME>.js, loaded on demand through the kit loader's own entry point;
  6. splices the result into the shim at its /*@@DEPTHCRAWL_SLICE@@*/ line and writes <out>/m3d.js;
  7. copies the kit files, unmodified.

It fails loudly (exit status 1, nothing written) when a root, a cut name, a patch target or a kit file is
missing: depthcrawl.html changes every week, and a silent half-slice would only show up as a broken model.
"""
import sys, os, re, json, argparse, hashlib, shutil, subprocess, tempfile

# ------------------------------------------------------------------ what to slice
# the functions and tables the shim calls by name (everything else follows from them)
ROOTS = '''
  m3dPortrait m3dInstance m3dTemplate m3dTplKey m3dRelease m3dPose m3dPoseExtra bvPose bvPortrait bvLights
  m3dKill m3dSweep m3dFrame m3dDeathFade m3dAtkCurve
  sk3Wanted sk3Instance sk3Update sk3Init sk3Pose
  monsterPortraitFor undeadPortraitFor monSizeK MONSTER_PORTRAITS UNDEAD_PORTRAITS
  mobkLoaded mobkLoad mobkReady mobkNames mobkPend mobkKey mobKit MOBK_LIST MOBK_RIGS MOBK_ST MOBK_WAIT
  rsPlayerLook lookDefault RS_METALS RS_ARMOUR RS_CAPES
  mthPoints mthFrame
  ammoModel m3dStickArrow fpBurst
  gfxThreeSetup gfxThreeR
  MONSTER_LEVELS BEAST_SKIN SWAMP_SKIN DESERT_SKIN TUNDRA_SKIN SEA_SKIN HUMAN_SKIN CULTIST_SKIN
  CONSTRUCT_SKIN UNDEAD_SKIN PIRATE_SKIN PYRAMID_SKIN HELL_SKIN cbOfTier
  GAME_VERSION M3D M3D_SCULPT_VER SCULPT_DB FP G FPD SK3 BV_UNDEAD_RE BOW_RATE M3D_UPS M3D_TRY MTH
  mthFrameJob m3dTemplateTry sculptDbOpen fpdMonBuild m3dPlayerBuild m3dShadowMat ammoAim
  m3dBuilders m3dFromUndead udPaintSkeleton zInflate m3dCol
  fpdMaterial FP_THEME_SPECS FPD_GY_GENS fpdTombGen fpdHeadstoneGen fpWorn fpWater fpBricks fpRock fpScale fpNoise fpFbm fpHash FP_TEX
  dgPropModel DGK_MERGE dgkMerge v3GrainFix dgkFlame dgkRockGeo isoPropMat ISO
  v3SconceModel SCONCE_MATS
  shireTree shirePine shireLeaves shireBarkMat shireMerge shireUniforms shireRng shireGrassMat shireBladeGeo V3
  o3RockMake o3RockTex O3_ROCKTEX fpdLumpy fpdHorizonTex fpdArch
  fpdGraveyard fpdCatacombProps COLS ROWS T_WALL T_FLOOR
  FURN furnModel furnMats FURN_M O3_CANVASTEX dgkColumnGeo v3RBoxGeo o3CrystalGeo fpdHallMats
'''.split()
# (the second block: DC3D.scenery's pieces - the game's stone, props, trees and graves for the idle game's backdrops)

# names the slice must NOT follow: the shim declares them (checked) - game state, settings, sound, the log
CUT = '''
  SET SET_DEF sfx logMsg notify canvas ctx
'''.split()

# top-level loops (not declarations) that finish a sliced table; matched by how they start
SIDE_LOOPS = [
    'for (const e of MONSTER_LEVELS) e.cb',
    'for (const k of Object.keys(SK3_PARTS))',
]
# side statements that touch a sliced name but must stay out (matched by how they start)
SIDE_SKIP = [
    'SFX',
]

# exact-string patches on the sliced code: (why, old, new, number of matches)
PATCHES = [
    ('kit files load from the configurable base path',
     "s.src = 'models/' + n + '.js' + (h && location.protocol!=='file:' ? '?v=' + h : '');",
     "s.src = DC_BASE + n + '.js' + (h && location.protocol!=='file:' ? '?v=' + h : '');", 1),
    ('a body lies until the page asks it to fade (the game times it by the clock, or by turns under a test browser)',
     "function M3D_DEAD_TIMED(){ return !navigator.webdriver || !!window.__corpseTime; }",
     "function M3D_DEAD_TIMED(){ return false; }", 1),
]

BIG_DATA = 100000          # a string literal this long is embedded data
KEEP_INLINE = {'MOBK_HANDS'}   # small and needed by every armed kit: stays in m3d.js (RS-991, the closed hands)
PARTS_DIR = 'parts'        # under <out>/models/

# ------------------------------------------------------------------ a small JavaScript tokenizer
TOK = re.compile(r'''(?P<ws>\s+)|(?P<lc>//[^\n]*)|(?P<bc>/\*.*?\*/)|(?P<s>'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")|(?P<id>[A-Za-z_$][\w$]*)|(?P<num>\.?\d[\w.]*)|(?P<p>\.\.\.|\?\.|=>|[{}()\[\];,.`/]|[^\s\w$'"`/{}()\[\];,.]+)''', re.S)
REGEX_BODY = re.compile(r'/(?:[^/\\\[\n]|\\.|\[(?:[^\]\\\n]|\\.)*\])+/[a-z]*')
KW_BEFORE_RE = {'return', 'typeof', 'case', 'in', 'of', 'do', 'else', 'void', 'delete', 'throw', 'new', 'instanceof', 'yield', 'await'}
RESERVED = set('''break case catch class const continue debugger default delete do else export extends finally for function if
  import in instanceof new return super switch this throw try typeof var void while with yield let static async await of null
  true false get set arguments'''.split())
OPEN = {'{': '}', '(': ')', '[': ']'}


class SliceError(Exception):
    pass


def tokens(src, pos=0, nested=False, sink=None):
    """significant tokens as (kind, text, start, end); nested: stop after the '}' that closes a template's ${"""
    n = len(src)
    prev = ('p', ';'); out = [] if sink is None else sink; depth = 0
    match = TOK.match
    while pos < n:
        m = match(src, pos)
        if not m:
            raise SliceError('cannot tokenise at offset %d: %r' % (pos, src[pos:pos + 40]))
        k = m.lastgroup; e = m.end()
        if k in ('ws', 'lc', 'bc'):
            pos = e; continue
        t = m.group()
        if k == 'p':
            if t == '`':
                e = skip_template(src, pos, out); out.append(('s', '`', pos, e)); prev = ('s', '`'); pos = e; continue
            if t == '/':
                pk, pt = prev
                if (pk == 'p' and pt not in (')', ']', '}')) or (pk == 'id' and pt in KW_BEFORE_RE):
                    r = REGEX_BODY.match(src, pos)
                    if not r:
                        raise SliceError('cannot read the regex at offset %d: %r' % (pos, src[pos:pos + 60]))
                    e = r.end(); out.append(('s', '/re/', pos, e)); prev = ('s', '/re/'); pos = e; continue
            elif nested:
                if t == '{':
                    depth += 1
                elif t == '}':
                    if depth == 0:
                        return e
                    depth -= 1
        out.append((k, t, pos, e)); prev = (k, t); pos = e
    if nested:
        raise SliceError('unterminated ${ in a template')
    return out


def skip_template(src, pos, sink):
    i = pos + 1; n = len(src)
    while i < n:
        c = src[i]
        if c == '\\':
            i += 2; continue
        if c == '`':
            return i + 1
        if c == '$' and src[i + 1] == '{':
            i = tokens(src, i + 2, True, sink); continue
        i += 1
    raise SliceError('unterminated template at offset %d' % pos)


def split_top(src):
    """the top-level statements: dicts of start, end, kind ('function' | 'var' | 'stmt'), names, refs, head"""
    toks = tokens(src); n = len(toks); i = 0; out = []

    def match(i):
        d = 0
        while True:
            if toks[i][0] == 'p':
                t = toks[i][1]
                if t in OPEN:
                    d += 1
                elif t in ('}', ')', ']'):
                    d -= 1
                    if d == 0:
                        return i
            i += 1

    def to_semi(i):
        d = 0
        while i < n:
            if toks[i][0] == 'p':
                t = toks[i][1]
                if t in OPEN:
                    d += 1
                elif t in ('}', ')', ']'):
                    d -= 1
                elif t == ';' and d == 0:
                    return i
            i += 1
        raise SliceError('a top-level statement has no closing ;')

    def stmt_end(i):
        t = toks[i][1]
        if t == '{':
            return match(i)
        if t == 'function' or (t == 'async' and toks[i + 1][1] == 'function'):
            j = i
            while toks[j][1] != '(':
                j += 1
            return match(match(j) + 1)
        if t in ('for', 'while'):
            return stmt_end(match(i + 1) + 1)
        if t == 'if':
            j = stmt_end(match(i + 1) + 1)
            if j + 1 < n and toks[j + 1][1] == 'else':
                return stmt_end(j + 2)
            return j
        if t == 'try':
            j = match(i + 1)
            while j + 1 < n and toks[j + 1][1] in ('catch', 'finally'):
                j += 2
                if toks[j][1] == '(':
                    j = match(j) + 1
                j = match(j)
            return j
        return to_semi(i)

    while i < n:
        if toks[i][1] == ';':
            i += 1; continue
        j = stmt_end(i); t = toks[i][1]; names = []; kind = 'stmt'
        if t == 'function' or (t == 'async' and toks[i + 1][1] == 'function'):
            kind = 'function'; k = i + 1
            while toks[k][0] != 'id' or toks[k][1] == 'function':
                k += 1
            names = [toks[k][1]]
        elif t in ('const', 'let', 'var'):
            kind = 'var'; d = 0; k = i + 1; expect = True
            while k < j:
                kk, tt = toks[k][0], toks[k][1]
                if kk == 'p':
                    if tt in OPEN:
                        if expect:
                            raise SliceError('a destructuring declaration at the top level (offset %d): teach split_top about it' % toks[k][2])
                        d += 1
                    elif tt in ('}', ')', ']'):
                        d -= 1
                    elif tt == ',' and d == 0:
                        expect = True
                elif kk == 'id' and expect and d == 0:
                    names.append(tt); expect = False
                k += 1
        refs = set()
        for k in range(i, j + 1):
            if toks[k][0] == 'id' and toks[k - 1][1] not in ('.', '?.') and toks[k][1] not in RESERVED:
                refs.add(toks[k][1])
        big = [(a, b) for (kk, tt, a, b) in toks[i:j + 1] if kk == 's' and b - a > BIG_DATA]
        out.append(dict(start=toks[i][2], end=toks[j][3], kind=kind, names=names, refs=refs,
                        head=' '.join(x[1] for x in toks[i:i + 12]), big=big))
        i = j + 1
    return out


# ------------------------------------------------------------------ the closure
def closure(stmts, src, roots, cut):
    decl = {}
    for i, s in enumerate(stmts):
        for nm in s['names']:
            decl.setdefault(nm, []).append(i)
    missing = [r for r in roots if r not in decl]
    if missing:
        raise SliceError('depthcrawl.html no longer declares: ' + ', '.join(missing) + '\n(renamed or removed - update ROOTS and the shim)')
    seen = {}; queue = []

    def push(name, via):
        if name in cut:
            return
        for i in decl.get(name, ()):
            if i not in seen:
                seen[i] = (via, name); queue.append(i)

    def run():
        while queue:
            i = queue.pop()
            for nm in stmts[i]['refs']:
                push(nm, i)

    for r in roots:
        push(r, None)
    run()
    # statements that only finish a sliced table
    grew = True; side_seen = set()
    while grew:
        grew = False
        names = set(nm for i in seen for nm in stmts[i]['names'])
        for i, s in enumerate(stmts):
            if s['names'] or i in seen:
                continue
            h = s['head']; text = src[s['start']:s['start'] + 120]
            first = h.split(' ')[0]
            take = False
            if any(text.startswith(p) for p in SIDE_LOOPS):
                take = True
            elif first in names and re.match(r'^[A-Za-z_$][\w$]* (\.|=) ', h) and first not in SIDE_SKIP:
                take = True
            elif h.startswith('Object . assign ( ') and h.split(' ')[4] in names and h.split(' ')[4] not in SIDE_SKIP:
                take = True
            if take:
                seen[i] = (None, '(side statement) ' + text[:50].replace('\n', ' ')); grew = True; side_seen.add(i)
                for nm in s['refs']:
                    push(nm, i)
                run()
    for p in SIDE_LOOPS:
        if not any(src[stmts[i]['start']:].startswith(p) for i in side_seen):
            raise SliceError('the top-level loop %r is gone from depthcrawl.html - update SIDE_LOOPS' % p)
    return seen, decl


def why(stmts, seen, decl, name):
    out = []
    for i in decl.get(name, ()):
        chain = []; j = i
        while j is not None and j in seen:
            via, nm = seen[j]; chain.append(nm); j = via
        out.append(' <- '.join(chain) if chain else name + ' (declared, not sliced)')
    return out or [name + ': not a top-level name']


# ------------------------------------------------------------------ main
def main():
    here = os.path.dirname(os.path.abspath(__file__)); repo = os.path.dirname(os.path.dirname(here))   # (Depthcrawl AFK: tools/afk-m3d/)
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('html'); ap.add_argument('--models'); ap.add_argument('--out', default=os.path.join(repo, 'afk'))
    ap.add_argument('--shim', default=os.path.join(here, 'idle-3d-shim.js'))
    ap.add_argument('--kits', default='used', choices=['used', 'all', 'none'])
    ap.add_argument('--parts', default='used', choices=['used', 'all'])
    ap.add_argument('--report', action='store_true'); ap.add_argument('--why')
    a = ap.parse_args()
    models = a.models or os.path.join(os.path.dirname(os.path.abspath(a.html)), 'models')

    html = open(a.html, encoding='utf-8').read()
    blocks = re.findall(r'<script>\n(.*?)</script>', html, re.S)
    if not blocks:
        raise SliceError('no inline <script> block in ' + a.html)
    src = max(blocks, key=len)
    three = re.search(r'three@(\d+\.\d+\.\d+)/build/three\.min\.js', html)
    shim = open(a.shim, encoding='utf-8').read()
    if shim.count('/*@@DEPTHCRAWL_SLICE@@*/') != 1:
        raise SliceError('the shim must hold exactly one /*@@DEPTHCRAWL_SLICE@@*/ line')

    stmts = split_top(src)
    seen, decl = closure(stmts, src, ROOTS, set(CUT))
    order = sorted(seen)

    if a.why:
        print('\n'.join(why(stmts, seen, decl, a.why))); return 0

    # every top-level name the slice mentions is sliced, or cut and declared by the shim
    sliced_names = set(nm for i in order for nm in stmts[i]['names'])
    used_cut = set()
    for i in order:
        used_cut |= stmts[i]['refs'] & set(CUT)
    for nm in sorted(used_cut):
        if not re.search(r'\b(?:function|const|let|var)\s+(?:[\w$]+\s*=[^;]*?,\s*)*' + re.escape(nm) + r'\b', shim) and not re.search(r'[\s,]' + re.escape(nm) + r'\s*=', shim):
            raise SliceError('the slice uses %s, which is cut, and the shim does not declare it' % nm)
    clash = [nm for nm in sliced_names if re.search(r'^\s*(?:function|const|let|var)\s+' + re.escape(nm) + r'\b', shim, re.M)]
    if clash:
        raise SliceError('the shim declares names the slice also declares: ' + ', '.join(sorted(clash)))

    # assemble: the statements in their order in the game, each with the comment block right above it
    parts = []; data_files = {}; data_bytes = 0
    for i in order:
        s = stmts[i]; text = src[s['start']:s['end']]
        if s['big'] and not (s['names'] and s['names'][0] in KEEP_INLINE):
            base = s['names'][0] if s['names'] else 'DATA%d' % i
            pieces = []; last = s['start']
            for k, (b0, b1) in enumerate(s['big']):
                name = base if len(s['big']) == 1 else '%s_%d' % (base, k)
                lit = src[b0:b1]
                pre = src[last:b0]
                if not pre.rstrip().endswith('zParts('):
                    raise SliceError('%s holds a %d-byte literal that is not a zParts(...) call: teach the script how it is loaded' % (base, b1 - b0))
                pre = pre.rstrip()[:-len('zParts(')]
                post_i = b1
                while src[post_i].isspace():
                    post_i += 1
                if src[post_i] != ')':
                    raise SliceError('%s: zParts( literal is not closed where expected' % base)
                pieces.append(pre + "dcParts('%s')" % name); last = post_i + 1
                data_files[name] = lit[1:-1]; data_bytes += b1 - b0
            pieces.append(src[last:s['end']]); text = ''.join(pieces)
        if s['end'] < len(src) and src[s['end']] == ';' and not text.endswith(';') and not text.endswith('}'):
            text += ';'
        parts.append(text)
    body = '\n'.join(parts)
    for why_, old, new, cnt in PATCHES:
        got = body.count(old)
        if got != cnt:
            raise SliceError('patch "%s": expected %d match(es) of %r, found %d' % (why_, cnt, old[:70], got))
        body = body.replace(old, new)

    ver = re.search(r"const GAME_VERSION = '([^']+)'", src)
    head = '/* GENERATED by tools/build-idle-3d.py from depthcrawl.html %s (three.js %s) - do not edit: edit tools/idle-3d-shim.js and re-run.\n   %d top-level statements, %d bytes of game code sliced by name; %d bytes of embedded figure data moved to models/%s/. */\n' % (
        ver.group(1) if ver else '?', three.group(1) if three else '?', len(order), len(body), data_bytes, PARTS_DIR)
    out_js = head + shim.replace('/*@@DEPTHCRAWL_SLICE@@*/', body)
    out_js = out_js.replace('/*@@PARTS_LIST@@*/', json.dumps({k: len(v) for k, v in sorted(data_files.items())}))
    out_js = out_js.replace('@@GAME_VERSION@@', ver.group(1) if ver else '?').replace('@@THREE_VERSION@@', three.group(1) if three else '?')

    if a.report:
        print('%d statements, %d bytes of code, %d bytes of data in %d files' % (len(order), len(body), data_bytes, len(data_files)))
        for i in sorted(order, key=lambda i: stmts[i]['start'] - stmts[i]['end'])[:40]:
            print('%8d  %s' % (stmts[i]['end'] - stmts[i]['start'], ' <- '.join(why(stmts, seen, decl, stmts[i]['names'][0])[0].split(' <- ')[:4]) if stmts[i]['names'] else seen[i][1]))
        print('cut names used:', ' '.join(sorted(used_cut)))
        return 0

    # syntax check before anything is written
    node = shutil.which('node')
    tmp = tempfile.mkdtemp(prefix='idle3d')
    tmp_js = os.path.join(tmp, 'm3d.js')
    open(tmp_js, 'w', encoding='utf-8').write(out_js)
    if node:
        r = subprocess.run([node, '--check', tmp_js], capture_output=True, text=True)
        if r.returncode:
            raise SliceError('the generated m3d.js does not parse:\n' + r.stderr[:2000])
    else:
        print('note: node not found - the output was not syntax-checked', file=sys.stderr)

    # which kits: the game's list, and (kits=used) the ones the shim's rosters and extras name
    m = re.search(r'const MOBK_LIST = \{(.*?)\};', src, re.S)
    kit_list = re.findall(r"^\s*(\w+):'[0-9a-f]+'", m.group(1), re.M) if m else []
    if not kit_list:
        raise SliceError('could not read MOBK_LIST')
    kits = list(kit_list)
    if a.kits == 'used':
        if node:
            r = subprocess.run([node, '-e', "const D=require(%s);process.stdout.write(JSON.stringify(D.usedKits()))" % json.dumps(tmp_js)], capture_output=True, text=True)
            if r.returncode:
                raise SliceError('could not ask the generated module which kits it uses:\n' + r.stderr[:2000])
            used = json.loads(r.stdout)
            unknown = [k for k in used if k not in kit_list]
            if unknown:
                raise SliceError('the rosters name kits the game does not list: ' + ', '.join(unknown))
            kits = used
        else:
            print('note: node not found - copying every kit', file=sys.stderr)
    elif a.kits == 'none':
        kits = []
    for k in kits:
        if not os.path.isfile(os.path.join(models, k + '.js')):
            raise SliceError('kit file missing: ' + os.path.join(models, k + '.js'))
    # which figure-data files (a table split over several files, X_0 X_1 .., goes by its table's name)
    if a.parts == 'used' and node:
        r = subprocess.run([node, '-e', "const D=require(%s);process.stdout.write(JSON.stringify(D.usedParts()))" % json.dumps(tmp_js)], capture_output=True, text=True)
        if r.returncode:
            raise SliceError('could not ask the generated module which figure data it uses:\n' + r.stderr[:2000])
        usedp = json.loads(r.stdout); base = lambda n: re.sub(r'_\d+$', '', n)
        nomatch = [u for u in usedp if not any(n == u or base(n) == u for n in data_files)]
        if nomatch:
            raise SliceError('the shim lists figure data the game does not have: ' + ', '.join(nomatch))
        data_files = {n: v for n, v in data_files.items() if n in usedp or base(n) in usedp}
    elif a.parts == 'used':
        print('note: node not found - writing every figure-data file', file=sys.stderr)

    # write
    os.makedirs(os.path.join(a.out, 'models', PARTS_DIR), exist_ok=True)
    open(os.path.join(a.out, 'm3d.js'), 'w', encoding='utf-8').write(out_js)
    wanted = set()
    for k in kits:
        shutil.copyfile(os.path.join(models, k + '.js'), os.path.join(a.out, 'models', k + '.js')); wanted.add(k + '.js')
    if a.kits != 'none':
        for f in os.listdir(os.path.join(a.out, 'models')):
            if f.endswith('.js') and f not in wanted:
                os.remove(os.path.join(a.out, 'models', f))
    pwanted = set()
    for name, b64 in data_files.items():
        open(os.path.join(a.out, 'models', PARTS_DIR, name + '.js'), 'w', encoding='ascii').write(
            "/* Depthcrawl figure data %s (generated by tools/build-idle-3d.py) */\nmobkLoaded('%s','%s',{dcParts:1});\n" % (name, name, b64))
        pwanted.add(name + '.js')
    for f in os.listdir(os.path.join(a.out, 'models', PARTS_DIR)):
        if f.endswith('.js') and f not in pwanted:
            os.remove(os.path.join(a.out, 'models', PARTS_DIR, f))
    shutil.rmtree(tmp, ignore_errors=True)
    if not os.path.isfile(os.path.join(a.out, 'vendor', 'three.min.js')):
        print('note: %s is missing - take build/three.min.js from https://registry.npmjs.org/three/-/three-%s.tgz' % (os.path.join(a.out, 'vendor', 'three.min.js'), three.group(1) if three else '0.159.0'), file=sys.stderr)
    sz = lambda p: sum(os.path.getsize(os.path.join(p, f)) for f in os.listdir(p) if f.endswith('.js'))
    print('m3d.js %d bytes (%d statements sliced from %s); %d kits %d bytes; %d figure-data files %d bytes; sha256 %s' % (
        len(out_js.encode('utf-8')), len(order), ver.group(1) if ver else '?', len(kits), sz(os.path.join(a.out, 'models')),
        len(data_files), sz(os.path.join(a.out, 'models', PARTS_DIR)), hashlib.sha256(out_js.encode('utf-8')).hexdigest()[:16]))
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except SliceError as e:
        print('build-idle-3d: ' + str(e), file=sys.stderr)
        sys.exit(1)
