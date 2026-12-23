"""python deli_proof_box.py [angle ...] : box renders with the lid opened by that many degrees."""
import sys
from deli_proof import *
for ang in [float(a) for a in sys.argv[1:]] or [0, 100]:
    s = reset(); load('box'); lid = bpy.data.objects['box_lid']; lid.rotation_mode = 'XYZ'; lid.rotation_euler = (math.radians(-ang), 0, 0)
    bpy.ops.mesh.primitive_plane_add(size=30); g = bpy.context.object; m = bpy.data.materials.new('t'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.32, .22, .15, 1); g.data.materials.append(m)
    world('apartment', 1., 1.); sun()
    camera((0, .1, .1 if ang < 20 else .45), 8.6 if ang < 20 else 11, 38 if ang < 20 else 30, 24, 85); render(f'{OUT}/box_{int(ang)}.png')
