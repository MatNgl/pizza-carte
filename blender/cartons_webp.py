"""PNG de scripts/cartons.cjs -> public/img/cartons/<style>-ouvert.webp et -ferme.webp, detoures."""
import os, sys
from PIL import Image
src, dst = sys.argv[1:3]
for box, style in (('box', 'brace-viva'), ('box_nerofumo', 'nerofumo'), ('box_corso', 'corso'), ('box_giro', 'giro')):
    for k, size in (('ouvert', 820), ('ferme', 420)):
        im = Image.open(f'{src}/{box}-{k}.png').convert('RGBA'); im = im.crop(im.getchannel('A').point(lambda v: 255 * (v > 30)).getbbox())
        im.thumbnail((size, size), Image.LANCZOS); f = f'{dst}/{style}-{k}.webp'; im.save(f, quality=80, alpha_quality=80, method=6); print(style, k, im.size, os.path.getsize(f) // 1024, 'KB')
