"""The hall of the realm's own showpieces: the emblems struck on the achievements' medals, and the trophies the house hangs as shapes made in code.
python 1_pictures.py <workdir> [n] [names...] -> <workdir>/p/<name>_<seed>.png (a running ComfyUI). Then ../afk-bronze/2_models.sh, then 3_pack.py."""
import subprocess, sys, os
W = sys.argv[1]; GEN = os.path.expanduser('~/Tools/comfy-gen/gen.py')
S = (', sculpted in very high relief on a plain round flat disc, one solid piece of matt pale grey clay, a sculptor\'s model for a struck medal, bold deep modelling, crisp chiselled detail, the emblem '
     'fills most of the disc, smooth empty background on the disc, a plain narrow raised rim, seen exactly from the front, isolated on a white background, soft light from the upper left, no text, no letters, no ribbon')
M = {
 'm_combat': (81000, 'Two crossed medieval longswords, points up, in front of a small round shield'),
 'm_level': (81100, 'A knight\'s closed great helm seen from the front with a tall plume and a laurel wreath under it'),
 'm_trades': (81200, 'A blacksmith\'s hammer crossed with a miner\'s pickaxe over an ear of wheat'),
 'm_quests': (81300, 'A long feather quill lying across an unrolled parchment scroll with a wax seal'),
 'm_collection': (81400, 'The head of a noble stag with a broad crown of antlers, seen from the front'),
 'm_wealth': (81550, 'Three tall neat stacks of plain round coins side by side, the middle one tallest, with a few loose coins lying at their foot'),
 'm_realm': (81600, 'A royal crown above a strong castle with three towers'),
 'm_house': (81700, 'A cosy medieval timber framed cottage with a steep roof and a smoking chimney'),
 'm_talents': (81800, 'A great old oak tree with wide spreading branches and strong roots'),
 'm_tempering': (81950, 'A large blacksmith\'s anvil with a heavy hammer standing on it, a sword lying across behind it'),
 'm_explore': (82000, 'An eight pointed compass rose over a mountain range'),
}
O = ', a single object, isolated on a plain light grey background, soft even studio light, whole object in frame with margin, photoreal museum photograph, realistic materials, worn and old, no text, no hands, no person, no stand'
T = {
 't_delvings_trophy': (83000, 'A massive dark steel signet ring of a dead king with a big oval deep blue engraved stone in a beaded setting, seen from the front and a little above, standing upright'),
 't_delvings_rare1': (83100, 'The long thick leathery tongue of a monster chest, dark red, curling at its tip, its root held by an iron hinge with a row of long yellow teeth, front view, hanging down'),
 't_fen_trophy': (83200, 'A primitive necklace of seven long curved yellowed fangs with brass caps on a thick braided leather cord, lying closed as a ring, front view'),
 't_fen_rare1': (83300, 'One enormous thick crocodile tooth, yellowed ivory with cracks and brown stains at its root, a worn brass band round the root, standing upright, point down, front view'),
 't_barrows_rare1': (83400, 'An old silver tiara with pale blue teardrop stones and a long tattered translucent white mourning veil hanging down from it in deep folds, front view'),
 't_rustgut_trophy': (83500, 'A thick braided rust red dwarf beard cut off as a trophy, held by two heavy engraved brass beard rings set with small red stones, hanging down, front view'),
 't_ashdune_trophy': (83600, 'One long curved sandworm fang, sand coloured and ridged, darker at its rough broken root, a leather wrap round the root, side view'),
 't_rimefang_trophy': (83700, 'A heavy giant\'s neck torc of three thick twisted gold strands, an open ring with two carved ice bear heads as its ends, front view'),
 't_drownchapel_trophy': (83800, 'An ornate drowned brass church censer on three short chains gathered in a ring, pierced lid, green verdigris, a few barnacles, front view'),
 't_thornwild_rare1': (83950, 'A tanned pelt of a great black panther folded into a neat thick bundle, very short sleek smooth glossy blue-black coat like polished velvet, the smooth head with short ears lying on top facing the viewer, a brown leather strap tied round the bundle, front view'),
 't_necropolis_rare1': (84000, 'A huge ancient egyptian eye amulet of polished lapis lazuli and turquoise in a heavy gold frame, thick and sculpted, front view'),
 't_undervault_rare1': (84100, 'One huge hooked tooth of a giant purple worm, pinkish ivory, thick at its ragged root with a piece of dark purple gum, front three-quarter view'),
 't_brinewrack_trophy': (84200, 'A broken shard of a giant sea turtle shell, thick, mossy green and amber plates with growth rings, a jagged edge, a few barnacles, front view'),
 't_cinderthrone_rare1': (84300, 'A heavy black iron branding iron, a short twisted handle wrapped in leather, its head a big spoked wheel glowing orange hot, standing upright, front view'),
 't_frostcrown_trophy': (84400, 'A broken shard of a crown of dark silver with five tall jagged pale blue ice crystals growing up out of it, frosted, front view'),
 't_frostcrown_rare1': (84500, 'A thick shaggy white yeti mane mounted on a small carved dark wood bar, long hanging white and pale grey fur locks, front view'),
}
ALL = {**M, **T}
n = int(sys.argv[2]) if len(sys.argv) > 2 else 2
for k in (sys.argv[3:] or ALL):
    seed, t = ALL[k]
    r = subprocess.run([sys.executable, GEN, t + (O if k in T else S), '--n', str(n), '--seed', str(seed), '--name', k, '--out', os.path.join(W, 'p')], capture_output=True, text=True)
    print(k, r.returncode, (r.stdout + r.stderr)[-120:].strip(), flush=True)
