# blender -b -P lowhead.py -- workdir faces : the one low head both bodies wear (b/head_lo.npz), dense in the face, thrifty in hair and neck
import bpy, sys, numpy as np
W,n=sys.argv[sys.argv.index('--')+1:][:2]; log=open(W+'/b/lowhead.log','w'); sys.stdout=log; sys.stderr=log
Z=np.load(W+'/b/head_p.npz'); V=Z['V']/1000; F=Z['F']; me=bpy.data.meshes.new('h'); me.from_pydata(V.tolist(),[],F.tolist()); ob=bpy.data.objects.new('h',me); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active=ob; ob.select_set(True)
C=Z['C']; hair=(C.mean(1)<.06)&(C[:,0]>C[:,1]*1.12); x,y,z=V.T; sm=lambda t:np.clip(t,0,1)
w=np.full(len(V),.35); w=np.where(hair|Z['hang'],.55,w); f=sm((z-.72)/.1)*sm((-y-.36)/.05)*sm((1.42+y)/.05)*sm((.36-abs(x))/.06); core=sm((z-.85)/.1)*sm((-y-.62)/.05)*sm((1.25+y)/.05)*sm((.25-abs(x))/.05); w=w*(1-f)+.12*f; w=np.where(core>.5,0,w)   # (the middle of the face keeps the density of the first pass)
ear=(abs(x)>.385)&(y<-.6)&(y>-1.05); w[ear]=.2; w[(y<-1.2)&(z<.8)]=1.0
g=ob.vertex_groups.new(name='w')
for q in np.unique(np.round(w,2)): g.add(np.where(np.round(w,2)==q)[0].tolist(),float(q),'REPLACE')
for t in (int(n)*3,int(n)):
    m=ob.modifiers.new('d','DECIMATE'); m.ratio=t/len(ob.data.polygons); m.use_collapse_triangulate=True; m.vertex_group=('w' if t==int(n) else ''); m.vertex_group_factor=1.0; bpy.ops.object.modifier_apply(modifier='d'); print(len(ob.data.polygons))
me=ob.data; me.calc_loop_triangles(); P=np.array([v.co for v in me.vertices])*1000; T=np.array([t.vertices for t in me.loop_triangles]); np.savez(W+'/b/head_lo.npz',V=P,F=T)
c=P[T].mean(1); print('face',((c[:,2]>850)&(c[:,1]<-620)&(c[:,1]>-1250)&(abs(c[:,0])<250)).sum(),'of',len(T)); print('done'); log.close()
