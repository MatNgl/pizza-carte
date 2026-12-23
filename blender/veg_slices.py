from veg_core import *

def wavy(seed, amp, f, bow=0., bowx=0., bowy=0., dirn=0.):
    """gently warped sheet: overall bow + low frequency ripples"""
    ca, sa = math.cos(dirn), math.sin(dirn)
    def mid(x, y):
        u, v = x * ca + y * sa, -x * sa + y * ca
        return np.stack([x, y, amp * fbm(x, y, f, seed, 2) + bow * (x * x + y * y) + bowx * u * u + bowy * v * v], -1)
    return mid

# ================================================================= mushroom
def crimp(seed, w, amp, f, edge, fe, bowx=0., bowy=0., dirn=0., fold=0.):
    """shrivelled slice: overall bow, soft ripples, tight crimps growing towards the rim"""
    ca, sa = math.cos(dirn), math.sin(dirn)
    def mid(x, y):
        u, v = x * ca + y * sa, -x * sa + y * ca; e = np.minimum((x * x + y * y) / (w * w), 1.4)
        xx, zz = arc(u, bowx * 2 * np.ones_like(u)); z = zz + bowy * v * v + amp * fbm(x, y, f, seed, 2) + edge * e * fbm(x, y, fe, seed + 3, 2)
        z = z + fold * np.maximum(u - .25 * w, 0) ** 2
        return np.stack([xx * ca - v * sa, xx * sa + v * ca, z], -1)
    return mid

def roasted(X, Y, D, seed, cook, edge=.022):
    """oven-roasted mushroom flesh: caramel, darker translucent patches, thin near-black crisp rim"""
    n = fbm(X, Y, 13, seed, 4); n1 = fbm(X, Y, 46, seed + 5, 4); fine = fbm(X, Y, 170, seed + 6, 3); big = fbm(X, Y, 8, seed + 8, 3)
    c = mix(rgb('d6b782'), rgb('efdab0'), np.clip(.5 + .8 * n + .2 * n1, 0, 1))
    wet = np.clip(sstep(-.25, .7, big) * (.45 + .75 * cook), 0, 1); c = mix(c, rgb('a67a46'), .60 * wet)                           # soaked, translucent
    c = mix(c, rgb('744b27'), .50 * cook * sstep(-.35, .75, fbm(X, Y, 15, seed + 11, 5, .6)))
    tr = sstep(edge * (.75 + .5 * cook), 0, D + .008 * n + .004 * n1); c = mix(c, rgb('7d5026'), .72 * tr)
    cr = sstep(.0055, .0010, D + .0035 * n1 + .003 * n); c = mix(c, rgb('40250f'), (.62 + .28 * cook) * cr)
    ch = cr * sstep(.0, .5, fbm(X, Y, 18, seed + 14, 3) + .3 * cook); c = mix(c, rgb('26160c'), .5 * ch * cook)
    c = c * (1 + .07 * fine + .05 * n1)[..., None]
    h = .0026 * n + .0017 * n1 + .0006 * fine - .0014 * ridge(fbm(X, Y, 20, seed + 17, 2)) ** 3 * (.4 + cook)
    return c, h, np.clip(.50 - .24 * wet + .10 * n1 + .10 * ch, .16, 1), n, n1, fine, wet

