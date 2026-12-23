"""DELI toppings: mozzarella ham salami prosciutto tuna gorgonzola goat_cheese parmesan.
python deli.py                 rebuilds everything
python deli.py salami ham      rebuilds only those"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deli_lib import *

TAU = 2 * math.pi

def polar_noise(seed, amp, k0=1.2, oct=4, gain=.55):
    return lambda th: amp * fbm(np.cos(th) * k0, np.sin(th) * k0, seed * 3.7, 1, oct, seed, gain)


def spots(X, Y, pts, rad, warp=0., seed=0):
    """Max over soft discs: returns normalised coordinate q (0 centre .. 1 edge, >1 outside) and index."""
    w = 1 + warp * fbm(X, Y, 0, 26, 3, seed + 90)
    best = np.full(X.shape, 9.); idx = np.zeros(X.shape, int)
    for i, (p, r) in enumerate(zip(pts, rad)):
        d = np.hypot(X - p[0], Y - p[1]) / r * w
        m = d < best; best[m] = d[m]; idx[m] = i
    return best, idx

def split_height(H, sigma_px):
    m = ndi.gaussian_filter(H, sigma_px); return m, H - m

def cavity(H, px, r):
    return H - ndi.gaussian_filter(H, r / px)

# ================================================================== melted cheeses
def melt_height(S, T, seed, wmin=.030, wvar=.022, lump=.42):
    X, Y, D = S.X, S.Y, S.D; Dp = np.maximum(D, 0); n1 = fbm(X, Y, seed, 7, 3, seed + 1); n2 = fbm(X, Y, seed, 19, 3, seed + 2)
    w = np.clip(wmin + wvar * 2 * fbm(X, Y, 5, 5, 2, seed + 21), .014, .08)
    body = 1 - np.exp(-(Dp / w) ** 1.35); H = T * body * np.clip(.74 + lump * n1 + .22 * n2, .25, 1.05)
    return H, body, n1, n2

def blister(S, rng, n, seed, rmin, rmax, dmin=.045):
    """Scattered raised blisters: q (0 centre, 1 edge) and strength per texel."""
    pts = []; t = 0
    while len(pts) < n and t < 6000:
        t += 1; p = rng.uniform(-S.size / 2, S.size / 2, 2)
        if S.sample(S.D, p[None])[0] > dmin and all(np.hypot(*(p - q)) > rmin * 1.6 for q in pts): pts.append(p)
    if not pts: return np.full(S.X.shape, 9.), np.zeros(S.X.shape)
    rad = rmin + (rmax - rmin) * rng.random(len(pts)) ** 1.8; q, i = spots(S.X, S.Y, pts, rad, 1.1, seed); return q, rng.uniform(.3, 1, len(pts))[i]

def paint_blister(S, col, q, amp, seed):
    fr = fbm(S.X, S.Y, 6, 70, 3, seed + 13); fr2 = fbm(S.X, S.Y, 6, 28, 2, seed + 15); a = amp
    col = mix(col, rgb('#e9b45c'), .85 * (1 - sstep(.7, 2.1, q + .5 * fr2)) * (.35 + .65 * a))
    ring = (1 - sstep(.55, 1.2, q + .4 * fr2)) * (.45 + .55 * a); col = mix(col, rgb('#c67a2c'), .92 * ring)
    col = mix(col, rgb('#8d451a'), .9 * (1 - sstep(.25, .95, q + .45 * fr)) * sstep(.35, .75, a)); col = mix(col, rgb('#4c2310'), .85 * (1 - sstep(.0, .62, q + .6 * fr)) * sstep(.65, .95, a))
    return col, ring

def bubbles(S, seed, spacing, prob, rlo, rhi):
    d, i, rnd, _ = worley(S.X, S.Y, spacing, seed); k = rnd[i[..., 0]]; r = rlo + (rhi - rlo) * (k / prob) ** 2
    return (k < prob) * np.sqrt(np.clip(1 - (d[..., 0] / r) ** 2, 0, 1)) * (r / rhi)

def melt_mesh(S, H, spacing, seed, low=-.008):
    macro, det = split_height(H, spacing * .5 / S.px); P, tri = S.triangulate(spacing, seed); z = S.sample(H * .3 + macro * .7, P); d = S.sample(S.D, P)
    z = z + low * (1 - sstep(-.002, .007, d)); uv = S.uv(P); return M(np.c_[P, z], tri, uv[tri]), det

def mozzarella():
    # rounded puddles, some of them two joined lobes: blobs (x,y,r), thickness, seed, blisters
    specs = [(.54, [(-.075, .0, .125), (.085, .035, .110), (.02, -.07, .085)], .0215, 11, 7), (.42, [(0, 0, .118), (.055, -.03, .085)], .0205, 23, 4),
             (.34, [(0, 0, .098), (-.03, .035, .070)], .0190, 37, 3), (.56, [(-.105, -.02, .105), (.095, .02, .118), (-.02, .045, .075)], .0210, 41, 6)]
    meshes, C, N, R = [], [], [], []
    for (size, blobs, T, seed, nb), cell in zip(specs, CELLS4):
        rng = np.random.default_rng(seed)
        def sd(X, Y):
            wx = X + .040 * fbm(X, Y, seed, 5.5, 2, seed); wy = Y + .040 * fbm(X, Y, seed + 5, 5.5, 2, seed + 1); d = np.full(X.shape, 9.)
            for a, b, r in blobs: d = smin(d, np.hypot(wx - a, wy - b) - r, .045)
            return d + .013 * fbm(X, Y, seed, 13, 2, seed + 4)
        S = Patch(sd, size, 512, cell); X, Y, D = S.X, S.Y, S.D
        H, body, n1, n2 = melt_height(S, T, seed, .030, .016, .34)
        rd = ridged(X + .05 * n1, Y + .05 * n2, seed, 8, 2, seed + 3); H += T * .14 * body * sstep(.6, .96, rd)      # stretched curd
        q, amp = blister(S, rng, nb, seed, .009, .028); H += .0026 * amp * (1 - sstep(0, 1.05, q))
        bub = bubbles(S, seed + 5, .021, .42, .0015, .0052) * sstep(-.1, .45, n1 + .25) * sstep(.012, .03, D); H += .0011 * bub
        H += .00030 * fbm(X, Y, 2, 80, 3, seed + 6) * body
        H = .022 * (1 - np.exp(-H / .022 * 1.25)) * 1.2; H = np.minimum(H, .022)
        me, det = melt_mesh(S, H, .0150 * (size / .7) ** .5, seed); meshes.append(me)
        col = mix(rgb('#faefd6'), rgb('#f6e2b6'), sstep(-.25, .5, fbm(X, Y, 5, 9, 4, seed + 8))); col = mix(col, rgb('#fdf7e8'), .75 * sstep(.05, .45, fbm(X, Y, 9, 12, 3, seed + 9)) * body)
        thin = np.exp(-H / .0040); col = mix(col, rgb('#f7e3b8'), .75 * sstep(.25, .85, thin))                                  # translucent cream, never a dark rim
        oil = sstep(.10, .5, fbm(X, Y, 14, 6, 3, seed + 31)); col = mix(col, rgb('#f3d592'), .30 * oil * body); fr2 = fbm(X, Y, 6, 28, 2, seed + 15); inn = sstep(.02, .045, D)
        ring = (1 - sstep(.5, 1.5, q + .5 * fr2)) * (.4 + .6 * amp) * inn; col = mix(col, rgb('#f0cd86'), .85 * (1 - sstep(.8, 2.1, q + .5 * fr2)) * inn); col = mix(col, rgb('#dda650'), .75 * ring); col = mix(col, rgb('#bd7a30'), .70 * (1 - sstep(.1, .8, q + .5 * fr2)) * sstep(.45, .85, amp) * inn)
        cav = np.clip(cavity(H, S.px, .006) / .0016, -1, 1); col = np.clip(col * (1 + .05 * cav[..., None]), 0, 1)
        rough = .25 + .10 * fbm(X, Y, 7, 14, 3, seed + 14) - .11 * oil + .10 * ring - .04 * sstep(.3, .8, thin)
        C.append(col); N.append(normal_from_height(det, S.px)); R.append(np.clip(rough, .09, .6))
    base, nrm, ro = grid4(C), grid4(N), grid4(R)
    L = bake_light(meshes, 1024, (.88, .74, .50), sss=.03, radius=(1, .75, .4), ground=(.6, .25, .08))
    finish('mozzarella', meshes, dict(base=srgb(lin(base) * np.clip(L * 1.06, .62, 1.04)), normal=nrm, rough=ro), specular=.5)

def gorgonzola():
    specs = [(.46, [(0, 0, .095), (.095, .045, .065), (-.085, -.05, .060)], 271, .028), (.38, [(0, 0, .088), (.055, -.06, .058)], 277, .025),
             (.50, [(-.105, .02, .072), (.0, .0, .078), (.105, -.03, .062)], 281, .027), (.33, [(0, 0, .076), (-.045, .035, .052)], 283, .022)]
    meshes, C, N, R = [], [], [], []
    for (size, blobs, seed, T), cell in zip(specs, CELLS4):
        rng = np.random.default_rng(seed)
        def sd(X, Y):
            wx = X + .032 * fbm(X, Y, seed, 10, 3, seed); wy = Y + .032 * fbm(X, Y, seed + 5, 10, 3, seed + 1); d = np.full(X.shape, 9.)
            for a, b, r in blobs: d = smin(d, np.hypot(wx - a, wy - b) - r, .03)
            return d + .012 * fbm(X, Y, seed, 28, 3, seed + 4)
        S = Patch(sd, size, 512, cell); X, Y, D = S.X, S.Y, S.D; Dn = np.clip(D / max(S.D.max(), 1e-6), 0, 1)
        H, body, n1, n2 = melt_height(S, T * .62, seed, .036, .020, .5)
        # mould: clusters of dots and crumbs gathered in the middle
        zone = sstep(.30, .75, Dn + .95 * fbm(X, Y, 3, 12, 3, seed + 5)); wx, wy = X + .008 * fbm(X, Y, 1, 60, 2, seed + 6), Y + .008 * fbm(X, Y, 2, 60, 2, seed + 7)
        d, i, k, _ = worley(wx, wy, .0145, seed + 8); r_ = .0025 + .0055 * k[i[..., 0]]; dot = (k[i[..., 0]] > .30) * (1 - sstep(.55, 1.05, d[..., 0] / r_)) * zone
        d2, i2, k2, _ = worley(wx, wy, .0062, seed + 9); dot2 = (k2[i2[..., 0]] > .55) * (1 - sstep(.4, 1.1, d2[..., 0] / .0022)) * sstep(.2, .7, zone)
        d3, i3, k3, _ = worley(wx * 1.05, wy, .023, seed + 10, k=2); cr = (k3[i3[..., 0]] > .42) * sstep(.0, .006, (d3[..., 1] - d3[..., 0])) * zone       # crumbs
        H += .0085 * cr * (.55 + .45 * k3[i3[..., 0]]) * (1 + .5 * n2) - .0028 * dot + .0011 * cr * fbm(X, Y, 4, 120, 3, seed + 11)
        q, amp = blister(S, rng, 3, seed, .006, .013, .018); amp = amp * .8; H += .0022 * amp * (1 - sstep(0, 1.05, q)); H += .0008 * bubbles(S, seed + 5, .016, .35, .001, .004) * body
        me, det = melt_mesh(S, np.minimum(H, .030), .0098, seed); meshes.append(me)
        g = fbm(X, Y, 3, 70, 4, seed + 12); col = mix(rgb('#f2dfa8'), rgb('#eccb7c'), sstep(-.3, .4, fbm(X, Y, 5, 11, 4, seed + 13))); col = mix(col, rgb('#faf0d2'), .75 * cr * sstep(-.3, .3, g + .2))
        thin = np.exp(-H / .0042); col = mix(col, rgb('#f0d08a'), .8 * sstep(.15, .6, thin)); col = mix(col, rgb('#ecd2a2'), .85 * sstep(.6, .95, thin))
        halo = ndi.gaussian_filter(np.maximum(dot, .7 * dot2), .005 / S.px); col = mix(col, rgb('#aeb08a'), np.clip(1.25 * halo, 0, .72))
        mc = mix(rgb('#56716c'), rgb('#74855f'), sstep(-.3, .3, fbm(X, Y, 8, 40, 2, seed + 14))); col = mix(col, mc, .92 * dot); col = mix(col, rgb('#25383a'), .8 * dot * sstep(-.05, .35, g + .25 * k[i[..., 0]])); col = mix(col, rgb('#3e5653'), .8 * dot2)
        col, ring = paint_blister(S, col, q, amp * .8, seed)
        C.append(np.clip(col, 0, 1)); N.append(normal_from_height(det, S.px)); R.append(np.clip(.24 + .14 * g + .16 * cr + .22 * dot - .08 * sstep(.2, .7, thin), .1, .7))
    base, nrm, ro = grid4(C), grid4(N), grid4(R)
    L = bake_light(meshes, 1024, (.86, .70, .38), sss=.022, radius=(1, .75, .4), ground=(.72, .5, .2))
    finish('gorgonzola', meshes, dict(base=srgb(lin(base) * np.clip(L * 1.06, .62, 1.04)), normal=nrm, rough=ro), specular=.5)

# ================================================================== salami
def marbled_meat(X, Y, seed):
    """Fine cured pork: brick to mahogany lean, small translucent fat grains with soft borders. Colour, height, fat mask."""
    def grains(sp, lo, hi, prob, sd, wf, wa):
        wx = X + wa * fbm(X, Y, 1, wf, 3, sd); wy = Y + wa * fbm(X, Y, 2, wf, 3, sd + 1)
        d, i, rnd, _ = worley(wx, wy, sp, sd + 2, k=3); f = np.full(X.shape, -9.)
        for j in range(3):
            q = rnd[i[..., j]]; f = np.maximum(f, np.where(q < prob, lo + (hi - lo) * (q / prob) ** 2.2, -1) - d[..., j])
        return f
    n = fbm(X, Y, 3, 150, 3, seed + 4); nl = fbm(X, Y, 3, 26, 3, seed + 14); nb = fbm(X, Y, 6, 9, 2, seed + 15)
    f1 = sstep(-.0012, .0022, grains(.0165, .0010, .0074, .74, seed, 95, .012) + .0010 * n)
    f2 = sstep(-.0007, .0012, grains(.0068, .0004, .0020, .55, seed + 30, 160, .005))
    fat = np.maximum(f1 * np.clip(.62 + .7 * nl, .25, 1), .55 * f2)
    meat = mix(rgb('#701a10'), rgb('#a5331b'), np.clip(.48 + .75 * nl + .45 * n + .45 * nb, 0, 1))
    fatc = mix(rgb('#cb7444'), rgb('#ecb98c'), np.clip(.45 + .8 * nl + .5 * n, 0, 1))
    return mix(meat, fatc, .80 * fat), -.00025 * fat + .0004 * n + .0008 * nl, fat

def salami():
    specs = [(.126, 1.10, .30, 61), (.114, .95, .34, 67), (.131, 1.30, .27, 71), (.120, 1.15, .36, 79)]     # radius, curl angle, curl band, seed
    from scipy.interpolate import LinearNDInterpolator
    meshes, C, N, R = [], [], [], []
    for (r0, ang, band, seed), cell in zip(specs, CELLS4):
        pn = polar_noise(seed, .045, 1.0, 3); pf = polar_noise(seed + 1, .014, 7, 3)
        rf = lambda th: r0 * (1 + .045 * np.cos(2 * th + seed) + pn(th) + pf(th))
        S = Sheet(rf, 2.24 * r0, 512, cell); X, Y, D, TH = S.X, S.Y, S.D, S.TH; Dp = np.maximum(D, 0)
        P, tri, nr = S.triangulate(84, .0128, ((.005, .95), (.013, .9), (.022, .85)), seed)
        th = np.arctan2(P[:, 1], P[:, 0]); r = np.hypot(P[:, 0], P[:, 1]); rm = rf(th)
        # arc-length curl, uneven around the rim
        A = ang * np.clip(1 + .9 * fbm(np.cos(th) * 1.4, np.sin(th) * 1.4, seed, 1, 3, seed + 5) + .22 * np.cos(2 * th + seed * 1.7), .35, 1.45)
        ns = 60; u = (np.arange(ns) + .5) / ns; s = r[:, None] * u; g = np.clip((s / rm[:, None] - (1 - band * 1.8)) / (band * 1.8), 0, 1) ** 1.25
        sl = A[:, None] * g; ds = r / ns; ro = (np.cos(sl) * ds[:, None]).sum(1); z = (np.sin(sl) * ds[:, None]).sum(1); dv = S.sample(D, P)
        z = z + .0060 * fbm(P[:, 0], P[:, 1], seed, 13, 2, seed + 8) + .0026 * fbm(P[:, 0], P[:, 1], seed, 32, 2, seed + 7)
        lev = np.quantile(z, .20); mid = np.c_[ro * np.cos(th), ro * np.sin(th), np.logaddexp(z / .0016, lev / .0016) * .0016]
        m = shell(S, P, tri, nr, mid, .0082 * (.62 + .38 * sstep(0, .010, dv))); m.V[:, 2] -= m.V[:, 2].min(); meshes.append(m)
        zf = np.nan_to_num(LinearNDInterpolator(P, z)(X, Y), nan=.1); zf = ndi.gaussian_filter(zf, 3)
        col, H, fat = marbled_meat(X, Y, seed); n = fbm(X, Y, 8, 45, 3, seed + 10); gl = fbm(X, Y, 12, 11, 3, seed + 12)
        pool = sstep(-.0030, .0026, lev + .0022 + .0016 * n - zf) * sstep(.012, .034, Dp)
        # rim: the same meat, a little deeper and drier, fading unevenly inwards
        hot = np.clip(.55 + 1.1 * polar_noise(seed + 20, 1., 1.6, 3)(TH) + .5 * gl, 0, 1); rim = np.exp(-Dp / (.0055 + .016 * hot)) * np.clip(.80 + .5 * n, .4, 1)
        col = mix(col, col * np.array([.80, .66, .62]) + np.array([.02, .012, .008]), .85 * rim * (.45 + .55 * hot))
        bl = sstep(.22, .55, fbm(X, Y, 11, 20, 3, seed + 11)) * (1 - pool); col = mix(col, col * np.array([.82, .70, .66]), .55 * bl)
        oil = np.clip(col * np.array([1.04, .92, .72]) + np.array([.045, .030, .0]), 0, 1); col = mix(col, oil, .80 * pool)
        H = H + .0011 * bubbles(S, seed + 6, .0175, .50, .0022, .0075) * (1 - pool) + .0006 * n; H = H * (1 - .78 * pool)
        wet = sstep(-.20, .35, gl); rough = .43 - .12 * wet + .06 * n + .05 * rim - .03 * fat
        C.append(np.clip(col, 0, 1)); N.append(normal_from_height(H, S.px)); R.append(np.clip(mix(rough, .25 + .04 * n, .8 * pool), .22, .50))
    base, nrm, ro = grid4(C), grid4(N), grid4(R)
    L = bake_light(meshes, 1024, (.42, .10, .05), sss=.015, radius=(1, .35, .18), ground=(.6, .32, .14))
    finish('salami', meshes, dict(base=srgb(lin(base) * np.clip(L * 1.12, .62, 1.12)), normal=nrm, rough=ro), specular=.5, clearcoat=.25, cc_rough=.30)

# ================================================================== cooked ham
def recentre(m):
    m.V[:, :2] -= (m.V[:, :2].max(0) + m.V[:, :2].min(0)) / 2; m.V[:, 2] -= m.V[:, 2].min(); return m

def ridge(s, s0, w, A):
    """Slope of a soft pleat: goes up then down around s0."""
    u = (s - s0) / w; return -A * u * np.exp(.5 - .5 * u * u)

def ham():
    # thin wide slices: radii, seed, direction of the pleats, pleats [(s0, width, slope)], fold-over (s0) or None, lifted edges [(angle, spread, height)]
    specs = [(.330, .245, 101, .4, [(-.02, .022, .95), (.16, .018, .55)], None, [(2.3, .35, .062), (-.6, .30, .055), (4.0, .22, .050), (.7, .18, .035)]),
             (.290, .255, 113, 1.9, [(.03, .020, 1.10)], None, [(.5, .35, .058), (3.4, .30, .065), (-1.2, .2, .045)]),
             (.340, .215, 127, -.5, [(-.10, .024, .8)], .150, [(2.0, .35, .055), (4.6, .3, .050), (3.2, .2, .04)]),
             (.215, .165, 139, .9, [(-.07, .020, 1.0)], .035, [(1.2, .4, .035)])]
    meshes, C, N, R = [], [], [], []
    for (ra, rb, seed, dr, pleats, fo, lifts), cell in zip(specs, CELLS4):
        fatside = seed * 1.0 % TAU - math.pi; angd = lambda th, a: np.abs((th - a + math.pi) % TAU - math.pi)
        lo, mi, hi = polar_noise(seed, .20, 1.0, 2), polar_noise(seed + 1, .13, 2.6, 3), polar_noise(seed + 2, .045, 9, 3)
        orig = lambda th: 1 - sstep(.9, 1.35, angd(th, fatside))          # part of the outline that is the natural rind
        rf = lambda th: ((np.abs(np.cos(th)) / ra) ** 2.4 + (np.abs(np.sin(th)) / rb) ** 2.4) ** (-1 / 2.4) * (1 + lo(th) + (1 - .85 * orig(th)) * (mi(th) + hi(th)))
        th_ = np.linspace(-math.pi, math.pi, 721); S = Sheet(rf, 2.06 * rf(th_).max(), 512, cell); X, Y, D, TH = S.X, S.Y, S.D, S.TH
        sp = .0215 * ra / .33; P, tri, nr = S.triangulate(int(130 * (ra / .33) ** .4), sp, ((.007, .9), (.020, .8)), seed)
        ca, sa = math.cos(dr), math.sin(dr); Q = np.c_[P[:, 0] * ca + P[:, 1] * sa, -P[:, 0] * sa + P[:, 1] * ca]
        def slope(s, y):
            wob = .10 * fbm(y, 0 * y, seed, 3.5, 2, seed + 3); th = .06 * fbm(s, y, seed, 6, 2, seed + 4)
            for k, (s0, w, A) in enumerate(pleats):
                fade = .25 + .95 * sstep(-.35, .30, fbm(y, 0 * y, k + 7, 3.2, 2, seed + 6)); th = th + ridge(s, s0 + wob + y * (.25 - .3 * k), w * (1 + .3 * y / rb), A * fade)
            if fo is not None:
                e = s - (fo + .7 * wob - .22 * y); th = th * (1 - sstep(-.02, .0, e)) + 3.16 * sstep(-.028, .028, e) - .09 * sstep(.03, .06, e) + .05 * sstep(.10, .16, e)
            return th
        mid = bend(Q, slope); dv = S.sample(D, P); tp = np.arctan2(P[:, 1], P[:, 0])
        up = np.zeros(len(P))
        for a, w, h in lifts: up += .5 * h * np.exp(-(angd(tp, a) / w) ** 2) * sstep(.10, 0, dv) ** 1.7
        ux, uy = mid[:, 0], mid[:, 1]; und = .011 * fbm(ux, uy, seed, 5.5, 3, seed + 8) + (.012 * fbm(ux, uy, seed, 13, 2, seed + 9) * sstep(.10, 0, dv) if fo is None else 0)
        mid[:, 2] += (up if fo is None else up * (Q[:, 0] < fo - .05)) + und
        t = .0070 * (1 + .25 * fbm(P[:, 0], P[:, 1], 1, 14, 2, seed)) * (.45 + .55 * sstep(0, .012, dv))
        m = shell(S, P, tri, nr, mid, t); fl = np.quantile(m.V[:, 2], .10); lowz = m.V[:, 2] < fl; m.V[lowz, 2] = fl - .10 * (fl - m.V[lowz, 2]); m = recentre(m); meshes.append(m)
        lift = np.clip(sum(np.exp(-(angd(TH, a) / w) ** 2) for a, w, h in lifts), 0, 1)
        # ---- colour: muscle areas, pale marbling, thin translucent zones, fat rim, roasted torn edges
        wx = X + .10 * fbm(X, Y, 1, 5, 3, seed + 5); wy = Y + .10 * fbm(X, Y, 2, 5, 3, seed + 6)
        d, i, rnd, _ = worley(wx, wy, .21, seed + 7); e = d[..., 1] - d[..., 0]; mus = rnd[i[..., 0]]
        g = fbm(X, Y, 3, 55, 4, seed + 8); gl = fbm(X, Y, 4, 7, 4, seed + 9); an = mus * 3.1 + 1.2 * fbm(X, Y, 3, 3, 1, seed)
        fib = fbm((X * np.cos(an) + Y * np.sin(an)) * .25, -X * np.sin(an) + Y * np.cos(an), mus * 9, 90, 3, seed + 10)
        v = np.clip(.50 + .85 * gl + .55 * (mus - .5) + .16 * g + .14 * fib, 0, 1)
        col = mix(rgb('#d27466'), rgb('#eeb09b'), v); col = mix(col, rgb('#bd5347'), .55 * sstep(.05, .5, fbm(X, Y, 8, 6, 3, seed + 11))); col = mix(col, rgb('#f3c7ae'), .50 * sstep(.08, .5, fbm(X, Y, 11, 9, 4, seed + 21)))
        seam = (1 - sstep(.0, .034, e + .022 * g + .016 * gl)) * sstep(-.05, .40, fbm(X, Y, 9, 6, 3, seed + 12)); col = mix(col, rgb('#f4cdb2'), .42 * seam)
        vein = sstep(.90, .985, ridged(X + .04 * gl, Y + .04 * g * .4, seed, 7, 3, seed + 13)) * sstep(-.05, .35, fbm(X, Y, 4, 5, 2, seed + 14)); col = mix(col, rgb('#f4d2b8'), .30 * vein)
        o = orig(TH); ed = np.maximum(D, 0) + .006 * fbm(X, Y, 5, 30, 3, seed + 15); fw = .022 + .016 * fbm(X, Y, 6, 6, 2, seed + 16)
        fat = o * (1 - sstep(fw, fw + .010, ed)); col = mix(col, mix(rgb('#f6dfc0'), rgb('#eec594'), np.clip(.4 + g, 0, 1)), .88 * fat)
        thin = sstep(.12, .5, fbm(X, Y, 12, 6, 3, seed + 17)); col = mix(col, rgb('#d9734a'), .20 * thin * (1 - fat))
        jag = fbm(X, Y, 7, 38, 3, seed + 18); patch = sstep(-.25, .30, fbm(X, Y, 6, 6, 2, seed + 19) + .55 * lift)
        roast = np.clip((1 - sstep(.0, .016 + .055 * lift, ed + .010 * jag)) * (.35 + .65 * patch), 0, 1); col = mix(col, rgb('#a8452a'), .78 * roast)
        dark = (1 - sstep(.0, .0045 + .014 * lift, ed + .006 * jag)) * patch; col = mix(col, rgb('#5a1f12'), .88 * dark)
        d, i, k, _ = worley(X + .004 * g, Y, .034, seed + 20); hb = (k[i[..., 0]] > .72) * (1 - sstep(.5, 1.1, d[..., 0] / (.0012 + .0022 * k[i[..., 0]] ** 4))); col = mix(col, rgb('#4b4a1e'), .75 * hb)
        H = .0004 * fib + .0005 * g + .0022 * fbm(X, Y, 4, 18, 3, seed + 22) - .0005 * seam + .0008 * fat + .0006 * hb
        wet = sstep(-.05, .4, fbm(X, Y, 10, 8, 3, seed + 23)); C.append(np.clip(col, 0, 1)); N.append(normal_from_height(H, S.px)); R.append(np.clip(.40 - .17 * wet + .10 * g + .20 * roast - .05 * fat, .16, .75))
    base, nrm, ro = grid4(C), grid4(N), grid4(R)
    L = bake_light(meshes, 1024, (.78, .36, .26), sss=.025, radius=(1, .5, .32), ground=(.6, .32, .12))
    finish('ham', meshes, dict(base=srgb(lin(base) * np.clip(L * 1.06, .15, 1.05)), normal=nrm, rough=ro), specular=.5)

# ================================================================== prosciutto
def prosciutto():
    # three long strips stacked in the atlas (1024 x 341 px each); one layer, double sided
    specs = [(.92, 21, 1.35, 151), (.86, 26, 1.5, 163), (.95, 17, 1.25, 173)]
    meshes, C, N, R = [], [], [], []
    for j, (ln, k, A0, seed) in enumerate(specs):
        W = .265; na = polar_noise(seed, .05, 1.2, 2); nb = polar_noise(seed + 1, .035, 6, 4)
        def rf(th):
            a, b = ln / 2 * .96, W / 2; c, s_ = np.abs(np.cos(th)) / a, np.abs(np.sin(th)) / b
            return (c ** 3.2 + s_ ** 3.2) ** (-1 / 3.2) * (.94 + na(th) + nb(th))
        S = Sheet(rf, ln * 1.04, 1024, (0, j * 341 / 1024, 1), 341 / 1024); X, Y, D = S.X, S.Y, S.D
        P, tri, nr = S.triangulate(190, .0118, ((.007, .85),), seed)
        ph = lambda x, y: seed + 9 * y * math.sin(seed) + 6.5 * fbm(x, y, seed, 2.6, 2, seed + 3)
        amp = lambda x, y: A0 * (.55 + .8 * sstep(-.4, .4, fbm(x, y, seed + 2, 3.5, 2, seed + 4))) * (1 + 1.1 * y / W * math.cos(seed))
        mid = bend(P, lambda x, y: amp(x, y) * np.sin(k * x + ph(x, y)), 160)
        mid[:, 1] += .10 * np.sin(mid[:, 0] * 5 + seed)      # the ribbon meanders
        # sag: valleys rest on the pizza
        zl = mid[:, 2] - np.poly1d(np.polyfit(mid[:, 0], mid[:, 2], 3))(mid[:, 0]); zl -= np.quantile(zl, .12); mid[:, 2] = np.where(zl < 0, .15 * zl, zl * .92)
        uv = S.uv(P); m = recentre(M(mid, tri, uv[tri])); meshes.append(m)
        yy = Y / W + .5 + .12 * fbm(X, Y, 1, 3.5, 3, seed + 5)               # 0..1 across the slice
        g = fbm(X, Y, 3, 55, 4, seed + 8); gl = fbm(X * .5, Y, 4, 9, 3, seed + 9); fib = fbm(X * .16, Y + .02 * gl, 6, 120, 3, seed + 10)
        col = mix(rgb('#a5333a'), rgb('#cf6a62'), np.clip(.45 + .9 * gl + .35 * fib, 0, 1)); col = mix(col, rgb('#8d2430'), .5 * sstep(.0, .5, fbm(X * .6, Y, 8, 7, 3, seed + 11)))
        m1 = ridged(X * .28 + .05 * gl, Y + .03 * fbm(X, Y, 2, 6, 3, seed + 6), seed, 17, 2, seed + 12)
        marb = sstep(.80, .97, m1) * sstep(-.15, .35, fbm(X * .7, Y, 5, 6, 2, seed + 13)); col = mix(col, rgb('#efc4b2'), .75 * marb)
        fine = sstep(.86, .97, ridged(X * .3, Y, seed + 5, 45, 2, seed + 14)) * .35; col = mix(col, rgb('#e6aa9b'), fine)
        fe = 1 - yy + .05 * g + .10 * fbm(X, Y, 9, 5, 2, seed + 15); fat = 1 - sstep(.13, .20, fe); trans = sstep(.12, .2, fe) * (1 - sstep(.2, .32, fe))
        col = mix(col, rgb('#e39a8b'), .55 * trans); fc = mix(rgb('#f6e6d6'), rgb('#efcdb6'), np.clip(.4 + gl + .5 * g, 0, 1)); col = mix(col, fc, .95 * fat)
        ed = np.maximum(D, 0) + .003 * g; col = mix(col, rgb('#7a1c26'), .5 * (1 - sstep(0, .008, ed)) * (1 - fat))
        H = .0006 * fib + .0005 * g + .0012 * gl + .0008 * marb + .0008 * fat
        C.append(col); N.append(normal_from_height(H, S.px, 1.0)); R.append(np.clip(.40 + .10 * fbm(X, Y, 10, 12, 3, seed + 19) - .10 * fat - .06 * marb, .2, .8))
    st = lambda a: np.concatenate(a + [a[-1][-(1024 - 341 * 3):]], 0)
    base, nrm, ro = st(C), st(N), st(R)
    L = bake_light(meshes, 1024, (.6, .2, .18), sss=.02, radius=(1, .4, .3), thin=True)
    finish('prosciutto', meshes, dict(base=srgb(lin(base) * np.clip(L * 1.15, .12, 1.08)), normal=nrm, rough=ro), double=True, specular=.5)

# ================================================================== parmesan shavings
def parmesan():
    # half length, half width, bend (rad over the length), direction (+1 cup, -1 arch), wave, seed
    specs = [(.150, .062, .80, -1, .22, 181), (.165, .075, .62, -1, .30, 191), (.115, .055, .70, 1, .15, 197), (.140, .085, .60, -1, .40, 211)]
    meshes, C, N, R = [], [], [], []
    for (a, b, curl, sg, wv, seed), cell in zip(specs, [(0, 0, .5), (.5, 0, .5), (0, .25, .5), (.5, .25, .5)]):
        na = polar_noise(seed, .16, 1.6, 3); nb = polar_noise(seed + 1, .07, 13, 4, .7)
        def rf(th):
            c, s_ = np.abs(np.cos(th)) / a, np.abs(np.sin(th)) / b
            return (c ** 2.8 + s_ ** 2.8) ** (-1 / 2.8) * (1 + na(th) + nb(th))
        S = Sheet(rf, 2.42 * a, 512, cell, .5); X, Y, D = S.X, S.Y, S.D
        P, tri, nr = S.triangulate(130, .0125, ((.004, .9), (.011, .75)), seed)
        th0 = .35 * math.sin(seed); ca, sa = math.cos(th0), math.sin(th0); Q = np.c_[P[:, 0] * ca + P[:, 1] * sa, -P[:, 0] * sa + P[:, 1] * ca]
        n = 80; u = (np.arange(n) + .5) / n; ss = Q[:, 0][:, None] * u; y = np.repeat(Q[:, 1:2], n, 1); ds = (Q[:, 0] / n)[:, None]
        sl = sg * curl * ss / a * .5 * (1 + 1.2 * y / b * .35 * math.cos(seed)) + wv * fbm(ss, y, seed, 9, 2, seed + 2)
        mid = np.stack([(np.cos(sl) * ds).sum(1), Q[:, 1], (np.sin(sl) * ds).sum(1) + .010 * wv * np.sin(Q[:, 1] / b * 2 + seed)], 1)
        dv = S.sample(D, P); mid[:, 2] -= mid[:, 2].min(); mid[:, 2] *= (.22 + .78 * sstep(0, .045, dv)) if sg < 0 else 1; t = .0055 * (1 + .5 * fbm(P[:, 0], P[:, 1], 1, 16, 2, seed)) * (.45 + .55 * sstep(0, .012, dv))
        m = shell(S, P, tri, nr, mid, t); m = settle(m); meshes.append(m)
        g = fbm(X, Y, 3, 80, 3, seed + 8, .5); gl = fbm(X, Y, 4, 12, 3, seed + 9)
        stri = fbm(X * .12, Y, 5, 130, 3, seed + 10)          # knife marks
        col = mix(rgb('#edc873'), rgb('#f8e4a6'), np.clip(.5 + .8 * gl + .5 * g + .25 * stri, 0, 1))
        d, i, rnd, _ = worley(X, Y, .012, seed + 11); cr = (rnd[i[..., 0]] > .82) * (1 - sstep(.0012, .0030, d[..., 0])); col = mix(col, rgb('#fffaea'), .8 * cr)
        crk = sstep(.90, .98, ridged(X + .02 * gl, Y, seed, 15, 2, seed + 12)) * sstep(0, .3, gl); col = mix(col, rgb('#cfa85c'), .5 * crk)
        ed = np.maximum(D, 0) + .004 * g; edge = 1 - sstep(.001, .009, ed); col = mix(col, rgb('#e2ab4c'), .55 * edge)
        H = .0011 * g * (.5 + 1.8 * edge) + .0006 * stri + .0010 * gl - .0014 * crk + .0005 * cr
        C.append(col); N.append(normal_from_height(H, S.px, 1.0)); R.append(np.clip(.50 + .12 * g + .12 * edge - .08 * sstep(0, .4, gl), .3, .85))
    # ---- grated: a thin lacy film of melted cheese with strands drawn into it, and loose strands lying flat on top
    rows = 44; rh = 11; T_ = {k: np.zeros((512, 1024) + s_) for k, s_ in (('c', (3,)), ('n', (3,)), ('r', ()))}; T_['n'][..., 2] = 1; T_['r'] += .4; T_['c'] += rgb('#f4dc98')
    u = np.linspace(0, 1, 256)[None]; v = np.arange(rows * rh)[:, None]; row = v // rh; r = np.random.default_rng(5); t1, t2 = r.random(rows)[row], r.random(rows)[row]
    g = fbm(u * 14, v / 5., 0, 1, 2, 31); gl = fbm(u * 4, row * 3.7, 0, 1, 2, 33); c = mix(rgb('#f9df98'), rgb('#fef1c8'), np.clip(t1 + .4 * g + .5 * gl, 0, 1))
    c = mix(c, rgb('#f0c670'), .40 * (t2 > .80) * sstep(-.1, .4, gl) + .15 * sstep(.12, 0, np.minimum(u, 1 - u))); T_['c'][:rows * rh, 768:] = c; T_['n'][:rows * rh, 768:] = normal_from_height(.0003 * g, .10 / 256); T_['r'][:rows * rh, 768:] = np.clip(.32 + .08 * g, .2, .5)
    for half, (rad, seed) in enumerate(((.145, 401), (.125, 409))):
        r = np.random.default_rng(seed); size = 2.75 * rad; px = 384; strands = []
        for k in range(92):
            ln = r.uniform(.026, .070); an = r.uniform(0, math.pi) if r.random() < .6 else .5 + r.normal(0, .5); rr = math.sqrt(r.random()) * (1.05 if k % 4 == 0 else .80) * rad; a = r.uniform(0, TAU)
            strands.append((np.array([math.cos(a), math.sin(a) * .88]) * rr, an, ln, r.normal(0, 8), r.uniform(.0021, .0033)))
        def film(X, Y):
            d = np.hypot(X, Y * 1.12) - rad * .90 + .075 * fbm(X, Y, seed, 11, 3, seed)
            return np.maximum(d, .10 * (-.10 - fbm(X, Y, seed, 13, 4, seed + 3)))
        S = Patch(film, size, px, (half * .375, .5, .375)); X, Y, D = S.X, S.Y, S.D; Dp = np.maximum(D, 0)
        H = .0036 * (1 - np.exp(-(Dp / .012) ** 1.3)) * (1 + .5 * fbm(X, Y, 2, 14, 2, seed + 5)); g = fbm(X, Y, 3, 70, 3, seed + 6); gl = fbm(X, Y, 5, 12, 3, seed + 7)
        col = mix(rgb('#f6d480'), rgb('#fbe6b0'), np.clip(.45 + .8 * gl + .3 * g, 0, 1)); emb = np.zeros_like(X)
        for p, an, ln, cu, w in strands[::2]:                        # half of the strands have sunk into the film
            dx, dy = X - p[0], Y - p[1]; uu = dx * math.cos(an) + dy * math.sin(an); vv = -dx * math.sin(an) + dy * math.cos(an) - .5 * cu * uu * uu
            f = np.sqrt(np.clip(1 - (vv / (w * 1.25)) ** 2, 0, 1)) * sstep(ln / 2, ln / 2 - .012, np.abs(uu)); emb = np.maximum(emb, f)
        H = H + .0022 * emb * sstep(.0, .006, D); col = mix(col, rgb('#fdecb4'), .6 * emb); gold = sstep(.12, .5, fbm(X, Y, 8, 13, 3, seed + 8)); col = mix(col, rgb('#e3a03a'), .55 * gold); col = mix(col, rgb('#eec06a'), .6 * sstep(.007, 0, D))
        me, det = melt_mesh(S, H, .0125, seed, -.004); meshes.append(me); sl = (slice(0, px), slice(half * px, half * px + px)); T_['c'][sl] = np.clip(col, 0, 1); T_['n'][sl] = normal_from_height(det, S.px); T_['r'][sl] = np.clip(.26 + .08 * g + .10 * emb, .15, .5)
        V, F, U = [me.V], [me.F], [me.UV]; n0 = len(me.V); ns = 5; top = np.zeros_like(H)
        for k, (p, an, ln, cu, w) in enumerate([q for i, q in enumerate(strands) if i % 2]):
            t = np.linspace(-.5, .5, ns) * ln; hd = an + cu * t; pts = np.cumsum(np.stack([np.cos(hd), np.sin(hd)], 1) * ln / (ns - 1), 0); pts += p - pts.mean(0)
            fine = np.linspace(-.5, .5, 60); q = np.stack([np.interp(fine, t / ln, pts[:, i]) for i in (0, 1)], 1); z = np.maximum(S.sample(np.maximum(H, 0), pts), S.sample(top, pts)); z = np.minimum(ndi.gaussian_filter1d(z, .7), .0060) - .55 * w; z[[0, -1]] -= .35 * w
            hw = w * np.array([.5, 1, 1.1, 1, .5]); th = w * 1.15; nx = np.stack([-np.sin(hd), np.cos(hd)], 1); prof = np.array([[-1.1, -1.], [-.6, .85], [.6, .85], [1.1, -1.]]); prof[:, 1] = prof[:, 1] * .5 + .5
            for j in range(4): V.append(np.c_[pts + nx * (hw * prof[j, 0])[:, None], np.where(prof[j, 1] < .1, np.minimum(z - .003, -.001), z + th * prof[j, 1])])
            c_ = ((q + size / 2) / S.px).astype(int).clip(0, px - 1); m = np.zeros_like(H); m[c_[:, 1], c_[:, 0]] = np.interp(fine, t / ln, z) + th; top = np.maximum(top, ndi.maximum_filter(m, 5))
            idx = n0 + np.arange(4 * ns).reshape(4, ns); n0 += 4 * ns; ro_ = (k * 7 + 22 * half) % rows
            uu = .755 + np.linspace(0, 1, ns) * .24; vv = .5 + (ro_ + np.array([.12, .38, .62, .88])) * rh / 1024; UVs = np.stack(np.broadcast_arrays(uu[None], vv[:, None]), -1).reshape(-1, 2)
            q = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4); f = np.vstack([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
            VV = np.vstack(V); nn = np.cross(VV[f[:, 1]] - VV[f[:, 0]], VV[f[:, 2]] - VV[f[:, 0]]); f = f[:, ::-1] if nn[:, 2].sum() < 0 else f; F.append(f); U.append(UVs[f - idx[0, 0]])
        meshes[-1] = M(np.vstack(V), np.vstack(F), np.vstack(U))
    lower = lambda a: np.concatenate([np.concatenate(a[:2], 1), np.concatenate(a[2:4], 1)], 0); base, nrm, ro = (np.concatenate([lower(a), T_[k]], 0) for a, k in ((C, 'c'), (N, 'n'), (R, 'r')))
    L = bake_light(meshes, 1024, (.86, .68, .32), sss=.015, radius=(1, .75, .35), ground=(.6, .42, .2))
    L[512:] = np.clip(L[512:], .90, None)
    finish('parmesan', meshes, names=[f'parmesan_{c}' for c in 'abcd'] + ['parmesan_shred_a', 'parmesan_shred_b'], tex= dict(base=srgb(lin(base) * np.clip(L * 1.06, .60, 1.04)), normal=nrm, rough=ro), specular=.45)

def settle(m, it=60):
    """Tilt a rigid piece until it rests stably on z=0 (centre of mass above its support)."""
    V = m.V - m.V.mean(0)
    for _ in range(it):
        k = np.argsort(V[:, 2])[:max(6, len(V) // 60)]; low = V[:, 2] < V[:, 2].min() + .0025; c = V[low, :2].mean(0)
        if np.hypot(*c) < .012: break
        ax = np.array([-c[1], c[0], 0]) / np.hypot(*c); an = -.02 * min(1, np.hypot(*c) / .04)
        K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); Rm = np.eye(3) + math.sin(an) * K + (1 - math.cos(an)) * K @ K
        V = V @ Rm.T
    m.V = V; return recentre(m)

# ================================================================== goat cheese
def goat_cheese():
    specs = [(.138, .0325, .022, 223, .05), (.142, .0305, .028, 227, .07), (.134, .0335, .019, 229, .03), (.139, .0315, .025, 233, .08)]   # rind radius, height, skirt width, seed, ovality
    from scipy.interpolate import PchipInterpolator
    meshes, C, N, R = [], [], [], []
    for (r0, h0, foot, seed, ov), cell in zip(specs, CELLS4):
        # profile: sunk creamy centre, thin rind partly standing and partly collapsed, sides flowing out into a feathered skirt
        nth = 256; tg = np.linspace(-math.pi, math.pi, nth + 1); cs, sn = np.cos(tg), np.sin(tg); nz = lambda f, k, o=2: fbm(cs * f, sn * f, seed, 1, o, seed + k)
        rt = r0 * (1 + ov * np.cos(2 * tg + seed) + .06 * nz(1.2, 0) + .022 * nz(5, 9, 3)); stand = sstep(-.45, .30, nz(1.6, 12) + .35 * nz(5, 13)); ft = foot * (.18 + 1.6 * sstep(-.05, .50, nz(1.9, 2, 3) + .35 * nz(4.5, 7)))
        hh = h0 * (.80 + .20 * stand) * (1 + .10 * nz(6, 8)); ns = 440; Lp = (r0 + h0 + foot) * 1.50; s = (np.arange(ns) + .5) / ns * Lp; PR, PZ, PE = [], [], []
        for a, b, c, k in zip(rt, hh, ft, stand):
            zc = b - (.0015 + .0085 * k); w = .010 + .006 * (1 - k)
            pr = [0, a - .046, a - .026, a - .013, a - .006, a + .15 * w, a + w, a + w + .30 * c, a + w + .70 * c, a + w + c, a + w + c + .006]; pz = [zc, zc, zc + .20 * (b - zc), b - .0004, b, b * .80, b * .40, b * .155, b * .055, .0002, -.005]
            q = np.linspace(0, 1, len(pr)); f = np.linspace(0, 1, 500); rr_, zz_ = PchipInterpolator(q, pr)(f), PchipInterpolator(q, pz)(f); al = np.r_[0, np.cumsum(np.hypot(np.diff(rr_), np.diff(zz_)))]
            PR.append(np.interp(s, al, rr_)); PZ.append(np.interp(s, al, zz_)); PE.append(al[-1])
        PR, PZ, PE = np.array(PR), np.array(PZ), np.array(PE); PE = ndi.gaussian_filter1d(PE, 1.5, mode='wrap'); PE[-1] = PE[0]
        rf = lambda th, tg=tg, PE=PE: np.interp(th, tg, PE)
        S = Sheet(rf, 2.10 * PE.max(), 512, cell); X, Y, D, TH = S.X, S.Y, S.D, S.TH
        look = lambda A, th, r: ndi.map_coordinates(A, [(th + math.pi) / TAU * nth, np.clip(r / Lp * ns - .5, 0, ns - 1)], order=1, mode='nearest')
        zz = look(PZ, TH, S.R); q_ = S.R - np.interp(TH, tg, rt); side = sstep(-.0045, .003, q_); footm = sstep(.0175, .010, zz) * side; top = 1 - side
        g = fbm(X, Y, 3, 70, 4, seed + 8, .6); gl = fbm(X, Y, 4, 9, 3, seed + 9); q = q_ + .010 * gl
        ringm = sstep(-.046, -.020, q + .016 * fbm(X, Y, 6, 14, 3, seed + 19)) * (1 - sstep(-.016, -.008, q)); rimm = sstep(-.016, -.008, q) * (1 - footm); centre = 1 - sstep(-.046, -.022, q)
        # wrinkled skin: folds running around the rind, broken up
        ua = TH * r0; wr = ridged(np.cos(TH) * 3 + 0 * q, np.sin(TH) * 3, q_ * 150 + .8 * gl, 1.7, 3, seed + 11)
        H = centre * (.0055 * gl + .0010 * g) + ringm * (.0040 * gl + .0009 * g) + rimm * (.0034 * (wr - .5) + .0007 * g) + footm * .003 * gl
        H += .0010 * bubbles(S, seed + 5, .019, .30, .0015, .0050) * top * (1 - rimm)
        rng = np.random.default_rng(seed); hb = np.zeros_like(X); hc = np.zeros_like(X); ctr = rng.uniform(-.5, .5, (2, 2)) * r0
        for k in range(190):                                       # dried herbs: tiny flakes, gathered in drifts
            p = rng.normal(0, .55, 2) * r0 if k % 3 else ctr[k % 2] + rng.normal(0, .16, 2) * r0; an = rng.uniform(0, math.pi); l = rng.uniform(.0010, .0030) + (.0035 if rng.random() < .15 else 0); w = rng.uniform(.0008, .0017)
            dx, dy = X - p[0], Y - p[1]; m = (np.abs(dx) < .007) & (np.abs(dy) < .007); u, v = dx[m] * math.cos(an) + dy[m] * math.sin(an), -dx[m] * math.sin(an) + dy[m] * math.cos(an)
            f = 1 - sstep(.7, 1.15, np.hypot(u / l, v / w)); hb[m] = np.maximum(hb[m], f); hc[m] = np.where(f > .3, rng.random(), hc[m])
        hb *= top; H += .0011 * hb; macro, det = split_height(H, 6)
        P, tri, nr = S.triangulate(92, .0165, ((.007, .9), (.016, .9), (.026, .9), (.036, .9), (.046, .9), (.055, .9), (.065, .85), (.078, .8)), seed)
        th = np.arctan2(P[:, 1], P[:, 0]); r = np.hypot(P[:, 0], P[:, 1]); qq = look(PR, th, r); z = look(PZ, th, r); mz = S.sample(macro, P)
        sd = S.sample(side, P); V = np.c_[(qq + mz * sd) * np.cos(th), (qq + mz * sd) * np.sin(th), z + mz * (1 - sd)]; V[:nr, 2] = -.005; meshes.append(M(V, tri, S.uv(P)[tri]))
        col = mix(rgb('#f8eac6'), rgb('#fdf6e4'), np.clip(.5 + .8 * fbm(X, Y, 5, 8, 3, seed + 15) + .3 * g, 0, 1)); col = mix(col, rgb('#f3dca4'), .7 * sstep(-.02, .4, gl) * centre)
        tn = fbm(np.cos(TH) * 1.1, np.sin(TH) * 1.1, seed, 1, 2, seed + 16); toast = ringm * np.clip(.68 + 1.4 * tn + .8 * gl + .35 * g, .12, 1.1)
        col = mix(col, rgb('#e9b653'), .9 * sstep(.05, .55, toast)); col = mix(col, rgb('#c98026'), .8 * sstep(.45, .95, toast)); col = mix(col, rgb('#8f4c17'), .75 * sstep(.85, 1.15, toast + .35 * g))
        rc = mix(rgb('#f7ebcf'), rgb('#e2c594'), np.clip(1.25 - 1.1 * wr + .4 * g, 0, 1)); rc = mix(rc, rgb('#c88c3e'), .65 * sstep(.0, .5, tn + .3 * gl) * (1 - side)); col = mix(col, rc, .95 * rimm)
        col = mix(col, rgb('#f6e0ae'), .92 * footm); col = mix(col, rgb('#efc97c'), .85 * footm * sstep(.0055, .0005, zz))
        herb = mix(rgb('#2d2a12'), rgb('#6a6a2c'), hc); col = mix(col, herb, .92 * hb)
        C.append(np.clip(col, 0, 1)); N.append(normal_from_height(det, S.px)); R.append(np.clip(.26 * centre + .30 * ringm + .58 * rimm + .14 * footm + .30 * hb + .06 * g + .06, .14, .8))
    base, nrm, ro = grid4(C), grid4(N), grid4(R)
    L = bake_light(meshes, 1024, (.88, .74, .45), sss=.025, radius=(1, .78, .45), ground=(.72, .5, .2))
    finish('goat_cheese', meshes, dict(base=srgb(lin(base) * np.clip(L * 1.08, .68, 1.04)), normal=nrm, rough=ro), specular=.5)

# ================================================================== tuna
def tuna():
    """Flaked cooked tuna: torn, flat, fibrous flakes of very different sizes matted together, crumbs around."""
    # half extents, seed, flakes, crumbs, cell (px x, px y, px size)
    specs = [(.135, .105, 241, 150, 46, (0, 0, 512)), (.118, .112, 251, 135, 40, (512, 0, 512)), (.145, .082, 257, 140, 50, (0, 512, 512)), (.080, .064, 263, 62, 26, (512, 512, 256)), (.064, .052, 269, 44, 24, (768, 512, 256))]
    A = dict(c=np.zeros((1024, 1024, 3)), n=np.zeros((1024, 1024, 3)) + [0, 0, 1.], r=np.full((1024, 1024), .4)); meshes = []
    for ex, ey, seed, nf, ncr, (cx, cy, px) in specs:
        rng = np.random.default_rng(seed); size = 2.62 * max(ex, ey); t = (np.arange(px) + .5) / px * size - size / 2; X, Y = np.meshgrid(t, t); q = size / px
        H = np.zeros((px, px)); COL = np.zeros((px, px, 3)); g = fbm(X, Y, 3, 100, 3, seed + 1); wob = fbm(X, Y, seed, 20, 3, seed); lobe = polar_noise(seed, .55, 1.3, 3)
        flakes = []
        for k in range(nf):                                          # sizes follow a power law: a few big flakes, many small ones
            hl = .0085 + .040 * rng.random() ** 3.2 * min(1, ex / .11); a = rng.uniform(0, TAU); rr = math.sqrt(rng.random()) * (1 + lobe(np.array([a]))[0]) * .86
            flakes.append((np.array([math.cos(a) * ex, math.sin(a) * ey]) * rr, rng.uniform(0, TAU), hl, hl * rng.uniform(.32, .85), rng.random(), rng.uniform(.0035, .0100) * (.6 + hl / .035), min(rr, 1.)))
        flakes.sort(key=lambda f: -f[2] * rng.uniform(.35, 1.0))
        for k in range(ncr):
            a = rng.uniform(0, TAU); rr = rng.uniform(.85, 1.18) * (1 + .6 * lobe(np.array([a]))[0]); hl = rng.uniform(.0035, .0095); flakes.insert(rng.integers(0, 12), (np.array([math.cos(a) * ex, math.sin(a) * ey]) * rr, rng.uniform(0, TAU), hl, hl * rng.uniform(.5, .95), rng.random(), rng.uniform(.0030, .0060), 1.2))
        for k, (p, o, hl, w, tone, th, rr) in enumerate(flakes):
            R_ = hl * 1.5 + .006; m = (np.abs(X - p[0]) < R_) & (np.abs(Y - p[1]) < R_)
            if not m.any(): continue
            dx, dy = X[m] - p[0], Y[m] - p[1]; u = dx * math.cos(o) + dy * math.sin(o); v = -dx * math.sin(o) + dy * math.cos(o); v = v + rng.normal(0, 4) * u * u
            wx, wy = perlin(dx / w * 1.3, dy / w * 1.3, k * 1.31, seed + 3), perlin(dx / w * 3.1, dy / w * 3.1, k * 1.7, seed + 4)
            fray = .34 * perlin(v * 380, k * 2.3, 0, seed + 7) + .16 * perlin(v * 900, k * 1.9, 0, seed + 8)                # fibres pulled out at the ends
            rho = (np.abs(u / (hl * (1 + fray))) ** 2.6 + np.abs(v / w) ** 2.2) ** (1 / 2.4) + .34 * wx + .16 * wy; ins = rho < 1
            if ins.sum() < 6: continue
            fib = fbm(u * 26, v * 330, k * .77, 1, 3, seed + 5); lam = perlin(u * 14, v * 120, k * .37, seed + 9)          # fine fibres, a few split lamellae
            under = np.quantile(H[m][ins], .5); lift = min(under * .92, .036) + .0004; tilt = rng.normal(0, .13, 2); body = np.clip((1 - rho) / .30, 0, 1) ** .55
            top = lift * np.clip((1 - rho) / .12, 0, 1) + (th * (1 + .30 * lam) + tilt[0] * u + tilt[1] * v) * body + .0011 * fib * body
            hit = ins & (top > H[m]); c = mix(rgb('#ab7d58'), rgb('#dcb78e'), np.clip(.15 + .75 * tone + .28 * fib + .30 * lam, 0, 1)); c = mix(c, rgb('#c9977a'), .30 * sstep(.1, .5, wob[m]))
            c = mix(c, rgb('#8a5e40'), .42 * sstep(.05, .55, -lam - .3 * fib)); c = mix(c, rgb('#efd3b0'), .45 * sstep(.75, .97, rho) * sstep(-.1, .4, fib)); c = mix(c, rgb('#9a6a48'), (.30 if tone < .22 else 0))
            hh, cc = H[m], COL[m]; hh[hit] = top[hit]; cc[hit] = c[hit]; H[m] = hh; COL[m] = cc
        cover = H > .0006; COL = fill_empty(COL, ~cover)
        S = Patch(lambda x, y: np.where(H > .0006, -1., 1.), size, px, (cx / 1024, cy / 1024, px / 1024))
        H = .046 * np.tanh(H / .046); me, det = melt_mesh(S, ndi.gaussian_filter(H, .7), .0082 if px == 512 else .0066, seed, -.006); meshes.append(me)
        occ = np.clip((ndi.gaussian_filter(H, .0050 / q) - H) / .0075, 0, 1); COL = mix(COL, rgb('#8c6040'), .62 * occ); hi = sstep(.45, 1.0, H / max(np.quantile(H[cover], .97), 1e-3) + .6 * wob)
        COL = mix(COL, rgb('#a9713f'), .45 * hi * sstep(-.05, .35, wob + .6 * g)); oil = sstep(-.1, .35, fbm(X, Y, 5, 14, 2, seed + 9))
        sl = (slice(cy, cy + px), slice(cx, cx + px)); A['c'][sl] = np.clip(COL, 0, 1); A['n'][sl] = normal_from_height(det, q, .75); A['r'][sl] = np.clip(.50 - .15 * oil + .08 * g, .28, .7)
    A['c'][768:, 512:] = rgb('#be9169')
    L = bake_light(meshes, 1024, (.55, .33, .18), sss=.010, radius=(1, .6, .4), ground=(.62, .34, .14))
    finish('tuna', meshes, dict(base=srgb(lin(A['c']) * np.clip(L * 1.15, .55, 1.08)), normal=A['n'], rough=A['r']), specular=.5)

ALL = dict(mozzarella=mozzarella, salami=salami, ham=ham, prosciutto=prosciutto, tuna=tuna, gorgonzola=gorgonzola, goat_cheese=goat_cheese, parmesan=parmesan)
if __name__ == '__main__':
    for n in (sys.argv[1:] or list(ALL)):
        t = time.time(); print('==', n); ALL[n](); print(f'== {n} done in {time.time() - t:.0f}s')
