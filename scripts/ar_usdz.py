# Réduit les .usdz écrits par scripts/ar.cjs (un seul fichier, géométrie en binaire) et les passe aux contrôles officiels du format.
# python scripts/ar_usdz.py <dossier d'entrée> <dossier de sortie>       (demande usd-core 26 ou plus)
import os, sys, tempfile, zipfile, glob
from pxr import Sdf, Usd, UsdGeom, UsdUtils, UsdValidation
src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True); bad = 0
validators = UsdValidation.ValidationRegistry().GetOrLoadAllValidators()
for f in sorted(glob.glob(f'{src}/*.usdz')):
    name = os.path.basename(f)[:-5]; out = os.path.abspath(f'{dst}/{name}.usdz')
    with tempfile.TemporaryDirectory() as t:
        zipfile.ZipFile(f).extractall(t); flat = Usd.Stage.Open(f'{t}/model.usda').Flatten()
        UsdUtils.ModifyAssetPaths(flat, lambda p: 'textures/' + os.path.basename(p) if 'textures' in p else p)
        flat.Export(f'{t}/model.usdc'); here = os.getcwd(); os.chdir(t)
        try:
            with Sdf.ZipFileWriter.CreateNew(out) as z:
                z.AddFile('model.usdc')
                for x in sorted(glob.glob('textures/*')): z.AddFile(x)
        finally: os.chdir(here)
    s = Usd.Stage.Open(out); errors = sorted({f'{e.GetValidator().GetMetadata().name} : {e.GetMessage()[:150]}' for e in UsdValidation.ValidationContext(validators).Validate(s)})
    box = UsdGeom.BBoxCache(0, ['default', 'render']).ComputeWorldBound(s.GetPseudoRoot()).ComputeAlignedRange().GetSize(); u = UsdGeom.GetStageMetersPerUnit(s) * 100
    print(f'{name:12} {os.path.getsize(out)/1e6:5.2f} Mo  {box[0]*u:.0f} x {box[2]*u:.0f} cm, haut {box[1]*u:.1f} cm', 'OK' if not errors else '\n   ' + '\n   '.join(errors[:8])); bad += bool(errors)
sys.exit(bad)
