"""5. python headtex.py body tone : after photobake.py, the head's own texels painted straight from the four pictures (sharper than by the
model's points), its normal map calmed where the pictures bring their own shading (the face)."""
import sys, json, numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from headpaint import Painter, srgb, sm, settle
n,tone=sys.argv[1],float(sys.argv[2]); S=.000222; ny,ez={'reaver':(-.236,1.578),'orcwork':(-.183,1.588)}[n]; RES=2048
R=json.load(open(f'b/{n}_rig.json')); P=np.array(R['pos']); N=np.array(R['nrm']); UV=np.array(R['uv']); I=np.array(R['idx']).reshape(-1,3)
z=np.load(f'b/{n}_C.npz'); vv=np.load(f'b/{n}_V.npy'); vv=np.stack([vv[:,0],vv[:,2],-vv[:,1]],1); part=z['part']>.5
H=np.load('b/head_p.npz'); D=np.load(f'b/head_{n}.npz'); V0,V1=H['V'],D['V']; pt=Painter(V0,H['F'],H['C'],H['hang'])
pos=np.full((RES,RES,3),np.nan,np.float32); tri=np.full((RES,RES),-1,np.int32); uv=UV*[RES,-RES]+[0,RES]
BL=np.load(f'b/{n}_bustlo.npz')['V']; bv=cKDTree(np.stack([BL[:,0],BL[:,2],-BL[:,1]],1)).query(P)[0]<2e-4; 
qv=np.stack([P[:,0]/S,(P[:,1]-ez)/S-752,1240+(P[:,2]+ny)/S],1); hgv=H['hang'][cKDTree(V1).query(qv)[1]]; ts=np.where(bv[I].sum(1)>=2)[0]; ts=ts[np.argsort(hgv[I[ts]].sum(1),kind='stable')]   # (the braids last: where two pieces share texels it is they who are seen)
for t in ts:
    p=uv[I[t]]; x0,y0=np.maximum(np.floor(p.min(0)-1).astype(int),0); x1,y1=np.minimum(np.ceil(p.max(0)+1).astype(int),RES-1)
    if x1<x0 or y1<y0: continue
    xs,ys=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5); (ax,ay),(bx,by),(cx,cy)=p; d=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
    if abs(d)<1e-9: continue
    l0=((by-cy)*(xs-cx)+(cx-bx)*(ys-cy))/d; l1=((cy-ay)*(xs-cx)+(ax-cx)*(ys-cy))/d; l2=1-l0-l1; e=-.75/max(abs(d),1)**.5; m=(l0>=e)&(l1>=e)&(l2>=e)
    if not m.any(): continue
    L=np.clip(np.stack([l0[m],l1[m],l2[m]],1),0,1); L/=L.sum(1,keepdims=True); yi,xi=(ys[m]-.5).astype(int),(xs[m]-.5).astype(int); pos[yi,xi]=L@P[I[t]]
