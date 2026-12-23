// Lines that are still being drawn. They live only on screen until the real Drawing arrives.
import { ID, mayDraw } from "./settings.js";

const SMOOTHING = 0.5; // Same amount as the saved Drawing, so the line does not change shape on release
const MAX_POINTS = 12000; // Numbers kept per line
const MAX_PER_USER = 6;
const GONE_AFTER = 60_000; // A line nobody finished
const SAVED_AFTER = 5_000; // A finished line whose Drawing never came

const previews = new Map();
const channel = `module.${ID}`;

export function drawPreview(key, { color, width, points }) {
  let preview = previews.get(key);
  if (!preview) {
    const { PrimaryGraphics } = foundry.canvas.primary;
    const graphics = new PrimaryGraphics({ name: key });
    graphics.elevation = canvas.level?.elevation.base ?? 0;
    graphics.sortLayer = canvas.primary.constructor.SORT_LAYERS.DRAWINGS;
    graphics.sort = Math.max(canvas.drawings.getMaxSort() + 1, 0);
    canvas.primary.addChild(graphics);
    preview = { graphics, points: [], color, width, timer: null };
    previews.set(key, preview);
  }
  if (preview.points.length + points.length <= MAX_POINTS) preview.points.push(...points);
  removeLater(key, GONE_AFTER);
  if (!preview.waiting) {
    preview.waiting = true;
    requestAnimationFrame(() => paint(preview));
  }
}

function paint(preview) {
  preview.waiting = false;
  const { graphics, points, color, width } = preview;
  if (graphics.destroyed) return;
  graphics.clear();
  if (points.length < 4) {
    graphics.beginFill(color, 1).drawCircle(points[0], points[1], width / 2).endFill();
    return;
  }
  graphics.lineStyle({ width, color, alpha: 1, join: PIXI.LINE_JOIN.ROUND, cap: PIXI.LINE_CAP.ROUND });
  graphics.drawSmoothedPath(points, SMOOTHING * 2);
}

export function removePreview(key) {
  const preview = previews.get(key);
  if (!preview) return;
  clearTimeout(preview.timer);
  previews.delete(key);
  if (!preview.graphics.destroyed) preview.graphics.destroy();
}

export function removeLater(key, delay = SAVED_AFTER) {
  const preview = previews.get(key);
  if (!preview) return;
  clearTimeout(preview.timer);
  preview.timer = setTimeout(() => removePreview(key), delay);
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
  const { scene, level, stroke, state, color, width, points } = message ?? {};
  if (scene !== canvas.scene.id || level !== (canvas.level?.id ?? null)) return;
  if (typeof stroke !== "string" || !/^\w{16}$/.test(stroke)) return;
  const key = keyOf(senderId, stroke);
  if (state === "cancel") return removePreview(key);
  if (state === "end") return removeLater(key);
  if (!mayDraw(sender)) return;
  if (!/^#[0-9a-f]{6}$/i.test(color) || !(width >= 1 && width <= 500)) return;
  if (!Array.isArray(points) || !points.length || points.length % 2 || points.length > 1000) return;
  if (!points.every(Number.isFinite)) return;
  const others = [...previews.keys()].filter((k) => k.startsWith(`${senderId}.`) && k !== key);
  if (others.length >= MAX_PER_USER) return;
  drawPreview(key, { color, width, points });
}
