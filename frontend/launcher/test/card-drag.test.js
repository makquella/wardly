const assert = require("node:assert/strict");
const test = require("node:test");

const { contentTop, createCardDrag } = require("../overlay/card-drag");


function element(box) {
  const node = { box, getBoundingClientRect: () => box };
  node.contains = (other) => other === node || (node.inner && other === node.inner);
  return node;
}

function fakeRoot() {
  const listeners = {};
  return {
    captured: null,
    addEventListener: (name, handler) => {
      listeners[name] = handler;
    },
    setPointerCapture(id) {
      this.captured = id;
    },
    fire: (name, event) => listeners[name]?.(event)
  };
}

function setup({ locked = false } = {}) {
  const card = element({ top: 180, left: 8, width: 404, height: 90 });
  card.inner = { tag: "p" };
  const panel = element({ top: 276, left: 8, width: 404, height: 16 });
  const calls = [];
  const root = fakeRoot();
  const api = {
    startDrag: (top, height) => calls.push(["start", top, height]),
    endDrag: () => calls.push(["end"])
  };
  const drag = createCardDrag({ root, parts: [card, panel], api, isLocked: () => locked, viewportHeight: () => 300 });
  return { card, panel, root, calls, drag };
}

test("content starts at the top of the first drawn part", () => {
  const card = element({ top: 180, width: 404, height: 90 });
  const hidden = element({ top: 0, width: 0, height: 0 });
  const panel = element({ top: 276, width: 404, height: 16 });
  assert.equal(contentTop([hidden, card, panel], 300), 180);
  // Nothing drawn: no visible content, the whole window is the empty band.
  assert.equal(contentTop([hidden], 300), 300);
});

test("a press on the card starts the drag and the release ends it", () => {
  const { card, root, calls, drag } = setup();
  root.fire("pointerdown", { button: 0, pointerId: 7, target: card.inner, preventDefault() {} });
  assert.deepEqual(calls, [["start", 180, 300]]);
  assert.equal(root.captured, 7);
  assert.equal(drag.dragging(), true);
  root.fire("pointerup", { pointerId: 7 });
  assert.deepEqual(calls, [["start", 180, 300], ["end"]]);
  assert.equal(drag.dragging(), false);
  // A second release does not end it twice.
  root.fire("lostpointercapture", { pointerId: 7 });
  assert.equal(calls.length, 2);
});

test("locked cards, other buttons and the empty band are not dragged", () => {
  const locked = setup({ locked: true });
  locked.root.fire("pointerdown", { button: 0, pointerId: 1, target: locked.card, preventDefault() {} });
  assert.deepEqual(locked.calls, []);

  const other = setup();
  other.root.fire("pointerdown", { button: 2, pointerId: 1, target: other.card, preventDefault() {} });
  other.root.fire("pointerdown", { button: 0, pointerId: 1, target: { tag: "main" }, preventDefault() {} });
  assert.deepEqual(other.calls, []);
});

test("a move with no button down ends a drag whose release was missed", () => {
  const { panel, root, calls } = setup();
  root.fire("pointerdown", { button: 0, pointerId: 3, target: panel, preventDefault() {} });
  root.fire("pointermove", { pointerId: 3, buttons: 1 });
  assert.equal(calls.length, 1);
  root.fire("pointermove", { pointerId: 3, buttons: 0 });
  assert.deepEqual(calls.at(-1), ["end"]);
});
