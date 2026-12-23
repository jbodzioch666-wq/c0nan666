"""The realm places' pieces: name (its file is afk/art/props/rl_<name>.js): (height in metres, 'floor' | 'wall', gear.py's numbers over GEAR, packprop's
numbers ('turn' degrees round the up axis after the bake; ours: 'mirror' 1: the piece's right half (x > 0) laid on its left too, a flaw of one side gone)). The pictures' prompts and seeds: 1_pictures.py."""
GEAR = {'sizeAxis': 'Y', 'origin': 'base', 'tris': 8000, 'res': 2048, 'gain': 1.0, 'keep': 0.002, 'hi': 900000, 'smoothAngle': 45, 'cage': 0.012, 'merge': 0.0002}
IRON = ['iron', '(sat < 0.2) & (lum < 0.3)']
P = {
 'stall': (2.45, 'floor', {'tris': 13000}, {'turn': 90, 'col': 2048, 'q': 74}),
 'orderboard': (2.9, 'floor', {'tris': 9000}, {'turn': 180, 'col': 2048, 'q': 74}),
 'counter': (1.02, 'floor', {}, {'turn': 180, 'metal': [IRON]}),
 'tent': (2.9, 'floor', {'tris': 12000}, {'col': 2048, 'q': 74}),
 'palisade': (2.4, 'floor', {'tris': 9000}, {'tone': 1.9}),
 'maptable': (1.3, 'floor', {'tris': 9000}, {'turn': 180, 'scale': [1.45, 1, 1.25], 'tone': 0.8}),
 'shield': (0.8, 'wall', {'tris': 5000}, {'mirror': 1, 'tone': 0.8, 'metal': [['iron', 'lum < 0.4']]}),
 'scales': (0.72, 'floor', {'tris': 14000, 'cage': 0.006, 'merge': 0.0001}, {'tone': 1.8, 'metal': [['brass', '(hue > 25) & (hue < 75) & (y > 0.12)']]}),
 'lectern': (1.35, 'floor', {}, {'turn': 180, 'tone': 1.6}),
 'goods_bars': (0.46, 'floor', {}, {'tone': 1.9, 'sat': 0.85, 'metal': [['iron', 'sat < 0.28'], ['copper', '(sat > 0.45) & (hue < 28) & (y > 0.1)']]}),
 'goods_cloth': (0.62, 'floor', {}, {'tone': 1.45, 'sat': 0.72}), 'goods_food': (0.6, 'floor', {}, {'tone': 1.4, 'q': 72}), 'goods_herbs': (0.68, 'floor', {'tris': 14000, 'solid': 0.003, 'remesh': 0.0045, 'cage': 0.008}, {'q': 62, 'col': 768, 'relief': 0.6, 'tone': 1.6, 'sat': 0.85}),
 'goods_hides': (0.6, 'floor', {}, {'tone': 1.35}), 'goods_wood': (0.52, 'floor', {}, {'tone': 1.5}), 'goods_ore': (0.62, 'floor', {}, {'tone': 2.0, 'sat': 0.4}), 'goods_potions': (0.55, 'floor', {'tris': 10000, 'solid': 0.002, 'remesh': 0.0034, 'cage': 0.006}, {'q': 66, 'col': 800, 'tone': 0.85, 'metal': [['glass', '(y > 0.33) & (lum < 0.35)']]}),
 'destrier': (2.15, 'floor', {'tris': 15000, 'smoothAngle': 60}, {'turn': -90, 'tone': 1.4, 'col': 2048, 'q': 74}),
 'strider': (2.3, 'floor', {'tris': 15000, 'smoothAngle': 60}, {'col': 2048, 'q': 74, 'tone': 1.35}),
}
