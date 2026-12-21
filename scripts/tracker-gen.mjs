/* Regenerate runnerSnapshot + runnerTable from the ops-runner registry.
   Counts are per SERVICE: a test row is not a service, and a shard row (kind "shard",
   of "<service>") belongs to its service and must not be counted twice.
   Exclusions are printed, so a number can be checked by whoever reads it. */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const src = process.argv[2] || '/tmp/reg.json';
const pagesDir = process.argv[3] || '/tmp/daily';   // built output: the only place that says what a visitor sees
const reg = JSON.parse(readFileSync(src, 'utf8'));
const rows = reg.table || [];

const svcOf = (r) => (r.kind === 'shard' && r.of) ? String(r.of) : String(r.n);
const excluded = rows.filter((r) => r.kind === 'test');
const shards = rows.filter((r) => r.kind === 'shard');
const services = new Map();
for (const r of rows) {
  if (r.kind === 'test') continue;
  const id = svcOf(r);
  const cur = services.get(id);
  if (!cur || r.kind === 'service') {
    services.set(id, { ...r, n: id, lastOk: cur && cur.lastOk ? true : r.lastOk,
      lastRun: cur && cur.lastRun && cur.lastRun > (r.lastRun || '') ? cur.lastRun : r.lastRun });
  } else if (cur) {
    cur.lastOk = cur.lastOk || r.lastOk;
    if ((r.lastRun || '') > (cur.lastRun || '')) cur.lastRun = r.lastRun;
    if (!cur.lastError && r.lastError) cur.lastError = r.lastError;
  }
}
const list = [...services.values()];

const build = readFileSync(pagesDir + '/build.mjs', 'utf8');
const block = build.split('const CLOSED = {')[1].split('\n};')[0];
const closed = {};
for (const m of block.matchAll(/'(\d{3})':\s*"([^"]*)"/g)) closed[m[1]] = m[2];
/* خريطة تانية للقفل: صفحة بتوثّق اللي المصدر بينشره، والبيع مقفول عليها لسبب مكتوب في الصفحة
   نفسها (مفيش مواعيد تقديم، مفيش سعر وحدة...). الخريطة دي كانت مش مقروءة هنا، فالصفوف السبعة
   اللي فيها كانوا بيسقطوا من التجميع: ٨٦ + ٢١ + ٠ = ١٠٧ والإجمالي ١١٤. */
const nosaleBlock = build.split('const NOSALE = {')[1].split('\n};')[0];
const nosale = {};
for (const m of nosaleBlock.matchAll(/'(\d{3})':\s*"([^"]*)"/g)) nosale[m[1]] = m[2];
const bothMaps = Object.keys(nosale).filter((n) => closed[n]);
if (bothMaps.length) throw new Error('RED: صف في خريطتي القفل مع بعض: ' + bothMaps.join('، '));

/* A page that shows the offer is a page a visitor can act on. The registry says the run
   succeeded; the built HTML says whether the page shows the offer or a closure notice.
   The freshness guard closes a page whose stored message is not from the current cycle, and
   that closure is invisible in the registry — so the page count is read from the page. */
/* ٢١ ديسمبر ٢٠٢٦: المفتاح بقى فعل الزائر مش نص الزرار. قبل كده كان بيتعرّف على جملة
   «ابدأ من البوت على تيليجرام»، ولما الزرار اتغيّر لكود الخدمة المباشر (البند ٨) الجملة
   اختفت من ٨٦ صفحة، والصفحات اللي بتتباع كلها اتقريت «مقفولة» والرقم طلع غلط.
   المقياس الصح: صفحة فيها عدّاد الشراء بيفتح البوت على الخدمة دي = صفحة الزائر يقدر يعمل عليها حاجة. */
const CTA = 'workers.dev/buy?svc=';
const CTA_ALT = 't.me/mashari3na_bot?start=';
const GUARD = 'لسه مش مفتوحة للاشتراك';
const pageState = (n) => {
  let t = '';
  try { t = readFileSync(pagesDir + '/p/' + n + '/index.html', 'utf8'); } catch { return 'missing'; }
  if (t.includes(CTA) || t.includes(CTA_ALT)) return 'cta';
  if (t.includes(GUARD)) return 'guard';
  return 'closed';
};

