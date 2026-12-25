"""PNG de scripts/dessus.cjs -> public/img/dessus/<id>.webp (720 px) et <id>-s.webp (192 px), detoures au bord de la pizza."""
import sys, glob, os
import numpy as np
from PIL import Image
src, dst = sys.argv[1:3]
for f in sorted(glob.glob(src + '/*.png')):
    im = Image.open(f).convert('RGBA'); a = np.array(im); a[850:, :, 3] = 0; a[860:] = 0          # the harness writes its log down there
    ys, xs = np.where(a[..., 3] > 40); cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2; r = max(np.ptp(xs), np.ptp(ys)) / 2 + 3
    yy, xx = np.mgrid[:a.shape[0], :a.shape[1]]; edge = r - np.maximum(abs(xx - cx), abs(yy - cy)); soft = a[..., 3] < 200      # a shadow fades out before the edge of the picture
    a[..., 3] = np.where(soft, a[..., 3] * np.clip(edge / (r * .10), 0, 1) ** 1.5, a[..., 3]).astype('uint8')
    im = Image.fromarray(a).crop([round(v) for v in (cx - r, cy - r, cx + r, cy + r)]); n = os.path.basename(f)[:-4]
    im.resize((720, 720), Image.LANCZOS).save(f'{dst}/{n}.webp', quality=80, alpha_quality=80, method=6)
    im.resize((192, 192), Image.LANCZOS).save(f'{dst}/{n}-s.webp', quality=78, alpha_quality=80, method=6)
    print(n, round(r), os.path.getsize(f'{dst}/{n}.webp') // 1024, 'KB')
