const Q=require('./solve.js'),{prep,sm,rot,handle,round,onLine,bend,carry,frames,resample,N,U}=Q;const {sub,add,dot,cross,len,unit,lerp}=U;
const B1=[1,0,0];
function palmOf(P){if(P.palm)return P.palm;const pw=P.pw,V=[];P.X.forEach((x,v)=>{if(P.R.comp[v]===P.R.main&&!P.TH.has(v)&&x[2]<P.zm+.2*pw&&x[2]>P.zm-1.2*pw)V.push(x);});return P.palm={V,h:(u,z,r)=>{let m=-1e9;for(const x of V)if(Math.abs(x[0]-u)<r&&Math.abs(x[2]-z)<r)m=Math.max(m,x[1]);return m;}};}
const lineU=(f,z)=>{for(let q=1;q<f.C.length;q++)if(f.C[q][2]>=z)return f.C[q][0];return f.C[f.C.length-1][0];};
function fused(P,i){const f=P.F[i],d=P.D,G=P.G,own=(d[P.ids[i+1]]-P.web[i+1])/(P.FL||1);return 1-sm((own-.15)/.6);}
function fingers(P,hd,off,o={}){const A=o.near;const pw=P.pw,out=[];let cost=0;const palm=palmOf(P);
 for(const f of P.F){const t=f.t,L=f.len-f.s1,ax=o.axis||B1,w0=Math.max((P.OV.mitt?2.2:1.6)*t,(P.OV.mitt?.34:.22)*L);const R=f.rs||(f.rs=resample(f,N));let best=null;
  const ev=a=>{const B=bend(f,a,ax,w0,{sg:-1});let c=0,near=0;const n=N-B.k0;for(let i=B.k0+1;i<=N;i++){const x=(R.S[i]-f.s1)/L,ti=t*(i===N?.35:x>.85?.8:1),p=B.C[i];if(i===N)continue;let g=1e9;if(hd){g=hd.sd(p,off)-ti;if(g<0)c+=60*(g/t)*(g/t)/n*Math.min(1,x*4);}
     let gp=1e9;if(x>.45){const h=palm.h(p[0],p[2],.13*pw);if(h>-1e8){gp=p[1]-ti-h;if(gp<0)c+=40*(gp/t)*(gp/t)/n;}}
     const gg=Math.max(0,Math.min(g,gp+.15*t));c+=(x>.3?1.2:.35)*Math.min(4,gg/t)/n*(x>.75?1.5:1);}
    if(A){const i=out.length,q=Math.max(A.w[i],0);for(const j of[i-1,i+1])if(A.a[j]){const l=P.OV.mitt?5:.12+.9*Math.max(A.w[i],A.w[j]);for(let k=0;k<3;k++)c+=l*(a[k]-A.a[j][k])**2;}}c+=.10*(a[0]-a[1])**2+.10*(a[2]-.65*a[1])**2+.02*(a[0]+a[1]+a[2]);return[c,B];};
  const gr=[[-.5,-.1,.3,.6,.9,1.2,1.5],[.3,.7,1.1,1.5,1.85],[.2,.6,1.0,1.3]];for(const a of gr[0])for(const b of gr[1])for(const c of gr[2]){const e=ev([a,b,c]);if(!best||e[0]<best.c)best={c:e[0],a:[a,b,c],B:e[1]};}
  let st=.16;for(let z=0;z<4;z++,st/=2)for(let k=0;k<3;k++)for(const s of[-1,1]){const a=best.a.slice();a[k]=Math.max(k?0:-.7,Math.min([1.7,1.95,1.4][k],a[k]+s*st));const e=ev(a);if(e[0]<best.c)best={c:e[0],a,B:e[1]};}
  best.f=f;out.push(best);cost+=best.c;}
 const w=P.F.map((f,i)=>fused(P,i));if(!o.pass||o.pass<3)return fingers(P,hd,off,{...o,pass:(o.pass||0)+1,near:{a:out.map(x=>x.a),w}});return{F:out,cost:cost/out.length};}
