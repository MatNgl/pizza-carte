"""Brace Viva - the three baked pizza bases (margherita, rosso, bianco), fully procedural and seeded.

  /home/user/bl/venv/bin/python blender/base.py                 # rebuild all three at 2048
  /home/user/bl/venv/bin/python blender/base.py rosso --n 1024  # quick look

Every layer (dough blisters, char, sauce pulp, melted cheese, oil) is a mask authored on the unrolled
surface; geometry, colour, roughness and normals are all driven by the same masks."""
import sys, os, time, subprocess, argparse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base_lib import *

SRC = os.environ.get('BASE_SRC', '/home/user/bl/base/src')
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public/models/base')
Y0 = .032

CONF = {
    'margherita': dict(seed=11, bake=2.2, toast=.02, char=1.0),
    'rosso':      dict(seed=27, bake=5.0, toast=.06, char=1.1),
    'bianco':     dict(seed=43, bake=0.6, toast=-.02, char=.9),
}


def make_surface(N, seed):
    rng = np.random.default_rng([seed, 1])
    def knots(th):
        Ro = .984 + .014 * ring_noise(rng, th, 2, 5, .8) + .006 * ring_noise(rng, th, 6, 16, .6)
        w = .205 + .016 * ring_noise(rng, th, 1, 6, .7) + .006 * ring_noise(rng, th, 7, 14, .5)
        H = .143 + .013 * ring_noise(rng, th, 1, 5, .5) + .008 * ring_noise(rng, th, 6, 15, .5)
        Ro = np.clip(Ro, .965, 1.03); H = np.clip(H, .118, .172)
        Ri = Ro - w
        o = np.ones_like(th); h = H - Y0
        lean = .04 * ring_noise(rng, th, 2, 9, .5)
        pts = [(0 * o, Y0 * o), (.35 * o, Y0 * o), (Ri - .10, Y0 * o), (Ri - .03, Y0 + .002 * o), (Ri + .022, Y0 + .33 * h),
               (Ri + (.30 + lean) * w, Y0 + .84 * h), (Ri + (.56 + lean) * w, H), (Ri + .85 * w, .80 * H), (Ro, .46 * H),
               (Ro - .014, .17 * H), (Ro - .06, 0 * o), (Ro - .14, 0 * o)]
        return np.array([p[0] for p in pts]), np.array([p[1] for p in pts])
    return Surface(N, knots, 3, 10)


class Blisters:
    """Smooth-max accumulation of irregular air blisters; keeps a per-blister normalised distance and char."""
    def __init__(self, S, warp_n, fine_n):
        self.S, self.w, self.f = S, warp_n, fine_n
        self.h = np.zeros((S.N, S.N), F); self.char = np.zeros_like(self.h); self.cap = np.zeros_like(self.h)

    def add(self, x, z, R, h, rng, char=0., k=.35, power=.8, crater=0., size=.62, soft=False):
        S = self.S; N = S.N
        ang, el = rng.uniform(0, np.pi), rng.uniform(.72, 1.0)
        c, r = (x / S.dom + .5) * N, (z / S.dom + .5) * N
        w = R * 1.5 / S.px + 2
        c0, c1, r0, r1 = [int(np.clip(v, 0, N)) for v in (c - w, c + w + 1, r - w, r + w + 1)]
        if c1 <= c0 or r1 <= r0: return
        sl = (slice(r0, r1), slice(c0, c1))
        dx, dz = S.X[sl] - x, S.Z[sl] - z
        a, b = (dx * np.cos(ang) + dz * np.sin(ang)) / R, (-dx * np.sin(ang) + dz * np.cos(ang)) / (R * el)
        d = np.sqrt(a * a + b * b) * (1 + .16 * self.w[sl])
        cap = np.clip(1 - d * d, 0, 1) ** power
        if crater:
            cap = cap * (1 - crater * np.clip(1 - (d / .7) ** 2, 0, 1))
        self.h[sl] = (self.h[sl] ** 4 + (cap * h) ** 4) ** .25          # zero-safe smooth union
        self.cap[sl] = np.maximum(self.cap[sl], cap)
        if char > 0:
            if soft: q = char * smooth(.02, .85, cap * (1 + .10 * self.f[sl]) + .10 * self.w[sl] * (cap > 0))
            else: q = char * smooth(size * 1.25, size * .45, d + .22 * self.f[sl])
            self.char[sl] = np.maximum(self.char[sl], q)


