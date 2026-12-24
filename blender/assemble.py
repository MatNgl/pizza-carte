"""Assemblage : pose les ingrédients sur les bases, écrit layouts + occlusion de contact, rend les images fixes.
python assemble.py <pizzaId|all> [--still] [--no-contact] [--proof]
--garde : reprend la pose déjà écrite (public/models/layouts) sans rien recalculer, pour refaire l'image fixe.
La pose et les ombres de la Diavola viennent de MatNgl/pizza-design (0e91da1) : ne la relancer qu'avec --garde.
"""
import bpy, sys, json, math, os, subprocess, argparse
import numpy as np
from mathutils import Matrix, Quaternion, Vector
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); BL = '/home/user/bl'; WORK = f'{BL}/asm'; os.makedirs(WORK, exist_ok=True)
ap = argparse.ArgumentParser(); ap.add_argument('id'); ap.add_argument('--still', action='store_true'); ap.add_argument('--no-contact', action='store_true')
ap.add_argument('--garde', action='store_true'); ap.add_argument('--proof', action='store_true'); ap.add_argument('--res', type=int, default=1200); ap.add_argument('--spp', type=int, default=64); ap.add_argument('--threads', type=int, default=2)
A = ap.parse_args()
PIZZAS = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', f"import('{ROOT}/src/data/pizzas.js').then(m=>console.log(JSON.stringify(m.PIZZAS)))"]))
C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # glTF -> Blender

