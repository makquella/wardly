// Settings: its five parts as tabs (part-tabs.js) and the stage above the card's
// switches. The stage is the overlay itself: the same markup, its own stylesheet
// in a shadow root, the same layout helpers (map-marker.js, info-panel.js), at the
// size it has over the game. So a switch shows what it does before a match.
(function (root, factory) {
  "use strict";
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.WardlySettingsView = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  // OVERLAY_SCALES in overlay-window.js.
  const SCALES = { small: 0.85, normal: 1, large: 1.25 };
  const PLACES = new Set(["left-center", "right-center", "bottom-center"]);
  // An example, worded like the backend's own cards (map_hints.TIPS, advice_i18n),
  // with the numbers of one moment: a mid at 12:26 (timer_strip, good_pace).
  const MARKER = { kind: "farm", target: [0.36, 0.63], player: [0.29, 0.71] };
  const FACTS = {
    panel: {
      next_item: { key: "maelstrom", name: "Maelstrom", usual_minute: 14 },
      creeps: { last_hits: 66, usual: 60, diff: 6, state: "ahead" }
    },
    timers: [
      { kind: "power_rune", in_seconds: 94 },
      { kind: "tormentor", in_seconds: 154 },
      { kind: "neutral_tier_2", in_seconds: 154 }
    ]
  };

  /** What the stage draws for these settings (a launcher status). */
  function previewModel(status, kind = "farm") {
    const display = status.overlayDisplay || {};
    const position = status.overlayPosition || "right-center";
    return {
      on: status.overlay === "running",
      kind: kind === "urgent" ? "urgent" : "farm",
      place: PLACES.has(position) ? position : "custom",
      // The window's own scale would make the card larger than it is in the game.
      zoom: Math.round(((SCALES[status.overlaySize] || 1) / (Number(status.uiScale) || 1)) * 1000) / 1000,
      opacity: display.opacity ?? 1,
      compact: display.compact === true,
      map: display.map !== false && kind !== "urgent",
      item: display.item !== false,
      creeps: display.creeps !== false,
      // «Runes, stacks and wards» off takes the strip away too (mapHintsHint).
      timers: display.timers !== false && status.mapHints !== false
    };
  }

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
      if (value === null || value === undefined) continue;
      if (key === "text") node.textContent = value;
      else if (key === "class") node.className = value;
      else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value);
    }
    node.append(...children.flat().filter(Boolean));
    return node;
  }

  const SVG = "http://www.w3.org/2000/svg";
  function shape(tag, attrs) {
    const node = document.createElementNS(SVG, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  }

  function mapPiece() {
    const layout = root.OverlayMapMarker.markerLayout(MARKER);
    const art = el("img", { src: root.OverlayMapMarker.MAP_SRC, alt: "" });
    art.style.cssText = `width:${layout.art.size}%;left:${layout.art.left}%;top:${layout.art.top}%`;
    const marks = shape("svg", { viewBox: "0 0 100 100" });
    const { player, target, way } = layout;
    if (way) marks.append(shape("path", { class: "mk-way mk-farm", d: `M${player.x} ${player.y}L${way.x} ${way.y}` }));
    marks.append(
      shape("circle", { class: "mk mk-target mk-farm", cx: target.x, cy: target.y, r: 8 }),
      shape("circle", { class: "mk mk-player", cx: player.x, cy: player.y, r: 6 })
    );
    return el("div", { class: "hint-map" }, el("div", { class: "hint-map-piece" }, art, marks));
  }

  /** The overlay's own nodes (overlay/index.html) for the model. */
  function overlayNodes(model, tr) {
    const view = root.OverlayInfoPanel.panelView(
      { panel: FACTS.panel, timer_strip: FACTS.timers.map((row) => ({ ...row, label: tr(`setPreview.${row.kind}`) })) },
      { item: model.item, creeps: model.creeps, timers: model.timers },
      (key, value) => tr(`setPreview.${key}`, value)
    );
    const card = el(
      "section",
      { class: `overlay-shell ${model.kind === "urgent" ? "urgent" : "tip"}` },
      el(
        "div",
        { class: "card-text" },
        el("p", { class: "action", text: tr(`setPreview.${model.kind}`) }),
        el("p", { class: "reason", text: tr(`setPreview.${model.kind}Why`) })
      ),
      model.map ? mapPiece() : null
    );
    const facts =
      view.item || view.creeps
        ? el(
            "div",
            { class: "info-row" },
            view.item
              ? el(
                  "div",
                  { class: "info-item" },
                  el("span", {}, root.DotaIcons?.itemPicture(document, view.item.key, "lg", view.item.name)),
                  el("p", {}, el("b", { text: view.item.name }), el("span", { text: view.item.note }))
                )
              : null,
            view.creeps
              ? el(
                  "p",
                  { class: "info-creeps" },
                  el("b", {}, `${view.creeps.count} `, el("em", { class: `creeps-${view.creeps.state}`, text: view.creeps.diff })),
                  el("span", { text: view.creeps.word })
                )
              : null
          )
        : null;
    const strip = view.timers.length
      ? el(
          "ul",
          { class: "timer-strip" },
          view.timers.map((timer) =>
            el("li", { class: `timer timer-${timer.kind}` }, el("span", { text: timer.label }), el("b", { text: timer.left }))
          )
        )
      : null;
    return [card, facts || strip ? el("section", { class: "info-panel" }, facts, strip) : null].filter(Boolean);
  }

  function attach({ view, tr, onOpen }) {
    const slot = view.querySelector("#settings-tabs");
    const scene = view.querySelector("#preview-scene");
    const caption = view.querySelector("#preview-title");
    const kinds = Array.from(view.querySelectorAll("#preview-kind [data-kind]"));
    const zones = Array.from(view.querySelectorAll("section.zone[data-nav]"));
    let kind = "farm";
    let current = null;
    let status = {};
    let drawn = "";

    for (const zone of zones) zone.dataset.nav = tr(zone.dataset.i18nNav);
    const tabs = root.WardlyPartTabs.attach({
      h: el,
      page: view,
      label: tr("setTabs"),
      setTab: (id) => (current = id),
      onShow: (zone) => onOpen?.(zone.id)
    });
    // The bar sticks to the top of the page: it stands beside the parts, not in a box.
    slot.replaceWith(tabs.bar);
    tabs.show(zones[0].id);
    if (typeof IntersectionObserver === "function") {
      new IntersectionObserver(([entry]) => tabs.bar.classList.toggle("is-stuck", !entry.isIntersecting && entry.boundingClientRect.height > 0)).observe(
        view.querySelector(".page-head")
      );
    }

    const host = el("div", { class: "set-overlay" });
    const shadow = host.attachShadow({ mode: "open" });
    const card = el("div", { class: "overlay-root" });
    shadow.append(el("link", { rel: "stylesheet", href: "../overlay/styles.css" }), card);
    const off = el("p", { class: "set-scene-off" });
    scene.append(host, off);

    function draw() {
      const model = previewModel(status, kind);
      const key = JSON.stringify([model, tr("setPreview.farm")]);
      if (key === drawn) return;
      drawn = key;
      scene.dataset.place = model.place;
      scene.classList.toggle("is-empty", !model.on);
      host.style.setProperty("--card-opacity", model.opacity);
      host.style.zoom = model.zoom;
      card.classList.toggle("compact", model.compact);
      card.replaceChildren(...overlayNodes(model, tr));
      off.textContent = tr("setPreviewOff");
      caption.textContent = tr(model.on ? (model.place === "custom" ? "setPreviewCustom" : "setPreviewTitle") : "setPreviewOffHint");
      for (const button of kinds) {
        button.setAttribute("aria-checked", String(button.dataset.kind === model.kind));
        button.disabled = !model.on;
      }
    }
    for (const button of kinds) {
      button.addEventListener("click", () => {
        kind = button.dataset.kind;
        draw();
      });
    }

    /** Opens the part that holds an element (a jump from the palette, the tour, a link). */
    function openFor(element) {
      const zone = element?.closest?.("section.zone[data-nav]");
      if (zone && zone.id !== current) tabs.show(zone.id);
    }
    // The palette (matches.js) asks for a row by an event on it.
    view.addEventListener("settings-reveal", (event) => openFor(event.target));

    return {
      openFor,
      /** A search looks in every part: all of them on screen, with their names. */
      searching(active) {
        view.classList.toggle("is-searching", active);
      },
      setTexts() {
        for (const zone of zones) {
          zone.dataset.nav = tr(zone.dataset.i18nNav);
          tabs.bar.querySelector(`#${zone.id}-tab`).textContent = zone.dataset.nav;
        }
        tabs.bar.querySelector('[role="tablist"]').setAttribute("aria-label", tr("setTabs"));
        draw();
      },
      render(next) {
        status = next;
        draw();
      }
    };
  }

  return { attach, previewModel, SCALES };
});