# The crust is approved by the client: keep this function, the seeds and the call order untouched.
def crust(S, nz, rng, cf):
    px = S.px; e = S.e; g = lambda a, s: blur(a, s / px)
    n_mid, n_fine, n_big = nz(.10, .03, .6), nz(.03, .008, .4), nz(.34, .16, .5)
    cl = nz(.42, .2, .3)
    cx = lambda x, z: cl[np.clip(((z / S.dom + .5) * S.N).astype(int), 0, S.N - 1), np.clip(((x / S.dom + .5) * S.N).astype(int), 0, S.N - 1)]
    B = Blisters(S, n_mid, n_fine)
    tb = cf['bake']
    hot = lambda a: .5 + .5 * np.cos(a - tb)
    Ec = float((S.S_end - S.S_in).mean())
    def scatter(n, e0, e1, R0, R1, hr, cprob, cpow, clust, crater=0., k=.35):
        m = 0; tries = 0
        while m < n and tries < n * 30:
            tries += 1
            a = rng.uniform(0, 2 * np.pi); ee = rng.uniform(e0, e1)
            x, z = S.at(a, ee)
            c = float(cx(np.array(x), np.array(z)))
            if rng.random() > np.clip(.5 + clust * c + .2 * (hot(a) - .5), .03, 1): continue
            R = R0 * (R1 / R0) ** (rng.random() ** 1.5)
            top = np.exp(-((ee - .17) / .11) ** 2)
            p = cprob * (.35 + .9 * hot(a)) * (.25 + top) * (1 + .7 * c) * cf['char']
            ch = rng.random() ** cpow if rng.random() < p else 0
            B.add(float(x), float(z), R, R * rng.uniform(*hr), rng, ch, crater=crater if rng.random() < .15 else 0, k=k, size=rng.uniform(.4, .85))
            m += 1
    scatter(52, .04, Ec - .10, .038, .090, (.28, .48), .5, .6, .25)
    scatter(210, .02, Ec - .06, .013, .036, (.28, .52), .55, .5, .5, .5)
    scatter(650, .01, Ec - .05, .0045, .012, (.25, .5), .42, .6, .9, .4)
    # crinkled skin: ridged, finer in the recesses
    ridge = 1 - np.abs(nz(.055, .018, .5)) ; ridge = g(ridge, .0015)
    ridge2 = 1 - np.abs(nz(.020, .007, .3))
    grain = nz(.009, .003, .2)
    recess = 1 - np.clip(B.cap * 1.6, 0, 1)
    d = n_big * .0095 + n_mid * .0016 + B.h + (ridge * .0020 + ridge2 * .0007) * (.25 + .75 * recess) * (1 + .5 * n_mid).clip(.2, 2) + grain * .00032
    # shallow tears where the skin split while springing
    tear_n = nz(.22, .06, .8); tear = smooth(.07, .0, np.abs(tear_n)) * smooth(.9, 1.7, nz(.3, .15)) * smooth(.05, .12, e) * smooth(Ec - .08, Ec - .16, e)
    d -= tear * .006
    prom = d - g(d, .035); prom2 = d - g(d, .008)
    prom = prom / (prom[S.inside & (e > .03)].std() + 1e-9); prom2 = prom2 / (prom2[S.inside & (e > .03)].std() + 1e-9)
    up = S.N0[..., 1]
    ang = S.th
    T = .375 + cf['toast'] + .115 * np.clip(prom, -1.5, 2) + .035 * np.clip(prom2, -2, 2) + .13 * (hot(ang) - .5) * 2 + .10 * np.clip(up, -.3, 1) \
        + .055 * nz(.24, .08, .8) + .035 * nz(.05, .012, .6)
    T -= .22 * smooth(.07, -.01, e) + .12 * smooth(Ec - .16, Ec - .04, e) + .2 * tear
    col = ramp(T, [(0, '#ecd8ad'), (.2, '#e5c68c'), (.36, '#d8a65e'), (.5, '#c98d45'), (.64, '#a9672b'), (.8, '#7b4319'), (1, '#4a240d')])
    # leopard char: soft brown halo, hard black heart, plus free specks
    sp = nz(.035, .012, .3); spk = smooth(2.0, 2.5, sp + .55 * cl + .4 * (hot(ang) - .5) + .3 * (np.exp(-((e - .17) / .10) ** 2) * 2 - 1)) * smooth(.03, .08, e)
    char = np.maximum(B.char, spk * .8)
    char = np.clip(char * (1 + .16 * nz(.012, .004, .2)), 0, 1.1)
    halo = np.clip(g(char, .008) * 1.0 + g(char, .02) * .9, 0, 1)
    col = tint(col, '#8d4f1f', np.clip(halo * 1.05, 0, .85))
    col = tint(col, '#4b2410', smooth(.18, .5, char))
    col = tint(col, '#1b110c', smooth(.42, .72, char) * .95)
    ash = smooth(.8, 1.0, char) * smooth(.2, 1.2, nz(.018, .006))
    col = tint(col, '#4a4039', ash * .5)
    # flour: caught in recesses and on the flanks
    fl = nz(.16, .05, .7) + .55 * nz(.018, .004, .2) - .45 * np.clip(prom, -1.5, 1.5) + .9 * smooth(Ec - .22, Ec - .05, e) - .9 * smooth(.10, .02, e) - .35
    flour = smooth(.2, 1.5, fl) * smooth(-.01, .03, e)
    fleck = smooth(2.1, 2.7, nz(.011, .004, .1)) * smooth(.02, .05, e)
    flour = np.clip(flour * .42 + fleck * .5, 0, .8) * (1 - .5 * smooth(.3, .7, char))
    col = tint(col, '#f1e3c4', flour)
    rough = .66 + .22 * flour + .05 * nz(.03, .01) * .5 - .05 * smooth(.4, .8, T) + .08 * smooth(.4, .8, char)
    satin = smooth(.4, 1.3, nz(.2, .09)) * smooth(.22, .06, e)
    rough = rough - .24 * satin * (1 - flour)
    d = d + grain * .00025 * flour
    return d, col, rough, dict(char=char, prom=prom, Ec=Ec, T=T, blist=B)


