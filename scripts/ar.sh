#!/usr/bin/env bash
# Refait les modèles de « Voir sur ma table » (public/ar) à partir de ceux de la banque, tels que la scène les assemble. À lancer après une mise à jour de la banque :
#   scripts/ar.sh [id...]      tous les produits par défaut
# Il faut Playwright (NODE_PATH s'il est installé ailleurs) et Python avec usd-core (PY=/chemin/python sinon).
set -euo pipefail
cd "$(dirname "$0")/.."; PORT=${PORT:-5189}; PY=${PY:-python3}; T=$(mktemp -d); mkdir -p public/ar
node node_modules/vite/bin/vite.js --port "$PORT" --strictPort > "$T/vite.log" 2>&1 & V=$!
trap 'kill $V 2>/dev/null; rm -rf "$T"' EXIT
for _ in $(seq 60); do curl -s -o /dev/null "http://localhost:$PORT/scripts/ar.js" && break; sleep .5; done; sleep 2 # vite prépare les exporteurs, puis recharge
IDS=${*:-$(node -p "Object.keys(require('./aliments.json').recettes).join(' ')")}
echo $IDS | xargs -n 6 | xargs -P 3 -I{} sh -c "node scripts/ar.cjs $PORT $T {}"
"$PY" scripts/ar_usdz.py "$T" public/ar 2>&1 | grep -v "_CopyMetadata"
ls "$T"/*.glb | xargs -P 4 -I{} sh -c 'node node_modules/.bin/gltf-transform draco "{}" "public/ar/$(basename {})" > /dev/null' # Android lit cette compression-là
node -e "const f=require('fs'),c=require('crypto'),o={};for(const x of f.readdirSync('public/ar').filter((x)=>x.endsWith('.usdz')))o[x.slice(0,-5)]=c.createHash('sha1').update(f.readFileSync('public/ar/'+x)).digest('hex').slice(0,8);f.writeFileSync('src/commun/table.json',JSON.stringify(o,null,1)+'\n')"
echo "MODÈLES POUR LA TABLE REFAITS"
