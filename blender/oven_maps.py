"""Cartes procédurales du four (numpy) : relief, couleur, rugosité, suie, braise.
Unité = rayon de pizza (16 cm). Repère glTF : Y vers le haut, +Z vers le visiteur."""
import numpy as np

# ------------------------------------------------------------------ dimensions
R, H = 4.2, 3.0            # coupole : rayon, hauteur
HW, SPR, TOP = 1.75, 0.75, 1.95   # bouche : demi-largeur, naissance de l'arc, sommet
Z_IN, Z_WALL, Z_ARCH = 3.2, 5.2, 5.36
RING = 0.72                # hauteur des claveaux
SILL_X, SILL_Z = 3.3, 6.9
WALL_X, WALL_Y0, WALL_Y1 = 11.0, -4.0, 8.0


# ------------------------------------------------------------------ bruit
def _hash(ix, iy, iz, seed):
    h = (ix.astype(np.uint32) * np.uint32(374761393) + iy.astype(np.uint32) * np.uint32(668265263)
         + iz.astype(np.uint32) * np.uint32(2147483647) + np.uint32(seed * 1274126177 & 0xffffffff))
    h = (h ^ (h >> np.uint32(13))) * np.uint32(1274126177)
    return h ^ (h >> np.uint32(16))


def rnd(i, seed=0, j=0):
    i = np.asarray(i, dtype=np.int64)
    j = np.broadcast_to(np.asarray(j, dtype=np.int64), i.shape)
    return _hash(i, j, np.zeros_like(i), seed + 17).astype(np.float64) / 4294967295.0


def perlin(x, y, z=None, seed=0):
    """bruit de gradient 3D, sortie environ -1..1"""
    x = np.asarray(x, np.float32); y = np.asarray(y, np.float32)
    z = np.zeros_like(x) + 0.37 if z is None else np.asarray(z, np.float32)
    x, y, z = np.broadcast_arrays(x, y, z)
    X, Y, Z = np.floor(x), np.floor(y), np.floor(z)
    fx, fy, fz = x - X, y - Y, z - Z
    X, Y, Z = X.astype(np.int32), Y.astype(np.int32), Z.astype(np.int32)
    f = lambda t: t * t * t * (t * (t * 6 - 15) + 10)
    u, v, w = f(fx), f(fy), f(fz)

    def g(i, j, k):
        h = _hash(X + i, Y + j, Z + k, seed)
        a = (h & 1023).astype(np.float32) * (2 * np.pi / 1024)
        c = ((h >> 10) & 1023).astype(np.float32) * (2 / 1023) - 1
        s = np.sqrt(1 - c * c)
        return np.cos(a) * s * (fx - i) + np.sin(a) * s * (fy - j) + c * (fz - k)
    L = lambda a, b, t: a + (b - a) * t
    n = L(L(L(g(0, 0, 0), g(1, 0, 0), u), L(g(0, 1, 0), g(1, 1, 0), u), v),
          L(L(g(0, 0, 1), g(1, 0, 1), u), L(g(0, 1, 1), g(1, 1, 1), u), v), w)
    return n * 1.55


def fbm(x, y, z=None, oct=4, gain=.5, lac=2.03, seed=0):
    a, s, t = 1., 0., 0.
    for o in range(oct):
        s = s + a * perlin(x, y, z, seed + o * 31); t += a; a *= gain
        x, y = x * lac + 5.3, y * lac + 1.7
        if z is not None: z = z * lac + 9.1
    return s / t * 1.5


def ridged(x, y, z=None, oct=4, seed=0):
    a, s, t = 1., 0., 0.
    for o in range(oct):
        s = s + a * (1 - np.abs(perlin(x, y, z, seed + o * 31))) ** 2; t += a; a *= .5
        x, y = x * 2.03 + 5.3, y * 2.03 + 1.7
        if z is not None: z = z * 2.03 + 9.1
    return s / t


