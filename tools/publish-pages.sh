#!/usr/bin/env bash
# 公開（gh-pages）を1コマンドで行う。AI を使わず、同じ手順を毎回同じに。
# 使い方: bash tools/publish-pages.sh            （npm test → 組み立て → push → 公開ページの確認）
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${PUB_DIR:-/tmp/massara-pub}"
SITE="https://asadzumataketo-cyber.github.io/massara-island"
cd "$ROOT"
npm test 2>&1 | grep -E "^# (pass|fail)" | tee /dev/stderr | grep -q "^# fail 0" || { echo "テストが通らないので公開しません"; exit 1; }
if [ ! -d "$WORK/.git" ]; then
  git clone -q --branch gh-pages --single-branch "$(git remote get-url origin)" "$WORK"
fi
cd "$WORK"; git fetch -q origin gh-pages; git reset -q --hard origin/gh-pages
# 公開に必要な物だけ：index.html、import されている js すべて、assets/
find . -maxdepth 1 -type f \( -name '*.js' -o -name 'index.html' \) -delete
rm -rf assets preview
cp "$ROOT/index.html" .
for f in $(grep -ho "from '\./[a-z0-9-]*\.js'" "$ROOT"/*.js | sed "s/from '\.\///; s/'//" | sort -u) game.js; do cp "$ROOT/$f" .; done
cp -r "$ROOT/assets" assets
touch .nojekyll
git add -A
if git diff --cached --quiet; then echo "変更なし"; else
  git -c user.name="asadzumataketo-cyber" -c user.email="asadzumataketo-cyber@users.noreply.github.com" commit -q -m "公開：$(git -C "$ROOT" log -1 --format=%h)"
  git -c push.negotiate=true push -q origin HEAD:gh-pages
fi
for i in $(seq 1 40); do c=$(curl -s -o /dev/null -w "%{http_code}" "$SITE/index.html?t=$RANDOM"); [ "$c" = 200 ] && break; sleep 3; done
echo "公開ページ: $c ($SITE/)"
