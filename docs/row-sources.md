# Sources for the 32 public-data rows

What this is: the wiring spec for the rows that were stopped only because nobody had connected a
public source. The Worker owner wires from this sheet; nothing here needs Ali.

Two rules every row below obeys, and the sibling must keep:

1. **Declare a bound.** If a figure exceeds the ceiling for its own metric, the row refuses to print
   it and says why. A row with no bound does not ship.
2. **Generate sentences from the data.** A line that can only be true when a category is non-empty
   is printed from that category, never written beside it. An empty bucket says it is empty.

## A. Verified sources (probed live on 11 Dec 2026)

### 267 — رادار الوظائف عن بعد
- **Sources, all answering 200:** `https://remoteok.com/api` (JSON array; element 0 is a legal
  notice, skip it), `https://remotive.com/api/remote-jobs?limit=200` (`jobs[]`),
  `https://www.arbeitnow.com/api/job-board-api` (`data[]`).
- **Parse:** take `position`/`title`, `company_name`/`company`, `tags[]`, `salary_min`/`salary_max`
  (RemoteOK) or the salary string in `job.types` (Remotive). Normalise city/country from
  `candidate_required_location` (Remotive) and `location` (RemoteOK).
- **Bound:** `ads_per_run` ≤ 2000. If a run returns more, refuse and report the source.
- **Good output:** count of ads, how many state a salary, how many are open to Egypt/Arabic
  speakers, top 5 tags, and one line per ad with its link. Never a salary the source did not state.

### 228 — رصد الشركات اللي بدأت تعلن
- **Sources:** `https://www.arbeitnow.com/api/job-board-api` and `https://remoteok.com/api`.
- **Parse:** company name per ad; keep a 30-day set of companies seen; a company whose earliest
  ad falls in the current window is "new".
- **Bound:** `new_companies` ≤ `total_companies`.
- **Good output:** the new companies by name with the role they posted and the date, plus the count
  of companies that were already posting.

### 251 — رادار مشاريع العمل الحر
- **Source:** `https://hn.algolia.com/api/v1/search?query=%22SEEKING%20FREELANCER%22&tags=comment&hitsPerPage=100`
  (200). Freelance gigs are posted as comments in the monthly "Freelancer? Seeking freelancer?"
  thread.
- **Parse:** comment text, author, `created_at`; keep comments whose text starts with
  `SEEKING FREELANCER`; pull the stack keywords from the first line.
- **Bound:** `gigs_per_run` ≤ 500.
- **Good output:** the gigs posted since the last run, each with its stack, budget if the poster
  stated one, and the comment permalink.

### 253 — متتبع المناقصات
- **Source:** `https://search.worldbank.org/api/v2/projects?format=json&rows=100&fl=id,project_name,countryname,totalamt,boardapprovaldate,status`
  (200; 22,729 projects in total).
- **Parse:** `projects` is an object keyed by id; take `project_name`, `countryname`, `totalamt`
  (string, may be empty), `boardapprovaldate`.
- **Bound:** `contract_amount_usd` ≤ 1,000,000,000. Anything above is refused with the raw value
  shown, because a wrong zero is the most likely defect in this field.
- **Good output:** new approvals since the last run, country, amount where stated, and a line for
  projects with no amount instead of treating them as zero.

### 260 / 298 — الفرص عالية القيمة / الفرص عالية الميزانية
- **Source:** same World Bank endpoint as 253.
- **Parse:** filter `totalamt` ≥ 10,000,000 USD, sort descending.
- **Bound:** same 1e9 ceiling as 253, plus `opportunities ≤ rows returned`.
- **Good output:** the top N by amount with country and date, and the count of projects whose amount
  was not stated (they cannot be ranked and must not be silently dropped).

## B. Rows still without a verified public source (27)

These were counted as public-source rows in the 10 Dec audit. Probed today, no source answered, so
they are **not** ready to wire and must not be marked public by assumption:

| Rows | What they promise | What is missing |
|---|---|---|
| 213 | digital-presence gaps for local companies | needs a company list to check; that list is Ali's, so this row belongs with the 174, not here |
| 216 | repeated competitor complaints | review platforms need an API key or a paid plan |
| 221, 271 | competitor offers and prices | public pricing pages only; per-site scraping, no feed, and the shops block bots |
| 232, 294 | demand seasonality and peak seasons | Google Trends has no free API; would need a paid or scraped source |
| 246 | RFPs published on platforms | each platform is behind a login |
| 264 | platform commissions and policies | public policy pages exist but change without notice; needs a per-platform fetcher |
| 282 | service requests on marketplaces | marketplaces are behind a login |
| 287 | companies repeating the same request | derived from 282, so blocked with it |
| 301, 302, 304, 309, 320, 321, 323, 326, 328, 329, 331, 334, 342, 345, 350 | real-estate radars (15 rows) | Inside Airbnb answered 403 today; the other listing sites have no open feed. These 15 are the same rows the site marks UNAVAILABLE |