def worley(x, y, z=None, seed=0):
    """F1, F2, id"""
    three = z is not None
    if z is None: z = np.zeros_like(x)
    x, y, z = np.broadcast_arrays(x, y, z)
    X, Y, Z = (np.floor(q).astype(np.int32) for q in (x, y, z))
    f1 = np.full(x.shape, 9., np.float32); f2 = f1.copy(); idd = np.zeros(x.shape, np.uint32)
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            for k in ((-1, 0, 1) if three else (0,)):
                h = _hash(X + i, Y + j, Z + k, seed)
                px = X + i + (h & 1023) / 1023.; py = Y + j + ((h >> 10) & 1023) / 1023.
                pz = (Z + k + ((h >> 20) & 1023) / 1023.) if three else z
                d = np.sqrt((px - x) ** 2 + (py - y) ** 2 + (pz - z) ** 2).astype(np.float32)
                c = d < f1
                f2 = np.where(c, f1, np.minimum(f2, d)); idd = np.where(c, h, idd); f1 = np.where(c, d, f1)
    return f1, f2, idd


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def mix(a, b, t):
    a, b = np.asarray(a, np.float32), np.asarray(b, np.float32)
    if a.ndim == 1: a = a[None, None]
    if b.ndim == 1: b = b[None, None]
    return a + (b - a) * (t[..., None] if t.ndim == 2 else t)


# ------------------------------------------------------------------ briques
def bricks(along, across, lens, rowh, seed, joint=.045, stagger=True, rough=1.0, single=False):
    """along/across en unités. lens : longueur de brique (scalaire ou par pixel).
    Renvoie relief 0..1, identifiant aléatoire, second aléatoire, distance au bord."""
    wob = .03 * rough
    al = along + wob * fbm(along * 2.2, across * 2.2, seed=seed + 1, oct=3)
    ac = across + wob * fbm(along * 2.2 + 40, across * 2.2, seed=seed + 2, oct=3)
    row = np.floor(ac / rowh)
    off = rnd(row, seed + 3) * .35 + (row % 2) * .5 if stagger else rnd(row, seed + 3)
    c = al / lens + off
    col = np.floor(c)
    if single: col = np.zeros_like(col)
    rid, rid2, rid3 = rnd(col, seed + 4, row), rnd(col, seed + 5, row), rnd(col, seed + 6, row)
    lx = (c - col - .5) * lens; ly = ac - (row + .5) * rowh
    if single: lx = np.zeros_like(lx)       # une seule brique dans la longueur
    # chaque brique est posée un peu de travers
    ang = (rid2 - .5) * .09 * rough
    lx, ly = lx + ly * ang, ly - lx * ang
    j = joint * (.75 + .9 * rid3)
    hx, hy = lens / 2 - j / 2, rowh / 2 - j / 2
    r = .055
    qx, qy = np.abs(lx) - hx + r, np.abs(ly) - hy + r
    d = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
    chip = fbm(along * 6, across * 6, seed=seed + 7, oct=3)
    d = d + .030 * rough * np.maximum(chip - .12, 0) * 2 + .008 * chip
    h = ss(.018, -.05, d)
    tilt = (lx / lens * (rid - .5) + ly / rowh * (rid3 - .5)) * .8
    return h, rid, rid2, d, tilt


# ------------------------------------------------------------------ coupole
_ph = np.linspace(0, np.pi / 2, 4096)
_sarc = np.concatenate([[0], np.cumsum(np.hypot(np.diff(R * np.cos(_ph)), np.diff(H * np.sin(_ph))))])
LARC = _sarc[-1]
DISC = .485


def dome_from_uv(u, v):
    dx, dy = (u - .5) / DISC, (v - .5) / DISC
    rho = np.hypot(dx, dy); th = np.arctan2(dy, dx)
    phi = np.interp((1 - rho) * LARC, _sarc, _ph)
    return rho, th, phi


def dome_uv(phi, th):
    rho = 1 - np.interp(phi, _ph, _sarc) / LARC
    return .5 + DISC * rho * np.cos(th), .5 + DISC * rho * np.sin(th)


def dome_pos(phi, th):
    return np.stack([R * np.cos(phi) * np.cos(th), H * np.sin(phi), R * np.cos(phi) * np.sin(th)], -1)


def dome_nrm(phi, th):   # vers l'intérieur
    n = np.stack([np.cos(phi) * np.cos(th) / R, np.sin(phi) / H, np.cos(phi) * np.sin(th) / R], -1)
    return -n / np.linalg.norm(n, axis=-1, keepdims=True)


def grid(S, S2=None):
    S2 = S2 or S
    v, u = np.meshgrid((np.arange(S2) + .5) / S2, (np.arange(S) + .5) / S, indexing='ij')
    return u.astype(np.float32), v.astype(np.float32)


BRICK = np.array([.40, .235, .145]); BRICK2 = np.array([.50, .345, .225]); BRICK3 = np.array([.27, .135, .085])
MORTAR = np.array([.150, .122, .098]); SOOT = np.array([.016, .0135, .012])


