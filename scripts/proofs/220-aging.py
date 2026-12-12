# صف 220 (invoice): الفواتير اللي هتستحق قريب، والمتأخرة 1-15 يوم، والمتأخرة أكتر من 15 يوم،
# وإجمالي السيولة المحجوزة عند كل عميل.
# المصدر: نفس تصدير المدفوعات الحقيقي (act.csv) — فيه تاريخ فاتورة وتاريخ دفع ومبلغ ومورد.
# حد مهم: الملف مفيهوش تاريخ استحقاق، فالصف بيطبع أيام السداد الحقيقية (تاريخ الدفع − تاريخ الفاتورة)
#   مش أيام التأخير عن ميعاد مش موجود. مفيش ميعاد متألّف هنا. لو العميل باعت تاريخ استحقاق، العمود بيتقرا
#   ويبقى التأخير حقيقي؛ لغاية ساعتها الرقم اسمه "أيام السداد" في المخرَج نفسه.
# الحدود المعلنة: المجاميع في الدلاء لازم تساوي عدد الفواتير المؤهلة، ومبلغ أي دلو ≤ إجمالي المدفوع،
#   وأي تاريخ دفع قبل تاريخ الفاتورة بيتعدّ لوحده ومش داخل في الدلاء.
import os, sys, collections

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib_intake import open_export, amount, date, money

D = os.environ.get('DATA_DIR', '.')
PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(D, 'act.csv')
rows, m, enc = open_export(PATH)
if 'payment_date' not in m:
    raise SystemExit('RED: مفيش عمود تاريخ دفع في الملف — الصف ده محتاجه')

CAP_SINGLE = 1e9
BUCKETS = [('خلال أسبوع', 0, 7), ('8 إلى 15 يوم', 8, 15), ('16 إلى 30 يوم', 16, 30),
           ('أكتر من 30 يوم', 31, 10 ** 6)]

paid_total = 0.0
counts = collections.Counter()
amounts = collections.Counter()
held = collections.Counter()
held_n = collections.Counter()
paid_n = 0
unpaid = no_pay_date = no_invoice_date = bad_amount = non_positive = over_cap = negative_lag = 0

for r in rows:
    a = amount(r[m['amount']])
    if a is None:
        bad_amount += 1
        continue
    if a <= 0:
        non_positive += 1
        continue
    if a > CAP_SINGLE:
        over_cap += 1
        continue
    d0 = date(r[m['invoice_date']])
    d1 = date(r[m['payment_date']])
    if d1 is None:
        no_pay_date += 1
        if d1 is None and (r[m['payment_date']] or '').strip() == '':
            unpaid += 1
        continue
    if d0 is None:
        no_invoice_date += 1       # من غير تاريخ فاتورة مفيش أيام سداد
        continue
    lag = (d1 - d0).days
    if lag < 0:
        negative_lag += 1          # دفع قبل الفاتورة = تصحيح، مش سداد
        continue
    paid_n += 1
    paid_total += a
    for name, lo, hi in BUCKETS:
        if lo <= lag <= hi:
            counts[name] += 1
            amounts[name] += a
            break
    if lag > 30:
        held[r[m['supplier']]] += a
        held_n[r[m['supplier']]] += 1

assert sum(counts.values()) == paid_n, 'bucket counts do not add to paid invoices'
assert sum(amounts.values()) <= paid_total + 1, 'bucket amounts above total paid'
assert (max(held.values()) if held else 0) <= paid_total + 1, 'supplier hold above total paid'

print(f'اتقرا تصدير حقيقي: {len(rows)} صف ({enc}).')
print(f'فواتير مسددة بتواريخ: {paid_n} بإجمالي {money(paid_total)}.')
print('أيام السداد (تاريخ الدفع − تاريخ الفاتورة، لأن الملف مفيهوش تاريخ استحقاق):')
for name, lo, hi in BUCKETS:
    share = counts[name] / paid_n * 100 if paid_n else 0
    print(f'  · {name}: {counts[name]} فاتورة ({share:.1f}%) — {money(amounts[name])}')
slow = held.most_common(5)
if slow:
    print('أكبر سيولة محجوزة عند موردين دفعوا بعد 30 يوم:')
    for sup, amt in slow:
        print(f'  · {sup[:38]}: {money(amt)} في {held_n[sup]} فاتورة')
else:
    print('مفيش مورد دفع بعد 30 يوم في الملف — الدلو ده فاضي فعلًا.')
print(f'من غير تاريخ دفع خالص: {unpaid} فاتورة — دول اللي يتقال عنهم "مستحق" لما الملف يبقى تصدير مستحقات.')
print(f'اتخطى: {bad_amount} مبلغ مش رقم · {non_positive} إشعار دائن · {over_cap} فوق سقف المليار · '
      f'{negative_lag} دفع قبل تاريخ الفاتورة · {no_invoice_date} من غير تاريخ فاتورة (مش داخل في الدلاء).')
