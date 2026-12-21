import { writeFileSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/* عنوان الموقع اللي بيتكتب في canonical و og:url والـ sitemap والـ robots.
   الافتراضي هو GitHub Pages. نشر تاني (Cloudflare Pages مثلًا) بيبني بنفس الكود
   وعنوان مختلف من غير ما يتغيّر أي محتوى: SITE_URL=https://mashari3.pages.dev/ node build.mjs */
const SITE_URL = process.env.SITE_URL || 'https://mashari3.pages.dev/';
const CATALOG = new Map(); // الخدمات القابلة للشراء، بتتكتب في data/catalog.json آخر البناء
/* تحقق Google Search Console: بيتقرا من متغير بيئة، ولو فاضي مفيش سطر بيتكتب (ولا سطر فاضي).
   الاستخدام: GOOGLE_SITE_VERIFICATION=<المحتوى> node build.mjs */
let _gverify = null;
const googleVerify = () => {
  if (_gverify !== null) return _gverify;
  const env = (process.env.GOOGLE_SITE_VERIFICATION || '').trim();
  if (env) { _gverify = env; return _gverify; }
  try { _gverify = readFileSync(join(ROOT, 'data', 'google-verify.txt'), 'utf8').trim(); } catch { _gverify = ''; }
  return _gverify;
};
const verifyTag = () => { const v = googleVerify(); return v ? `<meta name="google-site-verification" content="${esc(v)}">\n` : ''; };

/* ---------------- shared look: waraak tokens ---------------- */

const CSS = `
.why{margin:10px 4px 0;font-size:.8rem;color:#5B6478;line-height:1.9}
.realmail{font-family:inherit;font-size:.82rem;line-height:1.95;background:#F7F9FC;border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin:10px 0 0;direction:rtl;text-align:right}
.realmail .ln{direction:rtl;unicode-bidi:plaintext;text-align:start;white-space:pre-wrap;overflow-wrap:anywhere;min-height:1.95em}
.realmail .ln:empty{min-height:.75em}
.realmail .lk{direction:ltr;unicode-bidi:isolate;color:#5678B8;text-decoration:none;overflow-wrap:anywhere;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px}
.geo-count{margin:8px 2px 10px;font-size:.85rem;color:var(--mut);line-height:1.9}
.filters{display:flex;gap:10px;flex-wrap:wrap;margin:0 0 10px}
.filters label{display:flex;flex-direction:column;gap:4px;font-size:.78rem;color:var(--mut)}
.filters select{font-family:inherit;font-size:.85rem;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink)}
.jobs{list-style:none;margin:0;padding:0;counter-reset:none}
.jobs .job{white-space:pre-wrap;word-break:break-word;overflow-wrap:anywhere;font-size:.8rem;line-height:1.95;background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin:0 0 8px;direction:rtl;text-align:right}
.jobs .job b{color:var(--gold2)}
:root{--navy:#0B1B3A;--navy2:#17325F;--navy3:#1B3B6E;--gold:#C8A24A;--gold2:#B08C33;--paper:#F6F4EE;--ink:#14213D;--mut:#5B6478;--line:#E4DCC9;--soft:#F3EFE3;--ok:#1E6B4B;--warn-bg:#FFF7E3;--warn-line:#E9D28C}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html{font-size:17px;-webkit-text-size-adjust:100%}
body{margin:0;background:var(--paper);color:var(--ink);font-family:"Noto Sans Arabic","Segoe UI",Tahoma,"Helvetica Neue",Arial,sans-serif;line-height:1.7;-webkit-font-smoothing:antialiased}
a{color:inherit}
.wrap{max-width:720px;margin:0 auto;padding:0 16px calc(104px + env(safe-area-inset-bottom))}
.top{position:sticky;top:0;z-index:40;background:var(--navy);box-shadow:0 2px 12px rgba(11,27,58,.18)}
.top-in{max-width:720px;margin:0 auto;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 16px;padding-top:calc(9px + env(safe-area-inset-top))}
.brand{display:flex;align-items:center;gap:10px;text-decoration:none;color:#fff;min-width:0;flex:1}
.seal{width:36px;height:36px;border-radius:11px;background:var(--gold);color:var(--navy);display:grid;place-items:center;flex:none;box-shadow:0 3px 10px rgba(200,162,74,.35)}
.brand-t{display:block;font-weight:700;font-size:.95rem;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.brand-s{display:block;font-size:.64rem;color:var(--gold);line-height:1.35}
.pill{background:var(--gold);color:var(--navy);border-radius:999px;padding:7px 14px;font-weight:700;font-size:.8rem;text-decoration:none;white-space:nowrap;flex:none}
.hero{position:relative;margin:14px 0 0;border-radius:18px;padding:20px 18px 18px;background:linear-gradient(150deg,#0B1B3A 0%,#17325F 62%,#1B3B6E 100%);color:#fff;overflow:hidden;box-shadow:0 12px 30px rgba(11,27,58,.22)}
.hero::after{content:"";position:absolute;inset-inline-start:-50px;bottom:-70px;width:190px;height:190px;border-radius:50%;background:radial-gradient(circle,rgba(200,162,74,.3),transparent 70%);pointer-events:none}
.kicker{display:inline-flex;align-items:center;gap:6px;font-size:.7rem;font-weight:600;color:var(--gold);background:rgba(200,162,74,.13);border:1px solid rgba(200,162,74,.42);border-radius:999px;padding:4px 10px;margin-bottom:12px;position:relative;z-index:1}
.hero h1{margin:0 0 8px;font-size:1.6rem;line-height:1.35;font-weight:700;color:#fff;position:relative;z-index:1}
.hero h1 em{color:var(--gold);font-style:normal}
.hero p{margin:0;font-size:.9rem;line-height:1.75;color:#D6DCEA;position:relative;z-index:1}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:16px;position:relative;z-index:1}
.sched-note{margin:10px 2px 0;font-size:.78rem;color:#5B6478;line-height:1.85}
.src-names{direction:ltr;text-align:center;unicode-bidi:isolate;margin:12px 0 2px;font-size:.76rem;letter-spacing:.02em;color:#8FA0C4;font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
.run-proof{color:#1E6B4B;font-weight:600}
.stat{background:rgba(255,255,255,.07);border:1px solid rgba(200,162,74,.28);border-radius:12px;padding:9px 6px;text-align:center}
.stat b{display:block;color:var(--gold);font-size:.86rem;font-weight:700;line-height:1.35}
.stat span{display:block;color:#C3CCDF;font-size:.66rem;margin-top:3px;line-height:1.3}
.art{margin:14px 0 0;border-radius:18px;overflow:hidden;border:1px solid #21345C;box-shadow:0 12px 28px rgba(11,27,58,.18);background:linear-gradient(160deg,#0B1B3A,#1B3B6E)}
.art svg{display:block;width:100%;height:auto}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border-radius:12px;padding:12px 16px;font:inherit;font-weight:700;font-size:.88rem;text-decoration:none;border:0;line-height:1.4}
.btn-gold{background:var(--gold);color:var(--navy);box-shadow:0 5px 14px rgba(200,162,74,.32)}
.btn-ghost{background:transparent;color:#fff;border:1px solid rgba(255,255,255,.34)}
.h2{display:flex;align-items:center;gap:10px;margin:26px 0 12px;font-size:1.2rem;font-weight:700;color:var(--navy);scroll-margin-top:74px}
.h2 .rule{flex:1;height:1px;background:var(--line)}
.h2 small{color:var(--mut);font-weight:400;font-size:.76rem;white-space:nowrap}
.card{background:#fff;border:1px solid var(--line);border-radius:16px;padding:14px 16px;margin:12px 0;box-shadow:0 2px 10px rgba(11,27,58,.04)}
.card p{margin:0;font-size:.88rem;line-height:1.8;color:#3D4759}
.trial{display:flex;gap:9px;align-items:flex-start;background:#FBF3DE;border:1px solid #E7D6A8;border-radius:12px;padding:10px 12px;margin:12px 0 0;color:#6B5210}
.trial svg{flex:none;margin-top:2px;color:#B08A2E}
.trial b{display:block;font-size:.82rem;margin-bottom:2px}
.trial span{display:block;font-size:.76rem;line-height:1.7}
.feat{display:flex;gap:11px;padding:12px 0;border-bottom:1px solid #F0ECDF}
.feat:last-child{border-bottom:0;padding-bottom:0}
.feat:first-child{padding-top:0}
.tile{width:38px;height:38px;border-radius:11px;background:linear-gradient(160deg,#0B1B3A,#1B3B6E);color:var(--gold);display:grid;place-items:center;flex:none;box-shadow:inset 0 0 0 1px rgba(200,162,74,.2)}
.feat b{display:block;font-size:.89rem;color:var(--navy);font-weight:700;line-height:1.5}
.feat span{display:block;font-size:.79rem;color:var(--mut);line-height:1.65;margin-top:2px}
.who{display:grid;grid-template-columns:1fr;gap:8px}
.who div{background:#FBFAF6;border:1px solid var(--line);border-radius:12px;padding:10px 12px;font-size:.85rem;line-height:1.65;color:#3D4759}
.who b{display:block;color:var(--navy);font-size:.87rem;margin-bottom:2px}
.steps{list-style:none;margin:0;padding:0;counter-reset:s}
.steps li{position:relative;padding-inline-start:40px;margin:14px 0;font-size:.87rem;line-height:1.75;color:#3D4759;counter-increment:s}
.steps li:first-child{margin-top:4px}
.steps li:last-child{margin-bottom:2px}
.steps li::before{content:counter(s);position:absolute;inset-inline-start:0;top:-1px;width:28px;height:28px;border-radius:50%;background:var(--gold);color:var(--navy);font-weight:700;font-size:.8rem;display:grid;place-items:center}
.steps li::after{content:"";position:absolute;inset-inline-start:13px;top:31px;bottom:-15px;width:2px;background:var(--line)}
.steps li:last-child::after{display:none}
.steps b{color:var(--navy)}
.fee{display:flex;align-items:baseline;justify-content:space-between;padding:11px 0;border-bottom:1px solid #F0ECDF;gap:10px}
.fee .lbl{font-size:.86rem;color:#3D4759;line-height:1.5}
.fee .lbl small{display:block;color:var(--mut);font-size:.73rem;margin-top:2px}
.fee .val{font-weight:700;color:var(--navy);font-size:.96rem;white-space:nowrap}
.total{display:flex;align-items:center;justify-content:space-between;background:linear-gradient(140deg,#0B1B3A,#17325F);border-radius:14px;padding:14px 16px;margin-top:12px;gap:10px}
.total span{font-size:.82rem;color:#D5DCEA}
.total b{color:var(--gold);font-size:1.35rem;font-weight:700;white-space:nowrap}
.warn{display:flex;gap:10px;background:var(--warn-bg);border:1px solid var(--warn-line);border-radius:14px;padding:12px 14px;font-size:.84rem;line-height:1.75;color:#6B5210;margin:12px 0}
.warn svg{flex:none;margin-top:3px;color:var(--gold2)}
.cta-card{position:relative;background:linear-gradient(150deg,#0B1B3A,#17325F);color:#fff;border-radius:18px;padding:18px;margin:16px 0 0;box-shadow:0 12px 28px rgba(11,27,58,.2);overflow:hidden}
.cta-card::after{content:"";position:absolute;inset-inline-end:-40px;top:-50px;width:160px;height:160px;border-radius:50%;background:radial-gradient(circle,rgba(200,162,74,.22),transparent 70%)}
.cta-card h2{margin:0 0 6px;color:var(--gold);font-size:1.12rem;position:relative;z-index:1}
.cta-card p{margin:0 0 14px;color:#D6DCEA;font-size:.86rem;line-height:1.75;position:relative;z-index:1}
.cta-row{display:flex;flex-direction:column;gap:8px;position:relative;z-index:1}
.foot{margin-top:28px;border-top:1px solid var(--line);padding-top:16px}
.foot .row{display:flex;gap:9px;align-items:flex-start;font-size:.83rem;color:#3D4759;margin-bottom:9px}
.foot .row svg{color:var(--gold2);flex:none;margin-top:3px}
.disc{font-size:.75rem;color:var(--mut);line-height:1.85;margin-top:12px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px}
.disc b{color:#3D4759}
.sticky{position:fixed;inset-inline:0;bottom:0;z-index:50;background:rgba(255,255,255,.97);border-top:1px solid var(--line);padding:10px 16px calc(10px + env(safe-area-inset-bottom));box-shadow:0 -8px 24px rgba(11,27,58,.09)}
.sticky-in{max-width:720px;margin:0 auto;display:flex;align-items:center;gap:12px}
.sticky .p{display:flex;flex-direction:column;line-height:1.3;flex:none}
.sticky .p small{color:var(--mut);font-size:.66rem}
.sticky .p b{color:var(--navy);font-size:1.02rem;white-space:nowrap}
.sticky .btn{flex:1;padding:12px 10px}
/* message mock */
.msg{background:#FBFAF6;border:1px solid var(--line);border-radius:14px;padding:12px 14px}
.msg .mh{display:flex;align-items:center;gap:8px;font-size:.74rem;color:var(--mut);margin-bottom:6px;padding-bottom:8px;border-bottom:1px solid var(--line)}
.msg .mh b{color:var(--navy);font-size:.82rem}
.msg .line{display:flex;gap:9px;align-items:flex-start;padding:9px 0;border-bottom:1px dashed var(--line);font-size:.85rem;line-height:1.65;color:#3D4759}
.msg .line:last-child{border-bottom:0;padding-bottom:0}
.msg .dot{width:7px;height:7px;border-radius:50%;background:var(--gold);flex:none;margin-top:9px}
.msg b{color:var(--navy)}
.msg small{display:block;color:var(--mut);font-size:.76rem;line-height:1.6}
.src{font-size:.78rem;color:var(--mut);line-height:1.8;margin:10px 0 0}
@media(min-width:560px){.who{grid-template-columns:1fr 1fr}}
@media(min-width:760px){html{font-size:18px}.cta-row{flex-direction:row}.cta-row .btn{flex:1}}
`;

/* ---------------- icons ---------------- */

const P = {
  layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  users: '<circle cx="9" cy="8" r="2.5"/><circle cx="16.4" cy="9.6" r="2"/><path d="M4.5 19.2c0-2.7 2-4.6 4.5-4.6s4.5 1.9 4.5 4.6"/><path d="M14.8 19.2c0-2 1.2-3.4 2.9-3.4s2.7 1.2 2.7 3.4"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.2"/><path d="M4.2 7.2l7.8 5.6 7.8-5.6"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.4V12l3 1.9"/>',
  check: '<path d="M5.5 12.6l4.3 4.3L18.7 7.6"/>',
  wa: '<path d="M20.4 11.8a8.4 8.4 0 0 1-12.9 7.4L3.6 20.4l1.2-3.8A8.4 8.4 0 1 1 20.4 11.8z"/><path d="M9.3 8.8c.1-.4.4-.4.6-.4h.4c.1 0 .3 0 .4.3l.6 1.4c0 .2 0 .3-.1.4l-.4.5c-.1.2-.2.3 0 .5.4.7 1.1 1.4 1.9 1.7.2.1.3.1.5-.1l.5-.5c.2-.2.3-.1.4-.1l1.4.6c.2.1.2.2.2.4 0 .5-.2 1-.5 1.3-.4.3-.9.4-1.5.3-1.4-.2-2.9-1-4-2.1-.9-.9-1.6-2-1.7-3.1-.1-.5 0-1 .3-1.3z"/>',
  tg: '<path d="M21 4.3L2.9 11.2l5 1.8 1.8 5.2 2.6-3.1 3.9 2.8z"/><path d="M7.9 13l9.6-6.6"/>',
  shield: '<path d="M12 3.2l7 2.9v5.4c0 4.2-2.9 7.4-7 9.1-4.1-1.7-7-4.9-7-9.1V6.1z"/><path d="M9 11.9l2.1 2.1 4-4"/>',
  wallet: '<path d="M5.5 4.5h13v15l-3.2-2-3.3 2-3.3-2-3.2 2z"/><path d="M9 9h6M9 12.8h6"/>',
  doc: '<path d="M7 3.5h6.5L18 8v12.5H7z"/><path d="M13.5 3.5V8H18"/><path d="M9.8 12.5h5.4M9.8 16h3.4"/>',
  spark: '<path d="M12 3.2l1.9 5.3 5.3 1.9-5.3 1.9L12 17.6l-1.9-5.3L4.8 10.4l5.3-1.9z"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11.2v5"/><circle cx="12" cy="8.1" r=".95" fill="currentColor" stroke="none"/>',
  bell: '<path d="M6.6 10.2a5.4 5.4 0 0 1 10.8 0c0 4.1 1.6 5.4 1.6 5.4H5s1.6-1.3 1.6-5.4z"/><path d="M10.2 18.4a2 2 0 0 0 3.6 0"/>',
  chart: '<path d="M4 19.4h16"/><path d="M6.4 19.4v-5.2M11 19.4v-9M15.6 19.4v-6.6M20 19.4V7"/>',
  gold: '<path d="M4.6 15.4h5.2l1.4-3.2h5.2l1.4 3.2h1.4v3.4H3.2v-3.4z"/><path d="M9.8 12.2l1.6-3.6h3.2"/><circle cx="12" cy="6.4" r="2.2"/>',
};
const ic = (n, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;

/* ---------------- hero art, inline SVG only ---------------- */

const ART = {
  inbox: `<svg viewBox="0 0 720 300" role="img" aria-label="مظاريف بريد بتتحول لقائمة متابعة">
<defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F6F4EE"/><stop offset="1" stop-color="#E4DCC9"/></linearGradient>
<linearGradient id="g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C8A24A"/><stop offset="1" stop-color="#B08C33"/></linearGradient></defs>
<circle cx="120" cy="70" r="86" fill="#17325F" opacity=".55"/><circle cx="640" cy="240" r="110" fill="#17325F" opacity=".4"/>
<path d="M60 250 H660" stroke="#2A4270" stroke-width="2"/>
<g><rect x="70" y="150" width="120" height="80" rx="8" fill="url(#g1)"/><path d="M70 158l60 42 60-42" fill="none" stroke="#B08C33" stroke-width="3"/>
<rect x="130" y="118" width="120" height="80" rx="8" fill="url(#g1)"/><path d="M130 126l60 42 60-42" fill="none" stroke="#B08C33" stroke-width="3"/></g>
<path d="M255 150 C330 150 350 120 420 120" fill="none" stroke="#C8A24A" stroke-width="2.5" stroke-dasharray="7 7"/>
<path d="M255 195 C330 195 350 175 420 175" fill="none" stroke="#C8A24A" stroke-width="2.5" stroke-dasharray="7 7"/>
<g><rect x="425" y="60" width="180" height="180" rx="16" fill="#F6F4EE"/><rect x="447" y="96" width="26" height="26" rx="7" fill="url(#g2)"/><path d="M453 109l5 5 9-10" fill="none" stroke="#0B1B3A" stroke-width="3"/>
<rect x="487" y="104" width="92" height="10" rx="5" fill="#C9C2AE"/><rect x="447" y="142" width="26" height="26" rx="7" fill="url(#g2)"/><path d="M453 155l5 5 9-10" fill="none" stroke="#0B1B3A" stroke-width="3"/>
<rect x="487" y="150" width="72" height="10" rx="5" fill="#C9C2AE"/><rect x="447" y="188" width="26" height="26" rx="7" fill="none" stroke="#C9C2AE" stroke-width="2"/>
<rect x="487" y="196" width="84" height="10" rx="5" fill="#DCD5C2"/></g>
<circle cx="620" cy="90" r="7" fill="#C8A24A"/><circle cx="600" cy="140" r="4" fill="#C8A24A" opacity=".6"/>
</svg>`,
  metals: `<svg viewBox="0 0 720 300" role="img" aria-label="سبائك ذهب مع خط أسعار صاعد وبرميل نفط">
<defs><linearGradient id="m1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9C877"/><stop offset="1" stop-color="#A9812A"/></linearGradient>
<linearGradient id="m2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A4A7E"/><stop offset="1" stop-color="#0E2044"/></linearGradient></defs>
<circle cx="616" cy="54" r="92" fill="#17325F" opacity=".45"/><circle cx="70" cy="256" r="58" fill="#17325F" opacity=".28"/>
<path d="M36 266 H684" stroke="#2A4270" stroke-width="2"/>
<polyline points="54,238 172,200 288,210 404,146 520,104 656,62" fill="none" stroke="#C8A24A" stroke-width="3" stroke-linejoin="round"/>
<g fill="#C8A24A"><circle cx="54" cy="238" r="4.5"/><circle cx="172" cy="200" r="4.5"/><circle cx="288" cy="210" r="4.5"/><circle cx="404" cy="146" r="4.5"/><circle cx="520" cy="104" r="4.5"/><circle cx="656" cy="62" r="6"/></g>
<ellipse cx="220" cy="268" rx="150" ry="10" fill="#0A1730" opacity=".55"/>
<g stroke="#8A6A22" stroke-width="1.4">
<path d="M116 264 V212 h92 v52z" fill="url(#m1)"/><path d="M116 212 l13 -13 h92 l-13 13z" fill="#D9B45C"/>
<path d="M236 264 V228 h100 v36z" fill="url(#m1)"/><path d="M236 228 l13 -13 h100 l-13 13z" fill="#D9B45C"/>
<path d="M166 204 V158 h98 v46z" fill="url(#m1)"/><path d="M166 158 l13 -13 h98 l-13 13z" fill="#D9B45C"/>
</g>
<g><rect x="528" y="120" width="118" height="146" rx="10" fill="url(#m2)" stroke="#2A4270" stroke-width="2"/>
<rect x="528" y="150" width="118" height="6" fill="#2A4270"/><rect x="528" y="206" width="118" height="6" fill="#2A4270"/>
<path d="M587 166c11 0 17 9 17 18 0 11-8 18-17 26-9-8-17-15-17-26 0-9 6-18 17-18z" fill="#C8A24A"/></g>
</svg>`,
};

/* ---------------- render ---------------- */

/* خدمات موثّقة بس هي اللي بتفتح الدفع. المصدر: data/content-manifest.json (allowPaidCta). */
let VERIFIED = new Set();
function render(s) {
  const na = UNAVAILABLE[String(s.n)] || null;
  /* صفحة مصدرها مش متاح: مفيش عرض خالص — لا سعر ولا اشتراك ولا نموذج. الوصف والجمهور بيفضلوا. */
  if (na) {
    const strip = (x) => String(x || '').replace(/\s*[^.،]*جنيه في الشهر\.?\s*$/, '');
    s = { ...s, lead: strip(s.lead), desc: strip(s.desc) };
  }
  const T = seoTitle(s);
  const D = seoDesc(s);
  /* مفيش تبرير للسعر بحساب ساعات أو نسبة: السعر بيتعرض لوحده. */
  s = { ...s, priceWhy: null };
  const verified = VERIFIED.has(s.n);
  if (!verified) {
    s = { ...s, noteT: 'الاشتراك من البوت على تيليجرام', noteD: 'الدفع بفودافون كاش — رقم المحفظة بيوصلك في أول رسالة من البوت. حوّل المبلغ وابعت صورة التحويل في المحادثة، والتفعيل خلال ساعتين في مواعيد العمل. ابدأ من الزرار (بيبعت كود الخدمة معاه)، أو ابعت /start مع كود الخدمة بإيدك — هيوريك الخدمة والسعر، ولما تدوس «اشترك» بيطلب منك رقمك اللي هتحوّل منه، ومجالك، والساعة اللي تحب تستلم فيها. البوت هو اللي بيسجّل طلبك.' };
  }
  if (s.n === '154') {
    const L = 'الفرص الجديدة اللي نزلت في التصدير، وأعلى مرتب معلن، وأسماء جهات المنح، عشان تبعت النشرة وهي عارفة إيه اللي الناس لازم تقدم عليه النهاردة.';
    s = { ...s, lead: L, desc: L + ' ' + s.price + ' جنيه في الشهر.' };
  }
  if (s.n === '406') {
    /* fresh406 = الرسالة عدّت حارس التاريخ. لو لأ، الصفحة مبتعرضش أي رقم من النسخة المحفوظة. */
    const fresh406 = !!REAL406;
    const SRC406 = H406.sources.length ? H406.sources : ['RemoteOK'];
    const SRC = fresh406 ? SRC406 : [];
    const srcPhrase = SRC.length ? 'من ' + SRC.length + ' مصادر عالمية وعربية' : 'من مصادر عامة عالمية وعربية';
    const fix = (x) => String(x || '')
      .split('من عشرات المواقع').join(srcPhrase)
      .replace(/\s*الفايدة:[^.]*\./g, '')
      .split('متوسط الراتب، ').join('').split('، متوسط الراتب').join('').trim();
    const schedB = ((s.stats || []).find((x) => x.s.indexOf('موعد الرسالة') >= 0) || {}).b || '';
    const mT = schedB.match(/\d{1,2}:\d{2}(\s*(صباحاً|مساءً))?/);
    const T406 = mT ? mT[0] : '7:00 صباحاً';
    const schedNote406 = 'الساعة ' + T406 + ' بتوقيت القاهرة افتراضيًا، وتقدر تغيّرها لساعتك — وبتوصل في أول دورة تشغيل بعد الساعة اللي تختارها.';
    const srcNames = SRC.join(' · ');
    const D406 = 'بنجمّع إعلانات وظائف ريموت في رسالة صباحية على تيليجرام ' + srcPhrase + '، وبنرتّب الوطن العربي الأول، وبعده المفتوح لأي مكان، وبعده الأعلى راتباً. مع كل إعلان رابطه وشرط المكان والراتب المعلن. لو المكان أو الراتب مش مذكورين، بنقول ده بدل ما نخمن. الرسالة بتوصل الساعة ' + T406 + ' بتوقيت القاهرة افتراضيًا، وتقدر تغيّرها لساعتك، وبتوصل في أول دورة تشغيل بعد الساعة اللي تختارها.';
    const srcWho = SRC.length ? 'من ' + SRC.length + ' مصادر عامة (أسماءها تحت وصف الخدمة)، ومن غير أي طلب دخول لحساب.' : 'من مصادر عامة، ومن غير أي طلب دخول لحساب.';
    const counts = ['الإعلانات: ' + H406.ads, 'براتب مكتوب: ' + H406.paid, 'من غير راتب: ' + H406.unpaid]
      .concat(H406.egypt ? ['من مصر: ' + H406.egypt] : [])
      .concat(['من الوطن العربي: ' + H406.arab]).join(' · ');
    s = {
      ...s, sample: [], desc: D406, lead: D406, problem: fix(s.problem), srcNames,
      noteT: 'الاشتراك من البوت على تيليجرام',
      noteD: 'افتح البوت من الزرار اللي تحت (بيبعت كود الخدمة معاه)، أو ابعت /start ' + s.n + ' بإيدك — هيوريك الخدمة والسعر، ولما تدوس «اشترك» بيطلب منك رقمك اللي هتحوّل منه، ومجالك، والساعة اللي تحب تستلم فيها. البوت هو اللي بيسجّل طلبك.',
      ctaP: 'افتح البوت من الزرار اللي فوق (بيبعت كود الخدمة معاه)، أو ابعت /start ' + s.n + ' بإيدك — هيوريك الخدمة والسعر، والرقم بيتطلب بعد كده لما تدوس «اشترك». هناك تلاقي الخطوات ورقم المحفظة، وتقدر تشوف نموذج الرسالة قبل أي دفع.',
      who: (s.who || []).map((w, i) => ({ ...w, d: i === 0 ? srcWho : fix(w.d) })),
      schedNote406,
      features: (s.features || []).map((f, i) => (i === 1 ? (fresh406 ? { ...f, d: counts } : f) : i === 2 ? { ...f, t: 'بيوصلك على ساعتك', d: T406 + ' بتوقيت القاهرة افتراضيًا، وتقدر تغيّرها لساعتك. رسالة واحدة على تيليجرام، وبعدها مفيش حاجة تفتحها.' } : f)),
      steps: [
        { t: 'تفتح البوت على تيليجرام', d: 'من الزرار اللي فوق، وبيبعت كود الخدمة معاه — أو ابعت /start ' + s.n + ' بإيدك. البوت هيوريك الخدمة والسعر، والرقم بيتطلب بعد كده لما تدوس «اشترك».' },
        { t: 'البوت يسجّل طلبك', d: 'بيوصلك رقم مرجعي، وتشوف حالة طلبك بأمر /status.' },
        { t: 'تحوّل ' + s.price + ' جنيه فودافون كاش', d: 'رقم المحفظة بيوصلك في أول رسالة من البوت، وبعد التحويل تبعت صورة التحويل في المحادثة وبيوصلك تأكيد بالمرجع.' },
        { t: 'تستلم أول رسالة', d: T406 + ' افتراضيًا، وتقدر تغيّرها لساعتك.' },
      ],
      foot: (s.foot || []).map((f) => (f.i === 'clock' ? { ...f, t: 'رسالة كل يوم على ساعتك — ' + T406 + ' بتوقيت القاهرة افتراضيًا.' } : f)),
    };
  }
  const sampleCaption = '';
  const disclosure = s.n === '406' ? '<p class="sched-note">الإعلانات من مصادر عامة' + (REAL406 && H406.sources.length ? ': <bdi dir="ltr">' + H406.sources.join(' · ') + '</bdi>' : '') + '. الراتب مكتوب بعملته زي ما الإعلان بيقول، واللي مش مكتوب بنقول «غير معلن». والمكان مكتوب في كل إعلان زي ما المصدر كاتبه.</p>' : '';
  const wa = 'https://wa.me/201023329497?text=' + encodeURIComponent(s.wa);
  /* 406 بيتطلب من البوت على تيليجرام: الزرار بيفتح البوت، والبوت هو اللي بيسجّل الطلب. */
  /* 13 ديسمبر 2026: الزرار بياخد معرّف الخدمة معاه، والبوت بيفتح عليها بالسعر والخطوات.
     البوت بيقرا الوسم ده من /start <رقم> (نفس المسار اللي بيقرا p/NNN وs/<id>). */
  /* 21 ديسمبر 2026: زرار «اطلب الخدمة» بيمر على عدّادنا الأول (/buy) وبعدها البوت بيستقبل
     رقم الخدمة نفسه في start — فالزائر مايكتبش رقم ولا يدوّر. العدّاد مش تفعيل ومش دفع. */
  /* 21 ديسمبر 2026 (بند ٨): الزرار يفتح البوت بالخدمة نفسها في الـpayload مباشرة.
     قبل كده كان بيمر على عدّادنا (/buy) ويعمل 302 — والتليجرام ممكن يضيّع الـstart
     في الطريق، فالبوت يرجع للافتراضي 406. العدّاد بقى نداء منفصل عند الضغط. */
  const botDirect = 'https://t.me/mashari3na_bot?start=' + encodeURIComponent(s.n);
  const botCount = 'https://ops-runner.resttime-pilot.workers.dev/buy?svc=' + encodeURIComponent(s.n);
  const bot = botDirect;
  /* صف شغال على بيانات تجريبية معلّمة مش بيتباع: مفيش زرار شراء عليه، والزرار المعروض
     مكتوب عليه «مثال». الحكم من رسالة الصف نفسها (فيها الوسم) مش من قايمة. */
  const LIVEP = GUARD.publish.get(String(s.n)) || null;
  /* الوسم مقروء من الصفحة نفسها: الـkicker أو خانة في الإحصاءات بتقول «بيانات تجريبية».
     (رسالة الصف بتحمل الوسم في أول سطر، والـguard بيشيل أول سطر، فما ينفعش نقراه من السطور.) */
  const demoRow = String(s.kicker || '').indexOf('بيانات تجريبية') === 0
    || (Array.isArray(s.stats) && s.stats.some((x) => String((x && x.b) || '').indexOf('بيانات تجريبية') === 0));
  const sellable = !na && feedLive(s.n) && !GUARD.refuse.has(String(s.n)) && !NOSALE[String(s.n)] && !demoRow;
  /* 21 ديسمبر 2026: قايمة الخدمات القابلة للشراء، للبوت. بتتولد من نفس قرار البيع
     اللي بيبني الزرار، فمفيش قايمة تانية تتفرّع عن الموقع. */
  if (sellable) CATALOG.set(String(s.n), { n: String(s.n), name: String(s.name || ''), price: Number(s.price) || 0 });
  /* 2026-12-15: السطر «جمعت 4 دراسات في تدريب الذاكرة والتركيز، من 3 سنين مختلفة» كان نص ثابت
     مكتوب بالإيد في data/p-191-200.json، وبيتعرض على صفحة عامة كإنه رقم من البيانات — وهو رقم غلط.
     بقى يتولد من سطر الرسالة الحقيقية نفسه (الصف 192 بيولّده من عدده الفعلي)، ولو مفيش رسالة
     حقيقية بيتشال السطر خالص بدل ما يتقال غلط. */
  if (String(s.n) === '192' && Array.isArray(s.features)) {
    /* 2026-12-15: «من سنة واحدة مختلفة» جملة مش مظبوطة (الصفة ما بتوافقش «سنة واحدة»، و«مختلفة»
       مش ليها معنى لما السنة واحدة). بنصلّحها هنا على الصفحة، والتصليح في نص الصف نفسه متسجل
       في patches/row-192-message-years.md وينزل مع أول نشر مسموح. */
    const liveRaw = LIVEP && Array.isArray(LIVEP.lines)
      ? (LIVEP.lines.map((l) => String(l).trim()).find((l) => /^جمعت\s/.test(l)) || null)
      : null;
    const liveCount = liveRaw ? fixYears(liveRaw) : null;
    s = { ...s, features: s.features.map((f, i) => (i === 1 ? (liveCount ? { ...f, d: liveCount } : null) : f)).filter(Boolean) };
    if (!liveCount) console.log('192: السطر الرقمي اتشال — مفيش رسالة حقيقية تتولد منها الأرقام');
    else console.log('192: السطر الرقمي اتولد من الرسالة: ' + liveCount);
  }
  const orderHref = sellable ? (bot || wa) : '#price';
  const orderIc = sellable ? (bot ? ic('tg', 18) : ic('wa', 18)) : ic('clock', 18);
  /* العدّاد بيتنادى عند الضغط، والتنقّل بيكمّل على لينك البوت المباشر. */
  const orderBeacon = sellable && bot ? ` onclick="try{fetch('${botCount}',{mode:'no-cors',keepalive:true})}catch(e){}"` : '';
  const orderLbl = sellable ? (bot ? 'اطلب الخدمة' : 'اطلب على واتساب') : (demoRow ? 'مثال — بيانات تجريبية' : 'لسه مش متاح للاشتراك');
  const mm = CLOSED[String(s.n)] || NOSALE[String(s.n)] || GUARD.refuse.get(String(s.n)) || null;
  /* 21 ديسمبر 2026 (قرار main): صفحة من غير مسار شراء مالهاش لازمة في نتايج البحث. بتفضل
     منشورة كوصف صادق، بس بـnoindex وشارة «قريبًا» بلا زرار، وبتطلع من الـsitemap تلقائيًا. */
  const closedNote = '<p class="src" style="margin-top:8px"><b>قريبًا —</b> ' + (mm || 'الخدمة دي لسه مش متاح للاشتراك: المصدر مارجّعش نتيجة حقيقية لسه. الصفحة دي وصف للخدمة، والاشتراك بيفتح لوحده مع أول نتيجة، ومفيش أي دفع بيتم دلوقتي.') + '</p>';
  /* 21 ديسمبر 2026 (قرار main): المبلغ وطريقة الدفع على الصفحة، لكن رقم المحفظة ماينشرش
     على صفحة عامة — الرقم بيوصل في أول رسالة من البوت. */
  const payNote = 'الدفع <b>فودافون كاش</b> — <b>' + s.price + ' جنيه</b> في الشهر. رقم المحفظة بيوصلك في أول رسالة من البوت. ';
  const orderNote = !sellable ? (demoRow ? '<p class="src" style="margin-top:8px"><b>قريبًا —</b> الخدمة دي شغالة ببيانات تجريبية معلّمة (مش بياناتك)، فمفيش شراء عليها. الزرار اللي فوق للعرض بس — الخدمة بتفتح للبيع لما بياناتك الحقيقية تتوصل.</p>' : closedNote) : (!bot ? '' : '<p class="src" style="margin-top:8px">' + payNote + 'الزرار بيفتح البوت على الخدمة دي نفسها بسعرها وخطواتها. لو فتحته بإيدك، ابعت <span dir="ltr">/start ' + s.n + '</span> — والرقم بيتطلب بعد كده لما تدوس «اشترك».</p>');
  const schedStat = s.stats.find((x) => x.s.indexOf('موعد الرسالة') >= 0) || null;
  const schedLine = schedStat ? `<p class="sched-note">${ic('clock', 16)} موعد الرسالة: <b>${s.schedNote406 || schedStat.b + ' بتوقيت القاهرة'}</b></p>` : '';
  /* الإحصاءات اللي بتعيد نفس عنوان ميزة تحت خلاص بقى تكرار؛ بتتشال والسطر بيفضل بعنصره. */
  const featTitles = new Set(s.features.map((f) => String(f.t || '').trim()));
  const stats = s.stats.filter((x) => (!schedStat || x !== schedStat) && !featTitles.has(String(x.s || '').trim())).map((x) => `<div class="stat"><b>${x.b === 'واتساب' ? 'تيليجرام' : x.b}</b><span>${x.b === 'واتساب' ? 'البوت بيبعتلك الرسالة' : x.s}</span></div>`).join('');
  /* مرة واحدة بس: اليوم والساعة بيتكتبوا في سطر «موعد الرسالة» لوحده.
     في أي مكان تاني على الصفحة بيتشالوا، عشان الجملة متتكررش أربع مرات في صفحة واحدة.
     لو النص بعد الشيل مبقاش جملة، بنستبدله بجملة واحدة صادقة. */
  const TIMERE = /(?:أول\s+)?(?:كل\s+)?(?:يوم\s+)?(?:الاثنين|الإثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|السبت|الأحد|أحد|اثنين|ثلاثاء|أربعاء|خميس|جمعة|سبت|شهر)?\s*،?\s*\d{1,2}:\d{2}\s*(?:صباحاً|مساءً)?/g;
  const deTime = (t) => String(t || '')
    .replace(TIMERE, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([،.])/g, '$1')
    .replace(/^[\s،.]+/, '').replace(/[\s،]+$/, '')
    .replace(/^افتراضيًا[،\s]*/, '')
    .trim();
  const oneTime = (t, fb) => { const x = deTime(t); return x.length >= 8 ? x : fb; };
  /* «جمعت ٤ دراسات من ٣ سنين» رقم مكتوب بالإيد من نسخة قديمة، وبيتناقض مع الرسالة الحقيقية
     (اللي بتقول ٢٠ دراسة من سنتين). بناخد الجملة من الرسالة نفسها، ولو مش موجودة بنشيل الرقم
     بدل ما نسيب رقم غلط على الصفحة. */
  const liveStudies = (() => {
    if (!LIVEP || !Array.isArray(LIVEP.lines)) return '';
    return LIVEP.lines.map((l) => String(l || '').trim()).find((l) => /^جمعت\s/.test(l) && /دراس/.test(l)) || '';
  })();
  const featText = (d) => {
    const t = String(d || '').trim();
    if (/^جمعت\s/.test(t) && /دراس/.test(t)) return liveStudies || 'الأرقام بتتحسب من الدراسات نفسها وقت التشغيل، مش مكتوبة بالإيد.';
    return d;
  };
  const feats = s.features.map((f) => `<div class="feat"><span class="tile">${ic(f.i)}</span><div><b>${oneTime(f.t, 'بيوصلك في ميعاده')}</b><span>${oneTime(featText(f.d), 'رسالة واحدة على تيليجرام، وبعدها مفيش حاجة تفتحها.').replace('رسالة واحدة على واتساب', 'رسالة واحدة على تيليجرام')}</span></div></div>`).join('');
  /* «لمين»: أول عنصر بيعيد نفس كلام «المشكلة» بحرف واحد زيادة، فبيتشال. */
  const who = s.who.filter((w, i) => !(i === 0 && /^\s*\d+\s*·/.test(String(w.d || '')))).map((w) => `<div><b>${w.t}</b>${w.d}</div>`).join('');
  /* المشكلة بتتقرا قبل «إيه اللي بتعمله» عشان الزائر يعرف ليه الخدمة موجودة قبل تفاصيلها. 406 مقفولة زي ما هي. */
  /* كود الخدمة كان بيتسرّب في أول نص «المشكلة» («192 · نشرة…»). بيتشال هنا، والنص يفضل زي ما هو. */
  // كود الخدمة بيتسرّب جوّه النص كمان («الشغل ده بياخد وقت: 192 · نشرة…»)، مش في أوله بس.
  const problemText = String(s.problem || '')
    .replace(/^\s*\d{1,3}\s*·\s*/, '')
    .replace(/([:：]\s*)\d{1,3}\s*·\s*/g, '$1');
  const problemHtml = `  <h2 class="h2">${s.problemTitle} <span class="rule"></span></h2>\n  <div class="card"><p>${problemText}</p></div>`;
  /* تنبيه الدفع بيظهر مرة واحدة، جوه قسم الدفع، بنفس نصه. */
  const trialBlock = `<div class="trial">${ic('info', 16)}<div><b>${s.noteT}</b><span>${s.noteD}</span></div></div>`;
  const steps = s.steps.map((x) => `<li><b>${x.t.split('واتساب').join('تيليجرام')}</b> — ${oneTime(x.d, 'بعد التفعيل.').replace('إنستاباي أو كاش', 'فودافون كاش').split('واتساب').join('تيليجرام')}</li>`).join('');
  /* صفحة مقفولة: خطوات الشراء بتتشال، ومكانها خطوات صادقة. */
  const naSteps = '<li><b>الصفحة دي وصف للخدمة</b> — مفيش اشتراك مفتوح دلوقتي.</li><li><b>مفيش اشتراك متاح</b> — المصدر اللي الخدمة بتقرا منه مش متاح لنا من مصدر مسموح.</li><li><b>لو المصدر بقى متاح</b> — الاشتراك بيفتح، وبيوصلك نفس شكل الرسالة اللي فوق.</li>';
  const closedSteps = na ? naSteps : mm ? '<li><b>الصفحة دي وصف للخدمة</b> — مفيش اشتراك مفتوح دلوقتي.</li><li><b>الاشتراك بيفتح</b> — لما الخدمة تطلّع الرسالة الموصوفة فوق.</li><li><b>وقتها بيوصلك نفس شكل الرسالة</b> — اللي فوق، والسعر زي ما هو.</li>' : '<li><b>الصفحة دي وصف للخدمة</b> — مفيش اشتراك مفتوح دلوقتي.</li><li><b>الاشتراك بيفتح لوحده</b> — مع أول نتيجة حقيقية من المصدر.</li><li><b>وقتها بيوصلك نفس شكل الرسالة</b> — اللي فوق، والسعر زي ما هو.</li>';
  const fees = s.fees.map((f) => { const v = f.l === 'الدفع' ? (sellable ? 'فودافون كاش — الرقم في أول رسالة من البوت' : 'لسه مش مفتوح') : f.v; return `<div class="fee"><span class="lbl">${f.l}${f.s ? `<small>${f.s}</small>` : ''}</span><span class="val">${v}</span></div>`; }).join('');
  /* 21 ديسمبر 2026: السطور اللي بتذكر آخر تشغيل صف تاني بتاخد data-run="<الصف>".
     الصفحة بتقرا /runs وقت الفتح وبتحسب الختم من نفس المصدر — فنسختين اتبنوا في
     وقتين مختلفين بيورّوا نفس الحقيقة، ومفيش «المرايا أحدث من الأساسية». */
  const msgs = LIVEP && LIVEP.lines ? LIVEP.lines.map((l) => {
    const t = String(s.n) === '192' ? fixYears(l) : l;
    const runM = /^\s*-\s*(\d{3})\s/.exec(String(t));
    return `<div class="line"><span class="dot"></span><span${runM ? ` data-run="${runM[1]}"` : ''}>${esc(t)}</span></div>`;
  }).join('') : (s.sample || []).map((m) => `<div class="line"><span class="dot"></span><span><b>${m.t}</b>${m.d ? `<small>${m.d}</small>` : ''}</span></div>`).join('');
  const ctaP = String(s.ctaP || '').replace(/^ابعت على واتساب/, 'افتح البوت على تيليجرام');
  /* سطر الساعة في الفوتر بيعيد الميعاد اللي فوق، وصف السعر بيقول نفس الجملة، فبيتشال. */
  const foot = s.foot.filter((f) => f.i !== 'clock').map((f) => `<div class="row">${ic(f.i)}<span>${f.t.replace('الطلب والدفع بيتفق عليهم على واتساب', 'الطلب من البوت على تيليجرام، والدفع بيتفق عليه بعد الطلب')}</span></div>`).join('');

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
${verifyTag()}<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0B1B3A">
<title>${esc(T)}</title>
<meta name="description" content="${esc(D)}">
<link rel="canonical" href="${SITE_URL}p/${s.n}/">
<meta name="robots" content="${sellable ? 'index,follow' : 'noindex,follow'}">
${ogTags(T, D, SITE_URL + 'p/' + s.n + '/')}
${ldFor(s, T, D)}
<style>${CSS}</style>
</head>
<body>
<header class="top">
  <div class="top-in">
    <a class="brand" href="#top"><span class="seal">${ic(s.icon, 20)}</span><span><span class="brand-t">${s.brand}</span><span class="brand-s">${s.sub.replace('على واتساب', 'على تيليجرام')}</span></span></a>
    ${na || !sellable ? '' : `<a class="pill" href="#price">${s.price} جنيه شهرياً</a>`}
  </div>
</header>
<main class="wrap" id="top">${s.n === '406' || verified ? '\n  ' + trialBlock : ''}
  <section class="hero">
    <span class="kicker">${ic('spark', 13)} ${s.kicker}</span>
    ${hubOf(s.n) ? `<a class="hubup" href="../../g/${hubOf(s.n).id}/" style="display:inline-flex;align-items:center;gap:6px;font-size:.72rem;color:#5B6478;margin:0 0 10px">${ic('layers', 13)} المجموعة: ${hubOf(s.n).name}</a>` : ''}
    <h1>${s.h1}</h1>
    <p>${s.lead}</p>
    ${s.srcNames ? `<p class="src-names" dir="ltr">${s.srcNames}</p>` : ''}
    <div class="stats">${stats}</div>
    ${na ? `<p class="src" style="margin-top:8px">${na}</p>` : `<div class="cta-row" style="margin-top:14px"><a class="btn btn-gold" href="${orderHref}"${orderBeacon}>${orderIc} ${orderLbl}</a></div>${orderNote}`}
  </section>
  ${schedLine}
  ${disclosure}
  ${s.scheduleNote ? `<p class="sched-note">${s.scheduleNote}</p>` : ''}
  ${s.runProof ? `<p class="sched-note run-proof">التشغيل الآلي مجرَّب وشغال.</p>` : ''}
  <div class="art">${ART[s.art]}</div>${s.n === '406' ? '' : '\n' + problemHtml}
  <h2 class="h2">${s.featuresTitle} <span class="rule"></span></h2>
  <div class="card">${feats}</div>
  <h2 class="h2">لمين <span class="rule"></span></h2>
  <div class="who">${who}</div>
  ${s.n === '406' && REAL406 ? `<h2 class="h2">هيوصلك إيه <span class="rule"></span> <small>رسالة حقيقية</small></h2>
  <div class="card">
    <p class="src">${(GUARD.publish.get('406') || {}).stale ? `دي آخر رسالة حقيقية وصلت، بتاريخ ${esc((GUARD.publish.get('406') || {}).stamp || '')} — مش من النهاردة، ومكتوب تاريخها جنبها.` : 'دي رسالة حقيقية من تشغيل النهاردة — بتتغير كل يوم.'}</p>
    <div class="realmail">${mail406(REAL406)}</div>
  </div>` : ''}
  ${(!na && ((s.sample || []).length || LIVEP)) ? `<h2 class="h2">هيوصلك إيه <span class="rule"></span> <small>${LIVEP ? 'آخر رسالة فعلية' : s.sampleChip}</small></h2>
  <div class="card">
    <div class="msg"><div class="mh">${ic('wa', 15)}<b>${s.sampleHead}</b><span>· ${LIVEP ? LIVEP.when : s.sampleWhen}</span></div>${msgs}</div>
    <p class="src" id="runs-live" hidden>سطور «آخر تشغيل» فوق بتتحدّث من السجل الحي وقت فتح الصفحة.</p>
    <script>
    (function () {
      var els = [].slice.call(document.querySelectorAll('[data-run]'));
      if (!els.length) return;
      fetch('https://ops-runner.resttime-pilot.workers.dev/runs', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
        var runs = j.runs || {};
        els.forEach(function (el) {
          var iso = runs[el.getAttribute('data-run')];
          var txt = el.textContent || '';
          var stamp = iso ? new Date(iso).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : 'لسه ما اشتغلش';
          var next = txt.replace(/(\d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC|لسه ما اشتغلش)/, stamp);
          if (next !== txt) el.textContent = next;
        });
        var note = document.getElementById('runs-live');
        if (note) note.hidden = false;
      }).catch(function () {});
    })();
    </script>
    <p class="src">${LIVEP ? 'دي آخر رسالة وصلت من التشغيل، بتاريخها. الأرقام من المصدر مش مكتوبة بالإيد.' : s.sampleNote}</p>
    ${LIVEP && LIVEP.stale ? `<p class="src" style="border:1px solid #E4C97E;background:#FFF8E5;border-radius:12px;padding:10px 12px;margin-top:8px"><b>آخر تحقق: ${esc(arDate(LIVEP.stamp))}</b> — الأرقام دي من آخر تشغيل ناجح بتاريخ ${esc(LIVEP.stamp)}، مش من النهاردة. عرض حقيقي ومتحقق، ومكتوب جنبه تاريخه عشان مايتقريش كإنه رقم النهاردة.</p>` : ''}
    ${sampleCaption}
  </div>` : ''}
  ${na || !sellable ? '' : `<h2 class="h2" id="price">السعر <span class="rule"></span> <small>بالجنيه المصري</small></h2>
  <div class="card">${fees}<div class="total"><span>${s.totalL}</span><b>${s.price} جنيه</b></div></div>
  ${s.priceWhy ? `<p class="why">${s.priceWhy}</p>` : ''}
  <h2 class="h2" id="pay">${!sellable ? 'الاشتراك' : 'الدفع'} <span class="rule"></span> <small>${!sellable ? 'لسه مش متاح للاشتراك' : 'فودافون كاش'}</small></h2>
  <div class="card">
    ${sellable ? `<div class="fee"><span class="lbl">المبلغ<small>اشتراك شهري</small></span><span class="val">${s.price} جنيه</span></div>` : ''}
    ${!sellable ? `<p>${mm ? 'الاشتراك في الخدمة دي لسه مش متاح — الرسالة اللي الصفحة دي بتوصفها مش بتطلع من التشغيل الحالي. ومفيش أي دفع بيتم دلوقتي.' : 'الاشتراك في الخدمة دي لسه مش متاح — المصدر مارجّعش نتيجة حقيقية لسه. بنفتحه مع أول نتيجة، ووقتها بيوصلك نفس شكل الرسالة اللي فوق.'}</p>
    <p class="src">مفيش أي دفع بيتم على الخدمة دي دلوقتي.</p>` : s.n === '406' ? `<p>الدفع بتحويل فودافون كاش — رقم المحفظة بيوصلك في أول رسالة من البوت.</p>
    <p>هيوصلك تأكيد باستلام طلبك فورًا برقم مرجعي، وتقدر تشوف حالة طلبك في أي وقت بأمر <span dir="ltr">/status</span>.</p>
    <p>بعد التحويل ابعت صورة التحويل في المحادثة — بتتحوّل لطلب معلّق برقم مرجعي، وبيوصلك تأكيد بالمرجع على طول.</p>
    <p>التفعيل بيحصل بمراجعة بشرية — بنستهدفه خلال ساعتين في أوقات العمل (٩ صباحًا – ١٢ منتصف الليل)، ولو حوّلت برّه الأوقات دي التفعيل بيتم أول حاجة الصبح.</p>
    <p>تلغي في أي وقت، من غير أي رسوم.</p>
    <p class="src">للاشتراك: دوس الزرار اللي تحت (بيبعت كود الخدمة معاه)، أو ابعت <span dir="ltr">/start ${s.n}</span> بإيدك — هيوريك الخدمة والسعر، والرقم بيتطلب بعد كده لما تدوس «اشترك».</p>
    <a class="btn btn-gold" style="margin-top:10px" href="${orderHref}"${orderBeacon}>${orderIc} ${orderLbl}</a>
` : verified ? `<div class="fee"><span class="lbl">فودافون كاش<small>رقم المحفظة بيوصلك في أول رسالة من البوت</small></span><span class="val">فودافون كاش</span></div>
    <p class="src">اكتب كودك في ملاحظات التحويل، والتفعيل بعد المراجعة مش تلقائي.</p>
    <p class="src">السعر شهري وبيتجدد كل شهر. تلغي في أي وقت من غير رسوم بأمر /pause من البوت.</p>
    <p class="src">للاشتراك افتح البوت على تيليجرام — الزرار اللي تحت.</p>
    <a class="btn btn-gold" style="margin-top:10px" href="${orderHref}"${orderBeacon}>${orderIc} ${orderLbl}</a>` : `<div class="fee"><span class="lbl">فودافون كاش<small>رقم المحفظة بيوصلك في أول رسالة من البوت</small></span><span class="val">فودافون كاش</span></div>
    <p>حوّل ${s.price} جنيه على رقم المحفظة اللي بيوصلك في أول رسالة من البوت، وابعت صورة التحويل في المحادثة.</p>
    <p>التفعيل خلال ساعتين في مواعيد العمل (٩ صباحًا – ١٢ منتصف الليل)، ولو حوّلت برّه الأوقات دي التفعيل بيتم أول حاجة الصبح.</p>
    <p>تلغي في أي وقت، من غير أي رسوم. ولو عايز تدفع بكارت، قول ده في المحادثة وهنبلّغك أول ما يبقى متاح.</p>
    <a class="btn btn-gold" style="margin-top:10px" href="${orderHref}"${orderBeacon}>${orderIc} ${orderLbl}</a>
    <p class="src">السعر شهري وبيتجدد كل شهر. تلغي في أي وقت من غير رسوم بأمر /pause من البوت.</p>`}
  </div>`}
${s.n === '406' ? problemHtml + '\n' : ''}  <h2 class="h2">إزاي تبدأ <span class="rule"></span></h2>
  <div class="card"><ol class="steps">${sellable ? steps : closedSteps}</ol></div>
  <div class="warn">${ic('shield', 18)}<span>${s.warn}</span></div>
  ${relBlock(s)}
  ${na ? '' : `<section class="cta-card">
    <h2>${s.ctaH}</h2><p>${ctaP}</p>
    <div class="cta-row"><a class="btn btn-gold" href="${orderHref}"${orderBeacon}>${orderIc} ${orderLbl}</a>${sellable ? `<a class="btn btn-ghost" href="#price">${ic('wallet', 18)} السعر والدفع</a>` : ''}</div>
  </section>`}
  <footer class="foot">${foot.replace('الطلب والدفع على واتساب، ومفيش تطبيق ينزل.', bot ? 'الطلب والتسليم على تيليجرام.' : 'الطلب على واتساب، والتسليم على تيليجرام.')}<div class="disc">${sellable ? s.disc.replace('إنستاباي أو كاش', 'فودافون كاش').replace('مفيش دفع جوه الصفحة.', 'الدفع بتحويل على المحفظة، والتفعيل بعد المراجعة.') : s.disc.replace('إنستاباي أو كاش', 'فودافون كاش').replace('مفيش دفع جوه الصفحة.', 'مفيش اشتراك مفتوح على الخدمة دي دلوقتي، ومفيش أي دفع بيتم.').replace('السعر بالجنيه المصري وبيتحصّل شهرياً مقدم عن طريق فودافون كاش.', '')}</div></footer>
</main>
${sellable ? `<div class="sticky"><div class="sticky-in"><span class="p"><small>الاشتراك الشهري</small><b>${s.price} جنيه</b></span><a class="btn btn-gold" href="${orderHref}"${orderBeacon}>${orderIc} ${orderLbl}</a></div></div>` : ''}
</body>
</html>
`;
}

/* ---------------- catalog: root index.html + robots.txt ---------------- */

const IDXCSS = `
.why{margin:10px 4px 0;font-size:.8rem;color:var(--mut);line-height:1.9}
/* حارس عرض: الهيدر كان بيطلع أفقي على الموبايل لما أي عنصر جوّاه يبقى أعرض من الشاشة.
   min-width:0 على الحاوية، وwrap للكلام الطويل، ومنع أي عنصر إنه يفرض عرضه على الصفحة. */
body{overflow-x:clip}
.cat-head{background:var(--navy);color:#fff;padding:30px 0 26px;overflow-x:clip}
.cat-head .wrap2{max-width:880px;margin:0 auto;padding:0 16px;min-width:0}
.cat-head h1,.cat-head p{overflow-wrap:anywhere}
.cat-count,.cat-head .pill{max-width:100%}
.cat-seal{width:46px;height:46px;border-radius:14px;background:var(--gold);color:var(--navy);display:grid;place-items:center;box-shadow:0 6px 18px rgba(200,162,74,.35);margin-bottom:14px}
.cat-head h1{font-size:1.45rem;margin:0 0 8px;font-weight:800;line-height:1.4}
.cat-head p{margin:0;color:#CBD3E4;font-size:.92rem;line-height:1.75;max-width:34rem}
.cat-count{display:inline-flex;align-items:center;gap:8px;margin-top:16px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);color:#fff;border-radius:999px;padding:6px 14px;font-size:.78rem;font-weight:700}
main.cat{max-width:880px;margin:0 auto;padding:22px 16px 64px}
.grid{display:grid;gap:14px}
.sec{font-size:1.05rem;font-weight:800;margin:6px 2px 12px;color:var(--navy)}
.pk{border-color:var(--gold);background:linear-gradient(180deg,#fff,#FBF6E8)}
@media(min-width:680px){.grid{grid-template-columns:1fr 1fr}}
.pcard{display:flex;flex-direction:column;gap:8px;background:#fff;border:1px solid var(--line);border-radius:16px;padding:16px 16px 14px;text-decoration:none;color:inherit;box-shadow:0 6px 20px rgba(11,27,58,.07)}
.pcard:active{transform:translateY(1px)}
.pn{font-size:.72rem;font-weight:800;color:var(--gold2);letter-spacing:.04em}
.pt{font-size:1.02rem;font-weight:800;line-height:1.45}
.pp{font-size:.86rem;color:var(--mut);line-height:1.75}
.prow{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:auto;padding-top:10px;border-top:1px dashed var(--line);flex-wrap:wrap;min-width:0}
.pprice{background:var(--soft);color:var(--navy);border:1px solid var(--line);border-radius:999px;padding:5px 12px;font-size:.78rem;font-weight:800;max-width:100%;overflow-wrap:anywhere}
.pgo{color:var(--gold2);font-weight:800;font-size:.8rem;white-space:nowrap}
.cat-foot{margin:26px 0 0;font-size:.76rem;color:var(--mut);line-height:1.9;text-align:center}
.catcta{display:flex;flex-direction:column;gap:10px;background:linear-gradient(150deg,#0B1B3A,#17325F);color:#fff;border-radius:18px;padding:16px 18px;margin:0 0 20px;box-shadow:0 10px 26px rgba(11,27,58,.18)}
.catcta b{display:block;font-size:1rem;color:var(--gold);margin-bottom:4px}
.catcta span{display:block;font-size:.84rem;color:#D6DCEA;line-height:1.75}
.catcta .btn{align-self:flex-start}
.catcta.end{margin:24px 0 0}
.searchbar{display:none;position:sticky;top:0;z-index:30;background:rgba(255,255,255,.97);border-bottom:1px solid var(--line);box-shadow:0 4px 14px rgba(11,27,58,.06);padding:10px 0;margin:0 0 14px}
html.js .searchbar{display:block}
.searchbar .in{max-width:880px;margin:0 auto;padding:0 16px;display:flex;gap:8px;align-items:center;min-width:0}
.searchbar input{flex:1;min-width:0;font:inherit;font-size:.95rem;padding:11px 14px;border:1px solid var(--line);border-radius:12px;background:#fff;color:var(--navy)}
.searchbar input:focus{outline:2px solid var(--gold);outline-offset:1px}
.searchbar .clr{display:none;font:inherit;font-size:.8rem;font-weight:700;border:1px solid var(--line);background:var(--soft);color:var(--navy);border-radius:12px;padding:11px 12px;cursor:pointer}
.search-count{display:none;max-width:880px;margin:0 auto;padding:0 16px 4px;font-size:.78rem;font-weight:700;color:var(--mut)}
html.js .search-count{display:block}
.empty{display:none;margin:6px 2px 12px;font-size:.9rem;color:var(--mut);line-height:1.9}
.empty.on{display:block}
@media(min-width:560px){.catcta{flex-direction:row;align-items:center;justify-content:space-between}.catcta .btn{align-self:auto;flex:none}}
`;

function promiseOf(p) {
  let d = String(p.desc || p.lead || '').trim();
  /* «بتوصلك رسالة واحدة:» بداية متكررة في كل وصف، ومش هي الفرق بين خدمة وخدمة.
     بتتشال عشان الكارت يبدأ باللي بيميز الخدمة نفسها. */
  d = d.replace(/^\s*(?:بتوصلك|بيوصلك|بتوصل)\s+رسالة\s+واحدة\s*[:：]\s*/, '');
  d = d.replace(/^\s*رسالة\s+واحدة\s*[:：]\s*/, '');
  d = d.replace(/\s*[\d,.]+\s*جنيه[^.]*\.?\s*$/, '').trim();
  return d;
}

// ٢١ ديسمبر ٢٠٢٦ (البند ٤): صف شغال على بيانات تجريبية لازم يبان على الكارت نفسه،
// مش بعد ما الزائر يدوس ويلاقي «مثال».
const isDemoRow = (p) => String((p && p.kicker) || '').indexOf('بيانات تجريبية') === 0
  || (Array.isArray(p && p.stats) && p.stats.some((x) => String((x && x.b) || '').indexOf('بيانات تجريبية') === 0));

function renderIndex(site, list, pkgs = []) {
  // لينك البوت من الرئيسية لازم يقول نيته: ?start=subscribe بيفتح مسار الاشتراك
  // (السعر، ثم رقم المحفظة)، بدل ما الزائر يوصل لصفحة START فاضية.
  const wa = 'https://t.me/mashari3na_bot?start=subscribe';
  const items = list.filter((p) => p && p.n).slice().sort((a, b) => String(a.n).localeCompare(String(b.n)));
  /* الرقم اللي على الرئيسية لازم يعني حاجة: كام خدمة فعلًا ممكن حد يشتريها النهاردة. */
  const sellableCount = items.filter((p) => !UNAVAILABLE[String(p.n)] && feedLive(String(p.n)) && !GUARD.refuse.has(String(p.n)) && !NOSALE[String(p.n)] && !isDemoRow(p)).length;
  const hubCards = HUBS.map((h) => {
    const grp = items.filter((p) => Number(p.n) >= h.a && Number(p.n) <= h.b);
    const open = grp.filter((p) => !UNAVAILABLE[String(p.n)]).length;
    return `  <a class="pcard hb" href="g/${h.id}/">
    <span class="pn">${grp.length} خدمة</span>
    <b class="pt">${h.name}</b>
    <span class="pp">${h.lead}</span>
    <span class="prow"><span class="pprice">${open} متاح للاشتراك</span><span class="pgo">افتح المجموعة ←</span></span>
  </a>`;
  }).join('\n');
  const byN = new Map(items.map((p) => [String(p.n), p]));
  /* الكروت المميزة كانت بتتغير ترتيبها مع كل بناء لأن مفاتيح publish بتتكتب بترتيب وصول الجلب.
     ترتيب رقمي ثابت = نفس الصفحة كل بناء، ومفيش تغيير في الـlastmod من غير سبب. */
  const featIds = [...GUARD.publish.keys()].filter((n) => byN.has(String(n))).sort((a, b) => Number(a) - Number(b)).slice(0, 6);
  const featCards = featIds.map((n) => {
    const p = byN.get(String(n));
    return `  <a class="pcard" href="p/${p.n}/">
    <span class="pn">مشروع ${p.n}</span>
    <b class="pt">${p.brand || p.name || p.title || p.n}</b>
    <span class="pp">${promiseOf(p)}</span>
    <span class="prow"><span class="pprice">${(p.price || '—') + ' جنيه شهرياً'}</span><span class="pgo">افتح الصفحة ←</span></span>
  </a>`;
  }).join('\n');
  const cards = hubCards;
  /* الفهرس كان الوحيد من غير بيانات منظمة: WebSite + Organization + ItemList للمجموعات. */
  const idxLd = JSON.stringify({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebSite', '@id': SITE_URL + '#website', name: site.title || 'mashari3', url: SITE_URL, inLanguage: 'ar',
      description: 'كل الخدمات اللي بتشتغل لوحدها في مكان واحد، بسعرها وطريقة طلبها على تيليجرام.',
      publisher: { '@id': SITE_URL + '#org' } },
    { '@type': 'Organization', '@id': SITE_URL + '#org', name: site.title || 'mashari3', url: SITE_URL,
      logo: { '@type': 'ImageObject', url: OG_IMG }, areaServed: { '@type': 'Country', name: 'مصر' } },
    { '@type': 'ItemList', '@id': SITE_URL + '#hubs', name: 'مجموعات الخدمات', numberOfItems: HUBS.length,
      itemListElement: HUBS.map((h, i) => ({ '@type': 'ListItem', position: i + 1, name: h.name, url: `${SITE_URL}g/${h.id}/` })) },
  ] });
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
${verifyTag()}<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0B1B3A">
<title>${site.title || 'mashari3'} — ${site.tagline || 'صفحات المشاريع'}</title>
${ogTags((site.title || 'mashari3') + ' — ' + (site.tagline || 'صفحات المشاريع'), 'كل الخدمات اللي بتشتغل لوحدها في مكان واحد، بسعرها وطريقة طلبها على تيليجرام.', SITE_URL)}
<meta name="description" content="فهرس المشاريع: صفحة لكل مشروع بسعره وطريقة طلبه على تيليجرام.">
<link rel="canonical" href="${SITE_URL}">
<script type="application/ld+json">${idxLd}</script>
<style>${CSS}${IDXCSS}</style>
</head>
<body>
<header class="cat-head">
  <div class="wrap2">
    <span class="cat-seal">${ic('spark', 22)}</span>
    <h1>${site.tagline || 'صفحات المشاريع'}</h1>
    <p>كل مشروع له صفحة واحدة: المشكلة، اللي بيوصل عليك، السعر بالجنيه، والطلب من البوت على تيليجرام.</p>
    <span class="cat-count">${items.length} مشروع منشور · ${sellableCount} خدمة متاحة للاشتراك</span>
  <a class="pill" style="margin-top:12px;display:inline-block" href="${wa}">${ic('tg', 16)} ابدأ من البوت على تيليجرام</a>
  </div>
</header>
<main class="cat">
  <div class="searchbar"><div class="in"><input id="q" type="search" inputmode="search" autocomplete="off" placeholder="ابحث في المجموعات…" aria-label="ابحث في المجموعات"><button class="clr" id="clr" type="button">مسح</button></div></div>
  <p class="search-count" id="cnt">${HUBS.length} مجموعة · ${items.length} خدمة · ${sellableCount} متاحة للاشتراك</p>
  <p class="empty" id="empty">مفيش خدمة بالاسم ده. جرّب كلمة أقصر، أو افتح البوت على تيليجرام وقلنا شغلك وإحنا نرشّح لك.</p>
  <section class="catcta">
    <div><b>عايز تبدأ؟</b><span>افتح البوت على تيليجرام، ابعت <span dir="ltr">/start</span> ورقمك اللي هتحوّل منه، ومجالك، والساعة اللي تحب تستلم فيها — وهناك تلاقي الخدمة المناسبة وسعرها قبل أي دفع.</span></div>
    <a class="btn btn-gold" href="${wa}">${ic('tg', 18)} ابدأ من البوت على تيليجرام</a>
  </section>
  ${pkgs.length ? `<div id="pkgs"><h2 class="sec">الباقات</h2><div class="grid">${pkgs.map((k) => `  <a class="pcard pk" href="s/${k.id}/">
    <span class="pn">باقة · ${k.count} خدمة</span>
    <b class="pt">${k.title}</b>
    <span class="pp">كل خدمات القطاع في رسالة طلب واحدة. لو اشتريتها لوحدها: ${k.sum.toLocaleString('en-US')} جنيه في الشهر.</span>
    <span class="prow"><span class="pprice">${k.price.toLocaleString('en-US')} جنيه شهرياً</span><span class="pgo">وفّرت ${k.saving.toLocaleString('en-US')} ←</span></span>
  </a>`).join('\n')}</div></div><h2 class="sec">المجموعات</h2>` : '<h2 class="sec">المجموعات</h2>'}
  <div class="grid">
${cards}
  </div>
  ${featCards ? `<h2 class="sec">خدمات شغّالة النهاردة</h2>\n  <p class="cat-foot" style="margin:0 0 10px">الصفحات دي عندها رسالة حقيقية بتاريخ النهاردة. الباقي موصوف ومش بيشتغل لسه.</p>\n  <div class="grid">\n${featCards}\n  </div>` : ''}
  <section class="catcta end">
    <div><b>مش لاقي اللي بتدور عليه؟</b><span>افتح البوت على تيليجرام وابعت /start، وتشوف الخدمات وأسعارها قبل أي دفع.</span></div>
    <a class="btn btn-gold" href="${wa}">${ic('tg', 18)} ابدأ من البوت على تيليجرام</a>
  </section>
  <p class="cat-foot">الأسعار شهرية بالجنيه المصري. الطلب من البوت على تيليجرام، والدفع بتحويل على فودافون كاش بعد الاتفاق.</p>
</main>
<script>
(function(){
  var root=document.documentElement; root.className=(root.className+' js').trim();
  var q=document.getElementById('q'), cnt=document.getElementById('cnt'), clr=document.getElementById('clr'), empty=document.getElementById('empty');
  if(!q||!cnt) return;
  var cards=[].slice.call(document.querySelectorAll('.pcard:not(.pk)'));
  var pkgs=document.getElementById('pkgs');
  var total=cards.length;
  var idle=cnt.textContent;
  function norm(t){
    return String(t||'')
      .replace(/[\u064B-\u0652\u0640]/g,'')
      .replace(/[\u0623\u0625\u0622]/g,'\u0627')
      .replace(/\u0649/g,'\u064A')
      .replace(/\u0629/g,'\u0647')
      .replace(/[\u0660-\u0669]/g,function(c){return String('\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669'.indexOf(c));})
      .replace(/\s+/g,' ')
      .toLowerCase();
  }
  cards.forEach(function(c){ c.setAttribute('data-t', norm(c.textContent)); });
  function run(){
    var v=norm(q.value.trim()), n=0;
    cards.forEach(function(c){
      var ok = !v || c.getAttribute('data-t').indexOf(v)>=0;
      c.style.display = ok ? '' : 'none';
      if(ok) n++;
    });
    cnt.textContent = v ? ('ظهر '+n+' من '+total+' بطاقة') : idle;
    if(pkgs) pkgs.style.display = v ? 'none' : '';
    empty.className = 'empty' + (n ? '' : ' on');
    clr.style.display = v ? 'block' : 'none';
  }
  q.addEventListener('input', run);
  q.addEventListener('search', run);
  clr.addEventListener('click', function(){ q.value=''; run(); q.focus(); });
  run();
})();
</script>
</body>
</html>
`;
}

/* ---------------- build: data/projects.json -> p/<n>/index.html ---------------- */

const ROOT = dirname(fileURLToPath(import.meta.url));
try {
  const M = JSON.parse(readFileSync(join(ROOT, 'data/content-manifest.json'), 'utf8'));
  VERIFIED = new Set((M.services || []).filter((x) => x.allowPaidCta === true).map((x) => String(x.serviceId)));
} catch { VERIFIED = new Set(); }
/* رسالة 406 الحقيقية من تشغيل فعلي — بتتحدّث من data/sample-406.txt وما بتتعدّلش في الكود. */
/* رسالة 406 بتتجاب من المصدر وقت كل build — نفس النص اللي المشترك بيستلمه بالحرف.
   مفيش أي فلتر أو تعديل هنا: كل الفلاتر بتتعمل في المصدر. لو الشبكة وقعت، بنستخدم آخر نسخة محفوظة. */
const SRC406 = 'https://ops-runner.resttime-pilot.workers.dev/r/406';
/* الرسالة بتتجاب هنا، بس مش بتتعرض غير لما تعدّي حارس التاريخ اللي تحت (نفس حارس باقي الصفوف).
   REAL406 بيفضل فاضي لحد ما الحارس يوافق، فمفيش رقم قديم بيوصل للصفحة، والنسخة المحفوظة
   مش بتتعرض من غير تاريخ متحقَّق. */
let RAW406 = '', RAW406_SRC = 'none', REAL406 = '';
try {
  const res = await fetch(SRC406, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
  if (res.ok) { const t = (await res.text()).trim(); if (t) { RAW406 = t; RAW406_SRC = 'fetch'; } }
} catch {}
if (!RAW406) { try { RAW406 = readFileSync(join(ROOT, 'data/sample-406.txt'), 'utf8').trim(); RAW406_SRC = RAW406 ? 'cache' : 'none'; } catch { RAW406 = ''; } }

/* كل رقم ووصف على صفحة 406 بيتحسب من نص الرسالة اللي بتتعرض، مش مكتوب بالإيد في القالب. */
const H406 = (() => {
  const num = (label) => { const m = RAW406.match(new RegExp(label + ':\\s*([0-9]+)')); return m ? Number(m[1]) : null; };
  const srcLine = (RAW406.match(/^المصادر:\s*(.+?)\s*—/m) || [, ''])[1];
  return {
    ads: num('الإعلانات'), paid: num('براتب مكتوب'), unpaid: num('من غير راتب'),
    arab: num('من الوطن العربي'), egypt: num('من مصر'), anywhere: num('مفتوح لأي مكان'),
    fields: num('التخصصات'), fresh: num('نزلت في آخر يومين'),
    sources: srcLine ? srcLine.split('·').map((x) => x.trim()).filter(Boolean) : [],
  };
})();
/* حاجز الشراء: الصفحة مابتاخدش فلوس غير لما الإنجن يرجّع نتيجة حقيقية.
   المصدر: /registry بتاع المشغّل — الصف اللي status=running و lastOk=true بس هو اللي بيفتح الاشتراك.
   لو الطلب فشل، القائمة بتفضل فاضية والصفحات المحجوزة بتفضل مقفولة (ناحية الأمان). */
const LIVE_ROWS = new Set();
/* 15 ديسمبر 2026 — حكم علي: «الصفحة بتتقفل في حالة واحدة بس: مفيش عرض متحقق خالص».
   الصف اللي وقع النهاردة ومعه نتيجة قديمة متحققة بيعرضها بتاريخها، والاشتراك يفضل مقفول عليه
   لحد ما بينجح في الدورة الحالية (LIVE_ROWS هي بوابة البيع، وHELD_ROWS للعرض بس). */
const HELD_ROWS = new Set();
const REG = new Map();
try {
  const r = await fetch('https://ops-runner.resttime-pilot.workers.dev/registry', { cache: 'no-store' });
  if (r.ok) {
    const j = await r.json();
    for (const row of (j.table || [])) REG.set(String(row.n), row);
    for (const row of (j.table || [])) if (row.status === 'running' && row.lastOk) LIVE_ROWS.add(String(row.n));
    for (const row of (j.table || [])) if (row.status === 'running' && !row.lastOk) HELD_ROWS.add(String(row.n));
    /* لقطة للسجل: أول نجاح لكل صف ومعدّل التغيّر. بتتكتب في data/registry-history.jsonl
       وبتتكومّت مع البناء. لو الكتابة فشلت، البناء بيكمّل — السجل مش شرط للصفحات. */
    try {
      const { appendFileSync, readFileSync, existsSync } = await import('node:fs');
      const HF = join(ROOT, 'data', 'registry-history.jsonl');
      const table = j.table || [];
      const counts = {};
      for (const row of table) counts[row.status] = (counts[row.status] || 0) + 1;
      const ok = table.filter((x) => x.status === 'running' && x.lastOk).map((x) => String(x.n)).sort();
      let prev = null;
      if (existsSync(HF)) { const t = readFileSync(HF, 'utf8').trim().split('\n').filter(Boolean); if (t.length) prev = JSON.parse(t[t.length - 1]); }
      const sameOk = prev && JSON.stringify(prev.ok) === JSON.stringify(ok);
      const sameCounts = prev && JSON.stringify(prev.counts) === JSON.stringify(counts);
      const ageH = prev ? (Date.now() - Date.parse(prev.at)) / 36e5 : 1e9;
      if (!(sameOk && sameCounts && ageH < 6)) appendFileSync(HF, JSON.stringify({ at: new Date().toISOString(), rows: table.length, counts, okCount: ok.length, ok }) + '\n');
    } catch (e) { console.error('registry history:', e.message); }
  }
} catch {}
/* الصفوف اللي الحاجز شغّال عليها دلوقتي. لو القائمة دي اتفضّت، الحاجز بيشتغل على الكتالوج كله. */
const GATE_LIST = new Set(); /* فاضية = الحاجز على الكتالوج كله. */
const isGated = (n) => GATE_LIST.size === 0 || GATE_LIST.has(String(n));
/* Pages held closed because the run does not produce what the page promises.
   Audit 8 Dec 2026: every open row's live output was compared with its own page text.
   The first eight emit a different product or next to nothing. The twenty-one after them
   are missing the field that is the product itself: price, fee, date, rating, count. */
const CLOSED = {
  '400': "الخدمة دي لسه مش متاح للاشتراك: التشغيل الحالي ليها مش بيطلّع الرسالة اللي الصفحة دي بتوصفها، فاتقفلت لحد ما يطلّعها. الصفحة وصف للخدمة، ومفيش أي دفع بيتم دلوقتي.",
  '360': "الخدمة دي لسه مش متاح للاشتراك: التشغيل الحالي ليها مش بيطلّع الرسالة اللي الصفحة دي بتوصفها، فاتقفلت لحد ما يطلّعها. الصفحة وصف للخدمة، ومفيش أي دفع بيتم دلوقتي.",
  '364': "الخدمة دي لسه مش متاح للاشتراك: التشغيل الحالي ليها مش بيطلّع الرسالة اللي الصفحة دي بتوصفها، فاتقفلت لحد ما يطلّعها. الصفحة وصف للخدمة، ومفيش أي دفع بيتم دلوقتي.",
  '461': "الخدمة دي لسه مش متاح للاشتراك: التشغيل الحالي ليها مش بيطلّع الرسالة اللي الصفحة دي بتوصفها، فاتقفلت لحد ما يطلّعها. الصفحة وصف للخدمة، ومفيش أي دفع بيتم دلوقتي.",
  /* 413 اتشال من القائمة بقرار 15 ديسمبر: عنده نتيجة متحققة 2026-12-08، فالصفحة بتعرضها بتاريخها
     والبيع مقفول عليه تلقائيًا لأن مصدره واقف (LIVE_ROWS). */
  '414': "الخدمة دي لسه مش متاح للاشتراك: المصدر بيرجّع أسماء الأماكن بس، من غير تقييمات ولا أسعار، فالرسالة بتطلع عدد أماكن لكل مدينة بدل متوسط الفاتورة والتقييم اللي الصفحة بتوعد بيهم. اتقفلت لحد ما يبقى فيه مصدر فيه الأرقام دي.",
  '416': "الخدمة دي لسه مش متاح للاشتراك: المصدر بيرجّع أسماء الأماكن بس، من غير تقييمات ولا أسعار، فالرسالة بتطلع عدد أماكن لكل مدينة بدل متوسط الفاتورة والتقييم اللي الصفحة بتوعد بيهم. اتقفلت لحد ما يبقى فيه مصدر فيه الأرقام دي.",
  '422': "الخدمة دي لسه مش متاح للاشتراك: المصدر بيرجّع أسماء الأماكن بس، من غير تقييمات ولا أسعار، فالرسالة بتطلع عدد أماكن لكل مدينة بدل متوسط الفاتورة والتقييم اللي الصفحة بتوعد بيهم. اتقفلت لحد ما يبقى فيه مصدر فيه الأرقام دي.",
  '435': "الخدمة دي لسه مش متاح للاشتراك: المصدر بيرجّع أسماء الأماكن بس، من غير تقييمات ولا أسعار، فالرسالة بتطلع عدد أماكن لكل مدينة بدل متوسط الفاتورة والتقييم اللي الصفحة بتوعد بيهم. اتقفلت لحد ما يبقى فيه مصدر فيه الأرقام دي.",
  '439': "الخدمة دي لسه مش متاح للاشتراك: المصدر بيرجّع أسماء الأماكن بس، من غير تقييمات ولا أسعار، فالرسالة بتطلع عدد أماكن لكل مدينة بدل متوسط الفاتورة والتقييم اللي الصفحة بتوعد بيهم. اتقفلت لحد ما يبقى فيه مصدر فيه الأرقام دي.",
  '483': "الخدمة دي لسه مش متاح للاشتراك: المصدر بيرجّع أسماء الأماكن بس، من غير تقييمات ولا أسعار، فالرسالة بتطلع عدد أماكن لكل مدينة بدل متوسط الفاتورة والتقييم اللي الصفحة بتوعد بيهم. اتقفلت لحد ما يبقى فيه مصدر فيه الأرقام دي.",
  '495': "الخدمة دي لسه مش متاح للاشتراك: المصدر بيرجّع أسماء الأماكن بس، من غير تقييمات ولا أسعار، فالرسالة بتطلع عدد أماكن لكل مدينة بدل متوسط الفاتورة والتقييم اللي الصفحة بتوعد بيهم. اتقفلت لحد ما يبقى فيه مصدر فيه الأرقام دي.",
  '160': "الخدمة دي لسه مش متاح للاشتراك: اللي الصفحة بتوعد بيه أرقام أسعار، والمصدر مابينشرش السعر، فالرسالة بتطلع من غير أرقام. اتقفلت لحد ما يبقى فيه مصدر بالسعر.",
  '419': "الخدمة دي لسه مش متاح للاشتراك: اللي الصفحة بتوعد بيه أرقام أسعار، والمصدر مابينشرش السعر، فالرسالة بتطلع من غير أرقام. اتقفلت لحد ما يبقى فيه مصدر بالسعر.",
  '440': "الخدمة دي لسه مش متاح للاشتراك: الصفحة بتوعد بتواريخ، والمصدر مابيرجّعش أي تاريخ، فالرسالة بتطلع من غير المواعيد دي. اتقفلت لحد ما يبقى فيه مصدر فيه تواريخ.",
  '427': "الخدمة دي لسه مش متاح للاشتراك: الصفحة بتوعد بـ«سهولة التثبيت والبديل التجاري»، والحقل ده مش منشور في أي مصدر مفتوح، فالرسالة بتطلع من غيره. اتقفلت.",
  '156': "الخدمة دي لسه مش متاح للاشتراك: الصفحة بتوعد بـ«حجم البحث»، والحقل ده مش منشور في أي مصدر مفتوح، فالرسالة بتطلع من غيره. اتقفلت.",
  '071': "الخدمة دي لسه مش متاح للاشتراك: الصفحة بتوعد بـ«المخزون المرتبط بالموسم»، والحقل ده مش منشور في أي مصدر مفتوح، فالرسالة بتطلع من غيره. اتقفلت.",
  '075': "الخدمة دي لسه مش متاح للاشتراك: الصفحة بتوعد بهامش الصنف عندك، والرقم ده محتاج قايمة تكاليفك إنت، مش مصدر علني. اتقفلت.",
  '185': "الخدمة دي لسه مش متاح للاشتراك: الصفحة بتوعد بمتوسط استشهادات لكل ورقة، والتشغيل الحالي بيطلّع «0» لكل ورقة لأن المصدر اللي بيقرا منه مافيهوش عدد الاستشهادات. اتقفلت لحد ما التشغيل يقرا العدد من مصدر فيه استشهادات (OpenAlex بيرجّعه لكل ورقة).",
  '155': "الخدمة دي لسه مش متاح للاشتراك: الصفحة بتوعد بعدد صفحات كل كتاب وبتقييمه، والتشغيل الحالي بيطلّع عدد الصفحات لـ9 كتب من 40 وصفر كتاب عليه 50 تقييم. اتقفلت لحد ما التشغيل يقرا الصفحات والتقييمات من مصدر فيهم الاتنين (Open Library بيرجّع عدد الصفحات والتقييم وعدد المصوّتين).",
  '177': "الخدمة دي لسه مش متاح للاشتراك: الصفحة بتوعد بالأسئلة الجديدة اللي مكنتش موجودة الأسبوع اللي فات، والتشغيل الحالي بيطلّع 24 اقتراح وصفر جديد. اتقفلت لحد ما التشغيل يحفظ اقتراحات كل أسبوع ويقارن بيها (Google autocomplete بيرجّع الاقتراحات الحقيقية).",
  '407': "لم نتحقق من المصدر: iTunes بيرجع HTTP 403 من العامل، والصف عمره ما نجح عليه — فمفيش رسالة حقيقية نعرضها. الصفحة وصف للخدمة، والاشتراك مقفول، ومفيش أي دفع بيتم دلوقتي.",
};
/* صفحات مفتوحة ومفهرسة، وبتعرض الرسالة الحقيقية، بس البيع مقفول عليها:
   الصف بيسلّم جزء من اللي الصفحة بتوعده بيه. القرار 17 ديسمبر: البيع على وعد نصف مُنفَّذ أسوأ من عدم البيع.
   المعيار: البيع بيفتح لما أغلب اللي الصفحة بتوعده بيه يبقى متسلّم فعلًا. */
const NOSALE = {
  '443': "الصفحة دي بتوثّق اللي المصدر بينشره فعلًا. البيع لسه مقفول عليها: السعر معلن على صفحة ٢ أدوات من ١٢، والاشتراك بيفتح لما نص الأدوات على الأقل يبقى بسعر معلن مقروء من صفحتها.",
  '359': "الصفحة دي بتوثّق اللي المصدر بينشره فعلًا: سعر ودائع وإقراض سنوي لكل دولة بسنة القياس. البيع لسه مقفول عليها: مفيش فيها مدة منتج، ولا عائد على مبلغك، ولا اللي اتغير من آخر مرة — والاشتراك بيفتح لما الحقول دي تبقى متسلّمة.",
  '083': "الصفحة دي بتوثّق اللي المصدر بينشره فعلًا: عناوين المزادات والمناقصات بتاريخ نشرها. البيع لسه مقفول عليها: مفيش موعد إقفال، ولا سعر وحدة، ولا فرق عن سعر الافتتاح — والاشتراك بيفتح لما الحقول دي تبقى متسلّمة.",
  '154': "الصفحة دي بتوثّق اللي المصدر بينشره فعلًا: عدد الفرص والمنح وأعلى مرتب معلن. البيع لسه مقفول عليها: مفيش مواعيد تقديم في المصدر — والاشتراك بيفتح لما تبقى فيه مواعيد متسلّمة.",
  '162': "الصفحة دي بتوثّق اللي المصدر بينشره فعلًا: أحدث الدراسات وتوزيعها على المجالات. البيع لسه مقفول عليها: مفيش عدد مشاركين ولا اسم مجلة في ملخصات المصدر — والاشتراك بيفتح لما الحقول دي تبقى متسلّمة.",
  '164': "الصفحة دي بتوثّق اللي المصدر بينشره فعلًا: عدد تحديثات الإعلانات وتوزيعها. البيع لسه مقفول عليها: العناوين مش مكتوب فيها اسم المنصة — والاشتراك بيفتح لما تبقى الأسماء متسلّمة.",
  '166': "الصفحة دي بتوثّق اللي المصدر بينشره فعلًا: أنشطة مصنفة بنوعها. البيع لسه مقفول عليها: السن مش مكتوب في بيانات النشاط — والاشتراك بيفتح لما السن يبقى متسلّم.",
};

/* صفحات مصدرها مش متاح لنا قانونًا: مفيش عرض على الصفحة خالص. */
const NA_REASON = 'الخدمة دي لسه مش متاح للاشتراك: بيانات العقارات المعروضة مش متاحة لنا من مصدر مسموح، فمفيش حاجة تتدفع ومفيش اشتراك بيتفتح. الصفحة دي وصف للخدمة وللمين محتاجها، وهنفتح الاشتراك أول ما يبقى عندنا مصدر مسموح.';
const UNAVAILABLE = {};
for (const n of ['301','302','304','309','320','321','326','328','329','331','334','342','345','350']) UNAVAILABLE[n] = NA_REASON;
for (const n of Object.keys(UNAVAILABLE)) LIVE_ROWS.delete(n);

/* المجموعات العشر: كل مجموعة 50 خدمة تقريبًا، وكل واحدة ليها صفحة فهرس حقيقية.
   التقسيم من ترتيب الكتالوج نفسه (شرائح متصلة)، مش من كلمات في العنوان. */
const HUBS = [
  { id: 'ops', name: 'إدارة الفريق والعمليات الداخلية', a: 1, b: 50,
    lead: 'الخدمات دي بتشتغل على المكتب نفسه: مين حاضر، مين متأخر، مين استحق إيه، وإيه اللي مستني حد يرد عليه.',
    who: 'لمين: لصاحب وكالة أو فريق من 5 لـ50 واحد، اللي بيقضي يومه بيسأل «فين الملف ده وصل» و«مين المسؤول».' },
  { id: 'store', name: 'تشغيل متجر إلكتروني', a: 51, b: 100,
    lead: 'كل اللي بيحصل بعد ما تفتح المتجر: المخزون، التسعير، الشحن، المرتجعات، والمراجعات اللي بتوصل بعد البيع.',
    who: 'لمين: لصاحب متجر إلكتروني أو شخص بيديره لوحده، وبيمسك كل ده بجداول وبالملاحظات.' },
  { id: 'compare', name: 'مقارنات وعروض قبل الشراء', a: 101, b: 150,
    lead: 'صفحات بتقارن قبل ما تدفع: أجهزة، برامج، بطاقات، اشتراكات، وباقات إنترنت. الأرخص مش دايمًا أحسن، والفرق بيبان بالأرقام.',
    who: 'لمين: لأي حد بيقارن كذا بديل قبل ما يشتري، وبيلف عشر صفحات عشان يعرف الفرق الحقيقي.' },
  { id: 'news', name: 'نشرات ومحتوى دوري', a: 151, b: 200,
    lead: 'نشرات بريدية وموجزات بتوصل في ميعاد ثابت، وأدوات بتحول المحتوى الطويل لمنشورات قصيرة.',
    who: 'لمين: لصانع محتوى أو مسوق محتاج يطلع محتوى كل أسبوع من غير ما يبدأ من صفحة فاضية.' },
  { id: 'b2b', name: 'عملاء الشركات والمبيعات', a: 201, b: 250,
    lead: 'شغل البيع للشركات: قوائم شركات مستهدفة، متابعة، عروض أسعار، شراكات، وتجديد عقود.',
    who: 'لمين: لفريق مبيعات صغير أو شخص بيدور على عملاء شركات، ومش عنده وقت يبني القوايم بإيده.' },
  { id: 'freelance', name: 'العمل الحر وإدارة المشاريع', a: 251, b: 300,
    lead: 'شغل المستقل من أول عرض السعر لحد التسليم: متابعة المشاريع، حساب التسعير، والعميل اللي بيرجع تاني.',
    who: 'لمين: لمستقل أو فريلانسر بيمسك أكتر من مشروع في نفس الوقت.' },
  { id: 'realestate', name: 'العقارات', a: 301, b: 350,
    lead: 'بيع وإيجار وتمويل وصيانة ومقارنة مناطق — من الإعلان لحد مستندات البيع. ده أكبر مجال في الكتالوج، ومعظم خدماته محتاجة مصدر بيانات مسموح لسه مش متاح.',
    who: 'لمين: لوسيط أو مستثمر أو أسرة بتدور على سكن، وبتقارن أسعار المناطق قبل أي قرار.' },
  { id: 'markets', name: 'الأسواق والتمويل الشخصي', a: 351, b: 400,
    lead: 'أسواق وعملات وسلع وتداول وميزانية شخصية: اللي بيتحرك النهاردة، واللي بيفرق في فلوسك آخر الشهر.',
    who: 'لمين: لمستثمر فرد أو حد بيدير ميزانية بيت، وعايز يتابع الأسواق من غير ما يفضل فاتح الشاشة.' },
  { id: 'data', name: 'قواعد بيانات وأدلة قطاعية', a: 401, b: 450,
    lead: 'قواعد بيانات ومجمعات: شركات، وظائف، عيادات، مدارس، موردين، فعاليات. اللي بتشتريه هنا هو القاعدة نفسها، مش تحليل عليها.',
    who: 'لمين: لأي حد بيبني قايمة ويحتاجها كاملة قبل ما يبدأ شغل، مش عيّنة.' },
  { id: 'travel', name: 'السفر', a: 451, b: 500,
    lead: 'تخطيط رحلات من أول الفكرة لحد العودة: تأشيرات، فنادق، طيران، تأمين سفر، وأدلة وجهات.',
    who: 'لمين: لمسافر بيخطط لوحده، أو حد بيسافر كتير وعايز يوفّر وقت البحث.' },
];
const hubOf = (n) => HUBS.find((h) => Number(n) >= h.a && Number(n) <= h.b) || null;
for (const n of Object.keys(CLOSED)) LIVE_ROWS.delete(n);
const feedLive = (n) => !isGated(n) || LIVE_ROWS.has(String(n));

/* ---- حارس الحداثة ----
   كل صفحة مفتوحة بتعرض نص رسالة التشغيل الحقيقي، أو بتتقفل.
   الشرط: الرسالة لازم تكون من الدورة الحالية للصف. صف يومي = النهاردة.
   صف أسبوعي/شهري = مش أقدم من دورته + يوم. أي رفض بيطبع سطر في اللوج بالصف
   والختم اللي لقاه والتاريخ اللي كان عايزه، ومابيسكتش. */
/* كارت المشاركة: صورة واحدة للموقع كله (scripts/og-card.py بيولّدها).
   ليه: كل صفحة كانت بتشارك على فيسبوك وواتساب من غير صورة، فاللينك بيبان ناقص. */
const OG_IMG = SITE_URL + 'og.png';
const OG_ALT = 'مشاريع — خدمات بتشتغل لوحدها وتوصلك على تيليجرام';
const ogTags = (title, desc, url, type = 'website') => `<meta property="og:type" content="${type}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:site_name" content="mashari3">
<meta property="og:image" content="${OG_IMG}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${OG_ALT}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${OG_IMG}">`;

const GUARD = { publish: new Map(), refuse: new Map() };
/* 2026-12-15: «من سنة واحدة مختلفة» جملة مش مظبوطة (الصفة ما بتوافقش «سنة واحدة»، و«مختلفة»
   مالهاش معنى لما السنة واحدة). التصليح هنا للعرض على الصفحة بس — الأرقام زي ما هي.
   التصليح في نص الصف نفسه (كود الوركر) متسجل في patches/row-192-message-years.md. */
const fixYears = (x) => String(x)
  .replace(/من\s+سنة\s+واحدة\s+مختلفة/, 'من سنة')
  .replace(/من\s+سنتين\s+مختلفة/, 'من سنتين')
  .replace(/من\s+(\d+)\s+سنين\s+مختلفة/, 'من $1 سنين')
  .replace(/من\s+(\d+)\s+سنة\s+مختلفة/, 'من $1 سنة');
const LIVE_DIR = join(ROOT, 'data', 'live');
const fsx = await import('node:fs');
try { fsx.mkdirSync(LIVE_DIR, { recursive: true }); } catch {}
const dayCairo = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
const todayCairo = dayCairo(Date.now());
const stripMarks = (t) => String(t).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');
const stampOf = (text) => {
  const m = stripMarks(text).match(/آخر تشغيل\s*(\d{4}-\d{2}-\d{2})(?:\s*(\d{2}:\d{2}))?/);
  return m ? { day: m[1], when: m[1] + (m[2] ? ' ' + m[2] : ''), from: 'text' } : null;
};
const freshEnough = (n, day) => {
  const row = REG.get(String(n)) || {};
  const every = Number(row.every) || 1440;
  if (!day) return false;
  if (every <= 1440) return day === todayCairo;
  const ageDays = Math.round((Date.parse(todayCairo) - Date.parse(day)) / 86400000);
  return ageDays <= Math.ceil(every / 1440) + 1;
};
const guardTargets = [...new Set([...LIVE_ROWS, ...HELD_ROWS])].filter((n) => n !== '406' && !CLOSED[n]);
for (const n of Object.keys(CLOSED)) if (LIVE_ROWS.has(n)) console.log('GUARD CLOSED-BY-REASON ' + n + ' | page closed, reason on the page');
/* 406 هو الصف اللي الموقع كله بيقوده — نفس الحارس، من غير استثناء.
   نسخة محفوظة من غير تاريخ متحقَّق = نفس العيب، فالرفض بيطبع سطر والصفحة بتتقفل. */
{
  const row = REG.get('406') || {};
  const every = Number(row.every) || 1440;
  const want = every <= 1440 ? todayCairo : 'not older than ' + Math.ceil(every / 1440) + 'd before ' + todayCairo;
  let st = RAW406 ? stampOf(RAW406) : null;
  if (!st && RAW406 && row.lastRun) st = { day: dayCairo(row.lastRun), when: dayCairo(row.lastRun), from: 'registry' };
  if (!RAW406) {
    GUARD.refuse.set('406', 'الخدمة دي لسه مش متاح للاشتراك: الرسالة مش راجعة من المصدر دلوقتي، فالصفحة مش بتعرض أرقام مش متأكدين منها. بتفتح أول ما ترجع.');
    console.error('GUARD REFUSE 406 | no message at all | wanted ' + want + ' | page closed');
  } else if (!st) {
    GUARD.refuse.set('406', 'الخدمة دي لسه مش متاح للاشتراك: النسخة المحفوظة من الرسالة مفيهاش تاريخ تشغيل، فمش ممكن نتأكد إنها من الدورة الحالية. بتفتح أول ما تيجي رسالة بتاريخها.');
    console.error('GUARD REFUSE 406 | stored copy has no run date (' + RAW406_SRC + ') | wanted ' + want + ' | page closed');
  } else if (!freshEnough('406', st.day)) {
    /* نفس القاعدة: النسخة الأخيرة بتفضل معروضة بتاريخها بدل ما الصفحة تقفل. */
    REAL406 = RAW406;
    let lines406 = RAW406.split('\n').map((x) => x.trim()).filter(Boolean).slice(1);
    if (lines406.length > 14) lines406 = lines406.slice(0, 14).concat(['… وفيه سطور كمان في الرسالة نفسها.']);
    GUARD.publish.set('406', { lines: lines406, when: st.when, stamp: st.day, stale: true });
    console.log('GUARD STALE 406 | stamp ' + st.when + ' (' + st.from + ') | shown with its date');
  } else {
    REAL406 = RAW406;
    console.log('GUARD PUBLISH 406 | stamp ' + st.when + ' (' + st.from + ') | wanted ' + todayCairo + ' | ' + RAW406_SRC + ' | ' + RAW406.split('\n').filter(Boolean).length + ' lines');
  }
}
let gq = 0;
const guardWorker = async () => {
  while (gq < guardTargets.length) {
    const n = guardTargets[gq++];
    const file = join(LIVE_DIR, n + '.txt');
    let text = '', src = 'fetch';
    try {
      const res = await fetch('https://ops-runner.resttime-pilot.workers.dev/r/' + n, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
      if (res.ok) { const t = (await res.text()).trim(); if (t) { text = t; try { fsx.writeFileSync(file, t + '\n'); } catch {} } }
    } catch {}
    if (!text) { try { text = fsx.readFileSync(file, 'utf8').trim(); src = 'cache'; } catch { text = ''; } }
    let st = text ? stampOf(text) : null;
    if (!st) {
      const row = REG.get(n) || {};
      if (row.lastRun) { st = { day: dayCairo(row.lastRun), when: dayCairo(row.lastRun), from: 'registry' }; }
    }
    /* 21 ديسمبر 2026: صف لسه ماشي أول مرة ومفيش له رسالة موثّقة بتاريخ — كان بيكسر البيلد
       على st.day. مفيش تاريخ = مفيش عرض متحقق = نفس مسار «مفيش رسالة» بالظبط. */
    if (!st) {
      GUARD.refuse.set(n, 'الخدمة دي لسه مش متاح للاشتراك: مفيش رسالة موثّقة بتاريخ من المصدر لسه، فالصفحة مش بتعرض أرقام مش متأكدين منها. بتفتح أول ما أول رسالة توصل بتاريخها.');
      console.error('GUARD REFUSE ' + n + ' | no stamp (' + src + ') | wanted ' + todayCairo + ' | page closed');
      continue;
    }
    if (!text) {
      GUARD.refuse.set(n, 'الخدمة دي لسه مش متاح للاشتراك: الرسالة مش راجعة من المصدر دلوقتي، فالصفحة مش بتعرض أرقام مش متأكدين منها. بتفتح أول ما ترجع.');
      console.error('GUARD REFUSE ' + n + ' | no message (' + src + ') | wanted ' + todayCairo + ' | page closed');
      continue;
    }
    /* 13 ديسمبر 2026: آخر عرض متحقق بيتباع بتاريخه، والصفحة مابتتقفلش عشان النهاردة لسه ماجابتش رسالة.
       الإغلاق بقى للحالة الوحيدة اللي مفيهاش عرض متحقق خالص (فوق). التاريخ بيتكتب جنب الأرقام،
       فالزائر مش هيفتكر إنها أرقام النهاردة. */
    let lines = text.split('\n').map((x) => x.trim()).filter(Boolean).slice(1);
    if (lines.length > 14) lines = lines.slice(0, 14).concat(['… وفيه سطور كمان في الرسالة نفسها.']);
    const stale = !freshEnough(n, st.day);
    GUARD.publish.set(n, { lines, when: st.when, stamp: st.day, stale });
    if (stale) { console.log('GUARD STALE ' + n + ' | stamp ' + st.day + ' (' + st.from + ') | shown with its date'); continue; }
    console.log('GUARD PUBLISH ' + n + ' | stamp ' + st.when + ' (' + st.from + ') | wanted ' + todayCairo + ' | ' + src + ' | ' + lines.length + ' lines');
  }
};
await Promise.all(Array.from({ length: 8 }, guardWorker));
console.log('GUARD SUMMARY | publish ' + GUARD.publish.size + ' | refuse ' + GUARD.refuse.size + ' | closed-by-reason ' + Object.keys(CLOSED).length);
const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/* «2026-12-06» -> «6 ديسمبر 2026»: التاريخ يتقري بالعربي على الصفحة، مش ISO. */
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const arDate = (st) => {
  const m = String(st || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(st || '');
  const d = Number(m[3]), mo = Number(m[2]) - 1;
  return d + ' ' + (AR_MONTHS[mo] || '') + ' ' + m[1];
};
// يرسم نص الرسالة كما هو حرفياً: كل سطر في عنصر مستقل باتجاهه، والروابط معزولة LTR بلون مميز. مفيش أي تغيير في النص نفسه.
const mail406 = (txt) => String(txt).split('\n').map((line) => {
  const h = esc(line).replace(/(https?:\/\/[^\s<]+)/g, (u) => `<a class="lk" href="${u}">${u}</a>`);
  return `<div class="ln">${h}</div>`;
}).join('');

const main = JSON.parse(readFileSync(join(ROOT, 'data', 'featured.json'), 'utf8'));
const site = main.site || {};
const packages = main.packages || [];
const projects = [...(main.projects || [])];
for (const f of readdirSync(join(ROOT, 'data')).filter((x) => /^p-.*\.json$/.test(x)).sort()) {
  projects.push(...(JSON.parse(readFileSync(join(ROOT, 'data', f), 'utf8')).projects || []));
}
projects.sort((a, b) => String(a.n).localeCompare(String(b.n)));

/* فهرس عام ثابت: كل الصفوف بسعرها في ملف واحد على /data/projects.json.
   المستهلك الخارجي (تحديث أسعار البوت) بيقرا الملف ده بدل ما يقرا الرئيسية.
   نفس الشكل القديم: site و packages و projects، ومفيش أي حقل داخلي. */
{
  const PUBLIC = ['n','name','brand','title','sub','desc','icon','art','price','priceWhy','kicker','h1','lead','stats','problemTitle','problem','sampleTitle','sampleChip','sampleHead','sampleWhen','sample','sampleNote','featuresTitle','features','who','steps','fees','totalL','warn','ctaH','ctaP','foot','disc','wa'];
  const index = {
    site,
    packageDiscount: main.packageDiscount ?? 0,
    packages,
    count: projects.length,
    generatedAt: new Date().toISOString(),
    projects: projects.map((p) => Object.fromEntries(PUBLIC.filter((k) => k in p).map((k) => [k, p[k]]))),
  };
  writeFileSync(join(ROOT, 'data', 'projects.json'), JSON.stringify(index));
  // prices.html: نفس عقد الصفحة القديمة (a.pcard + b.pt + span.pprice) لكل الصفوف،
  // عشان محدث الأسعار يقرا 495 بدل ما يقرا كروت الرئيسية (بقت مجموعات وباقات).
  const cards = projects.map((p) => `<a class="pcard" href="p/${p.n}/"><b class="pt">${esc(p.name || p.title || '')}</b><span class="pprice">${esc(p.price || '')}</span></a>`).join('\n');
  /* ٢٢ ديسمبر ٢٠٢٦: الصفحة كانت كروت بس — صفر <h1> (MASHAR-H4-60). العنوان بقى h1 حقيقي
     (عنوان الصفحة نفسه، مش اسم مشروع)، والوصف ظاهر في نص الصفحة مش في الميتا بس،
     وعقد الكروت (a.pcard · b.pt · span.pprice) زي ما هو عشان محدّث الأسعار مايتكسرش. */
  const pricesBody = `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>فهرس الأسعار — كل المشاريع بأسعارها الشهرية | مشاريع</title><meta name="description" content="فهرس أسعار كل المشاريع: اسم المشروع وسعره الشهري، صفحة واحدة يقراها محدّث الأسعار."><link rel="canonical" href="${SITE_URL}prices"><style>
body{margin:0;background:#F7F9FC;color:#101828;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;line-height:1.8}
main{max-width:760px;margin:0 auto;padding:28px 18px 60px}
h1{font-size:1.55rem;margin:0 0 6px}
.lead{margin:0 0 22px;color:#475467;font-size:.95rem}
.cards{display:grid;gap:8px}
a.pcard{display:flex;justify-content:space-between;gap:12px;align-items:center;background:#fff;border:1px solid #E4E7EC;border-radius:12px;padding:12px 14px;text-decoration:none;color:inherit}
a.pcard:hover{border-color:#C9A227}
b.pt{font-weight:600;font-size:.95rem}
span.pprice{color:#8a6d1f;font-weight:700;white-space:nowrap;font-size:.9rem}
</style></head><body>
<main>
<h1>فهرس الأسعار</h1>
<p class="lead">كل المشاريع المنشورة وأسعارها الشهرية في صفحة واحدة — ${projects.length} مشروع. اضغط أي مشروع تشوف صفحته، وسعره، وخطوات الاشتراك.</p>
<div class="cards">
${cards}
</div>
</main>
</body></html>
`;
  writeFileSync(join(ROOT, 'prices.html'), pricesBody);
}

/* ---------------- input guard ----------------
   data/row-inputs.json declares, per row, the kind of file the customer sends.
   A row that declares a file cannot carry the step that says the customer sends
   nothing: that copy promises the opposite of what the row waits for.
   data/row-inputs-baseline.json holds the declared rows that still carry the old
   copy. A group's rows come out of it when that group's copy is fixed, and from
   then on the build fails if the old copy comes back. A declared row that is not
   in the baseline and still says nothing is sent fails the build immediately. */
const INPUT_DECL = (() => { try { return JSON.parse(readFileSync(join(ROOT, 'data', 'row-inputs.json'), 'utf8')); } catch { return null; } })();
const INPUT_BASELINE = (() => {
  try { return new Set((JSON.parse(readFileSync(join(ROOT, 'data', 'row-inputs-baseline.json'), 'utf8')).rows || []).map(String)); }
  catch { return new Set(); }
})();
if (INPUT_DECL) {
  const NOTHING = 'مفيش حاجة تبعتها';
  const failing = [];
  const grandfathered = [];
  for (const p of projects) {
    const kind = (INPUT_DECL.rows || {})[String(p.n)];
    if (!kind) continue;
    if (!(p.steps || []).some((s) => String(s.t || '').includes(NOTHING))) continue;
    (INPUT_BASELINE.has(String(p.n)) ? grandfathered : failing).push(String(p.n));
  }
  if (failing.length) {
    console.error('input guard: these rows declare a customer file but their page says nothing is sent, and they are not in the baseline: ' + failing.join(', '));
    process.exit(1);
  }
  console.log('input guard: declared file rows still carrying the old copy (baseline, to shrink group by group):', grandfathered.length);
}
/* Every declared row must also declare a plausible ceiling for its own headline number.
   A row with no bound does not ship: a figure past its bound is refused at run time and
   said out loud, rather than printed and left for the customer to disbelieve. */
if (INPUT_DECL) {
  const B = INPUT_DECL.bounds || {};
  const byType = B.defaults_by_type || {};
  const overrides = B.rows || {};
  const missing = [];
  for (const [n, kind] of Object.entries(INPUT_DECL.rows || {})) {
    const b = overrides[n] || byType[kind];
    if (!b || !(Number(b.max) > 0) || !b.metric) missing.push(n + '(' + kind + ')');
  }
  if (missing.length) {
    console.error('bound guard: declared rows with no plausible ceiling for their headline number: ' + missing.join(', '));
    process.exit(1);
  }
  console.log('bound guard: every declared row resolves to a ceiling:', Object.keys(INPUT_DECL.rows || {}).length);
}


/* ---------------- SEO layer ----------------
   data/seo.json  : id -> {t,d}  written per service (title + meta description)
   data/related.json : id -> [ids] related services for internal links
   Both are content files; the generator only renders them. Missing id = fallback. */
const SEO = (() => { try { return JSON.parse(readFileSync(join(ROOT, 'data', 'seo.json'), 'utf8')); } catch { return {}; } })();
const REL = (() => { try { return JSON.parse(readFileSync(join(ROOT, 'data', 'related.json'), 'utf8')); } catch { return {}; } })();
const byId = Object.fromEntries(projects.map((p) => [String(p.n), p]));
const seoTitle = (s) => (SEO[s.n] && SEO[s.n].t) || s.title;
/* Delivery is on Telegram, not WhatsApp: the snippet must not say otherwise, and Telegram is an app, so "no app" becomes the one-message claim the pages already make. */
const fixChannel = (t) => String(t || '').replace(/على واتساب من غير تطبيق( تنزله)?/g, 'على تيليجرام في رسالة واحدة').replace(/على واتساب/g, 'على تيليجرام');
const seoDesc = (s) => fixChannel((SEO[s.n] && SEO[s.n].d) || s.desc);
const jesc = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
const relBlock = (s) => {
  const ids = (REL[s.n] || []).filter((id) => byId[id]).slice(0, 6);
  if (!ids.length) return '';
  const rows = ids.map((id) => {
    const na2 = UNAVAILABLE[String(id)];
    const buyable = !na2 && feedLive(String(id)) && !GUARD.refuse.has(String(id));
    const val = buyable ? esc(byId[id].price) + ' جنيه' : 'لسه مش متاح للاشتراك';
    return `<a class="fee" href="../${id}/"><span class="lbl">${esc(byId[id].name)}</span><span class="val">${val}</span></a>`;
  }).join('');
  return `<h2 class="h2">خدمات قريبة <span class="rule"></span> <small>من نفس الشغل</small></h2>\n  <div class="card">${rows}</div>`;
};
const ldFor = (s, T, D) => {
  const url = `${SITE_URL}p/${s.n}/`;
  const price = String(s.price || '').replace(/[^0-9.]/g, '');
  const graph = [{
    '@type': 'Service',
    '@id': url + '#service',
    name: s.name,
    description: D,
    serviceType: s.name,
    url,
    inLanguage: 'ar',
    provider: { '@type': 'Organization', name: 'mashari3', url: SITE_URL },
    areaServed: { '@type': 'Country', name: 'مصر' },
    ...(price && !UNAVAILABLE[String(s.n)] && feedLive(s.n) && !GUARD.refuse.has(String(s.n)) ? { offers: { '@type': 'Offer', price, priceCurrency: 'EGP', availability: 'https://schema.org/InStock', url } } : {}),
  }, {
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'كل الخدمات', item: SITE_URL },
      ...(hubOf(s.n) ? [{ '@type': 'ListItem', position: 2, name: hubOf(s.n).name, item: `${SITE_URL}g/${hubOf(s.n).id}/` }] : []),
      { '@type': 'ListItem', position: hubOf(s.n) ? 3 : 2, name: s.name, item: url },
    ],
  }];
  return `<script type="application/ld+json">${jesc({ '@context': 'https://schema.org', '@graph': graph })}</script>`;
};

const fill = (p) => ({
  problemTitle: 'المشكلة',
  featuresTitle: 'إيه اللي بتعمله',
  sampleTitle: 'نموذج من الرسالة',
  sampleChip: 'مثال',
  noteT: 'الدفع بتحويل على فودافون كاش',
  noteD: 'مفيش دفع أونلاين بكارت. بتحوّل، وبتكتب كودك في ملاحظات التحويل، والتفعيل بعد المراجعة مش تلقائي.',
  totalL: 'الشهر الأول',
  art: null,
  ...p,
  name: p.name || p.brand || `مشروع ${p.n}`,
});

/* Rows that actually run on the schedule today: ops-runner registry (018, 021, 048, 050) and row 366's own worker.
   Every other page states its cadence as the agreed time after activation, not as a promise that is already running. */
/* No customer has paid on any page yet, so no message reaches anyone: every page states its cadence
   as the time after activation. Only rows whose automation is actually running carry a run-log link. */
/* Rows whose automation is actually running today. The run log lives in Ali's tracker, never on a page. */
const RUNNING = new Set(['003', '006', '007', '009', '011', '013', '015', '016', '019', '028', '018', '021', '048', '050', '366']); // 003 · 006 · 007 · 009 · 011 · 013: بيانات تجريبية معلَّمة 2026-12-21
function honest(p) {
  const sched = (p.stats && p.stats[0] && p.stats[0].b) || '';
  const after = (t) => (t && sched && t.includes(sched) && !t.includes('بعد التفعيل') ? t.replace(sched, sched + ' بعد التفعيل') : t);
  return {
    ...p,
    stats: (p.stats || []).map((x, i) => (i === 0 ? { b: x.b, s: 'موعد الرسالة بعد التفعيل' } : x)),
    features: (p.features || []).map((f) => ({ ...f, t: after(f.t), d: after(f.d) })),
    steps: (p.steps || []).map((x) => ({ ...x, d: after(x.d) })),
    foot: (p.foot || []).map((f) => ({ ...f, t: after(f.t) })),
    scheduleNote: 'الموعد المكتوب فوق هو موعد الرسالة بعد التفعيل، والتشغيل الآلي بيتفعّل مع أول اشتراك. مفيش رسالة بتتبعت قبل كده.',
    runProof: RUNNING.has(String(p.n)) && LIVE_ROWS.has(String(p.n)),
  };
}

function renderHub(h, list, running = new Set()) {
  const grp = list.filter((p) => p.n && Number(p.n) >= h.a && Number(p.n) <= h.b)
    .sort((a, b) => String(a.n).localeCompare(String(b.n)));
  const open = grp.filter((p) => !UNAVAILABLE[String(p.n)]).length;
  const liveNow = grp.filter((p) => running.has(String(p.n))).length;
  const card = (p) => {
    const na = UNAVAILABLE[String(p.n)];
    const dm = isDemoRow(p);
    return `  <a class="pcard hcard" href="../../p/${p.n}/">
    ${dm ? '<span class="pn demo">بيانات تجريبية — مش للبيع</span>' : ''}
    <b class="pt">${esc(p.brand || p.name || p.n)}</b>
    <span class="pp">${esc(promiseOf(p))}</span>
    <span class="prow"><span class="pprice">${na ? 'مش متاح للاشتراك' : esc(p.price || '—') + ' جنيه'}</span><span class="pgo">${dm ? 'مثال — مش للبيع' : (running.has(String(p.n)) ? 'شغّالة النهاردة' : 'لسه مش شغّالة')} ←</span></span>
  </a>`;
  };
  const liveCards = grp.filter((p) => running.has(String(p.n))).map(card).join('\n');
  const restCards = grp.filter((p) => !running.has(String(p.n))).map(card).join('\n');
  const sibs = HUBS.filter((x) => x.id !== h.id).map((x) => {
    const n = list.filter((p) => p.n && Number(p.n) >= x.a && Number(p.n) <= x.b).length;
    return `  <a class="fee" href="../${x.id}/"><span class="lbl">${x.name}</span><span class="val">${n} خدمة</span></a>`;
  }).join('\n');
  const url = `${SITE_URL}g/${h.id}/`;
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'CollectionPage', '@id': url + '#collection', name: h.name, description: h.lead, url, inLanguage: 'ar',
        isPartOf: { '@type': 'WebSite', name: 'mashari3', url: SITE_URL } },
      { '@type': 'ItemList', '@id': url + '#list', numberOfItems: grp.length,
        itemListElement: grp.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: (p.brand || p.name || p.n), url: `${SITE_URL}p/${p.n}/` })) },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'كل الخدمات', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: h.name, item: url } ] },
    ],
  };
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
${verifyTag()}<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0B1B3A">
<title>${esc(h.name)} — ${grp.length} خدمة | mashari3</title>
${ogTags(h.name + ' — ' + grp.length + ' خدمة', h.desc || ('خدمات ' + h.name + ' في mashari3، بسعرها وطريقة طلبها على تيليجرام.'), SITE_URL + 'g/' + h.id + '/')}
<meta name="description" content="${esc(h.lead)}">
<link rel="canonical" href="${url}">
<script type="application/ld+json">${jesc(ld)}</script>
<meta name="robots" content="index,follow">
<style>${CSS}${IDXCSS}
.hcard{padding:10px 12px;gap:2px}
.hcard .pt{font-size:.92rem;line-height:1.35}
.hcard .pp{font-size:.78rem;line-height:1.6;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.hcard .prow{margin-top:4px}
.hcard .pprice{font-size:.72rem;padding:2px 8px}
.hcard .pgo{font-size:.7rem}
.hsteps{display:grid;gap:10px;margin:0 0 6px}
.hsteps div{background:#F7F9FC;border:1px solid var(--line);border-radius:14px;padding:10px 12px;font-size:.82rem;line-height:1.7}
.hsteps b{display:block;color:var(--navy);font-size:.86rem;margin-bottom:2px}
</style>
</head>
<body>
<header class="cat-head">
  <div class="wrap2">
    <a class="cat-seal" href="../../" style="text-decoration:none" aria-label="الرئيسية — كل الخدمات" title="الرئيسية — كل الخدمات">${ic('spark', 22)}</a>
    <h1>${esc(h.name)}</h1>
    <p>${esc(h.lead)}</p>
    <p style="opacity:.85">${esc(h.who)}</p>
    <span class="cat-count">${grp.length} خدمة · ${liveNow} شغّالة النهاردة</span>
    <a class="pill" style="margin-top:10px;display:inline-block" href="https://t.me/mashari3na_bot?start=subscribe">اشترك من البوت</a>
  </div>
</header>
<main class="cat">
  <h2 class="sec">إزاي بتشتغل</h2>
  <div class="hsteps">
    <div><b>تفتح المحادثة على تيليجرام</b>تقول لنا شغلك وإيه اللي بيعطّلك، وبنقولك الخدمة المناسبة من المجموعة دي وسعرها.</div>
    <div><b>مفيش حاجة تبعتها</b>الخدمات اللي في المجموعة دي بتشتغل من السوق مباشرة، إلا اللي مكتوب عليها إنها محتاجة بياناتك.</div>
    <div><b>تستلم رسالة واحدة في ميعادها</b>الأرقام من المصدر مش مكتوبة بالإيد، والرسالة بتيجي على تيليجرام في الموعد المكتوب على صفحة الخدمة.</div>
  </div>
  <h2 class="sec">شغّالة النهاردة</h2>
  <p class="cat-foot" style="margin:0 0 10px">${liveNow ? 'الخدمات دي طلّعت رسالة حقيقية بتاريخ النهاردة. تقدر تطلبها من صفحتها.' : 'مفيش خدمة في المجموعة دي شغّالة النهاردة.'}</p>
  <div class="grid">
${liveCards}
  </div>
  ${restCards ? `<h2 class="sec">موصوفة ولسه مش شغّالة</h2>
  <p class="cat-foot" style="margin:0 0 10px">الخدمات دي مكتوبة وموصوفة، لكن التشغيل بتاعها مش طلّع رسالة لسه، فمش متاح اشتراك فيها. صفحة كل واحدة بتقول كده بنفسه.</p>
  <div class="grid">
${restCards}
  </div>` : ''}
  <h2 class="sec">باقي المجموعات</h2>
  <div class="card">
${sibs}
  </div>
  <p class="cat-foot"><a href="../../">كل المجموعات</a> · الأسعار شهرية بالجنيه المصري. الطلب من البوت على تيليجرام.</p>
</main>
</body>
</html>
`;
}

let written = 0;
/* lastmod حقيقي: بنحفظ هاش الـ HTML وتاريخ آخر تغيير فعلي في المحتوى.
   لو الصفحة طلعت بنفس المحتوى، تاريخها القديم بيفضل زي ما هو — مش تاريخ البناء. */
const LASTMOD_FILE = join(ROOT, 'data', 'page-lastmod.json');
let LASTMOD = {};
try { LASTMOD = JSON.parse(readFileSync(LASTMOD_FILE, 'utf8')); } catch {}
const CAIRO_TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
let lastmodChanged = 0;
const rememberPage = (id, html) => {
  const hash = createHash('sha1').update(html).digest('hex');
  const prev = LASTMOD[id];
  if (!prev || prev.hash !== hash) { LASTMOD[id] = { hash, date: CAIRO_TODAY }; lastmodChanged += 1; }
};
for (const raw of projects) {
  const p = honest(fill(raw));
  if (!p.n) continue;
  const dir = join(ROOT, 'p', p.n);
  mkdirSync(dir, { recursive: true });
  const html = render(p);
  writeFileSync(join(dir, 'index.html'), html, 'utf8');
  rememberPage(String(p.n), html);
  written += 1;
  console.log(p.n, Buffer.byteLength(html), 'bytes');
}
console.log('pages written:', written);
for (const h of HUBS) {
  const dir = join(ROOT, 'g', h.id);
  mkdirSync(dir, { recursive: true });
  const html = renderHub(h, projects, new Set([...GUARD.publish.keys()].map(String)));
  writeFileSync(join(dir, 'index.html'), html, 'utf8');
  rememberPage('hub-' + h.id, html);
}
console.log('hub pages written:', HUBS.length);


/* ---------------- sector packages ---------------- */
const DISC = (main.packageDiscount ?? 0.3);
const doneN = new Set(projects.map((p) => p.n));
const pkgs = [];
for (const k of packages) {
  const members = projects.filter((p) => +p.n >= k.from && +p.n <= k.to);
  if (members.length !== k.to - k.from + 1) continue; // only complete sectors are sold as a package
  const sum = members.reduce((t, p) => t + (+p.price || 0), 0);
  const price = Math.round((sum * (1 - DISC)) / 50) * 50;
  pkgs.push({ ...k, members, count: members.length, sum, price, saving: sum - price });
}
for (const k of pkgs) {
  const dir = join(ROOT, 's', k.id);
  mkdirSync(dir, { recursive: true });
  const wa = 'https://t.me/mashari3na_bot?start=' + encodeURIComponent('s/' + k.id);
  /* الباقة بتتباع بس لما كل خدمة جواها بترجّع نتيجة حقيقية. */
  const liveCount = k.members.filter((p) => LIVE_ROWS.has(String(p.n))).length;
  const pkgSellable = liveCount === k.count;
  const rows = k.members.map((p) => `<a class="fee" href="../../p/${p.n}/" style="text-decoration:none;color:inherit"><span class="lbl">${p.n} · ${p.brand || p.name}</span><span class="val">${p.price} جنيه</span></a>`).join('');
  const pkgLd = JSON.stringify({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebPage', '@id': `${SITE_URL}s/${k.id}/#page`, url: `${SITE_URL}s/${k.id}/`, name: k.title, inLanguage: 'ar',
      isPartOf: { '@id': SITE_URL + '#website' }, description: `${k.count} خدمة في باقة واحدة بسعر ${k.price} جنيه في الشهر.` },
    { '@type': 'BreadcrumbList', '@id': `${SITE_URL}s/${k.id}/#crumbs`, itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'كل الخدمات', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: k.title, item: `${SITE_URL}s/${k.id}/` } ] },
  ] });
  const html = `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">${verifyTag()}<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#0B1B3A">
<title>${k.title} | باقة ${k.count} خدمة</title><meta name="description" content="${k.count} خدمة في باقة واحدة بسعر ${k.price} جنيه في الشهر."><link rel="canonical" href="${SITE_URL}s/${k.id}/">
${ogTags(k.title + ' | باقة ' + k.count + ' خدمة', k.count + ' خدمة في باقة واحدة بسعر ' + k.price + ' جنيه في الشهر.', SITE_URL + 's/' + k.id + '/', 'product')}
<script type="application/ld+json">${pkgLd}</script>
<style>${CSS}</style></head>
<body><header class="top"><div class="top-in"><a class="brand" href="../../"><span class="seal">${ic(k.icon || 'spark', 20)}</span><span><span class="brand-t">${k.title}</span><span class="brand-s">باقة ${k.count} خدمة على تيليجرام</span></span></a><a class="pill" href="#price">${k.price.toLocaleString('en-US')} جنيه شهرياً</a></div></header>
<main class="wrap" id="top">
${pkgSellable ? `<div class="trial">${ic('info', 16)}<div><b>الدفع بتحويل على فودافون كاش</b><span>مفيش دفع أونلاين بكارت. بتحوّل، وبتكتب كودك في ملاحظات التحويل، والتفعيل بعد المراجعة مش تلقائي.</span></div></div>` : `<div class="warn">${ic('shield', 18)}<span>الباقة دي لسه مش مفتوحة للاشتراك: مفيش دفع بيتم عليها دلوقتي، والسعر المكتوب هو سعرها لما تفتح.</span></div>`}
<section class="hero"><span class="kicker">${ic('spark', 13)} ${k.count} خدمة في طلب واحد</span><h1>${k.title}، <em>بسعر واحد</em></h1><p>كل خدمات القطاع بتشتغل عليك مع بعض: إعداد واحد، فاتورة واحدة، ومحادثة واحدة على تيليجرام. لو اشتريت الخدمات لوحدها هتدفع ${k.sum.toLocaleString('en-US')} جنيه، والباقة ${k.price.toLocaleString('en-US')}.</p></section>
<h2 class="h2">اللي جوه الباقة <span class="rule"></span> <small>${k.count} خدمة</small></h2>
<div class="card">${rows}</div>
<h2 class="h2" id="price">السعر <span class="rule"></span> <small>بالجنيه المصري</small></h2>
<div class="card"><div class="fee"><span class="lbl">مجموع الخدمات لوحدها</span><span class="val">${k.sum.toLocaleString('en-US')} جنيه</span></div><div class="fee"><span class="lbl">خصم الباقة<small>إعداد واحد وفاتورة واحدة ومحادثة واحدة</small></span><span class="val">${Math.round(DISC * 100)}%</span></div><div class="fee"><span class="lbl">وفّرت</span><span class="val">${k.saving.toLocaleString('en-US')} جنيه</span></div><div class="total"><span>الباقة شهرياً</span><b>${k.price.toLocaleString('en-US')} جنيه</b></div></div>
<p class="why">السعر شهري، والدفع بيتفتح بعد التحقق. الباقة هي مجموع الخدمات ناقص خصم الإعداد الواحد.</p>
<div class="warn">${ic('shield', 18)}<span>الخدمات بتقرا بياناتك أو مصادر علنية وتحضّر لك الخلاصة. مفيش حاجة بتتبعت أو بتتكتب عند حد من غير موافقتك.</span></div>
${pkgSellable ? `<section class="cta-card"><h2>ابدأ الباقة</h2><p>افتح البوت على تيليجرام وابعت <span dir="ltr">/start</span> ورقمك اللي هتحوّل منه، ومجالك، والساعة اللي تحب تستلم فيها — وهناك تلاقي الخطوات قبل أي دفع.</p><div class="cta-row"><a class="btn btn-gold" href="${wa}">${ic('tg', 18)} ابدأ من البوت على تيليجرام</a></div></section>` : `<section class="cta-card"><h2>الباقة لسه مش مفتوحة</h2><p>مفيش اشتراك بيتم على الباقة دلوقتي: من ${k.count} خدمة جواها، ${liveCount} بس بيرجّعوا نتيجة حقيقية. الباقة بتفتح لوحدها لما الخدمات اللي جواها تشتغل، والسعر زي ما هو.</p></section>`}
</main>
${pkgSellable ? `<div class="sticky"><div class="sticky-in"><span class="p"><small>الباقة شهرياً</small><b>${k.price.toLocaleString('en-US')} جنيه</b></span><a class="btn btn-gold" href="${wa}">${ic('tg', 18)} ابدأ من البوت على تيليجرام</a></div></div>` : ''}
</body></html>
`;
  writeFileSync(join(dir, 'index.html'), html, 'utf8');
  console.log('package', k.id, k.count, 'services', k.sum, '->', k.price);
}

