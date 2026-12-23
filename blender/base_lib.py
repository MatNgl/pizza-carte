"""Shared toolbox for the pizza bases and the board: resolution independent noise,
unrolled (radial arc length) mapping, UV rasteriser, GLB writer, Cycles AO bake."""
import os
os.environ.setdefault('OMP_NUM_THREADS', '2')
os.environ.setdefault('OPENBLAS_NUM_THREADS', '2')
import io, json, struct
import numpy as np
from scipy import ndimage as ndi
from scipy.interpolate import CubicSpline
from scipy.fft import irfft2, next_fast_len
from PIL import Image

F = np.float32
DISC = 0.488                      # radius of the top island in UV0
UNDER_C, UNDER_R = 0.922, 0.070   # underside island (centre u=v, radius)


# ---------------------------------------------------------------- helpers
def smooth(a, b, x):
    k = np.clip((x - a) / (b - a), 0, 1)
    return k * k * (3 - 2 * k)

def mix(a, b, k):
    return a + (b - a) * k

def smax(a, b, k):
    h = np.clip(.5 + .5 * (a - b) / k, 0, 1)
    return b + (a - b) * h + k * h * (1 - h)

def lin(hexa):
    h = hexa.lstrip('#')
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4).astype(F)

def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)

def ramp(x, stops):
    """stops: [(pos, '#hex'), ...] interpolated in linear light."""
    xs = [s[0] for s in stops]; cs = np.array([lin(s[1]) for s in stops])
    return np.stack([np.interp(x, xs, cs[:, i]) for i in range(3)], -1).astype(F)

def tint(col, hexa, k):
    return col + (lin(hexa) - col) * k[..., None]


