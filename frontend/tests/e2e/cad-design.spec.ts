import { readFile } from "node:fs/promises";

import {
  expect,
  test,
  type Locator,
  type Page,
  type Request,
} from "@playwright/test";

import {
  ASKED_TEXT,
  DesignBackend,
  FOLDER,
  mockCadDesign,
  mockEditor,
  mockModels,
  mockNow,
  RENDER_COMMAND,
  solidcraft,
  STAND,
  TEXT_ANSWER,
} from "./utils/cad-design";
import { mockLangGraphAPI } from "./utils/mock-api";

// No GPU in CI: WebGL runs on SwiftShader, which Chromium only offers with
// this flag. A local Chromium of another revision comes from the environment.
test.use({
  launchOptions: {
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
  },
});

const pageURL = "/workspace/extensions/cad-design/designs";

async function setup(
  page: Page,
  width: number,
  { webgl = true }: { webgl?: boolean } = {},
) {
  await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
  await page.addInitScript((webgl) => {
    localStorage.setItem("theme", "light");
    if (webgl) return;
    const getContext = Reflect.get(
      HTMLCanvasElement.prototype,
      "getContext",
    ) as (this: HTMLCanvasElement, ...args: unknown[]) => unknown;
    Reflect.set(
      HTMLCanvasElement.prototype,
      "getContext",
      function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        return type.startsWith("webgl") || type === "experimental-webgl"
          ? null
          : getContext.call(this, type, ...rest);
      },
    );
  }, webgl);
  mockLangGraphAPI(page, { threads: [] });
  const backend = new DesignBackend();
  await mockCadDesign(page, backend);
  return backend;
}

/** The language picker New design opens: a design's language is fixed at creation. */
const picker = (page: Page) =>
  page.getByRole("group", { name: "Write the new design in" });
/** New design, written in `language` (its button's name starts with the language's label). */
async function newDesign(page: Page, language = "OpenSCAD") {
  await page.getByRole("button", { name: "New design" }).click();
  await picker(page)
    .getByRole("button", { name: new RegExp(`^${language} `) })
    .click();
}
const prompt = (page: Page) =>
  page.getByRole("textbox", { name: /Describe the part/ });
const send = (page: Page) =>
  page.getByRole("button", { name: "Send", exact: true }).click();
const tab = (page: Page, name: string) =>
  page.getByRole("tab", { name, exact: true });
/** A design's card on the list; CSS selectors reach into the page's open shadow root. */
const card = (page: Page, title: string) =>
  page.locator("li.card").filter({ hasText: title });
const thumbnail = (page: Page, title: string) =>
  card(page, title).locator(".thumb img");
const render = (n: number) =>
  new RegExp(
    `/artifacts/mnt/user-data/outputs/design/v${n}/views/shaded\\.png\\?t=`,
  );
/** The preview pane's banner on a last run that made no version (above the tabs' panels). */
const outcome = (page: Page) => page.locator(".work .outcome");
const NO_VERSION =
  "The last run made no new version: nothing was rendered into /mnt/user-data/outputs/design, so there is nothing to preview, whatever its answer says.";
const STILL_V1 =
  "The last run made no new version: nothing was rendered into /mnt/user-data/outputs/design, so the preview still shows v1, whatever its answer says.";
const WROTE_NOTHING =
  "It wrote no file under /mnt/user-data/outputs; its commands are under “bash result” in the conversation.";
const STRAY =
  "It rendered into outputs/stand/v1, which this page does not show.";
/** A download link of the banner, by its path under /mnt/user-data/outputs. */
const download = (page: Page, name: string) =>
  outcome(page).getByRole("link", { name: `Download ${name}`, exact: true });
const downloadHref = (name: string) =>
  new RegExp(
    `/api/threads/thread-[0-9a-f]+/artifacts/mnt/user-data/outputs/${name.replaceAll(".", "\\.")}\\?download=true$`,
  );

test("a prompt streams the run and the preview shows the new version's bodies, views, checks, code and files", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  await page.goto(pageURL);

  // The full layout: no host heading or max-width column; the surface fills
  // the area under the breadcrumb.
  const surface = page.locator('section[aria-label="Designs"]');
  await expect(page.getByRole("button", { name: "New design" })).toBeVisible();
  await expect(page.locator("main .max-w-6xl")).toHaveCount(0);
  const box = (await surface.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(900 - 56 - 2);
  // The surface asks for navigation.placement "start": the sidebar lists
  // Designs in its header under New chat, once, not in an Extensions group.
  await expect(
    page
      .locator('[data-sidebar="header"]')
      .getByRole("link", { name: "Designs", exact: true }),
  ).toHaveAttribute("href", pageURL);
  await expect(
    page.getByRole("link", { name: "Designs", exact: true }),
  ).toHaveCount(1);
  await expect(
    page.getByText("make sandbox-enable MODE=container"),
  ).toHaveCount(0);

  await newDesign(page);
  await expect(
    page.getByText("Untitled design", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/^No version yet/)).toBeVisible();

  // The run stays active after its stream ends, so the listing that shows v1
  // can only be the one the stream's tool result asked for: the design's
  // opening listing has already found no folder, and the run has not settled.
  await expect.poll(() => backend.fileRequests).toContain(`list ${FOLDER}`);
  backend.holdRun = true;
  await prompt(page).fill("A 60 x 40 mm plate with a peg");
  await send(page);

  // The stream's bash call and its result: the folder is listed again and
  // the new version's bodies come from report.json and their STL files.
  const stop = page.getByRole("button", { name: "Stop", exact: true });
  await expect(stop).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Version" })).toHaveValue(
    "1",
  );
  const bodies = page.getByRole("list", { name: "Bodies" });
  await expect(bodies.getByText("plate", { exact: true })).toBeVisible();
  await expect(bodies.getByText("peg", { exact: true })).toBeVisible();
  await expect(stop).toBeVisible();
  await expect(prompt(page)).toBeDisabled();
  backend.holdRun = false;
  await expect(bodies.getByText(/^60 × 40 × 6 mm/)).toBeVisible();
  await expect(bodies.getByText(/^10 × 10 × 21 mm/)).toBeVisible();
  await expect(
    page.getByText("v1 · 2 bodies · rendered in 2.5 s"),
  ).toBeVisible();
  await expect(page.locator("canvas")).toBeVisible();
  // No model is configured here: the controls name none, so the server's
  // default model applies, in Flash as the chat would send it.
  expect(backend.calledWith("prompt")[0]!.payload).toMatchObject({
    text: "A 60 x 40 mm plate with a peg",
    context: { mode: "flash", thinking_enabled: false, is_plan_mode: false },
  });
  expect(backend.calledWith("prompt")[0]!.payload.context).not.toHaveProperty(
    "model_name",
  );
  expect(backend.calledWith("prompt")[0]!.payload.viewing).toBeUndefined();
  await expect.poll(() => backend.fileRequests).toContain(`list ${FOLDER}`);
  await expect
    .poll(() => backend.fileRequests)
    .toContain(`read ${FOLDER}/v1/plate.stl`);
  await expect
    .poll(() => backend.fileRequests)
    .toContain(`read ${FOLDER}/v1/peg.stl`);
  // Both STLs parsed in the Worker and drawn: the loading note is gone and no
  // body says it could not be shown.
  await expect(page.getByText("Loading v1…")).toHaveCount(0);
  await expect(bodies.getByText("could not be shown")).toHaveCount(0);

  // The run settled: the composer is back and the history shows the call.
  await expect(prompt(page)).toBeEnabled();
  await expect(page.getByText("v1 is ready.")).toBeVisible();
  await expect(page.getByText(`bash: ${RENDER_COMMAND}`)).toBeVisible();

  // A body can be hidden.
  const peg = page.getByRole("checkbox", { name: "Show peg" });
  await peg.uncheck();
  await expect(peg).not.toBeChecked();

  await tab(page, "Views").click();
  const shaded = page.getByRole("img", { name: "Rendered view shaded.png" });
  await expect(shaded).toBeVisible();
  expect(await shaded.getAttribute("src")).toContain(
    "/artifacts/mnt/user-data/outputs/design/v1/views/shaded.png",
  );
  await expect(
    page.getByRole("img", { name: "Rendered view sections.png" }),
  ).toBeVisible();

  await tab(page, "Checks").click();
  await expect(page.getByText("Rendered in 2.5 s.")).toBeVisible();
  await expect(
    page.getByText("peg: WARNING: Ignoring unknown variable 'wal'"),
  ).toBeVisible();
  await expect(
    page.getByText("13 states checked, 1 overlap, clearance 0.3 mm."),
  ).toBeVisible();
  await expect(
    page.getByText("swing [peg=30]: peg / plate 1.25 mm³"),
  ).toBeVisible();
  await expect(
    page.getByText("peg: bridge spans 14 mm (> 10) at x 0..14"),
  ).toBeVisible();
  await expect(page.getByText(/^Slicer: 21\.3 g, 1h 2m/)).toBeVisible();

  await tab(page, "Code").click();
  await expect(page.getByLabel("Code", { exact: true })).toContainText(
    'BODIES = ["plate", "peg"];',
  );

  await tab(page, "Files").click();
  const gcode = page.getByRole("link", { name: "Download print/print.gcode" });
  await expect(gcode).toHaveAttribute(
    "href",
    /\/api\/threads\/thread-[0-9a-f]+\/artifacts\/mnt\/user-data\/outputs\/design\/v1\/print\/print\.gcode\?download=true$/,
  );
  await expect(
    page.getByRole("link", { name: "Download report.json" }),
  ).toBeVisible();
});

test("New design takes a step limit within the host's ceiling, and the design's bar changes it", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  backend.maxSteps = 5000;
  await page.goto(pageURL);

  await page.getByRole("button", { name: "New design" }).click();
  const newSteps = picker(page).getByRole("spinbutton", { name: "Step limit" });
  await expect(newSteps).toHaveValue("1000");
  await expect(
    picker(page).getByText(/^About 57 model turns per message\./),
  ).toBeVisible();
  await newSteps.fill("6000");
  await expect(
    picker(page).getByText("The step limit is a whole number from 20 to 5000."),
  ).toBeVisible();
  // An out-of-range limit creates nothing.
  await picker(page)
    .getByRole("button", { name: /^OpenSCAD / })
    .click();
  expect(backend.calledWith("create_design")).toHaveLength(0);
  await newSteps.fill("4000");
  await expect(picker(page).getByText(/^About 228 model turns/)).toBeVisible();
  await picker(page)
    .getByRole("button", { name: /^OpenSCAD / })
    .click();
  expect(backend.calledWith("create_design")[0]!.payload).toMatchObject({
    language: "openscad",
    steps: 4000,
  });

  // The design's bar shows its limit and saves a change for its next runs.
  const barSteps = page
    .locator("header.bar")
    .getByRole("spinbutton", { name: "Step limit" });
  await expect(barSteps).toHaveValue("4000");
  await barSteps.fill("300");
  await barSteps.press("Enter");
  await expect
    .poll(() => backend.calledWith("set_steps").map((c) => c.payload.steps))
    .toEqual([300]);
  // The default is not stored: the design follows the server's default again.
  await barSteps.fill("1000");
  await barSteps.press("Enter");
  await expect
    .poll(() => backend.calledWith("set_steps").map((c) => c.payload.steps))
    .toEqual([300, null]);
});

