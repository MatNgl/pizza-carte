from veg_core import *
from veg_slices import wavy, crimp, seeds_field

def ang_d(v, c):                      # signed distance on the unit circle, -.5...5
    return (v - c + .5) % 1 - .5

def section(v, w, h, p=.62):
    """rounded rectangle section, v=0 outside (+w), .25 top, .5 inside, .75 bottom"""
    a = 2 * np.pi * v; c, s = np.cos(a), np.sin(a)
    return w / 2 * np.sign(c) * np.abs(c) ** p, h / 2 * np.sign(s) * np.abs(s) ** p

# ================================================================= olives
OL = dict(skin0='140d12', skin1='34202c', skin2='5b3a34', cut0='6d4c42', cut1='94705a', pit='3a2420')

def olive_ring(R, wall, h, seed, oval=.1, tilt=(0, 0), skew=0., pinch=0., xf=None):
    def P(u, v):
        a = 2 * np.pi * u; ca, sa = np.cos(a), np.sin(a)
        x, z = section(v, 1, 1, .60)
        w = wall * (1 + .22 * n2(ca + 3, sa + 3, .9, seed)); rr = R * (1 + oval * np.cos(2 * a + seed) + .05 * n2(ca, sa, 1.1, seed + 3)) - pinch * R * np.exp(-((u - .5) / .06) ** 2)
        r = rr - w / 2 + x * w; zz = np.where(z > 0, z * h * (1 + .12 * n2(ca, sa, 1.3, seed + 5)), z * h)
        r = r - .16 * h * (1 - (2 * z) ** 2) * (x < 0) * 0 + .10 * h * (1 - (2 * z) ** 2) * (x > 0)      # bulging skin side
        r = r + skew * zz
        return np.stack([r * ca, r * sa, zz + .02 * h * np.cos(2 * a + 1)], -1)
    def paint(c):
        Q = c.Q; n = fbm3(Q, 22, seed, 4); n1 = fbm3(Q, 70, seed + 3, 4); fine = fbm3(Q, 210, seed + 6, 3); v = c.V
        dt = np.abs(ang_d(v, .25)); db = np.abs(ang_d(v, .75)); cut = np.maximum(sstep(.150, .118, dt + .012 * n1), sstep(.150, .118, db + .012 * n1)); hole = sstep(.12, .09, np.abs(ang_d(v, .5)) + .01 * n1)
        outer = (ang_d(v, .25) < 0) & (ang_d(v, .25) > -.5)
        edge = np.exp(-((dt - .128) / .014) ** 2) * (np.abs(ang_d(v, 0)) < .25)
        sk = mix(rgb(OL['skin0']), rgb(OL['skin1']), np.clip(.4 + .8 * n, 0, 1)); sk = mix(sk, rgb(OL['skin2']), .5 * sstep(.3, .9, n1 + .4 * n))
        ct = mix(rgb(OL['cut0']), rgb(OL['cut1']), np.clip(.5 + .7 * n + .3 * n1, 0, 1)); rim = sstep(.05, .13, np.where(ang_d(v, .25) < 0, dt, .13 - dt)) * (np.abs(ang_d(v, 0)) < .25)
        ct = mix(ct, rgb('4a2a30'), .8 * rim); ct = mix(ct, rgb('3a241c'), .35 * sstep(.1, .7, fbm3(Q, 40, seed + 9, 3)))
        col = mix(sk, ct, cut); col = mix(col, rgb(OL['pit']), .7 * hole); col = col * (1 + .07 * fine[..., None])
        wr = ridge(fbm3(Q * [1, 1, .55], 34, seed + 12, 3)) ** 3
        h_ = .0016 * n + .0007 * n1 + .00018 * fine - .0014 * wr * (1 - cut) + .0009 * edge - .0008 * cut * n1
        rough = np.where(cut > .5, .40, .20) + .10 * n1 + .10 * hole
        return dict(col=col, rough=rough, h=h_)
    f = euler(tilt[0], tilt[1], 0) if any(tilt) else None
    return Tube(P, paint, 50, 18, (2 * math.pi * R, 2 * (wall + h)), wrap=True, xf=f if xf is None else xf)

