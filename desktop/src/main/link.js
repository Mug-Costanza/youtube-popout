// The connection to the extension. The browser starts the helper, and the helper opens this app's pipe: a new name at every start,
// and nobody gets in without the secret from the file `link`, which only this user can read. Web pages can't open pipes at all.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { CHROMIUM, FIREFOX, pack, read, unpacker } from './messages.js';

const same = (a, b) => a.length === b.length && timingSafeEqual(a, b);

/** Events: 'change' when a browser comes, goes or has news; 'key' (title, n). */
export class Link extends EventEmitter {
  #all = new Set(); // { socket, browser, state, since }
  #n = 0;
  #waiting = new Map();
  #greeting = null;

  constructor({ folder, windows }) {
    super();
    this.file = path.join(folder, 'link');
    const name = `youtube-popout-${randomBytes(12).toString('hex')}`;
    this.address = windows ? `\\\\.\\pipe\\${name}` : path.join(folder, `${name.slice(0, 24)}.sock`);
    this.secret = randomBytes(32).toString('hex');
    this.server = net.createServer((s) => this.#hear(s));
  }

  async open() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    await new Promise((ok, no) => { this.server.once('error', no); this.server.listen(this.address, ok); });
    this.server.on('error', (e) => console.error('link:', e.message));
    fs.writeFileSync(`${this.file}.new`, `${this.address}\n${this.secret}\n`, { mode: 0o600 });
    fs.renameSync(`${this.file}.new`, this.file);
  }

  close() {
    try { fs.rmSync(this.file, { force: true }); } catch { /* the next start writes a new one */ }
    for (const c of this.#all) c.socket.destroy();
    this.server.close();
  }

  #hear(socket) {
    let one = null; // only after the secret
    const late = setTimeout(() => { if (!one) socket.destroy(); }, 3000);
    socket.on('data', unpacker((bytes) => {
      if (one) { this.#news(one, read(bytes)); return; }
      const cut = bytes.indexOf(10);
      const from = cut < 0 ? '' : bytes.subarray(cut + 1).toString('utf8');
      if (cut < 0 || !same(bytes.subarray(0, cut), Buffer.from(this.secret)) || ![CHROMIUM, FIREFOX].includes(from)) { socket.destroy(); return; }
      clearTimeout(late);
      one = { socket, browser: from === FIREFOX ? 'firefox' : 'chromium', state: null, since: 0 };
      this.#all.add(one);
      if (this.#greeting) socket.write(this.#greeting);
      this.emit('change');
    }, () => socket.destroy()));
    socket.on('error', () => {});
    socket.on('close', () => {
      clearTimeout(late);
      if (!this.#all.delete(one)) return;
      for (const [n, w] of this.#waiting) if (w.one === one) this.#done(n, { ok: false, error: 'gone' });
      this.emit('change');
    });
  }

  #news(one, m) {
    if (!m) return;
    const { type, ...rest } = m;
    if (type === 'hello') one.browser = rest.browser;
    if (type === 'none') one.state = null;
    if (type === 'state') {
      if (rest.playing && !one.state?.playing) one.since = Date.now();
      one.state = rest;
    }
    if (type === 'key') { this.emit('key', rest.title, rest.n); return; }
    if (type === 'done') { this.#done(rest.n, rest); return; }
    this.emit('change');
  }

  #done(n, answer) {
    const w = this.#waiting.get(n);
    if (!w) return;
    this.#waiting.delete(n);
    clearTimeout(w.timer);
    w.done(answer);
  }

  /** The browser whose video is playing, or else the one that played last. */
  get current() { return [...this.#all].sort((a, b) => (!!b.state?.playing - !!a.state?.playing) || (!!b.state - !!a.state) || b.since - a.since)[0] ?? null; }
  get count() { return this.#all.size; }

  /** Tells every browser, now and whenever one connects. */
  tellAll(message) {
    this.#greeting = pack(message);
    for (const c of this.#all) c.socket.write(this.#greeting);
  }

  /** Asks the current browser for something. Resolves to { ok, error, n }; never rejects. */
  ask(message, patience = 45000) {
    const one = this.current;
    if (!one) return Promise.resolve({ ok: false, error: 'not connected' });
    const n = ++this.#n;
    return new Promise((done) => {
      this.#waiting.set(n, { one, done, timer: setTimeout(() => this.#done(n, { ok: false, error: 'no answer' }), patience) });
      one.socket.write(pack({ ...message, n }));
    });
  }
}
