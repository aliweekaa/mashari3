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

Runs on 11 Dec 2026: 236 → 624 open tasks, 623 overdue, 354 owners, the 3-day bucket genuinely
empty. 239 → 1,579 priced lines, 1,114 with a single vendor, 108 refused for exceeding the 3×
bound, 145 comparable. The first version of 239 printed a 5,892,217% spread; the bound is what
stopped it.
