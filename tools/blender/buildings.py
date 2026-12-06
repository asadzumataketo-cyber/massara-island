# 建物15種（rules.js の BD の全種）。どれも1マス（x・z が -0.5〜0.5）に収まり、底は y=0、正面は +z。
# 絵柄：ローマ風（石の土台・赤い瓦・柱）、Board の濃紺×金×生成り。種ごとにシルエットで見分けがつくようにする（Board 04 の建物の絵に合わせる）。
import math
from kit import Kit, PAL as C, mul, hsh

PI = math.pi


def plinth(k, w=.86, d=.76):
    """石の土台（今の模型と同じ大きさ）"""
    return k.box(w, .04, d, C['stone'])


def hut():
    """小屋：丸い木の壁に、厚い藁ぶきのとんがり屋根。脇に焚き火"""
    k = Kit()
    k.frus(.4, .38, .03, C['grass'], n=10)
    k.cyl(.27, .27, C['wood2'], y=.03, n=8, rot=PI / 8)
    k.box(.12, .18, .02, C['wood3'], z=.252, y=.03)
    k.frus(.42, .36, .05, C['straw2'], y=.28, n=8, rot=PI / 8)
    k.frus(.36, 0, .32, C['straw'], y=.33, n=8, rot=PI / 8)
    k.frus(.06, 0, .1, C['ore'], x=.33, z=.3, y=.03, n=5)
    k.beam((.27, .04, .3), (.39, .04, .26), .015, C['wood3'])
    return k


def house():
    """家：生成りの壁に赤い瓦の切妻屋根、金の帯、濃紺の窓、木の扉。脇に植木"""
    k = plinth(Kit())
    k.box(.66, .3, .5, C['ivory'], z=-.04, y=.04)
    k.box(.68, .025, .52, C['gold'], z=-.04, y=.34)
    k.box(.13, .2, .02, C['wood'], z=.215, y=.04)
    for x in (-.21, .21):
        k.box(.09, .08, .02, C['navy'], x=x, z=.215, y=.18)
    k.gable(0, -.04, .33, .4, .365, .19, axis='x', rows=8)
    k.ball(.07, C['leaf'], x=.34, y=.1, z=.28, n=6, m=3)
    k.frus(.05, .04, .06, C['terra'], x=.34, z=.28, y=.04, n=6)
    return k


def lumber():
    """木こり小屋：丸太の壁の小屋と、積んだ丸太・切り株に斧"""
    k = plinth(Kit())
    k.box(.5, .28, .44, C['wood'], x=-.1, z=-.08, y=.04)
    for i in range(4):  # 丸太の段
        k.box(.51, .012, .45, C['wood3'], x=-.1, z=-.08, y=.08 + i * .065)
    k.box(.12, .18, .02, C['wood3'], x=-.1, z=.145, y=.04)
    k.gable(-.1, -.08, .31, .27, .32, .13, axis='x', rows=6, c1=C['wood3'], c2=C['wood'], end=C['wood2'], eave=C['wood3'])
    for i, (y, n) in enumerate(((.04, 3), (.12, 2), (.2, 1))):  # 積んだ丸太
        for j in range(n):
            k.cyl(.045, .3, C['wood2'], x=.3, y=y + .045, z=-.18 + (j - (n - 1) / 2) * .095 + .1, n=6, axis='z')
    k.cyl(.07, .1, C['wood2'], x=.28, z=.27, y=.04, n=7)
    k.beam((.28, .14, .27), (.34, .3, .3), .012, C['wood3'])
    k.box(.07, .05, .012, C['gold'], x=.35, z=.3, y=.27)
    return k


def quarry():
    """石切り場：段になった切り出しの岩と、切った石のブロック、木の三脚の吊り具"""
    k = Kit()
    k.box(.9, .04, .9, C['grey2'])
    k.box(.36, .34, .3, C['grey'], x=-.2, z=-.22, y=.04)
    k.box(.3, .22, .3, C['grey2'], x=.18, z=-.24, y=.04)
    k.box(.26, .12, .24, mul(C['grey'], 1.08), x=-.24, z=.12, y=.04)
    for x, z, s in ((.05, .25, .1), (.2, .1, .08), (-.05, .05, .07)):
        k.box(s * 1.3, s, s, C['ivory2'], x=x, z=z, y=.04)
    top = (.2, .66, .08)
    for p in ((.04, .04, .2), (.36, .04, .2), (.2, .04, -.08)):
        k.beam(p, top, .015, C['wood'])
    k.beam(top, (.2, .3, .08), .005, C['wood3'])
    k.box(.09, .07, .09, C['ivory2'], x=.2, z=.08, y=.23)
    return k


