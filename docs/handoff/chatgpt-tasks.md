# ChatGPT（チャッピー）に頼む仕事の一覧

Claude（開発の本流）と同時に進めても衝突しないように、仕事を分けた。
**各仕事のプロンプトは、下の「共通の前置き」＋その仕事の本文をそのまま貼る。**

## いま Claude が触っているので、ChatGPT は触らないファイル
- `game.js` `index.html` `battle-view.js` `battle-flow.js` `models.js`（画面のつなぎ込み T8 の最中）
- `tools/bots.mjs` `supabase/seed_bots.sql`（ボット島 T15 の最中）

## 一覧（上から順に。コードの仕事 C3〜C7 は同じサーバーのファイルを触るので、1つずつ順番に）

| 番号 | 仕事 | 使う ChatGPT | 種類 |
|---|---|---|---|
| C1 | アイコン・キャラ・題字・背景の画像 | ChatGPT（画像） | デザイン（design-inbox/README.md のとおり） |
| C2 | App Store に載せる文章と、プライバシーポリシー・利用規約・サポートのページ | ChatGPT | 文章＋静的HTML |
| C3 | アカウント（島）の削除 | Codex | サーバー |
| C4 | 通報・ブロック・名前のフィルター | Codex | サーバー |
| C5 | 2回目以降のガチャ（サーバーとルール） | Codex | サーバー＋ルール |
| C6 | 通知（プッシュ通知）のサーバー側の下ごしらえ | Codex | サーバー |
| C7 | iPhone アプリの殻（Capacitor）と、Mac なしで組み立てる GitHub Actions | Codex | 設定 |
| C8 | ミネルヴァのセリフ・図鑑の説明文 | ChatGPT | 文章 |
| C9 | イベント・ミッションの仕様書（作るのは後） | ChatGPT | 文書 |

画面（ボタンや入力欄）は Claude が T8 の後でつなぐ。ChatGPT はサーバーとルールと文章まで。

審査の調査（商社の 納品/2026-12-04_appstore準備/調査.md）から決めたこと:
- iPhone アプリは Capacitor で包む。組み立ては GitHub Actions の macOS ランナー（または Codemagic）。
- 審査の 4.2 対策として、絵や3Dのライブラリはアプリに同梱し、ネイティブの機能（プッシュ通知・振動）を入れる。
- 2.1 対策として、アプリ版では「ショップ準備中」を出さない（ボタンごと隠す）。
- 3.1.1 対策として、プロモコードは販売せず、審査メモに「テスト用と配布用のコードで、販売はしない」と書く。

---

## 共通の前置き（毎回いちばん上に貼る）

```
あなたはスマホゲーム「レギオニス・アイランド（INSULA LEGIONIS）」の開発の手伝いです。
リポジトリ: asadzumataketo-cyber/massara-island
土台にするブランチ: claude/battle-chaos-design（ここから新しいブランチ chatgpt/<仕事の番号> を切る。main や claude/ のブランチには直接書かない）

ゲームの中身:
- ブラウザで動く3Dの島づくり＋攻め合いのゲーム。ES modules、three.js r128、ビルドなし。
- ルールは rules.js（建物・素材・兵・隊長・ガチャ・総合力）、戦闘は battle.js（10Hz の整数シミュレーション）。
- サーバーは Supabase の Edge Function（Deno）supabase/functions/island/index.ts。表は isl_ で始まるものだけ使う（isl_players, isl_battles, isl_raids, isl_codes, isl_code_uses）。isl_ 以外の表は別のアプリのものなので絶対に触らない。
- 新しい表は supabase/migrations/ に SQL ファイルとして足す（RLS を有効にし、ポリシーは作らない。サーバーは service role で読み書きする）。
- 通貨は「アウルム」（st.c）。素材は 木 w・石 s・食料 f・鉄 i・エネルギー e。

守ること:
- テストは `npm test`（node --test tests/*.test.js）。ロジックを足したら tests/ にテストを足し、全部通してから終える。
- 画面のファイル（game.js, index.html, battle-view.js, battle-flow.js, models.js）と、tools/bots.mjs, supabase/seed_bots.sql は触らない。
- 本番の Supabase には何もしない（反映は Claude がやる）。
- 本物のお金を扱う機能は作らない。実在のゲームの名前・キャラ・絵をまねしない。
- コードの中のコメントと画面の文言は日本語。
- 終わったら、ブランチを push して、何を変えたか・テスト結果・気になる点を docs/handoff/<仕事の番号>-report.md に書く。
```

---

## C2 App Store の文章と、規約のページ（ChatGPT）

