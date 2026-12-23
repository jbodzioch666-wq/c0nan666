"""The realm places' pictures: python pics.py [n] [names...] -> pics/<name>_<seed>.png"""
import subprocess, sys, os
H = os.path.dirname(os.path.abspath(__file__))
S = ', a single object, isolated on a plain light grey background, soft even studio lighting, whole object in frame with margin, photoreal product photograph, realistic materials, worn and used, medieval, no text, no letters, no hands, no person'
P = {
 'stall': (61000, 'An empty medieval market stall of dark weathered oak: four square posts, a broad wooden counter at waist height with a plank front, one shelf below, and over it a sloping cloth awning with wide faded stripes of muted madder red and undyed linen, its front edge hanging in a short scalloped valance, front three-quarter view'),
 'goods_bars': (64100, 'About forty small smelted iron ingots, each a slim brick the length of a hand, stacked like firewood in a neat rectangular pile, six side by side and seven layers high, every second layer turned crosswise, a few of the ingots copper, piled on a low rough oak board, front three-quarter view'),
 'goods_cloth': (61200, 'A stack of thick rolled bolts of woollen and linen cloth in muted dark blue, madder red, ochre and undyed cream, lying in an open low wooden crate, front three-quarter view'),
 'goods_food': (61300, 'A low wooden crate and two wicker baskets pushed together, full of round brown loaves, smoked fish, apples and turnips, front three-quarter view'),
 'goods_herbs': (65000, 'A low open wooden crate packed full with thick tied bundles of herbs lying side by side: broad sage leaves, dense rosemary and stout sheaves of purple lavender, each bundle bound with twine, compact and solid, nothing thin sticking out, front three-quarter view'),
 'goods_hides': (63200, 'A tall stack of folded tanned brown leather hides and rolled furs bound with rope, lying on two rough hewn oak beams, front three-quarter view'),
 'goods_wood': (61600, 'A tidy stack of sawn oak planks and short split logs bound with two ropes, on two low bearers, front three-quarter view'),
 'goods_potions': (61700, 'An open wooden crate packed with straw and a dozen stoppered dark glass and stoneware bottles, red and green liquids, corks sealed with wax, front three-quarter view'),
 'goods_ore': (61800, 'A stout open wooden box heaped high with rough lumps of dark ore veined with copper and silver, front three-quarter view'),
 'scales': (61900, 'A large old brass balance scale standing on a turned wooden foot, a tall central column, a level beam and two round shallow brass pans each hanging on three thick chains, front view'),
 'orderboard': (62000, 'A very wide free-standing guild notice board of heavy dark oak: two thick square carved posts on broad feet, one large empty flat plank panel between them, completely bare with no paper on it, a small shingled roof ridge along the top, black iron straps, straight front view'),
 'counter': (62100, 'A long heavy guild hall counter of dark polished oak with carved panels on its front, a thick worn top with a moulded edge, black iron corner bands, nothing on it, front three-quarter view'),
 'tent': (62200, 'A medieval army campaign tent of heavy undyed canvas, a peaked ridge roof, its front flaps tied open showing a dark interior, wooden poles, ropes sewn close along its edges, short scalloped valance, weathered and mud-stained at the hem, front three-quarter view'),
 'palisade': (62300, 'A straight section of a wooden palisade wall: twelve thick upright bark-stripped logs side by side, each sharpened to a point at the top, bound together by two horizontal split beams with rope lashings, straight front view'),
 'maptable': (62400, 'A sturdy campaign trestle table with a large unrolled parchment map of coasts, rivers and mountains covering its top, small carved wooden marker pieces standing on it, a brass candle holder and a dagger holding the corners, seen from the front and a little above'),
 'shield': (62500, 'A plain blank medieval heater shield, its face smooth pale grey-white painted wood with no emblem at all, a riveted dark steel rim, hanging upright, straight front view'),
 'lectern': (62600, 'A tall carved dark oak lectern on a stepped foot, a very large old open book with cream pages lying on its sloping top, brass corners, front three-quarter view'),
 'destrier': (63300, 'A grey medieval warhorse standing still and square on all four legs, a powerful real horse, a long dark blue cloth caparison with a brass-gold border over its back and chest, a leather war saddle and bridle, at each side of the saddle hangs one big square brass lantern with glowing amber glass panes, side three-quarter view'),
 'strider': (62800, 'A tall two-legged flightless riding beast standing still, a long-legged running creature like a cross of a cassowary and a reptile, thick grey-brown hide with rows of short curved thorns down its neck and back, strong scaled legs with three toes, a narrow horned head on a strong neck, a dark green leather saddle, natural history photograph, side three-quarter view'),
}
n = int(sys.argv[1]) if len(sys.argv) > 1 else 3
for k in (sys.argv[2:] or P):
    seed, t = P[k]
    r = subprocess.run([sys.executable, os.path.join(H, '..', 'gen.py'), t + S, '--n', str(n), '--seed', str(seed), '--name', 'rl_' + k, '--out', os.path.join(H, 'pics')], capture_output=True, text=True)
    print(k, r.returncode, (r.stdout + r.stderr)[-160:].strip(), flush=True)
