# 低ポリの形を面（多角形）で組み立てる道具。bpy を使わない（Blender の外でも読める）。
# 座標はゲームと同じ（x 右・y 上・z 手前＝正面。1マス＝1）。色は線形の (r, g, b)。
import math


def lin(h):
    """'#rrggbb'（画面の色）を線形の (r, g, b) に（three の convertSRGBToLinear と同じ式）"""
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


# 絵柄の色（Board の濃紺×金×生成り＋今の模型の色）
PAL = {k: lin(v) for k, v in {
    'stone': '#cdbf9c', 'stone2': '#bdae8a', 'ivory': '#f1e6cf', 'col': '#f6efe0', 'ivory2': '#e6d8b8',
    'gold': '#d9b76b', 'navy': '#1f2d52', 'roof': '#b5523b', 'roof2': '#9c4330', 'ridge': '#7f3324',
    'wood': '#7a5233', 'wood2': '#9a6a3e', 'wood3': '#5d3a20', 'red': '#b23a3a', 'straw': '#d6ae5e', 'straw2': '#b98f45',
    'grass': '#6fae45', 'leaf': '#3f9a4f', 'leaf2': '#2f8040', 'grey': '#9a9e9f', 'grey2': '#b9bcbd', 'grey3': '#7d817f',
    'dark': '#1a1c24', 'soil': '#7a5233', 'wheat': '#d9b45a', 'sprout': '#8fcf55', 'water': '#4fb3df', 'aqua': '#8fe3f2',
    'blue': '#2f5d9a', 'blue2': '#244a7c', 'terra': '#c4703f', 'ore': '#e88a3a', 'crystal': '#8ff0ff', 'white': '#f3f6f7',
    'rock': '#8d8a82', 'rock2': '#77746d', 'moss': '#6b9a45'}.items()}


def _sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def _cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def _norm(a):
    l = math.sqrt(a[0] ** 2 + a[1] ** 2 + a[2] ** 2) or 1
    return (a[0] / l, a[1] / l, a[2] / l)


