"""Assemblage : pose les ingrédients sur les bases, écrit layouts + occlusion de contact, rend les images fixes.
python assemble.py <pizzaId|all> [--still] [--no-contact] [--proof]
"""
import bpy, sys, json, math, os, subprocess, argparse
import numpy as np
from mathutils import Matrix, Quaternion, Vector
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); BL = '/home/user/bl'; WORK = f'{BL}/asm'; os.makedirs(WORK, exist_ok=True)
ap = argparse.ArgumentParser(); ap.add_argument('id'); ap.add_argument('--still', action='store_true'); ap.add_argument('--no-contact', action='store_true')
ap.add_argument('--proof', action='store_true'); ap.add_argument('--res', type=int, default=1200); ap.add_argument('--spp', type=int, default=64); ap.add_argument('--threads', type=int, default=2)
A = ap.parse_args()
PIZZAS = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', f"import('{ROOT}/src/data/pizzas.js').then(m=>console.log(JSON.stringify(m.PIZZAS)))"]))
C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # glTF -> Blender

# par pizza et par modèle : nombre, rayon max des centres, échelle min/max, enfoncement, inclinaison aléatoire
R = {
 'margherita': {'mozzarella': (12, .68, .8, 1.1, .014, .0), 'basil': (8, .60, .85, 1.1, 0, .22)},
 'tonno': {'tuna': (16, .70, .85, 1.2, .012, .25), 'red_onion': (11, .68, .75, 1.1, .004, .12), 'olive': (12, .74, .9, 1.1, .006, .2), 'caper': (24, .70, .85, 1.15, .006, .5)},
 'regina': {'ham': (7, .52, .85, 1.05, .010, .03), 'mushroom': (12, .70, .85, 1.15, .006, .16), 'olive': (12, .74, .9, 1.1, .006, .2)},
 'quattro': {'goat_cheese': (5, .50, .95, 1.05, .014, .03), 'gorgonzola': (8, .64, .8, 1.15, .010, .04), 'parmesan': (9, .60, .8, 1.15, .004, .10)},
 'diavola': {'salami': (13, .64, .92, 1.08, .008, .05), 'chili': (18, .70, .85, 1.15, .003, .25), 'basil': (5, .5, .8, 1.0, 0, .22)},
 'ortolana': {'eggplant': (6, .56, .9, 1.08, .006, .08), 'zucchini': (10, .62, .9, 1.1, .006, .1), 'pepper': (12, .62, .85, 1.15, .004, .2), 'cherry_tomato': (10, .64, .9, 1.1, .012, .15)},
 'tartufo': {'mushroom': (16, .66, .85, 1.15, .006, .16), 'parmesan': (11, .6, .75, 1.1, 0, .3), 'truffle': (18, .64, .8, 1.2, 0, .2)},
 'parma': {'cherry_tomato': (10, .64, .9, 1.1, .012, .15), 'prosciutto': (6, .46, .9, 1.08, .004, .06), 'arugula': (20, .54, .8, 1.15, 0, .35), 'parmesan': (11, .55, .75, 1.15, 0, .35)},
}
N = 440; H = 1.1; cell = 2 * H / N

def src(kind, name):
    for p in ([f'{BL}/base/src/{name}.glb'] if kind == 'base' else [f'{BL}/veg/src/{name}.glb', f'{BL}/deli/src/{name}.glb']):
        if os.path.exists(p): return p
    raise SystemExit(f'MANQUE {name}')

def load(path):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before and o.type == 'MESH']

def surface_points(o, n, rng):
    me = o.data; me.calc_loop_triangles(); v = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
    v = v @ np.array(o.matrix_world)[:3, :3].T + np.array(o.matrix_world)[:3, 3]
    v = np.c_[v[:, 0], v[:, 2], -v[:, 1]]  # vers glTF
    t = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('vertices', t); t = t.reshape(-1, 3)
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]; ar = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    k = rng.choice(len(t), n, p=ar / ar.sum()); u, w = rng.random((2, n)); f = u + w > 1; u[f], w[f] = 1 - u[f], 1 - w[f]
    return np.r_[a[k] + u[:, None] * (b - a)[k] + w[:, None] * (c - a)[k], v]

