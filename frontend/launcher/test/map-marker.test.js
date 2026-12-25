const assert = require("node:assert/strict");
const test = require("node:test");

const { MAP_SRC, markerLayout } = require("../overlay/map-marker");

const inMiddle = (spot) => spot.x >= 10 && spot.x <= 90 && spot.y >= 10 && spot.y <= 90;

// A map point back from its place in the piece: the art and the marks agree.
const onMap = (layout, spot) => [
  (spot.x - layout.art.left) / layout.art.size,
  (spot.y - layout.art.top) / layout.art.size
];

test("a near place is shown close up, both points in the middle part", () => {
  const layout = markerLayout({ target: [0.6, 0.74], player: [0.53, 0.7], kind: "farm" });
  assert.equal(MAP_SRC, "dota-asset://map/detailed_740");
  assert.ok(layout.art.size > 400, "at most a quarter of the map");
  assert.ok(inMiddle(layout.target) && inMiddle(layout.player));
  const [left, top] = onMap(layout, layout.target);
  assert.ok(Math.abs(left - 0.6) < 0.002 && Math.abs(top - 0.74) < 0.002);
  assert.ok(layout.player.x < layout.target.x && layout.player.y < layout.target.y);
});

test("the way stops at the ring and is left out when the two marks touch", () => {
  const layout = markerLayout({ target: [0.6, 0.7], player: [0.5, 0.7] });
  assert.equal(layout.way.y, layout.target.y);
  assert.ok(layout.way.x < layout.target.x - 9 && layout.way.x > layout.player.x);
  assert.equal(markerLayout({ target: [0.6, 0.7], player: [0.61, 0.7] }).way, null);
  assert.equal(markerLayout({ target: [0.6, 0.7] }).way, null);
});

test("a far place widens the piece instead of dropping a point", () => {
  for (const [target, player] of [
    [[0.95, 0.05], [0.05, 0.95]],
    [[0.02, 0.5], [0.45, 0.5]],
    [[0, 0], [1, 1]],
    [[0.01, 0.99], [0.03, 0.97]],
    [[0.5, 0.5], [0.5, 0.5]]
  ]) {
    const layout = markerLayout({ target, player, kind: "danger" });
    for (const [spot, given] of [[layout.target, target], [layout.player, player]]) {
      const [left, top] = onMap(layout, spot);
      assert.ok(Math.abs(left - given[0]) < 0.003 && Math.abs(top - given[1]) < 0.003);
      assert.ok(inMiddle(spot), `${given} at ${spot.x}, ${spot.y}`);
    }
  }
});

test("no target, no map; a broken player point only drops the player's dot", () => {
  assert.equal(markerLayout(null), null);
  assert.equal(markerLayout({ player: [0.5, 0.5] }), null);
  assert.equal(markerLayout({ target: [1.2, 0.5] }), null);
  assert.equal(markerLayout({ target: ["0.5", 0.5] }), null);
  const layout = markerLayout({ target: [0.4, 0.5], player: [NaN, 0.1], kind: "whatever" });
  assert.equal(layout.player, null);
  assert.equal(layout.kind, "farm");
  assert.deepEqual(layout.target, { x: 50, y: 50 });
});

test("a rune card: both river spots in the piece, in the rune's own colour", () => {
  const layout = markerLayout({ target: [0.62, 0.6], others: [[0.35, 0.38], "bad", [2, 0]], player: [0.6, 0.7], kind: "power_rune" });
  assert.equal(layout.others.length, 1);
  assert.ok(inMiddle(layout.others[0]) && inMiddle(layout.target) && inMiddle(layout.player));
  assert.equal(layout.kind, "power_rune");
  assert.equal(markerLayout({ target: [0.5, 0.5], kind: "bounty_rune" }).kind, "bounty_rune");
  assert.deepEqual(markerLayout({ target: [0.5, 0.5], others: "x" }).others, []);
});

test("several other spots are drawn only where the piece shows them", () => {
  const layout = markerLayout({ target: [0.2, 0.2], others: [[0.22, 0.24], [0.8, 0.8], [0.9, 0.1]], player: [0.25, 0.25], kind: "bounty_rune" });
  assert.equal(layout.others.length, 1);
});
