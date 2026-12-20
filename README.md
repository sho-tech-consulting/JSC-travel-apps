# 旅程管理システム（Japan Service Company 向け デモ版）

Figma で作った画面（案件一覧カレンダー → 案件詳細）をそのまま Web アプリにしたもの。
**費用ゼロで動く「デモモード」** が標準。

## できること（デモ版）

- 案件一覧：車両ごとのカレンダー、KPI、週／2週間／4週間の切り替え、車種の絞り込み、検索
- バーをドラッグして日付・車両を変更（定員オーバー・重なりはその場で赤く表示して止める／「元に戻す」付き）
- 新規案件の登録（人数に合う車両だけ選べる）
- 案件詳細：日ごとの旅程（開閉式）、予定の並べ替え（ドラッグ）、ルート地図、手配・金額
- 宿泊手配：「ホテルへの連絡」タブで、ホテル名・案件名・連絡状況（未連絡／返事待ち／確定済み）・備考を登録。もう1つのタブで月ごとに泊単位で「未手配／手配中／手配済み」を一覧。ホテルの登録・変更、ホテル別の利用状況
- 配車手配：「バス会社への連絡」タブで、バス会社名・案件名・連絡状況・備考を登録。もう1つのタブで日ごとに車両×運転手・ガイドを表示。運転手の未定・重なりを赤で警告。乗務員の割り当て
- 書類：見積書・運送引受書・運行指示書・宿泊確認書・請求書の状況表と見本表示。作成 → 確認（作成者以外の1名）→ 送付 の順でしか進めない
- 顧客：旅行会社・団体ごとの案件数・人数・金額・未入金と案件の履歴
- AI に相談パネル

## ログイン・社員登録

- 最初にログイン画面が出ます。社員ID（例：JSC-0001）かメールアドレスとパスワードで入ります。
- 「社員登録」から登録すると、社員ID が JSC-0001 から順に自動で振られます。
- デモ版の見本アカウント：JSC-0001 ／ demo1234（玉城）、JSC-0002 ／ demo1234（張）
- パスワードはそのまま保存せず、PBKDF2（SHA-256・10万回）でハッシュ化して保存します。

## 無料版で置き換えているもの

| 本番の想定 | デモ版 |
|---|---|
| 地図サービス（ESRI社の ArcGIS。MCP でつなぐ AI エージェントに組み込む予定） | 実際の道路データから作った SVG 地図（移動・拡大可）。代表案件 1件のみ |
| DeepSeek（`deepseek-flash`） | 見本の回答を流すだけ。「AI 未接続」と表示 |
| D1 データベース | ブラウザ内（localStorage）に保存。メニューから初期状態に戻せる |

## 動かし方

```bash
cd web
npm install
npm run dev      # http://localhost:5173
npm run build    # dist/ を Cloudflare Pages に置けば公開できる
```

## 本番（API あり）にするとき

`api/` に Cloudflare Workers + Hono + D1 の API が入っている（無料枠で動く範囲）。

```bash
cd api
npm install
npx wrangler d1 create tabi-db           # 出てきた database_id を wrangler.jsonc に書く
npm run db:migrate:remote                # テーブル作成とサンプルデータ投入（0004 は見本アカウント。本番では流さない）
npx wrangler secret put SESSION_SECRET   # ログイン状態の署名用。32文字以上のランダムな文字列
npx wrangler secret put DEEPSEEK_API_KEY # AI を使うときだけ（有料）
npm run deploy
```

`wrangler.jsonc` の `ALLOWED_ORIGIN` には画面（Pages）の URL を必ず入れる（ログインの Cookie をそのドメインにだけ送るため）。
社員登録を会社のメールだけに絞るときは、`ALLOWED_EMAIL_DOMAINS` に会社のドメインを入れる（例：`japan-service.co.jp`）。
`/api/health` と `/api/auth/*` 以外の API は、ログインしていないと使えない。

旅程の予定は次の API で追加・変更・削除する（どれも対象1行だけを書き換える）。
- `POST /api/trips/:id/items`：その日の最後に追加（旅行期間の外の日は 404）
- `PUT /api/itinerary-items/:id`：時刻・名前・メモ・地図の印・日を変更
- `DELETE /api/itinerary-items/:id`：削除

宿泊とホテルへの連絡はつながっている（`web/src/lib/hotelSync.ts`）。
- 宿泊にホテルを入れると、「ホテルへの連絡」に未連絡で自動で追加される
- 連絡を「確定済み」にすると、そのホテルの宿泊が「予約済み」になる（外すと「予約中」に戻る）

手配・書類の更新は `PATCH /api/trips/:id/metadata`（渡した項目だけを json_set で1行更新）。
書類の「確認」は作成者以外でないと API が受け付けない。

その後、`web` を `npm run build` でビルドすると、API につながる（`web/.env.production` の `VITE_API_BASE=/`）。
画面からは同じドメインの `/api/*` を呼び、`web/functions/api/[[path]].ts`（Pages Functions）が Workers へ中継する。
画面と API が同じドメインになるので、iPhone の Safari でもログインできる。中継先は Pages の環境変数 `API_ORIGIN` で変えられる。
API キーは Workers の中だけで使い、画面側には置かない。

## 言語（日本語・English・中文）

- 画面右上（ログイン画面も）の地球儀のボタンで切り替える。並びは English・中文・日本語。はじめて開いたときは英語。選んだ言語は次回も残る。
- 画面の文言は日本語のまま書き、`tr('日本語')` で表示する（`web/src/lib/i18n.tsx`）。英語・中国語は `web/src/i18n/en.ts`・`zh.ts` の辞書から引く。
- 保存されているデータ（ホテル名・食事など）は `td()` で表示だけ訳す。英語の画面で直しても、保存するときは元の言葉に戻す（`untd()`）。
- AI に相談は、画面の言語で答える（サーバーに `lang` を渡す）。
- 文言を足したら、`python3 web/test/e2e_i18n.py http://localhost:8788` で訳し漏れがないか確かめる。

## テスト

```bash
# API（npx wrangler dev --port 8787 を動かした状態で）
bash api/test/items.sh
# 宿泊とホテル連絡の連携ルール
cd web && node --experimental-strip-types --test test/hotelSync.test.ts
# 画面の通し確認（Playwright。URL・案件ID・泊数を渡す）
python3 web/test/e2e.py http://localhost:8788 <案件ID> <泊数>
# 新規案件で宿泊を入れて登録 → 宿泊手配に並ぶか
python3 web/test/e2e_newtrip.py http://localhost:8788
```

## フォルダ

- `web/` 画面（React 19 + TypeScript + Vite + Tailwind）
- `api/` API（Workers + Hono + D1、zod で入力チェック）
- `shared/` 画面と API で共通の型・サンプルデータ
- `gen_seed.py` サンプルデータと D1 の初期データを作るスクリプト
