# stalker3: the numbers of gear_stalker.sh (CUT cloakart.py's, CLOAK / HOOD gearfin.py's, MC / MH mask.py's)
CUT='{"hx":0.095,"bk":0.018,"el":[0.25,0.36,0.35]}'
CLOAK='"metal":[[-0.02,0.12,0.72,1.0,0.35,1,0.3,0.4,0],[-1.4,-0.4,0.7,1.0,0.3,1,0.3,0.5,0]],"rough":[[-2,2,0.92]],"bump":1.6,"tone":0.98,"floor":2.1,"even":0.6'
HOOD='"rough":[[-2,2,0.95]],"bump":1.6,"tone":0.98,"floor":2.1'
DC="a moss green cloak with a gold vine hem, its mantle of three rows of leather leaves edged in gold, a bronze leaf clasp"
DH="moss green wool"
MC=(--smooth 0.004 --like main:#6c4a34,#5a3a28,#8a6248 --like cloth:#3c4630,#30402c,#2a3222,#4c5a48 --like trim:#b08c48,#c8a868)
MH=(--only cloth,trim --smooth 0.003 --like cloth:#3c4630,#30402c,#2a3222,#4c5a48 --like trim:#b08c48,#c8a868)
STRAP=(s3_92904 560 178 1010 329); DS="a strap of brown leather tooled with a gold vine, a gold line along each edge"; MS=(--vote 0 --like main:#875a4a,#7a4430,#5a3020,#3a2018 --like trim:#c8a868,#a08050,#e0c890)
B_bow='{"len":1.45,"sizeAxis":"Y","origin":"centre","tris":9000,"res":1536,"cage":0.004,"metalSat":0.0,"gain":1,"smoothAngle":50,"keep":0.002}'
B_arrow='{"len":0.8,"sizeAxis":"Y","origin":"base","tris":2600,"res":1024,"cage":0.002,"metalSat":0.0,"gain":1,"smoothAngle":50,"keep":0.002}'
B_quiver='{"len":0.7,"sizeAxis":"Y","origin":"centre","tris":10000,"res":1536,"cage":0.003,"metalSat":0.0,"gain":1,"smoothAngle":60,"keep":0.002}'
HEM=-9
