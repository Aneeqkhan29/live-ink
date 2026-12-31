// What each tool does between pressing and letting go.
import { arrowPoints, ellipsePoints, rectanglePoints, square, straighten } from "./geometry.js";
import { boxData, baseData, getOutput, isTouched, lineData, sources } from "./lines.js";
import { styles } from "./paint.js";
import { drawPreview, fadePreview, keyOf, removeLater, removePreview, send } from "./previews.js";
import { getChoices, lineWidth, MARKER_ALPHA, textSize } from "./settings.js";

const SEND_EVERY = 50; // Milliseconds between live updates
const MAX_NUMBERS = 6000; // A longer line is saved in parts
const ERASER_REACH = 8; // Screen pixels

/** One line in progress: shows it here, sends it to the others, and saves it or lets it fade. */
export class Stroke {
  constructor({ smooth = false } = {}) {
    const { color, marker, fade, style } = getChoices();
    this.id = foundry.utils.randomID();
    this.key = keyOf(game.user.id, this.id);
    this.scene = canvas.scene;
    this.output = getOutput();
    this.fade = fade;
    this.points = [];
    this.unsent = [];
    this.look = { color, width: lineWidth(), alpha: marker ? MARKER_ALPHA : 1, smooth, style: styles.has(style) ? style : "" };
  }

  /** Add a point at the end. */
  add(x, y) {
    this.points.push(x, y);
    this.unsent.push(x, y);
    drawPreview(this.key, { ...this.look, points: [x, y] });
    this.#sendSoon();
  }

  /** Show other points from now on. */
  replace(points, extra = {}) {
    this.points = points;
    this.replacing = true;
    Object.assign(this.look, extra);
    drawPreview(this.key, { ...this.look, points, replace: true });
    this.#sendSoon();
  }

  #sendSoon() {
    if (!this.output.quiet) this.timer ??= setTimeout(() => this.#send(), SEND_EVERY);
  }

  #send() {
    clearTimeout(this.timer);
    this.timer = null;
    if (this.output.quiet || !this.points.length) return;
    const message = { stroke: this.id, ...this.look };
    if (this.replacing) return send({ ...message, points: this.points, replace: true });
    while (this.unsent.length) send({ ...message, points: this.unsent.splice(0, 1000) });
  }

  /** `lines` are the Drawings to save. A fading line saves none. */
  async finish(lines) {
    this.#send();
    if (this.fade && !this.output.quiet) {
      send({ stroke: this.id, state: "fade" });
      return fadePreview(this.key);
    }
    if (!this.output.quiet) send({ stroke: this.id, state: "end" });
    removeLater(this.key);
    try {
      await this.output.save(this.scene, lines);
      if (this.output.quiet) removePreview(this.key);
    } catch (error) {
      this.cancel();
      throw error;
    }
  }

  cancel() {
    clearTimeout(this.timer);
    removePreview(this.key);
    if (!this.output.quiet) send({ stroke: this.id, state: "cancel" });
  }

  get data() {
    return { id: this.id, points: this.points, ...this.look };
  }
}

/* A tool is {icon, label, start(point, event)}. `start` gives back {move, finish, cancel}, or nothing. */

function pen() {
  let stroke = new Stroke({ smooth: true });
  return {
    move({ x, y }) {
      stroke.add(x, y);
      if (stroke.points.length < MAX_NUMBERS) return;
      stroke.finish([lineData(stroke.data)]);
      stroke = new Stroke({ smooth: true });
      stroke.add(x, y);
    },
    finish: () => stroke.finish([lineData(stroke.data)]),
    cancel: () => stroke.cancel()
  };
}

/** Line, arrow, rectangle and ellipse: from where you press to where you let go. */
const shape = (outline, toShift, toData) => (start) => {
  const stroke = new Stroke();
  let end = start;
  return {
    move(point, event) {
      const [x, y] = event.shiftKey ? toShift(start.x, start.y, point.x, point.y) : [point.x, point.y];
      end = { x, y };
      stroke.replace(outline(start.x, start.y, x, y, stroke.look.width));
    },
    finish() {
      if (Math.hypot(end.x - start.x, end.y - start.y) * canvas.stage.scale.x < 3) return stroke.cancel(); // Only a click
      return stroke.finish([toData(stroke.data)]);
    },
    cancel: () => stroke.cancel()
  };
};

