// Pattern checks for personal data and risky wording.
// These are a safety net, not a guarantee: a person still reads every draft.

const toHalfWidth = (s) =>
  String(s).replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[－−‐ー―]/g, (c, i, str) => (/\d/.test(str[i - 1] ?? "") && /[\d０-９]/.test(str[i + 1] ?? "") ? "-" : c))
    .replace(/＠/g, "@");

const PHONE = /(?:\+81[-\s]?\d{1,4}[-\s]?\d{1,4}[-\s]?\d{3,4})|(?:\b0\d{1,4}-\d{1,4}-\d{3,4}\b)|(?:\b0[5-9]0\d{8}\b)|(?:\b0\d{9}\b)/;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const POSTAL = /〒\s*\d{3}-?\d{4}|\b\d{3}-\d{4}\b/;
const AGE = /\d+\s*(?:歳|才)/;
// A name followed by an honorific: 田中様, サトウさん. Generic words (お客様, 娘さん, スタッフさん) are allowed.
const HONORIFIC = /([一-龥々ァ-ヶーA-Za-z]{1,6})(?:様|さま|さん|ちゃん|くん|氏)/g;
const GENERIC = ["客", "皆", "子", "母", "父", "姉", "兄", "妹", "弟", "娘", "息子", "奥", "旦那", "主人", "店長",
  "スタッフ", "先生", "美容師", "担当", "常連", "新規", "学生", "相手", "家族", "友達", "神", "仏"];

function honorificNames(text) {
  const found = [];
  for (const m of text.matchAll(HONORIFIC)) {
    if (!GENERIC.some((g) => m[1].endsWith(g))) found.push(m[0]);
  }
  return found;
}

// Input check: returns the kinds of personal data found in the note.
export function findPersonalData(note) {
  const t = toHalfWidth(note);
  const kinds = [];
  if (PHONE.test(t)) kinds.push("電話番号");
  if (EMAIL.test(t)) kinds.push("メールアドレス");
  if (POSTAL.test(t)) kinds.push("郵便番号");
  if (AGE.test(t)) kinds.push("年齢");
  if (honorificNames(t).length) kinds.push("お名前（〇〇様・〇〇さん）");
  return kinds;
}

const AGE_BAND = /\d+\s*(?:代|歳|才)|[十二三四五六七八九]十代|アラサー|アラフォー|アラフィフ|アラカン/;
const ASSERTIVE = /絶対|必ず|確実に|100\s*[%％]|完全に|永久|治る|治り|治します|治療|生える|生えて|発毛|育毛効果|医療|効く|効果抜群|アンチエイジング効果/;
const PRICE = /\d[\d,]*\s*円|[¥￥]\s*\d|\d+\s*[%％]\s*(?:OFF|off|オフ)|割引|半額|無料|キャンペーン/g;

// Output check: returns human-readable warnings for one draft.
export function reviewPost(post, note, platform) {
  const warnings = [];
  const body = toHalfWidth(post.text);
  const tags = toHalfWidth(post.hashtags.join(" "));
  const all = `${body}\n${tags}`;
  const memo = toHalfWidth(note);

  if (AGE_BAND.test(all)) warnings.push("年代・年齢の表記があります");
  if (findPersonalData(all).some((k) => k !== "年齢")) warnings.push("個人情報らしき表記があります");
  if (ASSERTIVE.test(all)) warnings.push("効果を断定する・医療的な表現があります");
  const invented = [...new Set([...all.matchAll(PRICE)].map((m) => m[0]))].filter((p) => !memo.includes(p));
  if (invented.length) warnings.push(`メモにない価格・割引の表記があります（${invented.join("、")}）`);
  if (platform === "x" && xLength(post) > 140) warnings.push(`Xの140字を超えています（${xLength(post)}字）`);
  return warnings;
}

// Length of what is actually posted on X: body + blank line + hashtags.
export function xLength(post) {
  const full = post.text + (post.hashtags.length ? "\n\n" + post.hashtags.join(" ") : "");
  return [...full].length;
}
