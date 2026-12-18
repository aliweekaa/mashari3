#!/usr/bin/env node
// حارس أخطاء التشغيل — بيراقب /log على أخطاء «اسم مستخدم قبل تعريفه» والأخطاء الشبيهة،
// ولو ظهرت بيعيد نشر آخر نسخة شغالة معروفة (نفس النسخة اللي في /downloads/opssrc).
//
//   node scripts/ops-watchdog.mjs            # كشف + إصلاح لو لزم
//   node scripts/ops-watchdog.mjs --dry      # كشف بس، من غير نشر
//
// الحالة بتتسجل في data/ops-watchdog.json (بتترفع مع الريبو، فالسجل دائم):
// كل مرة: الوقت · الخطأ الحرفي · النسخة اللي اتنشرت · النتيجة.
// حد أمان: نشرين في اليوم. التالت بيوقف ويطلب تدخل.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const LOG_URL = process.env.OPS_LOG_URL || 'https://ops-runner.resttime-pilot.workers.dev/log';
const STATE = new URL('../data/ops-watchdog.json', import.meta.url).pathname;
const SRC = process.env.OPS_SRC || '/downloads/opssrc';
const DRY = process.argv.includes('--dry');
const WAIT = Number(process.env.WATCHDOG_WAIT || 0);
const PATTERN = /(is not defined|is not a function|ReferenceError|Cannot access .* before initialization)/i;

const cairoDate = (d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

const readState = () => {
  try { return JSON.parse(readFileSync(STATE, 'utf8')); } catch { return { incidents: [] }; }
};
const writeState = (s) => writeFileSync(STATE, JSON.stringify(s, null, 1) + '\n');

async function fetchLog() {
  const r = await fetch(LOG_URL, { headers: { 'user-agent': 'ops-watchdog' } });
  if (!r.ok) throw new Error('log returned ' + r.status);
  const j = await r.json();
  return Array.isArray(j) ? j : (j.log || j.entries || []);
}

function scan(entries) {
  // بنبص على أحدث دورة فيها نتيجة مشتركين أو أسعار بس — خطأ قديم اتعالج مش عطل حالي.
  const hits = [];
  const newest = entries.find((e) => e && (e.subscriber || e.priceRefresh));
  for (const e of newest ? [newest] : []) {
    const errs = [];
    if (e.subscriber && e.subscriber.error) errs.push(String(e.subscriber.error));
    if (e.priceRefresh && e.priceRefresh.error) errs.push(String(e.priceRefresh.error));
    if (e.priceRefresh && e.priceRefresh.body) {
      try { const b = JSON.parse(e.priceRefresh.body); if (b.error) errs.push(String(b.error)); } catch {}
    }
    for (const err of errs) if (PATTERN.test(err)) hits.push({ at: e.at, error: err.slice(0, 200) });
  }
  return hits;
}

const state = readState();
let entries;
try { entries = await fetchLog(); } catch (err) {
  console.log('RED: مش قادر أقرا السجل — ' + err.message);
  process.exit(1);
}

const hits = scan(entries);
if (!hits.length) {
  console.log('GREEN: أحدث دورة مشتركين/أسعار مفيهاش أخطاء «اسم قبل تعريفه»');
  process.exit(0);
}

const latest = hits[0];
console.log('RED: لقيت خطأ — ' + latest.at + ' — ' + latest.error);

const today = cairoDate();
const todayRedeploys = state.incidents.filter((i) => i.date === today && i.action === 'redeploy').length;
if (todayRedeploys >= 2) {
  console.log(`RED: اتصلح مرتين النهاردة (${todayRedeploys}). مش هعمل نشر تالت — محتاج قرار.`);
  state.incidents.push({ date: today, at: new Date().toISOString(), error: latest.error, action: 'stopped', result: 'limit reached' });
  writeState(state);
  process.exit(2);
}

if (DRY) {
  console.log('DRY: كنت هعيد نشر آخر نسخة شغالة من ' + SRC);
  process.exit(0);
}

if (!existsSync(SRC)) {
  console.log('RED: مفيش مصدر عند ' + SRC + ' — مش قادر أعيد النشر');
  state.incidents.push({ date: today, at: new Date().toISOString(), error: latest.error, action: 'none', result: 'source missing' });
  writeState(state);
  process.exit(1);
}

let version = '';
try {
  const tokFile = process.env.CLOUDFLARE_API_TOKEN_FILE || '/home/sandbox/.vault/cloudflare-api-token-nexora-keepalive-deploy-1af7fa/password';
  const tok = process.env.CLOUDFLARE_API_TOKEN || (existsSync(tokFile) ? readFileSync(tokFile, 'utf8').trim() : '');
  if (!tok) { console.log('RED: مفيش توكن Cloudflare — مش هقدر أنشر'); process.exit(1); }
  const out = execFileSync('npx', ['--yes', 'wrangler@3', 'deploy'], {
    cwd: SRC, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, CLOUDFLARE_API_TOKEN: tok, CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID || '31119fa103f4dec8919f4107018093e1' },
    timeout: 110000,
  });
  version = (out.match(/Current Version ID:\s*(\S+)/) || [])[1] || 'unknown';
  console.log('اتنشر آخر نسخة شغالة: ' + version);
} catch (err) {
  console.log('RED: النشر فشل — ' + String(err.message || err).slice(0, 200));
  state.incidents.push({ date: today, at: new Date().toISOString(), error: latest.error, action: 'redeploy', result: 'deploy failed' });
  writeState(state);
  process.exit(1);
}

let result = 'deployed, not verified';
if (WAIT > 0) {
  await new Promise((r) => setTimeout(r, WAIT * 1000));
  try {
    const after = scan(await fetchLog());
    result = after.length ? 'still failing' : 'recovered';
  } catch { result = 'verify failed'; }
  console.log('النتيجة بعد الانتظار: ' + result);
}

state.incidents.push({ date: today, at: new Date().toISOString(), error: latest.error, action: 'redeploy', version, result });
writeState(state);
process.exit(result === 'still failing' ? 1 : 0);
