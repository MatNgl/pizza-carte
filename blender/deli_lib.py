"""Shared helpers of the DELI toppings (sheet meshes, painted maps, Cycles light bake, export, proof renders).
Blender space is Z up; the glTF exporter turns it into Y up."""
import bpy, math, os, subprocess, sys, time
import numpy as np
from scipy import ndimage as ndi
from scipy.spatial import cKDTree, Delaunay
from PIL import Image

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = '/home/user/bl/deli'
SRC = OUT + '/src'
WORK = OUT + '/work'
HDRI = '/home/user/bl/hdri'
for d in (SRC, WORK):
    os.makedirs(d, exist_ok=True)

# ------------------------------------------------------------------ maths
def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

def mix(a, b, t):
    a = np.asarray(a, float); b = np.asarray(b, float); t = np.asarray(t, float)
    if a.shape[-1:] == (3,) or b.shape[-1:] == (3,):
        if t.ndim and t.shape[-1:] != (3,) or t.ndim == 0:
            t = t[..., None]
    return a + (b - a) * t

def rgb(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])

def lin(c):
    c = np.clip(c, 0, 1); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)

def srgb(c):
    c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)

def _h(ix, iy, iz, seed):
    h = (ix.astype(np.uint32) * np.uint32(374761393) + iy.astype(np.uint32) * np.uint32(668265263)
         + iz.astype(np.uint32) * np.uint32(2246822519) + np.uint32((seed * 3266489917) & 0xffffffff))
    h = (h ^ (h >> np.uint32(13))) * np.uint32(1274126177)
    h = (h ^ (h >> np.uint32(15))) * np.uint32(2654435761)
    return h ^ (h >> np.uint32(16))

def perlin(x, y, z=0., seed=0):
    x, y, z = np.broadcast_arrays(np.asarray(x, np.float32), np.asarray(y, np.float32), np.asarray(z, np.float32))
    x0 = np.floor(x); y0 = np.floor(y); z0 = np.floor(z)
    fx = x - x0; fy = y - y0; fz = z - z0
    ix = x0.astype(np.int32); iy = y0.astype(np.int32); iz = z0.astype(np.int32)
    q = lambda t: t * t * t * (t * (t * 6 - 15) + 10)
    u, v, w = q(fx), q(fy), q(fz)
    out = 0
    for dx in (0, 1):
        wx = u if dx else 1 - u
        for dy in (0, 1):
            wy = v if dy else 1 - v
            for dz in (0, 1):
                wz = w if dz else 1 - w
                h = _h(ix + dx, iy + dy, iz + dz, seed)
                a = (h & np.uint32(0xffff)).astype(np.float32) * (2 * math.pi / 65536)
                c = (h >> np.uint32(16)).astype(np.float32) / 32768 - 1
                s = np.sqrt(np.maximum(0, 1 - c * c))
                g = np.cos(a) * s * (fx - dx) + np.sin(a) * s * (fy - dy) + c * (fz - dz)
                out = out + wx * wy * wz * g
    return out * 1.6

def fbm(x, y, z=0., freq=1., oct=4, seed=0, gain=.5, lac=2.03):
    a, s, n = 1., 0, 0.
    for o in range(oct):
        s = s + a * perlin(np.asarray(x) * freq, np.asarray(y) * freq, np.asarray(z) * freq, seed + 17 * o)
        n += a; a *= gain; freq *= lac
    return s / n

def ridged(x, y, z=0., freq=1., oct=3, seed=0):
    a, s, n = 1., 0, 0.
    for o in range(oct):
        s = s + a * (1 - np.abs(perlin(np.asarray(x) * freq, np.asarray(y) * freq, np.asarray(z) * freq, seed + 17 * o)) * 2)
        n += a; a *= .5; freq *= 2.1
    return s / n

