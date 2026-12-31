// Saved lines: making them, finding them again and taking them away.
import { boundsOf, simplify, touchesPath } from "./geometry.js";
import { outlineOf, SMOOTHING } from "./paint.js";
import { ID } from "./settings.js";

/**
 * Where finished lines go. An add-on can put its own {quiet, save, undo, clear} here.
 * Quiet lines are not sent to anybody. Without `undo` or `clear` those buttons work on the map as usual.
 */
const toScene = { quiet: false, save: (scene, lines) => scene.createEmbeddedDocuments("Drawing", lines) };
let output = toScene;
export const getOutput = () => output;
export const setOutput = (other) => { output = other ?? toScene; };

/** What every line has: whose it is, which level it is on, and the mark that says it was made with Live Ink. */
export const baseData = (id = foundry.utils.randomID()) => ({
  author: game.user.id,
  elevation: canvas.level?.elevation.base ?? 0,
  levels: canvas.level ? [canvas.level.id] : [],
  sort: Math.max(canvas.drawings.getMaxSort() + 1, 0),
  flags: { [ID]: { stroke: id } }
});

/** The data of a normal Foundry Drawing, so lines stay on the map even without this module. */
export function lineData({ id, points, color, width, alpha, smooth, style }) {
  const data = baseData(id);
  if (style) data.flags[ID].style = style;
  const box = boundsOf(points);
  if (Math.hypot(box.width, box.height) < width / 2) { // A tap makes a round dot
    return {
      ...data, x: box.x + (box.width - width) / 2, y: box.y + (box.height - width) / 2,
      shape: { type: "e", width, height: width },
      strokeWidth: 0, fillType: CONST.DRAWING_FILL_TYPES.SOLID, fillColor: color, fillAlpha: alpha
    };
  }
  const line = smooth ? simplify(points, 0.6 / canvas.stage.scale.x) : points;
  return {
    ...data, x: box.x, y: box.y,
    shape: { type: "p", width: box.width, height: box.height, points: line.map((n, i) => n - (i % 2 ? box.y : box.x)) },
    strokeWidth: width, strokeColor: color, strokeAlpha: alpha, bezierFactor: smooth ? SMOOTHING : 0
  };
}

/** A rectangle or an ellipse. Foundry draws the line inside the box, so the box is half a line bigger on each side. */
export function boxData(type, { id, points, color, width, alpha, style }) {
  const data = baseData(id);
  if (style) data.flags[ID].style = style;
  const box = boundsOf(points);
  return {
    ...data, x: box.x - width / 2, y: box.y - width / 2,
    shape: { type, width: Math.max(box.width, 1) + width, height: Math.max(box.height, 1) + width },
    strokeWidth: width, strokeColor: color, strokeAlpha: alpha
  };
}

/* What the eraser and the bin may take */

const isOurs = (line) => line.getFlag(ID, "stroke") && line.isOwner && !line.locked;

/** Places the eraser looks at. An add-on can add its own: {items(), erase(items)} and, if the bin should empty it too, clear(). */
export const sources = [{
  items: () => canvas.drawings.placeables.filter((drawing) => drawing.visible && isOurs(drawing.document)),
  async erase(drawings) {
    const ids = drawings.map((drawing) => drawing.document.id).filter((id) => canvas.scene.drawings.has(id));
    if (ids.length) await canvas.scene.deleteEmbeddedDocuments("Drawing", ids);
  },
  async clear() {
    const ids = canvas.scene.drawings.filter((line) => line.viewed && isOurs(line)).map((line) => line.id);
    if (ids.length) await canvas.scene.deleteEmbeddedDocuments("Drawing", ids);
  }
}];

/** The GM clears every pen line on the map, a player only their own. Undo brings them back. */
export async function clearLines() {
  if (!canvas.ready) return;
  if (output.clear) return output.clear();
  for (const source of sources) await source.clear?.();
}

/** Does the eraser, going from a to b, come within `reach` of this saved line? */
export function isTouched(line, a, b, reach) {
  const { width, height, points } = line.shape;
  const [from, to] = [a, b].map((point) => intoLine(line, point));
  if (line.text || line.fillType) { // Text and filled shapes: anywhere inside counts
    const inside = (p) => p.x >= -reach && p.y >= -reach && p.x <= width + reach && p.y <= height + reach;
    return inside(from) || inside(to) || touchesPath([0, 0, width, height], from.x, from.y, to.x, to.y, reach);
  }
  return touchesPath(line.shape.type === "p" ? points : outlineOf(line), from.x, from.y, to.x, to.y, reach + line.strokeWidth / 2);
}

/** The same point as seen from the line: from its corner, and before it was turned. */
export function intoLine({ x, y, rotation, shape }, point) {
  const [cx, cy] = [shape.width / 2, shape.height / 2];
  const angle = -Math.toRadians(rotation);
  const [dx, dy] = [point.x - x - cx, point.y - y - cy];
  return { x: cx + dx * Math.cos(angle) - dy * Math.sin(angle), y: cy + dx * Math.sin(angle) + dy * Math.cos(angle) };
}

/** Undo the last change. Two changes that belong together (see `joinLastTwo`) go back together. */
export async function undo() {
  if (output.undo) return output.undo();
  const { history } = canvas.drawings;
  const joined = history.at(-1)?.joined;
  await canvas.drawings.undoHistory();
  if (joined) await canvas.drawings.undoHistory();
}

export function joinLastTwo() {
  const last = canvas.drawings.history.at(-1);
  if (last) last.joined = true;
}
