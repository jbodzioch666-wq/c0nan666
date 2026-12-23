# stalker4: the numbers of gear_stalker.sh (CUT cloakart.py's, CLOAK / HOOD gearfin.py's, MC / MH mask.py's)
CUT='{"hx":0.095,"bk":0.045,"el":[0.25,0.36,0.35]}'
CLOAK='"metal":[[-0.02,0.12,0.72,1.0,0.35,1,0.3,0.4,0],[-1.4,-0.4,0.7,1.0,0.3,1,0.3,0.5,0]],"rough":[[-2,2,0.92]],"bump":1.6,"tone":0.98,"floor":2.1,"even":0.5'
HOOD='"metal":[[-1,1,0.7,1.0,0.3,1,0.35,0.4,0]],"rough":[[-2,2,0.95]],"bump":1.6,"tone":0.98,"floor":2.1'
DC="a dark forest green cloak, its hem cut in gold-edged leaves, its mantle of carved wood with gold vines and short antler tines"
DH="dark green wool edged with gold leaves"
MC=(--smooth 0.004 --like main:#6c4a34,#5a3a28,#8a6248 --like cloth:#2c3a2c,#22302a,#1c2820,#3c4c40 --like trim:#b08c48,#c8a868 --like none:#e0d4c0,#c8bca8)
MH=(--only cloth,trim --smooth 0.003 --like cloth:#2c3a2c,#22302a,#1c2820,#3c4c40 --like trim:#b08c48,#c8a868)
STRAP=(s4_92905 520 214 844 323); DS="a dark brown leather strap with gold leaves on a running vine"; MS=(--vote 0 --like main:#4c3530,#3a2824,#5c443c --like trim:#d8c080,#b09a58,#8a7440)
B_bow='{"len":1.45,"sizeAxis":"Y","origin":"centre","tris":6500,"res":1536,"cage":0.004,"metalSat":0.0,"gain":1,"smoothAngle":50,"keep":0.002,"rot":[["Y",180]],"move":[["np.interp(abs(y),[0,.07,.14,.21,.28,.35,.42,.49,.56,.63,.73],[-.113,-.113,-.121,-.108,-.083,-.048,-.0045,.044,.087,.11,.11])+(x-np.interp(abs(y),[0,.07,.14,.21,.28,.35,.42,.49,.56,.63,.73],[-.113,-.113,-.121,-.108,-.083,-.048,-.0045,.044,.087,.11,.11]))*np.interp(abs(y),[.066,.09,.25,.35,.42,.56,.66,.73],[1.1,1,.8,.64,.56,.66,.8,.9])", "y", "z*np.interp(abs(y),[.066,.1],[1.22,1])"]]}'
B_arrow='{"len":0.8,"sizeAxis":"Y","origin":"base","tris":2600,"res":1024,"cage":0.002,"metalSat":0.0,"gain":1,"smoothAngle":50,"keep":0.002}'
B_quiver='{"len":0.7,"sizeAxis":"Y","origin":"centre","tris":10000,"res":1536,"cage":0.003,"metalSat":0.0,"gain":1,"smoothAngle":60,"keep":0.002}'
HEM=-9
