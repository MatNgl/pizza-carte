"""Shared toolkit for the plant toppings (see veg.py).

Every ingredient is described in python as a set of *variants* made of *parts*:
  Slab  : a planform polygon (CDT-meshed) with thickness and rounded rim, laid on a curved mid-surface
  Sheet : the same without underside (domes, cut faces)
  Tube  : a wrapped grid (rings, stems, revolved bodies)
Each part owns rectangles of one texture atlas and a painter that returns colour, roughness and ONE height field.
The height field is split automatically: low frequencies displace the vertices, the residue becomes bump.
Cycles then bakes tangent normals (bump + object micro noise), AO and base colour from the real, curved geometry.
Units: 1 = 16 cm. Modelling is Z-up, the exporter converts to Y-up.
"""
import bpy, math, os, sys, subprocess, json, time
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
WORK = '/home/user/bl/veg/work'
SRC = '/home/user/bl/veg/src'
SHOT = '/home/user/bl/veg'
OUT = os.path.join(REPO, 'public/models/toppings')
SS = 2          # authored maps are SS x the baked size

# ---------------------------------------------------------------- maths / noise
def sstep(a, b, x):
    t = np.clip((x - a) / (b - a + 1e-12), 0, 1)
    return t * t * (3 - 2 * t)

def rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])

def mix(a, b, m):
    m = np.asarray(m)
    a, b = np.asarray(a, float), np.asarray(b, float)
    if m.ndim == 2:
        m = m[..., None]
    return a * (1 - m) + b * m

_lat2, _lat3 = {}, {}
def _l2(seed):
    if seed not in _lat2:
        _lat2[seed] = ndi.spline_filter(np.random.default_rng(1000 + seed).uniform(-1, 1, (128, 128)), order=3, mode='grid-wrap')
    return _lat2[seed]

def _l3(seed):
    if seed not in _lat3:
        _lat3[seed] = ndi.spline_filter(np.random.default_rng(5000 + seed).uniform(-1, 1, (32, 32, 32)), order=3, mode='grid-wrap')
    return _lat3[seed]

def n2(x, y, f, seed=0):
    c = np.array([np.asarray(x, float) * f + 17.3 * (seed % 7), np.asarray(y, float) * f + 9.1 * (seed % 5)])
    return ndi.map_coordinates(_l2(seed % 23), c, order=3, mode='grid-wrap', prefilter=False) * 1.5

def fbm(x, y, f, seed=0, oct=4, gain=.5):
    s, a, t = 0, 1, 0
    for i in range(oct):
        s = s + a * n2(x, y, f * 2.03 ** i, seed + i * 3)
        t += a; a *= gain
    return s / t

def n3(p, f, seed=0):
    c = np.moveaxis(np.asarray(p, float), -1, 0) * f + 3.7 * (seed % 11)
    return ndi.map_coordinates(_l3(seed % 13), c, order=3, mode='grid-wrap', prefilter=False) * 1.6

def fbm3(p, f, seed=0, oct=4, gain=.5):
    s, a, t = 0, 1, 0
    for i in range(oct):
        s = s + a * n3(p, f * 2.03 ** i, seed + i * 3)
        t += a; a *= gain
    return s / t

def ridge(n):            # sharp creases from a noise field, 1 on the crease
    return 1 - np.clip(np.abs(n) * 2.2, 0, 1)

def worley(x, y, density, seed, k=2, jitter_box=None):
    """distances (k nearest) and ids for random points; density = points per unit area"""
    rng = np.random.default_rng(seed)
    x0, x1, y0, y1 = x.min(), x.max(), y.min(), y.max()
    s = 1 / math.sqrt(density)
    gx, gy = np.meshgrid(np.arange(x0 - s, x1 + 2 * s, s), np.arange(y0 - s, y1 + 2 * s, s))
    pts = np.stack([gx.ravel(), gy.ravel()], 1) + rng.uniform(-.45, .45, (gx.size, 2)) * s
    d, i = cKDTree(pts).query(np.stack([x.ravel(), y.ravel()], 1), k=k)
    return d.reshape(x.shape + (k,)), i.reshape(x.shape + (k,)), pts

def worley3(p, density, seed, k=2):
    rng = np.random.default_rng(seed)
    q = p.reshape(-1, 3); lo, hi = q.min(0) , q.max(0)
    s = density ** (-1 / 3)
    ax = [np.arange(lo[i] - s, hi[i] + 2 * s, s) for i in range(3)]
    g = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    g = g + rng.uniform(-.45, .45, g.shape) * s
    d, i = cKDTree(g).query(q, k=k)
    return d.reshape(p.shape[:-1] + (k,)), i.reshape(p.shape[:-1] + (k,)), g

