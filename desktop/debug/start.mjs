// Starts the app from this source folder, for debugging. Loaded by the debug program (loader.mjs), started by "Run from source.bat".
// The app itself doesn't know: it finds its helper and extension in out/ instead of the installed program's folder.
import { app } from 'electron';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const copy = process.env.POPOUT_LOG_COPY; // "debug log.txt" beside the .bat
const keep = (text) => { if (copy) try { fs.appendFileSync(copy, text); } catch { /* open in another program, for example */ } };
const say = (text) => { console.log(text); keep(`${text}\n`); };

Object.defineProperty(process, 'resourcesPath', { value: path.join(root, 'out') });

// F12: the developer tools of the window. F5: load the window again, after a change in src/ui or src/audio
app.on('browser-window-created', (_e, win) => {
  win.webContents.on('before-input-event', (e, key) => {
    if (key.type !== 'keyDown') return;
    if (key.key === 'F12') { e.preventDefault(); win.webContents.toggleDevTools(); }
    if (key.key === 'F5') { e.preventDefault(); win.webContents.reloadIgnoringCache(); }
  });
  win.webContents.on('console-message', (m) => { say(`window: ${m.message} (${m.sourceId}:${m.lineNumber})`); });
});

// What the app writes into its log goes here too, from now on
const log = path.join(app.getPath('userData'), 'log.txt');
const size = () => fs.statSync(log, { throwIfNoEntry: false })?.size ?? 0;
let at = size();
function follow() {
  try {
    const now = size();
    if (now < at) at = 0; // a new file was started
    if (now === at) return;
    const file = fs.openSync(log, 'r');
    const part = Buffer.alloc(now - at);
    try { at += fs.readSync(file, part, 0, part.length, at); } finally { fs.closeSync(file); }
    const text = part.toString('utf8');
    keep(text);
    for (const line of text.split('\n')) if (line && !line.includes(' PROBLEM ')) console.log(line); // problems are in the console already
  } catch { /* the next round */ }
}
setInterval(follow, 300);

/** A SyntaxError doesn't say where it is. Node's own check of a file does. */
function whereItIs() {
  for (const folder of ['src/main', 'src/audio']) {
    for (const f of fs.readdirSync(path.join(root, folder)).filter((n) => n.endsWith('.js'))) {
      const { status, stderr } = spawnSync(process.execPath, ['--check', path.join(root, folder, f)], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, encoding: 'utf8', windowsHide: true });
      if (status) return stderr.split('\n    at ')[0];
    }
  }
  return null;
}
process.on('exit', follow);

if (!app.requestSingleInstanceLock()) {
  say('NOT STARTED: a pop-out is open already, the installed one or an earlier run of this.\nOnly one can run at a time. Right-click its icon near the clock, choose Quit, and start this again.');
  app.exit(3);
} else {
  if (copy) try { fs.writeFileSync(copy, ''); } catch { /* as above */ } // of the run before
  try {
    await import('../src/main/main.js');
    say(`Running from ${root}`);
  } catch (e) { // a typing mistake, for example
    say(`NOT STARTED: ${(e instanceof SyntaxError && whereItIs()) || e.stack}`);
    app.exit(1);
  }
}
