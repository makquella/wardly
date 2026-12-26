"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { awardOrder, lookState, ratingLine } = require("../renderer/profile-view.js");

test("awards go from the one that takes the fewest games to the finished ones", () => {
  const badge = (id, value, target, done = false, tier = 0) => ({ id, value, target, done, tier });
  // One win against 150 more rating: the bar is empty, but the win is nearer.
  const list = [badge("mmr_gain", 150, 300, false, 2), badge("app_games", 500, 500, true, 6), badge("app_wins", 0, 1), badge("hero_master", 1, 10)];
  assert.deepEqual(awardOrder(list).map((item) => item.id), ["app_wins", "hero_master", "mmr_gain", "app_games"]);
  assert.equal(list[0].id, "mmr_gain"); // the loaded list keeps its order
});

test("the graph has every game and the value before the first one", () => {
  const points = [{ t: 1, mmr: 3025, win: true }, { t: 2, mmr: 3000, win: false }];
  assert.deepEqual(ratingLine({ source: "manual", step: 25, points }).map((point) => point.mmr), [3000, 3025, 3000]);
  // From a medal the numbers are a guess: only the change is drawn.
  assert.deepEqual(ratingLine({ source: "medal", step: 25, points }).map((point) => point.mmr), [0, 25, 0]);
  const own = { t: 1, mmr: 3000, anchor: true };
  assert.deepEqual(ratingLine({ source: "manual", step: 25, points: [own] }).map((point) => point.mmr), [3000]);
  assert.deepEqual(ratingLine(null), []);
});

test("a look says what stands between it and the player", () => {
  const item = { price: 200, owned: false, equipped: false, locked: null, affordable: false };
  assert.deepEqual(lookState(item, 150), { is: "short", missing: 50 });
  assert.deepEqual(lookState({ ...item, affordable: true }, 300), { is: "open", price: 200 });
  assert.deepEqual(lookState({ ...item, locked: "level", level: 8 }, 900), { is: "level", level: 8 });
  assert.deepEqual(lookState({ ...item, locked: "achievement", achievement: { id: "weeks", tier: 3 } }, 0), { is: "award", id: "weeks", tier: 3 });
  assert.deepEqual(lookState({ ...item, owned: true, equipped: true }, 0), { is: "worn" });
  assert.deepEqual(lookState({ ...item, owned: true }, 0), { is: "owned" });
});