def olive_whole(L, D, seed, mode='pitted', wrk=1.):
    """revolved body: starts deep in the pit hole, over the rim, along the skin, to the far end"""
    r0 = D * .17
    prof = np.array([(-L * .27, 0), (-L * .285, r0 * .70), (-L * .39, r0 * .98), (-L * .455, r0 * 1.05), (-L * .485, r0 * 1.35), (-L * .465, r0 * 1.9), (-L * .38, D * .405), (-L * .2, D * .485), (0, D * .5), (L * .2, D * .475), (L * .36, D * .375), (L * .455, D * .21), (L * .49, D * .09), (L * .495, 0)])
    if mode == 'end':      # sliced end piece: cut face in the middle
        prof = np.array([(-L * .035, 0), (-L * .045, r0 * 1.0), (-L * .09, r0 * 1.35), (-L * .115, r0 * 1.7), (-L * .11, D * .36), (-L * .105, D * .44), (-L * .085, D * .475), (-L * .03, D * .49), (L * .1, D * .485), (L * .25, D * .45), (L * .38, D * .35), (L * .46, D * .2), (L * .49, D * .09), (L * .495, 0)])
    cv = spline(prof, 400); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(cv, axis=0), axis=1))]; T = s[-1]; s /= T
    cutr = (.10, .30) if mode == 'end' else (.0, .0)
    q = lambda k: s[np.argmin(np.linalg.norm(cv - prof[k], axis=1))]
    def P(u, v):
        x = np.interp(u, s, cv[:, 0]); r = np.maximum(np.interp(u, s, cv[:, 1]), 0) ; a = 2 * np.pi * v; ca, sa = np.cos(a), np.sin(a)
        d = np.stack([x * 9, ca * r * 9, sa * r * 9], -1); k = 1 + .09 * n3(d, .9, seed)
        flat = np.where(sa < -.4, .93, 1.0)
        return np.stack([x + .012 * (sa * r / D) , ca * r * k * 1.03, sa * r * k * flat], -1)
    rim0, rim1 = (q(3), q(6)) if mode == 'end' else (q(3), q(5))
    def paint(c):
        Q = c.Q; u = c.U; n = fbm3(Q, 20, seed, 4); n1 = fbm3(Q, 66, seed + 3, 4); fine = fbm3(Q, 210, seed + 6, 3); uu = u + .008 * n1
        inner = 1 - sstep(rim0 - .01, rim0 + .02, uu); cut = (1 - sstep(rim1 - .02, rim1, uu)) * (1 - inner)
        sk = mix(rgb(OL['skin0']), rgb(OL['skin1']), np.clip(.35 + .8 * n, 0, 1)); sk = mix(sk, rgb(OL['skin2']), .45 * sstep(.3, .9, n1 + .5 * n))
        ct = mix(rgb(OL['cut0']), rgb(OL['cut1']), np.clip(.5 + .7 * n + .3 * n1, 0, 1)); ct = mix(ct, rgb('4a2a30'), .7 * sstep(rim1 - .07, rim1 - .01, uu))
        col = mix(mix(sk, ct, cut), rgb('231410'), inner); col = col * (1 + .07 * fine[..., None])
        a = 2 * np.pi * c.V; cyl = np.stack([Q[..., 0] * .45, Q[..., 1], Q[..., 2]], -1)
        wr = ridge(fbm3(cyl, 30, seed + 12, 3)) ** 2.5; wr2 = ridge(fbm3(cyl, 62, seed + 15, 2)) ** 3; b = sstep(rim1, rim1 + .12, u)
        h_ = .0026 * n + .0006 * n1 + .00016 * fine - b * wrk * (.0034 * wr + .0013 * wr2)
        return dict(col=col, rough=np.where(cut > .5, .40, .21) + .09 * n1 + .2 * inner, h=h_)
    xf = euler(0, math.pi / 2 * .93, .3) if mode == 'end' else euler(.2, .07, .4)
    return Tube(P, paint, 40, 30, (T, math.pi * D * .8), wrap=False, xf=xf)

def olive_floor(ring, r, seed, z=.0045):
    """solid plug closing the hole of a ring: dark oily pulp with a meniscus climbing the inner wall"""
    cont = blob(r, 80, .04, seed)
    def paint(c):
        n = fbm(c.X, c.Y, 40, seed, 4); n1 = fbm(c.X, c.Y, 120, seed + 3, 3); e = sstep(.016, .002, c.D)
        return dict(col=mix(mix(rgb('4a2a1c'), rgb('6d4226'), np.clip(.5 + .8 * n, 0, 1)), rgb('22130f'), .85 * e), rough=.30 + .1 * n1, h=.0022 * n + .0007 * n1 + .006 * e)
    return Slab(cont, paint, th=lambda x, y: np.full(np.shape(x), z), ds=.0085, rim=.3, rows=1, kbot=.35, margin=.004, xf=lambda V: V + [0, 0, ring - z * 0])

def olive():
    rings = {}
    for k, (R_, w, h, sd, ov, kw) in {'ring_a': (.057, .021, .036, 3, .05, {}), 'ring_b': (.053, .023, .031, 8, .13, dict(skew=.35)), 'ring_c': (.060, .019, .040, 13, .08, dict(pinch=.12))}.items():
        rings[k] = [olive_ring(R_, w, h, sd, ov, **kw), olive_floor(-h / 2 + .0035, R_ - w * .62, sd)]
    bake('olive', {**rings, 'whole_a': [olive_whole(.140, .112, 5)], 'whole_b': [olive_whole(.126, .096, 11, wrk=1.25)], 'half_a': [olive_whole(.140, .110, 9, 'end')]}, ao_dist=.05, ao_mul=.5)

