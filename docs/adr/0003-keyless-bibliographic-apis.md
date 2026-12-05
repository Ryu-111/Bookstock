# ADR-0003: 書誌はキー不要のAPIを openBD → NDLサーチ → Google Books の順に引く

- ステータス: 承認済み
- 日付: 2026-10-31
- 決定者: ryu

## コンテキスト

静的サイトにAPIキーを置くと、公開されてしまう。国内の紙の本はopenBDの収録が厚い。電子書籍・オーディオブックや洋書は、ISBNがないか、openBDにないことが多い。

## 決定

- ISBN検索: openBD → 国立国会図書館サーチ（OpenSearch）→ Google Books の順に引き、最初に見つかった結果を使う。足りない項目（書影、ページ数）は、後のAPIの結果で補う。
- タイトル検索: NDLサーチとGoogle Books。
- 各リクエストは5秒で打ち切る。すべて失敗したら手入力フォームを出す。
- 応答は境界で検証し、`Book` に変換する。テストは合成fixtureを使い、実APIを呼ばない。
- 楽天ブックスAPIなど、キーを要するAPIは使わない。

## 結果

- NDLサーチがブラウザから直接呼べるか（CORS）は、M1のspikeで確認する。呼べなければ、NDLは外す。
- Google Booksはキーなしだと日次の上限がある。超えたら手入力に回す。

## 追記（2026-10-31、M1）

決定は変えない。実装で分かったことを残す。

