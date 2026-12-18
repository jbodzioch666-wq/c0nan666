#!/usr/bin/env bash
# Builds Depthcrawl Idle as ONE self-contained HTML file for sharing or
# hosting: idle/index.html with theme.css, idle.css, art.js, core.js and
# ui.js inlined. The two Google Fonts <link>s stay as the only external
# references (the page falls back to system fonts without them). Needs
# python3 only.
#   tools/build-idle.sh            -> dist/depthcrawl-idle.html
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/idle"
OUT="$ROOT/dist"
mkdir -p "$OUT"

python3 - "$SRC" "$OUT/depthcrawl-idle.html" <<'PY'
import os, re, sys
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
html, ncss = re.subn(r'<link rel="stylesheet" href="((?!https?:)[^"]+\.css)">', inline_css, html)
html, njs = re.subn(r'<script src="((?!https?:)[^"]+\.js)"></script>', inline_js, html)
if ncss != 2 or njs != 3: sys.exit(f'build-idle: expected 2 local stylesheets and 3 local scripts in index.html, found {ncss} and {njs}')
left = [u for u in re.findall(r'(?:src|href)="([^"]+)"', html) if not u.startswith('https://fonts.googleapis.com')]
if left: sys.exit(f'build-idle: still referenced from the page: {left}')
open(out, 'w', encoding='utf-8').write(html)
PY

echo "built $OUT/depthcrawl-idle.html ($(du -h "$OUT/depthcrawl-idle.html" | cut -f1))"
