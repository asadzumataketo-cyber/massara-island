# レギオニス・アイランドの3D素材を Blender（bpy）で作り、glb に書き出す。乱数は使わない（何度動かしても同じ物）。
# 使い方は tools/blender/README.md。
#   python tools/blender/make_assets.py            … 兵舎と、tools/blender/island-*.json の島をすべて作る
# 出力：assets/models/barracks.glb、assets/models/island-<種>.glb
# 座標はゲームと同じ（x 右・y 上・z 手前＝建物の正面。1マス＝1）。Blender の Z 上に直して置き、glTF の Y 上で書き出すと元に戻る。
# 色は Board の濃紺×金×生成りと、今の模型（models.js の bldModel・paintTiles）の色に合わせる。
import bpy
import bmesh
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets' / 'models'


def lin(h):
    """sRGB の '#rrggbb' を線形の (r, g, b) に（three の convertSRGBToLinear と同じ式）"""
    def f(c):
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(f(int(h[i:i + 2], 16)) for i in (1, 3, 5))


def hsh(i):
    """models.js の hash と同じ（0〜1）"""
    x = math.sin(i * 127.1 + 311.7) * 43758.5453
    return x - math.floor(x)


def mul(c, s):
    return tuple(min(1.0, v * s) for v in c)


class Kit:
    """面（多角形）を集める。向きは「外向きの手がかり」と比べて自動でそろえる（裏返しの面を作らない）"""

    def __init__(self):
        self.faces = []  # (点の列, 点ごとの色)

    def poly(self, pts, col, out):
        n = [0.0, 0.0, 0.0]  # Newell の方法で面の向き
        for i, a in enumerate(pts):
            b = pts[(i + 1) % len(pts)]
            n[0] += (a[1] - b[1]) * (a[2] + b[2])
            n[1] += (a[2] - b[2]) * (a[0] + b[0])
            n[2] += (a[0] - b[0]) * (a[1] + b[1])
        if n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0:
            pts = pts[::-1]
        cols = [col] * len(pts) if isinstance(col[0], float) else col
        self.faces.append((list(pts), cols))
        return self

    def box(self, w, h, d, col, x=0.0, y=0.0, z=0.0, bottom=False):
        """底が y の箱（底の面は見えないので既定では作らない）"""
        x0, x1, z0, z1, y1 = x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + h
        P = lambda a, b, c: (a, b, c)
        self.poly([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], col, (0, 1, 0))
        if bottom:
            self.poly([P(x0, y, z0), P(x1, y, z0), P(x1, y, z1), P(x0, y, z1)], col, (0, -1, 0))
        self.poly([P(x0, y, z1), P(x1, y, z1), P(x1, y1, z1), P(x0, y1, z1)], col, (0, 0, 1))
        self.poly([P(x0, y, z0), P(x1, y, z0), P(x1, y1, z0), P(x0, y1, z0)], col, (0, 0, -1))
        self.poly([P(x1, y, z0), P(x1, y, z1), P(x1, y1, z1), P(x1, y1, z0)], col, (1, 0, 0))
        self.poly([P(x0, y, z0), P(x0, y, z1), P(x0, y1, z1), P(x0, y1, z0)], col, (-1, 0, 0))
        return self

    def cyl(self, r, h, col, x=0.0, y=0.0, z=0.0, n=8, axis='y'):
        """角柱（n 角）。axis='x' / 'z' なら横に寝かせる（中心が (x, y, z)）"""
        def put(u, v, w):  # 柱の向きの座標 (横, 高さ, 横) を置く場所へ
            if axis == 'y':
                return (x + u, y + v, z + w)
            if axis == 'x':
                return (x + v - h / 2, y + u, z + w)
            return (x + u, y + w, z + v - h / 2)
        ring = [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n)) for i in range(n)]
        up = {'y': (0, 1, 0), 'x': (1, 0, 0), 'z': (0, 0, 1)}[axis]
        self.poly([put(a, h, b) for a, b in ring], col, up)
        if axis != 'y':
            self.poly([put(a, 0, b) for a, b in ring], col, tuple(-c for c in up))
        for i in range(n):
            (a, b), (c, d) = ring[i], ring[(i + 1) % n]
            mid = put((a + c) / 2, h / 2, (b + d) / 2)
            ctr = put(0, h / 2, 0)
            self.poly([put(a, 0, b), put(c, 0, d), put(c, h, d), put(a, h, b)], col, tuple(m - q for m, q in zip(mid, ctr)))
        return self


