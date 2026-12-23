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
