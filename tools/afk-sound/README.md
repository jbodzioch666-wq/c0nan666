# Sounds of Depthcrawl AFK

`sounds.json` says what every sound is cut from; `build.py` cuts, evens and packs it into `afk/art/sound/<group>.js` (base64 MP3, mono 44.1 kHz), writes the list of
files into `afk/src/sound.js` (the FILES block) and `afk/art/sound/CREDITS.md`. `afk/src/sound.js` plays them.

    <python> -I tools/afk-sound/build.py <folder with the sources> [--only=slot,...] [--dry] [--sheets=DIR] [--wav=DIR]

Python needs numpy, scipy, PyAV and Pillow (ComfyUI's own has them: `~/Tools/ComfyUI_windows_portable/python_embeded/python.exe`). The sources are in
`~/Tools/comfy-gen/afk-sound/src` (not in git; CREDITS.md has each one's page). `--only` tries single sounds and packs nothing; `--sheets` draws the waveform and spectrogram of
every take; `--wav` writes them to listen to.

## sounds.json

- `sources`: `{id: {file, name, author, page, licence}}`, `file` under the source folder.
- `slots`: `{name: {group, label, takes: [...]}}`. The group is the file it goes into: `fight`, `hero`, `magic`, `ui`, `f_<family>` (a foe family's `_a` attack, `_h` hurt, `_d` death),
  `t_<trade>`, `b_<bed>`. A bed has `loop: 1` and one take; `xf` (s) is how much of its end is laid over its beginning.
- a take: `{src, cut: [from, to] (s), rate (pitch and speed), hp, lp (Hz), rev, in, out (fades, s)}`, or `{layers: [take + at (s), db]}` for recordings laid over one another.

Every take is brought to one loudness (its loudest 0.1 s, 0.3 s for long ones; beds to -26), so how loud a sound plays is set in one place: `GAIN` in `sound.js`.

## Adding one

1. A real recording, CC0 or public domain, checked on its own page. No synthesised sounds, no beeps. Sites that shut out robots or need a login are left alone.
2. Add it to `sources`, a slot with 3 to 6 takes, run with `--only=<slot> --dry --sheets=... --wav=...`. In the picture a recording is broad and uneven; clean steady lines are a synthesiser (bells and bowls apart).
   `cuts.py <file> --hits=6 --len=0.6` or `--parts=4 --min=0.3 --max=2` finds the blows or the loud stretches in a long recording.
3. Run it whole, give the sound its `GAIN` (and `GAP`) in `sound.js` and play it: `AFKSound.play('<slot>', {pan})`.
4. Test `sound`.

A new foe needs a line in `FOES` in `sound.js` (voice family, what it is made of, how it walks), a new zone, trade or place its beds in `ZONE` / `TRADE` / `PLACE`: the test asks for each.
