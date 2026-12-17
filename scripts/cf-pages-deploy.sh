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

# ---------- فحص الحي + رجوع تلقائي ----------
# النسخة السابقة لازم تتقرا قبل النشر، عشان لو الفحص فشل نرجع لها.
prev_deployment() {
  CLOUDFLARE_API_TOKEN="$(cat "$TOKF")" CF_ACCT="$ACCOUNT" CF_PROJ="$PROJECT" \
  node --input-type=module -e '
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${process.env.CF_ACCT}/pages/projects/${process.env.CF_PROJ}/deployments?per_page=25`, { headers: { Authorization: "Bearer " + process.env.CLOUDFLARE_API_TOKEN } });
    const j = await r.json();
    const prod = (j.result || []).filter((d) => d.environment === "production");
    process.stdout.write(prod.length ? prod[0].id : "");
  ' 2>/dev/null
}

rollback_to() {
  CLOUDFLARE_API_TOKEN="$(cat "$TOKF")" CF_ACCT="$ACCOUNT" CF_PROJ="$PROJECT" CF_DEP="$1" \
  node --input-type=module -e '
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${process.env.CF_ACCT}/pages/projects/${process.env.CF_PROJ}/deployments/${process.env.CF_DEP}/rollback`, { method: "POST", headers: { Authorization: "Bearer " + process.env.CLOUDFLARE_API_TOKEN } });
    const j = await r.json();
    if (!j.success) { console.error(JSON.stringify(j.errors || j).slice(0, 300)); process.exit(1); }
    process.stdout.write("rolled back to " + process.env.CF_DEP + "\n");
  '
}

run_live_check() {
  ( cd "$W/r" && BASE="$SITE" node test/mashari3-live-check.mjs --links )
}

PREV_DEP=$(prev_deployment)
echo "النسخة الحالية قبل النشر: ${PREV_DEP:-غير معروفة}"

cd "$STAGE" || exit 1
CLOUDFLARE_API_TOKEN="$(cat "$TOKF")" CLOUDFLARE_ACCOUNT_ID="$ACCOUNT" \
  npx --yes wrangler@3.112.0 pages deploy . --project-name="$PROJECT" --branch=main --commit-dirty=true 2>&1 | tail -6 \
  || { echo "RED: wrangler deploy failed"; exit 1; }

sleep 20
echo "live: $(curl -s -o /dev/null -w '%{http_code}' "$SITE") $SITE"

# فحص الحي بعد النشر — مش اختياري، ومعه رجوع تلقائي.
# السكربت في نسخة الريبو ($W/r) مش في الـstage، ومش بيتنشر.
echo "فحص الحي: كل صفحات الـsitemap وكل رابط داخلي"
CHECK_OK=1
if [ "${LIVE_CHECK_FORCE_FAIL:-0}" = 1 ]; then
  echo "تنبيه: LIVE_CHECK_FORCE_FAIL=1 — الفحص هيفشل عمدًا لاختبار مسار الرجوع"
else
  run_live_check && CHECK_OK=0
fi

if [ "$CHECK_OK" = 0 ]; then
  echo "GREEN: كل الصفحات والروابط سليمة — مفيش رجوع"
  exit 0
fi

echo "RED: فحص الحي فشل بعد النشر"
if [ -z "$PREV_DEP" ]; then
  echo "!!! تحذير شديد: مفيش نسخة سابقة معروفة، فمفيش رجوع تلقائي. الموقع منشور وفيه كسر ومحتاج تدخل بشري فورًا."
  exit 1
fi

echo "رجوع تلقائي إلى النسخة السابقة $PREV_DEP ..."
if ! rollback_to "$PREV_DEP"; then
  echo "!!! تحذير شديد: الرجوع نفسه فشل. الموقع منشور بالنسخة المكسورة ومحتاج تدخل بشري فورًا."
  exit 1
fi
echo "اتعمل رجوع. إعادة الفحص بعد ٢٠ ثانية ..."
sleep 20
if run_live_check; then
  echo "GREEN بعد الرجوع: الموقع رجع سليم على النسخة $PREV_DEP. النشر الجديد اترفض."
  exit 3
else
  echo "!!! تحذير شديد: بعد الرجوع الفحص لسه فاشل. الموقع محتاج تدخل بشري فورًا."
  exit 1
fi
