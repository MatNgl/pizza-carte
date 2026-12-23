from veg_core import *

def wavy(seed, amp, f, bow=0., bowx=0., bowy=0., dirn=0.):
    """gently warped sheet: overall bow + low frequency ripples"""
    ca, sa = math.cos(dirn), math.sin(dirn)
    def mid(x, y):
        u, v = x * ca + y * sa, -x * sa + y * ca
        return np.stack([x, y, amp * fbm(x, y, f, seed, 2) + bow * (x * x + y * y) + bowx * u * u + bowy * v * v], -1)
    return mid

# ================================================================= mushroom
def mush_outline(w, h, sw, sl, seed, stem=True, lop=0.):
    r = [(0, h), (.42 * w, .955 * h), (.76 * w, .74 * h), (.96 * w, .38 * h), (w, .10 * h), (.93 * w, -.06 * h), (.80 * w, -.05 * h), (.66 * w, .10 * h), (.48 * w, .19 * h)]
    if stem: r += [(sw * 1.12, .12 * h), (sw * .92, -.25 * sl), (sw * .98, -.62 * sl), (sw * 1.02, -.88 * sl), (sw * .62, -1.0 * sl)]
    else: r += [(.25 * w, .17 * h)]
    r = np.array(r); l = r[1:][::-1] * [-1, 1]; l[:, 1] += lop * h * np.abs(l[:, 0]) / w * .5
    base = [(0, -1.03 * sl)] if stem else [(0, .15 * h)]
    p = np.vstack([r, base, l]); p = spline(p, 260, closed=True)
    n = .010 * fbm(p[:, 0], p[:, 1], 11, seed, 3)
    return p * (1 + n[:, None] * 6) + np.stack([n, np.roll(n, 9)], 1) * .5

def mushroom_slice(w, h, sw, sl, seed, mid, stem=True, th=.024, brown=.5, lop=0., xf=None):
    cont = mush_outline(w, h, sw, sl, seed, stem, lop)
    x = np.linspace(.0 if not stem else sw * 1.05, w * .86, 40)
    gy = lambda q: h * (.40 * np.sqrt(np.clip(1 - (np.abs(q) / (w * 1.02)) ** 2.4, 0, 1)) + .06)      # upper limit of the gills
    def paint(c):
        X, Y, D = c.X, c.Y, c.D; ax = np.abs(X)
        n = fbm(X, Y, 14, seed, 4); n1 = fbm(X, Y, 45, seed + 5, 4); fine = fbm(X, Y, 170, seed + 6, 3)
        tap = sstep(sw * .95, sw * 2.3, ax) if stem else 1.
        top = gy(X + .006 * n) * (.45 + .55 * tap) * (.55 + .45 * sstep(w * .92, w * .6, ax)) + .005 * n1 + .004 * n
        inner = sstep(sw * .95, sw * 1.45, ax + .006 * n1) if stem else np.ones_like(X)
        g = inner * sstep(.0, .004, top - Y) * sstep(-.14 * h, .0, Y) * sstep(w * .97, w * .80, ax + .005 * n1)
        # lamellae fan out from the cap centre
        ang = np.arctan2(X, Y + .9 * h); lam = .5 + .5 * np.sin(ang * 150 + 5 * n1 + 2 * n)
        fib = .5 + .5 * n2(X * 260 + 4 * n, Y * 26, 1, seed + 1)               # stem fibres
        stemm = sstep(.0, -.02, Y - .1 * h) * (sstep(sw * 1.2, sw * .9, ax) if stem else 0)
        flesh = mix(rgb('d8bd90'), rgb('ecdcbc'), np.clip(.5 + .8 * n, 0, 1))
        wet = sstep(.05, .5, fbm(X, Y, 9, seed + 8, 3)); flesh = mix(flesh, rgb('b9925c'), .55 * wet)                  # oily translucent areas
        flesh = mix(flesh, rgb('c9a673'), .35 * stemm * fib)
        toast = np.clip(sstep(.026, .0, D + .009 * n + .004 * n1) * .75 + sstep(-.05, .95, fbm(X, Y, 11, seed + 11, 5, .6)) * brown, 0, 1) * (1 - .5 * g)
        flesh = mix(flesh, rgb('b0743a'), .72 * toast); flesh = mix(flesh, rgb('744119'), .62 * sstep(.45, 1.25, toast + .45 * n1 + .1 * fine))
        gill = mix(rgb('3a2214'), rgb('7a5130'), lam * (.55 + .4 * n1)); col = mix(flesh, gill, .93 * g)
        line = np.exp(-((top - Y) / .0022) ** 2) * inner * sstep(w * .95, w * .86, ax) * (Y > -.1 * h); col = mix(col, rgb('5b3a20'), .45 * line)
        skin = sstep(.0015, -.0025, D + .0012 * n1); capside = sstep(-.02 * h, .2 * h, Y)
        col = mix(col, mix(rgb('b48a58'), rgb('7b4a22'), np.clip(capside * .8 + .4 * n, 0, 1)), skin * (1 - .6 * g))
        col = col * (1 + .06 * fine[..., None])
        h_ = .0022 * n + .0011 * n1 + .00035 * fine - g * (.0035 + .0021 * (1 - lam)) - .0012 * line + .0005 * stemm * fib - .003 * sstep(.6, 1, toast) * .5 - .0016 * sstep(.006, 0, D)
        rough = .56 - .20 * wet + .14 * g + .08 * n1 - .06 * toast
        return dict(col=col, rough=rough, h=h_)
    ths = lambda x, y: th * (1 + .18 * fbm(x, y, 8, seed + 2, 2)) * (1 - .25 * sstep(.6 * w, w, np.abs(x)))
    return Slab(cont, paint, th=ths, mid=mid, ds=.0095, rim=.42, rows=3, kbot=.45, xf=xf, margin=.03)

