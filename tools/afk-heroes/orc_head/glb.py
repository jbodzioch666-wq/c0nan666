import json,struct,numpy as np,sys
def load(p):   # points, linear colours, faces
    b=open(p,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); d=b[20+n+8:]
    pr=j['meshes'][0]['primitives'][0]
    def acc(i):
        a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; t={5126:np.float32,5123:np.uint16,5125:np.uint32,5121:np.uint8}[a['componentType']]; c={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        x=np.frombuffer(d,t,a['count']*c,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,c); return x/np.iinfo(t).max if a.get('normalized') else x
    A=pr['attributes']; V=acc(A['POSITION']); C=acc(A['COLOR_0'])[:,:3] if 'COLOR_0' in A else np.full(V.shape,.4); F=acc(pr['indices']).reshape(-1,3).astype(int); return V.astype(float),C.astype(float),F,j
def view(V,C,F,yaw,W=480,shade=True,gain=1.0,c=None,s=None):   # orthographic from +Z turned by yaw about Y; splatted face samples
    a=np.radians(yaw); R=np.array([[np.cos(a),0,-np.sin(a)],[0,1,0],[np.sin(a),0,np.cos(a)]]); P=V@R.T
    c=(P.min(0)+P.max(0))/2 if c is None else c@R.T; s=.94*W/max((P.max(0)-P.min(0))[:2]) if s is None else s
    N=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); N/=np.maximum(np.linalg.norm(N,axis=1),1e-12)[:,None]
    im=np.full((W,W,3),.12); zb=np.full(W*W,-1e9); rng=np.random.default_rng(0); T=max(3,int(3*W*W/len(F)*3)); T=min(T,60)
    for k in range(T):
        w=rng.random((len(F),3)); w/=w.sum(1,keepdims=True); q=(P[F]*w[...,None]).sum(1); col=(C[F]*w[...,None]).sum(1)
        l=np.clip(np.abs(N@np.array([.4,.5,.77])),0,1)*.8+.2 if shade else 1; col=col*(l[:,None] if shade else 1)
        u=((q[:,0]-c[0])*s+W/2).astype(int); v=(W/2-(q[:,1]-c[1])*s).astype(int); ok=(u>=0)&(u<W)&(v>=0)&(v<W); i=v[ok]*W+u[ok]; z=q[ok,2]; o=np.argsort(z); i=i[o]; z=z[o]; cc=col[ok][o]
        t=np.full(W*W,-1e9); t[i]=z; tc=np.zeros((W*W,3)); tc[i]=cc; n=t>zb; zb[n]=t[n]; im.reshape(-1,3)[n]=tc[n]
    x=np.clip(im*gain,0,1); return (np.where(x<.0031308,x*12.92,1.055*x**(1/2.4)-.055)*255).astype(np.uint8)
if __name__=='__main__':
    from PIL import Image
    rows=[]
    for p in sys.argv[3:]:
        V,C,F,j=load(p); print(p[-30:],V.shape,F.shape,V.min(0).round(3),V.max(0).round(3)); 
        rows.append(np.concatenate([view(V,C,F,float(y),420,True,3) for y in sys.argv[2].split(',')],1)); g=np.full(C.shape,.35); rows.append(np.concatenate([view(V,g,F,float(y),420,True,1.5) for y in sys.argv[2].split(',')],1))
    Image.fromarray(np.concatenate(rows,0)).save(sys.argv[1],quality=88)