function thumbBend(T,k){const R=T.rs||(T.rs=resample(T,N)),C=R.C,S=R.S,FR=T.fr||(T.fr=frames(C,[0,1,0])),L=T.len,k0=1;const a=[k[0],k[1],0],an=Math.hypot(k[0],k[1]);const t0=unit(sub(C[N],C[k0])),e1=unit(cross(t0,[0,0,1])),e2=cross(t0,e1),ra=an>1e-6?unit(add([e1[0]*k[0],e1[1]*k[0],e1[2]*k[0]],e2,k[1])):e1;const fa0=unit(add([e1[0]*Math.cos(k[2]),e1[1]*Math.cos(k[2]),e1[2]*Math.cos(k[2])],e2,Math.sin(k[2]))),fa=rot(fa0,ra,an);
 const nC=C.slice(0,k0+1).map(c=>c.slice()),nF=FR.slice(0,k0+1);for(let i=k0+1;i<=N;i++){const x=S[i]/L,r=an*sm((x-.02)/.42),f=k[3]*sm((x-.58)/.24+.5)+k[4]*sm((x-.8)/.2+.5);nF.push(FR[i].map(v=>rot(rot(v,ra,r),fa,f)));nC.push(add(nC[i-1],unit(add(nF[i][0],nF[i-1][0])),S[i]-S[i-1]));}return{C:nC,F:nF,k0};}
function thumb(P,hd,off,G){const T=P.Th,t=T.t,pw=P.pw,palm=palmOf(P),caps=[];for(const g of G.F){for(let i=g.B.k0;i<=N;i++)caps.push([g.B.C[i],g.f.t*(i===N?.6:.95)]);}
 const idx=G.F[0],R=T.rs||(T.rs=resample(T,N));const c=add(hd.o,off),pu=idx.B.C[idx.B.k0][0];const at=(()=>{const k=(pu+.05*pw-c[0])/(hd.h[0]||1);return add(c,hd.h,Math.max(-pw,Math.min(pw,k)));})();const r=Math.min(.12*pw,hd.rad(dot(sub(at,c),hd.h))||.01);const tgt=[pu-.2*pw,at[1]+r+t*1.1,at[2]+.12*pw],dr=unit([-.85,-.15,.45]),tn=Math.max(t,.09*pw);
 const ev=k=>{const B=thumbBend(T,k);let e=0;for(let i=Math.ceil(N*.4);i<=N;i++){const x=i/N,p=B.C[i],ti=t*(i===N?.4:x>.88?.75:1);const g=hd.sd(p,off)-ti;if(g<0)e+=3*(g/tn)**2;let gm=g;for(const[q,qr]of caps){const d=len(sub(p,q))-qr-ti;gm=Math.min(gm,d);if(d<-.15*t)e+=.6*((d+.15*t)/tn)**2;}if(x>.5&&i%3===0){const h=palm.h(p[0],p[2],.1*pw);if(h>-1e8&&p[1]-ti<h)e+=1.5*((p[1]-ti-h)/tn)**2;}if(x>.6)e+=.12*Math.max(0,Math.min(3,gm/t));}
  e+=.9*(1-dot(unit(sub(B.C[N],B.C[Math.round(N*.7)])),dr));e+=1.6*len(sub(B.C[N-1],tgt))/pw+.35*(k[0]*k[0]+k[1]*k[1])+.25*(k[3]*k[3]+k[4]*k[4]);if(Math.hypot(k[0],k[1])>1.35)e+=20*(Math.hypot(k[0],k[1])-1.35);for(const q of[3,4]){if(k[q]<-.1)e+=20*(-.1-k[q]);if(k[q]>1.25)e+=20*(k[q]-1.25);}return[e,B];};
 let best=null,sd=7;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;const starts=[];for(let i=0;i<24;i++)starts.push([rnd()*1.6-.8,rnd()*1.6-.8,rnd()*6.28,rnd()*.7,rnd()*.7]);
 for(const s0 of starts){let k=s0,e=ev(k)[0],st=.35;for(let it=0;it<170;it++){const q=k.map((x,i)=>x+(rnd()-.5)*2*st*(i===2?2:1)),z=ev(q)[0];if(z<e){e=z;k=q;}else st=Math.max(.02,st*.985);}if(!best||e<best.c)best={c:e,k};}
 best.B=ev(best.k)[1];best.tgt=tgt;return best;}
