# hex4's design picture: shoulder points drawn in toward their plates, the rib collar lowered (FLUX would not); then a clean-up edit
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates as mc
a=np.asarray(Image.open('p/f4_95402.png').convert('RGB')).astype(float);H,W=a.shape[:2];y,x=np.mgrid[0:H,0:W].astype(float)
def warp(a,sy,sx): return np.stack([mc(a[...,c],[sy,sx],order=1,mode='nearest') for c in range(3)],-1)
def ss(t): t=np.clip(t,0,1);return t*t*(3-2*t)
# collar: rows between pivot 455 and the ear lobes
ox,oy=300,220;pv=oy+238;f=.55;src=np.where(y<pv,np.maximum(pv-(pv-y)/f,oy+86),y);m=((x>ox+225)&(x<ox+302)|(x>ox+447)&(x<ox+525))&(y>oy+86)&(y<pv);a=np.where(m[...,None],warp(a,np.where(m,src,y),x),a)
sx,sy=x.copy(),y.copy()
for ax,sg in ((ox+243,-1),(ox+507,1)):
    ay=oy+262;dx,dy=(x-ax)*sg,y-ay;r=np.hypot(dx,dy);th=np.degrees(np.arctan2(-dy,dx));w=ss((th-(-6))/8)*ss((128-th)/12);r0=95;f=.42;rs=np.where(r>r0,np.minimum(r0+(r-r0)/f,r+110),r);k=np.where(r>r0,1+(rs/np.maximum(r,1)-1)*w*(1-ss((r-300)/60)),1);on=dx>-60;k=np.where(on,k,1);sx=np.where((k!=1),ax+(x-ax)*k,sx);sy=np.where(k!=1,ay+(y-ay)*k,sy)
b=warp(a,sy,sx);q=(x>ox+228)&(x<ox+522)&(y<oy+240);b=np.where(q[...,None],a,b);Image.fromarray(b.clip(0,255).astype(np.uint8)).save('r/hex4sq.png')
