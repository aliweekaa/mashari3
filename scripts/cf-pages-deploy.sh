#!/usr/bin/env bash
# نشر كتالوج mashari3 على Cloudflare Pages (مشروع mashari3، الدومين mashari3.pages.dev).
# محتاج كلمة علي الأول: CONFIRM=yes. من غيرها السكربت بيبني ويتأكد وبيقف — عشان محدش ينشر بالغلط.
# التوكن: CLOUDFLARE_API_TOKEN_FILE=/home/sandbox/.vault/cloudflare-api-token-pages-publish-*/password
# DRY=1 يبني ويتأكد ويقف قبل النشر.
set -uo pipefail
PROJECT=mashari3
SITE='https://mashari3.pages.dev/'
TOKF="${CLOUDFLARE_API_TOKEN_FILE:-}"
GIT_TOK="${GIT_TOK:-/home/sandbox/.vault/github-aliweekaa-mashari3-push-token-7cdebb/password}"
# مسارات الناتج المبني فقط. مفيش git add -A: أي ملف عابر أو سر ممكن يتسرب للريبو.
BUILT_PATHS="data/live data/page-lastmod.json data/registry-history.jsonl data/projects.json data/catalog.json p g s index.html sitemap.xml sitemap-index.xml robots.txt prices.html"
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
for item in index.html p g s robots.txt sitemap.xml sitemap-index.xml og.png _redirects _headers; do
  [ -e "$item" ] && cp -a "$item" "$STAGE"/
done
for f in *.html *.txt *.png *.svg *.ico *.webmanifest; do
  [ -e "$f" ] || continue; [ "$f" = index.html ] && continue
  cp -a "$f" "$STAGE"/ 2>/dev/null
done
# الفهرس العام الوحيد المسموح من data/: كل الصفوف بسعرها، حقول الصفحة بس.
if [ -e data/projects.json ]; then mkdir -p "$STAGE/data"; cp -a data/projects.json "$STAGE/data"/; fi
# 21 ديسمبر 2026: قايمة الخدمات القابلة للشراء اللي البوت بيعرضها على /start لوحده.
if [ -e data/catalog.json ]; then mkdir -p "$STAGE/data"; cp -a data/catalog.json "$STAGE/data"/; fi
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

# ---------- مزامنة نسخة GitHub Pages + التحقق إن النسختين اتغيروا مع بعض ----------
# النشر على Cloudflare بيبني في نسخة مؤقتة، وGitHub Pages بيخدم من الريبو. من غير
# الخطوة دي، أي نص حي بيتجدد وقت البناء بيظهر على واحد ويفضل قديم على التاني.
sync_pages_copy() {
  [ -s "$GIT_TOK" ] || { echo "!!! نشر ناقص: مفيش توكن GitHub في $GIT_TOK — مش قادر أرفع الناتج المبني"; return 1; }
  cd "$W/r" || return 1
  git add $BUILT_PATHS 2>/dev/null
  if git diff --cached --quiet; then
    echo "الريبو مطابق للناتج المبني — مفيش حاجة تترفع"
    PUSHED=0
    return 0
  fi
  git -c user.email=agent@instinct.local -c user.name="Instinct agent" \
      commit -q -m "deploy: publish the built output so both copies move together ($(date -u +%Y-%m-%dT%H:%MZ))" \
      || { echo "!!! نشر ناقص: الكوميت فشل"; return 1; }
  # الـAction بيبني ويحوّل كوميت مع كل push، فالنسخة المحلية ممكن تكون ورا.
  # بنعمل rebase لكوميتنا الجديد فوق الريموت — ده مش force ولا amend لتاريخ موجود.
  if ! git fetch -q origin main; then
    echo "!!! نشر ناقص: مش قادر أجيب origin/main"
    return 1
  fi
  if ! git rebase -q origin/main; then
    # التعارض في ملفات الناتج المبني: بناخد نسختنا (اللي اتنشرت فعلًا على Cloudflare)
    git checkout --theirs -- $BUILT_PATHS 2>/dev/null
    git add $BUILT_PATHS 2>/dev/null
    if ! git -c core.editor=true rebase --continue >/dev/null 2>&1; then
      git rebase --abort >/dev/null 2>&1
      echo "!!! نشر ناقص: تعارض مش في ملفات الناتج — مش هفرض ومش هعمل amend. حد يحل التعارض بإيده."
      return 1
    fi
    echo "اتحل تعارض في ملفات الناتج لصالح النسخة المنشورة"
  fi
  git -c credential.helper="!f() { echo username=x-access-token; echo password=\$(cat $GIT_TOK); }; f" \
      push origin HEAD:main \
      || { echo "!!! نشر ناقص: الـpush اترفض — مفيش force ومفيش amend. النسختين هيفضلوا مختلفين لحد ما حد يحل التعارض."; return 1; }
  echo "اترفع $(git rev-parse --short HEAD) — GitHub Pages هيبني منه"
  PUSHED=1
  return 0
}

