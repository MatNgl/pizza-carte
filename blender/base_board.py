"""Round olive wood board (props/board.glb): solid wood figure evaluated in 3D so the rim shows real end grain.
/home/user/bl/venv/bin/python blender/base_board.py [--n 2048]"""
import sys, os, argparse, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base_lib import *
SRC = '/home/user/bl/base/src'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TH = .115


def build(N, spp):
    rng = np.random.default_rng(5)
    def knots(th):
        R = 1.25 + .006 * ring_noise(rng, th, 2, 7, .7); b = .020 + .005 * ring_noise(rng, th, 1, 12, .4)
        o = np.ones_like(th)
        pts = [(0 * o, 0 * o), (.6 * o, 0 * o), (R - 2.4 * b, 0 * o), (R - b, -.10 * b), (R - .28 * b, -.42 * b), (R, -1.35 * b), (R + .002, -TH * .5 * o),
               (R, -TH + 1.2 * b), (R - .3 * b, -TH + .4 * b), (R - b, -TH * o), (R - .08, -TH * o)]
        return np.array([p[0] for p in pts]), np.array([p[1] for p in pts])
    S = Surface(N, knots, 3, 9); nz = Noise(N, S.dom, 77); g = lambda a, s: blur(a, s / S.px)
    x, y, z = [S.P0[..., i] for i in range(3)]
    end = smooth(.35, .9, np.abs(S.N0[..., 0])) ; side = 1 - smooth(.3, .8, S.N0[..., 1])
    def aniso(img, sx, off=0.):                      # stretch the noise along the fibre (x)
        return ndi.map_coordinates(img, [((z + .9 * y * side) / S.dom + .5) * N, ((x * sx + off) / S.dom + .5) * N], order=1, mode='grid-wrap').astype(F)
    lo = aniso(nz(.7, .3, .6), .55); md = aniso(nz(.25, .10, .5), .30); fi = aniso(nz(.03, .010, .3), .06); fi2 = aniso(nz(.012, .0045, .1), .05)
    # olive figure: rings around an off-centre, wandering pith below the slab
    zz = z - .22 + .16 * np.sin(1.5 * x + .6) + .05 * lo; yy = y + .62 + .10 * lo * .6
    rr = np.hypot(zz * .92, yy) + .020 * md + .0022 * fi
    # two small knots pull the grain around them
    knot = np.zeros_like(rr)
    for kx, kz, kr in ((-.62, .52, .055), (.78, -.38, .036)):
        q = np.hypot((x - kx) / 1.9, z - kz) / kr; rr += .055 * np.exp(-q * .55) * np.sign(kz); knot = np.maximum(knot, np.exp(-(q / .8) ** 2) * (1 - side))
    ph = rr / .047 + .5 * nz(1.2, .5)
    f = ph - np.floor(ph); idx_r = np.floor(ph)
    hsh = np.modf(np.abs(np.sin(idx_r * 12.9898) * 43758.5453))[0].astype(F)
    aa = np.clip(1 - np.hypot(*np.gradient(ph)) * 1.2, 0, 1)
    late = (smooth(.25, .93, f) * smooth(1.0, .955, f)) * (.35 + .65 * hsh) * aa
    heart = smooth(.35, 1.5, .8 * lo + .9 * aniso(nz(.4, .15, .5), .22) + .5 * md)            # dark smoky olive veins
    T = .34 + .10 * lo + .05 * fi + .035 * fi2 + .30 * late + .30 * heart * (.6 + .4 * late) + .4 * knot
    col = ramp(T, [(0, '#d9b67f'), (.25, '#c69a5f'), (.45, '#a87641'), (.65, '#7f5029'), (.85, '#553018'), (1.1, '#331b0d')])
    pores = smooth(1.5, 2.3, aniso(nz(.010, .004, .1), .10)) * (1 - side * end)
    eg = smooth(1.2, 2.0, nz(.008, .0035, .1)) * end * side
    col = tint(col, '#3c2110', np.clip(pores * .45 + eg * .6, 0, 1)); col = col * (1 - .22 * (end * side))[..., None]
    d = -.0010 * late - .0011 * pores - .0015 * eg + .0005 * fi + .0006 * lo + .0022 * knot
    # radial checks opening from the end grain
    for a0, ln in ((.18, .30), (3.02, .22), (3.33, .13), (-.21, .12)):
        zc = 1.25 * np.sin(a0) + .012 * lo + .004 * md; along = smooth(1.25 - ln, 1.25, np.abs(x)) * (np.sign(x) == np.sign(np.cos(a0)))
        w = np.exp(-((z - zc) / (.0009 + .0028 * along)) ** 2) * along; d -= .010 * w; col = tint(col, '#1d0f07', w * .85)
    # knife marks
    cut = np.zeros((N, N), F); pale = np.zeros((N, N), F)
    for _ in range(150):
        a, r = rng.uniform(0, 6.28), 1.05 * np.sqrt(rng.random()); cx, cz = r * np.cos(a), r * np.sin(a)
        an = rng.normal(.7, .5) if rng.random() < .7 else rng.uniform(0, 3.14); L = .05 + .32 * rng.random() ** 2; cv = rng.normal(0, .25)
        u = (S.X - cx) * np.cos(an) + (S.Z - cz) * np.sin(an); m = np.abs(u) < L
        v = -(S.X[m] - cx) * np.sin(an) + (S.Z[m] - cz) * np.cos(an) - cv * u[m] ** 2
        s = np.exp(-(v / .0013) ** 2) * np.sqrt(np.clip(1 - (u[m] / L) ** 2, 0, 1)) * rng.uniform(.25, 1)
        cut[m] = np.maximum(cut[m], s)
    cut *= 1 - side; d -= .0016 * cut; col = tint(col, '#5a3a1f', cut * .35)
    # wear: rounded, paler arris with dents; grime in the hollows
    r = np.hypot(x, z)
    arris = np.exp(-((S.N0[..., 1] - .55) / .33) ** 2) * smooth(-.4, 1.2, nz(.22, .06, .6)); col = tint(col, '#d3aa75', arris * .38)
    dent = smooth(1.2, 2.2, nz(.09, .03, .4)) * smooth(1.12, 1.24, r); d -= .006 * dent; col = tint(col, '#5b3a20', dent * .3)
    # oily, darker working area and toast marks of the peel
    ring_b = np.exp(-((r - .985 - .012 * lo) / .035) ** 2) * smooth(.2, 1.3, nz(.45, .15, .6)); col = tint(col, '#3a1e0e', ring_b * .42)
    bn = nz(.16, .035, .8)
    for bx, bz, br, k in ((1.02, .52, .20, .9), (-.95, -.68, .15, .75), (.25, 1.13, .12, .6), (-1.17, .28, .09, .8)):
        q = np.hypot((x - bx) / 1.5, z - bz) / br + .22 * bn; b_ = smooth(1.05, .25, q) * k
        col = tint(col, '#5a2e14', smooth(0, .5, b_) * .6); col = tint(col, '#20120b', smooth(.35, .95, b_) * .8); d -= .0012 * smooth(.4, .9, b_)
    # flour: dust in the grain, smears, crumbs
    zone = smooth(.7, 2.6, .8 * nz(.34, .05, .9) + .9 * smooth(.85, 1.15, r)) * (1 - side)
    dust = zone * np.clip(.10 + .55 * smooth(.2, 1.6, nz(.014, .004, .3)) + .5 * late + .9 * pores, 0, 1)
    fleck = smooth(2.7, 3.1, nz(.011, .004, .1) + 1.0 * zone) * (1 - side)
    fl = np.clip(dust * .50 + fleck * .6, 0, .75); col = tint(col, '#eadfc8', fl); d += .0005 * fleck
    rough = np.clip(.50 + .06 * fi + .08 * lo * .5 - .06 * late + .25 * fl + .12 * end * side + .10 * cut + .05 * nz(.2, .06), .3, 1)
    d = mix(np.minimum(d - .0012, 0), d, side)          # the top never rises above y=0
    P = S.P0 + S.N0 * d[..., None]; Nhi = grid_normal(P)
    cav = np.clip((d - g(d, .006)) / .002, -1, 1); col = np.clip(col * (1 + .12 * cav)[..., None], 0, 1)
    ao = bake_ao(P, S.t <= 1.02, size=512, samples=spp, stride=max(1, N // 512), ground=-TH - .004) if spp else np.ones((N, N), F)
    te = 1.19 / S.L
    rings = [(0, 1), (te * .12, 24), (te * .3, 48), (te * .5, 96), (te * .7, 96), (te * .86, 192), (te * .94, 192)] + [(t, 192) for t in np.linspace(te, 1, 15)]
    pos, nr, uv, idx = radial_mesh(P, rings, S.r_end, sigma=lambda t, s: 2 if t > te else 6)
    fix = pos[:, 1] == F(.002); pos[fix, 1] = -TH
    nm, hit = tangent_normals(Nhi, pos, nr, uv, idx, N)
    gg = (np.arange(N) + .5) / N; V, U = np.meshgrid(gg, gg, indexing='ij'); um = np.hypot(U - UNDER_C, V - UNDER_C) / UNDER_R < 1.12
    s_ = 2.5 / (2 * UNDER_R); uc = np.stack([ndi.map_coordinates(g(col[..., i], .008), [((V - UNDER_C) * -.9 * 2 * .4 / UNDER_R / 2 + .5) * N, ((U - UNDER_C) * .9 * .4 / UNDER_R + .5) * N], order=1) for i in range(3)], -1) * .8
    col = np.where(um[..., None], uc, col); rough = np.where(um, .7, rough); ao = np.where(um, .85, ao); nm[um] = (0, 0, 1)
    i = tuple(ndi.distance_transform_edt(~((S.t < 1) | um), return_distances=False, return_indices=True))
    col, rough, ao, nm = col[i], rough[i], ao[i], nm[i]
    dead = ndi.distance_transform_edt(~((S.t < 1) | um)) > 16
    col[dead] = col[S.t < 1].mean(0); rough[dead] = .6; ao[dead] = 1; nm[dead] = (0, 0, 1)
    maps = {k: f'{SRC}/board_{f}.png' for k, f in (('base', 'baseColor'), ('normal', 'normal'), ('orm', 'orm'))}
    png(srgb(col), maps['base']); png(nm * .5 + .5, maps['normal']); png(np.stack([ao, rough, 0 * ao], -1), maps['orm'])
    write_glb(f'{SRC}/board.glb', 'board', pos, nr, uv, idx, maps, name='board')
    print('[board] tris', len(idx), 'y', pos[:, 1].min(), pos[:, 1].max(), 'r', np.hypot(pos[:, 0], pos[:, 2]).max())


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--n', type=int, default=2048); ap.add_argument('--spp', type=int, default=32); ap.add_argument('--no-ship', action='store_true')
    a = ap.parse_args(); os.makedirs(SRC, exist_ok=True); build(a.n, a.spp)
    if not a.no_ship:
        subprocess.run([sys.executable, os.path.join(ROOT, 'blender/base_ship.py'), f'{SRC}/board.glb', f'{ROOT}/public/models/props/board.glb', '56', '30', '26'], check=True)
