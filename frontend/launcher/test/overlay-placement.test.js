const assert = require("node:assert/strict");
const test = require("node:test");

const { MARGIN, anchorArea, customOrigin, dragBounds, isReachable, physicalRectToDip, presetBounds } = require("../overlay-placement");

const SIZE = { width: 420, height: 140 };
const PRIMARY = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 } };
const SECOND = {
  id: 2,
  bounds: { x: 1920, y: -200, width: 2560, height: 1440 },
  workArea: { x: 1920, y: -200, width: 2560, height: 1400 }
};

test("without a Dota window the fallback area is used", () => {
  assert.deepEqual(anchorArea({ dotaRect: null, display: null, fallbackArea: PRIMARY.workArea, size: SIZE }), PRIMARY.workArea);
});

test("fullscreen Dota on the second monitor anchors the card there", () => {
  const area = anchorArea({ dotaRect: SECOND.bounds, display: SECOND, fallbackArea: PRIMARY.workArea, size: SIZE });
  assert.deepEqual(area, SECOND.bounds);
  const right = presetBounds("right-center", area, SIZE);
  assert.equal(right.x, 1920 + 2560 - 420 - MARGIN);
  assert.equal(right.y, -200 + Math.round((1440 - 140) / 2));
  const left = presetBounds("left-center", area, SIZE);
  assert.equal(left.x, 1920 + MARGIN);
});

test("windowed Dota keeps the card inside the game window", () => {
  const dotaRect = { x: 300, y: 100, width: 1280, height: 720 };
  const area = anchorArea({ dotaRect, display: PRIMARY, fallbackArea: PRIMARY.workArea, size: SIZE });
  assert.deepEqual(area, dotaRect);
  const bottom = presetBounds("bottom-center", area, SIZE);
  assert.equal(bottom.x, 300 + Math.round((1280 - 420) / 2));
  // Above the minimap / hero panel (bottom 24% of the game window).
  assert.ok(bottom.y + bottom.height <= 100 + 720 - Math.round(720 * 0.24));
});

test("a game window hanging off the screen is clipped to its monitor", () => {
  const dotaRect = { x: -200, y: 0, width: 1600, height: 900 };
  const area = anchorArea({ dotaRect, display: PRIMARY, fallbackArea: PRIMARY.workArea, size: SIZE });
  assert.deepEqual(area, { x: 0, y: 0, width: 1400, height: 900 });
});

test("a tiny game window falls back to its monitor's work area", () => {
  const dotaRect = { x: 2000, y: 0, width: 400, height: 300 };
  const area = anchorArea({ dotaRect, display: SECOND, fallbackArea: PRIMARY.workArea, size: SIZE });
  assert.deepEqual(area, SECOND.workArea);
});

test("hand-placed positions must stay reachable", () => {
  const areas = [PRIMARY.workArea, SECOND.workArea];
  assert.equal(isReachable({ x: 3000, y: 100, ...SIZE }, areas), true);
  assert.equal(isReachable({ x: 3000, y: 100, ...SIZE }, [PRIMARY.workArea]), false, "second monitor unplugged");
  assert.equal(isReachable({ x: 1900, y: 1030, ...SIZE }, [PRIMARY.workArea]), false, "only a sliver visible");
});

test("X11 pixels become DIP by the display scale factor (Linux has no screenToDipRect)", () => {
  const rect = { x: 0, y: 0, width: 2560, height: 1440 };
  assert.deepEqual(physicalRectToDip(rect, [{ ...PRIMARY, scaleFactor: 1 }]), rect, "1x is untouched");
  const hidpi = { id: 1, scaleFactor: 2, bounds: { x: 0, y: 0, width: 1920, height: 1080 } };
  assert.deepEqual(physicalRectToDip({ x: 100, y: 50, width: 3840, height: 2160 }, [hidpi]), {
    x: 50,
    y: 25,
    width: 1920,
    height: 1080
  });
  // A window on the second monitor: its centre picks the display, not the first one.
  const second = { id: 2, scaleFactor: 1.25, bounds: { x: 1536, y: 0, width: 1536, height: 864 } };
  const first = { id: 1, scaleFactor: 1.25, bounds: { x: 0, y: 0, width: 1536, height: 864 } };
  assert.deepEqual(physicalRectToDip({ x: 2400, y: 0, width: 1600, height: 900 }, [first, second]), {
    x: 1920,
    y: 0,
    width: 1280,
    height: 720
  });
  assert.equal(physicalRectToDip(null, [hidpi]), null);
  assert.deepEqual(physicalRectToDip(rect, []), rect);
});

