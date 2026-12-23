#!/usr/bin/env bash
# Prépare l'atelier Blender sur une machine neuve (environ 2 à 5 min) : Blender en module Python, éclairages,
# sources décodées des ingrédients et des bases, cartes de hauteur. À lancer depuis la racine du dépôt.
# ATELIER=/autre/dossier pour changer d'emplacement (les scripts blender/*.py attendent /home/user/bl).
set -euo pipefail
BL=${ATELIER:-/home/user/bl}; mkdir -p "$BL"/{base/src,veg/src,veg/work,deli/src,asm,hdri}
[ -d node_modules ] || npm ci --no-audit --no-fund
[ -x "$BL/venv/bin/python" ] || { uv venv -q --python 3.13 "$BL/venv"; uv pip install -q --python "$BL/venv/bin/python" bpy==5.3.1 numpy scipy pillow; }
node scripts/atelier/decoder.mjs "$BL"
"$BL/venv/bin/python" scripts/atelier/hauteurs.py "$BL"
echo "ATELIER PRÊT : $BL"
