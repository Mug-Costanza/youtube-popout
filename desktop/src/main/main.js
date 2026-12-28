import { app, BaseWindow, BrowserWindow, Menu, Tray, clipboard, globalShortcut, ipcMain, nativeImage, net, protocol, screen, session, shell } from 'electron';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as browsers from './browsers.js';
import { commandFrom } from './commands.js';
import { Helper } from './helper.js';
import * as lastVideo from './last.js';
import * as layout from './layout.js';
import { Link } from './link.js';
import { openLog } from './log.js';
import { BROWSERS } from './messages.js';
import { programOf } from './programs.js';
import * as settingsFile from './settings.js';
import * as shortcuts from './shortcuts.js';
import { Sizing } from './sizing.js';
import { ownFile, ownSounds } from './sounds.js';
import * as youtube from './youtube.js';

const ROOT = path.join(import.meta.dirname, '..', '..');
const UI = 'popout://app/src/ui/index.html';
const NAME = 'YouTube Pop-out';
const windows = process.platform === 'win32';
const TIMES = app.isPackaged ? {} : Object.fromEntries((process.env.POPOUT_TIMES ?? '').split(',').filter(Boolean).map((p) => p.split('=')).map(([k, v]) => [k, Number(v)])); // for tests: dim=1,shift=2,rest=5
const HEARTBEAT = 500;
const RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]; // YouTube's own steps

app.setName(NAME);
if (windows) app.setAppUserModelId('io.github.mug-costanza.youtube-popout');
else if (process.env.DISPLAY && !app.commandLine.hasSwitch('ozone-platform')) app.commandLine.appendSwitch('ozone-platform', 'x11');
app.commandLine.appendSwitch('disable-features', 'HardwareMediaKeyHandling,MediaSessionService'); // the media keys belong to the browser

const log = openLog(app.getPath('userData'));
process.on('uncaughtException', (e) => { console.error('not expected:', e.stack); });
process.on('unhandledRejection', (e) => { console.error('not expected:', e?.stack ?? e); });
const file = path.join(app.getPath('userData'), 'settings.json');
let settings = settingsFile.load(file);
const lastFile = path.join(app.getPath('userData'), 'last.json');
let last = lastVideo.load(lastFile);

