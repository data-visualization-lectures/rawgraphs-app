# RawGraphs


## 本レポジトリでの改善点

- 日本語化対応 (Localization)...UIや説明文、エラーメッセージに至るまで包括的な日本語化
- UI/UXの改善・調整 (UI/UX Improvements)...ワークフローをスムーズにするための微調整
- 機能・保守面の強化 (Technical & Maintenance)...ライブラリの修正や更新


## 本レポジトリでの独自機能

- プロジェクトファイルのクラウド保存および呼び出し




## インストール＆ビルド方法

### 依存関係を入れる
yarn install

### ローカルビルド方法

export NODE_OPTIONS=--openssl-legacy-provider
yarn build

### ローカルで確認

ビルドしたのち

npx serve -s build -l 9000
http://localhost:9000/?auth_debug

リダイレクトを回避するために /?auth_debug を追加してください。




### デプロイ

Netlifyへデプロイされます。設定済み。

- 本番の rawgraphs.dataviz.jp は、Netlify サイト「rawgraphs-app-db」（rawgraphs-app-db.netlify.app）が配信しています。
- PR の Deploy Preview を出すのは、別の Netlify サイト「rawgraphs-app」です。こちらで Published になっても本番には出ません。
- master にマージした後は、rawgraphs.dataviz.jp で新しい版が出ていることを確認してください。出ていなければ、rawgraphs-app-db の Deploys で「Trigger deploy」→「Deploy site」を実行します。

