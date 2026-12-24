"""Round cafe table of the style « Corso » (props/table_corso.glb): Venetian terrazzo top, brass rim.
Top surface just under y=0, radius 1.46. /home/user/bl/venv/bin/python blender/table.py"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deli_lib import *
from PIL import ImageDraw

N = 2048; R = 1.46; RB = 1.40; TH = .085; TOP = -.004; S = 2 * 1.5 / N      # brass from RB to R


def terrazzo():
    """Marble chips thrown by decreasing size, each where nothing lies yet: dense, never overlapping."""
    rng = np.random.default_rng(8); k = 2; M_ = N * k
    pal = [('#2f5a49', .15), ('#a8553a', .09), ('#cfa468', .15), ('#a7a59c', .22), ('#d9b3a2', .15), ('#f8f4ea', .16), ('#6f7d74', .08)]
    cols = np.array([rgb(c) for c, _ in pal]); w = np.array([p for _, p in pal]); w /= w.sum()
    im = Image.new('L', (M_, M_), 0); dr = ImageDraw.Draw(im); occ = np.zeros((N // 4, N // 4), bool); q = N // 4; px = 3.0 / q
    gy, gx = np.mgrid[:q, :q]
    for size, tries in ((.052, 420), (.036, 1500), (.024, 3600), (.014, 9000), (.0075, 16000)):
        for _ in range(tries):
            x, y = rng.uniform(-1.46, 1.46, 2); r = size * rng.uniform(.7, 1.25); i, j = int((x + 1.5) / px), int((y + 1.5) / px); e = int(np.ceil((r * 1.02 + .004) / px))
            a, b, c, d = max(j - e, 0), j + e + 1, max(i - e, 0), i + e + 1
            sub = occ[a:b, c:d]; disc = (gx[a:b, c:d] - i) ** 2 + (gy[a:b, c:d] - j) ** 2 <= e * e
            if (sub & disc).any(): continue
            sub |= disc
            n = rng.integers(5, 9); t = np.sort(rng.uniform(0, 6.283, n)); rr = r * rng.uniform(.72, 1.1, n); st = rng.uniform(.62, 1); an = rng.uniform(0, 3.14)
            u, v = rr * np.cos(t), rr * np.sin(t) * st; pts = np.c_[x + u * np.cos(an) - v * np.sin(an), y + u * np.sin(an) + v * np.cos(an)]
            dr.polygon([tuple(p) for p in ((pts + 1.5) / 3 * M_)], fill=int(rng.choice(len(pal), p=w)) + 1)
    idx = np.asarray(im); lut = np.vstack([rgb('#e9e2d3')[None], cols]); lut = lin(lut)
    c = lut[idx].reshape(N, k, N, k, 3).mean((1, 3)); chip = (idx > 0).reshape(N, k, N, k).mean((1, 3))
    return c, chip


def main():
    X, Y = np.meshgrid((np.arange(N) + .5) * S - 1.5, (np.arange(N) + .5) * S - 1.5); r = np.hypot(X, Y); th = np.arctan2(Y, X)
    c, chip = terrazzo()
    c = c * (1 + .10 * fbm(X, Y, 0, 9, 4, 3) + .05 * fbm(X, Y, 0, 60, 2, 4))[..., None]
    vein = np.exp(-(fbm(X * 1.1, Y, 0, 7, 4, 9) / .035) ** 2) * chip; c = mix(c, c * .75, vein * .35)
    stain = sstep(.1, .5, fbm(X, Y, 0, 1.1, 3, 12)); c = c * (1 - .05 * stain[..., None])
    rough = .25 + .05 * fbm(X, Y, 0, 5, 3, 15) + .06 * (1 - chip); hgt = -.0004 * (1 - chip) + .0002 * fbm(X, Y, 0, 40, 2, 16)
    br = sstep(RB - .001, RB + .001, r); sc = fbm(th * 1.5, r * 220, 0, 1, 3, 21)
    c = mix(c, lin(rgb('#c79a4e')) * (1 + .22 * sc[..., None] + .15 * fbm(X, Y, 0, 4, 3, 22)[..., None]), br)
    rough = rough * (1 - br) + br * (.30 + .10 * sc); hgt = hgt * (1 - br) + br * .0004 * sc
    seam = np.exp(-((r - RB) / .0035) ** 2); c = mix(c, c * .3, seam); hgt -= .003 * seam
    gy, gx = np.gradient(hgt, S); nn = np.stack([-gx, -gy, np.ones_like(X)], -1); nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
    tex = dict(base=srgb(c), normal=nn, rough=np.clip(rough, .16, 1), metal=br * .92)
    # lathe: flat top, rounded brass edge, short apron
    n = 160; b = .022; a = np.linspace(0, np.pi / 2, 7)
    prof = [(0, TOP), (.5, TOP), (RB, TOP)] + [(R - b + b * np.sin(t), TOP - b + b * np.cos(t)) for t in a] + [(R, TOP - TH + .01), (R - .01, TOP - TH), (R - .1, TOP - TH)]
    t = np.arange(n) / n * 2 * np.pi; V = [[0, 0, TOP]]; F = []; UVr = [0]
    for i, (rr, z) in enumerate(prof[1:]):
        V += [[rr * math.cos(q), rr * math.sin(q), z] for q in t]; UVr += [min(rr, R - .004) - (.0 if i < 3 else 0)] * n
        s = 1 + i * n; k = np.arange(n); j = (k + 1) % n
        if i == 0: F.append(np.stack([0 * k, s + k, s + j], 1))
        else: p = s - n; F += [np.stack([p + k, s + k, s + j], 1), np.stack([p + k, s + j, p + j], 1)]
    V = np.array(V); F = np.vstack(F); ang = np.arctan2(V[:, 1], V[:, 0]); ur = np.array(UVr); uv = np.c_[(ur * np.cos(ang) + 1.5) / 3, (ur * np.sin(ang) + 1.5) / 3]
    reset(); m = make_material('table_corso', tex, specular=.5); export_glb('table_corso', [to_obj('table', M(V, F, uv[F]), m)])
    compress('table_corso', f'{REPO}/public/models/props/table_corso.glb', 460, 2048, 80); print('tris', len(F))


if __name__ == '__main__': main()