class Kit:
    """面を集める。向きは「外向きの手がかり」と比べて自動でそろえる（裏返しの面を作らない）"""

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
        self.poly([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], col, (0, 1, 0))
        if bottom:
            self.poly([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], col, (0, -1, 0))
        self.poly([(x0, y, z1), (x1, y, z1), (x1, y1, z1), (x0, y1, z1)], col, (0, 0, 1))
        self.poly([(x0, y, z0), (x1, y, z0), (x1, y1, z0), (x0, y1, z0)], col, (0, 0, -1))
        self.poly([(x1, y, z0), (x1, y, z1), (x1, y1, z1), (x1, y1, z0)], col, (1, 0, 0))
        self.poly([(x0, y, z0), (x0, y, z1), (x0, y1, z1), (x0, y1, z0)], col, (-1, 0, 0))
        return self

    def frus(self, r0, r1, h, col, x=0.0, y=0.0, z=0.0, n=8, axis='y', rot=0.0, bottom=None):
        """角錐台（下の半径 r0・上の半径 r1。片方が0なら角錐）。axis='x' / 'z' なら横に寝かせる（中心が (x, y, z)）"""
        def put(u, v, w):
            if axis == 'y':
                return (x + u, y + v, z + w)
            if axis == 'x':
                return (x + v - h / 2, y + u, z + w)
            return (x + u, y + w, z + v - h / 2)
        ang = [rot + 2 * math.pi * i / n for i in range(n)]
        up = {'y': (0, 1, 0), 'x': (1, 0, 0), 'z': (0, 0, 1)}[axis]
        ctr = put(0, h / 2, 0)
        if r1 > 0:
            self.poly([put(r1 * math.cos(a), h, r1 * math.sin(a)) for a in ang], col, up)
        if r0 > 0 and (bottom if bottom is not None else axis != 'y'):
            self.poly([put(r0 * math.cos(a), 0, r0 * math.sin(a)) for a in ang], col, tuple(-c for c in up))
        for i in range(n):
            a, b = ang[i], ang[(i + 1) % n]
            p = [put(r0 * math.cos(a), 0, r0 * math.sin(a)), put(r0 * math.cos(b), 0, r0 * math.sin(b)),
                 put(r1 * math.cos(b), h, r1 * math.sin(b)), put(r1 * math.cos(a), h, r1 * math.sin(a))]
            if r0 == 0:
                p = [p[0], p[2], p[3]]
            elif r1 == 0:
                p = [p[0], p[1], p[2]]
            m = put((math.cos(a) + math.cos(b)) / 2 * (r0 + r1) / 2, h / 2, (math.sin(a) + math.sin(b)) / 2 * (r0 + r1) / 2)
            self.poly(p, col, _sub(m, ctr))
        return self

    def cyl(self, r, h, col, x=0.0, y=0.0, z=0.0, n=8, axis='y', rot=0.0):
        return self.frus(r, r, h, col, x, y, z, n, axis, rot)

    def ball(self, r, col, x=0.0, y=0.0, z=0.0, n=6, m=4, sy=1.0, sx=1.0):
        """低ポリの玉（中心が (x, y, z)）。sy で縦、sx で横に伸ばす"""
        P = lambda i, j: (x + r * sx * math.sin(math.pi * j / m) * math.cos(2 * math.pi * i / n),
                          y + r * sy * math.cos(math.pi * j / m),
                          z + r * sx * math.sin(math.pi * j / m) * math.sin(2 * math.pi * i / n))
        for j in range(m):
            for i in range(n):
                a, b, c, d = P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)
                pts = [a, c, d] if j == 0 else [a, b, c] if j == m - 1 else [a, b, c, d]
                mid = tuple(sum(q[t] for q in pts) / len(pts) for t in range(3))
                self.poly(pts, col, _sub(mid, (x, y, z)))
        return self

    def beam(self, p0, p1, r, col, n=4):
        """2点の間の細い角柱（竿・脚・梁）"""
        ax = _norm(_sub(p1, p0))
        ref = (0, 1, 0) if abs(ax[1]) < .9 else (1, 0, 0)
        u = _norm(_cross(ax, ref)); v = _cross(ax, u)
        ring = lambda p: [tuple(p[t] + r * (math.cos(2 * math.pi * i / n + math.pi / n) * u[t] + math.sin(2 * math.pi * i / n + math.pi / n) * v[t]) for t in range(3)) for i in range(n)]
        A, B = ring(p0), ring(p1)
        for i in range(n):
            j = (i + 1) % n
            mid = tuple((A[i][t] + A[j][t]) / 2 - p0[t] for t in range(3))
            self.poly([A[i], A[j], B[j], B[i]], col, mid)
        self.poly(B, col, ax)
        return self

    def gable(self, cx, cz, hw, hd, y0, hr, axis='z', rows=8, c1=None, c2=None, end=None, eave=None):
        """切妻屋根。棟は axis の向き（'z'：前後、'x'：左右）。hw は棟から軒までの幅、hd は棟の長さの半分。瓦は2色の帯"""
        c1, c2 = c1 or PAL['roof'], c2 or PAL['roof2']
        end, eave = end or PAL['ivory'], eave or PAL['ridge']
        M = (lambda u, y, v: (cx + u, y, cz + v)) if axis == 'z' else (lambda u, y, v: (cx + v, y, cz + u))
        o = (lambda s: (s, 1.6, 0)) if axis == 'z' else (lambda s: (0, 1.6, s))
        for s in (-1, 1):
            for i in range(rows):
                va, vb = -hd + 2 * hd * i / rows, -hd + 2 * hd * (i + 1) / rows
                self.poly([M(s * hw, y0, va), M(s * hw, y0, vb), M(0, y0 + hr, vb), M(0, y0 + hr, va)], c1 if i % 2 == 0 else c2, o(s))
            self.poly([M(s * hw, y0 - .02, -hd), M(s * hw, y0 - .02, hd), M(s * hw, y0, hd), M(s * hw, y0, -hd)], eave,
                      (s, 0, 0) if axis == 'z' else (0, 0, s))
        for t in (-1, 1):
            self.poly([M(-hw, y0, t * hd), M(hw, y0, t * hd), M(0, y0 + hr, t * hd)], end, (0, 0, t) if axis == 'z' else (t, 0, 0))
        self.poly([M(-hw, y0, -hd), M(hw, y0, -hd), M(hw, y0, hd), M(-hw, y0, hd)], PAL['ivory2'], (0, -1, 0))
        return self


def ground_shade(p, c):
    """地面に近いほど少し暗く（models.js の bake と同じ式）"""
    return mul(c, .72 + .28 * min(1, max(0, p[1]) / .3))
