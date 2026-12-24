import assert from "node:assert/strict";
import test from "node:test";

import {
  SANDBOX,
  createDocument,
  createRelay,
  designOf,
  editedName,
  findEditor,
} from "../ui/editor.js";

const TYPE = "deerflow-solidcraft";
const text = (name) => JSON.stringify({ format: "solidcraft/99", name });
const settled = () => new Promise((resolve) => setImmediate(resolve));

/** An editor as the relay shows it: one document, whose revision moves with each change. */
function fakeEditor() {
  const editor = { text: text("Untitled"), revision: 1, asked: [], fail: null };
  editor.draw = (name) => {
    editor.text = text(name);
    editor.revision += 1;
  };
  editor.ask = async (method, params = {}) => {
    editor.asked.push(method);
    if (editor.fail === method) throw new Error("no answer");
    const at = { document_id: "d", revision: editor.revision };
    if (method === "document.export") return { ...at, text: editor.text };
    if (method !== "document.import") return at;
    if (params.name === "refused") throw new Error("not this one");
    editor.text = params.text;
    editor.revision += 1;
    return { errors: 0 };
  };
  return editor;
}

/** A design with these versions, its editor started on `shown`. */
async function opened(versions, shown = null) {
  const editor = fakeEditor();
  const design = createDocument({
    ask: editor.ask,
    read: async (n) => versions[n],
  });
  design.show(shown);
  await design.start();
  return { editor, design };
}

test("the frame never shares DeerFlow's origin", () => {
  assert.deepEqual(SANDBOX.split(" ").sort(), [
    "allow-downloads",
    "allow-scripts",
  ]);
});

test("the editor is served only when its build file answers, and the tab knows what is in the way", async () => {
  const answers = (body, status = 200) =>
    findEditor(async (url, options) => {
      assert.equal(url, "/solidcraft/build.json");
      assert.equal(options.credentials, "omit");
      return {
        ok: status === 200,
        status,
        json: async () => JSON.parse(body),
      };
    });
  assert.equal(await answers('{"version":"0.70.0"}'), "served");
  // nginx knows the path, and no editor container answers behind it.
  assert.equal(await answers("<html>502</html>", 502), "absent");
  // An nginx from before the editor sends the path to the app, which has no such page.
  assert.equal(await answers("<!doctype html>", 404), "stale");
  assert.equal(await answers("<!doctype html>"), "stale");
  assert.equal(await answers("null"), "stale");
  assert.equal(
    await findEditor(async () => {
      throw new TypeError("network");
    }),
    "absent",
  );
});

test("only a SolidCraft design is opened or sent", () => {
  assert.equal(designOf(text("Box")).name, "Box");
  assert.equal(designOf('{"format":"solidcraft/99"}').name, "design");
  for (const other of ["", "cube(1);", "[]", "null", '{"format":"x"}', null, 7])
    assert.equal(designOf(other), null, String(other));
  // The name rides in a command the model runs (actions.py EDITED_NAME).
  assert.equal(editedName(3), "edited-v3.json");
  assert.equal(editedName(null), "edited.json");
});

test("the relay takes answers from the framed editor alone", async () => {
  let receive = null;
  const posted = [];
  const frame = {
    contentWindow: { postMessage: (data, to) => posted.push([data, to]) },
  };
  const host = {
    addEventListener: (_, listener) => (receive = listener),
    removeEventListener: () => (receive = null),
    setTimeout,
    clearTimeout,
    document: { hidden: false },
  };
  const relay = createRelay(frame, host);
  const asked = relay.request("document.export");
  const [{ id, ...rest }, to] = posted[0];
  assert.deepEqual(rest, { type: TYPE, method: "document.export", params: {} });
  assert.equal(to, "*");
  const answer = (source, data) => receive({ source, data });
  answer({}, { type: TYPE, id, result: "forged" });
  answer(frame.contentWindow, { type: "other", id, result: "other" });
  answer(frame.contentWindow, null);
  answer(frame.contentWindow, { type: TYPE, id: id + 1, result: "unasked" });
  answer(frame.contentWindow, { type: TYPE, id, result: "real" });
  assert.equal(await asked, "real");

  const refused = relay.request("engine.execute");
  answer(frame.contentWindow, { type: TYPE, id: id + 1, error: "no" });
  await assert.rejects(refused, /^Error: no$/);
  await assert.rejects(relay.request("document.export", {}, 1), /not answer/);
  // The browser draws nothing in a background tab, so the wait goes on there.
  host.document.hidden = true;
  const patient = relay.request("document.export", {}, 1);
  await new Promise((resolve) => setTimeout(resolve, 20));
  answer(frame.contentWindow, {
    type: TYPE,
    id: posted.at(-1)[0].id,
    result: "late",
  });
  assert.equal(await patient, "late");
  host.document.hidden = false;
  const open = relay.request("document.export");
  relay.dispose();
  await assert.rejects(open, /closed/);
  assert.equal(receive, null);
});

