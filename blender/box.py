"""Takeaway pizza box -> public/models/props/box.glb, nodes box_base and box_lid.
python box.py [nerofumo|corso|giro]   (artwork from box_art.mjs, or box_art_styles.mjs -> box_<style>.glb). Blender: front = -Y, so the front is +Z in glTF."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deli_lib import *

T = .022            # board thickness
W = 1.075           # inner half width
H = .300 + 2 * T    # top of the walls: lid underside is .300 above the floor board
RC = .16            # front corner radius (plan)
RES = 2048
STYLE = next((a for a in sys.argv[1:] if not a.startswith('-')), None)
# per style: outside board, inside board (base, dark, light), worn edge, ink (two tones), print height of ink over board
LOOK = {None: dict(out=('#b07f4b', '#92642f', '#c9995f'), ins=('#bd9160', '#a57743', '#d3ab78'), edge='#d3ae7e', ink=('#7c1d10', '#6a150b')),
        'nerofumo': dict(out=('#1d1b1a', '#151313', '#292624'), ins=('#242120', '#1a1817', '#302c2a'), edge='#4b443e', ink=('#d8cbb2', '#c7b99e')),
        'corso': dict(out=('#ece4d2', '#e0d6c0', '#f5efe1'), ins=('#e6dcc8', '#d8ccb4', '#efe7d6'), edge='#f7f1e4', ink=('#154636', '#103a2c')),
        'giro': dict(out=('#b9a2ea', '#a98fe0', '#c8b5f1'), ins=('#c9b8f0', '#b8a3e6', '#d6c8f5'), edge='#ddd0f8', ink=('#3d0f22', '#310a1a'))}[STYLE]
PXT = 1024          # px of the lid artwork zone per 2.2 units, see zones
YH = W + T * .5     # hinge line (Blender y), at height ZH
ZH = H - T * .5

# atlas zones: name -> (px x, px y, px w, px h) ; all in 2048 space, origin bottom-left
Z = dict(lid=(8, 8, 1240, 1240), paper=(1264, 8, 776, 776), inlid=(1264, 800, 776, 776), wall=(8, 1264, 1240, 200), inwall=(8, 1472, 1240, 200),
         flute=(8, 1684, 2032, 28), flat=(8, 1724, 2032, 22), flap=(8, 1760, 1240, 270), floor=(1264, 1592, 440, 440))

def zuv(z, a, b):
    x, y, w, h = Z[z]; return np.stack([(x + np.clip(a, 0, 1) * w) / RES, (y + np.clip(b, 0, 1) * h) / RES], -1)

class Acc:
    def __init__(self): self.V, self.F, self.U, self.N, self.n = [], [], [], [], 0
    def add(self, V, F, UV, N):
        """V (n,3), F (m,3), UV and N per vertex"""
        g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); bad = (g * N[F].sum(1)).sum(1) < 0; F = F.copy(); F[bad] = F[bad][:, ::-1]
        self.V.append(V); self.F.append(F + self.n); self.U.append(UV); self.N.append(N); self.n += len(V)
    def grid(self, V, UV, N, flip=False):
        a, b = V.shape[:2]; k = np.arange(a * b).reshape(a, b)
        q = np.stack([k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, 1:]], -1).reshape(-1, 4)
        if flip: q = q[:, ::-1]
        self.add(V.reshape(-1, 3), np.vstack([q[:, :3], q[:, [0, 2, 3]]]), UV.reshape(-1, 2), N.reshape(-1, 3))
    def done(self):
        return np.vstack(self.V), np.vstack(self.F), np.vstack(self.U), np.vstack(self.N)

def rounded(x0, x1, y0, y1, r00, r10, r11, r01, n=9):
    """Counter-clockwise rounded rectangle; radii at (x0,y0),(x1,y0),(x1,y1),(x0,y1)."""
    out = []
    for cx, cy, r, a in ((x0 + r00, y0 + r00, r00, math.pi), (x1 - r10, y0 + r10, r10, 1.5 * math.pi), (x1 - r11, y1 - r11, r11, 0), (x0 + r01, y1 - r01, r01, .5 * math.pi)):
        t = a + np.linspace(0, .5 * math.pi, n) if r > 1e-4 else np.array([a])
        out.append(np.stack([cx + r * np.cos(t), cy + r * np.sin(t)], 1))
    return np.vstack(out)

def board(acc, poly, place, top, bot, step=.14, fold=None, thick=T, edge='flute', cut=True):
    """Flat panel from an outline (ccw, local x,y; z up = outer face at 0, inner face at -thick), then place(P)->world.
    top/bot: p2 -> uv. fold(p2 mid) -> True where the edge is a crease (rounded, printed) instead of a cut."""
    P = [];                                                     # outline subdivided
    for a, b in zip(poly, np.roll(poly, -1, 0)):
        m = max(1, int(np.ceil(np.hypot(*(b - a)) / step))); P.append(a + (b - a) * (np.arange(m) / m)[:, None])
    P = np.vstack(P); n = len(P); lo, hi = P.min(0), P.max(0)
    gx = np.arange(lo[0] + step / 2, hi[0], step); gy = np.arange(lo[1] + step / 2, hi[1], step)
    G = np.stack(np.meshgrid(gx, gy), -1).reshape(-1, 2) if len(gx) and len(gy) else np.zeros((0, 2))
    nin = inward(P); G = G[inside(P, G)]; d = cKDTree(resample(P, 2000)).query(G)[0] if len(G) else np.zeros(0); G = G[d > step * .35]
    Q = np.vstack([P, G]); tri = Delaunay(Q).simplices; c = Q[tri].mean(1); ar = tri_area(Q, tri); tri = tri[inside(P, c) & (np.abs(ar) > 1e-8)]; ar = tri_area(Q, tri); tri[ar < 0] = tri[ar < 0][:, ::-1]
    up = np.array([0, 0, 1.]); W3 = lambda q, z: np.c_[q, np.broadcast_to(z, (len(q),))]
    def emit(P3, F, UV, N3):
        a = place(P3); e = 1e-3; b = place(P3 + N3 * e); nn = b - a; nn /= np.linalg.norm(nn, axis=1, keepdims=True); acc.add(a, F, UV, nn)
    emit(W3(Q, 0.), tri, top(Q), np.tile(up, (len(Q), 1))); emit(W3(Q, -thick), tri[:, ::-1], bot(Q), np.tile(-up, (len(Q), 1)))
    s = np.r_[0, np.cumsum(np.hypot(*(np.roll(P, -1, 0) - P).T))]
    for i in range(n):
        j = (i + 1) % n; mp = (P[i] + P[j]) / 2; o = P[j] - P[i]; L = np.hypot(*o)
        if L < 1e-6: continue
        o = np.array([o[1], -o[0]]) / L; f = fold is not None and fold(mp)
        oi, oj = (o, o) if L > step * .5 or f else (-nin[i], -nin[j])
        if f:                                                   # crease: half round
            m = 6; t = np.linspace(0, math.pi, m); rr = thick / 2
            z = -rr + rr * np.cos(t); r = rr * np.sin(t); V = np.zeros((2, m, 3)); N = np.zeros_like(V); U = np.zeros((2, m, 2))
            for k, p in enumerate((P[i], P[j])):
                V[k, :, :2] = p + o * r[:, None]; V[k, :, 2] = z; N[k, :, :2] = o * np.sin(t)[:, None]; N[k, :, 2] = np.cos(t); U[k] = top(p + o * (t[:, None] * rr))
            k = np.arange(2 * m).reshape(2, m); q = np.stack([k[0, :-1], k[0, 1:], k[1, 1:], k[1, :-1]], -1); emit(V.reshape(-1, 3), np.vstack([q[:, :3], q[:, [0, 2, 3]]]), U.reshape(-1, 2), N.reshape(-1, 3))
        else:
            zn = edge(o) if callable(edge) else edge; a, b = s[i] / 4.4, s[i + 1] / 4.4
            if b > 1: a, b = a - math.floor(a), b - math.floor(a)
            if b > 1: a, b = a - (b - 1), 1.
            V = np.array([[*P[i], 0], [*P[i], -thick], [*P[j], -thick], [*P[j], 0]]); U = zuv(zn, np.array([a, a, b, b]), np.array([1, 0, 0, 1.]))
            emit(V, np.array([[0, 1, 2], [0, 2, 3]]), U, np.array([[*oi, 0], [*oi, 0], [*oj, 0], [*oj, 0]]))

def inside(poly, q):
    if not len(q): return np.zeros(0, bool)
    a, b = poly, np.roll(poly, -1, 0); r = np.zeros(len(q), bool)
    for (x0, y0), (x1, y1) in zip(a, b):
        c = (y0 > q[:, 1]) != (y1 > q[:, 1])
        if y1 != y0: r ^= c & (q[:, 0] < (x1 - x0) * (q[:, 1] - y0) / (y1 - y0) + x0)
    return r

def bump(x, y, seed, a=.004, f=1.6): return a * fbm(x, y, 0, f, 2, seed)

def wall_path():
    """Outer outline of the base, from the back-left corner counter-clockwise seen from above through the front to the back-right."""
    o = W + T; pts = [[-o, y] for y in np.linspace(o - .0, -o + RC, 10)]
    t = np.linspace(math.pi, 1.5 * math.pi, 9)[1:-1]; pts += [[-o + RC + RC * math.cos(a), -o + RC + RC * math.sin(a)] for a in t]
    pts += [[x, -o] for x in np.r_[np.linspace(-o + RC, -.30, 7), np.linspace(-.25, .25, 21), np.linspace(.30, o - RC, 7)]]
    t = np.linspace(1.5 * math.pi, 2 * math.pi, 9)[1:-1]; pts += [[o - RC + RC * math.cos(a), -o + RC + RC * math.sin(a)] for a in t]
    pts += [[o, y] for y in np.linspace(-o + RC, o, 10)]; return np.array(pts)

def build_base():
    A = Acc(); o = W + T
    outline = rounded(-o, o, -o, o, RC, RC, .012, .012)
    board(A, outline, lambda P: np.c_[P[:, :2], P[:, 2] + T], lambda p: zuv('inlid', p[:, 0] / 2.2 + .5, p[:, 1] / 2.2 + .5), lambda p: zuv('floor', p[:, 0] / 2.2 + .5, p[:, 1] / 2.2 + .5), step=.36, edge='flat')
    # continuous side wall with rounded front corners and a thumb notch in front
    P = wall_path(); t = np.gradient(P, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); n = np.stack([t[:, 1], -t[:, 0]], 1); n = np.where((n * P).sum(1, keepdims=True) < 0, -n, n)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; s /= s[-1]
    top = H - .085 * np.where((np.abs(P[:, 0]) < .25) & (P[:, 1] < -1), np.sqrt(np.clip(1 - (P[:, 0] / .25) ** 2, 0, 1)) ** .8, 0) + .0025 * fbm(P[:, 0], P[:, 1], 3, 2.5, 2, 5)
    lean = .010 * fbm(P[:, 0], P[:, 1], 9, 1.4, 2, 7) + .006
    zs = np.array([0, .012, .1, .2, .28, 1.0])
    def side(off, zone, sign, z0=0.):
        V = np.zeros((len(P), len(zs), 3)); U = np.zeros((len(P), len(zs), 2)); N = np.zeros_like(V)
        for k, zz in enumerate(zs):
            z = np.minimum(z0 + zz, top) if zz < 1 else top
            r = off + lean * (z / H) ** 2 - (.010 * (1 - z / .012) ** 2 if sign > 0 and zz < .012 else 0)
            V[:, k, :2] = P + n * r[:, None] if np.ndim(r) else P + n * r; V[:, k, 2] = z
            U[:, k] = zuv(zone, s, z / H); N[:, k, :2] = n * sign
        return V, U, N
    Vo, Uo, No = side(0., 'wall', 1); Vi, Ui, Ni = side(-T, 'inwall', -1, T)
    A.grid(Vo, Uo, No); A.grid(Vi, Ui, Ni, flip=True)
    e = np.stack([Vi[:, -1], Vo[:, -1]], 1); L = s * 6.2 / 4.4; U = np.stack([zuv('flute', L % 1.0, 0 * s), zuv('flute', L % 1.0, 0 * s + 1)], 1)
    for i in range(len(P) - 1):                                 # rim, one quad per segment (texture wraps)
        a = L[i] % 1.; b = a + L[i + 1] - L[i]
        if b > 1: a, b = a - (b - 1), 1.
        uu = np.stack([zuv('flute', np.array([a, b]), np.zeros(2)), zuv('flute', np.array([a, b]), np.ones(2))], 1); A.grid(e[i:i + 2], uu, np.tile([0, 0, 1.], (2, 2, 1)), flip=True)
    # back wall
    bz = H - T * .5
    board(A, rounded(-o, o, 0, bz, 0, 0, 0, 0), lambda Q: np.c_[Q[:, 0] * -1, o + Q[:, 2], Q[:, 1]], lambda p: zuv('flap', p[:, 0] / 2.2 + .5, p[:, 1] / H * .9), lambda p: zuv('inwall', p[:, 0] / 2.2 + .5, p[:, 1] / H), step=.3, edge='flat')
    # glued corner tabs on the inside of the front wall
    for sx in (-1, 1):
        tab = np.array([[0, 0], [.34, .0], [.30, .20], [.27, .245], [0, .26]])
        if sx < 0: tab = tab[::-1] * [-1, 1]
        x0 = -sx * (W - .13)                                    # inner face looks at +y
        pl = lambda Q, x0=x0: np.c_[-Q[:, 0] * 0 + Q[:, 0] + x0, -W + .004 + T * .55 + Q[:, 2], Q[:, 1] + T]
        board(A, tab[::-1] * [1, 1], pl, lambda p: zuv('inwall', p[:, 0] / 2.2 + .3, p[:, 1] / H), lambda p: zuv('inwall', p[:, 0] / 2.2 + .6, p[:, 1] / H), step=.2, thick=T * .55)
    # grease-proof paper: slightly crumpled sheet, corners riding up the walls
    n_ = 34; g = np.linspace(-1, 1, n_); X, Y = np.meshgrid(g, g, indexing='ij'); half = 1.045
    a = .10; ca, sa = math.cos(a * .25), math.sin(a * .25); px, py = half * X, half * Y; e = np.maximum(np.abs(X), np.abs(Y))
    z = T + .004 + .0045 * np.abs(fbm(px, py, 0, 3.0, 3, 77)) + .010 * sstep(.86, 1, e) * (.5 + 1.2 * np.abs(fbm(px, py, 2, 3, 2, 78)))
    V = np.stack([px * ca - py * sa, px * sa + py * ca, z], -1); V[..., :2] = np.clip(V[..., :2], -W + .006, W - .006)
    r = np.hypot(np.maximum(np.abs(V[..., 0]) - (W - RC), 0), np.where(V[..., 1] < 0, np.maximum(-V[..., 1] - (W - RC), 0), 0)); k = np.where((r > RC - .012) & (np.abs(V[..., 0]) > W - RC) & (V[..., 1] < -(W - RC)), (RC - .012) / np.maximum(r, 1e-6), 1)
    V[..., 0] = np.where(k < 1, np.sign(V[..., 0]) * (W - RC + (np.abs(V[..., 0]) - (W - RC)) * k), V[..., 0]); V[..., 1] = np.where(k < 1, -(W - RC) + (V[..., 1] + (W - RC)) * k, V[..., 1])
    vv = V.reshape(-1, 3); ii = np.arange(n_ * n_).reshape(n_, n_); q = np.stack([ii[:-1, :-1], ii[1:, :-1], ii[1:, 1:], ii[:-1, 1:]], -1).reshape(-1, 4); f = np.vstack([q[:, :3], q[:, [0, 2, 3]]])
    A.add(vv, f, zuv('paper', X.ravel() * .5 + .5, Y.ravel() * .5 + .5), vnormals(vv, f)); return A.done()

def build_lid():
    """In world space with the lid closed; the caller moves the origin on the hinge line."""
    A = Acc(); c = .010; o = W - c; zt = H + .003              # lid sits between the walls, top flush with their rim
    sag = lambda x, y: -.012 * np.clip(1 - (x / o) ** 2, 0, 1) * np.clip(1 - (y / o) ** 2, 0, 1) + bump(x, y, 31, .005, 1.3)
    back = W + T
    outline = rounded(-o, o, -o, back - T * .5, RC, RC, 0, 0)
    uvL = lambda p: zuv('lid', p[:, 0] / 2.2 + .5, p[:, 1] / 2.2 + .5) if p.ndim == 2 else None
    def place(P): return np.c_[P[:, :2], zt + P[:, 2] + sag(P[:, 0], P[:, 1])]
    fold = lambda m: (abs(abs(m[0]) - o) < .004 and m[1] > -o + RC) or (abs(m[1] + o) < .004) or m[1] > back - T
    board(A, outline, place, uvL, lambda p: zuv('inlid', p[:, 0] / 2.2 + .5, p[:, 1] / 2.2 + .5), step=.115, fold=fold, edge='flute')
    # tuck-in flaps, rounded lower corners, leaning inwards so that they clear the walls when the lid swings
    def flap(poly, origin, xd, out, lean, seed):
        xd, out = np.array(xd, float), np.array(out, float); dn = np.array([0, 0, -1.]) * math.cos(lean) - out * math.sin(lean); no = np.cross(xd, -dn); no = no if no @ out > 0 else -no
        def pl(P):
            v = -P[:, 1]; w = .010 * fbm(P[:, 0], P[:, 1], seed, 2.2, 2, seed) * (v / .25)
            base = np.asarray(origin) + P[:, 0:1] * xd; z0 = sag(base[:, 0], base[:, 1]); q = base + v[:, None] * dn + (P[:, 2] + w)[:, None] * no; q[:, 2] += z0; return q
        board(A, poly, pl, lambda p: zuv('flap', p[:, 0] / 2.2 + .5, 1 + p[:, 1] / .30), lambda p: zuv('inwall', p[:, 0] / 2.2 + .5, 1 + p[:, 1] / .34), step=.13, edge='flute')
    fw = o - RC - .02
    flap(rounded(-fw, fw, -.235, -T * .4, .10, .10, 0, 0), (0, -o, zt), (1, 0, 0), (0, -1, 0), .15, 51)
    y0, y1 = -o + RC + .02, W - .10; ym, hl = (y0 + y1) / 2, (y1 - y0) / 2
    flap(rounded(-hl, hl, -.225, -T * .4, .17, .06, 0, 0), (-o, ym, zt), (0, 1, 0), (-1, 0, 0), .07, 53)
    flap(rounded(-hl, hl, -.225, -T * .4, .06, .17, 0, 0), (o, ym, zt), (0, -1, 0), (1, 0, 0), .07, 57)
    V, F, U, N = A.done(); return V - np.array([0, YH, ZH]), F, U, N

# ------------------------------------------------------------------ textures
def kraft(w, h, seed, base, dark, light, f=1.):
    x, y = np.meshgrid(np.arange(w) / 560, np.arange(h) / 560); r = np.random.default_rng(seed)
    c = fbm(x, y, 0, 3 * f, 4, seed); fib = fbm(x * .35, y, 0, 60, 3, seed + 1); flute = np.sin(x * TAU_F + .4 * fbm(x, y, 0, 2, 2, seed + 4))
    v = np.clip(.5 + .55 * c + .30 * fib + .06 * flute, 0, 1); col = mix(rgb(dark), rgb(light), v); col = mix(col, rgb(base), .55)
    sp = r.random((h, w)); sp = ndi.gaussian_filter((sp > .9975).astype(float), (.6, 1.3)); sp2 = ndi.gaussian_filter((r.random((h, w)) > .998).astype(float), (1.4, .6))
    col = mix(col, rgb('#5e3d1f'), np.clip(sp * 2.2, 0, .5)); col = mix(col, rgb('#d9b88a'), np.clip(sp2 * 2.0, 0, .45))
    return col, .00035 * fib + .00025 * flute + .0004 * c
TAU_F = 2 * math.pi * 560 / 24

def textures():
    art = f'{WORK}/box_art' + (f'_{STYLE}' if STYLE else '') + '.png'; subprocess.run(['node', REPO + '/blender/box_art.mjs', art, '2360'] if not STYLE else ['node', REPO + '/blender/box_art_styles.mjs', STYLE, art, '2360'], check=True, cwd=REPO)
    C = np.zeros((RES, RES, 3)) + rgb('#a87846'); Hm = np.zeros((RES, RES)); R = np.full((RES, RES), .82)
    def put(z, c, h, r):
        x, y, w, hh = Z[z]; p = 6; c = np.pad(c, ((p, p), (p, p), (0, 0)), 'edge'); h = np.pad(h, p, 'edge'); h = h if h.shape == (hh + 2 * p, w + 2 * p) else np.pad(np.broadcast_to(h[p:-p, p:-p], (hh, w)), p, 'edge'); r = np.pad(np.broadcast_to(r, (hh, w)), p, 'edge')
        C[y - p:y + hh + p, x - p:x + w + p] = c; Hm[y - p:y + hh + p, x - p:x + w + p] = h; R[y - p:y + hh + p, x - p:x + w + p] = r
    out, ins = LOOK['out'], LOOK['ins']
    # lid + print
    x, y, w, h = Z['lid']; c, hm = kraft(w, h, 11, *out); a = np.asarray(Image.open(art).convert('L').resize((int(w * .915),) * 2, Image.LANCZOS)).astype(float)[::-1] / 255
    ink = np.zeros((h, w)); m = (w - a.shape[0]) // 2; ink[m:m + a.shape[0], m:m + a.shape[1]] = 1 - a
    X, Y = np.meshgrid(np.arange(w) / w * 2.2, np.arange(h) / w * 2.2)
    wx, wy = .9 * perlin(X * 60, Y * 60, 0, 3), .9 * perlin(X * 60, Y * 60, 0, 4)
    ink = ndi.map_coordinates(ink, [np.arange(h)[:, None] + wy, np.arange(w)[None] + wx], order=1); ink = np.clip((ndi.gaussian_filter(ink, .7) - .42) / .25, 0, 1)
    edge = np.clip(ink - ndi.gaussian_filter(ink, 3.0), 0, 1); mot = fbm(X, Y, 0, 9, 4, 21); r = np.random.default_rng(4); salt = ndi.gaussian_filter(r.random((h, w)), .8); salt = (salt - salt.mean()) / salt.std()
    fluteband = .5 + .5 * np.sin(X / 2.2 * w / 24 * 2 * math.pi)
    cov = np.clip(.90 + .10 * mot - .30 * sstep(1.5, 2.9, salt + 1.3 * mot) - .05 * fluteband + .10 * edge, 0, .97)
    inkc = mix(rgb(LOOK['ink'][0]), rgb(LOOK['ink'][1]), np.clip(.5 + mot, 0, 1)); c = mix(c, c * inkc * 1.15 * .35 + inkc * .72, ink * cov); hm = hm - .0012 * ndi.gaussian_filter(ink, 1.2)
    er = np.minimum(np.minimum(X, 2.2 - X), np.minimum(Y, 2.2 - Y)); scuff = sstep(.055, .0, er - .025 + .05 * fbm(X, Y, 0, 12, 3, 23)); c = mix(c, rgb(LOOK['edge']), .5 * scuff)
    grease = sstep(.33, .5, fbm(X, Y, 0, 2.6, 2, 27)); c = c * (1 - .10 * grease[..., None]); put('lid', c, hm, np.clip(.86 - .16 * ink * cov, 0, 1))
    for z, sd, pal in (('inlid', 31, ins), ('floor', 32, out), ('wall', 33, out), ('inwall', 34, ins), ('flap', 35, out)):
        x, y, w, h = Z[z]; c, hm = kraft(w, h, sd, *pal)
        if z in ('wall', 'flap'): v = np.linspace(0, 1, h)[:, None]; e = sstep(.10, 0, np.minimum(v, 1 - v) + .06 * fbm(np.arange(w) / 90, np.arange(h)[:, None] / 90, 0, 1, 3, sd + 9)); c = mix(c, rgb(LOOK['edge']), .5 * e)
        put(z, c, hm, .85)
    # grease-proof paper
    x, y, w, h = Z['paper']; X, Y = np.meshgrid(np.arange(w) / w * 2.1, np.arange(h) / h * 2.1); g = fbm(X, Y, 0, 4, 4, 41); np.ones_like(g)
    facet = np.zeros_like(g); rr = np.random.default_rng(45)
    for k in range(9):                                          # straight soft folds, each fading in and out
        an, fq = rr.uniform(0, math.pi), rr.uniform(.8, 3.2); ph = (X * math.cos(an) + Y * math.sin(an)) * fq + rr.uniform(0, 1) + .05 * g
        facet += .020 / fq * np.abs((ph % 1) * 2 - 1) * sstep(-.15, .35, fbm(X, Y, k, 1.3, 2, 60 + k))
    facet = ndi.gaussian_filter(facet, 1.6)
    c = mix(rgb('#ece3d0'), rgb('#f7f1e4'), np.clip(.5 + .6 * g, 0, 1)); gr = sstep(.2, .55, fbm(X, Y, 0, 2.2, 3, 46)); c = mix(c, rgb('#dfcda6'), .30 * gr)
    put('paper', c, .9 * facet + .002 * g, np.clip(.62 - .25 * gr, 0, 1))
    # cut edges: liners + sine flute, dark voids
    x, y, w, h = Z['flute']; v = (np.arange(h) + .5)[:, None] / h; u = np.arange(w)[None]; per = w / round(4.4 / .046); ph = u / per * 2 * math.pi + .5 * perlin(u / 60, v * 0, 0, 51)
    mid = .5 + .33 * np.sin(ph); slope = np.abs(np.cos(ph)); d = np.abs(v - mid) / (1 + 1.3 * slope); fl = 1 - sstep(.055, .10, d); lin_ = np.maximum(sstep(.80, .86, v), sstep(.20, .14, v)); solid = np.maximum(fl, lin_)
    c = mix(rgb('#3d2612'), rgb('#c79c66'), solid); c = c * (1 + .12 * fbm(u / 40, v * 2, 0, 1, 3, 52)[..., None]); put('flute', c, -.004 * (1 - solid), .9)
    x, y, w, h = Z['flat']; v = (np.arange(h) + .5)[:, None] / h; u = np.arange(w)[None] / 50; g = fbm(u, v * 3, 0, 1, 3, 55); lin_ = np.maximum(sstep(.76, .84, v), sstep(.24, .16, v)); c = mix(rgb('#8a6236'), rgb('#c79c66'), np.clip(lin_ + .35 * g, 0, 1)); put('flat', c, -.002 * (1 - lin_), .9)
    N = normal_from_height(Hm, 2.2 / 1240, 1.0)
    return dict(base=np.clip(C, 0, 1), normal=N, rough=R)

def obj(name, V, F, U, N, mat, z=None):
    o = to_obj(name, M(V, F, U[F]), mat); o.data.normals_split_custom_set(N[F].reshape(-1, 3).tolist()); return o

def main():
    t0 = time.time(); reset(); base, lid = build_base(), build_lid(); tex = textures(); n = 'box' + (f'_{STYLE}' if STYLE else ''); m = make_material(n, tex, specular=.35)
    a = obj('box_base', *base, m); b = obj('box_lid', *lid, m); b.location = (0, YH, ZH)
    for o in (a, b): V = np.array([v.co for v in o.data.vertices]); print(' ', o.name, len(o.data.polygons), 'tris', V.min(0).round(3), V.max(0).round(3))
    export_glb(n, [a, b]); dst = REPO + f'/public/models/props/{n}.glb'; os.makedirs(os.path.dirname(dst), exist_ok=True)
    compress(n, dst, 495, RES, 84); print(f'box done in {time.time() - t0:.0f}s')

if __name__ == '__main__': main()
