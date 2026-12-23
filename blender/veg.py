"""Plant toppings. Rebuild everything:
     /home/user/bl/venv/bin/python blender/veg.py            (all: model + bake + export + compress)
     /home/user/bl/venv/bin/python blender/veg.py basil olive   (some)
   Proofs: /home/user/bl/venv/bin/python blender/veg_shot.py basil
"""
import sys, os, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import veg_core as C
import veg_leaves, veg_slices, veg_bodies

BUILD = {**veg_leaves.BUILD, **veg_slices.BUILD, **veg_bodies.BUILD}
SIZES = {'caper': '512,512,256', **{k: '1024,1024,512' for k in BUILD if k != 'caper'}}

if __name__ == '__main__':
    os.makedirs(C.WORK, exist_ok=True); os.makedirs(C.SRC, exist_ok=True); os.makedirs(C.OUT, exist_ok=True)
    names = [a for a in sys.argv[1:] if not a.startswith('-')] or list(BUILD)
    for n in names:
        BUILD[n]()
        subprocess.check_call(['node', os.path.join(C.HERE, 'veg_pack.mjs'), f'{n}:{SIZES[n]}'], cwd=C.REPO)
        subprocess.check_call(['node', os.path.join(C.HERE, 'veg_check.mjs'), n], cwd=C.REPO)      # fails on an inside-out mesh