def to_object(name, kit, shade=None):
    """Kit の面から Blender の物体を作る。色は面の角ごと（CORNER）の線形の色。面は平ら（角の立ったローポリ）"""
    bm = bmesh.new()
    layer = bm.loops.layers.float_color.new('Col')
    for pts, cols in kit.faces:
        vs = [bm.verts.new((p[0], -p[2], p[1])) for p in pts]  # ゲームの (x, y, z) → Blender の (x, -z, y)
        f = bm.faces.new(vs)
        f.smooth = False
        for lp, p, c in zip(f.loops, pts, cols):
            c = shade(p, c) if shade else c
            lp[layer] = (c[0], c[1], c[2], 1.0)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)  # 同じ位置の点はまとめる（色は角ごとなので崩れない）
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.color_attributes.active_color = me.color_attributes['Col']
    me.color_attributes.render_color_index = 0
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def export(ob, path):
    for o in bpy.context.scene.objects:
        o.select_set(o == ob)
    bpy.context.view_layer.objects.active = ob
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format='GLB', use_selection=True,
        export_vertex_color='ACTIVE', export_materials='NONE', export_texcoords=False,
        export_extras=True, export_yup=True, export_apply=False)
    print(f'書き出し {path.relative_to(ROOT)}  {path.stat().st_size} バイト')


# ---------------- 兵舎（barracks）：石の土台・生成りの壁と柱廊・赤い瓦の切妻屋根・濃紺の破風に金・軍旗 ----------------
C = {k: lin(v) for k, v in {
    'stone': '#cdbf9c', 'stone2': '#bdae8a', 'ivory': '#f1e6cf', 'col': '#f6efe0', 'ivory2': '#e6d8b8',
    'gold': '#d9b76b', 'navy': '#1f2d52', 'roof': '#b5523b', 'roof2': '#9c4330', 'ridge': '#7f3324',
    'wood': '#7a5233', 'red': '#b23a3a'}.items()}


