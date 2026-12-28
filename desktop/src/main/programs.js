// Where a browser's program is. A page is opened in the browser that has the extension, which needn't be the one Windows opens links with.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PROGRAMS = { chrome: 'chrome.exe', brave: 'brave.exe', edge: 'msedge.exe', opera: 'opera.exe', vivaldi: 'vivaldi.exe', firefox: 'firefox.exe' };

/** The program's path in what reg.exe says about its entry, or null. The words around it differ with the language of Windows. */
export function pathFrom(text, program) {
  const found = /\sREG_(?:EXPAND_)?SZ\s+(.+?)\s*$/m.exec(text)?.[1].replace(/^"(.*)"$/, '$1');
  return found && /^[a-z]:\\/i.test(found) && path.win32.basename(found).toLowerCase() === program ? found : null;
}

/** Only on Windows; null if it isn't known. */
export async function programOf(browser, system = process.env.SystemRoot ?? 'C:\\Windows') {
  const program = Object.hasOwn(PROGRAMS, browser ?? '') ? PROGRAMS[browser] : null;
  if (!program) return null;
  for (const root of ['HKCU', 'HKLM']) {
    const text = await new Promise((done) => { execFile(path.win32.join(system, 'System32', 'reg.exe'), ['query', `${root}\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${program}`, '/ve'], { windowsHide: true, timeout: 5000 }, (e, out) => done(e ? '' : out)); });
    const at = pathFrom(text, program);
    if (at && fs.existsSync(at)) return at;
  }
  return null;
}
