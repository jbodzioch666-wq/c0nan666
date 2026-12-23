// a kit with its hands open, as they were before rig.py curled them (open.json, made by open_make.js), or as they are where nothing is kept
const {kit}=require('./read.js'),O=JSON.parse(require('fs').readFileSync(__dirname+'/open.json'));
module.exports=n=>{const K=kit(n),o=O[n];if(!K.R.grip)return{K,pos:K.pos,ok:1,note:'no curl'};if(!o)return{K,note:'no open hands kept'};const pos=K.pos.slice();let v=0;o.v.forEach((s,i)=>{v+=s;for(let k=0;k<3;k++)pos[v*3+k]+=o.d[i*3+k]*1e-5;});return{K,pos,ok:1};};