def mushroom():
    a = mushroom_slice(.142, .150, .034, .100, 3, wavy(2, .009, 7, bowx=1.1, bowy=.5), brown=.45, lop=.15)
    b = mushroom_slice(.125, .118, .040, .082, 8, wavy(5, .010, 8, bowx=-1.3, bowy=.8, dirn=.4), brown=.75, th=.021, lop=-.2)
    c = mushroom_slice(.148, .128, .030, .118, 15, wavy(9, .012, 6, bowx=1.8, bowy=-1.0, dirn=-.5), brown=.35, th=.026)
    d = mushroom_slice(.118, .100, .03, .0, 21, wavy(4, .008, 8, bowx=1.6, bowy=.6, dirn=.2), stem=False, brown=.9, th=.019, lop=.2)
    bake('mushroom', {'a': [a], 'b': [b], 'c': [c], 'd': [d]}, ao_dist=.07)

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
    rng = np.random.default_rng(seed); cont = blob(r, 170, .055, seed, sx, sy, 1.1); S = []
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
    return Slab(cont, paint, th=lambda x, y: th * (1 + .15 * fbm(x, y, 6, seed + 1, 2)), mid=mid, ds=.0112, rim=.4, rows=3, kbot=.5, xf=xf, margin=.03)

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
        flesh = mix(rgb('b98f55'), rgb('dcc08a'), np.clip(.5 + .8 * n, 0, 1)); wet = sstep(.0, .5, fbm(X, Y, 8, seed + 9, 3)); flesh = mix(flesh, rgb('8c5f2c'), .62 * wet)
        flesh = mix(flesh, rgb('7d5326'), .42 * halo); flesh = mix(flesh, rgb('5b3412'), .75 * s1); flesh = mix(flesh, rgb('9b7340'), .25 * pore)
        g, gh = grill(X, Y, ang if c.side == 'top' else ang + 1.4, r * .54, r * .08, r * .078, seed + 30)
        toast = np.clip(.55 * sstep(-.1, .7, fbm(X, Y, 9, seed + 12, 4)) + .5 * gh + .5 * sstep(.03, .0, D + .008 * n), 0, 1)
        col = mix(flesh, rgb('8a4f1c'), .72 * toast); col = mix(col, rgb('4a230c'), .85 * sstep(.15, .7, g)); col = mix(col, rgb('1a0d08'), .82 * sstep(.55, 1, g + .2 * n1))
        skin = sstep(.0022, -.0012, D + .0014 * n1); sk = mix(rgb('1d0c1c'), rgb('3f1a38'), np.clip(.35 + .8 * n1, 0, 1)); col = mix(col, rgb('6b3a34'), .55 * sstep(.007, .001, D + .002 * n1)); col = mix(col, sk, skin)
        col = col * (1 + .06 * fine[..., None])
        h = .0042 * n + .0014 * n1 + .0003 * fine - .0010 * pore - .0012 * halo + .0014 * s1 - .0034 * g + .0026 * np.exp(-((D - .002) / .004) ** 2)
        rough = .44 + .12 * n1 + .22 * sstep(.4, .9, g) - .14 * wet - .14 * skin
        return dict(col=col, rough=rough, h=h)
    return Slab(cont, paint, th=lambda x, y: th * (1 + .22 * fbm(x, y, 6, seed + 1, 2)), mid=mid, ds=.0128, rim=.4, rows=3, kbot=.5, margin=.03)

