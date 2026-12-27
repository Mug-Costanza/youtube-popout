// What the browser extension may say, checked. The format is described in extension/PROTOCOL.md.
export const HOST = 'io.github.mug_costanza.youtube_popout';
export const CHROMIUM = 'chrome-extension://kadcljgfjeimknhkfnlkiogfjoeidcgi/';
export const FIREFOX = 'youtube-popout@mug-costanza.github.io';
export const MOST = 65536; // bytes in one message
export const BROWSERS = { chrome: 'Chrome', brave: 'Brave', edge: 'Edge', opera: 'Opera', vivaldi: 'Vivaldi', chromium: 'Chromium', firefox: 'Firefox' };

const ID = /^[\w-]{11}$/;
const text = (v) => (typeof v === 'string' ? v.slice(0, 300) : '');
const number = (v, low, high, usual) => (Number.isFinite(v) ? Math.max(low, Math.min(v, high)) : usual);
const whole = (v) => (Number.isSafeInteger(v) && v >= 0 ? v : null);

const KINDS = {
  hello: (m) => (m.version === 1 ? { browser: Object.hasOwn(BROWSERS, m.browser) ? m.browser : 'chromium' } : null),
  none: () => ({}),
  state(m) {
    if (!ID.test(m.id) || typeof m.id !== 'string') return null;
    const s = { id: m.id, title: text(m.title), channel: text(m.channel), caption: text(m.caption), captions: typeof m.captions === 'boolean' ? m.captions : null };
    for (const k of ['playing', 'ended', 'live', 'ad', 'muted', 'pip', 'canNext', 'canPrevious']) s[k] = m[k] === true;
    return { ...s, time: number(m.time, 0, 1e7, 0), duration: number(m.duration, 0, 1e7, 0), rate: number(m.rate, 0.05, 16, 1), volume: number(m.volume, 0, 1, 1) };
  },
  key: (m) => (text(m.title) ? { title: text(m.title), n: whole(m.n) } : null),
  done: (m) => (whole(m.n) === null ? null : { n: m.n, ok: m.ok === true, error: text(m.error) }),
};

/** A message in a known form, or null. */
export function read(bytes) {
  let m;
  try { m = JSON.parse(bytes.toString('utf8')); } catch { return null; }
  if (!m || typeof m !== 'object' || typeof m.type !== 'string' || !Object.hasOwn(KINDS, m.type)) return null;
  const known = KINDS[m.type](m);
  return known && { type: m.type, ...known };
}

export const pack = (body) => {
  const data = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  const length = Buffer.alloc(4);
  length.writeUInt32LE(data.length);
  return Buffer.concat([length, data]);
};

/** Cuts a stream back into messages: each is its length, 4 bytes, and that many bytes. `onBad` is called once for a length that is too large. */
export function unpacker(onMessage, onBad) {
  let rest = Buffer.alloc(0);
  let bad = false;
  return (part) => {
    if (bad) return;
    rest = Buffer.concat([rest, part]);
    while (rest.length >= 4) {
      const n = rest.readUInt32LE(0);
      if (n > MOST) { bad = true; onBad(); return; }
      if (rest.length < 4 + n) return;
      const one = rest.subarray(4, 4 + n);
      rest = rest.subarray(4 + n);
      onMessage(one);
    }
  };
}
