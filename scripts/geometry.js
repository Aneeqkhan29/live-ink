// Plain maths on flat point lists: [x0, y0, x1, y1, ...]. Nothing here knows about Foundry.

/** Distance from point (px, py) to the line segment a-b. */
export function pointToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const length2 = dx * dx + dy * dy;
  const t = length2 ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / length2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

const side = (ax, ay, bx, by, cx, cy) => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));

/** Shortest distance between segments a-b and c-d. It is 0 when they cross. */
function segmentToSegment(ax, ay, bx, by, cx, cy, dx, dy) {
  const crosses = side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) < 0
    && side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) < 0;
  if (crosses) return 0;
  return Math.min(
    pointToSegment(ax, ay, cx, cy, dx, dy),
    pointToSegment(bx, by, cx, cy, dx, dy),
    pointToSegment(cx, cy, ax, ay, bx, by),
    pointToSegment(dx, dy, ax, ay, bx, by)
  );
}

/** Does the segment a-b come within `reach` of the path? */
export function touchesPath(points, ax, ay, bx, by, reach) {
  for (let i = 0; i + 3 < points.length; i += 2) {
    if (segmentToSegment(ax, ay, bx, by, points[i], points[i + 1], points[i + 2], points[i + 3]) <= reach) return true;
  }
  return false;
}

/** Drop the points that do not change the shape by more than `tolerance` (Ramer-Douglas-Peucker). */
export function simplify(points, tolerance) {
  const last = points.length / 2 - 1;
  if (last < 2) return points.slice();
  const keep = new Set([0, last]);
  const todo = [[0, last]];
  while (todo.length) {
    const [from, to] = todo.pop();
    let worst = tolerance;
    let index = -1;
    for (let i = from + 1; i < to; i++) {
      const distance = pointToSegment(points[2 * i], points[2 * i + 1],
        points[2 * from], points[2 * from + 1], points[2 * to], points[2 * to + 1]);
      if (distance > worst) [worst, index] = [distance, i];
    }
    if (index < 0) continue;
    keep.add(index);
    todo.push([from, index], [index, to]);
  }
  return [...keep].sort((a, b) => a - b).flatMap((i) => [points[2 * i], points[2 * i + 1]]);
}

/** Smallest box around the points. */
export function boundsOf(points) {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < points.length; i += 2) {
    left = Math.min(left, points[i]);
    right = Math.max(right, points[i]);
    top = Math.min(top, points[i + 1]);
    bottom = Math.max(bottom, points[i + 1]);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/* Shapes, as lines the pen can draw */

/** A line from a to b with an arrow head at b, in one go: a, b, left, b, right. */
export function arrowPoints(ax, ay, bx, by, width) {
  return [ax, ay, ...arrowHead(ax, ay, bx, by, width)];
}

/** The end of an arrow at b that comes from a. */
export function arrowHead(ax, ay, bx, by, width) {
  const length = Math.hypot(bx - ax, by - ay);
  const size = Math.min(8 + width * 3, length * 0.6);
  const angle = Math.atan2(by - ay, bx - ax);
  const corner = (turn) => [bx - size * Math.cos(angle + turn), by - size * Math.sin(angle + turn)];
  return [bx, by, ...corner(0.5), bx, by, ...corner(-0.5)];
}

export const rectanglePoints = (ax, ay, bx, by) => [ax, ay, bx, ay, bx, by, ax, by, ax, ay];

export function ellipsePoints(ax, ay, bx, by, steps = 64) {
  const points = [];
  for (let i = 0; i <= steps; i++) {
    const angle = (i % steps) * 2 * Math.PI / steps;
    points.push((ax + bx) / 2 + (bx - ax) / 2 * Math.cos(angle), (ay + by) / 2 + (by - ay) / 2 * Math.sin(angle));
  }
  return points;
}

/** With Shift: lines turn in steps of 45 degrees. */
export function straighten(ax, ay, bx, by) {
  const step = Math.PI / 4;
  const angle = Math.round(Math.atan2(by - ay, bx - ax) / step) * step;
  const length = Math.hypot(bx - ax, by - ay);
  return [ax + length * Math.cos(angle), ay + length * Math.sin(angle)];
}

/** With Shift: rectangles become squares and ellipses become circles. */
export function square(ax, ay, bx, by) {
  const size = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
  return [ax + size * (Math.sign(bx - ax) || 1), ay + size * (Math.sign(by - ay) || 1)];
}