# ---------------------------------------------------------------- noise
class Noise:
    """Band limited periodic noise built in frequency space: identical design at any resolution."""
    def __init__(self, N, dom, seed):
        self.N, self.dom, self.seed, self.n = N, dom, seed, 0

    def __call__(self, lo, hi=None, beta=1.0, seed=None, aniso=None):
        """wavelengths from lo (coarse) to hi (fine), in units. Unit std, zero mean."""
        if seed is None:
            self.n += 1; seed = self.n
        hi = hi or lo * .6
        k0, k1 = self.dom / lo, self.dom / hi
        K = int(np.ceil(k1 * 1.3)) + 1
        rng = np.random.default_rng([self.seed, seed])
        kk = np.arange(-K, K + 1)
        ky, kx = np.meshgrid(kk, np.arange(0, K + 1), indexing='ij')
        k = np.hypot(kx, ky) + 1e-6
        amp = np.where(k < k0, np.exp(-((k - k0) / (.35 * k0)) ** 2), 1) * np.where(k > k1, np.exp(-((k - k1) / (.15 * k1)) ** 2), 1)
        amp = amp * k ** (-(beta + 1)) * (k > .5)
        sp = (rng.standard_normal(k.shape) + 1j * rng.standard_normal(k.shape)) * amp
        N = self.N
        out = np.zeros((N, N // 2 + 1), np.complex64)
        m = min(K, N // 2 - 1)
        sel = np.abs(kk) <= m
        out[np.ix_(kk[sel] % N, np.arange(0, m + 1))] = sp[sel][:, :m + 1]
        img = irfft2(out, s=(N, N), workers=2).astype(F)
        std = np.sqrt((amp ** 2).sum() * 4 / 1) / N ** 2 * 1.0
        return img / (std + 1e-30) * 1.0


def ring_noise(rng, th, kmin, kmax, beta=1.0):
    o = np.zeros_like(th)
    tot = 0
    for k in range(kmin, kmax + 1):
        a = k ** -beta; tot += a * a / 2
        o += a * np.cos(k * th + rng.uniform(0, 6.283))
    return o / np.sqrt(tot)


def warp(img, dx, dy):
    """sample img at pixel offsets."""
    N = img.shape[0]
    r, c = np.meshgrid(np.arange(N, dtype=F), np.arange(N, dtype=F), indexing='ij')
    return ndi.map_coordinates(img, [r + dy, c + dx], order=1, mode='grid-wrap').astype(F)

def blur(img, s):
    return ndi.gaussian_filter(img, s, mode='nearest', truncate=3) if s > .25 else img


# ---------------------------------------------------------------- unrolled base surface
class Surface:
    """Profile curve swept around Y, unrolled on the UV disc by arc length.
    knots(theta) -> (r[K,T], y[K,T]); i_edge = knot of the inner crust edge, i_end = last visible knot."""
    def __init__(self, N, knots, i_edge, i_end, nt=1440, ns=700, ext=1.05):
        self.N = N
        th = np.linspace(0, 2 * np.pi, nt, endpoint=False)
        r, y = knots(th)
        ch = np.hypot(np.diff(r, axis=0), np.diff(y, axis=0)).mean(1)
        kn = np.r_[0, np.cumsum(ch)]
        cs = CubicSpline(kn, np.stack([r, y], -1), axis=0)
        fine = np.linspace(0, kn[-1], 3000)
        C = cs(fine)
        s = np.concatenate([np.zeros((1, nt)), np.cumsum(np.hypot(*np.moveaxis(np.diff(C, axis=0), -1, 0)), axis=0)])
        S_end = np.array([np.interp(kn[i_end], fine, s[:, j]) for j in range(nt)])
        S_in = np.array([np.interp(kn[i_edge], fine, s[:, j]) for j in range(nt)])
        self.L = float(S_end.mean())
        self.S_in, self.S_end, self._th = S_in, S_end, th
        t = np.linspace(0, ext, ns)
        tab = np.empty((ns, nt, 3))
        for j in range(nt):
            sj = t * S_end[j]
            tab[:, j, 0] = np.interp(sj, s[:, j], C[:, j, 0])
            tab[:, j, 1] = np.interp(sj, s[:, j], C[:, j, 1])
            tab[:, j, 2] = sj - S_in[j]
        y0 = y[0].mean()                  # flat pole: the spline ripples a little on the floor, never let it reach the centre
        tab[..., 1] = y0 + (tab[..., 1] - y0) * smooth(.04, .35, tab[..., 0])
        self.dom = self.L / DISC          # size of the full UV square in units
        self.px = self.dom / N            # units per pixel
        g = (np.arange(N) + .5) / N - .5
        V, U = np.meshgrid(g, g, indexing='ij')
        self.X = (U * self.dom).astype(F); self.Z = (V * self.dom).astype(F)
        rho = np.hypot(U, V)
        self.t = (rho / DISC).astype(F)
        self.th = np.arctan2(V, U)
        ci = np.clip(self.t, 0, ext) / ext * (ns - 1)
        cj = (self.th % (2 * np.pi)) / (2 * np.pi) * nt
        def samp(a):
            pad = np.concatenate([a[:, -4:], a, a[:, :4]], 1)
            return ndi.map_coordinates(pad, [ci, cj + 4], order=3, mode='nearest').astype(F)
        rr, yy, self.e = samp(tab[..., 0]), samp(tab[..., 1]), samp(tab[..., 2])
        self.r = rr
        c, sn = np.cos(self.th), np.sin(self.th)
        self.P0 = np.stack([rr * c, yy, rr * sn], -1).astype(F)
        self.inside = self.t <= 1.0
        self.N0 = grid_normal(self.P0)
        self.r_end = lambda a: np.interp(a % (2 * np.pi), th, np.array([np.interp(S_end[j], s[:, j], C[:, j, 0]) for j in range(nt)]), period=2 * np.pi)


    def at(self, th, e):
        """plane position (x, z, in units) of a point at angle th and arc distance e from the inner crust edge."""
        q = lambda a: np.interp(np.asarray(th) % (2 * np.pi), self._th, a, period=2 * np.pi)
        p = (q(self.S_in) + e) / q(self.S_end) * self.L
        return p * np.cos(th), p * np.sin(th)


def grid_normal(P):
    du = np.empty_like(P); dv = np.empty_like(P)
    du[:, 1:-1] = P[:, 2:] - P[:, :-2]; du[:, 0] = du[:, 1]; du[:, -1] = du[:, -2]
    dv[1:-1] = P[:-2] - P[2:]; dv[0] = dv[1]; dv[-1] = dv[-2]    # towards decreasing row
    n = np.cross(du, dv)
    return (n / (np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12)).astype(F)


# ---------------------------------------------------------------- low poly mesh
def radial_mesh(P, rings, under_r_end, under_rings=(1, .7, .35), sigma=None):
    """rings: [(t, segments)], sampled from the hi-res position map P. Adds the flat underside island."""
    N = P.shape[0]
    pos, uv, idx, ring_ids = [], [], [], []
    def add(p, u):
        pos.extend(p); uv.extend(u)
    n = 0
    for t, seg in rings:
        if t == 0:
            u = np.array([[.5, .5]])
        else:
            a = np.arange(seg) / seg * 2 * np.pi
            u = np.stack([.5 + DISC * t * np.cos(a), .5 + DISC * t * np.sin(a)], -1)
        s = sigma(t, seg) if sigma else 0
        uv.append(u); ring_ids.append((n, len(u), s)); n += len(u)
    UV = np.concatenate(uv)
    pc = [UV[:, 1] * N - .5, UV[:, 0] * N - .5]
    pos = np.empty((n, 3))
    levels = sorted(set(r[2] for r in ring_ids))
    for s in levels:
        B = np.stack([blur(P[..., i], s) for i in range(3)], -1)
        for st, cnt, s2 in ring_ids:
            if s2 == s:
                for i in range(3):
                    pos[st:st + cnt, i] = ndi.map_coordinates(B[..., i], [pc[0][st:st + cnt], pc[1][st:st + cnt]], order=1)
    def strip(a, na, b, nb):
        T = []
        if na == 1:
            return [(a, b + (i + 1) % nb, b + i) for i in range(nb)]
        if na == nb:
            for i in range(na):
                j = (i + 1) % na
                if i % 2:
                    T += [(a + i, b + j, b + i), (a + i, a + j, b + j)]
                else:
                    T += [(a + i, a + j, b + i), (a + j, b + j, b + i)]
            return T
        assert nb == 2 * na
        for i in range(na):
            j = (i + 1) % na
            T += [(a + i, b + 2 * i + 1, b + 2 * i), (a + i, a + j, b + 2 * i + 1), (a + j, b + (2 * i + 2) % nb, b + 2 * i + 1)]
        return T
    for (a, na, _), (b, nb, _) in zip(ring_ids[:-1], ring_ids[1:]):
        idx += strip(a, na, b, nb)
    # underside: shares position (not uv) with the last ring
    la, ln, _ = ring_ids[-1]
    seg = ln
    a = np.arange(seg) / seg * 2 * np.pi
    prev = None
    P2, U2 = [], []
    base = n
    for k, f in enumerate(under_rings):
        sg = seg >> k
        a = np.arange(sg) / sg * 2 * np.pi
        if k == 0:
            p = pos[la:la + ln].copy()
        else:
            re = under_r_end(a) * f
            p = np.stack([re * np.cos(a), np.full(sg, .002 if k else 0), re * np.sin(a)], -1)
        u = np.stack([UNDER_C + UNDER_R * f * np.cos(a), UNDER_C - UNDER_R * f * np.sin(a)], -1)
        P2.append(p); U2.append(u)
        cur = (base, sg); base += sg
        if prev:
            idx += [(i, k2, j) for i, j, k2 in strip(cur[0], cur[1], prev[0], prev[1])]
        prev = cur
    P2.append(np.array([[0, .002, 0]])); U2.append(np.array([[UNDER_C, UNDER_C]]))
    idx += [(base, prev[0] + i, prev[0] + (i + 1) % prev[1]) for i in range(prev[1])]
    pos = np.concatenate([pos] + P2); UV = np.concatenate([UV] + U2)
    idx = np.array(idx, np.int64)
    # vertex normals (angle independent, area weighted), welded across the uv seam
    fn = np.cross(pos[idx[:, 1]] - pos[idx[:, 0]], pos[idx[:, 2]] - pos[idx[:, 0]])
    nr = np.zeros_like(pos)
    for i in range(3):
        np.add.at(nr, idx[:, i], fn)
    w = nr[la:la + ln] + nr[n:n + ln]
    nr[la:la + ln] = w; nr[n:n + ln] = w
    nr /= np.linalg.norm(nr, axis=1, keepdims=True) + 1e-12
    return pos.astype(F), nr.astype(F), UV.astype(F), idx


def raster(uvpx, idx, attrs, N, zmax=None):
    """rasterise triangles (coords in pixels, x=col y=row) with attribute interpolation.
    zmax: index of attribute to keep the maximum of (for height maps)."""
    out = np.zeros((N, N, attrs.shape[1]), F)
    hit = np.zeros((N, N), bool)
    tid = np.full((N, N), -1, np.int32)
    A = uvpx[idx]
    lo = np.clip(np.ceil(A.min(1) - .51).astype(int), 0, N); hi = np.clip(np.floor(A.max(1) + .51).astype(int) + 1, 0, N)
    D = attrs[idx]
    for f in range(len(idx)):
        x0, y0 = lo[f]; x1, y1 = hi[f]
        if x1 <= x0 or y1 <= y0:
            continue
        (ax, ay), (bx, by), (cx, cy) = A[f]
        d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-12:
            continue
        xs = np.arange(x0, x1)[None, :]; ys = np.arange(y0, y1)[:, None]
        w0 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d
        w1 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d
        w2 = 1 - w0 - w1
        m = (w0 >= -1e-3) & (w1 >= -1e-3) & (w2 >= -1e-3)
        if not m.any():
            continue
        v = w0[..., None] * D[f, 0] + w1[..., None] * D[f, 1] + w2[..., None] * D[f, 2]
        if zmax is not None:
            m &= ~hit[y0:y1, x0:x1] | (v[..., zmax] > out[y0:y1, x0:x1, zmax])
        out[y0:y1, x0:x1][m] = v[m]; hit[y0:y1, x0:x1][m] = True; tid[y0:y1, x0:x1][m] = f
    return out, hit, tid


def tangent_normals(Nhi, pos, nr, uv, idx, N):
    """object space hi-res normals -> tangent space of the low mesh. (glTF, +Y green)"""
    p = pos[idx]; u = np.stack([uv[:, 0], -uv[:, 1]], -1)[idx]
    e1, e2 = p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]
    d1, d2 = u[:, 1] - u[:, 0], u[:, 2] - u[:, 0]
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]
    T = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) * np.sign(det)[:, None]
    vt = np.zeros_like(pos)
    for i in range(3):
        np.add.at(vt, idx[:, i], T)
    vt /= np.linalg.norm(vt, axis=1, keepdims=True) + 1e-12
    A, hit, tid = raster(uv * N - .5, idx, np.concatenate([nr, vt], 1), N)
    n = A[..., :3]; t = A[..., 3:]
    n = n / (np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9)
    t = t - n * (t * n).sum(-1, keepdims=True); t /= np.linalg.norm(t, axis=-1, keepdims=True) + 1e-9
    b = np.cross(n, t)
    m = np.stack([(Nhi * t).sum(-1), (Nhi * b).sum(-1), (Nhi * n).sum(-1)], -1)
    m[..., 2] = np.maximum(m[..., 2], .08)
    m /= np.linalg.norm(m, axis=-1, keepdims=True) + 1e-9
    m[~hit] = (0, 0, 1)
    return m, hit