def brick_color(rid, rid2, h, x, y, z, seed):
    c = mix(BRICK, BRICK2, rid); c = mix(c, BRICK3, ss(.66, .95, rid2) * .85); c = c * (.72 + .5 * ((rid * 7.13 + rid2 * 3.7) % 1))[..., None]
    n = fbm(x * 5, y * 5, z * 5, oct=4, seed=seed); c = c * (1 + .28 * n)[..., None]
    sp = ss(.45, .75, perlin(x * 26, y * 26, z * 26, seed=seed + 3)); c = mix(c, c * .45, sp * .6)
    m = np.broadcast_to(MORTAR, c.shape) * (1 + .25 * fbm(x * 9, y * 9, z * 9, oct=3, seed=seed + 5))[..., None]
    return mix(m, c, h)


def vault(S):
    u, v = grid(S)
    rho, th, phi = dome_from_uv(u, v)
    s = (1 - np.clip(rho, 0, 1)) * LARC
    rowh = .40; row = np.floor(s / rowh)
    phr = np.interp((row + .5) * rowh, _sarc, _ph); ringR = np.maximum(R * np.cos(phr), .25)
    n = np.maximum(np.round(2 * np.pi * ringR / .82), 5)
    ln = 2 * np.pi * ringR / n
    h, rid, rid2, d, tilt = bricks((th + np.pi) * ringR, s, ln, rowh, 11, joint=.05)
    p = dome_pos(phi, th); x, y, z = p[..., 0], p[..., 1], p[..., 2]
    crown = ss(.035, .055, rho); h = np.where(rho < .06, np.maximum(1 - crown, 0) + h * crown, h)
    fine = fbm(x * 9, y * 9, z * 9, oct=5, seed=5); pit = ss(.35, .8, perlin(x * 17, y * 17, z * 17, seed=8))
    mort = fbm(x * 7, y * 7, z * 7, oct=4, seed=9)
    height = h * (.055 + .022 * (rid - .5)) + tilt * h * .03 + fine * .011 - pit * h * .012 + (1 - h) * mort * .012
    height += .035 * fbm(x * .9, y * .9, z * .9, oct=2, seed=15)       # voûte montée à la main
    col = brick_color(rid, rid2, h, x, y, z, 21)
    # suie : plus dense en haut et vers la bouche, brûlée près du foyer
    df = np.sqrt((x + 1.9) ** 2 + (y - 1.2) ** 2 + (z + 1.2) ** 2)
    so = .78 + .30 * fbm(x * 1.1, y * 1.1, z * 1.1, oct=4, seed=33) + .14 * fbm(x * 6, y * 6, z * 6, oct=3, seed=34)
    so = so + .12 * ss(.5, 2.6, y) - .25 * ss(2.2, .8, df) * (.6 + .6 * fbm(x * 2, y * 2, z * 2, seed=35))
    so = np.clip(so - .10 * ss(.3, 1, fine), 0, 1)
    rough = np.clip(.80 + .1 * fine - .28 * so * ss(-.1, .5, fbm(x * 2.5, y * 2.5, z * 2.5, seed=36)), .3, 1)
    return dict(height=height, color=col, rough=rough, soot=so, ember=np.zeros_like(so))


# ------------------------------------------------------------------ arc de la bouche
def arch_path(n=2048):
    """profil de l'ouverture, de droite à gauche ; renvoie points, normales extérieures, abscisse"""
    t = np.linspace(0, np.pi, n)
    e = np.stack([HW * np.cos(t), SPR + (TOP - SPR) * np.sin(t)], -1)
    k = 200
    a = np.stack([np.full(k, HW), np.linspace(-.02, SPR, k, endpoint=False)], -1)
    b = a[::-1] * [-1, 1]
    p = np.concatenate([a, e, b])
    d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True)
    nr = np.stack([d[:, 1], -d[:, 0]], -1)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    return p, nr, s


AP, AN, AS = arch_path(); ALEN = AS[-1]
_c = .07   # arrondi de l'arête


def arch_section():
    """section : extérieur -> face -> arête -> intrados -> retour intérieur. (d, z)"""
    pts = [(RING, Z_WALL - .06), (RING, Z_ARCH - .05), (RING - .05, Z_ARCH)]
    pts += [(_c * 1.0, Z_ARCH)] + [(_c * (1 - np.sin(a)), Z_ARCH - _c * (1 - np.cos(a))) for a in np.linspace(.2, np.pi / 2, 7)]
    pts += [(0, Z_IN + .06), (.05, Z_IN), (.6, Z_IN)]
    p = np.array(pts); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    ss_ = np.linspace(0, s[-1], 1024)
    q = np.stack([np.interp(ss_, s, p[:, i]) for i in (0, 1)], -1)
    d = np.gradient(q, axis=0)
    for _ in range(12): d[1:-1] = (d[:-2] + d[1:-1] + d[2:]) / 3
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    n = np.stack([d[:, 1], -d[:, 0]], -1)   # vers l'air
    return q, n, ss_


