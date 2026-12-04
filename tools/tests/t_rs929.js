// RS-929: the King Black Dragon from the Blender model - three heads, each with its own eyes, a crowned middle one that breathes,
// necks, tail, wings, jaws and legs that move, every piece decoded whole
module.exports = async page=>{
  await page.evaluate(()=>{ M3D_SKIN = false; if (M3D.tpl) M3D.tpl.clear(); });
  const r = await page.evaluate(()=>{ const e = m3dInstance({ nm:'king black dragon' }, m3dPortrait({ nm:'king black dragon' })), g = e.rig, out = { drk:g.drk, heads:g.necks.length, legs:g.legs.length, wings:g.wings.length, tail:g.tailJ.length, bad:0, tris:0, eyes:[] };
    e.holder.traverse(x=>{ if (!x.isMesh) return; const p = x.geometry.attributes.position, ix = x.geometry.index; for (let i=0;i<p.array.length;i++) if (!isFinite(p.array[i])) out.bad++; if (ix){ out.tris += ix.count/3; for (let i=0;i<ix.count;i++) if (ix.getX(i) >= p.count) out.bad++; }
      const u = x.material.userData; if (x.material.emissiveIntensity === 0.6 && u.hex) out.eyes.push(u.hex); });
    const pos = (o)=>{ e.holder.updateMatrixWorld(true); return new THREE.Vector3().setFromMatrixPosition(o.matrixWorld); };
    const all = ()=>[g.necks.map(n=>pos(n.head)), g.tailJ.map(t=>pos(t.j)).slice(-1), g.legs.map(l=>pos(l.foot)), [pos(g.wings[0].w.children[0].children[g.wings[0].w.children[0].children.length - 1])]].flat();
    e.anim(g, 0.5, 0, 0, 0, 0, e); const a = all(), h0 = g.necks.map(n=>n.jaw.rotation.x), w0 = g.wings[0].w.rotation.z; e.anim(g, 2.6, 0, 0, 0, 0, e); out.sway = a.slice(0, 4).map((v, i)=>+v.distanceTo(all()[i]).toFixed(4));
    e.anim(g, 0.5, 0, 0, 1, 0, e); out.jaws = g.necks.map((n, i)=>+(n.jaw.rotation.x - h0[i]).toFixed(2)); out.flap = +Math.abs(g.wings[0].w.rotation.z - w0).toFixed(2);
    e.anim(g, 0.5, 0, 0, 0, 0, e); const hs = g.necks.map(n=>pos(n.head)); out.mid = hs[0].y > hs[1].y && hs[0].y > hs[2].y && g.head === g.necks[0].head; out.apart = +hs[1].distanceTo(hs[2]).toFixed(2);
    const k = JSON.stringify(KBD_PARTS).length; out.kb = Math.round(k/1024); return out; });
  const A = (c, m)=>{ if (!c) throw new Error(m + ' :: ' + JSON.stringify(r)); };
  A(r.drk==='kbd' && r.heads===3 && r.legs===4 && r.wings===2 && r.tail===10, 'the rig');
  A(r.bad===0 && r.tris > 60000, 'every piece whole');
  A(new Set(r.eyes).size===3 && r.eyes.length===6, 'three pairs of eyes, each its own colour');
  A(r.sway.every(v=>v > 0.002), 'the heads and the tail sway'); A(r.jaws.every(v=>v > 0.4) && r.flap > 0.3, 'all three bite, and the wings beat');
  A(r.mid && r.apart > 0.3, 'the middle head stands over the others, and is the one that breathes'); A(r.kb < 600, 'a small model');
  console.log('rs929 ok', JSON.stringify(r)); };