def mush_cap(w, h, sw, sl, seed, half=0, curl=1., lop=0., kidney=0, nicks=2, warp=.012):
    """longitudinal section; the margin curls back in towards the stem. half=1: only the right side + part of the stem"""
    r = [(.0, h), (.38 * w, .97 * h), (.70 * w, .80 * h), (.93 * w, .46 * h), (w, .10 * h), (.95 * w, -.12 * h * curl), (.82 * w, -.20 * h * curl), (.70 * w, -.10 * h * curl), (.62 * w, .07 * h), (max(.50 * w, sw * 1.55), .17 * h),
         (sw * 1.22, .15 * h), (sw * .98, -.10 * sl), (sw * .90, -.5 * sl), (sw * 1.02, -.85 * sl), (sw * .70, -1.0 * sl)]
    r = np.array(r); bot = (0, -1.03 * sl)
    if kidney: r = np.array([(.0, h), (.40 * w, .95 * h), (.74 * w, .74 * h), (.95 * w, .36 * h), (w, .02 * h), (.90 * w, -.20 * h * curl), (.70 * w, -.15 * h * curl), (.45 * w, .02 * h), (.20 * w, .10 * h)]); bot = (0, .11 * h)
    l = r[1:][::-1] * [-1, 1]
    if half: l = np.array([(-sw * .5, -.98 * sl), (-sw * .62, -.5 * sl), (-sw * .45, .05 * h), (-sw * .8, .5 * h), (-sw * .55, .92 * h)])
    l = l * [1, 1 - lop * .5]; l[:, 0] *= 1 + lop
    p = spline(np.vstack([r, [bot], l]), 420, closed=True)
    p = p + warp * np.stack([fbm(p[:, 0], p[:, 1], 7, seed + 41, 2), fbm(p[:, 0], p[:, 1], 7, seed + 47, 2)], 1)
    q = .008 * fbm(p[:, 0], p[:, 1], 10, seed, 2) + .0030 * fbm(p[:, 0], p[:, 1], 42, seed + 3, 2); nn = np.roll(p, -1, 0) - np.roll(p, 1, 0); nn = np.stack([nn[:, 1], -nn[:, 0]], 1); nn /= np.linalg.norm(nn, axis=1, keepdims=True)
    rng = np.random.default_rng(seed + 90)
    for _ in range(nicks):       # tears and nicks of the knife
        d = np.linalg.norm(p - p[rng.integers(0, len(p))], axis=1); q = q - rng.uniform(.004, .010) * np.exp(-(d / rng.uniform(.004, .008)) ** 2)
    return p + nn * q[:, None]

def mushroom_slice(w, h, sw, sl, seed, mid, cook=.5, th=.017, half=0, curl=1., lop=0., xf=None, kidney=0, nicks=2, gd=1., warp=.012, puff=.008):
    cont = mush_cap(w, h, sw, sl, seed, half, curl, lop, kidney, nicks, warp)
    def paint(c):
        X, Y, D = c.X, c.Y, c.D; col, H, rough, n, n1, fine, wet = roasted(X, Y, D, seed, cook)
        xx = np.where(X < 0, X / (1 + lop), X); ax = np.abs(xx) + .007 * n + .003 * n1; yy = Y + .008 * n + .003 * n1
        # gills: a soft dark hollow tucked between the curled margin and the stem
        cx, cy = .64 * w, .10 * h; e = np.hypot((ax - cx) / (.34 * w), (yy - cy - .06 * h) / (.28 * h)); g = sstep(1.12, .66, e) * sstep(sw * .95, sw * 1.9, ax)
        if kidney: e = np.maximum((yy + .34 * h * (ax / w) ** 2 + .12 * h) / (.52 * h), 0) + sstep(.60 * w, .95 * w, ax); g = sstep(1.12, .68, e)
        if half: g = g * sstep(-.2 * sw, sw, X)
        ang = np.arctan2(xx, Y + 1.0 * h); lam = .5 + .5 * np.sin(ang * 110 + 7 * n1 + 4 * n)
        gc = mix(rgb('241509'), rgb('74502f'), np.clip(lam * .80 + .30 * n1 + .15 * (e > .8), 0, 1)); col = mix(col, rgb('6b4626'), .55 * sstep(1.5, .8, e) * (1 if kidney else sstep(sw * .7, sw * 1.6, ax)) * (X > -.2 * sw if half else 1)); g = g * np.clip(gd * (.80 + .7 * fbm(X, Y, 16, seed + 51, 3)), 0, 1); col = mix(col, gc, .95 * g)
        fib = .5 + .5 * n2(X * 230 + 5 * n, Y * 22, 1, seed + 1); st = (0 if kidney else 1) * sstep(.10 * h, -.10 * h, Y) * sstep(sw * 1.3, sw * .8, ax); col = mix(col, rgb('6e4a28'), .40 * st * fib)
        H = H - g * (.0026 + .0013 * (1 - lam)) + .0007 * st * fib - .0022 * sstep(.008, 0, D)
        return dict(col=col, rough=np.clip(rough + .12 * g, 0, 1), h=H)
    ths = lambda x, y: th * (1 + .25 * fbm(x, y, 9, seed + 2, 2)) * (1 - .45 * sstep(.45 * w, w, np.hypot(x, y - .2 * h)))
    return Slab(cont, paint, th=ths, mid=mid, ds=.0088, rim=.4, rows=2, kbot=.42, xf=xf, margin=.022, drape=(.034, .003, puff))

