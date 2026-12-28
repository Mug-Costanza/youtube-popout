// Files that are written whole or not at all: a crash, a full disk or a power cut leaves the old one.
import fs from 'node:fs';
import path from 'node:path';

const wait = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

export function writeWhole(file, text, { mode, rename = fs.renameSync } = {}) {
  const part = `${file}.new`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const f = fs.openSync(part, 'w', mode);
  try { fs.writeFileSync(f, text); fs.fsyncSync(f); } finally { fs.closeSync(f); } // on the disk before it takes the old one's place
  for (let tries = 1; ; tries++) {
    try { rename(part, file); return; } catch (e) { // on Windows a virus scanner or a backup may be reading it for a moment
      if (tries === 5 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) { fs.rmSync(part, { force: true }); throw e; }
      wait(20 * tries);
    }
  }
}