protocol.registerSchemesAsPrivileged([{ scheme: 'popout', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.flac': 'audio/flac', '.opus': 'audio/ogg', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.webm': 'audio/webm' };
const POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https://i.ytimg.com; media-src 'self' blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const mySounds = () => path.join(app.getPath('music'), 'Background sounds');

/** The app's own files: only the window, the sound code and the ambience folder; and the user's own background sounds. */
async function serve(request) {
  const url = new URL(request.url);
  const own = url.host === 'app' ? ownFile(mySounds(), url.pathname) : null;
  const wanted = own ?? path.normalize(path.join(ROOT, decodeURIComponent(url.pathname)));
  const open = [path.join(ROOT, 'src', 'ui'), path.join(ROOT, 'src', 'audio'), path.join(ROOT, 'assets')];
  const type = TYPES[path.extname(wanted).toLowerCase()];
  if (url.host !== 'app' || !type || !own && !open.some((d) => wanted.startsWith(d + path.sep))) return new Response('', { status: 404 });
  const answer = await net.fetch(pathToFileURL(wanted).href, { headers: request.headers });
  const headers = new Headers(answer.headers);
  headers.set('content-type', type);
  headers.set('content-security-policy', POLICY);
  return new Response(answer.body, { status: answer.status, headers });
}

let win, link, tray, placed = null;
const helper = new Helper();
const say = (name, value) => { if (win && !win.isDestroyed()) win.webContents.send('news', name, value); };
const note = (text) => say('note', text);

let saving = null;
function change(patch) {
  settings = settingsFile.clean({ ...settings, ...patch });
  saving ??= setTimeout(saveNow, 400);
}
function saveNow() {
  clearTimeout(saving);
  saving = null;
  try { settingsFile.save(file, settings); } catch (e) {
    console.error('settings not saved:', e.message);
    if (!quitting) saving = setTimeout(saveNow, 10000); // the file on the disk is still the old one, whole
  }
}

// --- what is playing, as the browser says. What the user just set is shown at once, and older news about it is passed over for a moment
const held = {}; // name: [value, until]
const hold = (name, value, ms = 900) => { held[name] = [value, Date.now() + ms]; show(); };
let shownVideo = null;
let ideas = { id: null, list: [], loading: null, away: false };
function video() {
  const s = link?.current?.state;
  if (!s) return null;
  const now = { ...s };
  for (const [k, [value, until]] of Object.entries(held)) if (Date.now() < until) now[k] = value; else delete held[k];
  return now;
}
/** Whether the browser's picture is, or can be, in the window. */
function pictureOpen() {
  const pip = !!link?.current?.state?.pip;
  return windows ? helper.picture === 'sure' ? !!link?.count : helper.picture === 'maybe' && pip : pip;
}
let toldHidden = '';
const wantsIdeas = (withPicture) => settings.after === 'both' || settings.after === (withPicture ? 'pip' : 'plain');
function show() {
  if (win?.isDestroyed()) return; // while quitting, the browsers still say goodbye
  const v = video();
  if (v?.id !== shownVideo) { shownVideo = v?.id ?? null; for (const k of Object.keys(held)) delete held[k]; if (ideas.id !== shownVideo) ideas = { id: null, list: [], loading: null, away: false }; }
  const seen = !win || win.isVisible();
  remember(link?.current?.state);
  if (v) opening = 0;
  nameStand(v?.title);
  const open = pictureOpen();
  const ready = !!v?.ended && wantsIdeas(open) && ideas.id === v.id;
  const suggest = ready && !ideas.away;
  if (seen && v && settings.after !== 'off' && (v.ended || !v.live && v.duration && v.duration - v.time < 60)) look(v.id);
  setPicture(open && settings.inside);
  const news = { ...v, connected: link?.count ?? 0, browser: BROWSERS[link?.current?.browser] ?? '', picture, pip: open || !!v?.pip, ideas: suggest ? ideas.list.slice(0, 4) : [], dismissed: ready && ideas.away && ideas.list.length > 0, paired: settings.connected, last: last?.title ?? null, opening: Date.now() < opening };
  if (seen) toldHidden = '';
  else { // hidden, it needn't know every second how far the video is; the background sounds go by whether it plays
    const now = JSON.stringify({ ...news, time: 0, caption: '' });
    if (now === toldHidden) return;
    toldHidden = now;
  }
  say('state', news);
  if (suggest && ideas.list.length && said !== v.id) { said = v.id; touch(); } // not dimmed from the start
}
let said = null;
function remember(v) {
  const now = lastVideo.next(last, v);
  if (!now) return;
  last = now;
  try { lastVideo.save(lastFile, last); } catch (e) { console.error('last video not saved:', e.message); }
}
function look(id) {
  if (ideas.id === id) return;
  const mine = ideas = { id, list: [], away: false };
  youtube.suggestions(fetchPage, id).then((list) => { mine.list = list; if (ideas === mine) show(); }, (e) => console.error('suggestions:', e.message));
}

// --- asking YouTube, without the user's account: cookies are never sent, only the answer "no" to its question about optional ones
function fetchPage(url, { bare = false, patience = 20000 } = {}) {
  return new Promise((resolve, reject) => {
    const request = net.request({ url, credentials: 'omit' });
    const done = (how, value) => { clearTimeout(timer); how(value); };
    const timer = setTimeout(() => { request.abort(); reject(new Error('YouTube took too long')); }, patience);
    let at = url;
    if (bare) request.setHeader('user-agent', 'Mozilla/5.0'); else { request.setHeader('accept-language', 'en-US,en'); request.setHeader('cookie', 'SOCS=CAI'); }
    request.on('redirect', (_status, _method, to) => { at = to; });
    request.on('response', (r) => {
      const parts = [];
      let size = 0;
      r.on('data', (d) => { size += d.length; if (size > 16 << 20) { request.abort(); done(reject, new Error('too long')); } else parts.push(d); });
      r.on('error', (e) => done(reject, e));
      r.on('end', () => (r.statusCode === 200 || r.statusCode === 204 ? done(resolve, { url: at, text: Buffer.concat(parts).toString('utf8') }) : done(reject, new Error(`YouTube answered ${r.statusCode}`))));
    });
    request.on('error', (e) => done(reject, e));
    request.end();
  });
}
const bare = (url) => fetchPage(url, { bare: true, patience: 2500 });

// --- telling the browser
const PROBLEMS = { unsupported: "Use the browser's own picture-in-picture button on the video", 'no key': 'Click once on the YouTube page, then try again', 'no video': 'No YouTube video is open' };
let expecting = 0; // until then the page may ask for its key press; at other times nobody gets one
let real = false; // whether the key has to be typed with the browser in front
let presses = new Map();
async function ask(message, { key = false } = {}) {
  if (key) expecting = Date.now() + 40000;
  const answer = await link.ask(message);
  if (key) { expecting = Date.now() + 500; presses = new Map(); }
  if (!answer.ok) { console.error(`${message.type} ${message.action ?? ''}: ${answer.error}`); if (PROBLEMS[answer.error]) note(PROBLEMS[answer.error]); }
  return answer;
}
function press(title, n) {
  if (Date.now() > expecting) return;
  const tries = presses.get(n) ?? 0;
  presses.set(n, tries + 1);
  if (tries >= 2) real = true;
  helper.key(title, real);
}
let opening = 0; // until then the browser is on its way
const GUIDED = ['chrome', 'brave', 'edge']; // the browsers whose Extensions page the app opens itself
let chosen = null; // the one being connected, until it is
/** A page in the browser that has the extension, or else in the one that opens links. */
async function openPage(url) {
  opening = Date.now() + 20000;
  setTimeout(show, 20100);
  show();
  const program = windows ? await programOf(chosen ?? settings.browser) : null;
  if (!program) { shell.openExternal(url).catch((e) => { console.error('page not opened:', e.message); opening = 0; show(); }); return; }
  const p = spawn(program, [url], { detached: true, stdio: 'ignore' });
  p.on('error', (e) => { console.error('browser not started:', e.message); shell.openExternal(url).catch(() => {}); });
  p.unref();
}
function play(v) {
  if (!youtube.isVideoId(v?.id)) return;
  if (!link.count) { openPage(youtube.watchUrl(v.id)); return; }
  note('Opening…');
  ask({ type: 'open', id: v.id }, { key: true }).then((a) => { if (!a.ok && !PROBLEMS[a.error]) note("The browser didn't open that video"); else show(); });
}
function seek(time) {
  const v = video();
  if (!v || v.ad || !v.duration) return;
  const to = Math.max(0, Math.min(time, Math.max(0, v.duration - 0.5)));
  hold('time', to, 700);
  ask({ type: 'seek', time: to });
}
const skip = (by) => seek((video()?.time ?? 0) + by);
function volume(value) {
  if (!video()) return;
  const to = Math.round(Math.max(0, Math.min(value, 1)) * 100) / 100;
  hold('volume', to);
  hold('muted', false);
  ask({ type: 'volume', value: to, muted: false });
}
function mute() {
  const v = video();
  if (!v) return;
  if (!v.muted && v.volume < 0.005) { volume(0.5); return; }
  hold('muted', !v.muted);
  ask({ type: 'do', action: 'mute', on: !v.muted });
}
function rate(value) {
  if (!video() || !RATES.includes(value)) return;
  hold('rate', value);
  ask({ type: 'rate', value });
}
function step(by) {
  const now = video()?.rate ?? 1;
  const near = RATES.reduce((a, b) => (Math.abs(b - now) < Math.abs(a - now) ? b : a));
  rate(RATES[Math.max(0, Math.min(RATES.indexOf(near) + by, RATES.length - 1))]);
}
const simple = (action, extra) => { if (video()) ask({ type: 'do', action }, extra); };

const ACTIONS = {
  playpause: () => { const v = video(); if (v) { hold('playing', !v.playing, 600); ask({ type: 'do', action: v.playing ? 'pause' : 'play' }, { key: !v.playing }); } },
  next: () => simple('next'),
  previous: () => { const v = video(); if (v && (v.time > 3 || !v.canPrevious)) seek(0); else simple('previous'); }, // first back to the start of the song
  back: () => skip(-10),
  forward: () => skip(10),
  skip: (v) => { if (Number.isFinite(v)) skip(v); },
  back5: () => skip(-5),
  forward5: () => skip(5),
  louder: () => volume((video()?.muted ? 0 : video()?.volume ?? 0) + 0.05),
  quieter: () => volume((video()?.volume ?? 0) - 0.05),
  mute,
  seek: (v) => { if (Number.isFinite(v)) seek(v); },
  volume: (v) => { if (Number.isFinite(v)) volume(v); },
  rate,
  faster: () => step(1),
  slower: () => step(-1),
  captions: () => { const v = video(); if (v && v.captions === null) note('This video has no captions'); else simple('captions'); },
  pip: () => { if (video()) ask({ type: 'do', action: 'pip', on: !video().pip }, { key: true }); },
  tab: () => simple('tab'),
  dismiss: () => { ideas.away = true; show(); },
  again: () => { ideas.away = false; show(); }, // the dismissed suggestions
  search: () => { reveal(); win.focus(); say('open', 'search'); },
  show: () => { if (win.isVisible()) hide(); else reveal(); },
  close: () => hide(),
};
function act(name, value) {
  if (!Object.hasOwn(ACTIONS, name)) return;
  touch();
  ACTIONS[name](value);
}
function reveal() {
  touch();
  if (win.isVisible()) { win.moveTop(); return; }
  win.showInactive();
  win.moveTop();
  onTop();
  awake(true);
  show();
}
function hide() { // the picture goes back into its tab
  if (link.current?.state?.pip) link.ask({ type: 'do', action: 'pip', on: false });
  helper.gap(null);
  win.hide();
  awake(false);
}
let beat = null;
function awake(on) { // hidden, nothing looks at the mouse or at other windows
  clearInterval(beat);
  beat = on ? setInterval(heartbeat, HEARTBEAT) : null;
  helper.sleep(!on);
}

// --- its place in the taskbar. The pop-out itself can't have one: it must be a tool window (see open()), and Windows lists none of those.
// So this empty window has the name and the icon there, and always stays minimized. A click on the icon opens it; that is passed on to
// the pop-out, and it is minimized again. The icon stays while the pop-out is hidden, so there is always something to click
let stand = null, clicked = 0, left = 0;
function setStand() {
  stand = new BaseWindow({ x: Math.round(base.x), y: Math.round(base.y), width: 1, height: 1, title: NAME, icon: path.join(ROOT, 'assets', 'icon.png'), frame: false, thickFrame: false, hasShadow: false, opacity: 0, resizable: false, maximizable: false, fullscreenable: false, show: false });
  stand.on('restore', () => {
    const again = Date.now() - clicked < 500; // the second half of a double-click
    clicked = Date.now();
    if (!again) iconClicked();
    setImmediate(() => { if (!stand.isDestroyed()) stand.minimize(); }); // afterwards, so that Windows gives the keyboard to the window that is in front now
  });
  stand.on('close', (e) => { if (!quitting) { e.preventDefault(); leave(); } }); // "Close window" in the taskbar
  stand.minimize();
}
function nameStand(title) { const name = title || NAME; if (stand && !stand.isDestroyed() && stand.getTitle() !== name) stand.setTitle(name); }
function iconClicked() {
  if (!win.isVisible()) reveal();
  else if (settings.onTop || Date.now() - left < 1000) hide();
  else { touch(); win.show(); win.moveTop(); } // it may be behind other windows: like any program, first it comes to the front
}
function leave() { // the picture goes back into its tab first
  hide();
  setTimeout(() => app.quit(), 400);
}

// --- the window: its real place is `home`; burn-in protection shows it a few pixels beside that
// `base` is where the user put it; `home` differs from that only while the picture or an open panel would not fit there
let base, home, width, panel = 0, picture = false, stepAt = 0, put = null, again, carrying, touched = Date.now(), active = Date.now(), shifted = Date.now(), dim = false;
const parts = () => ({ picture, panel });
const areaAt = (place) => screen.getDisplayMatching({ width: 100, height: 100, ...place, x: Math.round(place.x), y: Math.round(place.y) }).workArea;
const sizing = new Sizing({ cursor: () => screen.getCursorScreenPoint(), apply: (at) => { width = at.width; put = at; gap(); win.setBounds(at); touch(); } });
const shift = () => (settings.burnIn ? layout.SHIFTS[stepAt] : [0, 0]);

function gap() { helper.gap(picture && win.isVisible() ? layout.videoRect(width) : null); }
function setPicture(on) {
  if (on !== picture) {
    if (sizing.active) resize('end');
    picture = on;
    onScreen();
  }
  gap();
}
function settle() {
  const [dx, dy] = shift();
  put = { x: Math.round(home.x + dx), y: Math.round(home.y + dy), width, height: layout.heightFor(width, parts()) };
  win.setBounds(put);
}
function onScreen() {
  const area = areaAt(base);
  const goal = layout.clampWidth(picture ? settings.width : settings.narrow, area, parts());
  width = panel && width ? layout.calmly(goal, width) : goal;
  clearTimeout(again);
  if (goal - width > 1) again = setTimeout(() => { if (!sizing.active && !win.isDestroyed()) onScreen(); }, 50);
  const at = layout.keepInside({ ...base, width, height: layout.heightFor(width, parts()) }, area);
  home = { x: at.x, y: at.y };
  settle();
}
function moved() { // by the user: that is its new place
  if (sizing.active || !put || !win.isVisible() || win.isMinimized()) return;
  const { x, y } = win.getBounds();
  if (Math.abs(x - put.x) <= 1 && Math.abs(y - put.y) <= 1) return; // on screens scaled to 125% and the like, places come back rounded
  const [dx, dy] = shift();
  base = home = { x: x - dx, y: y - dy };
  put = { ...put, x, y };
  touch();
  change(base);
}
function resize(phase, side, end) {
  if (phase === 'start') {
    if (!side && !end) return;
    const from = { ...put };
    sizing.start({ from, side, end, area: areaAt(from), parts: parts(), rate: screen.getDisplayMatching(from).displayFrequency });
  } else {
    const at = sizing.end();
    if (!at) return;
    const [dx, dy] = shift();
    put = at;
    width = at.width;
    base = home = { x: at.x - dx, y: at.y - dy };
    change({ ...base, [picture ? 'width' : 'narrow']: width });
  }
  touch();
}
function touch() {
  touched = active = Date.now();
  if (dim) { dim = false; say('level', { dim }); }
}
function heartbeat() {
  if (win.isDestroyed() || !win.isVisible()) return;
  const at = Date.now();
  const c = screen.getCursorScreenPoint();
  const b = win.getBounds();
  if (sizing.active || (c.x >= b.x && c.x < b.x + b.width && c.y >= b.y && c.y < b.y + b.height)) touch();
  if (video()?.playing) active = at;
  if (!settings.burnIn) return;
  const want = layout.protection({ sinceTouched: (at - touched) / 1000, sinceActive: (at - active) / 1000, sinceShift: (at - shifted) / 1000 }, { ...layout.TIMES, ...TIMES });
  if (want.rest) { hide(); return; } // nothing has played for a while
  if (want.dim !== dim) { dim = want.dim; say('level', { dim }); }
  if (want.shift && !sizing.active) { shifted = at; stepAt = (stepAt + 1) % layout.SHIFTS.length; settle(); }
}
// Windows starts the installed app with the user's session: a program can't pin itself to the taskbar, but this keeps its icon there.
// Not the portable program, which may be moved or deleted, and not a run from the source.
const atLogin = process.argv.includes('--at-login');
const canStart = windows && app.isPackaged && !process.env.PORTABLE_EXECUTABLE_FILE && !process.env.POPOUT_SOURCE;
function startup() {
  if (!canStart) return;
  try { app.setLoginItemSettings({ openAtLogin: settings.startup, name: NAME, args: ['--at-login'] }); } catch (e) { console.error('start with Windows:', e.message); }
}
function onTop() { win.setAlwaysOnTop(settings.onTop, 'floating'); helper.top(settings.onTop); if (!windows) win.setVisibleOnAllWorkspaces(true); }

let problems = {};
function setShortcuts() { problems = shortcuts.apply(globalShortcut, settings.shortcuts, act); }
const forWindow = () => ({ settings, problems, usual: settingsFile.SHORTCUTS, canStart, windows, folder: placed?.extension ?? null, version: app.getVersion() });

const mix = () => link.tellAll({ type: 'mix', ...settings.mixer });

const CALLS = {
  ready: () => { show(); return forWindow(); },
  do: act,
  play: (v) => { touch(); play(v); },
  async search(words) {
    touch();
    const given = String(words).trim().slice(0, 500);
    const id = youtube.videoIdFromUrl(given);
    if (id) { play({ id }); return { played: true }; }
    try { return { found: await youtube.search(fetchPage, given.slice(0, 200)) }; } catch (e) { console.error('search:', e.message); return { note: "Couldn't reach YouTube" }; }
  },
  /** What YouTube suggests for the words typed so far. Without a connection there is just no list. */
  async hints(words) {
    touch();
    const text = String(words).replace(/\s+/g, ' ').trim();
    if (!text || youtube.isLink(text)) return [];
    for (let tries = 0; tries < 2; tries++) { // the second time over a new connection
      try { return await youtube.hints(bare, text); } catch { /* again, or no list */ }
    }
    return [];
  },
  warm: () => { bare(youtube.HINTS_WARM).catch(() => {}); }, // the search was opened: connect already
  sounds: () => ownSounds(mySounds()),
  async folder() {
    try { fs.mkdirSync(mySounds(), { recursive: true }); } catch { return "Couldn't create the folder"; }
    return shell.openPath(mySounds());
  },
  /** For connecting a browser: 'browsers' lists the ones found here, 'page' brings one of them up and copies the folder's address. */
  async extension(what, browser) {
    if (what === 'browsers') {
      const found = [];
      if (windows && placed) for (const b of GUIDED) if (await programOf(b)) found.push(b);
      return found;
    }
    if (!placed) return false;
    if (what === 'copy') clipboard.writeText(placed.extension);
    if (what === 'show') shell.openPath(placed.folder);
    if (what !== 'page' || !GUIDED.includes(browser)) return true;
    touch();
    const program = windows ? await programOf(browser) : null;
    if (!program) return false;
    chosen = browser;
    clipboard.writeText(placed.extension);
    // Chrome doesn't open chrome://extensions when a program asks for it, only when the user does: so just the browser, and the steps lead there
    const p = spawn(program, [], { detached: true, stdio: 'ignore' });
    p.on('error', (e) => console.error('browser not started:', e.message));
    p.unref();
    return true;
  },
  open: (what) => { touch(); if (what === 'last' && last) openPage(lastVideo.url(last)); if (what === 'youtube') openPage('https://www.youtube.com/'); },
  log: () => shell.showItemInFolder(path.join(app.getPath('userData'), 'log.txt')),
  panel(height) {
    const h = Math.max(0, Math.min(Math.round(Number(height) || 0), 700));
    if (h === panel || win.isDestroyed()) return;
    panel = h;
    if (sizing.active) sizing.setParts(parts()); else onScreen();
  },
  move(phase) { // the window follows the mouse; what it moved by arrives in moved(), like any other move by the user
    clearInterval(carrying);
    if (phase !== 'start' || sizing.active) return;
    const [from, mouse] = [win.getBounds(), screen.getCursorScreenPoint()];
    carrying = setInterval(() => {
      const c = screen.getCursorScreenPoint();
      if (!win.isDestroyed()) win.setBounds({ x: from.x + c.x - mouse.x, y: from.y + c.y - mouse.y, width: put.width, height: put.height });
    }, 1000 / 60);
  },
  resize: (phase, side, end) => { if (phase === 'start' || phase === 'end') resize(phase, Math.sign(side) || 0, Math.sign(end) || 0); },
  set(patch) {
    touch();
    const allowed = ['onTop', 'burnIn', 'inside', 'startup', 'after', 'shortcuts', 'mixer', 'ambience'];
    const given = Object.fromEntries(Object.entries(patch ?? {}).filter(([k]) => allowed.includes(k)));
    change(given);
    if ('onTop' in given) onTop();
    if ('burnIn' in given) settle();
    if ('startup' in given) startup();
    if ('mixer' in given) mix();
    if ('shortcuts' in given) setShortcuts();
    if ('after' in given) ideas.away = false;
    if ('inside' in given || 'after' in given) show();
    return forWindow();
  },
};

function open() {
  const areas = [screen.getPrimaryDisplay(), ...screen.getAllDisplays()].map((d) => d.workArea);
  width = layout.clampWidth(settings.narrow, areas[0]);
  base = home = layout.startPlace(settings, width, areas);
  put = { ...home, width, height: layout.heightFor(width) };
  win = new BrowserWindow({ ...put, title: NAME, frame: false, thickFrame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, show: false,
    // A tool window: the browser doesn't count those as covering its own windows, so it goes on drawing the picture behind this one
    ...(windows ? { type: 'toolbar' } : {}),
    icon: path.join(ROOT, 'assets', 'icon.png'),
    webPreferences: { preload: path.join(ROOT, 'src', 'preload', 'ui.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false, spellcheck: false } });
  win.webContents.on('will-frame-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  onTop();
  onScreen();
  win.webContents.on('console-message', (e) => { if (e.level === 'error') console.error('window:', e.message); });
  win.webContents.on('render-process-gone', (_e, why) => console.error('window gone:', why.reason));
  win.on('move', moved);
  if (windows) for (const e of ['focus', 'blur']) win.on(e, () => win.setBackgroundColor('#00000000')); // or Windows may draw a title bar over it
  win.on('blur', () => { left = Date.now(); });
  win.on('close', (e) => { if (!quitting) { e.preventDefault(); hide(); } });
  win.webContents.once('did-finish-load', () => { if (atLogin && settings.connected) awake(false); else win.show(); show(); if (windows) helper.start(placed?.program ?? path.join(process.resourcesPath, 'popout-helper.exe'), handleOf(win)); });
  win.loadURL(UI);
  for (const news of ['display-removed', 'display-metrics-changed']) screen.on(news, () => { if (sizing.active) resize('end'); onScreen(); });
  awake(true);
  setShortcuts();
}
const handleOf = (w) => { const b = w.getNativeWindowHandle(); return b.length >= 8 ? b.readBigUInt64LE() : BigInt(b.readUInt32LE()); };

function setTray() {
  tray = new Tray(nativeImage.createFromPath(path.join(ROOT, 'assets', 'icon.png')).resize({ width: 32, height: 32 }));
  tray.setToolTip(NAME);
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Show or hide', click: () => act('show') }, { type: 'separator' }, { label: 'Quit', click: () => app.quit() }]));
  tray.on('click', () => act('show'));
}

let quitting = false;
const command = commandFrom(process.argv);
if (!app.requestSingleInstanceLock({ command })) app.quit();
else if (command) { console.error(`${NAME} is not open`); app.exit(1); } else {
  app.on('second-instance', (_e, _argv, _folder, given) => {
    if (!win) return;
    if (given?.command) act(given.command.action, given.command.value); else reveal();
  });
  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => { if (base) change(base); saveNow(); globalShortcut.unregisterAll(); helper.stop(); link?.close(); });
  app.on('web-contents-created', (_e, wc) => wc.on('will-attach-webview', (e) => e.preventDefault()));

  const fromWindow = (e) => e.senderFrame && e.senderFrame === win?.webContents.mainFrame && e.senderFrame.url.startsWith('popout://app/');
  for (const [name, call] of Object.entries(CALLS)) ipcMain.handle(name, (e, ...args) => { if (!fromWindow(e)) throw new Error('not allowed'); return call(...args); });

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null); // no reload or developer keys
    const s = session.defaultSession;
    s.setPermissionRequestHandler((_wc, _permission, answer) => answer(false));
    s.setPermissionCheckHandler(() => false);
    s.setDevicePermissionHandler(() => false);
    s.on('will-download', (e) => e.preventDefault());
    protocol.handle('popout', serve);
    link = new Link({ folder: app.getPath('userData'), windows });
    mix();
    let had = 0;
    link.on('change', () => { if (link.count !== had) { had = link.count; if (had) chosen = null; log('browsers connected:', had); } });
    link.on('change', () => { const browser = link.current?.browser; if (link.count && (!settings.connected || settings.browser !== browser)) change({ connected: true, browser }); show(); });
    link.on('key', press);
    helper.on('picture', show);
    helper.on('line', (line) => log('helper:', line));
    log(`started ${app.getVersion()}, ${process.platform} ${process.getSystemVersion()}, screens ${screen.getAllDisplays().map((d) => `${d.size.width}x${d.size.height} at ${d.scaleFactor * 100}%`).join(', ')}`);
    if (windows && app.isPackaged) {
      const folder = path.join(app.getPath('userData'), 'browser');
      try {
        placed = browsers.place(folder, { helper: path.join(process.resourcesPath, 'popout-helper.exe'), extension: path.join(process.resourcesPath, 'extension') });
        browsers.register(folder);
      } catch (e) { console.error('not set up for the browsers:', e.message); }
    }
    startup();
    try { await link.open(); } catch (e) { console.error('link:', e.message); }
    open();
    try { setStand(); } catch (e) { console.error('taskbar:', e.message); }
    try { setTray(); } catch (e) { console.error('tray:', e.message); }
  });
}
