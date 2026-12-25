"""The mounts' tack made as things of their own (window.AFKArt.prop_<name>, the house props' format). name: (length in metres along x or height, gear.py's numbers
over GEAR, packprop's numbers over ../afk-props). PIC: the picture's words and first seed; PICK: the picture taken."""
S = ', a single object, isolated on a plain light grey background, soft even studio lighting, whole object in frame with margin, photoreal product photograph, realistic materials, worn and used, medieval, no text, no letters, no horse, no animal, no stand, no person'
PIC = {
 'saddle': (71000, 'A medieval woodland riding saddle standing by itself: oiled dark brown leather, a deep seat, a low rounded pommel and a raised cantle, long side flaps tooled with oak leaves and edged with small brass studs, thick moss green felt padding showing under the flaps, a short strap and an iron stirrup lying flat against each flap, front three-quarter view from slightly above'),
}
GEAR = {'sizeAxis': 'Y', 'origin': 'base', 'tris': 7000, 'res': 2048, 'gain': 1.0, 'keep': 0.002, 'hi': 900000, 'smoothAngle': 50, 'cage': 0.012, 'merge': 0.0002}
PICK = {'saddle': 71000}
# (71000's good side - the seat, the tooled flap with its studs, the stirrup's strap - kept and mirrored; its bent end cut off; the pommel then turned to the front)
P = {'saddle': (0.62, 'floor', {'rot': [['Y', 90]], 'cut': 'y < 0.05'}, {'col': 1024, 'nrm': 512, 'mirror': 1, 'turn': 180, 'foot': 0.0, 'tone': 1.0, 'scale': [1, 1, 1.12]})}
