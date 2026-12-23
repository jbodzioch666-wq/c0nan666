// sheets of hands.json: node look.js name filter(regex)
const W=require('./work.js'),fs=require('fs'),rend=require('./rend.js'),{prep}=require('./prep.js'),{round,U}=require('./solve.js');const {add,unit}=U;const H=JSON.parse(fs.readFileSync(W+'/hands.json')),J=require('./bake.js').jobs(),re=new RegExp(process.argv[3]||'.'),cells=[];
for(const k in H){if(!re.test(k))continue;const e=H[k],j=J.get(k),P=prep(j.kit,j.side),R=P.R,K=P.K,pos=Float32Array.from(P.tr.pos);if(process.env.PACK)pos.set(K.pos);else e.mem.forEach((m,i)=>{for(const v of m)for(let q=0;q<3;q++)pos[v*3+q]=R.W[q]+e.out[i][q];});for(let i=0;i<pos.length;i++)pos[i]-=R.W[i%3];
 const OFF=new Set();R.mem.forEach((q,i)=>{if(R.comp[i]!==R.main)for(const v of q)OFF.add(v);});const keep=[];for(let i=0;i<K.index.length;i+=3){let ok=1;for(let q=0;q<3;q++){const v=K.index[i+q];if(R.hw[v]+R.fw[v]<.3||OFF.has(v))ok=0;}if(ok)keep.push(K.index[i],K.index[i+1],K.index[i+2]);}
 const m=[{p:Array.from(pos),i:keep,col:'#d8b8a0'}];const {ax,nr,u}=R.F;let c=[0,1,2].map(q=>ax[q]*(P.zm)+nr[q]*P.pw*.1);
 if(j.c){const w=j.c.weapon.slice();if(!process.env.PACK)for(let i=0;i<w.length;i++)w[i]+=e.shift[i%3];m.push({p:w,col:'#5060a0'});let b=1e9;const s=e.shift;}
 else if(e.r){const h=e.h,l=.12,e1=unit(U.cross(h,ax)),e2=U.cross(h,e1),T=[];for(let i=0;i<10;i++){const p=(a,z)=>add(add(add(e.c,e1,Math.cos(a)*e.r),e2,Math.sin(a)*e.r),h,z),a=i*.6283,b=a+.6283;T.push(...p(a,-l),...p(b,-l),...p(a,l),...p(b,-l),...p(b,l),...p(a,l));}m.push({p:T,col:'#5060a0'});}
 // middle of the hand's points
 let s=[0,0,0],n=0;R.hw.forEach((w,v)=>{if(w>.6&&!OFF.has(v)){for(let q=0;q<3;q++)s[q]+=pos[v*3+q];n++;}});s=s.map(x=>x/n);
 const nn=j.side?-1:1;cells.push({t:k+(e.g!==undefined&&e.g!==null?' g'+e.g:''),m,at:s,span:Math.max(P.pw*2.6,P.FL*2.4),up:[0,1,0],dirs:[[nn*-.1,.1,1],[-nn,.1,.15],[nn,.1,.1],[nn*.5,-.6,.8]]});}
(async()=>{const per=9;for(let i=0;i<cells.length;i+=per)await rend(cells.slice(i,i+per),W+'/'+process.argv[2]+'_'+i/per+'.png',{cols:12,w:165,h:220});console.log(cells.length);})();
