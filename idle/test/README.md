# Depthcrawl Idle tests

Two suites, both run from the repository root. Neither needs a build step.

## core.test.js (Node, simulation only)

    node idle/test/core.test.js

Loads `idle/core.js` and the rosters from `idle/art.js` (via `sim.js`) and checks the simulation: actions, views, saves,
offline catch-up, balance bots. Exit code 1 on any failure.

## browser.test.js (real Chromium through Playwright)

    node idle/test/browser.test.js [--headed] [--soft] [--only=name[,name]] [--pos=X,Y]

Opens `idle/index.html` from `file://`. Every test gets a fresh browser context (clean localStorage), fails on any
console error or page error (they are printed), and has its own timeout. Waits use the clock or `waitForFunction` on
game state, never frame counts, so the suite behaves the same at 20 fps and at 240 fps. One line per test, then a
summary; exit code 1 on any failure, 2 when Playwright cannot be found.

Flags:

- `--headed`   show a real window (GPU). Position it with `--pos=X,Y` or the environment variable `DC_TEST_POS`
               (default `-1608,228`).
- `--soft`     software WebGL (`--use-angle=swiftshader --enable-unsafe-swiftshader`); every timeout is stretched 2.5x.
- `--only=a,b` run only tests whose name contains one of the words (`--only=regions,tabs`).
- default      headless with `--ignore-gpu-blocklist`.

How Playwright is found (first hit wins): the folder named by the environment variable `DC_PLAYWRIGHT`, then
`require('playwright')` (npm installed next to the repo or globally resolvable), then
`C:/Users/c0nan/c0nan666/tools/tests/node_modules/playwright`. Playwright is not a dependency of this repository.

The Google Fonts stylesheet is answered with an empty file so a run needs no network. Tests that need WebGL print a
note and skip (or fall back to the 2D checks) when it is unavailable; the fullscreen test skips where the browser
refuses fullscreen.

What each test covers:

- boot: page loads, `DCIdle` exists, scene canvas has a size, the monster plate shows a name, gold rises while fighting.
- 3D mode: `scene3d.mode` is `3d`, figures ready, renderer draws (`calls > 0`), the scene is not one flat colour.
- quality switch: High, Medium, Low, 2D and back through the real Settings buttons; figures ready each time, game keeps running.
- strike: clicking the scene and pressing Space both raise `stats.strikes`.
- tabs: keys 1-6 and clicks on each tab show exactly the right panel.
- buy: a Training buy button raises the level; the Hire button adds a party figure to the 3D scene.
- gear tooltip: hovering an equipped slot shows the item name; after a reforge it shows `(base`.
- save and reload: depth, gold and party survive `DCIdle.save()` plus a reload.
- corrupt save: garbage in storage gives the "Saved game unreadable" toast, a fresh game, and the old text set aside.
- offline gains dialog: a six hour old save shows "While you were away" with gains and closes.
- fullscreen: a real click on the button makes `#scenewrap` fullscreen and resizes the scene; `F` leaves it.
- regions: all ten regions (depth pinned inside each) build their 3D scenery; cycling them three times keeps renderer geometries and textures flat.
- phone layout: 390x844 touch viewport has no horizontal scroll, scene / hero bar / tab bar fit, tapping a tab works.
- reduced motion: `prefers-reduced-motion` turns the reduced setting on; the game still runs, strikes and draws.
- long run: about six simulated hours of core ticks while the page keeps drawing; no NaN, page keeps rendering, heap stays flat.
