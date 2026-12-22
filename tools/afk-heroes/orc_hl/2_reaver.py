# Depthcrawl AFK heroes, the Half-Orc's and Halfling's pictures (2026-12-21; gear_prompts.md "The second Half-Orc and Halfling"). Run in a work folder holding r/;
# the FLUX pictures are read from ~/Tools/comfy-gen/out (O).
# the sharp head on the Bloodreaver's picture -> r/reaver_front.png, r/reaver_tusk.png
import os
import numpy as np
from PIL import Image
from scipy import ndimage
from lab import *
O=os.path.join(os.path.expanduser('~'),'Tools','comfy-gen','out','')
full=Image.open(O+'art1_reaverg_11203.png').convert('RGB').resize((2688,4032),Image.LANCZOS)
hd=Image.open('r/orc_head.png').resize((880,880),Image.LANCZOS); tm=Image.open('r/orc_tuskmask.png').resize((880,880),Image.LANCZOS)
F=np.asarray(full).astype(float)/255; H=np.asarray(hd).astype(float)/255
c=F[40:920,904:1784].copy(); g=lambda a: ndimage.gaussian_filter(a.mean(2),3)-ndimage.gaussian_filter(a.mean(2),25)
A,B=g(c),g(H); X=np.fft.ifft2(np.fft.fft2(A)*np.conj(np.fft.fft2(B))).real; dy,dx=np.unravel_index(X.argmax(),X.shape); dy=dy-880 if dy>440 else dy; dx=dx-880 if dx>440 else dx; print('shift',dx,dy)
yy,xx=np.mgrid[0:880,0:880]; w=np.clip(np.minimum.reduce([xx,879-xx,yy,879-yy])/90.,0,1); w=w*w*(3-2*w)
H=np.roll(H,(dy,dx),(0,1)); T=np.roll(np.asarray(tm).astype(float)/255,(dy,dx),(0,1))
F[40:920,904:1784]=c*(1-w[...,None])+H*w[...,None]
L=lab(F); hl=L[40:920,904:1784]
fc=hl[330:520,330:560].reshape(-1,3); fc=fc[(fc[:,1]<-2)&(fc[:,0]>45)]; tgt=np.median(fc,0); print('face lab',tgt)
sk=np.clip((-L[...,1]-1.5)/2.5,0,1)*(L[...,0]>12); sk=ndimage.gaussian_filter(ndimage.grey_opening(sk,5),2)
y=np.arange(4032)[:,None]; sk[900:920]*=1; reg=np.ones_like(sk); reg[:860,1000:1700]=0.35   # (the head: gently)
s=(sk*reg)[...,None]; ab=np.broadcast_to(tgt[1:]*np.array([1.15,1.0]),L[...,1:].shape)
sc=np.clip(L[...,:1]/60,0.35,1.1); N=L.copy(); N[...,1:]=L[...,1:]*(1-s)+ab*sc*s
Image.fromarray((np.clip(rgb(N),0,1)*255).astype(np.uint8)).save('r/reaver_front.png')
t=np.zeros((4032,2688)); t[40:920,904:1784]=T; Image.fromarray((t*255).astype(np.uint8)).save('r/reaver_tusk.png')
