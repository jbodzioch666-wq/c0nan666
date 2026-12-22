# Depthcrawl AFK heroes, the Half-Orc's and Halfling's pictures (2026-12-21; gear_prompts.md "The second Half-Orc and Halfling"). Run in a work folder holding r/;
# the FLUX pictures are read from ~/Tools/comfy-gen/out (O).
# the Cutpurse's picture: the new head, a smaller head and longer legs -> r/purse_front0.png
import os
import numpy as np, sys
from PIL import Image
from scipy import ndimage
O=os.path.join(os.path.expanduser('~'),'Tools','comfy-gen','out','')
def paste(full, head, box):   # box x0,y0,size at 1x (1344 wide); both at 2x
    x0,y0,s=[2*v for v in box]; F=np.asarray(full.resize((2688,4032),Image.LANCZOS)).astype(np.float32)/255; H=np.asarray(head.resize((s,s),Image.LANCZOS)).astype(np.float32)/255
    c=F[y0:y0+s,x0:x0+s].copy(); g=lambda a: ndimage.gaussian_filter(a.mean(2),3)-ndimage.gaussian_filter(a.mean(2),25)
    q=slice(int(s*.35),int(s*.95)); X=np.fft.ifft2(np.fft.fft2(g(c)[q,q])*np.conj(np.fft.fft2(g(H)[q,q]))).real; n=X.shape[0]; dy,dx=np.unravel_index(X.argmax(),X.shape); dy=dy-n if dy>n//2 else dy; dx=dx-n if dx>n//2 else dx; print('shift',dx,dy)
    H=np.roll(H,(dy,dx),(0,1)); yy,xx=np.mgrid[0:s,0:s]; w=np.clip(np.minimum.reduce([xx,s-1-xx,yy,s-1-yy])/(s*.1),0,1); w=(w*w*(3-2*w))[...,None]
    F[y0:y0+s,x0:x0+s]=c*(1-w)+H*w; return F
def warp(F, cx, chin, shl, crotch, ankle, sh=0.82, sl=1.2):   # rows in 2x px; output rows -> source rows
    n=F.shape[0]; y=np.arange(n)
    sy=np.ones(n); t=np.clip((shl-y)/(shl-chin),0,1); t=t*t*(3-2*t); sy=1+(sh-1)*t
    leg=np.clip((y-crotch)/80,0,1)*np.clip((ankle-y)/80,0,1); sy=sy+(sl-1)*leg
    Y=np.cumsum(sy); Y=Y-Y[0]; tot=int(Y[-1]); src=np.interp(np.arange(tot),Y,y); sx=np.interp(src,y,1+(sh-1)*t)
    X=np.arange(F.shape[1]); G=np.empty((tot,F.shape[1],3),np.float32)
    for c in range(3):
        cc=np.stack([np.repeat(src[:,None],F.shape[1],1),cx+(X[None]-cx)/sx[:,None]]); G[...,c]=ndimage.map_coordinates(F[...,c],cc,order=1,mode='nearest')
    return G
def frame(G):   # onto 2688x4032, plain backdrop kept by scaling
    k=4032/G.shape[0]; w=int(G.shape[1]*k); im=Image.fromarray((np.clip(G,0,1)*255).astype(np.uint8)).resize((w,4032),Image.LANCZOS)
    a=np.asarray(im); L=(2688-w)//2; 
    if L>=0: a=np.pad(a,((0,0),(L,2688-w-L),(0,0)),mode='edge')
    else: a=a[:,-L:-L+2688]
    return Image.fromarray(a)
if __name__=='__main__':
    F=paste(Image.open(O+'art1_purse_12201.png').convert('RGB'),Image.open(O+'art1_phead_12404.png').convert('RGB'),(452,60,440))
    im=frame(warp(F,1344,960,1200,2500,3560)); im.save('r/purse_front0.png')
