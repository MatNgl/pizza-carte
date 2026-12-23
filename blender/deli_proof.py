"""Proof renders: python deli_proof.py <name> [hdri] [wide|close] -> /home/user/bl/deli/<name>.png (re-imports the exported GLB)."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deli_lib import *
import mathutils

def ground(kind='rosso', seed=5, half=1.1, n=420, z=-.004):
    t = np.linspace(-half, half, n); X, Y = np.meshgrid(t, t)
    a = fbm(X, Y, 0, 3.2, 4, seed); b = fbm(X, Y, 0, 11, 3, seed + 3)
    H = .010 * a + .0035 * b
    ch = sstep(-.12, .08, a + .35 * b) if kind == 'rosso' else sstep(.12, .3, a + .3 * b) if kind == 'margherita' else np.ones_like(a)
    H = H + .006 * ch
    d, i, rnd, _ = worley(X + .02 * b, Y, .16, seed)
    bl = np.where(rnd[i[..., 0]] > .55, sstep(.05, .015, d[..., 0] * (1 + b)), 0) * ch
    sauce = mix(rgb('#a62409'), rgb('#6e1204'), sstep(-.3, .4, fbm(X, Y, 0, 25, 3, 9)))
    chc = mix(rgb('#f0cf8c'), rgb('#e0963c'), sstep(-.2, .35, fbm(X, Y, 0, 7, 3, 21)))
    c = mix(sauce, chc, ch * .95); c = mix(c, rgb('#8a4413'), bl * .8)
    V = np.stack([X, Y, H - H.max() + z], -1).reshape(-1, 3)
    k = np.arange(n * n).reshape(n, n)
    q = np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:], k[1:, :-1]], -1).reshape(-1, 4)
    F = np.vstack([q[:, :3], q[:, [0, 2, 3]]])
    UV = np.stack([(X / half + 1) / 2, (Y / half + 1) / 2], -1).reshape(-1, 2)[F]
    m = bpy.data.materials.new('ground'); m.use_nodes = True
    ti = m.node_tree.nodes.new('ShaderNodeTexImage'); ti.image = np_image('g', c)
    b_ = m.node_tree.nodes['Principled BSDF']; m.node_tree.links.new(ti.outputs[0], b_.inputs['Base Color'])
    b_.inputs['Roughness'].default_value = .3
    return to_obj('ground', M(V, F, UV), m)

def world(hdri, strength=1., rot=0.):
    nt = bpy.context.scene.world.node_tree
    e = nt.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(f'{HDRI}/{hdri}.exr')
    mp = nt.nodes.new('ShaderNodeMapping'); tc = nt.nodes.new('ShaderNodeTexCoord'); mp.inputs['Rotation'].default_value[2] = rot
    nt.links.new(tc.outputs['Generated'], mp.inputs[0]); nt.links.new(mp.outputs[0], e.inputs[0])
    nt.links.new(e.outputs[0], nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value = strength

def camera(target, dist, elev, az, lens=85, fstop=None):
    t = mathutils.Vector(target); e, a = math.radians(elev), math.radians(az)
    p = t + mathutils.Vector((math.cos(e) * math.sin(a), -math.cos(e) * math.cos(a), math.sin(e))) * dist
    c = bpy.data.cameras.new('c'); c.lens = lens; o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o)
    o.location = p; o.rotation_euler = (t - p).to_track_quat('-Z', 'Y').to_euler(); c.clip_start = .01
    if fstop: c.dof.use_dof = True; c.dof.focus_distance = dist; c.dof.aperture_fstop = fstop
    bpy.context.scene.camera = o

def sun(energy=2.2, angle=12, rot=(48, 0, 130)):
    l = bpy.data.lights.new('s', 'SUN'); l.energy = energy; l.angle = math.radians(angle); l.color = (1, .93, .82)
    o = bpy.data.objects.new('s', l); o.rotation_euler = [math.radians(r) for r in rot]; bpy.context.collection.objects.link(o)

def render(path, w=800, h=600, spp=20, exposure=0.):
    s = bpy.context.scene; s.render.resolution_x, s.render.resolution_y = w, h; s.cycles.samples = spp
    s.cycles.use_denoising = True; s.cycles.max_bounces = 6
    s.view_settings.view_transform = 'Khronos PBR Neutral'; s.view_settings.exposure = exposure
    s.render.filepath = path; bpy.ops.render.render(write_still=True); print('proof', path)

def load(name):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{SRC}/{name}.glb')
    obs = sorted([o for o in bpy.data.objects if o not in before and o.type == 'MESH'], key=lambda o: o.name)
    return obs

BASES = {'mozzarella': 'margherita', 'prosciutto': 'margherita', 'gorgonzola': 'bianco', 'goat_cheese': 'bianco', 'parmesan': 'bianco'}
def on_pizza(name, hd='apartment'):
    """Real pizza base when the BASE agent has built it, painted ground otherwise."""
    kind = BASES.get(name, 'rosso'); p = f'/home/user/bl/base/src/{kind}.glb'
    s = reset()
    if os.path.exists(p): bpy.ops.import_scene.gltf(filepath=p); z0 = .062
    else: ground(kind); z0 = 0.
    obs = load(name); n = len(obs); return obs, z0

if __name__ == '__main__':
    name = sys.argv[1]; mode = sys.argv[2] if len(sys.argv) > 2 else 'wide'; hd = sys.argv[3] if len(sys.argv) > 3 else 'apartment'
    obs, z0 = on_pizza(name); n = len(obs); rad = .27 if name == 'salami' else {3: .36, 4: .37}.get(n, .44)
    for i, o in enumerate(obs):
        o.rotation_mode = 'XYZ'; a = 2 * math.pi * (i + .5) / n + .15; o.location = (rad * math.cos(a), rad * math.sin(a), z0); o.rotation_euler = (0, 0, i * 1.3)
    if mode == 'low':                                            # 10 degrees above a flat ground: nothing may hover
        for o in [o for o in bpy.data.objects if o.type == 'MESH' and o not in obs]: bpy.data.objects.remove(o)
        bpy.ops.mesh.primitive_plane_add(size=20); m = bpy.data.materials.new('g'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.70, .45, .2, 1); bpy.context.object.data.materials.append(m)
        x = 0
        for o in obs: w = o.dimensions[0]; o.rotation_euler = (0, 0, 0); o.location = (x + w / 2, 0, 0); x += w + .04
        world(hd, .85, 1.0); sun(2.6); camera((x / 2, 0, .02), x * 85 / 36 * 1.02, 10, 0, 85); render(f'{OUT}/{name}_low.png', 1200, 220, 16); sys.exit()
    world(hd, .85, 1.0); sun(2.6)
    if mode == 'wide': camera((0, -.03, .05), 4.35, 46, 14, 85)
    else:
        o = obs['abcdefghij'.index(mode)]; k = .25 if name == 'salami' else 0; camera((o.location.x * (1 - k), o.location.y * (1 - k), z0 + .02), max(o.dimensions[:2]) * (2.3 if name == 'salami' else 1.45) * 85 / 36 * 1.05, 40, 22, 85, 14)
    render(f'{OUT}/{name}{"" if mode == "wide" else "_" + mode}.png')
