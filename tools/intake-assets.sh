#!/usr/bin/env bash
# 届いた絵の ZIP を検品して main の design-inbox/ に置く（AI を使わず毎回同じ手順）。
# 使い方: bash tools/intake-assets.sh <ZIPのパス> [フォルダ名]   例: bash tools/intake-assets.sh ~/A1_props.zip props
set -euo pipefail
ZIP="$1"; ROOT="$(cd "$(dirname "$0")/.." && pwd)"
T="$(mktemp -d)"; W="$(mktemp -d)"
python3 -I - "$ZIP" "$T" <<'PY'
import sys, zipfile, os
z = zipfile.ZipFile(sys.argv[1])
for i in z.infolist():
    p = os.path.normpath(i.filename)
    if p.startswith("..") or os.path.isabs(p): sys.exit("不正なパス: " + i.filename)
z.extractall(sys.argv[2])
PY
SUB="$(cd "$T" && find . -name '*.png' | head -1 | xargs -r dirname | sed 's#^\./##')"
[ -n "$SUB" ] || { echo "PNG がありません"; exit 1; }
DEST="${2:-$(basename "$SUB")}"
echo "== 検品 ($SUB) =="
python3 -I - "$T/$SUB" <<'PY'
import sys, glob, os
from PIL import Image
n = 0; bad = []
for f in sorted(glob.glob(sys.argv[1] + "/*.png")):
    im = Image.open(f); n += 1
    note = ""
    if im.mode != "RGBA" and "water_deep" not in f and "textures" not in f: note = "透明なし"
    print(f"{os.path.basename(f):28s} {im.size[0]}x{im.size[1]} {im.mode} {os.path.getsize(f)//1024}KB {note}")
    if note: bad.append(os.path.basename(f))
print(f"{n} 枚。透明なし: {bad if bad else 'なし'}")
PY
cd "$ROOT"; git fetch -q origin
git worktree add -q --detach "$W" origin/main
mkdir -p "$W/design-inbox/$DEST"; cp "$T/$SUB"/*.png "$W/design-inbox/$DEST/"
cd "$W"; git add "design-inbox/$DEST"
if git diff --cached --quiet; then echo "変更なし"; else
  git -c user.name="asadzumataketo-cyber" -c user.email="asadzumataketo-cyber@users.noreply.github.com" commit -q -m "design-inbox: $DEST の絵を置く"
  git -c push.negotiate=true push -q origin HEAD:main; git log --oneline -1
fi
cd "$ROOT"; git worktree remove --force "$W"; rm -rf "$T"