def mushroom_round(r, seed, mid, cook=.4, th=.013, ring=0., sx=1.):
    """slice taken across the cap: plain flesh disc with split rim, or (ring) section through the gills around the stem"""
    rng = np.random.default_rng(seed); a = np.linspace(0, 2 * np.pi, 420, endpoint=False)
    rr = r * (1 + .10 * fbm(np.cos(a) + 5, np.sin(a) + 5, 1.1, seed, 2) + .035 * fbm(np.cos(a) * 3, np.sin(a) * 3, 2, seed + 4, 2))
    for k in range(2): s = rng.uniform(0, 6.28); d = np.abs((a - s + np.pi) % (2 * np.pi) - np.pi); rr = rr * (1 - rng.uniform(.10, .20) * np.exp(-(d / rng.uniform(.10, .16)) ** 2))
    cont = np.stack([rr * np.cos(a) * sx, rr * np.sin(a)], 1)
    ox, oy = rng.uniform(-.1, .1, 2) * r
    def paint(c):
        X, Y, D = c.X, c.Y, c.D; col, H, rough, n, n1, fine, wet = roasted(X, Y, D, seed, cook, .018)
        x, y = X / sx - ox, Y - oy; R = np.hypot(x, y) / r + .05 * n + .02 * n1; A = np.arctan2(y, x)
        if ring:
            lam = .5 + .5 * np.sin(A * 62 + 6 * n1 + 3 * n); g = sstep(.26, .40, R) * sstep(ring, ring - .20, R); gc = mix(rgb('1f130c'), rgb('66442a'), np.clip(.55 * lam + .4 * n1 + .1, 0, 1))
            col = mix(col, rgb('6b4626'), .5 * sstep(ring + .12, ring - .05, R)); col = mix(col, gc, .92 * g); col = mix(col, rgb('b58f5c'), .5 * sstep(.28, .18, R)); H = H - g * (.0024 + .0012 * (1 - lam)) + .0022 * sstep(.30, .16, R)
        else:
            col = mix(col, rgb('8d6638'), .45 * sstep(.45, .0, R)); fib = .5 + .5 * n2(np.cos(A) * 6 + 9, np.sin(A) * 6 + R, 1.6, seed + 9); H = H + .0004 * fib
        return dict(col=col, rough=rough, h=H - .0018 * sstep(.007, 0, D))
    ths = lambda x, y: th * (1 + .25 * fbm(x, y, 9, seed + 2, 2)) * (1 - .5 * sstep(.6 * r, r, np.hypot(x / sx, y)))
    return Slab(cont, paint, th=ths, mid=mid, ds=.0088, rim=.4, rows=1, kbot=.42, margin=.018, drape=(.022, .003, .007))

