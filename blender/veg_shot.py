"""proof renders: venv/python veg_shot.py name[,name2] [--src] [--hdri x] [--res 1100] [--n 2] [--el 38] [--zoom 1] [--out file]"""
import sys, os, subprocess, math, argparse
sys.path.insert(0, os.path.dirname(__file__))
import bpy, numpy as np
from mathutils import Vector
import veg_core as C
a = argparse.ArgumentParser(); a.add_argument('names'); a.add_argument('--src', action='store_true'); a.add_argument('--hdri', default='apartment'); a.add_argument('--res', type=int, default=760)
a.add_argument('--n', type=int, default=0); a.add_argument('--el', type=float, default=40); a.add_argument('--zoom', type=float, default=1); a.add_argument('--out'); a.add_argument('--spp', type=int, default=14); a.add_argument('--only', default='')
a.add_argument('--gap', type=float, default=1.12); a.add_argument('--sink', type=float, default=.004)
a.add_argument('--flat', action='store_true', help='flat ground at y=0, nothing sunk: shows any hovering edge')
a = a.parse_args(); a.sink = 0 if a.flat else a.sink; s = C.reset(); rng = np.random.default_rng(3)
obs = []
for n in a.names.split(','):
    f = f'{C.SRC}/{n}.glb'
    if not a.src:
        f = f'{C.WORK}/{n}_dec.glb'; subprocess.check_call(['node', f'{C.HERE}/veg_pack.mjs', '--decode', f'{C.OUT}/{n}.glb', f], cwd=C.REPO)
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f)
    obs += sorted([o for o in set(bpy.data.objects) - before if o.type == 'MESH'], key=lambda o: o.name)
for m in bpy.data.materials:      # like three.js: back faces are not drawn, so an inside-out mesh shows
    if not m.use_nodes: continue
    N, L = m.node_tree.nodes, m.node_tree.links; o = next((n for n in N if n.type == 'OUTPUT_MATERIAL'), None)
    if o is None or not o.inputs[0].links: continue
    src = o.inputs[0].links[0].from_socket; mx = N.new('ShaderNodeMixShader'); L.new(N.new('ShaderNodeNewGeometry').outputs['Backfacing'], mx.inputs[0]); L.new(src, mx.inputs[1]); L.new(N.new('ShaderNodeBsdfTransparent').outputs[0], mx.inputs[2]); L.new(mx.outputs[0], o.inputs[0])
if a.only: obs = [o for o in obs if o.name.split('.')[0] in a.only.split(',')]
items = [(o, 0) for o in obs]
for k in range(a.n): items += [(o, k + 1) for o in obs]
rows = []; g_ = .045
tot = sum(o.dimensions.x + g_ for o, _ in items); hm = float(np.mean([o.dimensions.y for o in obs])) + g_
WR = max(math.sqrt(tot * hm * 1.25), max(o.dimensions.x for o in obs) + g_)
for it in items:
    w_ = it[0].dimensions.x + g_
    if not rows or rows[-1][0] + w_ > WR * 1.08: rows.append([0, []])
    rows[-1][1].append((it, rows[-1][0] + w_ / 2)); rows[-1][0] += w_
y = 0; pl = []
for w_, r in rows:
    h_ = max(o.dimensions.y for (o, k), _ in r) + g_
    for (o, k), x in r: pl.append((o, k, x - w_ / 2, y - h_ / 2))
    y -= h_
H_ = -y; WW = max(r[0] for r in rows)
bpy.context.view_layer.update()
for o, k, x, yy in pl:
    q = o if k == 0 else o.copy()
    if k: bpy.context.scene.collection.objects.link(q)
    q.rotation_mode = 'XYZ'; q.rotation_euler = (0, 0, 0 if k == 0 else rng.uniform(0, 6.28)); q.location = (x, yy + H_ / 2, -a.sink)
W = max(WW, H_)
bpy.ops.mesh.primitive_grid_add(x_subdivisions=300, y_subdivisions=300, size=W * 3.2); g = bpy.context.object
co = np.empty(len(g.data.vertices) * 3, np.float32); g.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
co[:, 2] = C.fbm(co[:, 0], co[:, 1], 6, 4, 3) * (0 if a.flat else .006) - (0 if a.flat else .004); g.data.vertices.foreach_set('co', co.ravel()); g.data.polygons.foreach_set('use_smooth', [True] * len(g.data.polygons))
m = bpy.data.materials.new('cheese'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']
t = N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 5; t.inputs['Detail'].default_value = 6; r = N.new('ShaderNodeValToRGB')
r.color_ramp.elements[0].color = (.78, .52, .2, 1); r.color_ramp.elements[1].color = (.86, .70, .40, 1); r.color_ramp.elements[0].position = .35; r.color_ramp.elements[1].position = .6
tc = N.new('ShaderNodeTexCoord'); L.new(tc.outputs['Object'], t.inputs['Vector']); L.new(t.outputs[0], r.inputs[0]); L.new(r.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .38
t2 = N.new('ShaderNodeTexNoise'); t2.inputs['Scale'].default_value = 40; t2.inputs['Detail'].default_value = 4; L.new(tc.outputs['Object'], t2.inputs['Vector']); bp = N.new('ShaderNodeBump'); bp.inputs['Distance'].default_value = .004; L.new(t2.outputs[0], bp.inputs['Height']); L.new(bp.outputs[0], b.inputs['Normal'])
g.data.materials.append(m)
w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; N, L = w.node_tree.nodes, w.node_tree.links; e = N.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(f'/home/user/bl/hdri/{a.hdri}.exr')
bg = N.get('Background') or N.new('ShaderNodeBackground'); L.new(e.outputs[0], bg.inputs[0])
wo = N.get('World Output') or N.new('ShaderNodeOutputWorld'); L.new(bg.outputs[0], wo.inputs[0])
px = np.array(e.image.pixels[:]).reshape(-1, 4)[:, :3]; bg.inputs[1].default_value = .55 / max(px.mean(), 1e-3)
ld = bpy.data.lights.new('k', 'AREA'); ld.energy = 9 * W * W; ld.size = W * .6; ld.color = (1, .93, .82); lo = bpy.data.objects.new('k', ld); s.collection.objects.link(lo); lo.location = (-W * 1.0, W * 1.3, W * 1.3)
lo.rotation_euler = (Vector((0, 0, 0)) - lo.location).to_track_quat('-Z', 'Y').to_euler()
cd = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cd); s.collection.objects.link(cam); s.camera = cam; cd.lens = 70
el = math.radians(a.el); zm = max(o.dimensions.z for o in obs); D = max(WW * 1.03, (H_ * math.sin(el) + 2 * zm * math.cos(el)) * 1.36 + .04) / (36 / 70) / a.zoom * 1.05
cam.location = (0, -D * math.cos(el), D * math.sin(el)); cam.rotation_euler = (-Vector(cam.location)).to_track_quat('-Z', 'Y').to_euler()
s.render.resolution_x = a.res; s.render.resolution_y = int(a.res * .74); s.cycles.samples = a.spp; s.cycles.use_denoising = True
s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = .1
s.render.filepath = a.out or f'{C.SHOT}/proof_{a.names.replace(",", "_")}.png'; bpy.ops.render.render(write_still=True)
