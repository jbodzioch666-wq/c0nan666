"""4. The head as a glb in metres for bust.py, its middle at the origin; prints where it goes."""
import numpy as np, json, struct, sys, os
from scipy import ndimage as nd
S=.000222; PL={'reaver':(-.236,1.578),'orcwork':(-.183,1.588)}; Z0=np.load('b/head_p.npz'); H=Z0['hang']; F=Z0['F']; C=Z0['C']; out={}
def neck(V,foot):   # (the plain column under the jaw drawn in toward its foot: it stays inside collar, vest and fur)
    V=V.copy(); k=np.clip((-V[:,1]-1190)/280,0,1); k=k*k*(3-2*k)*~((V[:,2]>760)&(V[:,1]>-1440)); k=np.where(np.abs(V[:,0])>400,0,k); V[:,0]*=1-.05*k; V[:,2]=640+(V[:,2]-640)*(1-.2*k)
    f=np.clip((-V[:,1]-1425)/190,0,1); f=f*f*(3-2*f); V[:,2]=np.where(V[:,2]>640,640+(V[:,2]-640)*(1-(1-foot)*f),V[:,2]); V[:,0]*=1-.12*f; return V
def drape(V,n):   # (the braids hang down from the bun until they meet the body's collar or fur, and lie on it from there)
    f=f'b/{n}_bust.npz'
    if not os.path.exists(f): return V
    ny,ez=PL[n]; B=np.load(f); P=B['body'][~B['kill']].astype(float); P=P[(P[:,2]>1.2)&(P[:,1]>-.03)]; V=V.copy(); yb=lambda w:ny+(1240-w)*S; zb=lambda y:ez+(y+752)*S
    for a,b,v0,cl in ((-260,-60,650,.005),(-60,60,650,.004),(60,260,650,.005)):
        m=H&(V[:,0]>=a)&(V[:,0]<b)&(-V[:,1]>v0); q=V[m]; v=-q[:,1]; g=np.arange(v0,1260,10.); cw=np.array([np.median(q[np.abs(v-t)<14,2]) if (np.abs(v-t)<14).sum()>5 else np.nan for t in g]); ok=~np.isnan(cw); cw=nd.gaussian_filter1d(np.interp(g,g[ok],cw[ok]),4)
        x0=np.median(q[:,0])*S; ys=np.arange(-.03,.26,.005); near=P[np.abs(P[:,0]-x0)<.016]; h=np.array([near[np.abs(near[:,1]-y)<.006,2].max() if (np.abs(near[:,1]-y)<.006).any() else -1 for y in ys]); h=np.maximum(h,np.where(h<1.35,1.2,h)); h=nd.gaussian_filter1d(nd.maximum_filter1d(h,3),1.0)
        p=np.array([yb(cw[0]),zb(-v0)]); T=[]; ds=.001; L=int((g[-1]-g[0])*S/ds)+2; i=0
        for i in range(L):   # (what the strand itself does in the picture, then the surface's say)
            T.append(p.copy()); wv=np.interp(v0+i*ds/S,g,cw); w2=np.interp(v0+(i+1)*ds/S,g,cw); st=np.array([(w2-wv)*-S,-ds]); st*=ds/np.linalg.norm(st); q2=p+st; hh=np.interp(q2[0],ys,h)+cl
            if q2[1]<hh:
                sl=(np.interp(q2[0]+.004,ys,h)-np.interp(q2[0]-.004,ys,h))/.008; t=np.array([1,sl])/np.hypot(1,sl); q2=p+t*ds; q2[1]=max(q2[1],min(np.interp(q2[0],ys,h)+cl,p[1]+ds))
            p=q2
        T=nd.gaussian_filter1d(np.array(T),6,axis=0,mode='nearest'); t=np.gradient(T,axis=0); t/=np.linalg.norm(t,axis=1)[:,None]; s_=(v-v0)*S/ds; at=lambda A:np.interp(s_,np.arange(len(A)),A)
        off=-(q[:,2]-np.interp(v,g,cw))*S; ty,tz=at(t[:,0]),at(t[:,1]); Y=at(T[:,0])+off*-tz; Zz=at(T[:,1])+off*ty; k=np.clip((v-v0)/60,0,1); V[m,2]=q[:,2]*(1-k)+(1240-(Y-ny)/S)*k; V[m,1]=q[:,1]*(1-k)+((Zz-ez)/S-752)*k
        print(n,'strand end y %.3f z %.3f'%tuple(T[-1]))
    return V
for n,(ny,ez) in PL.items():
    V=Z0['V'].copy(); a=neck(V,{'reaver':.3,'orcwork':.05}[n]); V=np.where(H[:,None],V,a); V=drape(V,n); np.savez(f'b/head_{n}.npz',V=V,C=C,F=F,hang=H); G=(V-np.array([0,-752,1240]))*S; c=(G.min(0)+G.max(0))/2; P=(G-c).astype(np.float32)
    C4=(np.clip(np.c_[C,np.ones(len(C))],0,1)).astype(np.float32); I=F.astype(np.uint32); b=P.tobytes()+C4.tobytes()+I.tobytes(); o1,o2=P.nbytes,P.nbytes+C4.nbytes
    J={'asset':{'version':'2.0'},'buffers':[{'byteLength':len(b)}],'bufferViews':[{'buffer':0,'byteOffset':0,'byteLength':o1},{'buffer':0,'byteOffset':o1,'byteLength':C4.nbytes},{'buffer':0,'byteOffset':o2,'byteLength':I.nbytes}],
     'accessors':[{'bufferView':0,'componentType':5126,'count':len(P),'type':'VEC3','min':P.min(0).tolist(),'max':P.max(0).tolist()},{'bufferView':1,'componentType':5126,'count':len(P),'type':'VEC4'},{'bufferView':2,'componentType':5125,'count':I.size,'type':'SCALAR'}],
     'meshes':[{'primitives':[{'attributes':{'POSITION':0,'COLOR_0':1},'indices':2}]}],'nodes':[{'mesh':0}],'scenes':[{'nodes':[0]}],'scene':0}
    j=json.dumps(J).encode(); j+=b' '*(-len(j)%4); open(os.path.expanduser('~').replace(chr(92),'/')+'/Tools/comfy-gen/afk-orc-head/m/orc_head_'+n+'.glb','wb').write(struct.pack('<4sII',b'glTF',2,28+len(j)+len(b))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(b),b'BIN\0')+b)
    L=np.load('b/head_lo.npz'); from scipy.spatial import cKDTree; d,i=cKDTree(Z0['V']).query(L['V'],k=4); w=1/(d+.3)**2; w/=w.sum(1)[:,None]; q=L['V']+((V-Z0['V'])[i]*w[...,None]).sum(1); np.savez(f'b/{n}_bustlo.npz',V=np.stack([q[:,0]*S,ny+(1240-q[:,2])*S,ez+(q[:,1]+752)*S],1).astype(np.float32),F=L['F'],hi=L['V'])   # (Blender's frame, metres)
    out[n]={'s':1,'d':[c[0],ny-c[2],ez+c[1]]}
json.dump(out,open('b/place.json','w')); print(out)
