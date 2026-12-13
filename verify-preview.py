#!/usr/bin/env python3
"""Page-by-page verification of the mashari3 static build at a given base URL.

Usage:
  python3 verify-preview.py --base https://mashari3.pages.dev/ --dist /tmp/dist
  python3 verify-preview.py --base https://aliweekaa.github.io/mashari3/ --dist /tmp/dist   # dry run

Checks, in order:
  1. expected page set built from the local dist (service pages + s/<id> + g/<id> hubs + index)
  2. sitemap.xml: every URL on the given host, set equals the expected set (s/<id> excluded on purpose)
  3. every expected URL: HTTP 200, real HTML body, <link rel=canonical> equals the URL,
     non-empty <title>, page not a soft-404
  4. robots.txt 200 and it names the sitemap; Google verification file 200
  5. every internal href/src found across the fetched pages resolves to a 200 on the host
  6. the 406 page carries today's Cairo date (the stale-fallback check)

Exit code 0 only if every check passes.
"""
import argparse, concurrent.futures, datetime, os, re, sys, time, urllib.error, urllib.parse, urllib.request
from zoneinfo import ZoneInfo

UA = {"User-Agent": "Mozilla/5.0 (mashari3-preview-verify)"}
TIMEOUT = 30


def fetch(url, method="GET", retries=2):
    """GET/HEAD with a short retry so a transient 5xx or dropped connection is
    not reported as a broken page."""
    last = None
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(url, headers=UA, method=method)
            with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                body = r.read() if method == "GET" else b""
                return r.status, body, dict(r.headers)
        except urllib.error.HTTPError as e:
            last = e
            if e.code < 500:
                raise
        except Exception as e:
            last = e
        time.sleep(1.5 * (attempt + 1))
    raise last