def mushroom():
    """one mushroom sliced from edge to centre: every variant is a different cut, size, thickness and degree of roasting"""
    a = mushroom_slice(.146, .122, .034, .108, 3, crimp(2, .14, .010, 8, .013, 16, 1.0, .7, .3), cook=.22, lop=-.10, th=.018)                      # central, wide cap
    b = mushroom_slice(.106, .118, .043, .122, 8, crimp(5, .13, .010, 8, .015, 18, -1.5, .9, .5), cook=.75, lop=.08, th=.022, curl=.75, nicks=3)   # central, tall, thick stem
    c = mushroom_slice(.122, .092, .024, .040, 31, crimp(14, .12, .011, 8, .016, 17, 1.4, -1.2, 1.1), cook=.55, th=.013, curl=1.1, lop=.18, gd=.8, puff=.014)  # off-centre, stub of stem
    d = mushroom_slice(.108, .078, .024, .0, 37, crimp(17, .11, .010, 9, .016, 18, -2.0, 1.0, .2), cook=.95, th=.012, kidney=1, lop=-.12, gd=.9, puff=.015)   # off-centre, no stem
    e = mushroom_round(.070, 15, crimp(9, .07, .007, 9, .012, 22, 2.0, 2.2, -.5), cook=.25, sx=1.28, th=.011)                                       # end cap
    f = mushroom_slice(.124, .108, .038, .070, 21, crimp(12, .12, .010, 8, .016, 18, 1.6, -.9, .7), cook=.65, half=1, th=.020, nicks=4, warp=.018)  # broken half
    g = mushroom_slice(.066, .050, .017, .0, 24, crimp(4, .07, .006, 10, .012, 24, 3.0, 1.5, .25, 0.), cook=1., th=.012, kidney=1, curl=.6, lop=.12, puff=.022, warp=.004, nicks=1) # small curled bit
    bake('mushroom', {'a': [a], 'b': [b], 'c': [c], 'd': [d], 'e': [e], 'f': [f], 'g': [g]}, ao_dist=.06, ao_mul=.45)

# ================================================================= zucchini / eggplant
def grill(X, Y, ang, pitch, off, wid, seed):
    v = -X * math.sin(ang) + Y * math.cos(ang) + .004 * fbm(X, Y, 10, seed, 2); u = X * math.cos(ang) + Y * math.sin(ang)
    k = np.round((v - off) / pitch); d = np.abs(v - off - k * pitch)
    pres = .62 + .7 * fbm(u + k * 3.1, v, 8, seed + 1, 3)                    # pressure on the grid varies
    return np.clip(sstep(wid * 1.25, wid * .35, d + .0022 * fbm(X, Y, 70, seed + 2, 3)) * pres, 0, 1), sstep(wid * 3.2, wid * .8, d) * np.clip(pres, 0, 1)

def seeds_field(X, Y, S):
    """S: list of (x,y,ang,len,wid) -> mask-like profile 1 in the centre, 0 at the border, negative outside; local coords"""
    best = np.full(X.shape, -9.); U = np.zeros(X.shape); 
    for x, y, a, l, w in S:
        dx, dy = X - x, Y - y; m = (np.abs(dx) < l * 1.4) & (np.abs(dy) < l * 1.4)
        if not m.any(): continue
        u = (dx[m] * math.cos(a) + dy[m] * math.sin(a)) / (l / 2); v = (-dx[m] * math.sin(a) + dy[m] * math.cos(a)) / (w / 2)
        v = v * (1 + .38 * u)                                                # teardrop
        q = 1 - np.sqrt(u * u + v * v); b = best[m]; k = q > b; b[k] = q[k]; best[m] = b; z = U[m]; z[k] = u[k]; U[m] = z
    return best, U