def polydist(x, y, lines, step=.0012):
    """distance to a set of polylines + parameter (0..1) and line id of the closest point"""
    P, T, I = [], [], []
    for k, l in enumerate(lines):
        l = np.asarray(l, float)
        seg = np.linalg.norm(np.diff(l, axis=0), axis=1); s = np.r_[0, np.cumsum(seg)]
        n = max(2, int(s[-1] / step))
        q = np.linspace(0, s[-1], n)
        P.append(np.stack([np.interp(q, s, l[:, 0]), np.interp(q, s, l[:, 1])], 1))
        T.append(q / s[-1]); I.append(np.full(n, k))
    P = np.concatenate(P); T = np.concatenate(T); I = np.concatenate(I)
    d, i = cKDTree(P).query(np.stack([x.ravel(), y.ravel()], 1))
    return d.reshape(x.shape), T[i].reshape(x.shape), I[i].reshape(x.shape)

def spline(pts, n=200, closed=False):
    from scipy.interpolate import splprep, splev
    p = np.asarray(pts, float)
    if closed:
        p = np.vstack([p, p[:1]])
    tck, _ = splprep(p.T, s=0, per=closed, k=min(3, len(p) - 1))
    return np.stack(splev(np.linspace(0, 1, n, endpoint=not closed), tck), 1)

def resample(poly, ds):
    p = np.vstack([poly, poly[:1]])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    n = max(8, int(round(s[-1] / ds)))
    q = np.linspace(0, s[-1], n, endpoint=False)
    return np.stack([np.interp(q, s, p[:, 0]), np.interp(q, s, p[:, 1])], 1)

def area(p):
    x, y = p[:, 0], p[:, 1]
    return .5 * np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y)

def inpoly(px, py, poly):
    c = np.zeros(px.shape, bool); x, y = poly[:, 0], poly[:, 1]
    x2, y2 = np.roll(x, -1), np.roll(y, -1)
    for a, b, a2, b2 in zip(x, y, x2, y2):
        if b == b2: continue
        m = (b > py) != (b2 > py)
        c ^= m & (px < (a2 - a) * (py - b) / (b2 - b) + a)
    return c

def blob(r, n=160, amp=.05, seed=0, sx=1, sy=1, f=1.0):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    rr = r * (1 + amp * fbm(np.cos(a) * f + 5, np.sin(a) * f + 5, 1, seed, 3) * 1.6)
    return np.stack([np.cos(a) * rr * sx, np.sin(a) * rr * sy], 1)

# ---------------------------------------------------------------- atlas
class Isl:
    def __init__(s, x0, x1, y0, y1, k=1.):
        s.b = (x0, x1, y0, y1); s.k = k
    def place(s, px, py, scale, S):
        s.px, s.py, s.scale, s.S = px, py, scale * s.k, S
        s.w = int(math.ceil((s.b[1] - s.b[0]) * s.scale)); s.h = int(math.ceil((s.b[3] - s.b[2]) * s.scale))
        c, r = np.meshgrid(np.arange(s.w) + .5, np.arange(s.h) + .5)
        s.X = s.b[0] + c / s.scale; s.Y = s.b[3] - r / s.scale
    def uv(s, x, y):
        return np.stack([(s.px + (x - s.b[0]) * s.scale) / s.S, 1 - (s.py + (s.b[3] - y) * s.scale) / s.S], -1)
    def sample(s, f, x, y):
        return ndi.map_coordinates(f, [(s.b[3] - y) * s.scale - .5, (x - s.b[0]) * s.scale - .5], order=1, mode='nearest')

def pack(isls, S, pad):
    """rotation-free shelf packing, largest uniform scale"""
    def trial(sc):
        o = sorted(isls, key=lambda i: -(i.b[3] - i.b[2]) * i.k)
        x = y = pad; sh = 0; pos = []
        shelves = []        # [y, h, xcursor]
        ycur = pad
        for i in o:
            w = math.ceil((i.b[1] - i.b[0]) * sc * i.k) + pad; h = math.ceil((i.b[3] - i.b[2]) * sc * i.k) + pad
            done = False
            for sf in shelves:
                # stacked columns inside a shelf
                for col in sf['cols']:
                    if col['w'] >= w and col['y'] + h <= sf['y'] + sf['h']:
                        pos.append((i, col['x'], col['y'])); col['y'] += h; done = True; break
                if done: break
                if sf['x'] + w <= S and h <= sf['h']:
                    pos.append((i, sf['x'], sf['y'])); sf['cols'].append(dict(x=sf['x'], y=sf['y'] + h, w=w)); sf['x'] += w; done = True; break
            if not done:
                if ycur + h > S or pad + w > S: return None
                shelves.append(dict(y=ycur, h=h, x=pad + w, cols=[])); pos.append((i, pad, ycur)); ycur += h
        return pos
    lo, hi = 10, 60000
    for _ in range(40):
        m = (lo + hi) / 2
        if trial(m): lo = m
        else: hi = m
    for i, x, y in trial(lo): i.place(x, y, lo, S)
    return lo