# ================================================================= red onion
def onion_arc(R, h, w, seed, a0=0., span=1., oval=.12, xf=None, burn=.5, lift=.02, out=0., kd=1.):
    ring = span >= 1; L = 2 * math.pi * R * span
    def P(u, v):
        a = 2 * np.pi * (a0 + u * span); ca, sa = np.cos(a), np.sin(a)
        x, z = section(v, 1, 1, .55)
        k = 1 if ring else np.sqrt(np.clip(1 - np.abs(2 * u - 1) ** 14, 0, 1)) * (1 - .30 * np.abs(2 * u - 1) ** 5)
        ww = w * (1 + .30 * n2(ca * 1.2 + 3, sa * 1.2 + 3, 1, seed)) * k; hh = h * (1 + .22 * n2(ca, sa, 1.6, seed + 5)) * k
        rr = R * (1 + oval * np.cos(2 * a + seed) + .10 * n2(ca, sa, 1.2, seed + 3)) + (0 if ring else out * R * (2 * u - 1) ** 2)
        lean = .55 * n2(ca, sa, 1.1, seed + 8) + .25                       # the band slumps outwards here and there
        xx = x * ww + lean * z * hh; zz = z * hh * (1 - .12 * lean ** 2)
        r = rr + xx; up = lift * (n2(ca, sa, .9, seed + 11) + .5 * n2(ca, sa, 2.0, seed + 12))
        return np.stack([r * ca, r * sa, zz + up], -1)
    def paint(c):
        Q = c.Q; v = c.V; n = fbm3(Q, 9, seed, 4); n1 = fbm3(Q, 40, seed + 3, 4); s = c.X
        o = np.abs(ang_d(v, 0)); i = np.abs(ang_d(v, .5))                       # 0 at outer skin / 0 at inner skin
        fib = .5 + .5 * n2(s * 6, v * 60, 1, seed + 4); fib2 = .5 + .5 * n2(s * 9, v * 120, 1, seed + 5)
        pur = np.clip(sstep(.19, .10, o + .03 * n1) + .55 * sstep(.09, .04, i + .02 * n1) * np.clip(.6 + n, 0, 1), 0, 1)
        body = mix(rgb('e9d3cf'), rgb('d8a8b4'), np.clip(.5 + .9 * n + .3 * (fib - .5), 0, 1))
        body = mix(body, rgb('d9b98f'), .55 * sstep(.05, .6, fbm3(Q, 12, seed + 9, 3)))                 # cooked, turned amber
        skin = mix(rgb('6d1a44'), rgb('a8497a'), np.clip(.45 + .7 * n + .35 * (fib2 - .5), 0, 1)); col = mix(body, skin, .90 * pur)
        e = np.zeros_like(s) if ring else sstep(.11, .0, np.minimum(c.U, 1 - c.U) + .02 * n1); top = sstep(.16, .06, np.abs(ang_d(v, .25)))
        b = np.clip(sstep(.30, .75, fbm3(Q, 8, seed + 15, 4) + .25 * top) * burn * 1.4 + e * .95 * (.7 + .6 * n1), 0, 1)
        col = mix(col, rgb('a5642c'), .75 * sstep(.05, .5, b)); col = mix(col, rgb('3b1c10'), .88 * sstep(.5, 1, b + .15 * n1))
        h_ = .0010 * n1 + .0006 * (fib - .5) + .0003 * (fib2 - .5) + .0009 * np.exp(-((np.abs(ang_d(v, .25)) - .12) / .02) ** 2) - .0014 * b
        return dict(col=col, rough=.30 + .10 * n1 + .22 * sstep(.4, 1, b), h=h_)
    nu = int(max(24, L / .0155))
    return Tube(P, paint, nu, 10, (L, 2 * (w + h)), wrap=ring, xf=xf, kd=kd)

def red_onion():                  # look approved by the client: do not change
    a = onion_arc(.165, .027, .0125, 3, oval=.10, lift=.018, burn=.35)
    b1 = onion_arc(.190, .026, .0125, 9, .05, .47, .06, burn=.6, lift=.016, out=.12); b2 = onion_arc(.152, .023, .011, 12, .08, .40, .06, burn=.4, lift=.014, xf=euler(t=(.0, -.004, .004)))
    c = onion_arc(.108, .025, .012, 17, oval=.20, lift=.012, burn=.45)
    d1 = onion_arc(.215, .025, .012, 22, .55, .33, .05, burn=.8, lift=.022, out=.2)
    e1 = onion_arc(.135, .025, .012, 25, oval=.12, lift=.014, burn=.3); e2 = onion_arc(.098, .022, .0105, 28, oval=.10, lift=.012, burn=.3, xf=euler(.05, .04, .5, 1, (.018, -.010, .004)))
    bake('red_onion', {'a': [a], 'b': [b1, b2], 'c': [c], 'd': [d1], 'e': [e1, e2]}, ao_dist=.05, ao_mul=.3)

