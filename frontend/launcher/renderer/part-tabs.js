// The parts of a long page (a match review, Progress) as tabs: one part on
// screen at a time, all of them in the PDF (review.css). The page keeps the
// chosen part and redraws the charts of the one that opens.
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.WardlyPartTabs = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  /** The tab a key moves to from `at`; null when the key does nothing. */
  function nextTab(key, at, count) {
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: count - 1 }[key];
    return at < 0 || next === undefined ? null : (next + count) % count;
  }

  /** {bar, show(id, {focus})} for the zones of `page`; null with fewer than two. */
  function attach({ h, page, lead, label, setTab, onShow }) {
    const zones = Array.from(page.querySelectorAll("section.zone[data-nav]"));
    if (zones.length < 2) {
      return null;
    }
    const tabs = zones.map((zone) =>
      h("button", {
        type: "button",
        role: "tab",
        id: `${zone.id}-tab`,
        "aria-controls": zone.id,
        text: zone.dataset.nav,
        onclick: () => show(zone.id)
      })
    );
    const list = h("div", { class: "review-parts", role: "tablist", "aria-label": label }, tabs);
    const bar = h("div", { class: "review-tabs no-print" }, lead, list);
    function show(id, { focus = false } = {}) {
      const index = Math.max(0, zones.findIndex((zone) => zone.id === id));
      setTab(zones[index].id);
      zones.forEach((zone, i) => {
        zone.classList.toggle("is-off", i !== index);
        tabs[i].setAttribute("aria-selected", String(i === index));
        tabs[i].tabIndex = i === index ? 0 : -1;
      });
      if (focus) tabs[index].focus();
      // Scrolled deep into one part, the next one starts from its own top.
      if (bar.isConnected && bar.classList.contains("is-stuck")) {
        zones[index].scrollIntoView({ block: "start" });
      }
      onShow(zones[index]);
    }
    list.addEventListener("keydown", (event) => {
      const next = nextTab(event.key, tabs.indexOf(event.target), tabs.length);
      if (next !== null) {
        event.preventDefault();
        show(zones[next].id, { focus: true });
      }
    });
    for (const zone of zones) {
      zone.setAttribute("role", "tabpanel");
      zone.setAttribute("aria-labelledby", `${zone.id}-tab`);
    }
    return { bar, show };
  }

  return { attach, nextTab };
});