def farm():
    """畑：耕した土に緑と金の作物の畝、低い木の柵とかかし"""
    k = Kit()
    k.box(.92, .05, .92, C['soil'])
    for i in range(5):
        z = -.34 + i * .17
        k.box(.78, .07, .1, C['sprout'] if i % 2 else C['wheat'], z=z, y=.05)
    for x in (-.44, .44):
        for z in (-.44, .44):
            k.box(.04, .14, .04, C['wood'], x=x, z=z, y=.05)
        k.box(.02, .025, .88, C['wood2'], x=x, z=0, y=.15)
    k.box(.88, .025, .02, C['wood2'], z=-.44, y=.15)
    k.beam((.3, .05, .0), (.3, .42, .0), .012, C['wood'])
    k.beam((.18, .32, .0), (.42, .32, .0), .01, C['wood'])
    k.box(.12, .1, .04, C['red'], x=.3, z=0, y=.22)
    k.ball(.045, C['straw'], x=.3, y=.45, z=0, n=5, m=3)
    return k


def fisher():
    """漁師小屋：青い屋根の小屋と、手前の木の桟橋・小舟・網を干す竿"""
    k = Kit()
    k.box(.88, .04, .36, C['wood2'], z=.28)
    for x in (-.38, .38):
        k.box(.04, .04, .04, C['wood3'], x=x, z=.44, y=0)
    k.box(.82, .04, .5, C['stone'], z=-.18)
    k.box(.52, .28, .38, C['ivory'], x=-.1, z=-.2, y=.04)
    k.box(.11, .18, .02, C['wood'], x=-.1, z=-.003, y=.04)
    k.gable(-.1, -.2, .26, .33, .32, .15, axis='x', rows=6, c1=C['blue'], c2=C['blue2'], eave=C['navy'])
    hull = [(-.17, .06, .38), (.17, .06, .38), (.22, .1, .38), (.17, .14, .38), (-.17, .14, .38), (-.22, .1, .38)]
    k.poly([(x, y, .32) for x, y, _ in hull], C['red'], (0, 0, -1))
    k.poly([(x, y, .44) for x, y, _ in hull], C['red'], (0, 0, 1))
    k.box(.34, .012, .12, C['wood'], z=.38, y=.13)
    for x in (.3, .42):
        k.beam((x, .04, -.12), (x, .45, -.12), .012, C['wood'])
    k.box(.12, .22, .01, C['straw'], x=.36, z=-.12, y=.2)
    return k


def store():
    """倉庫（ホレウム）：石の長い倉に控え壁、赤い瓦、大きな木の扉に金の帯、手前に壺"""
    k = plinth(Kit())
    k.box(.74, .3, .52, C['stone2'], z=-.06, y=.04)
    for x in (-.37, -.12, .12, .37):
        k.box(.05, .26, .05, C['stone'], x=x, z=.215, y=.04)
    k.box(.2, .23, .02, C['wood'], z=.205, y=.04)
    k.box(.21, .025, .025, C['gold'], z=.21, y=.17)
    k.gable(0, -.06, .32, .42, .34, .17, axis='x', rows=8)
    for i, x in enumerate((.18, .27, .36)):
        k.frus(.025, .045, .07, C['terra'], x=x, z=.34, y=.04, n=6)
        k.frus(.045, .015, .06, C['terra'], x=x, z=.34, y=.11, n=6)
    return k


def well():
    """井戸：丸い石積みと水面、2本の柱に小さな瓦屋根、桶"""
    k = Kit()
    k.frus(.36, .36, .03, C['stone2'], n=12)
    k.cyl(.24, .26, C['stone'], y=.03, n=12)
    k.frus(.27, .27, .04, C['ivory2'], y=.29, n=12)
    k.cyl(.2, .005, C['water'], y=.31, n=12)
    for x in (-.24, .24):
        k.box(.05, .5, .05, C['wood'], x=x, y=.29)
    k.cyl(.025, .5, C['wood3'], y=.62, n=6, axis='x')
    k.gable(0, 0, .22, .32, .79, .13, axis='x', rows=4)
    k.beam((0, .62, 0), (0, .45, 0), .004, C['wood3'])
    k.frus(.04, .05, .07, C['wood2'], y=.38, n=6)
    return k


