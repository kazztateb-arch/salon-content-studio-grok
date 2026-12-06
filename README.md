# CONTENT STUDIO — social posts for small salons, powered by Grok

A hairstylist types a few lines about today's treatment. Grok turns them into three ready-to-post drafts for Instagram or X, in natural Japanese.

**Status:** prototype (December 2026). Part of [OS.82 COMPANY](#about)'s tools for small, independent salons in Japan.

**Try it live:** https://salon-content-studio-grok.vercel.app/

<!-- Replace with your demo video / GIF -->
**Demo video:** _[link coming soon]_

---

## The problem

Most small salons in Japan are run by a few stylists who cut hair all day. Social media is how new customers find them, but writing posts happens late at night, after closing — or not at all.

The stylist already knows what to say. What's missing is time to turn "milk-tea beige, kept weight at the ends" into a post a customer wants to read.

## What it does

1. Paste a short treatment note (and, optionally, a photo of the style — no faces).
2. Pick the platform (Instagram / X) and tone (friendly / polite / expert).
3. Get three drafts with different angles — the finished look, the problem it solves, and an aftercare tip — each with hashtags and a one-tap copy button.

The prompt tells Grok not to include customer names or personal details, not to overstate results, and not to invent prices or treatments that aren't in the note.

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

No API key yet? `npm run mock` runs the full UI with fake responses.

Tests: `npm test`

## Deploy (optional)

**Live demo:** https://salon-content-studio-grok.vercel.app (no passcode; rate-limited)

Works on Vercel as-is: `public/` is the static site and `api/generate.js` is the serverless function.

Set these environment variables in the Vercel dashboard — never in the code:

| Variable | Purpose |
| --- | --- |
| `XAI_API_KEY` | Your xAI API key (required) |
| `XAI_MODEL` | Model ID (optional, default `grok-4.20-0309-non-reasoning`) |
| `DEMO_PASSCODE` | If set, visitors need this passcode — protects your API budget |
| `RATE_LIMIT_PER_HOUR` | Requests per IP per hour (default 20; best-effort on serverless) |

## Project structure

```
public/index.html   UI (vanilla HTML/JS, mobile-first)
lib/generate.js     Prompt, Grok API call, validation, JSON parsing
api/generate.js     Vercel function
server.js           Local server (no dependencies)
test/               node:test unit tests (API mocked)
```

## About

I'm a hairstylist and salon manager in Japan with about 18 years in the beauty industry. I'm not a trained software engineer — I build tools like this with AI coding agents, and test them in a real salon.

OS.82 COMPANY's motto: **"Put small shops on the same field as big companies."**

Built with: Grok API · Claude Code · Codex

X: @hairOS.82 <!-- add your profile link -->

---

## 日本語

美容師が施術メモを数行入れると、GrokがInstagram・X向けの投稿案を3本つくるツールです（試作版）。

- 施術メモ（任意でスタイル写真）を入れ、投稿先と口調を選ぶだけ
- 「仕上がり」「悩みの解決」「お手入れ」の3つの切り口で、ハッシュタグ付きの投稿案を作成
- お客様の個人情報を書かない、効果を断定しない、メモにない価格を作らない、をGrokへの指示に入れています

使い方：`.env.example` を `.env` にコピーして `XAI_API_KEY` を入れ、`npm start`。キーがなくても `npm run mock` で画面を試せます。

## License

MIT
