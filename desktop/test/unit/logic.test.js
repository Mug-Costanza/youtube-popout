import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { commandFrom } from '../../src/main/commands.js';
import * as layout from '../../src/main/layout.js';
import { writeWhole } from '../../src/main/files.js';
import * as lastVideo from '../../src/main/last.js';
import { openLog } from '../../src/main/log.js';
import { pathFrom } from '../../src/main/programs.js';
import * as settings from '../../src/main/settings.js';
import { accelerator, apply } from '../../src/main/shortcuts.js';
import { Sizing } from '../../src/main/sizing.js';
import { ownFile, ownSounds } from '../../src/main/sounds.js';
import * as youtube from '../../src/main/youtube.js';
import { actionFor } from '../../src/ui/keys.js';
import { clock, shortcutText } from '../../src/ui/text.js';

const area = { x: 0, y: 25, width: 1920, height: 1015 };
const temporary = (use) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'popout-test-')); try { use(dir); } finally { fs.rmSync(dir, { recursive: true }); } };

test('video ids from links', () => {
  for (const url of ['https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=3', 'youtu.be/aqz-KE-bpKQ?si=x', 'https://m.youtube.com/shorts/aqz-KE-bpKQ', 'https://music.youtube.com/watch?list=a&v=aqz-KE-bpKQ', 'https://www.youtube.com/live/aqz-KE-bpKQ']) assert.equal(youtube.videoIdFromUrl(url), 'aqz-KE-bpKQ', url);
  for (const text of ['big buck bunny', 'aqz-KE-bpKQ', 'https://evil.example/watch?v=aqz-KE-bpKQ', 'https://youtube.com.evil.example/watch?v=aqz-KE-bpKQ', 'https://www.youtube.com/watch?v=short', '']) assert.equal(youtube.videoIdFromUrl(text), null, text);
});

test('search and suggestion pages', async () => {
  const page = (data) => `<script>var ytInitialData = ${JSON.stringify(data)};</script><p>`;
  const r = (id, live) => ({ videoRenderer: { videoId: id, title: { runs: [{ text: 'A "quoted" } ' }, { text: 'title' }] }, ...(live ? {} : { lengthText: { simpleText: '3:21' } }), ownerText: { runs: [{ text: 'Someone' }] } } });
  assert.deepEqual(youtube.parseSearch(page({ a: [r('aaaaaaaaaaa'), r('aaaaaaaaaaa'), { b: r('bbbbbbbbbbb', true) }, r('bad')] })), [{ id: 'aaaaaaaaaaa', title: 'A "quoted" } title', length: '3:21', channel: 'Someone' }, { id: 'bbbbbbbbbbb', title: 'A "quoted" } title', length: 'live', channel: 'Someone' }]);
  assert.throws(() => youtube.parseSearch('<html>something else</html>'));
  const l = (id, type = 'VIDEO') => ({ lockupViewModel: { contentId: id, contentType: `LOCKUP_CONTENT_TYPE_${type}`, contentImage: { thumbnailBadgeViewModel: { text: '1:02' } }, metadata: { lockupMetadataViewModel: { title: { content: 'Next one' }, metadata: { metadataRows: [{ metadataParts: [{ text: { content: 'Channel' } }] }] } } } } });
  assert.deepEqual(youtube.parseSuggestions(page({ secondaryResults: { results: [l('ccccccccccc'), l('ddddddddddd', 'PLAYLIST'), l('eeeeeeeeeee')] } }), 'ccccccccccc'), [{ id: 'eeeeeeeeeee', title: 'Next one', length: '1:02', channel: 'Channel' }]);
  assert.deepEqual(youtube.parseSuggestions('nothing', 'x'), []);
});

test('search suggestions: only the words are sent, only plain text comes back', async () => {
  let asked;
  const get = async (url) => { asked = new URL(url); return { url, text: 'window.google.ac.h(["big b",[["big  buck",0,[1]],["big b",0],["<b>x</b>",0],["big buck",0],[7]],{"a":")"}])' }; };
  assert.deepEqual(await youtube.hints(get, 'big b'), ['big buck', '<b>x</b>']);
  assert.deepEqual([...asked.searchParams.keys()].sort(), ['client', 'ds', 'hl', 'ie', 'oe', 'q']);
  await assert.rejects(youtube.hints(async () => ({ text: '<html>' }), 'a'));
});

test('window sizes, with and without the picture', () => {
  assert.deepEqual(layout.videoRect(480), { x: 8, y: 8, width: 464, height: 261 });
  assert.equal(layout.heightFor(480), layout.BAR);
  assert.equal(layout.heightFor(480, { picture: true, panel: 10 }), 8 + 261 + layout.BAR + 10);
  assert.equal(layout.clampWidth(100, area), layout.MIN_WIDTH);
  for (const panel of [0, 300]) assert.ok(layout.heightFor(layout.clampWidth(9999, area, { picture: true, panel }), { picture: true, panel }) <= area.height + 1);
  assert.deepEqual(layout.keepInside({ x: 1900, y: -5, width: 480, height: 390 }, area), { x: 1440, y: 25, width: 480, height: 390 });
  assert.deepEqual(layout.startPlace({ x: 30, y: 40 }, 480, [area]), { x: 30, y: 40 });
  for (const gone of [{ x: 3000, y: 0 }, { x: null, y: null }, null]) assert.deepEqual(layout.startPlace(gone, 480, [area]), { x: 1416, y: 49 });
});

