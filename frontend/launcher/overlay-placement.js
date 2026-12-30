// Pure geometry for the overlay window (no Electron, unit-tested).
//
// The card is placed relative to Dota's window, not the primary monitor: on a
// multi-monitor setup it follows the game to its screen, and in windowed mode
// it stays inside the game window. Without a Dota window (not running,
// minimized, focus tracking unavailable) the given fallback area is used.

const MARGIN = 24;
// The minimap and the hero panel take roughly the bottom 22% of the game.
const HUD_BOTTOM_SHARE = 0.24;
const PRESETS = ["left-center", "right-center", "bottom-center"];

function intersect(a, b) {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  if (right <= x || bottom <= y) {
    return null;
  }
  return { x, y, width: right - x, height: bottom - y };
}

/**
 * Area the presets are computed in.
 * @param {object|null} dotaRect  Dota's window in DIP (already converted from physical pixels)
 * @param {object|null} display   Electron display that contains most of dotaRect
 * @param {object} fallbackArea   work area used when there is no Dota window
 * @param {{width:number,height:number}} size overlay window size
 */
function anchorArea({ dotaRect, display, fallbackArea, size }) {
  if (!dotaRect || !display) {
    return fallbackArea;
  }
  // Fullscreen Dota covers the taskbar too, so clip to the full display bounds.
  const visible = intersect(dotaRect, display.bounds || display.workArea);
  if (!visible || visible.width < size.width + 2 * MARGIN || visible.height < size.height + 2 * MARGIN) {
    // A tiny game window cannot hold the card; use its monitor instead.
    return display.workArea || fallbackArea;
  }
  return visible;
}

function presetBounds(preset, area, size) {
  const { width, height } = size;
  let x = area.x + area.width - width - MARGIN;
  let y = area.y + Math.round((area.height - height) / 2);
  if (preset === "left-center") {
    x = area.x + MARGIN;
  } else if (preset === "bottom-center") {
    x = area.x + Math.round((area.width - width) / 2);
    y = area.y + area.height - Math.round(area.height * HUD_BOTTOM_SHARE) - height;
  }
  return { x: Math.round(x), y: Math.round(y), width, height };
}

// The window before 0.68, at the normal size: hand-placed cards were saved
// without its height.
const OLD_WINDOW = { width: 420, height: 212 };

// Where a hand-placed window goes now. The cards stand at the window's bottom,
// so the saved bottom edge is kept when the window's height has changed.
function customOrigin(saved, size) {
  const x = Number(saved?.x) || 0;
  const y = Number(saved?.y) || 0;
  const height = Number(saved?.height) || Math.round((OLD_WINDOW.height * size.width) / OLD_WINDOW.width);
  return { x, y: y + height - size.height };
}

// A hand-placed card must stay reachable after a monitor is unplugged or the
// resolution changes: at least a 48x48 piece of it has to be on some display.
const REACHABLE = 48;

function isReachable(bounds, displayAreas) {
  return displayAreas.some((area) => {
    const visible = intersect(bounds, area);
    return Boolean(visible && visible.width >= REACHABLE && visible.height >= REACHABLE);
  });
}

// Where the window goes while the card is dragged in Move mode. The cards stand
// at the bottom of a taller window whose top part is transparent. A native drag
// (-webkit-app-region) cannot work with that on Windows: it keeps the window's
// top on the screen, so the card never got closer to the top than the empty
// band above it. The window follows the cursor instead (overlay-window.js), and
// only what is drawn, from contentTop (DIP from the window's top) to its bottom,
// has to stay inside the work area of the display under the cursor; the empty
// band may go above that display. A card moved to the top stays reachable
// (isReachable) because the whole card is still on the display.
function dragBounds({ cursor, grab, size, contentTop, areas }) {
  const { width, height } = size;
  const top = Math.min(Math.max(Math.round(Number(contentTop) || 0), 0), Math.max(height - REACHABLE, 0));
  let x = cursor.x - grab.x;
  let y = cursor.y - grab.y;
  const area = areaAt(cursor, areas || []);
  if (area) {
    x = clampTo(x, area.x, area.x + area.width - width);
    y = clampTo(y, area.y - top, area.y + area.height - height);
  }
  return { x: Math.round(x), y: Math.round(y), width, height };
}

// A value inside [min, max]; when the area is smaller than the window, its
// start wins, as for presets.
function clampTo(value, min, max) {
  return Math.max(min, Math.min(value, Math.max(min, max)));
}

// The area holding the point, else the nearest one (the cursor can be in a gap
// between monitors of different sizes).
function areaAt(point, areas) {
  let best = null;
  let bestDistance = Infinity;
  for (const area of areas) {
    if (!area) {
      continue;
    }
    const dx = Math.max(area.x - point.x, 0, point.x - (area.x + area.width - 1));
    const dy = Math.max(area.y - point.y, 0, point.y - (area.y + area.height - 1));
    const distance = dx * dx + dy * dy;
    if (distance < bestDistance) {
      best = area;
      bestDistance = distance;
    }
  }
  return best;
}

// Linux/X11: the watcher reports X pixels, Electron places windows in DIP and
// has no screenToDipRect there. Chromium on X11 scales every display by one
// factor, so DIP = pixels / scaleFactor; the display holding the window's
// centre (its bounds scaled back to pixels) decides, else the first one.
function physicalRectToDip(rect, displays) {
  const list = (displays || []).filter((display) => display && display.bounds);
  if (!rect || !list.length) {
    return rect;
  }
  const factorOf = (display) => (Number(display.scaleFactor) > 0 ? Number(display.scaleFactor) : 1);
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const holder =
    list.find((display) => {
      const f = factorOf(display);
      const b = display.bounds;
      return cx >= b.x * f && cx < (b.x + b.width) * f && cy >= b.y * f && cy < (b.y + b.height) * f;
    }) || list[0];
  const factor = factorOf(holder);
  if (factor === 1) {
    return rect;
  }
  return {
    x: Math.round(rect.x / factor),
    y: Math.round(rect.y / factor),
    width: Math.round(rect.width / factor),
    height: Math.round(rect.height / factor)
  };
}

function sameBounds(a, b) {
  return Boolean(a && b) && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

module.exports = { MARGIN, PRESETS, anchorArea, customOrigin, dragBounds, intersect, isReachable, physicalRectToDip, presetBounds, sameBounds };
