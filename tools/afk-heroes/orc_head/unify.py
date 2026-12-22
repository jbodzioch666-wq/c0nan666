"""3b. The two bent heads made one closed skin: each a signed distance on a grid (3 px = 0.67 mm), blended into each other along the cut,
hollow insides filled, the surface drawn anew (surface nets). Out: b/head.npz (picture pixels)."""
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
Z=np.load('b/pair.npz'); h=3.0; lo=np.array([-620,-1690,40.]); sh=np.array([1240/h,1680/h,1230/h]).astype(int)
cut=lambda y: np.interp(-y,[0,380,450,1000,1300],[500,500,385,385,330])
def nrm(V,F):
    N=np.zeros_like(V); f=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])
    for k in range(3): np.add.at(N,F[:,k],f)
    return N/np.maximum(np.linalg.norm(N,axis=1),1e-9)[:,None]
TAU=4.0
def field(V,F,keep):   # (the way to the nearest skin, whatever side: TRELLIS's skin is a sheet of paper, both sides on one another)
    k=keep(V); T=V[F[k[F].all(1)]]; ar=np.linalg.norm(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),axis=1)/2; el=np.linalg.norm(T-np.roll(T,1,1),axis=2).max(1); nn_=np.clip(np.ceil(el/2.2).astype(int),1,40); L=[V[k]]
    for a in np.unique(nn_):
        q=T[nn_==a]; L+=[(q*np.array([(i+.33)/a,(j+.33)/a,1-(i+j+.66)/a])[None,:,None]).sum(1) for i in range(a) for j in range(a-i)]
    P=np.concatenate(L); print('samples',len(P)); g=np.zeros(sh,bool); i=np.floor((P-lo)/h).astype(int); ok=((i>=0)&(i<sh)).all(1); g[tuple(i[ok].T)]=True; g=nd.binary_dilation(g,iterations=3)
    c=np.argwhere(g); X=lo+(c+.5)*h; t=cKDTree(P); s=t.query(X,k=1,workers=-1)[0]; out=np.full(sh,12.,np.float32); out[g]=np.minimum(s,12); return out
cv=lambda V:cut(V[:,1]); earV=lambda V:(np.abs(V[:,0])>372)&(V[:,1]<-590)&(V[:,1]>-1060)
cloth=lambda V,C:(C.min(1)>.45)&(V[:,1]<-1200)
T=field(Z['Vt'],Z['Ft'],lambda V:(V[:,2]>cv(V)-34)|(earV(V)&(V[:,2]>370))); B=field(Z['Vb'],Z['Fb'],lambda V:(V[:,2]<cv(V)+34)&~(earV(V)&(V[:,2]>375)))
U=np.minimum(T,B); del T,B; y=lo[1]+(np.arange(sh[1])+.5)*h
W=U<TAU; W=nd.binary_closing(np.pad(W,4),iterations=3)[4:-4,4:-4,4:-4]|W; W[:,:int((-1665-lo[1])/h)]=True

# (the neck: torn where the two pictures' clothes were cut away. A plain column goes down into the collar, and the shoulders' slope is cut to it)
z=lo[2]+(np.arange(sh[2])+.5)*h; x=lo[0]+(np.arange(sh[0])+.5)*h; re_=np.hypot((x/345)[:,None],((z-555)/318)[None])[:,None,:]; col=((re_-1)*300).astype(np.float32); yy=y[None,:,None]
col=np.maximum(col,(yy+1100)*.8).astype(np.float32); W|=col<0
# (and from the middle of the skull outward, slice by slice: what that reaches is head even where the neck stands open)
i0,k0=int((0-lo[0])/h),int((650-lo[2])/h); bad=0
for j in np.where((y<-150)&(y>-1395))[0]:
    ok=0
    for r in (3,7,12,18):
        q=np.pad(W[:,j],24); a=nd.distance_transform_edt(~q)<=r; l2,_=nd.label(~a); c=l2[i0+24,k0+24]
        if c and c!=l2[0,0]: g=nd.distance_transform_edt(l2!=c)<=r+1; W[:,j]|=g[24:-24,24:-24]; ok=1; break
        if not c: break
    bad+=1-ok
