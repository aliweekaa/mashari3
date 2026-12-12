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
  # A build legitimately refreshes each row's own live text (data/live/<row>.txt) and that row's
  # page. Anything else changing means the build touched something it should not, and that is RED.
  # البناء بيغيّر كمان صفحات الفهرس والمجموعات وخريطة التواريخ، ودي مخرجات حقيقية مش شوائب.
  BAD=$(git status --porcelain | awk '{print $2}' | grep -Ev '^(data/live/[0-9]+b?\.txt|data/page-lastmod\.json|p/[0-9]+/index\.html|g/[a-z0-9-]+/index\.html|s/[a-z0-9-]+/index\.html|index\.html|sitemap(-index)?\.xml|robots\.txt)$' | tr '\n' ' ')
  [ -z "$BAD" ] || { echo "RED: build changed files outside row live text and row pages: $BAD"; exit 1; }
  git add -A data/live p && git -c user.email=agent@instinct.local -c user.name="Instinct agent" commit -q -m "daily build $TODAY: pages and live text (daily.sh)"
  git -c credential.helper="!f() { echo username=x-access-token; echo password=\$(cat $TOK); }; f" push -q origin HEAD:main || { echo "RED: push failed"; exit 1; }
  echo "pushed $(git rev-parse --short HEAD)"; sleep 90
else echo "repo already current for $TODAY, nothing to push"; fi
bash "$HERE/freshness-check.sh"