def tower():
    """スペクラ（見張り塔）：石の台に木の4本脚、物見台に赤い角錐屋根、金の旗"""
    k = Kit()
    k.box(.52, .22, .52, C['stone'])
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.beam((sx * .2, .22, sz * .2), (sx * .17, 1.0, sz * .17), .028, C['wood'])
    for s in (-1, 1):
        k.beam((-.19, .3, s * .19), (.18, .85, s * .18), .012, C['wood3'])
        k.beam((s * .19, .3, -.19), (s * .18, .85, .18), .012, C['wood3'])
    k.box(.56, .05, .56, C['wood2'], y=1.0)
    k.box(.56, .1, .03, C['wood'], z=.265, y=1.05).box(.56, .1, .03, C['wood'], z=-.265, y=1.05)
    k.box(.03, .1, .5, C['wood'], x=.265, y=1.05).box(.03, .1, .5, C['wood'], x=-.265, y=1.05)
    k.frus(.44, 0, .28, C['roof'], y=1.15, n=4, rot=PI / 4)
    k.beam((0, 1.4, 0), (0, 1.52, 0), .01, C['wood3'])
    k.box(.12, .07, .01, C['gold'], x=.06, y=1.44)
    return k


def hideout():
    """スパイの隠れ家：苔むした岩の塚に暗い入口、上に大きな木、金に光る小窓"""
    k = Kit()
    k.frus(.44, .32, .26, C['rock2'], n=7, rot=.3)
    k.frus(.32, .2, .08, C['moss'], y=.26, n=7, rot=.3)
    k.box(.16, .2, .04, C['dark'], z=.36, y=0)
    k.box(.2, .03, .05, C['wood'], z=.36, y=.2)
    for x in (-.09, .09):
        k.box(.03, .2, .05, C['wood'], x=x, z=.36, y=0)
    k.box(.05, .05, .02, C['gold'], x=.2, z=.33, y=.12)
    k.beam((0, .3, -.05), (0, .5, -.05), .035, C['wood3'])
    k.ball(.26, C['leaf2'], y=.62, z=-.05, n=7, m=4, sy=.75)
    k.ball(.12, C['leaf'], x=-.3, y=.12, z=.25, n=6, m=3)
    k.ball(.1, C['leaf'], x=.32, y=.1, z=.22, n=6, m=3)
    return k


def mine():
    """鉱山：岩山に木の枠の坑口、手前へ線路と、鉱石を積んだトロッコ"""
    k = Kit()
    k.frus(.46, .14, .42, C['rock'], z=-.06, n=6, rot=.2)
    k.ball(.14, C['rock2'], x=-.32, y=.1, z=.2, n=5, m=3, sy=.7)
    k.box(.2, .24, .05, C['dark'], z=.28, y=0)
    for x in (-.12, .12):
        k.box(.04, .26, .06, C['wood'], x=x, z=.29, y=0)
    k.box(.3, .045, .07, C['wood'], z=.29, y=.25)
    for x in (-.06, .06):
        k.box(.018, .015, .2, C['grey3'], x=x, z=.38, y=0)
    k.box(.16, .08, .12, C['wood3'], x=.2, z=.38, y=.03)
    for i in range(3):
        k.ball(.035, C['ore'], x=.15 + i * .05, y=.12, z=.38, n=5, m=3)
    return k


def wall():
    """ムールス（城壁）：石を積んだ壁と上の凸凹（胸壁）。左右の端まで届くので、並べるとつながる"""
    k = Kit()
    k.box(1.0, .06, .36, C['stone2'])
    for row in range(2):
        for i in range(4 + row):
            w = .25 if row == 0 else (.125 if i in (0, 4) else .25)
            x0 = -.5 + (i * .25 if row == 0 else (0 if i == 0 else .125 + (i - 1) * .25))
            k.box(w, .18, .3, C['stone'] if (i + row) % 2 == 0 else mul(C['stone'], .92), x=x0 + w / 2, y=.06 + row * .18)
    for i in range(4):
        k.box(.14, .1, .3, C['ivory2'], x=-.375 + i * .25, y=.42)
    return k


