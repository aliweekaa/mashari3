# صف 236 (task-log): متأخرات بأسماء أصحابها، اللي هتستحق خلال 3 أيام، والمنفّذ الأكتر حملًا.
# المصدر: Jira العام بتاع Apache (issues.apache.org) — سجل مهام حقيقي بأصحاب وتواريخ استحقاق.
# الحدود المعلنة (bound): كل رقم هنا متقاس من نفس الصفوف اللي اتجابت، ومفيش رقم بيطلع لو عدّى حده.
import urllib.request, urllib.parse, json, datetime, collections

JQL = 'duedate is not EMPTY AND resolution = Unresolved AND assignee is not EMPTY'
BASE = 'https://issues.apache.org/jira/rest/api/2/search?'
TODAY = datetime.date(2026, 12, 11)
SOON = TODAY + datetime.timedelta(days=3)

def fetch_all():
    out, start = [], 0
    while True:
        q = urllib.parse.urlencode({'jql': JQL, 'fields': 'assignee,duedate,status,summary,project',
                                    'maxResults': 100, 'startAt': start})
        req = urllib.request.Request(BASE + q, headers={'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json'})
        d = json.load(urllib.request.urlopen(req, timeout=60))
        out += d.get('issues', [])
        start += 100
        if start >= d.get('total', 0) or not d.get('issues'): break
    return out, d.get('total')

rows, total = fetch_all()
tasks = []
bad = 0
for i in rows:
    f = i['fields']
    due = f.get('duedate')
    who = (f.get('assignee') or {}).get('displayName')
    if not due or not who:
        bad += 1; continue
    tasks.append({'key': i['key'], 'who': who, 'due': datetime.date.fromisoformat(due),
                  'status': f['status']['name'], 'project': f['project']['key'], 'sum': f['summary']})

overdue = [t for t in tasks if t['due'] < TODAY]
soon = [t for t in tasks if TODAY <= t['due'] <= SOON]
by_who = collections.Counter(t['who'] for t in overdue)
by_proj = collections.Counter(t['project'] for t in tasks)

# حدود معلنة: مفيش رقم أكبر من عدد المهام المقروءة، ومجموع المتأخرات لكل شخص = المتأخرات الكلية.
assert total == len(rows), f"read {len(rows)} of {total}"
assert sum(by_who.values()) == len(overdue), "owner counts must add to the overdue total"
assert len(overdue) + len(soon) <= len(tasks)

lines = []
lines.append(f"سجل المهام: {len(tasks)} مهمة لسه مفتوحة، ليها صاحب وتاريخ استحقاق — من {len(by_proj)} مشروع على Jira العام.")
lines.append("")
lines.append(f"متأخر عن تاريخه: {len(overdue)} مهمة.")
if by_who:
    top = by_who.most_common(3)
    lines.append("أصحاب المتأخرات: " + " · ".join(f"{w} ({c})" for w, c in top) +
                 (f" · و{len(by_who) - len(top)} اسم تاني" if len(by_who) > len(top) else ""))
    heavy = top[0]
    if len(top) > 1 and heavy[1] > top[1][1]:
        lines.append(f"الأكتر حملًا: {heavy[0]} بـ {heavy[1]} مهمة متأخرة، وبعده {top[1][0]} بـ {top[1][1]}.")
else:
    lines.append("مفيش متأخرات، فمفيش أسماء.")
lines.append("")
if soon:
    lines.append(f"هتستحق خلال 3 أيام (لحد {SOON.isoformat()}): {len(soon)} مهمة — " +
                 " · ".join(f"{t['key']} لـ{t['who']}" for t in soon[:5]))
else:
    lines.append(f"هتستحق خلال 3 أيام (لحد {SOON.isoformat()}): مفيش ولا مهمة واحدة في السجل ده.")
oldest = min(overdue, key=lambda t: t['due']) if overdue else None
if oldest:
    lines.append(f"أقدم متأخرة: {oldest['key']} ({oldest['project']}) استحقت {oldest['due'].isoformat()} — {oldest['sum'][:60]}")
print("\n".join(lines))
print(f"اتخطى {bad} مهمة من غير تاريخ استحقاق أو من غير صاحب — مش محسوبة في الأرقام فوق.")