/** A 1 × 1 PNG: decodable, small, and of a type view_image reads, so it is sent as it is. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

test("an attached sketch is stored in the design's uploads and named in its message", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  backend.render = false;
  await page.goto(pageURL);
  await newDesign(page);
  const design = [...backend.designs.values()][0]!;

  const fileInput = page.locator('form.composer input[type="file"]');
  await expect(
    page.getByRole("button", { name: "Attach image", exact: true }),
  ).toBeVisible();
  await fileInput.setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("x"),
  });
  await expect(
    page.getByText("Only images can be attached, up to 4 per message."),
  ).toBeVisible();
  await fileInput.setInputFiles({
    name: "sketch.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  const attached = page.getByRole("list", { name: "Attached images" });
  await expect(attached.getByText("sketch.png")).toBeVisible();
  await expect(
    attached.getByRole("button", { name: "Remove sketch.png" }),
  ).toBeVisible();
  expect(backend.uploads).toEqual([]);

  await prompt(page).fill("Model this bracket");
  await send(page);
  await expect.poll(() => backend.calledWith("prompt").length).toBe(1);
  expect(backend.uploads).toEqual([
    {
      thread: design.thread_id,
      filename: "sketch.png",
      type: "image/png",
      size: PNG.length,
    },
  ]);
  expect(backend.calledWith("prompt")[0]!.payload).toMatchObject({
    text: "Model this bracket",
    files: [{ filename: "sketch.png", size: PNG.length }],
  });
  await expect(attached).toBeHidden();
  await expect(prompt(page)).toBeEnabled();
  await expect(
    page.locator(".msg.user .chip").getByText("📎 sketch.png"),
  ).toBeVisible();

  // An image alone is a message too; a taken name is stored under the host's new one.
  await fileInput.setInputFiles({
    name: "sketch.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await send(page);
  await expect.poll(() => backend.calledWith("prompt").length).toBe(2);
  expect(backend.calledWith("prompt")[1]!.payload).toMatchObject({
    text: "Design from the attached image.",
    files: [{ filename: "sketch_1.png", size: PNG.length }],
  });
});

test("New design asks for the language, and each card, Library row and the design's bar label it in its own colour", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  await backend.seed("Bracket", 1);
  await page.goto(pageURL);

  // The picker opens on New design with the first language focused; Escape closes it.
  const newButton = page.getByRole("button", { name: "New design" });
  await expect(picker(page)).toBeHidden();
  await newButton.click();
  await expect(newButton).toHaveAttribute("aria-expanded", "true");
  const openscad = picker(page).getByRole("button", { name: /^OpenSCAD / });
  await expect(openscad).toBeFocused();
  await expect(openscad).toContainText("OpenSCAD with BOSL2");
  await expect(
    picker(page).getByRole("button", { name: /^CadQuery / }),
  ).toContainText("an editable STEP");
  await expect(
    picker(page).getByRole("button", { name: /^SolidCraft / }),
  ).toContainText("change the design by hand");
  await page.keyboard.press("Escape");
  await expect(picker(page)).toBeHidden();
  await expect(newButton).toHaveAttribute("aria-expanded", "false");
  await expect(newButton).toBeFocused();
  expect(backend.calledWith("create_design")).toHaveLength(0);

  // A CadQuery design: the server stores the language and the bar shows it.
  await newDesign(page, "CadQuery");
  expect(backend.calledWith("create_design")[0]!.payload).toMatchObject({
    language: "cadquery",
  });
  const barLabel = page.locator(".design .bar .lang");
  await expect(barLabel).toHaveText("CadQuery");
  await expect(barLabel).toHaveAttribute("title", "Written in CadQuery");
  // Only a SolidCraft design is changed by hand.
  await expect(tab(page, "Edit")).toBeHidden();
  await expect(
    page.getByText(
      /^Describe a part to start\. The model writes it in CadQuery,/,
    ),
  ).toBeVisible();
  await expect(picker(page)).toBeHidden();

  // Its first version's Code tab shows model.py, the file a CadQuery run writes.
  const design = [...backend.designs.values()].find(
    (d) => d.language === "cadquery",
  )!;
  await backend.writeVersion(design);
  await page.getByRole("button", { name: "← Designs" }).click();
  await card(page, "Untitled design").getByRole("button").first().click();
  await tab(page, "Code").click();
  await expect(page.getByLabel("Code", { exact: true })).toContainText(
    "import cadquery as cq",
  );

  // Back on the list each card names its language, each on its own colour.
  await page.getByRole("button", { name: "← Designs" }).click();
  const tagOf = (title: string) => card(page, title).locator(".lang");
  await expect(tagOf("Untitled design")).toHaveText("CadQuery");
  await expect(tagOf("Bracket")).toHaveText("OpenSCAD");
  const colour = (tag: Locator) =>
    tag.evaluate((node) => getComputedStyle(node).borderTopColor);
  expect(await colour(tagOf("Bracket"))).not.toBe(
    await colour(tagOf("Untitled design")),
  );

  // The Library labels its rows too, outside the label that names each box.
  await page.getByRole("button", { name: "Library" }).click();
  await expect(tagOf("Bracket")).toHaveText("OpenSCAD");
  await expect(tagOf("Untitled design")).toHaveText("CadQuery");
  await expect(
    page.getByRole("checkbox", { name: "Bracket", exact: true }),
  ).toBeVisible();
});

/** The Edit tab's own words: the bar's status, and the framed stand-in editor. */
const editorStatus = (page: Page) => page.locator(".panel.edit .status");
const editor = (page: Page) => page.frameLocator(".panel.edit iframe");
const draw = (page: Page) =>
  editor(page).getByRole("button", { name: "Draw a hole" }).click();
const saveEdits = (page: Page) =>
  page.getByRole("button", { name: "Save as next version" });
const fullWindow = (page: Page) =>
  page.getByRole("button", { name: "Full window", exact: true });
const exitFullWindow = (page: Page) =>
  page.getByRole("button", { name: "Exit full window" });
/** The Edit tab beside the conversation, as a user who left the full window keeps it. */
const keepSplit = (page: Page) =>
  page.addInitScript(() => {
    if (window === window.top)
      window.localStorage.setItem("cad-design:editor-size", "split");
  });

test("a SolidCraft design is drawn in the Edit tab, saved as the next version, and unsaved changes go with a message", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  const server = await mockEditor(page);
  await page.goto(pageURL);
  await newDesign(page, "SolidCraft");
  const design = [...backend.designs.values()][0]!;
  await expect(
    page.getByText("Or draw it yourself in the Edit tab."),
  ).toBeVisible();
  // The editor loads when the tab is chosen, not with the design.
  expect(server.loads).toBe(0);

  await tab(page, "Edit").click();
  await expect(editorStatus(page)).toHaveText("An empty design");
  await expect(page.locator(".panel.edit iframe")).toHaveAttribute(
    "sandbox",
    "allow-scripts allow-downloads",
  );
  await expect(saveEdits(page)).toBeDisabled();
  // Over everything else, the app's own sidebar and header included.
  const covers = async () => {
    const { width, height } = page.viewportSize()!;
    expect(await page.locator(".panel.edit").boundingBox()).toEqual({
      x: 0,
      y: 0,
      width,
      height,
    });
    for (const [x, y] of [
      [2, 2],
      [width - 2, 2],
      [2, height - 2],
      [width - 2, height - 2],
    ] as const)
      expect(
        await page.locator(".panel.edit").evaluate(
          (panel, at) => {
            const root = panel.getRootNode() as ShadowRoot;
            return (
              document.elementFromPoint(at.x, at.y) === root.host &&
              panel.contains(root.elementFromPoint(at.x, at.y))
            );
          },
          { x, y },
        ),
        `at ${x},${y}`,
      ).toBe(true);
  };
  await covers();
  await expect(page.locator(".chat")).toHaveAttribute("inert", "");
  await draw(page);
  await expect(editorStatus(page)).toHaveText("Your drawing is not saved");
  // Out of the full window and back: the same frame, so nothing loads again.
  const note = page.getByText(
    "Your changes in the Edit tab go with your next message.",
  );
  await exitFullWindow(page).click();
  await expect(note).toBeVisible();
  await expect(page.locator(".chat")).not.toHaveAttribute("inert");
  await fullWindow(page).click();
  await covers();
  expect(server.loads).toBe(1);

  // Save goes back to the conversation, which shows what comes of it. It stores the drawing and starts a run that makes it the next version.
  await saveEdits(page).click();
  await expect(prompt(page)).toBeVisible();
  await expect(fullWindow(page)).toBeVisible();
  await expect(editorStatus(page)).toHaveText("v1");
  await expect(note).toBeHidden();
  const drawn = solidcraft("hole");
  expect(backend.uploads).toEqual([
    {
      thread: design.thread_id,
      filename: "edited.json",
      type: "application/json",
      size: drawn.length,
    },
  ]);
  const [saved] = backend.calledWith("prompt");
  expect(saved!.payload.edited).toEqual({
    filename: "edited.json",
    size: drawn.length,
  });
  expect(String(saved!.payload.text)).toMatch(
    /^I changed the design by hand in the Edit tab\./,
  );
  await tab(page, "Code").click();
  await expect(page.getByLabel("Code", { exact: true })).toHaveText(drawn);

  // Changes not saved go with a message, from whichever tab it is sent.
  await tab(page, "Edit").click();
  await covers();
  await draw(page);
  await expect(editorStatus(page)).toHaveText("v1 with unsaved changes");
  await exitFullWindow(page).click();
  await tab(page, "Preview").click();
  await prompt(page).fill("Round the corners");
  await send(page);
  await expect.poll(() => backend.calledWith("prompt").length).toBe(2);
  expect(backend.calledWith("prompt")[1]!.payload).toMatchObject({
    text: "Round the corners",
    edited: { filename: "edited-v1.json", version: 1 },
  });
  // The user left the full window, so the tab opens beside the conversation now.
  await tab(page, "Edit").click();
  await expect(fullWindow(page)).toBeVisible();
  await expect(editorStatus(page)).toHaveText("v2");

  // A message without a change carries none, and its version opens in the same frame.
  await prompt(page).fill("Make it taller");
  await send(page);
  await expect(editorStatus(page)).toHaveText("v3");
  expect(backend.calledWith("prompt")[2]!.payload).not.toHaveProperty("edited");
  await expect(editor(page).locator("#design")).toHaveText(
    solidcraft("by-the-model-3"),
  );
  expect(server.loads).toBe(1);
});

