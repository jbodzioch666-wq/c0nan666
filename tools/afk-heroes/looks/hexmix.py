# the pictures put together before the clean-up edits (run in the work folder): hex1's cowl lowered beside the neck, hex4's clean shoulders on the crisp lower half, hex3's backdrop and moon
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates as mc, gaussian_filter as G
rd=lambda f:np.asarray(Image.open(f).convert('RGB')).astype(float); wr=lambda a,f:Image.fromarray(a.clip(0,255).astype(np.uint8)).save(f)
a=rd('p/c1_95151.png');H,W=a.shape[:2];y,x=np.mgrid[0:H,0:W].astype(float)
pv,f=500.,.45;s=np.where(y<pv,np.maximum(pv-(pv-y)/f,288),y);m=((x>455)&(x<612)|(x>745)&(x<905))&(y>288)&(y<pv);wx=np.minimum(np.clip((x-455)/30,0,1),np.clip((905-x)/30,0,1));s=y+(s-y)*wx
b=np.stack([mc(a[...,c],[np.where(m,s,y),x],order=1,mode='nearest') for c in range(3)],-1);wr(b,'r/hex1sq.png')
u=rd('p/c4_95453.png');l=rd('r/hex4sq.png');k=np.clip((y-560)/40,0,1)[...,None];wr(u*(1-k)+l*k,'r/hex4mix.png')
from scipy import ndimage as nd
q=(y>288)&(y<pv)&(s<=300)&m; L_=b[:,445][:,None];R_=b[:,915][:,None];b=np.where((q&(x<700))[...,None],L_,np.where((q&(x>700))[...,None],R_,b));wr(b,'r/hex1sq.png')
c=rd('p/c3_95351.png')
bx=(slice(200,460),slice(140,390));yy=np.linspace(0,1,260)[:,None,None];e=c[bx];lf=c[200:460,120:138].mean(1)[:,None];rt=c[200:460,392:400].mean(1)[:,None];rt=np.where(np.abs(rt-lf).max(-1,keepdims=True)>25,lf,rt);xx=np.linspace(0,1,250)[None,:,None];new=G(lf*(1-xx)+rt*xx,(6,0,0))+np.random.default_rng(0).normal(0,1.5,e.shape)
fig=nd.binary_dilation(c.min(2)<90,iterations=3);lb,_=nd.label(nd.binary_closing(fig,iterations=4));main=np.bincount(lb[lb>0]).argmax();keep=nd.binary_dilation(lb==main,iterations=3);w=G((~keep[bx]).astype(float),1)[...,None];c[bx]=e*(1-w)+new*w
r=np.hypot(x-579,y-1636);d=c.mean(2);bad=nd.binary_dilation((r<36)&(d<150),iterations=3)&(r<37);good=(r<37)&~bad;ix=nd.distance_transform_edt(~good,return_distances=False,return_indices=True);med=np.median(c[good],0);tex=np.random.default_rng(1).normal(0,1,(H,W));tex=G(tex,.8)*22;c[bad]=(med*.75+c[tuple(ix)][bad]*.25)+tex[bad][:,None]
wr(c,'r/hex3mix.png')
pv,f=445.,.42;s=np.where(y<pv,np.maximum(pv-(pv-y)/f,284),y);m=((x>540)&(x<612)|(x>736)&(x<812))&(y>284)&(y<pv);wx=np.minimum(np.clip((x-540)/15,0,1),np.clip((812-x)/15,0,1));s=y+(s-y)*wx
b=np.stack([mc(c[...,i],[np.where(m,s,y),x],order=1,mode='nearest') for i in range(3)],-1);q=(s<=300)&m;L_=b[:,530][:,None];R_=b[:,822][:,None];b=np.where((q&(x<700))[...,None],L_,np.where((q&(x>700))[...,None],R_,b));wr(b,'r/hex3mix.png')
from PIL import ImageDraw   # (the bare V closed with the under-robe's own linen)
v=Image.new('L',(W,H));ImageDraw.Draw(v).polygon([(269+.603*p,.603*q_) for p,q_ in ((566,668),(676,700),(780,668),(735,770),(690,845),(668,868),(640,820))],fill=255);v=G(np.asarray(v)/255.,.8)[...,None]
tl=b[440:510,585:622];tl=np.concatenate([tl,tl[::-1]]);tl=np.concatenate([tl,tl[:,::-1]],1);t=np.tile(tl,(H//140+1,W//74+1,1))[:H,:W];wr(b*(1-v)+t*v,'r/hex3mix.png')