def zucchini_slice(r, seed, mid, ang, th=.027, sx=1., sy=1., xf=None):
    rng = np.random.default_rng(seed); cont = blob(r, 170, .036, seed, sx, sy, 1.1); S = []
    ns = 15; tri = rng.uniform(0, 6.28)
    for k in range(ns):
        a = 6.283 * k / ns + rng.uniform(-.12, .12); q = r * (.47 + .07 * math.cos(3 * (a - tri)) + rng.uniform(-.05, .05))
        S.append((q * math.cos(a) * sx, q * math.sin(a) * sy, a + rng.uniform(-.25, .25), r * rng.uniform(.17, .24), r * rng.uniform(.075, .10)))
    def paint(c):
        X, Y, D = c.X, c.Y, c.D; R = np.hypot(X / sx, Y / sy) / r; A = np.arctan2(Y, X)
        n = fbm(X, Y, 12, seed, 4); n1 = fbm(X, Y, 48, seed + 4, 4); fine = fbm(X, Y, 180, seed + 5, 3)
        sd, su = seeds_field(X, Y, S); s1 = sstep(-.02, .22, sd); halo = sstep(-.7, 0, sd)
        core = sstep(.72, .55, R + .05 * n + .035 * np.cos(3 * (A - tri)))
        flesh = mix(rgb('d6cd82'), rgb('e6dfa6'), np.clip(.5 + .7 * n, 0, 1)); flesh = mix(flesh, rgb('b5b35a'), .55 * sstep(.05, .5, fbm(X, Y, 9, seed + 9, 3)))
        rad = .5 + .5 * n2(A * 9 + n, R * 3, 1.3, seed + 7); flesh = mix(flesh, rgb('cfc47a'), .4 * rad * (1 - core))
        flesh = mix(flesh, rgb('bcae58'), .55 * core); flesh = mix(flesh, rgb('9e8f3c'), .55 * halo * core)
        flesh = mix(flesh, mix(rgb('e2d69a'), rgb('cdb56c'), np.clip(.5 + su * .5, 0, 1)), .8 * s1)
        green = sstep(.017, .002, D + .003 * n1); flesh = mix(flesh, rgb('93a53e'), .7 * green)
        g, gh = grill(X, Y, ang if c.side == 'top' else ang + 1.4, r * .62, r * .12, r * .095, seed + 30)
        toast = np.clip(.42 * sstep(.0, .7, fbm(X, Y, 10, seed + 12, 4)) + .55 * gh + .35 * sstep(.02, .0, D + .006 * n), 0, 1)
        col = mix(flesh, rgb('b57c2c'), .72 * toast); col = mix(col, rgb('6b3812'), .85 * sstep(.15, .7, g)); col = mix(col, rgb('24130a'), .8 * sstep(.6, 1.0, g + .18 * n1))
        skin = sstep(.0012, -.0022, D + .0008 * n1)
        stripe = np.clip(.5 + .7 * n2(A * 4.2, 0 * A, 1, seed + 14) + .3 * n1, 0, 1)
        sk = mix(rgb('1f3711'), rgb('4c6a22'), stripe); sk = mix(sk, rgb('2a1c0c'), .7 * sstep(.2, .7, fbm(X, Y, 14, seed + 16, 3)))
        col = mix(col, sk, skin); col = col * (1 + .05 * fine[..., None])
        h = .0028 * n + .0010 * n1 + .00025 * fine - .0022 * core - .0010 * halo * core + .0030 * s1 - .0030 * g - .0006 * rad * (1 - core) + .0016 * np.exp(-((D - .002) / .003) ** 2)
        rough = .40 + .12 * n1 + .25 * sstep(.4, .9, g) - .08 * core - .06 * s1 - .05 * skin
        return dict(col=col, rough=rough, h=h)
    return Slab(cont, paint, th=lambda x, y: th * (1 + .15 * fbm(x, y, 6, seed + 1, 2)), mid=mid, ds=.0112, rim=.4, rows=3, kbot=.5, xf=xf, margin=.03, drape=(.026, .002))

def zucchini():
    a = zucchini_slice(.130, 4, wavy(3, .012, 6, bowx=.9, bowy=-.5), .5, sx=1.05)
    b = zucchini_slice(.122, 9, wavy(6, .013, 6, bow=.9, bowx=.8, dirn=1.0), 1.1, th=.024, sy=.96)
    c = zucchini_slice(.136, 14, wavy(8, .015, 5.5, bowx=-1.0, bowy=.7, dirn=.6), -.4, th=.029)
    bake('zucchini', {'a': [a], 'b': [b], 'c': [c]}, ao_dist=.07)

