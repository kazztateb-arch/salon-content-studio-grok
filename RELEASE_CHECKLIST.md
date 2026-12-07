# RELEASE_CHECKLIST — 公開デモ（Grok for Builders 応募前）

`[x]` = 完了・確認済み　`[ ]` = 未完了

## A. コードとテスト（完了）
- [x] `npm test` 55 件すべて合格（Codex 再監査の指摘 2〜7 を修正済み）
- [x] モックで画面を確認（PC・幅 375px）
- [x] git 履歴全体で秘密情報 0 件
- [x] `.gitignore` / `.vercelignore` で `.env` を除外（テストで固定）
- [x] ルートに Vercel の入口になるファイル（server.js など）がない

## B. Vercel の設定
- [x] WAF レート制限ルール「Rate limit generate API」（`POST /api/generate`、IP ごと・10 分あたり 10 回）を公開し、本番で 11 回目が 429 になることを確認
- [x] `DEMO_PASSCODE` は削除済み（パスコードなしで公開）
- [x] `RATE_LIMIT_PER_HOUR=10`
- [ ] `IMAGE_INPUT_ENABLED` は**設定しない**（既定で写真はオフ）
- [ ] 任意：`GLOBAL_LIMIT_PER_HOUR`（未設定なら 60）

## C. xAI
- [x] 利用額上限を設定済み（上限に達すると止まる：CEO 確認）
- [ ] 上限に達したときに xAI が返す状態コード（402 / 429 を想定して 503 に変換済み）は未確認

## D. CEO の承認が必要な作業（この順で）
- [x] 1. Codex の再監査（72 点・条件付きで可）→ 指摘 2〜7 を修正
- [ ] 1b. **Codex 指摘 #1（全インスタンス共有の上限）を A・B・C のどれにするか決める**
- [ ] 2. 実 API での確認（5 回まで。内容は TEST_REPORT の 5 章）
- [ ] 3. push（`main` へ）
- [ ] 4. `vercel deploy --prod`（GitHub と Vercel は連携していないため手動でデプロイ）
- [ ] 5. 本番での確認
  - [ ] `GET /api/generate` に `Allow: POST` が付く（= `api/generate.js` が処理している）
  - [ ] 不正な JSON → 400（500 ではない）
  - [ ] 画面から普通に生成して 403 にならない（Vercel での Origin / Host の確認）
  - [ ] `text/plain` → 415、他サイトの Origin → 403
  - [ ] `GET /api/config` → `{"imageEnabled":false}`、画面に写真欄が出ない
  - [ ] 写真付きの POST → 400
  - [ ] 通常の生成で 3 本・警告の表示（実 API 1 回）
  - [ ] Vercel のログに、メモの本文が出ていない

## E. README・表記
- [x] 経歴 18 年
- [ ] **X のリンク**：README は `@hairOS.82`。社内メモのアカウントは `@AIos_82`。どちらを載せるか、URL も確認
- [ ] デモ動画のリンク（現在「coming soon」）

## F. 残存リスク（受け入れて公開する前提）
- 回数制限（アプリ内）はインスタンスごとに数えるため目安。WAF は IP 単位。**全利用者共通の確実な上限は、xAI の利用額上限だけ**（Codex #1・未決定）
- 個人情報や表現の検査はパターンで見ているため、見逃しも誤検出もある。最終確認は人が行う前提
- プロンプトインジェクションは完全には防げない（区切り・指示・スキーマ・出力検査で軽減）
- 写真機能は本番で未検証（公開デモではオフ）
