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
# الموقع ممكن يبقى سليم والبوت يعرض أسعار قديمة. المنطق في سكربت مستقل عشان
# الـworkflow اليومي يستخدمه هو نفسه، وميبقاش فيه نسختين بيفترقوا.
bash "$(dirname "$0")/price-freshness-check.sh" || exit 1