def dilate(img, hit, it=None):
    i = ndi.distance_transform_edt(~hit, return_distances=False, return_indices=True)
    return img[tuple(i)]


# ---------------------------------------------------------------- IO
def png(arr, path):
    a = (np.clip(arr, 0, 1) * 255 + .5).astype(np.uint8)
    Image.fromarray(a).save(path, compress_level=4)

def write_glb(path, node, pos, nr, uv, idx, maps, rough=1.0, name='mat'):
    """maps: dict(base=png path, normal=..., orm=...)"""
    buf = bytearray(); views = []; acc = []
    def view(b, target=None):
        while len(buf) % 4: buf.append(0)
        v = {'buffer': 0, 'byteOffset': len(buf), 'byteLength': len(b)}
        if target: v['target'] = target
        buf.extend(b); views.append(v); return len(views) - 1
    def access(a, typ, comp, target, mm=False):
        d = {'bufferView': view(a.tobytes(), target), 'componentType': comp, 'count': len(a), 'type': typ}
        if mm: d['min'] = a.min(0).tolist(); d['max'] = a.max(0).tolist()
        acc.append(d); return len(acc) - 1
    ip = access(pos.astype('<f4'), 'VEC3', 5126, 34962, True)
    inn = access(nr.astype('<f4'), 'VEC3', 5126, 34962)
    iu = access(uv.astype('<f4'), 'VEC2', 5126, 34962)
    ii = access(idx.reshape(-1).astype('<u4'), 'SCALAR', 5125, 34963)
    images = [{'mimeType': 'image/png', 'name': k, 'bufferView': view(open(maps[k], 'rb').read())} for k in ('base', 'normal', 'orm')]
    g = {'asset': {'version': '2.0', 'generator': 'brace-viva base.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}],
         'nodes': [{'name': node, 'mesh': 0}],
         'meshes': [{'name': node, 'primitives': [{'attributes': {'POSITION': ip, 'NORMAL': inn, 'TEXCOORD_0': iu}, 'indices': ii, 'material': 0}]}],
         'materials': [{'name': name, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicRoughnessTexture': {'index': 2}, 'metallicFactor': 0.0, 'roughnessFactor': rough},
                        'normalTexture': {'index': 1}, 'occlusionTexture': {'index': 2}}],
         'textures': [{'source': i, 'sampler': 0} for i in range(3)],
         'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
         'images': images, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': 0}]}
    while len(buf) % 4: buf.append(0)
    g['buffers'][0]['byteLength'] = len(buf)
    j = json.dumps(g).encode(); j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(buf)))
        f.write(struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(buf), b'BIN\0') + bytes(buf))


