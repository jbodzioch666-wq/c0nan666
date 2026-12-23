// one hand of a kit read: region, tips, centre lines
const {kit,U,ALL,joints}=require('./read.js'),{uncurl}=require('./uncurl.js');const {sub,add,dot,cross,len,unit,lerp,clamp,smooth,near}=U;
const frameOf=(K,s)=>{const R=K.R,tp=unit(R.tip),mx=v=>s?[-v[0],v[1],v[2]]:v,ax=mx(tp);let nr=R.grip?unit(add(R.grip,tp,-dot(R.grip,tp))):unit(add([1,0,0],tp,-tp[0]));nr=mx(nr);
 let u=cross(ax,nr);if(s)u=u.map(x=>-x);return{ax,nr,u};}; // u across, toward the thumb side for both hands if the thumb is forward
class Heap{constructor(){this.a=[];}push(d,v){const h=this.a;h.push([d,v]);let x=h.length-1;while(x>0){const p=(x-1)>>1;if(h[p][0]<=h[x][0])break;[h[p],h[x]]=[h[x],h[p]];x=p;}}pop(){const h=this.a,r=h[0],l=h.pop();if(h.length){h[0]=l;let x=0;for(;;){let m=2*x+1;if(m>=h.length)break;if(m+1<h.length&&h[m+1][0]<h[m][0])m++;if(h[x][0]<=h[m][0])break;[h[m],h[x]]=[h[x],h[m]];x=m;}}return r;}get length(){return this.a.length;}}
// welded surface of one hand
function region(K,pos,s){const J=joints(K),W=J[s?'wrL':'wrR'],F=frameOf(K,s),L=len(K.R.tip),n=pos.length/3,hb=s?14:8,fb=s?13:7;
 const P=v=>[pos[v*3],pos[v*3+1],pos[v*3+2]],hw=new Float32Array(n),fw=new Float32Array(n);for(let v=0;v<n;v++)for(let q=0;q<4;q++){if(K.si[v*4+q]===hb)hw[v]+=K.sw[v*4+q]/255;if(K.si[v*4+q]===fb)fw[v]+=K.sw[v*4+q]/255;}
 const key={},rep=new Int32Array(n).fill(-1),V=[],mem=[];for(let v=0;v<n;v++){if(hw[v]+fw[v]<.5)continue;const p=P(v);if(dot(sub(p,W),F.ax)<-.35*L&&hw[v]<.5)continue;const k=p.map(x=>x.toFixed(5)).join();if(key[k]===undefined){key[k]=V.length;V.push(p);mem.push([]);}rep[v]=key[k];mem[key[k]].push(v);}
 const adj=V.map(()=>new Set()),tris=[];for(let i=0;i<K.index.length;i+=3){const a=rep[K.index[i]],b=rep[K.index[i+1]],c=rep[K.index[i+2]];if(a<0||b<0||c<0||a===b||b===c||a===c)continue;tris.push([a,b,c]);for(const[x,y]of[[a,b],[b,c],[c,a]]){adj[x].add(y);adj[y].add(x);}}
 const HW=mem.map(m=>Math.max(...m.map(v=>hw[v]))),al=V.map(p=>dot(sub(p,W),F.ax));
 // biggest piece by hand weight
 const comp=new Int32Array(V.length).fill(-1);let bw=0,bc=-1,nc=0;for(let i=0;i<V.length;i++){if(comp[i]>=0)continue;const st=[i];let q=0;comp[i]=nc;let mnA=9;while(st.length){const v=st.pop();q+=HW[v];mnA=Math.min(mnA,al[v]);for(const u of adj[v])if(comp[u]<0){comp[u]=nc;st.push(u);}}if(q>bw&&mnA<.12*L){bw=q;bc=nc;}nc++;}
 return{K,s,W,F,L,V,mem,adj,tris,HW,al,comp,main:bc,hw,fw};}
function geo(R,src,lim){const D=new Float64Array(R.V.length).fill(1e9),h=new Heap();for(const[v,d]of src){D[v]=d;h.push(d,v);}while(h.length){const[d,v]=h.pop();if(d>D[v])continue;if(lim&&d>lim)break;for(const u of R.adj[v]){const q=d+len(sub(R.V[u],R.V[v]));if(q<D[u]-1e-9){D[u]=q;h.push(q,u);}}}return D;}
function tips(R){const src=[];R.V.forEach((p,v)=>{if(R.comp[v]===R.main&&R.al[v]<0.02*R.L)src.push([v,0]);});if(!src.length)R.V.forEach((p,v)=>{if(R.comp[v]===R.main&&R.HW[v]<.6)src.push([v,0]);});
 const D=geo(R,src);R.D=D;const ord=[...R.V.keys()].filter(v=>R.comp[v]===R.main&&D[v]<1e8).sort((a,b)=>D[b]-D[a]);R.ord=ord;const G=R.G=D[ord[0]],par=new Map(),find=x=>{while(par.get(x)!==x)x=par.get(x);return x;},bars=[];
 for(const v of ord){const rs=new Set();for(const u of R.adj[v])if(par.has(u))rs.add(find(u));if(!rs.size){par.set(v,v);continue;}const a=[...rs].sort((x,y)=>D[y]-D[x]);par.set(v,a[0]);for(const r of a.slice(1)){bars.push({v:r,g:D[r],w:D[v]});par.set(r,a[0]);}}
 bars.push({v:ord[0],g:G,w:0});const out=bars.filter(b=>b.g-b.w>.012*G&&b.g>.12*G).sort((a,b)=>b.g-b.w-(a.g-a.w)).slice(0,14);out.forEach(b=>{const q=sub(R.V[b.v],R.W);b.u=dot(q,R.F.u);b.len=b.g-b.w;});out.sort((a,b)=>b.u-a.u);return R.tips=out;}
module.exports={frameOf,region,geo,tips,Heap,kit,U,ALL,joints,uncurl};
