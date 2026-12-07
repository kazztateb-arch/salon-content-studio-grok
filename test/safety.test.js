import { test } from "node:test";
import assert from "node:assert/strict";
import { findPersonalData, reviewPost, xLength } from "../lib/safety.js";

test("finds personal data in a note (made-up values)", () => {
  assert.deepEqual(findPersonalData("佐藤様 ボブ"), ["お名前（〇〇様・〇〇さん）"]);
  assert.deepEqual(findPersonalData("ハナコさんの髪"), ["お名前（〇〇様・〇〇さん）"]);
  assert.ok(findPersonalData("０９０－１２３４－５６７８").includes("電話番号"));
  assert.ok(findPersonalData("09012345678").includes("電話番号"));
  assert.ok(findPersonalData("taro＠example.jp").includes("メールアドレス"));
  assert.ok(findPersonalData("〒150-0001").includes("郵便番号"));
  assert.ok(findPersonalData("35歳").includes("年齢"));
});

test("does not flag ordinary salon notes", () => {
  for (const note of [
    "お客様は前回から3か月。根元の白髪が気になるとのこと。",
    "30代女性、肩につくボブ。グレージュ。",
    "常連さん。スタッフさんと相談して決めた。娘さんも一緒に来店。",
    "カラー剤は6レベル、放置20分。",
    // 本番の実 API 出力で誤検出した例（2026-12-07）と、同じ種類の言い回し
    "お疲れ様でした！",
    "おつかれさまでした。ご苦労様です。おかげさまで好評です。",
    "前回と同様に、髪の様子を見て様々な仕様で。",
  ]) {
    assert.deepEqual(findPersonalData(note), [], note);
  }
});

const post = (text, hashtags = []) => ({ text, hashtags });

test("output check: age band, assertive words, invented prices", () => {
  assert.deepEqual(reviewPost(post("やわらかいグレージュに仕上げました。"), "グレージュ", "instagram"), []);
  assert.match(reviewPost(post("30代におすすめ"), "", "instagram")[0], /年代/);
  assert.match(reviewPost(post("春の髪", ["#アラフォー"]), "", "instagram")[0], /年代/);
  assert.match(reviewPost(post("必ずまとまります"), "", "instagram")[0], /断定/);
  assert.match(reviewPost(post("髪が生える"), "", "instagram")[0], /医療/);
  assert.match(reviewPost(post("今だけ20%OFF"), "", "instagram")[0], /価格/);
  assert.deepEqual(reviewPost(post("カット5,500円"), "メニュー：カット5,500円", "instagram"), [], "price from the note is OK");
  assert.match(reviewPost(post("田中様ありがとうございました"), "", "instagram")[0], /個人情報/);
});

test("prices are compared exactly, not as substrings", () => {
  assert.match(reviewPost(post("今なら0円"), "通常1000円", "instagram")[0], /0円/);
  assert.match(reviewPost(post("今だけ0%OFF"), "50%OFF", "instagram")[0], /価格/);
  assert.deepEqual(reviewPost(post("カット3,000 円"), "カット3000円", "instagram"), [], "same price, different format");
  assert.deepEqual(reviewPost(post("20％オフ"), "20%OFF", "instagram"), []);
});

test("names with hiragana, spaces, and common salon words", () => {
  for (const n of ["ゆきさん", "田中 さん", "花子さん", "はなこさん", "さとうさん", "ヨシコちゃん", "鈴木様"]) {
    assert.ok(findPersonalData(n).length, n);
  }
  for (const ok of ["初めてさんにおすすめ", "みなさんこんにちは", "モデルさんの撮影", "お母さんと一緒に", "おかあさんと来店",
    "ママさん向け", "赤ちゃん連れ", "OLさんに人気", "おばあちゃんと来店", "お子さまと", "お子さんの前髪", "息子さん", "奥さまのご紹介"]) {
    assert.deepEqual(findPersonalData(ok), [], ok);
  }
  assert.ok(findPersonalData("090 1234 5678").includes("電話番号"));
  assert.ok(findPersonalData("三十五歳").includes("年齢"));
});

test("X length counts body + hashtags; 140 OK, 141 warned", () => {
  const tags = ["#美容室", "#ボブ"]; // 8 chars incl. space, plus 2 newlines = 10
  const body140 = "あ".repeat(140 - 10);
  assert.equal(xLength(post(body140, tags)), 140);
  assert.deepEqual(reviewPost(post(body140, tags), "", "x"), []);
  assert.match(reviewPost(post(body140 + "い", tags), "", "x")[0], /140字を超えています（141字）/);
  assert.deepEqual(reviewPost(post("あ".repeat(200)), "", "instagram"), [], "no X check for Instagram");
});
