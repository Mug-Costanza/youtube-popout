// Tells the browsers about the helper, so that the extension can reach this app. Everything is for this user only, without administrator
// rights: files in the app's data folder and entries under HKEY_CURRENT_USER. The app does it at every start, so the portable version works too.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { CHROMIUM, FIREFOX, HOST } from './messages.js';

const KEYS = { // which browser looks where; the installer's uninstall part (build/installer.nsh) removes the same ones
  chromium: ['Google\\Chrome', 'BraveSoftware\\Brave-Browser', 'Microsoft\\Edge', 'Chromium', 'Vivaldi'],
  firefox: ['Mozilla'],
};
export const entries = (folder) => Object.entries(KEYS).flatMap(([kind, list]) => list.map((k) => [`HKCU\\Software\\${k}\\NativeMessagingHosts\\${HOST}`, path.win32.join(folder, `${kind}.json`)]));

/** What a browser wants to know about the helper. Its path is relative to this file, so no user name is written down. */
export const manifest = (kind, program) => ({
  name: HOST,
  description: 'YouTube Pop-out',
  path: program,
  type: 'stdio',
  ...(kind === 'firefox' ? { allowed_extensions: [FIREFOX] } : { allowed_origins: [CHROMIUM] }),
});

const write = (file, data) => { // only what changed: a browser may be reading it
  try { if (fs.readFileSync(file).equals(Buffer.from(data))) return; } catch { /* not there yet */ }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
};

/** Firefox names the background script differently, and Chrome shows a warning if it finds both; the same as extension/for-firefox.py. */
function forFirefox(data) {
  const { key, minimum_chrome_version, ...rest } = JSON.parse(data);
  return `${JSON.stringify({ ...rest, background: { scripts: ['background.js'] } }, null, 2)}\n`;
}

/** Puts the helper, the extension and the browsers' files into `folder`. A running program can't be replaced on Windows, so each version of the helper has its own name. */
export function place(folder, { helper, extension }) {
  const program = fs.readFileSync(helper);
  const name = `popout-helper-${createHash('sha256').update(program).digest('hex').slice(0, 8)}.exe`;
  write(path.join(folder, name), program);
  for (const kind of Object.keys(KEYS)) write(path.join(folder, `${kind}.json`), `${JSON.stringify(manifest(kind, name), null, 1)}\n`);
  for (const f of fs.readdirSync(folder)) if (/^popout-helper-\w+\.exe$/.test(f) && f !== name) { try { fs.rmSync(path.join(folder, f)); } catch { /* still in use */ } }
  const files = fs.readdirSync(extension).filter((f) => /\.(js|json|png|html|css)$/.test(f));
  for (const [to, change] of [['extension', (data) => data], ['extension for Firefox', forFirefox]]) {
    for (const f of files) { const data = fs.readFileSync(path.join(extension, f)); write(path.join(folder, to, f), f === 'manifest.json' ? change(data) : data); }
    for (const f of fs.readdirSync(path.join(folder, to))) if (!files.includes(f)) fs.rmSync(path.join(folder, to, f), { recursive: true, force: true });
  }
  return { program: path.join(folder, name), folder, extension: path.join(folder, 'extension') };
}

/** Only on Windows. */
export async function register(folder, system = process.env.SystemRoot ?? 'C:\\Windows') {
  const reg = path.win32.join(system, 'System32', 'reg.exe');
  for (const [key, file] of entries(folder)) {
    await new Promise((done) => { execFile(reg, ['add', key, '/ve', '/t', 'REG_SZ', '/d', file, '/f'], { windowsHide: true, timeout: 10000 }, (e) => { if (e) console.error('not registered:', key, e.message); done(); }); });
  }
}
