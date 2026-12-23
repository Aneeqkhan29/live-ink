// The pen and the eraser: from pointer to saved Drawing.
import { boundsOf, simplify, touchesPath } from "./geometry.js";
import { drawPreview, keyOf, removeLater, removePreview, send } from "./previews.js";
import { getChoices, ID, lineWidth, mayDraw } from "./settings.js";

const SEND_EVERY = 50; // Milliseconds between live updates
const MAX_NUMBERS = 6000; // A longer line is saved in parts
const ERASER_REACH = 8; // Screen pixels

let active = false;
let gesture = null; // The stroke or eraser drag in progress
let onToggle = () => {};

export const isActive = () => active;
export const canDraw = () => mayDraw(game.user);

export function setActive(value) {
  value = value && canDraw();
  if (value === active) return;
  if (!value) cancel();
  active = value;
  document.body.classList.toggle("live-ink-on", active);
  onToggle(active);
}

export function start(callback) {
  onToggle = callback;
  // Capture on window: this runs before the map sees the click, so tokens stay where they are.
  window.addEventListener("pointerdown", onDown, { capture: true });
  window.addEventListener("pointermove", onMove, { capture: true });
  window.addEventListener("pointerup", onUp, { capture: true });
  window.addEventListener("pointercancel", (event) => event.pointerId === gesture?.pointer && cancel(), { capture: true });
}

function onDown(event) {
  if (!active || !canvas.ready || event.target?.id !== "board" || event.button !== 0 || !event.isPrimary) return;
  event.stopImmediatePropagation();
  event.preventDefault();
  document.activeElement?.blur();
  if (gesture) return;
  if (game.paused && !game.user.isGM) return ui.notifications.warn("GAME.PausedWarning", { localize: true });
  event.target.setPointerCapture?.(event.pointerId);
  const { tool } = getChoices();
  gesture = tool === "eraser" ? { tool, marked: new Set() } : newStroke();
  gesture.pointer = event.pointerId;
  follow(event);
}

function onMove(event) {
  if (event.pointerId !== gesture?.pointer) return;
  if (!(event.buttons & 1)) return finish(); // The button was released outside the window
  for (const step of event.getCoalescedEvents?.() ?? []) follow(step);
  follow(event);
}

function onUp(event) {
  if (event.pointerId !== gesture?.pointer || event.button !== 0) return;
  follow(event);
  finish();
}

/** Move the pen or eraser to where the pointer is now. */
function follow(event) {
  const { width, height } = canvas.dimensions;
  const point = canvas.canvasCoordinatesFromClient({ x: event.clientX, y: event.clientY });
  const x = Math.round(Math.clamp(point.x, 0, width) * 10) / 10;
  const y = Math.round(Math.clamp(point.y, 0, height) * 10) / 10;
  const from = gesture.last ?? { x, y };
  if (gesture.last && Math.hypot(x - from.x, y - from.y) * canvas.stage.scale.x < 1) return;
  gesture.last = { x, y };
  if (gesture.tool === "eraser") markTouched(from, gesture.last);
  else extendStroke(x, y);
}

function finish() {
  const done = gesture;
  gesture = null;
  if (done.tool === "eraser") erase(done);
  else saveStroke(done);
}

/** Drop the stroke or eraser drag without saving anything. */
export function cancel() {
  if (!gesture) return;
  const dropped = gesture;
  gesture = null;
  if (dropped.tool === "eraser") return unmark(dropped);
  clearTimeout(dropped.timer);
  removePreview(keyOf(game.user.id, dropped.id));
  send({ stroke: dropped.id, state: "cancel" });
}

/* Pen */

const newStroke = () => ({
  tool: "pen", id: foundry.utils.randomID(), scene: canvas.scene, level: canvas.level,
  color: getChoices().color, width: lineWidth(), points: [], unsent: [], timer: null
});

