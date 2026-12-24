"""Construit le four, cuit les couches de lumière du feu, exporte le GLB et les textures.
usage : python oven.py [taille=2048] [lumière=1024] [spp=192] [étapes=maps,light,export,look]
Les trois feux (flamme basse, flamme haute sous la voûte, lit de braise) émettent en rouge, vert et bleu purs :
une seule cuisson Cycles donne trois couches d'éclairage global, mélangées ensuite en direct par le site."""
import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
import oven_maps as M

A = sys.argv[1:] + [None] * 4
S = int(A[0] or 2048); SL = int(A[1] or 1024); SPP = int(A[2] or 192); STEPS = (A[3] or 'maps,light,export').split(',')
W = '/home/user/bl/fire/work'; os.makedirs(W, exist_ok=True)
OUT = '/home/user/bl/fire/out'; os.makedirs(OUT, exist_ok=True)
T0 = time.time(); log = lambda *a: print('[%5.0fs]' % (time.time() - T0), *a, flush=True)
M.settle()
NAMES = ['vault', 'arch', 'wall', 'floor', 'logs']
ONLY = os.environ.get('ONLY', ','.join(NAMES)).split(',')


# ------------------------------------------------------------------ 1. cartes
def make_logs(s):
    out = None
    w, h = s // 2, s // 3
    for i, lg in enumerate(M.LOGS):
        u, v = M.grid(w, h); d = M.log_surface(lg, u, v)
        if out is None: out = {k: np.zeros((s, s) + d[k].shape[2:], np.float32) for k in ('height', 'color', 'rough', 'soot', 'ember')}
        cx, cy = i % 2, i // 2
        for k in out: out[k][cy * h:(cy + 1) * h, cx * w:(cx + 1) * w] = d[k]
    return out


