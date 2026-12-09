# CONTENT STUDIO — social posts for small salons, powered by Grok

A hairstylist types a few lines about today's treatment. Grok turns them into three ready-to-post drafts for Instagram or X, in natural Japanese.

**Status:** prototype (December 2026). Part of [OS.82 COMPANY](#about)'s tools for small, independent salons in Japan.

**Try it live:** https://salon-content-studio-grok.vercel.app/

> **Public demo — please use made-up notes only.** What you type is sent to xAI (Grok) to write the drafts; this app does not store it. Requests are rate-limited, and photo upload is turned off in the demo.

**Demo video (85 s):** https://youtu.be/f8OWCNgTBKo

[![One treatment note in, three post drafts out](docs/demo_preview.gif)](https://youtu.be/f8OWCNgTBKo)

---

## The problem

Most small salons in Japan are run by a few stylists who cut hair all day. Social media is how new customers find them, but writing posts happens late at night, after closing — or not at all.

The stylist already knows what to say. What's missing is time to turn "milk-tea beige, kept weight at the ends" into a post a customer wants to read.

## What it does

1. Paste a short treatment note (and, optionally, a photo of the style — no faces).
2. Pick the platform (Instagram / X) and tone (friendly / polite / expert).
3. Get three drafts with different angles — the finished look, the problem it solves, and an aftercare tip — each with hashtags and a one-tap copy button.

The prompt tells Grok not to include customer names or personal details, not to overstate results, and not to invent prices or treatments that aren't in the note. The app then checks every draft again (ages, personal details, assertive or medical wording, prices not in the note, X's 140-character limit) and marks anything suspicious, so the stylist reviews it before copying.

## Safety and limits

| | |
| --- | --- |
| Personal data | Notes containing names with honorifics (〇〇様), phone numbers, email addresses, postal codes or ages are refused. Use made-up notes in the demo. |
| Where your text goes | The note (and the photo, if enabled) is sent to the xAI API to generate the drafts. The app itself keeps nothing; server logs record only status codes and error types. How xAI handles API data is governed by xAI's terms. |
| Output checks | Exactly three drafts. Drafts with warnings need a second tap to copy. Pattern checks are a safety net, not a guarantee — a person should always read the draft. |
| Cost control | `max_output_tokens`, a 20 s timeout per call, a 30 s limit per request, per-IP and overall hourly limits, a Vercel firewall rate-limit rule, and a spending cap on the xAI account (the API stops when it is reached). |
| Requests | `POST /api/generate` accepts JSON only, from this site only (other websites get 403), up to 16 KB when photos are off. Invalid requests are not counted against the limits. |
| Photos | Off by default (`IMAGE_INPUT_ENABLED=0`). When on, the file's real format, size (≤ 2 MB) and pixel count (≤ 2048 px per side, ≤ 4 MP) are checked on the server. |
| Not yet verified in production | Photo input with the real API. |

**API costs:** running the app with your own key bills your xAI account. Set a spending cap in the xAI console before you share a public link.

## How it uses Grok

| Part | Grok feature |
| --- | --- |
| Post generation | xAI Responses API (`POST https://api.x.ai/v1/responses`), model set by `XAI_MODEL` (default `grok-4.20-0309-non-reasoning`) |
| Style photo (optional) | Sent as image input. If the model rejects it, the app retries with text only and shows "テキストのみ". |
| Output | Grok returns JSON (`posts[]` with `angle`, `text`, `hashtags`); the app validates it before showing anything |

Planned next: use Grok's real-time X context to suggest timely topics, and Grok Voice for spoken notes between appointments.

## Run it locally

Requires Node.js 18+. No npm packages needed.

```bash
git clone https://github.com/kazztateb-arch/salon-content-studio-grok.git
cd salon-content-studio-grok
cp .env.example .env      # then put your key in XAI_API_KEY
npm start                 # http://localhost:3000
```

No API key yet? `npm run mock` runs the full UI with fake responses (`XAI_MOCK=1`: no API calls, no cost).

The local server listens on `127.0.0.1` only (set `HOST` to change it).

Tests: `npm test`

## Deploy (optional)

**Live demo:** https://salon-content-studio-grok.vercel.app (no passcode; rate-limited; photos off)

Works on Vercel as-is: `public/` is the static site and `api/generate.js` is the serverless function.

Set these environment variables in the Vercel dashboard — never in the code:

| Variable | Purpose |
| --- | --- |
| `XAI_API_KEY` | Your xAI API key (required) |
| `XAI_MODEL` | Model ID (optional, default `grok-4.20-0309-non-reasoning`) |
| `XAI_MAX_OUTPUT_TOKENS` | Output token cap per request (200–3000, default 1500) |
| `XAI_MOCK` | `1` = fake responses, no API calls |
| `IMAGE_INPUT_ENABLED` | `1` = allow photo input (default off) |
| `DEMO_PASSCODE` | If set, visitors need this passcode — protects your API budget |
| `RATE_LIMIT_PER_HOUR` | Requests per IP per hour (1–100, default 10) |
| `GLOBAL_LIMIT_PER_HOUR` | Requests per hour for everyone together (1–1000, default 60) |

The hourly limits are counted in each server instance's memory, so on Vercel they are a first line of defence, not a hard cap. The hard stops are a Vercel WAF rate-limit rule on `/api/generate` and the xAI spending cap.

## Project structure

```
public/index.html   UI (vanilla HTML/JS, mobile-first)
lib/generate.js     Prompt, Grok API call, validation, JSON parsing
lib/handler.js      Request handling shared by Vercel and the local server
lib/safety.js       Personal-data and wording checks
lib/image.js        Photo format / size / pixel checks
lib/limits.js       Hourly limits and client IP
api/generate.js     Vercel function (POST /api/generate)
api/config.js       Vercel function (GET /api/config)
dev-server.js       Local server only (no dependencies)
vercel.json         Pins Vercel to static files (public/) + api/ functions
docs/               Demo GIF for this README
test/               node:test unit tests (API mocked, made-up data only)
```

## About

I'm a hairstylist and salon manager in Japan with 18 years in the beauty industry. I'm not a trained software engineer — I build tools like this with AI coding agents, and test them in a real salon.

OS.82 COMPANY's motto: **"Put small shops on the same field as big companies."**

Built with: Grok API · Claude Code · Codex

X: [@AIos_82](https://x.com/AIos_82)

---

## 日本語

美容師が施術メモを数行入れると、GrokがInstagram・X向けの投稿案を3本つくるツールです（試作版）。

- 施術メモ（任意でスタイル写真）を入れ、投稿先と口調を選ぶだけ
- 「仕上がり」「悩みの解決」「お手入れ」の3つの切り口で、ハッシュタグ付きの投稿案を作成
- お客様の個人情報を書かない、効果を断定しない、メモにない価格を作らない、をGrokへの指示に入れています
- さらにアプリ側で、年代・個人情報・断定表現・メモにない価格・Xの140字を検査し、気になる投稿案には警告を出します（警告付きはコピーに2回タップが必要）

**公開デモについて：** 架空のメモだけを入力してください。入力内容は投稿案の生成のため xAI に送信されます（このアプリでは保存しません）。お名前（〇〇様）・電話番号・メールアドレス・郵便番号・年齢が入ったメモは受け付けません。回数制限があり、写真機能はオフです。

**デモ動画（85 秒）：** https://youtu.be/f8OWCNgTBKo

**API の費用：** 自分のキーで動かすと xAI の利用料がかかります。公開する前に xAI の管理画面で利用額上限を設定してください。

使い方：`.env.example` を `.env` にコピーして `XAI_API_KEY` を入れ、`npm start`。キーがなくても `npm run mock`（`XAI_MOCK=1`、API を呼ばず費用もかからない）で画面を試せます。

## License

MIT