# ================================================================= caper
def caper_bud(L, D, seed, flat=.86, share=None, xf=None, res=24):
    s = np.linspace(0, 1, 300); r = np.sin(np.pi * s ** .88) ** .62; x = -np.cos(np.pi * s)
    rng = np.random.default_rng(seed); off = rng.uniform(0, 1)
    def P(u, v):
        a = 2 * np.pi * v; rr = np.interp(u, s, r) * D / 2; X = np.interp(u, s, x) * L / 2; ca, sa = np.cos(a), np.sin(a)
        k = 1 + .10 * n3(np.stack([X * 20, ca * rr * 20, sa * rr * 20], -1), .8, seed) + .035 * np.cos(4 * a + seed)
        return np.stack([X, ca * rr * k, sa * rr * k * flat], -1)
    def paint(c):
        Q = c.Q; u, v = c.U, c.V; n = fbm3(Q, 45, seed, 4); n1 = fbm3(Q, 130, seed + 3, 4); fine = fbm3(Q, 420, seed + 5, 2)
        lay = np.zeros_like(u); line = np.zeros_like(u)
        for k, (cc, wd, rk) in enumerate([(0, .30, 1.), (.5, .30, .8), (.25, .27, .4), (.75, .27, .2)]):     # overlapping sepals, tip at u=1
            d = np.abs(ang_d(v + .02 * np.sin(u * 7 + k) + .012 * n, cc + off)); half = wd * np.clip(1.06 - u ** 2.3, 0, 1) ** .55
            inside = sstep(.0, .028, half - d); lay = np.maximum(lay, inside * rk); line = np.maximum(line, np.exp(-((half - d) / .013) ** 2) * (.4 + .6 * rk))
        veins = .5 + .5 * n2(v * 34, u * 1.6, 1, seed + 8)
        col = mix(rgb('3d4619'), rgb('737a35'), np.clip(.45 + .7 * n + .25 * (veins - .5), 0, 1)); col = mix(col, rgb('8f9350'), .40 * lay * sstep(-.2, .5, n1)); col = mix(col, rgb('20240b'), .60 * line)
        col = mix(col, rgb('6b4a1c'), .6 * sstep(.15, .7, fbm3(Q, 38, seed + 9, 3))); spk = sstep(.45, .7, fbm3(Q, 260, seed + 12, 2)); col = mix(col, rgb('bfc083'), .4 * spk)
        stem = 1 - sstep(.03, .075, u); col = mix(col, rgb('7a6a33'), .8 * stem); wr = ridge(fbm3(Q * [.5, 1, 1], 75, seed + 14, 2)) ** 3
        h_ = .0022 * lay - .0012 * line + .0010 * n + .0004 * n1 + .0001 * fine - .0019 * wr + .0003 * veins
        return dict(col=col, rough=.36 + .12 * n1, h=h_)
    return Tube(P, paint, res, res, (L * 1.35, math.pi * D * .85), share=share, xf=xf or euler(rng.uniform(-3, 3), rng.uniform(-.12, .2), rng.uniform(0, 6)))

def caper():
    K = [(.056, .047, 3), (.050, .045, 7), (.060, .045, 12, .78), (.046, .042, 18)]; B = [caper_bud(*k) for k in K]
    def group(L, seed):          # buds stuck together, half of them squashed against their neighbours
        r = np.random.default_rng(seed)
        return [caper_bud(*K[i], share=B[i], res=15, xf=euler(r.uniform(-3, 3), r.uniform(-.4, .4), r.uniform(0, 6), r.uniform(.8, .98), (x, y, z))) for i, x, y, z in L]
    ga = group([(0, -.026, -.010, .020), (1, .018, -.018, .018), (2, .000, .026, .019), (3, .002, .002, .043)], 4)
    gb = group([(2, -.040, .004, .019), (0, .002, -.012, .020), (3, .034, .012, .017), (1, -.008, .031, .018), (3, -.016, .008, .044)], 9)
    bake('caper', {**{k: [b] for k, b in zip('abcd', B)}, 'group_a': ga, 'group_b': gb}, size=512, ao_dist=.02, ao_mul=.6, pad=4)

# ================================================================= chili
def seed_disc(l, w, seed, xf, col=('ecd9a6', 'd8b56c'), th=.0052):
    cont = np.array([(math.cos(a) * l / 2 * (1 + .12 * math.cos(a)), math.sin(a) * w / 2 * (1 - .28 * math.cos(a))) for a in np.linspace(0, 2 * math.pi, 40, endpoint=False)])
    def paint(c):
        n = fbm(c.X, c.Y, 90, seed, 3); e = sstep(.0045, .001, c.D)
        return dict(col=mix(mix(rgb(col[0]), rgb(col[1]), np.clip(.4 + n, 0, 1)), rgb('a87a35'), .6 * e), rough=.4 + .1 * n, h=.0006 * n + .0009 * sstep(.004, .0015, c.D))
    return Slab(cont, paint, th=lambda x, y: np.full(np.shape(x), th), ds=.0052, rim=.7, rows=1, kbot=.6, xf=xf, margin=.006)

