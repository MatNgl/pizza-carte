from veg_core import *

# ================================================================= basil
def basil_leaf(L, W, seed, kappa, across, asym=0., share=None, ds=.0092, xf=None, twist=0., roast=0.):
    rng = np.random.default_rng(seed); pet = .17 * L
    # outline: ovate, pointed tip, faintly toothed. y=0 at blade base, petiole goes to -pet
    t = np.linspace(0, 1, 90)
    prof = (np.sin(np.pi * t ** .72) ** .78) * (1 - .18 * t)
    prof = np.where(t > .72, prof * (1 - .34 * sstep(.72, .97, t)), prof)
    prof /= prof.max()
    mx = lambda y: asym * L * .10 * np.sin(np.pi * np.clip(y / L, 0, 1)) * 1.0      # curved midrib
    pw = .0052
    side = []
    for sg in (1, -1):
        ph = rng.uniform(0, 6)
        w = W / 2 * prof * (1 + .022 * np.sin(t * 13 + ph) + .008 * np.sin(t * 37 + ph * 2)) * (1 + sg * .05)
        w = np.maximum(w, pw * (1 - t) ** .3 * (t < .5))
        side.append(np.stack([mx(t * L) + sg * w, t * L + sg * .01 * L * np.sin(np.pi * t)], 1))
    st = [[pw, -pet * .5], [pw * 1.15, -pet * .96], [0, -pet], [-pw * 1.15, -pet * .96], [-pw, -pet * .5]]
    cont = np.vstack([side[0][1:-1], [[mx(L), L]], side[1][1:-1][::-1], st[::-1]])
    # veins
    mid = np.stack([mx(np.linspace(-pet, L * .985, 120)), np.linspace(-pet, L * .985, 120)], 1)
    hw = lambda y: np.interp(y / L, t, prof) * W / 2
    sec = []; n = 6
    for sg in (1, -1):
        for k in range(n):
            y0 = L * (.05 + .80 * (k / n) ** 1.05 + rng.uniform(-.012, .012) + (0.03 if sg > 0 else 0))
            q = np.linspace(0, 1, 40); reach = hw(y0 + .12 * L) * .97
            x = sg * reach * q; y = y0 + L * (.07 + .04 * (1 - k / n)) * q + L * .20 * q ** 2.3 * (1 - .4 * k / n)
            sec.append(np.stack([mx(y) + x, y], 1))
    def paint(c):
        X, Y, D = c.X, c.Y, c.D
        wx = X + .004 * fbm(X, Y, 22, seed, 2); wy = Y + .004 * fbm(X, Y, 22, seed + 4, 2)
        dm, tm, _ = polydist(X, Y, [mid]); ds_, ts, _ = polydist(wx, wy, sec)
        blade = sstep(-.004, .012, Y) * sstep(.0, .004, D + .002)
        # tertiary net
        d, i, _ = worley(wx, wy, 1 / (.024 ** 2), seed + 2); cell = d[..., 1] - d[..., 0]
        d2, _, _ = worley(wx, wy, 1 / (.0062 ** 2), seed + 3); cell2 = d2[..., 1] - d2[..., 0]
        dv = np.minimum(ds_ + .0012, dm)
        puff = 1 - np.exp(-(dv / .015) ** 1.15)
        big = .5 + .5 * fbm(X, Y, 16, seed + 9, 2)
        q = 1 - np.exp(-cell / .008); q2 = 1 - np.exp(-cell2 / .0022)
        edge = sstep(0, .016, D)
        vm = np.exp(-(dm / (.0036 * (1.25 - tm))) ** 2); vs = np.exp(-(ds_ / (.0019 * (1.2 - .7 * ts))) ** 2) * blade; vt = np.exp(-(cell / .0011) ** 2) * blade * .5
        if c.side == 'top':
            h = blade * (edge * (.0094 * puff * (.55 + .8 * big) + .0036 * q * puff) + .00022 * q2) - .0004 * vs - .0008 * vm * blade + .0002 * fbm(X, Y, 160, seed, 3)
            col = mix(rgb('3a6a1a'), rgb('659a2c'), np.clip(.22 * puff + .22 * q + .38 * fbm(X, Y, 9, seed, 3) + .22, 0, 1))
            col = mix(col, rgb('86ad3a'), .55 * np.clip(fbm(X, Y, 5, seed + 7, 2), 0, 1))
            col = mix(col, rgb('2c5714'), .22 * np.exp(-(ds_ / .0055) ** 2) * (1 - vs))
            col = mix(col, rgb('86a94c'), np.clip(.30 * vs + .12 * vt, 0, 1)); col = mix(col, rgb('9dbb63'), np.clip(vm * (.8 - .5 * tm), 0, 1))
            col = mix(col, rgb('86a848'), .35 * (1 - sstep(.0002, .0018, D)) * blade)                     # thin lit margin
            br = sstep(.35, .8, fbm(X, Y, 14, seed + 20, 3)) * (1 - sstep(0, .012, D)); col = mix(col, rgb('4a4a1a'), .5 * br)
            rough = .36 + .10 * fbm(X, Y, 30, seed, 3) + .14 * vm + .06 * (1 - q2)
        else:
            h = .0014 * vs + .0022 * vm + .0007 * np.exp(-(cell / .0015) ** 2) + .0002 * q2
            col = mix(rgb('6f8d4c'), rgb('86a263'), np.clip(.5 + .6 * fbm(X, Y, 12, seed, 3), 0, 1)); col = mix(col, rgb('b3c58c'), np.clip(.7 * vs + .3 * vt + vm, 0, 1))
            rough = .62 + 0 * X
        if roast:                 # wilted in the oven: oil-dark, collapsed between the veins, crisp brown rim
            nr = fbm(X, Y, 12, seed + 31, 5, .6); n1 = fbm(X, Y, 60, seed + 33, 3)
            col = mix(col * [.50, .60, .55], rgb('16240c'), .55 * sstep(-.3, .6, nr)); col = mix(col, rgb('5c5a20'), .35 * sstep(.2, .8, fbm(X, Y, 9, seed + 35, 3)))
            e = sstep(.026, .0, D + .014 * nr) * blade; col = mix(col, rgb('4a3312'), .75 * e); col = mix(col, rgb('140d07'), .85 * sstep(.55, 1.0, e + .3 * nr))
            h = h * .8 + blade * (.0040 * nr - .0030 * ridge(fbm(X, Y, 17, seed + 37, 2)) ** 2 + .0006 * n1); rough = np.clip(.24 + .10 * n1 + .35 * sstep(.4, 1, e), .1, 1) + (c.side == 'bot') * .15
        col = mix(rgb('8aa84f') * (1 - .45 * roast) * (1 - .12 * fbm(X, Y, 60, 3)[..., None]), col, sstep(-.006, .014, Y))
        return dict(col=col, rough=rough, h=h)
    th = lambda x, y: .0026 + .0070 * np.exp(-((x - mx(y)) / .006) ** 2) * (1 - .8 * np.clip(y / L, 0, 1))
    return Slab(cont, paint, th=th, mid=spine_mid(kappa, across, twist=twist), ds=ds, rim=.4, rows=1, follow=True, kbot=.5, share=share, xf=xf, margin=.012)

