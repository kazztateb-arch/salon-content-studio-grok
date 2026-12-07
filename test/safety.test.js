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

test("X length counts body + hashtags; 140 OK, 141 warned", () => {
  const tags = ["#美容室", "#ボブ"]; // 8 chars incl. space, plus 2 newlines = 10
  const body140 = "あ".repeat(140 - 10);
  assert.equal(xLength(post(body140, tags)), 140);
  assert.deepEqual(reviewPost(post(body140, tags), "", "x"), []);
  assert.match(reviewPost(post(body140 + "い", tags), "", "x")[0], /140字を超えています（141字）/);
  assert.deepEqual(reviewPost(post("あ".repeat(200)), "", "instagram"), [], "no X check for Instagram");
});