test("unsaved changes in the Edit tab outlast a newer version, a failed run and a leave, until the user drops them", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  await keepSplit(page);
  await mockEditor(page);
  const design = await backend.seed("Box", 1, "solidcraft");
  await page.goto(pageURL);
  await card(page, "Box").getByRole("button").first().click();
  await tab(page, "Edit").click();
  await expect(editorStatus(page)).toHaveText("v1");

  // Drawn on while a run works: its version leaves the changes in the editor.
  backend.render = false;
  backend.holdRun = true;
  await prompt(page).fill("Make it taller");
  await send(page);
  await draw(page);
  await expect(editorStatus(page)).toHaveText("v1 with unsaved changes");
  await expect(saveEdits(page)).toBeDisabled();
  await backend.writeVersion(design);
  backend.holdRun = false;
  await expect(editorStatus(page)).toHaveText(
    "v1 with unsaved changes; the other tabs show v2",
  );
  await expect(
    page.getByText(
      "The Edit tab holds unsaved changes to v1, which your next message does not carry.",
    ),
  ).toBeVisible();
  await prompt(page).fill("And the height?");
  await send(page);
  await expect.poll(() => backend.calledWith("prompt").length).toBe(2);
  expect(backend.calledWith("prompt")[1]!.payload).not.toHaveProperty("edited");
  await expect(prompt(page)).toBeEnabled();

  // Leaving asks first; so does opening the newer version over them.
  const asked: string[] = [];
  let answer = false;
  page.on("dialog", (dialog) => {
    asked.push(dialog.message());
    return answer ? dialog.accept() : dialog.dismiss();
  });
  await page.getByRole("button", { name: "← Designs" }).click();
  await expect(tab(page, "Edit")).toBeVisible();
  const instead = page.getByRole("button", { name: "Open v2 instead" });
  await instead.click();
  await expect(instead).toBeVisible();
  answer = true;
  await instead.click();
  await expect(editorStatus(page)).toHaveText("v2");
  await expect(editor(page).locator("#design")).toHaveText(
    solidcraft("by-the-model-2"),
  );
  expect(asked).toEqual([
    "Leave without saving your changes in the Edit tab?",
    "Drop your unsaved changes to v1 for good?",
    "Drop your unsaved changes to v1 for good?",
  ]);

  // A run that made no version of what was sent leaves it unsaved again.
  await draw(page);
  await saveEdits(page).click();
  await expect.poll(() => backend.calledWith("prompt").length).toBe(3);
  await expect(prompt(page)).toBeEnabled();
  await expect(outcome(page)).toBeVisible();
  await expect(editorStatus(page)).toHaveText("v2 with unsaved changes");
});

test("without the editor the Edit tab gives the command that starts it, and a phone says how large it is first", async ({
  page,
}) => {
  const backend = await setup(page, 390);
  const server = await mockEditor(page);
  server.served = false;
  await backend.seed("Box", 1, "solidcraft");
  await page.goto(pageURL);
  await card(page, "Box").getByRole("button").first().click();
  await tab(page, "Edit").click();
  await expect(page.getByText(/downloads about 110 MB/)).toBeVisible();
  await page.getByRole("button", { name: "Open the editor" }).click();
  await expect(
    page.getByText("The SolidCraft editor is not running."),
  ).toBeVisible();
  await expect(page.locator(".panel.edit pre")).toHaveText("make solidcraft");
  // An update's nginx that was not restarted: starting the editor would not help.
  server.stale = true;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(
    page.getByText(
      "DeerFlow was updated, but its web server was not restarted.",
    ),
  ).toBeVisible();
  await expect(page.locator(".panel.edit pre")).toHaveText("make up");
  await expect(tab(page, "Prompt")).toBeVisible();
  server.stale = false;
  expect(server.loads).toBe(0);

  // Its download breaks off: the tab says why at once, and Retry loads it again.
  server.served = true;
  server.breaks = true;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(editorStatus(page)).toHaveText(
    "The editor did not start: Failed to fetch.",
  );
  server.breaks = false;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(editorStatus(page)).toHaveText("v1");
  expect(server.loads).toBe(2);
  await draw(page);
  await expect(editorStatus(page)).toHaveText("v1 with unsaved changes");
  // One row of controls, and the rest of the phone is the editor's.
  const frame = await page.locator(".panel.edit iframe").boundingBox();
  expect(frame!.width).toBe(390);
  expect(frame!.height).toBeGreaterThan(page.viewportSize()!.height - 60);
  await exitFullWindow(page).click();
  // The Prompt pane covers the whole phone: the editor behind it still answers.
  await tab(page, "Prompt").click();
  // Drawn but not seen: no key and no screen reader reaches it.
  await expect(page.locator(".work")).toHaveAttribute("inert", "");
  await prompt(page).fill("Round the corners");
  await send(page);
  await expect.poll(() => backend.calledWith("prompt").length).toBe(1);
  expect(backend.calledWith("prompt")[0]!.payload).toMatchObject({
    edited: { filename: "edited-v1.json", version: 1 },
  });
});

test("each card shows its design's newest render, an older version's when the newest has none, or says there is none", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  await backend.seed("Empty", 0);
  const older = await backend.seed("Older", 2);
  backend.dropViews(older, 2);
  const bracket = await backend.seed("Bracket", 2);
  const listed = bracket.updated_at;
  await page.goto(pageURL);

  await expect(thumbnail(page, "Bracket")).toHaveAttribute("src", render(2));
  await expect(card(page, "Bracket").getByText(/^v2 · /)).toBeVisible();
  await expect
    .poll(() =>
      thumbnail(page, "Bracket").evaluate(
        (image: HTMLImageElement) => image.complete && image.naturalWidth,
      ),
    )
    .toBe(1);
  // v2 rendered no views: the card shows v1's, and says it is v1's.
  await expect(thumbnail(page, "Older")).toHaveAttribute("src", render(1));
  await expect(card(page, "Older").getByText(/^v1 · /)).toBeVisible();
  await expect(card(page, "Empty").getByText("No render yet")).toBeVisible();
  await expect(card(page, "Empty").locator("img")).toHaveCount(0);
  // The thumbnail is decorative: it adds nothing to the card button's name.
  await expect(page.getByRole("button", { name: /No render yet/ })).toHaveCount(
    0,
  );

  // A run renders v3. Its own updates to the design's time are undone, as
  // when you leave while it is still running: closing the design alone makes
  // its card look again.
  await page.getByRole("button", { name: /Bracket/ }).click();
  const version = page.getByRole("combobox", { name: "Version" });
  await expect(version).toHaveValue("2");
  await prompt(page).fill("Make the peg taller");
  await send(page);
  await expect(version).toHaveValue("3");
  await expect(prompt(page)).toBeEnabled();
  bracket.updated_at = listed;
  await page.getByRole("button", { name: "← Designs" }).click();
  await expect(thumbnail(page, "Bracket")).toHaveAttribute("src", render(3));
  await expect(card(page, "Bracket").getByText(/^v3 · /)).toBeVisible();
  await expect(thumbnail(page, "Older")).toHaveAttribute("src", render(1));
});

test("a card looks for its render only when it scrolls near view", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  for (let i = 1; i <= 40; i++)
    await backend.seed(`Part ${String(i).padStart(2, "0")}`);
  await page.goto(pageURL);
  const lookups = () =>
    backend.fileRequests.filter((request) => request === `list ${FOLDER}`)
      .length;

  await expect(thumbnail(page, "Part 01")).toHaveAttribute("src", render(1));
  // Wait until the lookups stop: the cards in or near view are done, and the
  // ones further down have not listed their folders.
  let seen = -1;
  await expect
    .poll(
      () => {
        const now = lookups();
        const settled = now === seen;
        seen = now;
        return settled;
      },
      { intervals: [500] },
    )
    .toBe(true);
  expect(seen).toBeLessThan(40);
  await expect(thumbnail(page, "Part 40")).toHaveCount(0);

  await card(page, "Part 40").scrollIntoViewIfNeeded();
  await expect(thumbnail(page, "Part 40")).toHaveAttribute("src", render(1));
  expect(lookups()).toBeGreaterThan(seen);
});

test("a slow answer to an earlier list request never draws over a newer one", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  await backend.seed("Live part");
  const trashed = await backend.seed("Trashed part");
  trashed.deleted_at = new Date().toISOString();
  // Hold the first list_designs (the live list) until the trash has answered.
  let release: () => void = () => undefined;
  let first: Request | null = null;
  await page.route(
    "**/api/plugins/cad-design/actions/list_designs",
    async (route) => {
      if (!first) {
        first = route.request();
        await new Promise<void>((resolve) => (release = resolve));
      }
      await route.fallback();
    },
  );
  await page.goto(pageURL);
  await expect.poll(() => first !== null).toBe(true);

  await page.getByRole("button", { name: "Trash" }).click();
  await expect(card(page, "Trashed part")).toBeVisible();
  const lateAnswer = page.waitForResponse(
    (response) => response.request() === first,
  );
  release();
  await lateAnswer;
  await page.waitForTimeout(500);
  await expect(card(page, "Live part")).toHaveCount(0);
  await expect(card(page, "Trashed part")).toBeVisible();
});