def chili_ring(R, sx, seed, nh, th=.022, slant=.5, wall=.0125, mid=None, burn=.4):
    rng = np.random.default_rng(seed); cont = blob(R, 130, .105, seed, sx, 1, 1.5); H = []
    # chambers separated by thin membranes meeting at a (shifted) placenta
    a0 = rng.uniform(0, 6.28); cx, cy = rng.uniform(-.1, .1, 2) * R
    from scipy.interpolate import interp1d
    for k in range(nh):
        A0, A1 = a0 + 2 * math.pi * k / nh, a0 + 2 * math.pi * (k + 1) / nh; g = .0034 if nh > 1 else 0
        aa = np.linspace(A0, A1, 60); kr = np.interp(aa % 6.2832, np.linspace(0, 6.2832, 130, endpoint=False), np.hypot(cont[:, 0] / sx, cont[:, 1]), period=6.2832); ri = kr - wall * (1 + .45 * n2(np.cos(aa) * 1.3 + 4, np.sin(aa) * 1.3, 1, seed + 8)); outer = np.stack([np.cos(aa) * ri * sx, np.sin(aa) * ri], 1)
        m = (A0 + A1) / 2; pc = np.array([math.cos(m) * sx, math.sin(m)]) * R * .09 + [cx, cy]
        poly = np.vstack([outer, [pc]]) if nh > 1 else outer
        ctr = poly.mean(0); d = poly - ctr; poly = ctr + d * (1 - (g + .001) * 1.4 / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-4)) if nh > 1 else poly
        poly = resample(poly, .0015)
        for _ in range(9): poly = (np.roll(poly, 1, 0) + poly * 2 + np.roll(poly, -1, 0)) / 4                 # rounded corners
        H.append(poly)
    def paint(c):
        X, Y, D = c.X, c.Y, c.D; n = fbm(X, Y, 25, seed, 4); n1 = fbm(X, Y, 80, seed + 3, 4); a = np.arctan2(Y, X / sx); R_ = np.hypot(X / sx, Y)
        rr = np.interp(a, np.arctan2(cont[:, 1], cont[:, 0] / sx)[np.argsort(np.arctan2(cont[:, 1], cont[:, 0] / sx))], np.hypot(cont[:, 0] / sx, cont[:, 1])[np.argsort(np.arctan2(cont[:, 1], cont[:, 0] / sx))])
        do = rr - R_                                                  # depth under the outer skin
        flesh = mix(rgb('c32a12'), rgb('e0561f'), np.clip(.5 + .8 * n, 0, 1)); mem = sstep(wall * .75, wall * 1.25, do + .002 * n1); flesh = mix(flesh, mix(rgb('ecc48c'), rgb('e59a5a'), np.clip(.4 + n, 0, 1)), .85 * mem)
        skin = sstep(.0030, .0008, do); col = mix(flesh, mix(rgb('8f0d08'), rgb('c21a0d'), np.clip(.5 + .8 * n, 0, 1)), skin)
        b = sstep(.15, .7, fbm(X, Y, 16, seed + 9, 4)) * burn; b = np.clip(b + .4 * burn * sstep(.004, 0, np.abs(do - .001)), 0, 1); col = mix(col, rgb('5a1a08'), .7 * b); col = mix(col, rgb('1e0b06'), .7 * sstep(.6, 1, b + .2 * n1))
        inside = (D < 0) & (do > wall * .5); col = np.where(inside[..., None], mix(rgb('d8662c'), rgb('e8a45e'), np.clip(.5 + n, 0, 1)), col)
        return dict(col=col, rough=np.where(skin > .5, .2, .34) + .08 * n1, h=.0010 * n + .0005 * n1 - .0010 * mem - .0008 * b + .0009 * np.exp(-((do - .002) / .002) ** 2))
    parts = [Slab(cont, paint, th=lambda x, y: th * (1 + .16 * fbm(x, y, 9, seed + 1, 2)) * (1 - .35 * sstep(wall, wall * 1.8, R - np.hypot(x / sx, y))), holes=H, mid=mid, ds=.0062, rim=.35, rows=2, kbot=.5, margin=.026, smooth=.5)]
    zt = th * .28
    for k in range(rng.integers(2, 5)):
        a = rng.uniform(0, 6.28); q = R * rng.uniform(.28, .62); p = np.array([[q * math.cos(a) * sx, q * math.sin(a)]]); z = (mid(p[:, 0], p[:, 1])[0, 2] if mid else 0)
        parts.append(seed_disc(rng.uniform(.021, .026), rng.uniform(.017, .021), seed + 40 + k, euler(rng.uniform(-.5, .5), rng.uniform(-.5, .5), rng.uniform(0, 6), 1, (p[0, 0], p[0, 1], z + zt * rng.uniform(.0, 1.1)))))
    return parts

def chili_whole(L, D, seed, kap, xf=None):
    s = np.linspace(0, 1, 400); sl = .80                        # fruit up to sl, then calyx and thin dry stem
    q = s / sl; r = np.where(q < 1, (np.clip(q, 0, 1) ** .55) * (1 - .22 * sstep(.75, 1, q)), 0)
    r = np.where(s > sl, .30 * sstep(sl + .035, sl, s) * .9 + .125 * (1 + .5 * sstep(.95, 1., s)), r); r = r * np.sqrt(np.clip((1 - s) / .012, 0, 1)); r = ndi.gaussian_filter1d(r, 3) * (s > 0) * (s < 1)
    y = (s - .5) * L; k = kap * (1 + .8 * np.sin(s * 7 + seed)) + np.where(s > sl, 14 * np.sin(seed), 0); ph = np.cumsum(k) * L / 400; ph -= ph[160]
    cx, cy = np.cumsum(np.cos(ph)) * L / 400, np.cumsum(np.sin(ph)) * L / 400; cz = .010 * n2(s * 3, 0 * s, 1, seed + 2)
    def P(u, v):
        a = 2 * np.pi * v; f = lambda z: np.interp(u, s, z); rr = f(r) * D / 2; ca, sa = np.cos(a), np.sin(a); p = f(ph)
        k = 1 + .16 * n2(u * 7, 2 * ca, 1, seed + 5) + .16 * n2(u * 4 + 3, 2 * sa, 1, seed + 6); w = rr * k
        return np.stack([f(cx) - np.sin(p) * ca * w, f(cy) + np.cos(p) * ca * w, f(cz) + sa * w * .78], -1)
    def paint(c):
        Q = c.Q; u, v = c.U, c.V; a = 2 * np.pi * v; ca, sa = np.cos(a), np.sin(a); n = fbm3(Q, 20, seed, 4); n1 = fbm3(Q, 75, seed + 3, 4); fine = fbm3(Q, 260, seed + 5, 3)
        cyl = np.stack([u * L * .32, ca * D * .55, sa * D * .55], -1); wr = ridge(fbm3(cyl, 62, seed + 7, 2)) ** 2.2; wr2 = ridge(fbm3(cyl * [2.4, 1, 1], 100, seed + 9, 2)) ** 3
        col = mix(rgb('6a0b08'), rgb('b0180c'), np.clip(.5 + .8 * n + .2 * n1, 0, 1)); col = mix(col, rgb('d2431a'), .30 * sstep(.2, .8, fbm3(Q, 28, seed + 12, 3))); col = mix(col, rgb('3a0605'), .55 * wr)
        b = sstep(.25, .95, fbm3(Q, 24, seed + 15, 4) + .45 * sstep(.10, 0, u)); col = mix(col, rgb('1c0906'), .85 * b)
        st = sstep(sl - .012, sl + .004, u + .006 * n1); col = mix(col, mix(rgb('4a3a18'), rgb('1f160c'), np.clip(.5 + n + (u - sl) * 3, 0, 1)), st)
        return dict(col=col, rough=np.clip(.20 + .08 * n1 + .22 * b + .38 * st, .1, 1), h=(1 - st) * (.0009 * n + .0004 * n1 - .0021 * wr - .0008 * wr2) + .0001 * fine + st * .0003 * n1)
    return Tube(P, paint, 52, 14, (L, math.pi * D * .95), xf=xf)