test('resizing by any edge: the opposite one stays still, and without the picture only the width changes', () => {
  const start = { x: 600, y: 300, width: 480 };
  for (const picture of [true, false]) {
    const height = layout.heightFor(480, { picture });
    for (const [side, end] of [[-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1]]) {
      const at = layout.dragSize({ ...start, height }, side, end, 60 * side, 60 * end, area, { picture });
      assert.equal(at.width > 480, picture || side !== 0);
      if (side < 0) assert.equal(at.x + at.width, 1080); else assert.equal(at.x, 600);
      if (end < 0) assert.equal(at.y + at.height, 300 + height); else assert.equal(at.y, 300);
    }
  }
});

test('a drag follows the mouse and ends where it is', async () => {
  const mouse = { x: 0, y: 0 };
  const steps = [];
  const s = new Sizing({ cursor: () => ({ ...mouse }), apply: (at) => steps.push(at.width) });
  s.start({ from: { x: 100, y: 100, width: 480, height: 391 }, side: 1, end: 0, area, parts: { picture: true, panel: 0 } });
  s.step();
  assert.deepEqual(steps, []); // a mere click changes nothing
  mouse.x = 50;
  assert.equal(s.end().width, 530);
  assert.equal(s.end(), null);
});

test('burn-in protection', () => {
  assert.deepEqual(layout.protection({ sinceTouched: 0, sinceActive: 0, sinceShift: 99 }), { dim: false, rest: false, shift: false });
  assert.deepEqual(layout.protection({ sinceTouched: 400, sinceActive: 0, sinceShift: 61 }), { dim: true, rest: false, shift: true });
  assert.equal(layout.protection({ sinceTouched: 400, sinceActive: 301, sinceShift: 0 }).rest, true);
});

test('settings survive anything in the file', () => temporary((dir) => {
  const usual = settings.clean({});
  assert.equal(usual.after, 'both');
  assert.equal(usual.startup, true);
  assert.equal(settings.clean({ startup: false }).startup, false);
  assert.deepEqual(settings.clean(null), usual);
  assert.deepEqual(settings.clean({ width: 'x', onTop: 1, after: 'sometimes', shortcuts: { next: 5 }, junk: true }), usual);
  for (const after of settings.AFTER) assert.equal(settings.clean({ after }).after, after);
  // the usual shortcuts: for a new file and for an old one with none set; off stays off afterwards, and the user's own are kept
  const none = Object.fromEntries(settings.ACTIONS.map((a) => [a, '']));
  assert.deepEqual(usual.shortcuts, settings.SHORTCUTS);
  assert.deepEqual(settings.clean({ shortcuts: none }).shortcuts, settings.SHORTCUTS);
  assert.deepEqual(settings.clean({ ...usual, shortcuts: none }).shortcuts, none);
  assert.deepEqual(settings.clean({ shortcuts: { ...none, next: 'Ctrl+Alt+N' } }).shortcuts, { ...none, next: 'Ctrl+Alt+N' });
  for (const keys of Object.values(settings.SHORTCUTS)) assert.equal(accelerator(keys), keys);
  assert.equal(new Set(Object.values(settings.SHORTCUTS)).size, settings.ACTIONS.length);
  assert.deepEqual(settings.clean({ mixer: { bass: 99, lofi: -3, voices: 'x', reverb: 4 } }).mixer, { sub: 0, bass: 12, mids: 0, voices: 0, treble: 0, balance: 0, reverb: 4, lofi: 0 });
  const file = path.join(dir, 'a', 'settings.json');
  settings.save(file, { ...usual, x: 5 });
  assert.equal(settings.load(file).x, 5);
  fs.writeFileSync(file, '{"x":');
  assert.deepEqual(settings.load(file), usual);
}));

test('a file is written whole or not at all', () => temporary((dir) => {
  const file = path.join(dir, 'x.json');
  writeWhole(file, 'old');
  const busy = (times) => (a, b) => { if (times-- > 0) throw Object.assign(new Error('busy'), { code: 'EPERM' }); fs.renameSync(a, b); };
  assert.throws(() => writeWhole(file, 'new', { rename: busy(9) }));
  assert.equal(fs.readFileSync(file, 'utf8'), 'old');
  writeWhole(file, 'new', { rename: busy(3) });
  assert.equal(fs.readFileSync(file, 'utf8'), 'new');
  assert.deepEqual(fs.readdirSync(dir), ['x.json']);
}));

