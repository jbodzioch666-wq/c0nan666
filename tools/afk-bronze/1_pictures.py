"""The trophy hall's own things: the realm's 18 mounts as little bronzes, and the trophies that boards and lathes cannot make.
python 1_pictures.py <workdir> [n] [names...] -> <workdir>/p/<name>_<seed>.png (a running ComfyUI). Names: P (bronzes), T (trophies, t_<collectible>)"""
import subprocess, sys, os
W = sys.argv[1]; GEN = os.path.expanduser('~/Tools/comfy-gen/gen.py')
S = ', the whole statuette stands on a small plain oblong bronze base, a single solid cast bronze sculpture, 19th century animalier bronze, matt dark brown patina, crisp chiselled detail, realistic anatomy, isolated on a plain light grey background, soft even studio light, whole object in frame with margin, museum photograph, no text, no person, side three-quarter view'
P = {
 'bramblewood': (71000, 'A small antique bronze statuette of a red deer stag standing with its head raised, a broad crown of thick antlers'),
 'delvings': (71100, 'A small antique bronze statuette of a stout shaggy pit pony standing, a thick mane and tail, a little pack saddle on its back'),
 'fen': (71200, 'A small antique bronze statuette of a tall long-legged wading bird like a giant heron walking, a saddle strapped on its back, thick strong legs'),
 'barrows': (71300, 'A small antique bronze statuette of a huge gaunt wolfhound standing alert, its ribs showing, a heavy spiked collar'),
 'saltmarrow': (71400, 'A small antique bronze statuette of a sea turtle swimming with its front flippers spread wide, resting on a curling wave, a small saddle on its shell'),
 'rustgut': (71500, 'A small antique bronze statuette of a sturdy mule with long ears standing, two big baskets of ore hanging at its sides'),
 'ashdune': (71600, 'A small antique bronze statuette of a two-legged running desert lizard like an ostrich with a long thick tail, in full stride, a saddle on its back'),
 'crownkeep': (71700, 'A small antique bronze statuette of a medieval warhorse in full plate barding and armoured head, trotting with one foreleg raised'),
 'rimefang': (71800, 'A small antique bronze statuette of a massive bull moose standing with very broad flat palmate antlers and a heavy shaggy neck'),
 'drownchapel': (71900, 'A small antique bronze statuette of a seahorse standing upright, its thick tail coiled below it, a ridged body and a crest'),
 'thornwild': (72000, 'A small antique bronze statuette of a stag rearing up on its hind legs, antlers like gnarled branches, short thorns along its neck and back'),
 'necropolis': (72100, 'A small antique bronze statuette of a gaunt skeletal camel walking, one hump, bones showing under the skin'),
 'wyrmspine': (72200, 'A small antique bronze statuette of a wyvern perched on a rock, two strong legs, its two thick leathery wings half raised, a long curled tail'),
 'undervault': (72300, 'A small antique bronze statuette of a mechanical ram made of riveted plates and round cog wheels, great curled horns, standing'),
 'brinewrack': (72400, 'A small antique bronze statuette of a manta ray gliding upward with wide curved wings, standing on a short thick wave shaped stem'),
 'cinderthrone': (72500, 'A small antique bronze statuette of a fierce demon horse rearing up on its hind legs, mane and tail like thick licking flames'),
 'frostcrown': (72600, 'A small antique bronze statuette of a young dragon sitting upright like a cat, four legs, wings folded on its back, small horns, tail round its feet'),
 'abyss': (72700, 'A small antique bronze statuette of a deep sea devil ray with two forward curling horns, thick wings bent down and a long barbed tail curving up, on a thick stem of coral'),
}
O = ', a single object, isolated on a plain light grey background, soft even studio light, whole object in frame with margin, photoreal museum photograph, realistic materials, worn and old, no text, no hands, no person, no stand'
T = {
 't_bramblewood_trophy': (73000, 'The mounted trophy head of an owlbear: a huge fierce brown feathered owl head with a hooked dark beak, amber eyes and tufted ears, cut cleanly at the neck, front three-quarter view'),
 't_bramblewood_rare1': (73100, 'A massive old beast collar of thick cracked black leather with a ruff of grey ash-coloured fur, big iron spikes and an iron ring, lying closed as a circle, seen from the front and a little above'),
 't_fen_rare2': (73200, 'A corroded bronze king crown with tall broken points, green verdigris, swamp moss and small brown mushrooms growing on it, front view'),
 't_barrows_trophy': (73300, 'A royal funeral mask of beaten gold, a calm bearded king with closed eyes, a narrow band of dark blue enamel over the brow, straight front view'),
 't_saltmarrow_trophy': (73400, 'A weathered black felt pirate captain tricorn hat with a tarnished gold braid edge and one ragged white feather, front three-quarter view'),
 't_saltmarrow_rare1': (73500, 'The severed dorsal fin of a huge shark, thick slate blue-grey skin, a ragged notched rear edge with old scars, standing upright, side view'),
 't_rustgut_rare1': (73600, 'A huge digging claw of a giant mole, four thick long yellowed talons on a short dark leathery paw, front three-quarter view'),
 't_ashdune_rare1': (73700, 'A small carved sandstone sphinx head with a broken nose, worn smooth by sand, rows of carved lines on its headcloth, front three-quarter view'),
 't_crownkeep_trophy': (73800, 'A showy golden king crown with tall fleur points and large red glass stones, one point bent, red velvet inside, front view'),
 't_crownkeep_rare1': (73900, 'A court jester cap with three stuffed drooping horns of worn red, ochre and green cloth, a brass bell at each tip, front view'),
 't_rimefang_rare1': (74000, 'A heavy iron heart the size of a head made of riveted black furnace plates with pipe stumps, glowing orange cracks between the plates, front view'),
 't_drownchapel_rare1': (74100, 'A huge preserved monstrous eyeball, pale green-white, a golden iris with a slit pupil, dark red veins and a short ragged stump of flesh behind it, front view'),
 't_thornwild_trophy': (74200, 'A large wooden seed shaped like a human heart, bark ridges and roots curling round it, a soft green glow in a crack and two small fresh green leaves on top, front view'),
 't_necropolis_trophy': (74300, 'An egyptian jackal head mask of black lacquered wood with gold bands and tall pointed ears, gold rimmed eyes, front three-quarter view'),
 't_necropolis_rare2': (74400, 'A thick black snake lying coiled in a tight spiral, dark violet scales with a dull shine, its head resting on top, mummified, seen from the front and a little above'),
 't_wyrmspine_trophy': (74500, 'One huge curved dragon horn, ridged, dark grey at its broken base and pale ivory at the tip, side view'),
 't_wyrmspine_rare1': (74600, 'A single enormous black dragon scale like a shield, layered ridges, a deep violet sheen, a chipped edge, front view'),
 't_undervault_trophy': (74700, 'A single huge stone finger knuckle broken from a giant statue, rough grey granite with carved runes inlaid with gold, front three-quarter view'),
 't_brinewrack_rare1': (74800, 'The beak of a giant squid, two thick curved black-brown horny jaws half open, pale worn edges, side three-quarter view'),
 't_cinderthrone_trophy': (74900, 'A pair of great curved demon horns joined by a piece of charred skull, dark red-black, ridged, the tips glowing dull ember, front view'),
 't_abyss_trophy': (75000, 'An old sunken bronze ship bell, green verdigris, barnacles and a few small corals grown on it, front view'),
 't_abyss_rare1': (75100, 'A small ornate reliquary casket of blackened gold like a lantern, a skull carved on top, green glowing glass in its sides, front three-quarter view'),
}
ALL = {**P, **T}
n = int(sys.argv[2]) if len(sys.argv) > 2 else 2
for k in (sys.argv[3:] or ALL):
    seed, t = ALL[k]
    r = subprocess.run([sys.executable, GEN, t + (O if k in T else S), '--n', str(n), '--seed', str(seed), '--name', k, '--out', os.path.join(W, 'p')], capture_output=True, text=True)
    print(k, r.returncode, (r.stdout + r.stderr)[-120:].strip(), flush=True)