print('open slices',bad)
fr=~W; fr[[0,-1]]=True; fr[:,:,[0,-1]]=True; fr[:,-1]=True; lb,n=nd.label(fr); out=lb==lb[-1,-1,-1]; print('head share',1-out.mean())
np.save('b/dbg.npy',np.stack([(out[:,int((-v-lo[1])/h)]*2+W[:,int((-v-lo[1])/h)]) for v in (200,400,600,800,1000,1200,1400)]).astype(np.uint8)); near=nd.binary_dilation(out,iterations=2); S=np.where(out|(near&(U<TAU+2)),U-TAU,np.minimum(U-TAU,-TAU*.8)); 
hp=Z['Vb'][Z['hang']&(Z['Vb'][:,1]<-1000)]; hgm=np.zeros(sh,bool); i=np.floor((hp-lo)/h).astype(int); i=i[((i>=0)&(i<sh)).all(1)]; hgm[tuple(i.T)]=True; hgm=nd.binary_dilation(hgm,iterations=3)
clip=np.where((z[None,None]<640)&~hgm,((re_-1)*300-45*np.clip((yy+1270)/140,0,1)-2).astype(np.float32),-99); clip=np.where(yy>-1130,-99,clip); clip=np.where(yy<-1440,np.maximum(clip,((re_-1.02)*300-(yy+1540).clip(0,100)*.6).astype(np.float32)),clip); S=np.maximum(np.minimum(S,col),clip); S=np.clip(S,-9,9).astype(np.float32); S=nd.gaussian_filter(S,1.0); S[[0,-1]]=9; S[:,:,[0,-1]]=9; S[:,-1]=9; S[:,:2]=9
lb,n=nd.label(S<0); q=np.bincount(lb.ravel()); q[0]=0; S=np.where((S<0)&(lb!=q.argmax()),1.,S); print('solid pieces',n)
# surface nets
I=S<0; cs=[(a,b,c) for a in (0,1) for b in (0,1) for c in (0,1)]; n0=np.array(sh)-1; A=np.zeros(n0,np.int8)
for a,b,c in cs: A+=I[a:a+n0[0],b:b+n0[1],c:c+n0[2]]
act=(A>0)&(A<8); ci=np.argwhere(act); idx=np.full(n0,-1); idx[act]=np.arange(len(ci)); acc=np.zeros((len(ci),3)); cnt=np.zeros(len(ci))
for p in cs:
    for ax in range(3):
        if p[ax]: continue
        q=list(p); q[ax]=1; s0=S[tuple((ci+p).T)]; s1=S[tuple((ci+q).T)]; m=(s0<0)!=(s1<0); t=np.where(m,s0/np.where(m,s0-s1,1),0); w=np.array(p,float)+0; X=np.repeat(w[None],len(ci),0); X[:,ax]+=t; acc[m]+=X[m]; cnt[m]+=1
V=lo+(ci+acc/cnt[:,None]+.5)*h; F=[]
for ax in range(3):
    u,v=(ax+1)%3,(ax+2)%3; sl=[slice(None)]*3; s0=S.take(range(0,sh[ax]-1),ax); s1=S.take(range(1,sh[ax]),ax); m=np.argwhere((s0<0)!=(s1<0)); m=m[(m[:,u]>0)&(m[:,v]>0)&(m[:,u]<n0[u])&(m[:,v]<n0[v])]
    def at(du,dv): c=m.copy(); c[:,u]-=du; c[:,v]-=dv; return idx[tuple(c.T)]
    Q=np.stack([at(0,0),at(1,0),at(1,1),at(0,1)],1); fl=s0[tuple(m.T)]<0; Q=np.where(fl[:,None],Q,Q[:,::-1]); F+= [Q[:,[0,1,2]],Q[:,[0,2,3]]]
F=np.concatenate(F); F=F[(F>=0).all(1)]
src=np.r_[Z['Vt'],Z['Vb']]; C=np.r_[Z['Ct'],Z['Cb']]; hg=np.r_[np.zeros(len(Z['Vt']),bool),Z['hang']&(Z['Vb'][:,1]<-470)]; kp=np.r_[Z['Vt'][:,2]>cut(Z['Vt'][:,1])-20,Z['Vb'][:,2]<cut(Z['Vb'][:,1])+20]; tr=cKDTree(src[kp]); d,i=tr.query(V,workers=-1); C=C[kp][i]; H=hg[kp][i]
cl=((C.min(1)>.45)&(V[:,1]<-1200)&(np.abs(V[:,0])>400))|(V[:,1]<-1640)
kk=~cl; F=F[kk[F].all(1)]
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
V=V-np.array(0.0)
n,l=connected_components(coo_matrix((np.ones(2*len(F)),(np.r_[F[:,0],F[:,1]],np.r_[F[:,1],F[:,2]])),shape=(len(V),)*2),False); q=np.bincount(l); F=F[(q[l]>3000)[F].all(1)]
u=np.unique(F); re=np.full(len(V),-1); re[u]=np.arange(len(u)); N=nrm(V,F); m=np.sign(((V-[0,-680,600])*N).sum(1)[u].mean()); print('outward',m); F=re[F]; F=F if m>0 else F[:,::-1]
Nf=nrm(V[u],F); V=V.copy(); V[u]=V[u]-Nf*(TAU-1.0)
np.savez('b/head.npz',V=V[u],C=C[u],F=F,hang=H[u]); print('points',len(u),'faces',len(F),'pieces',np.sort(q)[::-1][:5])
