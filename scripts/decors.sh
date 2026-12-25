#!/usr/bin/env bash
# Refait les images qui n'appartiennent qu'à ce site : les cartons des quatre styles, la pizza sur la table de Corso,
# les boissons vues de face (public/img/face), et les aperçus montrés quand on partage un lien (public/partage).
# Les photos des produits, elles, viennent de la banque. À lancer après une mise à jour de la banque : scripts/decors.sh
# Il faut Playwright (NODE_PATH s'il est installé ailleurs) et Python avec pillow et numpy (PY=/chemin/python sinon).
set -euo pipefail
cd "$(dirname "$0")/.."; PORT=${PORT:-5187}; PY=${PY:-python3}; T=$(mktemp -d); mkdir -p "$T"/{cartons,table}
node node_modules/vite/bin/vite.js --port "$PORT" --strictPort > "$T/vite.log" 2>&1 & V=$!
trap 'kill $V 2>/dev/null; rm -rf "$T"' EXIT
for _ in $(seq 40); do curl -s -o /dev/null "http://localhost:$PORT/stage-dev.html" && break; sleep .5; done
node scripts/cartons.cjs "$PORT" "$T/cartons" box margherita & A=$!; node scripts/cartons.cjs "$PORT" "$T/cartons" box_nerofumo tartufo & B=$!; wait $A; wait $B
node scripts/cartons.cjs "$PORT" "$T/cartons" box_corso regina & A=$!; node scripts/cartons.cjs "$PORT" "$T/cartons" box_giro diavola & B=$!; wait $A; wait $B
node scripts/dessus.cjs "$PORT" "$T/table" regina '&insets=200,200,200,200&props=%7B%22table%22:%22table_corso%22%7D'
mv "$T/table/regina.png" "$T/table/corso.png"
"$PY" blender/cartons_webp.py "$T/cartons" public/img/cartons; "$PY" blender/dessus_webp.py "$T/table" public/img/dessus; rm -f public/img/dessus/corso-s.webp
mkdir -p "$T/face"; node scripts/face.cjs "$PORT" "$T/face" spritz,coca_cola; "$PY" blender/face_webp.py "$T/face" public/img/face
node scripts/partage.cjs "$PORT"
echo "DÉCORS REFAITS"
