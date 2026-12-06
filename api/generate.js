// Vercel serverless function: POST /api/generate
import { generatePosts, rateLimited, checkPasscode } from "../lib/generate.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "POST only" });
  }

  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (rateLimited(ip)) {
    return res.status(429).json({ error: "利用回数の上限に達しました。しばらくしてからお試しください。" });
  }
  if (!checkPasscode(req.headers["x-demo-passcode"])) {
    return res.status(401).json({ error: "パスコードが違います。" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    const result = await generatePosts(body);
    return res.status(200).json(result);
  } catch (err) {
    if (err.detail) console.error("xAI error:", err.upstreamStatus, err.detail);
    return res.status(err.status || 500).json({ error: err.message || "エラーが発生しました。" });
  }
}
