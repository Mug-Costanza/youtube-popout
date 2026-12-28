// Runs inside the real app: starts it as usual, opens a browser beside it, then uses both with a real mouse and keyboard. run.mjs starts this.
import { app, BaseWindow, BrowserWindow, Menu, shell } from 'electron';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { Helper } from '../../src/main/helper.js';
import { Link } from '../../src/main/link.js';

const { SHOTS: shots, WORK: work, PROFILE: profile, EXTENSION: extension, BROWSER: program } = process.env;
app.setPath('music', path.join(work, 'music')); // never the user's own folder
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
async function until(what, test, seconds = 25) {
  const end = Date.now() + seconds * 1000;
  let last;
  while (Date.now() < end) { try { last = await test(); if (last) return last; } catch (e) { last = e.message; } await sleep(150); }
  throw new Error(`waited ${seconds} s for: ${what} (last: ${JSON.stringify(last)}; ${JSON.stringify(await state().catch(() => null))})`);
}
const pointer = spawn('python3', [path.join(import.meta.dirname, 'pointer.py')], { stdio: ['pipe', 'pipe', 'inherit'] });
const answers = readline.createInterface({ input: pointer.stdout })[Symbol.asyncIterator]();
const x = async (line) => { pointer.stdin.write(`${line}\n`); await answers.next(); };

// In place of the Windows helper's key press: the browser's window comes forward and gets the key
let presses = 0;
Helper.prototype.key = function key(title) {
  presses++;
  try { execFileSync('wmctrl', ['-Fa', execFileSync('wmctrl', ['-l'], { encoding: 'utf8' }).split('\n').map((l) => l.split(/\s+/).slice(3).join(' ')).find((t) => t.includes(title)) ?? '-'], { stdio: 'ignore' }); } catch { return; }
  setTimeout(() => x('key q'), 250);
};
let link; // the app's own
const open = Link.prototype.open;
Link.prototype.open = function first() { link = this; return open.call(this); };
process.argv.length = 2;
const pages = []; // never the browser of whoever runs this
shell.openExternal = async (url) => { pages.push(url); };
import('../../src/main/main.js');

