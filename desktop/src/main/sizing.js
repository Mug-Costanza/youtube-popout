// Resizing with the mouse: one step per frame, always from where the mouse is at that moment.
import * as layout from './layout.js';

export class Sizing {
  #timer = null;
  #last = '';

  /** `cursor()` is where the mouse is, `apply(rect)` gives the window that place. */
  constructor({ cursor, apply }) { Object.assign(this, { cursor, apply }); }

  get active() { return this.#timer !== null; }

  /** `from` is the window's place now, side -1 or 1 for left or right, end -1 or 1 for top or bottom, 0 for neither. */
  start({ from, side, end, area, parts, rate = 60 }) {
    this.cancel();
    Object.assign(this, { from, pull: [side, end], area: layout.around(area, from), parts, mouse: this.cursor(), now: from });
    this.#last = JSON.stringify(from);
    this.#timer = setInterval(() => this.step(), 1000 / Math.max(30, Math.min(rate || 60, 144)));
  }

  step() {
    if (!this.active) return;
    const { x, y } = this.cursor();
    const at = layout.dragSize(this.from, ...this.pull, x - this.mouse.x, y - this.mouse.y, this.area, this.parts, this.now.width);
    const text = JSON.stringify(at);
    if (text === this.#last) return;
    this.#last = text;
    this.now = at;
    this.apply(at);
  }

  /** An open panel changed its height because the window changed its width. */
  setParts(parts) { this.parts = parts; this.step(); }

  /** Returns the final place. */
  end() {
    if (!this.active) return null;
    this.step();
    this.cancel();
    return this.now;
  }

  cancel() { clearInterval(this.#timer); this.#timer = null; }
}
