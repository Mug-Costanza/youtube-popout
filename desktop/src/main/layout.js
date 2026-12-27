// Sizes and positions, without Electron, so they can be tested.
// `parts` says what the window holds besides its controls: { picture: true or false, panel: height of the open panel }
export const PAD = 8; // around the picture; also a place to drag the window by
export const BAR = 122; // the controls
export const MIN_WIDTH = 380;
export const DEFAULT_WIDTH = 480;

// Where the window sits relative to its real place, one step a minute, so nothing stays on the same pixels.
export const SHIFTS = [[0, 0], [6, 3], [12, 8], [5, 13], [-3, 9], [-9, 14], [-13, 5], [-6, -2], [-11, -9], [-2, -13], [7, -8], [13, -3]];

const between = (x, low, high) => Math.max(low, Math.min(x, high));

/** Where the picture goes in a window of this width. */
export const videoRect = (width) => ({ x: PAD, y: PAD, width: width - 2 * PAD, height: Math.round(((width - 2 * PAD) * 9) / 16) });
export const heightFor = (width, { picture = false, panel = 0 } = {}) => (picture ? PAD + videoRect(width).height : 0) + BAR + panel;

/** The widest window that still fits the screen together with its open panel. */
export function clampWidth(width, area, { picture = false, panel = 0 } = {}) {
  const tallest = picture ? ((area.height - PAD - BAR - panel) * 16) / 9 + 2 * PAD : Infinity;
  return Math.round(Math.max(MIN_WIDTH, Math.min(width, area.width * (picture ? 0.9 : 0.6), tallest)));
}

/** The next width on the way from `current` to `goal`, the widest that fits now. The pictures in an open panel grow with the window,
 *  so growing all the way at once would make it too tall again, and it would go back and forth forever. */
export const calmly = (goal, current) => (goal > current ? Math.floor((goal + current) / 2) : goal);

/** Keep a window of this size inside the screen area. */
export const keepInside = ({ x, y, width, height }, area) => ({
  x: Math.round(between(x, area.x, Math.max(area.x, area.x + area.width - width))),
  y: Math.round(between(y, area.y, Math.max(area.y, area.y + area.height - height))),
  width,
  height,
});

/** The remembered place, unless that screen is gone: then the top right corner of the main one. */
export function startPlace(saved, width, areas) {
  const { x, y } = saved ?? {};
  const seen = Number.isFinite(x) && Number.isFinite(y)
    && areas.some((a) => x > a.x - width + 80 && x < a.x + a.width - 80 && y >= a.y - 20 && y < a.y + a.height - 80);
  return seen ? { x, y } : { x: areas[0].x + areas[0].width - width - 24, y: areas[0].y + 24 };
}

/** Dragging an edge or corner: side -1 is the left, 1 the right, end -1 the top, 1 the bottom, 0 neither. The opposite edges stay still, unless the screen ends. `current` is the width so far. */
export function dragSize(start, side, end, dx, dy, area, parts = {}, current = Infinity) {
  const by = side ? side * dx : parts.picture ? (end * dy * 16) / 9 : 0; // without a picture the height is fixed
  const goal = clampWidth(start.width + by, area, parts);
  const width = parts.panel ? calmly(goal, current) : goal;
  const height = heightFor(width, parts);
  return keepInside({ x: side < 0 ? start.x + start.width - width : start.x, y: end < 0 ? start.y + start.height - height : start.y, width, height }, area);
}

/** The smallest rectangle around these. */
export function around(...rects) {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return { x, y, width: Math.max(...rects.map((r) => r.x + r.width)) - x, height: Math.max(...rects.map((r) => r.y + r.height)) - y };
}

/** What burn-in protection asks for after so many seconds. Times in seconds. */
export const TIMES = { dim: 8, shift: 60, rest: 300 };
export function protection({ sinceTouched, sinceActive, sinceShift }, times = TIMES) {
  return { dim: sinceTouched > times.dim, rest: sinceActive > times.rest, shift: sinceShift > times.shift && sinceTouched > 1 };
}
