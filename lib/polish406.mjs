// تنضيف رسالة 406 قبل العرض: عربي للتخصصات، سقف تكرار، شيل سطر أعلى راتب.
// مبيغيّرش أي حقيقة: نفس الإعلانات ونفس اللينكات ونفس الرواتب ونفس شرط المكان.

const CAT = {
  sales: 'مبيعات', programming: 'برمجة', marketing: 'تسويق', consulting: 'استشارات',
  support: 'دعم', writing: 'كتابة', infosec: 'أمن معلومات', design: 'تصميم',
  finance: 'مالية', engineering: 'هندسة', data: 'بيانات', product: 'منتج',
  legal: 'قانوني', hr: 'موارد بشرية', ops: 'تشغيل', admin: 'إداري', qa: 'جودة',
};
const CAT_RE = new RegExp('^(' + Object.keys(CAT).join('|') + ')\\b');
const ARAB = ['مصر', 'السعودية', 'الإمارات', 'قطر', 'الكويت', 'البحرين', 'عمان', 'الأردن', 'لبنان', 'العراق', 'المغرب', 'الجزائر', 'تونس', 'السودان', 'اليمن', 'فلسطين', 'ليبيا'];

const TOKEN_RE = new RegExp('(^|[\\s·,])(' + Object.keys(CAT).join('|') + ')(?=[\\s·,]|$)', 'g');
const tr = (l) => (l.indexOf('http') > -1 ? l : l.replace(TOKEN_RE, (m, pre, w) => pre + (CAT[w] || w)));
const urlOf = (lines) => (lines.join('\n').match(/https?:\/\/\S+/) || [''])[0];

export function polish406(text, opts = {}) {
  const geo = opts.geo || {};
  const lines = String(text).split('\n');
  const start = lines.findIndex((l) => /^\d+\)/.test(l));
  if (start < 0) return { text: String(text), dropped: [], kept: 0, total: 0 };
  let end = lines.findIndex((l, i) => i > start && /^من \d+/.test(l));
  if (end < 0) end = lines.length;

  const head = lines.slice(0, start).map(tr).filter((l) => !/^أعلى راتب/.test(l.trim()));
  const foot = lines.slice(end).map(tr);

  const jobs = [];
  let cur = null;
  for (const l of lines.slice(start, end)) {
    if (/^\d+\)/.test(l)) { if (cur) jobs.push(cur); cur = [l.replace(/^\d+\)\s*/, '')]; }
    else if (cur) cur.push(l);
  }
  if (cur) jobs.push(cur);

  const BLOCK = [/nominee/i, /named director/i, /مدير بالاسم/i, /رسوم تدريب/i, /تدفع رسوم/i, /pay a fee/i, /registration fee/i, /no experience[^.]{0,40}fixed income/i];
const blocked = (lines) => BLOCK.some((re) => re.test(lines.join(' ')));

const seenCompany = new Map();
  const seenTitle = new Set();
  const kept = [];
  const dropped = [];
  for (const j of jobs) {
    if (blocked(j)) { dropped.push(j[0]); continue; }
    const title = j[0];
    const company = (title.split('—')[1] || '').replace(/\(.*?\)/g, '').trim();
    const norm = title.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9\u0600-\u06FF ]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (seenTitle.has(norm)) continue;
    if (company && (seenCompany.get(company) || 0) >= 2) continue;
    seenTitle.add(norm);
    if (company) seenCompany.set(company, (seenCompany.get(company) || 0) + 1);
    kept.push(j.map(tr));
  }

  const arabTagged = kept.filter((j) => ARAB.indexOf(geo[urlOf(j)]) > -1).length;
  const out = head.slice();
  if (!arabTagged) out.splice(1, 0, '', 'مفيش وظايف عربية في تشغيل النهاردة — بنجيب مصادر عربية دلوقتي.');

  const body = kept.map((j, i) => `${i + 1}) ${j[0]}\n` + j.slice(1).map((x) => x.replace(/\s+$/, '')).filter((x) => x.trim()).join('\n'));
  const foot2 = foot.map((l) => l.replace(/اخترنا لك \d+/, `اخترنا لك ${kept.length}`)
    .replace(/^من (\d+) إعلان النهاردة، اخترنا لك (\d+)\.$/, 'من $1 إعلان النهاردة، اخترنا لك $2 بعد شيل التكرار (إعلانين كحد أقصى لنفس الشركة وإعلان واحد لكل عنوان).'));

  const text2 = [...out, '', ...body, '', ...foot2].join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { text: text2, dropped, kept: kept.length, total: jobs.length };
}
