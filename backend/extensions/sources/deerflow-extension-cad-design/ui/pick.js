/**
 * Pointing at a spot of the part in the preview, kept pure so `node --test`
 * covers it: which pointer events are a tap, and the spot as the model's own
 * coordinates.
 */

/**
 * The viewer's frame is millimetres with Y up, the model's is Z up:
 * cad-preview's mesh.js draws CAD (x, y, z) at (x, z, -y). These two turn a
 * point or a direction there and back.
 */
export const toCad = ([x, y, z]) => [x, -z, y];
export const toScene = ([x, y, z]) => [x, z, -y];

/** Two decimals, as the backend keeps them (actions.py _pick); -0 reads as 0. */
const round = (value) => Math.round(value * 100) / 100 + 0;

/** What the message carries of a hit in the scene: version, body, point and face direction, CAD axes. */
export const pickOf = ({ version, body, point, normal }) => ({
  version,
  body,
  point: toCad(point).map(round),
  normal: toCad(normal).map(round),
});

/** How far, in CSS pixels, a pointer may slip and still be a tap: a finger rolls more than a mouse. */
const SLACK = { mouse: 4, other: 10 };

/**
 * Feed it a canvas's pointerdown, pointermove, pointerup and pointercancel
 * events; it returns true for the one that ends a tap. A tap is one press of
 * the main button or the first finger that stays in place: turning and
 * panning move, and a pinch brings a second finger, which is never primary.
 */
export function createTap() {
  let press = null;
  return (event) => {
    if (event.type === "pointerdown") {
      press = event.isPrimary && event.button === 0 ? event : null;
      return false;
    }
    if (press?.pointerId !== event.pointerId) return false;
    const moved =
      Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY) >
      (event.pointerType === "mouse" ? SLACK.mouse : SLACK.other);
    if (event.type === "pointermove" && !moved) return false;
    // Once moved it stays a drag, even back at the spot where it began.
    press = null;
    return event.type === "pointerup" && !moved;
  };
}
