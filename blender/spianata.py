"""Quatorze tranches de spianata, quatorze formes : coupelles, dos bombés, plates, ovales, petites, entamées au couteau, fendue.
   Repris tel quel de MatNgl/pizza-design (0e91da1). mkdir -p /home/user/bl/deli/out, puis
   /home/user/bl/venv/bin/python blender/spianata.py, puis copier /home/user/bl/deli/out/salami.glb dans public/models/toppings/
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deli_lib import *
from deli import polar_noise, bubbles
from scipy.interpolate import LinearNDInterpolator

G, RES = 4, 384   # grille de l'atlas, texels par tranche
ang = lambda th, a: (th - a + math.pi) % (2 * math.pi) - math.pi

# r : rayon ; ov : allongement ; bord(th) : pente au bord, + relevé, - retombant ; bande : largeur qui se courbe ; bosse : dos bombé au centre
# retiree : écartée du rendu ; elle reste ici pour que les autres gardent leur place dans l'atlas et sur la pizza
# coupe (angle, distance au centre / r) : tranchée au couteau ; fente (angle, profondeur, largeur) ; pli : distance du repli / r ; gras, ton, grille : matière
F = [
 dict(nom='grande ovale à plat', r=.136, ov=1.24, bord=lambda t: .30 * np.cos(2 * t + .4) + .10, bande=.40, gras=1.15, grille=.35),
 dict(nom='dos bombé', r=.126, ov=1.06, bord=lambda t: -.62 - .22 * np.cos(t - 1), bande=.46, bosse=.10, gras=.95, grille=.7),
 dict(nom='entamée au couteau', r=.134, ov=1.05, bord=lambda t: .75 * np.clip(np.cos(t - 2.6), 0, 1) + .04, bande=.40, coupe=(-.5, .42), gras=1.0, grille=.45),
 dict(nom='coupelle', r=.120, ov=1.03, bord=lambda t: 1.05 + .30 * np.cos(2 * t + 1), bande=.32, gras=1.0, grille=.75),
 dict(nom='chips', r=.128, ov=1.12, bord=lambda t: .58 * np.cos(2 * t - .6) - .06, bande=.58, gras=.85, grille=.6),
 dict(nom='repliée', r=.130, ov=1.10, bord=lambda t: .18 * np.cos(3 * t), bande=.40, pli=.50, gras=1.0, grille=.5, retiree=True),
 dict(nom='un bord relevé', r=.122, ov=1.0, bord=lambda t: 1.35 * np.clip(np.cos(t + .8), 0, 1) ** 1.5 - .16, bande=.48, gras=1.2, grille=.65),
 dict(nom='plate ronde', r=.114, ov=1.05, bord=lambda t: .13 * np.cos(3 * t + 1) - .05, bande=.35, gras=.8, grille=.25),
 dict(nom='fendue', r=.122, ov=1.10, bord=lambda t: .34 + .30 * np.cos(t - 2), bande=.36, fente=(-1.9, .46, .055), gras=1.05, grille=.55),
 dict(nom='demi-tranche', r=.132, ov=1.05, bord=lambda t: .42 * np.clip(np.cos(t - 1.2), -.3, 1), bande=.40, coupe=(-1.94, .10), gras=1.0, grille=.5),
 dict(nom='bombée ovale', r=.112, ov=1.26, bord=lambda t: -.48 + .26 * np.cos(2 * t), bande=.50, bosse=.08, gras=1.15, grille=.6),
 dict(nom='petite plate', r=.086, ov=1.08, bord=lambda t: .10 + .16 * np.cos(2 * t + 2), bande=.40, gras=.9, grille=.4),
 dict(nom='petite coupelle', r=.082, ov=1.0, bord=lambda t: 1.15 + .25 * np.cos(2 * t), bande=.42, gras=1.0, grille=.95),
 dict(nom='petite bombée', r=.090, ov=1.14, bord=lambda t: -.55 + .15 * np.cos(t), bande=.55, bosse=.12, gras=1.1, grille=.8),
 dict(nom='talon', r=.104, ov=1.10, bord=lambda t: .30 * np.cos(2 * t + 1.2) + .06, bande=.45, coupe=(.9, .22), gras=1.25, grille=.6),
]

def viande(X, Y, seed, gras, ton):
    """La chair validée (rouge brique, grains de gras fins), avec plus ou moins de gras et une teinte propre à chaque tranche."""
    def grains(sp, lo, hi, prob, sd, wf, wa):
        wx = X + wa * fbm(X, Y, 1, wf, 3, sd); wy = Y + wa * fbm(X, Y, 2, wf, 3, sd + 1)
        d, i, rnd, _ = worley(wx, wy, sp, sd + 2, k=3); f = np.full(X.shape, -9.)
        for j in range(3):
            q = rnd[i[..., j]]; f = np.maximum(f, np.where(q < prob, lo + (hi - lo) * (q / prob) ** 2.2, -1) - d[..., j])
        return f
    n = fbm(X, Y, 3, 150, 3, seed + 4); nl = fbm(X, Y, 3, 26, 3, seed + 14); nb = fbm(X, Y, 6, 9, 2, seed + 15)
    f1 = sstep(-.0008, .0010, grains(.0136, .0020, .0057 * (.75 + .25 * gras), min(.95, .78 * gras), seed, 100, .013) + .0012 * n)
    gros = sstep(-.0008, .0012, grains(.034, .0040, .0088, .30 * gras, seed + 50, 70, .012) + .0016 * n)   # quelques éclats plus gros, irréguliers
    f2 = sstep(-.0007, .0012, grains(.0068, .0004, .0020, .55, seed + 30, 160, .005))
    fat = np.maximum(np.maximum(f1, gros) * np.clip(.90 + .5 * nl, .55, 1), .50 * f2)
    meat = mix(rgb('#8c2414'), rgb('#c0432a'), np.clip(.48 + ton + .75 * nl + .45 * n + .45 * nb, 0, 1))
    fatc = mix(rgb('#e09a66'), rgb('#f8d8b4'), np.clip(.45 + .8 * nl + .5 * n, 0, 1))
    return mix(meat, fatc, .88 * fat), -.00025 * fat + .0004 * n + .0008 * nl, fat

def tranche(f, k):
    seed = 401 + 13 * k; r0 = f['r']; rng = np.random.default_rng(seed); ton = float(rng.uniform(-.16, .14))
    pn = polar_noise(seed, .050, 1.0, 3); pf = polar_noise(seed + 1, .022, 7, 3); a, b = r0 * f['ov'] ** .5, r0 / f['ov'] ** .5; tourne = rng.uniform(0, 3.14)
    def rf(th):
        r = 1 / np.sqrt((np.cos(th - tourne) / a) ** 2 + (np.sin(th - tourne) / b) ** 2) * (1 + pn(th) + pf(th))
        if 'coupe' in f:  # trait de couteau : presque droit, angles à peine émoussés
            t0, d = f['coupe']; c = np.cos(ang(th, t0)); droite = np.where(c > .02, d * r0 * (1 + .02 * np.sin(7 * th)) / np.maximum(c, .02), 9.); r = np.where(droite < 3 * r0, smin(r, np.minimum(droite, 3 * r0), .010), r)
        if 'fente' in f: t0, p, w = f['fente']; e = ang(th, t0); r = r * (1 - p * np.exp(-np.abs(np.where(e > 0, e, e * .55) / w) ** 1.2) + .05 * np.exp(-((e - .22) / .12) ** 2))  # une déchirure, un bord plus long que l'autre
        return r
    th_ = np.linspace(-math.pi, math.pi, 1441); S = Sheet(rf, 2.26 * rf(th_).max(), RES, ((k % G) / G, (k // G) / G, 1 / G)); X, Y, D, TH = S.X, S.Y, S.D, S.TH; Dp = np.maximum(D, 0)
    P, tri, nr = S.triangulate(int(84 * (r0 / .12) ** .5) + (16 if 'fente' in f or 'coupe' in f else 0), .0125, ((.005, .95), (.013, .9)), seed)
    th = np.arctan2(P[:, 1], P[:, 0]); r = np.hypot(P[:, 0], P[:, 1]); rm = 1 / np.sqrt((np.cos(th - tourne) / a) ** 2 + (np.sin(th - tourne) / b) ** 2)
    # courbure le long du rayon : pente nulle au centre, puis celle du bord ; elle varie tout autour
    pente = f['bord'](th) + .22 * fbm(np.cos(th) * 1.4, np.sin(th) * 1.4, seed, 1, 3, seed + 5) * 1.6
    ns = 60; u = (np.arange(ns) + .5) / ns; q = r[:, None] * u / rm[:, None]; g = np.clip((q - (1 - f['bande'] * 1.8)) / (f['bande'] * 1.8), 0, 1) ** 1.25
    sl = pente[:, None] * g - f.get('bosse', 0) * 3 * np.sin(np.clip(q, 0, 1) * math.pi); ds = (r / ns)[:, None]; ro = (np.cos(sl) * ds).sum(1); z = (np.sin(sl) * ds).sum(1); dv = S.sample(D, P)
    z = z + .0062 * fbm(P[:, 0], P[:, 1], seed, 11, 2, seed + 8) + .0026 * fbm(P[:, 0], P[:, 1], seed, 32, 2, seed + 7)
    fr = polar_noise(seed + 9, 1., 5.5, 3)(th); z = z + (.0052 * np.clip(.25 + fr, -.5, 1.2) + .0016) * sstep(.017, .001, dv)   # bord souple, froncé par la cuisson
    mid = np.c_[ro * np.cos(th), ro * np.sin(th), z]
    if 'pli' in f:  # un pan se rabat sur la tranche
        s0 = f['pli'] * r0; c, s_ = math.cos(.7), math.sin(.7); Q = np.c_[P[:, 0] * c + P[:, 1] * s_, -P[:, 0] * s_ + P[:, 1] * c]
        def pli(s, y): e = s - s0 - .10 * y; return .10 * np.sin(s * 21 + 1) * (e < 0) + 3.05 * sstep(-.017, .017, e) - .14 * sstep(.02, .05, e)
        m2 = bend(Q, pli); m2[:, 2] += .004 * fbm(P[:, 0], P[:, 1], seed, 11, 2, seed + 8) * (Q[:, 0] < s0); mid = m2; z = mid[:, 2]
    lev = np.quantile(mid[:, 2], .12 if f['bord'](th).mean() < -.2 else .20); mid[:, 2] = np.logaddexp(mid[:, 2] / .0016, lev / .0016) * .0016
    m = shell(S, P, tri, nr, mid, .0082 * (.62 + .38 * sstep(0, .010, dv))); m.V[:, :2] -= (m.V[:, :2].max(0) + m.V[:, :2].min(0)) / 2; m.V[:, 2] -= m.V[:, 2].min()
    zf = np.nan_to_num(LinearNDInterpolator(P, z)(X, Y), nan=.1); zf = ndi.gaussian_filter(zf, 2.4)
    col, H, fat = viande(X, Y, seed, f['gras'], ton); n = fbm(X, Y, 8, 45, 3, seed + 10); gl = fbm(X, Y, 12, 11, 3, seed + 12)
    pool = sstep(-.0030, .0026, lev + .0018 + .0020 * n - zf) * sstep(.012, .034, Dp) * sstep(-.75, -.20, gl)      # l'huile reste dans les creux et sur le plat
    hot = np.clip(f['grille'] + 1.1 * polar_noise(seed + 20, 1., 1.6, 3)(TH) + .5 * gl, 0, 1)
    if 'coupe' in f: t0, d = f['coupe']; hot = hot * (.25 + .75 * sstep(.004, .03, d * r0 - (X * math.cos(t0) + Y * math.sin(t0))))   # la coupe est plus fraîche que le bord d'origine
    rim = np.exp(-Dp / (.0055 + .016 * hot)) * np.clip(.80 + .5 * n, .4, 1)
    col = mix(col, col * np.array([.90, .80, .76]) + np.array([.02, .012, .008]), .74 * rim * (.40 + .60 * hot))
    haut = sstep(.010, .026, zf - lev) * np.clip(.2 + f['grille'], 0, 1); col = mix(col, col * np.array([.90, .79, .72]), .55 * haut * np.clip(.6 + n, 0, 1))   # ce qui dépasse grille davantage
    bl = sstep(.22, .55, fbm(X, Y, 11, 20, 3, seed + 11)) * (1 - pool); col = mix(col, col * np.array([.88, .80, .76]), .40 * bl)
    oil = np.clip(col * np.array([1.04, .92, .72]) + np.array([.045, .030, .0]), 0, 1); col = mix(col, oil, np.maximum(.60 * pool, .30))
    H = H + .0011 * bubbles(S, seed + 6, .0175, .50, .0022, .0075) * (1 - pool) + .0006 * n; H = H * (1 - .78 * pool)
    wet = sstep(-.20, .35, gl); rough = .37 - .10 * wet + .05 * n + .05 * rim - .03 * fat
    return m, np.clip(col, 0, 1), normal_from_height(H, S.px), np.clip(mix(rough, .24 + .04 * n, .85 * pool), .21, .48)

def grille(L):
    vide = np.zeros_like(L[0]); L = L + [vide + L[0].mean()] * (G * G - len(L))
    return atlas([(k // G * RES, k % G * RES, a) for k, a in enumerate(L)], G * RES)

if __name__ == '__main__':
    T = [tranche(f, k) for k, f in enumerate(F)]; meshes = [t[0] for t in T]
    base, rough = grille([t[1] for t in T]), grille([t[3] for t in T]); nrm = atlas([(k // G * RES, k % G * RES, a) for k, a in enumerate([t[2] for t in T] + [np.dstack([np.zeros((RES, RES))] * 2 + [np.ones((RES, RES))])])], G * RES)
    L = bake_light(meshes, G * RES, (.42, .10, .05), sss=.015, radius=(1, .35, .18), ground=(.6, .32, .14), samples=40)
    reset(); mat = make_material('salami', dict(base=srgb(lin(base) * np.clip(L * 1.12, .62, 1.12)), normal=nrm, rough=rough), specular=.42, clearcoat=.16, cc_rough=.36); objs = []
    for k, m in enumerate(meshes):
        o = to_obj('salami_' + chr(97 + k), m, mat); objs.append(o); e = np.ptp(m.V, axis=0); print(f"  {o.name} {F[k]['nom']} : {len(m.F)} triangles, {e[0]:.3f} x {e[1]:.3f}, haut {e[2]:.3f}")
    export_glb('salami', objs); export_glb('salami', [o for o, f in zip(objs, F) if not f.get('retiree')], f'{SRC}/salami_site.glb'); compress('salami_site', '/home/user/bl/deli/out/salami.glb', 900, G * RES, 90)