test("the composer's model picker, mode and effort choose the run, and the prompt carries the chat's run context", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  await mockModels(page);
  await backend.seed("Bracket");
  await page.goto(pageURL);
  await page.getByRole("button", { name: /Bracket/ }).click();

  // The host draws the chat's controls inside the page's composer.
  const controls = page.locator('[data-slot="plugin-composer-controls"]');
  await expect(controls.getByText("Main agent")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Model" })).toHaveCount(0);

  // The model dialog searches, sorts and lists the shared rows.
  await controls.getByRole("button", { name: /Main agent/ }).click();
  const search = page.getByPlaceholder("Search models...");
  await expect(search).toBeVisible();
  await expect(page.getByText("Group by provider")).toBeVisible();
  await search.fill("fast");
  await expect(page.getByRole("option", { name: /Smart Model/ })).toHaveCount(
    0,
  );
  await page.getByRole("option", { name: /Fast Model/ }).click();
  await expect(controls.getByText("Fast Model")).toBeVisible();

  // A model without thinking offers no Reasoning mode; Pro and Ultra stay.
  await controls.getByRole("button", { name: "Pro", exact: true }).click();
  const menu = page.getByRole("menu");
  await expect(menu.getByText("Ultra", { exact: true })).toBeVisible();
  await expect(menu.getByText("Reasoning", { exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");

  // Back to the thinking model, then Ultra, then an effort below its preset.
  await controls.getByRole("button", { name: /Main agent/ }).click();
  await page.getByPlaceholder("Search models...").fill("smart");
  await page.getByRole("option", { name: /Smart Model/ }).click();
  await controls.getByRole("button", { name: "Pro", exact: true }).click();
  await page
    .getByRole("menuitem")
    .filter({ has: page.getByText("Ultra", { exact: true }) })
    .click();
  // As in the chat composer, the menu can stay open after a pick; while it is
  // open the rest of the page is hidden from the accessibility tree.
  await page.keyboard.press("Escape");
  await expect(controls.getByText("Subagent")).toBeVisible();
  await controls
    .getByRole("button", { name: "Reasoning Effort: High" })
    .click();
  await page
    .getByRole("menuitem")
    .filter({ has: page.getByText("Medium", { exact: true }) })
    .click();
  await page.keyboard.press("Escape");
  await expect(
    controls.getByRole("button", { name: "Reasoning Effort: Medium" }),
  ).toBeVisible();

  await prompt(page).fill("A bracket with two holes");
  await send(page);
  await expect.poll(() => backend.calledWith("prompt").length).toBe(1);
  expect(backend.calledWith("prompt")[0]!.payload.context).toEqual({
    model_name: "smart-model",
    mode: "ultra",
    thinking_enabled: true,
    is_plan_mode: true,
    subagent_enabled: true,
    reasoning_effort: "medium",
  });

  // The choice is the design's own and survives a reload.
  await page.reload();
  await page.getByRole("button", { name: /Bracket/ }).click();
  await expect(
    controls.getByRole("button", { name: "Ultra", exact: true }),
  ).toBeVisible();
  await expect(controls.getByText("Smart Model")).toBeVisible();
});

test("a turn that makes no version says so, and the next one shows it", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  backend.render = false;
  // A long bash output the host saved for the model to read back: not a file the run made.
  backend.extraFiles = ["/mnt/user-data/outputs/.tool-results/bash-3f9a1c.txt"];
  await page.goto(pageURL);
  await newDesign(page);

  await prompt(page).fill("A plate with two holes");
  await send(page);
  await expect(page.getByText(TEXT_ANSWER)).toBeVisible();
  await expect(
    page.getByText(
      "The model answered without making a new version, so the preview did not change.",
    ),
  ).toBeVisible();
  await expect(prompt(page)).toBeEnabled();
  await expect(page.getByText(/^No version yet/)).toBeVisible();
  // The preview pane says so too, and that the run wrote no file at all.
  await expect(outcome(page).getByText(NO_VERSION)).toBeVisible();
  await expect(outcome(page).getByText(WROTE_NOTHING)).toBeVisible();
  await expect(outcome(page).getByRole("link")).toHaveCount(0);

  backend.render = true;
  await prompt(page).fill("M4, please");
  await send(page);
  await expect(
    page.getByText("v1 · 2 bodies · rendered in 2.5 s"),
  ).toBeVisible();
  await expect(page.getByText(/without making a new version/)).toHaveCount(0);
  await expect(page.getByText(/^The last run made no new version/)).toHaveCount(
    0,
  );
  await expect(outcome(page)).toBeHidden();
});

test("a run that asks a question shows it open as the assistant's question and says it waits for an answer", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  backend.ask = true;
  await page.goto(pageURL);
  await newDesign(page);

  await prompt(page).fill("A plate with two holes");
  await send(page);
  await expect(prompt(page)).toBeEnabled();
  // The question, its options and who asks it are visible without a click.
  const question = page.locator(".msg.assistant.question");
  await expect(question).toHaveCount(1);
  await expect(question.locator(".who")).toHaveText("The assistant asks");
  await expect(question.locator(".text")).toHaveText(ASKED_TEXT);
  await expect(question.getByText(/1\. M3/)).toBeVisible();
  await expect(question.getByText(/2\. M4/)).toBeVisible();
  // Not a closed tool result, and its chip names the question, not its type.
  await expect(page.getByText("ask_clarification result")).toHaveCount(0);
  await expect(page.locator("details.msg.tool")).toHaveCount(0);
  await expect(
    page.getByText(
      "ask_clarification: Which bolt size should the holes take?",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(page.getByText(/approach_choice/)).toHaveCount(0);
  // The note says the run waits for the answer, not that it made no version.
  await expect(
    page.getByText("The assistant asked a question; answer it below."),
  ).toBeVisible();
  await expect(page.getByText(/without making a new version/)).toHaveCount(0);

  // The answer goes in the prompt box, and the next run renders.
  backend.ask = false;
  await prompt(page).fill("M4, please");
  await send(page);
  await expect(
    page.getByText("v1 · 2 bodies · rendered in 2.5 s"),
  ).toBeVisible();
  await expect(page.getByText(/answer it below/)).toHaveCount(0);
  // The question stays in the conversation.
  await expect(question.locator(".text")).toHaveText(ASKED_TEXT);
});

test("a run that renders into another folder says so in the preview pane, on a phone too, and links what it wrote", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  // SKILL.md's <design> read as cadkit's own example, plus a zip made by hand.
  backend.renderInto = STAND;
  backend.extraFiles = [`${STAND}.zip`];
  await page.goto(pageURL);
  await newDesign(page);

  await prompt(page).fill("A phone stand");
  await send(page);
  // The answer claims the version; none reached the design's folder.
  await expect(page.getByText("v1 is ready.")).toBeVisible();
  await expect(prompt(page)).toBeEnabled();
  await expect(page.getByText(/^No version yet/)).toBeVisible();
  await expect(outcome(page).getByText(NO_VERSION)).toBeVisible();
  await expect(outcome(page).getByText(STRAY)).toBeVisible();
  for (const name of [
    "stand/v1/plate.stl",
    "stand/v1/peg.stl",
    "stand/v1/print/print.gcode",
    "stand.zip",
  ])
    await expect(download(page, name)).toHaveAttribute(
      "href",
      downloadHref(name),
    );
  await expect(outcome(page).getByText(WROTE_NOTHING)).toHaveCount(0);

  // A phone shows the Preview pane first, and the banner is in it.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(tab(page, "Preview").first()).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(prompt(page)).toBeHidden();
  await expect(outcome(page).getByText(NO_VERSION)).toBeVisible();
  await expect(download(page, "stand.zip")).toBeVisible();
});

test("a run followed again after a reload says it made no version when it ends", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  backend.renderInto = STAND;
  await page.goto(pageURL);
  await newDesign(page);
  backend.holdRun = true;
  await prompt(page).fill("A phone stand");
  await send(page);
  const stop = page.getByRole("button", { name: "Stop", exact: true });
  await expect(stop).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: /Untitled design/ }).click();
  await expect(stop).toBeVisible();
  // Nothing is said while the run may still render.
  await expect(outcome(page)).toBeHidden();
  backend.holdRun = false;
  await expect(prompt(page)).toBeEnabled();
  await expect(outcome(page).getByText(NO_VERSION)).toBeVisible();
  await expect(outcome(page).getByText(STRAY)).toBeVisible();
  await expect(download(page, "stand/v1/plate.stl")).toHaveAttribute(
    "href",
    downloadHref("stand/v1/plate.stl"),
  );
});

test("reopening a design after its run ended says it made no version and why the host stopped it", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  const bracket = await backend.seed("Bracket");
  backend.render = false;
  backend.endStatus = "error";
  backend.stopReason = "loop_capped";
  await page.goto(pageURL);
  await page.getByRole("button", { name: /Bracket/ }).click();
  await expect(page.getByRole("combobox", { name: "Version" })).toHaveValue(
    "1",
  );
  backend.holdRun = true;
  await prompt(page).fill("Make the peg taller");
  await send(page);
  await expect(
    page.getByRole("button", { name: "Stop", exact: true }),
  ).toBeVisible();

  // Leave while it works; it ends, in error, while the design is closed.
  await page.getByRole("button", { name: "← Designs" }).click();
  backend.holdRun = false;
  const reason = "The host stopped it: it kept repeating the same tool calls.";
  for (let open = 0; open < 2; open++) {
    // The second time the run is over for the design too (run_status said so
    // on the first): only its last run is left to read.
    if (open === 1) expect(bracket.run_id).toBeNull();
    await page.getByRole("button", { name: /Bracket/ }).click();
    await expect(outcome(page).getByText(STILL_V1)).toBeVisible();
    await expect(outcome(page).getByText(reason)).toBeVisible();
    await expect(outcome(page).getByText(WROTE_NOTHING)).toBeVisible();
    await expect(page.getByText(/^10 × 10 × 21 mm/)).toBeVisible();
    await page.getByRole("button", { name: "← Designs" }).click();
  }
});

/** The open design's notice under its bar (not the preview pane's banner). */
const designNotice = (page: Page) =>
  page.locator(".design:not([hidden]) > .notice[role=status]");
/**
 * The step limit's error as the host words it for a design run, which asks
 * for the chat's 1000 steps, then the one line the notice makes of it: the
 * host's sentence, with its limit, is the notice's own line, and its closing
 * sentence is said by the page.
 */
const STEP_LIMIT_CAUSE =
  "The run stopped at its step limit (recursion_limit=1000) before finishing.";
const STEP_LIMIT = `${STEP_LIMIT_CAUSE} Send a message to continue.`;
const CAPPED =
  "The run reached its step limit (1000 steps) before it finished.";
const startsWith = (text: string) =>
  new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
const KEPT =
  "What it rendered so far is kept. Send a message to continue where it stopped.";
const GO_ON = "Send a message to continue where it stopped.";