def eggplant():
    a = eggplant_slice(.150, 5, wavy(13, .018, 5, bowx=.8, bowy=-.4), .9, sx=1.06, sy=.95)
    b = eggplant_slice(.138, 11, wavy(16, .020, 5, bow=.8, bowx=.7, dirn=.8), .2, th=.023, sx=.95)
    c = eggplant_slice(.158, 19, wavy(18, .021, 4.6, bowx=-1.1, bowy=.8, dirn=.3), -.5, th=.027, sy=.93)
    bake('eggplant', {'a': [a], 'b': [b], 'c': [c]}, ao_dist=.08)

# ================================================================= truffle
def truffle_shaving(r, seed, mid, sx=1., sy=1., th=.0062):
    cont = blob(r, 220, .13, seed, sx, sy, 1.5); q = fbm(cont[:, 0], cont[:, 1], 60, seed + 1, 3) * .0035; cont = cont * (1 + (q / r)[:, None])
    def paint(c):
        X, Y, D = c.X, c.Y, c.D
        wx = X + .020 * fbm(X, Y, 11, seed + 2, 3); wy = Y + .020 * fbm(X, Y, 11, seed + 7, 3)
        n = fbm(X, Y, 14, seed, 4); n1 = fbm(X, Y, 60, seed + 4, 4); fine = fbm(X, Y, 220, seed + 5, 3)
        a = np.abs(fbm(wx, wy, 13, seed + 10, 3)); b = np.abs(fbm(wx + .3, wy, 24, seed + 13, 3)); wid = .035 * (1 + .9 * n)
        v1 = sstep(wid * 1.6, wid * .25, a); v2 = .75 * sstep(.05, .008, b) * sstep(.25, -.2, n2(X, Y, 16, seed + 3)); v = np.maximum(v1, v2)
        fade = sstep(.004, .016, D + .004 * n1); v = v * (.35 + .65 * fade)
        flesh = mix(rgb('1f1510'), rgb('453023'), np.clip(.5 + .6 * n + .35 * n1, 0, 1)); sp = sstep(.35, .7, fbm(X, Y, 120, seed + 21, 2)); flesh = mix(flesh, rgb('5d4433'), .45 * sp)
        col = mix(flesh, rgb('8d7257'), .6 * sstep(.0, .6, v)); col = mix(col, rgb('d9c6a6'), .85 * sstep(.45, 1, v + .15 * n1))
        rind = sstep(.0055, .001, D + .0025 * n1); col = mix(col, mix(rgb('0e0a08'), rgb('251a13'), np.clip(.5 + n1, 0, 1)), rind * .95); col = col * (1 + .10 * fine[..., None])
        h = .0004 * n1 + .00022 * fine + .0004 * v + rind * (.0012 * n1 + .0008 * fbm(X, Y, 110, seed + 8, 3))
        return dict(col=col, rough=.62 + .1 * n1 - .08 * v + .18 * rind, h=h)
    return Slab(cont, paint, th=th, mid=mid, ds=.0098, rim=.4, rows=1, follow=True, kbot=.62, margin=.012)

def truffle():
    a = truffle_shaving(.118, 3, wavy(21, .020, 5, bowx=2.2, bowy=-.8, dirn=.3), sx=1.12, sy=.92)
    b = truffle_shaving(.102, 7, wavy(17, .018, 6, bowx=3.0, bowy=.4, dirn=1.2), sx=.95, sy=1.08)
    c = truffle_shaving(.128, 12, wavy(11, .026, 5, bowx=-1.6, bowy=2.4, dirn=.8), sx=1.02, sy=.90)
    d = truffle_shaving(.090, 18, wavy(19, .016, 7, bowx=4.0, bowy=.5, dirn=-.4), sx=1.15, sy=.9)
    bake('truffle', {'a': [a], 'b': [b], 'c': [c], 'd': [d]}, ao_dist=.06, ior_level=.4)

BUILD = {'mushroom': mushroom, 'zucchini': zucchini, 'eggplant': eggplant, 'truffle': truffle}