def maps():
    for n in ONLY:
        m = make_logs(S) if n == 'logs' else (M.arch(S, S // 2) if n == 'arch' else getattr(M, n)(S))
        np.savez(f'{W}/{n}.npz', **{k: np.asarray(v, np.float32) for k, v in m.items()}); log('carte', n)


# ------------------------------------------------------------------ 2. maillages
def samp(img, u, v):
    h, w = img.shape
    return map_coordinates(img, [np.clip(v * h - .5, 0, h - 1), np.clip(u * w - .5, 0, w - 1)], order=1, mode='nearest')


def quads(nu, nv, flip=False):
    i = np.arange(nu * (nv + 1)).reshape(nv + 1, nu)[:, :-1] if False else None
    a = (np.arange(nv)[:, None] * (nu + 1) + np.arange(nu)[None]).ravel()
    q = np.stack([a, a + 1, a + nu + 2, a + nu + 1], -1)
    return q[:, ::-1] if flip else q


def lin(nu, nv):
    v, u = np.meshgrid(np.linspace(0, 1, nv + 1), np.linspace(0, 1, nu + 1), indexing='ij'); return u.ravel(), v.ravel()


def surf(name, hi):
    """positions, uv, faces. hi : maillage fin pour la cuisson, sinon maillage livré"""
    H = np.load(f'{W}/{name}.npz')['height'] if name != 'logs' else np.load(f'{W}/logs.npz')['height']
    Hs = H if hi else gaussian_filter(H, S / 2048 * 3)
    if name == 'vault':
        nu, nv = (1100, 300) if hi else (200, 56)
        a, b = lin(nu, nv); th = (a * 2 - 1) * np.pi; b = 1 - (1 - b) ** 1.0
        phi = np.interp(b * M.LARC, M._sarc, M._ph)
        u, v = M.dome_uv(phi, th); h = samp(Hs, u, v)
        P = M.dome_pos(phi, th) + M.dome_nrm(phi, th) * h[:, None]
        f = quads(nu, nv, True)
        c = P[f].mean(1); d = ((np.abs(c[:, 0]) < M.HW + .32) & (c[:, 2] > 0))
        yt = M.SPR + (M.TOP - M.SPR + .32) * np.sqrt(np.clip(1 - (c[:, 0] / (M.HW + .32)) ** 2, 0, 1))
        f = f[~(d & (c[:, 1] < yt))]
    elif name == 'arch':
        nu, nv = (900, 420) if hi else (300, 40)
        u, v = lin(nu, nv)
        if not hi:   # davantage de sections autour de l'arête
            k = np.linspace(0, 1, nv + 1); e = (M.RING + .22) / M.SLEN
            w = np.where(k < .7, np.interp(k, [0, .7], [0, e * 1.6]), np.interp(k, [.7, 1], [e * 1.6, 1])); v = np.repeat(w, nu + 1)
        P, N = M.arch_pos(u, v); P = P + N * samp(Hs, u, v)[:, None]; f = quads(nu, nv, True)
    elif name == 'wall':
        n = 480 if hi else 64
        u, v = lin(n, n); x, y = M.wall_xy(u, v)
        P = np.stack([x, y, M.Z_WALL + samp(Hs, u, v)], -1); f = quads(n, n)
        c = P[f].mean(1); g = M.HW + .45
        yt = M.SPR + (M.TOP - M.SPR + .45) * np.sqrt(np.clip(1 - (c[:, 0] / g) ** 2, 0, 1)); f = f[~((np.abs(c[:, 0]) < g) & (c[:, 1] < yt) & (c[:, 1] > -.1))]
    elif name == 'floor':
        ps, uvs, fs, o = [], [], [], 0
        nu, nv = (520, 560) if hi else (70, 76)
        a, b = lin(nu, nv); u, v = a, b * (M.FS - .002) + .0005
        x = (u * 2 - 1) * M.FLOOR_X; z = M.FLOOR_Z0 + v / M.FS * (M.FLOOR_Z1 - M.FLOOR_Z0)
        ps.append(np.stack([x, samp(Hs, u, v), z], -1)); uvs.append(np.stack([u, v], -1)); fs.append(quads(nu, nv, True)); o = len(x)
        nu, nv = (420, 200) if hi else (90, 40)
        a, b = lin(nu, nv); u, v = a * .998 + .001, M.FS + .002 + b * (1 - M.FS - .004)
        X = (u * 2 - 1) * M.SX; Zs = (v - M.FS) / (1 - M.FS) * M.SZ + M.FLOOR_Z1
        # la dalle se replie sur ses bords, arête usée
        rr = .07; ex, ez = np.maximum(np.abs(X) - M.SILL_X, 0), np.maximum(Zs - M.SILL_Z, 0)
        wear = .035 * M.fbm(X * 1.6, Zs * 1.6, oct=3, seed=150)
        def fold(e):
            t = np.clip(e / (rr * np.pi / 2), 0, 1) * np.pi / 2
            return rr * np.sin(t), -rr * (1 - np.cos(t)) - np.maximum(e - rr * np.pi / 2, 0)
        ox, dx_ = fold(ex); oz, dz_ = fold(ez)
        ps.append(np.stack([np.sign(X) * (np.minimum(np.abs(X), M.SILL_X) + ox + wear * (ex > 0)), samp(Hs, u, v) + np.minimum(dx_, dz_), np.minimum(Zs, M.SILL_Z) + oz + wear * (ez > 0)], -1))
        uvs.append(np.stack([u, v], -1)); fs.append(quads(nu, nv, True) + o)
        P = np.concatenate(ps); uv = np.concatenate(uvs); f = np.concatenate(fs); return P, uv, f
    elif name == 'logs':
        ps, uvs, fs, o = [], [], [], 0
        nu, nv = (300, 170) if hi else (56, 26)
        for i, lg in enumerate(M.LOGS):
            a, b = lin(nu, nv)
            if not hi: a = np.interp(a, [0, .16, .84, 1], [0, M.CAPF * 1.1, 1 - M.CAPF * 1.1, 1])
            # bords UV rentrés d'un demi-texel
            d = M.log_surface(lg, a[None], b[None]); d = {k: d[k][0] for k in ('x', 'rad', 'th', 'height')}; r = d['rad'] + d['height']
            q = np.stack([d['x'], r * np.cos(d['th']), r * np.sin(d['th'])], -1)
            ps.append(q @ M.log_xform(lg).T + np.array(lg['c']))
            cx, cy, cw, ch = M.log_cell(i); e = 1.5 / S
            uvs.append(np.stack([cx + e + a * (cw - 2 * e), cy + e + b * (ch - 2 * e)], -1)); fs.append(quads(nu, nv) + o); o += len(a)
        return np.concatenate(ps), np.concatenate(uvs), np.concatenate(fs)
    return P, np.stack([u, v], -1), f


def orient(name, P, uv, f):
    """faces tournées vers l'air"""
    a, b, c = P[f[:, 0]], P[f[:, 1]], P[f[:, 2]]; n = np.cross(b - a, c - a); m = P[f].mean(1)
    if name == 'vault': d = -m
    elif name == 'arch': d = M.arch_pos(uv[f].mean(1)[:, 0], uv[f].mean(1)[:, 1])[1]
    elif name == 'wall': d = np.array([[0, 0, 1.]])
    elif name == 'floor': d = np.array([[0, 1., 0]])
    else:
        k = len(f) // len(M.LOGS); ctr = np.repeat(np.array([l['c'] for l in M.LOGS]), k, 0); d = m - ctr
    good = ((n * d).sum(1) > 0).mean(); log('orientation', name, round(float(good), 3))
    return f if good > .5 else f[:, ::-1]


def coals(n=430):
    """tas de braises : morceaux de charbon anguleux, posés sur un monticule"""
    rs = np.random.default_rng(7)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1); o = bpy.context.object
    V0 = np.array([v.co for v in o.data.vertices]); F0 = np.array([p.vertices[:] for p in o.data.polygons]); bpy.data.objects.remove(o)
    ps, fs, ids, o = [], [], [], 0; k = 0
    while k < n:
        a, q = rs.uniform(0, 2 * np.pi), np.sqrt(rs.uniform()) * 1.08
        x, z = -1.6 + 1.55 * q * np.cos(a), -.75 + 1.75 * q * np.sin(a)
        if np.hypot(x, z) > 3.75: continue
        m = float(M.mound(np.array([[x]]), np.array([[z]]))[0, 0])
        r = rs.uniform(.055, .13) * (1.45 if rs.uniform() < .22 and q < .8 else 1) * (1.1 - .65 * q * q)
        # cube adouci puis coupes planes : cassures nettes du charbon
        V = V0 / np.maximum(np.abs(V0).max(1, keepdims=True) ** .72, 1e-6)
        for _ in range(7):
            d = rs.normal(size=3); d /= np.linalg.norm(d); c = rs.uniform(.42, .80); t = V @ d
            V = V - np.maximum(t - c, 0)[:, None] * d
        V = V * rs.uniform(.65, 1.25, 3) * r
        V = V + (M.fbm(V[:, 0] * 9 + k, V[:, 1] * 9, V[:, 2] * 9, oct=3, seed=400) * r * .22)[:, None] * V / np.maximum(np.linalg.norm(V, axis=1, keepdims=True), 1e-6)
        Q, _ = np.linalg.qr(rs.normal(size=(3, 3))); V = V @ Q.T
        y = m * (.22 + .16 * rs.uniform()) + r * .35
        ps.append(V + [x, y, z]); fs.append(F0 + o); o += len(V0); ids.append(np.full(len(V0), rs.uniform())); k += 1
    return np.concatenate(ps), np.concatenate(fs), np.concatenate(ids)


toB = lambda P: np.stack([P[:, 0], -P[:, 2], P[:, 1]], -1)


def mesh(name, P, f, uv=None, smooth=True):
    me = bpy.data.meshes.new(name); k = f.shape[1]
    me.vertices.add(len(P)); me.vertices.foreach_set('co', toB(P).astype(np.float32).ravel())
    me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel())
    me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, k, dtype=np.int32))
    me.update(calc_edges=True)
    if uv is not None:
        l = me.uv_layers.new(name='UVMap'); q = uv[f.ravel()].astype(np.float32).copy(); q[:, 1] = 1 - q[:, 1]; l.uv.foreach_set('vector', q.ravel())
    me.polygons.foreach_set('use_smooth', np.full(len(f), smooth)); me.validate()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); return ob


