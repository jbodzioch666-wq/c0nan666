// RS-960: fourteen image-to-3D human kits (tools/mob3d), batch 4: bandit, pirate, pirate captain, soldier, knight, duelist, warlord, king,
// servant, maid, prisoner, jester, cultist and cult priest, each one skinned mesh on the humanoid rig (mobKit, HKIT) worn by every castle,
// road, sea and cult foe of its family: on the ground, no NaN or torn points through walk and attack poses, the portrait's own weapon in hand
// and shield on the arm, the head where the old figure's stood (0.61 x its old scale; the maid's 0.587); the family's colours by mobDye
// (one hue of cloth dyed, the face and bare arms kept: skipB), never mobSkin; a human a head over a goblin and a little under an orc
const FAM = { bandit:['bandit', 'thug', 'dune bandit', 'mercenary'], pirate:['sailor', 'pirate cutthroat', 'pirate gunner'], piratecaptain:['pirate captain'],
  soldier:['castle guard', 'man-at-arms', 'guard captain', 'veteran soldier', 'royal guard', 'castle warden', 'battle cleric'],
  knight:['knight', 'knight-sergeant', 'knight-captain', 'pretender knight', 'royal champion', 'high commander'], duelist:['duelist', 'champion duelist'],
  warlord:['warlord', 'warlord commander'], king:['king', 'the usurper king', 'castellan usurper'], servant:['castle servant', 'castle cook', 'castle page', 'castle steward'],
  maid:['castle maid'], prisoner:['castle prisoner'], jester:['jester'],
  cultist:['fanatic', 'cult acolyte', 'tide cultist', 'cult zealot', 'deep cultist', 'fanged initiate', 'cult inquisitor', 'mind-touched zealot'],
  cultpriest:['cult priest', 'cult high priest', 'star-touched prophet', 'high prophet of the abyss'] };
const OLD_SCALE = { thug:1.03, mercenary:1.01, 'pirate gunner':1.03, 'guard captain':1.02, 'royal guard':1.04, 'castle warden':1.02, knight:1.04, 'knight-sergeant':1.04,
  'knight-captain':1.06, 'pretender knight':1.1, 'royal champion':1.12, 'high commander':1.1, 'champion duelist':1.02, warlord:1.08, 'warlord commander':1.1,
  king:1.16, 'the usurper king':1.14, 'castellan usurper':1.14, 'castle servant':0.96, 'castle cook':0.98, 'castle page':0.9, 'castle steward':0.98,
  'castle prisoner':0.95, jester:0.9, 'cult high priest':1.04, 'star-touched prophet':1.04, 'high prophet of the abyss':1.1 };   /* (the old figures' HUM scales; the others 1) */