def blobs(S, nz, items, k=.028, wa=.022, wb=.007):
    """warped smooth-union of discs -> signed distance (negative inside), units."""
    x = S.X + wa * nz(.22, .10, .4) + wb * nz(.06, .025, .4)
    z = S.Z + wa * nz(.22, .10, .4) + wb * nz(.06, .025, .4)
    acc = np.full(S.X.shape, 1e-12, F)
    for bx, bz, R, el, an in items:
        c, s = np.cos(an), np.sin(an)
        a = (x - bx) * c + (z - bz) * s; b = (-(x - bx) * s + (z - bz) * c)
        d = np.sqrt((a / el) ** 2 + (b * el) ** 2) - R
        acc += np.exp(np.clip(-d / k, -30, 18))
    return -k * np.log(acc)


def melt(S, nz, rng, inner, cover, n, spacing, R=(.030, .080), neck=(.007, .022), k=.018, wa=.024, wb=.006):
    """one melted network: puddles tied to their neighbours by arms and thin strands. cover = share of the sauce hidden."""
    pts = np.array(poisson(rng, n, .80, spacing)); r = rng.uniform(*R, len(pts))
    x = S.X + wa * nz(.22, .10, .4) + wb * nz(.06, .025, .4); z = S.Z + wa * nz(.22, .10, .4) + wb * nz(.06, .025, .4)
    q = 2 if S.N >= 1024 else 1
    x, z = x[::q, ::q], z[::q, ::q]; acc = np.full(x.shape, 1e-12, F)
    def put(ax, az, bx, bz, ra, rm, rb):
        ux, uz = bx - ax, bz - az; L2 = ux * ux + uz * uz + 1e-9
        t = np.clip(((x - ax) * ux + (z - az) * uz) / L2, 0, 1); rr = rm + (np.where(t < .5, ra, rb) - rm) * np.abs(2 * t - 1) ** 2.2
        d = np.hypot(x - ax - t * ux, z - az - t * uz) - rr
        np.add(acc, np.exp(np.clip(-d / k, -30, 14)), out=acc)
    seen = set()
    for i, p_ in enumerate(pts):
        o = np.argsort(((pts - p_) ** 2).sum(1))[1:5]
        for m_, j in enumerate(o):
            key = (min(i, j), max(i, j))
            if key in seen or rng.random() > (.95, .75, .5, .3)[m_]: continue
            seen.add(key); put(*p_, *pts[j], r[i], rng.uniform(*neck), r[j])
        ang = rng.uniform(0, 3.14); e_ = r[i] * rng.uniform(0, .7); put(p_[0] - e_ * np.cos(ang), p_[1] - e_ * np.sin(ang), p_[0] + e_ * np.cos(ang), p_[1] + e_ * np.sin(ang), r[i], r[i], r[i])
    sd = -k * np.log(acc)
    if q > 1: sd = ndi.zoom(sd, q, order=1, grid_mode=True, mode='nearest')
    zone = S.e < -.012; a, b = sd[zone], np.broadcast_to(inner, sd.shape)[zone]; lo, hi = -.2, .2
    for _ in range(24):                                    # offset giving the asked share once cut at the sauce line
        q_ = (lo + hi) / 2; lo, hi = (q_, hi) if (np.maximum(a - q_, b) < 0).mean() < cover else (lo, q_)
    return np.maximum(sd - q_, inner)