test('the last video: a new one at once, then every half minute, and from the start if it was seen to the end', () => temporary((dir) => {
  const v = { id: 'aqz-KE-bpKQ', title: 'A', duration: 600, time: 12.7 };
  const first = lastVideo.next(null, v);
  assert.deepEqual(first, { id: v.id, title: 'A', at: 12 });
  assert.equal(lastVideo.next(first, { ...v, time: 40 }), null);
  assert.equal(lastVideo.next(first, { ...v, time: 45 }).at, 45);
  assert.equal(lastVideo.next(null, { ...v, time: 595 }).at, 0);
  assert.equal(lastVideo.next({ ...first, title: '' }, v).title, 'A');
  for (const not of [null, { ...v, ad: true }, { ...v, live: true }, { ...v, duration: 0 }]) assert.equal(lastVideo.next(null, not), null);
  const file = path.join(dir, 'last.json');
  assert.equal(lastVideo.load(file), null);
  lastVideo.save(file, first);
  assert.deepEqual(lastVideo.load(file), first);
  assert.equal(lastVideo.url(first), 'https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=12s');
  fs.writeFileSync(file, '{"id":"../../x","title":"A","at":1}');
  assert.equal(lastVideo.load(file), null);
}));

test("a browser's program, from what Windows says", () => {
  const say = (value) => `\r\nHKEY_LOCAL_MACHINE\\Software\\x\\brave.exe\r\n    (Standard)    REG_SZ    ${value}\r\n\r\n`;
  const at = 'C:\\Program Files\\Brave (x)\\brave.exe';
  assert.equal(pathFrom(say(at), 'brave.exe'), at);
  assert.equal(pathFrom(say(`"${at}"`), 'brave.exe'), at);
  for (const not of ['', say('C:\\x\\other.exe'), say('\\\\server\\brave.exe'), say('brave.exe')]) assert.equal(pathFrom(not, 'brave.exe'), null);
});

test('the log: problems and events, without the home folder, and it does not grow forever', () => temporary((dir) => {
  const was = console.error;
  console.error = () => {};
  try {
    const log = openLog(dir, 'C:\\Users\\Someone');
    log('browsers connected:', 1);
    console.error('link:', 'no C:\\Users\\Someone\\x');
    const text = fs.readFileSync(path.join(dir, 'log.txt'), 'utf8');
    assert.match(text, /Z browsers connected: 1\n.*Z PROBLEM link: no ~\\x\n$/);
    fs.appendFileSync(path.join(dir, 'log.txt'), 'x'.repeat(600000));
    log('new');
    assert.ok(fs.statSync(path.join(dir, 'log.txt')).size < 100 && fs.existsSync(path.join(dir, 'log-old.txt')));
  } finally { console.error = was; }
}));

test('commands and keys', () => {
  assert.deepEqual(commandFrom(['app', '--user-data-dir=x', 'skip', '-10']), { action: 'skip', value: -10 });
  assert.deepEqual(commandFrom(['app', '.', 'do', 'PlayPause']), { action: 'playpause' });
  for (const not of [['app'], ['app', 'skip', 'x'], ['app', 'do', 'close'], ['app', 'do', 'constructor'], ['do', '']]) assert.equal(commandFrom(not), null, not.join(' '));
  assert.equal(actionFor({ key: 'c' }), 'captions');
  assert.equal(actionFor({ key: '>', shift: true }), 'faster');
  assert.equal(actionFor({ key: 'k', ctrl: true }), null);
  assert.equal(clock(3725), '1:02:05');
  assert.equal(shortcutText({ key: 'n', code: 'KeyN', ctrlKey: true, altKey: true }), 'Ctrl+Alt+N');
  assert.equal(accelerator('Ctrl+Alt+N'), 'Ctrl+Alt+N');
  for (const not of ['N', 'Shift+N', 'Ctrl+Nope']) assert.equal(accelerator(not), null);
  const system = { unregisterAll() {}, isRegistered: () => false, register: (k) => k !== 'Ctrl+T' };
  assert.deepEqual(apply(system, { ...Object.fromEntries(settings.ACTIONS.map((a) => [a, ''])), pip: 'Ctrl+P', tab: 'Ctrl+T', next: 'N' }, () => {}), { next: 'modifier', tab: 'Already in use' });
});

test('own background sounds: only audio files of that one folder', () => temporary((dir) => {
  for (const f of ['Rain 10%.mp3', 'rain 2.OGG', '.hidden.ogg', 'notes.txt']) fs.writeFileSync(path.join(dir, f), 'x');
  const all = ownSounds(dir);
  assert.deepEqual(all.map((s) => s.name), ['rain 2', 'Rain 10%']);
  for (const s of all) assert.equal(ownFile(dir, new URL(s.file, 'popout://app/').pathname), path.join(dir, s.id.slice(3)));
  for (const bad of ['/my/notes.txt', '/my/.hidden.ogg', '/my/..%2F..%2Fetc%2Fpasswd', '/my/', '/my/%', '/src/ui/index.html']) assert.equal(ownFile(dir, bad), null, bad);
}));