SEC, SECN, SECS = arch_section(); SLEN = SECS[-1]


def arch_pos(a, b):
    """a, b dans 0..1 -> position, normale"""
    sa, sb = a * ALEN, b * SLEN
    px, py = np.interp(sa, AS, AP[:, 0]), np.interp(sa, AS, AP[:, 1])
    nx, ny = np.interp(sa, AS, AN[:, 0]), np.interp(sa, AS, AN[:, 1])
    d, z = np.interp(sb, SECS, SEC[:, 0]), np.interp(sb, SECS, SEC[:, 1])
    nd, nz = np.interp(sb, SECS, SECN[:, 0]), np.interp(sb, SECS, SECN[:, 1])
    P = np.stack([px + nx * d, py + ny * d, z], -1); N = np.stack([nx * nd, ny * nd, nz], -1)
    return P, N / np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-6)


def arch(S, S2):
    u, v = grid(S, S2)          # u : le long de l'arc, v : section
    P, _ = arch_pos(u, v); x, y, z = P[..., 0], P[..., 1], P[..., 2]
    sb = v * SLEN
    n = 21; rowh = ALEN / n
    b0 = (RING + .19)           # la face des claveaux est une seule brique
    al = np.where(sb < b0, 0, sb - b0)
    h, rid, rid2, d, tilt = bricks(np.where(sb < b0 + .3, .36, sb - b0 + .36), u * ALEN, .74, rowh, 57, joint=.034, stagger=False, rough=.55)
    # face : joints radiaux seulement
    hf, ridf, rid2f, df, tf = bricks(sb, u * ALEN, 1.0, rowh, 57, joint=.034, stagger=False, single=True, rough=.55)
    f = ss(b0 + .02, b0 - .02, sb)
    row = np.floor(u * ALEN / rowh)
    h = h * (1 - f) + hf * f; tilt = tilt * (1 - f) + tf * f
    rid = np.where(sb < b0 + .3, rnd(row, 81), rid); rid2 = np.where(sb < b0 + .3, rnd(row, 82), rid2)
    prot = (rnd(row, 83) - .5) * .035 * ss(b0 + .5, b0, sb)
    fine = fbm(x * 9, y * 9, z * 9, oct=5, seed=65); pit = ss(.35, .8, perlin(x * 15, y * 15, z * 15, seed=68))
    chipE = np.maximum(fbm(x * 3.2, y * 3.2, z * 3.2, oct=3, seed=69) - .05, 0) * ss(.16, 0, np.abs(sb - b0 + .06)) * .16
    height = h * .045 + prot * h + tilt * h * .035 + fine * .012 - pit * h * .014 - chipE + (1 - h) * .012 * fbm(x * 7, y * 7, z * 7, seed=70)
    col = brick_color(rid, rid2, h, x, y, z, 75)
    so = ss(b0 - .55, b0 + .5, sb + .28 * fbm(x * 1.6, y * 1.6, z * 1.6, oct=4, seed=77)) * .92
    so = np.maximum(so * ss(-.4, 1.2, y + .3 * fbm(x * 2, y * 2, z * 2, seed=78)), .55 * ss(1.2, 2.8, y + .4 * fbm(x * 2, y * 2, seed=79)))
    rough = np.clip(.84 + .1 * fine - .2 * so, .3, 1)
    return dict(height=height, color=col, rough=rough, soot=np.clip(so * .62, 0, 1), ember=np.zeros_like(so))


# ------------------------------------------------------------------ mur enduit à la chaux
_K = .34
def warp(t): return t / (_K + (1 - _K) * np.abs(t))          # -1..1 -> -1..1, plus dense au centre
def unwarp(w): return w * _K / (1 - (1 - _K) * np.abs(w))
WALL_CY = 1.3


def wall_xy(u, v):
    x = unwarp(u * 2 - 1) * WALL_X
    t = unwarp(v * 2 - 1); y = WALL_CY + np.where(t > 0, t * (WALL_Y1 - WALL_CY), t * (WALL_CY - WALL_Y0))
    return x, y


def wall_uv(x, y):
    t = np.where(y > WALL_CY, (y - WALL_CY) / (WALL_Y1 - WALL_CY), (y - WALL_CY) / (WALL_CY - WALL_Y0))
    return (warp(x / WALL_X) + 1) / 2, (warp(t) + 1) / 2


