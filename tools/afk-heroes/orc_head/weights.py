"""6. python weights.py body : the braids' own skin weights: the head at the bun, giving way to the chest where they lie on collar or fur."""
import sys, json, numpy as np
from scipy.spatial import cKDTree
n=sys.argv[1]; S=.000222; ny,ez={'reaver':(-.236,1.578),'orcwork':(-.183,1.588)}[n]; f=f'b/{n}_rig.json'; R=json.load(open(f'b/{n}_rig0.json')); P=np.array(R['pos']); D=np.load(f'b/head_{n}.npz'); H=np.load('b/head_p.npz')
q=np.stack([P[:,0]/S,(P[:,1]-ez)/S-752,1240+(P[:,2]+ny)/S],1); d,i=cKDTree(D['V']).query(q); BL=np.load(f'b/{n}_bustlo.npz')['V']; own=cKDTree(np.stack([BL[:,0],BL[:,2],-BL[:,1]],1)).query(P)[0]<2e-4; d=np.where(own,d,1e9); print('own points',int(own.sum()),'of',len(P)); h=D['hang'][i]&(d<12); s=-H['V'][i,1]; hd,ch=R['hosts'].index('head'),R['hosts'].index('torsoIn')
si,sw=np.array(R['si']),np.array(R['sw']); on=0
a,b={'reaver':(640,800),'orcwork':(760,1080)}[n]; k=np.clip((s-a)/(b-a),0,1); k=k*k*(3-2*k)*{'reaver':1,'orcwork':.5}[n]
m=h&(s>470); si[m]=[hd,ch,0,0]; sw[m]=np.stack([1-k[m],k[m],0*k[m],0*k[m]],1)
# (the head itself: the head bone's down to the jaw's lower edge, the neck's under it, the chest's at its foot inside the clothes)
nk=R['hosts'].index('neck'); up=(d<12)&~m; o=H['V'][i]; s2=-o[:,1]-np.maximum(o[:,2]-600,0)*.85; a1=np.clip((s2-1010)/220,0,1); a1=a1*a1*(3-2*a1); a2=np.clip((s2-1230)/220,0,1); a2=a2*a2*(3-2*a2)
si[up]=[hd,nk,ch,0]; sw[up]=np.stack([1-a1,a1*(1-a2),a1*a2,0*a1],1)[up]; 
# (the mantle's inner edge and lining, or the shirt's collar, ride the chest: a raised arm tore them from the neck's side)
bt=own; r=np.hypot(P[:,0],P[:,2]-{'reaver':.055,'orcwork':.01}[n]); k=np.clip((.205-r)/.075,0,1)*np.clip((P[:,1]-1.36)/.05,0,1); k=k*k*(3-2*k)*~bt
for a in np.where(k>.01)[0]:
    e={}; [e.__setitem__(int(b),e.get(int(b),0)+float(c)*(1-k[a])) for b,c in zip(si[a],sw[a])]; e[ch]=e.get(ch,0)+k[a]; t=sorted(e.items(),key=lambda q:-q[1])[:4]; t+=[(0,0)]*(4-len(t)); q=sum(c for _,c in t); si[a]=[b for b,_ in t]; sw[a]=[c/q for _,c in t]
# (the face's normals softened: the pictures bring its creases' shade already, the game's hard light doubled it)
N=np.array(R['nrm']); fz=(d<12)&~D['hang'][i]&(o[:,2]>650)&(-o[:,1]>390)&(-o[:,1]<1440); T=cKDTree(P[fz]); nb=T.query_ball_point(P[fz],.011); Nf=N[fz]; M=np.array([np.where((Nf[j]@Nf[c])[:,None]>.2,Nf[j],0).sum(0) for c,j in enumerate(nb)]); M/=np.maximum(np.linalg.norm(M,axis=1),1e-9)[:,None]; q2=.3*Nf+.7*M; N[fz]=q2/np.linalg.norm(q2,axis=1)[:,None]; R['nrm']=N.round(4).tolist()
R['si'],R['sw']=si.tolist(),sw.round(4).tolist(); json.dump(R,open(f,'w')); print(n,'braid points',int(m.sum()),'head points',int(up.sum()))
