"""The four pictures laid on the head: colour(P, N) for points P with normals N in the head's own frame (merge.py: picture pixels, +X the
picture's right from the front, +Y up, +Z the way he looks). Each point takes the picture that sees it most squarely."""
import os, numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree
HERE=os.path.dirname(os.path.abspath(__file__)); REF=os.path.expanduser('~').replace(chr(92),'/')+'/Tools/comfy-gen/afk-orc-head/r/'
UM,UB=680.,672.
lin=lambda c:np.where(c<=.04045,c/12.92,((np.clip(c,0,None)+.055)/1.055)**2.4); srgb=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.clip(c,1e-9,None)**(1/2.4)-.055)
sm=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
IM={}
def pic(n):
    if n not in IM:
        im=np.asarray(Image.open(REF+n+'.png').convert('RGB')).astype(np.float32)/255; m=np.asarray(Image.open(REF+n+'_m.png').convert('L').resize((im.shape[1],im.shape[0]),Image.LANCZOS)).astype(np.float32)/255
        a=m>.93; a=nd.binary_erosion(a,iterations=2); ix=nd.distance_transform_edt(~a,return_distances=False,return_indices=True); im=im[ix[0],ix[1]]; IM[n]=(im,nd.distance_transform_edt(m>.5))   # (no backdrop anywhere: the figure's edge colours drawn outward)
    return IM[n]
VIEWS=[('front',lambda P:(P[:,0]+UM,-P[:,1]),lambda P:P[:,2],lambda N:N[:,2]),
       ('side',lambda P:(P[:,2],-P[:,1]),lambda P:-P[:,0],lambda N:-N[:,0]),
       ('sideL',lambda P:(P[:,2],-P[:,1]),lambda P:P[:,0],lambda N:N[:,0]),
       ('back',lambda P:(UB-P[:,0],-P[:,1]),lambda P:-P[:,2],lambda N:-N[:,2])]
def tusk(V,grow=1.0):   # (the two tusks by their place: cones from the lip's corners up to their tips)
    o=np.zeros(len(V),bool)
    for ln in (((-165,-1057,1131,7),(-166,-1080,1136,14),(-164,-1100,1137,18),(-158,-1125,1124,29),(-146,-1150,1115,31)),((160,-1055,1131,7),(162,-1080,1136,14),(160,-1100,1137,18),(154,-1125,1124,29),(142,-1150,1115,31))):
        for a,b in zip(ln[:-1],ln[1:]):
            p,q=np.array(a[:3],float),np.array(b[:3],float); t=np.clip(((V-p)@(q-p))/((q-p)@(q-p)),0,1); o|=np.linalg.norm(V-(p+t[:,None]*(q-p)),axis=1)<(a[3]+(b[3]-a[3])*t)*grow
    return o