def poisson(rng, n, rad, rmin, tries=4000):
    pts = []
    for _ in range(tries):
        if len(pts) >= n: break
        a, r = rng.uniform(0, 2 * np.pi), rad * np.sqrt(rng.random())
        p = (r * np.cos(a), r * np.sin(a))
        if all((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 > rmin ** 2 for q in pts): pts.append(p)
    return pts


def sauce_layer(S, nz, rng, cover=1.0):
    """crushed tomato: pulp chunks standing in a self-levelled glossy juice."""
    g = lambda a, s: blur(a, s / S.px); e = S.e
    edge = e - .004 - .016 * nz(.30, .12, .5) - .0065 * nz(.06, .02, .4)
    mask = smooth(.003, -.004, edge)
    fill = np.sqrt(np.clip(-edge / .035, 0, 1))
    a, b, c = nz(.15, .07, .5), nz(.062, .024, .7), nz(.017, .007, .3)
    q = .55 * a + .75 * b
    chunk = smooth(.0, .95, q) * (1 + .22 * b) + .07 * c * smooth(.0, .6, q)
    pulp_h = .0085 * chunk
    juice = .0036 + .0006 * a
    k = .0016
    h = smax(pulp_h, juice, k)
    wet = smooth(.0012, -.0004, pulp_h - juice)          # 1 in juice, 0 on pulp
    h = h + (1 - wet) * (.00030 * c + .0002 * nz(.008, .0035, .1)) + wet * (.00028 * nz(.030, .012, .4) + .00010 * nz(.010, .004, .2))
    # meniscus-thin film near the crust
    H = (h + .0035) * fill
    shade = nz(.18, .05, .7)
    col = ramp(.5 + .22 * shade + .07 * c * (1 - wet) + .10 * b * (1 - wet), [(0, '#74130a'), (.3, '#94200c'), (.55, '#ae3210'), (.8, '#c04a19'), (1, '#cd6526')])
    deep = ramp(.5 + .22 * shade, [(0, '#600d06'), (.5, '#82190a'), (1, '#a0300f')])
    col = mix(col, deep, (wet * .75)[..., None])
    # strands and skins of tomato
    skin = smooth(.12, .0, np.abs(nz(.12, .04, .6))) * smooth(.7, 1.4, nz(.16, .08))
    col = tint(col, '#7a0f07', skin * .5); H = H + skin * .0012 * fill
    # orange oil sitting on the juice, along the pulp
    oil = smooth(.35, 1.2, nz(.15, .05, .5) + .35 * wet) * wet
    col = tint(col, '#cf5a14', oil * .42)
    rough = mix(.34 + .06 * c, .20 + .05 * shade, wet) - .04 * oil
    # caramelised, concentrated border
    rim = smooth(.050, .004, -edge) * smooth(-.6, .8, nz(.14, .05) + .35)
    col = tint(col, '#5e1606', rim * .62); rough = rough + .10 * rim
    # seeds
    n = int(150 * cover)
    pts = poisson(rng, n, .80, .035)
    seeds = np.zeros_like(H); gel = np.zeros_like(H); N = S.N
    for x, z in pts:
        a_ = rng.uniform(0, 6.283); L = rng.uniform(.0085, .0115)
        ci, ri = (x / S.dom + .5) * N, (z / S.dom + .5) * N; w = L * 3 / S.px + 2
        sl = (slice(max(0, int(ri - w)), int(ri + w) + 1), slice(max(0, int(ci - w)), int(ci + w) + 1))
        dx, dz = S.X[sl] - x, S.Z[sl] - z
        u, v = (dx * np.cos(a_) + dz * np.sin(a_)) / L, (-dx * np.sin(a_) + dz * np.cos(a_)) / L
        r = np.sqrt(u * u + (v * (1.45 + .35 * u)) ** 2)
        s_ = np.sqrt(np.clip(1 - r * r, 0, 1)) * rng.uniform(.55, 1)
        seeds[sl] = np.maximum(seeds[sl], s_); gel[sl] = np.maximum(gel[sl], np.clip(1 - (r / 2.1) ** 2, 0, 1))
    ins = smooth(-.02, -.05, edge); seeds *= ins; gel *= ins
    H = H + .0020 * seeds + .0012 * gel
    col = tint(col, '#c8501a', gel * .35); col = tint(col, '#dca45a', smooth(.15, .6, seeds) * .85)
    rough = np.where(gel > .05, mix(rough, .14, np.minimum(1, gel * 2)), rough)
    # stain climbing on the dough beyond the sauce line
    st = smooth(.030, -.002, edge + .012 * nz(.07, .02, .4)) * (1 - mask) * smooth(-1.0, .9, nz(.2, .06) + .1)
    smear = smooth(.9, 1.35, nz(.13, .045, .6)) * smooth(.085, .02, edge) * (1 - mask)
    return dict(H=H, col=col, rough=rough, mask=mask, stain=np.clip(st * .75 + smear * .7, 0, .9), edge=edge, wet=wet)


def cheese_layer(S, nz, rng, sd, thick, ew, brown, n_bub, tone='mozza', stain_c='#e8a045'):
    """melted cheese: rounded thick lip, lumpy flow, bubbles, browned blisters, oily film."""
    g = lambda a, s: blur(a, s / S.px)
    n = nz(.035, .012, .4); fine = nz(.010, .004, .2)
    sd = sd + .0012 * n
    mask = smooth(.0009, -.0016, sd)
    veil = smooth(.016, .0, sd + .007 * nz(.05, .02, .4)) * (.35 + .25 * nz(.12, .05, .5)).clip(0, 1) * (1 - mask)
    tt = np.clip(-sd / ew, 0, 1)
    prof = np.sqrt(np.clip(1 - (1 - tt) ** 2, 0, 1))
    big, mid = nz(.16, .08, .5), nz(.07, .03, .5)
    flow = nz(.05, .02, .3)
    body = thick * prof * (1 + .20 * big + .10 * mid)
    B = Blisters(S, n, fine)
    cl = nz(.34, .15, .3)
    NN = S.N
    D = Blisters(S, n, fine); domes(S, D, rng, cl, int(95 * brown), lambda i, j: sd[i, j] < -.022)
    placed = 0
    for _ in range(n_bub * 12):
        if placed >= n_bub: break
        a, r = rng.uniform(0, 6.283), .81 * np.sqrt(rng.random())
        x, z = r * np.cos(a), r * np.sin(a)
        i, j = int((z / S.dom + .5) * NN), int((x / S.dom + .5) * NN)
        if sd[i, j] > -.012: continue
        c = cl[i, j]
        if rng.random() > .45 + .4 * c: continue
        R = .0045 * (6.5 ** (rng.random() ** 1.9))
        pb = np.clip(brown * (.5 + .55 * c), 0, 1)
        ch = rng.uniform(.25, 1) if rng.random() < pb else 0
        cr = rng.uniform(.5, 1.0) if rng.random() < .3 else 0
        B.add(x, z, R, R * rng.uniform(.14, .32), rng, ch, crater=cr, size=rng.uniform(.6, 1.05)); placed += 1
    H = body + (D.h + B.h * (D.h < .001) + .0011 * mid * tt + .00035 * n * tt + .00008 * fine) * smooth(0, .4, tt)
    prom = H - g(H, .02)
    thin = 1 - smooth(.04, .42, tt + .05 * big)          # only the lip takes the tomato
    if tone == 'milk':
        col = ramp(.54 + .24 * nz(.20, .06, .7) + .06 * n, [(0, '#f3e3bc'), (.3, '#f8ebcb'), (.6, '#faf0d7'), (1, '#fdf6e6')])
    elif tone == 'mozza':
        col = ramp(.52 + .24 * nz(.20, .06, .7) + .06 * n, [(0, '#f0dcae'), (.3, '#f6e7c2'), (.6, '#f9eed2'), (1, '#fcf5e2')])
    else:
        col = ramp(.5 + .20 * nz(.12, .04, .6) + .10 * n, [(0, '#efdbb0'), (.35, '#f4e6c6'), (.7, '#f8eed8'), (1, '#fbf5e6')])
    white = smooth(.5, 1.4, nz(.17, .06, .5)) * tt; col = tint(col, '#fcf3dc', white * .65)
    col = tint(col, stain_c, np.clip(thin, 0, 1) * .55)
    # gratin: blisters + broad golden zones
    zone = smooth(.1, 1.7, cl + .5 * nz(.06, .02, .4) + 40 * prom) * brown
    gold = np.clip(zone * .42 * (1 - .8 * white) + 1.3 * g(B.char, .010) + 1.0 * g(B.char, .028), 0, 1) * smooth(.05, .5, tt)
    col = tint(col, '#f0cc74', smooth(.0, .5, gold) * .55); col = tint(col, '#dc9c38', smooth(.3, 1, gold) * .8)
    br = np.clip(B.char + .28 * zone * n * smooth(.3, 1, zone), 0, 1) * smooth(.1, .6, tt)
    col = tint(col, '#a55c22', smooth(.18, .75, .6 * br + .5 * g(br, .004)) * .85)
    col = tint(col, '#4d230e', smooth(.66, .98, br) * .85)
    col = dome_colour(col, D.char, g, '#e0a02c'); br = np.maximum(br, D.char * .4)
    film = smooth(-.8, 1.2, nz(.16, .06, .5))
    rough = mix(.40, .22, film) + .10 * smooth(.3, .8, br) + .03 * n - .12 * smooth(.1, .5, D.char)
    return dict(H=H, col=col, rough=rough, mask=mask, tt=tt, br=br, cl=cl, veil=veil)


def domes(S, D, rng, cl, n, ok, R=(.0075, .036), bake=(.25, 1.0), h=(.42, .62)):
    """raised steam blisters of the cheese skin, in clusters; browning follows the dome."""
    k = 0; NN = S.N
    for _ in range(n * 30):
        if k >= n: break
        a, r = rng.uniform(0, 6.283), .84 * np.sqrt(rng.random()); x, z = r * np.cos(a), r * np.sin(a)
        i, j = int((z / S.dom + .5) * NN), int((x / S.dom + .5) * NN)
        if not ok(i, j) or rng.random() > np.clip(.30 + .45 * cl[i, j], .03, 1): continue
        for q in range(rng.integers(1, 4)):
            rr = R[0] * (R[1] / R[0]) ** (rng.random() ** 1.6)
            xx, zz = x + rng.normal(0, .022) * (q > 0), z + rng.normal(0, .022) * (q > 0)
            D.add(xx, zz, rr, min(rr * rng.uniform(*h), .011), rng, np.clip(rng.uniform(*bake) * (.75 + .25 * rr / R[1]), 0, 1), power=.7, soft=True); k += 1


def dome_colour(col, v, g, first='#dd9130'):
    """butter -> gold -> amber -> mahogany, a glossy skin rather than soot."""
    col = tint(col, '#e9b045' if first == '#dd9130' else '#edbc40', np.clip(1.3 * g(v, .010) + 1.6 * g(v, .026), 0, 1) * .85)
    c = ramp(v, [(0, '#e9b045'), (.25, first), (.45, '#c4661f' if first == '#dd9130' else '#c8701f'), (.65, '#9c3f16'), (.85, '#6b2410'), (1, '#43150b')])
    return mix(col, c, smooth(.05, .42, v)[..., None])


def molten_layer(S, nz, rng):
    """four-cheese style: one continuous molten sheet, butter yellow, thick flow, amber blisters, climbing on the crust."""
    g = lambda a, s: blur(a, s / S.px); e = S.e
    edge = e - .002 - .015 * nz(.30, .12, .5) - .006 * nz(.06, .02, .4)           # approved line, first draws of the layer
    mask = smooth(.003, -.004, edge); fill = np.sqrt(np.clip(-edge / .035, 0, 1))
    n, fine, mid, big = nz(.035, .012, .4), nz(.010, .004, .2), nz(.10, .05, .6), nz(.22, .11, .6)
    items = [(x, z, rng.uniform(.035, .10), rng.uniform(.8, 1.25), rng.uniform(0, 3.1)) for x, z in poisson(rng, 70, .80, .13)]
    sd = blobs(S, nz, items, k=.024, wa=.030, wb=.008)
    pr = smooth(.022, -.040, sd)
    flow = 1 - np.abs(nz(.16, .07, .8)); flow = g(flow, .009)       # soft folds, no crumbs
    pool = smooth(.3, 1.3, nz(.24, .10, .5) - .8 * pr)                 # low, flat, yellow fat
    h = .0062 + .0095 * pr + .0024 * big * (1 - pool) + (.0016 * mid + .0020 * flow + .00012 * n) * (1 - .85 * pool) + .00004 * fine
    cl = nz(.36, .15, .3)
    D = Blisters(S, n, fine)
    ok = lambda i, j: edge[i, j] < -.015
    domes(S, D, rng, cl, 330, ok, bake=(.2, .95))
    domes(S, D, rng, cl, 420, ok, R=(.003, .010), bake=(.1, .55))
    for _ in range(17):                                                # big dark ones by the crust
        a = rng.uniform(0, 6.283); x, z = S.at(a, rng.uniform(-.13, -.045)); r = rng.uniform(.022, .040)
        D.add(float(x), float(z), r, min(r * .5, .012), rng, rng.uniform(.8, 1.05), power=.65, soft=True)
    H = np.maximum(h, .003) * fill + D.h * fill
    col = ramp(.50 - .25 * pr + .26 * nz(.24, .06, .8) + .05 * n + .19 * pool, [(0, '#fbefc9'), (.25, '#f7e09c'), (.5, '#f0cc6c'), (.75, '#e8b748'), (1, '#dba02f')])
    white = smooth(.7, 1.6, nz(.15, .05, .6)) * (1 - pool); col = tint(col, '#fbefc8', white * .55)
    low = np.clip((g(H, .016) - H) / .004, 0, 1); col = tint(col, '#d99a32', low * .45)
    zone = smooth(.2, 1.9, cl + .6 * nz(.07, .02, .5) + .5 * (1 - pool)); col = tint(col, '#ecba3e', zone * .6); col = tint(col, '#cd8a2c', smooth(.55, 1, zone) * smooth(-.2, 1.2, mid) * .5)
    up = 0.6 * smooth(-.05, -.005, edge + .006 * n) * smooth(-1.2, .6, nz(.09, .03, .5)); col = tint(col, '#cf8432', up * .75); col = tint(col, '#8a3b14', up * smooth(.4, 1.3, n + .5 * mid) * .7)
    col = dome_colour(col, D.char, g, '#e0a02c')
    rough = .37 - .13 * pool + .05 * n + .05 * white - .13 * smooth(.1, .5, D.char) + .06 * up
    return dict(H=H, col=col, rough=np.clip(rough, .10, .7), mask=mask, tt=np.clip(-edge / .02, 0, 1))


def oregano(S, rng, n):
    h = np.zeros((S.N, S.N), F); m = np.zeros_like(h); v = np.zeros_like(h); N = S.N
    for _ in range(n):
        a, r = rng.uniform(0, 6.283), .82 * np.sqrt(rng.random()); x, z = r * np.cos(a), r * np.sin(a)
        L = rng.uniform(.0045, .0135); W = L * rng.uniform(.22, .55); an = rng.uniform(0, 3.14); bend = rng.normal(0, .35)
        c, q, w = (x / S.dom + .5) * N, (z / S.dom + .5) * N, L * 1.4 / S.px + 2
        sl = (slice(int(q - w), int(q + w) + 1), slice(int(c - w), int(c + w) + 1)); dx, dz = S.X[sl] - x, S.Z[sl] - z
        s = (dx * np.cos(an) + dz * np.sin(an)) / L; t = (-dx * np.sin(an) + dz * np.cos(an)) / W - bend * s * s
        k = smooth(1.05, .8, np.sqrt(s * s + t * t) + .12 * np.sin(9 * s + a)); b = k > m[sl]
        h[sl] = np.where(b, k * (.0016 + .0006 * t), h[sl]); v[sl] = np.where(b, rng.random() - .15 * np.abs(t), v[sl]); m[sl] = np.maximum(m[sl], k)
    return h, m, ramp(v, [(0, '#2e2b14'), (.4, '#4d4a21'), (.75, '#6f6a33'), (1, '#8d8247')])


def oil_drops(S, nz, rng, n, where, R=(.004, .019)):
    h = np.zeros((S.N, S.N), F); m = np.zeros_like(h); NN = S.N
    w_n = nz(.05, .02, .3)
    k = 0
    for _ in range(n * 15):
        if k >= n: break
        a, r = rng.uniform(0, 6.283), .78 * np.sqrt(rng.random()); x, z = r * np.cos(a), r * np.sin(a)
        i, j = int((z / S.dom + .5) * NN), int((x / S.dom + .5) * NN)
        if rng.random() > where[i, j]: continue
        rr = R[0] * (R[1] / R[0]) ** (rng.random() ** 1.7); w = rr * 1.4 / S.px + 2
        sl = (slice(max(0, int(i - w)), int(i + w) + 1), slice(max(0, int(j - w)), int(j + w) + 1))
        el, an = rng.uniform(.8, 1), rng.uniform(0, 3.14)
        dx, dz = S.X[sl] - x, S.Z[sl] - z
        d = np.hypot((dx * np.cos(an) + dz * np.sin(an)) / rr, (-dx * np.sin(an) + dz * np.cos(an)) / (rr * el)) * (1 + .09 * w_n[sl])
        h[sl] = np.maximum(h[sl], rr * .16 * np.sqrt(np.clip(1 - d * d, 0, 1))); m[sl] = np.maximum(m[sl], smooth(1.03, .93, d)); k += 1
    return h, m


def underside(N, S, nz, rng, cf):
    """small island: floury base with oven-floor leopard spots. Same frequency content, painted in 2D."""
    g = (np.arange(N) + .5) / N
    V, U = np.meshgrid(g, g, indexing='ij')
    q = np.hypot(U - UNDER_C, V - UNDER_C) / UNDER_R
    m = q < 1.12
    s = 12.                                    # texture is ~13x coarser there
    a = nz(.050, .012, .5); b = nz(.012, .004, .4)
    T = .30 + .10 * a + .16 * smooth(.6, 1, q)
    col = ramp(T, [(0, '#efe0bf'), (.3, '#e2c08a'), (.6, '#b97a3c'), (1, '#5a2d12')])
    ch = smooth(.9, 1.5, b + .5 * a); col = tint(col, '#6e3a18', np.clip(ch * 1.2, 0, 1) * .8); col = tint(col, '#1e130d', smooth(1.4, 2.1, b + .5 * a) * .9)
    return m, col, .85 + 0 * q


def build(name, N, ao_spp, fast):
    cf = CONF[name]; t0 = time.time()
    S = make_surface(N, cf['seed']); nz = Noise(N, S.dom, cf['seed']); rng = np.random.default_rng([cf['seed'], 2])
    g = lambda a, s: blur(a, s / S.px); e = S.e
    d, col, rough, C = crust(S, nz, rng, cf)
    # crust relief fades into the flat floor
    d = d * smooth(-.03, .035, e) + (nz(.12, .05) * .0012) * smooth(.03, -.03, e)
    log = lambda s: print(f'[{name}] {s} {time.time() - t0:.1f}s', flush=True)
    log('crust')

    if name in ('margherita', 'rosso'):
        A = sauce_layer(S, nz, rng)
        col = tint(col, '#b5461a', A['stain'] * .8); rough = rough - .25 * A['stain']
        d = d + A['H'] * A['mask']
        col = mix(col, A['col'], A['mask'][..., None]); rough = mix(rough, A['rough'], A['mask'])
    if name == 'margherita':
        sd = melt(S, nz, rng, e + .012 + .012 * nz(.16, .07), .70, 85, .13, R=(.036, .092), neck=(.010, .028), k=.023, wa=.022, wb=.003)
        ch = cheese_layer(S, nz, rng, sd, .0100, .024, .62, 520, tone='milk')
        where = .35 * A['mask'] + .1
    if name == 'rosso':
        sd = melt(S, nz, rng, e + .014 + .012 * nz(.16, .07), .70, 90, .13, R=(.034, .088), neck=(.010, .028), k=.021, wb=.004)
        ch = cheese_layer(S, nz, rng, sd, .0130, .028, 1.0, 900)
        where = .2 + .3 * ch['mask']
    if name == 'bianco':
        ch = molten_layer(S, nz, rng); where = .6 * ch['mask']
    zc = e < -.012; log(f"toppings, cheese share {(ch['mask'][zc] > .5).mean():.2f}")
    # cheese smooths what is under it, then sits on it
    m = ch['mask']
    under = g(d, .012); d = mix(d, under, m * smooth(0, .5, ch['tt'])) + ch['H'] * m
    if name == 'rosso' or name == 'margherita':
        col = tint(col, '#e0922f', ch['veil'] * smooth(0, -.02, e)); rough = rough + .06 * ch['veil']
    contact = g(m, .006) * (1 - m)
    col = col * (1 - (.12 if name == 'bianco' else .28) * contact[..., None]); col = mix(col, ch['col'], m[..., None]); rough = mix(rough, ch['rough'], m)
    oh, om = oil_drops(S, nz, rng, {'margherita': 260, 'rosso': 330, 'bianco': 240}[name], where * smooth(-.02, -.05, e))
    d = d + oh
    oc = '#e0a040' if name != 'bianco' else '#e6bc62'
    col = mix(col, col * lin(oc) * 1.45, (om * (.55 - .43 * m))[..., None]); rough = mix(rough, .07, om)

    if name != 'margherita':
        gh, gm, gc = oregano(S, rng, 190); gm = gm * smooth(-.004, -.025, e); d = d + gh * gm; col = mix(col, gc, gm[..., None]); rough = mix(rough, .75, gm)
    P = S.P0 + S.N0 * d[..., None]
    P[..., 1] = np.maximum(P[..., 1], 0)
    Nhi = grid_normal(P)
    log('displaced')
    # cavity shading keeps creases readable under flat light
    cav = np.clip((d - g(d, .010)) / .004, -1, 1); cav2 = np.clip((d - g(d, .03)) / .012, -1, 1)
    col = np.clip(col * (1 + .10 * cav + .10 * cav2)[..., None], 0, 1)

    ao = np.ones((N, N), F) if ao_spp == 0 else bake_ao(P, S.t <= 1.02, size=768, samples=ao_spp, stride=max(1, N // 700), ground=-.003)
    log('ao')
    # mesh
    e_t = float(((S.S_in - .05) / S.S_end).mean())
    fl = np.linspace(0, e_t, 28 if not fast else 28)
    rings = [(0, 1), (fl[1], 24), (fl[2], 48), (fl[3], 96)] + [(t, 96 if i < 3 else 192) for i, t in enumerate(fl[4:])]
    rings += [(t, 384) for t in np.linspace(e_t, 1, 38)[1:]]
    sig = lambda t, seg: .35 * (e_t / 28 if seg < 384 else .42 / 38) / S.px
    pos, nr, uv, idx = radial_mesh(P, rings, S.r_end, sigma=sig)
    pos[:, 1] = np.maximum(pos[:, 1], 0)
    nm, hit = tangent_normals(Nhi, pos, nr, uv, idx, N)
    um, uc, ur = underside(N, S, nz, rng, cf)
    out = ~S.inside
    # underside island
    ua = 1 - .0 * uc[..., 0]
    col = np.where(um[..., None], uc, col); rough = np.where(um, ur, rough); ao = np.where(um, .9, ao)
    nm[um] = (0, 0, 1)
    valid = (S.t < 1.0) | um
    i = ndi.distance_transform_edt(~valid, return_distances=False, return_indices=True)
    col = col[tuple(i)]; rough = rough[tuple(i)]; ao = ao[tuple(i)]; nm = nm[tuple(i)]
    # unused atlas area: flat, so it costs nothing once compressed
    dead = ndi.distance_transform_edt(~valid) > 14 * N / 2048 + 2
    col[dead] = col[valid].mean(0); rough[dead] = .6; ao[dead] = 1; nm[dead] = (0, 0, 1)
    orm = np.stack([np.clip(ao, 0, 1), np.clip(rough, .05, 1), np.zeros_like(ao)], -1)
    os.makedirs(SRC, exist_ok=True)
    maps = {k: f'{SRC}/{name}_{f}.png' for k, f in (('base', 'baseColor'), ('normal', 'normal'), ('orm', 'orm'))}
    png(srgb(col), maps['base']); png(nm * .5 + .5, maps['normal']); png(orm, maps['orm'])
    write_glb(f'{SRC}/{name}.glb', 'base', pos, nr, uv, idx, maps, name=name)
    # height map from the shipped mesh
    hp = 1024
    top = idx[:len(idx)]
    xz = (pos[:, [0, 2]] + 1.1) / 2.2 * hp - .5
    H, hit, _ = raster(xz, top, pos[:, 1:2], hp, zmax=0)
    np.save(f'{SRC}/{name}_height.npy', H[..., 0].astype(F))
    np.save(f'{SRC}/{name}_cheese.npy', (m * 255).astype(np.uint8)[::max(1, N // 1024), ::max(1, N // 1024)])
    r = np.hypot(pos[:, 0], pos[:, 2])
    log(f'tris={len(idx)} verts={len(pos)} rmax={r.max():.3f} ymax={pos[:, 1].max():.3f} floor y(r<.75)={np.percentile(pos[r < .75, 1], [2, 50, 98]).round(3)}')


def ship(name):
    r = subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'base_ship.py'), f'{SRC}/{name}.glb', f'{OUT}/{name}.glb'])
    r.check_returncode()


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('names', nargs='*'); ap.add_argument('--n', type=int, default=2048); ap.add_argument('--spp', type=int, default=24)
    ap.add_argument('--no-ship', action='store_true')
    a = ap.parse_args()
    for n in a.names or list(CONF):
        build(n, a.n, a.spp, a.n < 2048)
        if not a.no_ship: ship(n)