// every point of the hand carried
function apply(P,G,Tb,H1,off){const {X,D,R,pw,web,TH}=P,G0=P.G,out=X.map(x=>x.slice());const own=P.own||(P.own=P.ids.map((v,i)=>P.comp(v,Math.max(web[i],0)+.01*G0)));const sp=P.pw/Math.max(3,P.F.length);
 X.forEach((p,v)=>{if(R.comp[v]!==R.main)return;let a=[0,0,0],w=0;const inT=TH.has(v);if(!inT){let one=-1;for(let i=0;i<P.F.length;i++)if(own[i+1].has(v)&&D[v]>web[i+1]+.06*G0)one=i;
   P.F.forEach((f,i)=>{if(one>=0&&one!==i&&!P.OV.mitt)return;const q=onLine(f.rs.C,f.rs.S,p);const c=lerp(f.rs.C[q.i-1],f.rs.C[q.i],Math.max(0,Math.min(1,q.t))),du=(p[0]-c[0])/((P.OV.mitt?.8:.42)*sp),wt=one===i&&!P.OV.mitt?1:Math.exp(-du*du)+1e-7;const r=carry(f,G.F[i].B,p,q);a=add(a,r,wt);w+=wt;});a=a.map(x=>x/w);}else a=p.slice();
  if(Tb){const T=P.Th;const q=onLine(T.rs.C,T.rs.S,p);let m=inT?1:sm((D[v]-(web[0]-.32*G0))/(.32*G0))*sm((2.6*T.t-q.d)/(1.3*T.t))*(own.slice(1).some(s=>s.has(v)&&s.size<X.length*.4&&D[v]>web[0]+.1*G0)?0:1);if(m>0){const r=carry({rs:T.rs,fr:T.fr},Tb.B,p,q);a=lerp(a,r,m);}}
  out[v]=a;});
 // folds eased: a point is drawn toward its neighbours where an edge has been stretched or crushed a lot
 const adj=R.adj,smo=(n,th,k0)=>{for(let it=0;it<n;it++){const nx=out.slice();for(let v=0;v<X.length;v++){if(R.comp[v]!==R.main||adj[v].size<3)continue;let s=0;const m=[0,0,0];let k=0;for(const u of adj[v]){s=Math.max(s,len(sub(out[u],out[v]))/(len(sub(X[u],X[v]))+.02*pw));m[0]+=out[u][0];m[1]+=out[u][1];m[2]+=out[u][2];k++;}if(s>th)nx[v]=lerp(out[v],m.map(x=>x/k),k0*Math.min(1,(s-th)*1.5));}for(let v=0;v<X.length;v++)out[v]=nx[v];}};
 const mg=.0006;const push=()=>{if(!H1)return;for(let v=0;v<X.length;v++){if(R.comp[v]!==R.main)continue;for(let z=0;z<3;z++){const g=H1.sd(out[v],off);if(g>=mg||g<-.014)break;const e=.0008,p=out[v];let d=[0,1,2].map(k=>{const q=p.slice();q[k]+=e;const r=p.slice();r[k]-=e;return H1.sd(q,off)-H1.sd(r,off);});d=add(d,H1.h,-dot(d,H1.h));if(len(d)<1e-9)break;out[v]=add(p,unit(d),mg+.0004-g);}}
  for(let z=0;z<2;z++)for(const t of R.tris){if(R.comp[t[0]]!==R.main)continue;for(let e=0;e<4;e++){const I=e<3?[t[e],t[(e+1)%3]]:t;let m=[0,0,0];for(const i of I)m=add(m,out[i],1/I.length);const g=H1.sd(m,off);if(g>=0||g<-.05)continue;const q=.0008;let d=[0,1,2].map(k=>{const a=m.slice(),b=m.slice();a[k]+=q;b[k]-=q;return H1.sd(a,off)-H1.sd(b,off);});d=add(d,H1.h,-dot(d,H1.h));if(len(d)<1e-9)continue;d=unit(d);for(const i of I)out[i]=add(out[i],d,-g+.0003);}}};
 smo(10,1.5,.5);push();smo(2,1.8,.3);push();
 return out;}
function toFrame(P,tri){const {ax,nr,u}=P.R.F,o=new Array(tri.length);for(let i=0;i<tri.length;i+=3){const q=[tri[i],tri[i+1],tri[i+2]];o[i]=dot(q,u);o[i+1]=dot(q,nr);o[i+2]=dot(q,ax);}return o;}
const vecIn=(P,v)=>{const {ax,nr,u}=P.R.F;return[dot(v,u),dot(v,nr),dot(v,ax)];};
// the handle laid in the palm: resting on the fingers' own roots (their middle lines run on up the palm) at z = zm + g*pw
function seat(P,hd,g,k=.06){const pw=P.pw;const mid=(P.F[0].C[0][0]+P.F[P.F.length-1].C[0][0])/2;const at=add(hd.o,hd.h,(mid-hd.o[0])/hd.h[0]);const dz=P.zm+g*pw-at[2];const V=[];for(const f of P.F){const z=[];for(let q=0;q<13;q++){const zz=P.zm+(.5-q*.09)*pw;let i=1;while(i<f.C.length-1&&f.C[i][2]<zz)i++;const a=f.C[i-1],b=f.C[i],k=Math.max(0,Math.min(1,(zz-a[2])/((b[2]-a[2])||1)));V.push([[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,zz],f.t]);}}
 let lo=-1.5*pw,hi=1.5*pw;const nf=P.F.length,bad=dn=>{const w=new Array(nf).fill(-1);V.forEach(([x,t],i)=>{const f=Math.floor(i/13);w[f]=Math.max(w[f],t-hd.sd(x,[0,dn,dz]));});w.sort((a,b)=>b-a);return nf>2?Math.max(w[1],w[0]-.1*pw):w[0];};
 // from outside in: the first place where it touches
 let n=1.4*pw;while(n>-1.4*pw&&bad(n)<k*pw)n-=.02*pw;if(n<=-1.39*pw)n=.1*pw;return[0,n,dz];}
