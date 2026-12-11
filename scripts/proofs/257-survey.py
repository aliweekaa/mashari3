# صف 257 (survey): متوسط التقييم، التقييمات الضعيفة اللي محتاجة متابعة، وأكتر ملاحظة بتتكرر.
# المصدر: MovieLens ml-latest-small (GroupLens، تحميل عام) — تقييمات ووسوم حقيقية من مستخدمين.
# الحدود المعلنة: المتوسط لازم يقع بين 0.5 و5، ونسبة الضعيف ≤100%، وعدد الوسم الأكتر تكرارًا ≤ إجمالي الوسوم.
import csv, collections, datetime, statistics

import os
D = os.environ.get('DATA_DIR', '.')
RAT = os.path.join(D, 'ml-latest-small/ratings.csv')
TAG = os.path.join(D, 'ml-latest-small/tags.csv')
MOV = os.path.join(D, 'ml-latest-small/movies.csv')
for _f in (RAT, TAG, MOV):
    if not os.path.exists(_f):
        raise SystemExit(f'RED: مفيش ملف على {_f} — مرّر DATA_DIR')
WEAK = 2.0

movies = {}
for r in csv.DictReader(open(MOV, encoding='utf-8')):
    movies[r['movieId']] = r['title']

rows = list(csv.DictReader(open(RAT, encoding='utf-8')))
vals = []
bad = 0
for r in rows:
    try: v = float(r['rating'])
    except Exception:
        bad += 1; continue
    vals.append((r['movieId'], v, int(r['timestamp'])))
if not vals: raise SystemExit('RED: مفيش تقييمات في الملف')

avg = statistics.fmean(v for _, v, _ in vals)
assert 0.5 <= avg <= 5, f"average {avg} outside the scale"
weak = [(m, v) for m, v, _ in vals if v <= WEAK]
weak_share = len(weak) / len(vals)
assert 0 <= weak_share <= 1
by_movie = collections.Counter(m for m, _ in weak)

tags = [r['tag'].strip().lower() for r in csv.DictReader(open(TAG, encoding='utf-8')) if r['tag'].strip()]
tag_counts = collections.Counter(tags)
top_tag, top_n = (tag_counts.most_common(1) + [('—', 0)])[0]
assert top_n <= len(tags)

days = [(datetime.date.fromtimestamp(ts)) for _, _, ts in vals]
span = f"{min(days).isoformat()} → {max(days).isoformat()}"

print(f"التقييمات: {len(vals)} تقييم من {len({r['userId'] for r in rows})} مستخدم على {len({m for m,_,_ in vals})} عنوان، من {span}.")
print(f"متوسط التقييم: {avg:.2f} من 5.")
print(f"تقييمات ضعيفة (≤{WEAK:.0f}): {len(weak)} — {weak_share*100:.1f}% من الإجمالي.")
if by_movie:
    tops = by_movie.most_common(3)
    print("أكتر عناوين جالها تقييم ضعيف: " + " · ".join(f"{movies.get(m, m)[:34]} ({c})" for m, c in tops))
print(f"الملاحظات المكتوبة (وسوم): {len(tags)} · أكتر واحدة اتكررت: «{top_tag}» ({top_n} مرة).")
print(f"اتخطى {bad} تقييم قيمته مش رقم — مش داخل في المتوسط ولا في النسب.")
