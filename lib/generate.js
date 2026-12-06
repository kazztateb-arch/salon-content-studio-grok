// Core logic: build the prompt, call the Grok API (xAI Responses API), parse the result.
// Shared by the local server (server.js) and the Vercel function (api/generate.js).

const XAI_URL = "https://api.x.ai/v1/responses";
const DEFAULT_MODEL = "grok-4.20-0309-non-reasoning";

const TONES = {
  friendly: "親しみやすく、話しかけるような口調。絵文字は1〜2個まで",
  polite: "丁寧で落ち着いた口調。絵文字は使わない",
  expert: "美容師としての専門知識が伝わる口調。根拠や施術のポイントを短く入れる",
};

const PLATFORMS = {
  x: "X（旧Twitter）。本文は全角140字以内。ハッシュタグは2個まで",
  instagram: "Instagram。本文は300字前後で改行を使う。ハッシュタグは5〜8個",
};

const MAX_NOTE_LENGTH = 1000;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

function buildSystemPrompt(tone, platform) {
  return [
    "あなたは日本の小さな美容室のSNS担当アシスタントです。",
    "スタイリストの施術メモから、お客様に来店したいと思ってもらえる投稿案を作ります。",
    "",
    "ルール：",
    `- 投稿先：${PLATFORMS[platform]}`,
    `- 口調：${TONES[tone]}`,
    "- 投稿案は3本。切り口を変える（例：仕上がりの魅力／悩みの解決／お手入れのコツ）",
    "- お客様の名前、年齢、個人が特定できる情報は書かない。「30代」「40代女性」などの年代も、メモに書いてあっても本文・ハッシュタグに入れない",
    "- 「絶対」「必ず」など効果を断定する表現や、医薬品的な効能（髪が生える等）は書かない",
    "- メモにない価格・割引・施術内容を作らない",
    "",
    "出力はJSONのみ。前後に説明やコードブロックを付けない。形式：",
    '{"posts":[{"angle":"切り口（10字以内）","text":"本文（ハッシュタグを含めない）","hashtags":["#タグ"]}]}',
  ].join("\n");
}

function validate(body) {
  const note = typeof body?.note === "string" ? body.note.trim() : "";
  if (!note) throw httpError(400, "施術メモを入力してください。");
  if (note.length > MAX_NOTE_LENGTH) {
    throw httpError(400, `施術メモは${MAX_NOTE_LENGTH}字以内にしてください。`);
  }
  const tone = TONES[body?.tone] ? body.tone : "friendly";
  const platform = PLATFORMS[body?.platform] ? body.platform : "instagram";

  let image = null;
  if (typeof body?.image === "string" && body.image) {
    if (!/^data:image\/(jpeg|png|webp);base64,/.test(body.image)) {
      throw httpError(400, "画像はJPEG・PNG・WebPのみ使えます。");
    }
    const approxBytes = (body.image.length * 3) / 4;
    if (approxBytes > MAX_IMAGE_BYTES) throw httpError(400, "画像は4MB以内にしてください。");
    image = body.image;
  }
  return { note, tone, platform, image };
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function buildInput({ note, tone, platform, image }, withImage) {
  const userContent = [{ type: "input_text", text: `施術メモ：\n${note}` }];
  if (withImage && image) userContent.push({ type: "input_image", image_url: image });
  return [
    { role: "system", content: buildSystemPrompt(tone, platform) },
    { role: "user", content: userContent },
  ];
}

function extractText(data) {
  if (typeof data?.output_text === "string") return data.output_text;
  const parts = [];
  for (const item of data?.output ?? []) {
    if (item?.type !== "message") continue;
    for (const c of item.content ?? []) {
      if (c?.type === "output_text" && typeof c.text === "string") parts.push(c.text);
    }
  }
  return parts.join("");
}

function parsePosts(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) throw httpError(502, "Grokの返答を読み取れませんでした。もう一度お試しください。");
  let parsed;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw httpError(502, "Grokの返答を読み取れませんでした。もう一度お試しください。");
  }
  const posts = Array.isArray(parsed?.posts) ? parsed.posts : [];
  return posts
    .filter((p) => typeof p?.text === "string" && p.text.trim())
    .slice(0, 3)
    .map((p) => ({
      angle: String(p.angle ?? "").slice(0, 20),
      text: p.text.trim(),
      hashtags: Array.isArray(p.hashtags)
        ? p.hashtags.map((h) => String(h).trim()).filter(Boolean).map((h) => (h.startsWith("#") ? h : `#${h}`))
        : [],
    }));
}

