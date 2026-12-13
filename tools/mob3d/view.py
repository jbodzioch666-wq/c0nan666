"""Blender: a quick look at a Pixal3D mesh before rigging - front, side, top and back in its own paint, on grey.
  blender-launcher.exe -b --factory-startup -P tools/mob3d/view.py -- <glb path> <out.png>"""
import bpy, sys, math
from mathutils import Vector as V
a = sys.argv[sys.argv.index('--') + 1:]; src, out = a[0], a[1]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
ms = [o for o in bpy.data.objects if o.type == 'MESH']
lo = V((min(min((o.matrix_world @ v.co)[k] for v in o.data.vertices) for o in ms) for k in range(3)))
hi = V((max(max((o.matrix_world @ v.co)[k] for v in o.data.vertices) for o in ms) for k in range(3)))
mid = (lo + hi) / 2; R = max(hi - lo) * 1.1
mat = bpy.data.materials.new('vc'); mat.use_nodes = True; nt = mat.node_tree; bs = nt.nodes['Principled BSDF']; bs.inputs['Roughness'].default_value = .8
an = nt.nodes.new('ShaderNodeAttribute'); an.attribute_name = ms[0].data.color_attributes.active_color.name if ms[0].data.color_attributes.active_color else 'Col'; nt.links.new(an.outputs['Color'], bs.inputs['Base Color'])
for o in ms: o.data.materials.clear(); o.data.materials.append(mat)
sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'; sc.render.resolution_x = 520; sc.render.resolution_y = 520; sc.render.film_transparent = False
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs['Color'].default_value = (.45, .45, .45, 1)
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (math.radians(50), 0, math.radians(-30)); sc.collection.objects.link(sun)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = R
import os; parts = []
for nm, loc, rot in (('front', (0, -3, 0), (90, 0, 0)), ('right', (3, 0, 0), (90, 0, 90)), ('back', (0, 3, 0), (90, 0, 180)), ('left', (-3, 0, 0), (90, 0, -90)), ('top', (0, 0, 3), (0, 0, 0)), ('below', (0, 0, -3), (180, 0, 0))):
    cam.location = mid + V(loc) * R; cam.rotation_euler = tuple(math.radians(x) for x in rot)
    p = out.replace('.png', '_' + nm + '.png'); sc.render.filepath = p; bpy.ops.render.render(write_still=True); parts.append(p)
print('VIEWDONE', lo[:], hi[:])
