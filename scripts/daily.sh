#!/usr/bin/env bash
# One command, no arguments: fresh clone, build, check the date, commit and push p/406 if it changed, then check the LIVE page.
# Push needs the token file (mint it first with tools vault write-file); without it the script builds and verifies but stops RED before pushing.
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
TOK="${TOK:-/home/sandbox/.vault/github-aliweekaa-mashari3-push-token-7cdebb/password}"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
git clone -q https://github.com/aliweekaa/mashari3.git "$W/r" || { echo "RED: clone failed"; exit 1; }
cd "$W/r"; node build.mjs >/dev/null || { echo "RED: build failed"; exit 1; }
TODAY=$(TZ=Africa/Cairo date +%F)
BUILT=$(grep -o 'وظائف عن بعد — 20[0-9-]*' p/406/index.html | head -1 | grep -o '20[0-9-]*$')
[ "$BUILT" = "$TODAY" ] || { echo "RED: built p/406 is $BUILT, expected $TODAY (payload not updated yet?)"; exit 1; }
if [ -n "$(git status --porcelain)" ]; then
  [ -s "$TOK" ] || { echo "RED: built $BUILT but changes need a push and no token file at $TOK"; exit 1; }
  CHG=$(git status --porcelain | grep -vc 'p/406/index.html')
  [ "$CHG" = 0 ] || { echo "RED: build changed files besides p/406: $(git status --porcelain | tr '\n' ' ')"; exit 1; }
  git add p/406/index.html && git -c user.email=agent@instinct.local -c user.name="Instinct agent" commit -q -m "p/406: built output for $TODAY (daily.sh)"
  git -c credential.helper="!f() { echo username=x-access-token; echo password=\$(cat $TOK); }; f" push -q origin HEAD:main || { echo "RED: push failed"; exit 1; }
  echo "pushed $(git rev-parse --short HEAD)"; sleep 90
else echo "repo already current for $TODAY, nothing to push"; fi
bash "$HERE/freshness-check.sh"
