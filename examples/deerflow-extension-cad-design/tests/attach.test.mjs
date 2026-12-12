import assert from "node:assert/strict";
import test from "node:test";

import {
  KEEP_BYTES,
  MAX_ATTACHMENTS,
  MAX_SIDE,
  addable,
  fitSize,
  needsRedraw,
  prepareImage,
  uploadName,
} from "../ui/attach.js";

const image = (name, type, size = 10, lastModified = 1) =>
  new File([new Uint8Array(size)], name, { type, lastModified });

test("a long image shrinks to the side limit and a small one is never enlarged", () => {
  assert.deepEqual(fitSize(4032, 3024), { width: MAX_SIDE, height: 1536 });
  assert.deepEqual(fitSize(1000, 4000), { width: 512, height: MAX_SIDE });
  assert.deepEqual(fitSize(800, 600), { width: 800, height: 600 });
  assert.deepEqual(fitSize(0, 0), { width: 1, height: 1 });
});

test("only a type view_image cannot read, a large file or a long side is redrawn", () => {
  assert.equal(needsRedraw({ type: "image/png", size: 10 }, 800, 600), false);
  assert.equal(needsRedraw({ type: "image/heic", size: 10 }, 800, 600), true);
  assert.equal(needsRedraw({ type: "image/jpeg", size: KEEP_BYTES + 1 }, 800, 600), true);
  assert.equal(needsRedraw({ type: "image/webp", size: 10 }, MAX_SIDE + 1, 10), true);
});

test("a stored name is a plain name ending in its type", () => {
  assert.equal(uploadName("IMG_0042.HEIC", "image/jpeg"), "IMG_0042.jpg");
  assert.equal(uploadName("C:\\Users\\me\\sketch.png", "image/png"), "sketch.png");
  assert.equal(uploadName("../../etc/x.gif", "image/gif"), "x.gif");
  assert.equal(uploadName(" .hidden\u0000 name. ", "image/webp"), "hidden name.webp");
  assert.equal(uploadName("", "image/png"), "image.png");
  assert.equal(uploadName("...", "image/bmp"), "image.jpg");
  assert.equal(uploadName(`${"a".repeat(300)}.png`, "image/png").length, 104);
});

test("only images join, none twice and at most four", () => {
  const sketch = image("sketch.png", "image/png");
  const { files, refused } = addable(
    [sketch],
    [image("notes.pdf", "application/pdf"), sketch, image("a.jpg", "image/jpeg"), image("b.jpg", "image/jpeg"), image("c.jpg", "image/jpeg"), image("d.jpg", "image/jpeg")],
  );
  assert.deepEqual(files.map((file) => file.name), ["a.jpg", "b.jpg", "c.jpg"]);
  assert.equal(refused, 3);
  assert.equal(1 + files.length, MAX_ATTACHMENTS);
});

test("a small readable image goes as it is; a large or foreign one is redrawn as a JPEG", async () => {
  let closed = 0;
  const tools = (width, height) => ({
    decode: async () => ({ width, height, close: () => closed++ }),
    encode: async (_bitmap, w, h) => new Blob([`${w}x${h}`], { type: "image/jpeg" }),
  });
  const kept = await prepareImage(image("sketch.png", "image/png"), tools(800, 600));
  assert.equal(kept.name, "sketch.png");
  assert.equal(kept.type, "image/png");
  const photo = await prepareImage(image("IMG_1.heic", "image/heic", 3_000_000), tools(4032, 3024));
  assert.equal(photo.name, "IMG_1.jpg");
  assert.equal(photo.type, "image/jpeg");
  assert.equal(await photo.text(), "2048x1536");
  assert.equal(closed, 2, "every decoded bitmap is released");
});

test("an image the browser cannot decode goes as it is only when view_image reads it", async () => {
  const broken = { decode: async () => { throw new Error("no codec"); }, encode: async () => { throw new Error("unused"); } };
  assert.equal((await prepareImage(image("scan.webp", "image/webp"), broken)).name, "scan.webp");
  await assert.rejects(prepareImage(image("scan.heic", "image/heic"), broken), /unreadable/);
  await assert.rejects(prepareImage(image("huge.png", "image/png", KEEP_BYTES + 1), broken), /unreadable/);
});