def chili():
    a = chili_ring(.054, 1.30, 3, 3, th=.015, wall=.0085, mid=crimp(3, .06, .010, 9, .006, 20, 1.8)); b = chili_ring(.047, 1.6, 8, 2, th=.013, wall=.0078, mid=crimp(6, .06, .010, 9, .007, 20, -2.4, 2), burn=.6)
    c = chili_ring(.057, 1.10, 13, 3, th=.017, wall=.009, mid=crimp(9, .06, .009, 9, .006, 20, .8, 2.0), burn=.35); d = chili_ring(.040, 1.45, 19, 2, th=.013, wall=.0072, mid=crimp(2, .05, .009, 9, .007, 20, 2.8), burn=.8)
    w = [chili_whole(.29, .033, 4, 2.2), chili_whole(.235, .030, 9, -4.5), chili_whole(.325, .031, 14, 3.4)]
    bake('chili', {'a': a, 'b': b, 'c': c, 'd': d, 'whole_a': [w[0]], 'whole_b': [w[1]], 'whole_c': [w[2]]}, ao_dist=.04, ao_mul=.4)

# ================================================================= roasted pepper
def pepper_strip(L, W, seed, pal, kl, kc, twist=0., th=.021, char=.6, side=1, xf=None):
    rng = np.random.default_rng(seed); t = np.linspace(-1, 1, 60)
    w = lambda s, sd: W / 2 * (1 - .22 * np.abs(s) ** 3) * (1 + .20 * n2(s * 1.3, 0 * s + sd, 1, seed) + .05 * n2(s * 5, 0 * s + sd, 1, seed + 1)) * np.sqrt(np.clip(1.01 - np.abs(s) ** 18, 0, 1))
    bend = lambda s: .10 * W * np.sin(2.4 * s + seed)
    cont = np.vstack([np.stack([bend(t) + w(t, 1.), t * L / 2], 1), np.stack([bend(t) - w(t, 5.), t * L / 2], 1)[::-1]]); cont[:, 1] += cont[:, 0] * rng.uniform(-.55, .55) * (cont[:, 1] / (L / 2)) + .004 * fbm(cont[:, 0], cont[:, 1], 40, seed, 2); cont = resample(cont, .003)
    for _ in range(4): cont = (np.roll(cont, 1, 0) + cont * 2 + np.roll(cont, -1, 0)) / 4
    P0, P1, P2, F0, F1 = [rgb(p) for p in pal]
    def paint(c):
        X, Y, D = c.X, c.Y, c.D; n = fbm(X, Y, 9, seed, 4); n1 = fbm(X, Y, 38, seed + 3, 4); fine = fbm(X, Y, 170, seed + 6, 3)
        if c.side == 'top':          # skin, blistered and charred
            col = mix(P0, P1, np.clip(.5 + .9 * n, 0, 1)); col = mix(col, P2, .5 * sstep(.05, .6, fbm(X, Y, 13, seed + 8, 3)))
            wr = ridge(fbm(X * 1.0, Y * .38, 30, seed + 12, 3)) ** 2.5; bl = sstep(.15, .6, fbm(X, Y, 24, seed + 14, 3))
            b = np.clip(sstep(.62 - .42 * char, 1.45 - .35 * char, fbm(X, Y, 9, seed + 16, 5, .62) + .34 * bl + .34 * sstep(.016, 0, D) + .15 * n1), 0, 1)
            col = mix(col, rgb('7a2c0a'), .70 * sstep(.03, .5, b)); col = mix(col, rgb('22110a'), .88 * sstep(.42, .95, b + .25 * n1)); ash = sstep(.75, 1, b) * sstep(.3, .6, fbm(X, Y, 120, seed + 18, 2)); col = mix(col, rgb('6b5a4e'), .35 * ash)
            col = mix(col, F0, .75 * sstep(.0005, -.004, D))
            h = .0036 * n + .0011 * n1 + .0002 * fine + .0030 * bl - .0022 * wr + .0006 * b * fine
            rough = .24 + .08 * n1 + .34 * sstep(.45, .9, b)
        else:
            col = mix(F0, F1, np.clip(.5 + .8 * n + .3 * n1, 0, 1)); fib = n2(X * 170, Y * 22, 1, seed + 5); col = col * (1 + .05 * fib[..., None]); col = mix(col, rgb('8a4a1c'), .5 * sstep(.2, .7, fbm(X, Y, 12, seed + 9, 3)))
            h = .0020 * n + .0010 * n1 + .0004 * fib; rough = .42 + .1 * n1
        return dict(col=col, rough=rough, h=h)
    def across(x, y):
        k = kc * (1 + .55 * n2(y * 5, 0 * y, 1, seed + 21)); xx, zz = arc(x, k); e = (np.abs(x) / (W / 2)) ** 2
        return xx, zz + .010 * e * n2(y * 13, x * 5, 1, seed + 23)
    kap = lambda y: kl * (1 + .7 * np.sin(y * 9 + seed)) + 3.0 * n2(y * 8, 0 * y, 1, seed + 25)
    return Slab(cont, paint, th=lambda x, y: th * (1 + .25 * fbm(x, y, 7, seed + 1, 2)), mid=spine_mid(kap, across, twist=twist), ds=.0125, rim=.5, rows=2, kbot=.6, xf=xf, margin=.03)