def barracks():
    k = Kit()
    # 石の土台（2段）と正面の石段
    k.box(.90, .05, .80, C['stone'])
    k.box(.80, .05, .70, C['stone2'], y=.05)
    k.box(.40, .025, .06, C['stone'], z=.41)
    # 本体の壁（奥）と、正面の柱廊の4本の柱（台・柱・柱頭）
    k.box(.62, .33, .40, C['ivory'], z=-.10, y=.10)
    for x in (-.27, -.09, .09, .27):
        k.box(.075, .02, .075, C['ivory2'], x=x, z=.22, y=.10)
        k.cyl(.03, .29, C['col'], x=x, z=.22, y=.12, n=8)
        k.box(.08, .02, .08, C['ivory2'], x=x, z=.22, y=.41)
    # 梁（生成り）と金の帯
    k.box(.70, .035, .62, C['ivory2'], z=-.02, y=.43)
    k.box(.70, .025, .62, C['gold'], z=-.02, y=.465)
    # 扉（濃紺に金の枠）
    k.box(.17, .25, .012, C['gold'], z=.106, y=.10)
    k.box(.13, .22, .02, C['navy'], z=.115, y=.10)
    # 左右の壁の丸い盾（赤に金の突起）
    for s in (-1, 1):
        k.cyl(.075, .015, C['red'], x=s * .3175, y=.27, z=-.10, n=10, axis='x')
        k.cyl(.025, .012, C['gold'], x=s * .33, y=.27, z=-.10, n=6, axis='x')
    # 切妻屋根：棟は前後に通し、正面に破風。瓦は斜面を前後に帯で塗り分ける（丸瓦の列に見せる）
    y0, hr, w, z0, z1 = .49, .20, .42, -.35, .31
    rows = 8
    for s in (-1, 1):
        for i in range(rows):
            za, zb = z0 + (z1 - z0) * i / rows, z0 + (z1 - z0) * (i + 1) / rows
            k.poly([(s * w, y0, za), (s * w, y0, zb), (0, y0 + hr, zb), (0, y0 + hr, za)],
                   C['roof'] if i % 2 == 0 else C['roof2'], (s, 1.6, 0))
        k.poly([(s * w, y0 - .025, z0), (s * w, y0 - .025, z1), (s * w, y0, z1), (s * w, y0, z0)], C['ridge'], (s, 0, 0))  # 軒先
    k.box(.04, .025, z1 - z0 + .01, C['ridge'], z=(z0 + z1) / 2, y=y0 + hr - .012)  # 棟
    for zz, o in ((z1, 1), (z0, -1)):  # 破風（生成りの三角、正面だけ濃紺の内側と金の円）
        k.poly([(-w, y0, zz), (w, y0, zz), (0, y0 + hr, zz)], C['ivory'], (0, 0, o))
    k.poly([(-.30, y0 + .03, z1 + .004), (.30, y0 + .03, z1 + .004), (0, y0 + hr - .045, z1 + .004)], C['navy'], (0, 0, 1))
    k.cyl(.03, .01, C['gold'], x=0, y=y0 + .075, z=z1 + .008, n=8, axis='z')
    k.poly([(-w, y0, z0), (w, y0, z0), (w, y0, z1), (-w, y0, z1)], C['ivory2'], (0, -1, 0))  # 軒裏
    # 軍旗（右前の角）：木の竿・横木・赤い旗に金の印・金の頂
    fx, fz = .38, .33
    k.cyl(.012, .86, C['wood'], x=fx, z=fz, y=.10, n=6)
    k.box(.20, .015, .015, C['wood'], x=fx, z=fz, y=.83)
    k.box(.16, .21, .01, C['red'], x=fx, z=fz + .012, y=.61)
    k.box(.07, .07, .006, C['gold'], x=fx, z=fz + .02, y=.69)
    k.cyl(.03, .05, C['gold'], x=fx, z=fz, y=.94, n=6)

    def shade(p, c):  # 地面に近いほど少し暗く（models.js の bake と同じ式）
        return mul(c, .72 + .28 * min(1, max(0, p[1]) / .3))
    ob = to_object('barracks', k, shade)
    ob['kind'] = 'barracks'
    return ob