have=~np.isnan(pos[...,0]); Q=pos[have]; q=np.stack([Q[:,0]/S,(Q[:,1]-ez)/S-752,1240+(Q[:,2]+ny)/S],1); print('texels',len(q))
d,i=cKDTree(V1).query(q,k=6); w=1/(d+.5)**2; w/=w.sum(1)[:,None]; q0=q+((V0-V1)[i]*w[...,None]).sum(1); nn=(H['N'][i]*w[...,None]).sum(1); nn/=np.maximum(np.linalg.norm(nn,axis=1),1e-6)[:,None]
near=(H['C'][i]*w[...,None]).sum(1); col=[];tt=[]
for a in range(0,len(q0),200000): c,t,_=pt.colour(q0[a:a+200000],nn[a:a+200000]); col.append(c);tt.append(t)
col,tt=np.concatenate(col),np.concatenate(tt); f=sm(tt,.12,.4)[:,None]; col=col*f+near*(1-f); col=settle(q0,col,H['hang'][i[:,0]])
g=(H['gain'][i]*w).sum(1); col=col*g[:,None]*tone
import os; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','orc_hl')); from lab import lab, rgb
im=np.asarray(Image.open(f'b/{n}_col.png').convert('RGB')).astype(np.float32)/255; im=im.copy()
# the body's own green skin given the new head's: olive, its light and dark kept, its middle brought to the neck's
L=lab(im.astype(float)); gf=nd.gaussian_filter(L,(3,3,0)); ch=np.hypot(gf[...,1],gf[...,2]); w=sm(-gf[...,1],1.5,4.5)*sm(ch,5,8)*sm(L[...,0],8,20); w=nd.gaussian_filter(w,2)*(w>0); nkL=lab(srgb(np.clip(col[(-q0[:,1]>1050)&(-q0[:,1]<1350)&(q0[:,2]<650)&~H['hang'][i[:,0]]],0,1))); m0=np.median(L[...,0][w>.7]); m1=np.median(nkL[:,0]); print('skin L',m0.round(1),'neck L,a,b',np.median(nkL,0).round(1),'share',(w>.5).mean().round(3))
g=np.clip(L[...,0]/m0,.3,1.6); nL=np.stack([L[...,0]*(1+(min(m1*1.12,m0)/m0-1)),np.median(nkL[:,1])*g**.5+(L[...,1]-np.median(L[...,1][w>.7]))*.4,np.median(nkL[:,2])*g**.5+(L[...,2]-np.median(L[...,2][w>.7]))*.4],-1); im=(im*(1-w[...,None])+np.clip(rgb(nL),0,1)*w[...,None]).astype(np.float32)
im[have]=np.clip(srgb(col),0,1)
occ=np.zeros((RES,RES),bool)
o=nd.binary_dilation(have,iterations=6)&~have   # (the margins round the pieces)
al=np.zeros((RES,RES),bool)
for t in np.where(bv[I].sum(1)<2)[0]:
    p=uv[I[t]]; x0,y0=np.maximum(np.floor(p.min(0)).astype(int),0); x1,y1=np.minimum(np.ceil(p.max(0)).astype(int),RES-1); al[y0:y1+1,x0:x1+1]|=(x1-x0)*(y1-y0)<400
o&=~al; ix=nd.distance_transform_edt(~have,return_distances=False,return_indices=True); im[o]=im[ix[0][o],ix[1][o]]; Image.fromarray((im*255+.5).astype(np.uint8)).save(f'b/{n}_col.png')
nm=np.asarray(Image.open(f'b/{n}_nrm.png').convert('RGB')).astype(np.float32)/127.5-1; k=np.zeros((RES,RES),np.float32); x,y,zz=q0.T
face=sm(zz,480,640)*sm(-y,400,440); hair=(near.mean(1)<.05)&(near[:,0]>near[:,1]*1.15); k[have]=np.where(hair,.25,.4+.4*face); k=nd.gaussian_filter(k,1.5); bad=have&(nm[...,2]<.3); k=np.where(bad,np.maximum(k,.8),k)
# (a braid lying on collar or fur was baked into the cloth under it as a dent: flat there)
hv=V1[H['hang']][::7]; hv=np.stack([hv[:,0]*S,ez+(hv[:,1]+752)*S,(hv[:,2]-1240)*S-ny],1); dd=cKDTree(hv).query(P)[0]; from PIL import ImageDraw
fl=Image.new('L',(RES,RES),0); dr=ImageDraw.Draw(fl)
for t_ in I[(bv[I].sum(1)==0)&(dd[I].min(1)<.014)]: dr.polygon([tuple(q_) for q_ in uv[t_]],fill=255,outline=255)
fl=nd.gaussian_filter(nd.binary_dilation(np.asarray(fl)>0,iterations=2)*1.,1.5)*~have; k=np.maximum(k,fl); print('flattened',int((fl>.5).sum()))
nm=nm*(1-k[...,None])+np.array([0,0,1])*k[...,None]; nm/=np.linalg.norm(nm,axis=2,keepdims=True); Image.fromarray(((nm+1)*127.5).astype(np.uint8)).save(f'b/{n}_nrm.png'); print('done')
