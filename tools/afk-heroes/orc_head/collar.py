# the shirt's collar stays whole where a braid's tuft lies on it
import numpy as np
f='b/orcwork_bust.npz'; Z=dict(np.load(f)); C=np.load('b/orcwork_C.npz')['C']; V=Z['body']; n=C/np.maximum(C.sum(1,keepdims=True),1e-3)
k=Z['kill']&(V[:,1]>.05)&(V[:,2]<1.56)&(V[:,2]>1.4)&(np.abs(n-1/3).max(1)<.06); print('collar kept',int(k.sum())); Z['kill']&=~k; np.savez(f,**Z)