```
次のものを作って、ブランチ chatgpt/C2 の legal/ と docs/store/ に置いてください。

1. docs/store/listing.md（App Store Connect に入れる文章。すべて日本語）
   - アプリ名（30字以内）: 「レギオニス・アイランド」を基本に候補3つ
   - サブタイトル（30字以内）候補3つ
   - プロモーション用テキスト（170字以内）
   - 説明（4000字以内）: 島づくり／兵と隊長／90秒の攻め込み／守りと保護／ランキング。誇大な言葉や他のゲームの名前は使わない
   - キーワード（半角カンマ区切りで100バイト以内）
   - 年齢区分の質問への答えの案（暴力はアニメ調の軽いもの、課金なし、ユーザー同士のチャットなし、島の名前だけが他人に見える）
   - 審査メモ（App Review への説明）: ログインは不要で、起動すると島ができること。プロモコードはテスト・配布用で販売しないこと。ボット島があること。
   - スクリーンショット5枚の構成案（どの画面に、どんな一言を載せるか）
2. legal/privacy.html（プライバシーポリシー）
   - 集める情報: 島の名前、ゲームの進み具合、ログイン用の合言葉（サーバーには一方向に変換した値だけ）、通知を許可した場合は通知用の端末トークン、問い合わせのメール（任意）
   - 集めない情報: 本名、メール（必須ではない）、位置情報、連絡先、広告ID
   - 保存先: Supabase（データの置き場所は書かずに「外部のデータベースサービス」とし、名前は出してよい）
   - 削除: ゲームの設定からいつでも島を削除できる。削除すると戻せない
   - 事業者名・連絡先は [事業者名] [連絡先メール] の空欄のまま残す（お客様が後で入れる）
3. legal/terms.html（利用規約）: 禁止事項（不適切な島の名前、不正、他人のなりすまし）、通報と名前の変更・削除、サービスの変更と終了、免責。事業者名は空欄。
4. legal/support.html（サポート）: よくある質問（データの引き継ぎは合言葉、島の削除のやり方、通報のやり方、不具合の送り方）、連絡先は空欄。
5. 3つの HTML は同じ見た目（濃紺 #14213d 系の背景、金 #c9a227 系の見出し、生成り #f5ecd7 系の文字、スマホで読みやすい1段組み、外部のフォントやスクリプトは読み込まない）。

注意: 法律の専門家ではないので、文末に「公開前に専門家の確認を受けること」と docs/store/listing.md に書き添える。
```

## C3 島の削除（Codex）

```
ブランチ chatgpt/C3 で、プレイヤーが自分の島（アカウント）を削除できるようにしてください（App Store の決まりで必要）。

- サーバー supabase/functions/island/index.ts に action `delete_account { id, secret, confirm }` を足す。
  - 合言葉の確認は他の action と同じ書き方（secret_hash と sha(secret) を比べる）。
  - confirm は島の名前と完全に同じ文字列のときだけ通す（押し間違い防止）。
  - 消すもの: isl_players のその行、その島が attacker または defender の isl_battles と isl_raids、isl_code_uses のその島の行。
  - 他の島の st の中にその島の id が残っていても壊れないこと（例: scout の記録）。壊れる所があれば読む側で無視するように直す。
  - 戦闘中（battle_until が未来）なら消さずに「戦闘が終わってから削除してください」と返す。
- 返事は { ok: true }。
- 削除の手順の要の部分は、テストできる純粋な関数（例 supabase/functions/island/account.js）に切り出し、tests/account.test.js で確かめる（名前の一致、戦闘中の拒否、消す表の一覧）。
- 画面は作らない（Claude が設定画面につなぐ）。呼び出し方を report に書く。
```

## C4 通報・ブロック・名前のフィルター（Codex。C3 の後）

```
ブランチ chatgpt/C4（chatgpt/C3 から切る）で、ユーザーが付ける島の名前に対する安全の仕組みを作ってください（App Store の決まり 1.2 への対応）。

1. 名前のフィルター
   - names.js（ルート、ブラウザとサーバーの両方で読める ES module）に checkName(name) を作る。返り値は { ok, reason }。
   - 長さ（今の cleanName の決まりに合わせる）、制御文字、URL やメールの形、電話番号の形、禁止語（下品・差別・暴力・性的な日本語と英語の語。ひらがな／カタカナ／全角半角／大文字小文字の違いを吸収して比べる）。
   - 禁止語の一覧は names-ng.js に分け、後から足せるようにする。
   - サーバーの join と、名前を変える action（あれば）で checkName を通す。
2. 通報
   - 表 isl_reports（id, reporter, target, reason, note, created_at, handled）。reason は name/cheat/other。
   - action `report { id, secret, target, reason, note }`。同じ相手には1日1回まで。自分は通報できない。
3. ブロック
   - 表 isl_blocks（player, target, created_at、主キーは2つの組）。
   - action `block` と `unblock`、`blocks`（一覧）。
   - ブロックした相手は、対戦の一覧（list）に出さない。ランキングには出してよいが、名前を「（ブロック中）」に置き換えて返す。
4. テスト tests/names.test.js と tests/safety.test.js。
5. 画面は作らない。呼び出し方を report に書く。
```

