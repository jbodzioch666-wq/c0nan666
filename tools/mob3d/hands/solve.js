// the grip: fingers bent on their centre lines round a handle, the thumb over them from the other side
const H=require('./hand.js'),{prep,sm}=require('./prep.js');const {sub,add,dot,cross,len,unit,lerp}=H.U;
const rot=(v,k,a)=>{const c=Math.cos(a),s=Math.sin(a),d=dot(k,v)*(1-c),x=cross(k,v);return[v[0]*c+x[0]*s+k[0]*d,v[1]*c+x[1]*s+k[1]*d,v[2]*c+x[2]*s+k[2]*d];};
// convex hull of a handle in slabs across its axis. tri: points (flat) in the hand's frame (u, n, z)
function handle(tri,o,h,rMax){const e1=unit(cross(h,Math.abs(h[2])>.95?[1,0,0]:[0,0,1])),e2=cross(h,e1),bw=.004,bins=new Map(),q=p=>{const d=sub(p,o);return[dot(d,e1),dot(d,e2),dot(d,h)];};const put=(b,p)=>{(bins.get(b)||bins.set(b,[]).get(b)).push([p[0],p[1]]);};const LIM=.28;
 for(let i=0;i<tri.length;i+=9){const P=[0,3,6].map(k=>q([tri[i+k],tri[i+k+1],tri[i+k+2]]));for(let e=0;e<3;e++){let a=P[e],b=P[(e+1)%3];if(a[2]>b[2])[a,b]=[b,a];if(b[2]<-LIM||a[2]>LIM)continue;const i0=Math.floor(Math.max(-LIM,a[2])/bw),i1=Math.floor(Math.min(LIM,b[2])/bw);for(let k=i0;k<=i1;k++){const t0=b[2]-a[2]<1e-9?0:Math.max(0,(k*bw-a[2])/(b[2]-a[2])),t1=b[2]-a[2]<1e-9?1:Math.min(1,((k+1)*bw-a[2])/(b[2]-a[2]));for(const t of[t0,t1])put(k,[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}}}
 for(const[k,P]of bins){P.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),half=A=>{const S=[];for(const p of A){while(S.length>1&&cr(S[S.length-2],S[S.length-1],p)<=1e-12)S.pop();S.push(p);}S.pop();return S;};bins.set(k,half(P).concat(half(P.slice().reverse())));}
 const sd2=(B,x,y)=>{let mx=-1e9,m2=1e9;for(let i=0;i<B.length;i++){const a=B[i],b=B[(i+1)%B.length],ex=b[0]-a[0],ey=b[1]-a[1],l=Math.hypot(ex,ey)||1e-9,d=((x-a[0])*ey-(y-a[1])*ex)/l;mx=Math.max(mx,d);const t=Math.max(0,Math.min(1,((x-a[0])*ex+(y-a[1])*ey)/(l*l)));m2=Math.min(m2,Math.hypot(x-a[0]-ex*t,y-a[1]-ey*t));}return mx<0?-Math.min(-mx,m2):m2;};
 const sd=(p,off)=>{const d=q(off?sub(p,off):p),k=Math.floor(d[2]/bw),B=bins.get(k);if(!B||B.length<3){return .05;}return sd2(B,d[0],d[1]);};
 const rad=t=>{const B=bins.get(Math.floor(t/bw));if(!B||!B.length)return 0;return Math.max(...B.map(p=>Math.hypot(p[0],p[1])));};
 return{o,h,sd,rad,bins,bw,q};}
const round=(o,h,r,l)=>{const T=[];const e1=unit(cross(h,Math.abs(h[2])>.95?[1,0,0]:[0,0,1])),e2=cross(h,e1),N=14;for(let i=0;i<N;i++){const a=i/N*6.2832,b=(i+1)/N*6.2832,p=(t,z)=>add(add(add(o,e1,Math.cos(t)*r),e2,Math.sin(t)*r),h,z);T.push(...p(a,-l),...p(b,-l),...p(a,l),...p(b,-l),...p(b,l),...p(a,l));}return handle(T,o,h);};
// closest place on a centre line
function onLine(C,S,p){let bd=1e9,bi=0,bt=0;for(let i=1;i<C.length;i++){const a=C[i-1],d=sub(C[i],a),l2=dot(d,d)||1e-12;let t=dot(sub(p,a),d)/l2;t=Math.max(i===1?-9:0,Math.min(i===C.length-1?9:1,t));const e=len(sub(p,add(a,d,t)));if(e<bd){bd=e;bi=i;bt=t;}}return{s:S[bi-1]+(S[bi]-S[bi-1])*bt,d:bd,i:bi,t:bt};}
function resample(f,n){const C=[],S=[];for(let i=0;i<=n;i++){const s=f.len*i/n;let q=1;while(q<f.S.length-1&&f.S[q]<s)q++;C.push(lerp(f.C[q-1],f.C[q],(s-f.S[q-1])/((f.S[q]-f.S[q-1])||1)));S.push(s);}return{C,S};}
// frames along a line: tangent, across (toward the thumb) and out of the palm
function frames(C,b){const T=C.map((c,i)=>unit(sub(C[Math.min(C.length-1,i+1)],C[Math.max(0,i-1)])));return T.map((t,i)=>{const bb=unit(add(b,t,-dot(b,t)));return[t,bb,cross(t,bb)];});}
const N=26;
// finger f bent by angles a (radians) at its three joints about axis b; its natural bend is taken out toward str
function bend(f,ang,b,w0,o={}){const R=f.rs||(f.rs=resample(f,N)),C=R.C,S=R.S,FR=f.fr||(f.fr=frames(C,[1,0,0])),L=f.len-f.s1,j=o.j||[0,.46,.74],k0=Math.max(1,S.findIndex(s=>s>=f.s1)-1);
 // new line: up to the knuckle as it was; from there its direction in the plane across b
 const nC=C.slice(0,k0+1).map(c=>c.slice()),nF=FR.slice(0,k0+1),t0=FR[k0][0],b0=FR[k0][1];const w=w0/L;
 for(let i=k0+1;i<=N;i++){const x=(S[i]-f.s1)/L;let th=0;for(let q=0;q<3;q++)th+=ang[q]*sm((x-j[q])/(w)+.5);const mix=sm(x/.35);const bb0=unit(lerp(b0,b,mix)),tt=unit(add(t0,bb0,-dot(t0,bb0)));/* turned about -b: from along the fingers out of the palm */
   const tn=rot(tt,bb0,o.sg*th),bb=unit(add(bb0,tn,-dot(bb0,tn)));nC.push(add(nC[i-1],unit(add(nF[i-1][0],tn)),S[i]-S[i-1]));nF.push([tn,bb,cross(tn,bb)]);}
 return{C:nC,F:nF,k0};}
function carry(f,B,p,on){const R=f.rs,q=on||onLine(R.C,R.S,p);if(q.s<=R.S[B.k0])return p;const i=q.i,t=Math.max(0,Math.min(1,q.t)),o=lerp(R.C[i-1],R.C[i],q.t),d=sub(p,o),A=f.fr[i-1],A2=f.fr[i],M=[0,1,2].map(k=>unit(lerp(A[k],A2[k],t))),x=M.map(m=>dot(d,m)),NN=[0,1,2].map(k=>unit(lerp(B.F[i-1][k],B.F[i][k],t))),c=lerp(B.C[i-1],B.C[i],q.t);return add(add(add(c,NN[0],x[0]),NN[1],x[1]),NN[2],x[2]);}
module.exports={H,prep,sm,rot,handle,round,onLine,bend,carry,frames,resample,N,U:H.U};
