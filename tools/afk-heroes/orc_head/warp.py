"""1. The TRELLIS head bent onto the user's four views: landmarks on the model's own front and side (gf.jpg, gs.jpg) and in the pictures
(front, side; x3 pixels). Out: b/head_t.npz V (picture pixels: x right of the face's middle, y up = -v, z the profile's rightward), C, F."""
import os
import numpy as np
from glb import load
from scipy.spatial import cKDTree
P=os.path.expanduser('~').replace(chr(92),'/')+'/Tools/comfy-gen/afk-orc-head/'
UM=680.   # the face's middle in the front picture
FR=[((540,820),(512,752)),((957,815),(862,752)),((637,828),(577,772)),((865,828),(785,772)),((445,830),(434,765)),((1052,828),(928,765)),((655,800),(612,705)),((845,800),(748,705)),
 ((395,712),(405,645)),((1110,712),(948,648)),((378,765),(362,715)),((1128,765),(998,715)),((752,1105),(686,1000)),((630,1000),(570,930)),((873,1000),(792,930)),((750,850),(686,745)),
 ((572,1152),(515,1062)),((933,1152),(840,1060)),((540,1245),(505,1130)),((962,1245),(852,1130)),((575,1295),(530,1165)),((925,1290),(828,1165)),((750,1248),(690,1130)),((750,1268),(690,1152)),
 ((750,1335),(690,1212)),((750,1190),(690,1100)),((750,1365),(690,1238)),((750,430),(690,395)),((410,400),(420,392)),((1100,395),(960,388)),((312,820),(290,760)),((1188,820),(1060,760)),
 ((312,450),(292,470)),((1187,450),(1055,470)),((317,1150),(303,1080)),((1180,1150),(1047,1080)),((345,1350),(345,1235)),((1155,1350),(1015,1235)),((500,1500),(470,1350)),((1000,1500),(890,1350)),
 ((100,640),(165,655)),((1400,640),(1185,660)),((290,1075),(285,998)),((1215,1075),(1060,998)),((170,910),(197,830)),((1320,910),(1145,830)),((295,680),(280,690)),((1205,675),(1072,690)),
 ((340,300),(318,330)),((1165,300),(1035,330))]
SD=[((1430,1000),(1240,935)),((1335,1040),(1180,995)),((1350,835),(1178,725)),((1350,780),(1198,690)),((1275,540),(1135,500)),((1250,480),(1105,415)),((1205,320),(1085,310)),((780,175),(680,130)),
 ((1337,1140),(1197,1095)),((1357,1215),(1200,1170)),((1300,1290),(1165,1235)),((1318,1360),(1185,1310)),((1230,1462),(1090,1400)),((1100,1425),(905,1395)),((790,1200),(620,1150)),((600,675),(395,640)),
 ((825,1020),(590,998)),((860,760),(640,730)),((690,930),(480,900)),((1195,835),(1047,765)),((1303,1082),(1130,1053)),((1235,1180),(1095,1145)),((1220,1195),(1060,1142)),((1270,970),(1098,930)),((430,600),(270,560)),((360,1100),(270,1000)),((1020,1480),(850,1480))]
def run():
    V,C,F,_=load(P+'m/head_t_s42_trellis.glb'); S=np.unique(F[:, 0]); T=V[S]
    # where each landmark lies in depth: the nearest surface looking along the view
    def hit(a,b,ax,sg):   # a: horizontal, b: y; the surface point nearest the camera within 2.5 mm-ish
        h=T[:,ax]; m=(np.abs(h-a)<.006)&(np.abs(T[:,1]-b)<.006); q=T[m]; 
        if not len(q): i=np.argmin((h-a)**2+(T[:,1]-b)**2); return T[i]
        d=q[:,2] if ax==0 else -q[:,0]; return q[np.argmax(d)]
    A=[];B=[];U=[]
    for (px,py),(u,v) in FR:
        x,y=(px-750)/2500,.32-py/2500; p=hit(x,y,0,1); A.append([x,y,p[2]]); B.append([u-UM,-v,np.nan])
    for (px,py),(w,v) in SD:
        z,y=(px-800)/2000,(800-py)/2000; p=hit(z,y,2,-1); x=abs(p[0]); mid=w>1100 and not(1040<v<1060) or abs(x)<.02 or (w,v)==(680,130)
        for sx in ((0,) if mid else (-x,x)): A.append([sx,y,z]); B.append([np.nan,-v if (w,v) not in() else np.nan,w])
    A,B=np.array(A),np.array(B); k=np.nanmedian(np.r_[[2050]])
    # an overall scale and place, then the rest by a smooth sheet through the landmarks
    out=np.empty_like(V)
    for c in range(3):
        m=~np.isnan(B[:,c]); a,b=A[m],B[m,c]; M=np.c_[a[:,c],np.ones(m.sum())]; co=np.linalg.lstsq(M,b,rcond=None)[0]; r=b-M@co; print('xyz'[c],'scale %.0f'%co[0],'rest rms %.1f max %.1f px'%(r.std(),np.abs(r).max()),len(a))
        K=lambda p,q:np.linalg.norm(p[:,None]-q[None],axis=2); n=len(a); G=np.block([[K(a,a)-0*np.eye(n)-0.004*np.eye(n)*(-1),np.c_[np.ones(n)]],[np.ones((1,n)),np.zeros((1,1))]]); w=np.linalg.solve(G,np.r_[r,0])
        o=np.empty(len(V))
        for i in range(0,len(V),50000): o[i:i+50000]=K(V[i:i+50000],a)@w[:n]+w[n]
        out[:,c]=V[:,c]*co[0]+co[1]+o
    np.savez('b/head_t.npz',V=out,C=C,F=F)
if __name__=='__main__':
    import os; os.makedirs('b',exist_ok=True); run()