// Structured output: the API itself guarantees the reply is this JSON shape,
// so the model can't add notes or code fences around it.
const POSTS_FORMAT = {
  type: "json_schema",
  name: "posts",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["posts"],
    properties: {
      posts: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["angle", "text", "hashtags"],
          properties: {
            angle: { type: "string" },
            text: { type: "string" },
            hashtags: { type: "array", items: { type: "string" } },
          },
        },
      },
    },
  },
};

async function callGrok(input, { apiKey, model }) {
  const res = await fetch(XAI_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, input, text: { format: POSTS_FORMAT } }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    const err = httpError(res.status === 401 ? 500 : 502, `Grok APIエラー（${res.status}）`);
    err.detail = detail.slice(0, 500);
    err.upstreamStatus = res.status;
    throw err;
  }
  return res.json();
}

function mockResponse({ platform }) {
  const tags = platform === "x" ? ["#美容室", "#髪質改善"] : ["#美容室", "#髪質改善", "#ヘアカラー", "#ツヤ髪", "#大人女子"];
  return {
    output: [
      {
        type: "message",
        content: [
          {
            type: "output_text",
            text: JSON.stringify({
              posts: [
                { angle: "仕上がり", text: "（モック）光に当たるとふわっと透ける、やわらかいベージュに仕上げました。", hashtags: tags },
                { angle: "悩み解決", text: "（モック）広がりが気になる方へ。毛先の重さを残して、まとまりやすくしています。", hashtags: tags },
                { angle: "お手入れ", text: "（モック）色持ちのコツは、シャンプー後すぐにしっかり乾かすことです。", hashtags: tags },
              ],
            }),
          },
        ],
      },
    ],
  };
}

export async function generatePosts(body, env = process.env) {
  const req = validate(body);
  const model = env.XAI_MODEL || DEFAULT_MODEL;
  const started = Date.now();

  let data;
  let usedImage = Boolean(req.image);
  if (env.XAI_MOCK === "1") {
    data = mockResponse(req);
  } else {
    if (!env.XAI_API_KEY) throw httpError(500, "XAI_API_KEY が設定されていません（.env を確認してください）。");
    try {
      data = await callGrok(buildInput(req, true), { apiKey: env.XAI_API_KEY.trim(), model });
    } catch (err) {
      // If the model rejects image input, retry once with text only.
      if (req.image && err.upstreamStatus === 400) {
        usedImage = false;
        data = await callGrok(buildInput(req, false), { apiKey: env.XAI_API_KEY.trim(), model });
      } else {
        throw err;
      }
    }
  }

  const posts = parsePosts(extractText(data));
  if (!posts.length) throw httpError(502, "投稿案を作れませんでした。メモを少し詳しくして、もう一度お試しください。");

  return {
    posts,
    meta: {
      model: env.XAI_MOCK === "1" ? "mock" : model,
      elapsedMs: Date.now() - started,
      usedImage,
      usage: data?.usage ?? null,
    },
  };
}

// --- simple in-memory rate limit (per IP) -------------------------------
const hits = new Map();
export function rateLimited(ip, env = process.env) {
  const limit = Number(env.RATE_LIMIT_PER_HOUR || 20);
  const now = Date.now();
  const windowStart = now - 60 * 60 * 1000;
  const list = (hits.get(ip) || []).filter((t) => t > windowStart);
  if (list.length >= limit) {
    hits.set(ip, list);
    return true;
  }
  list.push(now);
  hits.set(ip, list);
  return false;
}

export function checkPasscode(provided, env = process.env) {
  // Trim both sides: values pasted into a dashboard or a form often carry a stray space or newline.
  const expected = (env.DEMO_PASSCODE || "").trim();
  if (!expected) return true;
  return typeof provided === "string" && provided.trim() === expected;
}
