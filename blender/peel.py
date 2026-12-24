"""Wooden pizza peel (props/peel.glb): laminated maple blade with two cherry strips, thin rounded front, long flat handle.
Blade centred on the origin (a pizza of radius 1 sits there), handle along +X, underside on the ground at 0.
/home/user/bl/venv/bin/python blender/peel.py [noir]   (noir: smoked walnut for the style « Nerofumo » -> props/peel_noir.glb)"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deli_lib import *

W, H = 2048, 1024
NOIR = 'noir' in sys.argv[1:]
D = H / 2.36                                   # texels per unit on the blade
X0, XB = -1.27, 1.72                           # texture start, end of the blade part
XE = 5.35                                      # end of the handle
DH = (W - (XB - X0) * D - 8) / (XE + .03 - XB) # coarser along the handle, where nothing varies quickly


def u_of(x): return np.where(x < XB, (x - X0) * D, (XB - X0) * D + (x - XB) * DH) / W
def v_of(y): return .5 + y * D / H


def outline(n=720):
    """Half outline from control points, mirrored; wide round front, clipped shoulders, concave throat, blunt handle."""
    a = np.linspace(0, np.pi / 2, 60)          # front: superellipse
    e = 2 / 2.25
    fr = np.stack([-.34 - .89 * np.cos(a) ** e, 1.13 * np.sin(a) ** e], 1)
    from scipy.interpolate import PchipInterpolator
    t = np.array([-.34, .2, .70, .86, .945, 1.0, 1.06, 1.18, 1.34, 1.52, 1.74, 2.1, 5.1])
    h = np.array([1.13, 1.128, 1.105, 1.082, 1.03, .945, .84, .62, .40, .265, .20, .178, .165])
    x = np.linspace(-.34, 5.22, 500)[1:]
    side = np.stack([x, PchipInterpolator(t, h)(np.minimum(x, 5.1))], 1)
    b = np.linspace(np.pi / 2, 0, 24)[1:]
    end = np.stack([5.22 + .12 * np.cos(b) ** .7, .165 * np.sin(b) ** .7], 1)
    up = np.vstack([fr, side, end]); up = up[1:-1]
    p = np.vstack([[fr[0][0], 0], up, [end[-1][0], 0], up[::-1] * [1, -1]])
    p = resample(p[::-1], 6000)                 # ccw
    for _ in range(12): p = (np.roll(p, 1, 0) + 2 * p + np.roll(p, -1, 0)) / 4
    return p, resample(p, n)


def signed(poly, x, y):
    """Distance to the outline, positive inside."""
    q = np.c_[np.ravel(x), np.ravel(y)]; d, i = cKDTree(poly).query(q, workers=2); n = inward(poly)
    return (d * np.sign(((q - poly[i]) * n[i]).sum(1) + 1e-12)).reshape(np.shape(x))


def top_z(x):                                   # thin front, body, slightly thicker handle
    return .013 + .042 * sstep(-1.24, -.62, x) + .030 * sstep(1.05, 1.9, x)


def mesh(poly, rim):
    n = len(rim); nrm = inward(rim)
    b = np.minimum(.020, top_z(rim[:, 0]) * .45)[:, None]
    lev = [(0., .5), (.12, .74), (.42, .92), (1., 1.)]          # (inset in b, height): rounded upper arris
    V = []; T = top_z(rim[:, 0])
    V.append(np.c_[rim + nrm * b * .5, np.zeros(n)])             # underside edge
    for ins, k in lev:
        V.append(np.c_[rim + nrm * b * ins, T - b[:, 0] * (1 - k) * 1.0 if k > .5 else T * .4])
    F = []
    for l in range(len(V) - 1):
        i = np.arange(n) + l * n; j = (np.arange(n) + 1) % n + l * n
        F += [np.stack([i, j, j + n], 1), np.stack([i, j + n, i + n], 1)]
    inn = V[-1][:, :2]
    gx, gy = np.meshgrid(np.arange(-1.2, 1.9, .10), np.arange(-1.1, 1.11, .10)); g = np.c_[gx.ravel(), gy.ravel()]
    g = g[signed(poly, g[:, 0], g[:, 1]) > .06]
    P, tri = cdt(np.vstack([inn, g]), n)
    base = (len(V) - 1) * n; extra = P[n:]
    allV = np.vstack(V + [np.c_[extra, top_z(extra[:, 0])]])
    F.append(np.where(tri < n, tri + base, tri - n + len(V) * n))
    bot = rim + nrm * b * .5; PB, tb = cdt(bot, n); F.append(tb[:, ::-1])
    F = np.vstack(F); uv = np.stack([u_of(allV[:, 0]), v_of(allV[:, 1])], 1)
    return M(allV, F, uv[F])


def paint(poly):
    px = (np.arange(W) + .5); x = np.where(px < (XB - X0) * D, X0 + px / D, XB + (px - (XB - X0) * D) / DH)
    X, Y = np.meshgrid(x, (np.arange(H) + .5 - H / 2) / D)
    d = signed(poly, X, Y)
    # staves: central one carries the handle
    edges = np.array([-1.3, -.905, -.62, -.22, .22, .61, .915, 1.3]); k = np.clip(np.searchsorted(edges, Y) - 1, 0, 6)
    red = (k == 0) | (k == 6)
    rng = np.random.default_rng(12); pick = lambda a: np.asarray(a)[k]
    cy = pick([-1.5, -.45, -.55, .05, .30, .95, 1.42]); dep = pick([.25, .55, .30, .42, .62, .26, .30]); sl = pick([.05, .10, -.13, .11, .08, .12, -.06])
    hue = pick([0, -.5, .55, .1, -.8, .8, 0]); off = k * 7.3
    lo = fbm(X * .55 + off, Y * 2.2, 0, 1, 3, 3); md = fbm(X * 1.1 + off, Y * 9, 0, 1, 3, 5)
    fib = fbm(X * 2.6 + off, Y * 95, 0, 1, 3, 7); fib2 = fbm(X * 7 + off, Y * 230, 0, 1, 2, 9)
    r = np.hypot((Y - cy) * .85, dep + sl * X + .16 * lo + .012 * md) + .0035 * fib
    ph = r / .047 + 1.2 * fbm(X * .3 + off, r * 6, 0, 1, 2, 21); f = ph - np.floor(ph)
    late = sstep(.15, .90, f) * sstep(1., .93, f)                     # soft early wood, crisp late-wood line
    amp = .55 + .45 * np.sin(np.floor(ph) * 12.9898) ** 2
    pores = sstep(.30, .52, fbm(X * 5 + off, Y * 170, 0, 1, 2, 31))
    A = mix(rgb('#7b5b43' if NOIR else '#e3c08c'), rgb('#4d3526' if NOIR else '#c9985f'), np.clip(.42 + .30 * hue + .55 * lo + .35 * md, 0, 1))
    B = mix(rgb('#33241b' if NOIR else '#a4623f'), rgb('#1f1511' if NOIR else '#7d4227'), np.clip(.45 + .8 * lo + .4 * md, 0, 1))
    c = lin(mix(A, B, red.astype(float)))
    c = mix(c, c * lin(rgb('#c08a5e')) * 1.35, late * amp * .62)
    c = c * (1 + .20 * fib + .12 * fib2)[..., None]; c = mix(c, c * .45, pores * .32)
    hgt = -.0011 * late * amp - .0016 * pores + .0009 * fib + .0005 * fib2
    seam = np.min(np.abs(Y[..., None] - edges[1:-1]), -1); blade = sstep(1.35, 1.2, X)
    s = np.exp(-(seam / .0030) ** 2) * np.where(np.abs(Y) < .3, blade, 1); c = mix(c, c * .42, s * .7); hgt -= .0022 * s
    # honey patina, darker where the hands and the dough go
    pat = np.clip(.5 + 1.1 * fbm(X * .9, Y * .9, 0, 1, 3, 41), 0, 1); c = mix(c, c * lin(rgb('#e2b483')) * 1.25, pat * .45)
    # toasted front edge and a few scorch licks on the rim
    n1 = fbm(X * 3, Y * 3, 0, 1, 4, 51); front = sstep(-.55, -1.2, X)
    burn = np.clip(sstep(.16, .0, d + .10 * n1) * front + .8 * sstep(.05, 0, d + .05 * n1) * sstep(.05, .3, fbm(X * .9 + 4, Y * .9, 0, 1, 2, 53)), 0, 1)
    c = mix(c, lin(rgb('#6b3d1e')), sstep(0, .6, burn) * .55); c = mix(c, lin(rgb('#2a170d')), sstep(.45, 1, burn) * .65)
    # knife and oven scratches
    cut = np.zeros_like(X)
    for _ in range(90):
        a0, rr = rng.uniform(0, 6.28), .95 * np.sqrt(rng.random()); an = rng.normal(0, .35) if rng.random() < .75 else rng.uniform(0, 3.1); L = .08 + .45 * rng.random() ** 2
        qx, qy = X - rr * np.cos(a0), Y - rr * np.sin(a0); m = np.abs(qx) + np.abs(qy) < L * 1.6
        u = qx[m] * np.cos(an) + qy[m] * np.sin(an); v = -qx[m] * np.sin(an) + qy[m] * np.cos(an)
        cut[m] = np.maximum(cut[m], np.exp(-(v / .0022) ** 2) * np.sqrt(np.clip(1 - (u / L) ** 2, 0, 1)) * rng.uniform(.2, 1))
    hgt -= .0016 * cut; c = mix(c, c * .55, cut * .45)
    # flour: thin film caught in the grain, smears along the slide, crumbs
    R = np.hypot(X, Y); zone = sstep(1.25, .75, R) * .6 + sstep(.2, .9, fbm(X * 1.2, Y * 3.5, 0, 1, 4, 61) * 2 + .15) * sstep(1.35, .95, R)
    film = zone * np.clip(.25 + 1.4 * fbm(X * 9, Y * 34, 0, 1, 3, 63) + .5 * pores + .8 * cut, 0, 1)
    gr = sstep(.40, .56, fbm(X * 60, Y * 60, 0, 1, 2, 67) + .13 * zone) * sstep(1.4, 1., R)
    fl = np.clip(film * .42 + gr * .75, 0, .85) * (.30 if NOIR else 1); c = mix(c, lin(rgb('#f1e6d2')), fl); hgt += .0012 * gr
    # worn, paler arris
    ar = sstep(.030, .006, d) * (1 - np.clip(burn * 1.4, 0, 1)); c = mix(c, lin(rgb('#8a6a50' if NOIR else '#d9b07c')), ar * .35)
    rough = np.clip(.56 - .08 * late + .10 * fib + .24 * fl - .08 * pat + .15 * burn, .34, 1)
    # x pitch differs on the handle: convert slopes texel by texel
    gy, gx = np.gradient(hgt); sx = np.where(px < (XB - X0) * D, D, DH)[None]
    nn = np.stack([-gx * sx, -gy * D, np.ones_like(X)], -1); nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
    void = d < -.012
    c, rough, nn = [fill_empty(a, void) for a in (c, rough, nn)]
    return dict(base=srgb(c), normal=nn, rough=rough)


if __name__ == '__main__':
    poly, rim = outline()
    m = mesh(poly, rim); tex = paint(poly)
    name = 'peel_noir' if NOIR else 'peel'
    reset(); mat = make_material(name, tex, specular=.4)
    export_glb(name, [to_obj(name, m, mat)])
    compress(name, f'{REPO}/public/models/props/{name}.glb', 330, 2048, 80)
    print('tris', len(m.F), 'z', m.V[:, 2].min(), m.V[:, 2].max(), 'x', m.V[:, 0].min(), m.V[:, 0].max())