def fulmen():
    """フルメン（エネルギー）：丸い石の水盤と、金の輪の台に浮かぶ水色の結晶"""
    k = Kit()
    k.frus(.4, .38, .1, C['stone'], n=10)
    k.cyl(.33, .005, C['aqua'], y=.1, n=10)
    k.frus(.11, .08, .32, C['ivory'], y=.1, n=8)
    k.frus(.12, .12, .03, C['gold'], y=.14, n=8)
    k.frus(.1, .1, .03, C['gold'], y=.4, n=8)
    k.frus(0, .1, .14, C['crystal'], y=.46, n=4)
    k.frus(.1, 0, .2, C['crystal'], y=.6, n=4)
    for a in range(3):
        x, z = .26 * math.cos(a * 2.1 + .4), .26 * math.sin(a * 2.1 + .4)
        k.ball(.05, C['leaf'], x=x, y=.12, z=z, n=5, m=3)
    return k


def onsen():
    """温泉：丸い岩で囲んだ湯と、立ちのぼる湯気、木の札"""
    k = Kit()
    k.frus(.42, .4, .04, C['grey2'], n=12)
    k.cyl(.31, .005, C['aqua'], y=.04, n=12)
    for i in range(9):
        a = i * 2 * PI / 9
        k.ball(.07 + hsh(i) * .03, C['grey'] if i % 2 else C['grey3'], x=.36 * math.cos(a), y=.06, z=.36 * math.sin(a), n=5, m=3, sy=.7)
    for i, (y, r) in enumerate(((.2, .09), (.36, .07), (.5, .05))):
        k.ball(r, C['white'], x=.04 * (i % 2) - .02, y=y, z=-.02, n=5, m=3)
    k.beam((.38, 0, .34), (.38, .22, .34), .012, C['wood'])
    k.box(.12, .07, .01, C['wood2'], x=.38, y=.18, z=.35)
    return k


def barracks():
    """兵舎：石の土台・生成りの壁と柱廊・赤い瓦の切妻屋根・濃紺の破風に金・軍旗（試作で承認済みの形）"""
    k = Kit()
    k.box(.90, .05, .80, C['stone'])
    k.box(.80, .05, .70, C['stone2'], y=.05)
    k.box(.40, .025, .06, C['stone'], z=.41)
    k.box(.62, .33, .40, C['ivory'], z=-.10, y=.10)
    for x in (-.27, -.09, .09, .27):
        k.box(.075, .02, .075, C['ivory2'], x=x, z=.22, y=.10)
        k.cyl(.03, .29, C['col'], x=x, z=.22, y=.12, n=8)
        k.box(.08, .02, .08, C['ivory2'], x=x, z=.22, y=.41)
    k.box(.70, .035, .62, C['ivory2'], z=-.02, y=.43)
    k.box(.70, .025, .62, C['gold'], z=-.02, y=.465)
    k.box(.17, .25, .012, C['gold'], z=.106, y=.10)
    k.box(.13, .22, .02, C['navy'], z=.115, y=.10)
    for s in (-1, 1):
        k.cyl(.075, .015, C['red'], x=s * .3175, y=.27, z=-.10, n=10, axis='x')
        k.cyl(.025, .012, C['gold'], x=s * .33, y=.27, z=-.10, n=6, axis='x')
    y0, hr, w, z0, z1 = .49, .20, .42, -.35, .31
    k.gable(0, (z0 + z1) / 2, w, (z1 - z0) / 2, y0, hr, axis='z', rows=8)
    k.box(.04, .025, z1 - z0 + .01, C['ridge'], z=(z0 + z1) / 2, y=y0 + hr - .012)
    k.poly([(-.30, y0 + .03, z1 + .004), (.30, y0 + .03, z1 + .004), (0, y0 + hr - .045, z1 + .004)], C['navy'], (0, 0, 1))
    k.cyl(.03, .01, C['gold'], x=0, y=y0 + .075, z=z1 + .008, n=8, axis='z')
    fx, fz = .38, .33
    k.cyl(.012, .86, C['wood'], x=fx, z=fz, y=.10, n=6)
    k.box(.20, .015, .015, C['wood'], x=fx, z=fz, y=.83)
    k.box(.16, .21, .01, C['red'], x=fx, z=fz + .012, y=.61)
    k.box(.07, .07, .006, C['gold'], x=fx, z=fz + .02, y=.69)
    k.cyl(.03, .05, C['gold'], x=fx, z=fz, y=.94, n=6)
    return k


ALL = {'hut': hut, 'house': house, 'lumber': lumber, 'quarry': quarry, 'farm': farm, 'fisher': fisher, 'store': store,
       'well': well, 'tower': tower, 'hideout': hideout, 'mine': mine, 'barracks': barracks, 'wall': wall,
       'fulmen': fulmen, 'onsen': onsen}
