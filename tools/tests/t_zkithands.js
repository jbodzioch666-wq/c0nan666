// probe (RS-991): the hands of every kit monster that holds something, close up. Every portrait that wears an image-to-3D kit and holds a weapon or a shield, one figure
// for each kit and held thing, standing at guard: the figure from the front, then each hand from its own side, from the front and from the inside.
//   ZSHOT=<dir> writes sheets there (<ZNAME or hands>_<n>.png); ZONLY=orc,goblin those kits only; ZALL=1 the bare-handed ones too
const fs = require('fs'), path = require('path'), shotlib = require('./shotlib');
/* in the page: the cases, [{ key, kit, nm, wk, shield }] */
const cases = page=>page.evaluate(async all=>{ await mobkReady(Object.keys(MOBK_LIST)); const UD = ['skeleton', 'skeletal warrior', 'skeletal knight', 'skeleton warrior', 'skeleton archer', 'skeleton mage', 'skeleton champion', 'zombie', 'ghoul', 'wight', 'revenant', 'barrow wight', 'mummy', 'mummy lord', 'royal mummy', 'mummy pharaoh', 'death knight', 'vampire spawn', 'vampyre'];
  const out = [], seen = new Set(), names = Object.keys(MONSTER_PORTRAITS).map(nm=>[nm, 0]).concat(UD.concat(['dharok', 'guthan', 'verac', 'torag']).map(nm=>[nm, 1]));
  for (const [nm, ud] of names){ let pt = null; try{ pt = m3dPortrait(ud ? { nm, undead:true } : { nm }); if (pt && pt.paint!==mpHumanoid) pt = m3dFromUndead(pt) || pt; }catch(e){} const o = pt && pt.paint===mpHumanoid && pt.o; if (!o || !o.mobk || o.kitNeck) continue;
    const wk = o.weapon && o.weapon!=='claws' ? o.weapon : '', key = [o.mobk, wk, o.weaponBasis || '', o.weaponScale || 1, o.shield ? 'shield' : '', o.tome ? 'tome' : '', o.offWeapon ? 'off' : ''].filter(Boolean).join(' '); if (seen.has(key) || (!all && !wk && !o.shield)) continue; seen.add(key); out.push({ key, kit:o.mobk, nm, ud, wk, shield:!!o.shield }); }
  return out; }, !!process.env.ZALL);
module.exports = async page=>{ page.setDefaultTimeout(0); await shotlib.install(page); const only = (process.env.ZONLY || '').split(',').filter(Boolean), dir = process.env.ZSHOT, L = (await cases(page)).filter(c=>!only.length || only.includes(c.kit));
  console.log(L.length, 'figures,', new Set(L.map(c=>c.kit)).size, 'kits'); await page.evaluate(n=>mobkReady(n), [...new Set(L.map(c=>c.kit))]); 
  if (process.env.ZGEO) await page.evaluate(()=>{ for (const n in MOBK_LIST) MOBK_HD.ok[n] = null; });   /* (the weapons where the kits hold them before any hand is closed) */
  if (process.env.ZGEO) fs.writeFileSync(process.env.ZGEO, JSON.stringify(await page.evaluate(cs=>cs.map(c=>{ const T = THREE, m = c.ud ? { nm:c.nm, undead:true } : { nm:c.nm }, e = m3dInstance(m, m3dPortrait(m)), r = e.rig, h = e.holder; new T.Scene().add(h); const v = new T.Vector3(), w = new T.Vector3(), f = x=>+x.toFixed(5), out = Object.assign({ hands:[0, 1].map(k=>r.skf.skeleton.boneInverses[k ? 14 : 8].toArray().map(f)), scale:h.getWorldScale(v).x, bw:r.bw || 1, two:!!r.grip2, ax:[], g2:null }, c);
      const held = r.weapon, side = r.bowLeft ? 1 : 0, pose = (wind, strike, mv)=>{ m3dPoseHumanoid(r, 1, mv || 0, wind, strike, 0, e); h.updateMatrixWorld(true); };
      const geo = (o, H)=>{ const inv = new T.Matrix4().copy(H.matrixWorld).invert(), P = []; o.traverse(q=>{ if (!q.isMesh || !q.visible || !q.geometry || !q.geometry.attributes.position) return; const g = q.geometry, p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count; for (let i=0;i<n;i++){ v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(q.matrixWorld).applyMatrix4(inv); P.push(f(v.x), f(v.y), f(v.z)); } }); return P; };
      const dir = H=>{ if (!held) return null; const a = held.localToWorld(w.set(0, 0, 0)).clone(), b = held.localToWorld(w.set(0, 1, 0)).clone(); H.worldToLocal(a); H.worldToLocal(b); return b.sub(a).normalize().toArray().map(f).concat(a.toArray().map(f)); };
      pose(0, 0); if (held){ out.weapon = geo(held, r.arms[side].hand); out.side = side; } if (r.g2) out.g2 = r.g2.toArray();
      for (let i=0;i<=24;i++){ const C = m3dAtkCurve(i/24); e.fol = C.fol; pose(C.wind, C.strike); out.ax.push([dir(r.arms[0].hand), dir(r.arms[1].hand)]); } e.fol = 0; pose(0, 0, 1); out.walk = [dir(r.arms[0].hand), dir(r.arms[1].hand)];
      return out; }), L)));
  if (!dir) return; fs.mkdirSync(dir, { recursive:true });
  const per = +(process.env.ZPER || 7); for (let i=0;i<L.length;i+=per){ const url = await page.evaluate(async cs=>{ const T = THREE, W = 210, H = 240, cv = document.createElement('canvas'), x = cv.getContext('2d'); cv.width = W*7; cv.height = H*cs.length; x.font = '13px sans-serif';
      for (let j=0;j<cs.length;j++){ const c = cs[j], m = c.ud ? { nm:c.nm, undead:true } : { nm:c.nm }, e = m3dInstance(m, m3dPortrait(m)), r = e.rig, h = e.holder; new T.Scene().add(h); m3dPoseHumanoid(r, 1, 0, 0, 0, 0, e); h.updateMatrixWorld(true);
        const s = r.arms[0].hand.getWorldScale(new T.Vector3()).x, hd = r.head.getWorldPosition(new T.Vector3()).y, im = __shot(h, { yaws:[-0.5], w:W, h:H, span:hd*1.5, focus:new T.Vector3(0, hd*0.55, 0) }), rig = MOBK_RIGS[c.kit];
        for (const k of [0, 1]){ const A = r.arms[k], f = A.hand.localToWorld(new T.Vector3(0, -0.05, 0.01)), sd = A.s; im.push(...__shot(h, { yaws:[sd*1.5708, 0, -sd*1.2], w:W, h:H, span:0.27*s, fov:9, pitch:0.15, focus:f })); }
        for (let q=0;q<im.length;q++){ const g = new Image(); g.src = im[q]; await g.decode(); x.drawImage(g, q*W, j*H); } x.fillStyle = '#fff'; x.fillText(c.key + ' (' + c.nm + ')', 4, j*H + 14); }
      return cv.toDataURL('image/png'); }, L.slice(i, i + per));
    const f = path.join(dir, (process.env.ZNAME || 'hands') + '_' + (i/per) + '.png'); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); console.log(f, L.slice(i, i + per).map(c=>c.key).join(' | ')); } };
module.exports.cases = cases;
