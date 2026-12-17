#!/usr/bin/env bash
# Exit 0 only if the LIVE p/406 page carries today's Cairo date. Any other result is RED (exit 1).
# Optional: EXPECT_DATE=YYYY-MM-DD to override today (for testing).
TODAY="${EXPECT_DATE:-$(TZ=Africa/Cairo date +%F)}"
PAGE=$(curl -fsS --max-time 30 https://aliweekaa.github.io/mashari3/p/406/) || { echo "RED: live page unreachable"; exit 1; }
LIVE=$(printf '%s' "$PAGE" | grep -o 'وظائف عن بعد — 20[0-9][0-9]-[0-9][0-9]-[0-9][0-9]' | head -1 | grep -o '20[0-9-]*$')
[ -n "$LIVE" ] || { echo "RED: no date line found on live p/406"; exit 1; }
if [ "$LIVE" != "$TODAY" ]; then echo "RED: live p/406 is dated $LIVE, today (Cairo) is $TODAY. STALE."; exit 1; fi
echo "GREEN: live p/406 is dated $LIVE (today, Cairo)"

# --- أسعار البوت -------------------------------------------------------------
# الموقع ممكن يبقى سليم والبوت يعرض أسعار قديمة: تحديث الأسعار (/refresh-prices)
# بيقرا فهرس الموقع، ولو الفهرس اتغيّر شكله بيفشل بصمت. الفشل ده مش بيوقف الموقع،
# والعميل بياخد السعر اللي شافه — فبيتفشّح هنا كل يوم.
# PRICE_LOG للاختبار بس (افتراضي: سجل ops-runner الحقيقي).
PRICE_LOG="${PRICE_LOG:-https://ops-runner.resttime-pilot.workers.dev/log}"
PLOG=$(curl -fsS --max-time 30 "$PRICE_LOG") || {
  echo "RED: مش قادر أقرا سجل ops-runner — حالة أسعار البوت مجهولة (مش معناها إنها سليمة)"
  exit 1
}
printf '%s' "$PLOG" | node --input-type=module -e '
  let s = "";
  for await (const c of process.stdin) s += c;
  const j = JSON.parse(s);
  const ev = Array.isArray(j) ? j : (j.entries || j.log || []);
  const pr = (ev.find((e) => e && e.priceRefresh) || {}).priceRefresh;
  if (!pr) { console.log("RED: مفيش أي محاولة تحديث أسعار في السجل"); process.exit(1); }
  let b = {};
  try { b = JSON.parse(pr.body || "{}"); } catch { b = {}; }
  const at = b.updatedAt || pr.at;
  const ageH = (Date.now() - Date.parse(at)) / 3.6e6;
  console.log(`أسعار البوت: ok=${b.ok} count=${b.count} updatedAt=${at} (عمرها ${ageH.toFixed(1)} ساعة)`);
  if (b.ok !== true) { console.log("RED: آخر تحديث أسعار فشل: " + (b.error || "بدون سبب مكتوب")); process.exit(1); }
  if (!(Number(b.count) >= 480)) { console.log("RED: عدد صفوف الأسعار " + (b.count || 0) + " أقل من 480"); process.exit(1); }
  if (!(ageH < 30)) { console.log("RED: آخر تحديث أسعار عمره " + ageH.toFixed(1) + " ساعة — الـrefresh واقف"); process.exit(1); }
  console.log("GREEN: أسعار البوت محدثة");
'

