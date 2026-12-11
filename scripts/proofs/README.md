# Row proofs

Each script runs one row's real computation end to end on a **real public file**, and prints the
message the row would send. No fixtures, no hand-typed samples: a script that cannot fetch its
source fails instead of printing.

A proven type does not prove the rows inside it. Counts are reported as three numbers: types
proven, rows run, rows that produced real output.

| Script | Row type | Source | Bound declared in the script |
|---|---|---|---|
| `236-task-log.py` | task-log | Apache public Jira (`issues.apache.org`), unresolved issues with an assignee and a due date | owner counts must add to the overdue total; read count must equal the API total |
| `239-rate-card.py` | rate-card | Austin open data `3ebq-e9iz`, unit prices by vendor | a line is comparable only if max/min ≤ 3×, otherwise it is refused with the reason; lines sold by one vendor at several prices are not market comparison |
| `257-survey.py` | survey | MovieLens ml-latest-small (GroupLens, public download): real ratings plus written tags | average must sit inside 0.5–5, weak share ≤100%, top tag count ≤ total tags |
| `243-mail.py` | mail | Apache Commons dev archive, November 2024, real mbox from `lists.apache.org` | thread message counts must add to the file's message count; threads awaiting a reply ≤ threads |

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
