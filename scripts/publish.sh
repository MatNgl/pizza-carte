#!/usr/bin/env bash
# Publication au fil de l'eau, sûre à plusieurs.
# usage : scripts/publish.sh "<message FR>" -- <chemins à publier...>
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
msg=$1; shift
[ "${1:-}" = "--" ] && shift
exec 9>/home/user/bl/publish.lock; flock -w 900 9
git add -A -- "$@"
git commit -qm "$msg

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Cr762XFCRXR3dHuAiRpUSN"
# on ne pousse que si l'état COMMITÉ se construit (les fichiers en chantier des autres sont ignorés)
W=/home/user/bl/pub; [ -d "$W" ] || git worktree add -q --detach "$W" HEAD
git -C "$W" checkout -q --detach "$(git rev-parse HEAD)"; ln -sfn "$ROOT/node_modules" "$W/node_modules"
if ! (cd "$W" && npm run build --silent -- --logLevel error >/home/user/bl/build.log 2>&1); then
  echo "COMMIT OK, NON POUSSÉ : la construction échoue"; tail -20 /home/user/bl/build.log; exit 2; fi
# garde-fou : « font: 800 112% … » (chasse en % dans le raccourci) est ignoré par les navigateurs
if grep -lE 'font:([a-z0-9]+ )*[0-9.]+% ' "$W"/dist/assets/*.css "$W"/dist/roue/assets/*.css; then echo "COMMIT OK, NON POUSSÉ : police invalide après compilation"; exit 2; fi
for d in 2 4 8 16; do git push -q origin HEAD:main && { echo "EN LIGNE : $(git rev-parse --short HEAD)"; exit 0; }; sleep $d; done
echo "push impossible"; exit 3