def basil():
    def cross(k, w, amp, f, ph, fold=0., kl=0.):
        # margins roll (k<0 down), wavy edges, V fold along the rib
        def g(x, y):
            kk = np.where(x > 0, k + kl, k - kl)
            xx, zz = arc(x, kk)
            e = (np.abs(x) / w) ** 2
            return xx, zz + fold * (np.sqrt(x * x + .0002) - .0141) + amp * e * np.sin(f * y + ph + (x > 0) * 1.7)
        return g
    a = basil_leaf(.33, .215, 11, lambda y: -1.8 + 9 * np.exp(-((y - .02) / .05) ** 2) - 1.5 * sstep(.2, .33, y), cross(-6.5, .1, .012, 26, .4, .28), asym=.7)
    b = basil_leaf(.285, .175, 23, lambda y: 2.2 + 3 * sstep(.15, .3, y), cross(1.5, .085, .010, 30, 2.0, .62, 2.5), asym=-.8, twist=1.0)
    c = basil_leaf(.375, .235, 37, lambda y: -1.2 - 3 * sstep(.24, .36, y) + 4 * np.exp(-((y - .10) / .05) ** 2), cross(-4.5, .115, .016, 21, 1.1, .12, 3.0), asym=.5, twist=-.9)
    # sprig: three leaves around one stem, reusing the painted leaves with other bends
    s1 = basil_leaf(.33, .215, 11, lambda y: -4.2 + 14 * np.exp(-((y + .01) / .04) ** 2), cross(-5, .1, .010, 26, 1.4, .35), asym=.7, share=a, ds=.0125, xf=euler(.10, .1, .5, 1, (-.012, .015, .012)))
    s2 = basil_leaf(.285, .175, 23, lambda y: -3.0 + 14 * np.exp(-((y + .01) / .04) ** 2), cross(-3, .085, .012, 30, 2.6, .5), asym=-.8, share=b, ds=.0125, xf=euler(.16, -.1, -1.45, .95, (.012, 0, .014)))
    s3 = basil_leaf(.285, .175, 23, lambda y: 1.5 + 5 * np.exp(-((y - .02) / .05) ** 2), cross(6, .085, .010, 30, .6, .8), asym=-.8, share=b, ds=.0125, xf=euler(.30, .15, -.35, .60, (.0, .012, .018)))
    def wilt(x, y):
        xx, zz = arc(x, -7 + 9 * np.sin(y * 13 + .6)); e = np.minimum((np.abs(x) / .085) ** 1.5, 1.5)
        return xx * (1 - .10 * e), zz + .55 * (np.sqrt(x * x + .0002) - .0141) + .024 * e * n2(y * 11, (x > 0) * 3. + x * 6, 1, 6) + .010 * fbm(x, y, 16, 4, 2)
    r1 = basil_leaf(.315, .185, 52, lambda y: -1.5 + 9 * np.sin(y * 17), wilt, asym=.9, twist=1.6, roast=1.)
    bake('basil', {'a': [a], 'b': [b], 'c': [c], 'd': [s1, s2, s3], 'roast_a': [r1]}, ao_dist=.06)

