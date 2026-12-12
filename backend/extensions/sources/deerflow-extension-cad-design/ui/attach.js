/**
 * Images attached to a design message, kept pure so `node --test` covers it.
 *
 * The page stores them in the design's thread uploads through the host
 * (`context.threadUploads`), then names them in the prompt, and the model
 * looks at each with view_image, which reads PNG, JPEG, WebP and GIF up to
 * 20 MiB. A phone photo is often larger, or HEIC, so the page redraws an
 * image of another type, one over KEEP_BYTES or one longer than MAX_SIDE as a
 * JPEG no longer than MAX_SIDE: enough to read a sketch's dimensions, and a
 * fraction of the tokens a full-size photo costs the model.
 */

/** As the backend's MAX_ATTACHMENTS (actions.py). */
export const MAX_ATTACHMENTS = 4;
export const MAX_SIDE = 2048;
export const KEEP_BYTES = 4 * 1024 * 1024;
/** The types sent as they are; anything else is redrawn as a JPEG. */
export const SENT_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const SUFFIX = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
};
const IMAGE_SUFFIX = /\.(png|jpe?g|webp|gif|heic|heif|avif|bmp|tiff?)$/i;

/** `width` × `height` scaled down to at most `max` on the long side, never up. */
export function fitSize(width, height, max = MAX_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height, 1));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** Whether an image of this type, size and dimensions is redrawn before it is sent. */
export function needsRedraw(file, width, height) {
  return (
    !SENT_TYPES.includes(file.type) ||
    file.size > KEEP_BYTES ||
    Math.max(width, height) > MAX_SIDE
  );
}

/**
 * The name an image is stored under: the picked name without folders,
 * control characters or edge dots, at most 100 characters, ending in its
 * type's suffix. The host may still rename it when the name is taken.
 */
export function uploadName(name, type) {
  const suffix = SUFFIX[type] ?? ".jpg";
  const base =
    String(name ?? "")
      .split(/[/\\]/)
      .pop()
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .replace(/\s+/g, " ")
      .replace(IMAGE_SUFFIX, "")
      .replace(/^[\s.]+|[\s.]+$/g, "")
      .slice(0, 100) || "image";
  return `${base}${suffix}`;
}

/**
 * The picked files that can join `current`: images only, none twice, at most
 * MAX_ATTACHMENTS in all. `refused` counts what was left out.
 */
export function addable(current, picked) {
  const key = (file) => `${file.name}\u0000${file.size}\u0000${file.lastModified}`;
  const seen = new Set(current.map(key));
  const files = [];
  let refused = 0;
  for (const file of picked) {
    if (
      !String(file?.type ?? "").startsWith("image/") ||
      seen.has(key(file)) ||
      current.length + files.length >= MAX_ATTACHMENTS
    ) {
      refused++;
      continue;
    }
    seen.add(key(file));
    files.push(file);
  }
  return { files, refused };
}

/**
 * The image as it is uploaded. `tools.decode(file)` returns a bitmap
 * (`{width, height, close?}`) or throws; `tools.encode(bitmap, width,
 * height)` returns a JPEG Blob. An image the browser cannot decode is sent as
 * it is when view_image reads its type and it is small enough; otherwise this
 * throws.
 */
export async function prepareImage(file, tools) {
  let bitmap = null;
  try {
    bitmap = await tools.decode(file);
  } catch {
    bitmap = null;
  }
  const keep = () =>
    new File([file], uploadName(file.name, file.type), {
      type: file.type,
      lastModified: file.lastModified,
    });
  if (!bitmap) {
    if (SENT_TYPES.includes(file.type) && file.size <= KEEP_BYTES) return keep();
    throw new Error("unreadable image");
  }
  try {
    if (!needsRedraw(file, bitmap.width, bitmap.height)) return keep();
    const { width, height } = fitSize(bitmap.width, bitmap.height);
    const blob = await tools.encode(bitmap, width, height);
    return new File([blob], uploadName(file.name, "image/jpeg"), {
      type: "image/jpeg",
      lastModified: file.lastModified,
    });
  } finally {
    bitmap.close?.();
  }
}
