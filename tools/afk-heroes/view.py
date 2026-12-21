# Depthcrawl AFK heroes: ortho views of a stage .blend (object 'hi' with vertex colours, or 'lo' textured), optional joint markers.
#   blender -b --factory-startup -P view.py -- file.blend obj outprefix views(deg,comma) [joints.json] [W H orthoH camZ]
import bpy, sys, os, math, json
argv = sys.argv[sys.argv.index('--') + 1:]
blend, objn, outp, views = argv[0], argv[1], argv[2], argv[3].split(',')
jfile = argv[4] if len(argv) > 4 and argv[4] != '-' else None
W, H = (int(argv[5]), int(argv[6])) if len(argv) > 6 else (700, 1050)
OH = float(argv[7]) if len(argv) > 7 else 1.9
CZ = float(argv[8]) if len(argv) > 8 else 0.88
log = open(outp + '_view.log', 'w'); sys.stdout = log; sys.stderr = log
bpy.ops.wm.open_mainfile(filepath=blend)
sc = bpy.context.scene
for o in list(sc.objects):
    if o.type in ('CAMERA', 'LIGHT'): bpy.data.objects.remove(o)
for o in sc.objects:
    if o.type == 'MESH': o.hide_render = (o.name != objn)
ob = bpy.data.objects[objn]
if ob.data.color_attributes and not ob.data.uv_layers:
    m = bpy.data.materials.new('vc'); m.use_nodes = True; nt = m.node_tree; bs = nt.nodes['Principled BSDF']
    at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = ob.data.color_attributes[0].name
    nt.links.new(at.outputs['Color'], bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = 0.6
    ob.data.materials.clear(); ob.data.materials.append(m)
if jfile:
    J = json.load(open(jfile))
    mk = bpy.data.materials.new('mk'); mk.use_nodes = True; e = mk.node_tree.nodes['Principled BSDF']
    e.inputs['Emission Color'].default_value = (1, 0, 1, 1); e.inputs['Emission Strength'].default_value = 4
    for k, p in J['joints'].items():
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.018, location=p); s_ = bpy.context.object; s_.data.materials.append(mk); s_.show_in_front = True
        s_.visible_shadow = False
sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.view_settings.view_transform = 'Standard'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.25, 0.26, 0.28, 1); w.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
def light(name, energy, rot):
    L = bpy.data.lights.new(name, 'SUN'); L.energy = energy
    o = bpy.data.objects.new(name, L); sc.collection.objects.link(o); o.rotation_euler = rot
light('k', 2.5, (math.radians(50), 0, math.radians(-30)))
light('f', 1.0, (math.radians(70), 0, math.radians(150)))
cd = bpy.data.cameras.new('cam'); cd.type = 'ORTHO'; cd.ortho_scale = OH
cam = bpy.data.objects.new('cam', cd); sc.collection.objects.link(cam); sc.camera = cam
rig = bpy.data.objects.new('camrig', None); sc.collection.objects.link(rig); cam.parent = rig
cam.location = (0, -10, CZ); cam.rotation_euler = (math.radians(90), 0, 0)
for v in views:
    rig.rotation_euler.z = math.radians(float(v))
    sc.render.filepath = '%s_%s.png' % (outp, v); bpy.ops.render.render(write_still=True)
print('done'); log.close()
