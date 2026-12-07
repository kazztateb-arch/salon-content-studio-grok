// Pattern checks for personal data and risky wording.
// These are a safety net, not a guarantee: a person still reads every draft.

const toHalfWidth = (s) =>
  String(s).replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[－−‐ー―]/g, (c, i, str) => (/\d/.test(str[i - 1] ?? "") && /[\d０-９]/.test(str[i + 1] ?? "") ? "-" : c))
    .replace(/＠/g, "@");

const PHONE = /(?:\+81[-\s]?\d{1,4}[-\s]?\d{1,4}[-\s]?\d{3,4})|(?:\b0\d{1,4}[-\s]\d{1,4}[-\s]\d{3,4}\b)|(?:\b0[5-9]0\d{8}\b)|(?:\b0\d{9}\b)/;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const POSTAL = /〒\s*\d{3}-?\d{4}|\b\d{3}-\d{4}\b/;
const AGE = /(?:\d+|[一二三四五六七八九十百]+)\s*(?:歳|才)/;
// A name followed by an honorific: 田中様, 田中 さん, サトウさん, ゆきさん.
// Generic words (お客様, 娘さん, スタッフさん, 初めてさん, みなさん) are allowed.
// 様子・様々・様式 などは敬称ではないので除く
const HONORIFIC = /([一-龥々ァ-ヶーぁ-んA-Za-z]{1,6})[ 　]?(様(?![子々式相])|さま|さん|ちゃん|くん|氏)/g;
const GENERIC = ["客", "おきゃく", "皆", "みな", "みんな", "お子", "おこ", "息子", "子ども", "子供", "母", "おかあ", "父", "おとう",
  "姉", "おねえ", "兄", "おにい", "妹", "弟", "娘", "奥", "おく", "旦那", "主人", "嬢", "坊", "赤", "おじい", "おばあ", "ママ", "パパ",
  "店長", "スタッフ", "先生", "美容師", "担当", "常連", "新規", "初めて", "はじめて", "学生", "社会人", "相手", "家族",
  "友達", "モデル", "OL", "神", "仏",
  // 挨拶・決まり文句（お疲れ様、ご苦労様、お世話様、ごちそうさま、おかげさま、お互いさま）
  "お疲れ", "おつかれ", "ご苦労", "お世話", "ご馳走", "ごちそう", "おかげ", "お陰", "お互い", "おたがい"];
// 「様」のときだけ一般語として扱う（同様・仕様・模様・王様）
const GENERIC_SAMA = ["同", "仕", "模", "王"];

function honorificNames(text) {
  const found = [];
  for (const m of text.matchAll(HONORIFIC)) {
    const generic = GENERIC.some((g) => m[1].endsWith(g)) || (m[2] === "様" && GENERIC_SAMA.some((g) => m[1].endsWith(g)));
    if (!generic) found.push(m[0]);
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
const PRICE = /\d[\d,]*\s*円|[¥￥]\s*\d[\d,]*|\d+\s*[%％]\s*(?:OFF|off|Off|オフ)|割引|半額|無料|キャンペーン/g;

// "3,000 円" and "3000円" are the same price; "0円" is not part of "1000円".
const normPrice = (p) => p.replace(/[,\s]/g, "").replace(/￥/g, "¥").replace(/[％]/g, "%").replace(/(?:OFF|off|Off|オフ)$/, "off");
const prices = (text) => new Set([...text.matchAll(PRICE)].map((m) => normPrice(m[0])));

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
  const inMemo = prices(memo);
  const invented = [...prices(all)].filter((p) => !inMemo.has(p));
  if (invented.length) warnings.push(`メモにない価格・割引の表記があります（${invented.join("、")}）`);
  if (platform === "x" && xLength(post) > 140) warnings.push(`Xの140字を超えています（${xLength(post)}字）`);
  return warnings;
}

// Length of what is actually posted on X: body + blank line + hashtags.
export function xLength(post) {
  const full = post.text + (post.hashtags.length ? "\n\n" + post.hashtags.join(" ") : "");
  return [...full].length;
}