# ---------------------------------------------------------------- parts
class Ctx: pass

class Part:
    share = None                      # another Part whose islands / paint are reused
    def finish(s, V, F, U, up=None):
        s.V, s.F, s.U = V, F, U

def _normals(mid, x, y, e=6e-4):
    p = mid(x, y)
    a = mid(x + e, y) - mid(x - e, y); b = mid(x, y + e) - mid(x, y - e)
    n = np.cross(a, b); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    return p, n

class Slab(Part):
    """contour CCW; paint(ctx)->dict(col,rough,h). ctx: X,Y,D(+inside),side,isl. mid(x,y)->Nx3"""
    def __init__(s, contour, paint, th=.02, holes=(), mid=None, ds=.01, rim=.5, rows=3, bottom=True, follow=False,
                 kbot=.55, share=None, kd=1., margin=None, xf=None, smooth=.55, dsb=None, flip=False, drape=None):
        # drape=(max height, wobble): the outline is laid on y=0 (slightly under), the inside keeps its relief as a low dome
        s.drape = drape
        s.contour = contour if area(contour) > 0 else contour[::-1]
        s.holes = [h if area(h) < 0 else h[::-1] for h in holes]
        s.paint, s.mid, s.ds, s.bottom, s.follow, s.share = paint, mid, ds, bottom, follow, share
        s.th = th if callable(th) else (lambda x, y, t=th: np.full(np.shape(x), t))
        s.thm = float(np.max(s.th(contour[:, 0], contour[:, 1]))); s.rim, s.rows, s.xf, s.smooth = rim, rows, xf, smooth
        s.dsb = dsb or ds; s.flip = flip
        m = margin if margin is not None else (s.thm * (1.15 + rim) + .003)
        c = s.contour; b = (c[:, 0].min() - m, c[:, 0].max() + m, c[:, 1].min() - m, c[:, 1].max() + m)
        if share: s.top, s.bot = share.top, share.bot
        else:
            s.top = Isl(*b, k=kd)
            m2 = .004; bb = (c[:, 0].min() - m2, c[:, 0].max() + m2, c[:, 1].min() - m2, c[:, 1].max() + m2)
            s.bot = Isl(*bb, k=kbot * kd) if bottom else None
    def islands(s):
        return [] if s.share else [i for i in (s.top, s.bot) if i]
    def dist(s, isl):
        m = np.zeros(isl.X.shape, bool)
        from PIL import Image, ImageDraw
        k = 2
        im = Image.new('L', (isl.w * k, isl.h * k), 0); d = ImageDraw.Draw(im)
        f = lambda p: [((x - isl.b[0]) * isl.scale * k, (isl.b[3] - y) * isl.scale * k) for x, y in p]
        d.polygon(f(s.contour), fill=1)
        for h in s.holes: d.polygon(f(h), fill=0)
        a = np.asarray(im).astype(bool)
        D = (ndi.distance_transform_edt(a) - ndi.distance_transform_edt(~a)) / (isl.scale * k)
        return D.reshape(isl.h, k, isl.w, k).mean((1, 3))
    def paint_all(s, A):
        if s.share:
            s.Hm = s.share.Hm; s.Hb = s.share.Hb; return
        for side, isl in (('top', s.top), ('bot', s.bot)):
            if isl is None: s.Hb = None; continue
            c = Ctx(); c.X, c.Y, c.side, c.isl = isl.X, isl.Y, side, isl; c.D = s.dist(isl); c.S = s
            r = s.paint(c)
            sig = s.ds * s.smooth * isl.scale
            H = np.broadcast_to(np.asarray(r['h'], float), isl.X.shape)
            Hm = ndi.gaussian_filter(H, sig, mode='nearest')
            if side == 'bot' and s.follow: Hm = Hm * 0
            A.write(isl, r['col'], r['rough'], H - Hm if not r.get('nobump') else H)
            if side == 'top': s.Hm = Hm
            else: s.Hb = Hm
    def build(s):
        loops = [resample(s.contour, s.ds)] + [resample(h, s.ds) for h in s.holes]
        pts = np.vstack(loops)
        # interior hex grid
        lo, hi = s.contour.min(0), s.contour.max(0); rng = np.random.default_rng(7)
        dy = s.ds * .866; ys = np.arange(lo[1], hi[1] + dy, dy); g = []
        for k, y in enumerate(ys):
            xs = np.arange(lo[0] + (k % 2) * s.ds / 2, hi[0] + s.ds, s.ds); g.append(np.stack([xs, np.full(len(xs), y)], 1))
        g = np.vstack(g); g += rng.uniform(-.12, .12, g.shape) * s.ds
        ins = inpoly(g[:, 0], g[:, 1], s.contour)
        for h in s.holes: ins &= ~inpoly(g[:, 0], g[:, 1], h)
        dd, _ = cKDTree(np.vstack([resample(p, s.ds * .3) for p in [s.contour] + s.holes])).query(g)
        g = g[ins & (dd > s.ds * .62)]
        allp = np.vstack([pts, g]); edges = []; o = 0
        for l in loops:
            n = len(l); edges += [(o + i, o + (i + 1) % n) for i in range(n)]; o += n
        r = delaunay_2d_cdt([Vector(p) for p in allp], edges, [], 0, 1e-7)
        P = np.array([tuple(v) for v in r[0]]); F = np.array([f for f in r[2] if len(f) == 3])
        orig = r[3]; back = -np.ones(len(allp), int)
        for i, q in enumerate(orig):
            for j in q: back[j] = i
        c = P[F].mean(1); ok = inpoly(c[:, 0], c[:, 1], s.contour)
        for h in s.holes: ok &= ~inpoly(c[:, 0], c[:, 1], h)
        F = F[ok]
        a = P[F]; e1 = a[:, 1] - a[:, 0]; e2 = a[:, 2] - a[:, 0]; ar = e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]; F[ar < 0] = F[ar < 0][:, ::-1]
        F = F[np.abs(ar) > 1e-12]
        mid = s.mid or (lambda x, y: np.stack([x, y, 0 * x], -1))
        x, y = P[:, 0], P[:, 1]
        M, N = _normals(mid, x, y); T = s.th(x, y) / 2
        ht = s.top.sample(s.Hm, x, y)
        ht = np.maximum(ht, -.9 * T)                                  # a hollow never pierces the slice
        PX = [P]; ZM = [M]
        V = [M + N * (T + ht)[:, None]]; faces = [F]; uv = [s.top.uv(P[F][..., 0], P[F][..., 1])]
        nv = len(P); F0 = F
        if s.bottom:
            hb = ht if s.follow else -(s.bot.sample(s.Hb, x, y))
            if not s.follow: hb = np.minimum(hb, .5 * T)
            V.append(M + N * (-T + hb)[:, None]); PX.append(P); ZM.append(M)
            fb = F[:, ::-1]; faces.append(fb + nv); uv.append(s.bot.uv(P[fb][..., 0], P[fb][..., 1])); nv *= 2
            o = 0
            for l in loops:
                n = len(l); ids = back[o:o + n]; o += n; q = P[ids]
                t = np.roll(q, -1, 0) - np.roll(q, 1, 0); nn = np.stack([t[:, 1], -t[:, 0]], 1)
                nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-12
                th = 2 * T[ids]; ht_ = ht[ids]; hb_ = hb[ids]
                prev = ids; arc = np.zeros(n); puv = q.copy(); pz = th / 2 + ht_; po = np.zeros(n)
                for k in range(1, s.rows + 2):
                    if k == s.rows + 1: cur = ids + len(P); z = -th / 2 + hb_; off = np.zeros(n)
                    else:
                        a = math.pi * k / (s.rows + 1)
                        off = s.rim * th * .5 * math.sin(a) ** .6
                        tz = .5 + .5 * math.copysign(abs(math.cos(a)) ** .75, math.cos(a))
                        z = tz * (th / 2 + ht_) + (1 - tz) * (-th / 2 + hb_)
                        xy = q + nn * off[:, None]
                        # displacement painted on the rim
                        MM, NN = _normals(mid, xy[:, 0], xy[:, 1])
                        cur = np.arange(nv, nv + n); nv += n; V.append(MM + NN * z[:, None]); PX.append(xy); ZM.append(MM)
                    arc = arc + np.hypot(off - po, z - pz); cuv = q + nn * arc[:, None]; po, pz = off, z
                    i = np.arange(n); j = (i + 1) % n
                    a_, b_, c_, d_ = prev[i], cur[i], cur[j], prev[j]
                    for tri, uvs in (((a_, b_, c_), (puv[i], cuv[i], cuv[j])), ((a_, c_, d_), (puv[i], cuv[j], puv[j]))):
                        faces.append(np.stack(tri, 1)); w = np.stack(uvs, 1); uv.append(s.top.uv(w[..., 0], w[..., 1]))
                    prev, puv = cur, cuv
        V = np.vstack(V); F = np.vstack(faces); U = np.vstack(uv)
        if s.flip: F = F[:, ::-1]; U = U[:, ::-1]
        if s.xf is not None: V = s.xf(V)
        s.draped = False
        if s.drape:
            PX = np.vstack(PX); ZM = np.vstack(ZM); ZM = (s.xf(ZM) if s.xf is not None else ZM)[:, 2]
            # a sheet lying on the pizza must not fold over itself seen from above: relax xy towards the flat planform until it does not
            flat = np.c_[PX, np.zeros(len(PX))]; flat = (s.xf(flat) if s.xf is not None else flat)[:, :2]
            ta = P[F0]; a0 = np.abs(np.cross(np.c_[ta[:, 1] - ta[:, 0], 0 * ta[:, 0, 0]], np.c_[ta[:, 2] - ta[:, 0], 0 * ta[:, 0, 0]])[:, 2]); V = V.copy()
            for k in np.linspace(0, 1, 11):
                xy = V[:, :2] * (1 - k) + flat * k; tt = xy[F0]; e1, e2 = tt[:, 1] - tt[:, 0], tt[:, 2] - tt[:, 0]
                if np.all(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0] > .22 * a0): break
            if k > 0: print(f'    xy relaxed by {k:.1f}')
            V[:, :2] = xy
            n = len(loops[0]); ids = back[:n]; step = max(1, n // 90); sel = ids[::step]; q = P[sel]
            from scipy.interpolate import RBFInterpolator
            rbf = lambda val: RBFInterpolator(q, val, kernel='thin_plate_spline', smoothing=1e-7)(PX)
            hmax, wob, puff = (tuple(s.drape) + (0.,))[:3]
            De = cKDTree(resample(s.contour, .002)).query(PX)[0] * (inpoly(PX[:, 0], PX[:, 1], s.contour)); Dm = De.max()
            d = ZM - rbf(ZM[sel]); lift = np.sqrt(d * d + .003 ** 2) - .003 + puff * np.sin(np.clip(De / Dm, 0, 1) * np.pi / 2) * np.clip(.75 + .6 * n2(PX[:, 0], PX[:, 1], 7, 5), .2, 1.4); lift = hmax * np.tanh(lift / hmax)
            z = V[:, 2] - ZM + lift; low = z[sel + (len(P) if s.bottom else 0)]
            V[:, 2] = z - rbf(low) - .003 + wob * np.clip(.35 + 1.1 * n2(PX[:, 0], PX[:, 1], 7, 3 + len(P) % 11), 0, 1); s.draped = True
        s.finish(V, F, U)

class Tube(Part):
    """P(u,v)->(...,3), u along 0..1, v around 0..1 (v always wraps). size = (len,girth) in units for the atlas.
    wrap: closed along u as well. caps are expected to be collapsed rows (poles)."""
    def __init__(s, P, paint, nu, nv, size, wrap=False, kd=1., share=None, xf=None, smooth=.55, flip=False, disp=True, settle=0.):
        s.settle = settle                 # 0..1: how much of the undulation of the underside is laid back on the ground
        s.P, s.paint, s.nu, s.nv, s.wrap, s.share, s.xf, s.smooth, s.flip, s.disp = P, paint, nu, nv, wrap, share, xf, smooth, flip, disp
        s.size = size; s.isl = share.isl if share else Isl(0, size[0], 0, size[1], k=kd)
    def islands(s): return [] if s.share else [s.isl]
    def normals(s, u, v, e=1e-3):
        p = s.P(u, v)
        a = s.P(u + e, v) - s.P(u - e, v); b = s.P(u, v + e) - s.P(u, v - e)
        if not s.wrap:
            a = s.P(np.minimum(u + e, 1), v) - s.P(np.maximum(u - e, 0), v)
        n = np.cross(a, b); L = np.linalg.norm(n, axis=-1, keepdims=True)
        return p, n / (L + 1e-15)
    def paint_all(s, A):
        if s.share: s.Hm = s.share.Hm; return
        i = s.isl; c = Ctx(); c.X, c.Y = i.X, i.Y; c.U, c.V = i.X / s.size[0], i.Y / s.size[1]; c.isl = i; c.S = s
        # coarse evaluation then upsample: smooth functions
        g = 160; uu, vv = np.meshgrid(np.linspace(0, 1, g), np.linspace(0, 1, g)); Q = s.P(uu, vv)
        co = [np.clip(c.V, 0, 1) * (g - 1), np.clip(c.U, 0, 1) * (g - 1)]
        c.Q = np.stack([ndi.map_coordinates(Q[..., k], co, order=1) for k in range(3)], -1)
        r = s.paint(c); H = np.broadcast_to(np.asarray(r['h'], float), i.X.shape)
        sg = s.smooth * i.scale * max(s.size[0] / s.nu, s.size[1] / s.nv)
        s.Hm = ndi.gaussian_filter(H, sg, mode=('wrap', 'wrap' if s.wrap else 'nearest')) if s.disp else H * 0
        A.write(i, r['col'], r['rough'], H - s.Hm)
    def build(s):
        nu, nv = s.nu, s.nv
        u = np.linspace(0, 1, nu + 1); v = np.linspace(0, 1, nv + 1)
        ur = u[:-1] if s.wrap else u
        uu, vv = np.meshgrid(ur, v[:-1], indexing='ij')
        p, n = s.normals(uu, vv)
        # outward orientation from the signed volume: revolved bodies must never come out inside-out
        q = np.concatenate([p, p[:1]], 0) if s.wrap else p; q = np.concatenate([q, q[:, :1]], 1)
        A_, B_, C_, D_ = q[:-1, :-1], q[1:, :-1], q[1:, 1:], q[:-1, 1:]
        vol = (np.cross(A_, B_) * C_).sum() + (np.cross(A_, C_) * D_).sum(); s.flip = vol < 0; n = -n if s.flip else n
        h = s.isl.sample(s.Hm, uu * s.size[0], vv * s.size[1])
        V = p + n * h[..., None]; R = len(ur)
        if s.settle:
            lo = ndi.gaussian_filter1d(V[..., 2].min(1), 1.2, mode='wrap' if s.wrap else 'nearest'); V[..., 2] -= s.settle * (lo - lo.min())[:, None]
        V = V.reshape(-1, 3)
        if not s.wrap:      # collapse poles
            for row in (0, R - 1):
                b = V[row * nv:(row + 1) * nv]
                if np.ptp(p[row], axis=0).max() < 1e-6: b[:] = b.mean(0)
        i, j = np.meshgrid(np.arange(nu), np.arange(nv), indexing='ij'); i, j = i.ravel(), j.ravel()
        idx = lambda a, b: (a % R) * nv + (b % nv)
        U = lambda a, b: s.isl.uv(u[a] * s.size[0], v[b] * s.size[1])
        F, W = [], []
        for t in (((0, 0), (1, 0), (1, 1)), ((0, 0), (1, 1), (0, 1))):
            F.append(np.stack([idx(i + a, j + b) for a, b in t], 1)); W.append(np.stack([U(i + a, j + b) for a, b in t], 1))
        F = np.vstack(F); W = np.vstack(W)
        a = V[F]; ok = np.linalg.norm(np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]), axis=1) > 1e-11
        F, W = F[ok], W[ok]
        if s.flip: F = F[:, ::-1]; W = W[:, ::-1]
        if s.xf is not None: V = s.xf(V)
        s.finish(V, F, W)

