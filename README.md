# connpass-rss

connpass API v2 から **都道府県別の新着イベント RSS** を作り、GitHub Pages で配信します。
GitHub Actions が 3 時間ごとに connpass の新着イベントを取得し、開催地の都道府県ごとに RSS 2.0 フィードを再生成します。

- 一覧ページ: https://niwanowa.github.io/connpass-rss/

## フィード一覧

| フィード | URL |
| --- | --- |
| 全国 (すべての新着イベント) | `https://niwanowa.github.io/connpass-rss/feeds/all.xml` |
| オンライン開催 | `https://niwanowa.github.io/connpass-rss/feeds/online.xml` |
| 都道府県別 (47) | `https://niwanowa.github.io/connpass-rss/feeds/<slug>.xml` |

都道府県の slug (ローマ字表記) は次のとおりです。

| 地方 | 都道府県 (slug) |
| --- | --- |
| 北海道・東北 | 北海道 `hokkaido` / 青森県 `aomori` / 岩手県 `iwate` / 宮城県 `miyagi` / 秋田県 `akita` / 山形県 `yamagata` / 福島県 `fukushima` |
| 関東 | 茨城県 `ibaraki` / 栃木県 `tochigi` / 群馬県 `gunma` / 埼玉県 `saitama` / 千葉県 `chiba` / 東京都 `tokyo` / 神奈川県 `kanagawa` |
| 中部 | 新潟県 `niigata` / 富山県 `toyama` / 石川県 `ishikawa` / 福井県 `fukui` / 山梨県 `yamanashi` / 長野県 `nagano` / 岐阜県 `gifu` / 静岡県 `shizuoka` / 愛知県 `aichi` |
| 近畿 | 三重県 `mie` / 滋賀県 `shiga` / 京都府 `kyoto` / 大阪府 `osaka` / 兵庫県 `hyogo` / 奈良県 `nara` / 和歌山県 `wakayama` |
| 中国 | 鳥取県 `tottori` / 島根県 `shimane` / 岡山県 `okayama` / 広島県 `hiroshima` / 山口県 `yamaguchi` |
| 四国 | 徳島県 `tokushima` / 香川県 `kagawa` / 愛媛県 `ehime` / 高知県 `kochi` |
| 九州・沖縄 | 福岡県 `fukuoka` / 佐賀県 `saga` / 長崎県 `nagasaki` / 熊本県 `kumamoto` / 大分県 `oita` / 宮崎県 `miyazaki` / 鹿児島県 `kagoshima` / 沖縄県 `okinawa` |

例: 東京都 → `https://niwanowa.github.io/connpass-rss/feeds/tokyo.xml`

### フィードの中身

- `title`: イベント名
- `link` / `guid` (isPermaLink): connpass のイベント URL
- `pubDate`: イベントが公開された日時 (`published_at`。無ければ `updated_at`)
- `category`: 判定した都道府県名、オンラインなら「オンライン」
- `description`: キャッチコピー、開催日時 (日本時間)、開催地、会場名、住所、参加者数 / 定員、グループ名、説明文の冒頭 200 文字
- 新しい順に、都道府県・オンラインは最大 100 件、全国は最大 300 件。公開から 30 日以内のイベントを載せます。

## 都道府県の判定方法

API を都道府県ごとに呼ぶとリクエスト数が足りないため、**全国の新着イベントをまとめて取得し、手元で住所から都道府県を判定**しています (`src/assign.js`)。

1. 住所 (`address`) を NFKC 正規化 (全角英数字・全角スペースを半角に) し、先頭の郵便番号・「日本」「Japan」を取り除く
2. 住所が **都道府県名 (東京都・京都府・北海道…) で始まる** → その都道府県
3. 住所が **略称 (「東京 渋谷」「大阪市北区」) や、都道府県名を省いた主要な市区名 (「渋谷区…」「横浜市…」「札幌市…」) で始まる** → 対応する都道府県
   - 市区名は 政令指定都市・東京 23 区・主要な市のうち **全国で名前が一意なもの** だけを使います。中央区・港区・北区・府中市のように複数の都道府県にある名前では判定しません
   - 略称は直後が空白・区切り記号・「市」のときだけ一致とします (大阪市「福島区」を福島県、仙台市「宮城野区」を宮城県と誤判定しないため)
4. 住所の途中に都道府県名がある → **最も手前に現れたもの** (「東京都府中市」は「京都府」を含みますが東京都になります。建物名・大学名に含まれる別の都道府県名より前の住所部分が優先されます)
5. 英語表記の住所 (`Shibuya-ku, Tokyo`) → 単語単位で一致した都道府県 (Sagamihara を Saga、Narashino を Nara と誤判定しない)
6. 住所で判定できなければ会場名 (`place`) で同じ判定を行う

オンライン判定:

- 住所と会場名が **両方とも空**、または「オンライン」「Online」「Zoom」「YouTube」「Discord」「Teams」「Google Meet」「ウェビナー」などを含む → オンライン
- 都道府県も判定でき、オンラインの語も含む場合 (ハイブリッド開催) → **その都道府県のフィードとオンラインのフィードの両方** に載ります
- どちらにも当てはまらない (海外開催、「未定」など) → **全国フィードのみ** に載ります (エラーにはしません)

緯度経度 (`lat` / `lon`) は判定に使っていません。県境付近で誤判定しやすく、住所が無いのに座標だけあるイベントはほとんど無いためです。

## connpass API の制限とリクエスト数

