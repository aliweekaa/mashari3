// معدّل الصفوف اللي بقت شغالة — من data/registry-history.jsonl ومن سجل المشغّل.
import { readFileSync, existsSync } from 'node:fs';
const FILE = new URL('./data/registry-history.jsonl', import.meta.url).pathname;
const lines = existsSync(FILE) ? readFileSync(FILE, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : [];
if (!lines.length) { console.log('مفيش سجل لسه'); process.exit(0); }
const first = {};
const seeded = new Set();
for (const L of lines) for (const n of L.ok) if (!first[n]) { first[n] = L.at; if (L.seed) seeded.add(n); }
const last = lines[lines.length - 1];
console.log(`اللقطات: ${lines.length} · من ${lines[0].at} لـ ${last.at}`);
console.log(`شغال دلوقتي: ${last.okCount} · ${JSON.stringify(last.counts)}`);
const byDay = {};
for (const [n, t] of Object.entries(first)) { if (seeded.has(n)) continue; const d = t.slice(0, 10); byDay[d] = (byDay[d] || 0) + 1; }
console.log(`أول نجاح لكل صف بعد اللقطة الأولى (${seeded.size} صف كانوا شغالين أصلاً)، حسب اليوم:`, JSON.stringify(byDay));
const lost = Object.keys(first).filter((n) => !last.ok.includes(n));
console.log('صفوف كانت شغالة ووقفت:', lost.length, lost.join(',') || '—');
if (lines.length > 1) {
  const spanH = (Date.parse(last.at) - Date.parse(lines[0].at)) / 36e5;
  const newly = Object.entries(first).filter(([n, t]) => !seeded.has(n) && t !== lines[0].at).length;
  console.log(`صفوف بقت شغالة بعد أول لقطة: ${newly} في ${spanH.toFixed(1)} ساعة`);
}
// نافذة سجل المشغّل نفسه (60 دورة)
try {
  const res = await fetch('https://ops-runner.resttime-pilot.workers.dev/log', { cache: 'no-store' });
  if (res.ok) {
    const j = await res.json();
    const log = j.log || [];
    if (log.length) {
      const rows = new Map();
      let okRuns = 0, allRuns = 0;
      for (const c of log) for (const x of (c.ran || [])) {
        allRuns += 1; if (x.ok) okRuns += 1;
        const p = rows.get(String(x.n)) || { ok: 0, fail: 0 };
        x.ok ? p.ok++ : p.fail++; rows.set(String(x.n), p);
      }
      const times = log.map((c) => Date.parse(c.at)).sort((a, b) => a - b);
      const h = (times[times.length - 1] - times[0]) / 36e5;
      console.log(`سجل المشغّل: ${log.length} دورة في ${h.toFixed(1)} ساعة · ${rows.size} صف اشتغل · ${okRuns}/${allRuns} تشغيل ناجح`);
    }
  }
} catch (e) { console.log('سجل المشغّل مش متاح:', e.message); }
