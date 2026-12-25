const test = require("node:test");
const assert = require("node:assert/strict");
const { countdown, panelView, waitingHint, hintSeconds, otherTimers, shorterText } = require("../overlay/info-panel");

const tr = (key, value) => (value === undefined ? key : `${key}:${value}`);
const DATA = {
  panel: {
    next_item: { key: "manta", name: "Manta Style", gold_left: 1200, usual_minute: 20 },
    creeps: { last_hits: 98, usual: 120, diff: -22, state: "behind" }
  },
  timer_strip: [
    { kind: "water_rune", label: "Water rune", in_seconds: 9.6 },
    { kind: "bounty_rune", label: "Bounty", in_seconds: 77 }
  ]
};

test("the panel draws the item, the last hits and the timers it was sent", () => {
  const view = panelView(DATA, {}, tr);
  assert.deepEqual(view.item, { key: "manta", name: "Manta Style", note: "itemMinute:20" });
  assert.deepEqual(view.creeps, { count: "98", diff: "\u221222", state: "behind", word: "creeps:120" });
  assert.deepEqual(view.timers.map((row) => [row.left, row.soon]), [["0:10", true], ["1:17", false]]);
});

test("a fact that was not sent or was switched off is not drawn", () => {
  assert.deepEqual(panelView(null, {}, tr), { item: null, creeps: null, timers: [] });
  assert.deepEqual(panelView(DATA, { item: false, creeps: false, timers: false }, tr), { item: null, creeps: null, timers: [] });
  const partial = { panel: { next_item: { key: "manta" }, creeps: { last_hits: 5, diff: null, usual: 9 } } };
  assert.deepEqual(panelView(partial, {}, tr), { item: null, creeps: null, timers: [] });
});

test("the item's second line: all bought, else the usual minute, else the gold left", () => {
  const note = (item) => panelView({ panel: { next_item: { key: "bfury", name: "Battle Fury", ...item } } }, {}, tr).item.note;
  assert.equal(note({ gold_left: 0, usual_minute: 14 }), "itemReady");
  assert.equal(note({ gold_left: 900, usual_minute: 14 }), "itemMinute:14");
  assert.equal(note({ gold_left: 900, usual_minute: null }), "itemGold:900");
  assert.equal(note({ gold_left: null }), "");
});

test("last hits: a plus ahead, words when even", () => {
  const diff = (value) => panelView({ panel: { creeps: { last_hits: 50, usual: 50 - value, diff: value, state: "near" } } }, {}, tr).creeps.diff;
  assert.equal(diff(7), "+7");
  assert.equal(diff(0), "creepsEven");
});

test("one event is not counted down twice", () => {
  const timers = panelView(DATA, {}, tr).timers;
  assert.equal(waitingHint({ id: "water_rune@240", title: "Water rune" }, timers), null);
  assert.equal(waitingHint({ id: "missing-lina", title: "Lina is missing" }, timers).title, "Lina is missing");
  assert.deepEqual(otherTimers(timers, "water_rune").map((row) => row.kind), ["bounty_rune"]);
  assert.equal(otherTimers(timers, "").length, 2);
});

test("seconds after a hint's title: near events only, never the same number twice", () => {
  assert.equal(hintSeconds({ title: "Power rune", in_seconds: 18.2 }), 18);
  assert.equal(hintSeconds({ title: "Aegis: 30 s left", in_seconds: 30 }), null);
  assert.equal(hintSeconds({ title: "Tormentor", in_seconds: 90 }), null);
  assert.equal(hintSeconds({ title: "Tip" }), null);
});

test("a text too long for the card loses whole lines, then whole sentences", () => {
  assert.equal(shorterText("Перша.\nДруга."), "Перша.");
  assert.equal(shorterText("HP 32%, вежа поруч. Відійдіть. ~9 с ходьби."), "HP 32%, вежа поруч. Відійдіть.");
  assert.equal(shorterText("One long sentence, e.g. this one"), null);
  assert.equal(shorterText(""), null);
});

test("countdown reads like the game clock", () => {
  assert.equal(countdown(130), "2:10");
  assert.equal(countdown(-3), "0:00");
});