def worley(x, y, spacing, seed, jitter=1., k=2):
    """Jittered-grid cells: distances (k nearest) in domain units, cell ids and a random value per cell."""
    r = np.random.default_rng(seed)
    lo = min(np.min(x), np.min(y)) - 2 * spacing; hi = max(np.max(x), np.max(y)) + 2 * spacing
    g = np.arange(lo, hi, spacing); gx, gy = np.meshgrid(g, g)
    pts = np.stack([gx.ravel(), gy.ravel()], 1) + r.uniform(-.5, .5, (gx.size, 2)) * spacing * jitter
    d, i = cKDTree(pts).query(np.stack([np.ravel(x), np.ravel(y)], 1), k=k)
    rnd = r.random(len(pts))
    return d.reshape(np.shape(x) + (k,)), i.reshape(np.shape(x) + (k,)), rnd, pts

# ------------------------------------------------------------------ flat sheets
class Sheet:
    """A flat outline (polar function around its centre) painted in one square atlas cell.
    size = world width covered by the cell. Fields are (res,res) arrays, row 0 = v 0."""
    def __init__(self, radius_fn, size, res, cell, aspect=1.):
        self.size, self.res, self.cell = size, res, cell      # cell = (u0, v0, scale)
        self.asp = aspect; ry = int(round(res * aspect))
        t = (np.arange(res) + .5) / res * size - size / 2; ty = (np.arange(ry) + .5) / res * size - size * aspect / 2
        self.X, self.Y = np.meshgrid(t, ty)
        self.rf = radius_fn
        th = np.linspace(-math.pi, math.pi, 1441)
        self._r = np.interp
        rr = radius_fn(th)
        self.poly = np.stack([rr * np.cos(th), rr * np.sin(th)], 1)[:-1]
        self.TH = np.arctan2(self.Y, self.X)
        R = np.hypot(self.X, self.Y)
        inside = R < np.interp(self.TH, th, rr)
        px = size / res
        self.D = np.where(inside, 1, -1) * self._dist(self.X, self.Y)   # signed distance, + inside
        self.R = R; self.px = px

    def _dist(self, x, y):
        if not hasattr(self, '_kd'):
            q = resample(self.poly, 4000); self._kd = cKDTree(q)
        return self._kd.query(np.stack([np.ravel(x), np.ravel(y)], 1))[0].reshape(np.shape(x))

    def sample(self, field, p):
        c = (p + np.array([self.size / 2, self.size * self.asp / 2])) / self.px - .5
        if field.ndim == 3:
            return np.stack([self.sample(field[..., i], p) for i in range(3)], -1)
        return ndi.map_coordinates(field, [c[:, 1], c[:, 0]], order=1, mode='nearest')

    def uv(self, p):
        u0, v0, s = self.cell
        return np.stack([u0 + (p[:, 0] / self.size + .5) * s, v0 + (p[:, 1] / self.size + .5 * self.asp) * s], 1)

    def triangulate(self, n_rim, spacing, rings=(), seed=0, density=None):
        """Rim points + inner offset rings + jittered hex fill -> (points, tris, n_rim)."""
        r = np.random.default_rng(seed)
        rim = resample(self.poly, n_rim)
        pts = [rim]
        inner = 0.
        for d, frac in rings:
            q = resample(self.poly, 4000)
            nrm = inward(q)
            q2 = q + nrm * d
            ok = self._dist(q2[:, 0], q2[:, 1]) > d * .93
            q2 = q2[ok]
            m = int(n_rim * frac)
            q2 = resample(q2, m); pts.append(q2); inner = d
        s = self.size
        hx = np.arange(-s / 2, s / 2, spacing); hy = np.arange(-s * self.asp / 2, s * self.asp / 2, spacing * .866)
        gx, gy = np.meshgrid(hx, hy); gx = gx + (np.arange(len(hy)) % 2)[:, None] * spacing / 2
        p = np.stack([gx.ravel(), gy.ravel()], 1) + r.uniform(-.22, .22, (gx.size, 2)) * spacing
        D = self.sample(self.D, p)
        p = p[D > inner + spacing * .55]
        if density is not None:
            p = p[r.random(len(p)) < self.sample(density, p)]
        pts.append(p)
        P = np.concatenate(pts)
        P, tri = cdt(P, n_rim)
        return P, tri, n_rim

