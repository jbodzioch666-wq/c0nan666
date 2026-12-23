// every hand of every armed kit: solved, kept in hands.json. node bake.js [kits...]
const Q=require('./grip.js'),fs=require('fs'),cp=require('child_process');const {prep,solve,cell,bend,resample,apply,turn,handle,round,U}=Q;const {sub,add,dot,unit}=U;
const W=require('./work.js');const LAB=require('./labels.js');const B1=[1,0,0];
function left(kit,mode,r,side=1){const P=prep(kit,side);if(!P.ok)return null;const {ax,nr,u}=P.R.F,back=x=>[0,1,2].map(k=>u[k]*x[0]+nr[k]*x[1]+ax[k]*x[2]);let X,off=[0,0,0],g=null,c=[0,0,0];const pw=P.pw,mid=(P.F[0].C[0][0]+P.F[P.F.length-1].C[0][0])/2;
 if(mode==='open'){const F=P.F.map((f,i)=>({f,a:[],B:(f.rs=f.rs||resample(f,26),bend(f,[.2+.05*i,.32+.05*i,.18],B1,Math.max(1.6*f.t,.22*(f.len-f.s1)),{sg:-1}))}));X=apply(P,{F},null,null,off);}
 else{const hd=round([mid,0,0],B1,r,.25);g=Q.grip(P,hd,{axis:B1});X=g.X;off=g.off;c=add(hd.o,off);}
 const out=X.map((x,v)=>P.R.comp[v]===P.R.main?back(x):sub(P.R.V[v],P.R.W));
 return{P,TU:{full:v=>v,at:x=>x},g,out,back,shift:[0,0,0],r,c:back(c),h:u,pc:c};}
module.exports={left};
const LEAVE=/^(goblin|ogre|hillgiant)\|0\|(?!open)/; // hands the kit file already has better
const J=x=>x.map(v=>+v.toFixed(5));
// what a kit needs: its right hands by weapon, its left by what they do
function jobs(){const Gj=JSON.parse(fs.readFileSync(W+'/geo.json')),m=new Map(),L=(k,o)=>{if(!m.has(k))m.set(k,o);};
 for(const c of Gj){if(!LAB[c.kit])continue;const xb=c.wk==='xbow'||c.key.includes('xbow');if(xb)continue;const w=c.key.split(' ').slice(1).filter(x=>!/^(shield|tome|off)$/.test(x)).join(' ');
  if(c.side===0){L(c.kit+'|0|'+w,{kit:c.kit,side:0,w,c});if(c.shield&&!c.two)L(c.kit+'|1|shield',{kit:c.kit,side:1,mode:'shield',r:.012});if(c.two){const a=c.ax[0][0],hd=handle(c.weapon,c.g2.map((x,k)=>k<2?a[3+k]:x),unit(a.slice(0,3)));const q=[-.02,-.01,0,.01,.02].map(t=>hd.rad(t)).sort((x,y)=>x-y);L(c.kit+'|1|grip',{kit:c.kit,side:1,mode:'grip',r:q[2]||.012,w});}
   if(!c.shield&&!c.two&&!/tome|off/.test(c.key))L(c.kit+'|1|open',{kit:c.kit,side:1,mode:'open'});}
  else{const a=c.ax[0][1],hd=handle(c.weapon,a.slice(3),unit(a.slice(0,3)));L(c.kit+'|1|bow',{kit:c.kit,side:1,mode:'bow',r:Math.max(.01,Math.min(.018,hd.rad(.01)))});L(c.kit+'|0|open',{kit:c.kit,side:0,mode:'open'});}}
 return m;}
module.exports.jobs=jobs;
const run=j=>j.mode?left(j.kit,j.mode,j.r,j.side):solve(j.kit,0,j.c.ax[0][0],j.c.weapon);
module.exports.run=run;
if(require.main===module){const a=process.argv.slice(2);if(a[0]==='-w'){if(process.env.OV)for(const [k,v] of Object.entries(JSON.parse(process.env.OV)))Object.assign(require('./prep.js').OVR[k]=require('./prep.js').OVR[k]||{},v);const kits=a.slice(1),o={};for(const [k,j] of jobs()){if(!kits.includes(j.kit)||LEAVE.test(k))continue;const s=run(j);if(!s)continue;o[k]={mem:s.P.R.mem,W:s.P.R.W,out:s.out.map(J),shift:J(s.shift),c:s.c&&J(s.c),h:s.h&&!j.w?J(s.h):j.mode?J(s.h):undefined,r:j.r,mode:j.mode,g:s.g&&s.g.g,cost:s.g&&[s.g.G.cost,s.g.T.c,s.g.st],n:s.P.tr.pos.length/3,pw:s.P.pw};}
  process.stdout.write(JSON.stringify(o));}
 else{const kits=(a.length?a:Object.keys(LAB)),old=fs.existsSync(W+'/hands.json')&&a.length?JSON.parse(fs.readFileSync(W+'/hands.json')):{};let q=kits.slice(),n=0;for(const k in old)if(kits.includes(k.split('|')[0]))delete old[k];const go=()=>{const k=q.shift();if(!k)return;n++;cp.execFile('node',[__filename,'-w',k],{maxBuffer:1<<28,cwd:__dirname},(e,so,se)=>{if(e)console.log(k,se.slice(-800));else Object.assign(old,JSON.parse(so));n--;go();if(!n&&!q.length){fs.writeFileSync(W+'/hands.json',JSON.stringify(old));for(const k in old)console.log(k.padEnd(30),'g',old[k].g,'r',old[k].r&&old[k].r.toFixed(3),(old[k].cost||[]).map(x=>x.toFixed(2)).join(' '));}});};for(let i=0;i<10;i++)go();}}
