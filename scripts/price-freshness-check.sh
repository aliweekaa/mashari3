#!/usr/bin/env bash
# أسعار البوت: آخر تحديث لازم يكون ناجح، وعدد الصفوف كامل، وعمره أقل من ٣٠ ساعة.
# Exit 0 = GREEN. أي حاجة تانية = RED بسبب مكتوب.
#
# السبب إن الملف ده موجود: تحديث الأسعار (/refresh-prices) فضل فاشل ٧ أيام بصمت
# (الفهرس رجع ١٧ خدمة بدل ٤٨٢، والguard رفض يكتب — صح — بس محدش قرا الخطأ).
# الموقع كان سليم في كل ده، والبوت بيعرض أسعار قديمة، والعميل بياخد السعر اللي شافه.
#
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
