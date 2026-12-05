# Blender で3D素材を作る（試作）

兵舎（barracks）と島の地形を Blender の Python（bpy）で組み立て、glb に書き出す。乱数は使わないので、何度動かしても同じバイト列になる（2回動かして sha256 が一致することを確かめた）。

## 用意（1回だけ）

Blender を Python のモジュールとして入れる。bpy は PyPI で配布されている（https://pypi.org/project/bpy/ ）。試作では bpy 5.3.0（Python 3.13 用）を使った。427MB ほどある。

```bash
python3 -m venv ~/bpyenv
~/bpyenv/bin/pip install bpy
~/bpyenv/bin/python -c "import bpy; print(bpy.app.version_string)"   # 5.3.0
```

書き出しのたびに「Draco is not available」「MeshOptimizer is not available」と ERROR が2行出るが、圧縮は使っていないので結果には関係しない。

## 作る

```bash
node tools/blender/layout.mjs 660186223          # 島の並び（rules.js の genIsland）を tools/blender/island-660186223.json に書き出す
~/bpyenv/bin/python tools/blender/make_assets.py  # assets/models/barracks.glb と island-<種>.glb を作る
npm test                                          # tests/glb.test.js が大きさ・三角形の数・署名を確かめる
node tools/blender-shots.mjs <出力フォルダ>         # 今の模型と glb を 390×844 で撮って並べる（偽のサーバー。本番にはつながない）
```

## ゲームでの使われ方

- `glb.js`：glb の一覧（`GLB`）と、three を使わない計算（島の署名・glb の読み取り・三角形の持ち主のマス）。
- `assets3d.js`：three r128 の GLTFLoader（`index.html` が https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js を読む）で読み、glb がある物だけ置き換える。GLTFLoader が無い・読めない・島の署名が違う時は null を返し、`models.js` のコード製の模型に戻る。
- 建物は形と材質を全部の複製で共有する（`userData.shared`。`game.js` の drop・ゴーストの約束と同じ）。材質は `models.js` の `BAKED`（頂点の色の Lambert）。
- 島はプレイヤーごとに形（種）が違うので、地形の glb はその種の島にだけ使う。glb の中の署名（`extras.sig`）が今の島と合う時だけ差し替え、タップの判定は今まで通り格子（tileM）で行う。

## 決まりごと

- 座標はゲームと同じ（1マス＝1、陸の上面は y=0、建物の正面は +z）。
- 色は画面の色（#rrggbb）で書き、models.js と同じ式で線形に直して頂点の色に入れる。建物は `bake` と同じ「地面に近いほど少し暗く」を Blender 側で焼き込む。
- 陸のマスの上面はすべて平ら（y=0）。崖・砂浜の坂・池の土手は辺の外側に付けるので、建物を置くマスの形は変わらない。
