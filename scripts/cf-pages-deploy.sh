#!/usr/bin/env bash
# نشر كتالوج mashari3 على Cloudflare Pages (مشروع mashari3، الدومين mashari3.pages.dev).
# محتاج كلمة علي الأول: CONFIRM=yes. من غيرها السكربت بيبني ويتأكد وبيقف — عشان محدش ينشر بالغلط.
# التوكن: CLOUDFLARE_API_TOKEN_FILE=/home/sandbox/.vault/cloudflare-api-token-pages-publish-*/password
# DRY=1 يبني ويتأكد ويقف قبل النشر.
set -uo pipefail
PROJECT=mashari3
SITE='https://mashari3.pages.dev/'
TOKF="${CLOUDFLARE_API_TOKEN_FILE:-}"
ACCOUNT="${CLOUDFLARE_ACCOUNT_ID:-31119fa103f4dec8919f4107018093e1}"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT

git clone -q https://github.com/aliweekaa/mashari3.git "$W/r" || { echo "RED: clone failed"; exit 1; }
cd "$W/r" || exit 1
SITE_URL="$SITE" node build.mjs >/dev/null || { echo "RED: build failed"; exit 1; }

# التحقق: كل canonical و og:url و sitemap لازم يشاوروا على عنوان الموقع الجديد،
# وإلا الصفحات هتقول لجوجل إن النسخة الأصلية على GitHub Pages.
BAD=$(grep -rl 'rel="canonical" href="https://aliweekaa.github.io' --include=index.html . | wc -l)
[ "$BAD" = 0 ] || { echo "RED: $BAD صفحة لسه canonical بتاعها على GitHub"; exit 1; }
grep -q "$SITE" sitemap.xml || { echo "RED: sitemap مش على $SITE"; exit 1; }
grep -q "$SITE" robots.txt || { echo "RED: robots مش على $SITE"; exit 1; }
PAGES=$(find . -name index.html | wc -l)
echo "built $PAGES pages for $SITE"

if [ "${DRY:-0}" = 1 ]; then echo "DRY: وقفت قبل النشر"; exit 0; fi
[ "${CONFIRM:-}" = yes ] || { echo "RED: محتاج CONFIRM=yes من كلمة علي قبل النشر"; exit 1; }
[ -s "$TOKF" ] || { echo "RED: مفيش توكن في CLOUDFLARE_API_TOKEN_FILE"; exit 1; }

# النشر من مجلد عام بس. المشروع Direct Upload، فأي ملف في الجذر بيتنشر للعامة —
# واتأكدنا ١٥ ديسمبر إن RUNBOOK.md وbuild.mjs وdata/*.json كانوا مفتوحين على الدومين.
STAGE="$W/public"; mkdir -p "$STAGE"
for item in index.html p g s robots.txt sitemap.xml sitemap-index.xml og.png _redirects; do
  [ -e "$item" ] && cp -a "$item" "$STAGE"/
done
for f in *.html *.txt *.png *.svg *.ico *.webmanifest; do
  [ -e "$f" ] || continue; [ "$f" = index.html ] && continue
  cp -a "$f" "$STAGE"/ 2>/dev/null
done
# الفهرس العام الوحيد المسموح من data/: كل الصفوف بسعرها، حقول الصفحة بس.
if [ -e data/projects.json ]; then mkdir -p "$STAGE/data"; cp -a data/projects.json "$STAGE/data"/; fi
PUB=$(find "$STAGE" -type f | wc -l)
LEAK=$(find "$STAGE" -type f \( -name '*.md' -o -name '*.mjs' -o -name '*.py' \) | wc -l)
echo "public files: $PUB · internal leaked into stage: $LEAK"
[ "$LEAK" = 0 ] || { echo "RED: internal files in the public stage"; exit 1; }

cd "$STAGE" || exit 1
CLOUDFLARE_API_TOKEN="$(cat "$TOKF")" CLOUDFLARE_ACCOUNT_ID="$ACCOUNT" \
  npx --yes wrangler@3.112.0 pages deploy . --project-name="$PROJECT" --branch=main --commit-dirty=true 2>&1 | tail -6 \
  || { echo "RED: wrangler deploy failed"; exit 1; }

sleep 20
echo "live: $(curl -s -o /dev/null -w '%{http_code}' "$SITE") $SITE"

# فحص الحي بعد النشر — مش اختياري. لو صفحة أو رابط اتكسر، النشر بيتسجل فشل ظاهر.
# السكربت في نسخة الريبو ($W/r) مش في الـstage، ومش بيتنشر.
echo "فحص الحي: كل صفحات الـsitemap وكل رابط داخلي"
if ( cd "$W/r" && BASE="$SITE" node test/mashari3-live-check.mjs --links ); then
  echo "GREEN: كل الصفحات والروابط سليمة"
else
  echo "RED: فحص الحي فشل بعد النشر — الصفحة أو الرابط المكسور مذكور فوق. الموقع منشور بالنسخة دي، فالتصحيح = نشر تاني بعد الإصلاح."
  exit 1
fi
