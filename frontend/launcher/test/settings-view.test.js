const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { previewModel, SCALES } = require("../renderer/settings-view.js");

const read = (name) => fs.readFileSync(path.join(__dirname, "..", name), "utf8");
const status = (extra) => ({
  overlay: "running",
  overlayPosition: "right-center",
  overlaySize: "normal",
  overlayDisplay: { timers: true, item: true, creeps: true, compact: false, map: true, opacity: 1 },
  mapHints: true,
  ...extra
});

test("the stage shows the card the way the settings leave it", () => {
  const model = previewModel(status({ overlayPosition: "left-center", overlaySize: "large", overlayDisplay: { compact: true, map: false, opacity: 0.7 } }));
  assert.deepEqual(model, {
    on: true, kind: "farm", place: "left-center", zoom: 1.25, opacity: 0.7, compact: true, map: false, item: true, creeps: true, timers: true
  });
});

test("without settings yet it is the overlay's own default", () => {
  const model = previewModel({});
  assert.equal(model.on, false);
  assert.equal(model.place, "right-center");
  assert.equal(model.zoom, 1);
  assert.equal(model.opacity, 1);
  assert.equal(model.compact, false);
});

test("a hand-placed card is told apart from the presets", () => {
  assert.equal(previewModel(status({ overlayPosition: "custom" })).place, "custom");
});

test("the window's own scale does not change the card's size", () => {
  assert.equal(previewModel(status({ uiScale: 1.25 })).zoom, 0.8);
  assert.equal(previewModel(status({ uiScale: 1.25, overlaySize: "large" })).zoom, 1);
});

test("map timers off take the strip under the card away", () => {
  assert.equal(previewModel(status({ mapHints: false })).timers, false);
});

test("an urgent card has no map", () => {
  assert.equal(previewModel(status(), "urgent").map, false);
});

test("the sizes are the overlay window's", () => {
  const source = read("overlay-window.js").match(/OVERLAY_SCALES = (\{[^}]*\})/)[1];
  assert.deepEqual(SCALES, new Function(`return ${source}`)());
});

test("every part of Settings is a named tab, and the jumps land inside one", () => {
  const html = read("renderer/index.html");
  const view = html.slice(html.indexOf('id="view-settings"'), html.indexOf('id="view-match"'));
  const parts = view.split('<section class="zone"').slice(1);
  assert.equal(parts.length, 5);
  const texts = require("../renderer/app-texts.js").create(require("../renderer/whats-new.js"));
  for (const part of parts) {
    const key = part.match(/data-i18n-nav="(\w+)"/)[1];
    for (const locale of ["en", "uk"]) assert.ok(texts[locale][key], `${locale}.${key}`);
  }
  for (const id of ["overlay-card", "advice-settings-card", "ai-settings-root", "help-card", "report-open", "hotkeys-card"]) {
    assert.ok(parts.some((part) => part.includes(`id="${id}"`)), id);
  }
});

test("the stage uses the overlay's stylesheet: its colours reach a shadow root", () => {
  assert.match(read("overlay/styles.css"), /:root,\n:host \{\n\s+--panel:/);
  assert.match(read("renderer/settings-view.js"), /\.\.\/overlay\/styles\.css/);
});
