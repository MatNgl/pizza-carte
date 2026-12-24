#!/usr/bin/env bash
# Publication au fil de l'eau, sûre à plusieurs.
# usage : scripts/publish.sh <AGENT> <avancement 0-100> "<message FR>" [--img capture.png] -- <chemins à publier...>
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
agent=$1; pct=$2; msg=$3; shift 3; img=""
[ "${1:-}" = "--img" ] && { img=$2; shift 2; }
[ "${1:-}" = "--" ] && shift
exec 9>/home/user/bl/publish.lock; flock -w 900 9
stamp=$(date -u +%Y-%m-%dT%H:%M:%SZ); pic=""
if [ -n "$img" ]; then
  pic="$(echo "$agent" | tr A-Z a-z)-$(date -u +%H%M%S).webp"
  /home/user/bl/venv/bin/python -c "
import sys;from PIL import Image
i=Image.open(sys.argv[1]).convert('RGB');i.thumbnail((1280,1280));i.save(sys.argv[2],quality=80)" "$img" "public/avancement/$pic"
fi
node -e '
const fs=require("fs"),f="public/avancement/journal.json";const j=fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):[];
const [agent,pct,msg,at,img]=process.argv.slice(1);j.unshift({agent,pct:+pct,msg,at,img:img||null});fs.writeFileSync(f,JSON.stringify(j,null,1)+"\n")' "$agent" "$pct" "$msg" "$stamp" "$pic"
git add -A -- public/avancement "$@"
git commit -qm "$agent : $msg

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Cr762XFCRXR3dHuAiRpUSN"
# on ne pousse que si l'état COMMITÉ se construit (les fichiers en chantier des autres sont ignorés)
W=/home/user/bl/pub; [ -d "$W" ] || git worktree add -q --detach "$W" HEAD
git -C "$W" checkout -q --detach "$(git rev-parse HEAD)"; ln -sfn "$ROOT/node_modules" "$W/node_modules"
if ! (cd "$W" && npx vite build --logLevel error >/home/user/bl/build.log 2>&1); then
  echo "COMMIT OK, NON POUSSÉ : la construction échoue"; tail -20 /home/user/bl/build.log; exit 2; fi
# garde-fou : « font: 800 112% … » (chasse en % dans le raccourci) est ignoré par les navigateurs
if grep -lE 'font:([a-z0-9]+ )*[0-9.]+% ' "$W"/dist/assets/*.css; then echo "COMMIT OK, NON POUSSÉ : police invalide après compilation"; exit 2; fi
for d in 2 4 8 16; do git push -q origin HEAD:main && { echo "EN LIGNE : $(git rev-parse --short HEAD)"; exit 0; }; sleep $d; done
echo "push impossible"; exit 3