def raster(P):
    i = ((P[:, 0] + H) / cell).astype(int); j = ((P[:, 2] + H) / cell).astype(int); ok = (i >= 0) & (i < N) & (j >= 0) & (j < N)
    k = j[ok] * N + i[ok]; y = P[ok, 1]; u, inv = np.unique(k, return_inverse=True)
    lo = np.full(len(u), 9.); hi = np.full(len(u), -9.); np.minimum.at(lo, inv, y); np.maximum.at(hi, inv, y); return u, lo, hi

def quat(axis, ang): return Quaternion(Vector(axis), ang)

def build(p):
    bpy.ops.wm.read_factory_settings(use_empty=True); rng = np.random.default_rng(abs(sum(ord(c) * 31 ** i for i, c in enumerate(p['id']))) % 2**32)
    base = load(src('base', p['base']))[0]
    hf = np.load(f"{BL}/base/src/{p['base']}_height.npy").astype(float); n0 = hf.shape[0]; ix = ((np.arange(N) + .5) * n0 / N).astype(int)
    hf = np.nan_to_num(hf[np.ix_(ix, ix)]); field = hf.copy()
    gx = (np.arange(N) + .5) * cell - H; X, Z = np.meshgrid(gx, gx); F = field.ravel(); xr, zr = X.ravel(), Z.ravel()
    layers = [i for i in p['ing'] if i['model']]; items = []; objs = []
    occupancy = np.zeros(N * N)
    for L, ing in enumerate(layers):
        m = ing['model']; cnt, outer, s0, s1, sink, tilt = R[p['id']][m]
        vs = sorted(load(src('top', m)), key=lambda o: o.name)
        if m == 'parmesan':
            pick = [o for o in vs if ('shred' in o.name) == (p['id'] == 'quattro')] or vs
            for o in set(vs) - set(pick): bpy.data.objects.remove(o)
            vs = pick
        pts = [surface_points(o, 9000, rng) for o in vs]
        placed = []; order = rng.permutation(cnt)
        for i in range(cnt):
            vi = i % len(vs); P = pts[vi]; s = rng.uniform(s0, s1); rad = np.quantile(np.hypot(P[:, 0], P[:, 2]), .97) * s
            best, bs = None, -1e9
            for _ in range(110):
                a = rng.random() * math.tau; d = math.sqrt(rng.random()) * min(outer, max(.2, .87 - rad * .75)); x, z = d * math.cos(a), d * math.sin(a)
                near = min([math.hypot(x - q[0], z - q[1]) - .5 * (rad + q[2]) for q in placed] or [.5])
                disc = (xr - x) ** 2 + (zr - z) ** 2 < (rad * .8) ** 2
                sc = min(near, .35) - 1.0 * occupancy[disc].mean() - .15 * abs(d - .42) * (len(placed) < 2)
                if sc > bs: bs, best = sc, (x, z)
            if m == 'goat_cheese':
                a = math.tau * (i + .12 * rng.normal()) / cnt + .5; d = .46 + .03 * rng.normal(); best = (d * math.cos(a), d * math.sin(a))
            x, z = best; placed.append((x, z, rad))
            disc = (xr - x) ** 2 + (zr - z) ** 2 < (rad * .85) ** 2
            G = np.c_[xr[disc] - x, zr[disc] - z, np.ones(disc.sum())]; c, *_ = np.linalg.lstsq(G, F[disc], rcond=None)
            up = Vector((-c[0], 1, -c[1])).normalized(); up = up.lerp(Vector((0, 1, 0)), .15).normalized()
            q = Vector((0, 1, 0)).rotation_difference(up); ta = rng.random() * math.tau
            q = q @ quat((math.cos(ta), 0, math.sin(ta)), (rng.random() - .5) * 2 * tilt) @ quat((0, 1, 0), rng.random() * math.tau)
            Q = P * s @ np.array(q.to_matrix()).T; Q = Q + [x, 0, z]; k, lo, hi = raster(Q)
            gap = F[k] - lo; edge = m == 'mozzarella'
            y = float(np.quantile(gap, .55 if edge else .93)) - sink
            F[k] = np.maximum(F[k], hi + y); occupancy[k] += 1
            t = (L + (order[i] + rng.random() * .6) / cnt) / len(layers)
            items.append({'n': vs[vi].name.split('.')[0], 'ing': ing['id'], 'p': [round(float(v), 4) for v in (x, y, z)], 'q': [round(v, 4) for v in (q.x, q.y, q.z, q.w)], 's': round(float(s), 3), 't': round(float(min(t, 1)), 3)})
            o = vs[vi].copy(); bpy.context.scene.collection.objects.link(o)
            M = Matrix.Translation((x, y, z)) @ q.to_matrix().to_4x4() @ Matrix.Scale(s, 4); o.matrix_world = C @ M @ C.inverted(); objs.append(o)
        for v in vs: bpy.data.objects.remove(v)
    return base, objs, items