const out = list.map((x) => ({
  n: x.n, name: x.name, status: x.status, reason: x.reason || '', every: x.every || 0,
  lastRun: x.lastRun || null, lastOk: x.lastOk === true, firstOk: x.firstOk || null,
  thin: !!x.thin, lastError: x.lastError || '',
  heldClosed: !!closed[x.n], nosale: !!nosale[x.n], closedReason: closed[x.n] || nosale[x.n] || '',
  page: x.lastOk ? pageState(x.n) : 'not-ok',
})).sort((a, b) => a.n.localeCompare(b.n));

const ok = out.filter((r) => r.lastOk);
const failed = out.filter((r) => r.status === 'running' && !r.lastOk && r.lastError);
/* رقمين للعرض، وكل واحد بيقول هو مين:
   - الحي (live): متقاس من الصفحات المبنية في التشغيل ده.
   - آخر يوم كامل: أعلى قياس اتسجل في يوم قاهرة خلص. الكاتب الوحيد للملف ده هو السكربت ده
     (زي registry-history اللي البناء بيكتبه) — مفيش كاتب تاني، ومفيش تخمين لو اليوم مش مسجل. */
const cairoDate = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const DAILY = pagesDir + '/data/offer-daily.json';
let dailyDays = {};
try { dailyDays = JSON.parse(readFileSync(DAILY, 'utf8')).days || {}; } catch { dailyDays = {}; }
const todayCairo = cairoDate();
const liveOffer = ok.filter((r) => r.page === 'cta').length;
/* 15 ديسمبر 2026: صفحة ممكن تعرض نتيجة متحققة بتاريخها ومتبيعش (صف وقع ومعه نتيجة قديمة).
   الأرقام دي بتتقاس من الـHTML المبني، مش من السجل — نفس قاعدة رقم العرض. */
/* التاريخ بيتقاس من محتوى الصفحة مش من شكل التسمية: صفحات كتير بتعرض وقتها تحت تسمية تانية
   («بتاريخها» بدل «آخر تحقق:»)، فعدّ التسمية كان بيطلع صفر وده بيقول «كل النتائج حديثة» وهو غلط. */
