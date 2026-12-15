# mashari3 — صفحات المشاريع

موقع ثابت (٥٠٦ صفحة) منشور على Cloudflare Pages: https://mashari3.pages.dev/

## النشر — القاعدة الوحيدة

**`git push` مش بينشر.** المشروع **Direct Upload**، مش مبني من الريبو (اتأكد ١٥ ديسمبر ٢٠٢٦:
`source.type` فاضي، وكل الـdeployments نوعها `ad_hoc`، وdeploy hook بيرجع 500). أي حد يفترض إن
الـpush نشر، هيشوف الصفحة القديمة ويفتكر إنه خلص.

**مسار النشر الرسمي:**

```bash
CLOUDFLARE_API_TOKEN_FILE=<ملف توكن pages-publish> CONFIRM=yes bash scripts/cf-pages-deploy.sh
```

السكريبت بيـclone، يبني بـ`build.mjs`، يتحقق (canonical/robots/sitemap)، وبعدها يعمل
`wrangler pages deploy`. **بعد أي نشر لازم يتأكد إن deployment جديد ظهر فعلًا** — من اللوحة
(Workers & Pages → mashari3 → Deployments، لازم يبقى فيه صف جديد `ad_hoc`)، مش من نجاح الأمر بس.

## اللي بيتنشر واللي لأ

`.assetsignore` في الجذر بيقفل الملفات الداخلية (`.md`، `build.mjs`، `data/`، `scripts/`، `docs/`،
`lib/`). من غيره كل حاجة في الجذر بتتنشر للعامة على الدومين — وده اللي كان حاصل قبل ١٥ ديسمبر
(RUNBOOK.md وbuild.mjs وdata/*.json كانوا HTTP 200 على الموقع الحي).

## البناء

```bash
SITE_URL=https://mashari3.pages.dev/ node build.mjs
```

بيقرا السجل الحي (ops-runner registry) وقت البناء، فالناتج بيتغيّر من ساعة لساعة. مفيش بناء من الريبو
على Pages — الناتج المبني هو اللي بيتنشر.
