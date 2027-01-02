import assert from "node:assert/strict";
import test from "node:test";

import { prepareModel } from "../../deerflow-extension-cad-preview/ui/mesh.js";
import { createTap, pickOf, toCad, toScene } from "../ui/pick.js";
import { strings } from "../ui/text.js";

/** A binary STL of one triangle, as cadkit writes a body: millimetres, Z up. */
function triangleStl(corners) {
  const view = new DataView(new ArrayBuffer(134));
  view.setUint32(80, 1, true);
  corners
    .flat()
    .forEach((value, i) => view.setFloat32(96 + 4 * i, value, true));
  return view.buffer;
}

test("a spot on the drawn mesh turns back into the coordinates its STL file has", () => {
  const corners = [
    [1, 2, 3],
    [5, 2, 3],
    [1, 7, 3],
  ];
  const { positions, normals } = prepareModel("stl", triangleStl(corners));
  corners.forEach((corner, i) => {
    const drawn = [...positions.slice(i * 3, i * 3 + 3)];
    assert.deepEqual(toCad(drawn), corner);
    assert.deepEqual(toScene(corner), drawn);
  });
  // The triangle looks up in the model, which is +Y in the scene.
  assert.deepEqual([...normals.slice(0, 3)].map(Math.round), [0, 1, 0]);
  assert.deepEqual(
    pickOf({
      version: 3,
      body: "lid",
      point: [-12.3456, 4.004, -0.001],
      normal: [0, 0.7071, 0.7071],
    }),
    {
      version: 3,
      body: "lid",
      point: [-12.35, 0, 4],
      normal: [0, -0.71, 0.71],
    },
  );
});

/** Feeds a tap watcher pointer events, `[type, x, y]` and what differs from a first finger or mouse. */
const ends = (events, all = {}) => {
  const tapped = createTap();
  return events.map(([type, clientX = 0, clientY = 0, own = {}]) =>
    tapped({
      type: `pointer${type}`,
      pointerId: 1,
      pointerType: "mouse",
      isPrimary: true,
      button: 0,
      clientX,
      clientY,
      ...all,
      ...own,
    }),
  );
};

test("a press that stays in place is a tap; one that moved is a drag, even back at its start", () => {
  assert.deepEqual(ends([["down"], ["move", 2, 2], ["up", 3, 0]]), [
    false,
    false,
    true,
  ]);
  assert.ok(
    !ends([["down"], ["move", 30], ["move", 0], ["up"]]).includes(true),
  );
  // A fast flick may end without a move in between.
  assert.ok(!ends([["down"], ["up", 30]]).includes(true));
  // A finger rolls further than a mouse slips.
  const rolled = [["down"], ["move", 0, 8], ["up", 0, 8]];
  assert.ok(!ends(rolled).includes(true));
  assert.ok(ends(rolled, { pointerType: "touch" }).includes(true));
});

test("a second finger, another button and a cancelled press are no tap", () => {
  const second = { pointerId: 2, isPrimary: false };
  const pinch = [
    ["down"],
    ["down", 40, 0, second],
    ["up", 40, 0, second],
    ["up"],
  ];
  assert.ok(!ends(pinch, { pointerType: "touch" }).includes(true));
  // The next single finger is a tap again.
  assert.equal(
    ends([...pinch, ["down"], ["up"]], { pointerType: "touch" }).at(-1),
    true,
  );
  assert.ok(!ends([["down"], ["up"]], { button: 2 }).includes(true));
  assert.ok(!ends([["down"], ["cancel"], ["up"]]).includes(true));
  assert.ok(!ends([["up"]]).includes(true));
});

test("the marked spot and its remove button are named in both languages", () => {
  for (const locale of ["en-US", "zh-CN"]) {
    const t = strings(locale);
    for (const value of ["lid", "12.5", "-3", "0"])
      assert.ok(t.marked("lid", "12.5", "-3", "0").includes(value), locale);
    assert.ok(t.removeMark("lid").includes("lid"), locale);
  }
  const [en, zh] = ["en-US", "zh-CN"].map(strings);
  assert.notEqual(en.markHint, zh.markHint);
  assert.notEqual(en.marked("a", 1, 2, 3), zh.marked("a", 1, 2, 3));
  assert.notEqual(en.removeMark("a"), zh.removeMark("a"));
});
