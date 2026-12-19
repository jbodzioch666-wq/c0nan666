#!/usr/bin/env bash
# Builds Depthcrawl Idle for sharing or hosting as one small directory plus a
# zip of it:
#   dist/depthcrawl-idle/index.html   idle/index.html with theme.css, idle.css,
#                                     art.js, core.js, vendor/three.min.js,
#                                     m3d.js, scenery3d.js, fx3d.js, scene3d.js and ui.js inlined
#   dist/depthcrawl-idle/models/      the 3D creature kits and the people rig's
#                                     figure data, which m3d.js loads on demand
#                                     (one <script src> each, so file:// works)
#   dist/depthcrawl-idle.zip          the directory, zipped
# Inlining ~30 MB of kits into the page would make every visit download all
# of them, so they stay beside it. The two Google Fonts <link>s stay as the
# only external references (the page falls back to system fonts without
# them); any other src/href left in the page stops the build. Without the
# models/ directory the page still runs: the scene falls back to its 2D
# paintings for whatever cannot be built. Needs python3 only (node, when
# present, checks which kit files the rosters need).
#   tools/build-idle.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/idle"
OUT="$ROOT/dist"
DIR="$OUT/depthcrawl-idle"
rm -rf "$DIR" "$OUT/depthcrawl-idle.zip" "$OUT/depthcrawl-idle.html"
mkdir -p "$DIR"

python3 - "$SRC" "$DIR" <<'PY'
import os, re, sys, shutil, json, subprocess
src, out = sys.argv[1:3]
html = open(os.path.join(src, 'index.html'), encoding='utf-8').read()
def read(name):
    return open(os.path.join(src, name), encoding='utf-8').read().rstrip('\n')
def inline_css(m):
    return '<style>\n' + read(m.group(1)) + '\n</style>'
def inline_js(m):
    body = read(m.group(1))
    if re.search(r'</script', body, re.I): sys.exit(f'build-idle: {m.group(1)} contains a literal </script and cannot be inlined')
    return '<script>\n' + body + '\n</script>'
CSS = ['theme.css', 'idle.css']
JS = ['art.js', 'core.js', 'vendor/three.min.js', 'm3d.js', 'scenery3d.js', 'fx3d.js', 'scene3d.js', 'ui.js']
found_css = re.findall(r'<link rel="stylesheet" href="((?!https?:)[^"]+\.css)">', html)
found_js = re.findall(r'<script src="((?!https?:)[^"]+\.js)"></script>', html)
if found_css != CSS or found_js != JS: sys.exit(f'build-idle: expected stylesheets {CSS} and scripts {JS} in index.html, found {found_css} and {found_js}')
# (a function, not a string, as the replacement: the sources are full of backslashes)
html = re.sub(r'<link rel="stylesheet" href="((?!https?:)[^"]+\.css)">', inline_css, html)
html = re.sub(r'<script src="((?!https?:)[^"]+\.js)"></script>', inline_js, html)
left = [u for u in re.findall(r'(?:src|href)="([^"]+)"', html) if not u.startswith('https://fonts.googleapis.com')]
if left: sys.exit(f'build-idle: still referenced from the page: {left}')
open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(html)

# the models: every kit file the rosters wear and every figure-data file must be there
models = os.path.join(src, 'models')
if not os.path.isdir(os.path.join(models, 'parts')): sys.exit('build-idle: idle/models/parts/ is missing (run tools/build-idle-3d.py)')
need_kits, need_parts = None, None
try:
    r = subprocess.run(['node', '-e', "const D=require(process.argv[1]);console.log(JSON.stringify({k:D.usedKits(),p:D.usedParts()}))", os.path.join(src, 'm3d.js')],
                       capture_output=True, text=True, timeout=120)
    if r.returncode == 0: j = json.loads(r.stdout); need_kits, need_parts = j['k'], j['p']
except (OSError, subprocess.SubprocessError, ValueError): pass
if need_kits is None: print('build-idle: node not found: copying every model file without checking the list')
else:
    miss = [k + '.js' for k in need_kits if not os.path.isfile(os.path.join(models, k + '.js'))] + \
           ['parts/' + p + '.js' for p in need_parts if not os.path.isfile(os.path.join(models, 'parts', p + '.js'))]
    if miss: sys.exit(f'build-idle: model files the game needs are missing from idle/models/: {miss}')
shutil.copytree(models, os.path.join(out, 'models'))
PY

( cd "$OUT" && python3 -c "
import os, zipfile, sys
with zipfile.ZipFile('depthcrawl-idle.zip', 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for d, _, fs in os.walk('depthcrawl-idle'):
        for f in sorted(fs): z.write(os.path.join(d, f))
" )

echo "built $DIR/ (index.html $(du -h "$DIR/index.html" | cut -f1), models $(du -sh "$DIR/models" | cut -f1)) and $OUT/depthcrawl-idle.zip ($(du -h "$OUT/depthcrawl-idle.zip" | cut -f1))"
