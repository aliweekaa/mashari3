/* صف 042 — مراقب المنافسين في التوظيف.
   الحالة: كل حاجة جاهزة ما عدا مدخلين من علي — أسماء المنافسين (قايمة في data/competitors.json)
   ومفتاح Jooble مصر (دوسة موافقة واحدة، المفتاح مش بيلمس الريبو).

   المصادر:
   - Jooble REST: POST https://{host}/api/{key} بجسم {keywords, location, companysearch, page, ResultOnPage}
     والرد {totalCount, jobs:[{title, company, location, link, updated, salary, source}]}.
     مضيف مصر لوحده وليه مفتاحه لوحده (eg.jooble.org) — المفتاح اللي على jooble.org بيجيب أمريكا بس.
   - Arbeitnow (من غير مفتاح): GET https://www.arbeitnow.com/api/job-board-api — company_name و title و url.
     تغطيته أوروبية، فبتلقط بس المنافس اللي بينشر عن بعد.

   القواعد المعلنة:
   - أي إعلان فوق الحد (500 في الدورة) = الصف بيرفض ويقول الرقم.
   - مجموع إعلانات كل منافس لازم يساوي الإجمالي، ومنافس مالوش إعلانات بيطبع صفر من الفئة نفسها.
   - "جديد من آخر تشغيل" مش بيطبع: مفيش سجل تخزين ليه كاتب واحد لسه، والادعاء بجديد من غير سجل كذب.
*/

const BOUND_PER_RUN = 500;
const PER_COMPANY_CAP = 200;
const UA = { 'User-Agent': 'mashari3-rows' };
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').trim();

async function arbeitnow() {
  const r = await fetch('https://www.arbeitnow.com/api/job-board-api', { headers: UA });
  if (!r.ok) throw new Error('HTTP ' + r.status + ' من arbeitnow');
  const d = await r.json();
  return (d.data || []).map((j) => ({
    company: j.company_name, title: j.title, loc: j.location || '', link: j.url, feed: 'arbeitnow',
  }));
}

