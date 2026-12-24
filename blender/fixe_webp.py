"""PNG incline de scripts/dessus.cjs (parametre &incline) -> public/img/<id>.webp, au meme cadrage que les pizzas."""
import sys, glob, os
import numpy as np
from PIL import Image
src, dst = sys.argv[1:3]
for f in sorted(glob.glob(src + '/*.png')):
    a = np.array(Image.open(f).convert('RGBA')); a[860:] = 0; ys, xs = np.where(a[..., 3] > 40)
    im = Image.fromarray(a).crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)); im.thumbnail((1134, 1134), Image.LANCZOS)
    k = min(1134 / im.width, 1134 / im.height); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    S = Image.new('RGBA', (1200, 1200)); S.paste(im, ((1200 - im.width) // 2, (1200 - im.height) // 2)); n = os.path.basename(f)[:-4]; S.save(f'{dst}/{n}.webp', quality=84, method=6); print(n, im.size)