test("a run the step limit stopped keeps its version and says why, in the host's words, and how to go on", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  backend.endStatus = "error";
  backend.stopReason = "recursion_capped";
  backend.endError = STEP_LIMIT;
  await page.goto(pageURL);
  await newDesign(page);
  await prompt(page).fill("A plate with a peg");
  await send(page);
  await expect(prompt(page)).toBeEnabled();

  // Not "The run failed.": one line says it reached the limit and how far,
  // then what is kept and the way on; the host's own sentences are not
  // repeated under it.
  const notice = designNotice(page);
  await expect(notice).toBeVisible();
  await expect(notice).toContainText(startsWith(CAPPED));
  await expect(notice).not.toContainText("The run failed.");
  await expect(notice.locator(".line")).toHaveText([KEPT]);
  await expect(notice).not.toContainText("The run stopped at its step limit");
  await expect(notice.getByText(/Send a message/)).toHaveCount(1);
  // What it rendered stays on screen: v1, with no banner saying otherwise.
  await expect(page.getByRole("combobox", { name: "Version" })).toHaveValue(
    "1",
  );
  await expect(
    page.getByText("v1 · 2 bodies · rendered in 2.5 s"),
  ).toBeVisible();
  await expect(outcome(page)).toBeHidden();

  // Stopped by the limit before it rendered: nothing is said to be kept, and
  // the preview's banner says it made no version.
  backend.render = false;
  await prompt(page).fill("Add a fillet");
  await send(page);
  await expect(prompt(page)).toBeEnabled();
  await expect(notice).toContainText(startsWith(CAPPED));
  await expect(notice.locator(".line")).toHaveText([GO_ON]);
  await expect(notice.getByText(/kept/)).toHaveCount(0);
  await expect(outcome(page).getByText(STILL_V1)).toBeVisible();
  backend.render = true;

  // Another failure: its reason alone, as text, whatever it holds.
  backend.stopReason = null;
  backend.endError =
    'Artifact delivery incomplete: <b>no</b> produced output <img src=x onerror="window.__cadXss=1"> was presented';
  await prompt(page).fill("Taller, please");
  await send(page);
  await expect(prompt(page)).toBeEnabled();
  await expect(page.getByRole("combobox", { name: "Version" })).toHaveValue(
    "2",
  );
  await expect(notice).toContainText(/^The run failed\./);
  await expect(notice.locator(".line")).toHaveText([backend.endError]);
  await expect(notice.locator("b, img")).toHaveCount(0);
  expect(await page.evaluate(() => Reflect.get(window, "__cadXss"))).toBe(
    undefined,
  );
  await expect(notice.getByText(GO_ON)).toHaveCount(0);
});

test("a run that rendered without present_files ends as a success, not as a failed run", async ({
  page,
}) => {
  // Its stream holds a bash render and no present_files call; the host counts
  // the design folder as shown by the page (actions.py prompt), so run_status
  // says success.
  const backend = await setup(page, 1440);
  await page.goto(pageURL);
  await newDesign(page);
  await prompt(page).fill("A plate with a peg");
  await send(page);
  await expect(prompt(page)).toBeEnabled();
  await expect(page.getByText("v1 is ready.")).toBeVisible();
  await expect(
    page.getByText("v1 · 2 bodies · rendered in 2.5 s"),
  ).toBeVisible();
  await expect(page.getByText("The run failed.")).toHaveCount(0);
  await expect(designNotice(page)).toBeHidden();
  await expect(outcome(page)).toBeHidden();
  // The page never names the folder itself: the server sets it on the run.
  expect(backend.calledWith("prompt")[0]!.payload.context).not.toHaveProperty(
    "deerflow_surface_presented_paths",
  );
  expect(backend.streams.size).toBe(1);
  expect([...backend.streams.values()][0]).not.toContain("present_files");
});

test("a version whose render was cut short says it stopped once the run has ended", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  // The command's time limit killed cadkit after it copied model.scad.
  backend.partial = true;
  await page.goto(pageURL);
  await newDesign(page);
  backend.holdRun = true;
  await prompt(page).fill("A plate");
  await send(page);

  const info = page.locator(".work .info");
  const rendering =
    "v1 has no report.json yet: cadkit is still rendering it, or the render stopped. Showing the STL files it holds.";
  const stopped =
    /^v1 has no report\.json: its render stopped before it finished/;
  await expect(page.getByRole("combobox", { name: "Version" })).toHaveValue(
    "1",
  );
  await expect(info.getByText(rendering)).toBeVisible();
  backend.holdRun = false;
  await expect(prompt(page)).toBeEnabled();
  await expect(info.getByText(stopped)).toBeVisible();
  await expect(page.getByText(rendering)).toHaveCount(0);
  // It did make v1: no banner.
  await expect(outcome(page)).toBeHidden();

  await page.getByRole("button", { name: "← Designs" }).click();
  await page.getByRole("button", { name: /Untitled design/ }).click();
  await expect(info.getByText(stopped)).toBeVisible();
  await expect(page.getByText(rendering)).toHaveCount(0);
  await tab(page, "Checks").click();
  await expect(page.locator(".work .checks").getByText(stopped)).toBeVisible();
});

test("a failed run_status while the run works is asked again, not taken for the run's end", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  await page.goto(pageURL);
  await newDesign(page);
  backend.holdRun = true;
  backend.failStatus = 2;
  await prompt(page).fill("A plate with a peg");
  await send(page);

  const stop = page.getByRole("button", { name: "Stop", exact: true });
  // Two failed asks, then one that says the run still works.
  await expect
    .poll(() => backend.calledWith("run_status").length, { timeout: 15_000 })
    .toBeGreaterThanOrEqual(3);
  await expect(stop).toBeVisible();
  await expect(prompt(page)).toBeDisabled();
  backend.holdRun = false;
  await expect(prompt(page)).toBeEnabled();
  await expect(stop).toBeHidden();
  await expect(
    page.getByText("v1 · 2 bodies · rendered in 2.5 s"),
  ).toBeVisible();
  await expect(outcome(page)).toBeHidden();
});

test("a run on the older version on screen links what it wrote there and names a render into its folder", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  const bracket = await backend.seed("Bracket", 2);
  await page.goto(pageURL);
  await page.getByRole("button", { name: /Bracket/ }).click();
  const version = page.getByRole("combobox", { name: "Version" });
  await expect(version).toHaveValue("2");
  await version.selectOption("1");
  await expect(page.getByText(/^10 × 10 × 21 mm/)).toBeVisible();
  backend.render = false;
  backend.holdRun = true;
  await prompt(page).fill("Export this one as a zip");
  await send(page);
  await expect(
    page.getByRole("button", { name: "Stop", exact: true }),
  ).toBeVisible();
  // cadkit export into the version the brief named, and a render whose
  // --design was that version's folder, which nests it one folder down.
  const tree = backend.trees.get(bracket.thread_id)!;
  const fresh = () => ({
    body: Buffer.from("PK"),
    modified: mockNow(),
  });
  for (const name of [
    "v1/design.zip",
    "v1/v1/model.scad",
    "v1/v1/plate.stl",
    "v1/v1/report.json",
  ])
    tree.set(`${FOLDER}/${name}`, fresh());
  backend.holdRun = false;
  await expect(prompt(page)).toBeEnabled();
  // The banner names the version on screen, and finds what the run wrote in it.
  await expect(outcome(page).getByText(STILL_V1)).toBeVisible();
  await expect(
    outcome(page).getByText(
      "It rendered into outputs/design/v1/v1, which this page does not show.",
    ),
  ).toBeVisible();
  for (const name of ["design/v1/design.zip", "design/v1/v1/plate.stl"])
    await expect(download(page, name)).toHaveAttribute(
      "href",
      downloadHref(name),
    );
  await expect(outcome(page).getByText(WROTE_NOTHING)).toHaveCount(0);

  // Reopened, the newest is on screen; v1's own time still says the run wrote there.
  await page.getByRole("button", { name: "← Designs" }).click();
  await page.getByRole("button", { name: /Bracket/ }).click();
  await expect(version).toHaveValue("2");
  await expect(
    outcome(page).getByText(
      "The last run made no new version: nothing was rendered into /mnt/user-data/outputs/design, so the preview still shows v2, whatever its answer says.",
    ),
  ).toBeVisible();
  await expect(download(page, "design/v1/design.zip")).toBeVisible();
});

test("a run that only exported the newest version gets a plain note with its files, and the host's reason in words", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  const bracket = await backend.seed("Bracket");
  await page.goto(pageURL);
  await page.getByRole("button", { name: /Bracket/ }).click();
  await expect(page.getByRole("combobox", { name: "Version" })).toHaveValue(
    "1",
  );
  backend.render = false;
  backend.holdRun = true;
  await prompt(page).fill("Export it as a zip, please");
  await send(page);
  await expect(
    page.getByRole("button", { name: "Stop", exact: true }),
  ).toBeVisible();
  const tree = backend.trees.get(bracket.thread_id)!;
  for (const name of ["design-v1.zip", "bodies.3mf"])
    tree.set(`${FOLDER}/v1/${name}`, {
      body: Buffer.from("PK"),
      modified: mockNow(),
    });
  backend.stopReason = "model_length_capped";
  backend.holdRun = false;
  await expect(prompt(page)).toBeEnabled();
  await expect(
    outcome(page).getByText(
      "The last run made no new version; it added these files to v1:",
    ),
  ).toBeVisible();
  await expect(outcome(page)).toHaveClass(/\badded\b/);
  for (const name of ["design/v1/bodies.3mf", "design/v1/design-v1.zip"])
    await expect(download(page, name)).toHaveAttribute(
      "href",
      downloadHref(name),
    );
  await expect(
    outcome(page).getByText(
      "The host stopped it: the model's answer reached the model's output length limit.",
    ),
  ).toBeVisible();
  await expect(outcome(page).getByText(/whatever its answer says/)).toHaveCount(
    0,
  );
  await expect(outcome(page).getByText(/model_length_capped/)).toHaveCount(0);
});

test("run_status answering for another account ends following the run and asks for a reload", async ({
  page,
}) => {
  await setup(page, 1440);
  await page.goto(pageURL);
  await newDesign(page);
  // The plugin route's answer once another account signed in on this browser.
  let asked = 0;
  await page.route("**/api/plugins/cad-design/actions/run_status", (route) => {
    asked += 1;
    return route.fulfill({
      status: 409,
      json: { detail: "Account changed; reload this plugin view." },
    });
  });
  await prompt(page).fill("A plate");
  await send(page);
  // Not asked again every 2 s for ever: the run settles at the first answer.
  await expect(
    page.getByText(
      "Another account signed in on this browser, so this page no longer follows the run. Reload the page.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Stop", exact: true }),
  ).toBeHidden();
  await expect(prompt(page)).toBeEnabled();
  expect(asked).toBe(1);
  // Whether the run ended is unknown, so it is not judged.
  await expect(outcome(page)).toBeHidden();
});

test("a prompt sent while an older version is shown names it, and the answer is shown", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  await backend.seed("Bracket", 2);
  await page.goto(pageURL);
  await page.getByRole("button", { name: /Bracket/ }).click();

  const version = page.getByRole("combobox", { name: "Version" });
  await expect(version).toHaveValue("2");
  await expect(page.getByText(/^10 × 10 × 22 mm/)).toBeVisible();
  await version.selectOption("1");
  await expect(page.getByText(/^10 × 10 × 21 mm/)).toBeVisible();
  await expect(
    page.getByText(
      "You are looking at v1; your next message tells the model so.",
    ),
  ).toBeVisible();

  await prompt(page).fill("Make this one taller");
  await send(page);
  await expect.poll(() => backend.calledWith("prompt").length).toBe(1);
  expect(backend.calledWith("prompt")[0]!.payload).toMatchObject({
    viewing: 1,
    newest: 2,
  });
  // The run's new version is the answer: it is shown, not the one picked.
  await expect(version).toHaveValue("3");
  await expect(page.getByText(/^10 × 10 × 23 mm/)).toBeVisible();
  await expect(page.getByText(/You are looking at v/)).toHaveCount(0);
});

