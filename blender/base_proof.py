"""Proof renders: re-import an exported GLB and photograph it in Cycles.
python base_proof.py in.glb outprefix [views] [--hdri studio] [--res 900] [--spp 48] [--board board.glb]"""
import bpy, sys, argparse, math
from mathutils import Vector
ap = argparse.ArgumentParser(); ap.add_argument('glb'); ap.add_argument('out'); ap.add_argument('views', nargs='?', default='hero,crust')
ap.add_argument('--hdri', default='apartment'); ap.add_argument('--res', type=int, default=900); ap.add_argument('--spp', type=int, default=48)
ap.add_argument('--board'); ap.add_argument('--rot', type=float, default=0); ap.add_argument('--key', type=float, default=1); ap.add_argument('--env', type=float, default=1)
ap.add_argument('--view', default='Khronos PBR Neutral')
a = ap.parse_args()
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = a.spp; sc.cycles.use_denoising = True
sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
sc.cycles.max_bounces = 5
sc.view_settings.view_transform = a.view
if a.view == 'AgX': sc.view_settings.look = 'AgX - Medium High Contrast'
else: sc.view_settings.exposure = -.15
bpy.ops.import_scene.gltf(filepath=a.glb)
piz = [o for o in bpy.context.selected_objects if o.type == 'MESH'][0]
if a.board:
    bpy.ops.import_scene.gltf(filepath=a.board)
bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, -.001 if not a.board else -.13))
pl = bpy.context.object; m = bpy.data.materials.new('t'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
b.inputs['Base Color'].default_value = (.16, .15, .145, 1) if not a.board else (.05, .045, .04, 1); b.inputs['Roughness'].default_value = .7; pl.data.materials.append(m)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree
e = nt.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(f'/home/user/bl/hdri/{a.hdri}.exr')
mp = nt.nodes.new('ShaderNodeMapping'); tc = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Generated'], mp.inputs[0]); nt.links.new(mp.outputs[0], e.inputs[0])
mp.inputs['Rotation'].default_value[2] = math.radians(a.rot)
bg = nt.nodes['Background'] if 'Background' in nt.nodes else nt.nodes.new('ShaderNodeBackground'); nt.links.new(e.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = a.env
if a.key:
    l = bpy.data.lights.new('k', 'AREA'); l.energy = 130 * a.key; l.size = 1.6; l.color = (1, .93, .84)
    o = bpy.data.objects.new('k', l); sc.collection.objects.link(o); o.location = (-2.2, 2.6, 2.3); o.rotation_euler = (Vector((0, 0, 0)) - o.location).to_track_quat('-Z', 'Y').to_euler()
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
V = {'hero': ((0, -3.0, 2.35), (0, -.03, .03), 62, .8), 'crust': ((.50, -1.75, 1.05), (.16, -.80, .06), 60, .75),
     'top': ((0, -.01, 4.2), (0, 0, 0), 62, 1.0), 'cheese': ((-.25, -1.1, .75), (-.1, -.25, .05), 60, .75), 'low': ((.35, -2.35, .78), (.02, -.30, .05), 58, .62),
     'left': ((-1.75, -.55, 1.0), (-.82, -.18, .07), 60, .75), 'back': ((-.4, 1.85, .7), (-.1, .8, .07), 60, .75)}
for v in a.views.split(','):
    p, t, f, asp = V[v]
    co.location = p; co.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); cam.lens = f
    cam.dof.use_dof = v in ('crust', 'cheese', 'left', 'back'); cam.dof.focus_distance = (Vector(t) - Vector(p)).length; cam.dof.aperture_fstop = 9 if cam.dof.use_dof else 16
    cam.sensor_width = 36
    if cam.dof.use_dof: cam.dof.aperture_fstop = 2.8
    sc.render.resolution_x = a.res; sc.render.resolution_y = int(a.res * asp)
    sc.render.filepath = f'{a.out}_{v}.png'; bpy.ops.render.render(write_still=True)
