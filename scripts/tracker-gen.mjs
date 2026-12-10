/* Regenerate runnerSnapshot + runnerTable from the ops-runner registry.
   Counts are per SERVICE: a test row is not a service, and a shard row (kind "shard",
   of "<service>") belongs to its service and must not be counted twice.
   Exclusions are printed, so a number can be checked by whoever reads it. */
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const src = process.argv[2] || '/tmp/reg.json';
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

const build = readFileSync('/tmp/m3q/build.mjs', 'utf8');
const block = build.split('const CLOSED = {')[1].split('\n};')[0];
const closed = {};
for (const m of block.matchAll(/'(\d{3})':\s*"([^"]*)"/g)) closed[m[1]] = m[2];

const out = list.map((x) => ({
  n: x.n, name: x.name, status: x.status, reason: x.reason || '', every: x.every || 0,
  lastRun: x.lastRun || null, lastOk: x.lastOk === true, firstOk: x.firstOk || null,
  thin: !!x.thin, lastError: x.lastError || '',
  heldClosed: !!closed[x.n], closedReason: closed[x.n] || '',
})).sort((a, b) => a.n.localeCompare(b.n));

const ok = out.filter((r) => r.lastOk);
const failed = out.filter((r) => r.status === 'running' && !r.lastOk && r.lastError);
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
  heldClosed: ok.filter((r) => r.heldClosed).length,
  sellable: ok.filter((r) => !r.heldClosed).length,
  displayOffer: ok.filter((r) => !r.heldClosed).length,
  purchasable: 0,
  purchasableBasis: 'الدفع تحويل فودافون كاش والتفعيل بعد مراجعة بإيد علي — مفيش صفحة بتكمل شراء لوحدها (مراجعة 10 ديسمبر 2026)',
  excluded: excluded.length,
  excludedNote: excluded.length ? `استُثنى ${excluded.length} صف اختبار (${excluded.map((r) => r.n).join('، ')})` : '',
  merged: shards.length ? `اتضم ${shards.length} صف شق لخدمته (${shards.map((r) => r.n + '→' + r.of).join('، ')})` : '',
};
const typ = ' as { fetchedAt: string; source: string; rows: number; running: number; ok: number; failed: number; needs_source: number; stopped_approval: number; thin: number; heldClosed: number; sellable: number; displayOffer: number; purchasable: number; purchasableBasis: string; excluded: number; excludedNote: string; merged: string };';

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
