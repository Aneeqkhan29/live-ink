// From the pointer to the chosen tool.
import { getChoices, mayDraw, maySave } from "./settings.js";
import { tools } from "./tools.js";

let active = false;
let gesture = null; // What the chosen tool is doing right now
let onToggle = () => {};

/** An add-on can move the pointer, for example to the grid: adjust(point, event, tool) gives back the point to use. */
export const pointer = { adjust: null };

export const isActive = () => active;
export const canDraw = () => mayDraw(game.user);

/** The tools this person may use. Without the drawing permission only those that can fade. */
export const myTools = () => [...tools].filter(([, tool]) => (!tool.saves || maySave(game.user)) && (!tool.gmOnly || game.user.isGM));

export const currentTool = () => {
  const { tool } = getChoices();
  return myTools().some(([id]) => id === tool) ? tool : "pen";
};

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
  const point = mapPoint(event);
  const work = tools.get(currentTool()).start(point, event);
  if (!work) return;
  event.target.setPointerCapture?.(event.pointerId);
  gesture = { work, pointer: event.pointerId, last: null };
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

function mapPoint(event) {
  const { width, height } = canvas.dimensions;
  const point = canvas.canvasCoordinatesFromClient({ x: event.clientX, y: event.clientY });
  const round = (value, max) => Math.round(Math.clamp(value, 0, max) * 10) / 10;
  const place = { x: round(point.x, width), y: round(point.y, height) };
  return pointer.adjust?.(place, event, currentTool()) ?? place;
}

/** Tell the tool where the pointer is now, unless it has moved less than a screen pixel. */
function follow(event) {
  const point = mapPoint(event);
  const { last } = gesture;
  if (last && Math.hypot(point.x - last.x, point.y - last.y) * canvas.stage.scale.x < 1) return;
  gesture.last = point;
  gesture.work.move(point, event);
}

function finish() {
  const { work } = gesture;
  gesture = null;
  work.finish();
}

/** Stop without saving anything. */
export function cancel() {
  const work = gesture?.work;
  gesture = null;
  work?.cancel();
}
