// Move mode (Ctrl+Alt+L, Settings → Advice card → Move): a press on the card
// asks the main process to move the window after the cursor until the button is
// up (0.69.1, overlay-window.js startDrag). It replaced -webkit-app-region:
// drag, with which Windows kept the window's top on the screen, and the card,
// standing at the bottom of the window, never reached the top of the screen.
// Loaded as a plain script by the overlay (window.OverlayCardDrag); the node
// tests use fake elements.
(function attach(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.OverlayCardDrag = api;
  }
})(typeof self !== "undefined" ? self : this, () => {
  // Where the drawn part (the card and the panel under it) starts, in page
  // pixels from the top. Hidden parts have no box.
  function contentTop(parts, viewportHeight) {
    let top = Infinity;
    for (const part of parts) {
      const box = part?.getBoundingClientRect?.();
      if (box && box.height > 0 && box.width > 0) {
        top = Math.min(top, box.top);
      }
    }
    return Number.isFinite(top) ? Math.max(0, top) : viewportHeight;
  }

  // root: the page's root element; parts: the card and the panel (what can be
  // grabbed); api: { startDrag(contentTop, viewportHeight), endDrag() };
  // isLocked(): the card is click-through, nothing to drag.
  function createCardDrag({ root, parts, api, isLocked, viewportHeight, win }) {
    let pointerId = null;

    function grabbed(target) {
      return parts.some((part) => part && (part === target || part.contains?.(target)));
    }

    function start(event) {
      if (pointerId !== null || isLocked() || event.button !== 0 || !grabbed(event.target)) {
        return;
      }
      event.preventDefault?.();
      pointerId = event.pointerId;
      try {
        root.setPointerCapture?.(event.pointerId);
      } catch {
        // The release still ends the drag through pointerup/blur.
      }
      const height = viewportHeight();
      Promise.resolve(api.startDrag(contentTop(parts, height), height)).catch(() => {});
    }

    function end(event) {
      if (pointerId === null || (event && event.pointerId !== undefined && event.pointerId !== pointerId)) {
        return;
      }
      pointerId = null;
      Promise.resolve(api.endDrag()).catch(() => {});
    }

    // A move with no button down: the release was missed (another window took
    // it), stop following the cursor.
    function move(event) {
      if (pointerId !== null && event.pointerId === pointerId && event.buttons === 0) {
        end(event);
      }
    }

    root.addEventListener("pointerdown", start);
    root.addEventListener("pointerup", end);
    root.addEventListener("pointercancel", end);
    root.addEventListener("lostpointercapture", end);
    root.addEventListener("pointermove", move);
    win?.addEventListener?.("blur", () => end());

    return { dragging: () => pointerId !== null, end: () => end() };
  }

  return { contentTop, createCardDrag };
});