test("at 390 px the page switches between the Prompt and Preview tabs", async ({
  page,
}) => {
  const backend = await setup(page, 390);
  await backend.seed("Phone part");
  await page.goto(pageURL);
  await page.getByRole("button", { name: /Phone part/ }).click();

  await expect(tab(page, "Prompt")).toBeVisible();
  await expect(tab(page, "Preview").first()).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.locator("canvas")).toBeVisible();
  await expect(prompt(page)).toBeHidden();
  await expect(page.getByText("plate", { exact: true })).toBeVisible();

  await tab(page, "Prompt").click();
  await expect(prompt(page)).toBeVisible();
  await expect(page.locator("canvas")).toBeHidden();

  await tab(page, "Preview").first().click();
  await expect(page.locator("canvas")).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
});

/** Opens a seeded design and waits until both of its bodies are drawn. */
async function openDrawn(page: Page, title: string) {
  await page.goto(pageURL);
  await page.getByRole("button", { name: new RegExp(title) }).click();
  await expect(page.getByText(/^60 × 40 × 6 mm/)).toBeVisible();
  await expect(page.getByText(/^Loading v\d/)).toHaveCount(0);
}

/**
 * Where a view draws a spot of the seeded part, in page pixels, by its
 * millimetres to the right, up and towards the viewer from the middle of the
 * part's box (60 × 40 × 27 mm around 0, 0, 10.5). The camera is fit()'s
 * (viewer.js): a 30 degree view of the whole box.
 */
async function spot(page: Page, right: number, up: number, near: number) {
  const box = (await page.locator("canvas").boundingBox())!;
  const tangent = Math.tan(Math.PI / 12);
  const narrow = Math.atan(tangent * Math.min(1, box.width / box.height));
  const radius = Math.hypot(60, 40, 27) / 2;
  const depth = (radius / Math.sin(narrow)) * 1.05 - near;
  const scale = box.height / 2 / tangent / depth;
  return [
    box.x + box.width / 2 + right * scale,
    box.y + box.height / 2 - up * scale,
  ] as const;
}
const toolbar = (page: Page, view: string) =>
  page.getByRole("button", { name: `${view} view`, exact: true }).click();
const marked = (page: Page) => page.locator(".pick");

test("a click on the part marks that body and point for the next message; a drag and a click beside it do not", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  backend.render = false;
  await backend.seed("Bracket");
  await openDrawn(page, "Bracket");

  // From above, the middle of the peg's top: CAD (5, 5, 24).
  await toolbar(page, "Top");
  const [x, y] = await spot(page, 5, 5, 13.5);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y, { steps: 5 });
  await page.mouse.move(x, y, { steps: 5 });
  await page.mouse.up();
  await expect(marked(page)).toBeHidden();
  const canvas = (await page.locator("canvas").boundingBox())!;
  await page.mouse.click(canvas.x + 10, canvas.y + canvas.height - 10);
  await expect(marked(page)).toBeHidden();
  await toolbar(page, "Top");
  await page.mouse.click(x, y);
  await expect(marked(page)).toContainText(
    /Marked: peg at X \S+, Y \S+, Z 24 mm/,
  );

  // From the front, the plate's own front face: CAD (20, -20, 0). It takes the peg's place.
  await toolbar(page, "Front");
  await page.mouse.click(...(await spot(page, 20, -10.5, 20)));
  await expect(marked(page)).toContainText(/Marked: plate at X \S+, Y -20, /);

  // A mark alone is no message.
  await send(page);
  expect(backend.calledWith("prompt")).toHaveLength(0);
  await prompt(page).fill("Drill a hole here");
  await send(page);
  await expect.poll(() => backend.calledWith("prompt").length).toBe(1);
  const { pick, text } = backend.calledWith("prompt")[0]!.payload as {
    pick: { version: number; body: string; point: number[]; normal: number[] };
    text: string;
  };
  expect(text).toBe("Drill a hole here");
  expect(pick).toMatchObject({ version: 1, body: "plate", normal: [0, -1, 0] });
  expect(Math.abs(pick.point[0]! - 20)).toBeLessThan(0.5);
  expect(pick.point[1]).toBe(-20);
  expect(Math.abs(pick.point[2]!)).toBeLessThan(0.5);

  // It went with that message, whose bubble says so, and not with the next one.
  await expect(marked(page)).toBeHidden();
  await expect(prompt(page)).toBeEnabled();
  await expect(
    page.locator(".msg.user .chip").getByText(/^Marked: plate at X /),
  ).toBeVisible();
  await prompt(page).fill("Thanks");
  await send(page);
  await expect.poll(() => backend.calledWith("prompt").length).toBe(2);
  expect(backend.calledWith("prompt")[1]!.payload).not.toHaveProperty("pick");
});

test("a mark skips hidden bodies and goes with its remove button or when another version is opened", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  await backend.seed("Bracket", 2);
  await openDrawn(page, "Bracket");

  // With the peg hidden the same click reaches the plate under it.
  await page.getByRole("checkbox", { name: "Show peg" }).uncheck();
  await toolbar(page, "Top");
  const canvas = (await page.locator("canvas").boundingBox())!;
  const beside = [
    canvas.x + canvas.width / 2 + 25,
    canvas.y + canvas.height / 2 - 25,
  ] as const;
  await page.mouse.click(...beside);
  await expect(marked(page)).toContainText(/Marked: plate at .*, Z 3 mm/);

  const remove = page.getByRole("button", { name: "Remove the mark on plate" });
  await remove.press("Enter");
  await expect(marked(page)).toBeHidden();
  await expect(prompt(page)).toBeFocused();

  await page.mouse.click(...beside);
  await expect(marked(page)).toBeVisible();
  await page.getByRole("combobox", { name: "Version" }).selectOption("1");
  await expect(marked(page)).toBeHidden();
  await prompt(page).fill("Make it thicker");
  await send(page);
  await expect.poll(() => backend.calledWith("prompt").length).toBe(1);
  expect(backend.calledWith("prompt")[0]!.payload).not.toHaveProperty("pick");
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, isMobile: true });

  test("a tap marks the part, also where the mark's own button appears; a pinch does not; the mark shows in both tabs", async ({
    page,
  }) => {
    const backend = await setup(page, 390);
    backend.render = false;
    await backend.seed("Phone part");
    await openDrawn(page, "Phone part");

    await toolbar(page, "Top");
    const [x, y] = await spot(page, 5, 5, 13.5);
    // Two fingers that lift where they came down: still no tap.
    const touch = await page.context().newCDPSession(page);
    const first = { x, y, id: 0 };
    const second = { x: x + 40, y, id: 1 };
    for (const [type, touchPoints] of [
      ["touchStart", [first]],
      ["touchStart", [first, second]],
      ["touchEnd", []],
    ] as const)
      await touch.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: [...touchPoints],
      });
    await expect(marked(page)).toBeHidden();

    await toolbar(page, "Top");
    await page.touchscreen.tap(x, y);
    await expect(marked(page)).toContainText(/Marked: peg at .*, Z 24 mm/);

    // The chip lies over the preview here. On a part zoomed in to fill it, a tap
    // where the chip's button appears marks that spot and does not press it.
    const remove = page.getByRole("button", { name: /^Remove the mark/ });
    await page.mouse.move(x, y);
    for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -200);
    // Twice: the button's place follows the length of the text, which the first
    // of these taps brings close to that of the second.
    for (let i = 0; i < 2; i++) {
      const button = (await remove.boundingBox())!;
      await remove.press("Enter");
      await expect(marked(page)).toBeHidden();
      // The prompt is on the other tab, so the preview has the focus.
      await expect(page.locator(".viewport")).toBeFocused();
      await page.touchscreen.tap(
        button.x + button.width / 2,
        button.y + button.height / 2,
      );
      // The click that would press the button comes right after the tap.
      await page.waitForTimeout(300);
      await expect(marked(page)).toContainText(/Marked: (peg|plate) at /);
    }

    await toolbar(page, "Top");
    await page.touchscreen.tap(x, y);
    await expect(marked(page)).toContainText(/Marked: peg at .*, Z 24 mm/);
    await tab(page, "Prompt").click();
    await expect(marked(page)).toBeVisible();
    await prompt(page).fill("Make this taller");
    await send(page);
    await expect.poll(() => backend.calledWith("prompt").length).toBe(1);
    expect(backend.calledWith("prompt")[0]!.payload).toMatchObject({
      pick: { version: 1, body: "peg", normal: [0, 0, 1] },
    });
  });
});

test("without WebGL the preview says so and the bodies and checks still show", async ({
  page,
}) => {
  const backend = await setup(page, 1440, { webgl: false });
  await backend.seed("No GPU");
  await page.goto(pageURL);
  await page.getByRole("button", { name: /No GPU/ }).click();
  await expect(
    page.getByText("This browser could not start the 3D preview."),
  ).toBeVisible();
  await expect(page.getByText(/^60 × 40 × 6 mm/)).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await tab(page, "Checks").click();
  await expect(page.getByText("Rendered in 2.5 s.")).toBeVisible();
});

test("without the CAD container the list and the design show the setup commands", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  backend.container = false;
  await backend.seed("Waiting");
  await page.goto(pageURL);
  await expect(
    page.getByText("The Designs page needs the CAD container."),
  ).toBeVisible();
  await expect(
    page.getByText("make sandbox-enable MODE=container", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Waiting/ }).click();
  await expect(
    page.getByText("The Designs page needs the CAD container."),
  ).toBeVisible();
  await expect(
    page.getByText("then restart the Gateway. The CAD image builds itself"),
  ).toBeVisible();
});

/** The host's composer controls inside the page's composer. */
const composerControls = (page: Page) =>
  page.locator('[data-slot="plugin-composer-controls"]');

async function pickModel(page: Page, search: string, name: RegExp) {
  await composerControls(page)
    .getByRole("button", { name: /Main agent/ })
    .click();
  await page.getByPlaceholder("Search models...").fill(search);
  await page.getByRole("option", { name }).click();
}

async function pickMode(page: Page, current: string, mode: string) {
  await composerControls(page)
    .getByRole("button", { name: current, exact: true })
    .click();
  await page
    .getByRole("menuitem")
    .filter({ has: page.getByText(mode, { exact: true }) })
    .click();
  await page.keyboard.press("Escape");
}

async function openFromList(page: Page, title: string) {
  await page.getByRole("button", { name: "← Designs" }).click();
  await page.getByRole("button", { name: new RegExp(title) }).click();
}