const oldHead = k=>k==='castle maid' ? 0.587 : 0.61*(OLD_SCALE[k] || 1);
module.exports = async page=>{ await page.evaluate(()=>mobkReady(Object.keys(MOBK_LIST))); const errs = [], cerr = []; page.on('pageerror', e=>errs.push(String(e).slice(0, 200))); page.on('console', m=>{ if (m.type()==='error' && /shader|program|WebGL/i.test(m.text())) cerr.push(m.text().slice(0, 300)); });
  const r = await page.evaluate(([FAM])=>{ const T = THREE, out = { K:{} }; goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing');
    const poses = [[1.3, 0, 0, 0], [0.37, 1, 0, 0], [1.2, 1, 0, 0], [1.3, 0, 1, 0], [1.3, 0, 0, 1], [2.0, 1, 0.5, 0.3]];
    for (const kit in FAM){ out.K[kit] = { kit:!!mobKit(kit) && !!MOBK_RIGS[kit] && typeof MOBK_PARTS[kit].skin==='object', grip:(MOBK_RIGS[kit].grip || []).length===3 };
      for (const kind of FAM[kit]){ const pt = MONSTER_PORTRAITS[kind], e = m3dInstance({}, pt), res = { kind, pt:!!pt, wantW:!!(pt && pt.o && pt.o.weapon), wantS:!!(pt && pt.o && pt.o.shield), skin:!!(pt && pt.o && pt.o.mobSkin) };
        const sk = []; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk') sk.push(q); }); res.sk = sk.length; const m = sk[0]; if (!m){ out[kind] = res; continue; }
        res.part = m.userData.part; res.bones = m.skeleton.bones.length; res.mobk = e.rig.mobk; res.geo = m.geometry; res.weapon = !!e.rig.weapon && !!e.rig.weapon.parent; res.shield = !!e.rig.shield;
        const P = m.geometry.attributes.position, I = m.geometry.index.array, v = new T.Vector3(); let nan = 0, worst = 0, low = Infinity;
        for (const [t, mv, wd, st] of poses){ m3dPoseHumanoid(e.rig, t, mv, wd, st, 0, e); e.holder.updateMatrixWorld(true); m.skeleton.update(); const Q = new Float32Array(P.count*3);
          for (let k=0;k<P.count;k++){ m.getVertexPosition(k, v); v.applyMatrix4(m.matrixWorld); if (!isFinite(v.x + v.y + v.z)) nan++; Q[k*3] = v.x; Q[k*3+1] = v.y; Q[k*3+2] = v.z; if (t===1.3 && !mv && !wd && !st) low = Math.min(low, v.y); }
          let bad = 0; const s = m.matrixWorld.getMaxScaleOnAxis();
          for (let i=0;i<I.length;i+=3) for (const [a, b] of [[I[i], I[i+1]], [I[i+1], I[i+2]], [I[i], I[i+2]]]){ const r0 = Math.hypot(P.getX(a)-P.getX(b), P.getY(a)-P.getY(b), P.getZ(a)-P.getZ(b))*s, r1 = Math.hypot(Q[a*3]-Q[b*3], Q[a*3+1]-Q[b*3+1], Q[a*3+2]-Q[b*3+2]); if (r1 > r0*4 && r1 > 0.01){ bad++; break; } }
          worst = Math.max(worst, bad/(I.length/3)); }
        res.nan = nan; res.stretch = +worst.toFixed(5); res.low = +low.toFixed(4);
        m3dPoseHumanoid(e.rig, 1.3, 0, 0, 0, 0, e); e.holder.updateMatrixWorld(true);
        if (e.rig.weapon){ const wp = new T.Vector3(), hp = new T.Vector3(); new T.Box3().setFromObject(e.rig.weapon).getCenter(wp); e.rig.arms[0].hand.getWorldPosition(hp); res.wpHand = +wp.distanceTo(hp).toFixed(3); e.rig.arms[1].hand.getWorldPosition(hp); res.wpHand = Math.min(res.wpHand, +wp.distanceTo(hp).toFixed(3)); }
        res.fold = +e.rig.arms[1].hand.rotation.z.toFixed(2);
        { const hp = new T.Vector3(); e.rig.head.getWorldPosition(hp); res.head = +hp.y.toFixed(3); }
        out[kind] = res; } }
    for (const kit in FAM){ const g = FAM[kit].map(k=>out[k].geo).filter(Boolean); out.K[kit].share = g.every(x=>x.attributes.position===g[0].attributes.position); }
    { /* (colours: the share of points of a kind, and the head's own colours (bone 2) left as the base portrait's) */ const frac = (geo, f)=>{ const c = geo.attributes.color.array; let n = 0; for (let k=0;k<c.length;k+=3) if (f(c[k], c[k+1], c[k+2])) n++; return +(n/(c.length/3)).toFixed(3); };
      const red = (r, g, b)=>r > g*1.6 && r > b*1.6, purple = (r, g, b)=>b > g*1.4 && r > g*1.4, teal = (r, g, b)=>g > r*1.4 && b > r*1.4, blue = (r, g, b)=>b > r*1.5 && b > g*1.1;
      out.col = { guardRed:frac(out['castle guard'].geo, red), royalRed:frac(out['royal guard'].geo, red), guardBlue:frac(out['castle guard'].geo, blue), royalBlue:frac(out['royal guard'].geo, blue),
        acolytePurple:frac(out['cult acolyte'].geo, purple), inquisitorPurple:frac(out['cult inquisitor'].geo, purple), tideTeal:frac(out['tide cultist'].geo, teal), zealotRed:frac(out['cult zealot'].geo, red),
        kingPurple:frac(out.king.geo, purple), usurperPurple:frac(out['the usurper king'].geo, purple), sergeantGreen:frac(out['knight'].geo, (r, g, b)=>g > r*1.3 && g > b*1.3), sgtGreen:frac(out['knight-sergeant'].geo, (r, g, b)=>g > r*1.3 && g > b*1.3) };
      const headDiff = (a, b)=>{ const A = out[a].geo, B = out[b].geo, ca = A.attributes.color.array, cb = B.attributes.color.array, si = A.attributes.skinIndex, sw = A.attributes.skinWeight; let n = 0, d = 0;
        for (let k=0;k<si.count;k++){ let t = 0; for (let c=0;c<4;c++) if (si.getComponent(k, c)===2) t += sw.getComponent(k, c); if (t < 0.8) continue; n++; d += Math.abs(ca[k*3] - cb[k*3]) + Math.abs(ca[k*3+1] - cb[k*3+1]) + Math.abs(ca[k*3+2] - cb[k*3+2]); } return +(d/Math.max(1, n)).toFixed(4); };
      out.faceKept = { usurper:headDiff('the usurper king', 'king'), castellan:headDiff('castellan usurper', 'king'), page:headDiff('castle page', 'castle servant'), steward:headDiff('castle steward', 'castle servant'), commander:headDiff('warlord commander', 'warlord') }; }
    for (const k in out) if (out[k] && out[k].geo) delete out[k].geo;
    { /* (game sizes, by name) */ const hd = k=>{ const e = m3dInstance({ nm:k }, MONSTER_PORTRAITS[k]); m3dPoseHumanoid(e.rig, 1.3, 0, 0, 0, 0, e); e.holder.updateMatrixWorld(true); const hp = new T.Vector3(); e.rig.head.getWorldPosition(hp); return +hp.y.toFixed(3); };
      out.game = {}; for (const k of ['goblin', 'orc', 'bandit', 'castle guard', 'knight', 'cult acolyte', 'castle maid']) out.game[k] = hd(k); }
    return out; }, [FAM]);
  console.log(JSON.stringify(r)); if (errs.length) throw new Error(errs.join(' | '));
  for (const kit in FAM){ const K = r.K[kit]; if (!K.kit) throw new Error(kit + ': no kit'); if (!K.share) throw new Error(kit + ': its portraits share one shape'); if (!K.grip) throw new Error(kit + ': the kit has its fist (rig.grip)');
    for (const kind of FAM[kit]){ const a = r[kind]; if (!a.pt) throw new Error(kind + ': a portrait');
      if (a.sk!==1 || a.part!=='mobk' || a.bones!==17 || a.mobk!==kit) throw new Error(kind + ': one skinned ' + kit + ' body on the rig ' + JSON.stringify(a));
      if (a.skin) throw new Error(kind + ': no mobSkin on a human');
      if (a.nan) throw new Error(kind + ': NaN points ' + a.nan);
      if (a.stretch > 0.002) throw new Error(kind + ': poses tear it ' + a.stretch);
      if (Math.abs(a.low) > 0.02) throw new Error(kind + ': the feet on the ground ' + a.low);
      if (a.wantW!==a.weapon) throw new Error(kind + ': keeps its own weapon (or none) ' + a.wantW + ' ' + a.weapon);
      if (a.weapon && !(a.wpHand < 0.3*Math.max(1, a.head/0.6))) throw new Error(kind + ': holds its weapon ' + a.wpHand);
      if (a.wantS!==a.shield) throw new Error(kind + ': keeps its own shield (or none) ' + a.wantS + ' ' + a.shield);
      if (a.shield && !(a.fold < -1)) throw new Error(kind + ': the shield hand folds behind the shield ' + a.fold);
      if (!a.shield && !(Math.abs(a.fold) < 0.01)) throw new Error(kind + ': no shield, the hand stays open ' + a.fold);
      const oh = oldHead(kind); if (!(Math.abs(a.head - oh) < oh*0.1)) throw new Error(kind + ': the head stands where the old one did ' + a.head + ' / ' + oh); } }
  for (const k of ['man-at-arms', 'guard captain', 'veteran soldier', 'knight-sergeant', 'royal champion', 'champion duelist']) if (!r[k].shield && ['man-at-arms', 'guard captain', 'veteran soldier', 'knight-sergeant'].includes(k)) throw new Error(k + ' keeps its shield');
  const C = r.col;
  if (!(C.royalRed > C.guardRed + 0.08) || !(C.guardBlue > C.royalBlue + 0.08)) throw new Error('the royal guard\'s tabard is red, the castle guard\'s blue ' + JSON.stringify(C));
  if (!(C.acolytePurple > C.inquisitorPurple + 0.15) || !(C.tideTeal > 0.15) || !(C.zealotRed > 0.15)) throw new Error('the cultists\' robes dyed ' + JSON.stringify(C));
  if (!(C.usurperPurple > C.kingPurple + 0.08)) throw new Error('the usurper king\'s robe is purple ' + JSON.stringify(C));
  if (!(C.sgtGreen > C.sergeantGreen + 0.05)) throw new Error('the knight-sergeant\'s surcoat is green ' + JSON.stringify(C));
  for (const k in r.faceKept) if (!(r.faceKept[k] < 0.02)) throw new Error(k + ': the dye leaves the face alone ' + JSON.stringify(r.faceKept));
  /* (the face textures: every kit but the knight's carries one (R.face), its body the faceUv/faceW coordinates and its material the face shader
     (userData.face), the crop decoded and drawn; every portrait of a family shares the kit's one texture; an older kit (the goblin) has none of it
     and its old shader; a kit whose face string is broken still builds, its face its colours) */
  const maidJs = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'models', 'maid.js'), 'utf8').replace("mobkLoaded('maid',", "mobkLoaded('zzbroken',").replace(/"face":"[^"]*"/, '"face":"bm90IGEgcGljdHVyZQ=="');
  const F = await page.evaluate(async ([FAM, maidJs])=>{ const T = THREE, out = {}; const cv = document.createElement('canvas'); cv.width = cv.height = 128; const R = new T.WebGLRenderer({ canvas:cv }); const sc = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, 0.01, 50); cam.position.set(0, 1, 4); cam.lookAt(0, 1, 0); sc.add(new T.HemisphereLight(0xffffff, 0x444444, 1));
    const mat = e=>{ let m = null; e.holder.traverse(q=>{ if (q.isSkinnedMesh && q.userData.part==='mobk' && !m) m = q; }); return m; };
    for (const kit in FAM){ const o = out[kit] = { face:typeof MOBK_RIGS[kit].face==='string', fams:[] };
      for (const kind of FAM[kit]){ const e = m3dInstance({}, MONSTER_PORTRAITS[kind]), m = mat(e); sc.add(e.holder);
        o.fams.push({ kind, uf:m.material.userData.face || null, fuv:!!m.geometry.attributes.faceUv, fuvO:m.geometry.attributes.faceUv || null, key:m.material.customProgramCacheKey() }); }
      if (o.face){ for (let w=0;w<200 && !MOBK_FACE[kit].on.value;w++) await new Promise(r=>setTimeout(r, 20)); o.on = MOBK_FACE[kit].on.value; o.img = !!(MOBK_FACE[kit].map.value.image && MOBK_FACE[kit].map.value.image.width); o.w = o.img ? MOBK_FACE[kit].map.value.image.width : 0; o.aniso = MOBK_FACE[kit].map.value.anisotropy; o.srgb = MOBK_FACE[kit].map.value.colorSpace===T.SRGBColorSpace; }
      R.render(sc, cam); while (sc.children.length > 2) sc.remove(sc.children[2]);
      o.shareUv = o.fams.every(f=>f.fuvO===o.fams[0].fuvO); o.shareFace = o.fams.every(f=>f.uf===o.fams[0].uf); for (const f of o.fams) delete f.fuvO; }
    { const e = m3dInstance({}, MONSTER_PORTRAITS.goblin), m = mat(e); out.goblin = { attrs:Object.keys(m.geometry.attributes).sort().join(','), uf:m.material.userData.face || null, key:m.material.customProgramCacheKey(), face:'face' in MOBK_RIGS.goblin }; }
    { (0, eval)(maidJs); const K = mobKit('zzbroken'); const e = m3dInstance({}, HUM(HKIT('zzbroken', {}), 1)), m = mat(e); sc.add(e.holder); R.render(sc, cam); await new Promise(r=>setTimeout(r, 600));
      out.broken = { kit:!!K, body:!!m, uf:m && m.material.userData.face, on:MOBK_FACE.zzbroken ? MOBK_FACE.zzbroken.on.value : null }; R.render(sc, cam); }
    out.programs = R.info.programs.length; R.dispose(); return out; }, [FAM, maidJs]);
  console.log(JSON.stringify(F)); if (cerr.length) throw new Error('shader errors: ' + cerr.join(' | ')); if (errs.length) throw new Error(errs.join(' | '));
  for (const kit in FAM){ const o = F[kit], want = kit!=='knight' && kit!=='jester' && kit!=='cultist';   /* RS-976: the jester and the cultist paint their heads in the mesh's own colours, no face texture */
    if (o.face!==want) throw new Error(kit + (want ? ': has a face texture' : ': no face texture (a visor)'));
    if (!o.shareUv || !o.shareFace) throw new Error(kit + ': its portraits share one face ' + JSON.stringify(o));
    for (const f of o.fams){ if (want && (f.uf!==kit || !f.fuv || f.key!=='m3drimskinface')) throw new Error(f.kind + ': drawn with its face ' + JSON.stringify(f)); if (!want && (f.uf || f.fuv)) throw new Error(f.kind + ': no face texture ' + JSON.stringify(f)); }
    if (want && !(o.on===1 && o.img && o.w===256 && o.aniso===8 && o.srgb)) throw new Error(kit + ': the face decoded, 256 px, sRGB, anisotropic ' + JSON.stringify(o)); }
  if (F.goblin.uf || F.goblin.face || /face/.test(F.goblin.attrs) || F.goblin.key!=='m3drimskin') throw new Error('an older kit (the goblin) is drawn as before ' + JSON.stringify(F.goblin));
  if (!F.broken.kit || !F.broken.body || F.broken.on!==0) throw new Error('a kit whose face will not decode still builds, its face its colours ' + JSON.stringify(F.broken));
  const g = r.game; for (const k of ['bandit', 'castle guard', 'knight', 'cult acolyte', 'castle maid']){ if (!(g[k] > g.goblin*1.25)) throw new Error(k + ' a head over the goblin ' + JSON.stringify(g)); if (!(g[k] < g.orc*1.12)) throw new Error(k + ' about an orc\'s height or less ' + JSON.stringify(g)); }
};
