// Puts one line on screen. Lines in progress and saved lines both come through here, so they look the same.
import { ellipsePoints, rectanglePoints } from "./geometry.js";

export const SMOOTHING = 0.5; // Foundry's bezierFactor for pen lines

/** Other ways to paint a line, by name: (graphics, flatPoints, {width, color, alpha}) => void. An add-on can put some in. */
export const styles = new Map();

export function paintLine(graphics, points, { width, color, alpha = 1, smooth = false, style = "" }) {
  if (points.length < 4) {
    graphics.lineStyle(0).beginFill(color, alpha).drawCircle(points[0], points[1], width / 2).endFill();
    return;
  }
  const special = styles.get(style);
  if (special) return special(graphics, smooth ? flatten(points) : points, { width, color, alpha });
  graphics.lineStyle({ width, color, alpha, join: PIXI.LINE_JOIN.ROUND, cap: PIXI.LINE_CAP.ROUND });
  graphics.drawSmoothedPath(points, smooth ? SMOOTHING * 2 : 0);
}

/** The curve Foundry draws through these points, as many short straight pieces. */
export function flatten(points) {
  const graphics = new PIXI.Graphics();
  graphics.lineStyle(1).drawSmoothedPath(points, SMOOTHING * 2);
  graphics.finishPoly();
  const flat = graphics.geometry.graphicsData.at(-1)?.shape.points.slice() ?? points;
  graphics.destroy();
  return flat;
}

/** The line of a saved Drawing in its own coordinates, without curves. Text has none. */
export function outlineOf({ shape, strokeWidth, bezierFactor, text }) {
  if (text) return null;
  const inset = strokeWidth / 2;
  const box = [inset, inset, shape.width - inset, shape.height - inset];
  if (shape.type === "r") return rectanglePoints(...box);
  if (shape.type === "e") return ellipsePoints(...box);
  return bezierFactor ? flatten(shape.points) : shape.points.slice();
}