BUILD = {'basil': basil}

# ================================================================= arugula
def arugula_leaf(L, W, seed, kappa, across, lobes=3, share=None, ds=.0088, xf=None, twist=0., pet=.42):
    """y: 0 at petiole base, blade from pet*L to L; terminal lobe large, side lobes swept forward with deep sinuses"""
    rng = np.random.default_rng(seed); yb = pet * L; B = L - yb; pw = .0058
    mx = lambda y: .05 * L * np.sin(np.pi * np.clip(y / L, 0, 1) * 1.4 + seed)
    def half(sg):
        pts = [(pw, 0.), (pw * .8, yb * .7)]
        n = lobes; ends = np.linspace(.02, .60, n + 1)
        for k in range(n):
            y0, y1 = ends[k], ends[k + 1]; dy = y1 - y0; w = W * (.20 + .24 * (k / max(n - 1, 1))) * rng.uniform(.8, 1.2); jit = rng.uniform(-.02, .02)
            pts += [(pw + .004, yb + B * (y0 + jit + .10 * dy)), (w * .55, yb + B * (y0 + jit + .22 * dy)), (w * .98, yb + B * (y0 + jit + .55 * dy)), (w * 1.02, yb + B * (y0 + jit + .82 * dy)), (w * .72, yb + B * (y0 + jit + .92 * dy)), (.009 + .004 * k, yb + B * (y0 + jit + .97 * dy))]
        f = rng.uniform(.92, 1.08)
        pts += [(W * .22, yb + B * .635), (W * .45 * f, yb + B * .69), (W * .50 * f, yb + B * .78), (W * .41, yb + B * .885), (W * .22, yb + B * .965)]
        p = np.array(pts); return np.stack([sg * p[:, 0], p[:, 1]], 1)
    r, l = half(1), half(-1); p = np.vstack([[[0, -.003]], r, [[0, L]], l[::-1]])
    p = spline(resample(p, .010), 700, closed=True); p[:, 0] += mx(p[:, 1]); cont = resample(p, .0028)
    for _ in range(3): cont = (np.roll(cont, 1, 0) + 2 * cont + np.roll(cont, -1, 0)) / 4
    yy = np.linspace(0, L * .985, 160); mid = np.stack([mx(yy), yy], 1); sec = []
    for sg in (1, -1):
        for k in range(lobes + 4):
            y0 = yb + B * (np.linspace(.03, .86, lobes + 4)[k] + (.02 if sg > 0 else 0)); q = np.linspace(0, 1, 30); reach = W * (.30 if k < lobes else .44)
            y = y0 + B * (.10 * q + .05 * q ** 2.4); sec.append(np.stack([mx(y) + sg * reach * q, y], 1))
    def paint(c):
        X, Y, D = c.X, c.Y, c.D; wx = X + .004 * fbm(X, Y, 20, seed, 2); wy = Y + .004 * fbm(X, Y, 20, seed + 4, 2)
        dm, tm, _ = polydist(X, Y, [mid]); dv, ts, _ = polydist(wx, wy, sec); d, _, _ = worley(wx, wy, 1 / .017 ** 2, seed + 2); cell = d[..., 1] - d[..., 0]
        blade = sstep(yb * .8, yb * 1.1, Y); vm = np.exp(-(dm / (.0062 * (1.15 - .85 * tm))) ** 2); vs = np.exp(-(dv / (.0021 * (1.2 - .8 * ts))) ** 2) * blade; vt = np.exp(-(cell / .0013) ** 2) * blade
        n = fbm(X, Y, 10, seed, 4); n1 = fbm(X, Y, 50, seed + 5, 3); fine = fbm(X, Y, 200, seed + 7, 3); puff = 1 - np.exp(-np.minimum(dv, dm) / .010)
        if c.side == 'top':
            col = mix(rgb('3d6a1d'), rgb('6a9a30'), np.clip(.5 + .6 * n + .25 * n1, 0, 1)); col = mix(col, rgb('8fb045'), .45 * sstep(0, .7, fbm(X, Y, 6, seed + 9, 2)))
            h = blade * (.0040 * puff + .0014 * (1 - np.exp(-cell / .005))) + .0030 * vm + .00018 * fine; rough = .42 + .08 * n1
        else:
            col = mix(rgb('7d9c56'), rgb('97b26d'), np.clip(.5 + .7 * n, 0, 1)); h = .0012 * vs + .0026 * vm + .0005 * vt; rough = .6 + 0 * X
        col = mix(col, rgb('a9c16f'), np.clip(.42 * vs + .16 * vt, 0, 1)); col = mix(col, rgb('b9cb8a'), np.clip(vm * 1.05, 0, 1) * (.95 - .45 * tm)); col = mix(col, rgb('a6b56b'), .4 * (1 - sstep(.0004, .003, D)) * blade)
        st = mix(rgb('a9bf77'), rgb('8f5f55'), .45 * sstep(.35, .0, Y / yb) + .12 * n); col = mix(st, col, sstep(yb * .7, yb * 1.05, Y + 4 * (np.abs(X - mx(Y)) - pw) * (np.abs(X - mx(Y)) > pw)))
        return dict(col=col * (1 + .05 * fine[..., None]), rough=rough, h=h)
    th = lambda x, y: .0036 + .0085 * np.exp(-((x - mx(y)) / .0065) ** 2) * (1 - .85 * np.clip(y / L, 0, 1))
    return Slab(cont, paint, th=th, mid=spine_mid(kappa, across, L0=L * .5, twist=twist), ds=ds, rim=.6, rows=1, follow=True, kbot=.42, share=share, xf=xf, margin=.012)