# ---------------------------------------------------------------- Cycles AO on the displaced surface
def bake_ao(P, inside, size=1024, samples=48, dist=.35, stride=2, ground=None):
    """AO of the hi-res displaced surface, baked by Cycles in UV0. P in glTF axes."""
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = samples
    sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
    N = P.shape[0]
    Q = P[::stride, ::stride]; I = inside[::stride, ::stride]
    n = Q.shape[0]
    ids = np.arange(n * n).reshape(n, n)
    ok = I[:-1, :-1] & I[1:, :-1] & I[:-1, 1:] & I[1:, 1:]
    q = np.stack([ids[:-1, :-1], ids[1:, :-1], ids[1:, 1:], ids[:-1, 1:]], -1)[ok]
    v = Q.reshape(-1, 3)
    me = bpy.data.meshes.new('hi')
    me.vertices.add(len(v)); me.vertices.foreach_set('co', np.stack([v[:, 0], -v[:, 2], v[:, 1]], -1).astype(F).ravel())
    me.loops.add(q.size); me.loops.foreach_set('vertex_index', q.ravel().astype(np.int32))
    me.polygons.add(len(q)); me.polygons.foreach_set('loop_start', (np.arange(len(q)) * 4).astype(np.int32))
    uvl = me.uv_layers.new(name='uv')
    c = (np.arange(n) * stride + .5) / N
    vv, uu = np.meshgrid(1 - c, c, indexing='ij')
    uv = np.stack([uu, vv], -1).reshape(-1, 2)[q.ravel()]
    uvl.data.foreach_set('uv', uv.astype(F).ravel())
    me.update(); me.validate()
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    ob = bpy.data.objects.new('hi', me); sc.collection.objects.link(ob)
    if ground is not None:
        bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, ground))
    m = bpy.data.materials.new('m'); m.use_nodes = True
    im = bpy.data.images.new('ao', size, size, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
    t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; m.node_tree.nodes.active = t
    me.materials.append(m)
    w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = dist
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    sc.render.bake.margin = 8
    bpy.ops.object.bake(type='AO')
    a = np.empty(size * size * 4, F); im.pixels.foreach_get(a)
    a = a.reshape(size, size, 4)[::-1, :, 0]
    a = ndi.gaussian_filter(a, 1.2)
    return np.clip(ndi.zoom(a, N / size, order=1, grid_mode=True, mode='nearest'), 0, 1).astype(F)
