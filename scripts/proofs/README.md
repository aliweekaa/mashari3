# Row proofs

Each script runs one row's real computation end to end on a **real public file**, and prints the
message the row would send. No fixtures, no hand-typed samples: a script that cannot fetch its
source fails instead of printing.

A proven type does not prove the rows inside it. Counts are reported as three numbers: types
proven, rows run, rows that produced real output.

**As of 12 Dec 2026: 8 types proven, 11 rows run, 9 of them produced real output.** The gap is
row 251 (no source delivers it) and row 228 (needs stored history before "just started advertising"
means anything); neither is counted as output.

| Script | Row type | Source | Bound declared in the script |
|---|---|---|---|
| `236-task-log.py` | task-log | Apache public Jira (`issues.apache.org`), unresolved issues with an assignee and a due date | owner counts must add to the overdue total; read count must equal the API total |
| `239-rate-card.py` | rate-card | Austin open data `3ebq-e9iz`, unit prices by vendor | a line is comparable only if max/min ≤ 3×, otherwise it is refused with the reason; lines sold by one vendor at several prices are not market comparison |
| `257-survey.py` | survey | MovieLens ml-latest-small (GroupLens, public download): real ratings plus written tags | average must sit inside 0.5–5, weak share ≤100%, top tag count ≤ total tags |
| `243-mail.py` | mail | Apache Commons dev archive, November 2024, real mbox from `lists.apache.org` | thread message counts must add to the file's message count; threads awaiting a reply ≤ threads |
| `333-utilities.py` | invoice | ACT Government procurement and payment export (`act.csv`, 126,332 real rows, open data) | any single invoice above 1e9 is refused with its raw value; utility total ≤ 1e11; category split must add to the total; a rise is measured against the median of the supplier's last 3 invoices, and anything above 10× is flagged for confirmation instead of printed as a rise |
| `220-aging.py` | invoice | same export (invoice date, payment date, amount, supplier) | bucket counts must add to the paid invoices; any bucket ≤ total paid; a payment dated before its invoice is counted on its own and kept out of the buckets |

**Two readers, one rule.** `lib_intake.py` opens an export by header, not by filename: it sniffs the
encoding (UTF-8 / cp1256 / latin-1) and the delimiter, maps each needed column through English and
Arabic aliases (المورد، الوصف، تاريخ الفاتورة، تاريخ الدفع، المبلغ), strips thousands separators and
currency words from amounts, and refuses with the missing column names in Arabic. The two invoice
scripts run through it, so the same code that proves the row today is the code that takes a customer
export tomorrow. The Arabic alias path is untested until a real Arabic-headed export arrives.

Runs on 12 Dec 2026 (invoice): 333 → 9,371 utility invoices out of 126,332 rows, 1,503,996,932 total,
electricity 31.7% / waste 18.1% / water 14.1% / diesel 12.1% / gas 11.9% / general utilities 10.5% /
sewer 1.6%; 1,976 invoices at least 20% above the supplier's own median, and 147 jumps above 10× held
back for confirmation (the top one, 29,700 → 11,399,894, is a whole-of-government billing line, not a
utility bill that quadrupled). 220 → 107,218 paid invoices, 48.3% settled within a week, 5.5% after
30 days; 2 invoices carry no payment date at all and are the only ones that could ever be called
outstanding in this file. The first version of 333 compared each invoice to the one before it and
printed a 384× "increase" as a rise; the median-of-3 base and the 10× flag are what stopped it.

Runs on 11 Dec 2026: 236 → 624 open tasks, 623 overdue, 354 owners, the 3-day bucket genuinely
empty. 239 → 1,579 priced lines, 1,114 with a single vendor, 108 refused for exceeding the 3×
bound, 145 comparable. The first version of 239 printed a 5,892,217% spread; the bound is what
stopped it.

257 → 100,836 ratings from 610 users on 9,724 titles, average 3.50, 13.4% rated ≤2, most repeated
written note "in netflix queue" 131 times. The weak-rating bucket is generated from the data, so an
empty one would print as empty instead of inventing a title.

243 → 89 messages, 18 senders, 24 threads, 22 of them quiet for 3+ days, 24 awaiting a reply.
The first version printed raw MIME-encoded subjects; RFC 2047 decoding was added before the
numbers were accepted, because a thread list you cannot read is not a thread list.
