// RS-989: the kit monsters' two-handed blows, after RS-988.
//  - cleave2: a broad figure's fists passed behind its body's front as the greatsword came down (usurper king and castellan usurper 0.092 of the height, iron golem
//    0.079, death knight and the Barrows brothers 0.062, frost giant warlord 0.019). m3dKitClear turns the trunk and the weapon about the upright through the weapon's
//    tip until fists, hilt and blade are before the body: 0 now, with the tip at the hit where RS-988 had it.
//  - chop2: the top of the wind-up is given outright for kit monsters (M3D_KITW, m3dKitWind): the weapon hand before its own shoulder, the haft back over it. The
//    goblin warlord's fist was 0.067 from the middle of its head (now 0.165); the off forearm crossed the face (least forearm-to-head-middle distance 0.022 to 0.11
//    for the orc, frost giant, lizardfolk chieftain, warlord, goblin warlord; now 0.118 to 0.184).
//  - every blow lands where it did: the weapon's tip at the hit, case by case, against RS-988's numbers (HIT988).
// The dead cape (item 1 of RS-989) is checked in rs976, over 24 falls a figure. Numbers by the zchop2 probe (t_zchop2.run); ZSHOT there for pictures.
const chop = require('./t_zchop2');
const HIT988 = {"Human greataxe": [0.803, 0.414], "Dwarf greataxe": [0.862, 0.378], "Halfling greataxe": [0.884, 0.362], "Gnome greataxe": [0.853, 0.382], "Wood Elf greataxe": [0.792, 0.353], "High Elf greataxe": [0.805, 0.412], "Half-Orc greataxe": [0.798, 0.335], "Dragonborn greataxe": [0.8, 0.417], "Tiefling greataxe": [0.803, 0.414], "Human heavy greataxe": [0.799, 0.418], "Dwarf heavy greataxe": [0.857, 0.383], "Human halberd": [0.936, 0.386], "Dwarf halberd": [1.007, 0.347], "Dragonborn halberd": [0.934, 0.388], "Human greatsword": [0.7, 0.288], "Dwarf greatsword": [0.716, 0.256], "Dragonborn greatsword": [0.691, 0.293], "Human spear": [1.011, 0.613], "Dwarf spear": [1.083, 0.598], "Dragonborn spear": [1.008, 0.616], "Human staff": [0.245, 1.083], "Dwarf staff": [0.213, 1.12], "Dragonborn staff": [0.235, 1.088], "orc": [0.692, 0.483], "orc warlord": [0.692, 0.483], "goblin warlord": [0.679, 0.459], "warlord": [0.73, 0.481], "lizardfolk chieftain": [0.62, 0.493], "frost giant": [0.738, 0.507], "orc champion": [0.692, 0.483], "orc overlord": [0.692, 0.483], "warlord commander": [0.73, 0.481], "frost giant jarl": [0.738, 0.507], "castellan's blade": [0.593, 0.396], "royal champion": [0.593, 0.396], "the usurper king": [0.484, 0.382], "castellan usurper": [0.484, 0.382], "king's champion": [0.593, 0.396], "iron golem": [0.498, 0.32], "tomb colossus": [0.597, 0.359], "frost giant warlord": [0.561, 0.405], "kobold": [0.973, 0.582], "gnoll": [0.899, 0.632], "merfolk raider": [0.879, 0.599], "merrow": [0.879, 0.599], "sahuagin raider": [0.879, 0.599], "castle guard": [0.831, 0.671], "royal guard": [0.831, 0.671], "castle warden": [0.831, 0.671], "tide cultist": [0.916, 0.643], "deep one elder": [0.879, 0.599], "lizardfolk": [0.801, 0.677], "ushabti": [0.9, 0.686], "anubis warden": [0.833, 0.65], "death knight": [0.571, 0.427], "dharok": [0.571, 0.427], "guthan": [0.571, 0.427], "verac": [0.571, 0.427], "torag": [0.571, 0.427]};
const CLEAVE = ['the usurper king', 'castellan usurper', 'iron golem', 'frost giant warlord', 'death knight', 'dharok', 'guthan', 'verac', 'torag', 'royal champion', "castellan's blade", "king's champion", 'tomb colossus'];
const CHOP = { orc:0.22, 'orc warlord':0.22, 'orc champion':0.22, 'orc overlord':0.22, 'goblin warlord':0.15, warlord:0.19, 'warlord commander':0.19, 'lizardfolk chieftain':0.21, 'frost giant':0.26, 'frost giant jarl':0.26 };
module.exports = async page=>{ page.setDefaultTimeout(0); const r = await chop.run(page, {}), F = [];
  for (const nm of CLEAVE){ const q = r[nm]; if (!q){ F.push('no case ' + nm); continue; }
    console.log(nm.padEnd(22), 'cleave2 fist behind the front', q.fist, 'hilt or blade', q.shaft, 'off-hand gap', q.gap, 'most turn in 1% of the clip', q.turn, 'at', q.turnAt);
    if (!(q.fist <= 0.001)) F.push(nm + ': fists before the body through the cleave: ' + q.fist + ' at ' + q.fistAt);
    if (!(q.shaft <= 0.01)) F.push(nm + ': hilt and blade before the body through the cleave: ' + q.shaft);
    if (!(q.gap <= 0.005)) F.push(nm + ': off hand on the grip: ' + q.gap);
    if (!(q.turn <= 0.63)) F.push(nm + ': no joint jumps (0.63 rad in 1% of the clip): ' + q.turn + ' at ' + q.turnAt); }
  for (const nm in CHOP){ const q = r[nm]; if (!q){ F.push('no case ' + nm); continue; }
    console.log(nm.padEnd(22), 'chop2 fist from the head', q.headGap, 'forearm from the head', q.armGap, 'wind-up fist/haft behind the front', q.fistW, q.shaftW, 'gap', q.gap, 'turn', q.turn);
    if (!(q.headGap >= CHOP[nm])) F.push(nm + ': fist clear of the head in the wind-up: ' + q.headGap + ' (limit ' + CHOP[nm] + ')');
    if (!(q.armGap >= 0.1)) F.push(nm + ': forearms clear of the face in the wind-up: ' + q.armGap);
    if (!(q.fistW <= 0.001 && q.shaftW <= 0.01)) F.push(nm + ': fist and haft before the body in the wind-up: ' + q.fistW + ' ' + q.shaftW);
    if (!(q.gap <= 0.005)) F.push(nm + ': off hand on the haft: ' + q.gap);
    if (!(q.turn <= 0.63)) F.push(nm + ': no joint jumps: ' + q.turn + ' at ' + q.turnAt); }
  let n = 0; for (const nm in HIT988){ const q = r[nm]; if (!q || !q.tipHit){ F.push('no case ' + nm); continue; } n++; const h = HIT988[nm];
    if (!(Math.abs(q.tipHit[0] - h[0]) <= 0.002 && Math.abs(q.tipHit[1] - h[1]) <= 0.002)) F.push(nm + ': the blow lands where it did: ' + q.tipHit + ' (RS-988 ' + h + ')'); }
  console.log(n + ' blows land where they did in RS-988');
  if (F.length) throw new Error(F.join('; ')); };
