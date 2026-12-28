// The part of the helper that works on windows: keeps the browser's picture behind the gap in this app's window, and presses the key the
// extension asks for. See native/helper.c. Without it (on other systems) nothing is ever found and no key is pressed.
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import readline from 'node:readline';

/** Events: 'picture' ('sure', 'maybe' or null), 'line' (what it said, for the log). */
export class Helper extends EventEmitter {
  picture = null;
  #p = null;
  #gap = '';
  #top = 'top 1';
  #sleep = 'sleep 0';
  #ended = false;

  start(program, handle) {
    let born = Date.now();
    const go = () => {
      born = Date.now();
      const p = this.#p = spawn(program, ['window', String(handle)], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
      p.stdin.on('error', () => {});
      readline.createInterface({ input: p.stdout }).on('line', (l) => this.#hear(l));
      const over = () => {
        if (this.#p !== p) return;
        this.#p = null;
        this.#see(null);
        if (!this.#ended && Date.now() - born > 5000) go(); // not again and again if it can't run at all
      };
      p.on('error', (e) => { console.error('helper:', e.message); over(); });
      p.on('exit', (code) => { this.emit('line', `ended ${code}`); over(); });
      this.#say(this.#top);
      this.#say(this.#sleep);
      if (this.#gap) this.#say(this.#gap);
    };
    go();
  }
  stop() { this.#ended = true; this.#p?.stdin.end(); }

  /** The gap for the picture, in the window's own measure; null: let go of the picture. */
  gap(rect) {
    const line = rect ? `in ${rect.x} ${rect.y} ${rect.width} ${rect.height}` : 'out';
    if (line === this.#gap) return;
    this.#gap = line;
    this.#say(line);
  }
  /** Whether the window stays above others. */
  top(on) { this.#top = `top ${on ? 1 : 0}`; this.#say(this.#top); }
  /** While the window is hidden, the helper looks after it every 5 seconds instead of 5 times a second. */
  sleep(on) { this.#sleep = `sleep ${on ? 1 : 0}`; this.#say(this.#sleep); }
  key(title, real) {
    const units = Buffer.from(title.slice(0, 300), 'utf16le').swap16();
    this.#say(`key ${real ? 1 : 0} ${units.toString('hex')}`);
  }

  #say(line) { this.#p?.stdin.write(`${line}\n`); }
  #hear(line) {
    const [word, ...rest] = line.split(' ');
    this.emit('line', line);
    if (word === 'found') this.#see('sure');
    if (word === 'maybe') this.#see('maybe');
    if (word === 'gone') this.#see(null);
    if (word === 'key') this.emit('pressed', rest[1] === '1', rest[2] === '1');
  }
  #see(picture) { if (picture !== this.picture) { this.picture = picture; this.emit('picture', picture); } }
}
