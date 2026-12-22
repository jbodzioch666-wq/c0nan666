# The back picture's shaved nape without the braids over it (for the skin that lies behind them), and the braids' own outline.
import os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
R=os.path.expanduser('~').replace(chr(92),'/')+'/Tools/comfy-gen/afk-orc-head/r/'
im=np.asarray(Image.open(R+'back.png').convert('RGB')).astype(float)/255; L=nd.gaussian_filter(im,(1.5,1.5,0)); yy,xx=np.mgrid[0:im.shape[0],0:im.shape[1]]
rb=L[...,0]/np.maximum(L[...,1],1e-3); l=L.mean(2)
z=(yy>440)&(yy<1245)&(np.abs(xx-672)<np.interp(yy,[440,560,700,1245],[190,205,165,175])); h=z&(l<.36)&(rb>1.19); h=nd.binary_closing(h,iterations=6)&z; h=nd.binary_opening(h,iterations=3); lb,n=nd.label(h); q=nd.sum(h,lb,range(1,n+1)); h=np.isin(lb,1+np.where(q>3000)[0])
dark=z&(nd.gaussian_filter(l,6)<.27)   # (and the shadows they throw)
m=nd.binary_dilation(h|dark,iterations=9); m|=(yy>440)&(yy<600)&(np.abs(xx-672)<150)
o=im.copy(); w=(~m&((yy>478)|~z)&(yy>478)).astype(float)
f=np.zeros_like(im); c=np.zeros(m.shape)
for s in (6,14,30,60,110):
    g=nd.gaussian_filter(w,s); q=nd.gaussian_filter(im*w[...,None],(s,s,0))/np.maximum(g,1e-6)[...,None]; u=np.clip(g*6,0,1)*(1-c); f+=q*u[...,None]; c+=u
w3=(~m).astype(float); g=nd.gaussian_filter(w3,7); lo=nd.gaussian_filter(im*w3[...,None],(7,7,0))/np.maximum(g,.05)[...,None]; hp=(im-lo)*np.clip((nd.distance_transform_edt(~m)-3)/12,0,1)[...,None]
t=np.zeros_like(im); d=np.zeros(m.shape)
for s_ in (170,-170,230,-230,290,-290):   # (the stubble's own grain from beside it)
    a=np.roll(hp,s_,1); k=np.roll(w3,s_,1)*np.roll((np.abs(xx-672)<360)&(yy>480),s_,1)*(1-d); t+=a*k[...,None]; d+=k
o=f+t*.9; a=nd.gaussian_filter(m.astype(float),4)[...,None]; a=np.where(m[...,None],1,a); o=im*(1-a)+o*a
Image.fromarray((np.clip(o,0,1)*255).astype(np.uint8)).save(R+'back_skin.png'); Image.fromarray((h*255).astype(np.uint8)).save(R+'back_braids.png')
a=np.concatenate([np.clip(o,0,1),im*(.3+.7*h[...,None])],1); Image.fromarray((a[300:1400]*255).astype(np.uint8)).resize((1600,655)).save('np.jpg')
# the lamp on the back picture (one side bright, one dark) brought to the profile's own light where the two meet, a colour gain a row
sd=np.asarray(Image.open(R+'side.png').convert('RGB')).astype(float)/255; O=np.clip(o,0,1); row=lambda im,a,b:nd.gaussian_filter1d(nd.gaussian_filter(im,(3,3,0))[:,a:b].mean(1),45,axis=0)
S_=row(sd,318,385); S_[:470]=S_[470]; S_[1180:]=S_[1180]; g=[np.clip((S_+.02)/(row(O,a,b)+.02),.55,1.5) for a,b in ((310,390),(955,1035))]
t=np.clip((xx-340)/(1000-340),0,1)[...,None]; G=np.exp(np.log(g[0])[:,None]*(1-t)+np.log(g[1])[:,None]*t); k=np.clip((yy-440)/60,0,1)[...,None]*(1-.6*np.clip((yy-1150)/150,0,1)[...,None]); O=np.clip(O*G**(.55*k),0,1)
Image.fromarray((O*255).astype(np.uint8)).save(R+'back_skin.png'); Image.fromarray((O[300:1500]*255).astype(np.uint8)).resize((800,714)).save('np.jpg')