Consequence for the count: of the 32, **5 rows are ready to wire today** (267, 228, 251, 253, and
260/298 counted as one family of two), and **27 have no verified public source**. The honest split is
therefore 5 public-source, 27 that need Ali or a paid source, not 32 and 148.

## Corrections after running them (11 Dec, later the same day)

The first version of this sheet had three defects that only showed up when each row was actually run.
They are fixed here; the sibling should wire from this section, not from the text above.

- **253 / 260 / 298: `totalamt` is a comma string.** `float('200,000,000')` throws, the old code
  swallowed it and reported zero amounts for all 100 projects — a silent, plausible-looking empty
  result. Strip the commas before parsing.
- **253: the 1e9 ceiling was too tight.** The World Bank's own top project in one page is
  $3,429,890,000 (Ukraine reconstruction). Raise the ceiling to 100,000,000,000 — that still catches
  a misplaced zero — and flag anything above 1e9 as "large, confirm before sending" rather than
  refusing it.
- **251: the HN source does not deliver this row.** The December 2026 "Freelancer? Seeking
  freelancer?" thread has 20 comments and **none** begins "SEEKING FREELANCER" — they are all
  "SEEKING WORK", i.e. people offering, not hiring. A 30-day filter returns zero. Until a different
  source is found, 251 is not wireable and belongs back with the rows that need Ali or money.

Verified live: 267 returns 413 ads across RemoteOK/Remotive/Arbeitnow, 31 with a stated salary (8%),
7 open to Egypt/MENA, top tags sales 39 / marketing 27 / programming 21. 228 sees 233 companies, 169
of them with a single ad — but "one ad" is a weak proxy for "just started advertising"; it needs a
stored history before it is worth shipping. 253/260/298 work after the comma fix, with 1 project of
100 above 1e9.

## The swallow is now a checked defect, not a habit

The 253 bug was not that one `float()` threw; it was that the code turned a parse failure into `0`,
which reads exactly like a real answer. That class is now refused by a checker that runs over every
proof script:

`python3 scripts/proofs/check_no_silent_numbers.py scripts/proofs/[0-9]*.py`

It fails when a script:
- returns or assigns `0` from an `except` branch, or writes `float(...) or 0`,
- swallows a row with `except: continue` without incrementing a skip counter,
- never prints that skip counter.

All four proof scripts now print how many rows they skipped and why. A future script that hides its
skips fails the check. The same rule applies to the row handlers: a parse failure means refuse and
say why, never zero.

## Egress test: sandbox vs Cloudflare Worker (11 Dec 2026)

Claim under test: some public sources refuse Cloudflare worker egress, so a row filed as "no source"
may really be "our fetch is blocked". I tested the same four URLs from both sides — the sandbox
(non-Cloudflare) and a Cloudflare Worker on the same account.

| URL | sandbox | Cloudflare Worker |
|---|---|---|
| `itunes.apple.com/search?term=podcast&limit=1` | 200 | 200 |
| `query1.finance.yahoo.com/v8/finance/chart/AAPL` | 200 | 200 |
| `www.airbnb.com/s/Alexandria--Egypt/homes` | 200 | 200 |
| `data.insideairbnb.com/.../listings.csv` | 403 | 403 |

So the two named examples do **not** support the "worker-blocked" class: both answered 200 from a
Worker on this account. The ops-runner's 407 and 413 failures are `iTunes search HTTP 429` — rate
limiting from repeated calls, not an egress block, and a different fix (back off, cache, spread the
calls).

**There is no "worker-blocked" category. It is dead, not empty.** No row belongs in it, and it must
not be created later to hold something that has not been tested: the split is 4 wireable, 1 with no
source, and 169 that need Ali or money. The 15 real-estate radars stay in that 169 — Inside Airbnb is
403 from every egress, and the only thing that answered is the Airbnb search HTML page, which is
scraping a site whose terms do not allow it.

The method survives the finding and is a rule from now on: when a source is suspected of refusing us,
fetch the **same URL from both egresses** and record both statuses side by side, and report a 429 as
a rate limit rather than a block. A claim that a source blocks us needs that table before it counts.