def eggplant_slice(r, seed, mid, ang, th=.026, sx=1., sy=1.):
    rng = np.random.default_rng(seed); cont = blob(r, 190, .065, seed, sx, sy, 1.2); S = []
    # seeds sit on curved arcs around 4-5 lobes
    nl = 5; a0 = rng.uniform(0, 6)
    for l in range(nl):
        ca = a0 + 6.283 * l / nl; cx, cy = r * .43 * math.cos(ca) * sx, r * .43 * math.sin(ca) * sy
        for k in range(15):
            t = ca + (k - 7) / 7 * 2.2 + rng.uniform(-.1, .1); q = r * rng.uniform(.17, .27)
            S.append((cx + q * math.cos(t), cy + q * math.sin(t), t + rng.uniform(-.4, .4), r * rng.uniform(.055, .078), r * rng.uniform(.036, .046)))
    def paint(c):
        X, Y, D = c.X, c.Y, c.D; A = np.arctan2(Y, X); R = np.hypot(X / sx, Y / sy) / r
        n = fbm(X, Y, 11, seed, 4); n1 = fbm(X, Y, 42, seed + 4, 4); fine = fbm(X, Y, 170, seed + 5, 3)
        d, _, _ = worley(X + .002 * n1, Y, 1 / .0062 ** 2, seed + 3); pore = 1 - sstep(.0, .0028, d[..., 1] - d[..., 0])
        sd, su = seeds_field(X, Y, S); s1 = sstep(-.02, .25, sd); halo = sstep(-1.1, 0, sd)
        flesh = mix(rgb('c9a468'), rgb('ead3a0'), np.clip(.5 + .8 * n, 0, 1)); wet = sstep(.0, .5, fbm(X, Y, 8, seed + 9, 3)); flesh = mix(flesh, rgb('a07238'), .50 * wet)
        flesh = mix(flesh, rgb('7d5326'), .42 * halo); flesh = mix(flesh, rgb('5b3412'), .75 * s1); flesh = mix(flesh, rgb('9b7340'), .25 * pore)
        g, gh = grill(X, Y, ang if c.side == 'top' else ang + 1.4, r * .54, r * .08, r * .078, seed + 30)
        toast = np.clip(.55 * sstep(-.1, .7, fbm(X, Y, 9, seed + 12, 4)) + .5 * gh + .5 * sstep(.03, .0, D + .008 * n), 0, 1)
        col = mix(flesh, rgb('94591f'), .56 * toast); col = mix(col, rgb('4a230c'), .85 * sstep(.15, .7, g)); col = mix(col, rgb('1a0d08'), .82 * sstep(.55, 1, g + .2 * n1))
        skin = sstep(.0022, -.0012, D + .0014 * n1); sk = mix(rgb('1d0c1c'), rgb('3f1a38'), np.clip(.35 + .8 * n1, 0, 1)); col = mix(col, rgb('6b3a34'), .55 * sstep(.007, .001, D + .002 * n1)); col = mix(col, sk, skin)
        col = col * (1 + .06 * fine[..., None])
        h = .0042 * n + .0014 * n1 + .0003 * fine - .0010 * pore - .0012 * halo + .0014 * s1 - .0034 * g + .0026 * np.exp(-((D - .002) / .004) ** 2)
        rough = .44 + .12 * n1 + .22 * sstep(.4, .9, g) - .14 * wet - .14 * skin
        return dict(col=col, rough=rough, h=h)
    return Slab(cont, paint, th=lambda x, y: th * (1 + .22 * fbm(x, y, 6, seed + 1, 2)), mid=mid, ds=.0128, rim=.4, rows=3, kbot=.5, margin=.03, drape=(.030, .002))

