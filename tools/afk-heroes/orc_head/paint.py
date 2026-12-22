import numpy as np, sys
from headpaint import Painter
z=np.load('b/head.npz'); V,C,F=z['V'],z['C'],z['F']; N=np.zeros_like(V); f=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])
for k in range(3): np.add.at(N,F[:,k],f)
from scipy.sparse import coo_matrix
e=np.r_[F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]; A=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(V),)*2).tocsr(); A=A+A.T; dg=np.asarray(A.sum(1)).ravel()
for _ in range(4): N=(A@N)/dg[:,None]
N/=np.maximum(np.linalg.norm(N,axis=1),1e-9)[:,None]
p=Painter(V,F,C,z['hang']); col,t,W=p.colour(V,N); good=t>.25; print('seen',good.mean())
from scipy.spatial import cKDTree
kind=np.where(z['hang'],2,np.where(p.dark,1,0)); kind[p.tusk]=3; drk=(col.mean(1)<.05)&(col[:,0]>col[:,1]*1.12)
gd=good&~((kind==0)&drk&(V[:,2]<900)&(V[:,1]<-440)); g=np.where(gd)[0]; b=np.where(~good)[0]; tr=cKDTree(np.c_[V[g],N[g]*60,kind[g]*300]); d,i=tr.query(np.c_[V[b],N[b]*60,kind[b]*300],k=8,workers=-1); w=1/(d+4)**2; col[b]=(col[g[i]]*w[...,None]).sum(1)/w.sum(1)[:,None]
from headpaint import settle
col=settle(V,col,z['hang'])
np.savez('b/head_p.npz',V=V,C=col,F=F,N=N,good=good,hang=z['hang'])
from glb import view; from PIL import Image
o=[]
for yaw in (0,-45,-90,180,45,90,-135): 
    a=np.radians(yaw); R=np.array([[np.cos(a),0,-np.sin(a)],[0,1,0],[np.sin(a),0,np.cos(a)]]); o.append(view(V,col,F,yaw,700,False,1.,c=np.array([0,-760.,0])+np.array([0,0,630.]),s=.47))
Image.fromarray(np.concatenate(o[:4],1)).save('pv1.jpg',quality=90); Image.fromarray(np.concatenate(o[4:],1)).save('pv2.jpg',quality=90)
