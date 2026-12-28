import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import * as browsers from '../../src/main/browsers.js';
import { Link } from '../../src/main/link.js';
import { CHROMIUM, FIREFOX, HOST, MOST, pack, read, unpacker } from '../../src/main/messages.js';

const state = { type: 'state', tab: 3, id: 'aqz-KE-bpKQ', title: 'T', channel: 'C', playing: true, ended: false, live: false, ad: false, muted: false, pip: true, canNext: true, canPrevious: false, time: 5, duration: 60, rate: 1.5, volume: 0.5, captions: null, caption: 'Hello' };
const windows = process.platform === 'win32';
const bytes = (m) => Buffer.from(JSON.stringify(m));

test('messages of the extension are checked', () => {
  const is = read(bytes({ ...state, extra: 1 }));
  assert.deepEqual([is.rate, is.caption], [1.5, 'Hello']);
  assert.equal('extra' in is || 'tab' in is, false);
  for (const bad of ['x', '[]', 'null', '{"type":"toString"}', '{"type":"exec"}', JSON.stringify({ ...state, id: '../../../etc' }), JSON.stringify({ ...state, id: ['aqz-KE-bpKQ'] }), '{"type":"hello","version":2}', '{"type":"key"}', '{"type":"done","n":-1}']) assert.equal(read(Buffer.from(bad)), null, bad);
  const odd = read(bytes({ ...state, title: 'x'.repeat(999), time: 'late', volume: 7, rate: null, playing: 'yes' }));
  assert.deepEqual([odd.title.length, odd.time, odd.volume, odd.rate, odd.playing], [300, 0, 1, 1, false]);
  assert.equal(read(bytes({ type: 'hello', version: 1, browser: '<b>' })).browser, 'chromium');
});

test('a stream is cut into messages wherever it breaks', () => {
  const got = [];
  let bad = 0;
  const feed = unpacker((b) => got.push(b.toString()), () => { bad++; });
  for (const b of Buffer.concat([pack('one'), pack(''), pack('three')])) feed(Buffer.from([b]));
  assert.deepEqual(got, ['one', '', 'three']);
  const huge = Buffer.alloc(4);
  huge.writeUInt32LE(MOST + 1);
  feed(huge);
  feed(pack('more'));
  assert.deepEqual([bad, got.length], [1, 3]);
});

test('only the helper with the secret and our extension gets in', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'popout-link-'));
  const link = new Link({ folder: dir, windows });
  try {
    await link.open();
    const [address, secret] = fs.readFileSync(path.join(dir, 'link'), 'utf8').split('\n');
    if (!windows) assert.equal(fs.statSync(path.join(dir, 'link')).mode & 0o77, 0); // there the folder itself is the user's own
    const knock = async (first) => { const s = net.connect(address); s.on('error', () => {}); await once(s, 'connect'); s.write(first); return s; };
    for (const first of [pack(`${'0'.repeat(64)}\n${CHROMIUM}`), pack(`${secret}\nchrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/`), pack(secret), pack(''), Buffer.from('GET / HTTP/1.1\r\nHost: x\r\n\r\n')]) {
      await once(await knock(first), 'close');
      assert.equal(link.count, 0);
    }
    const brave = await knock(Buffer.concat([pack(`${secret}\n${CHROMIUM}`), pack({ type: 'hello', version: 1, browser: 'brave' }), pack({ ...state, playing: false })]));
    while (!link.current?.state) await once(link, 'change');
    assert.equal(link.current.browser, 'brave');
    const heard = [];
    brave.on('data', unpacker((b) => heard.push(JSON.parse(b))));
    link.tellAll({ type: 'mix', bass: 3 }); // to those that are there, and to those that come later
    const fox = await knock(Buffer.concat([pack(`${secret}\n${FIREFOX}`), pack({ ...state, title: 'Fox' })]));
    while (link.current.browser !== 'firefox') await once(link, 'change');
    assert.equal(link.current.state.title, 'Fox'); // what plays goes first
    fox.on('data', unpacker((b) => { const m = JSON.parse(b); if (m.type === 'mix') { heard.push(m); return; } fox.write(pack({ type: 'done', n: m.n, ok: m.type === 'seek', error: 'invalid' })); }));
    assert.equal((await link.ask({ type: 'seek', time: 4 })).ok, true);
    assert.deepEqual(await link.ask({ type: 'x' }), { n: 2, ok: false, error: 'invalid' });
    assert.deepEqual(heard, [{ type: 'mix', bass: 3 }, { type: 'mix', bass: 3 }]);
    const waits = link.ask({ type: 'seek', time: 4 });
    fox.destroy();
    await waits;
    while (link.count > 1) await once(link, 'change');
    assert.equal(link.current.browser, 'brave');
    brave.destroy();
  } finally { link.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('what the browsers get to know', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'popout-place-'));
  try {
    const from = path.join(dir, 'from');
    fs.mkdirSync(from);
    for (const [f, text] of [['helper.exe', 'one'], ['manifest.json', '{"key":"k","name":"n","background":{"service_worker":"background.js"}}'], ['page.js', ''], ['PROTOCOL.md', '']]) fs.writeFileSync(path.join(from, f), text);
    const to = path.join(dir, 'to');
    const first = browsers.place(to, { helper: path.join(from, 'helper.exe'), extension: from });
    fs.writeFileSync(path.join(from, 'helper.exe'), 'two');
    const second = browsers.place(to, { helper: path.join(from, 'helper.exe'), extension: from });
    assert.notEqual(first.program, second.program);
    assert.equal(fs.existsSync(first.program), false);
    assert.deepEqual(fs.readdirSync(second.extension).sort(), ['manifest.json', 'page.js']);
    const manifest = (f) => JSON.parse(fs.readFileSync(path.join(to, f, 'manifest.json'), 'utf8'));
    assert.equal(manifest('extension').key, 'k');
    assert.deepEqual(manifest('extension for Firefox'), { name: 'n', background: { scripts: ['background.js'] } });
    for (const [kind, who] of [['chromium', { allowed_origins: [CHROMIUM] }], ['firefox', { allowed_extensions: [FIREFOX] }]]) {
      assert.deepEqual(JSON.parse(fs.readFileSync(path.join(to, `${kind}.json`), 'utf8')), { name: HOST, description: 'YouTube Pop-out', path: path.basename(second.program), type: 'stdio', ...who });
    }
    const keys = browsers.entries('C:\\x').map(([k]) => k);
    assert.ok(keys.every((k) => k.startsWith('HKCU\\Software\\') && k.endsWith(HOST)));
    const removed = fs.readFileSync(path.join(import.meta.dirname, '..', '..', 'build', 'installer.nsh'), 'utf8');
    for (const k of keys) assert.ok(removed.includes(`HKCU "${k.slice(5)}"`), k);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
