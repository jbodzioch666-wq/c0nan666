# stalker4: the numbers of gear_stalker.sh (CUT cloakart.py's, CLOAK / HOOD gearfin.py's, MC / MH mask.py's)
CUT='{}'
CLOAK='"metal":[[-0.02,0.12,0.72,1.0,0.35,1,0.3,0.4,0],[-1.4,-0.4,0.7,1.0,0.3,1,0.3,0.5,0]],"rough":[[-2,2,0.92]],"bump":1.6,"tone":0.98,"floor":2.1,"even":0.5'
HOOD='"metal":[[-1,1,0.7,1.0,0.3,1,0.35,0.4,0]],"rough":[[-2,2,0.95]],"bump":1.6,"tone":0.98,"floor":2.1'
DC="a dark forest green cloak, its hem cut in gold-edged leaves, its mantle of carved wood with gold vines and short antler tines"
DH="dark green wool edged with gold leaves"
MC=(--smooth 0.004 --like main:#6c4a34,#5a3a28,#8a6248 --like cloth:#2c3a2c,#22302a,#1c2820,#3c4c40 --like trim:#b08c48,#c8a868 --like none:#e0d4c0,#c8bca8)
MH=(--only cloth,trim --smooth 0.003 --like cloth:#2c3a2c,#22302a,#1c2820,#3c4c40 --like trim:#b08c48,#c8a868)
STRAP=(s4_92905 520 214 844 323); DS="a dark brown leather strap with gold leaves on a running vine"; MS=(--vote 0 --like main:#4c3530,#3a2824,#5c443c --like trim:#d8c080,#b09a58,#8a7440)
