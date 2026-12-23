"""Compress a source GLB for the web: webp textures + meshopt geometry. python base_ship.py in.glb out.glb [qBase qNormal qOrm]"""
import sys, os, subprocess, tempfile
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
gt = [os.path.join(root, 'node_modules/.bin/gltf-transform')]
src, dst = sys.argv[1:3]; qb, qn, qo = (sys.argv[3:6] + ['82', '68', '68'][len(sys.argv[3:6]):])
d = tempfile.mkdtemp(prefix='ship')
run = lambda *a: subprocess.run(gt + list(a), check=True, stdout=subprocess.DEVNULL)
run('webp', src, f'{d}/a.glb', '--slots', 'baseColorTexture', '--quality', qb)
run('webp', f'{d}/a.glb', f'{d}/b.glb', '--slots', 'normalTexture', '--quality', qn)
run('webp', f'{d}/b.glb', f'{d}/c.glb', '--slots', '{metallicRoughnessTexture,occlusionTexture}', '--quality', qo)
run('meshopt', f'{d}/c.glb', dst, '--level', 'medium', '--quantize-position', '14', '--quantize-texcoord', '14', '--quantize-normal', '10')
print(dst, round(os.path.getsize(dst) / 1e6, 3), 'MB')
