// The piece of the minimap on a hint card: where the card points (the farm target, an
// attacked building, a fight, enemy summons, the nearest rune spot) and where the player is now, over
// the game's minimap art (dota-asset://map/detailed_740, cached by the
// launcher; a dark square until it loads). The backend sends both points as
// [left, top] shares of the picture (map_hints.map_point). Pure layout, so it
// runs in node tests; loaded as a plain script by the overlay (window.OverlayMapMarker).
(function attach(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.OverlayMapMarker = api;
  }
})(typeof self !== "undefined" ? self : this, () => {
  const MAP_SRC = "dota-asset://map/detailed_740";
  // farm and danger cards, and the timers with a place (map_timers.json spots):
  // each drawn in its own colour (styles.css), the same as its timer.
  const KINDS = new Set(["farm", "danger", "water_rune", "power_rune", "bounty_rune", "wisdom_shrine", "lotus", "tormentor"]);
  const MAX_OTHERS = 3;
  const RING = 10; // the target ring's radius with its stroke, in percent
  // The piece's side as a share of the map: close enough to see the trees, and
  // wider when the points are far apart, so they never leave its middle part.
  const NEAREST = 0.18;
  const WIDEST_CLOSE_UP = 0.34;
  const ALONE = 0.28;
  const MIDDLE = 0.56;
  // At the map's edge the piece may pass it by this share: a point in the
  // corner of the map is not drawn in the corner of the piece.
  const OVERHANG = 0.16;
  // Points in two far corners: the whole map with room around it.
  const WHOLE = 1.45;

  function point(value) {
    if (!Array.isArray(value) || value.length !== 2) return null;
    const [left, top] = value;
    if (!Number.isFinite(left) || !Number.isFinite(top)) return null;
    if (left < 0 || left > 1 || top < 0 || top > 1) return null;
    return [left, top];
  }

  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const round = (value) => Math.round(value * 10) / 10;

  // The square piece that holds the points: {side, left, top} in map shares.
  function piece(points) {
    const lefts = points.map((spot) => spot[0]);
    const tops = points.map((spot) => spot[1]);
    const span = Math.max(Math.max(...lefts) - Math.min(...lefts), Math.max(...tops) - Math.min(...tops));
    const near = points.length > 1 ? clamp(span * 3, NEAREST, WIDEST_CLOSE_UP) : ALONE;
    const side = Math.min(WHOLE, Math.max(near, span / MIDDLE));
    const origin = (values) => {
      if (side >= 1) return (1 - side) / 2;
      const middle = (Math.min(...values) + Math.max(...values)) / 2;
      const over = side * OVERHANG;
      return clamp(middle - side / 2, -over, 1 - side + over);
    };
    return { side, left: origin(lefts), top: origin(tops) };
  }

  // The dashed way from the player to the ring's edge; null when they touch.
  function way(from, to) {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (length < RING + 8) return null;
    const share = (length - RING) / length;
    return { x: round(from.x + (to.x - from.x) * share), y: round(from.y + (to.y - from.y) * share) };
  }

  // {target, others, player (or null), way, kind, art} or null: no target, no map.
  // Points are percent of the piece; art is the whole map's place under it (its
  // width, left and top in percent of the piece). others: the event's other
  // spots, only those inside the piece. A single other spot (a power rune is on
  // one of two) is always inside.
  function markerLayout(marker) {
    if (!marker || typeof marker !== "object") return null;
    const target = point(marker.target);
    if (!target) return null;
    const player = point(marker.player);
    const others = Array.isArray(marker.others) ? marker.others.map(point).filter(Boolean).slice(0, MAX_OTHERS) : [];
    const { side, left, top } = piece([target, player, ...(others.length === 1 ? others : [])].filter(Boolean));
    const place = (spot) => ({ x: round(((spot[0] - left) / side) * 100), y: round(((spot[1] - top) / side) * 100) });
    const to = place(target);
    const from = player ? place(player) : null;
    return {
      target: to,
      others: others.map(place).filter((spot) => spot.x > 0 && spot.x < 100 && spot.y > 0 && spot.y < 100),
      player: from,
      way: from ? way(from, to) : null,
      kind: KINDS.has(marker.kind) ? marker.kind : "farm",
      art: { size: round(100 / side), left: round((-left / side) * 100), top: round((-top / side) * 100) }
    };
  }

  return { MAP_SRC, markerLayout };
});