def arugula():
    def cross(k, amp, f, ph, fold):
        def g(x, y):
            xx, zz = arc(x, k * (1 + .5 * np.sin(y * 9 + ph))); e = np.minimum((np.abs(x) / .07) ** 1.6, 1.6)
            return xx, zz + fold * (np.sqrt(x * x + .0002) - .0141) + amp * e * np.sin(f * y + ph + (x > 0) * 2.1)
        return g
    K = lambda a, b, f, p: (lambda y: a + b * np.sin(f * y + p))
    a = arugula_leaf(.56, .190, 4, K(-1.5, 2.4, 9, .5), cross(3, .015, 30, .3, .30), 4, twist=1.4)
    b = arugula_leaf(.47, .165, 9, K(2.6, 3.0, 11, 2.0), cross(-4, .014, 34, 1.2, .2), 3, twist=-1.6, pet=.38)
    c = arugula_leaf(.62, .205, 15, K(-1.7, 2.6, 8, 1.4), cross(3, .017, 27, 2.2, .32), 4, twist=-1.0, pet=.45)
    # loose tangle of the same leaves, for volume
    s = [arugula_leaf(.56, .190, 4, K(-3.6, 3, 9, 2.), cross(-4, .014, 30, 1.3, .3), 4, share=a, ds=.0125, twist=-1.8, xf=euler(.10, .25, .6, .92, (0, 0, .03))),
         arugula_leaf(.47, .165, 9, K(-4.2, 3, 11, .6), cross(5, .013, 34, .2, .4), 3, share=b, ds=.0125, twist=1.7, pet=.38, xf=euler(-.12, .3, 2.5, 1, (.03, -.02, .055))),
         arugula_leaf(.47, .165, 9, K(-3.0, 4, 10, 2.6), cross(-6, .013, 34, 2.2, .3), 3, share=b, ds=.0125, twist=-1.2, pet=.38, xf=euler(.15, -.3, 4.4, .85, (-.03, .02, .075)))]
    bake('arugula', {'a': [a], 'b': [b], 'c': [c], 'd': s}, ao_dist=.06)

BUILD['arugula'] = arugula