def cdt(P, n_rim):
    """Constrained triangulation of P whose first n_rim points are the closed outline; orientation is ccw."""
    from mathutils import Vector; from mathutils.geometry import delaunay_2d_cdt
    r = delaunay_2d_cdt([Vector(p) for p in P.tolist()], [], [list(range(n_rim))], 1, 1e-7, True)
    V = np.array([v[:] for v in r[0]]); src = [min(o) if o else -1 for o in r[3]]; F = np.array(r[2])
    order = np.argsort([k if k >= 0 else 10 ** 9 for k in src]); order = np.array([k for k in order if src[k] >= 0]); inv = -np.ones(len(V), int); inv[order] = np.arange(len(order))
    assert (np.array(src)[order][:n_rim] == np.arange(n_rim)).all(), 'outline crosses itself'
    F = inv[F]; F = F[(F >= 0).all(1)]; V = V[order]; a = tri_area(V, F); F[a < 0] = F[a < 0][:, ::-1]
    return V, F[np.abs(a) > 1e-12]

def fill_empty(A, empty):
    """Nearest-texel fill so that mip-maps never pull black into the pieces."""
    if not empty.any() or empty.all(): return A
    i = ndi.distance_transform_edt(empty, return_distances=False, return_indices=True); return A[tuple(i)]

def tri_area(P, t):
    a, b, c = P[t[:, 0]], P[t[:, 1]], P[t[:, 2]]
    return .5 * ((b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]))

def resample(poly, n):
    q = np.vstack([poly, poly[:1]])
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]
    t = np.arange(n) / n * s[-1]
    return np.stack([np.interp(t, s, q[:, 0]), np.interp(t, s, q[:, 1])], 1)

def inward(poly):
    t = np.roll(poly, -1, 0) - np.roll(poly, 1, 0)
    n = np.stack([-t[:, 1], t[:, 0]], 1)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)

def vnormals(P, tri):
    n = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]])
    N = np.zeros_like(P)
    for i in range(3):
        np.add.at(N, tri[:, i], n)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)

class M:
    """verts / tris / per-corner uv / per-corner bake uv (bottom faces are parked outside 0..1)."""
    def __init__(self, V, F, UV, UVB=None):
        self.V, self.F, self.UV = np.asarray(V, float), np.asarray(F, int), np.asarray(UV, float)
        self.UVB = self.UV if UVB is None else np.asarray(UVB, float)

def shell(sheet, P2, tri, n_rim, mid, thick, bottom='mirror', bottom_z=None):
    """Close a sheet: top = mid + n*t/2, bottom = mid - n*t/2, rim strip. thick: array per vertex."""
    N = vnormals(mid, tri); t = np.broadcast_to(np.asarray(thick, float), (len(mid),))[:, None]
    top = mid + N * t * .5; bot = mid - N * t * .5
    n = len(mid); V = np.vstack([top, bot]); uv = sheet.uv(P2)
    F = [tri, tri[:, ::-1] + n]; U = [uv[tri], uv[tri[:, ::-1]]]
    UB = [uv[tri], uv[tri[:, ::-1]] - 5]
    i = np.arange(n_rim); j = (i + 1) % n_rim
    out = P2[:n_rim] - inward(P2[:n_rim]) * np.maximum(t[:n_rim], sheet.px * 2)
    uo = sheet.uv(out)
    F += [np.stack([i, i + n, j + n], 1), np.stack([i, j + n, j], 1)]
    U += [np.stack([uv[i], uo[i], uo[j]], 1), np.stack([uv[i], uo[j], uv[j]], 1)]
    UB += U[-2:]
    return M(V, np.vstack(F), np.vstack(U), np.vstack(UB))