def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.samples = SPP; s.render.threads_mode = 'FIXED'; s.render.threads = 2
    s.cycles.max_bounces = 6; s.cycles.diffuse_bounces = 5; s.world = bpy.data.worlds.new('w'); s.world.color = (0, 0, 0); s.world.use_nodes = True
    for n in s.world.node_tree.nodes:
        if n.type == 'BACKGROUND': n.inputs[0].default_value = (0, 0, 0, 1); n.inputs[1].default_value = 0
    s.view_settings.view_transform = 'Standard'; return s


def mat(name, col, rough=.9, emit=None, strength=0, bump=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = .2
    if isinstance(col, bpy.types.Image): t = nt.nodes.new('ShaderNodeTexImage'); t.image = col; nt.links.new(t.outputs[0], b.inputs['Base Color'])
    else: b.inputs['Base Color'].default_value = (*col, 1)
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = strength
    if bump is not None:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bump; k = nt.nodes.new('ShaderNodeBump'); k.inputs['Distance'].default_value = 1.; k.inputs['Strength'].default_value = .6
        nt.links.new(t.outputs[0], k.inputs['Height']); nt.links.new(k.outputs[0], b.inputs['Normal'])
    return m


def fimg(name, a, cs='Non-Color'):
    h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, float_buffer=True); im.colorspace_settings.name = cs
    a = a if a.ndim == 3 else np.repeat(a[..., None], 3, -1)
    im.pixels.foreach_set(np.concatenate([a, np.ones((h, w, 1))], -1).astype(np.float32)[::-1].ravel()); return im


