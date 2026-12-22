"""The gear.py parameters of a piece as one line of json: the house defaults, its size from pieces.py, its own from params.json."""
import sys, os, json
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H); from pieces import P
n = sys.argv[1]; d = {'len': P[n][0][1], 'sizeAxis': 'Y', 'origin': 'base', 'tris': 12000, 'res': 2048, 'gain': 1.0, 'keep': 0.002, 'hi': 900000, 'smoothAngle': 45, 'cage': 0.012, 'merge': 0.0002}
d.update(json.load(open(os.path.join(H, 'params.json'))).get(n, {}).get('gear', {})); print(json.dumps(d))