# ---------------- 島の地形：格子 N×N。陸は y=0 で平ら（建物を置くマス）。岸は砂浜の坂か岩の崖。池は少し低い ----------------
def island(layout):
    T, N, C0, seed = layout['T'], layout['N'], layout['C0'], layout['seed']
    land = lambda t: t not in ('sea', 'water')
    at = lambda x, z: T[z * N + x] if 0 <= x < N and 0 <= z < N else 'sea'
    G = {k: lin(v) for k, v in {
        'g1': '#74b84c', 'g2': '#70b349', 'sand': '#efd9a0', 'wet': '#d6bd85', 'rock': '#a7ad86', 'pond': '#4fb3df',
        'lip': '#5c9a3c', 's1': '#b9ae96', 's2': '#a29884', 's3': '#8f8676', 'bank': '#d9c48a'}.items()}
    DIRS = ((1, 0), (-1, 0), (0, 1), (0, -1))
    # 崖か砂浜か：岸の向き（島の中心からの角度）でゆるく塗り分け、ひと続きの崖と浜にする
    cliff = lambda mx, mz: math.sin(math.atan2(mz, mx) * 3 + 1.3 + (seed % 7)) > .15
    k = Kit()
    for z in range(N):
        for x in range(N):
            t = at(x, z)
            if t == 'sea':
                continue
            cx, cz = x - C0, z - C0
            if t == 'water':  # 池：周りより少し低い水面
                k.poly([(cx - .5, -.16, cz - .5), (cx + .5, -.16, cz - .5), (cx + .5, -.16, cz + .5), (cx - .5, -.16, cz + .5)], G['pond'], (0, 1, 0))
                continue
            sea_edges = [(dx, dz) for dx, dz in DIRS if at(x + dx, z + dz) == 'sea']
            beach = [e for e in sea_edges if not cliff(cx + e[0] * .5, cz + e[1] * .5)]
            c = G['sand'] if beach else (G['g1'] if (x + z) % 2 else G['g2'])
            if t in ('rock', 'ore'):
                c = G['rock']
            c = mul(c, .94 + hsh((z * N + x) * 7.3) * .1)  # 1マスずつ少し揺らす（paintTiles と同じ）
            k.poly([(cx - .5, 0, cz - .5), (cx + .5, 0, cz - .5), (cx + .5, 0, cz + .5), (cx - .5, 0, cz + .5)], c, (0, 1, 0))
            for dx, dz in DIRS:
                nt = at(x + dx, z + dz)
                if land(nt):
                    continue
                # この辺の両端（a, b）と外向き（dx, dz）
                tx, tz = -dz, dx
                ex, ez = cx + dx * .5, cz + dz * .5
                a = (ex - tx * .5, ez - tz * .5)
                b = (ex + tx * .5, ez + tz * .5)
                o = (dx, 0, dz)
                if nt == 'water':  # 池の岸：小さな土手
                    k.poly([(a[0], 0, a[1]), (b[0], 0, b[1]), (b[0], -.16, b[1]), (a[0], -.16, a[1])], G['bank'], o)
                elif (dx, dz) in beach:  # 砂浜：外へ下る坂（上は乾いた砂、下は濡れた砂）
                    W, D = .45, -.55
                    A = lambda p, f: (p[0] + dx * W * f, D * f, p[1] + dz * W * f)
                    k.poly([A(a, 0), A(b, 0), A(b, .5), A(a, .5)], G['sand'], (dx, 1, dz))
                    k.poly([A(a, .5), A(b, .5), A(b, 1), A(a, 1)], G['wet'], (dx, 1, dz))
                    for p, s in ((a, -1), (b, 1)):  # 坂の端のふた（隣が崖でも隙間を見せない）
                        k.poly([(p[0], 0, p[1]), A(p, 1), (p[0], D, p[1])], G['wet'], (tx * s, 0, tz * s))
                else:  # 岩の崖：縁に草、下は石。辺の真ん中だけ少し外へふくらませて岩らしく
                    def mid(y):  # 辺の真ん中の点。縁（y >= -.06）はまっすぐ、その下はふくらむ
                        u = 0 if y >= -.06 else .03 + hsh(ex * 17.0 + ez * 29.0 + y * 5) * .06
                        return (ex + dx * u, y, ez + dz * u)
                    ys = [0, -.06, -.45, -1.0]
                    for r in range(3):
                        ya, yb = ys[r], ys[r + 1]
                        for half, p in enumerate((a, b)):
                            col = G['lip'] if r == 0 else mul(G['s1' if r == 1 else 's2'], .9 + hsh(ex * 13 + ez * 7 + r + half) * .2)
                            k.poly([(p[0], ya, p[1]), mid(ya), mid(yb), (p[0], yb, p[1])], col, o)
    ob = to_object(f'island-{seed}', k)
    ob['sig'] = layout['sig']
    ob['seed'] = seed
    return ob


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    export(barracks(), OUT / 'barracks.glb')
    for f in sorted((ROOT / 'tools' / 'blender').glob('island-*.json')):
        layout = json.loads(f.read_text())
        export(island(layout), OUT / f"island-{layout['seed']}.glb")


if __name__ == '__main__':
    main()
