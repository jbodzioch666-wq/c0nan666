# The enlarged picture: the user's own pixels (x3) with only the finest grain of FLUX's "sharper" copy laid over them; the copy is first
# moved onto the original (a smooth field of small shifts), so nothing of the face changes place or colour.
import os
import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
H=os.path.expanduser('~').replace(chr(92),'/')+'/Tools/comfy-gen/'; P=H+'afk-orc-head/'
def L(p): return np.asarray(Image.open(p).convert('RGB')).astype(np.float32)/255
for n in sys.argv[1:]:
    a=L(P+f'pics/{n}3.png'); b=L(H+f'out/oh_{n}s_31000.png'); ga,gb=[nd.gaussian_filter(x.mean(2),2.5) for x in (a,b)]; gb=(gb-nd.gaussian_filter(gb,25)); ga=ga-nd.gaussian_filter(ga,25); gb*=ga.std()/gb.std()
    yy,xx=np.mgrid[0:a.shape[0],0:a.shape[1]].astype(np.float32); dx=np.zeros_like(ga); dy=np.zeros_like(ga)
    for sm in (24,)*6+(14,)*6:
        w=nd.map_coordinates(gb,[yy+dy,xx+dx],order=1,mode='nearest'); gy,gx=np.gradient(w); d=ga-w; q=lambda f:nd.gaussian_filter(f,sm)
        A,B,C,E,F=q(gx*gx)+1e-7,q(gx*gy),q(gy*gy)+1e-7,q(gx*d),q(gy*d); det=A*C-B*B+1e-12; dx+=np.clip((C*E-B*F)/det,-1,1); dy+=np.clip((A*F-B*E)/det,-1,1); dx=np.clip(dx,-8,8); dy=np.clip(dy,-8,8)
    print(n,'shift px mean',float(np.hypot(dx,dy).mean()),'max',float(np.hypot(dx,dy).max()))
    y=b.mean(2); y=nd.map_coordinates(y,[yy+dy,xx+dx],order=3,mode='nearest'); hp=y-nd.gaussian_filter(y,3.0)
    hp=np.clip(hp,-.12,.12); o=np.clip(a+(0.6 if n=='front' else 0.35)*hp[...,None],0,1); Image.fromarray((o*255+.5).astype(np.uint8)).save(P+f'r/{n}.png')
    lo=np.asarray(Image.open(P+f'r/{n}.png').resize((448,512),Image.LANCZOS)).astype(float); print('   back at the size of the sheet: mean difference of 255', np.abs(lo-np.asarray(Image.open(P+f'pics/{n}0.png').convert('RGB'))).mean().round(2))