def wall(S):
    u, v = grid(S); x, y = wall_xy(u, v)
    trow = fbm(x * .8 + .5 * fbm(x * .6, y * .6, seed=3), y * 1.6, oct=4, seed=90)
    a = .6 * fbm(x * .5, y * .5, seed=91)
    st = ridged((x * np.cos(a) + y * np.sin(a)) * 1.1, (y * np.cos(a) - x * np.sin(a)) * 4.5, oct=4, seed=92)
    grain = fbm(x * 22, y * 22, oct=3, seed=93)
    cr = ridged(x * .55 + .3 * fbm(x * 2, y * 2, seed=94), y * .55 + .3 * fbm(x * 2 + 9, y * 2, seed=95), oct=2, seed=96)
    crack = ss(.955, .985, cr) * ss(.0, .5, fbm(x * .4, y * .4, seed=97))
    height = .055 * trow + .012 * st + .004 * grain - .03 * crack
    c = mix(np.array([.46, .37, .28]), np.array([.34, .255, .185]), ss(-.5, .6, fbm(x * .7, y * .7, oct=5, seed=98)))
    c = c * (1 + .05 * grain + .14 * (st - .5))[..., None]; c = mix(c, c * .3, crack * .8)
    # la fumée a noirci le mur au-dessus de la bouche
    w = 1.5 + .28 * np.maximum(y - 1.5, 0)
    n1 = fbm(x * .8, y * .45, oct=5, seed=99)
    so = ss(1.45, .1, np.abs(x + .25 * n1) / w) * ss(1.2, 2.6, y + .3 * n1) * ss(8.5, 2.5, y + 1.4 * n1)
    so = np.clip(so * (.85 + .4 * n1), 0, .95) * .8
    return dict(height=height, color=c, rough=np.clip(.88 + .08 * grain, 0, 1), soot=so, ember=np.zeros_like(so))


# ------------------------------------------------------------------ sole et tablette
FLOOR_X, FLOOR_Z0, FLOOR_Z1 = 4.4, -4.4, 5.3
FS = .80   # part de l'atlas pour la sole
SILL_DROP = .5
SX = SILL_X + SILL_DROP; SZ = SILL_Z + SILL_DROP - FLOOR_Z1


def mound(x, z):
    """hauteur du tas de braises"""
    q = np.hypot((x + 1.6) / 1.55, (z + .75) / 1.75) + .16 * fbm(x * 1.3, z * 1.3, oct=3, seed=120)
    return ss(1.0, .15, q)