# trois feux : position, rayons, couleur de couche
FIRES = [((-1.85, .95, -.95), (.62, .75, .75), (1, 0, 0), 14.), ((-1.05, 2.02, -.35), (.85, .28, .75), (0, 1, 0), 16.), ((-1.6, .36, -.6), (1.15, .07, 1.3), (0, 0, 1), 8.)]


def fires(gray=False):
    for i, (c, r, col, st) in enumerate(FIRES):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1, location=toB(np.array([c]))[0]); o = bpy.context.object
        o.scale = (r[0], r[2], r[1]); o.name = f'fire{i}'
        o.data.materials.append(mat(f'fire{i}', (0, 0, 0), emit=(1, .42, .10) if gray else col, strength=st))
        o.visible_camera = False
    if not gray:    # lumière tombée au sol de la salle et renvoyée vers la façade
        for loc, sc, st in (((.4, -2.2, 9.0), (2.6, 1.6, .3), .55), ((2.6, 4.2, 10.5), (2., 1.2, 1.2), .50)):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=12, radius=1, location=toB(np.array([loc]))[0]); o = bpy.context.object
            o.scale = sc; o.data.materials.append(mat('salle', (0, 0, 0), emit=(.55, 1., .45), strength=st))



def build(hi, tex=False):
    obs = {}
    # albédo neutre pour les rebonds : suie sombre dans la voûte, enduit clair dehors
    gray = dict(vault=.22, arch=.30, wall=.42, floor=.36, logs=.10)
    for n in NAMES:
        P, uv, f = surf(n, hi); f = orient(n, P, uv, f); o = mesh(n, P, f, uv); obs[n] = o
        if hi:
            d = np.load(f'{W}/{n}.npz')
            hh = d['height']; b = fimg(n + '_h', hh - gaussian_filter(hh, S / 2048 * 2.5)) if S >= 1024 else None
            if tex:
                c = d['color'] * (1 - d['soot'][..., None]) + M.SOOT * d['soot'][..., None] if n not in ('logs',) else d['color']
                m = mat(n, fimg(n + '_c', c), rough=.75, bump=b)
                if n == 'logs':
                    e = fimg('emb', d['ember'][..., None] * np.array([1, .23, .02])); nt = m.node_tree; t = nt.nodes.new('ShaderNodeTexImage'); t.image = e
                    nt.links.new(t.outputs[0], nt.nodes['Principled BSDF'].inputs['Emission Color']); nt.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 5
            else: m = mat(n, (gray[n],) * 3, rough=1, bump=b)
            o.data.materials.append(m)
        log('maillage', n, len(P), len(f))
    P, f, ids = coals(); o = mesh('coals', P, f, None, True); obs['coals'] = o
    o.data.materials.append(mat('coals', (.05,) * 3)); c = o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    col = np.ones((len(P), 4), np.float32); col[:, 1] = ids; c.data.foreach_set('color', col.ravel()); return obs


def bake(ob, size, typ, **kw):
    s = bpy.context.scene; m = ob.data.materials[0]; nt = m.node_tree
    im = bpy.data.images.new('bake', size[0], size[1], float_buffer=True); im.colorspace_settings.name = 'Non-Color'
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; nt.nodes.active = t
    for x in bpy.context.selected_objects: x.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type=typ, margin=6, **kw); a = np.empty(size[0] * size[1] * 4, np.float32); im.pixels.foreach_get(a)
    nt.nodes.remove(t); return a.reshape(size[1], size[0], 4)[::-1, :, :3].copy()


