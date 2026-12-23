// a hand read into centre lines: thumb and fingers, knuckles, thickness, the palm's surface. All in the hand joint's own frame (wrist at 0)
const H=require('./hand.js'),truth=require('./open.js'),LAB=require('./labels.js');const {sub,add,dot,cross,len,unit,lerp}=H.U;const sm=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
const OVR={kobold0:{fl:.8,g:-.1},kobold1:{fl:.8},bugbear0:{fl:.95,mitt:1,g:.1},balor0:{fl:.68,mitt:1,g:.1},king0:{mitt:1,g:.1},king1:{fl:.72},uwight0:{fl:.6,mitt:1,g:-.1},uwight1:{fl:.65},deathknight1:{fl:.95},goblin0:{g:-.2},goblin1:{fl:.95},soldier0:{bn:0,mitt:1,g:-.1},pirate1:{bn:0},pirate0:{bn:10},ushabti0:{bn:22,g:-.3},ogre0:{mitt:1,g:-.1},hillgiant0:{mitt:1,g:-.1},bandit0:{mitt:1,g:-.1},knight0:{g:.1},cultist0:{mitt:1,g:-.1},lizardfolk0:{mitt:1,g:-.2},orc0:{mitt:1,g:.25},hobgoblin0:{g:-.2,drop:3,mitt:1},cultpriest0:{g:-.1},frostgiant0:{mitt:1,g:-.2},duelist0:{mitt:1,g:-.1},firegiant0:{mitt:1,g:-.1},gnoll0:{mitt:1,g:-.1},irongolem0:{mitt:1,g:-.1}};const memo={},BN={};
function prep(n,s){const k=n+s;if(memo[k])return memo[k];const tr=memo['t'+n]||(memo['t'+n]=truth(n)),K=tr.K,lab0=(LAB[n]||[])[s];const OV=OVR[k]||{},lab=lab0&&OV.drop!==undefined?{t:lab0.t,f:lab0.f.filter((x,i)=>i!==OV.drop)}:lab0;const P0={};const R=H.region(K,tr.pos,s);H.tips(R);if(!lab)return memo[k]={K,R,ok:0,why:'not labelled'};const T=R.tips;{ // the hand's own breadth: the longest way across the palm (the rig's frame can be turned by up to 60 degrees)
  const F=R.F,z0=T[lab.f[0]]&&Math.max(...lab.f.map(i=>dot(sub(R.V[T[i].v],R.W),F.ax))),Q=[];R.V.forEach((p,v)=>{if(R.comp[v]!==R.main)return;const q=sub(p,R.W),z=dot(q,F.ax);if(z<.30*z0||z>.62*z0)return;Q.push([dot(q,F.u),dot(q,F.nr)]);});
  const th=[dot(sub(R.V[T[lab.t].v],R.W),F.u),dot(sub(R.V[T[lab.t].v],R.W),F.nr)];const tp=lab.f.map(i=>{const q=sub(R.V[T[i].v],R.W);return[dot(q,F.u),dot(q,F.nr)];});
  let a=0,b=0,c=0;const cen=A=>A.reduce((m,x)=>[m[0]+x[0]/A.length,m[1]+x[1]/A.length],[0,0]),ad=(A,w)=>{const m=cen(A);for(const x of A){const p=x[0]-m[0],q=x[1]-m[1];a+=w*p*p/A.length;b+=w*p*q/A.length;c+=w*q*q/A.length;}};if(Q.length>8)ad(Q,1);if(tp.length>2)ad(tp,1);
  let an=.5*Math.atan2(2*b,a-c);if(an>Math.PI/2)an-=Math.PI;if(an<-Math.PI/2)an+=Math.PI;if(OV.an!==undefined)an=OV.an/57.3;R.an=an;if(Math.abs(an)>.12){const u=add(F.u.map(x=>x*Math.cos(an)),F.nr,Math.sin(an)),nr=add(F.nr.map(x=>x*Math.cos(an)),F.u,-Math.sin(an));R.F={ax:F.ax,nr,u};}}
 const bn=OV.bn!==undefined?OV.bn/57.3:BN[k]||0;R.bn=bn;if(bn){const F=R.F,ax=add(F.ax.map(x=>x*Math.cos(bn)),F.u,Math.sin(bn)),u=add(F.u.map(x=>x*Math.cos(bn)),F.ax,-Math.sin(bn));R.F={ax,nr:F.nr,u};}
 const {ax,nr,u}=R.F;
 const X=R.V.map(p=>{const q=sub(p,R.W);return[dot(q,u),dot(q,nr),dot(q,ax)];}); // (across toward the thumb, out of the palm, along the fingers)
 // distance along the skin from a line up the wrist
 const A0=-.3*R.L,src=[];X.forEach((x,v)=>{if(R.comp[v]===R.main&&x[2]<A0)src.push([v,0]);});if(!src.length){let m=1e9;X.forEach((x,v)=>{if(R.comp[v]===R.main)m=Math.min(m,x[2]);});X.forEach((x,v)=>{if(R.comp[v]===R.main&&x[2]<m+.12*R.L)src.push([v,0]);});}
 const D=H.geo(R,src),ids=[lab.t,...lab.f].map(i=>T[i].v),nf=ids.length;
 // where each finger leaves its neighbours: superlevel components
 const comp=(v0,l)=>{const S=new Set([v0]),st=[v0];while(st.length){const v=st.pop();for(const w of R.adj[v])if(D[w]>l&&!S.has(w)){S.add(w);st.push(w);}}return S;};
 const G=Math.max(...ids.map(v=>D[v]));const web=ids.map((v,i)=>{let lo=0,hi=D[v];for(let z=0;z<18;z++){const m=(lo+hi)/2,S=comp(v,m);if(ids.some((q,j)=>j!==i&&S.has(q)))lo=m;else hi=m;}return hi;});
 const st=.05*G,line=(i,zlo)=>{const v0=ids[i],C=[X[v0].slice()],W=[];let l=D[v0]-st*.7;
  // its own part: the middles of the sections of the piece that hangs on the tip
  for(;l>web[i]+st*.35;l-=st){const own=comp(v0,l-st*.75);let a=[1e9,1e9,1e9],b=[-1e9,-1e9,-1e9],n=0,z=0;for(const v of own)if(Math.abs(D[v]-l)<st*.75){const x=X[v];for(let k=0;k<3;k++){a[k]=Math.min(a[k],x[k]);b[k]=Math.max(b[k],x[k]);}z+=x[2];n++;}if(n<3)continue;const m=[(a[0]+b[0])/2,(a[1]+b[1])/2,z/n];if(i>0&&m[2]<zlo+.12*pw)break;C.push(m);W.push(Math.min((b[1]-a[1])/2,(b[0]-a[0])/2));}
  if(i===0)return{C,W};const oc=C[C.length-1];
  // from there on straight down through the middle of the palm
  let p=C[C.length-1],own=C.length>3,nx=own?p[0]+(p[0]-mid)*-.12:p[0];const z0=p[2],n0=p[1];for(let z=z0-.09*pw;;z-=.09*pw){z=Math.max(z,zlo);const t=(z0-z)/Math.max(.01,z0-zlo),u=p[0]+(nx-p[0])*t;let lo=1e9,hi=-1e9,c=0;X.forEach((x,v)=>{if(R.comp[v]!==R.main||TH.has(v)||Math.abs(x[0]-u)>.17*pw||Math.abs(x[2]-z)>.11*pw)return;lo=Math.min(lo,x[1]);hi=Math.max(hi,x[1]);c++;});const pr=C[C.length-1];const m=[u,c>2?Math.max(pr[1]-.06*pw,Math.min(pr[1]+.06*pw,(lo+hi)/2)):pr[1],z];C.push(m);if(c>2&&!own)W.push((hi-lo)/2);if(z<=zlo+1e-9)break;}
  return{C,W,oc};};
 const TH=new Set(comp(ids[0],web[0]+.02*G));
 // palm width
 const pw=(()=>{const l=ids.slice(1).map(v=>X[v][0]);const mid=[];X.forEach((x,v)=>{if(R.comp[v]===R.main&&!TH.has(v)&&D[v]>.45*G&&D[v]<.7*G)mid.push(x[0]);});mid.sort((a,b)=>a-b);return mid.length?mid[Math.floor(mid.length*.98)]-mid[Math.floor(mid.length*.02)]:R.L*.5;})(),hw=pw/Math.max(3,nf-1)*.6;
 // the knuckle line: a finger is what stands free of its neighbours and a bit more; grown-together fingers by the palm's width
 const mid=(()=>{const q=ids.slice(1).map(v=>X[v][0]);return(Math.max(...q)+Math.min(...q))/2;})();
 const webZ=ids.map((v,i)=>{const S=comp(v,web[i]+.01*G);let m=1e9;for(const w of S)if(D[w]<web[i]+.09*G)m=Math.min(m,X[w][2]);return m;});const tz=Math.max(...ids.slice(1).map(v=>X[v][2]));
 const vis=ids.slice(1).map((v,i)=>X[v][2]-webZ[i+1]).filter(x=>x>.28*pw).sort((a,b)=>a-b),vm=vis.length?vis[vis.length>>1]:0,FL=OV.fl?OV.fl*pw:vm?Math.max(.78*pw,Math.min(vm+.3*pw,1.25*pw)):.95*pw,zm=tz-FL;
 const smooth=C=>{for(let z=0;z<2;z++)C=C.map((p,i)=>i&&i<C.length-1?p.map((x,k)=>(C[i-1][k]+2*x+C[i+1][k])/4):p);return C;};
 const mk=(i,zlo)=>{let {C,W,oc}=line(i,zlo);const od=oc&&sub(C[0],oc);if(i===0&&C.length){ // the thumb's root: on down into the ball of the thumb, toward the wrist
   const e=C[C.length-1],B=[e[0]*.45+.06*pw,e[1]*.35,Math.min(e[2]-.2*pw,e[2]*.35)],n=Math.max(2,Math.round(len(sub(B,e))/st));for(let q=1;q<=n;q++)C.push(lerp(e,B,q/n));}C=smooth(C).reverse();W=W.reverse();const S=[0];for(let q=1;q<C.length;q++)S.push(S[q-1]+len(sub(C[q],C[q-1])));const wd=W.slice().sort((a,b)=>a-b);return{i,od,v:ids[i],C,S,len:S[S.length-1],t:Math.max(.05*pw,Math.min(.2*pw,wd[wd.length>>1]||.12*pw))};};
 const F=ids.slice(1).map((v,i)=>mk(i+1,zm-.12*pw)),Th=mk(0,-9);
 if(BN[k]===undefined&&OV.bn===undefined){let a=0,b=0;for(const f of F)if(f.od&&f.od[2]>.2*pw){a+=f.od[0];b+=f.od[2];}BN[k]=b>0?Math.atan2(a,b):0;if(Math.abs(BN[k])>.1){delete memo[k];return prep(n,s);}BN[k]=0;}
 for(const f of F){f.s1=0;for(let q=1;q<f.C.length;q++)if(f.C[q-1][2]<zm&&f.C[q][2]>=zm){f.s1=f.S[q-1]+(f.S[q]-f.S[q-1])*(zm-f.C[q-1][2])/(f.C[q][2]-f.C[q-1][2]);break;}}
 { // how the found fingers lie against the frame the rig gave
  const at=f=>f.C.find(q=>q[2]>=zm-1e-9)||f.C[0],K0=at(F[0]),K1=at(F[F.length-1]),d=sub(K0,K1);P0.tilt=[Math.atan2(d[1],d[0]),Math.atan2(d[2],d[0])].map(x=>+(x*57.3).toFixed(0));}
 return memo[k]={OV,tilt:P0.tilt,K,tr,R,X,D,G,web,F,Th,TH,pw,hw,zm,FL,vm,ok:1,s,comp,ids,tw:webZ[0]};}
