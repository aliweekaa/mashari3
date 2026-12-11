#!/usr/bin/env python3
"""يفشل لو أي سكربت إثبات بيحوّل خطأ قراءة رقم لصفر، أو بيتخطى صف من غير ما يعدّه.

السبب: `float('200,000,000')` بيرمي استثناء. لو الكود بيبلعه وبيحط 0، الناتج بيبقى
«صفر مبالغ» — رقم ممكن يكون صح، فمحدش بيشوف الغلط. نفس الحكاية في `except: continue`
من غير عدّاد: الصفوف بتختفي والسطر اللي فوق بيقول رقم أقل من الحقيقة.

القاعدتين اللي بيتشيك عليهم:
 1. ممنوع `except` بيرجّع أو بيحط 0 (أو `or 0`) على قيمة متقراة.
 2. أي `except ... continue` لازم يعدّ اللي اتخطى في متغير اسمه فيه skip/bad/drop،
    والسكربت لازم يطبع العدّاد ده في الآخر.
"""
import re, sys, pathlib

BAD_ZERO = re.compile(r'except[^\n]*:\s*(return\s+|=\s*)?0\b|except[^\n]*:\s*[a-z_]+\s*=\s*0\b')
OR_ZERO = re.compile(r'\b(float|int)\([^\n]*\)\s*or\s*0\b')
SKIP = re.compile(r'except[^\n]*:\s*continue')
COUNTER = re.compile(r'(skip|bad|drop|noprice|no_amount|invalid)\w*\s*\+=\s*1')
PRINTED = re.compile(r'print\([^\n]*(skip|bad|drop|noprice|no_amount|invalid)')

def check(path):
    src = pathlib.Path(path).read_text(encoding='utf-8')
    lines = src.splitlines()
    problems = []
    for i, line in enumerate(lines, 1):
        if BAD_ZERO.search(line):
            problems.append((i, 'zero-on-error', line.strip()))
        if OR_ZERO.search(line):
            problems.append((i, 'or-zero', line.strip()))
        if SKIP.search(line):
            window = '\n'.join(lines[i - 1:i + 3])
            if not COUNTER.search(window):
                problems.append((i, 'silent-skip', line.strip()))
    if not PRINTED.search(src):
        problems.append((0, 'skip-count-never-printed', 'no print of a skip counter'))
    return problems

def main(paths):
    failed = False
    for p in paths:
        problems = check(p)
        if problems:
            failed = True
            print(f'FAIL {p}')
            for line, kind, text in problems:
                print(f'  line {line}: {kind}: {text[:100]}')
        else:
            print(f'ok   {p}')
    return 1 if failed else 0

if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
