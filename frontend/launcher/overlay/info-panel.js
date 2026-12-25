// What the panel under the card says (0.68): the next item of the build, the last
// hits against a good pace, the next events. Pure, so the rules run in node
// tests; loaded as a plain script by the overlay (window.OverlayInfoPanel).
// Facts come from the backend (app/overlay_panel.py, map_hints.timer_strip); a
// fact it did not send is not drawn.
(function attach(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.OverlayInfoPanel = api;
  }
})(typeof self !== "undefined" ? self : this, () => {
  const SOON_SECONDS = 10;
  const CREEP_STATES = new Set(["ahead", "near", "behind"]);

  function countdown(seconds) {
    const value = Math.max(0, Math.round(Number(seconds) || 0));
    return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
  }

  // The item's second line: its parts are all bought, else the usual minute,
  // else what is left to buy.
  function itemNote(item, tr) {
    if (item.gold_left === 0) return tr("itemReady");
    if (Number.isFinite(item.usual_minute) && item.usual_minute > 0) return tr("itemMinute", item.usual_minute);
    return Number.isFinite(item.gold_left) ? tr("itemGold", item.gold_left) : "";
  }

  // {item, creeps, timers} to draw, each null or empty when there is nothing to
  // say or the player switched it off (config: item, creeps, timers).
  function panelView(data, config, tr) {
    const facts = (data && data.panel) || {};
    const next = config.item === false ? null : facts.next_item;
    const farm = config.creeps === false ? null : facts.creeps;
    const rows = config.timers === false || !Array.isArray(data?.timer_strip) ? [] : data.timer_strip;
    return {
      item: next && next.key && next.name ? { key: next.key, name: next.name, note: itemNote(next, tr) } : null,
      creeps:
        farm && [farm.last_hits, farm.usual, farm.diff].every(Number.isFinite)
          ? {
              count: String(farm.last_hits),
              // A real minus: the hyphen is hard to see next to digits.
              diff: farm.diff > 0 ? `+${farm.diff}` : farm.diff < 0 ? `\u2212${-farm.diff}` : tr("creepsEven"),
              state: CREEP_STATES.has(farm.state) ? farm.state : "near",
              word: tr("creeps", farm.usual)
            }
          : null,
      timers: rows
        .filter((row) => row && row.label)
        .map((row) => ({
          kind: row.kind || "event",
          label: row.label,
          left: countdown(row.in_seconds),
          soon: Number(row.in_seconds) <= SOON_SECONDS
        }))
    };
  }

  // The map hint that waits behind an advice card, unless its event is already
  // counted down in the panel («roshan_window@…» and the roshan timer).
  function waitingHint(hint, timers) {
    if (!hint || !hint.title) return null;
    const id = String(hint.id || "");
    const shown = timers.some((row) => row.kind !== "event" && id.startsWith(row.kind.replace(/_maybe$/, "")));
    return shown ? null : hint;
  }

  // «in 18 s» after a hint's title: only a near event, and not when the title
  // already says the number («Aegis: 30 s left»).
  function hintSeconds(hint) {
    const seconds = hint?.in_seconds;
    if (!Number.isFinite(seconds) || seconds > 60) return null;
    const left = Math.max(0, Math.round(seconds));
    return new RegExp(`(^|\\D)${left}(\\D|$)`).test(String(hint.title)) ? null : left;
  }

  // A timer's own card counts its event down: the panel does not repeat it.
  function otherTimers(timers, event) {
    return event ? timers.filter((row) => row.kind !== event) : timers;
  }

  // A text one step shorter: without its last line, else without its last
  // sentence; null when one sentence is left. A reason that does not fit ends on
  // a whole thought, not in the middle of one.
  function shorterText(text) {
    const lines = String(text || "").split("\n");
    if (lines.length > 1) return lines.slice(0, -1).join("\n");
    const sentences = lines[0].split(/(?<=[.!?…])\s+(?=\p{Lu}|\d|~)/u);
    return sentences.length > 1 ? sentences.slice(0, -1).join(" ") : null;
  }

  return { countdown, panelView, waitingHint, hintSeconds, otherTimers, shorterText };
});
