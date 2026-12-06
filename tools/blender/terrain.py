# 島の地形の部品（どの島にも使えるよう、ゲームが島の格子から組み立てる。組み立て方は glb.js の assembleIsland）。
# 部品は「マス (0, 0) の、手前（+z）の辺」に向けて作る。ゲームは 90 度ずつ回して各辺に置く。
#   cliff0〜2  ：岩の崖の辺（柄違い3種）。辺ごとに岩の柱が3本、高さと張り出しが違い、上に草（Board 04 の段々の崖）
#   cliffCorner：崖の出っ張った角（右手前の角 (0.5, 0.5) の外側）
#   beach      ：砂浜の坂の辺（外へ下る。上は乾いた砂、下は濡れた砂）
#   beachCorner：砂浜の出っ張った角（右手前の角）
#   beachEndR / beachEndL：坂の右端・左端のふた（隣が崖や陸の時に隙間を見せない）
#   bank       ：池の岸の小さな土手
# マスの上面（陸は y=0 で平ら・池は y=-0.16）はゲーム側が色を付けて作る（今の paintTiles と同じ色）。
import math
from kit import Kit, PAL, lin, mul, hsh

G = {k: lin(v) for k, v in {
    'lip': '#6aa845', 'cap': '#78b84e', 'r1': '#c9bc9e', 'r2': '#b3a68a', 'r3': '#9d927b',
    'sand': '#efd9a0', 'wet': '#d6bd85', 'bank': '#d9c48a'}.items()}
BOT = -1.0      # 崖と坂の下の端（海の面 -0.42 より下）
BW, BD = .45, -.55  # 砂浜の坂の張り出しと下の高さ


def cliff(v):
    k = Kit()
    for j in range(3):
        x0, x1 = -.5 + j / 3, -.5 + (j + 1) / 3
        h = -.1 - .22 * hsh(v * 7 + j + 1)          # 上の段の下の高さ（ここに草の段）
        o = .1 + .14 * hsh(v * 13 + j + 3)          # 下の段の張り出し
        c = mul(G['r1' if (j + v) % 2 else 'r2'], .94 + hsh(v * 5 + j) * .12)
        z, zo = .5, .5 + o
        k.poly([(x0, 0, z), (x1, 0, z), (x1, -.04, z), (x0, -.04, z)], G['lip'], (0, 0, 1))          # 縁の草
        k.poly([(x0, -.04, z), (x1, -.04, z), (x1, h, z), (x0, h, z)], c, (0, 0, 1))                  # 上の段
        k.poly([(x0, h, z), (x1, h, z), (x1, h, zo), (x0, h, zo)], G['cap'], (0, 1, 0))               # 段の上の草
        mid = (h + BOT) / 2
        k.poly([(x0, h, zo), (x1, h, zo), (x1, mid, zo), (x0, mid, zo)], mul(c, .93), (0, 0, 1))     # 下の段
        k.poly([(x0, mid, zo), (x1, mid, zo), (x1, BOT, zo), (x0, BOT, zo)], G['r3'], (0, 0, 1))
        for x, s in ((x0, -1), (x1, 1)):                                                               # 柱の横（隣の柱と高さが違っても隙間を見せない）
            k.poly([(x, h, z), (x, h, zo), (x, BOT, zo), (x, BOT, z)], mul(c, .85), (s, 0, 0))
    return k


def cliff_corner():
    k, o, h = Kit(), .17, -.2
    a, b = .5, .5 + o
    k.poly([(a, h, a), (b, h, a), (b, h, b), (a, h, b)], G['cap'], (0, 1, 0))
    k.poly([(b, h, a), (b, h, b), (b, BOT, b), (b, BOT, a)], G['r2'], (1, 0, 0))
    k.poly([(a, h, b), (b, h, b), (b, BOT, b), (a, BOT, b)], G['r2'], (0, 0, 1))
    # 角の上の段（両隣の上の段の面は角でつながっているので、縁の草の小さな面だけ）
    return k


def beach():
    k = Kit()
    A = lambda x, f: (x, BD * f, .5 + BW * f)
    k.poly([A(-.5, 0), A(.5, 0), A(.5, .5), A(-.5, .5)], G['sand'], (0, 1, 1))
    k.poly([A(-.5, .5), A(.5, .5), A(.5, 1), A(-.5, 1)], G['wet'], (0, 1, 1))
    return k


def beach_corner(n=3):
    k = Kit()
    c = (.5, 0, .5)
    P = lambda i, f: (.5 + BW * f * math.cos(math.pi / 2 * i / n), BD * f, .5 + BW * f * math.sin(math.pi / 2 * i / n))
    for i in range(n):
        k.poly([c, P(i, .5), P(i + 1, .5)], G['sand'], (1, 1, 1))
        k.poly([P(i, .5), P(i, 1), P(i + 1, 1), P(i + 1, .5)], G['wet'], (1, 1, 1))
    return k


def beach_end(s):
    x = .5 * s
    return Kit().poly([(x, 0, .5), (x, BD, .5 + BW), (x, BD, .5)], G['wet'], (s, 0, 0))


def bank():
    return Kit().poly([(-.5, 0, .5), (.5, 0, .5), (.5, -.16, .5), (-.5, -.16, .5)], G['bank'], (0, 0, 1))


PARTS = {'cliff0': lambda: cliff(0), 'cliff1': lambda: cliff(1), 'cliff2': lambda: cliff(2), 'cliffCorner': cliff_corner,
         'beach': beach, 'beachCorner': beach_corner, 'beachEndR': lambda: beach_end(1), 'beachEndL': lambda: beach_end(-1),
         'bank': bank}