/* Crawl files are rebuilt from the current catalog, never a hand-maintained URL list.
   GitHub project-site robots.txt is informational only: Google reads /robots.txt
   at the host root. Submit sitemap.xml directly in Search Console. */
const indexHtml = renderIndex(site, projects, pkgs);
writeFileSync(join(ROOT, 'index.html'), indexHtml, 'utf8');
rememberPage('index', indexHtml);
/* الـsitemap بيتولّد من الصفحات المبنية نفسها ناقص اللي عليها noindex — مش من قايمة مكتوبة.
   قايمة بإيد بتتباعد: النهاردة ٥٠٦ من ٥٠٧، وبكرة ٥٠٦ من ٥١٥ ومحدش بيلاحظ. */
function builtPages(root) {
  const out = [];
  const walk = (dir, rel) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      const full = join(dir, e.name);
      if (e.isDirectory()) walk(full, rel + e.name + '/');
      else if (e.name === 'index.html') {
        const html = readFileSync(full, 'utf8');
        if (!/<meta[^>]+name=["']robots["'][^>]*noindex/i.test(html)) out.push(rel);
      }
    }
  };
  walk(root, '/');
  return out.sort();
}
const ORIGIN = SITE_URL.replace(/\/+$/, '');
const pagePaths = builtPages(ROOT);
const crawlUrls = pagePaths.map((p) => ORIGIN + p);
if (new Set(crawlUrls).size !== crawlUrls.length) throw new Error('Duplicate sitemap URL');
/* الحارس: كل صفحة مبنية قابلة للفهرسة لازم تكون في الـsitemap، ومفيش loc بيوعد بصفحة مش موجودة. */
{
  const locs = crawlUrls.length;
  if (locs !== pagePaths.length) throw new Error(`sitemap has ${locs} URLs but ${pagePaths.length} indexable pages were built`);
  const missing = pagePaths.filter((p) => !crawlUrls.includes(ORIGIN + p));
  if (missing.length) throw new Error('sitemap is missing built pages: ' + missing.slice(0, 5).join(' '));
  console.log('sitemap covers every indexable built page:', locs);
}
const lastmodFor = (url) => {
  const hubM = url.match(/\/g\/([a-z0-9]+)\/$/);
  const id = url === SITE_URL ? 'index' : hubM ? ('hub-' + hubM[1]) : (url.match(/\/p\/([0-9]{3})\/$/) || [])[1];
  const rec = id ? LASTMOD[id] : null;
  return rec && rec.date ? `<lastmod>${esc(rec.date)}</lastmod>` : '';
};
const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n'
  + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + crawlUrls.map(url => `  <url><loc>${esc(url)}</loc>${lastmodFor(url)}</url>`).join('\n')
  + '\n</urlset>\n';