def normal_from_height(H, px, strength=1.):
    gy, gx = np.gradient(H * strength, px)
    n = np.stack([-gx, -gy, np.ones_like(H)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)

# ------------------------------------------------------------------ blender
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'
    s.render.threads_mode = 'FIXED'; s.render.threads = 2
    s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True
    return s

def to_obj(name, m, mat=None, smooth=True, bakeuv=False):
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(m.V)); me.vertices.foreach_set('co', m.V.astype(np.float32).ravel())
    nf = len(m.F); me.loops.add(nf * 3); me.polygons.add(nf)
    me.loops.foreach_set('vertex_index', m.F.astype(np.int32).ravel())
    me.polygons.foreach_set('loop_start', np.arange(nf, dtype=np.int32) * 3)
    me.update(calc_edges=True)
    l = me.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', m.UV.astype(np.float32).ravel())
    if bakeuv:
        l2 = me.uv_layers.new(name='bake'); l2.data.foreach_set('uv', m.UVB.astype(np.float32).ravel())
        me.uv_layers.active = l2
    me.polygons.foreach_set('use_smooth', np.full(nf, smooth)); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    if mat: me.materials.append(mat)
    return o

def np_image(name, a, color=True):
    h, w = a.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=False, float_buffer=not color, is_data=not color)
    b = np.ones((h, w, 4), np.float32); b[..., :3] = a if a.ndim == 3 else a[..., None]
    im.pixels.foreach_set(b.ravel()); im.update(); return im

def bake_light(meshes, full, albedo, sss=0., radius=(1, .6, .4), ground=(.45, .16, .06), samples=48, blur=1.0,
               thin=False, spread=.7):
    """White-furnace Cycles bake (diffuse + subsurface + bounce of a tomato-coloured ground): returns the RGB factor
    to multiply the linear albedo with. The mean albedo is used in the bake, so noise can be filtered safely."""
    res = 512; up = full // res          # light is low frequency: half-resolution bake, filtered then enlarged
    s = reset(); s.cycles.samples = samples; s.cycles.max_bounces = 6; s.cycles.diffuse_bounces = 5
    s.world.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
    acc = 0
    mat = bpy.data.materials.new('bk'); mat.use_nodes = True; nt = mat.node_tree
    b = nt.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*albedo, 1)
    b.inputs['Specular IOR Level'].default_value = 0; b.inputs['Roughness'].default_value = 1
    if sss:
        b.inputs['Subsurface Weight'].default_value = 1; b.inputs['Subsurface Scale'].default_value = sss
        b.inputs['Subsurface Radius'].default_value = radius
    im = bpy.data.images.new('L', res, res, alpha=False, float_buffer=True, is_data=True)
    ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = im; nt.nodes.active = ti
    gm = bpy.data.materials.new('gr'); gm.use_nodes = True
    g = gm.node_tree.nodes['Principled BSDF']; g.inputs['Base Color'].default_value = (*ground, 1); g.inputs['Specular IOR Level'].default_value = 0
    sides = (1, -1) if thin else (1,)
    for side in sides:
        objs = []
        for i, m in enumerate(meshes):
            mm = m if side == 1 else M(m.V, m.F[:, ::-1], m.UV[:, ::-1], m.UVB[:, ::-1])
            o = to_obj('b%d' % i, mm, mat, bakeuv=True); o.location = (i * 5, 0, 0); objs.append(o)
            bpy.ops.mesh.primitive_plane_add(size=4, location=(i * 5, 0, min(-.002, m.V[:, 2].min() - .003))); bpy.context.object.data.materials.append(gm)
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        s.render.bake.margin = 8; s.render.bake.margin_type = 'EXTEND'
        bpy.ops.object.bake(type='COMBINED', use_clear=True)
        a = np.empty(res * res * 4, np.float32); im.pixels.foreach_get(a)
        acc = acc + a.reshape(res, res, 4)[..., :3] / len(sides)
        for o in list(bpy.context.scene.objects): bpy.data.objects.remove(o)
    L = acc / np.maximum(np.asarray(albedo), 1e-3)
    L = fill_empty(L, L.sum(-1) < 1e-3); L = ndi.median_filter(L, size=(3, 3, 1))
    L = ndi.gaussian_filter(L, (blur, blur, 0))
    if up > 1: L = np.stack([ndi.zoom(L[..., c], up, order=1, grid_mode=True, mode='nearest') for c in range(3)], -1)
    return np.clip(L, 0, 1.25)