# par pizza et par modèle : nombre, rayon max des centres, échelle min/max, enfoncement, inclinaison aléatoire
R = {
 'margherita': {'mozzarella': (13, .66, .8, 1.15, .010, .0), 'basil': (8, .60, .85, 1.1, 0, .22)},
 'tonno': {'tuna': (44, .72, .34, .82, .014, .08), 'red_onion': (9, .68, .75, 1.1, .006, .10), 'olive': (10, .72, .9, 1.1, .006, .12), 'caper': (20, .72, .85, 1.15, .006, .4)},
 'regina': {'ham': (7, .52, .85, 1.05, .010, .03), 'mushroom': (21, .52, .62, 1.18, .005, .06), 'olive': (12, .74, .9, 1.1, .006, .2)},
 'quattro': {'goat_cheese': (5, .56, .82, .92, .012, .02), 'gorgonzola': (8, .64, .8, 1.15, .010, .04), 'parmesan': (20, .66, .75, 1.1, .004, .02)},
 'diavola': {'salami': (14, .68, .92, 1.08, .008, .05), 'olive': (8, .66, .85, 1.0, .010, .3), 'chili': (13, .68, .7, 1.0, .003, .12), 'basil': (5, .5, .8, 1.0, 0, .22)},
 'ortolana': {'eggplant': (6, .56, .9, 1.08, .006, .08), 'zucchini': (10, .62, .9, 1.1, .006, .1), 'pepper': (12, .62, .85, 1.15, .004, .2), 'cherry_tomato': (10, .64, .9, 1.1, .012, .15)},
 'tartufo': {'mushroom': (13, .66, .8, 1.15, .005, .05), 'truffle': (14, .66, .8, 1.15, .002, .03), 'parmesan': (8, .62, .75, 1.05, .002, .04)},
 'parma': {'cherry_tomato': (9, .66, .85, 1.05, .012, .10), 'prosciutto': (6, .50, .8, 1.0, .010, .04), 'arugula': (24, .60, .6, .95, .002, .10), 'parmesan': (9, .60, .38, .62, .002, .04)},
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
    occupancy = np.zeros(N * N); solid = np.zeros(N * N); skipped = 0; hovers = []; vis = []
    # les grosses pièces choisissent leur place en premier ; l'ordre de chute (t) reste celui de la recette
    for L, ing in sorted(enumerate(layers), key=lambda e: e[1]['model'] not in ('goat_cheese', 'prosciutto')):
        if layers[0]['model'] and any(q['model'] == 'prosciutto' for q in layers): L = 0 if ing['model'] == 'prosciutto' else L + (L < [q['model'] for q in layers].index('prosciutto'))  # le jambon tombe d'abord, le reste se pose dessus
        m = ing['model']; cnt, outer, s0, s1, sink, tilt = R[p['id']][m]
        vs = sorted(load(src('top', m)), key=lambda o: o.name)
        # variantes préférées selon la pizza (repli : toutes)
        want = {('parmesan', 'quattro'): lambda n: 'shred' in n, ('olive', 'diavola'): lambda n: 'whole' in n or n[:7] in ('olive_d', 'olive_e'),
                ('olive', 'tonno'): lambda n: 'whole' not in n and n[:7] not in ('olive_d', 'olive_e'), ('chili', 'diavola'): lambda n: 'whole' in n,
                ('basil', 'diavola'): lambda n: 'roast' in n}.get((m, p['id'])) or (lambda n: 'shred' not in n and 'roast' not in n and 'whole' not in n if m in ('parmesan', 'basil') else True)
        pick = [o for o in vs if want(o.name)] or vs
        for o in [o for o in vs if o not in pick]: bpy.data.objects.remove(o)
        vs = pick
        pts = [surface_points(o, 9000, rng) for o in vs]
        placed = []; order = rng.permutation(cnt)
        for i in range(cnt):
            # empreinte réelle : on cherche une place libre ; sinon on rétrécit, sinon on renonce
            vi = i % len(vs); P = pts[vi]; s_ = rng.uniform(s0, s1)
            lim = {'arugula': .5, 'basil': .12, 'parmesan': .05, 'truffle': .06, 'mozzarella': .4, 'ham': .15, 'prosciutto': .3}.get(m, .03)
            if (p['id'], m) == ('quattro', 'parmesan'): lim = .4  # râpé fondu : les voiles se rejoignent
            keepbest = None
            leaf = m in ('basil', 'arugula', 'prosciutto') or (p['id'], m) in (('parma', 'parmesan'), ('regina', 'mushroom'))  # pièces fines et courbes : rien ne doit les transpercer
            for attempt in range(9 if leaf else 5):
                found = None
                for shrink in (1, .88, .76):
                    S = s_ * shrink; rad = np.quantile(np.hypot(P[:, 0], P[:, 2]), .97) * S; best, bs = None, -1e9
                    for _ in range(5):
                        yaw = rng.random() * math.tau; cy, sy = math.cos(yaw), math.sin(yaw)
                        qx = (P[:, 0] * cy + P[:, 2] * sy) * S; qz = (-P[:, 0] * sy + P[:, 2] * cy) * S
                        foot = np.unique(np.c_[np.round(qx / cell), np.round(qz / cell)].astype(int), axis=0); fr = np.quantile(np.hypot(foot[:, 0], foot[:, 1]), .98) * cell
                        for _ in range(70):
                            a = rng.random() * math.tau; d = rng.random() ** (.75 if (p['id'], m) == ('regina', 'mushroom') else .5) * min(outer, max(.12, (.76 if m == 'red_onion' else .85) - fr * (1 if m == 'red_onion' else .9)))
                            if m == 'goat_cheese': a = math.tau * (i + .05 * rng.normal()) / cnt + .5; d = .50 + .02 * rng.normal()
                            x, z = d * math.cos(a), d * math.sin(a)
                            fi = foot[:, 0] + int((x + H) / cell); fj = foot[:, 1] + int((z + H) / cell); ok = (fi >= 0) & (fi < N) & (fj >= 0) & (fj < N)
                            ov = ((occupancy > 0) if m == 'cherry_tomato' else solid)[fj[ok] * N + fi[ok]].mean()  # une tomate ne se perche pas sur le jambon
                            near = min([math.hypot(x - q[0], z - q[1]) - .5 * (rad + q[2]) for q in placed] or [.4])
                            sc = min(near, .3) - 6 * max(0, ov - lim * .3) - .4 * ov + (4 * min(0, near) if m == 'red_onion' else 0)
                            if sc > bs: bs, best = sc, (x, z, yaw, ov, fj[ok] * N + fi[ok])
                    if best[3] <= lim: found = best; s = S; break
                if not found: continue
                x, z, yaw, ov, k0 = found
                G = np.c_[xr[k0] - x, zr[k0] - z, np.ones(len(k0))]; c, *_ = np.linalg.lstsq(G, F[k0], rcond=None)
                up = Vector((-c[0], 1, -c[1])).normalized()
                q = Vector((0, 1, 0)).rotation_difference(up); ta = rng.random() * math.tau
                q = q @ quat((math.cos(ta), 0, math.sin(ta)), (rng.random() - .5) * tilt) @ quat((0, 1, 0), yaw)
                Q = P * s @ np.array(q.to_matrix()).T; Q = Q + [x, 0, z]; k, lo, hi = raster(Q)
                gap = F[k] - lo; on = occupancy[k] > 0; free = ~on; ks = set(k.tolist())
                rim = np.array([not ({c_ - 1, c_ + 1, c_ - N, c_ + N} <= ks) for c_ in k.tolist()])
                if free.sum() > 8:
                    y = float(np.quantile(gap[free], .55 if m == 'mozzarella' else .72)) - sink
                    if (rim & free).sum() > 6: y = min(y, float(np.quantile(gap[rim & free], .35)))  # le contour touche
                    soft = {'tuna': .012, 'mozzarella': .012, 'parmesan': .008, 'truffle': .008, 'ham': .008, 'red_onion': .006}.get(m, .002)
                    y = max(y, float(np.quantile(gap[free], .72)) - sink - soft)  # une rondelle creusée garde son bord relevé
                else: y = -9.
                if on.any(): y = max(y, float(np.quantile(gap[on], .6 if m == 'mozzarella' else .85)))
                y = max(y, float(np.quantile(F[k] - hi, .8 if m == 'mozzarella' else 1 if leaf else .97)) + .003)  # garde-fou : la pièce reste visible, rien ne la traverse
                hover = float(np.quantile(np.maximum(0, y - gap), .35 if leaf else .12))
                if keepbest is None or hover < keepbest[0]: keepbest = (hover, x, y, z, q, s, rad, k, hi)
                if hover < (.012 if leaf else .008): break
            if keepbest is None or keepbest[0] > ({'prosciutto': .10, 'arugula': .08}.get(m, .045) if leaf else .03): skipped += 1; continue
            hover, x, y, z, q, s, rad, k, hi = keepbest; placed.append((x, z, rad)); hovers.append(hover); vis.append((float(np.mean(hi + y > F[k] + .001)), m))
            F[k] = np.maximum(F[k], hi + y); occupancy[k] += 1
            if m not in ('ham', 'prosciutto', 'mozzarella'): solid[k] = 1
            t = (L + (order[i] + rng.random() * .6) / cnt) / len(layers)
            items.append({'n': vs[vi].name.split('.')[0], 'ing': ing['id'], 'p': [round(float(v), 4) for v in (x, y, z)], 'q': [round(v, 4) for v in (q.x, q.y, q.z, q.w)], 's': round(float(s), 3), 't': round(float(min(t, 1)), 3)})
            o = vs[vi].copy(); bpy.context.scene.collection.objects.link(o)
            M = Matrix.Translation((x, y, z)) @ q.to_matrix().to_4x4() @ Matrix.Scale(s, 4); o.matrix_world = C @ M @ C.inverted(); objs.append(o)
        for v in vs: bpy.data.objects.remove(v)
    print('OK pose', p['id'], 'écartés', skipped, 'jour sous le contour max %.3f moyen %.3f' % (max(hovers), sum(hovers) / len(hovers)), 'visible min %.2f %s' % min(vis))
    fine = ('basil', 'arugula', 'prosciutto') + (('mushroom',) if p['id'] == 'regina' else ())
    if any(v < .985 for v, m in vis if m in fine): raise SystemExit('pièce fine transpercée : %s' % ([v for v in vis if v[1] in fine],))
    if min(vis)[0] < (.7 if min(vis)[1] == 'mozzarella' else .8): raise SystemExit('ingrédient enfoui : %s' % (min(vis),))
    return base, objs, items

def kept(p):
    """La pose du site, telle quelle."""
    bpy.ops.wm.read_factory_settings(use_empty=True); base = load(src('base', p['base']))[0]; model = {i['id']: i['model'] for i in p['ing']}
    items = json.load(open(f"{ROOT}/public/models/layouts/{p['id']}.json"))['items']; lib = {}; objs = []
    for it in items:
        m = model[it['ing']]
        if m not in lib: lib[m] = {o.name.split('.')[0]: o for o in load(src('top', m))}
        o = lib[m][it['n']].copy(); bpy.context.scene.collection.objects.link(o); x, y, z, w = it['q']
        M = Matrix.Translation(it['p']) @ Quaternion((w, x, y, z)).to_matrix().to_4x4() @ Matrix.Scale(it['s'], 4); o.matrix_world = C @ M @ C.inverted(); objs.append(o)
    for m in {s.material for s in (sl for o in objs if o.name.startswith('salami') for sl in o.material_slots)}:  # comme sur le site (SHEEN) : pas de voile rosé
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED': n.inputs['Specular IOR Level'].default_value *= .35; n.inputs['Coat Weight'].default_value = 0
    for vs in lib.values():
        for o in vs.values(): bpy.data.objects.remove(o)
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
    r = .30 + .70 * r  # jamais de noir pur : pas de cerne autour des ingrédients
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
    try: base, objs, items = kept(p) if A.garde else build(p)
    except SystemExit as e: print(p['id'], e); continue
    con = f"textures/contact/{p['id']}.webp"
    if not A.no_contact and not A.garde: contact(p, base, objs)
    if not A.garde: json.dump({'base': p['base'], 'contact': con if os.path.exists(f'{ROOT}/public/{con}') else None, 'items': items}, open(f"{ROOT}/public/models/layouts/{p['id']}.json", 'w'), separators=(',', ':'))
    if A.proof or A.still:
        sc = cycles(A.spp if A.still else 24); look(sc)
        if A.proof: shoot(sc, f"{WORK}/{p['id']}_top.png", (0, -.01, 5), (0, 0, 0), 82, 560); shoot(sc, f"{WORK}/{p['id']}_low.png", (0, -4.2, .85), (0, 0, .04), 72, 900, .4)
        f = f"{WORK}/{p['id']}.png"; shoot(sc, f, (0, -3.35, 2.75), (0, -.03, .03), 71, A.res if A.still else 640)
        if A.still:
            from PIL import Image; os.makedirs(f'{ROOT}/public/img', exist_ok=True); Image.open(f).save(f"{ROOT}/public/img/{p['id']}.webp", quality=86)
    print('OK', p['id'], len(items), 'éléments')