class Atlas:
    def __init__(s, S):
        s.S = S; s.col = np.zeros((S, S, 3)); s.h = np.zeros((S, S)); s.r = np.full((S, S), .5); s.m = np.zeros((S, S), bool)
    def write(s, i, col, rough, h):
        sl = np.s_[i.py:i.py + i.h, i.px:i.px + i.w]; sh = i.X.shape
        s.col[sl] = np.clip(np.broadcast_to(col, sh + (3,)), 0, 1)[:s.S - i.py, :s.S - i.px]
        s.r[sl] = np.clip(np.broadcast_to(rough, sh), .04, 1); s.h[sl] = h; s.m[sl] = True
    def fill(s):
        idx = ndi.distance_transform_edt(~s.m, return_distances=False, return_indices=True)
        s.col = s.col[idx[0], idx[1]]; s.r = s.r[idx[0], idx[1]]; s.h = s.h[idx[0], idx[1]]

# ---------------------------------------------------------------- transforms
def euler(rx=0, ry=0, rz=0, s=1., t=(0, 0, 0)):
    cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
    R = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    return lambda V: V @ R.T * s + np.asarray(t)

def spine_mid(kappa, across, L0=0., ripple=None, twist=0., n=400, span=(-1, 1.5)):
    """mid surface for leaf-like shapes: y runs along a bent spine, x across.
    kappa(y): curvature (rad/unit, + bends up), across(x,y)->(x',z) local cross-section"""
    y = np.linspace(span[0], span[1], n); k = kappa(y); dy = y[1] - y[0]
    i0 = np.argmin(abs(y - L0)); ph = np.cumsum(k) * dy; ph -= ph[i0]
    cy = np.cumsum(np.cos(ph)) * dy; cz = np.cumsum(np.sin(ph)) * dy; cy -= cy[i0]; cz -= cz[i0]
    def mid(a, b):
        p = np.interp(b, y, ph); Y = np.interp(b, y, cy); Z = np.interp(b, y, cz)
        xx, zz = across(a, b)
        if twist:
            t = twist * (b - L0); xx, zz = xx * np.cos(t) - zz * np.sin(t), xx * np.sin(t) + zz * np.cos(t)
        return np.stack([xx, Y - np.sin(p) * zz, Z + np.cos(p) * zz], -1)
    return mid

