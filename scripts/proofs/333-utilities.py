# صف 333 (invoice): إجمالي مصروف المرافق، الفواتير اللي زادت 20% أو أكتر بالفرق، وتقسيم المصروف على نوع الخدمة.
# المصدر: تصدير مشتريات ومدفوعات حكومة ACT الأسترالية (act.csv، 126,332 صف حقيقي، بيانات مفتوحة).
# الملف ده تصدير فواتير حقيقي فيه مورد ووصف بند وتاريخ فاتورة ومبلغ — نفس الشكل اللي صف 333 بياخده من العميل.
# الحدود المعلنة: أي فاتورة فوق مليار = مرفوضة بالرقم الخام (صفر في مكان غلط هو أشهر عيب في العمود ده)،
#   ومجموع المرافق ≤ 1e11، ومجموع تصنيفات الخدمة لازم يساوي الإجمالي بالظبط، وعدد الزيادات ≤ عدد الفواتير.
import os, sys, collections

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib_intake import open_export, amount, date, money

D = os.environ.get('DATA_DIR', '.')
PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(D, 'act.csv')
rows, m, enc = open_export(PATH)

CATS = [
    ('ديزل ووقود', ('DIESEL', 'PETROL', 'FUEL')),
    ('غاز', ('GAS',)),
    ('كهربا', ('ELECTRIC', 'ENERGY')),
    ('مياه', ('WATER',)),
    ('صرف صحي', ('SEWER', 'SEWAGE')),
    ('نفايات', ('WASTE',)),
    ('مرافق عامة', ('UTILIT',)),
]
CAP_SINGLE = 1e9
CAP_TOTAL = 1e11
UP = 1.20          # الزيادة اللي الصف بيتكلم عنها
JUMP = 10.0        # قفزة أكتر من 10 أضعاف = رقم يتأكد منه قبل ما يتبعت، مش زيادة عادية
MIN_PRIOR = 3      # المقارنة بمتوسط آخر 3 فواتير، مش بفاتورة واحدة

total = 0.0
per_cat = collections.Counter()
per_cat_n = collections.Counter()
series = collections.defaultdict(list)
not_util = bad_amount = non_positive = over_cap = no_date = 0
grand = 0.0

for r in rows:
    desc = (r[m['description']] or '').upper()
    cat = None
    for name, kws in CATS:
        if any(k in desc for k in kws):
            cat = name
            break
    if cat is None:
        a_all = amount(r[m['amount']])
        if a_all and a_all > 0:
            grand += a_all
        not_util += 1
        continue
    a = amount(r[m['amount']])
    if a is None:
        bad_amount += 1
        continue
    if a <= 0:
        non_positive += 1          # إشعارات دائنة/تصحيح — مش مصروف
        continue
    if a > CAP_SINGLE:
        over_cap += 1              # الرقم نفسه بيتبلّغ عنه، مش بيتطبع كمصروف
        continue
    d = date(r[m['invoice_date']])
    if d is None:
        no_date += 1               # من غير تاريخ مفيش ترتيب، فمش داخل في الزيادات
    total += a
    per_cat[cat] += a
    per_cat_n[cat] += 1
    if d is not None:
        series[(r[m['supplier']], cat)].append((d, a))

assert total <= CAP_TOTAL, f'total {total} above ceiling'
assert abs(sum(per_cat.values()) - total) < 1, 'category split does not add to total'

import statistics
rises = []
jumps = []
thin = 0
for key, items in series.items():
    items.sort()
    if len(items) <= MIN_PRIOR:
        thin += 1                      # مفيش تاريخ كفاية للمقارنة — بيتقال، مش بيتحسب زيادة
        continue
    for i in range(MIN_PRIOR, len(items)):
        d1, a1 = items[i]
        base = statistics.median(a for _, a in items[i - MIN_PRIOR:i])
        if base <= 0:
            continue
        if a1 >= base * JUMP:
            jumps.append((a1 / base, key[0], key[1], d1, base, a1))
        elif a1 >= base * UP:
            rises.append((a1 - base, key[0], key[1], d1, base, a1))
assert len(rises) + len(jumps) <= sum(per_cat_n.values()), 'more increases than invoices'

util_n = sum(per_cat_n.values())
print(f'اتقرا تصدير حقيقي: {len(rows)} صف ({enc}).')
print(f'فواتير مرافق: {util_n} فاتورة بإجمالي {money(total)} — '
      f'{total / (total + grand) * 100:.1f}% من إجمالي المصروف في الملف.')
print('التقسيم على نوع الخدمة:')
for cat, amt in per_cat.most_common():
    print(f'  · {cat}: {money(amt)} ({amt / total * 100:.1f}%) — {per_cat_n[cat]} فاتورة')
rises.sort(reverse=True)
print(f'فواتير زادت 20% أو أكتر عن متوسط آخر {MIN_PRIOR} فواتير لنفس المورد في نفس الخدمة: {len(rises)}')
for diff, sup, cat, d1, base, a1 in rises[:5]:
    print(f'  · {sup[:38]} — {cat} — {d1.isoformat()}: {money(base)} → {money(a1)} (الفرق {money(diff)})')
jumps.sort(reverse=True)
print(f'قفزات فوق {JUMP:.0f} أضعاف: {len(jumps)} — دول مايتقالوش "زيادة"، بيتقال عنهم إنهم محتاجين تأكيد قبل الإرسال.')
for ratio, sup, cat, d1, base, a1 in jumps[:3]:
    print(f'  · {sup[:38]} — {cat} — {d1.isoformat()}: {money(base)} → {money(a1)} (×{ratio:,.0f})')
print(f'موردين/خدمات تاريخهم أقل من {MIN_PRIOR + 1} فواتير (مش داخلين في الزيادات): {thin}.')
print(f'اتخطى: {not_util} صف مش مرافق · {bad_amount} مبلغ مش رقم · {non_positive} إشعار دائن · '
      f'{over_cap} فوق سقف المليار (مرفوض ومش متطبع) · {no_date} من غير تاريخ (مش داخل في الزيادات).')