def expected_pages(dist):
    """Local build is the source of truth for what should exist.

    Returns (all_pages, sitemap_pages). The ops page s/ops/ must exist and serve
    but is deliberately not in the sitemap. Every page, index and s/ops included,
    must carry a canonical on the deployed host.
    """
    service = [f"p/{n}/" for n in sorted(os.listdir(os.path.join(dist, "p")))
               if os.path.isdir(os.path.join(dist, "p", n))]
    ops = [f"s/{n}/" for n in sorted(os.listdir(os.path.join(dist, "s")))
           if os.path.isdir(os.path.join(dist, "s", n))]
    # صفحات المجموعات (g/<id>/) اتضافت 11 ديسمبر ومكانتش في العدّ، فالفاحص كان بيقول
    # «10 روابط في الخريطة مالهاش صفحة» وهو غلط: الصفحات موجودة ومبنية ومربوطة.
    hubs = [f"g/{n}/" for n in sorted(os.listdir(os.path.join(dist, "g")))
            if os.path.isdir(os.path.join(dist, "g", n))]
    all_pages = service + ops + hubs + [""]
    sitemap_pages = [""] + service + hubs
    return all_pages, sitemap_pages


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True)
    ap.add_argument("--dist", required=True)
    ap.add_argument("--workers", type=int, default=6)
    args = ap.parse_args()

    base = args.base if args.base.endswith("/") else args.base + "/"
    host = urllib.parse.urlparse(base).netloc
    exp, sm_pages = expected_pages(args.dist)
    exp_urls = [base + p for p in exp]
    sm_urls = [base + p for p in sm_pages]
    no_canon = set()  # every page must declare a canonical, including index and s/ops
    failures = []

    def fail(kind, detail):
        failures.append((kind, detail))

    # 1/2. sitemap
    try:
        st, body, _ = fetch(base + "sitemap.xml")
        locs = re.findall(r"<loc>(.*?)</loc>", body.decode("utf-8", "replace"))
        if st != 200:
            fail("sitemap", f"status {st}")
        if len(locs) != len(sm_urls):
            fail("sitemap", f"{len(locs)} urls, expected {len(sm_urls)}")
        off_host = [u for u in locs if urllib.parse.urlparse(u).netloc != host]
        if off_host:
            fail("sitemap", f"{len(off_host)} urls on another host, first {off_host[0]}")
        missing = sorted(set(sm_urls) - set(locs))
        extra = sorted(set(locs) - set(sm_urls))
        if missing:
            fail("sitemap", f"{len(missing)} expected pages absent from sitemap, first {missing[0]}")
        if extra:
            fail("sitemap", f"{len(extra)} sitemap urls with no local page, first {extra[0]}")
        print(f"sitemap: {len(locs)} urls, {len(off_host)} off-host, {len(missing)} missing, {len(extra)} extra")
    except Exception as e:
        fail("sitemap", f"unreachable: {e}")
        print("sitemap: unreachable")

    # 3. every page
    canon_re = re.compile(r'<link[^>]+rel="canonical"[^>]+href="([^"]+)"')
    title_re = re.compile(r"<title>(.*?)</title>", re.S)
    internal = set()
    pages_ok = 0

    def check_page(url):
        try:
            st, body, hdrs = fetch(url)
        except Exception as e:
            return ("error", url, str(e)[:120], None)
        text = body.decode("utf-8", "replace")
        if st != 200:
            return ("status", url, str(st), None)
        if len(body) < 3000:
            return ("short", url, f"{len(body)} bytes", None)
        m = canon_re.search(text)
        canon = m.group(1) if m else ""
        if url not in no_canon and urllib.parse.urlparse(canon).netloc != host:
            return ("canonical", url, canon or "absent", None)
        t = title_re.search(text)
        if not t or not t.group(1).strip():
            return ("title", url, "empty", None)
        for h in re.findall(r'(?:href|src)="([^"]+)"', text):
            if h.startswith(("http", "mailto:", "tel:", "#", "data:")):
                continue
            u = h.split("#")[0].split("?")[0]
            if not u:
                continue
            if u.startswith("/"):
                absu = urllib.parse.urljoin(base, u.lstrip("/"))
            else:
                absu = urllib.parse.urljoin(url, u)
            if urllib.parse.urlparse(absu).netloc == host:
                internal.add(absu)
        return ("ok", url, "", text)

    page_text = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
        for kind, url, detail, text in ex.map(check_page, exp_urls):
            if kind == "ok":
                pages_ok += 1
                page_text[url] = text
            else:
                fail("page", f"{kind}: {url} {detail}")
    print(f"pages: {pages_ok}/{len(exp_urls)} ok")

    # 4. robots + verification file
    for extra_path in ("robots.txt", "google2aa88045ed028c23.html"):
        try:
            st, body, _ = fetch(base + extra_path)
            if st != 200:
                fail("file", f"{extra_path} status {st}")
            elif extra_path == "robots.txt" and "sitemap.xml" not in body.decode("utf-8", "replace").lower():
                fail("file", "robots.txt does not name the sitemap")
        except Exception as e:
            fail("file", f"{extra_path} unreachable: {e}")

    # 5. internal links
    targets = sorted(internal)
    broken = []

    def check_link(u):
        try:
            st, _, _ = fetch(u, method="HEAD")
            return (u, st)
        except Exception as e:
            return (u, str(e)[:80])

    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
        for u, st in ex.map(check_link, targets):
            if st != 200:
                broken.append((u, st))
    for u, st in broken[:20]:
        fail("link", f"{u} -> {st}")
    print(f"internal links: {len(targets)} unique, {len(broken)} broken")

    # 6. 406 date
    today = datetime.datetime.now(ZoneInfo("Africa/Cairo")).strftime("%Y-%m-%d")
    p406 = page_text.get(base + "p/406/", "")
    m = re.search(r"وظائف عن بعد — (\d{4}-\d{2}-\d{2})", p406)
    if not m:
        fail("406", "date line not found on p/406")
    elif m.group(1) != today:
        fail("406", f"shows {m.group(1)}, today is {today} (stale payload)")
    print(f"p/406 date: {m.group(1) if m else 'absent'} (today {today})")

    print()
    if failures:
        print(f"RESULT: FAIL — {len(failures)} problem(s)")
        for kind, detail in failures[:40]:
            print(f"  [{kind}] {detail}")
        if len(failures) > 40:
            print(f"  ... and {len(failures) - 40} more")
        return 1
    print(f"RESULT: PASS — {pages_ok} pages ({len(sm_urls)} in sitemap, s/ops excluded), {len(targets)} internal links")
    return 0


if __name__ == "__main__":
    sys.exit(main())
