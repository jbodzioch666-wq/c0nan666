import numpy as np, sys
from headpaint import Painter
z=dict(np.load('b/head.npz')); v_=-z['V'][:,1]; z['hang']=z['hang']|((v_>520)&(v_<1245)&(np.abs(z['V'][:,0])<230)&(z['V'][:,2]<np.interp(v_,[480,650,960,1150,1250],[300,255,262,215,150])-24)); V,C,F=z['V'],z['C'],z['F']; N=np.zeros_like(V); f=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])
for k in range(3): np.add.at(N,F[:,k],f)
from scipy.sparse import coo_matrix
e=np.r_[F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]; A=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(V),)*2).tocsr(); A=A+A.T; dg=np.asarray(A.sum(1)).ravel()
for _ in range(4): N=(A@N)/dg[:,None]
N/=np.maximum(np.linalg.norm(N,axis=1),1e-9)[:,None]
p=Painter(V,F,C,z['hang']); col,t,W=p.colour(V,N); good=t>.25; print('seen',good.mean())
from scipy.spatial import cKDTree
kind=np.where(z['hang'],2,np.where(p.dark&(V[:,1]>-430),1,0)); kind[p.tusk]=3; drk=(col.mean(1)<.05)&(col[:,0]>col[:,1]*1.12)
gd=good&~((kind==0)&drk&(V[:,2]<900)&(V[:,1]<-440)); g=np.where(gd)[0]; b=np.where(~good)[0]; tr=cKDTree(np.c_[V[g],N[g]*60,kind[g]*300]); d,i=tr.query(np.c_[V[b],N[b]*60,kind[b]*300],k=8,workers=-1); w=1/(d+4)**2; col[b]=(col[g[i]]*w[...,None]).sum(1)/w.sum(1)[:,None]
from headpaint import settle
col=settle(V,col,z['hang'])
# the studio's soft light taken out of the skin (the game lights the head again): the broad light and dark, measured over the skin alone
# (brows, lashes, nostrils and stubble's grain left out), brought half way and more to the skin's own middle; creases, pores and scars stay
l=np.log(np.maximum(col.mean(1),1e-4)); x,y,zz=V.T; v=-y; skin=(kind==0)&~drk&~p.tusk&(v>300)&(v<1500); base=np.median(l[skin&(zz>600)&(v<1300)]); ok=skin&(l>base-1.6)
rng=np.random.default_rng(0); s=np.where(ok)[0]; s=rng.choice(s,min(len(s),60000),False); ts=cKDTree(V[s]); qi=rng.choice(len(V),70000,False)
def lf(r):
    d,j=ts.query(V[qi],k=400,distance_upper_bound=2.2*r,workers=-1); w=np.where(np.isfinite(d),np.exp(-(d/r)**2/1.0),0); j=np.minimum(j,len(s)-1); w=w*np.maximum((N[qi][:,None]*N[s][j]).sum(2),0); return (w*l[s][j]).sum(1)/np.maximum(w.sum(1),1e-9),w.sum(1)
a_,wa=lf(38.); q=a_-base; g=np.where(wa>1,np.where(q<0,-q*np.where(np.abs(V[qi][:,0])<400,.52,.35),-q*.6),0); g=np.clip(g,-.5,.85)
fr=1-.0*g; tq=cKDTree(V[qi]); d,j=tq.query(V,k=6,workers=-1); w=1/(d+3)**2; G=(g[j]*w).sum(1)/w.sum(1)
sk=np.where(z['hang']|(kind==1)&(v<470),0,1); mth=1-.6*((v>1090)&(v<1210)&(np.abs(x)<150)&(zz>1080)); G=np.exp(G*sk*mth); print('gain',np.percentile(G,[2,25,50,75,98]).round(2)); 
np.savez('b/head_p.npz',gain=G,V=V,C=col,F=F,N=N,good=good,hang=z['hang'])
from glb import view; from PIL import Image
o=[]
col=col*G[:,None]
for yaw in (0,-45,-90,180,45,90,-135): 
    a=np.radians(yaw); R=np.array([[np.cos(a),0,-np.sin(a)],[0,1,0],[np.sin(a),0,np.cos(a)]]); o.append(view(V,col,F,yaw,700,False,1.,c=np.array([0,-760.,0])+np.array([0,0,630.]),s=.47))
Image.fromarray(np.concatenate(o[:4],1)).save('pv1.jpg',quality=90); Image.fromarray(np.concatenate(o[4:],1)).save('pv2.jpg',quality=90)
