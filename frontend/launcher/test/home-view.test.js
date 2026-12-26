const test = require("node:test");
const assert = require("node:assert/strict");
const home = require("../renderer/home-view.js");

const row = (win, fields = {}) => ({ win, lh_10: 50, gpm: 500, deaths: 4, assists: 10, ...fields });

test("the form charts compare wins with losses, the newest match last", () => {
  const rows = [row(false, { lh_10: 30, gpm: 400, deaths: 9 }), row(true), row(null), row(false, { lh_10: 40, gpm: 380, deaths: 7 }), row(true, { lh_10: 60 })];
  const metrics = home.formMetrics(rows);
  assert.deepEqual(metrics.map((metric) => metric.key), ["lh_10", "gpm", "deaths"]);
  assert.deepEqual([metrics[0].win, metrics[0].loss], [55, 35]);
  // Matches without a result are left out; the list is newest first, the chart oldest first.
  assert.deepEqual(metrics[0].bars.map((bar) => bar.value), [60, 40, 50, 30]);
});

test("a support is compared by assists, and one win says nothing", () => {
  const support = [row(true, { lh_10: 5 }), row(false, { lh_10: 4 }), row(true, { lh_10: 9 }), row(false, { lh_10: 6 })];
  assert.equal(home.formMetrics(support)[0].key, "assists");
  assert.deepEqual(home.formMetrics([row(true), row(false), row(false)]), []);
  assert.deepEqual(home.formMetrics([]), []);
});

test("a number no match has is not drawn; missing ones are not zeros", () => {
  const rows = [row(true, { lh_10: null }), row(false, { lh_10: null }), row(true), row(false), row(true, { lh_10: 70 }), row(false, { lh_10: 30 })];
  const lh10 = home.formMetrics(rows)[0];
  assert.deepEqual([lh10.win, lh10.loss], [60, 40]);
  assert.equal(lh10.bars.at(-1).value, null);
  assert.ok(!home.formMetrics(rows.map((item) => ({ ...item, gpm: null }))).some((metric) => metric.key === "gpm"));
});

test("the next game: the chosen goal, then the last problem, then what went well", () => {
  const tip = { id: "farm_stall", title: "Farm stall", text: "3 last hits", drill: "Go to the wave" };
  const last = { hero: "Juggernaut", strength: { title: "Farm", text: "Good" } };
  assert.deepEqual([home.nextGame({ last, tip }).kind, home.nextGame({ last, tip }).action], ["tip", "Go to the wave"]);
  const focus = { id: "farm_stall", title: "Farm stall", drill: null, results: [] };
  assert.deepEqual([home.nextGame({ last, tip, focus }).kind, home.nextGame({ last, tip, focus }).action], ["focus", "Go to the wave"]);
  assert.equal(home.nextGame({ last, tip, focus: { ...focus, id: "deaths_high" } }).action, null);
  assert.equal(home.nextGame({ last, tip: null }).kind, "good");
  assert.equal(home.nextGame({ last: null }), null);
  assert.equal(home.nextGame(null), null);
});

test("a match row names the problem and when it was", () => {
  const t = (key) => key;
  const clock = (seconds) => `${seconds / 60}:00`;
  assert.equal(home.mainLine({ score: 31, main: { title: "Farm stall", from: 900, to: 1320 } }, t, clock), "Farm stall, 15:00–22:00");
  assert.equal(home.mainLine({ score: 40, main: { title: "Lane deaths", from: null, to: null } }, t, clock), "Lane deaths");
  assert.equal(home.mainLine({ score: 90, main: null }, t, clock), "recentClean");
  assert.equal(home.mainLine({ score: null, main: null }, t, clock), "recentNoReview");
});
