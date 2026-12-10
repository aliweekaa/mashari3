// لقطة من /registry بتاع المشغّل — بتتسجل في data/registry-history.jsonl
// السبب: سجل المشغّل حلقة 60 دورة بس، والجدول مفيهوش firstOk. الملف ده بيحفظ
// لحظة أول نجاح لكل صف وأي تغيّر في الحالة، عشان السؤال «كام صف بدأ يشتغل
// النهاردة» يبقى قراءة من ملف مش مقارنة لقطتين.
import { readFileSync, appendFileSync, existsSync } from 'node:fs';
const FILE = new URL('./data/registry-history.jsonl', import.meta.url).pathname;
const URL_ = 'https://ops-runner.resttime-pilot.workers.dev/registry';
const r = await fetch(URL_, { cache: 'no-store' });
if (!r.ok) { console.error('registry HTTP', r.status); process.exit(1); }
const j = await r.json();
const table = j.table || [];
const counts = {};
for (const row of table) counts[row.status] = (counts[row.status] || 0) + 1;
const ok = table.filter((x) => x.status === 'running' && x.lastOk).map((x) => String(x.n)).sort();
// العد بالخدمة مش بالصف: صف الاختبار مش خدمة، وصف الشق بيتعدّ مع خدمته (شوف scripts/tracker-gen.mjs).
const svcOf = (r) => (r.kind === 'shard' && r.of) ? String(r.of) : String(r.n);
const svc = new Map();
for (const r of table) {
  if (r.kind === 'test') continue;
  const id = svcOf(r);
  const c = svc.get(id);
  if (!c || r.kind === 'service') svc.set(id, { lastOk: (c && c.lastOk) || r.lastOk === true });
  else c.lastOk = c.lastOk || r.lastOk === true;
}
const okServices = [...svc.values()].filter((x) => x.lastOk).length;
const line = { at: new Date().toISOString(), rows: table.length, counts, okCount: ok.length, okServices, ok };
let prev = null;
if (existsSync(FILE)) {
  const t = readFileSync(FILE, 'utf8').trim().split('\n').filter(Boolean);
  if (t.length) prev = JSON.parse(t[t.length - 1]);
}
const sameOk = prev && JSON.stringify(prev.ok) === JSON.stringify(line.ok);
const sameCounts = prev && JSON.stringify(prev.counts) === JSON.stringify(line.counts);
const ageH = prev ? (Date.now() - Date.parse(prev.at)) / 36e5 : 1e9;
if (sameOk && sameCounts && prev.okServices === okServices && ageH < 6) { console.log('no change since', prev.at, '— skipped'); process.exit(0); }
appendFileSync(FILE, JSON.stringify(line) + '\n');
console.log('appended', line.at, '| ok rows', ok.length, '| ok services', okServices, '|', JSON.stringify(counts));
