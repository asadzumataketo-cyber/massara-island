# レギオニス・アイランドの3D素材を Blender（bpy）で作り、glb に書き出す。乱数は使わない（何度動かしても同じ物）。
# 使い方は tools/blender/README.md。
#   python tools/blender/make_assets.py
# 出力：assets/models/<建物の種類>.glb（15種。形は buildings.py）と assets/models/terrain-kit.glb（岸の部品。形は terrain.py）
# 座標はゲームと同じ（x 右・y 上・z 手前＝正面。1マス＝1）。Blender の Z 上に直して置き、glTF の Y 上で書き出すと元に戻る。
import sys
from pathlib import Path

sys.dont_write_bytecode = True  # tools/blender/__pycache__ を作らない
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy  # noqa: E402
import bmesh  # noqa: E402
from kit import ground_shade  # noqa: E402
import buildings  # noqa: E402
import terrain  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets' / 'models'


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


def export(obs, path):
    for o in bpy.context.scene.objects:
        o.select_set(o in obs)
    bpy.context.view_layer.objects.active = obs[0]
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format='GLB', use_selection=True,
        export_vertex_color='ACTIVE', export_materials='NONE', export_texcoords=False,
        export_extras=True, export_yup=True, export_apply=False)
    print(f'書き出し {path.relative_to(ROOT)}  {path.stat().st_size} バイト')


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for t, make in buildings.ALL.items():
        ob = to_object(t, make(), ground_shade)
        ob['kind'] = t
        export([ob], OUT / f'{t}.glb')
    export([to_object(n, make()) for n, make in terrain.PARTS.items()], OUT / 'terrain-kit.glb')


if __name__ == '__main__':
    main()