RED = ('a3150a', 'c92a10', '7a0f08', 'd4481c', 'e27a3a'); YEL = ('dd8f0c', 'efb022', 'c26a08', 'e9a92e', 'f2c763')
def pepper():
    a = pepper_strip(.44, .078, 3, RED, -.9, -3.5, .9, th=.016, char=.55); b = pepper_strip(.38, .066, 9, RED, -2.6, -5, -2.2, th=.015, char=.65)
    c = pepper_strip(.42, .074, 14, YEL, -1.2, -3, -1.1, th=.016, char=.5); d = pepper_strip(.33, .078, 22, YEL, 2.2, -4.5, 1.8, th=.015, char=.6)
    bake('pepper', {'a': [a], 'b': [b], 'c': [c], 'd': [d]}, ao_dist=.08)

# ================================================================= cherry tomato
def tomato_half(R, depth, seed, nl=3, up=True, sx=1., tilt=(0, 0), burn=.4):
    rng = np.random.default_rng(seed); cont = blob(R, 150, .035, seed, sx, 1 / sx, 1.); a0 = rng.uniform(0, 6.28)
    ang = np.arctan2(cont[:, 1], cont[:, 0]); o = np.argsort(ang); rad = np.hypot(cont[:, 0], cont[:, 1]); RA = lambda a: np.interp(a, ang[o], rad[o], period=2 * math.pi)
    S = []; ch = []
    if up:
        for k in range(nl):
            m = a0 + 2 * math.pi * (k + rng.uniform(-.08, .08)) / nl; ch.append(m)
            for j in range(rng.integers(5, 7)):
                a = m + rng.uniform(-.36, .36) * 2 * math.pi / nl * .9; q = R * (.36 + .30 * ((j * .618) % 1) + rng.uniform(-.03, .03)); S.append((q * math.cos(a), q * math.sin(a), a + math.pi + rng.uniform(-.7, .7), R * rng.uniform(.20, .25), R * rng.uniform(.13, .16)))
    def cut(c):
        X, Y, D = c.X, c.Y, c.D; n = fbm(X, Y, 15, seed, 4); n1 = fbm(X, Y, 55, seed + 3, 4); fine = fbm(X, Y, 190, seed + 6, 3)
        A = np.arctan2(Y, X) ; r = np.hypot(X, Y) / RA(A)
        # chamber field: rounded sectors
        f = np.full(X.shape, -1.)
        for m in ch:
            da = (A - m + np.pi) % (2 * np.pi) - np.pi; half = math.pi / nl
            side = (half - np.abs(da)) * np.clip(r, .02, 1) * R - .0075; rin = (r - .20) * R; rout = (.80 - r) * R; k = .012
            q = -k * np.log(np.exp(-side / k) + np.exp(-rin / k) + np.exp(-rout / k) + 1e-9); f = np.maximum(f, q)
        f = f + .0022 * n; g = sstep(-.0035, .0025, f); wall_ = np.exp(-((f + .001) / .0028) ** 2)
        sd, su = seeds_field(X, Y, S); s1 = sstep(-.02, .25, sd) * g; halo = sstep(-.75, .0, sd) * g
        fib = .5 + .5 * n2(np.cos(A) * 5 + 9, np.sin(A) * 5 + r * 1.2, 1, seed + 8); fib = .5 + (fib - .5) * sstep(.12, .4, r)
        flesh = mix(rgb('bf2f13'), rgb('d9532a'), np.clip(.5 + .7 * n + .25 * (fib - .5), 0, 1)); core = sstep(.30, .08, r + .06 * n); flesh = mix(flesh, rgb('eda27a'), .65 * core)
        flesh = mix(flesh, rgb('b01c0c'), .75 * sstep(.86, .97, r)); flesh = mix(flesh, rgb('ea8a5c'), .32 * wall_)
        gel = mix(rgb('9c1c08'), rgb('cc4a12'), np.clip(.5 + .8 * n, 0, 1)); gel = mix(gel, rgb('b8791c'), .40 * halo); gel = mix(gel, rgb('6e1004'), .4 * sstep(.012, .0, f) )
        sdc = mix(rgb('e6c67c'), rgb('c99544'), np.clip(.5 + .5 * su + .5 * n1, 0, 1)); col = mix(mix(flesh, gel, g), sdc, .88 * s1)
        b = np.clip(sstep(.90, 1.0, r + .05 * n) * .6 + sstep(.2, .8, fbm(X, Y, 14, seed + 12, 4)) * (1 - g * .7), 0, 1) * burn * 1.4; col = mix(col, rgb('7a2008'), .7 * np.clip(b, 0, 1)); col = mix(col, rgb('1f0c06'), .8 * sstep(.6, 1, b + .2 * n1))
        col = np.where((D < 0)[..., None], mix(rgb('9e1408'), rgb('c4240e'), np.clip(.5 + n, 0, 1)), col)
        dish = -.010 * (1 - r ** 2)
        h = dish + .0016 * n + .0006 * n1 + .00018 * fine - .0052 * g * (1 - .45 * halo) + .0042 * s1 + .0010 * wall_ + .0005 * (fib - .5) * (1 - g)
        h = h * sstep(.0, .008, D)
        return dict(col=col, rough=np.clip(.38 - .26 * g + .08 * n1 + .06 * s1 + .12 * sstep(.5, 1, b), .06, 1), h=h)
    Z = -1 if up else 1; Rm = R * 1.62                                    # dome unrolled: azimuthal equidistant disc
    dc = blob(Rm, 150, 0, 0)
    def dome(x, y):
        a = np.arctan2(y, x); q = np.hypot(x, y) / Rm; ra = RA(a); p = np.minimum(q, 1.15) * np.pi / 2
        rr = np.sin(np.minimum(p, np.pi / 2)) ** .90; bul = 1 + .055 * np.sin(np.clip(p, 0, np.pi / 2) * 2) ** 2
        z = np.cos(p) * depth
        return np.stack([rr * bul * ra * np.cos(a), rr * bul * ra * np.sin(a), z], -1)
    def skin(c):
        X, Y = c.X, c.Y; q = np.hypot(X, Y) / Rm; A = np.arctan2(Y, X); n = fbm(X, Y, 8, seed + 20, 4); n1 = fbm(X, Y, 38, seed + 23, 4); fine = fbm(X, Y, 170, seed + 26, 3)
        col = mix(rgb('a31208'), rgb('cf2e10'), np.clip(.5 + .8 * n, 0, 1)); col = mix(col, rgb('e0641c'), .45 * sstep(.1, .7, fbm(X, Y, 10, seed + 29, 3))); spk = sstep(.5, .75, fbm(X, Y, 150, seed + 30, 2)); col = mix(col, rgb('de5a20'), .10 * spk)
        wx = X + .012 * n; wy = Y + .012 * n1
        wr = ridge(fbm(wx, wy, 13, seed + 31, 2)) ** 3; wr2 = ridge(fbm(wx, wy, 30, seed + 34, 2)) ** 3; m = sstep(1.0, .9, q) if not up else 1 - .5 * sstep(.8, 1, q)
        b = np.clip(sstep(.42, .85, fbm(X, Y, 8, seed + 37, 4) + .30 * sstep(.55, .0, q)) * burn * 2.0, 0, 1) if not up else np.zeros_like(X)
        col = mix(col, rgb('7a1a08'), .16 * wr + .55 * sstep(.05, .5, b)); col = mix(col, rgb('170a06'), .9 * sstep(.45, .85, b + .2 * n1))
        lip = np.exp(-((q - .93) / .05) ** 2); wr3 = ridge(n2(np.cos(A) * 9 + 3, np.sin(A) * 9 + q * 1.5, 1, seed + 40)) ** 2
        h = m * (.0050 * n - .0034 * wr - .0022 * wr2 - .0016 * wr3 * sstep(.45, .85, q) + .0010 * lip + .0006 * n1 + .0001 * fine)
        return dict(col=col, rough=.17 + .07 * n1 + .3 * sstep(.4, .9, b), h=h)
    # rim lip: dome boundary sits exactly on the contour (q=1)
    z0 = .0
    face = Slab(cont * 1.004, cut, th=lambda x, y: np.full(np.shape(x), 1e-5), ds=.0082, bottom=False, margin=.006, smooth=.42)
    d = Slab(dc, skin, th=lambda x, y: np.full(np.shape(x), 1e-5), mid=dome, ds=.0165, bottom=False, margin=.004, smooth=.45, kd=.62 if up else .9)
    f = euler(math.pi, 0, 0) if up else (lambda V: V)
    t = euler(tilt[0], tilt[1], 0)
    d.xf = lambda V: t(f(V)) ; face.xf = (lambda V: t(V - [0, 0, .0008])) if up else (lambda V: t(euler(math.pi, 0, 0)(V)))
    if up:       # mirrored so that rim angles still match after the flip about X
        d.xf = lambda V: t(V * [1, 1, -1]); d.flip = True
    else:
        face.xf = lambda V: t(V * [1, 1, -1] + [0, 0, .0008]); face.flip = True; face.top.k = .25
    return [face, d]

def cherry_tomato():
    a = tomato_half(.088, .078, 3, 3, tilt=(.06, .05)); b = tomato_half(.081, .070, 8, 2, sx=1.08, tilt=(-.10, .08), burn=.55); c = tomato_half(.092, .074, 13, 4, tilt=(.03, -.12), burn=.3)
    d = tomato_half(.086, .080, 19, up=False, burn=.6)
    bake('cherry_tomato', {'a': a, 'b': b, 'c': c, 'd': d}, ao_dist=.05, ao_mul=.4)

BUILD = {'olive': olive, 'red_onion': red_onion, 'caper': caper, 'chili': chili, 'pepper': pepper, 'cherry_tomato': cherry_tomato}