def floor(S):
    u, v = grid(S)
    inn = v < FS
    x = np.where(inn, (u * 2 - 1) * FLOOR_X, (u * 2 - 1) * SX)
    z = np.where(inn, FLOOR_Z0 + v / FS * (FLOOR_Z1 - FLOOR_Z0), FLOOR_Z1 + (v - FS) / (1 - FS) * SZ)
    # sole : grands carreaux de terre réfractaire, joints fins, légèrement tournés
    a = .06; X, Z = x * np.cos(a) - z * np.sin(a), x * np.sin(a) + z * np.cos(a)
    h, rid, rid2, d, tilt = bricks(X + .8, Z + .3, 1.95, 1.95, 130, joint=.022, rough=.25)
    fine = fbm(x * 8, z * 8, oct=5, seed=131); pit = ss(.42, .8, perlin(x * 13, z * 13, seed=132)); pit2 = ss(.5, .85, perlin(x * 30, z * 30, seed=133))
    scr = ridged(x * 3.5 + z * .3, z * .28, oct=3, seed=134)      # traces de pelle, dans l'axe
    hi = h * .02 + tilt * .012 * h + fine * .006 - pit * .014 - pit2 * .005 - ss(.9, .99, scr) * .004
    c = mix(np.array([.50, .37, .25]), np.array([.40, .27, .175]), rid) * (1 + .20 * fine)[..., None]
    c = mix(np.array([.10, .08, .065]), c, h); c = mix(c, c * .5, pit * .6 + pit2 * .4)
    m = mound(x, z); md = np.hypot((x + 1.6) / 1.55, (z + .75) / 1.75)
    n = fbm(x * 1.7, z * 1.7, oct=5, seed=135); n2 = fbm(x * 9, z * 9, oct=4, seed=136)
    char = ss(2.1, 1.0, md + .35 * n) * .8                       # noirci autour du foyer
    c = mix(c, np.array([.055, .045, .04]), char * .8)
    # brûlures rondes laissées par les pizzas, farine grillée
    burn = np.zeros_like(x)
    for bx, bz, br in ((1.15, .9, 1.02), (1.75, .1, 1.0), (.7, 2.2, .98), (2.2, 1.5, 1.05), (.4, -1.6, 1.)):
        dd = np.hypot(x - bx, z - bz) + .05 * n; burn = np.maximum(burn, ss(.10, 0, np.abs(dd - br * .93)) * ss(-.3, .5, n + .3 * n2))
    c = mix(c, np.array([.09, .06, .04]), burn * .5)
    ash = np.clip(ss(1.55, .85, md + .3 * n + .15 * n2) + .55 * ss(.35, .8, n2 + .5 * n) * ss(3.2, 1.2, md), 0, 1)
    c = mix(c, np.array([.42, .40, .38]) * (1 + .2 * n2)[..., None], ash * .85)
    hi = hi + ash * (.02 + .03 * n2) + m * (.27 + .06 * n2)     # lit de cendre et de braise
    fl = ss(.2, .75, n2 + .8 * fbm(x * .9, z * .9, seed=137)) * ss(4.8, 1.0, np.hypot(x - 1.2, z - 1.4)); c = mix(c, np.array([.62, .56, .47]), fl * .35)
    sweep = ss(3.6, 5.0, z); so_i = np.clip(.25 + .3 * n + .4 * ss(3.4, 4.2, np.hypot(x, z)) - .1 * sweep, 0, 1)
    em_i = ss(.62, .95, m) * 0
    # tablette : dalle de pierre sombre, usée
    g = fbm(x * 14, z * 14, oct=4, seed=140); g2 = fbm(x * 1.2, z * 1.2, oct=5, seed=141)
    sp = ss(.45, .7, perlin(x * 34, z * 34, seed=142)); vein = ss(.93, .99, ridged(x * .6 + .4 * g2, z * .9, oct=3, seed=143))
    hs = .010 * g2 + .004 * g - .006 * ss(.4, .8, perlin(x * 11, z * 11, seed=144))
    cs = mix(np.array([.17, .15, .135]), np.array([.245, .215, .185]), ss(-.5, .6, g2)) * (1 + .22 * g)[..., None]
    cs = mix(cs, np.array([.42, .38, .33]), sp * .35 + vein * .25)
    fl2 = ss(.25, .8, n2 + .7 * fbm(x * 1.1, z * 1.1, seed=145)) * ss(2.6, .4, np.abs(x)) * ss(7.0, 6.2, z); cs = mix(cs, np.array([.62, .56, .47]), fl2 * .30)
    I = inn[..., None]
    rough = np.where(inn, np.clip(.82 + .1 * fine + .1 * ash, 0, 1), np.clip(.46 + .16 * g2 + .10 * g + .25 * fl2, .2, 1))
    return dict(height=np.where(inn, hi, hs), color=np.where(I, c, cs), rough=rough, soot=np.where(inn, so_i, .05), ember=np.where(inn, em_i, 0))


# ------------------------------------------------------------------ bûches fendues
# pile croisée : x, z, lacet, tangage initial, roulis, longueur, rayon, graine. La hauteur et le tangage
# sont résolus par settle() : chaque bûche repose sur la sole ou sur les précédentes.
LOGS = [
    dict(c=[-2.42, 0, -.80], yaw=9, pitch=0, roll=25, L=2.6, r=.33, s=1),
    dict(c=[-1.12, 0, -.95], yaw=-12, pitch=0, roll=205, L=2.6, r=.32, s=2),
    dict(c=[-1.78, 0, -1.55], yaw=82, pitch=0, roll=80, L=2.4, r=.25, s=3),
    dict(c=[-1.80, 0, -.62], yaw=103, pitch=0, roll=300, L=2.2, r=.22, s=4),
    dict(c=[-1.95, 0, -1.05], yaw=38, pitch=0, roll=150, L=1.7, r=.18, s=5),
    dict(c=[-.55, 0, .35], yaw=64, pitch=0, roll=250, L=1.7, r=.20, s=6),
]