def arc(x, k):        # bend a strip across: curvature k (array ok)
    k = np.where(np.abs(k) < 1e-4, 1e-4, k)
    return np.sin(x * k) / k, (1 - np.cos(x * k)) / k

# ---------------------------------------------------------------- blender
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'
    s.render.threads_mode = 'FIXED'; s.render.threads = 2
    s.view_settings.view_transform = 'Standard'
    return s

def img(name, arr, colorspace, isfloat):
    h, w = arr.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=False, float_buffer=isfloat)
    im.colorspace_settings.name = colorspace
    a = np.ones((h, w, 4), np.float32); a[..., :3] = arr if arr.ndim == 3 else arr[..., None]
    im.pixels.foreach_set(a[::-1].ravel()); im.update(); return im

def pixels(im):
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a)
    return a.reshape(im.size[1], im.size[0], 4)[::-1]

def make_mesh(name, parts):
    V, F, U, o = [], [], [], 0
    for p in parts:
        V.append(p.V); F.append(p.F + o); U.append(p.U); o += len(p.V)
    V, F, U = np.vstack(V), np.vstack(F), np.vstack(U)
    me = bpy.data.meshes.new(name); me.from_pydata(V.tolist(), [], F.tolist()); me.update()
    assert len(me.polygons) == len(F)
    uv = me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', U.reshape(-1, 2).astype(np.float32).ravel())
    me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob

