"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { moves, sides } = require("../renderer/progress-view.js");
const { nextTab } = require("../renderer/part-tabs.js");

test("a problem is shown by its share of the losses and of the wins", () => {
  const rows = sides({ in_losses: 6, losses: 8, in_wins: 1, wins: 4 });
  assert.deepEqual(rows.map((row) => [row.side, row.share]), [["loss", 75], ["win", 25]]);
});

test("a side with one match says nothing and is left out", () => {
  assert.deepEqual(sides({ in_losses: 4, losses: 6, in_wins: 1, wins: 1 }).map((row) => row.side), ["loss"]);
  assert.deepEqual(sides({ in_losses: 0, losses: 0, in_wins: 0, wins: 0 }), []);
});

test("arrow keys walk the parts in a circle, Home and End go to the ends", () => {
  assert.equal(nextTab("ArrowRight", 3, 4), 0);
  assert.equal(nextTab("ArrowLeft", 0, 4), 3);
  assert.equal(nextTab("Home", 2, 4), 0);
  assert.equal(nextTab("End", 0, 4), 3);
  assert.equal(nextTab("Enter", 1, 4), null);
  assert.equal(nextTab("ArrowRight", -1, 4), null);
});

test("the headline names only what clearly moved, deaths down being better", () => {
  const row = (delta, better) => ({ delta, better });
  const trend = { gpm: row(80, true), deaths: row(-2, true), winrate: row(-10, null), lh_10: row(-9, false), score: row(null, null) };
  assert.deepEqual(moves(trend), { better: ["gpm", "deaths"], worse: ["lh_10"] });
  assert.deepEqual(moves(undefined), { better: [], worse: [] });
});