two_copies_agree() {
  # نقارن الصفحات اللي اتغيّرت فعلًا في النشر ده + ٤٠٦ دايمًا.
  # عيّنة ثابتة مش كفاية: مرة غيّرت نص صفحة ٣٩٨ والعيّنة (٤٠٦/١٥٤/٠٥٠) قالت same
  # والنسخة التانية كانت لسه قديمة.
  CHANGED=$(git -C "$W/r" show --name-only --pretty=format: HEAD 2>/dev/null \
    | grep -E '^p/[0-9]+/index\.html$' | sed -E 's#^p/([0-9]+)/index\.html$#/p/\1/#' | head -5 | tr '\n' ' ')
  [ -n "$CHANGED" ] || CHANGED="/p/406/"
  case "$CHANGED" in *"/p/406/"*) ;; *) CHANGED="$CHANGED /p/406/" ;; esac
  echo "  صفحات المقارنة:$CHANGED"
  PAGES="$CHANGED" BASE_A="$SITE" BASE_B="https://aliweekaa.github.io/mashari3" node --input-type=module -e '
    const a = process.env.BASE_A.replace(/\/+$/, ""), b = process.env.BASE_B.replace(/\/+$/, "");
    const norm = (h) => h.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")
      .replace(/https?:\/\/[^\s"\x27]+/g, "URL").replace(/\s+/g, " ").trim();
    const pages = process.env.PAGES.trim().split(/\s+/).filter(Boolean);
    let bad = 0;
    for (const p of pages) {
      const t = Date.now();
      const [x, y] = await Promise.all([fetch(a + p + "?cb=" + t), fetch(b + p + "?cb=" + t)]);
      const [hx, hy] = await Promise.all([x.text(), y.text()]);
      const same = norm(hx) === norm(hy);
      console.log(`  ${p} ${same ? "same" : "DIFF"}`);
      if (!same) bad++;
    }
    // data/projects.json: بنقارن المحتوى بعد استثناء generatedAt — ختم وقت البناء بيختلف حتمًا
    // لأن GitHub Action بيعيد البناء بعد كل push. أي فرق في أي حقل تاني بيتطبع باسمه.
    try {
      const t2 = Date.now();
      const [qx, qy] = await Promise.all([fetch(a + "/data/projects.json?cb=" + t2), fetch(b + "/data/projects.json?cb=" + t2)]);
      const [jx, jy] = [await qx.json(), await qy.json()];
      const strip = (o) => { const c = JSON.parse(JSON.stringify(o)); delete c.generatedAt; return c; };
      const sx = strip(jx), sy = strip(jy);
      const diffs = [];
      if (JSON.stringify(sx) !== JSON.stringify(sy)) {
        for (const f of new Set([...Object.keys(sx), ...Object.keys(sy)])) {
          if (f === "projects") continue;
          if (JSON.stringify(sx[f]) !== JSON.stringify(sy[f])) diffs.push(`حقل ${f} على المستوى الأعلى: ${JSON.stringify(sx[f]).slice(0, 60)} ≠ ${JSON.stringify(sy[f]).slice(0, 60)}`);
        }
        const ma = new Map((sx.projects || []).map((p) => [String(p.n), p]));
        const mb = new Map((sy.projects || []).map((p) => [String(p.n), p]));
        for (const k of new Set([...ma.keys(), ...mb.keys()])) {
          const pa = ma.get(k), pb = mb.get(k);
          if (!pa) { diffs.push(`مشروع ${k} موجود في التانية بس`); continue; }
          if (!pb) { diffs.push(`مشروع ${k} موجود في الأولى بس`); continue; }
          for (const f of new Set([...Object.keys(pa), ...Object.keys(pb)])) {
            if (JSON.stringify(pa[f]) !== JSON.stringify(pb[f])) diffs.push(`مشروع ${k} حقل ${f}: ${JSON.stringify(pa[f]).slice(0, 60)} ≠ ${JSON.stringify(pb[f]).slice(0, 60)}`);
          }
        }
      }
      if (diffs.length) {
        console.log("  data/projects.json DIFF (فرق غير generatedAt):");
        for (const d of diffs.slice(0, 20)) console.log("    " + d);
        bad++;
      } else console.log("  data/projects.json same (بعد استثناء generatedAt)");
    } catch (e) {
      console.log("  data/projects.json: تعذرت المقارنة — " + e.message);
      bad++;
    }
    process.exit(bad ? 1 : 0);
  '
}

echo "مزامنة نسخة GitHub Pages ..."
if ! sync_pages_copy; then
  echo "!!! تحذير: Cloudflare منشور والنسخة التانية مش متزامنة. ده نشر ناقص مش نجاح."
  exit 4
fi
if [ "${PUSHED:-1}" = 1 ]; then
  echo "انتظار بناء GitHub Pages ثم مقارنة النسختين (حتى ٣ محاولات × ٣٠ ثانية) ..."
else
  echo "مفيش push جديد — مقارنة النسختين فورًا ..."
fi
for attempt in 1 2 3; do
  if [ "${PUSHED:-1}" = 1 ]; then sleep 30; fi
  if two_copies_agree; then
    echo "GREEN: النسختين متطابقتين — الاتنين اتحركوا في نفس الدورة"
    exit 0
  fi
  [ "${PUSHED:-1}" = 1 ] || break
  echo "المحاولة $attempt: النسختين لسه مختلفين — بستنى بناء GitHub Pages"
done
echo "!!! تحذير (مش فشل نشر): Cloudflare منشور والفحص الحي GREEN، بس مقارنة النسختين لسه مختلفة بعد ٣ محاولات."
echo "    GitHub Pages بياخد لحد ٣ دقايق يبني — ده تأخر مرايا مش محتوى ناقص على الدومين الأساسي. أعد المقارنة بعد دقيقتين."
echo "    لو فضل مختلف بعد كده، يبقى عيب حقيقي في المرايا — بس النشر الأساسي نجح."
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