def cycles(spp):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = spp; sc.cycles.use_denoising = True; sc.render.threads_mode = 'FIXED'; sc.render.threads = A.threads
    sc.cycles.max_bounces = 6; return sc

def contact(p, base, objs):
    from PIL import Image; from scipy.ndimage import gaussian_filter
    sc = cycles(24); S = 512; w = bpy.data.worlds.new('ao'); sc.world = w; w.light_settings.distance = .22
    mat = bpy.data.materials.new('bake'); mat.use_nodes = True; nt = mat.node_tree; keep = base.data.materials[0]; base.data.materials[0] = mat
    out = []
    for hide in (True, False):
        for o in objs: o.hide_render = hide
        im = bpy.data.images.new(f'ao{hide}', S, S, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
        nd = nt.nodes.new('ShaderNodeTexImage'); nd.image = im; nt.nodes.active = nd
        bpy.ops.object.select_all(action='DESELECT'); base.select_set(True); bpy.context.view_layer.objects.active = base
        sc.render.bake.margin = 8; bpy.ops.object.bake(type='AO'); out.append(np.array(im.pixels[:]).reshape(S, S, 4)[::-1, :, 0])
    r = np.clip(gaussian_filter(out[1], .9) / np.maximum(gaussian_filter(out[0], .9), .06), 0, 1)
    base.data.materials[0] = keep; os.makedirs(f'{ROOT}/public/textures/contact', exist_ok=True)
    Image.fromarray((r * 255).astype(np.uint8)).save(f"{ROOT}/public/textures/contact/{p['id']}.webp", quality=82)

def look(sc, hdri='apartment'):
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; e = nt.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(f'{BL}/hdri/{hdri}.exr')
    bg = nt.nodes.get('Background') or nt.nodes.new('ShaderNodeBackground'); nt.links.new(e.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .9
    for n, loc, en, sz, col in (('key', (-2.2, 2.6, 2.6), 150, 1.4, (1, .93, .84)), ('rim', (2.6, 1.8, 1.5), 60, 1.2, (1, .88, .74))):
        l = bpy.data.lights.new(n, 'AREA'); l.energy = en; l.size = sz; l.color = col; o = bpy.data.objects.new(n, l); sc.collection.objects.link(o); o.location = loc
        o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'

def shoot(sc, path, pos, tgt, lens, res, asp=1, transparent=True):
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); sc.collection.objects.link(o); sc.camera = o; c.lens = lens
    o.location = pos; o.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    sc.render.film_transparent = transparent; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    sc.render.resolution_x = res; sc.render.resolution_y = int(res * asp); sc.render.filepath = path; bpy.ops.render.render(write_still=True)

for p in PIZZAS:
    if A.id not in ('all', p['id']): continue
    try: base, objs, items = build(p)
    except SystemExit as e: print(p['id'], e); continue
    con = f"textures/contact/{p['id']}.webp"
    if not A.no_contact: contact(p, base, objs)
    json.dump({'base': p['base'], 'contact': con if os.path.exists(f'{ROOT}/public/{con}') else None, 'items': items}, open(f"{ROOT}/public/models/layouts/{p['id']}.json", 'w'), separators=(',', ':'))
    if A.proof or A.still:
        sc = cycles(A.spp if A.still else 24); look(sc)
        f = f"{WORK}/{p['id']}.png"; shoot(sc, f, (0, -3.35, 2.75), (0, -.03, .03), 71, A.res if A.still else 640)
        if A.still:
            from PIL import Image; os.makedirs(f'{ROOT}/public/img', exist_ok=True); Image.open(f).save(f"{ROOT}/public/img/{p['id']}.webp", quality=86)
    print('OK', p['id'], len(items), 'éléments')