writeFileSync(join(ROOT, 'sitemap.xml'), sitemap, 'utf8');
/* قايمة الخدمات للبوت: من نفس قرار البيع، مش من قايمة مكتوبة بالإيد. */
const catalogItems = [...CATALOG.values()].sort((a, b) => a.n.localeCompare(b.n));
writeFileSync(join(ROOT, 'data/catalog.json'), JSON.stringify({ generatedAt: new Date().toISOString(), count: catalogItems.length, items: catalogItems }, null, 1) + '\n', 'utf8');
console.log('catalog: ' + catalogItems.length + ' services');
writeFileSync(LASTMOD_FILE, JSON.stringify(Object.fromEntries(Object.keys(LASTMOD).sort().map((k) => [k, LASTMOD[k]])), null, 1) + '\n', 'utf8');
console.log('lastmod: pages changed this build', lastmodChanged, 'of', written);
/* Second entry for Search Console: an index that points at sitemap.xml (diagnostic, same URLs). */
writeFileSync(join(ROOT, 'sitemap-index.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <sitemap><loc>' + esc(SITE_URL + 'sitemap.xml') + '</loc></sitemap>\n</sitemapindex>\n', 'utf8');
writeFileSync(join(ROOT, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`, 'utf8');
console.log('index.html', Buffer.byteLength(indexHtml), 'bytes; sitemap URLs:', crawlUrls.length);
// rebuild trigger: 2026-12-06 10:45 EET — Jooble مصر وصل للحمولة (254 إعلان مصري)، والصفحة بتتبع /r/406 فبتتحدّث مع البناء.

// rebuild trigger: 2026-12-07 07:25 EET — the scheduled run did not fire, so this commit triggers the build and 406 follows today's payload.

/* 404 حقيقية — 16 ديسمبر 2026.
   أي مسار مش موجود كان بيرجّع 200 بنفس بايتات الرئيسية، فجوجل كان بيشوف
   روابط مكررة بلا نهاية وsoft 404 لكل مسار وهمي.
   Cloudflare Pages بيسلّم 404.html تلقائيًا لو الملف موجود في جذر المخرجات. */
{
  const hubs = [...new Set(projects.map((p) => hubOf(p.n)).filter(Boolean))];
  const links = hubs.map((h) => '<li><a href="/g/' + h.id + '/">' + esc(h.name) + '</a></li>').join('');
  const css = ':root{--navy:#0B1B3A;--navy2:#17325F;--gold:#C8A24A;--paper:#F6F4EE;--ink:#14213D;--mut:#5B6478;--line:#E4DCC9}'
    + '*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font-family:"Noto Sans Arabic","Segoe UI",Tahoma,Arial,sans-serif;line-height:1.8}'
    + '.wrap{max-width:640px;margin:0 auto;padding:40px 20px 64px}'
    + '.card{background:linear-gradient(150deg,var(--navy),var(--navy2));color:#fff;border-radius:18px;padding:28px 22px;box-shadow:0 12px 30px rgba(11,27,58,.22)}'
    + '.k{display:inline-block;font-size:.72rem;font-weight:700;color:var(--gold);border:1px solid rgba(200,162,74,.42);background:rgba(200,162,74,.13);border-radius:999px;padding:4px 12px;margin-bottom:14px}'
    + 'h1{margin:0 0 10px;font-size:1.5rem;line-height:1.4}p{margin:0 0 8px;color:#D6DCEA;font-size:.92rem}'
    + 'a.btn{display:inline-flex;align-items:center;justify-content:center;margin-top:16px;background:var(--gold);color:var(--navy);text-decoration:none;font-weight:700;border-radius:12px;padding:12px 18px}'
    + 'h2{margin:26px 0 10px;font-size:1.05rem;color:var(--navy)}ul{list-style:none;margin:0;padding:0;display:grid;gap:8px}'
    + 'li a{display:block;background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px 14px;text-decoration:none;color:var(--navy);font-size:.9rem}'
    + 'small{display:block;margin-top:22px;color:var(--mut);font-size:.78rem}';
  const body = '<div class="card"><span class="k">404</span><h1>الصفحة دي مش موجودة</h1>'
    + '<p>اللينك اللي فتحته مش على الموقع. ممكن يكون قديم، أو فيه غلطة في الحروف.</p>'
    + '<p>مفيش حاجة اتلغي — الخدمات كلها زي ما هي من الصفحة الرئيسية.</p>'
    + '<a class="btn" href="/">افتح الصفحة الرئيسية</a></div>'
    + '<h2>أقسام الموقع</h2><ul>' + links + '</ul>'
    + '<small>لو إنت صاحب الموقع وشايف الصفحة دي على لينك المفروض يكون شغال، ده عيب في الموقع نفسه.</small>';
  const html = '<!doctype html>\n<html lang="ar" dir="rtl">\n<head>\n<meta charset="utf-8">\n'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">\n'
    + '<meta name="robots" content="noindex,follow">\n<title>الصفحة مش موجودة | مشاريع</title>\n'
    + '<style>' + css + '</style>\n</head>\n<body>\n<div class="wrap">' + body + '</div>\n</body>\n</html>\n';
  writeFileSync(join(ROOT, '404.html'), html);
  console.log('404.html written');
}
