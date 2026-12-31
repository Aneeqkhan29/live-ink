// Lines that are not saved: those still being drawn, and those that fade away.
import { paintLine } from "./paint.js";
import { ID, mayDraw } from "./settings.js";

const MAX_POINTS = 12000; // Numbers kept per line
const MAX_PER_USER = 12;
const GONE_AFTER = 60_000; // A line nobody finished
const SAVED_AFTER = 5_000; // A finished line whose Drawing never came
const FADE_TIME = 700;

const previews = new Map();
const channel = `module.${ID}`;

/** `line`: {points, color, width, alpha, smooth, style, label}. New points are added, or take the place of the old ones with `replace`. */
export function drawPreview(key, { points, replace, ...look }) {
  let preview = previews.get(key);
  if (!preview) {
    const { PrimaryGraphics } = foundry.canvas.primary;
    const graphics = new PrimaryGraphics({ name: key });
    graphics.elevation = canvas.level?.elevation.base ?? 0;
    graphics.sortLayer = canvas.primary.constructor.SORT_LAYERS.DRAWINGS;
    graphics.sort = Math.max(canvas.drawings.getMaxSort() + 1, 0);
    canvas.primary.addChild(graphics);
    preview = { graphics, points: [], timer: null };
    previews.set(key, preview);
  }
  preview.look = look;
  if (replace) preview.points = [...points];
  else if (preview.points.length + points.length <= MAX_POINTS) preview.points.push(...points);
  removeLater(key, GONE_AFTER);
  if (!preview.waiting) {
    preview.waiting = true;
    requestAnimationFrame(() => paint(preview));
  }
}

function paint(preview) {
  preview.waiting = false;
  const { graphics, points, look } = preview;
  if (graphics.destroyed) return;
  graphics.clear();
  paintLine(graphics, points, look);
  if (look.label) paintLabel(preview, look);
}

/** A short text next to the end of the line. */
function paintLabel(preview, { label, width, color }) {
  const { PreciseText } = foundry.canvas.containers;
  const size = Math.max(16, Math.round(canvas.dimensions.size * 0.32));
  preview.text ??= preview.graphics.addChild(new PreciseText("", PreciseText.getTextStyle({ fontSize: size, fill: color })));
  preview.text.text = label;
  preview.text.anchor.set(0.5, 1);
  preview.text.position.set(preview.look.labelX, preview.look.labelY - width);
}

export function removePreview(key) {
  const preview = previews.get(key);
  if (!preview) return;
  clearTimeout(preview.timer);
  previews.delete(key);
  if (!preview.graphics.destroyed) preview.graphics.destroy({ children: true });
}

export function removeLater(key, delay = SAVED_AFTER) {
  const preview = previews.get(key);
  if (!preview) return;
  clearTimeout(preview.timer);
  preview.timer = setTimeout(() => removePreview(key), delay);
}

/** The line stays for the time in the settings, then fades and is gone. */
export function fadePreview(key) {
  const preview = previews.get(key);
  if (!preview) return;
  clearTimeout(preview.timer);
  preview.timer = setTimeout(() => {
    const start = performance.now();
    const step = (now) => {
      if (previews.get(key) !== preview || preview.graphics.destroyed) return;
      const left = 1 - (now - start) / FADE_TIME;
      if (left <= 0) return removePreview(key);
      preview.graphics.alpha = left;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, game.settings.get(ID, "fadeAfter") * 1000);
}

export function clearPreviews(prefix = "") {
  for (const key of [...previews.keys()]) if (key.startsWith(prefix)) removePreview(key);
}

/* Sharing with the other people at the table */

export const keyOf = (userId, stroke) => `${userId}.${stroke}`;

export function send(message) {
  game.socket.emit(channel, { scene: canvas.scene.id, level: canvas.level?.id ?? null, ...message });
}

export function listen() {
  game.socket.on(channel, receive);
}

/** Everything in `message` comes from another browser, so check it before use. */
function receive(message, senderId) {
  const sender = game.users.get(senderId);
  if (!sender || !canvas.ready) return;
  const { scene, level, stroke, state, points } = message ?? {};
  if (scene !== canvas.scene.id || level !== (canvas.level?.id ?? null)) return;
  if (typeof stroke !== "string" || !/^\w{16}$/.test(stroke)) return;
  const key = keyOf(senderId, stroke);
  if (state === "cancel") return removePreview(key);
  if (state === "end") return removeLater(key);
  if (state === "fade") return fadePreview(key);
  if (!mayDraw(sender)) return;
  const look = checkLook(message);
  if (!look) return;
  if (!Array.isArray(points) || !points.length || points.length % 2 || points.length > 1000) return;
  if (!points.every(Number.isFinite)) return;
  const others = [...previews.keys()].filter((k) => k.startsWith(`${senderId}.`) && k !== key);
  if (others.length >= MAX_PER_USER) return;
  drawPreview(key, { ...look, points, replace: message.replace === true });
}

function checkLook({ color, width, alpha, smooth, style, label, labelX, labelY }) {
  if (!/^#[0-9a-f]{6}$/i.test(color) || !(width >= 1 && width <= 500) || !(alpha > 0 && alpha <= 1)) return null;
  const look = { color, width, alpha, smooth: smooth === true, style: typeof style === "string" ? style : "" };
  if (typeof label === "string" && label.length <= 24 && Number.isFinite(labelX) && Number.isFinite(labelY)) {
    Object.assign(look, { label, labelX, labelY });
  }
  return look;
}