class Painter:
    def __init__(s,V,F,C,hang):
        s.tusk=tusk(V); s.dark=C.mean(1)<.05; s.hang=hang; s.ht=cKDTree(V); s.V=V; s.C=C; T=V[F]; c=[V]+[ (T*np.array(w)[None,:,None]).sum(1) for w in ((.34,.33,.33),(.6,.2,.2),(.2,.6,.2),(.2,.2,.6))]; S=np.concatenate(c); s.z={}
        for n,uv,dep,_ in VIEWS:
            u,v=uv(S); d=dep(S); i=np.clip((v/2).astype(int),0,799); j=np.clip((u/2).astype(int)+50,0,771); z=np.full((800,772),-1e9); np.maximum.at(z,(i,j),d); z=nd.grey_closing(z,3); s.z[n]=nd.maximum_filter(z,3)*.5+z*.5
        s.tree=cKDTree(V[::2]); s.cl=C[::2]
    def look(s,n,P,N):
        name,uv,dep,fc=[x for x in VIEWS if x[0]==n][0]; im,ed=pic('side' if n=='sideL' else n); u,v=uv(P)
        lim=1280. if n=='back' else 1425. if n=='front' else np.interp(u,[100,560],[1225,1470]); v=np.where(v>lim,lim-(v-lim)*.8,v)   # (below it is leather: the neck's own skin goes on)
        c=np.stack([nd.map_coordinates(im[...,k],[v-.5,u-.5],order=1,mode='nearest') for k in range(3)],1); e=nd.map_coordinates(ed,[v-.5,u-.5],order=1,mode='constant')
        z=nd.map_coordinates(s.z[n],[v/2-.5,u/2+50-.5],order=0,mode='nearest'); vis=1-sm(z-dep(P),14,30); return lin(c),vis,fc(N),e
    def colour(s,P,N):
        W=[];K=[]; iq=s.ht.query(P)[1]; hg=s.hang[iq]; tk=s.tusk[iq]; hair=s.dark[iq]&(P[:,1]>-440)
        x,y,z=P.T
        for n,*_ in VIEWS:
            c,vis,f,e=s.look(n,P,N); w=vis*sm(f,.12,.85)*sm(e,2,9)
            if n=='front':   # the face is the front picture's as far round as it is true
                face=sm(z,700,800)*sm(-y,380,430)*(1-sm(np.abs(x),215,300)); mid=face*(1-sm(np.abs(x),120,175)); w=w*(1+5*face)+face*np.maximum(vis,.6*mid)*(.4+1.2*mid)*sm(f,-.1,.25)
                iv=(c[:,2]>.16)&(c[:,2]>.52*c[:,0])&(np.abs(x)>112)&(np.abs(x)<192)&(-y>1040)&(-y<1172); w=np.where((iv&~tk)|(tk&~((c[:,2]>.10)&(c[:,2]>.42*c[:,0]))),0,w)
                w=w*(1-.9*sm(np.abs(x),285,335)*sm(z,300,420)*(-y<1050)*(np.abs(x)<372))   # (the lamp's white stripe down the temples)
                w=w*np.where((np.abs(x)>380),1.6,1)   # the ears from the front
            if n[:4]=='side':
                w=w*(1-.75*sm(340-z,0,150)); w=w*(1-.92*sm(z,1020,1070)*(1-sm(np.abs(x),110,165))*sm(-y,680,720)*(1-sm(-y,960,1010)))
                iv=(c[:,2]>.25)&(z>1030)&(z<1170)&(-y>1030)&(-y<1175); w=np.where(tk|((z>1066)&(z<1148)&(-y>1036)&(-y<1162)),0,np.where(iv,0,w))   # (the lamp's blue edge on the nape)
                ear=(np.abs(x)>380)&(y<-600)&(y>-1050); w=w*np.where(ear,.5*sm(f,.3,.8),1)
                if n=='sideL':   # (the notch in his right ear is not in the left one)
                    pass
            if n=='back':
                w=w*np.where(z>470,.25,1); im=pic('back')[0]; L=im.mean(2)
                if 'hm' not in IM: IM['sk']=np.asarray(Image.open(REF+'back_skin.png').convert('RGB')).astype(np.float32)/255; IM['hm']=nd.binary_erosion(np.asarray(Image.open(REF+'back_braids.png'))>127,iterations=2)*1.
                y_=np.where(-y>1280,1280-(-y-1280)*.8,-y); at=[y_-.5,UB-x-.5]; c2=lin(np.stack([nd.map_coordinates(IM['sk'][...,k],at,order=1,mode='nearest') for k in range(3)],1)); inh=nd.map_coordinates(IM['hm'],at,order=1); c=np.where((hg|(y>-470))[:,None],c,c2); w=np.where(hg,w*inh,w)
            if hg.any(): w=np.where(hg&~((c.mean(1)<.09)&(c[:,0]>c[:,1]*1.12)),0,w)
            if n[:4]=='side': w=np.where(~hg&(-y>430)&(z<330)&(c.mean(1)<.05)&(c[:,0]>c[:,1]*1.15),0,w)
            w=np.where(hair&~hg,np.maximum(w,vis*.22*sm(f,-.15,.25)*sm(e,1,5)),w); W.append(np.where((z<470)&(-y>470)&~hg,w**1.3,w**2)); K.append(c)
        W=np.stack(W,1); K=np.stack(K,1); s.hg=hg; t=W.sum(1); col=(K*W[...,None]).sum(1)/np.maximum(t,1e-9)[:,None]; return col,np.sqrt(t),W

def settle(P,col,hang):   # the throat's studio shadow lifted to the neck's own light, the braids' tufts as dark as the braids
    v=-P[:,1]; l=np.maximum(col.mean(1),1e-4); nk=sm(v,1240,1430)*np.where(P[:,2]>880,sm(v,1400,1450),1)*~hang; col=col*((np.maximum(l,.14)/l)**(.8*nk))[:,None]
    hr=1+.3*np.where((v<440)|hang,1,0)*(1-sm(l,.05,.12)); col=col*hr[:,None]; l=l*hr
    b=np.array([1.32,.97,.71]); f=np.where(hang&(l>.036),(.036/np.maximum(l,1e-4))**.8,1); return np.where(hang[:,None],(l*f)[:,None]*b*.8+col*f[:,None]*.2,col)
