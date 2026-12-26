"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const story = require("../renderer/match-story.js");

const { stages, storyMoments, firstMoment, trace } = story;

const ramp = (minutes, step) => Array.from({ length: minutes + 1 }, (_, i) => i * step);

function analysis(overrides = {}) {
  return {
    series: {
      last_hits: ramp(38, 3),
      last_hits_target: ramp(38, 5),
      gold: ramp(38, 400),
      gold_target: ramp(38, 500),
      deaths: [240, 600, 1500, 2280],
      items: [{ t: 599, key: "power_treads" }, { t: 1560, key: "maelstrom" }]
    },
    improvements: [
      { id: "lh10_low", section: "laning", title: "lane", params: {} },
      { id: "farm_stall", section: "farm", title: "stall", params: { from: 15, to: 22 } },
      { id: "death_streak", section: "survival", title: "streak", params: { from: 2000, to: 2240 } },
      { id: "gpm_low", section: "farm", title: "whole match", params: {} }
    ],
    ...overrides
  };
}

test("each stage counts only what was gained inside it", () => {
  const rows = stages(analysis());
  assert.deepEqual(rows.map(({ id, from, to, lh, lhPace, gold, goldPace }) => [id, from, to, lh, lhPace, gold, goldPace]), [
    ["lane", 0, 10, 30, 50, 4000, 5000],
    ["mid", 10, 25, 45, 75, 6000, 7500],
    ["late", 25, 38, 39, 65, 5200, 6500]
  ]);
  // A death on the border belongs to one stage; the last second to the last one.
  assert.deepEqual(rows.map((row) => row.deaths), [1, 1, 2]);
  assert.deepEqual(rows.map((row) => row.items.map((item) => item.key)), [["power_treads"], [], ["maelstrom"]]);
  assert.deepEqual(rows.map((row) => row.findings.map((finding) => finding.id)), [["lh10_low"], ["farm_stall"], ["death_streak"]]);
});

test("a short match has no empty stage and unknown minutes stay unknown", () => {
  const short = analysis({ series: { last_hits: ramp(26, 3), last_hits_target: ramp(26, 5), gold: [], gold_target: [] }, improvements: [] });
  short.series.last_hits[10] = null;
  const rows = stages(short);
  assert.deepEqual(rows.map((row) => row.id), ["lane", "mid"]);
  assert.deepEqual(rows.map((row) => row.lh), [null, null]);
  assert.equal(rows[0].gold, null);
  assert.deepEqual(stages({}), []);
});

test("moments keep the death review's facts once, in time order", () => {
  const moments = storyMoments({
    death_review: { deaths: [{ t: 700, killer: "Axe", notes: ["alone"] }] },
    moments: [{ t: 900, type: "item", item: "Maelstrom" }, { t: 700, type: "death", killer: "Axe" }, { t: 60, type: "buyback" }]
  });
  assert.deepEqual(moments.map((moment) => moment.key), ["buyback-60", "death-700", "item-900"]);
  assert.deepEqual(moments[1].notes, ["alone"]);
  assert.equal(firstMoment(moments).key, "death-700");
  // Without a death review the plain deaths stay.
  assert.deepEqual(storyMoments({ moments: [{ t: 5, type: "death", killer: "Lina" }] }).map((moment) => moment.killer), ["Lina"]);
  assert.equal(firstMoment([]), null);
});

test("the walk to a moment is the minute before it, a stall shows all of it", () => {
  const path = Array.from({ length: 20 }, (_, i) => ({ t: i * 15, x: i, y: i }));
  assert.deepEqual(trace(path, { type: "death", t: 120 }).map((point) => point.t), [60, 75, 90, 105, 120]);
  assert.deepEqual(trace(path, { type: "farm_stall", t: 30, to: 75 }).map((point) => point.t), [30, 45, 60, 75]);
  assert.deepEqual(trace(undefined, { type: "death", t: 1 }), []);
});