def make_material(name, tex, clearcoat=0., cc_rough=.1, sheen=None, specular=.5, double=False, normal_strength=1.):
    """tex: dict base (sRGB float), normal (unit vectors), rough. Returns a material the exporter understands."""
    ims = {}
    ims['base'] = np_image(name + '_color', tex['base'])
    ims['normal'] = np_image(name + '_normal', tex['normal'] * .5 + .5, False)
    r = np.clip(tex['rough'], .02, 1); orm = np.stack([np.ones_like(r), r, np.zeros_like(r)], -1)
    ims['orm'] = np_image(name + '_orm', orm, False)
    for k, im in ims.items():
        im.filepath_raw = f'{WORK}/{name}_{k}.png'; im.file_format = 'PNG'; im.save()
    for k in ims:
        ims[k] = bpy.data.images.load(f'{WORK}/{name}_{k}.png', check_existing=False); ims[k].name = f'{name}_{k}'
        if k != 'base': ims[k].colorspace_settings.name = 'Non-Color'
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; L = nt.links
    b = nt.nodes['Principled BSDF']; t = {}
    for k, im in ims.items():
        t[k] = nt.nodes.new('ShaderNodeTexImage'); t[k].image = im
    L.new(t['base'].outputs[0], b.inputs['Base Color'])
    sp = nt.nodes.new('ShaderNodeSeparateColor'); L.new(t['orm'].outputs[0], sp.inputs[0])
    L.new(sp.outputs[1], b.inputs['Roughness']); L.new(sp.outputs[2], b.inputs['Metallic'])
    nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs[0].default_value = normal_strength
    L.new(t['normal'].outputs[0], nm.inputs[1]); L.new(nm.outputs[0], b.inputs['Normal'])
    if clearcoat:
        b.inputs['Coat Weight'].default_value = clearcoat; b.inputs['Coat Roughness'].default_value = cc_rough
    if sheen:
        b.inputs['Sheen Weight'].default_value = sheen[0]; b.inputs['Sheen Roughness'].default_value = sheen[1]
        b.inputs['Sheen Tint'].default_value = (*sheen[2], 1)
    b.inputs['Specular IOR Level'].default_value = specular
    m.use_backface_culling = not double
    return m

def export_glb(name, objs, path=None):
    path = path or f'{SRC}/{name}.glb'
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format='GLB', export_yup=True,
                              export_apply=False, export_animations=False, export_image_format='AUTO')
    return path

def compress(name, dst, budget_kb, size=1024, qmax=88):
    r = subprocess.run(['node', REPO + '/blender/deli_compress.mjs', f'{SRC}/{name}.glb', dst, str(budget_kb), str(size), str(qmax)],
                       capture_output=True, text=True, cwd=REPO)
    print(r.stdout.strip(), r.stderr.strip()[-1500:]); assert r.returncode == 0

def finish(name, meshes, tex, budget=215, size=1024, qmax=88, names=None, **mat):
    """meshes: list of M in a.. order, tex: atlas maps. Writes the source GLB, then the compressed one."""
    reset(); m = make_material(name, tex, **mat); objs = []
    for i, me in enumerate(meshes):
        o = to_obj(names[i] if names else f'{name}_{"abcdefgh"[i]}', me, m); objs.append(o)
        z = me.V[:, 2]; e = np.ptp(me.V, axis=0)
        print(f'  {o.name}: {len(me.F)} tris, {len(me.V)} verts, size {e[0]:.3f} x {e[1]:.3f}, y {z.min():.4f}..{z.max():.4f}')
    export_glb(name, objs)
    dst = f'{REPO}/public/models/toppings/{name}.glb'; os.makedirs(os.path.dirname(dst), exist_ok=True)
    compress(name, dst, budget, size, qmax)

def atlas(cells, res):
    """cells: list of (row0,col0,array)."""
    a0 = cells[0][2]; A = np.zeros((res, res) + a0.shape[2:])
    for r, c, a in cells: A[r:r + a.shape[0], c:c + a.shape[1]] = a
    return A