function eraser(start) {
  const reach = ERASER_REACH / canvas.stage.scale.x;
  const marked = new Map(); // Drawing on screen -> the place it came from
  let last = start;
  return {
    move(point) {
      for (const source of sources) for (const drawing of source.items()) {
        if (marked.has(drawing) || !isTouched(drawing.document, last, point, reach)) continue;
        marked.set(drawing, source);
        drawing.shape.alpha = 0.25;
      }
      last = point;
    },
    async finish() {
      for (const source of sources) {
        const drawings = [...marked].filter(([, from]) => from === source).map(([drawing]) => drawing);
        if (drawings.length) await source.erase(drawings);
      }
    },
    cancel() {
      for (const drawing of marked.keys()) if (!drawing.destroyed) drawing.renderFlags.set({ refreshState: true });
    }
  };
}

/** Click, type, Enter. Escape leaves without text. */
function text() {
  let place = null; // [point, event]
  return {
    move: (...where) => { place = where; },
    // Only when the button is up: pressing it would take the cursor out of the field again.
    finish: () => { if (place) askWords(...place); },
    cancel: () => {}
  };
}

function askWords({ x, y }, event) {
  const { color } = getChoices();
  const [scene, output, size] = [canvas.scene, getOutput(), textSize()];
  const input = document.createElement("input");
  input.id = "live-ink-text";
  input.type = "text";
  input.maxLength = 200;
  input.autocomplete = "off";
  input.ariaLabel = game.i18n.localize("DRAWING.FIELDS.text.label");
  Object.assign(input.style, { left: `${event.clientX}px`, top: `${event.clientY}px`, color, fontSize: `${Math.clamp(size * canvas.stage.scale.x, 14, 90)}px` });
  let open = true;
  const close = (save) => {
    if (!open) return;
    open = false;
    const words = input.value.trim();
    input.remove();
    if (save && words && canvas.scene === scene) output.save(scene, [textData(words, x, y, size, color)]);
  };
  input.addEventListener("keydown", (key) => {
    key.stopPropagation();
    if (key.key === "Enter") close(true);
    if (key.key === "Escape") close(false);
  });
  input.addEventListener("blur", () => close(true));
  document.body.append(input);
  input.focus();
}

export function textData(words, x, y, size, color) {
  const { PreciseText } = foundry.canvas.containers;
  const style = PreciseText.getTextStyle({ fontFamily: CONFIG.defaultFontFamily, fontSize: size });
  const { width, height } = PIXI.TextMetrics.measureText(words, style);
  return {
    ...baseData(), x, y: y - height / 2, shape: { type: "r", width: Math.ceil(width) + size, height: Math.ceil(height) },
    strokeWidth: 0, text: words, fontFamily: CONFIG.defaultFontFamily, fontSize: size, textColor: color, textAlpha: 1
  };
}

/** In the order of the strip. `saves`: this tool always leaves something on the map. */
export const tools = new Map(Object.entries({
  pen: { icon: "fa-pen", label: "INK.Pen", start: pen },
  line: { icon: "fa-slash", label: "SHAPE.TYPES.line.name", start: shape((ax, ay, bx, by) => [ax, ay, bx, by], straighten, lineData) },
  arrow: { icon: "fa-arrow-right-long", label: "MEASUREMENT.Direction", start: shape(arrowPoints, straighten, lineData) },
  rectangle: { icon: "fa-square", regular: true, label: "SHAPE.TYPES.rectangle.name", start: shape(rectanglePoints, square, (data) => boxData("r", data)) },
  ellipse: { icon: "fa-circle", regular: true, label: "SHAPE.TYPES.ellipse.name", start: shape((ax, ay, bx, by) => ellipsePoints(ax, ay, bx, by), square, (data) => boxData("e", data)) },
  text: { icon: "fa-font", label: "DRAWING.TABS.text", saves: true, start: text },
  eraser: { icon: "fa-eraser", label: "INK.Eraser", saves: true, start: eraser }
}));