test("the verdict leads with a stretch of the match and names what it cost", () => {
  // `lead` is the backend's choice, shared with Home and the match list.
  const analysis = {
    lead: "farm_stall",
    focus: ["peer_gpm_behind", "farm_stall"],
    improvements: [
      { id: "peer_gpm_behind", params: {} },
      { id: "farm_stall", params: { from: 2, to: 4, last_hits: 1 } }
    ],
    series: { last_hits: [0, 5, 10, 10, 11], last_hits_target: [0, 6, 11, 17, 22] }
  };
  const main = story.verdict(analysis);
  assert.deepEqual([main.finding.id, main.from, main.to, main.behind], ["farm_stall", 120, 240, 10]);
  // Without such a stretch the first thing to change leads; a clean match has none.
  assert.equal(story.verdict({ ...analysis, lead: "peer_gpm_behind", focus: ["peer_gpm_behind"] }).from, null);
  assert.equal(story.verdict({ focus: [], improvements: [] }), null);
});

test("deaths without a time are unknown, never zero", () => {
  const minutes = Array.from({ length: 21 }, (_, minute) => minute);
  const analysis = { headline: { deaths: 5 }, series: { minutes, last_hits: minutes, deaths: [] } };
  assert.equal(story.untimedDeaths(analysis), 5);
  assert.deepEqual(story.stages(analysis).map((stage) => stage.deaths), [null, null]);
  analysis.series.deaths = [60, 120, 700, 800, 900];
  assert.equal(story.untimedDeaths(analysis), 0);
  assert.deepEqual(story.stages(analysis).map((stage) => stage.deaths), [2, 3]);
});

test("what a death cost needs a full three minutes after it", () => {
  const series = { last_hits: [0, 5, 6, 8, 9, 14], last_hits_target: [0, 5, 11, 16, 22, 27] };
  assert.deepEqual(story.aftermath(series, 70), { lh: 8, pace: 16, minutes: 3 });
  assert.equal(story.aftermath(series, 200), null);
  assert.equal(story.aftermath({}, 70), null);
});

test("a walk is split between the halves of the map for either team", () => {
  const walk = Array.from({ length: 9 }, (_, i) => ({ t: i * 60, x: i < 6 ? 20000 : 10000, y: i < 6 ? 20000 : 10000 }));
  assert.deepEqual(story.halves(walk, true), { own: 3, river: 0, enemy: 5 });
  assert.deepEqual(story.halves(walk, false), { own: 5, river: 0, enemy: 3 });
  assert.equal(story.halves(walk.slice(0, 3), true), null);
  assert.equal(story.halves(walk, undefined), null);
});

test("the hero of most deaths is named, an even split is not a pattern", () => {
  const by = (...killers) => killers.map((killer) => ({ killer }));
  assert.deepEqual(story.mainKiller(by("Axe", "Lina", "Lina", "Lina")), { hero: "Lina", count: 3, total: 4 });
  assert.equal(story.mainKiller(by("Axe", "Lina")), null);
  assert.equal(story.mainKiller(by("Axe", "Axe", "Lina", "Lina")), null);
  assert.equal(story.mainKiller([]), null);
});

test("the readout agrees with the line between two minutes", () => {
  assert.equal(story.valueAt([0, 6, 12], 90), 9);
  assert.equal(story.valueAt([0, 6, 12], 120), 12);
  assert.equal(story.valueAt([0, 6, null], 90), 6);
  assert.equal(story.valueAt([0, 6], 300), null);
  assert.equal(story.valueAt(undefined, 60), null);
});

test("two lane deaths are marked from the first to the last", () => {
  const improvements = [{ id: "lane_deaths", section: "laning", params: { count: 2, times: [274, 311] } }];
  const main = story.verdict({ focus: ["lane_deaths"], improvements });
  assert.deepEqual([main.from, main.to, main.behind], [274, 311, null]);
});

test("a chosen moment replaces the panel, not the print copy in the list", () => {
  const source = require("node:fs").readFileSync(require.resolve("../renderer/match-story.js"), "utf8");
  // Every row of the list carries a hidden .story-detail for the PDF.
  assert.doesNotMatch(source, /querySelector\((["'`])(?!\.story-grid > )[^"'`]*\.story-detail/);
});