test("a card placed by hand keeps its bottom edge when the window grows", () => {
  const size = { width: 420, height: 300 };
  // Saved before 0.68: no height, the window was 212 px.
  assert.deepEqual(customOrigin({ x: 40, y: 500 }, size), { x: 40, y: 412 });
  // The large card: both windows scale by 1.25.
  assert.deepEqual(customOrigin({ x: 40, y: 500 }, { width: 525, height: 375 }), { x: 40, y: 390 });
  // Saved since: the height is known.
  assert.deepEqual(customOrigin({ x: 40, y: 412, height: 300 }, size), { x: 40, y: 412 });
  assert.deepEqual(customOrigin(null, size), { x: 0, y: -88 });
});

// R-PSYUXB: 2560x1440 at 125% is 2048x1152 DIP; the 420x300 window has its card
// at the bottom (here the drawn part starts 180 px from the window's top).
const SCALED = { x: 0, y: 0, width: 2048, height: 1112 };
const WINDOW = { width: 420, height: 300 };

test("a dragged card reaches the top of the screen, the empty band goes above it", () => {
  const grab = { x: 200, y: 240 };
  // The cursor at the very top: the card's top lands on the screen's top edge.
  const top = dragBounds({ cursor: { x: 1835, y: 0 }, grab, size: WINDOW, contentTop: 180, areas: [SCALED] });
  assert.deepEqual(top, { x: 1628, y: -180, ...WINDOW });
  assert.equal(top.y + 180, 0, "the drawn card starts at the screen's top");
  // Saved and loaded again: the same place, still reachable.
  const saved = { x: top.x, y: top.y, height: WINDOW.height };
  const loaded = { ...customOrigin(saved, WINDOW), ...WINDOW };
  assert.deepEqual(loaded, top);
  assert.equal(isReachable(loaded, [SCALED]), true);
  // Freely between the edges, the window follows the cursor exactly.
  assert.deepEqual(dragBounds({ cursor: { x: 1000, y: 500 }, grab, size: WINDOW, contentTop: 180, areas: [SCALED] }), {
    x: 800,
    y: 260,
    ...WINDOW
  });
});

test("a dragged card stays on the display under the cursor", () => {
  const grab = { x: 200, y: 240 };
  // Past the right and the bottom edge: the whole window stays inside.
  assert.deepEqual(dragBounds({ cursor: { x: 2040, y: 1110 }, grab, size: WINDOW, contentTop: 180, areas: [SCALED] }), {
    x: 2048 - 420,
    y: 1112 - 300,
    ...WINDOW
  });
  // Onto the second monitor (above the first one's top): that monitor's edges count.
  const areas = [PRIMARY.workArea, SECOND.workArea];
  const second = dragBounds({ cursor: { x: 3000, y: -190 }, grab, size: WINDOW, contentTop: 180, areas });
  assert.deepEqual(second, { x: 2800, y: -200 - 180, ...WINDOW });
  assert.equal(isReachable(second, areas), true);
  // In the gap between monitors of different heights: the nearest one.
  const gap = dragBounds({ cursor: { x: 1000, y: -150 }, grab, size: WINDOW, contentTop: 180, areas });
  assert.equal(gap.y, 0 - 180);
});

test("drag limits ignore nonsense from the page and keep 48 px of the window", () => {
  const grab = { x: 0, y: 0 };
  const area = [SCALED];
  // No content top (or a negative one): the window's top is the limit, as before.
  assert.equal(dragBounds({ cursor: { x: 10, y: -50 }, grab, size: WINDOW, contentTop: undefined, areas: area }).y, 0);
  assert.equal(dragBounds({ cursor: { x: 10, y: -50 }, grab, size: WINDOW, contentTop: -40, areas: area }).y, 0);
  // A content top past the window: at least 48 px of it stay on the screen.
  assert.equal(dragBounds({ cursor: { x: 10, y: -999 }, grab, size: WINDOW, contentTop: 1000, areas: area }).y, 48 - 300);
  // No displays known: the cursor decides alone.
  assert.deepEqual(dragBounds({ cursor: { x: 5, y: 6 }, grab, size: WINDOW, contentTop: 0, areas: [] }), { x: 5, y: 6, ...WINDOW });
});