# ------------------------------------------------------------------ folding
def bend(P, slope, n=140):
    """Isometric bending along x: slope(s, y) is the angle of the sheet at arc length s. Returns the mid surface."""
    x0 = P[:, 0].min(); u = (np.arange(n) + .5) / n; s = x0 + (P[:, 0] - x0)[:, None] * u; y = np.repeat(P[:, 1:2], n, 1)
    ds = ((P[:, 0] - x0) / n)[:, None]; th = slope(s, y)
    return np.stack([x0 + (np.cos(th) * ds).sum(1), P[:, 1], (np.sin(th) * ds).sum(1)], 1)

# ------------------------------------------------------------------ melted patches (free outline: tongues, strands, holes)
def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)

def capsule(X, Y, a, b, r0, r1, sag=0.):
    """Distance to a tapered, slightly curved strand from a to b."""
    a, b = np.array(a, float), np.array(b, float); d = b - a; L = np.hypot(*d); d = d / L; px, py = X - a[0], Y - a[1]
    t = np.clip((px * d[0] + py * d[1]) / L, 0, 1); o = -px * d[1] + py * d[0] - sag * L * 4 * t * (1 - t)
    al = px * d[0] + py * d[1]; e = np.maximum(np.maximum(-al, al - L), 0)
    return np.hypot(o, e) - (r0 + (r1 - r0) * t)

class Patch(Sheet):
    def __init__(self, sd_fn, size, res, cell):
        self.size, self.res, self.cell, self.asp = size, res, cell, 1.
        t = (np.arange(res) + .5) / res * size - size / 2; self.X, self.Y = np.meshgrid(t, t); self.px = size / res
        sd = sd_fn(self.X, self.Y); ins = sd < 0
        l, n = ndi.label(ins); k = np.bincount(l.ravel()); k[0] = 0; ins = k[l] > 60
        D = ndi.distance_transform_edt(ins) - ndi.distance_transform_edt(~ins); self.D = ndi.gaussian_filter(D, 1.6) * self.px
    def triangulate(self, spacing, seed, offsets=(-.004, .006, .015)):
        """Contour-following points at given depths + hex fill; triangles outside the contour are dropped."""
        r = np.random.default_rng(seed); gy, gx = np.gradient(self.D, self.px); pts = np.zeros((0, 2)); st = np.stack([self.X, self.Y], -1)
        def thin(q, sp, pts):
            q = q[r.permutation(len(q))]
            if len(pts): q = q[cKDTree(pts).query(q)[0] > sp]
            t = cKDTree(q); alive = np.ones(len(q), bool)
            for i in range(len(q)):
                if alive[i]:
                    nb = np.array(t.query_ball_point(q[i], sp)); alive[nb[nb > i]] = False
            return np.vstack([pts, q[alive]])
        for o in offsets:
            m = np.abs(self.D - o) < self.px * .9; g = np.stack([gx, gy], -1)[m]; g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6)
            pts = thin(st[m] + g * (o - self.D[m])[:, None], spacing * (.62 if o <= .006 else .8), pts)
        s = self.size; hx = np.arange(-s / 2, s / 2, spacing); hy = np.arange(-s / 2, s / 2, spacing * .866); qx, qy = np.meshgrid(hx, hy); qx = qx + (np.arange(len(hy)) % 2)[:, None] * spacing / 2
        p = np.stack([qx.ravel(), qy.ravel()], 1) + r.uniform(-.2, .2, (qx.size, 2)) * spacing; p = p[self.sample(self.D, p) > offsets[-1]]; p = p[cKDTree(pts).query(p)[0] > spacing * .66]
        P = np.vstack([pts, p]); tri = Delaunay(P).simplices; c = P[tri].mean(1); a = tri_area(P, tri); keep = (self.sample(self.D, c) > min(offsets) * .9) & (np.abs(a) > 1e-10)
        tri = tri[keep]; a = a[keep]; tri[a < 0] = tri[a < 0][:, ::-1]; u = np.unique(tri); inv = np.zeros(len(P), int); inv[u] = np.arange(len(u)); return P[u], inv[tri]

CELLS4 = [(0, 0, .5), (.5, 0, .5), (0, .5, .5), (.5, .5, .5)]
def grid4(arrs):
    n = arrs[0].shape[0]
    return atlas([(int(v * 2 * n), int(u * 2 * n), a) for (u, v, _), a in zip(CELLS4, arrs)], 2 * n)