## C5 2回目以降のガチャ（Codex。C4 の後）

```
ブランチ chatgpt/C5（chatgpt/C4 から切る）で、何度でも引けるガチャのルールとサーバーを作ってください。決まっている仕様:

- 1回の値段: 500アウルム、または 木30・石30・鉄10・食料30。どちらで払うかはプレイヤーが選ぶ（action の pay: 'c' | 'mat'）。
- 中身: 隊長が10%、兵が90%。
  - 隊長: 3人（rules.js の CAPTAINS）から等しい確率。持っていなければ仲間になる。すでに持っていれば、代わりにその隊長の得意な兵が5人。
  - 兵: レギオナリウス・サギッタリウス・ペデスのどれか1種類を1〜3人。
  - 兵が上限（rules.js の兵の上限）を超える分は、1人につき決まったアウルムに換えて返す（換算の値は rules.js に定数で置く。案: 1人 50アウルム）。
- 持っている隊長は st.caps（配列）に入れる。今の st.captain は「出撃に連れて行く隊長」として残す。古い島（st.caps が無い）は migrate で [st.captain] から作る。
- 初回のガチャ（g0 と gacha0）は今のまま無料。
- 乱数はサーバーで決め、結果を st に保存してから返す（引き直し防止）。1分に10回まで。
- rules.js に純粋な関数 gachaRoll(st, rnd, pay) を作り、サーバーの action `gacha { id, secret, pay }` から呼ぶ。返事は { ...view, out: { kind:'captain'|'troops', key, n, refund } }。
- テスト tests/gacha.test.js: 値段が足りない時は失敗、確率がだいたい合う（多数回まわして範囲で確かめる）、重複隊長が兵5人になる、上限超えの換金、古い島の migrate。
- 画面は作らない。
```

## C6 通知のサーバー側（Codex。C5 の後）

```
ブランチ chatgpt/C6（chatgpt/C5 から切る）で、プッシュ通知のサーバー側の下ごしらえをしてください。iPhone アプリ（Capacitor）から使う前提で、鍵がまだ無いので「鍵が無ければ何もしない」作りにする。

- 表 isl_push（player, token, platform 'ios'|'web', created_at, 主キーは token）。
- action `push_register { id, secret, token, platform }` と `push_unregister`。設定 st.notify = { attacked: true, troops: true, shield: true }（action `notify_set` で変えられる）。
- 送る場面: 攻められた（battle_end で守り側に）、保護がもうすぐ切れる・兵の訓練が終わった（これは後で定期実行にするので、送る関数だけ作る）。
- APNs への送信は supabase/functions/island/push.js に分け、環境変数 APNS_KEY_ID, APNS_TEAM_ID, APNS_KEY（p8 の中身）, APNS_TOPIC が無ければ送らずに終わる。送信の失敗で本来の処理（戦闘の精算など）を失敗させない。
- 文言は日本語で短く（例「〇〇に攻め込まれた！ 32%壊された」）。
- テスト: 鍵が無い時に何もしないこと、文言の組み立て、notify の設定で止まること。
```

## C7 iPhone アプリの殻と、Mac なしの組み立て（Codex）