async function jooble(name, { key, host }) {
  const body = { keywords: name, location: 'Egypt', companysearch: true, page: 1, ResultOnPage: 20 };
  const r = await fetch(`https://${host}/api/${key}`, {
    method: 'POST',
    headers: { ...UA, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error('HTTP ' + r.status + ' من Jooble');
  const d = await r.json();
  const total = Number(d.totalCount);
  if (!Number.isFinite(total)) throw new Error('Jooble مردّش totalCount رقم');
  return {
    total,
    jobs: (d.jobs || []).map((j) => ({
      company: j.company, title: j.title, loc: j.location || '', link: j.link, feed: 'jooble',
    })),
  };
}

export async function row042({ competitors = [], joobleKey = null, joobleHost = 'eg.jooble.org', testLabel = null } = {}) {
  const names = competitors.map((c) => String(c).trim()).filter(Boolean);
  if (!names.length) {
    return {
      ok: false,
      refused:
        'مفيش قايمة منافسين، فالصف مش هيقول حاجة. اللي ناقص: أسماء الشركات أو الوكالات اللي علي عايز يراقب توظيفها — ' +
        'سطر واحد بأسماء، وبعدها الصف بيشتغل على طول. مفيش اسم متألف هنا ومش بنخترع واحد.',
      numbers: { competitors: 0 },
    };
  }

  const skipped = [];
  const byCompany = new Map(names.map((n) => [n, []]));

  // Arbeitnow: من غير مفتاح، بيتلقط بس اللي بينشر عن بعد.
  try {
    for (const ad of await arbeitnow()) {
      const hit = names.find((n) => norm(ad.company) === norm(n));
      if (hit) byCompany.get(hit).push(ad);
    }
  } catch (e) {
    skipped.push('arbeitnow: ' + e.message);
  }

  // Jooble: محتاج مفتاح مصر. من غير مفتاح بيتقال إنه مش داخل في العدّ — مش صفر.
  const joobleNote = [];
  for (const name of names) {
    if (!joobleKey) {
      joobleNote.push(name);
      continue;
    }
    try {
      const res = await jooble(name, { key: joobleKey, host: joobleHost });
      for (const j of res.jobs) {
        if (norm(j.company) === norm(name)) byCompany.get(name).push(j);
      }
    } catch (e) {
      skipped.push(`jooble/${name}: ` + e.message);
    }
  }

  const all = [...byCompany.values()].flat();
  if (all.length > BOUND_PER_RUN) {
    return { ok: false, refused: `عدد الإعلانات ${all.length} عدّى الحد ${BOUND_PER_RUN} — الصف مش بيعرض رقم مش متأكد منه.`, numbers: { ads: all.length } };
  }
  for (const [name, ads] of byCompany) {
    if (ads.length > PER_COMPANY_CAP) {
      return { ok: false, refused: `${name}: ${ads.length} إعلان عدّى حد ${PER_COMPANY_CAP} للمنافس الواحد — بيتأكد قبل ما يتبعت.`, numbers: { ads: all.length } };
    }
  }
  const sum = [...byCompany.values()].reduce((a, b) => a + b.length, 0);
  if (sum !== all.length) throw new Error('مجموع المنافسين مش مطابق للإجمالي');

  const hiring = [...byCompany.entries()].filter(([, ads]) => ads.length);
  const quiet = [...byCompany.entries()].filter(([, ads]) => !ads.length);
  const lines = [];
  if (testLabel) lines.push(`تشغيل اختباري (${testLabel}) — الاسم متاخد من نفس المصدر، مش من قايمة علي.`);
  lines.push(`منافسين متابعين: ${names.length} · فيهم وظايف معروضة دلوقتي: ${hiring.length} · ساكتين: ${quiet.length}.`);
  for (const [name, ads] of hiring.sort((a, b) => b[1].length - a[1].length)) {
    const roles = [...new Set(ads.map((a) => a.title).filter(Boolean))].slice(0, 3);
    lines.push(`· ${name}: ${ads.length} إعلان${roles.length ? ' — ' + roles.join(' · ') : ''}`);
  }
  if (quiet.length) lines.push(`ساكتين دلوقتي (صفر معلن): ${quiet.map(([n]) => n).join(' · ')}.`);
  if (joobleNote.length) lines.push(`Jooble مش داخل في العدّ (مفتاح مصر لسه مش متاح): ${joobleNote.length} من ${names.length} منافس.`);
  if (skipped.length) lines.push(`مصادر مردتش: ${skipped.join(' | ')}`);
  lines.push('«جديد من آخر تشغيل» مش مطبوع: مفيش سجل تخزين ليه كاتب واحد، والادعاء بجديد من غيره كذب.');
  return { ok: true, text: lines.join('\n'), numbers: { competitors: names.length, hiring: hiring.length, ads: all.length } };
}

// تشغيل مباشر: من data/competitors.json، أو باسم شركة للتجربة --company.
if (import.meta.url === `file://${process.argv[1]}`) {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const arg = process.argv.indexOf('--company');
  const testName = arg > -1 ? process.argv[arg + 1] : null;
  let competitors = [];
  if (testName) competitors = [testName];
  else {
    const file = path.join(process.cwd(), 'data/competitors.json');
    if (fs.existsSync(file)) competitors = JSON.parse(fs.readFileSync(file, 'utf8')).competitors || [];
  }
  const out = await row042({
    competitors,
    joobleKey: process.env.JOOBLE_KEY || null,
    joobleHost: process.env.JOOBLE_HOST || 'eg.jooble.org',
    testLabel: testName ? 'اسم من المصدر نفسه' : null,
  });
  console.log(out.refused || out.text);
  if (out.numbers) console.log('الأرقام: ' + JSON.stringify(out.numbers));
  process.exit(out.ok ? 0 : 1);
}
