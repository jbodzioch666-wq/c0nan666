"""3. One head of the two: face, ears and front hair of the three-quarter model, bun, braids, back of the skull and nape of the back model.
The back model is drawn onto the other where they meet. Out: b/pair.npz (unify.py makes one solid of them)."""
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
t,b=[np.load(f'b/head_{c}.npz') for c in 'tb']; Vt,Ct,Ft=t['V'],t['C'],t['F']; Vb,Cb,Fb=b['V'].copy(),b['C'],b['F']
O=np.array([0,-680.,600.])
cut=lambda y: np.interp(-y,[0,380,450,1000,1300],[500,500,385,385,330])
def sph(V):
    d=V-O; r=np.linalg.norm(d,axis=1); th=np.arctan2(d[:,0],-d[:,2]); ph=np.arcsin(d[:,1]/r); return th,ph,r
G=(180,360)
def ij(th,ph): return np.clip(((ph/np.pi+.5)*G[0]).astype(int),0,G[0]-1),np.clip(((th/np.pi+1)/2*G[1]).astype(int),0,G[1]-1)
def rmap(V,ok):
    th,ph,r=sph(V[ok]); i,j=ij(th,ph); m=np.zeros(G); np.maximum.at(m,(i,j),r); return m
ear=lambda V:(np.abs(V[:,0])>372)&(V[:,1]<-600)&(V[:,1]>-1060)&(V[:,2]>300)
cloth=lambda V,C:(C.min(1)>.45)&(V[:,1]<-1200)
zone=lambda V,w0,w1:(V[:,2]>w0)&(V[:,2]<w1)
mt=rmap(Vt,~ear(Vt)&~cloth(Vt,Ct)&(Vt[:,2]>330)); mb=rmap(Vb,~ear(Vb)&~cloth(Vb,Cb)&(Vb[:,2]>250)&(Vb[:,2]<900))
ok=(mt>0)&(mb>0); lr=np.where(ok,np.log(np.where(ok,mt,1)/np.where(ok,mb,1)),0); lr=np.clip(lr,-.25,.25); w=ok.astype(float)
S=lambda a:nd.gaussian_filter(a,(2.5,2.5),mode=('nearest','wrap')); f=S(lr*w)/np.maximum(S(w),1e-3); w2=S(w)
S2=lambda a:nd.gaussian_filter(a,(8,8),mode=('nearest','wrap')); f=np.where(w2>.3,f,S2(lr*w)/np.maximum(S2(w),1e-3))
th,ph,r=sph(Vb); fi=nd.map_coordinates(f,[(ph/np.pi+.5)*G[0]-.5,(th/np.pi+1)/2*G[1]-.5],order=1,mode='nearest')
c=cut(Vb[:,1]); k=np.clip((Vb[:,2]-(c-190))/170,0,1); k=k*k*(3-2*k)
from scipy.sparse import coo_matrix
e=np.r_[Fb[:,[0,1]],Fb[:,[1,2]],Fb[:,[2,0]]]; Ad=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(Vb),)*2).tocsr(); Ad=Ad+Ad.T; dg=np.asarray(Ad.sum(1)).ravel(); dk=(Cb.mean(1)<.05)*1.
for _ in range(12): dk=(Ad@dk)/np.maximum(dg,1)
hang=(Vb[:,2]<c-60)&(dk>.5)   # (hair hanging free behind, by the model's own colours, stays where it is)
k=np.where(hang,0,k); print('seam offsets px', np.percentile((np.exp(fi)-1)[k>.5]*r[k>.5],[5,50,95]).round(1))
Vb=O+(Vb-O)*np.exp(fi*k)[:,None]
np.savez('b/pair.npz',Vt=Vt,Ct=Ct,Ft=Ft,Vb=Vb,Cb=Cb,Fb=Fb,hang=hang)