let win, browser;
const stop = () => { try { process.kill(-browser.pid); } catch { /* gone, or never started */ } }; // the browser and its own programs: they are one group
const js = (code) => win.webContents.executeJavaScript(code);
const visible = (sel) => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !!e && e.getClientRects().length > 0; })()`);
const state = () => js(`({ title: document.getElementById('title').textContent, channel: document.getElementById('channel').textContent, time: document.getElementById('time').textContent, icon: document.getElementById('play').dataset.icon,
  speed: document.getElementById('speed').textContent, picture: document.body.classList.contains('picture'), volume: Number(document.getElementById('volume').value), pip: document.getElementById('pip').className })`);
const cover = (id = '') => js(`(() => { const i = document.querySelector('#cover:not([hidden]) img'); return !!i && i.naturalWidth === 320 && i.getClientRects().length > 0 && i.src.includes('/${id}'); })()`);
const shot = async (name) => { if (shots) await x(`shot ${path.join(shots, `${name}.png`)}`); };
async function click(sel, nth = 0) {
  await sleep(150);
  const p = await js(`(() => { const e = document.querySelectorAll(${JSON.stringify(sel)})[${nth}]; if (!e || e.disabled) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  assert.ok(p, `nothing to click: ${sel}`);
  const b = win.getBounds();
  await x(`move ${Math.round(b.x + p[0])} ${Math.round(b.y + p[1])}`);
  await x('down');
  await x('up');
  await sleep(150);
}
const seconds = async () => { const m = /^(\d+):(\d+) \//.exec((await state()).time); return m ? m[1] * 60 + Number(m[2]) : -1; };
const near = async (n) => Math.abs((await seconds()) - n) <= 2;

const SHORT = 'jNQXAC9IVRw'; // 19 seconds, no ads as a rule
const LONG = 'aqz-KE-bpKQ';
const PARTS = {
  async 'the steps for the first time'() {
    await until('the steps', () => visible('#connect-panel'));
    assert.equal((await state()).title, 'No browser connected');
    await shot('1-steps');
    await click('#more'); // the switch for the steps is in the settings
    await click('#connect');
    await until('the steps again', () => visible('#connect-panel'), 5);
    await js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); 0");
    await until('a way back to the steps', () => visible('#steps'), 5);
    assert.deepEqual([await visible('#youtube'), await visible('#resume')], [false, false]);
    await sleep(400);
    await shot('1-start');
    await click('#steps');
    await until('the steps once more', () => visible('#connect-panel'), 5);
  },
  async 'the browser connects and its video shows'() {
    browser = spawn(program, [`--user-data-dir=${profile}`, `--load-extension=${extension}`, '--disable-features=DisableLoadExtensionCommandLineSwitch', '--no-first-run', '--no-default-browser-check', '--password-store=basic', '--disable-sync', '--disable-component-update', '--mute-audio', '--autoplay-policy=no-user-gesture-required',
      ...(process.env.ARGS?.split('|') ?? []), '--window-position=0,150', '--window-size=900,700', `https://www.youtube.com/watch?v=${LONG}`], { stdio: 'ignore', detached: true });
    await until('the video', async () => /Big Buck Bunny/i.test((await state()).title), 40);
    await until('it plays', async () => (await seconds()) >= 1, 40);
    assert.equal(await visible('#connect-panel'), false);
    await shot('2-playing');
  },
  async 'the cover beside the controls'() {
    await until('it', () => cover(LONG), 10);
    const at = win.getBounds();
    const row = () => js("[document.getElementById('title').clientWidth, document.getElementById('bar').clientWidth, document.documentElement.scrollHeight]");
    const narrow = await row();
    console.log(`     title and bar in a window ${at.width} wide: ${narrow}`);
    assert.deepEqual([at.width, at.height, narrow[2]], [380, 122, 122], 'the window keeps its height');
    assert.ok(narrow[0] >= 100 && narrow[1] > 340, 'room for the title, and the bar has the full width');
    await shot('2-cover-narrow');
    const pull = async (by) => { // the left edge
      const b = win.getBounds();
      await x(`move ${b.x + 2} ${b.y + 60}`);
      await x('down');
      for (let i = 1; i <= 10; i++) { await x(`move ${b.x + 2 + (by * i) / 10} ${b.y + 60}`); await sleep(25); }
      await x('up');
      await sleep(400);
    };
    await pull(-320);
    assert.deepEqual([win.getBounds().width, win.getBounds().height], [700, 122]);
    await shot('2-cover-wide');
    await pull(320);
    assert.equal(win.getBounds().width, 380);
    await click('#play'); // paused, so that no news of the browser comes in between
    await until('paused', async () => (await state()).icon === 'play');
    await sleep(900);
    const news = (s) => win.webContents.send('news', 'state', { connected: 1, title: 'x', ...s });
    news({ id: 'aaaaaaaaaaa' });
    await sleep(100);
    assert.equal(await cover(), false, 'another video: the old cover is gone at once');
    await sleep(1500);
    assert.deepEqual([(await state()).title, await cover()], ['x', false], 'none for a video without one');
    news({});
    await sleep(100);
    assert.equal(await cover(), false, 'none without a video');
    await js("window.popout.call('ready').then(() => 0)");
    await until('it again', () => cover(LONG), 5);
    await click('#play');
    await until('playing', async () => (await state()).icon === 'pause');
  },
  async 'play, pause, seek, speed, volume'() {
    await click('#play');
    await until('paused', async () => (await state()).icon === 'play');
    await sleep(900);
    const at = await seconds();
    await sleep(1500);
    assert.equal(await seconds(), at);
    await click('[data-do="forward"]');
    await until('10 seconds later', () => near(at + 10));
    await js("(() => { const b = document.getElementById('bar'); b.value = 0.5; b.dispatchEvent(new Event('input')); b.dispatchEvent(new Event('change')); })()");
    await until('the middle', () => near(317));
    await click('#play');
    await until('playing again', async () => (await state()).icon === 'pause' && (await seconds()) > 318);
    await click('#speed');
    await click('#speed-panel .chip', 5);
    await sleep(1500);
    assert.equal((await state()).speed, '1.5×');
    await click('#speed-panel .chip', 3);
    await click('#speed');
    await js("(() => { const b = document.getElementById('volume'); b.value = 0.3; b.dispatchEvent(new Event('input')); })()");
    await sleep(2000);
    assert.equal((await state()).volume, 0.3);
  },
  async 'picture-in-picture goes into the window, and back to where it was'() {
    const before = win.getBounds();
    await click('#pip');
    await until('the picture', async () => (await state()).picture, 15);
    console.log(`     key presses: ${presses}`);
    assert.equal(await cover(), false, 'no cover beside the picture');
    assert.ok(win.getBounds().height > before.height + 200);
    await sleep(800);
    await shot('3-picture');
    const seen = (await win.webContents.capturePage()).toBitmap();
    const alpha = (px, py) => seen[(Math.round(py) * win.getContentBounds().width + Math.round(px)) * 4 + 3];
    assert.ok(alpha(240, 130) > 0 && alpha(240, 130) < 8, `the gap is see-through but still takes the mouse: ${alpha(240, 130)}`);
    assert.equal(alpha(240, 300), 255, 'the rest is not');
    const b = win.getBounds();
    const [mx, my] = [b.x + 200, b.y + 120];
    await x(`move ${mx} ${my}`);
    await x('down');
    await x('up');
    await sleep(900);
    assert.equal((await state()).icon, 'pause', 'a click on the picture does nothing');
    await x('down');
    for (let i = 1; i <= 10; i++) { await x(`move ${mx - 6 * i} ${my + 4 * i}`); await sleep(20); }
    await x('up');
    await sleep(300);
    const moved = win.getBounds();
    assert.ok(Math.abs(moved.x - b.x + 60) <= 8 && Math.abs(moved.y - b.y - 40) <= 8, `a drag moves it: ${JSON.stringify([b, moved])}`);
    await click('#more');
    await sleep(500);
    await shot('4-settings');
    await click('#more');
    await sleep(600);
    const after = win.getBounds();
    assert.deepEqual([after.x, after.y, after.height], [moved.x, moved.y, moved.height], 'a closed menu leaves it where it was');
    const g = [after.x + after.width - 3, after.y + 200];
    await x(`move ${g[0]} ${g[1]}`);
    await x('down');
    for (let i = 1; i <= 10; i++) { await x(`move ${g[0] - 5 * i} ${g[1]}`); await sleep(25); }
    await x('up');
    await sleep(300);
    assert.ok(Math.abs(win.getBounds().width - after.width + 50) <= 3 && win.getBounds().x === after.x, 'the side resizes it');
  },
  async 'search with suggestions, and another video in its place'() {
    await click('#search');
    for (const c of 'big buck') await x(`key ${c === ' ' ? 'space' : c}`);
    await until('suggestions', () => js("document.querySelectorAll('.hint').length >= 3"), 10);
    await shot('5-hints');
    await x('key Return');
    await until('results', () => js("document.querySelectorAll('#hits .video').length === 4"), 20);
    await until('their pictures', () => js("[...document.querySelectorAll('#hits img')].every((i) => i.naturalWidth > 0)"), 10);
    await shot('6-results');
    await js("document.getElementById('words').value = ''; 0");
    await js(`(() => { const w = document.getElementById('words'); w.value = 'https://youtu.be/${SHORT}'; })()`);
    await js("document.getElementById('search-panel').requestSubmit()");
    await until('the other video', async () => /Me at the zoo/i.test((await state()).title), 25);
    await until('it plays', async () => (await seconds()) >= 1, 25);
    assert.equal((await state()).picture, true, 'the picture stays');
  },
  async 'four suggestions at the end, for every setting'() {
    await js("window.popout.call('set', { after: 'plain' })");
    await js("window.popout.call('do', 'seek', 17)");
    await until('the end', async () => (await state()).icon === 'play', 20);
    await sleep(3000);
    assert.equal(await visible('#ideas .video'), false, 'only without the picture: not now');
    await js("window.popout.call('set', { after: 'pip' })");
    await until('them', () => js("document.querySelectorAll('#ideas .video').length === 4"), 20);
    await sleep(700);
    await shot('7-ideas');
    await click('#away');
    assert.equal(await visible('#ideas'), false, 'dismissed');
    await click('#more');
    assert.equal(await visible('#again'), true, 'a way to bring them back');
    await shot('7-again');
    await click('#again');
    await until('them again', () => js("document.querySelectorAll('#ideas .video').length === 4"), 5);
    assert.equal(await visible('#more-panel'), false, 'the menu closes');
    await click('#away');
    assert.equal(await visible('#ideas'), false, 'dismissed again');
    await js("window.popout.call('set', { after: 'off' })");
    await sleep(300);
    assert.equal(await visible('#ideas .video'), false);
    await click('#pip');
    await until('no picture', async () => !(await state()).picture, 10);
    await until('the cover of the new video', () => cover(SHORT), 5);
    await js("window.popout.call('set', { after: 'both' })");
    await until('them below the controls', () => js("document.querySelectorAll('#after-ideas .video').length === 4"), 10);
    await sleep(900);
    await shot('8-below');
    await click('#after-panel .chip');
    assert.equal(await visible('#after-panel'), false);
  },
  async 'the sound mixer works in the page, and stops with the app'() {
    await js(`window.popout.call('play', { id: '${LONG}' })`);
    await until('a video', async () => /Big Buck Bunny/i.test((await state()).title) && (await seconds()) >= 1, 25);
    await js("window.popout.call('do', 'seek', 60)");
    const sound = () => { try { return JSON.parse(fs.readFileSync(path.join(work, 'meter'), 'utf8')); } catch { return null; } }; // written by host.mjs, see run.mjs
    await sleep(1500);
    assert.equal(await sound(), null, 'untouched before');
    await click('#mixer');
    const slider = (n, v) => js(`(() => { const r = document.querySelector('#mixer-panel > *').shadowRoot.querySelectorAll('input[type=range]')[${n}]; r.value = ${v}; r.dispatchEvent(new Event('input')); })()`);
    await slider(3, 5);
    await slider(6, 4);
    await sleep(400);
    await shot('9-mixer');
    await until('mixing', async () => { const m = await sound(); return m?.state === 'mixing' && m.voices === 5 && m.reverb === 4 && m.input.rms > 0 && m.output.rms > 0; }, 15);
    console.log(`     ${JSON.stringify(await sound())}`);
    const at = await seconds();
    await sleep(2500);
    assert.ok((await seconds()) > at, 'the video goes on');
    link.close(); // as when the app ends: its connection breaks
    await until('the plain sound again', async () => { const m = await sound(); return m.voices === 0 && m.reverb === 0; }, 10);
    await link.open();
    await until('mixed again', async () => (await sound()).voices === 5, 15);
    await js("(() => { const r = document.querySelector('#mixer-panel > *').shadowRoot; [...r.querySelectorAll('button')].find((b) => b.textContent === 'Reset all').click(); })()");
    await until('reset', async () => (await sound()).voices === 0, 5);
    await click('#mixer');
  },
  async 'background sounds'() {
    await click('#mixer');
    assert.equal(await js("document.querySelector('#mixer-panel > *').shadowRoot.querySelectorAll('select')[0].options.length > 16"), true);
    assert.equal(await js("document.querySelector('#mixer-panel > *').shadowRoot.querySelectorAll('input[type=range]').length"), 10);
    await sleep(300);
    await shot('9-sounds');
    await click('#mixer');
  },
  async 'its place in the taskbar'() {
    const stand = BaseWindow.getAllWindows().find((w) => w !== win);
    assert.ok(/Big Buck Bunny/i.test(stand.getTitle()) && stand.isMinimized());
    const list = () => execFileSync('wmctrl', ['-l'], { encoding: 'utf8' }).split('\n').filter((l) => /Bunny$/.test(l)).length;
    assert.equal(list(), 1, 'an entry');
    const icon = async () => { stand.restore(); await sleep(700); }; // what a click on it does
    await icon();
    assert.deepEqual([win.isVisible(), stand.isMinimized()], [false, true], 'one click hides the pop-out');
    let news = 0;
    const send = win.webContents.send;
    win.webContents.send = function count(...a) { news++; return send.apply(this, a); };
    await sleep(4000);
    console.log(`     news to the hidden window in 4 s of a playing video: ${news}`);
    assert.ok(news <= 1);
    assert.equal(list(), 1, 'the icon stays');
    await icon();
    assert.deepEqual([win.isVisible(), stand.isMinimized()], [true, true], 'the next one brings it back');
    await sleep(1500);
    assert.ok(news >= 2, 'and it hears the news again');
    win.webContents.send = send;
    stand.restore();
    await sleep(150);
    stand.restore();
    await sleep(700);
    assert.equal(win.isVisible(), false, 'a double-click counts once');
    await icon();
    await js("window.popout.call('set', { onTop: false })");
    await sleep(1200);
    await icon();
    assert.equal(win.isVisible(), true, 'not always on top: first to the front');
    await js("window.popout.call('set', { onTop: true })");
  },
  async 'hide, show, and the browser closing'() {
    await click('[data-do="close"]');
    assert.equal(win.isVisible(), false);
    app.emit('second-instance', {}, [], '', { command: { action: 'show' } });
    await until('it shows', () => win.isVisible(), 5);
    stop();
    await until('the browser gone', async () => (await state()).title === 'Nothing is playing', 15);
    assert.equal(await visible('#connect-panel'), false, 'the steps are only for the first time');
    await until('what to do now', () => visible('#youtube'), 5);
    assert.match(await js("document.getElementById('resume').textContent"), /Big Buck Bunny/i);
    await sleep(400);
    await shot('10-nothing');
    await click('#resume');
    assert.match(pages.at(-1), new RegExp(`^https://www\\.youtube\\.com/watch\\?v=${LONG}&t=\\d+s$`));
    await click('#youtube');
    assert.equal(pages.at(-1), 'https://www.youtube.com/');
    assert.match(await js("document.getElementById('how').textContent"), /opening/);
    await click('#search');
    assert.equal(await visible('#start-panel'), false, 'one panel at a time');
    await click('#search');
    assert.equal(await visible('#start-panel'), true);
  },
};
app.whenReady().then(async () => {
  let bad = 0;
  try {
    win = await until('the window', () => BrowserWindow.getAllWindows()[0], 15);
    await until('its page', () => js("!!document.querySelector('#mixer-panel > *')"), 15);
    Menu.setApplicationMenu(null);
    for (const [name, part] of Object.entries(PARTS)) {
      const from = Date.now();
      await part();
      console.log(`ok   ${name} (${((Date.now() - from) / 1000).toFixed(0)} s)`);
    }
  } catch (e) { bad = 1; console.log(`FAIL ${e.stack}`); await shot('fail').catch(() => {}); }
  stop();
  await sleep(1000);
  pointer.kill();
  app.exit(bad);
});