```
ブランチ chatgpt/C7 で、今の Web ゲームを Capacitor で iPhone アプリにする準備をしてください。手元に Mac は無いので、組み立ては GitHub Actions の macOS ランナーで行う。

- package.json に Capacitor（@capacitor/core, @capacitor/cli, @capacitor/ios, @capacitor/push-notifications）を足す。今の npm test が壊れないこと。
- capacitor.config.json: appId は仮に com.example.insulalegionis（後でお客様が決める。README に書く）、appName「レギオニス・アイランド」、webDir は配る用のフォルダ（www/）。
- scripts/build-www.mjs: 公開に必要なファイル（index.html, *.js, assets/, legal/ など。tests/ tools/ docs/ supabase/ は除く）を www/ に写す。three.js は CDN から読んでいるので、アプリでは assets/vendor/ に同じ版を置いて読む形にできるか調べ、できるなら切り替え案を report に書く（画面のファイルは直さない）。
- ios/ プロジェクトを生成してコミットする（npx cap add ios が Linux で動かない部分は、Actions の中で生成する形でもよい）。
- .github/workflows/ios.yml: macOS ランナーで www を作り、cap sync ios、署名なしで xcodebuild（シミュレーター向け）まで通す。署名と TestFlight への送信は、Apple の鍵が入ってから使う別の job として、secrets（APP_STORE_CONNECT_API_KEY 等）が無ければ飛ばす形で書いておく。
- ネイティブの機能を最低2つ入れる: プッシュ通知（C6 とつなぐ）と、攻撃を受けた時などの振動（@capacitor/haptics）。
- Info.plist に ITSAppUsesNonExemptEncryption=false（HTTPS だけなので）。
- 縦画面固定、ステータスバーとノッチの余白、起動画面（assets が届くまでは単色の濃紺）。
- docs/handoff/C7-report.md に、お客様が Apple 側でやること（Developer Program 登録、App ID、証明書、API キー、secrets への登録）を手順で書く。
```

## C8 セリフと図鑑の文章（ChatGPT）

```
次の文章を docs/story/story.md に書いて、ブランチ chatgpt/C8 に置いてください（ゲームの中にそのまま出る文章です）。

1. はじめの案内: 女神ミネルヴァが新しい島の主に語りかける3話。1話3〜5行、1行20字くらいまで。1話目＝島に来た理由、2話目＝島を育てる（建設・素材）、3話目＝神託召喚で隊長を呼ぶ。最後の行は「タップして召喚」につながる言葉。
2. 召喚の結果のひとこと: 隊長3人（ユピテル・トナンス／ネプトゥヌス・アエクオレウス／アッキピテル）が仲間になった時のセリフを各2つ。性格と口調は rules.js の CAPTAINS の「中の人」「得意」「癖」に合わせる。
3. 図鑑の説明: 隊長3人、兵3種（レギオナリウス・サギッタリウス・ペデス）、主な建物15種（rules.js の BD の名前）それぞれ2〜3行。ローマ風の雰囲気で、実在の人物や他のゲームのキャラは出さない。
4. 戦闘中の兵の一言（頭上に出る）を、兵の種類ごとに8つ。10字以内。
```

## C9 イベント・ミッションの仕様書（ChatGPT）

```
docs/spec/events.md に、後で作るイベントとデイリーミッションの仕様書を書いて、ブランチ chatgpt/C9 に置いてください。コードは書かない。

- 大事な条件: iPhone アプリは中身を変えるたびに審査が要るので、イベントの期間・報酬・条件はサーバーの表（例 isl_events）に置き、アプリを出し直さなくても変えられる形にする。
- 入れる案: 期間限定の「蛮族の島」（全員が攻められる共通の強い島）、週末の素材2倍、トロフィーのシーズン（4週間で区切り、順位で報酬）、デイリーミッション（建てる・攻め込む・訓練する など5つ、報酬はアウルムと素材）。
- それぞれ: 遊び方、報酬、表の形（列）、サーバーの action、画面に必要なもの、ずるへの対策。
- 報酬はアウルムと素材だけ（本物のお金は扱わない）。
```

## C10 スマホ用の仕上げ PWA（Codex。C7 と同時に進めてよい）

```
ブランチ chatgpt/C10 で、ブラウザ版をスマホのホーム画面に入れて遊べるようにしてください（iPhone アプリが出るまでの間と、Android 向け）。

- manifest.webmanifest: name「レギオニス・アイランド」、short_name「レギオニス」、display standalone、orientation portrait、背景と theme の色は濃紺 #14213d。アイコンは assets/ui/ にある仮の絵から 192/512 と maskable を作るスクリプト（scripts/icons.mjs）。
- sw.js（サービスワーカー）: 画面のファイルと assets を先に保存し、サーバー（supabase の URL）への通信は保存しない。版の番号を1か所で変えれば古い保存が消える。
- index.html への追記（<link rel="manifest">、apple-touch-icon、meta theme-color、sw の登録）は最小限の行だけにして、どこに何行足すかを report に書く（index.html は Claude が触っている最中なので、ぶつからないよう差分は小さく）。
- 画面を見ていない時は 3D の描画を止める（document.hidden）省電力の関数を power.js に作り、game.js から呼ぶ1行を report に書く（game.js は直さない）。
- テスト: manifest の必須項目、sw の保存リストに tests/ や supabase/ が入っていないこと。
```