let resultPages = 0, resultToday = 0, datedPages = 0, resultUndated = 0, resultNotSellable = 0;
try {
  for (const d of readdirSync(pagesDir + '/p', { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    let h = '';
    try { h = readFileSync(pagesDir + '/p/' + d.name + '/index.html', 'utf8'); } catch { continue; }
    const hasResult = h.includes('آخر رسالة فعلية') || h.includes('رسالة حقيقية');
    if (!hasResult) continue;
    resultPages++;
    if (!h.includes('class="sticky"')) resultNotSellable++;
    const txt = h.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ');
    const m = txt.match(/(\d{4}-\d{2}-\d{2})/);
    if (!m) resultUndated++;
    else if (m[1] === todayCairo) resultToday++;
    else datedPages++;
  }
} catch {}
/* كل صف نجح لازم يقع في مجموعة واحدة بس، والمجموعات لازم تجمع الإجمالي. ده الفحص اللي
   كان ناقص: ٨٦ + ٢١ + ٠ كانوا بيتكتبوا كأنهم ١١٤، والفرق سبع صفوف في خريطة قفل تانية. */
const bucketOf = (r) => r.page === 'cta' ? 'offer'
  : r.heldClosed ? 'held'
  : nosale[r.n] ? 'nosale'
  : r.page === 'guard' ? 'guard'
  : r.page === 'missing' ? 'missing'
  : 'unclassified';
// 'closed' بقى مجموعة صريحة: صفحة موجودة وبتقول «مفيش دفع» — مش صف مجهول.
const bucketOf2 = (r) => { const b = bucketOf(r); return b === 'unclassified' && r.page === 'closed' ? 'closed' : b; };
const buckets = { offer: 0, held: 0, nosale: 0, guard: 0, closed: 0, missing: 0, unclassified: 0 };
for (const r of ok) buckets[bucketOf2(r)]++;
const bucketed = buckets.offer + buckets.held + buckets.nosale + buckets.guard + buckets.closed + buckets.missing;
if (buckets.unclassified || bucketed !== ok.length) {
  const loose = ok.filter((r) => bucketOf2(r) === 'unclassified').map((r) => r.n + '(' + r.page + ')');
  throw new Error(`RED: تجميع الصفحات مش مطابق — المجموعات ${bucketed} والإجمالي ${ok.length}`
    + (loose.length ? `؛ صفوف مش مصنّفة: ${loose.join('، ')}` : ''));
}
console.error('split: offer ' + buckets.offer + ' + held ' + buckets.held + ' + nosale ' + buckets.nosale
  + ' + guard ' + buckets.guard + ' + closed ' + buckets.closed + ' + missing ' + buckets.missing + ' = ' + bucketed + ' of ' + ok.length);
const seenToday = dailyDays[todayCairo] ? Number(dailyDays[todayCairo].max) || 0 : 0;
if (!dailyDays[todayCairo] || liveOffer > seenToday) {
  dailyDays[todayCairo] = { max: Math.max(liveOffer, seenToday), at: new Date().toISOString().slice(0, 16) + 'Z', basis: 'عدد صفحات العرض المتقاس من البناء في التشغيل ده' };
}
const pastDays = Object.keys(dailyDays).filter((d) => d < todayCairo).sort();
const lastFull = pastDays.length ? pastDays[pastDays.length - 1] : null;
/* مفيش تعمير ليوم ناقص: اليوم اللي مفيش فيه قياس بيتقال عنه «مفيش سجل»، ومابيتاخدش رقم اليوم اللي قبله. */
const cairoYesterday = cairoDate(new Date(Date.now() - 86400000));
const gapDays = [];
if (lastFull) {
  for (let t = Date.parse(lastFull + 'T00:00:00Z') + 86400000; t < Date.parse(cairoYesterday + 'T00:00:00Z'); t += 86400000) {
    const ds = new Date(t).toISOString().slice(0, 10);
    if (!dailyDays[ds]) gapDays.push(ds);
  }
}
writeFileSync(DAILY, JSON.stringify({
  note: 'أعلى عدد صفحات عرضت العرض لكل يوم قاهرة. الكاتب الوحيد: scripts/tracker-gen.mjs. اليوم اللي لسه ما خلصش بيتحدث بالزيادة بس.',
  days: dailyDays,
}, null, 1) + '\n');

const snap = {
  fetchedAt: new Date().toISOString().slice(0, 16) + 'Z',
  source: 'https://ops-runner.resttime-pilot.workers.dev/registry',
  rows: out.length,
  running: out.filter((r) => r.status === 'running').length,
  ok: ok.length,
  failed: failed.length,
  needs_source: out.filter((r) => r.status === 'needs_source').length,
  thin: out.filter((r) => r.thin).length,
  stopped_approval: out.filter((r) => r.status === 'stopped_approval').length,
  heldClosed: buckets.held,
  nosale: buckets.nosale,
  sellable: ok.filter((r) => r.page === 'cta').length,
  displayOffer: liveOffer,
  rowsHash: 0,
  displayOfferLive: liveOffer,
  displayResult: resultPages,
  displayResultToday: resultToday,
  displayResultUndated: resultUndated,
  displayResultDated: datedPages,
  displayResultNotSellable: resultNotSellable,
  displayOfferLastFullDay: lastFull ? Number(dailyDays[lastFull].max) : null,
  displayOfferLastFullDayDate: lastFull,
  displayOfferLastFullDayNote: lastFull
    ? `آخر يوم كامل (${lastFull}): أعلى عدد صفحات عرضت العرض في اليوم ده، اتقاس ${dailyDays[lastFull].at}`
      + (gapDays.length ? ` · مفيش سجل لـ${gapDays.length} يوم قبل كده (${gapDays.join('، ')}) — ومش معمّر برقم يوم تاني` : '')
    : 'مفيش يوم كامل متسجل لسه — أول رقم هيتسجل بعد ما يوم قاهرة يخلص',
  guardClosed: buckets.guard,
  pageMissing: buckets.missing,
  closedByDesign: buckets.held + buckets.nosale,
  displayOfferBasis: 'متقاس من صفحة الخدمة اللي اتبنت: فيها زرار الشراء ولا لأ — مش من سجل التشغيل',
  purchasable: 0,
  purchasableBasis: 'الدفع تحويل فودافون كاش والتفعيل بعد مراجعة بإيد علي — مفيش صفحة بتكمل شراء لوحدها (مراجعة 10 ديسمبر 2026)',
  excluded: excluded.length,
  excludedNote: excluded.length ? `استُثنى ${excluded.length} صف اختبار (${excluded.map((r) => r.n).join('، ')})` : '',
  merged: shards.length ? `اتضم ${shards.length} صف شق لخدمته (${shards.map((r) => r.n + '→' + r.of).join('، ')})` : '',
};
const typ = ' as { fetchedAt: string; source: string; rows: number; running: number; ok: number; failed: number; needs_source: number; stopped_approval: number; thin: number; heldClosed: number; nosale: number; closedByDesign: number; sellable: number; displayOffer: number; displayOfferLive: number; displayResult: number; displayResultToday: number; displayResultUndated: number; displayResultDated: number; displayResultNotSellable: number; displayOfferLastFullDay: number | null; displayOfferLastFullDayDate: string | null; displayOfferLastFullDayNote: string; guardClosed: number; pageMissing: number; displayOfferBasis: string; purchasable: number; purchasableBasis: string; excluded: number; excludedNote: string; merged: string };';

/* الفرق بيتقاس قبل الكتابة: النشر بيحصل بس لما رقم يتغيّر فعلاً، مش عشان الساعة بقت 23:00. */
let prev = null;
try {
  const t = readFileSync('src/runner.ts', 'utf8');
  const m = t.match(/export const runnerSnapshot = (\{[^\n]*?\}) as \{/);
  if (m) prev = JSON.parse(m[1]);
} catch { prev = null; }
/* بصمة الصفوف: لو صفين اتبادلوا الحالة (واحد رجع وواحد وقع) الأعداد ماتتغيرش،
   لكن الجدول اللي في الملف بيبقى غلط. البصمة بتخلي التبديل تغيير. */
const rowsFingerprint = out.map((r) => r.n + ':' + r.status + ':' + (r.lastOk ? 'ok' : 'x')).join('|');
const rowsHash = (() => { let h = 0; for (const ch of rowsFingerprint) { h = (h * 31 + ch.charCodeAt(0)) | 0; } return h; })();
snap.rowsHash = rowsHash;
/* 14 ديسمبر: بوابة التغيير كانت بتقارن أرقام بس. لما «آخر يوم كامل» اتنقل من 12 إلى 13 بنفس الرقم 82،
   البوابة قالت «مفيش تغيير» والملف كان هيفضل يقول 12-12 — تاريخ غلط جوه رقم صح. التاريخ والنص بقوا جزء من المقارنة. */
const WATCH = ['ok', 'failed', 'running', 'needs_source', 'stopped_approval', 'displayOfferLive', 'displayOfferLastFullDay', 'displayOfferLastFullDayDate', 'displayOfferLastFullDayNote', 'displayResult', 'displayResultToday', 'displayResultUndated', 'displayResultDated', 'nosale', 'closedByDesign', 'displayResultNotSellable', 'guardClosed', 'heldClosed', 'rowsHash'];
const diffs = prev ? WATCH.filter((k) => JSON.stringify(prev[k]) !== JSON.stringify(snap[k])).map((k) => `${k}: ${JSON.stringify(prev[k])} → ${JSON.stringify(snap[k])}`) : ['أول تشغيل — مفيش نسخة سابقة'];
console.error('change: ' + (diffs.length ? 'yes — ' + diffs.join(' · ') : 'no'));

let f = readFileSync('src/runner.ts', 'utf8').split('\n');
for (let i = 0; i < f.length; i++) if (f[i].startsWith('export const runnerSnapshot')) {
  f[i] = 'export const runnerSnapshot = ' + JSON.stringify(snap) + typ; break;
}
f = f.join('\n');
const s = f.indexOf('export const runnerTable: RunnerRow[] = [');
const e = f.indexOf('\n];', s) + 3;
f = f.slice(0, s) + 'export const runnerTable: RunnerRow[] = ' + JSON.stringify(out, null, 1) + ';' + f.slice(e);
writeFileSync('src/runner.ts', f);
console.log(JSON.stringify(snap, null, 1));
