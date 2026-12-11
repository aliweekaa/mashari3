# صف 243 (mail): مين مستني رد، والمواضيع اللي عدّى عليها 3 أيام من غير حركة.
# المصدر: أرشيف بريد عام حقيقي (Apache Commons dev، نوفمبر 2024) بصيغة mbox.
# الحدود المعلنة: مجموع رسائل المواضيع = رسائل الملف، وعدد المنتظرين ≤ عدد المواضيع.
import mailbox, email.utils, email.header, datetime, collections, re

import os
BOX = os.path.join(os.environ.get('DATA_DIR','.'), 'dev.mbox')
if not os.path.exists(BOX):
    raise SystemExit(f'RED: مفيش ملف بريد على {BOX} — مرّر DATA_DIR')
QUIET_DAYS = 3
mb = mailbox.mbox(BOX)
msgs = []
bad = 0
for m in mb:
    d = m.get('date')
    try: dt = email.utils.parsedate_to_datetime(d)
    except Exception:
        bad += 1; continue
    if dt is None: continue
    if dt.tzinfo is not None: dt = dt.astimezone(datetime.timezone.utc).replace(tzinfo=None)
    frm = email.utils.parseaddr(m.get('from') or '')[1] or '?'
    raw = m.get('subject') or '(بدون عنوان)'
    try: raw = str(email.header.make_header(email.header.decode_header(raw)))
    except Exception: pass
    subj = re.sub(r'^(re|fwd?):\s*', '', raw.strip(), flags=re.I)
    msgs.append({'dt': dt, 'from': frm, 'subj': subj, 'to': (m.get('to') or '')})
if not msgs: raise SystemExit('RED: مفيش رسائل مقروءة')

threads = collections.defaultdict(list)
for m in msgs: threads[m['subj']].append(m)
assert sum(len(v) for v in threads.values()) == len(msgs)

last = max(m['dt'] for m in msgs)
cutoff = last - datetime.timedelta(days=QUIET_DAYS)
waiting = []   # اللي بعت آخر رسالة في الموضوع — يعني مستني رد
quiet = []
for subj, v in threads.items():
    v.sort(key=lambda x: x['dt'])
    waiting.append((v[-1]['from'], subj, v[-1]['dt'], len(v)))
    if v[-1]['dt'] < cutoff: quiet.append((subj, v[-1]['from'], (last - v[-1]['dt']).days))
assert len(waiting) <= len(threads)

people = collections.Counter(m['from'] for m in msgs)
wcount = collections.Counter(w for w, _, _, _ in waiting)

print(f"سجل البريد: {len(msgs)} رسالة من {len(people)} مُرسل، في {len(threads)} موضوع، آخر رسالة {last.date().isoformat()}.")
print(f"مواضيع مستنية رد: {len(waiting)} — أصحابها آخر واحد كتب فيها.")
top = wcount.most_common(3)
if top:
    print("أكتر ناس مستنية رد: " + " · ".join(f"{p} ({c} موضوع)" for p, c in top))
print(f"عدّى عليها {QUIET_DAYS}+ أيام من غير حركة: {len(quiet)} موضوع من {len(threads)}.")
if quiet:
    for subj, who, days in sorted(quiet, key=lambda x: -x[2])[:3]:
        print(f"  · «{subj[:48]}» — آخر حركة من {who}، بقالها {days} يوم")
else:
    print("مفيش موضوع عدّى الحد، فمفيش قائمة.")
print(f"اتخطى {bad} رسالة تاريخها مش مقروء — مش داخلة في العدّ.")
