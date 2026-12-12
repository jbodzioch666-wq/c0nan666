// probe: which triangles of a TFX townsperson stretch most when walking (RS-950) - their rest place and bones
module.exports = async page=>{ page.setDefaultTimeout(0);
  const r = await page.evaluate(async ()=>{ const T = THREE, out = []; goToCharCreate(); ccBegin(); if (G.ui==='worldPreview') confirmWorldPreview(); setUi('playing');
    G.villageRace = 'tiefling';
    for (const i of [0, 3, 1, 6]){ const dr = v3VillagerLook(i), e = m3dInstance({}, dr); let sk = null; e.holder.traverse(q=>{ if (q.isSkinnedMesh) sk = q; });
      const res = { i, tfx:dr.o.tfx, top:[] }; if (!sk){ out.push(res); continue; }
      for (const [ph, st] of [[0.37, 0], [1.2, 0], [0.37, 0.55]]){ m3dPoseHumanoid(e.rig, ph, st ? 0 : 1, 0, st, 0, e); e.holder.updateMatrixWorld(true); sk.skeleton.update();
        const g = sk.geometry, P = g.attributes.position, I = g.index.array, n = P.count, Q = new Float32Array(n*3), v = new T.Vector3();
        for (let k=0;k<n;k++){ sk.getVertexPosition(k, v); Q[k*3] = v.x; Q[k*3+1] = v.y; Q[k*3+2] = v.z; }
        const d = (A, a, b)=>Math.hypot(A.getX ? A.getX(a)-A.getX(b) : 0, A.getY(a)-A.getY(b), A.getZ(a)-A.getZ(b)), dq = (a, b)=>Math.hypot(Q[a*3]-Q[b*3], Q[a*3+1]-Q[b*3+1], Q[a*3+2]-Q[b*3+2]);
        for (let t=0;t<I.length;t+=3){ let m = 0; for (const [a, b] of [[I[t], I[t+1]], [I[t+1], I[t+2]], [I[t], I[t+2]]]){ const r0 = d(P, a, b), r1 = dq(a, b); if (r1 > 0.02 && r1 > r0*3) m = Math.max(m, r1); }
          if (m) res.top.push([+m.toFixed(3), ph, st, ...[I[t], I[t+1], I[t+2]].map(k=>{ const si = g.attributes.skinIndex, sw = g.attributes.skinWeight; return [P.getX(k).toFixed(3), P.getY(k).toFixed(3), P.getZ(k).toFixed(3), [0,1,2,3].map(c=>si.getComponent(k, c) + ':' + sw.getComponent(k, c).toFixed(2)).join(' ')].join(','); })]); } }
      res.n = res.top.length; res.top.sort((a, b)=>b[0]-a[0]); res.top = res.top.slice(0, 14); out.push(res); }
    G.villageRace = null; return out; });
  for (const x of r){ console.log('== i', x.i, 'tfx', x.tfx, 'stretched', x.n); for (const t of x.top) console.log('  ', JSON.stringify(t)); } };
