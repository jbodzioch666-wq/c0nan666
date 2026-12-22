# the pictures TRELLIS gets: the head and neck alone
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
H=os.path.expanduser('~').replace(chr(92),'/')+'/Tools/comfy-gen/'; P=H+'afk-orc-head/'
def cut(src,dst,poly):
    im=Image.open(src).convert('RGB'); m=Image.new('L',im.size,0); ImageDraw.Draw(m).polygon(poly,fill=255); m=m.filter(ImageFilter.GaussianBlur(2)); o=Image.new('RGB',im.size,(214,214,214)); o.paste(im,(0,0),m)
    S=1536; q=Image.new('RGB',(S,S),(214,214,214)); q.paste(o,((S-im.width)//2,0)); q.save(dst)
k=1344/500
Q=[(0,0),(1344,0),(1344,int(470*k))]+[(int(x*k),int(y*k)) for x,y in ((430,498),(400,512),(330,524),(260,522),(190,505),(130,470),(108,446),(80,436),(0,436))]
Q2=Q[:3]+[(int(x*k),int(y*k)) for x,y in ((440,520),(400,545),(330,560),(260,558),(190,535),(130,482),(108,450),(80,436),(0,436))]
cut(H+'out/oh_bust_31200.png',P+'m/head_t.png',Q2); cut(H+'out/oh_bustn_31300.png',P+'m/head_n.png',Q)
B=[(0,0),(1344,0),(1344,430*3)]+[(x*3,(y-44)*3) for x,y in ((372,474),(340,486),(290,492),(224,494),(158,492),(108,486),(76,474))]+[(0,430*3)]
cut(P+'pics/back3.png',P+'m/head_b.png',B)