module.exports={prep,sm};
module.exports.OVR=OVR;
if(require.main===module){const rend=require('./rend.js'),cells=[];const oct=(p,r,col)=>{const o=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]].map(d=>add(p,d,r));return{p:o.flat(),i:[0,2,4,2,1,4,1,3,4,3,0,4,2,0,5,1,2,5,3,1,5,0,3,5],col};};const C=['#ff0000','#ff9000','#ffff00','#00c000','#00ffff'];
for(const n of Object.keys(LAB))for(const s of [0,1]){const P=prep(n,s),pw=P.pw;console.log(n.padEnd(13),s?'L':'R','pw',pw.toFixed(3),'an',(P.R.an*57.3).toFixed(0),'bn',(P.R.bn*57.3).toFixed(0),'tilt',P.tilt.join(),'tw',((P.tw-P.zm)/P.pw).toFixed(2),'FL/pw',(P.FL/pw).toFixed(2),'vis',(P.vm/pw).toFixed(2),'len',P.F.map(f=>((f.len-f.s1)/pw).toFixed(2)).join(),'t',P.F.map(f=>(f.t/pw).toFixed(2)).join(),'th',(P.Th.len/pw).toFixed(2),(P.Th.t/pw).toFixed(2));
 const m=[{p:P.X.flat(),i:P.R.tris.filter(t=>t.some(v=>P.R.HW[v]>.02)).flat(),col:'#d8d0c8',op:.45}];[P.Th,...P.F].forEach((f,i)=>{f.C.forEach((c,q)=>m.push(oct(c,pw*.018,C[i])));if(i){let q=f.S.findIndex(x=>x>f.s1);if(q>0)m.push(oct(lerp(f.C[q-1],f.C[q],(f.s1-f.S[q-1])/(f.S[q]-f.S[q-1])),pw*.045,'#000000'));}});
 cells.push({t:n+(s?' L':' R'),m,at:[P.F[0].C[0][0]-pw*.25,0,P.zm+P.FL*.35],span:P.FL*2.1,up:[0,0,-1],dirs:[[0,1,0],[1,0,0]]});}
(async()=>{for(let i=0;i<cells.length;i+=24)await rend(cells.slice(i,i+24),require('./work.js')+'/line_'+i/24+'.png',{cols:12,w:150,h:190});})();}
