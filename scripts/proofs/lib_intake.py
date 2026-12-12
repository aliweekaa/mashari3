# قارئ واحد لكل ملف بيتاخد من العميل: يلاقي الأعمدة باسمها أو باسمها العربي،
# وبيرجّع سبب الرفض بالعربي بدل ما يطلع رقم غلط. مفيش بيانات متألفة هنا: الملف
# لازم يكون موجود فعلًا، وإلا السكربت بيقف.
import csv, os, sys

ALIASES = {
    'supplier':     ['supplier_name', 'supplier', 'vendor', 'name', 'المورد', 'اسم المورد', 'الجهة'],
    'description':  ['publish_description', 'description', 'item', 'details', 'الوصف', 'وصف البند', 'البيان'],
    'invoice_date': ['date_invoice_received', 'invoice_date', 'date_received', 'issue_date',
                     'تاريخ الفاتورة', 'تاريخ استلام الفاتورة', 'تاريخ الإصدار'],
    'payment_date': ['payment_date', 'date_paid', 'paid_date', 'تاريخ الدفع', 'تاريخ السداد'],
    'amount':       ['payment_amount', 'amount', 'total', 'value', 'المبلغ', 'القيمة', 'الإجمالي'],
    'ref':          ['supplier_abn', 'invoice_number', 'contract_number', 'reference',
                     'رقم الفاتورة', 'رقم العقد', 'الرقم الضريبي'],
}

REQUIRED = ['supplier', 'description', 'invoice_date', 'amount']


def _norm(h):
    return (h or '').strip().lower().replace('_', ' ').replace('-', ' ')


def open_export(path):
    """يفتح تصدير حقيقي ويرجّع (rows, mapping). بيقف بسبب واضح لو ملف أو عمود ناقص."""
    if not os.path.exists(path):
        raise SystemExit(f'RED: مفيش ملف على {path} — مرّر مسار التصدير')
    encodings = ['utf-8-sig', 'cp1256', 'latin-1']
    last = None
    for enc in encodings:
        try:
            with open(path, encoding=enc, newline='') as fh:
                sample = fh.read(8192)
                fh.seek(0)
                delim = max([',', ';', '\t'], key=lambda d: sample.count(d))
                rdr = csv.DictReader(fh, delimiter=delim)
                headers = rdr.fieldnames or []
                if not headers:
                    raise SystemExit(f'RED: الملف فاضي أو مش جدول ({path})')
                rows = list(rdr)
                mapping = resolve(headers)
                missing = [k for k in REQUIRED if k not in mapping]
                if missing:
                    raise SystemExit(
                        'RED: التصدير ناقص عمود لازم: ' + '، '.join(missing) +
                        '\nالأعمدة اللي في الملف: ' + ' | '.join(headers))
                return rows, mapping, enc
        except UnicodeDecodeError as exc:
            last = exc
            continue
    raise SystemExit(f'RED: مقدرتش أقرا ترميز الملف ({last})')


def resolve(headers):
    norm = {_norm(h): h for h in headers}
    out = {}
    for key, names in ALIASES.items():
        for name in names:
            hit = norm.get(_norm(name))
            if hit:
                out[key] = hit
                break
    return out


def amount(value):
    """المبلغ: بيشيل الفاصلة الألفية والعملة. بيرجع None لو مش رقم — المتصل بيعدّها skip."""
    s = (value or '').strip().replace(',', '').replace('٫', '.').replace(' ', '')
    for junk in ('EGP', 'USD', '£', '$', 'ج.م', 'جنيه'):
        s = s.replace(junk, '')
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        return None


def date(value):
    """تاريخ: ISO أو dd/mm/yyyy أو yyyy/mm/dd. بيرجع None لو مش معروف."""
    import datetime
    s = (value or '').strip()
    if not s:
        return None
    for fmt in ('%Y-%m-%d', '%Y-%m-%dT%H:%M:%S', '%d/%m/%Y', '%m/%d/%Y', '%Y/%m/%d', '%d-%m-%Y'):
        try:
            return datetime.datetime.strptime(s[:len(fmt) + 2], fmt).date()
        except ValueError:
            continue
    return None


def money(x):
    return f'{x:,.0f}'
