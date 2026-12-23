const {kit,AH,U,ALL,joints}=require('./read.js');const {sub,add,dot,cross,len,unit}=U;
function uncurl(K){const R=K.R,j=joints(K),W=j.wrR;if(!R.grip)return K.pos;const L=len(R.tip),ax=unit(R.tip),d=dot(R.grip,ax),nr=unit(add(R.grip,ax,-d)),k=cross(ax,nr),t0=.42,r=len(add(R.grip,ax,-d)),ang=(1-t0)*L/r*.9;
 const piv=add(W,ax,t0*L),n=K.pos.length/3,P=v=>[K.pos[v*3],K.pos[v*3+1],K.pos[v*3+2]],hw=v=>{let s=0;for(let q=0;q<4;q++)if(K.si[v*4+q]===8)s+=K.sw[v*4+q];return s;};
 const nb=new Map(),lk=(a,b)=>{(nb.get(a)||nb.set(a,new Set()).get(a)).add(b);};const H=new Uint8Array(n);for(let v=0;v<n;v++)H[v]=hw(v)>127?1:0;
 // seam copies at one place joined
 const at={},rep=new Int32Array(n);for(let v=0;v<n;v++)if(hw(v)>0){const s=P(v).join();rep[v]=at[s]===undefined?(at[s]=v):at[s];}
 for(let i=0;i<K.index.length;i+=3){const a=K.index[i],b=K.index[i+1],c=K.index[i+2];if(H[a]||H[b]||H[c]){for(const[x,y]of[[a,b],[b,c],[c,a]]){lk(x,y);lk(y,x);}}}
 for(const v of nb.keys())if(hw(v)>0&&rep[v]!==v&&nb.has(rep[v])){lk(v,rep[v]);lk(rep[v],v);}
 const len1=(1-t0)*L,cand=v=>{const q=sub(P(v),piv),a=dot(q,ax),b=dot(q,nr),c=dot(q,k),out=[];if(a<=1e-9)out.push([a,b,c]);const N=90,X=len1*2.2;let h0=null;const h=x=>{const th=ang*Math.min(1,x/len1);return a*Math.cos(th)+b*Math.sin(th)-x;};for(let i=0;i<=N;i++){const x=X*i/N,y=h(x);if(h0!==null&&(h0>=0)!==(y>=0)){let lo=X*(i-1)/N,hi=x;for(let z=0;z<24;z++){const m=(lo+hi)/2;if((h(m)>=0)===(h0>=0))lo=m;else hi=m;}const th=ang*Math.min(1,lo/len1);out.push([lo,-a*Math.sin(th)+b*Math.cos(th),c]);}h0=y;}
  return out.length?out:[[a,b,c]];};
 const O=new Map(),pos=K.pos.slice();let Q=[];for(const v of nb.keys())if(!H[v]){const q=sub(P(v),piv);O.set(v,[dot(q,ax),dot(q,nr),dot(q,k)]);Q.push(v);}
 for(let i=0;i<Q.length;i++){const v=Q[i],o=O.get(v);for(const u of nb.get(v)){if(O.has(u)||!H[u])continue;let m=null,d=1e9;for(const c of cand(u)){let e=0,w=0;for(const z of nb.get(u))if(O.has(z)){const oz=O.get(z);e+=len(sub(c,oz))-len(sub(P(u),P(z)));w++;}e=Math.abs(e/w)+0.1*Math.abs(c[1]);if(e<d){d=e;m=c;}}O.set(u,m);Q.push(u);}}
 const mv=[...nb.keys()].filter(v=>H[v]),CD=new Map(mv.map(v=>[v,cand(v)]));
 {const E=[];for(const u of mv)for(const z of nb.get(u))if(!H[z])E.push([u,z,1]);else if(u<z)E.push([u,z,0]);const un=new Map(mv.map(v=>[v,CD.get(v).map(c=>0.15*Math.abs(c[1])+0.03*Math.max(0,c[0]))])),ed=[];
  const cost=(p,q)=>{const l=len(sub(p,q));return l+8*l*l/L;};for(const[u,z,f]of E){if(f){const oz=O.get(z);CD.get(u).forEach((c,i)=>un.get(u)[i]+=cost(c,oz));continue;}ed.push({u,z,C:CD.get(u).map(c=>CD.get(z).map(d=>cost(c,d))),a:CD.get(z).map(()=>0),b:CD.get(u).map(()=>0)});}
  const inc=new Map(mv.map(v=>[v,[]]));for(const e of ed){inc.get(e.u).push([e,0]);inc.get(e.z).push([e,1]);}
  const bel=v=>un.get(v).map((x,i)=>{for(const[e,k]of inc.get(v))x+=k?e.a[i]:e.b[i];return x;});
  for(let it=0;it<150;it++){for(const e of ed){const bu=bel(e.u).map((x,i)=>x-e.b[i]),bz=bel(e.z).map((x,i)=>x-e.a[i]);let na=e.a.map((_,j)=>Math.min(...bu.map((x,i)=>x+e.C[i][j]))),n2=e.b.map((_,i)=>Math.min(...bz.map((x,j)=>x+e.C[i][j])));const m1=Math.min(...na),m2=Math.min(...n2);e.a=e.a.map((x,j)=>.4*x+.6*(na[j]-m1));e.b=e.b.map((x,i)=>.4*x+.6*(n2[i]-m2));}}
  for(const v of mv){const B=bel(v);O.set(v,CD.get(v)[B.indexOf(Math.min(...B))]);}
  for(let it=0;it<10;it++)for(const u of mv){const cs=CD.get(u);if(cs.length<2)continue;let m=O.get(u),d=1e9;for(const c of cs){let e=.15*Math.abs(c[1])+0.03*Math.max(0,c[0]);for(const z of nb.get(u))e+=cost(c,O.get(z));if(e<d-1e-9){d=e;m=c;}}O.set(u,m);}}
 for(let it=0;it<4;it++){let k=0;const ml=[];for(const u of mv)for(const z of nb.get(u))ml.push(len(sub(O.get(u),O.get(z))));ml.sort((a,b)=>a-b);const md=ml[ml.length>>1];for(const u of mv){let c=[0,0,0],n=0,mn=1e9;for(const z of nb.get(u))if(rep[z]!==rep[u]||!rep[u]){c=add(c,O.get(z));n++;mn=Math.min(mn,len(sub(O.get(u),O.get(z))));}if(n<2)continue;c=c.map(x=>x/n);if(mn>3.2*md&&mn<1e8){O.set(u,c);k++;}}if(!k)break;}
 let left=0;for(let v=0;v<n;v++)if(H[v]){const o=O.get(v);if(!o){left++;continue;}const p=add(add(add(piv,ax,o[0]),nr,o[1]),k,o[2]);pos[v*3]=p[0];pos[v*3+1]=p[1];pos[v*3+2]=p[2];}
 return pos;}
const read=(K,pos,h,dbg)=>{const si=K.si.slice(),sw=K.sw.slice(),hosts=[];for(let i=0;i<24;i++)hosts.push(i===8?'hand-1':i===14?'hand1':'b'+i);return Object.assign(AH.build(null,{pos,index:K.index,si,sw,joints:joints(K),hosts,h,debug:dbg}),{si,sw});};
module.exports={uncurl,read};
if(require.main===module)for(const n of (process.argv[2]?process.argv.slice(2):ALL)){const K=kit(n);const t=performance.now(),pos=uncurl(K),t1=performance.now();const L=len(K.R.tip);let o=[];for(const f of [.17,.13,.21]){const B=read(K,pos,L/f*1.75);o.push(B.sides.map(m=>m.ok?(m.mitt?'mitt':'five')+' '+m.score.toFixed(2)+' G'+(m.G/L).toFixed(2):'- '+m.why).join(' | '));}console.log(n.padEnd(13),(t1-t).toFixed(1),(performance.now()-t1).toFixed(0),'\n   '+o.join('\n   '));}
