#!/usr/bin/env node
// حارس الـsitemap: بيتأكد إن كل صفحة مبنية قابلة للفهرسة معلنة، ومفيش loc بيوعد بصفحة مش موجودة.
//   node scripts/sitemap-check.mjs [dir]     (افتراضي: مجلد المستودع)
// Exit 0 = مطابق. Exit 1 = فيه فرق، والفرق مطبوع.

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.argv[2] || '.';
const sitemapPath = join(ROOT, 'sitemap.xml');
if (!existsSync(sitemapPath)) {
  console.log('RED: مفيش sitemap.xml في ' + ROOT);
  process.exit(1);
}
const xml = readFileSync(sitemapPath, 'utf8');
const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());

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

const pages = builtPages(ROOT);
const pathOf = (u) => {
  try {
    const p = new URL(u).pathname;
    return p.endsWith('/') ? p : p + '/';
  } catch {
    return null;
  }
};
const locPaths = locs.map(pathOf).filter(Boolean);

const missing = pages.filter((p) => !locPaths.includes(p));
const dead = locPaths.filter((p) => !pages.includes(p));

console.log(`صفحات مبنية قابلة للفهرسة: ${pages.length} · loc في الـsitemap: ${locs.length}`);
if (missing.length) {
  console.log('RED: صفحات مبنية مش معلنة: ' + missing.length);
  for (const m of missing.slice(0, 10)) console.log('  ' + m);
}
if (dead.length) {
  console.log('RED: loc بيوعد بصفحة مش موجودة أو noindex: ' + dead.length);
  for (const d of dead.slice(0, 10)) console.log('  ' + d);
}
if (missing.length || dead.length) process.exit(1);
console.log('GREEN: الـsitemap مطابق للصفحات المبنية القابلة للفهرسة');
