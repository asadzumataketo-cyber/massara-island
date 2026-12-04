# 画面用のアイコンとキャラを、お客様の Board 11（docs/art/ui-boards/11-assets-characters.png）から切り出す。
# 個別の透過PNGが届くまでの仮の素材。届いたら assets/ui/ の同じ名前で差し替えるだけでよい。
# 使い方：python3 tools/cut-ui-assets.py [確認用の一覧の保存先]   （Pillow が要る。出力は assets/ui/*.webp）
#
# Board 11 は背景が半透明（透明度 約130）、絵の部分が不透明（約245）になっている。
# おおよその枠と、絵の中の1点（種）を決め、種からつながる不透明な所だけを残す（となりの絵や名札を拾わない）。
import os
import sys
from collections import deque
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SRC = os.path.join(ROOT, 'docs/art/ui-boards/11-assets-characters.png')
OUT = os.path.join(ROOT, 'assets/ui')

# 名前: (左, 上, 右, 下, 種x, 種y, 長辺の最大px)。下＝名札の手前で切る
ITEMS = {
    'res-w':      (705, 18, 865, 140, 790, 80, 128),
    'res-s':      (868, 18, 1012, 140, 940, 80, 128),
    'res-i':      (1014, 18, 1172, 140, 1090, 90, 128),
    'res-f':      (1166, 14, 1294, 140, 1230, 80, 128),
    'res-e':      (1296, 14, 1400, 140, 1350, 80, 128),
    'res-c':      (1404, 18, 1534, 140, 1470, 80, 128),
    'trophy':     (745, 205, 965, 336, 855, 280, 160),
    'power':      (990, 205, 1210, 336, 1100, 280, 160),
    'shield':     (1240, 205, 1465, 336, 1350, 280, 160),
    'nav-build':  (698, 405, 864, 615, 780, 510, 192),
    'nav-train':  (864, 405, 1032, 615, 948, 510, 192),
    'nav-sortie': (1032, 405, 1198, 615, 1115, 510, 192),
    'nav-codex':  (1198, 405, 1366, 615, 1282, 510, 192),
    'nav-shop':   (1364, 405, 1536, 615, 1450, 510, 192),
    'minerva':    (0, 470, 362, 935, 180, 700, 512),
    'cap-jupiter':  (362, 630, 604, 900, 480, 780, 384),
    'cap-neptune':  (604, 630, 846, 895, 720, 780, 384),
    'cap-hayabusa': (846, 620, 1052, 900, 950, 780, 384),
    'troop-mars':   (1056, 680, 1226, 942, 1140, 820, 320),
    'troop-diana':  (1222, 680, 1402, 942, 1290, 820, 320),
    'troop-inf':    (1392, 660, 1536, 942, 1460, 820, 320),
}
# 長方形のまま切る物（アプリのアイコン・起動画面）
RECTS = {
    'app-icon': (14, 42, 384, 434, 512),
    'splash':   (402, 22, 672, 598, 540),
    'title-art': (402, 22, 672, 370, 540),  # 起動画面の上半分（題字と島）。下の絵のボタンは使わない
}
LO, HI = 178, 242  # 背景（約130）は透明、絵（約245）は不透明。低くすると縁に背景の白がにじむ


def soft(a):
    return 0 if a <= LO else 255 if a >= HI else int((a - LO) * 255 / (HI - LO))


def cut(im, box, seed):
    x0, y0, x1, y1 = box
    px = im.load()
    w, h = x1 - x0, y1 - y0
    seen = bytearray(w * h)
    q = deque([seed])
    sx, sy = seed
    if px[sx, sy][3] <= LO:
        raise SystemExit(f'種が絵の上にない: {seed}')
    seen[(sy - y0) * w + sx - x0] = 1
    minx, miny, maxx, maxy = sx, sy, sx, sy
    while q:
        x, y = q.popleft()
        minx, miny, maxx, maxy = min(minx, x), min(miny, y), max(maxx, x), max(maxy, y)
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if x0 <= nx < x1 and y0 <= ny < y1:
                i = (ny - y0) * w + nx - x0
                if not seen[i] and px[nx, ny][3] > LO:
                    seen[i] = 1
                    q.append((nx, ny))
    out = Image.new('RGBA', (maxx - minx + 1, maxy - miny + 1), (0, 0, 0, 0))
    op = out.load()
    for y in range(miny, maxy + 1):
        for x in range(minx, maxx + 1):
            if seen[(y - y0) * w + x - x0]:
                r, g, b, a = px[x, y]
                op[x - minx, y - miny] = (r, g, b, soft(a))
    return out


def fit(img, side):
    s = side / max(img.size)
    return img.resize((max(1, round(img.width * s)), max(1, round(img.height * s))), Image.LANCZOS) if s < 1 else img


def main():
    os.makedirs(OUT, exist_ok=True)
    im = Image.open(SRC).convert('RGBA')
    made = []
    for name, (x0, y0, x1, y1, sx, sy, side) in ITEMS.items():
        img = fit(cut(im, (x0, y0, x1, y1), (sx, sy)), side)
        img.save(os.path.join(OUT, name + '.webp'), quality=88, method=6)
        made.append((name, img))
    for name, (x0, y0, x1, y1, side) in RECTS.items():
        img = im.crop((x0, y0, x1, y1))
        img.putalpha(255)
        img = fit(img, side).convert('RGB')
        img.save(os.path.join(OUT, name + '.webp'), quality=86, method=6)
        made.append((name, img.convert('RGBA')))
    # 確認用の一覧（濃紺の上に並べる）
    cell = 200
    cols = 6
    rows = (len(made) + cols - 1) // cols
    sheet = Image.new('RGBA', (cols * cell, rows * cell), (31, 45, 82, 255))
    for i, (name, img) in enumerate(made):
        t = fit(img, cell - 10)
        sheet.alpha_composite(t, (i % cols * cell + (cell - t.width) // 2, i // cols * cell + (cell - t.height) // 2))
    if len(sys.argv) > 1: sheet.convert('RGB').save(sys.argv[1])
    print('切り出し', len(made), '点 →', OUT)


main()
