// where the bake's own files go (geo.json, hands.json, table.txt, sheets): none of it is kept in git
const p=process.env.HANDS_WORK||require('path').join(__dirname,'work');require('fs').mkdirSync(p,{recursive:true});module.exports=p.replace(/\\/g,'/');
