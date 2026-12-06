# 質感タイル（design-inbox/textures/ の1024×1024 PNG）を、公開用の 512×512 JPEG（1枚200KB以下）にして assets/tex/ へ。
# 使い方：python3 tools/make-tex.py
import os
from PIL import Image
SRC, DST = 'design-inbox/textures', 'assets/tex'
os.makedirs(DST, exist_ok=True)
for f in sorted(os.listdir(SRC)):
    if not f.endswith('.png'): continue
    im = Image.open(os.path.join(SRC, f)).convert('RGB').resize((512, 512), Image.LANCZOS)
    out = os.path.join(DST, f[:-4] + '.jpg')
    for q in (88, 82, 76, 70, 62):
        im.save(out, 'JPEG', quality=q, optimize=True)
        if os.path.getsize(out) <= 200 * 1024: break
    print(out, os.path.getsize(out) // 1024, 'KB', 'q', q)