- openBD v1は、2023年に提供終了が発表されている。代替APIは収録範囲を変えて提供する方針（[カレントアウェアネス](https://current.ndl.go.jp/car/185804)）。現在の状態は未確認。openBDが失敗・空でもNDLに進むので、止まっても登録は続けられる。
- Google Booksは `Access-Control-Allow-Origin` を返し、ブラウザから呼べる。ただし、キーなしの呼び出しは共有の日次クォータで429になることがある（開発環境で確認）。429は「上限」として表示する。
- NDLサーチのCORSと、openBDの応答は、開発環境のネットワークでは遮断されて確かめられなかった。トップページの検索フォームで、APIごとの成否（成功 / 該当なし / タイムアウト / 通信失敗 / HTTPエラー / 上限）をブラウザで確かめる。
- ISBN検索は、書影とページ数がそろった時点で、残りのAPIを呼ばない。

## 追記（2026-11-01、楽天ブックスAPI）

ユーザーと合意して、キーなしの原則を次のように補う。リポジトリと公開ページには、引き続きキーを置かない。

- ユーザーが設定画面に、自分の楽天ウェブサービスのアプリID（必要ならアクセスキー）を入れた場合だけ、楽天ブックス書籍検索APIを使う。
  - ISBN検索では最初に引き、タイトル検索ではNDL・Googleと並行に引く。
  - 書影・出版日・読み仮名（`titleKana`）を取る。ページ数とNDCはNDLなどで補う。
- 値はそのブラウザの `localStorage` にだけ保存し、JSONの書き出しには含めない。送り先は `https://〜.rakuten.co.jp` に限る（`src/lookup/rakuten.ts`）。
- 2026年にエンドポイントのドメインと認証（`accessKey`）が変わったという報告があるが、開発環境からは公式ドキュメントに届かず未確認。
  - 既定値は `openapi.rakuten.co.jp/services/api/BooksBook/Search/20170404`（2026-11-01更新）。旧URL（`app.rakuten.co.jp/…`）に新形式のIDを送ると `wrong_parameter: specify valid applicationId` になることを、ユーザーのブラウザで確認した。旧URLを保存した設定は新しいURLに読み替える。新URLは複数の開発者の報告による値で、公式ページは開発環境から未確認。
  - 旧URLへのブラウザからの呼び出しはCORSで拒否されず、APIのエラー文が返った（ユーザーのブラウザで確認）。
  - 設定画面でURLを差し替えられる。接続テストは、APIのエラー文をそのまま表示する。

### 追記（2026-11-01、公式ドキュメントの確認）

ユーザーが別のツールで公式ドキュメント（`webservice.rakuten.co.jp/documentation/books-book-search`、公式ブログの移行告知、ヘルプ）を確認した結果に合わせた。

- エンドポイントは `https://openapi.rakuten.co.jp/services/api/BooksBook/Search/20170404` で確定。旧ドメインは2026-05-14に廃止された。
- `applicationId`（クエリ）と `accessKey`（ヘッダーかクエリ）は必須。プリフライトを避けるため、`accessKey` もクエリで送る。
- アプリ登録で「許可するWebサイト」が必須。Referer / Origin の照合方法とCORSの条件は公式文書に記載がない。旧URLへのブラウザからの呼び出しでは、APIのエラー文が返った（CORSで拒否されなかった）。
- JSON（`formatVersion=2`）の配列は小文字の `items`。`Items` / `Item` も受け付ける。
- `outOfStockFlag` の既定値（0）は品切れ・販売終了の本を除くため、`1` を送る。
- 該当なしは404 `not_found` で返るので「該当なし」として扱う。IDやキーの誤りは400 `wrong_parameter`（説明に applicationId / accessKey を含む）として「IDの設定エラー」と表示する。
- 制限は1アプリIDにつき1秒1回。超えると429。
- ページ数は応答に含まれないため、NDLなどで補う（既存の仕組み）。

### 追記（2026-11-01、実機での接続）

- 「許可するWebサイト」が未登録のときは、新しい形式のIDとアクセスキーでも接続テストが失敗した。エラーはドキュメントの `{error, error_description}` の形ではなかった（401か403と推定）。登録すると接続できた（ユーザーのブラウザで確認）。
- これを受けて、楽天の失敗には `HTTP 403` などのステータスと、本文から取り出した説明（想定外の形なら本文の先頭）を表示する。送ったアプリID・アクセスキーは伏せ字にする。`auth` は「IDまたは許可サイトの設定エラー」と表示する。
- 著者での検索を追加した。楽天は `author`、NDLサーチは `creator`、Google Booksは `inauthor:` を使う。

### 追記（2026-11-02、オーディオブックの長さ）

- Audibleには公開APIがない。非公式のカタログAPIはあるが、利用規約上の位置づけとブラウザからの呼び出し（CORS）が不明なので、使わない。
- 代わりに、記録の画面に「Audibleで探す」（`https://www.audible.co.jp/search?keywords=<題名 著者>`）を置き、ユーザーが押したときだけ題名と著者を渡す。
- 長さが分からない本は、ページ数から推定する（1ページ≒1.7分）。統計では「推定」と明示する。

### 追記（2026-11-03）: 分類の補完でのNDLのCORS

- 利用者のブラウザで、分類の補完がNDLサーチに接続できなかった（通信失敗。CORSによる遮断とみている）。
- 分類はまずopenBDのCコード（ONIXの `Subject`、`SubjectSchemeIdentifier` 78）で補い、NDLは届いた環境でだけ使う。
- CコードはNDCではない。内容（下2桁）から近いNDCの類・綱に置き換えて、読書マップに使う。保存するのはCコードそのもの（`Book.ccode`）とする。
- ISBNでの書誌検索の順番（openBD → NDL → Google）は変えない。NDLに届かない場合は、失敗として次のサービスに進む。
- 実際の利用では、openBDからCコードが1冊も取れなかった（151冊中0冊。原因は開発環境から確かめられない）。楽天ブックスを設定している場合は、ISBNで引いた本のジャンル名でも補う。ジャンル名は事実として保存し（`Book.rakutenGenre`）、NDCへの対応は表示のたびにキーワードで行う。
- 楽天とNDLへの問い合わせは2秒に1冊にする（楽天の1秒1回の制限に余裕を持たせる）。

### 追記（2026-11-18）: Audibleの作品をブックマークレットで取り込む

- 個人で使うアプリなので、利用者の了承のもとでAudibleの非公式カタログAPI（`https://api.audible.co.jp/1.0/catalog/products/<ASIN>`）を使う。2026-11-02の追記の「使わない」を改める。
- APIはログインなしで題名・著者・長さ（`runtime_length_min`）・書影・ASINを返す。CORSは `https://www.audible.co.jp` のOriginにだけ `Access-Control-Allow-Origin` を返し、ほかのOrigin（GitHub Pagesなど）には返さない（開発環境から確認）。そのため、Bookstockから直接は呼ばない。
- 代わりにブックマークレットを用意する（設定画面）。Audibleの作品ページ（URLの最後がASIN）で押すと、そのページ上でAPIを呼び、題名・著者・出版社・配信日・長さ・書影をJSON（`v: 1`）にして `#/add?audible=<JSON>` でBookstockを開く。登録画面は形式「オーディオ」、サービス「Audible」、長さを初期値にする。
- 届いたJSONは外部入力として検証する（`src/lookup/audible.ts`）。ASINは英大文字・数字10桁、書影はAmazonの画像サーバーのhttps URLだけ受け付ける。`Book.source` は `audible`。
- 開いたページのURLを登録画面の検索欄に貼り付けても取り込めるようにする（別のブラウザやアプリで開いてしまった場合の逃げ道）。
- 利用者はAndroidのChrome。Chromeはブックマーク一覧から `javascript:` を開いても実行しないので、アドレスバーにブックマーク名を入力して候補から選ぶよう案内する。
- 中継サーバーは置かない（ADR-0001）。Audibleへ送るのはASINだけで、読書記録は送らない。
- 非公式APIなので、仕様が変わると使えなくなる。その場合も手入力で登録できる。

### 追記（Audible検索）

利用者の依頼により、登録画面でAudibleを検索する場合に限り、利用者のRaspberry Piで非公式カタログAPIを中継する。設定画面でTailscale ServeのHTTPS URLを保存した場合、「Audibleで検索」から検索語と検索対象を送る。読書記録は端末に保存する。既存の書誌検索とブックマークレットも利用できる。

中継の `scripts/audible-relay.py` はPython標準ライブラリで動作する。ループバックで待ち受け、`--origin` で指定したBookstockのHTTPSオリジンをCORSで許可する。Tailscale Serveから中継ポートを参照し、利用する端末を同じtailnetに接続する。

```sh
python3 scripts/audible-relay.py --origin https://ryu-111.github.io --port 18782
tailscale serve --bg --https=10443 http://127.0.0.1:18782
```

設定画面には、Serveが表示したURLのオリジン部分（例 `https://pi.example.ts.net:10443`）を入力する。

### 追記（検索元の追加とPi上のBookstock）

タイトル・著者検索にAPIキー不要のOpen Libraryを追加する。既存の書誌検索と並行して呼び、検索時に入力した語だけを送る。Open Libraryの検索結果は作品単位なので、版のISBNや出版日は補わない。

GitHub PagesからPiへの通信をブラウザが許可しない場合は、`--site` で `Bookstock/` ビルドを含む配信用ディレクトリを指定し、`--site-origin` でTailscale ServeのHTTPSオリジンを指定すると、Piの同じオリジンから画面と検索APIを利用できる。Pi版のブラウザ保存領域はGitHub Pages版と別になる。