// a guard or a head must stand before the first finger, not in it: the weapon slid along its own handle
function along(P,hd,off){const u=P.F[0].C.reduce((m,c)=>c[2]>P.zm-.2*P.pw?Math.max(m,c[0]):m,-9)+P.F[0].t*1.15,lo=P.F[P.F.length-1].C.reduce((m,c)=>c[2]>P.zm-.2*P.pw?Math.min(m,c[0]):m,9);const T=x=>(x-hd.o[0]-off[0])/hd.h[0],t1=T(u),t0=T(lo),R=[];for(let t=t0;t<=t1;t+=.004)R.push(hd.rad(t));R.sort((a,b)=>a-b);const r=R[R.length>>2]||.01;let sh=0;for(let t=(t0+t1)/2;t<=t1;t+=.004)if(hd.rad(t)>1.7*r+.002){sh=Math.min(.07,t1-t+.002);break;}return sh?add(off,hd.h,sh):off;}
function grip(P,hd,o={}){let best=null;const all=[];const gs=o.gs||(P.OV.g!==undefined?[P.OV.g]:[-.3,-.2,-.1,0,.1,.2,.3,.4]);for(const g of gs){const off=o.fixed||along(P,hd,seat(P,hd,g)),G=fingers(P,hd,off,{axis:o.axis}),T=thumb(P,hd,off,G),X=apply(P,G,T,hd,off);
  // judged by what came out: skin torn or folded, the thumb, how closed it is
  let st=0,n=0;P.R.adj.forEach((A,v)=>{if(P.R.comp[v]!==P.R.main)return;for(const u of A)if(u>v){const r=len(sub(X[u],X[v]))/(len(sub(P.X[u],P.X[v]))+.03*P.pw);st+=Math.max(0,r-1.4)+Math.max(0,.45-r)*.5;n++;}});st=st/n*25;
  const c=G.cost+.35*Math.min(12,T.c)+st+.25*Math.hypot(off[1],off[2])/P.pw;all.push(g+':'+c.toFixed(1)+'('+[G.cost,T.c,st].map(x=>x.toFixed(1))+')');if(!best||c<best.c)best={c,G,off,g,T,X,st};if(o.fixed)break;}
 best.all=all;return best;}
// the arm turned to the handle: how far the forearm rolls (tw, spread from the elbow to the wrist) and the wrist bends sideways (dv) so that the handle runs across the palm
function turn(P,h,o={}){const {ax,nr,u}=P.R.F,s=P.s,wr=P.K.R.wr,e=unit([s?-wr[0]:wr[0],wr[1],wr[2]]);let tw=0,bd=9;for(let d=-100;d<=100;d+=1){const a=d/57.3,n=rot(nr,e,a),uu=rot(u,e,a);if(Math.abs(dot(n,h))<.03&&dot(uu,h)>0&&Math.abs(a)<bd){bd=Math.abs(a);tw=a;}}
 if(Math.abs(tw)<.1)tw=0;const n1=rot(nr,e,tw),u1=rot(u,e,tw),x1=rot(ax,e,tw);const an=Math.atan2(dot(h,x1),dot(h,u1));const lo=-.15,hi=.2,mx=.55;let dv=an<lo?an-lo:an>hi?an-hi:0;dv=Math.max(-mx,Math.min(mx,dv));
 /* turning the hand by dv about its normal the way that carries u toward ax */const sg=dot(cross(n1,u1),x1)>0?1:-1;const L=P.R.L,EL=len(wr);
 const full=v=>rot(rot(v,e,tw),n1,sg*dv),inv=v=>rot(rot(v,n1,-sg*dv),e,-tw);
 const at=(q,w)=>{const t=(dot(q,e)+EL)/EL,a=tw*sm((t-.12)/.86)*w,r=rot(q,e,a);const b=sm((dot(q,ax)+.35*L)/(.6*L));return b>0?rot(r,rot(nr,e,a),sg*dv*b*w):r;};return{tw,dv,an,full,inv,at,on:tw||dv};}