test("each design keeps its own model, a new design starts from the last choice, and another browser reopens each on its own", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  await mockModels(page);
  const alpha = await backend.seed("Alpha");
  const beta = await backend.seed("Beta");
  await page.goto(pageURL);
  const controls = composerControls(page);

  // Alpha runs on the fast model.
  await page.getByRole("button", { name: /Alpha/ }).click();
  await expect(controls.getByText("Main agent")).toBeVisible();
  await pickModel(page, "fast", /Fast Model/);
  await expect(controls.getByText("Fast Model")).toBeVisible();
  await prompt(page).fill("A plate");
  await send(page);
  await expect(page.getByText("v2 is ready.")).toBeVisible();
  await expect(prompt(page)).toBeEnabled();

  // Beta shows the account default, not Alpha's pick, and runs on Ultra.
  await openFromList(page, "Beta");
  await expect(controls.getByText("Smart Model")).toBeVisible();
  await expect(controls.getByText("Fast Model")).toHaveCount(0);
  await pickMode(page, "Pro", "Ultra");
  await expect(
    controls.getByRole("button", { name: "Ultra", exact: true }),
  ).toBeVisible();
  await prompt(page).fill("A hinge");
  await send(page);
  await expect(page.getByText("v2 is ready.")).toBeVisible();
  await expect(prompt(page)).toBeEnabled();
  const [toAlpha, toBeta] = backend.calledWith("prompt");
  expect(toAlpha!.payload).toMatchObject({
    design_id: alpha.id,
    context: { model_name: "fast-model" },
  });
  expect(toBeta!.payload).toMatchObject({
    design_id: beta.id,
    context: { model_name: "smart-model", mode: "ultra" },
  });

  // A new design starts from the last choice, Beta's, and the server keeps it.
  await page.getByRole("button", { name: "← Designs" }).click();
  await newDesign(page);
  await expect(page.getByText(/^No version yet/)).toBeVisible();
  expect(backend.calledWith("create_design")[0]!.payload).toMatchObject({
    choice: { model_name: "smart-model", mode: "ultra" },
    language: "openscad",
  });
  await expect(controls.getByText("Smart Model")).toBeVisible();
  await expect(
    controls.getByRole("button", { name: "Ultra", exact: true }),
  ).toBeVisible();

  // Alpha still shows its own model, and its next prompt runs on it.
  await openFromList(page, "Alpha");
  await expect(controls.getByText("Fast Model")).toBeVisible();
  await prompt(page).fill("Taller");
  await send(page);
  await expect.poll(() => backend.calledWith("prompt").length).toBe(3);
  expect(backend.calledWith("prompt")[2]!.payload).toMatchObject({
    design_id: alpha.id,
    context: { model_name: "fast-model" },
  });
  await expect(prompt(page)).toBeEnabled();

  // Another browser: nothing stored here, so each design opens on the choice
  // its last prompt recorded on the server (get_design.choice).
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage))
      if (key.startsWith("deerflow.thread-context.plugin:"))
        localStorage.removeItem(key);
  });
  await page.reload();
  await page.getByRole("button", { name: /Alpha/ }).click();
  await expect(controls.getByText("Fast Model")).toBeVisible();
  await openFromList(page, "Beta");
  await expect(controls.getByText("Smart Model")).toBeVisible();
  await expect(
    controls.getByRole("button", { name: "Ultra", exact: true }),
  ).toBeVisible();
});

test("older messages load with Show earlier messages and survive a failed load and a run's end", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  const design = await backend.seed("Long talk");
  // 160 rows: the newest page holds 100 of them, turns 31 to 80.
  backend.seedHistory(design, 80);
  await page.goto(pageURL);
  await page.getByRole("button", { name: /Long talk/ }).click();

  await expect(page.getByText("Turn 80 answer")).toBeVisible();
  await expect(page.getByText("Turn 31 prompt")).toBeAttached();
  await expect(page.getByText("Turn 30 answer")).toHaveCount(0);
  // The feed names the model that answered.
  await expect(
    page.getByText("Assistant · gpt-oss:120b").first(),
  ).toBeAttached();
  const kept = page.getByText("Turn 40 answer", { exact: true });
  await kept.evaluate((node) => node.setAttribute("data-kept", "1"));
  const keptNode = page.locator('[data-kept="1"]');

  const earlier = page.getByRole("button", { name: "Show earlier messages" });
  await earlier.click();
  await expect(page.getByText("Turn 1 prompt")).toBeAttached();
  await expect(earlier).toBeHidden();
  const older = backend.calledWith("messages").at(-1)!.payload;
  expect(older.before_seq).toEqual(expect.any(Number));
  // The reader stays where they were: the rows above arrived out of view.
  await expect(page.getByText("Turn 31 prompt")).toBeInViewport();
  await expect(page.getByText("Turn 1 prompt")).not.toBeInViewport();
  // Rows already shown are kept, not drawn again.
  await expect(keptNode).toHaveText("Turn 40 answer");

  // Every load fails during and after the next run: nothing shown goes, and
  // the finished turn stays on screen.
  backend.failMessages = 100;
  await prompt(page).fill("Make it taller");
  await send(page);
  await expect(prompt(page)).toBeEnabled();
  await expect(
    page.getByText("Some messages could not be loaded."),
  ).toBeVisible();
  await expect(page.getByText("Turn 1 prompt")).toBeAttached();
  await expect(keptNode).toHaveText("Turn 40 answer");
  await expect(page.getByText("v2 is ready.")).toBeVisible();
  await expect(page.getByText("Make it taller")).toBeVisible();

  // Retry merges the run: each of its messages shows once.
  backend.failMessages = 0;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(
    page.getByText("Some messages could not be loaded."),
  ).toBeHidden();
  await expect(page.getByText("v2 is ready.")).toHaveCount(1);
  await expect(page.getByText("Make it taller")).toHaveCount(1);
  await expect(page.getByText(`bash: ${RENDER_COMMAND}`)).toHaveCount(1);
  await expect(keptNode).toHaveText("Turn 40 answer");

  // Reopened while the Gateway fails: the design shows what it showed.
  backend.failMessages = 1;
  await openFromList(page, "Long talk");
  await expect(
    page.getByText("Some messages could not be loaded."),
  ).toBeVisible();
  await expect(page.getByText("Turn 1 prompt")).toBeAttached();
  await expect(page.getByText("v2 is ready.")).toHaveCount(1);
});

test("the Detailed log switch is the design's, and Flash says it records no reasoning", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  await mockModels(page);
  const design = await backend.seed("Logged");
  await page.goto(pageURL);
  await page.getByRole("button", { name: /Logged/ }).click();

  const toggle = page.getByRole("button", { name: "Detailed log" });
  const hint = page.getByText(
    "Flash records no reasoning; pick Reasoning or Pro",
  );
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(composerControls(page).getByText("Main agent")).toBeVisible();
  await pickMode(page, "Pro", "Flash");
  // Off: Flash is fine.
  await expect(hint).toHaveCount(0);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  expect(backend.calledWith("set_detailed")[0]!.payload).toEqual({
    design_id: design.id,
    on: true,
  });
  await expect(hint).toBeVisible();
  await pickMode(page, "Flash", "Pro");
  await expect(hint).toBeHidden();

  // The switch is stored with the design.
  await page.reload();
  await page.getByRole("button", { name: /Logged/ }).click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  expect(backend.calledWith("set_detailed")[1]!.payload).toEqual({
    design_id: design.id,
    on: false,
  });
});

async function exportFile(page: Page, format: string) {
  await page.getByRole("combobox", { name: "Format" }).selectOption(format);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const file = await download;
  return {
    name: file.suggestedFilename(),
    text: await readFile(await file.path(), "utf8"),
  };
}

test("the Library shows each design's render, select all ticks every design with a log, and Export downloads the logs", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  const alpha = await backend.seed("Alpha bracket");
  backend.seedLog(alpha, 2);
  // A third Alpha run, stopped, answered by the student after a first fine-tune.
  backend.seedLog(alpha, 1, {
    model: "qwen3.5:9b",
    family: "qwen",
    status: "interrupted",
  });
  const beta = await backend.seed("Beta hinge", 2);
  backend.seedLog(beta, 1);
  await backend.seed("Gamma plain");
  await page.goto(pageURL);

  const library = page.getByRole("button", { name: "Library" });
  await library.click();
  await expect(library).toHaveAttribute("aria-pressed", "true");
  await expect(thumbnail(page, "Alpha bracket")).toHaveAttribute(
    "src",
    render(1),
  );
  await expect(thumbnail(page, "Beta hinge")).toHaveAttribute("src", render(2));
  await expect(
    card(page, "Alpha bracket").getByText(
      "3 runs · 117.19 KiB · gpt-oss:120b, qwen3.5:9b · variant: compact · family: gpt-oss, qwen",
    ),
  ).toBeVisible();
  await expect(
    card(page, "Gamma plain").getByText("No detailed log"),
  ).toBeVisible();
  const box = (title: string): Locator =>
    page.getByRole("checkbox", { name: title, exact: true });
  await expect(box("Gamma plain")).toBeDisabled();

  const all = page.getByRole("checkbox", { name: "Select all" });
  await box("Alpha bracket").check();
  await expect(all).toHaveJSProperty("indeterminate", true);
  await all.click();
  await expect(box("Beta hinge")).toBeChecked();
  await expect(box("Alpha bracket")).toBeChecked();
  await expect(box("Gamma plain")).not.toBeChecked();
  await expect(all).toBeChecked();
  await expect(all).toHaveJSProperty("indeterminate", false);
  await expect(
    page.getByText("2 selected · ≈ 156.25 KiB of logs"),
  ).toBeVisible();

  // The model filter offers the models that answered; the teacher's runs only.
  const answeredBy = page.getByRole("combobox", { name: "Answered by" });
  await expect(answeredBy.getByRole("option")).toHaveText([
    "Any model",
    "gpt-oss:120b",
    "qwen3.5:9b",
  ]);
  await answeredBy.selectOption("gpt-oss:120b");

  // OpenAI chat JSONL: one line per run, each a JSON object with the system first.
  const openai = await exportFile(page, "openai");
  expect(openai.name).toMatch(
    /^cad-design-logs-\d{4}-\d{2}-\d{2}\.openai\.jsonl$/,
  );
  const lines = openai.text
    .trimEnd()
    .split("\n")
    .map((line) => JSON.parse(line));
  expect(lines).toHaveLength(3);
  // Metadata is a JSON string, like tools: an Arrow loader cannot type it from a null.
  expect(lines.map((line) => JSON.parse(line.metadata).design_title)).toEqual([
    "Alpha bracket",
    "Alpha bracket",
    "Beta hinge",
  ]);
  for (const line of lines) {
    expect(line.messages[0].role).toBe("system");
    expect(line.messages.at(-1)).toMatchObject({
      role: "assistant",
      reasoning_content: "Both bodies rendered.",
    });
    // A JSON string, so an Arrow loader cannot merge the tools' schemas.
    expect(JSON.parse(line.tools)[0].function.name).toBe("bash");
    expect(JSON.parse(line.metadata).provider_models).toEqual(["gpt-oss:120b"]);
  }
  // The student's run was never fetched.
  expect(backend.calledWith("export_run")).toHaveLength(3);
  expect(backend.calledWith("export_run")[0]!.payload).toMatchObject({
    redact: true,
  });
  await expect(
    page.getByText(/^Download started: cad-design-logs-/),
  ).toBeVisible();

  // ShareGPT for LLaMA-Factory, without reasoning, finished runs of any model:
  // the stopped run stays out, and each line names its model and status.
  await answeredBy.selectOption("");
  await page.getByRole("checkbox", { name: "Only finished runs" }).check();
  await page.getByRole("checkbox", { name: "Include reasoning" }).uncheck();
  const sharegpt = await exportFile(page, "sharegpt");
  const shared = sharegpt.text
    .trimEnd()
    .split("\n")
    .map((line) => JSON.parse(line));
  expect(shared).toHaveLength(3);
  expect(backend.calledWith("export_run")).toHaveLength(7);
  expect(
    shared[0].conversations.map((turn: { from: string }) => turn.from),
  ).toEqual(["human", "function_call", "observation", "gpt"]);
  expect(shared[0].conversations[3].value).toBe("v1 is ready.");
  expect(JSON.parse(shared[0].tools)[0].function.name).toBe("bash");
  expect(JSON.parse(shared[0].metadata)).toMatchObject({
    provider_models: ["gpt-oss:120b"],
    status: "success",
    stop_reason: null,
    finished: true,
    truncated: false,
  });

  // Markdown for one design: one file named after it.
  await all.click();
  await expect(box("Alpha bracket")).not.toBeChecked();
  await box("Beta hinge").check();
  const markdown = await exportFile(page, "markdown");
  expect(markdown.name).toBe("beta-hinge-log.md");
  expect(markdown.text).toContain("## Beta hinge");
  expect(markdown.text).toContain("### Run 1");
  expect(markdown.text).toContain("| Versions | v1 |");
  expect(markdown.text).not.toContain("## Alpha bracket");
});

