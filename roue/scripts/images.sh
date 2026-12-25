#!/usr/bin/env bash
# Refait les images d'une ou plusieurs pizzas après une mise à jour depuis la banque : image ronde du catalogue et image de secours.
# bash scripts/images.sh [id...]   (toutes par défaut). Demande Playwright avec Chromium.
set -euo pipefail; cd "$(dirname "$0")/.."; T=$(mktemp -d); trap 'rm -rf "$T"; [ -z "${V:-}" ] || kill $V 2>/dev/null || true' EXIT
IDS=${*:-$(node -p "Object.keys(require('./aliments.json').recettes).join(' ')")}
export PORT=${PORT:-5190}; if ! curl -sf -o /dev/null localhost:$PORT/; then # le serveur de développement déjà ouvert sert, sinon on en ouvre un
  CI=true node_modules/.bin/vite --port $PORT --strictPort > "$T/vite.log" 2>&1 & V=$!; for _ in $(seq 40); do curl -sf -o /dev/null localhost:$PORT/ && break; sleep .5; done
fi
echo $IDS | xargs -n 3 | xargs -P 2 -I{} sh -c 'node scripts/rondes.cjs {}'
node scripts/labo.cjs "$T" 1000 $(for i in $IDS; do echo "$i:0:1:.5:.5"; done) | grep -v "GL_\|KHR"
for i in $IDS; do node -e "require('sharp')('$T/${i}_0_1_.5_.5.png').webp({ quality: 84, alphaQuality: 90, effort: 6 }).toFile('public/img/$i.webp')"; done; echo "Prêtes : $IDS"
