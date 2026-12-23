// open.json: the hands of each kit before rig.py curled them. node open_make.js <folder of <kit>.json files that rig.py writes with its curl set to 0> <kits...>:
// the open places laid on the packed kit's points (the file's own hand curled again as rig.py does it, to know which point is which)
const {kit,U,ALL,joints}=require('./read.js'),fs=require('fs');const {sub,add,dot,cross,len,unit}=U;const NM={uskel:'x_skel',uwight:'x_wight'};
const find=n=>{const K=kit(n);if(!K.R.grip)return{K,pos:K.pos,ok:1,note:'no curl'};const fs0=[process.argv[2]+'/'+(NM[n]||n)+'.json'].filter(f=>fs.existsSync(f)).sort();const f=fs0[0]||'x';if(!fs.existsSync(f))return{K,note:'no json'};const S=JSON.parse(fs.readFileSync(f)).skin,B=s=>new Uint8Array(Buffer.from(s,'base64')),p=B(S.p),q=new Uint16Array(p.buffer.slice(p.byteOffset,p.byteOffset+p.byteLength)),N=q.length/3,P=[];
 for(let i=0;i<N;i++)P.push([0,1,2].map(k=>S.lo[k]+q[i*3+k]/65535*(S.hi[k]-S.lo[k])));
 const R=K.R,W=joints(K).wrR,L=len(R.tip),ax=unit(R.tip),d=dot(R.grip,ax),nr=unit(add(R.grip,ax,-d)),k=cross(ax,nr),r=len(add(R.grip,ax,-d)),ang=.58*L/r*.9,piv=add(W,ax,.42*L);
 const J=B(S.j),w=B(S.w),cl=(p,v)=>{let s=0;for(let a=0;a<4;a++)if(J[v*4+a]===8)s+=w[v*4+a];if(s<=127)return p;const e=sub(p,piv),a=dot(e,ax),t=Math.min(1,Math.max(0,a/(.58*L)))*ang;if(t<=0)return p;const b=dot(e,nr),c=dot(e,k);return add(add(add(piv,ax,a*Math.cos(t)-b*Math.sin(t)),nr,a*Math.sin(t)+b*Math.cos(t)),k,c);};
 const C=P.map(cl),n0=K.pos.length/3,pos=K.pos.slice(),V=v=>[K.pos[v*3],K.pos[v*3+1],K.pos[v*3+2]];
 let out={K,N,n:n0,same:0,far:0,hand:0,bad:0,mx:0};const hw=v=>{let s=0;for(let a=0;a<4;a++)if(K.si[v*4+a]===8)s+=K.sw[v*4+a];return s;};
 const G=new Map(),h=.004,TOL=.0035,kk=p=>p.map(x=>Math.floor(x/h));C.forEach((c,i)=>{const g=kk(c).join();(G.get(g)||G.set(g,[]).get(g)).push(i);});out.src=new Int32Array(n0).fill(-1);
 const sg=(a,b,i)=>[0,1,2,3].filter(q=>b[i*4+q]).map(q=>a[i*4+q]+':'+b[i*4+q]).sort().join();
 for(let v=0;v<n0;v++){const p=V(v);let b=-1,bd=TOL;if(N===n0&&len(sub(C[v],p))<4e-4){b=v;bd=len(sub(C[v],p));out.same++;}else{const g=kk(p);for(let x=-1;x<2;x++)for(let y=-1;y<2;y++)for(let z=-1;z<2;z++)for(const i of G.get([g[0]+x,g[1]+y,g[2]+z].join())||[]){const e=len(sub(C[i],p))+(sg(J,w,i)===sg(K.si,K.sw,v)?0:.0012);if(e<bd){bd=e;b=i;}}}
  if(hw(v)>127){out.hand++;if(b<0||bd>=TOL)out.bad++;else{out.mx=Math.max(out.mx,bd);out.src[v]=b;const o=P[b];for(let a=0;a<3;a++)pos[v*3+a]=o[a];}}else if(b<0||bd>=TOL)out.far++;}
 out.pos=pos;out.ok=out.bad===0;return out;};
const F=__dirname+'/open.json',O=fs.existsSync(F)?JSON.parse(fs.readFileSync(F)):{};
for(const n of process.argv.slice(3)){const o=find(n),K=o.K;if(!o.ok){console.log(n,'left out:',o.note||o.bad+' points not found');delete O[n];continue;}const v=[],d=[];for(let i=0;i<K.pos.length/3;i++){const q=[0,1,2].map(k=>Math.round((o.pos[i*3+k]-K.pos[i*3+k])*1e5));if(q.some(x=>x)){v.push(i);d.push(...q);}}O[n]={v:v.map((x,i)=>x-(i?v[i-1]:0)),d};console.log(n,v.length,'points');}
fs.writeFileSync(F,'{\n'+Object.keys(O).map(k=>JSON.stringify(k)+':'+JSON.stringify(O[k])).join(',\n')+'\n}\n');