test("the Library lists and exports only the runs told as the chosen variant or family", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  const alpha = await backend.seed("Alpha bracket");
  backend.seedLog(alpha, 1);
  backend.seedLog(alpha, 1, {
    model: "claude-opus-5-6",
    variant: "standard",
    family: "claude-opus",
  });
  const beta = await backend.seed("Beta hinge", 2);
  backend.seedLog(beta, 1);
  await backend.seed("Gamma plain");
  await page.goto(pageURL);
  await page.getByRole("button", { name: "Library" }).click();
  await page.getByRole("checkbox", { name: "Select all" }).check();
  await expect(page.getByText(/^2 selected/)).toBeVisible();

  const told = page.getByRole("combobox", { name: "Variant or family" });
  await expect(told.getByRole("option")).toHaveText([
    "Any",
    "compact",
    "standard",
    "claude-opus",
    "gpt-oss",
  ]);
  // Both designs hold a compact run; the design without a log is not listed.
  await told.selectOption("compact");
  await expect(card(page, "Alpha bracket")).toBeVisible();
  await expect(card(page, "Gamma plain")).toHaveCount(0);
  await expect(page.getByText(/^2 selected/)).toBeVisible();
  // Only Alpha has a Claude run: Beta leaves the list, and its tick with it.
  await told.selectOption("claude-opus");
  await expect(card(page, "Beta hinge")).toHaveCount(0);
  await expect(page.getByText(/^1 selected/)).toBeVisible();
  const markdown = await exportFile(page, "markdown");
  expect(markdown.name).toBe("alpha-bracket-log.md");
  expect(markdown.text).toContain("| Variant | standard (hosted model) |");
  expect(markdown.text).toContain("| Family | claude-opus (claude-opus-5-6) |");
  // Alpha's other run was told otherwise: never fetched.
  expect(backend.calledWith("export_run")).toHaveLength(1);
  await told.selectOption("");
  await expect(card(page, "Gamma plain")).toBeVisible();

  // Chosen while the list loads again: the answer still draws, not what was listed before.
  backend.logs.delete(beta.id);
  let held = false;
  let release: () => void = () => undefined;
  await page.route(
    "**/api/plugins/cad-design/actions/library",
    async (route) => {
      held = true;
      await new Promise<void>((resolve) => (release = resolve));
      await route.fallback();
    },
    { times: 1 },
  );
  await page.getByRole("button", { name: "Library" }).click();
  await page.getByRole("button", { name: "Library" }).click();
  await expect.poll(() => held).toBe(true);
  await told.selectOption("compact");
  release();
  await expect(card(page, "Alpha bracket")).toBeVisible();
  await expect(card(page, "Beta hinge")).toHaveCount(0);
});

test("Clear logs deletes the ticked designs' logs after a confirm and keeps their switches", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  const alpha = await backend.seed("Alpha bracket");
  backend.seedLog(alpha, 2);
  const beta = await backend.seed("Beta hinge", 2);
  backend.seedLog(beta, 1);
  await page.goto(pageURL);
  await page.getByRole("button", { name: "Library" }).click();

  const box = (title: string): Locator =>
    page.getByRole("checkbox", { name: title, exact: true });
  const clear = page.getByRole("button", { name: "Clear logs" });
  await expect(card(page, "Alpha bracket").getByText(/^2 runs/)).toBeVisible();
  await expect(clear).toBeDisabled();
  await box("Alpha bracket").check();

  // Dismissed: nothing is cleared.
  const asked: string[] = [];
  page.once("dialog", (dialog) => {
    asked.push(dialog.message());
    void dialog.dismiss();
  });
  await clear.click();
  await expect.poll(() => asked.length).toBe(1);
  expect(asked[0]).toContain("“Alpha bracket”");
  expect(backend.calledWith("clear_trace")).toHaveLength(0);
  await expect(box("Alpha bracket")).toBeChecked();

  page.once("dialog", (dialog) => void dialog.accept());
  await clear.click();
  await expect(page.getByText("Log cleared.")).toBeVisible();
  expect(backend.calledWith("clear_trace").map((c) => c.payload)).toEqual([
    { design_id: alpha.id },
  ]);
  // The switch stays on; the design has no run to export any more.
  await expect(
    card(page, "Alpha bracket").getByText(
      "Detailed log on · no run recorded yet",
    ),
  ).toBeVisible();
  await expect(box("Alpha bracket")).toBeDisabled();
  await expect(box("Alpha bracket")).not.toBeChecked();
  await expect(card(page, "Beta hinge").getByText(/^1 run ·/)).toBeVisible();
  await expect(clear).toBeDisabled();
});

test("a full log says so beside the switch and in the Library, an export of runs it could not store says why, and a trashed design's log is cleared there", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  await mockModels(page);
  const full = await backend.seed("Full log");
  // Logged while the log was full: no call stored whole, so no line to export.
  backend.seedLog(full, 1, { stored: false });
  // Ended by the host at its loop cap, answered by another model.
  backend.seedLog(full, 1, { model: "qwen3.5:9b", stopReason: "loop_capped" });
  full.logFull = true;
  const old = await backend.seed("Old bracket");
  backend.seedLog(old, 2);
  old.deleted_at = new Date().toISOString();
  await page.goto(pageURL);

  // Beside the design's switch: new calls are not recorded.
  await page.getByRole("button", { name: /Full log/ }).click();
  await expect(
    page.getByRole("button", { name: "Detailed log" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByText(/^The detailed log is full: new calls are not recorded\./),
  ).toBeVisible();

  await page.goto(pageURL);
  await page.getByRole("button", { name: "Library" }).click();
  await expect(
    card(page, "Full log").getByText(/^Log full: new calls are counted/),
  ).toBeVisible();
  await page.getByRole("checkbox", { name: "Full log", exact: true }).check();

  // The teacher's only run here was not stored: a JSONL export says why, not "no match".
  await page.getByRole("combobox", { name: "Format" }).selectOption("openai");
  const answeredBy = page.getByRole("combobox", { name: "Answered by" });
  await answeredBy.selectOption("gpt-oss:120b");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await expect(
    page.getByText(
      /^Nothing was exported: the 1 matching run has no call stored in full, because the detailed log was full\./,
    ),
  ).toBeVisible();

  // A run the host capped is not a finished one.
  await answeredBy.selectOption("");
  const finished = page.getByRole("checkbox", { name: "Only finished runs" });
  await finished.check();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await expect(
    page.getByText("No run matched the options; nothing was exported."),
  ).toBeVisible();
  await finished.uncheck();
  const openai = await exportFile(page, "openai");
  const [line, ...rest] = openai.text.trimEnd().split("\n");
  expect(rest).toHaveLength(0);
  expect(JSON.parse(JSON.parse(line!).metadata)).toMatchObject({
    stop_reason: "loop_capped",
    finished: false,
  });
  await expect(
    page.getByText(
      /^Download started: full-log-log\.openai\.jsonl \(1 run\)\. 1 matching run has no call stored in full/,
    ),
  ).toBeVisible();

  // A trashed design's log still takes space: the Library lists it and clears it.
  const trashLogs = page.getByRole("heading", {
    name: "Logs of designs in the Trash",
  });
  await expect(trashLogs).toBeVisible();
  const trashed = card(page, "Old bracket");
  await expect(trashed.getByText("2 runs · 78.13 KiB")).toBeVisible();
  page.once("dialog", (dialog) => void dialog.accept());
  await trashed.getByRole("button", { name: "Clear log" }).click();
  await expect(page.getByText("Log cleared.")).toBeVisible();
  expect(backend.calledWith("clear_trace").map((c) => c.payload)).toEqual([
    { design_id: old.id },
  ]);
  await expect(trashLogs).toHaveCount(0);
  // The space it freed lets the full log record again.
  await expect(card(page, "Full log").getByText(/^Log full/)).toHaveCount(0);
});

test("an export of a run stopped before the model answered says it has no answer, not that the log is full", async ({
  page,
}) => {
  const backend = await setup(page, 1440);
  const stopped = await backend.seed("Stopped early");
  backend.seedLog(stopped, 1, { answered: false, status: "interrupted" });
  await page.goto(pageURL);
  await page.getByRole("button", { name: "Library" }).click();
  await expect(card(page, "Stopped early").getByText(/^1 run ·/)).toBeVisible();
  await expect(card(page, "Stopped early").getByText(/^Log full/)).toHaveCount(
    0,
  );
  await page
    .getByRole("checkbox", { name: "Stopped early", exact: true })
    .check();
  await page.getByRole("combobox", { name: "Format" }).selectOption("openai");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await expect(
    page.getByText(
      "Nothing was exported: the 1 matching run has no model answer to train on. Markdown still lists it.",
    ),
  ).toBeVisible();
  await expect(page.getByText(/detailed log was full/)).toHaveCount(0);
});
