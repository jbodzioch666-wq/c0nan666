# Depthcrawl AFK

A new game built from Depthcrawl's assets, in `afk/`. Started 2026-12-20; **the design is not settled yet**.
Agree the concept with the user before building systems, and record it in a "Design" section here once it is.

The game is original: its own names, rules, text and look. Ideas may come from the genre (idle / AFK RPGs, e.g.
the World of AFK notes the user brought up), but don't copy any existing game's names, content, art or text.

## Branch and worktree

- This worktree is `C:\Users\c0nan\c0nan666-afk` on branch **`claude/depthcrawl-afk`** of
  github.com/jbodzioch666-wq/c0nan666. Work, commit and push only here. It was branched from
  `claude/depthcrawl-runescape` at a43407d, so `depthcrawl.html` and `tools/` are the main game's at that point.
- This file replaces the main game's CLAUDE.md on this branch. For the main game's rules read
  `git show origin/claude/depthcrawl-runescape:CLAUDE.md`. Leave the main game's files on this branch alone unless
  the user asks.
- Never work in `C:\Users\c0nan\c0nan666` (the main game's checkout) or `C:\Users\c0nan\c0nan666-idle` (Depthcrawl
  Idle, branch `claude/jolly-euler-pyeobq`). Reading them, or other branches with `git show`, is fine.
- Leave `main`, `claude/depthcrawl-modern-graphics-qo0xgf` and pull request #1 alone. No force pushes.
- End commit messages with the attribution lines the session gives.

## Files

- `afk/m3d.js`, `afk/vendor/three.min.js` (three.js 0.159.0), `afk/models/`: copied unchanged from Depthcrawl
  Idle's `idle/` (made by `tools/build-idle-3d.py` on the Idle branch from depthcrawl.html rs-983). **Never edit
  them**; to follow a newer depthcrawl.html, re-run that tool and copy again. The `DC3D` API (creatures, heroes,
  animations, portraits, scenery, lights, renderer) is documented in the comment block at the top of `m3d.js`.
  `models/` also holds the Idle game's image-to-3D scenery (minecart, camp portal, menhir).
- `afk/index.html`: the page. Classic `<script>` tags, no bundler: `vendor/three.min.js`, `m3d.js`, then `src/`.
- `afk/src/`: the game. Keep rule/simulation files free of DOM and THREE, exporting to `window` in the browser and
  to `module.exports` under Node, so they can be tested headless.
- `afk/test/`: Node tests for the rules and Playwright browser tests.

Code and patterns to borrow (read only): Depthcrawl Idle's `idle/` on `claude/jolly-euler-pyeobq` (deterministic
core.js with live and analytic forms, scene3d.js, fx3d.js, scenery3d.js, camp3d.js, ui.js, browser tests) and
Depthcrawl Heroes in `~/depthcrawl-heroes`.

## Working rules (the user's standing preferences)

- Plan in the main session; hand bigger changes to `builder` subagents with a full brief, run independent work in
  parallel with a model suited to each job (agents with `isolation: "worktree"` start on a wrong base: tell them
  to `git fetch origin && git reset --hard origin/claude/depthcrawl-afk` first, give them disjoint files, and
  cherry-pick their commits here), and review each result (diff, tests, screenshots) before calling it done.
- Looks: modern and realistic, no cartoon style; reuse the good Depthcrawl models; new models by image-to-3D
  (ComfyUI + FLUX + TRELLIS in `~/Tools`), never primitive blobs. Stop ComfyUI right after use.
- Don't limit looks or physics for phone speed.
- Show screenshots to the user by opening (Reading) them.
- Line endings: files are CRLF in the working tree and LF in git. Edit with the Edit tool or Python that keeps
  line endings; never `sed -i` in Git Bash. Check `git diff --stat` before committing.

## Testing

- Playwright and its browsers are in `~/c0nan666/tools/tests/node_modules`: require it from there
  (`require(process.env.USERPROFILE + '/c0nan666/tools/tests/node_modules/playwright')`), don't reinstall.
- Run browser tests headed on the GPU, on the user's left monitor: Chromium args
  `['--ignore-gpu-blocklist', '--window-position=-1608,228']`. Software rendering only where there is no GPU.
- `python3` is not on PATH on this PC (use `python` or `py`). `gh` is not installed.
- The page works from file:// (DC3D loads its model files by script injection); serve over http if needed.
