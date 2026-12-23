const kit=require('./kit.js');const AH=require('./hands3d.js'),U=AH._;
const ALL='kobold goblin orc gnoll hobgoblin bugbear ogre hillgiant sahuagin bandit soldier pirate piratecaptain duelist knight warlord king cultist cultpriest duergar stonegolem irongolem stonegiant dryad lizardfolk ushabti anubis frostgiant balor firegiant uwight uskel mummy deathknight'.split(' ');
const joints=K=>{const R=K.R,j={};for(const s of [-1,1]){const S=s<0?'R':'L',m=v=>[-s*v[0],v[1],v[2]];let p=[0,R.hipY,0];p=U.add(p,[0,R.waist,0]);const q=v=>p=U.add(p,m(v));p=U.add(p,[0,-R.waist,0]);
 p=U.add([0,R.hipY+0,0],m(R.sh));j['sh'+S]=p;p=U.add(p,m(R.el));j['el'+S]=p;p=U.add(p,m(R.wr));j['wr'+S]=p;p=U.add(p,m(R.tip));j['hand'+S]=p;}return j;};
const cen=(K,b)=>{let c=[0,0,0],w=0,lo=[9,9,9],hi=[-9,-9,-9];for(let v=0;v<K.pos.length/3;v++)for(let q=0;q<4;q++)if(K.si[v*4+q]===b&&K.sw[v*4+q]>200){const P=[K.pos[v*3],K.pos[v*3+1],K.pos[v*3+2]];c=U.add(c,P);w++;for(let a=0;a<3;a++){lo[a]=Math.min(lo[a],P[a]);hi[a]=Math.max(hi[a],P[a]);}}return {c:c.map(x=>+(x/w).toFixed(3)),lo:lo.map(x=>+x.toFixed(3)),hi:hi.map(x=>+x.toFixed(3))};};
module.exports={kit,AH,U,ALL,joints,cen};
if(require.main===module)for(const n of (process.argv[2]?process.argv.slice(2):ALL)){const K=kit(n),j=joints(K);console.log(n,'wrR',j.wrR.map(x=>x.toFixed(3)).join(),'tip',K.R.tip,JSON.stringify(cen(K,8)));}