def bake(name, variants, size=1024, pad=6, bump=1., ao_dist=.12, ao_mul=.35, extra=None, sink=None, centre=True, ior_level=.5, coat=None):
    """variants: {suffix: [parts]}; bakes and exports SRC/<name>.glb"""
    if os.environ.get('VEG_DRY'): size = 256
    t0 = time.time(); s = reset(); S = size * SS
    parts = [p for v in variants.values() for p in v]
    sc = pack([i for p in parts for i in p.islands()], S, pad * SS)
    A = Atlas(S)
    for p in parts:
        if not p.share: p.paint_all(A)
    for p in parts:
        if p.share: p.paint_all(A)
        p.build()
    for p in parts:
        a = p.V[p.F]; v = (np.cross(a[:, 0], a[:, 1]) * a[:, 2]).sum() / 6
        if isinstance(p, Tube) and v <= 0: raise RuntimeError('inside-out tube')
    fill_area = A.m.mean(); A.fill()
    print(f'[{name}] {sc/SS:.0f} px/unit, atlas used {fill_area:.0%}, painted in {time.time()-t0:.1f}s')
    obs, info = [], {}
    for k, (suf, ps) in enumerate(variants.items()):
        ob = make_mesh(f'{name}_{suf}', ps); me = ob.data
        co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        lo, hi = co.min(0), co.max(0); c = (lo + hi) / 2 if centre else np.zeros(3)
        z = 0. if any(getattr(p, 'draped', False) for p in ps) else lo[2] + (sink or 0.)
        co -= np.array([c[0], c[1], z]); me.vertices.foreach_set('co', co.ravel()); me.update()
        info[ob.name] = dict(tris=len(me.polygons), verts=len(me.vertices), dims=[round(float(v), 3) for v in hi - lo], height=round(float(hi[2] - z), 4))
        ob['nobake'] = all(p.share is not None for p in ps); ob.location = (k * 3, 0, 0); obs.append(ob)
    if os.environ.get('VEG_DRY'):
        for k, v in info.items(): print('  ', k, v)
        return info
    # ---- bake material
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N, L = nt.nodes, nt.links; bs = N['Principled BSDF']
    def tex(im, interp='Cubic'):
        n = N.new('ShaderNodeTexImage'); n.image = im; n.interpolation = interp; return n
    ch = img('a_h', A.h * 100, 'Non-Color', True); cc = img('a_c', A.col, 'sRGB', False); cr = img('a_r', A.r, 'Non-Color', False)
    th = tex(ch); tc = tex(cc, 'Linear'); tr = tex(cr, 'Linear')
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 1; bp.inputs['Distance'].default_value = .01 * bump
    L.new(th.outputs[0], bp.inputs['Height']); L.new(bp.outputs[0], bs.inputs['Normal']); L.new(tc.outputs[0], bs.inputs['Base Color']); L.new(tr.outputs[0], bs.inputs['Roughness'])
    for o in obs: o.data.materials.append(m)
    w = bpy.data.worlds.new('w'); s.world = w; w.light_settings.distance = ao_dist
    tgt = N.new('ShaderNodeTexImage'); N.active = tgt
    rb = s.render.bake; rb.margin = 0; rb.use_pass_direct = rb.use_pass_indirect = False; rb.use_pass_color = True; rb.use_clear = True
    out = {}
    bobs = [o for o in obs if not o['nobake']]
    for typ, spp, cs, fl in (('NORMAL', 12, 'Non-Color', True), ('DIFFUSE', 8, 'sRGB', False), ('ROUGHNESS', 8, 'Non-Color', False), ('AO', 24, 'Non-Color', False)):
        im = bpy.data.images.new('b_' + typ, size, size, alpha=False, float_buffer=fl); im.colorspace_settings.name = cs; tgt.image = im
        s.cycles.samples = spp
        bpy.ops.object.select_all(action='DESELECT')
        for o in bobs: o.select_set(True)
        bpy.context.view_layer.objects.active = bobs[0]
        bpy.ops.object.bake(type=typ, margin=0, use_clear=True)
        out[typ] = pixels(im)[..., :3].copy()
    # unbaked texels: extend every island far outwards, then settle on the mean colour (no dark bleeding through mipmaps / webp)
    cov = out['ROUGHNESS'][..., 0] > .02; assert cov.mean() < .97
    dist, ix = ndi.distance_transform_edt(~cov, return_indices=True); far = sstep(24, 40, dist)[..., None]
    for k, neutral in (('NORMAL', np.array([.5, .5, 1.])), ('DIFFUSE', None), ('ROUGHNESS', None), ('AO', np.ones(3))):
        a = out[k][ix[0], ix[1]]; out[k] = a * (1 - far) + far * (out[k][cov].mean(0) if neutral is None else neutral)
    ao = ndi.gaussian_filter(out['AO'][..., 0], .8)
    col = out['DIFFUSE'] * (1 - ao_mul * (1 - ao[..., None])) ** 1.0
    nrm = out['NORMAL'] * 2 - 1; nrm[..., 2] = np.maximum(nrm[..., 2], .05); nrm /= np.linalg.norm(nrm, axis=2, keepdims=True) + 1e-9
    from PIL import Image
    def save(a, tag):
        p = f'{WORK}/{name}_{tag}.png'; Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(p); return p
    orm = np.stack([ao, out['ROUGHNESS'][..., 0], 0 * ao], -1)
    fs = {'baseColor': save(col, 'baseColor'), 'normal': save(nrm * .5 + .5, 'normal'), 'orm': save(orm, 'orm')}
    # ---- export material
    m2 = bpy.data.materials.new(name); m.name = name + '_bake'; m2.name = name; m2.use_nodes = True; nt = m2.node_tree; N, L = nt.nodes, nt.links; bs = N['Principled BSDF']
    m2.use_backface_culling = True
    def t2(f, cs):
        n = N.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(f); n.image.colorspace_settings.name = cs; return n
    L.new(t2(fs['baseColor'], 'sRGB').outputs[0], bs.inputs['Base Color'])
    nm = N.new('ShaderNodeNormalMap'); L.new(t2(fs['normal'], 'Non-Color').outputs[0], nm.inputs['Color']); L.new(nm.outputs[0], bs.inputs['Normal'])
    sp = N.new('ShaderNodeSeparateColor'); L.new(t2(fs['orm'], 'Non-Color').outputs[0], sp.inputs[0])
    L.new(sp.outputs[1], bs.inputs['Roughness']); L.new(sp.outputs[2], bs.inputs['Metallic'])
    bs.inputs['Specular IOR Level'].default_value = ior_level
    if coat: bs.inputs['Coat Weight'].default_value = coat[0]; bs.inputs['Coat Roughness'].default_value = coat[1]
    g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree'); g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    gn = N.new('ShaderNodeGroup'); gn.node_tree = g; L.new(sp.outputs[0], gn.inputs[0])
    for o in obs: o.data.materials.clear(); o.data.materials.append(m2); o.location = (0, 0, 0); del o['nobake']
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=f'{SRC}/{name}.glb', export_format='GLB', export_yup=True, use_selection=True, export_image_format='AUTO', export_tangents=False)
    json.dump(info, open(f'{WORK}/{name}.json', 'w'), indent=1)
    for k, v in info.items(): print('  ', k, v)
    print(f'[{name}] done in {time.time()-t0:.1f}s')
    return info