def settle():
    """pose chaque bûche par gravité : chute verticale puis bascule jusqu'à deux appuis de part et d'autre du centre"""
    g = .025; X0, Z0, nx, nz = -4.2, -4.2, 260, 300
    gx, gz = np.meshgrid(X0 + g * np.arange(nx), Z0 + g * np.arange(nz), indexing='ij')
    top = mound(gx, gz) * .30 + .01
    u, v = np.meshgrid(np.linspace(0, 1, 260), np.linspace(0, 1, 160), indexing='ij')
    for lg in LOGS:
        d = log_surface(lg, u, v); r = d['rad'] + d['height']
        q = np.stack([d['x'], r * np.cos(d['th']), r * np.sin(d['th'])], -1).reshape(-1, 3)
        def drop(pitch):
            lg['pitch'] = pitch; w = q @ log_xform(lg).T
            i = np.clip(((w[:, 0] + lg['c'][0] - X0) / g).astype(int), 0, nx - 1); k = np.clip(((w[:, 2] + lg['c'][2] - Z0) / g).astype(int), 0, nz - 1)
            gap = top[i, k] - w[:, 1]; j = int(np.argmax(gap)); return gap[j], q[j, 0], w, i, k
        lo, hi = -50., 50.              # tangage positif : le bout avant (x>0) descend
        for _ in range(22):
            mid = (lo + hi) / 2; y, side, *_r = drop(mid)
            if side > 0: hi = mid       # appui à l'avant : relever l'avant
            else: lo = mid
        y, side, w, i, k = drop((lo + hi) / 2); lg['c'][1] = float(y - .025)
        np.maximum.at(top, (i, k), w[:, 1] + lg['c'][1])
        print('bûche', lg['s'], 'y', round(lg['c'][1], 2), 'tangage', round(lg['pitch'], 1), flush=True)


CAPF = .085     # part de la longueur UV occupée par chaque bout


def log_param(u, v, L):
    """u 0..1 -> abscisse le long de la bûche, facteur radial (bouts)"""
    a = np.clip((u - CAPF) / (1 - 2 * CAPF), 0, 1)
    k = np.minimum(u, 1 - u) / CAPF; cap = np.clip(k, 0, 1)
    rf = np.sqrt(np.clip(1 - (1 - np.minimum(cap * 1.12, 1)) ** 2, 0, 1)) * .06 + np.minimum(cap, 1) * .94
    x = (a - .5) * L
    return x, np.where(k < 1, rf, 1.), a, k


