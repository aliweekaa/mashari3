#!/usr/bin/env node
// MASHARI3 live check — fails loudly when a page breaks on the live site.
//
//   node mashari3-live-check.mjs                 # checks every sitemap URL
//   BASE=https://aliweekaa.github.io/mashari3 node mashari3-live-check.mjs
//   node mashari3-live-check.mjs --links         # also re-checks every internal link once
//   node mashari3-live-check.mjs --limit 20      # quick smoke run
//
// Exit code 0 = every page is healthy. Exit code 1 = at least one failure, listed by URL.

const BASE = (process.env.BASE || 'https://mashari3.pages.dev').replace(/\/+$/, '');
const CONCURRENCY = Number(process.env.CONCURRENCY || 8);
const args = process.argv.slice(2);
const CHECK_LINKS = args.includes('--links');
const LIMIT = args.includes('--limit') ? Number(args[args.indexOf('--limit') + 1]) : 0;

const MIN_TEXT = 200;
const ERROR_MARKERS = ['غير موجود', 'الصفحة غير متوفرة', 'not found', 'page not found', '404 not found'];

async function pageUrls() {
    const res = await fetch(`${BASE}/sitemap.xml`, { redirect: 'follow' });
    if (!res.ok) throw new Error(`sitemap.xml returned ${res.status}`);
    const xml = await res.text();
    const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
    if (!urls.length) throw new Error('sitemap.xml has no <loc> entries');
    return urls;
}

function textOf(html) {
    return html
        .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&[a-z#0-9]+;/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

async function checkPage(url) {
    const problems = [];
    let res;
    try {
        res = await fetch(url, { redirect: 'follow' });
    } catch (err) {
        return { url, problems: [`fetch failed: ${err.message}`], links: [] };
    }
    const html = await res.text();
    if (res.status !== 200) problems.push(`status ${res.status}`);
    const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '';
    if (!title.trim()) problems.push('empty <title>');
    const text = textOf(html);
    if (text.length < MIN_TEXT) problems.push(`body text only ${text.length} chars`);
    const lower = text.toLowerCase();
    const marker = ERROR_MARKERS.find((m) => (m === 'غير موجود' || m === 'الصفحة غير متوفرة' ? text.includes(m) : lower.includes(m)));
    if (marker) problems.push(`error page text: "${marker}"`);
    const links = [];
    if (CHECK_LINKS) {
        for (const m of html.matchAll(/href=["']([^"']+)["']/g)) {
            const href = m[1];
            if (/^(mailto:|tel:|javascript:|#)/i.test(href)) continue;
            try {
                const abs = new URL(href, url);
                if (abs.host === new URL(BASE).host) links.push(abs.origin + abs.pathname);
            } catch { /* ignore malformed hrefs */ }
        }
    }
    return { url, problems, links };
}

async function pool(items, worker, size) {
    const out = new Array(items.length);
    let next = 0;
    await Promise.all(Array.from({ length: size }, async () => {
        while (next < items.length) {
            const i = next++;
            out[i] = await worker(items[i]);
        }
    }));
    return out;
}

async function main() {
    let urls = await pageUrls();
    if (LIMIT) urls = urls.slice(0, LIMIT);
    console.log(`Checking ${urls.length} URLs against ${BASE} ...`);
    const results = await pool(urls, checkPage, CONCURRENCY);
    const failed = results.filter((r) => r.problems.length);
    const internal = new Set();
    for (const r of results) for (const l of r.links) internal.add(l);
    let brokenLinks = [];
    if (CHECK_LINKS && internal.size) {
        console.log(`Re-checking ${internal.size} distinct internal link targets ...`);
        const linkResults = await pool([...internal], async (u) => {
            try {
                const res = await fetch(u, { redirect: 'follow' });
                return res.status === 200 ? null : `${u} -> ${res.status}`;
            } catch (err) {
                return `${u} -> ${err.message}`;
            }
        }, CONCURRENCY);
        brokenLinks = linkResults.filter(Boolean);
    }
    const ok = results.length - failed.length;
    console.log(`\nPages: ${ok} healthy / ${results.length} checked, ${failed.length} broken`);
    if (CHECK_LINKS) console.log(`Internal links: ${internal.size - brokenLinks.length} healthy / ${internal.size} checked, ${brokenLinks.length} broken`);
    if (failed.length) {
        console.log('\nBroken pages:');
        for (const f of failed) console.log(`  ${f.url}  --  ${f.problems.join('; ')}`);
    }
    if (brokenLinks.length) {
        console.log('\nBroken links:');
        for (const b of brokenLinks) console.log(`  ${b}`);
    }
    process.exit(failed.length || brokenLinks.length ? 1 : 0);
}

main().catch((err) => {
    console.error(`check failed to run: ${err.message}`);
    process.exit(2);
});
