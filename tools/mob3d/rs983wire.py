# RS-983: the arachnid remake's game wiring (exact strings, each count asserted). Steps: scorpion, spider, crab - each run once on the
# html, from the repository's root (python tools/mob3d/rs983wire.py scorpion). pack.py writes the kits and the kit code (m3dArachKit).
import sys
F = 'depthcrawl.html'; s = open(F, 'rb').read().decode('utf8').replace('\r\n', '\n')
def rep(a, b, n=1):
    global s; c = s.count(a); assert c == n, (c, a[:120]); s = s.replace(a, b)
STEPS = sys.argv[1:]; assert STEPS and all(x in ('scorpion', 'spider', 'crab') for x in STEPS), 'name the steps: scorpion spider crab'
if 'scorpion' in STEPS:
    rep("  'giant scorpion':   MP(mpArachnid,{kind:'scorpion', chitin:'#8a5a2a'},0.66),",
        "  'giant scorpion':   MP(mpArachnid,{mobk:'scorpion', kind:'scorpion', chitin:'#8a5a2a'},0.66),   /* (RS-983) the image-to-3D emperor scorpion in its own dark shell, see m3dArachKit; the old figure stands in until it loads */")
    rep("  'giant desert scorpion': MP(mpArachnid,{kind:'scorpion', chitin:'#b88a4a'},0.74),",
        "  'giant desert scorpion': MP(mpArachnid,{mobk:'scorpion', kitDye:'#b88a4a', kind:'scorpion', chitin:'#b88a4a'},0.74),   /* (RS-983) the same kit dyed the desert's sand yellow */")
    rep("  'giant scorpion swarm': MP(mpSwarm,{paint:mpArachnid, o:{kind:'scorpion', chitin:'#8a5a2a'},",
        "  'giant scorpion swarm': MP(mpSwarm,{paint:mpArachnid, o:{mobk:'scorpion', kind:'scorpion', chitin:'#8a5a2a'},")
if 'spider' in STEPS:   # (the cave spider is the giant spider's own portrait and the broodmother a taller copy sharing its options: both wear the kit with it)
    rep("  'giant spider':     MP(mpArachnid,{chitin:'#3a302c', mark:'#b02424'},0.72),",
        "  'giant spider':     MP(mpArachnid,{mobk:'spider', chitin:'#3a302c', mark:'#b02424'},0.72),   /* (RS-983) the image-to-3D wolf spider in its own dark hide, its eyes lit red, see m3dArachKit; the old figure stands in until it loads */")
    rep("  'frost spider':     MP(mpArachnid,{chitin:'#8aa8c0', frost:true, eyes:'140,220,255'},0.72),",
        "  'frost spider':     MP(mpArachnid,{mobk:'spider', kitDye:'#a8c4dc', kitDyeK:{ g:0.35, keep:0.08, lo:0.45, hi:1.5 }, chitin:'#8aa8c0', frost:true, eyes:'140,220,255'},0.72),   /* (RS-983) the same kit dyed a pale frozen blue, ice standing out of its abdomen, its eyes lit ice blue */")
if 'crab' in STEPS:
    rep("  'giant crab':       MP(mpArachnid,{kind:'crab', chitin:'#b8503a'},0.62),",
        "  'giant crab':       MP(mpArachnid,{mobk:'crab', kind:'crab', chitin:'#b8503a'},0.62),   /* (RS-983) the image-to-3D crab in its own dark red-brown shell, see m3dArachKit; the old figure stands in until it loads */")
s2 = s.replace('\r\n', '\n').replace('\n', '\r\n'); assert '\r\r' not in s2
open(F, 'wb').write(s2.encode('utf8')); print('ok', STEPS)
