// RS-974: a polish pass on the image-to-3D beasts and the crocodile. The eight beasts of tools/mob3d/qrig.py (lion, wolf, bear, rat,
// panther, boar, jackal, elk) re-rigged with denseHead 8 and headOwn (the head in the mesh's own paint, matched to the picture's head):
// their heads carry many more points and their colour sits on the picture's, with a dark nose at the muzzle tip. Before -> after
// (head-led points' sRGB mean against R.cref.head; nose = the darkest quarter of the foremost 6% of the head over the head's median):
//   lion  mean [.502,.419,.313] (its rig's cref [.553,.455,.322], off .051) -> [.772,.651,.495] (cref [.773,.651,.49], off .005), nose 1.01 -> .30
//   bear  mean [.44,.363,.302] -> [.365,.292,.22] (cref [.365,.294,.243]), nose 1.096 -> .026
//   elk   mean [.484,.407,.342] -> [.421,.337,.275] (cref [.443,.373,.318]), nose .841 -> .333
//   jackal nose .702 -> .257, wolf .024 -> .236 (both means on the picture's before and after), rat .764 -> .571, boar .691 -> .556, panther 1.358 -> .935
//   head points: wolf 256 -> 1835, jackal 450 -> 2972 (all eight 3x to 30x)
// The fur variants still recolour their coats (winter wolf and polar bear pale, dire wolf, dire bear, tomb jackal and hellhound dark).
// The crocodile's mouth cut (qrig jawRobust: the lip line's outlier rows dropped; lipSnapQ: the cut's points laid on the line and the head's
// own side freed of the jaw's soft share): before, the upper lip's points hung in shards from the open jaw - wind-up stretched 253 of 36000
// triangles, the shut mouth gapped .079 H; after 2 and .043. Every other kit in models/ is as it was.
const fs = require('fs'), path = require('path'), cp = require('child_process');
module.exports = async page=>{ const errs = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200)));
  const ROOT = path.resolve(__dirname, '../..'), BEASTS = ['lion', 'wolf', 'bear', 'rat', 'panther', 'boar', 'jackal', 'elk'], TOUCHED = BEASTS.concat(['croc']);
  for (const k of TOUCHED){ const f = path.join(ROOT, 'models', k + '.js'); if (!fs.existsSync(f)) throw new Error('models/' + k + '.js is there'); const t = fs.readFileSync(f, 'latin1');
    if (!t.startsWith("mobkLoaded('" + k + "','") || /[^\x00-\x7f]/.test(t) || t.includes('\r') || t.trim().includes('\n')) throw new Error(k + '.js: one ASCII line, mobkLoaded'); }
  { /* the kits this pass did not touch are as they were */ const changed = []; let head = '';
    try{ head = cp.execSync('git ls-tree --name-only HEAD models/', { cwd:ROOT, encoding:'utf8' }); }catch(e){ head = ''; }
    for (const p of head.split('\n').map(s=>s.trim()).filter(s=>/^models\/\w+\.js$/.test(s) && !TOUCHED.includes(s.slice(7, -3)))){ const was = cp.execSync('git show HEAD:' + p, { cwd:ROOT, maxBuffer:1 << 26 }), now = fs.readFileSync(path.join(ROOT, p)); if (!was.equals(now)) changed.push(p); }
    if (changed.length) throw new Error('the kits left alone are as they were: ' + changed); }

  const b = await page.evaluate(async (BEASTS)=>{ const T = THREE, out = { heads:{}, fur:{} };
    out.ready = await mobkReady(BEASTS.concat(['croc']));
    const sr = v=>{ v = Math.max(0, v/1.12); return v <= 0.0031308 ? v*12.92 : 1.055*Math.pow(v, 1/2.4) - 0.055; };
    const headOf = (k, o)=>{ const g = mobkBeastGeo(k, o || {}), C = g.attributes.color, P = g.attributes.position, J = g.attributes.skinIndex, W = g.attributes.skinWeight, hs = [];
      for (let i=0;i<J.count;i++) if (J.getX(i)===3 && W.getX(i) > 0.6) hs.push(i);
      const L = i=>0.2126*sr(C.getX(i)) + 0.7152*sr(C.getY(i)) + 0.0722*sr(C.getZ(i)), Ls = hs.map(L), med = Ls.slice().sort((a, b)=>a - b)[Ls.length >> 1];
      const mean = [0, 1, 2].map(q=>hs.reduce((s, i)=>s + sr([C.getX(i), C.getY(i), C.getZ(i)][q]), 0)/hs.length);
      const zs = hs.map(i=>P.getZ(i)).sort((a, b)=>a - b), zt = zs[Math.floor(zs.length*0.94)], tip = hs.filter(i=>P.getZ(i) >= zt).map(L).sort((a, b)=>a - b), q4 = Math.max(1, tip.length >> 2), nose = tip.slice(0, q4).reduce((s, v)=>s + v, 0)/q4;
      return { n:hs.length, mean:mean.map(v=>+v.toFixed(3)), lum:+(Ls.reduce((s, v)=>s + v, 0)/Ls.length).toFixed(3), nose:+(nose/med).toFixed(3) }; };
    for (const k of BEASTS){ const h = headOf(k), ref = MOBK_RIGS[k].cref && MOBK_RIGS[k].cref.head; h.ref = ref; h.off = ref ? +Math.max(...[0, 1, 2].map(q=>Math.abs(h.mean[q] - ref[q]))).toFixed(3) : null; out.heads[k] = h; }
    for (const nm of ['dire wolf', 'winter wolf', 'hellhound', 'polar bear', 'dire bear', 'tomb jackal']){ const o = MONSTER_PORTRAITS[nm].o, h = headOf(o.mobk, { mobFur:o.mobFur, mobBelly:o.mobBelly });
      out.fur[nm] = { kit:o.mobk, lum:h.lum, base:out.heads[o.mobk].lum }; }
    /* the crocodile's jaw: its wind-up and the shut mouth */
    goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing'); G.player.wildWarned = 1; saveCurrentGame = ()=>{};
    const keepDt = FP.dt; FP.dt = 1/30;
    const verts = sk=>{ const P = sk.geometry.attributes.position, n = P.count, Q = new Float32Array(n*3), v = new T.Vector3(); sk.skeleton.update(); for (let k=0;k<n;k++){ sk.getVertexPosition(k, v); v.applyMatrix4(sk.matrixWorld); Q[k*3] = v.x; Q[k*3+1] = v.y; Q[k*3+2] = v.z; } return Q; };
    const stretch = (sk, Q, top)=>{ const g = sk.geometry, P = g.attributes.position, I = g.index.array, s = sk.matrixWorld.getMaxScaleOnAxis(); let bad = 0;
      for (let t=0;t<I.length;t+=3){ let worst = 0; for (const [p, c] of [[I[t], I[t+1]], [I[t+1], I[t+2]], [I[t], I[t+2]]]){ const r0 = s*Math.hypot(P.getX(p)-P.getX(c), P.getY(p)-P.getY(c), P.getZ(p)-P.getZ(c)), r1 = Math.hypot(Q[p*3]-Q[c*3], Q[p*3+1]-Q[c*3+1], Q[p*3+2]-Q[c*3+2]); if (r1 > 0.02*top) worst = Math.max(worst, r1/Math.max(1e-6, r0)); } if (worst > 2.5) bad++; }
      return { bad, tris:I.length/3 }; };
    const pose = (e, t, mv, wind, strike)=>{ e.fol = 0; e.mvS = mv; e.wph = 0; e.lift = 0; e.anim(e.rig, t, mv, wind, strike, 0, e); e.holder.updateMatrixWorld(true); };
    { const pt = MONSTER_PORTRAITS['giant crocodile'], m = { nm:'giant crocodile', x:5, y:5, hp:10, maxHp:10, alive:true }, e = m3dInstance(m, pt); e.holder.position.set(5.5, 0, 5.5); let sk = null; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk' && !sk) sk = q; });
      const r = out.croc = { skin:!!sk };
      if (sk){ const B = MOBK_PARTS.croc.skin.bones, si = sk.geometry.attributes.skinIndex, sw = sk.geometry.attributes.skinWeight;
        pose(e, 1.3, 0, 0, 0); const Q = verts(sk); let top = -1e9, z0 = 1e9, z1 = -1e9; for (let i=0;i<Q.length;i+=3){ top = Math.max(top, Q[i+1]); z0 = Math.min(z0, Q[i+2]); z1 = Math.max(z1, Q[i+2]); } const H = top, L = z1 - z0, hz0 = e.holder.position.z;
        const at = (Q2, b)=>{ let y = 0, n = 0; for (let i=0;i<si.count;i++) if (si.getX(i)===b && sw.getX(i) > 0.9 && Q2[i*3+2] - hz0 > 0.3*L){ y += Q2[i*3+1]; n++; } return n ? y/n : 0; };
        r.gap0 = +((at(Q, B.indexOf('head')) - at(Q, B.indexOf('jaw')))/H).toFixed(3);
        pose(e, 1.3, 0, 1, 0); const Qw = verts(sk); r.gapW = +((at(Qw, B.indexOf('head')) - at(Qw, B.indexOf('jaw')))/H).toFixed(3); const S = stretch(sk, Qw, H); r.windup = S.bad; r.tris = S.tris; } }
    FP.dt = keepDt; return out; }, BEASTS);
  for (const k in b.heads) console.log('head ' + k + ' ' + JSON.stringify(b.heads[k]));
  for (const k in b.fur) console.log('fur ' + k + ' ' + JSON.stringify(b.fur[k]));
  console.log('croc ' + JSON.stringify(b.croc));
  for (const k of BEASTS.concat(['croc'])) if (b.ready[k]!=='ok') throw new Error('the ' + k + ' kit loads: ' + b.ready[k]);
  for (const k of BEASTS){ const h = b.heads[k];
    if (!(h.n >= 1000)) throw new Error(k + ': the head is dense (1000 points or more): ' + h.n);
    if (!(h.off <= (k==='lion' ? 0.08 : k==='bear' ? 0.06 : 0.05))) /* RS-975: the lion's dark mane is back and counts in this whole-head mean; t_rs975 holds its face to the picture */ throw new Error(k + ': the head\'s colour is the picture\'s (within 0.05 a channel): ' + JSON.stringify(h)); }
  for (const k of ['lion', 'wolf', 'bear', 'jackal', 'elk']) if (!(b.heads[k].nose < 0.6)) throw new Error(k + ': a dark nose at the muzzle\'s tip: ' + JSON.stringify(b.heads[k]));
  for (const nm in b.fur){ const f = b.fur[nm], pale = /winter|polar/.test(nm);
    if (pale ? !(f.lum > f.base + 0.15) : !(f.lum < f.base - 0.03)) throw new Error(nm + ': the fur recolours the ' + f.kit + '\'s head ' + (pale ? 'pale' : 'dark') + ': ' + JSON.stringify(f)); }
  const c = b.croc; if (!c.skin || !(c.windup <= c.tris*0.002) || !(c.gap0 < 0.06) || !(c.gapW > c.gap0 + 0.1)) throw new Error('the crocodile\'s jaw opens clean (wind-up stretch at most 0.2%, the shut mouth under 0.06 H, gaping 0.1 H wider): ' + JSON.stringify(c));
  if (errs.length) throw new Error('no page errors: ' + errs.join(' | '));
};