module.exports={turn,...Q,grip,seat,apply,toFrame,vecIn,palmOf,fingers,thumb,thumbBend};

// one hand of one case, in the hand joint's frame: final points of the region, the weapon's shift
function solve(kit,side,A,tri0,o={}){const P=prep(kit,side);if(!P.ok)return null;const h0=unit(A.slice(0,3)),TU=turn(P,h0,o);let h=unit(vecIn(P,TU.inv(h0)));const p0=vecIn(P,TU.inv(A.slice(3)));if(h[0]<0)h=h.map(x=>-x);
 const wt=new Array(tri0.length);for(let i=0;i<tri0.length;i+=3){const q=TU.inv([tri0[i],tri0[i+1],tri0[i+2]]);wt[i]=q[0];wt[i+1]=q[1];wt[i+2]=q[2];}const hd=handle(toFrame(P,wt),p0,h),g=grip(P,hd,{axis:h,...o});const {ax,nr,u}=P.R.F,back=x=>[0,1,2].map(k=>u[k]*x[0]+nr[k]*x[1]+ax[k]*x[2]);
 const out=g.X.map((x,v)=>{if(P.R.comp[v]!==P.R.main){const m=P.R.mem[v][0]*3,p=P.K.pos;return sub([p[m],p[m+1],p[m+2]],P.R.W);}/* a stray scrap of cloth: as the file has it */return TU.at(back(x),1);});return{P,TU,hd,g,h,out,shift:TU.full(back(g.off)),back};}
// the whole kit's points with this hand laid in (world of the bind), minus the wrist
function whole(s){const {P}=s,K=P.K,R=P.R,pos=Float32Array.from(P.tr.pos);R.mem.forEach((m,i)=>{for(const v of m)for(let k=0;k<3;k++)pos[v*3+k]=R.W[k]+s.out[i][k];});for(let i=0;i<pos.length;i++)pos[i]-=R.W[i%3];return pos;}
module.exports.solve=solve;module.exports.whole=whole;
function cell(t,s,tri0){const {P,TU}=s,R=P.R,K=P.K,pos=whole(s),L=R.L,keep=[],ax=R.F.ax;for(let i=0;i<K.index.length;i+=3){let ok=1;for(let k=0;k<3;k++){const v=K.index[i+k];if(R.hw[v]+R.fw[v]<.3)ok=0;}if(ok)keep.push(K.index[i],K.index[i+1],K.index[i+2]);}
 const w=[];for(let i=0;i<tri0.length;i+=3)w.push(tri0[i]+s.shift[0],tri0[i+1]+s.shift[1],tri0[i+2]+s.shift[2]);const at=TU.full(s.back([(P.F[0].C[0][0]+P.F[P.F.length-1].C[0][0])/2,P.pw*.1,P.zm]));const d=x=>TU.full(s.back(x));return{t,m:[{p:Array.from(pos),i:keep,col:'#d8b8a0'},{p:w,col:'#5060a0'}],at,span:Math.max(P.pw*2.3,P.FL*2.3),up:d([0,0,-1]),dirs:[d([.15,1,-.1]),d([1,.3,.1]),d([-.15,-1,0]),d([-.3,.5,.9])]};}
module.exports.cell=cell;
if(require.main===module){const rend=require('./rend.js');const Gj=JSON.parse(require('fs').readFileSync(require('./work.js')+'/geo.json'));const cells=[],want=process.argv.slice(3);
 for(const c of Gj){if(!c.weapon||c.side!==0||c.wk==='xbow'||c.key.includes('xbow'))continue;if(want.length&&!want.includes(c.kit))continue;const s=solve(c.kit,0,c.ax[0][0],c.weapon);if(!s)continue;const {P,g,TU,h}=s;
  console.log(c.key.padEnd(28),'an',(P.R.an*57.3).toFixed(0),'tw',(TU.tw*57.3).toFixed(0),'dv',(TU.dv*57.3).toFixed(0),'h',h.map(x=>x.toFixed(2)).join(),'g',g.g,'off/pw',g.off.map(x=>(x/P.pw).toFixed(2)).join(),'cost',g.G.cost.toFixed(2),'a',g.G.F.map(f=>f.a.map(x=>x.toFixed(1)).join('/')).join(' '),'th',g.T.c.toFixed(2),'|',g.all.join(' '));cells.push(cell(c.key,s,c.weapon));}
 (async()=>{const per=6;for(let i=0;i<cells.length;i+=per)await rend(cells.slice(i,i+per),require('./work.js')+'/'+process.argv[2]+'_'+i/per+'.png',{cols:8,w:245,h:300});})();}
