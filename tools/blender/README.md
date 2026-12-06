# Blender で3D素材を作る

建物15種（rules.js の BD の全種）と、島の岸の部品を Blender の Python（bpy）で組み立て、glb に書き出す。乱数は使わないので、何度動かしても同じバイト列になる（作り直して sha256 が一致することを確かめた）。

## 用意（1回だけ）

Blender を Python のモジュールとして入れる。bpy は PyPI で配布されている（https://pypi.org/project/bpy/ ）。ここでは bpy 5.3.0（Python 3.13 用）を使った。427MB ほどある。

```bash
python3 -m venv ~/bpyenv
~/bpyenv/bin/pip install bpy
~/bpyenv/bin/python -c "import bpy; print(bpy.app.version_string)"   # 5.3.0
```

書き出しのたびに「Draco is not available」「MeshOptimizer is not available」と ERROR が2行出るが、圧縮は使っていないので結果には関係しない。

## 作る

```bash
~/bpyenv/bin/python tools/blender/make_assets.py  # assets/models/<建物>.glb（15個）と terrain-kit.glb を作る
npm test                                          # tests/glb.test.js：大きさ・三角形の数・部品の名前・島の組み立ての決まり
node tools/blender-shots.mjs <出力フォルダ>         # 今の模型と glb を 390×844 で撮って並べ、タップと絵の更新も確かめる（偽のサーバー）
```

## ファイル

- `kit.py`：面で低ポリの形を組む道具（箱・角錐台・玉・梁・切妻屋根）と色。bpy を使わない。
- `buildings.py`：建物15種の形。どれも1マスに収まり、底は y=0、正面は +z。
- `terrain.py`：岸の部品（岩の崖の辺3種・崖の角・砂浜の坂・浜の角・浜の端のふた2種・池の土手）。「マス (0, 0) の手前（+z）の辺」向きに作る。
- `make_assets.py`：上の形を Blender の物体にして glb に書き出す（bpy）。

## ゲームでの使われ方

- `glb.js`：glb の一覧（`GLB`）と three を使わない計算。島の組み立て（`assembleIsland`）は、島の格子から「どのマスのどの向きにどの部品を置くか」を決める。どの島（種）でも同じ部品で組み立てる。崖か浜かは、島の中心からの向きと陸のマスの数で決める（種を持たない戦闘画面の島でも同じになる）。
- `assets3d.js`：three r128 の GLTFLoader（`index.html` が https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js を読む）で読み、glb がある物だけ置き換える。GLTFLoader が無い・読めない時は null を返し、`models.js` のコード製の模型と格子に戻る。
- 建物は形と材質を全部の複製で共有する（`userData.shared`。`game.js` の drop・ゴーストの約束と同じ）。材質は `models.js` の `BAKED`（頂点の色の Lambert）。
- 地形は、陸のマスの上面（y=0 で平ら）と部品を1つの Mesh にまとめる。タップの判定は今まで通り格子（ホームは tileM・戦闘は tiles。隠すだけ）で行う。霧の外の暗さは三角形ごとの持ち主のマスで塗る。
- 浅瀬は今まで通り海の描き方（`models.js` の makeSea と `gfx.js` の shoreField）が受け持つ。海の面は不透明なので、水の下の部品は作っていない。

## 決まりごと

- 座標はゲームと同じ（1マス＝1、陸の上面は y=0）。
- 色は画面の色（#rrggbb）で書き、models.js と同じ式で線形に直して頂点の色に入れる。建物は `bake` と同じ「地面に近いほど少し暗く」を Blender 側で焼き込む。
- 崖・砂浜の坂・池の土手は辺の外側に付けるので、建物を置くマスの形は変わらない。
