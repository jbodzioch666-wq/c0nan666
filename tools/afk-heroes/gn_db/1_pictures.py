# Depthcrawl AFK heroes, the Gnome's pictures (2026-12-21; gear_prompts.md "The second Gnome and Dragonborn"). python 1_pictures.py [pyro] [gnwork], in a work
# folder holding r/ (r/gnwork_fm0.png: matte.py of the slimmed gnwork picture); the FLUX pictures are read from ~/Tools/comfy-gen/out (O).
# made slighter: a narrower body, a little smaller head, longer legs -> r/<body>_f.png, _b.png
import numpy as np, os, sys
from PIL import Image
from scipy import ndimage
O=os.path.join(os.path.expanduser('~'),'Tools','comfy-gen','out','')
def slim(src, dst, chin, shl, crotch, ankle, bw=0.92, sh=0.95, sl=1.07, cx=None):   # rows in the 1344-wide picture
    F=np.asarray(Image.open(O+src).convert('RGB').resize((2688,4032),Image.LANCZOS)).astype(np.float32); n,W=F.shape[:2]; cx=W/2 if cx is None else cx*2; chin,shl,crotch,ankle=[2*v for v in (chin,shl,crotch,ankle)]; y=np.arange(n)
    t=np.clip((shl-y)/(shl-chin),0,1); t=t*t*(3-2*t); leg=np.clip((y-crotch)/160,0,1)*np.clip((ankle-y)/160,0,1); sy=1+(sh-1)*t+(sl-1)*leg; sx=bw*(1-t)+sh*t
    Y=np.cumsum(sy); Y-=Y[0]; tot=int(Y[-1]); s=np.interp(np.arange(tot),Y,y); kx=np.interp(s,y,sx); X=np.arange(W); G=np.empty((tot,W,3),np.float32)
    for c in range(3): G[...,c]=ndimage.map_coordinates(F[...,c],np.stack([np.repeat(s[:,None],W,1),cx+(X[None]-cx)/kx[:,None]]),order=1,mode='nearest')
    a=G[:n] if tot>=n else np.pad(G,((0,n-tot),(0,0),(0,0)),mode='edge')
    if tot>n: k=n/tot; im=Image.fromarray(G.clip(0,255).astype(np.uint8)).resize((int(W*k),n),Image.LANCZOS); a=np.asarray(im); L=(W-a.shape[1])//2; a=np.pad(a,((0,0),(L,W-a.shape[1]-L),(0,0)),mode='edge')
    Image.fromarray(a.clip(0,255).astype(np.uint8)).save(dst)
if __name__=='__main__':
    ON=sys.argv[1:] or ['pyro','gnwork']
    if 'pyro' in ON: slim('art2_pyro_21003.png','r/pyro_f.png',480,560,1250,1700); slim('art2_pyrob_21402.png','r/pyro_b.png',480,560,1250,1700)
    if 'gnwork' in ON: slim('art2_gnwork_21302.png','r/gnwork_f.png',480,560,1130,1700); slim('art2_gnworkb_21502.png','r/gnwork_b.png',480,560,1130,1700)
    # one sharp head (art2_gnhead_21601, made from gnwork's own crop) on both
    from scipy.ndimage import gaussian_filter, map_coordinates
    S=np.asarray(Image.open(O+'art2_gnhead_21601.png').convert('RGB')).astype(np.float32); Mk=np.asarray(Image.open('r/gnwork_fm0.png').convert('L').resize((2688,4032))).astype(np.float32)/255
    for n,(ax,bx,ay,by) in [q for q in (('gnwork',(1,0,1,0)),('pyro',(1.01,1338-1350*1.01,0.982,537-531*0.982))) if q[0] in ON]:   # (gnwork's picture -> this one's)
        F=np.asarray(Image.open(f'r/{n}_f.png').convert('RGB')).astype(np.float32); Y,X=np.mgrid[0:4032,0:2688].astype(np.float32); gx,gy=(X-bx)/ax,(Y-by)/ay; u,v=(gx-944)*1.28,(gy-140)*1.28
        w=map_coordinates(gaussian_filter(Mk,3),[gy,gx],order=1)*2-1; e=np.sqrt(((gx-1347)/185)**2+((gy-700)/215)**2); lo=np.clip((1.02-e)/0.08,0,1); hi=np.clip((770-gy)/40,0,1); w=np.clip(w,0,1)*np.maximum(lo,hi); H=np.stack([map_coordinates(S[...,c],[v,u],order=1,mode='nearest') for c in range(3)],-1)
        Image.fromarray((F*(1-w[...,None])+H*w[...,None]).clip(0,255).astype(np.uint8)).save(f'r/{n}_f.png')
    # the FLUX edit's coloured speckle in the wool and hair: the colour smoothed, the light kept
    for n in ('gnwork_f','gnwork_b') if 'gnwork' in ON else ():
        A=np.asarray(Image.open(f'r/{n}.png').convert('RGB')).astype(np.float32); L=A.mean(2,keepdims=True); D=A-L; g=gaussian_filter(D,(9,9,0)); e=np.abs(D-g).max(2,keepdims=True); k=np.clip((e-14)/14,0,1); Image.fromarray((L+D*k+g*(1-k)).clip(0,255).astype(np.uint8)).save(f'r/{n}.png')
    # the waistcoat and trousers one hue each (green and pink clouds in FLUX's wool), their light kept
    from PIL import ImageDraw
    PV={'gnwork_f':[(185,215),(286,182),(284,272),(302,275),(408,424),(488,278),(516,280),(523,184),(612,216),(602,300),(601,420),(607,680),(560,700),(410,720),(395,690),(205,690),(197,480),(208,420),(205,300)],
        'gnwork_b':[(182,245),(275,195),(480,190),(600,235),(590,300),(591,450),(608,560),(615,720),(410,718),(187,725),(190,560),(193,450),(192,300)]}
    PT={'gnwork_f':[(188,790),(215,745),(270,775),(520,775),(590,745),(626,800),(628,1000),(625,1200),(180,1200),(178,1000)],'gnwork_b':[(205,790),(400,775),(605,790),(632,850),(633,1200),(170,1200),(172,900)]}
    for n in ('gnwork_f','gnwork_b') if 'gnwork' in ON else ():
        A=np.asarray(Image.open(f'r/{n}.png').convert('RGB')).astype(np.float32); L=A.mean(2)
        for P,wt in ((PV,(1.01,1,.97)),(PT,(1,1,1))):
            im=Image.new('L',(2688,4032)); ImageDraw.Draw(im).polygon([(x*2+544,y*2+500) for x,y in P[n]],fill=255); m=np.asarray(im)>127; q=np.median(A[m]/np.maximum(L[m],1)[:,None],0)*np.array(wt); k=(gaussian_filter(m.astype(np.float32),3)*np.clip(((135 if P is PV else 165)-gaussian_filter(L,4))/15,0,1))[...,None]; A=A*(1-k)+L[...,None]*q*k
        Image.fromarray(A.clip(0,255).astype(np.uint8)).save(f'r/{n}.png')