function extendStroke(x, y) {
  const stroke = gesture;
  stroke.points.push(x, y);
  stroke.unsent.push(x, y);
  drawPreview(keyOf(game.user.id, stroke.id), { color: stroke.color, width: stroke.width, points: [x, y] });
  stroke.timer ??= setTimeout(() => sendPoints(stroke), SEND_EVERY);
  if (stroke.points.length >= MAX_NUMBERS) {
    const next = Object.assign(newStroke(), { pointer: stroke.pointer, last: stroke.last, color: stroke.color, width: stroke.width });
    finish();
    gesture = next;
    extendStroke(x, y);
  }
}

function sendPoints(stroke) {
  clearTimeout(stroke.timer);
  stroke.timer = null;
  const { id, color, width } = stroke;
  while (stroke.unsent.length) send({ stroke: id, color, width, points: stroke.unsent.splice(0, 1000) });
}

async function saveStroke(stroke) {
  const key = keyOf(game.user.id, stroke.id);
  sendPoints(stroke);
  send({ stroke: stroke.id, state: "end" });
  removeLater(key);
  try {
    await stroke.scene.createEmbeddedDocuments("Drawing", [toDrawing(stroke)]);
  } catch (error) {
    removePreview(key);
    send({ stroke: stroke.id, state: "cancel" });
    throw error;
  }
}

/** The data of a normal Foundry Drawing, so lines stay on the map even without this module. */
function toDrawing({ id, points, color, width, level }) {
  const data = {
    author: game.user.id,
    elevation: level?.elevation.base ?? 0,
    levels: level ? [level.id] : [],
    sort: Math.max(canvas.drawings.getMaxSort() + 1, 0),
    flags: { [ID]: { stroke: id } }
  };
  const box = boundsOf(points);
  if (Math.hypot(box.width, box.height) < width / 2) { // A tap makes a round dot
    return {
      ...data, x: box.x + (box.width - width) / 2, y: box.y + (box.height - width) / 2,
      shape: { type: "e", width, height: width },
      strokeWidth: 0, fillType: CONST.DRAWING_FILL_TYPES.SOLID, fillColor: color, fillAlpha: 1
    };
  }
  const line = simplify(points, 0.6 / canvas.stage.scale.x);
  return {
    ...data, x: box.x, y: box.y,
    shape: { type: "p", width: box.width, height: box.height, points: line.map((n, i) => n - (i % 2 ? box.y : box.x)) },
    strokeWidth: width, strokeColor: color, strokeAlpha: 1, bezierFactor: 0.5
  };
}

/* Eraser and clear: only lines made with this pen, and only those this person may delete */

const isErasable = (line) => line.getFlag(ID, "stroke") && line.isOwner && !line.locked;

/** The GM clears every pen line on the map, a player only their own. Undo brings them back. */
export async function clearLines() {
  if (!canvas.ready || !canDraw()) return;
  const ids = canvas.scene.drawings.filter((line) => line.viewed && isErasable(line)).map((line) => line.id);
  if (ids.length) await canvas.scene.deleteEmbeddedDocuments("Drawing", ids);
}

function markTouched(from, to) {
  const reach = ERASER_REACH / canvas.stage.scale.x;
  for (const drawing of canvas.drawings.placeables) {
    const line = drawing.document;
    if (gesture.marked.has(line.id) || !drawing.visible || !isErasable(line)) continue;
    if (!isTouched(line, from, to, reach)) continue;
    gesture.marked.add(line.id);
    drawing.shape.alpha = 0.25;
  }
}

function isTouched({ _shape: shape, strokeWidth }, from, to, reach) {
  if (shape.type === "polygon") return touchesPath(shape.points, from.x, from.y, to.x, to.y, reach + strokeWidth / 2);
  return touchesPath([shape.x, shape.y, shape.x, shape.y], from.x, from.y, to.x, to.y, reach + (shape.radiusX ?? 0));
}

async function erase({ marked }) {
  const ids = [...marked].filter((id) => canvas.scene.drawings.has(id));
  if (ids.length) await canvas.scene.deleteEmbeddedDocuments("Drawing", ids);
}

function unmark({ marked }) {
  for (const id of marked) canvas.drawings.get(id)?.renderFlags.set({ refreshState: true });
}
