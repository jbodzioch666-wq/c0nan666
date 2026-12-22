# the Bloodreaver's old bare neck between the new one and the mantle goes (told by place and brightness: the fur has the same hue)
import numpy as np
f='b/reaver_bust.npz'; Z=dict(np.load(f)); C=np.load('b/reaver_C.npz')['C']; V=Z['body']; n=C/np.maximum(C.sum(1,keepdims=True),1e-3)
k=(np.abs(n-[.39,.345,.265]).max(1)<.055)&(C.max(1)>.1)&(np.hypot(V[:,0],V[:,1]+.075)<.115)&(V[:,2]>1.37)&(V[:,2]<1.62); print('old neck',int((k&~Z['kill']).sum())); 
from scipy.spatial import cKDTree   # (and the mantle's lining and its fur, cut into by the lines meant for the old head, stay where they do not stand in the new one)
X=Z['V'].astype(float); F=Z['F']; N=np.zeros_like(X); f_=np.cross(X[F[:,1]]-X[F[:,0]],X[F[:,2]]-X[F[:,0]]); [np.add.at(N,F[:,c],f_) for c in range(3)]; N/=np.maximum(np.linalg.norm(N,axis=1),1e-12)[:,None]
d,i=cKDTree(X).query(V); out=(((V-X[i])*N[i]).sum(1)>.001)|(d>.05); lin=(np.abs(C-[.045,.05,.05]).max(1)<.004); fur=(C.max(1)<.09)&(np.hypot(V[:,0],V[:,1]+.075)>.098)&(V[:,2]<1.6)&((np.abs(V[:,0])>.1)|(V[:,1]>-.12)); back=Z['kill']&out&(V[:,2]<1.62)&(lin|fur); print('mantle kept',int(back.sum())); Z['kill']=(Z['kill']&~back)|k; np.savez(f,**Z)