def log_surface(lg, u, v):
    s, L, r = lg['s'], lg['L'], lg['r']
    x, rf, a, k = log_param(u, v, L); th = v * 2 * np.pi
    # section : quartier fendu, deux plans + écorce ronde
    t1, t2 = 2.2 + .5 * rnd(np.array(s), 200), 4.1 + .5 * rnd(np.array(s), 201)
    d1, d2 = r * (.38 + .2 * rnd(np.array(s), 202)), r * (.42 + .25 * rnd(np.array(s), 203))
    f = lambda t0, d0: d0 / np.maximum(np.cos(th - t0), .16)
    lowx = perlin(x * .7, np.zeros_like(x) + s * 3.1)
    c1, c2 = f(t1, d1 * (1 + .25 * lowx)), f(t2, d2 * (1 - .25 * lowx))
    p = -7.; rad = (r ** p + c1 ** p + c2 ** p) ** (1 / p) * 1.05
    bark = ss(.80, .95, rad / r)
    y, z = rad * rf * np.cos(th), rad * rf * np.sin(th)
    q = (x, y, z)
    # écorce : crêtes longues ; bois fendu : fibres
    ct, st = np.cos(th) * r, np.sin(th) * r
    b1 = ridged(x * 1.6 + .4 * fbm(x * 3, y * 6, z * 6, seed=s), ct * 9, st * 9, oct=4, seed=210 + s)
    b2 = fbm(x * 9, ct * 16, st * 16, oct=3, seed=220 + s)
    fib = fbm(x * .9, y * 13, z * 13, oct=4, seed=230 + s); fib2 = fbm(x * 2.2, y * 34, z * 34, oct=3, seed=240 + s)
    hb = (b1 - .55) * .10 + b2 * .02; hw = fib * .035 + fib2 * .009
    # carbonisation : tout sauf l'extrémité côté bouche (a -> 1)
    burnn = fbm(*q[:1], y * 1.5, z * 1.5, oct=3, seed=250 + s)
    ends = {1: 1.16, 2: 1.05, 3: 1.2, 4: .90, 5: 1.2, 6: .80}[s]
    charm = ss(ends + .10, ends - .16, a + .11 * burnn)
    # peau d'alligator : craquelures croisées dans le charbon
    w1, w2 = .22 * fbm(x * 5, y * 5, z * 5, oct=3, seed=260 + s), .22 * fbm(x * 5, y * 5, z * 5 + 30, oct=3, seed=261 + s)
    wx, wy, wz = x * 3.3 + w1, y * 5.4 + w2, z * 5.4 - w1
    f1, f2, cid = worley(wx, wy, wz, seed=270 + s); cell = ss(.015, .17, f2 - f1)
    f1b, f2b, _ = worley(wx * 2.6, wy * 2.6, wz * 2.6, seed=280 + s); cellb = ss(.01, .16, f2b - f1b)
    cid = (cid & 1023) / 1023.
    crack = (1 - cell); crackb = (1 - cellb)
    hc = -crack * .055 - crackb * .012 + (cid - .5) * .022 + .3 * (hb * bark + hw * (1 - bark))
    h = np.where(1, (hb * bark + hw * (1 - bark)) * (1 - charm) + hc * charm, 0)
    # bouts : cernes et fentes radiales
    e = ss(1.05, .85, k)
    ring = np.sin(rf * rad * 75 + 5 * fbm(y * 5, z * 5, seed=290 + s)) * .002
    rc = ss(.80, .97, ridged(np.cos(th) * 1.5, np.sin(th) * 1.5, rf * .4 + s, oct=2, seed=295 + s)) * ss(.1, .5, rf)
    h = h * (1 - e * .45) + e * (ring - rc * .07 - crack * charm * .04 + .02 * fbm(y * 9, z * 9, oct=4, seed=293 + s))
    # retrait et arrondi du bout brûlé
    tip = ss(.16, 0, a) * charm; shrink = 1 - .42 * tip * ss(0, 1, .6 + burnn)
    # couleurs
    cb = mix(np.array([.115, .080, .055]), np.array([.24, .19, .145]), ss(.35, .8, b1)) * (1 + .3 * b2)[..., None]
    cw = mix(np.array([.46, .30, .16]), np.array([.58, .41, .235]), ss(-.5, .6, fib)) * (1 + .22 * fib2)[..., None]
    c = mix(cw, cb, bark * (1 - e)); c = mix(c, c * (.95 + .05 * np.sin(rf * rad * 75 + 5 * fbm(y * 5, z * 5, seed=291 + s)))[..., None], e)
    dirt = e * ss(-.45, .55, fbm(y * 3.4, z * 3.4, x, oct=4, seed=292 + s)); c = mix(c, np.array([.030, .024, .020]), np.clip(dirt * 1.1, 0, .93))
    toast = ss(ends + .42, ends + .04, a + .13 * burnn); c = mix(c, c * np.array([.42, .30, .22]), toast * .9)
    cc = np.array([.020, .018, .017]) * (1 + .8 * (cid - .5) + .5 * fbm(x * 12, y * 12, z * 12, seed=300 + s))[..., None]
    c = mix(c, cc, charm)
    ashn = fbm(x * 3, y * 3, z * 3, oct=4, seed=310 + s)
    ash = charm * ss(.0, .55, ashn + .35 * tip + .25 * crackb) * (.35 + .65 * cell) * .8
    c = mix(c, np.array([.40, .385, .37]) * (1 + .3 * fbm(x * 16, y * 16, z * 16, seed=320 + s))[..., None], ash)
    heat = charm * np.clip(-.05 + .9 * tip + .55 * ss(.75, .15, a) + 1.1 * burnn, 0, 1.1)
    em = (crack ** 2 * .95 + crackb ** 2 * .35) * heat + tip * .5 * ss(-.3, .6, burnn) * (1 - ash)
    em += rc * e * charm * .6
    rough = np.clip(.78 + .12 * ash - .2 * charm * cell * (1 - ash), .3, 1)
    return dict(x=x, rad=rad * rf * shrink, th=th, height=h * np.minimum(rf * 1.5, 1), color=c, rough=rough, soot=ash, ember=np.clip(em, 0, 1))


def log_xform(lg):
    """matrice : axe local x -> le long de z (le bout a=1 regarde la bouche)"""
    y, p, r = (np.radians(lg[k]) for k in ('yaw', 'pitch', 'roll'))
    Ry = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]])
    Rx = np.array([[1, 0, 0], [0, np.cos(p), -np.sin(p)], [0, np.sin(p), np.cos(p)]])
    Rz = np.array([[np.cos(r), -np.sin(r), 0], [np.sin(r), np.cos(r), 0], [0, 0, 1]])
    B = np.array([[0, 1, 0], [0, 0, 1], [1, 0, 0]], float)      # x->z, y->x, z->y
    return Ry @ Rx @ Rz @ B


def log_cell(i):   # tuile UV de la bûche i : 2 colonnes x 3 lignes
    return (i % 2) / 2, (i // 2) / 3, 1 / 2, 1 / 3