test("the shown version opens, and follows the version shown while nothing is unsaved", async () => {
  const { editor, design } = await opened({ 1: text("a"), 2: text("b") }, 1);
  assert.equal(editor.text, text("a"));
  assert.equal(design.state.from, 1);
  assert.equal(design.state.edited, false);
  assert.equal(await design.take(), null);
  await design.show(2);
  assert.equal(editor.text, text("b"));
  assert.equal(design.state.from, 2);
});

test("a design without a version is drawn from nothing", async () => {
  const { editor, design } = await opened({});
  assert.equal(await design.take(), null);
  editor.draw("mine");
  await design.poll();
  assert.equal(design.state.edited, true);
  const taken = await design.take();
  assert.equal(taken.from, null);
  assert.equal(taken.text, text("mine"));
});

test("a newer version never replaces unsaved changes, and no message carries them then", async () => {
  const { editor, design } = await opened({ 1: text("a"), 2: text("b") }, 1);
  // Drawn since the last look: the check before opening sees it.
  editor.draw("mine");
  await design.show(2);
  assert.equal(editor.text, text("mine"));
  assert.deepEqual(
    [design.state.behind, design.state.from, design.state.shown],
    [true, 1, 2],
  );
  assert.equal(await design.take(), null);
  // Save asks for them all the same.
  assert.equal((await design.take({ behind: true })).from, 1);
  await design.open({ drop: true });
  assert.equal(editor.text, text("b"));
  assert.equal(design.state.edited, false);
});

test("saved changes are the version they become, without opening it again", async () => {
  const versions = { 1: text("a") };
  const { editor, design } = await opened(versions, 1);
  editor.draw("mine");
  await design.keep(await design.take(), 1);
  assert.equal(design.state.sent, true);
  assert.equal(design.state.edited, false);
  // Drawn on while the run renders what was sent.
  editor.draw("more");
  versions[2] = text("mine");
  editor.asked.length = 0;
  await design.show(2);
  assert.ok(!editor.asked.includes("document.import"));
  await design.ended();
  await design.poll();
  assert.deepEqual(
    [design.state.from, design.state.sent, design.state.behind],
    [2, false, false],
  );
  assert.equal(design.state.edited, true);
  assert.equal((await design.take()).text, text("more"));
});

test("a run that changed what was sent opens its version", async () => {
  const versions = { 1: text("a"), 2: text("fixed") };
  const { editor, design } = await opened(versions, 1);
  editor.draw("mine");
  await design.keep(await design.take(), 1);
  await design.show(2);
  assert.equal(editor.text, text("fixed"));
  assert.equal(design.state.edited, false);
});

test("changes a run made no version of are unsaved again, not lost", async () => {
  const { editor, design } = await opened({ 1: text("a"), 2: text("b") }, 2);
  editor.draw("mine");
  await design.keep(await design.take(), 2);
  // Looking at an older version meanwhile does not put it in the editor.
  await design.show(1);
  await design.show(2);
  assert.equal(editor.text, text("mine"));
  await design.ended();
  assert.equal(design.state.edited, true);
  assert.equal((await design.take()).text, text("mine"));
});

test("the version a run just made settles before the run's end is judged", async () => {
  const versions = { 1: text("a") };
  const { editor, design } = await opened(versions, 1);
  editor.draw("mine");
  await design.keep(await design.take(), 1);
  versions[2] = text("mine");
  design.show(2);
  await design.ended();
  assert.equal(design.state.edited, false);
  assert.equal(design.state.from, 2);
});

test("a version that does not open says so once, keeps the document and opens on request", async () => {
  const versions = { 1: text("a"), 2: "not a design", 3: text("refused") };
  const { editor, design } = await opened(versions, 1);
  for (const n of [2, 3]) {
    await design.show(n);
    assert.equal(design.state.failed.version, n);
    assert.equal(design.state.from, 1);
  }
  editor.asked.length = 0;
  await design.poll();
  await settled();
  assert.deepEqual(editor.asked, ["document.revision"]);
  versions[3] = text("b");
  await design.open();
  assert.equal(design.state.failed, null);
  assert.equal(editor.text, text("b"));
});

test("an editor that does not answer fails the save, never the changes", async () => {
  const { editor, design } = await opened({ 1: text("a"), 2: text("b") }, 1);
  editor.draw("mine");
  editor.fail = "document.export";
  await assert.rejects(design.take(), /no answer/);
  await design.poll();
  editor.fail = "document.revision";
  await design.show(2);
  await design.open({ drop: true });
  assert.equal(design.state.failed.version, 2);
  editor.fail = null;
  await design.open();
  assert.equal(editor.text, text("mine"));
  assert.equal(design.state.behind, true);
});
