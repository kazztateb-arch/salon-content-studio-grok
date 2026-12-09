# RELEASE_CHECKLIST — 公開デモ（Grok for Builders 応募前）

`[x]` = 完了・確認済み　`[ ]` = 未完了

## A. コードとテスト（完了）
- [x] `npm test` 57 件すべて合格（Codex 再監査の指摘 2〜7 と、実 API で見つかった拒否時の表示を修正済み）
- [x] モックで画面を確認（PC・幅 375px）
- [x] git 履歴全体で秘密情報 0 件
- [x] `.gitignore` / `.vercelignore` で `.env` を除外（テストで固定）
- [x] ルートに Vercel の入口になるファイル（server.js など）がない

## B. Vercel の設定
- [x] WAF レート制限ルール「Rate limit generate API」（`POST /api/generate`、IP ごと・10 分あたり 10 回）を公開し、本番で 11 回目が 429 になることを確認
- [x] `DEMO_PASSCODE` は削除済み（パスコードなしで公開）
- [x] `RATE_LIMIT_PER_HOUR=10`
- [x] `IMAGE_INPUT_ENABLED` は**設定しない**（本番の `/api/config` が `imageEnabled:false` を返すことを確認）
- [x] 任意：`GLOBAL_LIMIT_PER_HOUR` は**設定しない**（既定の 60 を使う）。インスタンスごとの目安でしかなく、確実な上限は xAI の利用額上限（判断 C）。審査期間中に「上限に達しました」が多く出たら、Vercel の環境変数で上げる（2026-12-09）

## C. xAI
- [x] 利用額上限を設定済み（上限に達すると止まる：CEO 確認）
- [x] 上限に達したときの応答を、xAI の公式文書で確認（2026-12-09）。
  - 分かったこと：前払いクレジットがなくなると、リクエストは「自動で拒否される」。ただし状態コードは書かれていない。文書にある状態コードで近いのは 403（チームがブロックされている）と 429（回数の制限）。
  - 対応：402 / 429 に加えて、**403 で本文に credit・spending limit・billing limit を含むもの**も 503「デモの利用上限に達しました」にした（テストを追加）。それ以外の 403 は、これまで通り設定の問題（500）として扱う。
  - 残り：実際に上限に達したときの応答は未確認。確認するには上限まで使う必要があるため、行わない。
  - 出典：https://docs.x.ai/developers/debugging 、https://docs.x.ai/console/billing

## D. CEO の承認が必要な作業（この順で）
- [x] 1. Codex の再監査（72 点・条件付きで可）→ 指摘 2〜7 を修正
- [x] 1b. Codex 指摘 #1（全インスタンス共有の上限）→ **C：対応せず、xAI の利用額上限で止まることを受け入れる**（2026-12-07 CEO 判断）
- [x] 2. 実 API での確認（5 回すべて使用。TEST_REPORT の 7・8 章）→ 安全フィルターの拒否の表示、「お疲れ様」の誤検出を修正
- [x] 3. push（`main` へ）
- [x] 4. `vercel deploy --prod`（GitHub と Vercel は連携していないため手動でデプロイ。`vercel.json` で静的＋`api/` に固定）
- [x] 5. 本番での確認（TEST_REPORT の 8 章）
  - [x] `GET /api/generate` に `Allow: POST` が付く（= `api/generate.js` が処理している）
  - [x] 不正な JSON → 400（500 ではない）
  - [x] 画面から普通に生成して 403 にならない（Vercel での Origin / Host の確認）
  - [x] `text/plain` → 415、他サイトの Origin → 403
  - [x] `GET /api/config` → `{"imageEnabled":false}`、画面に写真欄が出ない
  - [x] 写真付きの POST → 400
  - [x] 通常の生成で 3 本・警告の表示（実 API 1 回）
  - [x] Vercel のログに、メモの本文が出ていない

## E. README・表記
- [x] 経歴 18 年
- [x] **X のリンク**：`@AIos_82`（https://x.com/AIos_82）に決定・README に反映（2026-12-07 CEO 判断）
- [x] デモ動画のリンク：https://youtu.be/f8OWCNgTBKo（YouTube 限定公開・85 秒）と GIF を README に掲載（2026-12-09）。撮影で使った実 API は 2 回（CEO 承認 3 回まで）

## F. 残存リスク（受け入れて公開する前提）
- 回数制限（アプリ内）はインスタンスごとに数えるため目安。WAF は IP 単位。**全利用者共通の確実な上限は、xAI の利用額上限だけ**（Codex #1・CEO 判断で受け入れ。審査期間中は xAI の利用状況を見て、止まったら上限額の見直しを検討）
- 個人情報や表現の検査はパターンで見ているため、見逃しも誤検出もある。最終確認は人が行う前提
- プロンプトインジェクションは完全には防げない（区切り・指示・スキーマ・出力検査で軽減）
- 写真機能は本番で未検証（公開デモではオフ）