def lights():
    s = setup(); obs = build(True); fires()
    for n in ONLY:
        size = dict(vault=(SL, SL), arch=(SL, SL // 2), wall=(SL, SL), floor=(SL, SL), logs=(SL, SL))[n]
        a = bake(obs[n], size, 'DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}); np.save(f'{W}/{n}_light.npy', a); log('lumière', n, a.max((0, 1)), np.percentile(a, 99, (0, 1)))
        s.cycles.samples = 4
        a = bake(obs[n], size, 'NORMAL', normal_space='OBJECT', normal_r='POS_X', normal_g='POS_Z', normal_b='NEG_Y'); np.save(f'{W}/{n}_nrm.npy', a); s.cycles.samples = SPP
    # occlusion par sommet pour les braises : plus chaud au creux du tas
    s.cycles.samples = 64; o = obs['coals']
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o
    c = o.data.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = c
    bpy.context.scene.world.light_settings.distance = .5
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    a = np.empty(len(o.data.vertices) * 4, np.float32); o.data.color_attributes['ao'].data.foreach_get('color', a); np.save(f'{W}/coals_ao.npy', a.reshape(-1, 4)[:, 0]); log('AO braises', a.reshape(-1, 4)[:, 0].mean())


# ------------------------------------------------------------------ 3. export
def debruit(L, N, r=3, sn=.16):
    """filtre bilatéral guidé par les normales : enlève le grain de Monte-Carlo, garde le relief des briques"""
    out = np.zeros_like(L); w = np.zeros(L.shape[:2] + (1,), np.float32)
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            n2 = np.roll(N, (dy, dx), (0, 1)); l2 = np.roll(L, (dy, dx), (0, 1))
            k = np.exp(-((n2 - N) ** 2).sum(-1, keepdims=True) / (2 * sn * sn) - (dx * dx + dy * dy) / (2 * (r * .6) ** 2)) * (l2.sum(-1, keepdims=True) > 0)
            out += k * l2; w += k
    return out / np.maximum(w, 1e-6)


def save(a, name, size, q, mode='RGB'):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), mode)
    for suf, k in (('', 1), ('-m', 2)):
        i2 = im.resize((size[0] // k, size[1] // k), Image.LANCZOS) if (size[0] // k, size[1] // k) != im.size else im
        i2.save(f'{OUT}/{name}{suf}.webp', quality=q, method=6)


Q = dict(vault=(2048, 74), arch=(1536, 74), wall=(1024, 72), floor=(2048, 72), logs=(1536, 74))
LSCALE = {}


def export():
    import json
    for n in NAMES:
        d = np.load(f'{W}/{n}.npz'); sz, q = Q[n]; ar = .5 if n == 'arch' else 1; size = (sz, int(sz * ar))
        save(np.clip(d['color'], 0, 1) ** (1 / 2.2), n + '_color', size, q)
        half = (size[0] // 2, size[1] // 2)
        # R braise, G rugosité, B suie (ou cendre pour les bûches)
        save(np.stack([d['ember'], d['rough'], d['soot']], -1), n + '_mix', (1024, 1024) if n == 'logs' else half, 70)
        L = np.load(f'{W}/{n}_light.npy'); N = np.load(f'{W}/{n}_nrm.npy')
        L = debruit(L, N)
        k = np.maximum(np.percentile(L, 99.7, (0, 1)), 1e-6) * 1.15; LSCALE[n] = [round(float(x), 5) for x in k]
        save(np.sqrt(np.clip(L / k, 0, 1)), n + '_light', (L.shape[1], L.shape[0]), 84)
        save(N, n + '_normal', half if n != 'logs' else (768, 768), 74)
    json.dump({'light': LSCALE, 'fires': [dict(p=f[0], r=f[1]) for f in FIRES]}, open(f'{OUT}/oven.json', 'w'))
    setup(); obs = build(False)
    ao = np.load(f'{W}/coals_ao.npy'); c = obs['coals'].data.color_attributes['Color']; a = np.empty(len(ao) * 4, np.float32); c.data.foreach_get('color', a); a = a.reshape(-1, 4); a[:, 0] = ao; c.data.foreach_set('color', a.ravel())
    for o in obs.values(): o.data.materials.clear()
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/oven_raw.glb', export_materials='NONE', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_apply=False); log('glb')


# ------------------------------------------------------------------ 4. regard Cycles
def look():
    s = setup(); s.cycles.samples = 24; s.cycles.use_denoising = True; build(True, tex=True); fires(True)
    s.render.resolution_x, s.render.resolution_y = 800, 500; s.view_settings.exposure = 0
    s.view_settings.view_transform = 'AgX'
    from mathutils import Vector
    for i, (p, t, f) in list(enumerate([((.9, 1.25, 12.5), (-.1, 1.0, 0), 40), ((1.3, 1.55, 3.9), (-1.0, .9, -1.2), 28), ((.6, .9, 2.4), (-1.8, .7, -1.0), 38)]))[:int(os.environ.get('N', 3))]:
        c = bpy.data.cameras.new('c'); c.lens = f; o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o)
        a, b = (Vector(toB(np.array([q]))[0]) for q in (p, t)); o.location = a; o.rotation_euler = (b - a).to_track_quat('-Z', 'Y').to_euler(); s.camera = o
        s.render.filepath = f'/home/user/bl/fire/look{i}.png'; bpy.ops.render.render(write_still=True); log('rendu', i)


if 'maps' in STEPS: maps()
if 'light' in STEPS: lights()
if 'export' in STEPS: export()
if 'look' in STEPS: look()