無料プランの API キーには次の制限があります ([connpass API について](https://help.connpass.com/api/))。

- **12 秒に 1 リクエスト**
- **1 日 100 リクエストまで** (キー単位)

このリポジトリでは次のように制限内に収めています (`src/connpass.js`)。

| 項目 | 設定 |
| --- | --- |
| 取得方法 | `GET /api/v2/events/?order=3&count=100&start=…` (新着順・1 ページ 100 件)。都道府県ごとには呼ばない |
| 1 回の実行 | **最大 3 リクエスト** (コード側で上限を固定)。前回までに取得済みのイベントが現れたページ、または 100 件未満のページで打ち切るので、通常は 1〜2 リクエスト |
| リクエスト間隔 | 12.5 秒以上空ける |
| スケジュール | 3 時間ごと (`17 */3 * * *` UTC) = 1 日 8 回 |
| 1 日の最大 | 8 回 × 3 = **24 リクエスト** (手動実行の余裕が 76 リクエスト ≒ 25 回分) |
| 同時実行 | `concurrency` で直列化 (並行実行で間隔制限を破らない) |

エラー時の動作:

- **429 を含むすべてのエラー (4xx/5xx・タイムアウト・不正なレスポンス) でリトライしません**。その時点で取得を止めます
- 1 ページ以上取得できていれば、取得できた分だけで更新します
- 1 ページも取得できなかった場合は、状態もサイトも更新せず **デプロイ自体を行いません** (前回公開したフィードがそのまま残ります。ワークフローには警告が出ます)
- 状態が空で取得件数も 0 の場合や、状態ファイルが壊れている場合は失敗として終了し、空のフィードを公開しません

## 状態の持ち方 (なぜ `data` ブランチか)

各実行で取れるのは新着の一部だけなので、取得済みイベントを `state.json` に蓄積し、そこからフィードを作っています。`state.json` は **このリポジトリの `data` ブランチ (main とは独立した orphan ブランチ) にコミット** して実行間で持ち回ります。

- 公開済み Pages から前回の状態を取り戻す方式は、Pages の取得に一時的に失敗したときに「空の状態から作り直して、少ない件数のフィードで上書き公開」してしまう危険があります。`data` ブランチなら git の操作に失敗した時点でジョブが止まります (ブランチが「存在しない」のと「確認に失敗した」のを区別しています)
- `actions/cache` は 7 日間使われないと消え、容量制限で追い出されることもあるため使いません
- コミット履歴が残るので、フィードの中身がおかしいときに過去の状態を確認・巻き戻しできます
- main の履歴を汚しません。保持するのは公開 30 日以内・最大 5000 件で、フィード生成に必要な項目と説明文の冒頭だけです (API キーは含みません)

初回実行時に `data` ブランチが無ければ自動で作成します。

## セットアップ

1. **API キーを登録する**: リポジトリの Settings → Secrets and variables → Actions で、シークレット `CONNPASS_API_KEY` に connpass の API キーを登録する
2. **GitHub Pages を有効にする**: Settings → Pages → Build and deployment の Source を **GitHub Actions** にする
3. Actions タブで `Update feeds` ワークフローを **Run workflow** から手動実行するか、次のスケジュール実行を待つ
   - Pages が有効になっていないと、API を呼ぶ前の `Configure Pages` ステップで失敗します (リクエストは消費しません)
   - `data` ブランチへ push するため、ワークフローに `contents: write` 権限を付けています。`data` ブランチに保護ルールを設定する場合は github-actions からの push を許可してください

### API キーの扱い

- キーは `Generate feeds` ステップの環境変数にだけ渡し、`X-API-Key` ヘッダーでのみ送ります (URL には載せません)
- ログ・エラーメッセージ・状態ファイル・公開サイトにキーを出力しません。ネットワークエラー時も例外オブジェクトをそのまま出さず、種類 (timeout / ECONNRESET など) だけを出力します。念のためメッセージ中のキー文字列は伏字にします
- リダイレクトは追従しません (リダイレクト先の別ホストにヘッダーが送られるのを防ぐため)
- PR の CI (`.github/workflows/ci.yml`) にはシークレットを渡さず、API にもアクセスしません

## 開発

Node.js 22 以上。依存パッケージはありません。

```sh
npm test               # テスト (フィクスチャのみ。API にはアクセスしない)
npm run build:fixture  # test/fixtures/events-page1.json から _site/ を生成して確認
```

`npm run build:fixture` の後、`_site/` を適当な静的サーバー (`python -m http.server -d _site 8000` など) で開くと一覧ページとフィードを確認できます。

本番と同じ実行 (API にアクセスします。1 日の上限を共有している点に注意):

```sh
CONNPASS_API_KEY=... node src/main.js --state .local/state.json --out _site
```

| ファイル | 内容 |
| --- | --- |
| `src/connpass.js` | API クライアント (間隔制御・ページング打ち切り・エラー処理) |
| `src/assign.js` / `src/prefectures.js` | 都道府県・オンラインの判定、都道府県マスタ |
| `src/state.js` | 状態の読み書き・マージ・保持期間 |
| `src/rss.js` / `src/site.js` | RSS 2.0 と一覧ページの生成 |
| `src/main.js` | エントリーポイント |
| `.github/workflows/update-feeds.yml` | 定期実行と Pages へのデプロイ |
| `.github/workflows/ci.yml` | PR / main への push でテスト |

データは [connpass](https://connpass.com/) の API を利用しています。
