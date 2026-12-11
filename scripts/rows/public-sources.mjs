/* صفوف ليها مصدر عام — التنفيذ الفعلي، جاهز للاستيراد من المشغّل.
   كل صف بيرجّع { ok, text, numbers, refused? } — والنص هو اللي بيتبعت.
   القاعدة: أي رقم بيعدّي حده المعلن بيترفض ويتقال سببه، ومفيش صفر بدل خطأ قراءة. */

const UA = { 'User-Agent': 'mashari3-rows' };
const num = (v) => {
  const s = String(v ?? '').replace(/,/g, '').trim();
  if (!s) return null;                     // مش صفر: مفيش قيمة
  const n = Number(s);
  if (!Number.isFinite(n)) throw new Error('unparseable number: ' + s);
  return n;
};
const get = async (url, init) => {
  const r = await fetch(url, { ...init, headers: { ...UA, ...(init?.headers || {}) } });
  if (!r.ok) throw new Error(`HTTP ${r.status} from ${url}`);
  return r;
};

/* ---------- 267: رادار الوظائف عن بعد ---------- */
export async function row267() {
  const ads = [];
  const skipped = { remoteok: 0, remotive: 0, arbeitnow: 0 };
  try {
    const ro = await (await get('https://remoteok.com/api')).json();
    for (const r of ro.slice(1)) ads.push({ title: r.position, company: r.company, loc: r.location, salary: r.salary_min ? true : false, tags: r.tags || [] });
  } catch (e) { skipped.remoteok++; }
  try {
    const rem = await (await get('https://remotive.com/api/remote-jobs?limit=200')).json();
    for (const r of rem.jobs || []) ads.push({ title: r.title, company: r.company_name, loc: r.candidate_required_location, salary: !!r.salary, tags: r.category ? [r.category] : [] });
  } catch (e) { skipped.remotive++; }
  try {
    const arb = await (await get('https://www.arbeitnow.com/api/job-board-api')).json();
    for (const r of arb.data || []) ads.push({ title: r.title, company: r.company_name, loc: r.location, salary: false, tags: r.tags || [] });
  } catch (e) { skipped.arbeitnow++; }

  const bound = 2000;
  if (ads.length > bound) return { ok: false, refused: `عدد الإعلانات ${ads.length} عدّى الحد ${bound} — مش بنعرضه` };
  const paid = ads.filter((a) => a.salary).length;
  const mena = ads.filter((a) => /egypt|mena|middle east|arab|anywhere|worldwide/i.test(a.loc || '')).length;
  const tags = {};
  for (const a of ads) for (const t of a.tags) tags[String(t).toLowerCase()] = (tags[String(t).toLowerCase()] || 0) + 1;
  const topTags = Object.entries(tags).sort((x, y) => y[1] - x[1]).slice(0, 3);
  const dead = Object.entries(skipped).filter(([, v]) => v).map(([k]) => k);
  const lines = [
    `إعلانات وظائف عن بعد: ${ads.length} إعلان من ${3 - dead.length} مصادر.`,
    `براتب مكتوب: ${paid} (${ads.length ? Math.round((paid / ads.length) * 100) : 0}%) · مفتوح لمصر أو المنطقة: ${mena}.`,
    topTags.length ? `أكتر تخصصات مطلوبة: ${topTags.map(([t, c]) => `${t} (${c})`).join(' · ')}.` : 'مفيش وسوم في الدفعة دي.',
  ];
  if (dead.length) lines.push(`مصادر مردتش في الدورة دي: ${dead.join(', ')} — الأرقام فوق من الباقي بس.`);
  return { ok: true, text: lines.join('\n'), numbers: { ads: ads.length, paid, mena } };
}

/* ---------- 253 / 260 / 298: مناقصات وفرص عالية القيمة ---------- */
async function worldBank(rows = 100) {
  const url = `https://search.worldbank.org/api/v2/projects?format=json&rows=${rows}&fl=id,project_name,countryname,totalamt,boardapprovaldate`;
  const d = await (await get(url)).json();
  const projects = Object.values(d.projects || {});
  const bad = [];
  const withAmount = [];
  for (const p of projects) {
    let a = null;
    try { a = num(p.totalamt); } catch (e) { bad.push(p.id); }
    if (a && a > 0) withAmount.push({ id: p.id, name: p.project_name, country: p.countryname, amount: a });
  }
  return { projects, withAmount, bad };
}

export async function row253() {
  const { projects, withAmount, bad } = await worldBank();
  const CEIL = 100_000_000_000;
  const over = withAmount.filter((p) => p.amount > CEIL);
  if (over.length) return { ok: false, refused: `${over.length} مشروع عدّى حد ${CEIL} — أعلى واحد ${over[0].amount}` };
  const lines = [
    `مناقصات ومشاريع معلنة: ${projects.length} مشروع من البنك الدولي.`,
    `بمبلغ معلن: ${withAmount.length} · من غير مبلغ: ${projects.length - withAmount.length - bad.length} (مش بتترتب، وبتتقال).`,
  ];
  if (bad.length) lines.push(`مبلغ مش مقروء في ${bad.length} مشروع — مش محسوب في أي رقم فوق.`);
  if (withAmount.length) {
    const top = [...withAmount].sort((a, b) => b.amount - a.amount)[0];
    lines.push(`أعلى مبلغ: ${(top.amount / 1e6).toFixed(0)} مليون دولار — ${top.country} · ${String(top.name).slice(0, 60)}.`);
  }
  return { ok: true, text: lines.join('\n'), numbers: { projects: projects.length, withAmount: withAmount.length, unreadable: bad.length } };
}

export async function row260(threshold = 10_000_000) {
  const { withAmount } = await worldBank();
  const big = withAmount.filter((p) => p.amount >= threshold).sort((a, b) => b.amount - a.amount);
  const lines = big.length
    ? [`فرص فوق ${threshold / 1e6} مليون دولار: ${big.length} فرصة.`,
       ...big.slice(0, 5).map((p) => `· ${(p.amount / 1e6).toFixed(0)}M — ${p.country} · ${String(p.name).slice(0, 60)}`)]
    : [`مفيش فرصة فوق ${threshold / 1e6} مليون دولار في الدفعة دي — الرقم صفر لأن الدفعة مفيهاش، مش لأن الحساب وقع.`];
  return { ok: true, text: lines.join('\n'), numbers: { over_threshold: big.length, threshold } };
}

export const rows = { '267': row267, '253': row253, '260': row260, '298': row260 };