def eggplant():
    a = eggplant_slice(.150, 5, wavy(13, .018, 5, bowx=.8, bowy=-.4), .9, sx=1.06, sy=.95)
    b = eggplant_slice(.138, 11, wavy(16, .020, 5, bow=.8, bowx=.7, dirn=.8), .2, th=.023, sx=.95)
    c = eggplant_slice(.158, 19, wavy(18, .021, 4.6, bowx=-1.1, bowy=.8, dirn=.3), -.5, th=.027, sy=.93)
    bake('eggplant', {'a': [a], 'b': [b], 'c': [c]}, ao_dist=.08)

# ================================================================= truffle
def truffle_shaving(r, seed, mid, sx=1., sy=1., th=.0050):
    cont = blob(r, 260, .075, seed, sx, sy, 1.5); q = fbm(cont[:, 0], cont[:, 1], 55, seed + 1, 3) * .0050; cont = cont * (1 + (q / r)[:, None])
    def paint(c):
        X, Y, D = c.X, c.Y, c.D
        wx = X + .020 * fbm(X, Y, 11, seed + 2, 3); wy = Y + .020 * fbm(X, Y, 11, seed + 7, 3)
        n = fbm(X, Y, 14, seed, 4); n1 = fbm(X, Y, 60, seed + 4, 4); fine = fbm(X, Y, 220, seed + 5, 3)
        a = np.abs(fbm(wx, wy, 30, seed + 10, 3)); b = np.abs(fbm(wx + .3, wy, 58, seed + 13, 3)); wid = .068 * (1 + .9 * n)
        v1 = sstep(wid * 1.6, wid * .25, a); v2 = .70 * sstep(.085, .015, b) * sstep(.60, -.10, n2(X, Y, 14, seed + 3)); v = np.maximum(v1, v2)
        fade = sstep(.004, .016, D + .004 * n1); v = v * (.35 + .65 * fade)
        flesh = mix(rgb('38261b'), rgb('6a4b36'), np.clip(.5 + .6 * n + .35 * n1, 0, 1)); sp = sstep(.35, .7, fbm(X, Y, 120, seed + 21, 2)); flesh = mix(flesh, rgb('5d4433'), .45 * sp)
        col = mix(flesh, rgb('8d7257'), .6 * sstep(.0, .6, v)); col = mix(col, rgb('d9c6a6'), .85 * sstep(.45, 1, v + .15 * n1))
        rind = sstep(.0055, .001, D + .0025 * n1); col = mix(col, mix(rgb('0e0a08'), rgb('251a13'), np.clip(.5 + n1, 0, 1)), rind * .95); col = col * (1 + .10 * fine[..., None])
        h = .0004 * n1 + .00022 * fine + .0004 * v + rind * (.0012 * n1 + .0008 * fbm(X, Y, 110, seed + 8, 3))
        return dict(col=col, rough=.62 + .1 * n1 - .08 * v + .18 * rind, h=h)
    return Slab(cont, paint, th=th, mid=mid, ds=.0085, rim=.4, rows=1, follow=True, kbot=.62, margin=.012, drape=(.026, .006, .012))

def truffle():
    a = truffle_shaving(.096, 3, wavy(21, .014, 8, bowx=1.5, bowy=-.6, dirn=.3), sx=1.10, sy=.93)
    b = truffle_shaving(.084, 7, wavy(17, .012, 9, bowx=2.0, bowy=.4, dirn=1.2), sx=.95, sy=1.08)
    c = truffle_shaving(.104, 12, wavy(11, .014, 8, bowx=-1.2, bowy=1.6, dirn=.8), sx=1.04, sy=.88)
    d = truffle_shaving(.072, 18, wavy(19, .011, 10, bowx=2.5, bowy=.5, dirn=-.4), sx=1.12, sy=.92)
    e = truffle_shaving(.089, 26, wavy(14, .013, 9, bowx=1.0, bowy=1.8, dirn=.1), sx=1.22, sy=.80)
    bake('truffle', {'a': [a], 'b': [b], 'c': [c], 'd': [d], 'e': [e]}, ao_dist=.05, ior_level=.4)

BUILD = {'mushroom': mushroom, 'zucchini': zucchini, 'eggplant': eggplant, 'truffle': truffle}
