# كارت المشاركة (og:image) — صورة واحدة لكل الموقع، بتتولد من السكربت ده.
# ليه: كل صفحة كانت بتشارك على فيسبوك/واتساب من غير صورة، فاللينك بيبان ناقص.
# التشغيل: python3 scripts/og-card.py   (بيكتب og.png في جذر الريبو)
from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
NAVY = (11, 27, 58)
GOLD = (200, 162, 74)
PAPER = (246, 244, 238)
MUT = (150, 160, 184)

KU = '/usr/share/fonts/truetype/noto/NotoKufiArabic-Black.ttf'
AR = '/usr/share/fonts/truetype/noto/NotoSansArabic-Regular.ttf'
ARB = '/usr/share/fonts/truetype/noto/NotoSansArabic-SemiBold.ttf'
LAT = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf'
LATB = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf'

img = Image.new('RGB', (W, H), NAVY)
d = ImageDraw.Draw(img)

# خط ذهبي رفيع تحت، وشكل هندسي هادي على الشمال — من غير زحمة
d.rectangle([0, H - 10, W, H], fill=GOLD)
for r in (320, 250, 180):
    cx, cy = 90, 120
    d.ellipse([cx - r // 2, cy - r // 2, cx + r // 2, cy + r // 2], outline=(30, 48, 88), width=2)

f_brand = ImageFont.truetype(KU, 120, layout_engine=ImageFont.Layout.RAQM)
f_sub = ImageFont.truetype(ARB, 46, layout_engine=ImageFont.Layout.RAQM)
f_small = ImageFont.truetype(AR, 34, layout_engine=ImageFont.Layout.RAQM)
f_lat = ImageFont.truetype(LATB, 44)
f_lat_s = ImageFont.truetype(LAT, 26)

right = W - 90
d.text((right, 64), 'مشاريع', font=f_brand, fill=PAPER, anchor='ra', direction='rtl')
d.text((right, 268), 'خدمات بتشتغل لوحدها', font=f_sub, fill=GOLD, anchor='ra', direction='rtl')
d.text((right, 336), 'وتوصلك على تيليجرام كل صباح', font=f_sub, fill=PAPER, anchor='ra', direction='rtl')
d.text((right, 432), 'من ١٥٠ جنيه في الشهر، تفعيل بإيد صاحب المشروع', font=f_small, fill=MUT, anchor='ra', direction='rtl')

d.text((96, H - 146), 'mashari3', font=f_lat, fill=PAPER)
d.text((96, H - 92), 'aliweekaa.github.io/mashari3', font=f_lat_s, fill=MUT)

img.save('og.png', optimize=True)
print('og.png', img.size, 'bytes', __import__('os').path.getsize('og.png'))
