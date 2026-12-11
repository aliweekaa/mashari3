# صف 239/256 (rate-card): كارت أسعار من سجل مشتريات حكومي عام (Austin 3ebq-e9iz).
# الحد المعلن: البند بيتحسب «قابل للمقارنة» بس لو أعلى/أرخص ≤ 3. اللي عدّى الحد بيتشال ويتقال سببه.
import urllib.request, urllib.parse, json, collections, statistics
BASE='https://datahub.austintexas.gov/resource/3ebq-e9iz.json'
Q="SELECT commodity_description, lgl_nm, unit_of_measure, unit_price WHERE unit_price IS NOT NULL LIMIT 5000"
d=json.load(urllib.request.urlopen(BASE+'?'+urllib.parse.urlencode({'$query':Q}),timeout=60))
MAX_SPREAD=3.0
by=collections.defaultdict(list); bad=0
for r in d:
    try: p=float(r['unit_price'])
    except Exception:
        bad+=1; continue
    if p<=0: continue
    by[(r.get('commodity_description','').strip(), r.get('unit_of_measure','').strip())].append(((r.get('lgl_nm') or '').strip(),p))
ok=[]; wide=[]; same=[]; single=0; thin=0
for (item,uom),v in by.items():
    if len(v)<2: single+=1; continue
    prices=sorted(x[1] for x in v); lo,hi,med=prices[0],prices[-1],statistics.median(prices)
    assert lo<=med<=hi, item
    vendors=len({x[0] for x in v}); spread=hi/lo
    rec={'item':item,'uom':uom,'vendors':vendors,'lo':lo,'med':med,'hi':hi,'spread':spread}
    if vendors<2: same.append(rec); continue          # نفس المورد بسعرين: ده تغيّر سعر، مش مقارنة سوق
    if spread>MAX_SPREAD: wide.append(rec)
    else:
        if vendors<3: thin+=1
        ok.append(rec)
assert len(ok)+len(wide)+len(same)+single==len(by)
ok.sort(key=lambda c:-c['spread'])
print(f"سجل الأسعار: {len(by)} بند بسعر · {single} بند مورد واحد بس (مفيش مقارنة) · {len(wide)+len(ok)} بند بأكتر من مورد.")
print(f"اتشال من الكارت {len(wide)} بند لأن الفرق بين أرخص وأعلى سعر عدّى {MAX_SPREAD:.0f}× — الاسم بيلم حاجات مختلفة.")
print(f"الكارت: {len(ok)} بند قابل للمقارنة، منهم {len(ok)-thin} بثلاثة موردين أو أكتر.")
print(f"وفي {len(same)} بند نفس المورد بسعرين مختلفين — ده تغيّر سعر مش مقارنة سوق، فمش في الكارت.")
for c in ok[:5]:
    print(f"{c['item'][:40]} ({c['uom']}) · {c['vendors']} مورد · أرخص {c['lo']:.2f} · وسيط {c['med']:.2f} · أعلى {c['hi']:.2f} · الفرق {c['spread']:.1f}×")
print("--- أمثلة اللي اتشال:")
for c in wide[:2]:
    print(f"{c['item'][:40]} ({c['uom']}) · أرخص {c['lo']:.2f} · أعلى {c['hi']:.0f} · الفرق {c['spread']:.0f}×")
print(f"اتخطى {bad} صف سعره مش رقم — مش داخل في أي عدّ فوق.")
