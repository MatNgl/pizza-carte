"""Carte de hauteur de chaque base (1024 x 1024, float32, vue de dessus, [-1.1, 1.1]) : l'assemblage s'en sert pour poser les ingrédients."""
import bpy, sys, glob, os
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
BL = sys.argv[1]; N = 1024; H = 1.1; cell = 2 * H / N
for f in sorted(glob.glob(f'{BL}/base/src/*.glb')):
    out = f[:-4] + '_height.npy'
    if os.path.exists(out): continue
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f)
    o = next(o for o in bpy.data.objects if o.type == 'MESH'); M = o.matrix_world
    t = BVHTree.FromPolygons([M @ v.co for v in o.data.vertices], [p.vertices for p in o.data.polygons])
    h = np.zeros((N, N), np.float32); down = Vector((0, 0, -1))
    for j in range(N):
        z = (j + .5) * cell - H
        for i in range(N):
            x = (i + .5) * cell - H
            if x * x + z * z < 1.17:
                p = t.ray_cast(Vector((x, -z, 2)), down)[0]  # glTF (x, y, z) = Blender (x, -z, y)
                if p: h[j, i] = p.z
    np.save(out, h); print(os.path.basename(out), 'max %.3f' % h.max())
