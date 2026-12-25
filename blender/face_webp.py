"""PNG de scripts/face.cjs -> public/img/face/<id>.webp (900 px) et <id>-s.webp (192 px) : carre, la boisson centree, haute de 96 %."""
import sys, glob, os
import numpy as np
from PIL import Image
src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True)
for f in sorted(glob.glob(src + '/*.png')):
    im = Image.open(f).convert('RGBA'); a = np.array(im)[..., 3]; ys, xs = np.where(a > 12)
    h = np.ptp(ys) + 1; r = h / 0.96 / 2; cx, cy = (xs.min() + xs.max() + 1) / 2, (ys.min() + ys.max() + 1) / 2; n = os.path.basename(f)[:-4]
    im = im.crop([round(v) for v in (cx - r, cy - r, cx + r, cy + r)])
    im.resize((900, 900), Image.LANCZOS).save(f'{dst}/{n}.webp', quality=84, alpha_quality=88, method=6)
    im.resize((192, 192), Image.LANCZOS).save(f'{dst}/{n}-s.webp', quality=80, alpha_quality=86, method=6)
    print(n, h, os.path.getsize(f'{dst}/{n}.webp') // 1024, 'Ko')
