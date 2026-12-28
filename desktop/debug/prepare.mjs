// "Run from source.bat" runs this first, with the debug program as Node: makes the extension from the source, and gets the helper.
//   node prepare.mjs FOLDER   the resources folder of the debug program
import fs from 'node:fs';
import path from 'node:path';
import { buildExtension } from '../scripts/extension.mjs';

const out = path.join(import.meta.dirname, '..', 'out');
try {
  buildExtension();
  const helper = path.join(out, 'popout-helper.exe');
  if (fs.existsSync(helper)) console.log(`Helper: ${helper}`);
  else fs.copyFileSync(path.join(process.argv[2], 'popout-helper.exe'), helper);
} catch (e) {
  console.error(`The extension or the helper could not be prepared:\n${e.stack}`);
  process.exitCode = 1;
}
