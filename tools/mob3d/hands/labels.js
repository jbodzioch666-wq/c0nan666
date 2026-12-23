// which of the found tips are the thumb (first) and the fingers (index to little), read off the sheets (cand_*.png), as [right, left]
const L=`kobold 1:0,3,4 1:0,3,4
goblin 0:1,2,3 0:1,2,3
orc 0:1,2,3,4 0:1,2,3,5
gnoll 0:1,3,4 1:0,4,6
hobgoblin 0:2,3,6,7 0:2,3,4
bugbear 1:0,2,3 1:0,3,4
ogre 0:2,3,4,5 1:3,4,5,6
hillgiant 0:1,3,5,6 0:1,2,3,4
sahuagin 0:1,2,3,4 0:1,2,3,4
bandit 0:1,2,3,4 0:2,3
soldier 0:1,2,3,4 1:0,2,3,4
pirate 0:1,2,3,4 0:1,2,3,4
piratecaptain 0:1,2 0:1,2,3
duelist 0:1,3 0:1
knight 0:1,2,3 0:1,2,3
warlord 0:1,3,4,6 0:1,3,4,5
king 0:1,2,4,5 0:1,2,3,4
cultist 1:0,2,3,4 1:0,2,3,4
cultpriest 0:1,2,3,4 0:1,2,3,4
duergar 0:1,2,3 0:1,3,4
irongolem 0:1,2,3 0:1,2,4
stonegiant 0:1,2,3 0:1,2,3
dryad 0:1,3,4 0:1,2
lizardfolk 1:0,2,4,5 0:1,2,3,4
ushabti 1:0,2,3 1:0,2,3
anubis 1:0,2,3,4 2:0,3,4,5
frostgiant 0:1,2,3,4 0:1,2,3,4
balor 0:1,2,3,4 0:1,3,5,6
firegiant 0:1,2,3 0:1,3,4
uwight 1:0,2,3,4 1:0,2,3
uskel 0:1,2,3,4 0:1,2,3,4
mummy 0:1,2,3,4 0:1,2,3,4
deathknight 0:1,2 0:1`;
module.exports=Object.fromEntries(L.split('\n').map(l=>{const[n,...h]=l.split(' ');return[n,h.map(x=>{const[t,f]=x.split(':');return{t:+t,f:f.split(',').map(Number)};})];}));
