# 計画書 — My Palette アプリリスト登録（v1.19）

## 目的
My Palette の公開予告（2027年1月公開予定）に伴い、ポータルサイト GameWorks OAK のアプリリストへ My Palette を登録する。登録により、ポータル上に My Palette のカードが表示され、ゲーム側が公開している紹介文・ロゴ・サムネイル・バッジ（1月公開予定）・COMING SOON ボタン（無効）が反映される。

## 対象範囲
- `public/data/project_list.json` へ `{ "id": "MyPalette", "title": "My Palette" }` を追加する
- 版数を 1.18.0 から 1.19.0 へ上げる（`package.json`／`package-lock.json`）

## 範囲外
- ポータルの UI・スタイル・他ゲームの登録内容の変更
- ゲーム側リポジトリ（MyPalette）の変更
- 2027年1月の公開そのもの（本作業は公開予告の登録まで）

## 完了条件
- ブランチ上で登録と版数更新が完了している
- テスト全件（`npm test`）と本番ビルド（`npm run build`）の結果を実装報告に記録している
- 仮公開（開発ブランチの workflow_dispatch による preview 配置）を行い、公開URLで My Palette カードの表示（紹介文・ロゴ・サムネイル・バッジ・無効化されたボタン）を確認し、結果を実装報告に記録している
- 実装報告を用意し、レビュー担当（My Palette のサブチャット）へレビューを依頼できる状態である

## 予定バージョン
1.19.0（新規ゲーム登録のため Minor を上げる）

## ブランチ
`feature/v1.19-my-palette-listing`（起点：master `528c2ed`）

## 前提・確認済み事項
- ゲーム側の公開URL https://t-i-oak.github.io/MyPalette/ で `data/project_info.json` が取得でき、バッジ「1月公開予定」（type: info）、ボタン COMING SOON（type: pending）、ロゴ `assets/my-palette-logo.png`、画像 `assets/thumbnail.png` の参照が入っている（2026-12-02 確認）
- 仮公開の仕組みは共通公開（docs/common/12.preview_deployment.md）に従う。開発ブランチの手動実行で https://t-i-oak.github.io/GameWorksOAK/preview/ へ配置される（仮版は公開URLであり、正式版には影響しない）
- 分担：計画・実装はポータル管理チャット、レビューは My Palette のサブチャット（プロジェクト間の相互レビュー方式、2026-12-01 オーナー決定）
