# Depthcrawl AFK heroes, the Half-Orc's and Halfling's pictures (2026-12-21; gear_prompts.md "The second Half-Orc and Halfling"). Run in a work folder holding r/;
# the FLUX pictures are read from ~/Tools/comfy-gen/out (O).
# the eight pictures the models are painted from -> r/<body>_f.png, r/<body>_b.png (then matte.py on each -> ..._fm.png, _bm.png)
import os
import numpy as np
from PIL import Image
from scipy import ndimage
from lab import *; from comp_p import paste
O=os.path.join(os.path.expanduser('~'),'Tools','comfy-gen','out','')
sv=lambda F,n: Image.fromarray((np.clip(F,0,1)*255).astype(np.uint8)).save('r/'+n)
up=lambda f: np.asarray(Image.open(O+f+'.png').convert('RGB').resize((2688,4032),Image.LANCZOS)).astype(np.float32)/255
TGT=np.array([-10,13.0])   # the orc's skin (Lab a, b at L 60)
def skin(F, m, tgt=TGT):   # these pixels (0..1) given the orc's hue, their own lightness kept
    L=lab(F); m=m[...,None]; ab=tgt*np.clip(L[...,:1]/60,0.3,1.15); N=L.copy(); N[...,1:]=L[...,1:]*(1-m)+ab*m; return rgb(N).astype(np.float32)
yy,xx=np.mgrid[0:4032,0:2688]
def soft(b,s=2): return np.clip(ndimage.gaussian_filter(b.astype(np.float32),s),0,1)
if __name__=='__main__':
    # reaver front (comp_r.py did the head): the hue
    F=np.asarray(Image.open('r/reaver_front.png')).astype(np.float32)/255; L=lab(F)
    m=(L[...,1]<-1.2)&(L[...,0]>12); m=ndimage.binary_opening(m,iterations=2); f=(yy>860)&((xx<700)|(xx>1980))&(yy>1500)&(yy<2000)&(L[...,0]<34)  # (the wraps at the bracers stay)
    sv(skin(F,soft(m&~f)),'reaver_f.png')
    B=up('art1_reaverb_11300'); L=lab(B); arm=(yy>950)&(yy<2450)&((xx<960)|(xx>1700)); s=(L[...,0]>30)&(L[...,2]>4)&((L[...,1]<13))
    hand=arm&(yy>1950)&(L[...,0]>38)&(L[...,2]>3); up_=arm&(yy<1560)&(L[...,1]<10)&(L[...,2]>5)&(L[...,0]>30); hd=(yy<640)&(L[...,1]<3)&(L[...,2]>3)&(L[...,0]>25)
    m=ndimage.binary_closing(ndimage.binary_opening(hand|up_|hd,iterations=2),iterations=4); sv(skin(B,soft(m,3)),'reaver_b.png')
    # orcwork front: the reaver's own face on it (the same man, the tusks with it), then the hue
    def face(F, S, box, e0, e1, top, chin, rx, T=None, M=None):   # F the picture (2x), S the sharper head (same box), eyes of F and of S in the box, mask
        x0,y0,s=box; k=(e0[1][0]-e0[0][0])/(e1[1][0]-e1[0][0]); m0=np.mean(e0,0); m1=np.mean(e1,0); Y,X=np.mgrid[0:s,0:s].astype(np.float32)
        sx=(X-m0[0])/k+m1[0]; sy=(Y-m0[1])/k+m1[1]; w=np.clip((1-np.sqrt(((X-m0[0])/rx)**2+((Y-(top+chin)/2)/((chin-top)/2))**2))/0.12,0,1)
        w=w*np.clip(ndimage.gaussian_filter(M[y0:y0+s,x0:x0+s],4)*2-0.6,0,1) if M is not None else w; c=F[y0:y0+s,x0:x0+s]; H=np.stack([ndimage.map_coordinates(S[...,c_],[sy,sx],order=1,mode='nearest') for c_ in range(3)],-1); c[:]=c*(1-w[...,None])+H*w[...,None]
        if T is not None: return ndimage.map_coordinates(T,[sy,sx],order=1)
    g=lambda f,s: np.asarray(Image.open(f).convert('RGB').resize((s,s),Image.LANCZOS)).astype(np.float32)/255
    mt=lambda f: np.asarray(Image.open(f).convert('L').resize((2688,4032),Image.LANCZOS)).astype(np.float32)/255
    q=1.1; F=up('art1_owork_12101'); T=face(F,g('r/orc_head.png',880),(904,40,880),[(334*q,380*q),(472*q,378*q)],[(344*q,395*q),(484*q,394*q)],90*q,692*q,215*q,g('r/orc_tuskmask.png',880)[...,0],mt('r/owork0m.png'))
    t=np.zeros((4032,2688)); t[40:920,904:1784]=T; sv(t,'orcwork_tusk.png')
    L=lab(F); green=(L[...,1]<-1.2)&(L[...,0]>12); arm=(yy>1400)&(yy<2500)&((xx<800)|(xx>1890)); hands=arm&(yy>1560)&(L[...,0]>26)&(L[...,2]>1.2)&(L[...,2]<24)
    fr=arm&(yy<=1700)&(L[...,0]>58)&(L[...,1]>-0.5)   # (the linen cuffs stay)
    m=ndimage.binary_opening((green|hands)&~fr,iterations=2); m|=ndimage.binary_closing(m,iterations=5)&arm; sv(skin(F,soft(m,2)),'orcwork_f.png')
    B=up('art1_oworkb_12700'); L=lab(B); arm=(yy>1500)&(yy<2500)&((xx<800)|(xx>1890)); cuff=(yy<1720)&(L[...,1]>-0.8)&(L[...,0]>45)
    m=((arm&(L[...,2]>1.5)&(L[...,0]>26))|((yy<760)&(L[...,1]<-1)&(L[...,0]>18)))&~cuff; m=ndimage.binary_closing(ndimage.binary_opening(m,iterations=2),iterations=5); sv(skin(B,soft(m,3)),'orcwork_b.png')
    # hlwork front: the purse picture's face
    F=up('art1_hwork_12500'); S=np.asarray(Image.open('r/purse_front0.png')).astype(np.float32)[120:920,944:1744]/255
    face(F,S,(944,120,800),[(325,343),(471,341)],[(331,374),(484,372)],60,640,200,None,mt('r/hwork0m.png')); sv(F,'hlwork_f.png'); sv(up('art1_hworkb_12801'),'hlwork_b.png')
    Image.open('r/purse_front0.png').save('r/purse_f.png'); sv(up('art1_purseb_12602'),'purse_b.png')
