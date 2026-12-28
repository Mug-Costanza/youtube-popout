// log.txt in the app's data folder: what went wrong and when things came and went, for finding out later. No titles, no searches, no user name.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { format } from 'node:util';

const MOST = 512 * 1024; // then it becomes log-old.txt, and a new one starts

/** Everything that goes to console.error is written there too. Returns a function for lines that are no errors. */
export function openLog(folder, home = os.homedir()) {
  const file = path.join(folder, 'log.txt');
  const plain = (text) => [home, home.replaceAll('\\', '\\\\'), home.replaceAll('\\', '/')].reduce((t, h) => (h.length > 3 ? t.replaceAll(h, '~') : t), text);
  let bad = false;
  const write = (kind, args) => {
    if (bad) return;
    try {
      if (fs.statSync(file, { throwIfNoEntry: false })?.size > MOST) fs.renameSync(file, path.join(folder, 'log-old.txt'));
      fs.appendFileSync(file, `${new Date().toISOString()} ${kind}${plain(format(...args)).slice(0, 2000)}\n`);
    } catch { bad = true; } // a full disk, for example: the app goes on without
  };
  fs.mkdirSync(folder, { recursive: true });
  const error = console.error.bind(console);
  console.error = (...args) => { error(...args); write('PROBLEM ', args); };
  return (...args) => write('', args);
}
